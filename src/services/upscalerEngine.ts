import {
  PDFDocument,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  StandardFonts,
} from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  PdfUpscaleOptions,
  UpscaleProfileId,
  UpscaleTuningParams,
} from '../types/pdf';
import { embedOcrResultsIntoPdf, recognizePdfPageLocally } from './ocrEngine';
import { extractPageSelectableSpans, openPdfForRendering } from './pdfEngine';

export const DEFAULT_UPSCALE_TUNING: UpscaleTuningParams = {
  profile: 'document-crisp',
  scaleFactor: 2,
  denoiseStrength: 58,
  sharpness: 72,
  contrastBoost: 55,
};

export const UPSCALE_PROFILES: Record<
  UpscaleProfileId,
  {
    title: string;
    badge?: string;
    desc: string;
    defaults: Omit<UpscaleTuningParams, 'profile' | 'scaleFactor'>;
  }
> = {
  'document-crisp': {
    title: 'Document & Text Crisp SR',
    badge: 'Recommended',
    desc: 'Strips JPEG mosquito blocks, Lanczos-3 upscales & tightens blurry letter edges into 300+ DPI ink',
    defaults: { denoiseStrength: 58, sharpness: 74, contrastBoost: 56 },
  },
  'diagram-art': {
    title: 'Diagrams, Charts & Line-Art',
    badge: 'Zero Halo',
    desc: 'Clamped anti-ringing upscaler + bilateral flat-fill cleaner for slides, charts, logos & UI screenshots',
    defaults: { denoiseStrength: 70, sharpness: 68, contrastBoost: 30 },
  },
  'photo-natural': {
    title: 'Photo & Halftone Natural',
    desc: 'Luminance-only micro-contrast enhancement with chroma denoise — zero color fringing',
    defaults: { denoiseStrength: 42, sharpness: 52, contrastBoost: 18 },
  },
  'xerox-hd': {
    title: '600-DPI Archival B&W (Photocopy)',
    desc: 'Flattens uneven lighting + super-resolves into ultra-sharp anti-aliased black-on-white print master',
    defaults: { denoiseStrength: 62, sharpness: 82, contrastBoost: 78 },
  },
};

/* ============================================================================
 * Stage 1: Fast 3x3 Edge-Preserving Bilateral Filter (Removes 8x8 JPEG Blocks)
 * ========================================================================== */
function bilateralDenoiseRgba(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  strength0to100: number
): Uint8ClampedArray {
  if (strength0to100 <= 4) return src;

  const out = new Uint8ClampedArray(src.length);
  out.set(src);

  // Range sigma: higher strength smooths stronger JPEG compression mosquito ringing
  const sigmaColor = 10 + (strength0to100 / 100) * 34;
  const inv2SigmaSq = 1 / (2 * sigmaColor * sigmaColor);

  // Precompute LUT for color delta 0..765
  const rangeLut = new Float32Array(768);
  for (let d = 0; d < 768; d++) {
    const avgDelta = d / 3;
    rangeLut[d] = Math.exp(-avgDelta * avgDelta * inv2SigmaSq);
  }

  const spatialWeights = [
    0.707, 1.0, 0.707,
    1.0,   1.4, 1.0,
    0.707, 1.0, 0.707,
  ];

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const cOff = (y * w + x) * 4;
      const cr = src[cOff];
      const cg = src[cOff + 1];
      const cb = src[cOff + 2];

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumW = 0;
      let k = 0;

      for (let dy = -1; dy <= 1; dy++) {
        const rowOff = (y + dy) * w;
        for (let dx = -1; dx <= 1; dx++) {
          const nOff = (rowOff + (x + dx)) * 4;
          const nr = src[nOff];
          const ng = src[nOff + 1];
          const nb = src[nOff + 2];
          const diff = Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb);
          const wgt = spatialWeights[k++] * rangeLut[diff];
          sumR += nr * wgt;
          sumG += ng * wgt;
          sumB += nb * wgt;
          sumW += wgt;
        }
      }

      const invW = 1 / Math.max(1e-5, sumW);
      out[cOff] = Math.round(sumR * invW);
      out[cOff + 1] = Math.round(sumG * invW);
      out[cOff + 2] = Math.round(sumB * invW);
      out[cOff + 3] = src[cOff + 3];
    }
  }

  return out;
}

/* ============================================================================
 * Stage 2: Separable Clamped Anti-Ringing Lanczos-3 Super-Sampler
 * ========================================================================== */
