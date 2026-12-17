import {
  BlendMode,
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
} from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  CropMarginInsets,
  PageCropOptions,
  PageNumberingOptions,
  PdfSplitOptions,
  PdfSplitOutput,
  WatermarkOptions,
} from '../types/pdf';
import { buildZipArchive } from './batchEngine';

/* ============================================================================
 * Page Range & Hex Color Helpers
 * ========================================================================== */
export function parsePageRangeSpec(spec: string, totalPages: number): number[] {
  const indices = new Set<number>();
  const parts = spec
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    const dashMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (dashMatch) {
      const a = parseInt(dashMatch[1], 10);
      const b = parseInt(dashMatch[2], 10);
      const start = Math.max(1, Math.min(a, b));
      const end = Math.min(totalPages, Math.max(a, b));
      for (let p = start; p <= end; p++) indices.add(p - 1);
    } else if (/^\d+$/.test(part)) {
      const p = parseInt(part, 10);
      if (p >= 1 && p <= totalPages) indices.add(p - 1);
    }
  }

  return Array.from(indices).sort((a, b) => a - b);
}

export function parseRangeGroups(spec: string, totalPages: number): { label: string; pages: number[] }[] {
  const groups: { label: string; pages: number[] }[] = [];
  const rawTokens = spec
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const tok of rawTokens) {
    const pages = parsePageRangeSpec(tok, totalPages);
    if (pages.length > 0) {
      const first = pages[0] + 1;
      const last = pages[pages.length - 1] + 1;
      const label = first === last ? `p${first}` : `p${first}-${last}`;
      groups.push({ label, pages });
    }
  }
  return groups;
}

function hexToRgbColor(hex: string) {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return rgb(r, g, b);
    }
  }
  return rgb(0.12, 0.16, 0.23);
}

function sanitizePdfAscii(text: string): string {
  // Replace non-WinAnsi characters safely so StandardFonts never throw encoding errors
  return text.replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
}

function resolveScopedPages(
  scope: 'all' | 'current' | 'selected' | 'range',
  totalPages: number,
  activePageIndex: number,
  selectedPages: number[],
  customRange: string
): number[] {
  if (scope === 'current') {
    return [Math.max(0, Math.min(totalPages - 1, activePageIndex))];
  }
  if (scope === 'selected') {
    return selectedPages.length > 0
      ? [...selectedPages].filter((i) => i >= 0 && i < totalPages).sort((a, b) => a - b)
      : [Math.max(0, Math.min(totalPages - 1, activePageIndex))];
  }
  if (scope === 'range') {
    const parsed = parsePageRangeSpec(customRange, totalPages);
    return parsed.length > 0 ? parsed : Array.from({ length: totalPages }, (_, i) => i);
  }
  return Array.from({ length: totalPages }, (_, i) => i);
}

