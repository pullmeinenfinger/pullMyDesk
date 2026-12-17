import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileDown,
  FolderUp,
  Globe,
  HardDrive,
  Play,
  RotateCcw,
  ScanText,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  OcrEmbedMode,
  OcrLanguagePackInfo,
  OcrPageResult,
  PageScanStatus,
  VaultFontEntry,
} from '../types/pdf';
import {
  embedOcrResultsIntoPdf,
  recognizePdfPageLocally,
  resetCachedOcrWorker,
} from '../services/ocrEngine';
import {
  deleteCachedLanguagePack,
  downloadAndCacheLanguagePack,
  getDefaultOcrPackSourceConfig,
  getInstalledLanguagePackBytes,
  getOcrPackSourceConfig,
  importTrainedDataFileToVault,
  listOcrLanguagePacks,
  saveOcrPackSourceConfig,
  summarizeOcrPackStorage,
  type OcrPackSourceConfig,
} from '../services/ocrLanguagePackVault';
import { renderPdfPageToCanvas } from '../services/pdfEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import type { formatI18n, UiDictionary } from '../i18n/translations';

type OcrScope = 'scanned-auto' | 'current' | 'selected' | 'all';
type OcrModalTab = 'recognize' | 'packs';

interface OcrStudioModalProps {
  isOpen: boolean;
  fileName: string;
  sourceBytes: Uint8Array | null;
  pdfProxy: PDFDocumentProxy | null;
  activePageIndex: number;
  selectedPages: number[];
  scanStatuses: PageScanStatus[];
  vaultFonts?: VaultFontEntry[];
  defaultUnicodeFontId?: string | null;
  onClose: () => void;
  onApplyOcrPdf: (newBytes: Uint8Array, mode: OcrEmbedMode, pageCount: number, summary?: string) => void;
  onToast?: (msg: string) => void;
}

function formatMb(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getOcrPackLocalizedMeta(
  pack: OcrLanguagePackInfo,
  t: UiDictionary,
  fmt: typeof formatI18n
): { name: string; script: string; sourceLabel: string } {
  let name = pack.name;
  switch (pack.code) {
    case 'eng':
      name = t.ocrStudioLangEng;
      break;
    case 'tur':
      name = t.ocrStudioLangTur;
      break;
    case 'deu':
      name = t.ocrStudioLangDeu;
      break;
    case 'fra':
      name = t.ocrStudioLangFra;
      break;
    case 'spa':
      name = t.ocrStudioLangSpa;
      break;
    case 'ita':
      name = t.ocrStudioLangIta;
      break;
    case 'por':
      name = t.ocrStudioLangPor;
      break;
    case 'nld':
      name = t.ocrStudioLangNld;
      break;
    case 'pol':
      name = t.ocrStudioLangPol;
      break;
    case 'ces':
      name = t.ocrStudioLangCes;
      break;
    case 'rus':
      name = t.ocrStudioLangRus;
      break;
    case 'ukr':
      name = t.ocrStudioLangUkr;
      break;
    case 'ell':
      name = t.ocrStudioLangEll;
      break;
    case 'ara':
      name = t.ocrStudioLangAra;
      break;
    case 'jpn':
      name = t.ocrStudioLangJpn;
      break;
    case 'chi_sim':
      name = t.ocrStudioLangChiSim;
      break;
    default:
      if (pack.name.startsWith('Custom (')) {
        name = fmt(t.ocrStudioLangCustom, { code: pack.code.toUpperCase() });
      }
      break;
  }

  let script = pack.script;
  switch (pack.script) {
    case 'Latin':
      script = t.ocrStudioScriptLatin;
      break;
    case 'Latin (ğşİı)':
      script = t.ocrStudioScriptLatinTr;
      break;
    case 'Latin (äöüß)':
      script = t.ocrStudioScriptLatinDe;
      break;
    case 'Latin (CE)':
      script = t.ocrStudioScriptLatinCe;
      break;
    case 'Cyrillic':
      script = t.ocrStudioScriptCyrillic;
      break;
    case 'Greek':
      script = t.ocrStudioScriptGreek;
      break;
    case 'Arabic':
      script = t.ocrStudioScriptArabic;
      break;
    case 'CJK':
      script = 'CJK';
      break;
    case 'Custom LSTM':
    case 'LSTM':
      script = t.ocrStudioScriptCustomLstm;
      break;
    default:
      break;
  }

  const sourceLabel =
    pack.source === 'bundled'
      ? t.ocrPackBundled
      : pack.source === 'cached'
        ? t.ocrPackCached
        : pack.source === 'imported'
          ? t.ocrPackImported
          : t.ocrPackRemote;

  return { name, script, sourceLabel };
}

function formatOcrWorkerStatus(
  rawStatus: string,
  t: UiDictionary,
  fmt: typeof formatI18n
): string {
  if (rawStatus === 'Detecting scan tilt (Auto-Deskew)…') {
    return t.ocrStudioStatusDetectingSkew;
  }
  const straightenMatch = rawStatus.match(/^Auto-Deskew straightening ([^…]+)…$/);
  if (straightenMatch) {
    return fmt(t.ocrStudioStatusStraightening, { angle: straightenMatch[1] });
  }
  const cacheMatch = rawStatus.match(/^Caching offline pack "([^"]+)"$/);
  if (cacheMatch) {
    return fmt(t.ocrStudioStatusCachingPack, { code: cacheMatch[1] });
  }
  switch (rawStatus) {
    case 'loading tesseract core':
      return t.ocrStudioStatusLoadingCore;
    case 'initializing tesseract':
      return t.ocrStudioStatusInitEngine;
    case 'loading language traineddata':
      return t.ocrStudioStatusLoadingLang;
    case 'initializing api':
      return t.ocrStudioStatusInitApi;
    case 'recognizing text':
      return t.ocrStudioStatusRecognizingText;
    default:
      return rawStatus;
  }
}

