export type WorkspaceMode = 'viewer' | 'overview' | 'canvas' | 'ledger';

export type SignatureKind = 'draw' | 'type' | 'upload';

export interface SavedSignature {
  id: string;
  name: string;
  dataUrl: string;
  kind: SignatureKind;
  inkColor: string;
  aspectRatio: number; // width / height
  createdAt: number;
}

export type SignatureWatermarkPreset =
  | 'none'
  | 'subtle-notary'
  | 'banknote-guilloche'
  | 'forensic-shield';

export interface SignatureAntiCopyConfig {
  enabled: boolean;
  preset: SignatureWatermarkPreset;
  purposeNote: string; // e.g. "LEASE ONLY · DO NOT REUSE"
  includeDocName: boolean;
  includeDocHash: boolean;
  includeDate: boolean;
  inkKnockoutInterlock: boolean; // micro-cuts & ink-band screen across ink strokes
  invisibleForensicTag: boolean; // lossless LSB checksum payload embedded in pixels
  fuseIntoPageRasterOnFlatten: boolean; // composites underlying PDF page region into signature patch
  opacity: number; // 0.25 .. 0.85
}

export interface ForensicSignatureWatermarkInfo {
  found: boolean;
  docName?: string;
  docHash?: string;
  dateIso?: string;
  purpose?: string;
  preset?: SignatureWatermarkPreset;
  verifiedCrc: boolean;
}

export interface PlacedSignature {
  id: string;
  pageIndex: number; // 0-based page index
  signatureId: string;
  dataUrl: string;
  rawDataUrl?: string; // Clean unwatermarked source so presets/purpose can be toggled live
  antiCopyConfig?: SignatureAntiCopyConfig;
  docBindingHash?: string;
  xPercent: number; // 0..100 from left of rendered page
  yPercent: number; // 0..100 from top of rendered page
  widthPercent: number; // 0..100 of rendered page width
  heightPercent: number; // 0..100 of rendered page height
}

export interface PageMeta {
  index: number; // 0-based
  pageNumber: number; // 1-based
  width: number;
  height: number;
  rotation: number;
}

export interface HistoryEntry {
  bytes: Uint8Array;
  placedSignatures: PlacedSignature[];
  label: string;
}

export interface OpenDocumentTab {
  id: string;
  fileName: string;
  pdfBytes: Uint8Array;
  pageCount: number;
  activePageIndex: number;
  selectedPages: number[];
  placedSignatures: PlacedSignature[];
  undoStack: HistoryEntry[];
  redoStack: HistoryEntry[];
  isDirty: boolean;
  verifiedSignatureCount: number;
  hasTamperedSignature: boolean;
  bookmarks: PdfBookmarkEntry[];
  stickyNotes: StickyNoteComment[];
  measurements: BlueprintMeasurementItem[];
  calibrationsByPage: Record<number, PageScaleCalibration>;
  studyHighlights: StudyHighlightItem[];
  lastOpenedAt: number;
}

export type CompressionPresetId = 'light' | 'balanced' | 'extreme' | 'custom';

export interface CompressionOptions {
  preset: CompressionPresetId;
  maxDpi: number;
  jpegQuality: number;
  grayscale: boolean;
  stripMetadata: boolean;
  deduplicateStreams: boolean;
  rasterizePages: boolean;
}

export interface PdfSpaceBreakdown {
  totalBytes: number;
  imagesBytes: number;
  fontsBytes: number;
  contentStreamsBytes: number;
  metadataAndOtherBytes: number;
  imageCount: number;
  largestImageDims: string | null;
  pageCount: number;
  estimatedCompressedBytes: Record<Exclude<CompressionPresetId, 'custom'>, number>;
}

export interface CompressionResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  imagesProcessed: number;
  duplicatesRemoved: number;
  engine: 'rust-native+image' | 'web-local-xobject' | 'page-rasterizer';
}

/* Phase 5: Local OCR & Text Recognition Types */
export type OcrEmbedMode = 'searchable-invisible' | 'editable-reconstruct';

export type PageScanClassification = 'scanned' | 'hybrid' | 'digital';

export interface PageScanStatus {
  pageIndex: number;
  pageNumber: number;
  classification: PageScanClassification;
  extractedCharCount: number;
  hasRasterImages: boolean;
}

export interface OcrWordBox {
  text: string;
  confidence: number;
  x0Norm: number;
  y0Norm: number;
  x1Norm: number;
  y1Norm: number;
}

export interface OcrLineBox {
  id: string;
  text: string;
  confidence: number;
  x0Norm: number;
  y0Norm: number;
  x1Norm: number;
  y1Norm: number;
  words: OcrWordBox[];
  bgRgb: [number, number, number];
  inkRgb: [number, number, number];
}

