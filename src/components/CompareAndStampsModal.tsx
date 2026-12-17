import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  ExternalLink,
  Eye,
  FileDiff,
  FileSpreadsheet,
  FileUp,
  GitCompare,
  Layers,
  Link2,
  Move,
  Search,
  Sparkles,
  SplitSquareHorizontal,
  Stamp,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DiffChangeItem,
  DiffChangeKind,
  DynamicStampOptions,
  DynamicStampPreset,
  OpenDocumentTab,
  PdfPageDiffReport,
  RedlineExportLayout,
  SavedSignature,
  VaultFontEntry,
} from '../types/pdf';
import { renderDynamicStampDataUrl } from '../services/reviewAndDiffEngine';
import {
  buildExportableRedlinePdf,
  compareTwoPdfDocumentsV2,
  exportDiffChangeLogCsv,
  filterDiffChanges,
  generateSampleRevisedPdfV2,
  type DiffDocumentSummary,
} from '../services/pdfDiffStudioEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import type { formatI18n, UiDictionary } from '../i18n/translations';

/* ============================================================================
 * 1. Dynamic Business Rubber Stamp Studio Modal
 * ========================================================================== */
interface DynamicStampModalProps {
  isOpen: boolean;
  activePageNumber: number;
  onClose: () => void;
  onPlaceStampOnPage: (dataUrl: string, aspectRatio: number, label: string) => void;
  onSaveStampToVault: (sig: SavedSignature) => void;
}

const STAMP_PRESETS: { id: DynamicStampPreset; scheme: DynamicStampOptions['colorScheme'] }[] = [
  { id: 'APPROVED', scheme: 'emerald' },
  { id: 'PAID', scheme: 'emerald' },
  { id: 'RECEIVED', scheme: 'cobalt' },
  { id: 'REVIEWED', scheme: 'cobalt' },
  { id: 'CONFIDENTIAL', scheme: 'crimson' },
  { id: 'VOID', scheme: 'crimson' },
  { id: 'FINAL', scheme: 'violet' },
  { id: 'CUSTOM', scheme: 'cobalt' },
];

function getStampPresetLabel(preset: DynamicStampPreset, t: UiDictionary): string {
  switch (preset) {
    case 'APPROVED':
      return t.stampPresetApproved;
    case 'PAID':
      return t.stampPresetPaid;
    case 'RECEIVED':
      return t.stampPresetReceived;
    case 'REVIEWED':
      return t.stampPresetReviewed;
    case 'CONFIDENTIAL':
      return t.stampPresetConfidential;
    case 'VOID':
      return t.stampPresetVoid;
    case 'FINAL':
      return t.stampPresetFinal;
    case 'CUSTOM':
      return t.stampPresetCustom;
  }
}

