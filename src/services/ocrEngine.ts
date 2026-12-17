import { createWorker, OEM, PSM } from 'tesseract.js';
import type { Worker as TesseractWorker } from 'tesseract.js';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  PDFDocument,
  PDFFont,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import type {
  OcrEmbedMode,
  OcrLineBox,
  OcrPageResult,
  OcrWordBox,
  PageScanStatus,
  VaultFontEntry,
} from '../types/pdf';
import {
  BUNDLED_OCR_LANG_CODES,
  TESSERACT_BRIDGE_CACHE_PATH,
  hasStoredCustomOverride,
  resolveOcrLanguagesForWorker,
  stageLanguagesForTesseractWorker,
} from './ocrLanguagePackVault';
import {
  canPdfFontEncodeText,
  getPdfLibFontkit,
  hasNonWinAnsiChars,
  resolveVaultFontBytesById,
} from './fontVaultEngine';

export interface OcrLanguageOption {
  code: string;
  label: string;
}

export const SUPPORTED_OCR_LANGUAGES: OcrLanguageOption[] = [
  { code: 'eng', label: 'English (eng)' },
  { code: 'tur', label: 'Turkish (tur)' },
  { code: 'deu', label: 'German (deu)' },
  { code: 'fra', label: 'French (fra)' },
  { code: 'spa', label: 'Spanish (spa)' },
  { code: 'ita', label: 'Italian (ita)' },
  { code: 'por', label: 'Portuguese (por)' },
  { code: 'nld', label: 'Dutch (nld)' },
  { code: 'pol', label: 'Polish (pol)' },
  { code: 'ces', label: 'Czech (ces)' },
  { code: 'rus', label: 'Russian (rus)' },
  { code: 'ukr', label: 'Ukrainian (ukr)' },
  { code: 'ell', label: 'Greek (ell)' },
  { code: 'ara', label: 'Arabic (ara)' },
  { code: 'jpn', label: 'Japanese (jpn)' },
  { code: 'chi_sim', label: 'Chinese Simplified (chi_sim)' },
  { code: 'eng+tur', label: 'English + Turkish (eng+tur)' },
  { code: 'eng+deu', label: 'English + German (eng+deu)' },
  { code: 'eng+tur+deu', label: 'EN + TR + DE (eng+tur+deu)' },
];

export interface OcrProgressUpdate {
  pageNumber?: number;
  status: string;
  progress: number; // 0..1
}

let cachedWorker: TesseractWorker | null = null;
let cachedWorkerLang: string | null = null;
let activeProgressCallback: ((u: OcrProgressUpdate) => void) | null = null;

/**
 * Terminates any cached Tesseract worker (call when user imports/deletes a language pack
 * so the next OCR run cleanly loads the updated traineddata).
 */
export async function resetCachedOcrWorker(): Promise<void> {
  if (cachedWorker) {
    await cachedWorker.terminate().catch(() => {});
    cachedWorker = null;
    cachedWorkerLang = null;
  }
}

/* ============================================================================
 * 1. PURE AUTO-DESKEW SOLVER (±0.1° TO ±15.0° PROJECTION-PROFILE VARIANCE)
 * ========================================================================== */

/**
 * Pure mathematical 2-stage projection-profile variance + row-gradient energy skew solver.
 * Positive returned `detectedAngleDeg` means text lines tilt clockwise (need `-angle` to straighten).
 */