export interface OcrPageResult {
  pageIndex: number;
  pageNumber: number;
  language: string;
  averageConfidence: number;
  fullText: string;
  lines: OcrLineBox[];
  deskewAngleDeg?: number;
  deskewConfidence?: number;
  deskewApplied?: boolean;
  straightenedPreviewDataUrl?: string;
  straightenedJpgBytes?: Uint8Array;
}

export type OcrLanguagePackSource = 'bundled' | 'cached' | 'imported' | 'remote';

export interface OcrLanguagePackInfo {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  approxSizeMb: number;
  source: OcrLanguagePackSource;
  installedBytes: number;
  isGzipped: boolean;
  installedAt: number;
  bundledUrl?: string;
  fileName: string;
}

export interface SelectableTextSpan {
  text: string;
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
  fontSizePx: number;
}

/* Phase 6, 7 & 16: Direct Edit, Forms, True Redaction & Engineering Measure Modes */
export type ViewerToolMode = 'browse' | 'direct-edit' | 'forms' | 'redact' | 'measure';

export type EditFontFamily = 'sans' | 'serif' | 'mono';

export type CustomFontFormat = 'ttf' | 'otf';

export type UnicodeScriptCoverageBadge =
  | 'latin'
  | 'turkish'
  | 'central-eu'
  | 'greek'
  | 'cyrillic'
  | 'arabic'
  | 'cjk'
  | 'currency';

export interface VaultFontEntry {
  id: string;
  familyName: string;
  subfamilyName: string;
  displayName: string;
  postScriptName: string;
  fileName: string;
  format: CustomFontFormat;
  source: 'builtin' | 'imported';
  cssFamily: string;
  byteLength: number;
  glyphCount: number;
  weightClass: number;
  isItalic: boolean;
  scripts: UnicodeScriptCoverageBadge[];
  addedAt: number;
  builtinUrl?: string;
  bytes?: Uint8Array;
}

export interface FontVaultPreferences {
  defaultDirectEditFontId: string | null;
  defaultFormFontId: string | null;
  autoUnicodeFallback: boolean;
}

export type EditTextAlign = 'left' | 'center' | 'right';

export type PageEditObjectKind = 'text' | 'image' | 'shape';

export type VectorShapeVariant = 'rectangle' | 'highlight' | 'extracted-vector';

export interface BasePageEditObject {
  id: string;
  pageIndex: number;
  kind: PageEditObjectKind;
  isOriginalPdfObject: boolean;
  isModified: boolean;
  isDeleted: boolean;
  zIndex: number;
  // Original footprint (% of page) used to cleanly mask the old PDF content stream item when modified/deleted
  origXPercent: number;
  origYPercent: number;
  origWidthPercent: number;
  origHeightPercent: number;
  origBgRgb: [number, number, number];
  // Live editable box (% of page)
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  rotationDeg: number;
  opacity: number;
}

export interface EditableTextObject extends BasePageEditObject {
  kind: 'text';
  text: string;
  originalText: string;
  fontFamily: EditFontFamily;
  customFontId?: string;
  bold: boolean;
  italic: boolean;
  fontSizePt: number;
  lineHeightRatio: number;
  align: EditTextAlign;
  colorHex: string;
}

export interface EditableImageObject extends BasePageEditObject {
  kind: 'image';
  dataUrl: string;
  intrinsicAspect: number;
  label: string;
}

export interface EditableShapeObject extends BasePageEditObject {
  kind: 'shape';
  shapeVariant: VectorShapeVariant;
  fillHex: string; // 'transparent' or '#rrggbb'
  strokeHex: string; // 'transparent' or '#rrggbb'
  strokeWidthPt: number;
  snapshotDataUrl?: string;
}

export type EditablePageElement =
  | EditableTextObject
  | EditableImageObject
  | EditableShapeObject;


/* Phase 7 & 16: Forms, True Forensic Redaction, Measurement, Batch Studio & Encrypted Vault Sync */
export type ExtendedViewerToolMode = 'browse' | 'direct-edit' | 'forms' | 'redact' | 'measure';

/* Phase 16: Engineering & Blueprint Scale Measurement Types */
export type MeasurementUnit = 'm' | 'cm' | 'mm' | 'ft' | 'in';

export type MeasurementToolKind =
  | 'calibrate'
  | 'distance'
  | 'area'
  | 'perimeter'
  | 'angle'
  | 'count';

export interface MeasurementPoint {
  xPercent: number; // 0..100 from left of page
  yPercent: number; // 0..100 from top of page
}

export interface PageScaleCalibration {
  unit: MeasurementUnit;
  unitsPerPoint: number; // Real-world units per 1 PDF point (1/72 inch)
  label: string; // e.g., "1:100 (Metric)" or "Calibrated (3.50 m)"
  isCustomCalibrated: boolean;
  refLine?: [MeasurementPoint, MeasurementPoint];
  refKnownValue?: number;
}

