import { PDFDocument, PDFName } from 'pdf-lib';
import type { BatchFileItem, BatchOperationKind } from '../types/pdf';
import { COMPRESSION_PRESETS, compressPdfAdvanced } from './compressionEngine';
import {
  detectScannedPages,
  embedOcrResultsIntoPdf,
  recognizePdfPageLocally,
} from './ocrEngine';
import { openPdfForRendering } from './pdfEngine';

export async function sanitizePdfMetadataBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  doc.catalog.delete(PDFName.of('Metadata'));
  doc.catalog.delete(PDFName.of('PieceInfo'));
  for (const p of doc.getPages()) {
    p.node.delete(PDFName.of('Thumb'));
    p.node.delete(PDFName.of('Metadata'));
    p.node.delete(PDFName.of('PieceInfo'));
  }
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('pullMyDesk');

  const clean = await PDFDocument.create();
  const copied = await clean.copyPages(doc, doc.getPageIndices());
  copied.forEach((p) => clean.addPage(p));
  return clean.save({ useObjectStreams: true });
}

export async function mergeBatchPdfFiles(items: BatchFileItem[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const item of items) {
    const src = await PDFDocument.load(item.inputBytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save({ useObjectStreams: true });
}

export async function runBatchItemOperation(
  item: BatchFileItem,
  operation: Exclude<BatchOperationKind, 'merge-all'>,
  ocrLang = 'eng'
): Promise<{ outputBytes: Uint8Array; detail: string }> {
  if (operation === 'compress-balanced' || operation === 'compress-extreme') {
    const preset =
      operation === 'compress-balanced'
        ? COMPRESSION_PRESETS.balanced
        : COMPRESSION_PRESETS.extreme;
    const res = await compressPdfAdvanced(item.inputBytes, preset);
    const saved = Math.max(0, res.originalSize - res.compressedSize);
    const pct = res.originalSize > 0 ? ((saved / res.originalSize) * 100).toFixed(1) : '0.0';
    return {
      outputBytes: res.bytes,
      detail: `Saved ${pct}% (${(res.compressedSize / 1024).toFixed(1)} KB)`,
    };
  }

  if (operation === 'sanitize-metadata') {
    const out = await sanitizePdfMetadataBytes(item.inputBytes);
    return {
      outputBytes: out,
      detail: `Metadata & XMP stripped (${(out.byteLength / 1024).toFixed(1)} KB)`,
    };
  }

  // OCR Searchable PDF batch mode
  const proxy = await openPdfForRendering(item.inputBytes);
  try {
    const statuses = await detectScannedPages(proxy);
    const targets = statuses
      .filter((s) => s.classification === 'scanned')
      .map((s) => s.pageIndex);
    const pagesToRun =
      targets.length > 0 ? targets : Array.from({ length: proxy.numPages }, (_, i) => i);

    const results = [];
    for (const pIdx of pagesToRun) {
      const pageRes = await recognizePdfPageLocally(proxy, pIdx, {
        language: ocrLang,
        enhanceScanContrast: true,
      });
      results.push(pageRes);
    }
    const out = await embedOcrResultsIntoPdf(item.inputBytes, results, 'searchable-invisible');
    return {
      outputBytes: out,
      detail: `OCR embedded on ${results.length} page(s)`,
    };
  } finally {
    await proxy.destroy().catch(() => {});
  }
}

/* Zero-Dependency Standard PKZIP Archive Builder (Store / Mode 0 + IEEE CRC32) */
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipArchive(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const crc = crc32(file.bytes);
    const size = file.bytes.byteLength;

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // compression 0 (Store — PDFs are already compressed!)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x597c, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x597c, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, file.bytes);
    centralParts.push(centralHeader);
    offset += localHeader.byteLength + size;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.byteLength;
  const archive = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    archive.set(part, pos);
    pos += part.byteLength;
  }
  return archive;
}


/**
 * Compresses raw bytes with RFC 1951 raw Deflate via the standard Web `CompressionStream` API.
 * Falls back to uncompressed bytes if `CompressionStream('deflate-raw')` is unavailable.
 */
async function deflateRawBytes(input: Uint8Array): Promise<{ data: Uint8Array; method: 0 | 8 }> {
  if (typeof CompressionStream === 'undefined' || input.byteLength < 64) {
    return { data: input, method: 0 };
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const writePromise = writer
      .write(new Uint8Array(input))
      .then(() => writer.close())
      .catch(() => {});

    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    await writePromise;
    if (total >= input.byteLength) {
      return { data: input, method: 0 };
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const ch of chunks) {
      merged.set(ch, offset);
      offset += ch.byteLength;
    }
    return { data: merged, method: 8 };
  } catch {
    return { data: input, method: 0 };
  }
}

/**
 * Builds an ECMA-376 / Office-compatible Deflate PKZIP archive (`.docx`, `.pptx`, `.xlsx`, `.zip`).
 */
export async function buildDeflatedZipArchive(
  files: { name: string; bytes: Uint8Array; compress?: boolean }[]
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const uncompressedSize = file.bytes.byteLength;
    const crc = crc32(file.bytes);

    const shouldDeflate = file.compress !== false;
    const { data: payload, method } = shouldDeflate
      ? await deflateRawBytes(file.bytes)
      : { data: file.bytes, method: 0 as const };
    const compressedSize = payload.byteLength;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x597c, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, compressedSize, true);
    lv.setUint32(22, uncompressedSize, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x597c, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, compressedSize, true);
    cv.setUint32(24, uncompressedSize, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, payload);
    centralParts.push(centralHeader);
    offset += localHeader.byteLength + compressedSize;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const archive = new Uint8Array(offset + centralSize + eocd.byteLength);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    archive.set(part, pos);
    pos += part.byteLength;
  }
  return archive;
}


/**
 * Inflates RFC 1951 raw Deflate bytes using the built-in Web `DecompressionStream('deflate-raw')` API.
 */
async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  // Fire write+close without awaiting before draining readable so large streams never backpressure-deadlock!
  const writePromise = writer
    .write(new Uint8Array(compressed))
    .then(() => writer.close())
    .catch(() => {});

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  await writePromise;

  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

/**
 * Reads a PKZIP / OpenXML container (`.docx`, `.pptx`, `.xlsx`, `.zip`) in memory
 * via its Central Directory and returns `Map<entryPath, Uint8Array>`.
 */
export async function extractZipEntries(zipBytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (0x06054b50) scanning backwards from end
  let eocdPos = -1;
  const minPos = Math.max(0, zipBytes.byteLength - 65558);
  for (let i = zipBytes.byteLength - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error('Invalid OpenXML / ZIP container (Central Directory not found).');
  }

  const totalEntries = view.getUint16(eocdPos + 10, true);
  let cdOffset = view.getUint32(eocdPos + 16, true);
  const entries = new Map<string, Uint8Array>();

  for (let e = 0; e < totalEntries && cdOffset + 46 <= zipBytes.byteLength; e++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;

    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const name = decoder.decode(zipBytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/') || localHeaderOffset + 30 > zipBytes.byteLength) continue;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = zipBytes.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(name, rawSlice.slice());
    } else if (method === 8) {
      const inflated = await inflateRawBytes(rawSlice);
      entries.set(name, inflated);
    }
  }

  return entries;
}
