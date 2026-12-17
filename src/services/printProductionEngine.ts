import {
  PDFDocument,
  PDFEmbeddedPage,
  PDFFont,
  PDFPage,
  StandardFonts,
  clip,
  degrees,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
} from 'pdf-lib';
import { parsePageRangeSpec } from './pageLayoutEngine';
import { openPdfForRendering } from './pdfEngine';

/* ============================================================================
 * Phase 15 — Local Print Production, Handouts, Booklet & Poster Tile Engine
 * 100% Vector Imposition via pdf-lib (Zero Raster Loss, Zero Cloud)
 * ========================================================================== */

export type PrintStudioTab = 'standard' | 'nup' | 'booklet' | 'poster';

export type PrintSheetSizeId = 'A4' | 'Letter' | 'Legal' | 'A3' | 'Tabloid';
export type PrintOrientation = 'portrait' | 'landscape' | 'auto';
export type PrintPageScope = 'all' | 'current' | 'selected' | 'range';

export const SHEET_DIMENSIONS_PT: Record<
  PrintSheetSizeId,
  { widthPt: number; heightPt: number; label: string; sizeDesc: string }
> = {
  A4: { widthPt: 595.28, heightPt: 841.89, label: 'A4', sizeDesc: '210 × 297 mm' },
  Letter: { widthPt: 612, heightPt: 792, label: 'US Letter', sizeDesc: '8.5 × 11 in' },
  Legal: { widthPt: 612, heightPt: 1008, label: 'US Legal', sizeDesc: '8.5 × 14 in' },
  A3: { widthPt: 841.89, heightPt: 1190.55, label: 'A3', sizeDesc: '297 × 420 mm' },
  Tabloid: { widthPt: 792, heightPt: 1224, label: 'Tabloid / Ledger', sizeDesc: '11 × 17 in' },
};

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

export function ptToMm(pt: number): number {
  return (pt * 25.4) / 72;
}

export function ptToInches(pt: number): number {
  return pt / 72;
}

function sanitizeAscii(text: string): string {
  return text.replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
}

export function resolvePrintScopedPages(
  scope: PrintPageScope,
  totalPages: number,
  activePageIndex: number,
  selectedPages: number[],
  customRange: string
): number[] {
  if (totalPages <= 0) return [];
  if (scope === 'current') {
    return [Math.max(0, Math.min(totalPages - 1, activePageIndex))];
  }
  if (scope === 'selected') {
    const clean = [...selectedPages]
      .filter((i) => i >= 0 && i < totalPages)
      .sort((a, b) => a - b);
    return clean.length > 0 ? clean : [Math.max(0, Math.min(totalPages - 1, activePageIndex))];
  }
  if (scope === 'range') {
    const parsed = parsePageRangeSpec(customRange, totalPages);
    return parsed.length > 0 ? parsed : Array.from({ length: totalPages }, (_, i) => i);
  }
  return Array.from({ length: totalPages }, (_, i) => i);
}

export function resolveSheetSizePt(
  sizeId: PrintSheetSizeId,
  orientation: 'portrait' | 'landscape'
): { width: number; height: number } {
  const base = SHEET_DIMENSIONS_PT[sizeId] || SHEET_DIMENSIONS_PT.A4;
  if (orientation === 'landscape') {
    return {
      width: Math.max(base.widthPt, base.heightPt),
      height: Math.min(base.widthPt, base.heightPt),
    };
  }
  return {
    width: Math.min(base.widthPt, base.heightPt),
    height: Math.max(base.widthPt, base.heightPt),
  };
}

/* ============================================================================
 * Visual-Rotation & CropBox-Safe Embedded Page Helper
 * ========================================================================== */
interface PreparedSourcePage {
  embedded: PDFEmbeddedPage | null; // null when source page has empty /Contents stream
  unrotatedWidth: number;
  unrotatedHeight: number;
  visualWidth: number;
  visualHeight: number;
  rotationDeg: number; // 0 | 90 | 180 | 270 clockwise viewer rotation
}

async function prepareEmbeddedSourcePage(
  outDoc: PDFDocument,
  srcPage: PDFPage,
  cache: Map<number, Promise<PreparedSourcePage>>,
  pageIdx: number
): Promise<PreparedSourcePage> {
  const existing = cache.get(pageIdx);
  if (existing) return existing;

  const task = (async (): Promise<PreparedSourcePage> => {
    const crop = srcPage.getCropBox();
    const uW = Math.max(1, crop.width);
    const uH = Math.max(1, crop.height);
    const rawRot = ((srcPage.getRotation().angle % 360) + 360) % 360;
    const rot = rawRot === 90 || rawRot === 180 || rawRot === 270 ? rawRot : 0;
    const swapped = rot === 90 || rot === 270;
    const visualWidth = swapped ? uH : uW;
    const visualHeight = swapped ? uW : uH;

    let embedded: PDFEmbeddedPage | null = null;
    try {
      if (srcPage.node.Contents()) {
        embedded = await outDoc.embedPage(srcPage, {
          left: crop.x,
          bottom: crop.y,
          right: crop.x + crop.width,
          top: crop.y + crop.height,
        });
      }
    } catch {
      // Blank or streamless page — treat cleanly as blank white sheet
      embedded = null;
    }

    return {
      embedded,
      unrotatedWidth: uW,
      unrotatedHeight: uH,
      visualWidth,
      visualHeight,
      rotationDeg: rot,
    };
  })();

  cache.set(pageIdx, task);
  return task;
}

/**
 * Draws a prepared source page scaled by `scale` so its visual bottom-left corner
 * lands at `(visualX, visualY)` on `destPage`, honoring `/Rotate` (0/90/180/270).
 */
function drawPreparedPageAtVisualOrigin(
  destPage: PDFPage,
  prep: PreparedSourcePage,
  visualX: number,
  visualY: number,
  scale: number,
  extraFlip180 = false
): void {
  if (!prep.embedded) return;

  const totalRot = (((prep.rotationDeg + (extraFlip180 ? 180 : 0)) % 360) + 360) % 360;
  const drawW = prep.unrotatedWidth * scale;
  const drawH = prep.unrotatedHeight * scale;

  if (totalRot === 0) {
    destPage.drawPage(prep.embedded, {
      x: visualX,
      y: visualY,
      width: drawW,
      height: drawH,
    });
  } else if (totalRot === 90) {
    // 90 deg clockwise viewer rotation = -90 deg CCW in PDF user space
    destPage.drawPage(prep.embedded, {
      x: visualX,
      y: visualY + drawW,
      width: drawW,
      height: drawH,
      rotate: degrees(-90),
    });
  } else if (totalRot === 180) {
    destPage.drawPage(prep.embedded, {
      x: visualX + drawW,
      y: visualY + drawH,
      width: drawW,
      height: drawH,
      rotate: degrees(180),
    });
  } else {
    // 270 deg clockwise viewer rotation = +90 deg CCW in PDF user space
    destPage.drawPage(prep.embedded, {
      x: visualX + drawH,
      y: visualY,
      width: drawW,
      height: drawH,
      rotate: degrees(90),
    });
  }
}

/* ============================================================================
 * 1. N-UP LECTURE & SLIDE HANDOUTS ENGINE
 * ========================================================================== */
export type NUpPreset = '2-up' | '4-up' | '6-up' | '9-up' | '3-slides-notes' | 'custom';
export type NUpPageOrder = 'horizontal-ltr' | 'horizontal-rtl' | 'vertical-ltr';

