import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFRef,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  DynamicStampOptions,
  PdfBookmarkEntry,
  PdfPageDiffReport,
  PdfSearchMatch,
  StickyNoteComment,
  TextDiffChunk,
} from '../types/pdf';
import { extractPageSelectableSpans, openPdfForRendering } from './pdfEngine';

/* ============================================================================
 * 1. Cross-Page Full-Text Search Engine (`Ctrl+F`)
 * ========================================================================== */
export async function searchAcrossPdfDocument(
  pdfProxy: PDFDocumentProxy,
  rawQuery: string,
  caseSensitive = false
): Promise<PdfSearchMatch[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: PdfSearchMatch[] = [];

  for (let p = 0; p < pdfProxy.numPages; p++) {
    const spans = await extractPageSelectableSpans(pdfProxy, p);
    for (const sp of spans) {
      if (!sp.text) continue;
      const hay = caseSensitive ? sp.text : sp.text.toLowerCase();
      let fromIdx = 0;

      while (fromIdx <= hay.length - needle.length) {
        const hit = hay.indexOf(needle, fromIdx);
        if (hit < 0) break;

        const totalChars = Math.max(1, sp.text.length);
        const startRatio = hit / totalChars;
        const lenRatio = Math.min(1 - startRatio, needle.length / totalChars);

        const snippetStart = Math.max(0, hit - 24);
        const snippetEnd = Math.min(sp.text.length, hit + needle.length + 28);
        const prefix = snippetStart > 0 ? '…' : '';
        const suffix = snippetEnd < sp.text.length ? '…' : '';
        const snippet = `${prefix}${sp.text.slice(snippetStart, snippetEnd)}${suffix}`;

        matches.push({
          id: `${p}-${matches.length}`,
          pageIndex: p,
          snippet,
          leftPercent: sp.leftPercent + sp.widthPercent * startRatio,
          topPercent: sp.topPercent,
          widthPercent: Math.max(1.2, sp.widthPercent * lenRatio),
          heightPercent: Math.max(1.4, sp.heightPercent || 1.8),
        });

        fromIdx = hit + Math.max(1, needle.length);
      }
    }
  }

  return matches;
}

/* ============================================================================
 * 2. PDF Bookmarks / Table of Contents (`/Outlines`) Reader & Writer
 * ========================================================================== */
interface RawPdfJsOutlineItem {
  title?: string;
  dest?: string | unknown[] | null;
  items?: RawPdfJsOutlineItem[];
}

export async function readPdfBookmarks(
  pdfProxy: PDFDocumentProxy
): Promise<PdfBookmarkEntry[]> {
  try {
    const rawOutline = (await pdfProxy.getOutline()) as RawPdfJsOutlineItem[] | null;
    if (!rawOutline || rawOutline.length === 0) return [];

    const flat: PdfBookmarkEntry[] = [];

    const walk = async (nodes: RawPdfJsOutlineItem[], level: number) => {
      for (const node of nodes) {
        let pageIdx = 0;
        try {
          let destArray: unknown[] | null = null;
          if (typeof node.dest === 'string') {
            destArray = await pdfProxy.getDestination(node.dest);
          } else if (Array.isArray(node.dest)) {
            destArray = node.dest;
          }
          if (destArray && destArray[0] && typeof destArray[0] === 'object') {
            pageIdx = await pdfProxy.getPageIndex(destArray[0] as never);
          }
        } catch {
          pageIdx = 0;
        }

        flat.push({
          id: crypto.randomUUID(),
          title: (node.title || 'Untitled Section').trim(),
          pageIndex: Math.max(0, Math.min(pdfProxy.numPages - 1, pageIdx)),
          level: Math.min(2, level),
        });

        if (Array.isArray(node.items) && node.items.length > 0) {
          await walk(node.items, level + 1);
        }
      }
    };

    await walk(rawOutline, 0);
    return flat;
  } catch {
    return [];
  }
}

