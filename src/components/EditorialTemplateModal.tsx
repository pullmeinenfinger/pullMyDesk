import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileInput,
  FilePlus2,
  FileText,
  FileType,
  ImagePlus,
  LayoutTemplate,
  Replace,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { FontVaultPreferences, VaultFontEntry } from '../types/pdf';
import {
  EDITORIAL_PAGE_DIMS_PT,
  EDITORIAL_PALETTES,
  EDITORIAL_TEMPLATES,
  extractStructuredTextFromPdfProxy,
  extractTextFromDocxBytes,
  getTemplateDefaultStyle,
  getTemplateSampleText,
  parseRawTextToEditorialDoc,
  renderEditorialPdf,
  serializeEditorialDocToRawText,
  type EditorialDocumentInput,
  type EditorialFontPairingId,
  type EditorialMarginPreset,
  type EditorialPageSizeId,
  type EditorialPdfRenderResult,
  type EditorialStyleOptions,
  type EditorialTemplateId,
} from '../services/editorialTemplateEngine';
import { openPdfForRendering, renderPdfPageToCanvas } from '../services/pdfEngine';
import { useUiPreferences } from '../i18n/I18nContext';
import type { UiDictionary } from '../i18n/translations';

interface EditorialTemplateModalProps {
  isOpen: boolean;
  activePdfProxy: PDFDocumentProxy | null;
  activeFileName: string;
  vaultFonts: VaultFontEntry[];
  fontPrefs: FontVaultPreferences;
  onClose: () => void;
  onOpenFontVault: () => void;
  onOpenInNewTab: (bytes: Uint8Array, suggestedName: string) => void | Promise<void>;
  onReplaceActiveTab?: (bytes: Uint8Array, label: string) => void | Promise<void>;
  onToast: (msg: string) => void;
}

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function normalizeImageFileToPdfBytes(
  file: File,
  errMsgs: { decodeErr: string; canvasErr: string; encodeErr: string }
): Promise<{ bytes: Uint8Array; mime: 'image/png' | 'image/jpeg'; name: string }> {
  const lower = file.name.toLowerCase();
  const raw = new Uint8Array(await file.arrayBuffer());
  if (lower.endsWith('.png') || file.type === 'image/png') {
    return { bytes: raw, mime: 'image/png', name: file.name };
  }
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || file.type === 'image/jpeg') {
    return { bytes: raw, mime: 'image/jpeg', name: file.name };
  }
  const blobUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(errMsgs.decodeErr));
      el.src = blobUrl;
    });
    const maxDim = 1800;
    const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(errMsgs.canvasErr);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(errMsgs.encodeErr))),
        'image/jpeg',
        0.9
      );
    });
    return { bytes: new Uint8Array(await outBlob.arrayBuffer()), mime: 'image/jpeg', name: file.name };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function getEditorialTemplateCopy(
  id: EditorialTemplateId,
  t: UiDictionary,
  fallback: { name: string; shortTag: string; summary: string }
): { name: string; shortTag: string; summary: string } {
  switch (id) {
    case 'academic-ieee':
      return {
        name: t.editorialTplIeeeName,
        shortTag: t.editorialTplIeeeTag,
        summary: t.editorialTplIeeeSummary,
      };
    case 'academic-apa':
      return {
        name: t.editorialTplApaName,
        shortTag: t.editorialTplApaTag,
        summary: t.editorialTplApaSummary,
      };
    case 'opinion-oped':
      return {
        name: t.editorialTplOpedName,
        shortTag: t.editorialTplOpedTag,
        summary: t.editorialTplOpedSummary,
      };
    case 'news-broadsheet':
      return {
        name: t.editorialTplNewsName,
        shortTag: t.editorialTplNewsTag,
        summary: t.editorialTplNewsSummary,
      };
    case 'magazine-feature':
      return {
        name: t.editorialTplMagName,
        shortTag: t.editorialTplMagTag,
        summary: t.editorialTplMagSummary,
      };
    case 'promo-flyer':
      return {
        name: t.editorialTplFlyerName,
        shortTag: t.editorialTplFlyerTag,
        summary: t.editorialTplFlyerSummary,
      };
    case 'exec-report':
      return {
        name: t.editorialTplExecName,
        shortTag: t.editorialTplExecTag,
        summary: t.editorialTplExecSummary,
      };
    case 'newsletter':
      return {
        name: t.editorialTplNewsletterName,
        shortTag: t.editorialTplNewsletterTag,
        summary: t.editorialTplNewsletterSummary,
      };
    default:
      return fallback;
  }
}

function getEditorialPaletteLabel(id: string, fallback: string, t: UiDictionary): string {
  switch (id) {
    case 'indigo':
      return t.editorialPalIndigo;
    case 'slate':
      return t.editorialPalSlate;
    case 'crimson':
      return t.editorialPalCrimson;
    case 'emerald':
      return t.editorialPalEmerald;
    case 'teal':
      return t.editorialPalTeal;
    case 'amber':
      return t.editorialPalAmber;
    default:
      return fallback;
  }
}

function getEditorialPageSizeLabel(sz: EditorialPageSizeId, t: UiDictionary): string {
  switch (sz) {
    case 'a4':
      return 'A4';
    case 'a5':
      return 'A5';
    case 'letter':
      return t.editorialPageLetter;
  }
}