export interface NUpHandoutOptions {
  preset: NUpPreset;
  customCols: number;
  customRows: number;
  sheetSize: PrintSheetSizeId;
  orientation: 'portrait' | 'landscape';
  pageOrder: NUpPageOrder;
  marginMm: number;
  gapMm: number;
  drawCellBorder: boolean;
  showPageBadges: boolean;
  notesHeaderTitle: string;
  notesLineSpacingMm: number;
  scope: PrintPageScope;
  customRange: string;
}

export const DEFAULT_NUP_OPTIONS: NUpHandoutOptions = {
  preset: '4-up',
  customCols: 2,
  customRows: 2,
  sheetSize: 'A4',
  orientation: 'portrait',
  pageOrder: 'horizontal-ltr',
  marginMm: 10,
  gapMm: 5,
  drawCellBorder: true,
  showPageBadges: true,
  notesHeaderTitle: 'Key Notes & Action Items',
  notesLineSpacingMm: 6.5,
  scope: 'all',
  customRange: '1-8',
};

export function resolveNUpGridColsRows(
  preset: NUpPreset,
  orientation: 'portrait' | 'landscape',
  customCols: number,
  customRows: number
): { cols: number; rows: number; isNotesLayout: boolean } {
  if (preset === '3-slides-notes') {
    return { cols: 1, rows: 3, isNotesLayout: true };
  }
  if (preset === '2-up') {
    return orientation === 'landscape'
      ? { cols: 2, rows: 1, isNotesLayout: false }
      : { cols: 1, rows: 2, isNotesLayout: false };
  }
  if (preset === '4-up') {
    return { cols: 2, rows: 2, isNotesLayout: false };
  }
  if (preset === '6-up') {
    return orientation === 'landscape'
      ? { cols: 3, rows: 2, isNotesLayout: false }
      : { cols: 2, rows: 3, isNotesLayout: false };
  }
  if (preset === '9-up') {
    return { cols: 3, rows: 3, isNotesLayout: false };
  }
  return {
    cols: Math.max(1, Math.min(6, Math.round(customCols || 2))),
    rows: Math.max(1, Math.min(6, Math.round(customRows || 2))),
    isNotesLayout: false,
  };
}

export interface NUpCellPreviewSlot {
  slotIndex: number;
  sourcePageIndex: number | null; // 0-based source page index
  xPt: number; // PDF bottom-left X
  yPt: number; // PDF bottom-left Y
  widthPt: number;
  heightPt: number;
  notesRectPt?: { xPt: number; yPt: number; widthPt: number; heightPt: number };
}

export interface NUpPlanSummary {
  sheetWidthPt: number;
  sheetHeightPt: number;
  cols: number;
  rows: number;
  perSheet: number;
  totalOutputSheets: number;
  sourcePagesUsed: number[];
  sheets: NUpCellPreviewSlot[][];
}

export function planNUpHandout(
  options: NUpHandoutOptions,
  totalPages: number,
  activePageIndex: number,
  selectedPages: number[]
): NUpPlanSummary {
  const sourcePagesUsed = resolvePrintScopedPages(
    options.scope,
    totalPages,
    activePageIndex,
    selectedPages,
    options.customRange
  );
  const { width: sheetW, height: sheetH } = resolveSheetSizePt(
    options.sheetSize,
    options.orientation
  );
  const { cols, rows, isNotesLayout } = resolveNUpGridColsRows(
    options.preset,
    options.orientation,
    options.customCols,
    options.customRows
  );

  const marginPt = mmToPt(Math.max(0, options.marginMm));
  const gapPt = mmToPt(Math.max(0, options.gapMm));
  const headerReservePt = isNotesLayout ? 20 : 0;
  const badgeReservePt = options.showPageBadges ? 12 : 0;

  const usableW = Math.max(40, sheetW - marginPt * 2);
  const usableH = Math.max(40, sheetH - marginPt * 2 - headerReservePt);

  const perSheet = cols * rows;
  const totalOutputSheets = Math.max(1, Math.ceil(sourcePagesUsed.length / perSheet));
  const sheets: NUpCellPreviewSlot[][] = [];

  for (let s = 0; s < totalOutputSheets; s++) {
    const slots: NUpCellPreviewSlot[] = [];
    for (let slot = 0; slot < perSheet; slot++) {
      const srcIdx = s * perSheet + slot < sourcePagesUsed.length
        ? sourcePagesUsed[s * perSheet + slot]
        : null;

      let col = 0;
      let rowFromTop = 0;
      if (options.pageOrder === 'vertical-ltr') {
        col = Math.floor(slot / rows);
        rowFromTop = slot % rows;
      } else if (options.pageOrder === 'horizontal-rtl') {
        rowFromTop = Math.floor(slot / cols);
        col = cols - 1 - (slot % cols);
      } else {
        rowFromTop = Math.floor(slot / cols);
        col = slot % cols;
      }

      if (isNotesLayout) {
        const rowH = (usableH - gapPt * Math.max(0, rows - 1)) / rows;
        const rowBottomY = sheetH - marginPt - headerReservePt - (rowFromTop + 1) * rowH - rowFromTop * gapPt;
        const slideAreaW = usableW * 0.46;
        const notesGap = Math.max(12, gapPt * 1.4);
        const notesAreaW = Math.max(40, usableW - slideAreaW - notesGap);

        slots.push({
          slotIndex: slot,
          sourcePageIndex: srcIdx,
          xPt: marginPt,
          yPt: rowBottomY + badgeReservePt,
          widthPt: slideAreaW,
          heightPt: Math.max(20, rowH - badgeReservePt),
          notesRectPt: {
            xPt: marginPt + slideAreaW + notesGap,
            yPt: rowBottomY + badgeReservePt,
            widthPt: notesAreaW,
            heightPt: Math.max(20, rowH - badgeReservePt),
          },
        });
      } else {
        const cellW = (usableW - gapPt * Math.max(0, cols - 1)) / cols;
        const cellH = (usableH - gapPt * Math.max(0, rows - 1)) / rows;
        const cellX = marginPt + col * (cellW + gapPt);
        const cellBottomY = sheetH - marginPt - (rowFromTop + 1) * cellH - rowFromTop * gapPt;

        slots.push({
          slotIndex: slot,
          sourcePageIndex: srcIdx,
          xPt: cellX,
          yPt: cellBottomY + badgeReservePt,
          widthPt: Math.max(16, cellW),
          heightPt: Math.max(16, cellH - badgeReservePt),
        });
      }
    }
    sheets.push(slots);
  }

  return {
    sheetWidthPt: sheetW,
    sheetHeightPt: sheetH,
    cols,
    rows,
    perSheet,
    totalOutputSheets,
    sourcePagesUsed,
    sheets,
  };
}

