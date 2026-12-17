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
  cmyk,
  decodePDFRawStream,
  rgb,
} from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';

/* ============================================================================
 * Module 2 — Pro Prepress & Export PDF Engine (100% Local Offline)
 * Real DeviceCMYK / DeviceGray / sRGB Vector & Raster Separation,
 * Custom DPI (72–600), Bleed + /TrimBox + /BleedBox, Crop & Registration Marks,
 * CMYK Color Bars, TAC Ink-Limit Guard, Soft-Proof Plates & PDF/X OutputIntent
 * ========================================================================== */

export type ExportColorSpace = 'rgb' | 'cmyk' | 'grayscale';
export type ExportPresetId =
  | 'digital-web'
  | 'digital-hd'
  | 'office-print'
  | 'offset-cmyk'
  | 'mono-print'
  | 'custom';

export type CmykProfileId = 'fogra39' | 'swop-v2' | 'japan-2001' | 'newsprint-26';
export type ExportImageCompression = 'jpeg' | 'flate-lossless';
export type ExportPdfStandard = 'standard' | 'pdfx-1a' | 'pdfx-4';
export type ExportBleedMode = 'white' | 'scale-fill';
export type SoftProofViewMode =
  | 'source-rgb'
  | 'cmyk-proof'
  | 'tac-heatmap'
  | 'plate-c'
  | 'plate-m'
  | 'plate-y'
  | 'plate-k';

export interface CmykProfileSpec {
  id: CmykProfileId;
  label: string;
  shortLabel: string;
  identifier: string;
  condition: string;
  registryUrl: string;
  defaultTacPercent: number;
  gcrStrength: number; // 0..1 Gray Component Replacement
  paperWhiteRgb: [number, number, number]; // subtle substrate warmth for soft-proof
  dotGain: number; // simulated midtone press dot gain for soft-proof
}

export const CMYK_PROFILES: Record<CmykProfileId, CmykProfileSpec> = {
  fogra39: {
    id: 'fogra39',
    label: 'ISO Coated v2 (FOGRA39 — EU/Intl Offset)',
    shortLabel: 'FOGRA39',
    identifier: 'FOGRA39',
    condition: 'Offset printing, coated art paper (ISO 12647-2:2004)',
    registryUrl: 'http://www.color.org',
    defaultTacPercent: 300,
    gcrStrength: 0.72,
    paperWhiteRgb: [251, 250, 246],
    dotGain: 0.08,
  },
  'swop-v2': {
    id: 'swop-v2',
    label: 'US Web Coated (SWOP v2 — North America)',
    shortLabel: 'SWOP v2',
    identifier: 'CGATS TR 001',
    condition: 'Heatset web offset coated publication stock (SWOP)',
    registryUrl: 'http://www.color.org',
    defaultTacPercent: 280,
    gcrStrength: 0.66,
    paperWhiteRgb: [249, 247, 241],
    dotGain: 0.11,
  },
  'japan-2001': {
    id: 'japan-2001',
    label: 'Japan Color 2001 Coated (Sheetfed)',
    shortLabel: 'Japan Color',
    identifier: 'JC200103',
    condition: 'Sheetfed offset coated paper (Japan Color 2001)',
    registryUrl: 'http://www.color.org',
    defaultTacPercent: 310,
    gcrStrength: 0.68,
    paperWhiteRgb: [252, 251, 248],
    dotGain: 0.07,
  },
  'newsprint-26': {
    id: 'newsprint-26',
    label: 'ISOnewspaper26v4 (Coldset Newsprint)',
    shortLabel: 'Newsprint',
    identifier: 'IFRA26',
    condition: 'Coldset web offset on standard newsprint (26% dot gain)',
    registryUrl: 'http://www.color.org',
    defaultTacPercent: 240,
    gcrStrength: 0.86,
    paperWhiteRgb: [236, 232, 222],
    dotGain: 0.18,
  },
};

export interface PrepressExportOptions {
  preset: ExportPresetId;
  colorSpace: ExportColorSpace;
  cmykProfile: CmykProfileId;
  maxTacPercent: number; // 200..340
  preservePureBlackText: boolean; // neutral near-black -> 0 0 0 K
  resampleImages: boolean;
  targetDpi: number; // 72..600
  imageCompression: ExportImageCompression;
  jpegQuality: number; // 0.40..0.98
  flattenPagesToRaster: boolean;
  bleedMm: number; // 0..10 (e.g. 0, 3, 5, 3.175)
  bleedMode: ExportBleedMode;
  drawCropMarks: boolean;
  drawBleedGuide: boolean;
  drawRegistrationMarks: boolean;
  drawColorBars: boolean;
  drawPageSlugInfo: boolean;
  pdfStandard: ExportPdfStandard;
  stripMetadata: boolean;
  customFileName?: string;
}

export const EXPORT_PRESET_SPECS: Record<
  Exclude<ExportPresetId, 'custom'>,
  {
    id: Exclude<ExportPresetId, 'custom'>;
    label: string;
    badge: string;
    description: string;
    options: PrepressExportOptions;
  }
> = {
  'digital-web': {
    id: 'digital-web',
    label: 'Digital / Web',
    badge: 'sRGB · 144 DPI',
    description: 'Compact sRGB file with crisp vector text for email, browsers & tablets.',
    options: {
      preset: 'digital-web',
      colorSpace: 'rgb',
      cmykProfile: 'fogra39',
      maxTacPercent: 300,
      preservePureBlackText: false,
      resampleImages: true,
      targetDpi: 144,
      imageCompression: 'jpeg',
      jpegQuality: 0.82,
      flattenPagesToRaster: false,
      bleedMm: 0,
      bleedMode: 'white',
      drawCropMarks: false,
      drawBleedGuide: false,
      drawRegistrationMarks: false,
      drawColorBars: false,
      drawPageSlugInfo: false,
      pdfStandard: 'standard',
      stripMetadata: false,
    },
  },
  'digital-hd': {
    id: 'digital-hd',
    label: 'High-Res Digital',
    badge: 'sRGB · 300 DPI',
    description: 'Retina / archival sRGB quality preserving vector graphics & sharp photos.',
    options: {
      preset: 'digital-hd',
      colorSpace: 'rgb',
      cmykProfile: 'fogra39',
      maxTacPercent: 300,
      preservePureBlackText: false,
      resampleImages: false,
      targetDpi: 300,
      imageCompression: 'flate-lossless',
      jpegQuality: 0.94,
      flattenPagesToRaster: false,
      bleedMm: 0,
      bleedMode: 'white',
      drawCropMarks: false,
      drawBleedGuide: false,
      drawRegistrationMarks: false,
      drawColorBars: false,
      drawPageSlugInfo: false,
      pdfStandard: 'standard',
      stripMetadata: false,
    },
  },
  'office-print': {
    id: 'office-print',
    label: 'Office Print',
    badge: 'sRGB · 300 DPI',
    description: 'Balanced 300 DPI output for laser & inkjet desktop printers.',
    options: {
      preset: 'office-print',
      colorSpace: 'rgb',
      cmykProfile: 'fogra39',
      maxTacPercent: 300,
      preservePureBlackText: true,
      resampleImages: true,
      targetDpi: 300,
      imageCompression: 'jpeg',
      jpegQuality: 0.92,
      flattenPagesToRaster: false,
      bleedMm: 0,
      bleedMode: 'white',
      drawCropMarks: false,
      drawBleedGuide: false,
      drawRegistrationMarks: false,
      drawColorBars: false,
      drawPageSlugInfo: false,
      pdfStandard: 'standard',
      stripMetadata: false,
    },
  },
  'offset-cmyk': {
    id: 'offset-cmyk',
    label: 'Mass Offset Press',
    badge: 'CMYK · 300 DPI',
    description:
      'True DeviceCMYK vectors & images, 100% K text, 3 mm bleed, crop marks, color bars & PDF/X.',
    options: {
      preset: 'offset-cmyk',
      colorSpace: 'cmyk',
      cmykProfile: 'fogra39',
      maxTacPercent: 300,
      preservePureBlackText: true,
      resampleImages: true,
      targetDpi: 300,
      imageCompression: 'flate-lossless',
      jpegQuality: 0.95,
      flattenPagesToRaster: false,
      bleedMm: 3,
      bleedMode: 'scale-fill',
      drawCropMarks: true,
      drawBleedGuide: false,
      drawRegistrationMarks: true,
      drawColorBars: true,
      drawPageSlugInfo: true,
      pdfStandard: 'pdfx-4',
      stripMetadata: false,
    },
  },
  'mono-print': {
    id: 'mono-print',
    label: 'Mono / B&W Press',
    badge: 'Gray · 300 DPI',
    description: 'True 1-channel DeviceGray vectors & images for black-and-white print runs.',
    options: {
      preset: 'mono-print',
      colorSpace: 'grayscale',
      cmykProfile: 'fogra39',
      maxTacPercent: 100,
      preservePureBlackText: true,
      resampleImages: true,
      targetDpi: 300,
      imageCompression: 'flate-lossless',
      jpegQuality: 0.88,
      flattenPagesToRaster: false,
      bleedMm: 0,
      bleedMode: 'white',
      drawCropMarks: false,
      drawBleedGuide: false,
      drawRegistrationMarks: false,
      drawColorBars: false,
      drawPageSlugInfo: false,
      pdfStandard: 'standard',
      stripMetadata: false,
    },
  },
};

