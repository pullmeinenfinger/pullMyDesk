import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { BlendMode, PDFDocument, rgb } from 'pdf-lib';
import type {
  HighlightRectPercent,
  PdfBookmarkEntry,
  StickyNoteComment,
  StudyFlashcardItem,
  StudyHighlightColor,
  StudyHighlightItem,
  TtsSentenceBlock,
} from '../types/pdf';

/* ============================================================================
 * Phase 19 — Offline Read-Aloud Audiobook Engine (Web Speech TTS)
 *          & Markdown / Anki Study Flashcard Exporter
 * ========================================================================== */

export const STUDY_HIGHLIGHT_HEX: Record<StudyHighlightColor, { fill: string; border: string; label: string }> = {
  yellow: { fill: 'rgba(250, 204, 21, 0.36)', border: '#eab308', label: 'Key Concept (Yellow)' },
  green: { fill: 'rgba(52, 211, 153, 0.32)', border: '#10b981', label: 'Definition / Formula (Green)' },
  blue: { fill: 'rgba(56, 189, 248, 0.32)', border: '#0ea5e9', label: 'Evidence / Example (Blue)' },
  pink: { fill: 'rgba(244, 114, 182, 0.34)', border: '#ec4899', label: 'Exam / Action Item (Pink)' },
};

