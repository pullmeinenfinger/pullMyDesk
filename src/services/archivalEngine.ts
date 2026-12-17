import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  PDFString,
  decodePDFRawStream,
} from 'pdf-lib';

/* ============================================================================
 * Phase 20 — Archival E-Invoice Attachments (/EmbeddedFiles / ZUGFeRD),
 *            Metadata & Font Inventory Inspector, and Auto-Deskew (±0.1°–15°)
 * ========================================================================== */

export interface ZugferdXmlSummary {
  profile: string;
  invoiceId: string;
  issueDate: string;
  sellerName: string;
  buyerName: string;
  currency: string;
  grandTotal: string;
}

export interface PdfEmbeddedAttachmentItem {
  id: string;
  name: string;
  description: string;
  mimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
  isZugferdXml: boolean;
  zugferdSummary?: ZugferdXmlSummary;
  textPreview?: string;
}

export interface PdfFontInventoryItem {
  name: string;
  subtype: string;
  encoding: string;
  embedStatus: 'Subset Embedded' | 'Embedded' | 'Standard 14 (Not Embedded)' | 'Not Embedded';
  pages: number[]; // 1-based page numbers
}

export interface PdfDocumentMetadataInfo {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDateIso: string;
  modificationDateIso: string;
  pageCount: number;
  fileSizeBytes: number;
  isEncrypted: boolean;
  hasXmpMetadata: boolean;
}

export interface ArchivalInspectionReport {
  metadata: PdfDocumentMetadataInfo;
  fonts: PdfFontInventoryItem[];
  attachments: PdfEmbeddedAttachmentItem[];
}

/* ============================================================================
 * 1. Embedded Files (/EmbeddedFiles & /AF) + ZUGFeRD / Factur-X XML Inspector
 * ========================================================================== */
function decodePdfStringObj(obj: unknown): string {
  if (obj instanceof PDFHexString) return obj.decodeText();
  if (obj instanceof PDFString) return obj.decodeText();
  if (obj instanceof PDFName) return obj.decodeText();
  return '';
}

function guessMimeFromFilename(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'xml') return 'application/xml';
  if (ext === 'csv') return 'text/csv';
  if (ext === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (ext === 'json') return 'application/json';
  if (ext === 'zip') return 'application/zip';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'txt' || ext === 'md') return 'text/plain';
  return 'application/octet-stream';
}

function parseZugferdOrUblXml(xmlText: string): ZugferdXmlSummary | undefined {
  const isCrossIndustry =
    /CrossIndustryInvoice|ZUGFeRD|factur-x|en16931|urn:oasis:names:specification:ubl:schema:xsd:Invoice/i.test(
      xmlText
    );
  if (!isCrossIndustry) return undefined;

  const pickTag = (re: RegExp): string => {
    const m = xmlText.match(re);
    return m ? m[1].trim() : '';
  };

  const profile =
    pickTag(/<ram:GuidelineSpecifiedDocumentContextParameter>[\s\S]*?<ram:ID[^>]*>([^<]+)<\/ram:ID>/i) ||
    pickTag(/<cbc:CustomizationID[^>]*>([^<]+)<\/cbc:CustomizationID>/i) ||
    'EN 16931 / Factur-X';

  const invoiceId =
    pickTag(/<rsm:ExchangedDocument>[\s\S]*?<ram:ID[^>]*>([^<]+)<\/ram:ID>/i) ||
    pickTag(/<cbc:ID[^>]*>([^<]+)<\/cbc:ID>/i);

  const issueDate =
    pickTag(/<ram:IssueDateTime>[\s\S]*?<udt:DateTimeString[^>]*>([^<]+)<\/udt:DateTimeString>/i) ||
    pickTag(/<cbc:IssueDate[^>]*>([^<]+)<\/cbc:IssueDate>/i);

  const sellerName =
    pickTag(/<ram:SellerTradeParty>[\s\S]*?<ram:Name[^>]*>([^<]+)<\/ram:Name>/i) ||
    pickTag(/<cac:AccountingSupplierParty>[\s\S]*?<cbc:Name[^>]*>([^<]+)<\/cbc:Name>/i);

  const buyerName =
    pickTag(/<ram:BuyerTradeParty>[\s\S]*?<ram:Name[^>]*>([^<]+)<\/ram:Name>/i) ||
    pickTag(/<cac:AccountingCustomerParty>[\s\S]*?<cbc:Name[^>]*>([^<]+)<\/cbc:Name>/i);

  const currency =
    pickTag(/<ram:InvoiceCurrencyCode[^>]*>([^<]+)<\/ram:InvoiceCurrencyCode>/i) ||
    pickTag(/<cbc:DocumentCurrencyCode[^>]*>([^<]+)<\/cbc:DocumentCurrencyCode>/i) ||
    'EUR';

  const grandTotal =
    pickTag(/<ram:GrandTotalAmount[^>]*>([^<]+)<\/ram:GrandTotalAmount>/i) ||
    pickTag(/<ram:DuePayableAmount[^>]*>([^<]+)<\/ram:DuePayableAmount>/i) ||
    pickTag(/<cbc:PayableAmount[^>]*>([^<]+)<\/cbc:PayableAmount>/i);

  return {
    profile: profile.slice(0, 80),
    invoiceId,
    issueDate,
    sellerName,
    buyerName,
    currency,
    grandTotal,
  };
}