export interface InkCoverageStats {
  avgC: number; // 0..100%
  avgM: number;
  avgY: number;
  avgK: number;
  maxTacPercent: number; // 0..400%
  avgTacPercent: number;
  overLimitPixelPercent: number; // 0..100%
  tacLimitPercent: number;
}

export interface PrepressExportResult {
  bytes: Uint8Array;
  originalSize: number;
  exportedSize: number;
  pageCount: number;
  colorSpace: ExportColorSpace;
  cmykProfile: CmykProfileId;
  targetDpi: number;
  bleedMm: number;
  pdfStandard: ExportPdfStandard;
  vectorStreamsConverted: number;
  pureBlackOpsCount: number;
  imagesConverted: number;
  imagesDownsampled: number;
  suggestedFileName: string;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function mmToPt(mm: number): number {
  return (mm * 72) / 25.4;
}

/**
 * Press-grade sRGB -> DeviceCMYK separation using Gray Component Replacement (GCR),
 * optional Pure-K neutral snap (keeps dark gray/black text on the K plate alone!),
 * and Total Area Coverage (TAC) ink-limit clamping.
 */
export function rgbToCmykSeparated(
  rIn: number,
  gIn: number,
  bIn: number,
  opts?: {
    profileId?: CmykProfileId;
    maxTacPercent?: number;
    preservePureBlack?: boolean;
  }
): [number, number, number, number] {
  const r = clamp01(rIn);
  const g = clamp01(gIn);
  const b = clamp01(bIn);

  const profile = CMYK_PROFILES[opts?.profileId ?? 'fogra39'];
  const maxTac = Math.max(1.8, Math.min(4.0, (opts?.maxTacPercent ?? profile.defaultTacPercent) / 100));
  const preserveBlack = opts?.preservePureBlack ?? true;

  // Pure white fast path
  if (r > 0.998 && g > 0.998 && b > 0.998) return [0, 0, 0, 0];

  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;

  // Pure-K snap for neutral grays and near-black text (prevents 4-plate registration blur!)
  if (preserveBlack && chroma <= 0.045) {
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return [0, 0, 0, clamp01(1 - lum)];
  }

  // Raw CMY complement with subtle realistic process-ink absorption compensation
  const rawC = 1 - r;
  const rawM = 1 - g;
  const rawY = 1 - b;
  const minK = Math.min(rawC, rawM, rawY);

  // Smooth GCR curve: light tints stay clean CMY; mid-to-shadow neutrals move smoothly to K
  const gcrFactor =
    minK <= 0.1 ? minK * 0.2 : profile.gcrStrength * Math.pow((minK - 0.08) / 0.92, 1.15);
  let k = clamp01(minK * Math.max(0.25, Math.min(0.98, gcrFactor + (1 - maxC) * 0.18)));

  const denom = Math.max(0.0001, 1 - k * 0.88);
  let c = clamp01((rawC - k * 0.92) / denom);
  let m = clamp01((rawM - k * 0.92) / denom);
  let y = clamp01((rawY - k * 0.92) / denom);

  // For deep non-neutral blacks when preserveBlack is on, bias harder onto K plate
  if (preserveBlack && maxC < 0.14) {
    k = Math.max(k, clamp01(1 - maxC));
  }

  // Enforce Total Area Coverage (TAC = C + M + Y + K <= maxTac)
  const total = c + m + y + k;
  if (total > maxTac) {
    const excess = total - maxTac;
    const sharedCmy = Math.min(c, m, y);
    const kRoom = Math.max(0, 1 - k);
    // Transfer shared CMY (3 units) into K (1 unit) -> saves 2 units of ink per 1 unit K
    const transfer = Math.min(sharedCmy, kRoom, excess * 0.5);
    c -= transfer;
    m -= transfer;
    y -= transfer;
    k += transfer;

    const after = c + m + y + k;
    if (after > maxTac) {
      const cmySum = c + m + y;
      const targetCmy = Math.max(0, maxTac - k);
      if (cmySum > 0.0001) {
        const ratio = targetCmy / cmySum;
        c *= ratio;
        m *= ratio;
        y *= ratio;
      } else {
        k = Math.min(1, maxTac);
      }
    }
  }

  return [clamp01(c), clamp01(m), clamp01(y), clamp01(k)];
}

export function rgbToGrayLuminance(r: number, g: number, b: number): number {
  return clamp01(0.2126 * clamp01(r) + 0.7152 * clamp01(g) + 0.0722 * clamp01(b));
}

/**
 * Simulates printed CMYK ink reflectance on substrate stock (with midtone dot gain
 * and realistic process Cyan/Magenta/Yellow ink gamuts) for interactive Soft-Proofing!
 */
export function cmykToSoftProofRgb(
  cIn: number,
  mIn: number,
  yIn: number,
  kIn: number,
  profileId: CmykProfileId = 'fogra39'
): [number, number, number] {
  const prof = CMYK_PROFILES[profileId];
  const gain = (v: number) => clamp01(v + prof.dotGain * v * (1 - v) * 2.2);
  const c = gain(cIn);
  const m = gain(mIn);
  const y = gain(yIn);
  const k = gain(kIn);

  // Impure process-ink absorption matrix (prints slightly less neon than raw sRGB)
  const rAbs = clamp01(c * 0.87 + m * 0.11 + y * 0.03 + k * 0.91 - c * k * 0.78);
  const gAbs = clamp01(c * 0.24 + m * 0.84 + y * 0.08 + k * 0.91 - m * k * 0.75);
  const bAbs = clamp01(c * 0.08 + m * 0.34 + y * 0.88 + k * 0.92 - y * k * 0.78);

  const [pwR, pwG, pwB] = prof.paperWhiteRgb;
  return [
    Math.round(pwR * (1 - rAbs)),
    Math.round(pwG * (1 - gAbs)),
    Math.round(pwB * (1 - bAbs)),
  ];
}

/**
 * Applies Soft-Proof / Plate Separation / TAC Heatmap filter in-place to an RGBA buffer
 * and computes accurate page ink-coverage metrics for the Export Studio UI.
 */
export function renderSoftProofAndAnalyzeInk(
  srcRgba: Uint8ClampedArray,
  dstRgba: Uint8ClampedArray,
  mode: SoftProofViewMode,
  opts: {
    colorSpace: ExportColorSpace;
    cmykProfile: CmykProfileId;
    maxTacPercent: number;
    preservePureBlackText: boolean;
  }
): InkCoverageStats {
  const pixelCount = Math.floor(srcRgba.length / 4);
  if (pixelCount === 0) {
    return {
      avgC: 0,
      avgM: 0,
      avgY: 0,
      avgK: 0,
      maxTacPercent: 0,
      avgTacPercent: 0,
      overLimitPixelPercent: 0,
      tacLimitPercent: opts.maxTacPercent,
    };
  }

  let sumC = 0;
  let sumM = 0;
  let sumY = 0;
  let sumK = 0;
  let maxTac = 0;
  let overLimitCount = 0;
  const tacLimit = opts.colorSpace === 'grayscale' ? 100 : opts.maxTacPercent;
  const tacWarn = tacLimit * 0.94;

  for (let i = 0; i < srcRgba.length; i += 4) {
    const r = srcRgba[i] / 255;
    const g = srcRgba[i + 1] / 255;
    const b = srcRgba[i + 2] / 255;
    const a = srcRgba[i + 3];

    // Measure unclamped raw separation to spot pixels near/above press ink limit
    const [c, m, y, k] =
      opts.colorSpace === 'grayscale'
        ? ([0, 0, 0, 1 - rgbToGrayLuminance(r, g, b)] as [number, number, number, number])
        : rgbToCmykSeparated(r, g, b, {
            profileId: opts.cmykProfile,
            maxTacPercent: opts.maxTacPercent,
            preservePureBlack: opts.preservePureBlackText,
          });

    // Also compute raw pre-clamp TAC for accurate warning heatmap detection
    const rawMin = Math.min(1 - r, 1 - g, 1 - b);
    const rawUnclampedTac =
      opts.colorSpace === 'grayscale'
        ? k * 100
        : (1 - r + (1 - g) + (1 - b) - rawMin * 1.15) * 100;

    const clampedTac = (c + m + y + k) * 100;
    sumC += c;
    sumM += m;
    sumY += y;
    sumK += k;
    if (clampedTac > maxTac) maxTac = clampedTac;
    if (rawUnclampedTac > tacLimit) overLimitCount++;

    if (mode === 'source-rgb') {
      if (opts.colorSpace === 'grayscale') {
        const gv = Math.round((1 - k) * 255);
        dstRgba[i] = gv;
        dstRgba[i + 1] = gv;
        dstRgba[i + 2] = gv;
      } else {
        dstRgba[i] = srcRgba[i];
        dstRgba[i + 1] = srcRgba[i + 1];
        dstRgba[i + 2] = srcRgba[i + 2];
      }
    } else if (mode === 'cmyk-proof') {
      if (opts.colorSpace === 'grayscale') {
        const prof = CMYK_PROFILES[opts.cmykProfile];
        const gv = 1 - k * 0.91;
        dstRgba[i] = Math.round(prof.paperWhiteRgb[0] * gv);
        dstRgba[i + 1] = Math.round(prof.paperWhiteRgb[1] * gv);
        dstRgba[i + 2] = Math.round(prof.paperWhiteRgb[2] * gv);
      } else {
        const [pr, pg, pb] = cmykToSoftProofRgb(c, m, y, k, opts.cmykProfile);
        dstRgba[i] = pr;
        dstRgba[i + 1] = pg;
        dstRgba[i + 2] = pb;
      }
    } else if (mode === 'tac-heatmap') {
      if (rawUnclampedTac > tacLimit) {
        // Exceeds TAC (clamped on export) -> bold magenta-red alert
        dstRgba[i] = 220;
        dstRgba[i + 1] = 38;
        dstRgba[i + 2] = 95;
      } else if (clampedTac >= tacWarn) {
        // Near TAC threshold -> amber highlight
        dstRgba[i] = 234;
        dstRgba[i + 1] = 154;
        dstRgba[i + 2] = 28;
      } else {
        // Quiet monochrome background so hot ink areas pop clearly
        const base = Math.round(248 - clampedTac * 0.42);
        dstRgba[i] = base;
        dstRgba[i + 1] = base;
        dstRgba[i + 2] = base;
      }
    } else if (mode === 'plate-c') {
      dstRgba[i] = Math.round(255 * (1 - c * 0.95));
      dstRgba[i + 1] = Math.round(255 * (1 - c * 0.22));
      dstRgba[i + 2] = Math.round(255 * (1 - c * 0.04));
    } else if (mode === 'plate-m') {
      dstRgba[i] = Math.round(255 * (1 - m * 0.08));
      dstRgba[i + 1] = Math.round(255 * (1 - m * 0.92));
      dstRgba[i + 2] = Math.round(255 * (1 - m * 0.36));
    } else if (mode === 'plate-y') {
      dstRgba[i] = 255;
      dstRgba[i + 1] = Math.round(255 * (1 - y * 0.1));
      dstRgba[i + 2] = Math.round(255 * (1 - y * 0.96));
    } else if (mode === 'plate-k') {
      const kv = Math.round(255 * (1 - k));
      dstRgba[i] = kv;
      dstRgba[i + 1] = kv;
      dstRgba[i + 2] = kv;
    }
    dstRgba[i + 3] = a;
  }

  const avgC = (sumC / pixelCount) * 100;
  const avgM = (sumM / pixelCount) * 100;
  const avgY = (sumY / pixelCount) * 100;
  const avgK = (sumK / pixelCount) * 100;
  return {
    avgC: Number(avgC.toFixed(1)),
    avgM: Number(avgM.toFixed(1)),
    avgY: Number(avgY.toFixed(1)),
    avgK: Number(avgK.toFixed(1)),
    maxTacPercent: Math.round(maxTac),
    avgTacPercent: Number((avgC + avgM + avgY + avgK).toFixed(1)),
    overLimitPixelPercent: Number(((overLimitCount / pixelCount) * 100).toFixed(2)),
    tacLimitPercent: tacLimit,
  };
}

/* ============================================================================
 * Vector PDF Content-Stream Color Operator Converter (Literal-Safe!)
 * Rewrites `r g b rg` / `r g b RG` -> `c m y k k` / `c m y k K` (or `y g`/`y G`)
 * without ever touching PDF literal strings `(...)`, hex `<...>`, or comments.
 * ========================================================================== */

function fmtPdfNum(n: number): string {
  const s = clamp01(n).toFixed(4);
  return s.replace(/\.?0+$/, '') || '0';
}

export function rewriteContentStreamColorOps(
  streamText: string,
  targetSpace: 'cmyk' | 'grayscale',
  opts: {
    profileId: CmykProfileId;
    maxTacPercent: number;
    preservePureBlackText: boolean;
  }
): { text: string; opsConverted: number; pureBlackOps: number } {
  const len = streamText.length;
  let out = '';
  let i = 0;
  let opsConverted = 0;
  let pureBlackOps = 0;

  // Track recent unquoted chunk outside strings/comments to rewrite `n1 n2 n3 rg|RG`
  const convertSegment = (seg: string): string => {
    let replaced = seg.replace(
      /(^|[\s[\]<>()/{}])([+-]?(?:\d+\.?\d*|\.\d+))\s+([+-]?(?:\d+\.?\d*|\.\d+))\s+([+-]?(?:\d+\.?\d*|\.\d+))\s+(rg|RG)(?=$|[\s[\]<>()/{}%])/g,
      (_match, lead: string, rs: string, gs: string, bs: string, op: string) => {
        const r = Number(rs);
        const g = Number(gs);
        const b = Number(bs);
        if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return _match;
        opsConverted++;
        if (targetSpace === 'grayscale') {
          const lum = rgbToGrayLuminance(r, g, b);
          if (lum <= 0.05) pureBlackOps++;
          return `${lead}${fmtPdfNum(lum)} ${op === 'rg' ? 'g' : 'G'}`;
        }
        const [c, m, y, k] = rgbToCmykSeparated(r, g, b, {
          profileId: opts.profileId,
          maxTacPercent: opts.maxTacPercent,
          preservePureBlack: opts.preservePureBlackText,
        });
        if (c === 0 && m === 0 && y === 0 && k > 0.01) pureBlackOps++;
        return `${lead}${fmtPdfNum(c)} ${fmtPdfNum(m)} ${fmtPdfNum(y)} ${fmtPdfNum(k)} ${
          op === 'rg' ? 'k' : 'K'
        }`;
      }
    );

    // Also upgrade `g`/`G` grayscale ops to explicit `0 0 0 k`/`K` in CMYK mode for strict PDF/X cleanliness!
    if (targetSpace === 'cmyk') {
      replaced = replaced.replace(
        /(^|[\s[\]<>()/{}])([+-]?(?:\d+\.?\d*|\.\d+))\s+(g|G)(?=$|[\s[\]<>()/{}%])/g,
        (_match, lead: string, ys: string, op: string) => {
          const yv = Number(ys);
          if (!Number.isFinite(yv)) return _match;
          opsConverted++;
          const k = clamp01(1 - clamp01(yv));
          if (k > 0.01) pureBlackOps++;
          return `${lead}0 0 0 ${fmtPdfNum(k)} ${op === 'g' ? 'k' : 'K'}`;
        }
      );
    }
    return replaced;
  };

  let segStart = 0;
  while (i < len) {
    const ch = streamText.charCodeAt(i);
    // Literal string (...)
    if (ch === 0x28) {
      if (i > segStart) out += convertSegment(streamText.slice(segStart, i));
      const start = i;
      i++;
      let depth = 1;
      while (i < len && depth > 0) {
        const c2 = streamText.charCodeAt(i);
        if (c2 === 0x5c) {
          i += 2; // escaped char inside literal string
          continue;
        }
        if (c2 === 0x28) depth++;
        else if (c2 === 0x29) depth--;
        i++;
      }
      out += streamText.slice(start, i);
      segStart = i;
      continue;
    }
    // Hex string <...> (skip << dictionary opener)
    if (ch === 0x3c && streamText.charCodeAt(i + 1) !== 0x3c) {
      if (i > segStart) out += convertSegment(streamText.slice(segStart, i));
      const start = i;
      i++;
      while (i < len && streamText.charCodeAt(i) !== 0x3e) i++;
      if (i < len) i++;
      out += streamText.slice(start, i);
      segStart = i;
      continue;
    }
    // Comment %...\n
    if (ch === 0x25) {
      if (i > segStart) out += convertSegment(streamText.slice(segStart, i));
      const start = i;
      while (i < len && streamText.charCodeAt(i) !== 0x0a && streamText.charCodeAt(i) !== 0x0d) {
        i++;
      }
      out += streamText.slice(start, i);
      segStart = i;
      continue;
    }
    i++;
  }

  if (len > segStart) out += convertSegment(streamText.slice(segStart, len));
  return { text: out, opsConverted, pureBlackOps };
}

function bytesToLatin1(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const sub = bytes.subarray(i, i + step);
    chunks.push(String.fromCharCode(...sub));
  }
  return chunks.join('');
}

