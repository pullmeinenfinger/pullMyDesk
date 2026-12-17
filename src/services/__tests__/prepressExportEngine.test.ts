import { describe, expect, it } from 'vitest';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
  StandardFonts,
  decodePDFRawStream,
  rgb,
} from 'pdf-lib';
import {
  CMYK_PROFILES,
  EXPORT_PRESET_SPECS,
  buildSuggestedExportFileName,
  exportPdfWithPrepressOptions,
  mmToPt,
  renderSoftProofAndAnalyzeInk,
  rewriteContentStreamColorOps,
  rgbToCmykSeparated,
  type CmykProfileId,
} from '../prepressExportEngine';

async function createSampleVectorAndImagePdf(imgW = 4, imgH = 4): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Confidential Press Proof');
  doc.setAuthor('Ada Lovelace');
  doc.setSubject('Offset Test');
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([400, 560]);

  // Saturated color banner + pure black body text
  page.drawRectangle({ x: 20, y: 460, width: 360, height: 80, color: rgb(0.08, 0.25, 0.72) });
  page.drawText('Press Ready Sample (0 0 1 rg)', {
    x: 32,
    y: 410,
    size: 16,
    font,
    color: rgb(0.02, 0.02, 0.02),
  });

  // Embed raw FlateDecode DeviceRGB image XObject (deterministic in Node & browser!)
  const rgbPixels = new Uint8Array(imgW * imgH * 3);
  for (let p = 0; p < imgW * imgH; p++) {
    rgbPixels[p * 3] = 220;
    rgbPixels[p * 3 + 1] = 40;
    rgbPixels[p * 3 + 2] = 95;
  }
  const imgStream = doc.context.flateStream(rgbPixels, {
    Type: 'XObject',
    Subtype: 'Image',
    Width: imgW,
    Height: imgH,
    ColorSpace: 'DeviceRGB',
    BitsPerComponent: 8,
  });
  const imgRef = doc.context.register(imgStream);
  const res = page.node.Resources() ?? doc.context.obj({});
  const xobjDict = doc.context.obj({ TestImg: imgRef });
  res.set(PDFName.of('XObject'), xobjDict);
  page.node.set(PDFName.of('Resources'), res);

  return doc.save({ useObjectStreams: true });
}

