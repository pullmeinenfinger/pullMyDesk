import { PDFDocument, type PDFPage, type PDFFont, StandardFonts, rgb } from 'pdf-lib';
import { buildDeflatedZipArchive } from './batchEngine';
import { openPdfForRendering } from './pdfEngine';
import { encryptPdfBytes } from './pdfSecurityEngine';
import { signPdfWithCertificate } from './digitalSignatureEngine';
import { stampVectorQrOntoPdf } from './qrCodeEngine';
import type { LocalSigningCertificate } from '../types/pdf';
import {
  extractDocumentPagesText,
  parseInvoiceOrReceiptFromPages,
  parseLocalizedMoney,
} from './documentIntelligenceEngine';
import {
  buildLedgerRowFromEInvoiceXml,
  extractStructuredEInvoiceFromPdfBytes,
} from './ledgerIntelligenceEngine';
import {
  createStarterWorkspaceForCountry,
  type LedgerColumnDef,
  type LedgerRow,
  type LedgerWorkspaceDoc,
  type LedgerWorkspaceSchema,
} from './ledgerPresets';

/* ============================================================================
 * Phase 21 — General CSV Entity, Bookkeeping & Personnel Management Engine
 * 100% Local-First • Zero DB Lock-In • Plain CSV + Editable Schema + PDF Vault
 * ========================================================================== */

const LEDGER_IDB_NAME = 'localpdf_ledger_studio_v1';
const WS_STORE = 'workspaces';
const PDF_STORE = 'linked_pdfs';

function openLedgerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(LEDGER_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(WS_STORE)) {
        db.createObjectStore(WS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(PDF_STORE)) {
        db.createObjectStore(PDF_STORE, { keyPath: 'sha256' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
  });
}

export interface StoredLinkedPdf {
  sha256: string;
  fileName: string;
  bytes: Uint8Array;
  savedAt: number;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const hashBuf = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function saveLinkedPdfBlob(
  fileName: string,
  bytes: Uint8Array
): Promise<{ sha256: string; fileName: string }> {
  const sha256 = await sha256Hex(bytes);
  try {
    const db = await openLedgerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PDF_STORE, 'readwrite');
      tx.objectStore(PDF_STORE).put({
        sha256,
        fileName,
        bytes: new Uint8Array(bytes),
        savedAt: Date.now(),
      } satisfies StoredLinkedPdf);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore quota errors
  }
  return { sha256, fileName };
}

export async function loadLinkedPdfBlob(sha256: string): Promise<StoredLinkedPdf | null> {
  if (!sha256) return null;
  try {
    const db = await openLedgerDb();
    const res = await new Promise<StoredLinkedPdf | null>((resolve, reject) => {
      const tx = db.transaction(PDF_STORE, 'readonly');
      const req = tx.objectStore(PDF_STORE).get(sha256);
      req.onsuccess = () => resolve((req.result as StoredLinkedPdf) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function loadAllLedgerWorkspaces(): Promise<LedgerWorkspaceDoc[]> {
  try {
    const db = await openLedgerDb();
    const list = await new Promise<LedgerWorkspaceDoc[]>((resolve, reject) => {
      const tx = db.transaction(WS_STORE, 'readonly');
      const req = tx.objectStore(WS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as LedgerWorkspaceDoc[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (list.length > 0) {
      return list
        .map((ws) => ({
          ...ws,
          records: ws.records.map((r) => recomputeLedgerRow(r, ws.schema.ledgerColumns)),
        }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
    }
  } catch {
    // fallback below
  }

  const starter = createStarterWorkspaceForCountry('TR', 'bookkeeping');
  starter.records = starter.records.map((r) => recomputeLedgerRow(r, starter.schema.ledgerColumns));
  await saveLedgerWorkspace(starter);
  return [starter];
}

export async function saveLedgerWorkspace(ws: LedgerWorkspaceDoc): Promise<void> {
  const stamped: LedgerWorkspaceDoc = { ...ws, updatedAt: Date.now() };
  try {
    const db = await openLedgerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WS_STORE, 'readwrite');
      tx.objectStore(WS_STORE).put(stamped);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore storage errors
  }
}

export async function deleteLedgerWorkspace(id: string): Promise<void> {
  try {
    const db = await openLedgerDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WS_STORE, 'readwrite');
      tx.objectStore(WS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

/* ============================================================================
 * 1. Safe Recursive-Descent Formula Evaluator (Zero eval / Zero Function)
 * ========================================================================== */
export function parseNumericCell(raw: string | undefined): number {
  if (!raw) return 0;
  const parsed = parseLocalizedMoney(raw);
  return parsed !== null && Number.isFinite(parsed) ? parsed : 0;
}

export function evaluateSafeArithmeticFormula(
  expression: string,
  variables: Record<string, number>
): number {
  const tokens: string[] = [];
  const re = /\s*([A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[+\-*/()])\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(expression)) !== null) {
    tokens.push(m[1]);
  }
  if (tokens.length === 0) return 0;

  let pos = 0;

  const parseExpr = (): number => {
    let left = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const right = parseFactor();
      if (op === '*') left *= right;
      else left = Math.abs(right) > 1e-12 ? left / right : 0;
    }
    return left;
  };

  const parseFactor = (): number => {
    if (pos >= tokens.length) return 0;
    const tok = tokens[pos];
    if (tok === '+') {
      pos++;
      return parseFactor();
    }
    if (tok === '-') {
      pos++;
      return -parseFactor();
    }
    if (tok === '(') {
      pos++;
      const v = parseExpr();
      if (tokens[pos] === ')') pos++;
      return v;
    }
    pos++;
    if (/^\d/.test(tok)) {
      const n = parseFloat(tok);
      return Number.isFinite(n) ? n : 0;
    }
    return variables[tok] ?? 0;
  };

  const result = parseExpr();
  return Number.isFinite(result) ? Math.round(result * 100) / 100 : 0;
}

export function recomputeLedgerRow(
  row: LedgerRow,
  columns: LedgerColumnDef[]
): LedgerRow {
  const next: LedgerRow = { ...row };
  const vars: Record<string, number> = {};

  for (const col of columns) {
    if (col.type !== 'formula') {
      vars[col.key] = parseNumericCell(next[col.key]);
    }
  }

  // Evaluate formula columns sequentially so later formulas can reference earlier formula outputs
  for (const col of columns) {
    if (col.type === 'formula' && col.formula) {
      const val = evaluateSafeArithmeticFormula(col.formula, vars);
      vars[col.key] = val;
      next[col.key] = val.toFixed(2);
    }
  }

  return next;
}

/* ============================================================================
 * 2. International RFC 4180 CSV Parser & UTF-8 BOM Excel Serializer
 * ========================================================================== */
function escapeCsvValue(val: string, delimiter: ',' | ';'): string {
  const s = String(val ?? '');
  if (s.includes(delimiter) || /["\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeTableToCsvBytes(
  headers: string[],
  rows: string[][],
  delimiter: ',' | ';'
): Uint8Array {
  const lines: string[] = [
    headers.map((h) => escapeCsvValue(h, delimiter)).join(delimiter),
    ...rows.map((r) => r.map((c) => escapeCsvValue(c, delimiter)).join(delimiter)),
  ];
  const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
  const body = new TextEncoder().encode(lines.join('\r\n'));
  const out = new Uint8Array(bom.byteLength + body.byteLength);
  out.set(bom, 0);
  out.set(body, bom.byteLength);
  return out;
}

export function parseCsvText(rawText: string): { headers: string[]; rows: Record<string, string>[] } {
  const clean = rawText.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delim = semiCount > commaCount ? ';' : ',';

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) matrix.push(row);
  }

  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const obj: Record<string, string> = {};
    headers.forEach((h, cIdx) => {
      if (h) obj[h] = matrix[r][cIdx] ?? '';
    });
    rows.push(obj);
  }
  return { headers, rows };
}

export function exportEntitiesCsvBytes(ws: LedgerWorkspaceDoc): Uint8Array {
  const keys = ['id', ...ws.schema.entityColumns.map((c) => c.key)];
  const rows = ws.entities.map((e) => keys.map((k) => e[k] ?? ''));
  return serializeTableToCsvBytes(keys, rows, ws.schema.csvDelimiter);
}

export function exportLedgerCsvBytes(ws: LedgerWorkspaceDoc): Uint8Array {
  const entityMap = new Map(ws.entities.map((e) => [e.id, e]));
  const keys = [
    'id',
    'entity_id',
    'entity_name',
    ...ws.schema.ledgerColumns.map((c) => c.key),
    'pdf_file',
    'pdf_sha256',
  ];
  const rows = ws.records.map((rec) => {
    const computed = recomputeLedgerRow(rec, ws.schema.ledgerColumns);
    const ent = entityMap.get(computed.entity_id || '');
    const entName = ent ? ent[ws.schema.entityPrimaryNameKey] || '' : '';
    return keys.map((k) => (k === 'entity_name' ? entName : computed[k] ?? ''));
  });
  return serializeTableToCsvBytes(keys, rows, ws.schema.csvDelimiter);
}

export function exportAccountantCsvBytes(ws: LedgerWorkspaceDoc): Uint8Array {
  const entityMap = new Map(ws.entities.map((e) => [e.id, e]));
  const mapping = ws.schema.accountantExport;
  const headers = mapping.columns.map((c) => c.header);
  const rows = ws.records.map((rec) => {
    const computed = recomputeLedgerRow(rec, ws.schema.ledgerColumns);
    const ent = entityMap.get(computed.entity_id || '');
    return mapping.columns.map((col) => {
      if (col.sourceKey.startsWith('entity.')) {
        const ek = col.sourceKey.slice('entity.'.length);
        return (ent && ent[ek]) || col.fallback || '';
      }
      if (col.sourceKey === 'currency') {
        return computed.currency || ws.schema.currency || col.fallback || '';
      }
      return computed[col.sourceKey] || col.fallback || '';
    });
  });
  return serializeTableToCsvBytes(headers, rows, mapping.delimiter);
}

export async function exportPortableWorkspaceZipBytes(
  ws: LedgerWorkspaceDoc
): Promise<Uint8Array> {
  const utf8 = (s: string) => new TextEncoder().encode(s);
  const files: { name: string; bytes: Uint8Array; compress?: boolean }[] = [
    { name: 'schema.json', bytes: utf8(JSON.stringify(ws.schema, null, 2)) },
    { name: 'entities.csv', bytes: exportEntitiesCsvBytes(ws) },
    { name: 'ledger.csv', bytes: exportLedgerCsvBytes(ws) },
    {
      name: `accountant-${ws.schema.countryCode.toLowerCase()}.csv`,
      bytes: exportAccountantCsvBytes(ws),
    },
  ];

  const addedPdfNames = new Set<string>();
  for (const rec of ws.records) {
    if (!rec.pdf_sha256) continue;
    const blob = await loadLinkedPdfBlob(rec.pdf_sha256);
    if (!blob) continue;
    let cleanName = (rec.pdf_file || blob.fileName || `${rec.id}.pdf`).replace(/[\\/:*?"<>|]+/g, '_');
    if (addedPdfNames.has(cleanName)) {
      cleanName = `${rec.id.slice(0, 6)}_${cleanName}`;
    }
    addedPdfNames.add(cleanName);
    files.push({ name: `docs/${cleanName}`, bytes: blob.bytes, compress: false });
  }

  return buildDeflatedZipArchive(files);
}

/* ============================================================================
 * 3. Inbound PDF -> Entity Fuzzy Matcher & Ledger Row Builder
 * ========================================================================== */
function normalizeMatchToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9çğıöşüäöß]+/gi, '').trim();
}

export function findBestMatchingEntityInText(
  fullText: string,
  entities: LedgerRow[],
  schema: LedgerWorkspaceSchema
): { entity: LedgerRow | null; reason: string; score: number } {
  const normDoc = normalizeMatchToken(fullText);
  const lowerDoc = fullText.toLowerCase();
  let bestEntity: LedgerRow | null = null;
  let bestScore = 0;
  let bestReason = 'No automatic match (select manually)';

  for (const ent of entities) {
    let score = 0;
    let reason = '';

    for (let kIdx = 0; kIdx < schema.entityMatchKeys.length; kIdx++) {
      const key = schema.entityMatchKeys[kIdx];
      const val = (ent[key] || '').trim();
      if (val.length < 3) continue;
      const normVal = normalizeMatchToken(val);

      if (normVal.length >= 4 && normDoc.includes(normVal)) {
        const weight = key === schema.entityPrimaryNameKey ? 65 : 100 - kIdx * 10;
        if (weight > score) {
          score = weight;
          reason = `Matched ${key}: "${val}"`;
        }
      } else if (key === schema.entityPrimaryNameKey) {
        // Multi-word partial name match
        const words = val
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length >= 3 && !/^(gmbh|inc|llc|ltd|corp|a\.ş\.|şti)$/i.test(w));
        if (words.length > 0) {
          const hits = words.filter((w) => lowerDoc.includes(w)).length;
          const pct = Math.round((hits / words.length) * 60);
          if (pct >= 40 && pct > score) {
            score = pct;
            reason = `Matched name tokens (${hits}/${words.length})`;
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntity = ent;
      bestReason = reason;
    }
  }

  return { entity: bestEntity, reason: bestReason, score: bestScore };
}

export function buildCleanArchivalPdfName(
  row: LedgerRow,
  entity: LedgerRow | undefined,
  schema: LedgerWorkspaceSchema,
  fallbackName: string
): string {
  const datePart = (row.period || row.doc_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const entCode = (entity?.entity_code || '').replace(/[^a-z0-9_-]+/gi, '');
  const entName = (entity?.[schema.entityPrimaryNameKey] || 'Unmatched')
    .replace(/[^a-z0-9çğıöşüäöß_-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 26);
  const docTag = (row.doc_no || (schema.domain === 'payroll' ? 'PayStub' : 'Doc'))
    .replace(/[^a-z0-9_-]+/gi, '-')
    .slice(0, 22);
  const stem = [datePart, entCode, entName, docTag].filter(Boolean).join('_');
  return stem ? `${stem}.pdf` : fallbackName;
}

export async function matchPdfBytesToNewLedgerRow(
  pdfBytes: Uint8Array,
  originalFileName: string,
  ws: LedgerWorkspaceDoc,
  autoOcrScanned = false
): Promise<{
  row: LedgerRow;
  matchedEntityName: string;
  matchReason: string;
  extractionSource?: 'zugferd-xml' | 'text-parser';
}> {
  // Fast-path: If this is a hybrid ZUGFeRD / Factur-X / UBL e-Invoice PDF, ingest its exact embedded XML directly!
  try {
    const embeddedXml = await extractStructuredEInvoiceFromPdfBytes(pdfBytes);
    if (embeddedXml) {
      return await buildLedgerRowFromEInvoiceXml(embeddedXml, ws, originalFileName, pdfBytes);
    }
  } catch {
    // proceed to standard PDF text / OCR parser below
  }

  const proxy = await openPdfForRendering(pdfBytes);
  try {
    const pages = await extractDocumentPagesText(proxy, {
      autoOcrScanned,
      ocrLanguage: ws.schema.countryCode === 'TR' ? 'tur' : ws.schema.countryCode === 'DE' ? 'deu' : 'eng',
      maxPages: 6,
    });
    const fullText = pages.map((p) => p.fullText).join('\n');
    const parsed = parseInvoiceOrReceiptFromPages(pages, originalFileName);
    const match = findBestMatchingEntityInText(fullText, ws.entities, ws.schema);

    const today = new Date().toISOString().slice(0, 10);
    const draft: LedgerRow = {
      id: crypto.randomUUID(),
      entity_id: match.entity?.id || '',
      doc_date: parsed.invoiceDate || today,
      due_date: parsed.dueDate || parsed.invoiceDate || today,
      period: (parsed.invoiceDate || today).slice(0, 7),
      doc_no: parsed.invoiceNumber || originalFileName.replace(/\.pdf$/i, '').slice(0, 24),
      direction: match.entity?.role === 'Customer' ? 'Income' : 'Expense',
      status: ws.schema.domain === 'payroll' ? 'Issued' : 'Unpaid',
      notes: parsed.vendorName ? `Auto-parsed: ${parsed.vendorName}` : originalFileName,
      pdf_file: originalFileName,
      pdf_sha256: '',
    };

    // Populate default column values first, then parsed numeric figures
    for (const col of ws.schema.ledgerColumns) {
      if (draft[col.key] === undefined && col.defaultValue !== undefined) {
        draft[col.key] = col.defaultValue;
      }
    }

    if (ws.schema.domain === 'bookkeeping') {
      const netVal = parsed.subtotal > 0 ? parsed.subtotal : parsed.grandTotal;
      if (netVal > 0) draft[ws.schema.ledgerNetKey] = netVal.toFixed(2);
      if (parsed.taxRatePercent > 0) {
        for (const k of ['kdv_rate', 'mwst_rate', 'sales_tax_rate', 'tax_rate']) {
          if (ws.schema.ledgerColumns.some((c) => c.key === k)) {
            draft[k] = String(Math.round(parsed.taxRatePercent));
          }
        }
      }
      if (parsed.withholdingAmount > 0 && ws.schema.ledgerColumns.some((c) => c.key === 'withholding')) {
        draft.withholding = parsed.withholdingAmount.toFixed(2);
      }
    } else {
      // Payroll slip: seed base salary or parsed total
      const gross =
        parsed.subtotal > 0
          ? parsed.subtotal
          : parsed.grandTotal > 0
            ? parsed.grandTotal
            : parseNumericCell(match.entity?.base_salary);
      if (gross > 0) draft[ws.schema.ledgerNetKey] = gross.toFixed(2);
    }

    const computed = recomputeLedgerRow(draft, ws.schema.ledgerColumns);
    const cleanPdfName = buildCleanArchivalPdfName(
      computed,
      match.entity || undefined,
      ws.schema,
      originalFileName
    );
    const saved = await saveLinkedPdfBlob(cleanPdfName, pdfBytes);
    computed.pdf_file = saved.fileName;
    computed.pdf_sha256 = saved.sha256;

    return {
      row: computed,
      matchedEntityName: match.entity?.[ws.schema.entityPrimaryNameKey] || 'Unmatched',
      matchReason: match.reason,
      extractionSource: 'text-parser',
    };
  } finally {
    proxy.destroy();
  }
}

/* ============================================================================
 * 4. Outbound Batch PDF Mail-Merge Generator (Styled Vector OR AcroForm Template)
 *    + Optional Per-Entity Password Encryption (Phase 8 Security Engine)
 * ========================================================================== */
function sanitizeWinAnsi(str: string): string {
  // Transliterate Turkish/German diacritics cleanly for Helvetica StandardFonts fallback
  const map: Record<string, string> = {
    ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U',
    ä: 'ae', Ä: 'Ae', ß: 'ss', '₺': 'TRY ', '€': 'EUR ', '£': 'GBP ',
  };
  return str
    .replace(/[çÇğĞıİöÖşŞüÜäÄß₺€£]/g, (ch) => map[ch] || ch)
    .replace(/[^\x20-\x7e]/g, ' ');
}

function hasNonAsciiUnicode(str: string): boolean {
  return /[^\x20-\x7e]/.test(str);
}

/**
 * Draws text onto a pdf-lib page: uses pure vector StandardFonts for ASCII strings,
 * and seamlessly renders native Unicode glyphs (₺, €, £, ğ, ş, ı, İ, ç, ö, ü, ä, ß, é)
 * via 3x DPI (216-288 DPI) crisp offscreen Canvas PNG in Browser/Tauri runtimes!
 */
async function drawUnicodeAwareText(
  doc: PDFDocument,
  page: PDFPage,
  rawText: string,
  opts: {
    x: number;
    y: number;
    size: number;
    font: PDFFont;
    bold?: boolean;
    colorHex: string;
    colorRgb: ReturnType<typeof rgb>;
    alignRightAtX?: number;
  }
): Promise<void> {
  const text = String(rawText ?? '');
  if (!text) return;

  const canUseCanvas =
    hasNonAsciiUnicode(text) &&
    typeof document !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined';

  if (canUseCanvas) {
    try {
      const scale = 3.2; // ~230+ DPI crisp glyph rendering
      const fontSpec = `${opts.bold ? '700' : '400'} ${opts.size * scale}px "Segoe UI", Inter, Roboto, Arial, sans-serif`;
      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      if (mCtx) {
        mCtx.font = fontSpec;
        const measured = mCtx.measureText(text);
        const padX = Math.ceil(4 * scale);
        const wPx = Math.max(8, Math.ceil(measured.width) + padX * 2);
        const hPx = Math.max(12, Math.ceil(opts.size * 1.45 * scale));
        measureCanvas.width = wPx;
        measureCanvas.height = hPx;
        const ctx = measureCanvas.getContext('2d');
        if (ctx) {
          ctx.font = fontSpec;
          ctx.fillStyle = opts.colorHex;
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(text, padX, Math.round(opts.size * 1.08 * scale));
          const dataUrl = measureCanvas.toDataURL('image/png');
          const b64 = dataUrl.split(',')[1];
          const bin = atob(b64);
          const pngBytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) pngBytes[i] = bin.charCodeAt(i);
          const img = await doc.embedPng(pngBytes);
          const drawW = wPx / scale;
          const drawH = hPx / scale;
          const drawX =
            opts.alignRightAtX !== undefined ? opts.alignRightAtX - drawW + 4 : opts.x - 4;
          page.drawImage(img, {
            x: drawX,
            y: opts.y - opts.size * 0.34,
            width: drawW,
            height: drawH,
          });
          return;
        }
      }
    } catch {
      // fallback cleanly to ASCII vector text below
    }
  }

  const safe = sanitizeWinAnsi(text);
  const drawX =
    opts.alignRightAtX !== undefined
      ? opts.alignRightAtX - opts.font.widthOfTextAtSize(safe, opts.size)
      : opts.x;
  page.drawText(safe, {
    x: drawX,
    y: opts.y,
    size: opts.size,
    font: opts.font,
    color: opts.colorRgb,
  });
}

async function generateSingleStyledPdfForRecord(
  ws: LedgerWorkspaceDoc,
  rec: LedgerRow,
  entity: LedgerRow | undefined,
  companyHeader: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 Portrait
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const isPayroll = ws.schema.domain === 'payroll';
  const accent = isPayroll ? rgb(0.06, 0.46, 0.43) : rgb(0.14, 0.39, 0.92);
  const accentHex = isPayroll ? '#0f766e' : '#2563eb';

  // Header Banner
  page.drawRectangle({ x: 0, y: 742, width: 595.28, height: 100, color: accent });
  await drawUnicodeAwareText(doc, page, companyHeader || ws.name, {
    x: 42,
    y: 798,
    size: 18,
    font: fontBold,
    bold: true,
    colorHex: '#ffffff',
    colorRgb: rgb(1, 1, 1),
  });
  await drawUnicodeAwareText(
    doc,
    page,
    isPayroll
      ? `MONTHLY PAY STUB / SALARY STATEMENT — ${rec.period || rec.doc_date || ''}`
      : `OFFICIAL INVOICE / BILL SUMMARY — ${rec.doc_no || rec.id.slice(0, 8)}`,
    {
      x: 42,
      y: 774,
      size: 10.5,
      font: fontReg,
      colorHex: '#e0f2fe',
      colorRgb: rgb(0.88, 0.95, 1),
    }
  );
  await drawUnicodeAwareText(
    doc,
    page,
    `${ws.schema.countryCode} · Currency: ${ws.schema.currency} (${ws.schema.currencySymbol})`,
    {
      x: 42,
      y: 756,
      size: 9,
      font: fontReg,
      colorHex: '#dbeafe',
      colorRgb: rgb(0.82, 0.9, 1),
    }
  );

  // Entity Details Box
  let y = 710;
  page.drawText(isPayroll ? 'EMPLOYEE DETAILS' : 'CUSTOMER / VENDOR DETAILS', {
    x: 42,
    y,
    size: 10,
    font: fontBold,
    color: accent,
  });
  y -= 16;

  if (entity) {
    for (const col of ws.schema.entityColumns) {
      if (col.type === 'password') continue;
      const val = entity[col.key];
      if (!val) continue;
      await drawUnicodeAwareText(doc, page, `${col.label}:`, {
        x: 42,
        y,
        size: 9.5,
        font: fontBold,
        bold: true,
        colorHex: '#3f4c61',
        colorRgb: rgb(0.25, 0.3, 0.38),
      });
      await drawUnicodeAwareText(doc, page, val, {
        x: 185,
        y,
        size: 9.5,
        font: fontReg,
        colorHex: '#192433',
        colorRgb: rgb(0.1, 0.14, 0.2),
      });
      y -= 15;
    }
  } else {
    page.drawText('Unassigned Entity', { x: 42, y, size: 9.5, font: fontReg, color: rgb(0.45, 0.5, 0.58) });
    y -= 16;
  }

  // Divider
  y -= 10;
  page.drawLine({
    start: { x: 42, y },
    end: { x: 553, y },
    thickness: 1,
    color: rgb(0.82, 0.86, 0.91),
  });
  y -= 24;

  // Ledger Breakdown Table
  page.drawText(isPayroll ? 'EARNINGS & DEDUCTIONS BREAKDOWN' : 'FINANCIAL BREAKDOWN', {
    x: 42,
    y,
    size: 10.5,
    font: fontBold,
    color: accent,
  });
  y -= 18;

  const computed = recomputeLedgerRow(rec, ws.schema.ledgerColumns);
  for (const col of ws.schema.ledgerColumns) {
    const isTotal = col.key === ws.schema.ledgerTotalKey;
    const rawVal = computed[col.key] || '—';
    const displayVal =
      col.type === 'currency' || col.type === 'formula'
        ? `${ws.schema.currencySymbol}${rawVal} ${ws.schema.currency}`
        : rawVal;

    if (isTotal) {
      y -= 6;
      page.drawRectangle({
        x: 38,
        y: y - 7,
        width: 519,
        height: 26,
        color: rgb(0.93, 0.97, 1),
        borderColor: accent,
        borderWidth: 1,
      });
      await drawUnicodeAwareText(doc, page, col.label.toUpperCase(), {
        x: 46,
        y: y + 2,
        size: 11,
        font: fontBold,
        bold: true,
        colorHex: accentHex,
        colorRgb: accent,
      });
      await drawUnicodeAwareText(doc, page, displayVal, {
        x: 46,
        y: y + 1,
        size: 12,
        font: fontBold,
        bold: true,
        colorHex: '#0f172a',
        colorRgb: rgb(0.06, 0.1, 0.18),
        alignRightAtX: 548,
      });
      y -= 30;
    } else {
      await drawUnicodeAwareText(doc, page, col.label, {
        x: 46,
        y,
        size: 9.5,
        font: fontReg,
        colorHex: '#475569',
        colorRgb: rgb(0.28, 0.34, 0.42),
      });
      await drawUnicodeAwareText(doc, page, displayVal, {
        x: 46,
        y,
        size: 9.5,
        font: fontBold,
        bold: true,
        colorHex: '#192433',
        colorRgb: rgb(0.1, 0.14, 0.2),
        alignRightAtX: 548,
      });
      page.drawLine({
        start: { x: 42, y: y - 5 },
        end: { x: 553, y: y - 5 },
        thickness: 0.4,
        color: rgb(0.9, 0.92, 0.95),
      });
      y -= 18;
    }
    if (y < 120) break;
  }

  page.drawText(
    sanitizeWinAnsi(`Generated locally on ${new Date().toISOString().slice(0, 10)} via pullMyDesk Ledger`),
    { x: 42, y: 34, size: 8, font: fontReg, color: rgb(0.55, 0.6, 0.68) }
  );

  return doc.save({ useObjectStreams: true });
}

async function fillAcroFormTemplateForRecord(
  templateBytes: Uint8Array,
  ws: LedgerWorkspaceDoc,
  rec: LedgerRow,
  entity: LedgerRow | undefined
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(templateBytes, { ignoreEncryption: true });
  const form = doc.getForm();
  const computed = recomputeLedgerRow(rec, ws.schema.ledgerColumns);

  const flatData: Record<string, string> = {
    ...computed,
    currency: ws.schema.currency,
  };
  if (entity) {
    for (const [k, v] of Object.entries(entity)) {
      if (k !== 'id' && k !== 'pdf_password') {
        flatData[k] = v;
        flatData[`entity_${k}`] = v;
      }
    }
  }

  for (const field of form.getFields()) {
    const fname = field.getName();
    const normKey = fname.replace(/[{}]/g, '').trim();
    const val = flatData[normKey] ?? flatData[normKey.toLowerCase()];
    if (val === undefined) continue;
    try {
      const tf = form.getTextField(fname);
      tf.setText(sanitizeWinAnsi(String(val)));
    } catch {
      // ignore non-text fields
    }
  }

  try {
    form.flatten();
  } catch {
    // ignore if template has no appearances
  }

  return doc.save({ useObjectStreams: true });
}

export async function generateBatchPdfsFromLedger(
  ws: LedgerWorkspaceDoc,
  targetRecordIds: string[],
  options: {
    companyHeader: string;
    customTemplateBytes?: Uint8Array | null;
    encryptWithEntityPassword: boolean;
    stampVerificationQr?: boolean;
    signingCertificate?: LocalSigningCertificate | null;
    onProgress?: (msg: string) => void;
  }
): Promise<{
  zipBytes: Uint8Array;
  updatedRecords: LedgerRow[];
  generatedCount: number;
  encryptedCount: number;
  signedCount: number;
  qrStampedCount: number;
}> {
  const entityMap = new Map(ws.entities.map((e) => [e.id, e]));
  const targetSet = new Set(targetRecordIds);
  const archiveEntries: { name: string; bytes: Uint8Array; compress?: boolean }[] = [];
  const updatedRecords: LedgerRow[] = [];
  let generatedCount = 0;
  let encryptedCount = 0;
  let signedCount = 0;
  let qrStampedCount = 0;

  for (const rec of ws.records) {
    if (!targetSet.has(rec.id)) {
      updatedRecords.push(rec);
      continue;
    }

    const ent = entityMap.get(rec.entity_id || '');
    const computed = recomputeLedgerRow(rec, ws.schema.ledgerColumns);
    const outName = buildCleanArchivalPdfName(computed, ent, ws.schema, `${rec.id.slice(0, 8)}.pdf`);
    options.onProgress?.(`Generating ${outName}…`);

    let pdfBytes = options.customTemplateBytes
      ? await fillAcroFormTemplateForRecord(options.customTemplateBytes, ws, computed, ent)
      : await generateSingleStyledPdfForRecord(ws, computed, ent, options.companyHeader);

    // Optional Phase 10 Vector QR Verification Stamp (bottom-right)
    if (options.stampVerificationQr) {
      const qrPayload = `LOCALPDF|${ws.schema.countryCode}|${ws.schema.domain.toUpperCase()}|${
        computed.doc_no || computed.period || rec.id.slice(0, 8)
      }|${ent?.entity_code || 'NONE'}|${computed[ws.schema.ledgerTotalKey] || '0'} ${ws.schema.currency}`;
      const qrRes = await stampVectorQrOntoPdf(
        pdfBytes,
        {
          payload: qrPayload,
          ecc: 'M',
          sizeMm: 22,
          corner: 'bottom-right',
          marginMm: 10,
          darkColorHex: '#0f172a',
          whiteBackdrop: true,
          captionText: computed.doc_no || computed.period || 'Verify Doc',
          pageScope: 'last',
        },
        0,
        []
      );
      pdfBytes = qrRes.bytes;
      qrStampedCount++;
    }

    // Optional Phase 8 RSA-2048 X.509 / PKCS#7 Digital Signature (bottom-left seal)
    if (options.signingCertificate) {
      pdfBytes = await signPdfWithCertificate(pdfBytes, options.signingCertificate, {
        pageIndex: 0,
        xPercent: 7,
        yPercent: 86,
        widthPercent: 48,
        heightPercent: 8.5,
        reason:
          ws.schema.domain === 'payroll'
            ? `Certified Payroll Statement (${computed.period || computed.doc_date || ''})`
            : `Certified Accounting Document (${computed.doc_no || ''})`,
        location: ws.schema.countryCode,
        contactInfo: options.signingCertificate.email || '',
        visibleSeal: true,
      });
      signedCount++;
    }

    const pwd = (ent?.pdf_password || '').trim();
    if (options.encryptWithEntityPassword && pwd.length > 0) {
      pdfBytes = await encryptPdfBytes(pdfBytes, {
        userPassword: pwd,
        ownerPassword: `${pwd}-admin`,
        permissions: {
          allowPrinting: true,
          allowHighResPrint: true,
          allowCopying: false,
          allowModifying: false,
          allowAnnotatingAndForms: false,
          allowPageAssembly: false,
        },
      });
      encryptedCount++;
    }

    const saved = await saveLinkedPdfBlob(outName, pdfBytes);
    archiveEntries.push({ name: outName, bytes: pdfBytes, compress: false });
    updatedRecords.push({
      ...computed,
      pdf_file: saved.fileName,
      pdf_sha256: saved.sha256,
    });
    generatedCount++;
  }

  const zipBytes = await buildDeflatedZipArchive(archiveEntries);
  return { zipBytes, updatedRecords, generatedCount, encryptedCount, signedCount, qrStampedCount };
}

/* ============================================================================
 * 5. Bulk Multi-Page Payroll / Statement Splitter -> Match Each Page to Entity
 * ========================================================================== */
export interface BulkSplitPageMatch {
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  matchedEntityId: string;
  matchedEntityName: string;
  reason: string;
  snippet: string;
}

export async function analyzeBulkPdfPagesForEntities(
  bulkPdfBytes: Uint8Array,
  ws: LedgerWorkspaceDoc
): Promise<BulkSplitPageMatch[]> {
  const proxy = await openPdfForRendering(bulkPdfBytes);
  try {
    const pages = await extractDocumentPagesText(proxy, { autoOcrScanned: false });
    return pages.map((p) => {
      const m = findBestMatchingEntityInText(p.fullText, ws.entities, ws.schema);
      return {
        pageIndex: p.pageIndex,
        pageNumber: p.pageNumber,
        matchedEntityId: m.entity?.id || '',
        matchedEntityName: m.entity?.[ws.schema.entityPrimaryNameKey] || 'Unmatched',
        reason: m.reason,
        snippet: p.lines.slice(0, 2).join(' · ').slice(0, 95),
      };
    });
  } finally {
    proxy.destroy();
  }
}

export async function executeBulkPdfSplitToLedger(
  bulkPdfBytes: Uint8Array,
  matches: BulkSplitPageMatch[],
  ws: LedgerWorkspaceDoc,
  options: {
    periodLabel: string;
    encryptWithEntityPassword: boolean;
    onProgress?: (msg: string) => void;
  }
): Promise<{
  zipBytes: Uint8Array;
  newLedgerRows: LedgerRow[];
  splitCount: number;
  encryptedCount: number;
}> {
  const srcDoc = await PDFDocument.load(bulkPdfBytes, { ignoreEncryption: true });
  const entityMap = new Map(ws.entities.map((e) => [e.id, e]));
  const today = new Date().toISOString().slice(0, 10);

  // Group pages by entity (preserving separate page if unmatched)
  const groups: { entityId: string; pageIndices: number[] }[] = [];
  for (const m of matches) {
    if (m.matchedEntityId) {
      const existing = groups.find((g) => g.entityId === m.matchedEntityId);
      if (existing) existing.pageIndices.push(m.pageIndex);
      else groups.push({ entityId: m.matchedEntityId, pageIndices: [m.pageIndex] });
    } else {
      groups.push({ entityId: '', pageIndices: [m.pageIndex] });
    }
  }

  const zipFiles: { name: string; bytes: Uint8Array; compress?: boolean }[] = [];
  const newLedgerRows: LedgerRow[] = [];
  let encryptedCount = 0;

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const ent = entityMap.get(g.entityId);
    const partDoc = await PDFDocument.create();
    const copied = await partDoc.copyPages(srcDoc, g.pageIndices);
    copied.forEach((p) => partDoc.addPage(p));
    let partBytes = await partDoc.save({ useObjectStreams: true });

    const draftRow: LedgerRow = {
      id: crypto.randomUUID(),
      entity_id: g.entityId,
      period: options.periodLabel || today.slice(0, 7),
      doc_date: today,
      due_date: today,
      doc_no: `${ws.schema.domain === 'payroll' ? 'PAY' : 'DOC'}-${options.periodLabel || today.slice(0, 7)}-${String(
        i + 1
      ).padStart(3, '0')}`,
      direction: 'Expense',
      status: ws.schema.domain === 'payroll' ? 'Issued' : 'Unpaid',
      notes: `Auto-split p.${g.pageIndices.map((p) => p + 1).join(',')}`,
    };

    for (const col of ws.schema.ledgerColumns) {
      if (draftRow[col.key] === undefined && col.defaultValue !== undefined) {
        draftRow[col.key] = col.defaultValue;
      }
    }
    if (ws.schema.domain === 'payroll' && ent?.base_salary) {
      draftRow[ws.schema.ledgerNetKey] = ent.base_salary;
    }

    const computed = recomputeLedgerRow(draftRow, ws.schema.ledgerColumns);
    const outName = buildCleanArchivalPdfName(
      computed,
      ent,
      ws.schema,
      `split-p${g.pageIndices[0] + 1}.pdf`
    );
    options.onProgress?.(`Splitting ${outName}…`);

    const pwd = (ent?.pdf_password || '').trim();
    if (options.encryptWithEntityPassword && pwd.length > 0) {
      partBytes = await encryptPdfBytes(partBytes, {
        userPassword: pwd,
        ownerPassword: `${pwd}-admin`,
        permissions: {
          allowPrinting: true,
          allowHighResPrint: true,
          allowCopying: false,
          allowModifying: false,
          allowAnnotatingAndForms: false,
          allowPageAssembly: false,
        },
      });
      encryptedCount++;
    }

    const saved = await saveLinkedPdfBlob(outName, partBytes);
    computed.pdf_file = saved.fileName;
    computed.pdf_sha256 = saved.sha256;

    zipFiles.push({ name: outName, bytes: partBytes, compress: false });
    newLedgerRows.push(computed);
  }

  const zipBytes = await buildDeflatedZipArchive(zipFiles);
  return {
    zipBytes,
    newLedgerRows,
    splitCount: groups.length,
    encryptedCount,
  };
}


/* ============================================================================
 * 6. Portable Disk Folder Sync Helpers (for Tauri Native FS & Web FS Access API)
 * ========================================================================== */
export async function buildLedgerFolderSyncFiles(
  ws: LedgerWorkspaceDoc
): Promise<{ relPath: string; bytes: Uint8Array }[]> {
  const utf8 = (s: string) => new TextEncoder().encode(s);
  const files: { relPath: string; bytes: Uint8Array }[] = [
    { relPath: 'schema.json', bytes: utf8(JSON.stringify(ws.schema, null, 2)) },
    { relPath: 'entities.csv', bytes: exportEntitiesCsvBytes(ws) },
    { relPath: 'ledger.csv', bytes: exportLedgerCsvBytes(ws) },
    {
      relPath: `accountant-${ws.schema.countryCode.toLowerCase()}.csv`,
      bytes: exportAccountantCsvBytes(ws),
    },
  ];

  const addedPdfNames = new Set<string>();
  for (const rec of ws.records) {
    if (!rec.pdf_sha256) continue;
    const blob = await loadLinkedPdfBlob(rec.pdf_sha256);
    if (!blob) continue;
    let cleanName = (rec.pdf_file || blob.fileName || `${rec.id}.pdf`).replace(/[\\/:*?"<>|]+/g, '_');
    if (addedPdfNames.has(cleanName)) {
      cleanName = `${rec.id.slice(0, 6)}_${cleanName}`;
    }
    addedPdfNames.add(cleanName);
    files.push({ relPath: `docs/${cleanName}`, bytes: blob.bytes });
  }

  return files;
}

export async function mergeDiskFolderFilesIntoWorkspace(
  currentWs: LedgerWorkspaceDoc,
  diskFiles: { relPath: string; bytes: Uint8Array }[]
): Promise<{ workspace: LedgerWorkspaceDoc; importedPdfs: number }> {
  const byPath = new Map(diskFiles.map((f) => [f.relPath.toLowerCase(), f]));
  let nextSchema = currentWs.schema;
  let nextEntities = currentWs.entities;
  let nextRecords = currentWs.records;

  // 1. Optional schema.json
  const schemaFile = byPath.get('schema.json');
  if (schemaFile) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(schemaFile.bytes)) as LedgerWorkspaceSchema;
      if (Array.isArray(parsed.entityColumns) && Array.isArray(parsed.ledgerColumns)) {
        nextSchema = parsed;
      }
    } catch {
      // keep existing schema if invalid
    }
  }

  // 2. Re-index any docs/*.pdf files into local IndexedDB vault
  let importedPdfs = 0;
  const pdfShaByName = new Map<string, string>();
  for (const f of diskFiles) {
    if (f.relPath.toLowerCase().startsWith('docs/') && f.relPath.toLowerCase().endsWith('.pdf')) {
      const baseName = f.relPath.slice(5);
      const saved = await saveLinkedPdfBlob(baseName, f.bytes);
      pdfShaByName.set(baseName.toLowerCase(), saved.sha256);
      importedPdfs++;
    }
  }

  // 3. entities.csv
  const entFile = byPath.get('entities.csv');
  if (entFile) {
    const parsed = parseCsvText(new TextDecoder().decode(entFile.bytes));
    if (parsed.rows.length > 0) {
      nextEntities = parsed.rows.map((raw) => ({
        ...raw,
        id: raw.id || crypto.randomUUID(),
      }));
    }
  }

  // 4. ledger.csv
  const ledFile = byPath.get('ledger.csv');
  if (ledFile) {
    const parsed = parseCsvText(new TextDecoder().decode(ledFile.bytes));
    if (parsed.rows.length > 0) {
      nextRecords = parsed.rows.map((raw) => {
        const linkedFile = (raw.pdf_file || '').trim();
        const resolvedSha =
          raw.pdf_sha256 || (linkedFile ? pdfShaByName.get(linkedFile.toLowerCase()) || '' : '');
        const row: LedgerRow = {
          ...raw,
          id: raw.id || crypto.randomUUID(),
          pdf_sha256: resolvedSha,
        };
        return recomputeLedgerRow(row, nextSchema.ledgerColumns);
      });
    }
  }

  return {
    workspace: {
      ...currentWs,
      schema: nextSchema,
      entities: nextEntities,
      records: nextRecords,
      updatedAt: Date.now(),
    },
    importedPdfs,
  };
}