export interface CountCategoryDef {
  id: string;
  name: string;
  colorHex: string;
}

export interface BlueprintMeasurementItem {
  id: string;
  pageIndex: number; // 0-based
  kind: Exclude<MeasurementToolKind, 'calibrate'>;
  points: MeasurementPoint[]; // 2 for distance, 3 for angle, 3+ for area, 2+ for perimeter, 1 for count
  colorHex: string;
  label: string; // User-editable room name / pipe label / count item note
  categoryId?: string; // For count tally markers
  categoryName?: string;
}

export type FormFieldKind = 'text' | 'checkbox' | 'dropdown' | 'stamp';

export type FillSignStampKind =
  | 'check'
  | 'cross'
  | 'dot'
  | 'date'
  | 'initials'
  | 'text-callout';

export type DateStampFormat = 'iso' | 'us' | 'eu';

export interface FormAutofillProfile {
  fullName: string;
  firstName: string;
  lastName: string;
  initials: string;
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  taxId: string;
  dateFormat: DateStampFormat;
}

export interface PdfFormFieldItem {
  id: string;
  name: string;
  pageIndex: number;
  kind: FormFieldKind;
  isNewField: boolean;
  isDeleted?: boolean;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  textValue: string;
  checked: boolean;
  options: string[];
  multiline: boolean;
  readOnly: boolean;
  stampPreset?: FillSignStampKind;
  stampColor?: string;
  customFontId?: string;
}

export interface RedactionZone {
  id: string;
  pageIndex: number;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  fillColor: '#000000' | '#ffffff';
  overlayLabel: string;
  matchedText?: string;
}

export type BatchOperationKind =
  | 'compress-balanced'
  | 'compress-extreme'
  | 'ocr-searchable'
  | 'sanitize-metadata'
  | 'merge-all';

export interface BatchFileItem {
  id: string;
  name: string;
  inputBytes: Uint8Array;
  outputBytes: Uint8Array | null;
  status: 'queued' | 'processing' | 'done' | 'error';
  statusDetail: string;
}


/* PDF-to-X Converter Studio Types */
export type ConvertTargetFormat =
  | 'docx' // Microsoft Word (.docx)
  | 'pptx' // Microsoft PowerPoint (.pptx)
  | 'images' // Page Images (.png / .jpg / .webp — single or .zip)
  | 'xlsx' // Microsoft Excel Workbook (.xlsx)
  | 'csv' // Comma-Separated Values (.csv)
  | 'markdown' // Structured Markdown (.md)
  | 'html' // Standalone Responsive HTML (.html)
  | 'txt'; // Plain UTF-8 Text (.txt)

export type ConvertPageScope = 'all' | 'current' | 'selected' | 'range';

export interface PdfConvertOptions {
  format: ConvertTargetFormat;
  scope: ConvertPageScope;
  customRange: string; // e.g. "1-3, 5"
  // Image export options
  imageFormat: 'png' | 'jpeg' | 'webp';
  imageDpi: 96 | 150 | 300;
  imageQuality: number; // 0.5 .. 0.98
  // Word / PPTX layout mode
  officeMode: 'editable' | 'visual';
  // Optional Auto-OCR when converting flat scanned pages
  autoOcrScannedPages: boolean;
  ocrLanguage: string;
}

export interface PdfConvertOutput {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  pagesConverted: number;
  previewText?: string;
  summary: string;
}


/* X-to-PDF Reverse Converter Types */
export type ImportPageSizePreset = 'a4-portrait' | 'a4-landscape' | 'letter-portrait' | 'fit-image';

export type ImportMarginPreset = 'none' | 'small' | 'standard';

export interface XToPdfOptions {
  pageSize: ImportPageSizePreset;
  margin: ImportMarginPreset;
  mergeIntoSinglePdf: boolean;
  autoOcrImages: boolean;
  ocrLanguage: string;
}

export interface XToPdfInputItem {
  id: string;
  name: string;
  ext: string;
  bytes: Uint8Array;
}

export interface XToPdfOutput {
  bytes: Uint8Array;
  fileName: string;
  pageCount: number;
  summary: string;
}


/* Phase 8: Security, Password Protection, Unlock & Cryptographic Digital Signatures */
export interface PdfPermissionsConfig {
  allowPrinting: boolean;
  allowHighResPrint: boolean;
  allowModifying: boolean;
  allowCopying: boolean;
  allowAnnotatingAndForms: boolean;
  allowPageAssembly: boolean;
}

export interface PdfEncryptionRequest {
  userPassword: string;
  ownerPassword: string;
  permissions: PdfPermissionsConfig;
}

