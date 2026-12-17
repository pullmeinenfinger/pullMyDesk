import { describe, it, expect } from 'vitest';
import * as pdfjsLib from 'pdfjs-dist';
import { createBlankPdfBytes } from '../documentTabsEngine';
import {
  BUILTIN_NOTO_SANS_ID,
  deleteVaultFont,
  hasNonWinAnsiChars,
  importFontFileToVault,
  inspectFontBytes,
  loadAllVaultFonts,
} from '../fontVaultEngine';
import { commitPageEditsToPdf } from '../directEditEngine';
import {
  applyFormFieldsToPdf,
  batchFillPdfFromCsvRows,
  inspectPdfFormFields,
} from '../formEngine';
import type { EditableTextObject, PdfFormFieldItem, VaultFontEntry } from '../../types/pdf';

const NOTO_SANS_URL = new URL('../../../public/fonts/NotoSans-Regular.ttf', import.meta.url);
const NOTO_SERIF_URL = new URL('../../../public/fonts/NotoSerif-Regular.ttf', import.meta.url);

async function loadLocalTtf(fileUrl: URL): Promise<Uint8Array> {
  const fsSpec = 'node:fs';
  const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
    readFileSync: (url: URL) => Uint8Array;
  };
  const buf = fsMod.readFileSync(fileUrl);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

async function extractPdfTextWithPdfJs(pdfBytes: Uint8Array): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    useWorkerFetch: false,
    isEvalSupported: false,
  });
  const proxy = await loadingTask.promise;
  let allText = '';
  for (let p = 1; p <= proxy.numPages; p++) {
    const page = await proxy.getPage(p);
    const tc = await page.getTextContent();
    allText += tc.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
  }
  await proxy.destroy();
  return allText;
}

