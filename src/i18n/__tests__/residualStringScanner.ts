import ts from 'typescript';

export type ResidualFindingKind =
  | 'jsx-text'
  | 'jsx-attribute'
  | 'jsx-expression'
  | 'ui-feedback-call'
  | 'error-throw'
  | 'ui-option-data'
  | 'ui-state-default';

export interface ResidualFinding {
  filePath: string;
  line: number;
  column: number;
  kind: ResidualFindingKind;
  text: string;
  snippet: string;
}

export interface ScanOptions {
  /** Additional technical/format strings to allowlist for a scan */
  extraAllowlist?: string[];
  /** Whether to check UI-bound useState(...) initial defaults (default: true) */
  checkUseStateDefaults?: boolean;
}

export interface FileScanResult {
  filePath: string;
  hasI18nBinding: boolean;
  findings: ResidualFinding[];
}

export interface DictionaryKeyUsage {
  filePath: string;
  line: number;
  column: number;
  key: string;
  objectName: string;
}

export interface DictionaryAuditReport {
  missingKeys: Array<{ locale: string; key: string }>;
  extraKeys: Array<{ locale: string; key: string }>;
  emptyKeys: Array<{ locale: string; key: string }>;
  placeholderMismatches: Array<{
    locale: string;
    key: string;
    expected: string[];
    actual: string[];
  }>;
  malformedBraceKeys: Array<{ locale: string; key: string; value: string }>;
  punctuationMismatches: Array<{
    locale: string;
    key: string;
    enPunct: string;
    locPunct: string;
  }>;
  untranslatedCopyKeys: Array<{ locale: string; key: string; value: string }>;
  leakedEnglishPhraseKeys: Array<{
    locale: string;
    key: string;
    value: string;
    matched: string;
  }>;
}

/**
 * Explicit allowlist of non-translatable technical/format tokens, standards,
 * SPDX license identifiers, script badges, units, and keyboard shortcuts.
 */
export const TECHNICAL_TOKEN_ALLOWLIST = new Set<string>([
  // PDF, print, image & document formats / standards
  'PDF',
  'PDF/A',
  'PDF/X',
  'PDF/A-1b',
  'PDF/A-2b',
  'PDF/A-3b',
  'PDF/X-1a',
  'PDF/X-4',
  'PDF-X',
  'DPI',
  'CMYK',
  'RGB',
  'sRGB',
  'XMP',
  'OCR',
  'QR',
  'TSV',
  'CSV',
  'JSON',
  'SVG',
  'PNG',
  'JPG',
  'JPEG',
  'WEBP',
  'ZIP',
  'DOCX',
  'PPTX',
  'XLSX',
  'HTML',
  'MD',
  'TXT',
  'XML',
  'IBAN',
  'URL',
  'SSID',
  'WPA',
  'WEP',
  'WPA / WPA2 / WPA3',
  'eIDAS',
  'QES',
  'ASN.1',
  'RSA',
  'ECDSA',
  'RSA/ECDSA',
  'PKCS#7',
  'PKCS#12',
  'PAdES-B',
  'ETSI PAdES-B',
  'SPDX',
  'ZUGFeRD',
  'Factur-X',
  'WASM',
  'CIDFont',
  'WinAnsi',
  'UTF-8',
  'UTF-16',
  'BOM',
  'vCard',
  'ISO/IEC 18004',
  'Bates',
  'TAC',
  'TrimBox',
  '2-Up',
  '3-Up',
  '4-Up',
  '6-Up',
  '9-Up',
  'N-Up',
  'TTS',
  'Anki',
  'X.509',
  'SHA-256',
  'AES-256',
  'AES-128',
  'TIFF',
  'BMP',
  'GIF',
  'HEIC',
  'A3',
  'A4',
  'A5',
  'B4',
  'B5',
  'Letter',
  'Legal',
  'Tabloid',
  'IEEE',
  'APA',
  'IEEE/APA',
  'BM25',
  'Wi-Fi',
  'ISO',

  // Third-party SPDX license identifiers & notice file (OpenSourceNoticesModal)
  'MIT',
  'Apache-2.0',
  'ISC',
  'SIL OFL-1.1',
  'BSD-2-Clause',
  'Zlib / 0BSD',
  'MPL-2.0 (Tauri)',
  'THIRD_PARTY_NOTICES.txt',

  // Brand names, proper nouns, script badges & native language labels
  'pullMyDesk',
  'TÜBİTAK',
  'Unicode',
  'jsDelivr',
  'jsDelivr CDN',
  'SCRIPT_BADGE_LABELS',
  'Latin / DE',
  'TR (ğşİı)',
  'PL / CZ',
  'Ελληνικά',
  'Кириллица',
  'العربية',
  'CJK',
  'Türkçe',
  'Deutsch',
  'English',
  'Ελληνικά / Кир',
  'EN',
  'TR',
  'DE',
  'p.',
  'ƒx',
  'fx',
  'Ab',
  'Helvetica',
  'Times',
  'Courier',

  // Units & keyboard shortcuts
  'mm',
  'pt',
  'px',
  'in',
  '%',
  'B',
  'KB',
  'MB',
  'GB',
  'Hz',
  'Esc',
  'Del',
  'Enter',
  'Shift+Enter',
  'Alt+Up',
  'Alt+Down',
  'Alt+Up/Down',
  'Ctrl+K',
  'Strg+K',
  'Ctrl+Z',
  'Ctrl+Y',
  'Ctrl+F',
  'Ctrl+T',
  'Ctrl+D',
  'Ctrl+\\',
]);

/**
 * Valid identical / cognate dictionary entries allowed across locales (`loc[k] === en[k]`).
 * Locale-aware so English UI words (e.g. 'Status', 'Version', 'Export') are never silently
 * skipped in Turkish ('tr') while valid German cognates ('de') and shared technical tokens pass.
 */
const COMMON_DICTIONARY_COGNATES = new Set<string>([
  'OCR',
  'Ab',
  'JSON / CSV',
  'Raster',
  'Ctrl+K',
  'Strg+K',
  'PDF',
  'DPI',
  'CMYK',
  'sRGB',
  'QR',
  'IBAN',
  'SSID',
  'vCard',
  'Wi-Fi',
  'X.509',
  'PKCS#7',
  'PKCS#12',
  'PAdES-B',
  'ZUGFeRD',
  'KeyUsage / EKU',
  'RFC 7292 PKCS#12 / PFX',
  'TR · Mali Mühür / Kamu SM (5070)',
  'TR · Türkiye',
  'CA: {ca}',
  'EU · eIDAS',
  'EU eIDAS QES / QSeal (FR, AT, ES, CH, IT)',
  'US · Federal PKI',
  'US Federal PKI, PIV / DoD CAC & Adobe AATL',
  'Adobe Authentic Documents Trust',
  'Color Magic',
]);

