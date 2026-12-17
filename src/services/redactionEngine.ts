import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  PDFDocument,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  StandardFonts,
} from 'pdf-lib';
import type { RedactionZone } from '../types/pdf';

export type RedactionSearchPattern = 'literal' | 'emails' | 'phones' | 'amounts';

const PATTERN_REGEXES: Record<Exclude<RedactionSearchPattern, 'literal'>, RegExp> = {
  emails: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  phones: /(?:\+?\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]?\d{3}[\s.-]?\d{2,4}/g,
  amounts: /(?:[$€£₺]\s?\d[\d,.]*|\d[\d,.]*\s?(?:USD|EUR|GBP|TRY))/gi,
};

/**
 * Searches all pages of a PDF for a literal string or PII pattern (`emails`, `phones`,
 * `amounts`) and computes tight redaction bounding boxes around every match.
 */
export async function findRedactionMatches(
  pdfProxy: PDFDocumentProxy,
  query: string,
  patternMode: RedactionSearchPattern,
  fillColor: '#000000' | '#ffffff' = '#000000',
  overlayLabel = 'REDACTED'
): Promise<RedactionZone[]> {
  const trimmed = query.trim();
  if (patternMode === 'literal' && !trimmed) return [];

  const matches: RedactionZone[] = [];

  for (let p = 1; p <= pdfProxy.numPages; p++) {
    const page = await pdfProxy.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const pageW = Math.max(1, vp.width);
    const pageH = Math.max(1, vp.height);
    const textContent = await page.getTextContent();

    for (const item of textContent.items) {
      if (!('str' in item) || !item.str) continue;
      const str = item.str;
      const len = Math.max(1, str.length);

      const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
      const fontH = Math.max(6, Math.hypot(tx[2], tx[3]));
      const runX = tx[4];
      const runY = tx[5] - fontH * 0.86;
      const runW = Math.max(4, item.width);
      const runH = Math.max(fontH * 1.15, item.height || fontH * 1.15);

      const regex =
        patternMode === 'literal'
          ? new RegExp(trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')
          : new RegExp(PATTERN_REGEXES[patternMode].source, PATTERN_REGEXES[patternMode].flags);

      let m: RegExpExecArray | null;
      while ((m = regex.exec(str)) !== null) {
        const hitText = m[0];
        if (!hitText) break;
        const startRatio = m.index / len;
        const widthRatio = Math.min(1 - startRatio, hitText.length / len);

        const subX = runX + runW * startRatio - 1.5;
        const subW = Math.max(8, runW * widthRatio + 3);
        const subY = runY - 1;
        const subH = runH + 2;

        matches.push({
          id: crypto.randomUUID(),
          pageIndex: p - 1,
          xPercent: Math.max(0, Math.min(99, (subX / pageW) * 100)),
          yPercent: Math.max(0, Math.min(99, (subY / pageH) * 100)),
          widthPercent: Math.max(1, Math.min(100, (subW / pageW) * 100)),
          heightPercent: Math.max(1, Math.min(100, (subH / pageH) * 100)),
          fillColor,
          overlayLabel,
          matchedText: hitText,
        });
      }
    }
  }

  return matches;
}

function boxesIntersect(
  a: { x0: number; y0: number; x1: number; y1: number },
  b: { x0: number; y0: number; x1: number; y1: number }
): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

function safeWinAnsiToken(input: string): string {
  let out = '';
  for (const ch of input) {
    const c = ch.charCodeAt(0);
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) {
      out += ch;
    }
  }
  return out;
}

/**
 * TRUE FORENSIC REDACTION:
 * - Untouched pages are copied 100% intact.
 * - Pages with RedactionZones have their pixels permanently burned at 216 DPI,
 *   their original PDF content streams & annotations completely discarded, and
 *   ONLY unredacted non-overlapping words written back into an invisible `3 Tr`
 *   searchable layer — physically destroying redacted strings & pixels from the file!
 */
