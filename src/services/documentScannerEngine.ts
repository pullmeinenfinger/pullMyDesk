import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { BookSpreadSplitOptions, IdCardA4Options } from '../types/pdf';
import { embedOcrResultsIntoPdf, recognizePdfPageLocally } from './ocrEngine';
import { openPdfForRendering } from './pdfEngine';

export type ScanFilterPreset = 'xerox-bw' | 'xerox-gray' | 'color-magic' | 'original';

export interface Point2D {
  x: number; // Normalized 0..1 of source image width
  y: number; // Normalized 0..1 of source image height
}

/** Ordered clockwise: [topLeft, topRight, bottomRight, bottomLeft] */
export type QuadCorners = [Point2D, Point2D, Point2D, Point2D];

export interface ScanEnhancementParams {
  preset: ScanFilterPreset;
  contrast: number; // 0..100 (default 68) — controls Sauvola k / threshold aggressiveness
  shadowClean: number; // 0..100 (default 82) — local illumination normalization strength
  sharpness: number; // 0..100 (default 65) — unsharp mask glyph edge crispness
  despeckle: boolean; // removes isolated 1px salt-and-pepper paper dust in B&W mode
}

export interface ScannedPageEntry {
  id: string;
  sourceDataUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  corners: QuadCorners;
  rotationDeg: 0 | 90 | 180 | 270;
  params: ScanEnhancementParams;
  processedDataUrl: string;
  outputWidth: number;
  outputHeight: number;
}

export const DEFAULT_SCAN_PARAMS: ScanEnhancementParams = {
  preset: 'xerox-bw',
  contrast: 68,
  shadowClean: 85,
  sharpness: 68,
  despeckle: true,
};

/**
 * Loads a File or DataURL into an HTMLCanvasElement at full resolution (capped at
 * 3200px longest edge so 12MP–48MP smartphone photos stay razor-sharp >=300 DPI
 * without exhausting mobile WebView RAM).
 */
export function loadSourcePhotoCanvas(
  source: File | string,
  maxEdgePx = 3200
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const loadImg = (url: string, revokeAfter: boolean) => {
      const img = new Image();
      img.onload = () => {
        if (revokeAfter) URL.revokeObjectURL(url);
        const origW = Math.max(1, img.naturalWidth || img.width);
        const origH = Math.max(1, img.naturalHeight || img.height);
        const scale = Math.min(1, maxEdgePx / Math.max(origW, origH));
        const w = Math.max(1, Math.round(origW * scale));
        const h = Math.max(1, Math.round(origH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas);
      };
      img.onerror = () => {
        if (revokeAfter) URL.revokeObjectURL(url);
        reject(new Error('Could not decode captured photo'));
      };
      img.src = url;
    };

    if (typeof source === 'string') {
      loadImg(source, false);
    } else {
      const objUrl = URL.createObjectURL(source);
      loadImg(objUrl, true);
    }
  });
}

/**
 * Automatically detects the 4 corners `[TL, TR, BR, BL]` of a bright paper sheet
 * resting against a darker desk/table background. Falls back gracefully to a clean
 * frame if no distinct outer background border exists.
 */
export function detectDocumentCorners(sourceCanvas: HTMLCanvasElement): QuadCorners {
  const maxDim = 320;
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(32, Math.round(sourceCanvas.width * scale));
  const h = Math.max(32, Math.round(sourceCanvas.height * scale));

  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const ctx = small.getContext('2d');
  if (!ctx) {
    return [
      { x: 0.04, y: 0.04 },
      { x: 0.96, y: 0.04 },
      { x: 0.96, y: 0.96 },
      { x: 0.04, y: 0.96 },
    ];
  }
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  // Compare center luminance vs outer border luminance to detect paper-on-desk contrast
  let borderSum = 0;
  let borderCount = 0;
  let centerSum = 0;
  let centerCount = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const l = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      lum[y * w + x] = l;

      if (x < w * 0.06 || x > w * 0.94 || y < h * 0.06 || y > h * 0.94) {
        borderSum += l;
        borderCount++;
      } else if (x > w * 0.3 && x < w * 0.7 && y > h * 0.3 && y < h * 0.7) {
        centerSum += l;
        centerCount++;
      }
    }
  }

  const borderMean = borderSum / Math.max(1, borderCount);
  const centerMean = centerSum / Math.max(1, centerCount);

  // If the paper already fills the whole camera frame (center & border look similar), use full frame
  if (centerMean - borderMean < 24) {
    return [
      { x: 0.02, y: 0.02 },
      { x: 0.98, y: 0.02 },
      { x: 0.98, y: 0.98 },
      { x: 0.02, y: 0.98 },
    ];
  }

  const thresh = borderMean + (centerMean - borderMean) * 0.45;
  // Find extremal foreground pixels projecting onto the 4 diagonal axes:
  // TL minimizes (x + y), BR maximizes (x + y), TR maximizes (x - y), BL minimizes (x - y)
  let minSum = Infinity;
  let maxSum = -Infinity;
  let maxDiff = -Infinity;
  let minDiff = Infinity;

  let tl = { x: 0.06, y: 0.06 };
  let tr = { x: 0.94, y: 0.06 };
  let br = { x: 0.94, y: 0.94 };
  let bl = { x: 0.06, y: 0.94 };

  const margin = 2;
  for (let y = margin; y < h - margin; y++) {
    for (let x = margin; x < w - margin; x++) {
      // Require 3x3 neighborhood mostly above threshold to ignore specular desk glints
      if (
        lum[y * w + x] > thresh &&
        lum[(y - 1) * w + x] > thresh &&
        lum[(y + 1) * w + x] > thresh &&
        lum[y * w + (x - 1)] > thresh &&
        lum[y * w + (x + 1)] > thresh
      ) {
        const nx = x / w;
        const ny = y / h;
        const sum = nx + ny;
        const diff = nx - ny;

        if (sum < minSum) {
          minSum = sum;
          tl = { x: nx, y: ny };
        }
        if (sum > maxSum) {
          maxSum = sum;
          br = { x: nx, y: ny };
        }
        if (diff > maxDiff) {
          maxDiff = diff;
          tr = { x: nx, y: ny };
        }
        if (diff < minDiff) {
          minDiff = diff;
          bl = { x: nx, y: ny };
        }
      }
    }
  }

  const areaEstimate = Math.abs(
    tl.x * tr.y -
      tr.x * tl.y +
      tr.x * br.y -
      br.x * tr.y +
      br.x * bl.y -
      bl.x * br.y +
      bl.x * tl.y -
      tl.x * bl.y
  ) * 0.5;

  if (areaEstimate < 0.15) {
    return [
      { x: 0.04, y: 0.04 },
      { x: 0.96, y: 0.04 },
      { x: 0.96, y: 0.96 },
      { x: 0.04, y: 0.96 },
    ];
  }

  return [tl, tr, br, bl];
}

