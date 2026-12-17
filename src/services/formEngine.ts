import {
  LineCapStyle,
  PDFArray,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFFont,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFTextField,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import type {
  DateStampFormat,
  FillSignStampKind,
  FormAutofillProfile,
  PdfFormFieldItem,
  VaultFontEntry,
} from '../types/pdf';
import {
  canPdfFontEncodeText,
  getPdfLibFontkit,
  hasNonWinAnsiChars,
  resolveVaultFontBytesById,
} from './fontVaultEngine';

const AUTOFILL_PROFILE_KEY = 'localpdf_autofill_profile_v1';

export const DEFAULT_AUTOFILL_PROFILE: FormAutofillProfile = {
  fullName: '',
  firstName: '',
  lastName: '',
  initials: '',
  email: '',
  phone: '',
  company: '',
  jobTitle: '',
  address: '',
  city: '',
  postalCode: '',
  country: '',
  taxId: '',
  dateFormat: 'iso',
};

function parseHexToPdfRgb(hex?: string) {
  const clean = (hex || '#0f172a').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return rgb(
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255
    );
  }
  return rgb(0.06, 0.09, 0.16);
}

function sanitizeWinAnsiFormText(input: string): string {
  const map: Record<string, string> = {
    ğ: 'g',
    Ğ: 'G',
    ş: 's',
    Ş: 'S',
    ı: 'i',
    İ: 'I',
    '“': '"',
    '”': '"',
    '‘': "'",
    '’': "'",
    '—': '-',
    '–': '-',
  };
  let out = '';
  for (const ch of input) {
    if (map[ch] !== undefined) {
      out += map[ch];
      continue;
    }
    const c = ch.charCodeAt(0);
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || ch === '\n') {
      out += ch;
    }
  }
  return out;
}

/**
 * Inspects a PDF for interactive AcroForm fields (`PDFTextField`, `PDFCheckBox`,
 * `PDFDropdown`, `PDFOptionList`, `PDFRadioGroup`) and resolves each widget's
 * page index and percentage coordinates.
 */
export async function inspectPdfFormFields(bytes: Uint8Array): Promise<PdfFormFieldItem[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  // Map both page PDFRef and widget Annot PDFRef -> pageIndex
  const pageRefToIdx = new Map<string, number>();
  const annotDictToPageIdx = new Map<unknown, number>();

  pages.forEach((p, idx) => {
    pageRefToIdx.set(p.ref.toString(), idx);
    const annots = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (annots) {
      for (let i = 0; i < annots.size(); i++) {
        const looked = annots.lookup(i);
        if (looked) annotDictToPageIdx.set(looked, idx);
      }
    }
  });

  let fields;
  try {
    fields = doc.getForm().getFields();
  } catch {
    return [];
  }

  const out: PdfFormFieldItem[] = [];

  for (const field of fields) {
    const name = field.getName();
    const readOnly = field.isReadOnly();
    const widgets = field.acroField.getWidgets();

    for (let wIdx = 0; wIdx < widgets.length; wIdx++) {
      const widget = widgets[wIdx];
      let pageIndex = 0;
      const pRef = widget.P();
      if (pRef instanceof PDFRef && pageRefToIdx.has(pRef.toString())) {
        pageIndex = pageRefToIdx.get(pRef.toString())!;
      } else if (annotDictToPageIdx.has(widget.dict)) {
        pageIndex = annotDictToPageIdx.get(widget.dict)!;
      }

      const page = pages[pageIndex];
      if (!page) continue;
      const { width: pageW, height: pageH } = page.getSize();
      const rect = widget.getRectangle();

      const xPercent = Math.max(0, Math.min(98, (rect.x / Math.max(1, pageW)) * 100));
      const widthPercent = Math.max(2, Math.min(100, (rect.width / Math.max(1, pageW)) * 100));
      const heightPercent = Math.max(1.5, Math.min(100, (rect.height / Math.max(1, pageH)) * 100));
      const yPercent = Math.max(
        0,
        Math.min(98, ((pageH - rect.y - rect.height) / Math.max(1, pageH)) * 100)
      );

      if (field instanceof PDFTextField) {
        out.push({
          id: `${name}::${wIdx}`,
          name,
          pageIndex,
          kind: 'text',
          isNewField: false,
          xPercent,
          yPercent,
          widthPercent,
          heightPercent,
          textValue: field.getText() ?? '',
          checked: false,
          options: [],
          multiline: field.isMultiline(),
          readOnly,
        });
      } else if (field instanceof PDFCheckBox) {
        out.push({
          id: `${name}::${wIdx}`,
          name,
          pageIndex,
          kind: 'checkbox',
          isNewField: false,
          xPercent,
          yPercent,
          widthPercent,
          heightPercent,
          textValue: '',
          checked: field.isChecked(),
          options: [],
          multiline: false,
          readOnly,
        });
      } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
        const opts = field.getOptions();
        const sel = field.getSelected()[0] ?? opts[0] ?? '';
        out.push({
          id: `${name}::${wIdx}`,
          name,
          pageIndex,
          kind: 'dropdown',
          isNewField: false,
          xPercent,
          yPercent,
          widthPercent,
          heightPercent,
          textValue: sel,
          checked: false,
          options: opts,
          multiline: false,
          readOnly,
        });
      } else if (field instanceof PDFRadioGroup) {
        const opts = field.getOptions();
        const sel = field.getSelected() ?? '';
        out.push({
          id: `${name}::${wIdx}`,
          name,
          pageIndex,
          kind: 'dropdown',
          isNewField: false,
          xPercent,
          yPercent,
          widthPercent,
          heightPercent,
          textValue: sel,
          checked: false,
          options: opts,
          multiline: false,
          readOnly,
        });
      }
    }
  }

  return out;
}

