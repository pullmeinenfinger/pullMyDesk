import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  PDFDocument,
  PDFFont,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import type {
  EditFontFamily,
  EditableImageObject,
  EditablePageElement,
  EditableShapeObject,
  EditableTextObject,
  VaultFontEntry,
} from '../types/pdf';
import {
  canPdfFontEncodeText,
  getPdfLibFontkit,
  resolveVaultFontBytesById,
} from './fontVaultEngine';

interface RawTextRun {
  str: string;
  x: number; // PDF points from left
  y: number; // PDF points from top
  width: number;
  height: number;
  fontSizePt: number;
  fontFamily: EditFontFamily;
  bold: boolean;
  italic: boolean;
}

interface MergedLine {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSizePt: number;
  fontFamily: EditFontFamily;
  bold: boolean;
  italic: boolean;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function hexToRgbUnit(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return [0.06, 0.09, 0.16];
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [
    Number((r / 255).toFixed(3)),
    Number((g / 255).toFixed(3)),
    Number((b / 255).toFixed(3)),
  ];
}

function classifyPdfFont(rawFontName: string, styleFamily?: string): {
  fontFamily: EditFontFamily;
  bold: boolean;
  italic: boolean;
} {
  const combined = `${rawFontName} ${styleFamily || ''}`.toLowerCase();
  const bold = /bold|black|heavy|demi|semibold|extrabold/.test(combined);
  const italic = /italic|oblique|slant/.test(combined);

  let fontFamily: EditFontFamily = 'sans';
  if (/courier|mono|consolas|menlo|fira|code|typewriter/.test(combined)) {
    fontFamily = 'mono';
  } else if (/times|georgia|garamond|cambria|palatino|serif|minion/.test(combined)) {
    fontFamily = 'serif';
  }

  return { fontFamily, bold, italic };
}

/**
 * Contrast-aware background & foreground color sampler:
 * - Samples median perimeter RGB around `[x, y, w, h]` for `bgRgb`.
 * - Picks interior pixels with maximum RGB distance from `bgRgb` so both dark text
 *   on white paper AND white text on dark/colored banners are detected accurately!
 */
function sampleRegionColors(
  imgData: Uint8ClampedArray,
  canvasW: number,
  canvasH: number,
  xPx: number,
  yPx: number,
  wPx: number,
  hPx: number
): { bgRgb: [number, number, number]; fgHex: string } {
  const bx0 = Math.max(0, Math.min(canvasW - 1, Math.floor(xPx)));
  const by0 = Math.max(0, Math.min(canvasH - 1, Math.floor(yPx)));
  const bx1 = Math.max(bx0 + 1, Math.min(canvasW, Math.ceil(xPx + wPx)));
  const by1 = Math.max(by0 + 1, Math.min(canvasH, Math.ceil(yPx + hPx)));

  const pad = 4;
  const sx0 = Math.max(0, bx0 - pad);
  const sy0 = Math.max(0, by0 - pad);
  const sx1 = Math.min(canvasW - 1, bx1 + pad);
  const sy1 = Math.min(canvasH - 1, by1 + pad);

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  const stepX = Math.max(1, Math.floor((sx1 - sx0) / 26));
  for (let x = sx0; x <= sx1; x += stepX) {
    for (const y of [sy0, sy1]) {
      const idx = (y * canvasW + x) * 4;
      rs.push(imgData[idx]);
      gs.push(imgData[idx + 1]);
      bs.push(imgData[idx + 2]);
    }
  }
  const stepY = Math.max(1, Math.floor((sy1 - sy0) / 14));
  for (let y = sy0; y <= sy1; y += stepY) {
    for (const x of [sx0, sx1]) {
      const idx = (y * canvasW + x) * 4;
      rs.push(imgData[idx]);
      gs.push(imgData[idx + 1]);
      bs.push(imgData[idx + 2]);
    }
  }

  const median = (arr: number[], fallback: number) => {
    if (arr.length === 0) return fallback;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const bgR = median(rs, 255);
  const bgG = median(gs, 255);
  const bgB = median(bs, 255);

  // Interior foreground ink: top-contrast pixel cluster relative to bg
  const candidates: { dist: number; r: number; g: number; b: number }[] = [];
  const inStepX = Math.max(1, Math.floor((bx1 - bx0) / 36));
  const inStepY = Math.max(1, Math.floor((by1 - by0) / 12));

  for (let y = by0; y < by1; y += inStepY) {
    for (let x = bx0; x < bx1; x += inStepX) {
      const idx = (y * canvasW + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      if (dist > 28) {
        candidates.push({ dist, r, g, b });
      }
    }
  }

  let fgR = bgR > 128 ? 15 : 255;
  let fgG = bgG > 128 ? 23 : 255;
  let fgB = bgB > 128 ? 42 : 255;

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.dist - a.dist);
    const topCount = Math.max(1, Math.ceil(candidates.length * 0.25));
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    for (let i = 0; i < topCount; i++) {
      sumR += candidates[i].r;
      sumG += candidates[i].g;
      sumB += candidates[i].b;
    }
    fgR = sumR / topCount;
    fgG = sumG / topCount;
    fgB = sumB / topCount;
  }

  return {
    bgRgb: [
      Number((bgR / 255).toFixed(3)),
      Number((bgG / 255).toFixed(3)),
      Number((bgB / 255).toFixed(3)),
    ],
    fgHex: rgbToHex(fgR, fgG, fgB),
  };
}

function cropCanvasPatchDataUrl(
  sourceCanvas: HTMLCanvasElement,
  xPx: number,
  yPx: number,
  wPx: number,
  hPx: number
): string {
  const sx = Math.max(0, Math.floor(xPx));
  const sy = Math.max(0, Math.floor(yPx));
  const sw = Math.max(1, Math.min(sourceCanvas.width - sx, Math.ceil(wPx)));
  const sh = Math.max(1, Math.min(sourceCanvas.height - sy, Math.ceil(hPx)));

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return out.toDataURL('image/png');
}

function rectOverlapRatio(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): number {
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.w, b.x + b.w);
  const iy1 = Math.min(a.y + a.h, b.y + b.h);
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  const inter = (ix1 - ix0) * (iy1 - iy0);
  const minArea = Math.max(1, Math.min(a.w * a.h, b.w * b.h));
  return inter / minArea;
}