export type SignatureKeyAlgorithm = 'RSA' | 'ECDSA-P256' | 'ECDSA-P384' | 'ECDSA-P521';

export type PdfSignatureProfile = 'pades-b' | 'pkcs7';

export interface QualifiedCertificateStatements {
  hasQcCompliance: boolean; // ETSI 0.4.0.1862.1.1 (EU eIDAS Qualified Certificate)
  hasQcSscd: boolean; // ETSI 0.4.0.1862.1.4 (Hardware Smart Card / QSCD)
  qcType: 'qes' | 'qseal' | 'qwac' | 'none'; // ETSI 0.4.0.1862.1.6.{1,2,3}
  isNonRepudiationKeyUsage: boolean; // X.509 KeyUsage bit 1 (contentCommitment)
  policyOids: string[];
}

export interface LocalSigningCertificate {
  id: string;
  commonName: string;
  organization: string;
  email: string;
  country: string;
  serialHex: string;
  fingerprintSha256: string;
  validFromIso: string;
  validToIso: string;
  certDerBase64: string;
  pkcs8PrivateKeyBase64: string;
  // Extended Government / QES / Multi-CA Chain Metadata
  issuerCommonName?: string;
  issuerOrganization?: string;
  caChainDerBase64?: string[]; // Intermediate + Root CA certs embedded into CMS SignedData
  keyAlgorithm?: SignatureKeyAlgorithm;
  sourceFormat?: 'self-signed' | 'pkcs12' | 'pem' | 'gov-test-ca';
  qcStatements?: QualifiedCertificateStatements;
}

export interface TrustedRootCaEntry {
  id: string;
  label: string;
  regionCode: string; // e.g. 'TR', 'DE', 'EU', 'US', 'UK', 'FR', 'CH', 'GLOBAL'
  authorityCategory: 'government' | 'eidas-qtsp' | 'aatl' | 'enterprise' | 'sandbox-test';
  subjectCommonName: string;
  organization: string;
  country: string;
  fingerprintSha256: string;
  validFromIso: string;
  validToIso: string;
  certDerBase64: string;
  addedAt: number;
}

export interface DigitalSignOptions {
  pageIndex: number;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  reason: string;
  location: string;
  contactInfo: string;
  visibleSeal: boolean;
  signatureProfile?: PdfSignatureProfile; // 'pades-b' (/ETSI.CAdES.detached) or 'pkcs7' (/adbe.pkcs7.detached)
  tsaUrl?: string; // Optional RFC 3161 TSA server URL for PAdES-B-T (offline by default when empty)
  visualSealStyle?: 'standard' | 'government';
}

export interface PreparedExternalSigningSession {
  preparedPdfBytes: Uint8Array;
  byteRange: [number, number, number, number];
  contentsStart: number;
  placeholderHexLength: number;
  signedRangeBytes: Uint8Array;
  sha256DigestHex: string;
  sha384DigestHex: string;
  subFilter: 'ETSI.CAdES.detached' | 'adbe.pkcs7.detached';
  createdAtIso: string;
}

export interface VaultEncryptionStatus {
  mode: 'device-key' | 'passphrase-locked' | 'passphrase-unlocked';
  cipher: 'AES-256-GCM';
  kdf: 'Non-Extractable Device Key' | 'PBKDF2-SHA256-210K';
  isLocked: boolean;
}

export type SignatureVerificationStatus =
  | 'valid'
  | 'valid-with-incremental-updates'
  | 'tampered'
  | 'unparseable';

export type CertificateTrustStatus =
  | 'qes-qualified'
  | 'gov-ca-verified'
  | 'local-trusted'
  | 'ca-chain-verified'
  | 'self-signed'
  | 'unknown-issuer';

export interface ParsedX509CertSummary {
  subjectCommonName: string;
  subjectOrganization: string;
  subjectDistinguishedName: string;
  issuerCommonName: string;
  issuerOrganization: string;
  issuerDistinguishedName: string;
  serialHex: string;
  fingerprintSha256: string;
  validFromIso: string;
  validToIso: string;
  isExpired: boolean;
  isNotYetValid: boolean;
  isSelfSigned: boolean;
  publicKeyAlgorithm: string; // e.g. "RSA 2048-bit" | "ECDSA P-256"
  signatureAlgorithm: string; // e.g. "SHA-256 with RSA"
  certSignatureValid: boolean;
  qcStatements?: QualifiedCertificateStatements;
  keyUsageLabels?: string[];
  extendedKeyUsageLabels?: string[];
  matchedTrustedRootLabel?: string;
  governmentAuthorityHint?: string;
}