export const OcrStudioModal: React.FC<OcrStudioModalProps> = ({
  isOpen,
  fileName,
  sourceBytes,
  pdfProxy,
  activePageIndex,
  selectedPages,
  scanStatuses,
  vaultFonts = [],
  defaultUnicodeFontId = null,
  onClose,
  onApplyOcrPdf,
  onToast,
}) => {
  const { t, fmt, locale } = useUiPreferences();
  const scannedIndices = scanStatuses
    .filter((s) => s.classification === 'scanned')
    .map((s) => s.pageIndex);

  const [activeTab, setActiveTab] = useState<OcrModalTab>('recognize');
  const [scope, setScope] = useState<OcrScope>('current');
  const [selectedLangCodes, setSelectedLangCodes] = useState<string[]>(() =>
    locale === 'tr' ? ['tur', 'eng'] : locale === 'de' ? ['deu', 'eng'] : ['eng']
  );

  // Auto-Deskew + Scan Enhancement Pipeline Options
  const [autoDeskew, setAutoDeskew] = useState<boolean>(true);
  const [bakeDeskewToPdf, setBakeDeskewToPdf] = useState<boolean>(true);
  const [trimDeskewEdges, setTrimDeskewEdges] = useState<boolean>(false);
  const [enhanceContrast, setEnhanceContrast] = useState<boolean>(true);
  const [embedMode, setEmbedMode] = useState<OcrEmbedMode>('searchable-invisible');

  // Offline Language Pack Manager state
  const [packs, setPacks] = useState<OcrLanguagePackInfo[]>([]);
  const [packQuery, setPackQuery] = useState<string>('');
  const [downloadingCode, setDownloadingCode] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [isDraggingPack, setIsDraggingPack] = useState<boolean>(false);
  const [packNotice, setPackNotice] = useState<string>('');
  const [packSourceCfg, setPackSourceCfg] = useState<OcrPackSourceConfig>(() =>
    getOcrPackSourceConfig()
  );
  const packFileInputRef = useRef<HTMLInputElement | null>(null);

  // Recognition state
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [progressLabel, setProgressLabel] = useState<string>('');
  const [progressValue, setProgressValue] = useState<number>(0);
  const [resultsByPage, setResultsByPage] = useState<Map<number, OcrPageResult>>(new Map());
  const [inspectPageIdx, setInspectPageIdx] = useState<number>(activePageIndex);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const refreshPacks = async () => {
    const list = await listOcrLanguagePacks();
    setPacks(list);
  };

  // Reset defaults & hydrate language packs cleanly when opened
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setPackNotice('');
    void refreshPacks();
    if (scannedIndices.length > 0) {
      setScope('scanned-auto');
      setInspectPageIdx(scannedIndices[0]);
    } else if (selectedPages.length > 0) {
      setScope('selected');
      setInspectPageIdx(selectedPages[0]);
    } else {
      setScope('current');
      setInspectPageIdx(activePageIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Render the inspected page onto the left preview canvas (unless showing a straightened preview image)
  const currentInspectResult = resultsByPage.get(inspectPageIdx) || null;
  const showStraightenedPreview = Boolean(
    currentInspectResult?.deskewApplied && currentInspectResult?.straightenedPreviewDataUrl
  );

  useEffect(() => {
    if (!isOpen || activeTab !== 'recognize' || !pdfProxy || !previewCanvasRef.current || showStraightenedPreview) {
      return;
    }
    const safeIdx = Math.max(0, Math.min(pdfProxy.numPages - 1, inspectPageIdx));
    const scale = 0.88;
    const task = renderPdfPageToCanvas(pdfProxy, safeIdx, previewCanvasRef.current, scale);
    task.promise
      .then(() => {
        if (previewCanvasRef.current) {
          setCanvasDims({
            w: previewCanvasRef.current.clientWidth,
            h: previewCanvasRef.current.clientHeight,
          });
        }
      })
      .catch(() => {});
    return () => task.cancel();
  }, [isOpen, activeTab, pdfProxy, inspectPageIdx, showStraightenedPreview]);

  const storageSummary = useMemo(() => summarizeOcrPackStorage(packs), [packs]);

  const offlineReadyPacks = useMemo(
    () => packs.filter((p) => p.source !== 'remote'),
    [packs]
  );

  const filteredPacks = useMemo(() => {
    const q = packQuery.trim().toLowerCase();
    if (!q) return packs;
    return packs.filter((p) => {
      const meta = getOcrPackLocalizedMeta(p, t, fmt);
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        meta.name.toLowerCase().includes(q) ||
        p.nativeName.toLowerCase().includes(q) ||
        p.script.toLowerCase().includes(q) ||
        meta.script.toLowerCase().includes(q)
      );
    });
  }, [packs, packQuery, t, fmt]);

  if (!isOpen || !sourceBytes || !pdfProxy) return null;

  const getTargetPageIndices = (): number[] => {
    if (scope === 'scanned-auto' && scannedIndices.length > 0) return scannedIndices;
    if (scope === 'selected' && selectedPages.length > 0) return [...selectedPages].sort((a, b) => a - b);
    if (scope === 'all') return Array.from({ length: pdfProxy.numPages }, (_, i) => i);
    return [activePageIndex];
  };

  const targetIndices = getTargetPageIndices();
  const totalRecognizedPages = resultsByPage.size;
  const activeLangSpec = selectedLangCodes.length > 0 ? selectedLangCodes.join('+') : 'eng';
  const deskewedResultCount = [...resultsByPage.values()].filter((r) => r.deskewApplied).length;

  const toggleLanguageSelection = (code: string) => {
    setSelectedLangCodes((prev) => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev; // Keep at least 1 language selected
        return prev.filter((c) => c !== code);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), code]; // Cap multi-language combo to 3 for crisp LSTM accuracy & speed
      }
      return [...prev, code];
    });
  };

  const handleDownloadPack = async (code: string) => {
    setDownloadingCode(code);
    setDownloadProgress(0.05);
    setErrorMsg('');
    setPackNotice('');
    try {
      const saved = await downloadAndCacheLanguagePack(
        code,
        (f) => setDownloadProgress(f),
        packSourceCfg
      );
      await resetCachedOcrWorker();
      await refreshPacks();
      const savedMeta = getOcrPackLocalizedMeta(saved, t, fmt);
      const msg = fmt(t.ocrStudioToastCached, {
        name: savedMeta.name,
        code: saved.code,
        size: formatMb(saved.installedBytes),
      });
      setPackNotice(msg);
      onToast?.(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : fmt(t.ocrStudioErrDownload, { code }));
    } finally {
      setDownloadingCode(null);
      setDownloadProgress(0);
    }
  };

  const handleImportPackFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setErrorMsg('');
    setPackNotice('');

    const importedCodes: string[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const buf = await file.arrayBuffer();
        const info = await importTrainedDataFileToVault(file.name, new Uint8Array(buf));
        importedCodes.push(info.code);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : fmt(t.ocrStudioErrImportFile, { fileName: file.name })
        );
      }
    }

    if (importedCodes.length > 0) {
      await resetCachedOcrWorker();
      await refreshPacks();
      // Auto-select the first newly imported pack so the user can recognize immediately
      setSelectedLangCodes((prev) =>
        prev.includes(importedCodes[0]) ? prev : [importedCodes[0], ...prev.slice(0, 1)]
      );
      const msg =
        importedCodes.length === 1
          ? fmt(t.ocrStudioToastImportedOne, { code: importedCodes[0] })
          : fmt(t.ocrStudioToastImportedMany, {
              count: importedCodes.length,
              codes: importedCodes.join(', '),
            });
      setPackNotice(msg);
      onToast?.(msg);
    }
    if (errors.length > 0) {
      setErrorMsg(errors.join(' '));
    }
  };

  const handleDeletePack = async (pack: OcrLanguagePackInfo) => {
    if (pack.source === 'bundled') return;
    await deleteCachedLanguagePack(pack.code);
    await resetCachedOcrWorker();
    await refreshPacks();
    setSelectedLangCodes((prev) => {
      const next = prev.filter((c) => c !== pack.code);
      return next.length > 0 ? next : ['eng'];
    });
    const packMeta = getOcrPackLocalizedMeta(pack, t, fmt);
    const msg = fmt(t.ocrStudioToastRemoved, { name: packMeta.name, code: pack.code });
    setPackNotice(msg);
    onToast?.(msg);
  };

  const handleExportPack = async (pack: OcrLanguagePackInfo) => {
    const bytes = await getInstalledLanguagePackBytes(pack.code);
    if (!bytes) return;
    const blob = new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = pack.fileName || `${pack.code}.traineddata.gz`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleRunOcr = async () => {
    if (targetIndices.length === 0) return;
    setIsRunning(true);
    setErrorMsg('');
    setProgressValue(0.03);
    setProgressLabel(fmt(t.ocrStudioProgressLoading, { langs: activeLangSpec }));

    try {
      const nextMap = new Map(resultsByPage);
      for (let i = 0; i < targetIndices.length; i++) {
        const pageIdx = targetIndices[i];
        setInspectPageIdx(pageIdx);

        const pageRes = await recognizePdfPageLocally(pdfProxy, pageIdx, {
          language: activeLangSpec,
          enhanceScanContrast: enhanceContrast,
          autoDeskew,
          autoDeskewTrimZoom: trimDeskewEdges,
          onProgress: (u) => {
            const overall = (i + u.progress) / targetIndices.length;
            setProgressValue(Math.max(0.05, Math.min(0.99, overall)));
            setProgressLabel(
              fmt(t.ocrStudioProgressPage, {
                page: pageIdx + 1,
                current: i + 1,
                total: targetIndices.length,
                status: formatOcrWorkerStatus(u.status, t, fmt),
                pct: Math.round(u.progress * 100),
              })
            );
          },
        });
        nextMap.set(pageIdx, pageRes);
        setResultsByPage(new Map(nextMap));
      }
      await refreshPacks();
      setProgressValue(1);
      setProgressLabel(t.ocrStudioProgressComplete);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? fmt(t.ocrStudioErrOcrPrefix, { message: err.message })
          : t.ocrStudioErrRunFallback
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleLineEdit = (lineId: string, nextText: string) => {
    if (!currentInspectResult) return;
    const updatedLines = currentInspectResult.lines.map((l) =>
      l.id === lineId ? { ...l, text: nextText } : l
    );
    const updatedPage: OcrPageResult = {
      ...currentInspectResult,
      lines: updatedLines,
      fullText: updatedLines.map((l) => l.text).join('\n'),
    };
    const nextMap = new Map(resultsByPage);
    nextMap.set(inspectPageIdx, updatedPage);
    setResultsByPage(nextMap);
  };

  const handleDeleteLine = (lineId: string) => {
    if (!currentInspectResult) return;
    const updatedLines = currentInspectResult.lines.filter((l) => l.id !== lineId);
    const updatedPage: OcrPageResult = {
      ...currentInspectResult,
      lines: updatedLines,
      fullText: updatedLines.map((l) => l.text).join('\n'),
    };
    const nextMap = new Map(resultsByPage);
    nextMap.set(inspectPageIdx, updatedPage);
    setResultsByPage(nextMap);
  };

  const handleCopyAllText = async () => {
    const ordered = [...resultsByPage.entries()].sort((a, b) => a[0] - b[0]);
    const combined = ordered
      .map(([, res]) => `${fmt(t.ocrStudioPageSeparator, { page: res.pageNumber })}\n${res.fullText}`)
      .join('\n\n');
    if (!combined) return;
    await navigator.clipboard.writeText(combined);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2200);
  };

  const handleDownloadTxt = () => {
    const ordered = [...resultsByPage.entries()].sort((a, b) => a[0] - b[0]);
    const combined = ordered
      .map(([, res]) => `${fmt(t.ocrStudioPageSeparator, { page: res.pageNumber })}\n${res.fullText}`)
      .join('\n\n');
    if (!combined) return;
    const blob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.replace(/\.pdf$/i, '') + '-ocr.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleApplyToPdf = async () => {
    if (resultsByPage.size === 0) return;
    setIsRunning(true);
    setErrorMsg('');
    try {
      const orderedResults = [...resultsByPage.values()].sort((a, b) => a.pageIndex - b.pageIndex);
      const updatedPdfBytes = await embedOcrResultsIntoPdf(sourceBytes, orderedResults, embedMode, {
        applyDeskewToPdf: autoDeskew && bakeDeskewToPdf,
        vaultFonts,
        customFontId: defaultUnicodeFontId,
      });
      const deskewNote =
        autoDeskew && bakeDeskewToPdf && deskewedResultCount > 0
          ? fmt(t.ocrStudioSummaryDeskewNote, { count: deskewedResultCount })
          : '';
      onApplyOcrPdf(
        updatedPdfBytes,
        embedMode,
        orderedResults.length,
        fmt(t.ocrStudioApplySummary, {
          langs: activeLangSpec,
          deskewNote,
          count: orderedResults.length,
        })
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.ocrStudioErrEmbed);
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="ocr-studio-modal" onClick={(e) => e.stopPropagation()}>
        <input
          ref={packFileInputRef}
          type="file"
          accept=".traineddata,.gz"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleImportPackFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />

        {/* Header */}
        <div className="compress-header">
          <div className="compress-title-cluster">
            <div className="compress-icon-badge ocr-accent">
              <ScanText size={18} />
            </div>
            <div>
              <h3>{t.ocrStudioTitle}</h3>
              <span className="compress-sub">{t.ocrStudioSubtitle}</span>
            </div>
          </div>

          <div className="ocr-header-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'recognize'}
              className={`ocr-tab-btn ${activeTab === 'recognize' ? 'active' : ''}`}
              onClick={() => setActiveTab('recognize')}
            >
              <ScanText size={14} />
              <span>{t.ocrTabRecognize}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'packs'}
              className={`ocr-tab-btn ${activeTab === 'packs' ? 'active' : ''}`}
              onClick={() => setActiveTab('packs')}
            >
              <Globe size={14} />
              <span>{t.ocrTabLangPacks}</span>
              <span className="mini-badge">{storageSummary.offlineReadyCount}</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            title={t.ocrStudioCloseBtn}
            aria-label={t.ocrStudioCloseBtn}
          >
            <X size={18} />
          </button>
        </div>

        {activeTab === 'packs' ? (
          /* ==================================================================
           * TAB 2: OFFLINE OCR LANGUAGE PACK MANAGER
           * ================================================================ */
          <div className="ocr-packs-body">
            <div className="ocr-packs-summary-row">
              <div className="ocr-storage-pill">
                <HardDrive size={14} />
                <span>
                  <strong>{storageSummary.offlineReadyCount}</strong> {t.ocrStudioOfflineReady} (
                  {storageSummary.bundledCount} {t.ocrPackBundled} ·{' '}
                  {storageSummary.cachedOrImportedCount} {t.ocrPackCached}) ·{' '}
                  <strong>{formatMb(storageSummary.totalOfflineBytes)}</strong>
                </span>
              </div>

              <div className="ocr-packs-active-pills">
                <span className="ocr-active-lang-label">{t.ocrStudioActiveOcrLabel}</span>
                <span className="ocr-active-lang-code">{activeLangSpec}</span>
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  onClick={() => setActiveTab('recognize')}
                >
                  <Play size={12} />
                  <span>{t.ocrTabRecognize}</span>
                </button>
              </div>
            </div>

            {/* Drag-and-Drop Air-Gapped Local Importer */}
            <div
              className={`font-vault-dropzone ${isDraggingPack ? 'dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPack(true);
              }}
              onDragLeave={() => setIsDraggingPack(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPack(false);
                if (e.dataTransfer.files?.length) {
                  void handleImportPackFiles(e.dataTransfer.files);
                }
              }}
            >
              <div className="font-vault-drop-info">
                <FolderUp size={17} />
                <span>{t.ocrPackDropHint}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => packFileInputRef.current?.click()}
              >
                <FolderUp size={14} />
                <span>{t.ocrPackImportBtn}</span>
              </button>
            </div>

            {/* Self-Hosted Pack Server / Optional CDN Fallback */}
            <details className="ocr-source-box">
              <summary className="ocr-source-summary">
                <span>
                  {t.ocrSelfHostSummary}: <code>{packSourceCfg.baseUrl}</code>
                </span>
                <span className="ocr-source-mode-pill">
                  {packSourceCfg.allowPublicCdnFallback
                    ? t.ocrStudioSourceSelfHostCdn
                    : t.ocrStudioSourceSelfHostOnly}
                </span>
              </summary>
              <div className="ocr-source-body">
                <div className="ocr-source-url-row">
                  <input
                    type="text"
                    className="text-input"
                    value={packSourceCfg.baseUrl}
                    onChange={(e) => {
                      const next = saveOcrPackSourceConfig({ baseUrl: e.target.value });
                      setPackSourceCfg(next);
                    }}
                    placeholder={t.ocrStudioSelfHostPlaceholder}
                    aria-label={t.ocrSelfHostSummary}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => {
                      const def = getDefaultOcrPackSourceConfig();
                      setPackSourceCfg(saveOcrPackSourceConfig(def));
                    }}
                  >
                    {t.ocrStudioResetBtn}
                  </button>
                </div>
                <label className="perm-check-item">
                  <input
                    type="checkbox"
                    checked={packSourceCfg.allowPublicCdnFallback}
                    onChange={(e) => {
                      const next = saveOcrPackSourceConfig({
                        allowPublicCdnFallback: e.target.checked,
                      });
                      setPackSourceCfg(next);
                    }}
                  />
                  <span style={{ fontSize: 11.5 }}>{t.ocrAllowCdnFallback}</span>
                </label>
              </div>
            </details>

            {packNotice && <div className="ocr-pack-notice">{packNotice}</div>}
            {errorMsg && <div className="form-error">{errorMsg}</div>}

            <div className="ocr-pack-search-row">
              <Search size={14} />
              <input
                type="text"
                className="text-input ocr-pack-search-input"
                value={packQuery}
                onChange={(e) => setPackQuery(e.target.value)}
                placeholder={t.ocrPackSearchPlaceholder}
              />
            </div>

            <div className="ocr-packs-grid">
              {filteredPacks.map((pack) => {
                const isOffline = pack.source !== 'remote';
                const isSelected = selectedLangCodes.includes(pack.code);
                const isDownloading = downloadingCode === pack.code;
                const packMeta = getOcrPackLocalizedMeta(pack, t, fmt);

                return (
                  <div
                    key={pack.code}
                    className={`ocr-pack-card ${isSelected ? 'selected' : ''} ${
                      isOffline ? 'offline-ready' : ''
                    }`}
                  >
                    <div className="ocr-pack-card-top">
                      <div className="ocr-pack-info">
                        <div className="ocr-pack-name-row">
                          <strong>{packMeta.name}</strong>
                          <span className="ocr-pack-native">{pack.nativeName}</span>
                          <span className="ocr-code-chip">{pack.code.toUpperCase()}</span>
                        </div>
                        <div className="ocr-pack-meta-row">
                          <span>{packMeta.script}</span>
                          <span>·</span>
                          <span>
                            {pack.installedBytes > 0
                              ? formatMb(pack.installedBytes)
                              : `~${pack.approxSizeMb} MB`}
                          </span>
                          <span className={`ocr-source-badge src-${pack.source}`}>
                            {packMeta.sourceLabel}
                          </span>
                        </div>
                      </div>

                      <div className="ocr-pack-actions">
                        {isOffline ? (
                          <>
                            <button
                              type="button"
                              className={`btn btn-xs ${
                                isSelected ? 'btn-primary' : 'btn-secondary'
                              }`}
                              onClick={() => toggleLanguageSelection(pack.code)}
                            >
                              {isSelected && <Check size={12} />}
                              <span>{isSelected ? t.ocrPackActiveBtn : t.ocrPackUseBtn}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              onClick={() => void handleExportPack(pack)}
                              title={fmt(t.ocrStudioExportPackTitle, { fileName: pack.fileName })}
                              aria-label={fmt(t.ocrStudioExportPackTitle, { fileName: pack.fileName })}
                            >
                              <Download size={13} />
                            </button>
                            {pack.source !== 'bundled' && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-icon danger-text"
                                onClick={() => void handleDeletePack(pack)}
                                title={t.ocrStudioDeletePackTitle}
                                aria-label={t.ocrStudioDeletePackTitle}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            disabled={downloadingCode !== null}
                            onClick={() => void handleDownloadPack(pack.code)}
                          >
                            <Download size={12} />
                            <span>
                              {isDownloading
                                ? `${Math.round(downloadProgress * 100)}%`
                                : t.ocrPackDownloadBtn}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isDownloading && (
                      <div className="ocr-pack-dl-bar">
                        <div
                          className="ocr-pack-dl-fill"
                          style={{ width: `${Math.round(downloadProgress * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* ==================================================================
           * TAB 1: RECOGNIZE & AUTO-DESKEW PIPELINE
           * ================================================================ */
          <>
            {/* Top Configuration Bar */}
            <div className="ocr-config-bar">
              <label className="ocr-field">
                <span>{t.ocrStudioScopeLabel}</span>
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as OcrScope)}
                  className="select-input"
                  disabled={isRunning}
                >
                  {scannedIndices.length > 0 && (
                    <option value="scanned-auto">
                      {fmt(t.ocrStudioScopeScanned, { count: scannedIndices.length })}
                    </option>
                  )}
                  <option value="current">
                    {fmt(t.ocrStudioScopeCurrent, { page: activePageIndex + 1 })}
                  </option>
                  {selectedPages.length > 0 && (
                    <option value="selected">
                      {fmt(t.ocrStudioScopeSelected, { count: selectedPages.length })}
                    </option>
                  )}
                  <option value="all">{fmt(t.ocrStudioScopeAll, { count: pdfProxy.numPages })}</option>
                </select>
              </label>

              {/* Quick Offline Multi-Language Chips */}
              <div className="ocr-lang-chips-group">
                <span className="ocr-lang-chips-label">
                  {fmt(t.ocrStudioOfflineLangsLabel, { langs: activeLangSpec })}
                </span>
                <div className="ocr-lang-chips-row">
                  {offlineReadyPacks.slice(0, 6).map((p) => {
                    const active = selectedLangCodes.includes(p.code);
                    const chipMeta = getOcrPackLocalizedMeta(p, t, fmt);
                    return (
                      <button
                        key={p.code}
                        type="button"
                        disabled={isRunning}
                        className={`ocr-lang-pill ${active ? 'active' : ''}`}
                        onClick={() => toggleLanguageSelection(p.code)}
                        title={fmt(t.ocrStudioChipTitle, {
                          name: chipMeta.name,
                          nativeName: p.nativeName,
                          source: chipMeta.sourceLabel,
                        })}
                      >
                        {active && <Check size={11} />}
                        <span>{p.code.toUpperCase()}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    disabled={isRunning}
                    onClick={() => setActiveTab('packs')}
                    title={t.ocrTabLangPacks}
                  >
                    <Globe size={12} />
                    <span>{t.ocrManagePacksBtn}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={isRunning}
                onClick={handleRunOcr}
              >
                <Play size={15} />
                <span>
                  {isRunning
                    ? t.ocrStudioRecognizingBtn
                    : targetIndices.length === 1
                      ? t.ocrStudioRecognizeOnePage
                      : fmt(t.ocrStudioRecognizeManyPages, { count: targetIndices.length })}
                </span>
              </button>
            </div>

            {/* Integrated Auto-Deskew & Preprocessing Pipeline Bar */}
            <div className="ocr-deskew-pipeline-bar">
              <label className="ocr-pipeline-check">
                <input
                  type="checkbox"
                  checked={autoDeskew}
                  onChange={(e) => setAutoDeskew(e.target.checked)}
                  disabled={isRunning}
                />
                <RotateCcw size={13} />
                <span>{t.ocrAutoDeskewLabel}</span>
              </label>

              {autoDeskew && (
                <>
                  <label className="ocr-pipeline-check">
                    <input
                      type="checkbox"
                      checked={bakeDeskewToPdf}
                      onChange={(e) => setBakeDeskewToPdf(e.target.checked)}
                      disabled={isRunning}
                    />
                    <span>{t.ocrBakeDeskewLabel}</span>
                  </label>

                  <label className="ocr-pipeline-check">
                    <input
                      type="checkbox"
                      checked={trimDeskewEdges}
                      onChange={(e) => setTrimDeskewEdges(e.target.checked)}
                      disabled={isRunning}
                    />
                    <span>{t.ocrTrimEdgesLabel}</span>
                  </label>
                </>
              )}

              <label className="ocr-pipeline-check">
                <input
                  type="checkbox"
                  checked={enhanceContrast}
                  onChange={(e) => setEnhanceContrast(e.target.checked)}
                  disabled={isRunning}
                />
                <span>{t.ocrEnhanceContrastLabel}</span>
              </label>
            </div>

            {/* Live Progress Bar */}
            {isRunning && (
              <div className="ocr-progress-wrap">
                <div className="ocr-progress-track">
                  <div
                    className="ocr-progress-fill"
                    style={{ width: `${Math.round(progressValue * 100)}%` }}
                  />
                </div>
                <span className="ocr-progress-text">{progressLabel}</span>
              </div>
            )}

            {errorMsg && <div className="form-error">{errorMsg}</div>}

            {/* Main Split Inspector: Left Visual Bounding Boxes + Right Proofreader & Mode Selector */}
            <div className="ocr-body-grid">
              <div className="ocr-visual-pane">
                <div className="preview-Compare-bar">
                  <div className="viewer-nav-group">
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      disabled={inspectPageIdx <= 0}
                      onClick={() => setInspectPageIdx((p) => Math.max(0, p - 1))}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="page-indicator">
                      {fmt(t.ocrStudioPageIndicator, {
                        current: inspectPageIdx + 1,
                        total: pdfProxy.numPages,
                      })}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      disabled={inspectPageIdx >= pdfProxy.numPages - 1}
                      onClick={() =>
                        setInspectPageIdx((p) => Math.min(pdfProxy.numPages - 1, p + 1))
                      }
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <div className="ocr-telemetry-badges">
                    {currentInspectResult && (
                      <>
                        {currentInspectResult.deskewApplied ? (
                          <span className="ocr-deskew-pill straightened">
                            <RotateCcw size={11} />
                            <span>
                              {t.ocrSkewStraightened}{' '}
                              {(-(currentInspectResult.deskewAngleDeg || 0)).toFixed(1)}°
                            </span>
                          </span>
                        ) : autoDeskew ? (
                          <span className="ocr-deskew-pill level">{t.ocrSkewLevel}</span>
                        ) : null}

                        <span className="ocr-conf-badge">
                          {fmt(t.ocrStudioConfidenceBadge, {
                            conf: currentInspectResult.averageConfidence,
                            lines: currentInspectResult.lines.length,
                          })}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="ocr-canvas-scroll">
                  <div
                    className="ocr-canvas-stage"
                    style={
                      !showStraightenedPreview && canvasDims.w
                        ? { width: `${canvasDims.w}px`, height: `${canvasDims.h}px` }
                        : undefined
                    }
                  >
                    {showStraightenedPreview ? (
                      <img
                        src={currentInspectResult!.straightenedPreviewDataUrl}
                        alt={fmt(t.ocrStudioDeskewedAlt, { page: inspectPageIdx + 1 })}
                        className="compare-canvas"
                        style={{ maxWidth: '100%', height: 'auto', display: 'block' }}
                      />
                    ) : (
                      <canvas ref={previewCanvasRef} className="compare-canvas" />
                    )}

                    {currentInspectResult?.lines.map((line) => {
                      const confClass =
                        line.confidence >= 85
                          ? 'high'
                          : line.confidence >= 60
                            ? 'medium'
                            : 'low';
                      const isFocused = activeLineId === line.id;
                      return (
                        <div
                          key={line.id}
                          className={`ocr-bbox ${confClass} ${isFocused ? 'focused' : ''}`}
                          style={{
                            left: `${line.x0Norm * 100}%`,
                            top: `${line.y0Norm * 100}%`,
                            width: `${Math.max(1, (line.x1Norm - line.x0Norm) * 100)}%`,
                            height: `${Math.max(1, (line.y1Norm - line.y0Norm) * 100)}%`,
                          }}
                          title={`${line.text} (${line.confidence}%)`}
                          onClick={() => setActiveLineId(line.id)}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Editable Recognized Lines + Embed Mode */}
              <div className="ocr-transcript-pane">
                <div className="ocr-transcript-header">
                  <span className="section-label">
                    {fmt(t.ocrStudioTranscriptHeading, { page: inspectPageIdx + 1 })}
                  </span>
                  <div className="ocr-export-btns">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={totalRecognizedPages === 0}
                      onClick={handleCopyAllText}
                    >
                      <Copy size={13} /> {copiedNotice ? t.ocrStudioCopiedBtn : t.ocrStudioCopyTextBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={totalRecognizedPages === 0}
                      onClick={handleDownloadTxt}
                    >
                      <FileDown size={13} /> .TXT
                    </button>
                  </div>
                </div>

                <div className="ocr-lines-list">
                  {!currentInspectResult ? (
                    <div className="ocr-empty-state">
                      <ScanText size={30} />
                      <p>{fmt(t.ocrStudioEmptyPageTitle, { page: inspectPageIdx + 1 })}</p>
                      <span>{fmt(t.ocrStudioEmptyPageHint, { langs: activeLangSpec })}</span>
                    </div>
                  ) : currentInspectResult.lines.length === 0 ? (
                    <div className="ocr-empty-state">
                      <p>{t.ocrStudioNoBlocksMsg}</p>
                    </div>
                  ) : (
                    currentInspectResult.lines.map((line, i) => (
                      <div
                        key={line.id}
                        className={`ocr-line-row ${activeLineId === line.id ? 'active' : ''}`}
                        onClick={() => setActiveLineId(line.id)}
                      >
                        <span className="ocr-line-num">{i + 1}</span>
                        <input
                          type="text"
                          value={line.text}
                          onFocus={() => setActiveLineId(line.id)}
                          onChange={(e) => handleLineEdit(line.id, e.target.value)}
                          className="ocr-line-input"
                        />
                        <span
                          className={`ocr-line-conf ${
                            line.confidence >= 85 ? 'good' : line.confidence >= 60 ? 'warn' : 'bad'
                          }`}
                        >
                          {line.confidence}%
                        </span>
                        <button
                          type="button"
                          className="ocr-line-del"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteLine(line.id);
                          }}
                          title={t.ocrStudioDeleteLineTitle}
                          aria-label={t.ocrStudioDeleteLineTitle}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Embed Mode Selector */}
                <div className="ocr-mode-selector">
                  <span className="section-label">{t.ocrStudioEmbedModeHeading}</span>
                  <div className="ocr-mode-cards">
                    <button
                      type="button"
                      className={`preset-card ${embedMode === 'searchable-invisible' ? 'active' : ''}`}
                      onClick={() => setEmbedMode('searchable-invisible')}
                    >
                      <div className="preset-card-top">
                        <span className="preset-name">{t.ocrStudioModeATitle}</span>
                        <span className="preset-est">{t.ocrStudioModeABadge}</span>
                      </div>
                      <span className="preset-desc">{t.ocrStudioModeADesc}</span>
                    </button>

                    <button
                      type="button"
                      className={`preset-card ${embedMode === 'editable-reconstruct' ? 'active' : ''}`}
                      onClick={() => setEmbedMode('editable-reconstruct')}
                    >
                      <div className="preset-card-top">
                        <span className="preset-name">{t.ocrStudioModeBTitle}</span>
                        <Sparkles size={13} className="accent-icon" />
                      </div>
                      <span className="preset-desc">{t.ocrStudioModeBDesc}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="compress-footer">
              <span className="vault-privacy-note">
                {totalRecognizedPages > 0
                  ? autoDeskew && bakeDeskewToPdf && deskewedResultCount > 0
                    ? fmt(t.ocrStudioFooterReadyDeskew, {
                        deskewCount: deskewedResultCount,
                        pageCount: totalRecognizedPages,
                      })
                    : fmt(t.ocrStudioFooterReady, { pageCount: totalRecognizedPages })
                  : fmt(t.ocrStudioFooterIdle, { count: storageSummary.offlineReadyCount })}
              </span>
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  {t.ocrStudioCancelBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={totalRecognizedPages === 0 || isRunning}
                  onClick={handleApplyToPdf}
                >
                  <Check size={15} /> {fmt(t.ocrStudioApplyBtn, { count: totalRecognizedPages })}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
