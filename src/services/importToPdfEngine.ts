import {
  PDFDocument,
  PDFFont,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  PDFPage,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import type { XToPdfInputItem, XToPdfOptions, XToPdfOutput } from '../types/pdf';
import { extractZipEntries } from './batchEngine';
import { hexToRgbUnit } from './directEditEngine';
import { embedOcrResultsIntoPdf, recognizePdfPageLocally } from './ocrEngine';
import { openPdfForRendering } from './pdfEngine';

export const SUPPORTED_X_TO_PDF_ACCEPT =
  '.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg,.docx,.pptx,.xlsx,.csv,.tsv,.md,.markdown,.html,.htm,.txt,.json,.pdf';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg']);

export function getFileExt(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function isSupportedImportFile(name: string): boolean {
  const ext = getFileExt(name);
  return (
    IMAGE_EXTS.has(ext) ||
    [
      'docx',
      'pptx',
      'xlsx',
      'csv',
      'tsv',
      'md',
      'markdown',
      'html',
      'htm',
      'txt',
      'json',
      'pdf',
    ].includes(ext)
  );
}

function getPageDims(preset: XToPdfOptions['pageSize']): [number, number] {
  if (preset === 'a4-landscape') return [841.89, 595.28];
  if (preset === 'letter-portrait') return [612, 792];
  return [595.28, 841.89]; // A4 portrait default
}

function getMarginPts(margin: XToPdfOptions['margin']): number {
  if (margin === 'none') return 0;
  if (margin === 'small') return 24;
  return 46;
}

function isWinAnsiSafe(text: string): boolean {
  for (const ch of text) {
    if (ch === '\n' || ch === '\r' || ch === '\t') continue;
    const c = ch.charCodeAt(0);
    if (!((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff))) {
      return false;
    }
  }
  return true;
}

function transliterateSearchable(input: string): string {
  const map: Record<string, string> = {
    ğ: 'g',
    Ğ: 'G',
    ş: 's',
    Ş: 'S',
    ı: 'i',
    İ: 'I',
    '“': '"',
    '”': '"',
    '‘': "'",
    '’': "'",
    '—': '-',
    '–': '-',
    '…': '...',
    '•': '*',
  };
  let out = '';
  for (const ch of input) {
    if (map[ch] !== undefined) {
      out += map[ch];
      continue;
    }
    const c = ch.charCodeAt(0);
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) out += ch;
  }
  return out;
}

/**
 * Decodes ANY browser-supported image bytes (PNG, JPEG, WebP, GIF, BMP, SVG) into
 * normalized PNG or JPEG bytes + pixel dimensions for `pdf-lib` embedding.
 */
async function decodeArbitraryImageBytes(
  rawBytes: Uint8Array,
  extHint: string
): Promise<{ bytes: Uint8Array; isPng: boolean; width: number; height: number } | null> {
  const mime =
    extHint === 'svg'
      ? 'image/svg+xml'
      : extHint === 'png'
        ? 'image/png'
        : extHint === 'webp'
          ? 'image/webp'
          : extHint === 'gif'
            ? 'image/gif'
            : extHint === 'bmp'
              ? 'image/bmp'
              : 'image/jpeg';

  const blob = new Blob([new Uint8Array(rawBytes)], { type: mime });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode error'));
      el.src = url;
    });

    const w = Math.max(1, img.naturalWidth || img.width || 600);
    const h = Math.max(1, img.naturalHeight || img.height || 400);

    // Direct fast-path for native JPEG
    if (extHint === 'jpg' || extHint === 'jpeg') {
      return { bytes: rawBytes, isPng: false, width: w, height: h };
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);

    const isTransparentCapable = extHint === 'png' || extHint === 'svg' || extHint === 'webp' || extHint === 'gif';
    const outUrl = isTransparentCapable
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', 0.92);
    const b64 = outUrl.split(',')[1] || '';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);

    return { bytes: out, isPng: isTransparentCapable, width: w, height: h };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Renders a single line of non-WinAnsi Unicode text onto a 4x (288 DPI) crisp PNG
 * so scripts like Turkish, Cyrillic, Greek, Arabic, or CJK never fail in X-to-PDF!
 */
function renderUnicodeLinePng(
  text: string,
  fontSizePt: number,
  bold: boolean,
  italic: boolean,
  mono: boolean,
  colorHex: string,
  maxWidthPt: number
): { bytes: Uint8Array; widthPt: number; heightPt: number } | null {
  const scale = 4;
  const family = mono
    ? 'Consolas, "Courier New", monospace'
    : '"Segoe UI", Inter, Arial, sans-serif';
  const fontCss = `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${
    fontSizePt * scale
  }px ${family}`;

  const c = document.createElement('canvas');
  const mCtx = c.getContext('2d');
  if (!mCtx) return null;
  mCtx.font = fontCss;
  const measuredPx = Math.min(maxWidthPt * scale, Math.max(16, Math.ceil(mCtx.measureText(text).width + 8)));
  const heightPx = Math.ceil(fontSizePt * 1.32 * scale);

  c.width = measuredPx;
  c.height = heightPx;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.font = fontCss;
  ctx.fillStyle = colorHex;
  ctx.textBaseline = 'top';
  ctx.fillText(text, 0, fontSizePt * 0.1 * scale);

  const b64 = c.toDataURL('image/png').split(',')[1] || '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, widthPt: measuredPx / scale, heightPt: heightPx / scale };
}