function sinc(x: number): number {
  if (Math.abs(x) < 1e-7) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function lanczos3Kernel(x: number): number {
  const ax = Math.abs(x);
  if (ax >= 3) return 0;
  return sinc(x) * sinc(x / 3);
}

function precomputeLanczos1D(srcLen: number, dstLen: number) {
  const taps = 6;
  const indices = new Int32Array(dstLen * taps);
  const weights = new Float32Array(dstLen * taps);
  const scale = srcLen / dstLen;

  for (let dst = 0; dst < dstLen; dst++) {
    const srcCenter = (dst + 0.5) * scale - 0.5;
    const baseIdx = Math.floor(srcCenter) - 2;
    let wSum = 0;

    for (let t = 0; t < taps; t++) {
      const samplePos = baseIdx + t;
      const clampedIdx = Math.max(0, Math.min(srcLen - 1, samplePos));
      const w = lanczos3Kernel(srcCenter - samplePos);
      indices[dst * taps + t] = clampedIdx;
      weights[dst * taps + t] = w;
      wSum += w;
    }

    const inv = wSum !== 0 ? 1 / wSum : 1;
    for (let t = 0; t < taps; t++) {
      weights[dst * taps + t] *= inv;
    }
  }

  return { taps, indices, weights };
}

function lanczos3UpscaleRgba(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  ringingTolerance: number
): Uint8ClampedArray {
  const hTable = precomputeLanczos1D(srcW, dstW);
  const vTable = precomputeLanczos1D(srcH, dstH);

  // Pass 1: Horizontal resample (srcW x srcH -> dstW x srcH) in Float32
  const horiz = new Float32Array(dstW * srcH * 4);
  for (let y = 0; y < srcH; y++) {
    const srcRow = y * srcW * 4;
    const dstRow = y * dstW * 4;

    for (let x = 0; x < dstW; x++) {
      const tBase = x * 6;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let t = 0; t < 6; t++) {
        const sIdx = srcRow + hTable.indices[tBase + t] * 4;
        const w = hTable.weights[tBase + t];
        r += src[sIdx] * w;
        g += src[sIdx + 1] * w;
        b += src[sIdx + 2] * w;
        a += src[sIdx + 3] * w;
      }

      const dIdx = dstRow + x * 4;
      horiz[dIdx] = r;
      horiz[dIdx + 1] = g;
      horiz[dIdx + 2] = b;
      horiz[dIdx + 3] = a;
    }
  }

  // Pass 2: Vertical resample (dstW x srcH -> dstW x dstH) with Anti-Ringing Clamp!
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    const tBase = y * 6;
    const sy0 = Math.max(0, Math.min(srcH - 1, Math.floor((y + 0.5) * scaleY - 0.5)));
    const sy1 = Math.min(srcH - 1, sy0 + 1);

    for (let x = 0; x < dstW; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let t = 0; t < 6; t++) {
        const hRow = vTable.indices[tBase + t] * dstW * 4;
        const hIdx = hRow + x * 4;
        const w = vTable.weights[tBase + t];
        r += horiz[hIdx] * w;
        g += horiz[hIdx + 1] * w;
        b += horiz[hIdx + 2] * w;
        a += horiz[hIdx + 3] * w;
      }

      // Local 2x2 source neighborhood min/max anti-ringing guard
      const sx0 = Math.max(0, Math.min(srcW - 1, Math.floor((x + 0.5) * scaleX - 0.5)));
      const sx1 = Math.min(srcW - 1, sx0 + 1);
      const p00 = (sy0 * srcW + sx0) * 4;
      const p10 = (sy0 * srcW + sx1) * 4;
      const p01 = (sy1 * srcW + sx0) * 4;
      const p11 = (sy1 * srcW + sx1) * 4;

      const minR = Math.min(src[p00], src[p10], src[p01], src[p11]) - ringingTolerance;
      const maxR = Math.max(src[p00], src[p10], src[p01], src[p11]) + ringingTolerance;
      const minG = Math.min(src[p00 + 1], src[p10 + 1], src[p01 + 1], src[p11 + 1]) - ringingTolerance;
      const maxG = Math.max(src[p00 + 1], src[p10 + 1], src[p01 + 1], src[p11 + 1]) + ringingTolerance;
      const minB = Math.min(src[p00 + 2], src[p10 + 2], src[p01 + 2], src[p11 + 2]) - ringingTolerance;
      const maxB = Math.max(src[p00 + 2], src[p10 + 2], src[p01 + 2], src[p11 + 2]) + ringingTolerance;

      const oIdx = (y * dstW + x) * 4;
      out[oIdx] = Math.max(minR, Math.min(maxR, r));
      out[oIdx + 1] = Math.max(minG, Math.min(maxG, g));
      out[oIdx + 2] = Math.max(minB, Math.min(maxB, b));
      out[oIdx + 3] = a;
    }
  }

  return out;
}