describe('True Custom .TTF / .OTF Unicode Font Vault & Vector PDF Embedding', () => {
  it('inspectFontBytes accurately parses bundled Noto Sans & Noto Serif TTF tables & Unicode script badges', async () => {
    const sansBytes = await loadLocalTtf(NOTO_SANS_URL);
    const serifBytes = await loadLocalTtf(NOTO_SERIF_URL);

    const sansMeta = inspectFontBytes(sansBytes, 'NotoSans-Regular.ttf');
    expect(sansMeta.format).toBe('ttf');
    expect(sansMeta.familyName).toContain('Noto Sans');
    expect(sansMeta.glyphCount).toBeGreaterThan(2000);
    expect(sansMeta.weightClass).toBe(400);
    expect(sansMeta.isItalic).toBe(false);
    expect(sansMeta.scripts).toEqual(
      expect.arrayContaining(['latin', 'turkish', 'central-eu', 'greek', 'cyrillic', 'currency'])
    );

    const serifMeta = inspectFontBytes(serifBytes, 'NotoSerif-Regular.ttf');
    expect(serifMeta.format).toBe('ttf');
    expect(serifMeta.familyName).toContain('Noto Serif');
    expect(serifMeta.scripts).toContain('turkish');

    // Rejects WOFF2 cleanly with actionable message
    const fakeWoff2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(() => inspectFontBytes(fakeWoff2, 'brand.woff2')).toThrow(/WOFF/i);

    expect(hasNonWinAnsiChars('Hello World 123')).toBe(false);
    expect(hasNonWinAnsiChars('İstanbul Şişli ğĞıİ ₺')).toBe(true);
  });

  it('imports, lists, and deletes custom .TTF fonts cleanly in the Font Vault', async () => {
    const sansBytes = await loadLocalTtf(NOTO_SANS_URL);
    const imported = await importFontFileToVault('Corporate-Brand-Sans.ttf', sansBytes);
    expect(imported.source).toBe('imported');
    expect(imported.format).toBe('ttf');
    expect(imported.bytes?.byteLength).toBe(sansBytes.byteLength);

    const allAfterImport = await loadAllVaultFonts();
    expect(allAfterImport.some((f) => f.id === imported.id)).toBe(true);

    await deleteVaultFont(imported.id);
    const allAfterDelete = await loadAllVaultFonts();
    expect(allAfterDelete.some((f) => f.id === imported.id)).toBe(false);
  });

  it('Direct Edit embeds real searchable vector CIDFont Unicode (Turkish, German, Greek, Cyrillic, ₺€)', async () => {
    const basePdf = await createBlankPdfBytes('Unicode-Edit-Test.pdf');
    const sansBytes = await loadLocalTtf(NOTO_SANS_URL);

    const vaultFonts: VaultFontEntry[] = [
      {
        id: BUILTIN_NOTO_SANS_ID,
        familyName: 'Noto Sans',
        subfamilyName: 'Regular',
        displayName: 'Noto Sans',
        postScriptName: 'NotoSans-Regular',
        fileName: 'NotoSans-Regular.ttf',
        format: 'ttf',
        source: 'builtin',
        cssFamily: 'LocalPdfFont_test_noto',
        byteLength: sansBytes.byteLength,
        glyphCount: 3741,
        weightClass: 400,
        isItalic: false,
        scripts: ['latin', 'turkish', 'greek', 'cyrillic', 'currency'],
        addedAt: 0,
        bytes: sansBytes,
      },
    ];

    const unicodeSample = 'İstanbul Şişli ğĞşŞıİ · München Straße €2.450 · ΩΔΣ · Документ · ₺15.000';
    const textEl: EditableTextObject = {
      id: 'txt-unicode-1',
      pageIndex: 0,
      kind: 'text',
      isOriginalPdfObject: false,
      isModified: true,
      isDeleted: false,
      zIndex: 12,
      origXPercent: 0,
      origYPercent: 0,
      origWidthPercent: 0,
      origHeightPercent: 0,
      origBgRgb: [1, 1, 1],
      xPercent: 8,
      yPercent: 12,
      widthPercent: 84,
      heightPercent: 18,
      rotationDeg: 0,
      opacity: 1,
      text: unicodeSample,
      originalText: '',
      fontFamily: 'sans',
      // Intentionally leave customFontId unset to also verify Auto-Unicode fallback!
      bold: false,
      italic: false,
      fontSizePt: 13,
      lineHeightRatio: 1.3,
      align: 'left',
      colorHex: '#0f172a',
    };

    const editedPdf = await commitPageEditsToPdf(basePdf, 0, [textEl], {
      vaultFonts,
      defaultUnicodeFontId: BUILTIN_NOTO_SANS_ID,
      autoUnicodeFallback: true,
    });

    const extracted = await extractPdfTextWithPdfJs(editedPdf);
    expect(extracted).toContain('İstanbul');
    expect(extracted).toContain('Şişli');
    expect(extracted).toContain('ğĞşŞıİ');
    expect(extracted).toContain('München');
    expect(extracted).toContain('Straße');
    expect(extracted).toContain('ΩΔΣ');
    expect(extracted).toContain('Документ');
    expect(extracted).toContain('₺15.000');
  });

  it('Forms, Quick Stamps & CSV Batch Fill preserve true Unicode without WinAnsi transliteration', async () => {
    const basePdf = await createBlankPdfBytes('Unicode-Form-Test.pdf');
    const sansBytes = await loadLocalTtf(NOTO_SANS_URL);

    const fields: PdfFormFieldItem[] = [
      {
        id: 'f-name',
        name: 'Applicant_Name',
        pageIndex: 0,
        kind: 'text',
        isNewField: true,
        xPercent: 10,
        yPercent: 15,
        widthPercent: 55,
        heightPercent: 6,
        textValue: 'Özgür Çağlar — İstanbul Şişli ₺4.800',
        checked: false,
        options: [],
        multiline: false,
        readOnly: false,
      },
      {
        id: 'f-stamp',
        name: 'note_stamp_1',
        pageIndex: 0,
        kind: 'stamp',
        isNewField: true,
        xPercent: 10,
        yPercent: 30,
        widthPercent: 55,
        heightPercent: 5,
        textValue: 'München Straße €1.299 · Onaylandı',
        checked: false,
        options: [],
        multiline: false,
        readOnly: false,
        stampPreset: 'text-callout',
        stampColor: '#0f172a',
      },
    ];

    // 1. Fillable AcroForm preserves exact Unicode in AcroForm field values
    const fillableBytes = await applyFormFieldsToPdf(basePdf, fields, false, {
      customFontBytes: sansBytes,
    });
    const inspected = await inspectPdfFormFields(fillableBytes);
    const nameField = inspected.find((f) => f.name === 'Applicant_Name');
    expect(nameField?.textValue).toBe('Özgür Çağlar — İstanbul Şişli ₺4.800');

    // 2. Flattened Form embeds exact vector Unicode text readable by PDF.js
    const flattenedBytes = await applyFormFieldsToPdf(basePdf, fields, true, {
      customFontBytes: sansBytes,
    });
    const flatText = await extractPdfTextWithPdfJs(flattenedBytes);
    expect(flatText).toContain('Özgür');
    expect(flatText).toContain('Çağlar');
    expect(flatText).toContain('İstanbul');
    expect(flatText).toContain('Şişli');
    expect(flatText).toContain('₺4.800');
    expect(flatText).toContain('Onaylandı');

    // 3. CSV Mail-Merge Batch Fill uses custom Unicode font across rows cleanly
    const batchRes = await batchFillPdfFromCsvRows(
      basePdf,
      fields,
      [
        { Applicant_Name: 'İpek Güneş — Beyoğlu' },
        { Applicant_Name: 'Jürgen Groß — Düsseldorf' },
      ],
      {
        baseFileName: 'Contract.pdf',
        filenameColumn: 'Applicant_Name',
        flatten: true,
        fontOptions: { customFontBytes: sansBytes },
      }
    );
    expect(batchRes.generatedCount).toBe(2);
    expect(batchRes.zipBytes.byteLength).toBeGreaterThan(2000);
  });
});
