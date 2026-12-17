export interface M6Dictionary {
  // M6.1 — App.tsx (`app*`)
  appSplitOpenShortcutTitle: string;
  appSplitCloseShortcutTitle: string;
  appPrintShortcutTitle: string;
  appAriaWorkspace: string;
  appDismissScanNotice: string;
  appSplitResizeTitle: string;
  appAreaLedger: string;
  appAreaViewer: string;
  appAreaModal: string;
  appLoadingLedger: string;
  appLoadingCanvas: string;
  appLoadingWorkspace: string;
  appSigQesGovPrefix: string;
  appSigTooltipTampered: string;
  appSigTooltipModified: string;
  appSigTooltipQesGov: string;
  appSigTooltipVerified: string;
  appShieldPresetNotary: string;
  appShieldPresetGuilloche: string;
  appShieldPresetForensic: string;
  appOcrModeSearchable: string;
  appOcrModeEditable: string;

  // App.tsx Undo/Redo History Labels (`appHist*`)
  appHistDirectEditPage: string;
  appHistSaveFormValues: string;
  appHistFlattenForms: string;
  appHistSaveFillableForms: string;
  appHistRedactPagesOne: string;
  appHistRedactPagesMany: string;
  appHistDuplicatePagesOne: string;
  appHistDuplicatePagesMany: string;
  appHistDeletePagesOne: string;
  appHistDeletePagesMany: string;
  appHistRotatePagesOne: string;
  appHistRotatePagesMany: string;
  appHistMovePage: string;
  appHistCopyPageFrom: string;
  appHistAppendFile: string;
  appHistAppendFiles: string;
  appHistPlaceSignature: string;
  appHistFlattenSignature: string;
  appHistFlattenAllSignatures: string;
  appHistCompressPdf: string;
  appHistOcrPagesOne: string;
  appHistOcrPagesMany: string;
  appHistSaveBookmarksOne: string;
  appHistSaveBookmarksMany: string;
  appHistEmbedNotesOne: string;
  appHistEmbedNotesMany: string;
  appHistBurnMeasurementsOne: string;
  appHistBurnMeasurementsMany: string;
  appHistAppendXeroxOne: string;
  appHistAppendXeroxMany: string;
  appHistX509Sign: string;
  appHistBurnHighlightsOne: string;
  appHistBurnHighlightsMany: string;
  appHistAppendUpscaledPage: string;

  // App.tsx Toast Messages (`appToast*`)
  appToastOpenedSketchBoard: string;
  appToastOpenedFile: string;
  appToastAppliedDirectEdits: string;
  appToastRevertedDirectEdits: string;
  appToastFlattenedForms: string;
  appToastSavedFillableForms: string;
  appToastRedactNoMatches: string;
  appToastRedactMarkedOne: string;
  appToastRedactMarkedMany: string;
  appToastBurnedRedactions1P1T: string;
  appToastBurnedRedactions1PNT: string;
  appToastBurnedRedactionsNP1T: string;
  appToastBurnedRedactionsNPNT: string;
  appToastUndid: string;
  appToastRedid: string;
  appToastDuplicatedPagesOne: string;
  appToastDuplicatedPagesMany: string;
  appToastDuplicateFailed: string;
  appToastDeletedPagesOne: string;
  appToastDeletedPagesMany: string;
  appToastCannotDeleteAllPages: string;
  appToastMovedPage: string;
  appToastOpenedSplitRight: string;
  appToastClosedLastTab: string;
  appToastDuplicatedTab: string;
  appToastCreatedBlankTab: string;
  appToastSwappedSplitPrimary: string;
  appToastCopiedPageFrom: string;
  appToastCopyPageFailed: string;
  appToastUnsupportedFormat: string;
  appToastOpenedInNewTab: string;
  appToastImportConvertFailed: string;
  appToastAppendedFile: string;
  appToastAppendedFiles: string;
  appToastMergeFailed: string;
  appToastSavedSignatureVault: string;
  appToastSyncedSignaturesOne: string;
  appToastSyncedSignaturesMany: string;
  appToastPlacedProtectedSig: string;
  appToastPlacedSig: string;
  appToastShieldOff: string;
  appToastShieldSwitched: string;
  appToastSigFusedProtected: string;
  appToastSigFlattened: string;
  appToastAllSigsFlattened: string;
  appToastCompressedDelta: string;
  appToastCompressedOptimized: string;
  appToastAppliedSummary: string;
  appToastOcrEmbeddedOne: string;
  appToastOcrEmbeddedMany: string;
  appToastExportedPdf: string;
  appToastPwaInstalled: string;
  appToastOpenedLinkedPdf: string;
  appToastJumpedCitation: string;
  appToastOpenedLayoutPdf: string;
  appToastLoadedPrepress: string;
  appToastLoadedPosterSplitter: string;
  appToastSavedBookmarksOne: string;
  appToastSavedBookmarksMany: string;
  appToastEmbeddedNotesOne: string;
  appToastEmbeddedNotesMany: string;
  appToastBurnedMeasurementsOne: string;
  appToastBurnedMeasurementsMany: string;
  appToastBurnMeasurementsFailed: string;
  appToastCreatedPdf: string;
  appToastReplacedTabUndo: string;
  appToastOpenedExportedPdf: string;
  appToastOpenedConvertedPdf: string;
  appToastAppendedConverted: string;
  appToastCreatedXeroxPdf: string;
  appToastAppendedXeroxOne: string;
  appToastAppendedXeroxMany: string;
  appToastOpenedMergedPdf: string;
  appToastUnlockedPdf: string;
  appToastEmbeddedX509Sig: string;
  appToastDecryptedOpenedPdf: string;
  appToastOpenedExtractedPdf: string;
  appToastPlacedDraggableQr: string;
  appToastBurnedHighlightsOne: string;
  appToastBurnedHighlightsMany: string;
  appToastBurnHighlightsFailed: string;
  appToastPrintOpenedNewTab: string;
  appToastOpenedUpscaledPdf: string;
  appToastAppendedUpscaledPage: string;
  appToastPlacedStamp: string;

  // M6.1 — FeatureHubModal.tsx (`hubExtra*`)
  hubExtraCloseEsc: string;
  hubExtraCanvasBadge: string;
  hubExtraFooterTools: string;

  // M6.1 — DocumentTabBar.tsx (`tabExtra*`)
  tabExtraBarAriaLabel: string;
  tabExtraTabTitle: string;
  tabExtraTabDirtyTitle: string;
  tabExtraModifiedSession: string;
  tabExtraOpenNewTitle: string;
  tabExtraSwapSplitTitle: string;
  tabExtraSplitOpenTitle: string;
  tabExtraSplitCloseTitle: string;

  // M6.1 — PageOverviewGrid.tsx (`overviewExtra*`)
  overviewExtraSelectPageTitle: string;
  overviewExtraDragReorderTitle: string;
  overviewExtraRendering: string;
  overviewExtraScanBadgeTitle: string;
  overviewExtraScanOcrBadge: string;
  overviewExtraPlacedSignaturesTitle: string;
  overviewExtraEditSignPageTitle: string;
  overviewExtraDuplicateOneTitle: string;
  overviewExtraRotate90CwTitle: string;
  overviewExtraDeleteOneTitle: string;
  overviewExtraMinOnePageTitle: string;
  overviewExtraLoading: string;
  overviewExtraDuplicateSelectedTitle: string;
  overviewExtraRotateSelectedCcwTitle: string;
  overviewExtraRotateSelectedCwTitle: string;
  overviewExtraCannotDeleteAllTitle: string;
  overviewExtraDeleteSelectedTitle: string;
  overviewExtraInsertFromPdfTitle: string;
  overviewExtraExtractSplitTitle: string;
  overviewExtraLayoutCropTitle: string;
  overviewExtraUpscalerTitle: string;
  overviewExtraSendCanvasTitle: string;
  overviewExtraThumbSizeAria: string;

  // M6.1 — FontVaultModal.tsx (`fontVaultExtra*`)
  fontVaultExtraPresetInvoice: string;
  fontVaultExtraImportFailed: string;
  fontVaultExtraImportedOneToast: string;
  fontVaultExtraImportedManyToast: string;
  fontVaultExtraRemovedToast: string;
  fontVaultExtraDownloadUnavailableToast: string;
  fontVaultExtraCloseTitle: string;
  fontVaultExtraImporting: string;
  fontVaultExtraTesterPlaceholder: string;
  fontVaultExtraGlyphCount: string;
  fontVaultExtraDownloadTitle: string;
  fontVaultExtraDeleteTitle: string;
  fontVaultExtraErrTooSmall: string;
  fontVaultExtraErrWoff: string;
  fontVaultExtraErrTtc: string;
  fontVaultExtraErrHeader: string;
  fontVaultExtraErrTables: string;
  fontVaultExtraErrSaveDb: string;

  // Canvas Freeform Engineering Notetaking
  canvasStudyNotebookHeading: string;
  canvasEngNotebookTitle: string;
  canvasEngNotebookTag: string;
  canvasEngNotebookCreatedToast: string;
  canvasEngGridBackdrop: string;
  canvasToolTextTip: string;
  canvasToolStickyTip: string;
  canvasToolCodeTip: string;
  canvasToolMathTip: string;
  canvasToolChecklistTip: string;
  canvasQuickInsertImageTip: string;
  canvasPastedImageToast: string;
  canvasPastedCodeToast: string;
  canvasPastedTextToast: string;
  canvasCodeCopiedToast: string;
  canvasCopyCodeBtn: string;
  canvasDoneEditingBtn: string;
  canvasChecklistAddPlaceholder: string;
  canvasChecklistAddBtn: string;
  canvasCodeLanguageLabel: string;
  canvasCodeLineNumsLabel: string;
  canvasInspectorCodeHeading: string;
  canvasInspectorStickyHeading: string;
  canvasInspectorMathHeading: string;
  canvasInspectorChecklistHeading: string;
  canvasMathPresetsHeading: string;

  // Notebook -> Section -> Page Hierarchy, Drawable Canvas Sections & Ctrl+F Search
  canvasNotebooksHeading: string;
  canvasNewNotebookTip: string;
  canvasNewSectionTip: string;
  canvasNewPageTip: string;
  canvasPageCreatedToast: string;
  canvasToolSectionTip: string;
  canvasSectionCreatedToast: string;
  canvasSectionTagPlaceholder: string;
  canvasInspectorSectionHeading: string;
  canvasSectionFitBtn: string;
  canvasSectionFitToast: string;
  canvasSectionSelectItemsBtn: string;
  canvasSectionDragHint: string;
  canvasFindBtn: string;
  canvasFindBtnTitle: string;
  canvasFindPlaceholder: string;
  canvasFindFilterAll: string;
  canvasFindFilterSections: string;
  canvasFindFilterNotes: string;
  canvasFindNoMatches: string;
  canvasFindEmptySectionsHint: string;

  // Canvas Topbar, Backdrops & Dock Tooltips (Pilot Batch #1)
  canvasLayersBtn: string;
  canvasLayersBtnTitle: string;
  canvasAttachPdfBtn: string;
  canvasAttachPdfHeader: string;
  canvasAttachHorizontal: string;
  canvasAttachGrid3: string;
  canvasAttachVertical: string;
  canvasAttachSelectedOnly: string;
  canvasImportExternalBtn: string;
  canvasPalmRejectBtn: string;
  canvasPalmRejectOnBtn: string;
  canvasPalmRejectTitle: string;
  canvasUndoTitle: string;
  canvasRedoTitle: string;
  canvasBackdropSelectTitle: string;
  canvasBackdropDark: string;
  canvasBackdropLight: string;
  canvasBackdropBlueprint: string;
  canvasBackdropWarmPaper: string;
  canvasResetZoomTitle: string;
  canvasExportPdfBtn: string;
  canvasInspectorBtn: string;
  canvasInspectorBtnTitle: string;
  canvasToolSelectTip: string;
  canvasToolPanTip: string;
  canvasToolFinelinerTip: string;
  canvasToolCalligraphyTip: string;
  canvasToolMarkerTip: string;
  canvasToolHighlighterTip: string;
  canvasToolEraserTip: string;
  canvasToolArrowTip: string;
  canvasToolEyedropperTip: string;
}

