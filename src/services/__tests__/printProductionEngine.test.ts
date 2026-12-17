import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  DEFAULT_BOOKLET_OPTIONS,
  DEFAULT_NUP_OPTIONS,
  DEFAULT_POSTER_OPTIONS,
  DEFAULT_STANDARD_PRINT_OPTIONS,
  generateBookletPdf,
  generateNUpHandoutPdf,
  generatePosterTilesPdf,
  generateStandardPrintPdf,
  planBookletImposition,
  planNUpHandout,
  planPosterTiling,
  planStandardPrint,
} from '../printProductionEngine';

async function createMultiPageTestPdf(pageCount: number, w = 595.28, h = 841.89): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pageCount; i++) {
    const p = doc.addPage([w, h]);
    p.drawText(`Test Page ${i + 1} of ${pageCount}`, { x: 50, y: h - 80, size: 18, font });
  }
  return doc.save();
}

describe('Print Production & Standard Print Dialog Engine', () => {
  it('plans Standard Print with odd/even filter, reverse order, and collated vs uncollated copies', () => {
    const dims = Array.from({ length: 6 }, () => ({ width: 595.28, height: 841.89 }));

    // Odd pages only, reversed, 2 copies collated -> [5,3,1, 5,3,1] (0-based: [4,2,0, 4,2,0])
    const collated = planStandardPrint(
      {
        ...DEFAULT_STANDARD_PRINT_OPTIONS,
        subset: 'odd',
        reverseOrder: true,
        copies: 2,
        collate: true,
      },
      dims,
      0,
      []
    );
    expect(collated.uniqueSourcePages).toEqual([4, 2, 0]);
    expect(collated.sheets.map((s) => s.sourcePageIndex)).toEqual([4, 2, 0, 4, 2, 0]);
    expect(collated.totalOutputSheets).toBe(6);

    // Even pages only, 2 copies uncollated -> [2,2, 4,4, 6,6] (0-based: [1,1, 3,3, 5,5])
    const uncollated = planStandardPrint(
      {
        ...DEFAULT_STANDARD_PRINT_OPTIONS,
        subset: 'even',
        copies: 2,
        collate: false,
      },
      dims,
      0,
      []
    );
    expect(uncollated.sheets.map((s) => s.sourcePageIndex)).toEqual([1, 1, 3, 3, 5, 5]);
  });

  it('computes Standard Print scaling accurately (Fit, Actual 100%, Shrink, Custom %)', () => {
    // Large A3 source page onto A4 portrait sheet
    const dims = [{ width: 841.89, height: 1190.55 }];

    const fit = planStandardPrint(
      { ...DEFAULT_STANDARD_PRINT_OPTIONS, sheetSize: 'A4', orientation: 'portrait', scalingMode: 'fit', marginMm: 10 },
      dims,
      0,
      []
    );
    expect(fit.sheets[0].scale).toBeLessThan(0.7);
    expect(fit.sheets[0].drawWidthPt).toBeLessThanOrEqual(fit.sheets[0].sheetWidthPt);

    const actual = planStandardPrint(
      { ...DEFAULT_STANDARD_PRINT_OPTIONS, sheetSize: 'A4', orientation: 'portrait', scalingMode: 'actual' },
      dims,
      0,
      []
    );
    expect(actual.sheets[0].scale).toBe(1);
    expect(actual.sheets[0].marginPt).toBe(0);

    const custom = planStandardPrint(
      { ...DEFAULT_STANDARD_PRINT_OPTIONS, sheetSize: 'A4', scalingMode: 'custom', customScalePercent: 50 },
      dims,
      0,
      []
    );
    expect(custom.sheets[0].scale).toBeCloseTo(0.5, 4);
  });

  it('generates real vector Standard Print PDF with exact output sheet count & dimensions', async () => {
    const src = await createMultiPageTestPdf(4);
    const { pdfBytes, plan } = await generateStandardPrintPdf(
      src,
      {
        ...DEFAULT_STANDARD_PRINT_OPTIONS,
        scope: 'range',
        customRange: '1-3',
        copies: 2,
        collate: true,
        sheetSize: 'Letter',
        orientation: 'landscape',
      },
      0,
      [],
      'InvoiceDeck'
    );
    expect(plan.totalOutputSheets).toBe(6);
    const outDoc = await PDFDocument.load(pdfBytes);
    expect(outDoc.getPageCount()).toBe(6);
    const p0 = outDoc.getPage(0).getSize();
    expect(p0.width).toBeCloseTo(792, 0);
    expect(p0.height).toBeCloseTo(612, 0);
  });

  it('imposes N-Up 4-Up and 3-Slides+Notes vector handouts cleanly', async () => {
    const src = await createMultiPageTestPdf(7);
    const plan4 = planNUpHandout({ ...DEFAULT_NUP_OPTIONS, preset: '4-up' }, 7, 0, []);
    expect(plan4.sheets.length).toBe(2);

    const { pdfBytes, sheetCount, sourceCount } = await generateNUpHandoutPdf(
      src,
      { ...DEFAULT_NUP_OPTIONS, preset: '3-slides-notes', sheetSize: 'A4' },
      0,
      [],
      'Lecture'
    );
    expect(sourceCount).toBe(7);
    expect(sheetCount).toBe(3); // ceil(7 / 3) = 3 sheets
    const outDoc = await PDFDocument.load(pdfBytes);
    expect(outDoc.getPageCount()).toBe(3);
  });

  it('imposes Saddle-Stitch Booklet with multiple-of-4 padding & correct spread pairing', async () => {
    // 6-page doc pads to 8 pages -> 2 physical duplex sheets -> 4 spreads:
    // Front 1: [blank(8), p1], Back 1: [p2, blank(7)], Front 2: [p6, p3], Back 2: [p4, p5]
    const plan = planBookletImposition(
      { ...DEFAULT_BOOKLET_OPTIONS, keepLastPageAsBackCover: false },
      6,
      0,
      []
    );
    expect(plan.paddedBookletPages).toBe(8);
    expect(plan.physicalPaperSheets).toBe(2);
    expect(plan.spreads.length).toBe(4);
    expect(plan.spreads[0].leftSourcePage).toBeNull();
    expect(plan.spreads[0].rightSourcePage).toBe(0); // Page 1
    expect(plan.spreads[1].leftSourcePage).toBe(1); // Page 2

    const src = await createMultiPageTestPdf(6);
    const { pdfBytes } = await generateBookletPdf(src, DEFAULT_BOOKLET_OPTIONS, 0, [], 'Zine');
    const outDoc = await PDFDocument.load(pdfBytes);
    expect(outDoc.getPageCount()).toBe(4);
  });

  it('slices a large page into 2x2 Poster Tiles + Page 1 Assembly Map', async () => {
    const src = await createMultiPageTestPdf(1, 1190.55, 1683.78); // A2 drawing
    const plan = planPosterTiling(
      {
        ...DEFAULT_POSTER_OPTIONS,
        sizingMode: 'grid',
        cols: 2,
        rows: 2,
        overlapMm: 10,
        includeAssemblyMapPage: true,
      },
      [{ width: 1190.55, height: 1683.78 }],
      0,
      []
    );
    expect(plan.totalTileSheets).toBe(4);

    const { pdfBytes } = await generatePosterTilesPdf(
      src,
      {
        ...DEFAULT_POSTER_OPTIONS,
        sizingMode: 'grid',
        cols: 2,
        rows: 2,
        overlapMm: 10,
        includeAssemblyMapPage: true,
      },
      0,
      [],
      'Blueprint'
    );
    const outDoc = await PDFDocument.load(pdfBytes);
    expect(outDoc.getPageCount()).toBe(5); // 1 Assembly Map + 4 tiles
  });
});