function latin1ToBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

/* ============================================================================
 * Embedded Raster Image XObject Decoding, Downsampling & Separation
 * ========================================================================== */

function getFilterNames(dict: PDFDict): string[] {
  const f = dict.get(PDFName.of('Filter'));
  if (!f) return [];
  const resolved = dict.context.lookup(f);
  if (resolved instanceof PDFName) return [resolved.decodeText()];
  if (resolved instanceof PDFArray) {
    const out: string[] = [];
    for (let i = 0; i < resolved.size(); i++) {
      const it = dict.context.lookup(resolved.get(i));
      if (it instanceof PDFName) out.push(it.decodeText());
    }
    return out;
  }
  return [];
}

function getSimpleColorSpaceName(dict: PDFDict): string {
  const cs = dict.get(PDFName.of('ColorSpace'));
  if (!cs) return '';
  const resolved = dict.context.lookup(cs);
  if (resolved instanceof PDFName) return resolved.decodeText();
  if (resolved instanceof PDFArray && resolved.size() > 0) {
    const head = dict.context.lookup(resolved.get(0));
    if (head instanceof PDFName) return head.decodeText();
  }
  return '';
}

function resampleRgbNearestOrBox(
  rgbBytes: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): Uint8Array {
  if (srcW === dstW && srcH === dstH) return rgbBytes;
  const out = new Uint8Array(dstW * dstH * 3);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;
  for (let y = 0; y < dstH; y++) {
    const sy0 = Math.min(srcH - 1, Math.floor(y * scaleY));
    const sy1 = Math.min(srcH, Math.max(sy0 + 1, Math.floor((y + 1) * scaleY)));
    for (let x = 0; x < dstW; x++) {
      const sx0 = Math.min(srcW - 1, Math.floor(x * scaleX));
      const sx1 = Math.min(srcW, Math.max(sx0 + 1, Math.floor((x + 1) * scaleX)));
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        for (let sx = sx0; sx < sx1; sx++) {
          const idx = (sy * srcW + sx) * 3;
          sr += rgbBytes[idx];
          sg += rgbBytes[idx + 1];
          sb += rgbBytes[idx + 2];
          cnt++;
        }
      }
      const di = (y * dstW + x) * 3;
      out[di] = Math.round(sr / cnt);
      out[di + 1] = Math.round(sg / cnt);
      out[di + 2] = Math.round(sb / cnt);
    }
  }
  return out;
}

