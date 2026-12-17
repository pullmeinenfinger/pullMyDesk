import type {
  SketchBoardDocument,
  SketchCanvasItem,
  SketchCanvasItemKind,
  SketchNotebook,
  SketchNotebookSection,
  SketchStickyColorId,
} from '../types/pdf';
import { STICKY_NOTE_THEMES, formatEngineeringMathExpr } from './sketchNotesEngine';

/* ============================================================================
 * Notebook -> Section -> Page Hierarchy + Drawable Canvas Section Containers
 * + Ctrl+F Infinite Canvas Search Engine (100% Local & Offline, Pure TS)
 * ========================================================================== */

const HIERARCHY_LS_KEY = 'localpdf_sketch_notebooks_v1';

export const NOTEBOOK_ACCENT_COLORS = [
  '#4f46e5', // Indigo
  '#0284c7', // Sky
  '#059669', // Emerald
  '#d97706', // Amber
  '#db2777', // Rose
  '#7c3aed', // Violet
];

export interface SketchNotebookHierarchy {
  notebooks: SketchNotebook[];
  sections: SketchNotebookSection[];
}

export function createNotebook(name: string, color?: string): SketchNotebook {
  return {
    id: crypto.randomUUID(),
    name: name.trim() || 'Untitled Notebook',
    color: color || NOTEBOOK_ACCENT_COLORS[0],
    expanded: true,
    createdAt: Date.now(),
  };
}

export function createNotebookSection(
  notebookId: string,
  name: string,
  color?: string
): SketchNotebookSection {
  return {
    id: crypto.randomUUID(),
    notebookId,
    name: name.trim() || 'New Section',
    color: color || NOTEBOOK_ACCENT_COLORS[1],
    expanded: true,
    createdAt: Date.now(),
  };
}

export function saveNotebookHierarchy(hierarchy: SketchNotebookHierarchy): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HIERARCHY_LS_KEY, JSON.stringify(hierarchy));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Loads the persisted Notebook -> Section hierarchy and ensures every existing
 * SketchBoardDocument (Page) is cleanly attached to a valid Notebook and Section.
 */
export function loadAndReconcileNotebookHierarchy(boards: SketchBoardDocument[]): {
  hierarchy: SketchNotebookHierarchy;
  reconciledBoards: SketchBoardDocument[];
  boardsChanged: boolean;
} {
  let notebooks: SketchNotebook[] = [];
  let sections: SketchNotebookSection[] = [];

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(HIERARCHY_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SketchNotebookHierarchy>;
        if (Array.isArray(parsed.notebooks)) notebooks = parsed.notebooks;
        if (Array.isArray(parsed.sections)) sections = parsed.sections;
      }
    }
  } catch {
    // fallback to default hierarchy
  }

  let hierarchyChanged = false;

  if (notebooks.length === 0) {
    notebooks = [createNotebook('My Engineering Notebook', NOTEBOOK_ACCENT_COLORS[0])];
    hierarchyChanged = true;
  }

  const nbIdSet = new Set(notebooks.map((n) => n.id));
  sections = sections.filter((s) => nbIdSet.has(s.notebookId));

  // Ensure every notebook has at least one section
  for (const nb of notebooks) {
    if (!sections.some((s) => s.notebookId === nb.id)) {
      sections.push(createNotebookSection(nb.id, 'General', nb.color));
      hierarchyChanged = true;
    }
  }

  const defaultSection = sections[0];
  const sectionMap = new Map(sections.map((s) => [s.id, s]));

  let boardsChanged = false;
  const reconciledBoards = boards.map((b) => {
    const existingSec = b.sectionId ? sectionMap.get(b.sectionId) : undefined;
    if (existingSec) {
      if (b.notebookId !== existingSec.notebookId) {
        boardsChanged = true;
        return { ...b, notebookId: existingSec.notebookId };
      }
      return b;
    }
    // Attach orphaned / legacy boards to the first section of their notebook (or default section)
    const fallbackSec =
      (b.notebookId ? sections.find((s) => s.notebookId === b.notebookId) : undefined) ||
      defaultSection;
    boardsChanged = true;
    return {
      ...b,
      notebookId: fallbackSec.notebookId,
      sectionId: fallbackSec.id,
    };
  });

  const hierarchy: SketchNotebookHierarchy = { notebooks, sections };
  if (hierarchyChanged) {
    saveNotebookHierarchy(hierarchy);
  }

  return { hierarchy, reconciledBoards, boardsChanged };
}

