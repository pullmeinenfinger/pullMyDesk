# pullMyDesk — Approved Roadmap

All items below are **approved** for upcoming implementation (100% local/offline, commercially safe MIT / Apache-2.0 / BSD licenses only, flat soft-pastel Light & Dark dual theme, full EN / TR / DE parity).

---

## 1. Canvas — Engineering Math, Graphing & Diagrams (Approved)

### 1.1 True 2D LaTeX Math Rendering (`math-block` upgrade)
- Upgrade `math-block` from inline Unicode formatting to **publication-grade 2D LaTeX typesetting** (stacked fractions, tall integrals/summations with upper/lower bounds, matrices, aligned multi-line equations).
- Preferred offline engine: **MathJax SVG (`mathjax-full`, Apache-2.0)** or **KaTeX (MIT)** — pure vector `<svg>` output for crisp infinite-canvas zoom, resize, SVG export, and Vector PDF export.

### 1.2 Interactive Engineering Plot / Graph Card (`plot-block`)
- **Function Mode:** Plot one or multiple `y = f(x)` curves (e.g. `1 / sqrt(1 + (x/1591)^2)`, damped sinusoids, transfer functions) with **Linear, Semi-Log (Bode), and Log-Log** axes, configurable domain (`xMin..xMax`, `yMin..yMax`), gridlines, legends, and drag-to-resize.
- **Data / CSV Mode:** Paste `x, y` lab measurements from Excel, Python, or an oscilloscope (line, scatter, bar, or step plots) with live editable data points.
- **LaTeX PGFPlots Bridge:** Parse basic `\addplot` coordinates/functions *in*, and provide a 1-click **"Copy PGFPlots LaTeX"** export *out* for lab reports / Overleaf.
- Full vector SVG & True Vector PDF export.

### 1.3 Diagram-as-Code Card (`diagram-block`)
- Paste concise text snippets (**Mermaid.js**, MIT and/or **Graphviz DOT** via `@viz-js/viz`, MIT) to render auto-laid-out, resizable vector SVG **state machines (FSMs), control block diagrams, digital logic flows, trees, and directed graphs** directly on the infinite canvas.

---

## 2. Full EN / TR / DE Translation Sweep (In Progress — Continue)
- Complete the full translation audit and sweep across all UI components and modular i18n sections (`src/i18n/sections/base.ts`, `m2OverlaysSigQr.ts`, `m3Processing.ts`, `m4EditorialAiOcr.ts`, `m5SecurityLedger.ts`, `m6AppViewerCanvas.ts`), prioritizing reading source code directly to match exact UI meaning.
- Verify strict `EN` / `TR` / `DE` key parity via `src/i18n/__tests__/i18nAndTheme.test.ts` and visual layout checks across all 3 languages.

---

## 3. Recently Completed (Included in Current Build)
- **Canvas Freeform Engineering Notetaking:** Code Block (12 languages, syntax highlighting, Dark/Light theme, 1-click Copy), Sticky Notes (6 pastel themes), Math Formula card (LaTeX-to-Unicode + 16 symbols + 6 presets), Interactive Lab Checklist, direct OS `Ctrl+V` clipboard paste (screenshots, auto-detected code, text), inline double-click editing, Floating Quick-Format & Quick Ink Bars, 5mm Engineering Graph Paper, and Engineering Lab Notebook starter.
- **Notebook → Section → Page (Canvas) 3-Level Folder Tree** in the Left Sidebar.
- **Drawable On-Canvas Section / Division Containers (`G`)** with sticky item containment (dragging a section moves all items placed inside it together) and **`Ctrl+F` Infinite Canvas Search & Jump-To Bar**.