/**
 * Solves an 8x8 linear system `A * h = b` via Gaussian elimination with partial pivoting
 * to obtain the exact 3x3 Projective Homography matrix mapping destination `(u, v)` -> source `(x, y)`.
 */
function solveHomography8x8(
  dstPts: [number, number][],
  srcPts: [number, number][]
): Float64Array | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const [u, v] = dstPts[i];
    const [x, y] = srcPts[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(A[row][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = row;
      }
    }
    if (maxAbs < 1e-11) return null;

    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }

    const pivotVal = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= pivotVal;
    b[col] /= pivotVal;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let j = col; j < n; j++) {
        A[row][j] -= factor * A[col][j];
      }
      b[row] -= factor * b[col];
    }
  }

  return new Float64Array([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1.0]);
}

/**
 * Warps a tilted 4-corner quadrilateral from `sourceCanvas` into a flat, crisp
 * rectangular canvas using sub-pixel Bilinear Interpolation, then applies rotation.
 */
export function rectifyPerspectiveQuad(
  sourceCanvas: HTMLCanvasElement,
  corners: QuadCorners,
  rotationDeg: 0 | 90 | 180 | 270 = 0
): HTMLCanvasElement {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const srcCtx = sourceCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const srcPts: [number, number][] = corners.map((c) => [c.x * srcW, c.y * srcH]);
  const topLen = Math.hypot(srcPts[1][0] - srcPts[0][0], srcPts[1][1] - srcPts[0][1]);
  const botLen = Math.hypot(srcPts[2][0] - srcPts[3][0], srcPts[2][1] - srcPts[3][1]);
  const leftLen = Math.hypot(srcPts[3][0] - srcPts[0][0], srcPts[3][1] - srcPts[0][1]);
  const rightLen = Math.hypot(srcPts[2][0] - srcPts[1][0], srcPts[2][1] - srcPts[1][1]);

  const outW = Math.max(64, Math.round(Math.max(topLen, botLen)));
  const outH = Math.max(64, Math.round(Math.max(leftLen, rightLen)));

  const dstPts: [number, number][] = [
    [0, 0],
    [outW - 1, 0],
    [outW - 1, outH - 1],
    [0, outH - 1],
  ];

  const H = solveHomography8x8(dstPts, srcPts);
  const rectified = document.createElement('canvas');
  rectified.width = outW;
  rectified.height = outH;
  const rCtx = rectified.getContext('2d')!;

  if (!H) {
    rCtx.drawImage(sourceCanvas, 0, 0, outW, outH);
    return rectified;
  }

  const outImg = rCtx.createImageData(outW, outH);
  const dst = outImg.data;
  const [h0, h1, h2, h3, h4, h5, h6, h7] = H;

  for (let v = 0; v < outH; v++) {
    const vh1 = h1 * v + h2;
    const vh4 = h4 * v + h5;
    const vh7 = h7 * v + 1.0;
    const rowOff = v * outW * 4;

    for (let u = 0; u < outW; u++) {
      const denom = h6 * u + vh7;
      const sx = (h0 * u + vh1) / denom;
      const sy = (h3 * u + vh4) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const dstIdx = rowOff + u * 4;

      if (x0 < 0 || y0 < 0 || x0 >= srcW - 1 || y0 >= srcH - 1) {
        const cx = Math.max(0, Math.min(srcW - 1, Math.round(sx)));
        const cy = Math.max(0, Math.min(srcH - 1, Math.round(sy)));
        const sIdx = (cy * srcW + cx) * 4;
        dst[dstIdx] = srcData[sIdx];
        dst[dstIdx + 1] = srcData[sIdx + 1];
        dst[dstIdx + 2] = srcData[sIdx + 2];
        dst[dstIdx + 3] = 255;
        continue;
      }

      const fx = sx - x0;
      const fy = sy - y0;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + srcW * 4;
      const i11 = i01 + 4;

      dst[dstIdx] =
        srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dst[dstIdx + 1] =
        srcData[i00 + 1] * w00 +
        srcData[i10 + 1] * w10 +
        srcData[i01 + 1] * w01 +
        srcData[i11 + 1] * w11;
      dst[dstIdx + 2] =
        srcData[i00 + 2] * w00 +
        srcData[i10 + 2] * w10 +
        srcData[i01 + 2] * w01 +
        srcData[i11 + 2] * w11;
      dst[dstIdx + 3] = 255;
    }
  }

  rCtx.putImageData(outImg, 0, 0);

  if (rotationDeg === 0) return rectified;

  const rotCanvas = document.createElement('canvas');
  if (rotationDeg === 90 || rotationDeg === 270) {
    rotCanvas.width = outH;
    rotCanvas.height = outW;
  } else {
    rotCanvas.width = outW;
    rotCanvas.height = outH;
  }
  const rotCtx = rotCanvas.getContext('2d')!;
  rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
  rotCtx.rotate((rotationDeg * Math.PI) / 180);
  rotCtx.drawImage(rectified, -outW / 2, -outH / 2);
  return rotCanvas;
}