function collectNameTreeFileSpecs(
  doc: PDFDocument,
  node: PDFDict,
  out: { key: string; spec: PDFDict }[]
): void {
  const namesArr = node.lookupMaybe(PDFName.of('Names'), PDFArray);
  if (namesArr) {
    for (let i = 0; i + 1 < namesArr.size(); i += 2) {
      const kObj = namesArr.lookup(i);
      const vObj = namesArr.lookup(i + 1);
      if (vObj instanceof PDFDict) {
        out.push({ key: decodePdfStringObj(kObj), spec: vObj });
      }
    }
  }
  const kidsArr = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
  if (kidsArr) {
    for (let i = 0; i < kidsArr.size(); i++) {
      const kid = kidsArr.lookup(i);
      if (kid instanceof PDFDict) {
        collectNameTreeFileSpecs(doc, kid, out);
      }
    }
  }
}

export async function inspectPdfArchivalDetails(
  pdfBytes: Uint8Array
): Promise<ArchivalInspectionReport> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const catalog = doc.catalog;

  // 1. Metadata
  const creation = doc.getCreationDate();
  const modified = doc.getModificationDate();
  const metadata: PdfDocumentMetadataInfo = {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
    creationDateIso: creation ? creation.toISOString().slice(0, 19).replace('T', ' ') : '—',
    modificationDateIso: modified ? modified.toISOString().slice(0, 19).replace('T', ' ') : '—',
    pageCount: doc.getPageCount(),
    fileSizeBytes: pdfBytes.byteLength,
    isEncrypted: doc.isEncrypted,
    hasXmpMetadata: Boolean(catalog.get(PDFName.of('Metadata'))),
  };

  // 2. Embedded Files (/Catalog -> /Names -> /EmbeddedFiles & /AF)
  const fileSpecs: { key: string; spec: PDFDict }[] = [];
  const namesDict = catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const embeddedFilesTree = namesDict?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
  if (embeddedFilesTree) {
    collectNameTreeFileSpecs(doc, embeddedFilesTree, fileSpecs);
  }

  // Also check PDF/A-3 /AF Associated Files array if not already listed
  const afArray = catalog.lookupMaybe(PDFName.of('AF'), PDFArray);
  if (afArray) {
    for (let i = 0; i < afArray.size(); i++) {
      const spec = afArray.lookup(i);
      if (spec instanceof PDFDict) {
        const fname =
          decodePdfStringObj(spec.lookup(PDFName.of('UF'))) ||
          decodePdfStringObj(spec.lookup(PDFName.of('F')));
        if (fname && !fileSpecs.some((x) => x.key === fname)) {
          fileSpecs.push({ key: fname, spec });
        }
      }
    }
  }

  const attachments: PdfEmbeddedAttachmentItem[] = [];
  const seenNames = new Set<string>();

  for (const entry of fileSpecs) {
    const spec = entry.spec;
    const name =
      decodePdfStringObj(spec.lookup(PDFName.of('UF'))) ||
      decodePdfStringObj(spec.lookup(PDFName.of('F'))) ||
      entry.key ||
      `attachment-${attachments.length + 1}`;
    if (seenNames.has(name)) continue;
    seenNames.add(name);

    const description = decodePdfStringObj(spec.lookup(PDFName.of('Desc')));
    const efDict = spec.lookupMaybe(PDFName.of('EF'), PDFDict);
    const streamObj =
      efDict?.lookup(PDFName.of('UF')) || efDict?.lookup(PDFName.of('F'));

    let bytes: Uint8Array = new Uint8Array(0);
    let mimeType = guessMimeFromFilename(name);

    if (streamObj instanceof PDFRawStream) {
      try {
        bytes = decodePDFRawStream(streamObj).decode();
      } catch {
        bytes = streamObj.contents;
      }
      const subtype = streamObj.dict.lookup(PDFName.of('Subtype'));
      if (subtype instanceof PDFName) {
        const decodedMime = subtype.decodeText().replace(/#2F/gi, '/');
        if (decodedMime.includes('/')) mimeType = decodedMime;
      }
    } else if (streamObj instanceof PDFStream) {
      bytes = streamObj.getContents();
    }

    const isTextLike =
      /xml|csv|json|text|html|markdown/i.test(mimeType) ||
      /\.(xml|csv|json|txt|md|tsv)$/i.test(name);

    let textPreview: string | undefined;
    let zugferdSummary: ZugferdXmlSummary | undefined;
    let isZugferdXml = false;

    if (isTextLike && bytes.byteLength > 0) {
      try {
        const decoded = new TextDecoder('utf-8', { fatal: false }).decode(
          bytes.slice(0, Math.min(bytes.byteLength, 120_000))
        );
        textPreview = decoded.slice(0, 6000);
        if (/\.xml$/i.test(name) || /xml/i.test(mimeType)) {
          zugferdSummary = parseZugferdOrUblXml(decoded);
          isZugferdXml = Boolean(zugferdSummary);
        }
      } catch {
        // ignore text preview decode errors
      }
    }

    attachments.push({
      id: `${name}-${attachments.length}`,
      name,
      description,
      mimeType,
      sizeBytes: bytes.byteLength,
      bytes,
      isZugferdXml,
      zugferdSummary,
      textPreview,
    });
  }

  // 3. Deep Embedded Font Inventory across all pages & Form XObjects
  const STANDARD_14 = new Set([
    'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
    'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
    'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
    'Symbol', 'ZapfDingbats',
  ]);

  const fontMap = new Map<string, PdfFontInventoryItem>();

  const inspectFontDict = (fontDict: PDFDict, pageNum: number) => {
    const baseFontObj = fontDict.lookup(PDFName.of('BaseFont'));
    const subtypeObj = fontDict.lookup(PDFName.of('Subtype'));
    const encObj = fontDict.lookup(PDFName.of('Encoding'));

    const rawName = decodePdfStringObj(baseFontObj) || 'Unnamed-Font';
    const subtype = decodePdfStringObj(subtypeObj) || 'Unknown';
    const encoding =
      encObj instanceof PDFName
        ? encObj.decodeText()
        : encObj instanceof PDFDict
          ? 'Custom Encoding'
          : 'Built-In';

    // Check FontDescriptor (directly or inside Type0 DescendantFonts)
    let descriptor = fontDict.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
    if (!descriptor) {
      const descFonts = fontDict.lookupMaybe(PDFName.of('DescendantFonts'), PDFArray);
      if (descFonts && descFonts.size() > 0) {
        const cidFont = descFonts.lookup(0);
        if (cidFont instanceof PDFDict) {
          descriptor = cidFont.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
        }
      }
    }

    const hasStream = Boolean(
      descriptor &&
        (descriptor.get(PDFName.of('FontFile')) ||
          descriptor.get(PDFName.of('FontFile2')) ||
          descriptor.get(PDFName.of('FontFile3')))
    );

    const isSubset = /^[A-Z]{6}\+/.test(rawName);
    let embedStatus: PdfFontInventoryItem['embedStatus'];
    if (hasStream) {
      embedStatus = isSubset ? 'Subset Embedded' : 'Embedded';
    } else if (STANDARD_14.has(rawName)) {
      embedStatus = 'Standard 14 (Not Embedded)';
    } else {
      embedStatus = 'Not Embedded';
    }

    const key = `${rawName}::${subtype}`;
    const existing = fontMap.get(key);
    if (existing) {
      if (!existing.pages.includes(pageNum)) existing.pages.push(pageNum);
    } else {
      fontMap.set(key, {
        name: rawName,
        subtype,
        encoding,
        embedStatus,
        pages: [pageNum],
      });
    }
  };

  const walkResources = (resDict: PDFDict | undefined, pageNum: number, depth: number) => {
    if (!resDict || depth > 3) return;
    const fontsDict = resDict.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (fontsDict) {
      for (const [, val] of fontsDict.entries()) {
        const resolved = doc.context.lookup(val);
        if (resolved instanceof PDFDict) {
          inspectFontDict(resolved, pageNum);
        }
      }
    }
    const xobjsDict = resDict.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (xobjsDict) {
      for (const [, val] of xobjsDict.entries()) {
        const resolved = doc.context.lookup(val);
        if (resolved instanceof PDFRawStream) {
          const st = resolved.dict.lookup(PDFName.of('Subtype'));
          if (st instanceof PDFName && st.decodeText() === 'Form') {
            const subRes = resolved.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
            walkResources(subRes, pageNum, depth + 1);
          }
        }
      }
    }
  };

  doc.getPages().forEach((page, idx) => {
    const res = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
    walkResources(res, idx + 1, 0);
  });

  const fonts = Array.from(fontMap.values()).sort((a, b) => a.name.localeCompare(b.name));

  return { metadata, fonts, attachments };
}