async function decodeJpegViaBrowserCanvas(
  jpegBytes: Uint8Array,
  targetW: number,
  targetH: number
): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const blob = new Blob([new Uint8Array(jpegBytes)], { type: 'image/jpeg' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('JPEG decode failed'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const rgba = ctx.getImageData(0, 0, targetW, targetH).data;
    const rgbOut = new Uint8Array(targetW * targetH * 3);
    for (let p = 0, s = 0, d = 0; p < targetW * targetH; p++, s += 4, d += 3) {
      rgbOut[d] = rgba[s];
      rgbOut[d + 1] = rgba[s + 1];
      rgbOut[d + 2] = rgba[s + 2];
    }
    return rgbOut;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function encodeRgbToJpegViaBrowserCanvas(
  rgbBytes: Uint8Array,
  w: number,
  h: number,
  quality: number
): Promise<Uint8Array | null> {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const imgData = ctx.createImageData(w, h);
    const dst = imgData.data;
    for (let p = 0, s = 0, d = 0; p < w * h; p++, s += 3, d += 4) {
      dst[d] = rgbBytes[s];
      dst[d + 1] = rgbBytes[s + 1];
      dst[d + 2] = rgbBytes[s + 2];
      dst[d + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', Math.max(0.35, Math.min(0.98, quality)))
    );
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

async function convertAndResampleImageXObjects(
  pdfDoc: PDFDocument,
  options: PrepressExportOptions
): Promise<{ imagesConverted: number; imagesDownsampled: number }> {
  let imagesConverted = 0;
  let imagesDownsampled = 0;

  // Approximate pixel ceiling assuming largest photo fills up to an ~11-inch edge
  const maxAllowedAxis = Math.max(180, Math.round((options.targetDpi / 72) * 792));
  const entries = Array.from(pdfDoc.context.enumerateIndirectObjects());

  for (const [ref, obj] of entries) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const subtype = dict.lookupMaybe(PDFName.of('Subtype'), PDFName);
    if (!subtype || subtype.decodeText() !== 'Image') continue;

    // Never corrupt 1-bit masks or image soft masks
    const isMask = dict.get(PDFName.of('ImageMask'));
    if (isMask && isMask.toString() === 'true') continue;

    const w = dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0;
    const h = dict.lookupMaybe(PDFName.of('Height'), PDFNumber)?.asNumber() ?? 0;
    const bpc = dict.lookupMaybe(PDFName.of('BitsPerComponent'), PDFNumber)?.asNumber() ?? 8;
    if (w <= 0 || h <= 0 || bpc !== 8) continue;

    const csName = getSimpleColorSpaceName(dict);
    const filters = getFilterNames(dict);
    const isJpeg = filters.length === 1 && filters[0] === 'DCTDecode';
    const isFlateOrRaw =
      filters.length === 0 || (filters.length === 1 && filters[0] === 'FlateDecode');

    const longEdge = Math.max(w, h);
    const needsDownsample = options.resampleImages && longEdge > maxAllowedAxis;
    const scale = needsDownsample ? maxAllowedAxis / longEdge : 1;
    const dstW = Math.max(1, Math.round(w * scale));
    const dstH = Math.max(1, Math.round(h * scale));

    const needsColorConvert =
      (options.colorSpace === 'cmyk' && csName !== 'DeviceCMYK') ||
      (options.colorSpace === 'grayscale' && csName !== 'DeviceGray');

    const needsRecompress =
      options.colorSpace === 'rgb' &&
      needsDownsample &&
      (isJpeg || isFlateOrRaw);

    if (!needsColorConvert && !needsDownsample && !needsRecompress) continue;
    if (!isJpeg && !isFlateOrRaw) continue;

    // Decode into 3-channel RGB bytes (works in BOTH Browser and Node for raw/Flate RGB!)
    let rgbPixels: Uint8Array | null = null;
    if (isJpeg && csName !== 'DeviceCMYK') {
      rgbPixels = await decodeJpegViaBrowserCanvas(obj.contents, dstW, dstH);
    } else if (isFlateOrRaw) {
      const parms = dict.lookupMaybe(PDFName.of('DecodeParms'), PDFDict);
      const predictor = parms?.lookupMaybe(PDFName.of('Predictor'), PDFNumber)?.asNumber() ?? 1;
      if (predictor <= 1) {
        try {
          const decoded =
            filters.length === 1 ? decodePDFRawStream(obj).decode() : new Uint8Array(obj.contents);
          if (csName === 'DeviceRGB' && decoded.byteLength >= w * h * 3) {
            rgbPixels = resampleRgbNearestOrBox(
              decoded.subarray(0, w * h * 3),
              w,
              h,
              dstW,
              dstH
            );
          } else if (csName === 'DeviceGray' && decoded.byteLength >= w * h) {
            const expanded = new Uint8Array(w * h * 3);
            for (let p = 0; p < w * h; p++) {
              const g = decoded[p];
              expanded[p * 3] = g;
              expanded[p * 3 + 1] = g;
              expanded[p * 3 + 2] = g;
            }
            rgbPixels = resampleRgbNearestOrBox(expanded, w, h, dstW, dstH);
          }
        } catch {
          rgbPixels = null;
        }
      }
    }

    if (!rgbPixels) continue;

    const smaskRef = dict.get(PDFName.of('SMask'));

    if (options.colorSpace === 'cmyk') {
      const cmykBytes = new Uint8Array(dstW * dstH * 4);
      for (let p = 0, s = 0, d = 0; p < dstW * dstH; p++, s += 3, d += 4) {
        const [c, m, y, k] = rgbToCmykSeparated(
          rgbPixels[s] / 255,
          rgbPixels[s + 1] / 255,
          rgbPixels[s + 2] / 255,
          {
            profileId: options.cmykProfile,
            maxTacPercent: options.maxTacPercent,
            preservePureBlack: options.preservePureBlackText,
          }
        );
        cmykBytes[d] = Math.round(c * 255);
        cmykBytes[d + 1] = Math.round(m * 255);
        cmykBytes[d + 2] = Math.round(y * 255);
        cmykBytes[d + 3] = Math.round(k * 255);
      }

      const flated = pdfDoc.context.flateStream(cmykBytes, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: dstW,
        Height: dstH,
        ColorSpace: 'DeviceCMYK',
        BitsPerComponent: 8,
      });
      if (smaskRef) flated.dict.set(PDFName.of('SMask'), smaskRef);
      pdfDoc.context.assign(ref, flated);
      imagesConverted++;
      if (needsDownsample) imagesDownsampled++;
    } else if (options.colorSpace === 'grayscale') {
      const grayBytes = new Uint8Array(dstW * dstH);
      for (let p = 0, s = 0; p < dstW * dstH; p++, s += 3) {
        grayBytes[p] = Math.round(
          rgbToGrayLuminance(
            rgbPixels[s] / 255,
            rgbPixels[s + 1] / 255,
            rgbPixels[s + 2] / 255
          ) * 255
        );
      }
      const flated = pdfDoc.context.flateStream(grayBytes, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: dstW,
        Height: dstH,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
      });
      if (smaskRef) flated.dict.set(PDFName.of('SMask'), smaskRef);
      pdfDoc.context.assign(ref, flated);
      imagesConverted++;
      if (needsDownsample) imagesDownsampled++;
    } else if (needsDownsample) {
      if (options.imageCompression === 'jpeg') {
        const jpg = await encodeRgbToJpegViaBrowserCanvas(
          rgbPixels,
          dstW,
          dstH,
          options.jpegQuality
        );
        if (jpg) {
          const newDict = pdfDoc.context.obj({
            Type: 'XObject',
            Subtype: 'Image',
            Width: dstW,
            Height: dstH,
            ColorSpace: 'DeviceRGB',
            BitsPerComponent: 8,
            Filter: 'DCTDecode',
            Length: jpg.byteLength,
          });
          if (smaskRef) newDict.set(PDFName.of('SMask'), smaskRef);
          pdfDoc.context.assign(ref, PDFRawStream.of(newDict, jpg));
          imagesDownsampled++;
          continue;
        }
      }
      const flated = pdfDoc.context.flateStream(rgbPixels, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: dstW,
        Height: dstH,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
      });
      if (smaskRef) flated.dict.set(PDFName.of('SMask'), smaskRef);
      pdfDoc.context.assign(ref, flated);
      imagesDownsampled++;
    }
  }

  return { imagesConverted, imagesDownsampled };
}

function convertVectorContentStreams(
  pdfDoc: PDFDocument,
  options: PrepressExportOptions
): { vectorStreamsConverted: number; pureBlackOpsCount: number } {
  if (options.colorSpace === 'rgb') {
    return { vectorStreamsConverted: 0, pureBlackOpsCount: 0 };
  }
  const targetSpace = options.colorSpace;
  const visitedRefs = new Set<string>();
  let vectorStreamsConverted = 0;
  let pureBlackOpsCount = 0;

  const processStreamRef = (ref: PDFRef) => {
    const key = ref.toString();
    if (visitedRefs.has(key)) return;
    visitedRefs.add(key);

    const obj = pdfDoc.context.lookup(ref);
    if (!(obj instanceof PDFRawStream)) return;
    const filters = getFilterNames(obj.dict);
    if (filters.length > 1 || (filters.length === 1 && filters[0] !== 'FlateDecode')) return;

    try {
      const raw =
        filters.length === 1 ? decodePDFRawStream(obj).decode() : new Uint8Array(obj.contents);
      const asText = bytesToLatin1(raw);
      const res = rewriteContentStreamColorOps(asText, targetSpace, {
        profileId: options.cmykProfile,
        maxTacPercent: options.maxTacPercent,
        preservePureBlackText: options.preservePureBlackText,
      });
      if (res.opsConverted > 0) {
        const updatedBytes = latin1ToBytes(res.text);
        const compressed = pdfDoc.context.flateStream(updatedBytes);
        // Preserve any extra entries on Form XObject dictionaries (Type, Subtype, BBox, Resources, Matrix)
        for (const [k, v] of obj.dict.entries()) {
          const name = k.decodeText();
          if (name !== 'Length' && name !== 'Filter' && name !== 'DecodeParms') {
            compressed.dict.set(k, v);
          }
        }
        pdfDoc.context.assign(ref, compressed);
        vectorStreamsConverted++;
        pureBlackOpsCount += res.pureBlackOps;
      }
    } catch {
      // leave exotic/unparseable stream untouched
    }
  };

  for (const page of pdfDoc.getPages()) {
    const contents = page.node.get(PDFName.of('Contents'));
    if (contents instanceof PDFRef) {
      processStreamRef(contents);
    } else if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i++) {
        const item = contents.get(i);
        if (item instanceof PDFRef) processStreamRef(item);
      }
    }
  }

  // Also rewrite vector Form XObjects (`/Subtype /Form`) created by embedded pages or stamps
  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.lookupMaybe(PDFName.of('Subtype'), PDFName);
    if (subtype && subtype.decodeText() === 'Form') {
      processStreamRef(ref);
    }
  }

  return { vectorStreamsConverted, pureBlackOpsCount };
}