/**
 * Applies the Xerox High-Contrast Document Imaging Pipeline:
 * 1. O(1) Integral-Image Local Illumination Division (erases phone cast shadows & uneven lighting)
 * 2. 3x3 Unsharp Mask Sub-Pixel Edge Sharpening (snaps soft mobile camera text into crisp strokes)
 * 3. Anti-Aliased Sauvola Local Adaptive Thresholding (`xerox-bw`), Archival Grayscale (`xerox-gray`),
 *    or White-Paper Color Boost (`color-magic`)
 * 4. Optional 3x3 Isolated-Speckle Despeckling for ultra-clean `#FFFFFF` paper
 */
export function applyDocumentScanFilter(
  rectifiedCanvas: HTMLCanvasElement,
  params: ScanEnhancementParams
): HTMLCanvasElement {
  if (params.preset === 'original') {
    return rectifiedCanvas;
  }

  const w = rectifiedCanvas.width;
  const h = rectifiedCanvas.height;
  const srcCtx = rectifiedCanvas.getContext('2d')!;
  const srcImg = srcCtx.getImageData(0, 0, w, h);
  const src = srcImg.data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const numPx = w * h;
  const rawLum = new Float32Array(numPx);
  for (let i = 0, p = 0; p < numPx; i += 4, p++) {
    rawLum[p] = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
  }

  // Step 1: Build Integral Image `intSum` over `rawLum` to estimate local paper illumination
  const stride = w + 1;
  const intSum = new Float64Array(stride * (h + 1));
  for (let y = 1; y <= h; y++) {
    let rowAcc = 0;
    const srcRow = (y - 1) * w;
    const curRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 1; x <= w; x++) {
      rowAcc += rawLum[srcRow + x - 1];
      intSum[curRow + x] = intSum[prevRow + x] + rowAcc;
    }
  }

  const shadowStrength = params.shadowClean / 100;
  const illumRad = Math.max(18, Math.round(Math.min(w, h) / 22));
  const normLum = new Float32Array(numPx);

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - illumRad);
    const y1 = Math.min(h, y + illumRad + 1);
    const r0 = y0 * stride;
    const r1 = y1 * stride;

    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - illumRad);
      const x1 = Math.min(w, x + illumRad + 1);
      const area = (x1 - x0) * (y1 - y0);
      const localMean = (intSum[r1 + x1] - intSum[r0 + x1] - intSum[r1 + x0] + intSum[r0 + x0]) / area;

      const orig = rawLum[y * w + x];
      // Estimate local paper white slightly above local mean so dark text regions don't pull paper grey
      const bgEst = Math.max(38, localMean * 1.045);
      const flattened = Math.min(255, (orig / bgEst) * 252);
      normLum[y * w + x] = orig * (1 - shadowStrength) + flattened * shadowStrength;
    }
  }

  // Step 2: 3x3 Unsharp Mask Edge Sharpening for razor-sharp glyph strokes
  const sharpAmount = (params.sharpness / 100) * 1.55;
  const sharpLum = new Float32Array(numPx);
  if (sharpAmount > 0.05) {
    for (let y = 0; y < h; y++) {
      const ym = Math.max(0, y - 1) * w;
      const yc = y * w;
      const yp = Math.min(h - 1, y + 1) * w;
      for (let x = 0; x < w; x++) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(w - 1, x + 1);
        const center = normLum[yc + x];
        const blur =
          (normLum[ym + xm] +
            normLum[ym + x] +
            normLum[ym + xp] +
            normLum[yc + xm] +
            center +
            normLum[yc + xp] +
            normLum[yp + xm] +
            normLum[yp + x] +
            normLum[yp + xp]) /
          9;
        sharpLum[yc + x] = Math.max(0, Math.min(255, center + sharpAmount * (center - blur)));
      }
    }
  } else {
    sharpLum.set(normLum);
  }

  // Mode 3: Color Magic Scan (pure white paper + rich colored stamps/ink/signatures)
  if (params.preset === 'color-magic') {
    const contrastBoost = 1 + (params.contrast / 100) * 0.75;
    for (let p = 0, i = 0; p < numPx; p++, i += 4) {
      const sl = sharpLum[p];
      if (sl > 236) {
        dst[i] = 255;
        dst[i + 1] = 255;
        dst[i + 2] = 255;
        dst[i + 3] = 255;
      } else {
        const orig = Math.max(8, rawLum[p]);
        const gain = sl / orig;
        const mapChan = (c: number) => {
          const v = (c * gain - 165) * contrastBoost + 165;
          return Math.max(0, Math.min(255, Math.round(v)));
        };
        dst[i] = mapChan(src[i]);
        dst[i + 1] = mapChan(src[i + 1]);
        dst[i + 2] = mapChan(src[i + 2]);
        dst[i + 3] = 255;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    return outCanvas;
  }

  // Mode 2: Xerox Archival Grayscale (shadow-free white paper + smooth monochrome ink/stamps)
  if (params.preset === 'xerox-gray') {
    const whiteClip = 238 - (params.contrast / 100) * 26;
    const blackClip = 30 + (params.contrast / 100) * 48;
    const span = Math.max(20, whiteClip - blackClip);

    for (let p = 0, i = 0; p < numPx; p++, i += 4) {
      const v = sharpLum[p];
      let outV = 255;
      if (v <= blackClip) outV = 0;
      else if (v < whiteClip) outV = Math.round(((v - blackClip) / span) * 255);
      dst[i] = outV;
      dst[i + 1] = outV;
      dst[i + 2] = outV;
      dst[i + 3] = 255;
    }
    outCtx.putImageData(outImg, 0, 0);
    return outCanvas;
  }

  // Mode 1: Xerox Crisp High-Contrast Black & White (Sauvola Adaptive + Smooth Anti-Aliased Stroke Edge!)
  // Build Integral Sum & SumSq over `sharpLum` for fine local Sauvola window
  const sSum = new Float64Array(stride * (h + 1));
  const sSq = new Float64Array(stride * (h + 1));
  for (let y = 1; y <= h; y++) {
    let rAcc = 0;
    let rSqAcc = 0;
    const srcRow = (y - 1) * w;
    const curRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 1; x <= w; x++) {
      const val = sharpLum[srcRow + x - 1];
      rAcc += val;
      rSqAcc += val * val;
      sSum[curRow + x] = sSum[prevRow + x] + rAcc;
      sSq[curRow + x] = sSq[prevRow + x] + rSqAcc;
    }
  }

  const winRad = Math.max(9, Math.round(Math.min(w, h) / 60));
  // Higher user contrast -> smaller Sauvola k (captures lighter strokes cleanly while keeping white background pure)
  const sauvolaK = Math.max(0.06, 0.34 - (params.contrast / 100) * 0.24);
  const globalFloor = 205 + (params.contrast / 100) * 32;
  const monoOut = new Uint8Array(numPx);

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - winRad);
    const y1 = Math.min(h, y + winRad + 1);
    const r0 = y0 * stride;
    const r1 = y1 * stride;

    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - winRad);
      const x1 = Math.min(w, x + winRad + 1);
      const area = (x1 - x0) * (y1 - y0);

      const sum = sSum[r1 + x1] - sSum[r0 + x1] - sSum[r1 + x0] + sSum[r0 + x0];
      const sq = sSq[r1 + x1] - sSq[r0 + x1] - sSq[r1 + x0] + sSq[r0 + x0];
      const mean = sum / area;
      const variance = Math.max(0, sq / area - mean * mean);
      const std = Math.sqrt(variance);

      // Sauvola local threshold
      const localT = mean * (1 - sauvolaK * (1 - std / 128));
      const thresh = Math.min(globalFloor, localT);
      const px = sharpLum[y * w + x];

      // Steep anti-aliased transition band (±5.5 luminance units) for laser-smooth diagonal letter edges!
      const diff = px - thresh;
      if (diff >= 5.5) {
        monoOut[y * w + x] = 255;
      } else if (diff <= -5.5) {
        monoOut[y * w + x] = 0;
      } else {
        const t = (diff + 5.5) / 11.0;
        const smooth = t * t * (3 - 2 * t);
        monoOut[y * w + x] = Math.round(smooth * 255);
      }
    }
  }

  // Step 4: Despeckle isolated 1-pixel salt-and-pepper paper noise
  if (params.despeckle) {
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        if (monoOut[idx] < 180) {
          let whiteNeighbors = 0;
          if (monoOut[idx - w - 1] > 230) whiteNeighbors++;
          if (monoOut[idx - w] > 230) whiteNeighbors++;
          if (monoOut[idx - w + 1] > 230) whiteNeighbors++;
          if (monoOut[idx - 1] > 230) whiteNeighbors++;
          if (monoOut[idx + 1] > 230) whiteNeighbors++;
          if (monoOut[idx + w - 1] > 230) whiteNeighbors++;
          if (monoOut[idx + w] > 230) whiteNeighbors++;
          if (monoOut[idx + w + 1] > 230) whiteNeighbors++;
          if (whiteNeighbors >= 7) {
            monoOut[idx] = 255;
          }
        }
      }
    }
  }

  for (let p = 0, i = 0; p < numPx; p++, i += 4) {
    const v = monoOut[p];
    dst[i] = v;
    dst[i + 1] = v;
    dst[i + 2] = v;
    dst[i + 3] = 255;
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates a realistic skewed, unevenly lit smartphone desk photo of a paper document
 * (dark wooden desk background, perspective trapezoid tilt, strong phone shadow across
 * the lower half) so users can test Auto-Edge Detection + Perspective Dewarp + Xerox B&W immediately!
 */
export function createSampleSkewedPhonePhoto(): string {
  const w = 1280;
  const h = 1660;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark walnut desk background
  const deskGrad = ctx.createLinearGradient(0, 0, w, h);
  deskGrad.addColorStop(0, '#2c221e');
  deskGrad.addColorStop(1, '#1b1512');
  ctx.fillStyle = deskGrad;
  ctx.fillRect(0, 0, w, h);

  // Render a crisp high-res flat paper document onto an offscreen canvas first
  const docW = 1000;
  const docH = 1414;
  const paper = document.createElement('canvas');
  paper.width = docW;
  paper.height = docH;
  const pCtx = paper.getContext('2d')!;

  pCtx.fillStyle = '#ece8de';
  pCtx.fillRect(0, 0, docW, docH);

  pCtx.fillStyle = '#111827';
  pCtx.font = 'bold 42px Georgia, serif';
  pCtx.fillText('FIELD DELIVERY & INSPECTION RECEIPT', 76, 130);

  pCtx.fillStyle = '#334155';
  pCtx.font = '24px Arial, sans-serif';
  pCtx.fillText('Captured via Mobile Camera — Skewed & Shadowed Test Photo', 76, 178);

  pCtx.strokeStyle = '#475569';
  pCtx.lineWidth = 3;
  pCtx.beginPath();
  pCtx.moveTo(76, 208);
  pCtx.lineTo(docW - 76, 208);
  pCtx.stroke();

  const lines = [
    'Document ID:   SCN-2026-MOBILE-908',
    'Location:      Warehouse Terminal B — Dispatch Desk',
    'Inspector:     M. Kaya (Mobile Field Unit)',
    '',
    'Inspection Summary:',
    '  [x] Exterior packaging intact and moisture-sealed',
    '  [x] Serial numbers verified against manifest #4419',
    '  [x] Cold-chain sensor log within +2C to +6C tolerance',
    '',
    'Notice how the lower half of this smartphone photo has a dark',
    'cast shadow and tilted perspective — Crisp B&W Scan removes',
    '100% of the shadow and straightens the page into laser-black ink!',
    '',
    'Authorized Sign-Off:   _______________________________',
  ];

  let y = 275;
  for (const ln of lines) {
    if (!ln) {
      y += 22;
      continue;
    }
    pCtx.fillStyle = ln.startsWith('Inspection') || ln.startsWith('Authorized') ? '#0f172a' : '#1e293b';
    pCtx.font = `${ln.endsWith(':') ? 'bold ' : ''}27px Arial, sans-serif`;
    pCtx.fillText(ln, 76, y);
    y += 46;
  }

  // Project the flat paper onto a skewed perspective quad on the desk!
  const targetQuad: [number, number][] = [
    [155, 135], // TL
    [1105, 95], // TR
    [1175, 1535], // BR
    [95, 1485], // BL
  ];
  const srcCorners: [number, number][] = [
    [0, 0],
    [docW - 1, 0],
    [docW - 1, docH - 1],
    [0, docH - 1],
  ];
  const H = solveHomography8x8(targetQuad, srcCorners);
  if (H) {
    const deskImg = ctx.getImageData(0, 0, w, h);
    const d = deskImg.data;
    const pData = pCtx.getImageData(0, 0, docW, docH).data;
    const [h0, h1, h2, h3, h4, h5, h6, h7] = H;

    for (let py = 80; py < 1560; py++) {
      for (let px = 80; px < 1200; px++) {
        const den = h6 * px + h7 * py + 1;
        const sx = (h0 * px + h1 * py + h2) / den;
        const sy = (h3 * px + h4 * py + h5) / den;
        if (sx >= 0 && sy >= 0 && sx < docW - 1 && sy < docH - 1) {
          const ix = Math.floor(sx);
          const iy = Math.floor(sy);
          const pIdx = (iy * docW + ix) * 4;
          const dIdx = (py * w + px) * 4;

          // Simulate realistic smartphone overhead shadow across the bottom-right half!
          const shadowWave =
            0.56 + 0.44 * Math.max(0, Math.min(1, (1080 - py * 0.72 - px * 0.18) / 480));

          d[dIdx] = Math.round(pData[pIdx] * shadowWave);
          d[dIdx + 1] = Math.round(pData[pIdx + 1] * shadowWave);
          d[dIdx + 2] = Math.round(pData[pIdx + 2] * shadowWave * 0.97);
          d[dIdx + 3] = 255;
        }
      }
    }
    ctx.putImageData(deskImg, 0, 0);
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Compiles one or more scanned & Xerox-enhanced pages into a clean A4/fit PDF,
 * optionally running local WASM OCR so every scanned page is immediately searchable!
 */
export async function buildPdfFromScannedPages(
  pages: ScannedPageEntry[],
  options: {
    fitToA4: boolean;
    autoOcr: boolean;
    ocrLanguage: string;
    onProgress?: (msg: string) => void;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setProducer('pullMyDesk Mobile Document Scanner');

  for (let i = 0; i < pages.length; i++) {
    const entry = pages[i];
    options.onProgress?.(`Packing high-contrast scan page ${i + 1} of ${pages.length}…`);

    const isPng = entry.processedDataUrl.startsWith('data:image/png');
    const b64 = entry.processedDataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);

    const embedded = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

    if (options.fitToA4) {
      const isLandscape = entry.outputWidth > entry.outputHeight;
      const pageW = isLandscape ? 841.89 : 595.28;
      const pageH = isLandscape ? 595.28 : 841.89;
      const scale = Math.min(pageW / entry.outputWidth, pageH / entry.outputHeight);
      const drawW = entry.outputWidth * scale;
      const drawH = entry.outputHeight * scale;

      const pdfPage = doc.addPage([pageW, pageH]);
      pdfPage.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    } else {
      // Scale pixel dimensions assuming 200 DPI into 72-DPI PDF points so viewer zoom 100% feels natural
      const ptW = Math.round((entry.outputWidth / 200) * 72);
      const ptH = Math.round((entry.outputHeight / 200) * 72);
      const pdfPage = doc.addPage([Math.max(200, ptW), Math.max(200, ptH)]);
      pdfPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: Math.max(200, ptW),
        height: Math.max(200, ptH),
      });
    }
  }

  let pdfBytes = await doc.save({ useObjectStreams: true });

  if (options.autoOcr && pages.length > 0) {
    const proxy = await openPdfForRendering(pdfBytes);
    try {
      const ocrResults = [];
      for (let i = 0; i < pages.length; i++) {
        options.onProgress?.(`Running local OCR on scanned page ${i + 1} of ${pages.length}…`);
        ocrResults.push(
          await recognizePdfPageLocally(proxy, i, {
            language: options.ocrLanguage || 'eng',
            enhanceScanContrast: false, // Already Xerox high-contrast!
          })
        );
      }
      pdfBytes = await embedOcrResultsIntoPdf(pdfBytes, ocrResults, 'searchable-invisible');
    } finally {
      await proxy.destroy().catch(() => {});
    }
  }

  return pdfBytes;
}


/* ============================================================================
 * Phase 10A: ID Card / Passport Mode (Front + Back onto 1 Printable A4 Page)
 * ========================================================================== */
function dataUrlToBytes(dataUrl: string): { isPng: boolean; bytes: Uint8Array } {
  const isPng = dataUrl.startsWith('data:image/png');
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return { isPng, bytes: out };
}

export async function buildIdCardFrontBackA4Pdf(
  frontEntry: ScannedPageEntry | null,
  backEntry: ScannedPageEntry | null,
  opts: IdCardA4Options,
  onProgress?: (msg: string) => void
): Promise<Uint8Array> {
  if (!frontEntry && !backEntry) {
    throw new Error('Capture or import at least the Front side of the ID Card / Passport.');
  }

  const doc = await PDFDocument.create();
  doc.setProducer('pullMyDesk — ID Card & Passport A4 Scanner');
  const font = await doc.embedFont(StandardFonts.HelveticaBold);

  // Portrait A4 in PDF points (210 x 297 mm)
  const pageW = 595.28;
  const pageH = 841.89;
  const page = doc.addPage([pageW, pageH]);

  const mmToPt = 72 / 25.4;
  // ISO/IEC 7810 ID-1 (85.60 x 53.98 mm) vs ICAO Passport ID-3 (125 x 88 mm)
  const baseWidthMm = opts.cardFormat === 'passport-id3' ? 125.0 : 85.6;
  const baseHeightMm = opts.cardFormat === 'passport-id3' ? 88.0 : 53.98;
  const scaleMult = opts.scaleMode === 'enlarged-125' ? 1.25 : 1.0;

  const slotW = baseWidthMm * mmToPt * scaleMult;
  const slotH = baseHeightMm * mmToPt * scaleMult;
  const slotX = (pageW - slotW) / 2;

  const gapPt = opts.cardFormat === 'passport-id3' ? 54 : 68;
  const totalStackH = backEntry ? slotH * 2 + gapPt : slotH;
  const topSlotY = (pageH + totalStackH) / 2 - slotH;
  const bottomSlotY = topSlotY - gapPt - slotH;

  const drawCardSlot = async (
    entry: ScannedPageEntry,
    x: number,
    y: number,
    slotTitle: string
  ) => {
    const { isPng, bytes } = dataUrlToBytes(entry.processedDataUrl);
    const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

    // Fit image cleanly inside the physical card slot while preserving aspect ratio
    const scale = Math.min(slotW / entry.outputWidth, slotH / entry.outputHeight);
    const drawW = entry.outputWidth * scale;
    const drawH = entry.outputHeight * scale;
    const drawX = x + (slotW - drawW) / 2;
    const drawY = y + (slotH - drawH) / 2;

    page.drawRectangle({
      x,
      y,
      width: slotW,
      height: slotH,
      color: rgb(1, 1, 1),
      borderColor: rgb(0.78, 0.82, 0.87),
      borderWidth: 0.75,
    });

    page.drawImage(img, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });

    if (opts.showCropGuidesAndLabels) {
      page.drawText(slotTitle, {
        x,
        y: y + slotH + 7,
        size: 8,
        font,
        color: rgb(0.35, 0.41, 0.49),
      });

      // Subtle corner trim ticks outside the card slot
      const tick = 7;
      const off = 3;
      const tickColor = rgb(0.55, 0.62, 0.7);
      // Bottom-left
      page.drawLine({ start: { x: x - off - tick, y }, end: { x: x - off, y }, thickness: 0.5, color: tickColor });
      page.drawLine({ start: { x, y: y - off - tick }, end: { x, y: y - off }, thickness: 0.5, color: tickColor });
      // Bottom-right
      page.drawLine({ start: { x: x + slotW + off, y }, end: { x: x + slotW + off + tick, y }, thickness: 0.5, color: tickColor });
      page.drawLine({ start: { x: x + slotW, y: y - off - tick }, end: { x: x + slotW, y: y - off }, thickness: 0.5, color: tickColor });
      // Top-left
      page.drawLine({ start: { x: x - off - tick, y: y + slotH }, end: { x: x - off, y: y + slotH }, thickness: 0.5, color: tickColor });
      page.drawLine({ start: { x, y: y + slotH + off }, end: { x, y: y + slotH + off + tick }, thickness: 0.5, color: tickColor });
      // Top-right
      page.drawLine({ start: { x: x + slotW + off, y: y + slotH }, end: { x: x + slotW + off + tick, y: y + slotH }, thickness: 0.5, color: tickColor });
      page.drawLine({ start: { x: x + slotW, y: y + slotH + off }, end: { x: x + slotW, y: y + slotH + off + tick }, thickness: 0.5, color: tickColor });
    }
  };

  const scaleNote = opts.scaleMode === 'enlarged-125' ? '1.25x Enlarged' : '1:1 Exact Physical Scale';
  const kindLabel = opts.cardFormat === 'passport-id3' ? 'PASSPORT (125x88mm)' : 'ID CARD (85.6x54mm)';

  onProgress?.('Compositing dewarped Front & Back onto single A4 sheet…');
  if (frontEntry) {
    await drawCardSlot(frontEntry, slotX, topSlotY, `FRONT SIDE — ${kindLabel} [${scaleNote}]`);
  }
  if (backEntry) {
    await drawCardSlot(
      backEntry,
      slotX,
      frontEntry ? bottomSlotY : topSlotY,
      `BACK SIDE — ${kindLabel} [${scaleNote}]`
    );
  }

  let pdfBytes = await doc.save({ useObjectStreams: true });

  if (opts.autoOcr) {
    onProgress?.('Running local WASM OCR on ID / Passport A4 sheet…');
    const proxy = await openPdfForRendering(pdfBytes);
    try {
      const res = await recognizePdfPageLocally(proxy, 0, {
        language: opts.ocrLanguage || 'eng',
        enhanceScanContrast: false,
      });
      pdfBytes = await embedOcrResultsIntoPdf(pdfBytes, [res], 'searchable-invisible');
    } finally {
      await proxy.destroy().catch(() => {});
    }
  }

  return pdfBytes;
}