/* ============================================================================
 * Drawable On-Canvas Section / Division Container & Sticky Containment
 * ========================================================================== */

export function createSectionFrameItem(
  x: number,
  y: number,
  width: number,
  height: number,
  opts?: {
    tag?: string;
    colorId?: SketchStickyColorId;
    dashStyle?: 'solid' | 'dashed';
  }
): SketchCanvasItem {
  const colorId = opts?.colorId ?? 'sky';
  const th = STICKY_NOTE_THEMES[colorId] || STICKY_NOTE_THEMES.sky;
  const tag = opts?.tag?.trim() || 'Untitled Section';
  return {
    id: crypto.randomUUID(),
    name: `Section: ${tag}`,
    kind: 'section-frame',
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(160, Math.round(width)),
    height: Math.max(120, Math.round(height)),
    rotation: 0,
    cornerRadius: 12,
    fillEnabled: true,
    fillColor: th.bg,
    fillOpacity: 0.34,
    strokeEnabled: true,
    strokeColor: th.border,
    strokeWidth: 1.8,
    dashStyle: opts?.dashStyle ?? 'solid',
    shadowEnabled: false,
    shadowBlur: 0,
    shadowOffsetY: 0,
    shadowColor: 'rgba(0,0,0,0)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    sectionTag: tag,
    sectionColor: colorId,
  };
}

/**
 * Only foreground canvas items (notes, code, math, checklists, ink, shapes, images, arrows, excerpts)
 * can be held inside a drawable `section-frame`. Artboards & other sections stay independent.
 */
export function isItemEligibleForSectionContainment(item: SketchCanvasItem): boolean {
  return (
    item.kind !== 'section-frame' &&
    item.kind !== 'artboard' &&
    item.kind !== 'pdf-artboard'
  );
}

export function getItemWorldCenter(item: SketchCanvasItem): { x: number; y: number } {
  if (item.kind === 'arrow' && item.arrowEnd) {
    return {
      x: (item.x + item.arrowEnd.x2) / 2,
      y: (item.y + item.arrowEnd.y2) / 2,
    };
  }
  return {
    x: item.x + item.width / 2,
    y: item.y + item.height / 2,
  };
}

export function isPointInsideRect(
  px: number,
  py: number,
  rect: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    px >= rect.x &&
    px <= rect.x + rect.width &&
    py >= rect.y &&
    py <= rect.y + rect.height
  );
}

export function isItemInsideSectionFrame(
  item: SketchCanvasItem,
  section: SketchCanvasItem
): boolean {
  if (!isItemEligibleForSectionContainment(item)) return false;
  if (item.parentSectionId === section.id) return true;
  const c = getItemWorldCenter(item);
  return isPointInsideRect(c.x, c.y, section);
}

/**
 * Returns all visible, unlocked foreground items that belong to `section`
 * (either explicitly bound via `parentSectionId` or geometrically placed inside it).
 */
export function findSectionChildren(
  section: SketchCanvasItem,
  items: SketchCanvasItem[]
): SketchCanvasItem[] {
  if (section.kind !== 'section-frame') return [];
  return items.filter(
    (it) =>
      it.id !== section.id &&
      it.visible &&
      !it.locked &&
      isItemInsideSectionFrame(it, section)
  );
}

/**
 * Finds the best (smallest area / innermost) visible `section-frame` containing `(wx, wy)`.
 */
export function findEnclosingSectionAtPoint(
  wx: number,
  wy: number,
  items: SketchCanvasItem[],
  excludeSectionId?: string
): SketchCanvasItem | null {
  let best: SketchCanvasItem | null = null;
  let bestArea = Infinity;
  for (const it of items) {
    if (
      it.kind !== 'section-frame' ||
      !it.visible ||
      it.id === excludeSectionId
    ) {
      continue;
    }
    if (isPointInsideRect(wx, wy, it)) {
      const area = Math.max(1, it.width * it.height);
      if (area <= bestArea) {
        bestArea = area;
        best = it;
      }
    }
  }
  return best;
}