/**
 * Paginated Document Typesetter used by DOCX, Markdown, HTML, TXT, XLSX, and CSV importers.
 */
class PdfFlowComposer {
  doc: PDFDocument;
  pageW: number;
  pageH: number;
  margin: number;
  currentPage!: PDFPage;
  cursorY = 0;

  fontSans!: PDFFont;
  fontSansBold!: PDFFont;
  fontSansItalic!: PDFFont;
  fontMono!: PDFFont;

  constructor(doc: PDFDocument, pageW: number, pageH: number, margin: number) {
    this.doc = doc;
    this.pageW = pageW;
    this.pageH = pageH;
    this.margin = Math.max(28, margin || 42);
  }

  async init() {
    this.fontSans = await this.doc.embedFont(StandardFonts.Helvetica);
    this.fontSansBold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    this.fontSansItalic = await this.doc.embedFont(StandardFonts.HelveticaOblique);
    this.fontMono = await this.doc.embedFont(StandardFonts.Courier);
    this.addPage();
  }

  addPage() {
    this.currentPage = this.doc.addPage([this.pageW, this.pageH]);
    this.cursorY = this.pageH - this.margin;
  }

  ensureSpace(heightNeeded: number) {
    if (this.cursorY - heightNeeded < this.margin) {
      this.addPage();
    }
  }

  get contentWidth(): number {
    return this.pageW - this.margin * 2;
  }

  private pickFont(bold: boolean, italic: boolean, mono: boolean): PDFFont {
    if (mono) return this.fontMono;
    if (bold) return this.fontSansBold;
    if (italic) return this.fontSansItalic;
    return this.fontSans;
  }

  private wrapLines(text: string, font: PDFFont, sizePt: number, maxW: number): string[] {
    const out: string[] = [];
    for (const rawLine of text.replace(/\r\n/g, '\n').split('\n')) {
      if (!rawLine.trim()) {
        out.push('');
        continue;
      }
      const words = rawLine.split(/\s+/);
      let cur = '';
      for (const word of words) {
        const cand = cur ? `${cur} ${word}` : word;
        const safeCand = transliterateSearchable(cand) || cand;
        const estW = font.widthOfTextAtSize(safeCand.replace(/[^\x20-\x7e\xa0-\xff]/g, 'M'), sizePt);
        if (estW <= maxW || !cur) {
          cur = cand;
        } else {
          out.push(cur);
          cur = word;
        }
      }
      if (cur) out.push(cur);
    }
    return out;
  }

