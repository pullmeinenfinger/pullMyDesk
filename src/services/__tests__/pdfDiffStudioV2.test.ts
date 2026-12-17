import { describe, it, expect } from 'vitest';
import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { createBlankPdfBytes } from '../documentTabsEngine';
import {
  buildExportableRedlinePdf,
  buildPageChangeItems,
  clusterVisualDiffRegions,
  computeInlineWordDiff,
  computeSpatialLineLcsDiff,
  exportDiffChangeLogCsv,
  filterDiffChanges,
  generateSampleRevisedPdfV2,
} from '../pdfDiffStudioEngine';
import type { DiffChangeItem, PdfPageDiffReport } from '../../types/pdf';

async function loadLocalAsset(relFromTestFile: string): Promise<Uint8Array> {
  const fsSpec = 'node:fs';
  const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
    readFileSync: (url: URL) => Uint8Array;
  };
  const buf = fsMod.readFileSync(new URL(relFromTestFile, import.meta.url));
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

async function extractTextWithPdfJs(pdfBytes: Uint8Array): Promise<string> {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    '../../../node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).href;
  const task = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    useWorkerFetch: false,
    isEvalSupported: false,
  });
  const proxy = await task.promise;
  let all = '';
  for (let p = 1; p <= proxy.numPages; p++) {
    const pg = await proxy.getPage(p);
    const tc = await pg.getTextContent();
    all += tc.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
  }
  await proxy.destroy();
  return all;
}

