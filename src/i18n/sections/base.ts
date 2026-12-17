export interface BaseDictionary {
  // Brand & Top Header
  appTaglineOffline: string;
  modeOverview: string;
  modeViewer: string;
  modeEdit: string;
  modeForms: string;
  modeRedact: string;
  modeCanvas: string;
  modeLedger: string;
  allFeaturesBtn: string;
  allFeaturesShortcut: string;
  btnOpen: string;
  btnSave: string;
  btnPrint: string;
  btnSign: string;
  btnScan: string;
  btnConvert: string;
  btnInstallApp: string;
  btnUndo: string;
  btnRedo: string;
  btnSearch: string;
  themeLight: string;
  themeDark: string;
  themeSwitchToLight: string;
  themeSwitchToDark: string;
  languageLabel: string;
  sigVerified: string;
  sigModified: string;
  sigInvalid: string;

  // Feature Hub Mega-Menu
  hubTitle: string;
  hubSubtitle: string;
  hubSearchPlaceholder: string;
  hubNoMatches: string;
  hubQuickTip: string;
  hubCatAll: string;
  hubCatReadEdit: string;
  hubCatScanEnhance: string;
  hubCatConvertCreate: string;
  hubCatSecuritySign: string;
  hubCatLayoutPrint: string;
  hubCatAiLedger: string;

  // Feature Hub Cards (title + desc)
  featOverviewTitle: string;
  featOverviewDesc: string;
  featViewerTitle: string;
  featViewerDesc: string;
  featDirectEditTitle: string;
  featDirectEditDesc: string;
  featFormsTitle: string;
  featFormsDesc: string;
  featRedactTitle: string;
  featRedactDesc: string;
  featSearchTitle: string;
  featSearchDesc: string;
  featScanTitle: string;
  featScanDesc: string;
  featOcrTitle: string;
  featOcrDesc: string;
  featUpscaleTitle: string;
  featUpscaleDesc: string;
  featArchivalTitle: string;
  featArchivalDesc: string;
  featConvertTitle: string;
  featConvertDesc: string;
  featMergeTitle: string;
  featMergeDesc: string;
  featCanvasTitle: string;
  featCanvasDesc: string;
  featMeasureTitle: string;
  featMeasureDesc: string;
  featSignVaultTitle: string;
  featSignVaultDesc: string;
  featSecurityTitle: string;
  featSecurityDesc: string;
  featQrTitle: string;
  featQrDesc: string;
  featStampsTitle: string;
  featStampsDesc: string;
  featDiffTitle: string;
  featDiffDesc: string;
  featPrintTitle: string;
  featPrintDesc: string;
  featLayoutTitle: string;
  featLayoutDesc: string;
  featCompressTitle: string;
  featCompressDesc: string;
  featDocAiTitle: string;
  featDocAiDesc: string;
  featStudyTitle: string;
  featStudyDesc: string;
  featLedgerTitle: string;
  featLedgerDesc: string;
  featBatchTitle: string;
  featBatchDesc: string;

  // Viewer Subbar & Controls
  viewerThumbs: string;
  viewerOutlines: string;
  viewerGrid: string;
  viewerSinglePage: string;
  viewerContinuousScroll: string;
  viewerBookSpread: string;
  viewerCover: string;
  viewerBrowse: string;
  viewerEdit: string;
  viewerForms: string;
  viewerRedact: string;
  viewerMeasure: string;
  viewerListen: string;
  viewerHighlight: string;
  viewerNote: string;
  viewerSaveNotes: string;
  viewerExcerpt: string;
  viewerStamps: string;
  viewerFitWidth: string;
  viewerFitPage: string;
  viewerDaylight: string;
  viewerSepia: string;
  viewerNight: string;
  viewerCrispInk: string;
  viewerDuplicatePage: string;
  viewerDeletePage: string;
  viewerPagesHeading: string;

  // Direct Edit & Forms Ribbons
  editAddText: string;
  editAddImage: string;
  editAddBox: string;
  editAddHighlight: string;
  editHintEmpty: string;
  editSelectedCount: string;
  editReset: string;
  editApply: string;
  formsDate: string;
  formsFreeText: string;
  formsAddField: string;
  formsAddArea: string;
  formsAddCheck: string;
  formsAddDrop: string;
  formsAutoFill: string;
  formsProfile: string;
  formsJsonCsvBatch: string;
  formsFlatten: string;
  formsSaveForm: string;

  // Overview Toolbar & Common
  overviewPagesSelected: string;
  overviewSelectAll: string;
  overviewClearSel: string;
  overviewAddBlank: string;
  overviewMerge: string;
  overviewDuplicate: string;
  overviewRotate: string;
  overviewExtract: string;
  overviewDelete: string;
  overviewRunOcr: string;
  overviewToCanvas: string;
  overviewHintText: string;
  thumbBtnView: string;
  thumbPageLabel: string;
  scanBannerSingular: string;
  scanBannerPlural: string;
  scanBannerNoText: string;
  scanBannerAction: string;
  dropHintTitle: string;
  dropHintSub: string;

  // Multi-Tab Document Workspace & Side-by-Side Split View
  tabOpenNew: string;
  tabNewBlank: string;
  tabDuplicate: string;
  tabClose: string;
  splitViewBtn: string;
  splitCloseBtn: string;
  splitSameDoc: string;
  splitSyncScroll: string;
  splitCopyPageLeft: string;
  splitSwapPanes: string;
  splitOpenFile: string;
  featSplitViewTitle: string;
  featSplitViewDesc: string;

  // True Custom .TTF / .OTF Unicode Font Vault
  featFontVaultTitle: string;
  featFontVaultDesc: string;
  fontVaultBtn: string;
  fontVaultTitle: string;
  fontVaultSubtitle: string;
  fontVaultImportBtn: string;
  fontVaultDropHint: string;
  fontVaultAutoUnicode: string;
  fontVaultTesterLabel: string;
  fontVaultBuiltinTag: string;
  fontVaultImportedTag: string;
  fontVaultDefaultEdit: string;
  fontVaultDefaultForms: string;
  fontVaultSetDefaultEdit: string;
  fontVaultSetDefaultForms: string;
  fontVaultStandardGroup: string;
  fontVaultCustomGroup: string;
  fontVaultFormFontLabel: string;

  // Offline OCR Language Pack Manager & Auto-Deskew Pipeline
  ocrTabRecognize: string;
  ocrTabLangPacks: string;
  ocrAutoDeskewLabel: string;
  ocrBakeDeskewLabel: string;
  ocrTrimEdgesLabel: string;
  ocrEnhanceContrastLabel: string;
  ocrManagePacksBtn: string;
  ocrPackBundled: string;
  ocrPackCached: string;
  ocrPackImported: string;
  ocrPackRemote: string;
  ocrPackDownloadBtn: string;
  ocrPackImportBtn: string;
  ocrPackDropHint: string;
  ocrPackSearchPlaceholder: string;
  ocrPackActiveBtn: string;
  ocrPackUseBtn: string;
  ocrSkewStraightened: string;
  ocrSkewLevel: string;

  // PDF Diff Studio v2 (Synced Dual-Scroll, Change Navigator & Exportable Redline PDF)
  diffStudioTitle: string;
  diffStudioSubtitle: string;
  diffModeDualScroll: string;
  diffModeHeatmap: string;
  diffModeCurtain: string;
  diffModeClauses: string;
  diffSyncScroll: string;
  diffShowOverlays: string;
  diffChangeNavigator: string;
  diffPrevChange: string;
  diffNextChange: string;
  diffFilterAll: string;
  diffFilterAdded: string;
  diffFilterRemoved: string;
  diffFilterModified: string;
  diffFilterVisual: string;
  diffSearchPlaceholder: string;
  diffExportRedlinePdf: string;
  diffOpenRedlineTab: string;
  diffExportCsvLog: string;
  diffLayoutAnnotated: string;
  diffLayoutSpread: string;
  diffOnlyChangedPages: string;
  diffSwapAB: string;
  diffPickOpenTab: string;

  // Calm Redesign Workspace, Menus & Inspector
  workspacePages: string;
  workspaceDocument: string;
  btnSettings: string;
  settingsTitle: string;
  settingsAppearance: string;
  settingsLanguage: string;
  settingsResources: string;
  settingsOcrPacks: string;
  viewerSidebar: string;
  viewerRead: string;
  viewerMoreTools: string;
  viewerAnnotate: string;
  viewerViewMenu: string;
  viewerLayoutHeading: string;
  viewerReadingThemeHeading: string;
  viewerHelpersHeading: string;
  viewerPageActionsHeading: string;
  viewerSelectTextLayer: string;
  viewerInspector: string;
  inspectorTypography: string;
  inspectorArrange: string;
  inspectorShapeStyle: string;
  inspectorFieldTab: string;
  inspectorProfileTab: string;
  inspectorBatchTab: string;
  inspectorNoSelection: string;
  ocrCompactLabel: string;

  // Editorial Template & Smart Reflow Studio
  featTemplatesTitle: string;
  featTemplatesDesc: string;
  tabNewFromTemplate: string;
  tplModalTitle: string;
  tplModalSubtitle: string;
  tplTabContent: string;
  tplTabStyle: string;
  tplReflowOpenPdf: string;
  tplImportFile: string;
  tplLoadSample: string;
  tplLoadedSampleToast: string;
  tplModeRawText: string;
  tplModeFields: string;
  tplPastePlaceholder: string;
  tplAddCoverImage: string;
  tplDownloadPdf: string;
  tplReplaceActive: string;
  tplOpenNewTab: string;

  // Pro Prepress & Export Studio (CMYK / sRGB / Grayscale / DPI / Bleed / PDF-X)
  featPrepressExportTitle: string;
  featPrepressExportDesc: string;
  btnSaveOptionsTitle: string;
  exportModalTitle: string;
  exportModalSubtitle: string;
  exportColorSpace: string;
  exportCmykProfile: string;
  exportMaxTac: string;
  exportPureBlackK: string;
  exportDpiHeading: string;
  exportBleedMarks: string;
  exportSoftProof: string;
  exportDownloadBtn: string;
  // Module 3: Magazine & Flyer Layout Upgrade inside Canvas
  canvasPagesTemplates: string;
  canvasPagesTemplatesTitle: string;
  canvasAddPrintPage: string;
  canvasMagazineFlyerStarters: string;
  canvasToggleGuidesTitle: string;
  canvasGuidesBtn: string;
  canvasTabLayers: string;
  canvasTabLayouts: string;
  canvasTabStencils: string;
  canvasNewBoardBtn: string;
  canvasAddPageBtn: string;
  canvasPageGuidesHeading: string;
  canvasImageFrameHeading: string;
  canvasReplacePhotoBtn: string;
  canvasPlacePhotoBtn: string;
  canvasTypographyHeading: string;
  canvasDropCapLabel: string;
  canvasLinkedFlowHeading: string;
  canvasTextWrapLabel: string;
  canvasExportHeading: string;
  canvasVectorMode: string;
  canvasRasterMode: string;
  canvasIncludeBleedLabel: string;
  canvasSendPrepressBtn: string;
  canvasSnapBtn: string;
  canvasToggleSnapTitle: string;
  canvasSnapOptionsTitle: string;
  canvasSnapTargetsHeading: string;
  canvasSnapMasterLabel: string;
  canvasSnapGuidesOpt: string;
  canvasSnapLayersOpt: string;
  canvasSnapBaselineOpt: string;
  canvasSnapDotGridOpt: string;
  canvasSnapAltHint: string;
  settingsLicenses: string;
  licensesModalSubtitle: string;
  ocrSelfHostSummary: string;
  ocrAllowCdnFallback: string;
}

