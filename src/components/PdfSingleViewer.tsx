import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardEdit,
  CopyPlus,
  Eye,
  EyeOff,
  FileText,
  Highlighter,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  Moon,
  MoreHorizontal,
  MousePointer,
  PanelLeft,
  Pause,
  Play,
  Plus,
  Quote,
  Rows3,
  Ruler,
  Save,
  ScanText,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Square,
  SquarePen,
  Stamp,
  Sun,
  TextSelect,
  Trash2,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BlueprintMeasurementItem,
  CountCategoryDef,
  EditablePageElement,
  FillSignStampKind,
  FontVaultPreferences,
  FormAutofillProfile,
  MeasurementToolKind,
  PageMeta,
  PageScaleCalibration,
  PageScanStatus,
  PdfBookmarkEntry,
  PdfExcerptLinkMeta,
  PdfFormFieldItem,
  PdfSearchMatch,
  PendingPdfExcerptPayload,
  PlacedSignature,
  ReadingThemeMode,
  RedactionZone,
  SelectableTextSpan,
  StickyNoteComment,
  StudyHighlightColor,
  StudyHighlightItem,
  TtsSentenceBlock,
  VaultFontEntry,
  ViewerToolMode,
} from '../types/pdf';
import { extractPageSelectableSpans, renderPdfPageToCanvas } from '../services/pdfEngine';
import { loadAutofillProfile } from '../services/formEngine';
import type { RedactionSearchPattern } from '../services/redactionEngine';
import { searchAcrossPdfDocument } from '../services/reviewAndDiffEngine';
import {
  STUDY_HIGHLIGHT_HEX,
  extractPageTtsSentences,
} from '../services/audioAndStudyEngine';
import {
  DEFAULT_COUNT_CATEGORIES,
  DEFAULT_PAGE_CALIBRATION,
  exportTakeoffToCsvBytes,
  exportTakeoffToXlsxBytes,
} from '../services/measurementEngine';
import { DirectEditInspector, DirectEditRibbon, DirectEditSurface } from './DirectEditOverlay';
import {
  pushDirectEditHistory,
  redoDirectEditHistory,
  undoDirectEditHistory,
  type DirectEditHistoryState,
} from '../services/directEditOps';
import {
  FormInspectorPanel,
  FormRibbon,
  FormSurface,
  type FormInspectorTab,
} from './FormBuilderOverlay';
import { RedactionRibbon, RedactionSurface } from './RedactionOverlay';
import {
  MeasurementRibbon,
  MeasurementSurface,
  MeasurementTakeoffDrawer,
} from './MeasurementOverlay';
import {
  LazyPdfPageTile,
  ViewerThumbnailRail,
  resolveBookSpreadPair,
} from './ViewerReadingHelpers';
import { useUiPreferences } from '../i18n/I18nContext';

type ViewerReadingLayout = 'single' | 'continuous' | 'spread';

interface PdfSingleViewerProps {
  pdfProxy: PDFDocumentProxy | null;
  pdfBytes: Uint8Array | null;
  docRevision: number;
  pagesMeta: PageMeta[];
  scanStatuses: PageScanStatus[];
  activePageIndex: number;
  toolMode: ViewerToolMode;
  onChangeToolMode: (mode: ViewerToolMode) => void;
  // Phase 6 Direct Edit props
  editElements: EditablePageElement[];
  isLoadingEditElements: boolean;
  onChangeEditElements: (next: EditablePageElement[]) => void;
  onCommitDirectEdits: () => void;
  onDiscardDirectEdits: () => void;
  // Phase 7 Forms props
  formFields: PdfFormFieldItem[];
  onChangeFormFields: (next: PdfFormFieldItem[]) => void;
  onCommitFormFields: (flatten: boolean) => void;
  // Phase 7 Redaction props
  redactionZones: RedactionZone[];
  onChangeRedactionZones: (next: RedactionZone[]) => void;
  onSearchRedactions: (
    query: string,
    pattern: RedactionSearchPattern,
    fillColor: '#000000' | '#ffffff',
    overlayLabel: string
  ) => void;
  onBurnRedactions: () => void;
  // Signatures & Page ops
  placedSignatures: PlacedSignature[];
  onChangePage: (pageIndex: number) => void;
  onUpdatePlacedSignature: (id: string, patch: Partial<PlacedSignature>) => void;
  onCyclePlacedSignatureShield?: (id: string) => void;
  onRemovePlacedSignature: (id: string) => void;
  onFlattenSignature: (id: string) => void;
  onDuplicateCurrentPage: () => void;
  onDeleteCurrentPage: () => void;
  onSwitchToOverview: () => void;
  onOpenOcrModal: () => void;
  // Phase 12 Reading Modes, Search, Outlines, Sticky Notes & Dynamic Stamps
  readingTheme: ReadingThemeMode;
  onChangeReadingTheme: (theme: ReadingThemeMode) => void;
  isSearchOpen: boolean;
  onToggleSearch: (open: boolean) => void;
  bookmarks: PdfBookmarkEntry[];
  bookmarksDirty: boolean;
  onChangeBookmarks: (next: PdfBookmarkEntry[]) => void;
  onSaveBookmarksToPdf: () => void;
  stickyNotes: StickyNoteComment[];
  onChangeStickyNotes: (next: StickyNoteComment[]) => void;
  onBurnStickyNotesToPdf: () => void;
  onOpenDynamicStampModal: () => void;
  // Phase 16 Engineering & Blueprint Measurement props
  fileName: string;
  measurements: BlueprintMeasurementItem[];
  calibrationsByPage: Record<number, PageScaleCalibration>;
  onChangeMeasurements: (next: BlueprintMeasurementItem[]) => void;
  onChangeCalibrationsByPage: (next: Record<number, PageScaleCalibration>) => void;
  onBurnMeasurementsToPdf: () => void;
  // Phase 17 LiquidText-Style Linked PDF Excerpts -> Sketch Canvas
  onSendExcerptToCanvas?: (payload: PendingPdfExcerptPayload) => void;
  excerptFocusHighlight?: PdfExcerptLinkMeta | null;
  onClearExcerptFocus?: () => void;
  // Phase 19 Read-Aloud TTS & Study Highlights
  studyHighlights: StudyHighlightItem[];
  onChangeStudyHighlights: (next: StudyHighlightItem[]) => void;
  onOpenStudyExportModal?: () => void;
  // Custom .TTF / .OTF Unicode Font Vault
  vaultFonts?: VaultFontEntry[];
  fontPrefs?: FontVaultPreferences;
  onChangeFormFontId?: (fontId: string | null) => void;
  onOpenFontVault?: () => void;
  // Coordinate mutually exclusive right panel (Signature Vault vs Edit/Forms Inspector)
  isSignVaultOpen?: boolean;
  onRequestCloseSignVault?: () => void;
  onToast: (msg: string) => void;
}

type DragAction =
  | {
      mode: 'move' | 'resize';
      sigId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      aspectRatio: number;
    }
  | null;

const NOTE_DOT_HEX: Record<StickyNoteComment['color'], string> = {
  yellow: '#facc15',
  blue: '#38bdf8',
  emerald: '#34d399',
  rose: '#fb7185',
};

