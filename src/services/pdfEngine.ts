import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { PageMeta, PlacedSignature } from '../types/pdf';
import { encodeForensicWatermarkIntoRgba } from './signatureWatermarkEngine';

// Configure PDF.js worker via Vite asset URL bundling so it runs 100% locally offline
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const thumbnailCache = new Map<string, string>();
const MAX_THUMBNAIL_CACHE = 250;

function cacheThumbnail(key: string, dataUrl: string) {
  if (thumbnailCache.size >= MAX_THUMBNAIL_CACHE) {
    const oldestKey = thumbnailCache.keys().next().value;
    if (oldestKey) thumbnailCache.delete(oldestKey);
  }
  thumbnailCache.set(key, dataUrl);
}

export async function openPdfForRendering(
  bytes: Uint8Array,
  password?: string
): Promise<PDFDocumentProxy> {
  // Pass a copy because PDF.js transfers the ArrayBuffer to its Web Worker
  const copy = bytes.slice();
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    cMapPacked: true,
    password: password || undefined,
  });
  return loadingTask.promise;
}

export function isPasswordRequiredError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; message?: string };
  return (
    e.name === 'PasswordException' ||
    (typeof e.message === 'string' && e.message.toLowerCase().includes('password'))
  );
}

export async function inspectPagesMeta(pdfProxy: PDFDocumentProxy): Promise<PageMeta[]> {
  const metas: PageMeta[] = [];
  for (let i = 1; i <= pdfProxy.numPages; i++) {
    const page = await pdfProxy.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    metas.push({
      index: i - 1,
      pageNumber: i,
      width: Math.round(vp.width),
      height: Math.round(vp.height),
      rotation: page.rotate,
    });
  }
  return metas;
}

export function renderPdfPageToCanvas(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  scale: number
): { promise: Promise<void>; cancel: () => void } {
  let renderTask: RenderTask | null = null;
  let cancelled = false;

  const promise = (async () => {
    const page = await pdfProxy.getPage(pageIndex + 1);
    if (cancelled) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const viewport = page.getViewport({ scale });
    const outputViewport = page.getViewport({ scale: scale * dpr });

    canvas.width = Math.floor(outputViewport.width);
    canvas.height = Math.floor(outputViewport.height);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderTask = page.render({
      canvasContext: ctx,
      viewport: outputViewport,
    });
    await renderTask.promise;
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
    },
  };
}

export async function renderPageThumbnail(
  pdfProxy: PDFDocumentProxy,
  docRevision: number,
  pageIndex: number,
  targetWidth = 260
): Promise<string> {
  const cacheKey = `${docRevision}:${pageIndex}:${targetWidth}`;
  const hit = thumbnailCache.get(cacheKey);
  if (hit) return hit;

  const page = await pdfProxy.getPage(pageIndex + 1);
  const baseVp = page.getViewport({ scale: 1 });
  const scale = targetWidth / Math.max(1, baseVp.width);
  const vp = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    viewport: vp,
  }).promise;

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  cacheThumbnail(cacheKey, dataUrl);
  return dataUrl;
}

/**
 * Duplicates selected 0-based page indices, inserting each duplicate immediately
 * after its source page while keeping existing placed signatures aligned.
 */
export async function duplicatePdfPages(
  bytes: Uint8Array,
  pageIndices: number[],
  placedSignatures: PlacedSignature[]
): Promise<{ bytes: Uint8Array; placedSignatures: PlacedSignature[]; newSelection: number[] }> {
  const sorted = [...new Set(pageIndices)].sort((a, b) => a - b);
  if (sorted.length === 0) {
    return { bytes, placedSignatures, newSelection: [] };
  }

  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const total = srcDoc.getPageCount();
  const duplicateSet = new Set(sorted);

  const indexPlan: { srcIndex: number; isDuplicate: boolean }[] = [];
  for (let i = 0; i < total; i++) {
    indexPlan.push({ srcIndex: i, isDuplicate: false });
    if (duplicateSet.has(i)) {
      indexPlan.push({ srcIndex: i, isDuplicate: true });
    }
  }

  const copiedPages = await outDoc.copyPages(
    srcDoc,
    indexPlan.map((p) => p.srcIndex)
  );
  copiedPages.forEach((p) => outDoc.addPage(p));

  const firstNewIndexForOld = new Map<number, number>();
  const newSelection: number[] = [];
  indexPlan.forEach((entry, newIdx) => {
    if (!entry.isDuplicate) {
      firstNewIndexForOld.set(entry.srcIndex, newIdx);
    } else {
      newSelection.push(newIdx);
    }
  });

  const updatedPlaced: PlacedSignature[] = [];
  for (const sig of placedSignatures) {
    const mappedIdx = firstNewIndexForOld.get(sig.pageIndex);
    if (mappedIdx !== undefined) {
      updatedPlaced.push({ ...sig, pageIndex: mappedIdx });
      if (duplicateSet.has(sig.pageIndex)) {
        updatedPlaced.push({
          ...sig,
          id: crypto.randomUUID(),
          pageIndex: mappedIdx + 1,
        });
      }
    }
  }

  const newBytes = await outDoc.save({ useObjectStreams: true });
  return { bytes: newBytes, placedSignatures: updatedPlaced, newSelection };
}

