import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type {
  BlueprintMeasurementItem,
  CountCategoryDef,
  MeasurementPoint,
  MeasurementUnit,
  PageMeta,
  PageScaleCalibration,
} from '../types/pdf';
import { buildDeflatedZipArchive } from './batchEngine';

/* ============================================================================
 * Phase 16 — Engineering & Blueprint Calibrated Measurement Engine
 * 100% Local-First (Exact PDF 72pt/in Geometry, Shoelace Area, CSV/XLSX & Vector Burn-In)
 * ========================================================================== */

export const METERS_PER_UNIT: Record<MeasurementUnit, number> = {
  m: 1,
  cm: 0.01,
  mm: 0.001,
  ft: 0.3048,
  in: 0.0254,
};

export const AREA_UNIT_LABEL: Record<MeasurementUnit, string> = {
  m: 'm²',
  cm: 'cm²',
  mm: 'mm²',
  ft: 'sq ft',
  in: 'sq in',
};

export const AREA_UNIT_ASCII: Record<MeasurementUnit, string> = {
  m: 'm2',
  cm: 'cm2',
  mm: 'mm2',
  ft: 'sq ft',
  in: 'sq in',
};

export interface ScalePresetDef {
  id: string;
  label: string;
  unit: MeasurementUnit;
  unitsPerPoint: number;
  group: 'Metric' | 'Imperial';
}

// 1 PDF point = 1/72 inch = 25.4/72 mm = 0.0254/72 m
const MM_PER_PT = 25.4 / 72;
const CM_PER_PT = 2.54 / 72;
const M_PER_PT = 0.0254 / 72;

export const SCALE_PRESETS: ScalePresetDef[] = [
  { id: '1:100', label: '1:100 (Metric Floorplan)', unit: 'm', unitsPerPoint: M_PER_PT * 100, group: 'Metric' },
  { id: '1:50', label: '1:50 (Interior / Room Detail)', unit: 'm', unitsPerPoint: M_PER_PT * 50, group: 'Metric' },
  { id: '1:200', label: '1:200 (Site Plan)', unit: 'm', unitsPerPoint: M_PER_PT * 200, group: 'Metric' },
  { id: '1:500', label: '1:500 (Master Site)', unit: 'm', unitsPerPoint: M_PER_PT * 500, group: 'Metric' },
  { id: '1:20', label: '1:20 (Millwork / Elevation)', unit: 'cm', unitsPerPoint: CM_PER_PT * 20, group: 'Metric' },
  { id: '1:1-mm', label: '1:1 (True Paper mm)', unit: 'mm', unitsPerPoint: MM_PER_PT, group: 'Metric' },
  { id: '1/4-in', label: '1/4" = 1\'-0" (1:48 Arch)', unit: 'ft', unitsPerPoint: 1 / 18, group: 'Imperial' },
  { id: '1/8-in', label: '1/8" = 1\'-0" (1:96 Arch)', unit: 'ft', unitsPerPoint: 1 / 9, group: 'Imperial' },
  { id: '1/2-in', label: '1/2" = 1\'-0" (1:24 Arch)', unit: 'ft', unitsPerPoint: 1 / 36, group: 'Imperial' },
  { id: '1in-10ft', label: '1" = 10\'-0" (Civil)', unit: 'ft', unitsPerPoint: 10 / 72, group: 'Imperial' },
  { id: '1:1-in', label: '1:1 (True Paper in)', unit: 'in', unitsPerPoint: 1 / 72, group: 'Imperial' },
];

export const DEFAULT_PAGE_CALIBRATION: PageScaleCalibration = {
  unit: 'm',
  unitsPerPoint: M_PER_PT * 100,
  label: '1:100 (Metric Floorplan)',
  isCustomCalibrated: false,
};