const TemplateMiniWireframe: React.FC<{ id: EditorialTemplateId; accent: string }> = ({
  id,
  accent,
}) => {
  const line = 'currentColor';
  return (
    <svg viewBox="0 0 44 56" className="tpl-wireframe-svg" aria-hidden="true">
      <rect x="0.5" y="0.5" width="43" height="55" rx="2.5" className="tpl-wf-paper" />
      {id === 'academic-ieee' && (
        <>
          <rect x="8" y="6" width="28" height="3" rx="0.5" fill={accent} />
          <rect x="13" y="10.5" width="18" height="1.4" fill={line} opacity="0.45" />
          <rect x="5" y="14" width="34" height="7" rx="0.8" fill={line} opacity="0.12" />
          <rect x="5" y="24" width="15.5" height="2" fill={line} opacity="0.55" />
          <rect x="5" y="28" width="15.5" height="1.5" fill={line} opacity="0.3" />
          <rect x="5" y="31" width="15.5" height="1.5" fill={line} opacity="0.3" />
          <rect x="5" y="34" width="14" height="1.5" fill={line} opacity="0.3" />
          <rect x="5" y="39" width="15.5" height="2" fill={line} opacity="0.55" />
          <rect x="5" y="43" width="15.5" height="1.5" fill={line} opacity="0.3" />
          <rect x="23.5" y="24" width="15.5" height="1.5" fill={line} opacity="0.3" />
          <rect x="23.5" y="27" width="15.5" height="1.5" fill={line} opacity="0.3" />
          <rect x="23.5" y="30" width="15.5" height="1.5" fill={line} opacity="0.3" />
          <rect x="23.5" y="35" width="15.5" height="2" fill={line} opacity="0.55" />
          <rect x="23.5" y="39" width="15.5" height="1.5" fill={line} opacity="0.3" />
          <rect x="23.5" y="42" width="13" height="1.5" fill={line} opacity="0.3" />
        </>
      )}
      {id === 'academic-apa' && (
        <>
          <rect x="7" y="5" width="16" height="1.1" fill={line} opacity="0.35" />
          <rect x="34" y="5" width="3" height="1.1" fill={line} opacity="0.35" />
          <rect x="10" y="10" width="24" height="2.8" rx="0.5" fill={accent} />
          <rect x="15" y="14.5" width="14" height="1.4" fill={line} opacity="0.4" />
          <rect x="7" y="19" width="30" height="6" rx="0.8" fill={line} opacity="0.11" />
          <rect x="7" y="29" width="14" height="1.8" fill={accent} opacity="0.8" />
          <rect x="7" y="33" width="30" height="1.5" fill={line} opacity="0.3" />
          <rect x="7" y="37" width="30" height="1.5" fill={line} opacity="0.3" />
          <rect x="7" y="41" width="28" height="1.5" fill={line} opacity="0.3" />
          <rect x="7" y="45" width="24" height="1.5" fill={line} opacity="0.3" />
        </>
      )}
      {id === 'opinion-oped' && (
        <>
          <rect x="7" y="6" width="11" height="2.5" rx="0.6" fill={accent} opacity="0.28" />
          <rect x="7" y="11" width="30" height="3.2" rx="0.5" fill={line} opacity="0.8" />
          <rect x="7" y="15.5" width="22" height="2.5" rx="0.5" fill={line} opacity="0.7" />
          <rect x="7" y="20" width="30" height="1.2" fill={accent} />
          <rect x="7" y="24" width="6.5" height="7.5" rx="0.6" fill={accent} />
          <rect x="15.5" y="24.5" width="21.5" height="1.4" fill={line} opacity="0.32" />
          <rect x="15.5" y="27.2" width="21.5" height="1.4" fill={line} opacity="0.32" />
          <rect x="15.5" y="29.9" width="19" height="1.4" fill={line} opacity="0.32" />
          <rect x="7" y="35" width="2" height="7" fill={accent} />
          <rect x="9" y="35" width="28" height="7" fill={accent} opacity="0.14" />
          <rect x="7" y="45" width="30" height="1.4" fill={line} opacity="0.3" />
        </>
      )}
      {id === 'news-broadsheet' && (
        <>
          <rect x="9" y="5" width="26" height="3.2" fill={line} opacity="0.85" />
          <rect x="4" y="9.8" width="36" height="1.2" fill={line} opacity="0.7" />
          <rect x="4" y="13" width="36" height="3.2" fill={line} opacity="0.78" />
          <rect x="4" y="17.5" width="28" height="1.4" fill={line} opacity="0.38" />
          <line x1="15.8" y1="21" x2="15.8" y2="50" stroke={line} strokeOpacity="0.28" strokeWidth="0.5" />
          <line x1="28.2" y1="21" x2="28.2" y2="50" stroke={line} strokeOpacity="0.28" strokeWidth="0.5" />
          {[4, 17, 29.5].map((cx) => (
            <g key={cx}>
              <rect x={cx} y="22" width="10.2" height="1.4" fill={line} opacity="0.36" />
              <rect x={cx} y="25" width="10.2" height="1.4" fill={line} opacity="0.28" />
              <rect x={cx} y="28" width="10.2" height="1.4" fill={line} opacity="0.28" />
              <rect x={cx} y="31" width="9" height="1.4" fill={line} opacity="0.28" />
              <rect x={cx} y="35" width="10.2" height="1.8" fill={accent} opacity="0.7" />
              <rect x={cx} y="38.5" width="10.2" height="1.4" fill={line} opacity="0.28" />
              <rect x={cx} y="41.5" width="10.2" height="1.4" fill={line} opacity="0.28" />
            </g>
          ))}
        </>
      )}
      {id === 'magazine-feature' && (
        <>
          <rect x="1" y="1" width="42" height="17" rx="1.5" fill={accent} />
          <rect x="5" y="5" width="14" height="1.4" fill="#ffffff" opacity="0.75" />
          <rect x="5" y="8" width="30" height="3" fill="#ffffff" />
          <rect x="5" y="12.5" width="22" height="1.6" fill="#ffffff" opacity="0.75" />
          <rect x="5" y="21" width="34" height="9" rx="1" fill={line} opacity="0.14" />
          <rect x="5" y="33" width="5" height="6" fill={accent} />
          <rect x="11.5" y="33.5" width="9" height="1.4" fill={line} opacity="0.32" />
          <rect x="11.5" y="36.2" width="9" height="1.4" fill={line} opacity="0.32" />
          <rect x="5" y="41" width="15.5" height="1.4" fill={line} opacity="0.28" />
          <rect x="23.5" y="33" width="15.5" height="6.5" fill={accent} opacity="0.16" />
          <rect x="23.5" y="41.5" width="15.5" height="1.4" fill={line} opacity="0.28" />
        </>
      )}
      {id === 'promo-flyer' && (
        <>
          <rect x="1" y="1" width="42" height="18" rx="1.5" fill={accent} />
          <rect x="5" y="6" width="32" height="3.5" fill="#ffffff" />
          <rect x="5" y="11" width="24" height="2" fill="#ffffff" opacity="0.8" />
          {[5, 16.5, 28].map((px) => (
            <rect key={px} x={px} y="22" width="10.2" height="4.2" rx="0.8" fill={accent} opacity="0.22" />
          ))}
          <rect x="5" y="29.5" width="15.5" height="14" rx="1" fill={line} opacity="0.11" />
          <rect x="23.5" y="29.5" width="15.5" height="14" rx="1" fill={line} opacity="0.11" />
          <rect x="5" y="47" width="34" height="5.5" rx="1" fill={accent} />
        </>
      )}
      {id === 'exec-report' && (
        <>
          <rect x="6" y="6" width="2.2" height="12" fill={accent} />
          <rect x="10.5" y="6.5" width="15" height="1.5" fill={accent} opacity="0.8" />
          <rect x="10.5" y="9.8" width="27" height="3" fill={line} opacity="0.82" />
          <rect x="10.5" y="14.5" width="21" height="1.5" fill={line} opacity="0.38" />
          <rect x="6" y="21" width="32" height="8" rx="1" fill={accent} opacity="0.15" />
          <rect x="6" y="33" width="14" height="2" fill={accent} />
          <rect x="6" y="37" width="32" height="1.4" fill={line} opacity="0.3" />
          <rect x="6" y="40" width="32" height="1.4" fill={line} opacity="0.3" />
          <rect x="6" y="43" width="26" height="1.4" fill={line} opacity="0.3" />
          <rect x="6" y="49" width="32" height="0.6" fill={line} opacity="0.25" />
        </>
      )}
      {id === 'newsletter' && (
        <>
          <rect x="5" y="5" width="34" height="6.5" rx="0.8" fill={accent} opacity="0.18" />
          <rect x="5" y="5" width="2" height="6.5" fill={accent} />
          <rect x="5" y="14.5" width="29" height="2.8" fill={line} opacity="0.8" />
          <rect x="5" y="19" width="34" height="5.5" rx="0.8" fill={line} opacity="0.11" />
          <line x1="22" y1="27" x2="22" y2="45" stroke={line} strokeOpacity="0.25" strokeWidth="0.5" />
          <rect x="5" y="28" width="14.5" height="2" fill={accent} />
          <rect x="5" y="31.5" width="14.5" height="1.4" fill={line} opacity="0.3" />
          <rect x="5" y="34.5" width="14.5" height="1.4" fill={line} opacity="0.3" />
          <rect x="24.5" y="28" width="14.5" height="2" fill={accent} />
          <rect x="24.5" y="31.5" width="14.5" height="1.4" fill={line} opacity="0.3" />
          <rect x="24.5" y="34.5" width="14.5" height="1.4" fill={line} opacity="0.3" />
          <rect x="5" y="47.5" width="34" height="4.5" rx="0.8" fill={accent} />
        </>
      )}
    </svg>
  );
};