export interface VerifiedPdfSignatureInfo {
  signerName: string;
  reason: string;
  location: string;
  signingTime: string;
  subFilter: string;
  byteRangeValid: boolean;
  coversEntireDocument: boolean;
  digestHexPreview: string;
  // True Cryptographic ASN.1 CMS / WebCrypto Verification Fields
  verificationStatus: SignatureVerificationStatus;
  asn1Parsed: boolean;
  documentDigestMatches: boolean;
  cryptographicSignatureValid: boolean;
  digestAlgorithm: string; // e.g. "SHA-256", "SHA-384", "SHA-512", "SHA-1"
  signatureAlgorithm: string; // e.g. "RSASSA-PKCS1-v1_5 (SHA-256)"
  signedDigestHex?: string; // Message digest extracted from CMS SignedAttributes
  computedDigestHex?: string; // Full SHA-* digest computed over PDF /ByteRange
  cmsSigningTimeIso?: string; // Authenticated signingTime (1.2.840.113549.1.9.5)
  hasTimestampToken: boolean; // RFC 3161 unsignedAttr 1.2.840.113549.1.9.16.2.14
  hasSigningCertificateV2?: boolean; // RFC 5035 / PAdES signingCertificateV2 (1.2.840.113549.1.9.16.2.47)
  padesLevel?: 'PAdES-B-T' | 'PAdES-B-B' | 'PKCS#7';
  matchedTrustedRootLabel?: string;
  governmentAuthorityHint?: string;
  certificate?: ParsedX509CertSummary;
  certificateChainCount: number;
  chainVerified: boolean;
  trustStatus: CertificateTrustStatus;
  verificationSummary: string;
  verificationChecks: string[];
}


/* Phase 9: Advanced Page Layout, Splitting/Bursting, Bates Numbering, Watermarks & Cropping */
export type SplitMode =
  | 'extract-selected'
  | 'every-n-pages'
  | 'custom-ranges'
  | 'max-file-size';

export interface PdfSplitOptions {
  mode: SplitMode;
  everyNPages: number;
  customRanges: string; // e.g. "1-3, 4-6, 7"
  maxSizeMb: number; // e.g. 5
}

export interface PdfSplitOutput {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  partCount: number;
  summary: string;
  isSinglePdf: boolean;
}

export type HeaderFooterZone =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type NumberingPreset =
  | 'page-x-of-y'
  | 'x-slash-y'
  | 'number-only'
  | 'bates'
  | 'custom';

export interface PageNumberingOptions {
  preset: NumberingPreset;
  zone: HeaderFooterZone;
  customTemplate: string; // supports {n}, {total}, {date}, {file}, {bates}
  batesPrefix: string;
  batesDigits: number;
  startNumber: number;
  startFromPage: number; // 1-based page index where numbering starts
  pageScope: 'all' | 'selected' | 'range';
  customRange: string;
  fontFamily: 'helvetica' | 'times' | 'courier';
  fontSize: number;
  colorHex: string;
  marginPt: number;
  drawPillBackdrop: boolean;
}

export interface WatermarkOptions {
  kind: 'text' | 'image';
  text: string;
  imageBytes?: Uint8Array | null;
  imageMime?: 'png' | 'jpg';
  imageScalePercent: number;
  placement: 'diagonal-center' | 'horizontal-center' | 'tiled-grid' | 'top-right-stamp';
  layerOrder: 'over' | 'behind';
  rotationDeg: number;
  opacity: number; // 0.05 .. 1.0
  fontSize: number;
  colorHex: string;
  pageScope: 'all' | 'current' | 'selected' | 'range';
  customRange: string;
}

export interface CropMarginInsets {
  topPercent: number;
  rightPercent: number;
  bottomPercent: number;
  leftPercent: number;
}

export interface PageCropOptions {
  insets: CropMarginInsets;
  scope: 'current' | 'selected' | 'all';
}


/* Phase 10: Mobile Scanner Power Modes (ID Card A4, Book Spread Split) & Vector QR Stamper */
export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export type QrPayloadPreset = 'url' | 'doc-id' | 'wifi' | 'vcard' | 'text';

export type QrStampCorner =
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left'
  | 'center';

export interface QrStampOptions {
  payload: string;
  ecc: QrErrorCorrectionLevel;
  sizeMm: number;
  corner: QrStampCorner;
  marginMm: number;
  darkColorHex: string;
  whiteBackdrop: boolean;
  captionText: string;
  pageScope: 'current' | 'first' | 'last' | 'all' | 'selected';
}

export type IdCardFormatPreset = 'id1-card' | 'passport-id3';

export interface IdCardA4Options {
  cardFormat: IdCardFormatPreset;
  scaleMode: '1to1-exact' | 'enlarged-125';
  showCropGuidesAndLabels: boolean;
  autoOcr: boolean;
  ocrLanguage: string;
}

export interface BookSpreadSplitOptions {
  splitXPercent: number; // 25..75
  spineGutterTrimPercent: number; // 0..8
  readingOrder: 'ltr' | 'rtl';
}


