import type { EditablePageElement } from '../types/pdf';

export interface PercentRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type DirectEditAlignMode =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'center-v'
  | 'bottom';

export type DirectEditDistributeAxis = 'horizontal' | 'vertical';

export interface DirectEditHistoryState {
  undoStack: EditablePageElement[][];
  redoStack: EditablePageElement[][];
}

const MAX_EDIT_HISTORY = 40;

export function cloneEditableElements(items: EditablePageElement[]): EditablePageElement[] {
  return items.map((el) => ({
    ...el,
    origBgRgb: [el.origBgRgb[0], el.origBgRgb[1], el.origBgRgb[2]],
  }));
}

export function pushDirectEditHistory(
  history: DirectEditHistoryState,
  snapshot: EditablePageElement[]
): DirectEditHistoryState {
  const nextUndo = [...history.undoStack.slice(-(MAX_EDIT_HISTORY - 1)), cloneEditableElements(snapshot)];
  return { undoStack: nextUndo, redoStack: [] };
}

export function undoDirectEditHistory(
  history: DirectEditHistoryState,
  current: EditablePageElement[]
): { nextElements: EditablePageElement[]; nextHistory: DirectEditHistoryState } | null {
  if (history.undoStack.length === 0) return null;
  const restored = cloneEditableElements(history.undoStack[history.undoStack.length - 1]);
  return {
    nextElements: restored,
    nextHistory: {
      undoStack: history.undoStack.slice(0, -1),
      redoStack: [...history.redoStack.slice(-(MAX_EDIT_HISTORY - 1)), cloneEditableElements(current)],
    },
  };
}

export function redoDirectEditHistory(
  history: DirectEditHistoryState,
  current: EditablePageElement[]
): { nextElements: EditablePageElement[]; nextHistory: DirectEditHistoryState } | null {
  if (history.redoStack.length === 0) return null;
  const restored = cloneEditableElements(history.redoStack[history.redoStack.length - 1]);
  return {
    nextElements: restored,
    nextHistory: {
      undoStack: [...history.undoStack.slice(-(MAX_EDIT_HISTORY - 1)), cloneEditableElements(current)],
      redoStack: history.redoStack.slice(0, -1),
    },
  };
}

export function computeDirectEditBounds(elements: EditablePageElement[]): PercentRect | null {
  const active = elements.filter((e) => !e.isDeleted);
  if (active.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of active) {
    if (el.xPercent < minX) minX = el.xPercent;
    if (el.yPercent < minY) minY = el.yPercent;
    if (el.xPercent + el.widthPercent > maxX) maxX = el.xPercent + el.widthPercent;
    if (el.yPercent + el.heightPercent > maxY) maxY = el.yPercent + el.heightPercent;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(0.5, maxX - minX),
    height: Math.max(0.5, maxY - minY),
  };
}

export function findDirectEditElementsInMarquee(
  elements: EditablePageElement[],
  marquee: PercentRect
): string[] {
  const mx1 = marquee.x;
  const my1 = marquee.y;
  const mx2 = marquee.x + marquee.width;
  const my2 = marquee.y + marquee.height;

  return elements
    .filter((el) => {
      if (el.isDeleted) return false;
      const ex1 = el.xPercent;
      const ey1 = el.yPercent;
      const ex2 = el.xPercent + el.widthPercent;
      const ey2 = el.yPercent + el.heightPercent;
      return ex1 <= mx2 && ex2 >= mx1 && ey1 <= my2 && ey2 >= my1;
    })
    .map((el) => el.id);
}

export function translateDirectEditElements(
  elements: EditablePageElement[],
  selectedIds: string[],
  dxPct: number,
  dyPct: number
): EditablePageElement[] {
  if (selectedIds.length === 0 || (dxPct === 0 && dyPct === 0)) return elements;
  const idSet = new Set(selectedIds);
  return elements.map((el) => {
    if (!idSet.has(el.id) || el.isDeleted) return el;
    return {
      ...el,
      xPercent: Math.max(0, Math.min(98, el.xPercent + dxPct)),
      yPercent: Math.max(0, Math.min(98, el.yPercent + dyPct)),
      isModified: true,
    };
  });
}

