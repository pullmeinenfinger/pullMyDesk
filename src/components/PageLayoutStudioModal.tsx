import React, { useEffect, useRef, useState } from 'react';
import { useUiPreferences } from '../i18n/I18nContext';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CheckCircle2,
  Crop,
  Download,
  FileOutput,
  FolderArchive,
  Hash,
  ImagePlus,
  Layers,
  RotateCcw,
  Scissors,
  Sparkles,
  Stamp,
  X,
} from 'lucide-react';
import type {
  CropMarginInsets,
  HeaderFooterZone,
  NumberingPreset,
  PageNumberingOptions,
  PdfSplitOptions,
  PdfSplitOutput,
  SplitMode,
  WatermarkOptions,
} from '../types/pdf';
import { renderPageThumbnail } from '../services/pdfEngine';
import {
  DEFAULT_NUMBERING_OPTIONS,
  DEFAULT_WATERMARK_OPTIONS,
  applyCropMarginsToPdf,
  applyPageNumberingAndBates,
  applyWatermarkToPdf,
  detectAutoTrimMargins,
  formatNumberingPreviewText,
  splitOrExtractPdfBytes,
} from '../services/pageLayoutEngine';

export type PageLayoutTab = 'split' | 'numbering' | 'watermark' | 'crop';

interface PageLayoutStudioModalProps {
  isOpen: boolean;
  initialTab?: PageLayoutTab;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pdfProxy: PDFDocumentProxy | null;
  docRevision: number;
  pageCount: number;
  activePageIndex: number;
  selectedPages: number[];
  onClose: () => void;
  onApplyWorkspaceMutation: (label: string, nextBytes: Uint8Array) => Promise<void>;
  onOpenExtractedInWorkspace: (bytes: Uint8Array, extractedName: string) => void;
  onToast: (msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadBlobBytes(bytes: Uint8Array, outName: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = outName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const ZONE_BUTTONS: { id: HeaderFooterZone; label: string }[] = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-center', label: 'Top Center' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-center', label: 'Bottom Center' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

const WATERMARK_QUICK_CHIPS = [
  { text: 'CONFIDENTIAL', color: '#dc2626' },
  { text: 'DRAFT', color: '#2563eb' },
  { text: 'DO NOT COPY', color: '#b91c1c' },
  { text: 'APPROVED', color: '#059669' },
  { text: 'SAMPLE', color: '#7c3aed' },
];

type DragCorner = 'nw' | 'ne' | 'sw' | 'se' | null;

export const PageLayoutStudioModal: React.FC<PageLayoutStudioModalProps> = ({
  isOpen,
  initialTab = 'split',
  fileName,
  sourceBytes,
  pdfProxy,
  docRevision,
  pageCount,
  activePageIndex,
  selectedPages,
  onClose,
  onApplyWorkspaceMutation,
  onOpenExtractedInWorkspace,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const [tab, setTab] = useState<PageLayoutTab>(initialTab);
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // --- Tab 1: Split & Burst ---
  const [splitOpts, setSplitOpts] = useState<PdfSplitOptions>({
    mode: selectedPages.length > 0 ? 'extract-selected' : 'every-n-pages',
    everyNPages: 1,
    customRanges: `1-${Math.max(1, Math.ceil(pageCount / 2))}, ${Math.min(
      pageCount,
      Math.ceil(pageCount / 2) + 1
    )}-${Math.max(1, pageCount)}`,
    maxSizeMb: 5,
  });
  const [splitResult, setSplitResult] = useState<PdfSplitOutput | null>(null);

  // --- Tab 2: Page Numbers & Bates ---
  const [numOpts, setNumOpts] = useState<PageNumberingOptions>({
    ...DEFAULT_NUMBERING_OPTIONS,
  });

  // --- Tab 3: Watermarks ---
  const [wmOpts, setWmOpts] = useState<WatermarkOptions>({
    ...DEFAULT_WATERMARK_OPTIONS,
  });
  const [wmLogoPreviewUrl, setWmLogoPreviewUrl] = useState<string>('');
  const [wmLogoFileName, setWmLogoFileName] = useState<string>('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // --- Tab 4: Interactive Crop & Auto-Trim ---
  const [cropScope, setCropScope] = useState<'all' | 'selected' | 'current'>('all');
  const [cropInsets, setCropInsets] = useState<CropMarginInsets>({
    topPercent: 0,
    rightPercent: 0,
    bottomPercent: 0,
    leftPercent: 0,
  });
  const [autoTrimPadding, setAutoTrimPadding] = useState<number>(1.8);
  const [cropPreviewPageIdx, setCropPreviewPageIdx] = useState<number>(0);
  const [cropThumbUrl, setCropThumbUrl] = useState<string>('');
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const [dragCorner, setDragCorner] = useState<DragCorner>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setErrorMsg('');
    setSuccessMsg('');
    setSplitResult(null);
    setCropPreviewPageIdx(Math.max(0, Math.min(Math.max(0, pageCount - 1), activePageIndex)));
    if (selectedPages.length > 0 && initialTab === 'split') {
      setSplitOpts((prev) => ({ ...prev, mode: 'extract-selected' }));
    }
  }, [isOpen, initialTab, activePageIndex, pageCount, selectedPages.length]);

  useEffect(() => {
    if (!isOpen || tab !== 'crop' || !pdfProxy) return;
    let cancelled = false;
    renderPageThumbnail(pdfProxy, docRevision, cropPreviewPageIdx, 520)
      .then((url) => {
        if (!cancelled) setCropThumbUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, tab, pdfProxy, docRevision, cropPreviewPageIdx]);

  if (!isOpen) return null;

  /* ---------------- Split Handlers ---------------- */
  const handleRunSplit = async () => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await splitOrExtractPdfBytes(
        sourceBytes,
        fileName,
        splitOpts,
        activePageIndex,
        selectedPages
      );
      setSplitResult(res);
      downloadBlobBytes(res.bytes, res.fileName, res.mimeType);
      setSuccessMsg(`${res.summary} — downloaded "${res.fileName}" (${formatBytes(res.bytes.byteLength)})`);
      onToast(res.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Split operation failed.');
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- Numbering / Bates Handlers ---------------- */
  const handleApplyNumbering = async (destination: 'workspace' | 'download') => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const { bytes, stampedCount } = await applyPageNumberingAndBates(
        sourceBytes,
        fileName,
        numOpts,
        selectedPages
      );
      const label =
        numOpts.preset === 'bates'
          ? `Bates numbering (${numOpts.batesPrefix}...) on ${stampedCount} page(s)`
          : `Page numbering on ${stampedCount} page(s)`;

      if (destination === 'download') {
        const outName = fileName.replace(/\.pdf$/i, '') + '-numbered.pdf';
        downloadBlobBytes(bytes, outName, 'application/pdf');
        setSuccessMsg(`Downloaded "${outName}" with ${label}.`);
        onToast(`Downloaded "${outName}"`);
      } else {
        await onApplyWorkspaceMutation(label, bytes);
        setSuccessMsg(`Applied ${label} to active workspace document.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Numbering failed.');
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- Watermark Handlers ---------------- */
  const handlePickWatermarkLogo = async (file: File) => {
    setErrorMsg('');
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const isJpg = ext === 'jpg' || ext === 'jpeg';
    const isPng = ext === 'png';

    if (!isPng && !isJpg) {
      // Convert WebP/BMP/SVG via offscreen canvas to PNG bytes cleanly
      const bmp = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bmp, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      const b64 = dataUrl.split(',')[1] || '';
      const bin = atob(b64);
      const pngBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) pngBytes[i] = bin.charCodeAt(i);

      setWmLogoPreviewUrl(dataUrl);
      setWmLogoFileName(file.name);
      setWmOpts((prev) => ({
        ...prev,
        kind: 'image',
        imageBytes: pngBytes,
        imageMime: 'png',
      }));
      return;
    }

    const buf = await file.arrayBuffer();
    const raw = new Uint8Array(buf);
    const url = URL.createObjectURL(file);
    if (wmLogoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(wmLogoPreviewUrl);
    }
    setWmLogoPreviewUrl(url);
    setWmLogoFileName(file.name);
    setWmOpts((prev) => ({
      ...prev,
      kind: 'image',
      imageBytes: raw,
      imageMime: isJpg ? 'jpg' : 'png',
    }));
  };

  const handleApplyWatermark = async (destination: 'workspace' | 'download') => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const { bytes, watermarkedCount } = await applyWatermarkToPdf(
        sourceBytes,
        wmOpts,
        activePageIndex,
        selectedPages
      );
      const desc =
        wmOpts.kind === 'image'
          ? `Logo watermark on ${watermarkedCount} page(s)`
          : `Watermark "${wmOpts.text}" on ${watermarkedCount} page(s)`;

      if (destination === 'download') {
        const outName = fileName.replace(/\.pdf$/i, '') + '-watermarked.pdf';
        downloadBlobBytes(bytes, outName, 'application/pdf');
        setSuccessMsg(`Downloaded "${outName}" (${desc}).`);
        onToast(`Downloaded "${outName}"`);
      } else {
        await onApplyWorkspaceMutation(desc, bytes);
        setSuccessMsg(`Applied ${desc} to active workspace document.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Watermark failed.');
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- Interactive Crop & Auto-Trim Handlers ---------------- */
  const handleAutoTrimDetect = async () => {
    if (!pdfProxy) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const detected = await detectAutoTrimMargins(
        pdfProxy,
        cropScope,
        cropPreviewPageIdx,
        selectedPages,
        autoTrimPadding
      );
      setCropInsets(detected);
      const totalTrim =
        detected.topPercent + detected.bottomPercent + detected.leftPercent + detected.rightPercent;
      if (totalTrim < 0.5) {
        setSuccessMsg('Pages already fill most of the frame (minimal outer whitespace detected).');
      } else {
        setSuccessMsg(
          `Auto-detected margins: Top ${detected.topPercent}%, Bottom ${detected.bottomPercent}%, Left ${detected.leftPercent}%, Right ${detected.rightPercent}%`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auto-trim analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragCorner || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    setCropInsets((prev) => {
      const next = { ...prev };
      if (dragCorner === 'nw' || dragCorner === 'sw') {
        next.leftPercent = Math.round(Math.min(45, Math.min(xPct, 85 - prev.rightPercent)) * 10) / 10;
      }
      if (dragCorner === 'ne' || dragCorner === 'se') {
        next.rightPercent =
          Math.round(Math.min(45, Math.min(100 - xPct, 85 - prev.leftPercent)) * 10) / 10;
      }
      if (dragCorner === 'nw' || dragCorner === 'ne') {
        next.topPercent =
          Math.round(Math.min(45, Math.min(yPct, 85 - prev.bottomPercent)) * 10) / 10;
      }
      if (dragCorner === 'sw' || dragCorner === 'se') {
        next.bottomPercent =
          Math.round(Math.min(45, Math.min(100 - yPct, 85 - prev.topPercent)) * 10) / 10;
      }
      return next;
    });
  };

  const handleApplyCrop = async () => {
    if (!sourceBytes) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const { bytes, croppedCount } = await applyCropMarginsToPdf(
        sourceBytes,
        { insets: cropInsets, scope: cropScope },
        cropPreviewPageIdx,
        selectedPages
      );
      await onApplyWorkspaceMutation(`Crop margins on ${croppedCount} page(s)`, bytes);
      setCropInsets({ topPercent: 0, rightPercent: 0, bottomPercent: 0, leftPercent: 0 });
      setSuccessMsg(`Trimmed margins on ${croppedCount} page(s) in workspace!`);
      onToast(`Cropped margins on ${croppedCount} page(s)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Page crop failed.');
    } finally {
      setBusy(false);
    }
  };

  const previewLabelSample = formatNumberingPreviewText(
    numOpts,
    0,
    Math.max(1, pageCount),
    fileName
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="layout-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge layout-accent">
              <Scissors size={18} />
            </div>
            <div>
              <h3>{t.plPageLayoutSplitBates}</h3>
              <span className="compress-sub">
                Extract or burst PDFs into `.ZIP`, stamp Bates/headers, apply Multiply watermarks &
                1-click trim white margins
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* 4-Tab Bar */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${tab === 'split' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('split');
            }}
          >
            <Scissors size={15} />
            <span>{t.plSplitExtract}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'numbering' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('numbering');
            }}
          >
            <Hash size={15} />
            <span>{t.plPageNumbersBates}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'watermark' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('watermark');
            }}
          >
            <Stamp size={15} />
            <span>{t.plWatermarks}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${tab === 'crop' ? 'active' : ''}`}
            onClick={() => {
              setErrorMsg('');
              setSuccessMsg('');
              setTab('crop');
            }}
          >
            <Crop size={15} />
            <span>{t.plCropTrimMargins}</span>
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
            TAB 1: ADVANCED SPLIT, EXTRACT & BURST
           ============================================================ */}
        {tab === 'split' && (
          <div className="security-tab-body">
            <div className="split-mode-grid">
              {(
                [
                  {
                    id: 'extract-selected' as SplitMode,
                    title: 'Extract Selected / Current Pages',
                    desc:
                      selectedPages.length > 0
                        ? `Save ${selectedPages.length} selected page(s) as a standalone PDF`
                        : `Save current Page ${activePageIndex + 1} as a standalone PDF`,
                    tag: 'Single .PDF',
                  },
                  {
                    id: 'every-n-pages' as SplitMode,
                    title: 'Split Every N Pages (Burst)',
                    desc: 'Burst into 1-page PDFs or fixed-page chunks bundled in a .ZIP',
                    tag: 'Multi .ZIP',
                  },
                  {
                    id: 'custom-ranges' as SplitMode,
                    title: 'Split by Custom Page Ranges',
                    desc: 'Define comma-separated ranges (e.g. "1-3, 4-8, 9-12")',
                    tag: '.PDF / .ZIP',
                  },
                  {
                    id: 'max-file-size' as SplitMode,
                    title: 'Split by Max File Size (MB)',
                    desc: 'Auto-chunk whole pages so every part stays under portal upload limits',
                    tag: 'Portal Ready',
                  },
                ] as const
              ).map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className={`convert-format-card ${splitOpts.mode === card.id ? 'active' : ''}`}
                  onClick={() => {
                    setSplitResult(null);
                    setSplitOpts((prev) => ({ ...prev, mode: card.id }));
                  }}
                >
                  <div className="convert-card-title-row">
                    <strong>{card.title}</strong>
                    <span className="convert-ext-pill">{card.tag}</span>
                  </div>
                  <span className="convert-card-desc">{card.desc}</span>
                </button>
              ))}
            </div>

            <div className="convert-options-panel">
              {splitOpts.mode === 'extract-selected' && (
                <div className="split-detail-note">
                  {selectedPages.length > 0 ? (
                    <>
                      Extracting <strong>{selectedPages.length} selected page(s)</strong>: Page{' '}
                      {selectedPages.map((i) => i + 1).join(', ')}. (Tip: select or shift-click
                      pages in <em>{t.plOverview}</em> to customize!)
                    </>
                  ) : (
                    <>
                      No multi-selection active — will extract{' '}
                      <strong>Current Page {activePageIndex + 1}</strong> of {pageCount}.
                    </>
                  )}
                </div>
              )}

              {splitOpts.mode === 'every-n-pages' && (
                <div className="convert-options-row">
                  <label className="ocr-field" style={{ maxWidth: 220 }}>
                    <span>Pages per Output PDF (`N`)</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, pageCount)}
                      value={splitOpts.everyNPages}
                      onChange={(e) =>
                        setSplitOpts((p) => ({
                          ...p,
                          everyNPages: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="text-input"
                    />
                  </label>
                  <div className="security-preset-strip">
                    {[1, 2, 5, 10].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => setSplitOpts((p) => ({ ...p, everyNPages: n }))}
                      >
                        {n === 1 ? 'Burst 1 Page / File' : `Every ${n} Pages`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {splitOpts.mode === 'custom-ranges' && (
                <label className="ocr-field">
                  <span>Comma-Separated Page Ranges (`1` to `{pageCount}`)</span>
                  <input
                    type="text"
                    value={splitOpts.customRanges}
                    onChange={(e) =>
                      setSplitOpts((p) => ({ ...p, customRanges: e.target.value }))
                    }
                    placeholder="e.g. 1-2, 3-5, 6"
                    className="text-input"
                  />
                </label>
              )}

              {splitOpts.mode === 'max-file-size' && (
                <div className="convert-options-row">
                  <label className="ocr-field" style={{ maxWidth: 220 }}>
                    <span>{t.plMaxSizePerPart}</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      max={200}
                      value={splitOpts.maxSizeMb}
                      onChange={(e) =>
                        setSplitOpts((p) => ({
                          ...p,
                          maxSizeMb: Math.max(0.5, Number(e.target.value) || 5),
                        }))
                      }
                      className="text-input"
                    />
                  </label>
                  <div className="security-preset-strip">
                    {[2, 5, 10, 20].map((mb) => (
                      <button
                        key={mb}
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => setSplitOpts((p) => ({ ...p, maxSizeMb: mb }))}
                      >
                        Max {mb} MB
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {splitResult && splitResult.isSinglePdf && (
              <div className="convert-result-box">
                <div className="convert-result-header">
                  <div className="convert-result-meta">
                    <CheckCircle2 size={16} className="emerald-icon" />
                    <strong>{splitResult.fileName}</strong> ({formatBytes(splitResult.bytes.byteLength)})
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => {
                      onOpenExtractedInWorkspace(splitResult.bytes, splitResult.fileName);
                      onClose();
                    }}
                  >
                    <FileOutput size={13} />
                    <span>{t.plOpenExtractedPdfIn}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="security-footer-bar">
              <span className="security-footer-meta">
                Source: <strong>{fileName}</strong> ({pageCount} pages
                {sourceBytes ? `, ${formatBytes(sourceBytes.byteLength)}` : ''})
              </span>
              <div className="security-footer-btns">
                <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                  {t.plClose}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!sourceBytes || busy}
                  onClick={handleRunSplit}
                >
                  <FolderArchive size={15} />
                  <span>
                    {busy
                      ? 'Splitting PDF…'
                      : splitOpts.mode === 'extract-selected'
                        ? 'Extract & Download PDF'
                        : 'Split & Download (.PDF / .ZIP)'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: HEADERS, FOOTERS, PAGE NUMBERS & BATES NUMBERING
           ============================================================ */}
        {tab === 'numbering' && (
          <div className="security-tab-body">
            <div className="security-two-col">
              <div className="security-card">
                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>{t.plNumberingStampFormat}</span>
                    <select
                      value={numOpts.preset}
                      onChange={(e) =>
                        setNumOpts((p) => ({ ...p, preset: e.target.value as NumberingPreset }))
                      }
                      className="select-input"
                    >
                      <option value="page-x-of-y">{t.plPageXOfY}</option>
                      <option value="x-slash-y">X / Y</option>
                      <option value="number-only">{t.plNumberOnly12}</option>
                      <option value="bates">{t.plLegalBatesNumberingBates}</option>
                      <option value="custom">{t.plCustomHeaderFooterTemplate}</option>
                    </select>
                  </label>

                  <label className="ocr-field">
                    <span>{t.plPageScope}</span>
                    <select
                      value={numOpts.pageScope}
                      onChange={(e) =>
                        setNumOpts((p) => ({
                          ...p,
                          pageScope: e.target.value as PageNumberingOptions['pageScope'],
                        }))
                      }
                      className="select-input"
                    >
                      <option value="all">All Pages ({pageCount})</option>
                      {selectedPages.length > 0 && (
                        <option value="selected">Selected Pages ({selectedPages.length})</option>
                      )}
                      <option value="range">{t.plCustomPageRange}</option>
                    </select>
                  </label>
                </div>

                {numOpts.pageScope === 'range' && (
                  <label className="ocr-field">
                    <span>{t.plCustomPageRange2}</span>
                    <input
                      type="text"
                      value={numOpts.customRange}
                      onChange={(e) =>
                        setNumOpts((p) => ({ ...p, customRange: e.target.value }))
                      }
                      placeholder="e.g. 2-10"
                      className="text-input"
                    />
                  </label>
                )}

                {numOpts.preset === 'bates' && (
                  <div className="cert-form-grid">
                    <label className="ocr-field">
                      <span>{t.plBatesPrefix}</span>
                      <input
                        type="text"
                        value={numOpts.batesPrefix}
                        onChange={(e) =>
                          setNumOpts((p) => ({ ...p, batesPrefix: e.target.value }))
                        }
                        placeholder="EXH-A-"
                        className="text-input"
                      />
                    </label>
                    <label className="ocr-field">
                      <span>{t.plZeroPadDigits}</span>
                      <input
                        type="number"
                        min={3}
                        max={10}
                        value={numOpts.batesDigits}
                        onChange={(e) =>
                          setNumOpts((p) => ({ ...p, batesDigits: Number(e.target.value) || 6 }))
                        }
                        className="text-input"
                      />
                    </label>
                  </div>
                )}

                {numOpts.preset === 'custom' && (
                  <label className="ocr-field">
                    <span>
                      Custom Template (<code>{'{n}'}</code>, <code>{'{total}'}</code>,{' '}
                      <code>{'{date}'}</code>, <code>{'{file}'}</code>, <code>{'{bates}'}</code>)
                    </span>
                    <input
                      type="text"
                      value={numOpts.customTemplate}
                      onChange={(e) =>
                        setNumOpts((p) => ({ ...p, customTemplate: e.target.value }))
                      }
                      className="text-input"
                    />
                  </label>
                )}

                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>{t.plStartNumberAt}</span>
                    <input
                      type="number"
                      min={1}
                      value={numOpts.startNumber}
                      onChange={(e) =>
                        setNumOpts((p) => ({
                          ...p,
                          startNumber: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="text-input"
                    />
                  </label>
                  <label className="ocr-field">
                    <span>{t.plBeginOnPdfPage}</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, pageCount)}
                      value={numOpts.startFromPage}
                      onChange={(e) =>
                        setNumOpts((p) => ({
                          ...p,
                          startFromPage: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="text-input"
                    />
                  </label>
                </div>

                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>{t.plFontFamily}</span>
                    <select
                      value={numOpts.fontFamily}
                      onChange={(e) =>
                        setNumOpts((p) => ({
                          ...p,
                          fontFamily: e.target.value as PageNumberingOptions['fontFamily'],
                        }))
                      }
                      className="select-input"
                    >
                      <option value="helvetica">Helvetica Sans</option>
                      <option value="times">Times Serif</option>
                      <option value="courier">{t.plCourierMonospaceBates}</option>
                    </select>
                  </label>
                  <div className="cert-form-grid">
                    <label className="ocr-field">
                      <span>{t.plSizePt}</span>
                      <input
                        type="number"
                        min={7}
                        max={28}
                        value={numOpts.fontSize}
                        onChange={(e) =>
                          setNumOpts((p) => ({ ...p, fontSize: Number(e.target.value) || 10 }))
                        }
                        className="text-input"
                      />
                    </label>
                    <label className="ocr-field">
                      <span>{t.plColor}</span>
                      <input
                        type="color"
                        value={numOpts.colorHex}
                        onChange={(e) => setNumOpts((p) => ({ ...p, colorHex: e.target.value }))}
                        className="color-swatch-input"
                      />
                    </label>
                  </div>
                </div>

                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={numOpts.drawPillBackdrop}
                    onChange={(e) =>
                      setNumOpts((p) => ({ ...p, drawPillBackdrop: e.target.checked }))
                    }
                  />
                  <span>{t.plAddCrispWhitePill}</span>
                </label>
              </div>

              {/* Right: 6-Zone Interactive Position Selector & Page Mockup */}
              <div className="security-card">
                <div className="security-card-head">
                  <Layers size={16} className="emerald-icon" />
                  <div>
                    <h4>{t.pl6ZoneHeaderFooter}</h4>
                    <p>{t.plClickAHeaderOr}</p>
                  </div>
                </div>

                <div className="zone-picker-grid">
                  {ZONE_BUTTONS.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      className={`zone-btn ${numOpts.zone === z.id ? 'active' : ''}`}
                      onClick={() => setNumOpts((p) => ({ ...p, zone: z.id }))}
                    >
                      {z.label}
                    </button>
                  ))}
                </div>

                <div className="mini-page-sheet">
                  <div className="mini-page-lines">
                    <div className="fake-line title" />
                    <div className="fake-line" />
                    <div className="fake-line" />
                    <div className="fake-line short" />
                  </div>
                  <div
                    className={`mini-stamp-preview zone-${numOpts.zone}`}
                    style={{
                      color: numOpts.colorHex,
                      background: numOpts.drawPillBackdrop ? 'rgba(255,255,255,0.92)' : 'transparent',
                    }}
                  >
                    {previewLabelSample}
                  </div>
                </div>
              </div>
            </div>

            <div className="security-footer-bar">
              <span className="security-footer-meta">
                Preview: <code>{previewLabelSample}</code>
              </span>
              <div className="security-footer-btns">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!sourceBytes || busy}
                  onClick={() => handleApplyNumbering('download')}
                >
                  <Download size={15} />
                  <span>{t.plStampDownloadPdf}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!sourceBytes || busy}
                  onClick={() => handleApplyNumbering('workspace')}
                >
                  <Hash size={15} />
                  <span>{busy ? 'Stamping…' : 'Apply to Workspace'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: WATERMARKS (TEXT & LOGO IMAGE)
           ============================================================ */}
        {tab === 'watermark' && (
          <div className="security-tab-body">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePickWatermarkLogo(f);
                e.target.value = '';
              }}
            />

            <div className="security-two-col">
              <div className="security-card">
                <div className="security-preset-strip">
                  <button
                    type="button"
                    className={`btn btn-xs ${
                      wmOpts.kind === 'text' ? 'btn-primary' : 'btn-secondary'
                    }`}
                    onClick={() => setWmOpts((p) => ({ ...p, kind: 'text' }))}
                  >
                    Text Watermark
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${
                      wmOpts.kind === 'image' ? 'btn-primary' : 'btn-secondary'
                    }`}
                    onClick={() => setWmOpts((p) => ({ ...p, kind: 'image' }))}
                  >
                    Logo / Image Watermark
                  </button>
                </div>

                {wmOpts.kind === 'text' ? (
                  <>
                    <label className="ocr-field">
                      <span>{t.plWatermarkText}</span>
                      <input
                        type="text"
                        value={wmOpts.text}
                        onChange={(e) => setWmOpts((p) => ({ ...p, text: e.target.value }))}
                        placeholder="CONFIDENTIAL"
                        className="text-input"
                      />
                    </label>
                    <div className="security-preset-strip">
                      {WATERMARK_QUICK_CHIPS.map((chip) => (
                        <button
                          key={chip.text}
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() =>
                            setWmOpts((p) => ({
                              ...p,
                              text: chip.text,
                              colorHex: chip.color,
                            }))
                          }
                        >
                          {chip.text}
                        </button>
                      ))}
                    </div>
                    <div className="cert-form-grid">
                      <label className="ocr-field">
                        <span>Font Size ({wmOpts.fontSize} pt)</span>
                        <input
                          type="range"
                          min={20}
                          max={110}
                          value={wmOpts.fontSize}
                          onChange={(e) =>
                            setWmOpts((p) => ({ ...p, fontSize: Number(e.target.value) }))
                          }
                        />
                      </label>
                      <label className="ocr-field">
                        <span>{t.plInkColor}</span>
                        <input
                          type="color"
                          value={wmOpts.colorHex}
                          onChange={(e) => setWmOpts((p) => ({ ...p, colorHex: e.target.value }))}
                          className="color-swatch-input"
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="unlock-dropzone-row">
                      <div>
                        <strong>{wmLogoFileName || 'No logo image selected'}</strong>
                        <span className="unlock-sub">{t.plSupportsTransparentPngJpg}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => logoInputRef.current?.click()}
                      >
                        <ImagePlus size={14} />
                        <span>{t.plChooseLogo}</span>
                      </button>
                    </div>
                    <label className="ocr-field">
                      <span>Logo Width ({wmOpts.imageScalePercent}% of page)</span>
                      <input
                        type="range"
                        min={12}
                        max={85}
                        value={wmOpts.imageScalePercent}
                        onChange={(e) =>
                          setWmOpts((p) => ({ ...p, imageScalePercent: Number(e.target.value) }))
                        }
                      />
                    </label>
                  </>
                )}

                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>{t.plPlacementPattern}</span>
                    <select
                      value={wmOpts.placement}
                      onChange={(e) =>
                        setWmOpts((p) => ({
                          ...p,
                          placement: e.target.value as WatermarkOptions['placement'],
                        }))
                      }
                      className="select-input"
                    >
                      <option value="diagonal-center">{t.plCenterDiagonal}</option>
                      <option value="horizontal-center">{t.plCenterHorizontal}</option>
                      <option value="tiled-grid">{t.plTiled34Security}</option>
                      <option value="top-right-stamp">{t.plTopRightCornerStamp}</option>
                    </select>
                  </label>

                  <label className="ocr-field">
                    <span>{t.plLayeringMode}</span>
                    <select
                      value={wmOpts.layerOrder}
                      onChange={(e) =>
                        setWmOpts((p) => ({
                          ...p,
                          layerOrder: e.target.value as WatermarkOptions['layerOrder'],
                        }))
                      }
                      className="select-input"
                    >
                      <option value="behind">{t.plBehindTextMultiplyCrisp}</option>
                      <option value="over">{t.plOverPageContent}</option>
                    </select>
                  </label>
                </div>

                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>Opacity ({Math.round(wmOpts.opacity * 100)}%)</span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={Math.round(wmOpts.opacity * 100)}
                      onChange={(e) =>
                        setWmOpts((p) => ({ ...p, opacity: Number(e.target.value) / 100 }))
                      }
                    />
                  </label>
                  <label className="ocr-field">
                    <span>Rotation ({wmOpts.rotationDeg}°)</span>
                    <input
                      type="range"
                      min={-90}
                      max={90}
                      value={wmOpts.rotationDeg}
                      onChange={(e) =>
                        setWmOpts((p) => ({ ...p, rotationDeg: Number(e.target.value) }))
                      }
                    />
                  </label>
                </div>

                <label className="ocr-field">
                  <span>{t.plApplyToPages}</span>
                  <select
                    value={wmOpts.pageScope}
                    onChange={(e) =>
                      setWmOpts((p) => ({
                        ...p,
                        pageScope: e.target.value as WatermarkOptions['pageScope'],
                      }))
                    }
                    className="select-input"
                  >
                    <option value="all">All Pages ({pageCount})</option>
                    <option value="current">Current Page (Page {activePageIndex + 1})</option>
                    {selectedPages.length > 0 && (
                      <option value="selected">Selected Pages ({selectedPages.length})</option>
                    )}
                  </select>
                </label>
              </div>

              {/* Right: Live Watermark Preview Sheet */}
              <div className="security-card">
                <div className="security-card-head">
                  <Stamp size={16} className="emerald-icon" />
                  <div>
                    <h4>{t.plLiveWatermarkSheetPreview}</h4>
                    <p>
                      {wmOpts.layerOrder === 'behind'
                        ? 'Multiply mode keeps black text 100% dark on vector & scanned pages'
                        : 'Foreground stamp overlays directly across all page elements'}
                    </p>
                  </div>
                </div>

                <div className="mini-page-sheet wm-sheet">
                  <div className="mini-page-lines">
                    <div className="fake-line title" />
                    <div className="fake-line" />
                    <div className="fake-line" />
                    <div className="fake-line" />
                    <div className="fake-line short" />
                  </div>

                  <div
                    className={`wm-live-layer ${wmOpts.placement}`}
                    style={{ opacity: wmOpts.opacity }}
                  >
                    {wmOpts.kind === 'image' && wmLogoPreviewUrl ? (
                      <img
                        src={wmLogoPreviewUrl}
                        alt="Watermark logo"
                        style={{
                          width: `${wmOpts.imageScalePercent}%`,
                          transform: `rotate(${-wmOpts.rotationDeg}deg)`,
                        }}
                      />
                    ) : (
                      <span
                        className="wm-preview-text"
                        style={{
                          color: wmOpts.colorHex,
                          transform:
                            wmOpts.placement === 'top-right-stamp'
                              ? 'none'
                              : `rotate(${-wmOpts.rotationDeg}deg)`,
                          fontSize: `${Math.max(12, Math.round(wmOpts.fontSize * 0.34))}px`,
                        }}
                      >
                        {wmOpts.text || 'WATERMARK'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="security-footer-bar">
              <span className="security-footer-meta">
                100% vector text / lossless embedded XObject stamping
              </span>
              <div className="security-footer-btns">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!sourceBytes || busy}
                  onClick={() => handleApplyWatermark('download')}
                >
                  <Download size={15} />
                  <span>{t.plWatermarkDownloadPdf}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!sourceBytes || busy}
                  onClick={() => handleApplyWatermark('workspace')}
                >
                  <Stamp size={15} />
                  <span>{busy ? 'Applying…' : 'Apply Watermark to Workspace'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 4: INTERACTIVE CROP & 1-CLICK AUTO WHITE-MARGIN TRIMMER
           ============================================================ */}
        {tab === 'crop' && (
          <div className="security-tab-body">
            <div className="security-two-col">
              {/* Left: Controls & Auto-Trim */}
              <div className="security-card">
                <div className="security-card-head">
                  <Sparkles size={16} className="emerald-icon" />
                  <div>
                    <h4>{t.pl1ClickAutoWhite}</h4>
                    <p>
                      Detects outer whitespace across pages so dense articles & scans fill mobile
                      and desktop screens cleanly
                    </p>
                  </div>
                </div>

                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>{t.plPagesToCrop}</span>
                    <select
                      value={cropScope}
                      onChange={(e) =>
                        setCropScope(e.target.value as 'all' | 'selected' | 'current')
                      }
                      className="select-input"
                    >
                      <option value="all">All Pages Uniformly ({pageCount})</option>
                      {selectedPages.length > 0 && (
                        <option value="selected">Selected Pages ({selectedPages.length})</option>
                      )}
                      <option value="current">Previewed Page Only (Page {cropPreviewPageIdx + 1})</option>
                    </select>
                  </label>

                  <label className="ocr-field">
                    <span>{t.plBreathingPadding}</span>
                    <select
                      value={autoTrimPadding}
                      onChange={(e) => setAutoTrimPadding(Number(e.target.value))}
                      className="select-input"
                    >
                      <option value={0.6}>{t.plTight06Max}</option>
                      <option value={1.8}>{t.plBalanced18Recommended}</option>
                      <option value={3.2}>{t.plGenerous32Margin}</option>
                    </select>
                  </label>
                </div>

                <div className="crop-action-strip">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!pdfProxy || busy}
                    onClick={handleAutoTrimDetect}
                  >
                    <Sparkles size={15} />
                    <span>{busy ? 'Scanning Ink Bounds…' : 'Auto-Detect White Margins'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      setCropInsets({
                        topPercent: 0,
                        rightPercent: 0,
                        bottomPercent: 0,
                        leftPercent: 0,
                      })
                    }
                  >
                    <RotateCcw size={14} />
                    <span>{t.plReset}</span>
                  </button>
                </div>

                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>Top Inset ({cropInsets.topPercent}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={42}
                      step={0.5}
                      value={cropInsets.topPercent}
                      onChange={(e) =>
                        setCropInsets((p) => ({ ...p, topPercent: Number(e.target.value) }))
                      }
                    />
                  </label>
                  <label className="ocr-field">
                    <span>Bottom Inset ({cropInsets.bottomPercent}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={42}
                      step={0.5}
                      value={cropInsets.bottomPercent}
                      onChange={(e) =>
                        setCropInsets((p) => ({ ...p, bottomPercent: Number(e.target.value) }))
                      }
                    />
                  </label>
                  <label className="ocr-field">
                    <span>Left Inset ({cropInsets.leftPercent}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={42}
                      step={0.5}
                      value={cropInsets.leftPercent}
                      onChange={(e) =>
                        setCropInsets((p) => ({ ...p, leftPercent: Number(e.target.value) }))
                      }
                    />
                  </label>
                  <label className="ocr-field">
                    <span>Right Inset ({cropInsets.rightPercent}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={42}
                      step={0.5}
                      value={cropInsets.rightPercent}
                      onChange={(e) =>
                        setCropInsets((p) => ({ ...p, rightPercent: Number(e.target.value) }))
                      }
                    />
                  </label>
                </div>
              </div>

              {/* Right: Interactive Visual Crop Stage */}
              <div className="security-card crop-stage-card">
                <div className="security-card-head-between">
                  <span className="crop-stage-label">
                    Drag corners to adjust `CropBox` / `MediaBox`
                  </span>
                  <select
                    value={cropPreviewPageIdx}
                    onChange={(e) => setCropPreviewPageIdx(Number(e.target.value))}
                    className="select-input"
                    style={{ width: 135 }}
                  >
                    {Array.from({ length: Math.max(1, pageCount) }, (_, idx) => (
                      <option key={idx} value={idx}>
                        Page {idx + 1}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="crop-preview-viewport">
                  {cropThumbUrl ? (
                    <div
                      ref={cropStageRef}
                      className="crop-interactive-wrap"
                      onPointerMove={handleCropPointerMove}
                      onPointerUp={() => setDragCorner(null)}
                      onPointerCancel={() => setDragCorner(null)}
                    >
                      <img
                        src={cropThumbUrl}
                        alt="Crop preview"
                        className="crop-preview-img"
                        draggable={false}
                      />

                      <div
                        className="crop-box-rect"
                        style={{
                          top: `${cropInsets.topPercent}%`,
                          right: `${cropInsets.rightPercent}%`,
                          bottom: `${cropInsets.bottomPercent}%`,
                          left: `${cropInsets.leftPercent}%`,
                        }}
                      >
                        {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                          <div
                            key={corner}
                            className={`crop-handle handle-${corner}`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              (e.currentTarget.parentElement?.parentElement as HTMLElement)?.setPointerCapture(
                                e.pointerId
                              );
                              setDragCorner(corner);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="thumb-skeleton">{t.plRenderingPagePreview}</div>
                  )}
                </div>
              </div>
            </div>

            <div className="security-footer-bar">
              <span className="security-footer-meta">
                Updates PDF `CropBox`, `MediaBox` & `TrimBox` with full Undo (`Ctrl+Z`) support
              </span>
              <div className="security-footer-btns">
                <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!sourceBytes || busy}
                  onClick={handleApplyCrop}
                >
                  <Crop size={15} />
                  <span>{busy ? 'Cropping Pages…' : 'Apply Crop to Workspace'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