/* ============================================================================
 * Stage 3: Luminance Edge-Tightening, Paper Whitening & Xerox HD Remastering
 * ========================================================================== */
function applySuperResPostDetail(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  tuning: UpscaleTuningParams
): Uint8ClampedArray {
  const n = w * h;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const off = i * 4;
    lum[i] = 0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2];
  }

  // 3x3 Gaussian blur on luminance to isolate crisp edge detail without color fringing
  const blurLum = new Float32Array(n);
  blurLum.set(lum);
  for (let y = 1; y < h - 1; y++) {
    const r0 = (y - 1) * w;
    const r1 = y * w;
    const r2 = (y + 1) * w;
    for (let x = 1; x < w - 1; x++) {
      blurLum[r1 + x] =
        (lum[r0 + x - 1] +
          2 * lum[r0 + x] +
          lum[r0 + x + 1] +
          2 * lum[r1 + x - 1] +
          4 * lum[r1 + x] +
          2 * lum[r1 + x + 1] +
          lum[r2 + x - 1] +
          2 * lum[r2 + x] +
          lum[r2 + x + 1]) *
        0.0625;
    }
  }

  // Optional Xerox-HD local background illumination normalization via integral image
  if (tuning.profile === 'xerox-hd') {
    const stride = w + 1;
    const integral = new Float64Array((w + 1) * (h + 1));
    for (let y = 1; y <= h; y++) {
      let rowSum = 0;
      for (let x = 1; x <= w; x++) {
        rowSum += lum[(y - 1) * w + (x - 1)];
        integral[y * stride + x] = integral[(y - 1) * stride + x] + rowSum;
      }
    }

    const rad = Math.max(14, Math.round(Math.min(w, h) * 0.03));
    const sharpGain = (tuning.sharpness / 100) * 1.9;
    const out = new Uint8ClampedArray(rgba.length);
    const threshBias = 0.86 + (tuning.contrastBoost - 50) * 0.0022;

    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - rad);
      const y1 = Math.min(h, y + rad + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - rad);
        const x1 = Math.min(w, x + rad + 1);
        const area = (x1 - x0) * (y1 - y0);
        const localMean =
          (integral[y1 * stride + x1] -
            integral[y0 * stride + x1] -
            integral[y1 * stride + x0] +
            integral[y0 * stride + x0]) /
          area;

        const i = y * w + x;
        const sharpened = lum[i] + sharpGain * (lum[i] - blurLum[i]);
        const normalized = localMean > 18 ? (sharpened / localMean) * 250 : sharpened;

        // Smooth anti-aliased high-DPI glyph ramp around threshold
        const t = localMean * threshBias;
        const band = 14;
        let v = 255;
        if (normalized <= t - band) v = 0;
        else if (normalized < t + band) {
          const u = (normalized - (t - band)) / (2 * band);
          v = Math.round(u * u * (3 - 2 * u) * 255);
        }

        const off = i * 4;
        out[off] = v;
        out[off + 1] = v;
        out[off + 2] = v;
        out[off + 3] = rgba[off + 3];
      }
    }
    return out;
  }

  // Standard Document-Crisp, Diagram-Art & Photo-Natural Luminance Super-Detail Pass
  const out = new Uint8ClampedArray(rgba.length);
  const sharpAmount = (tuning.sharpness / 100) * (tuning.profile === 'photo-natural' ? 1.35 : 2.1);
  const contrastStrength = tuning.contrastBoost / 100;
  const coring = tuning.profile === 'photo-natural' ? 2.5 : 1.0;

  // Precompute S-curve / paper-whitening LUT for luminance 0..255
  const contrastLut = new Float32Array(256);
  const whiteClip = 255 - contrastStrength * (tuning.profile === 'document-crisp' ? 32 : 14);
  const blackClip = contrastStrength * (tuning.profile === 'document-crisp' ? 28 : 10);
  const span = Math.max(40, whiteClip - blackClip);

  for (let v = 0; v < 256; v++) {
    const t = Math.max(0, Math.min(1, (v - blackClip) / span));
    // Gentle smoothstep mix for crisp edge slope tightening
    const sCurve = t * t * (3 - 2 * t);
    const mixed = t * (1 - contrastStrength * 0.55) + sCurve * (contrastStrength * 0.55);
    contrastLut[v] = mixed * 255;
  }

  for (let i = 0; i < n; i++) {
    const origL = lum[i];
    const diff = origL - blurLum[i];
    const activeDiff = Math.abs(diff) > coring ? diff : 0;
    const sharpL = Math.max(0, Math.min(255, origL + sharpAmount * activeDiff));
    const finalL = contrastLut[Math.round(sharpL)];

    const off = i * 4;
    if (origL > 1.5) {
      const ratio = finalL / origL;
      out[off] = Math.max(0, Math.min(255, Math.round(rgba[off] * ratio)));
      out[off + 1] = Math.max(0, Math.min(255, Math.round(rgba[off + 1] * ratio)));
      out[off + 2] = Math.max(0, Math.min(255, Math.round(rgba[off + 2] * ratio)));
    } else {
      out[off] = Math.round(finalL);
      out[off + 1] = Math.round(finalL);
      out[off + 2] = Math.round(finalL);
    }
    out[off + 3] = rgba[off + 3];
  }

  return out;
}

