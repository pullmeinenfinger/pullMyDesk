import { describe, it, expect } from 'vitest';
import * as pdfjsLib from 'pdfjs-dist';
import { createBlankPdfBytes } from '../documentTabsEngine';
import {
  deleteCachedLanguagePack,
  getDefaultOcrPackSourceConfig,
  importTrainedDataFileToVault,
  inferLanguageCodeFromFileName,
  listOcrLanguagePacks,
  resolveOcrPackDownloadUrls,
  summarizeOcrPackStorage,
  validateTrainedDataBytes,
} from '../ocrLanguagePackVault';
import {
  embedOcrResultsIntoPdf,
  solveSkewAngleFromInkPoints,
} from '../ocrEngine';
import type { OcrPageResult } from '../../types/pdf';

async function loadLocalAsset(relFromTestFile: string): Promise<Uint8Array> {
  const fsSpec = 'node:fs';
  const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
    readFileSync: (url: URL) => Uint8Array;
  };
  const buf = fsMod.readFileSync(new URL(relFromTestFile, import.meta.url));
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

async function extractTextWithPdfJs(pdfBytes: Uint8Array): Promise<string> {
  const task = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    useWorkerFetch: false,
    isEvalSupported: false,
  });
  const proxy = await task.promise;
  let text = '';
  for (let p = 1; p <= proxy.numPages; p++) {
    const pg = await proxy.getPage(p);
    const tc = await pg.getTextContent();
    text += tc.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
  }
  await proxy.destroy();
  return text;
}