async function extractPageIndicesAsBytes(
  srcDoc: PDFDocument,
  indices: number[]
): Promise<Uint8Array> {
  const partDoc = await PDFDocument.create();
  const copied = await partDoc.copyPages(srcDoc, indices);
  for (const p of copied) partDoc.addPage(p);
  return partDoc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 1. Advanced Split, Extract & Burst Engine (Single PDF or Multi-PDF .ZIP)
 * ========================================================================== */
export async function splitOrExtractPdfBytes(
  sourceBytes: Uint8Array,
  baseFileName: string,
  opts: PdfSplitOptions,
  activePageIndex: number,
  selectedPages: number[]
): Promise<PdfSplitOutput> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const stem = baseFileName.replace(/\.pdf$/i, '') || 'document';

  if (opts.mode === 'extract-selected') {
    const targets =
      selectedPages.length > 0
        ? [...selectedPages].filter((i) => i >= 0 && i < totalPages).sort((a, b) => a - b)
        : [Math.max(0, Math.min(totalPages - 1, activePageIndex))];

    const outBytes = await extractPageIndicesAsBytes(srcDoc, targets);
    const pageDesc =
      targets.length === 1
        ? `p${targets[0] + 1}`
        : `${targets.length}-pages`;
    return {
      bytes: outBytes,
      fileName: `${stem}-extracted-${pageDesc}.pdf`,
      mimeType: 'application/pdf',
      partCount: 1,
      isSinglePdf: true,
      summary: `Extracted ${targets.length} page${targets.length > 1 ? 's' : ''} into standalone PDF`,
    };
  }

  if (opts.mode === 'every-n-pages') {
    const step = Math.max(1, Math.floor(opts.everyNPages || 1));
    const chunks: { label: string; pages: number[] }[] = [];
    for (let start = 0; start < totalPages; start += step) {
      const pages: number[] = [];
      for (let i = start; i < Math.min(totalPages, start + step); i++) pages.push(i);
      const first = pages[0] + 1;
      const last = pages[pages.length - 1] + 1;
      chunks.push({
        label: first === last ? `p${String(first).padStart(3, '0')}` : `p${first}-${last}`,
        pages,
      });
    }

    if (chunks.length === 1) {
      const single = await extractPageIndicesAsBytes(srcDoc, chunks[0].pages);
      return {
        bytes: single,
        fileName: `${stem}-${chunks[0].label}.pdf`,
        mimeType: 'application/pdf',
        partCount: 1,
        isSinglePdf: true,
        summary: `Extracted 1 PDF (${chunks[0].pages.length} pages)`,
      };
    }

    const zipEntries: { name: string; bytes: Uint8Array }[] = [];
    for (let idx = 0; idx < chunks.length; idx++) {
      const partBytes = await extractPageIndicesAsBytes(srcDoc, chunks[idx].pages);
      zipEntries.push({
        name: `${stem}-part-${String(idx + 1).padStart(2, '0')}-${chunks[idx].label}.pdf`,
        bytes: partBytes,
      });
    }
    const zipBytes = buildZipArchive(zipEntries);
    return {
      bytes: zipBytes,
      fileName: `${stem}-split-every-${step}-pages.zip`,
      mimeType: 'application/zip',
      partCount: zipEntries.length,
      isSinglePdf: false,
      summary: `Split ${totalPages} pages into ${zipEntries.length} PDF files (.ZIP)`,
    };
  }

  if (opts.mode === 'custom-ranges') {
    const groups = parseRangeGroups(opts.customRanges, totalPages);
    if (groups.length === 0) {
      throw new Error(`Enter valid page ranges between 1 and ${totalPages} (e.g. "1-2, 3-5").`);
    }
    if (groups.length === 1) {
      const single = await extractPageIndicesAsBytes(srcDoc, groups[0].pages);
      return {
        bytes: single,
        fileName: `${stem}-${groups[0].label}.pdf`,
        mimeType: 'application/pdf',
        partCount: 1,
        isSinglePdf: true,
        summary: `Extracted range ${groups[0].label} (${groups[0].pages.length} page(s))`,
      };
    }

    const zipEntries: { name: string; bytes: Uint8Array }[] = [];
    for (let idx = 0; idx < groups.length; idx++) {
      const partBytes = await extractPageIndicesAsBytes(srcDoc, groups[idx].pages);
      zipEntries.push({
        name: `${stem}-range-${String(idx + 1).padStart(2, '0')}-${groups[idx].label}.pdf`,
        bytes: partBytes,
      });
    }
    const zipBytes = buildZipArchive(zipEntries);
    return {
      bytes: zipBytes,
      fileName: `${stem}-custom-ranges.zip`,
      mimeType: 'application/zip',
      partCount: zipEntries.length,
      isSinglePdf: false,
      summary: `Split into ${zipEntries.length} custom-range PDFs (.ZIP)`,
    };
  }

  // mode === 'max-file-size'
  const maxBytes = Math.max(0.25, opts.maxSizeMb || 5) * 1024 * 1024;
  if (sourceBytes.byteLength <= maxBytes) {
    return {
      bytes: sourceBytes.slice(),
      fileName: `${stem}-under-${opts.maxSizeMb}MB.pdf`,
      mimeType: 'application/pdf',
      partCount: 1,
      isSinglePdf: true,
      summary: `Document is already under ${opts.maxSizeMb} MB (1 part)`,
    };
  }

  const parts: { name: string; bytes: Uint8Array }[] = [];
  let currentPages: number[] = [];
  let lastValidBytes: Uint8Array | null = null;

  for (let p = 0; p < totalPages; p++) {
    const candidatePages = [...currentPages, p];
    const candidateBytes = await extractPageIndicesAsBytes(srcDoc, candidatePages);

    if (candidateBytes.byteLength > maxBytes && currentPages.length > 0 && lastValidBytes) {
      const first = currentPages[0] + 1;
      const last = currentPages[currentPages.length - 1] + 1;
      parts.push({
        name: `${stem}-part-${String(parts.length + 1).padStart(2, '0')}-p${first}-${last}.pdf`,
        bytes: lastValidBytes,
      });
      currentPages = [p];
      lastValidBytes = await extractPageIndicesAsBytes(srcDoc, currentPages);
    } else {
      currentPages = candidatePages;
      lastValidBytes = candidateBytes;
    }
  }

  if (currentPages.length > 0 && lastValidBytes) {
    const first = currentPages[0] + 1;
    const last = currentPages[currentPages.length - 1] + 1;
    parts.push({
      name: `${stem}-part-${String(parts.length + 1).padStart(2, '0')}-p${first}-${last}.pdf`,
      bytes: lastValidBytes,
    });
  }

  if (parts.length === 1) {
    return {
      bytes: parts[0].bytes,
      fileName: parts[0].name,
      mimeType: 'application/pdf',
      partCount: 1,
      isSinglePdf: true,
      summary: `Saved 1 chunk (${totalPages} pages)`,
    };
  }

  const zipBytes = buildZipArchive(parts);
  return {
    bytes: zipBytes,
    fileName: `${stem}-chunks-max-${opts.maxSizeMb}MB.zip`,
    mimeType: 'application/zip',
    partCount: parts.length,
    isSinglePdf: false,
    summary: `Auto-chunked into ${parts.length} PDFs under ${opts.maxSizeMb} MB each (.ZIP)`,
  };
}