const DE_ONLY_DICTIONARY_COGNATES = new Set<string>([
  '+ Text',
  'Text / MD',
  'Proof',
  'Layouts',
  'PDF Standard 14 (WinAnsi)',
  'Super-Res Upscaler (2×–4×)',
  'Name',
  'Status',
  'Format',
  'Filter',
  'Standard',
  'Version',
  'Export',
  'Import',
  'Zoom',
  'Layout',
  'Logo',
  'Pixel',
  'Text',
  'Link',
  'Code',
  'Original',
  'Demo',
  'Global / AATL',
  'Scan {num}',
]);

export const DICTIONARY_COGNATE_ALLOWLIST_BY_LOCALE: Record<'tr' | 'de', Set<string>> = {
  tr: COMMON_DICTIONARY_COGNATES,
  de: new Set<string>([...COMMON_DICTIONARY_COGNATES, ...DE_ONLY_DICTIONARY_COGNATES]),
};

export const DICTIONARY_COGNATE_ALLOWLIST = COMMON_DICTIONARY_COGNATES;

const KNOWN_UI_STATE_DEFAULTS = new Set<string>([
  'My Signature',
  'VERIFIED COPY',
  'SCAN TO VERIFY',
]);

const UI_JSX_ATTRIBUTES = new Set<string>([
  'placeholder',
  'title',
  'aria-label',
  'aria-placeholder',
  'aria-valuetext',
  'alt',
  'label',
  'areaName',
  'subtitle',
  'emptyMessage',
  'tooltip',
  'confirmLabel',
  'cancelLabel',
  'emptyText',
  'errorText',
  'helperText',
  'buttonText',
  'caption',
]);

const NON_UI_JSX_ATTRIBUTES = new Set<string>([
  'className',
  'id',
  'key',
  'type',
  'role',
  'style',
  'href',
  'src',
  'accept',
  'target',
  'rel',
  'method',
  'encType',
  'autoComplete',
  'inputMode',
  'viewBox',
  'd',
  'points',
  'fill',
  'stroke',
  'strokeWidth',
  'strokeOpacity',
  'strokeDasharray',
  'strokeLinecap',
  'strokeLinejoin',
  'preserveAspectRatio',
  'xmlns',
  'tabIndex',
  'aria-hidden',
  'aria-modal',
  'aria-selected',
  'aria-orientation',
  'aria-expanded',
]);

const NON_UI_OBJECT_KEYS = new Set<string>([
  'keywords',
  'className',
  'style',
  'accept',
  'type',
  'role',
  'id',
  'key',
  'href',
  'src',
  'viewBox',
  'd',
  'points',
  'fill',
  'stroke',
  'strokeDasharray',
  'mime',
  'mimeType',
  'color',
  'hex',
  'inkColor',
  'colorScheme',
  'format',
  'fontFamily',
  'cssFamily',
  'preset',
  'category',
  'tone',
  'encoding',
  'ext',
  'status',
  'direction',
  'detail',
  'debug',
  'trace',
  'telemetry',
  'route',
  'iconName',
]);

const UI_OPTION_OBJECT_KEYS = new Set<string>([
  'title',
  'desc',
  'description',
  'label',
  'badge',
  'subtitle',
  'placeholder',
  'tooltip',
  'tip',
  'caption',
  'heading',
  'prompt',
  'message',
  'reason',
  'reasons',
  'text',
]);

const UI_FEEDBACK_CALLEES = new Set<string>([
  'toast',
  'onToast',
  'showToast',
  'setError',
  'setErrorMsg',
  'setErrorMessage',
  'setSuccessMsg',
  'setSuccessMessage',
  'setBusyMsg',
  'setBusyMessage',
  'setImportError',
  'setStatus',
  'alert',
  'confirm',
  'commitMutation',
  'onApplyWorkspaceMutation',
]);

const SKIPPED_STRING_METHOD_NAMES = new Set<string>([
  'includes',
  'startsWith',
  'endsWith',
  'indexOf',
  'lastIndexOf',
  'split',
  'replace',
  'replaceAll',
  'match',
  'search',
  'localeCompare',
]);

const COMPARISON_OPERATORS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.InKeyword,
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const URL_OR_PATH_RE = /^(?:https?:\/\/|data:|blob:|\.{0,2}\/)/i;
const MIME_TYPE_RE = /^(?:application|image|text|font|audio|video)\/[a-z0-9.+-]+(?:;.*)?$/i;
const FILE_EXT_RE = /^(?:\*\.)?\.[a-z0-9.]+$/i;
const CSS_VAR_RE = /^--[a-z0-9-]+$/i;
const NUMBER_UNIT_RE =
  /^[~±<>≥≤×÷+\-]?(?:\d+(?:[.,]\d+)?|[⅛¼½¾⅓⅔])\s*(?:%|mm|pt|px|in|B|KB|MB|GB|DPI|dpi|Hz|°|×|p)?$/;
const KEYBOARD_COMBO_RE =
  /^(?:Ctrl|Strg|Alt|Shift|Cmd|Meta)(?:\+(?:Ctrl|Strg|Alt|Shift|Cmd|Meta|[A-Za-z0-9\\/[\].,=\-↑↓←→]+))+$/;
const DIMENSION_RE =
  /^\d+(?:[.,]\d+)?\s*[×xX]\s*\d+(?:[.,]\d+)?\s*(?:mm|cm|m|pt|px|in|dpi|DPI)?$/;
const MODULE_UI_COLLECTION_NAME_RE =
  /(?:PROMPT|PROMPTS|OPTION|OPTIONS|CARD|CARDS|CHIP|CHIPS|BUTTON|BUTTONS|LABEL|LABELS|PRESET|PRESETS|ITEM|ITEMS|TAB|TABS|FILTER|FILTERS|STEP|STEPS|TIP|TIPS|HINT|HINTS|MODE|MODES|CATEGORY|CATEGORIES)/i;
const UI_LABEL_MAP_NAME_RE =
  /(?:LABEL|LABELS|TITLE|TITLES|TEXT|TEXTS|CAPTION|CAPTIONS|MESSAGE|MESSAGES|TOOLTIP|TOOLTIPS|DESCRIPTION|DESCRIPTIONS|STATUS_MAP|STATUSES|HEADING|HEADINGS|PROMPT|PROMPTS)$/i;
const NON_UI_MAP_NAME_RE =
  /(?:COLOR|COLORS|HEX|BG|STYLE|STYLES|CLASS|CLASSES|CSS|ROUTE|ROUTES|PATH|PATHS|URL|URLS|ICON|ICONS|MIME|MIMES|EXT|EXTS|KEY|KEYS|CODE|CODES|ID|IDS|ENDPOINT|ENDPOINTS|REGEX|PATTERN|PATTERNS|POSITIONS|COORDS|DIMENSIONS|SIZES|OFFSETS|SNAPSHOTS|CONFIG|DEBUG|TRACE|LOG|TELEMETRY|CACHE|META)$/i;
