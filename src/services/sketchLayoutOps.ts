import type { SketchCanvasItem } from '../types/pdf';

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SketchAlignMode =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'center-v'
  | 'bottom';

export type SketchDistributeAxis = 'horizontal' | 'vertical';

export function getItemWorldRect(item: SketchCanvasItem): WorldRect {
  if (item.kind === 'arrow' && item.arrowEnd) {
    const minX = Math.min(item.x, item.arrowEnd.x2);
    const minY = Math.min(item.y, item.arrowEnd.y2);
    const maxX = Math.max(item.x, item.arrowEnd.x2);
    const maxY = Math.max(item.y, item.arrowEnd.y2);
    return {
      x: minX,
      y: minY,
      width: Math.max(8, maxX - minX),
      height: Math.max(8, maxY - minY),
    };
  }
  return {
    x: item.x,
    y: item.y,
    width: Math.max(1, item.width),
    height: Math.max(1, item.height),
  };
}

export function computeSelectionBounds(items: SketchCanvasItem[]): WorldRect | null {
  if (items.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const it of items) {
    const r = getItemWorldRect(it);
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.x + r.width > maxX) maxX = r.x + r.width;
    if (r.y + r.height > maxY) maxY = r.y + r.height;
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

export function translateSketchItem(
  item: SketchCanvasItem,
  dx: number,
  dy: number
): SketchCanvasItem {
  if (dx === 0 && dy === 0) return item;
  const next: SketchCanvasItem = {
    ...item,
    x: Math.round(item.x + dx),
    y: Math.round(item.y + dy),
  };
  if (item.kind === 'arrow' && item.arrowEnd) {
    next.arrowEnd = {
      x2: Math.round(item.arrowEnd.x2 + dx),
      y2: Math.round(item.arrowEnd.y2 + dy),
    };
  }
  if (item.kind === 'bezier' && item.bezierNodes) {
    next.bezierNodes = item.bezierNodes.map((n) => ({
      x: n.x + dx,
      y: n.y + dy,
      cp1x: n.cp1x + dx,
      cp1y: n.cp1y + dy,
      cp2x: n.cp2x + dx,
      cp2y: n.cp2y + dy,
    }));
  }
  if (item.kind === 'ink' && item.inkPoints) {
    next.inkPoints = item.inkPoints.map((p) => ({
      ...p,
      x: p.x + dx,
      y: p.y + dy,
    }));
  }
  return next;
}

/**
 * Expands a list of item IDs to include every unlocked, visible sibling that shares a `groupId`.
 */
export function expandSelectionWithGroups(
  allItems: SketchCanvasItem[],
  ids: string[]
): string[] {
  const idSet = new Set(ids);
  const groupIds = new Set<string>();
  for (const it of allItems) {
    if (idSet.has(it.id) && it.groupId) {
      groupIds.add(it.groupId);
    }
  }
  if (groupIds.size > 0) {
    for (const it of allItems) {
      if (it.groupId && groupIds.has(it.groupId) && it.visible && !it.locked) {
        idSet.add(it.id);
      }
    }
  }
  // Preserve board z-order while keeping original selection order deterministic
  return allItems.filter((it) => idSet.has(it.id)).map((it) => it.id);
}

/**
 * Rubber-band marquee selection in world coordinates.
 * Smart Sketch/Figma rule: background Artboards & PDF Printouts are only selected if
 * the marquee FULLY encloses them, so dragging across objects sitting on top of a page
 * never accidentally selects the background page!
 */
export function findItemsInMarquee(
  allItems: SketchCanvasItem[],
  marquee: WorldRect
): string[] {
  const mx1 = marquee.x;
  const my1 = marquee.y;
  const mx2 = marquee.x + marquee.width;
  const my2 = marquee.y + marquee.height;

  const hits: string[] = [];
  for (const it of allItems) {
    if (!it.visible || it.locked) continue;
    const r = getItemWorldRect(it);
    const ix1 = r.x;
    const iy1 = r.y;
    const ix2 = r.x + r.width;
    const iy2 = r.y + r.height;

    const isArtboard = it.kind === 'artboard' || it.kind === 'pdf-artboard';
    if (isArtboard) {
      // Must fully contain artboard
      if (ix1 >= mx1 && iy1 >= my1 && ix2 <= mx2 && iy2 <= my2) {
        hits.push(it.id);
      }
    } else {
      // Any bounding-box intersection selects foreground elements
      const intersects = ix1 <= mx2 && ix2 >= mx1 && iy1 <= my2 && iy2 >= my1;
      if (intersects) {
        hits.push(it.id);
      }
    }
  }

  return expandSelectionWithGroups(allItems, hits);
}

/**
 * Groups >= 2 unlocked selected items under a shared `groupId`.
 */
export function groupSelectedItems(
  allItems: SketchCanvasItem[],
  selectedIds: string[],
  groupId: string
): SketchCanvasItem[] {
  const idSet = new Set(selectedIds);
  const eligibleCount = allItems.filter((i) => idSet.has(i.id) && !i.locked).length;
  if (eligibleCount < 2) return allItems;
  return allItems.map((it) => (idSet.has(it.id) && !it.locked ? { ...it, groupId } : it));
}

/**
 * Removes `groupId` from all selected items (and any siblings sharing those group IDs).
 */
export function ungroupSelectedItems(
  allItems: SketchCanvasItem[],
  selectedIds: string[]
): SketchCanvasItem[] {
  const idSet = new Set(selectedIds);
  const targetGroups = new Set<string>();
  for (const it of allItems) {
    if (idSet.has(it.id) && it.groupId) targetGroups.add(it.groupId);
  }
  if (targetGroups.size === 0) return allItems;
  return allItems.map((it) => {
    if (it.groupId && targetGroups.has(it.groupId)) {
      const copy = { ...it };
      delete copy.groupId;
      return copy;
    }
    return it;
  });
}

/**
 * Aligns 2+ selected items relative to their collective bounding box, OR aligns a single
 * selected item to its enclosing Artboard / PDF Printout (falling back to 600x500 stage).
 */
export function alignSelectedItems(
  allItems: SketchCanvasItem[],
  selectedIds: string[],
  mode: SketchAlignMode
): SketchCanvasItem[] {
  const idSet = new Set(selectedIds);
  const targets = allItems.filter((it) => idSet.has(it.id) && !it.locked);
  if (targets.length === 0) return allItems;

  let refBox: WorldRect;
  if (targets.length >= 2) {
    const b = computeSelectionBounds(targets);
    if (!b) return allItems;
    refBox = b;
  } else {
    // Single item: align against enclosing Artboard / PDF Printout if any
    const single = targets[0];
    const sr = getItemWorldRect(single);
    const scx = sr.x + sr.width / 2;
    const scy = sr.y + sr.height / 2;
    const hostArtboard = allItems.find(
      (a) =>
        a.id !== single.id &&
        (a.kind === 'artboard' || a.kind === 'pdf-artboard') &&
        a.visible &&
        scx >= a.x &&
        scx <= a.x + a.width &&
        scy >= a.y &&
        scy <= a.y + a.height
    );
    refBox = hostArtboard
      ? { x: hostArtboard.x, y: hostArtboard.y, width: hostArtboard.width, height: hostArtboard.height }
      : { x: 0, y: 0, width: 600, height: 500 };
  }

  return allItems.map((it) => {
    if (!idSet.has(it.id) || it.locked) return it;
    const r = getItemWorldRect(it);
    let dx = 0;
    let dy = 0;
    if (mode === 'left') dx = refBox.x - r.x;
    else if (mode === 'center-h') dx = refBox.x + refBox.width / 2 - (r.x + r.width / 2);
    else if (mode === 'right') dx = refBox.x + refBox.width - (r.x + r.width);
    else if (mode === 'top') dy = refBox.y - r.y;
    else if (mode === 'center-v') dy = refBox.y + refBox.height / 2 - (r.y + r.height / 2);
    else if (mode === 'bottom') dy = refBox.y + refBox.height - (r.y + r.height);

    return translateSketchItem(it, dx, dy);
  });
}

/**
 * Evenly distributes 3+ selected items along the horizontal or vertical axis with
 * uniform edge-to-edge whitespace gaps (keeping first and last outermost items pinned).
 */
export function distributeSelectedItems(
  allItems: SketchCanvasItem[],
  selectedIds: string[],
  axis: SketchDistributeAxis
): SketchCanvasItem[] {
  const idSet = new Set(selectedIds);
  const targets = allItems.filter((it) => idSet.has(it.id) && !it.locked);
  if (targets.length < 3) return allItems;

  const entries = targets.map((item) => ({ item, rect: getItemWorldRect(item) }));
  if (axis === 'horizontal') {
    entries.sort((a, b) => a.rect.x - b.rect.x);
    const firstLeft = entries[0].rect.x;
    const lastRight = Math.max(...entries.map((e) => e.rect.x + e.rect.width));
    const totalItemW = entries.reduce((sum, e) => sum + e.rect.width, 0);
    const gap = (lastRight - firstLeft - totalItemW) / (entries.length - 1);

    const deltaMap = new Map<string, number>();
    let cursor = firstLeft;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (i > 0 && i < entries.length - 1) {
        deltaMap.set(e.item.id, cursor - e.rect.x);
      }
      cursor += e.rect.width + gap;
    }

    return allItems.map((it) => {
      const dx = deltaMap.get(it.id);
      return dx !== undefined ? translateSketchItem(it, dx, 0) : it;
    });
  }

  // Vertical distribution
  entries.sort((a, b) => a.rect.y - b.rect.y);
  const firstTop = entries[0].rect.y;
  const lastBottom = Math.max(...entries.map((e) => e.rect.y + e.rect.height));
  const totalItemH = entries.reduce((sum, e) => sum + e.rect.height, 0);
  const gap = (lastBottom - firstTop - totalItemH) / (entries.length - 1);

  const deltaMap = new Map<string, number>();
  let cursor = firstTop;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (i > 0 && i < entries.length - 1) {
      deltaMap.set(e.item.id, cursor - e.rect.y);
    }
    cursor += e.rect.height + gap;
  }

  return allItems.map((it) => {
    const dy = deltaMap.get(it.id);
    return dy !== undefined ? translateSketchItem(it, 0, dy) : it;
  });
}