export const baseEn: BaseDictionary = {
  appTaglineOffline: 'Offline Ready',
  modeOverview: 'Overview',
  modeViewer: 'Viewer',
  modeEdit: 'Edit',
  modeForms: 'Forms',
  modeRedact: 'Redact',
  modeCanvas: 'Canvas',
  modeLedger: 'Ledger',
  allFeaturesBtn: 'All Tools',
  allFeaturesShortcut: 'Ctrl+K',
  btnOpen: 'Open',
  btnSave: 'Save PDF',
  btnPrint: 'Print',
  btnSign: 'Sign',
  btnScan: 'Scan',
  btnConvert: 'Convert',
  btnInstallApp: 'Install App',
  btnUndo: 'Undo (Ctrl+Z)',
  btnRedo: 'Redo (Ctrl+Y)',
  btnSearch: 'Find in Document (Ctrl+F)',
  themeLight: 'Light',
  themeDark: 'Dark',
  themeSwitchToLight: 'Switch to Soft Pastel Light theme',
  themeSwitchToDark: 'Switch to Soft Pastel Dark theme',
  languageLabel: 'Language',
  sigVerified: 'Verified',
  sigModified: 'Modified',
  sigInvalid: 'Sig Invalid',

  hubTitle: 'All pullMyDesk Tools',
  hubSubtitle: '100% on-device · private · offline',
  hubSearchPlaceholder: 'Search any tool, format, or action (e.g. OCR, Sign, Print, Invoice, QR)…',
  hubNoMatches: 'No tools match your search. Try another keyword.',
  hubQuickTip: 'Tip: Press Ctrl+K anytime to open this feature hub',
  hubCatAll: 'All',
  hubCatReadEdit: 'Read & Edit',
  hubCatScanEnhance: 'Scan & OCR',
  hubCatConvertCreate: 'Convert & Canvas',
  hubCatSecuritySign: 'Sign & Security',
  hubCatLayoutPrint: 'Layout & Print',
  hubCatAiLedger: 'AI, Study & Ledger',

  featOverviewTitle: 'Page Overview Grid',
  featOverviewDesc: 'Reorder, rotate, duplicate, extract & delete pages',
  featViewerTitle: 'PDF Reader & Book Spread',
  featViewerDesc: 'Continuous scroll, 2-page spread, thumbnails & outlines',
  featDirectEditTitle: 'Direct Text & Element Editor',
  featDirectEditDesc: 'Edit paragraphs, undo stack, multi-select align & snap',
  featFormsTitle: 'Forms, Fill & Sign + CSV Batch',
  featFormsDesc: 'Quick ✓/✕/Date stamps, Autofill Profile & JSON/CSV merge',
  featRedactTitle: 'True Forensic Redaction',
  featRedactDesc: 'Permanently scrub sensitive text & pixels from PDF',
  featSearchTitle: 'Find Across All Pages',
  featSearchDesc: 'Instant full-text search with highlights (Ctrl+F)',
  featScanTitle: 'Smartphone Document Scanner',
  featScanDesc: '4-corner dewarp, Crisp B&W, ID Card A4 & Book Split',
  featOcrTitle: 'Local WASM OCR Studio',
  featOcrDesc: 'Offline text recognition for scanned PDFs & images',
  featUpscaleTitle: 'Super-Res Upscaler (2×–4×)',
  featUpscaleDesc: 'Sharpen blurry scans, diagrams & photos locally',
  featArchivalTitle: 'Attachments, Fonts & Deskew',
  featArchivalDesc: 'ZUGFeRD XML, metadata audit & auto-straighten scans',
  featConvertTitle: 'Two-Way Local Converter',
  featConvertDesc: 'PDF ↔ Word, PowerPoint, Excel, Images, MD & HTML',
  featMergeTitle: 'Merge / Append Files',
  featMergeDesc: 'Insert PDFs, Word, PPTX, Excel or photos into document',
  featCanvasTitle: '2D Infinite Sketch Canvas',
  featCanvasDesc: 'Artboards, multi-select, grouping, stylus & connectors',
  featMeasureTitle: 'Blueprint Measure & Takeoff',
  featMeasureDesc: 'Calibrated scale ruler, area, angle & Excel takeoff',
  featSignVaultTitle: 'Signature & Stamp Vault',
  featSignVaultDesc: 'Draw, type or upload signatures with encrypted backup',
  featSecurityTitle: 'Security, Passwords & X.509',
  featSecurityDesc: 'Encrypt, unlock, PKCS#7 sign & ASN.1 RSA verification',
  featQrTitle: 'Vector QR Code Stamper',
  featQrDesc: 'Stamp razor-sharp URL, Doc ID, Wi-Fi or vCard QR',
  featStampsTitle: 'Dynamic Business Stamps',
  featStampsDesc: 'APPROVED, PAID, CONFIDENTIAL with live date & name',
  featDiffTitle: 'Compare Two PDFs (Diff)',
  featDiffDesc: 'Visual pixel heatmap & clause-by-clause text redline',
  featPrintTitle: 'Print, Booklet & Poster',
  featPrintDesc: 'Print dialog, N-Up notes, saddle-stitch booklet & poster',
  featLayoutTitle: 'Split, Bates, Watermark & Crop',
  featLayoutDesc: 'Burst PDFs, legal Bates numbering & auto-trim margins',
  featCompressTitle: 'Smart PDF Compress',
  featCompressDesc: 'Space analyzer, DPI downsampler & visual compare',
  featDocAiTitle: 'Document Brief & Invoice AI',
  featDocAiDesc: 'Offline summary, citation Q&A & invoice → CSV/XLSX',
  featStudyTitle: 'Audiobook TTS & Anki Study',
  featStudyDesc: 'Read-aloud highlights, Markdown notes & Anki .TSV deck',
  featLedgerTitle: 'CSV Bookkeeping & HR Ledger',
  featLedgerDesc: '8 Country Packs, Cari Ekstre, Bank Reconcile & Pay Stubs',
  featBatchTitle: 'Batch Multi-PDF .ZIP Studio',
  featBatchDesc: 'Bulk compress, OCR, sanitize metadata or merge to .ZIP',

  viewerThumbs: 'Thumbs',
  viewerOutlines: 'Outlines',
  viewerGrid: 'Grid',
  viewerSinglePage: 'Single Page View',
  viewerContinuousScroll: 'Continuous Vertical Scroll',
  viewerBookSpread: 'Two-Page Book Spread',
  viewerCover: 'Cover',
  viewerBrowse: 'Browse',
  viewerEdit: 'Edit',
  viewerForms: 'Forms',
  viewerRedact: 'Redact',
  viewerMeasure: 'Measure',
  viewerListen: 'Listen',
  viewerHighlight: 'Highlight',
  viewerNote: 'Note',
  viewerSaveNotes: 'Save Notes',
  viewerExcerpt: 'Excerpt',
  viewerStamps: 'Stamps',
  viewerFitWidth: 'Fit Width',
  viewerFitPage: 'Fit Page',
  viewerDaylight: 'Daylight',
  viewerSepia: 'Sepia Paper',
  viewerNight: 'Night Dark',
  viewerCrispInk: 'Crisp Ink',
  viewerDuplicatePage: 'Duplicate current page',
  viewerDeletePage: 'Delete current page',
  viewerPagesHeading: 'Pages',

  editAddText: '+ Text',
  editAddImage: '+ Image',
  editAddBox: '+ Box',
  editAddHighlight: '+ Highlight',
  editHintEmpty: 'Click or drag marquee to multi-select (Shift+Click) · Double-click text to edit · Ctrl+Z Undo',
  editSelectedCount: 'selected',
  editReset: 'Reset',
  editApply: 'Apply Edits',
  formsDate: 'Date',
  formsFreeText: 'Ab',
  formsAddField: '+ Field',
  formsAddArea: '+ Area',
  formsAddCheck: '+ Check',
  formsAddDrop: '+ Drop',
  formsAutoFill: 'Auto-Fill',
  formsProfile: 'Profile',
  formsJsonCsvBatch: 'JSON / CSV Batch',
  formsFlatten: 'Flatten',
  formsSaveForm: 'Save Form',

  overviewPagesSelected: 'selected',
  overviewSelectAll: 'Select All',
  overviewClearSel: 'Clear',
  overviewAddBlank: 'Blank Page',
  overviewMerge: 'Merge / Append',
  overviewDuplicate: 'Duplicate',
  overviewRotate: 'Rotate',
  overviewExtract: 'Extract',
  overviewDelete: 'Delete',
  overviewRunOcr: 'Run OCR',
  overviewToCanvas: 'Send to Canvas',
  overviewHintText:
    'Click thumbnails to select · Drag cards to reorder · Double-click any page to open in Viewer',
  thumbBtnView: 'View',
  thumbPageLabel: 'Page',
  scanBannerSingular: 'scanned page',
  scanBannerPlural: 'scanned pages',
  scanBannerNoText: 'detected with no selectable text.',
  scanBannerAction: 'Recognize Text (OCR)',
  dropHintTitle: 'Drop PDF, Word, Excel, PowerPoint or Image anywhere',
  dropHintSub: '100% local processing — files never leave your device',

  tabOpenNew: 'Open in New Tab',
  tabNewBlank: 'Blank PDF',
  tabDuplicate: 'Duplicate Tab',
  tabClose: 'Close Tab',
  splitViewBtn: 'Split View',
  splitCloseBtn: 'Close Split',
  splitSameDoc: 'Same Document (Independent Page)',
  splitSyncScroll: 'Sync Pages',
  splitCopyPageLeft: 'Copy Page → Left',
  splitSwapPanes: 'Swap',
  splitOpenFile: 'Open PDF…',
  featSplitViewTitle: 'Side-by-Side Split View & Tabs',
  featSplitViewDesc: 'View two PDFs or two pages side-by-side with sync & cross-tab page copy',

  featFontVaultTitle: 'Unicode Font Vault (.TTF / .OTF)',
  featFontVaultDesc: 'Embed real .TTF/.OTF fonts for Turkish, German, Cyrillic, Greek & custom brands',
  fontVaultBtn: 'Fonts',
  fontVaultTitle: 'Unicode Font Vault (.TTF / .OTF)',
  fontVaultSubtitle: 'True searchable vector CIDFont embedding for Direct Edit, AcroForms & CSV Batch — 100% offline',
  fontVaultImportBtn: 'Import .TTF / .OTF',
  fontVaultDropHint: 'Drop .ttf or .otf font files here to store permanently in this browser',
  fontVaultAutoUnicode: 'Auto-embed Unicode vault font whenever non-WinAnsi characters (ğ, ş, ı, İ, ₺, Ω, Ж) are typed',
  fontVaultTesterLabel: 'Live Preview Text',
  fontVaultBuiltinTag: 'Built-in Offline',
  fontVaultImportedTag: 'Imported',
  fontVaultDefaultEdit: 'Edit Default',
  fontVaultDefaultForms: 'Forms Default',
  fontVaultSetDefaultEdit: 'Use for Edit',
  fontVaultSetDefaultForms: 'Use for Forms',
  fontVaultStandardGroup: 'PDF Standard 14 (WinAnsi)',
  fontVaultCustomGroup: 'Unicode Font Vault (.TTF / .OTF)',
  fontVaultFormFontLabel: 'Form Font',

  ocrTabRecognize: 'Recognize & Auto-Deskew',
  ocrTabLangPacks: 'Offline Language Packs',
  ocrAutoDeskewLabel: 'Auto-Deskew Scans (±15°)',
  ocrBakeDeskewLabel: 'Save Straightened Scan to PDF',
  ocrTrimEdgesLabel: 'Trim Rotated Edges',
  ocrEnhanceContrastLabel: 'Enhance Contrast',
  ocrManagePacksBtn: 'Manage Packs',
  ocrPackBundled: 'Bundled Offline',
  ocrPackCached: 'Cached Offline',
  ocrPackImported: 'Imported',
  ocrPackRemote: 'Downloadable',
  ocrPackDownloadBtn: 'Download Offline',
  ocrPackImportBtn: 'Import .traineddata',
  ocrPackDropHint: 'Drop local .traineddata or .traineddata.gz models here for 100% air-gapped offline OCR',
  ocrPackSearchPlaceholder: 'Filter languages (e.g. Turkish, German, French, Cyrillic, Arabic)…',
  ocrPackActiveBtn: 'Selected',
  ocrPackUseBtn: 'Select',
  ocrSkewStraightened: 'Straightened',
  ocrSkewLevel: 'Level 0.0°',

  diffStudioTitle: 'PDF Diff Studio v2 — Synced Redline & Change Navigator',
  diffStudioSubtitle: 'Synced dual-scroll · interactive change navigator · exportable annotated Redline PDF',
  diffModeDualScroll: 'Synced Dual-Scroll',
  diffModeHeatmap: '3-Up Heatmap',
  diffModeCurtain: 'Curtain Wipe',
  diffModeClauses: 'Clause Redline',
  diffSyncScroll: 'Sync Scroll',
  diffShowOverlays: 'Highlights',
  diffChangeNavigator: 'Change Navigator',
  diffPrevChange: 'Prev',
  diffNextChange: 'Next',
  diffFilterAll: 'All',
  diffFilterAdded: 'Added',
  diffFilterRemoved: 'Removed',
  diffFilterModified: 'Modified',
  diffFilterVisual: 'Visual',
  diffSearchPlaceholder: 'Filter changes (#3, clause, amount)…',
  diffExportRedlinePdf: 'Export Redline .PDF',
  diffOpenRedlineTab: 'Open in Tab',
  diffExportCsvLog: '.CSV Log',
  diffLayoutAnnotated: 'Annotated Revised PDF',
  diffLayoutSpread: 'Side-by-Side Spread PDF',
  diffOnlyChangedPages: 'Changed pages only',
  diffSwapAB: 'Swap A/B',
  diffPickOpenTab: 'Pick open tab…',

  workspacePages: 'Pages',
  workspaceDocument: 'Document',
  btnSettings: 'Settings',
  settingsTitle: 'Workspace Settings',
  settingsAppearance: 'Appearance',
  settingsLanguage: 'Language',
  settingsResources: 'Offline Resources',
  settingsOcrPacks: 'Offline OCR Packs',
  viewerSidebar: 'Sidebar',
  viewerRead: 'Read',
  viewerMoreTools: 'More',
  viewerAnnotate: 'Annotate',
  viewerViewMenu: 'View',
  viewerLayoutHeading: 'Page Layout',
  viewerReadingThemeHeading: 'Eye-Comfort Filter',
  viewerHelpersHeading: 'Reading Helpers',
  viewerPageActionsHeading: 'Current Page',
  viewerSelectTextLayer: 'Selectable Text Overlay',
  viewerInspector: 'Inspector',
  inspectorTypography: 'Typography',
  inspectorArrange: 'Arrange & Align',
  inspectorShapeStyle: 'Shape Style',
  inspectorFieldTab: 'Field & Font',
  inspectorProfileTab: 'Profile',
  inspectorBatchTab: 'JSON / CSV',
  inspectorNoSelection: 'Select any element on the page to inspect and style its properties.',
  ocrCompactLabel: 'OCR',

  featTemplatesTitle: 'Templates & Text Reflow',
  featTemplatesDesc: 'Academic IEEE/APA, Op-Ed, 3-Col News, Magazine & Flyer — new or restyle text',
  tabNewFromTemplate: 'New from Editorial Template / Restyle Text',
  tplModalTitle: 'Editorial Templates & Smart Reflow',
  tplModalSubtitle: 'Create from scratch or reflow existing text, Markdown, DOCX, or open PDF into crisp vector layouts',
  tplTabContent: 'Content',
  tplTabStyle: 'Layout & Style',
  tplReflowOpenPdf: 'Reflow Open PDF',
  tplImportFile: 'Import File',
  tplLoadSample: 'Sample',
  tplLoadedSampleToast: 'Loaded starter sample for this template',
  tplModeRawText: 'Text / MD',
  tplModeFields: 'Fields',
  tplPastePlaceholder: 'Paste plain text, an essay, research draft, or Markdown here to automatically typeset it into the selected template…',
  tplAddCoverImage: 'Add Cover Photo',
  tplDownloadPdf: 'Download .PDF',
  tplReplaceActive: 'Replace Active',
  tplOpenNewTab: 'Open in New Tab',

  featPrepressExportTitle: 'Export & Prepress (CMYK / DPI)',
  featPrepressExportDesc: 'CMYK offset press, sRGB digital, Grayscale, 72–600 DPI, bleed, crop marks & PDF/X',
  btnSaveOptionsTitle: 'Export Options — CMYK, RGB, Grayscale, DPI, Bleed & Crop Marks',
  exportModalTitle: 'Export & Prepress Studio',
  exportModalSubtitle: 'CMYK offset separation · sRGB digital · Grayscale · custom DPI, bleed, marks & soft-proof plates',
  exportColorSpace: 'Color Space',
  exportCmykProfile: 'Offset Press Profile',
  exportMaxTac: 'Total Ink Limit (TAC)',
  exportPureBlackK: 'Keep black & gray text Pure 100% K',
  exportDpiHeading: 'Resolution & Compression',
  exportBleedMarks: 'Bleed, Marks & Standard',
  exportSoftProof: 'Proof',
  exportDownloadBtn: 'Export .PDF',
  canvasPagesTemplates: 'Pages & Templates',
  canvasPagesTemplatesTitle: 'Add print page artboards (A4, A5, Spread, Tri-Fold) or magazine/flyer starters',
  canvasAddPrintPage: 'ADD PRINT PAGE',
  canvasMagazineFlyerStarters: 'MAGAZINE & FLYER STARTERS',
  canvasToggleGuidesTitle: 'Toggle bleed, margin, column & baseline guides (W)',
  canvasGuidesBtn: 'Guides',
  canvasTabLayers: 'Layers',
  canvasTabLayouts: 'Layouts',
  canvasTabStencils: 'Stencils',
  canvasNewBoardBtn: 'New Board',
  canvasAddPageBtn: 'Add Page',
  canvasPageGuidesHeading: 'PAGE & LAYOUT GUIDES',
  canvasImageFrameHeading: 'IMAGE CROP & MASK',
  canvasReplacePhotoBtn: 'Replace Photo…',
  canvasPlacePhotoBtn: 'Place Photo…',
  canvasTypographyHeading: 'EDITORIAL TYPOGRAPHY',
  canvasDropCapLabel: 'Drop Cap',
  canvasLinkedFlowHeading: 'LINKED STORY FLOW',
  canvasTextWrapLabel: 'WRAP TEXT AROUND FRAME',
  canvasExportHeading: 'EXPORT PUBLICATION',
  canvasVectorMode: 'Vector',
  canvasRasterMode: 'Raster',
  canvasIncludeBleedLabel: 'Include artboard bleed & TrimBox',
  canvasSendPrepressBtn: 'Prepress / CMYK Export…',
  canvasSnapBtn: 'Snap',
  canvasToggleSnapTitle: 'Toggle magnetic snap ON/OFF (S) · Hold Alt while dragging to bypass',
  canvasSnapOptionsTitle: 'Magnetic snap target options',
  canvasSnapTargetsHeading: 'MAGNETIC SNAP TARGETS',
  canvasSnapMasterLabel: 'Magnetic Snap Active (S)',
  canvasSnapGuidesOpt: 'Columns, margins, spine & bleed',
  canvasSnapLayersOpt: 'Layers, centers & cross-edges',
  canvasSnapBaselineOpt: 'Baseline grid lines',
  canvasSnapDotGridOpt: 'Canvas dot-grid (24 pt)',
  canvasSnapAltHint: 'Hold Alt while dragging, resizing or drawing to bypass snap.',
  settingsLicenses: 'Open-Source Notices',
  licensesModalSubtitle: 'Commercial-ready third-party software, fonts & offline OCR model licenses',
  ocrSelfHostSummary: 'Pack host URL',
  ocrAllowCdnFallback: 'Allow optional public jsDelivr CDN fallback when a pack is not self-hosted',
};

