import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFRawStream,
  PDFRef,
  decodePDFRawStream,
} from 'pdf-lib';
import type {
  CompressionOptions,
  CompressionPresetId,
  CompressionResult,
  PdfSpaceBreakdown,
} from '../types/pdf';
import { openPdfForRendering } from './pdfEngine';
import { optimizePdfViaRust } from './platformAdapter';

export const COMPRESSION_PRESETS: Record<
  Exclude<CompressionPresetId, 'custom'>,
  CompressionOptions
> = {
  light: {
    preset: 'light',
    maxDpi: 300,
    jpegQuality: 0.92,
    grayscale: false,
    stripMetadata: true,
    deduplicateStreams: true,
    rasterizePages: false,
  },
  balanced: {
    preset: 'balanced',
    maxDpi: 150,
    jpegQuality: 0.74,
    grayscale: false,
    stripMetadata: true,
    deduplicateStreams: true,
    rasterizePages: false,
  },
  extreme: {
    preset: 'extreme',
    maxDpi: 85,
    jpegQuality: 0.48,
    grayscale: false,
    stripMetadata: true,
    deduplicateStreams: true,
    rasterizePages: false,
  },
};

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Unfilters PNG (Predictor 10..15) or TIFF (Predictor 2) row-predicted PDF stream bytes.
 */
function unfilterPredictedBytes(
  decoded: Uint8Array,
  dict: PDFDict,
  fallbackCols: number,
  fallbackColors: number
): Uint8Array | null {
  const parms = dict.lookupMaybe(PDFName.of('DecodeParms'), PDFDict);
  if (!parms) return decoded;

  const predictor = parms.lookupMaybe(PDFName.of('Predictor'), PDFNumber)?.asNumber() ?? 1;
  if (predictor <= 1) return decoded;

  const columns = parms.lookupMaybe(PDFName.of('Columns'), PDFNumber)?.asNumber() ?? fallbackCols;
  const colors = parms.lookupMaybe(PDFName.of('Colors'), PDFNumber)?.asNumber() ?? fallbackColors;
  const bpc = parms.lookupMaybe(PDFName.of('BitsPerComponent'), PDFNumber)?.asNumber() ?? 8;
  if (bpc !== 8 || columns <= 0 || colors <= 0) return null;

  const bytesPerPixel = colors;
  const rowBytes = columns * colors;

  if (predictor === 2) {
    const rows = Math.floor(decoded.byteLength / rowBytes);
    const out = new Uint8Array(decoded);
    for (let y = 0; y < rows; y++) {
      const rowOffset = y * rowBytes;
      for (let i = bytesPerPixel; i < rowBytes; i++) {
        out[rowOffset + i] = (out[rowOffset + i] + out[rowOffset + i - bytesPerPixel]) & 0xff;
      }
    }
    return out;
  }

  if (predictor >= 10) {
    const stride = rowBytes + 1;
    if (decoded.byteLength < stride) return null;
    const rows = Math.floor(decoded.byteLength / stride);
    const out = new Uint8Array(rows * rowBytes);

    for (let y = 0; y < rows; y++) {
      const srcRowStart = y * stride;
      const filterType = decoded[srcRowStart];
      const dstRowStart = y * rowBytes;
      const prevRowStart = (y - 1) * rowBytes;

      for (let i = 0; i < rowBytes; i++) {
        const raw = decoded[srcRowStart + 1 + i];
        const left = i >= bytesPerPixel ? out[dstRowStart + i - bytesPerPixel] : 0;
        const up = y > 0 ? out[prevRowStart + i] : 0;
        const upLeft = y > 0 && i >= bytesPerPixel ? out[prevRowStart + i - bytesPerPixel] : 0;

        let val = raw;
        if (filterType === 1) val = (raw + left) & 0xff;
        else if (filterType === 2) val = (raw + up) & 0xff;
        else if (filterType === 3) val = (raw + ((left + up) >> 1)) & 0xff;
        else if (filterType === 4) val = (raw + paethPredictor(left, up, upLeft)) & 0xff;
        out[dstRowStart + i] = val;
      }
    }
    return out;
  }

  return null;
}

