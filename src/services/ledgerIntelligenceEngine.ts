import { PDFDocument, type PDFFont, type PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { inspectPdfArchivalDetails } from './archivalEngine';
import { parseLocalizedMoney } from './documentIntelligenceEngine';
import { stampVectorQrOntoPdf } from './qrCodeEngine';
import type { LedgerRow, LedgerWorkspaceDoc } from './ledgerPresets';
import {
  buildCleanArchivalPdfName,
  findBestMatchingEntityInText,
  parseCsvText,
  parseNumericCell,
  recomputeLedgerRow,
  saveLinkedPdfBlob,
  serializeTableToCsvBytes,
} from './ledgerEngine';

/* ============================================================================
 * Phase 21 Pro — Financial Intelligence, Tax/Aging Reports, Statement of Account
 *                (Cari Ekstre) PDF Generator, Direct ZUGFeRD/UBL XML Ingest
 *                & Bank Statement CSV Auto-Reconciliation Engine
 * 100% Local-First • Zero Cloud • Works Across All 8 Country Packs
 * ========================================================================== */

/* ============================================================================
 * 1. DIRECT ZUGFeRD / FACTUR-X / UBL 2.1 XML STRUCTURED E-INVOICE EXTRACTOR
 * ========================================================================== */
export interface StructuredEInvoiceXmlData {
  format: 'ZUGFeRD / Factur-X (CII)' | 'UBL 2.1 / e-Fatura';
  profile: string;
  invoiceId: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  sellerName: string;
  sellerTaxId: string;
  sellerIban: string;
  buyerName: string;
  buyerTaxId: string;
  currency: string;
  netTotal: number;
  taxRatePercent: number;
  taxAmount: number;
  grandTotal: number;
  sourceFileName: string;
}

function normalizeXmlDateToIso(raw: string): string {
  const s = (raw || '').trim();
  if (/^\d{8}$/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return '';
}

function pickXmlTag(xml: string, localName: string): string {
  const re = new RegExp(`<(?:[A-Za-z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_-]+:)?${localName}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

function pickXmlBlock(xml: string, localName: string): string {
  const re = new RegExp(`<(?:[A-Za-z0-9_-]+:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_-]+:)?${localName}>`, 'i');
  const m = xml.match(re);
  return m ? m[1] : '';
}

/**
 * Parses both EN 16931 CrossIndustryInvoice (ZUGFeRD / Factur-X) and
 * UBL 2.1 Invoice (EU PEPPOL / Turkish GİB e-Fatura / e-Arşiv) XML into
 * exact, zero-ambiguity accounting fields.
 */
export function parseStructuredEInvoiceXml(
  xmlText: string,
  sourceFileName: string
): StructuredEInvoiceXmlData | null {
  const isCii =
    /CrossIndustryInvoice/i.test(xmlText) || /ExchangedDocument/i.test(xmlText);
  const isUbl =
    /<(?:[A-Za-z0-9_-]+:)?Invoice\b/i.test(xmlText) &&
    (/AccountingSupplierParty/i.test(xmlText) || /LegalMonetaryTotal/i.test(xmlText));

  if (!isCii && !isUbl) return null;

  if (isCii) {
    const contextBlock = pickXmlBlock(xmlText, 'ExchangedDocumentContext');
    const docBlock = pickXmlBlock(xmlText, 'ExchangedDocument');
    const sellerBlock = pickXmlBlock(xmlText, 'SellerTradeParty');
    const buyerBlock = pickXmlBlock(xmlText, 'BuyerTradeParty');
    const settlementBlock = pickXmlBlock(xmlText, 'ApplicableHeaderTradeSettlement');
    const paymentTermsBlock = pickXmlBlock(settlementBlock, 'SpecifiedTradePaymentTerms');
    const taxBlock = pickXmlBlock(settlementBlock, 'ApplicableTradeTax');
    const sumBlock = pickXmlBlock(settlementBlock, 'SpecifiedTradeSettlementHeaderMonetarySummation');

    const profileRaw = pickXmlTag(contextBlock, 'ID') || 'EN 16931';
    const profile = /extended/i.test(profileRaw)
      ? 'EXTENDED'
      : /en16931/i.test(profileRaw)
      ? 'EN 16931'
      : /basic/i.test(profileRaw)
      ? 'BASIC'
      : /minimum/i.test(profileRaw)
      ? 'MINIMUM'
      : profileRaw.slice(0, 40);

    const invoiceId = pickXmlTag(docBlock, 'ID');
    const issueDate = normalizeXmlDateToIso(pickXmlTag(docBlock, 'DateTimeString'));
    const dueDate = normalizeXmlDateToIso(
      pickXmlTag(paymentTermsBlock, 'DateTimeString') || pickXmlTag(paymentTermsBlock, 'DueDateDateTime')
    );

    const sellerName = pickXmlTag(sellerBlock, 'Name');
    const sellerTaxId =
      pickXmlTag(pickXmlBlock(sellerBlock, 'SpecifiedTaxRegistration'), 'ID') ||
      pickXmlTag(sellerBlock, 'ID');
    const sellerIban =
      pickXmlTag(pickXmlBlock(settlementBlock, 'PayeePartyCreditorFinancialAccount'), 'IBANID') ||
      pickXmlTag(settlementBlock, 'IBANID');

    const buyerName = pickXmlTag(buyerBlock, 'Name');
    const buyerTaxId =
      pickXmlTag(pickXmlBlock(buyerBlock, 'SpecifiedTaxRegistration'), 'ID') ||
      pickXmlTag(buyerBlock, 'ID');

    const currency = pickXmlTag(settlementBlock, 'InvoiceCurrencyCode') || 'EUR';
    const netTotal =
      parseLocalizedMoney(
        pickXmlTag(sumBlock, 'TaxBasisTotalAmount') || pickXmlTag(sumBlock, 'LineTotalAmount')
      ) ?? 0;
    const taxAmount = parseLocalizedMoney(pickXmlTag(sumBlock, 'TaxTotalAmount')) ?? 0;
    const grandTotal =
      parseLocalizedMoney(
        pickXmlTag(sumBlock, 'GrandTotalAmount') || pickXmlTag(sumBlock, 'DuePayableAmount')
      ) ?? Math.round((netTotal + taxAmount) * 100) / 100;
    const taxRatePercent =
      parseLocalizedMoney(pickXmlTag(taxBlock, 'RateApplicablePercent')) ??
      (netTotal > 0 && taxAmount > 0 ? Math.round((taxAmount / netTotal) * 1000) / 10 : 0);

    return {
      format: 'ZUGFeRD / Factur-X (CII)',
      profile,
      invoiceId,
      issueDate,
      dueDate: dueDate || issueDate,
      sellerName,
      sellerTaxId,
      sellerIban,
      buyerName,
      buyerTaxId,
      currency,
      netTotal,
      taxRatePercent,
      taxAmount,
      grandTotal,
      sourceFileName,
    };
  }

  // UBL 2.1 / PEPPOL / Turkish GİB e-Fatura & e-Arşiv
  const supplierBlock = pickXmlBlock(xmlText, 'AccountingSupplierParty');
  const customerBlock = pickXmlBlock(xmlText, 'AccountingCustomerParty');
  const taxTotalBlock = pickXmlBlock(xmlText, 'TaxTotal');
  const monetaryBlock = pickXmlBlock(xmlText, 'LegalMonetaryTotal');
  const paymentMeansBlock = pickXmlBlock(xmlText, 'PaymentMeans');

  const profile = pickXmlTag(xmlText, 'ProfileID') || 'UBL 2.1';
  const invoiceId = pickXmlTag(xmlText, 'ID');
  const issueDate = normalizeXmlDateToIso(pickXmlTag(xmlText, 'IssueDate'));
  const dueDate = normalizeXmlDateToIso(
    pickXmlTag(xmlText, 'DueDate') || pickXmlTag(paymentMeansBlock, 'PaymentDueDate')
  );
  const sellerName =
    pickXmlTag(pickXmlBlock(supplierBlock, 'PartyName'), 'Name') ||
    pickXmlTag(supplierBlock, 'RegistrationName') ||
    pickXmlTag(supplierBlock, 'Name');
  const sellerTaxId =
    pickXmlTag(pickXmlBlock(supplierBlock, 'PartyIdentification'), 'ID') ||
    pickXmlTag(pickXmlBlock(supplierBlock, 'PartyTaxScheme'), 'CompanyID');
  const sellerIban =
    pickXmlTag(pickXmlBlock(paymentMeansBlock, 'PayeeFinancialAccount'), 'ID') || '';

  const buyerName =
    pickXmlTag(pickXmlBlock(customerBlock, 'PartyName'), 'Name') ||
    pickXmlTag(customerBlock, 'RegistrationName') ||
    pickXmlTag(customerBlock, 'Name');
  const buyerTaxId =
    pickXmlTag(pickXmlBlock(customerBlock, 'PartyIdentification'), 'ID') ||
    pickXmlTag(pickXmlBlock(customerBlock, 'PartyTaxScheme'), 'CompanyID');

  const currency = pickXmlTag(xmlText, 'DocumentCurrencyCode') || 'TRY';
  const netTotal =
    parseLocalizedMoney(
      pickXmlTag(monetaryBlock, 'TaxExclusiveAmount') || pickXmlTag(monetaryBlock, 'LineExtensionAmount')
    ) ?? 0;
  const taxAmount = parseLocalizedMoney(pickXmlTag(taxTotalBlock, 'TaxAmount')) ?? 0;
  const grandTotal =
    parseLocalizedMoney(
      pickXmlTag(monetaryBlock, 'PayableAmount') || pickXmlTag(monetaryBlock, 'TaxInclusiveAmount')
    ) ?? Math.round((netTotal + taxAmount) * 100) / 100;
  const taxRatePercent =
    parseLocalizedMoney(pickXmlTag(taxTotalBlock, 'Percent')) ??
    (netTotal > 0 && taxAmount > 0 ? Math.round((taxAmount / netTotal) * 1000) / 10 : 0);

  return {
    format: 'UBL 2.1 / e-Fatura',
    profile,
    invoiceId,
    issueDate,
    dueDate: dueDate || issueDate,
    sellerName,
    sellerTaxId,
    sellerIban,
    buyerName,
    buyerTaxId,
    currency,
    netTotal,
    taxRatePercent,
    taxAmount,
    grandTotal,
    sourceFileName,
  };
}

/**
 * Inspects a PDF binary for embedded ZUGFeRD / Factur-X / UBL 2.1 XML attachments
 * (via Phase 20 Archival Engine) and returns structured E-Invoice data if present.
 */
export async function extractStructuredEInvoiceFromPdfBytes(
  pdfBytes: Uint8Array
): Promise<StructuredEInvoiceXmlData | null> {
  try {
    const report = await inspectPdfArchivalDetails(pdfBytes);
    for (const att of report.attachments) {
      if (!att.name.toLowerCase().endsWith('.xml') && !att.mimeType.includes('xml')) continue;
      const xmlText = new TextDecoder('utf-8').decode(att.bytes);
      const parsed = parseStructuredEInvoiceXml(xmlText, att.name);
      if (parsed) return parsed;
    }
  } catch {
    // Non-hybrid PDF — fall back to visual text/OCR parser
  }
  return null;
}

/**
 * Converts parsed EN 16931 (ZUGFeRD/Factur-X) or UBL 2.1 (e-Fatura/PEPPOL) XML
 * directly into an exact, zero-ambiguity LedgerRow matched against entities.csv.
 */
export async function buildLedgerRowFromEInvoiceXml(
  xmlData: StructuredEInvoiceXmlData,
  ws: LedgerWorkspaceDoc,
  originalFileName: string,
  optionalPdfBytes?: Uint8Array
): Promise<{
  row: LedgerRow;
  matchedEntityName: string;
  matchReason: string;
  extractionSource: 'zugferd-xml';
}> {
  const sellerBlob = `${xmlData.sellerTaxId} ${xmlData.sellerIban} ${xmlData.sellerName}`;
  const buyerBlob = `${xmlData.buyerTaxId} ${xmlData.buyerName}`;
  const sellerMatch = findBestMatchingEntityInText(sellerBlob, ws.entities, ws.schema);
  const buyerMatch = findBestMatchingEntityInText(buyerBlob, ws.entities, ws.schema);

  // Pick stronger entity match; if Buyer matches a Customer -> Income, if Seller matches a Vendor -> Expense
  const pickBuyer = buyerMatch.score > sellerMatch.score;
  const bestMatch = pickBuyer ? buyerMatch : sellerMatch;
  const inferredDirection =
    bestMatch.entity?.role === 'Customer'
      ? 'Income'
      : bestMatch.entity?.role === 'Vendor'
      ? 'Expense'
      : pickBuyer && buyerMatch.entity
      ? 'Income'
      : 'Expense';

  const today = new Date().toISOString().slice(0, 10);
  const draft: LedgerRow = {
    id: crypto.randomUUID(),
    entity_id: bestMatch.entity?.id || '',
    doc_date: xmlData.issueDate || today,
    due_date: xmlData.dueDate || xmlData.issueDate || today,
    period: (xmlData.issueDate || today).slice(0, 7),
    doc_no: xmlData.invoiceId || originalFileName.replace(/\.(pdf|xml)$/i, '').slice(0, 24),
    direction: inferredDirection,
    status: ws.schema.domain === 'payroll' ? 'Issued' : 'Unpaid',
    notes: `[${xmlData.format} ${xmlData.profile}] ${xmlData.sellerName || xmlData.buyerName || xmlData.sourceFileName}`,
    pdf_file: '',
    pdf_sha256: '',
  };

  for (const col of ws.schema.ledgerColumns) {
    if (draft[col.key] === undefined && col.defaultValue !== undefined) {
      draft[col.key] = col.defaultValue;
    }
  }

  const netVal = xmlData.netTotal > 0 ? xmlData.netTotal : xmlData.grandTotal;
  if (netVal > 0) draft[ws.schema.ledgerNetKey] = netVal.toFixed(2);
  if (xmlData.taxRatePercent > 0) {
    for (const k of ['kdv_rate', 'mwst_rate', 'sales_tax_rate', 'tax_rate']) {
      if (ws.schema.ledgerColumns.some((c) => c.key === k)) {
        const rounded = Number.isInteger(xmlData.taxRatePercent)
          ? String(xmlData.taxRatePercent)
          : String(Math.round(xmlData.taxRatePercent * 10) / 10);
        draft[k] = rounded;
      }
    }
  }

  const computed = recomputeLedgerRow(draft, ws.schema.ledgerColumns);
  if (optionalPdfBytes) {
    const cleanPdfName = buildCleanArchivalPdfName(
      computed,
      bestMatch.entity || undefined,
      ws.schema,
      originalFileName
    );
    const saved = await saveLinkedPdfBlob(cleanPdfName, optionalPdfBytes);
    computed.pdf_file = saved.fileName;
    computed.pdf_sha256 = saved.sha256;
  }

  return {
    row: computed,
    matchedEntityName: bestMatch.entity?.[ws.schema.entityPrimaryNameKey] || 'Unmatched',
    matchReason: `${xmlData.format} · ${bestMatch.reason}`,
    extractionSource: 'zugferd-xml',
  };
}

export async function matchStandaloneXmlToNewLedgerRow(
  xmlText: string,
  fileName: string,
  ws: LedgerWorkspaceDoc
): Promise<{
  row: LedgerRow;
  matchedEntityName: string;
  matchReason: string;
  extractionSource: 'zugferd-xml';
}> {
  const parsed = parseStructuredEInvoiceXml(xmlText, fileName);
  if (!parsed) {
    throw new Error(`"${fileName}" is not a recognized ZUGFeRD / Factur-X (CII) or UBL 2.1 e-Invoice XML.`);
  }
  return buildLedgerRowFromEInvoiceXml(parsed, ws, fileName);
}

/* ============================================================================
 * 2. TAX / PAYROLL RETURN, CASHFLOW ANALYTICS & OVERDUE AGING ENGINE
 * ========================================================================== */
export interface MonthlyLedgerBucket {
  month: string; // YYYY-MM
  incomeTotal: number;
  expenseTotal: number;
  netCashflow: number;
  outputTax: number;
  inputTax: number;
  netTaxPayable: number;
  grossPayroll: number;
  netPayroll: number;
  rowCount: number;
}

export interface QuarterlyTaxReturnRow {
  quarter: string; // YYYY-Q1 .. Q4
  taxableSalesBase: number;
  outputTax: number;
  deductiblePurchasesBase: number;
  inputTax: number;
  withholdingTotal: number;
  netTaxPayable: number; // Positive = owe tax authority; Negative = refundable/credit
  grossPayroll: number;
  netPayroll: number;
  payrollTaxWithheld: number;
  recordCount: number;
}

export type AgingBucketId = 'current' | '1-30' | '31-60' | '61-90' | '90+';

export interface AgingBucketSummary {
  id: AgingBucketId;
  label: string;
  receivablesCount: number;
  receivablesTotal: number;
  payablesCount: number;
  payablesTotal: number;
  totalAmount: number;
  totalCount: number;
}

export interface OverdueLedgerItem {
  rowId: string;
  entityId: string;
  entityName: string;
  docNo: string;
  docDate: string;
  dueDate: string;
  direction: string;
  status: string;
  amount: number;
  daysOverdue: number;
  bucket: AgingBucketId;
}

export interface EntityAccountRollup {
  entityId: string;
  entityCode: string;
  entityName: string;
  role: string;
  recordCount: number;
  linkedPdfCount: number;
  totalBilled: number;
  totalPaid: number;
  openBalance: number;
  overdueBalance: number;
  lastActivityDate: string;
}

export interface LedgerAnalyticsReport {
  referenceDateIso: string;
  periodFilter: string;
  recordCount: number;
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  totalOutputTax: number;
  totalInputTax: number;
  netTaxPayable: number;
  totalWithholding: number;
  totalGrossPayroll: number;
  totalNetPayroll: number;
  totalOpenReceivables: number;
  totalOpenPayables: number;
  totalOverdueAmount: number;
  monthlySeries: MonthlyLedgerBucket[];
  quarterlyReturns: QuarterlyTaxReturnRow[];
  agingBuckets: AgingBucketSummary[];
  overdueItems: OverdueLedgerItem[];
  entityRollups: EntityAccountRollup[];
}

function parseIsoDateMs(dateStr: string | undefined): number | null {
  if (!dateStr) return null;
  const iso = normalizeXmlDateToIso(dateStr);
  if (!iso) return null;
  const ms = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

function isRowSettled(status: string | undefined): boolean {
  const s = (status || '').trim().toLowerCase();
  return s === 'paid' || s === 'signed' || s === 'settled' || s === 'reconciled' || s === 'cancelled';
}

function getRowTaxAmount(row: LedgerRow, ws: LedgerWorkspaceDoc): number {
  if (ws.schema.ledgerTaxKey && row[ws.schema.ledgerTaxKey] !== undefined) {
    return parseNumericCell(row[ws.schema.ledgerTaxKey]);
  }
  for (const key of ['kdv_amount', 'mwst_amount', 'tax_amount', 'sales_tax_amount', 'income_tax']) {
    if (row[key] !== undefined) return parseNumericCell(row[key]);
  }
  return 0;
}

function getRowWithholding(row: LedgerRow): number {
  for (const key of ['stopaj_amount', 'withholding', 'tevkifat']) {
    if (row[key] !== undefined) return parseNumericCell(row[key]);
  }
  return 0;
}

function resolveRowMonth(row: LedgerRow): string {
  const p = (row.period || '').trim();
  if (/^\d{4}-\d{2}/.test(p)) return p.slice(0, 7);
  const d = normalizeXmlDateToIso(row.doc_date || row.due_date || '');
  if (d) return d.slice(0, 7);
  return new Date().toISOString().slice(0, 7);
}

function monthToQuarter(ym: string): string {
  const year = ym.slice(0, 4);
  const m = Math.max(1, Math.min(12, parseInt(ym.slice(5, 7), 10) || 1));
  const q = Math.floor((m - 1) / 3) + 1;
  return `${year}-Q${q}`;
}

export function computeLedgerAnalyticsReport(
  ws: LedgerWorkspaceDoc,
  options?: {
    yearFilter?: string; // 'ALL' or '2026'
    referenceDateIso?: string;
  }
): LedgerAnalyticsReport {
  const refIso = options?.referenceDateIso || new Date().toISOString().slice(0, 10);
  const refMs = parseIsoDateMs(refIso) ?? Date.now();
  const yearFilter = (options?.yearFilter || 'ALL').trim();
  const isPayroll = ws.schema.domain === 'payroll';

  const entityMap = new Map(ws.entities.map((e) => [e.id, e]));
  const monthMap = new Map<string, MonthlyLedgerBucket>();
  const quarterMap = new Map<string, QuarterlyTaxReturnRow>();

  const agingDefs: { id: AgingBucketId; label: string }[] = [
    { id: 'current', label: 'Current (Not Yet Due)' },
    { id: '1-30', label: '1–30 Days Overdue' },
    { id: '31-60', label: '31–60 Days Overdue' },
    { id: '61-90', label: '61–90 Days Overdue' },
    { id: '90+', label: '90+ Days Overdue' },
  ];
  const agingMap = new Map<AgingBucketId, AgingBucketSummary>(
    agingDefs.map((d) => [
      d.id,
      {
        id: d.id,
        label: d.label,
        receivablesCount: 0,
        receivablesTotal: 0,
        payablesCount: 0,
        payablesTotal: 0,
        totalAmount: 0,
        totalCount: 0,
      },
    ])
  );

  const entityRollupMap = new Map<string, EntityAccountRollup>();
  for (const e of ws.entities) {
    entityRollupMap.set(e.id, {
      entityId: e.id,
      entityCode: e.entity_code || '',
      entityName: e[ws.schema.entityPrimaryNameKey] || 'Unnamed',
      role: e.role || e.department || (isPayroll ? 'Employee' : 'Entity'),
      recordCount: 0,
      linkedPdfCount: 0,
      totalBilled: 0,
      totalPaid: 0,
      openBalance: 0,
      overdueBalance: 0,
      lastActivityDate: '',
    });
  }

  let recordCount = 0;
  let totalIncome = 0;
  let totalExpense = 0;
  let totalOutputTax = 0;
  let totalInputTax = 0;
  let totalWithholding = 0;
  let totalGrossPayroll = 0;
  let totalNetPayroll = 0;
  let totalOpenReceivables = 0;
  let totalOpenPayables = 0;
  let totalOverdueAmount = 0;
  const overdueItems: OverdueLedgerItem[] = [];

  for (const rawRec of ws.records) {
    const rec = recomputeLedgerRow(rawRec, ws.schema.ledgerColumns);
    const ym = resolveRowMonth(rec);
    if (yearFilter !== 'ALL' && !ym.startsWith(yearFilter)) continue;

    recordCount++;
    const grossVal = parseNumericCell(rec[ws.schema.ledgerTotalKey]);
    const netVal = parseNumericCell(rec[ws.schema.ledgerNetKey]);
    const taxVal = getRowTaxAmount(rec, ws);
    const whVal = getRowWithholding(rec);
    const isIncome = !isPayroll && (rec.direction || '').toLowerCase() === 'income';
    const settled = isRowSettled(rec.status);

    // Month bucket
    const mb =
      monthMap.get(ym) ||
      (() => {
        const fresh: MonthlyLedgerBucket = {
          month: ym,
          incomeTotal: 0,
          expenseTotal: 0,
          netCashflow: 0,
          outputTax: 0,
          inputTax: 0,
          netTaxPayable: 0,
          grossPayroll: 0,
          netPayroll: 0,
          rowCount: 0,
        };
        monthMap.set(ym, fresh);
        return fresh;
      })();

    // Quarter bucket
    const qKey = monthToQuarter(ym);
    const qb =
      quarterMap.get(qKey) ||
      (() => {
        const fresh: QuarterlyTaxReturnRow = {
          quarter: qKey,
          taxableSalesBase: 0,
          outputTax: 0,
          deductiblePurchasesBase: 0,
          inputTax: 0,
          withholdingTotal: 0,
          netTaxPayable: 0,
          grossPayroll: 0,
          netPayroll: 0,
          payrollTaxWithheld: 0,
          recordCount: 0,
        };
        quarterMap.set(qKey, fresh);
        return fresh;
      })();

    mb.rowCount++;
    qb.recordCount++;

    if (isPayroll) {
      totalGrossPayroll += netVal;
      totalNetPayroll += grossVal;
      totalExpense += grossVal;
      totalOutputTax += taxVal;
      mb.grossPayroll += netVal;
      mb.netPayroll += grossVal;
      mb.expenseTotal += grossVal;
      mb.netCashflow -= grossVal;
      qb.grossPayroll += netVal;
      qb.netPayroll += grossVal;
      qb.payrollTaxWithheld += taxVal;
    } else if (isIncome) {
      totalIncome += grossVal;
      totalOutputTax += taxVal;
      totalWithholding += whVal;
      mb.incomeTotal += grossVal;
      mb.netCashflow += grossVal;
      mb.outputTax += taxVal;
      mb.netTaxPayable += taxVal;
      qb.taxableSalesBase += netVal;
      qb.outputTax += taxVal;
      qb.withholdingTotal += whVal;
      qb.netTaxPayable += taxVal;
    } else {
      totalExpense += grossVal;
      totalInputTax += taxVal;
      totalWithholding += whVal;
      mb.expenseTotal += grossVal;
      mb.netCashflow -= grossVal;
      mb.inputTax += taxVal;
      mb.netTaxPayable -= taxVal;
      qb.deductiblePurchasesBase += netVal;
      qb.inputTax += taxVal;
      qb.withholdingTotal += whVal;
      qb.netTaxPayable -= taxVal;
    }

    // Aging calculation for open items
    let rowDaysOverdue = 0;
    if (!settled && (rec.status || '').toLowerCase() !== 'draft') {
      const dueStr = normalizeXmlDateToIso(rec.due_date || rec.doc_date || refIso) || refIso;
      const dueMs = parseIsoDateMs(dueStr) ?? refMs;
      rowDaysOverdue = Math.floor((refMs - dueMs) / 86_400_000);

      const bucketId: AgingBucketId =
        rowDaysOverdue <= 0
          ? 'current'
          : rowDaysOverdue <= 30
          ? '1-30'
          : rowDaysOverdue <= 60
          ? '31-60'
          : rowDaysOverdue <= 90
          ? '61-90'
          : '90+';

      const ab = agingMap.get(bucketId)!;
      ab.totalCount++;
      ab.totalAmount += grossVal;
      if (isIncome) {
        ab.receivablesCount++;
        ab.receivablesTotal += grossVal;
        totalOpenReceivables += grossVal;
      } else {
        ab.payablesCount++;
        ab.payablesTotal += grossVal;
        totalOpenPayables += grossVal;
      }

      if (rowDaysOverdue > 0) {
        totalOverdueAmount += grossVal;
        const ent = entityMap.get(rec.entity_id || '');
        overdueItems.push({
          rowId: rec.id,
          entityId: rec.entity_id || '',
          entityName: ent?.[ws.schema.entityPrimaryNameKey] || 'Unassigned',
          docNo: rec.doc_no || rec.period || rec.id.slice(0, 8),
          docDate: rec.doc_date || '',
          dueDate: dueStr,
          direction: isPayroll ? 'Payroll' : rec.direction || 'Expense',
          status: rec.status || 'Unpaid',
          amount: grossVal,
          daysOverdue: rowDaysOverdue,
          bucket: bucketId,
        });
      }
    }

    // Entity rollup
    const er = entityRollupMap.get(rec.entity_id || '');
    if (er) {
      er.recordCount++;
      if (rec.pdf_sha256) er.linkedPdfCount++;
      er.totalBilled += grossVal;
      if (settled) er.totalPaid += grossVal;
      else {
        er.openBalance += grossVal;
        if (rowDaysOverdue > 0) er.overdueBalance += grossVal;
      }
      const actDate = normalizeXmlDateToIso(rec.doc_date || rec.due_date || '');
      if (actDate && actDate > er.lastActivityDate) er.lastActivityDate = actDate;
    }
  }

  const monthlySeries = Array.from(monthMap.values()).sort((a, b) => a.month.localeCompare(b.month));
  const quarterlyReturns = Array.from(quarterMap.values()).sort((a, b) =>
    a.quarter.localeCompare(b.quarter)
  );
  const agingBuckets = agingDefs.map((d) => agingMap.get(d.id)!);
  overdueItems.sort((a, b) => b.daysOverdue - a.daysOverdue);
  const entityRollups = Array.from(entityRollupMap.values()).sort(
    (a, b) => b.openBalance - a.openBalance || b.totalBilled - a.totalBilled
  );

  return {
    referenceDateIso: refIso,
    periodFilter: yearFilter,
    recordCount,
    totalIncome: Math.round(totalIncome * 100) / 100,
    totalExpense: Math.round(totalExpense * 100) / 100,
    netCashflow: Math.round((totalIncome - totalExpense) * 100) / 100,
    totalOutputTax: Math.round(totalOutputTax * 100) / 100,
    totalInputTax: Math.round(totalInputTax * 100) / 100,
    netTaxPayable: Math.round((totalOutputTax - totalInputTax) * 100) / 100,
    totalWithholding: Math.round(totalWithholding * 100) / 100,
    totalGrossPayroll: Math.round(totalGrossPayroll * 100) / 100,
    totalNetPayroll: Math.round(totalNetPayroll * 100) / 100,
    totalOpenReceivables: Math.round(totalOpenReceivables * 100) / 100,
    totalOpenPayables: Math.round(totalOpenPayables * 100) / 100,
    totalOverdueAmount: Math.round(totalOverdueAmount * 100) / 100,
    monthlySeries,
    quarterlyReturns,
    agingBuckets,
    overdueItems,
    entityRollups,
  };
}

export function exportTaxReturnReportCsvBytes(
  ws: LedgerWorkspaceDoc,
  report: LedgerAnalyticsReport
): Uint8Array {
  const isPayroll = ws.schema.domain === 'payroll';
  const headers = isPayroll
    ? ['Quarter', 'Records', 'GrossPayroll', 'TaxWithheld', 'NetDisbursed', 'Currency']
    : [
        'Quarter',
        'Records',
        'TaxableSalesBase',
        'OutputTax',
        'PurchasesBase',
        'InputTax',
        'Withholding',
        'NetTaxPayable',
        'Currency',
      ];

  const rows = report.quarterlyReturns.map((q) =>
    isPayroll
      ? [
          q.quarter,
          String(q.recordCount),
          q.grossPayroll.toFixed(2),
          q.payrollTaxWithheld.toFixed(2),
          q.netPayroll.toFixed(2),
          ws.schema.currency,
        ]
      : [
          q.quarter,
          String(q.recordCount),
          q.taxableSalesBase.toFixed(2),
          q.outputTax.toFixed(2),
          q.deductiblePurchasesBase.toFixed(2),
          q.inputTax.toFixed(2),
          q.withholdingTotal.toFixed(2),
          q.netTaxPayable.toFixed(2),
          ws.schema.currency,
        ]
  );

  return serializeTableToCsvBytes(headers, rows, ws.schema.csvDelimiter);
}

export function exportAgingReportCsvBytes(
  ws: LedgerWorkspaceDoc,
  report: LedgerAnalyticsReport
): Uint8Array {
  const headers = [
    'Bucket',
    'Entity',
    'DocNo',
    'DocDate',
    'DueDate',
    'Direction',
    'Status',
    'DaysOverdue',
    'OpenAmount',
    'Currency',
  ];
  const rows = report.overdueItems.map((it) => [
    it.bucket,
    it.entityName,
    it.docNo,
    it.docDate,
    it.dueDate,
    it.direction,
    it.status,
    String(it.daysOverdue),
    it.amount.toFixed(2),
    ws.schema.currency,
  ]);
  return serializeTableToCsvBytes(headers, rows, ws.schema.csvDelimiter);
}

/* ============================================================================
 * 3. PER-ENTITY STATEMENT OF ACCOUNT (CARI EKSTRE / PAYROLL SUMMARY) PDF
 *    Multi-page A4 Vector PDF + Native Unicode Glyphs + Optional Verification QR
 * ========================================================================== */
function sanitizePdfAscii(str: string): string {
  const map: Record<string, string> = {
    ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U',
    ä: 'ae', Ä: 'Ae', ß: 'ss', '₺': 'TRY ', '€': 'EUR ', '£': 'GBP ',
  };
  return str
    .replace(/[çÇğĞıİöÖşŞüÜäÄß₺€£]/g, (ch) => map[ch] || ch)
    .replace(/[^\x20-\x7e]/g, ' ');
}

async function drawStatementText(
  doc: PDFDocument,
  page: PDFPage,
  rawText: string,
  opts: {
    x: number;
    y: number;
    size: number;
    font: PDFFont;
    bold?: boolean;
    colorHex: string;
    colorRgb: ReturnType<typeof rgb>;
    alignRightAtX?: number;
  }
): Promise<void> {
  const text = String(rawText ?? '');
  if (!text) return;

  const hasUni = /[^\x20-\x7e]/.test(text);
  if (hasUni && typeof document !== 'undefined' && typeof HTMLCanvasElement !== 'undefined') {
    try {
      const scale = 3.0;
      const fontSpec = `${opts.bold ? '700' : '400'} ${opts.size * scale}px "Segoe UI", Inter, Roboto, Arial, sans-serif`;
      const canvas = document.createElement('canvas');
      const mCtx = canvas.getContext('2d');
      if (mCtx) {
        mCtx.font = fontSpec;
        const measured = mCtx.measureText(text);
        const padX = Math.ceil(4 * scale);
        canvas.width = Math.max(8, Math.ceil(measured.width) + padX * 2);
        canvas.height = Math.max(12, Math.ceil(opts.size * 1.45 * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.font = fontSpec;
          ctx.fillStyle = opts.colorHex;
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(text, padX, Math.round(opts.size * 1.08 * scale));
          const b64 = canvas.toDataURL('image/png').split(',')[1];
          const bin = atob(b64);
          const png = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) png[i] = bin.charCodeAt(i);
          const img = await doc.embedPng(png);
          const drawW = canvas.width / scale;
          const drawH = canvas.height / scale;
          const drawX =
            opts.alignRightAtX !== undefined ? opts.alignRightAtX - drawW + 4 : opts.x - 4;
          page.drawImage(img, {
            x: drawX,
            y: opts.y - opts.size * 0.34,
            width: drawW,
            height: drawH,
          });
          return;
        }
      }
    } catch {
      // fall back to ASCII vector
    }
  }

  const safe = sanitizePdfAscii(text);
  const drawX =
    opts.alignRightAtX !== undefined
      ? opts.alignRightAtX - opts.font.widthOfTextAtSize(safe, opts.size)
      : opts.x;
  page.drawText(safe, {
    x: drawX,
    y: opts.y,
    size: opts.size,
    font: opts.font,
    color: opts.colorRgb,
  });
}

export async function generateEntityStatementPdf(
  ws: LedgerWorkspaceDoc,
  entityId: string,
  options?: {
    companyHeader?: string;
    fromDateIso?: string;
    toDateIso?: string;
    includeQrStamp?: boolean;
  }
): Promise<{ pdfBytes: Uint8Array; fileName: string; rowCount: number; closingBalance: number }> {
  const entity = ws.entities.find((e) => e.id === entityId);
  if (!entity) throw new Error('Selected entity not found in workspace.');

  const isPayroll = ws.schema.domain === 'payroll';
  const fromIso = (options?.fromDateIso || '').trim();
  const toIso = (options?.toDateIso || '').trim();
  const todayIso = new Date().toISOString().slice(0, 10);
  const sym = ws.schema.currencySymbol;

  const entityRecords = ws.records
    .filter((r) => r.entity_id === entityId)
    .map((r) => recomputeLedgerRow(r, ws.schema.ledgerColumns))
    .filter((r) => {
      const d = normalizeXmlDateToIso(r.doc_date || r.due_date || '');
      if (fromIso && d && d < fromIso) return false;
      if (toIso && d && d > toIso) return false;
      return true;
    })
    .sort((a, b) => (a.doc_date || a.period || '').localeCompare(b.doc_date || b.period || ''));

  let totalBilled = 0;
  let totalPaid = 0;
  let openBalance = 0;
  let overdueBalance = 0;
  const refMs = parseIsoDateMs(todayIso) ?? Date.now();

  const statementLines = entityRecords.map((r) => {
    const amt = parseNumericCell(r[ws.schema.ledgerTotalKey]);
    const settled = isRowSettled(r.status);
    totalBilled += amt;
    if (settled) {
      totalPaid += amt;
    } else {
      openBalance += amt;
      const dueMs = parseIsoDateMs(r.due_date || r.doc_date || todayIso) ?? refMs;
      if (dueMs < refMs) overdueBalance += amt;
    }
    return {
      date: r.doc_date || r.period || todayIso,
      dueDate: r.due_date || '—',
      docNo: r.doc_no || r.period || r.id.slice(0, 8),
      type: isPayroll ? 'Payroll' : r.direction || 'Expense',
      status: r.status || 'Unpaid',
      billed: amt,
      paid: settled ? amt : 0,
      runningOpen: openBalance,
    };
  });

  const doc = await PDFDocument.create();
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const accent = isPayroll ? rgb(0.06, 0.46, 0.43) : rgb(0.14, 0.39, 0.92);
  const entName = entity[ws.schema.entityPrimaryNameKey] || 'Entity';
  const companyTitle = (options?.companyHeader || ws.name).trim();
  const periodLabel =
    fromIso || toIso ? `${fromIso || 'Start'} to ${toIso || todayIso}` : `All Periods (as of ${todayIso})`;

  const drawTableHeader = (page: PDFPage, yPos: number) => {
    page.drawRectangle({ x: 38, y: yPos - 6, width: 519, height: 20, color: rgb(0.93, 0.96, 0.99) });
    const cols: [string, number][] = [
      ['Date', 44],
      ['Doc #', 108],
      ['Type', 194],
      ['Status', 248],
      [isPayroll ? 'Net Pay' : 'Billed', 330],
      ['Settled', 412],
      ['Open Bal.', 492],
    ];
    for (const [label, x] of cols) {
      page.drawText(label, { x, y: yPos, size: 8.5, font: fontBold, color: rgb(0.18, 0.24, 0.34) });
    }
  };

  let page = doc.addPage([595.28, 841.89]);
  // Top Banner
  page.drawRectangle({ x: 0, y: 748, width: 595.28, height: 94, color: accent });
  await drawStatementText(doc, page, companyTitle, {
    x: 40,
    y: 804,
    size: 16.5,
    font: fontBold,
    bold: true,
    colorHex: '#ffffff',
    colorRgb: rgb(1, 1, 1),
  });
  await drawStatementText(
    doc,
    page,
    isPayroll
      ? `ANNUAL EARNINGS & PAYROLL STATEMENT — ${entName}`
      : `STATEMENT OF ACCOUNT (CARI EKSTRE) — ${entName}`,
    {
      x: 40,
      y: 781,
      size: 10.5,
      font: fontReg,
      colorHex: '#e0f2fe',
      colorRgb: rgb(0.88, 0.95, 1),
    }
  );
  page.drawText(sanitizePdfAscii(`Period: ${periodLabel}  |  Currency: ${ws.schema.currency}`), {
    x: 40,
    y: 762,
    size: 8.5,
    font: fontReg,
    color: rgb(0.84, 0.92, 1),
  });

  // Entity Details
  let y = 724;
  const infoPairs: [string, string][] = [];
  for (const col of ws.schema.entityColumns) {
    if (col.type === 'password') continue;
    const val = (entity[col.key] || '').trim();
    if (val) infoPairs.push([col.label, val]);
  }
  for (let i = 0; i < Math.min(6, infoPairs.length); i += 2) {
    const [l1, v1] = infoPairs[i];
    await drawStatementText(doc, page, `${l1}: ${v1}`, {
      x: 40,
      y,
      size: 8.8,
      font: fontReg,
      colorHex: '#1e293b',
      colorRgb: rgb(0.12, 0.16, 0.23),
    });
    if (infoPairs[i + 1]) {
      const [l2, v2] = infoPairs[i + 1];
      await drawStatementText(doc, page, `${l2}: ${v2}`, {
        x: 310,
        y,
        size: 8.8,
        font: fontReg,
        colorHex: '#1e293b',
        colorRgb: rgb(0.12, 0.16, 0.23),
      });
    }
    y -= 14;
  }

  // 4-Box KPI Executive Strip
  y -= 8;
  const kpiBoxes = [
    { label: isPayroll ? 'TOTAL NET ISSUED' : 'TOTAL BILLED', val: `${sym}${totalBilled.toFixed(2)}`, col: rgb(0.12, 0.18, 0.28) },
    { label: 'TOTAL SETTLED', val: `${sym}${totalPaid.toFixed(2)}`, col: rgb(0.05, 0.52, 0.36) },
    { label: 'OPEN BALANCE', val: `${sym}${openBalance.toFixed(2)}`, col: rgb(0.14, 0.39, 0.92) },
    { label: 'OVERDUE BALANCE', val: `${sym}${overdueBalance.toFixed(2)}`, col: overdueBalance > 0 ? rgb(0.82, 0.18, 0.18) : rgb(0.35, 0.42, 0.5) },
  ];
  const boxW = 124;
  for (let i = 0; i < kpiBoxes.length; i++) {
    const bx = 38 + i * (boxW + 7.5);
    page.drawRectangle({
      x: bx,
      y: y - 34,
      width: boxW,
      height: 40,
      color: rgb(0.97, 0.98, 1),
      borderColor: rgb(0.84, 0.88, 0.94),
      borderWidth: 0.8,
    });
    page.drawText(kpiBoxes[i].label, {
      x: bx + 8,
      y: y - 7,
      size: 7,
      font: fontBold,
      color: rgb(0.42, 0.48, 0.56),
    });
    await drawStatementText(doc, page, kpiBoxes[i].val, {
      x: bx + 8,
      y: y - 24,
      size: 11,
      font: fontBold,
      bold: true,
      colorHex: '#0f172a',
      colorRgb: kpiBoxes[i].col,
    });
  }

  y -= 56;
  drawTableHeader(page, y);
  y -= 20;

  if (statementLines.length === 0) {
    page.drawText('No ledger transactions found for this entity in the selected period.', {
      x: 44,
      y,
      size: 9.5,
      font: fontReg,
      color: rgb(0.45, 0.5, 0.58),
    });
  } else {
    for (let i = 0; i < statementLines.length; i++) {
      if (y < 78) {
        page.drawText(`Page ${doc.getPageCount()}`, {
          x: 515,
          y: 28,
          size: 8,
          font: fontReg,
          color: rgb(0.55, 0.6, 0.68),
        });
        page = doc.addPage([595.28, 841.89]);
        y = 795;
        page.drawText(sanitizePdfAscii(`${companyTitle} — ${entName} (Continued)`), {
          x: 40,
          y: 816,
          size: 9,
          font: fontBold,
          color: accent,
        });
        drawTableHeader(page, y);
        y -= 20;
      }

      const ln = statementLines[i];
      if (i % 2 === 1) {
        page.drawRectangle({ x: 38, y: y - 4, width: 519, height: 16, color: rgb(0.98, 0.99, 1) });
      }
      page.drawText(sanitizePdfAscii(ln.date.slice(0, 10)), { x: 44, y, size: 8.3, font: fontReg, color: rgb(0.15, 0.2, 0.28) });
      page.drawText(sanitizePdfAscii(ln.docNo.slice(0, 16)), { x: 108, y, size: 8.3, font: fontBold, color: rgb(0.1, 0.14, 0.2) });
      page.drawText(sanitizePdfAscii(ln.type.slice(0, 10)), { x: 194, y, size: 8.3, font: fontReg, color: rgb(0.28, 0.34, 0.42) });
      page.drawText(sanitizePdfAscii(ln.status.slice(0, 11)), {
        x: 248,
        y,
        size: 8.3,
        font: fontBold,
        color: isRowSettled(ln.status) ? rgb(0.05, 0.52, 0.36) : rgb(0.75, 0.4, 0.05),
      });
      await drawStatementText(doc, page, `${sym}${ln.billed.toFixed(2)}`, {
        x: 330,
        y,
        size: 8.3,
        font: fontReg,
        colorHex: '#1e293b',
        colorRgb: rgb(0.12, 0.16, 0.23),
        alignRightAtX: 398,
      });
      await drawStatementText(doc, page, `${sym}${ln.paid.toFixed(2)}`, {
        x: 412,
        y,
        size: 8.3,
        font: fontReg,
        colorHex: '#047857',
        colorRgb: rgb(0.05, 0.52, 0.36),
        alignRightAtX: 478,
      });
      await drawStatementText(doc, page, `${sym}${ln.runningOpen.toFixed(2)}`, {
        x: 492,
        y,
        size: 8.3,
        font: fontBold,
        bold: true,
        colorHex: '#0f172a',
        colorRgb: rgb(0.08, 0.12, 0.2),
        alignRightAtX: 552,
      });

      y -= 16;
    }
  }

  // Closing footer line
  page.drawLine({
    start: { x: 38, y: Math.max(54, y - 4) },
    end: { x: 557, y: Math.max(54, y - 4) },
    thickness: 1,
    color: accent,
  });
  page.drawText(
    sanitizePdfAscii(
      `Generated 100% locally on ${todayIso} via pullMyDesk Ledger  |  Page ${doc.getPageCount()}`
    ),
    { x: 40, y: 28, size: 8, font: fontReg, color: rgb(0.5, 0.56, 0.64) }
  );

  let pdfBytes = await doc.save({ useObjectStreams: true });

  if (options?.includeQrStamp) {
    const qrRes = await stampVectorQrOntoPdf(
      pdfBytes,
      {
        payload: `LOCALPDF-STMT|${ws.schema.countryCode}|${entity.entity_code || entName}|OPEN:${openBalance.toFixed(
          2
        )} ${ws.schema.currency}|${todayIso}`,
        ecc: 'M',
        sizeMm: 18,
        corner: 'bottom-right',
        marginMm: 9,
        darkColorHex: '#0f172a',
        whiteBackdrop: true,
        captionText: 'Statement',
        pageScope: 'last',
      },
      0,
      []
    );
    pdfBytes = qrRes.bytes;
  }

  const slug = entName.replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 26) || 'Entity';
  return {
    pdfBytes,
    fileName: `Statement_${slug}_${todayIso}.pdf`,
    rowCount: statementLines.length,
    closingBalance: Math.round(openBalance * 100) / 100,
  };
}

/* ============================================================================
 * 4. BANK STATEMENT CSV AUTO-RECONCILIATION ENGINE
 * ========================================================================== */
export interface BankTransactionLine {
  id: string;
  date: string; // YYYY-MM-DD
  counterparty: string;
  description: string;
  iban: string;
  amount: number; // Signed: positive = incoming credit, negative = outgoing debit
  reference: string;
}

export interface BankReconciliationMatch {
  bankTx: BankTransactionLine;
  matchedRowId: string; // '' if unmatched
  matchedDocNo: string;
  matchedEntityName: string;
  matchedRowAmount: number;
  confidence: number; // 0..100
  status: 'high' | 'medium' | 'unmatched';
  reasons: string[];
  selectedForReconcile: boolean;
}

function findColumnHeader(headers: string[], patterns: RegExp[]): string | null {
  for (const pat of patterns) {
    const hit = headers.find((h) => pat.test(h.trim()));
    if (hit) return hit;
  }
  return null;
}

export function parseBankStatementCsv(rawCsvText: string): BankTransactionLine[] {
  const { headers, rows } = parseCsvText(rawCsvText);
  if (headers.length === 0 || rows.length === 0) return [];

  const dateCol = findColumnHeader(headers, [
    /^(?:booking\s*date|transaction\s*date|value\s*date|date)$/i,
    /(?:buchungstag|valutadatum|işlem\s*tarihi|islem\s*tarihi|tarih|datum|date)/i,
  ]);
  const counterpartyCol = findColumnHeader(headers, [
    /^(?:counterparty|payee|name|beneficiary|sender|recipient)$/i,
    /(?:begünstigter|auftraggeber|karşı\s*taraf|karsi\s*taraf|alıcı|payee|counterparty|name)/i,
  ]);
  const descCol = findColumnHeader(headers, [
    /^(?:description|memo|reference|details|narrative)$/i,
    /(?:verwendungszweck|açıklama|aciklama|buchungstext|description|memo|details|reference)/i,
  ]);
  const ibanCol = findColumnHeader(headers, [/(?:iban|kontonummer|account\s*no|hesap)/i]);
  const refCol = findColumnHeader(headers, [/(?:ref|dekont|end-to-end|trans.*id|fiş\s*no)/i]);

  const amountCol = findColumnHeader(headers, [
    /^(?:amount|betrag|tutar|value|net\s*amount)$/i,
    /(?:amount|betrag|tutar|summe)/i,
  ]);
  const debitCol = findColumnHeader(headers, [/^(?:debit|borç|borc|soll|money\s*out|withdrawal)$/i]);
  const creditCol = findColumnHeader(headers, [/^(?:credit|alacak|haben|money\s*in|deposit)$/i]);

  const txs: BankTransactionLine[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    let amt = 0;
    if (amountCol && r[amountCol]) {
      amt = parseLocalizedMoney(r[amountCol]) ?? 0;
    } else if (debitCol || creditCol) {
      const deb = debitCol ? Math.abs(parseLocalizedMoney(r[debitCol]) ?? 0) : 0;
      const cred = creditCol ? Math.abs(parseLocalizedMoney(r[creditCol]) ?? 0) : 0;
      amt = cred > 0 ? cred : -deb;
    }
    if (Math.abs(amt) < 0.005) continue;

    const rawDate = (dateCol && r[dateCol]) || '';
    const isoDate = normalizeXmlDateToIso(rawDate) || rawDate.slice(0, 10);
    const counterparty = (counterpartyCol && r[counterpartyCol]) || '';
    const description = (descCol && r[descCol]) || counterparty || `Bank Tx #${i + 1}`;
    const iban = (ibanCol && r[ibanCol]) || '';
    const reference = (refCol && r[refCol]) || `TX-${i + 1}`;

    txs.push({
      id: `btx-${i + 1}-${crypto.randomUUID().slice(0, 6)}`,
      date: isoDate,
      counterparty,
      description,
      iban,
      amount: Math.round(amt * 100) / 100,
      reference,
    });
  }
  return txs;
}

function normToken(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9çğıöşüäöß]+/gi, '');
}