function mergeLineRects(rects: HighlightRectPercent[]): HighlightRectPercent[] {
  if (rects.length <= 1) return rects;
  const sorted = [...rects].sort((a, b) =>
    Math.abs(a.topPercent - b.topPercent) <= 1.1 ? a.leftPercent - b.leftPercent : a.topPercent - b.topPercent
  );
  const merged: HighlightRectPercent[] = [];
  for (const r of sorted) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Math.abs(prev.topPercent - r.topPercent) <= 1.2 &&
      r.leftPercent <= prev.leftPercent + prev.widthPercent + 3.0
    ) {
      const right = Math.max(prev.leftPercent + prev.widthPercent, r.leftPercent + r.widthPercent);
      const bottom = Math.max(prev.topPercent + prev.heightPercent, r.topPercent + r.heightPercent);
      prev.leftPercent = Math.min(prev.leftPercent, r.leftPercent);
      prev.topPercent = Math.min(prev.topPercent, r.topPercent);
      prev.widthPercent = Math.max(0.5, right - prev.leftPercent);
      prev.heightPercent = Math.max(0.8, bottom - prev.topPercent);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

/**
 * Extracts coordinate-mapped sentences from a PDF page so Web Speech TTS can
 * highlight the exact spoken sentence live on top of the rendered PDF canvas.
 */
export async function extractPageTtsSentences(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number
): Promise<TtsSentenceBlock[]> {
  if (pageIndex < 0 || pageIndex >= pdfProxy.numPages) return [];
  const page = await pdfProxy.getPage(pageIndex + 1);
  const vp = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();

  interface TokenBox {
    str: string;
    x: number;
    y: number;
    rect: HighlightRectPercent;
  }

  const tokens: TokenBox[] = [];
  for (const item of textContent.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
    const fontHeight = Math.max(7, Math.hypot(tx[2], tx[3]) || item.height || 11);
    const x = tx[4];
    const yTop = tx[5] - fontHeight * 0.88;
    const w = Math.max(4, item.width || item.str.length * fontHeight * 0.5);

    tokens.push({
      str: item.str.trim(),
      x,
      y: yTop,
      rect: {
        leftPercent: Math.max(0, Math.min(99, (x / vp.width) * 100)),
        topPercent: Math.max(0, Math.min(99, (yTop / vp.height) * 100)),
        widthPercent: Math.max(0.5, Math.min(100, (w / vp.width) * 100)),
        heightPercent: Math.max(1.0, Math.min(12, ((fontHeight * 1.18) / vp.height) * 100)),
      },
    });
  }

  if (tokens.length === 0) return [];

  // Order into reading lines
  tokens.sort((a, b) => (Math.abs(a.y - b.y) <= 5 ? a.x - b.x : a.y - b.y));

  const sentences: TtsSentenceBlock[] = [];
  let bufText: string[] = [];
  let bufRects: HighlightRectPercent[] = [];
  let prevY = tokens[0].y;

  const flushSentence = () => {
    const text = bufText.join(' ').replace(/\s+/g, ' ').trim();
    if (text.length >= 2) {
      sentences.push({
        index: sentences.length,
        pageIndex,
        text,
        rects: mergeLineRects(bufRects),
      });
    }
    bufText = [];
    bufRects = [];
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    // Large vertical gap (heading / new paragraph) flushes current sentence
    if (bufText.length > 0 && Math.abs(tok.y - prevY) > 22) {
      flushSentence();
    }
    prevY = tok.y;

    bufText.push(tok.str);
    bufRects.push(tok.rect);

    const endsSentence =
      /[.!?]["')\]]*$/.test(tok.str) &&
      !/\b(Mr|Mrs|Ms|Dr|Prof|Inc|Ltd|No|Fig|Art|Sec|vs|e\.g|i\.e|p|pp|St|GmbH)\.$/i.test(tok.str);

    const currentCharLen = bufText.reduce((acc, s) => acc + s.length + 1, 0);
    if (endsSentence || currentCharLen >= 220) {
      flushSentence();
    }
  }
  flushSentence();

  return sentences;
}

/**
 * Discovers existing embedded PDF /Highlight & /Underline annotations across pages
 * so highlights created in Acrobat, Preview, or Zotero also export to Markdown & Anki!
 */
export async function extractEmbeddedPdfHighlights(
  pdfProxy: PDFDocumentProxy
): Promise<StudyHighlightItem[]> {
  const found: StudyHighlightItem[] = [];

  for (let p = 0; p < pdfProxy.numPages; p++) {
    try {
      const page = await pdfProxy.getPage(p + 1);
      const vp = page.getViewport({ scale: 1 });
      const annots = await page.getAnnotations();
      const highlightAnnots = annots.filter(
        (a: { subtype?: string }) =>
          a.subtype === 'Highlight' || a.subtype === 'Underline' || a.subtype === 'Squiggly'
      );
      if (highlightAnnots.length === 0) continue;

      const tc = await page.getTextContent();
      const spans: { str: string; x0: number; y0: number; x1: number; y1: number }[] = [];
      for (const item of tc.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
        const fh = Math.max(7, Math.hypot(tx[2], tx[3]) || 10);
        spans.push({
          str: item.str.trim(),
          x0: tx[4],
          y0: tx[5] - fh,
          x1: tx[4] + Math.max(4, item.width || 10),
          y1: tx[5] + 2,
        });
      }

      for (const ann of highlightAnnots) {
        const r = ann.rect as number[] | undefined;
        if (!r || r.length < 4) continue;
        const vr = vp.convertToViewportRectangle(r);
        const rx0 = Math.min(vr[0], vr[2]);
        const ry0 = Math.min(vr[1], vr[3]);
        const rx1 = Math.max(vr[0], vr[2]);
        const ry1 = Math.max(vr[1], vr[3]);

        const insideText = spans
          .filter((s) => s.x1 >= rx0 - 2 && s.x0 <= rx1 + 2 && s.y1 >= ry0 - 2 && s.y0 <= ry1 + 2)
          .map((s) => s.str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        const contentsStr =
          typeof ann.contentsObj?.str === 'string'
            ? ann.contentsObj.str.trim()
            : typeof ann.contents === 'string'
              ? ann.contents.trim()
              : '';

        if (!insideText && !contentsStr) continue;

        found.push({
          id: `emb-${p}-${found.length}`,
          pageIndex: p,
          pageNumber: p + 1,
          text: insideText || contentsStr,
          note: insideText && contentsStr ? contentsStr : undefined,
          color: 'yellow',
          rects: [
            {
              leftPercent: (rx0 / vp.width) * 100,
              topPercent: (ry0 / vp.height) * 100,
              widthPercent: ((rx1 - rx0) / vp.width) * 100,
              heightPercent: ((ry1 - ry0) / vp.height) * 100,
            },
          ],
          source: 'embedded-pdf',
          createdAtIso: new Date().toISOString().slice(0, 16).replace('T', ' '),
        });
      }
    } catch {
      // ignore malformed page annotations
    }
  }

  return found;
}

/**
 * Permanently burns session study highlights into the PDF using BlendMode.Multiply
 * so body text stays 100% jet-black and crisp in every PDF viewer.
 */
export async function burnStudyHighlightsIntoPdf(
  sourceBytes: Uint8Array,
  highlights: StudyHighlightItem[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  const colorRgb: Record<StudyHighlightColor, ReturnType<typeof rgb>> = {
    yellow: rgb(1, 0.92, 0.25),
    green: rgb(0.45, 0.94, 0.68),
    blue: rgb(0.45, 0.84, 1),
    pink: rgb(1, 0.62, 0.82),
  };

  for (const h of highlights) {
    if (h.source !== 'session') continue;
    const page = pages[h.pageIndex];
    if (!page) continue;
    const crop = page.getCropBox();
    const fill = colorRgb[h.color] || colorRgb.yellow;

    for (const r of h.rects) {
      const x = crop.x + (r.leftPercent / 100) * crop.width;
      const w = (r.widthPercent / 100) * crop.width;
      const rectH = (r.heightPercent / 100) * crop.height;
      const y = crop.y + crop.height - (r.topPercent / 100) * crop.height - rectH;

      page.drawRectangle({
        x,
        y,
        width: w,
        height: rectH,
        color: fill,
        opacity: 0.45,
        blendMode: BlendMode.Multiply,
      });
    }
  }

  return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 2. STUDY GUIDE MARKDOWN & ANKI FLASHCARD DECK GENERATOR
 * ========================================================================== */
function makeSmartCloze(sentence: string): string {
  // Prefer cloze-wrapping text after ":", "is", "are", numbers/dates, or longest distinctive term
  const colonIdx = sentence.indexOf(':');
  if (colonIdx > 2 && colonIdx < 48 && sentence.length - colonIdx > 8) {
    const term = sentence.slice(0, colonIdx).trim();
    const def = sentence.slice(colonIdx + 1).trim();
    return `{{c1::${term}}}: ${def}`;
  }

  const words = sentence.split(/\s+/);
  let bestIdx = -1;
  let bestScore = 0;
  words.forEach((w, idx) => {
    const clean = w.replace(/[^\p{L}\p{N}-]/gu, '');
    if (clean.length < 5) return;
    const score = clean.length + (/^\d/.test(clean) ? 4 : 0) + (/^[A-Z]/.test(clean) && idx > 0 ? 3 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  if (bestIdx >= 0) {
    const copy = [...words];
    copy[bestIdx] = `{{c1::${copy[bestIdx]}}}`;
    return copy.join(' ');
  }
  return `{{c1::${sentence}}}`;
}

export function buildStudyFlashcardsFromDocument(
  fileName: string,
  highlights: StudyHighlightItem[],
  stickyNotes: StickyNoteComment[],
  bookmarks: PdfBookmarkEntry[]
): StudyFlashcardItem[] {
  const deckTag = fileName
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9_-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'pullMyDesk';

  const cards: StudyFlashcardItem[] = [];

  // Nearest bookmark chapter lookup helper
  const chapterForPage = (pageIndex: number): string => {
    let best = '';
    for (const bm of bookmarks) {
      if (bm.pageIndex <= pageIndex) best = bm.title;
    }
    return best;
  };

  for (const h of highlights) {
    const text = h.text.trim();
    if (!text) continue;
    const chapter = chapterForPage(h.pageIndex);
    const colonIdx = text.indexOf(':');
    const dashIdx = text.indexOf(' — ');

    let front: string;
    let back: string;

    if (colonIdx > 2 && colonIdx < 56 && text.length - colonIdx > 8) {
      front = text.slice(0, colonIdx).trim();
      back = text.slice(colonIdx + 1).trim();
    } else if (dashIdx > 2 && dashIdx < 56) {
      front = text.slice(0, dashIdx).trim();
      back = text.slice(dashIdx + 3).trim();
    } else if (h.note && h.note.trim().length > 2) {
      front = h.note.trim();
      back = text;
    } else {
      front = chapter
        ? `${chapter} (Page ${h.pageNumber}) — Key Takeaway?`
        : `Key Concept from ${fileName} (Page ${h.pageNumber})`;
      back = text;
    }

    cards.push({
      id: crypto.randomUUID(),
      pageNumber: h.pageNumber,
      front,
      back: `${back}${h.note && front !== h.note.trim() ? `\nNote: ${h.note}` : ''}`,
      clozeText: makeSmartCloze(text),
      tags: `${deckTag} page_${h.pageNumber} ${h.color}`,
      sourceKind: 'highlight',
    });
  }

  for (const n of stickyNotes) {
    const txt = n.text.trim();
    if (!txt) continue;
    const chapter = chapterForPage(n.pageIndex);
    cards.push({
      id: crypto.randomUUID(),
      pageNumber: n.pageIndex + 1,
      front: chapter
        ? `${chapter} — Study Note (Page ${n.pageIndex + 1})`
        : `Review Note by ${n.author || 'Reviewer'} (Page ${n.pageIndex + 1})`,
      back: txt,
      clozeText: makeSmartCloze(txt),
      tags: `${deckTag} page_${n.pageIndex + 1} note`,
      sourceKind: 'note',
    });
  }

  // If no highlights/notes yet, seed section recap cards from Bookmarks so user can immediately study!
  if (cards.length === 0 && bookmarks.length > 0) {
    for (const bm of bookmarks.slice(0, 20)) {
      cards.push({
        id: crypto.randomUUID(),
        pageNumber: bm.pageIndex + 1,
        front: `Summarize section: "${bm.title}" (Page ${bm.pageIndex + 1})`,
        back: `Key concepts from ${bm.title} starting on Page ${bm.pageIndex + 1}.`,
        clozeText: `Section {{c1::${bm.title}}} begins on Page ${bm.pageIndex + 1}.`,
        tags: `${deckTag} outline page_${bm.pageIndex + 1}`,
        sourceKind: 'bookmark',
      });
    }
  }

  return cards;
}

export function buildMarkdownStudyGuide(
  fileName: string,
  highlights: StudyHighlightItem[],
  stickyNotes: StickyNoteComment[],
  bookmarks: PdfBookmarkEntry[],
  cards: StudyFlashcardItem[]
): string {
  const md: string[] = [];
  const today = new Date().toISOString().slice(0, 10);

  md.push('---');
  md.push(`title: "Study Guide — ${fileName.replace(/"/g, "'")}"`);
  md.push(`source: "${fileName.replace(/"/g, "'")}"`);
  md.push(`created: ${today}`);
  md.push(`highlights: ${highlights.length}`);
  md.push(`notes: ${stickyNotes.length}`);
  md.push(`flashcards: ${cards.length}`);
  md.push('---');
  md.push('');
  md.push(`# Study Guide: ${fileName}`);
  md.push('');

  if (bookmarks.length > 0) {
    md.push('## Table of Contents (Bookmarks)');
    for (const bm of bookmarks) {
      const indent = '  '.repeat(Math.max(0, bm.level));
      md.push(`${indent}- **${bm.title}** *(Page ${bm.pageIndex + 1})*`);
    }
    md.push('');
  }

  if (highlights.length > 0) {
    md.push('## Highlighted Passages');
    const sorted = [...highlights].sort((a, b) => a.pageIndex - b.pageIndex);
    for (const h of sorted) {
      const tag = STUDY_HIGHLIGHT_HEX[h.color]?.label || h.color;
      md.push(`> **[Page ${h.pageNumber} · ${tag}]**`);
      md.push(`> ${h.text}`);
      if (h.note) md.push(`> — *Note:* ${h.note}`);
      md.push('');
    }
  }

  if (stickyNotes.length > 0) {
    md.push('## Review & Sticky Notes');
    const sortedNotes = [...stickyNotes].sort((a, b) => a.pageIndex - b.pageIndex);
    for (const n of sortedNotes) {
      md.push(`- **Page ${n.pageIndex + 1}** (*${n.author || 'Reviewer'}*): ${n.text || '(Empty note)'}`);
    }
    md.push('');
  }

  if (cards.length > 0) {
    md.push('## Active-Recall Flashcards');
    cards.forEach((c, idx) => {
      md.push(`### Q${idx + 1} *(Page ${c.pageNumber})*`);
      md.push(`- **Front:** ${c.front}`);
      md.push(`- **Back:** ${c.back.replace(/\n/g, ' ')}`);
      md.push(`- **Cloze:** ${c.clozeText}`);
      md.push('');
    });
  }

  return md.join('\n');
}

function escapeAnkiField(val: string): string {
  return val
    .replace(/\t/g, ' ')
    .replace(/\r?\n/g, '<br>')
    .trim();
}

export function buildAnkiTsvDeck(
  cards: StudyFlashcardItem[],
  mode: 'basic' | 'cloze'
): string {
  const lines: string[] = [
    '#separator:tab',
    '#html:true',
    mode === 'cloze' ? '#notetype:Cloze' : '#notetype:Basic',
    mode === 'cloze' ? '#tags column:2' : '#tags column:3',
  ];

  for (const c of cards) {
    if (mode === 'cloze') {
      lines.push(`${escapeAnkiField(c.clozeText)}\t${escapeAnkiField(c.tags)}`);
    } else {
      lines.push(
        `${escapeAnkiField(c.front)}\t${escapeAnkiField(c.back)}\t${escapeAnkiField(c.tags)}`
      );
    }
  }

  return lines.join('\n');
}
