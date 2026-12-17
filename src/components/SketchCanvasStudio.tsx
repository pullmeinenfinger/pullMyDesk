import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpRight,
  Bold,
  BookOpen,
  BoxSelect,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Code2,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  Feather,
  FileOutput,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Frame,
  Grid3x3,
  Group,
  Hand,
  Highlighter,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  Layers,
  LayoutTemplate,
  Link2,
  ListChecks,
  Lock,
  Magnet,
  Maximize2,
  MousePointer2,
  Palette,
  PanelLeftClose,
  PanelRightClose,
  PenTool,
  Pencil,
  Pipette,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Shapes,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Square,
  Star,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Unlink2,
  Unlock,
  X,
} from 'lucide-react';
import { useUiPreferences } from '../i18n/I18nContext';
import type {
  PdfExcerptLinkMeta,
  PendingPdfExcerptPayload,
  SketchArtboardGuides,
  SketchBackdropTheme,
  SketchBezierNode,
  SketchBlendMode,
  SketchBoardDocument,
  SketchCanvasItem,
  SketchCodeLanguage,
  SketchConnectorBinding,
  SketchConnectorRouteStyle,
  SketchDashStyle,
  SketchFillMode,
  SketchImageFitMode,
  SketchInkSample,
  SketchNotebook,
  SketchNotebookSection,
  SketchPagePresetId,
  SketchStickyColorId,
  SketchTextAlign,
  SketchToolId,
  VaultFontEntry,
} from '../types/pdf';
import { openPdfForRendering } from '../services/pdfEngine';
import {
  ensureVaultFontBytes,
  loadAllVaultFonts,
  resolveLiveCssFontFamily,
} from '../services/fontVaultEngine';
import {
  IMAGE_MASK_SHAPE_OPTIONS,
  PRINT_PAGE_PRESETS,
  PUBLICATION_STARTER_TEMPLATES,
  SKETCH_DOT_GRID_STEP,
  buildImageMaskSvgPath,
  collectMagneticSnapTargets,
  computeArtboardGuideGeometry,
  createDefaultArtboardGuides,
  createPrintArtboardItem,
  exportSketchBoardToVectorPdfBytes,
  findStoryHeadId,
  getPrintPagePreset,
  instantiatePublicationStarter,
  layoutLinkedTextStories,
  snapPointToTargets,
  snapRectMove,
  svgPreserveAspectForFit,
  wouldCreateLinkCycle,
  type MagneticSnapKind,
  type PublicationStarterId,
} from '../services/sketchPublicationEngine';
import {
  buildBezierSvgPath,
  buildStarPolygonPoints,
  buildStylusInkSvgPath,
  computeBezierBounds,
  computeInkBounds,
  computeItemsWorldBounds,
  createStarterSketchBoard,
  dashArrayForStyle,
  deleteSketchBoardById,
  exportSketchBoardToPdfBytes,
  exportSketchRegionToSvgString,
  loadAllSketchBoards,
  renderPdfPagesAsSketchArtboards,
  renderSvgRegionToPngBytes,
  saveSketchBoard,
  type PrintoutArrangement,
} from '../services/sketchCanvasEngine';
import {
  SKETCH_GRADIENT_PRESETS,
  SKETCH_STENCILS,
  buildConnectorPathData,
  computeBooleanShapeOperation,
  computeLinearGradientCoords,
  createMagneticConnectorItem,
  createPdfExcerptCanvasItem,
  findNearestMagneticPort,
  getItemAnchorPorts,
  instantiateStencilItem,
  isConnectableItem,
  resolveConnectorGeometry,
  resolveItemSvgFillPaint,
  sampleCanvasColorAtWorldPoint,
  type BooleanShapeOp,
  type StencilCategory,
  type WorldPortPoint,
} from '../services/sketchProEngine';
import {
  alignSelectedItems,
  cloneSelectedItemsWithRemappedBindings,
  computeSelectionBounds,
  distributeSelectedItems,
  expandSelectionWithGroups,
  findItemsInMarquee,
  groupSelectedItems,
  matchSelectedItemsSize,
  translateSketchItem,
  ungroupSelectedItems,
  type SketchAlignMode,
  type SketchDistributeAxis,
  type WorldRect,
} from '../services/sketchLayoutOps';
import {
  CODE_LANGUAGE_OPTIONS,
  CODE_THEME_PALETTES,
  ENGINEERING_FORMULA_PRESETS,
  MATH_QUICK_SYMBOLS,
  STICKY_NOTE_ORDER,
  STICKY_NOTE_THEMES,
  createChecklistItem,
  createCodeBlockItem,
  createEngineeringNotebookStarterItems,
  createMathBlockItem,
  createQuickTextItem,
  createStickyNoteItem,
  detectPastedCodeSnippet,
  formatEngineeringMathExpr,
  tokenizeCodeLine,
} from '../services/sketchNotesEngine';
import {
  NOTEBOOK_ACCENT_COLORS,
  computeFitSectionBounds,
  createNotebook,
  createNotebookSection,
  createSectionFrameItem,
  findEnclosingSectionAtPoint,
  findSectionChildren,
  insertSectionFrameBehindForeground,
  loadAndReconcileNotebookHierarchy,
  reconcileItemSectionBindings,
  saveNotebookHierarchy,
  searchCanvasItems,
  type CanvasSearchFilter,
  type CanvasSearchMatch,
} from '../services/sketchNotebookEngine';

interface SketchCanvasStudioProps {
  activePdfProxy: PDFDocumentProxy | null;
  activePdfFileName: string;
  selectedPdfPages: number[];
  pendingPrintoutRequest: { id: string; arrangement: PrintoutArrangement } | null;
  onConsumePrintoutRequest: () => void;
  pendingPdfExcerpt?: PendingPdfExcerptPayload | null;
  onConsumePendingPdfExcerpt?: () => void;
  onJumpToPdfExcerpt?: (meta: PdfExcerptLinkMeta) => void;
  onOpenExportedPdfInEditor: (bytes: Uint8Array, name: string) => void;
  onSendExportedPdfToPrepress?: (bytes: Uint8Array, name: string) => void;
  onTileBoardInPrintStudio?: (bytes: Uint8Array, name: string) => void;
  onToast: (msg: string) => void;
}