export const PdfSingleViewer: React.FC<PdfSingleViewerProps> = ({
  pdfProxy,
  pdfBytes,
  docRevision,
  pagesMeta,
  scanStatuses,
  activePageIndex,
  toolMode,
  onChangeToolMode,
  editElements,
  isLoadingEditElements,
  onChangeEditElements,
  onCommitDirectEdits,
  onDiscardDirectEdits,
  formFields,
  onChangeFormFields,
  onCommitFormFields,
  redactionZones,
  onChangeRedactionZones,
  onSearchRedactions,
  onBurnRedactions,
  placedSignatures,
  onChangePage,
  onUpdatePlacedSignature,
  onCyclePlacedSignatureShield,
  onRemovePlacedSignature,
  onFlattenSignature,
  onDuplicateCurrentPage,
  onDeleteCurrentPage,
  onSwitchToOverview: _onSwitchToOverview,
  onOpenOcrModal,
  readingTheme,
  onChangeReadingTheme,
  isSearchOpen,
  onToggleSearch,
  bookmarks,
  bookmarksDirty,
  onChangeBookmarks,
  onSaveBookmarksToPdf,
  stickyNotes,
  onChangeStickyNotes,
  onBurnStickyNotesToPdf,
  onOpenDynamicStampModal,
  fileName,
  measurements,
  calibrationsByPage,
  onChangeMeasurements,
  onChangeCalibrationsByPage,
  onBurnMeasurementsToPdf,
  onSendExcerptToCanvas,
  excerptFocusHighlight,
  onClearExcerptFocus,
  studyHighlights,
  onChangeStudyHighlights,
  onOpenStudyExportModal,
  vaultFonts = [],
  fontPrefs,
  onChangeFormFontId,
  onOpenFontVault,
  isSignVaultOpen = false,
  onRequestCloseSignVault,
  onToast,
}) => {
  void _onSwitchToOverview;
  const { t } = useUiPreferences();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const pageSurfaceRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const subbarRef = useRef<HTMLDivElement | null>(null);

  const [zoom, setZoom] = useState<number>(1.1);
  const [readingLayout, setReadingLayout] = useState<ViewerReadingLayout>('continuous');
  const [spreadCoverSolo, setSpreadCoverSolo] = useState<boolean>(true);
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1100 : true
  );
  const [leftSidebarTab, setLeftSidebarTab] = useState<'pages' | 'outlines'>('pages');
  const [openViewerMenu, setOpenViewerMenu] = useState<'none' | 'more' | 'annotate' | 'view'>('none');
  const [isEditInspectorOpen, setIsEditInspectorOpen] = useState<boolean>(false);
  const [formInspectorTab, setFormInspectorTab] = useState<FormInspectorTab>('none');
  const prevSelectedEditCountRef = useRef<number>(0);
  const prevSelectedFormIdRef = useRef<string | null>(null);
  const [pageJumpDraft, setPageJumpDraft] = useState<string>(String(activePageIndex + 1));
  const scrollSpyTriggeredPageRef = useRef<number | null>(null);
  const prevPageAndLayoutRef = useRef<{ page: number; layout: ViewerReadingLayout }>({
    page: activePageIndex,
    layout: 'continuous',
  });
  const scrollSpyLockUntilRef = useRef<number>(0);
  const scrollSpyTimerRef = useRef<number | null>(null);

  const [selectedSigId, setSelectedSigId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragAction>(null);
  const [textSelectEnabled, setTextSelectEnabled] = useState<boolean>(true);
  const [textSpans, setTextSpans] = useState<SelectableTextSpan[]>([]);

  // Phase 6 Multi-Select & In-Session Direct Edit Undo/Redo stack
  const [selectedEditIds, setSelectedEditIds] = useState<string[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editHistory, setEditHistory] = useState<DirectEditHistoryState>({
    undoStack: [],
    redoStack: [],
  });

  const handlePushEditSnapshot = (snapshot: EditablePageElement[]) => {
    setEditHistory((prev) => pushDirectEditHistory(prev, snapshot));
  };

  const handleCommitEditElementsChange = (next: EditablePageElement[]) => {
    setEditHistory((prev) => pushDirectEditHistory(prev, editElements));
    onChangeEditElements(next);
  };

  const handleUndoDirectEdit = () => {
    const res = undoDirectEditHistory(editHistory, editElements);
    if (!res) return;
    setEditHistory(res.nextHistory);
    onChangeEditElements(res.nextElements);
    setEditingTextId(null);
  };

  const handleRedoDirectEdit = () => {
    const res = redoDirectEditHistory(editHistory, editElements);
    if (!res) return;
    setEditHistory(res.nextHistory);
    onChangeEditElements(res.nextElements);
    setEditingTextId(null);
  };

  // Phase 7 Form, Quick Fill & Sign Stamps & Redaction UI state
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [activeFormStampTool, setActiveFormStampTool] = useState<FillSignStampKind | null>(null);
  const [activeFormStampColor, setActiveFormStampColor] = useState<string>('#0f172a');
  const [autofillProfile, setAutofillProfile] = useState<FormAutofillProfile>(() =>
    loadAutofillProfile()
  );
  const [redactFillColor, setRedactFillColor] = useState<'#000000' | '#ffffff'>('#000000');
  const [redactOverlayLabel, setRedactOverlayLabel] = useState<string>('REDACTED');

  // Phase 12 Ctrl+F Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [caseSensitive, setCaseSensitive] = useState<boolean>(false);
  const [searchMatches, setSearchMatches] = useState<PdfSearchMatch[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0);
  const [showSnippetList, setShowSnippetList] = useState<boolean>(false);

  // Phase 12 Sticky Notes state (Bookmarks hosted inside unified left sidebar)
  const [isPlacingNote, setIsPlacingNote] = useState<boolean>(false);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);

  // Close quiet viewer dropdown menus on click-outside or Escape
  useEffect(() => {
    if (openViewerMenu === 'none') return;
    const onPointerDown = (e: MouseEvent) => {
      if (subbarRef.current && !subbarRef.current.contains(e.target as Node)) {
        setOpenViewerMenu('none');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenViewerMenu('none');
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openViewerMenu]);

  // Auto-open Contextual Direct Edit Inspector when user selects an element
  useEffect(() => {
    const prev = prevSelectedEditCountRef.current;
    prevSelectedEditCountRef.current = selectedEditIds.length;
    if (toolMode === 'direct-edit' && prev === 0 && selectedEditIds.length > 0) {
      setIsEditInspectorOpen(true);
      onRequestCloseSignVault?.();
    }
  }, [selectedEditIds.length, toolMode, onRequestCloseSignVault]);

  // Auto-open Contextual Form Inspector when user selects a field
  useEffect(() => {
    const prev = prevSelectedFormIdRef.current;
    prevSelectedFormIdRef.current = selectedFormId;
    if (toolMode === 'forms' && !prev && selectedFormId) {
      setFormInspectorTab((cur) => (cur === 'none' ? 'field' : cur));
      onRequestCloseSignVault?.();
    }
  }, [selectedFormId, toolMode, onRequestCloseSignVault]);

  // Keep right sidebars mutually exclusive with Signature Vault
  useEffect(() => {
    if (isSignVaultOpen) {
      setIsEditInspectorOpen(false);
      setFormInspectorTab('none');
    }
  }, [isSignVaultOpen]);

  // Reset contextual inspector when switching away from Edit / Forms
  useEffect(() => {
    if (toolMode !== 'direct-edit') setIsEditInspectorOpen(false);
    if (toolMode !== 'forms') setFormInspectorTab('none');
  }, [toolMode]);

  // Phase 16 Engineering Measurement UI state
  const [activeMeasureTool, setActiveMeasureTool] = useState<MeasurementToolKind>('distance');
  const [activeMeasureColor, setActiveMeasureColor] = useState<string>('#0ea5e9');
  const [countCategories, setCountCategories] = useState<CountCategoryDef[]>(
    DEFAULT_COUNT_CATEGORIES
  );
  const [activeCategoryId, setActiveCategoryId] = useState<string>(
    DEFAULT_COUNT_CATEGORIES[0].id
  );
  const [selectedMeasureId, setSelectedMeasureId] = useState<string | null>(null);
  const [isTakeoffOpen, setIsTakeoffOpen] = useState<boolean>(false);

  // Phase 17 LiquidText-Style Linked PDF Excerpt Crop State
  const [isCroppingExcerpt, setIsCroppingExcerpt] = useState<boolean>(false);
  const [excerptDrag, setExcerptDrag] = useState<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);

  // Phase 19 Hands-Free Read-Aloud Audiobook TTS & Study Highlight State
  const [isTtsOpen, setIsTtsOpen] = useState<boolean>(false);
  const [ttsSentences, setTtsSentences] = useState<TtsSentenceBlock[]>([]);
  const [ttsSentenceIdx, setTtsSentenceIdx] = useState<number>(0);
  const [ttsStatus, setTtsStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [ttsRate, setTtsRate] = useState<number>(1.0);
  const [ttsVoices, setTtsVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [ttsVoiceUri, setTtsVoiceUri] = useState<string>('');
  const [ttsAutoTurnPages, setTtsAutoTurnPages] = useState<boolean>(true);
  const ttsSessionRef = useRef<number>(0);
  const ttsAutoStartNextPageRef = useRef<boolean>(false);
  const [activeHighlightColor, setActiveHighlightColor] = useState<StudyHighlightColor>('yellow');
  const [selectedHighlightId, setSelectedHighlightId] = useState<string | null>(null);

  // Load local OS voices for offline Web Speech API
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refreshVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setTtsVoices(list);
    };
    refreshVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, []);

  const stopTtsPlayback = () => {
    ttsSessionRef.current += 1;
    ttsAutoStartNextPageRef.current = false;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    setTtsStatus('idle');
  };

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const speakSentenceAtIndex = (
    list: TtsSentenceBlock[],
    idx: number,
    rateOverride?: number,
    voiceUriOverride?: string
  ) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onToast('Speech synthesis is unavailable in this environment.');
      return;
    }
    if (idx < 0 || idx >= list.length) {
      stopTtsPlayback();
      return;
    }

    const sessionId = ++ttsSessionRef.current;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }

    const sentence = list[idx];
    setTtsSentenceIdx(idx);
    setTtsStatus('playing');

    const utter = new SpeechSynthesisUtterance(sentence.text);
    utter.rate = rateOverride ?? ttsRate;
    const chosenUri = voiceUriOverride ?? ttsVoiceUri;
    if (chosenUri) {
      const v = ttsVoices.find((item) => item.voiceURI === chosenUri);
      if (v) utter.voice = v;
    }

    utter.onend = () => {
      if (ttsSessionRef.current !== sessionId) return;
      if (idx + 1 < list.length) {
        speakSentenceAtIndex(list, idx + 1, rateOverride, voiceUriOverride);
      } else if (ttsAutoTurnPages && pdfProxy && activePageIndex + 1 < pdfProxy.numPages) {
        ttsAutoStartNextPageRef.current = true;
        onChangePage(activePageIndex + 1);
      } else {
        setTtsStatus('idle');
      }
    };

    utter.onerror = () => {
      if (ttsSessionRef.current !== sessionId) return;
      setTtsStatus('idle');
    };

    window.speechSynthesis.speak(utter);
  };

  // Extract coordinate-aware TTS sentences whenever Read-Aloud bar is open or page changes
  useEffect(() => {
    if (!isTtsOpen || !pdfProxy) return;
    let cancelled = false;
    extractPageTtsSentences(pdfProxy, activePageIndex)
      .then((blocks) => {
        if (cancelled) return;
        setTtsSentences(blocks);
        setTtsSentenceIdx(0);
        if (ttsAutoStartNextPageRef.current) {
          ttsAutoStartNextPageRef.current = false;
          if (blocks.length > 0) {
            speakSentenceAtIndex(blocks, 0);
          } else if (ttsAutoTurnPages && activePageIndex + 1 < pdfProxy.numPages) {
            ttsAutoStartNextPageRef.current = true;
            onChangePage(activePageIndex + 1);
          } else {
            setTtsStatus('idle');
          }
        }
      })
      .catch(() => {
        if (!cancelled) setTtsSentences([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTtsOpen, pdfProxy, activePageIndex, docRevision]);

  const handleCreateSelectionHighlight = () => {
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() || '';
    if (!selectedText || !sel || sel.rangeCount === 0 || !pageSurfaceRef.current) {
      onToast('Highlight text on the page first (make sure Select Text is enabled), then click Highlight!');
      return;
    }
    const pageRect = pageSurfaceRef.current.getBoundingClientRect();
    const clientRects = Array.from(sel.getRangeAt(0).getClientRects()).filter(
      (r) => r.width > 2 && r.height > 2
    );
    const rects = (clientRects.length > 0 ? clientRects : [sel.getRangeAt(0).getBoundingClientRect()]).map(
      (r) => ({
        leftPercent: Math.max(0, Math.min(99, ((r.left - pageRect.left) / Math.max(1, pageRect.width)) * 100)),
        topPercent: Math.max(0, Math.min(99, ((r.top - pageRect.top) / Math.max(1, pageRect.height)) * 100)),
        widthPercent: Math.max(1, Math.min(100, (r.width / Math.max(1, pageRect.width)) * 100)),
        heightPercent: Math.max(1.2, Math.min(20, (r.height / Math.max(1, pageRect.height)) * 100)),
      })
    );

    const created: StudyHighlightItem = {
      id: crypto.randomUUID(),
      pageIndex: activePageIndex,
      pageNumber: activePageIndex + 1,
      text: selectedText,
      color: activeHighlightColor,
      rects,
      source: 'session',
      createdAtIso: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    onChangeStudyHighlights([...studyHighlights, created]);
    sel.removeAllRanges();
    onToast(`Highlighted passage on Page ${activePageIndex + 1} — export anytime in Study & Anki!`);
  };

  const handleExcerptActionClick = () => {
    if (!onSendExcerptToCanvas) return;
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() || '';

    // 1. If text is currently highlighted, pin it immediately as a Citation-Linked Text Excerpt!
    if (selectedText.length > 0 && sel && sel.rangeCount > 0 && pageSurfaceRef.current) {
      const pageRect = pageSurfaceRef.current.getBoundingClientRect();
      const rangeRect = sel.getRangeAt(0).getBoundingClientRect();
      const xPct = Math.max(
        1,
        Math.min(92, ((rangeRect.left - pageRect.left) / Math.max(1, pageRect.width)) * 100)
      );
      const yPct = Math.max(
        1,
        Math.min(92, ((rangeRect.top - pageRect.top) / Math.max(1, pageRect.height)) * 100)
      );
      const wPct = Math.max(
        8,
        Math.min(98 - xPct, (rangeRect.width / Math.max(1, pageRect.width)) * 100)
      );
      const hPct = Math.max(
        3,
        Math.min(98 - yPct, (rangeRect.height / Math.max(1, pageRect.height)) * 100)
      );
      sel.removeAllRanges();
      onSendExcerptToCanvas({
        id: crypto.randomUUID(),
        meta: {
          fileName,
          pageIndex: activePageIndex,
          pageNumber: activePageIndex + 1,
          xPercent: xPct,
          yPercent: yPct,
          widthPercent: wPct,
          heightPercent: hPct,
          excerptKind: 'text',
          quoteText: selectedText,
          accentColor: '#38bdf8',
        },
      });
      return;
    }

    // 2. Otherwise toggle drag-to-crop visual Figure/Region Excerpt lasso!
    onChangeToolMode('browse');
    setIsPlacingNote(false);
    setIsCroppingExcerpt((v) => !v);
    setExcerptDrag(null);
  };

  const activeCalibration = calibrationsByPage[activePageIndex] || DEFAULT_PAGE_CALIBRATION;
  const activeCountCategory =
    countCategories.find((c) => c.id === activeCategoryId) || countCategories[0];

  const handleUpdateCalibration = (cal: PageScaleCalibration, applyAllPages = false) => {
    if (applyAllPages) {
      const next: Record<number, PageScaleCalibration> = { ...calibrationsByPage };
      for (let i = 0; i < Math.max(1, pagesMeta.length); i++) {
        next[i] = { ...cal };
      }
      onChangeCalibrationsByPage(next);
      onToast(`Applied scale "${cal.label}" to all ${pagesMeta.length} page(s)`);
    } else {
      onChangeCalibrationsByPage({ ...calibrationsByPage, [activePageIndex]: cal });
      onToast(`Scale set to "${cal.label}" on Page ${activePageIndex + 1}`);
    }
  };

  const triggerTakeoffDownload = (bytes: Uint8Array, outName: string, mime: string) => {
    const blob = new Blob([new Uint8Array(bytes)], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = outName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  useEffect(() => {
    setSelectedEditIds([]);
    setEditingTextId(null);
    setEditHistory({ undoStack: [], redoStack: [] });
    setSelectedFormId(null);
    if (toolMode !== 'forms') setActiveFormStampTool(null);
  }, [activePageIndex, docRevision, toolMode]);

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 30);
    }
  }, [isSearchOpen]);

  // Run cross-page search whenever query, case sensitivity, or PDF document changes
  useEffect(() => {
    if (!isSearchOpen || !pdfProxy || !searchQuery.trim()) {
      setSearchMatches([]);
      setActiveMatchIdx(0);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchAcrossPdfDocument(pdfProxy, searchQuery, caseSensitive).then((hits) => {
        if (cancelled) return;
        setSearchMatches(hits);
        setActiveMatchIdx(0);
        if (hits[0] && hits[0].pageIndex !== activePageIndex) {
          onChangePage(hits[0].pageIndex);
        }
      });
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSearchOpen, pdfProxy, docRevision, searchQuery, caseSensitive]);

  const jumpToMatch = (idx: number) => {
    if (searchMatches.length === 0) return;
    const wrapped = ((idx % searchMatches.length) + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(wrapped);
    const target = searchMatches[wrapped];
    if (target && target.pageIndex !== activePageIndex) {
      onChangePage(target.pageIndex);
    }
  };

  const totalPages = pagesMeta.length;
  const currentMeta = pagesMeta[activePageIndex];
  const currentScanStatus = scanStatuses[activePageIndex];
  const pageSignatures = placedSignatures.filter((s) => s.pageIndex === activePageIndex);
  const activeFormCount = formFields.filter((f) => !f.isDeleted).length;
  const pageMatches = searchMatches.filter((m) => m.pageIndex === activePageIndex);
  const activeMatchId = searchMatches[activeMatchIdx]?.id || null;
  const pageStickyNotes = stickyNotes.filter((n) => n.pageIndex === activePageIndex);

  useEffect(() => {
    if (!stageWrapRef.current || !currentMeta) return;
    const availW = stageWrapRef.current.clientWidth - 36;
    if (availW > 180 && availW < currentMeta.width * 1.1) {
      setZoom(Math.max(0.45, Number((availW / currentMeta.width).toFixed(2))));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMeta?.width]);

  useEffect(() => {
    if (!pdfProxy || !canvasRef.current || activePageIndex < 0 || activePageIndex >= totalPages) {
      return;
    }
    const task = renderPdfPageToCanvas(pdfProxy, activePageIndex, canvasRef.current, zoom);
    task.promise.catch((err) => {
      if (err?.name !== 'RenderingCancelledException') {
        console.error('Page render error:', err);
      }
    });
    return () => task.cancel();
  }, [pdfProxy, docRevision, activePageIndex, zoom, totalPages, readingLayout, spreadCoverSolo]);

  useEffect(() => {
    if (!pdfProxy || activePageIndex < 0 || activePageIndex >= totalPages || toolMode !== 'browse') {
      setTextSpans([]);
      return;
    }
    let cancelled = false;
    extractPageSelectableSpans(pdfProxy, activePageIndex)
      .then((spans) => {
        if (!cancelled) setTextSpans(spans);
      })
      .catch(() => {
        if (!cancelled) setTextSpans([]);
      });
    return () => {
      cancelled = true;
    };
  }, [pdfProxy, docRevision, activePageIndex, totalPages, toolMode]);

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const surface = pageSurfaceRef.current;
      if (!surface) return;
      const rect = surface.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dxPercent = ((e.clientX - dragState.startClientX) / rect.width) * 100;
      const dyPercent = ((e.clientY - dragState.startClientY) / rect.height) * 100;

      if (dragState.mode === 'move') {
        const clampedX = Math.max(0, Math.min(100 - dragState.origW, dragState.origX + dxPercent));
        const clampedY = Math.max(0, Math.min(100 - dragState.origH, dragState.origY + dyPercent));
        onUpdatePlacedSignature(dragState.sigId, {
          xPercent: clampedX,
          yPercent: clampedY,
        });
      } else {
        const newW = Math.max(6, Math.min(90, dragState.origW + dxPercent));
        const pageAspect = rect.width / rect.height;
        const newH = Math.max(3, (newW * pageAspect) / Math.max(0.25, dragState.aspectRatio));
        onUpdatePlacedSignature(dragState.sigId, {
          widthPercent: newW,
          heightPercent: Math.min(90, newH),
        });
      }
    };

    const handlePointerUp = () => setDragState(null);

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState, onUpdatePlacedSignature]);

  useEffect(() => {
    setPageJumpDraft(String(activePageIndex + 1));
  }, [activePageIndex]);

  useEffect(() => {
    return () => {
      if (scrollSpyTimerRef.current) window.clearTimeout(scrollSpyTimerRef.current);
    };
  }, []);

  // Automatically scroll Continuous Scroll container when activePageIndex changes from
  // non-scroll sources (Thumbnail Rail, Outlines, Search, TTS, Overview Grid, Citation Link)
  // or when switching into Continuous Scroll mode.
  useEffect(() => {
    const prev = prevPageAndLayoutRef.current;
    prevPageAndLayoutRef.current = { page: activePageIndex, layout: readingLayout };

    if (prev.page === activePageIndex && prev.layout === readingLayout) return;

    if (prev.layout !== readingLayout) {
      if (readingLayout === 'continuous') {
        scrollSpyLockUntilRef.current = Date.now() + 700;
        requestAnimationFrame(() => {
          const el = stageWrapRef.current?.querySelector<HTMLElement>(
            `[data-page-index="${activePageIndex}"]`
          );
          el?.scrollIntoView({ behavior: 'auto', block: 'start' });
        });
      } else if (stageWrapRef.current) {
        stageWrapRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      return;
    }

    if (scrollSpyTriggeredPageRef.current === activePageIndex) {
      scrollSpyTriggeredPageRef.current = null;
      return;
    }

    if (readingLayout === 'continuous') {
      scrollSpyLockUntilRef.current = Date.now() + 700;
      requestAnimationFrame(() => {
        const el = stageWrapRef.current?.querySelector<HTMLElement>(
          `[data-page-index="${activePageIndex}"]`
        );
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else if (stageWrapRef.current) {
      stageWrapRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [activePageIndex, readingLayout]);

  const jumpToPageAndScroll = (targetIdx: number) => {
    const clamped = Math.max(0, Math.min(Math.max(0, totalPages - 1), targetIdx));
    scrollSpyTriggeredPageRef.current = null;
    scrollSpyLockUntilRef.current = Date.now() + 700;
    if (clamped !== activePageIndex) {
      onChangePage(clamped);
    } else if (readingLayout === 'continuous') {
      requestAnimationFrame(() => {
        const el = stageWrapRef.current?.querySelector<HTMLElement>(
          `[data-page-index="${clamped}"]`
        );
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else if (stageWrapRef.current) {
      stageWrapRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleContinuousScrollSpy = () => {
    if (readingLayout !== 'continuous' || toolMode !== 'browse') return;
    if (Date.now() < scrollSpyLockUntilRef.current) return;
    if (scrollSpyTimerRef.current) window.clearTimeout(scrollSpyTimerRef.current);

    scrollSpyTimerRef.current = window.setTimeout(() => {
      const wrap = stageWrapRef.current;
      if (!wrap) return;
      const wrapRect = wrap.getBoundingClientRect();
      const targetY = wrapRect.top + wrapRect.height * 0.36;
      const nodes = wrap.querySelectorAll<HTMLElement>('[data-page-index]');
      let bestIdx = activePageIndex;
      let bestDist = Infinity;

      nodes.forEach((el) => {
        const idx = Number(el.dataset.pageIndex);
        if (!Number.isFinite(idx)) return;
        const r = el.getBoundingClientRect();
        const mid = (r.top + r.bottom) * 0.5;
        const d = Math.abs(mid - targetY);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });

      if (bestIdx !== activePageIndex) {
        scrollSpyTriggeredPageRef.current = bestIdx;
        onChangePage(bestIdx);
      }
    }, 220);
  };

  const spreadInfo = resolveBookSpreadPair(activePageIndex, totalPages, spreadCoverSolo);

  const handleFitWidth = (layoutOverride?: ViewerReadingLayout) => {
    if (!stageWrapRef.current || !currentMeta) return;
    const mode = layoutOverride ?? readingLayout;
    const availW = stageWrapRef.current.clientWidth - 48;
    if (availW <= 120) return;
    let targetWidth = currentMeta.width;
    if (
      mode === 'spread' &&
      spreadInfo.leftPageIndex !== null &&
      spreadInfo.rightPageIndex !== null
    ) {
      const lw = pagesMeta[spreadInfo.leftPageIndex]?.width || currentMeta.width;
      const rw = pagesMeta[spreadInfo.rightPageIndex]?.width || currentMeta.width;
      targetWidth = lw + rw + 20;
    }
    setZoom(Number(Math.max(0.35, Math.min(2.5, availW / targetWidth)).toFixed(2)));
  };

  const handleFitPage = (layoutOverride?: ViewerReadingLayout) => {
    if (!stageWrapRef.current || !currentMeta) return;
    const mode = layoutOverride ?? readingLayout;
    const availW = stageWrapRef.current.clientWidth - 48;
    const availH = stageWrapRef.current.clientHeight - 44;
    if (availW <= 120 || availH <= 120) return;
    let targetW = currentMeta.width;
    let targetH = currentMeta.height;
    if (
      mode === 'spread' &&
      spreadInfo.leftPageIndex !== null &&
      spreadInfo.rightPageIndex !== null
    ) {
      const lm = pagesMeta[spreadInfo.leftPageIndex] || currentMeta;
      const rm = pagesMeta[spreadInfo.rightPageIndex] || currentMeta;
      targetW = lm.width + rm.width + 20;
      targetH = Math.max(lm.height, rm.height);
    }
    const scale = Math.min(availW / targetW, availH / targetH);
    setZoom(Number(Math.max(0.35, Math.min(2.5, scale)).toFixed(2)));
  };

  /* ---------------- Bookmarks / Outlines Helpers ---------------- */
  const handleAddBookmarkHere = () => {
    const entry: PdfBookmarkEntry = {
      id: crypto.randomUUID(),
      title: `Page ${activePageIndex + 1} Section`,
      pageIndex: activePageIndex,
      level: 0,
    };
    onChangeBookmarks([...bookmarks, entry]);
  };

  const handleMoveBookmark = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= bookmarks.length) return;
    const copy = [...bookmarks];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    onChangeBookmarks(copy);
  };

  if (!pdfProxy || !currentMeta) {
    return <div className="empty-viewer">{t.vtOpenOrDropA}</div>;
  }

  const totalAnnotateBadge = studyHighlights.length + stickyNotes.length;
  const isMoreToolActive = toolMode === 'redact' || toolMode === 'measure';

  return (
    <div className="viewer-layout">
      <div className="viewer-subbar calm-viewer-subbar" ref={subbarRef}>
        <div className="calm-subbar-left">
          {/* Unified Left Sidebar Toggle (Pages thumbnails + Outlines/Bookmarks tabs) */}
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${isLeftSidebarOpen ? 'active-text-layer' : ''}`}
            onClick={() => setIsLeftSidebarOpen((v) => !v)}
            title={`${t.viewerSidebar} (${t.viewerPagesHeading} / ${t.viewerOutlines})`}
          >
            <PanelLeft size={15} />
            <span className="hide-md">{t.viewerSidebar}</span>
            {bookmarks.length > 0 && <span className="mini-badge">{bookmarks.length}</span>}
          </button>

          <div className="toolbar-divider hide-xs" />

          {/* Clean Tool Mode Switcher: Read | Edit | Forms | More ▾ (Redact / Measure) */}
          <div className="viewer-tool-pills">
            <button
              type="button"
              className={`tool-pill-btn ${toolMode === 'browse' ? 'active' : ''}`}
              onClick={() => {
                setOpenViewerMenu('none');
                onChangeToolMode('browse');
              }}
              title={t.viewerBrowse}
            >
              <MousePointer size={13} />
              <span>{t.viewerRead}</span>
            </button>
            <button
              type="button"
              className={`tool-pill-btn ${toolMode === 'direct-edit' ? 'active edit-accent' : ''}`}
              onClick={() => {
                setOpenViewerMenu('none');
                onRequestCloseSignVault?.();
                onChangeToolMode('direct-edit');
              }}
              title={t.featDirectEditDesc}
            >
              <SquarePen size={13} />
              <span>{t.viewerEdit}</span>
            </button>
            <button
              type="button"
              className={`tool-pill-btn ${toolMode === 'forms' ? 'active edit-accent' : ''}`}
              onClick={() => {
                setOpenViewerMenu('none');
                onRequestCloseSignVault?.();
                onChangeToolMode('forms');
              }}
              title={t.featFormsDesc}
            >
              <ClipboardEdit size={13} />
              <span>{t.viewerForms}</span>
              {activeFormCount > 0 && <span className="count-chip">{activeFormCount}</span>}
            </button>

            <div className="calm-menu-anchor">
              <button
                type="button"
                className={`tool-pill-btn ${
                  toolMode === 'redact'
                    ? 'active redact-accent'
                    : toolMode === 'measure'
                      ? 'active measure-accent'
                      : openViewerMenu === 'more'
                        ? 'active'
                        : ''
                }`}
                onClick={() =>
                  setOpenViewerMenu((m) => (m === 'more' ? 'none' : 'more'))
                }
                aria-expanded={openViewerMenu === 'more'}
                title={t.viewerMoreTools}
              >
                {toolMode === 'redact' ? (
                  <>
                    <EyeOff size={13} />
                    <span>
                      {t.viewerRedact}
                      {redactionZones.length > 0 ? ` (${redactionZones.length})` : ''}
                    </span>
                  </>
                ) : toolMode === 'measure' ? (
                  <>
                    <Ruler size={13} />
                    <span>
                      {t.viewerMeasure}
                      {measurements.length > 0 ? ` (${measurements.length})` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <MoreHorizontal size={13} />
                    <span>{t.viewerMoreTools}</span>
                  </>
                )}
                <ChevronDown size={11} />
              </button>

              {openViewerMenu === 'more' && (
                <div className="calm-popover-menu calm-viewer-dropdown left" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={`calm-popover-item ${toolMode === 'redact' ? 'active' : ''}`}
                    onClick={() => {
                      onChangeToolMode('redact');
                      setOpenViewerMenu('none');
                    }}
                  >
                    <EyeOff size={14} />
                    <span className="calm-popover-item-text">{t.viewerRedact}</span>
                    {redactionZones.length > 0 && (
                      <span className="mini-badge amber">{redactionZones.length}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={`calm-popover-item ${toolMode === 'measure' ? 'active' : ''}`}
                    onClick={() => {
                      onChangeToolMode('measure');
                      setOpenViewerMenu('none');
                    }}
                  >
                    <Ruler size={14} />
                    <span className="calm-popover-item-text">{t.viewerMeasure}</span>
                    {measurements.length > 0 && (
                      <span className="mini-badge">{measurements.length}</span>
                    )}
                  </button>
                  {isMoreToolActive && (
                    <>
                      <div className="calm-popover-divider" />
                      <button
                        type="button"
                        role="menuitem"
                        className="calm-popover-item"
                        onClick={() => {
                          onChangeToolMode('browse');
                          setOpenViewerMenu('none');
                        }}
                      >
                        <MousePointer size={14} />
                        <span className="calm-popover-item-text">{t.viewerRead}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="calm-subbar-right">
          {stickyNotes.length > 0 && (
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={onBurnStickyNotesToPdf}
              title={t.viewerSaveNotes}
            >
              <Save size={12} />
              <span>
                {t.viewerSaveNotes} ({stickyNotes.length})
              </span>
            </button>
          )}

          {/* Ctrl+F Search */}
          <button
            type="button"
            className={`btn btn-ghost btn-icon ${isSearchOpen ? 'active-text-layer' : ''}`}
            onClick={() => onToggleSearch(!isSearchOpen)}
            title={t.btnSearch}
            aria-label={t.btnSearch}
          >
            <Search size={15} />
          </button>

          {/* Grouped Annotate ▾ Menu */}
          <div className="calm-menu-anchor">
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${
                openViewerMenu === 'annotate' || isPlacingNote || isCroppingExcerpt
                  ? 'active-text-layer'
                  : ''
              }`}
              onClick={() =>
                setOpenViewerMenu((m) => (m === 'annotate' ? 'none' : 'annotate'))
              }
              aria-expanded={openViewerMenu === 'annotate'}
            >
              <Highlighter size={14} />
              <span className="hide-xs">{t.viewerAnnotate}</span>
              {totalAnnotateBadge > 0 && (
                <span className="mini-badge amber">{totalAnnotateBadge}</span>
              )}
              <ChevronDown size={11} />
            </button>

            {openViewerMenu === 'annotate' && (
              <div className="calm-popover-menu calm-viewer-dropdown right" role="menu">
                <div className="calm-popover-section">
                  <button
                    type="button"
                    role="menuitem"
                    className="calm-popover-item"
                    onClick={() => {
                      handleCreateSelectionHighlight();
                      setOpenViewerMenu('none');
                    }}
                  >
                    <Highlighter
                      size={14}
                      style={{ color: STUDY_HIGHLIGHT_HEX[activeHighlightColor].border }}
                    />
                    <span className="calm-popover-item-text">{t.viewerHighlight}</span>
                    {studyHighlights.length > 0 && (
                      <span className="mini-badge amber">{studyHighlights.length}</span>
                    )}
                  </button>
                  <div className="calm-hl-swatch-row" title={t.vtHighlightColor}>
                    {(['yellow', 'green', 'blue', 'pink'] as StudyHighlightColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`calm-hl-dot ${activeHighlightColor === c ? 'active' : ''}`}
                        style={{ background: STUDY_HIGHLIGHT_HEX[c].border }}
                        onClick={() => setActiveHighlightColor(c)}
                        aria-label={`Highlight ${c}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="calm-popover-divider" />

                <button
                  type="button"
                  role="menuitem"
                  className={`calm-popover-item ${isPlacingNote ? 'active' : ''}`}
                  onClick={() => {
                    onChangeToolMode('browse');
                    setIsPlacingNote((v) => !v);
                    setOpenViewerMenu('none');
                  }}
                >
                  <MessageSquarePlus size={14} />
                  <span className="calm-popover-item-text">{t.viewerNote}</span>
                  {stickyNotes.length > 0 && (
                    <span className="mini-badge amber">{stickyNotes.length}</span>
                  )}
                </button>

                {stickyNotes.length > 0 && (
                  <button
                    type="button"
                    role="menuitem"
                    className="calm-popover-item"
                    onClick={() => {
                      setOpenViewerMenu('none');
                      onBurnStickyNotesToPdf();
                    }}
                  >
                    <Save size={14} />
                    <span className="calm-popover-item-text">
                      {t.viewerSaveNotes} ({stickyNotes.length})
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  className="calm-popover-item"
                  onClick={() => {
                    setOpenViewerMenu('none');
                    onOpenDynamicStampModal();
                  }}
                >
                  <Stamp size={14} />
                  <span className="calm-popover-item-text">{t.viewerStamps}</span>
                </button>

                {onSendExcerptToCanvas && (
                  <button
                    type="button"
                    role="menuitem"
                    className={`calm-popover-item ${isCroppingExcerpt ? 'active' : ''}`}
                    onClick={() => {
                      setOpenViewerMenu('none');
                      handleExcerptActionClick();
                    }}
                  >
                    <Quote size={14} />
                    <span className="calm-popover-item-text">{t.viewerExcerpt}</span>
                  </button>
                )}

                {onOpenStudyExportModal && (
                  <>
                    <div className="calm-popover-divider" />
                    <button
                      type="button"
                      role="menuitem"
                      className="calm-popover-item"
                      onClick={() => {
                        setOpenViewerMenu('none');
                        onOpenStudyExportModal();
                      }}
                    >
                      <BookOpen size={14} />
                      <span className="calm-popover-item-text">{t.featStudyTitle}</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Grouped View ▾ Menu */}
          <div className="calm-menu-anchor">
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${
                openViewerMenu === 'view' || isTtsOpen || readingTheme !== 'daylight'
                  ? 'active-text-layer'
                  : ''
              }`}
              onClick={() =>
                setOpenViewerMenu((m) => (m === 'view' ? 'none' : 'view'))
              }
              aria-expanded={openViewerMenu === 'view'}
            >
              <Eye size={14} />
              <span className="hide-xs">{t.viewerViewMenu}</span>
              <ChevronDown size={11} />
            </button>

            {openViewerMenu === 'view' && (
              <div className="calm-popover-menu calm-viewer-dropdown right wide" role="dialog" aria-label={t.viewerViewMenu}>
                <div className="calm-popover-section">
                  <span className="calm-popover-label">{t.viewerLayoutHeading}</span>
                  <div className="calm-segmented-row">
                    <button
                      type="button"
                      className={`calm-seg-btn ${readingLayout === 'single' ? 'active' : ''}`}
                      onClick={() => setReadingLayout('single')}
                      title={t.viewerSinglePage}
                    >
                      <FileText size={12} />
                      <span>1P</span>
                    </button>
                    <button
                      type="button"
                      className={`calm-seg-btn ${readingLayout === 'continuous' ? 'active' : ''}`}
                      onClick={() => setReadingLayout('continuous')}
                      title={t.viewerContinuousScroll}
                    >
                      <Rows3 size={12} />
                      <span>{t.vtScroll}</span>
                    </button>
                    <button
                      type="button"
                      className={`calm-seg-btn ${readingLayout === 'spread' ? 'active' : ''}`}
                      onClick={() => {
                        setReadingLayout('spread');
                        requestAnimationFrame(() => handleFitWidth('spread'));
                      }}
                      title={t.viewerBookSpread}
                    >
                      <BookOpen size={12} />
                      <span>2P</span>
                    </button>
                  </div>
                  {readingLayout === 'spread' && (
                    <label className="calm-popover-check">
                      <input
                        type="checkbox"
                        checked={spreadCoverSolo}
                        onChange={(e) => setSpreadCoverSolo(e.target.checked)}
                      />
                      <span>{t.viewerCover} (solo page 1)</span>
                    </label>
                  )}
                </div>

                <div className="calm-popover-section">
                  <span className="calm-popover-label">{t.viewerReadingThemeHeading}</span>
                  <div className="calm-theme-grid">
                    {(
                      [
                        { id: 'daylight', label: t.viewerDaylight, icon: Sun },
                        { id: 'sepia', label: t.viewerSepia, icon: Sun },
                        { id: 'night', label: t.viewerNight, icon: Moon },
                        { id: 'high-contrast', label: t.viewerCrispInk, icon: Eye },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        className={`calm-seg-btn ${readingTheme === id ? 'active' : ''}`}
                        onClick={() => onChangeReadingTheme(id)}
                      >
                        <Icon size={12} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="calm-popover-divider" />

                <div className="calm-popover-section">
                  <span className="calm-popover-label">{t.viewerHelpersHeading}</span>
                  <button
                    type="button"
                    className={`calm-popover-item ${isTtsOpen ? 'active' : ''}`}
                    onClick={() => {
                      if (isTtsOpen) {
                        stopTtsPlayback();
                        setIsTtsOpen(false);
                      } else {
                        setIsTtsOpen(true);
                      }
                      setOpenViewerMenu('none');
                    }}
                  >
                    <Volume2 size={14} />
                    <span className="calm-popover-item-text">{t.viewerListen} (TTS)</span>
                  </button>
                  {toolMode === 'browse' && (
                    <button
                      type="button"
                      className={`calm-popover-item ${textSelectEnabled ? 'active' : ''}`}
                      onClick={() => setTextSelectEnabled((v) => !v)}
                    >
                      <TextSelect size={14} />
                      <span className="calm-popover-item-text">{t.viewerSelectTextLayer}</span>
                      {textSelectEnabled && <Check size={13} />}
                    </button>
                  )}
                  {currentScanStatus?.classification === 'scanned' && (
                    <button
                      type="button"
                      className="calm-popover-item"
                      onClick={() => {
                        setOpenViewerMenu('none');
                        onOpenOcrModal();
                      }}
                    >
                      <ScanText size={14} className="amber-icon" />
                      <span className="calm-popover-item-text">{t.scanBannerAction}</span>
                    </button>
                  )}
                </div>

                <div className="calm-popover-divider" />

                <div className="calm-popover-section">
                  <span className="calm-popover-label">{t.viewerPageActionsHeading}</span>
                  <button
                    type="button"
                    className="calm-popover-item"
                    onClick={() => {
                      setOpenViewerMenu('none');
                      onDuplicateCurrentPage();
                    }}
                  >
                    <CopyPlus size={14} />
                    <span className="calm-popover-item-text">{t.viewerDuplicatePage}</span>
                  </button>
                  <button
                    type="button"
                    className="calm-popover-item danger-text"
                    disabled={totalPages <= 1}
                    onClick={() => {
                      setOpenViewerMenu('none');
                      onDeleteCurrentPage();
                    }}
                  >
                    <Trash2 size={14} />
                    <span className="calm-popover-item-text">{t.viewerDeletePage}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Ctrl+F Search Bar */}
      {isSearchOpen && (
        <div className="pdf-search-bar-wrap">
          <div className="pdf-search-bar">
            <Search size={14} className="muted-icon" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToMatch(e.shiftKey ? activeMatchIdx - 1 : activeMatchIdx + 1);
                } else if (e.key === 'Escape') {
                  onToggleSearch(false);
                }
              }}
              placeholder={t.vtFindTextAcrossAll}
              className="pdf-search-input"
            />
            <button
              type="button"
              className={`search-case-btn ${caseSensitive ? 'active' : ''}`}
              onClick={() => setCaseSensitive((v) => !v)}
              title={t.vtMatchCaseAa}
            >
              Aa
            </button>
            <span className="pdf-search-count">
              {searchQuery.trim()
                ? searchMatches.length > 0
                  ? `${activeMatchIdx + 1} / ${searchMatches.length}`
                  : '0 matches'
                : ''}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              disabled={searchMatches.length === 0}
              onClick={() => jumpToMatch(activeMatchIdx - 1)}
              title={t.vtPreviousMatchShiftEnter}
            >
              <ChevronUp size={15} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              disabled={searchMatches.length === 0}
              onClick={() => jumpToMatch(activeMatchIdx + 1)}
              title={t.vtNextMatchEnter}
            >
              <ChevronDown size={15} />
            </button>
            {searchMatches.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setShowSnippetList((v) => !v)}
              >
                List
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => onToggleSearch(false)}
            >
              <X size={14} />
            </button>
          </div>

          {showSnippetList && searchMatches.length > 0 && (
            <div className="pdf-search-snippets">
              {searchMatches.slice(0, 60).map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  className={`search-snippet-row ${idx === activeMatchIdx ? 'active' : ''}`}
                  onClick={() => jumpToMatch(idx)}
                >
                  <span className="snippet-pg">P.{m.pageIndex + 1}</span>
                  <span className="snippet-txt">{m.snippet}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Phase 19 Floating Hands-Free Read-Aloud Audiobook Bar (Offline Web Speech TTS) */}
      {isTtsOpen && (
        <div className="tts-audiobook-bar">
          <div className="tts-controls-left">
            <button
              type="button"
              className="btn btn-primary btn-xs"
              disabled={ttsSentences.length === 0}
              onClick={() => {
                if (ttsStatus === 'playing') {
                  try {
                    window.speechSynthesis?.pause();
                    setTtsStatus('paused');
                  } catch {
                    stopTtsPlayback();
                  }
                } else if (ttsStatus === 'paused') {
                  try {
                    window.speechSynthesis?.resume();
                    setTtsStatus('playing');
                  } catch {
                    speakSentenceAtIndex(ttsSentences, ttsSentenceIdx);
                  }
                } else {
                  speakSentenceAtIndex(ttsSentences, ttsSentenceIdx);
                }
              }}
              title={ttsStatus === 'playing' ? 'Pause narration' : 'Play Read-Aloud narration'}
            >
              {ttsStatus === 'playing' ? <Pause size={13} /> : <Play size={13} />}
              <span>{ttsStatus === 'playing' ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={ttsStatus === 'idle'}
              onClick={stopTtsPlayback}
              title={t.vtStopReadAloud}
            >
              <Square size={12} />
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={ttsSentenceIdx <= 0 || ttsSentences.length === 0}
              onClick={() => speakSentenceAtIndex(ttsSentences, Math.max(0, ttsSentenceIdx - 1))}
              title={t.vtPreviousSentence}
            >
              <SkipBack size={13} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={ttsSentenceIdx >= ttsSentences.length - 1 || ttsSentences.length === 0}
              onClick={() =>
                speakSentenceAtIndex(
                  ttsSentences,
                  Math.min(ttsSentences.length - 1, ttsSentenceIdx + 1)
                )
              }
              title={t.vtNextSentence}
            >
              <SkipForward size={13} />
            </button>

            <select
              className="measure-unit-select"
              value={ttsRate}
              onChange={(e) => {
                const nextRate = Number(e.target.value);
                setTtsRate(nextRate);
                if (ttsStatus === 'playing') {
                  speakSentenceAtIndex(ttsSentences, ttsSentenceIdx, nextRate, ttsVoiceUri);
                }
              }}
              title={t.vtPlaybackSpeed}
            >
              {[0.75, 1, 1.25, 1.5, 1.75, 2, 2.5].map((spd) => (
                <option key={spd} value={spd}>
                  {spd}×
                </option>
              ))}
            </select>

            {ttsVoices.length > 0 && (
              <select
                className="measure-scale-select hide-sm"
                style={{ maxWidth: 165 }}
                value={ttsVoiceUri}
                onChange={(e) => {
                  const uri = e.target.value;
                  setTtsVoiceUri(uri);
                  if (ttsStatus === 'playing') {
                    speakSentenceAtIndex(ttsSentences, ttsSentenceIdx, ttsRate, uri);
                  }
                }}
                title={t.vtLocalOsVoice}
              >
                <option value="">{t.vtSystemDefaultVoice}</option>
                {ttsVoices.slice(0, 40).map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            )}

            <label className="perm-check-item hide-xs" style={{ fontSize: 11.5 }}>
              <input
                type="checkbox"
                checked={ttsAutoTurnPages}
                onChange={(e) => setTtsAutoTurnPages(e.target.checked)}
              />
              <span>Auto-Turn</span>
            </label>
          </div>

          <div className="tts-sentence-ticker">
            {ttsSentences.length === 0 ? (
              <span>No selectable text on Page {activePageIndex + 1} (run Local OCR first)</span>
            ) : (
              <>
                <span className="tts-idx-badge">
                  {ttsSentenceIdx + 1}/{ttsSentences.length}
                </span>
                <span className="tts-curr-text">
                  {ttsSentences[ttsSentenceIdx]?.text || ''}
                </span>
              </>
            )}
          </div>

          <div className="tts-controls-right">
            <div className="tts-hl-colors" title={t.vtHighlightColor}>
              {(['yellow', 'green', 'blue', 'pink'] as StudyHighlightColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`measure-color-dot ${activeHighlightColor === c ? 'active' : ''}`}
                  style={{ background: STUDY_HIGHLIGHT_HEX[c].border, width: 13, height: 13 }}
                  onClick={() => setActiveHighlightColor(c)}
                />
              ))}
            </div>
            {onOpenStudyExportModal && (
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={onOpenStudyExportModal}
              >
                Study / Anki
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => {
                stopTtsPlayback();
                setIsTtsOpen(false);
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Contextual Ribbons */}
      {toolMode === 'direct-edit' && (
        <DirectEditRibbon
          pageIndex={activePageIndex}
          pageWidthPt={currentMeta.width}
          pageHeightPt={currentMeta.height}
          elements={editElements}
          selectedIds={selectedEditIds}
          editingTextId={editingTextId}
          onSelectIds={setSelectedEditIds}
          onEditTextId={setEditingTextId}
          onChangeElements={onChangeEditElements}
          onCommitElementsChange={handleCommitEditElementsChange}
          onPushEditSnapshot={handlePushEditSnapshot}
          canUndo={editHistory.undoStack.length > 0}
          canRedo={editHistory.redoStack.length > 0}
          undoCount={editHistory.undoStack.length}
          onUndo={handleUndoDirectEdit}
          onRedo={handleRedoDirectEdit}
          vaultFonts={vaultFonts}
          fontPrefs={fontPrefs}
          onOpenFontVault={onOpenFontVault}
          isLoadingElements={isLoadingEditElements}
          isInspectorOpen={isEditInspectorOpen}
          onToggleInspector={() => {
            setIsEditInspectorOpen((v) => {
              const next = !v;
              if (next) onRequestCloseSignVault?.();
              return next;
            });
          }}
          onCommitEdits={() => {
            setEditHistory({ undoStack: [], redoStack: [] });
            onCommitDirectEdits();
          }}
          onDiscardEdits={() => {
            setEditHistory({ undoStack: [], redoStack: [] });
            setSelectedEditIds([]);
            setEditingTextId(null);
            onDiscardDirectEdits();
          }}
        />
      )}

      {toolMode === 'forms' && (
        <FormRibbon
          pageIndex={activePageIndex}
          fields={formFields}
          selectedFieldId={selectedFormId}
          onSelectFieldId={setSelectedFormId}
          onChangeFields={onChangeFormFields}
          activeStampTool={activeFormStampTool}
          onChangeActiveStampTool={setActiveFormStampTool}
          activeStampColor={activeFormStampColor}
          onChangeActiveStampColor={setActiveFormStampColor}
          autofillProfile={autofillProfile}
          onChangeAutofillProfile={setAutofillProfile}
          vaultFonts={vaultFonts}
          fontPrefs={fontPrefs}
          onChangeFormFontId={onChangeFormFontId}
          onOpenFontVault={onOpenFontVault}
          inspectorTab={formInspectorTab}
          onChangeInspectorTab={(nextTab) => {
            setFormInspectorTab(nextTab);
            if (nextTab !== 'none') onRequestCloseSignVault?.();
          }}
          onSaveFillable={() => onCommitFormFields(false)}
          onFlattenForms={() => onCommitFormFields(true)}
          onToast={onToast}
        />
      )}

      {toolMode === 'redact' && (
        <RedactionRibbon
          zones={redactionZones}
          fillColor={redactFillColor}
          overlayLabel={redactOverlayLabel}
          onChangeFillColor={setRedactFillColor}
          onChangeOverlayLabel={setRedactOverlayLabel}
          onSearchAndMark={(q, pat) =>
            onSearchRedactions(q, pat, redactFillColor, redactOverlayLabel)
          }
          onClearZones={() => onChangeRedactionZones([])}
          onBurnRedactions={onBurnRedactions}
        />
      )}

      {toolMode === 'measure' && (
        <MeasurementRibbon
          pageIndex={activePageIndex}
          pageCount={totalPages}
          activeTool={activeMeasureTool}
          onChangeTool={setActiveMeasureTool}
          calibration={activeCalibration}
          onChangePageCalibration={handleUpdateCalibration}
          activeColor={activeMeasureColor}
          onChangeActiveColor={setActiveMeasureColor}
          countCategories={countCategories}
          activeCategoryId={activeCategoryId}
          onChangeActiveCategoryId={setActiveCategoryId}
          onAddCountCategory={(name, colorHex) => {
            const created: CountCategoryDef = { id: crypto.randomUUID(), name, colorHex };
            setCountCategories((prev) => [...prev, created]);
            setActiveCategoryId(created.id);
          }}
          measurementsCount={measurements.length}
          isTakeoffOpen={isTakeoffOpen}
          onToggleTakeoff={() => setIsTakeoffOpen((v) => !v)}
          onExportCsv={() => {
            const slug = fileName.replace(/\.pdf$/i, '') || 'Blueprint';
            const bytes = exportTakeoffToCsvBytes(measurements, calibrationsByPage, pagesMeta);
            triggerTakeoffDownload(bytes, `${slug}-takeoff.csv`, 'text/csv;charset=utf-8');
            onToast(`Exported quantity takeoff "${slug}-takeoff.csv"`);
          }}
          onExportXlsx={async () => {
            const slug = fileName.replace(/\.pdf$/i, '') || 'Blueprint';
            const bytes = await exportTakeoffToXlsxBytes(
              measurements,
              calibrationsByPage,
              pagesMeta
            );
            triggerTakeoffDownload(
              bytes,
              `${slug}-takeoff.xlsx`,
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
            onToast(`Exported 2-sheet Excel takeoff "${slug}-takeoff.xlsx"`);
          }}
          onClearPageMeasurements={() =>
            onChangeMeasurements(measurements.filter((m) => m.pageIndex !== activePageIndex))
          }
          onBurnToPdf={onBurnMeasurementsToPdf}
        />
      )}

      <div className="viewer-body-row">
        {/* Unified Collapsible Left Sidebar (Pages Thumbnails + Outlines / Bookmarks Tabs) */}
        {isLeftSidebarOpen && (
          <aside className="unified-left-drawer" aria-label={t.viewerSidebar}>
            <div className="unified-left-head">
              <div className="unified-left-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftSidebarTab === 'pages'}
                  className={`unified-left-tab ${leftSidebarTab === 'pages' ? 'active' : ''}`}
                  onClick={() => setLeftSidebarTab('pages')}
                >
                  <span>{t.viewerPagesHeading}</span>
                  <span className="count-chip">{pagesMeta.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftSidebarTab === 'outlines'}
                  className={`unified-left-tab ${leftSidebarTab === 'outlines' ? 'active' : ''}`}
                  onClick={() => setLeftSidebarTab('outlines')}
                >
                  <Bookmark size={12} />
                  <span>{t.viewerOutlines}</span>
                  {bookmarks.length > 0 && <span className="count-chip">{bookmarks.length}</span>}
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setIsLeftSidebarOpen(false)}
                title={t.vtCollapseSidebar}
                aria-label={t.vtCollapseSidebar}
              >
                <X size={13} />
              </button>
            </div>

            {leftSidebarTab === 'pages' ? (
              <ViewerThumbnailRail
                embedded
                pdfProxy={pdfProxy}
                docRevision={docRevision}
                pagesMeta={pagesMeta}
                scanStatuses={scanStatuses}
                placedSignatures={placedSignatures}
                stickyNotes={stickyNotes}
                activePageIndex={activePageIndex}
                onSelectPage={(idx) => jumpToPageAndScroll(idx)}
                onClose={() => setIsLeftSidebarOpen(false)}
              />
            ) : (
              <div className="unified-outlines-body">
                <div className="unified-outlines-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={handleAddBookmarkHere}
                    title={t.vtBookmarkCurrentPage}
                  >
                    <Plus size={12} /> P.{activePageIndex + 1}
                  </button>
                  {bookmarksDirty && (
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={onSaveBookmarksToPdf}
                      title={t.vtWriteOutlinesTableOf}
                    >
                      <Save size={12} /> Save
                    </button>
                  )}
                </div>

                {bookmarks.length === 0 ? (
                  <div className="outlines-empty">
                    No PDF outlines yet. Click <strong>+ P.{activePageIndex + 1}</strong> above to
                    create an interactive Table of Contents.
                  </div>
                ) : (
                  <div className="outlines-list">
                    {bookmarks.map((bm, idx) => (
                      <div
                        key={bm.id}
                        className={`outline-item-row ${
                          bm.pageIndex === activePageIndex ? 'current' : ''
                        }`}
                        style={{ paddingLeft: `${8 + bm.level * 12}px` }}
                      >
                        <input
                          type="text"
                          value={bm.title}
                          onClick={() => jumpToPageAndScroll(bm.pageIndex)}
                          onChange={(e) => {
                            const next = [...bookmarks];
                            next[idx] = { ...bm, title: e.target.value };
                            onChangeBookmarks(next);
                          }}
                          className="outline-title-input"
                        />
                        <button
                          type="button"
                          className="outline-pg-pill"
                          onClick={() => jumpToPageAndScroll(bm.pageIndex)}
                        >
                          P.{bm.pageIndex + 1}
                        </button>
                        <div className="outline-mini-ops">
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...bookmarks];
                              next[idx] = { ...bm, level: Math.max(0, bm.level - 1) };
                              onChangeBookmarks(next);
                            }}
                            title={t.vtOutdent}
                          >
                            <ArrowLeft size={10} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...bookmarks];
                              next[idx] = { ...bm, level: Math.min(2, bm.level + 1) };
                              onChangeBookmarks(next);
                            }}
                            title={t.vtIndentSubChapter}
                          >
                            <ArrowRight size={10} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveBookmark(idx, -1)}
                            title={t.vtMoveUp}
                          >
                            <ArrowUp size={10} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveBookmark(idx, 1)}
                            title={t.vtMoveDown}
                          >
                            <ArrowDown size={10} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeBookmarks(bookmarks.filter((x) => x.id !== bm.id))
                            }
                            title={t.vtRemoveBookmark}
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}

        <div className="viewer-stage-container">
        <div
          ref={stageWrapRef}
          className={`viewer-canvas-scroll layout-mode-${readingLayout} ${
            readingTheme === 'night' ? 'night-backdrop' : ''
          }`}
          onScroll={handleContinuousScrollSpy}
          onClick={() => {
            setSelectedSigId(null);
            setSelectedEditIds([]);
            setEditingTextId(null);
            setSelectedFormId(null);
          }}
        >
          {isPlacingNote && (
            <div className="placing-note-banner">
              Click anywhere on Page {activePageIndex + 1} to pin a Sticky-Note Review Comment
            </div>
          )}

          <div
            className={
              readingLayout === 'continuous'
                ? 'viewer-continuous-stack'
                : readingLayout === 'spread'
                  ? 'viewer-spread-row'
                  : 'viewer-single-stage'
            }
          >
            {/* Continuous Scroll: Lazy pages BEFORE the active interactive page */}
            {readingLayout === 'continuous' &&
              pagesMeta.slice(0, activePageIndex).map((meta) => (
                <LazyPdfPageTile
                  key={meta.index}
                  pdfProxy={pdfProxy}
                  docRevision={docRevision}
                  pageMeta={meta}
                  zoom={zoom}
                  readingTheme={readingTheme}
                  onActivate={() => {
                    scrollSpyTriggeredPageRef.current = meta.index;
                    scrollSpyLockUntilRef.current = Date.now() + 450;
                    onChangePage(meta.index);
                  }}
                  signaturesCount={
                    placedSignatures.filter((s) => s.pageIndex === meta.index).length
                  }
                  notesCount={stickyNotes.filter((n) => n.pageIndex === meta.index).length}
                />
              ))}

            {/* Two-Page Book Spread: Facing LEFT page when active page is on the RIGHT */}
            {readingLayout === 'spread' &&
              spreadInfo.leftPageIndex !== null &&
              spreadInfo.leftPageIndex !== activePageIndex &&
              pagesMeta[spreadInfo.leftPageIndex] && (
                <>
                  <LazyPdfPageTile
                    key={`spread-l-${spreadInfo.leftPageIndex}`}
                    pdfProxy={pdfProxy}
                    docRevision={docRevision}
                    pageMeta={pagesMeta[spreadInfo.leftPageIndex]}
                    zoom={zoom}
                    readingTheme={readingTheme}
                    onActivate={() => {
                      if (spreadInfo.leftPageIndex === null) return;
                      scrollSpyTriggeredPageRef.current = spreadInfo.leftPageIndex;
                      onChangePage(spreadInfo.leftPageIndex);
                    }}
                    signaturesCount={
                      placedSignatures.filter((s) => s.pageIndex === spreadInfo.leftPageIndex)
                        .length
                    }
                    notesCount={
                      stickyNotes.filter((n) => n.pageIndex === spreadInfo.leftPageIndex).length
                    }
                  />
                  <div className="viewer-spread-spine" aria-hidden="true" />
                </>
              )}

            {/* Active Interactive Page Surface */}
            <div
              className={`viewer-active-page-slot ${
                readingLayout !== 'single' ? 'multi-page-focus' : ''
              }`}
              data-page-index={activePageIndex}
            >
              <div
                ref={pageSurfaceRef}
                className={`pdf-page-surface ${isPlacingNote ? 'cursor-pin-note' : ''}`}
            style={{
              width: `${Math.floor(currentMeta.width * zoom)}px`,
              height: `${Math.floor(currentMeta.height * zoom)}px`,
            }}
            onClick={(e) => {
              if (!isPlacingNote || !pageSurfaceRef.current) return;
              e.stopPropagation();
              const rect = pageSurfaceRef.current.getBoundingClientRect();
              const xPct = Math.max(2, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
              const yPct = Math.max(2, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
              const created: StickyNoteComment = {
                id: crypto.randomUUID(),
                pageIndex: activePageIndex,
                xPercent: xPct,
                yPercent: yPct,
                author: 'Reviewer',
                text: '',
                color: 'yellow',
                createdAtIso: new Date().toISOString().slice(0, 16).replace('T', ' '),
              };
              onChangeStickyNotes([...stickyNotes, created]);
              setOpenNoteId(created.id);
              setIsPlacingNote(false);
            }}
          >
            <canvas
              ref={canvasRef}
              className={`pdf-render-canvas reading-filter-${readingTheme}`}
            />

            {/* Phase 19 Live Read-Aloud TTS Spoken Sentence Highlight Strips */}
            {isTtsOpen && ttsStatus !== 'idle' && ttsSentences[ttsSentenceIdx] && (
              <div className="tts-live-highlight-layer">
                {ttsSentences[ttsSentenceIdx].rects.map((r, rIdx) => (
                  <div
                    key={rIdx}
                    className="tts-spoken-rect"
                    style={{
                      left: `${r.leftPercent}%`,
                      top: `${r.topPercent}%`,
                      width: `${r.widthPercent}%`,
                      height: `${r.heightPercent}%`,
                    }}
                  />
                ))}
              </div>
            )}

            {/* Phase 19 Study Highlights Layer */}
            {studyHighlights
              .filter((h) => h.pageIndex === activePageIndex)
              .map((h) => (
                <React.Fragment key={h.id}>
                  {h.rects.map((r, rIdx) => (
                    <div
                      key={`${h.id}-${rIdx}`}
                      className={`study-hl-rect ${selectedHighlightId === h.id ? 'selected' : ''}`}
                      style={{
                        left: `${r.leftPercent}%`,
                        top: `${r.topPercent}%`,
                        width: `${r.widthPercent}%`,
                        height: `${r.heightPercent}%`,
                        background: STUDY_HIGHLIGHT_HEX[h.color].fill,
                        borderBottomColor: STUDY_HIGHLIGHT_HEX[h.color].border,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedHighlightId(selectedHighlightId === h.id ? null : h.id);
                      }}
                      title={`${h.text.slice(0, 90)} (Click to delete or inspect)`}
                    />
                  ))}
                  {selectedHighlightId === h.id && h.rects[0] && (
                    <div
                      className="study-hl-pop"
                      style={{
                        left: `${Math.min(72, h.rects[0].leftPercent)}%`,
                        top: `${Math.max(2, h.rects[0].topPercent - 6)}%`,
                      }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        className="mini-text-input"
                        style={{ width: 140 }}
                        placeholder={t.vtAddFlashcardHintNote}
                        value={h.note || ''}
                        onChange={(e) =>
                          onChangeStudyHighlights(
                            studyHighlights.map((x) =>
                              x.id === h.id ? { ...x, note: e.target.value } : x
                            )
                          )
                        }
                      />
                      <button
                        type="button"
                        className="sketch-icon-btn"
                        onClick={() => {
                          onChangeStudyHighlights(studyHighlights.filter((x) => x.id !== h.id));
                          setSelectedHighlightId(null);
                        }}
                        title={t.vtDeleteHighlight}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </React.Fragment>
              ))}

            {/* Phase 12 Ctrl+F Search Highlights Overlay */}
            {pageMatches.length > 0 && (
              <div className="pdf-search-highlights-layer">
                {pageMatches.map((m) => (
                  <div
                    key={m.id}
                    className={`pdf-search-hit ${m.id === activeMatchId ? 'active' : ''}`}
                    style={{
                      left: `${m.leftPercent}%`,
                      top: `${m.topPercent}%`,
                      width: `${m.widthPercent}%`,
                      height: `${m.heightPercent}%`,
                    }}
                  />
                ))}
              </div>
            )}

            {/* Phase 17 LiquidText Citation Jump-Back Pulse Highlight */}
            {excerptFocusHighlight && excerptFocusHighlight.pageIndex === activePageIndex && (
              <div
                className="excerpt-focus-pulse"
                style={{
                  left: `${excerptFocusHighlight.xPercent}%`,
                  top: `${excerptFocusHighlight.yPercent}%`,
                  width: `${excerptFocusHighlight.widthPercent}%`,
                  height: `${excerptFocusHighlight.heightPercent}%`,
                  borderColor: excerptFocusHighlight.accentColor || '#38bdf8',
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onClearExcerptFocus?.();
                }}
                title={t.vtLinkedCanvasExcerptSource}
              />
            )}

            {/* Phase 17 Drag-to-Crop Figure/Region Excerpt Lasso */}
            {isCroppingExcerpt && (
              <div
                className="excerpt-crop-overlay"
                onPointerDown={(e) => {
                  if (!pageSurfaceRef.current) return;
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const rect = pageSurfaceRef.current.getBoundingClientRect();
                  const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                  setExcerptDrag({ x0: x, y0: y, x1: x, y1: y });
                }}
                onPointerMove={(e) => {
                  if (!excerptDrag || !pageSurfaceRef.current) return;
                  const rect = pageSurfaceRef.current.getBoundingClientRect();
                  const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                  setExcerptDrag((prev) => (prev ? { ...prev, x1: x, y1: y } : null));
                }}
                onPointerUp={() => {
                  if (!excerptDrag || !canvasRef.current || !onSendExcerptToCanvas) {
                    setExcerptDrag(null);
                    return;
                  }
                  const left = Math.min(excerptDrag.x0, excerptDrag.x1);
                  const top = Math.min(excerptDrag.y0, excerptDrag.y1);
                  const wPct = Math.abs(excerptDrag.x1 - excerptDrag.x0);
                  const hPct = Math.abs(excerptDrag.y1 - excerptDrag.y0);
                  setExcerptDrag(null);
                  setIsCroppingExcerpt(false);

                  if (wPct < 2 || hPct < 2) return;

                  const srcCanvas = canvasRef.current;
                  const sx = Math.floor((left / 100) * srcCanvas.width);
                  const sy = Math.floor((top / 100) * srcCanvas.height);
                  const sw = Math.max(8, Math.floor((wPct / 100) * srcCanvas.width));
                  const sh = Math.max(8, Math.floor((hPct / 100) * srcCanvas.height));
                  const cropCanvas = document.createElement('canvas');
                  cropCanvas.width = sw;
                  cropCanvas.height = sh;
                  const cctx = cropCanvas.getContext('2d');
                  cctx?.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
                  const cropDataUrl = cropCanvas.toDataURL('image/png');

                  onSendExcerptToCanvas({
                    id: crypto.randomUUID(),
                    imageDataUrl: cropDataUrl,
                    meta: {
                      fileName,
                      pageIndex: activePageIndex,
                      pageNumber: activePageIndex + 1,
                      xPercent: left,
                      yPercent: top,
                      widthPercent: wPct,
                      heightPercent: hPct,
                      excerptKind: 'figure',
                      accentColor: '#38bdf8',
                    },
                  });
                }}
              >
                <div className="excerpt-crop-hint">
                  Drag a box around any figure, chart, or clause to pin as a Linked Excerpt on 2D Canvas (Esc to cancel)
                </div>
                {excerptDrag && (
                  <div
                    className="excerpt-crop-rect"
                    style={{
                      left: `${Math.min(excerptDrag.x0, excerptDrag.x1)}%`,
                      top: `${Math.min(excerptDrag.y0, excerptDrag.y1)}%`,
                      width: `${Math.abs(excerptDrag.x1 - excerptDrag.x0)}%`,
                      height: `${Math.abs(excerptDrag.y1 - excerptDrag.y0)}%`,
                    }}
                  />
                )}
              </div>
            )}

            {toolMode === 'browse' && textSelectEnabled && !dragState && textSpans.length > 0 && (
              <div className="pdf-selectable-text-layer">
                {textSpans.map((sp, idx) => (
                  <span
                    key={idx}
                    style={{
                      left: `${sp.leftPercent}%`,
                      top: `${sp.topPercent}%`,
                      fontSize: `${Math.max(6, sp.fontSizePx * zoom * 0.92)}px`,
                    }}
                  >
                    {sp.text}
                  </span>
                ))}
              </div>
            )}

            {toolMode === 'direct-edit' && (
              <DirectEditSurface
                pageIndex={activePageIndex}
                pageWidthPt={currentMeta.width}
                pageHeightPt={currentMeta.height}
                zoom={zoom}
                elements={editElements}
                selectedIds={selectedEditIds}
                editingTextId={editingTextId}
                onSelectIds={setSelectedEditIds}
                onEditTextId={setEditingTextId}
                onChangeElements={onChangeEditElements}
                onCommitElementsChange={handleCommitEditElementsChange}
                onPushEditSnapshot={handlePushEditSnapshot}
                canUndo={editHistory.undoStack.length > 0}
                canRedo={editHistory.redoStack.length > 0}
                undoCount={editHistory.undoStack.length}
                onUndo={handleUndoDirectEdit}
                onRedo={handleRedoDirectEdit}
                vaultFonts={vaultFonts}
              />
            )}

            {toolMode === 'forms' && (
              <FormSurface
                pageIndex={activePageIndex}
                zoom={zoom}
                fields={formFields}
                selectedFieldId={selectedFormId}
                onSelectFieldId={setSelectedFormId}
                onChangeFields={onChangeFormFields}
                activeStampTool={activeFormStampTool}
                onChangeActiveStampTool={setActiveFormStampTool}
                activeStampColor={activeFormStampColor}
                onChangeActiveStampColor={setActiveFormStampColor}
                autofillProfile={autofillProfile}
                onChangeAutofillProfile={setAutofillProfile}
                vaultFonts={vaultFonts}
                fontPrefs={fontPrefs}
              />
            )}

            {toolMode === 'redact' && (
              <RedactionSurface
                pageIndex={activePageIndex}
                zones={redactionZones}
                fillColor={redactFillColor}
                overlayLabel={redactOverlayLabel}
                onAddZone={(z) => onChangeRedactionZones([...redactionZones, z])}
                onRemoveZone={(id) =>
                  onChangeRedactionZones(redactionZones.filter((z) => z.id !== id))
                }
              />
            )}

            {toolMode === 'measure' && (
              <MeasurementSurface
                pageIndex={activePageIndex}
                pageWidthPt={currentMeta.width}
                pageHeightPt={currentMeta.height}
                activeTool={activeMeasureTool}
                calibration={activeCalibration}
                activeColor={activeMeasureColor}
                activeCategory={activeCountCategory}
                allMeasurements={measurements}
                selectedMeasurementId={selectedMeasureId}
                onSelectMeasurementId={setSelectedMeasureId}
                onAddMeasurement={(item) => onChangeMeasurements([...measurements, item])}
                onUpdateMeasurement={(id, patch) =>
                  onChangeMeasurements(
                    measurements.map((m) => (m.id === id ? { ...m, ...patch } : m))
                  )
                }
                onDeleteMeasurement={(id) =>
                  onChangeMeasurements(measurements.filter((m) => m.id !== id))
                }
                onFinishTwoPointCalibration={(cal, applyAll) => {
                  handleUpdateCalibration(cal, applyAll);
                  setActiveMeasureTool('distance');
                }}
              />
            )}

            {/* Phase 12 Sticky-Note Review Pins & Popovers */}
            {pageStickyNotes.map((note) => {
              const globalIdx = stickyNotes.findIndex((n) => n.id === note.id) + 1;
              const isOpen = openNoteId === note.id;
              return (
                <div
                  key={note.id}
                  className="sticky-note-anchor"
                  style={{ left: `${note.xPercent}%`, top: `${note.yPercent}%` }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="sticky-pin-btn"
                    style={{ background: NOTE_DOT_HEX[note.color] }}
                    onClick={() => setOpenNoteId(isOpen ? null : note.id)}
                    title={`${note.author}: ${note.text || 'Click to edit note'}`}
                  >
                    {globalIdx}
                  </button>

                  {isOpen && (
                    <div className="sticky-popover-card">
                      <div className="sticky-pop-head">
                        <input
                          type="text"
                          value={note.author}
                          onChange={(e) =>
                            onChangeStickyNotes(
                              stickyNotes.map((n) =>
                                n.id === note.id ? { ...n, author: e.target.value } : n
                              )
                            )
                          }
                          className="sticky-author-input"
                          placeholder={t.vtReviewerName}
                        />
                        <div className="sticky-color-dots">
                          {(['yellow', 'blue', 'emerald', 'rose'] as const).map((c) => (
                            <button
                              key={c}
                              type="button"
                              className={`sticky-c-dot ${note.color === c ? 'sel' : ''}`}
                              style={{ background: NOTE_DOT_HEX[c] }}
                              onClick={() =>
                                onChangeStickyNotes(
                                  stickyNotes.map((n) =>
                                    n.id === note.id ? { ...n, color: c } : n
                                  )
                                )
                              }
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          className="sketch-icon-btn"
                          onClick={() => {
                            onChangeStickyNotes(stickyNotes.filter((n) => n.id !== note.id));
                            setOpenNoteId(null);
                          }}
                          title={t.vtDeleteNote}
                        >
                          <Trash2 size={12} />
                        </button>
                        <button
                          type="button"
                          className="sketch-icon-btn"
                          onClick={() => setOpenNoteId(null)}
                        >
                          <X size={12} />
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={note.text}
                        onChange={(e) =>
                          onChangeStickyNotes(
                            stickyNotes.map((n) =>
                              n.id === note.id ? { ...n, text: e.target.value } : n
                            )
                          )
                        }
                        placeholder={t.vtWriteReviewComment}
                        className="sticky-note-textarea"
                        autoFocus
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {pageSignatures.map((sig) => {
              const isSelected = selectedSigId === sig.id;
              const estAspect =
                (sig.widthPercent * currentMeta.width) /
                Math.max(1, sig.heightPercent * currentMeta.height);

              return (
                <div
                  key={sig.id}
                  className={`placed-sig-box ${isSelected ? 'selected' : ''}`}
                  style={{
                    left: `${sig.xPercent}%`,
                    top: `${sig.yPercent}%`,
                    width: `${sig.widthPercent}%`,
                    height: `${sig.heightPercent}%`,
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSigId(sig.id);
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedSigId(sig.id);
                    setDragState({
                      mode: 'move',
                      sigId: sig.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: sig.xPercent,
                      origY: sig.yPercent,
                      origW: sig.widthPercent,
                      origH: sig.heightPercent,
                      aspectRatio: estAspect,
                    });
                  }}
                >
                  <img src={sig.dataUrl} alt="Placed signature" draggable={false} />

                  {isSelected && (
                    <>
                      <div
                        className="placed-sig-toolbar"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {onCyclePlacedSignatureShield && sig.rawDataUrl && (
                          <button
                            type="button"
                            className={`sig-mini-btn shield ${
                              sig.antiCopyConfig?.enabled ? 'active' : ''
                            }`}
                            onClick={() => onCyclePlacedSignatureShield(sig.id)}
                            title={t.vtCycleAntiCopyWatermark}
                          >
                            <ShieldCheck size={12} />
                            {!sig.antiCopyConfig?.enabled
                              ? 'Shield: Off'
                              : sig.antiCopyConfig.preset === 'forensic-shield'
                                ? 'Forensic'
                                : sig.antiCopyConfig.preset === 'banknote-guilloche'
                                  ? 'Guilloché'
                                  : 'Notary'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="sig-mini-btn embed"
                          onClick={() => onFlattenSignature(sig.id)}
                          title={t.vtEmbedPermanentlyIntoPage}
                        >
                          <Check size={13} /> Flatten
                        </button>
                        <button
                          type="button"
                          className="sig-mini-btn remove"
                          onClick={() => onRemovePlacedSignature(sig.id)}
                          title={t.vtRemovePlacedSignature}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      <div
                        className="sig-resize-handle"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDragState({
                            mode: 'resize',
                            sigId: sig.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: sig.xPercent,
                            origY: sig.yPercent,
                            origW: sig.widthPercent,
                            origH: sig.heightPercent,
                            aspectRatio: estAspect,
                          });
                        }}
                        title={t.vtDragToResizeSignature}
                      />
                    </>
                  )}
                </div>
              );
            })}
              </div>
              {readingLayout !== 'single' && (
                <div className="lazy-page-corner-badge active-corner">
                  <span>p.{activePageIndex + 1} · Active</span>
                </div>
              )}
            </div>

            {/* Two-Page Book Spread: Facing RIGHT page when active page is on the LEFT */}
            {readingLayout === 'spread' &&
              spreadInfo.rightPageIndex !== null &&
              spreadInfo.rightPageIndex !== activePageIndex &&
              pagesMeta[spreadInfo.rightPageIndex] && (
                <>
                  <div className="viewer-spread-spine" aria-hidden="true" />
                  <LazyPdfPageTile
                    key={`spread-r-${spreadInfo.rightPageIndex}`}
                    pdfProxy={pdfProxy}
                    docRevision={docRevision}
                    pageMeta={pagesMeta[spreadInfo.rightPageIndex]}
                    zoom={zoom}
                    readingTheme={readingTheme}
                    onActivate={() => {
                      if (spreadInfo.rightPageIndex === null) return;
                      scrollSpyTriggeredPageRef.current = spreadInfo.rightPageIndex;
                      onChangePage(spreadInfo.rightPageIndex);
                    }}
                    signaturesCount={
                      placedSignatures.filter((s) => s.pageIndex === spreadInfo.rightPageIndex)
                        .length
                    }
                    notesCount={
                      stickyNotes.filter((n) => n.pageIndex === spreadInfo.rightPageIndex).length
                    }
                  />
                </>
              )}

            {/* Continuous Scroll: Lazy pages AFTER the active interactive page */}
            {readingLayout === 'continuous' &&
              pagesMeta.slice(activePageIndex + 1).map((meta) => (
                <LazyPdfPageTile
                  key={meta.index}
                  pdfProxy={pdfProxy}
                  docRevision={docRevision}
                  pageMeta={meta}
                  zoom={zoom}
                  readingTheme={readingTheme}
                  onActivate={() => {
                    scrollSpyTriggeredPageRef.current = meta.index;
                    scrollSpyLockUntilRef.current = Date.now() + 450;
                    onChangePage(meta.index);
                  }}
                  signaturesCount={
                    placedSignatures.filter((s) => s.pageIndex === meta.index).length
                  }
                  notesCount={stickyNotes.filter((n) => n.pageIndex === meta.index).length}
                />
              ))}
          </div>
        </div>

        {/* Floating Bottom-Center Page & Zoom Pill */}
        <div className="floating-page-zoom-pill" role="toolbar" aria-label={t.vtPageNavigationAndZoom}>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            disabled={
              readingLayout === 'spread'
                ? spreadInfo.prevSpreadPage === null
                : activePageIndex <= 0
            }
            onClick={() =>
              jumpToPageAndScroll(
                readingLayout === 'spread' && spreadInfo.prevSpreadPage !== null
                  ? spreadInfo.prevSpreadPage
                  : activePageIndex - 1
              )
            }
            title={readingLayout === 'spread' ? 'Previous book spread' : 'Previous page'}
          >
            <ChevronLeft size={15} />
          </button>

          <span className="page-indicator">
            <input
              type="text"
              inputMode="numeric"
              className="page-jump-input"
              aria-label={t.vtCurrentPageNumber}
              value={pageJumpDraft}
              onChange={(e) => setPageJumpDraft(e.target.value.replace(/[^0-9]/g, ''))}
              onBlur={() => {
                const n = parseInt(pageJumpDraft, 10);
                if (Number.isFinite(n) && n >= 1 && n <= totalPages) {
                  jumpToPageAndScroll(n - 1);
                } else {
                  setPageJumpDraft(String(activePageIndex + 1));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const n = parseInt(pageJumpDraft, 10);
                  if (Number.isFinite(n) && n >= 1 && n <= totalPages) {
                    jumpToPageAndScroll(n - 1);
                  } else {
                    setPageJumpDraft(String(activePageIndex + 1));
                  }
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
            />
            <span className="page-total-slash">/ {totalPages}</span>
          </span>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            disabled={
              readingLayout === 'spread'
                ? spreadInfo.nextSpreadPage === null
                : activePageIndex >= totalPages - 1
            }
            onClick={() =>
              jumpToPageAndScroll(
                readingLayout === 'spread' && spreadInfo.nextSpreadPage !== null
                  ? spreadInfo.nextSpreadPage
                  : activePageIndex + 1
              )
            }
            title={readingLayout === 'spread' ? 'Next book spread' : 'Next page'}
          >
            <ChevronRight size={15} />
          </button>

          <div className="floating-pill-sep" />

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))))}
            title={t.vtZoomOut}
          >
            <ZoomOut size={14} />
          </button>
          <select
            className="zoom-preset-select"
            aria-label={t.vtZoomPreset}
            value="custom"
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'fit-width') handleFitWidth();
              else if (v === 'fit-page') handleFitPage();
              else {
                const parsed = parseFloat(v);
                if (Number.isFinite(parsed)) setZoom(parsed);
              }
            }}
          >
            <option value="custom">{Math.round(zoom * 100)}%</option>
            <option value="fit-width">{t.viewerFitWidth}</option>
            <option value="fit-page">{t.viewerFitPage}</option>
            <option value="0.5">50%</option>
            <option value="0.75">75%</option>
            <option value="1">100%</option>
            <option value="1.25">125%</option>
            <option value="1.5">150%</option>
            <option value="2">200%</option>
          </select>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setZoom((z) => Math.min(3.0, Number((z + 0.15).toFixed(2))))}
            title={t.vtZoomIn}
          >
            <ZoomIn size={14} />
          </button>

          <div className="floating-pill-sep hide-xs" />

          <button
            type="button"
            className="btn btn-ghost btn-icon hide-xs"
            onClick={() => handleFitWidth()}
            title={t.viewerFitWidth}
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon hide-xs"
            onClick={() => handleFitPage()}
            title={t.viewerFitPage}
          >
            <Minimize2 size={13} />
          </button>
        </div>
        </div>

        {/* Contextual Right Inspector: Direct Edit */}
        {toolMode === 'direct-edit' && isEditInspectorOpen && (
          <DirectEditInspector
            pageIndex={activePageIndex}
            pageWidthPt={currentMeta.width}
            pageHeightPt={currentMeta.height}
            elements={editElements}
            selectedIds={selectedEditIds}
            editingTextId={editingTextId}
            onSelectIds={setSelectedEditIds}
            onEditTextId={setEditingTextId}
            onChangeElements={onChangeEditElements}
            onCommitElementsChange={handleCommitEditElementsChange}
            onPushEditSnapshot={handlePushEditSnapshot}
            canUndo={editHistory.undoStack.length > 0}
            canRedo={editHistory.redoStack.length > 0}
            undoCount={editHistory.undoStack.length}
            onUndo={handleUndoDirectEdit}
            onRedo={handleRedoDirectEdit}
            vaultFonts={vaultFonts}
            fontPrefs={fontPrefs}
            onOpenFontVault={onOpenFontVault}
            onClose={() => setIsEditInspectorOpen(false)}
          />
        )}

        {/* Contextual Right Inspector: Forms, Autofill Profile & JSON/CSV Batch */}
        {toolMode === 'forms' && formInspectorTab !== 'none' && (
          <FormInspectorPanel
            pageIndex={activePageIndex}
            fields={formFields}
            selectedFieldId={selectedFormId}
            onSelectFieldId={setSelectedFormId}
            onChangeFields={onChangeFormFields}
            activeStampTool={activeFormStampTool}
            onChangeActiveStampTool={setActiveFormStampTool}
            activeStampColor={activeFormStampColor}
            onChangeActiveStampColor={setActiveFormStampColor}
            autofillProfile={autofillProfile}
            onChangeAutofillProfile={setAutofillProfile}
            vaultFonts={vaultFonts}
            fontPrefs={fontPrefs}
            onChangeFormFontId={onChangeFormFontId}
            onOpenFontVault={onOpenFontVault}
            activeTab={formInspectorTab}
            onChangeTab={setFormInspectorTab}
            onClose={() => setFormInspectorTab('none')}
            pdfBytes={pdfBytes}
            fileName={fileName}
            onToast={onToast}
          />
        )}

        {/* Phase 16 Live Quantity Takeoff & Count Tally Drawer */}
        {toolMode === 'measure' && isTakeoffOpen && (
          <MeasurementTakeoffDrawer
            fileName={fileName}
            items={measurements}
            calibrationsByPage={calibrationsByPage}
            pagesMeta={pagesMeta}
            selectedMeasurementId={selectedMeasureId}
            onSelectMeasurement={(id, pIdx) => {
              setSelectedMeasureId(id);
              if (pIdx !== activePageIndex) onChangePage(pIdx);
            }}
            onUpdateMeasurement={(id, patch) =>
              onChangeMeasurements(
                measurements.map((m) => (m.id === id ? { ...m, ...patch } : m))
              )
            }
            onDeleteMeasurement={(id) => {
              onChangeMeasurements(measurements.filter((m) => m.id !== id));
              if (selectedMeasureId === id) setSelectedMeasureId(null);
            }}
            onSelectCountCategory={(catId) => {
              setActiveCategoryId(catId);
              setActiveMeasureTool('count');
            }}
            onClose={() => setIsTakeoffOpen(false)}
            onToast={onToast}
          />
        )}
      </div>
    </div>
  );
};