export async function generateNUpHandoutPdf(
  sourceBytes: Uint8Array,
  options: NUpHandoutOptions,
  activePageIndex: number,
  selectedPages: number[],
  docTitle = 'Handout'
): Promise<{ pdfBytes: Uint8Array; sheetCount: number; sourceCount: number }> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const plan = planNUpHandout(options, totalPages, activePageIndex, selectedPages);

  const outDoc = await PDFDocument.create();
  outDoc.setCreator('pullMyDesk — Print Production Engine');
  outDoc.setTitle(`${docTitle} (${options.preset.toUpperCase()})`);

  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const embedCache = new Map<number, Promise<PreparedSourcePage>>();

  const lineStepPt = mmToPt(Math.max(4, options.notesLineSpacingMm));
  const marginPt = mmToPt(Math.max(0, options.marginMm));

  for (let s = 0; s < plan.sheets.length; s++) {
    const outPage = outDoc.addPage([plan.sheetWidthPt, plan.sheetHeightPt]);
    const slots = plan.sheets[s];

    // Optional top header in "3 Slides + Lined Notes" layout
    if (options.preset === '3-slides-notes') {
      const headerY = plan.sheetHeightPt - marginPt - 11;
      const titleText = sanitizeAscii(options.notesHeaderTitle || 'Lecture & Meeting Notes');
      outPage.drawText(titleText, {
        x: marginPt,
        y: headerY,
        size: 9.5,
        font: fontBold,
        color: rgb(0.18, 0.23, 0.32),
      });
      const sheetLabel = `Sheet ${s + 1} of ${plan.sheets.length}`;
      const rw = fontRegular.widthOfTextAtSize(sheetLabel, 8.5);
      outPage.drawText(sheetLabel, {
        x: Math.max(marginPt, plan.sheetWidthPt - marginPt - rw),
        y: headerY,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.45, 0.5, 0.58),
      });
      outPage.drawLine({
        start: { x: marginPt, y: headerY - 4 },
        end: { x: plan.sheetWidthPt - marginPt, y: headerY - 4 },
        thickness: 0.5,
        color: rgb(0.78, 0.82, 0.88),
      });
    }

    for (const slot of slots) {
      if (slot.sourcePageIndex === null) continue;
      const srcPage = srcDoc.getPage(slot.sourcePageIndex);
      const prep = await prepareEmbeddedSourcePage(outDoc, srcPage, embedCache, slot.sourcePageIndex);

      const scale = Math.min(
        slot.widthPt / Math.max(1, prep.visualWidth),
        slot.heightPt / Math.max(1, prep.visualHeight)
      );
      const fitW = prep.visualWidth * scale;
      const fitH = prep.visualHeight * scale;
      const drawX = slot.xPt + (slot.widthPt - fitW) / 2;
      const drawY = slot.yPt + (slot.heightPt - fitH) / 2;

      // White card fill + crisp cell border
      if (options.drawCellBorder) {
        outPage.drawRectangle({
          x: drawX,
          y: drawY,
          width: fitW,
          height: fitH,
          color: rgb(1, 1, 1),
          borderColor: rgb(0.76, 0.8, 0.86),
          borderWidth: 0.65,
        });
      }

      drawPreparedPageAtVisualOrigin(outPage, prep, drawX, drawY, scale);

      if (options.showPageBadges) {
        const badge = `Page ${slot.sourcePageIndex + 1}`;
        const bw = fontRegular.widthOfTextAtSize(badge, 7.5);
        outPage.drawText(badge, {
          x: drawX + (fitW - bw) / 2,
          y: Math.max(4, slot.yPt - 9.5),
          size: 7.5,
          font: fontRegular,
          color: rgb(0.38, 0.44, 0.52),
        });
      }

      // Draw crisp vector lined notes column when in 3-slides-notes mode
      if (slot.notesRectPt) {
        const nr = slot.notesRectPt;
        const topLineY = nr.yPt + nr.heightPt - 8;
        // Subtle checkbox / topic prompt line at top of notes block
        outPage.drawRectangle({
          x: nr.xPt,
          y: topLineY - 1,
          width: 6.5,
          height: 6.5,
          borderColor: rgb(0.58, 0.64, 0.72),
          borderWidth: 0.65,
        });
        outPage.drawLine({
          start: { x: nr.xPt + 11, y: topLineY - 1.5 },
          end: { x: nr.xPt + nr.widthPt, y: topLineY - 1.5 },
          thickness: 0.7,
          color: rgb(0.58, 0.64, 0.72),
        });

        for (let ly = topLineY - lineStepPt - 2; ly >= nr.yPt + 2; ly -= lineStepPt) {
          outPage.drawLine({
            start: { x: nr.xPt, y: ly },
            end: { x: nr.xPt + nr.widthPt, y: ly },
            thickness: 0.45,
            color: rgb(0.8, 0.84, 0.9),
          });
        }
      }
    }
  }

  const pdfBytes = await outDoc.save({ useObjectStreams: true });
  return {
    pdfBytes,
    sheetCount: plan.sheets.length,
    sourceCount: plan.sourcePagesUsed.length,
  };
}

/* ============================================================================
 * 2. SADDLE-STITCH BOOKLET IMPOSITION ENGINE
 * ========================================================================== */
export type BookletSignatureMode = 'all-in-one' | '16-page-sigs' | '32-page-sigs';
export type BookletBindingEdge = 'ltr-left' | 'rtl-right';
export type BookletDuplexFlip = 'short-edge' | 'long-edge-rotate-back';

export interface BookletOptions {
  sheetSize: PrintSheetSizeId; // Physical sheet (always Landscape spread holding 2 half-pages)
  signatureMode: BookletSignatureMode;
  bindingEdge: BookletBindingEdge;
  duplexFlip: BookletDuplexFlip;
  keepLastPageAsBackCover: boolean;
  outerMarginMm: number;
  spineGutterMm: number;
  creepPerSheetMm: number;
  drawFoldGuide: boolean;
  drawSheetSignatureMarks: boolean;
  scope: PrintPageScope;
  customRange: string;
}

export const DEFAULT_BOOKLET_OPTIONS: BookletOptions = {
  sheetSize: 'A4',
  signatureMode: 'all-in-one',
  bindingEdge: 'ltr-left',
  duplexFlip: 'short-edge',
  keepLastPageAsBackCover: false,
  outerMarginMm: 8,
  spineGutterMm: 6,
  creepPerSheetMm: 0.25,
  drawFoldGuide: true,
  drawSheetSignatureMarks: false,
  scope: 'all',
  customRange: '1-16',
};

export interface BookletSpreadItem {
  outputSpreadIndex: number; // 0-based output PDF page
  signatureNumber: number; // 1-based signature
  sheetInSignature: number; // 1-based physical paper sheet within signature
  totalSheetsInSignature: number;
  side: 'front' | 'back';
  leftSourcePage: number | null; // 0-based source page index or null for padded blank
  rightSourcePage: number | null;
  creepShiftPt: number;
}

export interface BookletPlanSummary {
  sheetWidthPt: number;
  sheetHeightPt: number;
  sourcePageCount: number;
  paddedBookletPages: number;
  blankPagesAdded: number;
  physicalPaperSheets: number;
  signatureCount: number;
  spreads: BookletSpreadItem[];
}

