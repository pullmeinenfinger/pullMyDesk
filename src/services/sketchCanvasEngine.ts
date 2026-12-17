import { PDFDocument } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  SketchBezierNode,
  SketchBoardDocument,
  SketchCanvasItem,
  SketchInkSample,
} from '../types/pdf';
import {
  buildGradientSvgDefXml,
  resolveConnectorGeometry,
  resolveItemSvgFillPaint,
} from './sketchProEngine';
import {
  buildImageMaskSvgPath,
  layoutLinkedTextStories,
  mmToPt,
  svgPreserveAspectForFit,
} from './sketchPublicationEngine';
import {
  CODE_LANGUAGE_OPTIONS,
  CODE_THEME_PALETTES,
  STICKY_NOTE_THEMES,
  formatEngineeringMathExpr,
  tokenizeCodeLine,
} from './sketchNotesEngine';

const IDB_NAME = 'localpdf_sketch_studio_v1';
const IDB_STORE = 'boards';
const FALLBACK_LS_KEY = 'localpdf_sketch_boards_fallback_v1';

/* ============================================================================
 * 1. Local IndexedDB Persistence (Supports High-DPI Multi-Page PDF Printouts)
 * ========================================================================== */
function openBoardsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB unavailable'));
  });
}

export async function loadAllSketchBoards(): Promise<SketchBoardDocument[]> {
  try {
    const db = await openBoardsDb();
    const list = await new Promise<SketchBoardDocument[]>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as SketchBoardDocument[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (list.length > 0) {
      return list.sort((a, b) => b.updatedAt - a.updatedAt);
    }
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SketchBoardDocument[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
  }

  const starter = createStarterSketchBoard();
  await saveSketchBoard(starter);
  return [starter];
}

export async function saveSketchBoard(board: SketchBoardDocument): Promise<void> {
  const stamped: SketchBoardDocument = { ...board, updatedAt: Date.now() };
  try {
    const db = await openBoardsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(stamped);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const existingRaw = localStorage.getItem(FALLBACK_LS_KEY);
      const existing: SketchBoardDocument[] = existingRaw ? JSON.parse(existingRaw) : [];
      const idx = existing.findIndex((b) => b.id === stamped.id);
      if (idx >= 0) existing[idx] = stamped;
      else existing.unshift(stamped);
      localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(existing));
    } catch {
      // ignore quota errors
    }
  }
}