/**
 * Aligns 2+ selected PDF page elements relative to their collective bounding box,
 * or aligns a single element cleanly to the PDF page (5%..95% margins & exact 50% center).
 */
export function alignDirectEditElements(
  elements: EditablePageElement[],
  selectedIds: string[],
  mode: DirectEditAlignMode
): EditablePageElement[] {
  const idSet = new Set(selectedIds);
  const targets = elements.filter((el) => idSet.has(el.id) && !el.isDeleted);
  if (targets.length === 0) return elements;

  const refBox: PercentRect =
    targets.length >= 2
      ? computeDirectEditBounds(targets) || { x: 5, y: 5, width: 90, height: 90 }
      : { x: 5, y: 5, width: 90, height: 90 };

  return elements.map((el) => {
    if (!idSet.has(el.id) || el.isDeleted) return el;
    let nx = el.xPercent;
    let ny = el.yPercent;
    if (mode === 'left') nx = refBox.x;
    else if (mode === 'center-h') nx = refBox.x + refBox.width / 2 - el.widthPercent / 2;
    else if (mode === 'right') nx = refBox.x + refBox.width - el.widthPercent;
    else if (mode === 'top') ny = refBox.y;
    else if (mode === 'center-v') ny = refBox.y + refBox.height / 2 - el.heightPercent / 2;
    else if (mode === 'bottom') ny = refBox.y + refBox.height - el.heightPercent;

    return {
      ...el,
      xPercent: Math.max(0, Math.min(98, Number(nx.toFixed(3)))),
      yPercent: Math.max(0, Math.min(98, Number(ny.toFixed(3)))),
      isModified: true,
    };
  });
}

/**
 * Evenly distributes 3+ selected elements with uniform edge-to-edge whitespace along
 * the horizontal or vertical axis while keeping outer extremes anchored.
 */
export function distributeDirectEditElements(
  elements: EditablePageElement[],
  selectedIds: string[],
  axis: DirectEditDistributeAxis
): EditablePageElement[] {
  const idSet = new Set(selectedIds);
  const targets = elements.filter((el) => idSet.has(el.id) && !el.isDeleted);
  if (targets.length < 3) return elements;

  if (axis === 'horizontal') {
    const sorted = [...targets].sort((a, b) => a.xPercent - b.xPercent);
    const firstLeft = sorted[0].xPercent;
    const lastRight = Math.max(...sorted.map((e) => e.xPercent + e.widthPercent));
    const totalW = sorted.reduce((acc, e) => acc + e.widthPercent, 0);
    const gap = (lastRight - firstLeft - totalW) / (sorted.length - 1);

    const posMap = new Map<string, number>();
    let cursor = firstLeft;
    for (let i = 0; i < sorted.length; i++) {
      const el = sorted[i];
      if (i > 0 && i < sorted.length - 1) {
        posMap.set(el.id, Math.max(0, Math.min(98, Number(cursor.toFixed(3)))));
      }
      cursor += el.widthPercent + gap;
    }

    return elements.map((el) => {
      const nx = posMap.get(el.id);
      return nx !== undefined ? { ...el, xPercent: nx, isModified: true } : el;
    });
  }

  // Vertical
  const sorted = [...targets].sort((a, b) => a.yPercent - b.yPercent);
  const firstTop = sorted[0].yPercent;
  const lastBottom = Math.max(...sorted.map((e) => e.yPercent + e.heightPercent));
  const totalH = sorted.reduce((acc, e) => acc + e.heightPercent, 0);
  const gap = (lastBottom - firstTop - totalH) / (sorted.length - 1);

  const posMap = new Map<string, number>();
  let cursor = firstTop;
  for (let i = 0; i < sorted.length; i++) {
    const el = sorted[i];
    if (i > 0 && i < sorted.length - 1) {
      posMap.set(el.id, Math.max(0, Math.min(98, Number(cursor.toFixed(3)))));
    }
    cursor += el.heightPercent + gap;
  }

  return elements.map((el) => {
    const ny = posMap.get(el.id);
    return ny !== undefined ? { ...el, yPercent: ny, isModified: true } : el;
  });
}

