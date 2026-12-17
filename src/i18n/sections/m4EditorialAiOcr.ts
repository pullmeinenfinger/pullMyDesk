export interface M4Dictionary {
  // DocumentIntelligenceModal (intel*)
  intelModalTitle: string;
  intelModalSubtitle: string;
  intelCloseBtn: string;
  intelStatPages: string;
  intelStatWords: string;
  intelStatReadMin: string;
  intelStatusReady: string;
  intelScannedWarning: string;
  intelAutoOcrLabel: string;
  intelBtnAnalyzing: string;
  intelBtnReanalyze: string;
  intelBusyIndexing: string;
  intelProgressReading: string;
  intelProgressOcr: string;
  intelErrAnalysisFailed: string;
  intelTabBrief: string;
  intelTabQa: string;
  intelTabInvoice: string;
  intelBriefSummaryHeading: string;
  intelBriefJumpHint: string;
  intelPageShort: string;
  intelBriefEmptySummary: string;
  intelObligationsHeading: string;
  intelTagPayment: string;
  intelTagTermination: string;
  intelTagConfidentiality: string;
  intelTagLiability: string;
  intelTagObligation: string;
  intelKeywordsHeading: string;
  intelAmountsHeading: string;
  intelAmountsEmpty: string;
  intelDatesHeading: string;
  intelDatesEmpty: string;
  intelContactsHeading: string;
  intelQaPlaceholder: string;
  intelQaSubmitBtn: string;
  intelQuickQaPayment: string;
  intelQuickQaTotal: string;
  intelQuickQaTermination: string;
  intelQuickQaConfidentiality: string;
  intelQaEmptyState: string;
  intelQaQuestionPrefix: string;
  intelQaLeadEmptyQuery: string;
  intelQaLeadNoMatch: string;
  intelQaLeadSingle: string;
  intelQaLeadMulti: string;
  intelCitationPage: string;
  intelMatchedTerms: string;
  intelInvoiceHeading: string;
  intelInvoiceSourceOcr: string;
  intelInvoiceSourceDigital: string;
  intelInvoiceReviewHint: string;
  intelInvoiceConfidence: string;
  intelFieldVendor: string;
  intelFieldCustomer: string;
  intelFieldInvoiceNo: string;
  intelFieldTaxId: string;
  intelFieldInvoiceDate: string;
  intelFieldDueDate: string;
  intelFieldIban: string;
  intelFieldCurrency: string;
  intelFieldSubtotal: string;
  intelFieldTaxRate: string;
  intelFieldTaxAmount: string;
  intelFieldWithholding: string;
  intelFieldGrandTotal: string;
  intelLineItemsHeading: string;
  intelBtnAddRow: string;
  intelLineItemDefaultDesc: string;
  intelLineItemsEmpty: string;
  intelColDesc: string;
  intelColQty: string;
  intelColUnitPrice: string;
  intelColTaxPct: string;
  intelColLineTotal: string;
  intelRemoveRowTitle: string;
  intelCsvDelimiterLabel: string;
  intelCsvDelimComma: string;
  intelCsvDelimSemicolon: string;
  intelFooterPrivacy: string;
  intelBtnCopyMarkdown: string;
  intelBtnDownloadBrief: string;
  intelBtnExportCsv: string;
  intelBtnExportXlsx: string;
  intelToastCopiedBrief: string;
  intelToastDownloadedBrief: string;
  intelToastCopiedInvoiceJson: string;
  intelToastExportedCsv: string;
  intelToastExportedXlsx: string;
  intelOcrLangEng: string;
  intelOcrLangTur: string;
  intelOcrLangDeu: string;
  intelOcrLangFra: string;
  intelOcrLangSpa: string;
  intelOcrLangIta: string;
  intelOcrLangPor: string;
  intelOcrLangNld: string;
  intelOcrLangPol: string;
  intelOcrLangCes: string;
  intelOcrLangRus: string;
  intelOcrLangUkr: string;
  intelOcrLangEll: string;
  intelOcrLangAra: string;
  intelOcrLangJpn: string;
  intelOcrLangChiSim: string;
  intelOcrLangEngTur: string;
  intelOcrLangEngDeu: string;
  intelOcrLangEngTurDeu: string;

  // StudyExportModal (study*)
  studyModalTitle: string;
  studyModalSubtitle: string;
  studyCloseBtn: string;
  studyStatHighlightOne: string;
  studyStatHighlightsMany: string;
  studyStatNoteOne: string;
  studyStatNotesMany: string;
  studyStatBookmarkOne: string;
  studyStatBookmarksMany: string;
  studyStatCardOne: string;
  studyStatCardsMany: string;
  studyBurnHighlightsTitle: string;
  studyBurnHighlightsBtn: string;
  studyTabAnki: string;
  studyTabMarkdown: string;
  studyAnkiModeBasic: string;
  studyAnkiModeCloze: string;
  studyBtnAddCard: string;
  studyDefaultFront: string;
  studyDefaultBack: string;
  studyDefaultClozeAnswer: string;
  studyDefaultClozeText: string;
  studyScanningMsg: string;
  studyEmptyAnkiDeck: string;
  studySourceHighlight: string;
  studySourceNote: string;
  studySourceBookmark: string;
  studySourceManual: string;
  studyCardHeader: string;
  studyRemoveCardTitle: string;
  studyLabelFront: string;
  studyLabelBack: string;
  studyLabelCloze: string;
  studyLabelTags: string;
  studyFooterAnkiHint: string;
  studyBtnCopyTsv: string;
  studyBtnDownloadTsv: string;
  studyBtnCopyMd: string;
  studyBtnDownloadMd: string;
  studyToastCopiedBasic: string;
  studyToastCopiedCloze: string;
  studyToastExportedTsv: string;
  studyToastCopiedMd: string;
  studyToastDownloadedMd: string;

  // EditorialTemplateModal (editorial*)
  editorialCloseBtn: string;
  editorialReflowingBadge: string;
  editorialReflowingTitle: string;
  editorialReflowOpenPdfTitle: string;
  editorialImportFileTitle: string;
  editorialTplColumnsBadge: string;
  editorialSyntaxLead: string;
  editorialSyntaxTitle: string;
  editorialSyntaxSection: string;
  editorialSyntaxQuote: string;
  editorialSyntaxBullet: string;
  editorialSyntaxNote: string;
  editorialSyntaxAuthor: string;
  editorialSyntaxKeywords: string;
  editorialFieldTitle: string;
  editorialFieldSubtitle: string;
  editorialFieldPublication: string;
  editorialFieldKicker: string;
  editorialFieldAuthor: string;
  editorialFieldDate: string;
  editorialFieldAffiliation: string;
  editorialFieldAbstract: string;
  editorialFieldKeywords: string;
  editorialFieldPullQuote: string;
  editorialPullQuotePlaceholder: string;
  editorialFieldMetaHighlights: string;
  editorialMetaHighlightsPlaceholder: string;
  editorialFieldCtaLabel: string;
  editorialCtaLabelPlaceholder: string;
  editorialFieldCtaUrl: string;
  editorialCtaUrlPlaceholder: string;
  editorialHeroCaptionPlaceholder: string;
  editorialRemoveCoverTitle: string;
  editorialPageGridHeading: string;
  editorialResetDefaults: string;
  editorialPageSizeLabel: string;
  editorialPageLetter: string;
  editorialColumnsLabel: string;
  editorialMarginsLabel: string;
  editorialMarginCompact: string;
  editorialMarginStandard: string;
  editorialMarginWide: string;
  editorialAccentPaletteHeading: string;
  editorialCustomInkTitle: string;
  editorialPalIndigo: string;
  editorialPalSlate: string;
  editorialPalCrimson: string;
  editorialPalEmerald: string;
  editorialPalTeal: string;
  editorialPalAmber: string;
  editorialTypographyHeading: string;
  editorialFontPairingLabel: string;
  editorialPairingEditorialSerif: string;
  editorialPairingClassicPress: string;
  editorialPairingModernSans: string;
  editorialPairingAcademicSerif: string;
  editorialPairingCustom: string;
  editorialHeadingFontLabel: string;
  editorialBodyFontLabel: string;
  editorialFontAutoPairing: string;
  editorialBodySizeLabel: string;
  editorialLineHeightLabel: string;
  editorialDetailsHeading: string;
  editorialOptJustified: string;
  editorialOptDropCap: string;
  editorialOptColumnRules: string;
  editorialOptHeaderFooter: string;
  editorialOptNumberSections: string;
  editorialPreviewStats: string;
  editorialUnicodeBadge: string;
  editorialPrevPreviewTitle: string;
  editorialNextPreviewTitle: string;
  editorialFooterRendering: string;
  editorialFooterReady: string;
  editorialReflowUndoLabel: string;
  editorialToastNoActivePdf: string;
  editorialToastNoSelectableText: string;
  editorialToastExtractedOpenPdf: string;
  editorialErrExtractOpenPdf: string;
  editorialToastNoReadableFileText: string;
  editorialToastReflowedFile: string;
  editorialErrImportFile: string;
  editorialErrRenderPreview: string;
  editorialToastDownloaded: string;
  editorialToastAddedCover: string;
  editorialErrLoadImage: string;
  editorialErrImgDecode: string;
  editorialErrCanvas: string;
  editorialErrImgEncode: string;
  editorialTplIeeeName: string;
  editorialTplIeeeTag: string;
  editorialTplIeeeSummary: string;
  editorialTplApaName: string;
  editorialTplApaTag: string;
  editorialTplApaSummary: string;
  editorialTplOpedName: string;
  editorialTplOpedTag: string;
  editorialTplOpedSummary: string;
  editorialTplNewsName: string;
  editorialTplNewsTag: string;
  editorialTplNewsSummary: string;
  editorialTplMagName: string;
  editorialTplMagTag: string;
  editorialTplMagSummary: string;
  editorialTplFlyerName: string;
  editorialTplFlyerTag: string;
  editorialTplFlyerSummary: string;
  editorialTplExecName: string;
  editorialTplExecTag: string;
  editorialTplExecSummary: string;
  editorialTplNewsletterName: string;
  editorialTplNewsletterTag: string;
  editorialTplNewsletterSummary: string;

  // OcrStudioModal (ocrStudio*)
  ocrStudioTitle: string;
  ocrStudioSubtitle: string;
  ocrStudioCloseBtn: string;
  ocrStudioOfflineReady: string;
  ocrStudioActiveOcrLabel: string;
  ocrStudioSourceSelfHostCdn: string;
  ocrStudioSourceSelfHostOnly: string;
  ocrStudioSelfHostPlaceholder: string;
  ocrStudioResetBtn: string;
  ocrStudioExportPackTitle: string;
  ocrStudioDeletePackTitle: string;
  ocrStudioScopeLabel: string;
  ocrStudioScopeScanned: string;
  ocrStudioScopeCurrent: string;
  ocrStudioScopeSelected: string;
  ocrStudioScopeAll: string;
  ocrStudioOfflineLangsLabel: string;
  ocrStudioChipTitle: string;
  ocrStudioRecognizingBtn: string;
  ocrStudioRecognizeOnePage: string;
  ocrStudioRecognizeManyPages: string;
  ocrStudioPageIndicator: string;
  ocrStudioConfidenceBadge: string;
  ocrStudioDeskewedAlt: string;
  ocrStudioTranscriptHeading: string;
  ocrStudioCopiedBtn: string;
  ocrStudioCopyTextBtn: string;
  ocrStudioEmptyPageTitle: string;
  ocrStudioEmptyPageHint: string;
  ocrStudioNoBlocksMsg: string;
  ocrStudioDeleteLineTitle: string;
  ocrStudioEmbedModeHeading: string;
  ocrStudioModeATitle: string;
  ocrStudioModeABadge: string;
  ocrStudioModeADesc: string;
  ocrStudioModeBTitle: string;
  ocrStudioModeBDesc: string;
  ocrStudioFooterReadyDeskew: string;
  ocrStudioFooterReady: string;
  ocrStudioFooterIdle: string;
  ocrStudioCancelBtn: string;
  ocrStudioApplyBtn: string;
  ocrStudioToastCached: string;
  ocrStudioErrDownload: string;
  ocrStudioErrImportFile: string;
  ocrStudioToastImportedOne: string;
  ocrStudioToastImportedMany: string;
  ocrStudioToastRemoved: string;
  ocrStudioProgressLoading: string;
  ocrStudioProgressPage: string;
  ocrStudioProgressComplete: string;
  ocrStudioErrOcrPrefix: string;
  ocrStudioErrRunFallback: string;
  ocrStudioPageSeparator: string;
  ocrStudioSummaryDeskewNote: string;
  ocrStudioApplySummary: string;
  ocrStudioErrEmbed: string;
  ocrStudioStatusDetectingSkew: string;
  ocrStudioStatusStraightening: string;
  ocrStudioStatusCachingPack: string;
  ocrStudioStatusLoadingCore: string;
  ocrStudioStatusInitEngine: string;
  ocrStudioStatusLoadingLang: string;
  ocrStudioStatusInitApi: string;
  ocrStudioStatusRecognizingText: string;
  ocrStudioLangEng: string;
  ocrStudioLangTur: string;
  ocrStudioLangDeu: string;
  ocrStudioLangFra: string;
  ocrStudioLangSpa: string;
  ocrStudioLangIta: string;
  ocrStudioLangPor: string;
  ocrStudioLangNld: string;
  ocrStudioLangPol: string;
  ocrStudioLangCes: string;
  ocrStudioLangRus: string;
  ocrStudioLangUkr: string;
  ocrStudioLangEll: string;
  ocrStudioLangAra: string;
  ocrStudioLangJpn: string;
  ocrStudioLangChiSim: string;
  ocrStudioLangCustom: string;
  ocrStudioScriptLatin: string;
  ocrStudioScriptLatinTr: string;
  ocrStudioScriptLatinDe: string;
  ocrStudioScriptLatinCe: string;
  ocrStudioScriptCyrillic: string;
  ocrStudioScriptGreek: string;
  ocrStudioScriptArabic: string;
  ocrStudioScriptCustomLstm: string;

  // DynamicStampModal (stamp*)
  stampModalTitle: string;
  stampModalSubtitle: string;
  stampCloseBtn: string;
  stampPresetApproved: string;
  stampPresetPaid: string;
  stampPresetReceived: string;
  stampPresetReviewed: string;
  stampPresetConfidential: string;
  stampPresetVoid: string;
  stampPresetFinal: string;
  stampPresetCustom: string;
  stampDefaultCustomTitle: string;
  stampDefaultSubtitle: string;
  stampCustomHeadingLabel: string;
  stampCustomHeadingPlaceholder: string;
  stampSubtitleLabel: string;
  stampSubtitlePlaceholder: string;
  stampInkPaletteLabel: string;
  stampColorEmerald: string;
  stampColorCrimson: string;
  stampColorCobalt: string;
  stampColorViolet: string;
  stampIncludeDateLabel: string;
  stampSavedLabel: string;
  stampTargetPage: string;
  stampSaveToVault: string;
  stampPlaceOnPage: string;

  // ComparePdfsModal (compare*)
  compareCloseBtn: string;
  compareSlotOriginal: string;
  compareSlotRevised: string;
  compareSelectPdfA: string;
  compareSelectPdfB: string;
  compareOpenPdfABtn: string;
  compareOpenPdfBBtn: string;
  compareTabPageCount: string;
  compareDemoRevBBtn: string;
  compareDemoRevBTitle: string;
  compareHeroTitle: string;
  compareHeroBody: string;
  compareChooseRevisedBtn: string;
  compareTryDemoBtn: string;
  compareZoomOutTitle: string;
  compareZoomInTitle: string;
  comparePageShort: string;
  comparePageLabel: string;
  compareNotInOriginal: string;
  compareDeletedInRevised: string;
  comparePixelAltered: string;
  compareIdentical: string;
  comparePageChangeCount: string;
  compareAltOriginalPage: string;
  compareAltRevisedPage: string;
  compareHeatmapOriginalHead: string;
  compareHeatmapRevisedHead: string;
  compareHeatmapDiffHead: string;
  compareAltOriginalGeneric: string;
  compareAltRevisedGeneric: string;
  compareAltHeatmapGeneric: string;
  compareCurtainPrompt: string;
  compareCurtainSliderAria: string;
  compareAltCurtainBase: string;
  compareAltCurtainOverlay: string;
  compareClausesAdded: string;
  compareClausesRemoved: string;
  compareClausesModified: string;
  compareShowChangedOnly: string;
  compareNavEmpty: string;
  compareKindAdded: string;
  compareKindRemoved: string;
  compareKindModified: string;
  compareKindVisual: string;
  compareVisualDiffRegion: string;
  compareExportLayoutTitle: string;
  compareBuildingPdf: string;
  compareBusyComparing: string;
  compareAnalyzingPage: string;
  compareBusyDemo: string;
  compareErrCompare: string;
  compareErrExport: string;
  compareToastOpenedTab: string;
  compareToastExportedPdf: string;
  compareToastExportedCsv: string;
  comparePrevChangeTitle: string;
  compareNextChangeTitle: string;

  // OpenSourceNoticesModal (notices*)
  noticesLoadError: string;
  noticesCloseAria: string;
  noticesLoading: string;
  noticesFooterBundled: string;
  noticesCopy: string;
  noticesCopied: string;
  noticesDownloadTxt: string;
}