describe('PDF Diff Studio v2 — Spatial Diff, Change Navigator & Exportable Redline PDF', () => {
  it('computeInlineWordDiff pinpoints exact altered words and figures', () => {
    const tokens = computeInlineWordDiff(
      'Payment due Net-30 with cap $100,000 USD.',
      'Payment due Net-45 with cap $250,000 USD.'
    );
    expect(tokens.some((t) => t.kind === 'removed' && t.text.includes('Net-30'))).toBe(true);
    expect(tokens.some((t) => t.kind === 'added' && t.text.includes('Net-45'))).toBe(true);
    expect(tokens.some((t) => t.kind === 'removed' && t.text.includes('$100,000'))).toBe(true);
    expect(tokens.some((t) => t.kind === 'added' && t.text.includes('$250,000'))).toBe(true);
    expect(tokens.some((t) => t.kind === 'equal' && t.text.includes('Payment due'))).toBe(true);
  });

  it('clusterVisualDiffRegions clusters distinct altered zones and ignores 1-cell speckle noise', () => {
    const cols = 48;
    const rows = 64;
    const mask = new Uint8Array(cols * rows);
    // Cluster 1: top-left 3x3 block
    for (let r = 4; r <= 6; r++) for (let c = 5; c <= 7; c++) mask[r * cols + c] = 1;
    // Cluster 2: bottom-right 4x3 block
    for (let r = 48; r <= 50; r++) for (let c = 30; c <= 33; c++) mask[r * cols + c] = 1;
    // Isolated single noise cell
    mask[20 * cols + 20] = 1;

    const regions = clusterVisualDiffRegions(mask, cols, rows);
    expect(regions).toHaveLength(2);
    expect(regions[0].yPercent).toBeLessThan(20);
    expect(regions[1].yPercent).toBeGreaterThan(70);
  });

  it('spatial line diff + buildPageChangeItems + filterDiffChanges pair modified clauses & non-overlapping visual regions', () => {
    const linesA = [
      { text: 'Section 1 — Terms', rect: { xPercent: 8, yPercent: 10, widthPercent: 40, heightPercent: 3 } },
      { text: 'Liability cap is $100,000 USD', rect: { xPercent: 8, yPercent: 20, widthPercent: 55, heightPercent: 3 } },
      { text: 'Old deprecated clause', rect: { xPercent: 8, yPercent: 35, widthPercent: 40, heightPercent: 3 } },
    ];
    const linesB = [
      { text: 'Section 1 — Terms', rect: { xPercent: 8, yPercent: 10, widthPercent: 40, heightPercent: 3 } },
      { text: 'Liability cap is $250,000 USD', rect: { xPercent: 8, yPercent: 20, widthPercent: 55, heightPercent: 3 } },
      { text: 'New ZUGFeRD XML invoicing requirement', rect: { xPercent: 8, yPercent: 50, widthPercent: 60, heightPercent: 3 } },
    ];

    const chunks = computeSpatialLineLcsDiff(linesA, linesB);
    const { items, nextNumber } = buildPageChangeItems({
      pageIndex: 0,
      chunks,
      visualRegions: [
        // Overlaps text box at y=20 -> should be deduplicated
        { xPercent: 8, yPercent: 20, widthPercent: 55, heightPercent: 3 },
        // Distinct graphic logo change at y=80 -> should become a 'visual' item
        { xPercent: 70, yPercent: 80, widthPercent: 20, heightPercent: 10 },
      ],
      startNumber: 1,
    });

    expect(nextNumber).toBe(items.length + 1);
    expect(items.some((i) => i.kind === 'modified' && (i.wordTokens?.length || 0) > 0)).toBe(true);
    expect(items.some((i) => i.kind === 'removed' && i.beforeText === 'Old deprecated clause')).toBe(true);
    expect(items.some((i) => i.kind === 'added' && i.afterText?.includes('ZUGFeRD'))).toBe(true);
    expect(items.filter((i) => i.kind === 'visual')).toHaveLength(1);

    expect(filterDiffChanges(items, 'modified', '')).toHaveLength(1);
    expect(filterDiffChanges(items, 'all', 'ZUGFeRD')).toHaveLength(1);
  });

  it('buildExportableRedlinePdf creates Annotated Revised & Side-by-Side Spread PDFs with Unicode summary, popup annotations & CSV log', async () => {
    const basePdf = await createBlankPdfBytes('Original-Contract.pdf');
    const revisedPdf = await generateSampleRevisedPdfV2(basePdf);
    const notoSans = await loadLocalAsset('../../../public/fonts/NotoSans-Regular.ttf');

    const changes: DiffChangeItem[] = [
      {
        id: 'chg-1',
        number: 1,
        pageIndex: 0,
        pageNumber: 1,
        kind: 'modified',
        beforeText: 'İstanbul Şişli — ₺100.000',
        afterText: 'München Straße — €250.000',
        rectA: { xPercent: 8, yPercent: 75, widthPercent: 65, heightPercent: 5 },
        rectB: { xPercent: 8, yPercent: 75, widthPercent: 65, heightPercent: 5 },
      },
      {
        id: 'chg-2',
        number: 2,
        pageIndex: 0,
        pageNumber: 1,
        kind: 'added',
        afterText: 'REVISED COUNTERPARTY ADDENDUM (REV 2.1)',
        rectB: { xPercent: 8, yPercent: 84, widthPercent: 72, heightPercent: 4 },
      },
    ];

    const reports: PdfPageDiffReport[] = [
      {
        pageNumber: 1,
        pageIndex: 0,
        addedCount: 1,
        removedCount: 0,
        modifiedCount: 1,
        visualRegionCount: 0,
        pixelDiffPercent: 4.2,
        chunks: [],
        changes,
        leftImgUrl: '',
        rightImgUrl: '',
        heatmapImgUrl: '',
        hasPageA: true,
        hasPageB: true,
      },
    ];

    // 1. Annotated Revised PDF: Cover Page + Annotated Revised Page 1 with interactive /Annots
    const annotatedBytes = await buildExportableRedlinePdf({
      docAName: 'Original-Contract.pdf',
      docBName: 'Revised-Rev2.pdf',
      bytesA: basePdf,
      bytesB: revisedPdf,
      reports,
      changes,
      layout: 'annotated-revised',
      includeSummaryCover: true,
      customFontBytes: notoSans,
    });
    const parsedAnnotated = await PDFDocument.load(annotatedBytes);
    expect(parsedAnnotated.getPageCount()).toBe(2);
    const annotsOnPage2 = parsedAnnotated
      .getPage(1)
      .node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    expect(annotsOnPage2?.size()).toBe(2);

    const extractedCoverText = await extractTextWithPdfJs(annotatedBytes);
    expect(extractedCoverText).toContain('PDF REDLINE COMPARISON REPORT');
    expect(extractedCoverText).toContain('İstanbul');
    expect(extractedCoverText).toContain('Şişli');
    expect(extractedCoverText).toContain('München');

    // 2. Side-by-Side Spread PDF (Landscape A4)
    const spreadBytes = await buildExportableRedlinePdf({
      docAName: 'Original-Contract.pdf',
      docBName: 'Revised-Rev2.pdf',
      bytesA: basePdf,
      bytesB: revisedPdf,
      reports,
      changes,
      layout: 'side-by-side-spread',
      includeSummaryCover: true,
      customFontBytes: notoSans,
    });
    const parsedSpread = await PDFDocument.load(spreadBytes);
    expect(parsedSpread.getPageCount()).toBe(2);
    const spreadSize = parsedSpread.getPage(1).getSize();
    expect(spreadSize.width).toBeGreaterThan(spreadSize.height); // Landscape spread!

    // 3. CSV Audit Log
    const csv = exportDiffChangeLogCsv(changes, 'Original-Contract.pdf', 'Revised-Rev2.pdf');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('#1,1,MODIFIED');
    expect(csv).toContain('İstanbul Şişli');
  });
});