export function solveSkewAngleFromInkPoints(
  ptsX: Float32Array,
  ptsY: Float32Array,
  width: number,
  height: number
): { detectedAngleDeg: number; confidence: number } {
  const k = Math.min(ptsX.length, ptsY.length);
  if (k < 60) {
    return { detectedAngleDeg: 0, confidence: 0 };
  }

  const maxDim = Math.ceil(Math.hypot(width, height)) + 4;
  const halfBins = Math.floor(maxDim / 2);
  const bins = new Int32Array(maxDim);

  const scoreAngle = (deg: number): number => {
    bins.fill(0);
    const rad = (-deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    for (let i = 0; i < k; i++) {
      const ry = Math.round(ptsX[i] * sin + ptsY[i] * cos) + halfBins;
      if (ry >= 0 && ry < maxDim) {
        bins[ry]++;
      }
    }

    let energy = 0;
    let grad = 0;
    let prev = bins[0];
    for (let r = 1; r < maxDim; r++) {
      const cur = bins[r];
      energy += cur * cur;
      const diff = cur - prev;
      grad += diff * diff;
      prev = cur;
    }
    return energy * 0.4 + grad * 0.6;
  };

  // Stage 1: Coarse sweep -15.0° .. +15.0° (step 0.5°)
  let bestCoarse = 0;
  let bestCoarseScore = -1;
  const zeroScore = scoreAngle(0);

  for (let a = -15; a <= 15.001; a += 0.5) {
    const sc = scoreAngle(a);
    if (sc > bestCoarseScore) {
      bestCoarseScore = sc;
      bestCoarse = a;
    }
  }

  // Stage 2: Fine precision sweep ±0.7° around peak (step 0.1°)
  let bestFine = bestCoarse;
  let bestFineScore = bestCoarseScore;
  for (let a = bestCoarse - 0.7; a <= bestCoarse + 0.701; a += 0.1) {
    if (a < -15 || a > 15) continue;
    const sc = scoreAngle(a);
    if (sc > bestFineScore) {
      bestFineScore = sc;
      bestFine = a;
    }
  }

  const roundedAngle = Math.round(bestFine * 10) / 10;
  const gainRatio = zeroScore > 0 ? bestFineScore / zeroScore : 1;
  const confidence =
    Math.abs(roundedAngle) < 0.2
      ? 95
      : Math.max(25, Math.min(99, Math.round((gainRatio - 1) * 180 + 48)));

  return {
    detectedAngleDeg: Math.abs(roundedAngle) < 0.2 ? 0 : roundedAngle,
    confidence,
  };
}

/**
 * Detects page text-line skew angle (`-15.0°` .. `+15.0°`, `0.1°` step) directly on a canvas.
 */
export function detectCanvasSkewAngle(
  sourceCanvas: HTMLCanvasElement
): { detectedAngleDeg: number; confidence: number } {
  const maxProbeW = 480;
  const scale = Math.min(1, maxProbeW / Math.max(1, sourceCanvas.width));
  const w = Math.max(64, Math.floor(sourceCanvas.width * scale));
  const h = Math.max(64, Math.floor(sourceCanvas.height * scale));

  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const pCtx = probe.getContext('2d', { willReadFrequently: true });
  if (!pCtx) return { detectedAngleDeg: 0, confidence: 0 };

  pCtx.fillStyle = '#ffffff';
  pCtx.fillRect(0, 0, w, h);
  pCtx.drawImage(sourceCanvas, 0, 0, w, h);

  const imgData = pCtx.getImageData(0, 0, w, h).data;
  const xStart = Math.floor(w * 0.06);
  const xEnd = Math.floor(w * 0.94);
  const yStart = Math.floor(h * 0.06);
  const yEnd = Math.floor(h * 0.94);

  const hist = new Uint32Array(256);
  for (let y = yStart; y < yEnd; y += 2) {
    for (let x = xStart; x < xEnd; x += 2) {
      const idx = (y * w + x) * 4;
      const lum = (imgData[idx] * 77 + imgData[idx + 1] * 150 + imgData[idx + 2] * 29) >> 8;
      hist[lum]++;
    }
  }

  let peakLum = 250;
  let peakCount = 0;
  for (let l = 150; l <= 255; l++) {
    if (hist[l] > peakCount) {
      peakCount = hist[l];
      peakLum = l;
    }
  }
  const inkThresh = Math.max(85, Math.min(210, peakLum - 42));

  const rawPtsX: number[] = [];
  const rawPtsY: number[] = [];
  const cx = w * 0.5;
  const cy = h * 0.5;

  for (let y = yStart; y < yEnd; y += 2) {
    for (let x = xStart; x < xEnd; x += 2) {
      const idx = (y * w + x) * 4;
      const lum = (imgData[idx] * 77 + imgData[idx + 1] * 150 + imgData[idx + 2] * 29) >> 8;
      if (lum < inkThresh) {
        rawPtsX.push(x - cx);
        rawPtsY.push(y - cy);
      }
    }
  }

  if (rawPtsX.length < 80) {
    return { detectedAngleDeg: 0, confidence: 0 };
  }

  const step = Math.max(1, Math.floor(rawPtsX.length / 9000));
  const count = Math.ceil(rawPtsX.length / step);
  const ptsX = new Float32Array(count);
  const ptsY = new Float32Array(count);
  let k = 0;
  for (let i = 0; i < rawPtsX.length && k < count; i += step) {
    ptsX[k] = rawPtsX[i];
    ptsY[k] = rawPtsY[i];
    k++;
  }

  return solveSkewAngleFromInkPoints(ptsX.subarray(0, k), ptsY.subarray(0, k), w, h);
}

/**
 * Produces a cleanly rotated (straightened by `-tiltDeg`) copy of `sourceCanvas`
 * with high-quality resampling and optional rotated-edge zoom trimming.
 */
export function createDeskewedCanvas(
  sourceCanvas: HTMLCanvasElement,
  tiltDeg: number,
  trimCornerZoom = false
): HTMLCanvasElement {
  const dst = document.createElement('canvas');
  dst.width = sourceCanvas.width;
  dst.height = sourceCanvas.height;
  const dctx = dst.getContext('2d');
  if (!dctx) return sourceCanvas;

  dctx.fillStyle = '#ffffff';
  dctx.fillRect(0, 0, dst.width, dst.height);
  dctx.imageSmoothingEnabled = true;
  dctx.imageSmoothingQuality = 'high';

  const rad = (-tiltDeg * Math.PI) / 180;
  const zoomFactor = trimCornerZoom
    ? 1 + Math.min(0.08, Math.abs(Math.sin(rad)) * 0.72)
    : 1;

  dctx.save();
  dctx.translate(dst.width / 2, dst.height / 2);
  dctx.rotate(rad);
  dctx.scale(zoomFactor, zoomFactor);
  dctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
  dctx.restore();
  return dst;
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.92): {
  dataUrl: string;
  bytes: Uint8Array;
} {
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { dataUrl, bytes };
}

/* ============================================================================
 * 2. SCANNED PAGE DETECTION & OFFLINE MULTI-LANGUAGE WORKER
 * ========================================================================== */

/**
 * Inspects all pages in a PDF to detect flat scanned pages (pages containing
 * raster images with little or no selectable PDF text).
 */
export async function detectScannedPages(
  pdfProxy: PDFDocumentProxy
): Promise<PageScanStatus[]> {
  const results: PageScanStatus[] = [];

  for (let p = 1; p <= pdfProxy.numPages; p++) {
    const page = await pdfProxy.getPage(p);
    const [textContent, opList] = await Promise.all([
      page.getTextContent(),
      page.getOperatorList(),
    ]);

    let charCount = 0;
    for (const item of textContent.items) {
      if ('str' in item && typeof item.str === 'string') {
        charCount += item.str.replace(/\s+/g, '').length;
      }
    }

    let hasRasterImages = false;
    for (const fn of opList.fnArray) {
      if (
        fn === pdfjsLib.OPS.paintImageXObject ||
        fn === pdfjsLib.OPS.paintInlineImageXObject ||
        fn === pdfjsLib.OPS.paintImageMaskXObject
      ) {
        hasRasterImages = true;
        break;
      }
    }

    const classification =
      hasRasterImages && charCount < 18
        ? 'scanned'
        : hasRasterImages
          ? 'hybrid'
          : 'digital';

    results.push({
      pageIndex: p - 1,
      pageNumber: p,
      classification,
      extractedCharCount: charCount,
      hasRasterImages,
    });
  }

  return results;
}

async function getOrInitOcrWorker(
  langSpec: string,
  customTrainedData?: { code: string; bytes: Uint8Array } | null
): Promise<TesseractWorker> {
  const origin = window.location.origin;
  const normalizedCodes = customTrainedData
    ? [customTrainedData.code.trim().toLowerCase() || 'custom']
    : Array.from(
        new Set(
          langSpec
            .split('+')
            .map((c) => c.trim().toLowerCase())
            .filter(Boolean)
        )
      );
  if (normalizedCodes.length === 0) normalizedCodes.push('eng');

  const langString = normalizedCodes.join('+');
  const effectiveKey = customTrainedData
    ? `custom:${langString}:${customTrainedData.bytes.byteLength}`
    : `vault:${langString}`;

  if (cachedWorker && cachedWorkerLang === effectiveKey) {
    return cachedWorker;
  }

  await resetCachedOcrWorker();

  // Check if all requested codes are pure bundled local packs (eng / tur / deu) with no custom override
  let allPureBundled = !customTrainedData && normalizedCodes.every((c) => BUNDLED_OCR_LANG_CODES.has(c));
  if (allPureBundled) {
    for (const c of normalizedCodes) {
      if (await hasStoredCustomOverride(c)) {
        allPureBundled = false;
        break;
      }
    }
  }

  let workerOptions: Record<string, unknown>;
  if (allPureBundled) {
    // Fast Path A: Fetch bundled local Apache-2.0 eng / tur / deu packs straight from /tesseract/tessdata
    workerOptions = {
      workerPath: `${origin}/tesseract/worker.min.js`,
      corePath: `${origin}/tesseract`,
      langPath: `${origin}/tesseract/tessdata`,
      gzip: true,
      workerBlobURL: false,
      cacheMethod: 'none',
    };
  } else {
    // Universal Path B: Resolve from IndexedDB Language Pack Vault (or download & cache once)
    // and stage into Tesseract's IndexedDB read-only bridge so plain string `langString` is used!
    let resolvedLangs: Array<{ code: string; data: Uint8Array }>;
    if (customTrainedData) {
      const copy = new Uint8Array(customTrainedData.bytes.byteLength);
      copy.set(customTrainedData.bytes);
      resolvedLangs = [{ code: normalizedCodes[0], data: copy }];
    } else {
      resolvedLangs = await resolveOcrLanguagesForWorker(normalizedCodes, (code, frac) => {
        activeProgressCallback?.({
          status: `Caching offline pack "${code}"`,
          progress: Math.max(0.05, Math.min(0.95, frac)),
        });
      });
    }
    await stageLanguagesForTesseractWorker(resolvedLangs);

    workerOptions = {
      workerPath: `${origin}/tesseract/worker.min.js`,
      corePath: `${origin}/tesseract`,
      cachePath: TESSERACT_BRIDGE_CACHE_PATH,
      cacheMethod: 'readOnly',
      workerBlobURL: false,
    };
  }

  const worker = await createWorker(langString, OEM.LSTM_ONLY, {
    ...workerOptions,
    logger: (msg) => {
      if (activeProgressCallback && typeof msg.progress === 'number') {
        activeProgressCallback({
          status: msg.status || 'recognizing text',
          progress: msg.progress,
        });
      }
    },
    errorHandler: (err) => {
      console.error('Local OCR worker error:', err);
    },
  });

  await worker.setParameters({
    tessedit_pageseg_mode: PSM.AUTO,
    preserve_interword_spaces: '1',
  });

  cachedWorker = worker;
  cachedWorkerLang = effectiveKey;
  return worker;
}

/**
 * Samples the local background color (border ring median) and darkest ink color
 * around a recognized line bounding box so Mode B can cleanly replace scan text.
 */
function sampleLineColors(
  colorData: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): { bgRgb: [number, number, number]; inkRgb: [number, number, number] } {
  const bx0 = Math.max(0, Math.min(imgW - 1, Math.floor(x0)));
  const by0 = Math.max(0, Math.min(imgH - 1, Math.floor(y0)));
  const bx1 = Math.max(bx0 + 1, Math.min(imgW, Math.ceil(x1)));
  const by1 = Math.max(by0 + 1, Math.min(imgH, Math.ceil(y1)));

  const bgSamplesR: number[] = [];
  const bgSamplesG: number[] = [];
  const bgSamplesB: number[] = [];

  const pad = 3;
  const sx0 = Math.max(0, bx0 - pad);
  const sy0 = Math.max(0, by0 - pad);
  const sx1 = Math.min(imgW - 1, bx1 + pad);
  const sy1 = Math.min(imgH - 1, by1 + pad);

  const stepX = Math.max(1, Math.floor((sx1 - sx0) / 24));
  for (let x = sx0; x <= sx1; x += stepX) {
    for (const y of [sy0, sy1]) {
      const idx = (y * imgW + x) * 4;
      bgSamplesR.push(colorData[idx]);
      bgSamplesG.push(colorData[idx + 1]);
      bgSamplesB.push(colorData[idx + 2]);
    }
  }

  const median = (arr: number[], fallback: number) => {
    if (arr.length === 0) return fallback;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const bgR = median(bgSamplesR, 255);
  const bgG = median(bgSamplesG, 255);
  const bgB = median(bgSamplesB, 255);

  let darkR = 20;
  let darkG = 24;
  let darkB = 33;
  let minLum = 999;

  const stepInX = Math.max(1, Math.floor((bx1 - bx0) / 28));
  const stepInY = Math.max(1, Math.floor((by1 - by0) / 8));
  for (let y = by0; y < by1; y += stepInY) {
    for (let x = bx0; x < bx1; x += stepInX) {
      const idx = (y * imgW + x) * 4;
      const r = colorData[idx];
      const g = colorData[idx + 1];
      const b = colorData[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < minLum) {
        minLum = lum;
        darkR = r;
        darkG = g;
        darkB = b;
      }
    }
  }

  return {
    bgRgb: [
      Number((bgR / 255).toFixed(3)),
      Number((bgG / 255).toFixed(3)),
      Number((bgB / 255).toFixed(3)),
    ],
    inkRgb: [
      Number((darkR / 255).toFixed(3)),
      Number((darkG / 255).toFixed(3)),
      Number((darkB / 255).toFixed(3)),
    ],
  };
}

/**
 * Enhances scan contrast on a working canvas copy to boost OCR accuracy on
 * washed-out scans and camera photos.
 */
function createContrastEnhancedCanvas(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.drawImage(sourceCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  const d = imgData.data;
  const contrast = 1.3;

  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    let v = (lum - 128) * contrast + 128;
    if (v > 232) v = 255;
    if (v < 18) v = 0;
    const clamped = Math.max(0, Math.min(255, Math.round(v)));
    d[i] = clamped;
    d[i + 1] = clamped;
    d[i + 2] = clamped;
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/**
 * Runs 100% local OCR on a single PDF page with optional integrated Auto-Deskew pre-straightening
 * and offline multi-language support (`eng+tur+deu`, etc.).
 */
export async function recognizePdfPageLocally(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number,
  options: {
    language: string;
    enhanceScanContrast: boolean;
    autoDeskew?: boolean;
    autoDeskewTrimZoom?: boolean;
    manualDeskewAngleDeg?: number;
    customTrainedData?: { code: string; bytes: Uint8Array } | null;
    onProgress?: (update: OcrProgressUpdate) => void;
  }
): Promise<OcrPageResult> {
  const page = await pdfProxy.getPage(pageIndex + 1);
  // Render at ~216 DPI (3x 72pt) for crisp glyph recognition
  const renderScale = 3.0;
  const vp = page.getViewport({ scale: renderScale });

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = Math.max(1, Math.floor(vp.width));
  rawCanvas.height = Math.max(1, Math.floor(vp.height));
  const rawCtx = rawCanvas.getContext('2d', { willReadFrequently: true });
  if (!rawCtx) {
    throw new Error('Could not create canvas context for OCR rendering.');
  }

  rawCtx.fillStyle = '#ffffff';
  rawCtx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
  await page.render({ canvasContext: rawCtx, viewport: vp }).promise;

  // Stage A: Integrated Auto-Deskew Pre-Processing Pipeline
  let deskewAngleDeg = 0;
  let deskewConfidence = 0;
  let deskewApplied = false;
  let workingColorCanvas = rawCanvas;
  let straightenedPreviewDataUrl: string | undefined;
  let straightenedJpgBytes: Uint8Array | undefined;

  if (options.autoDeskew || (options.manualDeskewAngleDeg && Math.abs(options.manualDeskewAngleDeg) >= 0.2)) {
    options.onProgress?.({
      pageNumber: pageIndex + 1,
      status: 'Detecting scan tilt (Auto-Deskew)…',
      progress: 0.08,
    });

    if (options.manualDeskewAngleDeg !== undefined && Math.abs(options.manualDeskewAngleDeg) >= 0.2) {
      deskewAngleDeg = Math.round(options.manualDeskewAngleDeg * 10) / 10;
      deskewConfidence = 100;
    } else {
      const skew = detectCanvasSkewAngle(rawCanvas);
      deskewAngleDeg = skew.detectedAngleDeg;
      deskewConfidence = skew.confidence;
    }

    if (Math.abs(deskewAngleDeg) >= 0.25) {
      options.onProgress?.({
        pageNumber: pageIndex + 1,
        status: `Auto-Deskew straightening ${(-deskewAngleDeg).toFixed(1)}°…`,
        progress: 0.14,
      });
      workingColorCanvas = createDeskewedCanvas(
        rawCanvas,
        deskewAngleDeg,
        options.autoDeskewTrimZoom ?? false
      );
      deskewApplied = true;
      const encoded = canvasToJpegBytes(workingColorCanvas, 0.92);
      straightenedPreviewDataUrl = encoded.dataUrl;
      straightenedJpgBytes = encoded.bytes;
    }
  }

  const workingCtx = workingColorCanvas.getContext('2d', { willReadFrequently: true })!;
  const colorImageData = workingCtx.getImageData(
    0,
    0,
    workingColorCanvas.width,
    workingColorCanvas.height
  ).data;

  // Stage B: Optional Contrast Enhancement
  const ocrInputCanvas = options.enhanceScanContrast
    ? createContrastEnhancedCanvas(workingColorCanvas)
    : workingColorCanvas;

  activeProgressCallback = options.onProgress
    ? (u) => options.onProgress!({ ...u, pageNumber: pageIndex + 1 })
    : null;

  try {
    const worker = await getOrInitOcrWorker(options.language, options.customTrainedData);
    const result = await worker.recognize(
      ocrInputCanvas,
      {},
      {
        text: true,
        blocks: true,
      }
    );

    const W = Math.max(1, workingColorCanvas.width);
    const H = Math.max(1, workingColorCanvas.height);
    const lines: OcrLineBox[] = [];

    for (const block of result.data.blocks ?? []) {
      for (const para of block.paragraphs ?? []) {
        for (const line of para.lines ?? []) {
          const cleanLineText = (line.text || '').replace(/\r?\n/g, ' ').trim();
          if (!cleanLineText) continue;

          const words: OcrWordBox[] = (line.words ?? [])
            .map((w) => ({
              text: (w.text || '').trim(),
              confidence: w.confidence ?? line.confidence ?? 0,
              x0Norm: Math.max(0, Math.min(1, w.bbox.x0 / W)),
              y0Norm: Math.max(0, Math.min(1, w.bbox.y0 / H)),
              x1Norm: Math.max(0, Math.min(1, w.bbox.x1 / W)),
              y1Norm: Math.max(0, Math.min(1, w.bbox.y1 / H)),
            }))
            .filter((w) => w.text.length > 0);

          const { bgRgb, inkRgb } = sampleLineColors(
            colorImageData,
            W,
            H,
            line.bbox.x0,
            line.bbox.y0,
            line.bbox.x1,
            line.bbox.y1
          );

          lines.push({
            id: crypto.randomUUID(),
            text: cleanLineText,
            confidence: Math.round(line.confidence ?? result.data.confidence ?? 0),
            x0Norm: Math.max(0, Math.min(1, line.bbox.x0 / W)),
            y0Norm: Math.max(0, Math.min(1, line.bbox.y0 / H)),
            x1Norm: Math.max(0, Math.min(1, line.bbox.x1 / W)),
            y1Norm: Math.max(0, Math.min(1, line.bbox.y1 / H)),
            words,
            bgRgb,
            inkRgb,
          });
        }
      }
    }

    const fullText = lines.map((l) => l.text).join('\n');
    return {
      pageIndex,
      pageNumber: pageIndex + 1,
      language: options.customTrainedData?.code ?? options.language,
      averageConfidence: Math.round(result.data.confidence ?? 0),
      fullText,
      lines,
      deskewAngleDeg,
      deskewConfidence,
      deskewApplied,
      straightenedPreviewDataUrl,
      straightenedJpgBytes,
    };
  } finally {
    activeProgressCallback = null;
  }
}

/**
 * Fallback normalizer used ONLY when no Unicode `.ttf`/`.otf` font is available for a glyph.
 */
function sanitizeForWinAnsi(input: string): string {
  const charMap: Record<string, string> = {
    ğ: 'g',
    Ğ: 'G',
    ş: 's',
    Ş: 'S',
    ı: 'i',
    İ: 'I',
    ﬁ: 'fi',
    ﬂ: 'fl',
    '“': '"',
    '”': '"',
    '‘': "'",
    '’': "'",
    '—': '-',
    '–': '-',
    '…': '...',
    '•': '*',
  };

  let out = '';
  for (const ch of input) {
    if (charMap[ch] !== undefined) {
      out += charMap[ch];
      continue;
    }
    const code = ch.charCodeAt(0);
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += ch;
    } else {
      const decomposed = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      for (const dc of decomposed) {
        const dCode = dc.charCodeAt(0);
        if ((dCode >= 0x20 && dCode <= 0x7e) || (dCode >= 0xa0 && dCode <= 0xff)) {
          out += dc;
        }
      }
    }
  }
  return out;
}

export interface OcrPdfEmbedOptions {
  applyDeskewToPdf?: boolean;
  vaultFonts?: VaultFontEntry[];
  customFontBytes?: Uint8Array | null;
  customFontId?: string | null;
}

/**
 * Embeds recognized OCR results (and optionally straightened Auto-Deskew page rasters) into the PDF:
 * - Automatically embeds a real Unicode CIDFont (`.ttf`/`.otf` from Font Vault) whenever Turkish,
 *   German, Polish, Greek, Cyrillic, or currency glyphs appear — preserving 100% searchable Unicode!
 * - Mode A (`searchable-invisible`): ISO 32000-1 `3 Tr` invisible selectable text layer.
 * - Mode B (`editable-reconstruct`): Clean background inpainting + crisp visible vector text.
 */
export async function embedOcrResultsIntoPdf(
  sourceBytes: Uint8Array,
  pageResults: OcrPageResult[],
  mode: OcrEmbedMode,
  options?: OcrPdfEmbedOptions
): Promise<Uint8Array> {
  if (pageResults.length === 0) return sourceBytes;

  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const fontFallback = await doc.embedFont(StandardFonts.Helvetica);

  // Resolve Unicode .TTF/.OTF font when needed for Turkish / Greek / Cyrillic / Polish / etc.
  let unicodeFont: PDFFont | null = null;
  const needsUnicode = pageResults.some((pr) =>
    pr.lines.some((l) => hasNonWinAnsiChars(l.text) || l.words.some((w) => hasNonWinAnsiChars(w.text)))
  );

  let fontBytes: Uint8Array | null = options?.customFontBytes ?? null;
  if (!fontBytes && (needsUnicode || options?.customFontId) && options?.vaultFonts?.length) {
    const chosenId = options.customFontId || options.vaultFonts[0]?.id;
    const resolved = await resolveVaultFontBytesById(chosenId, options.vaultFonts);
    if (resolved) fontBytes = resolved.bytes;
  }

  if (fontBytes && fontBytes.byteLength > 12) {
    try {
      const fontkit = await getPdfLibFontkit();
      doc.registerFontkit(fontkit);
      unicodeFont = await doc.embedFont(fontBytes, { subset: true });
    } catch {
      unicodeFont = null;
    }
  }

  const resolveFontAndText = (rawText: string): { font: PDFFont; text: string } | null => {
    const trimmed = rawText.trim();
    if (!trimmed) return null;
    if (unicodeFont && canPdfFontEncodeText(unicodeFont, trimmed)) {
      return { font: unicodeFont, text: trimmed };
    }
    const safe = sanitizeForWinAnsi(trimmed);
    if (!safe.trim()) return null;
    return { font: fontFallback, text: safe };
  };

  for (const pageRes of pageResults) {
    if (pageRes.pageIndex < 0 || pageRes.pageIndex >= doc.getPageCount()) continue;
    let page = doc.getPage(pageRes.pageIndex);
    const { width: pageW, height: pageH } = page.getSize();

    // If Auto-Deskew straightened this scan page, bake the straightened HD page first!
    if (
      options?.applyDeskewToPdf !== false &&
      pageRes.deskewApplied &&
      pageRes.straightenedJpgBytes &&
      pageRes.straightenedJpgBytes.byteLength > 0
    ) {
      const embeddedStraight = await doc.embedJpg(pageRes.straightenedJpgBytes);
      doc.removePage(pageRes.pageIndex);
      page = doc.insertPage(pageRes.pageIndex, [pageW, pageH]);
      page.drawImage(embeddedStraight, { x: 0, y: 0, width: pageW, height: pageH });
    }

    if (mode === 'searchable-invisible') {
      page.pushOperators(PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)]));

      for (const line of pageRes.lines) {
        const joinedWords = line.words.map((w) => w.text).join(' ').trim();
        const userEditedLine = line.text.trim() !== joinedWords;

        if (!userEditedLine && line.words.length > 0) {
          for (const word of line.words) {
            const pair = resolveFontAndText(word.text);
            if (!pair) continue;

            const boxW = Math.max(2, (word.x1Norm - word.x0Norm) * pageW);
            const boxH = Math.max(4, (word.y1Norm - word.y0Norm) * pageH);
            const pdfX = word.x0Norm * pageW;
            const pdfY = pageH - word.y1Norm * pageH + boxH * 0.14;

            let fontSize = Math.max(4, boxH * 0.85);
            const measuredW = pair.font.widthOfTextAtSize(pair.text, fontSize);
            if (measuredW > 0) {
              fontSize = Math.max(3.5, Math.min(boxH * 1.15, fontSize * (boxW / measuredW)));
            }

            page.drawText(pair.text, {
              x: pdfX,
              y: pdfY,
              size: fontSize,
              font: pair.font,
              opacity: 0.001,
            });
          }
        } else {
          const pair = resolveFontAndText(line.text);
          if (!pair) continue;

          const boxW = Math.max(4, (line.x1Norm - line.x0Norm) * pageW);
          const boxH = Math.max(4, (line.y1Norm - line.y0Norm) * pageH);
          const pdfX = line.x0Norm * pageW;
          const pdfY = pageH - line.y1Norm * pageH + boxH * 0.15;

          let fontSize = Math.max(4.5, boxH * 0.82);
          const measuredW = pair.font.widthOfTextAtSize(pair.text, fontSize);
          if (measuredW > boxW && measuredW > 0) {
            fontSize = Math.max(4, fontSize * (boxW / measuredW));
          }

          page.drawText(pair.text, {
            x: pdfX,
            y: pdfY,
            size: fontSize,
            font: pair.font,
            opacity: 0.001,
          });
        }
      }

      page.pushOperators(PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(0)]));
    } else {
      // Mode B: Editable Reconstruction — clean background over raster glyphs + crisp vector text
      for (const line of pageRes.lines) {
        const pair = resolveFontAndText(line.text);
        if (!pair) continue;

        const boxW = Math.max(4, (line.x1Norm - line.x0Norm) * pageW);
        const boxH = Math.max(4, (line.y1Norm - line.y0Norm) * pageH);
        const pdfX = Math.max(0, line.x0Norm * pageW - 1.5);
        const pdfY = Math.max(0, pageH - line.y1Norm * pageH - 1.5);

        page.drawRectangle({
          x: pdfX,
          y: pdfY,
          width: boxW + 3,
          height: boxH + 3,
          color: rgb(line.bgRgb[0], line.bgRgb[1], line.bgRgb[2]),
        });
      }

      for (const line of pageRes.lines) {
        const pair = resolveFontAndText(line.text);
        if (!pair) continue;

        const boxW = Math.max(4, (line.x1Norm - line.x0Norm) * pageW);
        const boxH = Math.max(4, (line.y1Norm - line.y0Norm) * pageH);
        const pdfX = line.x0Norm * pageW;
        const pdfY = pageH - line.y1Norm * pageH + boxH * 0.16;

        let fontSize = Math.max(5, boxH * 0.8);
        const measuredW = pair.font.widthOfTextAtSize(pair.text, fontSize);
        if (measuredW > boxW && measuredW > 0) {
          fontSize = Math.max(4.5, fontSize * (boxW / measuredW));
        }

        page.drawText(pair.text, {
          x: pdfX,
          y: pdfY,
          size: fontSize,
          font: pair.font,
          color: rgb(line.inkRgb[0], line.inkRgb[1], line.inkRgb[2]),
        });
      }
    }
  }

  return doc.save({ useObjectStreams: true });
}