/* ============================================================================
 * 2. Headers, Footers, Page Numbers & Bates Numbering Engine
 * ========================================================================== */
export const DEFAULT_NUMBERING_OPTIONS: PageNumberingOptions = {
  preset: 'page-x-of-y',
  zone: 'bottom-right',
  customTemplate: '{file}  |  Page {n} of {total}',
  batesPrefix: 'BATES-',
  batesDigits: 6,
  startNumber: 1,
  startFromPage: 1,
  pageScope: 'all',
  customRange: '1-5',
  fontFamily: 'helvetica',
  fontSize: 10,
  colorHex: '#1e293b',
  marginPt: 24,
  drawPillBackdrop: true,
};

export function formatNumberingPreviewText(
  opts: PageNumberingOptions,
  seqIndex: number,
  displayTotal: number,
  baseFileName: string
): string {
  const num = opts.startNumber + seqIndex;
  const batesStr = `${opts.batesPrefix}${String(num).padStart(
    Math.max(1, Math.min(12, opts.batesDigits)),
    '0'
  )}`;
  const isoDate = new Date().toISOString().slice(0, 10);
  const cleanFile = baseFileName.replace(/\.pdf$/i, '');

  switch (opts.preset) {
    case 'page-x-of-y':
      return `Page ${num} of ${displayTotal}`;
    case 'x-slash-y':
      return `${num} / ${displayTotal}`;
    case 'number-only':
      return `${num}`;
    case 'bates':
      return batesStr;
    case 'custom':
    default:
      return (opts.customTemplate || 'Page {n} of {total}')
        .replace(/\{n\}/gi, String(num))
        .replace(/\{total\}/gi, String(displayTotal))
        .replace(/\{date\}/gi, isoDate)
        .replace(/\{file\}/gi, cleanFile)
        .replace(/\{bates\}/gi, batesStr);
  }
}

