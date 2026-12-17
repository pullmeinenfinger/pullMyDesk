import type { PDFFont } from 'pdf-lib';
import type {
  CustomFontFormat,
  FontVaultPreferences,
  UnicodeScriptCoverageBadge,
  VaultFontEntry,
} from '../types/pdf';

const FONT_VAULT_DB_NAME = 'localpdf_unicode_font_vault_v1';
const FONT_VAULT_STORE = 'fonts';
const FONT_PREFS_KEY = 'localpdf_font_vault_prefs_v1';

export const BUILTIN_NOTO_SANS_ID = 'builtin-noto-sans';
export const BUILTIN_NOTO_SERIF_ID = 'builtin-noto-serif';

export const DEFAULT_FONT_VAULT_PREFS: FontVaultPreferences = {
  defaultDirectEditFontId: BUILTIN_NOTO_SANS_ID,
  defaultFormFontId: BUILTIN_NOTO_SANS_ID,
  autoUnicodeFallback: true,
};

export const BUILTIN_UNICODE_FONTS: VaultFontEntry[] = [
  {
    id: BUILTIN_NOTO_SANS_ID,
    familyName: 'Noto Sans',
    subfamilyName: 'Regular',
    displayName: 'Noto Sans (Built-in Unicode)',
    postScriptName: 'NotoSans-Regular',
    fileName: 'NotoSans-Regular.ttf',
    format: 'ttf',
    source: 'builtin',
    cssFamily: 'LocalPdfFont_builtin_noto_sans',
    byteLength: 569208,
    glyphCount: 3741,
    weightClass: 400,
    isItalic: false,
    scripts: ['latin', 'turkish', 'central-eu', 'greek', 'cyrillic', 'currency'],
    addedAt: 0,
    builtinUrl: './fonts/NotoSans-Regular.ttf',
  },
  {
    id: BUILTIN_NOTO_SERIF_ID,
    familyName: 'Noto Serif',
    subfamilyName: 'Regular',
    displayName: 'Noto Serif (Built-in Unicode)',
    postScriptName: 'NotoSerif-Regular',
    fileName: 'NotoSerif-Regular.ttf',
    format: 'ttf',
    source: 'builtin',
    cssFamily: 'LocalPdfFont_builtin_noto_serif',
    byteLength: 616196,
    glyphCount: 3741,
    weightClass: 400,
    isItalic: false,
    scripts: ['latin', 'turkish', 'central-eu', 'greek', 'cyrillic', 'currency'],
    addedAt: 0,
    builtinUrl: './fonts/NotoSerif-Regular.ttf',
  },
];

// In-memory binary cache & FontFace registration tracker
const hydratedBytesCache = new Map<string, Uint8Array>();
const registeredCssFamilies = new Set<string>();
let memoryImportedFonts: VaultFontEntry[] = [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedFontkitPromise: Promise<any> | null = null;

/**
 * Lazily loads `@pdf-lib/fontkit` once and caches it so startup bundles stay light.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getPdfLibFontkit(): Promise<any> {
  if (!cachedFontkitPromise) {
    cachedFontkitPromise = import('@pdf-lib/fontkit').then(
      // Handle both ESM default export and CJS interop
      (mod) => (mod as { default?: unknown }).default ?? mod
    );
  }
  return cachedFontkitPromise;
}

/* ============================================================================
 * Pure-TS SFNT / TrueType (.TTF) & OpenType (.OTF) Binary Inspector
 * ========================================================================== */
export interface ParsedFontMetadata {
  format: CustomFontFormat;
  familyName: string;
  subfamilyName: string;
  displayName: string;
  postScriptName: string;
  glyphCount: number;
  weightClass: number;
  isItalic: boolean;
  isVariableFont: boolean;
  scripts: UnicodeScriptCoverageBadge[];
  supportedCodePointsCheck: (cp: number) => boolean;
}

function readTag4(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function decodeUtf16Be(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i + 1 < end; i += 2) {
    const code = (bytes[i] << 8) | bytes[i + 1];
    if (code !== 0) out += String.fromCharCode(code);
  }
  return out.trim();
}

function decodeLatin1(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i < end; i++) {
    if (bytes[i] !== 0) out += String.fromCharCode(bytes[i]);
  }
  return out.trim();
}

interface CmapRange {
  start: number;
  end: number;
}

