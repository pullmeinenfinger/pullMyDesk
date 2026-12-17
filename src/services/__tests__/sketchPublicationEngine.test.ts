import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import type { SketchBoardDocument, SketchCanvasItem } from '../../types/pdf';
import {
  PRINT_PAGE_PRESETS,
  PUBLICATION_STARTER_TEMPLATES,
  buildImageMaskSvgPath,
  collectArtboardSnapTargets,
  collectMagneticSnapTargets,
  computeArtboardGuideGeometry,
  computeImageCropRect,
  createPrintArtboardItem,
  exportSketchBoardToVectorPdfBytes,
  findStoryHeadId,
  getStoryChainIds,
  instantiatePublicationStarter,
  layoutLinkedTextStories,
  mmToPt,
  snapPointToTargets,
  snapRectMove,
  wouldCreateLinkCycle,
} from '../sketchPublicationEngine';
import { cloneSelectedItemsWithRemappedBindings } from '../sketchLayoutOps';
import { exportSketchRegionToSvgString } from '../sketchCanvasEngine';

// Valid 1x1 red PNG data URL (deterministic in both Node & Browser without Canvas!)
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';

function makeTextItem(overrides: Partial<SketchCanvasItem> & { id: string }): SketchCanvasItem {
  return {
    name: overrides.id,
    kind: 'text',
    x: 40,
    y: 40,
    width: 200,
    height: 120,
    rotation: 0,
    cornerRadius: 0,
    fillEnabled: true,
    fillColor: '#0f172a',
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
    fontSize: 11,
    fontFamily: 'Georgia, serif',
    fontWeight: '400',
    lineHeight: 1.35,
    ...overrides,
  };
}