export const DEFAULT_COUNT_CATEGORIES: CountCategoryDef[] = [
  { id: 'cat-outlets', name: 'Outlets', colorHex: '#f59e0b' },
  { id: 'cat-lights', name: 'Lights', colorHex: '#eab308' },
  { id: 'cat-doors', name: 'Doors', colorHex: '#3b82f6' },
  { id: 'cat-windows', name: 'Windows', colorHex: '#06b6d4' },
  { id: 'cat-sprinklers', name: 'Fire / HVAC', colorHex: '#ef4444' },
  { id: 'cat-fixtures', name: 'Fixtures', colorHex: '#10b981' },
];

export function convertCalibrationUnit(
  cal: PageScaleCalibration,
  nextUnit: MeasurementUnit
): PageScaleCalibration {
  if (cal.unit === nextUnit) return cal;
  const factor = METERS_PER_UNIT[cal.unit] / METERS_PER_UNIT[nextUnit];
  return {
    ...cal,
    unit: nextUnit,
    unitsPerPoint: cal.unitsPerPoint * factor,
  };
}

export function createCalibrationFromTwoPoints(
  p1: MeasurementPoint,
  p2: MeasurementPoint,
  knownRealLength: number,
  unit: MeasurementUnit,
  pageWidthPt: number,
  pageHeightPt: number
): PageScaleCalibration {
  const dxPt = ((p2.xPercent - p1.xPercent) / 100) * pageWidthPt;
  const dyPt = ((p2.yPercent - p1.yPercent) / 100) * pageHeightPt;
  const distPt = Math.max(0.5, Math.hypot(dxPt, dyPt));
  const cleanVal = Math.max(0.0001, knownRealLength);
  return {
    unit,
    unitsPerPoint: cleanVal / distPt,
    label: `Calibrated (${formatLength(cleanVal, unit)})`,
    isCustomCalibrated: true,
    refLine: [p1, p2],
    refKnownValue: cleanVal,
  };
}

/* ============================================================================
 * Geometry, Snapping & Formatting Helpers
 * ========================================================================== */
export function pointPercentToPt(
  p: MeasurementPoint,
  pageWidthPt: number,
  pageHeightPt: number
): { x: number; y: number } {
  return {
    x: (p.xPercent / 100) * pageWidthPt,
    y: (p.yPercent / 100) * pageHeightPt,
  };
}

export function snapPointOrtho(
  anchor: MeasurementPoint,
  cursor: MeasurementPoint,
  pageWidthPt: number,
  pageHeightPt: number
): MeasurementPoint {
  const aPt = pointPercentToPt(anchor, pageWidthPt, pageHeightPt);
  const cPt = pointPercentToPt(cursor, pageWidthPt, pageHeightPt);
  const dx = cPt.x - aPt.x;
  const dy = cPt.y - aPt.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5) return cursor;

  // Snap to nearest 45-degree angle (0, 45, 90, 135, 180, ...)
  const angleRad = Math.atan2(dy, dx);
  const snappedAngle = Math.round(angleRad / (Math.PI / 4)) * (Math.PI / 4);
  const sx = aPt.x + Math.cos(snappedAngle) * dist;
  const sy = aPt.y + Math.sin(snappedAngle) * dist;

  return {
    xPercent: Math.max(0, Math.min(100, (sx / pageWidthPt) * 100)),
    yPercent: Math.max(0, Math.min(100, (sy / pageHeightPt) * 100)),
  };
}

export function formatLength(value: number, unit: MeasurementUnit): string {
  const decimals = unit === 'mm' ? 1 : unit === 'cm' ? 1 : 2;
  return `${value.toFixed(decimals)} ${unit}`;
}

export function formatArea(value: number, unit: MeasurementUnit, ascii = false): string {
  const decimals = unit === 'mm' ? 0 : unit === 'cm' ? 1 : 2;
  const uLabel = ascii ? AREA_UNIT_ASCII[unit] : AREA_UNIT_LABEL[unit];
  return `${value.toFixed(decimals)} ${uLabel}`;
}

export interface ComputedMeasurementMetrics {
  primaryValue: number;
  primaryUnit: string;
  primaryFormatted: string;
  primaryFormattedAscii: string;
  secondaryValue?: number;
  secondaryUnit?: string;
  secondaryFormatted?: string;
  segmentLengths?: number[];
  centroidPercent: MeasurementPoint;
}