export function createSampleIdCardPair(): { frontDataUrl: string; backDataUrl: string } {
  const renderCardOnDesk = (isFront: boolean): string => {
    const w = 1100;
    const h = 760;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Dark desk background so auto-quad corner detection locks onto the card
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);

    // Draw tilted card
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(isFront ? -0.045 : 0.038);
    const cw = 760;
    const ch = 480;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);

    if (isFront) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-cw / 2, -ch / 2, cw, 74);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px Arial, sans-serif';
      ctx.fillText('REPUBLIC NATIONAL IDENTITY CARD', -cw / 2 + 28, -ch / 2 + 46);

      // Portrait placeholder box
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(-cw / 2 + 34, -ch / 2 + 108, 175, 225);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-cw / 2 + 40, -ch / 2 + 114, 163, 213);
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 18px Arial, sans-serif';
      ctx.fillText('PHOTO', -cw / 2 + 88, -ch / 2 + 225);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 24px Arial, sans-serif';
      ctx.fillText('SURNAME:   VANCE', -cw / 2 + 245, -ch / 2 + 145);
      ctx.fillText('GIVEN:     ELENA MARIE', -cw / 2 + 245, -ch / 2 + 195);
      ctx.font = '21px Arial, sans-serif';
      ctx.fillText('DOB:       1991-08-14', -cw / 2 + 245, -ch / 2 + 245);
      ctx.fillText('DOC NO:    ID-9482041-X', -cw / 2 + 245, -ch / 2 + 292);
      ctx.fillText('EXPIRES:   2031-08-14', -cw / 2 + 245, -ch / 2 + 338);
    } else {
      // Back side with MRZ zone
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-cw / 2, -ch / 2 + 28, cw, 56);

      ctx.fillStyle = '#1e293b';
      ctx.font = '21px Arial, sans-serif';
      ctx.fillText('ISSUING AUTHORITY: BERLIN CITIZEN OFFICE', -cw / 2 + 34, -ch / 2 + 145);
      ctx.fillText('ADDRESS: FRIEDRICHSTRASSE 118, 10117 BERLIN', -cw / 2 + 34, -ch / 2 + 190);

      ctx.font = 'bold 25px Courier New, monospace';
      ctx.fillStyle = '#0f172a';
      ctx.fillText('IDD<<9482041X7<<<<<<<<<<<<<<<', -cw / 2 + 34, ch / 2 - 115);
      ctx.fillText('9108144F3108148DEU<<<<<<<<<<<6', -cw / 2 + 34, ch / 2 - 76);
      ctx.fillText('VANCE<<ELENA<MARIE<<<<<<<<<<<<', -cw / 2 + 34, ch / 2 - 37);
    }
    ctx.restore();

    return canvas.toDataURL('image/jpeg', 0.92);
  };

  return {
    frontDataUrl: renderCardOnDesk(true),
    backDataUrl: renderCardOnDesk(false),
  };
}