/**
 * Deletes selected 0-based page indices (always preserving at least 1 page).
 */
export async function deletePdfPages(
  bytes: Uint8Array,
  pageIndicesToDelete: number[],
  placedSignatures: PlacedSignature[]
): Promise<{ bytes: Uint8Array; placedSignatures: PlacedSignature[] }> {
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  const deleteSet = new Set(pageIndicesToDelete);

  if (deleteSet.size >= total) {
    throw new Error('Cannot delete every page in the PDF. At least one page must remain.');
  }

  const keepIndices: number[] = [];
  const oldToNewIndex = new Map<number, number>();
  for (let i = 0; i < total; i++) {
    if (!deleteSet.has(i)) {
      oldToNewIndex.set(i, keepIndices.length);
      keepIndices.push(i);
    }
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, keepIndices);
  copied.forEach((p) => outDoc.addPage(p));

  const updatedPlaced = placedSignatures
    .filter((s) => oldToNewIndex.has(s.pageIndex))
    .map((s) => ({ ...s, pageIndex: oldToNewIndex.get(s.pageIndex)! }));

  const newBytes = await outDoc.save({ useObjectStreams: true });
  return { bytes: newBytes, placedSignatures: updatedPlaced };
}

/**
 * Reorders a single page from `fromIndex` to `toIndex`.
 */
export async function reorderPdfPage(
  bytes: Uint8Array,
  fromIndex: number,
  toIndex: number,
  placedSignatures: PlacedSignature[]
): Promise<{ bytes: Uint8Array; placedSignatures: PlacedSignature[] }> {
  if (fromIndex === toIndex) return { bytes, placedSignatures };

  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  if (fromIndex < 0 || fromIndex >= total || toIndex < 0 || toIndex >= total) {
    return { bytes, placedSignatures };
  }

  const order = Array.from({ length: total }, (_, i) => i);
  const [moved] = order.splice(fromIndex, 1);
  order.splice(toIndex, 0, moved);

  const oldToNew = new Map<number, number>();
  order.forEach((oldIdx, newIdx) => oldToNew.set(oldIdx, newIdx));

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, order);
  copied.forEach((p) => outDoc.addPage(p));

  const updatedPlaced = placedSignatures.map((s) => ({
    ...s,
    pageIndex: oldToNew.get(s.pageIndex) ?? s.pageIndex,
  }));

  const newBytes = await outDoc.save({ useObjectStreams: true });
  return { bytes: newBytes, placedSignatures: updatedPlaced };
}

/**
 * Rotates selected pages clockwise by `deltaDegrees` (90 or -90).
 */
export async function rotatePdfPages(
  bytes: Uint8Array,
  pageIndices: number[],
  deltaDegrees: number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  for (const idx of pageIndices) {
    const page = doc.getPage(idx);
    const current = page.getRotation().angle;
    const next = (((current + deltaDegrees) % 360) + 360) % 360;
    page.setRotation(degrees(next));
  }
  return doc.save({ useObjectStreams: true });
}

/**
 * Appends pages from another PDF into the current document.
 */
export async function appendPdfDocument(
  baseBytes: Uint8Array,
  extraBytes: Uint8Array
): Promise<Uint8Array> {
  const baseDoc = await PDFDocument.load(baseBytes, { ignoreEncryption: true });
  const extraDoc = await PDFDocument.load(extraBytes, { ignoreEncryption: true });
  const copied = await baseDoc.copyPages(extraDoc, extraDoc.getPageIndices());
  copied.forEach((p) => baseDoc.addPage(p));
  return baseDoc.save({ useObjectStreams: true });
}

/**
 * Layer 4 Anti-Extract Page-Fuse Helper:
 * Composites the watermarked signature directly onto a high-DPI crop of the actual
 * underlying PDF page region (contract text, lines, borders) and re-embeds the lossless
 * CRC-32 forensic watermark so NO standalone transparent signature PNG XObject exists in the PDF.
 */
