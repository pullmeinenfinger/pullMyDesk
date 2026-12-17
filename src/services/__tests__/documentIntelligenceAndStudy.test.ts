import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  answerQuestionWithBm25,
  exportBriefToMarkdown,
  exportParsedInvoiceCsvBytes,
  exportParsedInvoiceXlsxBytes,
  generateOfflineDocumentBrief,
  parseInvoiceOrReceiptFromPages,
  parseLocalizedMoney,
  type ExtractedPageText,
} from '../documentIntelligenceEngine';
import {
  buildAnkiTsvDeck,
  buildMarkdownStudyGuide,
  buildStudyFlashcardsFromDocument,
  burnStudyHighlightsIntoPdf,
} from '../audioAndStudyEngine';
import { extractZipEntries } from '../batchEngine';

describe('Phase 18 — Local Document Intelligence, Invoice Parser & BM25 Q&A', () => {
  it('parses US, European, and Turkish localized currency amounts accurately', () => {
    expect(parseLocalizedMoney('$1,234.56')).toBeCloseTo(1234.56, 2);
    expect(parseLocalizedMoney('1.234,56 €')).toBeCloseTo(1234.56, 2);
    expect(parseLocalizedMoney('45.000,00 TL')).toBeCloseTo(45000, 2);
    expect(parseLocalizedMoney('980,50')).toBeCloseTo(980.5, 2);
  });

  it('extracts structured Invoice fields & line items and exports CSV + 2-sheet XLSX', async () => {
    const pages: ExtractedPageText[] = [
      {
        pageIndex: 0,
        pageNumber: 1,
        usedOcr: false,
        lines: [
          'ACME CLOUD SYSTEMS GMBH',
          'USt-IdNr.: DE298765432',
          'IBAN: DE89370400440532013000',
          'Rechnungsnummer: RE-2026-0412',
          'Rechnungsdatum: 02.12.2026',
          'Fällig am: 16.12.2026',
          'Enterprise Support License 2 500,00 1.000,00',
          'Zwischensumme: 1.000,00 EUR',
          'MwSt 19%: 190,00 EUR',
          'Gesamtbetrag: 1.190,00 EUR',
        ],
        fullText: [
          'ACME CLOUD SYSTEMS GMBH',
          'USt-IdNr.: DE298765432',
          'IBAN: DE89370400440532013000',
          'Rechnungsnummer: RE-2026-0412',
          'Rechnungsdatum: 02.12.2026',
          'Fällig am: 16.12.2026',
          'Enterprise Support License 2 500,00 1.000,00',
          'Zwischensumme: 1.000,00 EUR',
          'MwSt 19%: 190,00 EUR',
          'Gesamtbetrag: 1.190,00 EUR',
        ].join('\n'),
      },
    ];

    const inv = parseInvoiceOrReceiptFromPages(pages, 'acme-invoice.pdf');
    expect(inv.invoiceNumber).toBe('RE-2026-0412');
    expect(inv.currency).toBe('EUR');
    expect(inv.taxId).toContain('DE298765432');
    expect(inv.iban).toContain('DE89370400440532013000');
    expect(inv.grandTotal).toBeCloseTo(1190, 2);
    expect(inv.subtotal).toBeCloseTo(1000, 2);
    // Regression check: German date lines must NEVER be falsely extracted as invoice line items
    expect(inv.lineItems.some((li) => /Rechnungsdatum|Fällig/i.test(li.description))).toBe(false);
    expect(inv.lineItems.some((li) => /Enterprise Support/i.test(li.description))).toBe(true);

    const csv = new TextDecoder().decode(exportParsedInvoiceCsvBytes(inv, ';'));
    expect(csv).toContain('RE-2026-0412');
    expect(csv).toContain('1190');

    const xlsx = await exportParsedInvoiceXlsxBytes(inv);
    const entries = await extractZipEntries(xlsx);
    expect(entries.has('xl/worksheets/sheet1.xml')).toBe(true);
    expect(entries.has('xl/worksheets/sheet2.xml')).toBe(true);
  });

  it('generates offline TextRank Document Brief, extracts obligations, and answers BM25 questions with page citations', () => {
    const pages: ExtractedPageText[] = [
      {
        pageIndex: 0,
        pageNumber: 1,
        usedOcr: false,
        lines: [
          'MASTER SERVICES AGREEMENT',
          'The Client must pay all undisputed invoices within 30 days of receipt in the amount of $25,000.00.',
          'The agreement starts on 2026-01-15 and remains effective for 24 months.',
        ],
        fullText:
          'MASTER SERVICES AGREEMENT\nThe Client must pay all undisputed invoices within 30 days of receipt in the amount of $25,000.00.\nThe agreement starts on 2026-01-15 and remains effective for 24 months.',
      },
      {
        pageIndex: 1,
        pageNumber: 2,
        usedOcr: false,
        lines: [
          'TERMINATION AND CONFIDENTIALITY',
          'Either party may terminate this agreement with 60 days prior written notice.',
          'Both parties shall maintain strict confidentiality over all proprietary source code.',
        ],
        fullText:
          'TERMINATION AND CONFIDENTIALITY\nEither party may terminate this agreement with 60 days prior written notice.\nBoth parties shall maintain strict confidentiality over all proprietary source code.',
      },
    ];

    const brief = generateOfflineDocumentBrief(pages);
    expect(brief.summaryPoints.length).toBeGreaterThan(0);
    expect(brief.obligations.length).toBeGreaterThan(0);
    expect(brief.keyAmounts.some((a) => a.amount.includes('25,000'))).toBe(true);

    const md = exportBriefToMarkdown('MSA.pdf', brief);
    expect(md).toContain('Executive');

    const qa = answerQuestionWithBm25(pages, 'How many days notice is required to terminate the agreement?');
    expect(qa.citations.length).toBeGreaterThan(0);
    expect(qa.citations[0].pageNumber).toBe(2);
    expect(qa.citations[0].text).toContain('60 days');
  });
});