/**
 * Multi-signal greedy 1-to-1 matcher between imported Bank Statement CSV lines
 * and open (`Unpaid` / `Overdue` / `Issued`) rows in `ledger.csv`.
 */
export function matchBankTransactionsToLedger(
  bankTxs: BankTransactionLine[],
  ws: LedgerWorkspaceDoc
): BankReconciliationMatch[] {
  const isPayroll = ws.schema.domain === 'payroll';
  const entityMap = new Map(ws.entities.map((e) => [e.id, e]));

  const openRows = ws.records
    .map((r) => recomputeLedgerRow(r, ws.schema.ledgerColumns))
    .filter((r) => !isRowSettled(r.status) && (r.status || '').toLowerCase() !== 'draft');

  interface CandidatePair {
    txIdx: number;
    row: LedgerRow;
    entityName: string;
    rowAmount: number;
    score: number;
    reasons: string[];
  }

  const allPairs: CandidatePair[] = [];

  bankTxs.forEach((tx, txIdx) => {
    const txAbs = Math.abs(tx.amount);
    const txIsCredit = tx.amount > 0;
    const txHaystack = `${tx.counterparty} ${tx.description} ${tx.iban} ${tx.reference}`;
    const txNorm = normToken(txHaystack);
    const txLower = txHaystack.toLowerCase();
    const txMs = parseIsoDateMs(tx.date);

    for (const row of openRows) {
      const rowAmt = Math.abs(parseNumericCell(row[ws.schema.ledgerTotalKey]));
      if (rowAmt <= 0) continue;

      const rowIsIncome = !isPayroll && (row.direction || '').toLowerCase() === 'income';
      // Direction must align (incoming credit <-> Income; outgoing debit <-> Expense/Payroll)
      if (txIsCredit !== rowIsIncome) continue;

      let score = 0;
      const reasons: string[] = [];

      // 1. Amount signal
      const diff = Math.abs(txAbs - rowAmt);
      if (diff <= 0.02) {
        score += 55;
        reasons.push('Exact amount match');
      } else if (diff / Math.max(1, rowAmt) <= 0.015) {
        score += 30;
        reasons.push('Near amount (±1.5% fee/FX)');
      } else {
        continue; // Skip wildly different amounts
      }

      // 2. Invoice / Document # reference signal
      const docNoNorm = normToken(row.doc_no || '');
      if (docNoNorm.length >= 4 && txNorm.includes(docNoNorm)) {
        score += 35;
        reasons.push(`Ref matched "${row.doc_no}"`);
      }

      // 3. Entity IBAN / Tax ID / Name signal
      const ent = entityMap.get(row.entity_id || '');
      const entName = ent?.[ws.schema.entityPrimaryNameKey] || 'Unassigned';
      if (ent) {
        const entIban = normToken(ent.iban || '');
        if (entIban.length >= 10 && txNorm.includes(entIban)) {
          score += 25;
          reasons.push('IBAN matched');
        } else {
          const words = entName
            .toLowerCase()
            .split(/\s+/)
            .filter((w) => w.length >= 3 && !/^(gmbh|inc|llc|ltd|corp|a\.ş\.|şti)$/i.test(w));
          if (words.length > 0 && words.some((w) => txLower.includes(w))) {
            score += 20;
            reasons.push(`Name matched "${entName}"`);
          }
        }
      }

      // 4. Date proximity signal
      const rowMs = parseIsoDateMs(row.due_date || row.doc_date);
      if (txMs !== null && rowMs !== null) {
        const dayDelta = Math.abs(txMs - rowMs) / 86_400_000;
        if (dayDelta <= 45) {
          score += 10;
          reasons.push(`Date within ${Math.round(dayDelta)}d`);
        }
      }

      const capped = Math.min(100, score);
      if (capped >= 50) {
        allPairs.push({
          txIdx,
          row,
          entityName: entName,
          rowAmount: rowAmt,
          score: capped,
          reasons,
        });
      }
    }
  });

  // Greedy 1-to-1 optimal pairing (highest score first, no double-matching)
  allPairs.sort((a, b) => b.score - a.score);
  const usedTx = new Set<number>();
  const usedRow = new Set<string>();
  const bestByTx = new Map<number, CandidatePair>();

  for (const p of allPairs) {
    if (usedTx.has(p.txIdx) || usedRow.has(p.row.id)) continue;
    usedTx.add(p.txIdx);
    usedRow.add(p.row.id);
    bestByTx.set(p.txIdx, p);
  }

  return bankTxs.map((tx, idx) => {
    const hit = bestByTx.get(idx);
    if (!hit) {
      return {
        bankTx: tx,
        matchedRowId: '',
        matchedDocNo: '',
        matchedEntityName: '',
        matchedRowAmount: 0,
        confidence: 0,
        status: 'unmatched',
        reasons: ['No open ledger row matched'],
        selectedForReconcile: false,
      };
    }
    const status = hit.score >= 75 ? 'high' : 'medium';
    return {
      bankTx: tx,
      matchedRowId: hit.row.id,
      matchedDocNo: hit.row.doc_no || hit.row.period || hit.row.id.slice(0, 8),
      matchedEntityName: hit.entityName,
      matchedRowAmount: hit.rowAmount,
      confidence: hit.score,
      status,
      reasons: hit.reasons,
      selectedForReconcile: status === 'high',
    };
  });
}

