/* ============================================================================
 * Phase 21 — 1-Click Pre-Made Country Starter Packs & Schema Definitions
 * Copy-on-Create Editable Presets (TR, DE/DACH, US, UK, FR/EU, CA, Custom)
 * Supporting Both Country-Agnostic Bookkeeping & Personnel / Pay-Stub HR Mode
 * ========================================================================== */

export type LedgerCountryCode = 'TR' | 'DE' | 'US' | 'UK' | 'FR_EU' | 'CA' | 'AU' | 'CUSTOM';
export type LedgerDomainMode = 'bookkeeping' | 'payroll';
export type LedgerColType = 'text' | 'number' | 'currency' | 'date' | 'select' | 'formula' | 'password';

export interface LedgerColumnDef {
  key: string;
  label: string;
  type: LedgerColType;
  options?: string[]; // For 'select'
  formula?: string; // Safe arithmetic expression referencing other column keys e.g. "net_amount * vat_rate / 100"
  defaultValue?: string;
  widthPx?: number;
  required?: boolean;
}

export interface AccountantExportMapping {
  formatName: string; // e.g., "DATEV Buchungsstapel CSV", "QuickBooks CSV", "Logo / Luca / Paraşüt CSV"
  delimiter: ',' | ';';
  columns: { header: string; sourceKey: string; fallback?: string }[];
}

export interface LedgerWorkspaceSchema {
  countryCode: LedgerCountryCode;
  countryLabel: string;
  domain: LedgerDomainMode;
  currency: string;
  currencySymbol: string;
  csvDelimiter: ',' | ';';
  decimalSeparator: '.' | ',';
  dateFormat: 'YYYY-MM-DD' | 'DD.MM.YYYY' | 'MM/DD/YYYY' | 'DD/MM/YYYY';
  entityTableName: string; // e.g. "Customers & Vendors" or "Employees & Staff"
  ledgerTableName: string; // e.g. "Bills & Invoices Ledger" or "Monthly Pay Stubs Ledger"
  entityPrimaryNameKey: string; // e.g. "name" or "full_name"
  entityMatchKeys: string[]; // Ordered priority keys for fuzzy PDF matching (Tax ID, IBAN, National ID, Name)
  ledgerTotalKey: string; // Primary total column for KPI cards (e.g. "gross_total" or "net_pay")
  ledgerNetKey: string; // Secondary net/gross base column (e.g. "net_amount" or "gross_pay")
  ledgerTaxKey?: string; // Optional tax summary column
  entityColumns: LedgerColumnDef[];
  ledgerColumns: LedgerColumnDef[];
  accountantExport: AccountantExportMapping;
}

export interface LedgerRow {
  id: string;
  [key: string]: string;
}

export interface LedgerWorkspaceDoc {
  id: string;
  name: string;
  schema: LedgerWorkspaceSchema;
  entities: LedgerRow[];
  records: LedgerRow[];
  updatedAt: number;
}

export interface CountryStarterMeta {
  code: LedgerCountryCode;
  flag: string;
  name: string;
  currency: string;
  csvHint: string;
  bookkeepingSummary: string;
  payrollSummary: string;
}

export const COUNTRY_STARTER_LIST: CountryStarterMeta[] = [
  {
    code: 'TR',
    flag: '🇹🇷',
    name: 'Türkiye',
    currency: 'TRY ₺',
    csvHint: '; delimiter · DD.MM.YYYY',
    bookkeepingSummary: 'VKN/TCKN, Vergi Dairesi, KDV (20/10/1%), Stopaj, Logo/Luca CSV',
    payrollSummary: 'TCKN, SGK No, Brüt → SGK 14% + İşsizlik 1% + GV + Damga 0.759% → Net',
  },
  {
    code: 'DE',
    flag: '🇩🇪',
    name: 'Germany / DACH',
    currency: 'EUR €',
    csvHint: '; delimiter · DD.MM.YYYY',
    bookkeepingSummary: 'USt-IdNr., Steuernummer, MwSt (19/7/0%), §13b, DATEV CSV',
    payrollSummary: 'Steuer-ID, Steuerklasse I–VI, SV-Nr., Brutto → Lohnsteuer/SV → Netto',
  },
  {
    code: 'US',
    flag: '🇺🇸',
    name: 'United States',
    currency: 'USD $',
    csvHint: ', delimiter · MM/DD/YYYY',
    bookkeepingSummary: 'EIN/SSN, State, 1099-NEC Flag, Sales Tax %, QuickBooks CSV',
    payrollSummary: 'SSN, W-4 Status, Gross → Fed + State + SS 6.2% + Medicare 1.45% → Net',
  },
  {
    code: 'UK',
    flag: '🇬🇧',
    name: 'United Kingdom',
    currency: 'GBP £',
    csvHint: ', delimiter · DD/MM/YYYY',
    bookkeepingSummary: 'GB VAT No, Company Reg, VAT (20/5/0%), CIS, Xero/Sage CSV',
    payrollSummary: 'NI Number, PAYE Tax Code (1257L), Gross → PAYE + NI + Pension → Net',
  },
  {
    code: 'FR_EU',
    flag: '🇫🇷',
    name: 'France / EU General',
    currency: 'EUR €',
    csvHint: '; delimiter · DD/MM/YYYY',
    bookkeepingSummary: 'SIRET/SIREN, TVA Intra, TVA (20/10/5.5%), Autoliquidation',
    payrollSummary: 'NIR/SSN, Salaire Brut → Cotisations + Impôt à la source → Net',
  },
  {
    code: 'CA',
    flag: '🇨🇦',
    name: 'Canada',
    currency: 'CAD $',
    csvHint: ', delimiter · YYYY-MM-DD',
    bookkeepingSummary: 'BN / GST-HST No, Province, GST/HST + PST/QST, QuickBooks CSV',
    payrollSummary: 'SIN, Province, Gross → Fed/Prov Tax + CPP/QPP + EI → Net Pay',
  },
  {
    code: 'AU',
    flag: '🇦🇺',
    name: 'Australia',
    currency: 'AUD $',
    csvHint: ', delimiter · DD/MM/YYYY',
    bookkeepingSummary: 'ABN / ACN, GST (10% / 0% Free), BAS Export, Xero / MYOB AU CSV',
    payrollSummary: 'TFN, Super Fund, Gross → PAYG Withholding + Super 11.5% (Info) → Net Pay',
  },
  {
    code: 'CUSTOM',
    flag: '🌐',
    name: 'International Custom',
    currency: 'USD $',
    csvHint: ', delimiter · YYYY-MM-DD',
    bookkeepingSummary: 'Clean universal Customers/Vendors ↔ Bills/Invoices CSV schema',
    payrollSummary: 'Clean universal Employees ↔ Pay Stubs / Contracts CSV schema',
  },
];