export async function applyPageNumberingAndBates(
  sourceBytes: Uint8Array,
  baseFileName: string,
  opts: PageNumberingOptions,
  selectedPages: number[]
): Promise<{ bytes: Uint8Array; stampedCount: number }> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = doc.getPageCount();

  const candidatePages = resolveScopedPages(
    opts.pageScope,
    totalPages,
    0,
    selectedPages,
    opts.customRange
  ).filter((pIdx) => pIdx + 1 >= Math.max(1, opts.startFromPage));

  if (candidatePages.length === 0) {
    throw new Error('No pages match the chosen start page and page scope.');
  }

  let font: PDFFont;
  if (opts.fontFamily === 'times') {
    font = await doc.embedFont(StandardFonts.TimesRoman);
  } else if (opts.fontFamily === 'courier') {
    font = await doc.embedFont(StandardFonts.CourierBold);
  } else {
    font = await doc.embedFont(
      opts.preset === 'bates' ? StandardFonts.HelveticaBold : StandardFonts.Helvetica
    );
  }

  const textColor = hexToRgbColor(opts.colorHex);
  const size = Math.max(6, Math.min(36, opts.fontSize));
  const margin = Math.max(8, Math.min(96, opts.marginPt));
  const displayTotal = opts.startNumber + candidatePages.length - 1;

  candidatePages.forEach((pageIdx, seqIdx) => {
    const page = doc.getPage(pageIdx);
    const box = page.getCropBox() ?? page.getMediaBox();
    const rawLabel = formatNumberingPreviewText(opts, seqIdx, displayTotal, baseFileName);
    const label = sanitizePdfAscii(rawLabel);
    const textWidth = font.widthOfTextAtSize(label, size);
    const textHeight = font.heightAtSize(size);

    let x = box.x + margin;
    if (opts.zone.endsWith('center')) {
      x = box.x + (box.width - textWidth) / 2;
    } else if (opts.zone.endsWith('right')) {
      x = box.x + box.width - margin - textWidth;
    }

    const y = opts.zone.startsWith('top')
      ? box.y + box.height - margin - textHeight * 0.85
      : box.y + margin;

    if (opts.drawPillBackdrop) {
      const padX = 5;
      const padY = 2.5;
      page.drawRectangle({
        x: x - padX,
        y: y - padY,
        width: textWidth + padX * 2,
        height: textHeight + padY * 1.6,
        color: rgb(1, 1, 1),
        opacity: 0.86,
      });
    }

    page.drawText(label, {
      x,
      y,
      size,
      font,
      color: textColor,
    });
  });

  const saved = await doc.save({ useObjectStreams: true });
  return { bytes: saved, stampedCount: candidatePages.length };
}

/* ============================================================================
 * 3. Watermarks Engine (Text & Logo PNG/JPG — Over or Multiply-Behind Content)
 * ========================================================================== */
export const DEFAULT_WATERMARK_OPTIONS: WatermarkOptions = {
  kind: 'text',
  text: 'CONFIDENTIAL',
  imageBytes: null,
  imageMime: 'png',
  imageScalePercent: 36,
  placement: 'diagonal-center',
  layerOrder: 'behind',
  rotationDeg: -42,
  opacity: 0.22,
  fontSize: 56,
  colorHex: '#dc2626',
  pageScope: 'all',
  customRange: '1-5',
};

