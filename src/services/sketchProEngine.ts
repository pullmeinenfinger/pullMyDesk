import type {
  PendingPdfExcerptPayload,
  SketchCanvasItem,
  SketchConnectorBinding,
  SketchConnectorRouteStyle,
  SketchGradientFill,
  SketchPortSide,
} from '../types/pdf';

/* ============================================================================
 * Phase 17 — macOS Sketch 2D Infinite Canvas Pro v2 Engine
 * Magnetic Flowchart Connectors • Gradients • 2D Vector Boolean Shape Ops
 * Built-In Vector Stencil Library • LiquidText PDF Excerpts • Color Sampler
 * ========================================================================== */

export const SKETCH_GRADIENT_PRESETS: { name: string; gradient: SketchGradientFill }[] = [
  { name: 'Ocean Glow', gradient: { startColor: '#38bdf8', endColor: '#6366f1', angleDeg: 135 } },
  { name: 'Sunset Silk', gradient: { startColor: '#f97316', endColor: '#ec4899', angleDeg: 135 } },
  { name: 'Emerald Mint', gradient: { startColor: '#10b981', endColor: '#06b6d4', angleDeg: 120 } },
  { name: 'Obsidian Glass', gradient: { startColor: '#334155', endColor: '#0f172a', angleDeg: 180 } },
  { name: 'Amber Gold', gradient: { startColor: '#fbbf24', endColor: '#f97316', angleDeg: 145 } },
];

export function computeLinearGradientCoords(angleDeg: number): {
  x1: string;
  y1: string;
  x2: string;
  y2: string;
} {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) * 50;
  const dy = Math.sin(rad) * 50;
  return {
    x1: `${(50 - dx).toFixed(1)}%`,
    y1: `${(50 - dy).toFixed(1)}%`,
    x2: `${(50 + dx).toFixed(1)}%`,
    y2: `${(50 + dy).toFixed(1)}%`,
  };
}

export function buildGradientSvgDefXml(item: SketchCanvasItem, prefix = 'grad'): string | null {
  if (!item.fillEnabled || !item.fillMode || item.fillMode === 'solid' || !item.gradient) {
    return null;
  }
  const id = `${prefix}-${item.id}`;
  if (item.fillMode === 'radial-gradient') {
    return `<radialGradient id="${id}" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="${item.gradient.startColor}"/><stop offset="100%" stop-color="${item.gradient.endColor}"/></radialGradient>`;
  }
  const { x1, y1, x2, y2 } = computeLinearGradientCoords(item.gradient.angleDeg);
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0%" stop-color="${item.gradient.startColor}"/><stop offset="100%" stop-color="${item.gradient.endColor}"/></linearGradient>`;
}

export function resolveItemSvgFillPaint(item: SketchCanvasItem, prefix = 'grad'): string {
  if (!item.fillEnabled) return 'none';
  if (item.fillMode && item.fillMode !== 'solid' && item.gradient) {
    return `url(#${prefix}-${item.id})`;
  }
  return item.fillColor;
}

/* ============================================================================
 * 1. Magnetic Flowchart Ports & Dynamic Arrow Routing
 * ========================================================================== */
export interface WorldPortPoint {
  targetId: string;
  port: SketchPortSide;
  x: number;
  y: number;
  nx: number; // outward normal unit vector
  ny: number;
}

export function isConnectableItem(item: SketchCanvasItem): boolean {
  return (
    item.visible &&
    item.kind !== 'arrow' &&
    item.kind !== 'ink' &&
    item.kind !== 'bezier'
  );
}

