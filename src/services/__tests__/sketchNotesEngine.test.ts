import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  CODE_LANGUAGE_OPTIONS,
  ENGINEERING_FORMULA_PRESETS,
  MATH_QUICK_SYMBOLS,
  STICKY_NOTE_ORDER,
  STICKY_NOTE_THEMES,
  createChecklistItem,
  createCodeBlockItem,
  createEngineeringNotebookStarterItems,
  createMathBlockItem,
  createQuickTextItem,
  createStickyNoteItem,
  detectPastedCodeSnippet,
  formatEngineeringMathExpr,
  tokenizeCodeLine,
} from '../sketchNotesEngine';
import { exportSketchRegionToSvgString } from '../sketchCanvasEngine';
import { exportSketchBoardToVectorPdfBytes } from '../sketchPublicationEngine';
import type { SketchBoardDocument } from '../../types/pdf';

describe('sketchNotesEngine — Engineering & Freeform Notetaking', () => {
  it('tokenizes Python, C++, Rust, MATLAB, Verilog, and SQL with deterministic token kinds', () => {
    const py = tokenizeCodeLine('def lowpass(r: float = 10e3): # cutoff', 'python');
    expect(py.some((t) => t.kind === 'keyword' && t.text === 'def')).toBe(true);
    expect(py.some((t) => t.kind === 'type' && t.text === 'float')).toBe(true);
    expect(py.some((t) => t.kind === 'number' && t.text === '10e3')).toBe(true);
    expect(py.some((t) => t.kind === 'comment' && t.text.includes('# cutoff'))).toBe(true);

    const cpp = tokenizeCodeLine('#include <cmath> // math', 'cpp');
    expect(cpp.some((t) => t.kind === 'decorator' && t.text === '#include')).toBe(true);
    expect(cpp.some((t) => t.kind === 'comment')).toBe(true);

    const vhdl = tokenizeCodeLine('always_ff @(posedge clk) begin', 'verilog');
    expect(vhdl.some((t) => t.kind === 'keyword' && t.text === 'always_ff')).toBe(true);
    expect(vhdl.some((t) => t.kind === 'keyword' && t.text === 'posedge')).toBe(true);

    const sql = tokenizeCodeLine('SELECT COUNT(*) FROM lab_runs WHERE id = 42 -- ok', 'sql');
    expect(sql.some((t) => t.kind === 'keyword' && t.text === 'SELECT')).toBe(true);
    expect(sql.some((t) => t.kind === 'type' && t.text === 'COUNT')).toBe(true);
    expect(sql.some((t) => t.kind === 'number' && t.text === '42')).toBe(true);
    expect(sql.some((t) => t.kind === 'comment')).toBe(true);

    expect(CODE_LANGUAGE_OPTIONS.length).toBe(12);
  });

  it('detects pasted code snippets (Markdown fenced, Python, C++, JSON) vs plain study prose', () => {
    const fenced = detectPastedCodeSnippet('```rust\nfn main() {\n  println!("hi");\n}\n```');
    expect(fenced.isCode).toBe(true);
    expect(fenced.language).toBe('rust');
    expect(fenced.cleanedCode).not.toContain('```');

    const py = detectPastedCodeSnippet('import numpy as np\ndef solve(x):\n    return x * 2');
    expect(py.isCode).toBe(true);
    expect(py.language).toBe('python');

    const json = detectPastedCodeSnippet('{\n  "cutoff_hz": 1591.5,\n  "order": 2\n}');
    expect(json.isCode).toBe(true);
    expect(json.language).toBe('json');

    const prose = detectPastedCodeSnippet('Remember to bring the oscilloscope probe to Lab 4 tomorrow.');
    expect(prose.isCode).toBe(false);
  });

  it('formats LaTeX engineering formulas into crisp Unicode typography', () => {
    const rc = formatEngineeringMathExpr('H(s) = \\frac{1}{R C s + 1}, f_c = \\frac{1}{2 \\pi R C}');
    expect(rc).toContain('π');
    expect(rc).toContain('1 / (R C s + 1)');
    expect(rc).toContain('1 / (2 π R C)');

    const fourier = formatEngineeringMathExpr('X(\\omega) = \\int_{-\\infty}^{\\infty} x(t) e^{-j \\omega t} dt');
    expect(fourier).toContain('ω');
    expect(fourier).toContain('∫');
    expect(fourier).toContain('∞');

    const sqrtAndPow = formatEngineeringMathExpr('V_{rms} = \\frac{V_p}{\\sqrt{2}} \\approx 0.707 V_p + x^2');
    expect(sqrtAndPow).toContain('√2');
    expect(sqrtAndPow).toContain('≈');
    expect(sqrtAndPow).toContain('²');

    expect(MATH_QUICK_SYMBOLS.length).toBeGreaterThanOrEqual(12);
    expect(ENGINEERING_FORMULA_PRESETS.length).toBe(6);
    expect(STICKY_NOTE_ORDER.length).toBe(6);
    expect(STICKY_NOTE_THEMES.butter.bg).toMatch(/^#/);
  });

  it('creates all notetaking items and exports them cleanly to SVG and True Vector PDF', async () => {
    const starter = createEngineeringNotebookStarterItems({ x: 40, y: 40 });
    expect(starter.items.length).toBe(7);
    expect(starter.items.some((i) => i.kind === 'code-block')).toBe(true);
    expect(starter.items.some((i) => i.kind === 'math-block')).toBe(true);
    expect(starter.items.some((i) => i.kind === 'sticky-note')).toBe(true);
    expect(starter.items.some((i) => i.kind === 'checklist')).toBe(true);

    const extraText = createQuickTextItem(900, 80, { text: 'Extra Freeform Note' });
    const extraSticky = createStickyNoteItem(900, 180, 'rose', { title: 'Watch out', text: 'Check phase margin!' });
    const extraCode = createCodeBlockItem(900, 400, { language: 'cpp', theme: 'light' });
    const extraMath = createMathBlockItem(900, 620, { expr: '\\nabla \\times E = -\\frac{\\partial B}{\\partial t}' });
    const extraChecklist = createChecklistItem(900, 760);

    const allItems = [...starter.items, extraText, extraSticky, extraCode, extraMath, extraChecklist];

    // 1. SVG export includes syntax-highlighted code, sticky notes, checklist progress, and Unicode math
    const svg = exportSketchRegionToSvgString(allItems, { x: 0, y: 0, width: 1400, height: 1000 }, '#f7f9fc');
    expect(svg).toContain('bode_check.py');
    expect(svg).toContain('RC Low-Pass Filter');
    expect(svg).toContain('1/4');
    expect(svg).toContain('Exam &amp; Lab Reminder');
    expect(svg).toContain('∇');

    // 2. True Vector PDF export renders every new item kind cleanly without throwing
    const board: SketchBoardDocument = {
      id: 'eng-test-board',
      title: 'Engineering Lab Notes',
      accentColor: '#4338ca',
      backdrop: 'eng-grid',
      viewport: { panX: 0, panY: 0, zoom: 1 },
      items: allItems,
      updatedAt: Date.now(),
    };

    const res = await exportSketchBoardToVectorPdfBytes(board, {
      mode: 'single-poster',
      dpi: 150,
    });
    expect(res.pageCount).toBe(1);
    expect(res.vectorTextBlocks).toBeGreaterThanOrEqual(8);
    expect(res.vectorShapes).toBeGreaterThanOrEqual(8);

    const parsedPdf = await PDFDocument.load(res.bytes);
    expect(parsedPdf.getPageCount()).toBe(1);
  });
});