function getFilterNames(dict: PDFDict): string[] {
  const filterObj = dict.lookup(PDFName.of('Filter'));
  if (filterObj instanceof PDFName) {
    return [filterObj.asString()];
  }
  if (filterObj instanceof PDFArray) {
    const out: string[] = [];
    for (let i = 0; i < filterObj.size(); i++) {
      const item = filterObj.lookupMaybe(i, PDFName);
      if (item) out.push(item.asString());
    }
    return out;
  }
  return [];
}

function getColorSpaceName(doc: PDFDocument, dict: PDFDict): string | null {
  const cs = dict.lookup(PDFName.of('ColorSpace'));
  if (cs instanceof PDFName) return cs.asString();
  if (cs instanceof PDFArray && cs.size() > 0) {
    const first = cs.lookupMaybe(0, PDFName);
    if (first) return first.asString();
  }
  void doc;
  return null;
}

/**
 * Inspects a PDF locally and breaks down storage bytes across Images, Fonts,
 * Page Content Streams, and Metadata/Other, plus estimates preset outputs.
 */
export async function analyzePdfSpace(bytes: Uint8Array): Promise<PdfSpaceBreakdown> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const totalBytes = bytes.byteLength;
  const pageCount = doc.getPageCount();

  const contentStreamRefs = new Set<string>();
  const fontStreamRefs = new Set<string>();
  const smaskRefs = new Set<string>();

  for (const page of doc.getPages()) {
    const contents = page.node.get(PDFName.of('Contents'));
    if (contents instanceof PDFRef) {
      contentStreamRefs.add(contents.toString());
    } else if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i++) {
        const ref = contents.get(i);
        if (ref instanceof PDFRef) contentStreamRefs.add(ref.toString());
      }
    }
  }

  const allObjects = doc.context.enumerateIndirectObjects();
  for (const [, obj] of allObjects) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFRawStream ? obj.dict : null;
    if (!dict) continue;

    for (const fontKey of ['FontFile', 'FontFile2', 'FontFile3']) {
      const fRef = dict.get(PDFName.of(fontKey));
      if (fRef instanceof PDFRef) fontStreamRefs.add(fRef.toString());
    }
    for (const maskKey of ['SMask', 'Mask']) {
      const mRef = dict.get(PDFName.of(maskKey));
      if (mRef instanceof PDFRef) smaskRefs.add(mRef.toString());
    }
  }

  let imagesBytes = 0;
  let fontsBytes = 0;
  let contentStreamsBytes = 0;
  let imageCount = 0;
  let maxImagePixels = 0;
  let largestImageDims: string | null = null;

  for (const [ref, obj] of allObjects) {
    if (!(obj instanceof PDFRawStream)) continue;
    const refKey = ref.toString();
    const size = obj.getContentsSize();
    const subtype = obj.dict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.asString();
    const hasLength1 = obj.dict.has(PDFName.of('Length1'));

    if (subtype === '/Image') {
      imagesBytes += size;
      if (!smaskRefs.has(refKey)) {
        imageCount++;
        const w = obj.dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0;
        const h = obj.dict.lookupMaybe(PDFName.of('Height'), PDFNumber)?.asNumber() ?? 0;
        if (w * h > maxImagePixels) {
          maxImagePixels = w * h;
          largestImageDims = `${w} × ${h} px`;
        }
      }
    } else if (
      fontStreamRefs.has(refKey) ||
      hasLength1 ||
      subtype === '/Type1C' ||
      subtype === '/CIDFontType0C' ||
      subtype === '/OpenType'
    ) {
      fontsBytes += size;
    } else if (contentStreamRefs.has(refKey)) {
      contentStreamsBytes += size;
    }
  }

  const accounted = imagesBytes + fontsBytes + contentStreamsBytes;
  const metadataAndOtherBytes = Math.max(0, totalBytes - accounted);

  // Realistic size estimates based on actual byte composition
  const estLight = Math.min(
    totalBytes,
    Math.round(
      imagesBytes * 0.88 + fontsBytes * 0.98 + contentStreamsBytes * 0.82 + metadataAndOtherBytes * 0.45
    )
  );
  const estBalanced = Math.min(
    estLight,
    Math.round(
      imagesBytes * 0.32 + fontsBytes * 0.98 + contentStreamsBytes * 0.8 + metadataAndOtherBytes * 0.4
    )
  );
  const estExtreme = Math.min(
    estBalanced,
    Math.round(
      imagesBytes * 0.16 + fontsBytes * 0.98 + contentStreamsBytes * 0.78 + metadataAndOtherBytes * 0.38
    )
  );

  return {
    totalBytes,
    imagesBytes,
    fontsBytes,
    contentStreamsBytes,
    metadataAndOtherBytes,
    imageCount,
    largestImageDims,
    pageCount,
    estimatedCompressedBytes: {
      light: Math.max(512, estLight),
      balanced: Math.max(512, estBalanced),
      extreme: Math.max(512, estExtreme),
    },
  };
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality: number): Uint8Array {
  const dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.1, Math.min(0.98, quality)));
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function applyCanvasGrayscale(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Checks whether an `/SMask` stream is 100% opaque (all alpha >= 252).
 * Canvas PNGs often attach full-size opaque `/SMask` streams unnecessarily.
 */
function isSMaskFullyOpaque(smaskStream: PDFRawStream): boolean {
  try {
    const w = smaskStream.dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0;
    const h = smaskStream.dict.lookupMaybe(PDFName.of('Height'), PDFNumber)?.asNumber() ?? 0;
    const bpc =
      smaskStream.dict.lookupMaybe(PDFName.of('BitsPerComponent'), PDFNumber)?.asNumber() ?? 8;
    if (w <= 0 || h <= 0 || bpc !== 8) return false;

    const rawDecoded = decodePDFRawStream(smaskStream).decode();
    const pixels = unfilterPredictedBytes(rawDecoded, smaskStream.dict, w, 1);
    if (!pixels || pixels.byteLength < w * h) return false;

    for (let i = 0; i < w * h; i++) {
      if (pixels[i] < 252) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function reencodeImageStreamInBrowser(
  doc: PDFDocument,
  rawStream: PDFRawStream,
  options: CompressionOptions
): Promise<PDFRawStream | null> {
  const dict = rawStream.dict;
  if (dict.has(PDFName.of('Mask'))) return null;
  if (dict.lookup(PDFName.of('ImageMask'))?.toString() === 'true') return null;

  // Handle /SMask: preserve genuine transparency, strip redundant all-opaque alpha masks
  let canDropSMask = false;
  const smaskObj = dict.lookup(PDFName.of('SMask'));
  if (smaskObj) {
    if (smaskObj instanceof PDFRawStream && isSMaskFullyOpaque(smaskObj)) {
      canDropSMask = true;
    } else {
      return null; // Keep transparent logos & signatures lossless!
    }
  }

  const origW = dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0;
  const origH = dict.lookupMaybe(PDFName.of('Height'), PDFNumber)?.asNumber() ?? 0;
  const bpc = dict.lookupMaybe(PDFName.of('BitsPerComponent'), PDFNumber)?.asNumber() ?? 8;
  if (origW < 24 || origH < 24 || bpc !== 8) return null;

  // Compute target pixel ceiling based on maxDpi assuming standard ~11-inch page span
  const maxAllowedAxis = Math.max(180, Math.round((options.maxDpi / 72) * 792));
  const longestAxis = Math.max(origW, origH);

  // In Light (lossless) preset, only remove redundant opaque SMask or leave untouched
  if (options.preset === 'light' && !canDropSMask && longestAxis <= maxAllowedAxis) {
    return null;
  }

  const filters = getFilterNames(dict);
  const csName = getColorSpaceName(doc, dict);

  const scale = longestAxis > maxAllowedAxis ? maxAllowedAxis / longestAxis : 1;
  const targetW = Math.max(1, Math.round(origW * scale));
  const targetH = Math.max(1, Math.round(origH * scale));

  let sourceCanvas: HTMLCanvasElement | null = null;

  if (filters.length === 1 && filters[0] === '/DCTDecode') {
    // Decode existing JPEG via browser ImageBitmap
    try {
      const blob = new Blob([new Uint8Array(rawStream.contents)], { type: 'image/jpeg' });
      const bmp = await createImageBitmap(blob);
      const c = document.createElement('canvas');
      c.width = targetW;
      c.height = targetH;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bmp, 0, 0, targetW, targetH);
        sourceCanvas = c;
      }
      bmp.close();
    } catch {
      return null;
    }
  } else if (
    (filters.length === 0 || (filters.length === 1 && filters[0] === '/FlateDecode')) &&
    (csName === '/DeviceRGB' || csName === '/DeviceGray')
  ) {
    try {
      const channels = csName === '/DeviceRGB' ? 3 : 1;
      const decoded = decodePDFRawStream(rawStream).decode();
      const rawPixels = unfilterPredictedBytes(decoded, dict, origW, channels);
      if (!rawPixels || rawPixels.byteLength < origW * origH * channels) return null;

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = origW;
      fullCanvas.height = origH;
      const fullCtx = fullCanvas.getContext('2d');
      if (!fullCtx) return null;

      const imgData = fullCtx.createImageData(origW, origH);
      const dst = imgData.data;
      if (channels === 3) {
        for (let p = 0, s = 0, d = 0; p < origW * origH; p++, s += 3, d += 4) {
          dst[d] = rawPixels[s];
          dst[d + 1] = rawPixels[s + 1];
          dst[d + 2] = rawPixels[s + 2];
          dst[d + 3] = 255;
        }
      } else {
        for (let p = 0, d = 0; p < origW * origH; p++, d += 4) {
          const v = rawPixels[p];
          dst[d] = v;
          dst[d + 1] = v;
          dst[d + 2] = v;
          dst[d + 3] = 255;
        }
      }
      fullCtx.putImageData(imgData, 0, 0);

      if (targetW === origW && targetH === origH) {
        sourceCanvas = fullCanvas;
      } else {
        const scaledCanvas = document.createElement('canvas');
        scaledCanvas.width = targetW;
        scaledCanvas.height = targetH;
        const sCtx = scaledCanvas.getContext('2d');
        if (!sCtx) return null;
        sCtx.imageSmoothingEnabled = true;
        sCtx.imageSmoothingQuality = 'high';
        sCtx.drawImage(fullCanvas, 0, 0, targetW, targetH);
        sourceCanvas = scaledCanvas;
      }
    } catch {
      return null;
    }
  }

  if (!sourceCanvas) return null;

  const outCtx = sourceCanvas.getContext('2d');
  if (outCtx && options.grayscale) {
    applyCanvasGrayscale(outCtx, targetW, targetH);
  }

  const jpegBytes = canvasToJpegBytes(sourceCanvas, options.jpegQuality);

  // Account for any dropped opaque /SMask bytes when comparing savings
  const smaskBytesSaved =
    canDropSMask && smaskObj instanceof PDFRawStream ? smaskObj.getContentsSize() : 0;
  if (jpegBytes.byteLength >= rawStream.getContentsSize() + smaskBytesSaved) {
    return null;
  }

  const newDict = dict.clone(doc.context);
  newDict.set(PDFName.of('Type'), PDFName.of('XObject'));
  newDict.set(PDFName.of('Subtype'), PDFName.of('Image'));
  newDict.set(PDFName.of('Width'), PDFNumber.of(targetW));
  newDict.set(PDFName.of('Height'), PDFNumber.of(targetH));
  newDict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8));
  // Browser Canvas JPEG encoder emits 3-channel YCbCr baseline JPEGs
  newDict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
  newDict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
  newDict.set(PDFName.of('Length'), PDFNumber.of(jpegBytes.byteLength));
  newDict.delete(PDFName.of('DecodeParms'));
  if (canDropSMask) {
    newDict.delete(PDFName.of('SMask'));
  }

  return PDFRawStream.of(newDict, jpegBytes);
}