/* ============================================================================
 * Phase 11 & 17: macOS Sketch-Inspired 2D Freeform Infinite Canvas Pro v2
 * ========================================================================== */
export type SketchToolId =
  | 'select'
  | 'pan'
  | 'artboard'
  | 'bezier-pen'
  | 'rect'
  | 'ellipse'
  | 'star'
  | 'arrow'
  | 'text'
  | 'sticky-note'
  | 'code-block'
  | 'checklist'
  | 'math-block'
  | 'image-frame'
  | 'fineliner'
  | 'calligraphy'
  | 'marker'
  | 'highlighter'
  | 'eraser'
  | 'section-frame'
  | 'eyedropper';

export type SketchPagePresetId =
  | 'a4-portrait'
  | 'a4-landscape'
  | 'a5-portrait'
  | 'letter-portrait'
  | 'letter-landscape'
  | 'a4-spread'
  | 'letter-spread'
  | 'trifold-a4'
  | 'a3-poster'
  | 'dl-flyer'
  | 'square-social'
  | 'custom';

export interface SketchArtboardGuides {
  presetId?: SketchPagePresetId;
  isSpread?: boolean;
  foldPanels?: number; // e.g. 2 for facing spread, 3 for tri-fold brochure
  bleedMm: number; // 0..10 mm (1 mm = 2.83464567 pt)
  marginTop: number; // pt
  marginBottom: number; // pt
  marginLeft: number; // pt
  marginRight: number; // pt
  columns: number; // 1..12 (per half-page when isSpread is true)
  columnGutter: number; // pt
  rows?: number; // 1..8 modular magazine grid
  rowGutter?: number; // pt
  baselineStep: number; // pt (0 = off, e.g. 12 / 14 / 16)
  showGuides: boolean;
  showBleed: boolean;
  showBaseline: boolean;
  snapToGuides?: boolean;
}

export type SketchImageMaskShape =
  | 'rect'
  | 'rounded'
  | 'circle'
  | 'ellipse'
  | 'arch'
  | 'hexagon'
  | 'diamond';

export type SketchImageFitMode = 'cover' | 'contain' | 'fill';
export type SketchTextAlign = 'left' | 'center' | 'right' | 'justify';

export type SketchBackdropTheme =
  | 'sketch-dark'
  | 'sketch-light'
  | 'blueprint'
  | 'warm-paper'
  | 'eng-grid';

export type SketchCodeLanguage =
  | 'python'
  | 'cpp'
  | 'c'
  | 'typescript'
  | 'javascript'
  | 'rust'
  | 'matlab'
  | 'verilog'
  | 'sql'
  | 'bash'
  | 'json'
  | 'plaintext';

export type SketchStickyColorId =
  | 'butter'
  | 'mint'
  | 'sky'
  | 'peach'
  | 'rose'
  | 'lavender';

export interface SketchChecklistEntry {
  id: string;
  text: string;
  checked: boolean;
}

export type SketchBlendMode = 'normal' | 'multiply' | 'screen' | 'overlay';

export type SketchDashStyle = 'solid' | 'dashed' | 'dotted';

export type SketchFillMode = 'solid' | 'linear-gradient' | 'radial-gradient';

export interface SketchGradientFill {
  startColor: string;
  endColor: string;
  angleDeg: number; // 0..360 for linear gradient
}

export type SketchPortSide = 'top' | 'right' | 'bottom' | 'left' | 'center';
export type SketchConnectorRouteStyle = 'curved' | 'orthogonal' | 'straight';

export interface SketchConnectorBinding {
  targetId: string;
  port: SketchPortSide;
}

export interface PdfExcerptLinkMeta {
  fileName: string;
  pageIndex: number; // 0-based page index
  pageNumber: number; // 1-based page number
  xPercent: number; // 0..100 normalized page box for jump-back highlight
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  excerptKind: 'text' | 'figure';
  quoteText?: string;
  accentColor: string;
}

export interface PendingPdfExcerptPayload {
  id: string;
  meta: PdfExcerptLinkMeta;
  imageDataUrl?: string;
}

export interface SketchInkSample {
  x: number;
  y: number;
  pressure: number;
}

export interface SketchBezierNode {
  x: number;
  y: number;
  cp1x: number;
  cp1y: number;
  cp2x: number;
  cp2y: number;
}

export type SketchCanvasItemKind =
  | 'pdf-artboard'
  | 'artboard'
  | 'rect'
  | 'ellipse'
  | 'star'
  | 'arrow'
  | 'bezier'
  | 'ink'
  | 'text'
  | 'sticky-note'
  | 'code-block'
  | 'checklist'
  | 'math-block'
  | 'section-frame'
  | 'image'
  | 'excerpt'
  | 'path';

