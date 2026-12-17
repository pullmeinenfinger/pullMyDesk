import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  Layers,
  Palette,
  Scissors,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CMYK_PROFILES,
  EXPORT_PRESET_SPECS,
  buildSuggestedExportFileName,
  exportPdfWithPrepressOptions,
  renderSoftProofAndAnalyzeInk,
  type CmykProfileId,
  type ExportColorSpace,
  type ExportPdfStandard,
  type ExportPresetId,
  type InkCoverageStats,
  type PrepressExportOptions,
  type PrepressExportResult,
  type SoftProofViewMode,
} from '../services/prepressExportEngine';
import { useUiPreferences } from '../i18n/I18nContext';

interface PrepressExportModalProps {
  isOpen: boolean;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pdfProxy: PDFDocumentProxy | null;
  activePageIndex: number;
  pageCount: number;
  unflattenedSignatureCount: number;
  onClose: () => void;
  onPrepareBaseBytes: () => Promise<Uint8Array | null>;
  onOpenExportedInNewTab: (bytes: Uint8Array, outName: string) => void | Promise<void>;
  onToast: (msg: string) => void;
}

const DPI_QUICK_VALUES = [72, 96, 150, 300, 450, 600] as const;
const BLEED_QUICK_MM = [
  { val: 0, label: '0 mm' },
  { val: 2, label: '2 mm' },
  { val: 3, label: '3 mm' },
  { val: 3.175, label: '⅛ in' },
  { val: 5, label: '5 mm' },
] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PrepressExportModal: React.FC<PrepressExportModalProps> = ({
  isOpen,
  fileName,
  sourceBytes,
  pdfProxy,
  activePageIndex,
  pageCount,
  unflattenedSignatureCount,
  onClose,
  onPrepareBaseBytes,
  onOpenExportedInNewTab,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const [options, setOptions] = useState<PrepressExportOptions>(() => ({
    ...EXPORT_PRESET_SPECS['offset-cmyk'].options,
  }));
  const [customName, setCustomName] = useState<string>('');
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(activePageIndex);
  const [proofMode, setProofMode] = useState<SoftProofViewMode>('cmyk-proof');
  const [inkStats, setInkStats] = useState<InkCoverageStats | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [lastExportSummary, setLastExportSummary] = useState<PrepressExportResult | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseImageDataRef = useRef<{
    pageIdx: number;
    width: number;
    height: number;
    pageWidthPt: number;
    pageHeightPt: number;
    rgba: Uint8ClampedArray;
  } | null>(null);
  const [baseRenderVersion, setBaseRenderVersion] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    setPreviewPageIdx(Math.max(0, Math.min(Math.max(0, pageCount - 1), activePageIndex)));
    setLastExportSummary(null);
    setCustomName('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activePageIndex, pageCount, onClose]);

  const applyPreset = (id: Exclude<ExportPresetId, 'custom'>) => {
    const next = { ...EXPORT_PRESET_SPECS[id].options };
    setOptions(next);
    setLastExportSummary(null);
    if (next.colorSpace === 'cmyk') setProofMode('cmyk-proof');
    else setProofMode('source-rgb');
  };

  const patchOptions = (patch: Partial<PrepressExportOptions>) => {
    setOptions((prev) => ({ ...prev, ...patch, preset: 'custom' }));
    setLastExportSummary(null);
  };

  // Render active page snapshot into offscreen RGBA buffer for instant soft-proof & plate switches
  useEffect(() => {
    if (!isOpen || !pdfProxy || pageCount <= 0) return;
    let cancelled = false;

    (async () => {
      const clamped = Math.max(0, Math.min(pdfProxy.numPages - 1, previewPageIdx));
      const page = await pdfProxy.getPage(clamped + 1);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(1.15, Math.max(0.45, 440 / Math.max(1, vp1.width)));
      const vp = page.getViewport({ scale });
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(vp.width));
      off.height = Math.max(1, Math.round(vp.height));
      const ctx = off.getContext('2d');
      if (!ctx || cancelled) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, off.width, off.height);
      const task = page.render({ canvasContext: ctx, viewport: vp });
      await task.promise;
      if (cancelled) return;
      const imgData = ctx.getImageData(0, 0, off.width, off.height);
      baseImageDataRef.current = {
        pageIdx: clamped,
        width: off.width,
        height: off.height,
        pageWidthPt: vp1.width,
        pageHeightPt: vp1.height,
        rgba: new Uint8ClampedArray(imgData.data),
      };
      setBaseRenderVersion((v) => v + 1);
    })().catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, pdfProxy, previewPageIdx, pageCount]);

  // Apply live Soft-Proof / Plate Separation / TAC Heatmap + visual crop/bleed overlay!
  useEffect(() => {
    const snap = baseImageDataRef.current;
    const canvas = previewCanvasRef.current;
    if (!isOpen || !snap || !canvas) return;

    const showAnyMarks =
      options.drawCropMarks ||
      options.drawBleedGuide ||
      options.drawRegistrationMarks ||
      options.drawColorBars ||
      options.drawPageSlugInfo;
    const pxPerPt = snap.width / Math.max(1, snap.pageWidthPt);
    const bleedPx = Math.round(((options.bleedMm * 72) / 25.4) * pxPerPt);
    const markPadPx = showAnyMarks ? Math.max(18, Math.round(28 * pxPerPt)) : 0;

    const outW = snap.width + (bleedPx + markPadPx) * 2;
    const outH = snap.height + (bleedPx + markPadPx) * 2;
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Sheet background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);

    // Filter RGBA pixels into proof ImageData
    const filtered = ctx.createImageData(snap.width, snap.height);
    const stats = renderSoftProofAndAnalyzeInk(snap.rgba, filtered.data, proofMode, {
      colorSpace: options.colorSpace,
      cmykProfile: options.cmykProfile,
      maxTacPercent: options.maxTacPercent,
      preservePureBlackText: options.preservePureBlackText,
    });
    setInkStats(stats);

    const tmp = document.createElement('canvas');
    tmp.width = snap.width;
    tmp.height = snap.height;
    tmp.getContext('2d')?.putImageData(filtered, 0, 0);

    const trimX = markPadPx + bleedPx;
    const trimY = markPadPx + bleedPx;
    const bleedX = markPadPx;
    const bleedY = markPadPx;
    const bleedW = snap.width + bleedPx * 2;
    const bleedH = snap.height + bleedPx * 2;

    if (options.bleedMode === 'scale-fill' && bleedPx > 0) {
      const s = Math.max(bleedW / snap.width, bleedH / snap.height);
      const dw = snap.width * s;
      const dh = snap.height * s;
      ctx.save();
      ctx.beginPath();
      ctx.rect(bleedX, bleedY, bleedW, bleedH);
      ctx.clip();
      ctx.drawImage(tmp, trimX + (snap.width - dw) / 2, trimY + (snap.height - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      ctx.drawImage(tmp, trimX, trimY);
    }

    // Subtle bleed dashed outline in preview when bleed > 0
    if (bleedPx > 0) {
      ctx.save();
      ctx.strokeStyle = options.drawBleedGuide ? '#d92d68' : 'rgba(217, 45, 104, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(bleedX + 0.5, bleedY + 0.5, bleedW - 1, bleedH - 1);
      ctx.restore();

      // Thin cyan trim reference line
      ctx.save();
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.55)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(trimX + 0.5, trimY + 0.5, snap.width - 1, snap.height - 1);
      ctx.restore();
    }

    // Preview Corner Crop Marks
    if (options.drawCropMarks && markPadPx > 0) {
      const offset = Math.max(4, bleedPx + 3);
      const len = Math.max(8, markPadPx - 5);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 0.9;
      const corners = [
        { x: trimX, y: trimY, dx: -1, dy: -1 },
        { x: trimX + snap.width, y: trimY, dx: 1, dy: -1 },
        { x: trimX, y: trimY + snap.height, dx: -1, dy: 1 },
        { x: trimX + snap.width, y: trimY + snap.height, dx: 1, dy: 1 },
      ];
      for (const c of corners) {
        ctx.beginPath();
        ctx.moveTo(c.x + c.dx * offset, c.y);
        ctx.lineTo(c.x + c.dx * (offset + len), c.y);
        ctx.moveTo(c.x, c.y + c.dy * offset);
        ctx.lineTo(c.x, c.y + c.dy * (offset + len));
        ctx.stroke();
      }
    }

    // Preview Registration Targets
    if (options.drawRegistrationMarks && markPadPx > 0) {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 0.8;
      const centers = [
        { x: outW / 2, y: markPadPx * 0.5 },
        { x: outW / 2, y: outH - markPadPx * 0.5 },
        { x: markPadPx * 0.5, y: outH / 2 },
        { x: outW - markPadPx * 0.5, y: outH / 2 },
      ];
      for (const pt of centers) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(pt.x - 6, pt.y);
        ctx.lineTo(pt.x + 6, pt.y);
        ctx.moveTo(pt.x, pt.y - 6);
        ctx.lineTo(pt.x, pt.y + 6);
        ctx.stroke();
      }
    }

    // Preview Top Color Bars
    if (options.drawColorBars && markPadPx > 0) {
      const colors = [
        '#00aeef',
        '#7fd6f7',
        '#ec008c',
        '#f582c4',
        '#fff200',
        '#fff88a',
        '#ed1c24',
        '#00a651',
        '#2e3192',
        '#000000',
        '#555555',
        '#999999',
        '#cccccc',
      ];
      const sw = 8;
      const sh = 6;
      const by = Math.max(3, markPadPx * 0.5 - sh / 2);
      for (let i = 0; i < colors.length; i++) {
        const bx = trimX + 4 + i * sw;
        if (bx + sw > outW / 2 - 14) break;
        ctx.fillStyle = colors[i];
        ctx.fillRect(bx, by, sw, sh);
        ctx.strokeStyle = '#333333';
        ctx.lineWidth = 0.4;
        ctx.strokeRect(bx, by, sw, sh);
      }
    }

    // Preview Bottom Slug
    if (options.drawPageSlugInfo && markPadPx > 0) {
      ctx.fillStyle = '#334155';
      ctx.font = '7px sans-serif';
      const label = `${fileName.slice(0, 26)} | ${options.colorSpace.toUpperCase()} | ${options.targetDpi} DPI | Bleed ${options.bleedMm}mm`;
      ctx.fillText(label, trimX + 4, outH - Math.max(4, markPadPx * 0.3));
    }
  }, [isOpen, baseRenderVersion, proofMode, options, fileName]);

  const suggestedName = useMemo(
    () => buildSuggestedExportFileName(fileName, { ...options, customFileName: customName }),
    [fileName, options, customName]
  );

  const runExport = async (action: 'download' | 'open-tab') => {
    setIsExporting(true);
    try {
      const prepared = (await onPrepareBaseBytes()) || sourceBytes;
      if (!prepared) {
        onToast('No PDF loaded to export.');
        return;
      }
      const res = await exportPdfWithPrepressOptions(
        prepared,
        fileName,
        { ...options, customFileName: customName || undefined },
        { pdfProxy }
      );
      setLastExportSummary(res);

      if (action === 'download') {
        const blob = new Blob([new Uint8Array(res.bytes)], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.suggestedFileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        onToast(
          `Exported "${res.suggestedFileName}" (${formatBytes(res.exportedSize)} · ${res.colorSpace.toUpperCase()} · ${res.targetDpi} DPI)`
        );
      } else {
        await onOpenExportedInNewTab(res.bytes, res.suggestedFileName);
        onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Prepress export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  if (!isOpen) return null;

  const presetList = Object.values(EXPORT_PRESET_SPECS);
  const currentProfile = CMYK_PROFILES[options.cmykProfile];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.exportModalTitle}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card prepress-export-modal">
        <div className="modal-header tpl-studio-header">
          <div className="tpl-header-title-wrap">
            <div className="tpl-icon-badge prepress-badge">
              <Palette size={18} />
            </div>
            <div>
              <h2>{t.exportModalTitle}</h2>
              <p>{t.exportModalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.plClose}
          >
            <X size={16} />
          </button>
        </div>

        {/* 5 One-Click Presets Strip */}
        <div className="prepress-preset-strip" role="listbox" aria-label={t.plExportPresets}>
          {presetList.map((p) => {
            const active = options.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={active}
                className={`prepress-preset-card ${active ? 'active' : ''}`}
                onClick={() => applyPreset(p.id)}
                title={p.description}
              >
                <span className="prepress-preset-title">{p.label}</span>
                <span className="prepress-preset-tag">{p.badge}</span>
              </button>
            );
          })}
        </div>

        <div className="prepress-studio-body">
          {/* Left Settings Column */}
          <div className="prepress-controls-pane">
            {/* 1. Color Space & CMYK Profile */}
            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Palette size={12} /> {t.exportColorSpace}
                </span>
              </div>
              <div className="calm-segmented-row">
                {(
                  [
                    { id: 'rgb', label: 'sRGB Digital' },
                    { id: 'cmyk', label: 'CMYK Press' },
                    { id: 'grayscale', label: 'Grayscale' },
                  ] as Array<{ id: ExportColorSpace; label: string }>
                ).map((cs) => (
                  <button
                    key={cs.id}
                    type="button"
                    className={`calm-seg-btn ${options.colorSpace === cs.id ? 'active' : ''}`}
                    onClick={() => {
                      patchOptions({ colorSpace: cs.id });
                      if (cs.id === 'cmyk') setProofMode('cmyk-proof');
                      else setProofMode('source-rgb');
                    }}
                  >
                    {cs.label}
                  </button>
                ))}
              </div>

              {options.colorSpace === 'cmyk' && (
                <>
                  <label className="calm-field-mini">
                    <span>{t.exportCmykProfile}</span>
                    <select
                      className="calm-inspector-select"
                      value={options.cmykProfile}
                      onChange={(e) => {
                        const profId = e.target.value as CmykProfileId;
                        patchOptions({
                          cmykProfile: profId,
                          maxTacPercent: CMYK_PROFILES[profId].defaultTacPercent,
                        });
                      }}
                    >
                      {Object.values(CMYK_PROFILES).map((prof) => (
                        <option key={prof.id} value={prof.id}>
                          {prof.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="calm-inspector-slider">
                    <div className="calm-inspector-slider-head">
                      <span>{t.exportMaxTac}</span>
                      <strong>{options.maxTacPercent}%</strong>
                    </div>
                    <input
                      type="range"
                      min={220}
                      max={340}
                      step={10}
                      value={options.maxTacPercent}
                      onChange={(e) => patchOptions({ maxTacPercent: Number(e.target.value) })}
                    />
                  </label>

                  <label className="calm-popover-check">
                    <input
                      type="checkbox"
                      checked={options.preservePureBlackText}
                      onChange={(e) =>
                        patchOptions({ preservePureBlackText: e.target.checked })
                      }
                    />
                    <span>{t.exportPureBlackK}</span>
                  </label>
                </>
              )}
            </div>

            {/* 2. Resolution (DPI) & Compression */}
            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <SlidersHorizontal size={12} /> {t.exportDpiHeading}
                </span>
                <strong>{options.targetDpi} DPI</strong>
              </div>
              <div className="prepress-chip-row">
                {DPI_QUICK_VALUES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`prepress-mini-chip ${options.targetDpi === d ? 'active' : ''}`}
                    onClick={() => patchOptions({ targetDpi: d, resampleImages: true })}
                  >
                    {d}
                  </button>
                ))}
                <input
                  type="number"
                  min={72}
                  max={600}
                  step={1}
                  className="prepress-dpi-input"
                  aria-label={t.plCustomDpi}
                  value={options.targetDpi}
                  onChange={(e) =>
                    patchOptions({
                      targetDpi: Math.max(72, Math.min(600, Number(e.target.value) || 300)),
                    })
                  }
                />
              </div>

              <label className="calm-popover-check">
                <input
                  type="checkbox"
                  checked={options.resampleImages}
                  onChange={(e) => patchOptions({ resampleImages: e.target.checked })}
                />
                <span>Resample high-res images down to {options.targetDpi} DPI</span>
              </label>

              {options.colorSpace === 'rgb' ? (
                <>
                  <div className="calm-segmented-row">
                    <button
                      type="button"
                      className={`calm-seg-btn ${
                        options.imageCompression === 'jpeg' ? 'active' : ''
                      }`}
                      onClick={() => patchOptions({ imageCompression: 'jpeg' })}
                    >
                      JPEG (Compact)
                    </button>
                    <button
                      type="button"
                      className={`calm-seg-btn ${
                        options.imageCompression === 'flate-lossless' ? 'active' : ''
                      }`}
                      onClick={() => patchOptions({ imageCompression: 'flate-lossless' })}
                    >
                      Flate (Lossless)
                    </button>
                  </div>
                  {options.imageCompression === 'jpeg' && (
                    <label className="calm-inspector-slider">
                      <div className="calm-inspector-slider-head">
                        <span>{t.plJpegQuality}</span>
                        <strong>{Math.round(options.jpegQuality * 100)}%</strong>
                      </div>
                      <input
                        type="range"
                        min={45}
                        max={98}
                        step={1}
                        value={Math.round(options.jpegQuality * 100)}
                        onChange={(e) =>
                          patchOptions({ jpegQuality: Number(e.target.value) / 100 })
                        }
                      />
                    </label>
                  )}
                </>
              ) : (
                <p className="calm-inspector-hint">
                  {options.colorSpace === 'cmyk'
                    ? 'Vector text & shapes stay crisp searchable DeviceCMYK; images separate cleanly with lossless Flate compression.'
                    : 'Vector text & shapes convert to DeviceGray; images encode as 1-channel lossless grayscale.'}
                </p>
              )}

              <label className="calm-popover-check">
                <input
                  type="checkbox"
                  checked={options.flattenPagesToRaster}
                  onChange={(e) => patchOptions({ flattenPagesToRaster: e.target.checked })}
                />
                <span>Flatten / rasterize full pages at {options.targetDpi} DPI</span>
              </label>
            </div>

            {/* 3. Bleed, Prepress Marks & PDF/X Standard */}
            <div className="calm-inspector-section">
              <div className="calm-inspector-sec-head">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Scissors size={12} /> {t.exportBleedMarks}
                </span>
                <span>{options.bleedMm} mm</span>
              </div>

              <div className="prepress-chip-row">
                {BLEED_QUICK_MM.map((b) => (
                  <button
                    key={b.val}
                    type="button"
                    className={`prepress-mini-chip ${
                      Math.abs(options.bleedMm - b.val) < 0.01 ? 'active' : ''
                    }`}
                    onClick={() => patchOptions({ bleedMm: b.val })}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {options.bleedMm > 0 && (
                <div className="calm-segmented-row">
                  <button
                    type="button"
                    className={`calm-seg-btn ${options.bleedMode === 'scale-fill' ? 'active' : ''}`}
                    onClick={() => patchOptions({ bleedMode: 'scale-fill' })}
                  >
                    Scale to fill bleed
                  </button>
                  <button
                    type="button"
                    className={`calm-seg-btn ${options.bleedMode === 'white' ? 'active' : ''}`}
                    onClick={() => patchOptions({ bleedMode: 'white' })}
                  >
                    White bleed margin
                  </button>
                </div>
              )}

              <div className="tpl-toggle-grid">
                <label className="calm-popover-check">
                  <input
                    type="checkbox"
                    checked={options.drawCropMarks}
                    onChange={(e) => patchOptions({ drawCropMarks: e.target.checked })}
                  />
                  <span>{t.plCropTrimMarks}</span>
                </label>
                <label className="calm-popover-check">
                  <input
                    type="checkbox"
                    checked={options.drawRegistrationMarks}
                    onChange={(e) => patchOptions({ drawRegistrationMarks: e.target.checked })}
                  />
                  <span>{t.plRegistrationTargets}</span>
                </label>
                <label className="calm-popover-check">
                  <input
                    type="checkbox"
                    checked={options.drawColorBars}
                    onChange={(e) => patchOptions({ drawColorBars: e.target.checked })}
                  />
                  <span>{t.plCmykColorBars}</span>
                </label>
                <label className="calm-popover-check">
                  <input
                    type="checkbox"
                    checked={options.drawBleedGuide}
                    onChange={(e) => patchOptions({ drawBleedGuide: e.target.checked })}
                  />
                  <span>{t.plDashedBleedLine}</span>
                </label>
                <label className="calm-popover-check">
                  <input
                    type="checkbox"
                    checked={options.drawPageSlugInfo}
                    onChange={(e) => patchOptions({ drawPageSlugInfo: e.target.checked })}
                  />
                  <span>{t.plSlugMetadataBar}</span>
                </label>
                <label className="calm-popover-check">
                  <input
                    type="checkbox"
                    checked={options.stripMetadata}
                    onChange={(e) => patchOptions({ stripMetadata: e.target.checked })}
                  />
                  <span>{t.plStripMetadata}</span>
                </label>
              </div>

              <label className="calm-field-mini">
                <span>{t.plPdfStandardOutputintent}</span>
                <div className="calm-segmented-row">
                  {(
                    [
                      { id: 'standard', label: 'Standard PDF' },
                      { id: 'pdfx-1a', label: 'PDF/X-1a' },
                      { id: 'pdfx-4', label: 'PDF/X-4' },
                    ] as Array<{ id: ExportPdfStandard; label: string }>
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      className={`calm-seg-btn ${options.pdfStandard === st.id ? 'active' : ''}`}
                      onClick={() => patchOptions({ pdfStandard: st.id })}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </label>
            </div>
          </div>

          {/* Right Live Soft-Proof, Plate Separation & TAC Ink Meter */}
          <div className="tpl-preview-pane">
            <div className="tpl-preview-bar prepress-proof-bar">
              <div className="prepress-proof-pills" role="group" aria-label={t.exportSoftProof}>
                {(
                  [
                    { id: 'source-rgb', label: 'RGB' },
                    { id: 'cmyk-proof', label: t.exportSoftProof },
                    { id: 'tac-heatmap', label: 'Ink TAC' },
                    { id: 'plate-c', label: 'C' },
                    { id: 'plate-m', label: 'M' },
                    { id: 'plate-y', label: 'Y' },
                    { id: 'plate-k', label: 'K' },
                  ] as Array<{ id: SoftProofViewMode; label: string }>
                ).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    className={`prepress-proof-pill ${proofMode === pm.id ? 'active' : ''} ${
                      pm.id.startsWith('plate-') ? pm.id : ''
                    }`}
                    onClick={() => setProofMode(pm.id)}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              <div className="tpl-preview-pager">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={previewPageIdx <= 0}
                  onClick={() => setPreviewPageIdx((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft size={14} />
                </button>
                <span>
                  {previewPageIdx + 1} / {Math.max(1, pageCount)}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={previewPageIdx >= pageCount - 1}
                  onClick={() => setPreviewPageIdx((p) => Math.min(pageCount - 1, p + 1))}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="tpl-preview-stage">
              <div className="tpl-canvas-frame">
                <canvas ref={previewCanvasRef} className="tpl-preview-canvas" />
              </div>
            </div>

            {/* Live C/M/Y/K Plate Coverage & TAC Ink Telemetry Bar */}
            {inkStats && (
              <div className="prepress-ink-meter-bar">
                <div className="prepress-plate-bars">
                  {[
                    { key: 'C', val: inkStats.avgC, color: '#0095d9' },
                    { key: 'M', val: inkStats.avgM, color: '#d81b77' },
                    { key: 'Y', val: inkStats.avgY, color: '#d4a600' },
                    { key: 'K', val: inkStats.avgK, color: '#2b2d38' },
                  ].map((ch) => (
                    <div key={ch.key} className="prepress-plate-col">
                      <div className="prepress-plate-head">
                        <strong>{ch.key}</strong>
                        <span>{ch.val.toFixed(1)}%</span>
                      </div>
                      <div className="prepress-plate-track">
                        <div
                          className="prepress-plate-fill"
                          style={{
                            width: `${Math.min(100, ch.val * 2.2)}%`,
                            background: ch.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="prepress-tac-summary">
                  <span className="prepress-tac-pill">
                    <Layers size={12} /> {t.plMaxTac} <strong>{inkStats.maxTacPercent}%</strong> /{' '}
                    {inkStats.tacLimitPercent}%
                  </span>
                  {inkStats.overLimitPixelPercent > 0.05 ? (
                    <span className="prepress-tac-status warn">
                      {inkStats.overLimitPixelPercent}% clamped to {currentProfile.shortLabel}
                    </span>
                  ) : (
                    <span className="prepress-tac-status ok">
                      <CheckCircle2 size={12} /> Press Safe
                    </span>
                  )}
                </div>
              </div>
            )}

            {lastExportSummary && (
              <div className="prepress-result-strip">
                <CheckCircle2 size={13} />
                <span>
                  {formatBytes(lastExportSummary.originalSize)} →{' '}
                  <strong>{formatBytes(lastExportSummary.exportedSize)}</strong> ·{' '}
                  {lastExportSummary.vectorStreamsConverted} vector stream(s) ·{' '}
                  {lastExportSummary.pureBlackOpsCount} pure-K op(s) ·{' '}
                  {lastExportSummary.imagesConverted} image(s) separated
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="tpl-studio-footer">
          <div className="prepress-filename-wrap">
            <input
              type="text"
              className="calm-inspector-input prepress-filename-input"
              value={customName}
              placeholder={suggestedName}
              onChange={(e) => setCustomName(e.target.value)}
              aria-label={t.plExportPdfFilename}
            />
            {unflattenedSignatureCount > 0 && (
              <span className="prepress-sig-note">
                Flattens {unflattenedSignatureCount} placed sig(s)
              </span>
            )}
          </div>

          <div className="tpl-footer-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!sourceBytes || isExporting}
              onClick={() => void runExport('open-tab')}
            >
              <FilePlus2 size={14} />
              <span>{t.tplOpenNewTab}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!sourceBytes || isExporting}
              onClick={() => void runExport('download')}
            >
              <Download size={14} />
              <span>{isExporting ? 'Exporting…' : t.exportDownloadBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