async function hashStreamSignature(stream: PDFRawStream): Promise<string> {
  // Include key dictionary entries + SHA-256 of binary payload to avoid any false merges
  const dictEntries = stream.dict
    .entries()
    .filter(([k]) => k.asString() !== '/Length')
    .map(([k, v]) => `${k.asString()}=${v.toString()}`)
    .sort()
    .join('|');

  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(stream.contents));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${dictEntries}::${hex}`;
}

function replaceRefsInObject(obj: PDFObject, remap: Map<string, PDFRef>) {
  if (obj instanceof PDFDict) {
    for (const [k, val] of obj.entries()) {
      if (val instanceof PDFRef) {
        const replacement = remap.get(val.toString());
        if (replacement) obj.set(k, replacement);
      } else {
        replaceRefsInObject(val, remap);
      }
    }
  } else if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const val = obj.get(i);
      if (val instanceof PDFRef) {
        const replacement = remap.get(val.toString());
        if (replacement) obj.set(i, replacement);
      } else {
        replaceRefsInObject(val, remap);
      }
    }
  } else if (obj instanceof PDFRawStream) {
    replaceRefsInObject(obj.dict, remap);
  }
}

/**
 * Optional Aggressive Fallback: Rasterizes every page at `options.maxDpi` into
 * compressed JPEG pages (flattens heavy CAD/vector illustrations & scanned forms).
 */
async function rasterizeDocumentPages(
  bytes: Uint8Array,
  options: CompressionOptions
): Promise<CompressionResult> {
  const originalSize = bytes.byteLength;
  const proxy = await openPdfForRendering(bytes);
  try {
    const outDoc = await PDFDocument.create();
    const renderScale = Math.max(0.5, options.maxDpi / 72);

    for (let p = 1; p <= proxy.numPages; p++) {
      const page = await proxy.getPage(p);
      const ptVp = page.getViewport({ scale: 1 });
      const renderVp = page.getViewport({ scale: renderScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: renderVp }).promise;

      if (options.grayscale) {
        applyCanvasGrayscale(ctx, canvas.width, canvas.height);
      }

      const jpgBytes = canvasToJpegBytes(canvas, options.jpegQuality);
      const embedded = await outDoc.embedJpg(jpgBytes);
      const newPage = outDoc.addPage([ptVp.width, ptVp.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: ptVp.width,
        height: ptVp.height,
      });
    }

    const saved = await outDoc.save({ useObjectStreams: true });
    const best = saved.byteLength < originalSize ? saved : bytes;
    return {
      bytes: best,
      originalSize,
      compressedSize: best.byteLength,
      imagesProcessed: proxy.numPages,
      duplicatesRemoved: 0,
      engine: 'page-rasterizer',
    };
  } finally {
    await proxy.destroy().catch(() => {});
  }
}

/**
 * Primary Phase 4 Smart Compression Pipeline:
 * 1. Optional full-page rasterizer when explicitly requested.
 * 2. Native Rust `lopdf` + `image` Lanczos3 optimizer when running inside Tauri (Windows/Android).
 * 3. Vector-preserving local XObject image downsampler + stream deduplicator + metadata stripper on Web.
 */
export async function compressPdfAdvanced(
  bytes: Uint8Array,
  options: CompressionOptions
): Promise<CompressionResult> {
  const originalSize = bytes.byteLength;

  if (options.rasterizePages) {
    return rasterizeDocumentPages(bytes, options);
  }

  // Try native Rust engine first on Windows / Android Tauri
  const nativeRes = await optimizePdfViaRust(bytes, options);
  if (nativeRes && nativeRes.bytes.byteLength <= originalSize) {
    return {
      bytes: nativeRes.bytes,
      originalSize,
      compressedSize: nativeRes.bytes.byteLength,
      imagesProcessed: nativeRes.imagesProcessed,
      duplicatesRemoved: nativeRes.duplicatesRemoved,
      engine: 'rust-native+image',
    };
  }

  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const smaskRefs = new Set<string>();
  const allObjects = doc.context.enumerateIndirectObjects();

  for (const [, obj] of allObjects) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFRawStream ? obj.dict : null;
    if (!dict) continue;
    for (const k of ['SMask', 'Mask']) {
      const r = dict.get(PDFName.of(k));
      if (r instanceof PDFRef) smaskRefs.add(r.toString());
    }
  }

  let imagesProcessed = 0;
  for (const [ref, obj] of allObjects) {
    if (!(obj instanceof PDFRawStream)) continue;
    if (smaskRefs.has(ref.toString())) continue;
    const subtype = obj.dict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.asString();
    if (subtype !== '/Image') continue;

    const optimizedStream = await reencodeImageStreamInBrowser(doc, obj, options);
    if (optimizedStream) {
      doc.context.assign(ref, optimizedStream);
      imagesProcessed++;
    }
  }

  // Deduplicate identical streams across the PDF
  let duplicatesRemoved = 0;
  if (options.deduplicateStreams) {
    const canonicalByHash = new Map<string, PDFRef>();
    const refRemap = new Map<string, PDFRef>();

    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream) || obj.getContentsSize() < 128) continue;
      const hash = await hashStreamSignature(obj);
      const existing = canonicalByHash.get(hash);
      if (existing && existing.toString() !== ref.toString()) {
        refRemap.set(ref.toString(), existing);
        duplicatesRemoved++;
      } else {
        canonicalByHash.set(hash, ref);
      }
    }

    if (refRemap.size > 0) {
      for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        replaceRefsInObject(obj, refRemap);
      }
      for (const obsoleteKey of refRemap.keys()) {
        for (const [ref] of doc.context.enumerateIndirectObjects()) {
          if (ref.toString() === obsoleteKey) {
            doc.context.delete(ref);
          }
        }
      }
    }
  }

  // Strip embedded page thumbnails, PieceInfo, and XMP metadata when enabled
  if (options.stripMetadata) {
    doc.catalog.delete(PDFName.of('Metadata'));
    doc.catalog.delete(PDFName.of('PieceInfo'));
    for (const page of doc.getPages()) {
      page.node.delete(PDFName.of('Thumb'));
      page.node.delete(PDFName.of('PieceInfo'));
      page.node.delete(PDFName.of('Metadata'));
    }
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('pullMyDesk');
  }

  // Copy reachable pages into a fresh PDFDocument so orphaned objects (like dropped SMasks) are garbage-collected
  const cleanDoc = await PDFDocument.create();
  const copiedPages = await cleanDoc.copyPages(doc, doc.getPageIndices());
  copiedPages.forEach((p) => cleanDoc.addPage(p));
  if (!options.stripMetadata) {
    const t = doc.getTitle();
    const a = doc.getAuthor();
    if (t) cleanDoc.setTitle(t);
    if (a) cleanDoc.setAuthor(a);
  }

  const rebuilt = await cleanDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 120,
  });

  const best = rebuilt.byteLength < originalSize ? rebuilt : bytes;
  return {
    bytes: best,
    originalSize,
    compressedSize: best.byteLength,
    imagesProcessed,
    duplicatesRemoved,
    engine: 'web-local-xobject',
  };
}