export const m4En: M4Dictionary = {
  // DocumentIntelligenceModal (intel*)
  intelModalTitle: 'Local Document Intelligence & Smart Invoice Parser',
  intelModalSubtitle:
    '100% offline TextRank Executive Brief, BM25 Citation Q&A & Multi-Locale Invoice/Receipt → .CSV / .XLSX extraction (zero cloud)',
  intelCloseBtn: 'Close',
  intelStatPages: '{count} page(s)',
  intelStatWords: '{count} words',
  intelStatReadMin: '~{min} min read',
  intelStatusReady: 'Ready',
  intelScannedWarning: 'Scanned pages detected — enable Auto-OCR for full extraction',
  intelAutoOcrLabel: 'Auto-OCR Scans',
  intelBtnAnalyzing: 'Analyzing…',
  intelBtnReanalyze: 'Re-Analyze',
  intelBusyIndexing: 'Indexing document pages locally…',
  intelProgressReading: 'Reading page {page} of {total}…',
  intelProgressOcr: 'Running local WASM OCR on scanned page {page}…',
  intelErrAnalysisFailed: 'Document analysis failed.',
  intelTabBrief: 'Executive Brief & Clauses',
  intelTabQa: 'Ask Document (BM25 Q&A)',
  intelTabInvoice: 'Smart Invoice & Receipt Parser',
  intelBriefSummaryHeading: 'Extractive Executive Summary (TextRank)',
  intelBriefJumpHint: 'Click any [p.X] badge to jump',
  intelPageShort: 'p.{page}',
  intelBriefEmptySummary:
    'No readable text sentences found. Try enabling “Auto-OCR Scans” above.',
  intelObligationsHeading: 'Key Obligations, Terms & Risk Clauses ({count})',
  intelTagPayment: 'Payment',
  intelTagTermination: 'Termination',
  intelTagConfidentiality: 'Confidentiality',
  intelTagLiability: 'Liability / Warranty',
  intelTagObligation: 'Obligation',
  intelKeywordsHeading: 'Top Document Keywords (Click to Query)',
  intelAmountsHeading: 'Key Monetary Amounts ({count})',
  intelAmountsEmpty: 'No currency figures detected.',
  intelDatesHeading: 'Key Dates & Deadlines ({count})',
  intelDatesEmpty: 'No dates detected.',
  intelContactsHeading: 'Detected Contacts & IBANs',
  intelQaPlaceholder: 'Ask a question or search clauses (e.g. "What is the payment deadline?")…',
  intelQaSubmitBtn: 'Find Citations',
  intelQuickQaPayment: 'What are the payment terms and due date?',
  intelQuickQaTotal: 'What is the total amount or fee?',
  intelQuickQaTermination: 'What are the termination or cancellation rules?',
  intelQuickQaConfidentiality: 'Confidentiality, liability, or warranty obligations?',
  intelQaEmptyState:
    'Ask any question about this PDF above. Answers are ranked 100% offline using Okapi BM25 with date/amount/entity boosters and linked directly to source pages.',
  intelQaQuestionPrefix: 'Q: {query}',
  intelQaLeadEmptyQuery:
    'Enter a question or clause keywords (e.g., "payment terms", "termination notice", "total fee").',
  intelQaLeadNoMatch:
    'No matching clauses found for "{query}". If this PDF is a flat scan, enable "Auto-OCR Scans" above and re-analyze.',
  intelQaLeadSingle: 'Found on Page {page}: "{text}"',
  intelQaLeadMulti:
    'Best match on Page {page} ({count} supporting citations across the document): "{text}"',
  intelCitationPage: 'Page {page}',
  intelMatchedTerms: 'Matched: {terms}',
  intelInvoiceHeading: 'Structured Bill / Receipt Extraction',
  intelInvoiceSourceOcr: 'Extracted via local WASM OCR',
  intelInvoiceSourceDigital: 'Extracted from digital PDF text',
  intelInvoiceReviewHint: 'Review or edit any field before exporting',
  intelInvoiceConfidence: 'Confidence: {score}%',
  intelFieldVendor: 'Vendor / Issuer',
  intelFieldCustomer: 'Customer / Bill To',
  intelFieldInvoiceNo: 'Invoice / Receipt #',
  intelFieldTaxId: 'Tax ID / VAT / VKN / EIN',
  intelFieldInvoiceDate: 'Invoice Date',
  intelFieldDueDate: 'Due Date',
  intelFieldIban: 'IBAN / Bank Account',
  intelFieldCurrency: 'Currency',
  intelFieldSubtotal: 'Subtotal (Net)',
  intelFieldTaxRate: 'Tax Rate (%)',
  intelFieldTaxAmount: 'Tax / VAT / KDV',
  intelFieldWithholding: 'Withholding / Stopaj',
  intelFieldGrandTotal: 'Grand Total ({currency})',
  intelLineItemsHeading: 'Extracted Line Items ({count})',
  intelBtnAddRow: 'Add Row',
  intelLineItemDefaultDesc: 'New Item',
  intelLineItemsEmpty:
    'No multi-column line items auto-detected — click “+ Add Row” or export header totals directly.',
  intelColDesc: 'Description',
  intelColQty: 'Qty',
  intelColUnitPrice: 'Unit Price',
  intelColTaxPct: 'Tax %',
  intelColLineTotal: 'Line Total',
  intelRemoveRowTitle: 'Remove row',
  intelCsvDelimiterLabel: 'CSV Delimiter:',
  intelCsvDelimComma: 'Comma ( , ) — US / UK',
  intelCsvDelimSemicolon: 'Semicolon ( ; ) — EU / DE / TR Excel',
  intelFooterPrivacy: '100% private on-device processing — zero cloud LLM calls.',
  intelBtnCopyMarkdown: 'Copy Markdown',
  intelBtnDownloadBrief: 'Download Brief (.md)',
  intelBtnExportCsv: 'Export .CSV',
  intelBtnExportXlsx: 'Export .XLSX',
  intelToastCopiedBrief: 'Copied Executive Brief Markdown to clipboard!',
  intelToastDownloadedBrief: 'Downloaded "{file}"',
  intelToastCopiedInvoiceJson: 'Copied structured Invoice JSON to clipboard!',
  intelToastExportedCsv: 'Exported "{file}"',
  intelToastExportedXlsx: 'Exported 2-sheet Excel "{file}"',
  intelOcrLangEng: 'English (eng)',
  intelOcrLangTur: 'Turkish (tur)',
  intelOcrLangDeu: 'German (deu)',
  intelOcrLangFra: 'French (fra)',
  intelOcrLangSpa: 'Spanish (spa)',
  intelOcrLangIta: 'Italian (ita)',
  intelOcrLangPor: 'Portuguese (por)',
  intelOcrLangNld: 'Dutch (nld)',
  intelOcrLangPol: 'Polish (pol)',
  intelOcrLangCes: 'Czech (ces)',
  intelOcrLangRus: 'Russian (rus)',
  intelOcrLangUkr: 'Ukrainian (ukr)',
  intelOcrLangEll: 'Greek (ell)',
  intelOcrLangAra: 'Arabic (ara)',
  intelOcrLangJpn: 'Japanese (jpn)',
  intelOcrLangChiSim: 'Chinese Simplified (chi_sim)',
  intelOcrLangEngTur: 'English + Turkish (eng+tur)',
  intelOcrLangEngDeu: 'English + German (eng+deu)',
  intelOcrLangEngTurDeu: 'English + Turkish + German (eng+tur+deu)',

  // StudyExportModal (study*)
  studyModalTitle: 'Study Guide (Markdown) & Anki Flashcard Exporter',
  studyModalSubtitle:
    'Compile PDF highlights, sticky notes & bookmarks into Obsidian/Notion Markdown or ready-to-import Anki (.tsv) flashcards',
  studyCloseBtn: 'Close',
  studyStatHighlightOne: '1 Highlight',
  studyStatHighlightsMany: '{count} Highlights',
  studyStatNoteOne: '1 Sticky Note',
  studyStatNotesMany: '{count} Sticky Notes',
  studyStatBookmarkOne: '1 Bookmark',
  studyStatBookmarksMany: '{count} Bookmarks',
  studyStatCardOne: '1 Flashcard',
  studyStatCardsMany: '{count} Flashcards',
  studyBurnHighlightsTitle:
    'Permanently embed session highlights into PDF using Multiply blending',
  studyBurnHighlightsBtn: 'Burn {count} Highlight(s) into PDF',
  studyTabAnki: 'Anki Flashcards Deck (.TSV)',
  studyTabMarkdown: 'Markdown Study Guide (.MD)',
  studyAnkiModeBasic: 'Basic Cards (Front → Back)',
  studyAnkiModeCloze: 'Cloze Deletion ({syntax})',
  studyBtnAddCard: 'Add Card',
  studyDefaultFront: 'New Study Question',
  studyDefaultBack: 'Key answer or definition',
  studyDefaultClozeAnswer: 'answer',
  studyDefaultClozeText: 'The key concept is {syntax}.',
  studyScanningMsg: 'Scanning PDF for highlights & study notes…',
  studyEmptyAnkiDeck:
    'No highlights, sticky notes, or bookmarks yet! Select text in the PDF Viewer and click Highlight, drop Sticky Notes, or click + Add Card above to build your Anki deck.',
  studySourceHighlight: 'highlight',
  studySourceNote: 'note',
  studySourceBookmark: 'bookmark',
  studySourceManual: 'manual',
  studyCardHeader: 'Card #{index} · Page {page} ({source})',
  studyRemoveCardTitle: 'Remove card',
  studyLabelFront: 'Front (Question / Term)',
  studyLabelBack: 'Back (Answer / Quote)',
  studyLabelCloze: 'Cloze Card Text (Use {syntax} syntax)',
  studyLabelTags: 'Anki Tags (space-separated)',
  studyFooterAnkiHint:
    'Anki Import: File → Import → select the .tsv file (headers auto-map separator, note type & tags).',
  studyBtnCopyTsv: 'Copy TSV',
  studyBtnDownloadTsv: 'Download Anki Deck (.tsv)',
  studyBtnCopyMd: 'Copy Markdown',
  studyBtnDownloadMd: 'Download Guide (.md)',
  studyToastCopiedBasic: 'Copied {count} Anki basic card(s) to clipboard!',
  studyToastCopiedCloze: 'Copied {count} Anki cloze card(s) to clipboard!',
  studyToastExportedTsv: 'Exported {count} Anki cards to "{file}"',
  studyToastCopiedMd: 'Copied Markdown Study Guide to clipboard!',
  studyToastDownloadedMd: 'Downloaded "{file}"',

  // EditorialTemplateModal (editorial*)
  editorialCloseBtn: 'Close',
  editorialReflowingBadge: 'Reflowing',
  editorialReflowingTitle: 'Your custom text stays preserved when switching templates',
  editorialReflowOpenPdfTitle: 'Extract & restyle text from "{fileName}"',
  editorialImportFileTitle: 'Import .txt, .md, .docx, or .pdf',
  editorialTplColumnsBadge: '{count}-col',
  editorialSyntaxLead: 'Plain text or Markdown auto-parsed:',
  editorialSyntaxTitle: '# Title',
  editorialSyntaxSection: '## Section',
  editorialSyntaxQuote: '> Quote',
  editorialSyntaxBullet: '- Bullet',
  editorialSyntaxNote: 'NOTE: Callout',
  editorialSyntaxAuthor: 'Author: Name',
  editorialSyntaxKeywords: 'Keywords: a, b',
  editorialFieldTitle: 'Title / Headline',
  editorialFieldSubtitle: 'Subtitle / Deck',
  editorialFieldPublication: 'Publication / Masthead',
  editorialFieldKicker: 'Kicker / Category',
  editorialFieldAuthor: 'Author / Byline',
  editorialFieldDate: 'Date / Issue',
  editorialFieldAffiliation: 'Affiliation / Organization',
  editorialFieldAbstract: 'Abstract / Executive Summary',
  editorialFieldKeywords: 'Keywords (comma-separated)',
  editorialFieldPullQuote: 'Featured Pull-Quote',
  editorialPullQuotePlaceholder: 'Optional highlighted pull-quote…',
  editorialFieldMetaHighlights: 'Key Detail Pills (Flyer — separated by |)',
  editorialMetaHighlightsPlaceholder: 'Jan 24 | 10:00–17:30 | Hall B | Free Entry',
  editorialFieldCtaLabel: 'Footer CTA Label',
  editorialCtaLabelPlaceholder: 'Reserve Your Seat',
  editorialFieldCtaUrl: 'Footer URL / Contact',
  editorialCtaUrlPlaceholder: 'example.org · info@example.org',
  editorialHeroCaptionPlaceholder: 'Photo caption (optional)…',
  editorialRemoveCoverTitle: 'Remove cover photo',
  editorialPageGridHeading: 'Page & Grid',
  editorialResetDefaults: 'Reset defaults',
  editorialPageSizeLabel: 'Page Size',
  editorialPageLetter: 'US Letter',
  editorialColumnsLabel: 'Columns',
  editorialMarginsLabel: 'Margins',
  editorialMarginCompact: 'Narrow',
  editorialMarginStandard: 'Standard',
  editorialMarginWide: 'Wide',
  editorialAccentPaletteHeading: 'Accent Palette',
  editorialCustomInkTitle: 'Custom accent ink color',
  editorialPalIndigo: 'Indigo Press',
  editorialPalSlate: 'Ink Slate',
  editorialPalCrimson: 'Broadsheet Red',
  editorialPalEmerald: 'Journal Forest',
  editorialPalTeal: 'Editorial Teal',
  editorialPalAmber: 'Ochre Gold',
  editorialTypographyHeading: 'Typography & Unicode Font Vault',
  editorialFontPairingLabel: 'Font Pairing',
  editorialPairingEditorialSerif: 'Editorial Serif (Serif + Serif)',
  editorialPairingClassicPress: 'Classic Press (Sans Display + Serif Body)',
  editorialPairingModernSans: 'Modern Clean (Sans + Sans)',
  editorialPairingAcademicSerif: 'Academic Scholarly (Times / Noto Serif)',
  editorialPairingCustom: 'Custom Font Vault Pairing',
  editorialHeadingFontLabel: 'Heading .TTF/.OTF',
  editorialBodyFontLabel: 'Body .TTF/.OTF',
  editorialFontAutoPairing: 'Auto (Pairing)',
  editorialBodySizeLabel: 'Body Size',
  editorialLineHeightLabel: 'Line Height',
  editorialDetailsHeading: 'Editorial Details',
  editorialOptJustified: 'Justified text',
  editorialOptDropCap: 'Opening drop cap',
  editorialOptColumnRules: 'Column divider rules',
  editorialOptHeaderFooter: 'Header & page numbers',
  editorialOptNumberSections: 'Auto-number sections',
  editorialPreviewStats: '{pages}p · {words} words · {size}',
  editorialUnicodeBadge: 'Unicode CIDFont',
  editorialPrevPreviewTitle: 'Previous preview page',
  editorialNextPreviewTitle: 'Next preview page',
  editorialFooterRendering: 'Typesetting vector PDF…',
  editorialFooterReady: '{fileName} · 100% searchable vector text',
  editorialReflowUndoLabel: 'Reflow into {tag} template',
  editorialToastNoActivePdf: 'No active PDF open to reflow.',
  editorialToastNoSelectableText:
    'Active PDF has no selectable text — run Offline OCR first to extract text.',
  editorialToastExtractedOpenPdf: 'Extracted text from "{fileName}" into template!',
  editorialErrExtractOpenPdf: 'Failed to extract text from active PDF.',
  editorialToastNoReadableFileText: 'No readable text found inside "{fileName}".',
  editorialToastReflowedFile: 'Reflowed "{fileName}" into template!',
  editorialErrImportFile: 'Failed to import text file.',
  editorialErrRenderPreview: 'Failed to render PDF preview.',
  editorialToastDownloaded: 'Downloaded "{fileName}" ({size})',
  editorialToastAddedCover: 'Added cover image "{fileName}"',
  editorialErrLoadImage: 'Could not load image.',
  editorialErrImgDecode: 'Could not decode image file.',
  editorialErrCanvas: 'Canvas unavailable',
  editorialErrImgEncode: 'Image encode failed',
  editorialTplIeeeName: 'Academic Research (2-Col IEEE)',
  editorialTplIeeeTag: '2-Col Paper',
  editorialTplIeeeSummary:
    'Centered title block, abstract & keywords, Roman-numbered two-column body, references.',
  editorialTplApaName: 'Scholarly Paper (APA Style)',
  editorialTplApaTag: '1-Col Essay',
  editorialTplApaSummary:
    'Generous 1-column margins, running head, abstract, structured headings & hanging references.',
  editorialTplOpedName: 'Opinion / Op-Ed Essay',
  editorialTplOpedTag: 'Op-Ed',
  editorialTplOpedSummary:
    'Expressive serif headline, deck, double editorial rule, 3-line drop cap & pull-quote.',
  editorialTplNewsName: 'News Article (3-Col Broadsheet)',
  editorialTplNewsTag: '3-Col News',
  editorialTplNewsSummary:
    'Newspaper nameplate masthead, banner headline, lead photo, vertical rules & 3 crisp columns.',
  editorialTplMagName: 'Magazine Feature Spread',
  editorialTplMagTag: 'Magazine',
  editorialTplMagSummary:
    'Bold accent header band, cover photo slot, drop cap, pull-quote cards & 2-column editorial flow.',
  editorialTplFlyerName: 'Event & Promo Flyer',
  editorialTplFlyerTag: 'Flyer',
  editorialTplFlyerSummary:
    'High-impact colored masthead, quick detail strip, 2-column feature cards & CTA footer bar.',
  editorialTplExecName: 'Executive Brief & Report',
  editorialTplExecTag: 'Report',
  editorialTplExecSummary:
    'Side-accent title block, shaded executive summary box, crisp hierarchy & Page X of Y footer.',
  editorialTplNewsletterName: 'Modern Digest Newsletter',
  editorialTplNewsletterTag: 'Newsletter',
  editorialTplNewsletterSummary:
    'Clean masthead banner, issue metadata, lead summary, 2-column digest stories & callout band.',

  // OcrStudioModal (ocrStudio*)
  ocrStudioTitle: 'Local OCR, Auto-Deskew & Offline Language Pack Studio',
  ocrStudioSubtitle:
    '100% on-device SIMD WebAssembly OCR · ±15° Auto-Deskew · True Unicode CIDFont embedding',
  ocrStudioCloseBtn: 'Close',
  ocrStudioOfflineReady: 'Offline Ready',
  ocrStudioActiveOcrLabel: 'Active OCR:',
  ocrStudioSourceSelfHostCdn: 'Self-Host + CDN',
  ocrStudioSourceSelfHostOnly: 'Self-Hosted Only',
  ocrStudioSelfHostPlaceholder: './tesseract/tessdata or https://assets.example.com/tessdata',
  ocrStudioResetBtn: 'Reset',
  ocrStudioExportPackTitle: 'Export {fileName}',
  ocrStudioDeletePackTitle: 'Remove from offline IndexedDB cache',
  ocrStudioScopeLabel: 'Pages to Recognize',
  ocrStudioScopeScanned: 'Scanned Pages Only ({count} detected)',
  ocrStudioScopeCurrent: 'Current Page (Page {page})',
  ocrStudioScopeSelected: 'Selected Pages ({count})',
  ocrStudioScopeAll: 'All Pages ({count})',
  ocrStudioOfflineLangsLabel: 'Offline Languages ({langs})',
  ocrStudioChipTitle: '{name} ({nativeName}) — Status: {source}',
  ocrStudioRecognizingBtn: 'Recognizing…',
  ocrStudioRecognizeOnePage: 'Recognize 1 Page',
  ocrStudioRecognizeManyPages: 'Recognize {count} Pages',
  ocrStudioPageIndicator: 'Page {current} / {total}',
  ocrStudioConfidenceBadge: 'Confidence: {conf}% • {lines} lines',
  ocrStudioDeskewedAlt: 'Deskewed Page {page}',
  ocrStudioTranscriptHeading: 'Recognized Lines — Page {page} (Click to Proofread)',
  ocrStudioCopiedBtn: 'Copied!',
  ocrStudioCopyTextBtn: 'Copy Text',
  ocrStudioEmptyPageTitle: 'No OCR results for Page {page} yet.',
  ocrStudioEmptyPageHint:
    'Click Recognize above to auto-deskew & extract text locally ({langs}).',
  ocrStudioNoBlocksMsg: 'No text blocks detected on this page.',
  ocrStudioDeleteLineTitle: 'Ignore / remove this recognized line',
  ocrStudioEmbedModeHeading: 'PDF Embedding Mode (True Unicode CIDFont)',
  ocrStudioModeATitle: 'Mode A: Searchable PDF (Invisible Layer)',
  ocrStudioModeABadge: 'Recommended',
  ocrStudioModeADesc:
    'Keeps scan visuals intact (straightened if Auto-Deskewed) with exact Unicode selectable text aligned underneath.',
  ocrStudioModeBTitle: 'Mode B: Editable Text Reconstruction',
  ocrStudioModeBDesc:
    'Cleans paper background over scan glyphs and writes crisp, visible Unicode vector PDF text objects.',
  ocrStudioFooterReadyDeskew:
    'Ready to embed Unicode OCR + {deskewCount} straightened scan(s) into {pageCount} page(s).',
  ocrStudioFooterReady: 'Ready to embed Unicode OCR into {pageCount} page(s).',
  ocrStudioFooterIdle:
    '{count} offline language packs ready (ENG, TUR, DEU bundled) · 100% private.',
  ocrStudioCancelBtn: 'Cancel',
  ocrStudioApplyBtn: 'Apply OCR to Document ({count})',
  ocrStudioToastCached: 'Cached "{name}" ({code}) offline ({size})!',
  ocrStudioErrDownload: 'Failed to download "{code}" language pack.',
  ocrStudioErrImportFile: 'Failed to import "{fileName}"',
  ocrStudioToastImportedOne: 'Imported offline OCR pack "{code}" into IndexedDB!',
  ocrStudioToastImportedMany: 'Imported {count} offline OCR language packs ({codes})!',
  ocrStudioToastRemoved: 'Removed cached OCR pack "{name}" ({code})',
  ocrStudioProgressLoading: 'Loading offline OCR model ({langs})…',
  ocrStudioProgressPage: 'Page {page} ({current}/{total}): {status} ({pct}%)',
  ocrStudioProgressComplete: 'Recognition complete!',
  ocrStudioErrOcrPrefix: 'OCR error: {message}',
  ocrStudioErrRunFallback:
    'Failed to run OCR. Check offline packs in the Language Packs tab or import a local .traineddata file.',
  ocrStudioPageSeparator: '--- Page {page} ---',
  ocrStudioSummaryDeskewNote: ' + Auto-Deskewed {count} page(s)',
  ocrStudioApplySummary: 'OCR ({langs}){deskewNote} on {count} page(s)',
  ocrStudioErrEmbed: 'Failed to embed OCR text into PDF.',
  ocrStudioStatusDetectingSkew: 'Detecting scan tilt (Auto-Deskew)…',
  ocrStudioStatusStraightening: 'Auto-Deskew straightening {angle}…',
  ocrStudioStatusCachingPack: 'Caching offline pack "{code}"',
  ocrStudioStatusLoadingCore: 'Loading OCR engine core',
  ocrStudioStatusInitEngine: 'Initializing OCR engine',
  ocrStudioStatusLoadingLang: 'Loading language model',
  ocrStudioStatusInitApi: 'Initializing recognition pipeline',
  ocrStudioStatusRecognizingText: 'Recognizing text',
  ocrStudioLangEng: 'English',
  ocrStudioLangTur: 'Turkish',
  ocrStudioLangDeu: 'German',
  ocrStudioLangFra: 'French',
  ocrStudioLangSpa: 'Spanish',
  ocrStudioLangIta: 'Italian',
  ocrStudioLangPor: 'Portuguese',
  ocrStudioLangNld: 'Dutch',
  ocrStudioLangPol: 'Polish',
  ocrStudioLangCes: 'Czech',
  ocrStudioLangRus: 'Russian',
  ocrStudioLangUkr: 'Ukrainian',
  ocrStudioLangEll: 'Greek',
  ocrStudioLangAra: 'Arabic',
  ocrStudioLangJpn: 'Japanese',
  ocrStudioLangChiSim: 'Chinese (Simplified)',
  ocrStudioLangCustom: 'Custom ({code})',
  ocrStudioScriptLatin: 'Latin',
  ocrStudioScriptLatinTr: 'Latin (ğşİı)',
  ocrStudioScriptLatinDe: 'Latin (äöüß)',
  ocrStudioScriptLatinCe: 'Latin (CE)',
  ocrStudioScriptCyrillic: 'Cyrillic',
  ocrStudioScriptGreek: 'Greek',
  ocrStudioScriptArabic: 'Arabic',
  ocrStudioScriptCustomLstm: 'Custom LSTM',

  // DynamicStampModal (stamp*)
  stampModalTitle: 'Dynamic Business Stamp Library',
  stampModalSubtitle: 'Create crisp Retina rubber stamps with live date & reviewer attribution',
  stampCloseBtn: 'Close',
  stampPresetApproved: 'APPROVED',
  stampPresetPaid: 'PAID',
  stampPresetReceived: 'RECEIVED',
  stampPresetReviewed: 'REVIEWED',
  stampPresetConfidential: 'CONFIDENTIAL',
  stampPresetVoid: 'VOID',
  stampPresetFinal: 'FINAL',
  stampPresetCustom: 'CUSTOM',
  stampDefaultCustomTitle: 'VERIFIED COPY',
  stampDefaultSubtitle: 'Authorized Sign-Off',
  stampCustomHeadingLabel: 'Custom Stamp Heading',
  stampCustomHeadingPlaceholder: 'e.g. ENTERED IN LEDGER',
  stampSubtitleLabel: 'Reviewer / Department Sub-Line',
  stampSubtitlePlaceholder: 'e.g. Legal Review / Accounting',
  stampInkPaletteLabel: 'Ink Color Palette',
  stampColorEmerald: 'Emerald Approval Green',
  stampColorCrimson: 'Crimson Alert Red',
  stampColorCobalt: 'Cobalt Executive Blue',
  stampColorViolet: 'Royal Archive Violet',
  stampIncludeDateLabel: "Stamp Today's ISO Date ({date})",
  stampSavedLabel: 'Stamp: {title}',
  stampTargetPage: 'Target: Page {page}',
  stampSaveToVault: 'Save to Vault',
  stampPlaceOnPage: 'Place Stamp on Page {page}',

  // ComparePdfsModal (compare*)
  compareCloseBtn: 'Close',
  compareSlotOriginal: 'ORIGINAL (A)',
  compareSlotRevised: 'REVISED (B)',
  compareSelectPdfA: 'Select PDF A',
  compareSelectPdfB: 'Choose Revised PDF B…',
  compareOpenPdfABtn: 'Open PDF A',
  compareOpenPdfBBtn: 'Open PDF B',
  compareTabPageCount: '{fileName} ({count}p)',
  compareDemoRevBBtn: 'Demo Rev B',
  compareDemoRevBTitle: 'Generate a multi-page revised counterparty version of Document A to test!',
  compareHeroTitle: 'Compare Two PDFs with Synced Dual-Scroll & Change Navigator',
  compareHeroBody:
    'Document A is loaded with {docName}. Choose a Revised PDF (B), pick another open tab, or click Try Counterparty Revision Demo to inspect multi-page spatial redlines and export an annotated Redline PDF!',
  compareChooseRevisedBtn: 'Choose Revised PDF (B)',
  compareTryDemoBtn: 'Try Counterparty Revision Demo',
  compareZoomOutTitle: 'Zoom Out',
  compareZoomInTitle: 'Zoom In',
  comparePageShort: 'P.{page}',
  comparePageLabel: 'Page {page}',
  compareNotInOriginal: 'Not in Original (A)',
  compareDeletedInRevised: 'Deleted in Revised (B)',
  comparePixelAltered: '{pct}% altered',
  compareIdentical: 'Identical',
  comparePageChangeCount: '{count} change(s)',
  compareAltOriginalPage: 'Original Page {page}',
  compareAltRevisedPage: 'Revised Page {page}',
  compareHeatmapOriginalHead: 'Original (A) — Page {page}',
  compareHeatmapRevisedHead: 'Revised (B) — Page {page}',
  compareHeatmapDiffHead: 'Pixel Diff Heatmap ({pct}% altered)',
  compareAltOriginalGeneric: 'Original page',
  compareAltRevisedGeneric: 'Revised page',
  compareAltHeatmapGeneric: 'Pixel diff heatmap',
  compareCurtainPrompt: 'Page {page}: Drag slider to wipe between {orig} and {rev}',
  compareCurtainSliderAria: 'Comparison curtain slider',
  compareAltCurtainBase: 'Revised B base',
  compareAltCurtainOverlay: 'Original A overlay',
  compareClausesAdded: '+{count} added',
  compareClausesRemoved: '−{count} removed',
  compareClausesModified: '~{count} modified',
  compareShowChangedOnly: 'Show Changed Lines Only',
  compareNavEmpty: 'No matching changes found between Original (A) and Revised (B).',
  compareKindAdded: 'ADDED',
  compareKindRemoved: 'REMOVED',
  compareKindModified: 'MODIFIED',
  compareKindVisual: 'VISUAL',
  compareVisualDiffRegion: 'Visual / graphic difference ({dims} region)',
  compareExportLayoutTitle: 'Redline PDF Export Layout',
  compareBuildingPdf: 'Building PDF…',
  compareBusyComparing: 'Comparing PDF spatial clauses, inline words & pixel regions…',
  compareAnalyzingPage: 'Analyzing Page {page} of {total} (spatial clauses + pixel regions)…',
  compareBusyDemo: 'Generating multi-page counterparty revision & running Diff Studio v2…',
  compareErrCompare: 'PDF comparison failed.',
  compareErrExport: 'Failed to build Redline PDF.',
  compareToastOpenedTab: 'Opened Redline Comparison PDF "{fileName}" in a new tab!',
  compareToastExportedPdf: 'Exported Redline Comparison PDF "{fileName}" ({count} changes)',
  compareToastExportedCsv: 'Exported {count} change(s) to "{fileName}"',
  comparePrevChangeTitle: 'Previous change (Alt+↑)',
  compareNextChangeTitle: 'Next change (Alt+↓)',

  // OpenSourceNoticesModal (notices*)
  noticesLoadError: 'Could not load bundled THIRD_PARTY_NOTICES.txt offline.',
  noticesCloseAria: 'Close',
  noticesLoading: 'Loading bundled THIRD_PARTY_NOTICES.txt…',
  noticesFooterBundled: 'Bundled offline · THIRD_PARTY_NOTICES.txt',
  noticesCopy: 'Copy',
  noticesCopied: 'Copied',
  noticesDownloadTxt: 'Download .TXT',
};

