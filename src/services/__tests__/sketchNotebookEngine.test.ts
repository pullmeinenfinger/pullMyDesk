import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  computeFitSectionBounds,
  createNotebook,
  createNotebookSection,
  createSectionFrameItem,
  findEnclosingSectionAtPoint,
  findSectionChildren,
  insertSectionFrameBehindForeground,
  loadAndReconcileNotebookHierarchy,
  reconcileItemSectionBindings,
  searchCanvasItems,
} from '../sketchNotebookEngine';
import {
  createCodeBlockItem,
  createMathBlockItem,
  createQuickTextItem,
  createStickyNoteItem,
} from '../sketchNotesEngine';
import { createStarterSketchBoard, exportSketchRegionToSvgString } from '../sketchCanvasEngine';
import { exportSketchBoardToVectorPdfBytes } from '../sketchPublicationEngine';
import type { SketchBoardDocument } from '../../types/pdf';

describe('sketchNotebookEngine — Notebook Hierarchy, Canvas Section Frames & Ctrl+F Search', () => {
  it('reconciles legacy flat boards into Notebook -> Section -> Page hierarchy cleanly', () => {
    const b1 = createStarterSketchBoard('Signals Lab 1');
    const b2 = createStarterSketchBoard('Thermodynamics Notes');
    const { hierarchy, reconciledBoards, boardsChanged } = loadAndReconcileNotebookHierarchy([b1, b2]);

    expect(boardsChanged).toBe(true);
    expect(hierarchy.notebooks.length).toBeGreaterThanOrEqual(1);
    expect(hierarchy.sections.length).toBeGreaterThanOrEqual(1);
    for (const b of reconciledBoards) {
      expect(b.notebookId).toBe(hierarchy.notebooks[0].id);
      expect(b.sectionId).toBe(hierarchy.sections[0].id);
    }

    const nb = createNotebook('EE-304 Signals');
    const sec = createNotebookSection(nb.id, 'Week 4 Filters');
    expect(sec.notebookId).toBe(nb.id);
    expect(nb.name).toBe('EE-304 Signals');
  });

  it('inserts drawable section frames behind foreground items and binds/moves children fixed inside', () => {
    const codeCard = createCodeBlockItem(140, 160, { title: 'fft.py', width: 220, height: 120 });
    const mathCard = createMathBlockItem(400, 180, { title: 'Euler', width: 200, height: 100 });
    const outsideNote = createStickyNoteItem(920, 120, 'butter', { title: 'Outside Note' });

    const section = createSectionFrameItem(100, 120, 560, 260, {
      tag: 'Fourier & FFT Zone',
      colorId: 'lavender',
    });

    const items = insertSectionFrameBehindForeground([codeCard, mathCard, outsideNote], section);
    // Section sits at index 0 (behind foreground cards)
    expect(items[0].id).toBe(section.id);

    // Both interior items are automatically bound to the section, while the outside note is not
    const children = findSectionChildren(section, items);
    expect(children.map((c) => c.id)).toContain(codeCard.id);
    expect(children.map((c) => c.id)).toContain(mathCard.id);
    expect(children.map((c) => c.id)).not.toContain(outsideNote.id);

    // Moving outsideNote inside the section binds it on reconcile
    const movedIn = items.map((it) =>
      it.id === outsideNote.id ? { ...it, x: 220, y: 200 } : it
    );
    const afterReconcile = reconcileItemSectionBindings(movedIn, new Set([outsideNote.id]));
    const updatedOutside = afterReconcile.find((i) => i.id === outsideNote.id);
    expect(updatedOutside?.parentSectionId).toBe(section.id);
    expect(findEnclosingSectionAtPoint(250, 220, afterReconcile)?.id).toBe(section.id);

    // Fit-to-contents bounds wraps all children with padding
    const fit = computeFitSectionBounds(section, afterReconcile, 20);
    expect(fit).not.toBeNull();
    expect(fit!.x).toBeLessThanOrEqual(140);
    expect(fit!.width).toBeGreaterThanOrEqual(460);
  });

  it('searches canvas sections (prioritized first), formulas, code blocks & notes for Ctrl+F jump-to', () => {
    const secA = createSectionFrameItem(80, 80, 480, 320, { tag: 'Bode Plot Analysis' });
    const secB = createSectionFrameItem(760, 80, 480, 320, { tag: 'PID Tuning Lab' });
    const code = createCodeBlockItem(110, 130, { title: 'bode_sim.py', code: 'def bode_gain(w): return 1/w' });
    const note = createQuickTextItem(800, 140, { text: 'Check PID phase margin' });
    const all = [secA, secB, code, note];

    // Blank query returns all named section frames immediately for quick jump navigation
    const quickSections = searchCanvasItems(all, '', 'all');
    expect(quickSections.length).toBe(2);
    expect(quickSections.every((m) => m.kind === 'section-frame')).toBe(true);

    // Query "bode" ranks the Section tag FIRST before the code block
    const bodeHits = searchCanvasItems(all, 'bode', 'all');
    expect(bodeHits.length).toBe(2);
    expect(bodeHits[0].itemId).toBe(secA.id);
    expect(bodeHits[0].matchField).toBe('section');
    expect(bodeHits[1].itemId).toBe(code.id);

    // Filter = 'sections' returns only matching canvas sections
    const secOnly = searchCanvasItems(all, 'pid', 'sections');
    expect(secOnly.length).toBe(1);
    expect(secOnly[0].itemId).toBe(secB.id);
  });

  it('exports section-frame cleanly to SVG and True Vector PDF', async () => {
    const sec = createSectionFrameItem(60, 60, 440, 280, {
      tag: 'Op-Amp Stage',
      colorId: 'mint',
      dashStyle: 'dashed',
    });
    const note = createQuickTextItem(90, 110, { text: 'Gain = -Rf / Rin' });
    const items = insertSectionFrameBehindForeground([note], sec);

    const svg = exportSketchRegionToSvgString(items, { x: 0, y: 0, width: 600, height: 420 }, '#f7f9fc');
    expect(svg).toContain('Op-Amp Stage');
    expect(svg).toContain('Gain = -Rf / Rin');

    const board: SketchBoardDocument = {
      id: 'sec-export-test',
      title: 'Section Export Test',
      accentColor: '#059669',
      backdrop: 'eng-grid',
      viewport: { panX: 0, panY: 0, zoom: 1 },
      items,
      updatedAt: Date.now(),
    };
    const pdfRes = await exportSketchBoardToVectorPdfBytes(board, {
      mode: 'single-poster',
      dpi: 150,
    });
    expect(pdfRes.pageCount).toBe(1);
    expect(pdfRes.vectorShapes).toBeGreaterThanOrEqual(1);
    expect(pdfRes.vectorTextBlocks).toBeGreaterThanOrEqual(2);
    const parsed = await PDFDocument.load(pdfRes.bytes);
    expect(parsed.getPageCount()).toBe(1);
  });
});