export const baseTr: BaseDictionary = {
  appTaglineOffline: 'Çevrimdışı Hazır',
  modeOverview: 'Genel Bakış',
  modeViewer: 'Görüntüleyici',
  modeEdit: 'Düzenle',
  modeForms: 'Formlar',
  modeRedact: 'Karart',
  modeCanvas: 'Tuval',
  modeLedger: 'Muhasebe',
  allFeaturesBtn: 'Tüm Araçlar',
  allFeaturesShortcut: 'Ctrl+K',
  btnOpen: 'Aç',
  btnSave: 'PDF Kaydet',
  btnPrint: 'Yazdır',
  btnSign: 'İmzala',
  btnScan: 'Tara',
  btnConvert: 'Dönüştür',
  btnInstallApp: 'Uygulamayı Yükle',
  btnUndo: 'Geri Al (Ctrl+Z)',
  btnRedo: 'Yinele (Ctrl+Y)',
  btnSearch: 'Belgede Ara (Ctrl+F)',
  themeLight: 'Açık',
  themeDark: 'Koyu',
  themeSwitchToLight: 'Yumuşak Pastel Açık temaya geç',
  themeSwitchToDark: 'Yumuşak Pastel Koyu temaya geç',
  languageLabel: 'Dil',
  sigVerified: 'Doğrulandı',
  sigModified: 'Değiştirildi',
  sigInvalid: 'Geçersiz İmza',

  hubTitle: 'Tüm pullMyDesk Araçları',
  hubSubtitle: '%100 cihaz üzerinde · gizli · çevrimdışı',
  hubSearchPlaceholder: 'Araç, biçim veya işlem ara (örn. OCR, İmza, Yazdır, Fatura, QR)…',
  hubNoMatches: 'Aramanızla eşleşen araç bulunamadı. Başka bir anahtar kelime deneyin.',
  hubQuickTip: 'İpucu: Bu menüyü istediğiniz zaman açmak için Ctrl+K tuşlarına basın',
  hubCatAll: 'Tümü',
  hubCatReadEdit: 'Okuma ve Düzenleme',
  hubCatScanEnhance: 'Tarama ve OCR',
  hubCatConvertCreate: 'Dönüştür ve Tuval',
  hubCatSecuritySign: 'İmza ve Güvenlik',
  hubCatLayoutPrint: 'Düzen ve Yazdırma',
  hubCatAiLedger: 'Yapay Zeka ve Muhasebe',

  featOverviewTitle: 'Sayfa Genel Bakış Izgarası',
  featOverviewDesc: 'Sayfaları sıralayın, döndürün, çoğaltın, ayırın ve silin',
  featViewerTitle: 'PDF Okuyucu ve Kitap Görünümü',
  featViewerDesc: 'Sürekli kaydırma, çift sayfa kitap görünümü ve küçük resimler',
  featDirectEditTitle: 'Doğrudan Metin ve Öğe Düzenleyici',
  featDirectEditDesc: 'Paragrafları düzenleyin, geri alın, çoklu seçip hizalayın',
  featFormsTitle: 'Formlar, Doldur & İmzala + CSV Toplu',
  featFormsDesc: 'Hızlı ✓/✕/Tarih damgaları, Profil Otomatik Doldurma ve CSV',
  featRedactTitle: 'Kalıcı Adli Karartma (Redaksiyon)',
  featRedactDesc: 'Hassas metin ve pikselleri PDF dosyasından kalıcı silin',
  featSearchTitle: 'Tüm Sayfalarda Ara',
  featSearchDesc: 'Vurgulu ve hızlı tam metin arama (Ctrl+F)',
  featScanTitle: 'Akıllı Telefon Belge Tarayıcı',
  featScanDesc: '4 köşe düzeltme, Net S&B, Kimlik A4 ve Kitap Bölme',
  featOcrTitle: 'Yerel WASM OCR Stüdyosu',
  featOcrDesc: 'Taranmış PDF ve görseller için çevrimdışı metin tanıma',
  featUpscaleTitle: 'Süper Çözünürlük Yükseltici (2×–4×)',
  featUpscaleDesc: 'Bulanık taramaları, şemaları ve fotoğrafları netleştirin',
  featArchivalTitle: 'Ekler, Yazı Tipleri ve Eğrilik Düzeltme',
  featArchivalDesc: 'ZUGFeRD XML, üstveri denetimi ve otomatik hizalama',
  featConvertTitle: 'Çift Yönlü Yerel Dönüştürücü',
  featConvertDesc: 'PDF ↔ Word, PowerPoint, Excel, Görseller, MD ve HTML',
  featMergeTitle: 'Dosya Birleştir / Ekle',
  featMergeDesc: 'PDF, Word, PPTX, Excel veya fotoğrafları belgeye ekleyin',
  featCanvasTitle: '2D Sonsuz Çizim Tuvali',
  featCanvasDesc: 'Çalışma yüzeyleri, çoklu seçim, gruplama ve akıllı oklar',
  featMeasureTitle: 'Mimari Plan Ölçüm ve Metraj',
  featMeasureDesc: 'Ölçekli cetvel, alan, açı ve Excel metraj dışa aktarımı',
  featSignVaultTitle: 'İmza ve Mühür Kasası',
  featSignVaultDesc: 'Çizim, yazı veya fotoğraftan imza ve şifreli yedekleme',
  featSecurityTitle: 'Güvenlik, Şifre ve X.509 İmza',
  featSecurityDesc: 'Şifreleme, kilit açma, PKCS#7 imza ve ASN.1 RSA doğrulama',
  featQrTitle: 'Vektör QR Kod Damgalayıcı',
  featQrDesc: 'Net URL, Belge Kimliği, Wi-Fi veya vCard QR kodu ekleyin',
  featStampsTitle: 'Dinamik İş Damgaları',
  featStampsDesc: 'ONAYLANDI, ÖDENDİ, GİZLİ gibi tarihli kaşeler basın',
  featDiffTitle: 'İki PDF Karşılaştır (Fark)',
  featDiffDesc: 'Görsel piksel fark haritası ve madde bazlı metin karşılaştırma',
  featPrintTitle: 'Yazdır, Kitapçık ve Poster',
  featPrintDesc: 'Yazdırma penceresi, çoklu sayfa, kitapçık ve poster bölme',
  featLayoutTitle: 'Bölme, Bates, Filigran ve Kırpma',
  featLayoutDesc: 'Sayfa ayırma, Bates numaralandırma ve otomatik kenar kırpma',
  featCompressTitle: 'Akıllı PDF Sıkıştırma',
  featCompressDesc: 'Alan analizi, DPI optimizasyonu ve yan yana önizleme',
  featDocAiTitle: 'Belge Özeti ve Fatura Yapay Zekası',
  featDocAiDesc: 'Çevrimdışı özet, kaynaklı Soru-Cevap ve Fatura → CSV/XLSX',
  featStudyTitle: 'Sesli Okuma (TTS) ve Anki Çalışma',
  featStudyDesc: 'Sesli dinleme, vurgular, Markdown notları ve Anki .TSV destesi',
  featLedgerTitle: 'CSV Muhasebe ve İK Bordro Stüdyosu',
  featLedgerDesc: '8 Ülke Paketi, Cari Ekstre, Banka Mutabakatı ve Bordro',
  featBatchTitle: 'Toplu Çoklu PDF .ZIP Stüdyosu',
  featBatchDesc: 'Toplu sıkıştırma, OCR, üstveri temizleme veya .ZIP birleştirme',

  viewerThumbs: 'Küçük Resim',
  viewerOutlines: 'İçindekiler',
  viewerGrid: 'Izgara',
  viewerSinglePage: 'Tek Sayfa Görünümü',
  viewerContinuousScroll: 'Sürekli Dikey Kaydırma',
  viewerBookSpread: 'Çift Sayfa Kitap Görünümü',
  viewerCover: 'Kapak',
  viewerBrowse: 'Gözat',
  viewerEdit: 'Düzenle',
  viewerForms: 'Formlar',
  viewerRedact: 'Karart',
  viewerMeasure: 'Ölç',
  viewerListen: 'Dinle',
  viewerHighlight: 'Vurgula',
  viewerNote: 'Not',
  viewerSaveNotes: 'Notları Kaydet',
  viewerExcerpt: 'Alıntı',
  viewerStamps: 'Damga',
  viewerFitWidth: 'Genişliğe Sığdır',
  viewerFitPage: 'Sayfaya Sığdır',
  viewerDaylight: 'Gündüz',
  viewerSepia: 'Sepya Kağıt',
  viewerNight: 'Gece Modu',
  viewerCrispInk: 'Net Mürekkep',
  viewerDuplicatePage: 'Geçerli sayfayı çoğalt',
  viewerDeletePage: 'Geçerli sayfayı sil',
  viewerPagesHeading: 'Sayfalar',

  editAddText: '+ Metin',
  editAddImage: '+ Görsel',
  editAddBox: '+ Kutu',
  editAddHighlight: '+ Vurgu',
  editHintEmpty: 'Çoklu seçim için sürükleyin (Shift+Tık) · Yazmak için metne çift tıklayın · Ctrl+Z Geri Al',
  editSelectedCount: 'seçili',
  editReset: 'Sıfırla',
  editApply: 'Uygula',
  formsDate: 'Tarih',
  formsFreeText: 'Ab',
  formsAddField: '+ Alan',
  formsAddArea: '+ Çoklu Satır',
  formsAddCheck: '+ Onay Kutusu',
  formsAddDrop: '+ Açılır Liste',
  formsAutoFill: 'Otomatik Doldur',
  formsProfile: 'Profil',
  formsJsonCsvBatch: 'JSON / CSV Toplu',
  formsFlatten: 'Düzleştir',
  formsSaveForm: 'Formu Kaydet',

  overviewPagesSelected: 'seçili',
  overviewSelectAll: 'Tümünü Seç',
  overviewClearSel: 'Temizle',
  overviewAddBlank: 'Boş Sayfa',
  overviewMerge: 'Birleştir / Ekle',
  overviewDuplicate: 'Çoğalt',
  overviewRotate: 'Döndür',
  overviewExtract: 'Ayıkla',
  overviewDelete: 'Sil',
  overviewRunOcr: 'OCR Çalıştır',
  overviewToCanvas: 'Tuvale Gönder',
  overviewHintText:
    'Seçmek için kartlara tıklayın · Sıralamak için sürükleyin · Açmak için çift tıklayın',
  thumbBtnView: 'Aç',
  thumbPageLabel: 'Sayfa',
  scanBannerSingular: 'taranmış sayfa',
  scanBannerPlural: 'taranmış sayfa',
  scanBannerNoText: 'seçilebilir metin olmadan algılandı.',
  scanBannerAction: 'Metni Tanı (OCR)',
  dropHintTitle: 'PDF, Word, Excel, PowerPoint veya Görseli buraya bırakın',
  dropHintSub: '%100 yerel işleme — dosyalarınız asla cihazınızdan çıkmaz',

  tabOpenNew: 'Yeni Sekmede Aç',
  tabNewBlank: 'Boş PDF',
  tabDuplicate: 'Sekmeyi Çoğalt',
  tabClose: 'Sekmeyi Kapat',
  splitViewBtn: 'Bölünmüş Görünüm',
  splitCloseBtn: 'Bölmeyi Kapat',
  splitSameDoc: 'Aynı Belge (Bağımsız Sayfa)',
  splitSyncScroll: 'Sayfaları Eşitle',
  splitCopyPageLeft: 'Sayfayı Sola Aktar',
  splitSwapPanes: 'Değiştir',
  splitOpenFile: 'PDF Aç…',
  featSplitViewTitle: 'Yan Yana Bölünmüş Görünüm ve Sekmeler',
  featSplitViewDesc: 'İki PDF veya iki sayfayı yan yana açın, eşitleyin ve sayfa aktarın',

  featFontVaultTitle: 'Unicode Yazı Tipi Kasası (.TTF / .OTF)',
  featFontVaultDesc: 'Türkçe (ğ, ş, ı, İ), Almanca, Kiril, Yunanca ve özel kurumsal fontları vektör gömün',
  fontVaultBtn: 'Fontlar',
  fontVaultTitle: 'Unicode Yazı Tipi Kasası (.TTF / .OTF)',
  fontVaultSubtitle: 'Doğrudan Düzenleme, Formlar ve CSV Toplu Doldurma için gerçek aranabilir vektör gömme — %100 çevrimdışı',
  fontVaultImportBtn: '.TTF / .OTF İçe Aktar',
  fontVaultDropHint: 'Cihazınızda kalıcı olarak saklamak için .ttf veya .otf yazı tipi dosyalarını buraya bırakın',
  fontVaultAutoUnicode: 'Türkçe veya özel Unicode karakterler (ğ, ş, ı, İ, ₺, Ω, Ж) yazıldığında otomatik vektör Unicode fontu göm',
  fontVaultTesterLabel: 'Canlı Önizleme Metni',
  fontVaultBuiltinTag: 'Dahili Çevrimdışı',
  fontVaultImportedTag: 'İçe Aktarıldı',
  fontVaultDefaultEdit: 'Düzenleme Varsayılanı',
  fontVaultDefaultForms: 'Form Varsayılanı',
  fontVaultSetDefaultEdit: 'Düzenlemede Kullan',
  fontVaultSetDefaultForms: 'Formlarda Kullan',
  fontVaultStandardGroup: 'PDF Standart 14 (WinAnsi)',
  fontVaultCustomGroup: 'Unicode Font Kasası (.TTF / .OTF)',
  fontVaultFormFontLabel: 'Form Fontu',

  ocrTabRecognize: 'Metin Tanıma ve Eğrilik Düzeltme',
  ocrTabLangPacks: 'Çevrimdışı Dil Paketleri',
  ocrAutoDeskewLabel: 'Otomatik Düzelt (±15°)',
  ocrBakeDeskewLabel: 'Düzeltilmiş Taramayı PDF’e Kaydet',
  ocrTrimEdgesLabel: 'Kenarları Kırp',
  ocrEnhanceContrastLabel: 'Kontrastı Artır',
  ocrManagePacksBtn: 'Paketleri Yönet',
  ocrPackBundled: 'Dahili Çevrimdışı',
  ocrPackCached: 'Önbellekte Hazır',
  ocrPackImported: 'İçe Aktarıldı',
  ocrPackRemote: 'İndirilebilir',
  ocrPackDownloadBtn: 'Çevrimdışı İndir',
  ocrPackImportBtn: '.traineddata İçe Aktar',
  ocrPackDropHint: 'İnternetsiz kullanım için yerel .traineddata veya .traineddata.gz modellerini buraya bırakın',
  ocrPackSearchPlaceholder: 'Dil ara (örn. Türkçe, Almanca, Fransızca, Kiril, Arapça)…',
  ocrPackActiveBtn: 'Seçili',
  ocrPackUseBtn: 'Seç',
  ocrSkewStraightened: 'Düzeltildi',
  ocrSkewLevel: 'Düz 0.0°',

  diffStudioTitle: 'PDF Fark Stüdyosu v2 — Eşzamanlı Karşılaştırma ve Değişiklik Gezgini',
  diffStudioSubtitle: 'Eşzamanlı çift kaydırma · etkileşimli değişiklik gezgini · dışa aktarılabilir Redline PDF',
  diffModeDualScroll: 'Eşzamanlı Çift Kaydırma',
  diffModeHeatmap: '3’lü Isı Haritası',
  diffModeCurtain: 'Perde Karşılaştırma',
  diffModeClauses: 'Madde Farkları',
  diffSyncScroll: 'Kaydırmayı Eşitle',
  diffShowOverlays: 'Vurgular',
  diffChangeNavigator: 'Değişiklik Gezgini',
  diffPrevChange: 'Önceki',
  diffNextChange: 'Sonraki',
  diffFilterAll: 'Tümü',
  diffFilterAdded: 'Eklenen',
  diffFilterRemoved: 'Silinen',
  diffFilterModified: 'Değiştirilen',
  diffFilterVisual: 'Görsel',
  diffSearchPlaceholder: 'Değişiklik ara (#3, madde, tutar)…',
  diffExportRedlinePdf: 'Redline .PDF İndir',
  diffOpenRedlineTab: 'Sekmede Aç',
  diffExportCsvLog: '.CSV Rapor',
  diffLayoutAnnotated: 'İşaretli Revize PDF',
  diffLayoutSpread: 'Yan Yana Yayılım PDF',
  diffOnlyChangedPages: 'Yalnızca değişen sayfalar',
  diffSwapAB: 'A/B Değiştir',
  diffPickOpenTab: 'Açık sekme seç…',

  workspacePages: 'Sayfalar',
  workspaceDocument: 'Belge',
  btnSettings: 'Ayarlar',
  settingsTitle: 'Çalışma Alanı Ayarları',
  settingsAppearance: 'Görünüm',
  settingsLanguage: 'Dil',
  settingsResources: 'Çevrimdışı Kaynaklar',
  settingsOcrPacks: 'Çevrimdışı OCR Paketleri',
  viewerSidebar: 'Kenar Çubuğu',
  viewerRead: 'Oku',
  viewerMoreTools: 'Diğer',
  viewerAnnotate: 'İşaretle',
  viewerViewMenu: 'Görünüm',
  viewerLayoutHeading: 'Sayfa Düzeni',
  viewerReadingThemeHeading: 'Göz Konforu Filtresi',
  viewerHelpersHeading: 'Okuma Yardımcıları',
  viewerPageActionsHeading: 'Geçerli Sayfa',
  viewerSelectTextLayer: 'Seçilebilir Metin Katmanı',
  viewerInspector: 'Denetçi',
  inspectorTypography: 'Tipografi',
  inspectorArrange: 'Hizala ve Düzenle',
  inspectorShapeStyle: 'Şekil Stili',
  inspectorFieldTab: 'Alan ve Font',
  inspectorProfileTab: 'Profil',
  inspectorBatchTab: 'JSON / CSV',
  inspectorNoSelection: 'Özelliklerini düzenlemek için sayfadan bir öğe seçin.',
  ocrCompactLabel: 'OCR',

  featTemplatesTitle: 'Şablonlar ve Metin Akıtma',
  featTemplatesDesc: 'Akademik IEEE/APA, Köşe Yazısı, Haber, Dergi ve Broşür — sıfırdan veya metinden',
  tabNewFromTemplate: 'Yayın Şablonundan Oluştur / Metni Uyarla',
  tplModalTitle: 'Yayın Şablonları ve Akıllı Metin Akıtma',
  tplModalSubtitle: 'Sıfırdan oluşturun veya düz metin, Markdown, DOCX ya da açık PDF metnini vektör şablona dönüştürün',
  tplTabContent: 'İçerik',
  tplTabStyle: 'Düzen ve Stil',
  tplReflowOpenPdf: 'Açık PDF’ten Al',
  tplImportFile: 'Dosya İçe Aktar',
  tplLoadSample: 'Örnek',
  tplLoadedSampleToast: 'Bu şablon için örnek içerik yüklendi',
  tplModeRawText: 'Metin / MD',
  tplModeFields: 'Alanlar',
  tplPastePlaceholder: 'Seçili şablona otomatik dizgi yapmak için düz metin, makale taslağı veya Markdown yapıştırın…',
  tplAddCoverImage: 'Kapak Görseli Ekle',
  tplDownloadPdf: '.PDF İndir',
  tplReplaceActive: 'Aktifi Değiştir',
  tplOpenNewTab: 'Yeni Sekmede Aç',

  featPrepressExportTitle: 'Dışa Aktar ve Baskı (CMYK / DPI)',
  featPrepressExportDesc: 'Ofset CMYK, dijital sRGB, Gri Tonlama, 72–600 DPI, taşma payı, kesim işareti ve PDF/X',
  btnSaveOptionsTitle: 'Dışa Aktarma Seçenekleri — CMYK, RGB, DPI, Taşma ve Kesim İşaretleri',
  exportModalTitle: 'Dışa Aktarma ve Baskı Öncesi Stüdyosu',
  exportModalSubtitle: 'CMYK ofset ayrımı · dijital sRGB · Gri Tonlama · özel DPI, taşma payı ve renk kalıpları',
  exportColorSpace: 'Renk Uzayı',
  exportCmykProfile: 'Ofset Baskı Profili',
  exportMaxTac: 'Toplam Mürekkep Sınırı (TAC)',
  exportPureBlackK: 'Siyah ve gri metni saf %100 K tut',
  exportDpiHeading: 'Çözünürlük ve Sıkıştırma',
  exportBleedMarks: 'Taşma, İşaretler ve Standart',
  exportSoftProof: 'Prova',
  exportDownloadBtn: '.PDF Dışa Aktar',
  canvasPagesTemplates: 'Sayfalar ve Şablonlar',
  canvasPagesTemplatesTitle: 'Baskı sayfası (A4, A5, Çift Sayfa, Üç Katlı) veya dergi/broşür şablonu ekle',
  canvasAddPrintPage: 'BASKI SAYFASI EKLE',
  canvasMagazineFlyerStarters: 'DERGİ VE EL İLANI ŞABLONLARI',
  canvasToggleGuidesTitle: 'Taşma, kenar boşluğu, sütun ve taban çizgisi kılavuzlarını aç/kapat (W)',
  canvasGuidesBtn: 'Kılavuzlar',
  canvasTabLayers: 'Katmanlar',
  canvasTabLayouts: 'Düzenler',
  canvasTabStencils: 'Şekiller',
  canvasNewBoardBtn: 'Yeni Pano',
  canvasAddPageBtn: 'Sayfa Ekle',
  canvasPageGuidesHeading: 'SAYFA VE KILAVUZLAR',
  canvasImageFrameHeading: 'GÖRSEL KIRPMA VE MASKE',
  canvasReplacePhotoBtn: 'Fotoğrafı Değiştir…',
  canvasPlacePhotoBtn: 'Fotoğraf Yerleştir…',
  canvasTypographyHeading: 'EDİTORYAL TİPOGRAFİ',
  canvasDropCapLabel: 'Büyük İlk Harf',
  canvasLinkedFlowHeading: 'BAĞLI METİN AKIŞI',
  canvasTextWrapLabel: 'METNİ ÇEVRESİNE KAYDIR',
  canvasExportHeading: 'YAYINI DIŞA AKTAR',
  canvasVectorMode: 'Vektör',
  canvasRasterMode: 'Raster',
  canvasIncludeBleedLabel: 'Taşma payı ve TrimBox dahil et',
  canvasSendPrepressBtn: 'Baskı Öncesi / CMYK…',
  canvasSnapBtn: 'Hizala',
  canvasToggleSnapTitle: 'Mıknatıslı hizalamayı aç/kapat (S) · Geçici kapatmak için Alt basılı tutun',
  canvasSnapOptionsTitle: 'Mıknatıslı hizalama hedef seçenekleri',
  canvasSnapTargetsHeading: 'MIKNATISLI HİZALAMA HEDEFLERİ',
  canvasSnapMasterLabel: 'Mıknatıslı Hizalama Açık (S)',
  canvasSnapGuidesOpt: 'Sütun, kenar, sırt ve taşma',
  canvasSnapLayersOpt: 'Katmanlar, merkez ve kenarlar',
  canvasSnapBaselineOpt: 'Taban çizgisi ızgarası',
  canvasSnapDotGridOpt: 'Tuval nokta ızgarası (24 pt)',
  canvasSnapAltHint: 'Sürüklerken veya boyutlandırırken geçici kapatmak için Alt tuşuna basın.',
  settingsLicenses: 'Açık Kaynak Lisansları',
  licensesModalSubtitle: 'Ticari kullanıma uygun üçüncü taraf kütüphane, yazı tipi ve OCR model lisansları',
  ocrSelfHostSummary: 'Paket sunucu adresi',
  ocrAllowCdnFallback: 'Paket yerel sunucuda yoksa isteğe bağlı genel jsDelivr CDN yedeğine izin ver',
};