describe('Pro Prepress & Export PDF Engine (CMYK / sRGB / Grayscale / DPI / PDF-X)', () => {
  it('separates sRGB to CMYK with Pure-K neutral snap and strict TAC clamping across all profiles', () => {
    expect(rgbToCmykSeparated(1, 1, 1)).toEqual([0, 0, 0, 0]);

    // Near-black neutral ink stays strictly on the K plate (zero C/M/Y!)
    const [cb, mb, yb, kb] = rgbToCmykSeparated(0.02, 0.02, 0.02, {
      profileId: 'fogra39',
      preservePureBlack: true,
    });
    expect(cb).toBe(0);
    expect(mb).toBe(0);
    expect(yb).toBe(0);
    expect(kb).toBeGreaterThan(0.95);

    // Every profile clamps total ink (C+M+Y+K)*100 <= maxTacPercent
    const profiles = Object.keys(CMYK_PROFILES) as CmykProfileId[];
    const testColors: Array<[number, number, number]> = [
      [0.05, 0.01, 0.15],
      [0.12, 0.02, 0.02],
      [0.0, 0.25, 0.9],
      [0.15, 0.45, 0.05],
    ];
    for (const prof of profiles) {
      const limit = CMYK_PROFILES[prof].defaultTacPercent;
      for (const [r, g, b] of testColors) {
        const [c, m, y, k] = rgbToCmykSeparated(r, g, b, {
          profileId: prof,
          maxTacPercent: limit,
          preservePureBlack: true,
        });
        expect((c + m + y + k) * 100).toBeLessThanOrEqual(limit + 0.05);
      }
    }
  });

  it('rewrites vector PDF color ops while leaving string literals, escaped parens & comments untouched', () => {
    const sampleStream = [
      'q',
      '0.1 0.2 0.8 rg',
      '0 0 0 RG',
      '0.5 g',
      'BT (keep 0.1 0.2 0.8 rg and \\(0 0 1 RG\\) literal!) Tj ET',
      '<001122> Tj',
      '% comment 1 0 0 rg should remain intact',
      'Q',
    ].join('\n');

    const cmykRes = rewriteContentStreamColorOps(sampleStream, 'cmyk', {
      profileId: 'fogra39',
      maxTacPercent: 300,
      preservePureBlackText: true,
    });
    expect(cmykRes.opsConverted).toBe(3);
    expect(cmykRes.pureBlackOps).toBeGreaterThanOrEqual(2);
    expect(cmykRes.text).toContain('0 0 0 1 K');
    expect(cmykRes.text).toContain('0 0 0 0.5 k');
    expect(cmykRes.text).toContain('(keep 0.1 0.2 0.8 rg and \\(0 0 1 RG\\) literal!)');
    expect(cmykRes.text).toContain('% comment 1 0 0 rg should remain intact');

    const grayRes = rewriteContentStreamColorOps(sampleStream, 'grayscale', {
      profileId: 'fogra39',
      maxTacPercent: 100,
      preservePureBlackText: true,
    });
    expect(grayRes.opsConverted).toBe(2);
    expect(grayRes.text).toContain('0 G');
    expect(grayRes.text).toContain('(keep 0.1 0.2 0.8 rg and \\(0 0 1 RG\\) literal!)');
  });

  it('exports Offset CMYK PDF with real DeviceCMYK images, vector ops, 3mm Bleed/Trim boxes & PDF/X OutputIntent', async () => {
    const src = await createSampleVectorAndImagePdf(8, 6);
    const opts = { ...EXPORT_PRESET_SPECS['offset-cmyk'].options };
    const res = await exportPdfWithPrepressOptions(src, 'Brochure.pdf', opts);

    expect(res.vectorStreamsConverted).toBeGreaterThanOrEqual(1);
    expect(res.pureBlackOpsCount).toBeGreaterThanOrEqual(1);
    expect(res.imagesConverted).toBe(1);
    expect(res.suggestedFileName).toBe('Brochure-CMYK-FOGRA39-300dpi-bleed3mm.pdf');

    const outDoc = await PDFDocument.load(res.bytes);
    expect(outDoc.getPageCount()).toBe(1);

    // Verify exact /MediaBox > /BleedBox > /TrimBox geometry (3 mm bleed on all 4 sides)
    const p0 = outDoc.getPage(0);
    const media = p0.getMediaBox();
    const bleed = p0.getBleedBox();
    const trim = p0.getTrimBox();
    expect(Math.round(trim.width)).toBe(400);
    expect(Math.round(trim.height)).toBe(560);
    expect(bleed.width - trim.width).toBeCloseTo(mmToPt(3) * 2, 1);
    expect(bleed.height - trim.height).toBeCloseTo(mmToPt(3) * 2, 1);
    expect(media.width).toBeGreaterThan(bleed.width);
    expect(media.height).toBeGreaterThan(bleed.height);

    // Verify embedded image XObject became real 4-channel 8-bit DeviceCMYK!
    let foundCmykImage = false;
    for (const [, obj] of outDoc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      const subtype = obj.dict.lookupMaybe(PDFName.of('Subtype'), PDFName);
      if (subtype?.decodeText() !== 'Image') continue;
      const cs = obj.dict.lookupMaybe(PDFName.of('ColorSpace'), PDFName);
      if (cs?.decodeText() === 'DeviceCMYK') {
        const decoded = decodePDFRawStream(obj).decode();
        expect(decoded.byteLength).toBe(8 * 6 * 4);
        foundCmykImage = true;
      }
    }
    expect(foundCmykImage).toBe(true);

    // Verify PDF/X OutputIntent in Catalog + Info dictionary
    const intents = outDoc.catalog.lookupMaybe(PDFName.of('OutputIntents'), PDFArray);
    expect(intents).toBeDefined();
    expect(intents?.size()).toBe(1);
    const intentDict = outDoc.context.lookupMaybe(intents!.get(0), PDFDict);
    expect(intentDict?.lookupMaybe(PDFName.of('S'), PDFName)?.decodeText()).toBe('GTS_PDFX');
    expect(
      intentDict?.lookupMaybe(PDFName.of('OutputConditionIdentifier'), PDFString)?.decodeText()
    ).toBe('FOGRA39');

    const infoRef = outDoc.context.trailerInfo.Info;
    const infoDict = infoRef instanceof PDFRef ? outDoc.context.lookupMaybe(infoRef, PDFDict) : undefined;
    expect(infoDict?.lookupMaybe(PDFName.of('GTS_PDFXVersion'), PDFString)?.decodeText()).toBe(
      'PDF/X-4'
    );
  });

  it('converts images to 1-channel DeviceGray, downsamples high-res images by DPI & strips metadata', async () => {
    // 1000x200 image exceeds 72 DPI ceiling (792 px)
    const src = await createSampleVectorAndImagePdf(1000, 10);
    const res = await exportPdfWithPrepressOptions(src, 'Manual.pdf', {
      ...EXPORT_PRESET_SPECS['mono-print'].options,
      targetDpi: 72,
      resampleImages: true,
      stripMetadata: true,
    });

    expect(res.imagesConverted).toBe(1);
    expect(res.imagesDownsampled).toBe(1);
    expect(res.suggestedFileName).toBe('Manual-Grayscale-72dpi.pdf');

    const outDoc = await PDFDocument.load(res.bytes);
    expect(outDoc.getTitle() || '').toBe('');
    expect(outDoc.getAuthor() || '').toBe('');

    let foundDownsampledGray = false;
    for (const [, obj] of outDoc.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFRawStream)) continue;
      const subtype = obj.dict.lookupMaybe(PDFName.of('Subtype'), PDFName);
      if (subtype?.decodeText() !== 'Image') continue;
      const cs = obj.dict.lookupMaybe(PDFName.of('ColorSpace'), PDFName);
      const w = obj.dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0;
      if (cs?.decodeText() === 'DeviceGray' && w <= 792) {
        foundDownsampledGray = true;
      }
    }
    expect(foundDownsampledGray).toBe(true);
  });

  it('computes accurate live ink-coverage stats & renders soft-proof / TAC / plate buffers', () => {
    // 4 pixels: pure white, pure black, saturated blue, magenta
    const src = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
      10, 40, 220, 255,
      220, 20, 140, 255,
    ]);
    const dst = new Uint8ClampedArray(src.length);

    const stats = renderSoftProofAndAnalyzeInk(src, dst, 'cmyk-proof', {
      colorSpace: 'cmyk',
      cmykProfile: 'fogra39',
      maxTacPercent: 300,
      preservePureBlackText: true,
    });

    expect(stats.avgK).toBeGreaterThan(20);
    expect(stats.maxTacPercent).toBeLessThanOrEqual(300);
    expect(stats.tacLimitPercent).toBe(300);
    expect(dst[3]).toBe(255);

    // K-plate preview should render pure black pixel as 0 and pure white as 255
    renderSoftProofAndAnalyzeInk(src, dst, 'plate-k', {
      colorSpace: 'cmyk',
      cmykProfile: 'fogra39',
      maxTacPercent: 300,
      preservePureBlackText: true,
    });
    expect(dst[0]).toBe(255);
    expect(dst[4]).toBe(0);

    expect(
      buildSuggestedExportFileName('Deck.pdf', {
        ...EXPORT_PRESET_SPECS['digital-web'].options,
        customFileName: 'Client-Final',
      })
    ).toBe('Client-Final.pdf');

    // Re-exporting an already tagged output replaces the prepress suffix instead of duplicating it
    expect(
      buildSuggestedExportFileName(
        'Brochure-CMYK-FOGRA39-300dpi-bleed3mm.pdf',
        EXPORT_PRESET_SPECS['offset-cmyk'].options
      )
    ).toBe('Brochure-CMYK-FOGRA39-300dpi-bleed3mm.pdf');
    expect(
      buildSuggestedExportFileName(
        'Brochure-CMYK-FOGRA39-300dpi-bleed3mm.pdf',
        EXPORT_PRESET_SPECS['mono-print'].options
      )
    ).toBe('Brochure-Grayscale-300dpi.pdf');
  });
});
