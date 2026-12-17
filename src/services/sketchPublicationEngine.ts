import {
  LineCapStyle,
  LineJoinStyle,
  PDFDocument,
  PDFName,
  StandardFonts,
  TextRenderingMode,
  appendBezierCurve,
  clip,
  closePath,
  degrees,
  endPath,
  fill,
  fillAndStroke,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  rotateDegrees,
  setCharacterSpacing,
  setDashPattern,
  setFillingColor,
  setGraphicsState,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingColor,
  setTextRenderingMode,
  stroke,
  translate,
  type PDFFont,
  type PDFImage,
  type PDFOperator,
  type PDFPage,
} from 'pdf-lib';
import type {
  SketchArtboardGuides,
  SketchBoardDocument,
  SketchCanvasItem,
  SketchImageFitMode,
  SketchImageMaskShape,
  SketchPagePresetId,
  SketchTextAlign,
  VaultFontEntry,
} from '../types/pdf';
import {
  BUILTIN_NOTO_SANS_ID,
  BUILTIN_NOTO_SERIF_ID,
  BUILTIN_UNICODE_FONTS,
  canPdfFontEncodeText,
  getPdfLibFontkit,
  hasNonWinAnsiChars,
  resolveVaultFontBytesById,
} from './fontVaultEngine';
import { resolveConnectorGeometry } from './sketchProEngine';
import type { WorldRect } from './sketchLayoutOps';
import {
  CODE_LANGUAGE_OPTIONS,
  CODE_THEME_PALETTES,
  STICKY_NOTE_THEMES,
  formatEngineeringMathExpr,
  tokenizeCodeLine,
} from './sketchNotesEngine';

/* ============================================================================
 * Module 3 — Magazine, Flyer & Print Layout Engine + True Vector PDF Exporter
 * 100% Local & Offline · Pure TypeScript (Browser & Node unit-test compatible)
 * ========================================================================== */

export const MM_TO_PT = 72 / 25.4;

export function mmToPt(mm: number): number {
  return mm * MM_TO_PT;
}

export interface PrintPagePresetSpec {
  id: Exclude<SketchPagePresetId, 'custom'>;
  label: string;
  shortLabel: string;
  sizeNote: string;
  widthPt: number;
  heightPt: number;
  defaultGuides: SketchArtboardGuides;
}

