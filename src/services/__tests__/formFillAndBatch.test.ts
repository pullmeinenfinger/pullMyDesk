import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { FormAutofillProfile, PdfFormFieldItem } from '../../types/pdf';
import {
  applyFormFieldsToPdf,
  autofillFormFieldsFromProfile,
  batchFillPdfFromCsvRows,
  exportFormFieldsToJson,
  formatTodayForStamp,
  generateFormCsvTemplate,
  importFormFieldsFromJson,
  inspectPdfFormFields,
  parseFormBatchCsv,
} from '../formEngine';
import { extractZipEntries } from '../batchEngine';

async function makeAcroFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('EMPLOYEE ONBOARDING FORM', { x: 48, y: 780, size: 16, font });

  const form = doc.getForm();
  const fullName = form.createTextField('Full_Name');
  fullName.addToPage(page, { x: 50, y: 700, width: 220, height: 24 });

  const email = form.createTextField('Email');
  email.addToPage(page, { x: 50, y: 660, width: 220, height: 24 });

  const signDate = form.createTextField('Signed_Date');
  signDate.addToPage(page, { x: 50, y: 620, width: 140, height: 24 });

  const agree = form.createCheckBox('Agree_Terms');
  agree.addToPage(page, { x: 50, y: 580, width: 18, height: 18 });

  return doc.save();
}

async function makeFlatPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('FLAT NON-FILLABLE QUESTIONNAIRE', { x: 48, y: 780, size: 14, font });
  return doc.save();
}