export function applyBankReconciliationToRecords(
  records: LedgerRow[],
  matches: BankReconciliationMatch[]
): { updatedRecords: LedgerRow[]; reconciledCount: number } {
  const byRowId = new Map<string, BankReconciliationMatch>();
  for (const m of matches) {
    if (m.selectedForReconcile && m.matchedRowId) {
      byRowId.set(m.matchedRowId, m);
    }
  }
  let reconciledCount = 0;
  const updatedRecords = records.map((r) => {
    const hit = byRowId.get(r.id);
    if (!hit) return r;
    reconciledCount++;
    const tag = `[Bank Paid ${hit.bankTx.date || new Date().toISOString().slice(0, 10)} · ${hit.bankTx.reference}]`;
    const nextNotes = r.notes?.includes(tag) ? r.notes : [r.notes, tag].filter(Boolean).join(' ');
    return {
      ...r,
      status: 'Paid',
      notes: nextNotes,
    };
  });
  return { updatedRecords, reconciledCount };
}

export function generateSampleBankStatementCsvForWorkspace(ws: LedgerWorkspaceDoc): string {
  const entityMap = new Map(ws.entities.map((e) => [e.id, e]));
  const isPayroll = ws.schema.domain === 'payroll';
  const delim = ws.schema.csvDelimiter;
  const today = new Date().toISOString().slice(0, 10);

  const openRows = ws.records
    .map((r) => recomputeLedgerRow(r, ws.schema.ledgerColumns))
    .filter((r) => !isRowSettled(r.status))
    .slice(0, 5);

  const lines = [
    ['Date', 'Counterparty', 'Description', 'IBAN', 'Amount', 'Reference'].join(delim),
  ];

  openRows.forEach((r, idx) => {
    const ent = entityMap.get(r.entity_id || '');
    const entName = ent?.[ws.schema.entityPrimaryNameKey] || 'Counterparty';
    const amt = parseNumericCell(r[ws.schema.ledgerTotalKey]);
    const isIncome = !isPayroll && (r.direction || '').toLowerCase() === 'income';
    const signedAmt = isIncome ? amt.toFixed(2) : (-amt).toFixed(2);
    lines.push(
      [
        r.due_date || r.doc_date || today,
        `"${entName}"`,
        `"SEPA / Wire Settlement ${r.doc_no || r.period || ''}"`,
        ent?.iban || '',
        signedAmt,
        `BNK-${today.replace(/-/g, '')}-${idx + 1}`,
      ].join(delim)
    );
  });

  // Also include 1 unmatched bank fee line to demonstrate realistic review
  lines.push([today, '"Bank Service Fee"', '"Monthly Account Maintenance Fee"', '', '-14.90', 'BNK-FEE-01'].join(delim));
  return lines.join('\r\n');
}
