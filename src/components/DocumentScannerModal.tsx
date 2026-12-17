import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  CreditCard,
  Crop,
  Download,
  ImagePlus,
  Maximize,
  PlusCircle,
  RotateCw,
  ScanLine,
  ScanText,
  Sparkles,
  Trash2,
  Video,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { BookSpreadSplitOptions, IdCardA4Options, IdCardFormatPreset } from '../types/pdf';
import {
  DEFAULT_SCAN_PARAMS,
  applyDocumentScanFilter,
  buildIdCardFrontBackA4Pdf,
  buildPdfFromScannedPages,
  createSampleBookSpreadPhoto,
  createSampleIdCardPair,
  createSampleSkewedPhonePhoto,
  detectBookSpineSplitX,
  detectDocumentCorners,
  loadSourcePhotoCanvas,
  rectifyPerspectiveQuad,
  splitBookSpreadCanvas,
  type QuadCorners,
  type ScanEnhancementParams,
  type ScanFilterPreset,
  type ScannedPageEntry,
} from '../services/documentScannerEngine';
import { SUPPORTED_OCR_LANGUAGES } from '../services/ocrEngine';
import { useUiPreferences } from '../i18n/I18nContext';

export type ScannerStudioMode = 'standard' | 'id-card' | 'book-spread';

interface DocumentScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenScannedPdf: (bytes: Uint8Array, name: string) => void;
  onAppendScannedPdf: (bytes: Uint8Array, pageCount: number) => void;
}

