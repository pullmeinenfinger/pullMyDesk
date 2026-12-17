import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import type { BlueprintMeasurementItem, SketchCanvasItem } from '../../types/pdf';
import {
  DEFAULT_PAGE_CALIBRATION,
  burnMeasurementsIntoPdf,
  computeMeasurementMetrics,
  convertCalibrationUnit,
  createCalibrationFromTwoPoints,
  exportTakeoffToCsvBytes,
  exportTakeoffToXlsxBytes,
  snapPointOrtho,
} from '../measurementEngine';
import {
  SKETCH_STENCILS,
  buildGradientSvgDefXml,
  computeBooleanShapeOperation,
  createMagneticConnectorItem,
  findNearestMagneticPort,
  instantiateStencilItem,
  resolveConnectorGeometry,
} from '../sketchProEngine';
import {
  alignSelectedItems,
  cloneSelectedItemsWithRemappedBindings,
  distributeSelectedItems,
  expandSelectionWithGroups,
  findItemsInMarquee,
  groupSelectedItems,
  matchSelectedItemsSize,
  ungroupSelectedItems,
} from '../sketchLayoutOps';
import { extractZipEntries } from '../batchEngine';

describe('Phase 16 — Blueprint Calibrated Measurement & Takeoff Engine', () => {
  const PAGE_W = 1000;
  const PAGE_H = 1000;

  it('calibrates from 2 known points, converts Metric <-> Imperial units, and computes exact lengths/areas/angles', () => {
    // 10% of 1000pt = 100pt -> calibrate to 10 meters => 0.1 m/pt
    const cal = createCalibrationFromTwoPoints(
      { xPercent: 10, yPercent: 10 },
      { xPercent: 20, yPercent: 10 },
      10,
      'm',
      PAGE_W,
      PAGE_H
    );
    expect(cal.unitsPerPoint).toBeCloseTo(0.1, 6);

    const calCm = convertCalibrationUnit(cal, 'cm');
    expect(calCm.unitsPerPoint).toBeCloseTo(10, 4);

    // 200pt x 300pt rectangle => 20m x 30m => Area = 600 m², Perimeter = 100 m
    const roomArea: BlueprintMeasurementItem = {
      id: 'm-area-1',
      pageIndex: 0,
      kind: 'area',
      label: 'Conference Room',
      colorHex: '#0ea5e9',
      points: [
        { xPercent: 10, yPercent: 10 },
        { xPercent: 30, yPercent: 10 },
        { xPercent: 30, yPercent: 40 },
        { xPercent: 10, yPercent: 40 },
      ],
    };
    const areaMetrics = computeMeasurementMetrics(roomArea, cal, PAGE_W, PAGE_H);
    expect(areaMetrics.primaryValue).toBeCloseTo(600, 2);
    expect(areaMetrics.secondaryValue).toBeCloseTo(100, 2);

    // 90-degree right angle
    const rightAngle: BlueprintMeasurementItem = {
      id: 'm-ang-1',
      pageIndex: 0,
      kind: 'angle',
      label: 'Corner',
      colorHex: '#f59e0b',
      points: [
        { xPercent: 20, yPercent: 10 },
        { xPercent: 10, yPercent: 10 }, // vertex
        { xPercent: 10, yPercent: 20 },
      ],
    };
    const angMetrics = computeMeasurementMetrics(rightAngle, cal, PAGE_W, PAGE_H);
    expect(angMetrics.primaryValue).toBeCloseTo(90, 2);

    // Ortho snapping snaps near-horizontal point cleanly to 0 deg
    const snapped = snapPointOrtho(
      { xPercent: 10, yPercent: 50 },
      { xPercent: 40, yPercent: 52 },
      PAGE_W,
      PAGE_H
    );
    expect(snapped.yPercent).toBeCloseTo(50, 2);
  });

  it('exports Quantity Takeoff to CSV and valid 2-sheet .XLSX workbook, and burns vectors into PDF', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([PAGE_W, PAGE_H]);
    const pdfBytes = await doc.save();

    const items: BlueprintMeasurementItem[] = [
      {
        id: 'd1',
        pageIndex: 0,
        kind: 'distance',
        label: 'North Wall',
        colorHex: '#38bdf8',
        points: [
          { xPercent: 10, yPercent: 20 },
          { xPercent: 60, yPercent: 20 },
        ],
      },
      {
        id: 'c1',
        pageIndex: 0,
        kind: 'count',
        label: 'Outlet',
        categoryId: 'cat-outlets',
        categoryName: 'Outlets',
        colorHex: '#f59e0b',
        points: [{ xPercent: 50, yPercent: 50 }],
      },
    ];
    const pagesMeta = [{ index: 0, pageNumber: 1, width: PAGE_W, height: PAGE_H, rotation: 0 }];
    const cals = { 0: DEFAULT_PAGE_CALIBRATION };

    const csv = new TextDecoder().decode(exportTakeoffToCsvBytes(items, cals, pagesMeta));
    expect(csv).toContain('North Wall');
    expect(csv).toContain('Outlets');
    expect(csv).not.toContain('NaN');

    const xlsxBytes = await exportTakeoffToXlsxBytes(items, cals, pagesMeta);
    const xlsxZip = await extractZipEntries(xlsxBytes);
    expect(xlsxZip.has('xl/workbook.xml')).toBe(true);
    expect(xlsxZip.has('xl/worksheets/sheet1.xml')).toBe(true);
    expect(xlsxZip.has('xl/worksheets/sheet2.xml')).toBe(true);

    const burned = await burnMeasurementsIntoPdf(pdfBytes, items, cals);
    const reloaded = await PDFDocument.load(burned);
    expect(reloaded.getPageCount()).toBe(1);
    expect(burned.byteLength).toBeGreaterThan(pdfBytes.byteLength);
  });
});