const MiniLayoutThumb: React.FC<{ id: PublicationStarterId; accent: string }> = ({ id, accent }) => {
  if (id === 'mag-feature-spread') {
    return (
      <svg viewBox="0 0 88 58" className="layout-starter-thumb" aria-hidden="true">
        <rect x="4" y="4" width="80" height="50" rx="2" fill="#faf8f4" stroke="#cbd5e1" strokeWidth="1" />
        <line x1="44" y1="4" x2="44" y2="54" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 2" />
        <rect x="8" y="9" width="32" height="20" rx="1.5" fill="#cbd5e1" />
        <rect x="8" y="32" width="12" height="2.5" rx="0.8" fill={accent} />
        <rect x="8" y="37" width="30" height="3.5" fill="#1e293b" />
        <rect x="8" y="43" width="15" height="8" fill="#94a3b8" opacity="0.55" />
        <rect x="25" y="43" width="15" height="8" fill="#94a3b8" opacity="0.55" />
        <circle cx="64" cy="21" r="8" fill="#dbeafe" stroke={accent} strokeWidth="1" />
        <rect x="48" y="9" width="10" height="26" fill="#94a3b8" opacity="0.45" />
        <rect x="70" y="9" width="10" height="26" fill="#94a3b8" opacity="0.45" />
        <rect x="48" y="39" width="20" height="11" rx="1.5" fill="#e0e7ff" />
        <path d="M71 50 L71 44 A4.5 4.5 0 0 1 80 44 L80 50 Z" fill="#fed7aa" />
      </svg>
    );
  }
  if (id === 'event-flyer') {
    return (
      <svg viewBox="0 0 88 58" className="layout-starter-thumb" aria-hidden="true">
        <rect x="24" y="3" width="40" height="52" rx="2" fill="#fdf6ec" stroke="#cbd5e1" strokeWidth="1" />
        <rect x="24" y="3" width="40" height="8" fill="#1c1917" />
        <path d="M33 30 L33 21 A11 10 0 0 1 55 21 L55 30 Z" fill="#fed7aa" stroke={accent} strokeWidth="1" />
        <circle cx="56" cy="17" r="4.5" fill={accent} />
        <rect x="29" y="34" width="30" height="3.5" fill="#1c1917" />
        <rect x="33" y="39" width="22" height="2.2" fill={accent} />
        <rect x="29" y="44" width="13" height="3" fill="#94a3b8" />
        <rect x="46" y="44" width="13" height="3" fill="#94a3b8" />
        <rect x="24" y="49" width="40" height="6" fill={accent} />
      </svg>
    );
  }
  if (id === 'mag-cover') {
    return (
      <svg viewBox="0 0 88 58" className="layout-starter-thumb" aria-hidden="true">
        <rect x="23" y="3" width="42" height="52" rx="2" fill="#115e59" stroke="#cbd5e1" strokeWidth="1" />
        <rect x="23" y="3" width="42" height="14" fill="#042f2e" />
        <rect x="27" y="8" width="34" height="5.5" fill="#f0fdfa" />
        <circle cx="56" cy="24" r="5" fill="#f59e0b" />
        <rect x="27" y="32" width="16" height="12" rx="1" fill="#042f2e" />
        <rect x="27" y="46" width="26" height="6" rx="1" fill="#f0fdfa" />
        <rect x="55" y="46" width="7" height="6" fill="#ffffff" />
      </svg>
    );
  }
  if (id === 'trifold-brochure') {
    return (
      <svg viewBox="0 0 88 58" className="layout-starter-thumb" aria-hidden="true">
        <rect x="6" y="6" width="76" height="46" rx="2" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1" />
        <rect x="6" y="6" width="25.3" height="12" fill="#eef2ff" />
        <rect x="10" y="21" width="17" height="12" fill="#94a3b8" opacity="0.5" />
        <rect x="10" y="36" width="17" height="12" rx="2" fill="#e0e7ff" />
        <circle cx="44" cy="19" r="7" fill="#dbeafe" stroke={accent} strokeWidth="0.9" />
        <rect x="35" y="29" width="18" height="19" fill="#94a3b8" opacity="0.5" />
        <rect x="56.7" y="6" width="25.3" height="46" fill="#312e81" />
        <path d="M61 42 L61 30 A8.5 8 0 0 1 78 30 L78 42 Z" fill={accent} stroke="#a5b4fc" strokeWidth="0.8" />
        <line x1="31.3" y1="6" x2="31.3" y2="52" stroke="#f59e0b" strokeWidth="0.8" strokeDasharray="2 2" />
        <line x1="56.7" y1="6" x2="56.7" y2="52" stroke="#f59e0b" strokeWidth="0.8" strokeDasharray="2 2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 88 58" className="layout-starter-thumb" aria-hidden="true">
      <rect x="24" y="3" width="40" height="52" rx="2" fill="#fffbeb" stroke="#cbd5e1" strokeWidth="1" />
      <rect x="24" y="3" width="40" height="9" fill={accent} />
      <rect x="27" y="15" width="21" height="21" rx="2" fill="#fde68a" />
      <polygon points="56,15 61,18 61,23 56,26 51,23 51,18" fill="#ffe4e6" />
      <polygon points="56,27 61,32 56,37 51,32" fill="#fed7aa" />
      <rect x="27" y="39" width="16" height="7" fill="#94a3b8" opacity="0.55" />
      <rect x="45" y="39" width="16" height="7" fill="#94a3b8" opacity="0.55" />
      <rect x="27" y="48" width="34" height="4.5" rx="1" fill="#1c1917" />
    </svg>
  );
};

const QUICK_PRINT_PRESET_IDS: Array<Exclude<SketchPagePresetId, 'custom'>> = [
  'a4-portrait',
  'a5-portrait',
  'letter-portrait',
  'a4-spread',
  'trifold-a4',
  'a3-poster',
  'dl-flyer',
  'square-social',
];

const SKETCH_SWATCHES = [
  '#0f172a',
  '#ffffff',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#10b981',
  '#06b6d4',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
];

function triggerFileDownload(bytes: Uint8Array, name: string, mime: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

type ItemMoveSnapshot = {
  x: number;
  y: number;
  arrowEnd?: { x2: number; y2: number };
  bezierNodes?: SketchBezierNode[];
  inkPoints?: SketchInkSample[];
};

type ActiveInteraction =
  | { kind: 'none' }
  | { kind: 'panning'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | {
      kind: 'marquee-selecting';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      additive: boolean;
      baseIds: string[];
    }
  | {
      kind: 'moving-items';
      itemIds: string[];
      startWorldX: number;
      startWorldY: number;
      origBounds: WorldRect;
      origSnapshots: Record<string, ItemMoveSnapshot>;
      preDragItems: SketchCanvasItem[];
      hasMoved: boolean;
    }
  | {
      kind: 'resizing-item';
      itemId: string;
      corner: 'nw' | 'ne' | 'sw' | 'se';
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      preDragItems: SketchCanvasItem[];
      hasResized: boolean;
    }
  | {
      kind: 'rotating-item';
      itemId: string;
      centerX: number;
      centerY: number;
      preDragItems: SketchCanvasItem[];
      hasRotated: boolean;
    }
  | {
      kind: 'creating-shape';
      tool: 'artboard' | 'rect' | 'ellipse' | 'star' | 'arrow' | 'image-frame' | 'text' | 'section-frame';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      connectorStart?: SketchConnectorBinding;
      connectorEnd?: SketchConnectorBinding;
    }
  | {
      kind: 'drawing-ink';
      preset: 'fineliner' | 'calligraphy' | 'marker' | 'highlighter';
      samples: SketchInkSample[];
    }
  | {
      kind: 'pulling-bezier-handle';
      nodeIndex: number;
    }
  | {
      kind: 'erasing';
    };

export const SketchCanvasStudio: React.FC<SketchCanvasStudioProps> = ({
  activePdfProxy,
  activePdfFileName,
  selectedPdfPages,
  pendingPrintoutRequest,
  onConsumePrintoutRequest,
  pendingPdfExcerpt,
  onConsumePendingPdfExcerpt,
  onJumpToPdfExcerpt,
  onOpenExportedPdfInEditor,
  onSendExportedPdfToPrepress,
  onTileBoardInPrintStudio,
  onToast,
}) => {
  const { t } = useUiPreferences();
  const [boards, setBoards] = useState<SketchBoardDocument[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string>('');
  // Notebook -> Section -> Page (Canvas) hierarchy state
  const [notebooks, setNotebooks] = useState<SketchNotebook[]>([]);
  const [sections, setSections] = useState<SketchNotebookSection[]>([]);
  const [renamingTreeNode, setRenamingTreeNode] = useState<{
    kind: 'notebook' | 'section';
    id: string;
    draft: string;
  } | null>(null);
  // Drawable Canvas Section hover highlight & Ctrl+F infinite canvas search
  const [hoveredDropSectionId, setHoveredDropSectionId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFilter, setSearchFilter] = useState<CanvasSearchFilter>('all');
  const [searchActiveIdx, setSearchActiveIdx] = useState<number>(0);
  const [searchFlashItemId, setSearchFlashItemId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tool, setTool] = useState<SketchToolId>('select');
  const clipboardRef = useRef<SketchCanvasItem[]>([]);
  const pasteCountRef = useRef<number>(0);
  const lastCopyWasInternalRef = useRef<boolean>(false);

  // Freeform Engineering Notetaking state (inline editing, defaults, copy feedback)
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineChecklistDraft, setInlineChecklistDraft] = useState<string>('');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [defaultStickyColor, setDefaultStickyColor] = useState<SketchStickyColorId>('butter');
  const [defaultCodeLang, setDefaultCodeLang] = useState<SketchCodeLanguage>('python');
  const inlineTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const quickImageInputRef = useRef<HTMLInputElement | null>(null);

  // Phase 17 & Module 3 state (Layers / Stencils / Layouts tabs, Magnetic Ports, Guides, Export Mode)
  const [leftTab, setLeftTab] = useState<'layers' | 'stencils' | 'layouts'>('layers');
  const [stencilCategory, setStencilCategory] = useState<StencilCategory>('Flowchart');
  const [hoveredPort, setHoveredPort] = useState<WorldPortPoint | null>(null);
  const [defaultConnectorStyle, setDefaultConnectorStyle] =
    useState<SketchConnectorRouteStyle>('curved');
  const [showGuidesGlobal, setShowGuidesGlobal] = useState<boolean>(true);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [snapToGuidesOpt, setSnapToGuidesOpt] = useState<boolean>(true);
  const [snapToLayersOpt, setSnapToLayersOpt] = useState<boolean>(true);
  const [snapToBaselineOpt, setSnapToBaselineOpt] = useState<boolean>(true);
  const [snapToDotGridOpt, setSnapToDotGridOpt] = useState<boolean>(true);
  const [isSnapMenuOpen, setIsSnapMenuOpen] = useState<boolean>(false);
  const [isPagesMenuOpen, setIsPagesMenuOpen] = useState<boolean>(false);
  const [exportRenderMode, setExportRenderMode] = useState<'vector' | 'raster'>('vector');
  const [exportDpi, setExportDpi] = useState<number>(300);
  const [exportIncludeBleed, setExportIncludeBleed] = useState<boolean>(true);
  const [vaultFonts, setVaultFonts] = useState<VaultFontEntry[]>([]);
  const [replaceImageTargetId, setReplaceImageTargetId] = useState<string | null>(null);
  const replaceImageInputRef = useRef<HTMLInputElement | null>(null);

  // Panels & Ergonomics
  const [leftOpen, setLeftOpen] = useState<boolean>(() => window.innerWidth >= 980);
  const [rightOpen, setRightOpen] = useState<boolean>(() => window.innerWidth >= 1120);
  const [palmRejectionStylusOnly, setPalmRejectionStylusOnly] = useState<boolean>(false);
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const [isPrintoutMenuOpen, setIsPrintoutMenuOpen] = useState<boolean>(false);
  const [busyText, setBusyText] = useState<string>('');

  // Default Drawing / Vector Style when creating new shapes & strokes
  const [defaultStrokeColor, setDefaultStrokeColor] = useState<string>('#2563eb');
  const [defaultFillColor, setDefaultFillColor] = useState<string>('#dbeafe');
  const [defaultFillEnabled, setDefaultFillEnabled] = useState<boolean>(true);
  const [defaultStrokeWidth, setDefaultStrokeWidth] = useState<number>(3);

  // Active in-progress Cubic Bezier path
  const [draftBezierNodes, setDraftBezierNodes] = useState<SketchBezierNode[]>([]);

  // Live Smart Alignment Snap Guides (color-coded by kind) + Cursor World Readout
  const [snapGuides, setSnapGuides] = useState<{
    verticalX?: number;
    horizontalY?: number;
    verticalKind?: MagneticSnapKind;
    horizontalKind?: MagneticSnapKind;
  }>({});
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [interaction, setInteraction] = useState<ActiveInteraction>({ kind: 'none' });

  // Local Undo / Redo for active board items
  const [boardUndo, setBoardUndo] = useState<SketchCanvasItem[][]>([]);
  const [boardRedo, setBoardRedo] = useState<SketchCanvasItem[][]>([]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const externalPdfInputRef = useRef<HTMLInputElement | null>(null);
  const boardFileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  // Load persisted Sketch boards + Notebook/Section hierarchy + Unicode Font Vault entries on mount
  useEffect(() => {
    loadAllSketchBoards().then((loaded) => {
      const { hierarchy, reconciledBoards, boardsChanged } =
        loadAndReconcileNotebookHierarchy(loaded);
      setNotebooks(hierarchy.notebooks);
      setSections(hierarchy.sections);
      setBoards(reconciledBoards);
      if (reconciledBoards[0]) setActiveBoardId(reconciledBoards[0].id);
      if (boardsChanged) {
        reconciledBoards.forEach((b) => {
          saveSketchBoard(b).catch(() => {});
        });
      }
    });
    loadAllVaultFonts()
      .then((fonts) => {
        setVaultFonts(fonts);
        for (const f of fonts) {
          if (f.source === 'imported') {
            ensureVaultFontBytes(f).catch(() => {});
          }
        }
      })
      .catch(() => {});
  }, []);

  const persistHierarchy = useCallback(
    (nextNotebooks: SketchNotebook[], nextSections: SketchNotebookSection[]) => {
      setNotebooks(nextNotebooks);
      setSections(nextSections);
      saveNotebookHierarchy({ notebooks: nextNotebooks, sections: nextSections });
    },
    []
  );

  const handleAddNotebook = useCallback(() => {
    const color = NOTEBOOK_ACCENT_COLORS[notebooks.length % NOTEBOOK_ACCENT_COLORS.length];
    const nb = createNotebook(`Notebook ${notebooks.length + 1}`, color);
    const sec = createNotebookSection(nb.id, 'Section 1', color);
    persistHierarchy([...notebooks, nb], [...sections, sec]);
    setRenamingTreeNode({ kind: 'notebook', id: nb.id, draft: nb.name });
  }, [notebooks, sections, persistHierarchy]);

  const handleAddSectionToNotebook = useCallback(
    (notebookId: string) => {
      const nb = notebooks.find((n) => n.id === notebookId);
      const nbSections = sections.filter((s) => s.notebookId === notebookId);
      const color = NOTEBOOK_ACCENT_COLORS[nbSections.length % NOTEBOOK_ACCENT_COLORS.length];
      const sec = createNotebookSection(notebookId, `Section ${nbSections.length + 1}`, color);
      const nextNotebooks = nb && !nb.expanded
        ? notebooks.map((n) => (n.id === notebookId ? { ...n, expanded: true } : n))
        : notebooks;
      persistHierarchy(nextNotebooks, [...sections, sec]);
      setRenamingTreeNode({ kind: 'section', id: sec.id, draft: sec.name });
    },
    [notebooks, sections, persistHierarchy]
  );

  const handleCreatePageInSection = useCallback(
    async (notebookId: string, sectionId: string) => {
      const secPages = boards.filter((b) => b.sectionId === sectionId);
      const nb = createStarterSketchBoard(`Page ${secPages.length + 1}`);
      nb.notebookId = notebookId;
      nb.sectionId = sectionId;
      nb.backdrop = 'eng-grid';
      nb.items = [];
      await saveSketchBoard(nb);
      setBoards((prev) => [nb, ...prev]);
      setActiveBoardId(nb.id);
      setSelectedIds([]);
      setBoardUndo([]);
      setBoardRedo([]);
      // Ensure parent notebook & section are expanded
      persistHierarchy(
        notebooks.map((n) => (n.id === notebookId ? { ...n, expanded: true } : n)),
        sections.map((s) => (s.id === sectionId ? { ...s, expanded: true } : s))
      );
      onToast(t.canvasPageCreatedToast);
    },
    [boards, notebooks, sections, persistHierarchy, onToast, t.canvasPageCreatedToast]
  );

  const handleDeleteNotebook = useCallback(
    async (notebookId: string) => {
      if (notebooks.length <= 1) return;
      const remainingNotebooks = notebooks.filter((n) => n.id !== notebookId);
      const removedSecIds = new Set(
        sections.filter((s) => s.notebookId === notebookId).map((s) => s.id)
      );
      const remainingSections = sections.filter((s) => s.notebookId !== notebookId);
      const fallbackSec = remainingSections[0];
      if (!fallbackSec) return;
      // Re-home any pages in deleted notebook into fallback section so user never loses work accidentally
      const updatedBoards = boards.map((b) =>
        b.notebookId === notebookId || (b.sectionId && removedSecIds.has(b.sectionId))
          ? { ...b, notebookId: fallbackSec.notebookId, sectionId: fallbackSec.id }
          : b
      );
      setBoards(updatedBoards);
      updatedBoards.forEach((b) => saveSketchBoard(b).catch(() => {}));
      persistHierarchy(remainingNotebooks, remainingSections);
    },
    [notebooks, sections, boards, persistHierarchy]
  );

  const handleDeleteSection = useCallback(
    async (sectionId: string) => {
      const target = sections.find((s) => s.id === sectionId);
      if (!target) return;
      const siblingSections = sections.filter(
        (s) => s.notebookId === target.notebookId && s.id !== sectionId
      );
      if (siblingSections.length === 0) return;
      const fallbackSec = siblingSections[0];
      const nextSections = sections.filter((s) => s.id !== sectionId);
      const updatedBoards = boards.map((b) =>
        b.sectionId === sectionId ? { ...b, sectionId: fallbackSec.id } : b
      );
      setBoards(updatedBoards);
      updatedBoards.forEach((b) => saveSketchBoard(b).catch(() => {}));
      persistHierarchy(notebooks, nextSections);
    },
    [sections, notebooks, boards, persistHierarchy]
  );

  const commitTreeNodeRename = useCallback(() => {
    if (!renamingTreeNode) return;
    const trimmed = renamingTreeNode.draft.trim();
    if (trimmed) {
      if (renamingTreeNode.kind === 'notebook') {
        persistHierarchy(
          notebooks.map((n) => (n.id === renamingTreeNode.id ? { ...n, name: trimmed } : n)),
          sections
        );
      } else {
        persistHierarchy(
          notebooks,
          sections.map((s) => (s.id === renamingTreeNode.id ? { ...s, name: trimmed } : s))
        );
      }
    }
    setRenamingTreeNode(null);
  }, [renamingTreeNode, notebooks, sections, persistHierarchy]);

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) || boards[0] || null,
    [boards, activeBoardId]
  );

  // Live Multi-Column Linked Text Flow, Text Wrap & Drop Cap Layouts
  const storyLayouts = useMemo(
    () => layoutLinkedTextStories(activeBoard?.items ?? []),
    [activeBoard?.items]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedItems = useMemo(
    () => (activeBoard ? activeBoard.items.filter((i) => selectedIdSet.has(i.id)) : []),
    [activeBoard, selectedIdSet]
  );

  const selectedItem = selectedItems[0] || null;
  const secondarySelectedItem = selectedItems.length === 2 ? selectedItems[1] : null;
  const selectedBounds = useMemo(() => computeSelectionBounds(selectedItems), [selectedItems]);
  const hasGroupedSelection = useMemo(
    () => selectedItems.some((i) => Boolean(i.groupId)),
    [selectedItems]
  );

  const setSingleSelection = useCallback((id: string | null) => {
    setSelectedIds(id ? [id] : []);
  }, []);

  const selectOrToggleItem = useCallback(
    (itemId: string, opts?: { shift?: boolean; alt?: boolean }) => {
      if (!activeBoard) return;
      const expanded = opts?.alt
        ? [itemId]
        : expandSelectionWithGroups(activeBoard.items, [itemId]);
      if (opts?.shift) {
        setSelectedIds((prev) => {
          const prevSet = new Set(prev);
          const allPresent = expanded.every((id) => prevSet.has(id));
          if (allPresent) {
            return prev.filter((id) => !expanded.includes(id));
          }
          return Array.from(new Set([...prev, ...expanded]));
        });
      } else {
        setSelectedIds(expanded);
      }
    },
    [activeBoard]
  );

  // Debounced auto-save into IndexedDB whenever activeBoard changes
  const updateActiveBoard = useCallback(
    (
      updater: (prev: SketchBoardDocument) => SketchBoardDocument,
      recordHistory = false
    ) => {
      setBoards((prevBoards) =>
        prevBoards.map((b) => {
          if (b.id !== (activeBoard?.id || '')) return b;
          if (recordHistory) {
            setBoardUndo((u) => [...u.slice(-24), b.items]);
            setBoardRedo([]);
          }
          const updated = updater(b);
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            saveSketchBoard(updated);
          }, 260);
          return updated;
        })
      );
    },
    [activeBoard?.id]
  );

  const handleBoardUndo = useCallback(() => {
    if (!activeBoard || boardUndo.length === 0) return;
    const prevItems = boardUndo[boardUndo.length - 1];
    setBoardUndo((u) => u.slice(0, -1));
    setBoardRedo((r) => [...r, activeBoard.items]);
    updateActiveBoard((b) => ({ ...b, items: prevItems }), false);
  }, [activeBoard, boardUndo, updateActiveBoard]);

  const handleBoardRedo = useCallback(() => {
    if (!activeBoard || boardRedo.length === 0) return;
    const nextItems = boardRedo[boardRedo.length - 1];
    setBoardRedo((r) => r.slice(0, -1));
    setBoardUndo((u) => [...u, activeBoard.items]);
    updateActiveBoard((b) => ({ ...b, items: nextItems }), false);
  }, [activeBoard, boardRedo, updateActiveBoard]);

  // Finish any in-progress Cubic Bezier path cleanly
  const commitDraftBezier = useCallback(
    (closed: boolean) => {
      if (draftBezierNodes.length < 2) {
        setDraftBezierNodes([]);
        return;
      }
      const bounds = computeBezierBounds(draftBezierNodes);
      const newBezier: SketchCanvasItem = {
        id: crypto.randomUUID(),
        name: closed ? 'Closed Bezier Shape' : 'Bezier Vector Curve',
        kind: 'bezier',
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        rotation: 0,
        cornerRadius: 0,
        fillEnabled: closed && defaultFillEnabled,
        fillColor: defaultFillColor,
        fillOpacity: 0.25,
        strokeEnabled: true,
        strokeColor: defaultStrokeColor,
        strokeWidth: defaultStrokeWidth,
        dashStyle: 'solid',
        shadowEnabled: false,
        shadowBlur: 12,
        shadowOffsetY: 4,
        shadowColor: 'rgba(0,0,0,0.2)',
        opacity: 1,
        blendMode: 'normal',
        visible: true,
        locked: false,
        bezierClosed: closed,
        bezierNodes: draftBezierNodes,
      };
      setDraftBezierNodes([]);
      updateActiveBoard((b) => ({ ...b, items: [...b.items, newBezier] }), true);
      setSingleSelection(newBezier.id);
      setTool('select');
    },
    [
      draftBezierNodes,
      defaultFillEnabled,
      defaultFillColor,
      defaultStrokeColor,
      defaultStrokeWidth,
      updateActiveBoard,
      setSingleSelection,
    ]
  );

  /* ---------------- Multi-Select, Group, Align, Distribute & Clipboard Actions ---------------- */
  const handleDeleteSelected = useCallback(() => {
    if (!activeBoard || selectedIds.length === 0) return;
    const delSet = new Set(selectedIds);
    updateActiveBoard(
      (b) => ({ ...b, items: b.items.filter((i) => !delSet.has(i.id) || i.locked) }),
      true
    );
    setSelectedIds([]);
  }, [activeBoard, selectedIds, updateActiveBoard]);

  const handleDuplicateSelected = useCallback(() => {
    if (!activeBoard || selectedItems.length === 0) return;
    const clones = cloneSelectedItemsWithRemappedBindings(selectedItems, 28, 28);
    updateActiveBoard((b) => ({ ...b, items: [...b.items, ...clones] }), true);
    setSelectedIds(clones.map((c) => c.id));
    onToast(
      clones.length > 1
        ? `Duplicated ${clones.length} layers (groups & connectors preserved)`
        : `Duplicated "${selectedItems[0].name}"`
    );
  }, [activeBoard, selectedItems, updateActiveBoard, onToast]);

  const handleCopySelected = useCallback(() => {
    if (selectedItems.length === 0) return;
    clipboardRef.current = JSON.parse(JSON.stringify(selectedItems));
    pasteCountRef.current = 0;
    lastCopyWasInternalRef.current = true;
    onToast(
      `Copied ${selectedItems.length} layer${selectedItems.length > 1 ? 's' : ''} to Canvas Clipboard`
    );
  }, [selectedItems, onToast]);

  const handlePasteClipboard = useCallback(() => {
    if (!activeBoard || clipboardRef.current.length === 0) return;
    pasteCountRef.current += 1;
    const step = pasteCountRef.current * 24;
    const clones = cloneSelectedItemsWithRemappedBindings(clipboardRef.current, step, step);
    updateActiveBoard((b) => ({ ...b, items: [...b.items, ...clones] }), true);
    setSelectedIds(clones.map((c) => c.id));
    onToast(`Pasted ${clones.length} layer${clones.length > 1 ? 's' : ''}`);
  }, [activeBoard, updateActiveBoard, onToast]);

  // Clear internal-copy preference when user switches windows (so screenshots/code copied externally paste cleanly!)
  useEffect(() => {
    const onBlur = () => {
      lastCopyWasInternalRef.current = false;
    };
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, []);

  // Auto-focus inline note/code/text editor when opened
  useEffect(() => {
    if (!inlineEditId) return;
    const tid = window.setTimeout(() => {
      const el = inlineTextareaRef.current;
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, 15);
    return () => window.clearTimeout(tid);
  }, [inlineEditId]);

  const toggleChecklistEntry = useCallback(
    (itemId: string, entryId: string) => {
      updateActiveBoard(
        (b) => ({
          ...b,
          items: b.items.map((it) => {
            if (it.id !== itemId || it.kind !== 'checklist' || it.locked) return it;
            return {
              ...it,
              checklistItems: (it.checklistItems || []).map((entry) =>
                entry.id === entryId ? { ...entry, checked: !entry.checked } : entry
              ),
            };
          }),
        }),
        true
      );
    },
    [updateActiveBoard]
  );

  const handleCopyCodeBlockText = useCallback(
    (item: SketchCanvasItem) => {
      const txt = item.textContent || '';
      if (!txt) return;
      try {
        navigator.clipboard?.writeText(txt).catch(() => {});
      } catch {
        /* ignore clipboard failure */
      }
      setCopiedCodeId(item.id);
      window.setTimeout(() => setCopiedCodeId((cur) => (cur === item.id ? null : cur)), 1500);
      onToast(t.canvasCodeCopiedToast);
    },
    [onToast, t.canvasCodeCopiedToast]
  );

  const handleGroupSelected = useCallback(() => {
    if (!activeBoard || selectedIds.length < 2) return;
    const newGroupId = `grp-${crypto.randomUUID().slice(0, 8)}`;
    updateActiveBoard(
      (b) => ({ ...b, items: groupSelectedItems(b.items, selectedIds, newGroupId) }),
      true
    );
    onToast(`Grouped ${selectedIds.length} layers (Alt+Click to deep-select inside group)`);
  }, [activeBoard, selectedIds, updateActiveBoard, onToast]);

  const handleUngroupSelected = useCallback(() => {
    if (!activeBoard || selectedIds.length === 0) return;
    updateActiveBoard(
      (b) => ({ ...b, items: ungroupSelectedItems(b.items, selectedIds) }),
      true
    );
    onToast('Ungrouped selection');
  }, [activeBoard, selectedIds, updateActiveBoard, onToast]);

  const handleAlignSelected = useCallback(
    (mode: SketchAlignMode) => {
      if (!activeBoard || selectedIds.length === 0) return;
      updateActiveBoard(
        (b) => ({ ...b, items: alignSelectedItems(b.items, selectedIds, mode) }),
        true
      );
    },
    [activeBoard, selectedIds, updateActiveBoard]
  );

  const handleDistributeSelected = useCallback(
    (axis: SketchDistributeAxis) => {
      if (!activeBoard || selectedIds.length < 3) return;
      updateActiveBoard(
        (b) => ({ ...b, items: distributeSelectedItems(b.items, selectedIds, axis) }),
        true
      );
      onToast(
        axis === 'horizontal'
          ? `Distributed ${selectedIds.length} layers evenly horizontally`
          : `Distributed ${selectedIds.length} layers evenly vertically`
      );
    },
    [activeBoard, selectedIds, updateActiveBoard, onToast]
  );

  const handleMatchSelectedSize = useCallback(
    (dim: 'width' | 'height' | 'both') => {
      if (!activeBoard || selectedIds.length < 2) return;
      updateActiveBoard(
        (b) => ({ ...b, items: matchSelectedItemsSize(b.items, selectedIds, dim) }),
        true
      );
    },
    [activeBoard, selectedIds, updateActiveBoard]
  );

  const handleNudgeSelected = useCallback(
    (dx: number, dy: number) => {
      if (!activeBoard || selectedIds.length === 0) return;
      const moveSet = new Set(selectedIds);
      updateActiveBoard(
        (b) => ({
          ...b,
          items: b.items.map((it) =>
            moveSet.has(it.id) && !it.locked ? translateSketchItem(it, dx, dy) : it
          ),
        }),
        true
      );
    },
    [activeBoard, selectedIds, updateActiveBoard]
  );

  // Keyboard shortcuts inside Sketch Canvas (V, H, P, R, O, L, T, E, Spacebar pan, Enter/Esc Bezier,
  // Del, Ctrl+Z/Y, Ctrl+A, Ctrl+G/Shift+G, Ctrl+D, Ctrl+C/V, Arrow-key nudge)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        setSpacePressed(true);
      }
      if (e.key === 'Enter' && tool === 'bezier-pen' && draftBezierNodes.length >= 2) {
        e.preventDefault();
        commitDraftBezier(false);
        return;
      }
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (inlineEditId) setInlineEditId(null);
        else if (draftBezierNodes.length > 0) setDraftBezierNodes([]);
        else setSelectedIds([]);
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (mod && lower === 'f') {
        e.preventDefault();
        e.stopPropagation();
        setSearchOpen(true);
        setSearchActiveIdx(0);
        window.setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 20);
        return;
      }

      if (mod && lower === 'z' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        handleBoardUndo();
        return;
      }
      if ((mod && lower === 'y') || (mod && e.shiftKey && lower === 'z')) {
        e.preventDefault();
        e.stopPropagation();
        handleBoardRedo();
        return;
      }
      if (mod && lower === 'a' && activeBoard) {
        e.preventDefault();
        e.stopPropagation();
        const foreground = activeBoard.items.filter(
          (i) => i.visible && !i.locked && i.kind !== 'artboard' && i.kind !== 'pdf-artboard'
        );
        const pool =
          foreground.length > 0
            ? foreground
            : activeBoard.items.filter((i) => i.visible && !i.locked);
        setSelectedIds(pool.map((i) => i.id));
        return;
      }
      if (mod && lower === 'g') {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) handleUngroupSelected();
        else handleGroupSelected();
        return;
      }
      if (mod && lower === 'd' && selectedIds.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        handleDuplicateSelected();
        return;
      }
      if (mod && lower === 'c' && selectedIds.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        handleCopySelected();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (
        !mod &&
        selectedIds.length > 0 &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') handleNudgeSelected(-step, 0);
        else if (e.key === 'ArrowRight') handleNudgeSelected(step, 0);
        else if (e.key === 'ArrowUp') handleNudgeSelected(0, -step);
        else if (e.key === 'ArrowDown') handleNudgeSelected(0, step);
        return;
      }

      if (!mod && !e.altKey) {
        if (lower === 'v') setTool('select');
        else if (lower === 'h') setTool('pan');
        else if (lower === 'a') setTool('artboard');
        else if (lower === 'p') setTool('bezier-pen');
        else if (lower === 'r') setTool('rect');
        else if (lower === 'o') setTool('ellipse');
        else if (lower === 'l') setTool('arrow');
        else if (lower === 't') setTool('text');
        else if (lower === 'n') setTool('sticky-note');
        else if (lower === 'c') setTool('code-block');
        else if (lower === 'm') setTool('math-block');
        else if (lower === 'k') setTool('checklist');
        else if (lower === 'g') setTool('section-frame');
        else if (lower === 'd') setTool('fineliner');
        else if (lower === 'f') setTool('image-frame');
        else if (lower === 'w') setShowGuidesGlobal((v) => !v);
        else if (lower === 's') setSnapEnabled((v) => !v);
        else if (lower === 'b') setTool('calligraphy');
        else if (lower === 'e') setTool('eraser');
        else if (lower === 'i') setTool('eyedropper');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [
    tool,
    inlineEditId,
    searchOpen,
    draftBezierNodes.length,
    commitDraftBezier,
    handleBoardUndo,
    handleBoardRedo,
    activeBoard,
    selectedIds,
    handleGroupSelected,
    handleUngroupSelected,
    handleDuplicateSelected,
    handleCopySelected,
    handleDeleteSelected,
    handleNudgeSelected,
  ]);

  /* ---------------- Coordinate Mapping ---------------- */
  const clientToWorld = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || !activeBoard) return { x: 0, y: 0 };
      const { panX, panY, zoom } = activeBoard.viewport;
      return {
        x: (clientX - rect.left - panX) / zoom,
        y: (clientY - rect.top - panY) / zoom,
      };
    },
    [activeBoard]
  );

  const fitBoardToViewport = useCallback(
    (itemsOverride?: SketchCanvasItem[]) => {
      const stage = stageRef.current;
      const items = itemsOverride ?? activeBoard?.items ?? [];
      if (!stage || items.length === 0) return;
      const rect = stage.getBoundingClientRect();
      const bounds = computeItemsWorldBounds(items);
      const pad = 72;
      const scaleX = (rect.width - pad * 2) / Math.max(100, bounds.width);
      const scaleY = (rect.height - pad * 2) / Math.max(100, bounds.height);
      const nextZoom = Math.max(0.12, Math.min(1.5, Math.min(scaleX, scaleY)));
      const nextPanX = (rect.width - bounds.width * nextZoom) / 2 - bounds.x * nextZoom;
      const nextPanY = (rect.height - bounds.height * nextZoom) / 2 - bounds.y * nextZoom;
      updateActiveBoard((b) => ({
        ...b,
        viewport: { panX: nextPanX, panY: nextPanY, zoom: nextZoom },
      }));
    },
    [activeBoard?.items, updateActiveBoard]
  );

  // Ctrl+F Infinite Canvas Search results & smooth Jump-To-Section/Item viewport centering
  const canvasSearchMatches = useMemo(
    () =>
      searchOpen && activeBoard
        ? searchCanvasItems(activeBoard.items, searchQuery, searchFilter)
        : [],
    [searchOpen, activeBoard, searchQuery, searchFilter]
  );

  const jumpToSearchMatch = useCallback(
    (match: CanvasSearchMatch | undefined) => {
      if (!match || !activeBoard || !stageRef.current) return;
      const stageRect = stageRef.current.getBoundingClientRect();
      const r = match.worldRect;
      const pad = 96;
      const sx = (stageRect.width - pad * 2) / Math.max(120, r.width);
      const sy = (stageRect.height - pad * 2) / Math.max(90, r.height);
      const targetZoom = Math.max(0.28, Math.min(1.45, Math.min(sx, sy)));
      const nextPanX = (stageRect.width - r.width * targetZoom) / 2 - r.x * targetZoom;
      const nextPanY = (stageRect.height - r.height * targetZoom) / 2 - r.y * targetZoom;
      updateActiveBoard((b) => ({
        ...b,
        viewport: { panX: nextPanX, panY: nextPanY, zoom: targetZoom },
      }));
      setSingleSelection(match.itemId);
      setSearchFlashItemId(match.itemId);
      window.setTimeout(() => {
        setSearchFlashItemId((cur) => (cur === match.itemId ? null : cur));
      }, 1500);
    },
    [activeBoard, updateActiveBoard, setSingleSelection]
  );

  /* ---------------- Module 3: Print Artboards, Starter Layouts & Linked Text Actions ---------------- */
  const handleInsertPrintArtboard = useCallback(
    (presetId: Exclude<SketchPagePresetId, 'custom'>) => {
      if (!activeBoard) return;
      setIsPagesMenuOpen(false);
      const existingBounds =
        activeBoard.items.length > 0
          ? computeItemsWorldBounds(activeBoard.items)
          : { x: 60, y: 60, width: 0, height: 0 };
      const origin = {
        x: activeBoard.items.length > 0 ? existingBounds.x + existingBounds.width + 88 : 60,
        y: activeBoard.items.length > 0 ? existingBounds.y : 60,
      };
      const ab = createPrintArtboardItem(presetId, origin);
      const nextItems = [ab, ...activeBoard.items];
      updateActiveBoard((b) => ({ ...b, items: nextItems }), true);
      setSingleSelection(ab.id);
      setRightOpen(true);
      setShowGuidesGlobal(true);
      window.setTimeout(() => fitBoardToViewport(nextItems), 45);
      onToast(`Added ${ab.name} with bleed & column guides`);
    },
    [activeBoard, updateActiveBoard, setSingleSelection, fitBoardToViewport, onToast]
  );

  const handleLoadPublicationStarter = useCallback(
    async (templateId: PublicationStarterId, createNewBoard = true) => {
      setIsPagesMenuOpen(false);
      const isLightTheme =
        typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-theme') === 'light';

      if (createNewBoard || !activeBoard) {
        const built = instantiatePublicationStarter(templateId, { x: 80, y: 80 });
        let initialViewport = { panX: 48, panY: 36, zoom: 0.52 };
        const stage = stageRef.current;
        if (stage) {
          const rect = stage.getBoundingClientRect();
          const b = computeItemsWorldBounds(built.items);
          const pad = 54;
          const sx = (rect.width - pad * 2) / Math.max(100, b.width);
          const sy = (rect.height - pad * 2) / Math.max(100, b.height);
          const z = Math.max(0.12, Math.min(1.35, Math.min(sx, sy)));
          initialViewport = {
            zoom: z,
            panX: (rect.width - b.width * z) / 2 - b.x * z,
            panY: (rect.height - b.height * z) / 2 - b.y * z,
          };
        }
        const nb: SketchBoardDocument = {
          id: crypto.randomUUID(),
          title: built.title,
          accentColor: built.accentColor,
          backdrop: activeBoard?.backdrop || (isLightTheme ? 'sketch-light' : 'sketch-dark'),
          notebookId: activeBoard?.notebookId || notebooks[0]?.id,
          sectionId: activeBoard?.sectionId || sections[0]?.id,
          viewport: initialViewport,
          items: built.items,
          updatedAt: Date.now(),
        };
        await saveSketchBoard(nb);
        setBoards((prev) => [nb, ...prev]);
        setActiveBoardId(nb.id);
        setSelectedIds([built.items[0].id]);
        setBoardUndo([]);
        setBoardRedo([]);
        setShowGuidesGlobal(true);
        onToast(`Created editable "${built.title}" board — double-click any photo frame to replace image!`);
        return;
      }

      const existingBounds =
        activeBoard.items.length > 0
          ? computeItemsWorldBounds(activeBoard.items)
          : { x: 80, y: 80, width: 0, height: 0 };
      const origin = {
        x: activeBoard.items.length > 0 ? existingBounds.x + existingBounds.width + 96 : 80,
        y: activeBoard.items.length > 0 ? existingBounds.y : 80,
      };
      const built = instantiatePublicationStarter(templateId, origin);
      const nextItems = [...activeBoard.items, ...built.items];
      updateActiveBoard((b) => ({ ...b, items: nextItems }), true);
      setSingleSelection(built.items[0].id);
      setShowGuidesGlobal(true);
      window.setTimeout(() => fitBoardToViewport(nextItems), 55);
      onToast(`Inserted "${built.title}" artboard onto current board`);
    },
    [activeBoard, updateActiveBoard, setSingleSelection, fitBoardToViewport, onToast]
  );

  const handleLoadEngineeringNotebook = useCallback(
    async (createNewBoard = true) => {
      setIsPagesMenuOpen(false);
      if (createNewBoard || !activeBoard) {
        const built = createEngineeringNotebookStarterItems({ x: 80, y: 80 });
        let initialViewport = { panX: 48, panY: 36, zoom: 0.72 };
        const stage = stageRef.current;
        if (stage) {
          const rect = stage.getBoundingClientRect();
          const b = computeItemsWorldBounds(built.items);
          const pad = 54;
          const sx = (rect.width - pad * 2) / Math.max(100, b.width);
          const sy = (rect.height - pad * 2) / Math.max(100, b.height);
          const z = Math.max(0.16, Math.min(1.35, Math.min(sx, sy)));
          initialViewport = {
            zoom: z,
            panX: (rect.width - b.width * z) / 2 - b.x * z,
            panY: (rect.height - b.height * z) / 2 - b.y * z,
          };
        }
        const nb: SketchBoardDocument = {
          id: crypto.randomUUID(),
          title: built.title,
          accentColor: built.accentColor,
          backdrop: 'eng-grid',
          notebookId: activeBoard?.notebookId || notebooks[0]?.id,
          sectionId: activeBoard?.sectionId || sections[0]?.id,
          viewport: initialViewport,
          items: built.items,
          updatedAt: Date.now(),
        };
        await saveSketchBoard(nb);
        setBoards((prev) => [nb, ...prev]);
        setActiveBoardId(nb.id);
        setSelectedIds([built.items[2]?.id || built.items[0].id]);
        setBoardUndo([]);
        setBoardRedo([]);
        onToast(t.canvasEngNotebookCreatedToast);
        return;
      }

      const existingBounds =
        activeBoard.items.length > 0
          ? computeItemsWorldBounds(activeBoard.items)
          : { x: 80, y: 80, width: 0, height: 0 };
      const origin = {
        x: activeBoard.items.length > 0 ? existingBounds.x + existingBounds.width + 96 : 80,
        y: activeBoard.items.length > 0 ? existingBounds.y : 80,
      };
      const built = createEngineeringNotebookStarterItems(origin);
      const nextItems = [...activeBoard.items, ...built.items];
      updateActiveBoard((b) => ({ ...b, items: nextItems }), true);
      setSingleSelection(built.items[2]?.id || built.items[0].id);
      window.setTimeout(() => fitBoardToViewport(nextItems), 55);
      onToast(t.canvasEngNotebookCreatedToast);
    },
    [activeBoard, updateActiveBoard, setSingleSelection, fitBoardToViewport, onToast, t.canvasEngNotebookCreatedToast]
  );

  const handleReplaceImageFrameFile = useCallback(
    (file: File, targetId: string) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        updateActiveBoard(
          (b) => ({
            ...b,
            items: b.items.map((it) =>
              it.id === targetId
                ? {
                    ...it,
                    imageDataUrl: dataUrl,
                    imageFit: it.imageFit && it.imageFit !== 'fill' ? it.imageFit : 'cover',
                    imageZoom: 1,
                    imageOffsetX: 0,
                    imageOffsetY: 0,
                  }
                : it
            ),
          }),
          true
        );
        onToast(`Placed "${file.name}" inside image mask frame`);
      };
      reader.readAsDataURL(file);
    },
    [updateActiveBoard, onToast]
  );

  const handleCreateLinkedContinuationFrame = useCallback(
    (sourceId: string) => {
      if (!activeBoard) return;
      const src = activeBoard.items.find((i) => i.id === sourceId && i.kind === 'text');
      if (!src) return;
      const newId = crypto.randomUUID();
      const headId = findStoryHeadId(activeBoard.items, sourceId);
      const head = activeBoard.items.find((i) => i.id === headId) || src;
      const nextFrame: SketchCanvasItem = {
        ...src,
        id: newId,
        name: `${head.name.replace(/\s*\(Linked.*\)$/i, '').slice(0, 26)} (Cont.)`,
        x: Math.round(src.x + src.width + 18),
        y: Math.round(src.y),
        textContent: '',
        dropCapLines: 0,
        nextLinkedTextId: src.nextLinkedTextId,
      };
      updateActiveBoard(
        (b) => ({
          ...b,
          items: [
            ...b.items.map((it) =>
              it.id === sourceId ? { ...it, nextLinkedTextId: newId } : it
            ),
            nextFrame,
          ],
        }),
        true
      );
      setSingleSelection(newId);
      setRightOpen(true);
      onToast('Linked continuation text frame created — overflow flows automatically!');
    },
    [activeBoard, updateActiveBoard, setSingleSelection, onToast]
  );

  const patchArtboardGuides = useCallback(
    (itemId: string, patch: Partial<SketchArtboardGuides>) => {
      updateActiveBoard((b) => ({
        ...b,
        items: b.items.map((it) => {
          if (it.id !== itemId || it.kind !== 'artboard' || it.locked) return it;
          const base = it.artboardGuides || createDefaultArtboardGuides('a4-portrait');
          return { ...it, artboardGuides: { ...base, ...patch } };
        }),
      }));
    },
    [updateActiveBoard]
  );

  /* ---------------- Insert PDF Printout Artboards ---------------- */
  const handleInsertWorkspacePdfPrintout = useCallback(
    async (arrangement: PrintoutArrangement, onlySelected = false) => {
      if (!activePdfProxy || !activeBoard) return;
      setIsPrintoutMenuOpen(false);
      setBusyText('Rendering high-DPI PDF Printout Artboards…');
      try {
        const indices =
          onlySelected && selectedPdfPages.length > 0
            ? selectedPdfPages
            : Array.from({ length: activePdfProxy.numPages }, (_, i) => i);

        // Place new printout artboards cleanly to the right (or below) existing content
        const existingBounds =
          activeBoard.items.length > 0
            ? computeItemsWorldBounds(activeBoard.items)
            : { x: 80, y: 80, width: 0, height: 0 };
        const origin = {
          x: activeBoard.items.length > 0 ? existingBounds.x + existingBounds.width + 96 : 80,
          y: activeBoard.items.length > 0 ? existingBounds.y : 80,
        };

        const artboards = await renderPdfPagesAsSketchArtboards(
          activePdfProxy,
          activePdfFileName,
          indices,
          arrangement,
          origin,
          (msg) => setBusyText(msg)
        );

        // Insert artboards behind unbound foreground ink or at end cleanly
        const nextItems = [...activeBoard.items, ...artboards];
        updateActiveBoard((b) => ({ ...b, items: nextItems }), true);
        setTimeout(() => fitBoardToViewport(nextItems), 40);
        onToast(
          `Attached ${artboards.length} PDF Printout Artboard${
            artboards.length > 1 ? 's' : ''
          } onto the 2D Infinite Canvas!`
        );
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to attach PDF printout.');
      } finally {
        setBusyText('');
      }
    },
    [
      activePdfProxy,
      activeBoard,
      selectedPdfPages,
      activePdfFileName,
      updateActiveBoard,
      fitBoardToViewport,
      onToast,
    ]
  );

  // Fulfill external "Send PDF to Sketch Canvas" request from App.tsx
  useEffect(() => {
    if (!pendingPrintoutRequest || !activeBoard || !activePdfProxy) return;
    const arr = pendingPrintoutRequest.arrangement;
    onConsumePrintoutRequest();
    handleInsertWorkspacePdfPrintout(arr, false);
  }, [
    pendingPrintoutRequest,
    activeBoard,
    activePdfProxy,
    onConsumePrintoutRequest,
    handleInsertWorkspacePdfPrintout,
  ]);

  // Phase 17: Fulfill LiquidText-Style Linked PDF Excerpt Card drop from PDF Viewer
  useEffect(() => {
    if (!pendingPdfExcerpt || !activeBoard) return;
    const payload = pendingPdfExcerpt;
    onConsumePendingPdfExcerpt?.();
    const bounds =
      activeBoard.items.length > 0
        ? computeItemsWorldBounds(activeBoard.items)
        : { x: 100, y: 100, width: 0, height: 0 };
    const card = createPdfExcerptCanvasItem(payload, {
      x: activeBoard.items.length > 0 ? bounds.x + bounds.width + 64 : 120,
      y: activeBoard.items.length > 0 ? bounds.y + 20 : 120,
    });
    const nextItems = [...activeBoard.items, card];
    updateActiveBoard((b) => ({ ...b, items: nextItems }), true);
    setSingleSelection(card.id);
    setTimeout(() => fitBoardToViewport(nextItems), 45);
    onToast(
      `Pinned linked PDF Excerpt from Page ${payload.meta.pageNumber} — click its citation pill anytime to jump back!`
    );
  }, [
    pendingPdfExcerpt,
    activeBoard,
    onConsumePendingPdfExcerpt,
    updateActiveBoard,
    fitBoardToViewport,
    onToast,
  ]);

  const handleImportExternalFileOntoCanvas = async (file: File) => {
    if (!activeBoard) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'pdf') {
      setBusyText(`Rendering "${file.name}" as PDF Printout Artboards…`);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const proxy = await openPdfForRendering(bytes);
        try {
          const bounds = computeItemsWorldBounds(activeBoard.items);
          const indices = Array.from({ length: proxy.numPages }, (_, i) => i);
          const artboards = await renderPdfPagesAsSketchArtboards(
            proxy,
            file.name,
            indices,
            'grid-3',
            { x: bounds.x + bounds.width + 96, y: bounds.y },
            (msg) => setBusyText(msg)
          );
          const next = [...activeBoard.items, ...artboards];
          updateActiveBoard((b) => ({ ...b, items: next }), true);
          setTimeout(() => fitBoardToViewport(next), 40);
          onToast(`Inserted ${artboards.length} printout artboard(s) from "${file.name}"`);
        } finally {
          await proxy.destroy().catch(() => {});
        }
      } finally {
        setBusyText('');
      }
      return;
    }

    // If an Image Frame is currently selected, replace its photo right inside its crop mask!
    if (selectedItems.length === 1 && selectedItem?.kind === 'image' && !selectedItem.locked) {
      handleReplaceImageFrameFile(file, selectedItem.id);
      return;
    }

    // Image file -> place as crisp masked Image Frame layer on canvas
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 560 / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const center = clientToWorld(window.innerWidth / 2, window.innerHeight / 2);
        const imgItem: SketchCanvasItem = {
          id: crypto.randomUUID(),
          name: file.name,
          kind: 'image',
          x: Math.round(center.x - w / 2),
          y: Math.round(center.y - h / 2),
          width: w,
          height: h,
          rotation: 0,
          cornerRadius: 8,
          fillEnabled: false,
          fillColor: '#ffffff',
          fillOpacity: 1,
          strokeEnabled: true,
          strokeColor: '#cbd5e1',
          strokeWidth: 1,
          dashStyle: 'solid',
          shadowEnabled: false,
          shadowBlur: 0,
          shadowOffsetY: 0,
          shadowColor: 'rgba(0,0,0,0.18)',
          opacity: 1,
          blendMode: 'normal',
          visible: true,
          locked: false,
          imageDataUrl: dataUrl,
          imageMaskShape: 'rounded',
          imageFit: 'cover',
          imageZoom: 1,
          imageOffsetX: 0,
          imageOffsetY: 0,
        };
        updateActiveBoard((b) => ({ ...b, items: [...b.items, imgItem] }), true);
        setSingleSelection(imgItem.id);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Direct OS Clipboard Paste (Ctrl+V): paste screenshots/images, auto-detected code blocks, plain text, or internal Canvas layers!
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (!activeBoard) return;

      const dt = e.clipboardData;
      // 1. Check OS clipboard for pasted images / screenshots FIRST (Win+Shift+S, Snipping Tool, Copy Image)
      const clipItems = dt?.items ? Array.from(dt.items) : [];
      const imgEntry = clipItems.find((ci) => ci.type && ci.type.startsWith('image/'));
      if (imgEntry) {
        const blob = imgEntry.getAsFile();
        if (blob) {
          e.preventDefault();
          const ext = (blob.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '');
          const pastedFile = new File([blob], `pasted-screenshot-${Date.now()}.${ext}`, {
            type: blob.type || 'image/png',
          });
          handleImportExternalFileOntoCanvas(pastedFile);
          onToast(t.canvasPastedImageToast);
          return;
        }
      }

      // 2. If user copied Canvas layers inside this window, paste those layers
      if (lastCopyWasInternalRef.current && clipboardRef.current.length > 0) {
        e.preventDefault();
        handlePasteClipboard();
        return;
      }

      // 3. External text / code snippet pasted from IDE, terminal, or browser
      const rawText = dt?.getData('text/plain') || '';
      if (rawText.trim()) {
        e.preventDefault();
        const rect = stageRef.current?.getBoundingClientRect();
        const center = rect
          ? clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
          : { x: 240, y: 180 };
        const detected = detectPastedCodeSnippet(rawText);
        if (detected.isCode) {
          const codeItem = createCodeBlockItem(center.x - 210, center.y - 90, {
            language: detected.language,
            code: detected.cleanedCode,
            title: `pasted.${detected.language === 'python' ? 'py' : detected.language}`,
          });
          updateActiveBoard((b) => ({ ...b, items: [...b.items, codeItem] }), true);
          setSingleSelection(codeItem.id);
          onToast(t.canvasPastedCodeToast);
        } else {
          const isDarkBg =
            activeBoard.backdrop === 'sketch-dark' || activeBoard.backdrop === 'blueprint';
          const textItem = createQuickTextItem(center.x - 150, center.y - 40, {
            width: Math.min(460, Math.max(240, rawText.length * 7.5)),
            height: Math.min(340, Math.max(68, rawText.split(/\r?\n/).length * 26 + 32)),
            text: rawText.trim(),
            color: isDarkBg ? '#f8fafc' : '#0f172a',
            fontSize: 15,
            fontWeight: '400',
          });
          updateActiveBoard((b) => ({ ...b, items: [...b.items, textItem] }), true);
          setSingleSelection(textItem.id);
          onToast(t.canvasPastedTextToast);
        }
        return;
      }

      // 4. Fallback to internal Canvas clipboard if OS clipboard had no text/image
      if (clipboardRef.current.length > 0) {
        e.preventDefault();
        handlePasteClipboard();
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [
    activeBoard,
    clientToWorld,
    handleImportExternalFileOntoCanvas,
    handlePasteClipboard,
    onToast,
    setSingleSelection,
    t.canvasPastedCodeToast,
    t.canvasPastedImageToast,
    t.canvasPastedTextToast,
    updateActiveBoard,
  ]);

  /* ---------------- Pointer Events on Infinite 2D Canvas ---------------- */
  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!activeBoard || !stageRef.current) return;
    e.preventDefault();
    const rect = stageRef.current.getBoundingClientRect();
    const { panX, panY, zoom } = activeBoard.viewport;

    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      // Smooth zoom centered at cursor when Ctrl/Cmd held OR wheel; Shift+Wheel pans horizontally
      if (!e.ctrlKey && !e.metaKey && (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey)) {
        updateActiveBoard((b) => ({
          ...b,
          viewport: {
            ...b.viewport,
            panX: panX - (e.deltaX || e.deltaY),
            panY: panY - (e.shiftKey ? 0 : e.deltaY),
          },
        }));
        return;
      }

      const factor = e.deltaY < 0 ? 1.11 : 0.9;
      const nextZoom = Math.max(0.1, Math.min(8.0, zoom * factor));
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const worldX = (mx - panX) / zoom;
      const worldY = (my - panY) / zoom;

      updateActiveBoard((b) => ({
        ...b,
        viewport: {
          zoom: nextZoom,
          panX: mx - worldX * nextZoom,
          panY: my - worldY * nextZoom,
        },
      }));
    }
  };

  const eraseStrokesNear = (wx: number, wy: number) => {
    if (!activeBoard) return;
    const radius = 14 / activeBoard.viewport.zoom;
    const survivors = activeBoard.items.filter((it) => {
      if (it.locked || !it.visible || it.kind !== 'ink' || !it.inkPoints) return true;
      return !it.inkPoints.some((pt) => Math.hypot(pt.x - wx, pt.y - wy) <= radius + it.strokeWidth);
    });
    if (survivors.length !== activeBoard.items.length) {
      updateActiveBoard((b) => ({ ...b, items: survivors }), true);
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeBoard || !stageRef.current) return;
    if (isPagesMenuOpen) setIsPagesMenuOpen(false);
    if (isPrintoutMenuOpen) setIsPrintoutMenuOpen(false);
    if (isSnapMenuOpen) setIsSnapMenuOpen(false);
    stageRef.current.setPointerCapture(e.pointerId);
    const wpt = clientToWorld(e.clientX, e.clientY);
    setCursorWorld(wpt);
    const canMagnetSnap = snapEnabled && !e.altKey;
    const snapThreshDown = 6 / activeBoard.viewport.zoom;
    const snapDownPoint = (rawX: number, rawY: number) => {
      if (!canMagnetSnap) return { x: rawX, y: rawY };
      const targets = collectMagneticSnapTargets(activeBoard.items, new Set(), {
        guidesGloballyVisible: showGuidesGlobal,
        snapToLayers: snapToLayersOpt,
        snapToGuides: snapToGuidesOpt,
        snapToBaseline: snapToBaselineOpt,
      });
      const res = snapPointToTargets(rawX, rawY, targets, snapThreshDown, {
        snapToDotGrid: snapToDotGridOpt,
        dotStep: SKETCH_DOT_GRID_STEP,
      });
      setSnapGuides({
        verticalX: res.guideX,
        horizontalY: res.guideY,
        verticalKind: res.guideXKind,
        horizontalKind: res.guideYKind,
      });
      return { x: res.x, y: res.y };
    };

    const isStylusBrush =
      tool === 'fineliner' ||
      tool === 'calligraphy' ||
      tool === 'marker' ||
      tool === 'highlighter';

    // Palm rejection: if Stylus-Only mode is active and a finger touches, pan smoothly instead of drawing!
    if (
      e.button === 1 ||
      spacePressed ||
      tool === 'pan' ||
      (palmRejectionStylusOnly && isStylusBrush && e.pointerType === 'touch')
    ) {
      setInteraction({
        kind: 'panning',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: activeBoard.viewport.panX,
        origPanY: activeBoard.viewport.panY,
      });
      return;
    }

    if (tool === 'eraser') {
      setInteraction({ kind: 'erasing' });
      eraseStrokesNear(wpt.x, wpt.y);
      return;
    }

    if (isStylusBrush) {
      const p = e.pointerType === 'pen' ? e.pressure || 0.55 : 0.55;
      setInteraction({
        kind: 'drawing-ink',
        preset: tool,
        samples: [{ x: wpt.x, y: wpt.y, pressure: p }],
      });
      return;
    }

    if (tool === 'bezier-pen') {
      // If clicking near first anchor and >= 3 nodes exist, close the cubic Bezier path!
      if (draftBezierNodes.length >= 3) {
        const first = draftBezierNodes[0];
        if (Math.hypot(wpt.x - first.x, wpt.y - first.y) < 12 / activeBoard.viewport.zoom) {
          commitDraftBezier(true);
          return;
        }
      }
      const sn = snapDownPoint(wpt.x, wpt.y);
      const nextNode: SketchBezierNode = {
        x: sn.x,
        y: sn.y,
        cp1x: sn.x,
        cp1y: sn.y,
        cp2x: sn.x,
        cp2y: sn.y,
      };
      const nextIdx = draftBezierNodes.length;
      setDraftBezierNodes((prev) => [...prev, nextNode]);
      setInteraction({ kind: 'pulling-bezier-handle', nodeIndex: nextIdx });
      return;
    }

    if (tool === 'sticky-note') {
      const sn = snapDownPoint(wpt.x, wpt.y);
      const note = createStickyNoteItem(sn.x, sn.y, defaultStickyColor);
      updateActiveBoard((b) => ({ ...b, items: [...b.items, note] }), true);
      setSingleSelection(note.id);
      setInlineEditId(note.id);
      setTool('select');
      return;
    }

    if (tool === 'code-block') {
      const sn = snapDownPoint(wpt.x, wpt.y);
      const codeItem = createCodeBlockItem(sn.x, sn.y, { language: defaultCodeLang });
      updateActiveBoard((b) => ({ ...b, items: [...b.items, codeItem] }), true);
      setSingleSelection(codeItem.id);
      setInlineEditId(codeItem.id);
      setTool('select');
      return;
    }

    if (tool === 'math-block') {
      const sn = snapDownPoint(wpt.x, wpt.y);
      const mathItem = createMathBlockItem(sn.x, sn.y);
      updateActiveBoard((b) => ({ ...b, items: [...b.items, mathItem] }), true);
      setSingleSelection(mathItem.id);
      setInlineEditId(mathItem.id);
      setTool('select');
      return;
    }

    if (tool === 'checklist') {
      const sn = snapDownPoint(wpt.x, wpt.y);
      const chkItem = createChecklistItem(sn.x, sn.y);
      updateActiveBoard((b) => ({ ...b, items: [...b.items, chkItem] }), true);
      setSingleSelection(chkItem.id);
      setTool('select');
      return;
    }

    if (tool === 'text') {
      const sn = snapDownPoint(wpt.x, wpt.y);
      setInteraction({
        kind: 'creating-shape',
        tool: 'text',
        startX: sn.x,
        startY: sn.y,
        curX: sn.x + 2,
        curY: sn.y + 2,
      });
      return;
    }

    if (tool === 'eyedropper') {
      sampleCanvasColorAtWorldPoint(activeBoard.items, wpt.x, wpt.y, activeBoard.backdrop).then(
        (hex) => {
          setDefaultStrokeColor(hex);
          setDefaultFillColor(hex);
          if (selectedItem && !selectedItem.locked) {
            if (selectedItem.kind === 'ink' || selectedItem.kind === 'arrow') {
              patchSelectedItem({ strokeColor: hex, strokeEnabled: true });
            } else {
              patchSelectedItem({ fillColor: hex, fillEnabled: true, fillMode: 'solid' });
            }
          }
          try {
            navigator.clipboard?.writeText(hex).catch(() => {});
          } catch {
            // ignore clipboard failure
          }
          onToast(`Eyedropper sampled ${hex.toUpperCase()}`);
          setTool('select');
        }
      );
      return;
    }

    if (
      tool === 'artboard' ||
      tool === 'rect' ||
      tool === 'ellipse' ||
      tool === 'star' ||
      tool === 'arrow' ||
      tool === 'image-frame' ||
      tool === 'section-frame'
    ) {
      let sx = wpt.x;
      let sy = wpt.y;
      let startBind: SketchConnectorBinding | undefined;
      if (tool === 'arrow') {
        const snap = canMagnetSnap
          ? findNearestMagneticPort(
              activeBoard.items,
              wpt.x,
              wpt.y,
              24 / activeBoard.viewport.zoom
            )
          : null;
        if (snap) {
          sx = snap.x;
          sy = snap.y;
          startBind = { targetId: snap.targetId, port: snap.port };
        } else {
          const sn = snapDownPoint(wpt.x, wpt.y);
          sx = sn.x;
          sy = sn.y;
        }
      } else {
        const sn = snapDownPoint(wpt.x, wpt.y);
        sx = sn.x;
        sy = sn.y;
      }
      setInteraction({
        kind: 'creating-shape',
        tool,
        startX: sx,
        startY: sy,
        curX: sx + 2,
        curY: sy + 2,
        connectorStart: startBind,
      });
      return;
    }

    // Select mode clicked/dragged on empty canvas -> start rubber-band Marquee Multi-Selection!
    if (!e.shiftKey) {
      setSelectedIds([]);
    }
    setInteraction({
      kind: 'marquee-selecting',
      startX: wpt.x,
      startY: wpt.y,
      curX: wpt.x,
      curY: wpt.y,
      additive: e.shiftKey,
      baseIds: e.shiftKey ? selectedIds : [],
    });
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeBoard) return;
    const wpt = clientToWorld(e.clientX, e.clientY);
    setCursorWorld(wpt);

    if (tool === 'arrow' && snapEnabled && !e.altKey) {
      const snap = findNearestMagneticPort(
        activeBoard.items,
        wpt.x,
        wpt.y,
        24 / activeBoard.viewport.zoom
      );
      setHoveredPort(snap);
    } else if (hoveredPort) {
      setHoveredPort(null);
    }

    if (interaction.kind === 'none') return;

    if (interaction.kind === 'panning') {
      const dx = e.clientX - interaction.startClientX;
      const dy = e.clientY - interaction.startClientY;
      updateActiveBoard((b) => ({
        ...b,
        viewport: {
          ...b.viewport,
          panX: interaction.origPanX + dx,
          panY: interaction.origPanY + dy,
        },
      }));
      return;
    }

    if (interaction.kind === 'erasing') {
      eraseStrokesNear(wpt.x, wpt.y);
      return;
    }

    if (interaction.kind === 'drawing-ink') {
      const coalesced = e.nativeEvent.getCoalescedEvents
        ? e.nativeEvent.getCoalescedEvents()
        : [e.nativeEvent];
      const added: SketchInkSample[] = [];
      for (const ev of coalesced) {
        const pt = clientToWorld(ev.clientX, ev.clientY);
        const p = ev.pointerType === 'pen' ? ev.pressure || 0.55 : 0.55;
        added.push({ x: pt.x, y: pt.y, pressure: p });
      }
      setInteraction((prev) =>
        prev.kind === 'drawing-ink'
          ? { ...prev, samples: [...prev.samples, ...added] }
          : prev
      );
      return;
    }

    if (interaction.kind === 'pulling-bezier-handle') {
      setDraftBezierNodes((prev) =>
        prev.map((n, idx) => {
          if (idx !== interaction.nodeIndex) return n;
          const dx = wpt.x - n.x;
          const dy = wpt.y - n.y;
          return {
            ...n,
            cp2x: wpt.x,
            cp2y: wpt.y,
            cp1x: n.x - dx,
            cp1y: n.y - dy,
          };
        })
      );
      return;
    }

    if (interaction.kind === 'creating-shape') {
      const canSnapDraw = snapEnabled && !e.altKey;
      const snapThreshDraw = 6 / activeBoard.viewport.zoom;
      if (interaction.tool === 'arrow') {
        const snap = canSnapDraw
          ? findNearestMagneticPort(
              activeBoard.items,
              wpt.x,
              wpt.y,
              24 / activeBoard.viewport.zoom,
              interaction.connectorStart?.targetId
            )
          : null;
        if (snap) {
          setSnapGuides({});
          setInteraction({
            ...interaction,
            curX: snap.x,
            curY: snap.y,
            connectorEnd: { targetId: snap.targetId, port: snap.port },
          });
          return;
        }
        if (canSnapDraw) {
          const targets = collectMagneticSnapTargets(activeBoard.items, new Set(), {
            guidesGloballyVisible: showGuidesGlobal,
            snapToLayers: snapToLayersOpt,
            snapToGuides: snapToGuidesOpt,
            snapToBaseline: snapToBaselineOpt,
          });
          const sp = snapPointToTargets(wpt.x, wpt.y, targets, snapThreshDraw, {
            snapToDotGrid: snapToDotGridOpt,
            dotStep: SKETCH_DOT_GRID_STEP,
          });
          setSnapGuides({
            verticalX: sp.guideX,
            horizontalY: sp.guideY,
            verticalKind: sp.guideXKind,
            horizontalKind: sp.guideYKind,
          });
          setInteraction({ ...interaction, curX: sp.x, curY: sp.y, connectorEnd: undefined });
          return;
        }
        setSnapGuides({});
        setInteraction({
          ...interaction,
          curX: wpt.x,
          curY: wpt.y,
          connectorEnd: undefined,
        });
        return;
      }
      if (canSnapDraw) {
        const targets = collectMagneticSnapTargets(activeBoard.items, new Set(), {
          guidesGloballyVisible: showGuidesGlobal,
          snapToLayers: snapToLayersOpt,
          snapToGuides: snapToGuidesOpt,
          snapToBaseline: snapToBaselineOpt,
        });
        const sp = snapPointToTargets(wpt.x, wpt.y, targets, snapThreshDraw, {
          snapToDotGrid: snapToDotGridOpt,
          dotStep: SKETCH_DOT_GRID_STEP,
        });
        setSnapGuides({
          verticalX: sp.guideX,
          horizontalY: sp.guideY,
          verticalKind: sp.guideXKind,
          horizontalKind: sp.guideYKind,
        });
        setInteraction({ ...interaction, curX: sp.x, curY: sp.y });
        return;
      }
      setSnapGuides({});
      setInteraction({ ...interaction, curX: wpt.x, curY: wpt.y });
      return;
    }

    if (interaction.kind === 'marquee-selecting') {
      const rx = Math.min(interaction.startX, wpt.x);
      const ry = Math.min(interaction.startY, wpt.y);
      const rw = Math.abs(wpt.x - interaction.startX);
      const rh = Math.abs(wpt.y - interaction.startY);
      setInteraction({ ...interaction, curX: wpt.x, curY: wpt.y });
      if (rw > 4 || rh > 4) {
        const hits = findItemsInMarquee(activeBoard.items, {
          x: rx,
          y: ry,
          width: rw,
          height: rh,
        });
        setSelectedIds(
          interaction.additive ? Array.from(new Set([...interaction.baseIds, ...hits])) : hits
        );
      }
      return;
    }

    if (interaction.kind === 'moving-items') {
      let dx = wpt.x - interaction.startWorldX;
      let dy = wpt.y - interaction.startWorldY;
      const moveSet = new Set(interaction.itemIds);
      const origB = interaction.origBounds;

      // Closest-match Magnetic Snapping across cross-edges, centers, columns, margins, rows, spine, bleed, baseline & 24pt dot-grid (hold Alt to bypass)
      let nextBoxX = origB.x + dx;
      let nextBoxY = origB.y + dy;
      if (snapEnabled && !e.altKey) {
        const snapThresh = 6 / activeBoard.viewport.zoom;
        const targets = collectMagneticSnapTargets(activeBoard.items, moveSet, {
          guidesGloballyVisible: showGuidesGlobal,
          snapToLayers: snapToLayersOpt,
          snapToGuides: snapToGuidesOpt,
          snapToBaseline: snapToBaselineOpt,
        });
        const snapped = snapRectMove(
          { x: nextBoxX, y: nextBoxY, width: origB.width, height: origB.height },
          targets,
          snapThresh,
          { snapToDotGrid: snapToDotGridOpt, dotStep: SKETCH_DOT_GRID_STEP }
        );
        nextBoxX = snapped.x;
        nextBoxY = snapped.y;
        setSnapGuides({
          verticalX: snapped.guideX,
          horizontalY: snapped.guideY,
          verticalKind: snapped.guideXKind,
          horizontalKind: snapped.guideYKind,
        });
      } else {
        setSnapGuides({});
      }

      dx = nextBoxX - origB.x;
      dy = nextBoxY - origB.y;

      if (!interaction.hasMoved && (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)) {
        setInteraction({ ...interaction, hasMoved: true });
      }

      updateActiveBoard((b) => ({
        ...b,
        items: b.items.map((it) => {
          const snap = interaction.origSnapshots[it.id];
          if (!snap) return it;
          if (it.kind === 'arrow' && snap.arrowEnd) {
            return {
              ...it,
              x: Math.round(snap.x + dx),
              y: Math.round(snap.y + dy),
              arrowEnd: {
                x2: Math.round(snap.arrowEnd.x2 + dx),
                y2: Math.round(snap.arrowEnd.y2 + dy),
              },
            };
          }
          if (it.kind === 'bezier' && snap.bezierNodes) {
            return {
              ...it,
              x: snap.x + dx,
              y: snap.y + dy,
              bezierNodes: snap.bezierNodes.map((n) => ({
                x: n.x + dx,
                y: n.y + dy,
                cp1x: n.cp1x + dx,
                cp1y: n.cp1y + dy,
                cp2x: n.cp2x + dx,
                cp2y: n.cp2y + dy,
              })),
            };
          }
          if (it.kind === 'ink' && snap.inkPoints) {
            return {
              ...it,
              x: snap.x + dx,
              y: snap.y + dy,
              inkPoints: snap.inkPoints.map((p) => ({
                ...p,
                x: p.x + dx,
                y: p.y + dy,
              })),
            };
          }
          return { ...it, x: Math.round(snap.x + dx), y: Math.round(snap.y + dy) };
        }),
      }));
      // Live visual highlight when dragging foreground items over a Canvas Section container
      const draggingSection = activeBoard.items.some(
        (x) => moveSet.has(x.id) && x.kind === 'section-frame'
      );
      if (!draggingSection) {
        const dropHost = findEnclosingSectionAtPoint(
          nextBoxX + origB.width / 2,
          nextBoxY + origB.height / 2,
          activeBoard.items
        );
        setHoveredDropSectionId(dropHost?.id || null);
      } else if (hoveredDropSectionId) {
        setHoveredDropSectionId(null);
      }
      return;
    }

    if (interaction.kind === 'rotating-item') {
      const rawDeg =
        (Math.atan2(wpt.y - interaction.centerY, wpt.x - interaction.centerX) * 180) / Math.PI +
        90;
      let deg = Math.round(((rawDeg % 360) + 360) % 360);
      if (e.shiftKey) {
        deg = Math.round(deg / 15) * 15;
        if (deg === 360) deg = 0;
      }
      if (!interaction.hasRotated) {
        setInteraction({ ...interaction, hasRotated: true });
      }
      updateActiveBoard((b) => ({
        ...b,
        items: b.items.map((it) =>
          it.id === interaction.itemId ? { ...it, rotation: deg } : it
        ),
      }));
      return;
    }

    if (interaction.kind === 'resizing-item') {
      const { origX, origY, origW, origH, corner, itemId } = interaction;
      const ratio = origW / Math.max(1, origH);
      let handleX = wpt.x;
      let handleY = wpt.y;
      if (snapEnabled && !e.altKey) {
        const snapThresh = 6 / activeBoard.viewport.zoom;
        const targets = collectMagneticSnapTargets(activeBoard.items, new Set([itemId]), {
          guidesGloballyVisible: showGuidesGlobal,
          snapToLayers: snapToLayersOpt,
          snapToGuides: snapToGuidesOpt,
          snapToBaseline: snapToBaselineOpt,
        });
        const sp = snapPointToTargets(wpt.x, wpt.y, targets, snapThresh, {
          snapToDotGrid: snapToDotGridOpt,
          dotStep: SKETCH_DOT_GRID_STEP,
        });
        handleX = sp.x;
        handleY = e.shiftKey ? wpt.y : sp.y;
        setSnapGuides({
          verticalX: sp.guideX,
          horizontalY: e.shiftKey ? undefined : sp.guideY,
          verticalKind: sp.guideXKind,
          horizontalKind: e.shiftKey ? undefined : sp.guideYKind,
        });
      } else {
        setSnapGuides({});
      }

      let nx = origX;
      let ny = origY;
      let nw = origW;
      let nh = origH;

      if (corner === 'se') {
        nw = Math.max(24, handleX - origX);
        nh = e.shiftKey ? Math.max(24, nw / ratio) : Math.max(24, handleY - origY);
      } else if (corner === 'sw') {
        nx = Math.min(origX + origW - 24, handleX);
        nw = origX + origW - nx;
        nh = e.shiftKey ? Math.max(24, nw / ratio) : Math.max(24, handleY - origY);
      } else if (corner === 'ne') {
        nw = Math.max(24, handleX - origX);
        if (e.shiftKey) {
          nh = Math.max(24, nw / ratio);
          ny = origY + origH - nh;
        } else {
          ny = Math.min(origY + origH - 24, handleY);
          nh = origY + origH - ny;
        }
      } else if (corner === 'nw') {
        nx = Math.min(origX + origW - 24, handleX);
        nw = origX + origW - nx;
        if (e.shiftKey) {
          nh = Math.max(24, nw / ratio);
          ny = origY + origH - nh;
        } else {
          ny = Math.min(origY + origH - 24, handleY);
          nh = origY + origH - ny;
        }
      }

      if (!interaction.hasResized) {
        setInteraction({ ...interaction, hasResized: true });
      }

      updateActiveBoard((b) => ({
        ...b,
        items: b.items.map((it) =>
          it.id === itemId
            ? {
                ...it,
                x: Math.round(nx),
                y: Math.round(ny),
                width: Math.round(nw),
                height: Math.round(nh),
              }
            : it
        ),
      }));
    }
  };

  const handleStagePointerUp = () => {
    setSnapGuides({});
    setHoveredDropSectionId(null);
    if (interaction.kind === 'none') return;

    if (
      (interaction.kind === 'moving-items' && interaction.hasMoved) ||
      (interaction.kind === 'resizing-item' && interaction.hasResized) ||
      (interaction.kind === 'rotating-item' && interaction.hasRotated)
    ) {
      setBoardUndo((u) => [...u.slice(-24), interaction.preDragItems]);
      setBoardRedo([]);
    }

    // Reconcile parentSectionId bindings when foreground items finish moving into/out of a Canvas Section!
    if (interaction.kind === 'moving-items' && interaction.hasMoved && activeBoard) {
      const movedSet = new Set(interaction.itemIds);
      const movedASection = activeBoard.items.some(
        (x) => movedSet.has(x.id) && x.kind === 'section-frame'
      );
      if (!movedASection) {
        updateActiveBoard(
          (b) => ({
            ...b,
            items: reconcileItemSectionBindings(b.items, movedSet),
          }),
          false
        );
      }
    }

    if (interaction.kind === 'drawing-ink' && interaction.samples.length > 0) {
      const preset = interaction.preset;
      const bounds = computeInkBounds(interaction.samples);
      const isHi = preset === 'highlighter';
      const sw =
        preset === 'highlighter'
          ? Math.max(16, defaultStrokeWidth * 5.5)
          : preset === 'marker'
            ? Math.max(5, defaultStrokeWidth * 2)
            : preset === 'calligraphy'
              ? Math.max(4, defaultStrokeWidth * 1.6)
              : Math.max(1.5, defaultStrokeWidth);

      const inkItem: SketchCanvasItem = {
        id: crypto.randomUUID(),
        name:
          preset === 'highlighter'
            ? 'Multiply Highlighter'
            : preset === 'calligraphy'
              ? 'Calligraphy Nib Stroke'
              : preset === 'marker'
                ? 'Felt Marker Stroke'
                : 'Fineliner Ink',
        kind: 'ink',
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        rotation: 0,
        cornerRadius: 0,
        fillEnabled: false,
        fillColor: defaultStrokeColor,
        fillOpacity: 1,
        strokeEnabled: true,
        strokeColor: isHi && defaultStrokeColor === '#2563eb' ? '#facc15' : defaultStrokeColor,
        strokeWidth: sw,
        dashStyle: 'solid',
        shadowEnabled: false,
        shadowBlur: 0,
        shadowOffsetY: 0,
        shadowColor: 'rgba(0,0,0,0)',
        opacity: isHi ? 0.52 : 1,
        blendMode: isHi ? 'multiply' : 'normal',
        visible: true,
        locked: false,
        brushPreset: preset,
        inkPoints: interaction.samples,
      };
      updateActiveBoard((b) => ({ ...b, items: [...b.items, inkItem] }), true);
    } else if (interaction.kind === 'creating-shape') {
      const { tool: shapeTool, startX, startY, curX, curY, connectorStart, connectorEnd } =
        interaction;
      if (shapeTool === 'arrow') {
        const endX =
          Math.hypot(curX - startX, curY - startY) < 12 && !connectorEnd
            ? startX + 140
            : Math.round(curX);
        const endY =
          Math.hypot(curX - startX, curY - startY) < 12 && !connectorEnd
            ? startY
            : Math.round(curY);
        const createdArrow = createMagneticConnectorItem(
          Math.round(startX),
          Math.round(startY),
          endX,
          endY,
          defaultStrokeColor,
          defaultStrokeWidth,
          connectorStart,
          connectorEnd,
          defaultConnectorStyle
        );
        updateActiveBoard((b) => ({ ...b, items: [...b.items, createdArrow] }), true);
        setSingleSelection(createdArrow.id);
        setHoveredPort(null);
        setTool('select');
      } else if (shapeTool === 'image-frame') {
        const rx = Math.min(startX, curX);
        const ry = Math.min(startY, curY);
        const rw = Math.max(96, Math.abs(curX - startX));
        const rh = Math.max(84, Math.abs(curY - startY));
        const frameItem: SketchCanvasItem = {
          id: crypto.randomUUID(),
          name: 'Photo Mask Frame',
          kind: 'image',
          x: Math.round(rx),
          y: Math.round(ry),
          width: Math.round(rw),
          height: Math.round(rh),
          rotation: 0,
          cornerRadius: 10,
          fillEnabled: true,
          fillColor: '#e2e8f0',
          fillOpacity: 1,
          strokeEnabled: true,
          strokeColor: '#94a3b8',
          strokeWidth: 1.2,
          dashStyle: 'solid',
          shadowEnabled: false,
          shadowBlur: 0,
          shadowOffsetY: 0,
          shadowColor: 'rgba(0,0,0,0)',
          opacity: 1,
          blendMode: 'normal',
          visible: true,
          locked: false,
          imageMaskShape: 'rounded',
          imageFit: 'cover',
          imageZoom: 1,
          imageOffsetX: 0,
          imageOffsetY: 0,
          imagePlaceholderLabel: 'PHOTO FRAME · Double-Click to Place',
        };
        updateActiveBoard((b) => ({ ...b, items: [...b.items, frameItem] }), true);
        setSingleSelection(frameItem.id);
        setRightOpen(true);
        setTool('select');
      } else if (shapeTool === 'text') {
        const dragged = Math.hypot(curX - startX, curY - startY) > 14;
        const rx = dragged ? Math.min(startX, curX) : startX;
        const ry = dragged ? Math.min(startY, curY) : startY;
        const rw = dragged ? Math.max(120, Math.abs(curX - startX)) : 280;
        const rh = dragged ? Math.max(46, Math.abs(curY - startY)) : 64;
        const isDarkBg =
          activeBoard.backdrop === 'sketch-dark' || activeBoard.backdrop === 'blueprint';
        const txtColor =
          defaultStrokeColor === '#2563eb'
            ? isDarkBg
              ? '#f8fafc'
              : '#0f172a'
            : defaultStrokeColor;
        const newText = createQuickTextItem(rx, ry, {
          width: rw,
          height: rh,
          text: '',
          color: txtColor,
          fontSize: 16,
          fontWeight: '600',
        });
        updateActiveBoard((b) => ({ ...b, items: [...b.items, newText] }), true);
        setSingleSelection(newText.id);
        setInlineEditId(newText.id);
        setTool('select');
      } else if (shapeTool === 'section-frame') {
        const dragged = Math.hypot(curX - startX, curY - startY) > 16;
        const rx = dragged ? Math.min(startX, curX) : startX;
        const ry = dragged ? Math.min(startY, curY) : startY;
        const rw = dragged ? Math.max(180, Math.abs(curX - startX)) : 380;
        const rh = dragged ? Math.max(130, Math.abs(curY - startY)) : 260;
        const secNum =
          activeBoard.items.filter((i) => i.kind === 'section-frame').length + 1;
        const sec = createSectionFrameItem(rx, ry, rw, rh, {
          tag: `Section ${secNum}`,
          colorId: 'sky',
        });
        updateActiveBoard(
          (b) => ({
            ...b,
            items: insertSectionFrameBehindForeground(b.items, sec),
          }),
          true
        );
        setSingleSelection(sec.id);
        setInlineEditId(sec.id);
        setTool('select');
        onToast(t.canvasSectionCreatedToast);
      } else {
        const rx = Math.min(startX, curX);
        const ry = Math.min(startY, curY);
        const rw = Math.max(shapeTool === 'artboard' ? 320 : 36, Math.abs(curX - startX));
        const rh = Math.max(shapeTool === 'artboard' ? 240 : 36, Math.abs(curY - startY));

        const created: SketchCanvasItem = {
          id: crypto.randomUUID(),
          name:
            shapeTool === 'artboard'
              ? 'Illustration Artboard'
              : shapeTool === 'rect'
                ? 'Rounded Rectangle'
                : shapeTool === 'ellipse'
                  ? 'Ellipse'
                  : 'Star Vector',
          kind: shapeTool,
          x: Math.round(rx),
          y: Math.round(ry),
          width: Math.round(rw),
          height: Math.round(rh),
          rotation: 0,
          cornerRadius: shapeTool === 'rect' ? 14 : shapeTool === 'artboard' ? 0 : 0,
          fillEnabled: shapeTool === 'artboard' ? true : defaultFillEnabled,
          fillColor: shapeTool === 'artboard' ? '#ffffff' : defaultFillColor,
          fillOpacity: 1,
          strokeEnabled: true,
          strokeColor: shapeTool === 'artboard' ? '#cbd5e1' : defaultStrokeColor,
          strokeWidth: shapeTool === 'artboard' ? 1 : defaultStrokeWidth,
          dashStyle: 'solid',
          shadowEnabled: shapeTool === 'artboard',
          shadowBlur: 24,
          shadowOffsetY: 10,
          shadowColor: 'rgba(0,0,0,0.28)',
          opacity: 1,
          blendMode: 'normal',
          visible: true,
          locked: false,
          artboardGuides:
            shapeTool === 'artboard'
              ? { ...createDefaultArtboardGuides('a4-portrait'), presetId: 'custom', showGuides: true }
              : undefined,
          starPoints: shapeTool === 'star' ? 5 : undefined,
        };
        // Insert new artboards at index 0 so strokes drawn over them stay above!
        updateActiveBoard(
          (b) => ({
            ...b,
            items: shapeTool === 'artboard' ? [created, ...b.items] : [...b.items, created],
          }),
          true
        );
        setSingleSelection(created.id);
        setTool('select');
      }
    }

    setInteraction({ kind: 'none' });
  };

  /* ---------------- Inspector Batch Patch & Z-Order Helpers ---------------- */
  const patchSelectedItem = (patch: Partial<SketchCanvasItem>) => {
    if (selectedIds.length === 0) return;
    const patchSet = new Set(selectedIds);
    updateActiveBoard((b) => ({
      ...b,
      items: b.items.map((it) => (patchSet.has(it.id) && !it.locked ? { ...it, ...patch } : it)),
    }));
  };

  const reorderSelectedLayers = (dir: 'up' | 'down') => {
    if (selectedIds.length === 0) return;
    const selSet = new Set(selectedIds);
    updateActiveBoard((b) => {
      const copy = [...b.items];
      if (dir === 'up') {
        for (let i = copy.length - 2; i >= 0; i--) {
          if (selSet.has(copy[i].id) && !selSet.has(copy[i + 1].id)) {
            [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
          }
        }
      } else {
        for (let i = 1; i < copy.length; i++) {
          if (selSet.has(copy[i].id) && !selSet.has(copy[i - 1].id)) {
            [copy[i], copy[i - 1]] = [copy[i - 1], copy[i]];
          }
        }
      }
      return { ...b, items: copy };
    }, true);
  };

  /* ---------------- Export Handlers (True Vector PDF + Custom DPI + Prepress Bridge) ---------------- */
  const handleExportPdf = async (
    mode: 'artboards-pages' | 'single-poster',
    openInEditor: boolean,
    openInPosterSplitter = false,
    openInPrepressStudio = false
  ) => {
    if (!activeBoard) return;
    const useVector = openInPrepressStudio ? true : exportRenderMode === 'vector';
    setBusyText(
      useVector
        ? `Building true Vector PDF (${exportDpi} DPI images${exportIncludeBleed ? ' + Bleed boxes' : ''})…`
        : `Rasterizing ${exportDpi} DPI Sketch PDF…`
    );
    try {
      let pdfBytes: Uint8Array;
      let summaryNote = '';
      if (useVector) {
        const res = await exportSketchBoardToVectorPdfBytes(activeBoard, {
          mode,
          dpi: exportDpi,
          includeBleed: exportIncludeBleed,
          vaultFonts,
        });
        pdfBytes = res.bytes;
        summaryNote = `Vector · ${res.vectorTextBlocks} text, ${res.vectorShapes} shapes, ${exportDpi} DPI${
          res.hasBleedBoxes ? ' · Trim/Bleed' : ''
        }`;
      } else {
        pdfBytes = await exportSketchBoardToPdfBytes(activeBoard, mode, {
          dpi: exportDpi,
          includeBleed: exportIncludeBleed,
        });
        summaryNote = `Raster · ${exportDpi} DPI`;
      }
      const slug =
        activeBoard.title
          .replace(/[^a-z0-9_-]+/gi, '-')
          .replace(/-+/g, '-')
          .replace(/^-+|-+$/g, '') || 'Sketch-Board';
      const outName = `${slug}-${mode === 'artboards-pages' ? 'layout' : 'poster'}.pdf`;

      if (openInPrepressStudio && onSendExportedPdfToPrepress) {
        onSendExportedPdfToPrepress(pdfBytes, outName);
      } else if (openInPosterSplitter && onTileBoardInPrintStudio) {
        onTileBoardInPrintStudio(pdfBytes, outName);
      } else if (openInEditor) {
        onOpenExportedPdfInEditor(pdfBytes, outName);
      } else {
        triggerFileDownload(pdfBytes, outName, 'application/pdf');
        onToast(`Exported "${outName}" (${summaryNote})`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setBusyText('');
    }
  };

  const handleExportSvgOrPng = async (format: 'svg' | 'png') => {
    if (!activeBoard) return;
    const bounds = computeItemsWorldBounds(activeBoard.items);
    const pad = 40;
    const crop = {
      x: bounds.x - pad,
      y: bounds.y - pad,
      width: bounds.width + pad * 2,
      height: bounds.height + pad * 2,
    };
    const svg = exportSketchRegionToSvgString(activeBoard.items, crop, '#ffffff');
    const slug = activeBoard.title.replace(/[^a-z0-9_-]+/gi, '-') || 'Sketch-Board';

    if (format === 'svg') {
      triggerFileDownload(new TextEncoder().encode(svg), `${slug}.svg`, 'image/svg+xml');
      onToast(`Exported vector "${slug}.svg"`);
      return;
    }

    setBusyText('Rasterizing 2x Retina PNG…');
    try {
      const { pngBytes } = await renderSvgRegionToPngBytes(svg, crop.width, crop.height, 2);
      triggerFileDownload(pngBytes, `${slug}@2x.png`, 'image/png');
      onToast(`Exported Retina "${slug}@2x.png"`);
    } finally {
      setBusyText('');
    }
  };

  const handleSaveBoardFile = () => {
    if (!activeBoard) return;
    const json = JSON.stringify(activeBoard, null, 2);
    const slug = activeBoard.title.replace(/[^a-z0-9_-]+/gi, '-') || 'board';
    triggerFileDownload(
      new TextEncoder().encode(json),
      `${slug}.pdfcanvas`,
      'application/json'
    );
    onToast(`Saved portable Sketch board "${slug}.pdfcanvas"`);
  };

  const handleLoadBoardFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as SketchBoardDocument;
      if (!parsed || !Array.isArray(parsed.items)) {
        throw new Error('Invalid .pdfcanvas board file.');
      }
      const imported: SketchBoardDocument = {
        ...parsed,
        id: crypto.randomUUID(),
        notebookId: activeBoard?.notebookId || notebooks[0]?.id,
        sectionId: activeBoard?.sectionId || sections[0]?.id,
        updatedAt: Date.now(),
      };
      await saveSketchBoard(imported);
      setBoards((prev) => [imported, ...prev]);
      setActiveBoardId(imported.id);
      onToast(`Loaded Sketch board "${imported.title}"`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load .pdfcanvas file.');
    }
  };

  if (!activeBoard) {
    return <div className="empty-viewer">{t.cvInitializingSketchInfiniteStudio}</div>;
  }

  const { panX, panY, zoom } = activeBoard.viewport;
  const dotPitch = Math.max(14, Math.round(24 * zoom));

  return (
    <div className="sketch-studio-shell">
      <input
        ref={externalPdfInputRef}
        type="file"
        accept=".pdf,image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleImportExternalFileOntoCanvas(f);
        }}
      />
      <input
        ref={boardFileInputRef}
        type="file"
        accept=".pdfcanvas,.json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleLoadBoardFile(f);
        }}
      />
      <input
        ref={replaceImageInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && replaceImageTargetId) {
            handleReplaceImageFrameFile(f, replaceImageTargetId);
            setReplaceImageTargetId(null);
          }
        }}
      />
      <input
        ref={quickImageInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) handleImportExternalFileOntoCanvas(f);
        }}
      />

      {/* ============================================================
          TOP MACOS SKETCH CONTROL BAR
         ============================================================ */}
      <div className="sketch-topbar">
        <div className="sketch-topbar-left">
          <button
            type="button"
            className={`btn btn-ghost btn-xs ${leftOpen ? 'active-toggle' : ''}`}
            onClick={() => setLeftOpen((v) => !v)}
            title={t.canvasLayersBtnTitle}
          >
            <Layers size={14} />
            <span className="hide-sm">{t.canvasLayersBtn}</span>
          </button>

          {/* Module 3: Print Pages & Magazine / Flyer Starters Popover */}
          <div className="sketch-popover-anchor">
            <button
              type="button"
              className={`btn btn-secondary btn-xs ${isPagesMenuOpen ? 'active-toggle' : ''}`}
              onClick={() => {
                setIsPrintoutMenuOpen(false);
                setIsSnapMenuOpen(false);
                setIsPagesMenuOpen((v) => !v);
              }}
              title={t.canvasPagesTemplatesTitle}
            >
              <LayoutTemplate size={14} />
              <span>{t.canvasPagesTemplates}</span>
            </button>

            {isPagesMenuOpen && (
              <div className="sketch-dropdown-menu sketch-pages-popover">
                <div className="sketch-menu-label">{t.canvasAddPrintPage}</div>
                <div className="sketch-preset-chip-grid">
                  {QUICK_PRINT_PRESET_IDS.map((pid) => {
                    const spec = getPrintPagePreset(pid);
                    return (
                      <button
                        key={pid}
                        type="button"
                        className="sketch-preset-pill"
                        onClick={() => handleInsertPrintArtboard(pid)}
                        title={`${spec.label} (${spec.sizeNote})`}
                      >
                        <strong>{spec.shortLabel}</strong>
                        <span>{spec.sizeNote.split('·')[0].trim()}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="sketch-menu-sep" />
                <div className="sketch-menu-label">{t.canvasStudyNotebookHeading}</div>
                <button
                  type="button"
                  className="sketch-menu-item sketch-starter-menu-row"
                  onClick={() => handleLoadEngineeringNotebook(true)}
                >
                  <span
                    className="sketch-starter-dot"
                    style={{ background: '#4338ca' }}
                  />
                  <span className="sketch-starter-meta">
                    <strong>{t.canvasEngNotebookTitle}</strong>
                    <small>{t.canvasEngNotebookTag}</small>
                  </span>
                </button>
                <div className="sketch-menu-sep" />
                <div className="sketch-menu-label">{t.canvasMagazineFlyerStarters}</div>
                {PUBLICATION_STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="sketch-menu-item sketch-starter-menu-row"
                    onClick={() => handleLoadPublicationStarter(tpl.id, true)}
                  >
                    <span
                      className="sketch-starter-dot"
                      style={{ background: tpl.accentColor }}
                    />
                    <span className="sketch-starter-meta">
                      <strong>{tpl.title}</strong>
                      <small>{tpl.tag}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Insert PDF Printout Popover Button */}
          <div className="sketch-popover-anchor">
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => {
                setIsPagesMenuOpen(false);
                setIsSnapMenuOpen(false);
                setIsPrintoutMenuOpen((v) => !v);
              }}
            >
              <FilePlus2 size={14} />
              <span>{t.canvasAttachPdfBtn}</span>
            </button>

            {isPrintoutMenuOpen && (
              <div className="sketch-dropdown-menu">
                <div className="sketch-menu-label">
                  {t.canvasAttachPdfHeader.replace('{name}', activePdfFileName)}
                </div>
                <button
                  type="button"
                  className="sketch-menu-item"
                  onClick={() => handleInsertWorkspacePdfPrintout('horizontal', false)}
                >
                  {t.canvasAttachHorizontal}
                </button>
                <button
                  type="button"
                  className="sketch-menu-item"
                  onClick={() => handleInsertWorkspacePdfPrintout('grid-3', false)}
                >
                  {t.canvasAttachGrid3}
                </button>
                <button
                  type="button"
                  className="sketch-menu-item"
                  onClick={() => handleInsertWorkspacePdfPrintout('vertical', false)}
                >
                  {t.canvasAttachVertical}
                </button>
                {selectedPdfPages.length > 0 && (
                  <button
                    type="button"
                    className="sketch-menu-item"
                    onClick={() => handleInsertWorkspacePdfPrintout('horizontal', true)}
                  >
                    {t.canvasAttachSelectedOnly.replace('{count}', String(selectedPdfPages.length))}
                  </button>
                )}
                <div className="sketch-menu-sep" />
                <button
                  type="button"
                  className="sketch-menu-item"
                  onClick={() => {
                    setIsPrintoutMenuOpen(false);
                    externalPdfInputRef.current?.click();
                  }}
                >
                  <ImagePlus size={13} /> {t.canvasImportExternalBtn}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`btn btn-secondary btn-xs ${palmRejectionStylusOnly ? 'active-toggle' : ''}`}
            onClick={() => setPalmRejectionStylusOnly((v) => !v)}
            title={t.canvasPalmRejectTitle}
          >
            <Feather size={13} />
            <span className="hide-md">
              {palmRejectionStylusOnly ? t.canvasPalmRejectOnBtn : t.canvasPalmRejectBtn}
            </span>
          </button>
        </div>

        <div className="sketch-topbar-center hide-sm">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            disabled={boardUndo.length === 0}
            onClick={handleBoardUndo}
            title={t.canvasUndoTitle}
          >
            <Undo2 size={15} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            disabled={boardRedo.length === 0}
            onClick={handleBoardRedo}
            title={t.canvasRedoTitle}
          >
            <Redo2 size={15} />
          </button>

          <select
            value={activeBoard.backdrop}
            onChange={(e) =>
              updateActiveBoard((b) => ({
                ...b,
                backdrop: e.target.value as SketchBackdropTheme,
              }))
            }
            className="sketch-mini-select"
            title={t.canvasBackdropSelectTitle}
          >
            <option value="sketch-dark">{t.canvasBackdropDark}</option>
            <option value="sketch-light">{t.canvasBackdropLight}</option>
            <option value="eng-grid">{t.canvasEngGridBackdrop}</option>
            <option value="blueprint">{t.canvasBackdropBlueprint}</option>
            <option value="warm-paper">{t.canvasBackdropWarmPaper}</option>
          </select>

          <button
            type="button"
            className={`btn btn-ghost btn-xs ${searchOpen ? 'active-toggle' : ''}`}
            onClick={() => {
              setSearchOpen((v) => !v);
              setSearchActiveIdx(0);
              window.setTimeout(() => searchInputRef.current?.focus(), 20);
            }}
            title={t.canvasFindBtnTitle}
          >
            <Search size={13} />
            <span className="hide-md">{t.canvasFindBtn}</span>
          </button>

          <button
            type="button"
            className={`btn btn-ghost btn-xs ${showGuidesGlobal ? 'active-toggle' : ''}`}
            onClick={() => setShowGuidesGlobal((v) => !v)}
            title={t.canvasToggleGuidesTitle}
            aria-pressed={showGuidesGlobal}
          >
            <Grid3x3 size={13} />
            <span className="hide-md">{t.canvasGuidesBtn}</span>
          </button>

          {/* Magnet Snap Split Toggle (1-click ON/OFF + compact target popover) */}
          <div className="sketch-popover-anchor sketch-snap-split">
            <button
              type="button"
              className={`btn btn-ghost btn-xs sketch-snap-main ${snapEnabled ? 'active-toggle' : ''}`}
              onClick={() => setSnapEnabled((v) => !v)}
              title={t.canvasToggleSnapTitle}
              aria-pressed={snapEnabled}
            >
              <Magnet size={13} />
              <span className="hide-md">{t.canvasSnapBtn}</span>
            </button>
            <button
              type="button"
              className={`btn btn-ghost btn-xs sketch-snap-caret ${snapEnabled ? 'active-toggle' : ''}`}
              onClick={() => {
                setIsPagesMenuOpen(false);
                setIsPrintoutMenuOpen(false);
                setIsSnapMenuOpen((v) => !v);
              }}
              title={t.canvasSnapOptionsTitle}
              aria-label={t.canvasSnapOptionsTitle}
              aria-expanded={isSnapMenuOpen}
            >
              <ChevronDown size={11} />
            </button>

            {isSnapMenuOpen && (
              <div className="sketch-dropdown-menu sketch-snap-popover">
                <div className="sketch-menu-label">{t.canvasSnapTargetsHeading}</div>
                <label className="sketch-snap-opt-row">
                  <input
                    type="checkbox"
                    checked={snapEnabled}
                    onChange={(e) => setSnapEnabled(e.target.checked)}
                  />
                  <span>
                    <strong>{t.canvasSnapMasterLabel}</strong>
                  </span>
                </label>
                <div className="sketch-menu-sep" />
                <label className={`sketch-snap-opt-row ${!snapEnabled ? 'disabled' : ''}`}>
                  <input
                    type="checkbox"
                    checked={snapToGuidesOpt}
                    disabled={!snapEnabled}
                    onChange={(e) => setSnapToGuidesOpt(e.target.checked)}
                  />
                  <span className="sketch-snap-swatch guide" />
                  <span>{t.canvasSnapGuidesOpt}</span>
                </label>
                <label className={`sketch-snap-opt-row ${!snapEnabled ? 'disabled' : ''}`}>
                  <input
                    type="checkbox"
                    checked={snapToLayersOpt}
                    disabled={!snapEnabled}
                    onChange={(e) => setSnapToLayersOpt(e.target.checked)}
                  />
                  <span className="sketch-snap-swatch layer" />
                  <span>{t.canvasSnapLayersOpt}</span>
                </label>
                <label className={`sketch-snap-opt-row ${!snapEnabled ? 'disabled' : ''}`}>
                  <input
                    type="checkbox"
                    checked={snapToBaselineOpt}
                    disabled={!snapEnabled}
                    onChange={(e) => setSnapToBaselineOpt(e.target.checked)}
                  />
                  <span className="sketch-snap-swatch baseline" />
                  <span>{t.canvasSnapBaselineOpt}</span>
                </label>
                <label className={`sketch-snap-opt-row ${!snapEnabled ? 'disabled' : ''}`}>
                  <input
                    type="checkbox"
                    checked={snapToDotGridOpt}
                    disabled={!snapEnabled}
                    onChange={(e) => setSnapToDotGridOpt(e.target.checked)}
                  />
                  <span className="sketch-snap-swatch dot" />
                  <span>{t.canvasSnapDotGridOpt}</span>
                </label>
                <div className="sketch-snap-hint">{t.canvasSnapAltHint}</div>
              </div>
            )}
          </div>

          <div className="sketch-zoom-cluster">
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() =>
                updateActiveBoard((b) => ({
                  ...b,
                  viewport: { ...b.viewport, zoom: Math.max(0.1, zoom / 1.2) },
                }))
              }
            >
              −
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() =>
                updateActiveBoard((b) => ({
                  ...b,
                  viewport: { panX: 110, panY: 64, zoom: 1.0 },
                }))
              }
              title={t.canvasResetZoomTitle}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() =>
                updateActiveBoard((b) => ({
                  ...b,
                  viewport: { ...b.viewport, zoom: Math.min(8.0, zoom * 1.2) },
                }))
              }
            >
              +
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => fitBoardToViewport()}
              title={t.cvZoomToFitAll}
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>

        <div className="sketch-topbar-right">
          {draftBezierNodes.length > 0 && (
            <button
              type="button"
              className="btn btn-primary btn-xs"
              onClick={() => commitDraftBezier(false)}
            >
              Finish Bezier ({draftBezierNodes.length} pts)
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-xs hide-sm"
            onClick={() => handleExportPdf('artboards-pages', false)}
          >
            <Download size={13} />
            <span>{t.canvasExportPdfBtn}</span>
          </button>
          <button
            type="button"
            className={`btn btn-ghost btn-xs ${rightOpen ? 'active-toggle' : ''}`}
            onClick={() => setRightOpen((v) => !v)}
            title={t.canvasInspectorBtnTitle}
          >
            <SlidersHorizontal size={14} />
            <span className="hide-sm">{t.canvasInspectorBtn}</span>
          </button>
        </div>
      </div>

      {busyText && (
        <div className="sketch-busy-banner">
          <Sparkles size={14} />
          <span>{busyText}</span>
        </div>
      )}

      {/* ============================================================
          MAIN 3-PANE SKETCH BODY (LAYERS | 2D INFINITE STAGE | INSPECTOR)
         ============================================================ */}
      <div className="sketch-main-area">
        {/* LEFT SIDEBAR: BOARDS + ARTBOARDS & LAYERS TREE */}
        {leftOpen && (
          <aside className="sketch-left-panel">
            <div className="sketch-panel-section sketch-notebook-tree-section">
              <div className="sketch-sec-header">
                <span>{t.canvasNotebooksHeading}</span>
                <div className="sketch-mini-btns">
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    onClick={handleAddNotebook}
                    title={t.canvasNewNotebookTip}
                  >
                    <FolderPlus size={13} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    onClick={() => boardFileInputRef.current?.click()}
                    title={t.cvOpenPdfcanvasBoardFile}
                  >
                    <FolderOpen size={13} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    onClick={handleSaveBoardFile}
                    title={t.cvSavePortablePdfcanvasBoard}
                  >
                    <Save size={13} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    onClick={() => setLeftOpen(false)}
                    title={t.cvCollapseSidebar}
                  >
                    <PanelLeftClose size={13} />
                  </button>
                </div>
              </div>

              {/* 3-Level Notebook -> Section -> Page (Canvas) Folder Tree */}
              <div className="sketch-notebook-tree">
                {notebooks.map((nb) => {
                  const nbSections = sections.filter((s) => s.notebookId === nb.id);
                  const nbExpanded = nb.expanded !== false;
                  const isRenamingNb =
                    renamingTreeNode?.kind === 'notebook' && renamingTreeNode.id === nb.id;
                  return (
                    <div key={nb.id} className="nb-tree-notebook">
                      <div
                        className="nb-tree-row nb-level-notebook"
                        onClick={() =>
                          persistHierarchy(
                            notebooks.map((n) =>
                              n.id === nb.id ? { ...n, expanded: !nbExpanded } : n
                            ),
                            sections
                          )
                        }
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setRenamingTreeNode({ kind: 'notebook', id: nb.id, draft: nb.name });
                        }}
                      >
                        <span className="nb-chevron">
                          {nbExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        </span>
                        <BookOpen size={13} style={{ color: nb.color, flexShrink: 0 }} />
                        {isRenamingNb ? (
                          <input
                            type="text"
                            className="board-inline-input"
                            value={renamingTreeNode.draft}
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setRenamingTreeNode({ ...renamingTreeNode, draft: e.target.value })
                            }
                            onBlur={commitTreeNodeRename}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') commitTreeNodeRename();
                              if (e.key === 'Escape') setRenamingTreeNode(null);
                            }}
                          />
                        ) : (
                          <span className="nb-tree-label" title={`${nb.name} (double-click to rename)`}>
                            {nb.name}
                          </span>
                        )}
                        <div className="nb-row-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="sketch-icon-btn"
                            onClick={() => handleAddSectionToNotebook(nb.id)}
                            title={t.canvasNewSectionTip}
                          >
                            <Plus size={12} />
                          </button>
                          {notebooks.length > 1 && (
                            <button
                              type="button"
                              className="sketch-icon-btn"
                              onClick={() => handleDeleteNotebook(nb.id)}
                              title={t.cvDeleteNotebookPagesAre}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </div>

                      {nbExpanded && (
                        <div className="nb-tree-children">
                          {nbSections.map((sec) => {
                            const secPages = boards.filter((b) => b.sectionId === sec.id);
                            const secExpanded = sec.expanded !== false;
                            const isRenamingSec =
                              renamingTreeNode?.kind === 'section' &&
                              renamingTreeNode.id === sec.id;
                            return (
                              <div key={sec.id} className="nb-tree-section">
                                <div
                                  className="nb-tree-row nb-level-section"
                                  onClick={() =>
                                    persistHierarchy(
                                      notebooks,
                                      sections.map((s) =>
                                        s.id === sec.id ? { ...s, expanded: !secExpanded } : s
                                      )
                                    )
                                  }
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    setRenamingTreeNode({
                                      kind: 'section',
                                      id: sec.id,
                                      draft: sec.name,
                                    });
                                  }}
                                >
                                  <span className="nb-chevron">
                                    {secExpanded ? (
                                      <ChevronDown size={11} />
                                    ) : (
                                      <ChevronRight size={11} />
                                    )}
                                  </span>
                                  <Folder size={12} style={{ color: sec.color, flexShrink: 0 }} />
                                  {isRenamingSec ? (
                                    <input
                                      type="text"
                                      className="board-inline-input"
                                      value={renamingTreeNode.draft}
                                      autoFocus
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) =>
                                        setRenamingTreeNode({
                                          ...renamingTreeNode,
                                          draft: e.target.value,
                                        })
                                      }
                                      onBlur={commitTreeNodeRename}
                                      onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter') commitTreeNodeRename();
                                        if (e.key === 'Escape') setRenamingTreeNode(null);
                                      }}
                                    />
                                  ) : (
                                    <span
                                      className="nb-tree-label"
                                      title={`${sec.name} (${secPages.length} pages · double-click to rename)`}
                                    >
                                      {sec.name}
                                    </span>
                                  )}
                                  <span className="nb-count-badge">{secPages.length}</span>
                                  <div
                                    className="nb-row-actions"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="sketch-icon-btn"
                                      onClick={() => handleCreatePageInSection(nb.id, sec.id)}
                                      title={t.canvasNewPageTip}
                                    >
                                      <Plus size={12} />
                                    </button>
                                    {nbSections.length > 1 && (
                                      <button
                                        type="button"
                                        className="sketch-icon-btn"
                                        onClick={() => handleDeleteSection(sec.id)}
                                        title={t.cvDeleteSectionPagesMove}
                                      >
                                        <Trash2 size={11} />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {secExpanded && (
                                  <div className="nb-tree-pages">
                                    {secPages.length === 0 ? (
                                      <button
                                        type="button"
                                        className="nb-empty-page-btn"
                                        onClick={() => handleCreatePageInSection(nb.id, sec.id)}
                                      >
                                        + {t.canvasNewPageTip}
                                      </button>
                                    ) : (
                                      secPages.map((b) => (
                                        <div
                                          key={b.id}
                                          className={`nb-tree-row nb-level-page ${
                                            b.id === activeBoard.id ? 'active' : ''
                                          }`}
                                          onClick={() => {
                                            setActiveBoardId(b.id);
                                            setSelectedIds([]);
                                            setInlineEditId(null);
                                            setBoardUndo([]);
                                            setBoardRedo([]);
                                          }}
                                        >
                                          <FileText
                                            size={12}
                                            style={{
                                              color:
                                                b.id === activeBoard.id
                                                  ? 'var(--accent-fg)'
                                                  : 'var(--text-muted)',
                                              flexShrink: 0,
                                            }}
                                          />
                                          {b.id === activeBoard.id ? (
                                            <input
                                              type="text"
                                              value={b.title}
                                              onChange={(e) =>
                                                updateActiveBoard((cur) => ({
                                                  ...cur,
                                                  title: e.target.value,
                                                }))
                                              }
                                              className="board-inline-input"
                                              onClick={(e) => e.stopPropagation()}
                                            />
                                          ) : (
                                            <span className="nb-tree-label">{b.title}</span>
                                          )}
                                          {boards.length > 1 && (
                                            <button
                                              type="button"
                                              className="sketch-icon-btn nb-page-del"
                                              onClick={async (e) => {
                                                e.stopPropagation();
                                                await deleteSketchBoardById(b.id);
                                                const rem = boards.filter((x) => x.id !== b.id);
                                                setBoards(rem);
                                                if (activeBoard.id === b.id && rem[0]) {
                                                  setActiveBoardId(rem[0].id);
                                                }
                                              }}
                                              title={t.cvDeletePage}
                                            >
                                              <Trash2 size={11} />
                                            </button>
                                          )}
                                        </div>
                                      ))
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="sketch-panel-section layers-grow">
              <div className="sketch-left-tabbar">
                <button
                  type="button"
                  className={`sketch-ltab-btn ${leftTab === 'layers' ? 'active' : ''}`}
                  onClick={() => setLeftTab('layers')}
                  title={`${t.canvasTabLayers} (${activeBoard.items.length})`}
                >
                  <Layers size={11} /> {t.canvasTabLayers}
                </button>
                <button
                  type="button"
                  className={`sketch-ltab-btn ${leftTab === 'layouts' ? 'active' : ''}`}
                  onClick={() => setLeftTab('layouts')}
                >
                  <LayoutTemplate size={11} /> {t.canvasTabLayouts}
                </button>
                <button
                  type="button"
                  className={`sketch-ltab-btn ${leftTab === 'stencils' ? 'active' : ''}`}
                  onClick={() => setLeftTab('stencils')}
                >
                  <Shapes size={11} /> {t.canvasTabStencils}
                </button>
              </div>

              {leftTab === 'layers' ? (
                <>
                  <div className="sketch-sec-header">
                    <span>{t.cvMarqueeShiftClickCtrl}</span>
                    <button
                      type="button"
                      className="sketch-link-btn"
                      onClick={() => {
                        const anyUnlockedArtboard = activeBoard.items.some(
                          (i) => (i.kind === 'pdf-artboard' || i.kind === 'artboard') && !i.locked
                        );
                        updateActiveBoard((b) => ({
                          ...b,
                          items: b.items.map((it) =>
                            it.kind === 'pdf-artboard' || it.kind === 'artboard'
                              ? { ...it, locked: anyUnlockedArtboard }
                              : it
                          ),
                        }));
                      }}
                      title={t.cvLockUnlockAllArtboards}
                    >
                      Lock Printouts
                    </button>
                  </div>

                  <div className="sketch-layers-tree">
                    {[...activeBoard.items].reverse().map((item) => {
                      const isArtboard = item.kind === 'pdf-artboard' || item.kind === 'artboard';
                      const active = selectedIdSet.has(item.id);
                      const tLayout = item.kind === 'text' ? storyLayouts.get(item.id) : undefined;
                      return (
                        <div
                          key={item.id}
                          className={`sketch-layer-row ${active ? 'active' : ''} ${
                            isArtboard ? 'artboard-row' : ''
                          }`}
                          onClick={(e) => {
                            selectOrToggleItem(item.id, { shift: e.shiftKey, alt: e.altKey });
                            setRightOpen(true);
                          }}
                        >
                          <span className="sketch-layer-title" title={item.name}>
                            {isArtboard
                              ? '▣ '
                              : item.kind === 'section-frame'
                                ? '§ '
                                : item.kind === 'code-block'
                                ? '</> '
                                : item.kind === 'sticky-note'
                                  ? '▤ '
                                  : item.kind === 'math-block'
                                    ? '∑ '
                                    : item.kind === 'checklist'
                                      ? '☑ '
                                      : item.kind === 'excerpt'
                                        ? '❝ '
                                        : item.kind === 'ink'
                                          ? '✎ '
                                          : item.kind === 'image'
                                            ? '◫ '
                                            : item.kind === 'text'
                                              ? 'T '
                                              : '◇ '}
                            {item.name}
                            {item.groupId && <span className="sketch-layer-grp-tag">GRP</span>}
                            {tLayout && tLayout.chainLength > 1 && (
                              <span className="sketch-layer-grp-tag" title={t.cvLinkedTextChain}>
                                {tLayout.chainIndex + 1}/{tLayout.chainLength}
                              </span>
                            )}
                            {item.textWrapEnabled && (
                              <span className="sketch-layer-grp-tag wrap-tag" title={t.cvTextWrapActive}>
                                W
                              </span>
                            )}
                          </span>
                          <div
                            className="sketch-layer-Quick"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="sketch-icon-btn"
                              onClick={() =>
                                updateActiveBoard((b) => ({
                                  ...b,
                                  items: b.items.map((x) =>
                                    x.id === item.id ? { ...x, locked: !x.locked } : x
                                  ),
                                }))
                              }
                              title={item.locked ? 'Unlock layer' : 'Lock layer'}
                            >
                              {item.locked ? <Lock size={11} /> : <Unlock size={11} />}
                            </button>
                            <button
                              type="button"
                              className="sketch-icon-btn"
                              onClick={() =>
                                updateActiveBoard((b) => ({
                                  ...b,
                                  items: b.items.map((x) =>
                                    x.id === item.id ? { ...x, visible: !x.visible } : x
                                  ),
                                }))
                              }
                              title={item.visible ? 'Hide layer' : 'Show layer'}
                            >
                              {item.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : leftTab === 'layouts' ? (
                <div className="sketch-layouts-pane">
                  <div className="sketch-sec-header">
                    <span>{t.canvasAddPrintPage}</span>
                  </div>
                  <div className="sketch-preset-chip-grid compact">
                    {QUICK_PRINT_PRESET_IDS.map((pid) => {
                      const spec = getPrintPagePreset(pid);
                      return (
                        <button
                          key={spec.id}
                          type="button"
                          className="sketch-preset-pill"
                          onClick={() => handleInsertPrintArtboard(spec.id)}
                          title={`${spec.label} (${spec.sizeNote})`}
                        >
                          <strong>{spec.shortLabel}</strong>
                          <span>{spec.sizeNote.split('·')[0].trim()}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="sketch-sec-header" style={{ marginTop: 10 }}>
                    <span>{t.canvasStudyNotebookHeading}</span>
                  </div>
                  <div className="sketch-starter-card-list" style={{ marginBottom: 10 }}>
                    <div className="sketch-starter-card">
                      <svg viewBox="0 0 88 58" className="layout-starter-thumb" aria-hidden="true">
                        <rect x="4" y="4" width="80" height="50" rx="2" fill="#f7f9fc" stroke="#cbd5e1" strokeWidth="1" />
                        <rect x="8" y="8" width="34" height="10" rx="2" fill="#ede9fe" stroke="#a78bfa" strokeWidth="0.7" />
                        <rect x="8" y="21" width="34" height="18" rx="2" fill="#1c1f2b" />
                        <rect x="11" y="25" width="16" height="2" fill="#c4b5fd" />
                        <rect x="11" y="29" width="22" height="2" fill="#86efac" />
                        <rect x="11" y="33" width="14" height="2" fill="#7dd3fc" />
                        <rect x="8" y="41" width="34" height="10" rx="2" fill="#fef3c7" stroke="#eab308" strokeWidth="0.7" />
                        <rect x="46" y="8" width="34" height="19" rx="2" fill="#dcfce7" stroke="#4ade80" strokeWidth="0.7" />
                        <rect x="46" y="30" width="34" height="21" rx="2" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="0.7" strokeDasharray="2 2" />
                      </svg>
                      <div className="sketch-starter-card-info">
                        <strong>{t.canvasEngNotebookTitle}</strong>
                        <span className="sketch-starter-card-tag">{t.canvasEngNotebookTag}</span>
                        <div className="sketch-starter-card-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-xs"
                            onClick={() => handleLoadEngineeringNotebook(true)}
                          >
                            {t.canvasNewBoardBtn}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            onClick={() => handleLoadEngineeringNotebook(false)}
                          >
                            + {t.canvasAddPageBtn}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="sketch-sec-header" style={{ marginTop: 10 }}>
                    <span>{t.canvasMagazineFlyerStarters}</span>
                  </div>
                  <div className="sketch-starter-card-list">
                    {PUBLICATION_STARTER_TEMPLATES.map((tpl) => (
                      <div key={tpl.id} className="sketch-starter-card">
                        <MiniLayoutThumb id={tpl.id} accent={tpl.accentColor} />
                        <div className="sketch-starter-card-info">
                          <strong>{tpl.title}</strong>
                          <span className="sketch-starter-card-tag">{tpl.tag}</span>
                          <div className="sketch-starter-card-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-xs"
                              onClick={() => handleLoadPublicationStarter(tpl.id, true)}
                            >
                              {t.canvasNewBoardBtn}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              onClick={() => handleLoadPublicationStarter(tpl.id, false)}
                              title={t.cvInsertOntoActiveBoard}
                            >
                              + {t.canvasAddPageBtn}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="sketch-stencils-pane">
                  <div className="stencil-cat-pills">
                    {(['Flowchart', 'Wireframe', 'Callouts', 'Architecture & Math'] as StencilCategory[]).map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          className={`stencil-cat-btn ${stencilCategory === cat ? 'active' : ''}`}
                          onClick={() => setStencilCategory(cat)}
                        >
                          {cat === 'Architecture & Math' ? 'Arch / Math' : cat}
                        </button>
                      )
                    )}
                  </div>
                  <div className="stencil-grid">
                    {SKETCH_STENCILS.filter((s) => s.category === stencilCategory).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className="stencil-card-btn"
                        onClick={() => {
                          const stageRect = stageRef.current?.getBoundingClientRect();
                          const centerWorld = stageRect
                            ? clientToWorld(
                                stageRect.left + stageRect.width / 2,
                                stageRect.top + stageRect.height / 2
                              )
                            : { x: 360, y: 260 };
                          const created = instantiateStencilItem(st, centerWorld);
                          updateActiveBoard((b) => ({ ...b, items: [...b.items, created] }), true);
                          setSingleSelection(created.id);
                          setRightOpen(true);
                          onToast(`Added "${st.name}" stencil onto canvas`);
                        }}
                        title={`Insert ${st.name} vector stencil`}
                      >
                        <svg
                          viewBox={`0 0 ${st.viewBox.w} ${st.viewBox.h}`}
                          className="stencil-thumb-svg"
                        >
                          <path
                            d={st.pathData}
                            fill={st.fillEnabled ? st.defaultFill : 'none'}
                            stroke={st.defaultStroke}
                            strokeWidth={Math.max(3, st.viewBox.w / 32)}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                        </svg>
                        <span>{st.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* CENTER: INFINITE 2D CANVAS WITH RULERS, ALIGNMENT GUIDES & FLOATING DOCK */}
        <div
          ref={stageRef}
          className={`sketch-infinite-stage theme-${activeBoard.backdrop} ${
            tool === 'pan' || spacePressed ? 'cursor-grab' : tool === 'select' ? '' : 'cursor-cross'
          }`}
          style={{
            backgroundSize: `${dotPitch}px ${dotPitch}px`,
            backgroundPosition: `${panX % dotPitch}px ${panY % dotPitch}px`,
          }}
          onWheel={handleWheelZoom}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          onDoubleClick={(e) => {
            if (tool === 'bezier-pen' && draftBezierNodes.length >= 2) {
              commitDraftBezier(false);
              return;
            }
            if (tool === 'select' && !inlineEditId) {
              const targetTag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
              // Only drop a quick note if double-clicking directly on the empty stage / SVG background
              if (targetTag === 'svg' || targetTag === 'div') {
                const wpt = clientToWorld(e.clientX, e.clientY);
                const isDarkBg =
                  activeBoard.backdrop === 'sketch-dark' || activeBoard.backdrop === 'blueprint';
                const newText = createQuickTextItem(wpt.x - 10, wpt.y - 16, {
                  width: 280,
                  height: 64,
                  text: '',
                  color: isDarkBg ? '#f8fafc' : '#0f172a',
                  fontSize: 16,
                  fontWeight: '600',
                });
                updateActiveBoard((b) => ({ ...b, items: [...b.items, newText] }), true);
                setSingleSelection(newText.id);
                setInlineEditId(newText.id);
              }
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const f = e.dataTransfer.files?.[0];
            if (f) {
              e.preventDefault();
              e.stopPropagation();
              handleImportExternalFileOntoCanvas(f);
            }
          }}
        >
          {/* Top & Left macOS Sketch Rulers */}
          <div className="sketch-ruler-top">
            <span className="ruler-coord-pill">
              X: {Math.round(cursorWorld.x)} · Y: {Math.round(cursorWorld.y)}
            </span>
          </div>
          <div className="sketch-ruler-left" />

          {/* World-Transformed Vector & PDF Printout SVG Layer */}
          <svg className="sketch-world-svg">
            <defs>
              <marker
                id="live-sketch-arrow"
                markerWidth="10"
                markerHeight="8"
                refX="8.5"
                refY="4"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <path d="M0,0 L10,4 L0,8 z" fill="context-stroke" />
              </marker>
              <filter id="live-artboard-shadow" x="-15%" y="-15%" width="130%" height="135%">
                <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#000000" floodOpacity="0.28" />
              </filter>
              {activeBoard.items.map((it) => {
                if (!it.fillEnabled || !it.fillMode || it.fillMode === 'solid' || !it.gradient) {
                  return null;
                }
                if (it.fillMode === 'radial-gradient') {
                  return (
                    <radialGradient key={`lg-${it.id}`} id={`live-grad-${it.id}`} cx="50%" cy="50%" r="60%">
                      <stop offset="0%" stopColor={it.gradient.startColor} />
                      <stop offset="100%" stopColor={it.gradient.endColor} />
                    </radialGradient>
                  );
                }
                const coords = computeLinearGradientCoords(it.gradient.angleDeg);
                return (
                  <linearGradient
                    key={`lg-${it.id}`}
                    id={`live-grad-${it.id}`}
                    x1={coords.x1}
                    y1={coords.y1}
                    x2={coords.x2}
                    y2={coords.y2}
                  >
                    <stop offset="0%" stopColor={it.gradient.startColor} />
                    <stop offset="100%" stopColor={it.gradient.endColor} />
                  </linearGradient>
                );
              })}
              {/* Module 3: Vector Clip Masks for Image / Photo Crop Frames */}
              {activeBoard.items.map((it) => {
                if (it.kind !== 'image' && it.kind !== 'pdf-artboard') return null;
                const d = buildImageMaskSvgPath(
                  it.x,
                  it.y,
                  it.width,
                  it.height,
                  it.kind === 'image' ? it.imageMaskShape || 'rect' : 'rect',
                  it.cornerRadius || 0
                );
                return (
                  <clipPath key={`clip-${it.id}`} id={`live-img-clip-${it.id}`}>
                    <path d={d} />
                  </clipPath>
                );
              })}
              {/* Note/Code/Checklist/Math card clip paths */}
              {activeBoard.items.map((it) => {
                if (
                  it.kind !== 'sticky-note' &&
                  it.kind !== 'code-block' &&
                  it.kind !== 'checklist' &&
                  it.kind !== 'math-block'
                ) {
                  return null;
                }
                return (
                  <clipPath key={`card-clip-${it.id}`} id={`live-card-clip-${it.id}`}>
                    <rect
                      x={it.x}
                      y={it.y}
                      width={it.width}
                      height={it.height}
                      rx={it.cornerRadius || 8}
                    />
                  </clipPath>
                );
              })}
            </defs>

            <g transform={`translate(${panX}, ${panY}) scale(${zoom})`}>
              {activeBoard.items.map((it) => {
                if (!it.visible) return null;
                const cx = it.x + it.width / 2;
                const cy = it.y + it.height / 2;
                const rot = it.rotation ? `rotate(${it.rotation}, ${cx}, ${cy})` : undefined;
                const dash = it.strokeEnabled
                  ? dashArrayForStyle(it.dashStyle, it.strokeWidth)
                  : undefined;

                const fillPaint = resolveItemSvgFillPaint(it, 'live-grad');

                const onItemPointerDown = (e: React.PointerEvent) => {
                  if (tool !== 'select' || spacePressed || e.button === 1) return;
                  if (it.locked) return;
                  e.stopPropagation();

                  if (e.shiftKey) {
                    selectOrToggleItem(it.id, { shift: true, alt: e.altKey });
                    setRightOpen(true);
                    return;
                  }

                  // Determine active drag target set:
                  // - If clicking an item ALREADY in a multi-selection (without Alt), keep entire selection & drag together!
                  // - Else expand to full group (unless Alt+Click deep-selects single child inside group).
                  const activeDragIds =
                    selectedIdSet.has(it.id) && selectedIds.length > 1 && !e.altKey
                      ? selectedIds
                      : e.altKey
                        ? [it.id]
                        : expandSelectionWithGroups(activeBoard.items, [it.id]);

                  setSelectedIds(activeDragIds);

                  // Sticky Section Containment: dragging a section-frame moves ALL foreground items placed inside it together! (Hold Alt to move only the frame)
                  const expandedDragSet = new Set(activeDragIds);
                  if (!e.altKey) {
                    for (const id of activeDragIds) {
                      const targetIt = activeBoard.items.find((x) => x.id === id);
                      if (targetIt && targetIt.kind === 'section-frame') {
                        for (const ch of findSectionChildren(targetIt, activeBoard.items)) {
                          expandedDragSet.add(ch.id);
                        }
                      }
                    }
                  }

                  const dragItems = activeBoard.items.filter(
                    (x) => expandedDragSet.has(x.id) && !x.locked
                  );
                  const origBounds = computeSelectionBounds(
                    activeBoard.items.filter((x) => activeDragIds.includes(x.id) && !x.locked)
                  );
                  if (!origBounds || dragItems.length === 0) return;

                  const origSnapshots: Record<string, ItemMoveSnapshot> = {};
                  for (const di of dragItems) {
                    origSnapshots[di.id] = {
                      x: di.x,
                      y: di.y,
                      arrowEnd: di.arrowEnd ? { ...di.arrowEnd } : undefined,
                      bezierNodes: di.bezierNodes ? di.bezierNodes.map((n) => ({ ...n })) : undefined,
                      inkPoints: di.inkPoints ? di.inkPoints.map((p) => ({ ...p })) : undefined,
                    };
                  }

                  (stageRef.current as HTMLElement | null)?.setPointerCapture(e.pointerId);
                  const wpt = clientToWorld(e.clientX, e.clientY);
                  setInteraction({
                    kind: 'moving-items',
                    itemIds: dragItems.map((di) => di.id),
                    startWorldX: wpt.x,
                    startWorldY: wpt.y,
                    origBounds,
                    origSnapshots,
                    preDragItems: activeBoard.items,
                    hasMoved: false,
                  });
                };

                return (
                  <g
                    key={it.id}
                    transform={rot}
                    style={{
                      opacity: it.opacity,
                      mixBlendMode: it.blendMode,
                      cursor: tool === 'select' && !it.locked ? 'move' : undefined,
                    }}
                    onPointerDown={onItemPointerDown}
                    onDoubleClick={(e) => {
                      if (it.locked) return;
                      if (
                        it.kind === 'text' ||
                        it.kind === 'sticky-note' ||
                        it.kind === 'code-block' ||
                        it.kind === 'math-block' ||
                        it.kind === 'checklist' ||
                        it.kind === 'section-frame'
                      ) {
                        e.stopPropagation();
                        setSingleSelection(it.id);
                        setInlineChecklistDraft('');
                        setInlineEditId(it.id);
                      }
                    }}
                  >
                    {/* Sketch Artboard Title Label above Artboard top-left */}
                    {(it.kind === 'artboard' || it.kind === 'pdf-artboard') && (
                      <text
                        x={it.x}
                        y={it.y - 8 / zoom}
                        fontSize={11.5 / zoom}
                        fontWeight={600}
                        fill={
                          activeBoard.backdrop === 'sketch-light' ||
                          activeBoard.backdrop === 'warm-paper' ||
                          activeBoard.backdrop === 'eng-grid'
                            ? '#475569'
                            : '#94a3b8'
                        }
                        style={{ userSelect: 'none' }}
                      >
                        {it.name}
                      </text>
                    )}

                    {it.kind === 'artboard' && (
                      <rect
                        x={it.x}
                        y={it.y}
                        width={it.width}
                        height={it.height}
                        rx={it.cornerRadius}
                        fill={fillPaint}
                        fillOpacity={it.fillOpacity}
                        stroke={it.strokeEnabled ? it.strokeColor : 'none'}
                        strokeWidth={it.strokeWidth}
                        filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}
                      />
                    )}

                    {(it.kind === 'pdf-artboard' || it.kind === 'image') && (() => {
                      const maskShape = it.kind === 'image' ? it.imageMaskShape || 'rect' : 'rect';
                      const maskD = buildImageMaskSvgPath(
                        it.x,
                        it.y,
                        it.width,
                        it.height,
                        maskShape,
                        it.cornerRadius || 0
                      );
                      const openReplacePicker = (ev: React.MouseEvent) => {
                        if (it.kind !== 'image' || it.locked) return;
                        ev.stopPropagation();
                        setReplaceImageTargetId(it.id);
                        replaceImageInputRef.current?.click();
                      };

                      if (it.imageDataUrl) {
                        const z = Math.max(1, Math.min(3, it.imageZoom || 1));
                        const dw = it.width * z;
                        const dh = it.height * z;
                        const ox =
                          ((it.imageOffsetX || 0) / 100) *
                          ((dw - it.width) / 2 || it.width * 0.25);
                        const oy =
                          ((it.imageOffsetY || 0) / 100) *
                          ((dh - it.height) / 2 || it.height * 0.25);
                        const dx = it.x + (it.width - dw) / 2 - ox;
                        const dy = it.y + (it.height - dh) / 2 - oy;
                        const par = svgPreserveAspectForFit(
                          it.kind === 'image' ? it.imageFit || 'fill' : 'fill'
                        );
                        return (
                          <g
                            filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}
                            onDoubleClick={openReplacePicker}
                          >
                            <path d={maskD} fill="#ffffff" />
                            <image
                              href={it.imageDataUrl}
                              x={dx}
                              y={dy}
                              width={dw}
                              height={dh}
                              preserveAspectRatio={par}
                              clipPath={`url(#live-img-clip-${it.id})`}
                            />
                            {it.strokeEnabled && (
                              <path
                                d={maskD}
                                fill="none"
                                stroke={it.strokeColor}
                                strokeWidth={it.strokeWidth}
                                strokeDasharray={dash}
                              />
                            )}
                          </g>
                        );
                      }

                      // Unfilled editable editorial Photo Mask Placeholder (double-click to place image)
                      const lfs = Math.max(7.5, Math.min(11.5, it.width / 23));
                      return (
                        <g
                          filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}
                          onDoubleClick={openReplacePicker}
                        >
                          <path d={maskD} fill={it.fillColor || '#e2e8f0'} fillOpacity={it.fillOpacity} />
                          <g clipPath={`url(#live-img-clip-${it.id})`} pointerEvents="none">
                            <line
                              x1={it.x}
                              y1={it.y}
                              x2={it.x + it.width}
                              y2={it.y + it.height}
                              stroke="#64748b"
                              strokeOpacity={0.35}
                              strokeWidth={1}
                              strokeDasharray="5 4"
                            />
                            <line
                              x1={it.x + it.width}
                              y1={it.y}
                              x2={it.x}
                              y2={it.y + it.height}
                              stroke="#64748b"
                              strokeOpacity={0.35}
                              strokeWidth={1}
                              strokeDasharray="5 4"
                            />
                          </g>
                          {it.width >= 72 && (
                            <text
                              x={cx}
                              y={cy + lfs * 0.35}
                              textAnchor="middle"
                              fontSize={lfs}
                              fontWeight={700}
                              fill="#334155"
                              fillOpacity={0.82}
                              style={{ userSelect: 'none', pointerEvents: 'none' }}
                            >
                              {(it.imagePlaceholderLabel || 'DOUBLE-CLICK TO PLACE PHOTO').slice(0, 42)}
                            </text>
                          )}
                          {it.strokeEnabled && (
                            <path
                              d={maskD}
                              fill="none"
                              stroke={it.strokeColor}
                              strokeWidth={it.strokeWidth}
                              strokeDasharray={dash}
                            />
                          )}
                        </g>
                      );
                    })()}

                    {/* Phase 17 LiquidText-Style Citation-Linked PDF Excerpt Card */}
                    {it.kind === 'excerpt' && it.excerptMeta && (
                      <g filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}>
                        <rect
                          x={it.x}
                          y={it.y}
                          width={it.width}
                          height={it.height}
                          rx={it.cornerRadius}
                          fill={fillPaint}
                          fillOpacity={it.fillOpacity}
                          stroke={it.excerptMeta.accentColor || it.strokeColor}
                          strokeWidth={Math.max(1.8, it.strokeWidth)}
                        />
                        <rect
                          x={it.x}
                          y={it.y}
                          width={it.width}
                          height={30}
                          rx={it.cornerRadius}
                          fill={it.excerptMeta.accentColor || '#38bdf8'}
                          fillOpacity={0.22}
                        />
                        <text
                          x={it.x + 12}
                          y={it.y + 19}
                          fontSize={11}
                          fontWeight={700}
                          fill="#e0f2fe"
                          style={{ userSelect: 'none' }}
                        >
                          ❝ EXCERPT · {it.excerptMeta.fileName.slice(0, 18)}
                        </text>
                        <g
                          style={{ cursor: 'pointer' }}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (it.excerptMeta && onJumpToPdfExcerpt) {
                              onJumpToPdfExcerpt(it.excerptMeta);
                            }
                          }}
                        >
                          <rect
                            x={it.x + it.width - 78}
                            y={it.y + 5}
                            width={70}
                            height={20}
                            rx={10}
                            fill={it.excerptMeta.accentColor || '#38bdf8'}
                          />
                          <text
                            x={it.x + it.width - 43}
                            y={it.y + 18.5}
                            textAnchor="middle"
                            fontSize={10}
                            fontWeight={800}
                            fill="#0f172a"
                            style={{ userSelect: 'none' }}
                          >
                            ↗ p.{it.excerptMeta.pageNumber}
                          </text>
                        </g>

                        {it.imageDataUrl ? (
                          <image
                            href={it.imageDataUrl}
                            x={it.x + 10}
                            y={it.y + 38}
                            width={Math.max(40, it.width - 20)}
                            height={Math.max(40, it.height - 48)}
                            preserveAspectRatio="xMidYMid meet"
                          />
                        ) : (
                          <foreignObject
                            x={it.x + 12}
                            y={it.y + 36}
                            width={Math.max(60, it.width - 24)}
                            height={Math.max(40, it.height - 44)}
                          >
                            <div className="sketch-excerpt-quote-body">
                              {it.textContent}
                            </div>
                          </foreignObject>
                        )}
                      </g>
                    )}

                    {/* Phase 17 Vector Stencil / Boolean Operation Path */}
                    {it.kind === 'path' && it.svgPathData && (
                      <g
                        transform={`translate(${it.x}, ${it.y}) scale(${
                          it.width / Math.max(1, it.svgPathViewBox?.w || it.width)
                        }, ${it.height / Math.max(1, it.svgPathViewBox?.h || it.height)})`}
                        filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}
                      >
                        <path
                          d={it.svgPathData}
                          fill={fillPaint}
                          fillOpacity={it.fillOpacity}
                          fillRule={it.svgFillRule || 'evenodd'}
                          stroke={it.strokeEnabled ? it.strokeColor : 'none'}
                          strokeWidth={
                            it.strokeWidth /
                            Math.max(
                              0.2,
                              (it.width / Math.max(1, it.svgPathViewBox?.w || it.width) +
                                it.height / Math.max(1, it.svgPathViewBox?.h || it.height)) /
                                2
                            )
                          }
                          strokeDasharray={dash}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}

                    {it.kind === 'rect' && (
                      <rect
                        x={it.x}
                        y={it.y}
                        width={it.width}
                        height={it.height}
                        rx={it.cornerRadius}
                        fill={fillPaint}
                        fillOpacity={it.fillOpacity}
                        stroke={it.strokeEnabled ? it.strokeColor : 'none'}
                        strokeWidth={it.strokeWidth}
                        strokeDasharray={dash}
                        filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}
                      />
                    )}

                    {it.kind === 'ellipse' && (
                      <ellipse
                        cx={cx}
                        cy={cy}
                        rx={it.width / 2}
                        ry={it.height / 2}
                        fill={fillPaint}
                        fillOpacity={it.fillOpacity}
                        stroke={it.strokeEnabled ? it.strokeColor : 'none'}
                        strokeWidth={it.strokeWidth}
                        strokeDasharray={dash}
                        filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}
                      />
                    )}

                    {it.kind === 'star' && (
                      <polygon
                        points={buildStarPolygonPoints(
                          it.x,
                          it.y,
                          it.width,
                          it.height,
                          it.starPoints || 5
                        )}
                        fill={fillPaint}
                        fillOpacity={it.fillOpacity}
                        stroke={it.strokeEnabled ? it.strokeColor : 'none'}
                        strokeWidth={it.strokeWidth}
                        strokeDasharray={dash}
                        strokeLinejoin="round"
                      />
                    )}

                    {it.kind === 'arrow' && (() => {
                      const geom = resolveConnectorGeometry(it, activeBoard.items);
                      const isSelArrow = selectedIdSet.has(it.id);
                      return (
                        <g>
                          {/* Invisible fat hit target for easy arrow clicking */}
                          <path
                            d={geom.pathD}
                            fill="none"
                            stroke="transparent"
                            strokeWidth={Math.max(14 / zoom, it.strokeWidth + 8)}
                          />
                          <path
                            d={geom.pathD}
                            fill="none"
                            stroke={it.strokeColor}
                            strokeWidth={isSelArrow ? it.strokeWidth + 1 : it.strokeWidth}
                            strokeDasharray={dash}
                            strokeLinecap="round"
                            markerEnd="url(#live-sketch-arrow)"
                          />
                          {geom.isMagneticallyBound && isSelArrow && (
                            <>
                              <circle cx={geom.x1} cy={geom.y1} r={4.5 / zoom} fill="#10b981" stroke="#fff" strokeWidth={1.5 / zoom} />
                              <circle cx={geom.x2} cy={geom.y2} r={4.5 / zoom} fill="#38bdf8" stroke="#fff" strokeWidth={1.5 / zoom} />
                            </>
                          )}
                          {it.connectorLabel && (
                            <g>
                              <rect
                                x={geom.midX - Math.max(36, it.connectorLabel.length * 4.2)}
                                y={geom.midY - 11}
                                width={Math.max(72, it.connectorLabel.length * 8.4)}
                                height={22}
                                rx={11}
                                fill="#0f172a"
                                stroke={it.strokeColor}
                                strokeWidth={1.2}
                              />
                              <text
                                x={geom.midX}
                                y={geom.midY + 4}
                                textAnchor="middle"
                                fontSize={11}
                                fontWeight={600}
                                fill="#f8fafc"
                                style={{ userSelect: 'none' }}
                              >
                                {it.connectorLabel}
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })()}

                    {it.kind === 'bezier' && it.bezierNodes && (
                      <path
                        d={buildBezierSvgPath(it.bezierNodes, it.bezierClosed)}
                        fill={it.bezierClosed && it.fillEnabled ? it.fillColor : 'none'}
                        fillOpacity={it.fillOpacity}
                        stroke={it.strokeEnabled ? it.strokeColor : 'none'}
                        strokeWidth={it.strokeWidth}
                        strokeDasharray={dash}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {it.kind === 'ink' && it.inkPoints && (
                      (() => {
                        const { d, isRibbon } = buildStylusInkSvgPath(
                          it.inkPoints,
                          it.strokeWidth,
                          it.brushPreset || 'fineliner'
                        );
                        return isRibbon ? (
                          <path d={d} fill={it.strokeColor} stroke="none" />
                        ) : (
                          <path
                            d={d}
                            fill="none"
                            stroke={it.strokeColor}
                            strokeWidth={it.strokeWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        );
                      })()
                    )}

                    {it.kind === 'text' && (() => {
                      const tLayout = storyLayouts.get(it.id);
                      const head =
                        (tLayout
                          ? activeBoard.items.find((x) => x.id === tLayout.storyHeadId)
                          : undefined) || it;
                      const fs = head.fontSize || 18;
                      const fallbackFam: 'sans' | 'serif' | 'mono' = (head.fontFamily || '')
                        .toLowerCase()
                        .includes('serif')
                        ? 'serif'
                        : (head.fontFamily || '').toLowerCase().includes('mono')
                          ? 'mono'
                          : 'sans';
                      const cssFam = head.vaultFontId
                        ? resolveLiveCssFontFamily(fallbackFam, head.vaultFontId, vaultFonts)
                        : head.fontFamily || 'Inter, sans-serif';
                      const isSelText = selectedIdSet.has(it.id);
                      const showFrameOutline =
                        showGuidesGlobal &&
                        (isSelText ||
                          (tLayout && tLayout.chainLength > 1) ||
                          (it.textColumns && it.textColumns > 1));

                      return (
                        <g>
                          {/* Transparent hit area covering entire editorial text frame */}
                          <rect
                            x={it.x}
                            y={it.y}
                            width={it.width}
                            height={it.height}
                            rx={it.cornerRadius || 0}
                            fill={it.frameBgEnabled ? it.frameBgColor || '#f1f5f9' : 'transparent'}
                            stroke={
                              it.strokeEnabled && it.strokeWidth > 0
                                ? it.strokeColor
                                : showFrameOutline
                                  ? '#6366f1'
                                  : 'none'
                            }
                            strokeWidth={
                              it.strokeEnabled && it.strokeWidth > 0 ? it.strokeWidth : 0.75 / zoom
                            }
                            strokeOpacity={it.strokeEnabled && it.strokeWidth > 0 ? 1 : 0.38}
                            strokeDasharray={
                              it.strokeEnabled && it.strokeWidth > 0
                                ? dash
                                : showFrameOutline
                                  ? `${3 / zoom} ${3 / zoom}`
                                  : undefined
                            }
                          />
                          {/* Internal multi-column gutter guides when Guides ON */}
                          {showFrameOutline &&
                            tLayout &&
                            tLayout.columnRects.length > 1 &&
                            tLayout.columnRects.slice(0, -1).map((cr, cIdx) => {
                              const nextCr = tLayout.columnRects[cIdx + 1];
                              return (
                                <line
                                  key={`cg-${cIdx}`}
                                  x1={(cr.x + cr.width + nextCr.x) / 2}
                                  y1={cr.y}
                                  x2={(cr.x + cr.width + nextCr.x) / 2}
                                  y2={cr.y + cr.height}
                                  stroke="#6366f1"
                                  strokeOpacity={0.28}
                                  strokeWidth={0.75 / zoom}
                                  strokeDasharray={`${2 / zoom} ${2 / zoom}`}
                                  pointerEvents="none"
                                />
                              );
                            })}
                          {/* Oversized Editorial Drop Cap */}
                          {tLayout?.dropCap && (
                            <text
                              x={tLayout.dropCap.x}
                              y={tLayout.dropCap.y}
                              fill={tLayout.dropCap.color}
                              fontFamily={cssFam}
                              fontSize={tLayout.dropCap.fontSize}
                              fontWeight="700"
                              style={{ userSelect: 'none' }}
                            >
                              {tLayout.dropCap.char}
                            </text>
                          )}
                          {/* Laid-out Multi-Column / Linked / Wrapped Text Lines */}
                          {inlineEditId !== it.id && tLayout?.lines.map((ln, idx) => {
                            const anchor =
                              ln.align === 'center'
                                ? 'middle'
                                : ln.align === 'right'
                                  ? 'end'
                                  : 'start';
                            const lx =
                              ln.align === 'center'
                                ? ln.x + ln.slotWidth / 2
                                : ln.align === 'right'
                                  ? ln.x + ln.slotWidth
                                  : ln.x;
                            return (
                              <text
                                key={idx}
                                x={lx}
                                y={ln.y}
                                textAnchor={anchor}
                                fill={head.fillColor}
                                fontFamily={cssFam}
                                fontSize={fs}
                                fontWeight={head.fontWeight || '600'}
                                fontStyle={head.fontStyle === 'italic' ? 'italic' : 'normal'}
                                letterSpacing={head.letterSpacing || undefined}
                                wordSpacing={
                                  ln.justifyWordExtra > 0.02 ? ln.justifyWordExtra : undefined
                                }
                                style={{ userSelect: 'none' }}
                              >
                                {ln.text}
                              </text>
                            );
                          })}
                          {/* Empty continuation frame hint */}
                          {tLayout &&
                            tLayout.isLinkedContinuation &&
                            tLayout.lines.length === 0 &&
                            showGuidesGlobal && (
                              <text
                                x={cx}
                                y={cy}
                                textAnchor="middle"
                                fontSize={10}
                                fill="#64748b"
                                style={{ userSelect: 'none', pointerEvents: 'none' }}
                              >
                                Linked Frame {tLayout.chainIndex + 1} (ready for overflow)
                              </text>
                            )}
                        </g>
                      );
                    })()}

                    {/* Freeform Engineering Sticky Note Card */}
                    {it.kind === 'sticky-note' && (() => {
                      const th = STICKY_NOTE_THEMES[it.stickyColor || 'butter'] || STICKY_NOTE_THEMES.butter;
                      const fs = Math.max(9, it.fontSize || 13);
                      const lh = Math.round(fs * (it.lineHeight || 1.45));
                      const maxChars = Math.max(12, Math.floor((it.width - 28) / (fs * 0.56)));
                      const wrapped: string[] = [];
                      for (const rawPara of (it.textContent || '').split(/\r?\n/)) {
                        if (!rawPara.trim()) {
                          wrapped.push('');
                          continue;
                        }
                        const words = rawPara.split(/\s+/);
                        let cur = '';
                        for (const w of words) {
                          if (!cur) cur = w;
                          else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
                          else {
                            wrapped.push(cur);
                            cur = w;
                          }
                        }
                        if (cur) wrapped.push(cur);
                      }
                      const maxRows = Math.max(1, Math.floor((it.height - 42) / lh));
                      return (
                        <g filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}>
                          <g clipPath={`url(#live-card-clip-${it.id})`}>
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={it.height}
                              rx={it.cornerRadius || 8}
                              fill={th.bg}
                            />
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={28}
                              fill={th.headerBg}
                            />
                            <text
                              x={it.x + 12}
                              y={it.y + 18}
                              fill={th.ink}
                              fontFamily="Inter, sans-serif"
                              fontSize={11}
                              fontWeight={700}
                              style={{ userSelect: 'none' }}
                            >
                              {it.noteTitle || 'Quick Note'}
                            </text>
                            {inlineEditId !== it.id &&
                              wrapped.slice(0, maxRows).map((ln, idx) => (
                                <text
                                  key={idx}
                                  x={it.x + 14}
                                  y={it.y + 46 + idx * lh}
                                  fill={th.ink}
                                  fontFamily="Inter, sans-serif"
                                  fontSize={fs}
                                  style={{ userSelect: 'none' }}
                                >
                                  {ln}
                                </text>
                              ))}
                          </g>
                          <rect
                            x={it.x}
                            y={it.y}
                            width={it.width}
                            height={it.height}
                            rx={it.cornerRadius || 8}
                            fill="none"
                            stroke={th.border}
                            strokeWidth={1.3}
                          />
                        </g>
                      );
                    })()}

                    {/* IDE-Style Syntax-Highlighted Engineering Code Block Card */}
                    {it.kind === 'code-block' && (() => {
                      const pal = CODE_THEME_PALETTES[it.codeTheme || 'dark'];
                      const lang = it.codeLanguage || 'python';
                      const langOpt = CODE_LANGUAGE_OPTIONS.find((l) => l.id === lang);
                      const fs = Math.max(9, it.fontSize || 12);
                      const lh = Math.round(fs * (it.lineHeight || 1.52));
                      const showNums = it.codeShowLineNumbers !== false;
                      const gutterW = showNums ? Math.max(26, Math.round(fs * 2.5)) : 12;
                      const rawLines = (it.textContent || '').split(/\r?\n/);
                      const maxRows = Math.max(1, Math.floor((it.height - 40) / lh));
                      const isCopied = copiedCodeId === it.id;
                      return (
                        <g filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}>
                          <g clipPath={`url(#live-card-clip-${it.id})`}>
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={it.height}
                              rx={it.cornerRadius || 8}
                              fill={pal.bg}
                            />
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={30}
                              fill={pal.headerBg}
                            />
                            {/* Language pill */}
                            <rect
                              x={it.x + 10}
                              y={it.y + 7}
                              width={36}
                              height={16}
                              rx={4}
                              fill={pal.badgeBg}
                            />
                            <text
                              x={it.x + 28}
                              y={it.y + 18.5}
                              textAnchor="middle"
                              fill={pal.badgeText}
                              fontFamily="Consolas, monospace"
                              fontSize={9.5}
                              fontWeight={700}
                              style={{ userSelect: 'none' }}
                            >
                              {langOpt?.shortLabel || lang.toUpperCase()}
                            </text>
                            <text
                              x={it.x + 54}
                              y={it.y + 19}
                              fill={pal.headerText}
                              fontFamily="Inter, sans-serif"
                              fontSize={11}
                              fontWeight={600}
                              style={{ userSelect: 'none' }}
                            >
                              {it.noteTitle || 'snippet'}
                            </text>
                            {/* 1-click Copy Code pill right on canvas */}
                            <g
                              style={{ cursor: 'pointer' }}
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyCodeBlockText(it);
                              }}
                            >
                              <title>{t.canvasCopyCodeBtn}</title>
                              <rect
                                x={it.x + it.width - 54}
                                y={it.y + 6}
                                width={44}
                                height={18}
                                rx={4}
                                fill={isCopied ? '#15803d' : pal.badgeBg}
                              />
                              <text
                                x={it.x + it.width - 32}
                                y={it.y + 18.2}
                                textAnchor="middle"
                                fill={isCopied ? '#ffffff' : pal.badgeText}
                                fontFamily="Inter, sans-serif"
                                fontSize={9.5}
                                fontWeight={700}
                                style={{ userSelect: 'none' }}
                              >
                                {isCopied ? '✓' : 'Copy'}
                              </text>
                            </g>
                            {/* Syntax-highlighted monospace code lines */}
                            {inlineEditId !== it.id &&
                              rawLines.slice(0, maxRows).map((rawLine, idx) => {
                                const ly = it.y + 46 + idx * lh;
                                const toks = tokenizeCodeLine(rawLine, lang);
                                return (
                                  <g key={idx}>
                                    {showNums && (
                                      <text
                                        x={it.x + gutterW - 8}
                                        y={ly}
                                        textAnchor="end"
                                        fill={pal.lineNum}
                                        fontFamily="Consolas, monospace"
                                        fontSize={Math.max(8.5, fs - 1)}
                                        style={{ userSelect: 'none' }}
                                      >
                                        {idx + 1}
                                      </text>
                                    )}
                                    <text
                                      x={it.x + gutterW + 6}
                                      y={ly}
                                      xmlSpace="preserve"
                                      fontFamily="Consolas, monospace"
                                      fontSize={fs}
                                      style={{ userSelect: 'none' }}
                                    >
                                      {toks.map((tk, ti) => (
                                        <tspan key={ti} fill={pal.tokens[tk.kind]}>
                                          {tk.text}
                                        </tspan>
                                      ))}
                                    </text>
                                  </g>
                                );
                              })}
                          </g>
                          <rect
                            x={it.x}
                            y={it.y}
                            width={it.width}
                            height={it.height}
                            rx={it.cornerRadius || 8}
                            fill="none"
                            stroke={pal.border}
                            strokeWidth={1.3}
                          />
                        </g>
                      );
                    })()}

                    {/* Interactive Study / Lab Checklist Card (clickable checkboxes right on canvas!) */}
                    {it.kind === 'checklist' && (() => {
                      const th = STICKY_NOTE_THEMES[it.stickyColor || 'sky'] || STICKY_NOTE_THEMES.sky;
                      const entries = it.checklistItems || [];
                      const doneCnt = entries.filter((e) => e.checked).length;
                      const fs = Math.max(9.5, it.fontSize || 12.5);
                      const rowH = Math.max(24, Math.round(fs * 2.1));
                      const maxRows = Math.max(1, Math.floor((it.height - 42) / rowH));
                      return (
                        <g filter={it.shadowEnabled ? 'url(#live-artboard-shadow)' : undefined}>
                          <g clipPath={`url(#live-card-clip-${it.id})`}>
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={it.height}
                              rx={it.cornerRadius || 8}
                              fill="#ffffff"
                            />
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={30}
                              fill={th.headerBg}
                            />
                            <text
                              x={it.x + 12}
                              y={it.y + 19}
                              fill={th.ink}
                              fontFamily="Inter, sans-serif"
                              fontSize={11.5}
                              fontWeight={700}
                              style={{ userSelect: 'none' }}
                            >
                              {it.noteTitle || 'Checklist'}
                            </text>
                            <text
                              x={it.x + it.width - 12}
                              y={it.y + 19}
                              textAnchor="end"
                              fill={th.ink}
                              fontFamily="Inter, sans-serif"
                              fontSize={10.5}
                              fontWeight={700}
                              style={{ userSelect: 'none' }}
                            >
                              {doneCnt}/{entries.length}
                            </text>
                            {entries.slice(0, maxRows).map((entry, idx) => {
                              const ry = it.y + 44 + idx * rowH;
                              const bx = it.x + 14;
                              const by = ry - 11;
                              return (
                                <g key={entry.id}>
                                  <g
                                    style={{ cursor: 'pointer' }}
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleChecklistEntry(it.id, entry.id);
                                    }}
                                  >
                                    <rect
                                      x={bx - 3}
                                      y={by - 3}
                                      width={20}
                                      height={20}
                                      fill="transparent"
                                    />
                                    <rect
                                      x={bx}
                                      y={by}
                                      width={14}
                                      height={14}
                                      rx={3.5}
                                      fill={entry.checked ? th.border : '#ffffff'}
                                      stroke={th.border}
                                      strokeWidth={1.4}
                                    />
                                    {entry.checked && (
                                      <path
                                        d={`M ${bx + 3} ${by + 7.5} L ${bx + 6} ${by + 10.5} L ${bx + 11.5} ${by + 4}`}
                                        fill="none"
                                        stroke="#ffffff"
                                        strokeWidth={1.9}
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    )}
                                  </g>
                                  <text
                                    x={bx + 22}
                                    y={ry}
                                    fill="#1e293b"
                                    fontFamily="Inter, sans-serif"
                                    fontSize={fs}
                                    textDecoration={entry.checked ? 'line-through' : undefined}
                                    opacity={entry.checked ? 0.56 : 1}
                                    style={{ userSelect: 'none' }}
                                  >
                                    {entry.text.slice(0, 56)}
                                  </text>
                                </g>
                              );
                            })}
                          </g>
                          <rect
                            x={it.x}
                            y={it.y}
                            width={it.width}
                            height={it.height}
                            rx={it.cornerRadius || 8}
                            fill="none"
                            stroke={th.border}
                            strokeWidth={1.3}
                          />
                        </g>
                      );
                    })()}

                    {/* Engineering Math & Formula Block Card */}
                    {it.kind === 'math-block' && (() => {
                      const th = STICKY_NOTE_THEMES[it.stickyColor || 'lavender'] || STICKY_NOTE_THEMES.lavender;
                      const formatted = formatEngineeringMathExpr(it.mathExpr || it.textContent || '');
                      const fs = Math.max(11, it.fontSize || 18);
                      const eqLines = formatted.split(/\r?\n/).slice(0, 3);
                      const eqStartY =
                        it.y +
                        28 +
                        Math.max(24, (it.height - 46) / 2 - ((eqLines.length - 1) * fs * 1.25) / 2);
                      return (
                        <g>
                          <g clipPath={`url(#live-card-clip-${it.id})`}>
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={it.height}
                              rx={it.cornerRadius || 8}
                              fill={th.bg}
                            />
                            <rect
                              x={it.x}
                              y={it.y}
                              width={it.width}
                              height={24}
                              fill={th.headerBg}
                            />
                            <text
                              x={it.x + 12}
                              y={it.y + 16}
                              fill={th.ink}
                              fontFamily="Inter, sans-serif"
                              fontSize={10.5}
                              fontWeight={700}
                              style={{ userSelect: 'none' }}
                            >
                              ∑  {it.noteTitle || 'Formula'}
                            </text>
                            {inlineEditId !== it.id &&
                              eqLines.map((ln, idx) => (
                                <text
                                  key={idx}
                                  x={it.x + it.width / 2}
                                  y={eqStartY + idx * fs * 1.28}
                                  textAnchor="middle"
                                  fill={th.ink}
                                  fontFamily="Georgia, Cambria Math, serif"
                                  fontSize={fs}
                                  fontWeight={600}
                                  style={{ userSelect: 'none' }}
                                >
                                  {ln}
                                </text>
                              ))}
                            {it.mathCaption && inlineEditId !== it.id && (
                              <text
                                x={it.x + it.width / 2}
                                y={it.y + it.height - 9}
                                textAnchor="middle"
                                fill={th.ink}
                                opacity={0.74}
                                fontFamily="Inter, sans-serif"
                                fontSize={10.5}
                                style={{ userSelect: 'none' }}
                              >
                                {it.mathCaption.slice(0, 72)}
                              </text>
                            )}
                          </g>
                          <rect
                            x={it.x}
                            y={it.y}
                            width={it.width}
                            height={it.height}
                            rx={it.cornerRadius || 8}
                            fill="none"
                            stroke={th.border}
                            strokeWidth={1.3}
                          />
                        </g>
                      );
                    })()}

                    {/* Drawable Canvas Section / Division Container (holds foreground items fixed inside it!) */}
                    {it.kind === 'section-frame' && (() => {
                      const th = STICKY_NOTE_THEMES[it.sectionColor || 'sky'] || STICKY_NOTE_THEMES.sky;
                      const tag = it.sectionTag || it.name || 'Section';
                      const childCount = findSectionChildren(it, activeBoard.items).length;
                      const isDropTarget = hoveredDropSectionId === it.id;
                      const isFlashing = searchFlashItemId === it.id;
                      const labelText = `§ ${tag}`;
                      const countText = `${childCount}`;
                      const pillW = Math.min(
                        Math.max(104, labelText.length * 7.2 + 46),
                        Math.max(104, it.width - 12)
                      );
                      return (
                        <g>
                          <rect
                            x={it.x}
                            y={it.y}
                            width={it.width}
                            height={it.height}
                            rx={it.cornerRadius || 12}
                            fill={th.bg}
                            fillOpacity={isDropTarget ? 0.52 : it.fillOpacity ?? 0.34}
                            stroke={isFlashing ? '#4f46e5' : isDropTarget ? th.accent : th.border}
                            strokeWidth={isFlashing || isDropTarget ? 2.8 : it.strokeWidth || 1.8}
                            strokeDasharray={dash}
                          />
                          {/* Top-left searchable Section Tag Pill seated cleanly above top border (double-click to rename!) */}
                          <g>
                            <rect
                              x={it.x + 2}
                              y={it.y - 28}
                              width={pillW}
                              height={24}
                              rx={7}
                              fill={th.headerBg}
                              stroke={isFlashing ? '#4f46e5' : th.border}
                              strokeWidth={1.4}
                            />
                            {inlineEditId !== it.id && (
                              <>
                                <text
                                  x={it.x + 12}
                                  y={it.y - 12}
                                  fill={th.ink}
                                  fontFamily="Inter, sans-serif"
                                  fontSize={11.5}
                                  fontWeight={700}
                                  style={{ userSelect: 'none' }}
                                >
                                  {labelText.slice(0, 38)}
                                </text>
                                <rect
                                  x={it.x + 2 + pillW - 26}
                                  y={it.y - 23.5}
                                  width={20}
                                  height={15}
                                  rx={5}
                                  fill={th.bg}
                                />
                                <text
                                  x={it.x + 2 + pillW - 16}
                                  y={it.y - 12.5}
                                  textAnchor="middle"
                                  fill={th.accent}
                                  fontFamily="Inter, sans-serif"
                                  fontSize={9.5}
                                  fontWeight={700}
                                  style={{ userSelect: 'none' }}
                                >
                                  {countText}
                                </text>
                              </>
                            )}
                          </g>
                        </g>
                      );
                    })()}

                    {/* Search Jump Highlight Flash Ring for any jumped item */}
                    {searchFlashItemId === it.id && it.kind !== 'section-frame' && (
                      <rect
                        x={it.x - 6 / zoom}
                        y={it.y - 6 / zoom}
                        width={it.width + 12 / zoom}
                        height={it.height + 12 / zoom}
                        rx={10 / zoom}
                        fill="none"
                        stroke="#4f46e5"
                        strokeWidth={3 / zoom}
                        pointerEvents="none"
                      />
                    )}
                  </g>
                );
              })}

              {/* Module 3: Non-Printing Print Artboard Guides (Bleed, Margins, Columns, Rows, Fold Spine, Baseline) */}
              {showGuidesGlobal &&
                activeBoard.items.map((ab) => {
                  if (!ab.visible || ab.kind !== 'artboard' || !ab.artboardGuides?.showGuides) {
                    return null;
                  }
                  const g = ab.artboardGuides;
                  const geom = computeArtboardGuideGeometry(ab);
                  if (!geom) return null;
                  return (
                    <g key={`guides-${ab.id}`} pointerEvents="none">
                      {/* Bleed line outside trim edge */}
                      {g.showBleed && geom.bleedPt > 0.5 && (
                        <>
                          <rect
                            x={geom.bleedRect.x}
                            y={geom.bleedRect.y}
                            width={geom.bleedRect.width}
                            height={geom.bleedRect.height}
                            fill="none"
                            stroke="#e11d48"
                            strokeOpacity={0.72}
                            strokeWidth={1.1 / zoom}
                            strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                          />
                          <text
                            x={geom.bleedRect.x + geom.bleedRect.width}
                            y={geom.bleedRect.y - 5 / zoom}
                            textAnchor="end"
                            fontSize={9 / zoom}
                            fontWeight={700}
                            fill="#e11d48"
                            fillOpacity={0.85}
                            style={{ userSelect: 'none' }}
                          >
                            BLEED {g.bleedMm}mm
                          </text>
                        </>
                      )}
                      {/* Translucent column bands & hairline borders */}
                      {geom.columnRects.map((cr, ci) => (
                        <rect
                          key={`col-${ci}`}
                          x={cr.x}
                          y={cr.y}
                          width={cr.width}
                          height={cr.height}
                          fill="#6366f1"
                          fillOpacity={0.035}
                          stroke="#6366f1"
                          strokeOpacity={0.28}
                          strokeWidth={0.75 / zoom}
                        />
                      ))}
                      {/* Modular magazine rows */}
                      {geom.rowRects.map((rr, ri) => (
                        <rect
                          key={`row-${ri}`}
                          x={rr.x}
                          y={rr.y}
                          width={rr.width}
                          height={rr.height}
                          fill="none"
                          stroke="#0284c7"
                          strokeOpacity={0.22}
                          strokeWidth={0.7 / zoom}
                          strokeDasharray={`${3 / zoom} ${3 / zoom}`}
                        />
                      ))}
                      {/* Outer margin guides */}
                      {geom.marginRects.map((mr, mi) => (
                        <rect
                          key={`mg-${mi}`}
                          x={mr.x}
                          y={mr.y}
                          width={mr.width}
                          height={mr.height}
                          fill="none"
                          stroke="#a855f7"
                          strokeOpacity={0.48}
                          strokeWidth={0.9 / zoom}
                        />
                      ))}
                      {/* Typographic baseline grid */}
                      {g.showBaseline &&
                        geom.baselineYs.map((by, bi) => (
                          <line
                            key={`bl-${bi}`}
                            x1={ab.x + g.marginLeft}
                            y1={by}
                            x2={ab.x + ab.width - g.marginRight}
                            y2={by}
                            stroke="#0ea5e9"
                            strokeOpacity={0.22}
                            strokeWidth={0.55 / zoom}
                          />
                        ))}
                      {/* Facing spread spine / Tri-fold panel fold creases */}
                      {geom.foldLinesX.map((fx, fi) => (
                        <g key={`fold-${fi}`}>
                          <line
                            x1={fx}
                            y1={ab.y - (g.showBleed ? geom.bleedPt + 10 / zoom : 8 / zoom)}
                            x2={fx}
                            y2={ab.y + ab.height + (g.showBleed ? geom.bleedPt + 10 / zoom : 8 / zoom)}
                            stroke="#d97706"
                            strokeOpacity={0.82}
                            strokeWidth={1.25 / zoom}
                            strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                          />
                          <text
                            x={fx}
                            y={ab.y - (g.showBleed ? geom.bleedPt + 13 / zoom : 11 / zoom)}
                            textAnchor="middle"
                            fontSize={8.5 / zoom}
                            fontWeight={800}
                            fill="#d97706"
                            style={{ userSelect: 'none' }}
                          >
                            {geom.foldLinesX.length === 1 ? 'SPINE' : `FOLD ${fi + 1}`}
                          </text>
                        </g>
                      ))}
                    </g>
                  );
                })}

              {/* Module 3: Text-Wrap Clearance Outlines + Linked Story Thread Lines & Clickable [+] Overflow Ports */}
              {showGuidesGlobal &&
                activeBoard.items.map((it) => {
                  if (!it.visible) return null;
                  const elements: React.ReactNode[] = [];
                  if (it.textWrapEnabled && selectedIdSet.has(it.id)) {
                    const pad = Math.max(0, it.textWrapPadding ?? 10);
                    const isCircle = it.kind === 'image' && it.imageMaskShape === 'circle';
                    const isEll =
                      it.kind === 'ellipse' || (it.kind === 'image' && it.imageMaskShape === 'ellipse');
                    if (isCircle || isEll) {
                      const rx = (isCircle ? Math.min(it.width, it.height) / 2 : it.width / 2) + pad;
                      const ry = (isCircle ? Math.min(it.width, it.height) / 2 : it.height / 2) + pad;
                      elements.push(
                        <ellipse
                          key={`wrap-${it.id}`}
                          cx={it.x + it.width / 2}
                          cy={it.y + it.height / 2}
                          rx={rx}
                          ry={ry}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth={1.1 / zoom}
                          strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                          pointerEvents="none"
                        />
                      );
                    } else {
                      elements.push(
                        <rect
                          key={`wrap-${it.id}`}
                          x={it.x - pad}
                          y={it.y - pad}
                          width={it.width + pad * 2}
                          height={it.height + pad * 2}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth={1.1 / zoom}
                          strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                          pointerEvents="none"
                        />
                      );
                    }
                  }
                  if (it.kind === 'text') {
                    const tLayout = storyLayouts.get(it.id);
                    if (tLayout?.nextLinkedId) {
                      const nextIt = activeBoard.items.find((x) => x.id === tLayout.nextLinkedId);
                      if (nextIt && nextIt.visible) {
                        const x1 = it.x + it.width;
                        const y1 = it.y + it.height - 10;
                        const x2 = nextIt.x;
                        const y2 = nextIt.y + 10;
                        const activeChain =
                          selectedIdSet.has(it.id) || selectedIdSet.has(nextIt.id);
                        elements.push(
                          <g key={`thread-${it.id}`} pointerEvents="none">
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="#6366f1"
                              strokeOpacity={activeChain ? 0.9 : 0.42}
                              strokeWidth={(activeChain ? 1.6 : 1) / zoom}
                              strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                            />
                            <rect
                              x={x1 - 4.5 / zoom}
                              y={y1 - 4.5 / zoom}
                              width={9 / zoom}
                              height={9 / zoom}
                              rx={2 / zoom}
                              fill="#6366f1"
                              stroke="#ffffff"
                              strokeWidth={1 / zoom}
                            />
                            <rect
                              x={x2 - 4.5 / zoom}
                              y={y2 - 4.5 / zoom}
                              width={9 / zoom}
                              height={9 / zoom}
                              rx={2 / zoom}
                              fill="#ffffff"
                              stroke="#6366f1"
                              strokeWidth={1.4 / zoom}
                            />
                          </g>
                        );
                      }
                    }
                    if (tLayout?.overflowed) {
                      const px = it.x + it.width - 6 / zoom;
                      const py = it.y + it.height - 18 / zoom;
                      elements.push(
                        <g
                          key={`ovf-${it.id}`}
                          style={{ cursor: 'pointer' }}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCreateLinkedContinuationFrame(it.id);
                          }}
                        >
                          <title>
                            {tLayout.overflowWordCount} words overflow — click to create linked continuation frame
                          </title>
                          <rect
                            x={px}
                            y={py}
                            width={13 / zoom}
                            height={13 / zoom}
                            rx={2.5 / zoom}
                            fill="#e11d48"
                            stroke="#ffffff"
                            strokeWidth={1.2 / zoom}
                          />
                          <text
                            x={px + 6.5 / zoom}
                            y={py + 9.8 / zoom}
                            textAnchor="middle"
                            fontSize={10 / zoom}
                            fontWeight={800}
                            fill="#ffffff"
                            style={{ userSelect: 'none' }}
                          >
                            +
                          </text>
                        </g>
                      );
                    }
                  }
                  return elements.length > 0 ? <g key={`meta-${it.id}`}>{elements}</g> : null;
                })}

              {/* Live In-Progress Shape Preview */}
              {interaction.kind === 'creating-shape' && (
                (() => {
                  const rx = Math.min(interaction.startX, interaction.curX);
                  const ry = Math.min(interaction.startY, interaction.curY);
                  const rw = Math.abs(interaction.curX - interaction.startX);
                  const rh = Math.abs(interaction.curY - interaction.startY);
                  if (interaction.tool === 'arrow') {
                    const previewPath = buildConnectorPathData(
                      interaction.startX,
                      interaction.startY,
                      interaction.curX,
                      interaction.curY,
                      defaultConnectorStyle
                    );
                    return (
                      <g pointerEvents="none">
                        <path
                          d={previewPath.pathD}
                          fill="none"
                          stroke={defaultStrokeColor}
                          strokeWidth={defaultStrokeWidth}
                          strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                          markerEnd="url(#live-sketch-arrow)"
                        />
                      </g>
                    );
                  }
                  if (interaction.tool === 'ellipse') {
                    return (
                      <ellipse
                        cx={rx + rw / 2}
                        cy={ry + rh / 2}
                        rx={rw / 2}
                        ry={rh / 2}
                        fill={defaultFillEnabled ? defaultFillColor : 'none'}
                        fillOpacity={0.5}
                        stroke={defaultStrokeColor}
                        strokeWidth={defaultStrokeWidth}
                      />
                    );
                  }
                  return (
                    <rect
                      x={rx}
                      y={ry}
                      width={rw}
                      height={rh}
                      rx={interaction.tool === 'rect' ? 12 : 6}
                      fill={interaction.tool === 'artboard' ? 'rgba(255,255,255,0.65)' : defaultFillEnabled ? defaultFillColor : 'none'}
                      fillOpacity={0.55}
                      stroke="#38bdf8"
                      strokeWidth={2 / zoom}
                      strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                    />
                  );
                })()
              )}

              {/* Live In-Progress Stylus Ink Stroke */}
              {interaction.kind === 'drawing-ink' && interaction.samples.length > 0 && (
                (() => {
                  const isHi = interaction.preset === 'highlighter';
                  const sw =
                    interaction.preset === 'highlighter'
                      ? Math.max(16, defaultStrokeWidth * 5.5)
                      : interaction.preset === 'marker'
                        ? Math.max(5, defaultStrokeWidth * 2)
                        : interaction.preset === 'calligraphy'
                          ? Math.max(4, defaultStrokeWidth * 1.6)
                          : Math.max(1.5, defaultStrokeWidth);
                  const { d, isRibbon } = buildStylusInkSvgPath(
                    interaction.samples,
                    sw,
                    interaction.preset
                  );
                  const col =
                    isHi && defaultStrokeColor === '#2563eb' ? '#facc15' : defaultStrokeColor;
                  return isRibbon ? (
                    <path d={d} fill={col} />
                  ) : (
                    <path
                      d={d}
                      fill="none"
                      stroke={col}
                      strokeWidth={sw}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ opacity: isHi ? 0.52 : 1, mixBlendMode: isHi ? 'multiply' : 'normal' }}
                    />
                  );
                })()
              )}

              {/* Live In-Progress Cubic Bezier Path + Control Tangent Handles */}
              {draftBezierNodes.length > 0 && (
                <g>
                  <path
                    d={buildBezierSvgPath(draftBezierNodes, false)}
                    fill="none"
                    stroke={defaultStrokeColor}
                    strokeWidth={defaultStrokeWidth}
                    strokeLinecap="round"
                  />
                  {draftBezierNodes.map((n, idx) => (
                    <g key={idx}>
                      <line
                        x1={n.cp1x}
                        y1={n.cp1y}
                        x2={n.cp2x}
                        y2={n.cp2y}
                        stroke="#ec4899"
                        strokeWidth={1.2 / zoom}
                      />
                      <circle cx={n.cp1x} cy={n.cp1y} r={3.5 / zoom} fill="#ec4899" />
                      <circle cx={n.cp2x} cy={n.cp2y} r={3.5 / zoom} fill="#ec4899" />
                      <rect
                        x={n.x - 4 / zoom}
                        y={n.y - 4 / zoom}
                        width={8 / zoom}
                        height={8 / zoom}
                        fill="#ffffff"
                        stroke="#0ea5e9"
                        strokeWidth={1.8 / zoom}
                      />
                    </g>
                  ))}
                </g>
              )}

              {/* Color-Coded Smart Magnetic Snap Guides (layer=magenta, guide=indigo, baseline=sky, dot=mint) */}
              {snapGuides.verticalX !== undefined && (() => {
                const col =
                  snapGuides.verticalKind === 'guide'
                    ? '#6366f1'
                    : snapGuides.verticalKind === 'dot'
                      ? '#10b981'
                      : '#ec4899';
                return (
                  <line
                    x1={snapGuides.verticalX}
                    y1={-10000}
                    x2={snapGuides.verticalX}
                    y2={10000}
                    stroke={col}
                    strokeOpacity={snapGuides.verticalKind === 'dot' ? 0.55 : 0.92}
                    strokeWidth={(snapGuides.verticalKind === 'guide' ? 1.4 : 1.15) / zoom}
                    strokeDasharray={
                      snapGuides.verticalKind === 'guide'
                        ? undefined
                        : `${4 / zoom} ${3 / zoom}`
                    }
                    pointerEvents="none"
                  />
                );
              })()}
              {snapGuides.horizontalY !== undefined && (() => {
                const col =
                  snapGuides.horizontalKind === 'guide'
                    ? '#6366f1'
                    : snapGuides.horizontalKind === 'baseline'
                      ? '#0ea5e9'
                      : snapGuides.horizontalKind === 'dot'
                        ? '#10b981'
                        : '#ec4899';
                return (
                  <line
                    x1={-10000}
                    y1={snapGuides.horizontalY}
                    x2={10000}
                    y2={snapGuides.horizontalY}
                    stroke={col}
                    strokeOpacity={snapGuides.horizontalKind === 'dot' ? 0.55 : 0.92}
                    strokeWidth={(snapGuides.horizontalKind === 'guide' ? 1.4 : 1.15) / zoom}
                    strokeDasharray={
                      snapGuides.horizontalKind === 'guide'
                        ? undefined
                        : `${4 / zoom} ${3 / zoom}`
                    }
                    pointerEvents="none"
                  />
                );
              })()}

              {/* Phase 17 Magnetic Flowchart Anchor Ports (visible in Connector Arrow mode) */}
              {tool === 'arrow' &&
                activeBoard.items.filter(isConnectableItem).map((node) =>
                  getItemAnchorPorts(node).map((pt) => {
                    const isHot =
                      hoveredPort?.targetId === pt.targetId && hoveredPort?.port === pt.port;
                    return (
                      <circle
                        key={`port-${pt.targetId}-${pt.port}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={(isHot ? 7 : 4.2) / zoom}
                        fill={isHot ? '#10b981' : '#38bdf8'}
                        fillOpacity={isHot ? 0.95 : 0.72}
                        stroke="#ffffff"
                        strokeWidth={1.6 / zoom}
                        pointerEvents="none"
                      />
                    );
                  })
                )}

              {/* Live Rubber-Band Marquee Selection Rectangle */}
              {interaction.kind === 'marquee-selecting' && (
                <rect
                  x={Math.min(interaction.startX, interaction.curX)}
                  y={Math.min(interaction.startY, interaction.curY)}
                  width={Math.abs(interaction.curX - interaction.startX)}
                  height={Math.abs(interaction.curY - interaction.startY)}
                  fill="rgba(14, 165, 233, 0.14)"
                  stroke="#38bdf8"
                  strokeWidth={1.5 / zoom}
                  strokeDasharray={`${5 / zoom} ${3 / zoom}`}
                  pointerEvents="none"
                />
              )}

              {/* Multi-Selection Outlines + Unified Bounding Box Frame (>= 2 items) */}
              {selectedItems.length >= 2 && selectedBounds && (
                <g pointerEvents="none">
                  {selectedItems.map((si) =>
                    si.visible ? (
                      <rect
                        key={`ms-${si.id}`}
                        x={si.x}
                        y={si.y}
                        width={si.width}
                        height={si.height}
                        fill="none"
                        stroke={si.groupId ? '#a855f7' : '#38bdf8'}
                        strokeWidth={1.2 / zoom}
                        strokeOpacity={0.75}
                      />
                    ) : null
                  )}
                  <rect
                    x={selectedBounds.x - 2 / zoom}
                    y={selectedBounds.y - 2 / zoom}
                    width={selectedBounds.width + 4 / zoom}
                    height={selectedBounds.height + 4 / zoom}
                    fill="none"
                    stroke={hasGroupedSelection ? '#a855f7' : '#0ea5e9'}
                    strokeWidth={1.8 / zoom}
                    strokeDasharray={`${6 / zoom} ${4 / zoom}`}
                  />
                  <g
                    transform={`translate(${selectedBounds.x}, ${
                      selectedBounds.y - 22 / zoom
                    })`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={(hasGroupedSelection ? 94 : 84) / zoom}
                      height={18 / zoom}
                      rx={9 / zoom}
                      fill={hasGroupedSelection ? '#7e22ce' : '#0284c7'}
                    />
                    <text
                      x={(hasGroupedSelection ? 47 : 42) / zoom}
                      y={12.5 / zoom}
                      textAnchor="middle"
                      fontSize={10 / zoom}
                      fontWeight={700}
                      fill="#ffffff"
                    >
                      {hasGroupedSelection
                        ? `Group · ${selectedItems.length}`
                        : `${selectedItems.length} Selected`}
                    </text>
                  </g>
                </g>
              )}

              {/* Single-Selection Frame, 4-Corner Resize Handles (Shift Aspect Lock) & Rotation Handle */}
              {selectedItems.length === 1 &&
                selectedItem &&
                selectedItem.visible &&
                !selectedItem.locked &&
                selectedItem.kind !== 'arrow' && (
                  <g
                    transform={
                      selectedItem.rotation
                        ? `rotate(${selectedItem.rotation}, ${
                            selectedItem.x + selectedItem.width / 2
                          }, ${selectedItem.y + selectedItem.height / 2})`
                        : undefined
                    }
                  >
                    <rect
                      x={selectedItem.x}
                      y={selectedItem.y}
                      width={selectedItem.width}
                      height={selectedItem.height}
                      fill="none"
                      stroke="#0ea5e9"
                      strokeWidth={1.6 / zoom}
                      pointerEvents="none"
                    />
                    {/* Top-Center Interactive Rotation Handle (hold Shift for 15° snap) */}
                    {selectedItem.kind !== 'ink' && selectedItem.kind !== 'bezier' && (
                      <g>
                        <line
                          x1={selectedItem.x + selectedItem.width / 2}
                          y1={selectedItem.y}
                          x2={selectedItem.x + selectedItem.width / 2}
                          y2={selectedItem.y - 22 / zoom}
                          stroke="#0ea5e9"
                          strokeWidth={1.4 / zoom}
                          pointerEvents="none"
                        />
                        <circle
                          cx={selectedItem.x + selectedItem.width / 2}
                          cy={selectedItem.y - 26 / zoom}
                          r={5.5 / zoom}
                          fill="#ffffff"
                          stroke="#0ea5e9"
                          strokeWidth={2 / zoom}
                          style={{ cursor: 'grab' }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            stageRef.current?.setPointerCapture(e.pointerId);
                            setInteraction({
                              kind: 'rotating-item',
                              itemId: selectedItem.id,
                              centerX: selectedItem.x + selectedItem.width / 2,
                              centerY: selectedItem.y + selectedItem.height / 2,
                              preDragItems: activeBoard.items,
                              hasRotated: false,
                            });
                          }}
                        />
                      </g>
                    )}
                    {selectedItem.kind !== 'ink' &&
                      selectedItem.kind !== 'bezier' &&
                      (
                        [
                          { c: 'nw', hx: selectedItem.x, hy: selectedItem.y, cur: 'nwse-resize' },
                          {
                            c: 'ne',
                            hx: selectedItem.x + selectedItem.width,
                            hy: selectedItem.y,
                            cur: 'nesw-resize',
                          },
                          {
                            c: 'sw',
                            hx: selectedItem.x,
                            hy: selectedItem.y + selectedItem.height,
                            cur: 'nesw-resize',
                          },
                          {
                            c: 'se',
                            hx: selectedItem.x + selectedItem.width,
                            hy: selectedItem.y + selectedItem.height,
                            cur: 'nwse-resize',
                          },
                        ] as const
                      ).map((h) => (
                        <rect
                          key={h.c}
                          x={h.hx - 5 / zoom}
                          y={h.hy - 5 / zoom}
                          width={10 / zoom}
                          height={10 / zoom}
                          fill="#ffffff"
                          stroke="#0ea5e9"
                          strokeWidth={2 / zoom}
                          style={{ cursor: h.cur }}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            stageRef.current?.setPointerCapture(e.pointerId);
                            setInteraction({
                              kind: 'resizing-item',
                              itemId: selectedItem.id,
                              corner: h.c,
                              origX: selectedItem.x,
                              origY: selectedItem.y,
                              origW: selectedItem.width,
                              origH: selectedItem.height,
                              preDragItems: activeBoard.items,
                              hasResized: false,
                            });
                          }}
                        />
                      ))}
                  </g>
                )}
            </g>
          </svg>

          {/* INLINE ON-CANVAS EDITOR OVERLAY (Double-click any Text, Sticky Note, Code Block, Math Formula or Checklist!) */}
          {inlineEditId && (() => {
            const editItem = activeBoard.items.find((x) => x.id === inlineEditId);
            if (!editItem || editItem.locked) return null;
            const leftPx = editItem.x * zoom + panX;
            const topPx = editItem.y * zoom + panY;
            const widthPx = Math.max(180, editItem.width * zoom);
            const heightPx = Math.max(54, editItem.height * zoom);
            const isCode = editItem.kind === 'code-block';
            const isMath = editItem.kind === 'math-block';
            const isSticky = editItem.kind === 'sticky-note';
            const isChecklist = editItem.kind === 'checklist';
            const isSection = editItem.kind === 'section-frame';
            const codePal = CODE_THEME_PALETTES[editItem.codeTheme || 'dark'];
            const stickyTh =
              STICKY_NOTE_THEMES[
                editItem.sectionColor || editItem.stickyColor || (isMath ? 'lavender' : 'butter')
              ] || STICKY_NOTE_THEMES.butter;

            if (isSection) {
              return (
                <div
                  className="sketch-inline-section-tag-wrap"
                  style={{
                    left: leftPx + 2 * zoom,
                    top: Math.max(8, topPx - 29 * zoom),
                    background: stickyTh.headerBg,
                    borderColor: stickyTh.border,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  <span style={{ color: stickyTh.accent, fontWeight: 700, fontSize: 12 }}>§</span>
                  <input
                    type="text"
                    className="sketch-inline-section-tag-input"
                    style={{ color: stickyTh.ink }}
                    value={editItem.sectionTag || ''}
                    autoFocus
                    placeholder={t.canvasSectionTagPlaceholder}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateActiveBoard((b) => ({
                        ...b,
                        items: b.items.map((x) =>
                          x.id === editItem.id
                            ? {
                                ...x,
                                sectionTag: val,
                                name: val.trim() ? `Section: ${val.trim()}` : 'Section',
                              }
                            : x
                        ),
                      }));
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter' || e.key === 'Escape') {
                        e.preventDefault();
                        setInlineEditId(null);
                      }
                    }}
                    onBlur={() => setInlineEditId(null)}
                  />
                </div>
              );
            }

            if (isChecklist) {
              return (
                <div
                  className="sketch-inline-editor-wrap checklist-inline"
                  style={{
                    left: leftPx,
                    top: topPx,
                    width: Math.max(240, widthPx),
                    minHeight: heightPx,
                    borderColor: stickyTh.border,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  <div
                    className="sketch-inline-editor-hdr"
                    style={{ background: stickyTh.headerBg, color: stickyTh.ink }}
                  >
                    <input
                      type="text"
                      value={editItem.noteTitle || ''}
                      onChange={(e) =>
                        updateActiveBoard((b) => ({
                          ...b,
                          items: b.items.map((x) =>
                            x.id === editItem.id ? { ...x, noteTitle: e.target.value, name: `Checklist: ${e.target.value || 'Tasks'}` } : x
                          ),
                        }))
                      }
                      className="sketch-inline-title-input"
                      style={{ color: stickyTh.ink }}
                      placeholder={t.cvChecklistTitle}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      onClick={() => setInlineEditId(null)}
                    >
                      <Check size={12} /> {t.canvasDoneEditingBtn}
                    </button>
                  </div>
                  <div className="sketch-inline-checklist-body">
                    {(editItem.checklistItems || []).map((entry) => (
                      <div key={entry.id} className="sketch-checklist-edit-row">
                        <input
                          type="checkbox"
                          checked={entry.checked}
                          onChange={() => toggleChecklistEntry(editItem.id, entry.id)}
                        />
                        <input
                          type="text"
                          value={entry.text}
                          onChange={(e) =>
                            updateActiveBoard((b) => ({
                              ...b,
                              items: b.items.map((x) =>
                                x.id === editItem.id
                                  ? {
                                      ...x,
                                      checklistItems: (x.checklistItems || []).map((en) =>
                                        en.id === entry.id ? { ...en, text: e.target.value } : en
                                      ),
                                    }
                                  : x
                              ),
                            }))
                          }
                          className="sketch-checklist-text-input"
                        />
                        <button
                          type="button"
                          className="sketch-icon-btn"
                          onClick={() =>
                            updateActiveBoard(
                              (b) => ({
                                ...b,
                                items: b.items.map((x) =>
                                  x.id === editItem.id
                                    ? {
                                        ...x,
                                        checklistItems: (x.checklistItems || []).filter(
                                          (en) => en.id !== entry.id
                                        ),
                                      }
                                    : x
                                ),
                              }),
                              true
                            )
                          }
                          title={t.cvRemoveTask}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                    <form
                      className="sketch-checklist-add-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const val = inlineChecklistDraft.trim();
                        if (!val) return;
                        updateActiveBoard(
                          (b) => ({
                            ...b,
                            items: b.items.map((x) => {
                              if (x.id !== editItem.id) return x;
                              const nextList = [
                                ...(x.checklistItems || []),
                                { id: crypto.randomUUID(), text: val, checked: false },
                              ];
                              return {
                                ...x,
                                checklistItems: nextList,
                                height: Math.max(x.height, 56 + nextList.length * 28),
                              };
                            }),
                          }),
                          true
                        );
                        setInlineChecklistDraft('');
                      }}
                    >
                      <input
                        type="text"
                        value={inlineChecklistDraft}
                        onChange={(e) => setInlineChecklistDraft(e.target.value)}
                        placeholder={t.canvasChecklistAddPlaceholder}
                        className="sketch-checklist-text-input"
                        autoFocus
                      />
                      <button type="submit" className="btn btn-secondary btn-xs">
                        <Plus size={12} />
                      </button>
                    </form>
                  </div>
                </div>
              );
            }

            const headerOffsetPx = isCode ? 30 * zoom : isSticky ? 28 * zoom : isMath ? 24 * zoom : 0;
            const currentVal = isMath ? editItem.mathExpr || '' : editItem.textContent || '';
            const bgCol = isCode
              ? codePal.bg
              : isSticky || isMath
                ? stickyTh.bg
                : editItem.frameBgEnabled
                  ? editItem.frameBgColor || '#ffffff'
                  : activeBoard.backdrop === 'sketch-dark' || activeBoard.backdrop === 'blueprint'
                    ? '#18181b'
                    : '#ffffff';
            const fgCol = isCode
              ? codePal.tokens.plain
              : isSticky || isMath
                ? stickyTh.ink
                : editItem.fillColor || '#0f172a';

            return (
              <div
                className="sketch-inline-editor-wrap"
                style={{
                  left: leftPx,
                  top: topPx + headerOffsetPx,
                  width: widthPx,
                  height: Math.max(46, heightPx - headerOffsetPx),
                  borderColor: isCode ? codePal.border : isSticky || isMath ? stickyTh.border : '#4f46e5',
                  background: bgCol,
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                <textarea
                  ref={inlineTextareaRef}
                  className={`sketch-inline-textarea ${isCode ? 'is-code' : ''}`}
                  value={currentVal}
                  placeholder={
                    isCode
                      ? '// Type or paste code (Tab = 2 spaces, Esc to finish)…'
                      : isMath
                        ? 'e.g. H(s) = \\frac{1}{R C s + 1}  or  \\int_0^\\infty e^{-s t} dt'
                        : 'Type note… (Esc or click outside to finish)'
                  }
                  style={{
                    color: fgCol,
                    background: bgCol,
                    fontSize: Math.max(11, Math.round((editItem.fontSize || 14) * zoom)),
                    fontFamily: isCode
                      ? 'Consolas, monospace'
                      : isMath
                        ? 'Consolas, monospace'
                        : editItem.fontFamily || 'Inter, sans-serif',
                    fontWeight: isCode || isMath ? 400 : editItem.fontWeight || '500',
                    fontStyle: editItem.fontStyle === 'italic' ? 'italic' : 'normal',
                    textAlign: editItem.kind === 'text' ? (editItem.textAlign === 'justify' ? 'left' : editItem.textAlign || 'left') : 'left',
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    updateActiveBoard((b) => ({
                      ...b,
                      items: b.items.map((x) => {
                        if (x.id !== editItem.id) return x;
                        if (isMath) return { ...x, mathExpr: nextVal };
                        if (isCode) {
                          const lines = nextVal.split(/\r?\n/).length;
                          const fs = x.fontSize || 12;
                          const neededH = 48 + lines * (fs * (x.lineHeight || 1.52)) + 16;
                          return {
                            ...x,
                            textContent: nextVal,
                            height: Math.max(x.height, Math.min(640, Math.round(neededH))),
                          };
                        }
                        return { ...x, textContent: nextVal };
                      }),
                    }));
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
                      e.preventDefault();
                      setInlineEditId(null);
                      return;
                    }
                    if (e.key === 'Tab' && isCode) {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      const next =
                        el.value.slice(0, start) + '  ' + el.value.slice(end);
                      updateActiveBoard((b) => ({
                        ...b,
                        items: b.items.map((x) =>
                          x.id === editItem.id ? { ...x, textContent: next } : x
                        ),
                      }));
                      window.requestAnimationFrame(() => {
                        el.setSelectionRange(start + 2, start + 2);
                      });
                    }
                  }}
                  onBlur={() => {
                    // Clean up empty brand-new text box? Keep at least a placeholder or close cleanly
                    setInlineEditId(null);
                  }}
                />
                {isMath && (
                  <div className="sketch-inline-math-preview" style={{ background: stickyTh.headerBg, color: stickyTh.ink }}>
                    <span>{formatEngineeringMathExpr(currentVal) || 'Preview…'}</span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* FLOATING CTRL+F INFINITE CANVAS SEARCH & SECTION JUMPER */}
          {searchOpen && (
            <div
              className="sketch-canvas-find-panel"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="sketch-find-input-row">
                <Search size={14} className="sketch-find-icon" />
                <input
                  ref={searchInputRef}
                  type="text"
                  className="sketch-find-input"
                  value={searchQuery}
                  placeholder={t.canvasFindPlaceholder}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchActiveIdx(0);
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setSearchOpen(false);
                      return;
                    }
                    if (e.key === 'Enter' && canvasSearchMatches.length > 0) {
                      e.preventDefault();
                      const dir = e.shiftKey ? -1 : 1;
                      const currentMatch =
                        canvasSearchMatches[searchActiveIdx % canvasSearchMatches.length];
                      jumpToSearchMatch(currentMatch);
                      setSearchActiveIdx(
                        (searchActiveIdx + dir + canvasSearchMatches.length) %
                          canvasSearchMatches.length
                      );
                    }
                  }}
                />
                <span className="sketch-find-count">
                  {canvasSearchMatches.length}
                </span>
                <button
                  type="button"
                  className="sketch-icon-btn"
                  onClick={() => setSearchOpen(false)}
                  title={t.cvCloseFindEsc}
                >
                  <X size={13} />
                </button>
              </div>
              <div className="sketch-find-filter-row">
                {(
                  [
                    { id: 'all' as CanvasSearchFilter, label: t.canvasFindFilterAll },
                    { id: 'sections' as CanvasSearchFilter, label: t.canvasFindFilterSections },
                    { id: 'notes' as CanvasSearchFilter, label: t.canvasFindFilterNotes },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`sketch-find-chip ${searchFilter === f.id ? 'active' : ''}`}
                    onClick={() => {
                      setSearchFilter(f.id);
                      setSearchActiveIdx(0);
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="sketch-find-results">
                {canvasSearchMatches.length === 0 ? (
                  <div className="sketch-find-empty">
                    {searchQuery.trim()
                      ? t.canvasFindNoMatches
                      : t.canvasFindEmptySectionsHint}
                  </div>
                ) : (
                  canvasSearchMatches.slice(0, 18).map((m, idx) => (
                    <button
                      key={m.itemId}
                      type="button"
                      className={`sketch-find-result-row ${
                        idx === searchActiveIdx % Math.max(1, canvasSearchMatches.length)
                          ? 'active'
                          : ''
                      }`}
                      onClick={() => {
                        setSearchActiveIdx(idx);
                        jumpToSearchMatch(m);
                      }}
                    >
                      <span className={`sketch-find-kind-badge kind-${m.kind}`}>
                        {m.kind === 'section-frame'
                          ? '§'
                          : m.kind === 'code-block'
                            ? '</>'
                            : m.kind === 'math-block'
                              ? '∑'
                              : m.kind === 'checklist'
                                ? '☑'
                                : m.kind === 'sticky-note'
                                  ? '▤'
                                  : 'T'}
                      </span>
                      <span className="sketch-find-result-meta">
                        <strong>{m.title}</strong>
                        <small>{m.subtitle}</small>
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* FLOATING QUICK-FORMAT CONTEXT BAR (Single Selected Text / Code / Sticky / Math / Checklist / Section) */}
          {selectedItems.length === 1 &&
            selectedItem &&
            !selectedItem.locked &&
            (selectedItem.kind === 'text' ||
              selectedItem.kind === 'code-block' ||
              selectedItem.kind === 'sticky-note' ||
              selectedItem.kind === 'math-block' ||
              selectedItem.kind === 'checklist' ||
              selectedItem.kind === 'section-frame') && (
              <div
                className="sketch-quick-format-bar"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {selectedItem.kind === 'text' && (
                  <>
                    <select
                      className="qf-select"
                      value={
                        selectedItem.vaultFontId
                          ? `vault:${selectedItem.vaultFontId}`
                          : selectedItem.fontFamily || 'Inter, sans-serif'
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v.startsWith('vault:')) {
                          patchSelectedItem({ vaultFontId: v.slice(6) });
                        } else {
                          patchSelectedItem({ fontFamily: v, vaultFontId: undefined });
                        }
                      }}
                      title={t.cvFontFamily}
                    >
                      <option value="Inter, sans-serif">Sans</option>
                      <option value="Georgia, serif">Serif</option>
                      <option value="Consolas, monospace">Mono</option>
                      {vaultFonts.map((vf) => (
                        <option key={vf.id} value={`vault:${vf.id}`}>
                          {vf.displayName}
                        </option>
                      ))}
                    </select>
                    <div className="dock-sep" />
                    <button
                      type="button"
                      className="qf-btn"
                      onClick={() =>
                        patchSelectedItem({
                          fontSize: Math.max(8, (selectedItem.fontSize || 16) - 2),
                        })
                      }
                      title={t.cvDecreaseFontSize}
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={8}
                      max={144}
                      value={Math.round(selectedItem.fontSize || 16)}
                      onChange={(e) =>
                        patchSelectedItem({
                          fontSize: Math.max(8, Math.min(144, Number(e.target.value) || 16)),
                        })
                      }
                      className="qf-size-input"
                      title={t.cvFontSizePt}
                    />
                    <button
                      type="button"
                      className="qf-btn"
                      onClick={() =>
                        patchSelectedItem({
                          fontSize: Math.min(144, (selectedItem.fontSize || 16) + 2),
                        })
                      }
                      title={t.cvIncreaseFontSize}
                    >
                      +
                    </button>
                    <div className="dock-sep" />
                    <button
                      type="button"
                      className={`qf-btn ${selectedItem.fontWeight === '700' ? 'active' : ''}`}
                      onClick={() =>
                        patchSelectedItem({
                          fontWeight: selectedItem.fontWeight === '700' ? '400' : '700',
                        })
                      }
                      title={t.cvBold}
                    >
                      <Bold size={13} />
                    </button>
                    <button
                      type="button"
                      className={`qf-btn ${selectedItem.fontStyle === 'italic' ? 'active' : ''}`}
                      onClick={() =>
                        patchSelectedItem({
                          fontStyle: selectedItem.fontStyle === 'italic' ? 'normal' : 'italic',
                        })
                      }
                      title={t.cvItalic}
                    >
                      <Italic size={13} />
                    </button>
                    <button
                      type="button"
                      className={`qf-btn ${(selectedItem.textAlign || 'left') === 'left' ? 'active' : ''}`}
                      onClick={() => patchSelectedItem({ textAlign: 'left' })}
                      title={t.cvAlignLeft}
                    >
                      <AlignLeft size={13} />
                    </button>
                    <button
                      type="button"
                      className={`qf-btn ${selectedItem.textAlign === 'center' ? 'active' : ''}`}
                      onClick={() => patchSelectedItem({ textAlign: 'center' })}
                      title={t.cvAlignCenter}
                    >
                      <AlignCenter size={13} />
                    </button>
                    <button
                      type="button"
                      className={`qf-btn ${selectedItem.textAlign === 'right' ? 'active' : ''}`}
                      onClick={() => patchSelectedItem({ textAlign: 'right' })}
                      title={t.cvAlignRight}
                    >
                      <AlignRight size={13} />
                    </button>
                    <div className="dock-sep" />
                    {['#0f172a', '#2563eb', '#dc2626', '#059669', '#7c3aed', '#f8fafc'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`qf-color-dot ${selectedItem.fillColor?.toLowerCase() === hex ? 'active' : ''}`}
                        style={{ background: hex }}
                        onClick={() => patchSelectedItem({ fillColor: hex, fillEnabled: true })}
                        title={`Text color ${hex}`}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedItem.fillColor || '#0f172a'}
                      onChange={(e) => patchSelectedItem({ fillColor: e.target.value, fillEnabled: true })}
                      className="qf-color-picker"
                      title={t.cvCustomTextColor}
                    />
                    <button
                      type="button"
                      className={`qf-btn text-pill ${selectedItem.frameBgEnabled ? 'active' : ''}`}
                      onClick={() =>
                        patchSelectedItem({
                          frameBgEnabled: !selectedItem.frameBgEnabled,
                          frameBgColor: selectedItem.frameBgColor || '#eef2ff',
                          padding: !selectedItem.frameBgEnabled ? 12 : selectedItem.padding,
                          cornerRadius: !selectedItem.frameBgEnabled ? 8 : selectedItem.cornerRadius,
                        })
                      }
                      title={t.cvToggleNoteCardBackground}
                    >
                      Card
                    </button>
                  </>
                )}

                {selectedItem.kind === 'code-block' && (
                  <>
                    <select
                      className="qf-select"
                      value={selectedItem.codeLanguage || 'python'}
                      onChange={(e) => {
                        const lang = e.target.value as SketchCodeLanguage;
                        setDefaultCodeLang(lang);
                        patchSelectedItem({ codeLanguage: lang });
                      }}
                      title={t.canvasCodeLanguageLabel}
                    >
                      {CODE_LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <div className="dock-sep" />
                    <button
                      type="button"
                      className={`qf-btn text-pill ${(selectedItem.codeTheme || 'dark') === 'dark' ? 'active' : ''}`}
                      onClick={() => {
                        const nextTheme = (selectedItem.codeTheme || 'dark') === 'dark' ? 'light' : 'dark';
                        const pal = CODE_THEME_PALETTES[nextTheme];
                        patchSelectedItem({
                          codeTheme: nextTheme,
                          fillColor: pal.bg,
                          strokeColor: pal.border,
                        });
                      }}
                      title={t.cvToggleCodeDarkLight}
                    >
                      {(selectedItem.codeTheme || 'dark') === 'dark' ? 'Dark' : 'Light'}
                    </button>
                    <button
                      type="button"
                      className={`qf-btn text-pill ${selectedItem.codeShowLineNumbers !== false ? 'active' : ''}`}
                      onClick={() =>
                        patchSelectedItem({
                          codeShowLineNumbers: selectedItem.codeShowLineNumbers === false,
                        })
                      }
                      title={t.cvToggleLineNumbers}
                    >
                      #
                    </button>
                    <button
                      type="button"
                      className="qf-btn"
                      onClick={() =>
                        patchSelectedItem({
                          fontSize: Math.max(9, (selectedItem.fontSize || 12) - 1),
                        })
                      }
                      title={t.cvSmallerCodeFont}
                    >
                      −
                    </button>
                    <span className="qf-size-readout">{Math.round(selectedItem.fontSize || 12)}</span>
                    <button
                      type="button"
                      className="qf-btn"
                      onClick={() =>
                        patchSelectedItem({
                          fontSize: Math.min(24, (selectedItem.fontSize || 12) + 1),
                        })
                      }
                      title={t.cvLargerCodeFont}
                    >
                      +
                    </button>
                    <div className="dock-sep" />
                    <button
                      type="button"
                      className="qf-btn text-pill"
                      onClick={() => handleCopyCodeBlockText(selectedItem)}
                      title={t.canvasCopyCodeBtn}
                    >
                      <Copy size={12} /> Copy
                    </button>
                  </>
                )}

                {(selectedItem.kind === 'sticky-note' ||
                  selectedItem.kind === 'math-block' ||
                  selectedItem.kind === 'checklist') && (
                  <>
                    {STICKY_NOTE_ORDER.map((cid) => {
                      const th = STICKY_NOTE_THEMES[cid];
                      return (
                        <button
                          key={cid}
                          type="button"
                          className={`qf-color-dot ${selectedItem.stickyColor === cid ? 'active' : ''}`}
                          style={{ background: th.headerBg, borderColor: th.border }}
                          onClick={() => {
                            if (selectedItem.kind === 'sticky-note') setDefaultStickyColor(cid);
                            patchSelectedItem({
                              stickyColor: cid,
                              fillColor: selectedItem.kind === 'checklist' ? '#ffffff' : th.bg,
                              strokeColor: th.border,
                            });
                          }}
                          title={th.label}
                        />
                      );
                    })}
                    <div className="dock-sep" />
                    {selectedItem.kind === 'math-block' && (
                      <>
                        {['∑', '∫', '∂', '√', 'π', 'ω', 'Ω', '±', '≈'].map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            className="qf-btn sym-chip"
                            onClick={() =>
                              patchSelectedItem({
                                mathExpr: `${selectedItem.mathExpr || ''}${sym}`,
                              })
                            }
                            title={`Insert ${sym}`}
                          >
                            {sym}
                          </button>
                        ))}
                        <div className="dock-sep" />
                      </>
                    )}
                    {selectedItem.kind === 'checklist' && (
                      <>
                        <button
                          type="button"
                          className="qf-btn text-pill"
                          onClick={() => {
                            setInlineChecklistDraft('');
                            setInlineEditId(selectedItem.id);
                          }}
                          title={t.cvEditChecklistTasks}
                        >
                          <Plus size={12} /> {t.canvasChecklistAddBtn}
                        </button>
                        <div className="dock-sep" />
                      </>
                    )}
                    <button
                      type="button"
                      className="qf-btn"
                      onClick={() =>
                        patchSelectedItem({
                          fontSize: Math.max(10, (selectedItem.fontSize || 13) - 1),
                        })
                      }
                      title={t.cvDecreaseSize}
                    >
                      −
                    </button>
                    <span className="qf-size-readout">{Math.round(selectedItem.fontSize || 13)}</span>
                    <button
                      type="button"
                      className="qf-btn"
                      onClick={() =>
                        patchSelectedItem({
                          fontSize: Math.min(36, (selectedItem.fontSize || 13) + 1),
                        })
                      }
                      title={t.cvIncreaseSize}
                    >
                      +
                    </button>
                  </>
                )}

                {selectedItem.kind === 'section-frame' && (
                  <>
                    <span className="qf-mode-tag">§</span>
                    <input
                      type="text"
                      className="qf-section-tag-input"
                      value={selectedItem.sectionTag || ''}
                      placeholder={t.canvasSectionTagPlaceholder}
                      onChange={(e) => {
                        const val = e.target.value;
                        patchSelectedItem({
                          sectionTag: val,
                          name: val.trim() ? `Section: ${val.trim()}` : 'Section',
                        });
                      }}
                    />
                    <div className="dock-sep" />
                    {STICKY_NOTE_ORDER.map((cid) => {
                      const th = STICKY_NOTE_THEMES[cid];
                      return (
                        <button
                          key={cid}
                          type="button"
                          className={`qf-color-dot ${selectedItem.sectionColor === cid ? 'active' : ''}`}
                          style={{ background: th.headerBg, borderColor: th.border }}
                          onClick={() =>
                            patchSelectedItem({
                              sectionColor: cid,
                              fillColor: th.bg,
                              strokeColor: th.border,
                            })
                          }
                          title={th.label}
                        />
                      );
                    })}
                    <div className="dock-sep" />
                    <button
                      type="button"
                      className={`qf-btn text-pill ${selectedItem.dashStyle === 'dashed' ? 'active' : ''}`}
                      onClick={() =>
                        patchSelectedItem({
                          dashStyle: selectedItem.dashStyle === 'dashed' ? 'solid' : 'dashed',
                        })
                      }
                      title={t.cvToggleSolidDashedSection}
                    >
                      {selectedItem.dashStyle === 'dashed' ? 'Dashed' : 'Solid'}
                    </button>
                    <button
                      type="button"
                      className="qf-btn text-pill"
                      onClick={() => {
                        const fit = computeFitSectionBounds(selectedItem, activeBoard.items, 24);
                        if (fit) {
                          patchSelectedItem(fit);
                          onToast(t.canvasSectionFitToast);
                        }
                      }}
                      title={t.canvasSectionFitBtn}
                    >
                      Fit
                    </button>
                  </>
                )}

                <div className="dock-sep" />
                <button
                  type="button"
                  className="qf-btn text-pill"
                  onClick={() => setInlineEditId(selectedItem.id)}
                  title={t.cvEditInlineDoubleClick}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="qf-btn"
                  onClick={handleDuplicateSelected}
                  title={t.cvDuplicateCtrlD}
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  className="qf-btn danger"
                  onClick={handleDeleteSelected}
                  title={t.cvDeleteDel}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )}

          {/* FLOATING QUICK INK BAR (When a Freeform Drawing Brush is active & nothing selected) */}
          {selectedItems.length === 0 &&
            (tool === 'fineliner' ||
              tool === 'calligraphy' ||
              tool === 'marker' ||
              tool === 'highlighter') && (
              <div
                className="sketch-quick-format-bar"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <span className="qf-mode-tag">
                  {tool === 'fineliner'
                    ? 'Pen'
                    : tool === 'calligraphy'
                      ? 'Calligraphy'
                      : tool === 'marker'
                        ? 'Marker'
                        : 'Highlighter'}
                </span>
                <div className="dock-sep" />
                {['#0f172a', '#2563eb', '#dc2626', '#10b981', '#f59e0b', '#7c3aed', '#ec4899', '#ffffff'].map(
                  (hex) => (
                    <button
                      key={hex}
                      type="button"
                      className={`qf-color-dot ${defaultStrokeColor.toLowerCase() === hex ? 'active' : ''}`}
                      style={{ background: hex }}
                      onClick={() => setDefaultStrokeColor(hex)}
                      title={`Ink color ${hex}`}
                    />
                  )
                )}
                <input
                  type="color"
                  value={defaultStrokeColor}
                  onChange={(e) => setDefaultStrokeColor(e.target.value)}
                  className="qf-color-picker"
                  title={t.cvCustomInkColor}
                />
                <div className="dock-sep" />
                {[2, 4, 8, 14].map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={`qf-btn text-pill ${defaultStrokeWidth === w ? 'active' : ''}`}
                    onClick={() => setDefaultStrokeWidth(w)}
                    title={`${w}px Stroke`}
                  >
                    {w}px
                  </button>
                ))}
              </div>
            )}

          {/* FLOATING MULTI-SELECT QUICK ACTION PILL (when >= 2 items selected) */}
          {selectedItems.length >= 2 && (
            <div
              className="sketch-multiselect-bar"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <span className="ms-count-badge">
                {selectedItems.length} selected
              </span>
              <div className="dock-sep" />
              <button
                type="button"
                className="ms-action-btn"
                onClick={hasGroupedSelection ? handleUngroupSelected : handleGroupSelected}
                title={
                  hasGroupedSelection
                    ? 'Ungroup Selection (Ctrl+Shift+G)'
                    : 'Group Selection (Ctrl+G)'
                }
              >
                {hasGroupedSelection ? <Ungroup size={13} /> : <Group size={13} />}
                <span>{hasGroupedSelection ? 'Ungroup' : 'Group'}</span>
              </button>
              <div className="dock-sep" />
              <button
                type="button"
                className="ms-action-btn icon-only"
                onClick={() => handleAlignSelected('left')}
                title={t.cvAlignLeftEdges}
              >
                <AlignStartVertical size={13} />
              </button>
              <button
                type="button"
                className="ms-action-btn icon-only"
                onClick={() => handleAlignSelected('center-h')}
                title={t.cvAlignHorizontalCenters}
              >
                <AlignCenterVertical size={13} />
              </button>
              <button
                type="button"
                className="ms-action-btn icon-only"
                onClick={() => handleAlignSelected('right')}
                title={t.cvAlignRightEdges}
              >
                <AlignEndVertical size={13} />
              </button>
              <button
                type="button"
                className="ms-action-btn icon-only"
                onClick={() => handleAlignSelected('top')}
                title={t.cvAlignTopEdges}
              >
                <AlignStartHorizontal size={13} />
              </button>
              <button
                type="button"
                className="ms-action-btn icon-only"
                onClick={() => handleAlignSelected('center-v')}
                title={t.cvAlignVerticalCenters}
              >
                <AlignCenterHorizontal size={13} />
              </button>
              <button
                type="button"
                className="ms-action-btn icon-only"
                onClick={() => handleAlignSelected('bottom')}
                title={t.cvAlignBottomEdges}
              >
                <AlignEndHorizontal size={13} />
              </button>
              {selectedItems.length >= 3 && (
                <>
                  <div className="dock-sep" />
                  <button
                    type="button"
                    className="ms-action-btn icon-only"
                    onClick={() => handleDistributeSelected('horizontal')}
                    title={t.cvDistributeEvenlyHorizontally}
                  >
                    <AlignHorizontalSpaceAround size={13} />
                  </button>
                  <button
                    type="button"
                    className="ms-action-btn icon-only"
                    onClick={() => handleDistributeSelected('vertical')}
                    title={t.cvDistributeEvenlyVertically}
                  >
                    <AlignVerticalSpaceAround size={13} />
                  </button>
                </>
              )}
              <div className="dock-sep" />
              <button
                type="button"
                className="ms-action-btn"
                onClick={() => handleMatchSelectedSize('width')}
                title={t.cvMatchWidthToPrimary}
              >
                <span>=W</span>
              </button>
              <button
                type="button"
                className="ms-action-btn"
                onClick={() => handleMatchSelectedSize('height')}
                title={t.cvMatchHeightToPrimary}
              >
                <span>=H</span>
              </button>
              <div className="dock-sep" />
              <button
                type="button"
                className="ms-action-btn icon-only"
                onClick={handleDuplicateSelected}
                title={t.cvDuplicateSelectionCtrlD}
              >
                <Copy size={13} />
              </button>
              <button
                type="button"
                className="ms-action-btn icon-only danger"
                onClick={handleDeleteSelected}
                title={t.cvDeleteSelectionDel}
              >
                <Trash2 size={13} />
              </button>
            </div>
          )}

          {/* FLOATING EASY-ACCESS NOTETAKING, DRAWING & VECTOR TOOL DOCK */}
          <div
            className="sketch-floating-dock"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Select & Pan */}
            {(
              [
                { id: 'select' as SketchToolId, icon: MousePointer2, tip: t.canvasToolSelectTip },
                { id: 'pan' as SketchToolId, icon: Hand, tip: t.canvasToolPanTip },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`dock-tool-btn ${tool === item.id ? 'active' : ''}`}
                  onClick={() => setTool(item.id)}
                  title={item.tip}
                >
                  <Icon size={16} />
                </button>
              );
            })}

            <div className="dock-sep" />

            {/* Freeform Engineering Notetaking Tools */}
            {(
              [
                { id: 'text' as SketchToolId, icon: Type, tip: t.canvasToolTextTip },
                { id: 'sticky-note' as SketchToolId, icon: StickyNote, tip: t.canvasToolStickyTip },
                { id: 'code-block' as SketchToolId, icon: Code2, tip: t.canvasToolCodeTip },
                { id: 'math-block' as SketchToolId, icon: Sigma, tip: t.canvasToolMathTip },
                { id: 'checklist' as SketchToolId, icon: ListChecks, tip: t.canvasToolChecklistTip },
                { id: 'section-frame' as SketchToolId, icon: BoxSelect, tip: t.canvasToolSectionTip },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`dock-tool-btn ${tool === item.id ? 'active' : ''}`}
                  onClick={() => setTool(item.id)}
                  title={item.tip}
                >
                  <Icon size={16} />
                </button>
              );
            })}

            <button
              type="button"
              className="dock-tool-btn"
              onClick={() => quickImageInputRef.current?.click()}
              title={t.canvasQuickInsertImageTip}
            >
              <ImagePlus size={16} />
            </button>

            <div className="dock-sep" />

            {/* Natural Stylus / Freeform Drawing Tools */}
            {(
              [
                { id: 'fineliner' as SketchToolId, icon: Pencil, tip: t.canvasToolFinelinerTip },
                { id: 'calligraphy' as SketchToolId, icon: Feather, tip: t.canvasToolCalligraphyTip },
                { id: 'marker' as SketchToolId, icon: PenTool, tip: t.canvasToolMarkerTip },
                {
                  id: 'highlighter' as SketchToolId,
                  icon: Highlighter,
                  tip: t.canvasToolHighlighterTip,
                },
                { id: 'eraser' as SketchToolId, icon: Eraser, tip: t.canvasToolEraserTip },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`dock-tool-btn ${tool === item.id ? 'active' : ''}`}
                  onClick={() => setTool(item.id)}
                  title={item.tip}
                >
                  <Icon size={16} />
                </button>
              );
            })}

            <div className="dock-sep" />

            {/* Shapes, Diagrams & Print Layout Tools */}
            {(
              [
                { id: 'arrow' as SketchToolId, icon: ArrowUpRight, tip: t.canvasToolArrowTip },
                { id: 'rect' as SketchToolId, icon: Square, tip: 'Rounded Rectangle (R)' },
                { id: 'ellipse' as SketchToolId, icon: Circle, tip: 'Ellipse / Circle (O)' },
                { id: 'star' as SketchToolId, icon: Star, tip: 'Vector Star' },
                {
                  id: 'bezier-pen' as SketchToolId,
                  icon: Spline,
                  tip: 'Cubic Bezier Pen (P) — click or drag handles, Enter/double-click to finish',
                },
                {
                  id: 'image-frame' as SketchToolId,
                  icon: ImageIcon,
                  tip: 'Image Crop & Mask Frame (F) — drag to place, double-click for photo',
                },
                { id: 'artboard' as SketchToolId, icon: Frame, tip: 'Draw Sketch Artboard (A)' },
                {
                  id: 'eyedropper' as SketchToolId,
                  icon: Pipette,
                  tip: t.canvasToolEyedropperTip,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`dock-tool-btn ${tool === item.id ? 'active' : ''}`}
                  onClick={() => setTool(item.id)}
                  title={item.tip}
                >
                  <Icon size={16} />
                </button>
              );
            })}
          </div>
        </div>

        {/* RIGHT SIDEBAR: MACOS SKETCH INSPECTOR */}
        {rightOpen && (
          <aside className="sketch-right-inspector">
            <div className="sketch-sec-header">
              <span>
                {selectedItems.length >= 2
                  ? `INSPECTOR — ${selectedItems.length} SELECTED`
                  : selectedItem
                    ? `INSPECTOR — ${selectedItem.kind.toUpperCase()}`
                    : 'TOOL STYLE & EXPORT'}
              </span>
              <button
                type="button"
                className="sketch-icon-btn"
                onClick={() => setRightOpen(false)}
              >
                <PanelRightClose size={13} />
              </button>
            </div>

            {selectedItem ? (
              <div className="inspector-scroll">
                {/* Multi-Select & Artboard-Aware Alignment, Distribution, Group & Layer Ordering Strip */}
                <div className="inspector-align-bar">
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvAlignLeft}
                    onClick={() => handleAlignSelected('left')}
                  >
                    <AlignStartVertical size={14} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvAlignCenterHorizontally}
                    onClick={() => handleAlignSelected('center-h')}
                  >
                    <AlignCenterVertical size={14} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvAlignRight}
                    onClick={() => handleAlignSelected('right')}
                  >
                    <AlignEndVertical size={14} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvAlignTop}
                    onClick={() => handleAlignSelected('top')}
                  >
                    <AlignStartHorizontal size={14} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvAlignCenterVertically}
                    onClick={() => handleAlignSelected('center-v')}
                  >
                    <AlignCenterHorizontal size={14} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvAlignBottom}
                    onClick={() => handleAlignSelected('bottom')}
                  >
                    <AlignEndHorizontal size={14} />
                  </button>
                  {selectedItems.length >= 3 && (
                    <>
                      <div className="dock-sep" />
                      <button
                        type="button"
                        className="sketch-icon-btn"
                        title={t.cvDistributeHorizontally}
                        onClick={() => handleDistributeSelected('horizontal')}
                      >
                        <AlignHorizontalSpaceAround size={14} />
                      </button>
                      <button
                        type="button"
                        className="sketch-icon-btn"
                        title={t.cvDistributeVertically}
                        onClick={() => handleDistributeSelected('vertical')}
                      >
                        <AlignVerticalSpaceAround size={14} />
                      </button>
                    </>
                  )}
                  <div className="dock-sep" />
                  {selectedItems.length >= 2 && (
                    <button
                      type="button"
                      className="sketch-icon-btn"
                      title={
                        hasGroupedSelection
                          ? 'Ungroup Selection (Ctrl+Shift+G)'
                          : 'Group Selection (Ctrl+G)'
                      }
                      onClick={hasGroupedSelection ? handleUngroupSelected : handleGroupSelected}
                    >
                      {hasGroupedSelection ? <Ungroup size={14} /> : <Group size={14} />}
                    </button>
                  )}
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvBringForward}
                    onClick={() => reorderSelectedLayers('up')}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvSendBackward}
                    onClick={() => reorderSelectedLayers('down')}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvDuplicateSelectionCtrlD}
                    onClick={handleDuplicateSelected}
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    className="sketch-icon-btn"
                    title={t.cvDeleteSelectionDel}
                    onClick={handleDeleteSelected}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                {/* Coordinates & Transform */}
                <div className="inspector-group">
                  <span className="inspector-label">
                    {selectedItems.length >= 2
                      ? `BATCH TRANSFORM (${selectedItems.length} LAYERS)`
                      : 'TRANSFORM & GEOMETRY'}
                  </span>
                  <div className="inspector-xywh-grid">
                    <label>
                      <span>X</span>
                      <input
                        type="number"
                        value={Math.round(
                          selectedItems.length >= 2 && selectedBounds
                            ? selectedBounds.x
                            : selectedItem.x
                        )}
                        onChange={(e) => {
                          const targetX = Number(e.target.value) || 0;
                          if (selectedItems.length >= 2 && selectedBounds) {
                            handleNudgeSelected(targetX - Math.round(selectedBounds.x), 0);
                          } else {
                            patchSelectedItem({ x: targetX });
                          }
                        }}
                      />
                    </label>
                    <label>
                      <span>Y</span>
                      <input
                        type="number"
                        value={Math.round(
                          selectedItems.length >= 2 && selectedBounds
                            ? selectedBounds.y
                            : selectedItem.y
                        )}
                        onChange={(e) => {
                          const targetY = Number(e.target.value) || 0;
                          if (selectedItems.length >= 2 && selectedBounds) {
                            handleNudgeSelected(0, targetY - Math.round(selectedBounds.y));
                          } else {
                            patchSelectedItem({ y: targetY });
                          }
                        }}
                      />
                    </label>
                    <label>
                      <span>W</span>
                      <input
                        type="number"
                        min={10}
                        value={Math.round(selectedItem.width)}
                        onChange={(e) =>
                          patchSelectedItem({ width: Math.max(10, Number(e.target.value) || 10) })
                        }
                      />
                    </label>
                    <label>
                      <span>H</span>
                      <input
                        type="number"
                        min={10}
                        value={Math.round(selectedItem.height)}
                        onChange={(e) =>
                          patchSelectedItem({ height: Math.max(10, Number(e.target.value) || 10) })
                        }
                      />
                    </label>
                    <label>
                      <span>{t.cvRot}</span>
                      <input
                        type="number"
                        value={selectedItem.rotation}
                        onChange={(e) =>
                          patchSelectedItem({ rotation: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                    <label>
                      <span>{t.cvRadius}</span>
                      <input
                        type="number"
                        min={0}
                        max={200}
                        value={selectedItem.cornerRadius}
                        onChange={(e) =>
                          patchSelectedItem({
                            cornerRadius: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </label>
                  </div>
                </div>

                {/* Module 3: Print Artboard Page Size, Bleed, Margins, Columns & Baseline Guides */}
                {selectedItem.kind === 'artboard' && (() => {
                  const g = selectedItem.artboardGuides || createDefaultArtboardGuides('a4-portrait');
                  return (
                    <div className="inspector-group">
                      <div className="inspector-row-between">
                        <span className="inspector-label">{t.canvasPageGuidesHeading}</span>
                        <button
                          type="button"
                          className="sketch-icon-btn"
                          title={t.cvSwapPortraitLandscape}
                          onClick={() =>
                            patchSelectedItem({
                              width: selectedItem.height,
                              height: selectedItem.width,
                              artboardGuides: { ...g, presetId: 'custom' },
                            })
                          }
                        >
                          <ArrowLeftRight size={12} />
                        </button>
                      </div>
                      <select
                        value={g.presetId || 'custom'}
                        onChange={(e) => {
                          const pid = e.target.value as SketchPagePresetId;
                          if (pid === 'custom') return;
                          const spec = getPrintPagePreset(pid);
                          patchSelectedItem({
                            name: `${spec.label} (${spec.sizeNote})`,
                            width: spec.widthPt,
                            height: spec.heightPt,
                            cornerRadius: 0,
                            artboardGuides: { ...spec.defaultGuides },
                          });
                        }}
                        className="sketch-mini-select"
                      >
                        {PRINT_PAGE_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label} — {p.sizeNote}
                          </option>
                        ))}
                        <option value="custom">Custom ({Math.round(selectedItem.width)}×{Math.round(selectedItem.height)} pt)</option>
                      </select>

                      <div className="inspector-xywh-grid">
                        <label title={t.cvBleedMarginMm}>
                          <span>{t.cvBld}</span>
                          <input
                            type="number"
                            min={0}
                            max={15}
                            step={0.5}
                            value={g.bleedMm}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, {
                                bleedMm: Math.max(0, Math.min(15, Number(e.target.value) || 0)),
                                showBleed: Number(e.target.value) > 0,
                              })
                            }
                          />
                        </label>
                        <label title={t.cvColumnsPerPage}>
                          <span>{t.cvCol}</span>
                          <input
                            type="number"
                            min={1}
                            max={12}
                            value={g.columns}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, {
                                columns: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                              })
                            }
                          />
                        </label>
                        <label title={t.cvColumnGutterPt}>
                          <span>{t.cvGap}</span>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={g.columnGutter}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, {
                                columnGutter: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                        <label title={t.cvModularRows}>
                          <span>{t.cvRow}</span>
                          <input
                            type="number"
                            min={1}
                            max={8}
                            value={g.rows ?? 1}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, {
                                rows: Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                              })
                            }
                          />
                        </label>
                        <label title={t.cvPageMarginsPt}>
                          <span>{t.cvMrg}</span>
                          <input
                            type="number"
                            min={0}
                            max={140}
                            value={g.marginLeft}
                            onChange={(e) => {
                              const mv = Math.max(0, Number(e.target.value) || 0);
                              patchArtboardGuides(selectedItem.id, {
                                marginTop: mv,
                                marginBottom: mv,
                                marginLeft: mv,
                                marginRight: mv,
                              });
                            }}
                          />
                        </label>
                        <label title={t.cvBaselineGridStepPt}>
                          <span>{t.cvBase}</span>
                          <input
                            type="number"
                            min={0}
                            max={40}
                            step={1}
                            value={g.baselineStep}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, {
                                baselineStep: Math.max(0, Number(e.target.value) || 0),
                                showBaseline: Number(e.target.value) >= 6,
                              })
                            }
                          />
                        </label>
                      </div>

                      <div className="sketch-check-grid">
                        <label className="perm-check-item">
                          <input
                            type="checkbox"
                            checked={g.showGuides}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, { showGuides: e.target.checked })
                            }
                          />
                          <span>{t.cvGuides}</span>
                        </label>
                        <label className="perm-check-item">
                          <input
                            type="checkbox"
                            checked={g.showBleed}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, { showBleed: e.target.checked })
                            }
                          />
                          <span>{t.cvBleedLine}</span>
                        </label>
                        <label className="perm-check-item">
                          <input
                            type="checkbox"
                            checked={g.showBaseline}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, { showBaseline: e.target.checked })
                            }
                          />
                          <span>{t.cvBaseline}</span>
                        </label>
                        <label className="perm-check-item">
                          <input
                            type="checkbox"
                            checked={g.snapToGuides !== false}
                            onChange={(e) =>
                              patchArtboardGuides(selectedItem.id, { snapToGuides: e.target.checked })
                            }
                          />
                          <span>{t.cvSnapGrid}</span>
                        </label>
                      </div>
                    </div>
                  );
                })()}

                {/* Module 3: Image Frame Crop, Focal Pan & Vector Mask Controls */}
                {selectedItem.kind === 'image' && (
                  <div className="inspector-group">
                    <div className="inspector-row-between">
                      <span className="inspector-label">{t.canvasImageFrameHeading}</span>
                      {((selectedItem.imageZoom || 1) > 1 ||
                        selectedItem.imageOffsetX ||
                        selectedItem.imageOffsetY) && (
                        <button
                          type="button"
                          className="sketch-icon-btn"
                          title={t.cvResetCropZoomPan}
                          onClick={() =>
                            patchSelectedItem({
                              imageZoom: 1,
                              imageOffsetX: 0,
                              imageOffsetY: 0,
                            })
                          }
                        >
                          <RotateCcw size={12} />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      style={{ width: '100%', justifyContent: 'center' }}
                      onClick={() => {
                        setReplaceImageTargetId(selectedItem.id);
                        replaceImageInputRef.current?.click();
                      }}
                    >
                      <ImagePlus size={13} />
                      <span>
                        {selectedItem.imageDataUrl ? t.canvasReplacePhotoBtn : t.canvasPlacePhotoBtn}
                      </span>
                    </button>

                    <div className="sketch-mask-pill-grid">
                      {IMAGE_MASK_SHAPE_OPTIONS.map((ms) => (
                        <button
                          key={ms.id}
                          type="button"
                          className={`fill-mode-btn ${
                            (selectedItem.imageMaskShape || 'rect') === ms.id ? 'active' : ''
                          }`}
                          onClick={() =>
                            patchSelectedItem({
                              imageMaskShape: ms.id,
                              cornerRadius:
                                ms.id === 'rounded' && selectedItem.cornerRadius === 0
                                  ? 14
                                  : selectedItem.cornerRadius,
                            })
                          }
                        >
                          {ms.label}
                        </button>
                      ))}
                    </div>

                    <div className="fill-mode-pills">
                      {(
                        [
                          { id: 'cover' as SketchImageFitMode, label: 'Cover' },
                          { id: 'contain' as SketchImageFitMode, label: 'Contain' },
                          { id: 'fill' as SketchImageFitMode, label: 'Stretch' },
                        ] as const
                      ).map((fm) => (
                        <button
                          key={fm.id}
                          type="button"
                          className={`fill-mode-btn ${
                            (selectedItem.imageFit || 'cover') === fm.id ? 'active' : ''
                          }`}
                          onClick={() => patchSelectedItem({ imageFit: fm.id })}
                        >
                          {fm.label}
                        </button>
                      ))}
                    </div>

                    <label className="ocr-field">
                      <span>Crop Zoom ({Math.round((selectedItem.imageZoom || 1) * 100)}%)</span>
                      <input
                        type="range"
                        min={100}
                        max={300}
                        step={5}
                        value={Math.round((selectedItem.imageZoom || 1) * 100)}
                        onChange={(e) =>
                          patchSelectedItem({ imageZoom: Number(e.target.value) / 100 })
                        }
                      />
                    </label>
                    <div className="cert-form-grid">
                      <label className="ocr-field">
                        <span>Pan X ({selectedItem.imageOffsetX || 0}%)</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          step={5}
                          value={selectedItem.imageOffsetX || 0}
                          onChange={(e) =>
                            patchSelectedItem({ imageOffsetX: Number(e.target.value) })
                          }
                        />
                      </label>
                      <label className="ocr-field">
                        <span>Pan Y ({selectedItem.imageOffsetY || 0}%)</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          step={5}
                          value={selectedItem.imageOffsetY || 0}
                          onChange={(e) =>
                            patchSelectedItem({ imageOffsetY: Number(e.target.value) })
                          }
                        />
                      </label>
                    </div>
                  </div>
                )}

                {/* Module 3: Editorial Typography, Multi-Column, Drop Caps & Linked Story Flow */}
                {selectedItem.kind === 'text' && (() => {
                  const tLayout = storyLayouts.get(selectedItem.id);
                  const headId = tLayout?.storyHeadId || selectedItem.id;
                  const storyHead =
                    activeBoard.items.find((x) => x.id === headId) || selectedItem;
                  const patchStoryHead = (patch: Partial<SketchCanvasItem>) => {
                    updateActiveBoard((b) => ({
                      ...b,
                      items: b.items.map((it) =>
                        it.id === storyHead.id && !it.locked ? { ...it, ...patch } : it
                      ),
                    }));
                  };
                  const linkCandidates = activeBoard.items.filter(
                    (c) =>
                      c.kind === 'text' &&
                      c.id !== selectedItem.id &&
                      !wouldCreateLinkCycle(activeBoard.items, selectedItem.id, c.id)
                  );
                  const fontSelectVal = storyHead.vaultFontId
                    ? `vault:${storyHead.vaultFontId}`
                    : storyHead.fontFamily || 'Inter, sans-serif';

                  return (
                    <div className="inspector-group">
                      <div className="inspector-row-between">
                        <span className="inspector-label">{t.canvasTypographyHeading}</span>
                        {tLayout && tLayout.chainLength > 1 && (
                          <span className="sketch-story-pill">
                            Frame {tLayout.chainIndex + 1}/{tLayout.chainLength}
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={4}
                        value={storyHead.textContent || ''}
                        onChange={(e) => patchStoryHead({ textContent: e.target.value })}
                        className="inspector-textarea"
                        placeholder={t.cvTypeOrPasteArticle}
                      />

                      <div className="cert-form-grid">
                        <select
                          value={fontSelectVal}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val.startsWith('vault:')) {
                              const vid = val.slice(6);
                              const vf = vaultFonts.find((f) => f.id === vid);
                              if (vf) ensureVaultFontBytes(vf).catch(() => {});
                              patchStoryHead({
                                vaultFontId: vid,
                                fontFamily: vf?.familyName || storyHead.fontFamily,
                              });
                            } else {
                              patchStoryHead({ vaultFontId: undefined, fontFamily: val });
                            }
                          }}
                          className="sketch-mini-select"
                        >
                          <optgroup label="Standard Editorial">
                            <option value="Inter, sans-serif">Inter Sans</option>
                            <option value="Georgia, serif">{t.cvEditorialSerif}</option>
                            <option value="Consolas, monospace">{t.cvMonoTechnical}</option>
                          </optgroup>
                          {vaultFonts.length > 0 && (
                            <optgroup label="Unicode Font Vault">
                              {vaultFonts.map((vf) => (
                                <option key={vf.id} value={`vault:${vf.id}`}>
                                  {vf.displayName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                        <input
                          type="number"
                          min={6}
                          max={160}
                          step={0.5}
                          value={storyHead.fontSize || 18}
                          onChange={(e) =>
                            patchStoryHead({
                              fontSize: Math.max(6, Number(e.target.value) || 14),
                            })
                          }
                          className="sketch-num-box"
                          title={t.cvFontSizePt2}
                        />
                      </div>

                      {/* Weight, Italic, Uppercase & Align quick row */}
                      <div className="sketch-typo-toolbar">
                        {(
                          [
                            { id: 'left' as SketchTextAlign, icon: AlignLeft, tip: 'Align Left' },
                            { id: 'center' as SketchTextAlign, icon: AlignCenter, tip: 'Align Center' },
                            { id: 'right' as SketchTextAlign, icon: AlignRight, tip: 'Align Right' },
                            { id: 'justify' as SketchTextAlign, icon: AlignJustify, tip: 'Justify Editorial' },
                          ] as const
                        ).map((al) => {
                          const Icon = al.icon;
                          return (
                            <button
                              key={al.id}
                              type="button"
                              className={`sketch-icon-btn ${
                                (storyHead.textAlign || 'left') === al.id ? 'active' : ''
                              }`}
                              title={al.tip}
                              onClick={() => patchStoryHead({ textAlign: al.id })}
                            >
                              <Icon size={12} />
                            </button>
                          );
                        })}
                        <div className="dock-sep" />
                        <button
                          type="button"
                          className={`sketch-icon-btn ${
                            storyHead.fontWeight === '700' ? 'active' : ''
                          }`}
                          title={t.cvBold}
                          onClick={() =>
                            patchStoryHead({
                              fontWeight: storyHead.fontWeight === '700' ? '400' : '700',
                            })
                          }
                        >
                          <strong style={{ fontSize: 11 }}>B</strong>
                        </button>
                        <button
                          type="button"
                          className={`sketch-icon-btn ${
                            storyHead.fontStyle === 'italic' ? 'active' : ''
                          }`}
                          title={t.cvItalic}
                          onClick={() =>
                            patchStoryHead({
                              fontStyle: storyHead.fontStyle === 'italic' ? 'normal' : 'italic',
                            })
                          }
                        >
                          <em style={{ fontSize: 11, fontFamily: 'Georgia, serif' }}>I</em>
                        </button>
                        <button
                          type="button"
                          className={`sketch-icon-btn ${
                            storyHead.textTransform === 'uppercase' ? 'active' : ''
                          }`}
                          title={t.cvAllCaps}
                          onClick={() =>
                            patchStoryHead({
                              textTransform:
                                storyHead.textTransform === 'uppercase' ? 'none' : 'uppercase',
                            })
                          }
                        >
                          <span style={{ fontSize: 9.5, fontWeight: 800 }}>AA</span>
                        </button>
                      </div>

                      {/* Multi-Column, Leading, Tracking, Drop Cap & Padding */}
                      <div className="inspector-xywh-grid">
                        <label>
                          <span>{t.cvCols}</span>
                          <input
                            type="number"
                            min={1}
                            max={4}
                            value={selectedItem.textColumns || 1}
                            onChange={(e) =>
                              patchSelectedItem({
                                textColumns: Math.max(1, Math.min(4, Number(e.target.value) || 1)),
                              })
                            }
                          />
                        </label>
                        <label>
                          <span>{t.cvGutter}</span>
                          <input
                            type="number"
                            min={0}
                            max={48}
                            value={selectedItem.textColumnGutter ?? 14}
                            onChange={(e) =>
                              patchSelectedItem({
                                textColumnGutter: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                        <label>
                          <span>{t.cvLead}</span>
                          <input
                            type="number"
                            min={0.95}
                            max={2.4}
                            step={0.05}
                            value={storyHead.lineHeight ?? 1.32}
                            onChange={(e) =>
                              patchStoryHead({
                                lineHeight: Math.max(0.95, Number(e.target.value) || 1.32),
                              })
                            }
                          />
                        </label>
                        <label>
                          <span>{t.cvTrack}</span>
                          <input
                            type="number"
                            min={-1}
                            max={10}
                            step={0.2}
                            value={storyHead.letterSpacing ?? 0}
                            onChange={(e) =>
                              patchStoryHead({ letterSpacing: Number(e.target.value) || 0 })
                            }
                          />
                        </label>
                        <label>
                          <span>{t.cvPad}</span>
                          <input
                            type="number"
                            min={0}
                            max={48}
                            value={selectedItem.padding ?? 0}
                            onChange={(e) =>
                              patchSelectedItem({
                                padding: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                        <label>
                          <span>{t.cvPara}</span>
                          <input
                            type="number"
                            min={0}
                            max={32}
                            value={storyHead.paragraphGap ?? 6}
                            onChange={(e) =>
                              patchStoryHead({
                                paragraphGap: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                      </div>

                      {/* Drop Cap Row */}
                      <div className="inspector-row-between">
                        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {t.canvasDropCapLabel}
                        </span>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {[0, 2, 3, 4].map((dl) => (
                            <button
                              key={dl}
                              type="button"
                              className={`fill-mode-btn ${
                                (storyHead.dropCapLines || 0) === dl ? 'active' : ''
                              }`}
                              style={{ padding: '2px 6px', fontSize: 10 }}
                              onClick={() => patchStoryHead({ dropCapLines: dl })}
                            >
                              {dl === 0 ? 'Off' : `${dl}L`}
                            </button>
                          ))}
                          {(storyHead.dropCapLines || 0) >= 2 && (
                            <input
                              type="color"
                              value={storyHead.dropCapColor || storyHead.fillColor || '#3730a3'}
                              onChange={(e) => patchStoryHead({ dropCapColor: e.target.value })}
                              className="sketch-color-chip"
                              title={t.cvDropCapAccentColor}
                            />
                          )}
                        </div>
                      </div>

                      {/* Frame Background Card & Baseline Snap */}
                      <div className="inspector-row-between">
                        <label className="perm-check-item">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedItem.frameBgEnabled)}
                            onChange={(e) =>
                              patchSelectedItem({
                                frameBgEnabled: e.target.checked,
                                frameBgColor: selectedItem.frameBgColor || '#eef2ff',
                                padding:
                                  e.target.checked && !selectedItem.padding
                                    ? 14
                                    : selectedItem.padding,
                              })
                            }
                          />
                          <span style={{ fontSize: 11 }}>{t.cvCardFill}</span>
                        </label>
                        {selectedItem.frameBgEnabled && (
                          <input
                            type="color"
                            value={selectedItem.frameBgColor || '#eef2ff'}
                            onChange={(e) => patchSelectedItem({ frameBgColor: e.target.value })}
                            className="sketch-color-chip"
                          />
                        )}
                        <label className="perm-check-item">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedItem.snapToBaseline)}
                            onChange={(e) =>
                              patchSelectedItem({ snapToBaseline: e.target.checked })
                            }
                          />
                          <span style={{ fontSize: 11 }}>{t.cvBaseline}</span>
                        </label>
                      </div>

                      {/* Linked / Threaded Overflow Flow Controls */}
                      <div className="sketch-link-flow-box">
                        <div className="inspector-row-between">
                          <span className="inspector-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Link2 size={11} /> {t.canvasLinkedFlowHeading}
                          </span>
                          {tLayout?.overflowed && (
                            <span className="sketch-overflow-badge">
                              +{tLayout.overflowWordCount} words
                            </span>
                          )}
                        </div>
                        <div className="sketch-link-flow-row">
                          <select
                            value={selectedItem.nextLinkedTextId || ''}
                            onChange={(e) =>
                              patchSelectedItem({
                                nextLinkedTextId: e.target.value || undefined,
                              })
                            }
                            className="sketch-mini-select"
                            title={t.cvFlowOverflowingTextInto}
                          >
                            <option value="">{t.cvNoOverflowLink}</option>
                            {linkCandidates.map((cand) => (
                              <option key={cand.id} value={cand.id}>
                                → {cand.name}
                              </option>
                            ))}
                          </select>
                          {selectedItem.nextLinkedTextId ? (
                            <button
                              type="button"
                              className="sketch-icon-btn"
                              title={t.cvUnlinkTextFrame}
                              onClick={() => patchSelectedItem({ nextLinkedTextId: undefined })}
                            >
                              <Unlink2 size={12} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              onClick={() => handleCreateLinkedContinuationFrame(selectedItem.id)}
                              title={t.cvCreateANewLinked}
                            >
                              + Flow
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Module 3: Editorial Text Wrap (Runaround) on Images, Shapes & Pull-Quotes */}
                {(selectedItem.kind === 'image' ||
                  selectedItem.kind === 'rect' ||
                  selectedItem.kind === 'ellipse' ||
                  selectedItem.kind === 'star' ||
                  selectedItem.kind === 'path' ||
                  selectedItem.kind === 'text') && (
                  <div className="inspector-group sketch-wrap-group">
                    <div className="inspector-row-between">
                      <label className="perm-check-item">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedItem.textWrapEnabled)}
                          onChange={(e) =>
                            patchSelectedItem({
                              textWrapEnabled: e.target.checked,
                              textWrapPadding: selectedItem.textWrapPadding ?? 12,
                            })
                          }
                        />
                        <span className="inspector-label">{t.canvasTextWrapLabel}</span>
                      </label>
                      {selectedItem.textWrapEnabled && (
                        <input
                          type="number"
                          min={0}
                          max={48}
                          value={selectedItem.textWrapPadding ?? 12}
                          onChange={(e) =>
                            patchSelectedItem({
                              textWrapPadding: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="sketch-num-box"
                          style={{ width: 52 }}
                          title={t.cvWrapClearancePaddingPt}
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Phase 17 Boolean Shape Ops (when 2 shapes selected via Shift+Click) */}
                {secondarySelectedItem && (
                  <div className="inspector-group boolean-ops-box">
                    <span className="inspector-label">
                      BOOLEAN OPS (2 SHAPES SELECTED)
                    </span>
                    <div className="boolean-ops-grid">
                      {(
                        [
                          { op: 'union' as BooleanShapeOp, label: 'Union' },
                          { op: 'subtract' as BooleanShapeOp, label: 'Subtract' },
                          { op: 'intersect' as BooleanShapeOp, label: 'Intersect' },
                          { op: 'exclude' as BooleanShapeOp, label: 'Exclude' },
                        ] as const
                      ).map((bOp) => (
                        <button
                          key={bOp.op}
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => {
                            const result = computeBooleanShapeOperation(
                              selectedItem,
                              secondarySelectedItem,
                              bOp.op
                            );
                            if (!result) {
                              onToast(
                                'Boolean op needs 2 overlapping vector shapes (Rect, Ellipse, Star, or Path).'
                              );
                              return;
                            }
                            updateActiveBoard(
                              (b) => ({
                                ...b,
                                items: [
                                  ...b.items.filter(
                                    (x) =>
                                      x.id !== selectedItem.id && x.id !== secondarySelectedItem.id
                                  ),
                                  result,
                                ],
                              }),
                              true
                            );
                            setSingleSelection(result.id);
                            onToast(`Created vector ${bOp.label} shape!`);
                          }}
                        >
                          {bOp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Freeform Engineering Code Block Inspector */}
                {selectedItem.kind === 'code-block' && (
                  <div className="inspector-group">
                    <div className="inspector-row-between">
                      <span className="inspector-label">{t.canvasInspectorCodeHeading}</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => handleCopyCodeBlockText(selectedItem)}
                      >
                        <Copy size={11} /> {t.canvasCopyCodeBtn}
                      </button>
                    </div>
                    <input
                      type="text"
                      value={selectedItem.noteTitle || ''}
                      onChange={(e) =>
                        patchSelectedItem({
                          noteTitle: e.target.value,
                          name: e.target.value ? `Code: ${e.target.value}` : 'Code Block',
                        })
                      }
                      placeholder={t.cvFilenameOrSnippetTitle}
                      className="sketch-num-box"
                    />
                    <div className="inspector-row-between">
                      <select
                        value={selectedItem.codeLanguage || 'python'}
                        onChange={(e) => {
                          const lang = e.target.value as SketchCodeLanguage;
                          setDefaultCodeLang(lang);
                          patchSelectedItem({ codeLanguage: lang });
                        }}
                        className="sketch-mini-select"
                        style={{ flex: 1 }}
                      >
                        {CODE_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => {
                          const nextTheme = (selectedItem.codeTheme || 'dark') === 'dark' ? 'light' : 'dark';
                          const pal = CODE_THEME_PALETTES[nextTheme];
                          patchSelectedItem({
                            codeTheme: nextTheme,
                            fillColor: pal.bg,
                            strokeColor: pal.border,
                          });
                        }}
                      >
                        {(selectedItem.codeTheme || 'dark') === 'dark' ? 'Dark' : 'Light'}
                      </button>
                    </div>
                    <div className="inspector-row-between">
                      <label className="perm-check-item">
                        <input
                          type="checkbox"
                          checked={selectedItem.codeShowLineNumbers !== false}
                          onChange={(e) =>
                            patchSelectedItem({ codeShowLineNumbers: e.target.checked })
                          }
                        />
                        <span style={{ fontSize: 11 }}>{t.canvasCodeLineNumsLabel}</span>
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                        <span>{t.cvSize}</span>
                        <input
                          type="number"
                          min={9}
                          max={24}
                          value={Math.round(selectedItem.fontSize || 12)}
                          onChange={(e) =>
                            patchSelectedItem({
                              fontSize: Math.max(9, Math.min(24, Number(e.target.value) || 12)),
                            })
                          }
                          className="sketch-num-box"
                          style={{ width: 52 }}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={8}
                      value={selectedItem.textContent || ''}
                      onChange={(e) => patchSelectedItem({ textContent: e.target.value })}
                      className="inspector-textarea code-mono"
                      spellCheck={false}
                    />
                  </div>
                )}

                {/* Freeform Sticky Note Inspector */}
                {selectedItem.kind === 'sticky-note' && (
                  <div className="inspector-group">
                    <span className="inspector-label">{t.canvasInspectorStickyHeading}</span>
                    <input
                      type="text"
                      value={selectedItem.noteTitle || ''}
                      onChange={(e) =>
                        patchSelectedItem({
                          noteTitle: e.target.value,
                          name: e.target.value ? `Note: ${e.target.value}` : 'Sticky Note',
                        })
                      }
                      placeholder={t.cvNoteHeader}
                      className="sketch-num-box"
                    />
                    <div className="sketch-swatch-grid">
                      {STICKY_NOTE_ORDER.map((cid) => {
                        const th = STICKY_NOTE_THEMES[cid];
                        return (
                          <button
                            key={cid}
                            type="button"
                            className={`sketch-swatch-dot ${selectedItem.stickyColor === cid ? 'active' : ''}`}
                            style={{ background: th.headerBg, borderColor: th.border }}
                            onClick={() => {
                              setDefaultStickyColor(cid);
                              patchSelectedItem({
                                stickyColor: cid,
                                fillColor: th.bg,
                                strokeColor: th.border,
                              });
                            }}
                            title={th.label}
                          />
                        );
                      })}
                    </div>
                    <textarea
                      rows={5}
                      value={selectedItem.textContent || ''}
                      onChange={(e) => patchSelectedItem({ textContent: e.target.value })}
                      className="inspector-textarea"
                    />
                  </div>
                )}

                {/* Engineering Math & Formula Block Inspector */}
                {selectedItem.kind === 'math-block' && (
                  <div className="inspector-group">
                    <span className="inspector-label">{t.canvasInspectorMathHeading}</span>
                    <input
                      type="text"
                      value={selectedItem.noteTitle || ''}
                      onChange={(e) =>
                        patchSelectedItem({
                          noteTitle: e.target.value,
                          name: e.target.value ? `Formula: ${e.target.value}` : 'Math Formula',
                        })
                      }
                      placeholder={t.cvFormulaTitle}
                      className="sketch-num-box"
                    />
                    <textarea
                      rows={3}
                      value={selectedItem.mathExpr || ''}
                      onChange={(e) => patchSelectedItem({ mathExpr: e.target.value })}
                      className="inspector-textarea code-mono"
                      placeholder="e.g. H(s) = \frac{1}{R C s + 1}"
                      spellCheck={false}
                    />
                    <div className="sketch-math-preview-box">
                      {formatEngineeringMathExpr(selectedItem.mathExpr || '') || '—'}
                    </div>
                    <div className="sketch-math-sym-grid">
                      {MATH_QUICK_SYMBOLS.map((sym) => (
                        <button
                          key={sym.label}
                          type="button"
                          className="sketch-math-sym-btn"
                          onClick={() =>
                            patchSelectedItem({
                              mathExpr: `${selectedItem.mathExpr || ''}${sym.insert}`,
                            })
                          }
                          title={`Insert ${sym.label}`}
                        >
                          {sym.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={selectedItem.mathCaption || ''}
                      onChange={(e) => patchSelectedItem({ mathCaption: e.target.value })}
                      placeholder={t.cvUnitsNotesCaption}
                      className="sketch-num-box"
                    />
                    <span className="inspector-label" style={{ marginTop: 4 }}>
                      {t.canvasMathPresetsHeading}
                    </span>
                    <div className="sketch-math-preset-list">
                      {ENGINEERING_FORMULA_PRESETS.map((pre) => (
                        <button
                          key={pre.label}
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() =>
                            patchSelectedItem({
                              noteTitle: pre.label,
                              name: `Formula: ${pre.label}`,
                              mathExpr: pre.expr,
                              mathCaption: pre.caption,
                            })
                          }
                          title={pre.caption}
                        >
                          {pre.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Study / Lab Checklist Inspector */}
                {selectedItem.kind === 'checklist' && (
                  <div className="inspector-group">
                    <span className="inspector-label">{t.canvasInspectorChecklistHeading}</span>
                    <input
                      type="text"
                      value={selectedItem.noteTitle || ''}
                      onChange={(e) =>
                        patchSelectedItem({
                          noteTitle: e.target.value,
                          name: e.target.value ? `Checklist: ${e.target.value}` : 'Checklist',
                        })
                      }
                      placeholder={t.cvChecklistTitle}
                      className="sketch-num-box"
                    />
                    <div className="sketch-checklist-inspector-list">
                      {(selectedItem.checklistItems || []).map((entry) => (
                        <div key={entry.id} className="sketch-checklist-edit-row">
                          <input
                            type="checkbox"
                            checked={entry.checked}
                            onChange={() => toggleChecklistEntry(selectedItem.id, entry.id)}
                          />
                          <input
                            type="text"
                            value={entry.text}
                            onChange={(e) =>
                              patchSelectedItem({
                                checklistItems: (selectedItem.checklistItems || []).map((en) =>
                                  en.id === entry.id ? { ...en, text: e.target.value } : en
                                ),
                              })
                            }
                            className="sketch-checklist-text-input"
                          />
                          <button
                            type="button"
                            className="sketch-icon-btn"
                            onClick={() =>
                              patchSelectedItem({
                                checklistItems: (selectedItem.checklistItems || []).filter(
                                  (en) => en.id !== entry.id
                                ),
                              })
                            }
                            title={t.cvDeleteTask}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => {
                        const nextList = [
                          ...(selectedItem.checklistItems || []),
                          { id: crypto.randomUUID(), text: 'New task', checked: false },
                        ];
                        patchSelectedItem({
                          checklistItems: nextList,
                          height: Math.max(selectedItem.height, 56 + nextList.length * 28),
                        });
                      }}
                    >
                      <Plus size={12} /> {t.canvasChecklistAddBtn}
                    </button>
                  </div>
                )}

                {/* Drawable Canvas Section / Division Container Inspector */}
                {selectedItem.kind === 'section-frame' && (() => {
                  const childItems = findSectionChildren(selectedItem, activeBoard.items);
                  return (
                    <div className="inspector-group">
                      <div className="inspector-row-between">
                        <span className="inspector-label">{t.canvasInspectorSectionHeading}</span>
                        <span className="nb-count-badge">{childItems.length} items</span>
                      </div>
                      <input
                        type="text"
                        value={selectedItem.sectionTag || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          patchSelectedItem({
                            sectionTag: val,
                            name: val.trim() ? `Section: ${val.trim()}` : 'Section',
                          });
                        }}
                        placeholder={t.canvasSectionTagPlaceholder}
                        className="sketch-num-box"
                      />
                      <div className="sketch-swatch-grid">
                        {STICKY_NOTE_ORDER.map((cid) => {
                          const th = STICKY_NOTE_THEMES[cid];
                          return (
                            <button
                              key={cid}
                              type="button"
                              className={`sketch-swatch-dot ${selectedItem.sectionColor === cid ? 'active' : ''}`}
                              style={{ background: th.headerBg, borderColor: th.border }}
                              onClick={() =>
                                patchSelectedItem({
                                  sectionColor: cid,
                                  fillColor: th.bg,
                                  strokeColor: th.border,
                                })
                              }
                              title={th.label}
                            />
                          );
                        })}
                      </div>
                      <div className="inspector-row-between">
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          disabled={childItems.length === 0}
                          onClick={() => {
                            const fit = computeFitSectionBounds(selectedItem, activeBoard.items, 24);
                            if (fit) {
                              patchSelectedItem(fit);
                              onToast(t.canvasSectionFitToast);
                            }
                          }}
                        >
                          {t.canvasSectionFitBtn}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          disabled={childItems.length === 0}
                          onClick={() => setSelectedIds(childItems.map((c) => c.id))}
                        >
                          {t.canvasSectionSelectItemsBtn}
                        </button>
                      </div>
                      <p className="sketch-section-hint-text">{t.canvasSectionDragHint}</p>
                    </div>
                  );
                })()}

                {/* Phase 17 Linked PDF Excerpt Jump-Back Card Inspector */}
                {selectedItem.kind === 'excerpt' && selectedItem.excerptMeta && (
                  <div className="inspector-group">
                    <span className="inspector-label">{t.cvLinkedPdfCitation}</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-xs"
                      style={{ width: '100%', justifyContent: 'center' }}
                      onClick={() =>
                        selectedItem.excerptMeta && onJumpToPdfExcerpt?.(selectedItem.excerptMeta)
                      }
                    >
                      <ExternalLink size={13} />
                      <span>Jump to Page {selectedItem.excerptMeta.pageNumber} in Viewer</span>
                    </button>
                    <textarea
                      rows={3}
                      value={selectedItem.textContent || ''}
                      onChange={(e) => patchSelectedItem({ textContent: e.target.value })}
                      className="inspector-textarea"
                    />
                  </div>
                )}

                {/* Phase 17 Magnetic Flowchart Connector Style & Label */}
                {selectedItem.kind === 'arrow' && (
                  <div className="inspector-group">
                    <span className="inspector-label">{t.cvMagneticConnector}</span>
                    <div className="boolean-ops-grid">
                      {(['curved', 'orthogonal', 'straight'] as SketchConnectorRouteStyle[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            className={`btn btn-xs ${
                              (selectedItem.connectorStyle || 'curved') === st
                                ? 'btn-primary'
                                : 'btn-secondary'
                            }`}
                            onClick={() => {
                              setDefaultConnectorStyle(st);
                              patchSelectedItem({ connectorStyle: st });
                            }}
                          >
                            {st === 'orthogonal' ? 'Elbow 90°' : st === 'curved' ? 'Curved' : 'Straight'}
                          </button>
                        )
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder={t.cvConnectorLabelEG}
                      value={selectedItem.connectorLabel || ''}
                      onChange={(e) => patchSelectedItem({ connectorLabel: e.target.value })}
                      className="sketch-num-box"
                    />
                    {(selectedItem.connectorStart || selectedItem.connectorEnd) && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() =>
                          patchSelectedItem({
                            connectorStart: undefined,
                            connectorEnd: undefined,
                          })
                        }
                      >
                        Detach Magnetic Ports
                      </button>
                    )}
                  </div>
                )}

                {/* Fill Section (Solid + Linear/Radial Gradients) */}
                {selectedItem.kind !== 'ink' &&
                  selectedItem.kind !== 'arrow' &&
                  selectedItem.kind !== 'code-block' &&
                  selectedItem.kind !== 'sticky-note' &&
                  selectedItem.kind !== 'math-block' &&
                  selectedItem.kind !== 'checklist' &&
                  selectedItem.kind !== 'section-frame' && (
                  <div className="inspector-group">
                    <div className="inspector-row-between">
                      <label className="perm-check-item">
                        <input
                          type="checkbox"
                          checked={selectedItem.fillEnabled}
                          onChange={(e) => patchSelectedItem({ fillEnabled: e.target.checked })}
                        />
                        <span className="inspector-label">{t.cvFillGradient}</span>
                      </label>
                      <button
                        type="button"
                        className="sketch-icon-btn"
                        title={t.cvSampleColorWithEyedropper}
                        onClick={() => setTool('eyedropper')}
                      >
                        <Pipette size={12} />
                      </button>
                    </div>

                    {/* Solid / Linear / Radial Mode Selector */}
                    <div className="fill-mode-pills">
                      {(
                        [
                          { id: 'solid' as SketchFillMode, label: 'Solid' },
                          { id: 'linear-gradient' as SketchFillMode, label: 'Linear' },
                          { id: 'radial-gradient' as SketchFillMode, label: 'Radial' },
                        ] as const
                      ).map((fm) => (
                        <button
                          key={fm.id}
                          type="button"
                          className={`fill-mode-btn ${
                            (selectedItem.fillMode || 'solid') === fm.id ? 'active' : ''
                          }`}
                          onClick={() =>
                            patchSelectedItem({
                              fillEnabled: true,
                              fillMode: fm.id,
                              gradient:
                                fm.id !== 'solid'
                                  ? selectedItem.gradient || {
                                      startColor: selectedItem.fillColor || '#38bdf8',
                                      endColor: '#6366f1',
                                      angleDeg: 135,
                                    }
                                  : selectedItem.gradient,
                            })
                          }
                        >
                          {fm.label}
                        </button>
                      ))}
                    </div>

                    {(selectedItem.fillMode || 'solid') === 'solid' ? (
                      <>
                        <div className="inspector-row-between">
                          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{t.cvSolidColor}</span>
                          <input
                            type="color"
                            value={selectedItem.fillColor}
                            onChange={(e) =>
                              patchSelectedItem({
                                fillColor: e.target.value,
                                fillEnabled: true,
                                fillMode: 'solid',
                              })
                            }
                            className="sketch-color-chip"
                          />
                        </div>
                        <div className="sketch-swatch-row">
                          {SKETCH_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              className="swatch-dot"
                              style={{ background: hex }}
                              onClick={() =>
                                patchSelectedItem({
                                  fillColor: hex,
                                  fillEnabled: true,
                                  fillMode: 'solid',
                                })
                              }
                            />
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="gradient-editor-box">
                        <div className="inspector-row-between">
                          <label className="grad-stop-pick">
                            <span>{t.cvStart}</span>
                            <input
                              type="color"
                              value={selectedItem.gradient?.startColor || '#38bdf8'}
                              onChange={(e) =>
                                patchSelectedItem({
                                  fillEnabled: true,
                                  gradient: {
                                    startColor: e.target.value,
                                    endColor: selectedItem.gradient?.endColor || '#6366f1',
                                    angleDeg: selectedItem.gradient?.angleDeg ?? 135,
                                  },
                                })
                              }
                              className="sketch-color-chip"
                            />
                          </label>
                          <label className="grad-stop-pick">
                            <span>{t.cvEnd}</span>
                            <input
                              type="color"
                              value={selectedItem.gradient?.endColor || '#6366f1'}
                              onChange={(e) =>
                                patchSelectedItem({
                                  fillEnabled: true,
                                  gradient: {
                                    startColor: selectedItem.gradient?.startColor || '#38bdf8',
                                    endColor: e.target.value,
                                    angleDeg: selectedItem.gradient?.angleDeg ?? 135,
                                  },
                                })
                              }
                              className="sketch-color-chip"
                            />
                          </label>
                        </div>
                        {selectedItem.fillMode === 'linear-gradient' && (
                          <label className="ocr-field">
                            <span>Angle ({selectedItem.gradient?.angleDeg ?? 135}°)</span>
                            <input
                              type="range"
                              min={0}
                              max={360}
                              step={5}
                              value={selectedItem.gradient?.angleDeg ?? 135}
                              onChange={(e) =>
                                patchSelectedItem({
                                  gradient: {
                                    startColor: selectedItem.gradient?.startColor || '#38bdf8',
                                    endColor: selectedItem.gradient?.endColor || '#6366f1',
                                    angleDeg: Number(e.target.value),
                                  },
                                })
                              }
                            />
                          </label>
                        )}
                        <div className="grad-presets-row">
                          {SKETCH_GRADIENT_PRESETS.map((gp) => (
                            <button
                              key={gp.name}
                              type="button"
                              className="grad-preset-chip"
                              title={gp.name}
                              style={{
                                background: `linear-gradient(${gp.gradient.angleDeg}deg, ${gp.gradient.startColor}, ${gp.gradient.endColor})`,
                              }}
                              onClick={() =>
                                patchSelectedItem({
                                  fillEnabled: true,
                                  gradient: { ...gp.gradient },
                                })
                              }
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Stroke / Border / Ink Color */}
                {selectedItem.kind !== 'text' && (
                  <div className="inspector-group">
                    <div className="inspector-row-between">
                      <label className="perm-check-item">
                        <input
                          type="checkbox"
                          checked={selectedItem.strokeEnabled}
                          onChange={(e) => patchSelectedItem({ strokeEnabled: e.target.checked })}
                        />
                        <span className="inspector-label">{t.cvStrokeInk}</span>
                      </label>
                      <input
                        type="color"
                        value={selectedItem.strokeColor}
                        onChange={(e) =>
                          patchSelectedItem({ strokeColor: e.target.value, strokeEnabled: true })
                        }
                        className="sketch-color-chip"
                      />
                    </div>
                    <div className="sketch-swatch-row">
                      {SKETCH_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          className="swatch-dot"
                          style={{ background: hex }}
                          onClick={() =>
                            patchSelectedItem({ strokeColor: hex, strokeEnabled: true })
                          }
                        />
                      ))}
                    </div>
                    <div className="cert-form-grid">
                      <label className="ocr-field">
                        <span>Width ({selectedItem.strokeWidth}px)</span>
                        <input
                          type="range"
                          min={1}
                          max={36}
                          step={0.5}
                          value={selectedItem.strokeWidth}
                          onChange={(e) =>
                            patchSelectedItem({ strokeWidth: Number(e.target.value) })
                          }
                        />
                      </label>
                      <label className="ocr-field">
                        <span>{t.cvDash}</span>
                        <select
                          value={selectedItem.dashStyle}
                          onChange={(e) =>
                            patchSelectedItem({
                              dashStyle: e.target.value as SketchDashStyle,
                            })
                          }
                          className="sketch-mini-select"
                        >
                          <option value="solid">{t.cvSolid}</option>
                          <option value="dashed">{t.cvDashed}</option>
                          <option value="dotted">{t.cvDotted}</option>
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {/* Blend Mode, Opacity & Shadow */}
                <div className="inspector-group">
                  <span className="inspector-label">{t.cvBlendingShadow}</span>
                  <div className="cert-form-grid">
                    <select
                      value={selectedItem.blendMode}
                      onChange={(e) =>
                        patchSelectedItem({ blendMode: e.target.value as SketchBlendMode })
                      }
                      className="sketch-mini-select"
                    >
                      <option value="normal">Normal</option>
                      <option value="multiply">{t.cvMultiplyOverPrintout}</option>
                      <option value="screen">{t.cvScreen}</option>
                      <option value="overlay">{t.cvOverlay}</option>
                    </select>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(selectedItem.opacity * 100)}
                      onChange={(e) =>
                        patchSelectedItem({ opacity: Number(e.target.value) / 100 })
                      }
                      title={t.cvLayerOpacity}
                    />
                  </div>
                  <label className="perm-check-item">
                    <input
                      type="checkbox"
                      checked={selectedItem.shadowEnabled}
                      onChange={(e) => patchSelectedItem({ shadowEnabled: e.target.checked })}
                    />
                    <span style={{ fontSize: 12 }}>{t.cvElevationDropShadow}</span>
                  </label>
                </div>
              </div>
            ) : (
              /* Default Pen / Vector Tool Palette when no layer is selected */
              <div className="inspector-scroll">
                <div className="inspector-group">
                  <span className="inspector-label">{t.cvActivePenStrokeColor}</span>
                  <div className="sketch-swatch-row">
                    {SKETCH_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`swatch-dot ${defaultStrokeColor === hex ? 'ring' : ''}`}
                        style={{ background: hex }}
                        onClick={() => setDefaultStrokeColor(hex)}
                      />
                    ))}
                  </div>
                  <label className="ocr-field">
                    <span>Brush / Stroke Thickness ({defaultStrokeWidth}px)</span>
                    <input
                      type="range"
                      min={1}
                      max={24}
                      step={0.5}
                      value={defaultStrokeWidth}
                      onChange={(e) => setDefaultStrokeWidth(Number(e.target.value))}
                    />
                  </label>
                </div>

                <div className="inspector-group">
                  <div className="inspector-row-between">
                    <label className="perm-check-item">
                      <input
                        type="checkbox"
                        checked={defaultFillEnabled}
                        onChange={(e) => setDefaultFillEnabled(e.target.checked)}
                      />
                      <span className="inspector-label">{t.cvDefaultShapeFill}</span>
                    </label>
                    <input
                      type="color"
                      value={defaultFillColor}
                      onChange={(e) => setDefaultFillColor(e.target.value)}
                      className="sketch-color-chip"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* EXPORT SLICE / BOARD FOOTER IN INSPECTOR (True Vector PDF + Custom DPI + Prepress CMYK Bridge) */}
            <div className="inspector-export-box">
              <div className="inspector-row-between">
                <span className="inspector-label">{t.canvasExportHeading}</span>
                <span className="sketch-export-badge">
                  {exportRenderMode === 'vector' ? 'VECTOR' : 'RASTER'} · {exportDpi} DPI
                </span>
              </div>

              <div className="sketch-export-opts-row">
                <div className="fill-mode-pills" style={{ flex: 1 }}>
                  <button
                    type="button"
                    className={`fill-mode-btn ${exportRenderMode === 'vector' ? 'active' : ''}`}
                    onClick={() => setExportRenderMode('vector')}
                    title={t.cvSearchableVectorTextSharp}
                  >
                    {t.canvasVectorMode}
                  </button>
                  <button
                    type="button"
                    className={`fill-mode-btn ${exportRenderMode === 'raster' ? 'active' : ''}`}
                    onClick={() => setExportRenderMode('raster')}
                    title={t.cvFlattenFullCanvasAt}
                  >
                    {t.canvasRasterMode}
                  </button>
                </div>
                <select
                  value={exportDpi}
                  onChange={(e) => setExportDpi(Number(e.target.value) || 300)}
                  className="sketch-mini-select sketch-dpi-select"
                  aria-label={t.cvExportDpi}
                  title={t.cvExportResolutionDpi}
                >
                  {[72, 150, 300, 450, 600].map((d) => (
                    <option key={d} value={d}>
                      {d} DPI
                    </option>
                  ))}
                </select>
              </div>

              <label className="perm-check-item" style={{ marginBottom: 2 }}>
                <input
                  type="checkbox"
                  checked={exportIncludeBleed}
                  onChange={(e) => setExportIncludeBleed(e.target.checked)}
                />
                <span style={{ fontSize: 11 }}>{t.canvasIncludeBleedLabel}</span>
              </label>

              <div className="inspector-export-grid">
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  onClick={() => handleExportPdf('artboards-pages', false)}
                  title={t.cvExportsEachArtboardPdf}
                >
                  <Download size={12} /> Artboards .PDF
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => handleExportPdf('single-poster', false)}
                  title={t.cvExportsTheEntire2d}
                >
                  <Download size={12} /> Full Board .PDF
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => handleExportSvgOrPng('svg')}
                >
                  Vector .SVG
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => handleExportSvgOrPng('png')}
                >
                  Retina .PNG
                </button>
              </div>
              {onSendExportedPdfToPrepress && (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs sketch-prepress-bridge-btn"
                  onClick={() => handleExportPdf('artboards-pages', false, false, true)}
                  title={t.cvExportTrueVectorPdf}
                >
                  <Palette size={13} />
                  <span>{t.canvasSendPrepressBtn}</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => handleExportPdf('artboards-pages', true)}
              >
                <FileOutput size={13} />
                <span>{t.cvSendArtboardsBackTo}</span>
              </button>
              {onTileBoardInPrintStudio && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  style={{ width: '100%', justifyContent: 'center', color: 'var(--mint-fg)' }}
                  onClick={() => handleExportPdf('single-poster', false, true)}
                  title={t.cvSliceThis2dInfinite}
                >
                  <Printer size={13} />
                  <span>{t.cvTileBoardOntoMulti}</span>
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
