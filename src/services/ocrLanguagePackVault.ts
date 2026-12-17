import type { OcrLanguagePackInfo } from '../types/pdf';

const OCR_PACK_DB_NAME = 'localpdf_ocr_lang_packs_v1';
const OCR_PACK_STORE = 'packs';
const TESSERACT_IDB_BRIDGE_DB = 'keyval-store';
const TESSERACT_IDB_BRIDGE_STORE = 'keyval';
export const TESSERACT_BRIDGE_CACHE_PATH = 'localpdf_ocr_bridge';
export const BUNDLED_OCR_LANG_CODES = new Set(['eng', 'tur', 'deu']);

export interface OcrCatalogEntry {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  approxSizeMb: number;
  bundledUrl?: string;
  bundledBytes?: number;
}

export const OCR_LANGUAGE_CATALOG: OcrCatalogEntry[] = [
  {
    code: 'eng',
    name: 'English',
    nativeName: 'English',
    script: 'Latin',
    approxSizeMb: 1.9,
    bundledUrl: './tesseract/tessdata/eng.traineddata.gz',
    bundledBytes: 1984273,
  },
  {
    code: 'tur',
    name: 'Turkish',
    nativeName: 'Türkçe',
    script: 'Latin (ğşİı)',
    approxSizeMb: 2.1,
    bundledUrl: './tesseract/tessdata/tur.traineddata.gz',
    bundledBytes: 2141291,
  },
  {
    code: 'deu',
    name: 'German',
    nativeName: 'Deutsch',
    script: 'Latin (äöüß)',
    approxSizeMb: 1.3,
    bundledUrl: './tesseract/tessdata/deu.traineddata.gz',
    bundledBytes: 1333102,
  },
  { code: 'fra', name: 'French', nativeName: 'Français', script: 'Latin', approxSizeMb: 1.4 },
  { code: 'spa', name: 'Spanish', nativeName: 'Español', script: 'Latin', approxSizeMb: 1.8 },
  { code: 'ita', name: 'Italian', nativeName: 'Italiano', script: 'Latin', approxSizeMb: 1.9 },
  { code: 'por', name: 'Portuguese', nativeName: 'Português', script: 'Latin', approxSizeMb: 1.5 },
  { code: 'nld', name: 'Dutch', nativeName: 'Nederlands', script: 'Latin', approxSizeMb: 2.4 },
  { code: 'pol', name: 'Polish', nativeName: 'Polski', script: 'Latin (CE)', approxSizeMb: 2.1 },
  { code: 'ces', name: 'Czech', nativeName: 'Čeština', script: 'Latin (CE)', approxSizeMb: 2.0 },
  { code: 'rus', name: 'Russian', nativeName: 'Русский', script: 'Cyrillic', approxSizeMb: 2.5 },
  { code: 'ukr', name: 'Ukrainian', nativeName: 'Українська', script: 'Cyrillic', approxSizeMb: 2.2 },
  { code: 'ell', name: 'Greek', nativeName: 'Ελληνικά', script: 'Greek', approxSizeMb: 1.5 },
  { code: 'ara', name: 'Arabic', nativeName: 'العربية', script: 'Arabic', approxSizeMb: 1.3 },
  { code: 'jpn', name: 'Japanese', nativeName: '日本語', script: 'CJK', approxSizeMb: 2.4 },
  { code: 'chi_sim', name: 'Chinese (Simplified)', nativeName: '简体中文', script: 'CJK', approxSizeMb: 2.4 },
];

interface StoredOcrPackRecord {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  source: 'cached' | 'imported';
  fileName: string;
  isGzipped: boolean;
  byteLength: number;
  installedAt: number;
  bytes: Uint8Array;
}

const bundledBytesCache = new Map<string, Uint8Array>();
const memoryPackStore = new Map<string, StoredOcrPackRecord>();

