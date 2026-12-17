import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type { VaultFontEntry } from '../../types/pdf';
import { BUILTIN_NOTO_SANS_ID, BUILTIN_NOTO_SERIF_ID } from '../fontVaultEngine';
import {
  EDITORIAL_PAGE_DIMS_PT,
  EDITORIAL_TEMPLATES,
  extractStructuredTextFromPdfProxy,
  getTemplateDefaultStyle,
  getTemplateSampleText,
  parseRawTextToEditorialDoc,
  renderEditorialPdf,
  serializeEditorialDocToRawText,
} from '../editorialTemplateEngine';

const NOTO_SANS_URL = new URL('../../../public/fonts/NotoSans-Regular.ttf', import.meta.url);
const NOTO_SERIF_URL = new URL('../../../public/fonts/NotoSerif-Regular.ttf', import.meta.url);
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  '../../../node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

async function loadLocalTtf(fileUrl: URL): Promise<Uint8Array> {
  const fsSpec = 'node:fs';
  const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
    readFileSync: (url: URL) => Uint8Array;
  };
  const buf = fsMod.readFileSync(fileUrl);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

async function extractPdfPlainText(pdfBytes: Uint8Array): Promise<string> {
  const doc = await pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    useWorkerFetch: false,
    isEvalSupported: false,
  }).promise;
  try {
    const chunks: string[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const line = (tc.items as Array<{ str?: string }>)
        .map((it) => it.str || '')
        .join(' ');
      chunks.push(line);
    }
    return chunks.join('\n').replace(/\s+/g, ' ').trim();
  } finally {
    await doc.destroy();
  }
}