export interface SketchCanvasItem {
  id: string;
  name: string;
  kind: SketchCanvasItemKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  cornerRadius: number;
  fillEnabled: boolean;
  fillColor: string;
  fillOpacity: number;
  fillMode?: SketchFillMode;
  gradient?: SketchGradientFill;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  dashStyle: SketchDashStyle;
  shadowEnabled: boolean;
  shadowBlur: number;
  shadowOffsetY: number;
  shadowColor: string;
  opacity: number;
  blendMode: SketchBlendMode;
  visible: boolean;
  locked: boolean;
  groupId?: string;
  // Kind-specific payloads
  imageDataUrl?: string;
  pdfSourceMeta?: { fileName: string; pageNumber: number };
  excerptMeta?: PdfExcerptLinkMeta;
  arrowEnd?: { x2: number; y2: number };
  connectorStart?: SketchConnectorBinding;
  connectorEnd?: SketchConnectorBinding;
  connectorStyle?: SketchConnectorRouteStyle;
  connectorLabel?: string;
  svgPathData?: string; // Normalized 0..1000 x 0..1000 viewBox OR world-space polygon path
  svgPathViewBox?: { w: number; h: number };
  svgFillRule?: 'nonzero' | 'evenodd';
  bezierNodes?: SketchBezierNode[];
  bezierClosed?: boolean;
  inkPoints?: SketchInkSample[];
  brushPreset?: 'fineliner' | 'calligraphy' | 'marker' | 'highlighter';
  textContent?: string;
  fontSize?: number;
  fontFamily?: string;
  vaultFontId?: string;
  fontWeight?: '400' | '600' | '700';
  fontStyle?: 'normal' | 'italic';
  textAlign?: SketchTextAlign;
  lineHeight?: number; // line height multiplier (default 1.32)
  letterSpacing?: number; // tracking in pt (default 0)
  textTransform?: 'none' | 'uppercase';
  textColumns?: number; // 1..4 internal columns inside frame
  textColumnGutter?: number; // pt between internal columns
  paragraphGap?: number; // pt extra vertical gap between paragraphs
  padding?: number; // inner text frame padding in pt
  frameBgEnabled?: boolean; // optional card fill behind text (fillColor remains text ink)
  frameBgColor?: string;
  dropCapLines?: number; // 0 = off, 2..4 lines drop cap on story start
  dropCapColor?: string;
  nextLinkedTextId?: string; // threaded/linked overflow target text frame ID
  snapToBaseline?: boolean;
  // Module 3: Print Artboard Layout Guides
  artboardGuides?: SketchArtboardGuides;
  // Module 3: Image Crop & Vector Mask Frame controls
  imageMaskShape?: SketchImageMaskShape;
  imageFit?: SketchImageFitMode;
  imageZoom?: number; // 1.0..3.0
  imageOffsetX?: number; // -100..100 %
  imageOffsetY?: number; // -100..100 %
  imagePlaceholderLabel?: string;
  // Module 3: Editorial Text Wrap (Runaround) obstacle flag
  textWrapEnabled?: boolean;
  textWrapPadding?: number; // pt clearance around this item
  // Freeform Engineering Notetaking fields (Sticky Note, Code Block, Checklist, Math Equation)
  noteTitle?: string;
  stickyColor?: SketchStickyColorId;
  codeLanguage?: SketchCodeLanguage;
  codeTheme?: 'dark' | 'light';
  codeShowLineNumbers?: boolean;
  checklistItems?: SketchChecklistEntry[];
  mathExpr?: string; // raw LaTeX / engineering formula input
  mathCaption?: string; // optional variable/unit legend under formula
  // Drawable On-Canvas Section / Division Container & Sticky Containment
  sectionTag?: string; // searchable section/division name tag (Ctrl+F)
  sectionColor?: SketchStickyColorId;
  parentSectionId?: string; // optional parent section-frame ID holding this item fixed inside it
  starPoints?: number;
}

export interface SketchNotebook {
  id: string;
  name: string;
  color: string;
  expanded?: boolean;
  createdAt: number;
}

export interface SketchNotebookSection {
  id: string;
  notebookId: string;
  name: string;
  color: string;
  expanded?: boolean;
  createdAt: number;
}

export interface SketchBoardDocument {
  id: string;
  title: string;
  accentColor: string;
  backdrop: SketchBackdropTheme;
  notebookId?: string;
  sectionId?: string;
  viewport: {
    panX: number;
    panY: number;
    zoom: number;
  };
  items: SketchCanvasItem[];
  updatedAt: number;
}


/* ============================================================================
 * Phase 12: Ctrl+F Search, Bookmarks/Outlines, Sticky Notes, Dynamic Stamps,
 * Compare Two PDFs & Eye-Comfort Reading Modes
 * ========================================================================== */