export async function attachLocalFilesToPdfBytes(
  sourceBytes: Uint8Array,
  files: { name: string; bytes: Uint8Array; mimeType?: string; description?: string }[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  for (const f of files) {
    await doc.attach(f.bytes, f.name, {
      mimeType: f.mimeType || guessMimeFromFilename(f.name),
      description: f.description || `Attached via pullMyDesk (${f.name})`,
      creationDate: new Date(),
      modificationDate: new Date(),
    });
  }
  return doc.save({ useObjectStreams: true });
}

export async function removeAttachmentFromPdfBytes(
  sourceBytes: Uint8Array,
  targetName: string
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const namesDict = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const embeddedTree = namesDict?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);

  const pruneTree = (node: PDFDict) => {
    const arr = node.lookupMaybe(PDFName.of('Names'), PDFArray);
    if (arr) {
      const kept = PDFArray.withContext(doc.context);
      for (let i = 0; i + 1 < arr.size(); i += 2) {
        const kRaw = arr.get(i);
        const vRaw = arr.get(i + 1);
        const kStr = decodePdfStringObj(doc.context.lookup(kRaw));
        const vObj = doc.context.lookup(vRaw);
        const ufName =
          vObj instanceof PDFDict
            ? decodePdfStringObj(vObj.lookup(PDFName.of('UF'))) ||
              decodePdfStringObj(vObj.lookup(PDFName.of('F')))
            : '';
        if (kStr !== targetName && ufName !== targetName) {
          kept.push(kRaw);
          kept.push(vRaw);
        }
      }
      node.set(PDFName.of('Names'), kept);
    }
    const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
    if (kids) {
      for (let i = 0; i < kids.size(); i++) {
        const kid = kids.lookup(i);
        if (kid instanceof PDFDict) pruneTree(kid);
      }
    }
  };

  if (embeddedTree) pruneTree(embeddedTree);

  // Also prune /AF Associated Files array if present
  const afArr = doc.catalog.lookupMaybe(PDFName.of('AF'), PDFArray);
  if (afArr) {
    const keptAf = PDFArray.withContext(doc.context);
    for (let i = 0; i < afArr.size(); i++) {
      const raw = afArr.get(i);
      const spec = doc.context.lookup(raw);
      const fname =
        spec instanceof PDFDict
          ? decodePdfStringObj(spec.lookup(PDFName.of('UF'))) ||
            decodePdfStringObj(spec.lookup(PDFName.of('F')))
          : '';
      if (fname !== targetName) keptAf.push(raw);
    }
    if (keptAf.size() > 0) doc.catalog.set(PDFName.of('AF'), keptAf);
    else doc.catalog.delete(PDFName.of('AF'));
  }

  return doc.save({ useObjectStreams: true });
}