/**
 * Runs the full 3-stage local Super-Resolution pipeline on an `HTMLCanvasElement`,
 * capping output longest edge safely at `maxOutputEdgePx` (`4200px`) for mobile & desktop stability.
 */
export function upscaleCanvasSuperRes(
  sourceCanvas: HTMLCanvasElement,
  tuning: UpscaleTuningParams,
  maxOutputEdgePx = 4200
): HTMLCanvasElement {
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);

  const requestedScale = tuning.scaleFactor;
  const maxAllowedScale = maxOutputEdgePx / Math.max(srcW, srcH);
  const effectiveScale = Math.max(1, Math.min(requestedScale, maxAllowedScale));

  const dstW = Math.max(1, Math.round(srcW * effectiveScale));
  const dstH = Math.max(1, Math.round(srcH * effectiveScale));

  const sCtx = sourceCanvas.getContext('2d')!;
  const srcData = sCtx.getImageData(0, 0, srcW, srcH).data;

  // 1. Pre-upscale bilateral JPEG block/mosquito denoiser
  const denoised = bilateralDenoiseRgba(srcData, srcW, srcH, tuning.denoiseStrength);

  // 2. Separable Clamped Anti-Ringing Lanczos-3 Resampler
  const ringingTol = tuning.profile === 'diagram-art' ? 2 : 8;
  const upsampled = lanczos3UpscaleRgba(denoised, srcW, srcH, dstW, dstH, ringingTol);

  // 3. Luminance Edge-Tightening & Paper/Contrast Remastering
  const remastered = applySuperResPostDetail(upsampled, dstW, dstH, tuning);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = dstW;
  outCanvas.height = dstH;
  const oCtx = outCanvas.getContext('2d')!;
  const outImg = new ImageData(new Uint8ClampedArray(remastered), dstW, dstH);
  oCtx.putImageData(outImg, 0, 0);

  return outCanvas;
}

