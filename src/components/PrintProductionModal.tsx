import React, { useEffect, useMemo, useState } from 'react';
import { useUiPreferences } from '../i18n/I18nContext';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileOutput,
  Grid3x3,
  LayoutGrid,
  Printer,
  Scissors,
  X,
} from 'lucide-react';
import type { PageMeta } from '../types/pdf';
import { renderPageThumbnail } from '../services/pdfEngine';
import {
  DEFAULT_BOOKLET_OPTIONS,
  DEFAULT_NUP_OPTIONS,
  DEFAULT_POSTER_OPTIONS,
  DEFAULT_STANDARD_PRINT_OPTIONS,
  SHEET_DIMENSIONS_PT,
  generateBookletPdf,
  generateNUpHandoutPdf,
  generatePosterTilesPdf,
  generateStandardPrintPdf,
  planBookletImposition,
  planNUpHandout,
  planPosterTiling,
  planStandardPrint,
  printPdfWithNativeDialog,
  ptToInches,
  type BookletOptions,
  type NUpHandoutOptions,
  type NUpPreset,
  type PosterTileOptions,
  type PrintOrientation,
  type PrintPageScope,
  type PrintSheetSizeId,
  type PrintStudioTab,
  type StandardPrintColorMode,
  type StandardPrintOptions,
  type StandardPrintScaling,
  type StandardPrintSubset,
} from '../services/printProductionEngine';

interface PrintProductionModalProps {
  isOpen: boolean;
  initialTab?: PrintStudioTab;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pdfProxy: PDFDocumentProxy | null;
  docRevision: number;
  pagesMeta: PageMeta[];
  activePageIndex: number;
  selectedPages: number[];
  onClose: () => void;
  onOpenGeneratedInWorkspace: (bytes: Uint8Array, outName: string, summary: string) => void;
  onToast: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadPdfBytes(bytes: Uint8Array, outName: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function openBrowserPrintDialog(bytes: Uint8Array, fallbackName: string, onToast: (m: string) => void) {
  try {
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '1px';
    iframe.style.height = '1px';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    iframe.src = url;
    document.body.appendChild(iframe);

    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        downloadPdfBytes(bytes, fallbackName);
        onToast(`Saved "${fallbackName}" for native OS printing`);
      }
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 60_000);
    };
  } catch {
    downloadPdfBytes(bytes, fallbackName);
    onToast(`Downloaded "${fallbackName}" for printing`);
  }
}

const SHEET_OPTIONS: PrintSheetSizeId[] = ['A4', 'Letter', 'Legal', 'A3', 'Tabloid'];

const NUP_PRESET_CARDS: {
  id: NUpPreset;
  title: string;
  desc: string;
  autoOrientation?: 'portrait' | 'landscape';
}[] = [
  { id: '2-up', title: '2-Up Side-by-Side', desc: '2 pages per sheet', autoOrientation: 'landscape' },
  { id: '4-up', title: '4-Up Compact', desc: '2 × 2 grid', autoOrientation: 'portrait' },
  { id: '3-slides-notes', title: '3 Slides + Notes', desc: 'Lecture ruled lines', autoOrientation: 'portrait' },
  { id: '6-up', title: '6-Up Deck', desc: '2 × 3 or 3 × 2', autoOrientation: 'portrait' },
  { id: '9-up', title: '9-Up Contact Sheet', desc: '3 × 3 dense proof', autoOrientation: 'portrait' },
  { id: 'custom', title: 'Custom Grid', desc: 'Any Cols × Rows' },
];

