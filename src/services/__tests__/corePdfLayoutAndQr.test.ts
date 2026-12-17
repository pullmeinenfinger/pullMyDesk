import { describe, expect, it } from 'vitest';
import { PDFDict, PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import {
  appendPdfDocument,
  deletePdfPages,
  duplicatePdfPages,
  reorderPdfPage,
  rotatePdfPages,
} from '../pdfEngine';
import {
  DEFAULT_NUMBERING_OPTIONS,
  DEFAULT_WATERMARK_OPTIONS,
  applyCropMarginsToPdf,
  applyPageNumberingAndBates,
  applyWatermarkToPdf,
  parsePageRangeSpec,
  splitOrExtractPdfBytes,
} from '../pageLayoutEngine';
import { encodeQrMatrix, renderQrCodeSvgString, stampVectorQrOntoPdf } from '../qrCodeEngine';
import {
  burnStickyNotesIntoPdf,
  writePdfBookmarksToBytes,
} from '../reviewAndDiffEngine';
import { buildDeflatedZipArchive, extractZipEntries } from '../batchEngine';
import { generateDemoPdf } from '../samplePdf';

async function createSamplePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([595.28, 841.89]);
    p.drawText(`Page ${i + 1}`, { x: 50, y: 780, size: 16, font });
  }
  return doc.save();
}