function canvasToEncodedBytes(
  canvas: HTMLCanvasElement,
  asPng: boolean,
  jpgQuality = 0.93
): Uint8Array {
  const dUrl = asPng
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', jpgQuality);
  const b64 = dUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* ============================================================================
 * PDF Document Super-Resolution Upscaler (Preserves Text or Runs Fresh OCR!)
 * ========================================================================== */
export async function upscalePdfDocumentPages(
  sourceBytes: Uint8Array,
  pdfProxy: PDFDocumentProxy,
  opts: PdfUpscaleOptions,
  activePageIndex: number,
  selectedPages: number[],
  onProgress?: (msg: string) => void
): Promise<{ bytes: Uint8Array; upscaledCount: number; effectiveDpiEstimate: number }> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  outDoc.setProducer('pullMyDesk — Super-Resolution Upscaler');
  const font = await outDoc.embedFont(StandardFonts.Helvetica);

  const total = srcDoc.getPageCount();
  const targetSet = new Set<number>();
  if (opts.scope === 'current') {
    targetSet.add(Math.max(0, Math.min(total - 1, activePageIndex)));
  } else if (opts.scope === 'selected' && selectedPages.length > 0) {
    selectedPages.forEach((p) => {
      if (p >= 0 && p < total) targetSet.add(p);
    });
  } else {
    for (let i = 0; i < total; i++) targetSet.add(i);
  }

  let upscaledCount = 0;
  let lastEffectiveDpi = 300;
  const upscaledPageIndices: number[] = [];

  for (let p = 0; p < total; p++) {
    if (!targetSet.has(p)) {
      const [copied] = await outDoc.copyPages(srcDoc, [p]);
      outDoc.addPage(copied);
      continue;
    }

    upscaledCount++;
    upscaledPageIndices.push(p);
    onProgress?.(
      `Super-resolving Page ${p + 1} (${opts.tuning.scaleFactor}× ${opts.tuning.profile})…`
    );

    const page = await pdfProxy.getPage(p + 1);
    const vp1 = page.getViewport({ scale: 1 });

    // Base capture at ~108 DPI (1.5x 72pt) so 2x -> 216 DPI, 3x -> 324 DPI, 4x -> 432 DPI!
    const baseScale = 1.45;
    const vpBase = page.getViewport({ scale: baseScale });
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = Math.max(1, Math.round(vpBase.width));
    srcCanvas.height = Math.max(1, Math.round(vpBase.height));
    const sCtx = srcCanvas.getContext('2d')!;
    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
    await page.render({ canvasContext: sCtx, viewport: vpBase }).promise;

    const superCanvas = upscaleCanvasSuperRes(srcCanvas, opts.tuning, 4200);
    lastEffectiveDpi = Math.round((superCanvas.width / Math.max(1, vp1.width)) * 72);

    const usePng =
      opts.tuning.profile === 'xerox-hd' || opts.tuning.profile === 'diagram-art';
    const imgBytes = canvasToEncodedBytes(superCanvas, usePng, 0.93);
    const embedded = usePng
      ? await outDoc.embedPng(imgBytes)
      : await outDoc.embedJpg(imgBytes);

    const newPage = outDoc.addPage([vp1.width, vp1.height]);
    newPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: vp1.width,
      height: vp1.height,
    });

    // Re-embed existing selectable text spans if requested (and not running fresh OCR)
    if (opts.preserveSelectableText && !opts.runOcrAfterUpscale) {
      const spans = await extractPageSelectableSpans(pdfProxy, p);
      if (spans.length > 0) {
        newPage.pushOperators(
          PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)])
        );
        for (const sp of spans) {
          const safe = sp.text.replace(/[^\x20-\x7e\xa0-\xff]/g, '');
          if (!safe.trim()) continue;
          const x = (sp.leftPercent / 100) * vp1.width;
          const y = vp1.height - (sp.topPercent / 100) * vp1.height - sp.fontSizePx * 0.85;
          newPage.drawText(safe, {
            x,
            y: Math.max(0, y),
            size: Math.max(4, sp.fontSizePx * 0.85),
            font,
            opacity: 0.001,
          });
        }
        newPage.pushOperators(
          PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(0)])
        );
      }
    }
  }

  let savedBytes = await outDoc.save({ useObjectStreams: true });

  // Optional: Run local WASM OCR on the newly super-resolved pages for dramatically higher accuracy!
  if (opts.runOcrAfterUpscale && upscaledPageIndices.length > 0) {
    const freshProxy = await openPdfForRendering(savedBytes);
    try {
      const ocrResults = [];
      for (let i = 0; i < upscaledPageIndices.length; i++) {
        const pIdx = upscaledPageIndices[i];
        onProgress?.(
          `Running high-accuracy OCR on upscaled Page ${pIdx + 1} (${i + 1}/${upscaledPageIndices.length})…`
        );
        ocrResults.push(
          await recognizePdfPageLocally(freshProxy, pIdx, {
            language: opts.ocrLanguage || 'eng',
            enhanceScanContrast: false,
          })
        );
      }
      savedBytes = await embedOcrResultsIntoPdf(
        savedBytes,
        ocrResults,
        'searchable-invisible'
      );
    } finally {
      await freshProxy.destroy().catch(() => {});
    }
  }

  return {
    bytes: savedBytes,
    upscaledCount,
    effectiveDpiEstimate: lastEffectiveDpi,
  };
}

/**
 * Generates a realistic blurry, low-resolution (85 DPI) JPEG-degraded document & chart snippet
 * so users can test 2x/3x/4x Super-Resolution with the interactive Split-Curtain Wipe in 1 click!
 */