  async drawLineSmart(
    line: string,
    x: number,
    baselineY: number,
    sizePt: number,
    opts: { bold?: boolean; italic?: boolean; mono?: boolean; colorHex?: string; maxW?: number }
  ) {
    if (!line) return;
    const bold = !!opts.bold;
    const italic = !!opts.italic;
    const mono = !!opts.mono;
    const colorHex = opts.colorHex || '#0f172a';
    const font = this.pickFont(bold, italic, mono);

    if (isWinAnsiSafe(line)) {
      const [r, g, b] = hexToRgbUnit(colorHex);
      this.currentPage.drawText(line, {
        x,
        y: baselineY,
        size: sizePt,
        font,
        color: rgb(r, g, b),
      });
    } else {
      const rendered = renderUnicodeLinePng(
        line,
        sizePt,
        bold,
        italic,
        mono,
        colorHex,
        opts.maxW || this.contentWidth
      );
      if (rendered) {
        const png = await this.doc.embedPng(rendered.bytes);
        this.currentPage.drawImage(png, {
          x,
          y: baselineY - sizePt * 0.22,
          width: rendered.widthPt,
          height: rendered.heightPt,
        });
      }
      const searchSafe = transliterateSearchable(line);
      if (searchSafe.trim()) {
        this.currentPage.pushOperators(
          PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(3)])
        );
        this.currentPage.drawText(searchSafe, {
          x,
          y: baselineY,
          size: sizePt,
          font,
          opacity: 0.001,
        });
        this.currentPage.pushOperators(
          PDFOperator.of(PDFOperatorNames.SetTextRenderingMode, [PDFNumber.of(0)])
        );
      }
    }
  }

  async addParagraph(
    text: string,
    opts?: {
      sizePt?: number;
      bold?: boolean;
      italic?: boolean;
      mono?: boolean;
      colorHex?: string;
      align?: 'left' | 'center' | 'right';
      indentPt?: number;
      spaceAfterPt?: number;
      quoteBar?: boolean;
      codeBox?: boolean;
    }
  ) {
    const sizePt = opts?.sizePt ?? 11;
    const bold = !!opts?.bold;
    const italic = !!opts?.italic;
    const mono = !!opts?.mono;
    const indent = opts?.indentPt ?? 0;
    const maxW = Math.max(60, this.contentWidth - indent - (opts?.codeBox ? 16 : 0));
    const font = this.pickFont(bold, italic, mono);
    const lines = this.wrapLines(text, font, sizePt, maxW);
    const lineStep = sizePt * 1.36;

    if (opts?.codeBox) {
      const boxH = lines.length * lineStep + 14;
      this.ensureSpace(boxH + 8);
      this.currentPage.drawRectangle({
        x: this.margin + indent,
        y: this.cursorY - boxH + 4,
        width: this.contentWidth - indent,
        height: boxH,
        color: rgb(0.95, 0.96, 0.98),
        borderColor: rgb(0.82, 0.86, 0.91),
        borderWidth: 0.8,
      });
      this.cursorY -= 8;
    }

    for (const ln of lines) {
      this.ensureSpace(lineStep + 2);
      if (opts?.quoteBar) {
        this.currentPage.drawRectangle({
          x: this.margin,
          y: this.cursorY - sizePt * 0.95,
          width: 3,
          height: lineStep,
          color: rgb(0.23, 0.51, 0.96),
        });
      }

      let x = this.margin + indent + (opts?.codeBox ? 8 : 0);
      if (opts?.align === 'center' || opts?.align === 'right') {
        const safe = transliterateSearchable(ln) || ln;
        const w = font.widthOfTextAtSize(safe.replace(/[^\x20-\x7e\xa0-\xff]/g, 'M'), sizePt);
        if (opts.align === 'center') x = this.margin + Math.max(0, (this.contentWidth - w) / 2);
        else x = this.pageW - this.margin - w;
      }

      await this.drawLineSmart(ln, x, this.cursorY - sizePt * 0.82, sizePt, {
        bold,
        italic,
        mono,
        colorHex: opts?.colorHex,
        maxW,
      });
      this.cursorY -= lineStep;
    }

    this.cursorY -= opts?.spaceAfterPt ?? 7;
  }

  addHorizontalRule() {
    this.ensureSpace(16);
    this.currentPage.drawLine({
      start: { x: this.margin, y: this.cursorY - 6 },
      end: { x: this.pageW - this.margin, y: this.cursorY - 6 },
      thickness: 0.9,
      color: rgb(0.82, 0.85, 0.9),
    });
    this.cursorY -= 16;
  }

  async addEmbeddedImage(rawBytes: Uint8Array, extHint: string, maxWidthRatio = 0.92) {
    const decoded = await decodeArbitraryImageBytes(rawBytes, extHint);
    if (!decoded) return;
    const embedded = decoded.isPng
      ? await this.doc.embedPng(decoded.bytes)
      : await this.doc.embedJpg(decoded.bytes);

    const maxW = this.contentWidth * maxWidthRatio;
    const maxH = (this.pageH - this.margin * 2) * 0.65;
    const scale = Math.min(1, maxW / decoded.width, maxH / decoded.height);
    const drawW = decoded.width * scale;
    const drawH = decoded.height * scale;

    this.ensureSpace(drawH + 12);
    this.currentPage.drawImage(embedded, {
      x: this.margin,
      y: this.cursorY - drawH,
      width: drawW,
      height: drawH,
    });
    this.cursorY -= drawH + 12;
  }

  async addTable(rows: string[][]) {
    if (rows.length === 0) return;
    const colCount = Math.max(1, ...rows.map((r) => r.length));
    const colW = this.contentWidth / colCount;
    const fontSize = colCount > 6 ? 8.5 : 9.5;
    const padX = 5;
    const padY = 5;

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const isHeader = rIdx === 0;
      const wrappedCells = Array.from({ length: colCount }, (_, cIdx) =>
        this.wrapLines(
          row[cIdx] ?? '',
          isHeader ? this.fontSansBold : this.fontSans,
          fontSize,
          Math.max(24, colW - padX * 2)
        )
      );
      const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
      const rowH = maxLines * (fontSize * 1.28) + padY * 2;

      this.ensureSpace(rowH + 4);
      const rowTop = this.cursorY;
      const rowBottom = rowTop - rowH;

      // Row shading & cell borders
      this.currentPage.drawRectangle({
        x: this.margin,
        y: rowBottom,
        width: this.contentWidth,
        height: rowH,
        color: isHeader
          ? rgb(0.12, 0.23, 0.48)
          : rIdx % 2 === 1
            ? rgb(0.97, 0.98, 1)
            : rgb(1, 1, 1),
        borderColor: rgb(0.78, 0.83, 0.9),
        borderWidth: 0.6,
      });

      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        const cellX = this.margin + cIdx * colW;
        if (cIdx > 0) {
          this.currentPage.drawLine({
            start: { x: cellX, y: rowBottom },
            end: { x: cellX, y: rowTop },
            thickness: 0.5,
            color: rgb(0.82, 0.86, 0.92),
          });
        }
        const cellLines = wrappedCells[cIdx];
        for (let lIdx = 0; lIdx < cellLines.length; lIdx++) {
          await this.drawLineSmart(
            cellLines[lIdx],
            cellX + padX,
            rowTop - padY - fontSize * 0.85 - lIdx * (fontSize * 1.28),
            fontSize,
            {
              bold: isHeader,
              colorHex: isHeader ? '#ffffff' : '#0f172a',
              maxW: colW - padX * 2,
            }
          );
        }
      }

      this.cursorY = rowBottom;
    }

    this.cursorY -= 12;
  }
}

/* ============================================================================
 * Individual X -> PDF Format Parsers
 * ========================================================================== */