const DEBUG_VAR_NAME_RE = /(?:debug|trace|log|telemetry|cache|sentinel)/i;
const LEAKED_ENGLISH_PHRASE_RE =
  /\b(the|and|with|from|your|cannot|could not|would not|should not|do not|does not|did not|is invalid|is required|is missing|is empty|is locked|is not|has failed|has been|not found|valid file|invalid file|document is|document has|click to|click here|select a|choose a|unable to|failed to|please enter|please select|try again)\b/i;

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function hasEnglishWord(text: string): boolean {
  return /[A-Za-z]{2,}/.test(text);
}

function hasAtLeastTwoEnglishWords(text: string): boolean {
  return /\b[A-Za-z]{2,}(?:['’][A-Za-z]+)?\b(?:\s*[,/&·•—–]\s*|\s+)\b[A-Za-z]{2,}(?:['’][A-Za-z]+)?\b/.test(
    text
  );
}

function isCapitalizedSingleWordLabel(text: string): boolean {
  return /^[A-Z][a-z]{2,}(?:[’'][a-z]+)?$/.test(text);
}

function looksLikeCssOrCodeToken(text: string): boolean {
  if (/[A-Z.,!?…:;'"()]/.test(text)) return false;
  const parts = text.split(/\s+/).filter(Boolean);
  return parts.length > 0 && parts.every((p) => /^[a-z0-9_:/-]+$/.test(p));
}

export function isAllowlistedUiString(rawText: string, extraAllowlist?: string[]): boolean {
  const text = normalizeWhitespace(rawText);
  if (!text) return true;
  if (!/[A-Za-z]/.test(text)) return true;
  if (TECHNICAL_TOKEN_ALLOWLIST.has(text)) return true;
  if (extraAllowlist && extraAllowlist.includes(text)) return true;
  if (HEX_COLOR_RE.test(text)) return true;
  if (URL_OR_PATH_RE.test(text)) return true;
  if (MIME_TYPE_RE.test(text)) return true;
  if (FILE_EXT_RE.test(text)) return true;
  if (CSS_VAR_RE.test(text)) return true;
  if (NUMBER_UNIT_RE.test(text)) return true;
  if (DIMENSION_RE.test(text)) return true;
  if (KEYBOARD_COMBO_RE.test(text)) return true;

  if (text.includes('/')) {
    const slashParts = text.split(/\s*\/\s*/).filter(Boolean);
    if (
      slashParts.length >= 2 &&
      slashParts.every(
        (part) => KEYBOARD_COMBO_RE.test(part) || TECHNICAL_TOKEN_ALLOWLIST.has(part)
      )
    ) {
      return true;
    }
  }

  // Strip surrounding punctuation like parentheses/separators if inner text is allowlisted
  const stripped = text.replace(/^[(\[{:·•\-—–\s]+|[)\]}:·•\-—–\s]+$/g, '');
  if (!stripped) return true;
  if (stripped !== text && isAllowlistedUiString(stripped, extraAllowlist)) {
    return true;
  }

  return false;
}

function getPropertyNameText(nameNode: ts.PropertyName, sf: ts.SourceFile): string {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode) || ts.isNumericLiteral(nameNode)) {
    return nameNode.text;
  }
  return nameNode.getText(sf);
}

function getEnclosingJsxTagName(attr: ts.JsxAttribute, sf: ts.SourceFile): string {
  const opening = attr.parent?.parent;
  if (opening && (ts.isJsxOpeningElement(opening) || ts.isJsxSelfClosingElement(opening))) {
    return opening.tagName.getText(sf);
  }
  return '';
}

function getLineAndSnippet(
  sf: ts.SourceFile,
  sourceLines: string[],
  pos: number
): { line: number; column: number; snippet: string } {
  const lc = sf.getLineAndCharacterOfPosition(pos);
  const line = lc.line + 1;
  const column = lc.character + 1;
  const rawLine = sourceLines[lc.line] ?? '';
  const snippet = rawLine.trim().slice(0, 140);
  return { line, column, snippet };
}

function isSkippedCallee(expr: ts.Expression, sf: ts.SourceFile): 'entire' | 'args-only' | null {
  if (ts.isPropertyAccessExpression(expr)) {
    const objText = expr.expression.getText(sf);
    const prop = expr.name.text;
    if (objText === 'console') return 'entire';
    if (objText === 'localStorage' || objText === 'sessionStorage') return 'entire';
    if (objText === 'window' && (prop === 'addEventListener' || prop === 'removeEventListener')) {
      return 'entire';
    }
    if (
      objText === 'document' &&
      (prop === 'createElement' ||
        prop === 'querySelector' ||
        prop === 'querySelectorAll' ||
        prop === 'getElementById' ||
        prop === 'getElementsByClassName')
    ) {
      return 'entire';
    }
    if (SKIPPED_STRING_METHOD_NAMES.has(prop)) {
      return 'args-only';
    }
  }
  return null;
}

function unwrapExpr(expr: ts.Expression): ts.Expression {
  let cur = expr;
  while (true) {
    if (ts.isParenthesizedExpression(cur)) {
      cur = cur.expression;
    } else if (ts.isAsExpression(cur) || ts.isTypeAssertionExpression(cur)) {
      cur = cur.expression;
    } else if (typeof ts.isSatisfiesExpression === 'function' && ts.isSatisfiesExpression(cur)) {
      cur = cur.expression;
    } else {
      break;
    }
  }
  return cur;
}

function isStringRecordType(typeNode: ts.TypeNode | undefined, sf: ts.SourceFile): boolean {
  if (!typeNode) return false;
  if (ts.isTypeReferenceNode(typeNode) && typeNode.typeName.getText(sf) === 'Record') {
    const args = typeNode.typeArguments;
    if (args && args.length === 2 && args[1].kind === ts.SyntaxKind.StringKeyword) {
      return true;
    }
  }
  if (ts.isTypeLiteralNode(typeNode)) {
    return typeNode.members.some(
      (m) => ts.isIndexSignatureDeclaration(m) && m.type.kind === ts.SyntaxKind.StringKeyword
    );
  }
  return false;
}

function isUiFeedbackCallee(expr: ts.Expression, sf: ts.SourceFile): boolean {
  if (ts.isIdentifier(expr)) {
    return UI_FEEDBACK_CALLEES.has(expr.text);
  }
  if (ts.isPropertyAccessExpression(expr)) {
    const full = expr.getText(sf);
    if (full === 'window.alert' || full === 'window.confirm') return true;
    if (ts.isIdentifier(expr.expression) && expr.expression.text === 'toast') return true;
    return UI_FEEDBACK_CALLEES.has(expr.name.text);
  }
  return false;
}

function isUseStateCallee(expr: ts.Expression, sf: ts.SourceFile): boolean {
  if (ts.isIdentifier(expr)) return expr.text === 'useState';
  if (ts.isPropertyAccessExpression(expr)) {
    return expr.getText(sf) === 'React.useState';
  }
  return false;
}

function getPluralSuffixNode(cond: ts.ConditionalExpression): ts.StringLiteral | null {
  const t = ts.isStringLiteral(cond.whenTrue) ? cond.whenTrue : null;
  const f = ts.isStringLiteral(cond.whenFalse) ? cond.whenFalse : null;
  if (!t || !f) return null;
  const tv = t.text;
  const fv = f.text;
  const isPlural = (s: string) => s === 's' || s === 'es' || s === 'ies';
  const isBase = (s: string) => s === '' || s === 'y' || s === 's' || s === 'es';
  if (isPlural(tv) && isBase(fv)) return t;
  if (isPlural(fv) && isBase(tv)) return f;
  return null;
}

function detectI18nBinding(sf: ts.SourceFile): boolean {
  const hookNames = new Set<string>(['useUiPreferences']);
  const contextNames = new Set<string>(['UiPreferencesContext']);

  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !stmt.importClause) continue;
    const named = stmt.importClause.namedBindings;
    if (named && ts.isNamedImports(named)) {
      for (const spec of named.elements) {
        const imported = spec.propertyName ? spec.propertyName.text : spec.name.text;
        const local = spec.name.text;
        if (imported === 'useUiPreferences') hookNames.add(local);
        if (imported === 'UiPreferencesContext') contextNames.add(local);
      }
    }
  }

  let found = false;
  function visit(node: ts.Node) {
    if (found) return;
    if (
      ts.isImportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isTypeParameterDeclaration(node)
    ) {
      return;
    }

    if (ts.isCallExpression(node)) {
      const callee = unwrapExpr(node.expression);
      if (ts.isIdentifier(callee) && hookNames.has(callee.text)) {
        found = true;
        return;
      }
      if (ts.isPropertyAccessExpression(callee) && hookNames.has(callee.name.text)) {
        found = true;
        return;
      }
    }

    if (ts.isIdentifier(node) && contextNames.has(node.text)) {
      const parent = node.parent;
      // Ignore property name in foo.UiPreferencesContext unless it is the receiver or value
      const isNonValuePropName =
        parent &&
        ((ts.isPropertyAccessExpression(parent) && parent.name === node) ||
          (ts.isPropertyAssignment(parent) && parent.name === node));
      if (!isNonValuePropName) {
        found = true;
        return;
      }
    }

    ts.forEachChild(node, visit);
  }
  visit(sf);
  return found;
}