describe('Module 3 — Magazine & Flyer Print Layout Engine + True Vector PDF Exporter', () => {
  it('computes accurate bleed, mirrored spread margins, tri-fold creases, columns & snap targets', () => {
    expect(PRINT_PAGE_PRESETS.length).toBeGreaterThanOrEqual(10);

    const spread = createPrintArtboardItem('a4-spread', { x: 100, y: 50 });
    expect(spread.width).toBe(1190);
    expect(spread.height).toBe(842);
    const sg = computeArtboardGuideGeometry(spread)!;
    expect(sg.bleedPt).toBeCloseTo(mmToPt(3), 2);
    expect(sg.foldLinesX).toEqual([100 + 595]); // center spine
    expect(sg.marginRects).toHaveLength(2);
    expect(sg.columnRects).toHaveLength(6); // 3 cols on left page + 3 cols on right page
    expect(sg.baselineYs.length).toBeGreaterThan(20);

    const trifold = createPrintArtboardItem('trifold-a4', { x: 0, y: 0 });
    const tg = computeArtboardGuideGeometry(trifold)!;
    expect(tg.foldLinesX).toHaveLength(2);
    expect(tg.marginRects).toHaveLength(3);

    const snaps = collectArtboardSnapTargets([spread], new Set(), true);
    expect(snaps.xs).toContain(100 + 595);
    expect(snaps.xs.length).toBeGreaterThan(10);
    expect(collectArtboardSnapTargets([spread], new Set(), false).xs).toEqual([]);
  });

  it('builds valid SVG mask paths for all 7 shapes & computes cover/contain crop zoom/pan rects', () => {
    const shapes = ['rect', 'rounded', 'circle', 'ellipse', 'arch', 'hexagon', 'diamond'] as const;
    for (const s of shapes) {
      const d = buildImageMaskSvgPath(10, 20, 200, 140, s, 12);
      expect(d.startsWith('M ')).toBe(true);
      expect(d.endsWith('Z')).toBe(true);
    }

    // Wide 1600x800 photo fitted as 'cover' into 200x200 frame should scale to 400x200 centered at dx=-100
    const cover = computeImageCropRect(200, 200, 1600, 800, 'cover', 1, 0, 0);
    expect(cover.dw).toBeCloseTo(400, 1);
    expect(cover.dh).toBeCloseTo(200, 1);
    expect(cover.dx).toBeCloseTo(-100, 1);
    expect(cover.dy).toBeCloseTo(0, 1);

    // 2x zoom doubles rendered dimensions; positive offsetX pans viewport right (shifting dx further negative)
    const zoomed = computeImageCropRect(200, 200, 1600, 800, 'cover', 2, 50, 0);
    expect(zoomed.dw).toBeCloseTo(800, 1);
    expect(zoomed.dx).toBeLessThan(-300);

    // 'contain' fits entirely inside 200x200 -> 200x100 centered at dy=50
    const contain = computeImageCropRect(200, 200, 1600, 800, 'contain', 1, 0, 0);
    expect(contain.dw).toBeCloseTo(200, 1);
    expect(contain.dh).toBeCloseTo(100, 1);
    expect(contain.dy).toBeCloseTo(50, 1);
  });

  it('flows linked multi-column stories across frames, reserves 3-line drop caps & wraps around circular obstacles', () => {
    const longStory = Array.from(
      { length: 48 },
      (_, i) => `EditorialWord${i + 1}`
    ).join(' ');

    const f1 = makeTextItem({
      id: 'frame-1',
      x: 40,
      y: 40,
      width: 170,
      height: 75,
      textContent: longStory,
      dropCapLines: 3,
      dropCapColor: '#3730a3',
      nextLinkedTextId: 'frame-2',
    });
    const f2 = makeTextItem({
      id: 'frame-2',
      x: 240,
      y: 40,
      width: 240,
      height: 220,
      textContent: '',
      textColumns: 1,
    });
    // Circular photo overlapping the left edge of frame-2
    const circleObs: SketchCanvasItem = {
      ...makeTextItem({ id: 'obs-circle' }),
      kind: 'image',
      x: 220,
      y: 70,
      width: 90,
      height: 90,
      imageMaskShape: 'circle',
      textWrapEnabled: true,
      textWrapPadding: 10,
    };

    const items = [f1, f2, circleObs];
    expect(findStoryHeadId(items, 'frame-2')).toBe('frame-1');
    expect(getStoryChainIds(items, 'frame-2')).toEqual(['frame-1', 'frame-2']);
    expect(wouldCreateLinkCycle(items, 'frame-2', 'frame-1')).toBe(true);
    expect(wouldCreateLinkCycle(items, 'frame-1', 'frame-2')).toBe(false);

    const layouts = layoutLinkedTextStories(items);
    const l1 = layouts.get('frame-1')!;
    const l2 = layouts.get('frame-2')!;

    expect(l1.dropCap?.char).toBe('E');
    expect(l1.lines.length).toBeGreaterThanOrEqual(3);
    // First line next to drop cap is indented past frame-1 left edge (40)
    expect(l1.lines[0].x).toBeGreaterThan(40 + 10);
    // Overflow seamlessly continued into frame-2!
    expect(l1.overflowed).toBe(false);
    expect(l2.lines.length).toBeGreaterThan(2);
    expect(l2.isLinkedContinuation).toBe(true);

    // Lines intersecting vertical center of the circular obstacle (y ~ 115) must shift right past the circle!
    const wrappedLine = l2.lines.find((ln) => ln.y >= 95 && ln.y <= 145);
    expect(wrappedLine).toBeDefined();
    expect(wrappedLine!.x).toBeGreaterThan(310);

    // Cloning linked frames together remaps nextLinkedTextId to the cloned continuation frame
    const cloned = cloneSelectedItemsWithRemappedBindings([f1, f2], 20, 20);
    expect(cloned[0].id).not.toBe('frame-1');
    expect(cloned[0].nextLinkedTextId).toBe(cloned[1].id);
  });

  it('instantiates all 5 magazine/flyer starter templates & exports true vector PDF with /TrimBox, /BleedBox & masked images', async () => {
    for (const spec of PUBLICATION_STARTER_TEMPLATES) {
      const built = instantiatePublicationStarter(spec.id, { x: 0, y: 0 });
      expect(built.items.length).toBeGreaterThanOrEqual(8);
      expect(built.items[0].kind).toBe('artboard');
      expect(built.items[0].artboardGuides?.bleedMm).toBeGreaterThanOrEqual(3);
    }

    // Export Magazine Feature Spread with an actual PNG embedded inside the Circular mask frame!
    const spread = instantiatePublicationStarter('mag-feature-spread', { x: 0, y: 0 });
    const circleFrame = spread.items.find(
      (i) => i.kind === 'image' && i.imageMaskShape === 'circle'
    )!;
    circleFrame.imageDataUrl = TINY_PNG_DATA_URL;

    // Also include non-WinAnsi Unicode (Turkish/German) text inside headline to test CIDFont embedding
    const headline = spread.items.find((i) => i.name === 'Feature Headline')!;
    headline.textContent = 'Şehir ve Işık: Über Holzbau';

    const fsSpec = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
      readFileSync: (url: URL) => Uint8Array;
    };
    const notoBytes = fsMod.readFileSync(
      new URL('../../../public/fonts/NotoSerif-Regular.ttf', import.meta.url)
    );

    const board: SketchBoardDocument = {
      id: 'test-board-1',
      title: 'Magazine Spread Test',
      accentColor: '#3730a3',
      backdrop: 'sketch-light',
      viewport: { panX: 0, panY: 0, zoom: 1 },
      items: spread.items,
      updatedAt: Date.now(),
    };

    const exported = await exportSketchBoardToVectorPdfBytes(board, {
      mode: 'artboards-pages',
      dpi: 300,
      includeBleed: true,
      customFontBytesResolver: async () => new Uint8Array(notoBytes),
    });

    expect(exported.pageCount).toBe(1);
    expect(exported.vectorTextBlocks).toBeGreaterThanOrEqual(5);
    expect(exported.vectorShapes).toBeGreaterThanOrEqual(4);
    expect(exported.embeddedImages).toBe(1);
    expect(exported.usedUnicodeFonts).toBe(true);
    expect(exported.hasBleedBoxes).toBe(true);

    const outDoc = await PDFDocument.load(exported.bytes);
    const p0 = outDoc.getPage(0);
    const trim = p0.getTrimBox();
    const bleed = p0.getBleedBox();
    expect(Math.round(trim.width)).toBe(1190);
    expect(Math.round(trim.height)).toBe(842);
    expect(bleed.width - trim.width).toBeCloseTo(mmToPt(3) * 2, 1);
    expect(bleed.height - trim.height).toBeCloseTo(mmToPt(3) * 2, 1);

    // Confirm embedded image XObject exists & page is NOT a single full-page raster JPEG
    let imageObjCount = 0;
    for (const [, obj] of outDoc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      if (obj.dict.lookupMaybe(PDFName.of('Subtype'), PDFName)?.decodeText() === 'Image') {
        imageObjCount++;
      }
    }
    expect(imageObjCount).toBe(1);

    // SVG export also emits vector clipPath & linked story text cleanly
    const svg = exportSketchRegionToSvgString(
      spread.items,
      { x: 0, y: 0, width: 1190, height: 842 },
      '#faf8f4'
    );
    expect(svg).toContain('<clipPath id="exp-clip-');
    expect(svg).toContain('ATELIER QUARTERLY');
  });

  it('performs closest-target magnetic snapping for cross-edges, guides, baselines, dot-grid & corner resize/draw points', () => {
    const ab = createPrintArtboardItem('a4-portrait', { x: 0, y: 0 });
    ab.artboardGuides = { ...ab.artboardGuides!, showBaseline: true, baselineStep: 14 };

    // Neighbor card ends at right edge x = 220, y = 100..200
    const neighbor = makeTextItem({ id: 'nbr', x: 120, y: 100, width: 100, height: 100 });
    // Farther card ends at right edge x = 224 (within 6px threshold, should lose to closer 220!)
    const farther = makeTextItem({ id: 'far', x: 124, y: 300, width: 100, height: 60 });

    const targets = collectMagneticSnapTargets([ab, farther, neighbor], new Set(['dragged']), {
      guidesGloballyVisible: true,
      snapToLayers: true,
      snapToGuides: true,
      snapToBaseline: true,
    });

    // 1. Cross-edge + closest-match priority: dragged box left at 221 snaps to neighbor RIGHT (220), NOT farther RIGHT (224)
    const moveRes = snapRectMove({ x: 221, y: 500, width: 80, height: 40 }, targets, 6, {
      snapToDotGrid: true,
      dotStep: 24,
    });
    expect(moveRes.x).toBe(220);
    expect(moveRes.guideX).toBe(220);
    expect(moveRes.guideXKind).toBe('layer');

    // 2. Artboard baseline grid snapping on Y (first baseline = marginTop(42) + 14 = 56, next = 70...)
    const baseTargets = collectMagneticSnapTargets([ab], new Set(['dragged']), {
      guidesGloballyVisible: true,
      snapToLayers: false,
      snapToGuides: false,
      snapToBaseline: true,
    });
    const baseRes = snapRectMove({ x: 253, y: 68.5, width: 80, height: 40 }, baseTargets, 6, {
      snapToDotGrid: false,
    });
    expect(baseRes.y).toBe(70);
    expect(baseRes.guideYKind).toBe('baseline');

    // 3. Background 24pt dot-grid fallback when no guide/layer is near (96 is 4 * 24)
    const emptyTargets = { xs: [], ys: [] };
    const dotRes = snapRectMove({ x: 94.5, y: 121, width: 50, height: 50 }, emptyTargets, 6, {
      snapToDotGrid: true,
      dotStep: 24,
    });
    expect(dotRes.x).toBe(96);
    expect(dotRes.guideXKind).toBe('dot');
    expect(dotRes.y).toBe(120);
    expect(dotRes.guideYKind).toBe('dot');

    // 4. Corner resize / new shape draw point snapping to artboard left margin (x = 40) & top margin (y = 42)
    const ptRes = snapPointToTargets(42.5, 39.5, targets, 6, { snapToDotGrid: true });
    expect(ptRes.x).toBe(40);
    expect(ptRes.guideXKind).toBe('guide');
    expect(ptRes.y).toBe(42);
    expect(ptRes.guideYKind).toBe('guide');
  });
});