/* ============================================================================
 * Optional Full-Page Rasterization at Exact Custom DPI (Browser Canvas)
 * ========================================================================== */

async function rasterizeDocumentAtDpi(
  pdfProxy: PDFDocumentProxy,
  options: PrepressExportOptions
): Promise<PDFDocument> {
  const outDoc = await PDFDocument.create();
  const scale = Math.max(0.5, Math.min(8.34, options.targetDpi / 72));

  for (let p = 0; p < pdfProxy.numPages; p++) {
    const srcPage = await pdfProxy.getPage(p + 1);
    const baseVp = srcPage.getViewport({ scale: 1 });
    const vp = srcPage.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable for raster export.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await srcPage.render({ canvasContext: ctx, viewport: vp }).promise;

    const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const w = canvas.width;
    const h = canvas.height;
    const page = outDoc.addPage([baseVp.width, baseVp.height]);

    if (options.colorSpace === 'cmyk') {
      const cmykBytes = new Uint8Array(w * h * 4);
      for (let idx = 0, s = 0, d = 0; idx < w * h; idx++, s += 4, d += 4) {
        const [c, m, y, k] = rgbToCmykSeparated(
          rgba[s] / 255,
          rgba[s + 1] / 255,
          rgba[s + 2] / 255,
          {
            profileId: options.cmykProfile,
            maxTacPercent: options.maxTacPercent,
            preservePureBlack: options.preservePureBlackText,
          }
        );
        cmykBytes[d] = Math.round(c * 255);
        cmykBytes[d + 1] = Math.round(m * 255);
        cmykBytes[d + 2] = Math.round(y * 255);
        cmykBytes[d + 3] = Math.round(k * 255);
      }
      const imgStream = outDoc.context.flateStream(cmykBytes, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: w,
        Height: h,
        ColorSpace: 'DeviceCMYK',
        BitsPerComponent: 8,
      });
      const imgRef = outDoc.context.register(imgStream);
      const xobjs = outDoc.context.obj({ Im0: imgRef });
      const resDict = outDoc.context.obj({ XObject: xobjs });
      page.node.set(PDFName.of('Resources'), resDict);
      const cs = `q ${baseVp.width.toFixed(3)} 0 0 ${baseVp.height.toFixed(3)} 0 0 cm /Im0 Do Q`;
      page.node.set(PDFName.of('Contents'), outDoc.context.register(outDoc.context.flateStream(latin1ToBytes(cs))));
    } else if (options.colorSpace === 'grayscale') {
      const grayBytes = new Uint8Array(w * h);
      for (let idx = 0, s = 0; idx < w * h; idx++, s += 4) {
        grayBytes[idx] = Math.round(
          rgbToGrayLuminance(rgba[s] / 255, rgba[s + 1] / 255, rgba[s + 2] / 255) * 255
        );
      }
      const imgStream = outDoc.context.flateStream(grayBytes, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: w,
        Height: h,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
      });
      const imgRef = outDoc.context.register(imgStream);
      const xobjs = outDoc.context.obj({ Im0: imgRef });
      page.node.set(PDFName.of('Resources'), outDoc.context.obj({ XObject: xobjs }));
      const cs = `q ${baseVp.width.toFixed(3)} 0 0 ${baseVp.height.toFixed(3)} 0 0 cm /Im0 Do Q`;
      page.node.set(PDFName.of('Contents'), outDoc.context.register(outDoc.context.flateStream(latin1ToBytes(cs))));
    } else if (options.imageCompression === 'jpeg') {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', options.jpegQuality)
      );
      if (!blob) throw new Error('JPEG encode failed.');
      const embedded = await outDoc.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      page.drawImage(embedded, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
    } else {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
      if (!blob) throw new Error('PNG encode failed.');
      const embedded = await outDoc.embedPng(new Uint8Array(await blob.arrayBuffer()));
      page.drawImage(embedded, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
    }
  }
  return outDoc;
}

