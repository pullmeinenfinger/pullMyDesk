import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeftRight,
  Camera,
  ChevronDown,
  Columns2,
  Database,
  Download,
  FileText,
  FileType,
  FileUp,
  LayoutGrid,
  Moon,
  PenTool,
  Printer,
  Redo2,
  Scale,
  ScanText,
  Settings,
  ShieldCheck,
  Spline,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { useUiPreferences } from './i18n/I18nContext';
import { LOCALE_META, type AppLocale } from './i18n/translations';
import { FeatureHubModal, type FeatureHubActionId } from './components/FeatureHubModal';
import type {
  BlueprintMeasurementItem,
  CompressionResult,
  EditablePageElement,
  FontVaultPreferences,
  HistoryEntry,
  OcrEmbedMode,
  OpenDocumentTab,
  PageMeta,
  PageScaleCalibration,
  PageScanStatus,
  PdfBookmarkEntry,
  PdfExcerptLinkMeta,
  PdfFormFieldItem,
  PendingPdfExcerptPayload,
  PlacedSignature,
  ReadingThemeMode,
  RedactionZone,
  SavedSignature,
  StickyNoteComment,
  StudyHighlightItem,
  VaultFontEntry,
  VerifiedPdfSignatureInfo,
  ViewerToolMode,
  WorkspaceMode,
} from './types/pdf';
import {
  appendPdfDocument,
  deletePdfPages,
  duplicatePdfPages,
  flattenSignaturesIntoPdf,
  inspectPagesMeta,
  isPasswordRequiredError,
  openPdfForRendering,
  reorderPdfPage,
  rotatePdfPages,
} from './services/pdfEngine';
import { verifyPdfDigitalSignatures } from './services/digitalSignatureEngine';
import { detectScannedPages } from './services/ocrEngine';
import {
  commitPageEditsToPdf,
  inspectEditablePageElements,
} from './services/directEditEngine';
import { applyFormFieldsToPdf, inspectPdfFormFields } from './services/formEngine';
import {
  burnRedactionsPermanently,
  findRedactionMatches,
  type RedactionSearchPattern,
} from './services/redactionEngine';
import { loadSavedSignatures, persistSignatures } from './services/signatureVault';
import {
  ensureVaultFontBytes,
  loadAllVaultFonts,
  loadFontVaultPreferences,
  saveFontVaultPreferences,
} from './services/fontVaultEngine';
import {
  DEFAULT_ANTI_COPY_CONFIG,
  computeDocumentBindingHash,
  createPresetAntiCopyConfig,
  renderAntiCopyProtectedSignature,
} from './services/signatureWatermarkEngine';
import { getVaultEncryptionStatus, VaultLockedError } from './services/encryptedStorageVault';
import { loadLocalCertificatesAsync, loadTrustedRootCasAsync } from './services/digitalSignatureEngine';
import {
  SUPPORTED_X_TO_PDF_ACCEPT,
  convertFilesToPdf,
  getFileExt,
  isSupportedImportFile,
} from './services/importToPdfEngine';
import { generateDemoPdf } from './services/samplePdf';
import { consumeNativeStartupFile, getPlatformLabel } from './services/platformAdapter';
import { promptInstallPwa, registerOfflinePwaAndListeners } from './services/pwaService';
import { PageOverviewGrid } from './components/PageOverviewGrid';
import { PdfSingleViewer } from './components/PdfSingleViewer';
import { SignatureVaultPanel } from './components/SignatureVaultPanel';
import { DocumentTabBar } from './components/DocumentTabBar';
import { SplitViewPane } from './components/SplitViewPane';
import {
  closeTabAndResolveNext,
  copyPagesBetweenPdfBytes,
  createBlankPdfBytes,
  createDocumentTabRecord,
  getAdjacentTabId,
  reorderDocumentTabs,
  resolveSplitPaneDocument,
} from './services/documentTabsEngine';
import {
  StudioSuspenseFallback,
  WorkspaceErrorBoundary,
} from './components/WorkspaceErrorBoundary';
import type { SecurityTab } from './components/SecurityStudioModal';
import type { PageLayoutTab } from './components/PageLayoutStudioModal';
import { saveSketchBoard, type PrintoutArrangement } from './services/sketchCanvasEngine';
import {
  burnStickyNotesIntoPdf,
  readPdfBookmarks,
  writePdfBookmarksToBytes,
} from './services/reviewAndDiffEngine';
import type { PrintStudioTab } from './services/printProductionEngine';
import { burnMeasurementsIntoPdf } from './services/measurementEngine';
import type { DocIntelTab } from './components/DocumentIntelligenceModal';
import { burnStudyHighlightsIntoPdf } from './services/audioAndStudyEngine';
import type { ArchivalModalTab } from './components/ArchivalAndDeskewModal';

// Code-split heavy studios & modals so initial boot stays fast on Desktop & Android Mobile
const SignatureCreatorModal = lazy(() =>
  import('./components/SignatureCreatorModal').then((m) => ({ default: m.SignatureCreatorModal }))
);
const CompressionStudioModal = lazy(() =>
  import('./components/CompressionStudioModal').then((m) => ({ default: m.CompressionStudioModal }))
);
const OcrStudioModal = lazy(() =>
  import('./components/OcrStudioModal').then((m) => ({ default: m.OcrStudioModal }))
);
const BatchStudioModal = lazy(() =>
  import('./components/BatchStudioModal').then((m) => ({ default: m.BatchStudioModal }))
);
const ConvertStudioModal = lazy(() =>
  import('./components/ConvertStudioModal').then((m) => ({ default: m.ConvertStudioModal }))
);
const DocumentScannerModal = lazy(() =>
  import('./components/DocumentScannerModal').then((m) => ({ default: m.DocumentScannerModal }))
);
const SecurityStudioModal = lazy(() =>
  import('./components/SecurityStudioModal').then((m) => ({ default: m.SecurityStudioModal }))
);
const PasswordUnlockPromptModal = lazy(() =>
  import('./components/SecurityStudioModal').then((m) => ({ default: m.PasswordUnlockPromptModal }))
);
const PageLayoutStudioModal = lazy(() =>
  import('./components/PageLayoutStudioModal').then((m) => ({ default: m.PageLayoutStudioModal }))
);
const QrStudioModal = lazy(() =>
  import('./components/QrStudioModal').then((m) => ({ default: m.QrStudioModal }))
);
const OpenSourceNoticesModal = lazy(() =>
  import('./components/OpenSourceNoticesModal').then((m) => ({ default: m.OpenSourceNoticesModal }))
);
const SketchCanvasStudio = lazy(() =>
  import('./components/SketchCanvasStudio').then((m) => ({ default: m.SketchCanvasStudio }))
);
const ComparePdfsModal = lazy(() =>
  import('./components/CompareAndStampsModal').then((m) => ({ default: m.ComparePdfsModal }))
);
const DynamicStampModal = lazy(() =>
  import('./components/CompareAndStampsModal').then((m) => ({ default: m.DynamicStampModal }))
);
const UpscalerStudioModal = lazy(() =>
  import('./components/UpscalerStudioModal').then((m) => ({ default: m.UpscalerStudioModal }))
);
const PrintProductionModal = lazy(() =>
  import('./components/PrintProductionModal').then((m) => ({ default: m.PrintProductionModal }))
);
const DocumentIntelligenceModal = lazy(() =>
  import('./components/DocumentIntelligenceModal').then((m) => ({
    default: m.DocumentIntelligenceModal,
  }))
);
const StudyExportModal = lazy(() =>
  import('./components/StudyExportModal').then((m) => ({ default: m.StudyExportModal }))
);
const ArchivalAndDeskewModal = lazy(() =>
  import('./components/ArchivalAndDeskewModal').then((m) => ({ default: m.ArchivalAndDeskewModal }))
);
const LedgerStudioWorkspace = lazy(() =>
  import('./components/LedgerStudioWorkspace').then((m) => ({ default: m.LedgerStudioWorkspace }))
);
const FontVaultModal = lazy(() =>
  import('./components/FontVaultModal').then((m) => ({ default: m.FontVaultModal }))
);
const EditorialTemplateModal = lazy(() =>
  import('./components/EditorialTemplateModal').then((m) => ({
    default: m.EditorialTemplateModal,
  }))
);
const PrepressExportModal = lazy(() =>
  import('./components/PrepressExportModal').then((m) => ({
    default: m.PrepressExportModal,
  }))
);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function hasPendingElementEdits(elements: EditablePageElement[]): boolean {
  return elements.some(
    (el) =>
      (!el.isOriginalPdfObject && !el.isDeleted) ||
      (el.isOriginalPdfObject && (el.isModified || el.isDeleted))
  );
}