async function appendImageToPdf(
  doc: PDFDocument,
  item: XToPdfInputItem,
  options: XToPdfOptions
): Promise<number> {
  const decoded = await decodeArbitraryImageBytes(item.bytes, item.ext);
  if (!decoded) throw new Error(`Could not decode image "${item.name}".`);

  const embedded = decoded.isPng
    ? await doc.embedPng(decoded.bytes)
    : await doc.embedJpg(decoded.bytes);

  if (options.pageSize === 'fit-image') {
    const page = doc.addPage([decoded.width, decoded.height]);
    page.drawImage(embedded, { x: 0, y: 0, width: decoded.width, height: decoded.height });
    return 1;
  }

  const [pageW, pageH] = getPageDims(options.pageSize);
  const margin = getMarginPts(options.margin);
  const availW = Math.max(40, pageW - margin * 2);
  const availH = Math.max(40, pageH - margin * 2);
  const scale = Math.min(availW / decoded.width, availH / decoded.height);
  const drawW = decoded.width * scale;
  const drawH = decoded.height * scale;

  const page = doc.addPage([pageW, pageH]);
  page.drawImage(embedded, {
    x: (pageW - drawW) / 2,
    y: (pageH - drawH) / 2,
    width: drawW,
    height: drawH,
  });
  return 1;
}

async function appendDocxToPdf(
  doc: PDFDocument,
  item: XToPdfInputItem,
  options: XToPdfOptions
): Promise<number> {
  const entries = await extractZipEntries(item.bytes);
  const docXmlBytes = entries.get('word/document.xml');
  if (!docXmlBytes) throw new Error(`"${item.name}" is missing word/document.xml.`);

  const decoder = new TextDecoder('utf-8');
  const parser = new DOMParser();

  // Map relationship rIds -> media targets
  const relMap = new Map<string, string>();
  const relsBytes = entries.get('word/_rels/document.xml.rels');
  if (relsBytes) {
    const relsDoc = parser.parseFromString(decoder.decode(relsBytes), 'application/xml');
    Array.from(relsDoc.getElementsByTagName('Relationship')).forEach((rel) => {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) {
        relMap.set(id, target.replace(/^\/+/, '').startsWith('word/') ? target.replace(/^\/+/, '') : `word/${target.replace(/^\.\.\//, '')}`);
      }
    });
  }

  const xmlDoc = parser.parseFromString(decoder.decode(docXmlBytes), 'application/xml');
  const [pageW, pageH] = getPageDims(
    options.pageSize === 'fit-image' ? 'a4-portrait' : options.pageSize
  );
  const startPages = doc.getPageCount();
  const composer = new PdfFlowComposer(doc, pageW, pageH, getMarginPts(options.margin));
  await composer.init();

  const bodyEl = Array.from(xmlDoc.getElementsByTagName('*')).find((el) => el.localName === 'body');
  if (!bodyEl) return 1;

  for (const child of Array.from(bodyEl.children)) {
    if (child.localName === 'p') {
      // Check style & alignment
      let sizePt = 11;
      let bold = false;
      let italic = false;
      let colorHex = '#0f172a';
      let align: 'left' | 'center' | 'right' = 'left';
      let isBullet = false;

      const pPr = Array.from(child.children).find((c) => c.localName === 'pPr');
      if (pPr) {
        for (const pChild of Array.from(pPr.children)) {
          if (pChild.localName === 'pStyle') {
            const val = (pChild.getAttribute('w:val') || pChild.getAttribute('val') || '').toLowerCase();
            if (val.includes('title')) {
              sizePt = 22;
              bold = true;
            } else if (val.includes('heading1') || val === 'h1') {
              sizePt = 17.5;
              bold = true;
            } else if (val.includes('heading2') || val === 'h2') {
              sizePt = 14;
              bold = true;
            } else if (val.includes('heading3') || val === 'h3') {
              sizePt = 12.5;
              bold = true;
            }
          } else if (pChild.localName === 'jc') {
            const jc = pChild.getAttribute('w:val') || pChild.getAttribute('val');
            if (jc === 'center') align = 'center';
            else if (jc === 'right') align = 'right';
          } else if (pChild.localName === 'numPr') {
            isBullet = true;
          }
        }
      }

      // Check for embedded images inside paragraph runs
      const blips = Array.from(child.getElementsByTagName('*')).filter(
        (n) => n.localName === 'blip'
      );
      for (const blip of blips) {
        const embedId = blip.getAttribute('r:embed') || blip.getAttribute('embed');
        if (embedId && relMap.has(embedId)) {
          const mediaPath = relMap.get(embedId)!;
          const mediaBytes = entries.get(mediaPath);
          if (mediaBytes) {
            await composer.addEmbeddedImage(mediaBytes, getFileExt(mediaPath));
          }
        }
      }

      // Gather run text & run-level style overrides
      let paraText = '';
      for (const r of Array.from(child.children).filter((c) => c.localName === 'r')) {
        const rPr = Array.from(r.children).find((c) => c.localName === 'rPr');
        if (rPr) {
          for (const rp of Array.from(rPr.children)) {
            if (rp.localName === 'b') bold = true;
            if (rp.localName === 'i') italic = true;
            if (rp.localName === 'sz') {
              const half = parseInt(rp.getAttribute('w:val') || rp.getAttribute('val') || '0', 10);
              if (half > 8) sizePt = Math.max(sizePt, half / 2);
            }
            if (rp.localName === 'color') {
              const col = rp.getAttribute('w:val') || rp.getAttribute('val') || '';
              if (/^[0-9a-fA-F]{6}$/.test(col) && col.toLowerCase() !== 'auto') {
                colorHex = `#${col}`;
              }
            }
          }
        }

        for (const rNode of Array.from(r.children)) {
          if (rNode.localName === 't') {
            paraText += rNode.textContent || '';
          } else if (rNode.localName === 'tab') {
            paraText += '    ';
          } else if (rNode.localName === 'br') {
            const brType = rNode.getAttribute('w:type') || rNode.getAttribute('type');
            if (brType === 'page') {
              if (paraText.trim()) {
                await composer.addParagraph(isBullet ? `• ${paraText}` : paraText, {
                  sizePt,
                  bold,
                  italic,
                  colorHex,
                  align,
                });
                paraText = '';
              }
              composer.addPage();
            } else {
              paraText += '\n';
            }
          }
        }
      }

      if (paraText.trim()) {
        await composer.addParagraph(isBullet ? `• ${paraText}` : paraText, {
          sizePt,
          bold,
          italic,
          colorHex,
          align,
          indentPt: isBullet ? 12 : 0,
        });
      }
    } else if (child.localName === 'tbl') {
      const tableRows: string[][] = [];
      const trs = Array.from(child.children).filter((c) => c.localName === 'tr');
      for (const tr of trs) {
        const rowCells: string[] = [];
        const tcs = Array.from(tr.children).filter((c) => c.localName === 'tc');
        for (const tc of tcs) {
          const cellParas = Array.from(tc.children)
            .filter((c) => c.localName === 'p')
            .map((p) => p.textContent?.trim() || '')
            .filter(Boolean);
          rowCells.push(cellParas.join('\n'));
        }
        if (rowCells.length > 0) tableRows.push(rowCells);
      }
      await composer.addTable(tableRows);
    }
  }

  return doc.getPageCount() - startPages;
}