export function planBookletImposition(
  options: BookletOptions,
  totalPages: number,
  activePageIndex: number,
  selectedPages: number[]
): BookletPlanSummary {
  const scoped = resolvePrintScopedPages(
    options.scope,
    totalPages,
    activePageIndex,
    selectedPages,
    options.customRange
  );
  const { width: sheetW, height: sheetH } = resolveSheetSizePt(options.sheetSize, 'landscape');

  const n = scoped.length;
  const paddedTotal = Math.max(4, Math.ceil(Math.max(1, n) / 4) * 4);
  const blanksNeeded = paddedTotal - n;

  const sequence: (number | null)[] = [];
  if (options.keepLastPageAsBackCover && n >= 2 && blanksNeeded > 0) {
    for (let i = 0; i < n - 1; i++) sequence.push(scoped[i]);
    for (let b = 0; b < blanksNeeded; b++) sequence.push(null);
    sequence.push(scoped[n - 1]);
  } else {
    for (let i = 0; i < n; i++) sequence.push(scoped[i]);
    for (let b = 0; b < blanksNeeded; b++) sequence.push(null);
  }

  const maxSigPages =
    options.signatureMode === '16-page-sigs'
      ? 16
      : options.signatureMode === '32-page-sigs'
      ? 32
      : sequence.length;

  const chunks: (number | null)[][] = [];
  for (let offset = 0; offset < sequence.length; offset += maxSigPages) {
    const slice = sequence.slice(offset, offset + maxSigPages);
    while (slice.length % 4 !== 0) slice.push(null);
    chunks.push(slice);
  }

  const spreads: BookletSpreadItem[] = [];
  const creepStepPt = mmToPt(Math.max(0, options.creepPerSheetMm));

  chunks.forEach((sigPages, sigIdx) => {
    const S = sigPages.length;
    const sheetsInSig = S / 4;

    for (let k = 0; k < sheetsInSig; k++) {
      // Outer sheet k=0 shifts least; innermost sheet k=(sheetsInSig-1) shifts inward toward spine
      const creepShiftPt = k * creepStepPt;

      const frontOuterLeft = sigPages[S - 1 - 2 * k];
      const frontOuterRight = sigPages[2 * k];
      const backInnerLeft = sigPages[2 * k + 1];
      const backInnerRight = sigPages[S - 2 - 2 * k];

      const isRtl = options.bindingEdge === 'rtl-right';

      // Front side of physical sheet
      spreads.push({
        outputSpreadIndex: spreads.length,
        signatureNumber: sigIdx + 1,
        sheetInSignature: k + 1,
        totalSheetsInSignature: sheetsInSig,
        side: 'front',
        leftSourcePage: isRtl ? frontOuterRight : frontOuterLeft,
        rightSourcePage: isRtl ? frontOuterLeft : frontOuterRight,
        creepShiftPt,
      });

      // Back side of physical sheet
      spreads.push({
        outputSpreadIndex: spreads.length,
        signatureNumber: sigIdx + 1,
        sheetInSignature: k + 1,
        totalSheetsInSignature: sheetsInSig,
        side: 'back',
        leftSourcePage: isRtl ? backInnerRight : backInnerLeft,
        rightSourcePage: isRtl ? backInnerLeft : backInnerRight,
        creepShiftPt,
      });
    }
  });

  return {
    sheetWidthPt: sheetW,
    sheetHeightPt: sheetH,
    sourcePageCount: n,
    paddedBookletPages: sequence.length,
    blankPagesAdded: blanksNeeded,
    physicalPaperSheets: spreads.length / 2,
    signatureCount: chunks.length,
    spreads,
  };
}

export async function generateBookletPdf(
  sourceBytes: Uint8Array,
  options: BookletOptions,
  activePageIndex: number,
  selectedPages: number[],
  docTitle = 'Booklet'
): Promise<{ pdfBytes: Uint8Array; plan: BookletPlanSummary }> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const plan = planBookletImposition(options, totalPages, activePageIndex, selectedPages);

  const outDoc = await PDFDocument.create();
  outDoc.setCreator('pullMyDesk — Saddle-Stitch Booklet Maker');
  outDoc.setTitle(`${docTitle} (Saddle-Stitch Booklet)`);

  const fontRegular: PDFFont = await outDoc.embedFont(StandardFonts.Helvetica);
  const embedCache = new Map<number, Promise<PreparedSourcePage>>();

  const halfW = plan.sheetWidthPt / 2;
  const outerMarginPt = mmToPt(Math.max(0, options.outerMarginMm));
  const spineHalfPt = mmToPt(Math.max(0, options.spineGutterMm)) / 2;

  for (const spread of plan.spreads) {
    const outPage = outDoc.addPage([plan.sheetWidthPt, plan.sheetHeightPt]);
    const flipBack180 =
      spread.side === 'back' && options.duplexFlip === 'long-edge-rotate-back';

    // When flipping the entire back spread 180 deg for long-edge duplex printers,
    // left and right panels swap horizontally after physical paper rotation!
    const effectiveLeftSrc = flipBack180 ? spread.rightSourcePage : spread.leftSourcePage;
    const effectiveRightSrc = flipBack180 ? spread.leftSourcePage : spread.rightSourcePage;

    const halfAvailW = Math.max(
      30,
      halfW - outerMarginPt - spineHalfPt - spread.creepShiftPt
    );
    const halfAvailH = Math.max(30, plan.sheetHeightPt - outerMarginPt * 2);

    // Draw Left Half-Page (pushed inward toward center spine by creepShiftPt)
    if (effectiveLeftSrc !== null) {
      const srcPage = srcDoc.getPage(effectiveLeftSrc);
      const prep = await prepareEmbeddedSourcePage(outDoc, srcPage, embedCache, effectiveLeftSrc);
      const scale = Math.min(
        halfAvailW / Math.max(1, prep.visualWidth),
        halfAvailH / Math.max(1, prep.visualHeight)
      );
      const fitW = prep.visualWidth * scale;
      const fitH = prep.visualHeight * scale;
      // Align gently toward the spine edge so spread gutters stay uniform
      const boxLeft = outerMarginPt + spread.creepShiftPt;
      const drawX = boxLeft + (halfAvailW - fitW) / 2;
      const drawY = outerMarginPt + (halfAvailH - fitH) / 2;
      drawPreparedPageAtVisualOrigin(outPage, prep, drawX, drawY, scale, flipBack180);
    }

    // Draw Right Half-Page
    if (effectiveRightSrc !== null) {
      const srcPage = srcDoc.getPage(effectiveRightSrc);
      const prep = await prepareEmbeddedSourcePage(outDoc, srcPage, embedCache, effectiveRightSrc);
      const scale = Math.min(
        halfAvailW / Math.max(1, prep.visualWidth),
        halfAvailH / Math.max(1, prep.visualHeight)
      );
      const fitW = prep.visualWidth * scale;
      const fitH = prep.visualHeight * scale;
      const boxLeft = halfW + spineHalfPt;
      const drawX = boxLeft + (halfAvailW - fitW) / 2;
      const drawY = outerMarginPt + (halfAvailH - fitH) / 2;
      drawPreparedPageAtVisualOrigin(outPage, prep, drawX, drawY, scale, flipBack180);
    }

    // Center Spine Fold Line
    if (options.drawFoldGuide) {
      outPage.drawLine({
        start: { x: halfW, y: 8 },
        end: { x: halfW, y: plan.sheetHeightPt - 8 },
        thickness: 0.45,
        dashArray: [4, 4],
        color: rgb(0.75, 0.8, 0.86),
      });
    }

    // Optional Signature & Sheet Collation Micro-Mark at bottom fold margin
    if (options.drawSheetSignatureMarks) {
      const tag = `Sig ${spread.signatureNumber} - Sheet ${spread.sheetInSignature}/${spread.totalSheetsInSignature} (${spread.side.toUpperCase()})`;
      const tw = fontRegular.widthOfTextAtSize(tag, 6.5);
      outPage.drawText(tag, {
        x: halfW - tw / 2,
        y: 5,
        size: 6.5,
        font: fontRegular,
        color: rgb(0.55, 0.6, 0.68),
      });
    }
  }

  const pdfBytes = await outDoc.save({ useObjectStreams: true });
  return { pdfBytes, plan };
}

/* ============================================================================
 * 3. POSTER TILE SPLITTER ENGINE (1 LARGE PAGE -> M x N STANDARD SHEETS)
 * ========================================================================== */
export type PosterSizingMode = 'grid' | 'scale';

export interface PosterTileOptions {
  sizingMode: PosterSizingMode;
  cols: number;
  rows: number;
  scalePercent: number; // Used when sizingMode === 'scale', e.g. 200%, 300%
  sheetSize: PrintSheetSizeId;
  orientation: PrintOrientation;
  printerMarginMm: number; // Non-printable safe outer margin around each sheet
  overlapMm: number; // Glue/tape overlap strip shared between neighbor tiles
  drawCutMarks: boolean;
  drawTileLabels: boolean;
  includeAssemblyMapPage: boolean;
  scope: PrintPageScope;
  customRange: string;
}