/* ============================================================================
 * Prepress Bleed Sheet Builder (/MediaBox, /BleedBox, /TrimBox + Marks)
 * ========================================================================== */

async function applyPrepressBoxesAndMarks(
  srcDoc: PDFDocument,
  options: PrepressExportOptions,
  fileName: string
): Promise<PDFDocument> {
  const anyMarks =
    options.drawCropMarks ||
    options.drawBleedGuide ||
    options.drawRegistrationMarks ||
    options.drawColorBars ||
    options.drawPageSlugInfo;
  const bleedPt = Math.max(0, mmToPt(options.bleedMm));

  // If no bleed and no marks requested, simply stamp exact /TrimBox & /BleedBox in-place
  if (bleedPt <= 0.01 && !anyMarks) {
    for (const p of srcDoc.getPages()) {
      const { x, y, width, height } = p.getMediaBox();
      p.setTrimBox(x, y, width, height);
      p.setBleedBox(x, y, width, height);
    }
    return srcDoc;
  }

  const outDoc = await PDFDocument.create();
  const slugFont = options.drawPageSlugInfo
    ? await outDoc.embedFont(StandardFonts.Helvetica)
    : null;

  const isCmyk = options.colorSpace === 'cmyk';
  const regInk = isCmyk ? cmyk(1, 1, 1, 1) : rgb(0.05, 0.05, 0.05);
  const keyInk = isCmyk ? cmyk(0, 0, 0, 1) : rgb(0.1, 0.1, 0.1);
  const bleedGuideInk = isCmyk ? cmyk(0, 0.85, 0, 0) : rgb(0.85, 0.12, 0.35);

  const markPad = anyMarks ? mmToPt(options.drawColorBars ? 13.5 : 10) : 0;
  const srcPages = srcDoc.getPages();
  const totalPages = srcPages.length;
  const profile = CMYK_PROFILES[options.cmykProfile];
  const dateStr = new Date().toISOString().slice(0, 10);

  for (let i = 0; i < totalPages; i++) {
    const sp = srcPages[i];
    const box = sp.getCropBox();
    const trimW = Math.max(1, box.width);
    const trimH = Math.max(1, box.height);

    const sheetW = trimW + (bleedPt + markPad) * 2;
    const sheetH = trimH + (bleedPt + markPad) * 2;
    const trimX = markPad + bleedPt;
    const trimY = markPad + bleedPt;
    const bleedX = markPad;
    const bleedY = markPad;
    const bleedW = trimW + bleedPt * 2;
    const bleedH = trimH + bleedPt * 2;

    const dp = outDoc.addPage([sheetW, sheetH]);
    dp.setCropBox(0, 0, sheetW, sheetH);
    dp.setBleedBox(bleedX, bleedY, bleedW, bleedH);
    dp.setTrimBox(trimX, trimY, trimW, trimH);

    // Embed source page content
    if (sp.node.Contents()) {
      try {
        const embedded = await outDoc.embedPage(sp, {
          left: box.x,
          bottom: box.y,
          right: box.x + trimW,
          top: box.y + trimH,
        });
        if (options.bleedMode === 'scale-fill' && bleedPt > 0.01) {
          const sx = bleedW / trimW;
          const sy = bleedH / trimH;
          const s = Math.max(sx, sy);
          const dw = trimW * s;
          const dh = trimH * s;
          dp.drawPage(embedded, {
            x: trimX + (trimW - dw) / 2,
            y: trimY + (trimH - dh) / 2,
            width: dw,
            height: dh,
          });
        } else {
          dp.drawPage(embedded, { x: trimX, y: trimY, width: trimW, height: trimH });
        }
      } catch {
        // blank page
      }
    }

    // Optional Bleed Box hairline guide
    if (options.drawBleedGuide && bleedPt > 0.01) {
      dp.drawRectangle({
        x: bleedX,
        y: bleedY,
        width: bleedW,
        height: bleedH,
        borderColor: bleedGuideInk,
        borderWidth: 0.35,
        borderDashArray: [3, 2],
      });
    }

    // 4-Corner Crop / Trim Marks (offset safely outside bleed zone!)
    if (options.drawCropMarks) {
      const offset = Math.max(mmToPt(2), bleedPt + mmToPt(1.5));
      const len = Math.max(mmToPt(5), Math.min(mmToPt(8), markPad - mmToPt(1.5)));
      const t = 0.32;

      const corners: Array<{ x: number; y: number; dx: number; dy: number }> = [
        { x: trimX, y: trimY, dx: -1, dy: -1 },
        { x: trimX + trimW, y: trimY, dx: 1, dy: -1 },
        { x: trimX, y: trimY + trimH, dx: -1, dy: 1 },
        { x: trimX + trimW, y: trimY + trimH, dx: 1, dy: 1 },
      ];
      for (const c of corners) {
        dp.drawLine({
          start: { x: c.x + c.dx * offset, y: c.y },
          end: { x: c.x + c.dx * (offset + len), y: c.y },
          thickness: t,
          color: regInk,
        });
        dp.drawLine({
          start: { x: c.x, y: c.y + c.dy * offset },
          end: { x: c.x, y: c.y + c.dy * (offset + len) },
          thickness: t,
          color: regInk,
        });
      }
    }

    // 4-Side Registration Target Bullseyes
    if (options.drawRegistrationMarks) {
      const rOuter = 4.2;
      const rInner = 1.8;
      const cross = 6.8;
      const centers = [
        { x: sheetW / 2, y: markPad * 0.48 },
        { x: sheetW / 2, y: sheetH - markPad * 0.48 },
        { x: markPad * 0.48, y: sheetH / 2 },
        { x: sheetW - markPad * 0.48, y: sheetH / 2 },
      ];
      for (const pt of centers) {
        dp.drawCircle({ x: pt.x, y: pt.y, size: rOuter, borderColor: regInk, borderWidth: 0.35 });
        dp.drawCircle({ x: pt.x, y: pt.y, size: rInner, borderColor: regInk, borderWidth: 0.35 });
        dp.drawLine({
          start: { x: pt.x - cross, y: pt.y },
          end: { x: pt.x + cross, y: pt.y },
          thickness: 0.3,
          color: regInk,
        });
        dp.drawLine({
          start: { x: pt.x, y: pt.y - cross },
          end: { x: pt.x, y: pt.y + cross },
          thickness: 0.3,
          color: regInk,
        });
      }
    }

    // CMYK Process + Overprint + Grayscale Calibration Color Bars (Top Slug Area)
    if (options.drawColorBars) {
      const sw = 10.5;
      const sh = 7.5;
      const barY = sheetH - markPad * 0.5 - sh / 2;
      const patches = isCmyk
        ? [
            cmyk(1, 0, 0, 0),
            cmyk(0.5, 0, 0, 0),
            cmyk(0, 1, 0, 0),
            cmyk(0, 0.5, 0, 0),
            cmyk(0, 0, 1, 0),
            cmyk(0, 0, 0.5, 0),
            cmyk(0, 1, 1, 0), // R overprint
            cmyk(1, 0, 1, 0), // G overprint
            cmyk(1, 1, 0, 0), // B overprint
            cmyk(0, 0, 0, 1),
            cmyk(0, 0, 0, 0.75),
            cmyk(0, 0, 0, 0.5),
            cmyk(0, 0, 0, 0.25),
          ]
        : [
            rgb(0, 0.68, 0.94),
            rgb(0.93, 0, 0.55),
            rgb(1, 0.95, 0),
            rgb(0.93, 0.11, 0.14),
            rgb(0, 0.65, 0.31),
            rgb(0.18, 0.19, 0.57),
            rgb(0, 0, 0),
            rgb(0.25, 0.25, 0.25),
            rgb(0.5, 0.5, 0.5),
            rgb(0.75, 0.75, 0.75),
          ];
      const startX = trimX + 6;
      for (let pi = 0; pi < patches.length; pi++) {
        if (startX + (pi + 1) * sw > sheetW / 2 - 14) break;
        dp.drawRectangle({
          x: startX + pi * sw,
          y: barY,
          width: sw,
          height: sh,
          color: patches[pi],
          borderColor: keyInk,
          borderWidth: 0.22,
        });
      }
    }

    // Bottom Slug Metadata Label
    if (options.drawPageSlugInfo && slugFont) {
      const spaceTag =
        options.colorSpace === 'cmyk'
          ? `CMYK (${profile.shortLabel} · TAC ${options.maxTacPercent}%)`
          : options.colorSpace === 'grayscale'
            ? 'DeviceGray'
            : 'sRGB';
      const stdTag =
        options.pdfStandard === 'pdfx-1a'
          ? 'PDF/X-1a'
          : options.pdfStandard === 'pdfx-4'
            ? 'PDF/X-4'
            : 'PDF';
      const safeName = fileName.replace(/[^\x20-\x7e]/g, '_').slice(0, 38);
      const slugText = `${safeName}  |  Page ${i + 1}/${totalPages}  |  ${spaceTag}  |  ${options.targetDpi} DPI  |  Bleed ${options.bleedMm}mm  |  ${stdTag}  |  ${dateStr}`;
      dp.drawText(slugText, {
        x: trimX + 4,
        y: Math.max(4, markPad * 0.34),
        size: 5.5,
        font: slugFont,
        color: keyInk,
      });
    }
  }

  return outDoc;
}

