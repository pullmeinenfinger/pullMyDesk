import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeftRight,
  Check,
  Download,
  FileText,
  ImagePlus,
  PlusCircle,
  ScanText,
  Sparkles,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  UpscaleFactor,
  UpscaleProfileId,
  UpscaleTuningParams,
} from '../types/pdf';
import { SUPPORTED_OCR_LANGUAGES } from '../services/ocrEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import {
  DEFAULT_UPSCALE_TUNING,
  UPSCALE_PROFILES,
  createHighDpiPdfFromImageCanvas,
  createSampleBlurryLowResCanvas,
  upscaleCanvasSuperRes,
  upscalePdfDocumentPages,
} from '../services/upscalerEngine';

interface UpscalerStudioModalProps {
  isOpen: boolean;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pdfProxy: PDFDocumentProxy | null;
  docRevision: number;
  pageCount: number;
  activePageIndex: number;
  selectedPages: number[];
  onClose: () => void;
  onApplyUpscaledPdfToWorkspace: (nextBytes: Uint8Array, summary: string) => Promise<void>;
  onOpenImagePdfInWorkspace: (bytes: Uint8Array, name: string) => void;
  onAppendImagePdfToWorkspace: (bytes: Uint8Array) => Promise<void>;
  onToast: (msg: string) => void;
}

