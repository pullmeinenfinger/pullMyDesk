import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  PDFArray,
  PDFDocument,
  PDFFont,
  PDFHexString,
  PDFName,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import type {
  DiffChangeItem,
  DiffChangeKind,
  DiffPercentRect,
  InlineDiffToken,
  PdfPageDiffReport,
  RedlineExportLayout,
  TextDiffChunk,
  VaultFontEntry,
} from '../types/pdf';
import { extractPageSelectableSpans, openPdfForRendering } from './pdfEngine';
import {
  canPdfFontEncodeText,
  getPdfLibFontkit,
  hasNonWinAnsiChars,
  resolveVaultFontBytesById,
} from './fontVaultEngine';

/* ============================================================================
 * 1. Spatial Text Lines + Word-Level LCS Diff + Visual Region Clustering
 * ========================================================================== */
export interface SpatialPdfLine {
  text: string;
  rect: DiffPercentRect;
}

export interface DiffDocumentSummary {
  totalPages: number;
  changedPages: number;
  totalChanges: number;
  addedCount: number;
  removedCount: number;
  modifiedCount: number;
  visualCount: number;
}

export interface PdfDiffStudioResult {
  reports: PdfPageDiffReport[];
  changes: DiffChangeItem[];
  summary: DiffDocumentSummary;
}

/**
 * Pure inline word-level LCS diff between two versions of a clause.
 * Preserves whitespace cleanly so redline highlights pinpoint exact changed words & amounts.
 */
export function computeInlineWordDiff(before: string, after: string): InlineDiffToken[] {
  const tokA = before.match(/\S+|\s+/g) || [];
  const tokB = after.match(/\S+|\s+/g) || [];
  const m = tokA.length;
  const n = tokB.length;

  if (m === 0 && n === 0) return [];
  if (m * n > 25_000) {
    const out: InlineDiffToken[] = [];
    if (before) out.push({ kind: 'removed', text: before });
    if (after) out.push({ kind: 'added', text: after });
    return out;
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (tokA[i] === tokB[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: InlineDiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (tokA[i] === tokB[j]) {
      raw.push({ kind: 'equal', text: tokA[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ kind: 'removed', text: tokA[i] });
      i++;
    } else {
      raw.push({ kind: 'added', text: tokB[j] });
      j++;
    }
  }
  while (i < m) raw.push({ kind: 'removed', text: tokA[i++] });
  while (j < n) raw.push({ kind: 'added', text: tokB[j++] });

  // Coalesce consecutive tokens of the same kind for clean rendering
  const merged: InlineDiffToken[] = [];
  for (const t of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === t.kind) {
      prev.text += t.text;
    } else {
      merged.push({ ...t });
    }
  }
  return merged;
}

/**
 * Spatial line-level LCS diff preserving bounding boxes on both Document A and Document B.
 */
export function computeSpatialLineLcsDiff(
  linesA: SpatialPdfLine[],
  linesB: SpatialPdfLine[]
): TextDiffChunk[] {
  const m = linesA.length;
  const n = linesB.length;

  if (m * n > 90_000) {
    const mapB = new Set(linesB.map((l) => l.text));
    const mapA = new Set(linesA.map((l) => l.text));
    const fallback: TextDiffChunk[] = [];
    for (const a of linesA) {
      fallback.push({
        kind: mapB.has(a.text) ? 'equal' : 'removed',
        text: a.text,
        rectA: a.rect,
      });
    }
    for (const b of linesB) {
      if (!mapA.has(b.text)) {
        fallback.push({ kind: 'added', text: b.text, rectB: b.rect });
      }
    }
    return fallback;
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (linesA[i].text === linesB[j].text) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const chunks: TextDiffChunk[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (linesA[i].text === linesB[j].text) {
      chunks.push({
        kind: 'equal',
        text: linesA[i].text,
        rectA: linesA[i].rect,
        rectB: linesB[j].rect,
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      chunks.push({ kind: 'removed', text: linesA[i].text, rectA: linesA[i].rect });
      i++;
    } else {
      chunks.push({ kind: 'added', text: linesB[j].text, rectB: linesB[j].rect });
      j++;
    }
  }
  while (i < m) {
    chunks.push({ kind: 'removed', text: linesA[i].text, rectA: linesA[i].rect });
    i++;
  }
  while (j < n) {
    chunks.push({ kind: 'added', text: linesB[j].text, rectB: linesB[j].rect });
    j++;
  }
  return chunks;
}

/**
 * Connected-component clustering on a coarse boolean pixel-diff grid (`gridCols × gridRows`)
 * to extract clean visual-change bounding boxes (logos, charts, stamps, images, signatures).
 */
export function clusterVisualDiffRegions(
  gridMask: Uint8Array,
  gridCols: number,
  gridRows: number,
  maxRegions = 12
): DiffPercentRect[] {
  const visited = new Uint8Array(gridCols * gridRows);
  const rawRects: { x0: number; y0: number; x1: number; y1: number; cells: number }[] = [];

  const queueX = new Int16Array(gridCols * gridRows);
  const queueY = new Int16Array(gridCols * gridRows);

  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const idx = r * gridCols + c;
      if (!gridMask[idx] || visited[idx]) continue;

      let head = 0;
      let tail = 0;
      queueX[tail] = c;
      queueY[tail] = r;
      tail++;
      visited[idx] = 1;

      let minC = c;
      let maxC = c;
      let minR = r;
      let maxR = r;
      let cells = 0;

      while (head < tail) {
        const cx = queueX[head];
        const cy = queueY[head];
        head++;
        cells++;
        if (cx < minC) minC = cx;
        if (cx > maxC) maxC = cx;
        if (cy < minR) minR = cy;
        if (cy > maxR) maxR = cy;

        // 8-neighborhood with 1-cell dilation bridge so broken glyphs/strokes cluster cleanly
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || nx >= gridCols || ny < 0 || ny >= gridRows) continue;
            const nIdx = ny * gridCols + nx;
            if (gridMask[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              queueX[tail] = nx;
              queueY[tail] = ny;
              tail++;
            }
          }
        }
      }

      if (cells >= 2) {
        rawRects.push({ x0: minC, y0: minR, x1: maxC + 1, y1: maxR + 1, cells });
      }
    }
  }

  rawRects.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  return rawRects.slice(0, maxRegions).map((b) => ({
    xPercent: Number(Math.max(0, (b.x0 / gridCols) * 100 - 0.5).toFixed(2)),
    yPercent: Number(Math.max(0, (b.y0 / gridRows) * 100 - 0.5).toFixed(2)),
    widthPercent: Number(
      Math.min(100, ((b.x1 - b.x0) / gridCols) * 100 + 1).toFixed(2)
    ),
    heightPercent: Number(
      Math.min(100, ((b.y1 - b.y0) / gridRows) * 100 + 1).toFixed(2)
    ),
  }));
}

function rectsOverlapSubstantially(a: DiffPercentRect, b: DiffPercentRect): boolean {
  const ix0 = Math.max(a.xPercent, b.xPercent);
  const iy0 = Math.max(a.yPercent, b.yPercent);
  const ix1 = Math.min(a.xPercent + a.widthPercent, b.xPercent + b.widthPercent);
  const iy1 = Math.min(a.yPercent + a.heightPercent, b.yPercent + b.heightPercent);
  if (ix1 <= ix0 || iy1 <= iy0) return false;
  const inter = (ix1 - ix0) * (iy1 - iy0);
  const minArea = Math.max(0.5, Math.min(a.widthPercent * a.heightPercent, b.widthPercent * b.heightPercent));
  return inter / minArea >= 0.32;
}

function shareMeaningfulWordsOrProximity(a: TextDiffChunk, b: TextDiffChunk): boolean {
  if (a.rectA && b.rectB && Math.abs(a.rectA.yPercent - b.rectB.yPercent) <= 4.5) {
    return true;
  }
  const wordsA = new Set(
    a.text
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 3)
  );
  if (wordsA.size === 0) return false;
  let shared = 0;
  for (const w of b.text.toLowerCase().split(/\W+/)) {
    if (w.length >= 3 && wordsA.has(w)) shared++;
  }
  return shared >= 1;
}