async function appendPptxToPdf(doc: PDFDocument, item: XToPdfInputItem): Promise<number> {
  const entries = await extractZipEntries(item.bytes);
  const decoder = new TextDecoder('utf-8');
  const parser = new DOMParser();

  let slideW = 960;
  let slideH = 540;
  const presBytes = entries.get('ppt/presentation.xml');
  if (presBytes) {
    const presDoc = parser.parseFromString(decoder.decode(presBytes), 'application/xml');
    const sldSz = Array.from(presDoc.getElementsByTagName('*')).find(
      (n) => n.localName === 'sldSz'
    );
    if (sldSz) {
      const cx = parseInt(sldSz.getAttribute('cx') || '0', 10);
      const cy = parseInt(sldSz.getAttribute('cy') || '0', 10);
      if (cx > 0 && cy > 0) {
        slideW = cx / 12700;
        slideH = cy / 12700;
      }
    }
  }

  const slidePaths = [...entries.keys()]
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error(`No slides found inside "${item.name}".`);
  }

  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  let added = 0;

  for (const slidePath of slidePaths) {
    const slideXml = parser.parseFromString(
      decoder.decode(entries.get(slidePath)!),
      'application/xml'
    );
    const slideName = slidePath.split('/').pop()!;
    const relsPath = `ppt/slides/_rels/${slideName}.rels`;
    const slideRels = new Map<string, string>();

    if (entries.has(relsPath)) {
      const rDoc = parser.parseFromString(
        decoder.decode(entries.get(relsPath)!),
        'application/xml'
      );
      Array.from(rDoc.getElementsByTagName('Relationship')).forEach((r) => {
        const id = r.getAttribute('Id');
        const target = r.getAttribute('Target');
        if (id && target) {
          const resolved = target.startsWith('../')
            ? `ppt/${target.slice(3)}`
            : `ppt/slides/${target}`;
          slideRels.set(id, resolved);
        }
      });
    }

    const page = doc.addPage([slideW, slideH]);
    added++;

    const spTree = Array.from(slideXml.getElementsByTagName('*')).find(
      (n) => n.localName === 'spTree'
    );
    if (!spTree) continue;

    for (const node of Array.from(spTree.children)) {
      const readXfrm = (container: Element) => {
        const xfrm = Array.from(container.getElementsByTagName('*')).find(
          (n) => n.localName === 'xfrm'
        );
        if (!xfrm) return null;
        const off = Array.from(xfrm.children).find((n) => n.localName === 'off');
        const ext = Array.from(xfrm.children).find((n) => n.localName === 'ext');
        if (!off || !ext) return null;
        return {
          x: parseInt(off.getAttribute('x') || '0', 10) / 12700,
          y: parseInt(off.getAttribute('y') || '0', 10) / 12700,
          w: parseInt(ext.getAttribute('cx') || '0', 10) / 12700,
          h: parseInt(ext.getAttribute('cy') || '0', 10) / 12700,
        };
      };

      if (node.localName === 'pic') {
        const box = readXfrm(node);
        const blip = Array.from(node.getElementsByTagName('*')).find(
          (n) => n.localName === 'blip'
        );
        const rId = blip?.getAttribute('r:embed') || blip?.getAttribute('embed');
        if (box && box.w > 2 && box.h > 2 && rId && slideRels.has(rId)) {
          const mediaPath = slideRels.get(rId)!;
          const mediaBytes = entries.get(mediaPath);
          if (mediaBytes) {
            const dec = await decodeArbitraryImageBytes(mediaBytes, getFileExt(mediaPath));
            if (dec) {
              const emb = dec.isPng ? await doc.embedPng(dec.bytes) : await doc.embedJpg(dec.bytes);
              page.drawImage(emb, {
                x: box.x,
                y: slideH - box.y - box.h,
                width: box.w,
                height: box.h,
              });
            }
          }
        }
      } else if (node.localName === 'sp') {
        const box = readXfrm(node) || {
          x: 48,
          y: 48 + added * 24,
          w: slideW - 96,
          h: slideH - 96,
        };

        // Optional shape solid fill
        const spPr = Array.from(node.children).find((n) => n.localName === 'spPr');
        if (spPr && box.w > 2 && box.h > 2) {
          const solid = Array.from(spPr.children).find((n) => n.localName === 'solidFill');
          const srgb = solid
            ? Array.from(solid.getElementsByTagName('*')).find((n) => n.localName === 'srgbClr')
            : null;
          const val = srgb?.getAttribute('val');
          if (val && /^[0-9a-fA-F]{6}$/.test(val)) {
            const [fr, fg, fb] = hexToRgbUnit(`#${val}`);
            page.drawRectangle({
              x: box.x,
              y: slideH - box.y - box.h,
              width: box.w,
              height: box.h,
              color: rgb(fr, fg, fb),
            });
          }
        }

        const txBody = Array.from(node.children).find((n) => n.localName === 'txBody');
        if (!txBody) continue;

        let cursorTop = box.y + 4;
        const paras = Array.from(txBody.children).filter((n) => n.localName === 'p');
        for (const p of paras) {
          const text = p.textContent?.trim() || '';
          if (!text) {
            cursorTop += 10;
            continue;
          }
          let szPt = 16;
          let isBold = false;
          let hex = '#0f172a';

          const rPr = Array.from(p.getElementsByTagName('*')).find((n) => n.localName === 'rPr');
          if (rPr) {
            const szAttr = parseInt(rPr.getAttribute('sz') || '0', 10);
            if (szAttr > 300) szPt = szAttr / 100;
            if (rPr.getAttribute('b') === '1' || rPr.getAttribute('b') === 'true') isBold = true;
            const clr = Array.from(rPr.getElementsByTagName('*')).find(
              (n) => n.localName === 'srgbClr'
            );
            const cVal = clr?.getAttribute('val');
            if (cVal && /^[0-9a-fA-F]{6}$/.test(cVal)) hex = `#${cVal}`;
          }

          const font = isBold ? fontBold : fontReg;
          // Word-wrap inside slide shape width
          const words = text.split(/\s+/);
          const lines: string[] = [];
          let cur = '';
          for (const w of words) {
            const cand = cur ? `${cur} ${w}` : w;
            const safe = transliterateSearchable(cand) || cand;
            if (
              font.widthOfTextAtSize(safe.replace(/[^\x20-\x7e\xa0-\xff]/g, 'M'), szPt) <=
                Math.max(40, box.w) ||
              !cur
            ) {
              cur = cand;
            } else {
              lines.push(cur);
              cur = w;
            }
          }
          if (cur) lines.push(cur);

          for (const ln of lines) {
            const baselineY = slideH - cursorTop - szPt * 0.85;
            if (isWinAnsiSafe(ln)) {
              const [cr, cg, cb] = hexToRgbUnit(hex);
              page.drawText(ln, {
                x: box.x,
                y: baselineY,
                size: szPt,
                font,
                color: rgb(cr, cg, cb),
              });
            } else {
              const uni = renderUnicodeLinePng(ln, szPt, isBold, false, false, hex, box.w);
              if (uni) {
                const emb = await doc.embedPng(uni.bytes);
                page.drawImage(emb, {
                  x: box.x,
                  y: baselineY - szPt * 0.2,
                  width: uni.widthPt,
                  height: uni.heightPt,
                });
              }
            }
            cursorTop += szPt * 1.28;
          }
        }
      }
    }
  }

  return added;
}

