import { describe, expect, it } from 'vitest';
import {
  COUNTRY_STARTER_LIST,
  createStarterWorkspaceForCountry,
  type LedgerCountryCode,
  type LedgerDomainMode,
} from '../ledgerPresets';
import {
  buildCleanArchivalPdfName,
  buildLedgerFolderSyncFiles,
  evaluateSafeArithmeticFormula,
  exportAccountantCsvBytes,
  exportEntitiesCsvBytes,
  exportLedgerCsvBytes,
  findBestMatchingEntityInText,
  generateBatchPdfsFromLedger,
  mergeDiskFolderFilesIntoWorkspace,
  parseCsvText,
  recomputeLedgerRow,
} from '../ledgerEngine';
import { extractZipEntries } from '../batchEngine';
import { inspectPdfEncryptionState, unlockEncryptedPdfBytes } from '../pdfSecurityEngine';
import { generateLocalSigningCertificate, verifyPdfDigitalSignatures } from '../digitalSignatureEngine';

describe('Phase 21 — CSV Bookkeeping, HR Payroll, 7 Country Packs & Safe Formula Engine', () => {
  it('evaluates arithmetic formulas safely without eval() (precedence, parens, unary, div-by-zero)', () => {
    expect(evaluateSafeArithmeticFormula('net_amount * kdv_rate / 100', { net_amount: 10000, kdv_rate: 20 })).toBe(2000);
    expect(evaluateSafeArithmeticFormula('(a + b) * 2 - c / 4', { a: 10, b: 5, c: 8 })).toBe(28);
    expect(evaluateSafeArithmeticFormula('-x + 100', { x: 35 })).toBe(65);
    expect(evaluateSafeArithmeticFormula('100 / zero_var', { zero_var: 0 })).toBe(0);
    // Malicious JS injection strings must safely never execute and return a finite safe number
    expect(Number.isFinite(evaluateSafeArithmeticFormula('process.exit(1) + 5', {}))).toBe(true);
  });

  it('creates valid editable starter workspaces for all 8 countries (incl. AU) in both Bookkeeping & Payroll modes', () => {
    const countries: LedgerCountryCode[] = ['TR', 'DE', 'US', 'UK', 'FR_EU', 'CA', 'AU', 'CUSTOM'];
    const domains: LedgerDomainMode[] = ['bookkeeping', 'payroll'];

    expect(COUNTRY_STARTER_LIST.length).toBe(8);

    for (const c of countries) {
      for (const d of domains) {
        const ws = createStarterWorkspaceForCountry(c, d);
        expect(ws.entities.length).toBeGreaterThanOrEqual(1);
        expect(ws.records.length).toBeGreaterThanOrEqual(1);

        // Every starter record's formula columns must compute positive finite totals
        const computed = recomputeLedgerRow(ws.records[0], ws.schema.ledgerColumns);
        const total = parseFloat(computed[ws.schema.ledgerTotalKey]);
        expect(Number.isFinite(total)).toBe(true);
        expect(total).toBeGreaterThan(0);
      }
    }

    // Verify Australia Superannuation (11.5%) & Medicare (2%) payroll formulas
    const auPay = createStarterWorkspaceForCountry('AU', 'payroll');
    const auRow = recomputeLedgerRow(
      { id: 'au1', gross_pay: '10000', income_tax: '2000', pension: '0', bonus: '0' },
      auPay.schema.ledgerColumns
    );
    expect(auRow.super_employer).toBe('1150.00');
    expect(auRow.social_sec).toBe('200.00');
    expect(auRow.net_pay).toBe('7800.00');
  });

  it('accurately calculates chained Turkish KDV/Stopaj & Turkish Payroll SGK/Damga formulas', () => {
    const trBook = createStarterWorkspaceForCountry('TR', 'bookkeeping');
    const row = recomputeLedgerRow(
      { id: 'r1', net_amount: '10000', kdv_rate: '20', stopaj_rate: '10' },
      trBook.schema.ledgerColumns
    );
    expect(row.kdv_amount).toBe('2000.00');
    expect(row.stopaj_amount).toBe('1000.00');
    expect(row.gross_total).toBe('11000.00'); // 10000 + 2000 - 1000

    const trPay = createStarterWorkspaceForCountry('TR', 'payroll');
    const payRow = recomputeLedgerRow(
      { id: 'p1', gross_pay: '100000', income_tax: '12000', bonus: '0' },
      trPay.schema.ledgerColumns
    );
    expect(payRow.sgk_emp).toBe('14000.00'); // 14%
    expect(payRow.issizlik_emp).toBe('1000.00'); // 1%
    expect(payRow.stamp_tax).toBe('759.00'); // 0.759%
    expect(payRow.net_pay).toBe('72241.00'); // 100000 - 14000 - 1000 - 12000 - 759
  });

  it('roundtrips international UTF-8 BOM CSV with semicolon and comma delimiters', () => {
    const deWs = createStarterWorkspaceForCountry('DE', 'bookkeeping');
    expect(deWs.schema.csvDelimiter).toBe(';');

    const entitiesBytes = exportEntitiesCsvBytes(deWs);
    // Verify real UTF-8 BOM prefix bytes EF BB BF
    expect(entitiesBytes[0]).toBe(0xef);
    expect(entitiesBytes[1]).toBe(0xbb);
    expect(entitiesBytes[2]).toBe(0xbf);
    const entitiesCsv = new TextDecoder().decode(entitiesBytes);
    const parsedEntities = parseCsvText(entitiesCsv);
    expect(parsedEntities.rows.length).toBe(deWs.entities.length);
    expect(parsedEntities.rows[0].name).toBe(deWs.entities[0].name);

    const ledgerCsv = new TextDecoder().decode(exportLedgerCsvBytes(deWs));
    const parsedLedger = parseCsvText(ledgerCsv);
    expect(parsedLedger.rows.length).toBe(deWs.records.length);

    const datevCsv = new TextDecoder().decode(exportAccountantCsvBytes(deWs));
    expect(datevCsv).toContain('Umsatz');
  });

  it('fuzzy-matches PDF text to entities by Tax ID / IBAN / Name and builds clean archival filenames', () => {
    const trWs = createStarterWorkspaceForCountry('TR', 'bookkeeping');
    const ent = trWs.entities[0];
    const sampleBillText = `FATURA NO: GIB2026000042\nVKN: ${ent.vkn_tckn}\nTOPLAM: 12.000,00 TL`;
    const match = findBestMatchingEntityInText(sampleBillText, trWs.entities, trWs.schema);
    expect(match.entity?.id).toBe(ent.id);
    expect(match.score).toBeGreaterThanOrEqual(80);

    const fileName = buildCleanArchivalPdfName(trWs.records[0], ent, trWs.schema, 'fallback.pdf');
    expect(fileName).toMatch(/\.pdf$/);
    expect(fileName).toContain(ent.entity_code);
  });

  it('batch-generates QR-stamped, X.509-signed, password-encrypted employee pay-stub PDFs into a verifiable .ZIP archive', async () => {
    const usPay = createStarterWorkspaceForCountry('US', 'payroll');
    usPay.entities[0].pdf_password = 'emp-secret-99';

    const cert = await generateLocalSigningCertificate({
      commonName: 'Acme Payroll Authority',
      organization: 'Acme Corp',
      email: 'payroll@acme.local',
      country: 'US',
    });

    const targetIds = [usPay.records[0].id];
    const res = await generateBatchPdfsFromLedger(usPay, targetIds, {
      companyHeader: 'Acme HR Payroll',
      encryptWithEntityPassword: true,
      stampVerificationQr: true,
      signingCertificate: cert,
    });

    expect(res.generatedCount).toBe(1);
    expect(res.qrStampedCount).toBe(1);
    expect(res.signedCount).toBe(1);
    expect(res.encryptedCount).toBe(1);

    const entries = await extractZipEntries(res.zipBytes);
    expect(entries.size).toBe(1);
    const pdfBytes = Array.from(entries.values())[0];

    // Confirm PDF inside the ZIP is ISO 128-bit encrypted, unlocks with employee's password,
    // and retains its valid PKCS#7 / X.509 signature dictionary!
    expect((await inspectPdfEncryptionState(pdfBytes)).isEncrypted).toBe(true);
    const unlocked = await unlockEncryptedPdfBytes(pdfBytes, 'emp-secret-99');
    expect((await inspectPdfEncryptionState(unlocked.bytes)).isEncrypted).toBe(false);
    const sigs = await verifyPdfDigitalSignatures(unlocked.bytes);
    expect(sigs.length).toBe(1);
    expect(sigs[0].signerName).toContain('Acme Payroll Authority');
  });

  it('builds and merges portable Local Disk Folder Sync files (schema.json + CSVs + docs/*.pdf)', async () => {
    const deWs = createStarterWorkspaceForCountry('DE', 'bookkeeping');
    const syncFiles = await buildLedgerFolderSyncFiles(deWs);
    const names = syncFiles.map((f) => f.relPath);
    expect(names).toContain('schema.json');
    expect(names).toContain('entities.csv');
    expect(names).toContain('ledger.csv');
    expect(names.some((n) => n.startsWith('accountant-'))).toBe(true);

    // Simulate editing an entity name externally in Excel/CSV on disk, then reloading into workspace
    const modifiedFiles = syncFiles.map((f) => {
      if (f.relPath !== 'entities.csv') return f;
      const txt = new TextDecoder().decode(f.bytes).replace(deWs.entities[0].name, 'Externally Edited GmbH');
      return { relPath: f.relPath, bytes: new TextEncoder().encode(txt) };
    });

    const merged = await mergeDiskFolderFilesIntoWorkspace(deWs, modifiedFiles);
    expect(merged.workspace.entities[0].name).toBe('Externally Edited GmbH');
    expect(merged.workspace.records.length).toBe(deWs.records.length);
  });
});