describe('Quick Fill & Sign Stamps, Autofill Profile & Form JSON / CSV Batch Fill', () => {
  it('renders Quick Fill & Sign vector stamps (check, cross, dot, date, initials, text) cleanly onto flat PDFs', async () => {
    const flatPdf = await makeFlatPdf();
    const stamps: PdfFormFieldItem[] = [
      {
        id: 's1',
        name: 'check_1',
        pageIndex: 0,
        kind: 'stamp',
        isNewField: true,
        xPercent: 10,
        yPercent: 20,
        widthPercent: 3,
        heightPercent: 2.5,
        textValue: '',
        checked: false,
        options: [],
        multiline: false,
        readOnly: false,
        stampPreset: 'check',
        stampColor: '#047857',
      },
      {
        id: 's2',
        name: 'cross_2',
        pageIndex: 0,
        kind: 'stamp',
        isNewField: true,
        xPercent: 16,
        yPercent: 20,
        widthPercent: 3,
        heightPercent: 2.5,
        textValue: '',
        checked: false,
        options: [],
        multiline: false,
        readOnly: false,
        stampPreset: 'cross',
        stampColor: '#b91c1c',
      },
      {
        id: 's3',
        name: 'dot_3',
        pageIndex: 0,
        kind: 'stamp',
        isNewField: true,
        xPercent: 22,
        yPercent: 20,
        widthPercent: 2.8,
        heightPercent: 2.4,
        textValue: '',
        checked: false,
        options: [],
        multiline: false,
        readOnly: false,
        stampPreset: 'dot',
        stampColor: '#0f172a',
      },
      {
        id: 's4',
        name: 'date_4',
        pageIndex: 0,
        kind: 'stamp',
        isNewField: true,
        xPercent: 30,
        yPercent: 20,
        widthPercent: 15,
        heightPercent: 3,
        textValue: formatTodayForStamp('eu', new Date(2026, 11, 2)),
        checked: false,
        options: [],
        multiline: false,
        readOnly: false,
        stampPreset: 'date',
        stampColor: '#1d4ed8',
      },
      {
        id: 's5',
        name: 'initials_5',
        pageIndex: 0,
        kind: 'stamp',
        isNewField: true,
        xPercent: 50,
        yPercent: 20,
        widthPercent: 8,
        heightPercent: 3,
        textValue: 'AL',
        checked: false,
        options: [],
        multiline: false,
        readOnly: false,
        stampPreset: 'initials',
        stampColor: '#0f172a',
      },
    ];

    const stampedBytes = await applyFormFieldsToPdf(flatPdf, stamps, true);
    expect(stampedBytes.byteLength).toBeGreaterThan(flatPdf.byteLength);
    const reloaded = await PDFDocument.load(stampedBytes);
    expect(reloaded.getPageCount()).toBe(1);
    expect(formatTodayForStamp('iso', new Date(2026, 11, 2))).toBe('2026-12-02');
    expect(formatTodayForStamp('us', new Date(2026, 11, 2))).toBe('12/02/2026');
    expect(formatTodayForStamp('eu', new Date(2026, 11, 2))).toBe('02.12.2026');
  });

  it('auto-fills matching fields from local profile and roundtrips Form Data JSON snapshots', async () => {
    const formPdf = await makeAcroFormPdf();
    const detected = await inspectPdfFormFields(formPdf);
    expect(detected.length).toBe(4);

    const profile: FormAutofillProfile = {
      fullName: 'Ada Lovelace',
      firstName: 'Ada',
      lastName: 'Lovelace',
      initials: 'AL',
      email: 'ada@engines.uk',
      phone: '+44 20 7946 0199',
      company: 'Analytical Engines Ltd',
      jobTitle: 'Lead Mathematician',
      address: '12 St James Square',
      city: 'London',
      postalCode: 'SW1Y 4LB',
      country: 'UK',
      taxId: 'GB123456789',
      dateFormat: 'iso',
    };

    const auto = autofillFormFieldsFromProfile(detected, profile, new Date(2026, 11, 2));
    expect(auto.filledCount).toBe(3); // Full_Name, Email, Signed_Date
    expect(auto.nextFields.find((f) => f.name === 'Full_Name')?.textValue).toBe('Ada Lovelace');
    expect(auto.nextFields.find((f) => f.name === 'Email')?.textValue).toBe('ada@engines.uk');
    expect(auto.nextFields.find((f) => f.name === 'Signed_Date')?.textValue).toBe('2026-12-02');

    // Toggle checkbox and export JSON
    const withCheck = auto.nextFields.map((f) =>
      f.name === 'Agree_Terms' ? { ...f, checked: true } : f
    );
    const json = exportFormFieldsToJson(withCheck, 'onboarding.pdf');
    expect(json).toContain('localpdf-form-data-v1');
    expect(json).toContain('Ada Lovelace');

    // Restore into blank detected fields (including case/underscore-insensitive flat JSON!)
    const imported = importFormFieldsFromJson(detected, json);
    expect(imported.matchedCount).toBe(4);
    expect(imported.nextFields.find((f) => f.name === 'Full_Name')?.textValue).toBe('Ada Lovelace');
    expect(imported.nextFields.find((f) => f.name === 'Agree_Terms')?.checked).toBe(true);

    // Flat JSON with relaxed key casing & string boolean coercion
    const flatImport = importFormFieldsFromJson(
      detected,
      JSON.stringify({ fullname: 'Grace Hopper', agreeterms: 'yes' })
    );
    expect(flatImport.matchedCount).toBe(2);
    expect(flatImport.nextFields.find((f) => f.name === 'Full_Name')?.textValue).toBe('Grace Hopper');
    expect(flatImport.nextFields.find((f) => f.name === 'Agree_Terms')?.checked).toBe(true);
  });

  it('generates CSV template, parses quoted/semicolon CSV, and batch-fills N personalized PDFs into a .ZIP', async () => {
    const formPdf = await makeAcroFormPdf();
    const detected = await inspectPdfFormFields(formPdf);

    const templateCsv = generateFormCsvTemplate(detected);
    expect(templateCsv).toContain('Full_Name');
    expect(templateCsv).toContain('Agree_Terms');

    const batchCsv = [
      'Full_Name;Email;Signed_Date;Agree_Terms',
      '"Lovelace, Ada";ada@engines.uk;2026-12-02;true',
      'Grace Hopper;grace@navy.mil;2026-12-02;yes',
      'Alan Turing;alan@bletchley.uk;2026-12-02;false',
    ].join('\r\n');

    const parsed = parseFormBatchCsv(batchCsv);
    expect(parsed.delimiter).toBe(';');
    expect(parsed.rows.length).toBe(3);
    expect(parsed.rows[0].Full_Name).toBe('Lovelace, Ada');

    // Batch generate fillable PDFs into .ZIP so we can inspect exact written AcroForm values inside each PDF!
    const batchOut = await batchFillPdfFromCsvRows(formPdf, detected, parsed.rows, {
      baseFileName: 'Onboarding.pdf',
      filenameColumn: 'Full_Name',
      flatten: false,
    });

    expect(batchOut.generatedCount).toBe(3);
    expect(batchOut.fileNames[0]).toBe('Onboarding_Lovelace_Ada.pdf');
    expect(batchOut.fileNames[1]).toBe('Onboarding_Grace_Hopper.pdf');
    expect(batchOut.fileNames[2]).toBe('Onboarding_Alan_Turing.pdf');

    const entries = await extractZipEntries(batchOut.zipBytes);
    expect(entries.size).toBe(3);

    const gracePdf = entries.get('Onboarding_Grace_Hopper.pdf')!;
    const graceFields = await inspectPdfFormFields(gracePdf);
    expect(graceFields.find((f) => f.name === 'Full_Name')?.textValue).toBe('Grace Hopper');
    expect(graceFields.find((f) => f.name === 'Email')?.textValue).toBe('grace@navy.mil');
    expect(graceFields.find((f) => f.name === 'Agree_Terms')?.checked).toBe(true);

    const alanPdf = entries.get('Onboarding_Alan_Turing.pdf')!;
    const alanFields = await inspectPdfFormFields(alanPdf);
    expect(alanFields.find((f) => f.name === 'Full_Name')?.textValue).toBe('Alan Turing');
    expect(alanFields.find((f) => f.name === 'Agree_Terms')?.checked).toBe(false);
  });
});