export async function updatePdfMetadataBytes(
  sourceBytes: Uint8Array,
  fields: {
    title: string;
    author: string;
    subject: string;
    keywords: string;
    creator: string;
    producer: string;
  },
  stripTrackingXmp = false
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true, updateMetadata: false });
  doc.setTitle(fields.title);
  doc.setAuthor(fields.author);
  doc.setSubject(fields.subject);
  doc.setKeywords(
    fields.keywords
      .split(/[,;]+/)
      .map((k) => k.trim())
      .filter(Boolean)
  );
  doc.setCreator(fields.creator);
  doc.setProducer(fields.producer || 'pullMyDesk');
  doc.setModificationDate(new Date());

  if (stripTrackingXmp) {
    doc.catalog.delete(PDFName.of('Metadata'));
    doc.catalog.delete(PDFName.of('PieceInfo'));
    for (const p of doc.getPages()) {
      p.node.delete(PDFName.of('Metadata'));
      p.node.delete(PDFName.of('PieceInfo'));
      p.node.delete(PDFName.of('Thumb'));
    }
  }

  return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 2. AUTO-DESKEW ENGINE (±0.1° TO ±15.0° PROJECTION-PROFILE VARIANCE SOLVER)
 * ========================================================================== */
export interface PageSkewDetectionResult {
  pageIndex: number;
  pageNumber: number;
  detectedAngleDeg: number; // Positive = page tilted clockwise (needs -angleDeg rotation to straighten)
  confidence: number; // 0..100
  previewUrl: string;
}