function parseCmapCoverage(bytes: Uint8Array, tableOffset: number, tableLength: number): CmapRange[] {
  const ranges: CmapRange[] = [];
  if (tableOffset + 4 > bytes.length || tableLength < 4) return ranges;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const numSubtables = view.getUint16(tableOffset + 2, false);

  let bestFormat12Offset = -1;
  let bestFormat4Offset = -1;

  for (let i = 0; i < numSubtables; i++) {
    const recOff = tableOffset + 4 + i * 8;
    if (recOff + 8 > bytes.length) break;
    const platformId = view.getUint16(recOff, false);
    const encodingId = view.getUint16(recOff + 2, false);
    const subOffset = tableOffset + view.getUint32(recOff + 4, false);
    if (subOffset + 2 > bytes.length) continue;
    const fmt = view.getUint16(subOffset, false);

    const isUnicode = platformId === 0 || (platformId === 3 && (encodingId === 1 || encodingId === 10));
    if (!isUnicode) continue;

    if (fmt === 12 && bestFormat12Offset < 0) bestFormat12Offset = subOffset;
    if (fmt === 4 && bestFormat4Offset < 0) bestFormat4Offset = subOffset;
  }

  if (bestFormat12Offset >= 0 && bestFormat12Offset + 16 <= bytes.length) {
    const numGroups = view.getUint32(bestFormat12Offset + 12, false);
    for (let g = 0; g < numGroups; g++) {
      const gOff = bestFormat12Offset + 16 + g * 12;
      if (gOff + 12 > bytes.length) break;
      const start = view.getUint32(gOff, false);
      const end = view.getUint32(gOff + 4, false);
      ranges.push({ start, end });
    }
    return ranges;
  }

  if (bestFormat4Offset >= 0 && bestFormat4Offset + 14 <= bytes.length) {
    const segCountX2 = view.getUint16(bestFormat4Offset + 6, false);
    const segCount = Math.floor(segCountX2 / 2);
    const endCodesStart = bestFormat4Offset + 14;
    const startCodesStart = endCodesStart + segCountX2 + 2;
    if (startCodesStart + segCountX2 <= bytes.length) {
      for (let s = 0; s < segCount; s++) {
        const end = view.getUint16(endCodesStart + s * 2, false);
        const start = view.getUint16(startCodesStart + s * 2, false);
        if (start === 0xffff && end === 0xffff) continue;
        ranges.push({ start, end });
      }
    }
  }

  return ranges;
}

function makeRangeChecker(ranges: CmapRange[]): (cp: number) => boolean {
  return (cp: number) => {
    for (let i = 0; i < ranges.length; i++) {
      if (cp >= ranges[i].start && cp <= ranges[i].end) return true;
    }
    return false;
  };
}

/**
 * Validates and inspects any `.ttf` or `.otf` binary file without external dependencies.
 * Extracts real family/subfamily names, weight, italic flag, glyph count, and script badges.
 */