/**
 * After placing or dragging foreground items, synchronizes their `parentSectionId`
 * with whichever `section-frame` encloses their center (or clears it if moved outside).
 */
export function reconcileItemSectionBindings(
  items: SketchCanvasItem[],
  movedIds?: Set<string>
): SketchCanvasItem[] {
  return items.map((it) => {
    if (!isItemEligibleForSectionContainment(it)) return it;
    if (movedIds && !movedIds.has(it.id)) return it;
    const c = getItemWorldCenter(it);
    const host = findEnclosingSectionAtPoint(c.x, c.y, items);
    const nextParentId = host?.id;
    if (it.parentSectionId === nextParentId) return it;
    return { ...it, parentSectionId: nextParentId };
  });
}

/**
 * Inserts a new `section-frame` right after artboards/existing sections so it sits cleanly
 * BEHIND foreground notes/code/ink, and automatically binds any foreground items already inside it.
 */
export function insertSectionFrameBehindForeground(
  items: SketchCanvasItem[],
  section: SketchCanvasItem
): SketchCanvasItem[] {
  let insertIdx = 0;
  for (let i = 0; i < items.length; i++) {
    const k = items[i].kind;
    if (k === 'artboard' || k === 'pdf-artboard' || k === 'section-frame') {
      insertIdx = i + 1;
    }
  }
  const withSection = [
    ...items.slice(0, insertIdx),
    section,
    ...items.slice(insertIdx),
  ];
  // Adopt any foreground items whose center lies inside the newly drawn section!
  return withSection.map((it) => {
    if (!isItemEligibleForSectionContainment(it) || it.locked) return it;
    const c = getItemWorldCenter(it);
    if (isPointInsideRect(c.x, c.y, section)) {
      return { ...it, parentSectionId: section.id };
    }
    return it;
  });
}

/**
 * Computes tight bounding rectangle around all children inside a section (for 1-click "Fit to Contents").
 */
export function computeFitSectionBounds(
  section: SketchCanvasItem,
  items: SketchCanvasItem[],
  pad = 24
): { x: number; y: number; width: number; height: number } | null {
  const children = findSectionChildren(section, items);
  if (children.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ch of children) {
    if (ch.kind === 'arrow' && ch.arrowEnd) {
      minX = Math.min(minX, ch.x, ch.arrowEnd.x2);
      minY = Math.min(minY, ch.y, ch.arrowEnd.y2);
      maxX = Math.max(maxX, ch.x, ch.arrowEnd.x2);
      maxY = Math.max(maxY, ch.y, ch.arrowEnd.y2);
    } else {
      minX = Math.min(minX, ch.x);
      minY = Math.min(minY, ch.y);
      maxX = Math.max(maxX, ch.x + ch.width);
      maxY = Math.max(maxY, ch.y + ch.height);
    }
  }
  return {
    x: Math.round(minX - pad),
    y: Math.round(minY - pad - 18),
    width: Math.max(180, Math.round(maxX - minX + pad * 2)),
    height: Math.max(130, Math.round(maxY - minY + pad * 2 + 18)),
  };
}

/* ============================================================================
 * Ctrl+F Infinite Canvas Search Engine (Sections, Notes, Code, Math & Checklists)
 * ========================================================================== */

export type CanvasSearchFilter = 'all' | 'sections' | 'notes';

export interface CanvasSearchMatch {
  itemId: string;
  kind: SketchCanvasItemKind;
  title: string;
  subtitle: string;
  matchField: 'section' | 'title' | 'content';
  worldRect: { x: number; y: number; width: number; height: number };
}

function getItemWorldBoundsRect(it: SketchCanvasItem): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (it.kind === 'arrow' && it.arrowEnd) {
    const x1 = Math.min(it.x, it.arrowEnd.x2);
    const y1 = Math.min(it.y, it.arrowEnd.y2);
    return {
      x: x1,
      y: y1,
      width: Math.max(40, Math.abs(it.arrowEnd.x2 - it.x)),
      height: Math.max(40, Math.abs(it.arrowEnd.y2 - it.y)),
    };
  }
  return {
    x: it.x,
    y: it.y,
    width: Math.max(40, it.width),
    height: Math.max(30, it.height),
  };
}