function colRefToIndex(cellRef: string): number {
  const letters = cellRef.match(/^[A-Z]+/i)?.[0]?.toUpperCase() || 'A';
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function parseDelimitedText(raw: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"' && raw[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && raw[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v.length > 0)) rows.push(row);
  }
  return rows;
}

async function appendSpreadsheetToPdf(
  doc: PDFDocument,
  item: XToPdfInputItem,
  options: XToPdfOptions
): Promise<number> {
  const startPages = doc.getPageCount();
  const [pageW, pageH] = getPageDims(
    options.pageSize === 'fit-image' ? 'a4-landscape' : options.pageSize
  );
  const composer = new PdfFlowComposer(doc, pageW, pageH, getMarginPts(options.margin));
  await composer.init();

  if (item.ext === 'csv' || item.ext === 'tsv') {
    const text = new TextDecoder('utf-8').decode(item.bytes);
    const rows = parseDelimitedText(text, item.ext === 'tsv' ? '\t' : ',');
    await composer.addParagraph(item.name, { sizePt: 15, bold: true, spaceAfterPt: 10 });
    await composer.addTable(rows);
    return doc.getPageCount() - startPages;
  }

  // Excel .xlsx OpenXML Workbook
  const entries = await extractZipEntries(item.bytes);
  const decoder = new TextDecoder('utf-8');
  const parser = new DOMParser();

  // Read sharedStrings.xml (`t="s"` lookup table used by Microsoft Excel & Google Sheets!)
  const sharedStrings: string[] = [];
  const sstBytes = entries.get('xl/sharedStrings.xml');
  if (sstBytes) {
    const sstDoc = parser.parseFromString(decoder.decode(sstBytes), 'application/xml');
    const sis = Array.from(sstDoc.getElementsByTagName('*')).filter((n) => n.localName === 'si');
    for (const si of sis) {
      const ts = Array.from(si.getElementsByTagName('*'))
        .filter((n) => n.localName === 't')
        .map((n) => n.textContent || '');
      sharedStrings.push(ts.join(''));
    }
  }

  const sheetPaths = [...entries.keys()]
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort();

  for (let sIdx = 0; sIdx < sheetPaths.length; sIdx++) {
    if (sIdx > 0) composer.addPage();
    const sheetDoc = parser.parseFromString(
      decoder.decode(entries.get(sheetPaths[sIdx])!),
      'application/xml'
    );
    const rows: string[][] = [];
    const rowNodes = Array.from(sheetDoc.getElementsByTagName('*')).filter(
      (n) => n.localName === 'row'
    );

    for (const rNode of rowNodes) {
      const rowArr: string[] = [];
      const cNodes = Array.from(rNode.children).filter((n) => n.localName === 'c');
      for (const cNode of cNodes) {
        const ref = cNode.getAttribute('r') || 'A1';
        const colIdx = colRefToIndex(ref);
        while (rowArr.length <= colIdx) rowArr.push('');

        const cellType = cNode.getAttribute('t') || '';
        if (cellType === 'inlineStr') {
          rowArr[colIdx] = cNode.textContent?.trim() || '';
        } else {
          const vNode = Array.from(cNode.children).find((n) => n.localName === 'v');
          const rawV = vNode?.textContent?.trim() || '';
          if (cellType === 's') {
            const sstIdx = parseInt(rawV, 10);
            rowArr[colIdx] = sharedStrings[sstIdx] ?? rawV;
          } else {
            rowArr[colIdx] = rawV;
          }
        }
      }
      if (rowArr.some((v) => v.length > 0)) rows.push(rowArr);
    }

    await composer.addParagraph(`${item.name} — Sheet ${sIdx + 1}`, {
      sizePt: 14,
      bold: true,
      spaceAfterPt: 10,
    });
    await composer.addTable(rows);
  }

  return doc.getPageCount() - startPages;
}