/**
 * Inspects a PDF page to reconstruct:
 * 1. Editable logical text paragraphs & lines (with baseline grouping, font metrics & ink/bg colors)
 * 2. Embedded raster image elements (with exact CTM bounding boxes & high-DPI crops)
 * 3. Standalone vector graphic frames/boxes
 */
export async function inspectEditablePageElements(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number
): Promise<EditablePageElement[]> {
  const page = await pdfProxy.getPage(pageIndex + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const pageW = Math.max(1, vp1.width);
  const pageH = Math.max(1, vp1.height);

  // Render high-DPI reference canvas for color sampling & image/vector patch extraction
  const sampleScale = 2.2;
  const vpSample = page.getViewport({ scale: sampleScale });
  const refCanvas = document.createElement('canvas');
  refCanvas.width = Math.max(1, Math.floor(vpSample.width));
  refCanvas.height = Math.max(1, Math.floor(vpSample.height));
  const refCtx = refCanvas.getContext('2d');
  if (!refCtx) return [];

  refCtx.fillStyle = '#ffffff';
  refCtx.fillRect(0, 0, refCanvas.width, refCanvas.height);
  await page.render({ canvasContext: refCtx, viewport: vpSample }).promise;
  const refImgData = refCtx.getImageData(0, 0, refCanvas.width, refCanvas.height).data;

  const [textContent, opList] = await Promise.all([
    page.getTextContent(),
    page.getOperatorList(),
  ]);

  const elements: EditablePageElement[] = [];
  let zCounter = 10;

  // --- 1. Reconstruct Logical Text Lines & Paragraphs ---
  const rawRuns: RawTextRun[] = [];
  const stylesRecord = (textContent.styles || {}) as Record<
    string,
    { fontFamily?: string } | undefined
  >;

  for (const item of textContent.items) {
    if (!('str' in item) || !item.str || !item.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(vp1.transform, item.transform);
    const fontSizePt = Math.max(5.5, Number(Math.hypot(tx[2], tx[3]).toFixed(1)));
    const x = tx[4];
    const y = tx[5] - fontSizePt * 0.84;
    const width = Math.max(4, item.width);
    const height = Math.max(fontSizePt * 1.15, item.height || fontSizePt * 1.15);

    if (x > pageW || y > pageH || x + width < 0 || y + height < 0) continue;

    const styleMeta = stylesRecord[item.fontName];
    const { fontFamily, bold, italic } = classifyPdfFont(
      item.fontName || '',
      styleMeta?.fontFamily
    );

    rawRuns.push({
      str: item.str,
      x: Math.max(0, x),
      y: Math.max(0, y),
      width: Math.min(pageW - Math.max(0, x), width),
      height,
      fontSizePt,
      fontFamily,
      bold,
      italic,
    });
  }

  // Sort top-to-bottom, then left-to-right
  rawRuns.sort((a, b) => {
    if (Math.abs(a.y - b.y) <= Math.min(a.fontSizePt, b.fontSizePt) * 0.42) {
      return a.x - b.x;
    }
    return a.y - b.y;
  });

  // Merge runs on same baseline into logical lines
  const mergedLines: MergedLine[] = [];
  for (const run of rawRuns) {
    const prev = mergedLines[mergedLines.length - 1];
    if (
      prev &&
      Math.abs(prev.y - run.y) <= Math.min(prev.fontSizePt, run.fontSizePt) * 0.45 &&
      Math.abs(prev.fontSizePt - run.fontSizePt) <= 1.8 &&
      prev.fontFamily === run.fontFamily &&
      prev.bold === run.bold &&
      run.x - (prev.x + prev.width) <= prev.fontSizePt * 2.5 &&
      run.x >= prev.x - 4
    ) {
      const gap = run.x - (prev.x + prev.width);
      const needsSpace =
        gap > prev.fontSizePt * 0.16 && !prev.text.endsWith(' ') && !run.str.startsWith(' ');
      prev.text = prev.text + (needsSpace ? ' ' : '') + run.str;
      const rightEdge = Math.max(prev.x + prev.width, run.x + run.width);
      prev.width = rightEdge - prev.x;
      prev.height = Math.max(prev.height, run.height);
    } else {
      mergedLines.push({
        text: run.str,
        x: run.x,
        y: run.y,
        width: run.width,
        height: run.height,
        fontSizePt: run.fontSizePt,
        fontFamily: run.fontFamily,
        bold: run.bold,
        italic: run.italic,
      });
    }
  }

  // Group consecutive compatible lines into reflowable paragraph blocks
  const groupedBlocks: {
    lines: MergedLine[];
    x: number;
    y: number;
    width: number;
    height: number;
  }[] = [];

  for (const line of mergedLines) {
    const prevBlock = groupedBlocks[groupedBlocks.length - 1];
    const lastLine = prevBlock?.lines[prevBlock.lines.length - 1];
    const isListStart = /^\s*(\d+[.)]|•|-|\*)\s+/.test(line.text);

    if (
      prevBlock &&
      lastLine &&
      !isListStart &&
      lastLine.fontFamily === line.fontFamily &&
      lastLine.bold === line.bold &&
      lastLine.italic === line.italic &&
      Math.abs(lastLine.fontSizePt - line.fontSizePt) <= 1.2 &&
      Math.abs(prevBlock.x - line.x) <= 12 &&
      line.y - (lastLine.y + lastLine.height) >= -3 &&
      line.y - (lastLine.y + lastLine.height) <= lastLine.fontSizePt * 0.75
    ) {
      prevBlock.lines.push(line);
      const rightEdge = Math.max(prevBlock.x + prevBlock.width, line.x + line.width);
      const bottomEdge = Math.max(prevBlock.y + prevBlock.height, line.y + line.height);
      prevBlock.x = Math.min(prevBlock.x, line.x);
      prevBlock.width = rightEdge - prevBlock.x;
      prevBlock.height = bottomEdge - prevBlock.y;
    } else {
      groupedBlocks.push({
        lines: [line],
        x: line.x,
        y: line.y,
        width: line.width,
        height: line.height,
      });
    }
  }

  // --- 2. Walk Operator List for Embedded Images & Vector Shapes ---
  const ctmStack: number[][] = [];
  let currentCtm: number[] = [1, 0, 0, 1, 0, 0];
  const extractedImageRects: { x: number; y: number; w: number; h: number }[] = [];
  const extractedVectorRects: { x: number; y: number; w: number; h: number }[] = [];

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    if (fn === pdfjsLib.OPS.save) {
      ctmStack.push([...currentCtm]);
    } else if (fn === pdfjsLib.OPS.restore) {
      currentCtm = ctmStack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (fn === pdfjsLib.OPS.transform && Array.isArray(args) && args.length >= 6) {
      currentCtm = pdfjsLib.Util.transform(currentCtm, args);
    } else if (
      fn === pdfjsLib.OPS.paintImageXObject ||
      fn === pdfjsLib.OPS.paintInlineImageXObject
    ) {
      const m = pdfjsLib.Util.transform(vp1.transform, currentCtm);
      const corners = [
        pdfjsLib.Util.applyTransform([0, 0], m),
        pdfjsLib.Util.applyTransform([1, 0], m),
        pdfjsLib.Util.applyTransform([1, 1], m),
        pdfjsLib.Util.applyTransform([0, 1], m),
      ];
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      const x0 = Math.max(0, Math.min(...xs));
      const y0 = Math.max(0, Math.min(...ys));
      const x1 = Math.min(pageW, Math.max(...xs));
      const y1 = Math.min(pageH, Math.max(...ys));
      const w = x1 - x0;
      const h = y1 - y0;

      // Skip tiny 1px spacers, or full-page scan backgrounds when text exists on top
      const isFullPageBackdrop = w > pageW * 0.96 && h > pageH * 0.96;
      if (w >= 16 && h >= 16 && !(isFullPageBackdrop && groupedBlocks.length > 0)) {
        const rect = { x: x0, y: y0, w, h };
        if (!extractedImageRects.some((r) => rectOverlapRatio(r, rect) > 0.9)) {
          extractedImageRects.push(rect);
        }
      }
    } else if (fn === pdfjsLib.OPS.constructPath && Array.isArray(args) && args[2]) {
      const minMax = args[2];
      if (
        minMax &&
        typeof minMax[0] === 'number' &&
        Number.isFinite(minMax[0]) &&
        minMax[2] > minMax[0] &&
        minMax[3] > minMax[1]
      ) {
        const m = pdfjsLib.Util.transform(vp1.transform, currentCtm);
        const corners = [
          pdfjsLib.Util.applyTransform([minMax[0], minMax[1]], m),
          pdfjsLib.Util.applyTransform([minMax[2], minMax[1]], m),
          pdfjsLib.Util.applyTransform([minMax[2], minMax[3]], m),
          pdfjsLib.Util.applyTransform([minMax[0], minMax[3]], m),
        ];
        const xs = corners.map((c) => c[0]);
        const ys = corners.map((c) => c[1]);
        const x0 = Math.max(0, Math.min(...xs));
        const y0 = Math.max(0, Math.min(...ys));
        const x1 = Math.min(pageW, Math.max(...xs));
        const y1 = Math.min(pageH, Math.max(...ys));
        const w = x1 - x0;
        const h = y1 - y0;

        // Keep meaningful standalone boxes/frames (skip full-bleed page headers or tiny hairlines)
        const isFullBleedBanner = w > pageW * 0.92 && (x0 < 5 || h > pageH * 0.85);
        if (w >= 28 && h >= 22 && !isFullBleedBanner) {
          const rect = { x: x0, y: y0, w, h };
          if (
            !extractedVectorRects.some((r) => rectOverlapRatio(r, rect) > 0.85) &&
            !extractedImageRects.some((r) => rectOverlapRatio(r, rect) > 0.85)
          ) {
            extractedVectorRects.push(rect);
          }
        }
      }
    }
  }

  // Register Extracted Vector Shapes first (lower zIndex so text inside boxes stays clickable on top!)
  for (const vRect of extractedVectorRects) {
    const { bgRgb } = sampleRegionColors(
      refImgData,
      refCanvas.width,
      refCanvas.height,
      vRect.x * sampleScale,
      vRect.y * sampleScale,
      vRect.w * sampleScale,
      vRect.h * sampleScale
    );
    const snapUrl = cropCanvasPatchDataUrl(
      refCanvas,
      vRect.x * sampleScale,
      vRect.y * sampleScale,
      vRect.w * sampleScale,
      vRect.h * sampleScale
    );

    const xPct = (vRect.x / pageW) * 100;
    const yPct = (vRect.y / pageH) * 100;
    const wPct = (vRect.w / pageW) * 100;
    const hPct = (vRect.h / pageH) * 100;

    const shapeEl: EditableShapeObject = {
      id: crypto.randomUUID(),
      pageIndex,
      kind: 'shape',
      shapeVariant: 'extracted-vector',
      isOriginalPdfObject: true,
      isModified: false,
      isDeleted: false,
      zIndex: zCounter++,
      origXPercent: xPct,
      origYPercent: yPct,
      origWidthPercent: wPct,
      origHeightPercent: hPct,
      origBgRgb: bgRgb,
      xPercent: xPct,
      yPercent: yPct,
      widthPercent: wPct,
      heightPercent: hPct,
      rotationDeg: 0,
      opacity: 1,
      fillHex: 'transparent',
      strokeHex: '#3b82f6',
      strokeWidthPt: 1.5,
      snapshotDataUrl: snapUrl,
    };
    elements.push(shapeEl);
  }

  // Register Extracted Embedded Images
  extractedImageRects.forEach((imgRect, idx) => {
    const { bgRgb } = sampleRegionColors(
      refImgData,
      refCanvas.width,
      refCanvas.height,
      imgRect.x * sampleScale,
      imgRect.y * sampleScale,
      imgRect.w * sampleScale,
      imgRect.h * sampleScale
    );
    const cropUrl = cropCanvasPatchDataUrl(
      refCanvas,
      imgRect.x * sampleScale,
      imgRect.y * sampleScale,
      imgRect.w * sampleScale,
      imgRect.h * sampleScale
    );

    const xPct = (imgRect.x / pageW) * 100;
    const yPct = (imgRect.y / pageH) * 100;
    const wPct = (imgRect.w / pageW) * 100;
    const hPct = (imgRect.h / pageH) * 100;

    const imgEl: EditableImageObject = {
      id: crypto.randomUUID(),
      pageIndex,
      kind: 'image',
      isOriginalPdfObject: true,
      isModified: false,
      isDeleted: false,
      zIndex: zCounter++,
      origXPercent: xPct,
      origYPercent: yPct,
      origWidthPercent: wPct,
      origHeightPercent: hPct,
      origBgRgb: bgRgb,
      xPercent: xPct,
      yPercent: yPct,
      widthPercent: wPct,
      heightPercent: hPct,
      rotationDeg: 0,
      opacity: 1,
      dataUrl: cropUrl,
      intrinsicAspect: imgRect.w / Math.max(1, imgRect.h),
      label: `Embedded Image ${idx + 1}`,
    };
    elements.push(imgEl);
  });

  // Register Reconstructed Text Paragraphs / Lines on top so text inside boxes is directly clickable
  for (const block of groupedBlocks) {
    const first = block.lines[0];
    const joinedText = block.lines.map((l) => l.text).join('\n');
    const { bgRgb, fgHex } = sampleRegionColors(
      refImgData,
      refCanvas.width,
      refCanvas.height,
      block.x * sampleScale,
      block.y * sampleScale,
      block.width * sampleScale,
      block.height * sampleScale
    );

    const xPct = (block.x / pageW) * 100;
    const yPct = (block.y / pageH) * 100;
    // Give slight breathing room on width so typing an extra character doesn't wrap prematurely
    const wPct = Math.min(100 - xPct, ((block.width + 8) / pageW) * 100);
    const hPct = Math.min(100 - yPct, ((block.height + 3) / pageH) * 100);

    const textEl: EditableTextObject = {
      id: crypto.randomUUID(),
      pageIndex,
      kind: 'text',
      isOriginalPdfObject: true,
      isModified: false,
      isDeleted: false,
      zIndex: zCounter++,
      origXPercent: (block.x / pageW) * 100,
      origYPercent: yPct,
      origWidthPercent: (block.width / pageW) * 100,
      origHeightPercent: (block.height / pageH) * 100,
      origBgRgb: bgRgb,
      xPercent: xPct,
      yPercent: yPct,
      widthPercent: wPct,
      heightPercent: hPct,
      rotationDeg: 0,
      opacity: 1,
      text: joinedText,
      originalText: joinedText,
      fontFamily: first.fontFamily,
      bold: first.bold,
      italic: first.italic,
      fontSizePt: first.fontSizePt,
      lineHeightRatio: 1.28,
      align: 'left',
      colorHex: fgHex,
    };
    elements.push(textEl);
  }

  return elements;
}

/**
 * Checks whether every character in `text` is natively supported by PDF StandardFonts WinAnsiEncoding.
 */
function isPureWinAnsiSafe(text: string): boolean {
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    const code = ch.charCodeAt(0);
    const isAscii = code >= 0x20 && code <= 0x7e;
    const isLatin1 = code >= 0xa0 && code <= 0xff;
    if (!isAscii && !isLatin1) {
      return false;
    }
  }
  return true;
}