export interface FormFontEmbedOptions {
  customFontBytes?: Uint8Array | null;
  vaultFonts?: VaultFontEntry[];
  customFontId?: string | null;
  autoUnicodeFallback?: boolean;
}

/**
 * Writes updated form field values, newly added Form Builder fields, and geometry
 * adjustments back into the PDF — either preserving fillable AcroForms or flattening!
 * Supports true Unicode `.TTF`/`.OTF` embedding via `@pdf-lib/fontkit` so Turkish, German,
 * Cyrillic, Greek, Polish & currency characters are preserved losslessly without transliteration.
 */
export async function applyFormFieldsToPdf(
  sourceBytes: Uint8Array,
  items: PdfFormFieldItem[],
  flattenForm: boolean,
  fontOptions?: FormFontEmbedOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const form = doc.getForm();
  const stdFont = await doc.embedFont(StandardFonts.Helvetica);
  const stdFontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  // Resolve custom .TTF/.OTF font bytes if explicitly selected OR auto-needed for Unicode characters
  let customUnicodeFont: PDFFont | null = null;
  let customBytes: Uint8Array | null = fontOptions?.customFontBytes ?? null;

  if (!customBytes && fontOptions?.vaultFonts && fontOptions.vaultFonts.length > 0) {
    const anyUnicodeNeeded = items.some(
      (it) =>
        !it.isDeleted &&
        (hasNonWinAnsiChars(it.textValue || '') ||
          (it.options || []).some((o) => hasNonWinAnsiChars(o)))
    );
    const chosenId =
      fontOptions.customFontId ||
      (anyUnicodeNeeded && fontOptions.autoUnicodeFallback !== false
        ? fontOptions.vaultFonts[0]?.id
        : null);
    if (chosenId) {
      const resolved = await resolveVaultFontBytesById(chosenId, fontOptions.vaultFonts);
      if (resolved) customBytes = resolved.bytes;
    }
  }

  if (customBytes && customBytes.byteLength > 12) {
    try {
      const fontkit = await getPdfLibFontkit();
      doc.registerFontkit(fontkit);
      // Use subset=true when flattening for compact PDFs, and subset=false for fillable AcroForms
      // so external viewers (Acrobat / Chrome / Edge) can still type any Unicode letter later!
      customUnicodeFont = await doc.embedFont(customBytes, { subset: flattenForm });
    } catch {
      customUnicodeFont = null;
    }
  }

  const font: PDFFont = customUnicodeFont || stdFont;
  const fontBold: PDFFont = customUnicodeFont || stdFontBold;

  const prepareFormText = (raw: string, targetFont: PDFFont = font): string => {
    if (!raw) return '';
    if (customUnicodeFont && canPdfFontEncodeText(targetFont, raw)) {
      return raw;
    }
    return sanitizeWinAnsiFormText(raw);
  };

  const pages = doc.getPages();

  for (const item of items) {
    if (item.pageIndex < 0 || item.pageIndex >= pages.length) continue;
    const page = pages[item.pageIndex];
    const { width: pageW, height: pageH } = page.getSize();

    const w = Math.max(10, (item.widthPercent / 100) * pageW);
    const h = Math.max(10, (item.heightPercent / 100) * pageH);
    const x = (item.xPercent / 100) * pageW;
    const y = Math.max(0, pageH - (item.yPercent / 100) * pageH - h);

    if (item.isDeleted && !item.isNewField) {
      const existing = form.getFieldMaybe(item.name);
      if (existing) {
        form.removeField(existing);
      }
      continue;
    }
    if (item.isDeleted) continue;

    // Quick "Fill & Sign" Vector Stamps (works on BOTH flat & fillable PDFs!)
    if (item.kind === 'stamp') {
      const inkColor = parseHexToPdfRgb(item.stampColor);
      const preset: FillSignStampKind = item.stampPreset || 'text-callout';
      const strokeW = Math.max(1.8, Math.min(w, h) * 0.15);

      if (preset === 'check') {
        page.drawLine({
          start: { x: x + w * 0.15, y: y + h * 0.48 },
          end: { x: x + w * 0.41, y: y + h * 0.18 },
          thickness: strokeW,
          color: inkColor,
          lineCap: LineCapStyle.Round,
        });
        page.drawLine({
          start: { x: x + w * 0.41, y: y + h * 0.18 },
          end: { x: x + w * 0.87, y: y + h * 0.84 },
          thickness: strokeW,
          color: inkColor,
          lineCap: LineCapStyle.Round,
        });
      } else if (preset === 'cross') {
        page.drawLine({
          start: { x: x + w * 0.18, y: y + h * 0.18 },
          end: { x: x + w * 0.82, y: y + h * 0.82 },
          thickness: strokeW,
          color: inkColor,
          lineCap: LineCapStyle.Round,
        });
        page.drawLine({
          start: { x: x + w * 0.82, y: y + h * 0.18 },
          end: { x: x + w * 0.18, y: y + h * 0.82 },
          thickness: strokeW,
          color: inkColor,
          lineCap: LineCapStyle.Round,
        });
      } else if (preset === 'dot') {
        page.drawCircle({
          x: x + w * 0.5,
          y: y + h * 0.5,
          size: Math.max(3, Math.min(w, h) * 0.36),
          color: inkColor,
        });
      } else {
        const usedFont = preset === 'initials' ? fontBold : font;
        const cleanText = prepareFormText(item.textValue || '', usedFont);
        if (cleanText.trim()) {
          const fontSize = Math.max(8, Math.min(28, h * 0.62));
          const textY = y + Math.max(2, (h - fontSize * 0.78) * 0.5);
          page.drawText(cleanText, {
            x: x + 2,
            y: textY,
            size: fontSize,
            font: usedFont,
            color: inkColor,
          });
        }
      }
      continue;
    }

    if (item.isNewField) {
      let uniqueName = item.name.trim() || `field_${crypto.randomUUID().slice(0, 6)}`;
      while (form.getFieldMaybe(uniqueName)) {
        uniqueName = `${uniqueName}_${Math.floor(Math.random() * 900 + 100)}`;
      }

      if (item.kind === 'text') {
        const tf = form.createTextField(uniqueName);
        if (item.multiline) tf.enableMultiline();
        tf.setText(prepareFormText(item.textValue));
        tf.addToPage(page, {
          x,
          y,
          width: w,
          height: h,
          font,
          textColor: rgb(0.06, 0.09, 0.16),
          backgroundColor: rgb(0.97, 0.98, 1),
          borderColor: rgb(0.35, 0.52, 0.85),
          borderWidth: 1,
        });
      } else if (item.kind === 'checkbox') {
        const cb = form.createCheckBox(uniqueName);
        cb.addToPage(page, {
          x,
          y,
          width: w,
          height: h,
          textColor: rgb(0.1, 0.35, 0.85),
          backgroundColor: rgb(0.97, 0.98, 1),
          borderColor: rgb(0.35, 0.52, 0.85),
          borderWidth: 1,
        });
        if (item.checked) cb.check();
        else cb.uncheck();
      } else if (item.kind === 'dropdown') {
        const dd = form.createDropdown(uniqueName);
        const opts = item.options.length > 0 ? item.options : ['Option A', 'Option B'];
        dd.setOptions(opts.map((o) => prepareFormText(o)));
        if (item.textValue) dd.select(prepareFormText(item.textValue));
        dd.addToPage(page, {
          x,
          y,
          width: w,
          height: h,
          font,
          textColor: rgb(0.06, 0.09, 0.16),
          backgroundColor: rgb(0.97, 0.98, 1),
          borderColor: rgb(0.35, 0.52, 0.85),
          borderWidth: 1,
        });
      }
    } else {
      const existing = form.getFieldMaybe(item.name);
      if (!existing) continue;

      // Update widget geometry if moved/resized
      const widget = existing.acroField.getWidgets()[0];
      if (widget) {
        widget.setRectangle({ x, y, width: w, height: h });
      }

      if (existing instanceof PDFTextField) {
        existing.setText(prepareFormText(item.textValue));
      } else if (existing instanceof PDFCheckBox) {
        if (item.checked) existing.check();
        else existing.uncheck();
      } else if (existing instanceof PDFDropdown || existing instanceof PDFOptionList) {
        if (item.textValue) {
          const safeVal = prepareFormText(item.textValue);
          if (!existing.getOptions().includes(safeVal)) {
            existing.addOptions(safeVal);
          }
          existing.select(safeVal);
        }
      } else if (existing instanceof PDFRadioGroup) {
        if (item.textValue && existing.getOptions().includes(item.textValue)) {
          existing.select(item.textValue);
        }
      }
    }
  }

  if (form.getFields().length > 0) {
    form.updateFieldAppearances(font);
    if (flattenForm) {
      form.flatten();
    }
  }

  return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * Local Autofill Profile & Smart Multi-Language Field Matcher
 * ========================================================================== */
export function loadAutofillProfile(): FormAutofillProfile {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_AUTOFILL_PROFILE };
    const raw = localStorage.getItem(AUTOFILL_PROFILE_KEY);
    if (!raw) return { ...DEFAULT_AUTOFILL_PROFILE };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_AUTOFILL_PROFILE, ...(parsed || {}) };
  } catch {
    return { ...DEFAULT_AUTOFILL_PROFILE };
  }
}