export const DEFAULT_POSTER_OPTIONS: PosterTileOptions = {
  sizingMode: 'grid',
  cols: 2,
  rows: 2,
  scalePercent: 200,
  sheetSize: 'A4',
  orientation: 'auto',
  printerMarginMm: 8,
  overlapMm: 10,
  drawCutMarks: true,
  drawTileLabels: true,
  includeAssemblyMapPage: true,
  scope: 'current',
  customRange: '1',
};

export interface PosterSinglePagePlan {
  sourcePageIndex: number;
  sourceWidthPt: number;
  sourceHeightPt: number;
  sheetOrientation: 'portrait' | 'landscape';
  sheetWidthPt: number;
  sheetHeightPt: number;
  tileLiveWidthPt: number;
  tileLiveHeightPt: number;
  stepXPt: number;
  stepYPt: number;
  cols: number;
  rows: number;
  scaleFactor: number;
  posterTotalWidthPt: number;
  posterTotalHeightPt: number;
  assembledWidthMm: number;
  assembledHeightMm: number;
}

export interface PosterPlanSummary {
  pages: PosterSinglePagePlan[];
  totalTileSheets: number;
  totalOutputPagesWithMaps: number;
}

function planSinglePagePoster(
  sourcePageIndex: number,
  srcVisualW: number,
  srcVisualH: number,
  options: PosterTileOptions
): PosterSinglePagePlan {
  const chosenOrientation: 'portrait' | 'landscape' =
    options.orientation === 'auto'
      ? srcVisualW >= srcVisualH
        ? 'landscape'
        : 'portrait'
      : options.orientation;

  const { width: sheetW, height: sheetH } = resolveSheetSizePt(
    options.sheetSize,
    chosenOrientation
  );

  const marginPt = mmToPt(Math.max(3, options.printerMarginMm));
  const liveW = Math.max(60, sheetW - marginPt * 2);
  const liveH = Math.max(60, sheetH - marginPt * 2);
  const overlapPt = Math.min(liveW * 0.35, Math.min(liveH * 0.35, mmToPt(Math.max(0, options.overlapMm))));

  const stepX = Math.max(20, liveW - overlapPt);
  const stepY = Math.max(20, liveH - overlapPt);

  let cols = Math.max(1, Math.min(10, Math.round(options.cols || 2)));
  let rows = Math.max(1, Math.min(10, Math.round(options.rows || 2)));
  let scaleFactor = 1;

  if (options.sizingMode === 'scale') {
    scaleFactor = Math.max(0.25, Math.min(12, (options.scalePercent || 200) / 100));
    const targetW = srcVisualW * scaleFactor;
    const targetH = srcVisualH * scaleFactor;
    cols = targetW <= liveW ? 1 : 1 + Math.ceil((targetW - liveW) / stepX);
    rows = targetH <= liveH ? 1 : 1 + Math.ceil((targetH - liveH) / stepY);
    cols = Math.max(1, Math.min(12, cols));
    rows = Math.max(1, Math.min(12, rows));
  } else {
    const assembledCapW = liveW + Math.max(0, cols - 1) * stepX;
    const assembledCapH = liveH + Math.max(0, rows - 1) * stepY;
    scaleFactor = Math.min(
      assembledCapW / Math.max(1, srcVisualW),
      assembledCapH / Math.max(1, srcVisualH)
    );
  }

  const posterW = srcVisualW * scaleFactor;
  const posterH = srcVisualH * scaleFactor;

  return {
    sourcePageIndex,
    sourceWidthPt: srcVisualW,
    sourceHeightPt: srcVisualH,
    sheetOrientation: chosenOrientation,
    sheetWidthPt: sheetW,
    sheetHeightPt: sheetH,
    tileLiveWidthPt: liveW,
    tileLiveHeightPt: liveH,
    stepXPt: stepX,
    stepYPt: stepY,
    cols,
    rows,
    scaleFactor,
    posterTotalWidthPt: posterW,
    posterTotalHeightPt: posterH,
    assembledWidthMm: Math.round(ptToMm(posterW)),
    assembledHeightMm: Math.round(ptToMm(posterH)),
  };
}

export function planPosterTiling(
  options: PosterTileOptions,
  pagesDimensions: { width: number; height: number }[],
  activePageIndex: number,
  selectedPages: number[]
): PosterPlanSummary {
  const indices = resolvePrintScopedPages(
    options.scope,
    pagesDimensions.length,
    activePageIndex,
    selectedPages,
    options.customRange
  );

  const pages = indices.map((idx) => {
    const dims = pagesDimensions[idx] || { width: 595.28, height: 841.89 };
    return planSinglePagePoster(idx, dims.width, dims.height, options);
  });

  const totalTileSheets = pages.reduce((acc, p) => acc + p.cols * p.rows, 0);
  const mapCount = options.includeAssemblyMapPage ? pages.length : 0;

  return {
    pages,
    totalTileSheets,
    totalOutputPagesWithMaps: totalTileSheets + mapCount,
  };
}

function drawCornerCropMarks(
  page: PDFPage,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const len = 8;
  const gap = 2.5;
  const markColor = rgb(0.22, 0.27, 0.35);
  const thickness = 0.55;

  // Bottom-Left
  page.drawLine({ start: { x: x - gap - len, y }, end: { x: x - gap, y }, thickness, color: markColor });
  page.drawLine({ start: { x, y: y - gap - len }, end: { x, y: y - gap }, thickness, color: markColor });
  // Bottom-Right
  page.drawLine({ start: { x: x + w + gap, y }, end: { x: x + w + gap + len, y }, thickness, color: markColor });
  page.drawLine({ start: { x: x + w, y: y - gap - len }, end: { x: x + w, y: y - gap }, thickness, color: markColor });
  // Top-Left
  page.drawLine({ start: { x: x - gap - len, y: y + h }, end: { x: x - gap, y: y + h }, thickness, color: markColor });
  page.drawLine({ start: { x, y: y + h + gap }, end: { x, y: y + h + gap + len }, thickness, color: markColor });
  // Top-Right
  page.drawLine({ start: { x: x + w + gap, y: y + h }, end: { x: x + w + gap + len, y: y + h }, thickness, color: markColor });
  page.drawLine({ start: { x: x + w, y: y + h + gap }, end: { x: x + w, y: y + h + gap + len }, thickness, color: markColor });
}