function transliterateWinAnsiFallback(input: string): string {
  const map: Record<string, string> = {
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
    if (map[ch] !== undefined) {
      out += map[ch];
      continue;
    }
    const c = ch.charCodeAt(0);
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || ch === '\n') {
      out += ch;
    } else {
      const dec = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      for (const dc of dec) {
        const dcCode = dc.charCodeAt(0);
        if ((dcCode >= 0x20 && dcCode <= 0x7e) || (dcCode >= 0xa0 && dcCode <= 0xff)) {
          out += dc;
        }
      }
    }
  }
  return out;
}

function pickStandardFontEnum(
  family: EditFontFamily,
  bold: boolean,
  italic: boolean
): StandardFonts {
  if (family === 'serif') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'mono') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

/**
 * Word-wraps a paragraph string to fit within `maxWidthPt` using exact `PDFFont` metrics.
 */
function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSizePt: number,
  maxWidthPt: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const wrapped: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      wrapped.push('');
      continue;
    }
    const words = para.split(' ');
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      const w = font.widthOfTextAtSize(candidate, fontSizePt);
      if (w <= maxWidthPt + 2 || !currentLine) {
        currentLine = candidate;
      } else {
        wrapped.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) wrapped.push(currentLine);
  }

  return wrapped;
}

