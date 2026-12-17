import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { OpenDocumentTab } from '../types/pdf';

/**
 * Creates a clean blank A4 PDF document (595.28 × 841.89 pt) for `+ Blank Tab` or last-tab fallback.
 */
export async function createBlankPdfBytes(title?: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (title) {
    doc.setTitle(title);
  }
  const page = doc.addPage([595.28, 841.89]);
  if (title) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('', { x: 48, y: 780, size: 12, font, color: rgb(0.15, 0.15, 0.2) });
  }
  return doc.save({ useObjectStreams: true });
}

/**
 * Losslessly copies one or more vector pages from `sourcePdfBytes` into `targetPdfBytes`
 * using `pdf-lib` `copyPages()` — preserves vector typography, graphics, and annotations!
 */
export async function copyPagesBetweenPdfBytes(params: {
  sourcePdfBytes: Uint8Array;
  targetPdfBytes: Uint8Array;
  sourcePageIndices: number[];
  insertAfterPageIndex?: number;
}): Promise<{ bytes: Uint8Array; insertedAtIndex: number; copiedCount: number }> {
  const { sourcePdfBytes, targetPdfBytes, sourcePageIndices, insertAfterPageIndex } = params;
  const srcDoc = await PDFDocument.load(sourcePdfBytes, { ignoreEncryption: true });
  const dstDoc = await PDFDocument.load(targetPdfBytes, { ignoreEncryption: true });

  const validIndices = sourcePageIndices.filter(
    (idx) => Number.isInteger(idx) && idx >= 0 && idx < srcDoc.getPageCount()
  );
  if (validIndices.length === 0) {
    throw new Error('No valid source page index specified to copy.');
  }

  const copiedPages = await dstDoc.copyPages(srcDoc, validIndices);
  const dstCount = dstDoc.getPageCount();
  const insertPos =
    insertAfterPageIndex !== undefined
      ? Math.max(0, Math.min(dstCount, insertAfterPageIndex + 1))
      : dstCount;

  copiedPages.forEach((p, offset) => {
    dstDoc.insertPage(insertPos + offset, p);
  });

  const outBytes = await dstDoc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    insertedAtIndex: insertPos,
    copiedCount: copiedPages.length,
  };
}

/**
 * Creates a fresh `OpenDocumentTab` snapshot record.
 */
export function createDocumentTabRecord(params: {
  id?: string;
  fileName: string;
  pdfBytes: Uint8Array;
  pageCount: number;
  isDirty?: boolean;
}): OpenDocumentTab {
  return {
    id: params.id || crypto.randomUUID(),
    fileName: params.fileName,
    pdfBytes: params.pdfBytes,
    pageCount: Math.max(1, params.pageCount),
    activePageIndex: 0,
    selectedPages: [],
    placedSignatures: [],
    undoStack: [],
    redoStack: [],
    isDirty: Boolean(params.isDirty),
    verifiedSignatureCount: 0,
    hasTamperedSignature: false,
    bookmarks: [],
    stickyNotes: [],
    measurements: [],
    calibrationsByPage: {},
    studyHighlights: [],
    lastOpenedAt: Date.now(),
  };
}

/**
 * Pure helper: closes `closeTabId`, returning the updated tab list, the next `activeTabId`,
 * and an updated `splitTabId` so Split View never points at a closed tab.
 */
export function closeTabAndResolveNext(params: {
  tabs: OpenDocumentTab[];
  activeTabId: string;
  closeTabId: string;
  splitTabId: string;
}): {
  nextTabs: OpenDocumentTab[];
  nextActiveTabId: string | null;
  nextSplitTabId: string;
  closedActive: boolean;
} {
  const { tabs, activeTabId, closeTabId, splitTabId } = params;
  const idx = tabs.findIndex((t) => t.id === closeTabId);
  if (idx < 0) {
    return {
      nextTabs: tabs,
      nextActiveTabId: activeTabId,
      nextSplitTabId: splitTabId,
      closedActive: false,
    };
  }

  const nextTabs = tabs.filter((t) => t.id !== closeTabId);
  const closedActive = activeTabId === closeTabId;
  let nextActiveTabId: string | null = activeTabId;

  if (closedActive) {
    if (nextTabs.length === 0) {
      nextActiveTabId = null;
    } else {
      const fallbackIdx = Math.min(idx, nextTabs.length - 1);
      nextActiveTabId = nextTabs[fallbackIdx].id;
    }
  }

  let nextSplitTabId = splitTabId;
  if (splitTabId === closeTabId) {
    const alternate = nextTabs.find((t) => t.id !== nextActiveTabId);
    nextSplitTabId = alternate ? alternate.id : 'same';
  }

  return { nextTabs, nextActiveTabId, nextSplitTabId, closedActive };
}

/**
 * Pure helper: reorders tabs via drag-and-drop.
 */
export function reorderDocumentTabs(
  tabs: OpenDocumentTab[],
  fromId: string,
  toId: string
): OpenDocumentTab[] {
  if (fromId === toId) return tabs;
  const fromIdx = tabs.findIndex((t) => t.id === fromId);
  const toIdx = tabs.findIndex((t) => t.id === toId);
  if (fromIdx < 0 || toIdx < 0) return tabs;
  const copy = [...tabs];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  return copy;
}

/**
 * Pure helper: cycles to the next or previous open tab (for `Ctrl+Tab` / `Ctrl+Shift+Tab`).
 */
export function getAdjacentTabId(
  tabs: OpenDocumentTab[],
  activeTabId: string,
  direction: 1 | -1
): string | null {
  if (tabs.length <= 1) return null;
  const idx = tabs.findIndex((t) => t.id === activeTabId);
  if (idx < 0) return tabs[0].id;
  const nextIdx = (idx + direction + tabs.length) % tabs.length;
  return tabs[nextIdx].id;
}

/**
 * Pure helper: resolves which PDF bytes & filename should be displayed in the Secondary Split View pane.
 */
export function resolveSplitPaneDocument(params: {
  tabs: OpenDocumentTab[];
  activeTabId: string;
  activePdfBytes: Uint8Array | null;
  activeFileName: string;
  splitTabId: string;
}): {
  resolvedTabId: string;
  isSameDocument: boolean;
  fileName: string;
  pdfBytes: Uint8Array | null;
} {
  const { tabs, activeTabId, activePdfBytes, activeFileName, splitTabId } = params;
  if (splitTabId === 'same' || splitTabId === activeTabId) {
    return {
      resolvedTabId: 'same',
      isSameDocument: true,
      fileName: activeFileName,
      pdfBytes: activePdfBytes,
    };
  }
  const found = tabs.find((t) => t.id === splitTabId);
  if (!found) {
    return {
      resolvedTabId: 'same',
      isSameDocument: true,
      fileName: activeFileName,
      pdfBytes: activePdfBytes,
    };
  }
  return {
    resolvedTabId: found.id,
    isSameDocument: false,
    fileName: found.fileName,
    pdfBytes: found.pdfBytes,
  };
}
