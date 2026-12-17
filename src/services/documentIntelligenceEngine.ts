import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { recognizePdfPageLocally } from './ocrEngine';
import { buildDeflatedZipArchive } from './batchEngine';

/* ============================================================================
 * Phase 18 — Local Document Intelligence & Structured Extraction (100% Offline)
 * 1. Multi-Locale Smart Invoice & Receipt Parser -> CSV / XLSX / Phase 21 JSON
 * 2. Offline Document Brief (TextRank Summary, Key Dates, Amounts & Obligations)
 * 3. Citation-Grounded "Ask Document" Q&A (Okapi BM25 + Intent Boosters)
 * ========================================================================== */

export interface ExtractedPageText {
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  lines: string[];
  fullText: string;
  usedOcr: boolean;
}

export async function extractDocumentPagesText(
  pdfProxy: PDFDocumentProxy,
  options?: {
    autoOcrScanned?: boolean;
    ocrLanguage?: string;
    maxPages?: number;
    onProgress?: (msg: string) => void;
  }
): Promise<ExtractedPageText[]> {
  const autoOcr = options?.autoOcrScanned ?? false;
  const ocrLang = options?.ocrLanguage || 'eng';
  const total = Math.min(pdfProxy.numPages, options?.maxPages ?? pdfProxy.numPages);
  const results: ExtractedPageText[] = [];

  for (let p = 0; p < total; p++) {
    options?.onProgress?.(`Reading page ${p + 1} of ${total}…`);
    const page = await pdfProxy.getPage(p + 1);
    const vp = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    interface Tok {
      str: string;
      x: number;
      y: number;
    }

    const tokens: Tok[] = [];
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
      tokens.push({ str: item.str.trim(), x: tx[4], y: tx[5] });
    }

    // Group visual tokens into coordinate-ordered lines
    tokens.sort((a, b) => (Math.abs(a.y - b.y) <= 4.5 ? a.x - b.x : a.y - b.y));
    const grouped: Tok[][] = [];
    for (const t of tokens) {
      const last = grouped[grouped.length - 1];
      if (last && Math.abs(last[0].y - t.y) <= 4.5) {
        last.push(t);
      } else {
        grouped.push([t]);
      }
    }

    let lines = grouped
      .map((row) =>
        row
          .sort((a, b) => a.x - b.x)
          .map((t) => t.str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .filter(Boolean);

    let fullText = lines.join('\n');
    let usedOcr = false;

    if (autoOcr && fullText.replace(/\s+/g, '').length < 25) {
      options?.onProgress?.(`Running local WASM OCR on scanned page ${p + 1}…`);
      try {
        const ocr = await recognizePdfPageLocally(pdfProxy, p, {
          language: ocrLang,
          enhanceScanContrast: true,
        });
        lines = ocr.lines.map((l) => l.text.trim()).filter(Boolean);
        fullText = lines.join('\n');
        usedOcr = true;
      } catch {
        // leave empty if OCR fails
      }
    }

    results.push({
      pageIndex: p,
      pageNumber: p + 1,
      lines,
      fullText,
      usedOcr,
    });
  }

  return results;
}

/* ============================================================================
 * 1. SMART INVOICE & RECEIPT PARSER (EN / DE / TR / FR / ES)
 * ========================================================================== */
export interface ParsedInvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxPercent: number;
  lineTotal: number;
}

export interface ParsedInvoiceRecord {
  sourceFileName: string;
  vendorName: string;
  customerName: string;
  taxId: string;
  iban: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  withholdingAmount: number;
  grandTotal: number;
  lineItems: ParsedInvoiceLineItem[];
  confidenceScore: number; // 0..100
  notes: string;
}

/**
 * Parses international money strings cleanly:
 * - "1,234.56" -> 1234.56
 * - "1.234,56" -> 1234.56
 * - "1 234,56" -> 1234.56
 * - "450,00"   -> 450
 */
export function parseLocalizedMoney(raw: string): number | null {
  const cleaned = raw
    .replace(/[^\d.,\-]/g, '')
    .replace(/(?!^)-/g, '')
    .trim();
  if (!cleaned || !/\d/.test(cleaned)) return null;

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');

  let normalized = cleaned;
  if (lastDot >= 0 && lastComma >= 0) {
    if (lastComma > lastDot) {
      // EU/TR format: 1.234,56
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US/UK format: 1,234.56
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastComma >= 0) {
    const afterComma = cleaned.length - lastComma - 1;
    if (afterComma === 1 || afterComma === 2) {
      normalized = cleaned.replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastDot >= 0) {
    const afterDot = cleaned.length - lastDot - 1;
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount > 1 && afterDot === 3) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const val = parseFloat(normalized);
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
}

function detectCurrency(text: string): string {
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/₺|\bTRY\b|\bTL\b/i.test(text)) return 'TRY';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/\bCHF\b/i.test(text)) return 'CHF';
  if (/\bCAD\b|\bC\$/i.test(text)) return 'CAD';
  if (/\$|\bUSD\b/i.test(text)) return 'USD';
  return 'USD';
}

