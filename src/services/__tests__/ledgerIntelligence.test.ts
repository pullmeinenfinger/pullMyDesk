import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { attachLocalFilesToPdfBytes } from '../archivalEngine';
import { createStarterWorkspaceForCountry } from '../ledgerPresets';
import { matchPdfBytesToNewLedgerRow, recomputeLedgerRow } from '../ledgerEngine';
import {
  applyBankReconciliationToRecords,
  computeLedgerAnalyticsReport,
  exportAgingReportCsvBytes,
  exportTaxReturnReportCsvBytes,
  generateEntityStatementPdf,
  generateSampleBankStatementCsvForWorkspace,
  matchBankTransactionsToLedger,
  matchStandaloneXmlToNewLedgerRow,
  parseBankStatementCsv,
} from '../ledgerIntelligenceEngine';

describe('Phase 21 Pro — ZUGFeRD/UBL Ingest, Tax & Aging Reports, Account Statements & Bank Reconciliation', () => {
  it('ingests hybrid ZUGFeRD / Factur-X PDFs directly via embedded EN 16931 XML with exact math & entity matching', async () => {
    const deWs = createStarterWorkspaceForCountry('DE', 'bookkeeping');
    const vendor = deWs.entities[1]; // AlpenCloud Hosting AG (ust_idnr: DE310998412)

    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    doc.addPage([595.28, 841.89]).drawText('Visual Invoice Placeholder', { x: 40, y: 780, size: 12, font });
    const basePdf = await doc.save();

    const zugferdXml = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"
  xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter>
      <ram:ID>urn:cen.eu:en16931:2017#compliant#urn:factur-x.eu:1p0:en16931</ram:ID>
    </ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>RE-2026-ZUG-88</ram:ID>
    <ram:IssueDateTime><udt:DateTimeString format="102">20261115</udt:DateTimeString></ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty>
        <ram:Name>${vendor.name}</ram:Name>
        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${vendor.ust_idnr}</ram:ID></ram:SpecifiedTaxRegistration>
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty><ram:Name>Our Company GmbH</ram:Name></ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      <ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${vendor.iban}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount>
      <ram:ApplicableTradeTax><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax>
      <ram:SpecifiedTradePaymentTerms>
        <ram:DueDateDateTime><udt:DateTimeString format="102">20261215</udt:DateTimeString></ram:DueDateDateTime>
      </ram:SpecifiedTradePaymentTerms>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:TaxBasisTotalAmount>2000.00</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount>380.00</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>2380.00</ram:GrandTotalAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;

    const hybridPdf = await attachLocalFilesToPdfBytes(basePdf, [
      { name: 'factur-x.xml', bytes: new TextEncoder().encode(zugferdXml), mimeType: 'application/xml' },
    ]);

    const res = await matchPdfBytesToNewLedgerRow(hybridPdf, 'alpencloud-zugferd.pdf', deWs);
    expect(res.extractionSource).toBe('zugferd-xml');
    expect(res.row.entity_id).toBe(vendor.id);
    expect(res.row.doc_no).toBe('RE-2026-ZUG-88');
    expect(res.row.doc_date).toBe('2026-11-15');
    expect(res.row.due_date).toBe('2026-12-15');
    expect(res.row.direction).toBe('Expense');
    expect(res.row.net_amount).toBe('2000.00');
    expect(res.row.mwst_amount).toBe('380.00');
    expect(res.row.gross_total).toBe('2380.00');
  });

  it('ingests standalone Turkish UBL 2.1 e-Fatura .XML directly into ledger.csv', async () => {
    const trWs = createStarterWorkspaceForCountry('TR', 'bookkeeping');
    const cust = trWs.entities[0]; // Anadolu Teknoloji A.Ş. (Customer)

    const ublXml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ProfileID>TICARIFATURA</cbc:ProfileID>
  <cbc:ID>GIB2026000001234</cbc:ID>
  <cbc:IssueDate>2026-11-20</cbc:IssueDate>
  <cbc:DocumentCurrencyCode>TRY</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party><cac:PartyName><cbc:Name>Bizim Sirket A.S.</cbc:Name></cac:PartyName></cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyIdentification><cbc:ID schemeID="VKN">${cust.vkn_tckn}</cbc:ID></cac:PartyIdentification>
      <cac:PartyName><cbc:Name>${cust.name}</cbc:Name></cac:PartyName>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="TRY">4000.00</cbc:TaxAmount>
    <cac:TaxSubtotal><cac:TaxCategory><cbc:Percent>20</cbc:Percent></cac:TaxCategory></cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:TaxExclusiveAmount currencyID="TRY">20000.00</cbc:TaxExclusiveAmount>
    <cbc:PayableAmount currencyID="TRY">24000.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
</Invoice>`;

    const res = await matchStandaloneXmlToNewLedgerRow(ublXml, 'GIB2026000001234.xml', trWs);
    expect(res.row.entity_id).toBe(cust.id);
    expect(res.row.direction).toBe('Income');
    expect(res.row.doc_no).toBe('GIB2026000001234');
    expect(res.row.kdv_amount).toBe('4000.00');
    expect(res.row.gross_total).toBe('24000.00');
  });

  it('computes Monthly Cashflow, Quarterly Net Tax Payable (Output - Input), and Overdue Aging Buckets accurately', () => {
    const trWs = createStarterWorkspaceForCountry('TR', 'bookkeeping');
    const cId = trWs.entities[0].id;
    const vId = trWs.entities[1].id;

    trWs.records = [
      // Income Q4 (Paid): 10,000 net + 2,000 Output KDV = 12,000
      recomputeLedgerRow(
        {
          id: 'inc-1',
          entity_id: cId,
          doc_date: '2026-10-05',
          due_date: '2026-10-20',
          doc_no: 'INV-100',
          direction: 'Income',
          net_amount: '10000',
          kdv_rate: '20',
          stopaj_rate: '0',
          status: 'Paid',
        },
        trWs.schema.ledgerColumns
      ),
      // Expense Q4 (Unpaid, 15 days overdue vs 2026-12-02): 4,000 net + 800 Input KDV = 4,800
      recomputeLedgerRow(
        {
          id: 'exp-1',
          entity_id: vId,
          doc_date: '2026-11-01',
          due_date: '2026-11-17',
          doc_no: 'BILL-200',
          direction: 'Expense',
          net_amount: '4000',
          kdv_rate: '20',
          stopaj_rate: '0',
          status: 'Unpaid',
        },
        trWs.schema.ledgerColumns
      ),
      // Old Unpaid Income (95 days overdue vs 2026-12-02 -> 90+ bucket): 5,000 net + 1,000 KDV = 6,000
      recomputeLedgerRow(
        {
          id: 'inc-old',
          entity_id: cId,
          doc_date: '2026-08-15',
          due_date: '2026-08-29',
          doc_no: 'INV-050',
          direction: 'Income',
          net_amount: '5000',
          kdv_rate: '20',
          stopaj_rate: '0',
          status: 'Overdue',
        },
        trWs.schema.ledgerColumns
      ),
    ];

    const report = computeLedgerAnalyticsReport(trWs, { referenceDateIso: '2026-12-02' });
    expect(report.totalOutputTax).toBeCloseTo(3000, 2);
    expect(report.totalInputTax).toBeCloseTo(800, 2);
    expect(report.netTaxPayable).toBeCloseTo(2200, 2);
    expect(report.totalOverdueAmount).toBeCloseTo(10800, 2); // 4800 + 6000

    const b130 = report.agingBuckets.find((b) => b.id === '1-30')!;
    const b90 = report.agingBuckets.find((b) => b.id === '90+')!;
    expect(b130.totalCount).toBe(1);
    expect(b130.totalAmount).toBeCloseTo(4800, 2);
    expect(b90.totalCount).toBe(1);
    expect(b90.totalAmount).toBeCloseTo(6000, 2);

    const taxCsv = new TextDecoder().decode(exportTaxReturnReportCsvBytes(trWs, report));
    expect(taxCsv).toContain('2026-Q4');
    const agingCsv = new TextDecoder().decode(exportAgingReportCsvBytes(trWs, report));
    expect(agingCsv).toContain('INV-050');
  });

  it('generates multi-page Per-Entity Statement of Account (Cari Ekstre) PDF with QR stamp & accurate closing balance', async () => {
    const deWs = createStarterWorkspaceForCountry('DE', 'bookkeeping');
    const cust = deWs.entities[0];
    // Add 42 records for this customer to force multi-page statement pagination
    deWs.records = Array.from({ length: 42 }, (_, i) =>
      recomputeLedgerRow(
        {
          id: `r-${i}`,
          entity_id: cust.id,
          doc_date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
          due_date: `2026-02-${String((i % 28) + 1).padStart(2, '0')}`,
          doc_no: `INV-2026-${String(i + 1).padStart(3, '0')}`,
          direction: 'Income',
          net_amount: '100',
          mwst_rate: '19',
          skonto: '0',
          status: i < 40 ? 'Paid' : 'Unpaid', // Last 2 unpaid -> 2 * 119 = 238.00 open balance
        },
        deWs.schema.ledgerColumns
      )
    );

    const stmt = await generateEntityStatementPdf(deWs, cust.id, {
      companyHeader: 'LocalPDF Finance GmbH',
      includeQrStamp: true,
    });
    expect(stmt.rowCount).toBe(42);
    expect(stmt.closingBalance).toBeCloseTo(238, 2);
    const outDoc = await PDFDocument.load(stmt.pdfBytes);
    expect(outDoc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it('parses international Bank CSVs (single signed & split Debit/Credit), fuzzy-matches 1-to-1, and reconciles Paid status', () => {
    const trWs = createStarterWorkspaceForCountry('TR', 'bookkeeping');
    const cust = trWs.entities[0];
    const vend = trWs.entities[1];

    trWs.records = [
      recomputeLedgerRow(
        {
          id: 'open-inc',
          entity_id: cust.id,
          doc_date: '2026-11-25',
          due_date: '2026-12-01',
          doc_no: 'INV-2026-777',
          direction: 'Income',
          net_amount: '10000',
          kdv_rate: '20',
          stopaj_rate: '0',
          status: 'Unpaid',
        },
        trWs.schema.ledgerColumns
      ),
      recomputeLedgerRow(
        {
          id: 'open-exp',
          entity_id: vend.id,
          doc_date: '2026-11-26',
          due_date: '2026-12-02',
          doc_no: 'BULUT-99',
          direction: 'Expense',
          net_amount: '2500',
          kdv_rate: '20',
          stopaj_rate: '0',
          status: 'Unpaid',
        },
        trWs.schema.ledgerColumns
      ),
    ];

    // Turkish bank CSV using semicolon delimiter + split Borç / Alacak columns!
    const turkishBankCsv = [
      'İşlem Tarihi;Karşı Taraf;Açıklama;Karşı IBAN;Borç;Alacak;Dekont No',
      `01.12.2026;${cust.name};Fatura ödemesi INV-2026-777;${cust.iban};;12.000,00;DK-101`,
      `02.12.2026;${vend.name};Sunucu faturası BULUT-99;${vend.iban};3.000,00;;DK-102`,
      '02.12.2026;Banka Masrafı;EFT Ücreti;;25,00;;DK-103',
    ].join('\r\n');

    const txs = parseBankStatementCsv(turkishBankCsv);
    expect(txs.length).toBe(3);
    expect(txs[0].amount).toBeCloseTo(12000, 2);
    expect(txs[1].amount).toBeCloseTo(-3000, 2);

    const matches = matchBankTransactionsToLedger(txs, trWs);
    expect(matches[0].matchedRowId).toBe('open-inc');
    expect(matches[0].status).toBe('high');
    expect(matches[1].matchedRowId).toBe('open-exp');
    expect(matches[1].status).toBe('high');
    expect(matches[2].status).toBe('unmatched');

    const applied = applyBankReconciliationToRecords(trWs.records, matches);
    expect(applied.reconciledCount).toBe(2);
    expect(applied.updatedRecords.every((r) => r.status === 'Paid')).toBe(true);
    expect(applied.updatedRecords[0].notes).toContain('Bank Paid');

    // Also verify built-in demo bank CSV generator produces parseable matching lines
    const demoCsv = generateSampleBankStatementCsvForWorkspace(trWs);
    expect(parseBankStatementCsv(demoCsv).length).toBeGreaterThanOrEqual(2);
  });
});