interface TreeBookmarkNode {
  entry: PdfBookmarkEntry;
  children: TreeBookmarkNode[];
  ref?: PDFRef;
  dict?: PDFDict;
}

export async function writePdfBookmarksToBytes(
  sourceBytes: Uint8Array,
  entries: PdfBookmarkEntry[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  if (entries.length === 0) {
    doc.catalog.delete(PDFName.of('Outlines'));
    return doc.save({ useObjectStreams: true });
  }

  // Build hierarchical tree from flat `level` (0, 1, 2)
  const roots: TreeBookmarkNode[] = [];
  const stack: TreeBookmarkNode[] = [];

  for (const entry of entries) {
    const clampedLevel = Math.max(0, Math.min(2, entry.level));
    const node: TreeBookmarkNode = { entry, children: [] };

    while (stack.length > 0 && stack[stack.length - 1].entry.level >= clampedLevel) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  const outlinesRootDict = doc.context.obj({ Type: 'Outlines' });
  const outlinesRootRef = doc.context.register(outlinesRootDict);

  const countDescendants = (nodes: TreeBookmarkNode[]): number =>
    nodes.reduce((acc, n) => acc + 1 + countDescendants(n.children), 0);

  const registerLevel = (siblings: TreeBookmarkNode[], parentRef: PDFRef) => {
    for (const node of siblings) {
      const targetPage =
        pages[Math.max(0, Math.min(pages.length - 1, node.entry.pageIndex))] || pages[0];
      const destArr = doc.context.obj([
        targetPage.ref,
        PDFName.of('XYZ'),
        PDFNull,
        PDFNull,
        PDFNull,
      ]);

      const d = doc.context.obj({
        Title: PDFHexString.fromText(node.entry.title || 'Bookmark'),
        Parent: parentRef,
        Dest: destArr,
      });
      node.dict = d;
      node.ref = doc.context.register(d);
    }

    for (let i = 0; i < siblings.length; i++) {
      const cur = siblings[i];
      if (!cur.dict || !cur.ref) continue;
      if (i > 0 && siblings[i - 1].ref) {
        cur.dict.set(PDFName.of('Prev'), siblings[i - 1].ref!);
      }
      if (i < siblings.length - 1 && siblings[i + 1].ref) {
        cur.dict.set(PDFName.of('Next'), siblings[i + 1].ref!);
      }

      if (cur.children.length > 0) {
        registerLevel(cur.children, cur.ref);
        cur.dict.set(PDFName.of('First'), cur.children[0].ref!);
        cur.dict.set(PDFName.of('Last'), cur.children[cur.children.length - 1].ref!);
        cur.dict.set(PDFName.of('Count'), PDFNumber.of(countDescendants(cur.children)));
      }
    }
  };

  registerLevel(roots, outlinesRootRef);
  outlinesRootDict.set(PDFName.of('First'), roots[0].ref!);
  outlinesRootDict.set(PDFName.of('Last'), roots[roots.length - 1].ref!);
  outlinesRootDict.set(PDFName.of('Count'), PDFNumber.of(countDescendants(roots)));

  doc.catalog.set(PDFName.of('Outlines'), outlinesRootRef);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));

  return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 3. Sticky-Note Comments Embedder (ISO `/Subtype /Text` + Callout Pin)
 * ========================================================================== */
const NOTE_RGB: Record<StickyNoteComment['color'], [number, number, number]> = {
  yellow: [0.98, 0.78, 0.08],
  blue: [0.15, 0.52, 0.96],
  emerald: [0.06, 0.72, 0.5],
  rose: [0.94, 0.27, 0.44],
};

export async function burnStickyNotesIntoPdf(
  sourceBytes: Uint8Array,
  notes: StickyNoteComment[]
): Promise<Uint8Array> {
  if (notes.length === 0) return sourceBytes;
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();

  notes.forEach((note, idx) => {
    const page = pages[Math.max(0, Math.min(pages.length - 1, note.pageIndex))];
    if (!page) return;
    const box = page.getCropBox() ?? page.getMediaBox();
    const px = box.x + (note.xPercent / 100) * box.width;
    const py = box.y + box.height - (note.yPercent / 100) * box.height - 18;
    const [r, g, b] = NOTE_RGB[note.color] || NOTE_RGB.yellow;

    // Draw compact visual numbered badge on page
    page.drawCircle({
      x: px + 9,
      y: py + 9,
      size: 9,
      color: rgb(r, g, b),
      borderColor: rgb(0.1, 0.12, 0.16),
      borderWidth: 0.9,
    });
    const numLabel = String(idx + 1);
    const tw = fontBold.widthOfTextAtSize(numLabel, 8.5);
    page.drawText(numLabel, {
      x: px + 9 - tw / 2,
      y: py + 6,
      size: 8.5,
      font: fontBold,
      color: rgb(0.06, 0.09, 0.16),
    });

    // Register standard interactive PDF Popup Text Annotation (`/Subtype /Text`)
    const annotDict = doc.context.obj({
      Type: 'Annot',
      Subtype: 'Text',
      Name: 'Comment',
      Open: false,
      Rect: [px, py, px + 18, py + 18],
      T: PDFHexString.fromText(note.author || 'Reviewer'),
      Contents: PDFHexString.fromText(note.text || ''),
      C: [r, g, b],
      F: 4, // Print
    });
    const annotRef = doc.context.register(annotDict);
    let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) {
      annots = doc.context.obj([]);
      page.node.set(PDFName.of('Annots'), annots);
    }
    annots.push(annotRef);
  });

  return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 4. Dynamic Business Rubber Stamp Renderer (Retina Transparent PNG)
 * ========================================================================== */
const STAMP_THEMES: Record<
  DynamicStampOptions['colorScheme'],
  { border: string; text: string; bg: string }
> = {
  emerald: { border: '#059669', text: '#047857', bg: 'rgba(236, 253, 245, 0.90)' },
  crimson: { border: '#dc2626', text: '#b91c1c', bg: 'rgba(254, 242, 242, 0.90)' },
  cobalt: { border: '#2563eb', text: '#1d4ed8', bg: 'rgba(239, 246, 255, 0.90)' },
  violet: { border: '#7c3aed', text: '#6d28d9', bg: 'rgba(245, 243, 255, 0.90)' },
};

export function renderDynamicStampDataUrl(opts: DynamicStampOptions): {
  dataUrl: string;
  aspectRatio: number;
  label: string;
} {
  const title = (
    opts.preset === 'CUSTOM' ? opts.customTitle || 'APPROVED' : opts.preset
  )
    .trim()
    .toUpperCase();

  const datePart = opts.includeDate ? new Date().toISOString().slice(0, 10) : '';
  const subParts = [opts.subtitleName.trim(), datePart].filter(Boolean);
  const subLine = subParts.join('  •  ');

  const w = 680;
  const h = subLine ? 220 : 175;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const palette = STAMP_THEMES[opts.colorScheme];

  const drawRoundRect = (x: number, y: number, rw: number, rh: number, rad: number) => {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + rw - rad, y);
    ctx.quadraticCurveTo(x + rw, y, x + rw, y + rad);
    ctx.lineTo(x + rw, y + rh - rad);
    ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rad, y + rh);
    ctx.lineTo(x + rad, y + rh);
    ctx.quadraticCurveTo(x, y + rh, x, y + rh - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  };

  // Outer rubber-stamp frame
  drawRoundRect(10, 10, w - 20, h - 20, 22);
  ctx.fillStyle = palette.bg;
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  // Inner hairline frame
  drawRoundRect(24, 24, w - 48, h - 48, 14);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  // Main Stamp Title
  ctx.fillStyle = palette.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = Math.min(68, Math.floor((w - 96) / Math.max(5, title.length * 0.65)));
  ctx.font = `900 ${fontSize}px Inter, Arial, sans-serif`;
  ctx.fillText(title, w / 2, subLine ? h * 0.42 : h / 2 + 2);

  if (subLine) {
    ctx.font = '700 24px Inter, Arial, sans-serif';
    ctx.fillText(subLine, w / 2, h * 0.74);
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    aspectRatio: w / h,
    label: `Stamp: ${title}`,
  };
}