/**
 * Searches all visible items on the infinite canvas by section tag, title, code, formula,
 * checklist tasks, or text content. Always ranks Canvas Section tags at the top!
 * When `query` is blank, returns all named `section-frame` divisions so Ctrl+F doubles as a section jumper.
 */
export function searchCanvasItems(
  items: SketchCanvasItem[],
  query: string,
  filter: CanvasSearchFilter = 'all'
): CanvasSearchMatch[] {
  const q = query.trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const results: Array<{ rank: number; match: CanvasSearchMatch }> = [];

  for (const it of items) {
    if (!it.visible) continue;

    if (filter === 'sections' && it.kind !== 'section-frame') continue;
    if (
      filter === 'notes' &&
      it.kind !== 'text' &&
      it.kind !== 'sticky-note' &&
      it.kind !== 'code-block' &&
      it.kind !== 'math-block' &&
      it.kind !== 'checklist' &&
      it.kind !== 'excerpt'
    ) {
      continue;
    }

    // Blank query -> show named sections immediately as a quick jump directory
    if (terms.length === 0) {
      if (it.kind === 'section-frame') {
        const childCount = findSectionChildren(it, items).length;
        results.push({
          rank: 0,
          match: {
            itemId: it.id,
            kind: it.kind,
            title: it.sectionTag || it.name,
            subtitle: `${childCount} item${childCount === 1 ? '' : 's'} inside`,
            matchField: 'section',
            worldRect: getItemWorldBoundsRect(it),
          },
        });
      }
      continue;
    }

    const titleText =
      it.kind === 'section-frame'
        ? it.sectionTag || it.name
        : it.noteTitle || it.name || '';

    const contentParts: string[] = [];
    if (it.textContent) contentParts.push(it.textContent);
    if (it.codeLanguage) contentParts.push(it.codeLanguage);
    if (it.mathExpr) {
      contentParts.push(it.mathExpr);
      contentParts.push(formatEngineeringMathExpr(it.mathExpr));
    }
    if (it.mathCaption) contentParts.push(it.mathCaption);
    if (it.connectorLabel) contentParts.push(it.connectorLabel);
    if (it.checklistItems && it.checklistItems.length > 0) {
      contentParts.push(it.checklistItems.map((c) => c.text).join(' · '));
    }
    if (it.imagePlaceholderLabel) contentParts.push(it.imagePlaceholderLabel);

    const combinedLower = `${titleText}\n${it.name}\n${contentParts.join('\n')}`.toLowerCase();
    const allTermsMatch = terms.every((t) => combinedLower.includes(t));
    if (!allTermsMatch) continue;

    const titleLower = titleText.toLowerCase();
    const titleHit = terms.every((t) => titleLower.includes(t));

    let subtitle = '';
    if (it.kind === 'section-frame') {
      const childCount = findSectionChildren(it, items).length;
      subtitle = `${childCount} item${childCount === 1 ? '' : 's'} inside`;
    } else if (it.kind === 'code-block') {
      subtitle = `${(it.codeLanguage || 'code').toUpperCase()} · ${(it.textContent || '').split(/\r?\n/)[0]?.slice(0, 44) || ''}`;
    } else if (it.kind === 'math-block') {
      subtitle = formatEngineeringMathExpr(it.mathExpr || '').slice(0, 52);
    } else if (it.kind === 'checklist') {
      const done = (it.checklistItems || []).filter((e) => e.checked).length;
      subtitle = `${done}/${(it.checklistItems || []).length} tasks`;
    } else {
      subtitle = (it.textContent || it.name || '').replace(/\s+/g, ' ').slice(0, 52);
    }

    const rank =
      it.kind === 'section-frame'
        ? titleHit
          ? 0
          : 1
        : titleHit
          ? 2
          : 3;

    results.push({
      rank,
      match: {
        itemId: it.id,
        kind: it.kind,
        title: titleText || it.name,
        subtitle,
        matchField: it.kind === 'section-frame' ? 'section' : titleHit ? 'title' : 'content',
        worldRect: getItemWorldBoundsRect(it),
      },
    });
  }

  results.sort((a, b) => a.rank - b.rank || a.match.title.localeCompare(b.match.title));
  return results.map((r) => r.match);
}
