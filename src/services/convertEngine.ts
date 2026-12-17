import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type {
  EditableImageObject,
  EditableTextObject,
  PdfConvertOptions,
  PdfConvertOutput,
} from '../types/pdf';
import { buildDeflatedZipArchive, buildZipArchive } from './batchEngine';
import { inspectEditablePageElements } from './directEditEngine';
import { recognizePdfPageLocally } from './ocrEngine';

export interface ConvertProgress {
  label: string;
  ratio: number; // 0..1
}

interface ExtractedPageModel {
  pageIndex: number;
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  texts: EditableTextObject[];
  images: EditableImageObject[];
}

const utf8 = (str: string): Uint8Array => new TextEncoder().encode(str);

/**
 * Escapes XML entities and strips invalid XML 1.0 control characters (`0x00..0x1F`
 * except tab/LF/CR) so Word, PowerPoint, and Excel never warn about malformed XML.
 */
function escXml(raw: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  return cleaned
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function dataUrlToUint8(dataUrl: string): Uint8Array {
  const b64 = dataUrl.split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Ensures text exported onto a white Word document background isn't near-white
 * (e.g., white header text extracted from a dark colored PDF banner).
 */
function ensureReadableOnWhiteHex(hex: string): string {
  const clean = hex.replace('#', '').toUpperCase();
  if (clean.length !== 6) return '0F172A';
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum > 215 ? '1E293B' : clean;
}

export function resolveTargetPages(
  options: PdfConvertOptions,
  totalPages: number,
  activePageIndex: number,
  selectedPages: number[]
): number[] {
  if (options.scope === 'current') {
    return [Math.max(0, Math.min(totalPages - 1, activePageIndex))];
  }
  if (options.scope === 'selected' && selectedPages.length > 0) {
    return [...selectedPages].filter((i) => i >= 0 && i < totalPages).sort((a, b) => a - b);
  }
  if (options.scope === 'range' && options.customRange.trim()) {
    const picked = new Set<number>();
    for (const part of options.customRange.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed.includes('-')) {
        const [s, e] = trimmed.split('-').map((v) => parseInt(v.trim(), 10));
        if (!Number.isNaN(s) && !Number.isNaN(e)) {
          const lo = Math.max(1, Math.min(s, e));
          const hi = Math.min(totalPages, Math.max(s, e));
          for (let p = lo; p <= hi; p++) picked.add(p - 1);
        }
      } else {
        const single = parseInt(trimmed, 10);
        if (!Number.isNaN(single) && single >= 1 && single <= totalPages) {
          picked.add(single - 1);
        }
      }
    }
    if (picked.size > 0) return [...picked].sort((a, b) => a - b);
  }
  return Array.from({ length: totalPages }, (_, i) => i);
}

async function renderPageCanvas(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number,
  dpi: number
): Promise<{ canvas: HTMLCanvasElement; widthPt: number; heightPt: number }> {
  const page = await pdfProxy.getPage(pageIndex + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const scale = Math.max(0.5, dpi / 72);
  const vp = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;

  return { canvas, widthPt: vp1.width, heightPt: vp1.height };
}

async function extractPageModel(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number,
  options: PdfConvertOptions,
  onProgress?: (p: ConvertProgress) => void
): Promise<ExtractedPageModel> {
  const page = await pdfProxy.getPage(pageIndex + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const elements = await inspectEditablePageElements(pdfProxy, pageIndex);

  let texts = elements.filter((el): el is EditableTextObject => el.kind === 'text');
  const images = elements.filter((el): el is EditableImageObject => el.kind === 'image');

  // If flat scanned page with 0 text blocks & Auto-OCR enabled, run local WASM OCR!
  if (texts.length === 0 && options.autoOcrScannedPages) {
    onProgress?.({
      label: `Running local OCR on scanned Page ${pageIndex + 1}…`,
      ratio: 0.35,
    });
    const ocrRes = await recognizePdfPageLocally(pdfProxy, pageIndex, {
      language: options.ocrLanguage || 'eng',
      enhanceScanContrast: true,
    });
    texts = ocrRes.lines.map((ln, idx) => ({
      id: ln.id,
      pageIndex,
      kind: 'text',
      isOriginalPdfObject: true,
      isModified: false,
      isDeleted: false,
      zIndex: 20 + idx,
      origXPercent: ln.x0Norm * 100,
      origYPercent: ln.y0Norm * 100,
      origWidthPercent: (ln.x1Norm - ln.x0Norm) * 100,
      origHeightPercent: (ln.y1Norm - ln.y0Norm) * 100,
      origBgRgb: ln.bgRgb,
      xPercent: ln.x0Norm * 100,
      yPercent: ln.y0Norm * 100,
      widthPercent: Math.max(4, (ln.x1Norm - ln.x0Norm) * 100),
      heightPercent: Math.max(2, (ln.y1Norm - ln.y0Norm) * 100),
      rotationDeg: 0,
      opacity: 1,
      text: ln.text,
      originalText: ln.text,
      fontFamily: 'sans',
      bold: ln.y1Norm - ln.y0Norm > 0.032,
      italic: false,
      fontSizePt: Math.max(9, Math.round((ln.y1Norm - ln.y0Norm) * vp1.height * 0.78)),
      lineHeightRatio: 1.25,
      align: 'left',
      colorHex: '#1e293b',
    }));
  }

  texts.sort((a, b) => a.yPercent - b.yPercent || a.xPercent - b.xPercent);
  images.sort((a, b) => a.yPercent - b.yPercent);

  return {
    pageIndex,
    pageNumber: pageIndex + 1,
    widthPt: vp1.width,
    heightPt: vp1.height,
    texts,
    images,
  };
}

/* ============================================================================
 * 1. PDF -> Microsoft Word (.docx, ECMA-376 WordprocessingML)
 * ========================================================================== */
async function convertToDocx(
  pdfProxy: PDFDocumentProxy,
  pageIndices: number[],
  baseName: string,
  options: PdfConvertOptions,
  onProgress?: (p: ConvertProgress) => void
): Promise<PdfConvertOutput> {
  const mediaFiles: { name: string; bytes: Uint8Array; compress?: boolean }[] = [];
  const relEntries: string[] = [
    `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  ];
  const bodyParagraphs: string[] = [];
  let mediaIdx = 1;
  let docWidthTwips = 11906;
  let docHeightTwips = 16838;

  for (let i = 0; i < pageIndices.length; i++) {
    const pIdx = pageIndices[i];
    onProgress?.({
      label: `Building Word page ${i + 1} of ${pageIndices.length}…`,
      ratio: (i + 0.2) / pageIndices.length,
    });

    if (options.officeMode === 'visual') {
      const { canvas, widthPt, heightPt } = await renderPageCanvas(pdfProxy, pIdx, 165);
      docWidthTwips = Math.round(widthPt * 20);
      docHeightTwips = Math.round(heightPt * 20);
      const jpgBytes = dataUrlToUint8(canvas.toDataURL('image/jpeg', 0.88));
      const rId = `rImg${mediaIdx}`;
      const mediaName = `image${mediaIdx}.jpeg`;
      mediaIdx++;

      mediaFiles.push({ name: `word/media/${mediaName}`, bytes: jpgBytes, compress: false });
      relEntries.push(
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>`
      );

      const cx = Math.round((widthPt - 72) * 12700);
      const cy = Math.round((heightPt - 72) * 12700);
      bodyParagraphs.push(
        `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${mediaIdx}" name="Page ${
          pIdx + 1
        }"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="${mediaName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
      );
    } else {
      const model = await extractPageModel(pdfProxy, pIdx, options, onProgress);
      docWidthTwips = Math.round(model.widthPt * 20);
      docHeightTwips = Math.round(model.heightPt * 20);

      // Merge text blocks and embedded figures sorted vertically by yPercent
      type FlowNode =
        | { y: number; kind: 'text'; item: EditableTextObject }
        | { y: number; kind: 'image'; item: EditableImageObject };

      const flow: FlowNode[] = [
        ...model.texts.map((item) => ({ y: item.yPercent, kind: 'text' as const, item })),
        ...model.images.map((item) => ({ y: item.yPercent, kind: 'image' as const, item })),
      ].sort((a, b) => a.y - b.y);

      if (flow.length === 0) {
        // Fallback: include page snapshot if page had only vector art and 0 text
        const { canvas } = await renderPageCanvas(pdfProxy, pIdx, 150);
        const pngBytes = dataUrlToUint8(canvas.toDataURL('image/jpeg', 0.86));
        const rId = `rImg${mediaIdx}`;
        const mediaName = `image${mediaIdx}.jpeg`;
        mediaIdx++;
        mediaFiles.push({ name: `word/media/${mediaName}`, bytes: pngBytes, compress: false });
        relEntries.push(
          `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>`
        );
        const cx = Math.round((model.widthPt - 96) * 12700);
        const cy = Math.round(((model.widthPt - 96) * (model.heightPt / model.widthPt)) * 12700);
        bodyParagraphs.push(
          `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${mediaIdx}" name="Scan ${
            pIdx + 1
          }"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="${mediaName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
        );
      }

      for (const node of flow) {
        if (node.kind === 'text') {
          const t = node.item;
          const fontName =
            t.fontFamily === 'serif'
              ? 'Georgia'
              : t.fontFamily === 'mono'
                ? 'Consolas'
                : 'Calibri';
          const halfPts = Math.max(14, Math.min(96, Math.round(t.fontSizePt * 2)));
          const hexColor = ensureReadableOnWhiteHex(t.colorHex);
          const lines = t.text.split('\n');

          const runChildren = lines
            .map(
              (ln, lIdx) =>
                `${lIdx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escXml(ln)}</w:t>`
            )
            .join('');

          bodyParagraphs.push(
            `<w:p><w:pPr><w:spacing w:before="60" w:after="120"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}"/>${
              t.bold ? '<w:b/>' : ''
            }${
              t.italic ? '<w:i/>' : ''
            }<w:color w:val="${hexColor}"/><w:sz w:val="${halfPts}"/><w:szCs w:val="${halfPts}"/></w:rPr>${runChildren}</w:r></w:p>`
          );
        } else if (node.item.dataUrl) {
          const img = node.item;
          const pngBytes = dataUrlToUint8(img.dataUrl);
          const rId = `rImg${mediaIdx}`;
          const mediaName = `image${mediaIdx}.png`;
          mediaIdx++;

          mediaFiles.push({ name: `word/media/${mediaName}`, bytes: pngBytes, compress: false });
          relEntries.push(
            `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaName}"/>`
          );

          const maxContentW = model.widthPt - 96;
          const targetW = Math.min(maxContentW, (img.widthPercent / 100) * model.widthPt);
          const targetH = Math.max(24, targetW / Math.max(0.2, img.intrinsicAspect));
          const cx = Math.round(targetW * 12700);
          const cy = Math.round(targetH * 12700);

          bodyParagraphs.push(
            `<w:p><w:pPr><w:spacing w:before="120" w:after="160"/></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${mediaIdx}" name="Figure ${mediaIdx}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="${mediaName}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
          );
        }
      }
    }

    if (i < pageIndices.length - 1) {
      bodyParagraphs.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
    }
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr>
      <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
      <w:sz w:val="22"/>
    </w:rPr>
  </w:style>
</w:styles>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relEntries.join('\n  ')}
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
            xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${bodyParagraphs.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="${docWidthTwips}" w:h="${docHeightTwips}"/>
      <w:pgMar w:top="900" w:right="960" w:bottom="900" w:left="960"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const zipBytes = await buildDeflatedZipArchive([
    { name: '[Content_Types].xml', bytes: utf8(contentTypesXml) },
    { name: '_rels/.rels', bytes: utf8(rootRelsXml) },
    { name: 'word/styles.xml', bytes: utf8(stylesXml) },
    { name: 'word/_rels/document.xml.rels', bytes: utf8(docRelsXml) },
    { name: 'word/document.xml', bytes: utf8(documentXml) },
    ...mediaFiles,
  ]);

  return {
    bytes: zipBytes,
    fileName: `${baseName}.docx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pagesConverted: pageIndices.length,
    summary: `Exported ${pageIndices.length} page(s) to Microsoft Word (.docx)`,
  };
}

/* ============================================================================
 * 2. PDF -> Microsoft PowerPoint (.pptx, ECMA-376 PresentationML)
 * ========================================================================== */
const MINIMAL_PPTX_THEME_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="pullMyDesk Office Theme">
  <a:themeElements>
    <a:clrScheme name="Office">
      <a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
      <a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2>
      <a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="2563EB"/></a:accent1>
      <a:accent2><a:srgbClr val="0D9488"/></a:accent2>
      <a:accent3><a:srgbClr val="7C3AED"/></a:accent3>
      <a:accent4><a:srgbClr val="E11D48"/></a:accent4>
      <a:accent5><a:srgbClr val="D97706"/></a:accent5>
      <a:accent6><a:srgbClr val="10B981"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink>
      <a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;

async function convertToPptx(
  pdfProxy: PDFDocumentProxy,
  pageIndices: number[],
  baseName: string,
  options: PdfConvertOptions,
  onProgress?: (p: ConvertProgress) => void
): Promise<PdfConvertOutput> {
  const firstPage = await pdfProxy.getPage(pageIndices[0] + 1);
  const vpFirst = firstPage.getViewport({ scale: 1 });
  const slideCx = Math.max(914400, Math.min(51206400, Math.round(vpFirst.width * 12700)));
  const slideCy = Math.max(914400, Math.min(51206400, Math.round(vpFirst.height * 12700)));

  const archiveEntries: { name: string; bytes: Uint8Array; compress?: boolean }[] = [];
  const slideOverrides: string[] = [];
  const presSlideRels: string[] = [
    `<Relationship Id="rIdMaster1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    `<Relationship Id="rIdTheme1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>`,
  ];
  const sldIdListXml: string[] = [];

  for (let i = 0; i < pageIndices.length; i++) {
    const pIdx = pageIndices[i];
    const slideNum = i + 1;
    onProgress?.({
      label: `Building PowerPoint slide ${slideNum} of ${pageIndices.length}…`,
      ratio: (i + 0.25) / pageIndices.length,
    });

    const { canvas, widthPt, heightPt } = await renderPageCanvas(pdfProxy, pIdx, 155);
    const curCx = Math.round(widthPt * 12700);
    const curCy = Math.round(heightPt * 12700);
    const textShapesXml: string[] = [];

    if (options.officeMode === 'editable') {
      const model = await extractPageModel(pdfProxy, pIdx, options);
      const ctx = canvas.getContext('2d');

      // Cleanly erase original text pixels from background plate so editable PowerPoint text boxes sit cleanly on top of banners & graphics!
      if (ctx) {
        for (const t of model.texts) {
          const rx = Math.max(0, (t.origXPercent / 100) * canvas.width - 3);
          const ry = Math.max(0, (t.origYPercent / 100) * canvas.height - 2);
          const rw = (t.origWidthPercent / 100) * canvas.width + 6;
          const rh = (t.origHeightPercent / 100) * canvas.height + 4;
          ctx.fillStyle = `rgb(${Math.round(t.origBgRgb[0] * 255)}, ${Math.round(
            t.origBgRgb[1] * 255
          )}, ${Math.round(t.origBgRgb[2] * 255)})`;
          ctx.fillRect(rx, ry, rw, rh);
        }
      }

      model.texts.forEach((t, tIdx) => {
        const xEmu = Math.max(0, Math.round((t.xPercent / 100) * curCx));
        const yEmu = Math.max(0, Math.round((t.yPercent / 100) * curCy));
        const wEmu = Math.max(91440, Math.round(((t.widthPercent + 3) / 100) * curCx));
        const hEmu = Math.max(91440, Math.round(((t.heightPercent + 2) / 100) * curCy));
        const szHundredths = Math.max(600, Math.min(9600, Math.round(t.fontSizePt * 100)));
        const hex = t.colorHex.replace('#', '').toUpperCase().padStart(6, '0').slice(0, 6);
        const typeface =
          t.fontFamily === 'serif'
            ? 'Georgia'
            : t.fontFamily === 'mono'
              ? 'Consolas'
              : 'Calibri';

        const parasXml = t.text
          .split('\n')
          .map(
            (ln) =>
              `<a:p><a:r><a:rPr lang="en-US" sz="${szHundredths}" b="${t.bold ? 1 : 0}" i="${
                t.italic ? 1 : 0
              }" dirty="0"><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill><a:latin typeface="${typeface}"/></a:rPr><a:t>${escXml(
                ln
              )}</a:t></a:r></a:p>`
          )
          .join('');

        textShapesXml.push(`<p:sp>
          <p:nvSpPr>
            <p:cNvPr id="${100 + tIdx}" name="TextBox ${tIdx + 1}"/>
            <p:cNvSpPr txBox="1"/>
            <p:nvPr/>
          </p:nvSpPr>
          <p:spPr>
            <a:xfrm><a:off x="${xEmu}" y="${yEmu}"/><a:ext cx="${wEmu}" cy="${hEmu}"/></a:xfrm>
            <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
            <a:noFill/>
          </p:spPr>
          <p:txBody>
            <a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"/>
            <a:lstStyle/>
            ${parasXml}
          </p:txBody>
        </p:sp>`);
      });
    }

    const bgJpgBytes = dataUrlToUint8(canvas.toDataURL('image/jpeg', 0.88));
    const mediaFile = `slide_bg_${slideNum}.jpeg`;
    archiveEntries.push({
      name: `ppt/media/${mediaFile}`,
      bytes: bgJpgBytes,
      compress: false,
    });

    const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="2" name="Slide Graphic ${slideNum}"/>
          <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="rIdBg"/>
          <a:stretch><a:fillRect/></a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="0" y="0"/><a:ext cx="${slideCx}" cy="${slideCy}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
      </p:pic>
      ${textShapesXml.join('\n      ')}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;

    const slideRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLayout1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rIdBg" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${mediaFile}"/>
</Relationships>`;

    archiveEntries.push({ name: `ppt/slides/slide${slideNum}.xml`, bytes: utf8(slideXml) });
    archiveEntries.push({
      name: `ppt/slides/_rels/slide${slideNum}.xml.rels`,
      bytes: utf8(slideRelsXml),
    });

    slideOverrides.push(
      `<Override PartName="/ppt/slides/slide${slideNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
    );
    presSlideRels.push(
      `<Relationship Id="rIdSlide${slideNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${slideNum}.xml"/>`
    );
    sldIdListXml.push(`<p:sldId id="${255 + slideNum}" r:id="rIdSlide${slideNum}"/>`);
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideOverrides.join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`;

  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rIdMaster1"/></p:sldMasterIdLst>
  <p:sldIdLst>
    ${sldIdListXml.join('\n    ')}
  </p:sldIdLst>
  <p:sldSz cx="${slideCx}" cy="${slideCy}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`;

  const presentationRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${presSlideRels.join('\n  ')}
</Relationships>`;

  const slideMasterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
             xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
             xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rIdLayout1"/></p:sldLayoutIdLst>
</p:sldMaster>`;

  const slideMasterRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdLayout1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rIdTheme1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

  const slideLayoutXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
             xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
             xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank">
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;

  const slideLayoutRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdMaster1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

  const zipBytes = await buildDeflatedZipArchive([
    { name: '[Content_Types].xml', bytes: utf8(contentTypesXml) },
    { name: '_rels/.rels', bytes: utf8(rootRelsXml) },
    { name: 'ppt/presentation.xml', bytes: utf8(presentationXml) },
    { name: 'ppt/_rels/presentation.xml.rels', bytes: utf8(presentationRelsXml) },
    { name: 'ppt/theme/theme1.xml', bytes: utf8(MINIMAL_PPTX_THEME_XML) },
    { name: 'ppt/slideMasters/slideMaster1.xml', bytes: utf8(slideMasterXml) },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', bytes: utf8(slideMasterRelsXml) },
    { name: 'ppt/slideLayouts/slideLayout1.xml', bytes: utf8(slideLayoutXml) },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', bytes: utf8(slideLayoutRelsXml) },
    ...archiveEntries,
  ]);

  return {
    bytes: zipBytes,
    fileName: `${baseName}.pptx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    pagesConverted: pageIndices.length,
    summary: `Exported ${pageIndices.length} slide(s) to Microsoft PowerPoint (.pptx)`,
  };
}

/* ============================================================================
 * 3. PDF -> Excel (.xlsx, ECMA-376 SpreadsheetML) & CSV (.csv)
 * ========================================================================== */
async function extractTabularRowsForPage(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number,
  options: PdfConvertOptions
): Promise<string[][]> {
  const page = await pdfProxy.getPage(pageIndex + 1);
  const vp = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();

  interface CellToken {
    str: string;
    x: number;
    y: number;
    w: number;
  }

  const tokens: CellToken[] = [];
  for (const item of textContent.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
    tokens.push({
      str: item.str.trim(),
      x: tx[4],
      y: tx[5],
      w: Math.max(4, item.width),
    });
  }

  if (tokens.length === 0 && options.autoOcrScannedPages) {
    const ocr = await recognizePdfPageLocally(pdfProxy, pageIndex, {
      language: options.ocrLanguage || 'eng',
      enhanceScanContrast: true,
    });
    for (const ln of ocr.lines) {
      tokens.push({
        str: ln.text,
        x: ln.x0Norm * vp.width,
        y: ln.y0Norm * vp.height,
        w: (ln.x1Norm - ln.x0Norm) * vp.width,
      });
    }
  }

  tokens.sort((a, b) => (Math.abs(a.y - b.y) <= 6 ? a.x - b.x : a.y - b.y));

  const rawRows: CellToken[][] = [];
  for (const tok of tokens) {
    const lastRow = rawRows[rawRows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - tok.y) <= 6) {
      lastRow.push(tok);
    } else {
      rawRows.push([tok]);
    }
  }

  const grid: string[][] = [];
  for (const r of rawRows) {
    r.sort((a, b) => a.x - b.x);
    const cells: string[] = [];
    let cur = '';
    let prevRight = -999;

    for (const tok of r) {
      if (prevRight < 0 || tok.x - prevRight <= 16) {
        cur = cur ? `${cur} ${tok.str}` : tok.str;
      } else {
        cells.push(cur);
        cur = tok.str;
      }
      prevRight = tok.x + tok.w;
    }
    if (cur) cells.push(cur);

    // Also split dotted leader schedules ("Milestone A ..... Included") or multi-space columns
    const expanded: string[] = [];
    for (const cell of cells) {
      if (/\.{4,}/.test(cell)) {
        expanded.push(
          ...cell
            .split(/\s*\.{4,}\s*/)
            .map((s) => s.trim())
            .filter(Boolean)
        );
      } else if (/^[^:]{2,36}:\s+\S+/.test(cell) && cells.length === 1) {
        const idx = cell.indexOf(':');
        expanded.push(cell.slice(0, idx).trim(), cell.slice(idx + 1).trim());
      } else {
        expanded.push(cell);
      }
    }
    grid.push(expanded);
  }

  return grid;
}

function colLetter(colIdx0: number): string {
  let n = colIdx0 + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

async function convertToXlsx(
  pdfProxy: PDFDocumentProxy,
  pageIndices: number[],
  baseName: string,
  options: PdfConvertOptions,
  onProgress?: (p: ConvertProgress) => void
): Promise<PdfConvertOutput> {
  const sheetFiles: { name: string; bytes: Uint8Array }[] = [];
  const workbookSheetsXml: string[] = [];
  const workbookRelsXml: string[] = [
    `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  ];
  const sheetOverrides: string[] = [];

  for (let i = 0; i < pageIndices.length; i++) {
    const pIdx = pageIndices[i];
    const sheetNum = i + 1;
    onProgress?.({
      label: `Extracting table rows on Page ${pIdx + 1}…`,
      ratio: (i + 0.3) / pageIndices.length,
    });

    const grid = await extractTabularRowsForPage(pdfProxy, pIdx, options);
    const rowsXml = grid
      .map((row, rIdx) => {
        const rNum = rIdx + 1;
        const cellsXml = row
          .map((val, cIdx) => {
            const ref = `${colLetter(cIdx)}${rNum}`;
            // Detect clean currency/numeric values so Excel treats them as real numbers!
            const numMatch = val.match(/^\$?\s*(-?\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:USD|EUR)?$/i);
            if (numMatch) {
              const cleanNum = Number(numMatch[1].replace(/,/g, ''));
              if (Number.isFinite(cleanNum)) {
                return `<c r="${ref}"><v>${cleanNum}</v></c>`;
              }
            }
            return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escXml(
              val
            )}</t></is></c>`;
          })
          .join('');
        return `<row r="${rNum}">${cellsXml}</row>`;
      })
      .join('\n    ');

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    ${rowsXml}
  </sheetData>
</worksheet>`;

    sheetFiles.push({ name: `xl/worksheets/sheet${sheetNum}.xml`, bytes: utf8(sheetXml) });
    workbookSheetsXml.push(
      `<sheet name="Page ${pIdx + 1}" sheetId="${sheetNum}" r:id="rIdSheet${sheetNum}"/>`
    );
    workbookRelsXml.push(
      `<Relationship Id="rIdSheet${sheetNum}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheetNum}.xml"/>`
    );
    sheetOverrides.push(
      `<Override PartName="/xl/worksheets/sheet${sheetNum}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    );
  }

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetOverrides.join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${workbookSheetsXml.join('\n    ')}
  </sheets>
</workbook>`;

  const wbRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRelsXml.join('\n  ')}
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
</styleSheet>`;

  const zipBytes = await buildDeflatedZipArchive([
    { name: '[Content_Types].xml', bytes: utf8(contentTypesXml) },
    { name: '_rels/.rels', bytes: utf8(rootRelsXml) },
    { name: 'xl/workbook.xml', bytes: utf8(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', bytes: utf8(wbRelsXml) },
    { name: 'xl/styles.xml', bytes: utf8(stylesXml) },
    ...sheetFiles,
  ]);

  return {
    bytes: zipBytes,
    fileName: `${baseName}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pagesConverted: pageIndices.length,
    summary: `Exported ${pageIndices.length} worksheet(s) to Microsoft Excel (.xlsx)`,
  };
}

async function convertToCsv(
  pdfProxy: PDFDocumentProxy,
  pageIndices: number[],
  baseName: string,
  options: PdfConvertOptions
): Promise<PdfConvertOutput> {
  const csvLines: string[] = [];
  for (const pIdx of pageIndices) {
    if (pageIndices.length > 1) {
      csvLines.push(`"--- Page ${pIdx + 1} ---"`);
    }
    const grid = await extractTabularRowsForPage(pdfProxy, pIdx, options);
    for (const row of grid) {
      csvLines.push(row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','));
    }
  }
  const text = csvLines.join('\r\n');
  return {
    bytes: utf8(text),
    fileName: `${baseName}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    pagesConverted: pageIndices.length,
    previewText: text.slice(0, 2400),
    summary: `Exported ${csvLines.length} CSV rows across ${pageIndices.length} page(s)`,
  };
}

/* ============================================================================
 * 4. PDF -> Images (PNG / JPEG / WebP — Single Image or .ZIP Archive)
 * ========================================================================== */
async function convertToImages(
  pdfProxy: PDFDocumentProxy,
  pageIndices: number[],
  baseName: string,
  options: PdfConvertOptions,
  onProgress?: (p: ConvertProgress) => void
): Promise<PdfConvertOutput> {
  const mimeMap = {
    png: 'image/png',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
  } as const;
  const ext = options.imageFormat === 'jpeg' ? 'jpg' : options.imageFormat;
  const mime = mimeMap[options.imageFormat];

  const renderedFiles: { name: string; bytes: Uint8Array }[] = [];
  for (let i = 0; i < pageIndices.length; i++) {
    const pIdx = pageIndices[i];
    onProgress?.({
      label: `Rendering Page ${pIdx + 1} at ${options.imageDpi} DPI (${ext.toUpperCase()})…`,
      ratio: (i + 0.3) / pageIndices.length,
    });
    const { canvas } = await renderPageCanvas(pdfProxy, pIdx, options.imageDpi);
    const dataUrl =
      options.imageFormat === 'png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL(mime, options.imageQuality);
    renderedFiles.push({
      name: `${baseName}-page-${String(pIdx + 1).padStart(2, '0')}.${ext}`,
      bytes: dataUrlToUint8(dataUrl),
    });
  }

  if (renderedFiles.length === 1) {
    return {
      bytes: renderedFiles[0].bytes,
      fileName: renderedFiles[0].name,
      mimeType: mime,
      pagesConverted: 1,
      summary: `Rendered Page ${pageIndices[0] + 1} as ${options.imageDpi} DPI ${ext.toUpperCase()}`,
    };
  }

  const zip = buildZipArchive(renderedFiles);
  return {
    bytes: zip,
    fileName: `${baseName}-${ext}-${options.imageDpi}dpi.zip`,
    mimeType: 'application/zip',
    pagesConverted: renderedFiles.length,
    summary: `Bundled ${renderedFiles.length} ${ext.toUpperCase()} images (${options.imageDpi} DPI) into .ZIP`,
  };
}

/* ============================================================================
 * 5. PDF -> Markdown (.md), Standalone HTML (.html), and Plain Text (.txt)
 * ========================================================================== */
async function convertToTextFormats(
  pdfProxy: PDFDocumentProxy,
  pageIndices: number[],
  baseName: string,
  options: PdfConvertOptions,
  onProgress?: (p: ConvertProgress) => void
): Promise<PdfConvertOutput> {
  const models: ExtractedPageModel[] = [];
  for (let i = 0; i < pageIndices.length; i++) {
    onProgress?.({
      label: `Extracting structured content from Page ${pageIndices[i] + 1}…`,
      ratio: (i + 0.25) / pageIndices.length,
    });
    models.push(await extractPageModel(pdfProxy, pageIndices[i], options, onProgress));
  }

  if (options.format === 'txt') {
    const txt = models
      .map(
        (m) =>
          `=== Page ${m.pageNumber} ===\n` + m.texts.map((t) => t.text).join('\n\n')
      )
      .join('\n\n');
    return {
      bytes: utf8(txt),
      fileName: `${baseName}.txt`,
      mimeType: 'text/plain;charset=utf-8',
      pagesConverted: models.length,
      previewText: txt.slice(0, 3000),
      summary: `Extracted plain text from ${models.length} page(s)`,
    };
  }

  if (options.format === 'markdown') {
    const mdPages = models.map((m) => {
      const blocks = m.texts.map((t) => {
        const clean = t.text.trim();
        if (t.fontSizePt >= 18) return `# ${clean}`;
        if (t.fontSizePt >= 13.5 && t.bold) return `## ${clean}`;
        if (t.bold && !clean.includes('\n')) return `**${clean}**`;
        return clean;
      });
      return `<!-- Page ${m.pageNumber} -->\n` + blocks.join('\n\n');
    });
    const md = mdPages.join('\n\n---\n\n');
    return {
      bytes: utf8(md),
      fileName: `${baseName}.md`,
      mimeType: 'text/markdown;charset=utf-8',
      pagesConverted: models.length,
      previewText: md.slice(0, 3000),
      summary: `Converted ${models.length} page(s) to structured Markdown (.md)`,
    };
  }

  // Standalone HTML5 with embedded figures & responsive styling
  const htmlSections = models
    .map((m) => {
      type Flow =
        | { y: number; kind: 'text'; item: EditableTextObject }
        | { y: number; kind: 'image'; item: EditableImageObject };
      const flow: Flow[] = [
        ...m.texts.map((item) => ({ y: item.yPercent, kind: 'text' as const, item })),
        ...m.images.map((item) => ({ y: item.yPercent, kind: 'image' as const, item })),
      ].sort((a, b) => a.y - b.y);

      const inner = flow
        .map((f) => {
          if (f.kind === 'image') {
            return `<figure><img src="${f.item.dataUrl}" alt="${escXml(f.item.label)}" /></figure>`;
          }
          const t = f.item;
          const safeText = escXml(t.text).replace(/\n/g, '<br/>');
          if (t.fontSizePt >= 18) return `<h1>${safeText}</h1>`;
          if (t.fontSizePt >= 13.5 && t.bold) return `<h2>${safeText}</h2>`;
          const color = '#' + ensureReadableOnWhiteHex(t.colorHex);
          return `<p style="font-size:${t.fontSizePt}pt;font-weight:${
            t.bold ? 700 : 400
          };font-style:${t.italic ? 'italic' : 'normal'};color:${color}">${safeText}</p>`;
        })
        .join('\n      ');

      return `    <section class="pdf-page" data-page="${m.pageNumber}">
      <div class="page-tag">Page ${m.pageNumber}</div>
      ${inner}
    </section>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escXml(baseName)}</title>
  <style>
    body { margin: 0; padding: 32px 16px; background: #f1f5f9; font-family: system-ui, -apple-system, Segoe UI, sans-serif; color: #0f172a; }
    .pdf-page { max-width: 780px; margin: 0 auto 28px; background: #ffffff; padding: 42px 48px; border-radius: 10px; box-shadow: 0 6px 24px rgba(15,23,42,0.08); }
    .page-tag { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 16px; }
    h1 { font-size: 24px; margin: 0 0 12px; color: #0f172a; }
    h2 { font-size: 17px; margin: 18px 0 8px; color: #1e293b; }
    p { line-height: 1.55; margin: 0 0 12px; }
    figure { margin: 18px 0; text-align: center; }
    figure img { max-width: 100%; border-radius: 6px; }
  </style>
</head>
<body>
${htmlSections}
</body>
</html>`;

  return {
    bytes: utf8(html),
    fileName: `${baseName}.html`,
    mimeType: 'text/html;charset=utf-8',
    pagesConverted: models.length,
    previewText: html.slice(0, 2600),
    summary: `Exported ${models.length} page(s) to standalone HTML5 (.html)`,
  };
}

/**
 * Primary Entrypoint: Converts selected PDF pages locally into Word (.docx),
 * PowerPoint (.pptx), Images (.png/.jpg/.webp/.zip), Excel (.xlsx), CSV, Markdown, HTML, or TXT.
 */
export async function convertPdfToFormat(
  pdfProxy: PDFDocumentProxy,
  sourceFileName: string,
  activePageIndex: number,
  selectedPages: number[],
  options: PdfConvertOptions,
  onProgress?: (p: ConvertProgress) => void
): Promise<PdfConvertOutput> {
  const baseName = sourceFileName.replace(/\.pdf$/i, '') || 'document';
  const pageIndices = resolveTargetPages(
    options,
    pdfProxy.numPages,
    activePageIndex,
    selectedPages
  );

  if (options.format === 'docx') {
    return convertToDocx(pdfProxy, pageIndices, baseName, options, onProgress);
  }
  if (options.format === 'pptx') {
    return convertToPptx(pdfProxy, pageIndices, baseName, options, onProgress);
  }
  if (options.format === 'xlsx') {
    return convertToXlsx(pdfProxy, pageIndices, baseName, options, onProgress);
  }
  if (options.format === 'csv') {
    return convertToCsv(pdfProxy, pageIndices, baseName, options);
  }
  if (options.format === 'images') {
    return convertToImages(pdfProxy, pageIndices, baseName, options, onProgress);
  }
  return convertToTextFormats(pdfProxy, pageIndices, baseName, options, onProgress);
}