/**
 * Pure builder converting a page's spatial line chunks + visual pixel regions into
 * clean, sequential numbered `DiffChangeItem` entries for the Change Navigator & Redline PDF.
 */
export function buildPageChangeItems(params: {
  pageIndex: number;
  chunks: TextDiffChunk[];
  visualRegions: DiffPercentRect[];
  startNumber: number;
}): { items: DiffChangeItem[]; nextNumber: number } {
  const { pageIndex, chunks, visualRegions } = params;
  const pageNumber = pageIndex + 1;
  let num = params.startNumber;
  const items: DiffChangeItem[] = [];
  const coveredRects: DiffPercentRect[] = [];

  let i = 0;
  while (i < chunks.length) {
    const cur = chunks[i];
    if (cur.kind === 'equal') {
      i++;
      continue;
    }

    // Collect contiguous block of removed/added chunks to pair modified clauses cleanly
    const blockStart = i;
    const removedBlock: TextDiffChunk[] = [];
    const addedBlock: TextDiffChunk[] = [];
    while (i < chunks.length && chunks[i].kind !== 'equal') {
      if (chunks[i].kind === 'removed') removedBlock.push(chunks[i]);
      else addedBlock.push(chunks[i]);
      i++;
    }

    const pairCount = Math.min(removedBlock.length, addedBlock.length);
    for (let k = 0; k < pairCount; k++) {
      const rem = removedBlock[k];
      const add = addedBlock[k];
      if (shareMeaningfulWordsOrProximity(rem, add)) {
        const id = `chg-p${pageNumber}-${num}`;
        rem.changeId = id;
        add.changeId = id;
        items.push({
          id,
          number: num++,
          pageIndex,
          pageNumber,
          kind: 'modified',
          beforeText: rem.text,
          afterText: add.text,
          wordTokens: computeInlineWordDiff(rem.text, add.text),
          rectA: rem.rectA,
          rectB: add.rectB,
        });
        if (rem.rectA) coveredRects.push(rem.rectA);
        if (add.rectB) coveredRects.push(add.rectB);
      } else {
        const idR = `chg-p${pageNumber}-${num}`;
        rem.changeId = idR;
        items.push({
          id: idR,
          number: num++,
          pageIndex,
          pageNumber,
          kind: 'removed',
          beforeText: rem.text,
          rectA: rem.rectA,
        });
        if (rem.rectA) coveredRects.push(rem.rectA);

        const idA = `chg-p${pageNumber}-${num}`;
        add.changeId = idA;
        items.push({
          id: idA,
          number: num++,
          pageIndex,
          pageNumber,
          kind: 'added',
          afterText: add.text,
          rectB: add.rectB,
        });
        if (add.rectB) coveredRects.push(add.rectB);
      }
    }

    for (let k = pairCount; k < removedBlock.length; k++) {
      const rem = removedBlock[k];
      const id = `chg-p${pageNumber}-${num}`;
      rem.changeId = id;
      items.push({
        id,
        number: num++,
        pageIndex,
        pageNumber,
        kind: 'removed',
        beforeText: rem.text,
        rectA: rem.rectA,
      });
      if (rem.rectA) coveredRects.push(rem.rectA);
    }

    for (let k = pairCount; k < addedBlock.length; k++) {
      const add = addedBlock[k];
      const id = `chg-p${pageNumber}-${num}`;
      add.changeId = id;
      items.push({
        id,
        number: num++,
        pageIndex,
        pageNumber,
        kind: 'added',
        afterText: add.text,
        rectB: add.rectB,
      });
      if (add.rectB) coveredRects.push(add.rectB);
    }

    void blockStart;
  }

  // Add non-text visual change cards (logos, charts, stamps, images, vector layout shifts)
  for (const vr of visualRegions) {
    const alreadyCovered = coveredRects.some((cr) => rectsOverlapSubstantially(cr, vr));
    if (alreadyCovered) continue;
    const id = `chg-p${pageNumber}-${num}`;
    items.push({
      id,
      number: num++,
      pageIndex,
      pageNumber,
      kind: 'visual',
      afterText: `Visual / graphic difference (${Math.round(vr.widthPercent)}% × ${Math.round(
        vr.heightPercent
      )}% region)`,
      rectA: vr,
      rectB: vr,
    });
  }

  return { items, nextNumber: num };
}