function triggerDownload(bytes: Uint8Array, outName: string, mime: string) {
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

export const UpscalerStudioModal: React.FC<UpscalerStudioModalProps> = ({
  isOpen,
  fileName,
  sourceBytes,
  pdfProxy,
  docRevision,
  pageCount,
  activePageIndex,
  selectedPages,
  onClose,
  onApplyUpscaledPdfToWorkspace,
  onOpenImagePdfInWorkspace,
  onAppendImagePdfToWorkspace,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();
  const [sourceMode, setSourceMode] = useState<'pdf' | 'image'>('pdf');
  const [tuning, setTuning] = useState<UpscaleTuningParams>({ ...DEFAULT_UPSCALE_TUNING });

  // PDF mode options
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(0);
  const [scope, setScope] = useState<'current' | 'selected' | 'all'>('current');
  const [preserveText, setPreserveText] = useState<boolean>(true);
  const [runOcrAfter, setRunOcrAfter] = useState<boolean>(false);
  const [ocrLang, setOcrLang] = useState<string>('eng');

  // Standalone image mode state
  const [customImgName, setCustomImgName] = useState<string>('Blurry-Scan-Demo.png');
  const [customImgCanvas, setCustomImgCanvas] = useState<HTMLCanvasElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  // Live Before / After Split-Curtain Preview state
  const [basePreviewCanvas, setBasePreviewCanvas] = useState<HTMLCanvasElement | null>(null);
  const [beforeUrl, setBeforeUrl] = useState<string>('');
  const [afterUrl, setAfterUrl] = useState<string>('');
  const [upscaledCanvasRefState, setUpscaledCanvasRefState] =
    useState<HTMLCanvasElement | null>(null);
  const [dimsInfo, setDimsInfo] = useState<{
    inW: number;
    inH: number;
    outW: number;
    outH: number;
  }>({ inW: 0, inH: 0, outW: 0, outH: 0 });

  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);
  const [loupeZoom, setLoupeZoom] = useState<boolean>(false);
  const [isComputingPreview, setIsComputingPreview] = useState<boolean>(false);
  const [busyMsg, setBusyMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const wipeContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setBusyMsg('');
    setPreviewPageIdx(Math.max(0, Math.min(Math.max(0, pageCount - 1), activePageIndex)));
    if (selectedPages.length > 0) setScope('selected');
  }, [isOpen, activePageIndex, pageCount, selectedPages.length]);

  // 1. Prepare base input canvas from either the selected PDF page OR standalone image
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    if (sourceMode === 'image') {
      const target = customImgCanvas ?? createSampleBlurryLowResCanvas();
      if (!customImgCanvas) {
        setCustomImgCanvas(target);
      }
      setBasePreviewCanvas(target);
      setBeforeUrl(target.toDataURL('image/png'));
      return;
    }

    if (!pdfProxy) return;
    (async () => {
      try {
        const page = await pdfProxy.getPage(previewPageIdx + 1);
        // Render at ~100 DPI base so preview super-resolution runs in <120ms and shows crisp detail gain
        const vp1 = page.getViewport({ scale: 1 });
        const scale = Math.min(1.35, 920 / Math.max(1, Math.max(vp1.width, vp1.height)));
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(vp.width));
        c.height = Math.max(1, Math.round(vp.height));
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;

        if (!cancelled) {
          setBasePreviewCanvas(c);
          setBeforeUrl(c.toDataURL('image/jpeg', 0.9));
        }
      } catch {
        // ignore cancelled page render
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, sourceMode, pdfProxy, docRevision, previewPageIdx, customImgCanvas]);

  // 2. Recompute live Super-Resolution output debounced whenever tuning or basePreviewCanvas changes
  useEffect(() => {
    if (!isOpen || !basePreviewCanvas) return;
    let cancelled = false;
    setIsComputingPreview(true);

    const timer = window.setTimeout(() => {
      try {
        const srCanvas = upscaleCanvasSuperRes(basePreviewCanvas, tuning, 3600);
        if (cancelled) return;
        setUpscaledCanvasRefState(srCanvas);
        setAfterUrl(
          tuning.profile === 'xerox-hd'
            ? srCanvas.toDataURL('image/png')
            : srCanvas.toDataURL('image/jpeg', 0.94)
        );
        setDimsInfo({
          inW: basePreviewCanvas.width,
          inH: basePreviewCanvas.height,
          outW: srCanvas.width,
          outH: srCanvas.height,
        });
      } finally {
        if (!cancelled) setIsComputingPreview(false);
      }
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, basePreviewCanvas, tuning]);

  if (!isOpen) return null;

  const profileLabels: Record<
    UpscaleProfileId,
    { title: string; badge?: string; desc: string }
  > = {
    'document-crisp': {
      title: t.upscaleProfDocTitle,
      badge: t.upscaleProfDocBadge,
      desc: t.upscaleProfDocDesc,
    },
    'diagram-art': {
      title: t.upscaleProfDiagramTitle,
      badge: t.upscaleProfDiagramBadge,
      desc: t.upscaleProfDiagramDesc,
    },
    'photo-natural': {
      title: t.upscaleProfPhotoTitle,
      desc: t.upscaleProfPhotoDesc,
    },
    'xerox-hd': {
      title: t.upscaleProfXeroxTitle,
      desc: t.upscaleProfXeroxDesc,
    },
  };

  const ocrLangNameMap: Record<string, string> = {
    eng: t.scannerOcrLangEng,
    tur: t.scannerOcrLangTur,
    deu: t.scannerOcrLangDeu,
    fra: t.scannerOcrLangFra,
    spa: t.scannerOcrLangSpa,
    ita: t.scannerOcrLangIta,
    por: t.scannerOcrLangPor,
    nld: t.scannerOcrLangNld,
    pol: t.scannerOcrLangPol,
    ces: t.scannerOcrLangCes,
    rus: t.scannerOcrLangRus,
    ukr: t.scannerOcrLangUkr,
    ell: t.scannerOcrLangEll,
    ara: t.scannerOcrLangAra,
    jpn: t.scannerOcrLangJpn,
    chi_sim: t.scannerOcrLangChiSim,
  };

  const localizeOcrLanguageLabel = (code: string, fallback: string): string => {
    const parts = code.split('+');
    if (parts.every((part) => Boolean(ocrLangNameMap[part]))) {
      return `${parts.map((part) => ocrLangNameMap[part]).join(' + ')} (${code})`;
    }
    return fallback;
  };

  const localizeUpscaleProgress = (msg: string): string => {
    const srMatch = msg.match(/^Super-resolving Page (\d+) \((\d+)× ([a-z-]+)\)…$/);
    if (srMatch) {
      const profId = srMatch[3] as UpscaleProfileId;
      return fmt(t.upscaleProgPage, {
        page: srMatch[1],
        scale: srMatch[2],
        profile: profileLabels[profId]?.title ?? srMatch[3],
      });
    }
    const ocrMatch = msg.match(
      /^Running high-accuracy OCR on upscaled Page (\d+) \((\d+)\/(\d+)\)…$/
    );
    if (ocrMatch) {
      return fmt(t.upscaleProgOcr, {
        page: ocrMatch[1],
        current: ocrMatch[2],
        total: ocrMatch[3],
      });
    }
    return msg;
  };

  const handleSelectProfile = (id: UpscaleProfileId) => {
    const def = UPSCALE_PROFILES[id].defaults;
    setTuning((prev) => ({
      ...prev,
      profile: id,
      denoiseStrength: def.denoiseStrength,
      sharpness: def.sharpness,
      contrastBoost: def.contrastBoost,
    }));
  };

  const handleUploadStandaloneImage = (file: File) => {
    setErrorMsg('');
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const maxIn = 1600;
      const sc = Math.min(1, maxIn / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * sc));
      c.height = Math.max(1, Math.round(img.height * sc));
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);

      setCustomImgName(file.name);
      setCustomImgCanvas(c);
      setSourceMode('image');
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setErrorMsg(t.upscaleErrDecodeImage);
    };
    img.src = objUrl;
  };

  const handleApplyPdfUpscale = async (dest: 'workspace' | 'download') => {
    if (!sourceBytes || !pdfProxy) return;
    setErrorMsg('');
    setBusyMsg(t.upscaleStatusRunning);
    try {
      const { bytes, upscaledCount, effectiveDpiEstimate } = await upscalePdfDocumentPages(
        sourceBytes,
        pdfProxy,
        {
          tuning,
          scope,
          preserveSelectableText: preserveText,
          runOcrAfterUpscale: runOcrAfter,
          ocrLanguage: ocrLang,
        },
        previewPageIdx,
        selectedPages,
        (msg) => setBusyMsg(localizeUpscaleProgress(msg))
      );

      const summary =
        upscaledCount === 1
          ? fmt(t.upscaleSummarySingular, {
              scale: tuning.scaleFactor,
              dpi: effectiveDpiEstimate,
            })
          : fmt(t.upscaleSummaryPlural, {
              count: upscaledCount,
              scale: tuning.scaleFactor,
              dpi: effectiveDpiEstimate,
            });

      if (dest === 'download') {
        const outName =
          fileName.replace(/\.pdf$/i, '') + `-${tuning.scaleFactor}x-upscaled.pdf`;
        triggerDownload(bytes, outName, 'application/pdf');
        onToast(fmt(t.upscaleToastDownloadedWithSummary, { name: outName, summary }));
      } else {
        await onApplyUpscaledPdfToWorkspace(bytes, summary);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.upscaleErrPdfFailed);
    } finally {
      setBusyMsg('');
    }
  };

  const handleDownloadStandaloneImage = (ext: 'png' | 'jpg') => {
    if (!upscaledCanvasRefState) return;
    const dUrl =
      ext === 'png'
        ? upscaledCanvasRefState.toDataURL('image/png')
        : upscaledCanvasRefState.toDataURL('image/jpeg', 0.94);
    const b64 = dUrl.split(',')[1] || '';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const stem = customImgName.replace(/\.[^.]+$/, '') || 'upscaled-image';
    const outName = `${stem}-${tuning.scaleFactor}x-${upscaledCanvasRefState.width}x${upscaledCanvasRefState.height}.${ext}`;
    triggerDownload(bytes, outName, ext === 'png' ? 'image/png' : 'image/jpeg');
    onToast(fmt(t.upscaleToastDownloaded, { name: outName }));
  };

  const handleImageToWorkspacePdf = async (mode: 'open' | 'append') => {
    if (!upscaledCanvasRefState) return;
    setErrorMsg('');
    setBusyMsg(t.upscaleStatusPackingPdf);
    try {
      const pdfBytes = await createHighDpiPdfFromImageCanvas(
        upscaledCanvasRefState,
        runOcrAfter,
        ocrLang
      );
      const stem = customImgName.replace(/\.[^.]+$/, '') || 'Upscaled-Scan';
      if (mode === 'open') {
        onOpenImagePdfInWorkspace(pdfBytes, `${stem}-${tuning.scaleFactor}x-HD.pdf`);
        onClose();
      } else {
        await onAppendImagePdfToWorkspace(pdfBytes);
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.upscaleErrPdfFailed);
    } finally {
      setBusyMsg('');
    }
  };

  const updateSplitFromPointer = (clientX: number) => {
    const el = wipeContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
    setSplitPercent(pct);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="scanner-studio-modal" onClick={(e) => e.stopPropagation()}>
        <input
          ref={imgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/bmp"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) handleUploadStandaloneImage(f);
          }}
        />

        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge upscale-accent">
              <Sparkles size={18} />
            </div>
            <div>
              <h3>{t.upscaleModalTitle}</h3>
              <span className="compress-sub">{t.upscaleModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.upscaleCloseAria}
            title={t.upscaleCloseAria}
          >
            <X size={18} />
          </button>
        </div>

        {/* Source Mode Switcher */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${sourceMode === 'pdf' ? 'active' : ''}`}
            onClick={() => setSourceMode('pdf')}
          >
            <FileText size={15} />
            <span>{fmt(t.upscaleTabPdf, { fileName })}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${sourceMode === 'image' ? 'active' : ''}`}
            onClick={() => setSourceMode('image')}
          >
            <ImagePlus size={15} />
            <span>{t.upscaleTabImage}</span>
          </button>
        </div>

        {busyMsg && (
          <div className="ocr-progress-wrap">
            <span className="ocr-progress-text">{busyMsg}</span>
          </div>
        )}
        {errorMsg && <div className="security-alert error">{errorMsg}</div>}

        <div className="scanner-workspace-grid">
          {/* LEFT: Super-Resolution Controls */}
          <div className="compress-controls-col">
            {sourceMode === 'image' && (
              <div className="custom-tuning-box">
                <div className="security-card-head-between">
                  <strong style={{ fontSize: 12.5 }}>{customImgName}</strong>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() => imgInputRef.current?.click()}
                    >
                      <ImagePlus size={12} /> {t.upscaleChooseImageBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        setCustomImgName('Blurry-75DPI-Demo.png');
                        setCustomImgCanvas(createSampleBlurryLowResCanvas());
                      }}
                      title={t.upscaleDemoTitle}
                    >
                      <Wand2 size={12} /> {t.upscaleDemoBtn}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Scale Factor Selector */}
            <span className="section-label">{t.upscaleMultiplierHeading}</span>
            <div className="upscale-factor-pills">
              {([2, 3, 4] as UpscaleFactor[]).map((factor) => (
                <button
                  key={factor}
                  type="button"
                  className={`upscale-factor-btn ${
                    tuning.scaleFactor === factor ? 'active' : ''
                  }`}
                  onClick={() => setTuning((p) => ({ ...p, scaleFactor: factor }))}
                >
                  <strong>{factor}×</strong>
                  <span>
                    {factor === 2
                      ? t.upscaleFactor2Label
                      : factor === 3
                        ? t.upscaleFactor3Label
                        : t.upscaleFactor4Label}
                  </span>
                </button>
              ))}
            </div>

            {/* 4 Super-Resolution Profiles */}
            <span className="section-label">{t.upscaleProfileHeading}</span>
            <div className="preset-cards">
              {(Object.keys(UPSCALE_PROFILES) as UpscaleProfileId[]).map((id) => {
                const prof = profileLabels[id];
                return (
                  <button
                    key={id}
                    type="button"
                    className={`preset-card ${tuning.profile === id ? 'active' : ''}`}
                    onClick={() => handleSelectProfile(id)}
                  >
                    <div className="preset-card-top">
                      <span className="preset-name">{prof.title}</span>
                      {prof.badge && <span className="preset-est">{prof.badge}</span>}
                    </div>
                    <span className="preset-desc">{prof.desc}</span>
                  </button>
                );
              })}
            </div>

            {/* Fine-Tuning Sliders */}
            <div className="custom-tuning-box">
              <label className="slider-row">
                <div className="slider-label-line">
                  <span>{t.upscaleSliderDenoise}</span>
                  <strong>{fmt(t.upscalePct, { pct: tuning.denoiseStrength })}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={4}
                  value={tuning.denoiseStrength}
                  onChange={(e) =>
                    setTuning((p) => ({ ...p, denoiseStrength: Number(e.target.value) }))
                  }
                />
              </label>

              <label className="slider-row">
                <div className="slider-label-line">
                  <span>{t.upscaleSliderSharpness}</span>
                  <strong>{fmt(t.upscalePct, { pct: tuning.sharpness })}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={4}
                  value={tuning.sharpness}
                  onChange={(e) =>
                    setTuning((p) => ({ ...p, sharpness: Number(e.target.value) }))
                  }
                />
              </label>

              <label className="slider-row">
                <div className="slider-label-line">
                  <span>{t.upscaleSliderContrast}</span>
                  <strong>{fmt(t.upscalePct, { pct: tuning.contrastBoost })}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={4}
                  value={tuning.contrastBoost}
                  onChange={(e) =>
                    setTuning((p) => ({ ...p, contrastBoost: Number(e.target.value) }))
                  }
                />
              </label>
            </div>

            {/* PDF Scope & Post-Upscale OCR Options */}
            <div className="custom-tuning-box">
              {sourceMode === 'pdf' && (
                <>
                  <label className="ocr-field">
                    <span>{t.upscaleScopeLabel}</span>
                    <select
                      value={scope}
                      onChange={(e) =>
                        setScope(e.target.value as 'current' | 'selected' | 'all')
                      }
                      className="select-input"
                    >
                      <option value="current">
                        {fmt(t.upscaleScopeCurrent, { page: previewPageIdx + 1 })}
                      </option>
                      {selectedPages.length > 0 && (
                        <option value="selected">
                          {fmt(t.upscaleScopeSelected, { count: selectedPages.length })}
                        </option>
                      )}
                      <option value="all">
                        {fmt(t.upscaleScopeAll, { count: pageCount })}
                      </option>
                    </select>
                  </label>

                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={preserveText}
                      disabled={runOcrAfter}
                      onChange={(e) => setPreserveText(e.target.checked)}
                    />
                    <span>{t.upscalePreserveTextLabel}</span>
                  </label>
                </>
              )}

              <label className="check-row">
                <input
                  type="checkbox"
                  checked={runOcrAfter}
                  onChange={(e) => setRunOcrAfter(e.target.checked)}
                />
                <span>
                  <ScanText size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  {t.upscaleRunOcrLabel}
                </span>
              </label>

              {runOcrAfter && (
                <select
                  value={ocrLang}
                  onChange={(e) => setOcrLang(e.target.value)}
                  className="mini-select"
                >
                  {SUPPORTED_OCR_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {localizeOcrLanguageLabel(l.code, l.label)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* RIGHT: Interactive Before / After Split-Curtain Wipe Preview */}
          <div className="scanner-preview-col">
            <div className="preview-Compare-bar">
              <div className="upscale-dims-pill">
                <span>
                  {dimsInfo.inW}×{dimsInfo.inH}px
                </span>
                <span style={{ color: 'var(--sky-fg)', fontWeight: 700 }}>
                  {fmt(t.upscaleDimsOut, {
                    w: dimsInfo.outW,
                    h: dimsInfo.outH,
                    scale: tuning.scaleFactor,
                  })}
                </span>
                {isComputingPreview && (
                  <span className="sync-hint">{t.upscaleEnhancingHint}</span>
                )}
              </div>

              <div className="viewer-zoom-group">
                {sourceMode === 'pdf' && pageCount > 1 && (
                  <select
                    value={previewPageIdx}
                    onChange={(e) => setPreviewPageIdx(Number(e.target.value))}
                    className="mini-select"
                  >
                    {Array.from({ length: pageCount }, (_, idx) => (
                      <option key={idx} value={idx}>
                        {fmt(t.upscalePageOption, { page: idx + 1 })}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  className={`btn btn-ghost btn-xs ${loupeZoom ? 'active-text-layer' : ''}`}
                  onClick={() => setLoupeZoom((z) => !z)}
                  title={t.upscaleLoupeTitle}
                >
                  <ZoomIn size={13} />
                  <span>{loupeZoom ? t.upscaleZoom200 : t.upscaleFitFrame}</span>
                </button>
              </div>
            </div>

            <div className="scanner-stage-scroll">
              {beforeUrl && afterUrl ? (
                <div
                  ref={wipeContainerRef}
                  className={`upscale-wipe-stage ${loupeZoom ? 'loupe-zoomed' : ''}`}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsDraggingSplit(true);
                    updateSplitFromPointer(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (isDraggingSplit) updateSplitFromPointer(e.clientX);
                  }}
                  onPointerUp={() => setIsDraggingSplit(false)}
                  onPointerCancel={() => setIsDraggingSplit(false)}
                >
                  {/* Full-frame AFTER (Super-Resolved) Layer */}
                  <img
                    src={afterUrl}
                    alt={t.upscaleAltAfter}
                    className="upscale-img-after"
                    draggable={false}
                  />

                  {/* Clipped BEFORE (Low-Res Original) Layer on Left of Split Line */}
                  <img
                    src={beforeUrl}
                    alt={t.upscaleAltBefore}
                    className="upscale-img-before"
                    style={{
                      clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                    }}
                    draggable={false}
                  />

                  <span className="wipe-corner-tag before">{t.upscaleTagBefore}</span>
                  <span className="wipe-corner-tag after">
                    {fmt(t.upscaleTagAfter, { scale: tuning.scaleFactor })}
                  </span>

                  {/* Vertical Split-Curtain Divider & Handle */}
                  <div
                    className="upscale-wipe-line"
                    style={{ left: `${splitPercent}%` }}
                  >
                    <div className="upscale-wipe-knob">
                      <ArrowLeftRight size={14} />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="thumb-skeleton">{t.upscalePreparingPreview}</div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="compress-footer">
          <span className="vault-privacy-note">{t.upscaleFooterHint}</span>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t.upscaleCancelBtn}
            </button>

            {sourceMode === 'pdf' ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!sourceBytes || Boolean(busyMsg)}
                  onClick={() => handleApplyPdfUpscale('download')}
                >
                  <Download size={15} /> {t.upscaleDownloadPdfBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!sourceBytes || Boolean(busyMsg)}
                  onClick={() => handleApplyPdfUpscale('workspace')}
                >
                  <Check size={15} /> {fmt(t.upscaleApplyPdfBtn, { scale: tuning.scaleFactor })}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!upscaledCanvasRefState}
                  onClick={() => handleDownloadStandaloneImage('png')}
                >
                  <Download size={15} /> {t.upscaleSavePngBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!upscaledCanvasRefState || Boolean(busyMsg)}
                  onClick={() => handleImageToWorkspacePdf('append')}
                >
                  <PlusCircle size={15} /> {t.upscaleAppendPdfBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!upscaledCanvasRefState || Boolean(busyMsg)}
                  onClick={() => handleImageToWorkspacePdf('open')}
                >
                  <Check size={15} /> {t.upscaleOpenHdPdfBtn}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