/* ============================================================================
 * Country Preset Factory (Returns a Fresh Editable Copy for User Workspaces)
 * ========================================================================== */
export function buildCountrySchemaPreset(
  country: LedgerCountryCode,
  domain: LedgerDomainMode
): LedgerWorkspaceSchema {
  if (country === 'TR') {
    if (domain === 'payroll') {
      return {
        countryCode: 'TR',
        countryLabel: '🇹🇷 Türkiye',
        domain: 'payroll',
        currency: 'TRY',
        currencySymbol: '₺',
        csvDelimiter: ';',
        decimalSeparator: ',',
        dateFormat: 'DD.MM.YYYY',
        entityTableName: 'Personel Listesi (Employees)',
        ledgerTableName: 'Maaş Bordrosu & Pay Stubs',
        entityPrimaryNameKey: 'full_name',
        entityMatchKeys: ['tckn', 'sgk_no', 'iban', 'full_name', 'entity_code'],
        ledgerTotalKey: 'net_pay',
        ledgerNetKey: 'gross_pay',
        ledgerTaxKey: 'income_tax',
        entityColumns: [
          { key: 'entity_code', label: 'Sicil No', type: 'text', widthPx: 95, required: true },
          { key: 'full_name', label: 'Ad Soyad', type: 'text', widthPx: 170, required: true },
          { key: 'tckn', label: 'TCKN', type: 'text', widthPx: 120 },
          { key: 'sgk_no', label: 'SGK Sicil No', type: 'text', widthPx: 120 },
          { key: 'department', label: 'Departman', type: 'text', widthPx: 120 },
          { key: 'role', label: 'Unvan / Görev', type: 'text', widthPx: 130 },
          { key: 'iban', label: 'TR IBAN', type: 'text', widthPx: 180 },
          { key: 'base_salary', label: 'Brüt Maaş (₺)', type: 'currency', widthPx: 110, defaultValue: '45000' },
          { key: 'pdf_password', label: 'Bordro PDF Şifresi', type: 'password', widthPx: 115 },
        ],
        ledgerColumns: [
          { key: 'period', label: 'Dönem (YYYY-MM)', type: 'text', widthPx: 110, defaultValue: '2026-12' },
          { key: 'doc_date', label: 'Tarih', type: 'date', widthPx: 105 },
          { key: 'gross_pay', label: 'Brüt Ücret', type: 'currency', widthPx: 105, defaultValue: '45000' },
          { key: 'sgk_emp', label: 'SGK İşçi (14%)', type: 'formula', formula: 'gross_pay * 0.14', widthPx: 105 },
          { key: 'issizlik_emp', label: 'İşsizlik (1%)', type: 'formula', formula: 'gross_pay * 0.01', widthPx: 95 },
          { key: 'income_tax', label: 'Gelir Vergisi', type: 'currency', widthPx: 105, defaultValue: '4200' },
          { key: 'stamp_tax', label: 'Damga (0.759%)', type: 'formula', formula: 'gross_pay * 0.00759', widthPx: 105 },
          { key: 'bonus', label: 'Prim / Yol / Yemek', type: 'currency', widthPx: 115, defaultValue: '0' },
          {
            key: 'net_pay',
            label: 'Net Ödenen (₺)',
            type: 'formula',
            formula: 'gross_pay - sgk_emp - issizlik_emp - income_tax - stamp_tax + bonus',
            widthPx: 115,
          },
          { key: 'status', label: 'Durum', type: 'select', options: ['Issued', 'Paid', 'Signed', 'Draft'], defaultValue: 'Issued', widthPx: 95 },
          { key: 'notes', label: 'Not', type: 'text', widthPx: 140 },
        ],
        accountantExport: {
          formatName: 'TR Bordro / Logo-Luca CSV',
          delimiter: ';',
          columns: [
            { header: 'Donem', sourceKey: 'period' },
            { header: 'SicilNo', sourceKey: 'entity.entity_code' },
            { header: 'AdSoyad', sourceKey: 'entity.full_name' },
            { header: 'TCKN', sourceKey: 'entity.tckn' },
            { header: 'BrutUcret', sourceKey: 'gross_pay' },
            { header: 'SGKIsci', sourceKey: 'sgk_emp' },
            { header: 'GelirVergisi', sourceKey: 'income_tax' },
            { header: 'DamgaVergisi', sourceKey: 'stamp_tax' },
            { header: 'NetMaas', sourceKey: 'net_pay' },
            { header: 'IBAN', sourceKey: 'entity.iban' },
            { header: 'PDF_Belge', sourceKey: 'pdf_file' },
          ],
        },
      };
    }

    return {
      countryCode: 'TR',
      countryLabel: '🇹🇷 Türkiye',
      domain: 'bookkeeping',
      currency: 'TRY',
      currencySymbol: '₺',
      csvDelimiter: ';',
      decimalSeparator: ',',
      dateFormat: 'DD.MM.YYYY',
      entityTableName: 'Cari Hesaplar (Müşteri & Tedarikçi)',
      ledgerTableName: 'Fatura & Fiş Defteri',
      entityPrimaryNameKey: 'name',
      entityMatchKeys: ['vkn_tckn', 'iban', 'name', 'entity_code'],
      ledgerTotalKey: 'gross_total',
      ledgerNetKey: 'net_amount',
      ledgerTaxKey: 'kdv_amount',
      entityColumns: [
        { key: 'entity_code', label: 'Cari Kodu', type: 'text', widthPx: 95, required: true },
        { key: 'name', label: 'Unvan / Firma Adı', type: 'text', widthPx: 185, required: true },
        { key: 'role', label: 'Tip', type: 'select', options: ['Customer', 'Vendor', 'Both'], defaultValue: 'Vendor', widthPx: 95 },
        { key: 'vkn_tckn', label: 'VKN / TCKN', type: 'text', widthPx: 120 },
        { key: 'vergi_dairesi', label: 'Vergi Dairesi', type: 'text', widthPx: 130 },
        { key: 'iban', label: 'TR IBAN', type: 'text', widthPx: 185 },
        { key: 'email', label: 'E-Posta', type: 'text', widthPx: 150 },
        { key: 'pdf_password', label: 'PDF Şifre (Ops.)', type: 'password', widthPx: 105 },
      ],
      ledgerColumns: [
        { key: 'doc_date', label: 'Fatura Tarihi', type: 'date', widthPx: 105 },
        { key: 'due_date', label: 'Vade Tarihi', type: 'date', widthPx: 105 },
        { key: 'doc_no', label: 'Fatura / e-Arşiv No', type: 'text', widthPx: 135 },
        { key: 'direction', label: 'Yön', type: 'select', options: ['Expense', 'Income'], defaultValue: 'Expense', widthPx: 95 },
        { key: 'net_amount', label: 'Matrah (KDV Hariç)', type: 'currency', widthPx: 115, defaultValue: '0' },
        { key: 'kdv_rate', label: 'KDV %', type: 'select', options: ['20', '10', '1', '0'], defaultValue: '20', widthPx: 75 },
        { key: 'kdv_amount', label: 'KDV Tutarı', type: 'formula', formula: 'net_amount * kdv_rate / 100', widthPx: 105 },
        { key: 'stopaj_rate', label: 'Stopaj %', type: 'select', options: ['0', '20', '15', '10'], defaultValue: '0', widthPx: 80 },
        { key: 'stopaj_amount', label: 'Stopaj Tutarı', type: 'formula', formula: 'net_amount * stopaj_rate / 100', widthPx: 105 },
        {
          key: 'gross_total',
          label: 'Genel Toplam (₺)',
          type: 'formula',
          formula: 'net_amount + kdv_amount - stopaj_amount',
          widthPx: 120,
        },
        { key: 'status', label: 'Durum', type: 'select', options: ['Unpaid', 'Paid', 'Overdue'], defaultValue: 'Unpaid', widthPx: 95 },
        { key: 'notes', label: 'Açıklama', type: 'text', widthPx: 150 },
      ],
      accountantExport: {
        formatName: 'Logo / Luca / Paraşüt CSV',
        delimiter: ';',
        columns: [
          { header: 'Tarih', sourceKey: 'doc_date' },
          { header: 'BelgeNo', sourceKey: 'doc_no' },
          { header: 'CariKodu', sourceKey: 'entity.entity_code' },
          { header: 'CariUnvan', sourceKey: 'entity.name' },
          { header: 'VKN_TCKN', sourceKey: 'entity.vkn_tckn' },
          { header: 'VergiDairesi', sourceKey: 'entity.vergi_dairesi' },
          { header: 'Tur', sourceKey: 'direction' },
          { header: 'Matrah', sourceKey: 'net_amount' },
          { header: 'KDV_Oran', sourceKey: 'kdv_rate' },
          { header: 'KDV_Tutar', sourceKey: 'kdv_amount' },
          { header: 'Stopaj', sourceKey: 'stopaj_amount' },
          { header: 'GenelToplam', sourceKey: 'gross_total' },
          { header: 'Durum', sourceKey: 'status' },
          { header: 'PDF_Dosya', sourceKey: 'pdf_file' },
        ],
      },
    };
  }

  if (country === 'DE') {
    if (domain === 'payroll') {
      return {
        countryCode: 'DE',
        countryLabel: '🇩🇪 Germany / DACH',
        domain: 'payroll',
        currency: 'EUR',
        currencySymbol: '€',
        csvDelimiter: ';',
        decimalSeparator: ',',
        dateFormat: 'DD.MM.YYYY',
        entityTableName: 'Mitarbeiterstamm (Employees)',
        ledgerTableName: 'Lohnabrechnungen (Pay Stubs)',
        entityPrimaryNameKey: 'full_name',
        entityMatchKeys: ['steuer_id', 'sv_nummer', 'iban', 'full_name', 'entity_code'],
        ledgerTotalKey: 'net_pay',
        ledgerNetKey: 'gross_pay',
        ledgerTaxKey: 'lohnsteuer',
        entityColumns: [
          { key: 'entity_code', label: 'Personal-Nr.', type: 'text', widthPx: 95, required: true },
          { key: 'full_name', label: 'Vor- & Nachname', type: 'text', widthPx: 170, required: true },
          { key: 'steuer_id', label: 'Steuer-ID', type: 'text', widthPx: 120 },
          { key: 'steuerklasse', label: 'Steuerklasse', type: 'select', options: ['I', 'II', 'III', 'IV', 'V', 'VI'], defaultValue: 'I', widthPx: 90 },
          { key: 'sv_nummer', label: 'SV-Nummer', type: 'text', widthPx: 125 },
          { key: 'krankenkasse', label: 'Krankenkasse', type: 'text', widthPx: 120 },
          { key: 'iban', label: 'IBAN', type: 'text', widthPx: 175 },
          { key: 'base_salary', label: 'Brutto (€)', type: 'currency', widthPx: 100, defaultValue: '4200' },
          { key: 'pdf_password', label: 'PDF-Passwort', type: 'password', widthPx: 110 },
        ],
        ledgerColumns: [
          { key: 'period', label: 'Abrechnungsmonat', type: 'text', widthPx: 115, defaultValue: '2026-12' },
          { key: 'doc_date', label: 'Datum', type: 'date', widthPx: 100 },
          { key: 'gross_pay', label: 'Bruttolohn (€)', type: 'currency', widthPx: 105, defaultValue: '4200' },
          { key: 'lohnsteuer', label: 'Lohnsteuer', type: 'currency', widthPx: 100, defaultValue: '620' },
          { key: 'sv_abzug', label: 'KV/RV/AV/PV (~20%)', type: 'formula', formula: 'gross_pay * 0.205', widthPx: 125 },
          { key: 'bonus', label: 'Zuschläge / Bonus', type: 'currency', widthPx: 110, defaultValue: '0' },
          {
            key: 'net_pay',
            label: 'Nettolohn (€)',
            type: 'formula',
            formula: 'gross_pay - lohnsteuer - sv_abzug + bonus',
            widthPx: 115,
          },
          { key: 'status', label: 'Status', type: 'select', options: ['Issued', 'Paid', 'Signed', 'Draft'], defaultValue: 'Issued', widthPx: 95 },
          { key: 'notes', label: 'Hinweis', type: 'text', widthPx: 135 },
        ],
        accountantExport: {
          formatName: 'DATEV Lohn & Gehalt CSV',
          delimiter: ';',
          columns: [
            { header: 'Monat', sourceKey: 'period' },
            { header: 'Personalnummer', sourceKey: 'entity.entity_code' },
            { header: 'Mitarbeiter', sourceKey: 'entity.full_name' },
            { header: 'Steuerklasse', sourceKey: 'entity.steuerklasse' },
            { header: 'Brutto', sourceKey: 'gross_pay' },
            { header: 'Lohnsteuer', sourceKey: 'lohnsteuer' },
            { header: 'Sozialversicherung', sourceKey: 'sv_abzug' },
            { header: 'Netto', sourceKey: 'net_pay' },
            { header: 'IBAN', sourceKey: 'entity.iban' },
            { header: 'BelegPDF', sourceKey: 'pdf_file' },
          ],
        },
      };
    }

    return {
      countryCode: 'DE',
      countryLabel: '🇩🇪 Germany / DACH',
      domain: 'bookkeeping',
      currency: 'EUR',
      currencySymbol: '€',
      csvDelimiter: ';',
      decimalSeparator: ',',
      dateFormat: 'DD.MM.YYYY',
      entityTableName: 'Kunden & Lieferanten (Debitoren/Kreditoren)',
      ledgerTableName: 'Rechnungsbuch (Belege)',
      entityPrimaryNameKey: 'name',
      entityMatchKeys: ['ust_idnr', 'steuernummer', 'iban', 'name', 'entity_code'],
      ledgerTotalKey: 'gross_total',
      ledgerNetKey: 'net_amount',
      ledgerTaxKey: 'mwst_amount',
      entityColumns: [
        { key: 'entity_code', label: 'Konto-Nr.', type: 'text', widthPx: 95, required: true },
        { key: 'name', label: 'Firma / Name', type: 'text', widthPx: 185, required: true },
        { key: 'role', label: 'Typ', type: 'select', options: ['Customer', 'Vendor', 'Both'], defaultValue: 'Vendor', widthPx: 95 },
        { key: 'ust_idnr', label: 'USt-IdNr.', type: 'text', widthPx: 125 },
        { key: 'steuernummer', label: 'Steuernummer', type: 'text', widthPx: 120 },
        { key: 'iban', label: 'IBAN', type: 'text', widthPx: 180 },
        { key: 'email', label: 'E-Mail', type: 'text', widthPx: 145 },
        { key: 'pdf_password', label: 'PDF-Passwort', type: 'password', widthPx: 105 },
      ],
      ledgerColumns: [
        { key: 'doc_date', label: 'Belegdatum', type: 'date', widthPx: 105 },
        { key: 'due_date', label: 'Fällig am', type: 'date', widthPx: 105 },
        { key: 'doc_no', label: 'Rechnungs-Nr.', type: 'text', widthPx: 130 },
        { key: 'direction', label: 'Typ', type: 'select', options: ['Expense', 'Income'], defaultValue: 'Expense', widthPx: 90 },
        { key: 'net_amount', label: 'Netto (€)', type: 'currency', widthPx: 105, defaultValue: '0' },
        { key: 'mwst_rate', label: 'MwSt %', type: 'select', options: ['19', '7', '0'], defaultValue: '19', widthPx: 75 },
        { key: 'mwst_amount', label: 'MwSt (€)', type: 'formula', formula: 'net_amount * mwst_rate / 100', widthPx: 100 },
        { key: 'skonto', label: 'Skonto (€)', type: 'currency', widthPx: 90, defaultValue: '0' },
        {
          key: 'gross_total',
          label: 'Brutto (€)',
          type: 'formula',
          formula: 'net_amount + mwst_amount - skonto',
          widthPx: 110,
        },
        { key: 'tax_rule', label: 'Steuerregel', type: 'select', options: ['Standard', '§13b Reverse Charge', '§19 Kleinunternehmer'], defaultValue: 'Standard', widthPx: 140 },
        { key: 'status', label: 'Status', type: 'select', options: ['Unpaid', 'Paid', 'Overdue'], defaultValue: 'Unpaid', widthPx: 95 },
        { key: 'notes', label: 'Buchungstext', type: 'text', widthPx: 150 },
      ],
      accountantExport: {
        formatName: 'DATEV Buchungsstapel CSV',
        delimiter: ';',
        columns: [
          { header: 'Umsatz (ohne Soll/Haben-Kz)', sourceKey: 'gross_total' },
          { header: 'Soll/Haben-Kennzeichen', sourceKey: 'direction' },
          { header: 'WKZ Umsatz', sourceKey: 'currency', fallback: 'EUR' },
          { header: 'Konto', sourceKey: 'entity.entity_code' },
          { header: 'Belegdatum', sourceKey: 'doc_date' },
          { header: 'Belegfeld 1', sourceKey: 'doc_no' },
          { header: 'Buchungstext', sourceKey: 'entity.name' },
          { header: 'Netto', sourceKey: 'net_amount' },
          { header: 'MwSt_Prozent', sourceKey: 'mwst_rate' },
          { header: 'MwSt_Betrag', sourceKey: 'mwst_amount' },
          { header: 'USt-IdNr', sourceKey: 'entity.ust_idnr' },
          { header: 'Beleglink', sourceKey: 'pdf_file' },
        ],
      },
    };
  }

  if (country === 'US') {
    if (domain === 'payroll') {
      return {
        countryCode: 'US',
        countryLabel: '🇺🇸 United States',
        domain: 'payroll',
        currency: 'USD',
        currencySymbol: '$',
        csvDelimiter: ',',
        decimalSeparator: '.',
        dateFormat: 'MM/DD/YYYY',
        entityTableName: 'Employees & 1099 Contractors',
        ledgerTableName: 'Payroll & Pay Stubs Ledger',
        entityPrimaryNameKey: 'full_name',
        entityMatchKeys: ['ssn_last4', 'entity_code', 'full_name'],
        ledgerTotalKey: 'net_pay',
        ledgerNetKey: 'gross_pay',
        ledgerTaxKey: 'fed_tax',
        entityColumns: [
          { key: 'entity_code', label: 'Emp ID', type: 'text', widthPx: 90, required: true },
          { key: 'full_name', label: 'Full Name', type: 'text', widthPx: 170, required: true },
          { key: 'ssn_last4', label: 'SSN / EIN', type: 'text', widthPx: 110 },
          { key: 'w4_status', label: 'W-4 Filing', type: 'select', options: ['Single', 'Married', 'Head of Household', '1099-NEC'], defaultValue: 'Single', widthPx: 115 },
          { key: 'department', label: 'Department', type: 'text', widthPx: 120 },
          { key: 'base_salary', label: 'Pay Period Gross ($)', type: 'currency', widthPx: 125, defaultValue: '3500' },
          { key: 'pdf_password', label: 'Pay Stub Password', type: 'password', widthPx: 115 },
        ],
        ledgerColumns: [
          { key: 'period', label: 'Pay Period', type: 'text', widthPx: 110, defaultValue: '2026-12' },
          { key: 'doc_date', label: 'Pay Date', type: 'date', widthPx: 100 },
          { key: 'gross_pay', label: 'Gross Pay ($)', type: 'currency', widthPx: 105, defaultValue: '3500' },
          { key: 'fed_tax', label: 'Fed Withholding', type: 'currency', widthPx: 110, defaultValue: '420' },
          { key: 'state_tax', label: 'State Tax', type: 'currency', widthPx: 95, defaultValue: '150' },
          { key: 'social_sec', label: 'Social Sec (6.2%)', type: 'formula', formula: 'gross_pay * 0.062', widthPx: 115 },
          { key: 'medicare', label: 'Medicare (1.45%)', type: 'formula', formula: 'gross_pay * 0.0145', widthPx: 115 },
          { key: 'deduction_401k', label: '401(k) / Health', type: 'currency', widthPx: 105, defaultValue: '150' },
          {
            key: 'net_pay',
            label: 'Net Pay ($)',
            type: 'formula',
            formula: 'gross_pay - fed_tax - state_tax - social_sec - medicare - deduction_401k',
            widthPx: 110,
          },
          { key: 'status', label: 'Status', type: 'select', options: ['Issued', 'Paid', 'Signed', 'Draft'], defaultValue: 'Issued', widthPx: 95 },
          { key: 'notes', label: 'Memo', type: 'text', widthPx: 130 },
        ],
        accountantExport: {
          formatName: 'QuickBooks Payroll CSV',
          delimiter: ',',
          columns: [
            { header: 'PayPeriod', sourceKey: 'period' },
            { header: 'PayDate', sourceKey: 'doc_date' },
            { header: 'EmployeeID', sourceKey: 'entity.entity_code' },
            { header: 'EmployeeName', sourceKey: 'entity.full_name' },
            { header: 'GrossPay', sourceKey: 'gross_pay' },
            { header: 'FederalTax', sourceKey: 'fed_tax' },
            { header: 'StateTax', sourceKey: 'state_tax' },
            { header: 'FICA_SS', sourceKey: 'social_sec' },
            { header: 'FICA_Medicare', sourceKey: 'medicare' },
            { header: 'NetPay', sourceKey: 'net_pay' },
            { header: 'PayStubPDF', sourceKey: 'pdf_file' },
          ],
        },
      };
    }

    return {
      countryCode: 'US',
      countryLabel: '🇺🇸 United States',
      domain: 'bookkeeping',
      currency: 'USD',
      currencySymbol: '$',
      csvDelimiter: ',',
      decimalSeparator: '.',
      dateFormat: 'MM/DD/YYYY',
      entityTableName: 'Customers & Vendors',
      ledgerTableName: 'Bills, Receipts & Invoices',
      entityPrimaryNameKey: 'name',
      entityMatchKeys: ['ein_ssn', 'name', 'entity_code'],
      ledgerTotalKey: 'gross_total',
      ledgerNetKey: 'net_amount',
      ledgerTaxKey: 'sales_tax_amount',
      entityColumns: [
        { key: 'entity_code', label: 'Account ID', type: 'text', widthPx: 95, required: true },
        { key: 'name', label: 'Company / Name', type: 'text', widthPx: 185, required: true },
        { key: 'role', label: 'Type', type: 'select', options: ['Customer', 'Vendor', 'Both'], defaultValue: 'Vendor', widthPx: 95 },
        { key: 'ein_ssn', label: 'EIN / TIN', type: 'text', widthPx: 115 },
        { key: 'state', label: 'State', type: 'text', widthPx: 75 },
        { key: 'track_1099', label: '1099-NEC', type: 'select', options: ['No', 'Yes'], defaultValue: 'No', widthPx: 85 },
        { key: 'email', label: 'Email', type: 'text', widthPx: 150 },
        { key: 'pdf_password', label: 'PDF Pass (Opt.)', type: 'password', widthPx: 105 },
      ],
      ledgerColumns: [
        { key: 'doc_date', label: 'Date', type: 'date', widthPx: 105 },
        { key: 'due_date', label: 'Due Date', type: 'date', widthPx: 105 },
        { key: 'doc_no', label: 'Invoice / Bill #', type: 'text', widthPx: 125 },
        { key: 'direction', label: 'Type', type: 'select', options: ['Expense', 'Income'], defaultValue: 'Expense', widthPx: 95 },
        { key: 'net_amount', label: 'Subtotal ($)', type: 'currency', widthPx: 105, defaultValue: '0' },
        { key: 'sales_tax_rate', label: 'Sales Tax %', type: 'number', widthPx: 90, defaultValue: '8.25' },
        { key: 'sales_tax_amount', label: 'Sales Tax ($)', type: 'formula', formula: 'net_amount * sales_tax_rate / 100', widthPx: 105 },
        {
          key: 'gross_total',
          label: 'Total ($)',
          type: 'formula',
          formula: 'net_amount + sales_tax_amount',
          widthPx: 110,
        },
        { key: 'status', label: 'Status', type: 'select', options: ['Unpaid', 'Paid', 'Overdue'], defaultValue: 'Unpaid', widthPx: 95 },
        { key: 'notes', label: 'Category / Memo', type: 'text', widthPx: 155 },
      ],
      accountantExport: {
        formatName: 'QuickBooks Online CSV',
        delimiter: ',',
        columns: [
          { header: 'Date', sourceKey: 'doc_date' },
          { header: 'Due Date', sourceKey: 'due_date' },
          { header: 'Ref No', sourceKey: 'doc_no' },
          { header: 'Name', sourceKey: 'entity.name' },
          { header: 'EIN', sourceKey: 'entity.ein_ssn' },
          { header: 'Type', sourceKey: 'direction' },
          { header: 'Subtotal', sourceKey: 'net_amount' },
          { header: 'Sales Tax', sourceKey: 'sales_tax_amount' },
          { header: 'Amount', sourceKey: 'gross_total' },
          { header: 'Status', sourceKey: 'status' },
          { header: 'Memo', sourceKey: 'notes' },
          { header: 'Attachment', sourceKey: 'pdf_file' },
        ],
      },
    };
  }

  // UK, FR_EU, CA, and CUSTOM share clean country-tailored configurations
  const cfg =
    country === 'UK'
      ? {
          label: '🇬🇧 United Kingdom',
          currency: 'GBP',
          sym: '£',
          delim: ',' as const,
          dec: '.' as const,
          dateFmt: 'DD/MM/YYYY' as const,
          taxIdLabel: 'GB VAT / Reg No',
          hrIdLabel: 'NI Number',
          hrExtraLabel: 'PAYE Code',
          hrExtraDef: '1257L',
          taxName: 'VAT',
          taxOpts: ['20', '5', '0'],
          taxDef: '20',
          exportName: 'Xero / Sage UK CSV',
        }
      : country === 'FR_EU'
        ? {
            label: '🇫🇷 France / EU General',
            currency: 'EUR',
            sym: '€',
            delim: ';' as const,
            dec: ',' as const,
            dateFmt: 'DD/MM/YYYY' as const,
            taxIdLabel: 'SIRET / TVA Intra',
            hrIdLabel: 'NIR / Social ID',
            hrExtraLabel: 'Contract Type',
            hrExtraDef: 'CDI',
            taxName: 'TVA',
            taxOpts: ['20', '10', '5.5', '0'],
            taxDef: '20',
            exportName: 'EU / FEC-Style CSV',
          }
        : country === 'CA'
          ? {
              label: '🇨🇦 Canada',
              currency: 'CAD',
              sym: '$',
              delim: ',' as const,
              dec: '.' as const,
              dateFmt: 'YYYY-MM-DD' as const,
              taxIdLabel: 'BN / GST-HST No',
              hrIdLabel: 'SIN (Last 3)',
              hrExtraLabel: 'Province',
              hrExtraDef: 'ON',
              taxName: 'GST/HST',
              taxOpts: ['13', '15', '5', '0'],
              taxDef: '13',
              exportName: 'QuickBooks Canada CSV',
            }
          : country === 'AU'
            ? {
                label: '🇦🇺 Australia',
                currency: 'AUD',
                sym: 'A$',
                delim: ',' as const,
                dec: '.' as const,
                dateFmt: 'DD/MM/YYYY' as const,
                taxIdLabel: 'ABN / ACN',
                hrIdLabel: 'TFN (Last 3)',
                hrExtraLabel: 'Super Fund',
                hrExtraDef: 'AustralianSuper',
                taxName: 'GST',
                taxOpts: ['10', '0'],
                taxDef: '10',
                exportName: 'Xero / MYOB Australia CSV',
              }
            : {
                label: '🌐 International Custom',
              currency: 'USD',
              sym: '$',
              delim: ',' as const,
              dec: '.' as const,
              dateFmt: 'YYYY-MM-DD' as const,
              taxIdLabel: 'Tax / Business ID',
              hrIdLabel: 'National / Emp ID',
              hrExtraLabel: 'Tax Group',
              hrExtraDef: 'Standard',
              taxName: 'Tax',
              taxOpts: ['0', '5', '10', '15', '20'],
              taxDef: '10',
              exportName: 'Universal Accounting CSV',
            };

  if (domain === 'payroll') {
    return {
      countryCode: country,
      countryLabel: cfg.label,
      domain: 'payroll',
      currency: cfg.currency,
      currencySymbol: cfg.sym,
      csvDelimiter: cfg.delim,
      decimalSeparator: cfg.dec,
      dateFormat: cfg.dateFmt,
      entityTableName: 'Personnel Directory (Employees)',
      ledgerTableName: 'Pay Stubs & Payroll Ledger',
      entityPrimaryNameKey: 'full_name',
      entityMatchKeys: ['national_id', 'iban', 'full_name', 'entity_code'],
      ledgerTotalKey: 'net_pay',
      ledgerNetKey: 'gross_pay',
      ledgerTaxKey: 'income_tax',
      entityColumns: [
        { key: 'entity_code', label: 'Emp ID', type: 'text', widthPx: 90, required: true },
        { key: 'full_name', label: 'Full Name', type: 'text', widthPx: 170, required: true },
        { key: 'national_id', label: cfg.hrIdLabel, type: 'text', widthPx: 120 },
        { key: 'tax_code', label: cfg.hrExtraLabel, type: 'text', widthPx: 100, defaultValue: cfg.hrExtraDef },
        { key: 'department', label: 'Department', type: 'text', widthPx: 120 },
        { key: 'iban', label: 'Bank / IBAN', type: 'text', widthPx: 165 },
        { key: 'base_salary', label: `Base Gross (${cfg.sym})`, type: 'currency', widthPx: 110, defaultValue: '3800' },
        { key: 'pdf_password', label: 'Pay Stub Password', type: 'password', widthPx: 115 },
      ],
      ledgerColumns: [
        { key: 'period', label: 'Period (YYYY-MM)', type: 'text', widthPx: 110, defaultValue: '2026-12' },
        { key: 'doc_date', label: 'Pay Date', type: 'date', widthPx: 100 },
        { key: 'gross_pay', label: `Gross (${cfg.sym})`, type: 'currency', widthPx: 105, defaultValue: '3800' },
        { key: 'income_tax', label: country === 'AU' ? 'PAYG Withholding' : 'Income Tax', type: 'currency', widthPx: 115, defaultValue: '550' },
        {
          key: 'social_sec',
          label: country === 'AU' ? 'Medicare / Levy (2%)' : 'Social / NI / CPP',
          type: 'formula',
          formula: country === 'AU' ? 'gross_pay * 0.02' : 'gross_pay * 0.12',
          widthPx: 125,
        },
        ...(country === 'AU'
          ? [
              {
                key: 'super_employer',
                label: 'Employer Super (11.5%)',
                type: 'formula' as const,
                formula: 'gross_pay * 0.115',
                widthPx: 135,
              },
            ]
          : []),
        { key: 'pension', label: country === 'AU' ? 'Salary Sacrifice' : 'Pension / Other', type: 'currency', widthPx: 105, defaultValue: '120' },
        { key: 'bonus', label: 'Bonus', type: 'currency', widthPx: 90, defaultValue: '0' },
        {
          key: 'net_pay',
          label: `Net Pay (${cfg.sym})`,
          type: 'formula',
          formula: 'gross_pay - income_tax - social_sec - pension + bonus',
          widthPx: 115,
        },
        { key: 'status', label: 'Status', type: 'select', options: ['Issued', 'Paid', 'Signed', 'Draft'], defaultValue: 'Issued', widthPx: 95 },
        { key: 'notes', label: 'Notes', type: 'text', widthPx: 135 },
      ],
      accountantExport: {
        formatName: `${cfg.exportName} (Payroll)`,
        delimiter: cfg.delim,
        columns: [
          { header: 'Period', sourceKey: 'period' },
          { header: 'EmpID', sourceKey: 'entity.entity_code' },
          { header: 'FullName', sourceKey: 'entity.full_name' },
          { header: 'NationalID', sourceKey: 'entity.national_id' },
          { header: 'GrossPay', sourceKey: 'gross_pay' },
          { header: 'IncomeTax', sourceKey: 'income_tax' },
          { header: 'SocialSecurity', sourceKey: 'social_sec' },
          { header: 'NetPay', sourceKey: 'net_pay' },
          { header: 'PayStubPDF', sourceKey: 'pdf_file' },
        ],
      },
    };
  }

  return {
    countryCode: country,
    countryLabel: cfg.label,
    domain: 'bookkeeping',
    currency: cfg.currency,
    currencySymbol: cfg.sym,
    csvDelimiter: cfg.delim,
    decimalSeparator: cfg.dec,
    dateFormat: cfg.dateFmt,
    entityTableName: 'Customers & Vendors',
    ledgerTableName: 'Bills & Invoices Ledger',
    entityPrimaryNameKey: 'name',
    entityMatchKeys: ['tax_id', 'iban', 'name', 'entity_code'],
    ledgerTotalKey: 'gross_total',
    ledgerNetKey: 'net_amount',
    ledgerTaxKey: 'tax_amount',
    entityColumns: [
      { key: 'entity_code', label: 'Entity Code', type: 'text', widthPx: 95, required: true },
      { key: 'name', label: 'Name / Company', type: 'text', widthPx: 185, required: true },
      { key: 'role', label: 'Role', type: 'select', options: ['Customer', 'Vendor', 'Both'], defaultValue: 'Vendor', widthPx: 95 },
      { key: 'tax_id', label: cfg.taxIdLabel, type: 'text', widthPx: 130 },
      { key: 'iban', label: 'IBAN / Account', type: 'text', widthPx: 175 },
      { key: 'email', label: 'Email', type: 'text', widthPx: 145 },
      { key: 'pdf_password', label: 'PDF Pass (Opt.)', type: 'password', widthPx: 105 },
    ],
    ledgerColumns: [
      { key: 'doc_date', label: 'Date', type: 'date', widthPx: 105 },
      { key: 'due_date', label: 'Due Date', type: 'date', widthPx: 105 },
      { key: 'doc_no', label: 'Invoice / Ref #', type: 'text', widthPx: 130 },
      { key: 'direction', label: 'Type', type: 'select', options: ['Expense', 'Income'], defaultValue: 'Expense', widthPx: 95 },
      { key: 'net_amount', label: `Net (${cfg.sym})`, type: 'currency', widthPx: 105, defaultValue: '0' },
      { key: 'tax_rate', label: `${cfg.taxName} %`, type: 'select', options: cfg.taxOpts, defaultValue: cfg.taxDef, widthPx: 80 },
      { key: 'tax_amount', label: `${cfg.taxName} (${cfg.sym})`, type: 'formula', formula: 'net_amount * tax_rate / 100', widthPx: 105 },
      { key: 'withholding', label: 'Withholding', type: 'currency', widthPx: 95, defaultValue: '0' },
      {
        key: 'gross_total',
        label: `Total (${cfg.sym})`,
        type: 'formula',
        formula: 'net_amount + tax_amount - withholding',
        widthPx: 115,
      },
      { key: 'status', label: 'Status', type: 'select', options: ['Unpaid', 'Paid', 'Overdue'], defaultValue: 'Unpaid', widthPx: 95 },
      { key: 'notes', label: 'Description / Category', type: 'text', widthPx: 155 },
    ],
    accountantExport: {
      formatName: cfg.exportName,
      delimiter: cfg.delim,
      columns: [
        { header: 'Date', sourceKey: 'doc_date' },
        { header: 'DueDate', sourceKey: 'due_date' },
        { header: 'DocNo', sourceKey: 'doc_no' },
        { header: 'EntityCode', sourceKey: 'entity.entity_code' },
        { header: 'EntityName', sourceKey: 'entity.name' },
        { header: 'TaxID', sourceKey: 'entity.tax_id' },
        { header: 'Direction', sourceKey: 'direction' },
        { header: 'Net', sourceKey: 'net_amount' },
        { header: 'TaxRate', sourceKey: 'tax_rate' },
        { header: 'TaxAmount', sourceKey: 'tax_amount' },
        { header: 'GrossTotal', sourceKey: 'gross_total' },
        { header: 'Status', sourceKey: 'status' },
        { header: 'LinkedPDF', sourceKey: 'pdf_file' },
      ],
    },
  };
}