/**
 * Pure filter helper for the Change Navigator sidebar.
 */
export function filterDiffChanges(
  changes: DiffChangeItem[],
  kindFilter: 'all' | DiffChangeKind,
  query: string
): DiffChangeItem[] {
  const q = query.trim().toLowerCase();
  return changes.filter((c) => {
    if (kindFilter !== 'all' && c.kind !== kindFilter) return false;
    if (!q) return true;
    return (
      `#${c.number}`.includes(q) ||
      `p.${c.pageNumber}`.includes(q) ||
      `page ${c.pageNumber}`.includes(q) ||
      (c.beforeText || '').toLowerCase().includes(q) ||
      (c.afterText || '').toLowerCase().includes(q)
    );
  });
}

async function extractSpatialLines(
  proxy: PDFDocumentProxy,
  pageIdx: number
): Promise<SpatialPdfLine[]> {
  if (pageIdx >= proxy.numPages) return [];
  const spans = await extractPageSelectableSpans(proxy, pageIdx);
  const sorted = [...spans].sort((a, b) =>
    Math.abs(a.topPercent - b.topPercent) < 1.2
      ? a.leftPercent - b.leftPercent
      : a.topPercent - b.topPercent
  );

  const lines: SpatialPdfLine[] = [];
  let curY = -999;
  let curParts: string[] = [];
  let minX = 100;
  let maxX = 0;
  let minY = 100;
  let maxY = 0;

  const flush = () => {
    if (curParts.length === 0) return;
    const text = curParts.join(' ').replace(/\s+/g, ' ').trim();
    if (!text) return;
    lines.push({
      text,
      rect: {
        xPercent: Number(Math.max(0, minX - 0.4).toFixed(2)),
        yPercent: Number(Math.max(0, minY - 0.3).toFixed(2)),
        widthPercent: Number(Math.max(4, Math.min(100 - Math.max(0, minX - 0.4), maxX - minX + 0.8)).toFixed(2)),
        heightPercent: Number(Math.max(1.8, Math.min(20, maxY - minY + 0.6)).toFixed(2)),
      },
    });
  };

  for (const sp of sorted) {
    const t = sp.text.trim();
    if (!t) continue;
    const estW = Math.max(2, sp.widthPercent || Math.min(45, t.length * 0.8));
    const estH = Math.max(1.6, sp.heightPercent || 1.9);

    if (Math.abs(sp.topPercent - curY) > 1.25) {
      flush();
      curParts = [t];
      curY = sp.topPercent;
      minX = sp.leftPercent;
      maxX = sp.leftPercent + estW;
      minY = sp.topPercent;
      maxY = sp.topPercent + estH;
    } else {
      curParts.push(t);
      minX = Math.min(minX, sp.leftPercent);
      maxX = Math.max(maxX, sp.leftPercent + estW);
      minY = Math.min(minY, sp.topPercent);
      maxY = Math.max(maxY, sp.topPercent + estH);
    }
  }
  flush();
  return lines;
}