export async function generatePosterTilesPdf(
  sourceBytes: Uint8Array,
  options: PosterTileOptions,
  activePageIndex: number,
  selectedPages: number[],
  docTitle = 'Poster'
): Promise<{ pdfBytes: Uint8Array; plan: PosterPlanSummary }> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const srcPages = srcDoc.getPages();

  const outDoc = await PDFDocument.create();
  outDoc.setCreator('pullMyDesk — Poster Tile Splitter');
  outDoc.setTitle(`${docTitle} (Poster Tiles)`);

  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const embedCache = new Map<number, Promise<PreparedSourcePage>>();

  const dims = srcPages.map((p) => {
    const crop = p.getCropBox();
    const rot = ((p.getRotation().angle % 360) + 360) % 360;
    const swapped = rot === 90 || rot === 270;
    return {
      width: swapped ? crop.height : crop.width,
      height: swapped ? crop.width : crop.height,
    };
  });

  const plan = planPosterTiling(options, dims, activePageIndex, selectedPages);
  const marginPt = mmToPt(Math.max(3, options.printerMarginMm));
  const overlapPt = mmToPt(Math.max(0, options.overlapMm));

  for (const pPlan of plan.pages) {
    const srcPage = srcDoc.getPage(pPlan.sourcePageIndex);
    const prep = await prepareEmbeddedSourcePage(outDoc, srcPage, embedCache, pPlan.sourcePageIndex);

    const gridCapW = pPlan.tileLiveWidthPt + Math.max(0, pPlan.cols - 1) * pPlan.stepXPt;
    const gridCapH = pPlan.tileLiveHeightPt + Math.max(0, pPlan.rows - 1) * pPlan.stepYPt;
    const centerOffsetX = (gridCapW - pPlan.posterTotalWidthPt) / 2;
    const centerOffsetY = (gridCapH - pPlan.posterTotalHeightPt) / 2;

    // Optional Page 1 Assembly Map Guide showing how R1-C1 .. Rm-Cn fit together
    if (options.includeAssemblyMapPage) {
      const mapPage = outDoc.addPage([pPlan.sheetWidthPt, pPlan.sheetHeightPt]);
      const headerY = pPlan.sheetHeightPt - marginPt - 14;
      mapPage.drawText(
        sanitizeAscii(
          `POSTER ASSEMBLY MAP — Page ${pPlan.sourcePageIndex + 1} (${pPlan.cols} × ${pPlan.rows} = ${
            pPlan.cols * pPlan.rows
          } ${options.sheetSize} Sheets)`
        ),
        {
          x: marginPt,
          y: headerY,
          size: 11,
          font: fontBold,
          color: rgb(0.12, 0.16, 0.24),
        }
      );

      const subInfo = `Assembled Size: ${pPlan.assembledWidthMm} × ${pPlan.assembledHeightMm} mm (${Math.round(
        pPlan.scaleFactor * 100
      )}% scale) • Overlap: ${options.overlapMm} mm • Print at 100% Actual Size`;
      mapPage.drawText(sanitizeAscii(subInfo), {
        x: marginPt,
        y: headerY - 14,
        size: 8.5,
        font: fontRegular,
        color: rgb(0.38, 0.44, 0.52),
      });

      const mapAvailW = pPlan.sheetWidthPt - marginPt * 2 - 20;
      const mapAvailH = pPlan.sheetHeightPt - marginPt * 2 - 54;
      const mapScale = Math.min(mapAvailW / gridCapW, mapAvailH / gridCapH);
      const mapOriginX = (pPlan.sheetWidthPt - gridCapW * mapScale) / 2;
      const mapOriginY = marginPt + 12 + (mapAvailH - gridCapH * mapScale) / 2;

      // Miniature background + scaled source page
      mapPage.drawRectangle({
        x: mapOriginX,
        y: mapOriginY,
        width: gridCapW * mapScale,
        height: gridCapH * mapScale,
        color: rgb(0.98, 0.99, 1),
        borderColor: rgb(0.75, 0.8, 0.88),
        borderWidth: 0.8,
      });

      drawPreparedPageAtVisualOrigin(
        mapPage,
        prep,
        mapOriginX + centerOffsetX * mapScale,
        mapOriginY + (gridCapH - centerOffsetY - pPlan.posterTotalHeightPt) * mapScale,
        pPlan.scaleFactor * mapScale
      );

      // Draw tile grid overlay with R#-C# labels
      for (let r = 0; r < pPlan.rows; r++) {
        for (let c = 0; c < pPlan.cols; c++) {
          const tileXInGrid = c * pPlan.stepXPt;
          const tileTopInGrid = r * pPlan.stepYPt;
          const tileBottomInGrid = gridCapH - tileTopInGrid - pPlan.tileLiveHeightPt;

          const rx = mapOriginX + tileXInGrid * mapScale;
          const ry = mapOriginY + tileBottomInGrid * mapScale;
          const rw = pPlan.tileLiveWidthPt * mapScale;
          const rh = pPlan.tileLiveHeightPt * mapScale;

          mapPage.drawRectangle({
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            borderColor: rgb(0.15, 0.39, 0.92),
            borderWidth: 0.9,
            borderDashArray: [3, 2],
          });

          const cellTag = `R${r + 1}-C${c + 1}`;
          const tw = fontBold.widthOfTextAtSize(cellTag, 8.5);
          mapPage.drawRectangle({
            x: rx + rw / 2 - tw / 2 - 4,
            y: ry + rh / 2 - 6,
            width: tw + 8,
            height: 13,
            color: rgb(0.1, 0.14, 0.23),
            opacity: 0.82,
          });
          mapPage.drawText(cellTag, {
            x: rx + rw / 2 - tw / 2,
            y: ry + rh / 2 - 2.5,
            size: 8.5,
            font: fontBold,
            color: rgb(1, 1, 1),
          });
        }
      }
    }

    // Generate each full-size vector tile sheet (Row-major Top-to-Bottom, Left-to-Right)
    for (let r = 0; r < pPlan.rows; r++) {
      for (let c = 0; c < pPlan.cols; c++) {
        const tilePage = outDoc.addPage([pPlan.sheetWidthPt, pPlan.sheetHeightPt]);
        const liveX = marginPt;
        const liveY = marginPt;
        const liveW = pPlan.tileLiveWidthPt;
        const liveH = pPlan.tileLiveHeightPt;

        // Top-down coordinates within total grid canvas:
        // Poster sits inside gridCap at topOffset = centerOffsetY, leftOffset = centerOffsetX.
        // Tile window covers X: [c * stepX, c * stepX + liveW],
        // and from top Y_top: [r * stepY, r * stepY + liveH].
        const posterLeftInTile = centerOffsetX - c * pPlan.stepXPt;
        const posterBottomFromTileTop = centerOffsetY + pPlan.posterTotalHeightPt - r * pPlan.stepYPt;
        const posterDrawX = liveX + posterLeftInTile;
        const posterDrawY = liveY + liveH - posterBottomFromTileTop;

        // Strictly clip vector content to the live printable tile box!
        tilePage.pushOperators(
          pushGraphicsState(),
          rectangle(liveX, liveY, liveW, liveH),
          clip(),
          endPath()
        );

        drawPreparedPageAtVisualOrigin(
          tilePage,
          prep,
          posterDrawX,
          posterDrawY,
          pPlan.scaleFactor
        );

        tilePage.pushOperators(popGraphicsState());

        // Cut marks & overlap alignment guides
        if (options.drawCutMarks) {
          drawCornerCropMarks(tilePage, liveX, liveY, liveW, liveH);
          tilePage.drawRectangle({
            x: liveX,
            y: liveY,
            width: liveW,
            height: liveH,
            borderColor: rgb(0.76, 0.8, 0.86),
            borderWidth: 0.4,
          });

          if (overlapPt > 0.5) {
            const guideColor = rgb(0.23, 0.51, 0.96);
            // Right glue seam guide (if another column to the right)
            if (c < pPlan.cols - 1) {
              const seamX = liveX + liveW - overlapPt;
              tilePage.drawLine({
                start: { x: seamX, y: liveY },
                end: { x: seamX, y: liveY + liveH },
                thickness: 0.45,
                dashArray: [3, 3],
                color: guideColor,
                opacity: 0.65,
              });
            }
            // Bottom glue seam guide (if another row below)
            if (r < pPlan.rows - 1) {
              const seamY = liveY + overlapPt;
              tilePage.drawLine({
                start: { x: liveX, y: seamY },
                end: { x: liveX + liveW, y: seamY },
                thickness: 0.45,
                dashArray: [3, 3],
                color: guideColor,
                opacity: 0.65,
              });
            }
          }
        }

        // Micro Tile Coordinate Label in outer trim margin
        if (options.drawTileLabels) {
          const tileNumber = r * pPlan.cols + c + 1;
          const totalTiles = pPlan.cols * pPlan.rows;
          const label = sanitizeAscii(
            `Tile R${r + 1}-C${c + 1} (#${tileNumber}/${totalTiles}) • Row ${r + 1}/${pPlan.rows}, Col ${
              c + 1
            }/${pPlan.cols}${options.overlapMm > 0 ? ` • Overlap ${options.overlapMm}mm` : ''}`
          );
          tilePage.drawText(label, {
            x: liveX,
            y: Math.max(3, liveY - 7.5),
            size: 6.5,
            font: fontRegular,
            color: rgb(0.45, 0.5, 0.58),
          });
        }
      }
    }
  }

  const pdfBytes = await outDoc.save({ useObjectStreams: true });
  return { pdfBytes, plan };
}