describe('Phase 19 — Study Highlights, Markdown Study Guide & Anki .TSV Deck Exporter', () => {
  it('builds Basic & Cloze Anki .TSV decks, Obsidian Markdown study guides, and burns Multiply highlights into PDF', async () => {
    const highlights = [
      {
        id: 'h1',
        pageIndex: 0,
        pageNumber: 1,
        color: 'green' as const,
        source: 'session' as const,
        text: 'Photosynthesis converts light energy into chemical energy inside chloroplasts.',
        note: 'Key biology formula',
        rects: [{ leftPercent: 10, topPercent: 20, widthPercent: 60, heightPercent: 3 }],
        createdAtIso: new Date().toISOString(),
      },
    ];
    const bookmarks = [{ id: 'b1', title: 'Chapter 1: Cell Biology', pageIndex: 0, level: 0 }];

    const cards = buildStudyFlashcardsFromDocument('Biology-101.pdf', highlights, [], bookmarks);
    expect(cards.length).toBe(1);

    const tsvBasic = buildAnkiTsvDeck(cards, 'basic');
    expect(tsvBasic).toContain('#separator:tab');
    expect(tsvBasic).toContain('Photosynthesis');

    const tsvCloze = buildAnkiTsvDeck(cards, 'cloze');
    expect(tsvCloze).toContain('{{c1::');

    const md = buildMarkdownStudyGuide('Biology-101.pdf', highlights, [], bookmarks, cards);
    expect(md).toContain('---');
    expect(md).toContain('Chapter 1: Cell Biology');
    expect(md).toContain('Photosynthesis');

    // Multiply highlight burn-in
    const doc = await PDFDocument.create();
    doc.addPage([595.28, 841.89]);
    const pdfBytes = await doc.save();
    const burned = await burnStudyHighlightsIntoPdf(pdfBytes, highlights);
    expect(burned.byteLength).toBeGreaterThan(pdfBytes.byteLength);
  });
});