async function fuseSignatureWithUnderlyingPageRegion(
  pdfProxy: PDFDocumentProxy,
  item: PlacedSignature,
  fileName: string
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const pdfPage = await pdfProxy.getPage(item.pageIndex + 1);
    const scale = 2.4;
    const viewport = pdfPage.getViewport({ scale });

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = Math.max(1, Math.round(viewport.width));
    pageCanvas.height = Math.max(1, Math.round(viewport.height));
    const pageCtx = pageCanvas.getContext('2d');
    if (!pageCtx) return null;

    pageCtx.fillStyle = '#ffffff';
    pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    await pdfPage.render({ canvasContext: pageCtx, viewport }).promise;

    const cropX = Math.max(0, Math.round((item.xPercent / 100) * pageCanvas.width));
    const cropY = Math.max(0, Math.round((item.yPercent / 100) * pageCanvas.height));
    const cropW = Math.max(32, Math.min(pageCanvas.width - cropX, Math.round((item.widthPercent / 100) * pageCanvas.width)));
    const cropH = Math.max(24, Math.min(pageCanvas.height - cropY, Math.round((item.heightPercent / 100) * pageCanvas.height)));

    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = cropW;
    patchCanvas.height = cropH;
    const patchCtx = patchCanvas.getContext('2d');
    if (!patchCtx) return null;

    // 1. Copy underlying printed PDF document pixels into opaque patch
    patchCtx.fillStyle = '#ffffff';
    patchCtx.fillRect(0, 0, cropW, cropH);
    patchCtx.drawImage(pageCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

    // 2. Load protected signature PNG and composite onto underlying document pixels
    const sigImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Signature decode failed'));
      img.src = item.dataUrl;
    });
    patchCtx.save();
    patchCtx.globalCompositeOperation = 'multiply';
    patchCtx.drawImage(sigImg, 0, 0, cropW, cropH);
    patchCtx.restore();

    // 3. Re-embed invisible CRC-32 forensic watermark into the opaque fused patch
    if (item.antiCopyConfig?.invisibleForensicTag) {
      const imgData = patchCtx.getImageData(0, 0, cropW, cropH);
      encodeForensicWatermarkIntoRgba(imgData.data, {
        docName: fileName,
        docHash: item.docBindingHash || '00000000',
        dateIso: new Date().toISOString().slice(0, 10),
        purpose: item.antiCopyConfig.purposeNote || '',
        preset: item.antiCopyConfig.preset,
      });
      patchCtx.putImageData(imgData, 0, 0);
    }

    return patchCanvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Permanently flattens placed signature overlays into the PDF page content streams.
 * When `fuseIntoPageRasterOnFlatten` is enabled on an Anti-Copy protected signature and `pdfProxy`
 * is provided, fuses the signature irreversibly with the underlying PDF page pixels.
 */
export async function flattenSignaturesIntoPdf(
  bytes: Uint8Array,
  placedSignatures: PlacedSignature[],
  options?: { pdfProxy?: PDFDocumentProxy | null; fileName?: string }
): Promise<Uint8Array> {
  if (placedSignatures.length === 0) return bytes;

  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const embeddedCache = new Map<string, Awaited<ReturnType<typeof doc.embedPng>>>();

  for (const item of placedSignatures) {
    if (item.pageIndex < 0 || item.pageIndex >= doc.getPageCount()) continue;
    const page = doc.getPage(item.pageIndex);
    const { width: pageW, height: pageH } = page.getSize();

    let finalPngDataUrl = item.dataUrl;
    if (
      item.antiCopyConfig?.enabled &&
      item.antiCopyConfig.fuseIntoPageRasterOnFlatten &&
      options?.pdfProxy
    ) {
      const fused = await fuseSignatureWithUnderlyingPageRegion(
        options.pdfProxy,
        item,
        options.fileName || 'Document.pdf'
      );
      if (fused) finalPngDataUrl = fused;
    }

    let embeddedImg = embeddedCache.get(finalPngDataUrl);
    if (!embeddedImg) {
      embeddedImg = await doc.embedPng(finalPngDataUrl);
      embeddedCache.set(finalPngDataUrl, embeddedImg);
    }

    const drawW = (item.widthPercent / 100) * pageW;
    const drawH = (item.heightPercent / 100) * pageH;
    const drawX = (item.xPercent / 100) * pageW;
    const drawY = pageH - (item.yPercent / 100) * pageH - drawH;

    page.drawImage(embeddedImg, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });
  }

  return doc.save({ useObjectStreams: true });
}


/**
 * Extracts positioned selectable text spans from a PDF page so users can highlight,
 * select, and copy digital or newly-OCR'd text directly inside the Page Editor.
 */
export async function extractPageSelectableSpans(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number
): Promise<import('../types/pdf').SelectableTextSpan[]> {
  const page = await pdfProxy.getPage(pageIndex + 1);
  const vp = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();
  const spans: import('../types/pdf').SelectableTextSpan[] = [];

  for (const item of textContent.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
    const fontHeight = Math.max(6, Math.hypot(tx[2], tx[3]));
    const left = tx[4];
    const top = tx[5] - fontHeight * 0.86;
    const width = Math.max(4, item.width);

    spans.push({
      text: item.str,
      leftPercent: Math.max(0, Math.min(99, (left / Math.max(1, vp.width)) * 100)),
      topPercent: Math.max(0, Math.min(99, (top / Math.max(1, vp.height)) * 100)),
      widthPercent: Math.max(0.5, Math.min(100, (width / Math.max(1, vp.width)) * 100)),
      heightPercent: Math.max(0.8, Math.min(50, (fontHeight / Math.max(1, vp.height)) * 100)),
      fontSizePx: fontHeight,
    });
  }

  return spans;
}