/* ============================================================================
 * 5. Compare Two PDFs Engine (Clause LCS Text Diff + Visual Pixel Heatmap)
 * ========================================================================== */
function computeLineLcsDiff(linesA: string[], linesB: string[]): TextDiffChunk[] {
  const m = linesA.length;
  const n = linesB.length;

  // Guard huge line arrays to keep O(m*n) instantaneous
  if (m * n > 90_000) {
    const setA = new Set(linesA);
    const setB = new Set(linesB);
    const fallback: TextDiffChunk[] = [];
    for (const a of linesA) {
      if (!setB.has(a)) fallback.push({ kind: 'removed', text: a });
      else fallback.push({ kind: 'equal', text: a });
    }
    for (const b of linesB) {
      if (!setA.has(b)) fallback.push({ kind: 'added', text: b });
    }
    return fallback;
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (linesA[i] === linesB[j]) {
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
    if (linesA[i] === linesB[j]) {
      chunks.push({ kind: 'equal', text: linesA[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      chunks.push({ kind: 'removed', text: linesA[i] });
      i++;
    } else {
      chunks.push({ kind: 'added', text: linesB[j] });
      j++;
    }
  }
  while (i < m) chunks.push({ kind: 'removed', text: linesA[i++] });
  while (j < n) chunks.push({ kind: 'added', text: linesB[j++] });

  return chunks;
}

async function extractNormalizedLines(
  proxy: PDFDocumentProxy,
  pageIdx: number
): Promise<string[]> {
  if (pageIdx >= proxy.numPages) return [];
  const spans = await extractPageSelectableSpans(proxy, pageIdx);
  // Group spans on same horizontal baseline (~1.2% tolerance)
  const sorted = [...spans].sort((a, b) =>
    Math.abs(a.topPercent - b.topPercent) < 1.2
      ? a.leftPercent - b.leftPercent
      : a.topPercent - b.topPercent
  );

  const lines: string[] = [];
  let curY = -999;
  let curParts: string[] = [];

  for (const sp of sorted) {
    const t = sp.text.trim();
    if (!t) continue;
    if (Math.abs(sp.topPercent - curY) > 1.25) {
      if (curParts.length > 0) lines.push(curParts.join(' ').replace(/\s+/g, ' ').trim());
      curParts = [t];
      curY = sp.topPercent;
    } else {
      curParts.push(t);
    }
  }
  if (curParts.length > 0) lines.push(curParts.join(' ').replace(/\s+/g, ' ').trim());
  return lines;
}

async function renderDiffPageCanvas(
  proxy: PDFDocumentProxy,
  pageIdx: number,
  targetWidth = 540
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  if (pageIdx >= proxy.numPages) {
    canvas.width = targetWidth;
    canvas.height = Math.round(targetWidth * 1.414);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas;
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
  return canvas;
}

export async function compareTwoPdfDocuments(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  onProgress?: (msg: string) => void
): Promise<PdfPageDiffReport[]> {
  const proxyA = await openPdfForRendering(bytesA);
  const proxyB = await openPdfForRendering(bytesB);

  try {
    const maxPages = Math.max(proxyA.numPages, proxyB.numPages);
    const reports: PdfPageDiffReport[] = [];

    for (let p = 0; p < maxPages; p++) {
      onProgress?.(`Comparing Page ${p + 1} of ${maxPages} (clause LCS + pixel diff)…`);

      const [linesA, linesB, canvasA, canvasB] = await Promise.all([
        extractNormalizedLines(proxyA, p),
        extractNormalizedLines(proxyB, p),
        renderDiffPageCanvas(proxyA, p, 540),
        renderDiffPageCanvas(proxyB, p, 540),
      ]);

      const chunks = computeLineLcsDiff(linesA, linesB);
      const addedCount = chunks.filter((c) => c.kind === 'added').length;
      const removedCount = chunks.filter((c) => c.kind === 'removed').length;

      const w = Math.max(canvasA.width, canvasB.width);
      const h = Math.max(canvasA.height, canvasB.height);

      const normCanvas = (src: HTMLCanvasElement) => {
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

      const normA = normCanvas(canvasA);
      const normB = normCanvas(canvasB);
      const dataA = normA.getContext('2d')!.getImageData(0, 0, w, h).data;
      const dataB = normB.getContext('2d')!.getImageData(0, 0, w, h).data;

      const heatCanvas = document.createElement('canvas');
      heatCanvas.width = w;
      heatCanvas.height = h;
      const hCtx = heatCanvas.getContext('2d')!;
      const heatImg = hCtx.createImageData(w, h);
      const hd = heatImg.data;

      let diffPixels = 0;
      const totalPixels = w * h;

      for (let idx = 0; idx < totalPixels; idx++) {
        const off = idx * 4;
        const delta =
          Math.abs(dataA[off] - dataB[off]) +
          Math.abs(dataA[off + 1] - dataB[off + 1]) +
          Math.abs(dataA[off + 2] - dataB[off + 2]);

        if (delta > 52) {
          diffPixels++;
          hd[off] = 239; // Vivid red/rose highlight for modified pixels
          hd[off + 1] = 68;
          hd[off + 2] = 68;
          hd[off + 3] = 255;
        } else {
          // Faded grayscale context so red diffs pop unmistakably
          const gray = Math.round(
            0.35 * ((dataA[off] + dataB[off]) * 0.5) + 165
          );
          hd[off] = Math.min(255, gray);
          hd[off + 1] = Math.min(255, gray);
          hd[off + 2] = Math.min(255, gray);
          hd[off + 3] = 255;
        }
      }

      hCtx.putImageData(heatImg, 0, 0);
      const pixelDiffPercent = Math.round((diffPixels / Math.max(1, totalPixels)) * 1000) / 10;

      reports.push({
        pageNumber: p + 1,
        addedCount,
        removedCount,
        pixelDiffPercent,
        chunks,
        leftImgUrl: normA.toDataURL('image/jpeg', 0.86),
        rightImgUrl: normB.toDataURL('image/jpeg', 0.86),
        heatmapImgUrl: heatCanvas.toDataURL('image/png'),
      });
    }

    return reports;
  } finally {
    await proxyA.destroy().catch(() => {});
    await proxyB.destroy().catch(() => {});
  }
}

/**
 * Generates a realistic revised counterparty PDF from the active PDF so users can
 * test Side-by-Side Visual & Clause Diff in 1 click!
 */
export async function generateSampleRevisedPdf(sourceBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.getPage(0);
  const box = page.getCropBox() ?? page.getMediaBox();

  page.drawRectangle({
    x: box.x + 38,
    y: box.y + 42,
    width: Math.min(460, box.width - 76),
    height: 62,
    color: rgb(1, 0.97, 0.92),
    borderColor: rgb(0.9, 0.35, 0.12),
    borderWidth: 1.2,
  });

  page.drawText('REVISED COUNTERPARTY ADDENDUM (REV 2.1)', {
    x: box.x + 48,
    y: box.y + 84,
    size: 10,
    font: fontBold,
    color: rgb(0.75, 0.2, 0.08),
  });

  page.drawText(
    'Amended Payment Net-45 days; Liability Cap updated to $250,000 USD.',
    {
      x: box.x + 48,
      y: box.y + 66,
      size: 9.5,
      font: fontReg,
      color: rgb(0.12, 0.16, 0.22),
    }
  );

  page.drawText('Effective Date extended through 2027-12-31 per mutual review.', {
    x: box.x + 48,
    y: box.y + 51,
    size: 9,
    font: fontReg,
    color: rgb(0.25, 0.3, 0.38),
  });

  return doc.save({ useObjectStreams: true });
}