export const PRINT_PAGE_PRESETS: PrintPagePresetSpec[] = [
  {
    id: 'a4-portrait',
    label: 'A4 Portrait',
    shortLabel: 'A4',
    sizeNote: '210 × 297 mm',
    widthPt: 595,
    heightPt: 842,
    defaultGuides: {
      presetId: 'a4-portrait',
      bleedMm: 3,
      marginTop: 42,
      marginBottom: 46,
      marginLeft: 40,
      marginRight: 40,
      columns: 3,
      columnGutter: 14,
      rows: 1,
      rowGutter: 14,
      baselineStep: 14,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'a4-landscape',
    label: 'A4 Landscape',
    shortLabel: 'A4 L',
    sizeNote: '297 × 210 mm',
    widthPt: 842,
    heightPt: 595,
    defaultGuides: {
      presetId: 'a4-landscape',
      bleedMm: 3,
      marginTop: 36,
      marginBottom: 38,
      marginLeft: 40,
      marginRight: 40,
      columns: 4,
      columnGutter: 14,
      rows: 1,
      rowGutter: 14,
      baselineStep: 14,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'a5-portrait',
    label: 'A5 Flyer',
    shortLabel: 'A5',
    sizeNote: '148 × 210 mm',
    widthPt: 420,
    heightPt: 595,
    defaultGuides: {
      presetId: 'a5-portrait',
      bleedMm: 3,
      marginTop: 28,
      marginBottom: 28,
      marginLeft: 26,
      marginRight: 26,
      columns: 2,
      columnGutter: 12,
      rows: 1,
      rowGutter: 12,
      baselineStep: 12,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'letter-portrait',
    label: 'US Letter',
    shortLabel: 'Letter',
    sizeNote: '8.5 × 11 in',
    widthPt: 612,
    heightPt: 792,
    defaultGuides: {
      presetId: 'letter-portrait',
      bleedMm: 3.175,
      marginTop: 42,
      marginBottom: 42,
      marginLeft: 40,
      marginRight: 40,
      columns: 3,
      columnGutter: 14,
      rows: 1,
      rowGutter: 14,
      baselineStep: 14,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'letter-landscape',
    label: 'Letter Landscape',
    shortLabel: 'Letter L',
    sizeNote: '11 × 8.5 in',
    widthPt: 792,
    heightPt: 612,
    defaultGuides: {
      presetId: 'letter-landscape',
      bleedMm: 3.175,
      marginTop: 36,
      marginBottom: 36,
      marginLeft: 40,
      marginRight: 40,
      columns: 4,
      columnGutter: 14,
      rows: 1,
      rowGutter: 14,
      baselineStep: 14,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'a4-spread',
    label: 'A4 Magazine Spread',
    shortLabel: 'A4 Spread',
    sizeNote: '420 × 297 mm · 2p',
    widthPt: 1190,
    heightPt: 842,
    defaultGuides: {
      presetId: 'a4-spread',
      isSpread: true,
      foldPanels: 2,
      bleedMm: 3,
      marginTop: 44,
      marginBottom: 48,
      marginLeft: 42,
      marginRight: 42,
      columns: 3,
      columnGutter: 14,
      rows: 3,
      rowGutter: 16,
      baselineStep: 14,
      showGuides: true,
      showBleed: true,
      showBaseline: true,
      snapToGuides: true,
    },
  },
  {
    id: 'letter-spread',
    label: 'Letter Spread',
    shortLabel: 'Letter 2p',
    sizeNote: '17 × 11 in · 2p',
    widthPt: 1224,
    heightPt: 792,
    defaultGuides: {
      presetId: 'letter-spread',
      isSpread: true,
      foldPanels: 2,
      bleedMm: 3.175,
      marginTop: 42,
      marginBottom: 44,
      marginLeft: 40,
      marginRight: 40,
      columns: 3,
      columnGutter: 14,
      rows: 3,
      rowGutter: 14,
      baselineStep: 14,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'trifold-a4',
    label: 'Tri-Fold Brochure (A4)',
    shortLabel: 'Tri-Fold',
    sizeNote: '297 × 210 mm · 3 panels',
    widthPt: 842,
    heightPt: 595,
    defaultGuides: {
      presetId: 'trifold-a4',
      foldPanels: 3,
      bleedMm: 3,
      marginTop: 28,
      marginBottom: 28,
      marginLeft: 24,
      marginRight: 24,
      columns: 1,
      columnGutter: 10,
      rows: 2,
      rowGutter: 14,
      baselineStep: 12,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'a3-poster',
    label: 'A3 Poster',
    shortLabel: 'A3',
    sizeNote: '297 × 420 mm',
    widthPt: 842,
    heightPt: 1191,
    defaultGuides: {
      presetId: 'a3-poster',
      bleedMm: 5,
      marginTop: 52,
      marginBottom: 52,
      marginLeft: 48,
      marginRight: 48,
      columns: 4,
      columnGutter: 18,
      rows: 3,
      rowGutter: 20,
      baselineStep: 16,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'dl-flyer',
    label: 'DL Rack Flyer',
    shortLabel: 'DL',
    sizeNote: '99 × 210 mm',
    widthPt: 281,
    heightPt: 595,
    defaultGuides: {
      presetId: 'dl-flyer',
      bleedMm: 3,
      marginTop: 22,
      marginBottom: 22,
      marginLeft: 20,
      marginRight: 20,
      columns: 2,
      columnGutter: 10,
      rows: 1,
      rowGutter: 10,
      baselineStep: 12,
      showGuides: true,
      showBleed: true,
      showBaseline: false,
      snapToGuides: true,
    },
  },
  {
    id: 'square-social',
    label: 'Square Promo',
    shortLabel: 'Square',
    sizeNote: '600 × 600 pt',
    widthPt: 600,
    heightPt: 600,
    defaultGuides: {
      presetId: 'square-social',
      bleedMm: 0,
      marginTop: 36,
      marginBottom: 36,
      marginLeft: 36,
      marginRight: 36,
      columns: 2,
      columnGutter: 16,
      rows: 2,
      rowGutter: 16,
      baselineStep: 0,
      showGuides: true,
      showBleed: false,
      showBaseline: false,
      snapToGuides: true,
    },
  },
];

export function getPrintPagePreset(id: SketchPagePresetId): PrintPagePresetSpec {
  return PRINT_PAGE_PRESETS.find((p) => p.id === id) || PRINT_PAGE_PRESETS[0];
}

export function createDefaultArtboardGuides(
  presetId: SketchPagePresetId = 'a4-portrait'
): SketchArtboardGuides {
  return { ...getPrintPagePreset(presetId).defaultGuides };
}

export function createPrintArtboardItem(
  presetId: Exclude<SketchPagePresetId, 'custom'>,
  origin: { x: number; y: number },
  customName?: string
): SketchCanvasItem {
  const preset = getPrintPagePreset(presetId);
  return {
    id: crypto.randomUUID(),
    name: customName || `${preset.label} (${preset.sizeNote})`,
    kind: 'artboard',
    x: Math.round(origin.x),
    y: Math.round(origin.y),
    width: preset.widthPt,
    height: preset.heightPt,
    rotation: 0,
    cornerRadius: 0,
    fillEnabled: true,
    fillColor: '#ffffff',
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: '#cbd5e1',
    strokeWidth: 1,
    dashStyle: 'solid',
    shadowEnabled: true,
    shadowBlur: 28,
    shadowOffsetY: 12,
    shadowColor: 'rgba(0,0,0,0.22)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    artboardGuides: { ...preset.defaultGuides },
  };
}

/* ============================================================================
 * 1. Artboard Layout Guides Geometry & Smart Grid Snapping
 * ========================================================================== */

export interface ArtboardGuideGeometry {
  bleedPt: number;
  bleedRect: WorldRect;
  trimRect: WorldRect;
  marginRects: WorldRect[];
  columnRects: WorldRect[];
  rowRects: WorldRect[];
  foldLinesX: number[];
  baselineYs: number[];
}

export function computeArtboardGuideGeometry(artboard: SketchCanvasItem): ArtboardGuideGeometry | null {
  const g = artboard.artboardGuides;
  if (!g) return null;

  const bleedPt = Math.max(0, mmToPt(g.bleedMm || 0));
  const trimRect: WorldRect = {
    x: artboard.x,
    y: artboard.y,
    width: artboard.width,
    height: artboard.height,
  };
  const bleedRect: WorldRect = {
    x: artboard.x - bleedPt,
    y: artboard.y - bleedPt,
    width: artboard.width + bleedPt * 2,
    height: artboard.height + bleedPt * 2,
  };

  const panels = g.foldPanels && g.foldPanels >= 2 ? Math.min(4, Math.round(g.foldPanels)) : g.isSpread ? 2 : 1;
  const panelW = artboard.width / panels;
  const foldLinesX: number[] = [];
  for (let p = 1; p < panels; p++) {
    foldLinesX.push(artboard.x + panelW * p);
  }

  const marginRects: WorldRect[] = [];
  const columnRects: WorldRect[] = [];
  const rowRects: WorldRect[] = [];

  const colsPerPanel = Math.max(1, Math.min(12, Math.round(g.columns || 1)));
  const colGutter = Math.max(0, g.columnGutter || 0);
  const rowsCount = Math.max(1, Math.min(8, Math.round(g.rows || 1)));
  const rowGutter = Math.max(0, g.rowGutter || 0);

  for (let p = 0; p < panels; p++) {
    const px = artboard.x + p * panelW;
    // Mirror inner/outer margins on a 2-page facing spread!
    const ml = panels === 2 && p === 1 ? g.marginRight : g.marginLeft;
    const mr = panels === 2 && p === 1 ? g.marginLeft : g.marginRight;
    const innerX = px + Math.max(0, Math.min(panelW * 0.4, ml));
    const innerW = Math.max(16, panelW - ml - mr);
    const innerY = artboard.y + Math.max(0, Math.min(artboard.height * 0.4, g.marginTop));
    const innerH = Math.max(16, artboard.height - g.marginTop - g.marginBottom);

    marginRects.push({ x: innerX, y: innerY, width: innerW, height: innerH });

    const totalGutterW = colGutter * (colsPerPanel - 1);
    const colW = Math.max(8, (innerW - totalGutterW) / colsPerPanel);
    for (let c = 0; c < colsPerPanel; c++) {
      columnRects.push({
        x: innerX + c * (colW + colGutter),
        y: innerY,
        width: colW,
        height: innerH,
      });
    }

    if (rowsCount > 1) {
      const totalGutterH = rowGutter * (rowsCount - 1);
      const rowH = Math.max(8, (innerH - totalGutterH) / rowsCount);
      for (let r = 0; r < rowsCount; r++) {
        rowRects.push({
          x: innerX,
          y: innerY + r * (rowH + rowGutter),
          width: innerW,
          height: rowH,
        });
      }
    }
  }

  const baselineYs: number[] = [];
  const step = g.baselineStep || 0;
  if (step >= 6) {
    const startY = artboard.y + g.marginTop + step;
    const endY = artboard.y + artboard.height - g.marginBottom;
    for (let y = startY; y <= endY + 0.25; y += step) {
      baselineYs.push(y);
    }
  }

  return {
    bleedPt,
    bleedRect,
    trimRect,
    marginRects,
    columnRects,
    rowRects,
    foldLinesX,
    baselineYs,
  };
}

export const SKETCH_DOT_GRID_STEP = 24;

export type MagneticSnapKind = 'layer' | 'guide' | 'baseline' | 'dot';

export interface MagneticSnapTarget {
  value: number;
  kind: Exclude<MagneticSnapKind, 'dot'>;
}

export interface MagneticSnapTargets {
  xs: MagneticSnapTarget[];
  ys: MagneticSnapTarget[];
}

export interface MagneticSnapFilterOptions {
  guidesGloballyVisible?: boolean;
  snapToLayers?: boolean;
  snapToGuides?: boolean;
  snapToBaseline?: boolean;
}

export interface MagneticSnapResultPoint {
  x: number;
  y: number;
  guideX?: number;
  guideY?: number;
  guideXKind?: MagneticSnapKind;
  guideYKind?: MagneticSnapKind;
}

export function collectArtboardSnapTargets(
  items: SketchCanvasItem[],
  excludeIds: Set<string>,
  guidesGloballyVisible = true,
  includeBaseline = false
): { xs: number[]; ys: number[]; baselineYs: number[] } {
  if (!guidesGloballyVisible) return { xs: [], ys: [], baselineYs: [] };
  const xs: number[] = [];
  const ys: number[] = [];
  const baselineYs: number[] = [];
  for (const it of items) {
    if (excludeIds.has(it.id) || !it.visible || it.kind !== 'artboard' || !it.artboardGuides) continue;
    const g = it.artboardGuides;
    if (!g.showGuides || g.snapToGuides === false) continue;
    const geom = computeArtboardGuideGeometry(it);
    if (!geom) continue;
    // Artboard trim edges & center
    xs.push(it.x, it.x + it.width / 2, it.x + it.width);
    ys.push(it.y, it.y + it.height / 2, it.y + it.height);
    if (g.showBleed && geom.bleedPt > 0.5) {
      xs.push(geom.bleedRect.x, geom.bleedRect.x + geom.bleedRect.width);
      ys.push(geom.bleedRect.y, geom.bleedRect.y + geom.bleedRect.height);
    }
    for (const fx of geom.foldLinesX) xs.push(fx);
    for (const mr of geom.marginRects) {
      xs.push(mr.x, mr.x + mr.width / 2, mr.x + mr.width);
      ys.push(mr.y, mr.y + mr.height / 2, mr.y + mr.height);
    }
    for (const cr of geom.columnRects) {
      xs.push(cr.x, cr.x + cr.width);
    }
    for (const rr of geom.rowRects) {
      ys.push(rr.y, rr.y + rr.height);
    }
    if (includeBaseline && g.showBaseline && geom.baselineYs.length > 0) {
      for (const by of geom.baselineYs) baselineYs.push(by);
    }
  }
  return { xs, ys, baselineYs };
}

/**
 * Collects all candidate vertical & horizontal magnetic snap lines across visible layers,
 * artboard layout guides (bleed, trim, margins, panel centers, columns, rows, fold creases),
 * and visible baseline grids.
 */
export function collectMagneticSnapTargets(
  items: SketchCanvasItem[],
  excludeIds: Set<string>,
  opts: MagneticSnapFilterOptions = {}
): MagneticSnapTargets {
  const {
    guidesGloballyVisible = true,
    snapToLayers = true,
    snapToGuides = true,
    snapToBaseline = true,
  } = opts;
  const xs: MagneticSnapTarget[] = [];
  const ys: MagneticSnapTarget[] = [];

  if (snapToLayers) {
    for (const other of items) {
      if (excludeIds.has(other.id) || !other.visible) continue;
      xs.push(
        { value: other.x, kind: 'layer' },
        { value: other.x + other.width / 2, kind: 'layer' },
        { value: other.x + other.width, kind: 'layer' }
      );
      ys.push(
        { value: other.y, kind: 'layer' },
        { value: other.y + other.height / 2, kind: 'layer' },
        { value: other.y + other.height, kind: 'layer' }
      );
    }
  }

  if (snapToGuides || snapToBaseline) {
    const ag = collectArtboardSnapTargets(
      items,
      excludeIds,
      guidesGloballyVisible,
      snapToBaseline
    );
    if (snapToGuides) {
      for (const v of ag.xs) xs.push({ value: v, kind: 'guide' });
      for (const v of ag.ys) ys.push({ value: v, kind: 'guide' });
    }
    if (snapToBaseline) {
      for (const v of ag.baselineYs) ys.push({ value: v, kind: 'baseline' });
    }
  }

  return { xs, ys };
}

function findClosestAxisMatch(
  probes: number[],
  targets: MagneticSnapTarget[],
  threshold: number
): { delta: number; guide: number; kind: Exclude<MagneticSnapKind, 'dot'>; dist: number } | null {
  let best: {
    delta: number;
    guide: number;
    kind: Exclude<MagneticSnapKind, 'dot'>;
    dist: number;
  } | null = null;
  // Tiny priority bias so exact ties favor layout guides > layer edges > baseline lines
  const kindRank = (k: Exclude<MagneticSnapKind, 'dot'>) =>
    k === 'guide' ? 0 : k === 'layer' ? 1 : 2;

  for (const probe of probes) {
    for (const t of targets) {
      const dist = Math.abs(t.value - probe);
      if (dist > threshold) continue;
      if (
        !best ||
        dist < best.dist - 0.05 ||
        (Math.abs(dist - best.dist) <= 0.05 && kindRank(t.kind) < kindRank(best.kind))
      ) {
        best = { delta: t.value - probe, guide: t.value, kind: t.kind, dist };
      }
    }
  }
  return best;
}

/**
 * Closest-match magnetic snapping for moving a bounding box (single or multi-selected items).
 * Supports full cross-edge alignment (e.g. left -> neighbor right), centers, layout guides,
 * baseline grids, and optional canvas dot-grid fallback.
 */
export function snapRectMove(
  rect: WorldRect,
  targets: MagneticSnapTargets,
  threshold: number,
  opts?: { snapToDotGrid?: boolean; dotStep?: number }
): MagneticSnapResultPoint {
  const dotStep = Math.max(4, opts?.dotStep ?? SKETCH_DOT_GRID_STEP);
  const dotThresh = Math.min(threshold, dotStep * 0.42);

  const matchX = findClosestAxisMatch(
    [rect.x, rect.x + rect.width / 2, rect.x + rect.width],
    targets.xs,
    threshold
  );
  const matchY = findClosestAxisMatch(
    [rect.y, rect.y + rect.height / 2, rect.y + rect.height],
    targets.ys,
    threshold
  );

  let outX = rect.x;
  let guideX: number | undefined;
  let guideXKind: MagneticSnapKind | undefined;
  if (matchX) {
    outX = rect.x + matchX.delta;
    guideX = matchX.guide;
    guideXKind = matchX.kind;
  } else if (opts?.snapToDotGrid) {
    const snapped = Math.round(rect.x / dotStep) * dotStep;
    if (Math.abs(snapped - rect.x) <= dotThresh) {
      outX = snapped;
      guideX = snapped;
      guideXKind = 'dot';
    }
  }

  let outY = rect.y;
  let guideY: number | undefined;
  let guideYKind: MagneticSnapKind | undefined;
  if (matchY) {
    outY = rect.y + matchY.delta;
    guideY = matchY.guide;
    guideYKind = matchY.kind;
  } else if (opts?.snapToDotGrid) {
    const snapped = Math.round(rect.y / dotStep) * dotStep;
    if (Math.abs(snapped - rect.y) <= dotThresh) {
      outY = snapped;
      guideY = snapped;
      guideYKind = 'dot';
    }
  }

  return { x: outX, y: outY, guideX, guideY, guideXKind, guideYKind };
}

/**
 * Closest-match magnetic snapping for a single world-space cursor/handle point
 * (corner resizing, drawing new shapes/image-frames/artboards, placing text or bezier nodes).
 */
export function snapPointToTargets(
  x: number,
  y: number,
  targets: MagneticSnapTargets,
  threshold: number,
  opts?: { snapToDotGrid?: boolean; dotStep?: number }
): MagneticSnapResultPoint {
  const dotStep = Math.max(4, opts?.dotStep ?? SKETCH_DOT_GRID_STEP);
  const dotThresh = Math.min(threshold, dotStep * 0.42);

  const matchX = findClosestAxisMatch([x], targets.xs, threshold);
  const matchY = findClosestAxisMatch([y], targets.ys, threshold);

  let outX = x;
  let guideX: number | undefined;
  let guideXKind: MagneticSnapKind | undefined;
  if (matchX) {
    outX = matchX.guide;
    guideX = matchX.guide;
    guideXKind = matchX.kind;
  } else if (opts?.snapToDotGrid) {
    const snapped = Math.round(x / dotStep) * dotStep;
    if (Math.abs(snapped - x) <= dotThresh) {
      outX = snapped;
      guideX = snapped;
      guideXKind = 'dot';
    }
  }

  let outY = y;
  let guideY: number | undefined;
  let guideYKind: MagneticSnapKind | undefined;
  if (matchY) {
    outY = matchY.guide;
    guideY = matchY.guide;
    guideYKind = matchY.kind;
  } else if (opts?.snapToDotGrid) {
    const snapped = Math.round(y / dotStep) * dotStep;
    if (Math.abs(snapped - y) <= dotThresh) {
      outY = snapped;
      guideY = snapped;
      guideYKind = 'dot';
    }
  }

  return { x: outX, y: outY, guideX, guideY, guideXKind, guideYKind };
}

/* ============================================================================
 * 2. Image Crop / Pan-Zoom & Editorial Vector Mask Shapes
 * ========================================================================== */

export const IMAGE_MASK_SHAPE_OPTIONS: Array<{ id: SketchImageMaskShape; label: string }> = [
  { id: 'rect', label: 'Rect' },
  { id: 'rounded', label: 'Round' },
  { id: 'circle', label: 'Circle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'arch', label: 'Arch' },
  { id: 'hexagon', label: 'Hex' },
  { id: 'diamond', label: 'Diamond' },
];

export function buildImageMaskSvgPath(
  x: number,
  y: number,
  width: number,
  height: number,
  shape: SketchImageMaskShape = 'rect',
  cornerRadius = 0
): string {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const f = (n: number) => n.toFixed(2);

  if (shape === 'circle') {
    const r = Math.min(w, h) / 2;
    const cx = x + w / 2;
    const cy = y + h / 2;
    return `M ${f(cx - r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 0 ${f(cx + r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 0 ${f(cx - r)} ${f(cy)} Z`;
  }
  if (shape === 'ellipse') {
    const rx = w / 2;
    const ry = h / 2;
    const cx = x + rx;
    const cy = y + ry;
    return `M ${f(cx - rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(cy)} Z`;
  }
  if (shape === 'arch') {
    const rx = w / 2;
    const ry = Math.min(h * 0.55, w / 2);
    return [
      `M ${f(x)} ${f(y + h)}`,
      `L ${f(x)} ${f(y + ry)}`,
      `A ${f(rx)} ${f(ry)} 0 0 1 ${f(x + w)} ${f(y + ry)}`,
      `L ${f(x + w)} ${f(y + h)}`,
      'Z',
    ].join(' ');
  }
  if (shape === 'hexagon') {
    const pts: Array<[number, number]> = [
      [x + w * 0.5, y],
      [x + w, y + h * 0.25],
      [x + w, y + h * 0.75],
      [x + w * 0.5, y + h],
      [x, y + h * 0.75],
      [x, y + h * 0.25],
    ];
    return `M ${pts.map(([px, py]) => `${f(px)} ${f(py)}`).join(' L ')} Z`;
  }
  if (shape === 'diamond') {
    const pts: Array<[number, number]> = [
      [x + w * 0.5, y],
      [x + w, y + h * 0.5],
      [x + w * 0.5, y + h],
      [x, y + h * 0.5],
    ];
    return `M ${pts.map(([px, py]) => `${f(px)} ${f(py)}`).join(' L ')} Z`;
  }

  const r =
    shape === 'rounded'
      ? Math.max(0, Math.min(Math.min(w, h) / 2, cornerRadius > 0 ? cornerRadius : Math.min(w, h) * 0.14))
      : Math.max(0, Math.min(Math.min(w, h) / 2, cornerRadius));

  if (r <= 0.25) {
    return `M ${f(x)} ${f(y)} L ${f(x + w)} ${f(y)} L ${f(x + w)} ${f(y + h)} L ${f(x)} ${f(y + h)} Z`;
  }
  return [
    `M ${f(x + r)} ${f(y)}`,
    `L ${f(x + w - r)} ${f(y)}`,
    `A ${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}`,
    `L ${f(x + w)} ${f(y + h - r)}`,
    `A ${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}`,
    `L ${f(x + r)} ${f(y + h)}`,
    `A ${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}`,
    `L ${f(x)} ${f(y + r)}`,
    `A ${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}`,
    'Z',
  ].join(' ');
}

export function computeImageCropRect(
  frameW: number,
  frameH: number,
  naturalW: number,
  naturalH: number,
  fit: SketchImageFitMode = 'cover',
  zoom = 1,
  offsetXPercent = 0,
  offsetYPercent = 0
): { dx: number; dy: number; dw: number; dh: number } {
  const safeZoom = Math.max(1, Math.min(3, zoom || 1));
  const ox = Math.max(-100, Math.min(100, offsetXPercent || 0)) / 100;
  const oy = Math.max(-100, Math.min(100, offsetYPercent || 0)) / 100;

  if (fit === 'fill' || naturalW <= 0 || naturalH <= 0) {
    const dw = frameW * safeZoom;
    const dh = frameH * safeZoom;
    const dx = (frameW - dw) / 2 - ox * ((dw - frameW) / 2);
    const dy = (frameH - dh) / 2 - oy * ((dh - frameH) / 2);
    return { dx, dy, dw, dh };
  }

  const scaleBase =
    fit === 'contain'
      ? Math.min(frameW / naturalW, frameH / naturalH)
      : Math.max(frameW / naturalW, frameH / naturalH);
  const scale = scaleBase * safeZoom;
  const dw = naturalW * scale;
  const dh = naturalH * scale;
  const slackX = (dw - frameW) / 2;
  const slackY = (dh - frameH) / 2;
  const dx = (frameW - dw) / 2 - ox * (Math.abs(slackX) > 0.5 ? slackX : frameW * 0.25);
  const dy = (frameH - dh) / 2 - oy * (Math.abs(slackY) > 0.5 ? slackY : frameH * 0.25);
  return { dx, dy, dw, dh };
}

export function svgPreserveAspectForFit(fit: SketchImageFitMode = 'fill'): string {
  if (fit === 'cover') return 'xMidYMid slice';
  if (fit === 'contain') return 'xMidYMid meet';
  return 'none';
}

export function isRichImageFrame(item: SketchCanvasItem): boolean {
  return Boolean(
    (item.imageMaskShape && item.imageMaskShape !== 'rect') ||
      item.cornerRadius > 0 ||
      (item.imageFit && item.imageFit !== 'fill') ||
      (item.imageZoom && item.imageZoom > 1.001) ||
      item.imageOffsetX ||
      item.imageOffsetY ||
      !item.imageDataUrl
  );
}

/* ============================================================================
 * 3. Multi-Column Linked Text Frames, Text Wrap (Runaround) & Drop Caps Engine
 * ========================================================================== */

export interface PlacedTextLine {
  text: string;
  x: number; // world-space left edge of line slot
  y: number; // world-space baseline Y
  slotWidth: number;
  textWidth: number;
  columnIndex: number;
  align: SketchTextAlign;
  justifyWordExtra: number; // extra pt between words when justified
  isParagraphEnd: boolean;
}

export interface PlacedDropCap {
  char: string;
  x: number; // world-space left edge
  y: number; // world-space baseline Y
  fontSize: number;
  boxWidth: number;
  boxHeight: number;
  color: string;
}

export interface ComputedTextFrameLayout {
  itemId: string;
  storyHeadId: string;
  chainIndex: number;
  chainLength: number;
  columnRects: WorldRect[];
  lines: PlacedTextLine[];
  dropCap?: PlacedDropCap;
  overflowed: boolean;
  overflowWordCount: number;
  isLinkedHead: boolean;
  isLinkedContinuation: boolean;
  nextLinkedId?: string;
  prevLinkedId?: string;
}

export type TextWidthMeasurer = (
  text: string,
  fontSize: number,
  item: SketchCanvasItem
) => number;

/**
 * Fast, calibrated typographic width estimator usable in both SVG browser render and Node tests.
 */
export function estimateTextWidth(
  text: string,
  fontSize: number,
  item: SketchCanvasItem
): number {
  if (!text) return 0;
  const fam = (item.fontFamily || '').toLowerCase();
  const isMono = fam.includes('mono') || fam.includes('consolas') || fam.includes('courier');
  const isSerif = fam.includes('serif') || fam.includes('georgia') || fam.includes('times');
  const boldMul = item.fontWeight === '700' ? 1.055 : item.fontWeight === '600' ? 1.025 : 1.0;
  const tracking = item.letterSpacing || 0;

  let sum = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (isMono) {
      sum += 0.6 * fontSize;
    } else if (ch === ' ') {
      sum += (isSerif ? 0.27 : 0.28) * fontSize;
    } else if ('iIljt1!|.,:;\'"`'.includes(ch)) {
      sum += 0.27 * fontSize * boldMul;
    } else if ('f r()[]{}/\\-'.includes(ch)) {
      sum += 0.35 * fontSize * boldMul;
    } else if ('mwMW@%&'.includes(ch)) {
      sum += (isSerif ? 0.84 : 0.82) * fontSize * boldMul;
    } else if (ch >= 'A' && ch <= 'Z') {
      sum += (isSerif ? 0.66 : 0.65) * fontSize * boldMul;
    } else if (ch >= 'À' && ch <= 'Ö') {
      sum += 0.66 * fontSize * boldMul;
    } else if (ch >= '0' && ch <= '9') {
      sum += 0.55 * fontSize * boldMul;
    } else {
      sum += (isSerif ? 0.49 : 0.51) * fontSize * boldMul;
    }
    if (i < text.length - 1) sum += tracking;
  }
  return sum;
}

export function findStoryHeadId(items: SketchCanvasItem[], itemId: string): string {
  const prevMap = new Map<string, string>();
  for (const it of items) {
    if (it.kind === 'text' && it.nextLinkedTextId) {
      if (!prevMap.has(it.nextLinkedTextId)) {
        prevMap.set(it.nextLinkedTextId, it.id);
      }
    }
  }
  let cur = itemId;
  const visited = new Set<string>([cur]);
  while (prevMap.has(cur)) {
    const p = prevMap.get(cur)!;
    if (visited.has(p)) break;
    visited.add(p);
    cur = p;
  }
  return cur;
}

export function getStoryChainIds(items: SketchCanvasItem[], anyMemberId: string): string[] {
  const byId = new Map(items.filter((i) => i.kind === 'text').map((i) => [i.id, i]));
  if (!byId.has(anyMemberId)) return [];
  const head = findStoryHeadId(items, anyMemberId);
  const chain: string[] = [];
  const seen = new Set<string>();
  let cur: string | undefined = head;
  while (cur && byId.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    chain.push(cur);
    const nextId: string | undefined = byId.get(cur)!.nextLinkedTextId;
    cur = nextId && byId.has(nextId) ? nextId : undefined;
  }
  return chain;
}

export function wouldCreateLinkCycle(
  items: SketchCanvasItem[],
  fromId: string,
  toId: string
): boolean {
  if (fromId === toId) return true;
  const byId = new Map(items.filter((i) => i.kind === 'text').map((i) => [i.id, i]));
  const seen = new Set<string>([fromId]);
  let cur: string | undefined = toId;
  while (cur && byId.has(cur)) {
    if (seen.has(cur)) return true;
    seen.add(cur);
    cur = byId.get(cur)!.nextLinkedTextId;
  }
  return false;
}

interface HorizontalSpan {
  x0: number;
  x1: number;
}

function subtractInterval(spans: HorizontalSpan[], cut0: number, cut1: number): HorizontalSpan[] {
  if (cut1 <= cut0) return spans;
  const next: HorizontalSpan[] = [];
  for (const s of spans) {
    if (cut1 <= s.x0 || cut0 >= s.x1) {
      next.push(s);
    } else {
      if (cut0 > s.x0) next.push({ x0: s.x0, x1: cut0 });
      if (cut1 < s.x1) next.push({ x0: cut1, x1: s.x1 });
    }
  }
  return next;
}

function computeObstacleHorizontalCut(
  obs: SketchCanvasItem,
  bandTop: number,
  bandBottom: number
): [number, number] | null {
  const pad = Math.max(0, obs.textWrapPadding ?? 10);
  const top = obs.y - pad;
  const bottom = obs.y + obs.height + pad;
  if (bandBottom <= top || bandTop >= bottom) return null;

  const isCircle = obs.kind === 'image' && obs.imageMaskShape === 'circle';
  const isEllipse =
    obs.kind === 'ellipse' || (obs.kind === 'image' && obs.imageMaskShape === 'ellipse');

  if (isCircle || isEllipse) {
    const cx = obs.x + obs.width / 2;
    const cy = obs.y + obs.height / 2;
    const rx = (isCircle ? Math.min(obs.width, obs.height) / 2 : obs.width / 2) + pad;
    const ry = (isCircle ? Math.min(obs.width, obs.height) / 2 : obs.height / 2) + pad;
    // Closest point of vertical band [bandTop, bandBottom] to ellipse horizontal equator cy
    const nearestDy =
      cy >= bandTop && cy <= bandBottom
        ? 0
        : Math.min(Math.abs(bandTop - cy), Math.abs(bandBottom - cy));
    if (nearestDy >= ry) return null;
    const halfChord = rx * Math.sqrt(Math.max(0, 1 - (nearestDy * nearestDy) / (ry * ry)));
    return [cx - halfChord, cx + halfChord];
  }

  return [obs.x - pad, obs.x + obs.width + pad];
}

function findEnclosingArtboardBaseline(
  items: SketchCanvasItem[],
  frame: SketchCanvasItem
): { originY: number; step: number } | null {
  if (!frame.snapToBaseline) return null;
  const cx = frame.x + frame.width / 2;
  const cy = frame.y + frame.height / 2;
  for (const it of items) {
    if (
      it.kind === 'artboard' &&
      it.visible &&
      it.artboardGuides &&
      it.artboardGuides.baselineStep >= 6 &&
      cx >= it.x &&
      cx <= it.x + it.width &&
      cy >= it.y &&
      cy <= it.y + it.height
    ) {
      return {
        originY: it.y + it.artboardGuides.marginTop,
        step: it.artboardGuides.baselineStep,
      };
    }
  }
  return null;
}

interface StoryToken {
  word: string;
  paragraphEnd: boolean;
  isBlankLine?: boolean;
}

function tokenizeStory(rawText: string, uppercase: boolean): StoryToken[] {
  const source = uppercase ? rawText.toUpperCase() : rawText;
  const paragraphs = source.replace(/\r\n/g, '\n').split('\n');
  const tokens: StoryToken[] = [];
  for (let p = 0; p < paragraphs.length; p++) {
    const trimmed = paragraphs[p].trim();
    if (!trimmed) {
      tokens.push({ word: '', paragraphEnd: true, isBlankLine: true });
      continue;
    }
    const words = trimmed.split(/\s+/);
    for (let w = 0; w < words.length; w++) {
      tokens.push({
        word: words[w],
        paragraphEnd: w === words.length - 1,
      });
    }
  }
  return tokens;
}

export function isEditorialRichText(item: SketchCanvasItem): boolean {
  return Boolean(
    (item.textColumns && item.textColumns > 1) ||
      item.nextLinkedTextId ||
      (item.dropCapLines && item.dropCapLines >= 2) ||
      item.frameBgEnabled ||
      (item.textAlign && item.textAlign !== 'left') ||
      item.textTransform === 'uppercase' ||
      (item.letterSpacing && item.letterSpacing !== 0) ||
      (item.padding && item.padding > 0) ||
      item.snapToBaseline
  );
}

/**
 * Computes deterministic multi-column, linked-frame, obstacle-wrapped, drop-cap text layouts
 * for EVERY visible text item on a board.
 */
export function layoutLinkedTextStories(
  items: SketchCanvasItem[],
  measurer: TextWidthMeasurer = estimateTextWidth
): Map<string, ComputedTextFrameLayout> {
  const result = new Map<string, ComputedTextFrameLayout>();
  const textItems = items.filter((i) => i.kind === 'text');
  const incomingCount = new Map<string, string>();
  const byId = new Map<string, SketchCanvasItem>();
  for (const t of textItems) {
    byId.set(t.id, t);
  }
  for (const t of textItems) {
    if (t.nextLinkedTextId && byId.has(t.nextLinkedTextId) && !incomingCount.has(t.nextLinkedTextId)) {
      incomingCount.set(t.nextLinkedTextId, t.id);
    }
  }

  const obstacles = items.filter(
    (i) => i.visible && i.textWrapEnabled && i.kind !== 'artboard' && i.kind !== 'pdf-artboard'
  );

  // Collect story heads (no incoming link, plus fallback for any isolated cycle)
  const visitedIds = new Set<string>();
  const heads: string[] = [];
  for (const t of textItems) {
    if (!incomingCount.has(t.id)) heads.push(t.id);
  }
  for (const t of textItems) {
    if (!heads.includes(t.id) && !incomingCount.has(findStoryHeadId(items, t.id))) {
      heads.push(t.id);
    }
  }

  const processChain = (headId: string) => {
    const chainIds: string[] = [];
    let cur: string | undefined = headId;
    while (cur && byId.has(cur) && !visitedIds.has(cur)) {
      visitedIds.add(cur);
      chainIds.push(cur);
      const nxt: string | undefined = byId.get(cur)!.nextLinkedTextId;
      cur = nxt && byId.has(nxt) ? nxt : undefined;
    }
    if (chainIds.length === 0) return;

    const headItem = byId.get(chainIds[0])!;
    const rawStory = headItem.textContent || '';
    const uppercase = headItem.textTransform === 'uppercase';
    const fontSize = Math.max(6, headItem.fontSize || 14);
    const lineHeightMul = Math.max(0.95, Math.min(2.6, headItem.lineHeight || 1.32));
    const lineStep = fontSize * lineHeightMul;
    const paraGap = Math.max(0, headItem.paragraphGap ?? (chainIds.length > 1 || (headItem.textColumns || 1) > 1 ? 6 : 0));
    const align: SketchTextAlign = headItem.textAlign || 'left';
    const dropLines =
      headItem.dropCapLines && headItem.dropCapLines >= 2
        ? Math.min(4, Math.round(headItem.dropCapLines))
        : 0;

    let storyForTokens = rawStory;
    let pendingDropChar = '';
    if (dropLines >= 2) {
      const match = storyForTokens.match(/^(\s*)([^\s])/);
      if (match) {
        pendingDropChar = uppercase ? match[2].toUpperCase() : match[2];
        storyForTokens = storyForTokens.slice(match[0].length);
      }
    }

    const tokens = tokenizeStory(storyForTokens, uppercase);
    let tokIdx = 0;

    for (let ci = 0; ci < chainIds.length; ci++) {
      const frame = byId.get(chainIds[ci])!;
      const pad = Math.max(0, frame.padding ?? 0);
      const innerX = frame.x + pad;
      const innerY = frame.y + pad;
      const innerW = Math.max(24, frame.width - pad * 2);
      const innerH = Math.max(lineStep * 0.9, frame.height - pad * 2);
      const cols = Math.max(1, Math.min(4, Math.round(frame.textColumns || 1)));
      const gutter = Math.max(0, frame.textColumnGutter ?? 14);
      const colW = Math.max(24, (innerW - gutter * (cols - 1)) / cols);

      const columnRects: WorldRect[] = [];
      for (let c = 0; c < cols; c++) {
        columnRects.push({
          x: innerX + c * (colW + gutter),
          y: innerY,
          width: colW,
          height: innerH,
        });
      }

      const lines: PlacedTextLine[] = [];
      let placedDropCap: PlacedDropCap | undefined;
      let dropCapCut: { x1: number; yBottom: number } | undefined;

      const baselineGrid = findEnclosingArtboardBaseline(items, frame);
      const snapBaselineY = (rawBaseY: number): number => {
        if (!baselineGrid) return rawBaseY;
        const n = Math.ceil((rawBaseY - baselineGrid.originY - 0.01) / baselineGrid.step);
        return baselineGrid.originY + Math.max(1, n) * baselineGrid.step;
      };

      const frameObstacles = obstacles.filter(
        (o) => o.id !== frame.id && o.id !== headItem.id && !chainIds.includes(o.id)
      );

      const spaceW = Math.max(1.5, measurer(' ', fontSize, headItem));

      // Place Drop Cap at top-left of first column of story head
      if (ci === 0 && pendingDropChar && columnRects.length > 0) {
        const dcFontSize = lineStep * (dropLines - 0.14);
        const dcItem = { ...headItem, fontWeight: '700' as const, letterSpacing: 0 };
        const dcCharW = Math.max(dcFontSize * 0.48, measurer(pendingDropChar, dcFontSize, dcItem));
        const col0 = columnRects[0];
        const dcBaseline = snapBaselineY(col0.y + fontSize * 0.85) + (dropLines - 1) * lineStep * 0.96;
        const dcPadRight = Math.max(4, fontSize * 0.42);
        placedDropCap = {
          char: pendingDropChar,
          x: col0.x,
          y: dcBaseline,
          fontSize: dcFontSize,
          boxWidth: dcCharW + dcPadRight,
          boxHeight: dropLines * lineStep,
          color: headItem.dropCapColor || headItem.fillColor || '#0f172a',
        };
        dropCapCut = {
          x1: col0.x + dcCharW + dcPadRight,
          yBottom: col0.y + dropLines * lineStep - lineStep * 0.15,
        };
        pendingDropChar = '';
      }

      const isSingleSimpleFrame =
        chainIds.length === 1 &&
        cols === 1 &&
        !frame.frameBgEnabled &&
        dropLines === 0 &&
        frameObstacles.length === 0;

      for (let colIdx = 0; colIdx < cols && tokIdx < tokens.length; colIdx++) {
        const col = columnRects[colIdx];
        let baseY = snapBaselineY(col.y + fontSize * 0.88);
        const maxBaseY = col.y + col.height + fontSize * 0.16;
        let safetySteps = 0;

        while (tokIdx < tokens.length && baseY <= maxBaseY && safetySteps < 500) {
          safetySteps++;
          const bandTop = baseY - fontSize * 0.82;
          const bandBottom = baseY + fontSize * 0.25;

          // Blank line token
          if (tokens[tokIdx].isBlankLine) {
            tokIdx++;
            baseY = snapBaselineY(baseY + lineStep * 0.72);
            continue;
          }

          // Compute free horizontal spans after Drop Cap & Text-Wrap obstacles!
          let spans: HorizontalSpan[] = [{ x0: col.x, x1: col.x + col.width }];
          if (colIdx === 0 && dropCapCut && bandTop < dropCapCut.yBottom) {
            spans = subtractInterval(spans, col.x - 1, dropCapCut.x1);
          }
          for (const obs of frameObstacles) {
            const cut = computeObstacleHorizontalCut(obs, bandTop, bandBottom);
            if (cut) {
              spans = subtractInterval(spans, cut[0], cut[1]);
            }
          }

          const minUsableW = Math.max(fontSize * 1.8, 20);
          const usableSpans = spans.filter((s) => s.x1 - s.x0 >= minUsableW);
          if (usableSpans.length === 0) {
            baseY = snapBaselineY(baseY + lineStep);
            continue;
          }

          // Pick widest span (or fill spans left-to-right if two substantial spans flank a centered circle!)
          const targetSpans =
            usableSpans.length > 1 && usableSpans.every((s) => s.x1 - s.x0 >= col.width * 0.3)
              ? usableSpans
              : [usableSpans.reduce((best, s) => (s.x1 - s.x0 > best.x1 - best.x0 ? s : best))];

          let hitParagraphEnd = false;
          for (const sp of targetSpans) {
            if (tokIdx >= tokens.length) break;
            if (tokens[tokIdx].isBlankLine) break;
            const slotW = sp.x1 - sp.x0;
            const lineWords: string[] = [];
            let lineW = 0;
            let endedPara = false;

            while (tokIdx < tokens.length) {
              const tk = tokens[tokIdx];
              if (tk.isBlankLine) break;
              const ww = measurer(tk.word, fontSize, headItem);
              const candidateW = lineWords.length === 0 ? ww : lineW + spaceW + ww;

              if (candidateW <= slotW + 0.5) {
                lineWords.push(tk.word);
                lineW = candidateW;
                tokIdx++;
                if (tk.paragraphEnd) {
                  endedPara = true;
                  break;
                }
              } else if (lineWords.length === 0) {
                // Force-fit long single word so we never get stuck in an infinite loop
                if (isSingleSimpleFrame && tk.word.length <= 28) {
                  lineWords.push(tk.word);
                  lineW = ww;
                  tokIdx++;
                  if (tk.paragraphEnd) endedPara = true;
                  break;
                }
                let cutLen = Math.max(1, Math.floor((tk.word.length * slotW) / Math.max(1, ww)));
                while (
                  cutLen > 1 &&
                  measurer(tk.word.slice(0, cutLen), fontSize, headItem) > slotW + 0.5
                ) {
                  cutLen--;
                }
                const headPart = tk.word.slice(0, cutLen);
                const restPart = tk.word.slice(cutLen);
                lineWords.push(headPart);
                lineW = measurer(headPart, fontSize, headItem);
                if (restPart) {
                  tokens[tokIdx] = { ...tk, word: restPart };
                } else {
                  tokIdx++;
                  if (tk.paragraphEnd) endedPara = true;
                }
                break;
              } else {
                break;
              }
            }

            if (lineWords.length > 0) {
              const lineStr = lineWords.join(' ');
              const measuredStrW = measurer(lineStr, fontSize, headItem);
              const gaps = lineWords.length - 1;
              let justifyWordExtra = 0;
              if (align === 'justify' && !endedPara && gaps > 0 && slotW > measuredStrW) {
                // Clamp excessive river stretching cleanly (same polish as Module 1!)
                const rawExtra = (slotW - measuredStrW) / gaps;
                if (rawExtra <= fontSize * 0.95) {
                  justifyWordExtra = rawExtra;
                }
              }
              lines.push({
                text: lineStr,
                x: sp.x0,
                y: baseY,
                slotWidth: slotW,
                textWidth: measuredStrW,
                columnIndex: colIdx,
                align: endedPara && align === 'justify' ? 'left' : align,
                justifyWordExtra,
                isParagraphEnd: endedPara,
              });
            }

            if (endedPara) {
              hitParagraphEnd = true;
              break;
            }
          }

          baseY = snapBaselineY(baseY + lineStep + (hitParagraphEnd ? paraGap : 0));
        }
      }

      const isLastInChain = ci === chainIds.length - 1;
      const remainingWords = isLastInChain
        ? tokens.slice(tokIdx).filter((t) => !t.isBlankLine && t.word.length > 0).length
        : 0;

      result.set(frame.id, {
        itemId: frame.id,
        storyHeadId: headItem.id,
        chainIndex: ci,
        chainLength: chainIds.length,
        columnRects,
        lines,
        dropCap: placedDropCap,
        overflowed: isLastInChain && remainingWords > 0,
        overflowWordCount: remainingWords,
        isLinkedHead: ci === 0 && chainIds.length > 1,
        isLinkedContinuation: ci > 0,
        nextLinkedId: ci < chainIds.length - 1 ? chainIds[ci + 1] : undefined,
        prevLinkedId: ci > 0 ? chainIds[ci - 1] : undefined,
      });
    }
  };

  for (const h of heads) {
    if (!visitedIds.has(h)) processChain(h);
  }
  for (const t of textItems) {
    if (!visitedIds.has(t.id)) processChain(t.id);
  }

  return result;
}

/* ============================================================================
 * 4. Five Magazine, Flyer, Brochure & Poster Starter Artboard Templates
 * ========================================================================== */

export type PublicationStarterId =
  | 'mag-feature-spread'
  | 'event-flyer'
  | 'mag-cover'
  | 'trifold-brochure'
  | 'lookbook-poster';

export interface PublicationStarterSpec {
  id: PublicationStarterId;
  title: string;
  tag: string;
  desc: string;
  presetId: Exclude<SketchPagePresetId, 'custom'>;
  accentColor: string;
}

export const PUBLICATION_STARTER_TEMPLATES: PublicationStarterSpec[] = [
  {
    id: 'mag-feature-spread',
    title: 'Magazine Feature Spread',
    tag: 'A4 Spread · Linked Text · Wrap',
    desc: 'Facing 2-page editorial spread with 3-line drop cap, linked flow across the spine & circular photo wrap.',
    presetId: 'a4-spread',
    accentColor: '#3730a3',
  },
  {
    id: 'event-flyer',
    title: 'Event & Concert Flyer',
    tag: 'A5 · 3mm Bleed · Arch Mask',
    desc: 'Bold modern promo flyer with arch-masked hero frame, schedule columns, price badge & RSVP footer.',
    presetId: 'a5-portrait',
    accentColor: '#c2410c',
  },
  {
    id: 'mag-cover',
    title: 'Magazine Cover',
    tag: 'A4 · Masthead · Coverlines',
    desc: 'Full-bleed editorial front cover with bold masthead, cover photo frame, aligned coverlines & barcode block.',
    presetId: 'a4-portrait',
    accentColor: '#0f766e',
  },
  {
    id: 'trifold-brochure',
    title: 'Tri-Fold Brochure',
    tag: 'A4 L · 3 Panels · Fold Lines',
    desc: 'Three-panel brochure with dashed fold crease guides, circular photo masks & threaded body columns.',
    presetId: 'trifold-a4',
    accentColor: '#4338ca',
  },
  {
    id: 'lookbook-poster',
    title: 'Lookbook / Promo Poster',
    tag: 'A3 · 5mm Bleed · 4×3 Grid',
    desc: 'Large-format modular grid poster with rounded & hexagonal photo masks, drop cap story & CTA banner.',
    presetId: 'a3-poster',
    accentColor: '#9f1239',
  },
];

function baseItem(
  partial: Partial<SketchCanvasItem> & Pick<SketchCanvasItem, 'name' | 'kind' | 'x' | 'y' | 'width' | 'height'>
): SketchCanvasItem {
  return {
    id: crypto.randomUUID(),
    rotation: 0,
    cornerRadius: 0,
    fillEnabled: true,
    fillColor: '#ffffff',
    fillOpacity: 1,
    strokeEnabled: false,
    strokeColor: '#cbd5e1',
    strokeWidth: 1,
    dashStyle: 'solid',
    shadowEnabled: false,
    shadowBlur: 0,
    shadowOffsetY: 0,
    shadowColor: 'rgba(0,0,0,0)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    ...partial,
  };
}

export function instantiatePublicationStarter(
  templateId: PublicationStarterId,
  origin: { x: number; y: number }
): { items: SketchCanvasItem[]; title: string; accentColor: string } {
  const ox = Math.round(origin.x);
  const oy = Math.round(origin.y);

  if (templateId === 'mag-feature-spread') {
    const ab = createPrintArtboardItem('a4-spread', { x: ox, y: oy }, 'Magazine Spread — pp. 14–15');
    ab.fillColor = '#faf8f4';
    const leftStoryId = crypto.randomUUID();
    const rightStoryId = crypto.randomUUID();
    const sampleArticle = [
      'Architecture shapes how quietly a city breathes after dusk. Across Copenhagen, Kyoto, and Zurich, a new generation of neighborhood studios is replacing glass monoliths with cross-laminated timber, acoustic lime plaster, and daylight courtyards built for four seasons of public life.',
      'Rather than treating sustainability as a compliance checklist bolted onto finished drawings, these teams start every commission by walking the street with residents, measuring prevailing winds, and salvaging brick and steel within a fifty-kilometer radius.',
      'Inside the renovated tram depot on the harborfront, long reading tables sit beneath north-facing sawtooth skylights. Sound drops gently from forty-eight to thirty-one decibels thanks to exposed beech rafters woven with recycled wool baffles.',
      'Critics once warned that calm, tactile materials would struggle under dense civic foot traffic. Five winters later, the oiled oak thresholds have earned a warm patina while cutting annual heating demand by sixty-two percent compared with neighboring towers.',
      'Down the east wing, a public print workshop pairs Risograph presses with an open seed archive. Morning commuters stop for espresso beside structural engineers sketching truss details directly on butcher paper—proof that good civic rooms invite overlap rather than separation.',
      'When asked what guides the studio next, lead partner Astrid Lindholm points toward the courtyard maples: "Build rooms humble enough to outlive their first program. In fifty years the furniture will vanish, yet the proportion of window to shadow will still welcome whoever opens the door."',
    ].join('\n');

    const items: SketchCanvasItem[] = [
      ab,
      // Top running folios
      baseItem({
        name: 'Left Folio',
        kind: 'text',
        x: ox + 42,
        y: oy + 20,
        width: 260,
        height: 18,
        fillColor: '#64748b',
        textContent: '14   ·   ATELIER QUARTERLY   ·   ISSUE 28',
        fontSize: 8.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        letterSpacing: 1.1,
      }),
      baseItem({
        name: 'Right Folio',
        kind: 'text',
        x: ox + 888,
        y: oy + 20,
        width: 260,
        height: 18,
        fillColor: '#64748b',
        textContent: 'FEATURE · LIVING TIMBER CITIES   ·   15',
        fontSize: 8.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        textAlign: 'right',
        letterSpacing: 1.1,
      }),
      // Hairline folio rules
      baseItem({
        name: 'Left Top Rule',
        kind: 'rect',
        x: ox + 42,
        y: oy + 36,
        width: 511,
        height: 1.2,
        fillColor: '#1e293b',
      }),
      baseItem({
        name: 'Right Top Rule',
        kind: 'rect',
        x: ox + 637,
        y: oy + 36,
        width: 511,
        height: 1.2,
        fillColor: '#1e293b',
      }),
      // Left full-width Hero Photo Frame (bleeds cleanly on top/left if desired; styled arch-top inside margin)
      baseItem({
        name: 'Hero Photo Frame (Replace Photo)',
        kind: 'image',
        x: ox + 42,
        y: oy + 52,
        width: 511,
        height: 360,
        fillColor: '#e2e8f0',
        strokeEnabled: true,
        strokeColor: '#cbd5e1',
        strokeWidth: 1,
        cornerRadius: 6,
        imageMaskShape: 'rounded',
        imageFit: 'cover',
        imagePlaceholderLabel: 'HERO FEATURE PHOTO · Click "Replace Photo" in Inspector',
      }),
      // Category pill tag
      baseItem({
        name: 'Kicker Pill',
        kind: 'rect',
        x: ox + 42,
        y: oy + 432,
        width: 112,
        height: 20,
        cornerRadius: 3,
        fillColor: '#3730a3',
      }),
      baseItem({
        name: 'Kicker Text',
        kind: 'text',
        x: ox + 50,
        y: oy + 437,
        width: 96,
        height: 14,
        fillColor: '#ffffff',
        textContent: 'URBAN DESIGN',
        fontSize: 8,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        letterSpacing: 1.2,
      }),
      // Large Serif Display Headline
      baseItem({
        name: 'Feature Headline',
        kind: 'text',
        x: ox + 42,
        y: oy + 462,
        width: 511,
        height: 108,
        fillColor: '#0f172a',
        textContent: 'Quiet Timber & Daylight:\nThe New Civic Room',
        fontSize: 38,
        fontFamily: 'Georgia, serif',
        fontWeight: '700',
        lineHeight: 1.12,
      }),
      // Standfirst / Deck + Byline
      baseItem({
        name: 'Standfirst & Byline',
        kind: 'text',
        x: ox + 42,
        y: oy + 566,
        width: 511,
        height: 46,
        fillColor: '#475569',
        textContent:
          'How adaptive neighborhood studios are trading glass towers for acoustic wood, salvaged brick, and courtyards designed to age gracefully.  —  WORDS BY CLARA VOGEL',
        fontSize: 10.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '400',
        lineHeight: 1.42,
      }),
      // Accent divider
      baseItem({
        name: 'Lead Divider',
        kind: 'rect',
        x: ox + 42,
        y: oy + 616,
        width: 72,
        height: 3,
        fillColor: '#c2410c',
      }),
      // LINKED STORY HEAD (Left page, 2 cols, 3-line Drop Cap!)
      baseItem({
        id: leftStoryId,
        name: 'Story Frame 1 (Lead · Linked →)',
        kind: 'text',
        x: ox + 42,
        y: oy + 634,
        width: 511,
        height: 162,
        fillColor: '#1e293b',
        textContent: sampleArticle,
        fontSize: 10.2,
        fontFamily: 'Georgia, serif',
        fontWeight: '400',
        textAlign: 'justify',
        lineHeight: 1.38,
        textColumns: 2,
        textColumnGutter: 18,
        paragraphGap: 7,
        dropCapLines: 3,
        dropCapColor: '#3730a3',
        nextLinkedTextId: rightStoryId,
      }),
      // LINKED STORY CONTINUATION (Right page, 2 wide columns wrapping around circle photo!)
      baseItem({
        id: rightStoryId,
        name: 'Story Frame 2 (Continuation)',
        kind: 'text',
        x: ox + 637,
        y: oy + 58,
        width: 511,
        height: 550,
        fillColor: '#1e293b',
        textContent: '',
        fontSize: 10.2,
        fontFamily: 'Georgia, serif',
        fontWeight: '400',
        textAlign: 'justify',
        lineHeight: 1.38,
        textColumns: 2,
        textColumnGutter: 22,
        paragraphGap: 7,
      }),
      // Circular Inset Photo WITH LIVE TEXT WRAP enabled!
      baseItem({
        name: 'Circular Inset (Text Wrap ON)',
        kind: 'image',
        x: ox + 798,
        y: oy + 148,
        width: 190,
        height: 190,
        fillColor: '#dbeafe',
        strokeEnabled: true,
        strokeColor: '#3730a3',
        strokeWidth: 2,
        imageMaskShape: 'circle',
        imageFit: 'cover',
        imagePlaceholderLabel: 'DETAIL PHOTO · Circle Mask',
        textWrapEnabled: true,
        textWrapPadding: 14,
      }),
      // Pull-Quote Card WITH TEXT WRAP ON!
      baseItem({
        name: 'Editorial Pull-Quote',
        kind: 'text',
        x: ox + 637,
        y: oy + 634,
        width: 318,
        height: 158,
        fillColor: '#1e1b4b',
        frameBgEnabled: true,
        frameBgColor: '#eef2ff',
        strokeEnabled: true,
        strokeColor: '#c7d2fe',
        strokeWidth: 1,
        cornerRadius: 6,
        padding: 18,
        textContent:
          '“Build rooms humble enough to outlive their first program—the proportion of window to shadow endures.”\n— Astrid Lindholm, Copenhagen',
        fontSize: 15.5,
        fontFamily: 'Georgia, serif',
        fontStyle: 'italic',
        fontWeight: '600',
        lineHeight: 1.38,
        textWrapEnabled: true,
        textWrapPadding: 12,
      }),
      // Arch Detail Frame bottom-right
      baseItem({
        name: 'Arch Courtyard Frame',
        kind: 'image',
        x: ox + 976,
        y: oy + 616,
        width: 172,
        height: 176,
        fillColor: '#ffedd5',
        strokeEnabled: true,
        strokeColor: '#fdba74',
        strokeWidth: 1,
        imageMaskShape: 'arch',
        imageFit: 'cover',
        imagePlaceholderLabel: 'ARCH PHOTO',
      }),
    ];
    return { items, title: 'Magazine Feature Spread', accentColor: '#3730a3' };
  }

  if (templateId === 'event-flyer') {
    const ab = createPrintArtboardItem('a5-portrait', { x: ox, y: oy }, 'Event Flyer — A5 (3mm Bleed)');
    ab.fillColor = '#fdf6ec';
    const bPt = Math.ceil(mmToPt(3));
    const items: SketchCanvasItem[] = [
      ab,
      // Full-bleed top band
      baseItem({
        name: 'Top Bleed Banner',
        kind: 'rect',
        x: ox - bPt,
        y: oy - bPt,
        width: ab.width + bPt * 2,
        height: 70 + bPt,
        fillColor: '#1c1917',
      }),
      baseItem({
        name: 'Series Kicker',
        kind: 'text',
        x: ox + 26,
        y: oy + 20,
        width: 368,
        height: 28,
        fillColor: '#fed7aa',
        textContent: 'AUTUMN SOUND SERIES   ·   OPEN AIR EDITION',
        fontSize: 9.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        textAlign: 'center',
        letterSpacing: 1.8,
      }),
      // Arch-masked hero photo
      baseItem({
        name: 'Hero Arch Photo (Replace)',
        kind: 'image',
        x: ox + 82,
        y: oy + 88,
        width: 256,
        height: 204,
        fillColor: '#ffedd5',
        strokeEnabled: true,
        strokeColor: '#c2410c',
        strokeWidth: 2,
        imageMaskShape: 'arch',
        imageFit: 'cover',
        imagePlaceholderLabel: 'EVENT PHOTO · Arch Mask',
      }),
      // Price Badge Circle
      baseItem({
        name: 'Entry Badge',
        kind: 'ellipse',
        x: ox + 306,
        y: oy + 86,
        width: 78,
        height: 78,
        fillColor: '#c2410c',
      }),
      baseItem({
        name: 'Entry Badge Text',
        kind: 'text',
        x: ox + 312,
        y: oy + 109,
        width: 66,
        height: 36,
        fillColor: '#ffffff',
        textContent: 'FREE\nRSVP',
        fontSize: 13,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        textAlign: 'center',
        lineHeight: 1.15,
      }),
      // Display Headline
      baseItem({
        name: 'Event Title',
        kind: 'text',
        x: ox + 26,
        y: oy + 308,
        width: 368,
        height: 82,
        fillColor: '#1c1917',
        textContent: 'SOLSTICE JAZZ\n& VINYL NIGHT',
        fontSize: 34,
        fontFamily: 'Georgia, serif',
        fontWeight: '700',
        textAlign: 'center',
        lineHeight: 1.08,
      }),
      // Horizontal rule
      baseItem({
        name: 'Mid Rule',
        kind: 'rect',
        x: ox + 26,
        y: oy + 398,
        width: 368,
        height: 2,
        fillColor: '#c2410c',
      }),
      // 2-Column Schedule & Lineup (balanced across both columns)
      baseItem({
        name: 'Schedule (2 Columns)',
        kind: 'text',
        x: ox + 26,
        y: oy + 418,
        width: 368,
        height: 76,
        fillColor: '#292524',
        textContent:
          '18:30  Doors & Indie Vinyl Market\n19:15  Nora K. Acoustic Quartet\n20:30  Brass & Tape Ensemble\n21:45  Late Courtyard Jam Session\nLocal botanical drinks, artisan flatbreads, and screen-printed posters all evening.',
        fontSize: 9.8,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '600',
        lineHeight: 1.5,
        textColumns: 2,
        textColumnGutter: 18,
      }),
      // Full-bleed bottom footer strip
      baseItem({
        name: 'Venue Footer Strip',
        kind: 'rect',
        x: ox - bPt,
        y: oy + 522,
        width: ab.width + bPt * 2,
        height: 73 + bPt,
        fillColor: '#c2410c',
      }),
      baseItem({
        name: 'Date & Venue Details',
        kind: 'text',
        x: ox + 26,
        y: oy + 539,
        width: 368,
        height: 40,
        fillColor: '#ffffff',
        textContent: 'SATURDAY, OCTOBER 24  ·  BOTANICAL PAVILION\n214 Harbor Way  ·  rsvp.solsticenight.local',
        fontSize: 10,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        textAlign: 'center',
        lineHeight: 1.5,
        letterSpacing: 0.6,
      }),
    ];
    return { items, title: 'Event & Concert Flyer (A5)', accentColor: '#c2410c' };
  }

  if (templateId === 'mag-cover') {
    const ab = createPrintArtboardItem('a4-portrait', { x: ox, y: oy }, 'Magazine Cover — A4');
    ab.fillColor = '#134e4a';
    const bPt = Math.ceil(mmToPt(3));
    const items: SketchCanvasItem[] = [
      ab,
      // Full-bleed cover photo frame
      baseItem({
        name: 'Cover Photo (Full Bleed)',
        kind: 'image',
        x: ox - bPt,
        y: oy - bPt,
        width: ab.width + bPt * 2,
        height: ab.height + bPt * 2,
        fillColor: '#115e59',
        imageMaskShape: 'rect',
        imageFit: 'cover',
        imagePlaceholderLabel: 'FULL-BLEED COVER PHOTO · A4 + 3mm Bleed',
      }),
      // Subtle top contrast band (flat pastel dark, zero gradients)
      baseItem({
        name: 'Masthead Band',
        kind: 'rect',
        x: ox - bPt,
        y: oy - bPt,
        width: ab.width + bPt * 2,
        height: 185 + bPt,
        fillColor: '#042f2e',
        fillOpacity: 0.88,
      }),
      baseItem({
        name: 'Issue Metadata',
        kind: 'text',
        x: ox + 40,
        y: oy + 24,
        width: 515,
        height: 18,
        fillColor: '#99f6e4',
        textContent: 'ISSUE 42   ·   AUTUMN / WINTER   ·   SCIENCE, CRAFT & DESIGN',
        fontSize: 9.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        textAlign: 'center',
        letterSpacing: 2.2,
      }),
      baseItem({
        name: 'Masthead Title',
        kind: 'text',
        x: ox + 36,
        y: oy + 46,
        width: 523,
        height: 122,
        fillColor: '#f0fdfa',
        textContent: 'MERIDIAN',
        fontSize: 94,
        fontFamily: 'Georgia, serif',
        fontWeight: '700',
        textAlign: 'center',
        letterSpacing: 4,
      }),
      // Left coverline card
      baseItem({
        name: 'Left Coverlines',
        kind: 'text',
        x: ox + 40,
        y: oy + 498,
        width: 240,
        height: 210,
        fillColor: '#f0fdfa',
        frameBgEnabled: true,
        frameBgColor: '#042f2e',
        padding: 16,
        cornerRadius: 4,
        textContent:
          'SPECIAL REPORT\nTHE LAST GLACIER OBSERVATORIES\n\nInside the high-altitude stations mapping forty years of alpine ice.\n\nPLUS: 12 Analog Field Instruments Still Built to Last',
        fontSize: 11.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        lineHeight: 1.38,
      }),
      // Right circular callout seal
      baseItem({
        name: 'Issue Seal',
        kind: 'ellipse',
        x: ox + 432,
        y: oy + 230,
        width: 120,
        height: 120,
        fillColor: '#f59e0b',
      }),
      baseItem({
        name: 'Issue Seal Text',
        kind: 'text',
        x: ox + 444,
        y: oy + 266,
        width: 96,
        height: 54,
        fillColor: '#1c1917',
        textContent: '164\nPAGES\nPRINT ED.',
        fontSize: 12.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        textAlign: 'center',
        lineHeight: 1.18,
      }),
      // Bottom feature headline bar
      baseItem({
        name: 'Bottom Cover Bar',
        kind: 'rect',
        x: ox + 40,
        y: oy + 734,
        width: 392,
        height: 64,
        cornerRadius: 4,
        fillColor: '#f0fdfa',
      }),
      baseItem({
        name: 'Main Feature Coverline',
        kind: 'text',
        x: ox + 56,
        y: oy + 748,
        width: 360,
        height: 40,
        fillColor: '#042f2e',
        textContent: 'PAPER, INK & PERMANENCE\nWhy independent print studios are thriving offline',
        fontSize: 13.5,
        fontFamily: 'Georgia, serif',
        fontWeight: '700',
        lineHeight: 1.3,
      }),
      // Barcode placeholder box
      baseItem({
        name: 'ISBN / Barcode Box',
        kind: 'rect',
        x: ox + 454,
        y: oy + 734,
        width: 101,
        height: 64,
        fillColor: '#ffffff',
        strokeEnabled: true,
        strokeColor: '#0f172a',
        strokeWidth: 1,
      }),
      baseItem({
        name: 'Barcode Caption',
        kind: 'text',
        x: ox + 462,
        y: oy + 756,
        width: 85,
        height: 28,
        fillColor: '#0f172a',
        textContent: '|||| || ||| |||\nISSN 2049-88',
        fontSize: 9.5,
        fontFamily: 'Consolas, monospace',
        fontWeight: '700',
        textAlign: 'center',
      }),
    ];
    return { items, title: 'Magazine Cover (A4)', accentColor: '#0f766e' };
  }

  if (templateId === 'trifold-brochure') {
    const ab = createPrintArtboardItem(
      'trifold-a4',
      { x: ox, y: oy },
      'Tri-Fold Brochure — A4 Landscape (3 Panels)'
    );
    ab.fillColor = '#ffffff';
    const p1Id = crypto.randomUUID();
    const p2Id = crypto.randomUUID();
    const pw = ab.width / 3; // ~280.6 pt
    const bPt = Math.ceil(mmToPt(3));
    const brochureText = [
      'Every piece begins with responsibly harvested European ash and natural linseed finishes mixed in small batches at our workshop.',
      'Modular joinery allows each shelf and desk to expand, relocate, or repair with a single hex key—eliminating landfill waste across decades of daily studio work.',
      'Standard shipments leave flat-packed in recycled honeycomb board within ten business days. Custom widths and acoustic felt dividers are milled to order without tooling surcharges.',
      'Book a complimentary fifteen-minute layout review with our craftspeople to bring calm ergonomics into your workspace, library, or architectural studio.',
    ].join('\n');

    const items: SketchCanvasItem[] = [
      ab,
      // Panel 1 accent tint (left panel)
      baseItem({
        name: 'Panel 1 Soft Strip',
        kind: 'rect',
        x: ox - bPt,
        y: oy - bPt,
        width: pw + bPt,
        height: 120 + bPt,
        fillColor: '#eef2ff',
      }),
      baseItem({
        name: 'Panel 1 Heading',
        kind: 'text',
        x: ox + 24,
        y: oy + 36,
        width: pw - 48,
        height: 62,
        fillColor: '#312e81',
        textContent: 'OUR CRAFT\n& MATERIALS',
        fontSize: 22,
        fontFamily: 'Georgia, serif',
        fontWeight: '700',
        lineHeight: 1.15,
      }),
      baseItem({
        id: p1Id,
        name: 'Brochure Story — Panel 1 (Linked →)',
        kind: 'text',
        x: ox + 24,
        y: oy + 148,
        width: pw - 48,
        height: 220,
        fillColor: '#1e293b',
        textContent: brochureText,
        fontSize: 10.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '400',
        lineHeight: 1.48,
        paragraphGap: 8,
        dropCapLines: 2,
        dropCapColor: '#4338ca',
        nextLinkedTextId: p2Id,
      }),
      baseItem({
        name: 'Panel 1 Rounded Photo',
        kind: 'image',
        x: ox + 24,
        y: oy + 392,
        width: pw - 48,
        height: 170,
        fillColor: '#e0e7ff',
        strokeEnabled: true,
        strokeColor: '#c7d2fe',
        cornerRadius: 12,
        imageMaskShape: 'rounded',
        imageFit: 'cover',
        imagePlaceholderLabel: 'WORKSHOP PHOTO',
      }),
      // Panel 2 (center panel)
      baseItem({
        name: 'Panel 2 Circle Photo',
        kind: 'image',
        x: ox + pw + 56,
        y: oy + 42,
        width: 168,
        height: 168,
        fillColor: '#dbeafe',
        strokeEnabled: true,
        strokeColor: '#4338ca',
        strokeWidth: 2,
        imageMaskShape: 'circle',
        imageFit: 'cover',
        imagePlaceholderLabel: 'JOINERY DETAIL',
      }),
      baseItem({
        id: p2Id,
        name: 'Brochure Story — Panel 2 (Continuation)',
        kind: 'text',
        x: ox + pw + 24,
        y: oy + 236,
        width: pw - 48,
        height: 230,
        fillColor: '#1e293b',
        textContent: '',
        fontSize: 10.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '400',
        lineHeight: 1.48,
        paragraphGap: 8,
      }),
      baseItem({
        name: 'Panel 2 Stat Box',
        kind: 'text',
        x: ox + pw + 24,
        y: oy + 486,
        width: pw - 48,
        height: 76,
        fillColor: '#312e81',
        frameBgEnabled: true,
        frameBgColor: '#eef2ff',
        cornerRadius: 8,
        padding: 14,
        textContent: '10-YEAR WARRANTY\nFSC Solid Ash  ·  Zero VOC Oil\n100% Repairable Joinery',
        fontSize: 9.8,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        textAlign: 'center',
        lineHeight: 1.45,
      }),
      // Panel 3 (right cover panel)
      baseItem({
        name: 'Front Cover Background',
        kind: 'rect',
        x: ox + pw * 2,
        y: oy - bPt,
        width: pw + bPt,
        height: ab.height + bPt * 2,
        fillColor: '#312e81',
      }),
      baseItem({
        name: 'Cover Kicker',
        kind: 'text',
        x: ox + pw * 2 + 24,
        y: oy + 44,
        width: pw - 48,
        height: 18,
        fillColor: '#c7d2fe',
        textContent: 'NORDIC STUDIO FURNITURE · 2026',
        fontSize: 8.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
        letterSpacing: 1.4,
      }),
      baseItem({
        name: 'Cover Headline',
        kind: 'text',
        x: ox + pw * 2 + 24,
        y: oy + 78,
        width: pw - 48,
        height: 112,
        fillColor: '#ffffff',
        textContent: 'Calm Spaces\nBuilt to Last',
        fontSize: 31,
        fontFamily: 'Georgia, serif',
        fontWeight: '700',
        lineHeight: 1.15,
      }),
      baseItem({
        name: 'Cover Arch Image',
        kind: 'image',
        x: ox + pw * 2 + 28,
        y: oy + 206,
        width: pw - 56,
        height: 256,
        fillColor: '#4338ca',
        strokeEnabled: true,
        strokeColor: '#a5b4fc',
        strokeWidth: 1.5,
        imageMaskShape: 'arch',
        imageFit: 'cover',
        imagePlaceholderLabel: 'COVER HERO PHOTO',
      }),
      baseItem({
        name: 'Cover Contact Line',
        kind: 'text',
        x: ox + pw * 2 + 24,
        y: oy + 506,
        width: pw - 48,
        height: 52,
        fillColor: '#e0e7ff',
        textContent: 'hello@atelierwood.local\n+45 31 00 42 18  ·  Showroom Dock 4',
        fontSize: 9.5,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '600',
        textAlign: 'center',
        lineHeight: 1.55,
      }),
    ];
    return { items, title: 'Tri-Fold Brochure (A4)', accentColor: '#4338ca' };
  }

  // 'lookbook-poster' (A3 Portrait · 842 x 1191 pt · 5mm bleed · 4x3 modular grid)
  const ab = createPrintArtboardItem('a3-poster', { x: ox, y: oy }, 'Lookbook Poster — A3 (5mm Bleed)');
  ab.fillColor = '#fffbeb';
  const bPt = Math.ceil(mmToPt(5));
  const items: SketchCanvasItem[] = [
    ab,
    baseItem({
      name: 'Poster Header Strip',
      kind: 'rect',
      x: ox - bPt,
      y: oy - bPt,
      width: ab.width + bPt * 2,
      height: 168 + bPt,
      fillColor: '#881337',
    }),
    baseItem({
      name: 'Collection Eyebrow',
      kind: 'text',
      x: ox + 48,
      y: oy + 36,
      width: 746,
      height: 22,
      fillColor: '#fecdd3',
      textContent: 'CAPSULE EDITION NO. 09   ·   CERAMICS, LINEN & PRINT',
      fontSize: 12,
      fontFamily: 'Inter, sans-serif',
      fontWeight: '700',
      letterSpacing: 2.2,
    }),
    baseItem({
      name: 'Poster Masthead',
      kind: 'text',
      x: ox + 48,
      y: oy + 66,
      width: 746,
      height: 80,
      fillColor: '#fff1f2',
      textContent: 'TERRA & FORM LOOKBOOK',
      fontSize: 50,
      fontFamily: 'Georgia, serif',
      fontWeight: '700',
      letterSpacing: 1.2,
    }),
    baseItem({
      name: 'Main Product Photo (Rounded)',
      kind: 'image',
      x: ox + 48,
      y: oy + 206,
      width: 486,
      height: 520,
      fillColor: '#fde68a',
      strokeEnabled: true,
      strokeColor: '#d97706',
      strokeWidth: 1.5,
      cornerRadius: 16,
      imageMaskShape: 'rounded',
      imageFit: 'cover',
      imagePlaceholderLabel: 'PRIMARY LOOKBOOK PHOTO · A3',
    }),
    baseItem({
      name: 'Hexagon Swatch 1',
      kind: 'image',
      x: ox + 566,
      y: oy + 206,
      width: 228,
      height: 244,
      fillColor: '#ffe4e6',
      strokeEnabled: true,
      strokeColor: '#be123c',
      strokeWidth: 1.5,
      imageMaskShape: 'hexagon',
      imageFit: 'cover',
      imagePlaceholderLabel: 'GLAZE DETAIL · Hex Mask',
    }),
    baseItem({
      name: 'Diamond Swatch 2',
      kind: 'image',
      x: ox + 566,
      y: oy + 478,
      width: 228,
      height: 244,
      fillColor: '#fed7aa',
      strokeEnabled: true,
      strokeColor: '#c2410c',
      strokeWidth: 1.5,
      imageMaskShape: 'diamond',
      imageFit: 'cover',
      imagePlaceholderLabel: 'TEXTILE DETAIL · Diamond',
    }),
    baseItem({
      name: 'Collection Editorial Notes',
      kind: 'text',
      x: ox + 48,
      y: oy + 762,
      width: 746,
      height: 228,
      fillColor: '#1f2937',
      textContent:
        'Hand-thrown stoneware vessels meet heavyweight unbleached flax woven on vintage shuttle looms. Each piece carries the subtle fingerprint of iron-rich river clay and wood-ash reduction firing at 1,280 degrees.\nAvailable strictly in numbered studio runs of fifty. Export directly to CMYK FOGRA39 with 5 mm bleed and vector crop marks straight from pullMyDesk for mass offset poster printing.',
      fontSize: 15,
      fontFamily: 'Georgia, serif',
      fontWeight: '400',
      textAlign: 'justify',
      lineHeight: 1.48,
      textColumns: 2,
      textColumnGutter: 30,
      paragraphGap: 10,
      dropCapLines: 3,
      dropCapColor: '#881337',
    }),
    baseItem({
      name: 'CTA Footer Strip',
      kind: 'rect',
      x: ox + 48,
      y: oy + 1030,
      width: 746,
      height: 102,
      cornerRadius: 10,
      fillColor: '#1c1917',
    }),
    baseItem({
      name: 'CTA Text',
      kind: 'text',
      x: ox + 78,
      y: oy + 1058,
      width: 686,
      height: 52,
      fillColor: '#fef3c7',
      textContent: 'GALLERY EXHIBITION  ·  NOV 12 – DEC 20  ·  DAILY 10:00–19:00\nStudio Hall B, 88 Foundry Street  ·  catalogue@terraform.local',
      fontSize: 14,
      fontFamily: 'Inter, sans-serif',
      fontWeight: '700',
      textAlign: 'center',
      lineHeight: 1.55,
      letterSpacing: 0.8,
    }),
  ];
  return { items, title: 'Lookbook Poster (A3)', accentColor: '#9f1239' };
}

/* ============================================================================
 * 5. True Vector PDF Export Engine + Custom DPI & Bleed Boxes (pdf-lib)
 * ========================================================================== */

export interface SketchVectorPdfExportOptions {
  mode: 'artboards-pages' | 'single-poster';
  dpi?: number; // 72..600 (default 300)
  includeBleed?: boolean; // expand artboard page to include artboardGuides.bleedMm + set /TrimBox & /BleedBox
  vaultFonts?: VaultFontEntry[];
  customFontBytesResolver?: (fontId: string) => Promise<Uint8Array | null>;
}

export interface SketchPdfExportResult {
  bytes: Uint8Array;
  pageCount: number;
  vectorTextBlocks: number;
  vectorShapes: number;
  embeddedImages: number;
  usedUnicodeFonts: boolean;
  hasBleedBoxes: boolean;
  dpi: number;
}

function parseHexToRgb(hex: string | undefined, fallback: [number, number, number] = [0, 0, 0]) {
  if (!hex) return rgb(fallback[0], fallback[1], fallback[2]);
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return rgb(r, g, b);
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return rgb(r, g, b);
  }
  return rgb(fallback[0], fallback[1], fallback[2]);
}

function blendHexMidpoint(a: string, b: string): string {
  const toTriplet = (h: string): [number, number, number] => {
    const c = h.replace('#', '');
    if (c.length === 6) {
      return [
        parseInt(c.slice(0, 2), 16) || 0,
        parseInt(c.slice(2, 4), 16) || 0,
        parseInt(c.slice(4, 6), 16) || 0,
      ];
    }
    return [99, 102, 241];
  };
  const [r1, g1, b1] = toTriplet(a);
  const [r2, g2, b2] = toTriplet(b);
  const toH = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${toH((r1 + r2) / 2)}${toH((g1 + g2) / 2)}${toH((b1 + b2) / 2)}`;
}

/** Builds PDF vector path operators in PDF coordinates (origin bottom-left, Y upward). */
function buildPdfRoundedRectOps(
  x: number,
  yBottom: number,
  w: number,
  h: number,
  rRaw: number
): PDFOperator[] {
  const r = Math.max(0, Math.min(rRaw, w / 2, h / 2));
  if (r <= 0.2) {
    return [
      moveTo(x, yBottom),
      lineTo(x + w, yBottom),
      lineTo(x + w, yBottom + h),
      lineTo(x, yBottom + h),
      closePath(),
    ];
  }
  const k = r * 0.5522847498;
  return [
    moveTo(x + r, yBottom),
    lineTo(x + w - r, yBottom),
    appendBezierCurve(x + w - r + k, yBottom, x + w, yBottom + r - k, x + w, yBottom + r),
    lineTo(x + w, yBottom + h - r),
    appendBezierCurve(x + w, yBottom + h - r + k, x + w - r + k, yBottom + h, x + w - r, yBottom + h),
    lineTo(x + r, yBottom + h),
    appendBezierCurve(x + r - k, yBottom + h, x, yBottom + h - r + k, x, yBottom + h - r),
    lineTo(x, yBottom + r),
    appendBezierCurve(x, yBottom + r - k, x + r - k, yBottom, x + r, yBottom),
    closePath(),
  ];
}

function buildPdfEllipseOps(cx: number, cy: number, rx: number, ry: number): PDFOperator[] {
  const kx = rx * 0.5522847498;
  const ky = ry * 0.5522847498;
  return [
    moveTo(cx + rx, cy),
    appendBezierCurve(cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry),
    appendBezierCurve(cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy),
    appendBezierCurve(cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry),
    appendBezierCurve(cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy),
    closePath(),
  ];
}

function buildPdfMaskPathOps(
  x: number,
  yBottom: number,
  w: number,
  h: number,
  shape: SketchImageMaskShape = 'rect',
  cornerRadius = 0
): PDFOperator[] {
  if (shape === 'circle') {
    const r = Math.min(w, h) / 2;
    return buildPdfEllipseOps(x + w / 2, yBottom + h / 2, r, r);
  }
  if (shape === 'ellipse') {
    return buildPdfEllipseOps(x + w / 2, yBottom + h / 2, w / 2, h / 2);
  }
  if (shape === 'arch') {
    const rx = w / 2;
    const ry = Math.min(h * 0.55, w / 2);
    const kx = rx * 0.5522847498;
    const ky = ry * 0.5522847498;
    const topY = yBottom + h;
    const springY = topY - ry;
    const cx = x + rx;
    return [
      moveTo(x, yBottom),
      lineTo(x + w, yBottom),
      lineTo(x + w, springY),
      appendBezierCurve(x + w, springY + ky, cx + kx, topY, cx, topY),
      appendBezierCurve(cx - kx, topY, x, springY + ky, x, springY),
      closePath(),
    ];
  }
  if (shape === 'hexagon') {
    return [
      moveTo(x + w * 0.5, yBottom + h),
      lineTo(x + w, yBottom + h * 0.75),
      lineTo(x + w, yBottom + h * 0.25),
      lineTo(x + w * 0.5, yBottom),
      lineTo(x, yBottom + h * 0.25),
      lineTo(x, yBottom + h * 0.75),
      closePath(),
    ];
  }
  if (shape === 'diamond') {
    return [
      moveTo(x + w * 0.5, yBottom + h),
      lineTo(x + w, yBottom + h * 0.5),
      lineTo(x + w * 0.5, yBottom),
      lineTo(x, yBottom + h * 0.5),
      closePath(),
    ];
  }
  const r =
    shape === 'rounded'
      ? Math.max(0, cornerRadius > 0 ? cornerRadius : Math.min(w, h) * 0.14)
      : Math.max(0, cornerRadius);
  return buildPdfRoundedRectOps(x, yBottom, w, h, r);
}

function registerExtGStateOpacity(
  doc: PDFDocument,
  page: PDFPage,
  cache: Map<string, PDFName>,
  fillAlpha: number,
  strokeAlpha: number,
  blendMode = 'Normal'
): PDFName {
  const fa = Math.max(0, Math.min(1, Math.round(fillAlpha * 100) / 100));
  const sa = Math.max(0, Math.min(1, Math.round(strokeAlpha * 100) / 100));
  const bm =
    blendMode === 'multiply'
      ? 'Multiply'
      : blendMode === 'screen'
        ? 'Screen'
        : blendMode === 'overlay'
          ? 'Overlay'
          : 'Normal';
  const key = `${fa}_${sa}_${bm}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const gsName = PDFName.of(`GS_pub_${cache.size + 1}`);
  const gsDict = doc.context.obj({
    Type: PDFName.of('ExtGState'),
    ca: fa,
    CA: sa,
    BM: PDFName.of(bm),
  });
  const gsRef = doc.context.register(gsDict);
  page.node.setExtGState(gsName, gsRef);
  cache.set(key, gsName);
  return gsName;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function embedDataUrlImageForPdf(
  doc: PDFDocument,
  dataUrl: string,
  targetWpt: number,
  targetHpt: number,
  dpi: number
): Promise<PDFImage | null> {
  try {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/i);
    if (!match) return null;
    const mime = match[1].toLowerCase();
    const rawBytes = decodeBase64ToBytes(match[2]);

    // In browser, if target DPI is lower than a huge raw image OR format is webp/svg, resample via Canvas!
    const needsBrowserTranscode =
      typeof document !== 'undefined' &&
      (mime.includes('webp') || mime.includes('svg') || mime.includes('gif'));

    if (typeof document !== 'undefined' && (needsBrowserTranscode || dpi < 299)) {
      try {
        const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image decode failed'));
          el.src = dataUrl;
        });
        const maxPxW = Math.max(24, Math.min(4096, Math.round((targetWpt / 72) * dpi * 1.15)));
        const maxPxH = Math.max(24, Math.min(4096, Math.round((targetHpt / 72) * dpi * 1.15)));
        if (needsBrowserTranscode || imgEl.width > maxPxW * 1.1 || imgEl.height > maxPxH * 1.1) {
          const scale = Math.min(1, maxPxW / Math.max(1, imgEl.width), maxPxH / Math.max(1, imgEl.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(imgEl.width * scale));
          c.height = Math.max(1, Math.round(imgEl.height * scale));
          const ctx = c.getContext('2d');
          if (ctx) {
            if (!mime.includes('png')) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, c.width, c.height);
            }
            ctx.drawImage(imgEl, 0, 0, c.width, c.height);
            if (mime.includes('png')) {
              const pngUrl = c.toDataURL('image/png');
              return await doc.embedPng(decodeBase64ToBytes(pngUrl.split(',')[1] || ''));
            }
            const jpgUrl = c.toDataURL('image/jpeg', 0.91);
            return await doc.embedJpg(decodeBase64ToBytes(jpgUrl.split(',')[1] || ''));
          }
        }
      } catch {
        // fall through to direct native bytes embed
      }
    }

    if (mime.includes('png')) return await doc.embedPng(rawBytes);
    if (mime.includes('jpeg') || mime.includes('jpg')) return await doc.embedJpg(rawBytes);
    return null;
  } catch {
    return null;
  }
}

async function resolveGradientRasterImage(
  doc: PDFDocument,
  item: SketchCanvasItem,
  dpi: number
): Promise<PDFImage | null> {
  if (typeof document === 'undefined' || !item.gradient) return null;
  try {
    const pxW = Math.max(16, Math.min(1200, Math.round((item.width / 72) * Math.min(dpi, 180))));
    const pxH = Math.max(16, Math.min(1200, Math.round((item.height / 72) * Math.min(dpi, 180))));
    const c = document.createElement('canvas');
    c.width = pxW;
    c.height = pxH;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    if (item.fillMode === 'radial-gradient') {
      const g = ctx.createRadialGradient(pxW / 2, pxH / 2, 0, pxW / 2, pxH / 2, Math.max(pxW, pxH) * 0.6);
      g.addColorStop(0, item.gradient.startColor);
      g.addColorStop(1, item.gradient.endColor);
      ctx.fillStyle = g;
    } else {
      const rad = ((item.gradient.angleDeg ?? 135) - 90) * (Math.PI / 180);
      const dx = Math.cos(rad) * (pxW / 2);
      const dy = Math.sin(rad) * (pxH / 2);
      const g = ctx.createLinearGradient(pxW / 2 - dx, pxH / 2 - dy, pxW / 2 + dx, pxH / 2 + dy);
      g.addColorStop(0, item.gradient.startColor);
      g.addColorStop(1, item.gradient.endColor);
      ctx.fillStyle = g;
    }
    ctx.fillRect(0, 0, pxW, pxH);
    const pngUrl = c.toDataURL('image/png');
    return await doc.embedPng(decodeBase64ToBytes(pngUrl.split(',')[1] || ''));
  } catch {
    return null;
  }
}

function sanitizeForWinAnsi(font: PDFFont, text: string): string {
  if (canPdfFontEncodeText(font, text)) return text;
  const asciiFallback = text
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/—/g, '--')
    .replace(/–/g, '-')
    .replace(/…/g, '...')
    .replace(/·/g, '|')
    .replace(/•/g, '*')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I');
  let out = '';
  for (const ch of asciiFallback) {
    out += canPdfFontEncodeText(font, ch) ? ch : ' ';
  }
  return out;
}

function computeStarVertices(
  x: number,
  yBottom: number,
  w: number,
  h: number,
  pointsCount = 5
): Array<[number, number]> {
  const cx = x + w / 2;
  const cy = yBottom + h / 2;
  const rxOut = w / 2;
  const ryOut = h / 2;
  const rxIn = rxOut * 0.42;
  const ryIn = ryOut * 0.42;
  const count = Math.max(3, pointsCount);
  const verts: Array<[number, number]> = [];
  for (let i = 0; i < count * 2; i++) {
    const outer = i % 2 === 0;
    const angle = Math.PI / 2 - (i * Math.PI) / count;
    verts.push([cx + Math.cos(angle) * (outer ? rxOut : rxIn), cy + Math.sin(angle) * (outer ? ryOut : ryIn)]);
  }
  return verts;
}

function drawPolygonOps(pts: Array<[number, number]>, close = true): PDFOperator[] {
  if (pts.length === 0) return [];
  const ops: PDFOperator[] = [moveTo(pts[0][0], pts[0][1])];
  for (let i = 1; i < pts.length; i++) ops.push(lineTo(pts[i][0], pts[i][1]));
  if (close) ops.push(closePath());
  return ops;
}

function buildInkRibbonPointsPdf(
  item: SketchCanvasItem,
  toPdfX: (wx: number) => number,
  toPdfY: (wy: number) => number
): { left: Array<[number, number]>; right: Array<[number, number]>; isRibbon: boolean } {
  const samples = item.inkPoints || [];
  const preset = item.brushPreset || 'fineliner';
  if (samples.length < 3 || preset === 'highlighter') {
    return {
      left: samples.map((s) => [toPdfX(s.x), toPdfY(s.y)]),
      right: [],
      isRibbon: false,
    };
  }
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];
  const nibAngle = Math.PI / 5;
  for (let i = 0; i < samples.length; i++) {
    const cur = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy;
    const ny = dx;
    const p = Math.max(0.15, Math.min(1, cur.pressure || 0.5));
    const taper =
      i === 0 || i === samples.length - 1
        ? 0.38
        : i === 1 || i === samples.length - 2
          ? 0.72
          : 1;
    let halfW = (item.strokeWidth / 2) * taper;
    if (preset === 'calligraphy') {
      const nib = 0.28 + 0.72 * Math.abs(Math.sin(Math.atan2(dy, dx) - nibAngle));
      halfW *= nib * (0.55 + 0.9 * p);
    } else if (preset === 'marker') {
      halfW *= 0.6 + 0.85 * p;
    } else {
      halfW *= 0.78 + 0.42 * p;
    }
    halfW = Math.max(0.45, halfW);
    left.push([toPdfX(cur.x + nx * halfW), toPdfY(cur.y + ny * halfW)]);
    right.push([toPdfX(cur.x - nx * halfW), toPdfY(cur.y - ny * halfW)]);
  }
  return { left, right, isRibbon: true };
}

function getWorldItemsBounds(items: SketchCanvasItem[]): WorldRect {
  const vis = items.filter((i) => i.visible);
  if (vis.length === 0) return { x: 0, y: 0, width: 595, height: 842 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const it of vis) {
    if (it.kind === 'arrow' && it.arrowEnd) {
      minX = Math.min(minX, it.x, it.arrowEnd.x2);
      minY = Math.min(minY, it.y, it.arrowEnd.y2);
      maxX = Math.max(maxX, it.x, it.arrowEnd.x2);
      maxY = Math.max(maxY, it.y, it.arrowEnd.y2);
    } else {
      minX = Math.min(minX, it.x);
      minY = Math.min(minY, it.y);
      maxX = Math.max(maxX, it.x + it.width);
      maxY = Math.max(maxY, it.y + it.height);
    }
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(64, maxX - minX),
    height: Math.max(64, maxY - minY),
  };
}

/**
 * Exports a Sketch / Publication Canvas Board into a **TRUE VECTOR PDF**:
 * - Native searchable, selectable Unicode text (supporting linked stories, multi-column frames,
 *   text wrap around circular & rectangular obstacles, drop caps, justification & Font Vault fonts)
 * - Native vector shapes, rounded rectangles, ellipses, stars, cubic Beziers, pressure ink ribbons,
 *   magnetic connector arrows & SVG stencil paths
 * - Cropped & vector-masked embedded images (`rounded`, `circle`, `ellipse`, `arch`, `hexagon`, `diamond`)
 *   respecting target DPI (`72–600 DPI`)
 * - Exact `/MediaBox`, `/CropBox`, `/BleedBox` & `/TrimBox` when `includeBleed` is active!
 */
export async function exportSketchBoardToVectorPdfBytes(
  board: SketchBoardDocument,
  options: SketchVectorPdfExportOptions
): Promise<SketchPdfExportResult> {
  const dpi = Math.max(72, Math.min(600, Math.round(options.dpi ?? 300)));
  const includeBleed = options.includeBleed ?? true;
  const doc = await PDFDocument.create();
  doc.setTitle(board.title || 'pullMyDesk Publication Layout');
  doc.setProducer('pullMyDesk — True Vector Publication Layout Engine');
  doc.setCreator('pullMyDesk');

  let fontkitRegistered = false;
  let usedUnicodeFonts = false;
  const embeddedStdFonts = new Map<string, PDFFont>();
  const embeddedVaultFonts = new Map<string, PDFFont>();
  const embeddedImageCache = new Map<string, PDFImage>();

  const getStandardFont = async (item: SketchCanvasItem, forceBold = false): Promise<PDFFont> => {
    const fam = (item.fontFamily || '').toLowerCase();
    const isBold = forceBold || item.fontWeight === '700' || item.fontWeight === '600';
    const isItalic = item.fontStyle === 'italic';
    let sf = StandardFonts.Helvetica;
    if (fam.includes('mono') || fam.includes('consolas') || fam.includes('courier')) {
      sf =
        isBold && isItalic
          ? StandardFonts.CourierBoldOblique
          : isBold
            ? StandardFonts.CourierBold
            : isItalic
              ? StandardFonts.CourierOblique
              : StandardFonts.Courier;
    } else if (fam.includes('serif') || fam.includes('georgia') || fam.includes('times')) {
      sf =
        isBold && isItalic
          ? StandardFonts.TimesRomanBoldItalic
          : isBold
            ? StandardFonts.TimesRomanBold
            : isItalic
              ? StandardFonts.TimesRomanItalic
              : StandardFonts.TimesRoman;
    } else {
      sf =
        isBold && isItalic
          ? StandardFonts.HelveticaBoldOblique
          : isBold
            ? StandardFonts.HelveticaBold
            : isItalic
              ? StandardFonts.HelveticaOblique
              : StandardFonts.Helvetica;
    }
    const cached = embeddedStdFonts.get(sf);
    if (cached) return cached;
    const f = await doc.embedFont(sf);
    embeddedStdFonts.set(sf, f);
    return f;
  };

  const vaultPool: VaultFontEntry[] =
    options.vaultFonts && options.vaultFonts.length > 0
      ? options.vaultFonts
      : BUILTIN_UNICODE_FONTS;

  const resolveFontBytes = async (fontId: string): Promise<Uint8Array | null> => {
    if (options.customFontBytesResolver) {
      return options.customFontBytesResolver(fontId);
    }
    const resolved = await resolveVaultFontBytesById(fontId, vaultPool);
    return resolved ? resolved.bytes : null;
  };

  const tryEmbedVaultFont = async (fontId: string): Promise<PDFFont | null> => {
    if (embeddedVaultFonts.has(fontId)) return embeddedVaultFonts.get(fontId)!;
    try {
      const bytes = await resolveFontBytes(fontId);
      if (!bytes || bytes.byteLength < 100) return null;
      if (!fontkitRegistered) {
        const fk = await getPdfLibFontkit();
        doc.registerFontkit(fk);
        fontkitRegistered = true;
      }
      const f = await doc.embedFont(bytes, { subset: true });
      embeddedVaultFonts.set(fontId, f);
      usedUnicodeFonts = true;
      return f;
    } catch {
      return null;
    }
  };

  // Pre-resolve best PDFFont per text item (handling custom Font Vault IDs & non-WinAnsi Unicode text!)
  const itemFonts = new Map<string, { font: PDFFont; isVault: boolean; fauxBold: boolean }>();
  for (const it of board.items) {
    if (it.kind !== 'text' && it.kind !== 'excerpt' && it.kind !== 'arrow' && it.kind !== 'image') continue;
    if (it.kind !== 'text') continue;
    const headId = findStoryHeadId(board.items, it.id);
    const head = board.items.find((x) => x.id === headId) || it;
    const sampleTxt = head.textContent || '';
    const wantsBold = head.fontWeight === '700' || head.fontWeight === '600';

    let chosen: PDFFont | null = null;
    let isVault = false;

    if (head.vaultFontId) {
      chosen = await tryEmbedVaultFont(head.vaultFontId);
      if (chosen) isVault = true;
    }
    if (!chosen && hasNonWinAnsiChars(sampleTxt)) {
      const isSerif = (head.fontFamily || '').toLowerCase().includes('serif') ||
        (head.fontFamily || '').toLowerCase().includes('georgia');
      const fallbackId = isSerif ? BUILTIN_NOTO_SERIF_ID : BUILTIN_NOTO_SANS_ID;
      chosen = await tryEmbedVaultFont(fallbackId);
      if (chosen) isVault = true;
    }
    if (!chosen) {
      chosen = await getStandardFont(head);
    }

    const vaultEntry = options.vaultFonts?.find((v) => v.id === head.vaultFontId);
    const alreadyBoldVault = Boolean(vaultEntry && vaultEntry.weightClass >= 600);
    itemFonts.set(it.id, {
      font: chosen,
      isVault,
      fauxBold: isVault && wantsBold && !alreadyBoldVault,
    });
  }

  // Compute exact linked-story text layout using REAL pdfFont.widthOfTextAtSize()!
  const pdfMeasurer: TextWidthMeasurer = (txt, fs, item) => {
    const entry = itemFonts.get(item.id);
    if (!entry) return estimateTextWidth(txt, fs, item);
    const safe = entry.isVault ? txt : sanitizeForWinAnsi(entry.font, txt);
    const tracking = item.letterSpacing || 0;
    try {
      const baseW = entry.font.widthOfTextAtSize(safe, fs);
      return baseW + Math.max(0, safe.length - 1) * tracking;
    } catch {
      return estimateTextWidth(txt, fs, item);
    }
  };

  const storyLayouts = layoutLinkedTextStories(board.items, pdfMeasurer);

  // Determine page slices
  const artboards = board.items
    .filter((i) => i.visible && (i.kind === 'pdf-artboard' || i.kind === 'artboard'))
    .sort((a, b) => (Math.abs(a.y - b.y) > 80 ? a.y - b.y : a.x - b.x));

  interface PageSlice {
    trimBox: WorldRect;
    bleedPt: number;
    bgHex: string;
    hostArtboardId?: string;
  }

  const slices: PageSlice[] = [];
  if (options.mode === 'artboards-pages' && artboards.length > 0) {
    for (const ab of artboards) {
      const bleedPt =
        includeBleed && ab.kind === 'artboard' && ab.artboardGuides?.bleedMm
          ? Math.max(0, mmToPt(ab.artboardGuides.bleedMm))
          : 0;
      slices.push({
        trimBox: { x: ab.x, y: ab.y, width: ab.width, height: ab.height },
        bleedPt,
        bgHex: ab.fillEnabled ? ab.fillColor || '#ffffff' : '#ffffff',
        hostArtboardId: ab.id,
      });
    }
  } else {
    const b = getWorldItemsBounds(board.items);
    const pad = 40;
    const bgHex =
      board.backdrop === 'sketch-dark'
        ? '#18181b'
        : board.backdrop === 'blueprint'
          ? '#0f172a'
          : board.backdrop === 'warm-paper'
            ? '#fdf8f0'
            : board.backdrop === 'eng-grid'
              ? '#f7f9fc'
              : '#f8fafc';
    slices.push({
      trimBox: { x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2 },
      bleedPt: 0,
      bgHex,
    });
  }

  let vectorTextBlocks = 0;
  let vectorShapes = 0;
  let embeddedImages = 0;
  let hasBleedBoxes = false;

  const uiLabelFont = await doc.embedFont(StandardFonts.HelveticaBold);

  for (const slice of slices) {
    const mediaW = slice.trimBox.width + slice.bleedPt * 2;
    const mediaH = slice.trimBox.height + slice.bleedPt * 2;
    const worldLeft = slice.trimBox.x - slice.bleedPt;
    const worldTop = slice.trimBox.y - slice.bleedPt;

    const page = doc.addPage([mediaW, mediaH]);
    page.setMediaBox(0, 0, mediaW, mediaH);
    page.setCropBox(0, 0, mediaW, mediaH);
    page.setBleedBox(0, 0, mediaW, mediaH);
    page.setTrimBox(slice.bleedPt, slice.bleedPt, slice.trimBox.width, slice.trimBox.height);
    if (slice.bleedPt > 0.25) hasBleedBoxes = true;

    const gsCache = new Map<string, PDFName>();

    const toPdfX = (wx: number) => wx - worldLeft;
    const toPdfY = (wy: number) => mediaH - (wy - worldTop);

    // Base page background fills entire bleed area
    page.drawRectangle({
      x: 0,
      y: 0,
      width: mediaW,
      height: mediaH,
      color: parseHexToRgb(slice.bgHex, [1, 1, 1]),
    });

    // Clip all artboard content strictly to page media box
    page.pushOperators(
      pushGraphicsState(),
      moveTo(0, 0),
      lineTo(mediaW, 0),
      lineTo(mediaW, mediaH),
      lineTo(0, mediaH),
      closePath(),
      clip(),
      endPath()
    );

    for (const it of board.items) {
      if (!it.visible) continue;
      // Skip host artboard border (already filled cleanly to bleed edge)
      if (it.id === slice.hostArtboardId && it.kind === 'artboard') continue;
      // Skip completely unrelated non-overlapping artboards on another page slice
      if (options.mode === 'artboards-pages' && slice.hostArtboardId) {
        const ix1 = it.kind === 'arrow' && it.arrowEnd ? Math.min(it.x, it.arrowEnd.x2) : it.x;
        const iy1 = it.kind === 'arrow' && it.arrowEnd ? Math.min(it.y, it.arrowEnd.y2) : it.y;
        const ix2 =
          it.kind === 'arrow' && it.arrowEnd ? Math.max(it.x, it.arrowEnd.x2) : it.x + it.width;
        const iy2 =
          it.kind === 'arrow' && it.arrowEnd ? Math.max(it.y, it.arrowEnd.y2) : it.y + it.height;
        const intersects =
          ix2 >= worldLeft - 4 &&
          ix1 <= worldLeft + mediaW + 4 &&
          iy2 >= worldTop - 4 &&
          iy1 <= worldTop + mediaH + 4;
        if (!intersects) continue;
        if ((it.kind === 'artboard' || it.kind === 'pdf-artboard') && it.id !== slice.hostArtboardId) {
          continue;
        }
      }

      const px = toPdfX(it.x);
      const pyBottom = toPdfY(it.y + it.height);
      const cx = px + it.width / 2;
      const cy = pyBottom + it.height / 2;
      const fillAlpha = Math.max(0, Math.min(1, (it.opacity ?? 1) * (it.fillOpacity ?? 1)));
      const strokeAlpha = Math.max(0, Math.min(1, it.opacity ?? 1));

      const applyOpacityAndRotationStart = () => {
        const ops: PDFOperator[] = [pushGraphicsState()];
        if (fillAlpha < 0.999 || strokeAlpha < 0.999 || (it.blendMode && it.blendMode !== 'normal')) {
          const gs = registerExtGStateOpacity(doc, page, gsCache, fillAlpha, strokeAlpha, it.blendMode);
          ops.push(setGraphicsState(gs));
        }
        if (it.rotation) {
          // SVG rotation is clockwise in Y-down; PDF rotation is counter-clockwise in Y-up -> negate!
          ops.push(translate(cx, cy), rotateDegrees(-it.rotation), translate(-cx, -cy));
        }
        page.pushOperators(...ops);
      };

      const applyDashOps = (dashStyle: string | undefined, sw: number): PDFOperator[] => {
        if (dashStyle === 'dashed') return [setDashPattern([sw * 3.2, sw * 2], 0)];
        if (dashStyle === 'dotted') return [setDashPattern([sw, sw * 2], 0)];
        return [setDashPattern([], 0)];
      };

      const paintClosedShape = async (pathOps: PDFOperator[]) => {
        const hasGradient =
          it.fillEnabled &&
          it.fillMode &&
          it.fillMode !== 'solid' &&
          it.gradient;

        if (hasGradient) {
          const gradImg = await resolveGradientRasterImage(doc, it, dpi);
          if (gradImg) {
            page.pushOperators(pushGraphicsState(), ...pathOps, clip(), endPath());
            page.drawImage(gradImg, { x: px, y: pyBottom, width: it.width, height: it.height });
            page.pushOperators(popGraphicsState());
            if (it.strokeEnabled && it.strokeWidth > 0) {
              page.pushOperators(
                ...pathOps,
                setStrokingColor(parseHexToRgb(it.strokeColor)),
                setLineWidth(it.strokeWidth),
                setLineJoin(LineJoinStyle.Round),
                ...applyDashOps(it.dashStyle, it.strokeWidth),
                stroke()
              );
            }
            vectorShapes++;
            return;
          }
        }

        const effectiveFillHex =
          hasGradient && it.gradient
            ? blendHexMidpoint(it.gradient.startColor, it.gradient.endColor)
            : it.fillColor;

        const doFill = Boolean(it.fillEnabled);
        const doStroke = Boolean(it.strokeEnabled && it.strokeWidth > 0);
        if (!doFill && !doStroke) return;

        const ops: PDFOperator[] = [...pathOps];
        if (doFill) ops.push(setFillingColor(parseHexToRgb(effectiveFillHex, [0.9, 0.9, 0.9])));
        if (doStroke) {
          ops.push(
            setStrokingColor(parseHexToRgb(it.strokeColor)),
            setLineWidth(it.strokeWidth),
            setLineJoin(LineJoinStyle.Round),
            ...applyDashOps(it.dashStyle, it.strokeWidth)
          );
        }
        ops.push(doFill && doStroke ? fillAndStroke() : doFill ? fill() : stroke());
        page.pushOperators(...ops);
        vectorShapes++;
      };

      if (it.kind === 'artboard') {
        applyOpacityAndRotationStart();
        await paintClosedShape(buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, it.cornerRadius || 0));
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'rect') {
        applyOpacityAndRotationStart();
        await paintClosedShape(buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, it.cornerRadius || 0));
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'ellipse') {
        applyOpacityAndRotationStart();
        await paintClosedShape(buildPdfEllipseOps(cx, cy, it.width / 2, it.height / 2));
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'star') {
        applyOpacityAndRotationStart();
        const verts = computeStarVertices(px, pyBottom, it.width, it.height, it.starPoints || 5);
        await paintClosedShape(drawPolygonOps(verts, true));
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'pdf-artboard' || it.kind === 'image') {
        applyOpacityAndRotationStart();
        const maskShape = it.kind === 'image' ? it.imageMaskShape || 'rect' : 'rect';
        const maskOps = buildPdfMaskPathOps(
          px,
          pyBottom,
          it.width,
          it.height,
          maskShape,
          it.id === slice.hostArtboardId ? 0 : it.cornerRadius || 0
        );

        let imgObj: PDFImage | null = null;
        if (it.imageDataUrl) {
          const cacheKey = `${it.imageDataUrl.slice(0, 64)}_${it.imageDataUrl.length}_${Math.round(it.width)}_${dpi}`;
          imgObj = embeddedImageCache.get(cacheKey) || null;
          if (!imgObj) {
            imgObj = await embedDataUrlImageForPdf(doc, it.imageDataUrl, it.width, it.height, dpi);
            if (imgObj) embeddedImageCache.set(cacheKey, imgObj);
          }
        }

        if (imgObj) {
          const fit: SketchImageFitMode =
            it.kind === 'image' ? it.imageFit || 'fill' : 'fill';
          const crop = computeImageCropRect(
            it.width,
            it.height,
            imgObj.width,
            imgObj.height,
            fit,
            it.imageZoom || 1,
            it.imageOffsetX || 0,
            it.imageOffsetY || 0
          );
          page.pushOperators(pushGraphicsState(), ...maskOps, clip(), endPath());
          // Convert local top-down dy to PDF bottom-up y inside frame
          const drawPdfX = px + crop.dx;
          const drawPdfY = pyBottom + (it.height - crop.dy - crop.dh);
          page.drawImage(imgObj, { x: drawPdfX, y: drawPdfY, width: crop.dw, height: crop.dh });
          page.pushOperators(popGraphicsState());
          embeddedImages++;
        } else {
          // Crisp flat vector placeholder frame (for unfilled magazine/flyer photo slots!)
          const bg = parseHexToRgb(it.fillColor || '#e2e8f0', [0.89, 0.91, 0.94]);
          page.pushOperators(pushGraphicsState(), ...maskOps, setFillingColor(bg), fill(), popGraphicsState());
          page.pushOperators(
            pushGraphicsState(),
            ...maskOps,
            clip(),
            endPath(),
            setStrokingColor(rgb(0.62, 0.67, 0.74)),
            setLineWidth(0.75),
            setDashPattern([4, 4], 0),
            moveTo(px, pyBottom),
            lineTo(px + it.width, pyBottom + it.height),
            moveTo(px + it.width, pyBottom),
            lineTo(px, pyBottom + it.height),
            stroke(),
            popGraphicsState()
          );
          if (it.imagePlaceholderLabel && it.width >= 90) {
            const lbl = sanitizeForWinAnsi(uiLabelFont, it.imagePlaceholderLabel.slice(0, 44));
            const lfs = Math.max(6.5, Math.min(9.5, it.width / 26));
            const lw = uiLabelFont.widthOfTextAtSize(lbl, lfs);
            page.drawText(lbl, {
              x: px + (it.width - lw) / 2,
              y: pyBottom + it.height / 2 - lfs * 0.35,
              size: lfs,
              font: uiLabelFont,
              color: rgb(0.28, 0.34, 0.42),
            });
          }
          vectorShapes++;
        }

        if (it.strokeEnabled && it.strokeWidth > 0 && it.id !== slice.hostArtboardId) {
          page.pushOperators(
            ...maskOps,
            setStrokingColor(parseHexToRgb(it.strokeColor)),
            setLineWidth(it.strokeWidth),
            ...applyDashOps(it.dashStyle, it.strokeWidth),
            stroke()
          );
        }
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'bezier' && it.bezierNodes && it.bezierNodes.length >= 2) {
        applyOpacityAndRotationStart();
        const nodes = it.bezierNodes;
        const ops: PDFOperator[] = [moveTo(toPdfX(nodes[0].x), toPdfY(nodes[0].y))];
        for (let i = 1; i < nodes.length; i++) {
          const prev = nodes[i - 1];
          const cur = nodes[i];
          ops.push(
            appendBezierCurve(
              toPdfX(prev.cp2x),
              toPdfY(prev.cp2y),
              toPdfX(cur.cp1x),
              toPdfY(cur.cp1y),
              toPdfX(cur.x),
              toPdfY(cur.y)
            )
          );
        }
        if (it.bezierClosed && nodes.length > 2) {
          const last = nodes[nodes.length - 1];
          const first = nodes[0];
          ops.push(
            appendBezierCurve(
              toPdfX(last.cp2x),
              toPdfY(last.cp2y),
              toPdfX(first.cp1x),
              toPdfY(first.cp1y),
              toPdfX(first.x),
              toPdfY(first.y)
            ),
            closePath()
          );
        }
        const doFill = Boolean(it.bezierClosed && it.fillEnabled);
        const doStroke = Boolean(it.strokeEnabled && it.strokeWidth > 0);
        if (doFill) ops.push(setFillingColor(parseHexToRgb(it.fillColor)));
        if (doStroke) {
          ops.push(
            setStrokingColor(parseHexToRgb(it.strokeColor)),
            setLineWidth(it.strokeWidth),
            setLineCap(LineCapStyle.Round),
            setLineJoin(LineJoinStyle.Round),
            ...applyDashOps(it.dashStyle, it.strokeWidth)
          );
        }
        if (doFill || doStroke) {
          ops.push(doFill && doStroke ? fillAndStroke() : doFill ? fill() : stroke());
          page.pushOperators(...ops);
          vectorShapes++;
        }
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'ink' && it.inkPoints && it.inkPoints.length > 0) {
        applyOpacityAndRotationStart();
        const { left, right, isRibbon } = buildInkRibbonPointsPdf(it, toPdfX, toPdfY);
        const col = parseHexToRgb(it.strokeColor);
        if (isRibbon && left.length >= 2) {
          const ring = [...left, ...right.reverse()];
          page.pushOperators(...drawPolygonOps(ring, true), setFillingColor(col), fill());
          vectorShapes++;
        } else if (left.length >= 2) {
          page.pushOperators(
            ...drawPolygonOps(left, false),
            setStrokingColor(col),
            setLineWidth(Math.max(0.8, it.strokeWidth)),
            setLineCap(LineCapStyle.Round),
            setLineJoin(LineJoinStyle.Round),
            stroke()
          );
          vectorShapes++;
        }
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'arrow') {
        applyOpacityAndRotationStart();
        const geom = resolveConnectorGeometry(it, board.items);
        const sw = Math.max(0.8, it.strokeWidth || 2);
        const col = parseHexToRgb(it.strokeColor);
        const x1 = toPdfX(geom.x1);
        const y1 = toPdfY(geom.y1);
        const x2 = toPdfX(geom.x2);
        const y2 = toPdfY(geom.y2);
        page.pushOperators(
          moveTo(x1, y1),
          lineTo(x2, y2),
          setStrokingColor(col),
          setLineWidth(sw),
          setLineCap(LineCapStyle.Round),
          ...applyDashOps(it.dashStyle, sw),
          stroke()
        );
        // Vector arrowhead triangle
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const headLen = Math.max(7, sw * 4.2);
        const headW = Math.max(4, sw * 2.4);
        const bx = x2 - Math.cos(ang) * headLen;
        const by = y2 - Math.sin(ang) * headLen;
        const perpX = -Math.sin(ang) * headW;
        const perpY = Math.cos(ang) * headW;
        page.pushOperators(
          moveTo(x2, y2),
          lineTo(bx + perpX, by + perpY),
          lineTo(bx - perpX, by - perpY),
          closePath(),
          setFillingColor(col),
          fill()
        );
        if (it.connectorLabel) {
          const lbl = sanitizeForWinAnsi(uiLabelFont, it.connectorLabel);
          const lw = uiLabelFont.widthOfTextAtSize(lbl, 9.5);
          const mx = toPdfX(geom.midX);
          const my = toPdfY(geom.midY);
          const pillW = Math.max(52, lw + 16);
          page.pushOperators(
            ...buildPdfRoundedRectOps(mx - pillW / 2, my - 9, pillW, 18, 9),
            setFillingColor(rgb(0.1, 0.13, 0.2)),
            setStrokingColor(col),
            setLineWidth(1),
            fillAndStroke()
          );
          page.drawText(lbl, {
            x: mx - lw / 2,
            y: my - 3.2,
            size: 9.5,
            font: uiLabelFont,
            color: rgb(0.97, 0.98, 0.99),
          });
        }
        vectorShapes++;
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'path' && it.svgPathData) {
        applyOpacityAndRotationStart();
        const vbW = Math.max(1, it.svgPathViewBox?.w || it.width);
        const vbH = Math.max(1, it.svgPathViewBox?.h || it.height);
        const scaleVal = Math.min(it.width / vbW, it.height / vbH);
        try {
          page.drawSvgPath(it.svgPathData, {
            x: px,
            y: pyBottom + it.height,
            scale: scaleVal,
            color: it.fillEnabled ? parseHexToRgb(it.fillColor) : undefined,
            borderColor: it.strokeEnabled ? parseHexToRgb(it.strokeColor) : undefined,
            borderWidth: it.strokeEnabled ? it.strokeWidth : undefined,
            opacity: fillAlpha,
            borderOpacity: strokeAlpha,
          });
          vectorShapes++;
        } catch {
          // Graceful fallback rectangle if stencil contains uncommon SVG arc syntax
          await paintClosedShape(buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, 4));
        }
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'excerpt' && it.excerptMeta) {
        applyOpacityAndRotationStart();
        const accent = parseHexToRgb(it.excerptMeta.accentColor || '#38bdf8');
        page.pushOperators(
          ...buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, it.cornerRadius || 8),
          setFillingColor(rgb(0.08, 0.11, 0.18)),
          setStrokingColor(accent),
          setLineWidth(1.5),
          fillAndStroke()
        );
        const hdr = sanitizeForWinAnsi(uiLabelFont, `PDF EXCERPT — Page ${it.excerptMeta.pageNumber}`);
        page.drawText(hdr, {
          x: px + 12,
          y: pyBottom + it.height - 19,
          size: 9.5,
          font: uiLabelFont,
          color: rgb(0.88, 0.95, 1),
        });
        const exLines = (it.textContent || '').split('\n').slice(0, 6);
        const bodyFont = await getStandardFont({ ...it, fontWeight: '400' });
        exLines.forEach((ln, idx) => {
          page.drawText(sanitizeForWinAnsi(bodyFont, ln.slice(0, 62)), {
            x: px + 12,
            y: pyBottom + it.height - 42 - idx * 14,
            size: 10,
            font: bodyFont,
            color: rgb(0.9, 0.93, 0.96),
          });
        });
        vectorShapes++;
        vectorTextBlocks++;
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'text') {
        const layout = storyLayouts.get(it.id);
        const head = board.items.find((x) => x.id === (layout?.storyHeadId || it.id)) || it;
        const fontRec = itemFonts.get(it.id) || {
          font: await getStandardFont(head),
          isVault: false,
          fauxBold: false,
        };
        applyOpacityAndRotationStart();

        // Optional editorial text-frame background card / border (e.g. Pull-Quotes & Badges)
        if (it.frameBgEnabled || (it.strokeEnabled && it.strokeWidth > 0)) {
          const boxOps = buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, it.cornerRadius || 0);
          const doF = Boolean(it.frameBgEnabled);
          const doS = Boolean(it.strokeEnabled && it.strokeWidth > 0);
          const ops: PDFOperator[] = [...boxOps];
          if (doF) ops.push(setFillingColor(parseHexToRgb(it.frameBgColor || '#f1f5f9')));
          if (doS) {
            ops.push(
              setStrokingColor(parseHexToRgb(it.strokeColor || '#cbd5e1')),
              setLineWidth(it.strokeWidth),
              ...applyDashOps(it.dashStyle, it.strokeWidth)
            );
          }
          ops.push(doF && doS ? fillAndStroke() : doF ? fill() : stroke());
          page.pushOperators(...ops);
          vectorShapes++;
        }

        const inkColor = parseHexToRgb(head.fillColor || '#0f172a');
        const fs = Math.max(6, head.fontSize || 14);
        const tracking = head.letterSpacing || 0;

        if (layout) {
          // Drop Cap
          if (layout.dropCap) {
            const dc = layout.dropCap;
            const dcFont = fontRec.isVault ? fontRec.font : await getStandardFont(head, true);
            const safeChar = fontRec.isVault ? dc.char : sanitizeForWinAnsi(dcFont, dc.char);
            const dcColor = parseHexToRgb(dc.color);
            page.pushOperators(pushGraphicsState(), setCharacterSpacing(0));
            if (fontRec.isVault) {
              page.pushOperators(
                setStrokingColor(dcColor),
                setLineWidth(Math.max(0.4, dc.fontSize * 0.025)),
                setTextRenderingMode(TextRenderingMode.FillAndOutline)
              );
            }
            page.drawText(safeChar, {
              x: toPdfX(dc.x),
              y: toPdfY(dc.y),
              size: dc.fontSize,
              font: dcFont,
              color: dcColor,
              rotate: degrees(0),
            });
            page.pushOperators(popGraphicsState());
          }

          // Lines (with single-string FillAndOutline faux-bold for regular-only Unicode fonts!)
          for (const ln of layout.lines) {
            const safeLine = fontRec.isVault ? ln.text : sanitizeForWinAnsi(fontRec.font, ln.text);
            if (!safeLine.trim()) continue;

            let drawX = toPdfX(ln.x);
            if (ln.align === 'center') {
              drawX += Math.max(0, (ln.slotWidth - ln.textWidth) / 2);
            } else if (ln.align === 'right') {
              drawX += Math.max(0, ln.slotWidth - ln.textWidth);
            }
            const drawY = toPdfY(ln.y);

            page.pushOperators(pushGraphicsState());
            if (tracking !== 0) page.pushOperators(setCharacterSpacing(tracking));

            if (ln.justifyWordExtra > 0.02) {
              const words = safeLine.split(' ');
              const spW =
                (fontRec.font.widthOfTextAtSize(' ', fs) || fs * 0.27) + ln.justifyWordExtra + tracking;
              let cursor = drawX;
              if (fontRec.fauxBold) {
                page.pushOperators(
                  setStrokingColor(inkColor),
                  setLineWidth(Math.max(0.22, fs * 0.028)),
                  setTextRenderingMode(TextRenderingMode.FillAndOutline)
                );
              }
              for (const w of words) {
                page.drawText(w, {
                  x: cursor,
                  y: drawY,
                  size: fs,
                  font: fontRec.font,
                  color: inkColor,
                });
                const ww =
                  fontRec.font.widthOfTextAtSize(w, fs) + Math.max(0, w.length - 1) * tracking;
                cursor += ww + spW;
              }
            } else {
              if (fontRec.fauxBold) {
                page.pushOperators(
                  setStrokingColor(inkColor),
                  setLineWidth(Math.max(0.22, fs * 0.028)),
                  setTextRenderingMode(TextRenderingMode.FillAndOutline)
                );
              }
              page.drawText(safeLine, {
                x: drawX,
                y: drawY,
                size: fs,
                font: fontRec.font,
                color: inkColor,
              });
            }
            page.pushOperators(popGraphicsState());
          }
          if (layout.lines.length > 0 || layout.dropCap) vectorTextBlocks++;
        }

        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'sticky-note') {
        applyOpacityAndRotationStart();
        const th = STICKY_NOTE_THEMES[it.stickyColor || 'butter'] || STICKY_NOTE_THEMES.butter;
        const r = it.cornerRadius || 8;
        const cardOps = buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, r);
        page.pushOperators(
          pushGraphicsState(),
          ...cardOps,
          clip(),
          endPath(),
          ...cardOps,
          setFillingColor(parseHexToRgb(th.bg)),
          fill()
        );
        // Header strip
        page.drawRectangle({
          x: px,
          y: pyBottom + it.height - 28,
          width: it.width,
          height: 28,
          color: parseHexToRgb(th.headerBg),
        });
        const fullTxt = `${it.noteTitle || 'Sticky Note'}\n${it.textContent || ''}`;
        const unicodeFont = hasNonWinAnsiChars(fullTxt)
          ? await tryEmbedVaultFont(BUILTIN_NOTO_SANS_ID)
          : null;
        const hdrFont = unicodeFont || uiLabelFont;
        const bodyFont = unicodeFont || (await getStandardFont({ ...it, fontWeight: '400' }));
        const safeHdr = unicodeFont
          ? it.noteTitle || 'Sticky Note'
          : sanitizeForWinAnsi(hdrFont, it.noteTitle || 'Sticky Note');
        const inkCol = parseHexToRgb(th.ink);
        page.drawText(safeHdr, {
          x: px + 12,
          y: pyBottom + it.height - 18,
          size: 10.5,
          font: hdrFont,
          color: inkCol,
        });
        const fs = Math.max(9, it.fontSize || 13);
        const lh = fs * (it.lineHeight || 1.45);
        const maxW = Math.max(40, it.width - 28);
        const wrapped: string[] = [];
        for (const para of (it.textContent || '').split(/\r?\n/)) {
          if (!para.trim()) {
            wrapped.push('');
            continue;
          }
          const words = para.split(/\s+/);
          let cur = '';
          for (const w of words) {
            const candidate = cur ? `${cur} ${w}` : w;
            const testStr = unicodeFont ? candidate : sanitizeForWinAnsi(bodyFont, candidate);
            let cw = candidate.length * fs * 0.54;
            try {
              cw = bodyFont.widthOfTextAtSize(testStr, fs);
            } catch {
              /* fallback width */
            }
            if (!cur || cw <= maxW) {
              cur = candidate;
            } else {
              wrapped.push(cur);
              cur = w;
            }
          }
          if (cur) wrapped.push(cur);
        }
        const maxRows = Math.max(1, Math.floor((it.height - 44) / lh));
        wrapped.slice(0, maxRows).forEach((ln, idx) => {
          const safeLn = unicodeFont ? ln : sanitizeForWinAnsi(bodyFont, ln);
          if (!safeLn.trim()) return;
          page.drawText(safeLn, {
            x: px + 14,
            y: pyBottom + it.height - 46 - idx * lh,
            size: fs,
            font: bodyFont,
            color: inkCol,
          });
        });
        page.pushOperators(popGraphicsState());
        page.pushOperators(
          ...cardOps,
          setStrokingColor(parseHexToRgb(th.border)),
          setLineWidth(1.3),
          stroke()
        );
        vectorShapes++;
        vectorTextBlocks++;
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'code-block') {
        applyOpacityAndRotationStart();
        const pal = CODE_THEME_PALETTES[it.codeTheme || 'dark'];
        const lang = it.codeLanguage || 'python';
        const langOpt = CODE_LANGUAGE_OPTIONS.find((l) => l.id === lang);
        const r = it.cornerRadius || 8;
        const cardOps = buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, r);
        page.pushOperators(
          pushGraphicsState(),
          ...cardOps,
          clip(),
          endPath(),
          ...cardOps,
          setFillingColor(parseHexToRgb(pal.bg)),
          fill()
        );
        // Header strip + language badge
        page.drawRectangle({
          x: px,
          y: pyBottom + it.height - 30,
          width: it.width,
          height: 30,
          color: parseHexToRgb(pal.headerBg),
        });
        page.pushOperators(
          ...buildPdfRoundedRectOps(px + 10, pyBottom + it.height - 23, 36, 16, 4),
          setFillingColor(parseHexToRgb(pal.badgeBg)),
          fill()
        );
        const monoFont = await getStandardFont({ ...it, fontFamily: 'Consolas, monospace', fontWeight: '400' });
        const monoBold = await getStandardFont({ ...it, fontFamily: 'Consolas, monospace', fontWeight: '700' });
        const codeTxt = it.textContent || '';
        const codeUnicodeFont = hasNonWinAnsiChars(codeTxt)
          ? await tryEmbedVaultFont(BUILTIN_NOTO_SANS_ID)
          : null;
        const badgeLbl = sanitizeForWinAnsi(monoBold, langOpt?.shortLabel || lang.toUpperCase());
        const bw = monoBold.widthOfTextAtSize(badgeLbl, 9);
        page.drawText(badgeLbl, {
          x: px + 28 - bw / 2,
          y: pyBottom + it.height - 18,
          size: 9,
          font: monoBold,
          color: parseHexToRgb(pal.badgeText),
        });
        const titleLbl = sanitizeForWinAnsi(uiLabelFont, it.noteTitle || 'snippet');
        page.drawText(titleLbl, {
          x: px + 54,
          y: pyBottom + it.height - 18.5,
          size: 10.5,
          font: uiLabelFont,
          color: parseHexToRgb(pal.headerText),
        });
        const fs = Math.max(8.5, it.fontSize || 12);
        const lh = fs * (it.lineHeight || 1.52);
        const showNums = it.codeShowLineNumbers !== false;
        const gutterW = showNums ? Math.max(26, Math.round(fs * 2.5)) : 12;
        const rawLines = codeTxt.split(/\r?\n/);
        const maxRows = Math.max(1, Math.floor((it.height - 40) / lh));
        const lineNumCol = parseHexToRgb(pal.lineNum);
        rawLines.slice(0, maxRows).forEach((rawLine, idx) => {
          const ly = pyBottom + it.height - 46 - idx * lh;
          if (showNums) {
            const numStr = String(idx + 1);
            const nw = monoFont.widthOfTextAtSize(numStr, Math.max(8, fs - 1));
            page.drawText(numStr, {
              x: px + gutterW - 8 - nw,
              y: ly,
              size: Math.max(8, fs - 1),
              font: monoFont,
              color: lineNumCol,
            });
          }
          const toks = tokenizeCodeLine(rawLine, lang);
          let cursorX = px + gutterW + 6;
          for (const tk of toks) {
            const useUni = Boolean(codeUnicodeFont && hasNonWinAnsiChars(tk.text));
            const tokFont = useUni && codeUnicodeFont ? codeUnicodeFont : monoFont;
            const safeTk = useUni ? tk.text : sanitizeForWinAnsi(monoFont, tk.text);
            if (!safeTk) continue;
            page.drawText(safeTk, {
              x: cursorX,
              y: ly,
              size: fs,
              font: tokFont,
              color: parseHexToRgb(pal.tokens[tk.kind]),
            });
            try {
              cursorX += tokFont.widthOfTextAtSize(safeTk, fs);
            } catch {
              cursorX += safeTk.length * fs * 0.6;
            }
          }
        });
        page.pushOperators(popGraphicsState());
        page.pushOperators(
          ...cardOps,
          setStrokingColor(parseHexToRgb(pal.border)),
          setLineWidth(1.3),
          stroke()
        );
        vectorShapes++;
        vectorTextBlocks++;
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'checklist') {
        applyOpacityAndRotationStart();
        const th = STICKY_NOTE_THEMES[it.stickyColor || 'sky'] || STICKY_NOTE_THEMES.sky;
        const entries = it.checklistItems || [];
        const doneCnt = entries.filter((e) => e.checked).length;
        const r = it.cornerRadius || 8;
        const cardOps = buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, r);
        page.pushOperators(
          pushGraphicsState(),
          ...cardOps,
          clip(),
          endPath(),
          ...cardOps,
          setFillingColor(rgb(1, 1, 1)),
          fill()
        );
        page.drawRectangle({
          x: px,
          y: pyBottom + it.height - 30,
          width: it.width,
          height: 30,
          color: parseHexToRgb(th.headerBg),
        });
        const allText = `${it.noteTitle || ''}\n${entries.map((e) => e.text).join('\n')}`;
        const unicodeFont = hasNonWinAnsiChars(allText)
          ? await tryEmbedVaultFont(BUILTIN_NOTO_SANS_ID)
          : null;
        const hdrFont = unicodeFont || uiLabelFont;
        const bodyFont = unicodeFont || (await getStandardFont({ ...it, fontWeight: '400' }));
        const inkCol = parseHexToRgb(th.ink);
        const hdrStr = unicodeFont
          ? it.noteTitle || 'Checklist'
          : sanitizeForWinAnsi(hdrFont, it.noteTitle || 'Checklist');
        page.drawText(hdrStr, {
          x: px + 12,
          y: pyBottom + it.height - 19,
          size: 11,
          font: hdrFont,
          color: inkCol,
        });
        const badgeStr = `${doneCnt}/${entries.length}`;
        const badgeW = uiLabelFont.widthOfTextAtSize(badgeStr, 10);
        page.drawText(badgeStr, {
          x: px + it.width - 12 - badgeW,
          y: pyBottom + it.height - 19,
          size: 10,
          font: uiLabelFont,
          color: inkCol,
        });
        const fs = Math.max(9.5, it.fontSize || 12.5);
        const rowH = Math.max(24, Math.round(fs * 2.1));
        const maxRows = Math.max(1, Math.floor((it.height - 42) / rowH));
        const borderCol = parseHexToRgb(th.border);
        entries.slice(0, maxRows).forEach((entry, idx) => {
          const baseY = pyBottom + it.height - 44 - idx * rowH;
          const bx = px + 14;
          const by = baseY - 2;
          page.pushOperators(
            ...buildPdfRoundedRectOps(bx, by, 13, 13, 3),
            setFillingColor(entry.checked ? borderCol : rgb(1, 1, 1)),
            setStrokingColor(borderCol),
            setLineWidth(1.2),
            fillAndStroke()
          );
          if (entry.checked) {
            page.pushOperators(
              moveTo(bx + 2.8, by + 6.3),
              lineTo(bx + 5.6, by + 3.4),
              lineTo(bx + 10.6, by + 9.6),
              setStrokingColor(rgb(1, 1, 1)),
              setLineWidth(1.7),
              setLineCap(LineCapStyle.Round),
              setLineJoin(LineJoinStyle.Round),
              stroke()
            );
          }
          const safeItem = unicodeFont
            ? entry.text.slice(0, 56)
            : sanitizeForWinAnsi(bodyFont, entry.text.slice(0, 56));
          const textCol = entry.checked ? rgb(0.48, 0.54, 0.62) : rgb(0.12, 0.16, 0.23);
          page.drawText(safeItem, {
            x: bx + 20,
            y: baseY + 1,
            size: fs,
            font: bodyFont,
            color: textCol,
          });
          if (entry.checked && safeItem.trim()) {
            let tw = safeItem.length * fs * 0.5;
            try {
              tw = bodyFont.widthOfTextAtSize(safeItem, fs);
            } catch {
              /* fallback */
            }
            page.pushOperators(
              moveTo(bx + 20, baseY + fs * 0.36),
              lineTo(Math.min(px + it.width - 12, bx + 20 + tw), baseY + fs * 0.36),
              setStrokingColor(rgb(0.48, 0.54, 0.62)),
              setLineWidth(0.8),
              stroke()
            );
          }
        });
        page.pushOperators(popGraphicsState());
        page.pushOperators(
          ...cardOps,
          setStrokingColor(borderCol),
          setLineWidth(1.3),
          stroke()
        );
        vectorShapes++;
        vectorTextBlocks++;
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'math-block') {
        applyOpacityAndRotationStart();
        const th = STICKY_NOTE_THEMES[it.stickyColor || 'lavender'] || STICKY_NOTE_THEMES.lavender;
        const formatted = formatEngineeringMathExpr(it.mathExpr || it.textContent || '');
        const r = it.cornerRadius || 8;
        const cardOps = buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, r);
        page.pushOperators(
          pushGraphicsState(),
          ...cardOps,
          clip(),
          endPath(),
          ...cardOps,
          setFillingColor(parseHexToRgb(th.bg)),
          fill()
        );
        page.drawRectangle({
          x: px,
          y: pyBottom + it.height - 24,
          width: it.width,
          height: 24,
          color: parseHexToRgb(th.headerBg),
        });
        // Always embed Unicode NotoSans for math equations so ∑ ∫ ∂ √ π ω Ω μ Δ ≤ ≥ ≈ ± ² render crisply!
        const mathUnicodeFont =
          (await tryEmbedVaultFont(BUILTIN_NOTO_SANS_ID)) ||
          (await tryEmbedVaultFont(BUILTIN_NOTO_SERIF_ID));
        const mathFont = mathUnicodeFont || (await getStandardFont({ ...it, fontFamily: 'Georgia, serif', fontWeight: '600' }));
        const inkCol = parseHexToRgb(th.ink);
        const hdrTxt = `∑  ${it.noteTitle || 'Formula'}`;
        const safeHdr = mathUnicodeFont ? hdrTxt : sanitizeForWinAnsi(uiLabelFont, it.noteTitle || 'Formula');
        page.drawText(safeHdr, {
          x: px + 12,
          y: pyBottom + it.height - 16,
          size: 10,
          font: mathUnicodeFont || uiLabelFont,
          color: inkCol,
        });
        const fs = Math.max(11, it.fontSize || 18);
        const eqLines = formatted.split(/\r?\n/).slice(0, 3);
        const centerPdfY = pyBottom + (it.height - 24) / 2 + ((eqLines.length - 1) * fs * 1.25) / 2 - fs * 0.25;
        eqLines.forEach((ln, idx) => {
          const safeLn = mathUnicodeFont ? ln : sanitizeForWinAnsi(mathFont, ln);
          if (!safeLn.trim()) return;
          let tw = safeLn.length * fs * 0.54;
          try {
            tw = mathFont.widthOfTextAtSize(safeLn, fs);
          } catch {
            /* fallback */
          }
          page.drawText(safeLn, {
            x: px + Math.max(10, (it.width - tw) / 2),
            y: centerPdfY - idx * fs * 1.28,
            size: fs,
            font: mathFont,
            color: inkCol,
          });
        });
        if (it.mathCaption) {
          const cap = it.mathCaption.slice(0, 72);
          const safeCap = mathUnicodeFont ? cap : sanitizeForWinAnsi(uiLabelFont, cap);
          const capFont = mathUnicodeFont || uiLabelFont;
          let cw = safeCap.length * 5.2;
          try {
            cw = capFont.widthOfTextAtSize(safeCap, 9.5);
          } catch {
            /* fallback */
          }
          page.drawText(safeCap, {
            x: px + Math.max(10, (it.width - cw) / 2),
            y: pyBottom + 9,
            size: 9.5,
            font: capFont,
            color: inkCol,
          });
        }
        page.pushOperators(popGraphicsState());
        page.pushOperators(
          ...cardOps,
          setStrokingColor(parseHexToRgb(th.border)),
          setLineWidth(1.3),
          stroke()
        );
        vectorShapes++;
        vectorTextBlocks++;
        page.pushOperators(popGraphicsState());
      } else if (it.kind === 'section-frame') {
        applyOpacityAndRotationStart();
        const th = STICKY_NOTE_THEMES[it.sectionColor || 'sky'] || STICKY_NOTE_THEMES.sky;
        const r = it.cornerRadius || 12;
        const cardOps = buildPdfRoundedRectOps(px, pyBottom, it.width, it.height, r);
        const bgCol = parseHexToRgb(th.bg);
        const borderCol = parseHexToRgb(th.border);
        const hdrCol = parseHexToRgb(th.headerBg);
        const inkCol = parseHexToRgb(th.ink);
        const secAlpha = Math.max(0.12, Math.min(1, (it.opacity ?? 1) * (it.fillOpacity ?? 0.34)));
        const secGs = registerExtGStateOpacity(doc, page, gsCache, secAlpha, strokeAlpha, it.blendMode);
        page.pushOperators(
          pushGraphicsState(),
          setGraphicsState(secGs),
          ...cardOps,
          setFillingColor(bgCol),
          fill(),
          popGraphicsState()
        );
        page.pushOperators(
          ...cardOps,
          setStrokingColor(borderCol),
          setLineWidth(it.strokeWidth || 1.8),
          ...applyDashOps(it.dashStyle, it.strokeWidth || 1.8),
          stroke()
        );
        const tag = (it.sectionTag || it.name || 'Section').slice(0, 44);
        const unicodeFont = hasNonWinAnsiChars(tag)
          ? await tryEmbedVaultFont(BUILTIN_NOTO_SANS_ID)
          : null;
        const tagFont = unicodeFont || uiLabelFont;
        const safeTag = unicodeFont ? tag : sanitizeForWinAnsi(tagFont, tag);
        let tw = safeTag.length * 6.5;
        try {
          tw = tagFont.widthOfTextAtSize(safeTag, 10.5);
        } catch {
          /* fallback */
        }
        const pillW = Math.min(Math.max(84, tw + 24), Math.max(84, it.width - 16));
        const pillY = pyBottom + it.height - 12;
        page.pushOperators(
          ...buildPdfRoundedRectOps(px + 10, pillY, pillW, 24, 7),
          setFillingColor(hdrCol),
          setStrokingColor(borderCol),
          setLineWidth(1.2),
          fillAndStroke()
        );
        page.drawText(safeTag, {
          x: px + 22,
          y: pillY + 8,
          size: 10.5,
          font: tagFont,
          color: inkCol,
        });
        vectorShapes++;
        vectorTextBlocks++;
        page.pushOperators(popGraphicsState());
      }
    }

    page.pushOperators(popGraphicsState());
  }

  const bytes = await doc.save({ useObjectStreams: true });
  return {
    bytes,
    pageCount: doc.getPageCount(),
    vectorTextBlocks,
    vectorShapes,
    embeddedImages,
    usedUnicodeFonts,
    hasBleedBoxes,
    dpi,
  };
}