/**
 * Smart Unicode Font Fallback Renderer:
 * When the user types characters outside PDF WinAnsi (e.g., Turkish ğ/ş/ı/İ, Cyrillic,
 * Greek, CJK, symbols), renders a 4x Retina (288 DPI) crisp transparent glyph bitmap
 * with system OpenType fonts so every script renders cleanly without encoding errors.
 */
function renderUnicodeTextHighDpiPng(
  el: EditableTextObject,
  boxW: number,
  boxH: number,
  customCssFamily?: string
): { pngBytes: Uint8Array; actualHeightPt: number } | null {
  const scale = 4; // 288 DPI crisp vector-grade supersampling
  const baseFamily =
    el.fontFamily === 'serif'
      ? 'Georgia, "Times New Roman", serif'
      : el.fontFamily === 'mono'
        ? 'Consolas, "Courier New", monospace'
        : '"Segoe UI", Inter, Arial, sans-serif';
  const cssFamily = customCssFamily ? `"${customCssFamily}", ${baseFamily}` : baseFamily;
  const fontSpec = `${el.italic ? 'italic ' : ''}${el.bold ? '700 ' : '400 '}${
    el.fontSizePt * scale
  }px ${cssFamily}`;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return null;
  mCtx.font = fontSpec;

  const maxPxW = Math.max(20, boxW * scale);
  const lines: string[] = [];
  for (const rawPara of el.text.replace(/\r\n/g, '\n').split('\n')) {
    if (!rawPara.trim()) {
      lines.push('');
      continue;
    }
    const words = rawPara.split(' ');
    let cur = '';
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (mCtx.measureText(cand).width <= maxPxW + 6 || !cur) {
        cur = cand;
      } else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
  }

  const lineStepPx = el.fontSizePt * el.lineHeightRatio * scale;
  const totalPxH = Math.max(Math.ceil(boxH * scale), Math.ceil(lines.length * lineStepPx + 8));

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(maxPxW);
  canvas.height = totalPxH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.font = fontSpec;
  ctx.fillStyle = el.colorHex;
  ctx.textBaseline = 'top';

  lines.forEach((ln, idx) => {
    const lw = ctx.measureText(ln).width;
    let xPx = 0;
    if (el.align === 'center') xPx = Math.max(0, (canvas.width - lw) / 2);
    else if (el.align === 'right') xPx = Math.max(0, canvas.width - lw);
    ctx.fillText(ln, xPx, idx * lineStepPx);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  return {
    pngBytes: bytes,
    actualHeightPt: totalPxH / scale,
  };
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; isPng: boolean } {
  const [header, b64 = ''] = dataUrl.split(',');
  const isPng = header.includes('image/png');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, isPng };
}

export interface DirectEditFontEmbedOptions {
  vaultFonts?: VaultFontEntry[];
  defaultUnicodeFontId?: string | null;
  autoUnicodeFallback?: boolean;
}

/**
 * Commits all modified, deleted, and newly created text/image/shape elements on a page
 * directly into the PDF content stream while leaving untouched PDF objects 100% intact.
 * Supports true searchable vector CIDFont Unicode embedding via custom `.TTF`/`.OTF` fonts!
 */
export async function commitPageEditsToPdf(
  sourceBytes: Uint8Array,
  pageIndex: number,
  elements: EditablePageElement[],
  fontOptions?: DirectEditFontEmbedOptions
): Promise<Uint8Array> {
  const dirtyOriginals = elements.filter(
    (el) => el.isOriginalPdfObject && (el.isModified || el.isDeleted)
  );
  const activeToRender = elements
    .filter((el) => !el.isDeleted && (!el.isOriginalPdfObject || el.isModified))
    .sort((a, b) => a.zIndex - b.zIndex);

  if (dirtyOriginals.length === 0 && activeToRender.length === 0) {
    return sourceBytes;
  }

  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  if (pageIndex < 0 || pageIndex >= doc.getPageCount()) return sourceBytes;
  const page = doc.getPage(pageIndex);
  const { width: pageW, height: pageH } = page.getSize();

  const fontCache = new Map<StandardFonts, PDFFont>();
  const getFont = async (fEnum: StandardFonts): Promise<PDFFont> => {
    const hit = fontCache.get(fEnum);
    if (hit) return hit;
    const embedded = await doc.embedFont(fEnum);
    fontCache.set(fEnum, embedded);
    return embedded;
  };

  const vaultFonts = fontOptions?.vaultFonts || [];
  const customFontCache = new Map<string, PDFFont | null>();
  let fontkitRegistered = false;

  const getCustomEmbeddedFont = async (fontId: string): Promise<PDFFont | null> => {
    if (customFontCache.has(fontId)) {
      return customFontCache.get(fontId) ?? null;
    }
    try {
      const resolved = await resolveVaultFontBytesById(fontId, vaultFonts);
      if (!resolved) {
        customFontCache.set(fontId, null);
        return null;
      }
      if (!fontkitRegistered) {
        const fontkit = await getPdfLibFontkit();
        doc.registerFontkit(fontkit);
        fontkitRegistered = true;
      }
      const embedded = await doc.embedFont(resolved.bytes, { subset: true });
      customFontCache.set(fontId, embedded);
      return embedded;
    } catch {
      customFontCache.set(fontId, null);
      return null;
    }
  };

  // Pass 1: Cleanly mask original footprints of modified or deleted original PDF objects
  for (const orig of dirtyOriginals) {
    const maskW = (orig.origWidthPercent / 100) * pageW;
    const maskH = (orig.origHeightPercent / 100) * pageH;
    const maskX = Math.max(0, (orig.origXPercent / 100) * pageW - 1.5);
    const maskY = Math.max(0, pageH - (orig.origYPercent / 100) * pageH - maskH - 1.5);

    page.drawRectangle({
      x: maskX,
      y: maskY,
      width: maskW + 3,
      height: maskH + 3,
      color: rgb(orig.origBgRgb[0], orig.origBgRgb[1], orig.origBgRgb[2]),
    });
  }

  // Pass 2: Render modified & newly added elements in ascending zIndex order
  for (const el of activeToRender) {
    const boxW = Math.max(4, (el.widthPercent / 100) * pageW);
    const boxH = Math.max(4, (el.heightPercent / 100) * pageH);
    const pdfX = (el.xPercent / 100) * pageW;
    const pdfBottomY = pageH - (el.yPercent / 100) * pageH - boxH;

    if (el.kind === 'shape') {
      if (el.shapeVariant === 'extracted-vector' && el.snapshotDataUrl) {
        const { bytes, isPng } = dataUrlToBytes(el.snapshotDataUrl);
        const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        page.drawImage(img, {
          x: pdfX,
          y: pdfBottomY,
          width: boxW,
          height: boxH,
          opacity: el.opacity,
          rotate: degrees(-el.rotationDeg),
        });
      } else {
        const hasFill = el.fillHex && el.fillHex !== 'transparent';
        const hasStroke = el.strokeHex && el.strokeHex !== 'transparent' && el.strokeWidthPt > 0;
        const [fr, fg, fb] = hasFill ? hexToRgbUnit(el.fillHex) : [0, 0, 0];
        const [sr, sg, sb] = hasStroke ? hexToRgbUnit(el.strokeHex) : [0, 0, 0];

        page.drawRectangle({
          x: pdfX,
          y: pdfBottomY,
          width: boxW,
          height: boxH,
          color: hasFill ? rgb(fr, fg, fb) : undefined,
          opacity: hasFill ? el.opacity : 0,
          borderColor: hasStroke ? rgb(sr, sg, sb) : undefined,
          borderWidth: hasStroke ? el.strokeWidthPt : 0,
          borderOpacity: hasStroke ? el.opacity : 0,
          rotate: degrees(-el.rotationDeg),
        });
      }
    } else if (el.kind === 'image') {
      if (!el.dataUrl) continue;
      const { bytes, isPng } = dataUrlToBytes(el.dataUrl);
      const embeddedImg = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      page.drawImage(embeddedImg, {
        x: pdfX,
        y: pdfBottomY,
        width: boxW,
        height: boxH,
        opacity: el.opacity,
        rotate: degrees(-el.rotationDeg),
      });
    } else if (el.kind === 'text') {
      if (!el.text.trim()) continue;
      const fontEnum = pickStandardFontEnum(el.fontFamily, el.bold, el.italic);
      const stdFont = await getFont(fontEnum);
      const isWinAnsi = isPureWinAnsiSafe(el.text);

      // Priority 1: True custom .TTF / .OTF CIDFont Unicode embedding (explicitly chosen OR automatic Unicode fallback)
      const targetCustomFontId =
        el.customFontId ||
        (!isWinAnsi && fontOptions?.autoUnicodeFallback !== false
          ? fontOptions?.defaultUnicodeFontId || undefined
          : undefined);

      let activeVectorFont: PDFFont | null = null;
      if (targetCustomFontId) {
        const embeddedCustom = await getCustomEmbeddedFont(targetCustomFontId);
        if (embeddedCustom && canPdfFontEncodeText(embeddedCustom, el.text)) {
          activeVectorFont = embeddedCustom;
        }
      }
      if (!activeVectorFont && isWinAnsi) {
        activeVectorFont = stdFont;
      }

      if (activeVectorFont) {
        // Pure Vector PDF Text Output (True Unicode CIDFont or Standard 14) with Word-Wrap & Alignment
        const lines = wrapTextLines(el.text, activeVectorFont, el.fontSizePt, boxW);
        const [cr, cg, cb] = hexToRgbUnit(el.colorHex);
        const lineStep = el.fontSizePt * el.lineHeightRatio;
        const topBaselineY = pageH - (el.yPercent / 100) * pageH - el.fontSizePt * 0.86;

        lines.forEach((ln, idx) => {
          if (!ln) return;
          const lw = activeVectorFont!.widthOfTextAtSize(ln, el.fontSizePt);
          let lineX = pdfX;
          if (el.align === 'center') lineX = pdfX + Math.max(0, (boxW - lw) / 2);
          else if (el.align === 'right') lineX = pdfX + Math.max(0, boxW - lw);

          page.drawText(ln, {
            x: lineX,
            y: topBaselineY - idx * lineStep,
            size: el.fontSizePt,
            font: activeVectorFont!,
            color: rgb(cr, cg, cb),
            opacity: el.opacity,
            rotate: degrees(-el.rotationDeg),
          });
        });
      } else {
        // Fallback when exotic glyphs (e.g. CJK/Emoji) are not covered by any installed TTF/OTF:
        // 288-DPI OpenType rendering + invisible searchable layer
        const customEntry = targetCustomFontId
          ? vaultFonts.find((f) => f.id === targetCustomFontId)
          : undefined;
        const rendered = renderUnicodeTextHighDpiPng(el, boxW, boxH, customEntry?.cssFamily);
        if (rendered) {
          const unicodeImg = await doc.embedPng(rendered.pngBytes);
          const drawY = pageH - (el.yPercent / 100) * pageH - rendered.actualHeightPt;
          page.drawImage(unicodeImg, {
            x: pdfX,
            y: drawY,
            width: boxW,
            height: rendered.actualHeightPt,
            opacity: el.opacity,
            rotate: degrees(-el.rotationDeg),
          });
        }

        // Also embed invisible searchable layer behind Unicode glyphs
        const safeSearch = transliterateWinAnsiFallback(el.text);
        if (safeSearch.trim()) {
          page.pushOperators(
            PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)])
          );
          const lines = wrapTextLines(safeSearch, stdFont, el.fontSizePt, boxW);
          const topBaselineY = pageH - (el.yPercent / 100) * pageH - el.fontSizePt * 0.86;
          lines.forEach((ln, idx) => {
            if (!ln) return;
            page.drawText(ln, {
              x: pdfX,
              y: topBaselineY - idx * el.fontSizePt * el.lineHeightRatio,
              size: el.fontSizePt,
              font: stdFont,
              opacity: 0.001,
            });
          });
          page.pushOperators(
            PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(0)])
          );
        }
      }
    }
  }

  return doc.save({ useObjectStreams: true });
}