export function createSampleBlurryLowResCanvas(): HTMLCanvasElement {
  // First draw crisp artwork at medium size, then intentionally downsample & JPEG-degrade it!
  const hi = document.createElement('canvas');
  hi.width = 960;
  hi.height = 640;
  const hCtx = hi.getContext('2d')!;

  hCtx.fillStyle = '#f1f3f6'; // Slightly muddy scan paper
  hCtx.fillRect(0, 0, 960, 640);

  hCtx.fillStyle = '#1e293b';
  hCtx.font = 'bold 34px Georgia, serif';
  hCtx.fillText('ARCHIVAL CLINICAL & FINANCIAL RECORD #409', 48, 76);

  hCtx.strokeStyle = '#334155';
  hCtx.lineWidth = 2.5;
  hCtx.beginPath();
  hCtx.moveTo(48, 98);
  hCtx.lineTo(912, 98);
  hCtx.stroke();

  hCtx.font = '24px Arial, sans-serif';
  const lines = [
    'Low-DPI legacy scans (72–96 DPI) suffer from fuzzy glyph edges,',
    '8x8 JPEG mosquito blocks, and washed-out gray paper contrast.',
    'Drag the split-curtain slider across these letters and chart bars',
    'to compare raw low-res pixels vs Lanczos-3 Edge-Tightened SR!',
  ];
  lines.forEach((ln, idx) => {
    hCtx.fillText(ln, 48, 152 + idx * 44);
  });

  // Mini fine-print & vector chart box
  hCtx.strokeStyle = '#2563eb';
  hCtx.lineWidth = 3;
  hCtx.strokeRect(48, 352, 420, 220);
  hCtx.fillStyle = '#1d4ed8';
  hCtx.font = 'bold 21px Arial, sans-serif';
  hCtx.fillText('Q1–Q4 Revenue Trajectory ($M)', 70, 390);
  const bars = [65, 105, 92, 148];
  bars.forEach((bh, i) => {
    hCtx.fillStyle = i === 3 ? '#059669' : '#3b82f6';
    hCtx.fillRect(88 + i * 88, 542 - bh, 52, bh);
  });

  hCtx.fillStyle = '#334155';
  hCtx.font = '18px Courier New, monospace';
  hCtx.fillText('Fine Footnote (6pt equivalent):', 504, 392);
  hCtx.fillText('SERIAL: SR-2026-X99-88412', 504, 428);
  hCtx.fillText('TOLERANCE: +/- 0.0025 mm', 504, 462);
  hCtx.fillText('STATUS: VERIFIED ORIGINAL', 504, 496);

  // Downsample to tiny 380x253 blurry canvas (simulating a blurry 75-DPI email/WhatsApp scan!)
  const low = document.createElement('canvas');
  low.width = 380;
  low.height = 253;
  const lCtx = low.getContext('2d')!;
  lCtx.drawImage(hi, 0, 0, low.width, low.height);

  return low;
}

export async function createHighDpiPdfFromImageCanvas(
  canvas: HTMLCanvasElement,
  runOcr: boolean,
  ocrLang: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setProducer('pullMyDesk — Super-Resolution Image to PDF');
  const pngBytes = canvasToEncodedBytes(canvas, true);
  const embedded = await doc.embedPng(pngBytes);

  const isLandscape = canvas.width > canvas.height;
  const pageW = isLandscape ? 841.89 : 595.28;
  const pageH = isLandscape ? 595.28 : 841.89;
  const margin = 24;
  const availW = pageW - margin * 2;
  const availH = pageH - margin * 2;
  const scale = Math.min(availW / canvas.width, availH / canvas.height);
  const drawW = canvas.width * scale;
  const drawH = canvas.height * scale;

  const page = doc.addPage([pageW, pageH]);
  page.drawImage(embedded, {
    x: (pageW - drawW) / 2,
    y: (pageH - drawH) / 2,
    width: drawW,
    height: drawH,
  });

  let saved = await doc.save({ useObjectStreams: true });
  if (runOcr) {
    const proxy = await openPdfForRendering(saved);
    try {
      const res = await recognizePdfPageLocally(proxy, 0, {
        language: ocrLang || 'eng',
        enhanceScanContrast: false,
      });
      saved = await embedOcrResultsIntoPdf(saved, [res], 'searchable-invisible');
    } finally {
      await proxy.destroy().catch(() => {});
    }
  }
  return saved;
}