export const App: React.FC = () => {
  const [fileName, setFileName] = useState<string>('Service-Agreement-Demo.pdf');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfProxy, setPdfProxy] = useState<PDFDocumentProxy | null>(null);
  const [docRevision, setDocRevision] = useState<number>(1);
  const [pagesMeta, setPagesMeta] = useState<PageMeta[]>([]);
  const [scanStatuses, setScanStatuses] = useState<PageScanStatus[]>([]);
  const [scanBannerDismissed, setScanBannerDismissed] = useState<boolean>(false);

  const [mode, setMode] = useState<WorkspaceMode>('overview');
  const [viewerToolMode, setViewerToolMode] = useState<ViewerToolMode>('browse');
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);

  // Phase 6 Direct Text & Elements state
  const [editElements, setEditElements] = useState<EditablePageElement[]>([]);
  const [isLoadingEditElements, setIsLoadingEditElements] = useState<boolean>(false);
  const [editRefreshCounter, setEditRefreshCounter] = useState<number>(0);

  // Phase 7 Forms, Forensic Redaction & Batch state
  const [formFields, setFormFields] = useState<PdfFormFieldItem[]>([]);
  const [formDirty, setFormDirty] = useState<boolean>(false);
  const [redactionZones, setRedactionZones] = useState<RedactionZone[]>([]);
  const [isBatchOpen, setIsBatchOpen] = useState<boolean>(false);
  const [isConvertOpen, setIsConvertOpen] = useState<boolean>(false);
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);

  // Phase 8 Security, Password Unlock & X.509 Digital Signatures state
  const [isSecurityOpen, setIsSecurityOpen] = useState<boolean>(false);
  const [securityInitialTab, setSecurityInitialTab] = useState<SecurityTab>('protect');
  const [verifiedSignatures, setVerifiedSignatures] = useState<VerifiedPdfSignatureInfo[]>([]);
  const [lockedFilePrompt, setLockedFilePrompt] = useState<{
    name: string;
    bytes: Uint8Array;
  } | null>(null);

  // Phase 9 Page Layout, Split/Burst, Bates, Watermark & Crop Studio state
  const [isLayoutOpen, setIsLayoutOpen] = useState<boolean>(false);
  const [layoutInitialTab, setLayoutInitialTab] = useState<PageLayoutTab>('split');

  // Phase 10 Vector QR Code Generator & PDF Stamper state
  const [isQrOpen, setIsQrOpen] = useState<boolean>(false);

  // Phase 11 & 17 Sketch 2D Infinite Canvas & Linked PDF Excerpts bridge state
  const [pendingPrintoutRequest, setPendingPrintoutRequest] = useState<{
    id: string;
    arrangement: PrintoutArrangement;
  } | null>(null);
  const [pendingPdfExcerpt, setPendingPdfExcerpt] = useState<PendingPdfExcerptPayload | null>(null);
  const [excerptFocusHighlight, setExcerptFocusHighlight] = useState<PdfExcerptLinkMeta | null>(null);

  // Phase 12 Reading Modes, Ctrl+F Search, Bookmarks/Outlines, Sticky Notes, Dynamic Stamps & Diff
  const [readingTheme, setReadingTheme] = useState<ReadingThemeMode>('daylight');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [bookmarks, setBookmarks] = useState<PdfBookmarkEntry[]>([]);
  const [bookmarksDirty, setBookmarksDirty] = useState<boolean>(false);
  const [stickyNotes, setStickyNotes] = useState<StickyNoteComment[]>([]);
  const [isDynamicStampOpen, setIsDynamicStampOpen] = useState<boolean>(false);
  const [isCompareOpen, setIsCompareOpen] = useState<boolean>(false);

  // Phase 13 Offline Installable PWA & OS Integration state
  const { locale, setLocale, t, fmt, theme, toggleTheme } = useUiPreferences();
  const tRef = useRef(t);
  tRef.current = t;
  const fmtRef = useRef(fmt);
  fmtRef.current = fmt;
  const [canInstallPwa, setCanInstallPwa] = useState<boolean>(false);
  const [isOfflineReady, setIsOfflineReady] = useState<boolean>(false);
  const [isFeatureHubOpen, setIsFeatureHubOpen] = useState<boolean>(false);
  const [isUpscalerOpen, setIsUpscalerOpen] = useState<boolean>(false);
  const [isPrintStudioOpen, setIsPrintStudioOpen] = useState<boolean>(false);
  const [printStudioInitialTab, setPrintStudioInitialTab] = useState<PrintStudioTab>('standard');
  // Phase 16 Engineering & Blueprint Measurement state
  const [measurements, setMeasurements] = useState<BlueprintMeasurementItem[]>([]);
  const [calibrationsByPage, setCalibrationsByPage] = useState<Record<number, PageScaleCalibration>>({});
  // Phase 18 Local Document Intelligence & Smart Invoice Parser state
  const [isDocIntelOpen, setIsDocIntelOpen] = useState<boolean>(false);
  const [docIntelTab, setDocIntelTab] = useState<DocIntelTab>('brief');
  // Phase 19 Read-Aloud TTS & Study / Anki Export state
  const [studyHighlights, setStudyHighlights] = useState<StudyHighlightItem[]>([]);
  const [isStudyExportOpen, setIsStudyExportOpen] = useState<boolean>(false);
  // Phase 20 Archival Attachments (ZUGFeRD), Metadata/Font Inspector & Auto-Deskew state
  const [isArchivalOpen, setIsArchivalOpen] = useState<boolean>(false);
  const [archivalTab, setArchivalTab] = useState<ArchivalModalTab>('attachments');

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);

  // Signatures (Vault + Placed on active document)
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [vaultStatus, setVaultStatus] = useState(() => getVaultEncryptionStatus());
  // Custom .TTF / .OTF Unicode Font Vault
  const [vaultFonts, setVaultFonts] = useState<VaultFontEntry[]>([]);
  const [fontPrefs, setFontPrefs] = useState<FontVaultPreferences>(() =>
    loadFontVaultPreferences()
  );
  const [isFontVaultOpen, setIsFontVaultOpen] = useState<boolean>(false);
  const [isTemplatesOpen, setIsTemplatesOpen] = useState<boolean>(false);
  const [isPrepressExportOpen, setIsPrepressExportOpen] = useState<boolean>(false);
  const [isNoticesOpen, setIsNoticesOpen] = useState<boolean>(false);
  const [antiCopyConfig, setAntiCopyConfig] = useState(() => ({ ...DEFAULT_ANTI_COPY_CONFIG }));
  const [activeDocHash, setActiveDocHash] = useState<string>('00000000');
  const [placedSignatures, setPlacedSignatures] = useState<PlacedSignature[]>([]);
  const [isVaultOpen, setIsVaultOpen] = useState<boolean>(false);
  const [isCreatorOpen, setIsCreatorOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const settingsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isSettingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(e.target as Node)) {
        setIsSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSettingsOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSettingsOpen]);

  // Phase 4 & Phase 5 Modal state
  const [isCompressOpen, setIsCompressOpen] = useState<boolean>(false);
  const [compressInputBytes, setCompressInputBytes] = useState<Uint8Array | null>(null);
  const [isOcrOpen, setIsOcrOpen] = useState<boolean>(false);

  // Multi-Tab Document Workspace & Side-by-Side Split View state
  const [openTabs, setOpenTabs] = useState<OpenDocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [splitViewOpen, setSplitViewOpen] = useState<boolean>(false);
  const [splitTabId, setSplitTabId] = useState<string>('same');
  const [splitSyncPages, setSplitSyncPages] = useState<boolean>(false);
  const [splitRatioPercent, setSplitRatioPercent] = useState<number>(50);
  const splitHostRef = useRef<HTMLDivElement | null>(null);
  const splitOpenInputRef = useRef<HTMLInputElement | null>(null);
  const activeTabIdRef = useRef<string>('');
  const fileNameRef = useRef<string>(fileName);

  useEffect(() => {
    activeTabIdRef.current = activeTabId;
  }, [activeTabId]);

  useEffect(() => {
    fileNameRef.current = fileName;
  }, [fileName]);

  // Drag-drop & status feedback
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string>('');
  const [isBusy, setIsBusy] = useState<boolean>(false);

  const openInputRef = useRef<HTMLInputElement | null>(null);
  const appendInputRef = useRef<HTMLInputElement | null>(null);
  const activeProxyRef = useRef<PDFDocumentProxy | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 4200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const applyPdfBytes = useCallback(
    async (
      nextBytes: Uint8Array,
      nextPlaced: PlacedSignature[],
      options?: {
        resetHistory?: boolean;
        targetPage?: number;
        preserveSessionState?: boolean;
        overrideFileName?: string;
        targetTabId?: string;
        markDirty?: boolean;
      }
    ) => {
      const proxy = await openPdfForRendering(nextBytes);
      const metas = await inspectPagesMeta(proxy);

      if (activeProxyRef.current) {
        activeProxyRef.current.destroy().catch(() => {});
      }
      activeProxyRef.current = proxy;

      setPdfBytes(nextBytes);
      setPdfProxy(proxy);
      setPagesMeta(metas);
      setPlacedSignatures(nextPlaced);
      setDocRevision((r) => r + 1);
      setFormDirty(false);

      detectScannedPages(proxy)
        .then((statuses) => setScanStatuses(statuses))
        .catch(() => setScanStatuses([]));

      inspectPdfFormFields(nextBytes)
        .then((fields) => setFormFields(fields))
        .catch(() => setFormFields([]));

      verifyPdfDigitalSignatures(nextBytes)
        .then((sigs) => setVerifiedSignatures(sigs))
        .catch(() => setVerifiedSignatures([]));

      readPdfBookmarks(proxy)
        .then((bms) => {
          setBookmarks(bms);
          setBookmarksDirty(false);
        })
        .catch(() => setBookmarks([]));

      if (options?.resetHistory && !options?.preserveSessionState) {
        setUndoStack([]);
        setRedoStack([]);
        setSelectedPages([]);
        setRedactionZones([]);
        setStickyNotes([]);
        setMeasurements([]);
        setCalibrationsByPage({});
        setStudyHighlights([]);
        setActivePageIndex(0);
        setScanBannerDismissed(false);
      } else if (options?.targetPage !== undefined) {
        setActivePageIndex(Math.max(0, Math.min(metas.length - 1, options.targetPage)));
      } else {
        setActivePageIndex((prev) => Math.max(0, Math.min(metas.length - 1, prev)));
      }

      // Initialize or synchronize the active document tab record
      const effectiveName = options?.overrideFileName;
      setOpenTabs((prevTabs) => {
        const resolvedId = options?.targetTabId || activeTabIdRef.current;
        if (prevTabs.length === 0 || !resolvedId || !prevTabs.some((tb) => tb.id === resolvedId)) {
          const fresh = createDocumentTabRecord({
            id: resolvedId || undefined,
            fileName: effectiveName || fileNameRef.current,
            pdfBytes: nextBytes,
            pageCount: metas.length,
            isDirty: Boolean(options?.markDirty),
          });
          activeTabIdRef.current = fresh.id;
          setActiveTabId(fresh.id);
          return [...prevTabs, fresh];
        }
        return prevTabs.map((tb) =>
          tb.id === resolvedId
            ? {
                ...tb,
                fileName: effectiveName || tb.fileName,
                pdfBytes: nextBytes,
                pageCount: metas.length,
                placedSignatures: nextPlaced,
                isDirty: options?.markDirty !== undefined ? options.markDirty : tb.isDirty,
                lastOpenedAt: Date.now(),
              }
            : tb
        );
      });
    },
    []
  );

  // Keep active tab snapshot continuously synced with live session edits & metadata
  useEffect(() => {
    if (!activeTabId || !pdfBytes) return;
    const anyTampered = verifiedSignatures.some(
      (s) => s.verificationStatus === 'tampered' || s.verificationStatus === 'unparseable'
    );
    setOpenTabs((prev) =>
      prev.map((tb) =>
        tb.id === activeTabId
          ? {
              ...tb,
              fileName,
              pdfBytes,
              pageCount: Math.max(1, pagesMeta.length || tb.pageCount),
              activePageIndex,
              selectedPages,
              placedSignatures,
              undoStack,
              redoStack,
              isDirty: tb.isDirty || undoStack.length > 0 || placedSignatures.length > 0,
              verifiedSignatureCount: verifiedSignatures.length,
              hasTamperedSignature: anyTampered,
              bookmarks,
              stickyNotes,
              measurements,
              calibrationsByPage,
              studyHighlights,
            }
          : tb
      )
    );
  }, [
    activeTabId,
    fileName,
    pdfBytes,
    pagesMeta.length,
    activePageIndex,
    selectedPages,
    placedSignatures,
    undoStack,
    redoStack,
    verifiedSignatures,
    bookmarks,
    stickyNotes,
    measurements,
    calibrationsByPage,
    studyHighlights,
  ]);

  const commitMutation = useCallback(
    async (
      label: string,
      nextBytes: Uint8Array,
      nextPlaced: PlacedSignature[],
      nextSelection?: number[],
      targetPage?: number
    ) => {
      if (pdfBytes) {
        setUndoStack((prev) => [
          ...prev.slice(-24),
          { bytes: pdfBytes, placedSignatures, label },
        ]);
        setRedoStack([]);
      }
      await applyPdfBytes(nextBytes, nextPlaced, { targetPage });
      if (nextSelection !== undefined) {
        setSelectedPages(nextSelection);
      }
    },
    [pdfBytes, placedSignatures, applyPdfBytes]
  );

  useEffect(() => {
    setVaultStatus(getVaultEncryptionStatus());
    loadSavedSignatures()
      .then((sigs) => setSavedSignatures(sigs))
      .catch((err) => {
        if (err instanceof VaultLockedError) {
          setVaultStatus(getVaultEncryptionStatus());
        } else {
          console.error('Vault load error:', err);
        }
      });
    // Hydrate encrypted X.509 certificates & Trusted Government Root CAs (auto-migrating any legacy plaintext)
    loadLocalCertificatesAsync().catch(() => {});
    loadTrustedRootCasAsync().catch(() => {});
    // Hydrate Unicode Font Vault (.TTF / .OTF) & warm default browser FontFace for instant WYSIWYG
    loadAllVaultFonts()
      .then((loadedFonts) => {
        setVaultFonts(loadedFonts);
        const initialPrefs = loadFontVaultPreferences();
        const warmId = initialPrefs.defaultDirectEditFontId || initialPrefs.defaultFormFontId;
        const warmFont = loadedFonts.find((f) => f.id === warmId);
        if (warmFont) void ensureVaultFontBytes(warmFont);
      })
      .catch(() => {});

    (async () => {
      const startupFile = await consumeNativeStartupFile();
      if (startupFile) {
        if (startupFile.ext === 'pdfcanvas') {
          try {
            const parsed = JSON.parse(new TextDecoder().decode(startupFile.bytes));
            if (parsed && Array.isArray(parsed.items)) {
              await saveSketchBoard({
                ...parsed,
                id: crypto.randomUUID(),
                updatedAt: Date.now(),
              });
              setMode('canvas');
              showToast(fmtRef.current(tRef.current.appToastOpenedSketchBoard, { name: startupFile.name }));
            }
          } catch {
            // ignore malformed board
          }
          const demoBytes = await generateDemoPdf();
          await applyPdfBytes(demoBytes, [], { resetHistory: true });
          return;
        }
        if (startupFile.ext === 'pdf') {
          try {
            setFileName(startupFile.name);
            await applyPdfBytes(startupFile.bytes, [], { resetHistory: true });
            showToast(fmtRef.current(tRef.current.appToastOpenedFile, { name: startupFile.name }));
            return;
          } catch (err) {
            if (isPasswordRequiredError(err)) {
              setLockedFilePrompt({ name: startupFile.name, bytes: startupFile.bytes });
            }
          }
        }
      }

      const demoBytes = await generateDemoPdf();
      await applyPdfBytes(demoBytes, [], { resetHistory: true });
    })().catch((err) => console.error('Startup init error:', err));

    if (window.innerWidth < 860) {
      setIsVaultOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyPdfBytes]);

  // Phase 6: Inspect active page objects whenever in Direct Edit mode
  useEffect(() => {
    if (mode !== 'viewer' || viewerToolMode !== 'direct-edit' || !pdfProxy) {
      setEditElements([]);
      return;
    }
    let cancelled = false;
    setIsLoadingEditElements(true);

    inspectEditablePageElements(pdfProxy, activePageIndex)
      .then((items) => {
        if (!cancelled) setEditElements(items);
      })
      .catch((err) => console.error('Direct edit inspection error:', err))
      .finally(() => {
        if (!cancelled) setIsLoadingEditElements(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, viewerToolMode, pdfProxy, docRevision, activePageIndex, editRefreshCounter]);

  const flushDirectEditsIfDirty = useCallback(async (): Promise<Uint8Array | null> => {
    if (!pdfBytes) return null;
    let working = pdfBytes;

    if (hasPendingElementEdits(editElements)) {
      setIsBusy(true);
      try {
        working = await commitPageEditsToPdf(working, activePageIndex, editElements, {
          vaultFonts,
          defaultUnicodeFontId: fontPrefs.defaultDirectEditFontId,
          autoUnicodeFallback: fontPrefs.autoUnicodeFallback,
        });
        await commitMutation(
          fmt(t.appHistDirectEditPage, { page: activePageIndex + 1 }),
          working,
          placedSignatures,
          undefined,
          activePageIndex
        );
      } finally {
        setIsBusy(false);
      }
    }

    if (formDirty && formFields.length > 0) {
      setIsBusy(true);
      try {
        working = await applyFormFieldsToPdf(working, formFields, false, {
          vaultFonts,
          customFontId: fontPrefs.defaultFormFontId,
          autoUnicodeFallback: fontPrefs.autoUnicodeFallback,
        });
        await commitMutation(
          t.appHistSaveFormValues,
          working,
          placedSignatures,
          undefined,
          activePageIndex
        );
      } finally {
        setIsBusy(false);
      }
    }

    return working;
  }, [
    pdfBytes,
    editElements,
    formDirty,
    formFields,
    activePageIndex,
    commitMutation,
    placedSignatures,
    vaultFonts,
    fontPrefs,
    t,
    fmt,
  ]);

  const handleCommitDirectEditsButton = async () => {
    const res = await flushDirectEditsIfDirty();
    if (res) {
      showToast(fmt(t.appToastAppliedDirectEdits, { page: activePageIndex + 1 }));
    }
  };

  const handleDiscardDirectEdits = () => {
    setEditRefreshCounter((c) => c + 1);
    showToast(t.appToastRevertedDirectEdits);
  };

  // Phase 7: Form commit (Save Fillable vs Flatten)
  const handleCommitFormFields = async (flatten: boolean) => {
    if (!pdfBytes || formFields.length === 0) return;
    setIsBusy(true);
    try {
      const nextBytes = await applyFormFieldsToPdf(pdfBytes, formFields, flatten, {
        vaultFonts,
        customFontId: fontPrefs.defaultFormFontId,
        autoUnicodeFallback: fontPrefs.autoUnicodeFallback,
      });
      await commitMutation(
        flatten ? t.appHistFlattenForms : t.appHistSaveFillableForms,
        nextBytes,
        placedSignatures,
        undefined,
        activePageIndex
      );
      showToast(flatten ? t.appToastFlattenedForms : t.appToastSavedFillableForms);
    } finally {
      setIsBusy(false);
    }
  };

  // Phase 7: Search & Mark Redactions + Burn Permanently
  const handleSearchRedactions = async (
    query: string,
    pattern: RedactionSearchPattern,
    fillColor: '#000000' | '#ffffff',
    overlayLabel: string
  ) => {
    if (!pdfProxy) return;
    setIsBusy(true);
    try {
      const found = await findRedactionMatches(pdfProxy, query, pattern, fillColor, overlayLabel);
      if (found.length === 0) {
        showToast(t.appToastRedactNoMatches);
        return;
      }
      setRedactionZones((prev) => [...prev, ...found]);
      setActivePageIndex(found[0].pageIndex);
      showToast(
        fmt(found.length === 1 ? t.appToastRedactMarkedOne : t.appToastRedactMarkedMany, {
          count: found.length,
        })
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleBurnRedactions = async () => {
    const baseBytes = await flushDirectEditsIfDirty();
    if (!baseBytes || !pdfProxy || redactionZones.length === 0) return;
    setIsBusy(true);
    try {
      const { bytes, scrubbedPages, purgedTokens } = await burnRedactionsPermanently(
        baseBytes,
        pdfProxy,
        redactionZones
      );
      setRedactionZones([]);
      await commitMutation(
        fmt(scrubbedPages === 1 ? t.appHistRedactPagesOne : t.appHistRedactPagesMany, {
          count: scrubbedPages,
        }),
        bytes,
        placedSignatures,
        undefined,
        activePageIndex
      );
      const burnKey =
        scrubbedPages === 1
          ? purgedTokens === 1
            ? t.appToastBurnedRedactions1P1T
            : t.appToastBurnedRedactions1PNT
          : purgedTokens === 1
            ? t.appToastBurnedRedactionsNP1T
            : t.appToastBurnedRedactionsNPNT;
      showToast(fmt(burnKey, { pages: scrubbedPages, tokens: purgedTokens }));
    } finally {
      setIsBusy(false);
    }
  };

  const handleSafePageChange = async (nextPageIdx: number) => {
    if (hasPendingElementEdits(editElements)) {
      await flushDirectEditsIfDirty();
    }
    setActivePageIndex(nextPageIdx);
  };

  const handleSafeModeChange = async (nextMode: WorkspaceMode) => {
    if (hasPendingElementEdits(editElements)) {
      await flushDirectEditsIfDirty();
    }
    setMode(nextMode);
  };

  const handleSafeToolModeChange = async (nextTool: ViewerToolMode) => {
    if (
      viewerToolMode === 'direct-edit' &&
      nextTool !== 'direct-edit' &&
      hasPendingElementEdits(editElements)
    ) {
      await flushDirectEditsIfDirty();
    }
    setViewerToolMode(nextTool);
  };

  const handleUndo = useCallback(async () => {
    if (undoStack.length === 0 || !pdfBytes) return;
    const prevEntry = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [
      ...r,
      { bytes: pdfBytes, placedSignatures, label: prevEntry.label },
    ]);
    await applyPdfBytes(prevEntry.bytes, prevEntry.placedSignatures);
    setSelectedPages([]);
    showToast(fmt(t.appToastUndid, { action: prevEntry.label }));
  }, [undoStack, pdfBytes, placedSignatures, applyPdfBytes, showToast, t, fmt]);

  const handleRedo = useCallback(async () => {
    if (redoStack.length === 0 || !pdfBytes) return;
    const nextEntry = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [
      ...u,
      { bytes: pdfBytes, placedSignatures, label: nextEntry.label },
    ]);
    await applyPdfBytes(nextEntry.bytes, nextEntry.placedSignatures);
    setSelectedPages([]);
    showToast(fmt(t.appToastRedid, { action: nextEntry.label }));
  }, [redoStack, pdfBytes, placedSignatures, applyPdfBytes, showToast, t, fmt]);

  const handleDuplicatePages = useCallback(
    async (indices: number[]) => {
      const baseBytes = await flushDirectEditsIfDirty();
      if (!baseBytes || indices.length === 0) return;
      setIsBusy(true);
      try {
        const { bytes, placedSignatures: updatedPlaced, newSelection } = await duplicatePdfPages(
          baseBytes,
          indices,
          placedSignatures
        );
        await commitMutation(
          fmt(indices.length === 1 ? t.appHistDuplicatePagesOne : t.appHistDuplicatePagesMany, {
            count: indices.length,
          }),
          bytes,
          updatedPlaced,
          newSelection,
          newSelection[0] ?? activePageIndex
        );
        showToast(
          fmt(indices.length === 1 ? t.appToastDuplicatedPagesOne : t.appToastDuplicatedPagesMany, {
            count: indices.length,
          })
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : t.appToastDuplicateFailed);
      } finally {
        setIsBusy(false);
      }
    },
    [flushDirectEditsIfDirty, placedSignatures, commitMutation, activePageIndex, showToast, t, fmt]
  );

  const handleDeletePages = useCallback(
    async (indices: number[]) => {
      const baseBytes = await flushDirectEditsIfDirty();
      if (!baseBytes || indices.length === 0) return;
      setIsBusy(true);
      try {
        const { bytes, placedSignatures: updatedPlaced } = await deletePdfPages(
          baseBytes,
          indices,
          placedSignatures
        );
        await commitMutation(
          fmt(indices.length === 1 ? t.appHistDeletePagesOne : t.appHistDeletePagesMany, {
            count: indices.length,
          }),
          bytes,
          updatedPlaced,
          []
        );
        showToast(
          fmt(indices.length === 1 ? t.appToastDeletedPagesOne : t.appToastDeletedPagesMany, {
            count: indices.length,
          })
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : t.appToastCannotDeleteAllPages);
      } finally {
        setIsBusy(false);
      }
    },
    [flushDirectEditsIfDirty, placedSignatures, commitMutation, showToast, t, fmt]
  );

  const handleRotatePages = useCallback(
    async (indices: number[], degreesDelta: number) => {
      const baseBytes = await flushDirectEditsIfDirty();
      if (!baseBytes || indices.length === 0) return;
      setIsBusy(true);
      try {
        const nextBytes = await rotatePdfPages(baseBytes, indices, degreesDelta);
        await commitMutation(
          fmt(indices.length === 1 ? t.appHistRotatePagesOne : t.appHistRotatePagesMany, {
            count: indices.length,
          }),
          nextBytes,
          placedSignatures
        );
      } finally {
        setIsBusy(false);
      }
    },
    [flushDirectEditsIfDirty, placedSignatures, commitMutation, t, fmt]
  );

  const handleReorderPage = useCallback(
    async (fromIdx: number, toIdx: number) => {
      const baseBytes = await flushDirectEditsIfDirty();
      if (!baseBytes || fromIdx === toIdx) return;
      setIsBusy(true);
      try {
        const { bytes, placedSignatures: updatedPlaced } = await reorderPdfPage(
          baseBytes,
          fromIdx,
          toIdx,
          placedSignatures
        );
        await commitMutation(
          fmt(t.appHistMovePage, { sourcePage: fromIdx + 1, targetPage: toIdx + 1 }),
          bytes,
          updatedPlaced,
          [toIdx],
          toIdx
        );
        showToast(fmt(t.appToastMovedPage, { sourcePage: fromIdx + 1, targetPage: toIdx + 1 }));
      } finally {
        setIsBusy(false);
      }
    },
    [flushDirectEditsIfDirty, placedSignatures, commitMutation, showToast, t, fmt]
  );

  /* ==========================================================================
   * Multi-Tab Document Workspace & Side-by-Side Split View Operations
   * ======================================================================== */
  const openPdfBytesInNewTab = async (
    rawBytes: Uint8Array,
    docName: string,
    opts?: { openInSplitRight?: boolean; switchToMode?: WorkspaceMode }
  ) => {
    await flushDirectEditsIfDirty();

    if (opts?.openInSplitRight) {
      // Probe PDF page count cleanly without replacing the active left tab
      const probeProxy = await openPdfForRendering(rawBytes);
      const probeMetas = await inspectPagesMeta(probeProxy);
      probeProxy.destroy().catch(() => {});
      const newTab = createDocumentTabRecord({
        fileName: docName,
        pdfBytes: rawBytes,
        pageCount: probeMetas.length,
      });
      setOpenTabs((prev) => [...prev, newTab]);
      setSplitTabId(newTab.id);
      setSplitViewOpen(true);
      if (mode === 'canvas' || mode === 'ledger') setMode('viewer');
      showToast(fmt(t.appToastOpenedSplitRight, { name: docName, count: probeMetas.length }));
      return;
    }

    const newId = crypto.randomUUID();
    fileNameRef.current = docName;
    setFileName(docName);
    activeTabIdRef.current = newId;
    setActiveTabId(newId);
    await applyPdfBytes(rawBytes, [], {
      resetHistory: true,
      overrideFileName: docName,
      targetTabId: newId,
      markDirty: false,
    });
    if (opts?.switchToMode) {
      setMode(opts.switchToMode);
    } else if (mode === 'canvas' || mode === 'ledger') {
      setMode('viewer');
    }
  };

  const handleSelectTab = async (targetTabId: string) => {
    if (targetTabId === activeTabId) {
      if (mode === 'canvas' || mode === 'ledger') {
        setMode('viewer');
      }
      return;
    }
    const target = openTabs.find((tb) => tb.id === targetTabId);
    if (!target) return;

    await flushDirectEditsIfDirty();

    setIsBusy(true);
    try {
      activeTabIdRef.current = target.id;
      setActiveTabId(target.id);
      fileNameRef.current = target.fileName;
      setFileName(target.fileName);

      // Restore tab's session stacks & annotations before rendering its PDF
      setUndoStack(target.undoStack);
      setRedoStack(target.redoStack);
      setSelectedPages(target.selectedPages);
      setRedactionZones([]);
      setStickyNotes(target.stickyNotes);
      setMeasurements(target.measurements);
      setCalibrationsByPage(target.calibrationsByPage);
      setStudyHighlights(target.studyHighlights);
      setScanBannerDismissed(false);

      await applyPdfBytes(target.pdfBytes, target.placedSignatures, {
        preserveSessionState: true,
        targetPage: target.activePageIndex,
        overrideFileName: target.fileName,
        targetTabId: target.id,
      });
      if (mode === 'canvas' || mode === 'ledger') {
        setMode('viewer');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleCloseTab = async (closeId: string) => {
    const { nextTabs, nextActiveTabId, nextSplitTabId, closedActive } = closeTabAndResolveNext({
      tabs: openTabs,
      activeTabId,
      closeTabId: closeId,
      splitTabId,
    });
    setSplitTabId(nextSplitTabId);

    if (nextTabs.length === 0) {
      // Always keep at least 1 clean document open
      const blankBytes = await createBlankPdfBytes('Untitled-1.pdf');
      const freshId = crypto.randomUUID();
      setOpenTabs([]);
      activeTabIdRef.current = freshId;
      setActiveTabId(freshId);
      fileNameRef.current = 'Untitled-1.pdf';
      setFileName('Untitled-1.pdf');
      setSplitViewOpen(false);
      await applyPdfBytes(blankBytes, [], {
        resetHistory: true,
        overrideFileName: 'Untitled-1.pdf',
        targetTabId: freshId,
      });
      showToast(t.appToastClosedLastTab);
      return;
    }

    setOpenTabs(nextTabs);
    if (closedActive && nextActiveTabId) {
      const target = nextTabs.find((tb) => tb.id === nextActiveTabId);
      if (target) {
        activeTabIdRef.current = target.id;
        setActiveTabId(target.id);
        fileNameRef.current = target.fileName;
        setFileName(target.fileName);
        setUndoStack(target.undoStack);
        setRedoStack(target.redoStack);
        setSelectedPages(target.selectedPages);
        setStickyNotes(target.stickyNotes);
        setMeasurements(target.measurements);
        setCalibrationsByPage(target.calibrationsByPage);
        setStudyHighlights(target.studyHighlights);
        await applyPdfBytes(target.pdfBytes, target.placedSignatures, {
          preserveSessionState: true,
          targetPage: target.activePageIndex,
          overrideFileName: target.fileName,
          targetTabId: target.id,
        });
      }
    }
  };

  const handleDuplicateTab = async (tabId: string) => {
    await flushDirectEditsIfDirty();
    const src = openTabs.find((tb) => tb.id === tabId);
    const srcBytes = src?.id === activeTabId ? pdfBytes : src?.pdfBytes;
    const srcName = src?.id === activeTabId ? fileName : src?.fileName || 'Document.pdf';
    if (!srcBytes) return;
    const copyName = srcName.replace(/\.pdf$/i, '') + '-copy.pdf';
    await openPdfBytesInNewTab(new Uint8Array(srcBytes), copyName);
    showToast(fmt(t.appToastDuplicatedTab, { name: copyName }));
  };

  const handleCreateBlankTab = async () => {
    const blankCount = openTabs.filter((tb) => /^Untitled-\d+\.pdf$/i.test(tb.fileName)).length + 1;
    const blankName = `Untitled-${blankCount}.pdf`;
    const bytes = await createBlankPdfBytes(blankName);
    await openPdfBytesInNewTab(bytes, blankName);
    showToast(fmt(t.appToastCreatedBlankTab, { name: blankName }));
  };

  const handleReorderTabs = (fromId: string, toId: string) => {
    setOpenTabs((prev) => reorderDocumentTabs(prev, fromId, toId));
  };

  const handleToggleSplitView = () => {
    setSplitViewOpen((wasOpen) => {
      const next = !wasOpen;
      if (next) {
        const other = openTabs.find((tb) => tb.id !== activeTabId);
        setSplitTabId((cur) =>
          cur && cur !== 'same' && openTabs.some((tb) => tb.id === cur && tb.id !== activeTabId)
            ? cur
            : other
              ? other.id
              : 'same'
        );
        if (mode === 'canvas' || mode === 'ledger') {
          setMode('viewer');
        }
        if (window.innerWidth < 1320) {
          setIsVaultOpen(false);
        }
      }
      return next;
    });
  };

  const handleSwapSplitPanes = async () => {
    if (!splitViewOpen) return;
    const resolved = resolveSplitPaneDocument({
      tabs: openTabs,
      activeTabId,
      activePdfBytes: pdfBytes,
      activeFileName: fileName,
      splitTabId,
    });
    if (resolved.isSameDocument || !resolved.resolvedTabId) return;
    const outgoingLeftId = activeTabId;
    await handleSelectTab(resolved.resolvedTabId);
    setSplitTabId(outgoingLeftId);
    showToast(fmt(t.appToastSwappedSplitPrimary, { name: resolved.fileName }));
  };

  const handleCopyPageFromSplitToActive = async (
    sourcePdfBytes: Uint8Array,
    sourcePageIndex: number,
    sourceName: string
  ) => {
    const base = await flushDirectEditsIfDirty();
    if (!base) return;
    setIsBusy(true);
    try {
      const { bytes, insertedAtIndex } = await copyPagesBetweenPdfBytes({
        sourcePdfBytes,
        targetPdfBytes: base,
        sourcePageIndices: [sourcePageIndex],
        insertAfterPageIndex: activePageIndex,
      });
      await commitMutation(
        fmt(t.appHistCopyPageFrom, { page: sourcePageIndex + 1, name: sourceName }),
        bytes,
        placedSignatures,
        [insertedAtIndex],
        insertedAtIndex
      );
      showToast(
        fmt(t.appToastCopiedPageFrom, {
          page: sourcePageIndex + 1,
          source: sourceName,
          target: fileName,
          targetPage: insertedAtIndex + 1,
        })
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.appToastCopyPageFailed);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSplitDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const host = splitHostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      const rel = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitRatioPercent(Math.max(28, Math.min(72, Math.round(rel * 10) / 10)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const tabActionRefs = useRef({ handleSelectTab, handleToggleSplitView });
  tabActionRefs.current = { handleSelectTab, handleToggleSplitView };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsFeatureHubOpen((v) => !v);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && mode !== 'canvas') {
        e.preventDefault();
        setMode('viewer');
        setIsSearchOpen(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && mode !== 'canvas') {
        e.preventDefault();
        setPrintStudioInitialTab('standard');
        setIsPrintStudioOpen(true);
        return;
      }

      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const targets =
          mode === 'overview' && selectedPages.length > 0 ? selectedPages : [activePageIndex];
        handleDuplicatePages(targets);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        tabActionRefs.current.handleToggleSplitView();
      } else if (e.altKey && (e.key === ']' || e.key === '[')) {
        const adj = getAdjacentTabId(openTabs, activeTabId, e.key === ']' ? 1 : -1);
        if (adj) {
          e.preventDefault();
          void tabActionRefs.current.handleSelectTab(adj);
        }
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        mode === 'overview' &&
        selectedPages.length > 0 &&
        selectedPages.length < pagesMeta.length
      ) {
        e.preventDefault();
        handleDeletePages(selectedPages);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleDuplicatePages,
    handleDeletePages,
    mode,
    selectedPages,
    activePageIndex,
    pagesMeta.length,
    openTabs,
    activeTabId,
  ]);

  const loadAnyFilesIntoWorkspace = async (
    fileList: FileList | File[],
    opts?: { openInSplitRight?: boolean }
  ) => {
    const files = Array.from(fileList).filter((f) => isSupportedImportFile(f.name));
    if (files.length === 0) {
      showToast(t.appToastUnsupportedFormat);
      return;
    }

    setIsBusy(true);
    try {
      // Native PDF fast-path (supports opening 1 or multiple PDFs directly as separate tabs!)
      const allPdfs = files.every((f) => getFileExt(f.name) === 'pdf');
      if (allPdfs) {
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          const buf = await f.arrayBuffer();
          const rawBytes = new Uint8Array(buf);
          try {
            await openPdfBytesInNewTab(rawBytes, f.name, {
              openInSplitRight: opts?.openInSplitRight && i === 0,
            });
            if (!opts?.openInSplitRight) {
              showToast(
                fmt(t.appToastOpenedInNewTab, {
                  name: f.name,
                  size: formatBytes(buf.byteLength),
                })
              );
            }
          } catch (err) {
            if (isPasswordRequiredError(err)) {
              setLockedFilePrompt({ name: f.name, bytes: rawBytes });
              return;
            }
            throw err;
          }
        }
        return;
      }

      // Universal X -> PDF conversion (Images, DOCX, PPTX, XLSX, CSV, MD, HTML, TXT, or multi-file!)
      const items = await Promise.all(
        files.map(async (f) => ({
          id: crypto.randomUUID(),
          name: f.name,
          ext: getFileExt(f.name),
          bytes: new Uint8Array(await f.arrayBuffer()),
        }))
      );
      const converted = await convertFilesToPdf(items, {
        pageSize: 'a4-portrait',
        margin: 'standard',
        mergeIntoSinglePdf: true,
        autoOcrImages: false,
        ocrLanguage: 'eng',
      });
      await openPdfBytesInNewTab(converted.bytes, converted.fileName, {
        openInSplitRight: opts?.openInSplitRight,
      });
      showToast(`${converted.summary} (${formatBytes(converted.bytes.byteLength)})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.appToastImportConvertFailed);
    } finally {
      setIsBusy(false);
    }
  };

  // Phase 13: Register Offline Service Worker, PWA Install Prompt, `window.launchQueue` & Android Share Target
  useEffect(() => {
    const cleanup = registerOfflinePwaAndListeners({
      onInstallAvailable: (avail) => setCanInstallPwa(avail),
      onOfflineReady: () => setIsOfflineReady(true),
      onExternalFilesOpened: async (externalFiles) => {
        if (externalFiles.length === 1 && getFileExt(externalFiles[0].name) === 'pdfcanvas') {
          try {
            const text = await externalFiles[0].text();
            const parsed = JSON.parse(text);
            if (parsed && Array.isArray(parsed.items)) {
              await saveSketchBoard({
                ...parsed,
                id: crypto.randomUUID(),
                updatedAt: Date.now(),
              });
              setMode('canvas');
              showToast(
                fmtRef.current(tRef.current.appToastOpenedSketchBoard, {
                  name: externalFiles[0].name,
                })
              );
              return;
            }
          } catch {
            // fallback
          }
        }
        await loadAnyFilesIntoWorkspace(externalFiles);
      },
    });
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAppendFile = async (fileList: FileList | File[]) => {
    const baseBytes = await flushDirectEditsIfDirty();
    if (!baseBytes) return;
    const files = Array.from(fileList).filter((f) => isSupportedImportFile(f.name));
    if (files.length === 0) return;

    setIsBusy(true);
    try {
      let extraPdfBytes: Uint8Array;
      const singleName = files.length === 1 ? files[0].name : null;

      if (files.length === 1 && getFileExt(files[0].name) === 'pdf') {
        extraPdfBytes = new Uint8Array(await files[0].arrayBuffer());
      } else {
        const items = await Promise.all(
          files.map(async (f) => ({
            id: crypto.randomUUID(),
            name: f.name,
            ext: getFileExt(f.name),
            bytes: new Uint8Array(await f.arrayBuffer()),
          }))
        );
        const converted = await convertFilesToPdf(items, {
          pageSize: 'a4-portrait',
          margin: 'standard',
          mergeIntoSinglePdf: true,
          autoOcrImages: false,
          ocrLanguage: 'eng',
        });
        extraPdfBytes = converted.bytes;
      }

      const merged = await appendPdfDocument(baseBytes, extraPdfBytes);
      await commitMutation(
        singleName
          ? fmt(t.appHistAppendFile, { name: singleName })
          : fmt(t.appHistAppendFiles, { count: files.length }),
        merged,
        placedSignatures
      );
      showToast(
        singleName
          ? fmt(t.appToastAppendedFile, { name: singleName })
          : fmt(t.appToastAppendedFiles, { count: files.length })
      );
    } catch {
      showToast(t.appToastMergeFailed);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveNewSignature = async (sig: SavedSignature) => {
    const next = [sig, ...savedSignatures];
    setSavedSignatures(next);
    await persistSignatures(next);
    showToast(fmt(t.appToastSavedSignatureVault, { name: sig.name }));
  };

  const handleImportEncryptedSignatures = async (imported: SavedSignature[]) => {
    const existingIds = new Set(savedSignatures.map((s) => s.id));
    const merged = [
      ...imported.filter((s) => !existingIds.has(s.id)),
      ...savedSignatures,
    ];
    setSavedSignatures(merged);
    await persistSignatures(merged);
    showToast(
      fmt(imported.length === 1 ? t.appToastSyncedSignaturesOne : t.appToastSyncedSignaturesMany, {
        count: imported.length,
      })
    );
  };

  const handleDeleteSavedSignature = async (id: string) => {
    const next = savedSignatures.filter((s) => s.id !== id);
    setSavedSignatures(next);
    await persistSignatures(next);
  };

  useEffect(() => {
    computeDocumentBindingHash(pdfBytes)
      .then((h) => setActiveDocHash(h))
      .catch(() => setActiveDocHash('00000000'));
  }, [pdfBytes]);

  const handlePlaceSignature = async (sig: SavedSignature) => {
    const baseBytes = await flushDirectEditsIfDirty();
    const targetPage =
      mode === 'overview' && selectedPages.length > 0 ? selectedPages[0] : activePageIndex;
    const meta = pagesMeta[targetPage] || { width: 595, height: 842 };
    const pageAspect = meta.width / Math.max(1, meta.height);

    const docHash = activeDocHash !== '00000000' ? activeDocHash : await computeDocumentBindingHash(baseBytes);
    let finalDataUrl = sig.dataUrl;
    let effectiveAspect = sig.aspectRatio;
    const appliedConfig = { ...antiCopyConfig };

    if (appliedConfig.enabled && appliedConfig.preset !== 'none') {
      try {
        const protectedRes = await renderAntiCopyProtectedSignature({
          rawSignatureDataUrl: sig.dataUrl,
          config: appliedConfig,
          fileName,
          docHashHex: docHash,
        });
        finalDataUrl = protectedRes.dataUrl;
        effectiveAspect = protectedRes.aspectRatio;
      } catch (err) {
        console.warn('Anti-copy watermark render fallback:', err);
      }
    }

    const widthPercent = 30;
    const heightPercent = Math.min(
      36,
      Math.max(6, (widthPercent * pageAspect) / Math.max(0.3, effectiveAspect))
    );

    const newPlaced: PlacedSignature = {
      id: crypto.randomUUID(),
      pageIndex: targetPage,
      signatureId: sig.id,
      dataUrl: finalDataUrl,
      rawDataUrl: sig.dataUrl,
      antiCopyConfig: appliedConfig,
      docBindingHash: docHash,
      xPercent: 14,
      yPercent: 56,
      widthPercent,
      heightPercent,
    };

    if (baseBytes) {
      setUndoStack((u) => [
        ...u.slice(-24),
        {
          bytes: baseBytes,
          placedSignatures,
          label: fmt(t.appHistPlaceSignature, { name: sig.name }),
        },
      ]);
      setRedoStack([]);
    }
    setPlacedSignatures((prev) => [...prev, newPlaced]);
    setActivePageIndex(targetPage);
    setViewerToolMode('browse');
    setMode('viewer');
    if (window.innerWidth < 860) {
      setIsVaultOpen(false);
    }
    showToast(
      appliedConfig.enabled
        ? fmt(t.appToastPlacedProtectedSig, {
            name: sig.name,
            hash: docHash,
            page: targetPage + 1,
          })
        : fmt(t.appToastPlacedSig, { name: sig.name, page: targetPage + 1 })
    );
  };

  const handleCyclePlacedSignatureShield = async (placedId: string) => {
    const target = placedSignatures.find((p) => p.id === placedId);
    if (!target || !target.rawDataUrl) return;
    const order = ['none', 'subtle-notary', 'banknote-guilloche', 'forensic-shield'] as const;
    const curPreset = target.antiCopyConfig?.enabled ? target.antiCopyConfig.preset : 'none';
    const nextPreset = order[(order.indexOf(curPreset) + 1) % order.length];
    const nextConfig = createPresetAntiCopyConfig(nextPreset, {
      purposeNote: target.antiCopyConfig?.purposeNote ?? antiCopyConfig.purposeNote,
      fuseIntoPageRasterOnFlatten:
        target.antiCopyConfig?.fuseIntoPageRasterOnFlatten ??
        antiCopyConfig.fuseIntoPageRasterOnFlatten,
    });
    const docHash = target.docBindingHash || activeDocHash;

    const rendered = await renderAntiCopyProtectedSignature({
      rawSignatureDataUrl: target.rawDataUrl,
      config: nextConfig,
      fileName,
      docHashHex: docHash,
    });

    const meta = pagesMeta[target.pageIndex] || { width: 595, height: 842 };
    const pageAspect = meta.width / Math.max(1, meta.height);
    const nextHeight = Math.min(
      36,
      Math.max(5.5, (target.widthPercent * pageAspect) / Math.max(0.3, rendered.aspectRatio))
    );

    setPlacedSignatures((prev) =>
      prev.map((item) =>
        item.id === placedId
          ? {
              ...item,
              dataUrl: rendered.dataUrl,
              antiCopyConfig: nextConfig,
              heightPercent: nextHeight,
            }
          : item
      )
    );
    if (nextPreset === 'none') {
      showToast(t.appToastShieldOff);
    } else {
      const presetLabel =
        nextPreset === 'subtle-notary'
          ? t.appShieldPresetNotary
          : nextPreset === 'banknote-guilloche'
            ? t.appShieldPresetGuilloche
            : t.appShieldPresetForensic;
      showToast(fmt(t.appToastShieldSwitched, { preset: presetLabel, hash: docHash }));
    }
  };

  const handleFlattenSingle = async (placedId: string) => {
    const baseBytes = await flushDirectEditsIfDirty();
    if (!baseBytes) return;
    const target = placedSignatures.find((p) => p.id === placedId);
    if (!target) return;
    setIsBusy(true);
    try {
      const nextBytes = await flattenSignaturesIntoPdf(baseBytes, [target], {
        pdfProxy,
        fileName,
      });
      const remaining = placedSignatures.filter((p) => p.id !== placedId);
      await commitMutation(t.appHistFlattenSignature, nextBytes, remaining);
      showToast(
        target.antiCopyConfig?.enabled && target.antiCopyConfig.fuseIntoPageRasterOnFlatten
          ? t.appToastSigFusedProtected
          : t.appToastSigFlattened
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleFlattenAll = async () => {
    const baseBytes = await flushDirectEditsIfDirty();
    if (!baseBytes || placedSignatures.length === 0) return;
    setIsBusy(true);
    try {
      const nextBytes = await flattenSignaturesIntoPdf(baseBytes, placedSignatures, {
        pdfProxy,
        fileName,
      });
      await commitMutation(t.appHistFlattenAllSignatures, nextBytes, []);
      showToast(t.appToastAllSigsFlattened);
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenCompressionStudio = async () => {
    const baseBytes = await flushDirectEditsIfDirty();
    if (!baseBytes) return;
    setIsBusy(true);
    try {
      const prepared =
        placedSignatures.length > 0
          ? await flattenSignaturesIntoPdf(baseBytes, placedSignatures, { pdfProxy, fileName })
          : baseBytes;
      setCompressInputBytes(prepared);
      setIsCompressOpen(true);
    } finally {
      setIsBusy(false);
    }
  };

  const handleApplyCompressedResult = async (result: CompressionResult, presetLabel: string) => {
    await commitMutation(fmt(t.appHistCompressPdf, { preset: presetLabel }), result.bytes, []);
    const delta = result.originalSize - result.compressedSize;
    if (delta > 0) {
      const pct = ((delta / result.originalSize) * 100).toFixed(1);
      showToast(
        fmt(t.appToastCompressedDelta, {
          preset: presetLabel,
          before: formatBytes(result.originalSize),
          after: formatBytes(result.compressedSize),
          pct,
        })
      );
    } else {
      showToast(
        fmt(t.appToastCompressedOptimized, { size: formatBytes(result.compressedSize) })
      );
    }
  };

  const handleApplyOcrResult = async (
    nextBytes: Uint8Array,
    embedMode: OcrEmbedMode,
    pageCount: number,
    summary?: string
  ) => {
    const modeLabel =
      embedMode === 'searchable-invisible' ? t.appOcrModeSearchable : t.appOcrModeEditable;
    const commitLabel =
      summary ||
      fmt(pageCount === 1 ? t.appHistOcrPagesOne : t.appHistOcrPagesMany, {
        mode: modeLabel,
        count: pageCount,
      });
    await commitMutation(commitLabel, nextBytes, placedSignatures);
    showToast(
      summary
        ? fmt(t.appToastAppliedSummary, { summary })
        : fmt(pageCount === 1 ? t.appToastOcrEmbeddedOne : t.appToastOcrEmbeddedMany, {
            mode: modeLabel,
            count: pageCount,
          })
    );
  };

  const handleExportPdf = async () => {
    const baseBytes = await flushDirectEditsIfDirty();
    if (!baseBytes) return;
    setIsBusy(true);
    try {
      const finalBytes =
        placedSignatures.length > 0
          ? await flattenSignaturesIntoPdf(baseBytes, placedSignatures, { pdfProxy, fileName })
          : baseBytes;

      const blob = new Blob([new Uint8Array(finalBytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const outName = fileName.replace(/\.pdf$/i, '') + '-edited.pdf';
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(fmt(t.appToastExportedPdf, { name: outName, size: formatBytes(finalBytes.byteLength) }));
    } finally {
      setIsBusy(false);
    }
  };

  const defaultCompressPreviewIdx =
    fileName === 'Service-Agreement-Demo.pdf' && activePageIndex === 0 && pagesMeta.length > 1
      ? 1
      : activePageIndex;

  const detectedScannedPages = scanStatuses.filter((s) => s.classification === 'scanned');
  const activeFormCount = formFields.filter((f) => !f.isDeleted).length;

  const handleFeatureHubAction = async (action: FeatureHubActionId) => {
    switch (action) {
      case 'overview':
        handleSafeModeChange('overview');
        break;
      case 'viewer':
        handleSafeToolModeChange('browse');
        handleSafeModeChange('viewer');
        break;
      case 'direct-edit':
        handleSafeToolModeChange('direct-edit');
        setMode('viewer');
        break;
      case 'forms':
        handleSafeToolModeChange('forms');
        setMode('viewer');
        break;
      case 'redact':
        handleSafeToolModeChange('redact');
        setMode('viewer');
        break;
      case 'search':
        setMode('viewer');
        setIsSearchOpen(true);
        break;
      case 'split-view':
        handleToggleSplitView();
        break;
      case 'font-vault':
        setIsFontVaultOpen(true);
        break;
      case 'scan':
        setIsScannerOpen(true);
        break;
      case 'ocr':
        await flushDirectEditsIfDirty();
        setIsOcrOpen(true);
        break;
      case 'upscale':
        await flushDirectEditsIfDirty();
        setIsUpscalerOpen(true);
        break;
      case 'archival':
        await flushDirectEditsIfDirty();
        setArchivalTab('attachments');
        setIsArchivalOpen(true);
        break;
      case 'convert':
        await flushDirectEditsIfDirty();
        setIsConvertOpen(true);
        break;
      case 'templates':
        await flushDirectEditsIfDirty();
        setIsTemplatesOpen(true);
        break;
      case 'merge':
        appendInputRef.current?.click();
        break;
      case 'canvas':
        handleSafeModeChange('canvas');
        break;
      case 'measure':
        await flushDirectEditsIfDirty();
        handleSafeToolModeChange('measure');
        setMode('viewer');
        break;
      case 'sign-vault':
        setIsVaultOpen((v) => !v);
        break;
      case 'security':
        await flushDirectEditsIfDirty();
        setSecurityInitialTab('protect');
        setIsSecurityOpen(true);
        break;
      case 'qr':
        await flushDirectEditsIfDirty();
        setIsQrOpen(true);
        break;
      case 'stamps':
        setIsDynamicStampOpen(true);
        break;
      case 'diff':
        await flushDirectEditsIfDirty();
        setIsCompareOpen(true);
        break;
      case 'print':
        await flushDirectEditsIfDirty();
        setPrintStudioInitialTab('standard');
        setIsPrintStudioOpen(true);
        break;
      case 'prepress-export':
        await flushDirectEditsIfDirty();
        setIsPrepressExportOpen(true);
        break;
      case 'layout':
        await flushDirectEditsIfDirty();
        setLayoutInitialTab(selectedPages.length > 0 ? 'split' : 'numbering');
        setIsLayoutOpen(true);
        break;
      case 'compress':
        handleOpenCompressionStudio();
        break;
      case 'doc-ai':
        await flushDirectEditsIfDirty();
        setDocIntelTab('brief');
        setIsDocIntelOpen(true);
        break;
      case 'study':
        await flushDirectEditsIfDirty();
        setIsStudyExportOpen(true);
        break;
      case 'ledger':
        handleSafeModeChange('ledger');
        break;
      case 'batch':
        setIsBatchOpen(true);
        break;
    }
  };

  return (
    <div
      className="app-shell"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files?.length) {
          e.preventDefault();
          setIsDraggingFile(false);
          loadAnyFilesIntoWorkspace(e.dataTransfer.files);
        }
      }}
    >
      <input
        ref={openInputRef}
        type="file"
        accept={SUPPORTED_X_TO_PDF_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) loadAnyFilesIntoWorkspace(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={splitOpenInputRef}
        type="file"
        accept={SUPPORTED_X_TO_PDF_ACCEPT}
        hidden
        onChange={(e) => {
          if (e.target.files?.length) {
            void loadAnyFilesIntoWorkspace(e.target.files, { openInSplitRight: true });
          }
          e.target.value = '';
        }}
      />
      <input
        ref={appendInputRef}
        type="file"
        accept={SUPPORTED_X_TO_PDF_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) handleAppendFile(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Row 1 — Merged Title, Open Document Tabs & Global Actions */}
      <header className="calm-title-tab-bar">
        <button
          type="button"
          className="calm-brand-mark"
          onClick={() => handleSafeModeChange('overview')}
          title={`pullMyDesk · ${getPlatformLabel()}${isOfflineReady ? ` · ${t.appTaglineOffline}` : ''}`}
          aria-label="pullMyDesk"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path stroke="none" d="M0 0h24v24H0z" fill="none" />
            <path d="M17 22h-10a3 3 0 0 1 -3 -3v-14a3 3 0 0 1 3 -3h6v5a2 2 0 0 0 2 2h5v10a3 3 0 0 1 -3 3zm-2 -19.414l4.414 4.414h-4.414v-4.414zm-6 9.414h-1a1 1 0 0 0 -1 1v3a1 1 0 0 0 1 1h1a1 1 0 0 0 1 -1v-3a1 1 0 0 0 -1 -1zm4 4v-3a1 1 0 0 0 -2 0v3a1 1 0 0 0 2 0zm3 -4h-1a1 1 0 0 0 -1 1v3a1 1 0 0 0 1 1h1a1 1 0 0 0 1 -1v-3a1 1 0 0 0 -1 -1z" />
          </svg>
        </button>

        <div className="calm-tabs-region">
          {openTabs.length > 0 ? (
            <DocumentTabBar
              embedded
              hideRightControls
              tabs={openTabs}
              activeTabId={activeTabId}
              splitViewOpen={splitViewOpen}
              canSwapPanes={
                splitViewOpen && splitTabId !== 'same' && splitTabId !== activeTabId
              }
              onSelectTab={(id) => void handleSelectTab(id)}
              onCloseTab={(id) => void handleCloseTab(id)}
              onDuplicateTab={(id) => void handleDuplicateTab(id)}
              onReorderTabs={handleReorderTabs}
              onOpenNewTabClick={() => openInputRef.current?.click()}
              onCreateBlankTab={() => void handleCreateBlankTab()}
              onOpenTemplateStudio={() => setIsTemplatesOpen(true)}
              onToggleSplitView={handleToggleSplitView}
              onSwapSplitPanes={() => void handleSwapSplitPanes()}
              onDropFilesIntoNewTabs={(files) => void loadAnyFilesIntoWorkspace(files)}
            />
          ) : (
            <span className="calm-fallback-doc-title" title={fileName}>
              {fileName}
            </span>
          )}
        </div>

        <div className="calm-title-actions">
          {verifiedSignatures.length > 0 && (() => {
            const anyTampered = verifiedSignatures.some(
              (s) =>
                s.verificationStatus === 'tampered' || s.verificationStatus === 'unparseable'
            );
            const anyModified = verifiedSignatures.some(
              (s) => s.verificationStatus === 'valid-with-incremental-updates'
            );
            const anyQesOrGov = verifiedSignatures.some(
              (s) =>
                s.verificationStatus === 'valid' &&
                (s.trustStatus === 'qes-qualified' || s.trustStatus === 'gov-ca-verified')
            );
            return (
              <button
                type="button"
                className={`verified-doc-pill ${
                  anyTampered ? 'tampered' : anyModified ? 'modified' : ''
                }`}
                onClick={() => {
                  setSecurityInitialTab('certificates');
                  setIsSecurityOpen(true);
                }}
                title={
                  anyTampered
                    ? t.appSigTooltipTampered
                    : anyModified
                      ? t.appSigTooltipModified
                      : anyQesOrGov
                        ? t.appSigTooltipQesGov
                        : t.appSigTooltipVerified
                }
              >
                <ShieldCheck size={12} />
                <span>
                  {anyTampered
                    ? `${t.sigInvalid} (${verifiedSignatures.length})`
                    : anyModified
                      ? `${t.sigModified} (${verifiedSignatures.length})`
                      : anyQesOrGov
                        ? `${t.appSigQesGovPrefix} ${t.sigVerified} (${verifiedSignatures.length})`
                        : `${t.sigVerified} (${verifiedSignatures.length})`}
                </span>
              </button>
            );
          })()}

          {mode !== 'canvas' && mode !== 'ledger' && (
            <>
              {splitViewOpen && splitTabId !== 'same' && splitTabId !== activeTabId && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon hide-sm"
                  onClick={() => void handleSwapSplitPanes()}
                  title={t.splitSwapPanes}
                  aria-label={t.splitSwapPanes}
                >
                  <ArrowLeftRight size={14} />
                </button>
              )}
              <button
                type="button"
                className={`calm-header-pill hide-sm ${splitViewOpen ? 'active' : ''}`}
                onClick={handleToggleSplitView}
                title={splitViewOpen ? t.appSplitCloseShortcutTitle : t.appSplitOpenShortcutTitle}
              >
                <Columns2 size={14} />
                <span className="hide-lg">
                  {splitViewOpen ? t.splitCloseBtn : t.splitViewBtn}
                </span>
              </button>
            </>
          )}

          {/* Unified Feature Hub Launcher (Ctrl+K) */}
          <button
            type="button"
            className="all-tools-hub-btn"
            onClick={() => setIsFeatureHubOpen(true)}
            title={`${t.hubTitle} (${t.allFeaturesShortcut})`}
          >
            <LayoutGrid size={14} />
            <span>{t.allFeaturesBtn}</span>
            <kbd className="all-tools-kbd hide-lg">{t.allFeaturesShortcut}</kbd>
          </button>

          <div className="calm-save-split">
            <button
              type="button"
              className="btn btn-primary btn-sm calm-save-main"
              disabled={!pdfBytes || isBusy}
              onClick={handleExportPdf}
              title={t.btnSave}
            >
              <Download size={14} />
              <span>{t.btnSave}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm calm-save-caret"
              disabled={!pdfBytes || isBusy}
              onClick={async () => {
                await flushDirectEditsIfDirty();
                setIsPrepressExportOpen(true);
              }}
              title={t.btnSaveOptionsTitle}
              aria-label={t.btnSaveOptionsTitle}
            >
              <ChevronDown size={13} />
            </button>
          </div>

          {/* Compact Settings Popover (Theme, Language, Font Vault, OCR Packs, Install) */}
          <div className="calm-settings-anchor" ref={settingsMenuRef}>
            <button
              type="button"
              className={`btn btn-ghost btn-icon calm-settings-trigger ${
                isSettingsOpen ? 'active-toggle' : ''
              }`}
              onClick={() => setIsSettingsOpen((v) => !v)}
              title={t.btnSettings}
              aria-label={t.btnSettings}
              aria-expanded={isSettingsOpen}
            >
              <Settings size={15} />
            </button>

            {isSettingsOpen && (
              <div className="calm-popover-menu calm-settings-popover" role="dialog" aria-label={t.settingsTitle}>
                <div className="calm-popover-section">
                  <span className="calm-popover-label">{t.settingsAppearance}</span>
                  <div className="calm-segmented-row">
                    <button
                      type="button"
                      className={`calm-seg-btn ${theme === 'light' ? 'active' : ''}`}
                      onClick={() => {
                        if (theme !== 'light') toggleTheme();
                      }}
                    >
                      <Sun size={13} />
                      <span>{t.themeLight}</span>
                    </button>
                    <button
                      type="button"
                      className={`calm-seg-btn ${theme === 'dark' ? 'active' : ''}`}
                      onClick={() => {
                        if (theme !== 'dark') toggleTheme();
                      }}
                    >
                      <Moon size={13} />
                      <span>{t.themeDark}</span>
                    </button>
                  </div>
                </div>

                <div className="calm-popover-section">
                  <span className="calm-popover-label">{t.settingsLanguage}</span>
                  <div className="calm-segmented-row">
                    {(Object.keys(LOCALE_META) as AppLocale[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        className={`calm-seg-btn ${locale === code ? 'active' : ''}`}
                        onClick={() => setLocale(code)}
                        title={LOCALE_META[code].nativeName}
                      >
                        <span>{LOCALE_META[code].shortLabel}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="calm-popover-divider" />

                <div className="calm-popover-section">
                  <span className="calm-popover-label">{t.settingsResources}</span>
                  <button
                    type="button"
                    className="calm-popover-item"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      setIsFontVaultOpen(true);
                    }}
                  >
                    <FileType size={14} />
                    <span className="calm-popover-item-text">{t.featFontVaultTitle}</span>
                    {vaultFonts.length > 0 && <span className="mini-badge">{vaultFonts.length}</span>}
                  </button>
                  <button
                    type="button"
                    className="calm-popover-item"
                    onClick={async () => {
                      setIsSettingsOpen(false);
                      await flushDirectEditsIfDirty();
                      setIsOcrOpen(true);
                    }}
                  >
                    <ScanText size={14} />
                    <span className="calm-popover-item-text">{t.settingsOcrPacks}</span>
                  </button>
                  <button
                    type="button"
                    className="calm-popover-item"
                    onClick={() => {
                      setIsSettingsOpen(false);
                      setIsNoticesOpen(true);
                    }}
                  >
                    <Scale size={14} />
                    <span className="calm-popover-item-text">{t.settingsLicenses}</span>
                  </button>
                  {canInstallPwa && (
                    <button
                      type="button"
                      className="calm-popover-item"
                      onClick={async () => {
                        setIsSettingsOpen(false);
                        const installed = await promptInstallPwa();
                        if (installed) {
                          setCanInstallPwa(false);
                          showToast(t.appToastPwaInstalled);
                        }
                      }}
                    >
                      <Download size={14} />
                      <span className="calm-popover-item-text">{t.btnInstallApp}</span>
                    </button>
                  )}
                </div>

                <div className="calm-popover-footer">
                  <span>
                    {getPlatformLabel()}
                    {isOfflineReady ? ` · ${t.appTaglineOffline}` : ''}
                  </span>
                  {pdfBytes && <span className="size-pill">{formatBytes(pdfBytes.byteLength)}</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Row 2 — Unified Calm Workspace Switcher & Essential Document Actions */}
      <div className="calm-workspace-bar">
        <div className="calm-workspace-switcher" role="tablist" aria-label={t.appAriaWorkspace}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'overview'}
            className={`mode-btn ${mode === 'overview' ? 'active' : ''}`}
            onClick={() => handleSafeModeChange('overview')}
          >
            <LayoutGrid size={14} />
            <span>{t.workspacePages}</span>
            <span className="count-chip">{pagesMeta.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'viewer'}
            className={`mode-btn ${mode === 'viewer' ? 'active' : ''}`}
            onClick={() => handleSafeModeChange('viewer')}
          >
            <FileText size={14} />
            <span>{t.workspaceDocument}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'canvas'}
            className={`mode-btn ${mode === 'canvas' ? 'active' : ''}`}
            onClick={() => handleSafeModeChange('canvas')}
            title={t.featCanvasDesc}
          >
            <Spline size={14} />
            <span>{t.modeCanvas}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'ledger'}
            className={`mode-btn ${mode === 'ledger' ? 'active' : ''}`}
            onClick={() => handleSafeModeChange('ledger')}
            title={t.featLedgerDesc}
          >
            <Database size={14} />
            <span>{t.modeLedger}</span>
          </button>
        </div>

        <div className="calm-workspace-right">
          {mode !== 'canvas' && mode !== 'ledger' && detectedScannedPages.length > 0 && !scanBannerDismissed && (
            <div className="ocr-compact-pill" title={`${detectedScannedPages.length} ${detectedScannedPages.length > 1 ? t.scanBannerPlural : t.scanBannerSingular} (${t.thumbPageLabel} ${detectedScannedPages.map((p) => p.pageNumber).join(', ')}) ${t.scanBannerNoText}`}>
              <button
                type="button"
                className="ocr-compact-launch"
                onClick={async () => {
                  await flushDirectEditsIfDirty();
                  setActivePageIndex(detectedScannedPages[0].pageIndex);
                  setIsOcrOpen(true);
                }}
              >
                <ScanText size={13} />
                <span>
                  {t.ocrCompactLabel} · {detectedScannedPages.length}{' '}
                  {detectedScannedPages.length > 1 ? t.scanBannerPlural : t.scanBannerSingular}
                </span>
              </button>
              <button
                type="button"
                className="ocr-compact-dismiss"
                onClick={() => setScanBannerDismissed(true)}
                title={t.appDismissScanNotice}
                aria-label={t.appDismissScanNotice}
              >
                <X size={12} />
              </button>
            </div>
          )}

          {mode !== 'canvas' && mode !== 'ledger' && (
            <>
              <div className="undo-redo-pill hide-xs">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  title={t.btnUndo}
                >
                  <Undo2 size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  title={t.btnRedo}
                >
                  <Redo2 size={14} />
                </button>
              </div>

              <button
                type="button"
                className="btn btn-ghost btn-sm hide-sm"
                disabled={!pdfBytes || isBusy}
                onClick={async () => {
                  await flushDirectEditsIfDirty();
                  setPrintStudioInitialTab('standard');
                  setIsPrintStudioOpen(true);
                }}
                title={t.appPrintShortcutTitle}
              >
                <Printer size={14} />
                <span className="hide-compact">{t.btnPrint}</span>
              </button>

              <button
                type="button"
                className={`btn btn-ghost btn-sm ${isVaultOpen ? 'active-toggle' : ''}`}
                onClick={() => setIsVaultOpen((v) => !v)}
                title={t.featSignVaultDesc}
              >
                <PenTool size={14} />
                <span>{t.btnSign}</span>
                {savedSignatures.length > 0 && (
                  <span className="mini-badge">{savedSignatures.length}</span>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      <main className="workspace-body">
        <div ref={splitHostRef} className="split-workspace-host">
          <section
            className="primary-stage"
            style={
              splitViewOpen && mode !== 'canvas' && mode !== 'ledger'
                ? { flex: `0 0 ${splitRatioPercent}%` }
                : undefined
            }
          >
          <WorkspaceErrorBoundary
            key={mode}
            areaName={
              mode === 'ledger'
                ? t.appAreaLedger
                : mode === 'canvas'
                ? t.featCanvasTitle
                : mode === 'overview'
                ? t.featOverviewTitle
                : t.appAreaViewer
            }
            onResetHome={mode !== 'overview' ? () => setMode('overview') : undefined}
          >
            <Suspense
              fallback={
                <StudioSuspenseFallback
                  label={
                    mode === 'ledger'
                      ? t.appLoadingLedger
                      : mode === 'canvas'
                      ? t.appLoadingCanvas
                      : t.appLoadingWorkspace
                  }
                />
              }
            >
              {mode === 'ledger' ? (
            <LedgerStudioWorkspace
              activePdfBytes={pdfBytes}
              activePdfFileName={fileName}
              onOpenPdfInViewer={async (linkedBytes, linkedName) => {
                await openPdfBytesInNewTab(linkedBytes, linkedName, { switchToMode: 'viewer' });
                setViewerToolMode('browse');
                setActivePageIndex(0);
                showToast(fmt(t.appToastOpenedLinkedPdf, { name: linkedName }));
              }}
              onToast={showToast}
            />
          ) : mode === 'canvas' ? (
            <SketchCanvasStudio
              activePdfProxy={pdfProxy}
              activePdfFileName={fileName}
              selectedPdfPages={selectedPages}
              pendingPrintoutRequest={pendingPrintoutRequest}
              onConsumePrintoutRequest={() => setPendingPrintoutRequest(null)}
              pendingPdfExcerpt={pendingPdfExcerpt}
              onConsumePendingPdfExcerpt={() => setPendingPdfExcerpt(null)}
              onJumpToPdfExcerpt={(meta) => {
                setMode('viewer');
                setViewerToolMode('browse');
                setActivePageIndex(Math.max(0, Math.min(Math.max(0, pagesMeta.length - 1), meta.pageIndex)));
                setExcerptFocusHighlight(meta);
                showToast(fmt(t.appToastJumpedCitation, { page: meta.pageNumber }));
                window.setTimeout(() => {
                  setExcerptFocusHighlight((cur) => (cur === meta ? null : cur));
                }, 5500);
              }}
              onOpenExportedPdfInEditor={async (exportedBytes, exportedName) => {
                await openPdfBytesInNewTab(exportedBytes, exportedName, { switchToMode: 'viewer' });
                setViewerToolMode('browse');
                showToast(
                  fmt(t.appToastOpenedLayoutPdf, {
                    name: exportedName,
                    size: formatBytes(exportedBytes.byteLength),
                  })
                );
              }}
              onSendExportedPdfToPrepress={async (exportedBytes, exportedName) => {
                await openPdfBytesInNewTab(exportedBytes, exportedName, { switchToMode: 'viewer' });
                setViewerToolMode('browse');
                setIsPrepressExportOpen(true);
                showToast(fmt(t.appToastLoadedPrepress, { name: exportedName }));
              }}
              onTileBoardInPrintStudio={async (posterBytes, posterName) => {
                setFileName(posterName);
                await applyPdfBytes(posterBytes, [], { resetHistory: true });
                setMode('overview');
                setPrintStudioInitialTab('poster');
                setIsPrintStudioOpen(true);
                showToast(fmt(t.appToastLoadedPosterSplitter, { name: posterName }));
              }}
              onToast={showToast}
            />
          ) : mode === 'overview' ? (
            <PageOverviewGrid
              pdfProxy={pdfProxy}
              docRevision={docRevision}
              pagesMeta={pagesMeta}
              scanStatuses={scanStatuses}
              selectedPages={selectedPages}
              activePageIndex={activePageIndex}
              placedSignatures={placedSignatures}
              onSelectPages={setSelectedPages}
              onOpenPageInViewer={(idx) => {
                setActivePageIndex(idx);
                setMode('viewer');
              }}
              onDuplicatePages={handleDuplicatePages}
              onDeletePages={handleDeletePages}
              onRotatePages={handleRotatePages}
              onReorderPage={handleReorderPage}
              onAppendPdfClick={() => appendInputRef.current?.click()}
              onOpenOcrForPage={(idx) => {
                setActivePageIndex(idx);
                setIsOcrOpen(true);
              }}
              onOpenPageLayoutTool={async (targetTab) => {
                await flushDirectEditsIfDirty();
                setLayoutInitialTab(targetTab);
                setIsLayoutOpen(true);
              }}
              onSendPrintoutToCanvas={async () => {
                await flushDirectEditsIfDirty();
                setPendingPrintoutRequest({
                  id: crypto.randomUUID(),
                  arrangement: 'horizontal',
                });
                setMode('canvas');
              }}
              onOpenUpscalerClick={async () => {
                await flushDirectEditsIfDirty();
                setIsUpscalerOpen(true);
              }}
            />
          ) : (
            <PdfSingleViewer
              pdfProxy={pdfProxy}
              pdfBytes={pdfBytes}
              docRevision={docRevision}
              pagesMeta={pagesMeta}
              scanStatuses={scanStatuses}
              activePageIndex={activePageIndex}
              toolMode={viewerToolMode}
              onChangeToolMode={handleSafeToolModeChange}
              editElements={editElements}
              isLoadingEditElements={isLoadingEditElements}
              onChangeEditElements={setEditElements}
              onCommitDirectEdits={handleCommitDirectEditsButton}
              onDiscardDirectEdits={handleDiscardDirectEdits}
              formFields={formFields}
              onChangeFormFields={(next) => {
                setFormFields(next);
                setFormDirty(true);
              }}
              onCommitFormFields={handleCommitFormFields}
              redactionZones={redactionZones}
              onChangeRedactionZones={setRedactionZones}
              onSearchRedactions={handleSearchRedactions}
              onBurnRedactions={handleBurnRedactions}
              placedSignatures={placedSignatures}
              onChangePage={handleSafePageChange}
              onUpdatePlacedSignature={(id, patch) =>
                setPlacedSignatures((prev) =>
                  prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
                )
              }
              onCyclePlacedSignatureShield={handleCyclePlacedSignatureShield}
              onRemovePlacedSignature={(id) =>
                setPlacedSignatures((prev) => prev.filter((item) => item.id !== id))
              }
              onFlattenSignature={handleFlattenSingle}
              onDuplicateCurrentPage={() => handleDuplicatePages([activePageIndex])}
              onDeleteCurrentPage={() => handleDeletePages([activePageIndex])}
              onSwitchToOverview={() => handleSafeModeChange('overview')}
              onOpenOcrModal={async () => {
                await flushDirectEditsIfDirty();
                setIsOcrOpen(true);
              }}
              readingTheme={readingTheme}
              onChangeReadingTheme={setReadingTheme}
              isSearchOpen={isSearchOpen}
              onToggleSearch={setIsSearchOpen}
              bookmarks={bookmarks}
              bookmarksDirty={bookmarksDirty}
              onChangeBookmarks={(next) => {
                setBookmarks(next);
                setBookmarksDirty(true);
              }}
              onSaveBookmarksToPdf={async () => {
                const base = await flushDirectEditsIfDirty();
                if (!base) return;
                setIsBusy(true);
                try {
                  const nextBytes = await writePdfBookmarksToBytes(base, bookmarks);
                  setBookmarksDirty(false);
                  await commitMutation(
                    fmt(
                      bookmarks.length === 1
                        ? t.appHistSaveBookmarksOne
                        : t.appHistSaveBookmarksMany,
                      { count: bookmarks.length }
                    ),
                    nextBytes,
                    placedSignatures,
                    undefined,
                    activePageIndex
                  );
                  showToast(
                    fmt(
                      bookmarks.length === 1
                        ? t.appToastSavedBookmarksOne
                        : t.appToastSavedBookmarksMany,
                      { count: bookmarks.length }
                    )
                  );
                } finally {
                  setIsBusy(false);
                }
              }}
              stickyNotes={stickyNotes}
              onChangeStickyNotes={setStickyNotes}
              onBurnStickyNotesToPdf={async () => {
                const base = await flushDirectEditsIfDirty();
                if (!base || stickyNotes.length === 0) return;
                setIsBusy(true);
                try {
                  const nextBytes = await burnStickyNotesIntoPdf(base, stickyNotes);
                  const count = stickyNotes.length;
                  setStickyNotes([]);
                  await commitMutation(
                    fmt(count === 1 ? t.appHistEmbedNotesOne : t.appHistEmbedNotesMany, { count }),
                    nextBytes,
                    placedSignatures,
                    undefined,
                    activePageIndex
                  );
                  showToast(
                    fmt(count === 1 ? t.appToastEmbeddedNotesOne : t.appToastEmbeddedNotesMany, {
                      count,
                    })
                  );
                } finally {
                  setIsBusy(false);
                }
              }}
              onOpenDynamicStampModal={() => setIsDynamicStampOpen(true)}
              fileName={fileName}
              measurements={measurements}
              calibrationsByPage={calibrationsByPage}
              onChangeMeasurements={setMeasurements}
              onChangeCalibrationsByPage={setCalibrationsByPage}
              onBurnMeasurementsToPdf={async () => {
                const base = await flushDirectEditsIfDirty();
                if (!base || measurements.length === 0) return;
                setIsBusy(true);
                try {
                  const nextBytes = await burnMeasurementsIntoPdf(
                    base,
                    measurements,
                    calibrationsByPage
                  );
                  const count = measurements.length;
                  setMeasurements([]);
                  await commitMutation(
                    fmt(
                      count === 1
                        ? t.appHistBurnMeasurementsOne
                        : t.appHistBurnMeasurementsMany,
                      { count }
                    ),
                    nextBytes,
                    placedSignatures,
                    undefined,
                    activePageIndex
                  );
                  showToast(
                    fmt(
                      count === 1
                        ? t.appToastBurnedMeasurementsOne
                        : t.appToastBurnedMeasurementsMany,
                      { count }
                    )
                  );
                } catch (err) {
                  showToast(
                    err instanceof Error ? err.message : t.appToastBurnMeasurementsFailed
                  );
                } finally {
                  setIsBusy(false);
                }
              }}
              onSendExcerptToCanvas={(payload) => {
                setPendingPdfExcerpt(payload);
                setMode('canvas');
              }}
              excerptFocusHighlight={excerptFocusHighlight}
              onClearExcerptFocus={() => setExcerptFocusHighlight(null)}
              studyHighlights={studyHighlights}
              onChangeStudyHighlights={setStudyHighlights}
              onOpenStudyExportModal={() => setIsStudyExportOpen(true)}
              vaultFonts={vaultFonts}
              fontPrefs={fontPrefs}
              onChangeFormFontId={(nextFontId) => {
                const updated = { ...fontPrefs, defaultFormFontId: nextFontId };
                setFontPrefs(updated);
                saveFontVaultPreferences(updated);
              }}
              onOpenFontVault={() => setIsFontVaultOpen(true)}
              isSignVaultOpen={isVaultOpen}
              onRequestCloseSignVault={() => setIsVaultOpen(false)}
              onToast={showToast}
            />
          )}
            </Suspense>
          </WorkspaceErrorBoundary>
        </section>

        {splitViewOpen && mode !== 'canvas' && mode !== 'ledger' && (
          <>
            <div
              className="split-resizer-handle"
              role="separator"
              aria-orientation="vertical"
              title={t.appSplitResizeTitle}
              onPointerDown={handleSplitDividerPointerDown}
              onDoubleClick={() => setSplitRatioPercent(50)}
            />
            <SplitViewPane
              tabs={openTabs}
              activeTabId={activeTabId}
              activePdfProxy={pdfProxy}
              activePdfBytes={pdfBytes}
              activeFileName={fileName}
              activeDocRevision={docRevision}
              activeLeftPageIndex={activePageIndex}
              splitTabId={splitTabId}
              syncPages={splitSyncPages}
              readingTheme={readingTheme}
              onChangeSplitTabId={setSplitTabId}
              onToggleSyncPages={() => setSplitSyncPages((v) => !v)}
              onSwapPanes={() => void handleSwapSplitPanes()}
              onCopyPageToLeftActive={(srcBytes, srcPageIdx, srcName) =>
                void handleCopyPageFromSplitToActive(srcBytes, srcPageIdx, srcName)
              }
              onOpenExternalFileIntoSplit={() => splitOpenInputRef.current?.click()}
              onCloseSplit={() => setSplitViewOpen(false)}
            />
          </>
        )}
        </div>

        {mode !== 'canvas' && mode !== 'ledger' && (
          <SignatureVaultPanel
            isOpen={isVaultOpen}
            signatures={savedSignatures}
            vaultStatus={vaultStatus}
            antiCopyConfig={antiCopyConfig}
            activeDocHash={activeDocHash}
            unflattenedCount={placedSignatures.length}
            activePageNumber={activePageIndex + 1}
            onChangeAntiCopyConfig={setAntiCopyConfig}
            onCreateNew={() => setIsCreatorOpen(true)}
            onPlaceSignature={handlePlaceSignature}
            onDeleteSavedSignature={handleDeleteSavedSignature}
            onImportSignatures={handleImportEncryptedSignatures}
            onVaultStateChanged={(nextSigs, nextStatus) => {
              setSavedSignatures(nextSigs);
              setVaultStatus(nextStatus);
            }}
            onOpenGovSigningStudio={() => {
              setSecurityInitialTab('certificates');
              setIsSecurityOpen(true);
            }}
            onFlattenAll={handleFlattenAll}
            onCloseMobile={() => setIsVaultOpen(false)}
          />
        )}
      </main>

      {/* Clean 5-Tab Native Mobile Bottom Bar */}
      <nav className="mobile-bottom-bar">
        <button
          type="button"
          className={`mob-nav-btn ${
            mode === 'overview' && !isVaultOpen && !isFeatureHubOpen ? 'active' : ''
          }`}
          onClick={() => {
            setIsVaultOpen(false);
            setIsFeatureHubOpen(false);
            handleSafeModeChange('overview');
          }}
        >
          <LayoutGrid size={19} />
          <span>{t.modeOverview}</span>
        </button>

        <button
          type="button"
          className={`mob-nav-btn ${
            mode === 'viewer' && !isVaultOpen && !isFeatureHubOpen ? 'active' : ''
          }`}
          onClick={() => {
            setIsVaultOpen(false);
            setIsFeatureHubOpen(false);
            handleSafeModeChange('viewer');
          }}
        >
          <FileText size={19} />
          <span>{t.modeViewer}</span>
        </button>

        <button
          type="button"
          className="mob-nav-btn scan-fab"
          onClick={() => {
            setIsFeatureHubOpen(false);
            setIsScannerOpen(true);
          }}
        >
          <div className="mob-scan-circle">
            <Camera size={19} />
          </div>
          <span>{t.btnScan}</span>
        </button>

        <button
          type="button"
          className={`mob-nav-btn ${mode === 'canvas' && !isFeatureHubOpen ? 'active' : ''}`}
          onClick={() => {
            setIsVaultOpen(false);
            setIsFeatureHubOpen(false);
            handleSafeModeChange('canvas');
          }}
        >
          <Spline size={19} />
          <span>{t.modeCanvas}</span>
        </button>

        <button
          type="button"
          className={`mob-nav-btn ${isFeatureHubOpen || isVaultOpen ? 'active' : ''}`}
          onClick={() => setIsFeatureHubOpen((v) => !v)}
        >
          <LayoutGrid size={19} />
          <span>{t.allFeaturesBtn}</span>
        </button>
      </nav>

      {/* Unified Soft Pastel All-Features Hub & Command Palette (Desktop + Mobile + Ctrl+K) */}
      <FeatureHubModal
        isOpen={isFeatureHubOpen}
        onClose={() => setIsFeatureHubOpen(false)}
        onRunAction={(action) => {
          void handleFeatureHubAction(action);
        }}
        hasPdf={Boolean(pdfBytes)}
        isBusy={isBusy}
        pageCount={pagesMeta.length}
        scannedPagesCount={detectedScannedPages.length}
        formFieldCount={activeFormCount}
        savedSignaturesCount={savedSignatures.length}
        vaultFontsCount={vaultFonts.length}
      />

      <WorkspaceErrorBoundary areaName={t.appAreaModal}>
        <Suspense fallback={null}>
      {isCreatorOpen && (
      <SignatureCreatorModal
        isOpen={isCreatorOpen}
        onClose={() => setIsCreatorOpen(false)}
        onSaveSignature={handleSaveNewSignature}
      />
      )}

      {isFontVaultOpen && (
      <FontVaultModal
        isOpen={isFontVaultOpen}
        fonts={vaultFonts}
        prefs={fontPrefs}
        onClose={() => setIsFontVaultOpen(false)}
        onFontsChanged={setVaultFonts}
        onPrefsChanged={(next) => {
          setFontPrefs(next);
          saveFontVaultPreferences(next);
        }}
        onToast={showToast}
      />
      )}

      {isTemplatesOpen && (
      <EditorialTemplateModal
        isOpen={isTemplatesOpen}
        activePdfProxy={pdfProxy}
        activeFileName={fileName}
        vaultFonts={vaultFonts}
        fontPrefs={fontPrefs}
        onClose={() => setIsTemplatesOpen(false)}
        onOpenFontVault={() => setIsFontVaultOpen(true)}
        onOpenInNewTab={async (bytes, suggestedName) => {
          await openPdfBytesInNewTab(bytes, suggestedName, { switchToMode: 'viewer' });
          setViewerToolMode('browse');
          showToast(
            fmt(t.appToastCreatedPdf, {
              name: suggestedName,
              size: formatBytes(bytes.byteLength),
            })
          );
        }}
        onReplaceActiveTab={async (bytes, label) => {
          await commitMutation(label, bytes, [], [], 0);
          setMode('viewer');
          setViewerToolMode('browse');
          showToast(
            fmt(t.appToastReplacedTabUndo, { label, size: formatBytes(bytes.byteLength) })
          );
        }}
        onToast={showToast}
      />
      )}

      {isPrepressExportOpen && (
      <PrepressExportModal
        isOpen={isPrepressExportOpen}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pdfProxy={pdfProxy}
        activePageIndex={activePageIndex}
        pageCount={pagesMeta.length}
        unflattenedSignatureCount={placedSignatures.length}
        onClose={() => setIsPrepressExportOpen(false)}
        onPrepareBaseBytes={async () => {
          const base = await flushDirectEditsIfDirty();
          if (!base) return null;
          return placedSignatures.length > 0
            ? flattenSignaturesIntoPdf(base, placedSignatures, { pdfProxy, fileName })
            : base;
        }}
        onOpenExportedInNewTab={async (bytes, outName) => {
          await openPdfBytesInNewTab(bytes, outName, { switchToMode: 'viewer' });
          setViewerToolMode('browse');
          showToast(
            fmt(t.appToastOpenedExportedPdf, {
              name: outName,
              size: formatBytes(bytes.byteLength),
            })
          );
        }}
        onToast={showToast}
      />
      )}

      {isNoticesOpen && (
      <OpenSourceNoticesModal
        isOpen={isNoticesOpen}
        onClose={() => setIsNoticesOpen(false)}
      />
      )}

      {isConvertOpen && (
      <ConvertStudioModal
        isOpen={isConvertOpen}
        fileName={fileName}
        pdfProxy={pdfProxy}
        activePageIndex={activePageIndex}
        selectedPages={selectedPages}
        hasScannedPages={detectedScannedPages.length > 0}
        onClose={() => setIsConvertOpen(false)}
        onOpenConvertedPdfInWorkspace={async (bytes, name) => {
          await openPdfBytesInNewTab(bytes, name);
          showToast(
            fmt(t.appToastOpenedConvertedPdf, { name, size: formatBytes(bytes.byteLength) })
          );
        }}
        onAppendConvertedPdfToWorkspace={async (bytes, name) => {
          const baseBytes = await flushDirectEditsIfDirty();
          if (!baseBytes) return;
          const merged = await appendPdfDocument(baseBytes, bytes);
          await commitMutation(fmt(t.appHistAppendFile, { name }), merged, placedSignatures);
          showToast(fmt(t.appToastAppendedConverted, { name }));
        }}
      />
      )}

      {isCompressOpen && (
      <CompressionStudioModal
        isOpen={isCompressOpen}
        fileName={fileName}
        sourceBytes={compressInputBytes}
        initialPageIndex={defaultCompressPreviewIdx}
        onClose={() => setIsCompressOpen(false)}
        onApplyCompressed={handleApplyCompressedResult}
      />
      )}

      {isOcrOpen && (
      <OcrStudioModal
        isOpen={isOcrOpen}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pdfProxy={pdfProxy}
        activePageIndex={activePageIndex}
        selectedPages={selectedPages}
        scanStatuses={scanStatuses}
        vaultFonts={vaultFonts}
        defaultUnicodeFontId={fontPrefs.defaultDirectEditFontId}
        onClose={() => setIsOcrOpen(false)}
        onApplyOcrPdf={handleApplyOcrResult}
        onToast={showToast}
      />
      )}

      {isScannerOpen && (
      <DocumentScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onOpenScannedPdf={(bytes, name) => {
          setFileName(name);
          applyPdfBytes(bytes, [], { resetHistory: true });
          showToast(
            fmt(t.appToastCreatedXeroxPdf, { name, size: formatBytes(bytes.byteLength) })
          );
        }}
        onAppendScannedPdf={async (bytes, pageCount) => {
          const baseBytes = await flushDirectEditsIfDirty();
          if (!baseBytes) return;
          const merged = await appendPdfDocument(baseBytes, bytes);
          await commitMutation(
            fmt(pageCount === 1 ? t.appHistAppendXeroxOne : t.appHistAppendXeroxMany, {
              count: pageCount,
            }),
            merged,
            placedSignatures
          );
          showToast(
            fmt(pageCount === 1 ? t.appToastAppendedXeroxOne : t.appToastAppendedXeroxMany, {
              count: pageCount,
            })
          );
        }}
      />
      )}

      {isBatchOpen && (
      <BatchStudioModal
        isOpen={isBatchOpen}
        currentFileName={fileName}
        currentPdfBytes={pdfBytes}
        onClose={() => setIsBatchOpen(false)}
        onOpenMergedInWorkspace={(mergedBytes, name) => {
          setFileName(name);
          applyPdfBytes(mergedBytes, [], { resetHistory: true });
          showToast(
            fmt(t.appToastOpenedMergedPdf, {
              name,
              size: formatBytes(mergedBytes.byteLength),
            })
          );
        }}
      />
      )}

      {isSecurityOpen && (
      <SecurityStudioModal
        isOpen={isSecurityOpen}
        initialTab={securityInitialTab}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pageCount={pagesMeta.length}
        activePageIndex={activePageIndex}
        verifiedSignatures={verifiedSignatures}
        onClose={() => setIsSecurityOpen(false)}
        onOpenUnlockedPdf={(unlockedBytes, unlockedName, methodLabel) => {
          setFileName(unlockedName);
          applyPdfBytes(unlockedBytes, [], { resetHistory: true });
          showToast(fmt(t.appToastUnlockedPdf, { name: unlockedName, method: methodLabel }));
        }}
        onApplySignedPdf={async (signedBytes, signerName) => {
          await commitMutation(
            fmt(t.appHistX509Sign, { signer: signerName }),
            signedBytes,
            []
          );
          showToast(fmt(t.appToastEmbeddedX509Sig, { signer: signerName }));
        }}
        onToast={showToast}
      />
      )}

      {lockedFilePrompt && (
      <PasswordUnlockPromptModal
        lockedFile={lockedFilePrompt}
        onCancel={() => setLockedFilePrompt(null)}
        onUnlocked={(unlockedBytes, unlockedName, methodLabel) => {
          setLockedFilePrompt(null);
          setFileName(unlockedName);
          applyPdfBytes(unlockedBytes, [], { resetHistory: true });
          showToast(
            fmt(t.appToastDecryptedOpenedPdf, { name: unlockedName, method: methodLabel })
          );
        }}
      />
      )}

      {isLayoutOpen && (
      <PageLayoutStudioModal
        isOpen={isLayoutOpen}
        initialTab={layoutInitialTab}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pdfProxy={pdfProxy}
        docRevision={docRevision}
        pageCount={pagesMeta.length}
        activePageIndex={activePageIndex}
        selectedPages={selectedPages}
        onClose={() => setIsLayoutOpen(false)}
        onApplyWorkspaceMutation={async (label, nextBytes) => {
          await commitMutation(label, nextBytes, placedSignatures);
        }}
        onOpenExtractedInWorkspace={(extractedBytes, extractedName) => {
          setFileName(extractedName);
          applyPdfBytes(extractedBytes, [], { resetHistory: true });
          showToast(
            fmt(t.appToastOpenedExtractedPdf, {
              name: extractedName,
              size: formatBytes(extractedBytes.byteLength),
            })
          );
        }}
        onToast={showToast}
      />
      )}

      {isQrOpen && (
      <QrStudioModal
        isOpen={isQrOpen}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pageCount={pagesMeta.length}
        activePageIndex={activePageIndex}
        selectedPages={selectedPages}
        onClose={() => setIsQrOpen(false)}
        onApplyVectorQrPdf={async (nextBytes, summary) => {
          await commitMutation(summary, nextBytes, placedSignatures);
          showToast(summary);
        }}
        onPlaceDraggableQrOnPage={(pngDataUrl, label) => {
          const targetPage =
            mode === 'overview' && selectedPages.length > 0 ? selectedPages[0] : activePageIndex;
          const meta = pagesMeta[targetPage] || { width: 595, height: 842 };
          const pageAspect = meta.width / Math.max(1, meta.height);
          const widthPercent = 18;
          const heightPercent = Math.min(30, Math.max(8, widthPercent * pageAspect));

          const placedQr: PlacedSignature = {
            id: crypto.randomUUID(),
            pageIndex: targetPage,
            signatureId: 'qr-stamp',
            dataUrl: pngDataUrl,
            xPercent: 76,
            yPercent: 78,
            widthPercent,
            heightPercent,
          };
          setPlacedSignatures((prev) => [...prev, placedQr]);
          setActivePageIndex(targetPage);
          setViewerToolMode('browse');
          setMode('viewer');
          showToast(fmt(t.appToastPlacedDraggableQr, { label, page: targetPage + 1 }));
        }}
        onToast={showToast}
      />
      )}

      {isCompareOpen && (
      <ComparePdfsModal
        isOpen={isCompareOpen}
        currentFileName={fileName}
        currentPdfBytes={pdfBytes}
        openTabs={openTabs}
        vaultFonts={vaultFonts}
        onOpenRedlinePdfInTab={(redlineBytes, redlineName) => {
          void openPdfBytesInNewTab(redlineBytes, redlineName, { switchToMode: 'viewer' });
        }}
        onToast={showToast}
        onClose={() => setIsCompareOpen(false)}
      />
      )}

      {isArchivalOpen && (
      <ArchivalAndDeskewModal
        isOpen={isArchivalOpen}
        initialTab={archivalTab}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pdfProxy={pdfProxy}
        docRevision={docRevision}
        pageCount={pagesMeta.length}
        activePageIndex={activePageIndex}
        onClose={() => setIsArchivalOpen(false)}
        onApplyWorkspaceMutation={async (label, nextBytes) => {
          await commitMutation(label, nextBytes, placedSignatures);
        }}
        onToast={showToast}
      />
      )}

      {isStudyExportOpen && (
      <StudyExportModal
        isOpen={isStudyExportOpen}
        fileName={fileName}
        pdfProxy={pdfProxy}
        sessionHighlights={studyHighlights}
        stickyNotes={stickyNotes}
        bookmarks={bookmarks}
        onClose={() => setIsStudyExportOpen(false)}
        onBurnHighlightsToPdf={async () => {
          const base = await flushDirectEditsIfDirty();
          if (!base || studyHighlights.length === 0) return;
          setIsBusy(true);
          try {
            const nextBytes = await burnStudyHighlightsIntoPdf(base, studyHighlights);
            const count = studyHighlights.length;
            setStudyHighlights([]);
            await commitMutation(
              fmt(count === 1 ? t.appHistBurnHighlightsOne : t.appHistBurnHighlightsMany, {
                count,
              }),
              nextBytes,
              placedSignatures,
              undefined,
              activePageIndex
            );
            showToast(
              fmt(count === 1 ? t.appToastBurnedHighlightsOne : t.appToastBurnedHighlightsMany, {
                count,
              })
            );
          } catch (err) {
            showToast(err instanceof Error ? err.message : t.appToastBurnHighlightsFailed);
          } finally {
            setIsBusy(false);
          }
        }}
        onToast={showToast}
      />
      )}

      {isDocIntelOpen && (
      <DocumentIntelligenceModal
        isOpen={isDocIntelOpen}
        initialTab={docIntelTab}
        fileName={fileName}
        pdfProxy={pdfProxy}
        docRevision={docRevision}
        hasScannedPages={detectedScannedPages.length > 0}
        onClose={() => setIsDocIntelOpen(false)}
        onJumpToPage={(pageIdx) => {
          setActivePageIndex(Math.max(0, Math.min(Math.max(0, pagesMeta.length - 1), pageIdx)));
          setMode('viewer');
        }}
        onToast={showToast}
      />
      )}

      {isPrintStudioOpen && (
      <PrintProductionModal
        isOpen={isPrintStudioOpen}
        initialTab={printStudioInitialTab}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pdfProxy={pdfProxy}
        docRevision={docRevision}
        pagesMeta={pagesMeta}
        activePageIndex={activePageIndex}
        selectedPages={selectedPages}
        onClose={() => setIsPrintStudioOpen(false)}
        onOpenGeneratedInWorkspace={async (bytes, outName, summary) => {
          await openPdfBytesInNewTab(bytes, outName);
          showToast(fmt(t.appToastPrintOpenedNewTab, { summary, name: outName }));
        }}
        onToast={showToast}
      />
      )}

      {isUpscalerOpen && (
      <UpscalerStudioModal
        isOpen={isUpscalerOpen}
        fileName={fileName}
        sourceBytes={pdfBytes}
        pdfProxy={pdfProxy}
        docRevision={docRevision}
        pageCount={pagesMeta.length}
        activePageIndex={activePageIndex}
        selectedPages={selectedPages}
        onClose={() => setIsUpscalerOpen(false)}
        onApplyUpscaledPdfToWorkspace={async (nextBytes, summary) => {
          await commitMutation(summary, nextBytes, placedSignatures);
          showToast(summary);
        }}
        onOpenImagePdfInWorkspace={async (bytes, name) => {
          await openPdfBytesInNewTab(bytes, name);
          showToast(
            fmt(t.appToastOpenedUpscaledPdf, { name, size: formatBytes(bytes.byteLength) })
          );
        }}
        onAppendImagePdfToWorkspace={async (bytes) => {
          const base = await flushDirectEditsIfDirty();
          if (!base) return;
          const merged = await appendPdfDocument(base, bytes);
          await commitMutation(t.appHistAppendUpscaledPage, merged, placedSignatures);
          showToast(t.appToastAppendedUpscaledPage);
        }}
        onToast={showToast}
      />
      )}

      {isDynamicStampOpen && (
      <DynamicStampModal
        isOpen={isDynamicStampOpen}
        activePageNumber={activePageIndex + 1}
        onClose={() => setIsDynamicStampOpen(false)}
        onSaveStampToVault={handleSaveNewSignature}
        onPlaceStampOnPage={(dataUrl, aspectRatio, label) => {
          const meta = pagesMeta[activePageIndex] || { width: 595, height: 842 };
          const pageAspect = meta.width / Math.max(1, meta.height);
          const widthPercent = 28;
          const heightPercent = Math.min(
            26,
            Math.max(6, (widthPercent * pageAspect) / Math.max(0.4, aspectRatio))
          );
          const placed: PlacedSignature = {
            id: crypto.randomUUID(),
            pageIndex: activePageIndex,
            signatureId: 'dynamic-stamp',
            dataUrl,
            xPercent: 58,
            yPercent: 14,
            widthPercent,
            heightPercent,
          };
          setPlacedSignatures((prev) => [...prev, placed]);
          setViewerToolMode('browse');
          setMode('viewer');
          showToast(fmt(t.appToastPlacedStamp, { label, page: activePageIndex + 1 }));
        }}
      />
      )}
        </Suspense>
      </WorkspaceErrorBoundary>

      {isDraggingFile && (
        <div className="file-drop-overlay">
          <div className="file-drop-box">
            <FileUp size={38} />
            <h3>{t.dropHintTitle}</h3>
            <p>{t.dropHintSub}</p>
          </div>
        </div>
      )}

      {toastMessage && <div className="toast-pill">{toastMessage}</div>}
    </div>
  );
};

export default App;