async function appendTextOrMarkupToPdf(
  doc: PDFDocument,
  item: XToPdfInputItem,
  options: XToPdfOptions
): Promise<number> {
  const startPages = doc.getPageCount();
  const [pageW, pageH] = getPageDims(
    options.pageSize === 'fit-image' ? 'a4-portrait' : options.pageSize
  );
  const composer = new PdfFlowComposer(doc, pageW, pageH, getMarginPts(options.margin));
  await composer.init();

  const rawText = new TextDecoder('utf-8').decode(item.bytes);

  if (item.ext === 'html' || item.ext === 'htm') {
    const htmlDoc = new DOMParser().parseFromString(rawText, 'text/html');
    const walk = async (parent: Element) => {
      for (const el of Array.from(parent.children)) {
        const tag = el.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'head') continue;
        if (tag === 'h1') {
          await composer.addParagraph(el.textContent?.trim() || '', { sizePt: 20, bold: true });
        } else if (tag === 'h2') {
          await composer.addParagraph(el.textContent?.trim() || '', { sizePt: 15.5, bold: true });
        } else if (tag === 'h3' || tag === 'h4') {
          await composer.addParagraph(el.textContent?.trim() || '', { sizePt: 13, bold: true });
        } else if (tag === 'p' || tag === 'blockquote') {
          const txt = el.textContent?.trim() || '';
          if (txt) {
            await composer.addParagraph(txt, {
              sizePt: 11,
              italic: tag === 'blockquote',
              indentPt: tag === 'blockquote' ? 12 : 0,
              quoteBar: tag === 'blockquote',
            });
          }
        } else if (tag === 'pre' || tag === 'code') {
          const code = el.textContent?.trim() || '';
          if (code) await composer.addParagraph(code, { sizePt: 9.5, mono: true, codeBox: true });
        } else if (tag === 'ul' || tag === 'ol') {
          Array.from(el.children).forEach((li, idx) => {
            if (li.tagName.toLowerCase() !== 'li') return;
            const prefix = tag === 'ol' ? `${idx + 1}. ` : '• ';
            void prefix;
          });
          let idx = 1;
          for (const li of Array.from(el.children)) {
            if (li.tagName.toLowerCase() !== 'li') continue;
            const prefix = tag === 'ol' ? `${idx++}. ` : '• ';
            await composer.addParagraph(`${prefix}${li.textContent?.trim() || ''}`, {
              sizePt: 11,
              indentPt: 12,
              spaceAfterPt: 4,
            });
          }
        } else if (tag === 'table') {
          const grid: string[][] = [];
          for (const tr of Array.from(el.querySelectorAll('tr'))) {
            const cells = Array.from(tr.querySelectorAll('th, td')).map(
              (c) => c.textContent?.trim() || ''
            );
            if (cells.length > 0) grid.push(cells);
          }
          await composer.addTable(grid);
        } else if (tag === 'hr') {
          composer.addHorizontalRule();
        } else {
          await walk(el);
        }
      }
    };

    if (htmlDoc.body && htmlDoc.body.children.length > 0) {
      await walk(htmlDoc.body);
    } else {
      await composer.addParagraph(htmlDoc.body?.textContent || rawText, { sizePt: 11 });
    }
    return doc.getPageCount() - startPages;
  }

  if (item.ext === 'md' || item.ext === 'markdown') {
    const lines = rawText.replace(/\r\n/g, '\n').split('\n');
    let inCode = false;
    let codeBuf: string[] = [];

    for (const line of lines) {
      if (line.trim().startsWith('```')) {
        if (inCode) {
          await composer.addParagraph(codeBuf.join('\n'), {
            sizePt: 9.5,
            mono: true,
            codeBox: true,
          });
          codeBuf = [];
          inCode = false;
        } else {
          inCode = true;
        }
        continue;
      }
      if (inCode) {
        codeBuf.push(line);
        continue;
      }

      const trimmed = line.trim();
      if (!trimmed) {
        composer.cursorY -= 5;
        continue;
      }
      if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
        composer.addHorizontalRule();
      } else if (trimmed.startsWith('# ')) {
        await composer.addParagraph(trimmed.slice(2), { sizePt: 20, bold: true });
      } else if (trimmed.startsWith('## ')) {
        await composer.addParagraph(trimmed.slice(3), { sizePt: 15.5, bold: true });
      } else if (trimmed.startsWith('### ')) {
        await composer.addParagraph(trimmed.slice(4), { sizePt: 13, bold: true });
      } else if (trimmed.startsWith('> ')) {
        await composer.addParagraph(trimmed.slice(2), {
          sizePt: 11,
          italic: true,
          indentPt: 12,
          quoteBar: true,
        });
      } else if (/^([-*•]|\d+\.)\s+/.test(trimmed)) {
        const cleanMd = trimmed.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1');
        await composer.addParagraph(cleanMd, { sizePt: 11, indentPt: 12, spaceAfterPt: 4 });
      } else {
        const isBoldLine = /^\*\*(.+)\*\*$/.test(trimmed);
        const cleanMd = trimmed.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1');
        await composer.addParagraph(cleanMd, { sizePt: 11, bold: isBoldLine });
      }
    }
    if (codeBuf.length > 0) {
      await composer.addParagraph(codeBuf.join('\n'), { sizePt: 9.5, mono: true, codeBox: true });
    }
    return doc.getPageCount() - startPages;
  }

  // Plain Text / JSON / Log
  const isMono = item.ext === 'json' || item.ext === 'log';
  for (const block of rawText.replace(/\r\n/g, '\n').split('\n\n')) {
    await composer.addParagraph(block, { sizePt: isMono ? 9.5 : 11, mono: isMono });
  }
  return doc.getPageCount() - startPages;
}