export const m4Tr: M4Dictionary = {
  // DocumentIntelligenceModal (intel*)
  intelModalTitle: 'Yerel Belge Zekası ve Akıllı Fatura Ayrıştırıcı',
  intelModalSubtitle:
    '%100 çevrimdışı TextRank Yönetici Özeti, BM25 Kaynaklı Soru-Cevap ve Çok Dilli Fatura/Fiş → .CSV / .XLSX aktarımı (bulut yok)',
  intelCloseBtn: 'Kapat',
  intelStatPages: '{count} sayfa',
  intelStatWords: '{count} kelime',
  intelStatReadMin: '~{min} dk okuma',
  intelStatusReady: 'Hazır',
  intelScannedWarning:
    'Taranmış sayfalar algılandı — tam metin çıkarımı için Otomatik OCR’yi etkinleştirin',
  intelAutoOcrLabel: 'Taramalarda Otomatik OCR',
  intelBtnAnalyzing: 'Analiz ediliyor…',
  intelBtnReanalyze: 'Yeniden Analiz Et',
  intelBusyIndexing: 'Belge sayfaları yerel olarak dizinleniyor…',
  intelProgressReading: 'Sayfa {page} / {total} okunuyor…',
  intelProgressOcr: 'Taranmış {page}. sayfada yerel WASM OCR çalıştırılıyor…',
  intelErrAnalysisFailed: 'Belge analizi başarısız oldu.',
  intelTabBrief: 'Yönetici Özeti ve Maddeler',
  intelTabQa: 'Belgeye Sor (BM25 Soru-Cevap)',
  intelTabInvoice: 'Akıllı Fatura ve Fiş Ayrıştırıcı',
  intelBriefSummaryHeading: 'Çıkarımsal Yönetici Özeti (TextRank)',
  intelBriefJumpHint: 'Gitmek için herhangi bir [s.X] rozetine tıklayın',
  intelPageShort: 's.{page}',
  intelBriefEmptySummary:
    'Okunabilir metin cümlesi bulunamadı. Yukarıdan “Taramalarda Otomatik OCR” seçeneğini etkinleştirmeyi deneyin.',
  intelObligationsHeading: 'Temel Yükümlülükler, Koşullar ve Risk Maddeleri ({count})',
  intelTagPayment: 'Ödeme',
  intelTagTermination: 'Fesih',
  intelTagConfidentiality: 'Gizlilik',
  intelTagLiability: 'Sorumluluk / Garanti',
  intelTagObligation: 'Yükümlülük',
  intelKeywordsHeading: 'Öne Çıkan Anahtar Kelimeler (Sorgulamak İçin Tıklayın)',
  intelAmountsHeading: 'Önemli Parasal Tutarlar ({count})',
  intelAmountsEmpty: 'Para birimi tutarı algılanmadı.',
  intelDatesHeading: 'Önemli Tarihler ve Vadeler ({count})',
  intelDatesEmpty: 'Tarih algılanmadı.',
  intelContactsHeading: 'Algılanan İletişim Bilgileri ve IBAN’lar',
  intelQaPlaceholder: 'Bir soru sorun veya madde arayın (örn. "Ödeme vadesi nedir?")…',
  intelQaSubmitBtn: 'Kaynak Bul',
  intelQuickQaPayment: 'Ödeme koşulları ve son ödeme tarihi nedir?',
  intelQuickQaTotal: 'Toplam tutar veya ücret ne kadardır?',
  intelQuickQaTermination: 'Fesih veya iptal kuralları nelerdir?',
  intelQuickQaConfidentiality: 'Gizlilik, sorumluluk veya garanti yükümlülükleri nelerdir?',
  intelQaEmptyState:
    'Yukarıdan bu PDF hakkında istediğiniz soruyu sorun. Yanıtlar tarih/tutar/varlık güçlendiricili Okapi BM25 ile %100 çevrimdışı sıralanır ve doğrudan kaynak sayfalara bağlanır.',
  intelQaQuestionPrefix: 'S: {query}',
  intelQaLeadEmptyQuery:
    'Bir soru veya madde anahtar kelimesi girin (örn. "ödeme koşulları", "fesih bildirimi", "toplam tutar").',
  intelQaLeadNoMatch:
    '"{query}" için eşleşen madde bulunamadı. Bu PDF düz bir tarama ise yukarıdan "Taramalarda Otomatik OCR" seçeneğini etkinleştirip yeniden analiz edin.',
  intelQaLeadSingle: 'Sayfa {page} üzerinde bulundu: "{text}"',
  intelQaLeadMulti:
    'En iyi eşleşme Sayfa {page} üzerinde (belge genelinde {count} destekleyici kaynak): "{text}"',
  intelCitationPage: 'Sayfa {page}',
  intelMatchedTerms: 'Eşleşen: {terms}',
  intelInvoiceHeading: 'Yapılandırılmış Fatura / Fiş Çıkarımı',
  intelInvoiceSourceOcr: 'Yerel WASM OCR ile çıkarıldı',
  intelInvoiceSourceDigital: 'Dijital PDF metninden çıkarıldı',
  intelInvoiceReviewHint: 'Dışa aktarmadan önce tüm alanları gözden geçirin veya düzenleyin',
  intelInvoiceConfidence: 'Güven: %{score}',
  intelFieldVendor: 'Satıcı / Düzenleyen',
  intelFieldCustomer: 'Müşteri / Alıcı',
  intelFieldInvoiceNo: 'Fatura / Fiş No',
  intelFieldTaxId: 'Vergi No / VKN / TCKN / VAT',
  intelFieldInvoiceDate: 'Fatura Tarihi',
  intelFieldDueDate: 'Vade Tarihi',
  intelFieldIban: 'IBAN / Banka Hesabı',
  intelFieldCurrency: 'Para Birimi',
  intelFieldSubtotal: 'Ara Toplam (Net)',
  intelFieldTaxRate: 'Vergi Oranı (%)',
  intelFieldTaxAmount: 'Vergi / KDV',
  intelFieldWithholding: 'Stopaj / Tevkifat',
  intelFieldGrandTotal: 'Genel Toplam ({currency})',
  intelLineItemsHeading: 'Çıkarılan Kalemler ({count})',
  intelBtnAddRow: 'Satır Ekle',
  intelLineItemDefaultDesc: 'Yeni Kalem',
  intelLineItemsEmpty:
    'Çok sütunlu fatura kalemi otomatik algılanamadı — “+ Satır Ekle” düğmesine tıklayın veya doğrudan üst toplamları dışa aktarın.',
  intelColDesc: 'Açıklama',
  intelColQty: 'Miktar',
  intelColUnitPrice: 'Birim Fiyat',
  intelColTaxPct: 'Vergi %',
  intelColLineTotal: 'Satır Toplamı',
  intelRemoveRowTitle: 'Satırı sil',
  intelCsvDelimiterLabel: 'CSV Ayırıcısı:',
  intelCsvDelimComma: 'Virgül ( , ) — ABD / İngiltere',
  intelCsvDelimSemicolon: 'Noktalı Virgül ( ; ) — AB / DE / TR Excel',
  intelFooterPrivacy: 'Cihaz üzerinde %100 gizli işleme — sıfır bulut LLM çağrısı.',
  intelBtnCopyMarkdown: 'Markdown Kopyala',
  intelBtnDownloadBrief: 'Özeti İndir (.md)',
  intelBtnExportCsv: '.CSV Dışa Aktar',
  intelBtnExportXlsx: '.XLSX Dışa Aktar',
  intelToastCopiedBrief: 'Yönetici Özeti Markdown metni panoya kopyalandı!',
  intelToastDownloadedBrief: '"{file}" indirildi',
  intelToastCopiedInvoiceJson: 'Yapılandırılmış Fatura JSON verisi panoya kopyalandı!',
  intelToastExportedCsv: '"{file}" dışa aktarıldı',
  intelToastExportedXlsx: '2 sayfalı Excel "{file}" dışa aktarıldı',
  intelOcrLangEng: 'İngilizce (eng)',
  intelOcrLangTur: 'Türkçe (tur)',
  intelOcrLangDeu: 'Almanca (deu)',
  intelOcrLangFra: 'Fransızca (fra)',
  intelOcrLangSpa: 'İspanyolca (spa)',
  intelOcrLangIta: 'İtalyanca (ita)',
  intelOcrLangPor: 'Portekizce (por)',
  intelOcrLangNld: 'Felemenkçe (nld)',
  intelOcrLangPol: 'Lehçe (pol)',
  intelOcrLangCes: 'Çekçe (ces)',
  intelOcrLangRus: 'Rusça (rus)',
  intelOcrLangUkr: 'Ukraynaca (ukr)',
  intelOcrLangEll: 'Yunanca (ell)',
  intelOcrLangAra: 'Arapça (ara)',
  intelOcrLangJpn: 'Japonca (jpn)',
  intelOcrLangChiSim: 'Basitleştirilmiş Çince (chi_sim)',
  intelOcrLangEngTur: 'İngilizce + Türkçe (eng+tur)',
  intelOcrLangEngDeu: 'İngilizce + Almanca (eng+deu)',
  intelOcrLangEngTurDeu: 'İngilizce + Türkçe + Almanca (eng+tur+deu)',

  // StudyExportModal (study*)
  studyModalTitle: 'Çalışma Rehberi (Markdown) ve Anki Bilgi Kartı Aktarıcı',
  studyModalSubtitle:
    'PDF vurgularını, yapışkan notları ve yer imlerini Obsidian/Notion Markdown veya içe aktarılmaya hazır Anki (.tsv) kartlarına dönüştürün',
  studyCloseBtn: 'Kapat',
  studyStatHighlightOne: '1 Vurgu',
  studyStatHighlightsMany: '{count} Vurgu',
  studyStatNoteOne: '1 Yapışkan Not',
  studyStatNotesMany: '{count} Yapışkan Not',
  studyStatBookmarkOne: '1 Yer İmi',
  studyStatBookmarksMany: '{count} Yer İmi',
  studyStatCardOne: '1 Bilgi Kartı',
  studyStatCardsMany: '{count} Bilgi Kartı',
  studyBurnHighlightsTitle:
    'Oturum vurgularını Çoğaltma (Multiply) karıştırma moduyla PDF içine kalıcı olarak gömün',
  studyBurnHighlightsBtn: '{count} Vurguyu PDF’e Göm',
  studyTabAnki: 'Anki Bilgi Kartı Destesi (.TSV)',
  studyTabMarkdown: 'Markdown Çalışma Rehberi (.MD)',
  studyAnkiModeBasic: 'Temel Kartlar (Ön → Arka)',
  studyAnkiModeCloze: 'Boşluk Doldurma ({syntax})',
  studyBtnAddCard: 'Kart Ekle',
  studyDefaultFront: 'Yeni Çalışma Sorusu',
  studyDefaultBack: 'Temel yanıt veya tanım',
  studyDefaultClozeAnswer: 'cevap',
  studyDefaultClozeText: 'Temel kavram {syntax} şeklindedir.',
  studyScanningMsg: 'PDF içinde vurgular ve çalışma notları taranıyor…',
  studyEmptyAnkiDeck:
    'Henüz vurgu, yapışkan not veya yer imi yok! Anki destenizi oluşturmak için PDF Görüntüleyicide metin seçip Vurgula’ya tıklayın, Yapışkan Not ekleyin veya yukarıdan + Kart Ekle düğmesini kullanın.',
  studySourceHighlight: 'vurgu',
  studySourceNote: 'not',
  studySourceBookmark: 'yer imi',
  studySourceManual: 'manuel',
  studyCardHeader: 'Kart #{index} · Sayfa {page} ({source})',
  studyRemoveCardTitle: 'Kartı kaldır',
  studyLabelFront: 'Ön Yüz (Soru / Terim)',
  studyLabelBack: 'Arka Yüz (Yanıt / Alıntı)',
  studyLabelCloze: 'Boşluk Doldurma Metni ({syntax} söz dizimini kullanın)',
  studyLabelTags: 'Anki Etiketleri (boşlukla ayrılmış)',
  studyFooterAnkiHint:
    'Anki İçe Aktarma: Dosya → İçe Aktar → .tsv dosyasını seçin (üstbilgiler ayırıcıyı, not türünü ve etiketleri otomatik eşler).',
  studyBtnCopyTsv: 'TSV Kopyala',
  studyBtnDownloadTsv: 'Anki Destesini İndir (.tsv)',
  studyBtnCopyMd: 'Markdown Kopyala',
  studyBtnDownloadMd: 'Rehberi İndir (.md)',
  studyToastCopiedBasic: '{count} adet Anki temel kartı panoya kopyalandı!',
  studyToastCopiedCloze: '{count} adet Anki boşluk doldurma kartı panoya kopyalandı!',
  studyToastExportedTsv: '{count} Anki kartı "{file}" dosyasına aktarıldı',
  studyToastCopiedMd: 'Markdown Çalışma Rehberi panoya kopyalandı!',
  studyToastDownloadedMd: '"{file}" indirildi',

  // EditorialTemplateModal (editorial*)
  editorialCloseBtn: 'Kapat',
  editorialReflowingBadge: 'Uyarlanıyor',
  editorialReflowingTitle: 'Şablon değiştirirken özel metniniz korunur',
  editorialReflowOpenPdfTitle: '"{fileName}" dosyasından metni alıp yeniden biçimlendirin',
  editorialImportFileTitle: '.txt, .md, .docx veya .pdf içe aktarın',
  editorialTplColumnsBadge: '{count} sütun',
  editorialSyntaxLead: 'Düz metin veya Markdown otomatik ayrıştırılır:',
  editorialSyntaxTitle: '# Başlık',
  editorialSyntaxSection: '## Bölüm',
  editorialSyntaxQuote: '> Alıntı',
  editorialSyntaxBullet: '- Madde',
  editorialSyntaxNote: 'NOTE: Bilgi kutusu',
  editorialSyntaxAuthor: 'Author: Yazar',
  editorialSyntaxKeywords: 'Keywords: terim1, terim2',
  editorialFieldTitle: 'Başlık / Manşet',
  editorialFieldSubtitle: 'Alt Başlık / Spot',
  editorialFieldPublication: 'Yayın / Künye Başlığı',
  editorialFieldKicker: 'Üst Başlık / Kategori',
  editorialFieldAuthor: 'Yazar / İmza',
  editorialFieldDate: 'Tarih / Sayı',
  editorialFieldAffiliation: 'Kurum / Kuruluş',
  editorialFieldAbstract: 'Özet / Yönetici Özeti',
  editorialFieldKeywords: 'Anahtar Kelimeler (virgülle ayrılmış)',
  editorialFieldPullQuote: 'Öne Çıkan Alıntı',
  editorialPullQuotePlaceholder: 'İsteğe bağlı vurgulu alıntı…',
  editorialFieldMetaHighlights: 'Önemli Bilgi Etiketleri (El İlanı — | ile ayırın)',
  editorialMetaHighlightsPlaceholder: '24 Oca | 10:00–17:30 | Salon B | Ücretsiz Giriş',
  editorialFieldCtaLabel: 'Alt Bilgi Eylem Etiketi',
  editorialCtaLabelPlaceholder: 'Yerinizi Ayırtın',
  editorialFieldCtaUrl: 'Alt Bilgi URL / İletişim',
  editorialCtaUrlPlaceholder: 'ornek.org · bilgi@ornek.org',
  editorialHeroCaptionPlaceholder: 'Fotoğraf alt yazısı (isteğe bağlı)…',
  editorialRemoveCoverTitle: 'Kapak fotoğrafını kaldırın',
  editorialPageGridHeading: 'Sayfa ve Izgara',
  editorialResetDefaults: 'Varsayılanlara sıfırla',
  editorialPageSizeLabel: 'Sayfa Boyutu',
  editorialPageLetter: 'ABD Letter',
  editorialColumnsLabel: 'Sütun',
  editorialMarginsLabel: 'Kenar Boşluğu',
  editorialMarginCompact: 'Dar',
  editorialMarginStandard: 'Orta',
  editorialMarginWide: 'Geniş',
  editorialAccentPaletteHeading: 'Vurgu Renk Paleti',
  editorialCustomInkTitle: 'Özel vurgu mürekkep rengi',
  editorialPalIndigo: 'Çivit Baskı',
  editorialPalSlate: 'Mürekkep Arduvaz',
  editorialPalCrimson: 'Gazete Kırmızısı',
  editorialPalEmerald: 'Dergi Orman Yeşili',
  editorialPalTeal: 'Editoryal Petrol',
  editorialPalAmber: 'Aşı Altını',
  editorialTypographyHeading: 'Tipografi ve Unicode Yazı Tipi Kasası',
  editorialFontPairingLabel: 'Yazı Tipi Eşleşmesi',
  editorialPairingEditorialSerif: 'Editoryal Serif (Serif + Serif)',
  editorialPairingClassicPress: 'Klasik Basın (Sans Başlık + Serif Gövde)',
  editorialPairingModernSans: 'Modern Yalın (Sans + Sans)',
  editorialPairingAcademicSerif: 'Akademik Bilimsel (Times / Noto Serif)',
  editorialPairingCustom: 'Özel Yazı Tipi Kasası Eşleşmesi',
  editorialHeadingFontLabel: 'Başlık .TTF/.OTF',
  editorialBodyFontLabel: 'Gövde .TTF/.OTF',
  editorialFontAutoPairing: 'Otomatik (Eşleşme)',
  editorialBodySizeLabel: 'Metin Boyutu',
  editorialLineHeightLabel: 'Satır Yüksekliği',
  editorialDetailsHeading: 'Yayın Ayrıntıları',
  editorialOptJustified: 'İki yana yaslı metin',
  editorialOptDropCap: 'Başlangıç büyük ilk harfi',
  editorialOptColumnRules: 'Sütun ayırıcı çizgiler',
  editorialOptHeaderFooter: 'Üst bilgi ve sayfa numaraları',
  editorialOptNumberSections: 'Bölümleri otomatik numaralandır',
  editorialPreviewStats: '{pages} s. · {words} kelime · {size}',
  editorialUnicodeBadge: 'Unicode CIDFont Gömülü',
  editorialPrevPreviewTitle: 'Önceki önizleme sayfası',
  editorialNextPreviewTitle: 'Sonraki önizleme sayfası',
  editorialFooterRendering: 'Vektör PDF dizgisi yapılıyor…',
  editorialFooterReady: '{fileName} · %100 aranabilir vektör metin',
  editorialReflowUndoLabel: '{tag} şablonuna metin akıtma',
  editorialToastNoActivePdf: 'Metin akıtmak için açık bir PDF yok.',
  editorialToastNoSelectableText:
    'Etkin PDF’de seçilebilir metin yok — önce Çevrimdışı OCR çalıştırın.',
  editorialToastExtractedOpenPdf: '"{fileName}" metni şablona aktarıldı!',
  editorialErrExtractOpenPdf: 'Etkin PDF’den metin ayıklanamadı.',
  editorialToastNoReadableFileText: '"{fileName}" içinde okunabilir metin bulunamadı.',
  editorialToastReflowedFile: '"{fileName}" şablona uyarlandı!',
  editorialErrImportFile: 'Metin dosyası içe aktarılamadı.',
  editorialErrRenderPreview: 'PDF önizlemesi oluşturulamadı.',
  editorialToastDownloaded: '"{fileName}" indirildi ({size})',
  editorialToastAddedCover: 'Kapak görseli eklendi: "{fileName}"',
  editorialErrLoadImage: 'Görsel yüklenemedi.',
  editorialErrImgDecode: 'Görsel dosyası çözümlenemedi.',
  editorialErrCanvas: 'Tuval kullanılamıyor',
  editorialErrImgEncode: 'Görsel kodlanamadı',
  editorialTplIeeeName: 'Akademik Araştırma (2 Sütun IEEE)',
  editorialTplIeeeTag: '2 Sütun Makale',
  editorialTplIeeeSummary:
    'Ortalı başlık bloğu, özet ve anahtar kelimeler, Romen rakamlı iki sütunlu gövde, kaynakça.',
  editorialTplApaName: 'Akademik Makale (APA Stili)',
  editorialTplApaTag: '1 Sütun Makale',
  editorialTplApaSummary:
    'Geniş tek sütun kenar boşlukları, üst başlık, özet, yapılandırılmış başlıklar ve asılı kaynakça.',
  editorialTplOpedName: 'Görüş / Köşe Yazısı',
  editorialTplOpedTag: 'Köşe Yazısı',
  editorialTplOpedSummary:
    'Güçlü serif manşet, spot, çift editoryal çizgi, 3 satır büyük ilk harf ve vurgu alıntısı.',
  editorialTplNewsName: 'Haber Makalesi (3 Sütun Gazete)',
  editorialTplNewsTag: '3 Sütun Haber',
  editorialTplNewsSummary:
    'Gazete logo başlığı, geniş manşet, ana fotoğraf, dikey çizgiler ve 3 net sütun.',
  editorialTplMagName: 'Dergi Özel Dosya Yayılımı',
  editorialTplMagTag: 'Dergi',
  editorialTplMagSummary:
    'Güçlü vurgulu üst şerit, kapak fotoğrafı alanı, büyük ilk harf, alıntı kartları ve 2 sütun akış.',
  editorialTplFlyerName: 'Etkinlik ve Tanıtım El İlanı',
  editorialTplFlyerTag: 'El İlanı',
  editorialTplFlyerSummary:
    'Dikkat çekici renkli üst başlık, hızlı bilgi şeridi, 2 sütun özellik kartları ve CTA alt çubuğu.',
  editorialTplExecName: 'Yönetici Özeti ve Raporu',
  editorialTplExecTag: 'Rapor',
  editorialTplExecSummary:
    'Yan vurgulu başlık bloğu, gölgeli yönetici özeti kutusu, net hiyerarşi ve Sayfa X / Y alt bilgisi.',
  editorialTplNewsletterName: 'Modern Özet Bülteni',
  editorialTplNewsletterTag: 'Bülten',
  editorialTplNewsletterSummary:
    'Sade üst başlık bandı, sayı bilgisi, giriş özeti, 2 sütun özet haberler ve duyuru şeridi.',

  // OcrStudioModal (ocrStudio*)
  ocrStudioTitle: 'Yerel OCR, Eğrilik Düzeltme ve Çevrimdışı Dil Paketi Stüdyosu',
  ocrStudioSubtitle:
    '%100 cihaz üzerinde SIMD WebAssembly OCR · ±15° Otomatik Düzeltme · Gerçek Unicode CIDFont gömme',
  ocrStudioCloseBtn: 'Kapat',
  ocrStudioOfflineReady: 'Çevrimdışı Hazır',
  ocrStudioActiveOcrLabel: 'Etkin OCR:',
  ocrStudioSourceSelfHostCdn: 'Yerel Sunucu + CDN',
  ocrStudioSourceSelfHostOnly: 'Yalnızca Yerel Sunucu',
  ocrStudioSelfHostPlaceholder:
    './tesseract/tessdata veya https://assets.ornek.com/tessdata',
  ocrStudioResetBtn: 'Sıfırla',
  ocrStudioExportPackTitle: '{fileName} dosyasını dışa aktar',
  ocrStudioDeletePackTitle: 'Çevrimdışı IndexedDB önbelleğinden kaldır',
  ocrStudioScopeLabel: 'Tanınacak Sayfalar',
  ocrStudioScopeScanned: 'Yalnızca Taranmış Sayfalar ({count} algılandı)',
  ocrStudioScopeCurrent: 'Geçerli Sayfa (Sayfa {page})',
  ocrStudioScopeSelected: 'Seçili Sayfalar ({count})',
  ocrStudioScopeAll: 'Tüm Sayfalar ({count})',
  ocrStudioOfflineLangsLabel: 'Çevrimdışı Diller ({langs})',
  ocrStudioChipTitle: '{name} ({nativeName}) — Durum: {source}',
  ocrStudioRecognizingBtn: 'Tanınıyor…',
  ocrStudioRecognizeOnePage: '1 Sayfayı Tanı',
  ocrStudioRecognizeManyPages: '{count} Sayfayı Tanı',
  ocrStudioPageIndicator: 'Sayfa {current} / {total}',
  ocrStudioConfidenceBadge: 'Güven: %{conf} • {lines} satır',
  ocrStudioDeskewedAlt: 'Düzeltilmiş Sayfa {page}',
  ocrStudioTranscriptHeading: 'Tanınan Satırlar — Sayfa {page} (Düzeltmek için tıklayın)',
  ocrStudioCopiedBtn: 'Kopyalandı!',
  ocrStudioCopyTextBtn: 'Metni Kopyala',
  ocrStudioEmptyPageTitle: 'Sayfa {page} için henüz OCR sonucu yok.',
  ocrStudioEmptyPageHint:
    'Otomatik düzeltmek ve metni yerelde çıkarmak için yukarıdaki Tanı düğmesine tıklayın ({langs}).',
  ocrStudioNoBlocksMsg: 'Bu sayfada metin bloğu algılanmadı.',
  ocrStudioDeleteLineTitle: 'Tanınan bu satırı yoksay / kaldır',
  ocrStudioEmbedModeHeading: 'PDF Gömme Modu (Gerçek Unicode CIDFont)',
  ocrStudioModeATitle: 'Mod A: Aranabilir PDF (Görünmez Katman)',
  ocrStudioModeABadge: 'Önerilen',
  ocrStudioModeADesc:
    'Tarama görsellerini korur (Otomatik Düzeltme açıksa düzeltilmiş) ve altına tam hizalı seçilebilir Unicode metin yerleştirir.',
  ocrStudioModeBTitle: 'Mod B: Düzenlenebilir Metin Yeniden İnşası',
  ocrStudioModeBDesc:
    'Tarama karakterlerinin üzerindeki kağıt arka planını temizler ve net, görünür Unicode vektör PDF metin nesneleri yazar.',
  ocrStudioFooterReadyDeskew:
    '{pageCount} sayfaya Unicode OCR + {deskewCount} düzeltilmiş tarama gömmeye hazır.',
  ocrStudioFooterReady: '{pageCount} sayfaya Unicode OCR gömmeye hazır.',
  ocrStudioFooterIdle:
    '{count} çevrimdışı dil paketi hazır (ENG, TUR, DEU dahili) · %100 gizli.',
  ocrStudioCancelBtn: 'İptal',
  ocrStudioApplyBtn: 'Belgeye OCR Uygula ({count})',
  ocrStudioToastCached: '"{name}" ({code}) çevrimdışı önbelleğe alındı ({size})!',
  ocrStudioErrDownload: '"{code}" dil paketi indirilemedi.',
  ocrStudioErrImportFile: '"{fileName}" içe aktarılamadı',
  ocrStudioToastImportedOne: 'Çevrimdışı OCR paketi "{code}" IndexedDB’ye aktarıldı!',
  ocrStudioToastImportedMany: '{count} çevrimdışı OCR dil paketi içe aktarıldı ({codes})!',
  ocrStudioToastRemoved: 'Önbellekteki OCR paketi kaldırıldı: "{name}" ({code})',
  ocrStudioProgressLoading: 'Çevrimdışı OCR modeli yükleniyor ({langs})…',
  ocrStudioProgressPage: 'Sayfa {page} ({current}/{total}): {status} (%{pct})',
  ocrStudioProgressComplete: 'Metin tanıma tamamlandı!',
  ocrStudioErrOcrPrefix: 'OCR hatası: {message}',
  ocrStudioErrRunFallback:
    'OCR çalıştırılamadı. Dil Paketleri sekmesinden çevrimdışı paketleri kontrol edin veya yerel .traineddata dosyası aktarın.',
  ocrStudioPageSeparator: '--- Sayfa {page} ---',
  ocrStudioSummaryDeskewNote: ' + {count} sayfa otomatik düzeltildi',
  ocrStudioApplySummary: '{count} sayfada OCR ({langs}){deskewNote}',
  ocrStudioErrEmbed: 'OCR metni PDF’e gömülemedi.',
  ocrStudioStatusDetectingSkew: 'Tarama eğriliği algılanıyor (Otomatik Düzeltme)…',
  ocrStudioStatusStraightening: 'Otomatik düzeltme uygulanıyor {angle}…',
  ocrStudioStatusCachingPack: 'Çevrimdışı paket önbelleğe alınıyor: "{code}"',
  ocrStudioStatusLoadingCore: 'OCR motor çekirdeği yükleniyor',
  ocrStudioStatusInitEngine: 'OCR motoru başlatılıyor',
  ocrStudioStatusLoadingLang: 'Dil modeli yükleniyor',
  ocrStudioStatusInitApi: 'Tanıma hattı başlatılıyor',
  ocrStudioStatusRecognizingText: 'Metin tanınıyor',
  ocrStudioLangEng: 'İngilizce',
  ocrStudioLangTur: 'Türkçe',
  ocrStudioLangDeu: 'Almanca',
  ocrStudioLangFra: 'Fransızca',
  ocrStudioLangSpa: 'İspanyolca',
  ocrStudioLangIta: 'İtalyanca',
  ocrStudioLangPor: 'Portekizce',
  ocrStudioLangNld: 'Felemenkçe',
  ocrStudioLangPol: 'Lehçe',
  ocrStudioLangCes: 'Çekçe',
  ocrStudioLangRus: 'Rusça',
  ocrStudioLangUkr: 'Ukraynaca',
  ocrStudioLangEll: 'Yunanca',
  ocrStudioLangAra: 'Arapça',
  ocrStudioLangJpn: 'Japonca',
  ocrStudioLangChiSim: 'Çince (Basitleştirilmiş)',
  ocrStudioLangCustom: 'Özel ({code})',
  ocrStudioScriptLatin: 'Latin Alfabesi',
  ocrStudioScriptLatinTr: 'Latin (Türkçe: ğşİı)',
  ocrStudioScriptLatinDe: 'Latin (Almanca: äöüß)',
  ocrStudioScriptLatinCe: 'Latin (Orta Avrupa)',
  ocrStudioScriptCyrillic: 'Kiril',
  ocrStudioScriptGreek: 'Yunan',
  ocrStudioScriptArabic: 'Arap',
  ocrStudioScriptCustomLstm: 'Özel LSTM',

  // DynamicStampModal (stamp*)
  stampModalTitle: 'Dinamik İş Damgası Kitaplığı',
  stampModalSubtitle: 'Canlı tarih ve inceleyen bilgisiyle net Retina kaşe damgaları oluşturun',
  stampCloseBtn: 'Kapat',
  stampPresetApproved: 'ONAYLANDI',
  stampPresetPaid: 'ÖDENDİ',
  stampPresetReceived: 'TESLİM ALINDI',
  stampPresetReviewed: 'İNCELENDİ',
  stampPresetConfidential: 'GİZLİ',
  stampPresetVoid: 'GEÇERSİZ',
  stampPresetFinal: 'NİHAİ',
  stampPresetCustom: 'ÖZEL',
  stampDefaultCustomTitle: 'ASLI GİBİDİR',
  stampDefaultSubtitle: 'Yetkili Onayı',
  stampCustomHeadingLabel: 'Özel Damga Başlığı',
  stampCustomHeadingPlaceholder: 'örn. DEFTERE İŞLENDİ',
  stampSubtitleLabel: 'İnceleyen / Departman Alt Satırı',
  stampSubtitlePlaceholder: 'örn. Hukuk İncelemesi / Muhasebe',
  stampInkPaletteLabel: 'Mürekkep Renk Paleti',
  stampColorEmerald: 'Zümrüt Onay Yeşili',
  stampColorCrimson: 'Koyu Uyarı Kırmızısı',
  stampColorCobalt: 'Kobalt Yönetici Mavisi',
  stampColorViolet: 'Arşiv Moru',
  stampIncludeDateLabel: 'Bugünün ISO Tarihini Damgala ({date})',
  stampSavedLabel: 'Damga: {title}',
  stampTargetPage: 'Hedef: Sayfa {page}',
  stampSaveToVault: 'Kasaya Kaydet',
  stampPlaceOnPage: 'Sayfa {page} Üzerine Damgala',

  // ComparePdfsModal (compare*)
  compareCloseBtn: 'Kapat',
  compareSlotOriginal: 'ORİJİNAL (A)',
  compareSlotRevised: 'REVİZE (B)',
  compareSelectPdfA: 'PDF A Seçin',
  compareSelectPdfB: 'Revize PDF B Seçin…',
  compareOpenPdfABtn: 'PDF A Aç',
  compareOpenPdfBBtn: 'PDF B Aç',
  compareTabPageCount: '{fileName} ({count} s.)',
  compareDemoRevBBtn: 'Demo Rev. B',
  compareDemoRevBTitle:
    'Test etmek için Belge A’nın çok sayfalı revize karşı taraf sürümünü oluşturun!',
  compareHeroTitle: 'İki PDF’i Eşzamanlı Çift Kaydırma ve Değişiklik Gezgini ile Karşılaştırın',
  compareHeroBody:
    'Belge A olarak {docName} yüklü. Revize PDF (B) seçin, başka bir açık sekme belirleyin veya çok sayfalı redline farklarını inceleyip işaretli Redline PDF dışa aktarmak için Karşı Taraf Revizyon Demosunu Deneyin düğmesine tıklayın!',
  compareChooseRevisedBtn: 'Revize PDF (B) Seçin',
  compareTryDemoBtn: 'Karşı Taraf Revizyon Demosunu Deneyin',
  compareZoomOutTitle: 'Uzaklaştır',
  compareZoomInTitle: 'Yakınlaştır',
  comparePageShort: 'S.{page}',
  comparePageLabel: 'Sayfa {page}',
  compareNotInOriginal: 'Orijinalde (A) Yok',
  compareDeletedInRevised: 'Revizede (B) Silinmiş',
  comparePixelAltered: '%{pct} değişti',
  compareIdentical: 'Aynı',
  comparePageChangeCount: '{count} değişiklik',
  compareAltOriginalPage: 'Orijinal Sayfa {page}',
  compareAltRevisedPage: 'Revize Sayfa {page}',
  compareHeatmapOriginalHead: 'Orijinal (A) — Sayfa {page}',
  compareHeatmapRevisedHead: 'Revize (B) — Sayfa {page}',
  compareHeatmapDiffHead: 'Piksel Fark Isı Haritası (%{pct} değişti)',
  compareAltOriginalGeneric: 'Orijinal sayfa',
  compareAltRevisedGeneric: 'Revize sayfa',
  compareAltHeatmapGeneric: 'Piksel fark ısı haritası',
  compareCurtainPrompt:
    'Sayfa {page}: {orig} ile {rev} arasında karşılaştırmak için kaydırıcıyı sürükleyin',
  compareCurtainSliderAria: 'Karşılaştırma perdesi kaydırıcısı',
  compareAltCurtainBase: 'Revize B alt katman',
  compareAltCurtainOverlay: 'Orijinal A üst katman',
  compareClausesAdded: '+{count} eklendi',
  compareClausesRemoved: '−{count} silindi',
  compareClausesModified: '~{count} değiştirildi',
  compareShowChangedOnly: 'Yalnızca Değişen Satırları Göster',
  compareNavEmpty: 'Orijinal (A) ile Revize (B) arasında eşleşen değişiklik bulunamadı.',
  compareKindAdded: 'EKLENDİ',
  compareKindRemoved: 'SİLİNDİ',
  compareKindModified: 'DEĞİŞTİRİLDİ',
  compareKindVisual: 'GÖRSEL',
  compareVisualDiffRegion: 'Görsel / grafik farkı ({dims} bölgesi)',
  compareExportLayoutTitle: 'Redline PDF Dışa Aktarma Düzeni',
  compareBuildingPdf: 'PDF Oluşturuluyor…',
  compareBusyComparing:
    'PDF konumsal maddeleri, satır içi kelimeler ve piksel bölgeleri karşılaştırılıyor…',
  compareAnalyzingPage:
    'Sayfa {page} / {total} analiz ediliyor (konumsal maddeler + piksel bölgeleri)…',
  compareBusyDemo:
    'Çok sayfalı karşı taraf revizyonu oluşturuluyor ve Diff Stüdyosu v2 çalıştırılıyor…',
  compareErrCompare: 'PDF karşılaştırması başarısız oldu.',
  compareErrExport: 'Redline PDF oluşturulamadı.',
  compareToastOpenedTab: 'Redline Karşılaştırma PDF’i "{fileName}" yeni sekmede açıldı!',
  compareToastExportedPdf:
    'Redline Karşılaştırma PDF’i "{fileName}" dışa aktarıldı ({count} değişiklik)',
  compareToastExportedCsv: '{count} değişiklik "{fileName}" dosyasına aktarıldı',
  comparePrevChangeTitle: 'Önceki değişiklik (Alt+↑)',
  compareNextChangeTitle: 'Sonraki değişiklik (Alt+↓)',

  // OpenSourceNoticesModal (notices*)
  noticesLoadError: 'Paketli THIRD_PARTY_NOTICES.txt dosyası çevrimdışı olarak yüklenemedi.',
  noticesCloseAria: 'Kapat',
  noticesLoading: 'Paketli THIRD_PARTY_NOTICES.txt yükleniyor…',
  noticesFooterBundled: 'Çevrimdışı paketli · THIRD_PARTY_NOTICES.txt',
  noticesCopy: 'Kopyala',
  noticesCopied: 'Kopyalandı',
  noticesDownloadTxt: '.TXT İndir',
};