export function matchDirectEditElementsSize(
  elements: EditablePageElement[],
  selectedIds: string[],
  dim: 'width' | 'height'
): EditablePageElement[] {
  if (selectedIds.length < 2) return elements;
  const primary = elements.find((e) => e.id === selectedIds[0] && !e.isDeleted);
  if (!primary) return elements;
  const idSet = new Set(selectedIds);

  return elements.map((el) => {
    if (!idSet.has(el.id) || el.isDeleted || el.id === primary.id) return el;
    return {
      ...el,
      widthPercent: dim === 'width' ? primary.widthPercent : el.widthPercent,
      heightPercent: dim === 'height' ? primary.heightPercent : el.heightPercent,
      isModified: true,
    };
  });
}

export function duplicateDirectEditElements(
  elements: EditablePageElement[],
  selectedIds: string[],
  idFactory: () => string = () => crypto.randomUUID()
): { nextElements: EditablePageElement[]; newIds: string[] } {
  const idSet = new Set(selectedIds);
  const targets = elements.filter((e) => idSet.has(e.id) && !e.isDeleted);
  if (targets.length === 0) return { nextElements: elements, newIds: [] };

  let topZ = elements.reduce((max, el) => Math.max(max, el.zIndex), 10);
  const clones: EditablePageElement[] = targets.map((el) => ({
    ...el,
    origBgRgb: [el.origBgRgb[0], el.origBgRgb[1], el.origBgRgb[2]],
    id: idFactory(),
    isOriginalPdfObject: false,
    isModified: true,
    isDeleted: false,
    zIndex: ++topZ,
    xPercent: Math.min(94, el.xPercent + 2.5),
    yPercent: Math.min(94, el.yPercent + 2.5),
  }));

  return {
    nextElements: [...elements, ...clones],
    newIds: clones.map((c) => c.id),
  };
}

export function deleteDirectEditElements(
  elements: EditablePageElement[],
  selectedIds: string[]
): EditablePageElement[] {
  if (selectedIds.length === 0) return elements;
  const idSet = new Set(selectedIds);
  return elements
    .map((el) => {
      if (!idSet.has(el.id)) return el;
      if (el.isOriginalPdfObject) {
        return { ...el, isDeleted: true, isModified: true };
      }
      return null;
    })
    .filter((el): el is EditablePageElement => el !== null);
}

/**
 * Computes magnetic alignment snap deltas + magenta crosshair guide percentages while
 * dragging 1 or more elements over the PDF page.
 */
export function computeDirectEditSnap(
  movingBox: PercentRect,
  otherElements: EditablePageElement[],
  thresholdPct = 0.85
): { dxSnap: number; dySnap: number; guideX?: number; guideY?: number } {
  const myLeft = movingBox.x;
  const myCenterX = movingBox.x + movingBox.width / 2;
  const myRight = movingBox.x + movingBox.width;
  const myTop = movingBox.y;
  const myCenterY = movingBox.y + movingBox.height / 2;
  const myBottom = movingBox.y + movingBox.height;

  const xTargets: number[] = [5, 50, 95];
  const yTargets: number[] = [5, 50, 95];
  for (const o of otherElements) {
    if (o.isDeleted) continue;
    xTargets.push(o.xPercent, o.xPercent + o.widthPercent / 2, o.xPercent + o.widthPercent);
    yTargets.push(o.yPercent, o.yPercent + o.heightPercent / 2, o.yPercent + o.heightPercent);
  }

  let bestDx = 0;
  let bestXDist = thresholdPct;
  let guideX: number | undefined;

  for (const tx of xTargets) {
    for (const edge of [myLeft, myCenterX, myRight]) {
      const dist = Math.abs(tx - edge);
      if (dist < bestXDist) {
        bestXDist = dist;
        bestDx = tx - edge;
        guideX = tx;
      }
    }
  }

  let bestDy = 0;
  let bestYDist = thresholdPct;
  let guideY: number | undefined;

  for (const ty of yTargets) {
    for (const edge of [myTop, myCenterY, myBottom]) {
      const dist = Math.abs(ty - edge);
      if (dist < bestYDist) {
        bestYDist = dist;
        bestDy = ty - edge;
        guideY = ty;
      }
    }
  }

  return { dxSnap: bestDx, dySnap: bestDy, guideX, guideY };
}