export function getItemAnchorPorts(item: SketchCanvasItem): WorldPortPoint[] {
  const cx = item.x + item.width / 2;
  const cy = item.y + item.height / 2;
  const rad = ((item.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePt = (lx: number, ly: number, nx: number, ny: number, port: SketchPortSide): WorldPortPoint => ({
    targetId: item.id,
    port,
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos,
    nx: nx * cos - ny * sin,
    ny: nx * sin + ny * cos,
  });

  const hw = item.width / 2;
  const hh = item.height / 2;
  return [
    rotatePt(0, -hh, 0, -1, 'top'),
    rotatePt(hw, 0, 1, 0, 'right'),
    rotatePt(0, hh, 0, 1, 'bottom'),
    rotatePt(-hw, 0, -1, 0, 'left'),
  ];
}

export function getPortWorldPosition(
  item: SketchCanvasItem,
  port: SketchPortSide
): WorldPortPoint {
  if (port === 'center') {
    return {
      targetId: item.id,
      port: 'center',
      x: item.x + item.width / 2,
      y: item.y + item.height / 2,
      nx: 1,
      ny: 0,
    };
  }
  const ports = getItemAnchorPorts(item);
  return ports.find((p) => p.port === port) || ports[1];
}

export function findNearestMagneticPort(
  items: SketchCanvasItem[],
  worldX: number,
  worldY: number,
  maxDistWorld: number,
  excludeId?: string
): WorldPortPoint | null {
  let best: WorldPortPoint | null = null;
  let bestDist = maxDistWorld;

  for (const it of items) {
    if (it.id === excludeId || !isConnectableItem(it)) continue;
    const ports = getItemAnchorPorts(it);
    for (const p of ports) {
      const d = Math.hypot(p.x - worldX, p.y - worldY);
      if (d <= bestDist) {
        bestDist = d;
        best = p;
      }
    }
  }
  return best;
}

export interface ResolvedConnectorGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  pathD: string;
  midX: number;
  midY: number;
  isMagneticallyBound: boolean;
}

export function buildConnectorPathData(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  style: SketchConnectorRouteStyle,
  startNormal?: { nx: number; ny: number },
  endNormal?: { nx: number; ny: number }
): { pathD: string; midX: number; midY: number } {
  if (style === 'straight') {
    return {
      pathD: `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
    };
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);

  if (style === 'orthogonal') {
    const sn = startNormal || (Math.abs(dx) >= Math.abs(dy) ? { nx: Math.sign(dx) || 1, ny: 0 } : { nx: 0, ny: Math.sign(dy) || 1 });
    const en = endNormal || (Math.abs(dx) >= Math.abs(dy) ? { nx: -Math.sign(dx) || -1, ny: 0 } : { nx: 0, ny: -Math.sign(dy) || -1 });
    const stub = Math.min(34, Math.max(14, dist * 0.18));
    const p1x = x1 + sn.nx * stub;
    const p1y = y1 + sn.ny * stub;
    const p2x = x2 + en.nx * stub;
    const p2y = y2 + en.ny * stub;

    const pts: [number, number][] = [[x1, y1], [p1x, p1y]];
    if (Math.abs(sn.nx) > 0.5 && Math.abs(en.nx) > 0.5) {
      const midX = (p1x + p2x) / 2;
      pts.push([midX, p1y], [midX, p2y]);
    } else if (Math.abs(sn.ny) > 0.5 && Math.abs(en.ny) > 0.5) {
      const midY = (p1y + p2y) / 2;
      pts.push([p1x, midY], [p2x, midY]);
    } else if (Math.abs(sn.nx) > 0.5) {
      pts.push([p2x, p1y]);
    } else {
      pts.push([p1x, p2y]);
    }
    pts.push([p2x, p2y], [x2, y2]);

    const d = pts
      .map(([px, py], i) => `${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`)
      .join(' ');
    const midIdx = Math.floor(pts.length / 2);
    const mA = pts[midIdx - 1];
    const mB = pts[midIdx];
    return {
      pathD: d,
      midX: (mA[0] + mB[0]) / 2,
      midY: (mA[1] + mB[1]) / 2,
    };
  }

  // Smooth macOS Sketch-style magnetic cubic Bezier curve
  const handleLen = Math.max(36, Math.min(180, dist * 0.42));
  const sn = startNormal || (Math.abs(dx) >= Math.abs(dy) ? { nx: Math.sign(dx) || 1, ny: 0 } : { nx: 0, ny: Math.sign(dy) || 1 });
  const en = endNormal || (Math.abs(dx) >= Math.abs(dy) ? { nx: -Math.sign(dx) || -1, ny: 0 } : { nx: 0, ny: -Math.sign(dy) || -1 });

  const c1x = x1 + sn.nx * handleLen;
  const c1y = y1 + sn.ny * handleLen;
  const c2x = x2 + en.nx * handleLen;
  const c2y = y2 + en.ny * handleLen;

  // Exact cubic Bezier midpoint at t = 0.5
  const midX = 0.125 * x1 + 0.375 * c1x + 0.375 * c2x + 0.125 * x2;
  const midY = 0.125 * y1 + 0.375 * c1y + 0.375 * c2y + 0.125 * y2;

  return {
    pathD: `M ${x1.toFixed(2)} ${y1.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(
      2
    )} ${c2y.toFixed(2)}, ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    midX,
    midY,
  };
}

export function resolveConnectorGeometry(
  arrow: SketchCanvasItem,
  allItems: SketchCanvasItem[]
): ResolvedConnectorGeometry {
  let x1 = arrow.x;
  let y1 = arrow.y;
  let x2 = arrow.arrowEnd?.x2 ?? arrow.x + 120;
  let y2 = arrow.arrowEnd?.y2 ?? arrow.y;

  let startNormal: { nx: number; ny: number } | undefined;
  let endNormal: { nx: number; ny: number } | undefined;
  let bound = false;

  if (arrow.connectorStart) {
    const src = allItems.find((i) => i.id === arrow.connectorStart?.targetId);
    if (src) {
      const wp = getPortWorldPosition(src, arrow.connectorStart.port);
      x1 = wp.x;
      y1 = wp.y;
      startNormal = { nx: wp.nx, ny: wp.ny };
      bound = true;
    }
  }

  if (arrow.connectorEnd) {
    const dst = allItems.find((i) => i.id === arrow.connectorEnd?.targetId);
    if (dst) {
      const wp = getPortWorldPosition(dst, arrow.connectorEnd.port);
      x2 = wp.x;
      y2 = wp.y;
      endNormal = { nx: wp.nx, ny: wp.ny };
      bound = true;
    }
  }

  const style: SketchConnectorRouteStyle =
    arrow.connectorStyle || (bound ? 'curved' : 'straight');
  const { pathD, midX, midY } = buildConnectorPathData(
    x1,
    y1,
    x2,
    y2,
    style,
    startNormal,
    endNormal
  );

  return { x1, y1, x2, y2, pathD, midX, midY, isMagneticallyBound: bound };
}

export function createMagneticConnectorItem(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeColor: string,
  strokeWidth: number,
  connectorStart?: SketchConnectorBinding,
  connectorEnd?: SketchConnectorBinding,
  style: SketchConnectorRouteStyle = 'curved'
): SketchCanvasItem {
  return {
    id: crypto.randomUUID(),
    name: connectorStart || connectorEnd ? 'Magnetic Connector' : 'Connector Arrow',
    kind: 'arrow',
    x: x1,
    y: y1,
    width: Math.max(12, Math.abs(x2 - x1)),
    height: Math.max(12, Math.abs(y2 - y1)),
    rotation: 0,
    cornerRadius: 0,
    fillEnabled: false,
    fillColor: strokeColor,
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor,
    strokeWidth: Math.max(2, strokeWidth),
    dashStyle: 'solid',
    shadowEnabled: false,
    shadowBlur: 0,
    shadowOffsetY: 0,
    shadowColor: 'rgba(0,0,0,0)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    arrowEnd: { x2, y2 },
    connectorStart,
    connectorEnd,
    connectorStyle: style,
  };
}

/* ============================================================================
 * 2. LiquidText-Style Citation-Linked PDF Excerpt Card Factory
 * ========================================================================== */
export function createPdfExcerptCanvasItem(
  payload: PendingPdfExcerptPayload,
  origin: { x: number; y: number }
): SketchCanvasItem {
  const isFigure = payload.meta.excerptKind === 'figure' && Boolean(payload.imageDataUrl);
  const quote = (payload.meta.quoteText || '').trim();
  const cardWidth = isFigure ? 310 : 290;
  const estLines = Math.max(2, Math.ceil(quote.length / 36));
  const cardHeight = isFigure ? 250 : Math.min(280, Math.max(118, 66 + estLines * 19));

  return {
    id: crypto.randomUUID(),
    name: `Excerpt • p.${payload.meta.pageNumber}`,
    kind: 'excerpt',
    x: Math.round(origin.x),
    y: Math.round(origin.y),
    width: cardWidth,
    height: cardHeight,
    rotation: 0,
    cornerRadius: 12,
    fillEnabled: true,
    fillColor: '#0f172a',
    fillOpacity: 0.96,
    strokeEnabled: true,
    strokeColor: payload.meta.accentColor || '#38bdf8',
    strokeWidth: 1.8,
    dashStyle: 'solid',
    shadowEnabled: true,
    shadowBlur: 22,
    shadowOffsetY: 8,
    shadowColor: 'rgba(0,0,0,0.38)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    imageDataUrl: payload.imageDataUrl,
    excerptMeta: payload.meta,
    textContent: quote || `Visual figure excerpt from Page ${payload.meta.pageNumber}`,
  };
}

/* ============================================================================
 * 3. Built-In Vector Stencil Library (Flowchart, Wireframe, Callouts, Arch/Math)
 * ========================================================================== */
export type StencilCategory = 'Flowchart' | 'Wireframe' | 'Callouts' | 'Architecture & Math';

export interface SketchStencilDef {
  id: string;
  name: string;
  category: StencilCategory;
  width: number;
  height: number;
  viewBox: { w: number; h: number };
  pathData: string;
  defaultFill: string;
  defaultStroke: string;
  fillEnabled: boolean;
  defaultGradient?: SketchGradientFill;
}

export const SKETCH_STENCILS: SketchStencilDef[] = [
  // FLOWCHART
  {
    id: 'flow-process',
    name: 'Process Box',
    category: 'Flowchart',
    width: 190,
    height: 86,
    viewBox: { w: 200, h: 100 },
    pathData: 'M 14 4 H 186 Q 196 4 196 14 V 86 Q 196 96 186 96 H 14 Q 4 96 4 86 V 14 Q 4 4 14 4 Z',
    defaultFill: '#eff6ff',
    defaultStroke: '#3b82f6',
    fillEnabled: true,
  },
  {
    id: 'flow-decision',
    name: 'Decision Diamond',
    category: 'Flowchart',
    width: 150,
    height: 120,
    viewBox: { w: 160, h: 120 },
    pathData: 'M 80 4 L 156 60 L 80 116 L 4 60 Z',
    defaultFill: '#fef3c7',
    defaultStroke: '#f59e0b',
    fillEnabled: true,
  },
  {
    id: 'flow-database',
    name: 'Database Cylinder',
    category: 'Flowchart',
    width: 124,
    height: 144,
    viewBox: { w: 120, h: 140 },
    pathData:
      'M 10 24 C 10 10 110 10 110 24 L 110 116 C 110 130 10 130 10 116 Z M 10 24 C 10 38 110 38 110 24',
    defaultFill: '#ecfdf5',
    defaultStroke: '#10b981',
    fillEnabled: true,
  },
  {
    id: 'flow-terminal',
    name: 'Start / End Pill',
    category: 'Flowchart',
    width: 180,
    height: 68,
    viewBox: { w: 180, h: 70 },
    pathData: 'M 35 4 H 145 A 31 31 0 0 1 145 66 H 35 A 31 31 0 0 1 35 4 Z',
    defaultFill: '#f5f3ff',
    defaultStroke: '#8b5cf6',
    fillEnabled: true,
  },

  // WIREFRAME
  {
    id: 'wire-browser',
    name: 'Browser Window',
    category: 'Wireframe',
    width: 320,
    height: 220,
    viewBox: { w: 320, h: 220 },
    pathData:
      'M 10 4 H 310 Q 316 4 316 10 V 210 Q 316 216 310 216 H 10 Q 4 216 4 210 V 10 Q 4 4 10 4 Z M 4 34 H 316 M 20 19 A 4 4 0 1 0 20.1 19 Z M 34 19 A 4 4 0 1 0 34.1 19 Z M 48 19 A 4 4 0 1 0 48.1 19 Z',
    defaultFill: '#ffffff',
    defaultStroke: '#64748b',
    fillEnabled: true,
  },
  {
    id: 'wire-mobile',
    name: 'Mobile Phone',
    category: 'Wireframe',
    width: 168,
    height: 310,
    viewBox: { w: 168, h: 310 },
    pathData:
      'M 24 4 H 144 Q 164 4 164 24 V 286 Q 164 306 144 306 H 24 Q 4 306 4 286 V 24 Q 4 4 24 4 Z M 62 18 H 106 M 66 292 H 102',
    defaultFill: '#ffffff',
    defaultStroke: '#475569',
    fillEnabled: true,
  },
  {
    id: 'wire-button',
    name: 'Gradient CTA Button',
    category: 'Wireframe',
    width: 170,
    height: 50,
    viewBox: { w: 170, h: 50 },
    pathData: 'M 12 3 H 158 Q 167 3 167 12 V 38 Q 167 47 158 47 H 12 Q 3 47 3 38 V 12 Q 3 3 12 3 Z',
    defaultFill: '#3b82f6',
    defaultStroke: '#1d4ed8',
    fillEnabled: true,
    defaultGradient: { startColor: '#38bdf8', endColor: '#6366f1', angleDeg: 135 },
  },
  {
    id: 'wire-card',
    name: 'Feature Card',
    category: 'Wireframe',
    width: 240,
    height: 150,
    viewBox: { w: 240, h: 150 },
    pathData:
      'M 14 4 H 226 Q 236 4 236 14 V 136 Q 236 146 226 146 H 14 Q 4 146 4 136 V 14 Q 4 4 14 4 Z M 20 26 H 130 M 20 50 H 215 M 20 68 H 190 M 20 86 H 165',
    defaultFill: '#f8fafc',
    defaultStroke: '#94a3b8',
    fillEnabled: true,
  },

  // CALLOUTS
  {
    id: 'call-speech',
    name: 'Speech Bubble',
    category: 'Callouts',
    width: 210,
    height: 132,
    viewBox: { w: 210, h: 132 },
    pathData:
      'M 18 6 H 192 Q 204 6 204 18 V 88 Q 204 100 192 100 H 74 L 40 126 L 48 100 H 18 Q 6 100 6 88 V 18 Q 6 6 18 6 Z',
    defaultFill: '#fef9c3',
    defaultStroke: '#eab308',
    fillEnabled: true,
  },
  {
    id: 'call-sticky',
    name: 'Folded Sticky Note',
    category: 'Callouts',
    width: 170,
    height: 170,
    viewBox: { w: 170, h: 170 },
    pathData: 'M 4 4 H 166 V 132 L 132 166 H 4 Z M 132 166 V 132 H 166',
    defaultFill: '#fef08a',
    defaultStroke: '#ca8a04',
    fillEnabled: true,
  },
  {
    id: 'call-badge',
    name: 'Hexagon Badge',
    category: 'Callouts',
    width: 132,
    height: 118,
    viewBox: { w: 132, h: 118 },
    pathData: 'M 36 6 H 96 L 126 59 L 96 112 H 36 L 6 59 Z',
    defaultFill: '#fdf2f8',
    defaultStroke: '#ec4899',
    fillEnabled: true,
  },
  {
    id: 'call-bracket',
    name: 'Grouping Bracket',
    category: 'Callouts',
    width: 48,
    height: 180,
    viewBox: { w: 48, h: 180 },
    pathData: 'M 38 6 Q 20 6 20 26 V 72 Q 20 90 6 90 Q 20 90 20 108 V 154 Q 20 174 38 174',
    defaultFill: 'none',
    defaultStroke: '#38bdf8',
    fillEnabled: false,
  },

  // ARCHITECTURE & MATH
  {
    id: 'arch-door',
    name: '90° Door Swing',
    category: 'Architecture & Math',
    width: 110,
    height: 110,
    viewBox: { w: 110, h: 110 },
    pathData: 'M 10 100 V 12 H 16 V 100 Z M 16 12 A 86 86 0 0 1 102 100 L 16 100',
    defaultFill: '#e0f2fe',
    defaultStroke: '#0284c7',
    fillEnabled: true,
  },
  {
    id: 'arch-north',
    name: 'North Compass',
    category: 'Architecture & Math',
    width: 100,
    height: 100,
    viewBox: { w: 100, h: 100 },
    pathData: 'M 50 6 L 70 86 L 50 70 L 30 86 Z M 50 6 V 70',
    defaultFill: '#0ea5e9',
    defaultStroke: '#0f172a',
    fillEnabled: true,
  },
  {
    id: 'arch-desk',
    name: 'Workstation Desk',
    category: 'Architecture & Math',
    width: 180,
    height: 120,
    viewBox: { w: 180, h: 120 },
    pathData:
      'M 8 8 H 172 V 76 H 8 Z M 60 88 A 30 22 0 1 0 120 88 A 30 22 0 1 0 60 88 Z M 56 22 H 124 V 48 H 56 Z',
    defaultFill: '#f1f5f9',
    defaultStroke: '#475569',
    fillEnabled: true,
  },
  {
    id: 'math-axes',
    name: 'XY Coordinate Axes',
    category: 'Architecture & Math',
    width: 220,
    height: 180,
    viewBox: { w: 220, h: 180 },
    pathData:
      'M 26 156 V 14 M 18 26 L 26 14 L 34 26 M 14 148 H 206 M 194 140 L 206 148 L 194 156',
    defaultFill: 'none',
    defaultStroke: '#38bdf8',
    fillEnabled: false,
  },
];

export function instantiateStencilItem(
  stencil: SketchStencilDef,
  centerWorld: { x: number; y: number }
): SketchCanvasItem {
  return {
    id: crypto.randomUUID(),
    name: stencil.name,
    kind: 'path',
    x: Math.round(centerWorld.x - stencil.width / 2),
    y: Math.round(centerWorld.y - stencil.height / 2),
    width: stencil.width,
    height: stencil.height,
    rotation: 0,
    cornerRadius: 0,
    fillEnabled: stencil.fillEnabled,
    fillColor: stencil.defaultFill,
    fillOpacity: 1,
    fillMode: stencil.defaultGradient ? 'linear-gradient' : 'solid',
    gradient: stencil.defaultGradient ? { ...stencil.defaultGradient } : undefined,
    strokeEnabled: true,
    strokeColor: stencil.defaultStroke,
    strokeWidth: 2.2,
    dashStyle: 'solid',
    shadowEnabled: stencil.fillEnabled,
    shadowBlur: 14,
    shadowOffsetY: 5,
    shadowColor: 'rgba(0,0,0,0.22)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
    svgPathData: stencil.pathData,
    svgPathViewBox: { ...stencil.viewBox },
    svgFillRule: 'evenodd',
  };
}

/* ============================================================================
 * 4. 2D Vector Boolean Shape Operations (Union, Subtract, Intersect, Exclude)
 * Pure-TS Exact Edge-Split + Winding Filter + Contour Chaining
 * ========================================================================== */
export type BooleanShapeOp = 'union' | 'subtract' | 'intersect' | 'exclude';

interface Pt2 {
  x: number;
  y: number;
}

function rotateWorldPoint(p: Pt2, cx: number, cy: number, deg: number): Pt2 {
  if (!deg) return p;
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

function polygonSignedArea(poly: Pt2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a * 0.5;
}

function ensureCcw(poly: Pt2[]): Pt2[] {
  return polygonSignedArea(poly) < 0 ? [...poly].reverse() : poly;
}

function itemToPolygons(item: SketchCanvasItem): Pt2[][] | null {
  const cx = item.x + item.width / 2;
  const cy = item.y + item.height / 2;
  const rot = item.rotation || 0;

  if (item.kind === 'rect' || item.kind === 'artboard') {
    const r = Math.min(item.cornerRadius || 0, item.width / 2, item.height / 2);
    const pts: Pt2[] = [];
    if (r < 1) {
      pts.push(
        { x: item.x, y: item.y },
        { x: item.x + item.width, y: item.y },
        { x: item.x + item.width, y: item.y + item.height },
        { x: item.x, y: item.y + item.height }
      );
    } else {
      const segs = 8;
      const corners = [
        { cx: item.x + item.width - r, cy: item.y + r, a0: -Math.PI / 2, a1: 0 },
        { cx: item.x + item.width - r, cy: item.y + item.height - r, a0: 0, a1: Math.PI / 2 },
        { cx: item.x + r, cy: item.y + item.height - r, a0: Math.PI / 2, a1: Math.PI },
        { cx: item.x + r, cy: item.y + r, a0: Math.PI, a1: (3 * Math.PI) / 2 },
      ];
      for (const c of corners) {
        for (let i = 0; i <= segs; i++) {
          const a = c.a0 + ((c.a1 - c.a0) * i) / segs;
          pts.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
        }
      }
    }
    return [ensureCcw(pts.map((p) => rotateWorldPoint(p, cx, cy, rot)))];
  }

  if (item.kind === 'ellipse') {
    const segs = 64;
    const rx = item.width / 2;
    const ry = item.height / 2;
    const pts: Pt2[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(rotateWorldPoint({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry }, cx, cy, rot));
    }
    return [ensureCcw(pts)];
  }

  if (item.kind === 'star') {
    const spikes = item.starPoints || 5;
    const rx = item.width / 2;
    const ry = item.height / 2;
    const pts: Pt2[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (Math.PI / spikes) * i - Math.PI / 2;
      const radScale = i % 2 === 0 ? 1 : 0.44;
      pts.push(
        rotateWorldPoint(
          { x: cx + Math.cos(angle) * rx * radScale, y: cy + Math.sin(angle) * ry * radScale },
          cx,
          cy,
          rot
        )
      );
    }
    return [ensureCcw(pts)];
  }

  if (item.kind === 'path' && item.svgPathData) {
    // Parse polygon M/L/Z subpaths (e.g. previous boolean outputs & polygon stencils)
    const vbW = item.svgPathViewBox?.w || item.width || 1;
    const vbH = item.svgPathViewBox?.h || item.height || 1;
    const sx = item.width / vbW;
    const sy = item.height / vbH;

    const polys: Pt2[][] = [];
    let current: Pt2[] = [];
    const tokens = item.svgPathData.match(/[MLZmlz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    let cmd = '';
    let i = 0;
    while (i < tokens.length) {
      const tok = tokens[i];
      if (/^[MLZmlz]$/.test(tok)) {
        cmd = tok;
        i++;
        if (cmd === 'Z' || cmd === 'z') {
          if (current.length >= 3) polys.push(ensureCcw(current));
          current = [];
        }
        continue;
      }
      if ((cmd === 'M' || cmd === 'L') && i + 1 < tokens.length) {
        const px = parseFloat(tokens[i]);
        const py = parseFloat(tokens[i + 1]);
        i += 2;
        if (cmd === 'M' && current.length >= 3) {
          polys.push(ensureCcw(current));
          current = [];
        }
        current.push(rotateWorldPoint({ x: item.x + px * sx, y: item.y + py * sy }, cx, cy, rot));
        if (cmd === 'M') cmd = 'L';
      } else {
        i++;
      }
    }
    if (current.length >= 3) polys.push(ensureCcw(current));
    return polys.length > 0 ? polys : null;
  }

  return null;
}

function pointInPolyEvenOdd(pt: Pt2, polys: Pt2[][]): boolean {
  let inside = false;
  for (const poly of polys) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;
      const intersect =
        yi > pt.y !== yj > pt.y &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
  }
  return inside;
}

function segIntersectParams(a1: Pt2, a2: Pt2, b1: Pt2, b2: Pt2): { ta: number; tb: number } | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;
  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = b1.x - a1.x;
  const qpy = b1.y - a1.y;
  const ta = (qpx * dby - qpy * dbx) / denom;
  const tb = (qpx * day - qpy * dax) / denom;
  const eps = 1e-6;
  if (ta > eps && ta < 1 - eps && tb > eps && tb < 1 - eps) {
    return { ta, tb };
  }
  return null;
}

interface DirectedSeg {
  p1: Pt2;
  p2: Pt2;
}

function splitPolysAgainstOther(source: Pt2[][], other: Pt2[][]): DirectedSeg[] {
  const out: DirectedSeg[] = [];
  for (const poly of source) {
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a1 = poly[i];
      const a2 = poly[(i + 1) % n];
      const splits: number[] = [0, 1];

      for (const oPoly of other) {
        const m = oPoly.length;
        for (let j = 0; j < m; j++) {
          const hit = segIntersectParams(a1, a2, oPoly[j], oPoly[(j + 1) % m]);
          if (hit) splits.push(hit.ta);
        }
      }

      splits.sort((u, v) => u - v);
      for (let k = 0; k < splits.length - 1; k++) {
        const t0 = splits[k];
        const t1 = splits[k + 1];
        if (t1 - t0 < 1e-5) continue;
        out.push({
          p1: { x: a1.x + (a2.x - a1.x) * t0, y: a1.y + (a2.y - a1.y) * t0 },
          p2: { x: a1.x + (a2.x - a1.x) * t1, y: a1.y + (a2.y - a1.y) * t1 },
        });
      }
    }
  }
  return out;
}

function chainSegmentsToLoops(segments: DirectedSeg[]): Pt2[][] {
  const used = new Uint8Array(segments.length);
  const loops: Pt2[][] = [];
  const tol = 0.35;

  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain: Pt2[] = [segments[i].p1, segments[i].p2];

    for (let step = 0; step < segments.length; step++) {
      const head = chain[0];
      const tail = chain[chain.length - 1];
      if (chain.length > 2 && Math.hypot(tail.x - head.x, tail.y - head.y) <= tol) {
        chain.pop();
        break;
      }

      let bestIdx = -1;
      let bestDist = tol;
      for (let j = 0; j < segments.length; j++) {
        if (used[j]) continue;
        const d = Math.hypot(segments[j].p1.x - tail.x, segments[j].p1.y - tail.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = j;
        }
      }

      if (bestIdx < 0) break;
      used[bestIdx] = 1;
      chain.push(segments[bestIdx].p2);
    }

    if (chain.length >= 3) {
      loops.push(chain);
    }
  }

  return loops;
}

export function computeBooleanShapeOperation(
  itemA: SketchCanvasItem,
  itemB: SketchCanvasItem,
  op: BooleanShapeOp
): SketchCanvasItem | null {
  const rawA = itemToPolygons(itemA);
  const rawB = itemToPolygons(itemB);
  if (!rawA || !rawB) return null;

  // Tiny sub-pixel deterministic perturbation on B eliminates exact collinear overlap degeneracies
  const polysA = rawA;
  const polysB = rawB.map((poly) => poly.map((p) => ({ x: p.x + 0.0013, y: p.y + 0.0017 })));

  const segsA = splitPolysAgainstOther(polysA, polysB);
  const segsB = splitPolysAgainstOther(polysB, polysA);

  const kept: DirectedSeg[] = [];

  for (const s of segsA) {
    const mid = { x: (s.p1.x + s.p2.x) * 0.5, y: (s.p1.y + s.p2.y) * 0.5 };
    const inB = pointInPolyEvenOdd(mid, polysB);
    if (op === 'union' && !inB) kept.push(s);
    else if (op === 'intersect' && inB) kept.push(s);
    else if (op === 'subtract' && !inB) kept.push(s);
    else if (op === 'exclude') kept.push(inB ? { p1: s.p2, p2: s.p1 } : s);
  }

  for (const s of segsB) {
    const mid = { x: (s.p1.x + s.p2.x) * 0.5, y: (s.p1.y + s.p2.y) * 0.5 };
    const inA = pointInPolyEvenOdd(mid, polysA);
    if (op === 'union' && !inA) kept.push(s);
    else if (op === 'intersect' && inA) kept.push(s);
    else if (op === 'subtract' && inA) kept.push({ p1: s.p2, p2: s.p1 });
    else if (op === 'exclude') kept.push(inA ? { p1: s.p2, p2: s.p1 } : s);
  }

  const loops = chainSegmentsToLoops(kept);
  if (loops.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const loop of loops) {
    for (const pt of loop) {
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
    }
  }

  const width = Math.max(8, maxX - minX);
  const height = Math.max(8, maxY - minY);

  const pathData = loops
    .map(
      (loop) =>
        loop
          .map(
            (pt, idx) =>
              `${idx === 0 ? 'M' : 'L'} ${(pt.x - minX).toFixed(2)} ${(pt.y - minY).toFixed(2)}`
          )
          .join(' ') + ' Z'
    )
    .join(' ');

  const opLabel =
    op === 'union'
      ? 'Union'
      : op === 'subtract'
        ? 'Subtract'
        : op === 'intersect'
          ? 'Intersect'
          : 'Exclude';

  return {
    ...itemA,
    id: crypto.randomUUID(),
    name: `${opLabel} Shape`,
    kind: 'path',
    x: minX,
    y: minY,
    width,
    height,
    rotation: 0,
    cornerRadius: 0,
    svgPathData: pathData,
    svgPathViewBox: { w: width, h: height },
    svgFillRule: 'evenodd',
  };
}

/* ============================================================================
 * 5. Canvas Eyedropper Color Sampler (Reads Pixels from PDF Artboards / Images
 *    OR Exact Fill/Stroke Hex from Vector Shapes)
 * ========================================================================== */
function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

async function sampleImageDataUrlPixel(
  dataUrl: string,
  normX: number,
  normY: number
): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const px = Math.max(0, Math.min(img.width - 1, Math.floor(normX * img.width)));
        const py = Math.max(0, Math.min(img.height - 1, Math.floor(normY * img.height)));
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, px, py, 1, 1, 0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        resolve(rgbToHex(d[0], d[1], d[2]));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function sampleCanvasColorAtWorldPoint(
  items: SketchCanvasItem[],
  worldX: number,
  worldY: number,
  backdrop: string
): Promise<string> {
  // Search topmost visible item first
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (!it.visible) continue;
    if (
      worldX >= it.x &&
      worldX <= it.x + it.width &&
      worldY >= it.y &&
      worldY <= it.y + it.height
    ) {
      if ((it.kind === 'pdf-artboard' || it.kind === 'image') && it.imageDataUrl) {
        const nx = (worldX - it.x) / Math.max(1, it.width);
        const ny = (worldY - it.y) / Math.max(1, it.height);
        const pxHex = await sampleImageDataUrlPixel(it.imageDataUrl, nx, ny);
        if (pxHex) return pxHex;
      }
      if (it.fillEnabled) {
        if (it.fillMode && it.fillMode !== 'solid' && it.gradient) {
          const t = Math.max(0, Math.min(1, (worldX - it.x) / Math.max(1, it.width)));
          return t < 0.5 ? it.gradient.startColor : it.gradient.endColor;
        }
        return it.fillColor;
      }
      if (it.strokeEnabled) return it.strokeColor;
    }
  }

  return backdrop === 'sketch-light'
    ? '#f8fafc'
    : backdrop === 'warm-paper'
      ? '#fdf8f0'
      : backdrop === 'blueprint'
        ? '#0f172a'
        : '#18181b';
}
