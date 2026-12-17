import type {
  ForensicSignatureWatermarkInfo,
  SignatureAntiCopyConfig,
  SignatureWatermarkPreset,
} from '../types/pdf';

const FORENSIC_MAGIC = [0x4c, 0x50, 0x53, 0x57]; // "LPSW" (LocalPDF Signature Watermark)

export const DEFAULT_ANTI_COPY_CONFIG: SignatureAntiCopyConfig = {
  enabled: true,
  preset: 'subtle-notary',
  purposeNote: '',
  includeDocName: true,
  includeDocHash: true,
  includeDate: true,
  inkKnockoutInterlock: true,
  invisibleForensicTag: true,
  fuseIntoPageRasterOnFlatten: true,
  opacity: 0.52,
};

export function createPresetAntiCopyConfig(
  preset: SignatureWatermarkPreset,
  overrides: Partial<SignatureAntiCopyConfig> = {}
): SignatureAntiCopyConfig {
  if (preset === 'none') {
    return {
      ...DEFAULT_ANTI_COPY_CONFIG,
      enabled: false,
      preset: 'none',
      inkKnockoutInterlock: false,
      invisibleForensicTag: false,
      fuseIntoPageRasterOnFlatten: false,
      opacity: 0,
      ...overrides,
    };
  }
  if (preset === 'subtle-notary') {
    return {
      ...DEFAULT_ANTI_COPY_CONFIG,
      enabled: true,
      preset: 'subtle-notary',
      inkKnockoutInterlock: false,
      invisibleForensicTag: true,
      fuseIntoPageRasterOnFlatten: true,
      opacity: 0.42,
      ...overrides,
    };
  }
  if (preset === 'banknote-guilloche') {
    return {
      ...DEFAULT_ANTI_COPY_CONFIG,
      enabled: true,
      preset: 'banknote-guilloche',
      inkKnockoutInterlock: true,
      invisibleForensicTag: true,
      fuseIntoPageRasterOnFlatten: true,
      opacity: 0.56,
      ...overrides,
    };
  }
  return {
    ...DEFAULT_ANTI_COPY_CONFIG,
    enabled: true,
    preset: 'forensic-shield',
    inkKnockoutInterlock: true,
    invisibleForensicTag: true,
    fuseIntoPageRasterOnFlatten: true,
    opacity: 0.72,
    ...overrides,
  };
}

/**
 * Computes a short, deterministic 8-hex-char SHA-256 Document Binding ID from PDF bytes
 * so every watermarked signature is cryptographically tied to the exact document.
 */
export async function computeDocumentBindingHash(pdfBytes: Uint8Array | null): Promise<string> {
  if (!pdfBytes || pdfBytes.byteLength === 0) return '00000000';
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new Uint8Array(pdfBytes))
  );
  return Array.from(digest.subarray(0, 4))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
}

/**
 * Formats the visible document-binding stamp string woven across and beneath the signature.
 */
export function buildSignatureBindingCaption(params: {
  config: SignatureAntiCopyConfig;
  fileName: string;
  docHashHex: string;
  dateIso: string;
}): string {
  const { config, fileName, docHashHex, dateIso } = params;
  const parts: string[] = [];
  if (config.purposeNote.trim()) {
    parts.push(config.purposeNote.trim().toUpperCase().slice(0, 42));
  }
  if (config.includeDocName && fileName.trim()) {
    const cleanName = fileName.replace(/\.pdf$/i, '').slice(0, 26);
    parts.push(`ONLY FOR: ${cleanName}`);
  }
  if (config.includeDate && dateIso) {
    parts.push(dateIso);
  }
  if (config.includeDocHash && docHashHex) {
    parts.push(`DOC#${docHashHex.slice(0, 8).toUpperCase()}`);
  }
  if (parts.length === 0) {
    parts.push(`PROTECTED SIGNATURE · ${dateIso}`);
  }
  return parts.join(' · ');
}

/* ============================================================================
 * CRC-32 & Lossless Pixel-Level Forensic LSB Steganography (Alpha=255 Carrier)
 * ========================================================================== */
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ForensicPayloadData {
  docName: string;
  docHash: string;
  dateIso: string;
  purpose: string;
  preset: SignatureWatermarkPreset;
}

/**
 * Encodes a CRC-32 protected forensic ownership payload invisibly into the LSBs of
 * opaque (`alpha === 255`) R/G/B channels inside an RGBA pixel buffer.
 * Using only `alpha === 255` pixels avoids browser premultiplied-alpha rounding corruption!
 */