export async function burnRedactionsPermanently(
  sourceBytes: Uint8Array,
  pdfProxy: PDFDocumentProxy,
  zones: RedactionZone[]
): Promise<{ bytes: Uint8Array; scrubbedPages: number; purgedTokens: number }> {
  if (zones.length === 0) {
    return { bytes: sourceBytes, scrubbedPages: 0, purgedTokens: 0 };
  }

  const zonesByPage = new Map<number, RedactionZone[]>();
  for (const z of zones) {
    const list = zonesByPage.get(z.pageIndex) || [];
    list.push(z);
    zonesByPage.set(z.pageIndex, list);
  }

  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const font = await outDoc.embedFont(StandardFonts.Helvetica);

  let scrubbedPages = 0;
  let purgedTokens = 0;

  for (let pIdx = 0; pIdx < srcDoc.getPageCount(); pIdx++) {
    const pageZones = zonesByPage.get(pIdx);
    if (!pageZones || pageZones.length === 0) {
      const [copied] = await outDoc.copyPages(srcDoc, [pIdx]);
      outDoc.addPage(copied);
      continue;
    }

    scrubbedPages++;
    const pdfJsPage = await pdfProxy.getPage(pIdx + 1);
    const vp1 = pdfJsPage.getViewport({ scale: 1 });
    const pageW = vp1.width;
    const pageH = vp1.height;

    // 1. Render clean raster at 216 DPI (3x) and permanently burn redaction zones over pixels
    const renderScale = 3.0;
    const vpRender = pdfJsPage.getViewport({ scale: renderScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vpRender.width));
    canvas.height = Math.max(1, Math.floor(vpRender.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await pdfJsPage.render({ canvasContext: ctx, viewport: vpRender }).promise;

    const zoneBoxesPt = pageZones.map((z) => ({
      x0: (z.xPercent / 100) * pageW - 1,
      y0: (z.yPercent / 100) * pageH - 1,
      x1: ((z.xPercent + z.widthPercent) / 100) * pageW + 1,
      y1: ((z.yPercent + z.heightPercent) / 100) * pageH + 1,
      zone: z,
    }));

    for (const zb of zoneBoxesPt) {
      const rx = Math.max(0, zb.x0 * renderScale);
      const ry = Math.max(0, zb.y0 * renderScale);
      const rw = (zb.x1 - zb.x0) * renderScale;
      const rh = (zb.y1 - zb.y0) * renderScale;

      ctx.fillStyle = zb.zone.fillColor;
      ctx.fillRect(rx, ry, rw, rh);

      if (zb.zone.fillColor === '#ffffff') {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx, ry, rw, rh);
      }

      if (zb.zone.overlayLabel.trim() && rw > 42 && rh > 16) {
        ctx.fillStyle = zb.zone.fillColor === '#000000' ? '#f8fafc' : '#0f172a';
        const fontPx = Math.max(12, Math.min(26, Math.floor(rh * 0.55)));
        ctx.font = `bold ${fontPx}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.save();
        ctx.beginPath();
        ctx.rect(rx, ry, rw, rh);
        ctx.clip();
        ctx.fillText(zb.zone.overlayLabel.trim(), rx + rw / 2, ry + rh / 2);
        ctx.restore();
      }
    }

    const jpgDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const b64 = jpgDataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const jpgBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpgBytes[i] = bin.charCodeAt(i);

    const embeddedSanitizedImg = await outDoc.embedJpg(jpgBytes);
    const cleanPage = outDoc.addPage([pageW, pageH]);
    cleanPage.drawImage(embeddedSanitizedImg, {
      x: 0,
      y: 0,
      width: pageW,
      height: pageH,
    });

    // 2. Re-embed ONLY non-overlapping unredacted words as invisible searchable text
    const textContent = await pdfJsPage.getTextContent();
    cleanPage.pushOperators(
      PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)])
    );

    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const str = item.str;
      const totalLen = Math.max(1, str.length);
      const tx = pdfjsLib.Util.transform(vp1.transform, item.transform);
      const fontH = Math.max(6, Math.hypot(tx[2], tx[3]));
      const runX = tx[4];
      const runY = tx[5] - fontH * 0.86;
      const runW = Math.max(4, item.width);

      // Split into whitespace-delimited tokens so redacting 1 word preserves surrounding words
      const wordRegex = /\S+/g;
      let wm: RegExpExecArray | null;
      while ((wm = wordRegex.exec(str)) !== null) {
        const word = wm[0];
        const wStart = wm.index / totalLen;
        const wSpan = word.length / totalLen;
        const wx0 = runX + runW * wStart;
        const wx1 = wx0 + runW * wSpan;
        const wy0 = runY;
        const wy1 = runY + fontH;

        const overlapsRedaction = zoneBoxesPt.some((zb) =>
          boxesIntersect({ x0: wx0, y0: wy0, x1: wx1, y1: wy1 }, zb)
        );

        if (overlapsRedaction) {
          purgedTokens++;
          continue;
        }

        const safeWord = safeWinAnsiToken(word);
        if (!safeWord) continue;

        cleanPage.drawText(safeWord, {
          x: wx0,
          y: pageH - wy1 + fontH * 0.14,
          size: Math.max(4.5, fontH * 0.85),
          font,
          opacity: 0.001,
        });
      }
    }

    cleanPage.pushOperators(
      PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(0)])
    );
  }

  // Strip document metadata so title/subject/author strings cannot leak redacted info
  outDoc.setProducer('pullMyDesk Forensic Redactor');

  const outBytes = await outDoc.save({ useObjectStreams: true });
  return { bytes: outBytes, scrubbedPages, purgedTokens };
}