/**
 * Primary Entrypoint: Converts one or more non-PDF (or mixed) files locally into a
 * clean, standards-compliant PDF document (`Uint8Array`).
 */
export async function convertFilesToPdf(
  items: XToPdfInputItem[],
  options: XToPdfOptions,
  onProgress?: (label: string, ratio: number) => void
): Promise<XToPdfOutput> {
  if (items.length === 0) {
    throw new Error('Please add at least one file to convert to PDF.');
  }

  const outDoc = await PDFDocument.create();
  outDoc.setProducer('pullMyDesk Universal Converter');

  const imagePageIndices: number[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    onProgress?.(`Converting "${item.name}" (${i + 1}/${items.length})…`, (i + 0.2) / items.length);

    if (item.ext === 'pdf') {
      const srcPdf = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
      const copied = await outDoc.copyPages(srcPdf, srcPdf.getPageIndices());
      copied.forEach((p) => outDoc.addPage(p));
    } else if (IMAGE_EXTS.has(item.ext)) {
      const before = outDoc.getPageCount();
      await appendImageToPdf(outDoc, item, options);
      imagePageIndices.push(before);
    } else if (item.ext === 'docx') {
      await appendDocxToPdf(outDoc, item, options);
    } else if (item.ext === 'pptx') {
      await appendPptxToPdf(outDoc, item);
    } else if (item.ext === 'xlsx' || item.ext === 'csv' || item.ext === 'tsv') {
      await appendSpreadsheetToPdf(outDoc, item, options);
    } else {
      await appendTextOrMarkupToPdf(outDoc, item, options);
    }
  }

  let pdfBytes = await outDoc.save({ useObjectStreams: true });

  // Optional Auto-OCR pass over imported image pages so phone scans become searchable PDFs!
  if (options.autoOcrImages && imagePageIndices.length > 0) {
    const proxy = await openPdfForRendering(pdfBytes);
    try {
      const ocrResults = [];
      for (let k = 0; k < imagePageIndices.length; k++) {
        const pIdx = imagePageIndices[k];
        onProgress?.(
          `Running local OCR on imported image ${k + 1}/${imagePageIndices.length}…`,
          0.75 + (k / imagePageIndices.length) * 0.22
        );
        ocrResults.push(
          await recognizePdfPageLocally(proxy, pIdx, {
            language: options.ocrLanguage || 'eng',
            enhanceScanContrast: true,
          })
        );
      }
      pdfBytes = await embedOcrResultsIntoPdf(pdfBytes, ocrResults, 'searchable-invisible');
    } finally {
      await proxy.destroy().catch(() => {});
    }
  }

  const baseTitle =
    items.length === 1
      ? items[0].name.replace(/\.[^.]+$/, '') + '.pdf'
      : `Converted-${items.length}-Files.pdf`;

  return {
    bytes: pdfBytes,
    fileName: baseTitle,
    pageCount: outDoc.getPageCount(),
    summary: `Converted ${items.length} file(s) into a ${outDoc.getPageCount()}-page PDF`,
  };
}
