import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Gauge,
  Layers,
  Sliders,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CompressionOptions,
  CompressionPresetId,
  CompressionResult,
  PdfSpaceBreakdown,
} from '../types/pdf';
import {
  COMPRESSION_PRESETS,
  analyzePdfSpace,
  compressPdfAdvanced,
} from '../services/compressionEngine';
import { openPdfForRendering, renderPdfPageToCanvas } from '../services/pdfEngine';
import { useUiPreferences } from '../i18n/I18nContext';

interface CompressionStudioModalProps {
  isOpen: boolean;
  fileName: string;
  sourceBytes: Uint8Array | null;
  initialPageIndex: number;
  onClose: () => void;
  onApplyCompressed: (result: CompressionResult, presetLabel: string) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CompressionStudioModal: React.FC<CompressionStudioModalProps> = ({
  isOpen,
  fileName,
  sourceBytes,
  initialPageIndex,
  onClose,
  onApplyCompressed,
}) => {
  const { t, fmt } = useUiPreferences();
  const [breakdown, setBreakdown] = useState<PdfSpaceBreakdown | null>(null);
  const [options, setOptions] = useState<CompressionOptions>(COMPRESSION_PRESETS.balanced);
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);

  // Preview state
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(initialPageIndex);
  const [previewZoom, setPreviewZoom] = useState<number>(0.95);
  const [origProxy, setOrigProxy] = useState<PDFDocumentProxy | null>(null);
  const [compProxy, setCompProxy] = useState<PDFDocumentProxy | null>(null);

  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const origScrollRef = useRef<HTMLDivElement | null>(null);
  const compScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef<boolean>(false);

  // Reset & analyze PDF when modal opens
  useEffect(() => {
    if (!isOpen || !sourceBytes) return;
    let cancelled = false;
    setPreviewPageIdx(initialPageIndex);

    analyzePdfSpace(sourceBytes)
      .then((info) => {
        if (!cancelled) setBreakdown(info);
      })
      .catch((err) => console.error('Space analysis failed:', err));

    let loadedOrig: PDFDocumentProxy | null = null;
    openPdfForRendering(sourceBytes)
      .then((proxy) => {
        if (cancelled) {
          proxy.destroy().catch(() => {});
          return;
        }
        loadedOrig = proxy;
        setOrigProxy(proxy);
      })
      .catch((err) => console.error('Original preview open failed:', err));

    return () => {
      cancelled = true;
      if (loadedOrig) loadedOrig.destroy().catch(() => {});
      setOrigProxy(null);
    };
  }, [isOpen, sourceBytes, initialPageIndex]);