async function renderDiffCanvas(
  proxy: PDFDocumentProxy,
  pageIdx: number,
  targetWidth = 620
): Promise<{ canvas: HTMLCanvasElement; widthPt: number; heightPt: number; exists: boolean }> {
  const canvas = document.createElement('canvas');
  if (pageIdx >= proxy.numPages) {
    canvas.width = targetWidth;
    canvas.height = Math.round(targetWidth * 1.414);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return { canvas, widthPt: 595, heightPt: 842, exists: false };
  }

  const page = await proxy.getPage(pageIdx + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const scale = targetWidth / Math.max(1, vp1.width);
  const vp = page.getViewport({ scale });
  canvas.width = Math.max(1, Math.round(vp.width));
  canvas.height = Math.max(1, Math.round(vp.height));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return { canvas, widthPt: vp1.width, heightPt: vp1.height, exists: true };
}

/**
 * Full PDF Diff Studio v2 analyzer:
 * Computes spatial line LCS diff, inline word diffs, pixel heatmaps, visual change clusters,
 * and a unified numbered Change Navigator catalog across all pages.
 */
export async function compareTwoPdfDocumentsV2(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  onProgress?: (msg: string) => void
): Promise<PdfDiffStudioResult> {
  const proxyA = await openPdfForRendering(bytesA);
  const proxyB = await openPdfForRendering(bytesB);

  try {
    const maxPages = Math.max(proxyA.numPages, proxyB.numPages);
    const reports: PdfPageDiffReport[] = [];
    const allChanges: DiffChangeItem[] = [];
    let nextChangeNum = 1;

    for (let p = 0; p < maxPages; p++) {
      onProgress?.(`Analyzing Page ${p + 1} of ${maxPages} (spatial clauses + pixel regions)…`);

      const [linesA, linesB, rendA, rendB] = await Promise.all([
        extractSpatialLines(proxyA, p),
        extractSpatialLines(proxyB, p),
        renderDiffCanvas(proxyA, p, 620),
        renderDiffCanvas(proxyB, p, 620),
      ]);

      const chunks = computeSpatialLineLcsDiff(linesA, linesB);

      const w = Math.max(rendA.canvas.width, rendB.canvas.width);
      const h = Math.max(rendA.canvas.height, rendB.canvas.height);

      const normalizeCanvas = (src: HTMLCanvasElement) => {
        if (src.width === w && src.height === h) return src;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const cx = c.getContext('2d')!;
        cx.fillStyle = '#ffffff';
        cx.fillRect(0, 0, w, h);
        cx.drawImage(src, 0, 0);
        return c;
      };

      const normA = normalizeCanvas(rendA.canvas);
      const normB = normalizeCanvas(rendB.canvas);
      const dataA = normA.getContext('2d')!.getImageData(0, 0, w, h).data;
      const dataB = normB.getContext('2d')!.getImageData(0, 0, w, h).data;

      const heatCanvas = document.createElement('canvas');
      heatCanvas.width = w;
      heatCanvas.height = h;
      const hCtx = heatCanvas.getContext('2d')!;
      const heatImg = hCtx.createImageData(w, h);
      const hd = heatImg.data;

      // Coarse 48x64 grid for connected-component visual diff clustering
      const gridCols = 48;
      const gridRows = 64;
      const gridHits = new Uint16Array(gridCols * gridRows);

      let diffPixels = 0;
      const totalPixels = w * h;

      for (let y = 0; y < h; y++) {
        const gr = Math.min(gridRows - 1, Math.floor((y / h) * gridRows));
        for (let x = 0; x < w; x++) {
          const idx = y * w + x;
          const off = idx * 4;
          const delta =
            Math.abs(dataA[off] - dataB[off]) +
            Math.abs(dataA[off + 1] - dataB[off + 1]) +
            Math.abs(dataA[off + 2] - dataB[off + 2]);

          if (delta > 52) {
            diffPixels++;
            const gc = Math.min(gridCols - 1, Math.floor((x / w) * gridCols));
            gridHits[gr * gridCols + gc]++;
            hd[off] = 239;
            hd[off + 1] = 68;
            hd[off + 2] = 68;
            hd[off + 3] = 255;
          } else {
            const gray = Math.round(0.35 * ((dataA[off] + dataB[off]) * 0.5) + 165);
            hd[off] = Math.min(255, gray);
            hd[off + 1] = Math.min(255, gray);
            hd[off + 2] = Math.min(255, gray);
            hd[off + 3] = 255;
          }
        }
      }

      hCtx.putImageData(heatImg, 0, 0);
      const pixelDiffPercent = Math.round((diffPixels / Math.max(1, totalPixels)) * 1000) / 10;

      const cellArea = Math.max(1, (w / gridCols) * (h / gridRows));
      const minCellHits = Math.max(3, Math.floor(cellArea * 0.04));
      const gridMask = new Uint8Array(gridCols * gridRows);
      for (let i = 0; i < gridHits.length; i++) {
        if (gridHits[i] >= minCellHits) gridMask[i] = 1;
      }
      const visualRegions = clusterVisualDiffRegions(gridMask, gridCols, gridRows);

      const { items: pageChanges, nextNumber } = buildPageChangeItems({
        pageIndex: p,
        chunks,
        visualRegions,
        startNumber: nextChangeNum,
      });
      nextChangeNum = nextNumber;
      allChanges.push(...pageChanges);

      const addedCount = pageChanges.filter((c) => c.kind === 'added').length;
      const removedCount = pageChanges.filter((c) => c.kind === 'removed').length;
      const modifiedCount = pageChanges.filter((c) => c.kind === 'modified').length;
      const visualRegionCount = pageChanges.filter((c) => c.kind === 'visual').length;

      reports.push({
        pageNumber: p + 1,
        pageIndex: p,
        addedCount,
        removedCount,
        modifiedCount,
        visualRegionCount,
        pixelDiffPercent,
        chunks,
        changes: pageChanges,
        leftImgUrl: normA.toDataURL('image/jpeg', 0.88),
        rightImgUrl: normB.toDataURL('image/jpeg', 0.88),
        heatmapImgUrl: heatCanvas.toDataURL('image/png'),
        pageWidthPt: rendB.exists ? rendB.widthPt : rendA.widthPt,
        pageHeightPt: rendB.exists ? rendB.heightPt : rendA.heightPt,
        hasPageA: rendA.exists,
        hasPageB: rendB.exists,
      });
    }

    const changedPages = reports.filter(
      (r) => (r.changes?.length || 0) > 0 || r.pixelDiffPercent > 0.05
    ).length;

    return {
      reports,
      changes: allChanges,
      summary: {
        totalPages: reports.length,
        changedPages,
        totalChanges: allChanges.length,
        addedCount: allChanges.filter((c) => c.kind === 'added').length,
        removedCount: allChanges.filter((c) => c.kind === 'removed').length,
        modifiedCount: allChanges.filter((c) => c.kind === 'modified').length,
        visualCount: allChanges.filter((c) => c.kind === 'visual').length,
      },
    };
  } finally {
    await proxyA.destroy().catch(() => {});
    await proxyB.destroy().catch(() => {});
  }
}

/**
 * Generates a realistic multi-page revised counterparty PDF from Document A so users can
 * test Synced Dual-Scroll, Change Navigator, Curtain Wipe & Redline PDF Export in 1 click!
 */
export async function generateSampleRevisedPdfV2(sourceBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  // Revision 1 on Page 1: Counterparty Addendum Box
  const p0 = doc.getPage(0);
  const b0 = p0.getCropBox() ?? p0.getMediaBox();
  p0.drawRectangle({
    x: b0.x + 38,
    y: b0.y + 42,
    width: Math.min(460, b0.width - 76),
    height: 64,
    color: rgb(1, 0.97, 0.92),
    borderColor: rgb(0.86, 0.32, 0.14),
    borderWidth: 1.2,
  });
  p0.drawText('REVISED COUNTERPARTY ADDENDUM (REV 2.1)', {
    x: b0.x + 48,
    y: b0.y + 86,
    size: 10,
    font: fontBold,
    color: rgb(0.75, 0.2, 0.08),
  });
  p0.drawText('Amended Payment Net-45 days; Liability Cap updated to $250,000 USD.', {
    x: b0.x + 48,
    y: b0.y + 68,
    size: 9.5,
    font: fontReg,
    color: rgb(0.12, 0.16, 0.22),
  });
  p0.drawText('Effective Date extended through 2027-12-31 per mutual legal review.', {
    x: b0.x + 48,
    y: b0.y + 52,
    size: 9,
    font: fontReg,
    color: rgb(0.25, 0.3, 0.38),
  });

  // Revision 2 on Page 3 (if document has >= 3 pages): Billing & SLA Clause Amendment
  if (doc.getPageCount() >= 3) {
    const p2 = doc.getPage(2);
    const b2 = p2.getCropBox() ?? p2.getMediaBox();
    p2.drawRectangle({
      x: b2.x + 40,
      y: b2.y + 92,
      width: Math.min(440, b2.width - 80),
      height: 54,
      color: rgb(0.93, 0.98, 0.96),
      borderColor: rgb(0.08, 0.56, 0.42),
      borderWidth: 1.2,
    });
    p2.drawText('SECTION 2 AMENDMENT — ESCROW & DATA RESIDENCY', {
      x: b2.x + 50,
      y: b2.y + 128,
      size: 9.5,
      font: fontBold,
      color: rgb(0.05, 0.44, 0.33),
    });
    p2.drawText('All invoice attachments must include ZUGFeRD XML & SHA-256 verification hash.', {
      x: b2.x + 50,
      y: b2.y + 109,
      size: 9,
      font: fontReg,
      color: rgb(0.12, 0.16, 0.22),
    });
  }

  return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 2. Exportable Redline Comparison PDF Generator (Summary + Annotated Pages)
 * ========================================================================== */
function sanitizeWinAnsiFallback(input: string): string {
  const map: Record<string, string> = {
    ğ: 'g', Ğ: 'G', ş: 's', Ş: 'S', ı: 'i', İ: 'I',
    '—': '-', '–': '-', '“': '"', '”': '"', '‘': "'", '’': "'", '•': '*', '₺': 'TL',
  };
  let out = '';
  for (const ch of input) {
    if (map[ch] !== undefined) {
      out += map[ch];
      continue;
    }
    const c = ch.charCodeAt(0);
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) out += ch;
  }
  return out;
}

function dataUrlToJpegOrPngBytes(dataUrl: string): { bytes: Uint8Array; isPng: boolean } | null {
  const parts = dataUrl.split(',');
  if (parts.length < 2) return null;
  const isPng = parts[0].includes('image/png');
  const bin = atob(parts[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, isPng };
}

const CHANGE_COLORS: Record<DiffChangeKind, [number, number, number]> = {
  added: [0.06, 0.62, 0.44],
  removed: [0.85, 0.22, 0.34],
  modified: [0.86, 0.48, 0.08],
  visual: [0.22, 0.48, 0.88],
};

export interface RedlinePdfExportOptions {
  docAName: string;
  docBName: string;
  bytesA: Uint8Array;
  bytesB: Uint8Array;
  reports: PdfPageDiffReport[];
  changes: DiffChangeItem[];
  layout: RedlineExportLayout;
  onlyChangedPages?: boolean;
  includeSummaryCover?: boolean;
  vaultFonts?: VaultFontEntry[];
  customFontBytes?: Uint8Array | null;
}

/**
 * Generates an archival, standalone Redline Comparison `.PDF` locally via `pdf-lib`:
 * - Optional Executive Diff Summary & Numbered Change Log cover pages
 * - Layout `'annotated-revised'`: Real lossless vector Revised (B) pages stamped with
 *   color-coded diff highlight callouts, numbered `#N` badges, and ISO `/Subtype /Text` popup notes!
 * - Layout `'side-by-side-spread'`: Landscape A4 Side-by-Side Comparison Spreads (Original A vs Revised B)
 *   with callout boxes and numbered `#N` badges on both sides!
 */
export async function buildExportableRedlinePdf(
  opts: RedlinePdfExportOptions
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  outDoc.setTitle(`Redline Diff — ${opts.docAName} vs ${opts.docBName}`);
  outDoc.setCreator('pullMyDesk Diff Studio v2');
  outDoc.setCreationDate(new Date());

  const stdReg = await outDoc.embedFont(StandardFonts.Helvetica);
  const stdBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

  // Optional Unicode CIDFont embedding for Turkish / German / Cyrillic / Greek change logs
  let unicodeFont: PDFFont | null = null;
  const anyUnicode =
    hasNonWinAnsiChars(opts.docAName) ||
    hasNonWinAnsiChars(opts.docBName) ||
    opts.changes.some(
      (c) => hasNonWinAnsiChars(c.beforeText || '') || hasNonWinAnsiChars(c.afterText || '')
    );

  let fontBytes: Uint8Array | null = opts.customFontBytes ?? null;
  if (!fontBytes && anyUnicode && opts.vaultFonts?.length) {
    const resolved = await resolveVaultFontBytesById(opts.vaultFonts[0].id, opts.vaultFonts);
    if (resolved) fontBytes = resolved.bytes;
  }
  if (fontBytes && fontBytes.byteLength > 12) {
    try {
      const fontkit = await getPdfLibFontkit();
      outDoc.registerFontkit(fontkit);
      unicodeFont = await outDoc.embedFont(fontBytes, { subset: true });
    } catch {
      unicodeFont = null;
    }
  }

  const pickText = (raw: string, preferBold = false): { font: PDFFont; text: string } => {
    const clean = raw.replace(/\r?\n/g, ' ').trim();
    if (unicodeFont && canPdfFontEncodeText(unicodeFont, clean)) {
      return { font: unicodeFont, text: clean };
    }
    return { font: preferBold ? stdBold : stdReg, text: sanitizeWinAnsiFallback(clean) };
  };

  // --- 1. Executive Diff Summary & Change Log Cover Sheet(s) ---
  if (opts.includeSummaryCover !== false) {
    let cover = outDoc.addPage([595.28, 841.89]); // Portrait A4
    const cw = 595.28;
    const ch = 841.89;

    // Header band (solid pastel slate)
    cover.drawRectangle({
      x: 0,
      y: ch - 86,
      width: cw,
      height: 86,
      color: rgb(0.94, 0.95, 0.99),
    });
    cover.drawLine({
      start: { x: 0, y: ch - 86 },
      end: { x: cw, y: ch - 86 },
      thickness: 1.2,
      color: rgb(0.76, 0.8, 0.92),
    });

    const titlePair = pickText('PDF REDLINE COMPARISON REPORT', true);
    cover.drawText(titlePair.text, {
      x: 38,
      y: ch - 40,
      size: 16,
      font: titlePair.font,
      color: rgb(0.14, 0.16, 0.28),
    });

    const metaStr = `Original (A): ${opts.docAName}   vs.   Revised (B): ${opts.docBName}   |   ${new Date()
      .toISOString()
      .slice(0, 16)
      .replace('T', ' ')}`;
    const metaPair = pickText(metaStr.slice(0, 110));
    cover.drawText(metaPair.text, {
      x: 38,
      y: ch - 64,
      size: 8.5,
      font: metaPair.font,
      color: rgb(0.32, 0.36, 0.48),
    });

    // KPI Summary Boxes
    const added = opts.changes.filter((c) => c.kind === 'added').length;
    const removed = opts.changes.filter((c) => c.kind === 'removed').length;
    const modified = opts.changes.filter((c) => c.kind === 'modified').length;
    const visual = opts.changes.filter((c) => c.kind === 'visual').length;
    const kpis: Array<{ label: string; value: string; color: [number, number, number] }> = [
      { label: 'TOTAL CHANGES', value: String(opts.changes.length), color: [0.25, 0.32, 0.65] },
      { label: 'ADDED', value: `+${added}`, color: CHANGE_COLORS.added },
      { label: 'REMOVED', value: `-${removed}`, color: CHANGE_COLORS.removed },
      { label: 'MODIFIED', value: `~${modified}`, color: CHANGE_COLORS.modified },
      { label: 'VISUAL', value: String(visual), color: CHANGE_COLORS.visual },
    ];
    const cardW = (cw - 76 - 4 * 8) / 5;
    kpis.forEach((k, idx) => {
      const kx = 38 + idx * (cardW + 8);
      const ky = ch - 148;
      cover.drawRectangle({
        x: kx,
        y: ky,
        width: cardW,
        height: 46,
        color: rgb(0.98, 0.98, 0.995),
        borderColor: rgb(k.color[0], k.color[1], k.color[2]),
        borderWidth: 1,
      });
      cover.drawText(k.label, {
        x: kx + 8,
        y: ky + 30,
        size: 6.5,
        font: stdBold,
        color: rgb(0.42, 0.45, 0.54),
      });
      cover.drawText(k.value, {
        x: kx + 8,
        y: ky + 10,
        size: 14,
        font: stdBold,
        color: rgb(k.color[0], k.color[1], k.color[2]),
      });
    });

    // Change Log Table
    let curY = ch - 178;
    cover.drawText('NUMBERED CHANGE LOG', {
      x: 38,
      y: curY,
      size: 10,
      font: stdBold,
      color: rgb(0.18, 0.22, 0.32),
    });
    curY -= 16;

    if (opts.changes.length === 0) {
      cover.drawText('No text or visual differences detected between Document A and Document B.', {
        x: 38,
        y: curY - 6,
        size: 10,
        font: stdReg,
        color: rgb(0.22, 0.52, 0.38),
      });
    } else {
      for (const chg of opts.changes) {
        if (curY < 64) {
          cover = outDoc.addPage([cw, ch]);
          curY = ch - 48;
        }
        const col = CHANGE_COLORS[chg.kind];
        const rowH = chg.kind === 'modified' ? 32 : 22;

        cover.drawRectangle({
          x: 38,
          y: curY - rowH + 6,
          width: cw - 76,
          height: rowH,
          color: rgb(0.985, 0.988, 0.995),
          borderColor: rgb(0.86, 0.88, 0.93),
          borderWidth: 0.6,
        });
        cover.drawRectangle({
          x: 38,
          y: curY - rowH + 6,
          width: 4,
          height: rowH,
          color: rgb(col[0], col[1], col[2]),
        });

        cover.drawText(`#${chg.number}  P.${chg.pageNumber}  [${chg.kind.toUpperCase()}]`, {
          x: 48,
          y: curY - 5,
          size: 7.5,
          font: stdBold,
          color: rgb(col[0], col[1], col[2]),
        });

        if (chg.kind === 'modified') {
          const bPair = pickText(`- ${(chg.beforeText || '').slice(0, 88)}`);
          const aPair = pickText(`+ ${(chg.afterText || '').slice(0, 88)}`);
          cover.drawText(bPair.text, {
            x: 162,
            y: curY - 5,
            size: 7.8,
            font: bPair.font,
            color: rgb(0.7, 0.16, 0.26),
          });
          cover.drawText(aPair.text, {
            x: 162,
            y: curY - 17,
            size: 7.8,
            font: aPair.font,
            color: rgb(0.05, 0.48, 0.34),
          });
        } else {
          const rawLine =
            chg.kind === 'removed'
              ? `- ${(chg.beforeText || '').slice(0, 92)}`
              : `+ ${(chg.afterText || '').slice(0, 92)}`;
          const pair = pickText(rawLine);
          cover.drawText(pair.text, {
            x: 162,
            y: curY - 6,
            size: 8,
            font: pair.font,
            color: rgb(0.14, 0.18, 0.26),
          });
        }

        curY -= rowH + 5;
      }
    }
  }

  // --- 2. Annotated Redline Pages ---
  const targetReports = opts.onlyChangedPages
    ? opts.reports.filter((r) => (r.changes?.length || 0) > 0 || r.pixelDiffPercent > 0.05)
    : opts.reports;
  const pagesToEmit = targetReports.length > 0 ? targetReports : opts.reports;

  if (opts.layout === 'annotated-revised') {
    const srcB = await PDFDocument.load(opts.bytesB, { ignoreEncryption: true });
    const srcA = await PDFDocument.load(opts.bytesA, { ignoreEncryption: true });

    for (const rep of pagesToEmit) {
      const pIdx = rep.pageIndex ?? rep.pageNumber - 1;
      const fromB = pIdx < srcB.getPageCount();
      const donor = fromB ? srcB : srcA;
      const safeIdx = Math.min(donor.getPageCount() - 1, Math.max(0, pIdx));
      const [copied] = await outDoc.copyPages(donor, [safeIdx]);
      const page = outDoc.addPage(copied);
      const { width: pw, height: ph } = page.getSize();

      const pageChanges = rep.changes || [];
      for (const chg of pageChanges) {
        const rect = (fromB ? chg.rectB : chg.rectA) || chg.rectB || chg.rectA;
        if (!rect) continue;
        const col = CHANGE_COLORS[chg.kind];
        const rx = (rect.xPercent / 100) * pw;
        const rw = Math.max(12, (rect.widthPercent / 100) * pw);
        const rh = Math.max(10, (rect.heightPercent / 100) * ph);
        const ry = Math.max(4, ph - (rect.yPercent / 100) * ph - rh);

        page.drawRectangle({
          x: rx,
          y: ry,
          width: rw,
          height: rh,
          color: rgb(col[0], col[1], col[2]),
          opacity: 0.16,
          borderColor: rgb(col[0], col[1], col[2]),
          borderWidth: 1.1,
          borderOpacity: 0.85,
        });

        // Numbered pin badge
        const pinX = Math.max(10, rx - 10);
        const pinY = Math.min(ph - 12, ry + rh);
        page.drawCircle({
          x: pinX,
          y: pinY,
          size: 7.5,
          color: rgb(col[0], col[1], col[2]),
        });
        const label = String(chg.number);
        const lw = stdBold.widthOfTextAtSize(label, 6.5);
        page.drawText(label, {
          x: pinX - lw / 2,
          y: pinY - 2.3,
          size: 6.5,
          font: stdBold,
          color: rgb(1, 1, 1),
        });

        // Standard interactive PDF Popup Text Annotation (`/Subtype /Text`)
        const noteText =
          chg.kind === 'modified'
            ? `Change #${chg.number} (Modified)\nRemoved: ${chg.beforeText || ''}\nAdded: ${chg.afterText || ''}`
            : `Change #${chg.number} (${chg.kind})\n${chg.afterText || chg.beforeText || ''}`;

        const annotDict = outDoc.context.obj({
          Type: 'Annot',
          Subtype: 'Text',
          Name: 'Comment',
          Open: false,
          Rect: [pinX - 8, pinY - 8, pinX + 8, pinY + 8],
          T: PDFHexString.fromText(`Redline #${chg.number}`),
          Contents: PDFHexString.fromText(noteText),
          C: [col[0], col[1], col[2]],
          F: 4,
        });
        const annotRef = outDoc.context.register(annotDict);
        let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
        if (!annots) {
          annots = outDoc.context.obj([]);
          page.node.set(PDFName.of('Annots'), annots);
        }
        annots.push(annotRef);
      }
    }
  } else {
    // Layout 2: Landscape A4 Side-by-Side Redline Comparison Spreads
    const sw = 841.89;
    const sh = 595.28;
    const margin = 24;
    const headerH = 34;
    const gap = 16;
    const slotW = (sw - margin * 2 - gap) / 2;
    const slotH = sh - margin * 2 - headerH;

    for (const rep of pagesToEmit) {
      const spread = outDoc.addPage([sw, sh]);
      spread.drawRectangle({
        x: 0,
        y: sh - headerH,
        width: sw,
        height: headerH,
        color: rgb(0.95, 0.96, 0.99),
      });
      const headPair = pickText(
        `Page ${rep.pageNumber} — Original (A) vs. Revised (B)  |  ${rep.changes?.length || 0} change(s) · ${rep.pixelDiffPercent}% visual delta`,
        true
      );
      spread.drawText(headPair.text, {
        x: margin,
        y: sh - 22,
        size: 9.5,
        font: headPair.font,
        color: rgb(0.16, 0.2, 0.3),
      });

      const leftRaw = dataUrlToJpegOrPngBytes(rep.leftImgUrl);
      const rightRaw = dataUrlToJpegOrPngBytes(rep.rightImgUrl);

      const drawPane = async (
        raw: { bytes: Uint8Array; isPng: boolean } | null,
        x0: number,
        side: 'A' | 'B'
      ) => {
        spread.drawRectangle({
          x: x0,
          y: margin,
          width: slotW,
          height: slotH,
          color: rgb(1, 1, 1),
          borderColor: rgb(0.82, 0.85, 0.91),
          borderWidth: 0.8,
        });
        if (!raw) return;
        const img = raw.isPng ? await outDoc.embedPng(raw.bytes) : await outDoc.embedJpg(raw.bytes);
        const aspect = img.width / Math.max(1, img.height);
        let dw = slotW - 8;
        let dh = dw / aspect;
        if (dh > slotH - 8) {
          dh = slotH - 8;
          dw = dh * aspect;
        }
        const dx = x0 + (slotW - dw) / 2;
        const dy = margin + (slotH - dh) / 2;
        spread.drawImage(img, { x: dx, y: dy, width: dw, height: dh });

        for (const chg of rep.changes || []) {
          const rect = side === 'A' ? chg.rectA : chg.rectB;
          if (!rect) continue;
          const col = CHANGE_COLORS[chg.kind];
          const rx = dx + (rect.xPercent / 100) * dw;
          const rw = Math.max(8, (rect.widthPercent / 100) * dw);
          const rh = Math.max(7, (rect.heightPercent / 100) * dh);
          const ry = dy + dh - (rect.yPercent / 100) * dh - rh;
          spread.drawRectangle({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            color: rgb(col[0], col[1], col[2]),
            opacity: 0.18,
            borderColor: rgb(col[0], col[1], col[2]),
            borderWidth: 0.9,
          });
        }
      };

      await drawPane(leftRaw, margin, 'A');
      await drawPane(rightRaw, margin + slotW + gap, 'B');
    }
  }

  return outDoc.save({ useObjectStreams: true });
}

/**
 * Exports all detected changes across the document into a clean UTF-8 BOM CSV file.
 */
export function exportDiffChangeLogCsv(
  changes: DiffChangeItem[],
  docAName: string,
  docBName: string
): string {
  const esc = (s: string) => `"${(s || '').replace(/"/g, '""')}"`;
  const rows = [
    ['Change #', 'Page', 'Type', 'Original (A)', 'Revised (B)', 'Doc A', 'Doc B'].join(','),
    ...changes.map((c) =>
      [
        `#${c.number}`,
        String(c.pageNumber),
        c.kind.toUpperCase(),
        esc(c.beforeText || ''),
        esc(c.afterText || ''),
        esc(docAName),
        esc(docBName),
      ].join(',')
    ),
  ];
  return '\uFEFF' + rows.join('\r\n');
}