export function isGzipBytes(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

/**
 * Validates that an uploaded or downloaded buffer is a genuine `.traineddata` or `.traineddata.gz`
 * Tesseract LSTM model (rejecting HTML error pages, PDFs, ZIPs, images, or truncated payloads).
 */
export function validateTrainedDataBytes(
  bytes: Uint8Array,
  fileName: string
): { isGzipped: boolean; entryCount?: number } {
  if (!bytes || bytes.byteLength < 64) {
    throw new Error(`"${fileName}" is too small to be a valid Tesseract .traineddata model.`);
  }

  // Reject common non-model file headers
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    throw new Error(`"${fileName}" is a PDF document, not a Tesseract .traineddata file.`);
  }
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    throw new Error(
      `"${fileName}" is a ZIP archive. Please extract the .traineddata or .traineddata.gz file inside it first.`
    );
  }
  if (bytes[0] === 0x3c) {
    // Starts with '<' (HTML / XML error page)
    throw new Error(`"${fileName}" appears to be HTML/XML rather than a binary .traineddata file.`);
  }

  if (isGzipBytes(bytes)) {
    return { isGzipped: true };
  }

  // Uncompressed Tesseract TessdataManager header: uint32 LE entry count (1..64)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entryCount = view.getUint32(0, true);
  if (entryCount >= 1 && entryCount <= 64 && bytes.byteLength >= 4 + entryCount * 8) {
    return { isGzipped: false, entryCount };
  }

  throw new Error(
    `"${fileName}" does not match a valid Tesseract .traineddata or .traineddata.gz header.`
  );
}

/**
 * Infers a clean Tesseract ISO language code from a filename such as
 * `tur.traineddata.gz`, `chi_sim.traineddata`, or `deu_fast.traineddata.gz`.
 */
export function inferLanguageCodeFromFileName(fileName: string): string {
  const base = fileName
    .trim()
    .replace(/^.*[\\/]/, '')
    .replace(/\.traineddata(\.gz)?$/i, '')
    .replace(/\.gz$/i, '')
    .toLowerCase();

  const exactCatalog = OCR_LANGUAGE_CATALOG.find((c) => c.code === base);
  if (exactCatalog) return exactCatalog.code;

  // Match leading known code prefix (e.g. "tur_fast" -> "tur", "chi_sim_best" -> "chi_sim")
  for (const item of OCR_LANGUAGE_CATALOG) {
    if (base.startsWith(`${item.code}_`) || base.startsWith(`${item.code}-`)) {
      return item.code;
    }
  }

  const cleaned = base.replace(/[^a-z0-9_]/g, '').slice(0, 12);
  return cleaned || 'custom';
}

function openOcrPackDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(OCR_PACK_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(OCR_PACK_STORE)) {
          db.createObjectStore(OCR_PACK_STORE, { keyPath: 'code' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readAllStoredRecords(): Promise<StoredOcrPackRecord[]> {
  const db = await openOcrPackDb();
  if (!db) {
    return Array.from(memoryPackStore.values());
  }
  const rows = await new Promise<StoredOcrPackRecord[]>((resolve) => {
    try {
      const tx = db.transaction(OCR_PACK_STORE, 'readonly');
      const req = tx.objectStore(OCR_PACK_STORE).getAll();
      req.onsuccess = () => {
        const raw = Array.isArray(req.result) ? (req.result as StoredOcrPackRecord[]) : [];
        resolve(
          raw.map((r) => ({
            ...r,
            bytes: r.bytes instanceof Uint8Array ? r.bytes : new Uint8Array(r.bytes),
          }))
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
  db.close();
  return rows;
}

async function putStoredRecord(rec: StoredOcrPackRecord): Promise<void> {
  memoryPackStore.set(rec.code, rec);
  const db = await openOcrPackDb();
  if (!db) return;
  await new Promise<void>((resolve, reject) => {
    try {
      const tx = db.transaction(OCR_PACK_STORE, 'readwrite');
      tx.objectStore(OCR_PACK_STORE).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to store OCR language pack'));
    } catch (err) {
      reject(err);
    }
  });
  db.close();
}

async function deleteStoredRecord(code: string): Promise<void> {
  memoryPackStore.delete(code);
  const db = await openOcrPackDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(OCR_PACK_STORE, 'readwrite');
      tx.objectStore(OCR_PACK_STORE).delete(code);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

/**
 * Lists all 16 catalog OCR languages plus any custom imported `.traineddata` packs,
 * reporting exact offline installation status (`bundled`, `cached`, `imported`, or `remote`).
 */
export async function listOcrLanguagePacks(): Promise<OcrLanguagePackInfo[]> {
  const stored = await readAllStoredRecords();
  const storedByCode = new Map(stored.map((r) => [r.code, r]));
  const result: OcrLanguagePackInfo[] = [];

  for (const cat of OCR_LANGUAGE_CATALOG) {
    const hit = storedByCode.get(cat.code);
    if (hit) {
      result.push({
        code: cat.code,
        name: cat.name,
        nativeName: cat.nativeName,
        script: cat.script,
        approxSizeMb: Number((hit.byteLength / (1024 * 1024)).toFixed(1)),
        source: hit.source,
        installedBytes: hit.byteLength,
        isGzipped: hit.isGzipped,
        installedAt: hit.installedAt,
        bundledUrl: cat.bundledUrl,
        fileName: hit.fileName,
      });
    } else if (cat.bundledUrl) {
      result.push({
        code: cat.code,
        name: cat.name,
        nativeName: cat.nativeName,
        script: cat.script,
        approxSizeMb: cat.approxSizeMb,
        source: 'bundled',
        installedBytes: cat.bundledBytes || Math.round(cat.approxSizeMb * 1024 * 1024),
        isGzipped: true,
        installedAt: 0,
        bundledUrl: cat.bundledUrl,
        fileName: `${cat.code}.traineddata.gz`,
      });
    } else {
      result.push({
        code: cat.code,
        name: cat.name,
        nativeName: cat.nativeName,
        script: cat.script,
        approxSizeMb: cat.approxSizeMb,
        source: 'remote',
        installedBytes: 0,
        isGzipped: true,
        installedAt: 0,
        fileName: `${cat.code}.traineddata.gz`,
      });
    }
  }

  // Append any custom-named imported language packs outside the 16-language catalog
  for (const rec of stored) {
    if (!OCR_LANGUAGE_CATALOG.some((c) => c.code === rec.code)) {
      result.push({
        code: rec.code,
        name: rec.name,
        nativeName: rec.nativeName,
        script: rec.script,
        approxSizeMb: Number((rec.byteLength / (1024 * 1024)).toFixed(1)),
        source: 'imported',
        installedBytes: rec.byteLength,
        isGzipped: rec.isGzipped,
        installedAt: rec.installedAt,
        fileName: rec.fileName,
      });
    }
  }

  return result;
}

/**
 * Validates and persists a user-supplied `.traineddata` or `.traineddata.gz` file into IndexedDB
 * for permanent air-gapped offline OCR!
 */
export async function importTrainedDataFileToVault(
  fileName: string,
  rawBytes: Uint8Array,
  overrideCode?: string
): Promise<OcrLanguagePackInfo> {
  const bytes = new Uint8Array(rawBytes.byteLength);
  bytes.set(rawBytes);

  const { isGzipped } = validateTrainedDataBytes(bytes, fileName);
  const code = (overrideCode || inferLanguageCodeFromFileName(fileName)).toLowerCase();
  const cat = OCR_LANGUAGE_CATALOG.find((c) => c.code === code);

  const rec: StoredOcrPackRecord = {
    code,
    name: cat?.name || `Custom (${code.toUpperCase()})`,
    nativeName: cat?.nativeName || code,
    script: cat?.script || 'Custom LSTM',
    source: 'imported',
    fileName,
    isGzipped,
    byteLength: bytes.byteLength,
    installedAt: Date.now(),
    bytes,
  };

  await putStoredRecord(rec);

  return {
    code: rec.code,
    name: rec.name,
    nativeName: rec.nativeName,
    script: rec.script,
    approxSizeMb: Number((rec.byteLength / (1024 * 1024)).toFixed(1)),
    source: 'imported',
    installedBytes: rec.byteLength,
    isGzipped: rec.isGzipped,
    installedAt: rec.installedAt,
    fileName: rec.fileName,
  };
}

const OCR_SOURCE_CONFIG_KEY = 'localpdf_ocr_pack_source_v1';
export const DEFAULT_SELF_HOSTED_TESSDATA_BASE = './tesseract/tessdata';

export interface OcrPackSourceConfig {
  baseUrl: string;
  allowPublicCdnFallback: boolean;
}

function readEnvString(key: string): string | undefined {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const raw = env?.[key];
    return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : undefined;
  } catch {
    return undefined;
  }
}

export function getDefaultOcrPackSourceConfig(): OcrPackSourceConfig {
  const envBase = readEnvString('VITE_OCR_TESSDATA_BASE_URL');
  const envCdn = readEnvString('VITE_OCR_ALLOW_PUBLIC_CDN');
  return {
    baseUrl: (envBase || DEFAULT_SELF_HOSTED_TESSDATA_BASE).replace(/\/+$/, ''),
    allowPublicCdnFallback: envCdn === 'true' || envCdn === '1',
  };
}

export function getOcrPackSourceConfig(): OcrPackSourceConfig {
  const defaults = getDefaultOcrPackSourceConfig();
  try {
    const raw = localStorage.getItem(OCR_SOURCE_CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<OcrPackSourceConfig>;
    const cleanBase =
      typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
        ? parsed.baseUrl.trim().replace(/\/+$/, '')
        : defaults.baseUrl;
    return {
      baseUrl: cleanBase,
      allowPublicCdnFallback:
        typeof parsed.allowPublicCdnFallback === 'boolean'
          ? parsed.allowPublicCdnFallback
          : defaults.allowPublicCdnFallback,
    };
  } catch {
    return defaults;
  }
}

export function saveOcrPackSourceConfig(next: Partial<OcrPackSourceConfig>): OcrPackSourceConfig {
  const current = getOcrPackSourceConfig();
  const defaults = getDefaultOcrPackSourceConfig();
  const merged: OcrPackSourceConfig = {
    baseUrl:
      typeof next.baseUrl === 'string'
        ? (next.baseUrl.trim() || defaults.baseUrl).replace(/\/+$/, '')
        : current.baseUrl,
    allowPublicCdnFallback:
      typeof next.allowPublicCdnFallback === 'boolean'
        ? next.allowPublicCdnFallback
        : current.allowPublicCdnFallback,
  };
  try {
    localStorage.setItem(OCR_SOURCE_CONFIG_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota errors
  }
  return merged;
}

export function resolveOcrPackDownloadUrls(
  code: string,
  config: OcrPackSourceConfig = getOcrPackSourceConfig()
): string[] {
  const cleanCode = code.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const base = (config.baseUrl || DEFAULT_SELF_HOSTED_TESSDATA_BASE).replace(/\/+$/, '');
  const urls = [`${base}/${cleanCode}.traineddata.gz`];
  if (config.allowPublicCdnFallback) {
    urls.push(
      `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${cleanCode}/4.0.0_best_int/${cleanCode}.traineddata.gz`
    );
  }
  return urls;
}

/**
 * Downloads an Apache-2.0 Tesseract LSTM language pack from your configured self-hosted
 * base URL (`VITE_OCR_TESSDATA_BASE_URL` or `./tesseract/tessdata`) — with optional
 * public CDN fallback only when explicitly enabled — and permanently caches it in IndexedDB
 * for 100% offline use thereafter.
 */
export async function downloadAndCacheLanguagePack(
  code: string,
  onProgress?: (fraction: number) => void,
  overrideConfig?: OcrPackSourceConfig
): Promise<OcrLanguagePackInfo> {
  const cleanCode = code.trim().toLowerCase();
  const cat = OCR_LANGUAGE_CATALOG.find((c) => c.code === cleanCode);
  const cfg = overrideConfig ?? getOcrPackSourceConfig();
  const candidateUrls = resolveOcrPackDownloadUrls(cleanCode, cfg);
  const fileName = `${cleanCode}.traineddata.gz`;

  let bytes: Uint8Array | null = null;
  let lastError = '';

  for (const url of candidateUrls) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        lastError = `HTTP ${response.status} from ${url}`;
        continue;
      }

      const contentLength = Number(response.headers.get('content-length') || 0);
      let downloaded: Uint8Array;

      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            if (contentLength > 0) {
              onProgress?.(Math.min(0.98, received / contentLength));
            } else {
              onProgress?.(
                Math.min(0.9, received / Math.max(1, (cat?.approxSizeMb || 2) * 1024 * 1024))
              );
            }
          }
        }

        downloaded = new Uint8Array(received);
        let offset = 0;
        for (const c of chunks) {
          downloaded.set(c, offset);
          offset += c.byteLength;
        }
      } else {
        downloaded = new Uint8Array(await response.arrayBuffer());
      }

      // Guard against SPA hosts returning 200 OK with index.html instead of binary .traineddata.gz
      validateTrainedDataBytes(downloaded, fileName);
      bytes = downloaded;
      break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  if (!bytes) {
    throw new Error(
      cfg.allowPublicCdnFallback
        ? `Could not download "${cleanCode}" pack (${lastError}). You can drag-and-drop a local .traineddata file offline instead.`
        : `Self-hosted pack "${fileName}" was not found at "${cfg.baseUrl}" (${lastError || 'unavailable'}). Bundle it with "npm run ocr:fetch-packs -- ${cleanCode}", drag-and-drop a local .traineddata file, or enable optional CDN fallback below.`
    );
  }

  const { isGzipped } = validateTrainedDataBytes(bytes, fileName);

  const rec: StoredOcrPackRecord = {
    code: cleanCode,
    name: cat?.name || cleanCode.toUpperCase(),
    nativeName: cat?.nativeName || cleanCode,
    script: cat?.script || 'LSTM',
    source: 'cached',
    fileName,
    isGzipped,
    byteLength: bytes.byteLength,
    installedAt: Date.now(),
    bytes,
  };

  await putStoredRecord(rec);
  onProgress?.(1);

  return {
    code: rec.code,
    name: rec.name,
    nativeName: rec.nativeName,
    script: rec.script,
    approxSizeMb: Number((rec.byteLength / (1024 * 1024)).toFixed(1)),
    source: 'cached',
    installedBytes: rec.byteLength,
    isGzipped: rec.isGzipped,
    installedAt: rec.installedAt,
    fileName: rec.fileName,
  };
}

/**
 * Deletes a cached or imported language pack from IndexedDB (bundled packs remain available).
 */
export async function deleteCachedLanguagePack(code: string): Promise<void> {
  const clean = code.trim().toLowerCase();
  await deleteStoredRecord(clean);
  await removeStagedTesseractLanguage(clean);
}

/* ============================================================================
 * Tesseract.js v7 Worker Bridge (`keyval-store` / `keyval`)
 * Bypasses upstream tesseract.js v7.0.0 bug where passing `{ code, data }` arrays
 * to `createWorker` stringifies `l.data` instead of `l.code` inside `initialize`.
 * ========================================================================== */
function openTesseractBridgeDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(TESSERACT_IDB_BRIDGE_DB);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TESSERACT_IDB_BRIDGE_STORE)) {
          db.createObjectStore(TESSERACT_IDB_BRIDGE_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TESSERACT_IDB_BRIDGE_STORE)) {
          db.close();
          resolve(null);
          return;
        }
        resolve(db);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function stageLanguagesForTesseractWorker(
  entries: Array<{ code: string; data: Uint8Array }>
): Promise<boolean> {
  const db = await openTesseractBridgeDb();
  if (!db) return false;
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TESSERACT_IDB_BRIDGE_STORE, 'readwrite');
      const store = tx.objectStore(TESSERACT_IDB_BRIDGE_STORE);
      for (const item of entries) {
        store.put(item.data, `${TESSERACT_BRIDGE_CACHE_PATH}/${item.code}.traineddata`);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to stage OCR pack for worker'));
    });
    return true;
  } finally {
    db.close();
  }
}

export async function removeStagedTesseractLanguage(code: string): Promise<void> {
  const db = await openTesseractBridgeDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(TESSERACT_IDB_BRIDGE_STORE, 'readwrite');
      tx.objectStore(TESSERACT_IDB_BRIDGE_STORE).delete(
        `${TESSERACT_BRIDGE_CACHE_PATH}/${code}.traineddata`
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function hasStoredCustomOverride(code: string): Promise<boolean> {
  const stored = await readAllStoredRecords();
  return stored.some((r) => r.code === code.trim().toLowerCase());
}

/**
 * Loads raw binary bytes for an installed (bundled, cached, or imported) language pack.
 */
export async function getInstalledLanguagePackBytes(code: string): Promise<Uint8Array | null> {
  const cleanCode = code.trim().toLowerCase();
  const stored = await readAllStoredRecords();
  const hit = stored.find((r) => r.code === cleanCode);
  if (hit && hit.bytes.byteLength > 0) {
    return hit.bytes;
  }

  const cachedBundled = bundledBytesCache.get(cleanCode);
  if (cachedBundled) return cachedBundled;

  const cat = OCR_LANGUAGE_CATALOG.find((c) => c.code === cleanCode);
  if (cat?.bundledUrl && typeof fetch !== 'undefined') {
    const res = await fetch(cat.bundledUrl);
    if (res.ok) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      bundledBytesCache.set(cleanCode, bytes);
      return bytes;
    }
  }

  return null;
}

/**
 * Resolves 1 or more OCR language codes (e.g. `['eng', 'tur']`) into an array of
 * `{ code, data }` payloads ready for 100% offline `tesseract.js` initialization.
 * If a requested pack is not yet cached locally, downloads & caches it automatically on first use.
 */
export async function resolveOcrLanguagesForWorker(
  langCodes: string[],
  onDownloadProgress?: (code: string, fraction: number) => void
): Promise<Array<{ code: string; data: Uint8Array }>> {
  const uniqueCodes = Array.from(
    new Set(
      langCodes
        .flatMap((c) => c.split('+'))
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean)
    )
  );
  const codes = uniqueCodes.length > 0 ? uniqueCodes : ['eng'];

  const resolved: Array<{ code: string; data: Uint8Array }> = [];
  for (const code of codes) {
    let bytes = await getInstalledLanguagePackBytes(code);
    if (!bytes) {
      await downloadAndCacheLanguagePack(code, (f) => onDownloadProgress?.(code, f));
      bytes = await getInstalledLanguagePackBytes(code);
    }
    if (!bytes) {
      throw new Error(`Language pack "${code}" could not be loaded offline.`);
    }
    // Pass a clean copy because WebWorker postMessage may detach transferred buffers
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    resolved.push({ code, data: copy });
  }
  return resolved;
}

/**
 * Computes total offline storage summary across bundled & IndexedDB-cached/imported packs.
 */
export function summarizeOcrPackStorage(packs: OcrLanguagePackInfo[]): {
  bundledCount: number;
  offlineReadyCount: number;
  cachedOrImportedCount: number;
  cachedOrImportedBytes: number;
  totalOfflineBytes: number;
} {
  let bundledCount = 0;
  let cachedOrImportedCount = 0;
  let cachedOrImportedBytes = 0;
  let totalOfflineBytes = 0;

  for (const p of packs) {
    if (p.source === 'bundled') {
      bundledCount++;
      totalOfflineBytes += p.installedBytes;
    } else if (p.source === 'cached' || p.source === 'imported') {
      cachedOrImportedCount++;
      cachedOrImportedBytes += p.installedBytes;
      totalOfflineBytes += p.installedBytes;
    }
  }

  return {
    bundledCount,
    offlineReadyCount: bundledCount + cachedOrImportedCount,
    cachedOrImportedCount,
    cachedOrImportedBytes,
    totalOfflineBytes,
  };
}