export function computeMeasurementMetrics(
  item: BlueprintMeasurementItem,
  cal: PageScaleCalibration,
  pageWidthPt: number,
  pageHeightPt: number
): ComputedMeasurementMetrics {
  const pts = item.points.map((p) => pointPercentToPt(p, pageWidthPt, pageHeightPt));

  if (item.kind === 'distance' && pts.length >= 2) {
    const distPt = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const len = distPt * cal.unitsPerPoint;
    return {
      primaryValue: len,
      primaryUnit: cal.unit,
      primaryFormatted: formatLength(len, cal.unit),
      primaryFormattedAscii: formatLength(len, cal.unit),
      centroidPercent: {
        xPercent: (item.points[0].xPercent + item.points[1].xPercent) / 2,
        yPercent: (item.points[0].yPercent + item.points[1].yPercent) / 2,
      },
    };
  }

  if (item.kind === 'perimeter' && pts.length >= 2) {
    let totalPt = 0;
    const segs: number[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const segPt = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      totalPt += segPt;
      segs.push(segPt * cal.unitsPerPoint);
    }
    const totalLen = totalPt * cal.unitsPerPoint;
    const mid = item.points[Math.floor(item.points.length / 2)];
    return {
      primaryValue: totalLen,
      primaryUnit: cal.unit,
      primaryFormatted: formatLength(totalLen, cal.unit),
      primaryFormattedAscii: formatLength(totalLen, cal.unit),
      segmentLengths: segs,
      centroidPercent: mid,
    };
  }

  if (item.kind === 'area' && pts.length >= 3) {
    let signedArea2 = 0;
    let cxAcc = 0;
    let cyAcc = 0;
    let perimPt = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const cross = a.x * b.y - b.x * a.y;
      signedArea2 += cross;
      cxAcc += (a.x + b.x) * cross;
      cyAcc += (a.y + b.y) * cross;
      perimPt += Math.hypot(b.x - a.x, b.y - a.y);
    }
    const areaPt2 = Math.abs(signedArea2) * 0.5;
    const areaReal = areaPt2 * cal.unitsPerPoint * cal.unitsPerPoint;
    const perimReal = perimPt * cal.unitsPerPoint;

    let cxPt: number;
    let cyPt: number;
    if (Math.abs(signedArea2) > 1e-4) {
      cxPt = cxAcc / (3 * signedArea2);
      cyPt = cyAcc / (3 * signedArea2);
    } else {
      cxPt = pts.reduce((s, p) => s + p.x, 0) / n;
      cyPt = pts.reduce((s, p) => s + p.y, 0) / n;
    }

    return {
      primaryValue: areaReal,
      primaryUnit: AREA_UNIT_LABEL[cal.unit],
      primaryFormatted: formatArea(areaReal, cal.unit, false),
      primaryFormattedAscii: formatArea(areaReal, cal.unit, true),
      secondaryValue: perimReal,
      secondaryUnit: cal.unit,
      secondaryFormatted: `P: ${formatLength(perimReal, cal.unit)}`,
      centroidPercent: {
        xPercent: Math.max(2, Math.min(98, (cxPt / pageWidthPt) * 100)),
        yPercent: Math.max(2, Math.min(98, (cyPt / pageHeightPt) * 100)),
      },
    };
  }

  if (item.kind === 'angle' && pts.length >= 3) {
    // points = [ArmA, Vertex, ArmB]
    const v1x = pts[0].x - pts[1].x;
    const v1y = pts[0].y - pts[1].y;
    const v2x = pts[2].x - pts[1].x;
    const v2y = pts[2].y - pts[1].y;
    const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    const cosTheta = mag > 1e-6 ? Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / mag)) : 1;
    const angleDeg = (Math.acos(cosTheta) * 180) / Math.PI;
    return {
      primaryValue: angleDeg,
      primaryUnit: '°',
      primaryFormatted: `${angleDeg.toFixed(1)}°`,
      primaryFormattedAscii: `${angleDeg.toFixed(1)} deg`,
      centroidPercent: item.points[1],
    };
  }

  // Count tally marker
  return {
    primaryValue: 1,
    primaryUnit: 'ea',
    primaryFormatted: '1 ea',
    primaryFormattedAscii: '1 ea',
    centroidPercent: item.points[0] || { xPercent: 50, yPercent: 50 },
  };
}