async function loadBundledNotoFontsForNode(): Promise<VaultFontEntry[]> {
  const sansBytes = await loadLocalTtf(NOTO_SANS_URL);
  const serifBytes = await loadLocalTtf(NOTO_SERIF_URL);
  return [
    {
      id: BUILTIN_NOTO_SANS_ID,
      familyName: 'Noto Sans',
      subfamilyName: 'Regular',
      displayName: 'Noto Sans (Built-in Unicode)',
      postScriptName: 'NotoSans-Regular',
      fileName: 'NotoSans-Regular.ttf',
      format: 'ttf',
      source: 'builtin',
      cssFamily: 'LocalPdfFont_noto_sans_test',
      byteLength: sansBytes.byteLength,
      glyphCount: 3741,
      weightClass: 400,
      isItalic: false,
      scripts: ['latin', 'turkish', 'central-eu', 'greek', 'cyrillic', 'currency'],
      addedAt: 0,
      bytes: sansBytes,
    },
    {
      id: BUILTIN_NOTO_SERIF_ID,
      familyName: 'Noto Serif',
      subfamilyName: 'Regular',
      displayName: 'Noto Serif (Built-in Unicode)',
      postScriptName: 'NotoSerif-Regular',
      fileName: 'NotoSerif-Regular.ttf',
      format: 'ttf',
      source: 'builtin',
      cssFamily: 'LocalPdfFont_noto_serif_test',
      byteLength: serifBytes.byteLength,
      glyphCount: 3741,
      weightClass: 400,
      isItalic: false,
      scripts: ['latin', 'turkish', 'central-eu', 'greek', 'cyrillic', 'currency'],
      addedAt: 0,
      bytes: serifBytes,
    },
  ];
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// 1x1 solid PNG for cover-image embedding tests
const TINY_PNG_BYTES = decodeBase64ToBytes(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC'
);

describe('Editorial Template & Smart Reflow PDF Engine', () => {
  it('parses front-matter, Markdown, callouts, quotes, lists & references and round-trips cleanly', () => {
    const sample = getTemplateSampleText('academic-ieee');
    const parsed = parseRawTextToEditorialDoc(sample, 'academic-ieee');

    expect(parsed.publicationName).toContain('LOCAL-FIRST');
    expect(parsed.title).toContain('Deterministic Client-Side Typesetting');
    expect(parsed.author).toContain('Elena Rostova');
    expect(parsed.abstract.length).toBeGreaterThan(80);
    expect(parsed.keywords.length).toBeGreaterThanOrEqual(4);
    expect(parsed.blocks.some((b) => b.kind === 'heading')).toBe(true);
    expect(parsed.blocks.some((b) => b.kind === 'bullets')).toBe(true);
    expect(parsed.blocks.some((b) => b.kind === 'quote')).toBe(true);
    expect(parsed.blocks.filter((b) => b.kind === 'reference').length).toBe(3);

    const roundTripped = serializeEditorialDocToRawText(parsed);
    const reparsed = parseRawTextToEditorialDoc(roundTripped, 'academic-ieee');
    expect(reparsed.title).toBe(parsed.title);
    expect(reparsed.author).toBe(parsed.author);
    expect(reparsed.keywords).toEqual(parsed.keywords);
    expect(reparsed.blocks.filter((b) => b.kind === 'reference').length).toBe(3);
  });

  it('auto-structures completely plain unformatted prose into title, byline, subtitle, headings & pull-quote', () => {
    const plain = [
      'Why Offline Notebooks Last Longer',
      'By Nora Alvarez',
      'A short essay on durable local files and calm reading environments.',
      '',
      'INTRODUCTION',
      'Digital platforms come and go, but plain text and portable PDF files survive decades. As archivists like to remind us, "Formats you can open without an account are the only formats you truly own."',
      '',
      '1. Practical Habits',
      'Keep important drafts inside folders you back up locally. Avoid proprietary web containers that vanish when a subscription lapses.',
    ].join('\n');

    const doc = parseRawTextToEditorialDoc(plain, 'opinion-oped');
    expect(doc.title).toBe('Why Offline Notebooks Last Longer');
    expect(doc.author).toBe('By Nora Alvarez');
    expect(doc.subtitle).toContain('durable local files');
    expect(doc.pullQuote).toContain('Formats you can open without an account');
    expect(doc.blocks.filter((b) => b.kind === 'heading').map((h) => h.text)).toEqual([
      'INTRODUCTION',
      '1. Practical Habits',
    ]);
  });

  it('renders all 8 built-in templates into valid searchable vector PDFs with matching page sizes', async () => {
    const vaultFonts = await loadBundledNotoFontsForNode();

    for (const tpl of EDITORIAL_TEMPLATES) {
      const style = getTemplateDefaultStyle(tpl.id);
      const raw = getTemplateSampleText(tpl.id);
      const doc = parseRawTextToEditorialDoc(raw, tpl.id);
      if (tpl.id === 'magazine-feature' || tpl.id === 'promo-flyer') {
        doc.heroImageBytes = TINY_PNG_BYTES;
        doc.heroImageMime = 'image/png';
        doc.heroImageCaption = 'Cover photograph sample';
      }

      const res = await renderEditorialPdf(doc, style, { vaultFonts, autoUnicodeFallback: true });
      expect(res.bytes.byteLength).toBeGreaterThan(1200);
      expect(res.pageCount).toBeGreaterThanOrEqual(1);
      expect(res.wordCount).toBeGreaterThan(40);
      expect(res.suggestedFileName.endsWith(`-${tpl.id}.pdf`)).toBe(true);

      const loaded = await PDFDocument.load(res.bytes);
      expect(loaded.getPageCount()).toBe(res.pageCount);
      const expectedDims = EDITORIAL_PAGE_DIMS_PT[style.pageSize];
      const p0 = loaded.getPage(0).getSize();
      expect(Math.round(p0.width)).toBe(Math.round(expectedDims.width));
      expect(Math.round(p0.height)).toBe(Math.round(expectedDims.height));
    }
  });

  it('embeds real searchable Unicode CIDFont text (TR, DE, EL, CYR, ₺€) without duplicate faux-bold glyphs', async () => {
    const vaultFonts = await loadBundledNotoFontsForNode();
    const raw = [
      'Publication: İSTANBUL & ZÜRİCH DERGİSİ',
      'Author: Çağla Şahin',
      '',
      '# Çok Dilli Vektör Dizgi Testi',
      '',
      'Türkçe karakterler: ğĞşŞıİöÖüÜçÇ ve 1.250 ₺ tutar.',
      'Deutsch: Maßstab, Größe, Prüfung für 480 €.',
      'Greek & Cyrillic: ΩΔΣ αβγ · Документ готов.',
    ].join('\n');

    const doc = parseRawTextToEditorialDoc(raw, 'exec-report');
    const style = getTemplateDefaultStyle('exec-report');
    const res = await renderEditorialPdf(doc, style, { vaultFonts, autoUnicodeFallback: true });

    expect(res.usedUnicodeFont).toBe(true);
    const extracted = await extractPdfPlainText(res.bytes);
    expect(extracted).toContain('Çok Dilli Vektör Dizgi Testi');
    expect(extracted).toContain('ğĞşŞıİöÖüÜçÇ');
    expect(extracted).toContain('₺');
    expect(extracted).toContain('Maßstab');
    expect(extracted).toContain('€');
    expect(extracted).toContain('ΩΔΣ');
    expect(extracted).toContain('Документ');
    // Ensure single-string FillAndOutline faux-bold never doubles the heading text!
    const occurrences = extracted.split('Çok Dilli Vektör Dizgi Testi').length - 1;
    expect(occurrences).toBe(1);
  });

  it('overflows long manuscripts cleanly across multiple pages in 3-col broadsheet & extracts open PDF text', async () => {
    const longPara =
      'Local publishing tools reflow structured paragraphs seamlessly across columns and pages while preserving exact kerning and line metrics. ';
    const raw = [
      '# Multi-Page Broadsheet Reflow Verification',
      '## Testing automatic column transitions and pagination across three narrow newspaper columns.',
      '',
      '## Opening Report',
      ...Array.from({ length: 18 }, (_, i) => `Paragraph ${i + 1}: ${longPara.repeat(3)}`),
    ].join('\n\n');

    const doc = parseRawTextToEditorialDoc(raw, 'news-broadsheet');
    const style = { ...getTemplateDefaultStyle('news-broadsheet'), pageSize: 'a5' as const };
    const res = await renderEditorialPdf(doc, style);

    expect(res.pageCount).toBeGreaterThanOrEqual(2);

    const proxy = await pdfjsLib.getDocument({
      data: new Uint8Array(res.bytes),
      useWorkerFetch: false,
      isEvalSupported: false,
    }).promise;
    try {
      const reflowMd = await extractStructuredTextFromPdfProxy(proxy);
      expect(reflowMd).toContain('# Multi-Page Broadsheet Reflow');
      expect(reflowMd).toContain('Local publishing tools reflow');
    } finally {
      await proxy.destroy();
    }
  });
});
