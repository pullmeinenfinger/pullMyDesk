import { describe, expect, it } from 'vitest';
import type { EditablePageElement, EditableTextObject } from '../../types/pdf';
import {
  alignDirectEditElements,
  computeDirectEditSnap,
  deleteDirectEditElements,
  distributeDirectEditElements,
  duplicateDirectEditElements,
  findDirectEditElementsInMarquee,
  matchDirectEditElementsSize,
  pushDirectEditHistory,
  redoDirectEditHistory,
  translateDirectEditElements,
  undoDirectEditHistory,
  type DirectEditHistoryState,
} from '../directEditOps';

function makeTextEl(
  id: string,
  xPercent: number,
  yPercent: number,
  widthPercent: number,
  heightPercent: number,
  isOriginalPdfObject = true
): EditableTextObject {
  return {
    id,
    pageIndex: 0,
    kind: 'text',
    isOriginalPdfObject,
    isModified: false,
    isDeleted: false,
    zIndex: 10,
    origXPercent: xPercent,
    origYPercent: yPercent,
    origWidthPercent: widthPercent,
    origHeightPercent: heightPercent,
    origBgRgb: [1, 1, 1],
    xPercent,
    yPercent,
    widthPercent,
    heightPercent,
    rotationDeg: 0,
    opacity: 1,
    text: `Block ${id}`,
    originalText: `Block ${id}`,
    fontFamily: 'sans',
    bold: false,
    italic: false,
    fontSizePt: 12,
    lineHeightRatio: 1.25,
    align: 'left',
    colorHex: '#0f172a',
  };
}

describe('Direct Edit In-Session Undo Stack, Multi-Select Alignment & Snap Guides', () => {
  it('supports isolated multi-step Undo & Redo history without mutating past snapshots', () => {
    const step0: EditablePageElement[] = [makeTextEl('t1', 10, 15, 30, 5)];
    let history: DirectEditHistoryState = { undoStack: [], redoStack: [] };

    // Step 1: Nudge right by +10%
    history = pushDirectEditHistory(history, step0);
    const step1 = translateDirectEditElements(step0, ['t1'], 10, 0);
    expect(step1[0].xPercent).toBe(20);

    // Step 2: Center horizontally on page (5%..95% => center 50%, x = 50 - 15 = 35%)
    history = pushDirectEditHistory(history, step1);
    const step2 = alignDirectEditElements(step1, ['t1'], 'center-h');
    expect(step2[0].xPercent).toBe(35);

    // Undo back to step1
    const u1 = undoDirectEditHistory(history, step2)!;
    expect(u1.nextElements[0].xPercent).toBe(20);
    expect(u1.nextHistory.undoStack.length).toBe(1);
    expect(u1.nextHistory.redoStack.length).toBe(1);

    // Undo back to step0
    const u2 = undoDirectEditHistory(u1.nextHistory, u1.nextElements)!;
    expect(u2.nextElements[0].xPercent).toBe(10);
    expect(u2.nextElements[0].isModified).toBe(false);

    // Redo back to step1
    const r1 = redoDirectEditHistory(u2.nextHistory, u2.nextElements)!;
    expect(r1.nextElements[0].xPercent).toBe(20);
  });

  it('supports marquee multi-selection, 6-way alignment, even distribution, match size, snap guides & batch duplicate/delete', () => {
    const t1 = makeTextEl('t1', 10, 10, 20, 6, true);
    const t2 = makeTextEl('t2', 36, 28, 16, 8, true);
    const t3 = makeTextEl('t3', 70, 50, 20, 6, false);
    const all: EditablePageElement[] = [t1, t2, t3];

    // 1. Marquee over t1 & t2
    const hits = findDirectEditElementsInMarquee(all, { x: 5, y: 5, width: 55, height: 35 });
    expect(hits).toEqual(['t1', 't2']);

    // 2. Align Left across all 3 -> all align to minX = 10%
    const aligned = alignDirectEditElements(all, ['t1', 't2', 't3'], 'left');
    expect(aligned.map((e) => e.xPercent)).toEqual([10, 10, 10]);
    expect(aligned.every((e) => e.isModified)).toBe(true);

    // 3. Distribute Horizontally: span = 90 - 10 = 80, totalW = 20 + 16 + 20 = 56, gap = (80 - 56) / 2 = 12
    // t2 placed at 10 + 20 + 12 = 42%
    const distH = distributeDirectEditElements(all, ['t1', 't2', 't3'], 'horizontal');
    expect(distH.find((e) => e.id === 't1')?.xPercent).toBe(10);
    expect(distH.find((e) => e.id === 't2')?.xPercent).toBe(42);
    expect(distH.find((e) => e.id === 't3')?.xPercent).toBe(70);

    // 4. Match Width uses primary (t1 width = 20%)
    const matched = matchDirectEditElementsSize(all, ['t1', 't2'], 'width');
    expect(matched.find((e) => e.id === 't2')?.widthPercent).toBe(20);

    // 5. Smart Snap snaps a dragged box near 50% page center cleanly onto 50%
    const snap = computeDirectEditSnap({ x: 39.6, y: 12, width: 20, height: 6 }, [t3], 0.85);
    expect(snap.guideX).toBe(50);
    expect(snap.dxSnap).toBeCloseTo(0.4, 3);

    // 6. Batch Duplicate & Batch Delete (original PDF object soft-deleted with mask, new object removed)
    let seq = 1;
    const dup = duplicateDirectEditElements(all, ['t1', 't3'], () => `dup-${seq++}`);
    expect(dup.newIds).toEqual(['dup-1', 'dup-2']);
    expect(dup.nextElements.length).toBe(5);

    const afterDel = deleteDirectEditElements(all, ['t1', 't3']);
    // t1 (original PDF object) kept as isDeleted=true so whiteout mask erases original PDF text; t3 (new) removed!
    expect(afterDel.length).toBe(2);
    expect(afterDel.find((e) => e.id === 't1')?.isDeleted).toBe(true);
    expect(afterDel.find((e) => e.id === 't3')).toBeUndefined();
  });
});