/* ============================================================================
 * Phase 10B: Book Spread Auto-Split & Center Spine Gutter Detector
 * ========================================================================== */
export function detectBookSpineSplitX(rectifiedCanvas: HTMLCanvasElement): number {
  const w = rectifiedCanvas.width;
  const h = rectifiedCanvas.height;
  if (w < 40 || h < 40) return 50;

  const sampleW = Math.min(480, w);
  const sampleH = Math.min(340, h);
  const tmp = document.createElement('canvas');
  tmp.width = sampleW;
  tmp.height = sampleH;
  const ctx = tmp.getContext('2d');
  if (!ctx) return 50;

  ctx.drawImage(rectifiedCanvas, 0, 0, sampleW, sampleH);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

  const startX = Math.floor(sampleW * 0.36);
  const endX = Math.ceil(sampleW * 0.64);
  const yTop = Math.floor(sampleH * 0.12);
  const yBot = Math.ceil(sampleH * 0.88);

  let bestX = Math.floor(sampleW * 0.5);
  let bestScore = -Infinity;

  for (let x = startX; x <= endX; x++) {
    let lumSum = 0;
    let horizEdgeCount = 0;

    for (let y = yTop; y < yBot; y++) {
      const idx = (y * sampleW + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      lumSum += lum;

      if (x > 1 && x < sampleW - 2) {
        const prevIdx = (y * sampleW + (x - 2)) * 4;
        const nextIdx = (y * sampleW + (x + 2)) * 4;
        const lumPrev = 0.299 * data[prevIdx] + 0.587 * data[prevIdx + 1] + 0.114 * data[prevIdx + 2];
        const lumNext = 0.299 * data[nextIdx] + 0.587 * data[nextIdx + 1] + 0.114 * data[nextIdx + 2];
        if (Math.abs(lumNext - lumPrev) > 36) {
          horizEdgeCount++;
        }
      }
    }

    const rows = Math.max(1, yBot - yTop);
    const meanLum = lumSum / rows;
    const edgeDensity = horizEdgeCount / rows;
    const centerBias = 1 - Math.abs(x / sampleW - 0.5) * 1.4;

    // A book spine gutter either has very low text edge crossings (clean white gutter)
    // OR a continuous vertical dark crease shadow (lower meanLum) near the center!
    const silenceScore = (1 - Math.min(1, edgeDensity * 2.5)) * 60;
    const shadowCreaseBonus = (255 - meanLum) * 0.22;
    const totalScore = (silenceScore + shadowCreaseBonus) * centerBias;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestX = x;
    }
  }

  return Math.round((bestX / sampleW) * 1000) / 10;
}