export function getCountPinNumber(
  allItems: BlueprintMeasurementItem[],
  itemId: string
): number {
  const target = allItems.find((i) => i.id === itemId);
  if (!target || target.kind !== 'count') return 1;
  let num = 0;
  for (const m of allItems) {
    if (m.kind === 'count' && m.categoryId === target.categoryId) {
      num++;
      if (m.id === itemId) return num;
    }
  }
  return Math.max(1, num);
}

/* ============================================================================
 * Quantity Takeoff Summary & CSV / Multi-Sheet Excel (.XLSX) Exporters
 * ========================================================================== */
export interface TakeoffSummaryData {
  countGroups: { categoryId: string; name: string; colorHex: string; total: number }[];
  totalCountPins: number;
  totalAreaByUnit: Record<string, number>;
  totalLengthByUnit: Record<string, number>;
  measurementRows: {
    index: number;
    pageNumber: number;
    kind: string;
    label: string;
    category: string;
    value: number;
    unit: string;
    secondary: string;
    scaleLabel: string;
  }[];
}

export function buildTakeoffSummary(
  items: BlueprintMeasurementItem[],
  calibrationsByPage: Record<number, PageScaleCalibration>,
  pagesMeta: PageMeta[]
): TakeoffSummaryData {
  const countMap = new Map<string, { categoryId: string; name: string; colorHex: string; total: number }>();
  const totalAreaByUnit: Record<string, number> = {};
  const totalLengthByUnit: Record<string, number> = {};
  const rows: TakeoffSummaryData['measurementRows'] = [];

  items.forEach((item, idx) => {
    const meta = pagesMeta[item.pageIndex] || { width: 595.28, height: 841.89 };
    const cal = calibrationsByPage[item.pageIndex] || DEFAULT_PAGE_CALIBRATION;
    const metrics = computeMeasurementMetrics(item, cal, meta.width, meta.height);

    if (item.kind === 'count') {
      const catId = item.categoryId || 'default';
      const catName = item.categoryName || item.label || 'Count';
      const prev = countMap.get(catId);
      if (prev) {
        prev.total += 1;
      } else {
        countMap.set(catId, { categoryId: catId, name: catName, colorHex: item.colorHex, total: 1 });
      }
      const pinNo = getCountPinNumber(items, item.id);
      rows.push({
        index: idx + 1,
        pageNumber: item.pageIndex + 1,
        kind: 'Count Tally',
        label: item.label || `${catName} #${pinNo}`,
        category: catName,
        value: 1,
        unit: 'ea',
        secondary: `#${pinNo}`,
        scaleLabel: cal.label,
      });
    } else if (item.kind === 'area') {
      totalAreaByUnit[metrics.primaryUnit] =
        (totalAreaByUnit[metrics.primaryUnit] || 0) + metrics.primaryValue;
      rows.push({
        index: idx + 1,
        pageNumber: item.pageIndex + 1,
        kind: 'Polygon Area',
        label: item.label || `Area ${idx + 1}`,
        category: 'Area',
        value: Number(metrics.primaryValue.toFixed(3)),
        unit: metrics.primaryUnit,
        secondary: metrics.secondaryFormatted || '',
        scaleLabel: cal.label,
      });
    } else if (item.kind === 'distance' || item.kind === 'perimeter') {
      totalLengthByUnit[metrics.primaryUnit] =
        (totalLengthByUnit[metrics.primaryUnit] || 0) + metrics.primaryValue;
      rows.push({
        index: idx + 1,
        pageNumber: item.pageIndex + 1,
        kind: item.kind === 'distance' ? 'Distance' : 'Perimeter Path',
        label: item.label || (item.kind === 'distance' ? `Length ${idx + 1}` : `Path ${idx + 1}`),
        category: 'Linear',
        value: Number(metrics.primaryValue.toFixed(3)),
        unit: metrics.primaryUnit,
        secondary:
          metrics.segmentLengths && metrics.segmentLengths.length > 1
            ? `${metrics.segmentLengths.length} segments`
            : '',
        scaleLabel: cal.label,
      });
    } else if (item.kind === 'angle') {
      rows.push({
        index: idx + 1,
        pageNumber: item.pageIndex + 1,
        kind: 'Angle',
        label: item.label || `Angle ${idx + 1}`,
        category: 'Angle',
        value: Number(metrics.primaryValue.toFixed(2)),
        unit: 'deg',
        secondary: '',
        scaleLabel: cal.label,
      });
    }
  });

  const countGroups = Array.from(countMap.values());
  const totalCountPins = countGroups.reduce((acc, g) => acc + g.total, 0);

  return {
    countGroups,
    totalCountPins,
    totalAreaByUnit,
    totalLengthByUnit,
    measurementRows: rows,
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportTakeoffToCsvBytes(
  items: BlueprintMeasurementItem[],
  calibrationsByPage: Record<number, PageScaleCalibration>,
  pagesMeta: PageMeta[]
): Uint8Array {
  const summary = buildTakeoffSummary(items, calibrationsByPage, pagesMeta);
  const lines: string[] = [];

  lines.push('=== QUANTITY TAKEOFF SUMMARY ===');
  lines.push('Group,Category / Metric,Total,Unit');
  for (const g of summary.countGroups) {
    lines.push(['Count Tally', g.name, g.total, 'ea'].map(escapeCsvCell).join(','));
  }
  for (const [unit, total] of Object.entries(summary.totalAreaByUnit)) {
    lines.push(['Total Area', 'All Measured Areas', total.toFixed(3), unit].map(escapeCsvCell).join(','));
  }
  for (const [unit, total] of Object.entries(summary.totalLengthByUnit)) {
    lines.push(['Total Linear', 'Distances & Perimeters', total.toFixed(3), unit].map(escapeCsvCell).join(','));
  }

  lines.push('');
  lines.push('=== DETAILED MEASUREMENTS ===');
  lines.push('#,Page,Type,Label,Category,Value,Unit,Secondary / Notes,Page Scale');
  for (const r of summary.measurementRows) {
    lines.push(
      [r.index, r.pageNumber, r.kind, r.label, r.category, r.value, r.unit, r.secondary, r.scaleLabel]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  // UTF-8 BOM for clean Excel opening
  const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
  const body = new TextEncoder().encode(lines.join('\r\n'));
  const out = new Uint8Array(bom.byteLength + body.byteLength);
  out.set(bom, 0);
  out.set(body, bom.byteLength);
  return out;
}

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIdx0: number): string {
  let n = colIdx0 + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildWorksheetXml(rows: (string | number)[][]): string {
  const rowXml = rows
    .map((cells, rIdx) => {
      const cellsXml = cells
        .map((cell, cIdx) => {
          const ref = `${colLetter(cIdx)}${rIdx + 1}`;
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            return `<c r="${ref}"><v>${cell}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escXml(String(cell))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXml}</sheetData>
</worksheet>`;
}

export async function exportTakeoffToXlsxBytes(
  items: BlueprintMeasurementItem[],
  calibrationsByPage: Record<number, PageScaleCalibration>,
  pagesMeta: PageMeta[]
): Promise<Uint8Array> {
  const summary = buildTakeoffSummary(items, calibrationsByPage, pagesMeta);
  const enc = new TextEncoder();
  const utf8 = (s: string) => enc.encode(s);

  const summaryRows: (string | number)[][] = [
    ['Group', 'Category / Metric', 'Total Value', 'Unit'],
    ...summary.countGroups.map((g) => ['Count Tally', g.name, g.total, 'ea']),
    ...Object.entries(summary.totalAreaByUnit).map(([u, total]) => [
      'Total Area',
      'Measured Rooms / Polygons',
      Number(total.toFixed(3)),
      u,
    ]),
    ...Object.entries(summary.totalLengthByUnit).map(([u, total]) => [
      'Total Linear',
      'Distances & Perimeter Paths',
      Number(total.toFixed(3)),
      u,
    ]),
  ];

  const detailRows: (string | number)[][] = [
    ['#', 'Page', 'Type', 'Label', 'Category', 'Value', 'Unit', 'Secondary / Notes', 'Page Scale'],
    ...summary.measurementRows.map((r) => [
      r.index,
      r.pageNumber,
      r.kind,
      r.label,
      r.category,
      r.value,
      r.unit,
      r.secondary,
      r.scaleLabel,
    ]),
  ];

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Takeoff Summary" sheetId="1" r:id="rId1"/>
    <sheet name="All Measurements" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>`;

  return buildDeflatedZipArchive([
    { name: '[Content_Types].xml', bytes: utf8(contentTypes) },
    { name: '_rels/.rels', bytes: utf8(rootRels) },
    { name: 'xl/workbook.xml', bytes: utf8(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', bytes: utf8(wbRels) },
    { name: 'xl/worksheets/sheet1.xml', bytes: utf8(buildWorksheetXml(summaryRows)) },
    { name: 'xl/worksheets/sheet2.xml', bytes: utf8(buildWorksheetXml(detailRows)) },
  ]);
}

/* ============================================================================
 * Permanent 100% Vector Burn-In into PDF Document
 * ========================================================================== */
function hexToPdfRgb(hex: string) {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return rgb(r, g, b);
    }
  }
  return rgb(0.06, 0.58, 0.92);
}

function sanitizePdfText(str: string): string {
  return str.replace(/[^\x20-\x7e]/g, '?');
}

export async function burnMeasurementsIntoPdf(
  sourceBytes: Uint8Array,
  items: BlueprintMeasurementItem[],
  calibrationsByPage: Record<number, PageScaleCalibration>
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();

  for (const item of items) {
    const page = pages[item.pageIndex];
    if (!page) continue;

    const crop = page.getCropBox();
    const w = crop.width;
    const h = crop.height;
    const ox = crop.x;
    const oy = crop.y;
    const cal = calibrationsByPage[item.pageIndex] || DEFAULT_PAGE_CALIBRATION;
    const metrics = computeMeasurementMetrics(item, cal, w, h);
    const col = hexToPdfRgb(item.colorHex);

    const toPdfPt = (p: MeasurementPoint) => ({
      x: ox + (p.xPercent / 100) * w,
      y: oy + h - (p.yPercent / 100) * h,
    });

    const drawPillLabel = (cx: number, cy: number, text: string) => {
      const safe = sanitizePdfText(text);
      const fontSize = 8.5;
      const tw = fontBold.widthOfTextAtSize(safe, fontSize);
      const padX = 5;
      const boxW = tw + padX * 2;
      const boxH = 14;
      const bx = Math.max(ox + 2, Math.min(ox + w - boxW - 2, cx - boxW / 2));
      const by = Math.max(oy + 2, Math.min(oy + h - boxH - 2, cy - boxH / 2));

      page.drawRectangle({
        x: bx,
        y: by,
        width: boxW,
        height: boxH,
        color: rgb(0.06, 0.09, 0.16),
        opacity: 0.9,
        borderColor: col,
        borderWidth: 0.85,
      });
      page.drawText(safe, {
        x: bx + padX,
        y: by + 3.8,
        size: fontSize,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    };

    if (item.kind === 'distance' && item.points.length >= 2) {
      const a = toPdfPt(item.points[0]);
      const b = toPdfPt(item.points[1]);
      page.drawLine({ start: a, end: b, thickness: 1.5, color: col });

      // Architectural perpendicular end-ticks
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const nx = (-dy / d) * 6;
      const ny = (dx / d) * 6;
      page.drawLine({
        start: { x: a.x - nx, y: a.y - ny },
        end: { x: a.x + nx, y: a.y + ny },
        thickness: 1.4,
        color: col,
      });
      page.drawLine({
        start: { x: b.x - nx, y: b.y - ny },
        end: { x: b.x + nx, y: b.y + ny },
        thickness: 1.4,
        color: col,
      });
      page.drawCircle({ x: a.x, y: a.y, size: 2.5, color: col });
      page.drawCircle({ x: b.x, y: b.y, size: 2.5, color: col });

      const tag = item.label
        ? `${item.label}: ${metrics.primaryFormattedAscii}`
        : metrics.primaryFormattedAscii;
      drawPillLabel((a.x + b.x) / 2, (a.y + b.y) / 2 + 10, tag);
    } else if (item.kind === 'perimeter' && item.points.length >= 2) {
      const pts = item.points.map(toPdfPt);
      for (let i = 0; i < pts.length - 1; i++) {
        page.drawLine({ start: pts[i], end: pts[i + 1], thickness: 1.6, color: col });
      }
      for (const pt of pts) {
        page.drawCircle({ x: pt.x, y: pt.y, size: 2.6, color: col });
      }
      const mid = toPdfPt(metrics.centroidPercent);
      const tag = item.label
        ? `${item.label}: ${metrics.primaryFormattedAscii}`
        : metrics.primaryFormattedAscii;
      drawPillLabel(mid.x, mid.y + 10, tag);
    } else if (item.kind === 'area' && item.points.length >= 3) {
      const svgPts = item.points.map((p) => ({
        x: (p.xPercent / 100) * w,
        y: (p.yPercent / 100) * h,
      }));
      const pathD =
        svgPts
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`)
          .join(' ') + ' Z';

      page.drawSvgPath(pathD, {
        x: ox,
        y: oy + h,
        color: col,
        opacity: 0.22,
        borderColor: col,
        borderWidth: 1.4,
        borderOpacity: 0.92,
      });

      const cPt = toPdfPt(metrics.centroidPercent);
      const labelTxt = item.label
        ? `${item.label}: ${metrics.primaryFormattedAscii} (${metrics.secondaryFormatted || ''})`
        : `${metrics.primaryFormattedAscii} (${metrics.secondaryFormatted || ''})`;
      drawPillLabel(cPt.x, cPt.y, labelTxt);
    } else if (item.kind === 'angle' && item.points.length >= 3) {
      const a = toPdfPt(item.points[0]);
      const v = toPdfPt(item.points[1]);
      const b = toPdfPt(item.points[2]);
      page.drawLine({ start: v, end: a, thickness: 1.5, color: col });
      page.drawLine({ start: v, end: b, thickness: 1.5, color: col });
      page.drawCircle({ x: v.x, y: v.y, size: 3, color: col });

      // Label positioned along bisector slightly away from vertex
      const u1x = a.x - v.x;
      const u1y = a.y - v.y;
      const u2x = b.x - v.x;
      const u2y = b.y - v.y;
      const m1 = Math.max(1, Math.hypot(u1x, u1y));
      const m2 = Math.max(1, Math.hypot(u2x, u2y));
      let bx = u1x / m1 + u2x / m2;
      let by = u1y / m1 + u2y / m2;
      const bm = Math.hypot(bx, by);
      if (bm < 0.1) {
        bx = 0;
        by = 1;
      } else {
        bx /= bm;
        by /= bm;
      }
      drawPillLabel(v.x + bx * 26, v.y + by * 26, metrics.primaryFormattedAscii);
    } else if (item.kind === 'count' && item.points.length >= 1) {
      const p = toPdfPt(item.points[0]);
      const pinNo = String(getCountPinNumber(items, item.id));
      page.drawCircle({
        x: p.x,
        y: p.y,
        size: 8.5,
        color: col,
        borderColor: rgb(1, 1, 1),
        borderWidth: 1.2,
      });
      const tw = fontBold.widthOfTextAtSize(pinNo, 8);
      page.drawText(pinNo, {
        x: p.x - tw / 2,
        y: p.y - 2.8,
        size: 8,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    }
  }

  return doc.save({ useObjectStreams: true });
}