export function encodeForensicWatermarkIntoRgba(
  rgba: Uint8ClampedArray,
  payload: ForensicPayloadData
): boolean {
  const jsonBytes = new TextEncoder().encode(
    JSON.stringify({
      d: payload.docName.slice(0, 48),
      h: payload.docHash.slice(0, 12),
      t: payload.dateIso.slice(0, 16),
      p: payload.purpose.slice(0, 48),
      m: payload.preset,
    })
  );
  const checksum = crc32(jsonBytes);
  // Frame: [4B magic "LPSW"] [2B big-endian len] [N B payload] [4B CRC-32]
  const frame = new Uint8Array(4 + 2 + jsonBytes.length + 4);
  frame.set(FORENSIC_MAGIC, 0);
  frame[4] = (jsonBytes.length >> 8) & 0xff;
  frame[5] = jsonBytes.length & 0xff;
  frame.set(jsonBytes, 6);
  const crcOff = 6 + jsonBytes.length;
  frame[crcOff] = (checksum >>> 24) & 0xff;
  frame[crcOff + 1] = (checksum >>> 16) & 0xff;
  frame[crcOff + 2] = (checksum >>> 8) & 0xff;
  frame[crcOff + 3] = checksum & 0xff;

  const totalBits = frame.length * 8;
  // Collect opaque pixel indices (`alpha === 255`) — 3 bits per opaque pixel (R, G, B LSB)
  const opaqueOffsets: number[] = [];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 255) {
      opaqueOffsets.push(i);
    }
  }
  if (opaqueOffsets.length * 3 < totalBits) {
    return false;
  }

  let bitIdx = 0;
  for (let k = 0; k < opaqueOffsets.length && bitIdx < totalBits; k++) {
    const px = opaqueOffsets[k];
    for (let ch = 0; ch < 3 && bitIdx < totalBits; ch++) {
      const bytePos = bitIdx >> 3;
      const bitPos = 7 - (bitIdx & 7);
      const bit = (frame[bytePos] >> bitPos) & 1;
      rgba[px + ch] = (rgba[px + ch] & 0xfe) | bit;
      bitIdx++;
    }
  }
  return true;
}

/**
 * Decodes and CRC-32 verifies an invisible LocalPDF forensic signature watermark
 * from an RGBA pixel buffer (e.g. from a suspect cropped signature PNG).
 */
export function decodeForensicWatermarkFromRgba(
  rgba: Uint8ClampedArray
): ForensicSignatureWatermarkInfo {
  const opaqueOffsets: number[] = [];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 255) {
      opaqueOffsets.push(i);
    }
  }
  if (opaqueOffsets.length * 3 < 80) {
    return { found: false, verifiedCrc: false };
  }

  const readBytes = (startBit: number, byteCount: number): Uint8Array | null => {
    if (startBit + byteCount * 8 > opaqueOffsets.length * 3) return null;
    const out = new Uint8Array(byteCount);
    for (let b = 0; b < byteCount; b++) {
      let val = 0;
      for (let bit = 0; bit < 8; bit++) {
        const globalBit = startBit + b * 8 + bit;
        const pxIdx = Math.floor(globalBit / 3);
        const ch = globalBit % 3;
        val = (val << 1) | (rgba[opaqueOffsets[pxIdx] + ch] & 1);
      }
      out[b] = val;
    }
    return out;
  };

  const header = readBytes(0, 6);
  if (!header) return { found: false, verifiedCrc: false };
  for (let i = 0; i < 4; i++) {
    if (header[i] !== FORENSIC_MAGIC[i]) {
      return { found: false, verifiedCrc: false };
    }
  }

  const len = (header[4] << 8) | header[5];
  if (len <= 0 || len > 1024) {
    return { found: false, verifiedCrc: false };
  }

  const bodyAndCrc = readBytes(48, len + 4);
  if (!bodyAndCrc) return { found: false, verifiedCrc: false };

  const jsonBytes = bodyAndCrc.subarray(0, len);
  const storedCrc =
    ((bodyAndCrc[len] << 24) |
      (bodyAndCrc[len + 1] << 16) |
      (bodyAndCrc[len + 2] << 8) |
      bodyAndCrc[len + 3]) >>>
    0;
  const computedCrc = crc32(jsonBytes);
  const verifiedCrc = storedCrc === computedCrc;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(jsonBytes)) as {
      d?: string;
      h?: string;
      t?: string;
      p?: string;
      m?: SignatureWatermarkPreset;
    };
    return {
      found: true,
      docName: parsed.d || '',
      docHash: parsed.h || '',
      dateIso: parsed.t || '',
      purpose: parsed.p || '',
      preset: parsed.m || 'subtle-notary',
      verifiedCrc,
    };
  } catch {
    return { found: false, verifiedCrc: false };
  }
}

/* ============================================================================
 * Visual Multi-Layer Anti-Copy Signature Compositor (Canvas 2D)
 * ========================================================================== */
function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode signature image'));
    img.src = dataUrl;
  });
}