export function splitBookSpreadCanvas(
  rectifiedCanvas: HTMLCanvasElement,
  splitOpts: BookSpreadSplitOptions,
  scanParams: ScanEnhancementParams
): {
  pages: {
    sideLabel: string;
    processedDataUrl: string;
    width: number;
    height: number;
  }[];
} {
  const W = rectifiedCanvas.width;
  const H = rectifiedCanvas.height;
  const splitPx = Math.round((Math.max(25, Math.min(75, splitOpts.splitXPercent)) / 100) * W);
  const trimPx = Math.round(
    (Math.max(0, Math.min(8, splitOpts.spineGutterTrimPercent)) / 100) * W
  );

  const leftW = Math.max(32, splitPx - trimPx);
  const rightX = Math.min(W - 32, splitPx + trimPx);
  const rightW = Math.max(32, W - rightX);

  const leftRaw = document.createElement('canvas');
  leftRaw.width = leftW;
  leftRaw.height = H;
  leftRaw.getContext('2d')!.drawImage(rectifiedCanvas, 0, 0, leftW, H, 0, 0, leftW, H);

  const rightRaw = document.createElement('canvas');
  rightRaw.width = rightW;
  rightRaw.height = H;
  rightRaw.getContext('2d')!.drawImage(rectifiedCanvas, rightX, 0, rightW, H, 0, 0, rightW, H);

  const leftEnhanced = applyDocumentScanFilter(leftRaw, scanParams);
  const rightEnhanced = applyDocumentScanFilter(rightRaw, scanParams);

  const encodeCanvas = (c: HTMLCanvasElement) =>
    scanParams.preset === 'xerox-bw'
      ? c.toDataURL('image/png')
      : c.toDataURL('image/jpeg', 0.92);

  const leftItem = {
    sideLabel: 'Left Page',
    processedDataUrl: encodeCanvas(leftEnhanced),
    width: leftEnhanced.width,
    height: leftEnhanced.height,
  };
  const rightItem = {
    sideLabel: 'Right Page',
    processedDataUrl: encodeCanvas(rightEnhanced),
    width: rightEnhanced.width,
    height: rightEnhanced.height,
  };

  return {
    pages: splitOpts.readingOrder === 'rtl' ? [rightItem, leftItem] : [leftItem, rightItem],
  };
}