/* ============================================================================
 * PDF/X OutputIntent & Metadata Tagging
 * ========================================================================== */

function attachPdfXOutputIntentAndMetadata(
  pdfDoc: PDFDocument,
  options: PrepressExportOptions,
  origMeta: { title?: string; author?: string; subject?: string }
) {
  if (options.stripMetadata) {
    pdfDoc.setTitle('');
    pdfDoc.setAuthor('');
    pdfDoc.setSubject('');
    pdfDoc.setKeywords([]);
    pdfDoc.setCreator('');
    pdfDoc.setProducer('pullMyDesk');
  } else {
    if (origMeta.title) pdfDoc.setTitle(origMeta.title);
    if (origMeta.author) pdfDoc.setAuthor(origMeta.author);
    if (origMeta.subject) pdfDoc.setSubject(origMeta.subject);
    pdfDoc.setProducer('pullMyDesk — Prepress Export Engine');
  }

  const profile = CMYK_PROFILES[options.cmykProfile];
  if (options.pdfStandard === 'pdfx-1a' || options.pdfStandard === 'pdfx-4') {
    const isCmyk = options.colorSpace === 'cmyk';
    const intentId = isCmyk ? profile.identifier : 'sRGB IEC61966-2.1';
    const intentCond = isCmyk ? profile.condition : 'Standard sRGB Digital Display / Office Print';

    const intentDict = pdfDoc.context.obj({
      Type: PDFName.of('OutputIntent'),
      S: PDFName.of('GTS_PDFX'),
      OutputConditionIdentifier: PDFString.of(intentId),
      OutputCondition: PDFString.of(intentCond),
      RegistryName: PDFString.of(profile.registryUrl),
      Info: PDFString.of(
        isCmyk
          ? `${profile.label} (TAC ${options.maxTacPercent}%)`
          : 'sRGB IEC61966-2.1'
      ),
    });
    const intentsArr = pdfDoc.context.obj([pdfDoc.context.register(intentDict)]);
    pdfDoc.catalog.set(PDFName.of('OutputIntents'), intentsArr);

    // Stamp GTS_PDFXVersion / Conformance in Trailer Info dictionary
    const infoRef = pdfDoc.context.trailerInfo.Info;
    const infoDict =
      infoRef instanceof PDFRef ? pdfDoc.context.lookupMaybe(infoRef, PDFDict) : undefined;
    if (infoDict) {
      if (options.pdfStandard === 'pdfx-1a') {
        infoDict.set(PDFName.of('GTS_PDFXVersion'), PDFString.of('PDF/X-1:2001'));
        infoDict.set(PDFName.of('GTS_PDFXConformance'), PDFString.of('PDF/X-1a:2001'));
      } else {
        infoDict.set(PDFName.of('GTS_PDFXVersion'), PDFString.of('PDF/X-4'));
      }
      infoDict.set(PDFName.of('Trapped'), PDFName.of('False'));
    }
  }
}