/* ============================================================================
 * 4. STANDARD PRINT DIALOG ENGINE (1-Page-Per-Sheet, Copies, Odd/Even, Grayscale)
 *    + Cross-Browser / Tauri WebView2 Native OS Print Dispatcher
 * ========================================================================== */
export type StandardPrintSubset = 'all' | 'odd' | 'even';
export type StandardPrintScaling = 'fit' | 'actual' | 'shrink' | 'custom';
export type StandardPrintColorMode = 'color' | 'grayscale';

export interface StandardPrintOptions {
  scope: PrintPageScope;
  customRange: string;
  subset: StandardPrintSubset;
  reverseOrder: boolean;
  copies: number;
  collate: boolean;
  sheetSize: 'auto' | PrintSheetSizeId;
  orientation: PrintOrientation;
  scalingMode: StandardPrintScaling;
  customScalePercent: number;
  marginMm: number;
  centerOnPage: boolean;
  colorMode: StandardPrintColorMode;
  printDpi: 200 | 300;
}

export const DEFAULT_STANDARD_PRINT_OPTIONS: StandardPrintOptions = {
  scope: 'all',
  customRange: '',
  subset: 'all',
  reverseOrder: false,
  copies: 1,
  collate: true,
  sheetSize: 'auto',
  orientation: 'auto',
  scalingMode: 'fit',
  customScalePercent: 100,
  marginMm: 6,
  centerOnPage: true,
  colorMode: 'color',
  printDpi: 200,
};

export interface StandardPrintSheetPlan {
  sheetNumber: number; // 1-based output sheet index
  sourcePageIndex: number; // 0-based source page index
  copyIndex: number; // 1-based copy #
  sheetWidthPt: number;
  sheetHeightPt: number;
  marginPt: number;
  sourceWidthPt: number;
  sourceHeightPt: number;
  scale: number;
  drawWidthPt: number;
  drawHeightPt: number;
  drawXPt: number;
  drawYPt: number;
}

export interface StandardPrintPlan {
  uniqueSourcePages: number[];
  sheets: StandardPrintSheetPlan[];
  totalOutputSheets: number;
}

export function planStandardPrint(
  options: StandardPrintOptions,
  pageDims: { width: number; height: number }[],
  activePageIndex: number,
  selectedPages: number[]
): StandardPrintPlan {
  const totalPages = Math.max(1, pageDims.length);
  let basePages = resolvePrintScopedPages(
    options.scope,
    totalPages,
    activePageIndex,
    selectedPages,
    options.customRange
  );

  // Odd / Even filter (based on 1-based page number)
  if (options.subset === 'odd') {
    basePages = basePages.filter((idx) => (idx + 1) % 2 === 1);
  } else if (options.subset === 'even') {
    basePages = basePages.filter((idx) => (idx + 1) % 2 === 0);
  }

  if (options.reverseOrder) {
    basePages = [...basePages].reverse();
  }

  const copies = Math.max(1, Math.min(99, Math.round(options.copies || 1)));
  const marginPt = Math.max(0, Math.min(mmToPt(30), mmToPt(options.marginMm || 0)));

  // Expand copies (Collated: 1,2,3 · 1,2,3 | Uncollated: 1,1 · 2,2 · 3,3)
  const sequence: { sourcePageIndex: number; copyIndex: number }[] = [];
  if (options.collate) {
    for (let c = 1; c <= copies; c++) {
      for (const pIdx of basePages) {
        sequence.push({ sourcePageIndex: pIdx, copyIndex: c });
      }
    }
  } else {
    for (const pIdx of basePages) {
      for (let c = 1; c <= copies; c++) {
        sequence.push({ sourcePageIndex: pIdx, copyIndex: c });
      }
    }
  }

  const sheets: StandardPrintSheetPlan[] = sequence.map((item, i) => {
    const dim = pageDims[item.sourcePageIndex] || { width: 595.28, height: 841.89 };
    const srcW = Math.max(1, dim.width);
    const srcH = Math.max(1, dim.height);
    const srcIsLandscape = srcW > srcH;

    let sheetW: number;
    let sheetH: number;
    if (options.sheetSize === 'auto') {
      if (options.orientation === 'landscape') {
        sheetW = Math.max(srcW, srcH);
        sheetH = Math.min(srcW, srcH);
      } else if (options.orientation === 'portrait') {
        sheetW = Math.min(srcW, srcH);
        sheetH = Math.max(srcW, srcH);
      } else {
        sheetW = srcW;
        sheetH = srcH;
      }
    } else {
      const resolvedOrient: 'portrait' | 'landscape' =
        options.orientation === 'auto'
          ? srcIsLandscape
            ? 'landscape'
            : 'portrait'
          : options.orientation;
      const sz = resolveSheetSizePt(options.sheetSize, resolvedOrient);
      sheetW = sz.width;
      sheetH = sz.height;
    }

    const effectiveMargin = options.scalingMode === 'actual' ? 0 : marginPt;
    const availW = Math.max(10, sheetW - effectiveMargin * 2);
    const availH = Math.max(10, sheetH - effectiveMargin * 2);
    const fitScale = Math.min(availW / srcW, availH / srcH);

    let scale = 1;
    if (options.scalingMode === 'fit') {
      scale = fitScale;
    } else if (options.scalingMode === 'shrink') {
      scale = Math.min(1, fitScale);
    } else if (options.scalingMode === 'custom') {
      scale = Math.max(0.25, Math.min(4, (options.customScalePercent || 100) / 100));
    } else {
      scale = 1; // actual size 100%
    }

    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const drawX = options.centerOnPage ? (sheetW - drawW) / 2 : effectiveMargin;
    const drawY = options.centerOnPage ? (sheetH - drawH) / 2 : sheetH - effectiveMargin - drawH;

    return {
      sheetNumber: i + 1,
      sourcePageIndex: item.sourcePageIndex,
      copyIndex: item.copyIndex,
      sheetWidthPt: sheetW,
      sheetHeightPt: sheetH,
      marginPt: effectiveMargin,
      sourceWidthPt: srcW,
      sourceHeightPt: srcH,
      scale,
      drawWidthPt: drawW,
      drawHeightPt: drawH,
      drawXPt: drawX,
      drawYPt: drawY,
    };
  });

  return {
    uniqueSourcePages: basePages,
    sheets,
    totalOutputSheets: sheets.length,
  };
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to encode print sheet canvas.'));
        return;
      }
      blob
        .arrayBuffer()
        .then((ab) => resolve(new Uint8Array(ab)))
        .catch(reject);
    }, 'image/png');
  });
}