export const m6En: M6Dictionary = {
  appSplitOpenShortcutTitle: 'Split View (Ctrl+\\)',
  appSplitCloseShortcutTitle: 'Close Split (Ctrl+\\)',
  appPrintShortcutTitle: 'Print, Booklet & Poster (Ctrl+P)',
  appAriaWorkspace: 'Workspace',
  appDismissScanNotice: 'Dismiss scan notice',
  appSplitResizeTitle: 'Drag to resize Split View (double-click to reset 50/50)',
  appAreaLedger: 'CSV Ledger Studio',
  appAreaViewer: 'PDF Single Viewer',
  appAreaModal: 'Studio Modal',
  appLoadingLedger: 'Loading CSV Bookkeeping & HR Ledger Studio…',
  appLoadingCanvas: 'Loading Sketch 2D Infinite Canvas…',
  appLoadingWorkspace: 'Loading Workspace…',
  appSigQesGovPrefix: 'QES / Gov',
  appSigTooltipTampered: 'WARNING: Embedded cryptographic signature verification failed or document was tampered!',
  appSigTooltipModified: 'Cryptographically signed revision verified, with incremental updates appended.',
  appSigTooltipQesGov: 'Government / eIDAS Qualified Signature verified against Trusted Root CA.',
  appSigTooltipVerified: 'Cryptographically verified via ASN.1 DER CMS & WebCrypto RSA/ECDSA.',
  appShieldPresetNotary: 'Notary',
  appShieldPresetGuilloche: 'Banknote Guilloché',
  appShieldPresetForensic: 'Forensic',
  appOcrModeSearchable: 'Searchable Invisible Layer',
  appOcrModeEditable: 'Editable Vector Text',

  appHistDirectEditPage: 'Direct edit on Page {page}',
  appHistSaveFormValues: 'Save interactive form values',
  appHistFlattenForms: 'Flatten form fields',
  appHistSaveFillableForms: 'Save fillable AcroForm fields',
  appHistRedactPagesOne: 'Forensic redaction on {count} page',
  appHistRedactPagesMany: 'Forensic redaction on {count} pages',
  appHistDuplicatePagesOne: 'Duplicate {count} page',
  appHistDuplicatePagesMany: 'Duplicate {count} pages',
  appHistDeletePagesOne: 'Delete {count} page',
  appHistDeletePagesMany: 'Delete {count} pages',
  appHistRotatePagesOne: 'Rotate {count} page',
  appHistRotatePagesMany: 'Rotate {count} pages',
  appHistMovePage: 'Move page {sourcePage} to {targetPage}',
  appHistCopyPageFrom: 'Copy Page {page} from "{name}"',
  appHistAppendFile: 'Append {name}',
  appHistAppendFiles: 'Append {count} files',
  appHistPlaceSignature: 'Place signature "{name}"',
  appHistFlattenSignature: 'Flatten signature onto page',
  appHistFlattenAllSignatures: 'Flatten all signatures',
  appHistCompressPdf: 'Compress PDF ({preset})',
  appHistOcrPagesOne: 'OCR ({mode}) on {count} page',
  appHistOcrPagesMany: 'OCR ({mode}) on {count} pages',
  appHistSaveBookmarksOne: 'Save {count} PDF bookmark',
  appHistSaveBookmarksMany: 'Save {count} PDF bookmarks',
  appHistEmbedNotesOne: 'Embed {count} sticky-note comment',
  appHistEmbedNotesMany: 'Embed {count} sticky-note comments',
  appHistBurnMeasurementsOne: 'Burn {count} vector measurement',
  appHistBurnMeasurementsMany: 'Burn {count} vector measurements',
  appHistAppendXeroxOne: 'Append {count} scanned page',
  appHistAppendXeroxMany: 'Append {count} scanned pages',
  appHistX509Sign: 'Cryptographic X.509 signature ({signer})',
  appHistBurnHighlightsOne: 'Burn {count} study highlight',
  appHistBurnHighlightsMany: 'Burn {count} study highlights',
  appHistAppendUpscaledPage: 'Append super-resolved HD page',

  appToastOpenedSketchBoard: 'Opened Sketch Board "{name}"',
  appToastOpenedFile: 'Opened "{name}"',
  appToastAppliedDirectEdits: 'Applied text & element edits to Page {page}',
  appToastRevertedDirectEdits: 'Reverted uncommitted edits on current page',
  appToastFlattenedForms: 'Flattened all form fields permanently into page graphics',
  appToastSavedFillableForms: 'Saved interactive fillable AcroForm fields',
  appToastRedactNoMatches: 'No matching text instances found across document.',
  appToastRedactMarkedOne: 'Marked {count} match across document for redaction',
  appToastRedactMarkedMany: 'Marked {count} matches across document for redaction',
  appToastBurnedRedactions1P1T: 'Burned redactions on {pages} page — physically purged {tokens} underlying text token!',
  appToastBurnedRedactions1PNT: 'Burned redactions on {pages} page — physically purged {tokens} underlying text tokens!',
  appToastBurnedRedactionsNP1T: 'Burned redactions on {pages} pages — physically purged {tokens} underlying text token!',
  appToastBurnedRedactionsNPNT: 'Burned redactions on {pages} pages — physically purged {tokens} underlying text tokens!',
  appToastUndid: 'Undid: {action}',
  appToastRedid: 'Redid: {action}',
  appToastDuplicatedPagesOne: 'Duplicated {count} page',
  appToastDuplicatedPagesMany: 'Duplicated {count} pages',
  appToastDuplicateFailed: 'Duplicate failed',
  appToastDeletedPagesOne: 'Deleted {count} page',
  appToastDeletedPagesMany: 'Deleted {count} pages',
  appToastCannotDeleteAllPages: 'Cannot delete all pages',
  appToastMovedPage: 'Moved Page {sourcePage} → Page {targetPage}',
  appToastOpenedSplitRight: 'Opened "{name}" in Right Split View ({count}p)',
  appToastClosedLastTab: 'Closed last tab — opened fresh blank PDF',
  appToastDuplicatedTab: 'Duplicated tab as "{name}"',
  appToastCreatedBlankTab: 'Created new blank tab "{name}"',
  appToastSwappedSplitPrimary: 'Swapped "{name}" into primary editor',
  appToastCopiedPageFrom: 'Copied Page {page} from "{source}" into "{target}" at Page {targetPage}!',
  appToastCopyPageFailed: 'Failed to copy page across tabs.',
  appToastUnsupportedFormat: 'Unsupported file format.',
  appToastOpenedInNewTab: 'Opened "{name}" in new tab ({size})',
  appToastImportConvertFailed: 'Failed to import/convert file.',
  appToastAppendedFile: 'Converted & appended "{name}" into document',
  appToastAppendedFiles: 'Converted & appended {count} files into document',
  appToastMergeFailed: 'Could not convert or merge the selected file(s).',
  appToastSavedSignatureVault: 'Saved "{name}" to your Local Vault',
  appToastSyncedSignaturesOne: 'Synced {count} signature into Local Vault',
  appToastSyncedSignaturesMany: 'Synced {count} signatures into Local Vault',
  appToastPlacedProtectedSig: 'Placed Anti-Copy protected "{name}" (DOC#{hash}) on Page {page}!',
  appToastPlacedSig: 'Placed "{name}" on Page {page} — drag to position!',
  appToastShieldOff: 'Anti-Copy Shield turned off for this signature',
  appToastShieldSwitched: 'Switched signature shield to "{preset}" (DOC#{hash})',
  appToastSigFusedProtected: 'Signature permanently fused into page pixels with Anti-Copy & Forensic Watermark!',
  appToastSigFlattened: 'Signature permanently flattened into page stream',
  appToastAllSigsFlattened: 'All placed signatures flattened & fused into PDF',
  appToastCompressedDelta: 'Applied {preset} compression: {before} → {after} (-{pct}%)',
  appToastCompressedOptimized: 'Applied optimized PDF ({size})',
  appToastAppliedSummary: 'Applied {summary}!',
  appToastOcrEmbeddedOne: 'Embedded {mode} on {count} page!',
  appToastOcrEmbeddedMany: 'Embedded {mode} on {count} pages!',
  appToastExportedPdf: 'Exported "{name}" ({size})',
  appToastPwaInstalled: 'Installed pullMyDesk for 100% offline access!',
  appToastOpenedLinkedPdf: 'Opened linked PDF "{name}" in new tab',
  appToastJumpedCitation: 'Jumped to linked citation on Page {page}',
  appToastOpenedLayoutPdf: 'Opened layout PDF "{name}" ({size}) in new tab',
  appToastLoadedPrepress: 'Loaded vector layout "{name}" into Export & Prepress Studio (CMYK / DPI / PDF/X)',
  appToastLoadedPosterSplitter: 'Loaded "{name}" into Poster Tile Splitter!',
  appToastSavedBookmarksOne: 'Saved {count} bookmark into PDF /Outlines!',
  appToastSavedBookmarksMany: 'Saved {count} bookmarks into PDF /Outlines!',
  appToastEmbeddedNotesOne: 'Embedded {count} sticky-note comment into PDF!',
  appToastEmbeddedNotesMany: 'Embedded {count} sticky-note comments into PDF!',
  appToastBurnedMeasurementsOne: 'Burned {count} vector measurement permanently into PDF!',
  appToastBurnedMeasurementsMany: 'Burned {count} vector measurements permanently into PDF!',
  appToastBurnMeasurementsFailed: 'Failed to burn measurements.',
  appToastCreatedPdf: 'Created "{name}" ({size})',
  appToastReplacedTabUndo: '{label} ({size}) — Ctrl+Z to undo',
  appToastOpenedExportedPdf: 'Opened exported "{name}" ({size}) in new tab',
  appToastOpenedConvertedPdf: 'Opened converted PDF "{name}" in new tab ({size})',
  appToastAppendedConverted: 'Appended converted pages from "{name}"',
  appToastCreatedXeroxPdf: 'Created high-contrast scanned PDF "{name}" ({size})',
  appToastAppendedXeroxOne: 'Appended {count} scanned page into document',
  appToastAppendedXeroxMany: 'Appended {count} scanned pages into document',
  appToastOpenedMergedPdf: 'Opened merged document "{name}" ({size})',
  appToastUnlockedPdf: 'Unlocked "{name}" ({method})',
  appToastEmbeddedX509Sig: 'Embedded PKCS#7 / X.509 signature by "{signer}"',
  appToastDecryptedOpenedPdf: 'Decrypted & opened "{name}" ({method})',
  appToastOpenedExtractedPdf: 'Opened extracted PDF "{name}" ({size})',
  appToastPlacedDraggableQr: 'Placed draggable {label} on Page {page} — drag or flatten anytime!',
  appToastBurnedHighlightsOne: 'Burned {count} Multiply study highlight into PDF!',
  appToastBurnedHighlightsMany: 'Burned {count} Multiply study highlights into PDF!',
  appToastBurnHighlightsFailed: 'Failed to burn highlights.',
  appToastPrintOpenedNewTab: '{summary} — opened "{name}" in new tab!',
  appToastOpenedUpscaledPdf: 'Opened super-resolved PDF "{name}" in new tab ({size})',
  appToastAppendedUpscaledPage: 'Appended super-resolved HD page into document',
  appToastPlacedStamp: 'Placed "{label}" on Page {page} — drag or flatten anytime!',

  hubExtraCloseEsc: 'Close (Esc)',
  hubExtraCanvasBadge: 'LAYOUT',
  hubExtraFooterTools: '{count} Tools · EN / TR / DE',

  tabExtraBarAriaLabel: 'Open PDF Documents',
  tabExtraTabTitle: '{fileName} ({count}p)',
  tabExtraTabDirtyTitle: '{fileName} ({count}p) · Unsaved edits',
  tabExtraModifiedSession: 'Modified in session',
  tabExtraOpenNewTitle: 'Open in New Tab (Ctrl+T)',
  tabExtraSwapSplitTitle: 'Swap Left & Right Split Documents',
  tabExtraSplitOpenTitle: 'Split View (Ctrl+\\)',
  tabExtraSplitCloseTitle: 'Close Split (Ctrl+\\)',

  overviewExtraSelectPageTitle: 'Select page',
  overviewExtraDragReorderTitle: 'Drag to reorder page',
  overviewExtraRendering: 'Rendering…',
  overviewExtraScanBadgeTitle: 'Flat scan with no selectable text — click to run Local OCR',
  overviewExtraScanOcrBadge: 'Scan • OCR',
  overviewExtraPlacedSignaturesTitle: '{count} placed signature(s)',
  overviewExtraEditSignPageTitle: 'Edit / Sign this page',
  overviewExtraDuplicateOneTitle: 'Duplicate this page right next to it',
  overviewExtraRotate90CwTitle: 'Rotate 90° clockwise',
  overviewExtraDeleteOneTitle: 'Delete this page',
  overviewExtraMinOnePageTitle: 'At least 1 page is required',
  overviewExtraLoading: 'Loading document overview…',
  overviewExtraDuplicateSelectedTitle: 'Duplicate all selected pages (Ctrl+D)',
  overviewExtraRotateSelectedCcwTitle: 'Rotate selected pages counter-clockwise',
  overviewExtraRotateSelectedCwTitle: 'Rotate selected pages clockwise',
  overviewExtraCannotDeleteAllTitle: 'Cannot delete every page in document',
  overviewExtraDeleteSelectedTitle: 'Delete selected pages (Del)',
  overviewExtraInsertFromPdfTitle: 'Insert pages from another PDF',
  overviewExtraExtractSplitTitle: 'Extract selected pages or burst/split PDF into parts',
  overviewExtraLayoutCropTitle: 'Auto-trim white margins, Bates number, or watermark pages',
  overviewExtraUpscalerTitle: 'Super-Resolution Upscaler (2× / 3× / 4×) for blurry scans, pages & images',
  overviewExtraSendCanvasTitle: 'Send PDF pages onto the 2D Infinite Sketch Canvas as movable printout artboards',
  overviewExtraThumbSizeAria: 'Thumbnail size',

  fontVaultExtraPresetInvoice: 'Invoice / Code',
  fontVaultExtraImportFailed: 'Failed to import "{fileName}"',
  fontVaultExtraImportedOneToast: 'Imported "{name}" (.{format}) into Unicode Font Vault!',
  fontVaultExtraImportedManyToast: 'Imported {count} custom fonts into Unicode Font Vault!',
  fontVaultExtraRemovedToast: 'Removed "{name}" from Font Vault',
  fontVaultExtraDownloadUnavailableToast: 'Font binary is not available for download.',
  fontVaultExtraCloseTitle: 'Close',
  fontVaultExtraImporting: 'Importing…',
  fontVaultExtraTesterPlaceholder: 'Type Turkish, German, Cyrillic, Greek, or custom text…',
  fontVaultExtraGlyphCount: '{count} glyphs',
  fontVaultExtraDownloadTitle: 'Download {fileName}',
  fontVaultExtraDeleteTitle: 'Delete custom font',
  fontVaultExtraErrTooSmall: '"{fileName}" is too small to be a valid TrueType (.ttf) or OpenType (.otf) font.',
  fontVaultExtraErrWoff: '"{fileName}" is a web WOFF/WOFF2 font. PDF embedding requires an uncompressed TrueType (.ttf) or OpenType (.otf) font file.',
  fontVaultExtraErrTtc: '"{fileName}" is a TrueType Font Collection (.ttc). Please extract or import an individual .ttf or .otf file.',
  fontVaultExtraErrHeader: '"{fileName}" does not have a valid TrueType (.ttf) or OpenType (.otf) header.',
  fontVaultExtraErrTables: '"{fileName}" is missing required SFNT tables (head/cmap).',
  fontVaultExtraErrSaveDb: 'Failed to save font to IndexedDB.',

  canvasStudyNotebookHeading: 'ENGINEERING & STUDY NOTEBOOKS',
  canvasEngNotebookTitle: 'Engineering Lab Notebook',
  canvasEngNotebookTag: 'Graph Paper · Code · Math · Checklist',
  canvasEngNotebookCreatedToast: 'Opened Engineering Lab Notebook — double-click any card to edit or press Ctrl+V to paste screenshots & code!',
  canvasEngGridBackdrop: 'Engineering Graph Paper (5mm)',
  canvasToolTextTip: 'Text Box (T) — click or drag to place & type immediately',
  canvasToolStickyTip: 'Sticky Note (N) — pastel study callout card',
  canvasToolCodeTip: 'Code Block (C) — syntax-highlighted engineering code card',
  canvasToolMathTip: 'Math Formula (M) — LaTeX equation & symbol card',
  canvasToolChecklistTip: 'Lab Checklist (K) — interactive task list',
  canvasQuickInsertImageTip: 'Insert Picture / Diagram (or press Ctrl+V to paste screenshots directly!)',
  canvasPastedImageToast: 'Pasted image from clipboard onto Canvas!',
  canvasPastedCodeToast: 'Detected code snippet — pasted as syntax-highlighted Code Block!',
  canvasPastedTextToast: 'Pasted text note onto Canvas!',
  canvasCodeCopiedToast: 'Copied code block to clipboard!',
  canvasCopyCodeBtn: 'Copy Code',
  canvasDoneEditingBtn: 'Done',
  canvasChecklistAddPlaceholder: 'Add a task and press Enter…',
  canvasChecklistAddBtn: 'Add Task',
  canvasCodeLanguageLabel: 'Programming Language',
  canvasCodeLineNumsLabel: 'Line numbers',
  canvasInspectorCodeHeading: 'CODE BLOCK',
  canvasInspectorStickyHeading: 'STICKY NOTE',
  canvasInspectorMathHeading: 'MATH FORMULA (LaTeX)',
  canvasInspectorChecklistHeading: 'LAB & STUDY CHECKLIST',
  canvasMathPresetsHeading: 'ENGINEERING FORMULA PRESETS',

  canvasNotebooksHeading: 'NOTEBOOKS',
  canvasNewNotebookTip: 'New Notebook',
  canvasNewSectionTip: 'Add Section to Notebook',
  canvasNewPageTip: 'New Canvas Page in Section',
  canvasPageCreatedToast: 'Created new Canvas page inside section!',
  canvasToolSectionTip: 'Section / Division Frame (G) — drag rectangle to group & hold items fixed inside (searchable via Ctrl+F)',
  canvasSectionCreatedToast: 'Created Canvas Section — type a tag name (searchable with Ctrl+F) and drag it to move everything inside together!',
  canvasSectionTagPlaceholder: 'Section name / tag…',
  canvasInspectorSectionHeading: 'CANVAS SECTION / DIVISION',
  canvasSectionFitBtn: 'Fit to Contents',
  canvasSectionFitToast: 'Resized section to fit contained items!',
  canvasSectionSelectItemsBtn: 'Select Contents',
  canvasSectionDragHint: 'Dragging this section moves all items placed inside it together. Hold Alt to move only the section frame.',
  canvasFindBtn: 'Find',
  canvasFindBtnTitle: 'Search Canvas Sections, Notes & Code (Ctrl+F)',
  canvasFindPlaceholder: 'Find section tag, formula, code, or note… (Enter to jump)',
  canvasFindFilterAll: 'All',
  canvasFindFilterSections: 'Sections',
  canvasFindFilterNotes: 'Notes & Code',
  canvasFindNoMatches: 'No matching sections or items on this canvas.',
  canvasFindEmptySectionsHint: 'Type to search notes/code, or draw a Section (G) to jump between named areas.',

  canvasLayersBtn: 'Layers',
  canvasLayersBtnTitle: 'Toggle Boards & Layers Sidebar',
  canvasAttachPdfBtn: 'Attach PDF Printout',
  canvasAttachPdfHeader: 'Insert "{name}" onto 2D Canvas:',
  canvasAttachHorizontal: 'Horizontal Storyboard (All Pages)',
  canvasAttachGrid3: '3-Column Overview Grid (All Pages)',
  canvasAttachVertical: 'Vertical Study Stack (All Pages)',
  canvasAttachSelectedOnly: 'Selected Pages Only ({count})',
  canvasImportExternalBtn: 'Import External PDF or Image…',
  canvasPalmRejectBtn: 'Palm Reject',
  canvasPalmRejectOnBtn: 'Palm Reject: ON',
  canvasPalmRejectTitle: 'When ON, stylus/mouse draws ink while finger touch pans the 2D canvas without accidental palm marks',
  canvasUndoTitle: 'Undo on Canvas (Ctrl+Z)',
  canvasRedoTitle: 'Redo on Canvas (Ctrl+Y)',
  canvasBackdropSelectTitle: 'Canvas Backdrop Style',
  canvasBackdropDark: 'Sketch Dark Dot-Grid',
  canvasBackdropLight: 'macOS Light Studio',
  canvasBackdropBlueprint: 'Architectural Blueprint',
  canvasBackdropWarmPaper: 'Warm Illustration Paper',
  canvasResetZoomTitle: 'Reset to 100%',
  canvasExportPdfBtn: 'Export PDF',
  canvasInspectorBtn: 'Inspector',
  canvasInspectorBtnTitle: 'Toggle Sketch Inspector',
  canvasToolSelectTip: 'Select / Transform (V) · Double-click canvas for quick text',
  canvasToolPanTip: 'Pan Infinite Canvas (H / Space)',
  canvasToolFinelinerTip: 'Technical Fineliner Pen (D)',
  canvasToolCalligraphyTip: 'Calligraphy Nib Brush (B)',
  canvasToolMarkerTip: 'Bold Sketch Marker',
  canvasToolHighlighterTip: 'Multiply Highlighter (highlights notes & PDFs cleanly)',
  canvasToolEraserTip: 'Stroke Eraser (E)',
  canvasToolArrowTip: 'Connector Arrow (L)',
  canvasToolEyedropperTip: 'Canvas Eyedropper (I) — sample exact color from shapes or PDF printouts',
};

