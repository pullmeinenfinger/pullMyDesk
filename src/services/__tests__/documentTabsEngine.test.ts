import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  createBlankPdfBytes,
  copyPagesBetweenPdfBytes,
  createDocumentTabRecord,
  closeTabAndResolveNext,
  reorderDocumentTabs,
  getAdjacentTabId,
  resolveSplitPaneDocument,
} from '../documentTabsEngine';

async function buildTaggedPdf(pageSizes: Array<[number, number]>): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const [w, h] of pageSizes) {
    doc.addPage([w, h]);
  }
  return doc.save({ useObjectStreams: true });
}

describe('documentTabsEngine — Multi-Tab Workspace & Split View', () => {
  it('createBlankPdfBytes produces a valid 1-page A4 PDF with optional title', async () => {
    const bytes = await createBlankPdfBytes('Untitled-1.pdf');
    expect(bytes.byteLength).toBeGreaterThan(200);

    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);
    expect(parsed.getTitle()).toBe('Untitled-1.pdf');
    const size = parsed.getPage(0).getSize();
    expect(Math.round(size.width)).toBe(595);
    expect(Math.round(size.height)).toBe(842);
  });

  it('copyPagesBetweenPdfBytes losslessly copies pages at exact insertAfterPageIndex preserving dimensions', async () => {
    const targetBytes = await buildTaggedPdf([
      [595, 842], // Page 0 (A4)
      [595, 842], // Page 1 (A4)
    ]);
    const sourceBytes = await buildTaggedPdf([
      [400, 600], // Source Page 0
      [800, 500], // Source Page 1 (distinct landscape size)
    ]);

    const { bytes, insertedAtIndex, copiedCount } = await copyPagesBetweenPdfBytes({
      sourcePdfBytes: sourceBytes,
      targetPdfBytes: targetBytes,
      sourcePageIndices: [1],
      insertAfterPageIndex: 0,
    });

    expect(copiedCount).toBe(1);
    expect(insertedAtIndex).toBe(1);

    const merged = await PDFDocument.load(bytes);
    expect(merged.getPageCount()).toBe(3);
    expect(Math.round(merged.getPage(0).getSize().width)).toBe(595);
    expect(Math.round(merged.getPage(1).getSize().width)).toBe(800);
    expect(Math.round(merged.getPage(1).getSize().height)).toBe(500);
    expect(Math.round(merged.getPage(2).getSize().width)).toBe(595);

    await expect(
      copyPagesBetweenPdfBytes({
        sourcePdfBytes: sourceBytes,
        targetPdfBytes: targetBytes,
        sourcePageIndices: [99],
      })
    ).rejects.toThrow(/No valid source page/i);
  });

  it('closeTabAndResolveNext handles active, inactive, split-pane target, and last-tab closures', () => {
    const dummy = new Uint8Array([1, 2, 3]);
    const t1 = createDocumentTabRecord({ id: 'tab-1', fileName: 'A.pdf', pdfBytes: dummy, pageCount: 2 });
    const t2 = createDocumentTabRecord({ id: 'tab-2', fileName: 'B.pdf', pdfBytes: dummy, pageCount: 3 });
    const t3 = createDocumentTabRecord({ id: 'tab-3', fileName: 'C.pdf', pdfBytes: dummy, pageCount: 4 });

    // Closing an inactive tab that is shown in Split View retargets Split View to remaining non-active tab
    const res1 = closeTabAndResolveNext({
      tabs: [t1, t2, t3],
      activeTabId: 'tab-1',
      closeTabId: 'tab-2',
      splitTabId: 'tab-2',
    });
    expect(res1.closedActive).toBe(false);
    expect(res1.nextActiveTabId).toBe('tab-1');
    expect(res1.nextSplitTabId).toBe('tab-3');
    expect(res1.nextTabs.map((t) => t.id)).toEqual(['tab-1', 'tab-3']);

    // Closing the active middle tab selects its neighbor
    const res2 = closeTabAndResolveNext({
      tabs: [t1, t2, t3],
      activeTabId: 'tab-2',
      closeTabId: 'tab-2',
      splitTabId: 'tab-3',
    });
    expect(res2.closedActive).toBe(true);
    expect(res2.nextActiveTabId).toBe('tab-3');
    expect(res2.nextSplitTabId).toBe('tab-3');

    // Closing the last remaining tab resolves to null active and 'same' split
    const res3 = closeTabAndResolveNext({
      tabs: [t1],
      activeTabId: 'tab-1',
      closeTabId: 'tab-1',
      splitTabId: 'tab-1',
    });
    expect(res3.closedActive).toBe(true);
    expect(res3.nextTabs).toHaveLength(0);
    expect(res3.nextActiveTabId).toBeNull();
    expect(res3.nextSplitTabId).toBe('same');
  });

  it('reorderDocumentTabs and getAdjacentTabId handle reordering and wrap-around cycling', () => {
    const dummy = new Uint8Array([1]);
    const t1 = createDocumentTabRecord({ id: 'a', fileName: 'A.pdf', pdfBytes: dummy, pageCount: 1 });
    const t2 = createDocumentTabRecord({ id: 'b', fileName: 'B.pdf', pdfBytes: dummy, pageCount: 1 });
    const t3 = createDocumentTabRecord({ id: 'c', fileName: 'C.pdf', pdfBytes: dummy, pageCount: 1 });

    const reordered = reorderDocumentTabs([t1, t2, t3], 'c', 'a');
    expect(reordered.map((t) => t.id)).toEqual(['c', 'a', 'b']);

    expect(getAdjacentTabId(reordered, 'b', 1)).toBe('c'); // wrap forward
    expect(getAdjacentTabId(reordered, 'c', -1)).toBe('b'); // wrap backward
    expect(getAdjacentTabId([t1], 'a', 1)).toBeNull();
  });

  it('resolveSplitPaneDocument resolves same-doc, other-tab, and missing-tab fallbacks', () => {
    const activeBytes = new Uint8Array([10, 20]);
    const otherBytes = new Uint8Array([30, 40]);
    const t1 = createDocumentTabRecord({ id: 't1', fileName: 'Left.pdf', pdfBytes: activeBytes, pageCount: 2 });
    const t2 = createDocumentTabRecord({ id: 't2', fileName: 'Right.pdf', pdfBytes: otherBytes, pageCount: 5 });

    const sameExplicit = resolveSplitPaneDocument({
      tabs: [t1, t2],
      activeTabId: 't1',
      activePdfBytes: activeBytes,
      activeFileName: 'Left.pdf',
      splitTabId: 'same',
    });
    expect(sameExplicit.isSameDocument).toBe(true);
    expect(sameExplicit.fileName).toBe('Left.pdf');
    expect(sameExplicit.pdfBytes).toBe(activeBytes);

    const secondary = resolveSplitPaneDocument({
      tabs: [t1, t2],
      activeTabId: 't1',
      activePdfBytes: activeBytes,
      activeFileName: 'Left.pdf',
      splitTabId: 't2',
    });
    expect(secondary.isSameDocument).toBe(false);
    expect(secondary.resolvedTabId).toBe('t2');
    expect(secondary.fileName).toBe('Right.pdf');
    expect(secondary.pdfBytes).toBe(otherBytes);

    const missingFallback = resolveSplitPaneDocument({
      tabs: [t1],
      activeTabId: 't1',
      activePdfBytes: activeBytes,
      activeFileName: 'Left.pdf',
      splitTabId: 'deleted-tab-id',
    });
    expect(missingFallback.isSameDocument).toBe(true);
    expect(missingFallback.resolvedTabId).toBe('same');
  });
});