export async function deleteSketchBoardById(boardId: string): Promise<void> {
  try {
    const db = await openBoardsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(boardId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export function createStarterSketchBoard(title = 'Design & PDF Printout Board'): SketchBoardDocument {
  const artboardId = crypto.randomUUID();
  const isLightTheme =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'light';
  return {
    id: crypto.randomUUID(),
    title,
    accentColor: '#6359b8',
    backdrop: isLightTheme ? 'sketch-light' : 'sketch-dark',
    viewport: { panX: 110, panY: 64, zoom: 0.78 },
    updatedAt: Date.now(),
    items: [
      {
        id: artboardId,
        name: 'Concept Artboard — 16:10',
        kind: 'artboard',
        x: 60,
        y: 60,
        width: 720,
        height: 460,
        rotation: 0,
        cornerRadius: 12,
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
        shadowColor: 'rgba(0,0,0,0.28)',
        opacity: 1,
        blendMode: 'normal',
        visible: true,
        locked: false,
      },
      {
        id: crypto.randomUUID(),
        name: 'Accent Card',
        kind: 'rect',
        x: 108,
        y: 112,
        width: 280,
        height: 126,
        rotation: 0,
        cornerRadius: 16,
        fillEnabled: true,
        fillColor: '#eff6ff',
        fillOpacity: 1,
        strokeEnabled: true,
        strokeColor: '#3b82f6',
        strokeWidth: 2,
        dashStyle: 'solid',
        shadowEnabled: true,
        shadowBlur: 16,
        shadowOffsetY: 6,
        shadowColor: 'rgba(59,130,246,0.18)',
        opacity: 1,
        blendMode: 'normal',
        visible: true,
        locked: false,
      },
      {
        id: crypto.randomUUID(),
        name: 'Title Heading',
        kind: 'text',
        x: 128,
        y: 138,
        width: 245,
        height: 80,
        rotation: 0,
        cornerRadius: 0,
        fillEnabled: true,
        fillColor: '#0f172a',
        fillOpacity: 1,
        strokeEnabled: false,
        strokeColor: '#0f172a',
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
        textContent: 'Sketch Infinite Studio\nAttach PDF Printouts & Ink Freely',
        fontSize: 18,
        fontFamily: 'Inter, sans-serif',
        fontWeight: '700',
      },
      {
        id: crypto.randomUUID(),
        name: 'Cubic Bezier Wave',
        kind: 'bezier',
        x: 110,
        y: 300,
        width: 580,
        height: 140,
        rotation: 0,
        cornerRadius: 0,
        fillEnabled: false,
        fillColor: '#8b5cf6',
        fillOpacity: 0.18,
        strokeEnabled: true,
        strokeColor: '#7c3aed',
        strokeWidth: 3.5,
        dashStyle: 'solid',
        shadowEnabled: false,
        shadowBlur: 0,
        shadowOffsetY: 0,
        shadowColor: 'rgba(0,0,0,0)',
        opacity: 1,
        blendMode: 'normal',
        visible: true,
        locked: false,
        bezierClosed: false,
        bezierNodes: [
          { x: 120, y: 390, cp1x: 120, cp1y: 390, cp2x: 230, cp2y: 260 },
          { x: 390, y: 370, cp1x: 290, cp1y: 460, cp2x: 490, cp2y: 280 },
          { x: 670, y: 345, cp1x: 575, cp1y: 415, cp2x: 670, cp2y: 345 },
        ],
      },
      {
        id: crypto.randomUUID(),
        name: 'Callout Connector',
        kind: 'arrow',
        x: 405,
        y: 175,
        width: 215,
        height: 45,
        rotation: 0,
        cornerRadius: 0,
        fillEnabled: false,
        fillColor: '#0ea5e9',
        fillOpacity: 1,
        strokeEnabled: true,
        strokeColor: '#0284c7',
        strokeWidth: 2.5,
        dashStyle: 'solid',
        shadowEnabled: false,
        shadowBlur: 0,
        shadowOffsetY: 0,
        shadowColor: 'rgba(0,0,0,0)',
        opacity: 1,
        blendMode: 'normal',
        visible: true,
        locked: false,
        arrowEnd: { x2: 620, y2: 210 },
      },
    ],
  };
}

/* ============================================================================
 * 2. High-DPI PDF Printout -> Movable 2D Artboards Generator
 * ========================================================================== */
export type PrintoutArrangement = 'horizontal' | 'grid-3' | 'vertical';

export async function renderPdfPagesAsSketchArtboards(
  pdfProxy: PDFDocumentProxy,
  fileName: string,
  pageIndices: number[],
  arrangement: PrintoutArrangement,
  origin: { x: number; y: number },
  onProgress?: (msg: string) => void
): Promise<SketchCanvasItem[]> {
  const created: SketchCanvasItem[] = [];
  const gap = 64;
  let cursorX = origin.x;
  let cursorY = origin.y;
  let rowMaxH = 0;
  const cleanStem = fileName.replace(/\.pdf$/i, '');

  for (let i = 0; i < pageIndices.length; i++) {
    const pageIdx = pageIndices[i];
    if (pageIdx < 0 || pageIdx >= pdfProxy.numPages) continue;
    onProgress?.(
      `Rendering crisp PDF printout page ${pageIdx + 1} (${i + 1} of ${pageIndices.length})…`
    );

    const page = await pdfProxy.getPage(pageIdx + 1);
    const vp1 = page.getViewport({ scale: 1 });
    // Render at 2.0x Retina resolution for crisp zoom-in pen ink annotation
    const vpHi = page.getViewport({ scale: 2.0 });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vpHi.width));
    canvas.height = Math.max(1, Math.floor(vpHi.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vpHi }).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', 0.91);
    const w = Math.round(vp1.width);
    const h = Math.round(vp1.height);

    let itemX = cursorX;
    let itemY = cursorY;

    if (arrangement === 'horizontal') {
      cursorX += w + gap;
    } else if (arrangement === 'vertical') {
      cursorY += h + gap;
    } else {
      // 3-column grid
      const col = i % 3;
      if (col === 0 && i > 0) {
        cursorX = origin.x;
        cursorY += rowMaxH + gap;
        rowMaxH = 0;
      }
      itemX = cursorX;
      itemY = cursorY;
      cursorX += w + gap;
      rowMaxH = Math.max(rowMaxH, h);
    }

    created.push({
      id: crypto.randomUUID(),
      name: `${cleanStem} — Page ${pageIdx + 1}`,
      kind: 'pdf-artboard',
      x: itemX,
      y: itemY,
      width: w,
      height: h,
      rotation: 0,
      cornerRadius: 4,
      fillEnabled: true,
      fillColor: '#ffffff',
      fillOpacity: 1,
      strokeEnabled: true,
      strokeColor: '#cbd5e1',
      strokeWidth: 1,
      dashStyle: 'solid',
      shadowEnabled: true,
      shadowBlur: 26,
      shadowOffsetY: 10,
      shadowColor: 'rgba(0,0,0,0.32)',
      opacity: 1,
      blendMode: 'normal',
      visible: true,
      locked: false,
      imageDataUrl: dataUrl,
      pdfSourceMeta: {
        fileName,
        pageNumber: pageIdx + 1,
      },
    });
  }

  return created;
}

/* ============================================================================
 * 3. Vector Geometry Builders (Cubic Bezier, Stars & Pressure Calligraphy Ink)
 * ========================================================================== */
export function buildBezierSvgPath(nodes: SketchBezierNode[], closed = false): string {
  if (!nodes || nodes.length === 0) return '';
  if (nodes.length === 1) {
    const p = nodes[0];
    return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${p.y.toFixed(1)}`;
  }

  const parts: string[] = [`M ${nodes[0].x.toFixed(2)} ${nodes[0].y.toFixed(2)}`];
  for (let i = 1; i < nodes.length; i++) {
    const prev = nodes[i - 1];
    const cur = nodes[i];
    parts.push(
      `C ${prev.cp2x.toFixed(2)} ${prev.cp2y.toFixed(2)}, ${cur.cp1x.toFixed(2)} ${cur.cp1y.toFixed(
        2
      )}, ${cur.x.toFixed(2)} ${cur.y.toFixed(2)}`
    );
  }
  if (closed && nodes.length > 2) {
    const last = nodes[nodes.length - 1];
    const first = nodes[0];
    parts.push(
      `C ${last.cp2x.toFixed(2)} ${last.cp2y.toFixed(2)}, ${first.cp1x.toFixed(
        2
      )} ${first.cp1y.toFixed(2)}, ${first.x.toFixed(2)} ${first.y.toFixed(2)} Z`
    );
  }
  return parts.join(' ');
}

export function computeBezierBounds(nodes: SketchBezierNode[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (!nodes.length) return { x: 0, y: 0, width: 10, height: 10 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x, n.cp1x, n.cp2x);
    minY = Math.min(minY, n.y, n.cp1y, n.cp2y);
    maxX = Math.max(maxX, n.x, n.cp1x, n.cp2x);
    maxY = Math.max(maxY, n.y, n.cp1y, n.cp2y);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(12, maxX - minX),
    height: Math.max(12, maxY - minY),
  };
}

export function buildStarPolygonPoints(
  x: number,
  y: number,
  width: number,
  height: number,
  pointsCount = 5
): string {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rxOuter = width / 2;
  const ryOuter = height / 2;
  const rxInner = rxOuter * 0.42;
  const ryInner = ryOuter * 0.42;
  const totalVerts = Math.max(3, pointsCount) * 2;
  const coords: string[] = [];

  for (let i = 0; i < totalVerts; i++) {
    const isOuter = i % 2 === 0;
    const angle = (i * Math.PI) / Math.max(3, pointsCount) - Math.PI / 2;
    const px = cx + Math.cos(angle) * (isOuter ? rxOuter : rxInner);
    const py = cy + Math.sin(angle) * (isOuter ? ryOuter : ryInner);
    coords.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }
  return coords.join(' ');
}

/**
 * Generates either a smooth quadratic center-spine stroke (for highlighters) OR a
 * variable-width pressure & nib-angle sensitive filled vector ribbon (`isRibbon = true`)
 * for Calligraphy, Technical Fineliner, and Marker brushes!
 */
export function buildStylusInkSvgPath(
  samples: SketchInkSample[],
  baseWidth: number,
  preset: 'fineliner' | 'calligraphy' | 'marker' | 'highlighter' = 'fineliner'
): { d: string; isRibbon: boolean } {
  if (!samples || samples.length === 0) return { d: '', isRibbon: false };

  if (samples.length < 3 || preset === 'highlighter') {
    if (samples.length === 1) {
      const p = samples[0];
      return {
        d: `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${(p.x + 0.5).toFixed(1)} ${p.y.toFixed(1)}`,
        isRibbon: false,
      };
    }
    const segs: string[] = [`M ${samples[0].x.toFixed(2)} ${samples[0].y.toFixed(2)}`];
    for (let i = 1; i < samples.length - 1; i++) {
      const midX = (samples[i].x + samples[i + 1].x) / 2;
      const midY = (samples[i].y + samples[i + 1].y) / 2;
      segs.push(
        `Q ${samples[i].x.toFixed(2)} ${samples[i].y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(
          2
        )}`
      );
    }
    const last = samples[samples.length - 1];
    segs.push(`L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`);
    return { d: segs.join(' '), isRibbon: false };
  }

  // Build left & right offset edges for variable-width calligraphy/stylus ribbon!
  const leftPts: string[] = [];
  const rightPts: string[] = [];
  const nibAngle = Math.PI / 5; // 36-degree classic fountain calligraphy nib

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

    const p = Math.max(0.15, Math.min(1.0, cur.pressure || 0.5));
    // Subtle start/end taper
    const endTaper =
      i === 0 || i === samples.length - 1
        ? 0.38
        : i === 1 || i === samples.length - 2
          ? 0.72
          : 1.0;

    let halfW = (baseWidth / 2) * endTaper;
    if (preset === 'calligraphy') {
      const strokeAngle = Math.atan2(dy, dx);
      const nibFactor = 0.28 + 0.72 * Math.abs(Math.sin(strokeAngle - nibAngle));
      halfW *= nibFactor * (0.55 + 0.9 * p);
    } else if (preset === 'marker') {
      halfW *= 0.6 + 0.85 * p;
    } else {
      // fineliner: crisp technical pen with gentle pressure response
      halfW *= 0.78 + 0.42 * p;
    }

    halfW = Math.max(0.45, halfW);
    leftPts.push(`${(cur.x + nx * halfW).toFixed(2)} ${(cur.y + ny * halfW).toFixed(2)}`);
    rightPts.push(`${(cur.x - nx * halfW).toFixed(2)} ${(cur.y - ny * halfW).toFixed(2)}`);
  }

  const d = `M ${leftPts[0]} L ${leftPts.slice(1).join(' L ')} L ${rightPts
    .reverse()
    .join(' L ')} Z`;
  return { d, isRibbon: true };
}

export function computeInkBounds(samples: SketchInkSample[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  if (!samples.length) return { x: 0, y: 0, width: 8, height: 8 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(8, maxX - minX),
    height: Math.max(8, maxY - minY),
  };
}

export function dashArrayForStyle(style: string, strokeWidth: number): string | undefined {
  if (style === 'dashed') return `${strokeWidth * 3.2} ${strokeWidth * 2}`;
  if (style === 'dotted') return `${strokeWidth} ${strokeWidth * 2}`;
  return undefined;
}

/* ============================================================================
 * 4. Standalone Vector SVG, Retina PNG & Multi-Artboard PDF Exporters
 * ========================================================================== */
function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function computeItemsWorldBounds(items: SketchCanvasItem[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const visible = items.filter((i) => i.visible);
  if (visible.length === 0) return { x: 0, y: 0, width: 800, height: 600 };

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const it of visible) {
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

export function exportSketchRegionToSvgString(
  items: SketchCanvasItem[],
  cropBox: { x: number; y: number; width: number; height: number },
  bgHex: string | null = '#ffffff'
): string {
  const defs: string[] = [
    `<marker id="sketch-arrowhead" markerWidth="10" markerHeight="8" refX="8.5" refY="4" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L10,4 L0,8 z" fill="context-stroke"/></marker>`,
    `<filter id="sketch-shadow" x="-15%" y="-15%" width="130%" height="135%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000000" flood-opacity="0.22"/></filter>`,
  ];

  const body: string[] = [];
  if (bgHex) {
    body.push(
      `<rect x="${cropBox.x}" y="${cropBox.y}" width="${cropBox.width}" height="${cropBox.height}" fill="${bgHex}"/>`
    );
  }

  const storyLayouts = layoutLinkedTextStories(items);

  for (const it of items) {
    if (!it.visible) continue;
    const gradDef = buildGradientSvgDefXml(it, 'exp-grad');
    if (gradDef) defs.push(gradDef);

    const cx = it.x + it.width / 2;
    const cy = it.y + it.height / 2;
    const rotAttr = it.rotation ? ` transform="rotate(${it.rotation} ${cx} ${cy})"` : '';
    const shadowAttr = it.shadowEnabled ? ` filter="url(#sketch-shadow)"` : '';
    const blendStyle = `opacity:${it.opacity};mix-blend-mode:${it.blendMode};`;
    const fillAttr = resolveItemSvgFillPaint(it, 'exp-grad');
    const fillOpAttr = it.fillEnabled ? ` fill-opacity="${it.fillOpacity}"` : '';
    const strokeAttr = it.strokeEnabled ? it.strokeColor : 'none';
    const swAttr = it.strokeEnabled ? ` stroke-width="${it.strokeWidth}"` : '';
    const dash = it.strokeEnabled ? dashArrayForStyle(it.dashStyle, it.strokeWidth) : undefined;
    const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';

    if (it.kind === 'artboard') {
      body.push(
        `<g style="${blendStyle}"${rotAttr}${shadowAttr}><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius}" fill="${fillAttr}"${fillOpAttr} stroke="${strokeAttr}"${swAttr}/></g>`
      );
    } else if (it.kind === 'pdf-artboard' || it.kind === 'image') {
      const maskShape = it.kind === 'image' ? it.imageMaskShape || 'rect' : 'rect';
      const maskPath = buildImageMaskSvgPath(
        it.x,
        it.y,
        it.width,
        it.height,
        maskShape,
        it.cornerRadius || 0
      );
      const clipId = `exp-clip-${it.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      defs.push(`<clipPath id="${clipId}"><path d="${maskPath}"/></clipPath>`);
      if (it.imageDataUrl) {
        const z = Math.max(1, Math.min(3, it.imageZoom || 1));
        const dw = it.width * z;
        const dh = it.height * z;
        const ox = ((it.imageOffsetX || 0) / 100) * ((dw - it.width) / 2 || it.width * 0.25);
        const oy = ((it.imageOffsetY || 0) / 100) * ((dh - it.height) / 2 || it.height * 0.25);
        const dx = it.x + (it.width - dw) / 2 - ox;
        const dy = it.y + (it.height - dh) / 2 - oy;
        const par = svgPreserveAspectForFit(it.kind === 'image' ? it.imageFit || 'fill' : 'fill');
        body.push(
          `<g style="${blendStyle}"${rotAttr}${shadowAttr}><path d="${maskPath}" fill="#ffffff"/><image href="${it.imageDataUrl}" x="${dx.toFixed(2)}" y="${dy.toFixed(2)}" width="${dw.toFixed(2)}" height="${dh.toFixed(2)}" preserveAspectRatio="${par}" clip-path="url(#${clipId})"/><path d="${maskPath}" fill="none" stroke="${strokeAttr}"${swAttr}${dashAttr}/></g>`
        );
      } else {
        const lbl = escapeXml((it.imagePlaceholderLabel || 'PHOTO FRAME').slice(0, 44));
        const lfs = Math.max(7, Math.min(11, it.width / 24)).toFixed(1);
        body.push(
          `<g style="${blendStyle}"${rotAttr}${shadowAttr}><path d="${maskPath}" fill="${it.fillColor || '#e2e8f0'}"/><g clip-path="url(#${clipId})"><line x1="${it.x}" y1="${it.y}" x2="${it.x + it.width}" y2="${it.y + it.height}" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="4 4"/><line x1="${it.x + it.width}" y1="${it.y}" x2="${it.x}" y2="${it.y + it.height}" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="4 4"/></g><text x="${cx}" y="${cy + 3}" text-anchor="middle" fill="#475569" font-family="Inter, sans-serif" font-size="${lfs}" font-weight="700">${lbl}</text><path d="${maskPath}" fill="none" stroke="${strokeAttr}"${swAttr}${dashAttr}/></g>`
        );
      }
    } else if (it.kind === 'excerpt' && it.excerptMeta) {
      const accent = it.excerptMeta.accentColor || '#38bdf8';
      const headerTxt = escapeXml(`PDF EXCERPT — Page ${it.excerptMeta.pageNumber}`);
      const quoteLines = (it.textContent || '').split('\n').slice(0, 7);
      const imgBlock = it.imageDataUrl
        ? `<image href="${it.imageDataUrl}" x="${it.x + 12}" y="${it.y + 36}" width="${Math.max(
            40,
            it.width - 24
          )}" height="${Math.max(40, it.height - 52)}" preserveAspectRatio="xMidYMid meet"/>`
        : quoteLines
            .map(
              (ln, idx) =>
                `<text x="${it.x + 14}" y="${it.y + 52 + idx * 18}" fill="#e2e8f0" font-family="Inter, sans-serif" font-size="12.5">${escapeXml(
                  ln.slice(0, 48)
                )}</text>`
            )
            .join('');
      body.push(
        `<g style="${blendStyle}"${rotAttr}${shadowAttr}><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius}" fill="#0f172a" stroke="${accent}" stroke-width="2"/><rect x="${it.x}" y="${it.y}" width="${it.width}" height="28" rx="${it.cornerRadius}" fill="${accent}" fill-opacity="0.22"/><text x="${it.x + 12}" y="${it.y + 18}" fill="#e0f2fe" font-family="Inter, sans-serif" font-size="11" font-weight="700">${headerTxt}</text>${imgBlock}</g>`
      );
    } else if (it.kind === 'path' && it.svgPathData) {
      const vbW = it.svgPathViewBox?.w || it.width || 1;
      const vbH = it.svgPathViewBox?.h || it.height || 1;
      const sx = it.width / vbW;
      const sy = it.height / vbH;
      const fillRule = it.svgFillRule ? ` fill-rule="${it.svgFillRule}"` : '';
      body.push(
        `<g style="${blendStyle}"${rotAttr}${shadowAttr}><g transform="translate(${it.x} ${it.y}) scale(${sx.toFixed(
          4
        )} ${sy.toFixed(4)})"><path d="${it.svgPathData}" fill="${fillAttr}"${fillOpAttr}${fillRule} stroke="${strokeAttr}" stroke-width="${
          it.strokeEnabled ? (it.strokeWidth / Math.max(0.2, (sx + sy) / 2)).toFixed(2) : 0
        }"${dashAttr} stroke-linejoin="round" stroke-linecap="round"/></g></g>`
      );
    } else if (it.kind === 'rect') {
      body.push(
        `<rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius}" fill="${fillAttr}"${fillOpAttr} stroke="${strokeAttr}"${swAttr}${dashAttr} style="${blendStyle}"${rotAttr}${shadowAttr}/>`
      );
    } else if (it.kind === 'ellipse') {
      body.push(
        `<ellipse cx="${cx}" cy="${cy}" rx="${it.width / 2}" ry="${it.height / 2}" fill="${fillAttr}"${fillOpAttr} stroke="${strokeAttr}"${swAttr}${dashAttr} style="${blendStyle}"${rotAttr}${shadowAttr}/>`
      );
    } else if (it.kind === 'star') {
      const pts = buildStarPolygonPoints(it.x, it.y, it.width, it.height, it.starPoints || 5);
      body.push(
        `<polygon points="${pts}" fill="${fillAttr}"${fillOpAttr} stroke="${strokeAttr}"${swAttr}${dashAttr} stroke-linejoin="round" style="${blendStyle}"${rotAttr}${shadowAttr}/>`
      );
    } else if (it.kind === 'arrow') {
      const geom = resolveConnectorGeometry(it, items);
      const labelXml = it.connectorLabel
        ? `<rect x="${geom.midX - 42}" y="${geom.midY - 11}" width="84" height="22" rx="11" fill="#0f172a" stroke="${it.strokeColor}" stroke-width="1.2"/><text x="${geom.midX}" y="${geom.midY + 4}" text-anchor="middle" fill="#f8fafc" font-family="Inter, sans-serif" font-size="11" font-weight="600">${escapeXml(
            it.connectorLabel
          )}</text>`
        : '';
      body.push(
        `<g style="${blendStyle}"><path d="${geom.pathD}" fill="none" stroke="${it.strokeColor}" stroke-width="${it.strokeWidth}"${dashAttr} stroke-linecap="round" marker-end="url(#sketch-arrowhead)"/>${labelXml}</g>`
      );
    } else if (it.kind === 'bezier' && it.bezierNodes) {
      const d = buildBezierSvgPath(it.bezierNodes, it.bezierClosed);
      body.push(
        `<path d="${d}" fill="${it.bezierClosed && it.fillEnabled ? fillAttr : 'none'}"${fillOpAttr} stroke="${strokeAttr}"${swAttr}${dashAttr} stroke-linecap="round" stroke-linejoin="round" style="${blendStyle}"${rotAttr}${shadowAttr}/>`
      );
    } else if (it.kind === 'ink' && it.inkPoints) {
      const { d, isRibbon } = buildStylusInkSvgPath(
        it.inkPoints,
        it.strokeWidth,
        it.brushPreset || 'fineliner'
      );
      if (isRibbon) {
        body.push(
          `<path d="${d}" fill="${it.strokeColor}" stroke="none" style="${blendStyle}"/>`
        );
      } else {
        body.push(
          `<path d="${d}" fill="none" stroke="${it.strokeColor}" stroke-width="${it.strokeWidth}" stroke-linecap="round" stroke-linejoin="round" style="${blendStyle}"/>`
        );
      }
    } else if (it.kind === 'text') {
      const layout = storyLayouts.get(it.id);
      const head = items.find((x) => x.id === (layout?.storyHeadId || it.id)) || it;
      const fs = head.fontSize || 18;
      const fam = escapeXml(head.fontFamily || 'Inter, sans-serif');
      const fw = head.fontWeight || '600';
      const fstyle = head.fontStyle === 'italic' ? ' font-style="italic"' : '';
      const ls = head.letterSpacing ? ` letter-spacing="${head.letterSpacing}"` : '';
      const parts: string[] = [];
      if (it.frameBgEnabled || (it.strokeEnabled && it.strokeWidth > 0)) {
        const bgF = it.frameBgEnabled ? it.frameBgColor || '#f1f5f9' : 'none';
        parts.push(
          `<rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 0}" fill="${bgF}" stroke="${strokeAttr}"${swAttr}${dashAttr}/>`
        );
      }
      if (layout?.dropCap) {
        const dc = layout.dropCap;
        parts.push(
          `<text x="${dc.x.toFixed(2)}" y="${dc.y.toFixed(2)}" fill="${dc.color}" font-family="${fam}" font-size="${dc.fontSize.toFixed(2)}" font-weight="700">${escapeXml(dc.char)}</text>`
        );
      }
      if (layout && layout.lines.length > 0) {
        for (const ln of layout.lines) {
          const anchor =
            ln.align === 'center' ? 'middle' : ln.align === 'right' ? 'end' : 'start';
          const lx =
            ln.align === 'center'
              ? ln.x + ln.slotWidth / 2
              : ln.align === 'right'
                ? ln.x + ln.slotWidth
                : ln.x;
          const ws =
            ln.justifyWordExtra > 0.02
              ? ` word-spacing="${ln.justifyWordExtra.toFixed(2)}"`
              : '';
          parts.push(
            `<text x="${lx.toFixed(2)}" y="${ln.y.toFixed(2)}" text-anchor="${anchor}" fill="${head.fillColor}" font-family="${fam}" font-size="${fs}" font-weight="${fw}"${fstyle}${ls}${ws}>${escapeXml(ln.text)}</text>`
          );
        }
      }
      if (parts.length > 0) {
        body.push(`<g style="${blendStyle}"${rotAttr}>${parts.join('')}</g>`);
      }
    } else if (it.kind === 'sticky-note') {
      const th = STICKY_NOTE_THEMES[it.stickyColor || 'butter'] || STICKY_NOTE_THEMES.butter;
      const fs = Math.max(9, it.fontSize || 13);
      const lh = Math.round(fs * (it.lineHeight || 1.45));
      const clipId = `exp-note-${it.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      defs.push(
        `<clipPath id="${clipId}"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}"/></clipPath>`
      );
      const maxChars = Math.max(12, Math.floor((it.width - 28) / (fs * 0.56)));
      const wrapped: string[] = [];
      for (const rawPara of (it.textContent || '').split(/\r?\n/)) {
        if (!rawPara.trim()) {
          wrapped.push('');
          continue;
        }
        const words = rawPara.split(/\s+/);
        let cur = '';
        for (const w of words) {
          if (!cur) cur = w;
          else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
          else {
            wrapped.push(cur);
            cur = w;
          }
        }
        if (cur) wrapped.push(cur);
      }
      const textXml = wrapped
        .slice(0, Math.max(1, Math.floor((it.height - 44) / lh)))
        .map(
          (ln, idx) =>
            `<text x="${it.x + 14}" y="${it.y + 46 + idx * lh}" fill="${th.ink}" font-family="Inter, sans-serif" font-size="${fs}">${escapeXml(ln)}</text>`
        )
        .join('');
      body.push(
        `<g style="${blendStyle}"${rotAttr}${shadowAttr}><g clip-path="url(#${clipId})"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="${th.bg}"/><rect x="${it.x}" y="${it.y}" width="${it.width}" height="28" fill="${th.headerBg}"/><text x="${it.x + 12}" y="${it.y + 18}" fill="${th.ink}" font-family="Inter, sans-serif" font-size="11" font-weight="700">${escapeXml(it.noteTitle || 'Sticky Note')}</text>${textXml}</g><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="none" stroke="${th.border}" stroke-width="1.3"/></g>`
      );
    } else if (it.kind === 'code-block') {
      const pal = CODE_THEME_PALETTES[it.codeTheme || 'dark'];
      const lang = it.codeLanguage || 'python';
      const langOpt = CODE_LANGUAGE_OPTIONS.find((l) => l.id === lang);
      const fs = Math.max(9, it.fontSize || 12);
      const lh = Math.round(fs * (it.lineHeight || 1.52));
      const showNums = it.codeShowLineNumbers !== false;
      const gutterW = showNums ? Math.max(26, Math.round(fs * 2.5)) : 12;
      const clipId = `exp-code-${it.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      defs.push(
        `<clipPath id="${clipId}"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}"/></clipPath>`
      );
      const rawLines = (it.textContent || '').split(/\r?\n/);
      const maxRows = Math.max(1, Math.floor((it.height - 40) / lh));
      const linesXml = rawLines
        .slice(0, maxRows)
        .map((rawLine, idx) => {
          const ly = it.y + 46 + idx * lh;
          const numXml = showNums
            ? `<text x="${it.x + gutterW - 8}" y="${ly}" text-anchor="end" fill="${pal.lineNum}" font-family="Consolas, monospace" font-size="${Math.max(8.5, fs - 1)}">${idx + 1}</text>`
            : '';
          const toks = tokenizeCodeLine(rawLine, lang);
          const tspans = toks
            .map(
              (tk) =>
                `<tspan fill="${pal.tokens[tk.kind]}">${escapeXml(tk.text)}</tspan>`
            )
            .join('');
          return `${numXml}<text x="${it.x + gutterW + 6}" y="${ly}" xml:space="preserve" font-family="Consolas, monospace" font-size="${fs}">${tspans}</text>`;
        })
        .join('');
      const badgeLabel = escapeXml(langOpt?.shortLabel || lang.toUpperCase());
      body.push(
        `<g style="${blendStyle}"${rotAttr}${shadowAttr}><g clip-path="url(#${clipId})"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="${pal.bg}"/><rect x="${it.x}" y="${it.y}" width="${it.width}" height="30" fill="${pal.headerBg}"/><rect x="${it.x + 10}" y="${it.y + 7}" width="36" height="16" rx="4" fill="${pal.badgeBg}"/><text x="${it.x + 28}" y="${it.y + 18.5}" text-anchor="middle" fill="${pal.badgeText}" font-family="Consolas, monospace" font-size="9.5" font-weight="700">${badgeLabel}</text><text x="${it.x + 54}" y="${it.y + 19}" fill="${pal.headerText}" font-family="Inter, sans-serif" font-size="11" font-weight="600">${escapeXml(it.noteTitle || 'snippet')}</text>${linesXml}</g><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="none" stroke="${pal.border}" stroke-width="1.3"/></g>`
      );
    } else if (it.kind === 'checklist') {
      const th = STICKY_NOTE_THEMES[it.stickyColor || 'sky'] || STICKY_NOTE_THEMES.sky;
      const entries = it.checklistItems || [];
      const doneCnt = entries.filter((e) => e.checked).length;
      const fs = Math.max(9.5, it.fontSize || 12.5);
      const rowH = Math.max(24, Math.round(fs * 2.1));
      const clipId = `exp-chk-${it.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      defs.push(
        `<clipPath id="${clipId}"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}"/></clipPath>`
      );
      const maxRows = Math.max(1, Math.floor((it.height - 42) / rowH));
      const rowsXml = entries
        .slice(0, maxRows)
        .map((entry, idx) => {
          const ry = it.y + 42 + idx * rowH;
          const bx = it.x + 14;
          const by = ry - 10;
          const boxFill = entry.checked ? th.border : '#ffffff';
          const checkSvg = entry.checked
            ? `<path d="M ${bx + 3} ${by + 7.5} L ${bx + 6} ${by + 10.5} L ${bx + 11.5} ${by + 4}" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`
            : '';
          const strike = entry.checked ? ' text-decoration="line-through" opacity="0.58"' : '';
          return `<rect x="${bx}" y="${by}" width="14" height="14" rx="3.5" fill="${boxFill}" stroke="${th.border}" stroke-width="1.4"/>${checkSvg}<text x="${bx + 22}" y="${ry + 1}" fill="#1e293b" font-family="Inter, sans-serif" font-size="${fs}"${strike}>${escapeXml(entry.text.slice(0, 56))}</text>`;
        })
        .join('');
      body.push(
        `<g style="${blendStyle}"${rotAttr}${shadowAttr}><g clip-path="url(#${clipId})"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="#ffffff"/><rect x="${it.x}" y="${it.y}" width="${it.width}" height="30" fill="${th.headerBg}"/><text x="${it.x + 12}" y="${it.y + 19}" fill="${th.ink}" font-family="Inter, sans-serif" font-size="11.5" font-weight="700">${escapeXml(it.noteTitle || 'Checklist')}</text><text x="${it.x + it.width - 12}" y="${it.y + 19}" text-anchor="end" fill="${th.ink}" font-family="Inter, sans-serif" font-size="10.5" font-weight="700">${doneCnt}/${entries.length}</text>${rowsXml}</g><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="none" stroke="${th.border}" stroke-width="1.3"/></g>`
      );
    } else if (it.kind === 'math-block') {
      const th = STICKY_NOTE_THEMES[it.stickyColor || 'lavender'] || STICKY_NOTE_THEMES.lavender;
      const formatted = formatEngineeringMathExpr(it.mathExpr || it.textContent || '');
      const fs = Math.max(11, it.fontSize || 18);
      const clipId = `exp-math-${it.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      defs.push(
        `<clipPath id="${clipId}"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}"/></clipPath>`
      );
      const eqLines = formatted.split(/\r?\n/).slice(0, 3);
      const eqStartY = it.y + 30 + Math.max(24, (it.height - 50) / 2 - ((eqLines.length - 1) * fs * 1.25) / 2);
      const eqXml = eqLines
        .map(
          (ln, idx) =>
            `<text x="${it.x + it.width / 2}" y="${eqStartY + idx * fs * 1.28}" text-anchor="middle" fill="${th.ink}" font-family="Georgia, Cambria Math, serif" font-size="${fs}" font-weight="600">${escapeXml(ln)}</text>`
        )
        .join('');
      const captionXml = it.mathCaption
        ? `<text x="${it.x + it.width / 2}" y="${it.y + it.height - 10}" text-anchor="middle" fill="${th.ink}" opacity="0.72" font-family="Inter, sans-serif" font-size="10.5">${escapeXml(it.mathCaption.slice(0, 72))}</text>`
        : '';
      body.push(
        `<g style="${blendStyle}"${rotAttr}${shadowAttr}><g clip-path="url(#${clipId})"><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="${th.bg}"/><rect x="${it.x}" y="${it.y}" width="${it.width}" height="24" fill="${th.headerBg}"/><text x="${it.x + 12}" y="${it.y + 16}" fill="${th.ink}" font-family="Inter, sans-serif" font-size="10.5" font-weight="700">∑  ${escapeXml(it.noteTitle || 'Formula')}</text>${eqXml}${captionXml}</g><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 8}" fill="none" stroke="${th.border}" stroke-width="1.3"/></g>`
      );
    } else if (it.kind === 'section-frame') {
      const th = STICKY_NOTE_THEMES[it.sectionColor || 'sky'] || STICKY_NOTE_THEMES.sky;
      const tag = it.sectionTag || it.name || 'Section';
      const pillW = Math.min(Math.max(88, tag.length * 7.2 + 28), Math.max(88, it.width - 16));
      body.push(
        `<g style="${blendStyle}"${rotAttr}><rect x="${it.x}" y="${it.y}" width="${it.width}" height="${it.height}" rx="${it.cornerRadius || 12}" fill="${th.bg}" fill-opacity="${it.fillOpacity ?? 0.34}" stroke="${th.border}" stroke-width="${it.strokeWidth || 1.8}"${dashAttr}/><rect x="${it.x + 10}" y="${it.y - 12}" width="${pillW.toFixed(1)}" height="24" rx="7" fill="${th.headerBg}" stroke="${th.border}" stroke-width="1.3"/><text x="${it.x + 22}" y="${it.y + 4}" fill="${th.ink}" font-family="Inter, sans-serif" font-size="11.5" font-weight="700">${escapeXml(tag.slice(0, 44))}</text></g>`
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${cropBox.x} ${cropBox.y} ${cropBox.width} ${cropBox.height}" width="${cropBox.width}" height="${cropBox.height}"><defs>${defs.join(
    ''
  )}</defs>${body.join('')}</svg>`;
}

export async function renderSvgRegionToPngBytes(
  svgString: string,
  width: number,
  height: number,
  scale = 2
): Promise<{ pngBytes: Uint8Array; jpgBytes: Uint8Array }> {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize Sketch SVG slice'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.min(4096, Math.round(width * scale)));
    canvas.height = Math.max(1, Math.min(4096, Math.round(height * scale)));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const decodeDataUrl = (dUrl: string) => {
      const b64 = dUrl.split(',')[1] || '';
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    };

    return {
      pngBytes: decodeDataUrl(canvas.toDataURL('image/png')),
      jpgBytes: decodeDataUrl(canvas.toDataURL('image/jpeg', 0.92)),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Exports the Sketch Infinite Board to a PDF:
 * - `'artboards-pages'`: Each Artboard / PDF Printout Artboard (sorted in reading order) becomes a crisp page
 *   containing all vector illustrations, Bezier paths, arrows, and stylus ink drawn over it!
 * - `'single-poster'`: Exports the entire 2D freeform composition onto one large architectural sheet.
 */
export async function exportSketchBoardToPdfBytes(
  board: SketchBoardDocument,
  mode: 'artboards-pages' | 'single-poster',
  opts?: { dpi?: number; includeBleed?: boolean }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setProducer('pullMyDesk — Sketch 2D Infinite Canvas');
  const dpi = Math.max(72, Math.min(600, Math.round(opts?.dpi ?? 160)));
  const rasterScale = Math.max(1, Math.min(6, dpi / 72));
  const includeBleed = opts?.includeBleed ?? true;

  const artboards = board.items
    .filter((i) => i.visible && (i.kind === 'pdf-artboard' || i.kind === 'artboard'))
    .sort((a, b) => (Math.abs(a.y - b.y) > 80 ? a.y - b.y : a.x - b.x));

  if (mode === 'artboards-pages' && artboards.length > 0) {
    for (const ab of artboards) {
      const bleedPt =
        includeBleed && ab.kind === 'artboard' && ab.artboardGuides?.bleedMm
          ? Math.max(0, mmToPt(ab.artboardGuides.bleedMm))
          : 0;
      const crop = {
        x: ab.x - bleedPt,
        y: ab.y - bleedPt,
        width: ab.width + bleedPt * 2,
        height: ab.height + bleedPt * 2,
      };
      // Render this artboard slice (without outer artboard drop shadow so page edges are clean)
      const sliceItems = board.items.map((it) =>
        it.id === ab.id
          ? { ...it, shadowEnabled: false, cornerRadius: 0, strokeEnabled: false }
          : it
      );
      const bgHex = ab.kind === 'artboard' && ab.fillEnabled ? ab.fillColor || '#ffffff' : '#ffffff';
      const svg = exportSketchRegionToSvgString(sliceItems, crop, bgHex);
      const { jpgBytes } = await renderSvgRegionToPngBytes(svg, crop.width, crop.height, rasterScale);
      const embedded = await doc.embedJpg(jpgBytes);
      const page = doc.addPage([crop.width, crop.height]);
      page.setMediaBox(0, 0, crop.width, crop.height);
      page.setBleedBox(0, 0, crop.width, crop.height);
      page.setTrimBox(bleedPt, bleedPt, ab.width, ab.height);
      page.drawImage(embedded, { x: 0, y: 0, width: crop.width, height: crop.height });
    }
    return doc.save({ useObjectStreams: true });
  }

  // Single large-format 2D infinite board poster export
  const bounds = computeItemsWorldBounds(board.items);
  const pad = 48;
  const posterBox = {
    x: bounds.x - pad,
    y: bounds.y - pad,
    width: bounds.width + pad * 2,
    height: bounds.height + pad * 2,
  };
  const bg =
    board.backdrop === 'sketch-dark'
      ? '#18181b'
      : board.backdrop === 'blueprint'
        ? '#0f172a'
        : board.backdrop === 'warm-paper'
          ? '#fdf8f0'
          : board.backdrop === 'eng-grid'
            ? '#f7f9fc'
            : '#f8fafc';
  const svg = exportSketchRegionToSvgString(board.items, posterBox, bg);
  const { jpgBytes } = await renderSvgRegionToPngBytes(
    svg,
    posterBox.width,
    posterBox.height,
    rasterScale
  );
  const embedded = await doc.embedJpg(jpgBytes);
  const page = doc.addPage([posterBox.width, posterBox.height]);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: posterBox.width,
    height: posterBox.height,
  });
  return doc.save({ useObjectStreams: true });
}