export const m6Tr: M6Dictionary = {
  appSplitOpenShortcutTitle: 'Bölünmüş Görünüm (Ctrl+\\)',
  appSplitCloseShortcutTitle: 'Bölmeyi Kapat (Ctrl+\\)',
  appPrintShortcutTitle: 'Yazdır, Kitapçık ve Poster (Ctrl+P)',
  appAriaWorkspace: 'Çalışma Alanı',
  appDismissScanNotice: 'Tarama bildirimini kapat',
  appSplitResizeTitle: 'Bölünmüş Görünümü yeniden boyutlandırmak için sürükleyin (50/50 sıfırlamak için çift tıklayın)',
  appAreaLedger: 'CSV Muhasebe Stüdyosu',
  appAreaViewer: 'PDF Tekil Görüntüleyici',
  appAreaModal: 'Stüdyo Penceresi',
  appLoadingLedger: 'CSV Muhasebe ve İK Bordro Stüdyosu yükleniyor…',
  appLoadingCanvas: '2D Sonsuz Çizim Tuvali yükleniyor…',
  appLoadingWorkspace: 'Çalışma Alanı yükleniyor…',
  appSigQesGovPrefix: 'QES / Kamu',
  appSigTooltipTampered: 'UYARI: Gömülü kriptografik imza doğrulaması başarısız oldu veya belge değiştirildi!',
  appSigTooltipModified: 'Kriptografik olarak imzalanmış sürüm doğrulandı; sonrasında ek güncellemeler yapılmış.',
  appSigTooltipQesGov: 'Kamu / eIDAS Nitelikli İmzası Güvenilir Kök CA ile doğrulandı.',
  appSigTooltipVerified: 'ASN.1 DER CMS ve WebCrypto RSA/ECDSA ile kriptografik olarak doğrulandı.',
  appShieldPresetNotary: 'Noter',
  appShieldPresetGuilloche: 'Banknot Giyoş',
  appShieldPresetForensic: 'Adli Koruma',
  appOcrModeSearchable: 'Aranabilir Görünmez Katman',
  appOcrModeEditable: 'Düzenlenebilir Vektör Metin',

  appHistDirectEditPage: 'Sayfa {page} üzerinde doğrudan düzenleme',
  appHistSaveFormValues: 'Etkileşimli form değerlerini kaydet',
  appHistFlattenForms: 'Form alanlarını düzleştir',
  appHistSaveFillableForms: 'Doldurulabilir AcroForm alanlarını kaydet',
  appHistRedactPagesOne: '{count} sayfada adli karartma',
  appHistRedactPagesMany: '{count} sayfada adli karartma',
  appHistDuplicatePagesOne: '{count} sayfayı çoğalt',
  appHistDuplicatePagesMany: '{count} sayfayı çoğalt',
  appHistDeletePagesOne: '{count} sayfayı sil',
  appHistDeletePagesMany: '{count} sayfayı sil',
  appHistRotatePagesOne: '{count} sayfayı döndür',
  appHistRotatePagesMany: '{count} sayfayı döndür',
  appHistMovePage: 'Sayfa {sourcePage} → {targetPage} taşı',
  appHistCopyPageFrom: '"{name}" belgesinden Sayfa {page} kopyala',
  appHistAppendFile: '{name} ekle',
  appHistAppendFiles: '{count} dosya ekle',
  appHistPlaceSignature: '"{name}" imzasını yerleştir',
  appHistFlattenSignature: 'İmzayı sayfaya düzleştir',
  appHistFlattenAllSignatures: 'Tüm imzaları düzleştir',
  appHistCompressPdf: 'PDF sıkıştır ({preset})',
  appHistOcrPagesOne: '{count} sayfada OCR ({mode})',
  appHistOcrPagesMany: '{count} sayfada OCR ({mode})',
  appHistSaveBookmarksOne: '{count} PDF yer imini kaydet',
  appHistSaveBookmarksMany: '{count} PDF yer imini kaydet',
  appHistEmbedNotesOne: '{count} yapışkan not yorumu göm',
  appHistEmbedNotesMany: '{count} yapışkan not yorumu göm',
  appHistBurnMeasurementsOne: '{count} vektör ölçümü işle',
  appHistBurnMeasurementsMany: '{count} vektör ölçümü işle',
  appHistAppendXeroxOne: '{count} taranmış sayfa ekle',
  appHistAppendXeroxMany: '{count} taranmış sayfa ekle',
  appHistX509Sign: 'Kriptografik X.509 imzası ({signer})',
  appHistBurnHighlightsOne: '{count} çalışma vurgusunu işle',
  appHistBurnHighlightsMany: '{count} çalışma vurgusunu işle',
  appHistAppendUpscaledPage: 'Süper çözünürlüklü HD sayfa ekle',

  appToastOpenedSketchBoard: '"{name}" çizim panosu açıldı',
  appToastOpenedFile: '"{name}" açıldı',
  appToastAppliedDirectEdits: 'Metin ve öğe düzenlemeleri Sayfa {page} üzerine uygulandı',
  appToastRevertedDirectEdits: 'Geçerli sayfadaki kaydedilmemiş düzenlemeler geri alındı',
  appToastFlattenedForms: 'Tüm form alanları kalıcı olarak sayfa grafiklerine düzleştirildi',
  appToastSavedFillableForms: 'Etkileşimli doldurulabilir AcroForm alanları kaydedildi',
  appToastRedactNoMatches: 'Belgede eşleşen metin bulunamadı.',
  appToastRedactMarkedOne: 'Belgede karartma için {count} eşleşme işaretlendi',
  appToastRedactMarkedMany: 'Belgede karartma için {count} eşleşme işaretlendi',
  appToastBurnedRedactions1P1T: '{pages} sayfada karartma uygulandı — alttaki {tokens} metin öğesi fiziksel olarak temizlendi!',
  appToastBurnedRedactions1PNT: '{pages} sayfada karartma uygulandı — alttaki {tokens} metin öğesi fiziksel olarak temizlendi!',
  appToastBurnedRedactionsNP1T: '{pages} sayfada karartma uygulandı — alttaki {tokens} metin öğesi fiziksel olarak temizlendi!',
  appToastBurnedRedactionsNPNT: '{pages} sayfada karartma uygulandı — alttaki {tokens} metin öğesi fiziksel olarak temizlendi!',
  appToastUndid: 'Geri alındı: {action}',
  appToastRedid: 'Yinelendi: {action}',
  appToastDuplicatedPagesOne: '{count} sayfa çoğaltıldı',
  appToastDuplicatedPagesMany: '{count} sayfa çoğaltıldı',
  appToastDuplicateFailed: 'Çoğaltma başarısız oldu',
  appToastDeletedPagesOne: '{count} sayfa silindi',
  appToastDeletedPagesMany: '{count} sayfa silindi',
  appToastCannotDeleteAllPages: 'Tüm sayfalar silinemez',
  appToastMovedPage: 'Sayfa {sourcePage} → Sayfa {targetPage} taşındı',
  appToastOpenedSplitRight: '"{name}" Sağ Bölünmüş Görünümde açıldı ({count} s.)',
  appToastClosedLastTab: 'Son sekme kapatıldı — yeni boş PDF açıldı',
  appToastDuplicatedTab: 'Sekme "{name}" olarak çoğaltıldı',
  appToastCreatedBlankTab: 'Yeni boş sekme "{name}" oluşturuldu',
  appToastSwappedSplitPrimary: '"{name}" birincil düzenleyiciye alındı',
  appToastCopiedPageFrom: '"{source}" belgesindeki Sayfa {page}, "{target}" belgesine Sayfa {targetPage} konumuna kopyalandı!',
  appToastCopyPageFailed: 'Sayfa sekmeler arasında kopyalanamadı.',
  appToastUnsupportedFormat: 'Desteklenmeyen dosya biçimi.',
  appToastOpenedInNewTab: '"{name}" yeni sekmede açıldı ({size})',
  appToastImportConvertFailed: 'Dosya içe aktarılamadı veya dönüştürülemedi.',
  appToastAppendedFile: '"{name}" dönüştürüldü ve belgeye eklendi',
  appToastAppendedFiles: '{count} dosya dönüştürüldü ve belgeye eklendi',
  appToastMergeFailed: 'Seçilen dosya veya dosyalar dönüştürülemedi ya da birleştirilemedi.',
  appToastSavedSignatureVault: '"{name}" Yerel Kasanıza kaydedildi',
  appToastSyncedSignaturesOne: '{count} imza Yerel Kasa ile eşitlendi',
  appToastSyncedSignaturesMany: '{count} imza Yerel Kasa ile eşitlendi',
  appToastPlacedProtectedSig: 'Kopyalamaya karşı korumalı "{name}" (DOC#{hash}) Sayfa {page} üzerine yerleştirildi!',
  appToastPlacedSig: '"{name}" Sayfa {page} üzerine yerleştirildi — konumlandırmak için sürükleyin!',
  appToastShieldOff: 'Bu imza için Kopyalama Koruması Kalkanı kapatıldı',
  appToastShieldSwitched: 'İmza kalkanı "{preset}" olarak değiştirildi (DOC#{hash})',
  appToastSigFusedProtected: 'İmza, Kopyalama Koruması ve Adli Filigran ile sayfa piksellerine kalıcı olarak birleştirildi!',
  appToastSigFlattened: 'İmza sayfa akışına kalıcı olarak düzleştirildi',
  appToastAllSigsFlattened: 'Yerleştirilen tüm imzalar düzleştirildi ve PDF’e işlendi',
  appToastCompressedDelta: '{preset} sıkıştırma uygulandı: {before} → {after} (-%{pct})',
  appToastCompressedOptimized: 'Optimize edilmiş PDF uygulandı ({size})',
  appToastAppliedSummary: '{summary} uygulandı!',
  appToastOcrEmbeddedOne: '{count} sayfaya {mode} gömüldü!',
  appToastOcrEmbeddedMany: '{count} sayfaya {mode} gömüldü!',
  appToastExportedPdf: '"{name}" dışa aktarıldı ({size})',
  appToastPwaInstalled: 'pullMyDesk %100 çevrimdışı erişim için yüklendi!',
  appToastOpenedLinkedPdf: 'Bağlantılı PDF "{name}" yeni sekmede açıldı',
  appToastJumpedCitation: 'Sayfa {page} üzerindeki bağlantılı alıntıya gidildi',
  appToastOpenedLayoutPdf: '"{name}" düzen PDF’i ({size}) yeni sekmede açıldı',
  appToastLoadedPrepress: 'Vektör düzeni "{name}" Dışa Aktarma ve Baskı Öncesi Stüdyosuna yüklendi (CMYK / DPI / PDF/X)',
  appToastLoadedPosterSplitter: '"{name}" Poster Döşeme Bölücüye yüklendi!',
  appToastSavedBookmarksOne: '{count} yer imi PDF /Outlines içine kaydedildi!',
  appToastSavedBookmarksMany: '{count} yer imi PDF /Outlines içine kaydedildi!',
  appToastEmbeddedNotesOne: '{count} yapışkan not yorumu PDF’e gömüldü!',
  appToastEmbeddedNotesMany: '{count} yapışkan not yorumu PDF’e gömüldü!',
  appToastBurnedMeasurementsOne: '{count} vektör ölçüm kalıcı olarak PDF’e işlendi!',
  appToastBurnedMeasurementsMany: '{count} vektör ölçüm kalıcı olarak PDF’e işlendi!',
  appToastBurnMeasurementsFailed: 'Ölçümler PDF’e işlenemedi.',
  appToastCreatedPdf: '"{name}" oluşturuldu ({size})',
  appToastReplacedTabUndo: '{label} ({size}) — Geri almak için Ctrl+Z',
  appToastOpenedExportedPdf: 'Dışa aktarılan "{name}" ({size}) yeni sekmede açıldı',
  appToastOpenedConvertedPdf: 'Dönüştürülen PDF "{name}" yeni sekmede açıldı ({size})',
  appToastAppendedConverted: '"{name}" içindeki dönüştürülen sayfalar eklendi',
  appToastCreatedXeroxPdf: 'Yüksek kontrastlı taranmış PDF "{name}" oluşturuldu ({size})',
  appToastAppendedXeroxOne: 'Belgeye {count} taranmış sayfa eklendi',
  appToastAppendedXeroxMany: 'Belgeye {count} taranmış sayfa eklendi',
  appToastOpenedMergedPdf: 'Birleştirilen belge "{name}" açıldı ({size})',
  appToastUnlockedPdf: '"{name}" kilidi açıldı ({method})',
  appToastEmbeddedX509Sig: '"{signer}" tarafından PKCS#7 / X.509 imzası gömüldü',
  appToastDecryptedOpenedPdf: '"{name}" şifresi çözüldü ve açıldı ({method})',
  appToastOpenedExtractedPdf: 'Ayıklanan PDF "{name}" açıldı ({size})',
  appToastPlacedDraggableQr: 'Sürüklenebilir {label} Sayfa {page} üzerine yerleştirildi — istediğiniz zaman sürükleyin veya düzleştirin!',
  appToastBurnedHighlightsOne: '{count} çalışma vurgusu (Multiply) PDF’e işlendi!',
  appToastBurnedHighlightsMany: '{count} çalışma vurgusu (Multiply) PDF’e işlendi!',
  appToastBurnHighlightsFailed: 'Vurgular PDF’e işlenemedi.',
  appToastPrintOpenedNewTab: '{summary} — "{name}" yeni sekmede açıldı!',
  appToastOpenedUpscaledPdf: 'Süper çözünürlüklü PDF "{name}" yeni sekmede açıldı ({size})',
  appToastAppendedUpscaledPage: 'Belgeye süper çözünürlüklü HD sayfa eklendi',
  appToastPlacedStamp: '"{label}" Sayfa {page} üzerine yerleştirildi — istediğiniz zaman sürükleyin veya düzleştirin!',

  hubExtraCloseEsc: 'Kapat (Esc)',
  hubExtraCanvasBadge: 'DÜZEN',
  hubExtraFooterTools: '{count} Araç · EN / TR / DE',

  tabExtraBarAriaLabel: 'Açık PDF Belgeleri',
  tabExtraTabTitle: '{fileName} ({count} s.)',
  tabExtraTabDirtyTitle: '{fileName} ({count} s.) · Kaydedilmemiş değişiklikler',
  tabExtraModifiedSession: 'Bu oturumda değiştirildi',
  tabExtraOpenNewTitle: 'Yeni Sekmede Aç (Ctrl+T)',
  tabExtraSwapSplitTitle: 'Sol ve Sağ Bölünmüş Belgeleri Değiştir',
  tabExtraSplitOpenTitle: 'Bölünmüş Görünüm (Ctrl+\\)',
  tabExtraSplitCloseTitle: 'Bölmeyi Kapat (Ctrl+\\)',

  overviewExtraSelectPageTitle: 'Sayfayı seç',
  overviewExtraDragReorderTitle: 'Sayfayı yeniden sıralamak için sürükleyin',
  overviewExtraRendering: 'Oluşturuluyor…',
  overviewExtraScanBadgeTitle: 'Seçilebilir metin içermeyen düz tarama — Yerel OCR çalıştırmak için tıklayın',
  overviewExtraScanOcrBadge: 'Tarama • OCR',
  overviewExtraPlacedSignaturesTitle: '{count} yerleştirilmiş imza',
  overviewExtraEditSignPageTitle: 'Bu sayfayı düzenle / imzala',
  overviewExtraDuplicateOneTitle: 'Bu sayfayı hemen yanına çoğalt',
  overviewExtraRotate90CwTitle: 'Saat yönünde 90° döndür',
  overviewExtraDeleteOneTitle: 'Bu sayfayı sil',
  overviewExtraMinOnePageTitle: 'En az 1 sayfa gereklidir',
  overviewExtraLoading: 'Belge genel bakışı yükleniyor…',
  overviewExtraDuplicateSelectedTitle: 'Seçili tüm sayfaları çoğalt (Ctrl+D)',
  overviewExtraRotateSelectedCcwTitle: 'Seçili sayfaları saat yönünün tersine döndür',
  overviewExtraRotateSelectedCwTitle: 'Seçili sayfaları saat yönünde döndür',
  overviewExtraCannotDeleteAllTitle: 'Belgedeki tüm sayfalar silinemez',
  overviewExtraDeleteSelectedTitle: 'Seçili sayfaları sil (Del)',
  overviewExtraInsertFromPdfTitle: 'Başka bir PDF’den sayfa ekle',
  overviewExtraExtractSplitTitle: 'Seçili sayfaları ayıkla veya PDF’i parçalara böl',
  overviewExtraLayoutCropTitle: 'Beyaz kenar boşluklarını kırp, Bates numarası veya filigran ekle',
  overviewExtraUpscalerTitle: 'Bulanık taramalar, sayfalar ve görseller için Süper Çözünürlük Yükseltici (2× / 3× / 4×)',
  overviewExtraSendCanvasTitle: 'PDF sayfalarını taşınabilir çıktı panoları olarak 2D Sonsuz Çizim Tuvaline gönder',
  overviewExtraThumbSizeAria: 'Küçük resim boyutu',

  fontVaultExtraPresetInvoice: 'Fatura / Kod',
  fontVaultExtraImportFailed: '"{fileName}" içe aktarılamadı',
  fontVaultExtraImportedOneToast: '"{name}" (.{format}) Unicode Yazı Tipi Kasasına aktarıldı!',
  fontVaultExtraImportedManyToast: '{count} özel yazı tipi Unicode Yazı Tipi Kasasına aktarıldı!',
  fontVaultExtraRemovedToast: '"{name}" Yazı Tipi Kasasından kaldırıldı',
  fontVaultExtraDownloadUnavailableToast: 'Yazı tipi dosyası indirilmeye hazır değil.',
  fontVaultExtraCloseTitle: 'Kapat',
  fontVaultExtraImporting: 'İçe aktarılıyor…',
  fontVaultExtraTesterPlaceholder: 'Türkçe, Almanca, Kiril, Yunanca veya özel metin yazın…',
  fontVaultExtraGlyphCount: '{count} glif',
  fontVaultExtraDownloadTitle: '{fileName} dosyasını indir',
  fontVaultExtraDeleteTitle: 'Özel yazı tipini sil',
  fontVaultExtraErrTooSmall: '"{fileName}" geçerli bir TrueType (.ttf) veya OpenType (.otf) yazı tipi için çok küçük.',
  fontVaultExtraErrWoff: '"{fileName}" bir web WOFF/WOFF2 yazı tipidir. PDF gömme işlemi için sıkıştırılmamış TrueType (.ttf) veya OpenType (.otf) dosyası gerekir.',
  fontVaultExtraErrTtc: '"{fileName}" bir TrueType Yazı Tipi Koleksiyonudur (.ttc). Lütfen tekil bir .ttf veya .otf dosyası ayıklayıp içe aktarın.',
  fontVaultExtraErrHeader: '"{fileName}" geçerli bir TrueType (.ttf) veya OpenType (.otf) üstbilgisine sahip değil.',
  fontVaultExtraErrTables: '"{fileName}" gerekli SFNT tablolarını (head/cmap) içermiyor.',
  fontVaultExtraErrSaveDb: 'Yazı tipi IndexedDB veritabanına kaydedilemedi.',

  canvasStudyNotebookHeading: 'MÜHENDİSLİK VE DERS DEFTERLERİ',
  canvasEngNotebookTitle: 'Mühendislik Laboratuvar Defteri',
  canvasEngNotebookTag: 'Milimetrik Kağıt · Kod · Matematik · Liste',
  canvasEngNotebookCreatedToast: 'Mühendislik Laboratuvar Defteri açıldı — düzenlemek için herhangi bir karta çift tıklayın veya Ctrl+V ile ekran görüntüsü/kod yapıştırın!',
  canvasEngGridBackdrop: 'Mühendislik Milimetrik Kağıdı (5mm)',
  canvasToolTextTip: 'Metin Kutusu (T) — yerleştirmek ve hemen yazmak için tıklayın veya sürükleyin',
  canvasToolStickyTip: 'Yapışkan Not (N) — pastel ders notu kartı',
  canvasToolCodeTip: 'Kod Bloğu (C) — sözdizimi vurgulu mühendislik kod kartı',
  canvasToolMathTip: 'Matematik Formülü (M) — LaTeX denklem ve sembol kartı',
  canvasToolChecklistTip: 'Görev Listesi (K) — etkileşimli kontrol listesi',
  canvasQuickInsertImageTip: 'Görsel / Diyagram Ekle (veya ekran görüntüsünü doğrudan Ctrl+V ile yapıştırın!)',
  canvasPastedImageToast: 'Panodaki görsel tuvale yapıştırıldı!',
  canvasPastedCodeToast: 'Kod parçacığı algılandı — sözdizimi vurgulu Kod Bloğu olarak yapıştırıldı!',
  canvasPastedTextToast: 'Metin notu tuvale yapıştırıldı!',
  canvasCodeCopiedToast: 'Kod bloğu panoya kopyalandı!',
  canvasCopyCodeBtn: 'Kodu Kopyala',
  canvasDoneEditingBtn: 'Bitti',
  canvasChecklistAddPlaceholder: 'Görev ekleyin ve Enter\'a basın…',
  canvasChecklistAddBtn: 'Görev Ekle',
  canvasCodeLanguageLabel: 'Programlama Dili',
  canvasCodeLineNumsLabel: 'Satır numaraları',
  canvasInspectorCodeHeading: 'KOD BLOĞU',
  canvasInspectorStickyHeading: 'YAPIŞKAN NOT',
  canvasInspectorMathHeading: 'MATEMATİK FORMÜLÜ (LaTeX)',
  canvasInspectorChecklistHeading: 'LAB VE DERS LİSTESİ',
  canvasMathPresetsHeading: 'MÜHENDİSLİK FORMÜL ŞABLONLARI',

  canvasNotebooksHeading: 'DEFTERLER',
  canvasNewNotebookTip: 'Yeni Defter',
  canvasNewSectionTip: 'Deftere Bölüm Ekle',
  canvasNewPageTip: 'Bölüme Yeni Tuval Sayfası Ekle',
  canvasPageCreatedToast: 'Bölüm içinde yeni tuval sayfası oluşturuldu!',
  canvasToolSectionTip: 'Bölüm / Alan Çerçevesi (G) — içine konulan öğeleri sabit tutan dikdörtgen alan çizin (Ctrl+F ile aranabilir)',
  canvasSectionCreatedToast: 'Tuval Bölümü oluşturuldu — Ctrl+F ile aranacak bir ad yazın; sürüklediğinizde içindeki her şey birlikte taşınır!',
  canvasSectionTagPlaceholder: 'Bölüm adı / etiketi…',
  canvasInspectorSectionHeading: 'TUVAL BÖLÜMÜ / ALAN',
  canvasSectionFitBtn: 'İçeriğe Sığdır',
  canvasSectionFitToast: 'Bölüm, içindeki öğelere göre boyutlandırıldı!',
  canvasSectionSelectItemsBtn: 'İçeriği Seç',
  canvasSectionDragHint: 'Bu bölümü sürüklediğinizde içindeki tüm öğeler birlikte taşınır. Yalnızca çerçeveyi taşımak için Alt tuşunu basılı tutun.',
  canvasFindBtn: 'Bul',
  canvasFindBtnTitle: 'Tuval Bölümlerinde, Notlarda ve Kodlarda Ara (Ctrl+F)',
  canvasFindPlaceholder: 'Bölüm etiketi, formül, kod veya not ara… (Gitmek için Enter)',
  canvasFindFilterAll: 'Tümü',
  canvasFindFilterSections: 'Bölümler',
  canvasFindFilterNotes: 'Notlar ve Kod',
  canvasFindNoMatches: 'Bu tuvalde eşleşen bölüm veya öğe bulunamadı.',
  canvasFindEmptySectionsHint: 'Not/kod aramak için yazın veya adlandırılmış alanlar arasında atlamak için bir Bölüm (G) çizin.',

  canvasLayersBtn: 'Katmanlar',
  canvasLayersBtnTitle: 'Defterler ve Katmanlar Kenar Çubuğunu Aç/Kapat',
  canvasAttachPdfBtn: 'PDF Çıktısı Ekle',
  canvasAttachPdfHeader: '"{name}" belgesini 2D Tuvale ekle:',
  canvasAttachHorizontal: 'Yatay Şerit (Tüm Sayfalar)',
  canvasAttachGrid3: '3 Sütunlu Genel Bakış Izgarası (Tüm Sayfalar)',
  canvasAttachVertical: 'Dikey Çalışma Yığını (Tüm Sayfalar)',
  canvasAttachSelectedOnly: 'Yalnızca Seçili Sayfalar ({count})',
  canvasImportExternalBtn: 'Harici PDF veya Görsel İçe Aktar…',
  canvasPalmRejectBtn: 'Avuç İçi Engelleme',
  canvasPalmRejectOnBtn: 'Avuç İçi Engelleme: AÇIK',
  canvasPalmRejectTitle: 'AÇIK olduğunda kalem veya fareyle çizim yapılırken parmak dokunuşu 2D tuvali kaydırır; istenmeyen avuç içi izleri oluşmaz',
  canvasUndoTitle: 'Tuvalde Geri Al (Ctrl+Z)',
  canvasRedoTitle: 'Tuvalde Yinele (Ctrl+Y)',
  canvasBackdropSelectTitle: 'Tuval Arka Plan Stili',
  canvasBackdropDark: 'Koyu Noktalı Eskiz Izgarası',
  canvasBackdropLight: 'macOS Açık Stüdyo',
  canvasBackdropBlueprint: 'Mimari Teknik Çizim',
  canvasBackdropWarmPaper: 'Sıcak İllüstrasyon Kağıdı',
  canvasResetZoomTitle: '%100\'e Sıfırla',
  canvasExportPdfBtn: 'PDF Dışa Aktar',
  canvasInspectorBtn: 'Denetçi',
  canvasInspectorBtnTitle: 'Eskiz Denetçisini Aç/Kapat',
  canvasToolSelectTip: 'Seç / Dönüştür (V) · Hızlı metin için tuvale çift tıklayın',
  canvasToolPanTip: 'Sonsuz Tuvali Kaydır (H / Boşluk)',
  canvasToolFinelinerTip: 'Teknik İnce Uçlu Kalem (D)',
  canvasToolCalligraphyTip: 'Kaligrafi Uçlu Fırça (B)',
  canvasToolMarkerTip: 'Kalın Eskiz Keçeli Kalemi',
  canvasToolHighlighterTip: 'Yarı Saydam Fosforlu Kalem (notları ve PDF\'leri temiz şekilde vurgular)',
  canvasToolEraserTip: 'Çizgi Silgisi (E)',
  canvasToolArrowTip: 'Bağlantı Oku (L)',
  canvasToolEyedropperTip: 'Tuval Damlalığı (I) — şekillerden veya PDF çıktılarından tam renk alın',
};