export const m4De: M4Dictionary = {
  // DocumentIntelligenceModal (intel*)
  intelModalTitle: 'Lokale Dokumentanalyse & Intelligenter Rechnungs-Parser',
  intelModalSubtitle:
    '100 % Offline-TextRank-Kurzbericht, BM25-Quellen-Q&A & mehrsprachige Rechnungs-/Belegextraktion → .CSV / .XLSX (ohne Cloud)',
  intelCloseBtn: 'Schließen',
  intelStatPages: '{count} Seite(n)',
  intelStatWords: '{count} Wörter',
  intelStatReadMin: '~{min} Min. Lesezeit',
  intelStatusReady: 'Bereit',
  intelScannedWarning:
    'Gescannte Seiten erkannt — aktivieren Sie Auto-OCR für vollständige Extraktion',
  intelAutoOcrLabel: 'Scans automatisch per OCR erkennen',
  intelBtnAnalyzing: 'Wird analysiert…',
  intelBtnReanalyze: 'Erneut analysieren',
  intelBusyIndexing: 'Dokumentseiten werden lokal indiziert…',
  intelProgressReading: 'Seite {page} von {total} wird gelesen…',
  intelProgressOcr: 'Lokale WASM-OCR auf gescannter Seite {page} wird ausgeführt…',
  intelErrAnalysisFailed: 'Dokumentanalyse fehlgeschlagen.',
  intelTabBrief: 'Kurzbericht & Klauseln',
  intelTabQa: 'Dokument fragen (BM25 Q&A)',
  intelTabInvoice: 'Intelligenter Rechnungs- & Beleg-Parser',
  intelBriefSummaryHeading: 'Extraktive Zusammenfassung (TextRank)',
  intelBriefJumpHint: 'Zum Springen auf ein [S.X]-Badge klicken',
  intelPageShort: 'S.{page}',
  intelBriefEmptySummary:
    'Keine lesbaren Textsätze gefunden. Aktivieren Sie oben „Scans automatisch per OCR erkennen“.',
  intelObligationsHeading: 'Wichtige Pflichten, Bedingungen & Risikoklauseln ({count})',
  intelTagPayment: 'Zahlung',
  intelTagTermination: 'Kündigung',
  intelTagConfidentiality: 'Vertraulichkeit',
  intelTagLiability: 'Haftung / Gewährleistung',
  intelTagObligation: 'Verpflichtung',
  intelKeywordsHeading: 'Wichtigste Schlüsselwörter (zum Abfragen klicken)',
  intelAmountsHeading: 'Wichtige Geldbeträge ({count})',
  intelAmountsEmpty: 'Keine Geldbeträge erkannt.',
  intelDatesHeading: 'Wichtige Termine & Fristen ({count})',
  intelDatesEmpty: 'Keine Datumsangaben erkannt.',
  intelContactsHeading: 'Erkannte Kontakte & IBANs',
  intelQaPlaceholder: 'Frage stellen oder Klauseln suchen (z. B. „Wann ist die Zahlungsfrist?“)…',
  intelQaSubmitBtn: 'Fundstellen suchen',
  intelQuickQaPayment: 'Wie lauten die Zahlungsbedingungen und das Fälligkeitsdatum?',
  intelQuickQaTotal: 'Wie hoch ist der Gesamtbetrag oder die Gebühr?',
  intelQuickQaTermination: 'Welche Kündigungs- oder Stornierungsregeln gelten?',
  intelQuickQaConfidentiality:
    'Welche Vertraulichkeits-, Haftungs- oder Gewährleistungspflichten bestehen?',
  intelQaEmptyState:
    'Stellen Sie oben eine beliebige Frage zu diesem PDF. Antworten werden zu 100 % offline per Okapi BM25 (mit Datums-, Betrags- und Entitätsgewichtung) ermittelt und direkt mit den Quellseiten verknüpft.',
  intelQaQuestionPrefix: 'F: {query}',
  intelQaLeadEmptyQuery:
    'Geben Sie eine Frage oder Klausel-Stichwörter ein (z. B. „Zahlungsbedingungen“, „Kündigungsfrist“, „Gesamtbetrag“).',
  intelQaLeadNoMatch:
    'Keine passenden Klauseln für „{query}“ gefunden. Falls dieses PDF ein reiner Scan ist, aktivieren Sie oben „Scans automatisch per OCR erkennen“ und analysieren Sie erneut.',
  intelQaLeadSingle: 'Gefunden auf Seite {page}: „{text}“',
  intelQaLeadMulti:
    'Bester Treffer auf Seite {page} ({count} belegende Fundstellen im Dokument): „{text}“',
  intelCitationPage: 'Seite {page}',
  intelMatchedTerms: 'Treffer: {terms}',
  intelInvoiceHeading: 'Strukturierte Rechnungs- & Belegextraktion',
  intelInvoiceSourceOcr: 'Per lokaler WASM-OCR extrahiert',
  intelInvoiceSourceDigital: 'Aus digitalem PDF-Text extrahiert',
  intelInvoiceReviewHint: 'Prüfen oder bearbeiten Sie die Felder vor dem Export',
  intelInvoiceConfidence: 'Konfidenz: {score} %',
  intelFieldVendor: 'Lieferant / Aussteller',
  intelFieldCustomer: 'Kunde / Rechnungsempfänger',
  intelFieldInvoiceNo: 'Rechnungs-/Belegnummer',
  intelFieldTaxId: 'Steuer-Nr. / USt-IdNr. / VAT',
  intelFieldInvoiceDate: 'Rechnungsdatum',
  intelFieldDueDate: 'Fälligkeitsdatum',
  intelFieldIban: 'IBAN / Bankkonto',
  intelFieldCurrency: 'Währung',
  intelFieldSubtotal: 'Zwischensumme (Netto)',
  intelFieldTaxRate: 'Steuersatz (%)',
  intelFieldTaxAmount: 'Steuerbetrag (MwSt)',
  intelFieldWithholding: 'Quellensteuer / Einbehalt',
  intelFieldGrandTotal: 'Gesamtbetrag ({currency})',
  intelLineItemsHeading: 'Erkannte Positionen ({count})',
  intelBtnAddRow: 'Zeile hinzufügen',
  intelLineItemDefaultDesc: 'Neue Position',
  intelLineItemsEmpty:
    'Keine mehrspaltigen Positionen automatisch erkannt — klicken Sie auf „+ Zeile hinzufügen“ oder exportieren Sie direkt die Kopfbeträge.',
  intelColDesc: 'Beschreibung',
  intelColQty: 'Menge',
  intelColUnitPrice: 'Einzelpreis',
  intelColTaxPct: 'Steuer %',
  intelColLineTotal: 'Gesamtpreis',
  intelRemoveRowTitle: 'Zeile entfernen',
  intelCsvDelimiterLabel: 'CSV-Trennzeichen:',
  intelCsvDelimComma: 'Komma ( , ) — US / UK',
  intelCsvDelimSemicolon: 'Semikolon ( ; ) — EU / DE / TR Excel',
  intelFooterPrivacy: '100 % private Verarbeitung auf Ihrem Gerät — keine Cloud-LLM-Aufrufe.',
  intelBtnCopyMarkdown: 'Markdown kopieren',
  intelBtnDownloadBrief: 'Kurzbericht laden (.md)',
  intelBtnExportCsv: '.CSV exportieren',
  intelBtnExportXlsx: '.XLSX exportieren',
  intelToastCopiedBrief: 'Markdown-Kurzbericht in die Zwischenablage kopiert!',
  intelToastDownloadedBrief: '„{file}“ heruntergeladen',
  intelToastCopiedInvoiceJson: 'Strukturiertes Rechnungs-JSON in die Zwischenablage kopiert!',
  intelToastExportedCsv: '„{file}“ exportiert',
  intelToastExportedXlsx: '2-Blatt-Excel „{file}“ exportiert',
  intelOcrLangEng: 'Englisch (eng)',
  intelOcrLangTur: 'Türkisch (tur)',
  intelOcrLangDeu: 'Deutsch (deu)',
  intelOcrLangFra: 'Französisch (fra)',
  intelOcrLangSpa: 'Spanisch (spa)',
  intelOcrLangIta: 'Italienisch (ita)',
  intelOcrLangPor: 'Portugiesisch (por)',
  intelOcrLangNld: 'Niederländisch (nld)',
  intelOcrLangPol: 'Polnisch (pol)',
  intelOcrLangCes: 'Tschechisch (ces)',
  intelOcrLangRus: 'Russisch (rus)',
  intelOcrLangUkr: 'Ukrainisch (ukr)',
  intelOcrLangEll: 'Griechisch (ell)',
  intelOcrLangAra: 'Arabisch (ara)',
  intelOcrLangJpn: 'Japanisch (jpn)',
  intelOcrLangChiSim: 'Chinesisch vereinfacht (chi_sim)',
  intelOcrLangEngTur: 'Englisch + Türkisch (eng+tur)',
  intelOcrLangEngDeu: 'Englisch + Deutsch (eng+deu)',
  intelOcrLangEngTurDeu: 'Englisch + Türkisch + Deutsch (eng+tur+deu)',

  // StudyExportModal (study*)
  studyModalTitle: 'Lernleitfaden (Markdown) & Anki-Lernkarten-Exporter',
  studyModalSubtitle:
    'PDF-Markierungen, Haftnotizen & Lesezeichen als Obsidian/Notion-Markdown oder importfertige Anki-Lernkarten (.tsv) exportieren',
  studyCloseBtn: 'Schließen',
  studyStatHighlightOne: '1 Markierung',
  studyStatHighlightsMany: '{count} Markierungen',
  studyStatNoteOne: '1 Haftnotiz',
  studyStatNotesMany: '{count} Haftnotizen',
  studyStatBookmarkOne: '1 Lesezeichen',
  studyStatBookmarksMany: '{count} Lesezeichen',
  studyStatCardOne: '1 Lernkarte',
  studyStatCardsMany: '{count} Lernkarten',
  studyBurnHighlightsTitle:
    'Sitzungsmarkierungen dauerhaft im Multiplizieren-Modus in das PDF einbrennen',
  studyBurnHighlightsBtn: '{count} Markierung(en) in PDF einbrennen',
  studyTabAnki: 'Anki-Lernkartendeck (.TSV)',
  studyTabMarkdown: 'Markdown-Lernleitfaden (.MD)',
  studyAnkiModeBasic: 'Basiskarten (Vorder- → Rückseite)',
  studyAnkiModeCloze: 'Lückentext ({syntax})',
  studyBtnAddCard: 'Karte hinzufügen',
  studyDefaultFront: 'Neue Lernfrage',
  studyDefaultBack: 'Wichtige Antwort oder Definition',
  studyDefaultClozeAnswer: 'Antwort',
  studyDefaultClozeText: 'Das zentrale Konzept ist {syntax}.',
  studyScanningMsg: 'PDF wird nach Markierungen & Lernnotizen durchsucht…',
  studyEmptyAnkiDeck:
    'Noch keine Markierungen, Haftnotizen oder Lesezeichen vorhanden! Markieren Sie Text im PDF-Betrachter, fügen Sie Haftnotizen hinzu oder klicken Sie oben auf + Karte hinzufügen, um Ihr Anki-Deck zu erstellen.',
  studySourceHighlight: 'Markierung',
  studySourceNote: 'Notiz',
  studySourceBookmark: 'Lesezeichen',
  studySourceManual: 'manuell',
  studyCardHeader: 'Karte #{index} · Seite {page} ({source})',
  studyRemoveCardTitle: 'Karte entfernen',
  studyLabelFront: 'Vorderseite (Frage / Begriff)',
  studyLabelBack: 'Rückseite (Antwort / Zitat)',
  studyLabelCloze: 'Lückentext-Karte ({syntax}-Syntax verwenden)',
  studyLabelTags: 'Anki-Schlagwörter (durch Leerzeichen getrennt)',
  studyFooterAnkiHint:
    'Anki-Import: Datei → Importieren → .tsv-Datei wählen (Kopfzeilen ordnen Trennzeichen, Notiztyp & Schlagwörter automatisch zu).',
  studyBtnCopyTsv: 'TSV kopieren',
  studyBtnDownloadTsv: 'Anki-Deck laden (.tsv)',
  studyBtnCopyMd: 'Markdown kopieren',
  studyBtnDownloadMd: 'Leitfaden laden (.md)',
  studyToastCopiedBasic: '{count} Anki-Basiskarte(n) in die Zwischenablage kopiert!',
  studyToastCopiedCloze: '{count} Anki-Lückentextkarte(n) in die Zwischenablage kopiert!',
  studyToastExportedTsv: '{count} Anki-Karten nach „{file}“ exportiert',
  studyToastCopiedMd: 'Markdown-Lernleitfaden in die Zwischenablage kopiert!',
  studyToastDownloadedMd: '„{file}“ heruntergeladen',

  // EditorialTemplateModal (editorial*)
  editorialCloseBtn: 'Schließen',
  editorialReflowingBadge: 'Textfluss aktiv',
  editorialReflowingTitle: 'Ihr eigener Text bleibt beim Vorlagenwechsel erhalten',
  editorialReflowOpenPdfTitle: 'Text aus „{fileName}“ extrahieren und neu formatieren',
  editorialImportFileTitle: '.txt, .md, .docx oder .pdf importieren',
  editorialTplColumnsBadge: '{count}-spaltig',
  editorialSyntaxLead: 'Klartext oder Markdown automatisch geparst:',
  editorialSyntaxTitle: '# Titel',
  editorialSyntaxSection: '## Abschnitt',
  editorialSyntaxQuote: '> Zitat',
  editorialSyntaxBullet: '- Punkt',
  editorialSyntaxNote: 'NOTE: Hinweisbox',
  editorialSyntaxAuthor: 'Author: Autor',
  editorialSyntaxKeywords: 'Keywords: Begriff1, Begriff2',
  editorialFieldTitle: 'Titel / Überschrift',
  editorialFieldSubtitle: 'Untertitel / Vorspann',
  editorialFieldPublication: 'Publikation / Titelkopf',
  editorialFieldKicker: 'Dachzeile / Kategorie',
  editorialFieldAuthor: 'Autor / Verfasser',
  editorialFieldDate: 'Datum / Ausgabe',
  editorialFieldAffiliation: 'Institution / Organisation',
  editorialFieldAbstract: 'Abstract / Zusammenfassung',
  editorialFieldKeywords: 'Schlagwörter (kommagetrennt)',
  editorialFieldPullQuote: 'Hervorgehobenes Zitat',
  editorialPullQuotePlaceholder: 'Optionales hervorgehobenes Zitat…',
  editorialFieldMetaHighlights: 'Wichtige Detail-Chips (Flyer — mit | trennen)',
  editorialMetaHighlightsPlaceholder: '24. Jan | 10:00–17:30 | Halle B | Eintritt frei',
  editorialFieldCtaLabel: 'Fußzeilen-CTA-Beschriftung',
  editorialCtaLabelPlaceholder: 'Platz reservieren',
  editorialFieldCtaUrl: 'Fußzeilen-URL / Kontakt',
  editorialCtaUrlPlaceholder: 'beispiel.de · info@beispiel.de',
  editorialHeroCaptionPlaceholder: 'Bildunterschrift (optional)…',
  editorialRemoveCoverTitle: 'Titelbild entfernen',
  editorialPageGridHeading: 'Seite & Raster',
  editorialResetDefaults: 'Zurücksetzen',
  editorialPageSizeLabel: 'Seitenformat',
  editorialPageLetter: 'US-Letter',
  editorialColumnsLabel: 'Spalten',
  editorialMarginsLabel: 'Seitenränder',
  editorialMarginCompact: 'Schmal',
  editorialMarginStandard: 'Mittel',
  editorialMarginWide: 'Breit',
  editorialAccentPaletteHeading: 'Akzent-Farbpalette',
  editorialCustomInkTitle: 'Benutzerdefinierte Akzentfarbe',
  editorialPalIndigo: 'Indigo-Presse',
  editorialPalSlate: 'Tintenschiefer',
  editorialPalCrimson: 'Feuilleton-Rot',
  editorialPalEmerald: 'Journal-Tannengrün',
  editorialPalTeal: 'Redaktions-Petrol',
  editorialPalAmber: 'Ockergold',
  editorialTypographyHeading: 'Typografie & Unicode-Schriften-Tresor',
  editorialFontPairingLabel: 'Schriftpaarung',
  editorialPairingEditorialSerif: 'Redaktions-Serif (Serif + Serif)',
  editorialPairingClassicPress: 'Klassische Presse (Sans-Titel + Serif-Text)',
  editorialPairingModernSans: 'Modern Klar (Sans + Sans)',
  editorialPairingAcademicSerif: 'Akademisch Wissenschaftlich (Times / Noto Serif)',
  editorialPairingCustom: 'Benutzerdefinierte Tresor-Paarung',
  editorialHeadingFontLabel: 'Überschrift .TTF/.OTF',
  editorialBodyFontLabel: 'Fließtext .TTF/.OTF',
  editorialFontAutoPairing: 'Automatisch (Paarung)',
  editorialBodySizeLabel: 'Schriftgröße',
  editorialLineHeightLabel: 'Zeilenhöhe',
  editorialDetailsHeading: 'Redaktionelle Details',
  editorialOptJustified: 'Blocksatz',
  editorialOptDropCap: 'Initiale am Anfang',
  editorialOptColumnRules: 'Spaltentrennlinien',
  editorialOptHeaderFooter: 'Kopfzeile & Seitenzahlen',
  editorialOptNumberSections: 'Abschnitte automatisch nummerieren',
  editorialPreviewStats: '{pages} S. · {words} Wörter · {size}',
  editorialUnicodeBadge: 'Unicode-CIDFont',
  editorialPrevPreviewTitle: 'Vorherige Vorschauseite',
  editorialNextPreviewTitle: 'Nächste Vorschauseite',
  editorialFooterRendering: 'Vektor-PDF wird gesetzt…',
  editorialFooterReady: '{fileName} · 100 % durchsuchbarer Vektortext',
  editorialReflowUndoLabel: 'In Vorlage {tag} umsetzen',
  editorialToastNoActivePdf: 'Kein aktives PDF zum Umsetzen geöffnet.',
  editorialToastNoSelectableText:
    'Aktives PDF enthält keinen auswählbaren Text — führen Sie zuerst Offline-OCR aus.',
  editorialToastExtractedOpenPdf: 'Text aus „{fileName}“ in die Vorlage übernommen!',
  editorialErrExtractOpenPdf: 'Text konnte nicht aus dem aktiven PDF extrahiert werden.',
  editorialToastNoReadableFileText: 'Kein lesbarer Text in „{fileName}“ gefunden.',
  editorialToastReflowedFile: '„{fileName}“ in die Vorlage umgesetzt!',
  editorialErrImportFile: 'Textdatei konnte nicht importiert werden.',
  editorialErrRenderPreview: 'PDF-Vorschau konnte nicht gerendert werden.',
  editorialToastDownloaded: '„{fileName}“ heruntergeladen ({size})',
  editorialToastAddedCover: 'Titelbild „{fileName}“ hinzugefügt',
  editorialErrLoadImage: 'Bild konnte nicht geladen werden.',
  editorialErrImgDecode: 'Bilddatei konnte nicht dekodiert werden.',
  editorialErrCanvas: 'Canvas nicht verfügbar',
  editorialErrImgEncode: 'Bildkodierung fehlgeschlagen',
  editorialTplIeeeName: 'Wissenschaftliche Arbeit (2-Spalten IEEE)',
  editorialTplIeeeTag: '2-Spalten-Paper',
  editorialTplIeeeSummary:
    'Zentrierter Titelblock, Abstract & Schlagwörter, römisch nummerierter zweispaltiger Text, Literatur.',
  editorialTplApaName: 'Akademisches Manuskript (APA-Stil)',
  editorialTplApaTag: '1-Spalten-Text',
  editorialTplApaSummary:
    'Großzügige 1-Spalten-Ränder, Kolumnentitel, Abstract, strukturierte Überschriften & hängendes Literaturverzeichnis.',
  editorialTplOpedName: 'Meinung / Essay (Op-Ed)',
  editorialTplOpedTag: 'Essay',
  editorialTplOpedSummary:
    'Ausdrucksstarke Serif-Schlagzeile, Vorspann, Doppellinie, 3-zeilige Initiale & Zitatblock.',
  editorialTplNewsName: 'Zeitungsartikel (3-Spalten-Format)',
  editorialTplNewsTag: '3-Spalten-News',
  editorialTplNewsSummary:
    'Zeitungskopf, Banner-Schlagzeile, Leitfoto, vertikale Trennlinien & 3 scharfe Spalten.',
  editorialTplMagName: 'Magazin-Feature-Doppelseite',
  editorialTplMagTag: 'Magazin',
  editorialTplMagSummary:
    'Kräftiges Akzent-Kopfband, Titelbild-Slot, Initiale, Zitatkarten & 2-spaltiger Textfluss.',
  editorialTplFlyerName: 'Veranstaltungs- & Promo-Flyer',
  editorialTplFlyerTag: 'Info-Flyer',
  editorialTplFlyerSummary:
    'Markanter farbiger Kopfbereich, Detailleiste, 2-spaltige Info-Karten & CTA-Fußzeile.',
  editorialTplExecName: 'Management-Briefing & Bericht',
  editorialTplExecTag: 'Bericht',
  editorialTplExecSummary:
    'Titelblock mit Seitenakzent, schattierte Zusammenfassungsbox, klare Hierarchie & Seite X von Y.',
  editorialTplNewsletterName: 'Moderner Digest-Newsletter',
  editorialTplNewsletterTag: 'Rundbrief',
  editorialTplNewsletterSummary:
    'Klares Kopfbanner, Ausgabedaten, Zusammenfassung, 2-spaltige Kurzberichte & Hinweisband.',

  // OcrStudioModal (ocrStudio*)
  ocrStudioTitle: 'Lokales OCR-, Auto-Deskew- & Offline-Sprachpaket-Studio',
  ocrStudioSubtitle:
    '100 % lokales SIMD-WebAssembly-OCR · ±15° Auto-Deskew · Echte Unicode-CIDFont-Einbettung',
  ocrStudioCloseBtn: 'Schließen',
  ocrStudioOfflineReady: 'Offline bereit',
  ocrStudioActiveOcrLabel: 'Aktives OCR:',
  ocrStudioSourceSelfHostCdn: 'Eigener Server + CDN',
  ocrStudioSourceSelfHostOnly: 'Nur Self-Hosted',
  ocrStudioSelfHostPlaceholder:
    './tesseract/tessdata oder https://assets.beispiel.de/tessdata',
  ocrStudioResetBtn: 'Zurücksetzen',
  ocrStudioExportPackTitle: '{fileName} exportieren',
  ocrStudioDeletePackTitle: 'Aus dem Offline-IndexedDB-Cache entfernen',
  ocrStudioScopeLabel: 'Zu erkennende Seiten',
  ocrStudioScopeScanned: 'Nur gescannte Seiten ({count} erkannt)',
  ocrStudioScopeCurrent: 'Aktuelle Seite (Seite {page})',
  ocrStudioScopeSelected: 'Ausgewählte Seiten ({count})',
  ocrStudioScopeAll: 'Alle Seiten ({count})',
  ocrStudioOfflineLangsLabel: 'Offline-Sprachen ({langs})',
  ocrStudioChipTitle: '{name} ({nativeName}) — Quelle: {source}',
  ocrStudioRecognizingBtn: 'Erkennung läuft…',
  ocrStudioRecognizeOnePage: '1 Seite erkennen',
  ocrStudioRecognizeManyPages: '{count} Seiten erkennen',
  ocrStudioPageIndicator: 'Seite {current} / {total}',
  ocrStudioConfidenceBadge: 'Konfidenz: {conf} % • {lines} Zeilen',
  ocrStudioDeskewedAlt: 'Begradigte Seite {page}',
  ocrStudioTranscriptHeading: 'Erkannte Zeilen — Seite {page} (Zum Korrigieren klicken)',
  ocrStudioCopiedBtn: 'Kopiert!',
  ocrStudioCopyTextBtn: 'Text kopieren',
  ocrStudioEmptyPageTitle: 'Noch keine OCR-Ergebnisse für Seite {page}.',
  ocrStudioEmptyPageHint:
    'Klicken Sie oben auf Erkennen, um lokal zu begradigen und Text zu extrahieren ({langs}).',
  ocrStudioNoBlocksMsg: 'Auf dieser Seite wurden keine Textblöcke erkannt.',
  ocrStudioDeleteLineTitle: 'Diese erkannte Zeile ignorieren / entfernen',
  ocrStudioEmbedModeHeading: 'PDF-Einbettungsmodus (Echter Unicode-CIDFont)',
  ocrStudioModeATitle: 'Modus A: Durchsuchbares PDF (Unsichtbare Ebene)',
  ocrStudioModeABadge: 'Empfohlen',
  ocrStudioModeADesc:
    'Erhält die Scan-Optik (bei Auto-Deskew begradigt) mit exakt darunter ausgerichtetem, auswählbarem Unicode-Text.',
  ocrStudioModeBTitle: 'Modus B: Bearbeitbare Textrekonstruktion',
  ocrStudioModeBDesc:
    'Bereinigt den Papierhintergrund über Scan-Zeichen und erzeugt scharfe, sichtbare Unicode-Vektortextobjekte.',
  ocrStudioFooterReadyDeskew:
    'Bereit zur Einbettung von Unicode-OCR + {deskewCount} begradigtem Scan in {pageCount} Seite(n).',
  ocrStudioFooterReady: 'Bereit zur Einbettung von Unicode-OCR in {pageCount} Seite(n).',
  ocrStudioFooterIdle:
    '{count} Offline-Sprachpakete bereit (ENG, TUR, DEU integriert) · 100 % privat.',
  ocrStudioCancelBtn: 'Abbrechen',
  ocrStudioApplyBtn: 'OCR auf Dokument anwenden ({count})',
  ocrStudioToastCached: '„{name}“ ({code}) offline gespeichert ({size})!',
  ocrStudioErrDownload: 'Sprachpaket „{code}“ konnte nicht heruntergeladen werden.',
  ocrStudioErrImportFile: '„{fileName}“ konnte nicht importiert werden',
  ocrStudioToastImportedOne: 'Offline-OCR-Paket „{code}“ in IndexedDB importiert!',
  ocrStudioToastImportedMany: '{count} Offline-OCR-Sprachpakete importiert ({codes})!',
  ocrStudioToastRemoved: 'Gespeichertes OCR-Paket „{name}“ ({code}) entfernt',
  ocrStudioProgressLoading: 'Offline-OCR-Modell wird geladen ({langs})…',
  ocrStudioProgressPage: 'Seite {page} ({current}/{total}): {status} ({pct} %)',
  ocrStudioProgressComplete: 'Texterkennung abgeschlossen!',
  ocrStudioErrOcrPrefix: 'OCR-Fehler: {message}',
  ocrStudioErrRunFallback:
    'OCR konnte nicht ausgeführt werden. Prüfen Sie die Sprachpakete oder importieren Sie eine lokale .traineddata-Datei.',
  ocrStudioPageSeparator: '--- Seite {page} ---',
  ocrStudioSummaryDeskewNote: ' + {count} Seite(n) automatisch begradigt',
  ocrStudioApplySummary: 'OCR ({langs}){deskewNote} auf {count} Seite(n)',
  ocrStudioErrEmbed: 'OCR-Text konnte nicht in das PDF eingebettet werden.',
  ocrStudioStatusDetectingSkew: 'Scan-Neigung wird erkannt (Auto-Deskew)…',
  ocrStudioStatusStraightening: 'Auto-Deskew begradigt {angle}…',
  ocrStudioStatusCachingPack: 'Offline-Paket „{code}“ wird gespeichert',
  ocrStudioStatusLoadingCore: 'OCR-Kern wird geladen',
  ocrStudioStatusInitEngine: 'OCR-Engine wird initialisiert',
  ocrStudioStatusLoadingLang: 'Sprachmodell wird geladen',
  ocrStudioStatusInitApi: 'Erkennungspipeline wird initialisiert',
  ocrStudioStatusRecognizingText: 'Text wird erkannt',
  ocrStudioLangEng: 'Englisch',
  ocrStudioLangTur: 'Türkisch',
  ocrStudioLangDeu: 'Deutsch',
  ocrStudioLangFra: 'Französisch',
  ocrStudioLangSpa: 'Spanisch',
  ocrStudioLangIta: 'Italienisch',
  ocrStudioLangPor: 'Portugiesisch',
  ocrStudioLangNld: 'Niederländisch',
  ocrStudioLangPol: 'Polnisch',
  ocrStudioLangCes: 'Tschechisch',
  ocrStudioLangRus: 'Russisch',
  ocrStudioLangUkr: 'Ukrainisch',
  ocrStudioLangEll: 'Griechisch',
  ocrStudioLangAra: 'Arabisch',
  ocrStudioLangJpn: 'Japanisch',
  ocrStudioLangChiSim: 'Chinesisch (Vereinfacht)',
  ocrStudioLangCustom: 'Benutzerdefiniert ({code})',
  ocrStudioScriptLatin: 'Lateinisch',
  ocrStudioScriptLatinTr: 'Lateinisch (ğşİı)',
  ocrStudioScriptLatinDe: 'Lateinisch (äöüß)',
  ocrStudioScriptLatinCe: 'Lateinisch (ME)',
  ocrStudioScriptCyrillic: 'Kyrillisch',
  ocrStudioScriptGreek: 'Griechisch',
  ocrStudioScriptArabic: 'Arabisch',
  ocrStudioScriptCustomLstm: 'Benutzerdef. LSTM',

  // DynamicStampModal (stamp*)
  stampModalTitle: 'Dynamische Geschäftsstempel-Bibliothek',
  stampModalSubtitle:
    'Gestochen scharfe Retina-Stempel mit Live-Datum & Prüfervermerk erstellen',
  stampCloseBtn: 'Schließen',
  stampPresetApproved: 'GENEHMIGT',
  stampPresetPaid: 'BEZAHLT',
  stampPresetReceived: 'EINGEGANGEN',
  stampPresetReviewed: 'GEPRÜFT',
  stampPresetConfidential: 'VERTRAULICH',
  stampPresetVoid: 'UNGÜLTIG',
  stampPresetFinal: 'ENDGÜLTIG',
  stampPresetCustom: 'BENUTZERDEFINIERT',
  stampDefaultCustomTitle: 'BEGLAUBIGTE KOPIE',
  stampDefaultSubtitle: 'Autorisierte Freigabe',
  stampCustomHeadingLabel: 'Benutzerdefinierte Stempelüberschrift',
  stampCustomHeadingPlaceholder: 'z. B. IM BUCH ERFASST',
  stampSubtitleLabel: 'Prüfer- / Abteilungs-Unterzeile',
  stampSubtitlePlaceholder: 'z. B. Rechtsprüfung / Buchhaltung',
  stampInkPaletteLabel: 'Stempelfarb-Palette',
  stampColorEmerald: 'Smaragd-Freigabegrün',
  stampColorCrimson: 'Karmesin-Warnrot',
  stampColorCobalt: 'Kobalt-Businessblau',
  stampColorViolet: 'Archiv-Violett',
  stampIncludeDateLabel: 'Heutiges ISO-Datum stempeln ({date})',
  stampSavedLabel: 'Stempel: {title}',
  stampTargetPage: 'Ziel: Seite {page}',
  stampSaveToVault: 'Im Tresor speichern',
  stampPlaceOnPage: 'Stempel auf Seite {page} platzieren',

  // ComparePdfsModal (compare*)
  compareCloseBtn: 'Schließen',
  compareSlotOriginal: 'ORIGINAL-PDF (A)',
  compareSlotRevised: 'REVIDIERT (B)',
  compareSelectPdfA: 'PDF A wählen',
  compareSelectPdfB: 'Revidiertes PDF B wählen…',
  compareOpenPdfABtn: 'PDF A öffnen',
  compareOpenPdfBBtn: 'PDF B öffnen',
  compareTabPageCount: '{fileName} ({count} S.)',
  compareDemoRevBBtn: 'Demo-Rev. B',
  compareDemoRevBTitle:
    'Erzeugen Sie zum Testen eine mehrseitige revidierte Gegenparteiversion von Dokument A!',
  compareHeroTitle: 'Zwei PDFs mit Synchron-Dual-Scroll & Änderungsnavigator vergleichen',
  compareHeroBody:
    'Dokument A ist mit {docName} geladen. Wählen Sie ein revidiertes PDF (B), einen anderen offenen Tab oder klicken Sie auf Gegenpartei-Revisionsdemo testen, um mehrseitige Redlines zu prüfen und ein annotiertes Redline-PDF zu exportieren!',
  compareChooseRevisedBtn: 'Revidiertes PDF (B) wählen',
  compareTryDemoBtn: 'Gegenpartei-Revisionsdemo testen',
  compareZoomOutTitle: 'Verkleinern',
  compareZoomInTitle: 'Vergrößern',
  comparePageShort: 'S.{page}',
  comparePageLabel: 'Seite {page}',
  compareNotInOriginal: 'Nicht im Original (A)',
  compareDeletedInRevised: 'In Revidiert (B) gelöscht',
  comparePixelAltered: '{pct} % geändert',
  compareIdentical: 'Identisch',
  comparePageChangeCount: '{count} Änderung(en)',
  compareAltOriginalPage: 'Originalseite {page}',
  compareAltRevisedPage: 'Revidierte Seite {page}',
  compareHeatmapOriginalHead: 'Original (A) — Seite {page}',
  compareHeatmapRevisedHead: 'Revidiert (B) — Seite {page}',
  compareHeatmapDiffHead: 'Pixel-Diff-Heatmap ({pct} % geändert)',
  compareAltOriginalGeneric: 'Originalseite',
  compareAltRevisedGeneric: 'Revidierte Seite',
  compareAltHeatmapGeneric: 'Pixel-Diff-Heatmap',
  compareCurtainPrompt: 'Seite {page}: Schieberegler zwischen {orig} und {rev} ziehen',
  compareCurtainSliderAria: 'Vergleichsvorhang-Schieberegler',
  compareAltCurtainBase: 'Revidiert B Basis',
  compareAltCurtainOverlay: 'Original A Überlagerung',
  compareClausesAdded: '+{count} hinzugefügt',
  compareClausesRemoved: '−{count} entfernt',
  compareClausesModified: '~{count} geändert',
  compareShowChangedOnly: 'Nur geänderte Zeilen anzeigen',
  compareNavEmpty: 'Keine passenden Änderungen zwischen Original (A) und Revidiert (B) gefunden.',
  compareKindAdded: 'HINZUGEFÜGT',
  compareKindRemoved: 'ENTFERNT',
  compareKindModified: 'GEÄNDERT',
  compareKindVisual: 'VISUELL',
  compareVisualDiffRegion: 'Visueller / grafischer Unterschied ({dims}-Bereich)',
  compareExportLayoutTitle: 'Redline-PDF-Exportlayout',
  compareBuildingPdf: 'PDF wird erstellt…',
  compareBusyComparing: 'Räumliche PDF-Klauseln, Wörter & Pixelbereiche werden verglichen…',
  compareAnalyzingPage: 'Analysiere Seite {page} von {total} (Klauseln + Pixelbereiche)…',
  compareBusyDemo: 'Mehrseitige Gegenparteirevision wird erstellt & Diff Studio v2 läuft…',
  compareErrCompare: 'PDF-Vergleich fehlgeschlagen.',
  compareErrExport: 'Redline-PDF konnte nicht erstellt werden.',
  compareToastOpenedTab: 'Redline-Vergleichs-PDF „{fileName}“ in neuem Tab geöffnet!',
  compareToastExportedPdf:
    'Redline-Vergleichs-PDF „{fileName}“ exportiert ({count} Änderungen)',
  compareToastExportedCsv: '{count} Änderung(en) nach „{fileName}“ exportiert',
  comparePrevChangeTitle: 'Vorherige Änderung (Alt+↑)',
  compareNextChangeTitle: 'Nächste Änderung (Alt+↓)',

  // OpenSourceNoticesModal (notices*)
  noticesLoadError:
    'Die mitgelieferte Datei THIRD_PARTY_NOTICES.txt konnte offline nicht geladen werden.',
  noticesCloseAria: 'Schließen',
  noticesLoading: 'Mitgelieferte THIRD_PARTY_NOTICES.txt wird geladen…',
  noticesFooterBundled: 'Offline gebündelt · THIRD_PARTY_NOTICES.txt',
  noticesCopy: 'Kopieren',
  noticesCopied: 'Kopiert',
  noticesDownloadTxt: '.TXT herunterladen',
};