function drawBanknoteGuillocheMesh(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  docHashHex: string,
  intensity: 'subtle' | 'banknote' | 'forensic',
  opacity: number
) {
  // Derive deterministic wave frequencies from the document's SHA-256 hash so every PDF has a unique wave pattern!
  const seed = parseInt(docHashHex.slice(0, 6), 16) || 0x42a719;
  const f1 = 2.6 + ((seed & 0x1f) / 31) * 1.8;
  const f2 = 6.2 + (((seed >> 5) & 0x1f) / 31) * 2.8;
  const phase = ((seed >> 10) & 0xff) / 40;

  const waveCount = intensity === 'subtle' ? 4 : intensity === 'banknote' ? 9 : 13;
  const strokeAlpha = Math.min(0.65, opacity * (intensity === 'subtle' ? 0.55 : 0.72));

  ctx.save();
  ctx.lineWidth = intensity === 'forensic' ? 1.15 : 0.95;

  for (let k = 0; k < waveCount; k++) {
    const yBase = (h * 0.14) + ((h * 0.68) * k) / Math.max(1, waveCount - 1);
    const amp1 = (intensity === 'subtle' ? 6 : 11) + (k % 3) * 3;
    const amp2 = intensity === 'subtle' ? 2.5 : 5.5;
    ctx.strokeStyle =
      k % 2 === 0
        ? `rgba(82, 74, 152, ${strokeAlpha})`
        : `rgba(42, 118, 108, ${strokeAlpha * 0.85})`;
    ctx.beginPath();
    for (let x = 8; x <= w - 8; x += 4) {
      const t = (x / w) * Math.PI * 2;
      const y =
        yBase +
        Math.sin(t * f1 + phase + k * 0.45) * amp1 +
        Math.cos(t * f2 - phase * 0.7 + k * 0.9) * amp2;
      if (x === 8) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Fine diagonal security hatch in banknote / forensic presets
  if (intensity !== 'subtle') {
    ctx.strokeStyle = `rgba(92, 82, 162, ${strokeAlpha * 0.42})`;
    ctx.lineWidth = 0.75;
    const step = intensity === 'forensic' ? 16 : 24;
    for (let x = -h; x < w + h; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x + h * 0.6, h - 28);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Generates a high-DPI Anti-Copy Protected Signature PNG binding a handwritten signature
 * visually AND forensically to the exact PDF document:
 * - Layer 1: Document-unique Banknote Guilloché wave mesh + diagonal document-bound micro-text
 * - Layer 2: Ink-stroke micro-knockout interlock (defeats magic-wand / background removal theft!)
 * - Layer 3: Compact opaque micro-binding strip + lossless invisible CRC-32 LSB forensic payload
 */
export async function renderAntiCopyProtectedSignature(params: {
  rawSignatureDataUrl: string;
  config: SignatureAntiCopyConfig;
  fileName: string;
  docHashHex: string;
  dateIso?: string;
}): Promise<{
  dataUrl: string;
  aspectRatio: number;
  caption: string;
  forensicEmbedded: boolean;
}> {
  const { rawSignatureDataUrl, config, fileName, docHashHex } = params;
  const dateIso = params.dateIso || new Date().toISOString().slice(0, 10);

  if (!config.enabled || config.preset === 'none') {
    const img = await loadImageFromDataUrl(rawSignatureDataUrl);
    return {
      dataUrl: rawSignatureDataUrl,
      aspectRatio: img.naturalWidth / Math.max(1, img.naturalHeight),
      caption: '',
      forensicEmbedded: false,
    };
  }

  const sigImg = await loadImageFromDataUrl(rawSignatureDataUrl);
  const srcAspect = sigImg.naturalWidth / Math.max(1, sigImg.naturalHeight);

  // High-DPI crisp canvas (960px wide so micro-text & guilloché print razor-sharp at 300 DPI)
  const canvasW = 960;
  const sigAreaH = Math.max(220, Math.min(460, Math.round(canvasW / Math.max(1.4, Math.min(4.4, srcAspect)))));
  const stripH = 34; // Compact opaque bottom document-binding bar (also carries lossless LSB stego!)
  const canvasH = sigAreaH + stripH;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl: rawSignatureDataUrl,
      aspectRatio: srcAspect,
      caption: '',
      forensicEmbedded: false,
    };
  }

  const caption = buildSignatureBindingCaption({
    config,
    fileName,
    docHashHex,
    dateIso,
  });

  const intensity: 'subtle' | 'banknote' | 'forensic' =
    config.preset === 'forensic-shield'
      ? 'forensic'
      : config.preset === 'banknote-guilloche'
        ? 'banknote'
        : 'subtle';

  // 1. Subtle frame & Document-unique Guilloché wave pattern behind the signature
  drawBanknoteGuillocheMesh(ctx, canvasW, sigAreaH, docHashHex, intensity, config.opacity);

  // 2. Draw handwritten signature ink centered cleanly inside sigAreaH
  const padX = 44;
  const padY = 18;
  const availW = canvasW - padX * 2;
  const availH = sigAreaH - padY * 2;
  const fitScale = Math.min(availW / Math.max(1, sigImg.naturalWidth), availH / Math.max(1, sigImg.naturalHeight));
  const drawW = sigImg.naturalWidth * fitScale;
  const drawH = sigImg.naturalHeight * fitScale;
  const drawX = (canvasW - drawW) / 2;
  const drawY = (sigAreaH - drawH) / 2;
  ctx.drawImage(sigImg, drawX, drawY, drawW, drawH);

  // 3. Layer 2: Ink-Stroke Micro-Knockout (carves ultra-fine diagonal security micro-breaks right through ink!)
  if (config.inkKnockoutInterlock && intensity !== 'subtle') {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = intensity === 'forensic' ? 1.35 : 0.9;
    const koStep = intensity === 'forensic' ? 22 : 34;
    for (let x = -sigAreaH; x < canvasW + sigAreaH; x += koStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + sigAreaH * 0.55, sigAreaH);
      ctx.stroke();
    }
    if (intensity === 'forensic') {
      // Micro-etched document hash carved directly across the ink strokes
      ctx.translate(canvasW / 2, sigAreaH / 2);
      ctx.rotate(-0.22);
      ctx.font = '700 13px "Courier New", monospace';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.textAlign = 'center';
      ctx.fillText(`DOC#${docHashHex} · ${dateIso} · NOT FOR REUSE`, 0, 4);
    }
    ctx.restore();
  }

  // 4. Diagonal Document-Bound Micro-Text Woven OVER the Signature Ink (resists background removal!)
  ctx.save();
  ctx.beginPath();
  ctx.rect(4, 4, canvasW - 8, sigAreaH - 6);
  ctx.clip();
  ctx.translate(canvasW / 2, sigAreaH / 2);
  ctx.rotate(-0.24);
  ctx.font =
    intensity === 'forensic'
      ? '700 15px "Segoe UI", Inter, sans-serif'
      : '600 13.5px "Segoe UI", Inter, sans-serif';
  ctx.textAlign = 'center';
  const textAlpha = Math.min(0.72, config.opacity * (intensity === 'subtle' ? 0.55 : 0.85));
  ctx.fillStyle = `rgba(48, 42, 108, ${textAlpha})`;

  const repeatLine = `${caption}   •   ${caption}   •   ${caption}`;
  const rowGap = intensity === 'subtle' ? 68 : intensity === 'banknote' ? 48 : 36;
  for (let row = -3; row <= 3; row++) {
    ctx.fillText(repeatLine, (row % 2) * 70, row * rowGap);
  }
  ctx.restore();

  // 5. Crisp Opaque (`alpha = 255`) Bottom Document-Binding Micro-Bar (human-readable proof + lossless stego carrier)
  ctx.save();
  ctx.fillStyle = '#f2f0f8';
  ctx.fillRect(0, sigAreaH, canvasW, stripH);
  ctx.fillStyle = '#6359b8';
  ctx.fillRect(0, sigAreaH, canvasW, 2);
  ctx.fillStyle = '#25213a';
  ctx.font = '700 15px "Segoe UI", Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(caption, canvasW / 2, sigAreaH + stripH / 2 + 1, canvasW - 24);
  ctx.restore();

  // 6. Layer 3: Invisible Forensic LSB Steganographic Watermark (encoded strictly into alpha=255 pixels)
  let forensicEmbedded = false;
  if (config.invisibleForensicTag) {
    const imgData = ctx.getImageData(0, 0, canvasW, canvasH);
    forensicEmbedded = encodeForensicWatermarkIntoRgba(imgData.data, {
      docName: fileName,
      docHash: docHashHex,
      dateIso,
      purpose: config.purposeNote.trim(),
      preset: config.preset,
    });
    if (forensicEmbedded) {
      ctx.putImageData(imgData, 0, 0);
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    aspectRatio: canvasW / canvasH,
    caption,
    forensicEmbedded,
  };
}

/**
 * Inspects an uploaded or captured signature PNG image for a hidden LocalPDF forensic watermark.
 */
export async function inspectSignatureImageForForensicWatermark(
  fileOrDataUrl: File | string
): Promise<ForensicSignatureWatermarkInfo> {
  let dataUrl: string;
  if (typeof fileOrDataUrl === 'string') {
    dataUrl = fileOrDataUrl;
  } else {
    dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(fileOrDataUrl);
    });
  }

  const img = await loadImageFromDataUrl(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { found: false, verifiedCrc: false };
  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return decodeForensicWatermarkFromRgba(imgData.data);
}