export const m6De: M6Dictionary = {
  appSplitOpenShortcutTitle: 'Geteilte Ansicht (Strg+\\)',
  appSplitCloseShortcutTitle: 'Teilung schließen (Strg+\\)',
  appPrintShortcutTitle: 'Drucken, Broschüre & Poster (Strg+P)',
  appAriaWorkspace: 'Arbeitsbereich',
  appDismissScanNotice: 'Scan-Hinweis schließen',
  appSplitResizeTitle: 'Ziehen, um die geteilte Ansicht anzupassen (Doppelklick für 50/50)',
  appAreaLedger: 'CSV-Buchhaltungsstudio',
  appAreaViewer: 'PDF-Einzelansicht',
  appAreaModal: 'Studio-Dialog',
  appLoadingLedger: 'CSV-Buchhaltungs- & Lohnstudio wird geladen…',
  appLoadingCanvas: 'Unendliche 2D-Zeichenleinwand wird geladen…',
  appLoadingWorkspace: 'Arbeitsbereich wird geladen…',
  appSigQesGovPrefix: 'QES / Behörde',
  appSigTooltipTampered: 'WARNUNG: Die Prüfung der eingebetteten kryptografischen Signatur ist fehlgeschlagen oder das Dokument wurde manipuliert!',
  appSigTooltipModified: 'Kryptografisch signierte Revision verifiziert; nachfolgende inkrementelle Änderungen wurden angehängt.',
  appSigTooltipQesGov: 'Staatliche / eIDAS-qualifizierte Signatur gegen vertrauenswürdige Stamm-CA verifiziert.',
  appSigTooltipVerified: 'Kryptografisch verifiziert über ASN.1 DER CMS & WebCrypto RSA/ECDSA.',
  appShieldPresetNotary: 'Notar',
  appShieldPresetGuilloche: 'Banknoten-Guilloché',
  appShieldPresetForensic: 'Forensisch',
  appOcrModeSearchable: 'Durchsuchbare unsichtbare Ebene',
  appOcrModeEditable: 'Bearbeitbarer Vektortext',

  appHistDirectEditPage: 'Direktbearbeitung auf Seite {page}',
  appHistSaveFormValues: 'Interaktive Formularwerte speichern',
  appHistFlattenForms: 'Formularfelder fixieren',
  appHistSaveFillableForms: 'Ausfüllbare AcroForm-Felder speichern',
  appHistRedactPagesOne: 'Forensische Schwärzung auf {count} Seite',
  appHistRedactPagesMany: 'Forensische Schwärzung auf {count} Seiten',
  appHistDuplicatePagesOne: '{count} Seite duplizieren',
  appHistDuplicatePagesMany: '{count} Seiten duplizieren',
  appHistDeletePagesOne: '{count} Seite löschen',
  appHistDeletePagesMany: '{count} Seiten löschen',
  appHistRotatePagesOne: '{count} Seite drehen',
  appHistRotatePagesMany: '{count} Seiten drehen',
  appHistMovePage: 'Seite {sourcePage} nach {targetPage} verschieben',
  appHistCopyPageFrom: 'Seite {page} aus „{name}“ kopieren',
  appHistAppendFile: '{name} anhängen',
  appHistAppendFiles: '{count} Dateien anhängen',
  appHistPlaceSignature: 'Signatur „{name}“ platzieren',
  appHistFlattenSignature: 'Signatur auf Seite fixieren',
  appHistFlattenAllSignatures: 'Alle Signaturen fixieren',
  appHistCompressPdf: 'PDF komprimieren ({preset})',
  appHistOcrPagesOne: 'OCR ({mode}) auf {count} Seite',
  appHistOcrPagesMany: 'OCR ({mode}) auf {count} Seiten',
  appHistSaveBookmarksOne: '{count} PDF-Lesezeichen speichern',
  appHistSaveBookmarksMany: '{count} PDF-Lesezeichen speichern',
  appHistEmbedNotesOne: '{count} Haftnotiz-Kommentar einbetten',
  appHistEmbedNotesMany: '{count} Haftnotiz-Kommentare einbetten',
  appHistBurnMeasurementsOne: '{count} Vektormessung einbrennen',
  appHistBurnMeasurementsMany: '{count} Vektormessungen einbrennen',
  appHistAppendXeroxOne: '{count} Scanseite anhängen',
  appHistAppendXeroxMany: '{count} Scanseiten anhängen',
  appHistX509Sign: 'Kryptografische X.509-Signatur ({signer})',
  appHistBurnHighlightsOne: '{count} Lernmarkierung einbrennen',
  appHistBurnHighlightsMany: '{count} Lernmarkierungen einbrennen',
  appHistAppendUpscaledPage: 'Hochskalierte HD-Seite anhängen',

  appToastOpenedSketchBoard: 'Zeichenboard „{name}“ geöffnet',
  appToastOpenedFile: '„{name}“ geöffnet',
  appToastAppliedDirectEdits: 'Text- und Objektänderungen auf Seite {page} angewendet',
  appToastRevertedDirectEdits: 'Nicht übernommene Änderungen auf der aktuellen Seite verworfen',
  appToastFlattenedForms: 'Alle Formularfelder dauerhaft in die Seitengrafik eingebettet',
  appToastSavedFillableForms: 'Interaktive ausfüllbare AcroForm-Felder gespeichert',
  appToastRedactNoMatches: 'Keine übereinstimmenden Textstellen im Dokument gefunden.',
  appToastRedactMarkedOne: '{count} Treffer im Dokument zur Schwärzung markiert',
  appToastRedactMarkedMany: '{count} Treffer im Dokument zur Schwärzung markiert',
  appToastBurnedRedactions1P1T: 'Schwärzung auf {pages} Seite angewendet — {tokens} zugrunde liegendes Text-Token physisch entfernt!',
  appToastBurnedRedactions1PNT: 'Schwärzung auf {pages} Seite angewendet — {tokens} zugrunde liegende Text-Tokens physisch entfernt!',
  appToastBurnedRedactionsNP1T: 'Schwärzung auf {pages} Seiten angewendet — {tokens} zugrunde liegendes Text-Token physisch entfernt!',
  appToastBurnedRedactionsNPNT: 'Schwärzung auf {pages} Seiten angewendet — {tokens} zugrunde liegende Text-Tokens physisch entfernt!',
  appToastUndid: 'Rückgängig: {action}',
  appToastRedid: 'Wiederholt: {action}',
  appToastDuplicatedPagesOne: '{count} Seite dupliziert',
  appToastDuplicatedPagesMany: '{count} Seiten dupliziert',
  appToastDuplicateFailed: 'Duplizieren fehlgeschlagen',
  appToastDeletedPagesOne: '{count} Seite gelöscht',
  appToastDeletedPagesMany: '{count} Seiten gelöscht',
  appToastCannotDeleteAllPages: 'Es können nicht alle Seiten gelöscht werden',
  appToastMovedPage: 'Seite {sourcePage} → Seite {targetPage} verschoben',
  appToastOpenedSplitRight: '„{name}“ in der rechten geteilten Ansicht geöffnet ({count} S.)',
  appToastClosedLastTab: 'Letzten Tab geschlossen — neues leeres PDF geöffnet',
  appToastDuplicatedTab: 'Tab als „{name}“ dupliziert',
  appToastCreatedBlankTab: 'Neuer leerer Tab „{name}“ erstellt',
  appToastSwappedSplitPrimary: '„{name}“ in den Haupteditor gewechselt',
  appToastCopiedPageFrom: 'Seite {page} aus „{source}“ in „{target}“ auf Seite {targetPage} kopiert!',
  appToastCopyPageFailed: 'Seite konnte nicht tabübergreifend kopiert werden.',
  appToastUnsupportedFormat: 'Nicht unterstütztes Dateiformat.',
  appToastOpenedInNewTab: '„{name}“ in neuem Tab geöffnet ({size})',
  appToastImportConvertFailed: 'Datei konnte nicht importiert/konvertiert werden.',
  appToastAppendedFile: '„{name}“ konvertiert und an das Dokument angehängt',
  appToastAppendedFiles: '{count} Dateien konvertiert und an das Dokument angehängt',
  appToastMergeFailed: 'Ausgewählte Datei(en) konnten nicht konvertiert oder zusammengeführt werden.',
  appToastSavedSignatureVault: '„{name}“ in Ihrem lokalen Tresor gespeichert',
  appToastSyncedSignaturesOne: '{count} Signatur in den lokalen Tresor synchronisiert',
  appToastSyncedSignaturesMany: '{count} Signaturen in den lokalen Tresor synchronisiert',
  appToastPlacedProtectedSig: 'Kopiergeschützte Signatur „{name}“ (DOC#{hash}) auf Seite {page} platziert!',
  appToastPlacedSig: '„{name}“ auf Seite {page} platziert — zum Positionieren ziehen!',
  appToastShieldOff: 'Kopierschutz-Schild für diese Signatur deaktiviert',
  appToastShieldSwitched: 'Signaturschutz auf „{preset}“ umgestellt (DOC#{hash})',
  appToastSigFusedProtected: 'Signatur dauerhaft mit Kopierschutz & forensischem Wasserzeichen in die Seitenpixel eingebettet!',
  appToastSigFlattened: 'Signatur dauerhaft in den Seiteninhalt eingebettet',
  appToastAllSigsFlattened: 'Alle platzierten Signaturen fixiert & in das PDF eingebettet',
  appToastCompressedDelta: '{preset}-Komprimierung angewendet: {before} → {after} (-{pct} %)',
  appToastCompressedOptimized: 'Optimiertes PDF angewendet ({size})',
  appToastAppliedSummary: '{summary} angewendet!',
  appToastOcrEmbeddedOne: '{mode} auf {count} Seite eingebettet!',
  appToastOcrEmbeddedMany: '{mode} auf {count} Seiten eingebettet!',
  appToastExportedPdf: '„{name}“ exportiert ({size})',
  appToastPwaInstalled: 'pullMyDesk für 100 % Offline-Zugriff installiert!',
  appToastOpenedLinkedPdf: 'Verknüpftes PDF „{name}“ in neuem Tab geöffnet',
  appToastJumpedCitation: 'Zum verknüpften Zitat auf Seite {page} gesprungen',
  appToastOpenedLayoutPdf: 'Layout-PDF „{name}“ ({size}) in neuem Tab geöffnet',
  appToastLoadedPrepress: 'Vektorlayout „{name}“ in das Export- & Druckvorstufen-Studio geladen (CMYK / DPI / PDF/X)',
  appToastLoadedPosterSplitter: '„{name}“ in den Poster-Raster-Teiler geladen!',
  appToastSavedBookmarksOne: '{count} Lesezeichen in PDF /Outlines gespeichert!',
  appToastSavedBookmarksMany: '{count} Lesezeichen in PDF /Outlines gespeichert!',
  appToastEmbeddedNotesOne: '{count} Haftnotiz-Kommentar in das PDF eingebettet!',
  appToastEmbeddedNotesMany: '{count} Haftnotiz-Kommentare in das PDF eingebettet!',
  appToastBurnedMeasurementsOne: '{count} Vektormessung dauerhaft in das PDF eingebrannt!',
  appToastBurnedMeasurementsMany: '{count} Vektormessungen dauerhaft in das PDF eingebrannt!',
  appToastBurnMeasurementsFailed: 'Messungen konnten nicht eingebrannt werden.',
  appToastCreatedPdf: '„{name}“ erstellt ({size})',
  appToastReplacedTabUndo: '{label} ({size}) — Strg+Z zum Rückgängigmachen',
  appToastOpenedExportedPdf: 'Exportiertes „{name}“ ({size}) in neuem Tab geöffnet',
  appToastOpenedConvertedPdf: 'Konvertiertes PDF „{name}“ in neuem Tab geöffnet ({size})',
  appToastAppendedConverted: 'Konvertierte Seiten aus „{name}“ angehängt',
  appToastCreatedXeroxPdf: 'Kontrastreiches Scan-PDF „{name}“ erstellt ({size})',
  appToastAppendedXeroxOne: '{count} Scanseite an das Dokument angehängt',
  appToastAppendedXeroxMany: '{count} Scanseiten an das Dokument angehängt',
  appToastOpenedMergedPdf: 'Zusammengeführtes Dokument „{name}“ geöffnet ({size})',
  appToastUnlockedPdf: '„{name}“ entsperrt ({method})',
  appToastEmbeddedX509Sig: 'PKCS#7- / X.509-Signatur von „{signer}“ eingebettet',
  appToastDecryptedOpenedPdf: '„{name}“ entschlüsselt & geöffnet ({method})',
  appToastOpenedExtractedPdf: 'Extrahiertes PDF „{name}“ geöffnet ({size})',
  appToastPlacedDraggableQr: 'Verschiebbares Element „{label}“ auf Seite {page} platziert — jederzeit verschieben oder fixieren!',
  appToastBurnedHighlightsOne: '{count} Lernmarkierung (Multiplizieren) in das PDF eingebrannt!',
  appToastBurnedHighlightsMany: '{count} Lernmarkierungen (Multiplizieren) in das PDF eingebrannt!',
  appToastBurnHighlightsFailed: 'Markierungen konnten nicht eingebrannt werden.',
  appToastPrintOpenedNewTab: '{summary} — „{name}“ in neuem Tab geöffnet!',
  appToastOpenedUpscaledPdf: 'Hochskaliertes PDF „{name}“ in neuem Tab geöffnet ({size})',
  appToastAppendedUpscaledPage: 'Hochskalierte HD-Seite an das Dokument angehängt',
  appToastPlacedStamp: '„{label}“ auf Seite {page} platziert — jederzeit verschieben oder fixieren!',

  hubExtraCloseEsc: 'Schließen (Esc)',
  hubExtraCanvasBadge: 'SEITENLAYOUT',
  hubExtraFooterTools: '{count} Werkzeuge · EN / TR / DE',

  tabExtraBarAriaLabel: 'Geöffnete PDF-Dokumente',
  tabExtraTabTitle: '{fileName} ({count} S.)',
  tabExtraTabDirtyTitle: '{fileName} ({count} S.) · Ungespeicherte Änderungen',
  tabExtraModifiedSession: 'In dieser Sitzung geändert',
  tabExtraOpenNewTitle: 'In neuem Tab öffnen (Strg+T)',
  tabExtraSwapSplitTitle: 'Linkes und rechtes geteiltes Dokument tauschen',
  tabExtraSplitOpenTitle: 'Geteilte Ansicht (Strg+\\)',
  tabExtraSplitCloseTitle: 'Teilung schließen (Strg+\\)',

  overviewExtraSelectPageTitle: 'Seite auswählen',
  overviewExtraDragReorderTitle: 'Ziehen, um Seite neu anzuordnen',
  overviewExtraRendering: 'Wird gerendert…',
  overviewExtraScanBadgeTitle: 'Flacher Scan ohne auswählbaren Text — klicken für lokales OCR',
  overviewExtraScanOcrBadge: 'Gescannt • OCR',
  overviewExtraPlacedSignaturesTitle: '{count} platzierte Signatur(en)',
  overviewExtraEditSignPageTitle: 'Diese Seite bearbeiten / signieren',
  overviewExtraDuplicateOneTitle: 'Diese Seite direkt daneben duplizieren',
  overviewExtraRotate90CwTitle: 'Um 90° im Uhrzeigersinn drehen',
  overviewExtraDeleteOneTitle: 'Diese Seite löschen',
  overviewExtraMinOnePageTitle: 'Mindestens 1 Seite ist erforderlich',
  overviewExtraLoading: 'Dokumentübersicht wird geladen…',
  overviewExtraDuplicateSelectedTitle: 'Alle ausgewählten Seiten duplizieren (Strg+D)',
  overviewExtraRotateSelectedCcwTitle: 'Ausgewählte Seiten gegen den Uhrzeigersinn drehen',
  overviewExtraRotateSelectedCwTitle: 'Ausgewählte Seiten im Uhrzeigersinn drehen',
  overviewExtraCannotDeleteAllTitle: 'Es können nicht alle Seiten im Dokument gelöscht werden',
  overviewExtraDeleteSelectedTitle: 'Ausgewählte Seiten löschen (Entf)',
  overviewExtraInsertFromPdfTitle: 'Seiten aus einem anderen PDF einfügen',
  overviewExtraExtractSplitTitle: 'Ausgewählte Seiten extrahieren oder PDF in Teile aufteilen',
  overviewExtraLayoutCropTitle: 'Weiße Ränder automatisch zuschneiden, Bates-Nummern oder Wasserzeichen einfügen',
  overviewExtraUpscalerTitle: 'Super-Resolution Upscaler (2× / 3× / 4×) für unscharfe Scans, Seiten & Bilder',
  overviewExtraSendCanvasTitle: 'PDF-Seiten als bewegliche Druck-Zeichenflächen auf die unendliche 2D-Zeichenleinwand senden',
  overviewExtraThumbSizeAria: 'Miniaturgröße',

  fontVaultExtraPresetInvoice: 'Rechnung / Code',
  fontVaultExtraImportFailed: '„{fileName}“ konnte nicht importiert werden',
  fontVaultExtraImportedOneToast: '„{name}“ (.{format}) in den Unicode-Schriftarten-Tresor importiert!',
  fontVaultExtraImportedManyToast: '{count} benutzerdefinierte Schriften in den Unicode-Schriftarten-Tresor importiert!',
  fontVaultExtraRemovedToast: '„{name}“ aus dem Schriftarten-Tresor entfernt',
  fontVaultExtraDownloadUnavailableToast: 'Die Schriftdatei ist für den Download nicht verfügbar.',
  fontVaultExtraCloseTitle: 'Schließen',
  fontVaultExtraImporting: 'Wird importiert…',
  fontVaultExtraTesterPlaceholder: 'Türkischen, deutschen, kyrillischen, griechischen oder eigenen Text eingeben…',
  fontVaultExtraGlyphCount: '{count} Glyphen',
  fontVaultExtraDownloadTitle: '{fileName} herunterladen',
  fontVaultExtraDeleteTitle: 'Benutzerdefinierte Schrift löschen',
  fontVaultExtraErrTooSmall: '„{fileName}“ ist zu klein für eine gültige TrueType- (.ttf) oder OpenType- (.otf) Schriftart.',
  fontVaultExtraErrWoff: '„{fileName}“ ist eine Web-WOFF/WOFF2-Schriftart. Für die PDF-Einbettung ist eine unkomprimierte TrueType- (.ttf) oder OpenType- (.otf) Datei erforderlich.',
  fontVaultExtraErrTtc: '„{fileName}“ ist eine TrueType-Schriftsammlung (.ttc). Bitte extrahieren oder importieren Sie eine einzelne .ttf- oder .otf-Datei.',
  fontVaultExtraErrHeader: '„{fileName}“ besitzt keinen gültigen TrueType- (.ttf) oder OpenType- (.otf) Header.',
  fontVaultExtraErrTables: 'In „{fileName}“ fehlen erforderliche SFNT-Tabellen (head/cmap).',
  fontVaultExtraErrSaveDb: 'Schriftart konnte nicht in IndexedDB gespeichert werden.',

  canvasStudyNotebookHeading: 'INGENIEUR- & STUDIENNOTIZBÜCHER',
  canvasEngNotebookTitle: 'Ingenieur-Labornotizbuch',
  canvasEngNotebookTag: 'Millimeterpapier · Code · Mathe · Checkliste',
  canvasEngNotebookCreatedToast: 'Ingenieur-Labornotizbuch geöffnet — zum Bearbeiten doppelt auf eine Karte klicken oder Strg+V für Screenshots & Code drücken!',
  canvasEngGridBackdrop: 'Ingenieur-Millimeterpapier (5 mm)',
  canvasToolTextTip: 'Textfeld (T) — klicken oder ziehen und sofort schreiben',
  canvasToolStickyTip: 'Haftnotiz (N) — pastellfarbene Lernnotiz',
  canvasToolCodeTip: 'Codeblock (C) — Codekarte mit Syntaxhervorhebung',
  canvasToolMathTip: 'Mathe-Formel (M) — LaTeX-Gleichung & Symbolkarte',
  canvasToolChecklistTip: 'Labor-Checkliste (K) — interaktive Aufgabenliste',
  canvasQuickInsertImageTip: 'Bild / Diagramm einfügen (oder Screenshots direkt mit Strg+V einfügen!)',
  canvasPastedImageToast: 'Bild aus der Zwischenablage auf die Leinwand eingefügt!',
  canvasPastedCodeToast: 'Code erkannt — als Codeblock mit Syntaxhervorhebung eingefügt!',
  canvasPastedTextToast: 'Textnotiz auf die Leinwand eingefügt!',
  canvasCodeCopiedToast: 'Codeblock in die Zwischenablage kopiert!',
  canvasCopyCodeBtn: 'Code kopieren',
  canvasDoneEditingBtn: 'Fertig',
  canvasChecklistAddPlaceholder: 'Aufgabe eingeben und Enter drücken…',
  canvasChecklistAddBtn: 'Aufgabe',
  canvasCodeLanguageLabel: 'Programmiersprache',
  canvasCodeLineNumsLabel: 'Zeilennummern',
  canvasInspectorCodeHeading: 'CODEBLOCK',
  canvasInspectorStickyHeading: 'HAFTNOTIZ',
  canvasInspectorMathHeading: 'MATHE-FORMEL (LaTeX)',
  canvasInspectorChecklistHeading: 'LABOR- & LERNCHECKLISTE',
  canvasMathPresetsHeading: 'INGENIEUR-FORMELVORLAGEN',

  canvasNotebooksHeading: 'NOTIZBÜCHER',
  canvasNewNotebookTip: 'Neues Notizbuch',
  canvasNewSectionTip: 'Abschnitt zum Notizbuch hinzufügen',
  canvasNewPageTip: 'Neue Leinwand-Seite im Abschnitt',
  canvasPageCreatedToast: 'Neue Leinwand-Seite im Abschnitt erstellt!',
  canvasToolSectionTip: 'Abschnitts- / Bereichsrahmen (G) — Rechteck ziehen, das Elemente darin fixiert hält (durchsuchbar per Strg+F)',
  canvasSectionCreatedToast: 'Leinwand-Abschnitt erstellt — Namen/Tag eingeben (per Strg+F findbar); beim Ziehen bewegt sich der gesamte Inhalt mit!',
  canvasSectionTagPlaceholder: 'Abschnittsname / Tag…',
  canvasInspectorSectionHeading: 'LEINWAND-ABSCHNITT / BEREICH',
  canvasSectionFitBtn: 'An Inhalt anpassen',
  canvasSectionFitToast: 'Abschnitt an enthaltene Elemente angepasst!',
  canvasSectionSelectItemsBtn: 'Inhalt auswählen',
  canvasSectionDragHint: 'Beim Ziehen dieses Abschnitts werden alle darin platzierten Elemente mitbewegt. Alt gedrückt halten, um nur den Rahmen zu verschieben.',
  canvasFindBtn: 'Suchen',
  canvasFindBtnTitle: 'Leinwand-Abschnitte, Notizen & Code durchsuchen (Strg+F)',
  canvasFindPlaceholder: 'Abschnittstag, Formel, Code oder Notiz suchen… (Enter zum Springen)',
  canvasFindFilterAll: 'Alle',
  canvasFindFilterSections: 'Abschnitte',
  canvasFindFilterNotes: 'Notizen & Code',
  canvasFindNoMatches: 'Keine passenden Abschnitte oder Elemente auf dieser Leinwand.',
  canvasFindEmptySectionsHint: 'Zum Suchen tippen oder einen Abschnitt (G) zeichnen, um direkt zwischen benannten Bereichen zu springen.',

  canvasLayersBtn: 'Ebenen',
  canvasLayersBtnTitle: 'Seitenleiste für Notizbücher & Ebenen ein-/ausblenden',
  canvasAttachPdfBtn: 'PDF-Ausdruck einfügen',
  canvasAttachPdfHeader: '„{name}“ auf 2D-Leinwand einfügen:',
  canvasAttachHorizontal: 'Horizontales Storyboard (Alle Seiten)',
  canvasAttachGrid3: '3-spaltiges Übersichtsraster (Alle Seiten)',
  canvasAttachVertical: 'Vertikaler Arbeitsstapel (Alle Seiten)',
  canvasAttachSelectedOnly: 'Nur ausgewählte Seiten ({count})',
  canvasImportExternalBtn: 'Externes PDF oder Bild importieren…',
  canvasPalmRejectBtn: 'Handballenerkennung',
  canvasPalmRejectOnBtn: 'Handballenerkennung: EIN',
  canvasPalmRejectTitle: 'Bei EIN zeichnen Stift/Maus Tinte, während Fingerberührungen die 2D-Leinwand verschieben – ohne versehentliche Handballenabdrücke',
  canvasUndoTitle: 'Auf Leinwand rückgängig machen (Strg+Z)',
  canvasRedoTitle: 'Auf Leinwand wiederherstellen (Strg+Y)',
  canvasBackdropSelectTitle: 'Leinwand-Hintergrundstil',
  canvasBackdropDark: 'Dunkles Skizzen-Punktraster',
  canvasBackdropLight: 'macOS Helles Studio',
  canvasBackdropBlueprint: 'Architektur-Blaupause',
  canvasBackdropWarmPaper: 'Warmes Illustrationspapier',
  canvasResetZoomTitle: 'Auf 100 % zurücksetzen',
  canvasExportPdfBtn: 'PDF exportieren',
  canvasInspectorBtn: 'Inspektor',
  canvasInspectorBtnTitle: 'Skizzen-Inspektor ein-/ausblenden',
  canvasToolSelectTip: 'Auswählen / Transformieren (V) · Doppelklicken Sie für Schnelltext auf die Leinwand',
  canvasToolPanTip: 'Unendliche Leinwand verschieben (H / Leertaste)',
  canvasToolFinelinerTip: 'Technischer Fineliner (D)',
  canvasToolCalligraphyTip: 'Kalligrafie-Federpinsel (B)',
  canvasToolMarkerTip: 'Breiter Skizzenmarker',
  canvasToolHighlighterTip: 'Transparenter Textmarker (hebt Notizen & PDFs sauber hervor)',
  canvasToolEraserTip: 'Strichradierer (E)',
  canvasToolArrowTip: 'Verbindungspfeil (L)',
  canvasToolEyedropperTip: 'Leinwand-Pipette (I) — nehmen Sie die exakte Farbe aus Formen oder PDF-Ausdrucken auf',
};