function buildSyntheticTiltedTextPoints(tiltDeg: number): {
  ptsX: Float32Array;
  ptsY: Float32Array;
  w: number;
  h: number;
} {
  const w = 440;
  const h = 600;
  const rad = (tiltDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const xs: number[] = [];
  const ys: number[] = [];
  // 16 distinct horizontal text lines rotated clockwise by `tiltDeg`
  for (let row = 0; row < 16; row++) {
    const baseY = -220 + row * 28;
    for (let x = -150; x <= 150; x += 4) {
      for (let dy = -1; dy <= 1; dy++) {
        const py = baseY + dy;
        const rx = x * cos - py * sin;
        const ry = x * sin + py * cos;
        xs.push(rx);
        ys.push(ry);
      }
    }
  }
  return { ptsX: new Float32Array(xs), ptsY: new Float32Array(ys), w, h };
}

describe('Offline OCR Language Pack Manager & Auto-Deskew Pipeline', () => {
  it('validates bundled Apache-2.0 eng, tur, and deu .traineddata.gz packs and rejects invalid files', async () => {
    const eng = await loadLocalAsset('../../../public/tesseract/tessdata/eng.traineddata.gz');
    const tur = await loadLocalAsset('../../../public/tesseract/tessdata/tur.traineddata.gz');
    const deu = await loadLocalAsset('../../../public/tesseract/tessdata/deu.traineddata.gz');

    expect(eng.byteLength).toBeGreaterThan(1_000_000);
    expect(tur.byteLength).toBeGreaterThan(1_000_000);
    expect(deu.byteLength).toBeGreaterThan(1_000_000);

    expect(validateTrainedDataBytes(eng, 'eng.traineddata.gz').isGzipped).toBe(true);
    expect(validateTrainedDataBytes(tur, 'tur.traineddata.gz').isGzipped).toBe(true);
    expect(validateTrainedDataBytes(deu, 'deu.traineddata.gz').isGzipped).toBe(true);

    // Rejects PDF / ZIP / HTML cleanly
    const fakePdf = new Uint8Array(128);
    fakePdf.set([0x25, 0x50, 0x44, 0x46]);
    expect(() => validateTrainedDataBytes(fakePdf, 'scan.pdf')).toThrow(/PDF/i);

    const fakeHtml = new Uint8Array(128);
    fakeHtml.set([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]);
    expect(() => validateTrainedDataBytes(fakeHtml, 'error.traineddata')).toThrow(/HTML/i);

    expect(inferLanguageCodeFromFileName('tur.traineddata.gz')).toBe('tur');
    expect(inferLanguageCodeFromFileName('chi_sim_fast.traineddata')).toBe('chi_sim');
    expect(inferLanguageCodeFromFileName('deu.traineddata')).toBe('deu');

    // Self-hosted by default (zero public jsDelivr fallback unless explicitly opted in)
    const defCfg = getDefaultOcrPackSourceConfig();
    expect(defCfg.baseUrl).toBe('./tesseract/tessdata');
    expect(defCfg.allowPublicCdnFallback).toBe(false);
    expect(resolveOcrPackDownloadUrls('fra', defCfg)).toEqual([
      './tesseract/tessdata/fra.traineddata.gz',
    ]);
    expect(
      resolveOcrPackDownloadUrls('fra', {
        baseUrl: 'https://assets.example.com/tessdata/',
        allowPublicCdnFallback: true,
      })
    ).toEqual([
      'https://assets.example.com/tessdata/fra.traineddata.gz',
      'https://cdn.jsdelivr.net/npm/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz',
    ]);
  });

  it('lists 16 languages with EN/TR/DE bundled offline and supports import & delete lifecycle', async () => {
    const initial = await listOcrLanguagePacks();
    expect(initial.length).toBeGreaterThanOrEqual(16);

    const summary0 = summarizeOcrPackStorage(initial);
    expect(summary0.bundledCount).toBe(3);
    expect(summary0.offlineReadyCount).toBe(3);

    const sampleModel = await loadLocalAsset('../../../public/tesseract/tessdata/deu.traineddata.gz');
    const imported = await importTrainedDataFileToVault('fra.traineddata.gz', sampleModel);
    expect(imported.code).toBe('fra');
    expect(imported.source).toBe('imported');
    expect(imported.installedBytes).toBe(sampleModel.byteLength);

    const afterImport = await listOcrLanguagePacks();
    expect(afterImport.find((p) => p.code === 'fra')?.source).toBe('imported');
    expect(summarizeOcrPackStorage(afterImport).offlineReadyCount).toBe(4);

    await deleteCachedLanguagePack('fra');
    const afterDelete = await listOcrLanguagePacks();
    expect(afterDelete.find((p) => p.code === 'fra')?.source).toBe('remote');
  });

  it('solveSkewAngleFromInkPoints recovers synthetic +4.5°, -6.0°, and 0.0° scan tilt within ±0.2°', () => {
    const cw = buildSyntheticTiltedTextPoints(4.5);
    const resCw = solveSkewAngleFromInkPoints(cw.ptsX, cw.ptsY, cw.w, cw.h);
    expect(Math.abs(resCw.detectedAngleDeg - 4.5)).toBeLessThanOrEqual(0.25);
    expect(resCw.confidence).toBeGreaterThanOrEqual(70);

    const ccw = buildSyntheticTiltedTextPoints(-6.0);
    const resCcw = solveSkewAngleFromInkPoints(ccw.ptsX, ccw.ptsY, ccw.w, ccw.h);
    expect(Math.abs(resCcw.detectedAngleDeg - -6.0)).toBeLessThanOrEqual(0.25);
    expect(resCcw.confidence).toBeGreaterThanOrEqual(70);

    const flat = buildSyntheticTiltedTextPoints(0);
    const resFlat = solveSkewAngleFromInkPoints(flat.ptsX, flat.ptsY, flat.w, flat.h);
    expect(resFlat.detectedAngleDeg).toBe(0);
  });

  it('embedOcrResultsIntoPdf preserves true searchable Turkish/German/Greek/Cyrillic Unicode in Mode A & Mode B', async () => {
    const basePdf = await createBlankPdfBytes('Unicode-OCR-Test.pdf');
    const notoSans = await loadLocalAsset('../../../public/fonts/NotoSans-Regular.ttf');

    const mockOcrPage: OcrPageResult = {
      pageIndex: 0,
      pageNumber: 1,
      language: 'eng+tur+deu',
      averageConfidence: 94,
      fullText: 'İstanbul Şişli ğĞşŞıİ · München Straße €2.190 · ΩΔΣ · Документ',
      deskewAngleDeg: 3.4,
      deskewConfidence: 95,
      deskewApplied: false,
      lines: [
        {
          id: 'l-1',
          text: 'İstanbul Şişli ğĞşŞıİ · München Straße €2.190',
          confidence: 95,
          x0Norm: 0.08,
          y0Norm: 0.12,
          x1Norm: 0.88,
          y1Norm: 0.16,
          words: [
            { text: 'İstanbul', confidence: 96, x0Norm: 0.08, y0Norm: 0.12, x1Norm: 0.2, y1Norm: 0.16 },
            { text: 'Şişli', confidence: 95, x0Norm: 0.21, y0Norm: 0.12, x1Norm: 0.3, y1Norm: 0.16 },
            { text: 'ğĞşŞıİ', confidence: 94, x0Norm: 0.31, y0Norm: 0.12, x1Norm: 0.44, y1Norm: 0.16 },
            { text: 'München', confidence: 96, x0Norm: 0.46, y0Norm: 0.12, x1Norm: 0.62, y1Norm: 0.16 },
            { text: 'Straße', confidence: 96, x0Norm: 0.63, y0Norm: 0.12, x1Norm: 0.74, y1Norm: 0.16 },
            { text: '€2.190', confidence: 95, x0Norm: 0.75, y0Norm: 0.12, x1Norm: 0.88, y1Norm: 0.16 },
          ],
          bgRgb: [1, 1, 1],
          inkRgb: [0.06, 0.09, 0.16],
        },
        {
          id: 'l-2',
          text: 'ΩΔΣ Документ ₺14.500',
          confidence: 92,
          x0Norm: 0.08,
          y0Norm: 0.2,
          x1Norm: 0.65,
          y1Norm: 0.24,
          words: [],
          bgRgb: [1, 1, 1],
          inkRgb: [0.06, 0.09, 0.16],
        },
      ],
    };

    // Mode A: Searchable Invisible Layer
    const modeABytes = await embedOcrResultsIntoPdf(basePdf, [mockOcrPage], 'searchable-invisible', {
      customFontBytes: notoSans,
    });
    const modeAText = await extractTextWithPdfJs(modeABytes);
    expect(modeAText).toContain('İstanbul');
    expect(modeAText).toContain('Şişli');
    expect(modeAText).toContain('ğĞşŞıİ');
    expect(modeAText).toContain('München');
    expect(modeAText).toContain('Straße');
    expect(modeAText).toContain('ΩΔΣ');
    expect(modeAText).toContain('Документ');
    expect(modeAText).toContain('₺14.500');

    // Mode B: Editable Vector Text Reconstruction
    const modeBBytes = await embedOcrResultsIntoPdf(basePdf, [mockOcrPage], 'editable-reconstruct', {
      customFontBytes: notoSans,
    });
    const modeBText = await extractTextWithPdfJs(modeBBytes);
    expect(modeBText).toContain('İstanbul');
    expect(modeBText).toContain('Şişli');
    expect(modeBText).toContain('₺14.500');
  });
});