export function createSampleBookSpreadPhoto(): string {
  const w = 1520;
  const h = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark wooden desk backdrop
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, w, h);

  // Two-page open book sheet
  const bx = 90;
  const by = 85;
  const bw = w - 180;
  const bh = h - 170;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(bx, by, bw, bh);

  // Simulated curved center spine shadow around x = bx + bw * 0.5
  const spineX = bx + bw * 0.5;
  const grad = ctx.createLinearGradient(spineX - 65, 0, spineX + 65, 0);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  grad.addColorStop(0.46, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.44)');
  grad.addColorStop(0.54, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(spineX - 65, by, 130, bh);

  // Left page text (Page 14)
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('CHAPTER II — OPTICAL PERSPECTIVE', bx + 65, by + 95);
  ctx.font = '20px Georgia, serif';
  const leftLines = [
    'When an open book is photographed with a smartphone,',
    'two artifacts degrade readability: a dark shadow down',
    'the central spine fold, and two pages fused sideways.',
    '',
    'Book Spread Auto-Split locates the center gutter,',
    'trims the spine crease, removes the fold shadow via',
    'integral-image illumination normalization, and outputs',
    'two crisp portrait pages in exact reading sequence.',
  ];
  leftLines.forEach((ln, idx) => {
    ctx.fillText(ln, bx + 65, by + 158 + idx * 44);
  });
  ctx.fillText('14', bx + 65, by + bh - 52);

  // Right page text (Page 15)
  const rx = spineX + 58;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('SECTION 2.4 — SAUVOLA BINARIZATION', rx, by + 95);
  ctx.font = '20px Georgia, serif';
  const rightLines = [
    'Unlike a single global threshold that turns spine',
    'shadows into unreadable black blotches, local mean',
    'and standard deviation adapt to curved page lighting.',
    '',
    'Each resulting page (Page 14 and Page 15) becomes',
    'pure #FFFFFF paper with razor-sharp #000000 glyphs,',
    'ready for mobile reading, OCR, or printing.',
  ];
  rightLines.forEach((ln, idx) => {
    ctx.fillText(ln, rx, by + 158 + idx * 44);
  });
  ctx.fillText('15', bx + bw - 95, by + bh - 52);

  return canvas.toDataURL('image/jpeg', 0.92);
}