export const DocumentScannerModal: React.FC<DocumentScannerModalProps> = ({
  isOpen,
  onClose,
  onOpenScannedPdf,
  onAppendScannedPdf,
}) => {
  const { t, fmt } = useUiPreferences();
  const [scannerMode, setScannerMode] = useState<ScannerStudioMode>('standard');

  // --- Mode 1: Standard Multi-Page Scan ---
  const [pages, setPages] = useState<ScannedPageEntry[]>([]);
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [mobileTab, setMobileTab] = useState<'result' | 'crop'>('result');
  const [zoom2x, setZoom2x] = useState<boolean>(false);

  // --- Mode 2: ID Card / Passport (Front + Back -> 1 A4 Sheet) ---
  const [idFront, setIdFront] = useState<ScannedPageEntry | null>(null);
  const [idBack, setIdBack] = useState<ScannedPageEntry | null>(null);
  const [idPreset, setIdPreset] = useState<ScanFilterPreset>('xerox-bw');
  const [idOpts, setIdOpts] = useState<IdCardA4Options>({
    cardFormat: 'id1-card',
    scaleMode: '1to1-exact',
    showCropGuidesAndLabels: true,
    autoOcr: false,
    ocrLanguage: 'eng',
  });
  const idFrontInputRef = useRef<HTMLInputElement | null>(null);
  const idBackInputRef = useRef<HTMLInputElement | null>(null);

  // --- Mode 3: Book Spread Auto-Split ---
  const [bookRectifiedCanvas, setBookRectifiedCanvas] = useState<HTMLCanvasElement | null>(null);
  const [bookSourceUrl, setBookSourceUrl] = useState<string>('');
  const [bookSplitOpts, setBookSplitOpts] = useState<BookSpreadSplitOptions>({
    splitXPercent: 50,
    spineGutterTrimPercent: 1.6,
    readingOrder: 'ltr',
  });
  const [bookFilterPreset, setBookFilterPreset] = useState<ScanFilterPreset>('xerox-bw');
  const [bookSplitPages, setBookSplitPages] = useState<
    { sideLabel: string; processedDataUrl: string; width: number; height: number }[]
  >([]);
  const bookInputRef = useRef<HTMLInputElement | null>(null);

  // Live WebRTC Camera state
  const [isLiveCamOpen, setIsLiveCamOpen] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // PDF compilation options
  const [fitToA4, setFitToA4] = useState<boolean>(true);
  const [autoOcr, setAutoOcr] = useState<boolean>(false);
  const [ocrLang, setOcrLang] = useState<string>('eng');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [statusText, setStatusText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Corner dragging state
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const [draggingCornerIdx, setDraggingCornerIdx] = useState<number | null>(null);

  const sourceCanvasCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsLiveCamOpen(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopLiveCamera();
      setErrorMsg('');
    }
  }, [isOpen]);

  const activePage = pages[activeIdx] || null;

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

  const localizeBookSide = (raw: string): string =>
    raw === 'Left Page'
      ? t.scannerBookSideLeft
      : raw === 'Right Page'
        ? t.scannerBookSideRight
        : raw;

  const localizeScannerProgress = (msg: string): string => {
    const packMatch = msg.match(/^Packing high-contrast scan page (\d+) of (\d+)…$/);
    if (packMatch) {
      return fmt(t.scannerProgPackingPage, { current: packMatch[1], total: packMatch[2] });
    }
    const ocrMatch = msg.match(/^Running local OCR on scanned page (\d+) of (\d+)…$/);
    if (ocrMatch) {
      return fmt(t.scannerProgRunningOcr, { current: ocrMatch[1], total: ocrMatch[2] });
    }
    if (msg === 'Compositing dewarped Front & Back onto single A4 sheet…') {
      return t.scannerProgIdCompositing;
    }
    if (msg === 'Running local WASM OCR on ID / Passport A4 sheet…') {
      return t.scannerProgIdOcr;
    }
    return msg;
  };

  const localizeScannerError = (err: unknown, fallback: string): string => {
    if (!(err instanceof Error)) return fallback;
    if (err.message === 'Could not decode captured photo') return t.scannerErrDecodePhoto;
    if (err.message === 'Canvas context unavailable') return t.scannerErrCanvasUnavailable;
    if (err.message === 'Capture or import at least the Front side of the ID Card / Passport.') {
      return t.scannerErrIdNeedSide;
    }
    return err.message || fallback;
  };

  const renderProcessedOutput = (
    srcCanvas: HTMLCanvasElement,
    corners: QuadCorners,
    rotationDeg: 0 | 90 | 180 | 270,
    params: ScanEnhancementParams
  ): { dataUrl: string; w: number; h: number } => {
    const rectified = rectifyPerspectiveQuad(srcCanvas, corners, rotationDeg);
    const enhanced = applyDocumentScanFilter(rectified, params);
    const dataUrl =
      params.preset === 'xerox-bw'
        ? enhanced.toDataURL('image/png')
        : enhanced.toDataURL('image/jpeg', 0.92);
    return { dataUrl, w: enhanced.width, h: enhanced.height };
  };

  const buildScannedEntry = async (
    source: File | string,
    presetOverride?: ScanFilterPreset
  ): Promise<ScannedPageEntry> => {
    const srcCanvas = await loadSourcePhotoCanvas(source, 3000);
    const corners = detectDocumentCorners(srcCanvas);
    const params: ScanEnhancementParams = {
      ...DEFAULT_SCAN_PARAMS,
      preset: presetOverride ?? DEFAULT_SCAN_PARAMS.preset,
    };
    const { dataUrl, w, h } = renderProcessedOutput(srcCanvas, corners, 0, params);
    const id = crypto.randomUUID();
    sourceCanvasCacheRef.current.set(id, srcCanvas);
    const srcThumbUrl =
      typeof source === 'string' ? source : srcCanvas.toDataURL('image/jpeg', 0.88);

    return {
      id,
      sourceDataUrl: srcThumbUrl,
      sourceWidth: srcCanvas.width,
      sourceHeight: srcCanvas.height,
      corners,
      rotationDeg: 0,
      params,
      processedDataUrl: dataUrl,
      outputWidth: w,
      outputHeight: h,
    };
  };

  const ingestPhotoSource = async (source: File | string) => {
    setIsProcessing(true);
    setErrorMsg('');
    setStatusText(t.scannerStatusDetecting);

    try {
      const entry = await buildScannedEntry(source);
      setPages((prev) => {
        const next = [...prev, entry];
        setActiveIdx(next.length - 1);
        return next;
      });
      setMobileTab('result');
    } catch (err) {
      setErrorMsg(localizeScannerError(err, t.scannerErrProcessPhoto));
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  /* ---------------- Mode 2: ID Card Front/Back Handlers ---------------- */
  const ingestIdCardSide = async (side: 'front' | 'back', source: File | string) => {
    setIsProcessing(true);
    setErrorMsg('');
    setStatusText(side === 'front' ? t.scannerStatusIdFront : t.scannerStatusIdBack);
    try {
      const entry = await buildScannedEntry(source, idPreset);
      if (side === 'front') setIdFront(entry);
      else setIdBack(entry);
    } catch (err) {
      setErrorMsg(localizeScannerError(err, t.scannerErrProcessIdCard));
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  const handleChangeIdFilterPreset = async (nextPreset: ScanFilterPreset) => {
    setIdPreset(nextPreset);
    const updateOne = async (entry: ScannedPageEntry | null) => {
      if (!entry) return null;
      const c =
        sourceCanvasCacheRef.current.get(entry.id) ||
        (await loadSourcePhotoCanvas(entry.sourceDataUrl, 3000));
      const nextParams = { ...entry.params, preset: nextPreset };
      const { dataUrl, w, h } = renderProcessedOutput(c, entry.corners, entry.rotationDeg, nextParams);
      return { ...entry, params: nextParams, processedDataUrl: dataUrl, outputWidth: w, outputHeight: h };
    };
    const [f, b] = await Promise.all([updateOne(idFront), updateOne(idBack)]);
    if (f) setIdFront(f);
    if (b) setIdBack(b);
  };

  const handleExportIdCardA4 = async (dest: 'open' | 'append' | 'download') => {
    if (!idFront && !idBack) return;
    setIsProcessing(true);
    setErrorMsg('');
    try {
      const pdfBytes = await buildIdCardFrontBackA4Pdf(idFront, idBack, idOpts, (msg) =>
        setStatusText(localizeScannerProgress(msg))
      );
      const outName =
        idOpts.cardFormat === 'passport-id3'
          ? 'Passport-1to1-A4-Sheet.pdf'
          : 'ID-Card-Front-Back-A4.pdf';

      if (dest === 'open') {
        onOpenScannedPdf(pdfBytes, outName);
        onClose();
      } else if (dest === 'append') {
        onAppendScannedPdf(pdfBytes, 1);
        onClose();
      } else {
        const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = outName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setErrorMsg(localizeScannerError(err, t.scannerErrBuildIdPdf));
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  /* ---------------- Mode 3: Book Spread Auto-Split Handlers ---------------- */
  const recomputeBookSplit = (
    rectCanvas: HTMLCanvasElement,
    sOpts: BookSpreadSplitOptions,
    preset: ScanFilterPreset
  ) => {
    const res = splitBookSpreadCanvas(rectCanvas, sOpts, {
      ...DEFAULT_SCAN_PARAMS,
      preset,
    });
    setBookSplitPages(res.pages);
  };

  const ingestBookSpreadPhoto = async (source: File | string) => {
    setIsProcessing(true);
    setErrorMsg('');
    setStatusText(t.scannerStatusBookSpread);
    try {
      const srcCanvas = await loadSourcePhotoCanvas(source, 3200);
      const corners = detectDocumentCorners(srcCanvas);
      const rectified = rectifyPerspectiveQuad(srcCanvas, corners, 0);
      const autoSplitX = detectBookSpineSplitX(rectified);
      const nextSplitOpts: BookSpreadSplitOptions = {
        ...bookSplitOpts,
        splitXPercent: autoSplitX,
      };
      setBookRectifiedCanvas(rectified);
      setBookSourceUrl(rectified.toDataURL('image/jpeg', 0.85));
      setBookSplitOpts(nextSplitOpts);
      recomputeBookSplit(rectified, nextSplitOpts, bookFilterPreset);
    } catch (err) {
      setErrorMsg(localizeScannerError(err, t.scannerErrSplitBook));
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  const handleExportBookSplit = async (dest: 'queue' | 'open' | 'append') => {
    if (bookSplitPages.length === 0) return;
    const newEntries: ScannedPageEntry[] = bookSplitPages.map((sp) => ({
      id: crypto.randomUUID(),
      sourceDataUrl: sp.processedDataUrl,
      sourceWidth: sp.width,
      sourceHeight: sp.height,
      corners: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
      rotationDeg: 0,
      params: { ...DEFAULT_SCAN_PARAMS, preset: bookFilterPreset },
      processedDataUrl: sp.processedDataUrl,
      outputWidth: sp.width,
      outputHeight: sp.height,
    }));

    if (dest === 'queue') {
      setPages((prev) => [...prev, ...newEntries]);
      setActiveIdx(pages.length);
      setScannerMode('standard');
      return;
    }

    setIsProcessing(true);
    setErrorMsg('');
    try {
      const pdfBytes = await buildPdfFromScannedPages(newEntries, {
        fitToA4: true,
        autoOcr,
        ocrLanguage: ocrLang,
        onProgress: (msg) => setStatusText(localizeScannerProgress(msg)),
      });
      if (dest === 'open') {
        onOpenScannedPdf(pdfBytes, 'Book-Spread-Split-2p.pdf');
        onClose();
      } else {
        onAppendScannedPdf(pdfBytes, newEntries.length);
        onClose();
      }
    } catch (err) {
      setErrorMsg(localizeScannerError(err, t.scannerErrBookExport));
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  /* ---------------- Standard Mode Recompute & Corner Drag ---------------- */
  const recomputeEntry = async (
    entry: ScannedPageEntry,
    patch: {
      corners?: QuadCorners;
      rotationDeg?: 0 | 90 | 180 | 270;
      params?: ScanEnhancementParams;
    }
  ) => {
    let srcCanvas = sourceCanvasCacheRef.current.get(entry.id);
    if (!srcCanvas) {
      srcCanvas = await loadSourcePhotoCanvas(entry.sourceDataUrl, 3000);
      sourceCanvasCacheRef.current.set(entry.id, srcCanvas);
    }

    const nextCorners = patch.corners ?? entry.corners;
    const nextRot = patch.rotationDeg ?? entry.rotationDeg;
    const nextParams = patch.params ?? entry.params;
    const { dataUrl, w, h } = renderProcessedOutput(srcCanvas, nextCorners, nextRot, nextParams);

    setPages((prev) =>
      prev.map((p) =>
        p.id === entry.id
          ? {
              ...p,
              corners: nextCorners,
              rotationDeg: nextRot,
              params: nextParams,
              processedDataUrl: dataUrl,
              outputWidth: w,
              outputHeight: h,
            }
          : p
      )
    );
  };

  useEffect(() => {
    if (draggingCornerIdx === null || !activePage) return;

    const onPointerMove = (e: PointerEvent) => {
      const stage = cropStageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.max(0.0, Math.min(1.0, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0.0, Math.min(1.0, (e.clientY - rect.top) / rect.height));

      setPages((prev) =>
        prev.map((p) => {
          if (p.id !== activePage.id) return p;
          const updated = [...p.corners] as QuadCorners;
          updated[draggingCornerIdx] = { x: nx, y: ny };
          return { ...p, corners: updated };
        })
      );
    };

    const onPointerUp = () => {
      const idx = draggingCornerIdx;
      setDraggingCornerIdx(null);
      if (idx !== null) {
        setPages((latest) => {
          const cur = latest.find((p) => p.id === activePage.id);
          if (cur) {
            recomputeEntry(cur, { corners: cur.corners });
          }
          return latest;
        });
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggingCornerIdx, activePage?.id]);

  const handleStartLiveCamera = async () => {
    setErrorMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 2560 },
          height: { ideal: 1920 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setIsLiveCamOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setErrorMsg(t.scannerErrCameraDenied);
    }
  };

  const handleCaptureLiveFrame = async () => {
    const vid = videoRef.current;
    if (!vid || vid.videoWidth === 0) return;
    const c = document.createElement('canvas');
    c.width = vid.videoWidth;
    c.height = vid.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0);
    stopLiveCamera();
    const frameUrl = c.toDataURL('image/jpeg', 0.95);
    if (scannerMode === 'book-spread') {
      await ingestBookSpreadPhoto(frameUrl);
    } else if (scannerMode === 'id-card') {
      await ingestIdCardSide(!idFront ? 'front' : 'back', frameUrl);
    } else {
      await ingestPhotoSource(frameUrl);
    }
  };

  const handleExportPdfAction = async (mode: 'open' | 'append' | 'download') => {
    if (pages.length === 0) return;
    setIsProcessing(true);
    setErrorMsg('');
    try {
      const pdfBytes = await buildPdfFromScannedPages(pages, {
        fitToA4,
        autoOcr,
        ocrLanguage: ocrLang,
        onProgress: (msg) => setStatusText(localizeScannerProgress(msg)),
      });

      if (mode === 'open') {
        onOpenScannedPdf(pdfBytes, `Document-Scan-${pages.length}p.pdf`);
        onClose();
      } else if (mode === 'append') {
        onAppendScannedPdf(pdfBytes, pages.length);
        onClose();
      } else {
        const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Document-Scan-${pages.length}p.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setErrorMsg(localizeScannerError(err, t.scannerErrBuildPdf));
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  const handleDownloadActivePng = () => {
    if (!activePage) return;
    const a = document.createElement('a');
    a.href = activePage.processedDataUrl;
    const ext = activePage.params.preset === 'xerox-bw' ? 'png' : 'jpg';
    a.download = `document-scan-page-${activeIdx + 1}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="scanner-studio-modal" onClick={(e) => e.stopPropagation()}>
        {/* Hidden Inputs */}
        <input
          ref={nativeCamInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) await ingestPhotoSource(f);
          }}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={async (e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            for (const f of files) await ingestPhotoSource(f);
          }}
        />
        <input
          ref={idFrontInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) await ingestIdCardSide('front', f);
          }}
        />
        <input
          ref={idBackInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) await ingestIdCardSide('back', f);
          }}
        />
        <input
          ref={bookInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) await ingestBookSpreadPhoto(f);
          }}
        />

        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge scanner-accent">
              <ScanLine size={18} />
            </div>
            <div>
              <h3>{t.scannerModalTitle}</h3>
              <span className="compress-sub">{t.scannerModalSubtitle}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.scannerCloseAria}
            title={t.scannerCloseAria}
          >
            <X size={18} />
          </button>
        </div>

        {/* Phase 10 Scanner Mode Switcher */}
        <div className="sig-tabs">
          <button
            type="button"
            className={`sig-tab ${scannerMode === 'standard' ? 'active' : ''}`}
            onClick={() => setScannerMode('standard')}
          >
            <ScanLine size={15} />
            <span>
              {pages.length > 0
                ? fmt(t.scannerTabStandardCount, { count: pages.length })
                : t.scannerTabStandard}
            </span>
          </button>
          <button
            type="button"
            className={`sig-tab ${scannerMode === 'id-card' ? 'active' : ''}`}
            onClick={() => setScannerMode('id-card')}
          >
            <CreditCard size={15} />
            <span>{t.scannerTabIdCard}</span>
          </button>
          <button
            type="button"
            className={`sig-tab ${scannerMode === 'book-spread' ? 'active' : ''}`}
            onClick={() => setScannerMode('book-spread')}
          >
            <BookOpen size={15} />
            <span>{t.scannerTabBookSpread}</span>
          </button>
        </div>

        {statusText && (
          <div className="ocr-progress-wrap">
            <span className="ocr-progress-text">{statusText}</span>
          </div>
        )}
        {errorMsg && <div className="form-error">{errorMsg}</div>}

        {/* Live WebRTC Viewfinder Overlay */}
        {isLiveCamOpen && (
          <div className="live-cam-box">
            <video ref={videoRef} autoPlay playsInline muted className="live-cam-video" />
            <div className="live-cam-controls">
              <button type="button" className="btn btn-primary" onClick={handleCaptureLiveFrame}>
                <Camera size={16} /> {t.scannerLiveCaptureBtn}
              </button>
              <button type="button" className="btn btn-ghost" onClick={stopLiveCamera}>
                {t.scannerCancelBtn}
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            MODE 1: STANDARD DOCUMENT SCANNER
           ============================================================ */}
        {scannerMode === 'standard' && (
          <>
            <div className="scanner-capture-bar">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isProcessing}
                onClick={() => nativeCamInputRef.current?.click()}
              >
                <Camera size={15} />
                <span>{t.scannerSnapPhotoBtn}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isProcessing}
                onClick={() => galleryInputRef.current?.click()}
              >
                <ImagePlus size={15} />
                <span>{t.scannerImportPhotosBtn}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isProcessing}
                onClick={isLiveCamOpen ? stopLiveCamera : handleStartLiveCamera}
              >
                <Video size={15} />
                <span>
                  {isLiveCamOpen ? t.scannerCloseLiveCamBtn : t.scannerLiveViewfinderBtn}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={isProcessing}
                onClick={async () => {
                  const sampleUrl = createSampleSkewedPhonePhoto();
                  await ingestPhotoSource(sampleUrl);
                }}
              >
                <Wand2 size={15} />
                <span>{t.scannerTryDemoBtn}</span>
              </button>
            </div>

            {!activePage ? (
              <div
                className="scanner-empty-hero"
                onDragOver={(e) => e.preventDefault()}
                onDrop={async (e) => {
                  e.preventDefault();
                  for (const f of Array.from(e.dataTransfer.files)) {
                    if (f.type.startsWith('image/')) await ingestPhotoSource(f);
                  }
                }}
              >
                <Camera size={40} className="accent-icon" />
                <h4>{t.scannerHeroTitle}</h4>
                <p>
                  {t.scannerHeroDescBefore} <strong>{t.scannerSnapPhotoBtn}</strong>{' '}
                  {t.scannerHeroDescAfter}
                </p>
                <div className="scanner-hero-btns">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => nativeCamInputRef.current?.click()}
                  >
                    <Camera size={16} /> {t.scannerHeroTakePhotoBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      const sampleUrl = createSampleSkewedPhonePhoto();
                      await ingestPhotoSource(sampleUrl);
                    }}
                  >
                    <Sparkles size={16} /> {t.scannerHeroLoadSampleBtn}
                  </button>
                </div>
              </div>
            ) : (
              <div className="scanner-workspace-grid">
                <div className="compress-controls-col">
                  <span className="section-label">{t.scannerFilterHeading}</span>
                  <div className="preset-cards">
                    {(
                      [
                        {
                          id: 'xerox-bw',
                          title: t.scannerFilterXeroxBwTitle,
                          badge: t.scannerFilterBestBadge,
                          desc: t.scannerFilterXeroxBwDesc,
                        },
                        {
                          id: 'xerox-gray',
                          title: t.scannerFilterXeroxGrayTitle,
                          badge: undefined,
                          desc: t.scannerFilterXeroxGrayDesc,
                        },
                        {
                          id: 'color-magic',
                          title: t.scannerFilterColorMagicTitle,
                          badge: undefined,
                          desc: t.scannerFilterColorMagicDesc,
                        },
                        {
                          id: 'original',
                          title: t.scannerFilterOriginalTitle,
                          badge: undefined,
                          desc: t.scannerFilterOriginalDesc,
                        },
                      ] as const
                    ).map((modeItem) => (
                      <button
                        key={modeItem.id}
                        type="button"
                        className={`preset-card ${
                          activePage.params.preset === modeItem.id ? 'active' : ''
                        }`}
                        onClick={() =>
                          recomputeEntry(activePage, {
                            params: {
                              ...activePage.params,
                              preset: modeItem.id as ScanFilterPreset,
                            },
                          })
                        }
                      >
                        <div className="preset-card-top">
                          <span className="preset-name">{modeItem.title}</span>
                          {modeItem.badge && <span className="preset-est">{modeItem.badge}</span>}
                        </div>
                        <span className="preset-desc">{modeItem.desc}</span>
                      </button>
                    ))}
                  </div>

                  {activePage.params.preset !== 'original' && (
                    <div className="custom-tuning-box">
                      <label className="slider-row">
                        <div className="slider-label-line">
                          <span>{t.scannerSliderContrast}</span>
                          <strong>{fmt(t.scannerPct, { pct: activePage.params.contrast })}</strong>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={95}
                          step={3}
                          value={activePage.params.contrast}
                          onChange={(e) =>
                            recomputeEntry(activePage, {
                              params: { ...activePage.params, contrast: Number(e.target.value) },
                            })
                          }
                        />
                      </label>

                      <label className="slider-row">
                        <div className="slider-label-line">
                          <span>{t.scannerSliderShadowClean}</span>
                          <strong>{fmt(t.scannerPct, { pct: activePage.params.shadowClean })}</strong>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={activePage.params.shadowClean}
                          onChange={(e) =>
                            recomputeEntry(activePage, {
                              params: { ...activePage.params, shadowClean: Number(e.target.value) },
                            })
                          }
                        />
                      </label>

                      <label className="slider-row">
                        <div className="slider-label-line">
                          <span>{t.scannerSliderSharpness}</span>
                          <strong>{fmt(t.scannerPct, { pct: activePage.params.sharpness })}</strong>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={activePage.params.sharpness}
                          onChange={(e) =>
                            recomputeEntry(activePage, {
                              params: { ...activePage.params, sharpness: Number(e.target.value) },
                            })
                          }
                        />
                      </label>

                      {activePage.params.preset === 'xerox-bw' && (
                        <label className="check-row">
                          <input
                            type="checkbox"
                            checked={activePage.params.despeckle}
                            onChange={(e) =>
                              recomputeEntry(activePage, {
                                params: { ...activePage.params, despeckle: e.target.checked },
                              })
                            }
                          />
                          <span>{t.scannerDespeckleLabel}</span>
                        </label>
                      )}
                    </div>
                  )}

                  <div className="custom-tuning-box">
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={fitToA4}
                        onChange={(e) => setFitToA4(e.target.checked)}
                      />
                      <span>{t.scannerFitA4Label}</span>
                    </label>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={autoOcr}
                        onChange={(e) => setAutoOcr(e.target.checked)}
                      />
                      <span>
                        <ScanText size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                        {t.scannerEmbedOcrLabel}
                      </span>
                    </label>
                    {autoOcr && (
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

                <div className="scanner-preview-col">
                  <div className="preview-Compare-bar">
                    <div className="viewer-tool-pills">
                      <button
                        type="button"
                        className={`tool-pill-btn ${mobileTab === 'crop' ? 'active edit-accent' : ''}`}
                        onClick={() => setMobileTab('crop')}
                      >
                        <Crop size={13} />
                        <span>{t.scannerTabAdjustCorners}</span>
                      </button>
                      <button
                        type="button"
                        className={`tool-pill-btn ${
                          mobileTab === 'result' ? 'active edit-accent' : ''
                        }`}
                        onClick={() => setMobileTab('result')}
                      >
                        <Sparkles size={13} />
                        <span>
                          {fmt(t.scannerTabXeroxResult, {
                            width: activePage.outputWidth,
                            height: activePage.outputHeight,
                          })}
                        </span>
                      </button>
                    </div>

                    <div className="viewer-zoom-group">
                      {mobileTab === 'crop' ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={async () => {
                              const c =
                                sourceCanvasCacheRef.current.get(activePage.id) ||
                                (await loadSourcePhotoCanvas(activePage.sourceDataUrl, 3000));
                              const autoCorners = detectDocumentCorners(c);
                              recomputeEntry(activePage, { corners: autoCorners });
                            }}
                          >
                            <Wand2 size={14} /> {t.scannerAutoDetectBtn}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              recomputeEntry(activePage, {
                                corners: [
                                  { x: 0.01, y: 0.01 },
                                  { x: 0.99, y: 0.01 },
                                  { x: 0.99, y: 0.99 },
                                  { x: 0.01, y: 0.99 },
                                ],
                              })
                            }
                          >
                            <Maximize size={14} /> {t.scannerFullFrameBtn}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={`btn btn-ghost btn-sm ${zoom2x ? 'active-text-layer' : ''}`}
                            onClick={() => setZoom2x((z) => !z)}
                          >
                            <ZoomIn size={14} /> {zoom2x ? t.scannerZoom200 : t.scannerFit100}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              recomputeEntry(activePage, {
                                rotationDeg: ((activePage.rotationDeg + 90) % 360) as
                                  | 0
                                  | 90
                                  | 180
                                  | 270,
                              })
                            }
                          >
                            <RotateCw size={14} /> {t.scannerRotateBtn}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={handleDownloadActivePng}
                          >
                            <Download size={14} /> {t.scannerDownloadImageBtn}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="scanner-stage-scroll">
                    {mobileTab === 'crop' ? (
                      <div ref={cropStageRef} className="scanner-crop-stage">
                        <img
                          src={activePage.sourceDataUrl}
                          alt={t.scannerAltSourcePhoto}
                          className="scanner-source-img"
                          draggable={false}
                        />
                        <svg
                          className="scanner-quad-svg"
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                        >
                          <polygon
                            points={activePage.corners
                              .map((pt) => `${pt.x * 100},${pt.y * 100}`)
                              .join(' ')}
                            fill="rgba(56, 189, 248, 0.16)"
                            stroke="#38bdf8"
                            strokeWidth="0.7"
                          />
                        </svg>

                        {activePage.corners.map((pt, cIdx) => (
                          <div
                            key={cIdx}
                            className="quad-corner-handle"
                            style={{
                              left: `${pt.x * 100}%`,
                              top: `${pt.y * 100}%`,
                            }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setDraggingCornerIdx(cIdx);
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className={`scanner-result-wrap ${zoom2x ? 'zoomed' : ''}`}>
                        <img
                          src={activePage.processedDataUrl}
                          alt={t.scannerAltEnhancedScan}
                          className="scanner-result-img"
                          draggable={false}
                        />
                      </div>
                    )}
                  </div>

                  <div className="scanner-filmstrip">
                    {pages.map((p, idx) => (
                      <div
                        key={p.id}
                        className={`scan-strip-thumb ${idx === activeIdx ? 'active' : ''}`}
                        onClick={() => setActiveIdx(idx)}
                      >
                        <img
                          src={p.processedDataUrl}
                          alt={fmt(t.scannerAltThumbScan, { num: idx + 1 })}
                        />
                        <span>{fmt(t.scannerThumbPageShort, { num: idx + 1 })}</span>
                        <button
                          type="button"
                          className="scan-strip-del"
                          aria-label={t.scannerDeletePageAria}
                          title={t.scannerDeletePageAria}
                          onClick={(e) => {
                            e.stopPropagation();
                            sourceCanvasCacheRef.current.delete(p.id);
                            const next = pages.filter((x) => x.id !== p.id);
                            setPages(next);
                            setActiveIdx(Math.max(0, Math.min(next.length - 1, activeIdx)));
                          }}
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                    ))}

                    <button
                      type="button"
                      className="scan-strip-add"
                      onClick={() => nativeCamInputRef.current?.click()}
                    >
                      <PlusCircle size={18} />
                      <span>{t.scannerAddPageChip}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="compress-footer">
              <span className="vault-privacy-note">
                {pages.length === 0
                  ? t.scannerFooterEmptyHint
                  : pages.length === 1
                    ? t.scannerFooterReadySingular
                    : fmt(t.scannerFooterReadyPlural, { count: pages.length })}
              </span>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  {t.scannerCancelBtn}
                </button>
                {pages.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={isProcessing}
                      onClick={() => handleExportPdfAction('download')}
                    >
                      <Download size={15} /> {t.scannerSavePdfBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={isProcessing}
                      onClick={() => handleExportPdfAction('append')}
                    >
                      <PlusCircle size={15} /> {t.scannerAppendPdfBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isProcessing}
                      onClick={() => handleExportPdfAction('open')}
                    >
                      <Check size={15} /> {fmt(t.scannerOpenPdfBtn, { count: pages.length })}
                    </button>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {/* ============================================================
            MODE 2: ID CARD / PASSPORT (FRONT + BACK ONTO 1 A4 PAGE)
           ============================================================ */}
        {scannerMode === 'id-card' && (
          <>
            <div className="scanner-capture-bar">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isProcessing}
                onClick={() => idFrontInputRef.current?.click()}
              >
                <Camera size={15} />
                <span>{t.scannerIdSnapFrontBtn}</span>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isProcessing}
                onClick={() => idBackInputRef.current?.click()}
              >
                <Camera size={15} />
                <span>{t.scannerIdSnapBackBtn}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isProcessing}
                onClick={isLiveCamOpen ? stopLiveCamera : handleStartLiveCamera}
              >
                <Video size={15} />
                <span>
                  {isLiveCamOpen ? t.scannerCloseLiveCamBtn : t.scannerLiveViewfinderBtn}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={isProcessing}
                onClick={async () => {
                  const sample = createSampleIdCardPair();
                  await ingestIdCardSide('front', sample.frontDataUrl);
                  await ingestIdCardSide('back', sample.backDataUrl);
                }}
              >
                <Wand2 size={15} />
                <span>{t.scannerIdLoadSampleBtn}</span>
              </button>
            </div>

            <div className="security-two-col" style={{ flex: 1, overflowY: 'auto' }}>
              <div className="security-card">
                <div className="cert-form-grid">
                  <label className="ocr-field">
                    <span>{t.scannerIdFormatLabel}</span>
                    <select
                      value={idOpts.cardFormat}
                      onChange={(e) =>
                        setIdOpts((p) => ({
                          ...p,
                          cardFormat: e.target.value as IdCardFormatPreset,
                        }))
                      }
                      className="select-input"
                    >
                      <option value="id1-card">{t.scannerIdFormatId1}</option>
                      <option value="passport-id3">{t.scannerIdFormatPassport}</option>
                    </select>
                  </label>

                  <label className="ocr-field">
                    <span>{t.scannerIdScaleLabel}</span>
                    <select
                      value={idOpts.scaleMode}
                      onChange={(e) =>
                        setIdOpts((p) => ({
                          ...p,
                          scaleMode: e.target.value as IdCardA4Options['scaleMode'],
                        }))
                      }
                      className="select-input"
                    >
                      <option value="1to1-exact">{t.scannerIdScaleExact}</option>
                      <option value="enlarged-125">{t.scannerIdScaleEnlarged}</option>
                    </select>
                  </label>
                </div>

                <label className="ocr-field">
                  <span>{t.scannerIdFilterLabel}</span>
                  <select
                    value={idPreset}
                    onChange={(e) => handleChangeIdFilterPreset(e.target.value as ScanFilterPreset)}
                    className="select-input"
                  >
                    <option value="xerox-bw">{t.scannerIdFilterBw}</option>
                    <option value="xerox-gray">{t.scannerIdFilterGray}</option>
                    <option value="color-magic">{t.scannerIdFilterColor}</option>
                    <option value="original">{t.scannerIdFilterOriginal}</option>
                  </select>
                </label>

                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={idOpts.showCropGuidesAndLabels}
                    onChange={(e) =>
                      setIdOpts((p) => ({ ...p, showCropGuidesAndLabels: e.target.checked }))
                    }
                  />
                  <span>{t.scannerIdCropGuidesLabel}</span>
                </label>

                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={idOpts.autoOcr}
                    onChange={(e) => setIdOpts((p) => ({ ...p, autoOcr: e.target.checked }))}
                  />
                  <span>{t.scannerIdAutoOcrLabel}</span>
                </label>

                {/* Front & Back Slot Cards */}
                <div className="id-slots-grid">
                  <div className="id-slot-box">
                    <div className="id-slot-head">
                      <strong>{t.scannerIdFrontHeading}</strong>
                      {idFront && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setIdFront(null)}
                        >
                          {t.scannerClearBtn}
                        </button>
                      )}
                    </div>
                    {idFront ? (
                      <img
                        src={idFront.processedDataUrl}
                        alt={t.scannerIdAltFront}
                        className="id-slot-img"
                      />
                    ) : (
                      <button
                        type="button"
                        className="id-slot-placeholder"
                        onClick={() => idFrontInputRef.current?.click()}
                      >
                        <Camera size={20} />
                        <span>{t.scannerIdTapFront}</span>
                      </button>
                    )}
                  </div>

                  <div className="id-slot-box">
                    <div className="id-slot-head">
                      <strong>{t.scannerIdBackHeading}</strong>
                      {idBack && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => setIdBack(null)}
                        >
                          {t.scannerClearBtn}
                        </button>
                      )}
                    </div>
                    {idBack ? (
                      <img
                        src={idBack.processedDataUrl}
                        alt={t.scannerIdAltBack}
                        className="id-slot-img"
                      />
                    ) : (
                      <button
                        type="button"
                        className="id-slot-placeholder"
                        onClick={() => idBackInputRef.current?.click()}
                      >
                        <Camera size={20} />
                        <span>{t.scannerIdTapBack}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Live 1-Page Printable A4 Sheet Mockup */}
              <div className="security-card" style={{ alignItems: 'center' }}>
                <h4 style={{ margin: 0, fontSize: 13.5, alignSelf: 'flex-start' }}>
                  {t.scannerIdA4PreviewTitle}
                </h4>
                <div className="id-a4-sheet-mockup">
                  <div className="id-a4-card-slot">
                    {idFront ? (
                      <img src={idFront.processedDataUrl} alt={t.scannerIdAltA4Front} />
                    ) : (
                      <span>{t.scannerIdFrontSlot}</span>
                    )}
                  </div>
                  <div className="id-a4-card-slot">
                    {idBack ? (
                      <img src={idBack.processedDataUrl} alt={t.scannerIdAltA4Back} />
                    ) : (
                      <span>{t.scannerIdBackSlot}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="compress-footer">
              <span className="vault-privacy-note">{t.scannerIdFooterHint}</span>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  {t.scannerCancelBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={(!idFront && !idBack) || isProcessing}
                  onClick={() => handleExportIdCardA4('download')}
                >
                  <Download size={15} /> {t.scannerIdSaveA4Btn}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={(!idFront && !idBack) || isProcessing}
                  onClick={() => handleExportIdCardA4('append')}
                >
                  <PlusCircle size={15} /> {t.scannerAppendPdfBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={(!idFront && !idBack) || isProcessing}
                  onClick={() => handleExportIdCardA4('open')}
                >
                  <Check size={15} /> {t.scannerIdOpenA4Btn}
                </button>
              </div>
            </div>
          </>
        )}

        {/* ============================================================
            MODE 3: BOOK SPREAD AUTO-SPLIT & SPINE DEWARP
           ============================================================ */}
        {scannerMode === 'book-spread' && (
          <>
            <div className="scanner-capture-bar">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isProcessing}
                onClick={() => bookInputRef.current?.click()}
              >
                <Camera size={15} />
                <span>{t.scannerBookSnapBtn}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isProcessing}
                onClick={isLiveCamOpen ? stopLiveCamera : handleStartLiveCamera}
              >
                <Video size={15} />
                <span>
                  {isLiveCamOpen ? t.scannerCloseLiveCamBtn : t.scannerLiveViewfinderBtn}
                </span>
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={isProcessing}
                onClick={async () => {
                  const sampleBook = createSampleBookSpreadPhoto();
                  await ingestBookSpreadPhoto(sampleBook);
                }}
              >
                <Wand2 size={15} />
                <span>{t.scannerBookLoadSampleBtn}</span>
              </button>
            </div>

            {!bookRectifiedCanvas ? (
              <div className="scanner-empty-hero">
                <BookOpen size={40} className="accent-icon" />
                <h4>{t.scannerBookHeroTitle}</h4>
                <p>
                  {fmt(t.scannerBookHeroDesc, {
                    left: t.scannerBookSideLeft,
                    right: t.scannerBookSideRight,
                  })}
                </p>
                <div className="scanner-hero-btns">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => bookInputRef.current?.click()}
                  >
                    <Camera size={16} /> {t.scannerBookHeroSnapBtn}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={async () => {
                      const sampleBook = createSampleBookSpreadPhoto();
                      await ingestBookSpreadPhoto(sampleBook);
                    }}
                  >
                    <Sparkles size={16} /> {t.scannerBookHeroDemoBtn}
                  </button>
                </div>
              </div>
            ) : (
              <div className="security-two-col" style={{ flex: 1, overflowY: 'auto' }}>
                <div className="security-card">
                  <label className="ocr-field">
                    <span>
                      {fmt(t.scannerBookSplitLineLabel, {
                        percent: bookSplitOpts.splitXPercent,
                      })}
                    </span>
                    <input
                      type="range"
                      min={30}
                      max={70}
                      step={0.5}
                      value={bookSplitOpts.splitXPercent}
                      onChange={(e) => {
                        const next = { ...bookSplitOpts, splitXPercent: Number(e.target.value) };
                        setBookSplitOpts(next);
                        recomputeBookSplit(bookRectifiedCanvas, next, bookFilterPreset);
                      }}
                    />
                  </label>

                  <label className="ocr-field">
                    <span>
                      {fmt(t.scannerBookCreaseTrimLabel, {
                        percent: bookSplitOpts.spineGutterTrimPercent,
                      })}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={6}
                      step={0.2}
                      value={bookSplitOpts.spineGutterTrimPercent}
                      onChange={(e) => {
                        const next = {
                          ...bookSplitOpts,
                          spineGutterTrimPercent: Number(e.target.value),
                        };
                        setBookSplitOpts(next);
                        recomputeBookSplit(bookRectifiedCanvas, next, bookFilterPreset);
                      }}
                    />
                  </label>

                  <div className="cert-form-grid">
                    <label className="ocr-field">
                      <span>{t.scannerBookOrderLabel}</span>
                      <select
                        value={bookSplitOpts.readingOrder}
                        onChange={(e) => {
                          const next = {
                            ...bookSplitOpts,
                            readingOrder: e.target.value as 'ltr' | 'rtl',
                          };
                          setBookSplitOpts(next);
                          recomputeBookSplit(bookRectifiedCanvas, next, bookFilterPreset);
                        }}
                        className="select-input"
                      >
                        <option value="ltr">{t.scannerBookOrderLtr}</option>
                        <option value="rtl">{t.scannerBookOrderRtl}</option>
                      </select>
                    </label>

                    <label className="ocr-field">
                      <span>{t.scannerBookFilterLabel}</span>
                      <select
                        value={bookFilterPreset}
                        onChange={(e) => {
                          const p = e.target.value as ScanFilterPreset;
                          setBookFilterPreset(p);
                          recomputeBookSplit(bookRectifiedCanvas, bookSplitOpts, p);
                        }}
                        className="select-input"
                      >
                        <option value="xerox-bw">{t.scannerBookFilterBw}</option>
                        <option value="xerox-gray">{t.scannerBookFilterGray}</option>
                        <option value="color-magic">{t.scannerBookFilterColor}</option>
                        <option value="original">{t.scannerBookFilterOriginal}</option>
                      </select>
                    </label>
                  </div>

                  {/* Interactive Spread Gutter Indicator */}
                  <div className="book-source-guide">
                    <img src={bookSourceUrl} alt={t.scannerBookAltSource} />
                    <div
                      className="book-spine-line"
                      style={{ left: `${bookSplitOpts.splitXPercent}%` }}
                    />
                  </div>
                </div>

                {/* Right: Resulting 2 Portrait Pages Side by Side */}
                <div className="security-card">
                  <h4 style={{ margin: 0, fontSize: 13.5 }}>{t.scannerBookOutputTitle}</h4>
                  <div className="book-split-preview-grid">
                    {bookSplitPages.map((sp, i) => {
                      const localizedSide = localizeBookSide(sp.sideLabel);
                      return (
                        <div key={i} className="book-split-page-card">
                          <span className="book-split-badge">
                            {fmt(t.scannerBookOutputPageBadge, {
                              num: i + 1,
                              side: localizedSide,
                            })}
                          </span>
                          <img src={sp.processedDataUrl} alt={localizedSide} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="compress-footer">
              <span className="vault-privacy-note">{t.scannerBookFooterHint}</span>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  {t.scannerCancelBtn}
                </button>
                {bookSplitPages.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleExportBookSplit('queue')}
                    >
                      <PlusCircle size={15} /> {t.scannerBookAddQueueBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={isProcessing}
                      onClick={() => handleExportBookSplit('append')}
                    >
                      <PlusCircle size={15} /> {t.scannerAppendPdfBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={isProcessing}
                      onClick={() => handleExportBookSplit('open')}
                    >
                      <Check size={15} /> {t.scannerBookOpenPdfBtn}
                    </button>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