export const PrintProductionModal: React.FC<PrintProductionModalProps> = ({
  isOpen,
  initialTab = 'standard',
  fileName,
  sourceBytes,
  pdfProxy,
  docRevision,
  pagesMeta,
  activePageIndex,
  selectedPages,
  onClose,
  onOpenGeneratedInWorkspace,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const [tab, setTab] = useState<PrintStudioTab>(initialTab);
  const [busy, setBusy] = useState<boolean>(false);
  const [busyLabel, setBusyLabel] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Tab 0: Standard Print Dialog state
  const [stdOpts, setStdOpts] = useState<StandardPrintOptions>(DEFAULT_STANDARD_PRINT_OPTIONS);
  const [stdSheetIdx, setStdSheetIdx] = useState<number>(0);

  // Tab 1: N-Up state
  const [nupOpts, setNupOpts] = useState<NUpHandoutOptions>(DEFAULT_NUP_OPTIONS);
  const [nupSheetIdx, setNupSheetIdx] = useState<number>(0);

  // Tab 2: Booklet state
  const [bookletOpts, setBookletOpts] = useState<BookletOptions>(DEFAULT_BOOKLET_OPTIONS);
  const [bookletSpreadIdx, setBookletSpreadIdx] = useState<number>(0);

  // Tab 3: Poster Tile state
  const [posterOpts, setPosterOpts] = useState<PosterTileOptions>(DEFAULT_POSTER_OPTIONS);
  const [posterPageSlotIdx, setPosterPageSlotIdx] = useState<number>(0);
  const [highlightedTile, setHighlightedTile] = useState<{ r: number; c: number } | null>(null);

  // Cached low-res page thumbnails for instant interactive preview
  const [thumbMap, setThumbMap] = useState<Record<number, string>>({});

  const pageCount = pagesMeta.length;

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setErrorMsg('');
    setSuccessMsg('');
    setBusyLabel('');
    setStdSheetIdx(0);
    setNupSheetIdx(0);
    setBookletSpreadIdx(0);
    setPosterPageSlotIdx(0);
    setThumbMap({});

    if (selectedPages.length > 1) {
      setStdOpts((p) => ({ ...p, scope: 'selected' }));
      setNupOpts((p) => ({ ...p, scope: 'selected' }));
    } else {
      setStdOpts((p) => ({ ...p, scope: 'all' }));
      setNupOpts((p) => ({ ...p, scope: 'all' }));
    }
  }, [isOpen, initialTab, docRevision, selectedPages.length]);

  /* ---------------- Live Imposition Plans ---------------- */
  const nupPlan = useMemo(
    () => planNUpHandout(nupOpts, Math.max(1, pageCount), activePageIndex, selectedPages),
    [nupOpts, pageCount, activePageIndex, selectedPages]
  );

  const bookletPlan = useMemo(
    () => planBookletImposition(bookletOpts, Math.max(1, pageCount), activePageIndex, selectedPages),
    [bookletOpts, pageCount, activePageIndex, selectedPages]
  );

  const posterDims = useMemo(
    () =>
      pagesMeta.length > 0
        ? pagesMeta.map((m) => ({ width: m.width, height: m.height }))
        : [{ width: 595.28, height: 841.89 }],
    [pagesMeta]
  );

  const posterPlan = useMemo(
    () => planPosterTiling(posterOpts, posterDims, activePageIndex, selectedPages),
    [posterOpts, posterDims, activePageIndex, selectedPages]
  );

  const stdPlan = useMemo(
    () => planStandardPrint(stdOpts, posterDims, activePageIndex, selectedPages),
    [stdOpts, posterDims, activePageIndex, selectedPages]
  );

  const safeStdSheetIdx = Math.min(stdSheetIdx, Math.max(0, stdPlan.sheets.length - 1));
  const activeStdSheet = stdPlan.sheets[safeStdSheetIdx] || null;
  const safeNupSheetIdx = Math.min(nupSheetIdx, Math.max(0, nupPlan.sheets.length - 1));
  const safeBookletSpreadIdx = Math.min(
    bookletSpreadIdx,
    Math.max(0, bookletPlan.spreads.length - 1)
  );
  const safePosterSlotIdx = Math.min(posterPageSlotIdx, Math.max(0, posterPlan.pages.length - 1));
  const activePosterPagePlan = posterPlan.pages[safePosterSlotIdx] || posterPlan.pages[0];

  /* ---------------- Lazy-Render Needed Thumbnails for Active Preview ---------------- */
  useEffect(() => {
    if (!isOpen || !pdfProxy) return;

    const needed = new Set<number>();
    if (tab === 'standard') {
      if (activeStdSheet && activeStdSheet.sourcePageIndex < pdfProxy.numPages) {
        needed.add(activeStdSheet.sourcePageIndex);
      }
    } else if (tab === 'nup') {
      const slots = nupPlan.sheets[safeNupSheetIdx] || [];
      for (const sl of slots) {
        if (sl.sourcePageIndex !== null && sl.sourcePageIndex < pdfProxy.numPages) {
          needed.add(sl.sourcePageIndex);
        }
      }
    } else if (tab === 'booklet') {
      const sp = bookletPlan.spreads[safeBookletSpreadIdx];
      if (sp) {
        if (sp.leftSourcePage !== null && sp.leftSourcePage < pdfProxy.numPages) {
          needed.add(sp.leftSourcePage);
        }
        if (sp.rightSourcePage !== null && sp.rightSourcePage < pdfProxy.numPages) {
          needed.add(sp.rightSourcePage);
        }
      }
    } else if (tab === 'poster' && activePosterPagePlan) {
      if (activePosterPagePlan.sourcePageIndex < pdfProxy.numPages) {
        needed.add(activePosterPagePlan.sourcePageIndex);
      }
    }

    const toFetch = Array.from(needed).filter((idx) => !thumbMap[idx]);
    if (toFetch.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const pageIdx of toFetch) {
        if (cancelled) return;
        try {
          const url = await renderPageThumbnail(
            pdfProxy,
            docRevision,
            pageIdx,
            tab === 'poster' || tab === 'standard' ? 540 : 280
          );
          if (!cancelled) {
            setThumbMap((prev) => ({ ...prev, [pageIdx]: url }));
          }
        } catch {
          // ignore thumbnail error
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    pdfProxy,
    docRevision,
    tab,
    stdPlan,
    safeStdSheetIdx,
    activeStdSheet,
    nupPlan,
    safeNupSheetIdx,
    bookletPlan,
    safeBookletSpreadIdx,
    activePosterPagePlan,
    thumbMap,
  ]);

  if (!isOpen) return null;

  const baseSlug = fileName.replace(/\.pdf$/i, '') || 'Document';

  /* ---------------- Execution Handler ---------------- */
  const handleGenerate = async (action: 'download' | 'workspace' | 'print') => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    setBusyLabel('Preparing print job…');

    try {
      let outBytes: Uint8Array;
      let outName: string;
      let summary: string;

      if (tab === 'standard') {
        // When dispatching directly to the native printer, keep vector generation fast and apply
        // grayscale inside printPdfWithNativeDialog to avoid double-rasterizing!
        const effectiveOpts: StandardPrintOptions =
          action === 'print' ? { ...stdOpts, colorMode: 'color' } : stdOpts;
        const res = await generateStandardPrintPdf(
          sourceBytes,
          effectiveOpts,
          activePageIndex,
          selectedPages,
          baseSlug,
          (m) => setBusyLabel(m)
        );
        outBytes = res.pdfBytes;
        outName = `${baseSlug}-print.pdf`;
        summary = `Prepared ${res.plan.totalOutputSheets} print sheet(s)${
          stdOpts.copies > 1 ? ` (${stdOpts.copies} copies${stdOpts.collate ? ' collated' : ''})` : ''
        }${stdOpts.colorMode === 'grayscale' ? ' · Grayscale' : ''}`;
      } else if (tab === 'nup') {
        const res = await generateNUpHandoutPdf(
          sourceBytes,
          nupOpts,
          activePageIndex,
          selectedPages,
          baseSlug
        );
        outBytes = res.pdfBytes;
        const tag = nupOpts.preset === '3-slides-notes' ? 'lecture-notes' : nupOpts.preset;
        outName = `${baseSlug}-${tag}.pdf`;
        summary = `Imposed ${res.sourceCount} page(s) onto ${res.sheetCount} ${nupOpts.sheetSize} handout sheet(s)`;
      } else if (tab === 'booklet') {
        const res = await generateBookletPdf(
          sourceBytes,
          bookletOpts,
          activePageIndex,
          selectedPages,
          baseSlug
        );
        outBytes = res.pdfBytes;
        outName = `${baseSlug}-booklet.pdf`;
        summary = `Imposed ${res.plan.sourcePageCount} page(s) into ${res.plan.physicalPaperSheets} folded ${bookletOpts.sheetSize} duplex sheet(s) (${res.plan.spreads.length} spreads)`;
      } else {
        const res = await generatePosterTilesPdf(
          sourceBytes,
          posterOpts,
          activePageIndex,
          selectedPages,
          baseSlug
        );
        outBytes = res.pdfBytes;
        const p0 = res.plan.pages[0];
        outName = `${baseSlug}-poster-${p0 ? `${p0.cols}x${p0.rows}` : 'tiles'}.pdf`;
        summary = `Sliced into ${res.plan.totalTileSheets} printable ${posterOpts.sheetSize} poster tile(s)${
          posterOpts.includeAssemblyMapPage ? ' + Assembly Map' : ''
        }`;
      }

      if (action === 'download') {
        downloadPdfBytes(outBytes, outName);
        setSuccessMsg(`${summary} — saved "${outName}" (${formatBytes(outBytes.byteLength)})`);
        onToast(`Downloaded "${outName}"`);
      } else if (action === 'print') {
        try {
          await printPdfWithNativeDialog(outBytes, {
            title: outName,
            dpi: tab === 'standard' ? stdOpts.printDpi : 200,
            grayscale: tab === 'standard' && stdOpts.colorMode === 'grayscale',
            onProgress: (m) => setBusyLabel(m),
          });
          setSuccessMsg(`${summary} — sent to system Print dialog.`);
        } catch {
          openBrowserPrintDialog(outBytes, outName, onToast);
          setSuccessMsg(`${summary} — opened fallback browser Print dialog.`);
        }
      } else {
        onOpenGeneratedInWorkspace(outBytes, outName, summary);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Print imposition failed.');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  };

  /* ---------------- Shared Scope Selector Renderer ---------------- */
  const renderScopeSelector = (
    scope: PrintPageScope,
    customRange: string,
    allowCurrent: boolean,
    onChangeScope: (s: PrintPageScope) => void,
    onChangeRange: (r: string) => void
  ) => (
    <div className="print-control-block">
      <span className="print-label">{t.plSourcePages}</span>
      <div className="print-pill-row">
        {allowCurrent && (
          <button
            type="button"
            className={`print-mini-pill ${scope === 'current' ? 'active' : ''}`}
            onClick={() => onChangeScope('current')}
          >
            Current (p.{activePageIndex + 1})
          </button>
        )}
        <button
          type="button"
          className={`print-mini-pill ${scope === 'all' ? 'active' : ''}`}
          onClick={() => onChangeScope('all')}
        >
          All ({pageCount})
        </button>
        {selectedPages.length > 0 && (
          <button
            type="button"
            className={`print-mini-pill ${scope === 'selected' ? 'active' : ''}`}
            onClick={() => onChangeScope('selected')}
          >
            Selected ({selectedPages.length})
          </button>
        )}
        <button
          type="button"
          className={`print-mini-pill ${scope === 'range' ? 'active' : ''}`}
          onClick={() => onChangeScope('range')}
        >
          Range
        </button>
      </div>
      {scope === 'range' && (
        <input
          type="text"
          className="print-text-input"
          placeholder="e.g. 1-12, 15"
          value={customRange}
          onChange={(e) => onChangeRange(e.target.value)}
        />
      )}
    </div>
  );

  const activeBookletSpread = bookletPlan.spreads[safeBookletSpreadIdx];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="layout-studio-modal print-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge print-accent">
              <Printer size={18} />
            </div>
            <div>
              <h3>{t.plPrintDialogHandoutsBooklet}</h3>
              <span className="compress-sub">
                Direct OS printing (copies, odd/even, scale, grayscale) + vector N-Up handouts,
                duplex booklets & multi-sheet poster tiling
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* 4-Tab Switcher */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${tab === 'standard' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('standard');
            }}
          >
            <Printer size={15} />
            <span>{t.plPrintDocument}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'nup' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('nup');
            }}
          >
            <LayoutGrid size={15} />
            <span>{t.plNUpLectureHandouts}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'booklet' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('booklet');
            }}
          >
            <BookOpen size={15} />
            <span>{t.plSaddleStitchBooklet}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'poster' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('poster');
            }}
          >
            <Grid3x3 size={15} />
            <span>{t.plPosterTileSplitter}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="security-alert error">
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="security-alert success">
            <CheckCircle2 size={15} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* ============================================================
            TAB 0: STANDARD PRINT DIALOG (DIRECT OS PRINTER + LIVE PREVIEW)
           ============================================================ */}
        {tab === 'standard' && (
          <div className="print-studio-body">
            <div className="print-controls-col">
              {renderScopeSelector(
                stdOpts.scope,
                stdOpts.customRange,
                true,
                (scope) => {
                  setStdSheetIdx(0);
                  setStdOpts((p) => ({ ...p, scope }));
                },
                (customRange) => {
                  setStdSheetIdx(0);
                  setStdOpts((p) => ({ ...p, customRange }));
                }
              )}

              <div className="print-control-block">
                <span className="print-label">{t.plPageSubsetOrder}</span>
                <div className="print-pill-row">
                  {(['all', 'odd', 'even'] as StandardPrintSubset[]).map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      className={`print-mini-pill ${stdOpts.subset === sub ? 'active' : ''}`}
                      onClick={() => {
                        setStdSheetIdx(0);
                        setStdOpts((p) => ({ ...p, subset: sub }));
                      }}
                    >
                      {sub === 'all' ? 'All Pages' : sub === 'odd' ? 'Odd Only (1,3,5)' : 'Even Only (2,4,6)'}
                    </button>
                  ))}
                </div>
                <label className="print-check-row" style={{ marginTop: 6 }}>
                  <input
                    type="checkbox"
                    checked={stdOpts.reverseOrder}
                    onChange={(e) => {
                      setStdSheetIdx(0);
                      setStdOpts((p) => ({ ...p, reverseOrder: e.target.checked }));
                    }}
                  />
                  <span>{t.plReversePageOrderPrint}</span>
                </label>
              </div>

              <div className="print-two-col">
                <label className="print-field">
                  <span>{t.plCopies199}</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={stdOpts.copies}
                    onChange={(e) =>
                      setStdOpts((p) => ({
                        ...p,
                        copies: Math.max(1, Math.min(99, Number(e.target.value) || 1)),
                      }))
                    }
                  />
                </label>
                <div className="print-field">
                  <span>{t.plCollation}</span>
                  <label className="print-check-row" style={{ marginTop: 6 }}>
                    <input
                      type="checkbox"
                      checked={stdOpts.collate}
                      disabled={stdOpts.copies <= 1}
                      onChange={(e) => setStdOpts((p) => ({ ...p, collate: e.target.checked }))}
                    />
                    <span>{stdOpts.collate ? 'Collated (1,2,3…)' : 'Uncollated (1,1,2,2…)'}</span>
                  </label>
                </div>
              </div>

              <div className="print-two-col">
                <label className="print-field">
                  <span>{t.plPaperSize}</span>
                  <select
                    value={stdOpts.sheetSize}
                    onChange={(e) =>
                      setStdOpts((p) => ({
                        ...p,
                        sheetSize: e.target.value as 'auto' | PrintSheetSizeId,
                      }))
                    }
                  >
                    <option value="auto">{t.plAutoMatchPdfPage}</option>
                    {SHEET_OPTIONS.map((id) => (
                      <option key={id} value={id}>
                        {SHEET_DIMENSIONS_PT[id].label} ({SHEET_DIMENSIONS_PT[id].sizeDesc})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="print-field">
                  <span>{t.plOrientation}</span>
                  <select
                    value={stdOpts.orientation}
                    onChange={(e) =>
                      setStdOpts((p) => ({
                        ...p,
                        orientation: e.target.value as PrintOrientation,
                      }))
                    }
                  >
                    <option value="auto">{t.plAutoMatchPage}</option>
                    <option value="portrait">{t.plPortrait}</option>
                    <option value="landscape">{t.plLandscape}</option>
                  </select>
                </label>
              </div>

              <div className="print-control-block">
                <span className="print-label">{t.plPageSizingScaling}</span>
                <div className="print-pill-row">
                  {(
                    [
                      ['fit', 'Fit to Page'],
                      ['actual', 'Actual Size (100%)'],
                      ['shrink', 'Shrink Oversized'],
                      ['custom', 'Custom %'],
                    ] as [StandardPrintScaling, string][]
                  ).map(([modeId, label]) => (
                    <button
                      key={modeId}
                      type="button"
                      className={`print-mini-pill ${stdOpts.scalingMode === modeId ? 'active' : ''}`}
                      onClick={() => setStdOpts((p) => ({ ...p, scalingMode: modeId }))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {stdOpts.scalingMode === 'custom' && (
                  <label className="print-field" style={{ marginTop: 6 }}>
                    <span>Custom Scale: {stdOpts.customScalePercent}%</span>
                    <input
                      type="range"
                      min={25}
                      max={200}
                      step={5}
                      value={stdOpts.customScalePercent}
                      onChange={(e) =>
                        setStdOpts((p) => ({ ...p, customScalePercent: Number(e.target.value) }))
                      }
                    />
                  </label>
                )}
              </div>

              <div className="print-two-col">
                <label className="print-field">
                  <span>Safe Margin ({stdOpts.marginMm} mm)</span>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={1}
                    disabled={stdOpts.scalingMode === 'actual'}
                    value={stdOpts.marginMm}
                    onChange={(e) => setStdOpts((p) => ({ ...p, marginMm: Number(e.target.value) }))}
                  />
                </label>
                <div className="print-field">
                  <span>{t.plAlignment}</span>
                  <label className="print-check-row" style={{ marginTop: 6 }}>
                    <input
                      type="checkbox"
                      checked={stdOpts.centerOnPage}
                      onChange={(e) => setStdOpts((p) => ({ ...p, centerOnPage: e.target.checked }))}
                    />
                    <span>{t.plAutoCenterOnSheet}</span>
                  </label>
                </div>
              </div>

              <div className="print-two-col">
                <div className="print-field">
                  <span>{t.plColorMode}</span>
                  <div className="print-pill-row" style={{ marginTop: 4 }}>
                    {(
                      [
                        ['color', 'Full Color'],
                        ['grayscale', 'Grayscale / Eco B&W'],
                      ] as [StandardPrintColorMode, string][]
                    ).map(([cm, label]) => (
                      <button
                        key={cm}
                        type="button"
                        className={`print-mini-pill ${stdOpts.colorMode === cm ? 'active' : ''}`}
                        onClick={() => setStdOpts((p) => ({ ...p, colorMode: cm }))}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="print-field">
                  <span>{t.plPrintResolution}</span>
                  <select
                    value={stdOpts.printDpi}
                    onChange={(e) =>
                      setStdOpts((p) => ({
                        ...p,
                        printDpi: (Number(e.target.value) === 300 ? 300 : 200) as 200 | 300,
                      }))
                    }
                  >
                    <option value={200}>{t.pl200DpiFastStandard}</option>
                    <option value={300}>{t.pl300DpiUltraCrisp}</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Live Standard Print Sheet Preview */}
            <div className="print-preview-col">
              <div className="print-preview-head">
                <div className="print-summary-chips">
                  <span className="print-chip accent">
                    {stdPlan.totalOutputSheets} Output Sheet{stdPlan.totalOutputSheets === 1 ? '' : 's'}
                  </span>
                  {activeStdSheet && (
                    <span className="print-chip">
                      {Math.round((activeStdSheet.sheetWidthPt * 25.4) / 72)} ×{' '}
                      {Math.round((activeStdSheet.sheetHeightPt * 25.4) / 72)} mm
                    </span>
                  )}
                  <span className="print-chip">
                    {stdOpts.colorMode === 'grayscale' ? 'Grayscale B&W' : 'Full Color'}
                  </span>
                </div>

                {stdPlan.sheets.length > 1 && (
                  <div className="print-pager">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      disabled={safeStdSheetIdx <= 0}
                      onClick={() => setStdSheetIdx((i) => Math.max(0, i - 1))}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <span>
                      Sheet {safeStdSheetIdx + 1} / {stdPlan.sheets.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      disabled={safeStdSheetIdx >= stdPlan.sheets.length - 1}
                      onClick={() =>
                        setStdSheetIdx((i) => Math.min(stdPlan.sheets.length - 1, i + 1))
                      }
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </div>

              <div className="print-stage-center">
                {activeStdSheet ? (
                  (() => {
                    const ratio = activeStdSheet.sheetWidthPt / activeStdSheet.sheetHeightPt;
                    const maxW = 360;
                    const maxH = 380;
                    const boxW = ratio >= maxW / maxH ? maxW : Math.round(maxH * ratio);
                    const boxH = ratio >= maxW / maxH ? Math.round(maxW / ratio) : maxH;
                    const thumb = thumbMap[activeStdSheet.sourcePageIndex];
                    const marginXPct = (activeStdSheet.marginPt / activeStdSheet.sheetWidthPt) * 100;
                    const marginYPct = (activeStdSheet.marginPt / activeStdSheet.sheetHeightPt) * 100;
                    const drawLeftPct = (activeStdSheet.drawXPt / activeStdSheet.sheetWidthPt) * 100;
                    const drawTopPct =
                      ((activeStdSheet.sheetHeightPt -
                        activeStdSheet.drawYPt -
                        activeStdSheet.drawHeightPt) /
                        activeStdSheet.sheetHeightPt) *
                      100;
                    const drawWPct = (activeStdSheet.drawWidthPt / activeStdSheet.sheetWidthPt) * 100;
                    const drawHPct = (activeStdSheet.drawHeightPt / activeStdSheet.sheetHeightPt) * 100;

                    return (
                      <div
                        className="print-paper-mockup std-print-mockup"
                        style={{ width: boxW, height: boxH }}
                      >
                        {activeStdSheet.marginPt > 0 && (
                          <div
                            className="std-print-margin-guide"
                            style={{
                              left: `${marginXPct}%`,
                              right: `${marginXPct}%`,
                              top: `${marginYPct}%`,
                              bottom: `${marginYPct}%`,
                            }}
                          />
                        )}
                        <div
                          className="std-print-page-frame"
                          style={{
                            left: `${drawLeftPct}%`,
                            top: `${drawTopPct}%`,
                            width: `${drawWPct}%`,
                            height: `${drawHPct}%`,
                            filter: stdOpts.colorMode === 'grayscale' ? 'grayscale(100%)' : 'none',
                          }}
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={`Page ${activeStdSheet.sourcePageIndex + 1}`}
                            />
                          ) : (
                            <span className="slot-num">
                              Page {activeStdSheet.sourcePageIndex + 1}
                            </span>
                          )}
                        </div>
                        <span className="slot-caption">
                          p.{activeStdSheet.sourcePageIndex + 1} · {Math.round(activeStdSheet.scale * 100)}%
                          {stdOpts.copies > 1 ? ` · Copy ${activeStdSheet.copyIndex}` : ''}
                        </span>
                      </div>
                    );
                  })()
                ) : (
                  <div className="std-print-empty">
                    No pages match the selected page range / Odd-Even filter.
                  </div>
                )}
              </div>

              <div className="print-preview-footnote">
                {busy && busyLabel ? (
                  <strong>{busyLabel}</strong>
                ) : (
                  <span>
                    Clicking <strong>{t.plPrintNow}</strong> renders crisp {stdOpts.printDpi} DPI sheets
                    with exact paper dimensions and opens your system Print dialog directly.
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 1: N-UP LECTURE & SLIDE HANDOUTS
           ============================================================ */}
        {tab === 'nup' && (
          <div className="print-studio-body">
            <div className="print-controls-col">
              <div className="print-control-block">
                <span className="print-label">{t.plHandoutLayoutPreset}</span>
                <div className="print-preset-grid">
                  {NUP_PRESET_CARDS.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      className={`print-preset-card ${nupOpts.preset === card.id ? 'active' : ''}`}
                      onClick={() => {
                        setNupSheetIdx(0);
                        setNupOpts((prev) => ({
                          ...prev,
                          preset: card.id,
                          orientation: card.autoOrientation || prev.orientation,
                        }));
                      }}
                    >
                      <strong>{card.title}</strong>
                      <span>{card.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {nupOpts.preset === 'custom' && (
                <div className="print-two-col">
                  <label className="print-field">
                    <span>{t.plColumns16}</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={nupOpts.customCols}
                      onChange={(e) =>
                        setNupOpts((p) => ({ ...p, customCols: Number(e.target.value) || 2 }))
                      }
                    />
                  </label>
                  <label className="print-field">
                    <span>{t.plRows16}</span>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={nupOpts.customRows}
                      onChange={(e) =>
                        setNupOpts((p) => ({ ...p, customRows: Number(e.target.value) || 2 }))
                      }
                    />
                  </label>
                </div>
              )}

              <div className="print-two-col">
                <label className="print-field">
                  <span>{t.plPaperSize}</span>
                  <select
                    value={nupOpts.sheetSize}
                    onChange={(e) =>
                      setNupOpts((p) => ({ ...p, sheetSize: e.target.value as PrintSheetSizeId }))
                    }
                  >
                    {SHEET_OPTIONS.map((sz) => (
                      <option key={sz} value={sz}>
                        {SHEET_DIMENSIONS_PT[sz].label} ({SHEET_DIMENSIONS_PT[sz].sizeDesc})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="print-field">
                  <span>{t.plOrientation}</span>
                  <select
                    value={nupOpts.orientation}
                    onChange={(e) =>
                      setNupOpts((p) => ({
                        ...p,
                        orientation: e.target.value as 'portrait' | 'landscape',
                      }))
                    }
                  >
                    <option value="portrait">{t.plPortrait}</option>
                    <option value="landscape">{t.plLandscape}</option>
                  </select>
                </label>
              </div>

              {nupOpts.preset !== '3-slides-notes' && (
                <label className="print-field">
                  <span>{t.plPageReadingOrder}</span>
                  <select
                    value={nupOpts.pageOrder}
                    onChange={(e) =>
                      setNupOpts((p) => ({
                        ...p,
                        pageOrder: e.target.value as NUpHandoutOptions['pageOrder'],
                      }))
                    }
                  >
                    <option value="horizontal-ltr">{t.plHorizontalLeftRightTop}</option>
                    <option value="horizontal-rtl">{t.plHorizontalRtlRightLeft}</option>
                    <option value="vertical-ltr">{t.plVerticalColumnsTopDown}</option>
                  </select>
                </label>
              )}

              {nupOpts.preset === '3-slides-notes' && (
                <div className="print-two-col">
                  <label className="print-field">
                    <span>{t.plNotesHeaderTitle}</span>
                    <input
                      type="text"
                      value={nupOpts.notesHeaderTitle}
                      onChange={(e) =>
                        setNupOpts((p) => ({ ...p, notesHeaderTitle: e.target.value }))
                      }
                    />
                  </label>
                  <label className="print-field">
                    <span>Line Spacing ({nupOpts.notesLineSpacingMm} mm)</span>
                    <input
                      type="range"
                      min={5}
                      max={11}
                      step={0.5}
                      value={nupOpts.notesLineSpacingMm}
                      onChange={(e) =>
                        setNupOpts((p) => ({ ...p, notesLineSpacingMm: Number(e.target.value) }))
                      }
                    />
                  </label>
                </div>
              )}

              <div className="print-two-col">
                <label className="print-field">
                  <span>Sheet Margin ({nupOpts.marginMm} mm)</span>
                  <input
                    type="range"
                    min={4}
                    max={25}
                    step={1}
                    value={nupOpts.marginMm}
                    onChange={(e) =>
                      setNupOpts((p) => ({ ...p, marginMm: Number(e.target.value) }))
                    }
                  />
                </label>
                <label className="print-field">
                  <span>Cell Gap ({nupOpts.gapMm} mm)</span>
                  <input
                    type="range"
                    min={0}
                    max={18}
                    step={1}
                    value={nupOpts.gapMm}
                    onChange={(e) => setNupOpts((p) => ({ ...p, gapMm: Number(e.target.value) }))}
                  />
                </label>
              </div>

              <div className="print-checks-row">
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={nupOpts.drawCellBorder}
                    onChange={(e) =>
                      setNupOpts((p) => ({ ...p, drawCellBorder: e.target.checked }))
                    }
                  />
                  <span>{t.plDrawCrispSlideBorder}</span>
                </label>
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={nupOpts.showPageBadges}
                    onChange={(e) =>
                      setNupOpts((p) => ({ ...p, showPageBadges: e.target.checked }))
                    }
                  />
                  <span>{t.plShowPageCaption}</span>
                </label>
              </div>

              {renderScopeSelector(
                nupOpts.scope,
                nupOpts.customRange,
                false,
                (s) => {
                  setNupSheetIdx(0);
                  setNupOpts((p) => ({ ...p, scope: s }));
                },
                (r) => {
                  setNupSheetIdx(0);
                  setNupOpts((p) => ({ ...p, customRange: r }));
                }
              )}
            </div>

            {/* Live Sheet Preview */}
            <div className="print-preview-col">
              <div className="print-preview-bar">
                <span>
                  Output: <strong>{nupPlan.totalOutputSheets}</strong> {nupOpts.sheetSize} sheet(s)
                  ({nupPlan.perSheet} per sheet)
                </span>
                <div className="print-stepper">
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={safeNupSheetIdx <= 0}
                    onClick={() => setNupSheetIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span>
                    Sheet {safeNupSheetIdx + 1} / {nupPlan.totalOutputSheets}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={safeNupSheetIdx >= nupPlan.totalOutputSheets - 1}
                    onClick={() =>
                      setNupSheetIdx((i) => Math.min(nupPlan.totalOutputSheets - 1, i + 1))
                    }
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              <div className="print-stage-center">
                <div
                  className="print-paper-mockup"
                  style={{
                    aspectRatio: `${nupPlan.sheetWidthPt} / ${nupPlan.sheetHeightPt}`,
                    width:
                      nupPlan.sheetWidthPt >= nupPlan.sheetHeightPt
                        ? 'min(100%, 440px)'
                        : 'min(100%, 315px)',
                  }}
                >
                  {nupOpts.preset === '3-slides-notes' && (
                    <div className="print-mockup-notes-head">
                      <span>{nupOpts.notesHeaderTitle || 'Notes'}</span>
                      <span>
                        Sheet {safeNupSheetIdx + 1}/{nupPlan.totalOutputSheets}
                      </span>
                    </div>
                  )}

                  {(nupPlan.sheets[safeNupSheetIdx] || []).map((slot) => {
                    const leftPct = (slot.xPt / nupPlan.sheetWidthPt) * 100;
                    const widthPct = (slot.widthPt / nupPlan.sheetWidthPt) * 100;
                    const heightPct = (slot.heightPt / nupPlan.sheetHeightPt) * 100;
                    const topPct =
                      ((nupPlan.sheetHeightPt - slot.yPt - slot.heightPt) / nupPlan.sheetHeightPt) *
                      100;
                    const thumb =
                      slot.sourcePageIndex !== null ? thumbMap[slot.sourcePageIndex] : undefined;

                    return (
                      <React.Fragment key={slot.slotIndex}>
                        <div
                          className={`print-mockup-slot ${
                            nupOpts.drawCellBorder ? 'bordered' : ''
                          } ${slot.sourcePageIndex === null ? 'empty' : ''}`}
                          style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                            width: `${widthPct}%`,
                            height: `${heightPct}%`,
                          }}
                        >
                          {slot.sourcePageIndex !== null ? (
                            <>
                              {thumb ? (
                                <img src={thumb} alt={`Page ${slot.sourcePageIndex + 1}`} />
                              ) : (
                                <span className="slot-num">p.{slot.sourcePageIndex + 1}</span>
                              )}
                              {nupOpts.showPageBadges && (
                                <span className="slot-caption">Page {slot.sourcePageIndex + 1}</span>
                              )}
                            </>
                          ) : null}
                        </div>

                        {slot.notesRectPt && slot.sourcePageIndex !== null && (
                          <div
                            className="print-mockup-notes-lines"
                            style={{
                              left: `${(slot.notesRectPt.xPt / nupPlan.sheetWidthPt) * 100}%`,
                              top: `${
                                ((nupPlan.sheetHeightPt -
                                  slot.notesRectPt.yPt -
                                  slot.notesRectPt.heightPt) /
                                  nupPlan.sheetHeightPt) *
                                100
                              }%`,
                              width: `${(slot.notesRectPt.widthPt / nupPlan.sheetWidthPt) * 100}%`,
                              height: `${
                                (slot.notesRectPt.heightPt / nupPlan.sheetHeightPt) * 100
                              }%`,
                            }}
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: SADDLE-STITCH BOOKLET IMPOSITION
           ============================================================ */}
        {tab === 'booklet' && (
          <div className="print-studio-body">
            <div className="print-controls-col">
              <div className="print-two-col">
                <label className="print-field">
                  <span>{t.plPhysicalPaperSheetFolded}</span>
                  <select
                    value={bookletOpts.sheetSize}
                    onChange={(e) =>
                      setBookletOpts((p) => ({
                        ...p,
                        sheetSize: e.target.value as PrintSheetSizeId,
                      }))
                    }
                  >
                    <option value="A4">{t.plA4LandscapeFoldsTo}</option>
                    <option value="Letter">{t.plUsLetterFoldsTo}</option>
                    <option value="A3">{t.plA3LandscapeFoldsTo}</option>
                    <option value="Tabloid">{t.plTabloid1117Folds}</option>
                    <option value="Legal">{t.plUsLegalFoldsTo}</option>
                  </select>
                </label>

                <label className="print-field">
                  <span>{t.plSignatureFolding}</span>
                  <select
                    value={bookletOpts.signatureMode}
                    onChange={(e) => {
                      setBookletSpreadIdx(0);
                      setBookletOpts((p) => ({
                        ...p,
                        signatureMode: e.target.value as BookletOptions['signatureMode'],
                      }));
                    }}
                  >
                    <option value="all-in-one">{t.plSingleFoldBookletAll}</option>
                    <option value="16-page-sigs">{t.pl16PageSignatures4}</option>
                    <option value="32-page-sigs">{t.pl32PageSignatures8}</option>
                  </select>
                </label>
              </div>

              <div className="print-two-col">
                <label className="print-field">
                  <span>{t.plBindingDirection}</span>
                  <select
                    value={bookletOpts.bindingEdge}
                    onChange={(e) =>
                      setBookletOpts((p) => ({
                        ...p,
                        bindingEdge: e.target.value as BookletOptions['bindingEdge'],
                      }))
                    }
                  >
                    <option value="ltr-left">{t.plLeftEdgeSpineStandard}</option>
                    <option value="rtl-right">{t.plRightEdgeSpineRtl}</option>
                  </select>
                </label>

                <label className="print-field">
                  <span>{t.plDuplexPrinterFlipSetting}</span>
                  <select
                    value={bookletOpts.duplexFlip}
                    onChange={(e) =>
                      setBookletOpts((p) => ({
                        ...p,
                        duplexFlip: e.target.value as BookletOptions['duplexFlip'],
                      }))
                    }
                  >
                    <option value="short-edge">{t.plFlipOnShortEdge}</option>
                    <option value="long-edge-rotate-back">
                      Flip on Long Edge (Auto-Rotate Back 180°)
                    </option>
                  </select>
                </label>
              </div>

              <div className="print-three-col">
                <label className="print-field">
                  <span>Outer ({bookletOpts.outerMarginMm} mm)</span>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={bookletOpts.outerMarginMm}
                    onChange={(e) =>
                      setBookletOpts((p) => ({ ...p, outerMarginMm: Number(e.target.value) }))
                    }
                  />
                </label>
                <label className="print-field">
                  <span>Spine Gutter ({bookletOpts.spineGutterMm} mm)</span>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={bookletOpts.spineGutterMm}
                    onChange={(e) =>
                      setBookletOpts((p) => ({ ...p, spineGutterMm: Number(e.target.value) }))
                    }
                  />
                </label>
                <label className="print-field">
                  <span>Creep ({bookletOpts.creepPerSheetMm} mm/sh)</span>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={bookletOpts.creepPerSheetMm}
                    onChange={(e) =>
                      setBookletOpts((p) => ({ ...p, creepPerSheetMm: Number(e.target.value) }))
                    }
                  />
                </label>
              </div>

              <div className="print-checks-row">
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={bookletOpts.drawFoldGuide}
                    onChange={(e) =>
                      setBookletOpts((p) => ({ ...p, drawFoldGuide: e.target.checked }))
                    }
                  />
                  <span>{t.plCenterDashedFoldLine}</span>
                </label>
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={bookletOpts.keepLastPageAsBackCover}
                    onChange={(e) =>
                      setBookletOpts((p) => ({
                        ...p,
                        keepLastPageAsBackCover: e.target.checked,
                      }))
                    }
                  />
                  <span>{t.plKeepLastPageAs}</span>
                </label>
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={bookletOpts.drawSheetSignatureMarks}
                    onChange={(e) =>
                      setBookletOpts((p) => ({
                        ...p,
                        drawSheetSignatureMarks: e.target.checked,
                      }))
                    }
                  />
                  <span>{t.plPrintMicroSheetSig}</span>
                </label>
              </div>

              {renderScopeSelector(
                bookletOpts.scope,
                bookletOpts.customRange,
                false,
                (s) => {
                  setBookletSpreadIdx(0);
                  setBookletOpts((p) => ({ ...p, scope: s }));
                },
                (r) => {
                  setBookletSpreadIdx(0);
                  setBookletOpts((p) => ({ ...p, customRange: r }));
                }
              )}
            </div>

            {/* Live Booklet Spread & Signature Table */}
            <div className="print-preview-col">
              <div className="print-preview-bar">
                <span>
                  <strong>{bookletPlan.physicalPaperSheets}</strong> duplex paper sheet(s) •{' '}
                  {bookletPlan.paddedBookletPages} booklet pages
                  {bookletPlan.blankPagesAdded > 0 ? ` (+${bookletPlan.blankPagesAdded} blank)` : ''}
                </span>
                <div className="print-stepper">
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={safeBookletSpreadIdx <= 0}
                    onClick={() => setBookletSpreadIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span>
                    Spread {safeBookletSpreadIdx + 1} / {bookletPlan.spreads.length}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={safeBookletSpreadIdx >= bookletPlan.spreads.length - 1}
                    onClick={() =>
                      setBookletSpreadIdx((i) => Math.min(bookletPlan.spreads.length - 1, i + 1))
                    }
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              {activeBookletSpread && (
                <div className="print-stage-center compact">
                  <div
                    className="print-paper-mockup booklet-spread"
                    style={{
                      aspectRatio: `${bookletPlan.sheetWidthPt} / ${bookletPlan.sheetHeightPt}`,
                      width: 'min(100%, 420px)',
                    }}
                  >
                    <div className="booklet-half">
                      {activeBookletSpread.leftSourcePage !== null ? (
                        <>
                          {thumbMap[activeBookletSpread.leftSourcePage] ? (
                            <img
                              src={thumbMap[activeBookletSpread.leftSourcePage]}
                              alt={`p.${activeBookletSpread.leftSourcePage + 1}`}
                            />
                          ) : null}
                          <span className="booklet-page-chip">
                            Page {activeBookletSpread.leftSourcePage + 1}
                          </span>
                        </>
                      ) : (
                        <span className="booklet-blank-chip">{t.plBlankPad}</span>
                      )}
                    </div>

                    <div className="booklet-fold-line" title={t.plCenterSaddleStitchFold} />

                    <div className="booklet-half">
                      {activeBookletSpread.rightSourcePage !== null ? (
                        <>
                          {thumbMap[activeBookletSpread.rightSourcePage] ? (
                            <img
                              src={thumbMap[activeBookletSpread.rightSourcePage]}
                              alt={`p.${activeBookletSpread.rightSourcePage + 1}`}
                            />
                          ) : null}
                          <span className="booklet-page-chip">
                            Page {activeBookletSpread.rightSourcePage + 1}
                          </span>
                        </>
                      ) : (
                        <span className="booklet-blank-chip">{t.plBlankPad}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Clickable Sheet Imposition Map */}
              <div className="booklet-map-list">
                {bookletPlan.spreads.map((sp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`booklet-map-row ${idx === safeBookletSpreadIdx ? 'active' : ''}`}
                    onClick={() => setBookletSpreadIdx(idx)}
                  >
                    <span className="bm-sheet">
                      {bookletPlan.signatureCount > 1 ? `Sig ${sp.signatureNumber} • ` : ''}
                      Sheet {sp.sheetInSignature}
                    </span>
                    <span className={`bm-side ${sp.side}`}>{sp.side.toUpperCase()}</span>
                    <span className="bm-pair">
                      [{sp.leftSourcePage !== null ? `p.${sp.leftSourcePage + 1}` : 'Blank'} |{' '}
                      {sp.rightSourcePage !== null ? `p.${sp.rightSourcePage + 1}` : 'Blank'}]
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: POSTER TILE SPLITTER (MULTI-SHEET CUT & GLUE)
           ============================================================ */}
        {tab === 'poster' && (
          <div className="print-studio-body">
            <div className="print-controls-col">
              <div className="print-control-block">
                <span className="print-label">{t.plPosterSizingMode}</span>
                <div className="print-pill-row">
                  <button
                    type="button"
                    className={`print-mini-pill ${posterOpts.sizingMode === 'grid' ? 'active' : ''}`}
                    onClick={() => setPosterOpts((p) => ({ ...p, sizingMode: 'grid' }))}
                  >
                    Grid Sheets (Cols × Rows)
                  </button>
                  <button
                    type="button"
                    className={`print-mini-pill ${
                      posterOpts.sizingMode === 'scale' ? 'active' : ''
                    }`}
                    onClick={() => setPosterOpts((p) => ({ ...p, sizingMode: 'scale' }))}
                  >
                    Exact Physical Scale (%)
                  </button>
                </div>
              </div>

              {posterOpts.sizingMode === 'grid' ? (
                <>
                  <div className="print-pill-row">
                    {[
                      { c: 2, r: 2, label: '2 × 2 (4 Sheets)' },
                      { c: 3, r: 3, label: '3 × 3 (9 Sheets)' },
                      { c: 4, r: 4, label: '4 × 4 (16 Sheets)' },
                      { c: 3, r: 2, label: '3 × 2 Wall' },
                    ].map((pr) => (
                      <button
                        key={pr.label}
                        type="button"
                        className={`print-mini-pill ${
                          posterOpts.cols === pr.c && posterOpts.rows === pr.r ? 'active' : ''
                        }`}
                        onClick={() =>
                          setPosterOpts((p) => ({ ...p, cols: pr.c, rows: pr.r }))
                        }
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                  <div className="print-two-col">
                    <label className="print-field">
                      <span>{t.plColumns110}</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={posterOpts.cols}
                        onChange={(e) =>
                          setPosterOpts((p) => ({
                            ...p,
                            cols: Math.max(1, Math.min(10, Number(e.target.value) || 2)),
                          }))
                        }
                      />
                    </label>
                    <label className="print-field">
                      <span>{t.plRows110}</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={posterOpts.rows}
                        onChange={(e) =>
                          setPosterOpts((p) => ({
                            ...p,
                            rows: Math.max(1, Math.min(10, Number(e.target.value) || 2)),
                          }))
                        }
                      />
                    </label>
                  </div>
                </>
              ) : (
                <div className="print-control-block">
                  <div className="print-pill-row">
                    {[150, 200, 300, 400].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className={`print-mini-pill ${
                          posterOpts.scalePercent === pct ? 'active' : ''
                        }`}
                        onClick={() => setPosterOpts((p) => ({ ...p, scalePercent: pct }))}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                  <label className="print-field">
                    <span>Exact Physical Scale ({posterOpts.scalePercent}%)</span>
                    <input
                      type="range"
                      min={100}
                      max={800}
                      step={10}
                      value={posterOpts.scalePercent}
                      onChange={(e) =>
                        setPosterOpts((p) => ({ ...p, scalePercent: Number(e.target.value) }))
                      }
                    />
                  </label>
                </div>
              )}

              <div className="print-two-col">
                <label className="print-field">
                  <span>{t.plPrinterTileSheet}</span>
                  <select
                    value={posterOpts.sheetSize}
                    onChange={(e) =>
                      setPosterOpts((p) => ({
                        ...p,
                        sheetSize: e.target.value as PrintSheetSizeId,
                      }))
                    }
                  >
                    {SHEET_OPTIONS.map((sz) => (
                      <option key={sz} value={sz}>
                        {SHEET_DIMENSIONS_PT[sz].label} ({SHEET_DIMENSIONS_PT[sz].sizeDesc})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="print-field">
                  <span>{t.plTileOrientation}</span>
                  <select
                    value={posterOpts.orientation}
                    onChange={(e) =>
                      setPosterOpts((p) => ({
                        ...p,
                        orientation: e.target.value as PosterTileOptions['orientation'],
                      }))
                    }
                  >
                    <option value="auto">{t.plAutoMatchPosterAspect}</option>
                    <option value="portrait">{t.plPortraitSheets}</option>
                    <option value="landscape">{t.plLandscapeSheets}</option>
                  </select>
                </label>
              </div>

              <div className="print-two-col">
                <label className="print-field">
                  <span>Glue / Tape Overlap ({posterOpts.overlapMm} mm)</span>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={1}
                    value={posterOpts.overlapMm}
                    onChange={(e) =>
                      setPosterOpts((p) => ({ ...p, overlapMm: Number(e.target.value) }))
                    }
                  />
                </label>
                <label className="print-field">
                  <span>Printer Safe Margin ({posterOpts.printerMarginMm} mm)</span>
                  <input
                    type="range"
                    min={4}
                    max={20}
                    step={1}
                    value={posterOpts.printerMarginMm}
                    onChange={(e) =>
                      setPosterOpts((p) => ({ ...p, printerMarginMm: Number(e.target.value) }))
                    }
                  />
                </label>
              </div>

              <div className="print-checks-row">
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={posterOpts.drawCutMarks}
                    onChange={(e) =>
                      setPosterOpts((p) => ({ ...p, drawCutMarks: e.target.checked }))
                    }
                  />
                  <span>
                    <Scissors size={12} style={{ display: 'inline', marginRight: 4 }} />
                    Corner crop marks & overlap seams
                  </span>
                </label>
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={posterOpts.drawTileLabels}
                    onChange={(e) =>
                      setPosterOpts((p) => ({ ...p, drawTileLabels: e.target.checked }))
                    }
                  />
                  <span>{t.plMarginRCLabels}</span>
                </label>
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={posterOpts.includeAssemblyMapPage}
                    onChange={(e) =>
                      setPosterOpts((p) => ({ ...p, includeAssemblyMapPage: e.target.checked }))
                    }
                  />
                  <span>{t.plIncludePage1Master}</span>
                </label>
              </div>

              {renderScopeSelector(
                posterOpts.scope,
                posterOpts.customRange,
                true,
                (s) => {
                  setPosterPageSlotIdx(0);
                  setPosterOpts((p) => ({ ...p, scope: s }));
                },
                (r) => {
                  setPosterPageSlotIdx(0);
                  setPosterOpts((p) => ({ ...p, customRange: r }));
                }
              )}
            </div>

            {/* Live Poster Tile Assembly Blueprint Preview */}
            <div className="print-preview-col">
              {activePosterPagePlan && (
                <>
                  <div className="print-preview-bar">
                    <span>
                      <strong>
                        {activePosterPagePlan.cols} × {activePosterPagePlan.rows} ={' '}
                        {activePosterPagePlan.cols * activePosterPagePlan.rows}
                      </strong>{' '}
                      {posterOpts.sheetSize} tiles • Assembled:{' '}
                      <strong>
                        {activePosterPagePlan.assembledWidthMm} ×{' '}
                        {activePosterPagePlan.assembledHeightMm} mm
                      </strong>{' '}
                      ({ptToInches(activePosterPagePlan.posterTotalWidthPt).toFixed(1)}″ ×{' '}
                      {ptToInches(activePosterPagePlan.posterTotalHeightPt).toFixed(1)}″ •{' '}
                      {Math.round(activePosterPagePlan.scaleFactor * 100)}%)
                    </span>
                    {posterPlan.pages.length > 1 && (
                      <div className="print-stepper">
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          disabled={safePosterSlotIdx <= 0}
                          onClick={() => setPosterPageSlotIdx((i) => Math.max(0, i - 1))}
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span>
                          p.{activePosterPagePlan.sourcePageIndex + 1} ({safePosterSlotIdx + 1}/
                          {posterPlan.pages.length})
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          disabled={safePosterSlotIdx >= posterPlan.pages.length - 1}
                          onClick={() =>
                            setPosterPageSlotIdx((i) =>
                              Math.min(posterPlan.pages.length - 1, i + 1)
                            )
                          }
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="print-stage-center">
                    {(() => {
                      const pPlan = activePosterPagePlan;
                      const gridCapW =
                        pPlan.tileLiveWidthPt + Math.max(0, pPlan.cols - 1) * pPlan.stepXPt;
                      const gridCapH =
                        pPlan.tileLiveHeightPt + Math.max(0, pPlan.rows - 1) * pPlan.stepYPt;
                      const offX = (gridCapW - pPlan.posterTotalWidthPt) / 2;
                      const offY = (gridCapH - pPlan.posterTotalHeightPt) / 2;
                      const posterThumb = thumbMap[pPlan.sourcePageIndex];

                      return (
                        <div
                          className="poster-assembly-stage"
                          style={{
                            aspectRatio: `${gridCapW} / ${gridCapH}`,
                            width:
                              gridCapW >= gridCapH ? 'min(100%, 430px)' : 'min(100%, 315px)',
                          }}
                        >
                          {/* Underlying Scaled Poster Artwork */}
                          <div
                            className="poster-artwork-rect"
                            style={{
                              left: `${(offX / gridCapW) * 100}%`,
                              top: `${(offY / gridCapH) * 100}%`,
                              width: `${(pPlan.posterTotalWidthPt / gridCapW) * 100}%`,
                              height: `${(pPlan.posterTotalHeightPt / gridCapH) * 100}%`,
                            }}
                          >
                            {posterThumb ? (
                              <img
                                src={posterThumb}
                                alt={`Page ${pPlan.sourcePageIndex + 1}`}
                              />
                            ) : (
                              <span className="slot-num">Page {pPlan.sourcePageIndex + 1}</span>
                            )}
                          </div>

                          {/* Tile Sheet Windows + Overlap Glue Seams */}
                          {Array.from({ length: pPlan.rows }).map((_, r) =>
                            Array.from({ length: pPlan.cols }).map((__, c) => {
                              const leftPct = ((c * pPlan.stepXPt) / gridCapW) * 100;
                              const topPct = ((r * pPlan.stepYPt) / gridCapH) * 100;
                              const wPct = (pPlan.tileLiveWidthPt / gridCapW) * 100;
                              const hPct = (pPlan.tileLiveHeightPt / gridCapH) * 100;
                              const isHot =
                                highlightedTile?.r === r && highlightedTile?.c === c;

                              return (
                                <div
                                  key={`${r}-${c}`}
                                  className={`poster-tile-cell ${isHot ? 'hovered' : ''}`}
                                  style={{
                                    left: `${leftPct}%`,
                                    top: `${topPct}%`,
                                    width: `${wPct}%`,
                                    height: `${hPct}%`,
                                  }}
                                  onMouseEnter={() => setHighlightedTile({ r, c })}
                                  onMouseLeave={() => setHighlightedTile(null)}
                                >
                                  <span className="poster-tile-tag">
                                    R{r + 1}-C{c + 1}
                                  </span>
                                </div>
                              );
                            })
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="security-footer-bar">
          <span className="compress-sub">
            {busy && busyLabel ? (
              <strong>{busyLabel}</strong>
            ) : (
              <>
                Tip: In your OS print dialog, choose <strong>{t.pl100ActualSize}</strong> so margins,
                booklets &amp; scaled posters print true-to-scale.
              </>
            )}
          </span>
          <div className="security-footer-btns">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!sourceBytes || busy}
              onClick={() => handleGenerate('workspace')}
              title={t.plOpenThePrintReady}
            >
              <FileOutput size={15} />
              <span>{t.plOpenInEditor}</span>
            </button>
            <button
              type="button"
              className={`btn ${tab === 'standard' ? 'btn-secondary' : 'btn-primary'} btn-sm`}
              disabled={!sourceBytes || busy}
              onClick={() => handleGenerate('download')}
            >
              <Download size={15} />
              <span>
                {busy && tab !== 'standard'
                  ? 'Imposing Vector PDF…'
                  : tab === 'standard'
                  ? 'Save Print PDF'
                  : tab === 'nup'
                  ? 'Download Handout PDF'
                  : tab === 'booklet'
                  ? 'Download Booklet PDF'
                  : 'Download Poster Tiles PDF'}
              </span>
            </button>
            <button
              type="button"
              className={`btn ${tab === 'standard' ? 'btn-primary' : 'btn-secondary'} btn-sm`}
              disabled={!sourceBytes || busy}
              onClick={() => handleGenerate('print')}
              title={t.plRenderPrintSheetsAnd}
            >
              <Printer size={15} />
              <span>{busy ? 'Preparing Print…' : 'Print Now…'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