describe('Core PDF Engine, Page Layout, QR Stamper, Bookmarks & Deflated ZIP', () => {
  it('generates the built-in multi-page demo PDF cleanly', async () => {
    const demo = await generateDemoPdf();
    const doc = await PDFDocument.load(demo);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it('duplicates, deletes, rotates, reorders, and appends PDF pages losslessly', async () => {
    const src = await createSamplePdf(3);

    const dup = await duplicatePdfPages(src, [0], []);
    expect((await PDFDocument.load(dup.bytes)).getPageCount()).toBe(4);

    const del = await deletePdfPages(dup.bytes, [1], []);
    expect((await PDFDocument.load(del.bytes)).getPageCount()).toBe(3);

    const rot = await rotatePdfPages(del.bytes, [0], 90);
    const rotDoc = await PDFDocument.load(rot);
    expect(rotDoc.getPage(0).getRotation().angle % 360).toBe(90);

    const reordered = await reorderPdfPage(rot, 0, 2, []);
    const reorderedDoc = await PDFDocument.load(reordered.bytes);
    expect(reorderedDoc.getPage(2).getRotation().angle % 360).toBe(90);

    const extra = await createSamplePdf(2);
    const merged = await appendPdfDocument(reordered.bytes, extra);
    expect((await PDFDocument.load(merged)).getPageCount()).toBe(5);
  });

  it('parses page ranges, splits/bursts to ZIP, stamps Bates numbers, watermarks, and crops', async () => {
    expect(parsePageRangeSpec('1-3, 5, 7-8', 10)).toEqual([0, 1, 2, 4, 6, 7]);

    const src = await createSamplePdf(5);
    const burst = await splitOrExtractPdfBytes(
      src,
      'report.pdf',
      { mode: 'every-n-pages', everyNPages: 2, customRanges: '', maxSizeMb: 5 },
      0,
      []
    );
    expect(burst.isSinglePdf).toBe(false);
    expect(burst.partCount).toBe(3); // [2, 2, 1]
    const zipEntries = await extractZipEntries(burst.bytes);
    expect(zipEntries.size).toBe(3);

    const bates = await applyPageNumberingAndBates(
      src,
      'report.pdf',
      {
        ...DEFAULT_NUMBERING_OPTIONS,
        preset: 'bates',
        batesPrefix: 'CASE-',
        batesDigits: 4,
      },
      []
    );
    expect(bates.stampedCount).toBe(5);
    expect(bates.bytes.byteLength).toBeGreaterThan(src.byteLength);

    const wm = await applyWatermarkToPdf(
      bates.bytes,
      {
        ...DEFAULT_WATERMARK_OPTIONS,
        text: 'CONFIDENTIAL',
      },
      0,
      []
    );
    expect(wm.watermarkedCount).toBe(5);
    expect(wm.bytes.byteLength).toBeGreaterThan(bates.bytes.byteLength);

    const cropped = await applyCropMarginsToPdf(
      wm.bytes,
      {
        insets: { topPercent: 5, bottomPercent: 5, leftPercent: 5, rightPercent: 5 },
        scope: 'all',
      },
      0,
      []
    );
    expect(cropped.croppedCount).toBe(5);
    const cropDoc = await PDFDocument.load(cropped.bytes);
    const cb = cropDoc.getPage(0).getCropBox();
    expect(cb.width).toBeCloseTo(595.28 * 0.9, 1);
  });

  it('encodes ISO/IEC 18004 QR matrices, renders SVG, and stamps vector QR codes onto PDFs', async () => {
    const qr = encodeQrMatrix('https://localpdf.studio/verify/DOC-2026', 'M');
    expect(qr.size).toBeGreaterThanOrEqual(21);
    expect(qr.modules.length).toBe(qr.size);

    const svg = renderQrCodeSvgString(qr, '#000000', true);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');

    const src = await createSamplePdf(2);
    const stamped = await stampVectorQrOntoPdf(
      src,
      {
        payload: 'https://localpdf.studio/verify/DOC-2026',
        ecc: 'M',
        sizeMm: 28,
        corner: 'bottom-right',
        marginMm: 10,
        pageScope: 'all',
        darkColorHex: '#111827',
        captionText: 'Verify Online',
        whiteBackdrop: true,
      },
      0,
      []
    );
    expect(stamped.stampedPages).toBe(2);
    expect(stamped.bytes.byteLength).toBeGreaterThan(src.byteLength);
  });

  it('writes PDF /Outlines bookmarks into catalog, burns sticky notes, and compresses/extracts Deflated ZIPs', async () => {
    const src = await createSamplePdf(3);
    const withBm = await writePdfBookmarksToBytes(src, [
      { id: '1', title: 'Introduction', pageIndex: 0, level: 0 },
      { id: '2', title: 'Terms & Conditions', pageIndex: 2, level: 1 },
    ]);
    // Verify real ISO /Outlines hierarchy is written into the PDF catalog
    const bmDoc = await PDFDocument.load(withBm);
    const outlines = bmDoc.catalog.lookupMaybe(PDFName.of('Outlines'), PDFDict);
    expect(outlines).toBeDefined();
    expect(outlines?.get(PDFName.of('First'))).toBeDefined();
    expect(outlines?.get(PDFName.of('Last'))).toBeDefined();

    const withNotes = await burnStickyNotesIntoPdf(withBm, [
      {
        id: 'n1',
        pageIndex: 0,
        xPercent: 25,
        yPercent: 30,
        author: 'Reviewer',
        text: 'Double-check section 4.2',
        color: 'yellow',
        createdAtIso: new Date().toISOString(),
      },
    ]);
    expect(withNotes.byteLength).toBeGreaterThan(withBm.byteLength);

    // Deflated ZIP roundtrip
    const payloadA = new TextEncoder().encode('Hello LocalPDF Studio! '.repeat(50));
    const payloadB = new Uint8Array([0, 1, 2, 3, 255, 128, 64, 32]);
    const zip = await buildDeflatedZipArchive([
      { name: 'docs/readme.txt', bytes: payloadA, compress: true },
      { name: 'raw.bin', bytes: payloadB, compress: false },
    ]);
    const extracted = await extractZipEntries(zip);
    expect(new TextDecoder().decode(extracted.get('docs/readme.txt'))).toBe(
      new TextDecoder().decode(payloadA)
    );
    expect(Array.from(extracted.get('raw.bin') || [])).toEqual(Array.from(payloadB));
  });
});