  // Run live compression with debounce whenever `options` or `sourceBytes` changes
  useEffect(() => {
    if (!isOpen || !sourceBytes) return;
    let cancelled = false;
    setIsCompressing(true);

    const timer = setTimeout(async () => {
      try {
        const res = await compressPdfAdvanced(sourceBytes, options);
        if (cancelled) return;
        setResult(res);

        const nextProxy = await openPdfForRendering(res.bytes);
        if (cancelled) {
          nextProxy.destroy().catch(() => {});
          return;
        }
        setCompProxy((prev) => {
          if (prev) prev.destroy().catch(() => {});
          return nextProxy;
        });
      } catch (err) {
        console.error('Compression preview failed:', err);
      } finally {
        if (!cancelled) setIsCompressing(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, sourceBytes, options]);

  // Clean up compressed proxy on close
  useEffect(() => {
    if (!isOpen && compProxy) {
      compProxy.destroy().catch(() => {});
      setCompProxy(null);
    }
  }, [isOpen, compProxy]);

  // Render Original preview canvas
  useEffect(() => {
    if (!isOpen || !origProxy || !origCanvasRef.current) return;
    const safeIdx = Math.max(0, Math.min(origProxy.numPages - 1, previewPageIdx));
    const task = renderPdfPageToCanvas(origProxy, safeIdx, origCanvasRef.current, previewZoom);
    task.promise.catch(() => {});
    return () => task.cancel();
  }, [isOpen, origProxy, previewPageIdx, previewZoom]);

  // Render Compressed preview canvas
  useEffect(() => {
    if (!isOpen || !compProxy || !compCanvasRef.current) return;
    const safeIdx = Math.max(0, Math.min(compProxy.numPages - 1, previewPageIdx));
    const task = renderPdfPageToCanvas(compProxy, safeIdx, compCanvasRef.current, previewZoom);
    task.promise.catch(() => {});
    return () => task.cancel();
  }, [isOpen, compProxy, previewPageIdx, previewZoom]);

  if (!isOpen || !sourceBytes) return null;

  const selectPreset = (presetId: CompressionPresetId) => {
    if (presetId === 'custom') {
      setOptions((prev) => ({ ...prev, preset: 'custom' }));
    } else {
      setOptions(COMPRESSION_PRESETS[presetId]);
    }
  };

  const handleSyncScroll = (source: 'orig' | 'comp') => {
    if (syncingScrollRef.current) return;
    const fromEl = source === 'orig' ? origScrollRef.current : compScrollRef.current;
    const toEl = source === 'orig' ? compScrollRef.current : origScrollRef.current;
    if (!fromEl || !toEl) return;

    syncingScrollRef.current = true;
    toEl.scrollLeft = fromEl.scrollLeft;
    toEl.scrollTop = fromEl.scrollTop;
    requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  const handleDirectDownload = () => {
    if (!result) return;
    const blob = new Blob([new Uint8Array(result.bytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.replace(/\.pdf$/i, '') + '-compressed.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const totalPages = breakdown?.pageCount ?? origProxy?.numPages ?? 1;
  const totalBytes = breakdown?.totalBytes ?? sourceBytes.byteLength;
  const imgPct = breakdown ? Math.round((breakdown.imagesBytes / Math.max(1, totalBytes)) * 100) : 0;
  const fontPct = breakdown ? Math.round((breakdown.fontsBytes / Math.max(1, totalBytes)) * 100) : 0;
  const streamPct = breakdown
    ? Math.round((breakdown.contentStreamsBytes / Math.max(1, totalBytes)) * 100)
    : 0;
  const metaPct = Math.max(0, 100 - imgPct - fontPct - streamPct);

  const savedBytes = result ? Math.max(0, result.originalSize - result.compressedSize) : 0;
  const savedPct =
    result && result.originalSize > 0
      ? ((savedBytes / result.originalSize) * 100).toFixed(1)
      : '0.0';

  const formatCompressionEngine = (engine: CompressionResult['engine']): string => {
    switch (engine) {
      case 'rust-native+image':
        return t.compressEngineRustNative;
      case 'web-local-xobject':
        return t.compressEngineWebLocal;
      case 'page-rasterizer':
        return t.compressEngineRasterizer;
    }
  };

  const getPresetShortLabel = (preset: CompressionPresetId): string => {
    switch (preset) {
      case 'light':
        return t.compressPresetLightShort;
      case 'balanced':
        return t.compressPresetBalancedShort;
      case 'extreme':
        return t.compressPresetExtremeShort;
      case 'custom':
        return t.compressPresetCustomShort;
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="compress-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge">
              <Gauge size={18} />
            </div>
            <div>
              <h3>{t.compressModalTitle}</h3>
              <span className="compress-sub">{t.compressModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.compressCloseAria}
            title={t.compressCloseAria}
          >
            <X size={18} />
          </button>
        </div>

        {/* Space Breakdown Bar */}
        {breakdown && (
          <div className="space-analyzer-card">
            <div className="analyzer-top-row">
              <span className="analyzer-heading">
                <Layers size={14} />{' '}
                {fmt(t.compressSpaceHeading, { size: formatSize(breakdown.totalBytes) })}
              </span>
              <span className="analyzer-img-meta">
                {fmt(
                  breakdown.imageCount === 1 ? t.compressImgCountOne : t.compressImgCountMany,
                  { count: breakdown.imageCount }
                )}
                {breakdown.largestImageDims
                  ? fmt(t.compressMaxDimsSuffix, { dims: breakdown.largestImageDims })
                  : ''}
              </span>
            </div>

            <div className="space-bar-track">
              {imgPct > 0 && (
                <div
                  className="space-seg seg-images"
                  style={{ width: `${imgPct}%` }}
                  title={fmt(t.compressSegImagesTitle, {
                    size: formatSize(breakdown.imagesBytes),
                  })}
                />
              )}
              {fontPct > 0 && (
                <div
                  className="space-seg seg-fonts"
                  style={{ width: `${fontPct}%` }}
                  title={fmt(t.compressSegFontsTitle, {
                    size: formatSize(breakdown.fontsBytes),
                  })}
                />
              )}
              {streamPct > 0 && (
                <div
                  className="space-seg seg-streams"
                  style={{ width: `${streamPct}%` }}
                  title={fmt(t.compressSegStreamsTitle, {
                    size: formatSize(breakdown.contentStreamsBytes),
                  })}
                />
              )}
              {metaPct > 0 && (
                <div
                  className="space-seg seg-meta"
                  style={{ width: `${metaPct}%` }}
                  title={fmt(t.compressSegMetaTitle, {
                    size: formatSize(breakdown.metadataAndOtherBytes),
                  })}
                />
              )}
            </div>

            <div className="space-legend">
              <span>
                <i className="dot seg-images" />{' '}
                {fmt(t.compressLegendImages, {
                  size: formatSize(breakdown.imagesBytes),
                  pct: imgPct,
                })}
              </span>
              <span>
                <i className="dot seg-fonts" />{' '}
                {fmt(t.compressLegendFonts, {
                  size: formatSize(breakdown.fontsBytes),
                  pct: fontPct,
                })}
              </span>
              <span>
                <i className="dot seg-streams" />{' '}
                {fmt(t.compressLegendStreams, {
                  size: formatSize(breakdown.contentStreamsBytes),
                  pct: streamPct,
                })}
              </span>
              <span>
                <i className="dot seg-meta" />{' '}
                {fmt(t.compressLegendMeta, {
                  size: formatSize(breakdown.metadataAndOtherBytes),
                  pct: metaPct,
                })}
              </span>
            </div>
          </div>
        )}

        {/* Main Split Body: Left Controls + Right Side-by-Side Preview */}
        <div className="compress-body-grid">
          <div className="compress-controls-col">
            <span className="section-label">{t.compressPresetHeading}</span>
            <div className="preset-cards">
              {(
                [
                  {
                    id: 'light',
                    title: t.compressPresetLightTitle,
                    desc: t.compressPresetLightDesc,
                    est: breakdown?.estimatedCompressedBytes.light,
                  },
                  {
                    id: 'balanced',
                    title: t.compressPresetBalancedTitle,
                    desc: t.compressPresetBalancedDesc,
                    est: breakdown?.estimatedCompressedBytes.balanced,
                  },
                  {
                    id: 'extreme',
                    title: t.compressPresetExtremeTitle,
                    desc: t.compressPresetExtremeDesc,
                    est: breakdown?.estimatedCompressedBytes.extreme,
                  },
                  {
                    id: 'custom',
                    title: t.compressPresetCustomTitle,
                    desc: t.compressPresetCustomDesc,
                    est: undefined,
                  },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`preset-card ${options.preset === p.id ? 'active' : ''}`}
                  onClick={() => selectPreset(p.id)}
                >
                  <div className="preset-card-top">
                    <span className="preset-name">{p.title}</span>
                    {p.est !== undefined && (
                      <span className="preset-est">
                        {fmt(t.compressEstPrefix, { size: formatSize(p.est) })}
                      </span>
                    )}
                    {p.id === 'custom' && <Sliders size={14} className="accent-icon" />}
                  </div>
                  <span className="preset-desc">{p.desc}</span>
                </button>
              ))}
            </div>

            {/* Fine-tuning controls (always visible when Custom, or quick-toggles) */}
            <div className="custom-tuning-box">
              <label className="slider-row">
                <div className="slider-label-line">
                  <span>{t.compressMaxDpiLabel}</span>
                  <strong>{options.maxDpi} DPI</strong>
                </div>
                <input
                  type="range"
                  min={60}
                  max={300}
                  step={5}
                  value={options.maxDpi}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      preset: 'custom',
                      maxDpi: Number(e.target.value),
                    }))
                  }
                />
              </label>

              <label className="slider-row">
                <div className="slider-label-line">
                  <span>{t.compressJpegQualityLabel}</span>
                  <strong>
                    {fmt(t.compressPct, { pct: Math.round(options.jpegQuality * 100) })}
                  </strong>
                </div>
                <input
                  type="range"
                  min={25}
                  max={95}
                  step={5}
                  value={Math.round(options.jpegQuality * 100)}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      preset: 'custom',
                      jpegQuality: Number(e.target.value) / 100,
                    }))
                  }
                />
              </label>

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={options.grayscale}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      preset: 'custom',
                      grayscale: e.target.checked,
                    }))
                  }
                />
                <span>{t.compressGrayscaleLabel}</span>
              </label>

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={options.stripMetadata}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      preset: 'custom',
                      stripMetadata: e.target.checked,
                    }))
                  }
                />
                <span>{t.compressStripMetaLabel}</span>
              </label>

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={options.deduplicateStreams}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      preset: 'custom',
                      deduplicateStreams: e.target.checked,
                    }))
                  }
                />
                <span>{t.compressDedupLabel}</span>
              </label>

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={options.rasterizePages}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      preset: 'custom',
                      rasterizePages: e.target.checked,
                    }))
                  }
                />
                <span>{t.compressRasterizeLabel}</span>
              </label>

              {options.rasterizePages && (
                <div className="raster-warning">
                  <AlertTriangle size={14} />
                  <span>{t.compressRasterizeWarn}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Synchronized Side-by-Side Quality Preview */}
          <div className="compress-preview-col">
            <div className="preview-Compare-bar">
              <div className="viewer-nav-group">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={previewPageIdx <= 0}
                  onClick={() => setPreviewPageIdx((p) => Math.max(0, p - 1))}
                  aria-label={t.compressPrevPageTitle}
                  title={t.compressPrevPageTitle}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="page-indicator">
                  {t.compressPageLabel} <strong>{previewPageIdx + 1}</strong> / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={previewPageIdx >= totalPages - 1}
                  onClick={() => setPreviewPageIdx((p) => Math.min(totalPages - 1, p + 1))}
                  aria-label={t.compressNextPageTitle}
                  title={t.compressNextPageTitle}
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <span className="sync-hint">{t.compressSyncPreviewHint}</span>

              <div className="viewer-zoom-group">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setPreviewZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  aria-label={t.compressZoomOutTitle}
                  title={t.compressZoomOutTitle}
                >
                  <ZoomOut size={15} />
                </button>
                <span className="zoom-readout">
                  {fmt(t.compressPct, { pct: Math.round(previewZoom * 100) })}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={() => setPreviewZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  aria-label={t.compressZoomInTitle}
                  title={t.compressZoomInTitle}
                >
                  <ZoomIn size={15} />
                </button>
              </div>
            </div>

            <div className="side-by-side-panes">
              <div className="compare-pane">
                <div className="compare-pane-label">
                  <span>{t.compressOriginalLabel}</span>
                  <strong>{formatSize(sourceBytes.byteLength)}</strong>
                </div>
                <div
                  ref={origScrollRef}
                  className="compare-canvas-scroll"
                  onScroll={() => handleSyncScroll('orig')}
                >
                  <canvas ref={origCanvasRef} className="compare-canvas" />
                </div>
              </div>

              <div className="compare-pane">
                <div className="compare-pane-label compressed">
                  <span>{isCompressing ? t.compressingLabel : t.compressPreviewLabel}</span>
                  {result && (
                    <strong>
                      {formatSize(result.compressedSize)} (
                      {fmt(t.compressDeltaPct, { pct: savedPct })})
                    </strong>
                  )}
                </div>
                <div
                  ref={compScrollRef}
                  className="compare-canvas-scroll"
                  onScroll={() => handleSyncScroll('comp')}
                >
                  <canvas ref={compCanvasRef} className="compare-canvas" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Result Summary & Actions */}
        <div className="compress-footer">
          <div className="compress-result-pill">
            {isCompressing || !result ? (
              <span className="muted-text">{t.compressCalculatingMsg}</span>
            ) : (
              <>
                <span>{formatSize(result.originalSize)}</span>
                <ArrowRight size={15} className="accent-icon" />
                <strong className="highlight-size">{formatSize(result.compressedSize)}</strong>
                <span className={`savings-badge ${savedBytes > 0 ? 'positive' : ''}`}>
                  {savedBytes > 0
                    ? fmt(t.compressSavedBadge, {
                        size: formatSize(savedBytes),
                        pct: savedPct,
                      })
                    : t.compressAlreadyOptimal}
                </span>
                <span className="engine-tag">
                  <Sparkles size={12} />{' '}
                  {fmt(
                    result.imagesProcessed === 1
                      ? t.compressEngineSummaryOne
                      : t.compressEngineSummaryMany,
                    {
                      count: result.imagesProcessed,
                      engine: formatCompressionEngine(result.engine),
                    }
                  )}
                </span>
              </>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t.compressCancelBtn}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!result || isCompressing}
              onClick={handleDirectDownload}
            >
              <Download size={15} /> {t.compressExportCopyBtn}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!result || isCompressing}
              onClick={() => {
                if (result) {
                  onApplyCompressed(result, getPresetShortLabel(options.preset));
                  onClose();
                }
              }}
            >
              <Check size={15} /> {t.compressApplyBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