export type ReadingThemeMode = 'daylight' | 'sepia' | 'night' | 'high-contrast';

export interface PdfSearchMatch {
  id: string;
  pageIndex: number;
  snippet: string;
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
}

export interface PdfBookmarkEntry {
  id: string;
  title: string;
  pageIndex: number; // 0-based
  level: number; // 0 = root, 1 = section, 2 = sub-section
}

export interface StickyNoteComment {
  id: string;
  pageIndex: number;
  xPercent: number;
  yPercent: number;
  author: string;
  text: string;
  color: 'yellow' | 'blue' | 'emerald' | 'rose';
  createdAtIso: string;
}

export type DynamicStampPreset =
  | 'APPROVED'
  | 'PAID'
  | 'RECEIVED'
  | 'CONFIDENTIAL'
  | 'REVIEWED'
  | 'FINAL'
  | 'VOID'
  | 'CUSTOM';

export interface DynamicStampOptions {
  preset: DynamicStampPreset;
  customTitle: string;
  subtitleName: string;
  includeDate: boolean;
  colorScheme: 'emerald' | 'crimson' | 'cobalt' | 'violet';
}

export interface DiffPercentRect {
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
}

export interface InlineDiffToken {
  kind: 'equal' | 'added' | 'removed';
  text: string;
}

export type DiffChangeKind = 'added' | 'removed' | 'modified' | 'visual';

export interface DiffChangeItem {
  id: string;
  number: number; // 1-based global sequential index (#1, #2, ...)
  pageIndex: number;
  pageNumber: number;
  kind: DiffChangeKind;
  beforeText?: string;
  afterText?: string;
  wordTokens?: InlineDiffToken[];
  rectA?: DiffPercentRect;
  rectB?: DiffPercentRect;
}

export type RedlineExportLayout = 'annotated-revised' | 'side-by-side-spread';

export interface TextDiffChunk {
  kind: 'equal' | 'added' | 'removed';
  text: string;
  rectA?: DiffPercentRect;
  rectB?: DiffPercentRect;
  changeId?: string;
}

export interface PdfPageDiffReport {
  pageNumber: number;
  pageIndex?: number;
  addedCount: number;
  removedCount: number;
  modifiedCount?: number;
  visualRegionCount?: number;
  pixelDiffPercent: number;
  chunks: TextDiffChunk[];
  changes?: DiffChangeItem[];
  leftImgUrl: string;
  rightImgUrl: string;
  heatmapImgUrl: string;
  pageWidthPt?: number;
  pageHeightPt?: number;
  hasPageA?: boolean;
  hasPageB?: boolean;
}


/* ============================================================================
 * Super-Resolution Document & Image Upscaler Studio Types
 * ========================================================================== */
export type UpscaleProfileId =
  | 'document-crisp' // Lanczos-3 + JPEG Deblock + Edge-Tightening Glyph Remaster
  | 'diagram-art' // Structure-Aware Anti-Ringing + Flat-Region Bilateral Clean
  | 'photo-natural' // Clamped Lanczos-3 + Luminance-Only Micro-Contrast Boost
  | 'xerox-hd'; // Illumination Flatten + High-DPI Archival B&W Remaster

export type UpscaleFactor = 2 | 3 | 4;

export interface UpscaleTuningParams {
  profile: UpscaleProfileId;
  scaleFactor: UpscaleFactor;
  denoiseStrength: number; // 0..100 (removes 8x8 JPEG mosquito blocks before upscaling)
  sharpness: number; // 0..100 (unsharp mask + edge slope tightening)
  contrastBoost: number; // 0..100 (whitens muddy paper & deepens faded ink)
}

export interface PdfUpscaleOptions {
  tuning: UpscaleTuningParams;
  scope: 'current' | 'selected' | 'all';
  preserveSelectableText: boolean;
  runOcrAfterUpscale: boolean;
  ocrLanguage: string;
}

/* ============================================================================
 * Phase 19: Hands-Free Read-Aloud TTS & Markdown / Anki Study Export Types
 * ========================================================================== */
export type StudyHighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export interface HighlightRectPercent {
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
}

export interface StudyHighlightItem {
  id: string;
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  text: string;
  note?: string;
  color: StudyHighlightColor;
  rects: HighlightRectPercent[];
  source: 'session' | 'embedded-pdf';
  createdAtIso: string;
}

export interface TtsSentenceBlock {
  index: number;
  pageIndex: number;
  text: string;
  rects: HighlightRectPercent[];
}

export interface StudyFlashcardItem {
  id: string;
  pageNumber: number;
  front: string;
  back: string;
  clozeText: string;
  tags: string;
  sourceKind: 'highlight' | 'note' | 'bookmark' | 'manual';
}