export function inspectFontBytes(bytes: Uint8Array, fileName: string): ParsedFontMetadata {
  if (!bytes || bytes.byteLength < 12) {
    throw new Error(`"${fileName}" is too small to be a valid TrueType (.ttf) or OpenType (.otf) font.`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sfntTag = readTag4(view, 0);
  const sfntNum = view.getUint32(0, false);

  if (sfntTag === 'wOFF' || sfntTag === 'wOF2') {
    throw new Error(
      `"${fileName}" is a web WOFF/WOFF2 font. PDF embedding requires an uncompressed TrueType (.ttf) or OpenType (.otf) font file.`
    );
  }
  if (sfntTag === 'ttcf') {
    throw new Error(
      `"${fileName}" is a TrueType Font Collection (.ttc). Please extract or import an individual .ttf or .otf file.`
    );
  }

  let format: CustomFontFormat;
  if (sfntNum === 0x00010000 || sfntTag === 'true') {
    format = 'ttf';
  } else if (sfntTag === 'OTTO') {
    format = 'otf';
  } else {
    throw new Error(
      `"${fileName}" does not have a valid TrueType (.ttf) or OpenType (.otf) header.`
    );
  }

  const numTables = view.getUint16(4, false);
  const tables = new Map<string, { offset: number; length: number }>();
  for (let i = 0; i < numTables; i++) {
    const off = 12 + i * 16;
    if (off + 16 > bytes.length) break;
    const tag = readTag4(view, off);
    const tblOffset = view.getUint32(off + 8, false);
    const tblLen = view.getUint32(off + 12, false);
    tables.set(tag, { offset: tblOffset, length: tblLen });
  }

  if (!tables.has('head') || !tables.has('cmap')) {
    throw new Error(`"${fileName}" is missing required SFNT tables (head/cmap).`);
  }

  // 1. maxp -> glyphCount
  let glyphCount = 0;
  const maxp = tables.get('maxp');
  if (maxp && maxp.offset + 6 <= bytes.length) {
    glyphCount = view.getUint16(maxp.offset + 4, false);
  }

  // 2. OS/2 -> weightClass & italic flag
  let weightClass = 400;
  let isItalic = false;
  const os2 = tables.get('OS/2');
  if (os2 && os2.offset + 6 <= bytes.length) {
    weightClass = view.getUint16(os2.offset + 4, false) || 400;
    if (os2.offset + 64 <= bytes.length) {
      const fsSelection = view.getUint16(os2.offset + 62, false);
      isItalic = (fsSelection & 0x01) !== 0;
    }
  }

  // 3. name -> Family, Subfamily, Full Name, PostScript Name
  const names = new Map<number, string>();
  const nameTbl = tables.get('name');
  if (nameTbl && nameTbl.offset + 6 <= bytes.length) {
    const count = view.getUint16(nameTbl.offset + 2, false);
    const stringOffset = nameTbl.offset + view.getUint16(nameTbl.offset + 4, false);

    // Prefer Platform 3 (Windows Unicode BMP) or Platform 0 (Unicode) over Mac Roman
    const priorityById = new Map<number, number>();
    for (let i = 0; i < count; i++) {
      const recOff = nameTbl.offset + 6 + i * 12;
      if (recOff + 12 > bytes.length) break;
      const platformId = view.getUint16(recOff, false);
      const encodingId = view.getUint16(recOff + 2, false);
      const languageId = view.getUint16(recOff + 4, false);
      const nameId = view.getUint16(recOff + 6, false);
      const length = view.getUint16(recOff + 8, false);
      const strRelOff = view.getUint16(recOff + 10, false);

      if (![1, 2, 4, 6, 16, 17].includes(nameId)) continue;
      const absStart = stringOffset + strRelOff;
      if (absStart + length > bytes.length) continue;

      let priority = 0;
      let decoded = '';
      if (platformId === 3 && (encodingId === 1 || encodingId === 10)) {
        priority = languageId === 0x0409 ? 10 : 8;
        decoded = decodeUtf16Be(bytes, absStart, length);
      } else if (platformId === 0) {
        priority = 7;
        decoded = decodeUtf16Be(bytes, absStart, length);
      } else if (platformId === 1 && encodingId === 0) {
        priority = 4;
        decoded = decodeLatin1(bytes, absStart, length);
      }

      if (decoded && priority > (priorityById.get(nameId) || 0)) {
        priorityById.set(nameId, priority);
        names.set(nameId, decoded);
      }
    }
  }

  const fallbackStem = fileName.replace(/\.(ttf|otf)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Custom Font';
  const familyName = names.get(16) || names.get(1) || fallbackStem;
  const subfamilyName = names.get(17) || names.get(2) || 'Regular';
  const displayName =
    names.get(4) ||
    (subfamilyName && subfamilyName.toLowerCase() !== 'regular'
      ? `${familyName} ${subfamilyName}`
      : familyName);
  const postScriptName =
    names.get(6) || displayName.replace(/[^A-Za-z0-9-]/g, '') || 'CustomFont';

  if (/italic|oblique/i.test(subfamilyName)) {
    isItalic = true;
  }

  // 4. cmap -> script coverage detection
  const cmapTbl = tables.get('cmap')!;
  const cmapRanges = parseCmapCoverage(bytes, cmapTbl.offset, cmapTbl.length);
  const hasCp = makeRangeChecker(cmapRanges);
  const hasAll = (cps: number[]) => cps.every((cp) => hasCp(cp));
  const hasAny = (cps: number[]) => cps.some((cp) => hasCp(cp));

  const scripts: UnicodeScriptCoverageBadge[] = [];
  if (hasAll([0x0041, 0x007a])) scripts.push('latin');
  if (hasAll([0x011f, 0x011e, 0x015f, 0x015e, 0x0131, 0x0130])) scripts.push('turkish');
  if (hasAll([0x0142, 0x010d, 0x0159])) scripts.push('central-eu');
  if (hasAll([0x0394, 0x03a9, 0x03b1])) scripts.push('greek');
  if (hasAll([0x0414, 0x0416, 0x042f])) scripts.push('cyrillic');
  if (hasAll([0x0639, 0x0645])) scripts.push('arabic');
  if (hasAny([0x4e2d, 0x65e5, 0xd55c])) scripts.push('cjk');
  if (hasAll([0x20ac, 0x00a3]) || hasCp(0x20ba)) scripts.push('currency');

  return {
    format,
    familyName,
    subfamilyName,
    displayName,
    postScriptName,
    glyphCount,
    weightClass,
    isItalic,
    isVariableFont: tables.has('fvar'),
    scripts,
    supportedCodePointsCheck: hasCp,
  };
}

/* ============================================================================
 * IndexedDB Persistence for User-Imported .TTF / .OTF Fonts
 * ========================================================================== */
function openFontVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(FONT_VAULT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(FONT_VAULT_STORE)) {
          db.createObjectStore(FONT_VAULT_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function makeCssFamilyForId(id: string): string {
  return `LocalPdfFont_${id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
}

export function loadFontVaultPreferences(): FontVaultPreferences {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_FONT_VAULT_PREFS };
    const raw = localStorage.getItem(FONT_PREFS_KEY);
    if (!raw) return { ...DEFAULT_FONT_VAULT_PREFS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_FONT_VAULT_PREFS, ...(parsed || {}) };
  } catch {
    return { ...DEFAULT_FONT_VAULT_PREFS };
  }
}

export function saveFontVaultPreferences(prefs: FontVaultPreferences): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FONT_PREFS_KEY, JSON.stringify(prefs));
    }
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Registers a font's raw `.ttf`/`.otf` bytes with the browser `FontFace` API so Direct Edit,
 * Forms overlays, and the Font Vault Type Tester render genuine WYSIWYG custom typography.
 */
export async function registerFontFaceInBrowser(
  cssFamily: string,
  bytes: Uint8Array
): Promise<boolean> {
  if (registeredCssFamilies.has(cssFamily)) return true;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return false;
  }
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const face = new FontFace(cssFamily, copy.buffer);
    await face.load();
    document.fonts.add(face);
    registeredCssFamilies.add(cssFamily);
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads raw `.ttf`/`.otf` bytes for any `VaultFontEntry` (hydrating built-in starter fonts
 * via `fetch` on first access, or returning cached IndexedDB bytes for imported fonts).
 */
export async function ensureVaultFontBytes(entry: VaultFontEntry): Promise<Uint8Array | null> {
  if (entry.bytes && entry.bytes.byteLength > 12) {
    hydratedBytesCache.set(entry.id, entry.bytes);
    await registerFontFaceInBrowser(entry.cssFamily, entry.bytes);
    return entry.bytes;
  }
  const cached = hydratedBytesCache.get(entry.id);
  if (cached) {
    await registerFontFaceInBrowser(entry.cssFamily, cached);
    return cached;
  }

  if (entry.source === 'builtin' && entry.builtinUrl && typeof fetch !== 'undefined') {
    try {
      const res = await fetch(entry.builtinUrl);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      hydratedBytesCache.set(entry.id, bytes);
      await registerFontFaceInBrowser(entry.cssFamily, bytes);
      return bytes;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Loads all Built-in Offline Unicode Fonts + User-Imported `.TTF`/`.OTF` Fonts from IndexedDB,
 * registering imported fonts with `document.fonts` for instant WYSIWYG display.
 */
export async function loadAllVaultFonts(): Promise<VaultFontEntry[]> {
  const db = await openFontVaultDb();
  let imported: VaultFontEntry[] = [];

  if (db) {
    imported = await new Promise<VaultFontEntry[]>((resolve) => {
      try {
        const tx = db.transaction(FONT_VAULT_STORE, 'readonly');
        const store = tx.objectStore(FONT_VAULT_STORE);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as VaultFontEntry[]) : [];
          resolve(
            rows.map((r) => ({
              ...r,
              bytes: r.bytes instanceof Uint8Array ? r.bytes : r.bytes ? new Uint8Array(r.bytes) : undefined,
            }))
          );
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    db.close();
  } else {
    imported = [...memoryImportedFonts];
  }

  imported.sort((a, b) => b.addedAt - a.addedAt);

  // Hydrate browser FontFaces for imported fonts + warm built-in Noto Sans in background
  for (const font of imported) {
    if (font.bytes) {
      hydratedBytesCache.set(font.id, font.bytes);
      void registerFontFaceInBrowser(font.cssFamily, font.bytes);
    }
  }

  const builtins = BUILTIN_UNICODE_FONTS.map((b) => ({
    ...b,
    bytes: hydratedBytesCache.get(b.id),
  }));

  return [...builtins, ...imported];
}

/**
 * Validates, parses, registers in browser `FontFace`, and persists a user `.TTF` / `.OTF` file.
 */
export async function importFontFileToVault(
  fileName: string,
  rawBytes: Uint8Array
): Promise<VaultFontEntry> {
  const bytes = new Uint8Array(rawBytes.byteLength);
  bytes.set(rawBytes);

  const meta = inspectFontBytes(bytes, fileName);
  const id = `ufont-${crypto.randomUUID()}`;
  const cssFamily = makeCssFamilyForId(id);

  const entry: VaultFontEntry = {
    id,
    familyName: meta.familyName,
    subfamilyName: meta.subfamilyName,
    displayName: meta.displayName,
    postScriptName: meta.postScriptName,
    fileName,
    format: meta.format,
    source: 'imported',
    cssFamily,
    byteLength: bytes.byteLength,
    glyphCount: meta.glyphCount,
    weightClass: meta.weightClass,
    isItalic: meta.isItalic,
    scripts: meta.scripts,
    addedAt: Date.now(),
    bytes,
  };

  hydratedBytesCache.set(entry.id, bytes);
  await registerFontFaceInBrowser(entry.cssFamily, bytes);

  const db = await openFontVaultDb();
  if (db) {
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(FONT_VAULT_STORE, 'readwrite');
        tx.objectStore(FONT_VAULT_STORE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed to save font to IndexedDB'));
      } catch (err) {
        reject(err);
      }
    });
    db.close();
  } else {
    memoryImportedFonts = [entry, ...memoryImportedFonts];
  }

  return entry;
}

/**
 * Deletes a user-imported font from IndexedDB and volatile cache.
 */
export async function deleteVaultFont(fontId: string): Promise<void> {
  hydratedBytesCache.delete(fontId);
  memoryImportedFonts = memoryImportedFonts.filter((f) => f.id !== fontId);

  const db = await openFontVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(FONT_VAULT_STORE, 'readwrite');
      tx.objectStore(FONT_VAULT_STORE).delete(fontId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

/**
 * Resolves font bytes by ID from a loaded `VaultFontEntry[]` list (hydrating built-ins on demand).
 */
export async function resolveVaultFontBytesById(
  fontId: string | null | undefined,
  vaultFonts: VaultFontEntry[]
): Promise<{ entry: VaultFontEntry; bytes: Uint8Array } | null> {
  if (!fontId) return null;
  const found = vaultFonts.find((f) => f.id === fontId);
  if (!found) return null;
  const bytes = await ensureVaultFontBytes(found);
  if (!bytes) return null;
  return { entry: found, bytes };
}

/**
 * Tests whether a `pdf-lib` `PDFFont` can cleanly encode all printable characters of `text`
 * (guards against missing exotic glyphs such as emoji/CJK in a Latin-only custom `.ttf`).
 */
export function canPdfFontEncodeText(pdfFont: PDFFont, text: string): boolean {
  try {
    const cleaned = text.replace(/\r?\n/g, ' ');
    if (!cleaned.trim()) return true;
    pdfFont.encodeText(cleaned);
    // Also verify width calculation succeeds cleanly
    const width = pdfFont.widthOfTextAtSize(cleaned, 12);
    return Number.isFinite(width);
  } catch {
    return false;
  }
}

/**
 * Checks whether a string contains characters outside PDF Standard 14 WinAnsi encoding
 * (e.g. Turkish `ğĞşŞıİ`, Polish `łńśćźż`, Czech, Greek, Cyrillic, Arabic, CJK, `₺`).
 */
export function hasNonWinAnsiChars(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const cp = text.charCodeAt(i);
    if (cp === 0x0a || cp === 0x0d || cp === 0x09) continue;
    if (cp >= 0x20 && cp <= 0x7e) continue;
    if (cp >= 0xa0 && cp <= 0xff) continue;
    if (cp === 0x20ac || cp === 0x2013 || cp === 0x2014 || cp === 0x2018 || cp === 0x2019 || cp === 0x201c || cp === 0x201d || cp === 0x2022) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * Returns CSS font-family stack for live browser preview of a Direct Edit / Form element.
 */
export function resolveLiveCssFontFamily(
  fallbackFamily: 'sans' | 'serif' | 'mono',
  customFontId: string | undefined,
  vaultFonts: VaultFontEntry[]
): string {
  const baseStack =
    fallbackFamily === 'serif'
      ? 'Georgia, "Times New Roman", serif'
      : fallbackFamily === 'mono'
        ? 'Consolas, "Courier New", monospace'
        : 'Inter, "Segoe UI", system-ui, sans-serif';
  if (!customFontId) return baseStack;
  const entry = vaultFonts.find((f) => f.id === customFontId);
  if (!entry) return baseStack;
  return `"${entry.cssFamily}", ${baseStack}`;
}