export function createStarterWorkspaceForCountry(
  country: LedgerCountryCode,
  domain: LedgerDomainMode,
  customName?: string
): LedgerWorkspaceDoc {
  const schema = buildCountrySchemaPreset(country, domain);
  const today = new Date().toISOString().slice(0, 10);
  const name =
    customName?.trim() ||
    `${schema.countryLabel} — ${domain === 'payroll' ? 'Personnel & Pay Stubs' : 'Bookkeeping Ledger'}`;

  // Seed 2 realistic starter entities + 1 sample record so the user sees live formulas immediately
  const e1Id = crypto.randomUUID();
  const e2Id = crypto.randomUUID();

  const entities: LedgerRow[] =
    domain === 'payroll'
      ? [
          {
            id: e1Id,
            entity_code: 'EMP-001',
            full_name: country === 'TR' ? 'Ayşe Yılmaz' : country === 'DE' ? 'Lukas Weber' : 'Jordan Taylor',
            tckn: '12345678901',
            steuer_id: '86 095 742 719',
            steuerklasse: 'I',
            ssn_last4: '4821',
            w4_status: 'Single',
            national_id: 'AB123456C',
            tax_code: '1257L',
            department: 'Engineering',
            role: 'Senior Engineer',
            iban: country === 'TR' ? 'TR33 0006 1005 1978 6457 8413 26' : 'DE89 3704 0044 0532 0130 00',
            base_salary: country === 'TR' ? '65000' : '4800',
            pdf_password: '',
          },
          {
            id: e2Id,
            entity_code: 'EMP-002',
            full_name: country === 'TR' ? 'Mehmet Kaya' : country === 'DE' ? 'Hannah Fischer' : 'Alex Morgan',
            tckn: '98765432109',
            steuer_id: '42 184 991 305',
            steuerklasse: 'III',
            ssn_last4: '9104',
            w4_status: 'Married',
            national_id: 'CD987654A',
            tax_code: '1257L',
            department: 'Operations',
            role: 'Operations Lead',
            iban: country === 'TR' ? 'TR12 0001 0017 4556 1234 5678 90' : 'DE12 5001 0517 0648 4898 90',
            base_salary: country === 'TR' ? '52000' : '4100',
            pdf_password: '',
          },
        ]
      : [
          {
            id: e1Id,
            entity_code: 'CUST-001',
            name:
              country === 'TR'
                ? 'Anadolu Teknoloji A.Ş.'
                : country === 'DE'
                  ? 'RheinWerk GmbH'
                  : 'Northstar Systems Inc.',
            role: 'Customer',
            vkn_tckn: '1234567890',
            vergi_dairesi: 'Kadıköy',
            ust_idnr: 'DE298451203',
            steuernummer: '143/123/45678',
            ein_ssn: '47-1928374',
            state: 'CA',
            track_1099: 'No',
            tax_id: country === 'UK' ? 'GB123456789' : 'FR40303265045',
            iban: country === 'TR' ? 'TR33 0006 1005 1978 6457 8413 26' : 'DE89 3704 0044 0532 0130 00',
            email: 'billing@example-client.com',
            pdf_password: '',
          },
          {
            id: e2Id,
            entity_code: 'VEND-001',
            name:
              country === 'TR'
                ? 'Boğaziçi Bulut Ltd. Şti.'
                : country === 'DE'
                  ? 'AlpenCloud Hosting AG'
                  : 'Summit Office Supplies LLC',
            role: 'Vendor',
            vkn_tckn: '9876543210',
            vergi_dairesi: 'Beşiktaş',
            ust_idnr: 'DE310998412',
            steuernummer: '201/445/11290',
            ein_ssn: '82-6610492',
            state: 'NY',
            track_1099: 'Yes',
            tax_id: country === 'UK' ? 'GB987654321' : 'FR82451900211',
            iban: country === 'TR' ? 'TR12 0001 0017 4556 1234 5678 90' : 'DE12 5001 0517 0648 4898 90',
            email: 'ap@example-vendor.com',
            pdf_password: '',
          },
        ];

  const sampleRecord: LedgerRow = {
    id: crypto.randomUUID(),
    entity_id: e1Id,
    doc_date: today,
    due_date: today,
    doc_no: domain === 'payroll' ? 'PAY-2026-12-001' : 'INV-2026-001',
    period: today.slice(0, 7),
    direction: 'Income',
    net_amount: country === 'TR' ? '25000' : '1500',
    gross_pay: country === 'TR' ? '65000' : '4800',
    income_tax: country === 'TR' ? '7200' : '680',
    lohnsteuer: '720',
    fed_tax: '580',
    state_tax: '190',
    deduction_401k: '200',
    pension: '150',
    bonus: '0',
    kdv_rate: '20',
    stopaj_rate: '0',
    mwst_rate: '19',
    skonto: '0',
    tax_rule: 'Standard',
    sales_tax_rate: '8.25',
    tax_rate: schema.ledgerColumns.find((c) => c.key === 'tax_rate')?.defaultValue || '20',
    withholding: '0',
    status: domain === 'payroll' ? 'Issued' : 'Unpaid',
    notes: domain === 'payroll' ? 'Monthly Salary Slip' : 'Consulting Services',
    pdf_file: '',
    pdf_sha256: '',
  };

  return {
    id: crypto.randomUUID(),
    name,
    schema,
    entities,
    records: [sampleRecord],
    updatedAt: Date.now(),
  };
}