export async function applyWatermarkToPdf(
  sourceBytes: Uint8Array,
  opts: WatermarkOptions,
  activePageIndex: number,
  selectedPages: number[]
): Promise<{ bytes: Uint8Array; watermarkedCount: number }> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = doc.getPageCount();
  const targetPages = resolveScopedPages(
    opts.pageScope,
    totalPages,
    activePageIndex,
    selectedPages,
    opts.customRange
  );

  if (targetPages.length === 0) {
    throw new Error('No pages matched the watermark page scope.');
  }

  // Multiply blend mode keeps dark body text 100% jet-black on top of the watermark
  // on both vector PDFs AND flat scanned pages!
  const blendMode = opts.layerOrder === 'behind' ? BlendMode.Multiply : BlendMode.Normal;
  const opacity = Math.max(0.04, Math.min(1, opts.opacity));

  let font: PDFFont | null = null;
  let embeddedImg: PDFImage | null = null;

  if (opts.kind === 'image') {
    if (!opts.imageBytes || opts.imageBytes.byteLength === 0) {
      throw new Error('Please choose a PNG or JPG logo image for the image watermark.');
    }
    embeddedImg =
      opts.imageMime === 'jpg'
        ? await doc.embedJpg(opts.imageBytes)
        : await doc.embedPng(opts.imageBytes);
  } else {
    if (!opts.text.trim()) {
      throw new Error('Please enter watermark text.');
    }
    font = await doc.embedFont(StandardFonts.HelveticaBold);
  }

  const color = hexToRgbColor(opts.colorHex);
  const angle = opts.placement === 'horizontal-center' || opts.placement === 'top-right-stamp'
    ? (opts.placement === 'top-right-stamp' ? 0 : opts.rotationDeg)
    : opts.rotationDeg;
  const rad = (angle * Math.PI) / 180;

  for (const pageIdx of targetPages) {
    const page = doc.getPage(pageIdx);
    const box = page.getCropBox() ?? page.getMediaBox();

    const drawStampCenteredAt = (cx: number, cy: number, scaleFactor = 1) => {
      if (opts.kind === 'image' && embeddedImg) {
        const targetW = box.width * (opts.imageScalePercent / 100) * scaleFactor;
        const aspect = embeddedImg.height / Math.max(1, embeddedImg.width);
        const targetH = targetW * aspect;
        const dx = (-targetW / 2) * Math.cos(rad) - (-targetH / 2) * Math.sin(rad);
        const dy = (-targetW / 2) * Math.sin(rad) + (-targetH / 2) * Math.cos(rad);

        page.drawImage(embeddedImg, {
          x: cx + dx,
          y: cy + dy,
          width: targetW,
          height: targetH,
          rotate: degrees(angle),
          opacity,
          blendMode,
        });
      } else if (font) {
        const safeText = sanitizePdfAscii(opts.text.trim());
        const size = Math.max(10, opts.fontSize * scaleFactor);
        const tw = font.widthOfTextAtSize(safeText, size);
        const th = font.heightAtSize(size) * 0.72;
        const dx = (-tw / 2) * Math.cos(rad) - (-th / 2) * Math.sin(rad);
        const dy = (-tw / 2) * Math.sin(rad) + (-th / 2) * Math.cos(rad);

        page.drawText(safeText, {
          x: cx + dx,
          y: cy + dy,
          size,
          font,
          color,
          rotate: degrees(angle),
          opacity,
          blendMode,
        });
      }
    };

    if (opts.placement === 'tiled-grid') {
      const cols = 3;
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = box.x + ((c + 0.5) / cols) * box.width;
          const cy = box.y + ((r + 0.5) / rows) * box.height;
          drawStampCenteredAt(cx, cy, 0.52);
        }
      }
    } else if (opts.placement === 'top-right-stamp') {
      const cx = box.x + box.width * 0.78;
      const cy = box.y + box.height * 0.91;
      drawStampCenteredAt(cx, cy, 0.5);
    } else {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      drawStampCenteredAt(cx, cy, 1);
    }
  }

  const saved = await doc.save({ useObjectStreams: true });
  return { bytes: saved, watermarkedCount: targetPages.length };
}

/* ============================================================================
 * 4. Interactive Page Crop & 1-Click Auto White-Margin Trimmer
 * ========================================================================== */