function extractMoneyValuesFromLine(line: string): number[] {
  const matches = line.match(/(?:[$€£₺]\s*)?-?\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{2})\b|(?:[$€£₺]\s*)-?\d+(?:[.,]\d{1,2})?/g) || [];
  const nums: number[] = [];
  for (const m of matches) {
    // Ignore date-like fragments e.g. 2026.11 or 12.05.2026
    if (/^\d{1,2}[./]\d{1,2}[./]\d{2,4}$/.test(m.trim())) continue;
    const v = parseLocalizedMoney(m);
    if (v !== null && Math.abs(v) < 1e9) nums.push(v);
  }
  return nums;
}

const DATE_PATTERN =
  /\b(\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}[-./]\d{1,2}[-./]\d{2,4}|\d{1,2}\.?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?|Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık|Januar|Februar|März|Mai|Juni|Juli|Oktober|Dezember)\.?\s+\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4})\b/i;

export function parseInvoiceOrReceiptFromPages(
  pages: ExtractedPageText[],
  fileName: string
): ParsedInvoiceRecord {
  const allLines = pages.flatMap((p) => p.lines);
  const fullText = allLines.join('\n');
  const currency = detectCurrency(fullText);

  // 1. Vendor Name (prefer top lines with company legal suffix or prominent header)
  let vendorName = '';
  const legalSuffixRe =
    /\b(GmbH|AG|KG|OHG|UG|LLC|Inc\.?|Corp\.?|Ltd\.?|PLC|S\.A\.S\.?|SARL|B\.V\.|A\.Ş\.|Ltd\.?\s*Şti\.?|Tic\.?)\b/i;
  const headerSlice = allLines.slice(0, 14);
  for (const ln of headerSlice) {
    if (legalSuffixRe.test(ln) && ln.length <= 85 && !/bill\s*to|ship\s*to|customer|sayın|kunde/i.test(ln)) {
      vendorName = ln.replace(/^(from|vendor|seller|supplier)\s*[:\-]\s*/i, '').trim();
      break;
    }
  }
  if (!vendorName) {
    for (const ln of headerSlice) {
      if (
        ln.length >= 3 &&
        ln.length <= 68 &&
        !/^(invoice|receipt|tax\s*invoice|fatura|rechnung|facture|page\s+\d+|date|total)/i.test(ln) &&
        !/^\d+$/.test(ln)
      ) {
        vendorName = ln;
        break;
      }
    }
  }

  // 2. Customer / Bill-To Name
  let customerName = '';
  for (let i = 0; i < allLines.length; i++) {
    const ln = allLines[i];
    const billToMatch = ln.match(
      /^(?:bill\s*to|billed\s*to|sold\s*to|customer|client|sayın|müşteri|alıcı|rechnungsempfänger|kunde|destinataire)\s*[:\-]?\s*(.*)$/i
    );
    if (billToMatch) {
      customerName = (billToMatch[1] || allLines[i + 1] || '').trim();
      if (customerName) break;
    }
  }

  // 3. Invoice / Receipt Number
  let invoiceNumber = '';
  const invNoMatch = fullText.match(
    /(?:invoice\s*(?:no\.?|number|#)|receipt\s*(?:no\.?|#)|fatura\s*(?:no\.?|numarası)|rechnungs?-?(?:nr\.?|nummer)|facture\s*n[°o]\.?|belge\s*no\.?)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-/_.]{2,28})/i
  );
  if (invNoMatch) invoiceNumber = invNoMatch[1].trim();

  // 4. Tax ID / VAT / VKN / USt-IdNr / EIN / SIRET
  let taxId = '';
  const taxIdMatch = fullText.match(
    /(?:VKN|TCKN|Vergi\s*(?:No|Kimlik\s*No)|USt-?IdNr\.?|Steuernummer|VAT\s*(?:ID|No\.?|Reg\.?)|Tax\s*ID|EIN|SIRET)\s*[:#\-]?\s*([A-Z]{0,2}\s*[0-9][0-9\s\-/.]{6,18})/i
  );
  if (taxIdMatch) taxId = taxIdMatch[1].replace(/\s+/g, ' ').trim();

  // 5. IBAN
  let iban = '';
  const ibanMatch = fullText.match(/\b([A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?)\b/);
  if (ibanMatch && ibanMatch[1].replace(/\s+/g, '').length >= 15) {
    iban = ibanMatch[1].replace(/\s+/g, ' ').trim();
  }

  // 6. Invoice Date & Due Date
  let invoiceDate = '';
  let dueDate = '';
  for (const ln of allLines) {
    if (!dueDate && /(?:due\s*date|payment\s*due|vade\s*tarihi|fällig\s*am|zahlungsziel|échéance)/i.test(ln)) {
      const dm = ln.match(DATE_PATTERN);
      if (dm) dueDate = dm[1];
    } else if (!invoiceDate && /(?:invoice\s*date|date|fatura\s*tarihi|tarih|rechnungsdatum|datum)/i.test(ln)) {
      const dm = ln.match(DATE_PATTERN);
      if (dm) invoiceDate = dm[1];
    }
  }
  if (!invoiceDate) {
    const anyDate = fullText.match(DATE_PATTERN);
    if (anyDate) invoiceDate = anyDate[1];
  }

  // 7. Financial Totals (Subtotal / Net, Tax / VAT / KDV / MwSt, Withholding / Stopaj, Grand Total)
  let subtotal = 0;
  let taxAmount = 0;
  let taxRatePercent = 0;
  let withholdingAmount = 0;
  let grandTotal = 0;

  for (const ln of allLines) {
    const nums = extractMoneyValuesFromLine(ln);
    if (nums.length === 0) continue;
    const lastNum = nums[nums.length - 1];

    if (
      /(?:grand\s*total|total\s*due|balance\s*due|amount\s*due|net\s*payable|genel\s*toplam|ödenecek\s*tutar|gesamtbetrag|rechnungsbetrag|total\s*ttc|montant\s*total|\btotal\b)/i.test(
        ln
      ) &&
      !/sub-?total|ara\s*toplam|zwischensumme|netto|before\s*tax/i.test(ln)
    ) {
      if (lastNum >= grandTotal) grandTotal = lastNum;
    } else if (/(?:sub-?total|ara\s*toplam|zwischensumme|net\s*amount|nettobetrag|mal\s*hizmet\s*toplam|total\s*ht)/i.test(ln)) {
      subtotal = lastNum;
    } else if (/(?:stopaj|withholding|tevkifat)/i.test(ln)) {
      withholdingAmount = Math.abs(lastNum);
    } else if (/(?:vat|tax|kdv|mwst|ust|tva|gst|hst|sales\s*tax)/i.test(ln)) {
      const pctMatch = ln.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*%/);
      if (pctMatch) {
        const pct = parseFloat(pctMatch[1].replace(',', '.'));
        if (Number.isFinite(pct) && pct <= 45) taxRatePercent = pct;
      }
      taxAmount = Math.abs(lastNum);
    }
  }

  // Cross-verify & infer missing math fields cleanly
  if (grandTotal === 0 && subtotal > 0) {
    grandTotal = Math.round((subtotal + taxAmount - withholdingAmount) * 100) / 100;
  }
  if (subtotal === 0 && grandTotal > 0 && taxAmount > 0) {
    subtotal = Math.round((grandTotal - taxAmount + withholdingAmount) * 100) / 100;
  }
  if (taxRatePercent === 0 && subtotal > 0 && taxAmount > 0) {
    const est = (taxAmount / subtotal) * 100;
    if (est > 0.5 && est < 40) taxRatePercent = Math.round(est * 10) / 10;
  }

  // 8. Line-Item Table Extractor
  const lineItems: ParsedInvoiceLineItem[] = [];
  const skipLineRe =
    /(?:sub-?total|grand\s*total|total\s*due|balance\s*due|amount\s*due|genel\s*toplam|ara\s*toplam|gesamtbetrag|zwischensumme|\bvat\b|\bkdv\b|\bmwSt\b|sales\s*tax|stopaj|tevkifat|iban|bic|swift|invoice\s*(?:no|number|date)|due\s*date|rechnungs(?:datum|nummer|nr)|f[äa]llig|zahlungsziel|fatura\s*(?:tarihi|no)|vade\s*tarihi|date\s*de\s*facture|[ée]ch[ée]ance|ust-?id|steuernummer|\bvkn\b|\btckn\b|tax\s*id|page\s+\d+)/i;

  for (const ln of allLines) {
    if (skipLineRe.test(ln) || ln.length < 6) continue;
    // Strip date tokens before scanning for monetary line-item numbers so DD.MM.YYYY never parses as money
    const lineWithoutDates = ln
      .replace(/\b\d{4}[-./]\d{1,2}[-./]\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}[-./]\d{1,2}[-./]\d{2,4}\b/g, ' ');
    const nums = extractMoneyValuesFromLine(lineWithoutDates);
    if (nums.length === 0) continue;

    // Must have descriptive words before the numeric columns
    const descCandidate = ln
      .replace(/(?:[$€£₺]\s*)?-?\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{2})\b/g, '')
      .replace(/\b\d+(?:[.,]\d+)?\s*%\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (descCandidate.length < 3 || !/[a-zA-Zçğıöşüäößéèêà]{3,}/i.test(descCandidate)) continue;

    const lineTotal = nums[nums.length - 1];
    if (lineTotal <= 0 || (grandTotal > 0 && lineTotal > grandTotal * 1.05)) continue;

    let quantity = 1;
    let unitPrice = lineTotal;
    if (nums.length >= 2) {
      unitPrice = nums[nums.length - 2];
      if (unitPrice > 0) {
        const estQty = lineTotal / unitPrice;
        if (estQty >= 0.5 && estQty <= 1000 && Math.abs(estQty - Math.round(estQty * 100) / 100) < 0.05) {
          quantity = Math.round(estQty * 100) / 100;
        }
      }
    } else {
      const qtyMatch = ln.match(/\b(\d{1,4})\s*(?:x|pcs|hrs|hours|adet|stk|units?)\b/i);
      if (qtyMatch) {
        quantity = Math.max(1, parseInt(qtyMatch[1], 10));
        unitPrice = Math.round((lineTotal / quantity) * 100) / 100;
      }
    }

    lineItems.push({
      id: crypto.randomUUID(),
      description: descCandidate.slice(0, 90),
      quantity,
      unitPrice,
      taxPercent: taxRatePercent,
      lineTotal,
    });
  }

  // Fallback: if grandTotal still 0 but line items exist, sum them
  if (grandTotal === 0 && lineItems.length > 0) {
    const sum = lineItems.reduce((acc, it) => acc + it.lineTotal, 0);
    subtotal = Math.round(sum * 100) / 100;
    grandTotal = Math.round((subtotal + taxAmount - withholdingAmount) * 100) / 100;
  }

  let conf = 20;
  if (vendorName) conf += 15;
  if (invoiceNumber) conf += 15;
  if (invoiceDate) conf += 15;
  if (grandTotal > 0) conf += 20;
  if (taxAmount > 0 || taxId || iban) conf += 10;
  if (lineItems.length > 0) conf += 5;

  return {
    sourceFileName: fileName,
    vendorName,
    customerName,
    taxId,
    iban,
    invoiceNumber,
    invoiceDate,
    dueDate,
    currency,
    subtotal,
    taxRatePercent,
    taxAmount,
    withholdingAmount,
    grandTotal,
    lineItems: lineItems.slice(0, 60),
    confidenceScore: Math.min(100, conf),
    notes: pages.some((p) => p.usedOcr) ? 'Extracted via local WASM OCR' : 'Extracted from digital PDF text',
  };
}

function escapeCsvCell(val: string | number, delim: string): string {
  const s = String(val ?? '');
  if (s.includes(delim) || /["\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportParsedInvoiceCsvBytes(
  rec: ParsedInvoiceRecord,
  delimiter: ',' | ';' = ','
): Uint8Array {
  const lines: string[] = [];
  const row = (cells: (string | number)[]) => cells.map((c) => escapeCsvCell(c, delimiter)).join(delimiter);

  lines.push(row(['Field', 'Value']));
  lines.push(row(['Source File', rec.sourceFileName]));
  lines.push(row(['Vendor / Issuer', rec.vendorName]));
  lines.push(row(['Customer / Bill To', rec.customerName]));
  lines.push(row(['Tax ID / VAT / VKN', rec.taxId]));
  lines.push(row(['IBAN', rec.iban]));
  lines.push(row(['Invoice Number', rec.invoiceNumber]));
  lines.push(row(['Invoice Date', rec.invoiceDate]));
  lines.push(row(['Due Date', rec.dueDate]));
  lines.push(row(['Currency', rec.currency]));
  lines.push(row(['Subtotal (Net)', rec.subtotal]));
  lines.push(row(['Tax Rate (%)', rec.taxRatePercent]));
  lines.push(row(['Tax Amount', rec.taxAmount]));
  lines.push(row(['Withholding / Stopaj', rec.withholdingAmount]));
  lines.push(row(['Grand Total', rec.grandTotal]));
  lines.push('');
  lines.push(row(['#', 'Description', 'Qty', 'Unit Price', 'Tax %', 'Line Total']));
  rec.lineItems.forEach((it, idx) => {
    lines.push(row([idx + 1, it.description, it.quantity, it.unitPrice, it.taxPercent, it.lineTotal]));
  });

  const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
  const body = new TextEncoder().encode(lines.join('\r\n'));
  const out = new Uint8Array(bom.byteLength + body.byteLength);
  out.set(bom, 0);
  out.set(body, bom.byteLength);
  return out;
}

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(c: number): string {
  let n = c + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function buildSheetXml(rows: (string | number)[][]): string {
  const xmlRows = rows
    .map((r, rIdx) => {
      const cells = r
        .map((v, cIdx) => {
          const ref = `${colLetter(cIdx)}${rIdx + 1}`;
          if (typeof v === 'number' && Number.isFinite(v)) {
            return `<c r="${ref}"><v>${v}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escXml(String(v ?? ''))}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cells}</row>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${xmlRows}</sheetData></worksheet>`;
}

export async function exportParsedInvoiceXlsxBytes(rec: ParsedInvoiceRecord): Promise<Uint8Array> {
  const utf8 = (s: string) => new TextEncoder().encode(s);

  const summaryRows: (string | number)[][] = [
    ['Invoice Field', 'Extracted Value'],
    ['Source File', rec.sourceFileName],
    ['Vendor / Issuer', rec.vendorName],
    ['Customer / Bill To', rec.customerName],
    ['Tax ID / VAT / VKN', rec.taxId],
    ['IBAN', rec.iban],
    ['Invoice Number', rec.invoiceNumber],
    ['Invoice Date', rec.invoiceDate],
    ['Due Date', rec.dueDate],
    ['Currency', rec.currency],
    ['Subtotal (Net)', rec.subtotal],
    ['Tax Rate (%)', rec.taxRatePercent],
    ['Tax Amount', rec.taxAmount],
    ['Withholding / Stopaj', rec.withholdingAmount],
    ['Grand Total', rec.grandTotal],
  ];

  const itemsRows: (string | number)[][] = [
    ['#', 'Description', 'Quantity', 'Unit Price', 'Tax %', 'Line Total'],
    ...rec.lineItems.map((it, idx) => [
      idx + 1,
      it.description,
      it.quantity,
      it.unitPrice,
      it.taxPercent,
      it.lineTotal,
    ]),
  ];

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Invoice Summary" sheetId="1" r:id="rId1"/>
    <sheet name="Line Items" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>`;

  return buildDeflatedZipArchive([
    { name: '[Content_Types].xml', bytes: utf8(contentTypes) },
    { name: '_rels/.rels', bytes: utf8(rootRels) },
    { name: 'xl/workbook.xml', bytes: utf8(workbook) },
    { name: 'xl/_rels/workbook.xml.rels', bytes: utf8(wbRels) },
    { name: 'xl/worksheets/sheet1.xml', bytes: utf8(buildSheetXml(summaryRows)) },
    { name: 'xl/worksheets/sheet2.xml', bytes: utf8(buildSheetXml(itemsRows)) },
  ]);
}

/* ============================================================================
 * 2. OFFLINE DOCUMENT BRIEF (TEXTRANK + KEY DATES / AMOUNTS / OBLIGATIONS)
 * ========================================================================== */
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were', 'have', 'has', 'had',
  'will', 'shall', 'not', 'but', 'you', 'your', 'our', 'their', 'they', 'its', 'into', 'upon', 'under',
  'any', 'all', 'each', 'other', 'such', 'which', 'who', 'whom', 'where', 'when', 'what', 'how', 'can',
  'may', 'more', 'than', 'also', 'been', 'being', 'about', 'between', 'through', 'during', 'before',
  'after', 'above', 'below', 'here', 'there', 'only', 'both', 'same', 'then', 'once', 'page',
  // DE / TR / FR common glue words
  'der', 'die', 'das', 'und', 'für', 'mit', 'von', 'auf', 'ist', 'sind', 'ein', 'eine', 'einer', 'dem',
  'den', 'des', 'nicht', 'auch', 'als', 'bei', 'nach', 'oder', 'wird', 'werden', 'durch',
  'bir', 've', 'ile', 'için', 'bu', 'olan', 'olarak', 'daha', 'gibi', 'veya', 'tarafından', 'ancak',
  'les', 'des', 'une', 'pour', 'dans', 'par', 'sur', 'avec', 'est', 'sont', 'que', 'qui',
]);

export interface IndexedSentence {
  id: number;
  pageIndex: number;
  pageNumber: number;
  text: string;
  tokens: string[];
}

export function tokenizeForSearch(text: string): string[] {
  const matches = text.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || [];
  return matches.filter((w) => !STOP_WORDS.has(w) && w.length >= 2);
}

export function buildSentenceIndex(pages: ExtractedPageText[]): IndexedSentence[] {
  const sentences: IndexedSentence[] = [];
  let seq = 0;

  for (const p of pages) {
    const joined = p.lines
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!joined) continue;

    // Protect common abbreviations before splitting sentences
    const protectedText = joined.replace(
      /\b(Mr|Mrs|Ms|Dr|Prof|Inc|Ltd|Co|No|Fig|Art|Sec|vs|e\.g|i\.e|St|GmbH|Şti)\./gi,
      '$1<DOT>'
    );

    const rawParts = protectedText
      .split(/(?<=[.!?])\s+(?=[A-ZÇĞİÖŞÜÄÖ0-9"'(])|\s{2,}/)
      .map((s) => s.replace(/<DOT>/g, '.').trim())
      .filter((s) => s.length >= 18);

    // If a page has no punctuation splits (e.g. slide deck or invoice), fall back to lines
    const finalParts =
      rawParts.length > 0
        ? rawParts
        : p.lines.filter((l) => l.length >= 16);

    for (const part of finalParts) {
      const clipped = part.length > 420 ? part.slice(0, 420) + '…' : part;
      sentences.push({
        id: seq++,
        pageIndex: p.pageIndex,
        pageNumber: p.pageNumber,
        text: clipped,
        tokens: tokenizeForSearch(clipped),
      });
    }
  }

  return sentences;
}

export interface BriefCitationItem {
  pageIndex: number;
  pageNumber: number;
  text: string;
  tag?: string;
}

export interface DocumentBriefResult {
  wordCount: number;
  estimatedReadMinutes: number;
  pageCount: number;
  sentenceCount: number;
  summaryPoints: BriefCitationItem[];
  topKeywords: { word: string; count: number }[];
  keyDates: { date: string; context: string; pageIndex: number; pageNumber: number }[];
  keyAmounts: { amount: string; context: string; pageIndex: number; pageNumber: number }[];
  obligations: BriefCitationItem[];
  contacts: string[];
}

export function generateOfflineDocumentBrief(pages: ExtractedPageText[]): DocumentBriefResult {
  const sentences = buildSentenceIndex(pages);
  const fullText = pages.map((p) => p.fullText).join('\n');
  const allWords = fullText.match(/[\p{L}\p{N}]+/gu) || [];
  const wordCount = allWords.length;
  const estimatedReadMinutes = Math.max(1, Math.round(wordCount / 220));

  // 1. Corpus TF-IDF & Top Keywords
  const df = new Map<string, number>();
  const tfGlobal = new Map<string, number>();
  for (const s of sentences) {
    const uniq = new Set(s.tokens);
    for (const t of uniq) df.set(t, (df.get(t) || 0) + 1);
    for (const t of s.tokens) {
      if (!/^\d+$/.test(t) && t.length >= 3) {
        tfGlobal.set(t, (tfGlobal.get(t) || 0) + 1);
      }
    }
  }
  const N = Math.max(1, sentences.length);
  const idf = (term: string) => Math.log(1 + (N - (df.get(term) || 0) + 0.5) / ((df.get(term) || 0) + 0.5));

  const topKeywords = Array.from(tfGlobal.entries())
    .map(([word, count]) => ({ word, count, score: count * (0.4 + idf(word)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ word, count }) => ({ word, count }));

  // 2. Extractive TextRank Executive Summary (capped to 140 best-length candidate sentences for <25ms speed)
  const candidates = sentences
    .filter((s) => s.tokens.length >= 5 && s.tokens.length <= 65)
    .slice(0, 140);

  let summaryPoints: BriefCitationItem[] = [];
  if (candidates.length > 0) {
    const vecs = candidates.map((s) => {
      const m = new Map<string, number>();
      let normSq = 0;
      for (const tok of s.tokens) {
        const w = (m.get(tok) || 0) + idf(tok);
        m.set(tok, w);
      }
      for (const w of m.values()) normSq += w * w;
      return { map: m, norm: Math.sqrt(normSq) || 1 };
    });

    const M = candidates.length;
    const sim: number[][] = Array.from({ length: M }, () => new Array(M).fill(0));
    const rowSum = new Float64Array(M);

    for (let i = 0; i < M; i++) {
      for (let j = i + 1; j < M; j++) {
        let dot = 0;
        for (const [term, w] of vecs[i].map) {
          const wj = vecs[j].map.get(term);
          if (wj) dot += w * wj;
        }
        const cos = dot / (vecs[i].norm * vecs[j].norm);
        if (cos > 0.04) {
          sim[i][j] = cos;
          sim[j][i] = cos;
          rowSum[i] += cos;
          rowSum[j] += cos;
        }
      }
    }

    let scores = new Float64Array(M).fill(1 / M);
    const d = 0.85;
    for (let iter = 0; iter < 18; iter++) {
      const next = new Float64Array(M);
      for (let i = 0; i < M; i++) {
        let acc = 0;
        for (let j = 0; j < M; j++) {
          if (sim[j][i] > 0 && rowSum[j] > 0) {
            acc += (sim[j][i] / rowSum[j]) * scores[j];
          }
        }
        next[i] = (1 - d) / M + d * acc;
      }
      scores = next;
    }

    // Light lead-position bonus (opening sentences often state document purpose)
    const rankedIdx = Array.from({ length: M }, (_, i) => i).sort((a, b) => {
      const sa = scores[a] * (a < 3 ? 1.15 : 1);
      const sb = scores[b] * (b < 3 ? 1.15 : 1);
      return sb - sa;
    });

    // MMR diversity filter so summary points don't repeat the same sentence twice
    const picked: number[] = [];
    for (const idx of rankedIdx) {
      if (picked.length >= 6) break;
      const tooSimilar = picked.some((p) => sim[idx][p] > 0.58);
      if (!tooSimilar) picked.push(idx);
    }

    picked.sort((a, b) => a - b); // Keep chronological document order
    summaryPoints = picked.map((idx) => ({
      pageIndex: candidates[idx].pageIndex,
      pageNumber: candidates[idx].pageNumber,
      text: candidates[idx].text,
    }));
  }

  // 3. Key Dates, Amounts, Obligations & Contacts
  const keyDates: DocumentBriefResult['keyDates'] = [];
  const keyAmounts: DocumentBriefResult['keyAmounts'] = [];
  const obligations: BriefCitationItem[] = [];
  const seenDates = new Set<string>();
  const seenAmounts = new Set<string>();

  const moneyRe =
    /(?:[$€£₺]\s?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?|\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})\s?(?:USD|EUR|TRY|TL|GBP|CHF|CAD)\b)/gi;

  const obligationRules: { tag: string; re: RegExp }[] = [
    { tag: 'Payment', re: /\b(payment|invoice|fee|payable|net\s+\d+|due\s+within|ödeme|zahlung|fällig)\b/i },
    { tag: 'Termination', re: /\b(terminat\w*|cancel\w*|notice\s+period|fesih|kündigung)\b/i },
    { tag: 'Confidentiality', re: /\b(confidential\w*|non-?disclosure|nda|gizlilik|vertraulich)\b/i },
    { tag: 'Liability / Warranty', re: /\b(liabilit\w*|indemnif\w*|warrant\w*|penalty|sorumluluk|haftung)\b/i },
    { tag: 'Obligation', re: /\b(shall|must|agrees?\s+to|obligat\w*|required\s+to|yükümlü|verpflichtet)\b/i },
  ];

  for (const s of sentences) {
    const dm = s.text.match(DATE_PATTERN);
    if (dm && keyDates.length < 18) {
      const key = `${s.pageNumber}:${dm[1]}`;
      if (!seenDates.has(key)) {
        seenDates.add(key);
        keyDates.push({
          date: dm[1],
          context: s.text.slice(0, 150),
          pageIndex: s.pageIndex,
          pageNumber: s.pageNumber,
        });
      }
    }

    const ams = s.text.match(moneyRe);
    if (ams && keyAmounts.length < 18) {
      for (const a of ams) {
        const key = `${s.pageNumber}:${a.trim()}`;
        if (!seenAmounts.has(key) && keyAmounts.length < 18) {
          seenAmounts.add(key);
          keyAmounts.push({
            amount: a.trim(),
            context: s.text.slice(0, 150),
            pageIndex: s.pageIndex,
            pageNumber: s.pageNumber,
          });
        }
      }
    }

    if (obligations.length < 18) {
      for (const rule of obligationRules) {
        if (rule.re.test(s.text)) {
          obligations.push({
            pageIndex: s.pageIndex,
            pageNumber: s.pageNumber,
            text: s.text,
            tag: rule.tag,
          });
          break;
        }
      }
    }
  }

  const emails = fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  const ibans = fullText.match(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,6}\b/g) || [];
  const contacts = Array.from(new Set([...emails, ...ibans])).slice(0, 12);

  return {
    wordCount,
    estimatedReadMinutes,
    pageCount: pages.length,
    sentenceCount: sentences.length,
    summaryPoints,
    topKeywords,
    keyDates,
    keyAmounts,
    obligations,
    contacts,
  };
}

export function exportBriefToMarkdown(fileName: string, brief: DocumentBriefResult): string {
  const md: string[] = [];
  md.push(`# Executive Document Brief — ${fileName}`);
  md.push(
    `> **Pages:** ${brief.pageCount} • **Words:** ${brief.wordCount.toLocaleString()} (~${
      brief.estimatedReadMinutes
    } min read) • *Generated 100% offline in pullMyDesk*`
  );
  md.push('');
  md.push('## Key Executive Summary');
  brief.summaryPoints.forEach((s) => md.push(`- ${s.text} *(Page ${s.pageNumber})*`));

  if (brief.topKeywords.length > 0) {
    md.push('');
    md.push('## Top Topics & Keywords');
    md.push(brief.topKeywords.map((k) => `\`${k.word}\` (${k.count})`).join(' · '));
  }

  if (brief.keyAmounts.length > 0) {
    md.push('');
    md.push('## Key Monetary Amounts');
    md.push('| Amount | Page | Context |');
    md.push('| :--- | :--- | :--- |');
    brief.keyAmounts.forEach((a) =>
      md.push(`| **${a.amount}** | p.${a.pageNumber} | ${a.context.replace(/\|/g, '/')} |`)
    );
  }

  if (brief.keyDates.length > 0) {
    md.push('');
    md.push('## Key Dates & Deadlines');
    md.push('| Date | Page | Context |');
    md.push('| :--- | :--- | :--- |');
    brief.keyDates.forEach((d) =>
      md.push(`| **${d.date}** | p.${d.pageNumber} | ${d.context.replace(/\|/g, '/')} |`)
    );
  }

  if (brief.obligations.length > 0) {
    md.push('');
    md.push('## Key Obligations & Clauses');
    brief.obligations.forEach((o) =>
      md.push(`- **[${o.tag}]** *(Page ${o.pageNumber})* ${o.text}`)
    );
  }

  return md.join('\n');
}

/* ============================================================================
 * 3. CITATION-GROUNDED "ASK DOCUMENT" Q&A (OKAPI BM25 + INTENT BOOSTERS)
 * ========================================================================== */
export interface QaCitationHit {
  pageIndex: number;
  pageNumber: number;
  text: string;
  score: number;
  matchedTerms: string[];
}

export interface DocumentQaAnswer {
  query: string;
  synthesizedLead: string;
  citations: QaCitationHit[];
}

export function answerQuestionWithBm25(
  pages: ExtractedPageText[],
  query: string
): DocumentQaAnswer {
  const cleanQ = query.trim();
  const sentences = buildSentenceIndex(pages);
  const qTerms = tokenizeForSearch(cleanQ);

  if (!cleanQ || qTerms.length === 0 || sentences.length === 0) {
    return {
      query: cleanQ,
      synthesizedLead: 'Enter a question or clause keywords (e.g., "payment terms", "termination notice", "total fee").',
      citations: [],
    };
  }

  const N = sentences.length;
  const avgLen =
    sentences.reduce((acc, s) => acc + Math.max(1, s.tokens.length), 0) / Math.max(1, N);

  const df = new Map<string, number>();
  for (const s of sentences) {
    const uniq = new Set(s.tokens);
    for (const t of uniq) df.set(t, (df.get(t) || 0) + 1);
  }

  const k1 = 1.5;
  const b = 0.75;
  const qLower = cleanQ.toLowerCase();
  const asksDate = /\b(when|date|deadline|due|expire|ne zaman|tarih|wann|frist)\b/i.test(cleanQ);
  const asksMoney = /\b(how much|cost|price|fee|total|amount|salary|pay|ne kadar|tutar|wie viel|betrag)\b/i.test(cleanQ);
  const asksWho = /\b(who|party|vendor|client|signed|kim|taraf|wer)\b/i.test(cleanQ);

  const scored: QaCitationHit[] = [];

  for (const s of sentences) {
    const tf = new Map<string, number>();
    for (const t of s.tokens) tf.set(t, (tf.get(t) || 0) + 1);
    const dl = Math.max(1, s.tokens.length);

    let bm25 = 0;
    const matched: string[] = [];

    for (const qt of qTerms) {
      let freq = tf.get(qt) || 0;
      // Prefix stem match fallback (e.g. "terminat" matches "termination" / "terminate")
      if (freq === 0 && qt.length >= 4) {
        for (const [tok, cnt] of tf) {
          if (tok.startsWith(qt.slice(0, Math.min(5, qt.length))) || qt.startsWith(tok.slice(0, Math.min(5, tok.length)))) {
            freq += cnt * 0.75;
            break;
          }
        }
      }
      if (freq > 0) {
        matched.push(qt);
        const docFreq = df.get(qt) || 1;
        const idfVal = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
        bm25 += (idfVal * freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * dl) / avgLen));
      }
    }

    if (bm25 <= 0) continue;

    // Coverage & exact phrase boosts
    const coverage = matched.length / qTerms.length;
    let finalScore = bm25 * (0.65 + 0.7 * coverage);

    if (s.text.toLowerCase().includes(qLower)) {
      finalScore *= 1.85;
    }
    if (asksDate && DATE_PATTERN.test(s.text)) {
      finalScore *= 1.45;
    }
    if (asksMoney && /[$€£₺]|\b\d+[.,]\d{2}\b|\b(?:USD|EUR|TRY|TL|GBP)\b/i.test(s.text)) {
      finalScore *= 1.45;
    }
    if (asksWho && /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b|@|\b(GmbH|LLC|Inc|Ltd|A\.Ş\.)\b/.test(s.text)) {
      finalScore *= 1.3;
    }

    scored.push({
      pageIndex: s.pageIndex,
      pageNumber: s.pageNumber,
      text: s.text,
      score: finalScore,
      matchedTerms: Array.from(new Set(matched)),
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 6);

  if (top.length === 0) {
    return {
      query: cleanQ,
      synthesizedLead: `No matching clauses found for "${cleanQ}". If this PDF is a flat scan, enable "Auto-OCR Scanned Pages" above and re-analyze.`,
      citations: [],
    };
  }

  const lead =
    top.length === 1
      ? `Found on Page ${top[0].pageNumber}: "${top[0].text}"`
      : `Best match on Page ${top[0].pageNumber} (${top.length} supporting citations across the document): "${top[0].text}"`;

  return {
    query: cleanQ,
    synthesizedLead: lead,
    citations: top,
  };
}