export const baseDe: BaseDictionary = {
  appTaglineOffline: 'Offline bereit',
  modeOverview: 'Übersicht',
  modeViewer: 'Ansicht',
  modeEdit: 'Bearbeiten',
  modeForms: 'Formulare',
  modeRedact: 'Schwärzen',
  modeCanvas: 'Leinwand',
  modeLedger: 'Buchhaltung',
  allFeaturesBtn: 'Alle Tools',
  allFeaturesShortcut: 'Strg+K',
  btnOpen: 'Öffnen',
  btnSave: 'PDF speichern',
  btnPrint: 'Drucken',
  btnSign: 'Signieren',
  btnScan: 'Scannen',
  btnConvert: 'Konvertieren',
  btnInstallApp: 'App installieren',
  btnUndo: 'Rückgängig (Strg+Z)',
  btnRedo: 'Wiederholen (Strg+Y)',
  btnSearch: 'Im Dokument suchen (Strg+F)',
  themeLight: 'Hell',
  themeDark: 'Dunkel',
  themeSwitchToLight: 'Zum sanften Pastell-Hell-Design wechseln',
  themeSwitchToDark: 'Zum sanften Pastell-Dunkel-Design wechseln',
  languageLabel: 'Sprache',
  sigVerified: 'Verifiziert',
  sigModified: 'Geändert',
  sigInvalid: 'Ungültig',

  hubTitle: 'Alle pullMyDesk Werkzeuge',
  hubSubtitle: '100 % lokal auf Ihrem Gerät · privat · offline',
  hubSearchPlaceholder: 'Werkzeug, Format oder Aktion suchen (z. B. OCR, Signatur, Drucken, Rechnung, QR)…',
  hubNoMatches: 'Keine passenden Werkzeuge gefunden. Versuchen Sie einen anderen Suchbegriff.',
  hubQuickTip: 'Tipp: Drücken Sie jederzeit Strg+K, um dieses Menü zu öffnen',
  hubCatAll: 'Alle',
  hubCatReadEdit: 'Lesen & Bearbeiten',
  hubCatScanEnhance: 'Scannen & OCR',
  hubCatConvertCreate: 'Konvertieren & Leinwand',
  hubCatSecuritySign: 'Signatur & Sicherheit',
  hubCatLayoutPrint: 'Layout & Drucken',
  hubCatAiLedger: 'KI, Lernen & Buchhaltung',

  featOverviewTitle: 'Seitenübersicht-Raster',
  featOverviewDesc: 'Seiten sortieren, drehen, duplizieren, extrahieren & löschen',
  featViewerTitle: 'PDF-Reader & Buchansicht',
  featViewerDesc: 'Fortlaufendes Scrollen, Doppelseiten, Miniaturen & Lesezeichen',
  featDirectEditTitle: 'Direkter Text- & Objekteditor',
  featDirectEditDesc: 'Absätze ändern, Rückgängig-Verlauf, Mehrfachauswahl & Ausrichten',
  featFormsTitle: 'Formulare, Ausfüllen & CSV-Seriendruck',
  featFormsDesc: 'Schnelle ✓/✕/Datum-Stempel, Autofill-Profil & JSON/CSV-Batch',
  featRedactTitle: 'Forensische Schwärzung',
  featRedactDesc: 'Sensible Texte und Pixel dauerhaft aus dem PDF entfernen',
  featSearchTitle: 'Dokumentweite Suche',
  featSearchDesc: 'Sofortige Volltextsuche mit Hervorhebungen (Strg+F)',
  featScanTitle: 'Smartphone Dokumentenscanner',
  featScanDesc: '4-Ecken-Entzerrung, Scharf S/W, Ausweis A4 & Buch-Split',
  featOcrTitle: 'Lokales WASM OCR-Studio',
  featOcrDesc: 'Offline-Texterkennung für gescannte PDFs und Bilder',
  featUpscaleTitle: 'Super-Res Upscaler (2×–4×)',
  featUpscaleDesc: 'Unscharfe Scans, Diagramme & Fotos lokal schärfen',
  featArchivalTitle: 'Anhänge, Schriften & Begradigen',
  featArchivalDesc: 'ZUGFeRD XML, Metadaten-Prüfung & Auto-Deskew',
  featConvertTitle: 'Lokaler Zwei-Wege-Konverter',
  featConvertDesc: 'PDF ↔ Word, PowerPoint, Excel, Bilder, MD & HTML',
  featMergeTitle: 'Dateien zusammenführen / anhängen',
  featMergeDesc: 'PDFs, Word, PPTX, Excel oder Fotos einfügen',
  featCanvasTitle: 'Unendliche 2D-Zeichenleinwand',
  featCanvasDesc: 'Zeichenflächen, Mehrfachauswahl, Gruppen, Stift & Verbinder',
  featMeasureTitle: 'Bauplan-Messung & Mengenermittlung',
  featMeasureDesc: 'Kalibrierter Maßstab, Fläche, Winkel & Excel-Export',
  featSignVaultTitle: 'Signatur- & Stempeltresor',
  featSignVaultDesc: 'Zeichnen, tippen oder Foto-Signatur mit verschlüsseltem Backup',
  featSecurityTitle: 'Sicherheit, Passwort & X.509',
  featSecurityDesc: 'Verschlüsseln, Entsperren, PKCS#7-Signatur & ASN.1-Prüfung',
  featQrTitle: 'Vektor-QR-Code-Stempel',
  featQrDesc: 'Gestochen scharfe URL-, Dokument-ID-, WLAN- oder vCard-QRs',
  featStampsTitle: 'Dynamische Geschäftsstempel',
  featStampsDesc: 'GENEHMIGT, BEZAHLT, VERTRAULICH mit Datum & Name',
  featDiffTitle: 'Zwei PDFs vergleichen (Diff)',
  featDiffDesc: 'Visuelle Pixel-Heatmap & absatzweiser Textvergleich',
  featPrintTitle: 'Drucken, Broschüre & Poster',
  featPrintDesc: 'Druckdialog, Handzettel, Broschürendruck & Poster-Raster',
  featLayoutTitle: 'Teilen, Bates, Wasserzeichen & Zuschnitt',
  featLayoutDesc: 'PDFs aufteilen, Bates-Nummerierung & automatischer Randbeschnitt',
  featCompressTitle: 'Intelligente PDF-Komprimierung',
  featCompressDesc: 'Speicheranalyse, DPI-Anpassung & Direktvergleich',
  featDocAiTitle: 'Dokument-Zusammenfassung & Rechnungs-KI',
  featDocAiDesc: 'Offline-Briefing, Quellen-Q&A & Rechnung → CSV/XLSX',
  featStudyTitle: 'Vorlesen (TTS) & Anki-Lernkarten',
  featStudyDesc: 'Vorlesefunktion, Markierungen, Markdown & Anki-.TSV-Deck',
  featLedgerTitle: 'CSV-Buchhaltung & Lohnstudio',
  featLedgerDesc: '8 Länderpakete, Kontoauszüge, Bankabgleich & Lohnzettel',
  featBatchTitle: 'Stapelverarbeitung (.ZIP Studio)',
  featBatchDesc: 'Mehrere PDFs komprimieren, OCR, bereinigen oder bündeln',

  viewerThumbs: 'Seitenleiste',
  viewerOutlines: 'Gliederung',
  viewerGrid: 'Raster',
  viewerSinglePage: 'Einzelseitenansicht',
  viewerContinuousScroll: 'Fortlaufendes Scrollen',
  viewerBookSpread: 'Doppelseiten-Buchansicht',
  viewerCover: 'Deckblatt',
  viewerBrowse: 'Lesen',
  viewerEdit: 'Bearbeiten',
  viewerForms: 'Formulare',
  viewerRedact: 'Schwärzen',
  viewerMeasure: 'Messen',
  viewerListen: 'Vorlesen',
  viewerHighlight: 'Markieren',
  viewerNote: 'Notiz',
  viewerSaveNotes: 'Notizen speichern',
  viewerExcerpt: 'Auszug',
  viewerStamps: 'Stempel',
  viewerFitWidth: 'Seitenbreite',
  viewerFitPage: 'Ganze Seite',
  viewerDaylight: 'Tageslicht',
  viewerSepia: 'Sepia-Papier',
  viewerNight: 'Nachtmodus',
  viewerCrispInk: 'Hoher Kontrast',
  viewerDuplicatePage: 'Aktuelle Seite duplizieren',
  viewerDeletePage: 'Aktuelle Seite löschen',
  viewerPagesHeading: 'Seiten',

  editAddText: '+ Text',
  editAddImage: '+ Bild',
  editAddBox: '+ Rahmen',
  editAddHighlight: '+ Marker',
  editHintEmpty: 'Auswahlrahmen ziehen (Shift+Klick) · Doppelklick auf Text zum Bearbeiten · Strg+Z Rückgängig',
  editSelectedCount: 'ausgewählt',
  editReset: 'Zurücksetzen',
  editApply: 'Anwenden',
  formsDate: 'Datum',
  formsFreeText: 'Ab',
  formsAddField: '+ Feld',
  formsAddArea: '+ Textfeld',
  formsAddCheck: '+ Kästchen',
  formsAddDrop: '+ Auswahl',
  formsAutoFill: 'Auto-Ausfüllen',
  formsProfile: 'Profil',
  formsJsonCsvBatch: 'JSON / CSV-Stapel',
  formsFlatten: 'Fixieren',
  formsSaveForm: 'Speichern',

  overviewPagesSelected: 'ausgewählt',
  overviewSelectAll: 'Alle auswählen',
  overviewClearSel: 'Aufheben',
  overviewAddBlank: 'Leere Seite',
  overviewMerge: 'Zusammenführen',
  overviewDuplicate: 'Duplizieren',
  overviewRotate: 'Drehen',
  overviewExtract: 'Extrahieren',
  overviewDelete: 'Löschen',
  overviewRunOcr: 'OCR starten',
  overviewToCanvas: 'Zur Leinwand',
  overviewHintText:
    'Zum Auswählen klicken · Zum Sortieren ziehen · Doppelklick öffnet die Seitenansicht',
  thumbBtnView: 'Öffnen',
  thumbPageLabel: 'Seite',
  scanBannerSingular: 'gescannte Seite',
  scanBannerPlural: 'gescannte Seiten',
  scanBannerNoText: 'ohne auswählbaren Text erkannt.',
  scanBannerAction: 'Text erkennen (OCR)',
  dropHintTitle: 'PDF, Word, Excel, PowerPoint oder Bild hier ablegen',
  dropHintSub: '100 % lokale Verarbeitung — Dateien verlassen niemals Ihr Gerät',

  tabOpenNew: 'In neuem Tab öffnen',
  tabNewBlank: 'Leeres PDF',
  tabDuplicate: 'Tab duplizieren',
  tabClose: 'Tab schließen',
  splitViewBtn: 'Geteilte Ansicht',
  splitCloseBtn: 'Teilung schließen',
  splitSameDoc: 'Gleiches Dokument (Eigene Seite)',
  splitSyncScroll: 'Seiten synchronisieren',
  splitCopyPageLeft: 'Seite → Links',
  splitSwapPanes: 'Tauschen',
  splitOpenFile: 'PDF öffnen…',
  featSplitViewTitle: 'Geteilte Ansicht & Dokument-Tabs',
  featSplitViewDesc: 'Zwei PDFs oder Seiten nebeneinander lesen, synchronisieren & Seiten kopieren',

  featFontVaultTitle: 'Unicode-Schriftarten-Tresor (.TTF / .OTF)',
  featFontVaultDesc: 'Echte .TTF/.OTF-Schriften für Deutsch, Türkisch, Kyrillisch, Griechisch & Marken einbetten',
  fontVaultBtn: 'Schriften',
  fontVaultTitle: 'Unicode-Schriftarten-Tresor (.TTF / .OTF)',
  fontVaultSubtitle: 'Echte durchsuchbare Vektor-CIDFont-Einbettung für Direkteditor, Formulare & CSV-Seriendruck — 100 % offline',
  fontVaultImportBtn: '.TTF / .OTF importieren',
  fontVaultDropHint: '.ttf- oder .otf-Schriftdateien hier ablegen, um sie dauerhaft lokal zu speichern',
  fontVaultAutoUnicode: 'Unicode-Schrift automatisch einbetten, sobald Sonderzeichen (ğ, ş, ı, İ, ₺, Ω, Ж) getippt werden',
  fontVaultTesterLabel: 'Live-Vorschautext',
  fontVaultBuiltinTag: 'Integriert Offline',
  fontVaultImportedTag: 'Importiert',
  fontVaultDefaultEdit: 'Editor-Standard',
  fontVaultDefaultForms: 'Formular-Standard',
  fontVaultSetDefaultEdit: 'Für Editor wählen',
  fontVaultSetDefaultForms: 'Für Formulare wählen',
  fontVaultStandardGroup: 'PDF Standard 14 (WinAnsi)',
  fontVaultCustomGroup: 'Unicode-Schriften-Tresor (.TTF / .OTF)',
  fontVaultFormFontLabel: 'Formularschrift',

  ocrTabRecognize: 'Texterkennung & Auto-Deskew',
  ocrTabLangPacks: 'Offline-Sprachpakete',
  ocrAutoDeskewLabel: 'Auto-Begradigen (±15°)',
  ocrBakeDeskewLabel: 'Begradigten Scan im PDF speichern',
  ocrTrimEdgesLabel: 'Drehkanten zuschneiden',
  ocrEnhanceContrastLabel: 'Kontrast erhöhen',
  ocrManagePacksBtn: 'Pakete verwalten',
  ocrPackBundled: 'Integriert Offline',
  ocrPackCached: 'Offline gespeichert',
  ocrPackImported: 'Importiert',
  ocrPackRemote: 'Herunterladbar',
  ocrPackDownloadBtn: 'Offline laden',
  ocrPackImportBtn: '.traineddata importieren',
  ocrPackDropHint: 'Lokale .traineddata- oder .traineddata.gz-Modelle hier ablegen für 100 % Offline-OCR',
  ocrPackSearchPlaceholder: 'Sprachen filtern (z. B. Deutsch, Türkisch, Französisch, Kyrillisch)…',
  ocrPackActiveBtn: 'Aktiv',
  ocrPackUseBtn: 'Wählen',
  ocrSkewStraightened: 'Begradigt',
  ocrSkewLevel: 'Gerade 0.0°',

  diffStudioTitle: 'PDF-Diff-Studio v2 — Synchron-Scroll & Änderungsnavigator',
  diffStudioSubtitle: 'Synchrones Dual-Scrollen · Änderungsnavigator · exportierbares Redline-PDF',
  diffModeDualScroll: 'Synchron-Dual-Scroll',
  diffModeHeatmap: '3-fach Heatmap',
  diffModeCurtain: 'Vorhang-Vergleich',
  diffModeClauses: 'Klausel-Redline',
  diffSyncScroll: 'Scroll koppeln',
  diffShowOverlays: 'Markierungen',
  diffChangeNavigator: 'Änderungsnavigator',
  diffPrevChange: 'Zurück',
  diffNextChange: 'Weiter',
  diffFilterAll: 'Alle',
  diffFilterAdded: 'Neu',
  diffFilterRemoved: 'Entfernt',
  diffFilterModified: 'Geändert',
  diffFilterVisual: 'Visuell',
  diffSearchPlaceholder: 'Änderungen filtern (#3, Klausel, Betrag)…',
  diffExportRedlinePdf: 'Redline-.PDF exportieren',
  diffOpenRedlineTab: 'In Tab öffnen',
  diffExportCsvLog: '.CSV-Protokoll',
  diffLayoutAnnotated: 'Annotiertes Rev.-PDF',
  diffLayoutSpread: 'Nebeneinander-PDF',
  diffOnlyChangedPages: 'Nur geänderte Seiten',
  diffSwapAB: 'A/B tauschen',
  diffPickOpenTab: 'Offenen Tab wählen…',

  workspacePages: 'Seiten',
  workspaceDocument: 'Dokument',
  btnSettings: 'Einstellungen',
  settingsTitle: 'Arbeitsbereich-Einstellungen',
  settingsAppearance: 'Darstellung',
  settingsLanguage: 'Sprache',
  settingsResources: 'Offline-Ressourcen',
  settingsOcrPacks: 'Offline-OCR-Pakete',
  viewerSidebar: 'Seitenleiste',
  viewerRead: 'Lesen',
  viewerMoreTools: 'Mehr',
  viewerAnnotate: 'Notieren',
  viewerViewMenu: 'Ansicht',
  viewerLayoutHeading: 'Seitenlayout',
  viewerReadingThemeHeading: 'Augenschutz-Filter',
  viewerHelpersHeading: 'Lesehilfen',
  viewerPageActionsHeading: 'Aktuelle Seite',
  viewerSelectTextLayer: 'Auswählbare Textebene',
  viewerInspector: 'Inspektor',
  inspectorTypography: 'Typografie',
  inspectorArrange: 'Ausrichten & Ordnen',
  inspectorShapeStyle: 'Formstil',
  inspectorFieldTab: 'Feld & Schrift',
  inspectorProfileTab: 'Profil',
  inspectorBatchTab: 'JSON / CSV',
  inspectorNoSelection: 'Wählen Sie ein Element auf der Seite aus, um es anzupassen.',
  ocrCompactLabel: 'OCR',

  featTemplatesTitle: 'Vorlagen & Text-Reflow',
  featTemplatesDesc: 'Akademisch IEEE/APA, Essay, 3-Spalten-News, Magazin & Flyer — neu oder Text umsetzen',
  tabNewFromTemplate: 'Neu aus Publikationsvorlage / Text umsetzen',
  tplModalTitle: 'Publikationsvorlagen & Smart-Reflow',
  tplModalSubtitle: 'Neu erstellen oder Text, Markdown, DOCX bzw. offenes PDF in scharfe Vektor-Layouts setzen',
  tplTabContent: 'Inhalt',
  tplTabStyle: 'Layout & Stil',
  tplReflowOpenPdf: 'Offenes PDF nutzen',
  tplImportFile: 'Datei laden',
  tplLoadSample: 'Beispiel',
  tplLoadedSampleToast: 'Beispieltext für diese Vorlage geladen',
  tplModeRawText: 'Text / MD',
  tplModeFields: 'Felder',
  tplPastePlaceholder: 'Klartext, Entwurf, Artikel oder Markdown einfügen, um ihn automatisch in die gewählte Vorlage zu setzen…',
  tplAddCoverImage: 'Titelbild hinzufügen',
  tplDownloadPdf: '.PDF laden',
  tplReplaceActive: 'Aktiven ersetzen',
  tplOpenNewTab: 'In neuem Tab öffnen',

  featPrepressExportTitle: 'Export & Druckvorstufe (CMYK / DPI)',
  featPrepressExportDesc: 'Offset-CMYK, digitales sRGB, Graustufen, 72–600 DPI, Beschnitt, Schnittmarken & PDF/X',
  btnSaveOptionsTitle: 'Exportoptionen — CMYK, RGB, DPI, Beschnitt & Schnittmarken',
  exportModalTitle: 'Export- & Druckvorstufen-Studio',
  exportModalSubtitle: 'CMYK-Offset-Separation · sRGB digital · Graustufen · DPI, Beschnitt, Marken & Farbauszüge',
  exportColorSpace: 'Farbraum',
  exportCmykProfile: 'Offset-Druckprofil',
  exportMaxTac: 'Gesamtfarbauftrag (TAC)',
  exportPureBlackK: 'Schwarzen & grauen Text als reines 100 % K',
  exportDpiHeading: 'Auflösung & Komprimierung',
  exportBleedMarks: 'Beschnitt, Marken & Standard',
  exportSoftProof: 'Proof',
  exportDownloadBtn: '.PDF exportieren',
  canvasPagesTemplates: 'Seiten & Vorlagen',
  canvasPagesTemplatesTitle: 'Druckseiten (A4, A5, Doppelseite, Wickelfalz) oder Magazin-/Flyer-Vorlagen hinzufügen',
  canvasAddPrintPage: 'DRUCKSEITE HINZUFÜGEN',
  canvasMagazineFlyerStarters: 'MAGAZIN- & FLYER-VORLAGEN',
  canvasToggleGuidesTitle: 'Beschnitt-, Rand-, Spalten- & Grundlinienhilfslinien umschalten (W)',
  canvasGuidesBtn: 'Hilfslinien',
  canvasTabLayers: 'Ebenen',
  canvasTabLayouts: 'Layouts',
  canvasTabStencils: 'Formen',
  canvasNewBoardBtn: 'Neues Board',
  canvasAddPageBtn: 'Seite +',
  canvasPageGuidesHeading: 'SEITE & HILFSLINIEN',
  canvasImageFrameHeading: 'BILD-ZUSCHNITT & MASKE',
  canvasReplacePhotoBtn: 'Foto ersetzen…',
  canvasPlacePhotoBtn: 'Foto platzieren…',
  canvasTypographyHeading: 'REDAKTIONELLE TYPOGRAFIE',
  canvasDropCapLabel: 'Initiale',
  canvasLinkedFlowHeading: 'VERKNÜPFTER TEXTFLUSS',
  canvasTextWrapLabel: 'TEXTUMFLUSS AKTIVIEREN',
  canvasExportHeading: 'PUBLIKATION EXPORTIEREN',
  canvasVectorMode: 'Vektor',
  canvasRasterMode: 'Raster',
  canvasIncludeBleedLabel: 'Beschnitt & TrimBox einschließen',
  canvasSendPrepressBtn: 'Druckvorstufe / CMYK…',
  canvasSnapBtn: 'Rasten',
  canvasToggleSnapTitle: 'Magnetisches Einrasten EIN/AUS (S) · Alt halten zum Pausieren',
  canvasSnapOptionsTitle: 'Optionen für magnetisches Einrasten',
  canvasSnapTargetsHeading: 'MAGNETISCHE FANGPUNKTE',
  canvasSnapMasterLabel: 'Magnetisches Einrasten (S)',
  canvasSnapGuidesOpt: 'Spalten, Ränder, Bund & Beschnitt',
  canvasSnapLayersOpt: 'Ebenen, Mitten & Kanten',
  canvasSnapBaselineOpt: 'Grundlinienraster',
  canvasSnapDotGridOpt: 'Leinwand-Punktraster (24 pt)',
  canvasSnapAltHint: 'Alt beim Ziehen, Skalieren oder Zeichnen halten, um vorübergehend zu lösen.',
  settingsLicenses: 'Open-Source-Lizenzen',
  licensesModalSubtitle: 'Kommerziell nutzbare Drittanbieter-Software-, Schriftart- & OCR-Modell-Lizenzen',
  ocrSelfHostSummary: 'Paket-Server-URL',
  ocrAllowCdnFallback: 'Optionales öffentliches jsDelivr-CDN-Fallback erlauben, falls nicht selbst gehostet',
};