export function buildSuggestedExportFileName(
  sourceFileName: string,
  options: PrepressExportOptions
): string {
  if (options.customFileName?.trim()) {
    const clean = options.customFileName.trim();
    return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
  }
  const rawBase = sourceFileName.replace(/\.pdf$/i, '');
  const strippedBase = rawBase.replace(
    /(?:-(?:CMYK-[A-Za-z0-9]+|sRGB|Grayscale)-\d+dpi(?:-bleed[\d.]+mm)?)+$/i,
    ''
  );
  const base = strippedBase || rawBase || 'Document';
  if (options.colorSpace === 'cmyk') {
    const prof = CMYK_PROFILES[options.cmykProfile].shortLabel.replace(/\s+/g, '');
    const bleedSuffix = options.bleedMm > 0 ? `-bleed${options.bleedMm}mm` : '';
    return `${base}-CMYK-${prof}-${options.targetDpi}dpi${bleedSuffix}.pdf`;
  }
  if (options.colorSpace === 'grayscale') {
    return `${base}-Grayscale-${options.targetDpi}dpi.pdf`;
  }
  return `${base}-sRGB-${options.targetDpi}dpi.pdf`;
}

/* ============================================================================
 * Public Entrypoint: exportPdfWithPrepressOptions()
 * ========================================================================== */

export async function exportPdfWithPrepressOptions(
  sourceBytes: Uint8Array,
  sourceFileName: string,
  options: PrepressExportOptions,
  runtime?: { pdfProxy?: PDFDocumentProxy | null }
): Promise<PrepressExportResult> {
  const originalSize = sourceBytes.byteLength;
  const origDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const origMeta = {
    title: origDoc.getTitle(),
    author: origDoc.getAuthor(),
    subject: origDoc.getSubject(),
  };

  let workingDoc: PDFDocument;
  let vectorStreamsConverted = 0;
  let pureBlackOpsCount = 0;
  let imagesConverted = 0;
  let imagesDownsampled = 0;

  if (options.flattenPagesToRaster && runtime?.pdfProxy && typeof document !== 'undefined') {
    workingDoc = await rasterizeDocumentAtDpi(runtime.pdfProxy, options);
    imagesConverted = workingDoc.getPageCount();
  } else {
    workingDoc = origDoc;
    const vecRes = convertVectorContentStreams(workingDoc, options);
    vectorStreamsConverted = vecRes.vectorStreamsConverted;
    pureBlackOpsCount = vecRes.pureBlackOpsCount;

    const imgRes = await convertAndResampleImageXObjects(workingDoc, options);
    imagesConverted = imgRes.imagesConverted;
    imagesDownsampled = imgRes.imagesDownsampled;
  }

  const finalDoc = await applyPrepressBoxesAndMarks(workingDoc, options, sourceFileName);
  attachPdfXOutputIntentAndMetadata(finalDoc, options, origMeta);

  // PDF/X-1a favors classic cross-reference tables (no object streams) for older RIP compatibility
  const useObjectStreams = options.pdfStandard !== 'pdfx-1a';
  const outBytes = await finalDoc.save({ useObjectStreams });

  return {
    bytes: outBytes,
    originalSize,
    exportedSize: outBytes.byteLength,
    pageCount: finalDoc.getPageCount(),
    colorSpace: options.colorSpace,
    cmykProfile: options.cmykProfile,
    targetDpi: options.targetDpi,
    bleedMm: options.bleedMm,
    pdfStandard: options.pdfStandard,
    vectorStreamsConverted,
    pureBlackOpsCount,
    imagesConverted,
    imagesDownsampled,
    suggestedFileName: buildSuggestedExportFileName(sourceFileName, options),
  };
}