describe('Phase 17 — Sketch Canvas Pro v2 (Magnetic Connectors, Gradients, Stencils & Boolean Ops)', () => {
  const makeRect = (id: string, x: number, y: number, w: number, h: number): SketchCanvasItem => ({
    id,
    kind: 'rect',
    name: id,
    x,
    y,
    width: w,
    height: h,
    rotation: 0,
    cornerRadius: 0,
    fillEnabled: true,
    fillColor: '#3b82f6',
    fillOpacity: 1,
    strokeEnabled: true,
    strokeColor: '#1e3a8a',
    strokeWidth: 2,
    dashStyle: 'solid',
    shadowEnabled: false,
    shadowBlur: 0,
    shadowOffsetY: 0,
    shadowColor: 'rgba(0,0,0,0)',
    opacity: 1,
    blendMode: 'normal',
    visible: true,
    locked: false,
  });

  it('snaps magnetic connector ports and computes curved/orthogonal routes dynamically', () => {
    const boxA = makeRect('a', 0, 0, 100, 80);
    const boxB = makeRect('b', 260, 40, 100, 80);
    const all = [boxA, boxB];

    // Right port of boxA is at (100, 40)
    const hit = findNearestMagneticPort(all, 103, 42, 24);
    expect(hit?.targetId).toBe('a');
    expect(hit?.port).toBe('right');

    const conn = createMagneticConnectorItem(
      100,
      40,
      260,
      80,
      '#38bdf8',
      2,
      { targetId: 'a', port: 'right' },
      { targetId: 'b', port: 'left' },
      'curved'
    );
    const geom = resolveConnectorGeometry(conn, all);
    expect(geom.x1).toBeCloseTo(100, 1);
    expect(geom.x2).toBeCloseTo(260, 1);
    expect(geom.isMagneticallyBound).toBe(true);
    expect(geom.pathD).toContain('C ');
  });

  it('provides 16 stencils, generates gradient SVG defs, and computes 2D Vector Boolean Ops', () => {
    expect(SKETCH_STENCILS.length).toBeGreaterThanOrEqual(16);
    const stencilItem = instantiateStencilItem(SKETCH_STENCILS[0], { x: 100, y: 100 });
    expect(stencilItem.id).toBeTruthy();

    const gradRect: SketchCanvasItem = {
      ...makeRect('g1', 0, 0, 120, 80),
      fillMode: 'linear-gradient',
      gradient: {
        startColor: '#2563eb',
        endColor: '#14b8a6',
        angleDeg: 45,
      },
    };
    const svgDef = buildGradientSvgDefXml(gradRect, 'testgrad');
    expect(svgDef).toContain('<linearGradient');
    expect(svgDef).toContain('#14b8a6');

    // Overlapping rectangles: [0..100, 0..100] and [50..150, 0..100]
    const a = makeRect('rA', 0, 0, 100, 100);
    const b = makeRect('rB', 50, 0, 100, 100);
    for (const op of ['union', 'subtract', 'intersect', 'exclude'] as const) {
      const res = computeBooleanShapeOperation(a, b, op);
      expect(res).not.toBeNull();
      expect(res?.kind).toBe('path');
      expect(res?.svgPathData?.length).toBeGreaterThan(10);
    }
  });

  it('supports artboard-safe marquee selection, grouping/ungrouping, alignment, distribution, size-matching & connector-preserving clones', () => {
    const artboard: SketchCanvasItem = {
      ...makeRect('ab1', 0, 0, 800, 600),
      kind: 'artboard',
      name: 'Background Page',
    };
    const r1 = makeRect('r1', 40, 60, 100, 50);
    const r2 = makeRect('r2', 180, 130, 80, 70);
    const r3 = makeRect('r3', 440, 220, 120, 60);
    const all = [artboard, r1, r2, r3];

    // 1. Marquee dragged inside artboard over r1 & r2 must NOT accidentally select background artboard!
    const hits = findItemsInMarquee(all, { x: 20, y: 40, width: 260, height: 180 });
    expect(hits).toEqual(['r1', 'r2']);

    // 2. Grouping & automatic group expansion + ungrouping
    const grouped = groupSelectedItems(all, ['r1', 'r2'], 'grp-alpha');
    expect(expandSelectionWithGroups(grouped, ['r1'])).toEqual(['r1', 'r2']);
    const ungrouped = ungroupSelectedItems(grouped, ['r1']);
    expect(expandSelectionWithGroups(ungrouped, ['r1'])).toEqual(['r1']);

    // 3. Multi-item Align Left -> all move to x=40; Single-item Align Center-H -> centers inside enclosing artboard (x = 400 - 50 = 350)
    const alignedLeft = alignSelectedItems(all, ['r1', 'r2', 'r3'], 'left');
    expect(alignedLeft.find((x) => x.id === 'r2')?.x).toBe(40);
    expect(alignedLeft.find((x) => x.id === 'r3')?.x).toBe(40);
    const singleCentered = alignSelectedItems(all, ['r1'], 'center-h');
    expect(singleCentered.find((x) => x.id === 'r1')?.x).toBe(350);

    // 4. Even Horizontal Distribution across r1 (x=40..140), r2 (w=80), r3 (x=440..560):
    // totalSpan = 560 - 40 = 520, totalItemW = 100 + 80 + 120 = 300 => gap = (520 - 300) / 2 = 110
    // r2 placed at 40 + 100 + 110 = 250!
    const distH = distributeSelectedItems(all, ['r1', 'r2', 'r3'], 'horizontal');
    expect(distH.find((x) => x.id === 'r1')?.x).toBe(40);
    expect(distH.find((x) => x.id === 'r2')?.x).toBe(250);
    expect(distH.find((x) => x.id === 'r3')?.x).toBe(440);

    // 5. Match Width uses primary (r1 width=100)
    const matched = matchSelectedItemsSize(all, ['r1', 'r2', 'r3'], 'width');
    expect(matched.find((x) => x.id === 'r2')?.width).toBe(100);
    expect(matched.find((x) => x.id === 'r3')?.width).toBe(100);

    // 6. Deep Clone remaps groupId AND internal magnetic connector bindings
    const conn = createMagneticConnectorItem(
      140,
      85,
      180,
      165,
      '#38bdf8',
      2,
      { targetId: 'r1', port: 'right' },
      { targetId: 'r2', port: 'left' }
    );
    const toClone = [...grouped.filter((x) => x.id === 'r1' || x.id === 'r2'), conn];
    let seq = 1;
    const clones = cloneSelectedItemsWithRemappedBindings(toClone, 30, 30, () => `clone-${seq++}`);
    expect(clones.length).toBe(3);
    const clonedR1 = clones[0];
    const clonedR2 = clones[1];
    const clonedConn = clones[2];
    expect(clonedR1.groupId).toBeTruthy();
    expect(clonedR1.groupId).toBe(clonedR2.groupId);
    expect(clonedR1.groupId).not.toBe('grp-alpha');
    expect(clonedConn.connectorStart?.targetId).toBe(clonedR1.id);
    expect(clonedConn.connectorEnd?.targetId).toBe(clonedR2.id);
    expect(clonedR1.x).toBe(70);
  });
});