function convertCanvasToGrayscale(ctx: CanvasRenderingContext2D, w: number, h: number): void {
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

export async function generateStandardPrintPdf(
  sourceBytes: Uint8Array,
  options: StandardPrintOptions,
  activePageIndex: number,
  selectedPages: number[],
  docTitle = 'Document',
  onProgress?: (msg: string) => void
): Promise<{ pdfBytes: Uint8Array; plan: StandardPrintPlan }> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const srcPages = srcDoc.getPages();
  const pageDims = srcPages.map((p) => {
    const crop = p.getCropBox();
    const rot = ((p.getRotation().angle % 360) + 360) % 360;
    const swapped = rot === 90 || rot === 270;
    return {
      width: swapped ? crop.height : crop.width,
      height: swapped ? crop.width : crop.height,
    };
  });

  const plan = planStandardPrint(options, pageDims, activePageIndex, selectedPages);
  if (plan.sheets.length === 0) {
    throw new Error('No pages match the selected print page range / odd-even filter.');
  }

  const outDoc = await PDFDocument.create();
  outDoc.setTitle(`${sanitizeAscii(docTitle)} — Print Job`);
  outDoc.setProducer('pullMyDesk Print Engine');

  if (options.colorMode === 'grayscale') {
    // True Grayscale (Eco B&W) print PDF rendered cleanly per unique source page
    const proxy = await openPdfForRendering(sourceBytes);
    try {
      const dpiScale = (options.printDpi || 200) / 72;
      const grayImgCache = new Map<number, Awaited<ReturnType<typeof outDoc.embedPng>>>();

      for (let i = 0; i < plan.sheets.length; i++) {
        const sh = plan.sheets[i];
        let embeddedImg = grayImgCache.get(sh.sourcePageIndex);
        if (!embeddedImg) {
          onProgress?.(`Converting Page ${sh.sourcePageIndex + 1} to Grayscale…`);
          const page = await proxy.getPage(sh.sourcePageIndex + 1);
          const vp = page.getViewport({ scale: dpiScale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error('Canvas 2D context unavailable.');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          convertCanvasToGrayscale(ctx, canvas.width, canvas.height);
          const pngBytes = await canvasToPngBytes(canvas);
          embeddedImg = await outDoc.embedPng(pngBytes);
          grayImgCache.set(sh.sourcePageIndex, embeddedImg);
        }

        const outPage = outDoc.addPage([sh.sheetWidthPt, sh.sheetHeightPt]);
        outPage.drawImage(embeddedImg, {
          x: sh.drawXPt,
          y: sh.drawYPt,
          width: sh.drawWidthPt,
          height: sh.drawHeightPt,
        });
      }
    } finally {
      proxy.destroy();
    }
  } else {
    // 100% Vector Color print PDF
    const embedCache = new Map<number, Promise<PreparedSourcePage>>();
    for (let i = 0; i < plan.sheets.length; i++) {
      const sh = plan.sheets[i];
      onProgress?.(`Preparing print sheet ${i + 1} / ${plan.sheets.length}…`);
      const srcPage = srcPages[sh.sourcePageIndex];
      const prep = await prepareEmbeddedSourcePage(outDoc, srcPage, embedCache, sh.sourcePageIndex);
      const outPage = outDoc.addPage([sh.sheetWidthPt, sh.sheetHeightPt]);

      if (sh.marginPt > 0) {
        outPage.pushOperators(
          pushGraphicsState(),
          rectangle(
            sh.marginPt,
            sh.marginPt,
            Math.max(1, sh.sheetWidthPt - sh.marginPt * 2),
            Math.max(1, sh.sheetHeightPt - sh.marginPt * 2)
          ),
          clip(),
          endPath()
        );
      }

      drawPreparedPageAtVisualOrigin(outPage, prep, sh.drawXPt, sh.drawYPt, sh.scale);

      if (sh.marginPt > 0) {
        outPage.pushOperators(popGraphicsState());
      }
    }
  }

  const pdfBytes = await outDoc.save({ useObjectStreams: true });
  return { pdfBytes, plan };
}

/**
 * Cross-browser & Tauri WebView2 / Firefox / Safari / Chrome / Android native print dispatcher.
 * Renders every page of `pdfBytes` into crisp high-DPI printable sheets inside a dedicated
 * same-origin hidden print iframe with exact `@page` CSS dimensions, then triggers the OS Print Dialog.
 */
export async function printPdfWithNativeDialog(
  pdfBytes: Uint8Array,
  options?: {
    title?: string;
    dpi?: 200 | 300;
    grayscale?: boolean;
    onProgress?: (msg: string) => void;
  }
): Promise<void> {
  const dpi = options?.dpi ?? 200;
  const dpiScale = dpi / 72;
  const title = (options?.title || 'pullMyDesk Document').replace(/[<>]/g, '');

  const proxy = await openPdfForRendering(pdfBytes);
  const renderedSheets: { dataUrl: string; widthMm: number; heightMm: number }[] = [];

  try {
    const numPages = proxy.numPages;
    for (let p = 1; p <= numPages; p++) {
      options?.onProgress?.(`Rendering sheet ${p} of ${numPages} (${dpi} DPI) for printer…`);
      const page = await proxy.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const hiVp = page.getViewport({ scale: dpiScale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(hiVp.width));
      canvas.height = Math.max(1, Math.round(hiVp.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: Boolean(options?.grayscale) });
      if (!ctx) throw new Error('Canvas context unavailable for printing.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: hiVp }).promise;

      if (options?.grayscale) {
        convertCanvasToGrayscale(ctx, canvas.width, canvas.height);
      }

      renderedSheets.push({
        dataUrl: canvas.toDataURL('image/png'),
        widthMm: ptToMm(baseVp.width),
        heightMm: ptToMm(baseVp.height),
      });
    }
  } finally {
    proxy.destroy();
  }

  if (renderedSheets.length === 0) {
    throw new Error('No pages available to print.');
  }

  options?.onProgress?.('Opening system Print dialog…');

  // Remove any stale print iframe from a previous job
  const prev = document.getElementById('localpdf-native-print-frame');
  if (prev) prev.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'localpdf-native-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    throw new Error('Could not initialize native print frame.');
  }

  const firstW = renderedSheets[0].widthMm.toFixed(2);
  const firstH = renderedSheets[0].heightMm.toFixed(2);

  // Build per-page named @page rules so mixed portrait/landscape PDFs print faithfully
  const pageRules = renderedSheets
    .map(
      (s, idx) =>
        `@page sheet_${idx} { size: ${s.widthMm.toFixed(2)}mm ${s.heightMm.toFixed(2)}mm; margin: 0; }`
    )
    .join('\n');

  const sheetMarkup = renderedSheets
    .map(
      (s, idx) =>
        `<div class="print-sheet" style="page: sheet_${idx}; width:${s.widthMm.toFixed(
          2
        )}mm; height:${s.heightMm.toFixed(2)}mm;"><img src="${s.dataUrl}" alt="Sheet ${idx + 1}" /></div>`
    )
    .join('\n');

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  @page { size: ${firstW}mm ${firstH}mm; margin: 0; }
  ${pageRules}
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #ffffff; margin: 0; padding: 0; }
  .print-sheet {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    page-break-after: always;
    break-after: page;
  }
  .print-sheet:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .print-sheet img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
</head>
<body>${sheetMarkup}</body>
</html>`);
  doc.close();

  // Wait for every rendered sheet image to finish decoding before triggering native print()
  const imgs = Array.from(doc.images);
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((res) => {
            img.onload = () => res();
            img.onerror = () => res();
          })
    )
  );

  const printWin = iframe.contentWindow;
  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.remove();
    }, 1500);
  };
  printWin.addEventListener('afterprint', cleanup, { once: true });
  printWin.focus();
  printWin.print();
  // Safety cleanup if browser doesn't fire afterprint
  setTimeout(cleanup, 120_000);
}