export const EditorialTemplateModal: React.FC<EditorialTemplateModalProps> = ({
  isOpen,
  activePdfProxy,
  activeFileName,
  vaultFonts,
  fontPrefs,
  onClose,
  onOpenFontVault,
  onOpenInNewTab,
  onReplaceActiveTab,
  onToast,
}) => {
  const { t, fmt } = useUiPreferences();
  const [templateId, setTemplateId] = useState<EditorialTemplateId>('academic-ieee');
  const [style, setStyle] = useState<EditorialStyleOptions>(() =>
    getTemplateDefaultStyle('academic-ieee')
  );
  const [rawText, setRawText] = useState<string>(() => getTemplateSampleText('academic-ieee'));
  const [hasCustomText, setHasCustomText] = useState<boolean>(false);

  const [leftTab, setLeftTab] = useState<'content' | 'style'>('content');
  const [contentMode, setContentMode] = useState<'raw' | 'fields'>('raw');

  const [heroImage, setHeroImage] = useState<{
    bytes: Uint8Array;
    mime: 'image/png' | 'image/jpeg';
    name: string;
  } | null>(null);
  const [heroCaption, setHeroCaption] = useState<string>('');

  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string>('');
  const [lastResult, setLastResult] = useState<EditorialPdfRenderResult | null>(null);
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewProxyRef = useRef<PDFDocumentProxy | null>(null);
  const fileImportRef = useRef<HTMLInputElement | null>(null);
  const heroImgInputRef = useRef<HTMLInputElement | null>(null);
  const renderSeqRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) return;
    if (previewProxyRef.current) {
      previewProxyRef.current.destroy().catch(() => {});
      previewProxyRef.current = null;
    }
  }, [isOpen]);

  const parsedDoc = useMemo<EditorialDocumentInput>(() => {
    const base = parseRawTextToEditorialDoc(rawText, templateId);
    return {
      ...base,
      heroImageBytes: heroImage?.bytes ?? null,
      heroImageMime: heroImage?.mime,
      heroImageCaption: heroCaption,
    };
  }, [rawText, templateId, heroImage, heroCaption]);

  const handleSelectTemplate = (nextId: EditorialTemplateId) => {
    setTemplateId(nextId);
    setStyle(getTemplateDefaultStyle(nextId));
    setPreviewPageIdx(0);
    if (!hasCustomText) {
      setRawText(getTemplateSampleText(nextId));
    }
  };

  const handleLoadSample = () => {
    setRawText(getTemplateSampleText(templateId));
    setHasCustomText(false);
    setPreviewPageIdx(0);
    onToast(t.tplLoadedSampleToast);
  };

  const handleImportFromOpenPdf = async () => {
    if (!activePdfProxy) {
      onToast(t.editorialToastNoActivePdf);
      return;
    }
    setIsImporting(true);
    try {
      const extracted = await extractStructuredTextFromPdfProxy(activePdfProxy);
      if (!extracted.trim()) {
        onToast(t.editorialToastNoSelectableText);
        return;
      }
      setRawText(extracted);
      setHasCustomText(true);
      setPreviewPageIdx(0);
      onToast(fmt(t.editorialToastExtractedOpenPdf, { fileName: activeFileName }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.editorialErrExtractOpenPdf);
    } finally {
      setIsImporting(false);
    }
  };

  const handleImportFile = async (file: File) => {
    setIsImporting(true);
    try {
      const lower = file.name.toLowerCase();
      let extracted = '';
      if (lower.endsWith('.docx')) {
        extracted = await extractTextFromDocxBytes(new Uint8Array(await file.arrayBuffer()));
      } else if (lower.endsWith('.pdf')) {
        const proxy = await openPdfForRendering(new Uint8Array(await file.arrayBuffer()));
        try {
          extracted = await extractStructuredTextFromPdfProxy(proxy);
        } finally {
          proxy.destroy().catch(() => {});
        }
      } else {
        extracted = await file.text();
      }
      if (!extracted.trim()) {
        onToast(fmt(t.editorialToastNoReadableFileText, { fileName: file.name }));
        return;
      }
      setRawText(extracted);
      setHasCustomText(true);
      setPreviewPageIdx(0);
      onToast(fmt(t.editorialToastReflowedFile, { fileName: file.name }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t.editorialErrImportFile);
    } finally {
      setIsImporting(false);
    }
  };

  const patchDocField = (patch: Partial<EditorialDocumentInput>) => {
    const updated: EditorialDocumentInput = { ...parsedDoc, ...patch };
    setRawText(serializeEditorialDocToRawText(updated));
    setHasCustomText(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const seq = ++renderSeqRef.current;
    setIsRendering(true);
    setRenderError('');

    const timer = window.setTimeout(async () => {
      try {
        const res = await renderEditorialPdf(parsedDoc, style, {
          vaultFonts,
          autoUnicodeFallback: fontPrefs.autoUnicodeFallback,
        });
        if (renderSeqRef.current !== seq) return;
        setLastResult(res);
        setPreviewPageIdx((cur) => Math.max(0, Math.min(res.pageCount - 1, cur)));

        const nextProxy = await openPdfForRendering(res.bytes);
        if (renderSeqRef.current !== seq) {
          nextProxy.destroy().catch(() => {});
          return;
        }
        if (previewProxyRef.current) {
          previewProxyRef.current.destroy().catch(() => {});
        }
        previewProxyRef.current = nextProxy;

        if (previewCanvasRef.current) {
          const targetIdx = Math.max(0, Math.min(nextProxy.numPages - 1, previewPageIdx));
          const dims = EDITORIAL_PAGE_DIMS_PT[style.pageSize] || EDITORIAL_PAGE_DIMS_PT.a4;
          const zoom = Math.min(1.2, Math.max(0.7, 520 / dims.width));
          const task = renderPdfPageToCanvas(nextProxy, targetIdx, previewCanvasRef.current, zoom);
          await task.promise.catch(() => {});
        }
      } catch (err) {
        if (renderSeqRef.current !== seq) return;
        setRenderError(err instanceof Error ? err.message : t.editorialErrRenderPreview);
      } finally {
        if (renderSeqRef.current === seq) {
          setIsRendering(false);
        }
      }
    }, 220);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, parsedDoc, style, vaultFonts, fontPrefs.autoUnicodeFallback]);

  const paintCurrentPreviewPage = useCallback(async () => {
    const proxy = previewProxyRef.current;
    const canvas = previewCanvasRef.current;
    if (!proxy || !canvas || !isOpen) return;
    const clamped = Math.max(0, Math.min(proxy.numPages - 1, previewPageIdx));
    const dims = EDITORIAL_PAGE_DIMS_PT[style.pageSize] || EDITORIAL_PAGE_DIMS_PT.a4;
    const zoom = Math.min(1.2, Math.max(0.7, 520 / dims.width));
    const task = renderPdfPageToCanvas(proxy, clamped, canvas, zoom);
    try {
      await task.promise;
    } catch {
      // ignore cancelled render
    }
  }, [previewPageIdx, style.pageSize, isOpen]);

  useEffect(() => {
    void paintCurrentPreviewPage();
  }, [paintCurrentPreviewPage]);

  const handleDownload = () => {
    if (!lastResult) return;
    const blob = new Blob([new Uint8Array(lastResult.bytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = lastResult.suggestedFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    onToast(
      fmt(t.editorialToastDownloaded, {
        fileName: lastResult.suggestedFileName,
        size: formatKb(lastResult.bytes.byteLength),
      })
    );
  };

  if (!isOpen) return null;

  const activeMeta = EDITORIAL_TEMPLATES.find((x) => x.id === templateId) || EDITORIAL_TEMPLATES[0];
  const activeCopy = getEditorialTemplateCopy(activeMeta.id, t, activeMeta);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={t.tplModalTitle}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card tpl-studio-modal">
        <input
          ref={fileImportRef}
          type="file"
          accept=".txt,.md,.markdown,.docx,.pdf"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void handleImportFile(f);
          }}
        />
        <input
          ref={heroImgInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              const norm = await normalizeImageFileToPdfBytes(f, {
                decodeErr: t.editorialErrImgDecode,
                canvasErr: t.editorialErrCanvas,
                encodeErr: t.editorialErrImgEncode,
              });
              setHeroImage(norm);
              onToast(fmt(t.editorialToastAddedCover, { fileName: norm.name }));
            } catch (err) {
              onToast(err instanceof Error ? err.message : t.editorialErrLoadImage);
            }
          }}
        />

        <div className="modal-header tpl-studio-header">
          <div className="tpl-header-title-wrap">
            <div className="tpl-icon-badge">
              <LayoutTemplate size={18} />
            </div>
            <div>
              <h2>{t.tplModalTitle}</h2>
              <p>{t.tplModalSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label={t.editorialCloseBtn}
            title={t.editorialCloseBtn}
          >
            <X size={16} />
          </button>
        </div>

        <div className="tpl-gallery-strip" role="listbox" aria-label={t.tplModalTitle}>
          {EDITORIAL_TEMPLATES.map((item) => {
            const selected = item.id === templateId;
            const itemCopy = getEditorialTemplateCopy(item.id, t, item);
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={selected}
                className={`tpl-card ${selected ? 'active' : ''}`}
                onClick={() => handleSelectTemplate(item.id)}
                title={itemCopy.summary}
              >
                <TemplateMiniWireframe id={item.id} accent={item.defaultAccentHex} />
                <div className="tpl-card-meta">
                  <span className="tpl-card-name">{itemCopy.shortTag}</span>
                  <span className="tpl-card-sub">
                    {fmt(t.editorialTplColumnsBadge, { count: item.defaultColumns })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="tpl-studio-body">
          <div className="tpl-editor-pane">
            <div className="tpl-pane-tabs">
              <div className="calm-segmented-row" style={{ flex: 1 }}>
                <button
                  type="button"
                  className={`calm-seg-btn ${leftTab === 'content' ? 'active' : ''}`}
                  onClick={() => setLeftTab('content')}
                >
                  <FileText size={13} />
                  <span>{t.tplTabContent}</span>
                </button>
                <button
                  type="button"
                  className={`calm-seg-btn ${leftTab === 'style' ? 'active' : ''}`}
                  onClick={() => setLeftTab('style')}
                >
                  <SlidersHorizontal size={13} />
                  <span>{t.tplTabStyle}</span>
                </button>
              </div>
              {hasCustomText && (
                <span className="tpl-custom-badge" title={t.editorialReflowingTitle}>
                  <Sparkles size={11} /> {t.editorialReflowingBadge}
                </span>
              )}
            </div>

            {leftTab === 'content' ? (
              <div className="tpl-content-wrap">
                <div className="tpl-source-bar">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    disabled={!activePdfProxy || isImporting}
                    onClick={() => void handleImportFromOpenPdf()}
                    title={fmt(t.editorialReflowOpenPdfTitle, { fileName: activeFileName })}
                  >
                    <FileInput size={13} />
                    <span>{t.tplReflowOpenPdf}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    disabled={isImporting}
                    onClick={() => fileImportRef.current?.click()}
                    title={t.editorialImportFileTitle}
                  >
                    <Upload size={13} />
                    <span>{t.tplImportFile}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={handleLoadSample}
                    title={t.tplLoadSample}
                  >
                    <RotateCcw size={12} />
                    <span>{t.tplLoadSample}</span>
                  </button>
                  <div className="tpl-mode-toggle">
                    <button
                      type="button"
                      className={`tpl-mini-tab ${contentMode === 'raw' ? 'active' : ''}`}
                      onClick={() => setContentMode('raw')}
                    >
                      {t.tplModeRawText}
                    </button>
                    <button
                      type="button"
                      className={`tpl-mini-tab ${contentMode === 'fields' ? 'active' : ''}`}
                      onClick={() => setContentMode('fields')}
                    >
                      {t.tplModeFields}
                    </button>
                  </div>
                </div>

                {contentMode === 'raw' ? (
                  <>
                    <textarea
                      className="tpl-raw-textarea"
                      value={rawText}
                      onChange={(e) => {
                        setRawText(e.target.value);
                        setHasCustomText(true);
                      }}
                      placeholder={t.tplPastePlaceholder}
                      spellCheck={false}
                    />
                    <div className="tpl-syntax-hint">
                      {t.editorialSyntaxLead} <code>{t.editorialSyntaxTitle}</code> ·{' '}
                      <code>{t.editorialSyntaxSection}</code> ·{' '}
                      <code>{t.editorialSyntaxQuote}</code> ·{' '}
                      <code>{t.editorialSyntaxBullet}</code> ·{' '}
                      <code>{t.editorialSyntaxNote}</code> ·{' '}
                      <code>{t.editorialSyntaxAuthor}</code> ·{' '}
                      <code>{t.editorialSyntaxKeywords}</code>
                    </div>
                  </>
                ) : (
                  <div className="tpl-fields-scroll">
                    <div className="tpl-fields-grid">
                      <label className="calm-field-mini full">
                        <span>{t.editorialFieldTitle}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.title}
                          onChange={(e) => patchDocField({ title: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini full">
                        <span>{t.editorialFieldSubtitle}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.subtitle}
                          onChange={(e) => patchDocField({ subtitle: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini">
                        <span>{t.editorialFieldPublication}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.publicationName}
                          onChange={(e) => patchDocField({ publicationName: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini">
                        <span>{t.editorialFieldKicker}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.kicker}
                          onChange={(e) => patchDocField({ kicker: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini">
                        <span>{t.editorialFieldAuthor}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.author}
                          onChange={(e) => patchDocField({ author: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini">
                        <span>{t.editorialFieldDate}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.dateLabel}
                          onChange={(e) => patchDocField({ dateLabel: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini full">
                        <span>{t.editorialFieldAffiliation}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.affiliation}
                          onChange={(e) => patchDocField({ affiliation: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini full">
                        <span>{t.editorialFieldAbstract}</span>
                        <textarea
                          rows={3}
                          className="tpl-field-textarea"
                          value={parsedDoc.abstract}
                          onChange={(e) => patchDocField({ abstract: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini full">
                        <span>{t.editorialFieldKeywords}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.keywords.join(', ')}
                          onChange={(e) =>
                            patchDocField({
                              keywords: e.target.value
                                .split(/[,;|]/)
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                      </label>
                      <label className="calm-field-mini full">
                        <span>{t.editorialFieldPullQuote}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.pullQuote}
                          placeholder={t.editorialPullQuotePlaceholder}
                          onChange={(e) => patchDocField({ pullQuote: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini full">
                        <span>{t.editorialFieldMetaHighlights}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.metaHighlights.join(' | ')}
                          placeholder={t.editorialMetaHighlightsPlaceholder}
                          onChange={(e) =>
                            patchDocField({
                              metaHighlights: e.target.value
                                .split(/[|•·]/)
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                      </label>
                      <label className="calm-field-mini">
                        <span>{t.editorialFieldCtaLabel}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.ctaLabel}
                          placeholder={t.editorialCtaLabelPlaceholder}
                          onChange={(e) => patchDocField({ ctaLabel: e.target.value })}
                        />
                      </label>
                      <label className="calm-field-mini">
                        <span>{t.editorialFieldCtaUrl}</span>
                        <input
                          type="text"
                          className="calm-inspector-input"
                          value={parsedDoc.ctaUrl}
                          placeholder={t.editorialCtaUrlPlaceholder}
                          onChange={(e) => patchDocField({ ctaUrl: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div className="tpl-hero-strip">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => heroImgInputRef.current?.click()}
                  >
                    <ImagePlus size={13} />
                    <span>{heroImage ? heroImage.name.slice(0, 18) : t.tplAddCoverImage}</span>
                  </button>
                  {heroImage && (
                    <>
                      <input
                        type="text"
                        className="calm-inspector-input"
                        style={{ flex: 1, height: 27 }}
                        placeholder={t.editorialHeroCaptionPlaceholder}
                        value={heroCaption}
                        onChange={(e) => setHeroCaption(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon danger-text"
                        onClick={() => {
                          setHeroImage(null);
                          setHeroCaption('');
                        }}
                        title={t.editorialRemoveCoverTitle}
                        aria-label={t.editorialRemoveCoverTitle}
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="tpl-style-scroll">
                <div className="calm-inspector-section">
                  <div className="calm-inspector-sec-head">
                    <span>{t.editorialPageGridHeading}</span>
                    <button
                      type="button"
                      className="calm-inline-link"
                      onClick={() => setStyle(getTemplateDefaultStyle(templateId))}
                    >
                      {t.editorialResetDefaults}
                    </button>
                  </div>
                  <div className="calm-field-mini">
                    <span>{t.editorialPageSizeLabel}</span>
                    <div className="calm-segmented-row">
                      {(['a4', 'letter', 'a5'] as EditorialPageSizeId[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          className={`calm-seg-btn ${style.pageSize === sz ? 'active' : ''}`}
                          onClick={() => setStyle((s) => ({ ...s, pageSize: sz }))}
                        >
                          {getEditorialPageSizeLabel(sz, t)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="calm-inspector-row-2">
                    <div className="calm-field-mini">
                      <span>{t.editorialColumnsLabel}</span>
                      <div className="calm-segmented-row">
                        {([1, 2, 3] as const).map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`calm-seg-btn ${style.columns === c ? 'active' : ''}`}
                            onClick={() => setStyle((s) => ({ ...s, columns: c }))}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="calm-field-mini">
                      <span>{t.editorialMarginsLabel}</span>
                      <div className="calm-segmented-row">
                        {(['compact', 'standard', 'wide'] as EditorialMarginPreset[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            className={`calm-seg-btn ${style.marginPreset === m ? 'active' : ''}`}
                            onClick={() => setStyle((s) => ({ ...s, marginPreset: m }))}
                          >
                            {m === 'compact'
                              ? t.editorialMarginCompact
                              : m === 'standard'
                                ? t.editorialMarginStandard
                                : t.editorialMarginWide}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="calm-inspector-section">
                  <div className="calm-inspector-sec-head">
                    <span>{t.editorialAccentPaletteHeading}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 10.5 }}>{style.accentHex}</span>
                  </div>
                  <div className="tpl-palette-row">
                    {EDITORIAL_PALETTES.map((pal) => {
                      const palLabel = getEditorialPaletteLabel(pal.id, pal.label, t);
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          className={`tpl-palette-swatch ${
                            style.accentHex.toLowerCase() === pal.hex.toLowerCase() ? 'active' : ''
                          }`}
                          style={{ background: pal.hex }}
                          title={palLabel}
                          aria-label={palLabel}
                          onClick={() => setStyle((s) => ({ ...s, accentHex: pal.hex }))}
                        />
                      );
                    })}
                    <input
                      type="color"
                      className="tpl-palette-custom"
                      value={style.accentHex}
                      onChange={(e) => setStyle((s) => ({ ...s, accentHex: e.target.value }))}
                      title={t.editorialCustomInkTitle}
                    />
                  </div>
                </div>

                <div className="calm-inspector-section">
                  <div className="calm-inspector-sec-head">
                    <span>{t.editorialTypographyHeading}</span>
                    <button
                      type="button"
                      className="calm-inline-link"
                      onClick={onOpenFontVault}
                    >
                      <FileType size={12} /> {t.fontVaultBtn} ({vaultFonts.length})
                    </button>
                  </div>
                  <label className="calm-field-mini">
                    <span>{t.editorialFontPairingLabel}</span>
                    <select
                      className="calm-inspector-select"
                      value={style.fontPairing}
                      onChange={(e) =>
                        setStyle((s) => ({
                          ...s,
                          fontPairing: e.target.value as EditorialFontPairingId,
                        }))
                      }
                    >
                      <option value="editorial-serif">{t.editorialPairingEditorialSerif}</option>
                      <option value="classic-press">{t.editorialPairingClassicPress}</option>
                      <option value="modern-sans">{t.editorialPairingModernSans}</option>
                      <option value="academic-serif">{t.editorialPairingAcademicSerif}</option>
                      <option value="custom">{t.editorialPairingCustom}</option>
                    </select>
                  </label>
                  <div className="calm-inspector-row-2">
                    <label className="calm-field-mini">
                      <span>{t.editorialHeadingFontLabel}</span>
                      <select
                        className="calm-inspector-select"
                        value={style.customHeadingFontId || ''}
                        onChange={(e) =>
                          setStyle((s) => ({
                            ...s,
                            customHeadingFontId: e.target.value || null,
                            fontPairing: e.target.value ? 'custom' : s.fontPairing,
                          }))
                        }
                      >
                        <option value="">{t.editorialFontAutoPairing}</option>
                        {vaultFonts.map((vf) => (
                          <option key={vf.id} value={vf.id}>
                            {vf.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="calm-field-mini">
                      <span>{t.editorialBodyFontLabel}</span>
                      <select
                        className="calm-inspector-select"
                        value={style.customBodyFontId || ''}
                        onChange={(e) =>
                          setStyle((s) => ({
                            ...s,
                            customBodyFontId: e.target.value || null,
                            fontPairing: e.target.value ? 'custom' : s.fontPairing,
                          }))
                        }
                      >
                        <option value="">{t.editorialFontAutoPairing}</option>
                        {vaultFonts.map((vf) => (
                          <option key={vf.id} value={vf.id}>
                            {vf.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="calm-inspector-row-2">
                    <label className="calm-inspector-slider">
                      <div className="calm-inspector-slider-head">
                        <span>{t.editorialBodySizeLabel}</span>
                        <strong>{style.bodyFontSizePt.toFixed(1)} pt</strong>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={12.5}
                        step={0.2}
                        value={style.bodyFontSizePt}
                        onChange={(e) =>
                          setStyle((s) => ({ ...s, bodyFontSizePt: Number(e.target.value) }))
                        }
                      />
                    </label>
                    <label className="calm-inspector-slider">
                      <div className="calm-inspector-slider-head">
                        <span>{t.editorialLineHeightLabel}</span>
                        <strong>{style.lineHeight.toFixed(2)}×</strong>
                      </div>
                      <input
                        type="range"
                        min={1.2}
                        max={1.75}
                        step={0.02}
                        value={style.lineHeight}
                        onChange={(e) =>
                          setStyle((s) => ({ ...s, lineHeight: Number(e.target.value) }))
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="calm-inspector-section">
                  <div className="calm-inspector-sec-head">
                    <span>{t.editorialDetailsHeading}</span>
                  </div>
                  <div className="tpl-toggle-grid">
                    <label className="calm-popover-check">
                      <input
                        type="checkbox"
                        checked={style.justified}
                        onChange={(e) => setStyle((s) => ({ ...s, justified: e.target.checked }))}
                      />
                      <span>{t.editorialOptJustified}</span>
                    </label>
                    <label className="calm-popover-check">
                      <input
                        type="checkbox"
                        checked={style.dropCap}
                        onChange={(e) => setStyle((s) => ({ ...s, dropCap: e.target.checked }))}
                      />
                      <span>{t.editorialOptDropCap}</span>
                    </label>
                    <label className="calm-popover-check">
                      <input
                        type="checkbox"
                        checked={style.columnRules}
                        onChange={(e) => setStyle((s) => ({ ...s, columnRules: e.target.checked }))}
                      />
                      <span>{t.editorialOptColumnRules}</span>
                    </label>
                    <label className="calm-popover-check">
                      <input
                        type="checkbox"
                        checked={style.runningHeaderFooter}
                        onChange={(e) =>
                          setStyle((s) => ({ ...s, runningHeaderFooter: e.target.checked }))
                        }
                      />
                      <span>{t.editorialOptHeaderFooter}</span>
                    </label>
                    <label className="calm-popover-check">
                      <input
                        type="checkbox"
                        checked={style.numberSections}
                        onChange={(e) =>
                          setStyle((s) => ({ ...s, numberSections: e.target.checked }))
                        }
                      />
                      <span>{t.editorialOptNumberSections}</span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="tpl-preview-pane">
            <div className="tpl-preview-bar">
              <div className="tpl-preview-stats">
                <strong>{activeCopy.name}</strong>
                {lastResult && (
                  <span className="tpl-stat-meta">
                    {fmt(t.editorialPreviewStats, {
                      pages: lastResult.pageCount,
                      words: lastResult.wordCount,
                      size: formatKb(lastResult.bytes.byteLength),
                    })}
                  </span>
                )}
                {lastResult?.usedUnicodeFont && (
                  <span className="tpl-unicode-pill">{t.editorialUnicodeBadge}</span>
                )}
              </div>

              {lastResult && (
                <div className="tpl-preview-pager">
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    disabled={previewPageIdx <= 0}
                    onClick={() => setPreviewPageIdx((p) => Math.max(0, p - 1))}
                    title={t.editorialPrevPreviewTitle}
                    aria-label={t.editorialPrevPreviewTitle}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span>
                    {previewPageIdx + 1} / {lastResult.pageCount}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    disabled={previewPageIdx >= lastResult.pageCount - 1}
                    onClick={() =>
                      setPreviewPageIdx((p) => Math.min(lastResult.pageCount - 1, p + 1))
                    }
                    title={t.editorialNextPreviewTitle}
                    aria-label={t.editorialNextPreviewTitle}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>

            <div className="tpl-preview-stage">
              {renderError ? (
                <div className="tpl-preview-error">{renderError}</div>
              ) : (
                <div className={`tpl-canvas-frame ${isRendering ? 'updating' : ''}`}>
                  <canvas ref={previewCanvasRef} className="tpl-preview-canvas" />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="tpl-studio-footer">
          <span className="tpl-footer-filename" title={lastResult?.suggestedFileName || ''}>
            {isRendering
              ? t.editorialFooterRendering
              : lastResult
                ? fmt(t.editorialFooterReady, { fileName: lastResult.suggestedFileName })
                : activeCopy.summary}
          </span>
          <div className="tpl-footer-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!lastResult || isRendering}
              onClick={handleDownload}
            >
              <Download size={14} />
              <span>{t.tplDownloadPdf}</span>
            </button>
            {onReplaceActiveTab && activePdfProxy && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={!lastResult || isRendering}
                onClick={async () => {
                  if (!lastResult) return;
                  await onReplaceActiveTab(
                    lastResult.bytes,
                    fmt(t.editorialReflowUndoLabel, { tag: activeCopy.shortTag })
                  );
                  onClose();
                }}
              >
                <Replace size={14} />
                <span>{t.tplReplaceActive}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!lastResult || isRendering}
              onClick={async () => {
                if (!lastResult) return;
                await onOpenInNewTab(lastResult.bytes, lastResult.suggestedFileName);
                onClose();
              }}
            >
              <FilePlus2 size={14} />
              <span>{t.tplOpenNewTab}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