export function saveAutofillProfile(profile: FormAutofillProfile): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTOFILL_PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function formatTodayForStamp(
  format: DateStampFormat = 'iso',
  now: Date = new Date()
): string {
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  if (format === 'us') return `${mm}/${dd}/${yyyy}`;
  if (format === 'eu') return `${dd}.${mm}.${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

export function deriveInitials(profile: FormAutofillProfile): string {
  if (profile.initials.trim()) return profile.initials.trim().toUpperCase().slice(0, 4);
  const src =
    profile.fullName.trim() || `${profile.firstName.trim()} ${profile.lastName.trim()}`.trim();
  if (!src) return 'AB';
  return src
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('');
}

function normalizeFormKey(key: string): string {
  return key
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function resolveProfileValueForFieldName(
  fieldName: string,
  profile: FormAutofillProfile,
  now: Date
): string | null {
  const norm = normalizeFormKey(fieldName);
  if (!norm) return null;

  const fullName =
    profile.fullName.trim() || `${profile.firstName.trim()} ${profile.lastName.trim()}`.trim();

  if (norm === 'fullname' || /(applicantname|signername|yourname|adsoyad)$/.test(norm)) {
    return fullName || null;
  }
  if (norm === 'fname' || norm === 'ad' || /(firstname|givenname|vorname|prenom|adiniz)$/.test(norm)) {
    return profile.firstName.trim() || fullName.split(/\s+/)[0] || null;
  }
  if (norm === 'lname' || /(lastname|surname|familyname|nachname|soyad|soyadiniz)$/.test(norm)) {
    const parts = fullName.split(/\s+/);
    return profile.lastName.trim() || (parts.length > 1 ? parts[parts.length - 1] : '') || null;
  }
  if (/(initial|initials|paraf)/.test(norm)) {
    return deriveInitials(profile);
  }
  if (/(email|eposta|mail)/.test(norm)) {
    return profile.email.trim() || null;
  }
  if (/(phone|mobile|tel|telephone|telefon|gsm|cep)/.test(norm)) {
    return profile.phone.trim() || null;
  }
  if (/(company|organization|employer|firma|sirket|businessname)/.test(norm)) {
    return profile.company.trim() || null;
  }
  if (/(jobtitle|position|role|occupation|unvan|title)/.test(norm) && !/subtitle/.test(norm)) {
    return profile.jobTitle.trim() || null;
  }
  if (/(postal|zipcode|zip|postcode|plz|postakodu)/.test(norm)) {
    return profile.postalCode.trim() || null;
  }
  if (/(city|town|stadt|sehir|ilce|ville)/.test(norm)) {
    return profile.city.trim() || null;
  }
  if (/(country|nation|land|ulke|pays)/.test(norm)) {
    return profile.country.trim() || null;
  }
  if (/(address|street|strasse|adres|sokak)/.test(norm)) {
    return profile.address.trim() || null;
  }
  if (/(taxid|vat|ein|ssn|tin|vkn|tckn|steuernummer)/.test(norm)) {
    return profile.taxId.trim() || null;
  }
  if (/(date|datum|tarih|signedon|today)/.test(norm)) {
    return formatTodayForStamp(profile.dateFormat, now);
  }
  if (/(fullname|applicantname|signername|yourname|ads?oyad|name)$/.test(norm)) {
    return fullName || null;
  }
  return null;
}

export function autofillFormFieldsFromProfile(
  fields: PdfFormFieldItem[],
  profile: FormAutofillProfile,
  now: Date = new Date()
): { nextFields: PdfFormFieldItem[]; filledCount: number } {
  let filledCount = 0;
  const nextFields = fields.map((f) => {
    if (f.isDeleted || f.readOnly) return f;
    if (f.kind !== 'text' && !(f.kind === 'stamp' && (f.stampPreset === 'text-callout' || f.stampPreset === 'date' || f.stampPreset === 'initials'))) {
      return f;
    }
    const candidate = resolveProfileValueForFieldName(f.name, profile, now);
    if (candidate && candidate.trim()) {
      filledCount++;
      return { ...f, textValue: candidate };
    }
    return f;
  });
  return { nextFields, filledCount };
}

/* ============================================================================
 * Form Data JSON Export / Import
 * ========================================================================== */
function parseTruthyCheckboxValue(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val ?? '')
    .trim()
    .toLowerCase();
  return ['true', 'yes', 'y', '1', 'x', 'on', 'checked', 'evet', 'ja', 'oui'].includes(s);
}

export function exportFormFieldsToJson(
  fields: PdfFormFieldItem[],
  sourceFileName = 'document.pdf'
): string {
  const dataMap: Record<string, string | boolean> = {};
  for (const f of fields) {
    if (f.isDeleted) continue;
    if (f.kind === 'stamp' && f.stampPreset !== 'text-callout' && f.stampPreset !== 'date' && f.stampPreset !== 'initials') {
      continue;
    }
    if (f.kind === 'checkbox') {
      dataMap[f.name] = f.checked;
    } else {
      dataMap[f.name] = f.textValue;
    }
  }
  return JSON.stringify(
    {
      schema: 'localpdf-form-data-v1',
      sourceFile: sourceFileName,
      exportedAt: new Date().toISOString(),
      fields: dataMap,
    },
    null,
    2
  );
}

export function importFormFieldsFromJson(
  fields: PdfFormFieldItem[],
  jsonText: string
): { nextFields: PdfFormFieldItem[]; matchedCount: number; totalKeys: number } {
  const parsed = JSON.parse(jsonText);
  const rawRecord: Record<string, unknown> =
    parsed && typeof parsed === 'object' && parsed.fields && typeof parsed.fields === 'object'
      ? parsed.fields
      : parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed
        : {};

  const entries = Object.entries(rawRecord);
  const exactMap = new Map<string, unknown>();
  const normMap = new Map<string, unknown>();
  for (const [k, v] of entries) {
    exactMap.set(k, v);
    normMap.set(normalizeFormKey(k), v);
  }

  let matchedCount = 0;
  const nextFields = fields.map((f) => {
    if (f.isDeleted || f.readOnly) return f;
    let rawVal: unknown;
    let hasMatch = false;
    if (exactMap.has(f.name)) {
      rawVal = exactMap.get(f.name);
      hasMatch = true;
    } else {
      const nk = normalizeFormKey(f.name);
      if (normMap.has(nk)) {
        rawVal = normMap.get(nk);
        hasMatch = true;
      }
    }
    if (!hasMatch) return f;
    matchedCount++;

    if (f.kind === 'checkbox') {
      return { ...f, checked: parseTruthyCheckboxValue(rawVal) };
    }
    const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal);
    if (f.kind === 'dropdown' && strVal && !f.options.includes(strVal)) {
      return { ...f, options: [...f.options, strVal], textValue: strVal };
    }
    return { ...f, textValue: strVal };
  });

  return { nextFields, matchedCount, totalKeys: entries.length };
}

/* ============================================================================
 * Form CSV Template Generator, RFC-4180 Parser & Batch Mail-Merge Fill -> .ZIP
 * ========================================================================== */
function csvEscapeCell(val: string): string {
  if (/[",\r\n;]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function generateFormCsvTemplate(fields: PdfFormFieldItem[]): string {
  const active = fields.filter(
    (f) =>
      !f.isDeleted &&
      (f.kind !== 'stamp' ||
        f.stampPreset === 'text-callout' ||
        f.stampPreset === 'date' ||
        f.stampPreset === 'initials')
  );
  const seen = new Set<string>();
  const ordered: PdfFormFieldItem[] = [];
  for (const f of active) {
    if (!seen.has(f.name)) {
      seen.add(f.name);
      ordered.push(f);
    }
  }
  const headers = ordered.map((f) => csvEscapeCell(f.name));
  const sampleRow = ordered.map((f) =>
    csvEscapeCell(f.kind === 'checkbox' ? (f.checked ? 'true' : 'false') : f.textValue || '')
  );
  return `\uFEFF${headers.join(',')}\r\n${sampleRow.join(',')}\r\n`;
}

export function parseFormBatchCsv(csvText: string): {
  delimiter: ',' | ';' | '\t';
  headers: string[];
  rows: Record<string, string>[];
} {
  const clean = csvText.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter: ',' | ';' | '\t' =
    tabCount > commaCount && tabCount > semiCount
      ? '\t'
      : semiCount > commaCount
        ? ';'
        : ',';

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) {
        matrix.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v.length > 0)) {
      matrix.push(row);
    }
  }

  if (matrix.length === 0) {
    return { delimiter, headers: [], rows: [] };
  }
  const headers = matrix[0].map((h, idx) => h || `Column_${idx + 1}`);
  const rows: Record<string, string>[] = [];
  for (let r = 1; r < matrix.length; r++) {
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rec[headers[c]] = matrix[r][c] ?? '';
    }
    rows.push(rec);
  }
  return { delimiter, headers, rows };
}

export function applyRowRecordToFormFields(
  baseFields: PdfFormFieldItem[],
  row: Record<string, string>
): PdfFormFieldItem[] {
  const exactMap = new Map<string, string>();
  const normMap = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    exactMap.set(k, v);
    normMap.set(normalizeFormKey(k), v);
  }

  return baseFields.map((f) => {
    if (f.isDeleted || f.readOnly) return { ...f };
    let val: string | undefined;
    if (exactMap.has(f.name)) {
      val = exactMap.get(f.name);
    } else {
      const nk = normalizeFormKey(f.name);
      if (normMap.has(nk)) val = normMap.get(nk);
    }
    if (val === undefined) return { ...f };

    if (f.kind === 'checkbox') {
      return { ...f, checked: parseTruthyCheckboxValue(val) };
    }
    if (f.kind === 'dropdown' && val && !f.options.includes(val)) {
      return { ...f, options: [...f.options, val], textValue: val };
    }
    return { ...f, textValue: val };
  });
}

/* Lightweight Zero-Dep PKZIP Store Builder (avoids coupling formEngine to OCR chunks) */
const FORM_ZIP_CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function formZipCrc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = FORM_ZIP_CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildFormZipStore(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const crc = formZipCrc32(file.bytes);
    const sz = file.bytes.byteLength;

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, sz, true);
    lv.setUint32(22, sz, true);
    lv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, sz, true);
    cv.setUint32(24, sz, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    locals.push(lh, file.bytes);
    centrals.push(ch);
    offset += lh.byteLength + sz;
  }

  const centralSize = centrals.reduce((acc, b) => acc + b.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + 22;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of [...locals, ...centrals, eocd]) {
    out.set(part, pos);
    pos += part.byteLength;
  }
  return out;
}

export async function batchFillPdfFromCsvRows(
  sourceBytes: Uint8Array,
  baseFields: PdfFormFieldItem[],
  rows: Record<string, string>[],
  options: {
    baseFileName: string;
    filenameColumn?: string;
    flatten: boolean;
    fontOptions?: FormFontEmbedOptions;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{ zipBytes: Uint8Array; generatedCount: number; fileNames: string[] }> {
  const baseSlug =
    options.baseFileName
      .replace(/\.pdf$/i, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 42) || 'FilledForm';

  // Pre-resolve custom font bytes once across all N batch rows for high speed
  let resolvedFontOptions = options.fontOptions;
  if (
    resolvedFontOptions &&
    !resolvedFontOptions.customFontBytes &&
    resolvedFontOptions.customFontId &&
    resolvedFontOptions.vaultFonts
  ) {
    const resolved = await resolveVaultFontBytesById(
      resolvedFontOptions.customFontId,
      resolvedFontOptions.vaultFonts
    );
    if (resolved) {
      resolvedFontOptions = { ...resolvedFontOptions, customFontBytes: resolved.bytes };
    }
  }

  const usedNames = new Set<string>();
  const zipFiles: { name: string; bytes: Uint8Array }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowFields = applyRowRecordToFormFields(baseFields, row);
    const filledPdf = await applyFormFieldsToPdf(
      sourceBytes,
      rowFields,
      options.flatten,
      resolvedFontOptions
    );

    const rawLabel = options.filenameColumn ? row[options.filenameColumn] || '' : '';
    const safeLabel = rawLabel
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);

    const suffix = safeLabel || String(i + 1).padStart(3, '0');
    let candidate = `${baseSlug}_${suffix}.pdf`;
    let dup = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      candidate = `${baseSlug}_${suffix}_${dup++}.pdf`;
    }
    usedNames.add(candidate.toLowerCase());
    zipFiles.push({ name: candidate, bytes: filledPdf });
    options.onProgress?.(i + 1, rows.length);
  }

  const zipBytes = buildFormZipStore(zipFiles);
  return {
    zipBytes,
    generatedCount: zipFiles.length,
    fileNames: zipFiles.map((f) => f.name),
  };
}