export function scanTsxForResidualStrings(
  filePath: string,
  sourceText: string,
  options?: ScanOptions
): FileScanResult {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  const sourceLines = sourceText.split(/\r?\n/);
  const findings: ResidualFinding[] = [];
  const checkUseStateDefaults = options?.checkUseStateDefaults !== false;
  const extraAllowlist = options?.extraAllowlist;
  const hasI18nBinding = detectI18nBinding(sf);

  const seenFindingKeys = new Set<string>();
  const localStringVars = new Map<string, { text: string; pos: number }>();

  const pushFinding = (kind: ResidualFindingKind, pos: number, text: string) => {
    const normText = normalizeWhitespace(text);
    const { line, column, snippet } = getLineAndSnippet(sf, sourceLines, pos);
    const dedupeKey = `${line}:${column}:${kind}:${normText}`;
    if (seenFindingKeys.has(dedupeKey)) return;
    seenFindingKeys.add(dedupeKey);
    findings.push({
      filePath,
      line,
      column,
      kind,
      text: normText,
      snippet,
    });
  };

  interface WalkCtx {
    inJsxElement: boolean;
    inUiAttribute: boolean;
    inUiFeedbackCall: boolean;
    inErrorThrow: boolean;
    inUiOptionProp: boolean;
    inUiRecordMap: boolean;
    inModuleUiArray: boolean;
    inUiWrappedCall: boolean;
    inTemplate: boolean;
    inUiStateCall: boolean;
    enclosingVarName: string | null;
    inTypeOrNonUi: boolean;
  }

  const baseCtx: WalkCtx = {
    inJsxElement: false,
    inUiAttribute: false,
    inUiFeedbackCall: false,
    inErrorThrow: false,
    inUiOptionProp: false,
    inUiRecordMap: false,
    inModuleUiArray: false,
    inUiWrappedCall: false,
    inTemplate: false,
    inUiStateCall: false,
    enclosingVarName: null,
    inTypeOrNonUi: false,
  };

  const isStringCheckActive = (ctx: WalkCtx): boolean =>
    ctx.inJsxElement ||
    ctx.inUiAttribute ||
    ctx.inUiFeedbackCall ||
    ctx.inErrorThrow ||
    ctx.inUiOptionProp ||
    ctx.inUiRecordMap ||
    ctx.inModuleUiArray ||
    ctx.inUiWrappedCall ||
    ctx.inUiStateCall;

  const getActiveFindingKind = (ctx: WalkCtx): ResidualFindingKind => {
    if (ctx.inErrorThrow) return 'error-throw';
    if (ctx.inUiFeedbackCall) return 'ui-feedback-call';
    if (ctx.inUiAttribute) return 'jsx-attribute';
    if (ctx.inUiStateCall) return 'ui-state-default';
    if (ctx.inUiOptionProp || ctx.inUiRecordMap || ctx.inModuleUiArray) return 'ui-option-data';
    return 'jsx-expression';
  };

  const evaluateStringCandidate = (raw: string, pos: number, ctx: WalkCtx) => {
    if (!isStringCheckActive(ctx)) return;
    const norm = normalizeWhitespace(raw);
    if (!norm) return;
    if (isAllowlistedUiString(norm, extraAllowlist)) return;

    if (ctx.inErrorThrow) {
      if (!/^HTTP\b/i.test(norm) && hasAtLeastTwoEnglishWords(norm)) {
        pushFinding('error-throw', pos, norm);
      }
      return;
    }

    if (ctx.inUiStateCall) {
      if (hasAtLeastTwoEnglishWords(norm) || KNOWN_UI_STATE_DEFAULTS.has(norm)) {
        pushFinding('ui-state-default', pos, norm);
      }
      return;
    }

    if (ctx.inUiWrappedCall) {
      if (hasAtLeastTwoEnglishWords(norm)) {
        pushFinding(
          ctx.inUiAttribute ? 'jsx-attribute' : ctx.inUiFeedbackCall ? 'ui-feedback-call' : 'jsx-expression',
          pos,
          norm
        );
      }
      return;
    }

    if (ctx.inUiRecordMap) {
      if (
        !looksLikeCssOrCodeToken(norm) &&
        (hasAtLeastTwoEnglishWords(norm) || isCapitalizedSingleWordLabel(norm))
      ) {
        pushFinding('ui-option-data', pos, norm);
      }
      return;
    }

    if (ctx.inModuleUiArray && !ctx.inUiOptionProp) {
      if (hasAtLeastTwoEnglishWords(norm) || isCapitalizedSingleWordLabel(norm)) {
        pushFinding(
          ctx.inUiAttribute ? 'jsx-attribute' : ctx.inUiFeedbackCall ? 'ui-feedback-call' : 'ui-option-data',
          pos,
          norm
        );
      }
      return;
    }

    if (hasEnglishWord(norm)) {
      pushFinding(getActiveFindingKind(ctx), pos, norm);
    }
  };

  const walk = (node: ts.Node, ctx: WalkCtx) => {
    if (ctx.inTypeOrNonUi) return;

    // Skip TypeScript type nodes and import/export/enum declarations
    if (
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isTypeParameterDeclaration(node) ||
      ts.isImportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isEnumDeclaration(node)
    ) {
      return;
    }

    // Skip NewExpression (e.g. new CustomEvent('sync', { detail: { message: '...' } }))
    // (`throw new Error(...)` is handled explicitly in ThrowStatement below)
    if (ts.isNewExpression(node)) {
      return;
    }

    // Skip equality / inclusion binary expressions completely
    if (ts.isBinaryExpression(node)) {
      if (COMPARISON_OPERATORS.has(node.operatorToken.kind)) {
        return;
      }
      if (
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left)
      ) {
        localStringVars.delete(node.left.text);
      }
      if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
        // Left side is a condition; only inspect right side in current UI context
        walk(node.left, {
          ...ctx,
          inJsxElement: false,
          inUiAttribute: false,
          inUiFeedbackCall: false,
          inErrorThrow: false,
          inUiOptionProp: false,
          inUiRecordMap: false,
          inModuleUiArray: false,
          inUiWrappedCall: false,
          inUiStateCall: false,
        });
        walk(node.right, ctx);
        return;
      }
      if (
        node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken ||
        node.operatorToken.kind === ts.SyntaxKind.PlusToken
      ) {
        walk(node.left, ctx);
        walk(node.right, ctx);
        return;
      }
      // Other binary expressions (assignment, arithmetic, etc.)
      walk(node.left, { ...ctx, inJsxElement: false, inUiAttribute: false, inUiWrappedCall: false });
      walk(node.right, { ...ctx, inJsxElement: false, inUiAttribute: false, inUiWrappedCall: false });
      return;
    }

    // Switch CaseClause: skip case value expression, walk statements
    if (ts.isCaseClause(node)) {
      for (const stmt of node.statements) {
        walk(stmt, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
      }
      return;
    }

    // Function / arrow function boundaries reset expression-level string inspection
    // while still inspecting UI parameter default initializers
    if (
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node)
    ) {
      for (const param of node.parameters) {
        if (ts.isIdentifier(param.name) && param.initializer) {
          const pName = param.name.text;
          if (UI_JSX_ATTRIBUTES.has(pName)) {
            walk(param.initializer, { ...baseCtx, inUiAttribute: true, enclosingVarName: pName });
          } else if (!NON_UI_JSX_ATTRIBUTES.has(pName) && !NON_UI_OBJECT_KEYS.has(pName)) {
            walk(param.initializer, { ...baseCtx, inModuleUiArray: true, enclosingVarName: pName });
          }
        } else if (ts.isObjectBindingPattern(param.name)) {
          for (const el of param.name.elements) {
            if (!ts.isBindingElement(el) || !el.initializer) continue;
            const propName = el.propertyName
              ? getPropertyNameText(el.propertyName, sf)
              : ts.isIdentifier(el.name)
              ? el.name.text
              : '';
            if (UI_JSX_ATTRIBUTES.has(propName)) {
              walk(el.initializer, {
                ...baseCtx,
                inUiAttribute: true,
                enclosingVarName: propName,
              });
            } else if (!NON_UI_JSX_ATTRIBUTES.has(propName) && !NON_UI_OBJECT_KEYS.has(propName)) {
              walk(el.initializer, {
                ...baseCtx,
                inModuleUiArray: true,
                enclosingVarName: propName,
              });
            }
          }
        }
      }
      if (node.body) {
        walk(node.body, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
      }
      return;
    }

    // VariableDeclaration: track name for module/local UI arrays, Record label maps, useState, and indirect feedback vars
    if (ts.isVariableDeclaration(node)) {
      let varName: string | null = null;
      if (ts.isIdentifier(node.name)) {
        varName = node.name.text;
      } else if (ts.isArrayBindingPattern(node.name) && node.name.elements.length > 0) {
        const firstEl = node.name.elements[0];
        if (ts.isBindingElement(firstEl) && ts.isIdentifier(firstEl.name)) {
          varName = firstEl.name.text;
        }
      }
      if (node.initializer) {
        const initExpr = unwrapExpr(node.initializer);

        if (ts.isIdentifier(node.name)) {
          if (ts.isStringLiteral(initExpr) || ts.isNoSubstitutionTemplateLiteral(initExpr)) {
            localStringVars.set(node.name.text, {
              text: initExpr.text,
              pos: initExpr.getStart(sf),
            });
          } else {
            localStringVars.delete(node.name.text);
          }
        }

        const nextCtx: WalkCtx = {
          ...baseCtx,
          enclosingVarName: varName,
        };

        const isExcludedMapName = Boolean(varName && NON_UI_MAP_NAME_RE.test(varName));

        if (
          varName &&
          !isExcludedMapName &&
          MODULE_UI_COLLECTION_NAME_RE.test(varName) &&
          ts.isArrayLiteralExpression(initExpr)
        ) {
          nextCtx.inModuleUiArray = true;
        } else if (
          ts.isObjectLiteralExpression(initExpr) &&
          !isExcludedMapName &&
          ((varName && UI_LABEL_MAP_NAME_RE.test(varName)) || isStringRecordType(node.type, sf))
        ) {
          nextCtx.inUiRecordMap = true;
        }

        walk(node.initializer, nextCtx);
      }
      return;
    }

    // ThrowStatement: check `throw new Error('...')`
    if (ts.isThrowStatement(node)) {
      if (
        node.expression &&
        ts.isNewExpression(node.expression) &&
        node.expression.expression.getText(sf) === 'Error' &&
        node.expression.arguments?.length
      ) {
        walk(node.expression.arguments[0], { ...baseCtx, inErrorThrow: true });
      }
      return;
    }

    // CallExpression: handle skipped callees, useState, UI feedback calls, .map arrays
    if (ts.isCallExpression(node)) {
      const skipMode = isSkippedCallee(node.expression, sf);
      if (skipMode === 'entire') return;
      if (skipMode === 'args-only') {
        walk(node.expression, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
        return;
      }

      if (checkUseStateDefaults && isUseStateCallee(node.expression, sf)) {
        if (node.arguments.length > 0) {
          // Skip sample vCard person/org fields like vcName/vcOrg
          if (ctx.enclosingVarName !== 'vcName' && ctx.enclosingVarName !== 'vcOrg') {
            walk(node.arguments[0], {
              ...baseCtx,
              inUiStateCall: true,
              enclosingVarName: ctx.enclosingVarName,
            });
          }
        }
        return;
      }

      if (isUiFeedbackCallee(node.expression, sf)) {
        walk(node.expression, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
        const calleeName = ts.isIdentifier(node.expression)
          ? node.expression.text
          : ts.isPropertyAccessExpression(node.expression)
          ? node.expression.name.text
          : '';
        // For commitMutation(label, fn), only arg 0 is a UI label
        node.arguments.forEach((arg, idx) => {
          if (calleeName === 'commitMutation' && idx > 0) {
            walk(arg, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
          } else {
            if (ts.isIdentifier(arg)) {
              const localEntry = localStringVars.get(arg.text);
              if (localEntry) {
                evaluateStringCandidate(localEntry.text, localEntry.pos, {
                  ...baseCtx,
                  inUiFeedbackCall: true,
                  enclosingVarName: ctx.enclosingVarName,
                });
              }
            }
            walk(arg, {
              ...baseCtx,
              inUiFeedbackCall: true,
              enclosingVarName: ctx.enclosingVarName,
            });
          }
        });
        return;
      }

      // Inline array.map(...) (including parenthesized / `as const` / `satisfies` wrappers)
      if (ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'map') {
        const mapTarget = unwrapExpr(node.expression.expression);
        if (ts.isArrayLiteralExpression(mapTarget)) {
          walk(mapTarget, {
            ...baseCtx,
            inModuleUiArray: true,
            enclosingVarName: ctx.enclosingVarName,
          });
          for (const arg of node.arguments) {
            walk(arg, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
          }
          return;
        }
      }

      // Inline ['First Item', 'Second Item'].join(', ') inside JSX or UI attributes
      if (
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'join' &&
        (ctx.inJsxElement || ctx.inUiAttribute || ctx.inUiFeedbackCall || ctx.inUiOptionProp)
      ) {
        const joinTarget = unwrapExpr(node.expression.expression);
        if (ts.isArrayLiteralExpression(joinTarget)) {
          walk(joinTarget, {
            ...baseCtx,
            inModuleUiArray: true,
            inUiAttribute: ctx.inUiAttribute,
            inUiFeedbackCall: ctx.inUiFeedbackCall,
            enclosingVarName: ctx.enclosingVarName,
          });
          for (const arg of node.arguments) {
            walk(arg, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
          }
          return;
        }
      }

      // Generic call inside JSX/UI attribute/feedback: allow multi-word UI arguments (e.g. formatTitle('Wrapped English Label'))
      // while skipping known formatting/utility callees like fmt/formatI18n/classNames
      const calleeText = node.expression.getText(sf);
      const isUtilityCallee = /^(?:fmt|formatI18n|clsx|cn|classNames|Math\.|Object\.|Array\.|Number\.|String\.|JSON\.|Intl\.)/.test(
        calleeText
      );
      const argCtx: WalkCtx =
        !isUtilityCallee && (ctx.inUiAttribute || ctx.inJsxElement || ctx.inUiFeedbackCall)
          ? {
              ...baseCtx,
              inUiWrappedCall: true,
              inUiAttribute: ctx.inUiAttribute,
              inUiFeedbackCall: ctx.inUiFeedbackCall,
              enclosingVarName: ctx.enclosingVarName,
            }
          : { ...baseCtx, enclosingVarName: ctx.enclosingVarName };

      walk(node.expression, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
      for (const arg of node.arguments) {
        walk(arg, argCtx);
      }
      return;
    }

    // JSX Elements & Fragments
    if (ts.isJsxElement(node)) {
      walk(node.openingElement, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
      for (const child of node.children) {
        walk(child, {
          ...baseCtx,
          inJsxElement: true,
          enclosingVarName: ctx.enclosingVarName,
        });
      }
      return;
    }

    if (ts.isJsxFragment(node)) {
      for (const child of node.children) {
        walk(child, {
          ...baseCtx,
          inJsxElement: true,
          enclosingVarName: ctx.enclosingVarName,
        });
      }
      return;
    }

    if (ts.isJsxSelfClosingElement(node)) {
      walk(node.attributes, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
      return;
    }

    if (ts.isJsxOpeningElement(node)) {
      walk(node.attributes, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
      return;
    }

    if (ts.isJsxAttribute(node)) {
      const attrName = node.name.getText(sf);
      const tagName = getEnclosingJsxTagName(node, sf);
      if (
        NON_UI_JSX_ATTRIBUTES.has(attrName) ||
        attrName.startsWith('data-') ||
        (attrName === 'value' && (tagName === 'option' || tagName === 'input'))
      ) {
        return;
      }
      if (!node.initializer) return;
      if (UI_JSX_ATTRIBUTES.has(attrName)) {
        walk(node.initializer, {
          ...baseCtx,
          inUiAttribute: true,
          enclosingVarName: ctx.enclosingVarName,
        });
      } else {
        // Walk non-UI props only for nested JSX / callbacks / UI option objects
        walk(node.initializer, {
          ...baseCtx,
          enclosingVarName: ctx.enclosingVarName,
        });
      }
      return;
    }

    if (ts.isJsxText(node)) {
      if (node.containsOnlyTriviaWhiteSpaces) return;
      const decoded = node
        .getText(sf)
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
      const norm = normalizeWhitespace(decoded);
      if (!norm) return;
      if (!isAllowlistedUiString(norm, extraAllowlist) && hasEnglishWord(norm)) {
        pushFinding('jsx-text', node.getStart(sf), norm);
      }
      return;
    }

    if (ts.isJsxExpression(node)) {
      if (node.expression) {
        walk(node.expression, ctx);
      }
      return;
    }

    // Object properties
    if (ts.isPropertyAssignment(node)) {
      const propName = getPropertyNameText(node.name, sf);
      if (NON_UI_OBJECT_KEYS.has(propName)) {
        return;
      }
      if (propName === 'text' && ctx.enclosingVarName === 'TESTER_PRESETS') {
        return;
      }
      const isDebugObj = Boolean(ctx.enclosingVarName && DEBUG_VAR_NAME_RE.test(ctx.enclosingVarName));
      const isNameInUiCollection =
        propName === 'name' && (ctx.inModuleUiArray || ctx.inUiOptionProp || ctx.inUiRecordMap);
      if (!isDebugObj && (UI_OPTION_OBJECT_KEYS.has(propName) || isNameInUiCollection)) {
        walk(node.initializer, {
          ...baseCtx,
          inUiOptionProp: true,
          inModuleUiArray: ctx.inModuleUiArray,
          inUiRecordMap: ctx.inUiRecordMap,
          enclosingVarName: ctx.enclosingVarName,
        });
        return;
      }
      // Inside useState({ ... }), inspect fields unless in NON_UI_OBJECT_KEYS
      if (ctx.inUiStateCall) {
        walk(node.initializer, ctx);
        return;
      }
      // Module-level or local *_LABELS / Record<string, string> maps
      if (ctx.inUiOptionProp || ctx.inUiRecordMap) {
        walk(node.initializer, ctx);
        return;
      }
      walk(node.initializer, {
        ...baseCtx,
        inModuleUiArray: ctx.inModuleUiArray,
        enclosingVarName: ctx.enclosingVarName,
      });
      return;
    }

    // ConditionalExpression
    if (ts.isConditionalExpression(node)) {
      walk(node.condition, { ...baseCtx, enclosingVarName: ctx.enclosingVarName });
      if (isStringCheckActive(ctx) || ctx.inTemplate) {
        const pluralNode = getPluralSuffixNode(node);
        if (pluralNode) {
          pushFinding(getActiveFindingKind(ctx), pluralNode.getStart(sf), pluralNode.text);
          return;
        }
      }
      walk(node.whenTrue, ctx);
      walk(node.whenFalse, ctx);
      return;
    }

    // TemplateExpression
    if (ts.isTemplateExpression(node)) {
      if (isStringCheckActive(ctx)) {
        evaluateStringCandidate(node.head.text, node.head.getStart(sf), ctx);
      }
      for (const span of node.templateSpans) {
        walk(span.expression, { ...ctx, inTemplate: true });
        if (isStringCheckActive(ctx)) {
          evaluateStringCandidate(span.literal.text, span.literal.getStart(sf), ctx);
        }
      }
      return;
    }

    // StringLiteral / NoSubstitutionTemplateLiteral
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      evaluateStringCandidate(node.text, node.getStart(sf), ctx);
      return;
    }

    // ArrayLiteralExpression: propagate inUiOptionProp / inModuleUiArray / inJsxElement
    if (ts.isArrayLiteralExpression(node)) {
      for (const el of node.elements) {
        walk(el, ctx);
      }
      return;
    }

    ts.forEachChild(node, (child) => walk(child, ctx));
  };

  walk(sf, baseCtx);

  return {
    filePath,
    hasI18nBinding,
    findings,
  };
}

/**
 * Extracts all `t.<key>` and `context.t.<key>` dictionary key usages from a TSX file AST,
 * respecting lexical shadowing (e.g. `.forEach((t) => t.stop())` or `.map((t) => t.id)`).
 */
export function collectDictionaryKeyUsages(
  filePath: string,
  sourceText: string
): DictionaryKeyUsage[] {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  const usages: DictionaryKeyUsage[] = [];

  type BindingKind = 'i18n-t' | 'i18n-prefs' | 'other';
  const scopeStack: Array<Map<string, BindingKind>> = [new Map()];

  const lookupBinding = (name: string): BindingKind | undefined => {
    for (let i = scopeStack.length - 1; i >= 0; i--) {
      const hit = scopeStack[i].get(name);
      if (hit) return hit;
    }
    return undefined;
  };

  const setBinding = (name: string, kind: BindingKind) => {
    scopeStack[scopeStack.length - 1].set(name, kind);
  };

  const addBindingPatternNames = (nameNode: ts.BindingName, kind: BindingKind) => {
    if (ts.isIdentifier(nameNode)) {
      setBinding(nameNode.text, kind);
      return;
    }
    if (ts.isObjectBindingPattern(nameNode) || ts.isArrayBindingPattern(nameNode)) {
      for (const el of nameNode.elements) {
        if (ts.isBindingElement(el)) {
          addBindingPatternNames(el.name, kind);
        }
      }
    }
  };

  const isUiPrefsSourceExpr = (expr: ts.Expression): boolean => {
    const unwrapped = unwrapExpr(expr);
    const txt = unwrapped.getText(sf);
    return (
      txt.includes('useUiPreferences') ||
      txt.includes('UiPreferencesContext') ||
      txt === 'this.context' ||
      txt === 'context'
    );
  };

  const registerVariableDeclBinding = (decl: ts.VariableDeclaration) => {
    if (decl.initializer && isUiPrefsSourceExpr(decl.initializer)) {
      if (ts.isObjectBindingPattern(decl.name)) {
        for (const el of decl.name.elements) {
          if (ts.isBindingElement(el)) {
            const propName = el.propertyName
              ? el.propertyName.getText(sf)
              : ts.isIdentifier(el.name)
              ? el.name.text
              : '';
            if (propName === 't' && ts.isIdentifier(el.name)) {
              setBinding(el.name.text, 'i18n-t');
            } else {
              addBindingPatternNames(el.name, 'other');
            }
          }
        }
      } else if (ts.isIdentifier(decl.name)) {
        setBinding(decl.name.text, 'i18n-prefs');
      } else {
        addBindingPatternNames(decl.name, 'other');
      }
    } else {
      addBindingPatternNames(decl.name, 'other');
    }
  };

  const preRegisterStatements = (statements: readonly ts.Statement[]) => {
    for (const stmt of statements) {
      if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          registerVariableDeclBinding(decl);
        }
      } else if (ts.isFunctionDeclaration(stmt) && stmt.name && ts.isIdentifier(stmt.name)) {
        setBinding(stmt.name.text, 'other');
      }
    }
  };

  const COLLECTION_CALLBACK_METHODS = new Set<string>([
    'map',
    'forEach',
    'filter',
    'find',
    'findIndex',
    'some',
    'every',
    'reduce',
    'reduceRight',
    'flatMap',
    'sort',
  ]);

  const isCollectionCallback = (fnNode: ts.Node): boolean => {
    const parent = fnNode.parent;
    if (!parent || !ts.isCallExpression(parent)) return false;
    if (!ts.isPropertyAccessExpression(parent.expression)) return false;
    return COLLECTION_CALLBACK_METHODS.has(parent.expression.name.text);
  };

  const isContextT = (expr: ts.Expression): boolean => {
    if (!ts.isPropertyAccessExpression(expr) || expr.name.text !== 't') return false;
    const base = expr.expression;
    if (base.getText(sf) === 'this.context') return true;
    if (ts.isIdentifier(base)) {
      return lookupBinding(base.text) === 'i18n-prefs';
    }
    return false;
  };

  const visit = (node: ts.Node) => {
    if (ts.isSourceFile(node)) {
      preRegisterStatements(node.statements);
      ts.forEachChild(node, visit);
      return;
    }

    // Push lexical function/block/catch scopes
    if (
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node) ||
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node)
    ) {
      scopeStack.push(new Map());
      if (node.name && ts.isIdentifier(node.name)) {
        setBinding(node.name.text, 'other');
      }
      const inCollectionCb = isCollectionCallback(node);
      for (const param of node.parameters) {
        if (!inCollectionCb && ts.isObjectBindingPattern(param.name)) {
          for (const el of param.name.elements) {
            if (!ts.isBindingElement(el)) continue;
            const propName = el.propertyName
              ? el.propertyName.getText(sf)
              : ts.isIdentifier(el.name)
              ? el.name.text
              : '';
            if (propName === 't' && ts.isIdentifier(el.name)) {
              setBinding(el.name.text, 'i18n-t');
            } else if ((propName === 'ctx' || propName === 'context') && ts.isIdentifier(el.name)) {
              setBinding(el.name.text, 'i18n-prefs');
            } else {
              addBindingPatternNames(el.name, 'other');
            }
          }
        } else {
          addBindingPatternNames(param.name, 'other');
        }
      }
      if (node.body) visit(node.body);
      scopeStack.pop();
      return;
    }

    if (ts.isCatchClause(node)) {
      scopeStack.push(new Map());
      if (node.variableDeclaration) {
        addBindingPatternNames(node.variableDeclaration.name, 'other');
      }
      visit(node.block);
      scopeStack.pop();
      return;
    }

    if (ts.isBlock(node)) {
      scopeStack.push(new Map());
      preRegisterStatements(node.statements);
      ts.forEachChild(node, visit);
      scopeStack.pop();
      return;
    }

    if (ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node)) {
      scopeStack.push(new Map());
      ts.forEachChild(node, visit);
      scopeStack.pop();
      return;
    }

    if (ts.isVariableDeclaration(node)) {
      registerVariableDeclBinding(node);
      if (node.initializer) visit(node.initializer);
      return;
    }

    if (ts.isPropertyAccessExpression(node)) {
      const expr = node.expression;
      const isDirectI18nT = ts.isIdentifier(expr) && lookupBinding(expr.text) === 'i18n-t';
      if (isDirectI18nT || isContextT(expr)) {
        const lc = sf.getLineAndCharacterOfPosition(node.name.getStart(sf));
        usages.push({
          filePath,
          line: lc.line + 1,
          column: lc.character + 1,
          key: node.name.text,
          objectName: expr.getText(sf),
        });
      }
    } else if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)) {
      const expr = node.expression;
      const isDirectI18nT = ts.isIdentifier(expr) && lookupBinding(expr.text) === 'i18n-t';
      if (isDirectI18nT || isContextT(expr)) {
        const lc = sf.getLineAndCharacterOfPosition(node.argumentExpression.getStart(sf));
        usages.push({
          filePath,
          line: lc.line + 1,
          column: lc.character + 1,
          key: node.argumentExpression.text,
          objectName: expr.getText(sf),
        });
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);
  return usages;
}

function extractPlaceholders(value: string): string[] {
  return Array.from(
    new Set(Array.from(value.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]))
  ).sort();
}

function hasMalformedBraces(value: string): boolean {
  const stripped = value.replace(/\{[a-zA-Z0-9_]+\}/g, '');
  return stripped.includes('{') || stripped.includes('}');
}

const ABBREVIATION_DOT_END_RE =
  /(?:^|[\s/(\-])(?:[A-Za-zÀ-ÖØ-öø-ÿİıĞğŞşÇçÜüÖö]\.){2,}$|(?:\b(?:Syf|Nr|Hausnr|Org|IdNr|USt-IdNr|S|P|St|Dr|Prof|Ltd|Inc|Co|Corp|GmbH|vs|approx|min|max|est|incl|excl|inkl|exkl|ggf|bzw|usw|ca|vgl)|(?:^|[\s/(\-])(?:A\.Ş|z\.B|u\.a|d\.h|e\.g|i\.e))\.$/;

function getTerminalPunctuation(value: string): string {
  const trimmed = value.trim();
  if (ABBREVIATION_DOT_END_RE.test(trimmed)) {
    return '';
  }
  const match = trimmed.match(/([.!?…:]+)$/);
  return match ? match[1] : '';
}

function isAllowedIdenticalValue(value: string, locale: string): boolean {
  const trimmed = value.trim();
  const localeSet =
    locale === 'de'
      ? DICTIONARY_COGNATE_ALLOWLIST_BY_LOCALE.de
      : locale === 'tr'
      ? DICTIONARY_COGNATE_ALLOWLIST_BY_LOCALE.tr
      : DICTIONARY_COGNATE_ALLOWLIST;
  if (localeSet.has(trimmed)) return true;
  return isAllowlistedUiString(trimmed);
}

/**
 * Audits a multi-locale translation dictionary (`en`, `tr`, `de`) for key parity,
 * empty strings, `{token}` placeholder parity, malformed braces, terminal punctuation
 * parity, verbatim untranslated English copies, and leaked English phrases.
 */
export function auditDictionaries(
  translations: Record<string, Record<string, string>>
): DictionaryAuditReport {
  const report: DictionaryAuditReport = {
    missingKeys: [],
    extraKeys: [],
    emptyKeys: [],
    placeholderMismatches: [],
    malformedBraceKeys: [],
    punctuationMismatches: [],
    untranslatedCopyKeys: [],
    leakedEnglishPhraseKeys: [],
  };

  const enDict = translations.en ?? {};
  const enKeys = Object.keys(enDict).sort();
  const enKeySet = new Set(enKeys);
  const locales = Object.keys(translations);

  for (const locale of locales) {
    const dict = translations[locale] ?? {};

    for (const key of enKeys) {
      if (!Object.prototype.hasOwnProperty.call(dict, key)) {
        report.missingKeys.push({ locale, key });
        continue;
      }
      const val = dict[key];
      if (typeof val !== 'string' || val.trim().length === 0) {
        report.emptyKeys.push({ locale, key });
        continue;
      }

      if (hasMalformedBraces(val)) {
        report.malformedBraceKeys.push({ locale, key, value: val });
      }

      if (locale !== 'en') {
        const enVal = enDict[key];
        const expectedTokens = extractPlaceholders(enVal);
        const actualTokens = extractPlaceholders(val);
        if (
          expectedTokens.length !== actualTokens.length ||
          expectedTokens.some((tok, idx) => tok !== actualTokens[idx])
        ) {
          report.placeholderMismatches.push({
            locale,
            key,
            expected: expectedTokens,
            actual: actualTokens,
          });
        }

        const enPunct = getTerminalPunctuation(enVal);
        const locPunct = getTerminalPunctuation(val);
        if (enPunct !== locPunct) {
          report.punctuationMismatches.push({
            locale,
            key,
            enPunct,
            locPunct,
          });
        }

        if (val.trim() === enVal.trim() && !isAllowedIdenticalValue(enVal, locale)) {
          report.untranslatedCopyKeys.push({
            locale,
            key,
            value: val,
          });
        }

        const strippedForLeakCheck = val.replace(/\{[a-zA-Z0-9_]+\}/g, ' ');
        const leakedMatch = strippedForLeakCheck.match(LEAKED_ENGLISH_PHRASE_RE);
        if (leakedMatch) {
          report.leakedEnglishPhraseKeys.push({
            locale,
            key,
            value: val,
            matched: leakedMatch[0],
          });
        }
      }
    }

    for (const key of Object.keys(dict)) {
      if (!enKeySet.has(key)) {
        report.extraKeys.push({ locale, key });
      }
    }
  }

  return report;
}