export async function detectAutoTrimMargins(
  pdfProxy: PDFDocumentProxy,
  scope: 'current' | 'selected' | 'all',
  activePageIndex: number,
  selectedPages: number[],
  paddingPercent = 1.8
): Promise<CropMarginInsets> {
  const total = pdfProxy.numPages;
  let pagesToSample: number[] = [];

  if (scope === 'current') {
    pagesToSample = [Math.max(0, Math.min(total - 1, activePageIndex))];
  } else if (scope === 'selected' && selectedPages.length > 0) {
    pagesToSample = selectedPages.slice(0, 12);
  } else {
    // Sample up to 10 evenly spaced pages across the whole document so multi-page books keep uniform width
    const count = Math.min(total, 10);
    for (let i = 0; i < count; i++) {
      pagesToSample.push(Math.floor((i * (total - 1)) / Math.max(1, count - 1)));
    }
    pagesToSample = Array.from(new Set(pagesToSample));
  }

  let globalTop = 100;
  let globalBottom = 100;
  let globalLeft = 100;
  let globalRight = 100;
  let foundInkAny = false;

  for (const pageIdx of pagesToSample) {
    const page = await pdfProxy.getPage(pageIdx + 1);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(1.2, 520 / Math.max(1, Math.max(vp1.width, vp1.height)));
    const vp = page.getViewport({ scale });

    const w = Math.max(16, Math.floor(vp.width));
    const h = Math.max(16, Math.floor(vp.height));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const data = ctx.getImageData(0, 0, w, h).data;
    // Ignore 1.2% outermost border artifacts (scanner lid lines)
    const guardX = Math.max(2, Math.floor(w * 0.012));
    const guardY = Math.max(2, Math.floor(h * 0.012));

    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    let inkHits = 0;

    for (let y = guardY; y < h - guardY; y++) {
      let rowHits = 0;
      for (let x = guardX; x < w - guardX; x++) {
        const off = (y * w + x) * 4;
        const lum = 0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2];
        if (lum < 236) {
          rowHits++;
        }
      }
      if (rowHits >= 2) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        inkHits += rowHits;
      }
    }

    for (let x = guardX; x < w - guardX; x++) {
      let colHits = 0;
      for (let y = guardY; y < h - guardY; y++) {
        const off = (y * w + x) * 4;
        const lum = 0.299 * data[off] + 0.587 * data[off + 1] + 0.114 * data[off + 2];
        if (lum < 236) {
          colHits++;
        }
      }
      if (colHits >= 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }

    if (inkHits > 10 && maxX > minX && maxY > minY) {
      foundInkAny = true;
      const topPct = (minY / h) * 100;
      const bottomPct = ((h - 1 - maxY) / h) * 100;
      const leftPct = (minX / w) * 100;
      const rightPct = ((w - 1 - maxX) / w) * 100;

      globalTop = Math.min(globalTop, topPct);
      globalBottom = Math.min(globalBottom, bottomPct);
      globalLeft = Math.min(globalLeft, leftPct);
      globalRight = Math.min(globalRight, rightPct);
    }
  }

  if (!foundInkAny) {
    return { topPercent: 0, rightPercent: 0, bottomPercent: 0, leftPercent: 0 };
  }

  const clampInset = (v: number) =>
    Math.round(Math.max(0, Math.min(42, v - paddingPercent)) * 10) / 10;

  return {
    topPercent: clampInset(globalTop),
    rightPercent: clampInset(globalRight),
    bottomPercent: clampInset(globalBottom),
    leftPercent: clampInset(globalLeft),
  };
}

export async function applyCropMarginsToPdf(
  sourceBytes: Uint8Array,
  opts: PageCropOptions,
  activePageIndex: number,
  selectedPages: number[]
): Promise<{ bytes: Uint8Array; croppedCount: number }> {
  const { topPercent, rightPercent, bottomPercent, leftPercent } = opts.insets;
  if (
    topPercent <= 0.05 &&
    rightPercent <= 0.05 &&
    bottomPercent <= 0.05 &&
    leftPercent <= 0.05
  ) {
    throw new Error('Drag the crop box or click "Auto-Trim White Margins" before applying.');
  }

  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = doc.getPageCount();
  const targets = resolveScopedPages(
    opts.scope,
    totalPages,
    activePageIndex,
    selectedPages,
    ''
  );

  for (const pageIdx of targets) {
    const page = doc.getPage(pageIdx);
    const box = page.getCropBox() ?? page.getMediaBox();

    const dxLeft = (Math.max(0, Math.min(45, leftPercent)) / 100) * box.width;
    const dxRight = (Math.max(0, Math.min(45, rightPercent)) / 100) * box.width;
    const dyBottom = (Math.max(0, Math.min(45, bottomPercent)) / 100) * box.height;
    const dyTop = (Math.max(0, Math.min(45, topPercent)) / 100) * box.height;

    const newX = box.x + dxLeft;
    const newY = box.y + dyBottom;
    const newW = Math.max(36, box.width - dxLeft - dxRight);
    const newH = Math.max(36, box.height - dyTop - dyBottom);

    page.setCropBox(newX, newY, newW, newH);
    page.setMediaBox(newX, newY, newW, newH);
    page.setTrimBox(newX, newY, newW, newH);
  }

  const saved = await doc.save({ useObjectStreams: true });
  return { bytes: saved, croppedCount: targets.length };
}