/**
 * Matches width, height, or both across 2+ selected resizable items using the primary
 * selected item's dimensions as the reference.
 */
export function matchSelectedItemsSize(
  allItems: SketchCanvasItem[],
  selectedIds: string[],
  dimension: 'width' | 'height' | 'both'
): SketchCanvasItem[] {
  const idSet = new Set(selectedIds);
  const primary = allItems.find((i) => i.id === selectedIds[0]);
  if (!primary || selectedIds.length < 2) return allItems;

  return allItems.map((it) => {
    if (!idSet.has(it.id) || it.locked || it.kind === 'arrow' || it.kind === 'ink' || it.kind === 'bezier') {
      return it;
    }
    return {
      ...it,
      width: dimension === 'width' || dimension === 'both' ? primary.width : it.width,
      height: dimension === 'height' || dimension === 'both' ? primary.height : it.height,
    };
  });
}

/**
 * Deep-clones a set of selected items with fresh IDs, translated by `(offsetX, offsetY)`,
 * preserving cloned `groupId` clustering AND remapping any internal magnetic connector bindings
 * (`connectorStart`/`connectorEnd`) so duplicated flowcharts stay wired together!
 */
export function cloneSelectedItemsWithRemappedBindings(
  itemsToClone: SketchCanvasItem[],
  offsetX = 28,
  offsetY = 28,
  idFactory: () => string = () => crypto.randomUUID()
): SketchCanvasItem[] {
  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();

  for (const it of itemsToClone) {
    idMap.set(it.id, idFactory());
    if (it.groupId && !groupMap.has(it.groupId)) {
      groupMap.set(it.groupId, `grp-${idFactory().slice(0, 8)}`);
    }
  }

  return itemsToClone.map((orig) => {
    const rawCopy: SketchCanvasItem = JSON.parse(JSON.stringify(orig));
    rawCopy.id = idMap.get(orig.id) || idFactory();
    if (orig.groupId) {
      rawCopy.groupId = groupMap.get(orig.groupId);
    }
    if (itemsToClone.length === 1) {
      rawCopy.name = `${orig.name} Copy`;
    }
    if (rawCopy.connectorStart) {
      const remapped = idMap.get(rawCopy.connectorStart.targetId);
      if (remapped) {
        rawCopy.connectorStart = { ...rawCopy.connectorStart, targetId: remapped };
      } else {
        delete rawCopy.connectorStart;
      }
    }
    if (rawCopy.connectorEnd) {
      const remapped = idMap.get(rawCopy.connectorEnd.targetId);
      if (remapped) {
        rawCopy.connectorEnd = { ...rawCopy.connectorEnd, targetId: remapped };
      } else {
        delete rawCopy.connectorEnd;
      }
    }
    if (rawCopy.nextLinkedTextId) {
      const remappedLink = idMap.get(rawCopy.nextLinkedTextId);
      if (remappedLink) {
        rawCopy.nextLinkedTextId = remappedLink;
      } else {
        delete rawCopy.nextLinkedTextId;
      }
    }
    return translateSketchItem(rawCopy, offsetX, offsetY);
  });
}