export const DynamicStampModal: React.FC<DynamicStampModalProps> = ({
  isOpen,
  activePageNumber,
  onClose,
  onPlaceStampOnPage,
  onSaveStampToVault,
}) => {
  const { t, fmt, locale } = useUiPreferences();
  const [opts, setOpts] = useState<DynamicStampOptions>(() => ({
    preset: 'APPROVED',
    customTitle: t.stampDefaultCustomTitle,
    subtitleName: t.stampDefaultSubtitle,
    includeDate: true,
    colorScheme: 'emerald',
  }));
  const customTitleDirtyRef = useRef<boolean>(false);
  const subtitleDirtyRef = useRef<boolean>(false);

  useEffect(() => {
    setOpts((prev) => {
      const nextCustom = customTitleDirtyRef.current ? prev.customTitle : t.stampDefaultCustomTitle;
      const nextSub = subtitleDirtyRef.current ? prev.subtitleName : t.stampDefaultSubtitle;
      if (nextCustom === prev.customTitle && nextSub === prev.subtitleName) return prev;
      return { ...prev, customTitle: nextCustom, subtitleName: nextSub };
    });
  }, [t.stampDefaultCustomTitle, t.stampDefaultSubtitle]);

  const renderOpts = useMemo<DynamicStampOptions>(() => {
    if (opts.preset !== 'CUSTOM' && locale !== 'en') {
      return {
        ...opts,
        preset: 'CUSTOM',
        customTitle: getStampPresetLabel(opts.preset, t),
      };
    }
    if (opts.preset === 'CUSTOM' && locale !== 'en') {
      const titleText = opts.customTitle.trim()
        ? opts.customTitle.toLocaleUpperCase(locale)
        : t.stampPresetApproved;
      return { ...opts, customTitle: titleText };
    }
    return opts;
  }, [opts, locale, t]);

  const stampRender = useMemo(() => renderDynamicStampDataUrl(renderOpts), [renderOpts]);

  const displayStampTitle = (
    opts.preset === 'CUSTOM'
      ? opts.customTitle.trim() || t.stampPresetApproved
      : getStampPresetLabel(opts.preset, t)
  ).toLocaleUpperCase(locale);
  const stampDisplayLabel = fmt(t.stampSavedLabel, { title: displayStampTitle });

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="security-studio-modal"
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge security-accent">
              <Stamp size={18} />
            </div>
            <div>
              <h3>{t.stampModalTitle}</h3>
              <span className="compress-sub">{t.stampModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            title={t.stampCloseBtn}
            aria-label={t.stampCloseBtn}
          >
            <X size={18} />
          </button>
        </div>

        <div className="security-preset-strip">
          {STAMP_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn btn-xs ${
                opts.preset === p.id ? 'btn-primary' : 'btn-secondary'
              }`}
              onClick={() =>
                setOpts((prev) => ({ ...prev, preset: p.id, colorScheme: p.scheme }))
              }
            >
              {getStampPresetLabel(p.id, t)}
            </button>
          ))}
        </div>

        <div className="security-two-col">
          <div className="security-card">
            {opts.preset === 'CUSTOM' && (
              <label className="ocr-field">
                <span>{t.stampCustomHeadingLabel}</span>
                <input
                  type="text"
                  value={opts.customTitle}
                  onChange={(e) => {
                    customTitleDirtyRef.current = true;
                    setOpts((p) => ({ ...p, customTitle: e.target.value }));
                  }}
                  className="text-input"
                  placeholder={t.stampCustomHeadingPlaceholder}
                />
              </label>
            )}

            <label className="ocr-field">
              <span>{t.stampSubtitleLabel}</span>
              <input
                type="text"
                value={opts.subtitleName}
                onChange={(e) => {
                  subtitleDirtyRef.current = true;
                  setOpts((p) => ({ ...p, subtitleName: e.target.value }));
                }}
                className="text-input"
                placeholder={t.stampSubtitlePlaceholder}
              />
            </label>

            <label className="ocr-field">
              <span>{t.stampInkPaletteLabel}</span>
              <select
                value={opts.colorScheme}
                onChange={(e) =>
                  setOpts((p) => ({
                    ...p,
                    colorScheme: e.target.value as DynamicStampOptions['colorScheme'],
                  }))
                }
                className="select-input"
              >
                <option value="emerald">{t.stampColorEmerald}</option>
                <option value="crimson">{t.stampColorCrimson}</option>
                <option value="cobalt">{t.stampColorCobalt}</option>
                <option value="violet">{t.stampColorViolet}</option>
              </select>
            </label>

            <label className="perm-check-item">
              <input
                type="checkbox"
                checked={opts.includeDate}
                onChange={(e) => setOpts((p) => ({ ...p, includeDate: e.target.checked }))}
              />
              <span>
                {fmt(t.stampIncludeDateLabel, { date: new Date().toISOString().slice(0, 10) })}
              </span>
            </label>
          </div>

          <div className="security-card" style={{ alignItems: 'center', justifyContent: 'center' }}>
            <div className="stamp-preview-well">
              <img
                src={stampRender.dataUrl}
                alt={stampDisplayLabel}
                style={{ maxWidth: '100%', maxHeight: 120 }}
              />
            </div>
          </div>
        </div>

        <div className="security-footer-bar">
          <span className="security-footer-meta">
            {fmt(t.stampTargetPage, { page: activePageNumber })}
          </span>
          <div className="security-footer-btns">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onSaveStampToVault({
                  id: crypto.randomUUID(),
                  name: stampDisplayLabel,
                  dataUrl: stampRender.dataUrl,
                  kind: 'type',
                  inkColor: '#059669',
                  aspectRatio: stampRender.aspectRatio,
                  createdAt: Date.now(),
                });
              }}
            >
              <BookmarkPlus size={15} />
              <span>{t.stampSaveToVault}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                onPlaceStampOnPage(
                  stampRender.dataUrl,
                  stampRender.aspectRatio,
                  stampDisplayLabel
                );
                onClose();
              }}
            >
              <Move size={15} />
              <span>{fmt(t.stampPlaceOnPage, { page: activePageNumber })}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. PDF Diff Studio v2 (Synced Dual-Scroll, Change Navigator & Exportable Redline PDF)
 * ========================================================================== */
type DiffViewMode = 'dual-scroll' | 'heatmap' | 'curtain' | 'clauses';

interface ComparePdfsModalProps {
  isOpen: boolean;
  currentFileName: string;
  currentPdfBytes: Uint8Array | null;
  openTabs?: OpenDocumentTab[];
  vaultFonts?: VaultFontEntry[];
  onOpenRedlinePdfInTab?: (bytes: Uint8Array, name: string) => void;
  onToast?: (msg: string) => void;
  onClose: () => void;
}

function downloadLocalBlob(bytes: Uint8Array | string, outName: string, mime: string) {
  const blob =
    typeof bytes === 'string'
      ? new Blob([bytes], { type: mime })
      : new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function getDiffKindBadgeLabel(kind: DiffChangeKind, t: UiDictionary): string {
  switch (kind) {
    case 'added':
      return t.compareKindAdded;
    case 'removed':
      return t.compareKindRemoved;
    case 'modified':
      return t.compareKindModified;
    case 'visual':
      return t.compareKindVisual;
  }
}

function getDiffKindFilterLabel(kind: DiffChangeKind, t: UiDictionary): string {
  switch (kind) {
    case 'added':
      return t.diffFilterAdded;
    case 'removed':
      return t.diffFilterRemoved;
    case 'modified':
      return t.diffFilterModified;
    case 'visual':
      return t.diffFilterVisual;
  }
}

function formatCompareProgress(msg: string, t: UiDictionary, fmt: typeof formatI18n): string {
  const m = msg.match(/^Analyzing Page (\d+) of (\d+) \(spatial clauses \+ pixel regions\)…$/);
  if (m) {
    return fmt(t.compareAnalyzingPage, { page: m[1], total: m[2] });
  }
  return msg;
}

function formatDiffExcerptText(
  text: string,
  kind: DiffChangeKind,
  t: UiDictionary,
  fmt: typeof formatI18n
): string {
  if (kind === 'visual') {
    const m = text.match(/^Visual \/ graphic difference \((.+?) region\)$/);
    if (m) {
      return fmt(t.compareVisualDiffRegion, { dims: m[1] });
    }
  }
  return text;
}

export const ComparePdfsModal: React.FC<ComparePdfsModalProps> = ({
  isOpen,
  currentFileName,
  currentPdfBytes,
  openTabs = [],
  vaultFonts = [],
  onOpenRedlinePdfInTab,
  onToast,
  onClose,
}) => {
  const { t, fmt } = useUiPreferences();
  const [docAName, setDocAName] = useState<string>(currentFileName);
  const [docABytes, setDocABytes] = useState<Uint8Array | null>(currentPdfBytes);
  const [docBName, setDocBName] = useState<string>('');
  const [docBBytes, setDocBBytes] = useState<Uint8Array | null>(null);

  const [viewMode, setViewMode] = useState<DiffViewMode>('dual-scroll');
  const [syncScroll, setSyncScroll] = useState<boolean>(true);
  const [showOverlays, setShowOverlays] = useState<boolean>(true);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [curtainPercent, setCurtainPercent] = useState<number>(50);
  const [onlyChanges, setOnlyChanges] = useState<boolean>(false);

  // Diff Results & Change Navigator
  const [reports, setReports] = useState<PdfPageDiffReport[]>([]);
  const [changes, setChanges] = useState<DiffChangeItem[]>([]);
  const [summary, setSummary] = useState<DiffDocumentSummary | null>(null);
  const [selectedPageIdx, setSelectedPageIdx] = useState<number>(0);
  const [activeChangeId, setActiveChangeId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<'all' | DiffChangeKind>('all');
  const [changeQuery, setChangeQuery] = useState<string>('');

  // Export Redline PDF Options
  const [exportLayout, setExportLayout] = useState<RedlineExportLayout>('annotated-revised');
  const [exportOnlyChanged, setExportOnlyChanged] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const [busyMsg, setBusyMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const inputARef = useRef<HTMLInputElement | null>(null);
  const inputBRef = useRef<HTMLInputElement | null>(null);
  const paneARef = useRef<HTMLDivElement | null>(null);
  const paneBRef = useRef<HTMLDivElement | null>(null);
  const scrollLockRef = useRef<'A' | 'B' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDocAName(currentFileName);
    setDocABytes(currentPdfBytes);
    setErrorMsg('');
  }, [isOpen, currentFileName, currentPdfBytes]);

  const filteredChanges = useMemo(
    () => filterDiffChanges(changes, kindFilter, changeQuery),
    [changes, kindFilter, changeQuery]
  );

  // Keyboard navigation inside Diff Studio (Alt+Down / Alt+Up for Next / Prev Change)
  useEffect(() => {
    if (!isOpen || filteredChanges.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const curIdx = filteredChanges.findIndex((c) => c.id === activeChangeId);
        const nextIdx =
          curIdx < 0
            ? 0
            : (curIdx + dir + filteredChanges.length) % filteredChanges.length;
        const target = filteredChanges[nextIdx];
        if (target) jumpToChange(target);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, filteredChanges, activeChangeId]);

  if (!isOpen) return null;

  const runComparison = async (bytesA: Uint8Array, bytesB: Uint8Array) => {
    setErrorMsg('');
    setBusyMsg(t.compareBusyComparing);
    try {
      const res = await compareTwoPdfDocumentsV2(bytesA, bytesB, (msg) =>
        setBusyMsg(formatCompareProgress(msg, t, fmt))
      );
      setReports(res.reports);
      setChanges(res.changes);
      setSummary(res.summary);
      setKindFilter('all');
      setChangeQuery('');

      if (res.changes.length > 0) {
        setSelectedPageIdx(res.changes[0].pageIndex);
        setActiveChangeId(res.changes[0].id);
      } else {
        setSelectedPageIdx(0);
        setActiveChangeId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.compareErrCompare);
    } finally {
      setBusyMsg('');
    }
  };

  const handleLoadSampleRevised = async () => {
    const base = docABytes || currentPdfBytes;
    if (!base) return;
    setBusyMsg(t.compareBusyDemo);
    try {
      const revBytes = await generateSampleRevisedPdfV2(base);
      const revName = docAName.replace(/\.pdf$/i, '') + '-Counterparty-Rev2.pdf';
      setDocBName(revName);
      setDocBBytes(revBytes);
      await runComparison(base, revBytes);
    } finally {
      setBusyMsg('');
    }
  };

  const handleSwapDocs = async () => {
    if (!docABytes || !docBBytes) return;
    const nextAName = docBName;
    const nextABytes = docBBytes;
    const nextBName = docAName;
    const nextBBytes = docABytes;
    setDocAName(nextAName);
    setDocABytes(nextABytes);
    setDocBName(nextBName);
    setDocBBytes(nextBBytes);
    await runComparison(nextABytes, nextBBytes);
  };

  const handleSyncedPaneScroll = (source: 'A' | 'B') => {
    if (!syncScroll) return;
    if (scrollLockRef.current && scrollLockRef.current !== source) return;
    const srcEl = source === 'A' ? paneARef.current : paneBRef.current;
    const dstEl = source === 'A' ? paneBRef.current : paneARef.current;
    if (!srcEl || !dstEl) return;

    scrollLockRef.current = source;
    const srcMaxY = Math.max(1, srcEl.scrollHeight - srcEl.clientHeight);
    const dstMaxY = Math.max(1, dstEl.scrollHeight - dstEl.clientHeight);
    const ratioY = srcEl.scrollTop / srcMaxY;
    dstEl.scrollTop = Math.round(ratioY * dstMaxY);

    const srcMaxX = Math.max(1, srcEl.scrollWidth - srcEl.clientWidth);
    const dstMaxX = Math.max(1, dstEl.scrollWidth - dstEl.clientWidth);
    dstEl.scrollLeft = Math.round((srcEl.scrollLeft / srcMaxX) * dstMaxX);

    requestAnimationFrame(() => {
      scrollLockRef.current = null;
    });
  };

  const jumpToChange = (chg: DiffChangeItem) => {
    setActiveChangeId(chg.id);
    setSelectedPageIdx(chg.pageIndex);

    if (viewMode === 'dual-scroll') {
      const scrollPaneToChange = (container: HTMLDivElement | null, side: 'A' | 'B') => {
        if (!container) return;
        const pageCard = container.querySelector(
          `[data-diff-page="${chg.pageIndex}"]`
        ) as HTMLElement | null;
        if (!pageCard) return;
        const imgWrap =
          (pageCard.querySelector('.diff-dual-img-wrap') as HTMLElement | null) || pageCard;
        const containerRect = container.getBoundingClientRect();
        const wrapRect = imgWrap.getBoundingClientRect();
        const wrapTopInScroll = wrapRect.top - containerRect.top + container.scrollTop;
        const rect = side === 'A' ? chg.rectA || chg.rectB : chg.rectB || chg.rectA;
        const yFrac = rect ? Math.max(0, Math.min(0.95, rect.yPercent / 100)) : 0;
        const targetTop =
          wrapTopInScroll + imgWrap.offsetHeight * yFrac - container.clientHeight * 0.35;
        container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
      };

      scrollLockRef.current = 'A';
      scrollPaneToChange(paneARef.current, 'A');
      scrollPaneToChange(paneBRef.current, 'B');
      window.setTimeout(() => {
        scrollLockRef.current = null;
      }, 380);
    }
  };

  const stepChange = (delta: 1 | -1) => {
    if (filteredChanges.length === 0) return;
    const curIdx = filteredChanges.findIndex((c) => c.id === activeChangeId);
    const nextIdx =
      curIdx < 0 ? 0 : (curIdx + delta + filteredChanges.length) % filteredChanges.length;
    jumpToChange(filteredChanges[nextIdx]);
  };

  const handleExportRedlinePdf = async (openInWorkspaceTab: boolean) => {
    if (!docABytes || !docBBytes || reports.length === 0) return;
    setIsExporting(true);
    setErrorMsg('');
    try {
      const outBytes = await buildExportableRedlinePdf({
        docAName: docAName || 'Original.pdf',
        docBName: docBName || 'Revised.pdf',
        bytesA: docABytes,
        bytesB: docBBytes,
        reports,
        changes,
        layout: exportLayout,
        onlyChangedPages: exportOnlyChanged,
        includeSummaryCover: true,
        vaultFonts,
      });
      const stem = (docBName || docAName || 'Comparison').replace(/\.pdf$/i, '');
      const suffix = exportLayout === 'side-by-side-spread' ? 'Redline-Spread' : 'Redline-Annotated';
      const outName = `${stem}-${suffix}.pdf`;

      if (openInWorkspaceTab && onOpenRedlinePdfInTab) {
        onOpenRedlinePdfInTab(outBytes, outName);
        onToast?.(fmt(t.compareToastOpenedTab, { fileName: outName }));
        onClose();
      } else {
        downloadLocalBlob(outBytes, outName, 'application/pdf');
        onToast?.(
          fmt(t.compareToastExportedPdf, { fileName: outName, count: changes.length })
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.compareErrExport);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportCsv = () => {
    const csv = exportDiffChangeLogCsv(changes, docAName, docBName);
    const stem = (docBName || docAName || 'Diff').replace(/\.pdf$/i, '');
    downloadLocalBlob(csv, `${stem}-redline-log.csv`, 'text/csv;charset=utf-8');
    onToast?.(
      fmt(t.compareToastExportedCsv, {
        count: changes.length,
        fileName: `${stem}-redline-log.csv`,
      })
    );
  };

  const activeReport = reports[selectedPageIdx] || null;
  const activeChangeIdx = filteredChanges.findIndex((c) => c.id === activeChangeId);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="scanner-studio-modal diff-studio-v2-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputARef}
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const b = new Uint8Array(await f.arrayBuffer());
            setDocAName(f.name);
            setDocABytes(b);
            if (docBBytes) await runComparison(b, docBBytes);
          }}
        />
        <input
          ref={inputBRef}
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const b = new Uint8Array(await f.arrayBuffer());
            setDocBName(f.name);
            setDocBBytes(b);
            if (docABytes) await runComparison(docABytes, b);
          }}
        />

        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge layout-accent">
              <GitCompare size={18} />
            </div>
            <div>
              <h3>{t.diffStudioTitle}</h3>
              <span className="compress-sub">{t.diffStudioSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            title={t.compareCloseBtn}
            aria-label={t.compareCloseBtn}
          >
            <X size={18} />
          </button>
        </div>

        {/* File & Open-Tab Pickers Bar */}
        <div className="diff-pickers-bar">
          <div className="diff-file-slot">
            <span className="diff-slot-tag">{t.compareSlotOriginal}</span>
            <strong title={docAName}>{docAName || t.compareSelectPdfA}</strong>
            {openTabs.length > 1 && (
              <select
                className="mini-select"
                value=""
                onChange={async (e) => {
                  const tab = openTabs.find((tb) => tb.id === e.target.value);
                  if (!tab) return;
                  setDocAName(tab.fileName);
                  setDocABytes(tab.pdfBytes);
                  if (docBBytes) await runComparison(tab.pdfBytes, docBBytes);
                }}
                title={t.diffPickOpenTab}
              >
                <option value="">{t.diffPickOpenTab}</option>
                {openTabs.map((tb) => (
                  <option key={tb.id} value={tb.id}>
                    {fmt(t.compareTabPageCount, { fileName: tb.fileName, count: tb.pageCount })}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() => inputARef.current?.click()}
            >
              <FileUp size={12} /> {t.compareOpenPdfABtn}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            disabled={!docABytes || !docBBytes}
            onClick={() => void handleSwapDocs()}
            title={t.diffSwapAB}
          >
            <ArrowLeftRight size={15} />
          </button>

          <div className="diff-file-slot">
            <span className="diff-slot-tag rev">{t.compareSlotRevised}</span>
            <strong title={docBName}>{docBName || t.compareSelectPdfB}</strong>
            {openTabs.length > 1 && (
              <select
                className="mini-select"
                value=""
                onChange={async (e) => {
                  const tab = openTabs.find((tb) => tb.id === e.target.value);
                  if (!tab) return;
                  setDocBName(tab.fileName);
                  setDocBBytes(tab.pdfBytes);
                  if (docABytes) await runComparison(docABytes, tab.pdfBytes);
                }}
                title={t.diffPickOpenTab}
              >
                <option value="">{t.diffPickOpenTab}</option>
                {openTabs.map((tb) => (
                  <option key={tb.id} value={tb.id}>
                    {fmt(t.compareTabPageCount, { fileName: tb.fileName, count: tb.pageCount })}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => inputBRef.current?.click()}
            >
              <FileUp size={12} /> {t.compareOpenPdfBBtn}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-xs"
              onClick={() => void handleLoadSampleRevised()}
              title={t.compareDemoRevBTitle}
            >
              <Sparkles size={12} /> {t.compareDemoRevBBtn}
            </button>
          </div>
        </div>

        {busyMsg && (
          <div className="ocr-progress-wrap">
            <span className="ocr-progress-text">{busyMsg}</span>
          </div>
        )}
        {errorMsg && <div className="security-alert error">{errorMsg}</div>}

        {reports.length === 0 ? (
          <div className="scanner-empty-hero">
            <FileDiff size={40} className="accent-icon" />
            <h4>{t.compareHeroTitle}</h4>
            <p>{fmt(t.compareHeroBody, { docName: docAName })}</p>
            <div className="scanner-hero-btns">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => inputBRef.current?.click()}
              >
                <FileUp size={16} /> {t.compareChooseRevisedBtn}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleLoadSampleRevised()}
              >
                <Sparkles size={16} /> {t.compareTryDemoBtn}
              </button>
            </div>
          </div>
        ) : (
          <div className="diff-v2-workspace">
            {/* Subbar: 4 View Modes + Sync/Zoom/Overlays + Redline PDF Export */}
            <div className="diff-v2-toolbar">
              <div className="diff-mode-pills" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'dual-scroll'}
                  className={`diff-mode-btn ${viewMode === 'dual-scroll' ? 'active' : ''}`}
                  onClick={() => setViewMode('dual-scroll')}
                >
                  <Columns2 size={13} />
                  <span>{t.diffModeDualScroll}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'heatmap'}
                  className={`diff-mode-btn ${viewMode === 'heatmap' ? 'active' : ''}`}
                  onClick={() => setViewMode('heatmap')}
                >
                  <Layers size={13} />
                  <span>{t.diffModeHeatmap}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'curtain'}
                  className={`diff-mode-btn ${viewMode === 'curtain' ? 'active' : ''}`}
                  onClick={() => setViewMode('curtain')}
                >
                  <SplitSquareHorizontal size={13} />
                  <span>{t.diffModeCurtain}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'clauses'}
                  className={`diff-mode-btn ${viewMode === 'clauses' ? 'active' : ''}`}
                  onClick={() => setViewMode('clauses')}
                >
                  <FileDiff size={13} />
                  <span>{t.diffModeClauses}</span>
                </button>
              </div>

              <div className="diff-v2-controls">
                {viewMode === 'dual-scroll' && (
                  <>
                    <button
                      type="button"
                      className={`btn btn-xs ${syncScroll ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setSyncScroll((v) => !v)}
                      title={t.diffSyncScroll}
                    >
                      <Link2 size={12} />
                      <span>{t.diffSyncScroll}</span>
                    </button>
                    <button
                      type="button"
                      className={`btn btn-xs ${showOverlays ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setShowOverlays((v) => !v)}
                      title={t.diffShowOverlays}
                    >
                      <Eye size={12} />
                      <span>{t.diffShowOverlays}</span>
                    </button>
                    <div className="diff-zoom-cluster">
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setZoomPercent((z) => Math.max(60, z - 15))}
                        title={t.compareZoomOutTitle}
                        aria-label={t.compareZoomOutTitle}
                      >
                        <ZoomOut size={13} />
                      </button>
                      <span className="diff-zoom-val">{zoomPercent}%</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setZoomPercent((z) => Math.min(180, z + 15))}
                        title={t.compareZoomInTitle}
                        aria-label={t.compareZoomInTitle}
                      >
                        <ZoomIn size={13} />
                      </button>
                    </div>
                  </>
                )}

                {viewMode !== 'dual-scroll' && (
                  <div className="diff-page-pills">
                    {reports.map((r, idx) => {
                      const hasDiff = (r.changes?.length || 0) > 0 || r.pixelDiffPercent > 0.05;
                      return (
                        <button
                          key={r.pageNumber}
                          type="button"
                          className={`diff-pg-chip ${idx === selectedPageIdx ? 'active' : ''} ${
                            hasDiff ? 'changed' : ''
                          }`}
                          onClick={() => setSelectedPageIdx(idx)}
                        >
                          {fmt(t.comparePageShort, { page: r.pageNumber })}{' '}
                          {hasDiff ? `(${r.changes?.length || 0})` : '✓'}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Main Split Body: Left Comparison Stage + Right Change Navigator Sidebar */}
            <div className="diff-v2-main-split">
              <div className="diff-v2-stage">
                {/* VIEW 1: SYNCED DUAL-SCROLL */}
                {viewMode === 'dual-scroll' && (
                  <div className="diff-dual-scroll-grid">
                    {/* Left Pane: Original (A) */}
                    <div className="diff-dual-col">
                      <div className="diff-dual-col-head">
                        <span className="diff-slot-tag">{t.compareSlotOriginal}</span>
                        <span className="diff-dual-filename" title={docAName}>
                          {docAName}
                        </span>
                      </div>
                      <div
                        ref={paneARef}
                        className="diff-dual-scroll-pane"
                        onScroll={() => handleSyncedPaneScroll('A')}
                      >
                        {reports.map((rep, idx) => {
                          const pageChanges = (rep.changes || []).filter((c) => Boolean(c.rectA));
                          return (
                            <div
                              key={`A-${rep.pageNumber}`}
                              data-diff-page={idx}
                              className="diff-dual-page-card"
                              style={{ width: `${Math.round(520 * (zoomPercent / 100))}px` }}
                            >
                              <div className="diff-dual-page-label">
                                <span>{fmt(t.comparePageLabel, { page: rep.pageNumber })}</span>
                                <span>
                                  {rep.hasPageA === false
                                    ? t.compareNotInOriginal
                                    : rep.pixelDiffPercent > 0
                                      ? fmt(t.comparePixelAltered, { pct: rep.pixelDiffPercent })
                                      : t.compareIdentical}
                                </span>
                              </div>
                              <div className="diff-dual-img-wrap">
                                <img
                                  src={rep.leftImgUrl}
                                  alt={fmt(t.compareAltOriginalPage, { page: rep.pageNumber })}
                                  draggable={false}
                                />
                                {showOverlays &&
                                  pageChanges.map((chg) => {
                                    const r = chg.rectA!;
                                    const isSel = chg.id === activeChangeId;
                                    return (
                                      <button
                                        key={`ovA-${chg.id}`}
                                        type="button"
                                        className={`diff-callout-rect kind-${chg.kind} ${
                                          isSel ? 'active' : ''
                                        }`}
                                        style={{
                                          left: `${r.xPercent}%`,
                                          top: `${r.yPercent}%`,
                                          width: `${Math.max(3, r.widthPercent)}%`,
                                          height: `${Math.max(2, r.heightPercent)}%`,
                                        }}
                                        onClick={() => jumpToChange(chg)}
                                        title={`#${chg.number} (${getDiffKindFilterLabel(
                                          chg.kind,
                                          t
                                        )}): ${formatDiffExcerptText(
                                          chg.beforeText || chg.afterText || '',
                                          chg.kind,
                                          t,
                                          fmt
                                        )}`}
                                      >
                                        <span className="diff-callout-pin">#{chg.number}</span>
                                      </button>
                                    );
                                  })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Right Pane: Revised (B) */}
                    <div className="diff-dual-col">
                      <div className="diff-dual-col-head">
                        <span className="diff-slot-tag rev">{t.compareSlotRevised}</span>
                        <span className="diff-dual-filename" title={docBName}>
                          {docBName}
                        </span>
                      </div>
                      <div
                        ref={paneBRef}
                        className="diff-dual-scroll-pane"
                        onScroll={() => handleSyncedPaneScroll('B')}
                      >
                        {reports.map((rep, idx) => {
                          const pageChanges = (rep.changes || []).filter((c) => Boolean(c.rectB));
                          return (
                            <div
                              key={`B-${rep.pageNumber}`}
                              data-diff-page={idx}
                              className="diff-dual-page-card"
                              style={{ width: `${Math.round(520 * (zoomPercent / 100))}px` }}
                            >
                              <div className="diff-dual-page-label">
                                <span>{fmt(t.comparePageLabel, { page: rep.pageNumber })}</span>
                                <span>
                                  {rep.hasPageB === false
                                    ? t.compareDeletedInRevised
                                    : fmt(t.comparePageChangeCount, {
                                        count: rep.changes?.length || 0,
                                      })}
                                </span>
                              </div>
                              <div className="diff-dual-img-wrap">
                                <img
                                  src={rep.rightImgUrl}
                                  alt={fmt(t.compareAltRevisedPage, { page: rep.pageNumber })}
                                  draggable={false}
                                />
                                {showOverlays &&
                                  pageChanges.map((chg) => {
                                    const r = chg.rectB!;
                                    const isSel = chg.id === activeChangeId;
                                    return (
                                      <button
                                        key={`ovB-${chg.id}`}
                                        type="button"
                                        className={`diff-callout-rect kind-${chg.kind} ${
                                          isSel ? 'active' : ''
                                        }`}
                                        style={{
                                          left: `${r.xPercent}%`,
                                          top: `${r.yPercent}%`,
                                          width: `${Math.max(3, r.widthPercent)}%`,
                                          height: `${Math.max(2, r.heightPercent)}%`,
                                        }}
                                        onClick={() => jumpToChange(chg)}
                                        title={`#${chg.number} (${getDiffKindFilterLabel(
                                          chg.kind,
                                          t
                                        )}): ${formatDiffExcerptText(
                                          chg.afterText || chg.beforeText || '',
                                          chg.kind,
                                          t,
                                          fmt
                                        )}`}
                                      >
                                        <span className="diff-callout-pin">#{chg.number}</span>
                                      </button>
                                    );
                                  })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* VIEW 2: 3-UP + PIXEL HEATMAP */}
                {activeReport && viewMode === 'heatmap' && (
                  <div className="diff-three-up-grid">
                    <div className="diff-img-panel">
                      <span className="diff-col-title">
                        {fmt(t.compareHeatmapOriginalHead, { page: activeReport.pageNumber })}
                      </span>
                      <img src={activeReport.leftImgUrl} alt={t.compareAltOriginalGeneric} />
                    </div>
                    <div className="diff-img-panel">
                      <span className="diff-col-title">
                        {fmt(t.compareHeatmapRevisedHead, { page: activeReport.pageNumber })}
                      </span>
                      <img src={activeReport.rightImgUrl} alt={t.compareAltRevisedGeneric} />
                    </div>
                    <div className="diff-img-panel highlight-border">
                      <span className="diff-col-title">
                        {fmt(t.compareHeatmapDiffHead, { pct: activeReport.pixelDiffPercent })}
                      </span>
                      <img src={activeReport.heatmapImgUrl} alt={t.compareAltHeatmapGeneric} />
                    </div>
                  </div>
                )}

                {/* VIEW 3: INTERACTIVE CURTAIN WIPE OVERLAY */}
                {activeReport && viewMode === 'curtain' && (
                  <div className="diff-curtain-pane">
                    <div className="diff-curtain-bar">
                      <span>
                        {fmt(t.compareCurtainPrompt, {
                          page: activeReport.pageNumber,
                          orig: t.compareSlotOriginal,
                          rev: t.compareSlotRevised,
                        })}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={curtainPercent}
                        onChange={(e) => setCurtainPercent(Number(e.target.value))}
                        className="diff-curtain-slider"
                        aria-label={t.compareCurtainSliderAria}
                      />
                      <span className="diff-zoom-val">{curtainPercent}%</span>
                    </div>
                    <div className="diff-curtain-scroll">
                      <div className="diff-curtain-frame">
                        <img
                          src={activeReport.rightImgUrl}
                          alt={t.compareAltCurtainBase}
                          className="diff-curtain-img"
                          draggable={false}
                        />
                        <div
                          className="diff-curtain-clip"
                          style={{ clipPath: `inset(0 ${100 - curtainPercent}% 0 0)` }}
                        >
                          <img
                            src={activeReport.leftImgUrl}
                            alt={t.compareAltCurtainOverlay}
                            className="diff-curtain-img"
                            draggable={false}
                          />
                        </div>
                        <div
                          className="diff-curtain-divider"
                          style={{ left: `${curtainPercent}%` }}
                        >
                          <span className="diff-curtain-tag left">A</span>
                          <span className="diff-curtain-tag right">B</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* VIEW 4: INLINE WORD-LEVEL CLAUSE REDLINE */}
                {activeReport && viewMode === 'clauses' && (
                  <div className="diff-clauses-box">
                    <div className="diff-clauses-head">
                      <span>
                        {fmt(t.comparePageLabel, { page: activeReport.pageNumber })}:{' '}
                        <strong style={{ color: 'var(--mint-fg)' }}>
                          {fmt(t.compareClausesAdded, { count: activeReport.addedCount })}
                        </strong>{' '}
                        ·{' '}
                        <strong style={{ color: 'var(--rose-fg)' }}>
                          {fmt(t.compareClausesRemoved, { count: activeReport.removedCount })}
                        </strong>{' '}
                        ·{' '}
                        <strong style={{ color: 'var(--amber-fg)' }}>
                          {fmt(t.compareClausesModified, {
                            count: activeReport.modifiedCount || 0,
                          })}
                        </strong>
                      </span>
                      <label className="perm-check-item">
                        <input
                          type="checkbox"
                          checked={onlyChanges}
                          onChange={(e) => setOnlyChanges(e.target.checked)}
                        />
                        <span>{t.compareShowChangedOnly}</span>
                      </label>
                    </div>

                    <div className="diff-lines-scroll">
                      {activeReport.chunks
                        .filter((c) => !onlyChanges || c.kind !== 'equal')
                        .map((c, idx) => {
                          const linkedChg = c.changeId
                            ? changes.find((ch) => ch.id === c.changeId)
                            : undefined;
                          const isSel = linkedChg && linkedChg.id === activeChangeId;
                          return (
                            <div
                              key={idx}
                              className={`diff-line-row kind-${c.kind} ${isSel ? 'selected' : ''}`}
                              onClick={() => {
                                if (linkedChg) jumpToChange(linkedChg);
                              }}
                            >
                              <span className="diff-prefix">
                                {c.kind === 'added' ? '+' : c.kind === 'removed' ? '−' : ' '}
                              </span>
                              <span className="diff-line-content">
                                {linkedChg?.wordTokens && c.kind === 'added' ? (
                                  linkedChg.wordTokens
                                    .filter((tk) => tk.kind !== 'removed')
                                    .map((tk, ti) => (
                                      <span
                                        key={ti}
                                        className={
                                          tk.kind === 'added' ? 'diff-word-added' : undefined
                                        }
                                      >
                                        {tk.text}
                                      </span>
                                    ))
                                ) : linkedChg?.wordTokens && c.kind === 'removed' ? (
                                  linkedChg.wordTokens
                                    .filter((tk) => tk.kind !== 'added')
                                    .map((tk, ti) => (
                                      <span
                                        key={ti}
                                        className={
                                          tk.kind === 'removed' ? 'diff-word-removed' : undefined
                                        }
                                      >
                                        {tk.text}
                                      </span>
                                    ))
                                ) : (
                                  c.text
                                )}
                              </span>
                              {linkedChg && (
                                <span className="diff-line-num-pill">#{linkedChg.number}</span>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT DOCKED CHANGE NAVIGATOR */}
              <aside className="diff-navigator-panel">
                <div className="diff-nav-head">
                  <div className="diff-nav-title-row">
                    <strong>{t.diffChangeNavigator}</strong>
                    <span className="mini-badge">{summary?.totalChanges ?? changes.length}</span>
                  </div>
                  <div className="diff-nav-steppers">
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      disabled={filteredChanges.length === 0}
                      onClick={() => stepChange(-1)}
                      title={t.comparePrevChangeTitle}
                    >
                      <ChevronUp size={13} />
                      <span>{t.diffPrevChange}</span>
                    </button>
                    <span className="diff-nav-counter">
                      {filteredChanges.length > 0
                        ? `${activeChangeIdx >= 0 ? activeChangeIdx + 1 : 1}/${filteredChanges.length}`
                        : '0/0'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      disabled={filteredChanges.length === 0}
                      onClick={() => stepChange(1)}
                      title={t.compareNextChangeTitle}
                    >
                      <span>{t.diffNextChange}</span>
                      <ChevronDown size={13} />
                    </button>
                  </div>
                </div>

                {/* Filter Chips */}
                <div className="diff-nav-filters">
                  {(
                    [
                      ['all', `${t.diffFilterAll} (${changes.length})`],
                      ['added', `+${summary?.addedCount ?? 0}`],
                      ['removed', `−${summary?.removedCount ?? 0}`],
                      ['modified', `~${summary?.modifiedCount ?? 0}`],
                      ['visual', `${t.diffFilterVisual} (${summary?.visualCount ?? 0})`],
                    ] as Array<['all' | DiffChangeKind, string]>
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      className={`diff-filter-chip kind-${k} ${kindFilter === k ? 'active' : ''}`}
                      onClick={() => setKindFilter(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="diff-nav-search">
                  <Search size={13} />
                  <input
                    type="text"
                    value={changeQuery}
                    onChange={(e) => setChangeQuery(e.target.value)}
                    placeholder={t.diffSearchPlaceholder}
                  />
                </div>

                <div className="diff-nav-list">
                  {filteredChanges.length === 0 ? (
                    <div className="diff-nav-empty">{t.compareNavEmpty}</div>
                  ) : (
                    filteredChanges.map((chg) => {
                      const isActive = chg.id === activeChangeId;
                      return (
                        <button
                          key={chg.id}
                          type="button"
                          className={`diff-nav-card kind-${chg.kind} ${isActive ? 'active' : ''}`}
                          onClick={() => jumpToChange(chg)}
                        >
                          <div className="diff-nav-card-top">
                            <span className={`diff-kind-badge kind-${chg.kind}`}>
                              #{chg.number} · {getDiffKindBadgeLabel(chg.kind, t)}
                            </span>
                            <span className="diff-nav-pg">
                              {fmt(t.comparePageShort, { page: chg.pageNumber })}
                            </span>
                          </div>
                          {chg.kind === 'modified' && chg.wordTokens ? (
                            <div className="diff-nav-excerpt">
                              {chg.wordTokens.map((tk, ti) => (
                                <span
                                  key={ti}
                                  className={
                                    tk.kind === 'removed'
                                      ? 'diff-word-removed'
                                      : tk.kind === 'added'
                                        ? 'diff-word-added'
                                        : undefined
                                  }
                                >
                                  {tk.text}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <div className="diff-nav-excerpt">
                              {chg.kind === 'removed'
                                ? `− ${chg.beforeText || ''}`
                                : `+ ${formatDiffExcerptText(
                                    chg.afterText || '',
                                    chg.kind,
                                    t,
                                    fmt
                                  )}`}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>
            </div>

            {/* Bottom Exportable Redline PDF & CSV Audit Footer */}
            <div className="diff-v2-footer">
              <div className="diff-export-options">
                <select
                  className="mini-select"
                  value={exportLayout}
                  onChange={(e) => setExportLayout(e.target.value as RedlineExportLayout)}
                  title={t.compareExportLayoutTitle}
                  aria-label={t.compareExportLayoutTitle}
                >
                  <option value="annotated-revised">{t.diffLayoutAnnotated}</option>
                  <option value="side-by-side-spread">{t.diffLayoutSpread}</option>
                </select>

                <label className="ocr-pipeline-check">
                  <input
                    type="checkbox"
                    checked={exportOnlyChanged}
                    onChange={(e) => setExportOnlyChanged(e.target.checked)}
                  />
                  <span>{t.diffOnlyChangedPages}</span>
                </label>
              </div>

              <div className="diff-export-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={changes.length === 0}
                  onClick={handleExportCsv}
                >
                  <FileSpreadsheet size={14} />
                  <span>{t.diffExportCsvLog}</span>
                </button>

                {onOpenRedlinePdfInTab && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isExporting || reports.length === 0}
                    onClick={() => void handleExportRedlinePdf(true)}
                  >
                    <ExternalLink size={14} />
                    <span>{t.diffOpenRedlineTab}</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={isExporting || reports.length === 0}
                  onClick={() => void handleExportRedlinePdf(false)}
                >
                  <Download size={14} />
                  <span>{isExporting ? t.compareBuildingPdf : t.diffExportRedlinePdf}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