/**
 * Detects fine document text-line tilt angle between -15.0° and +15.0° with 0.1° precision
 * using 2-stage Horizontal Projection-Profile Variance + Row-Gradient Energy Maximization.
 */
export async function detectPageSkewAngle(
  pdfProxy: PDFDocumentProxy,
  pageIndex: number
): Promise<PageSkewDetectionResult> {
  const page = await pdfProxy.getPage(pageIndex + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const targetWidth = 480;
  const renderScale = Math.min(1.6, Math.max(0.45, targetWidth / Math.max(1, vp1.width)));
  const vp = page.getViewport({ scale: renderScale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, Math.floor(vp.width));
  canvas.height = Math.max(64, Math.floor(vp.height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;

  const previewUrl = canvas.toDataURL('image/jpeg', 0.86);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const w = canvas.width;
  const h = canvas.height;

  // Ignore outermost 6% borders (scanner lid dark edges / hole punches)
  const xStart = Math.floor(w * 0.06);
  const xEnd = Math.floor(w * 0.94);
  const yStart = Math.floor(h * 0.06);
  const yEnd = Math.floor(h * 0.94);

  // Build grayscale histogram for adaptive ink threshold
  const hist = new Uint32Array(256);
  for (let y = yStart; y < yEnd; y += 2) {
    for (let x = xStart; x < xEnd; x += 2) {
      const idx = (y * w + x) * 4;
      const lum = (imgData[idx] * 77 + imgData[idx + 1] * 150 + imgData[idx + 2] * 29) >> 8;
      hist[lum]++;
    }
  }
  // Find bright paper peak & set ink threshold cleanly below it
  let peakLum = 250;
  let peakCount = 0;
  for (let l = 150; l <= 255; l++) {
    if (hist[l] > peakCount) {
      peakCount = hist[l];
      peakLum = l;
    }
  }
  const inkThresh = Math.max(85, Math.min(210, peakLum - 42));

  // Collect ink pixel coordinates (focusing on horizontal text strokes via local transition)
  const rawPtsX: number[] = [];
  const rawPtsY: number[] = [];
  const cx = w * 0.5;
  const cy = h * 0.5;

  for (let y = yStart; y < yEnd; y += 2) {
    for (let x = xStart; x < xEnd; x += 2) {
      const idx = (y * w + x) * 4;
      const lum = (imgData[idx] * 77 + imgData[idx + 1] * 150 + imgData[idx + 2] * 29) >> 8;
      if (lum < inkThresh) {
        rawPtsX.push(x - cx);
        rawPtsY.push(y - cy);
      }
    }
  }

  if (rawPtsX.length < 80) {
    return {
      pageIndex,
      pageNumber: pageIndex + 1,
      detectedAngleDeg: 0,
      confidence: 0,
      previewUrl,
    };
  }

  // Uniformly subsample up to 9,000 ink points so 100 angle sweeps execute in ~15ms
  const step = Math.max(1, Math.floor(rawPtsX.length / 9000));
  const count = Math.ceil(rawPtsX.length / step);
  const ptsX = new Float32Array(count);
  const ptsY = new Float32Array(count);
  let k = 0;
  for (let i = 0; i < rawPtsX.length && k < count; i += step) {
    ptsX[k] = rawPtsX[i];
    ptsY[k] = rawPtsY[i];
    k++;
  }

  const maxDim = Math.ceil(Math.hypot(w, h)) + 4;
  const halfBins = Math.floor(maxDim / 2);
  const bins = new Int32Array(maxDim);

  const scoreAngle = (deg: number): number => {
    bins.fill(0);
    // Rotate ink by -deg so a page tilted clockwise by +deg becomes horizontal
    const rad = (-deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    for (let i = 0; i < k; i++) {
      const ry = Math.round(ptsX[i] * sin + ptsY[i] * cos) + halfBins;
      if (ry >= 0 && ry < maxDim) {
        bins[ry]++;
      }
    }

    // Score combines row energy sum(bin^2) + sharp inter-line gradient sum((bin[r]-bin[r-1])^2)
    let energy = 0;
    let grad = 0;
    let prev = bins[0];
    for (let r = 1; r < maxDim; r++) {
      const cur = bins[r];
      energy += cur * cur;
      const diff = cur - prev;
      grad += diff * diff;
      prev = cur;
    }
    return energy * 0.4 + grad * 0.6;
  };

  // Stage 1: Coarse sweep -15.0° .. +15.0° (step 0.5°)
  let bestCoarse = 0;
  let bestCoarseScore = -1;
  let zeroScore = scoreAngle(0);

  for (let a = -15; a <= 15.001; a += 0.5) {
    const sc = scoreAngle(a);
    if (sc > bestCoarseScore) {
      bestCoarseScore = sc;
      bestCoarse = a;
    }
  }

  // Stage 2: Fine precision sweep ±0.7° around peak (step 0.1°)
  let bestFine = bestCoarse;
  let bestFineScore = bestCoarseScore;
  for (let a = bestCoarse - 0.7; a <= bestCoarse + 0.701; a += 0.1) {
    if (a < -15 || a > 15) continue;
    const sc = scoreAngle(a);
    if (sc > bestFineScore) {
      bestFineScore = sc;
      bestFine = a;
    }
  }

  const roundedAngle = Math.round(bestFine * 10) / 10;
  const gainRatio = zeroScore > 0 ? bestFineScore / zeroScore : 1;
  const confidence =
    Math.abs(roundedAngle) < 0.15
      ? 95
      : Math.max(25, Math.min(99, Math.round((gainRatio - 1) * 180 + 48)));

  return {
    pageIndex,
    pageNumber: pageIndex + 1,
    detectedAngleDeg: Math.abs(roundedAngle) < 0.15 ? 0 : roundedAngle,
    confidence,
    previewUrl,
  };
}

/**
 * Applies exact rotation straightening (-angleDeg) to specified pages at crisp print DPI
 * while preserving exact original PDF page dimensions.
 */
export async function applyDeskewToPdfBytes(
  sourceBytes: Uint8Array,
  pdfProxy: PDFDocumentProxy,
  anglesByPageIndex: Record<number, number>,
  options?: {
    targetDpi?: number;
    trimCornerZoom?: boolean;
    onProgress?: (msg: string) => void;
  }
): Promise<{ bytes: Uint8Array; deskewedCount: number }> {
  const dpi = options?.targetDpi ?? 220;
  const trimZoom = options?.trimCornerZoom ?? false;

  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  let deskewedCount = 0;

  for (let idx = 0; idx < pages.length; idx++) {
    const tiltDeg = anglesByPageIndex[idx] ?? 0;
    if (Math.abs(tiltDeg) < 0.1) continue;

    options?.onProgress?.(`Straightening Page ${idx + 1} by ${(-tiltDeg).toFixed(1)}°…`);
    const pdfjsPage = await pdfProxy.getPage(idx + 1);
    const vp1 = pdfjsPage.getViewport({ scale: 1 });
    const scale = Math.min(3.5, Math.max(1.5, dpi / 72));
    const vp = pdfjsPage.getViewport({ scale });

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = Math.max(1, Math.floor(vp.width));
    srcCanvas.height = Math.max(1, Math.floor(vp.height));
    const sctx = srcCanvas.getContext('2d')!;
    sctx.fillStyle = '#ffffff';
    sctx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
    await pdfjsPage.render({ canvasContext: sctx, viewport: vp }).promise;

    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = srcCanvas.width;
    dstCanvas.height = srcCanvas.height;
    const dctx = dstCanvas.getContext('2d')!;
    dctx.fillStyle = '#ffffff';
    dctx.fillRect(0, 0, dstCanvas.width, dstCanvas.height);
    dctx.imageSmoothingEnabled = true;
    dctx.imageSmoothingQuality = 'high';

    const rad = (-tiltDeg * Math.PI) / 180;
    const zoomFactor = trimZoom
      ? 1 + Math.min(0.08, Math.abs(Math.sin(rad)) * 0.72)
      : 1;

    dctx.save();
    dctx.translate(dstCanvas.width / 2, dstCanvas.height / 2);
    dctx.rotate(rad);
    dctx.scale(zoomFactor, zoomFactor);
    dctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
    dctx.restore();

    const dataUrl = dstCanvas.toDataURL('image/jpeg', 0.93);
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const jpgBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) jpgBytes[i] = bin.charCodeAt(i);

    const embedded = await doc.embedJpg(jpgBytes);
    const wPt = vp1.width;
    const hPt = vp1.height;

    // Replace page cleanly with straightened HD raster at identical physical dimensions
    doc.removePage(idx);
    const newPage = doc.insertPage(idx, [wPt, hPt]);
    newPage.drawImage(embedded, { x: 0, y: 0, width: wPt, height: hPt });
    deskewedCount++;
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return { bytes: outBytes, deskewedCount };
}

// Keep PDFNumber import referenced cleanly if needed for future stream size params
void PDFNumber;
