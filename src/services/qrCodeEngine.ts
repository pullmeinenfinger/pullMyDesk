import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { QrErrorCorrectionLevel, QrStampOptions } from '../types/pdf';

/* ============================================================================
 * Pure-TS ISO/IEC 18004 QR Code Matrix Generator (Versions 1..15, Byte UTF-8)
 * Zero external dependencies — 100% local & offline
 * ========================================================================== */
const EC_CODEWORDS_PER_BLOCK: Record<QrErrorCorrectionLevel, number[]> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24],
};

const NUM_EC_BLOCKS: Record<QrErrorCorrectionLevel, number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18],
};

const FORMAT_ECC_BITS: Record<QrErrorCorrectionLevel, number> = {
  L: 1, // 01
  M: 0, // 00
  Q: 3, // 11
  H: 2, // 10
};

function getAlignmentCoords(version: number): number[] {
  if (version === 1) return [];
  const numAlign = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step =
    version === 32
      ? 26
      : Math.ceil((size - 13) / (numAlign * 2 - 2)) * 2;
  const coords = [6];
  for (let pos = size - 7; coords.length < numAlign; pos -= step) {
    coords.splice(1, 0, pos);
  }
  return coords;
}

/* GF(256) Reed-Solomon Arithmetic (Primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 = 0x11D) */
function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomonComputeDivisor(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonRemainder(data: Uint8Array, divisor: Uint8Array): Uint8Array {
  const result = new Uint8Array(divisor.length);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ result[0];
    result.copyWithin(0, 1);
    result[divisor.length - 1] = 0;
    for (let j = 0; j < divisor.length; j++) {
      result[j] ^= gfMultiply(divisor[j], factor);
    }
  }
  return result;
}

function buildFunctionTemplate(version: number): {
  size: number;
  modules: boolean[][];
  isFunction: boolean[][];
  rawDataBitsCapacity: number;
} {
  const size = version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  // Timing patterns
  for (let i = 0; i < size; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // 3 Finder patterns + white 1px separators
  const drawFinder = (centerR: number, centerC: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const r = centerR + dy;
        const c = centerC + dx;
        if (r >= 0 && r < size && c >= 0 && c < size) {
          setFunc(r, c, dist !== 2 && dist !== 4);
        }
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(3, size - 4);
  drawFinder(size - 4, 3);

  // Alignment patterns
  const alignCoords = getAlignmentCoords(version);
  const maxIdx = alignCoords.length - 1;
  for (let i = 0; i < alignCoords.length; i++) {
    for (let j = 0; j < alignCoords.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === maxIdx) || (i === maxIdx && j === 0)) {
        continue;
      }
      const cr = alignCoords[i];
      const cc = alignCoords[j];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFunc(cr + dy, cc + dx, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  // Reserve Format Info strips + fixed dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(i, 8, false);
      setFunc(8, i, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true); // Dark module

  // Version Info blocks (Versions >= 7)
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        const dark = ((bits >>> (i * 3 + j)) & 1) !== 0;
        setFunc(size - 11 + j, i, dark);
        setFunc(i, size - 11 + j, dark);
      }
    }
  }

  let freeCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunction[r][c]) freeCount++;
    }
  }

  return { size, modules, isFunction, rawDataBitsCapacity: freeCount };
}

function drawFormatBits(
  modules: boolean[][],
  size: number,
  ecc: QrErrorCorrectionLevel,
  mask: number
) {
  const data = (FORMAT_ECC_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;

  const getBit = (idx: number) => ((bits >>> idx) & 1) !== 0;

  // First copy around TL finder
  for (let i = 0; i <= 5; i++) modules[i][8] = getBit(i);
  modules[7][8] = getBit(6);
  modules[8][8] = getBit(7);
  modules[8][7] = getBit(8);
  for (let i = 9; i < 15; i++) modules[8][14 - i] = getBit(i);

  // Second copy near TR & BL finders
  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = getBit(i);
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = getBit(i);
  modules[size - 8][8] = true;
}

function applyMaskPattern(
  modules: boolean[][],
  isFunction: boolean[][],
  size: number,
  mask: number
) {
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (isFunction[r][c]) continue;
      let invert = false;
      switch (mask) {
        case 0:
          invert = (r + c) % 2 === 0;
          break;
        case 1:
          invert = r % 2 === 0;
          break;
        case 2:
          invert = c % 3 === 0;
          break;
        case 3:
          invert = (r + c) % 3 === 0;
          break;
        case 4:
          invert = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
          break;
        case 5:
          invert = ((r * c) % 2) + ((r * c) % 3) === 0;
          break;
        case 6:
          invert = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
          break;
        case 7:
          invert = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
          break;
      }
      if (invert) modules[r][c] = !modules[r][c];
    }
  }
}

function computePenaltyScore(modules: boolean[][], size: number): number {
  let score = 0;

  // Adjacent runs in rows & columns
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = modules[r][c];
        runLen = 1;
      }
    }
  }
  for (let c = 0; c < size; c++) {
    let runColor = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runColor) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = modules[r][c];
        runLen = 1;
      }
    }
  }

  // 2x2 blocks of identical color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const color = modules[r][c];
      if (
        color === modules[r][c + 1] &&
        color === modules[r + 1][c] &&
        color === modules[r + 1][c + 1]
      ) {
        score += 3;
      }
    }
  }

  return score;
}

export interface QrMatrixResult {
  version: number;
  size: number;
  modules: boolean[][]; // true = dark module
}

export function encodeQrMatrix(
  text: string,
  ecc: QrErrorCorrectionLevel = 'M'
): QrMatrixResult {
  const defaultFallbackUrl =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PUBLIC_APP_URL?.trim()) ||
    'https://example.com';
  const payloadBytes = new TextEncoder().encode(text || defaultFallbackUrl);

  let chosenVersion = 0;
  let totalCodewords = 0;
  let dataCodewordsCap = 0;

  for (let v = 1; v <= 15; v++) {
    const tmpl = buildFunctionTemplate(v);
    const totalCw = Math.floor(tmpl.rawDataBitsCapacity / 8);
    const ecCwTotal = EC_CODEWORDS_PER_BLOCK[ecc][v] * NUM_EC_BLOCKS[ecc][v];
    const dataCw = totalCw - ecCwTotal;
    const countBits = v <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + payloadBytes.length * 8;

    if (neededBits <= dataCw * 8) {
      chosenVersion = v;
      totalCodewords = totalCw;
      dataCodewordsCap = dataCw;
      break;
    }
  }

  if (chosenVersion === 0) {
    throw new Error(
      'QR payload is too long (over ~500 bytes). Shorten the text or switch Error Correction to L.'
    );
  }

  // Pack bitstream: Byte mode (0100) + char count + UTF-8 bytes + terminator + 0xEC/0x11 padding
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(payloadBytes.length, chosenVersion <= 9 ? 8 : 16);
  for (const b of payloadBytes) pushBits(b, 8);

  const capacityBits = dataCodewordsCap * 8;
  pushBits(0, Math.min(4, capacityBits - bits.length));
  pushBits(0, (8 - (bits.length % 8)) % 8);

  for (let padByte = 0xec; bits.length < capacityBits; padByte ^= 0xec ^ 0x11) {
    pushBits(padByte, 8);
  }

  const dataCw = new Uint8Array(dataCodewordsCap);
  for (let i = 0; i < bits.length; i++) {
    dataCw[i >>> 3] |= bits[i] << (7 - (i & 7));
  }

  // Split into blocks, compute Reed-Solomon EC codewords, and interleave!
  const numBlocks = NUM_EC_BLOCKS[ecc][chosenVersion];
  const blockEcLen = EC_CODEWORDS_PER_BLOCK[ecc][chosenVersion];
  const numShortBlocks = numBlocks - (totalCodewords % numBlocks);
  const shortBlockLen = Math.floor(totalCodewords / numBlocks);
  const shortDataLen = shortBlockLen - blockEcLen;

  const rsDivisor = reedSolomonComputeDivisor(blockEcLen);
  const blocksData: Uint8Array[] = [];
  const blocksEc: Uint8Array[] = [];
  let offset = 0;

  for (let b = 0; b < numBlocks; b++) {
    const dLen = shortDataLen + (b < numShortBlocks ? 0 : 1);
    const dat = dataCw.subarray(offset, offset + dLen);
    offset += dLen;
    blocksData.push(dat);
    blocksEc.push(reedSolomonRemainder(dat, rsDivisor));
  }

  const interleaved = new Uint8Array(totalCodewords);
  let outPos = 0;
  const maxDataLen = shortDataLen + 1;
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < blocksData[b].length) {
        interleaved[outPos++] = blocksData[b][i];
      }
    }
  }
  for (let i = 0; i < blockEcLen; i++) {
    for (let b = 0; b < numBlocks; b++) {
      interleaved[outPos++] = blocksEc[b][i];
    }
  }

  const base = buildFunctionTemplate(chosenVersion);
  const { size, isFunction } = base;

  // Place interleaved codewords in upward/downward 2-column zigzag (skipping col 6)
  let bitIdx = 0;
  const totalBits = interleaved.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!isFunction[r][c] && bitIdx < totalBits) {
          const dark = ((interleaved[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
          base.modules[r][c] = dark;
          bitIdx++;
        }
      }
    }
  }

  // Evaluate all 8 mask patterns and choose lowest penalty score
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestGrid = base.modules;

  for (let m = 0; m < 8; m++) {
    const candidate = base.modules.map((row) => [...row]);
    applyMaskPattern(candidate, isFunction, size, m);
    drawFormatBits(candidate, size, ecc, m);
    const penalty = computePenaltyScore(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = m;
      bestGrid = candidate;
    }
  }

  // Ensure format bits are drawn on winning grid
  drawFormatBits(bestGrid, size, ecc, bestMask);

  return { version: chosenVersion, size, modules: bestGrid };
}

/* ============================================================================
 * SVG, High-DPI PNG & Vector PDF Stamper
 * ========================================================================== */
export function renderQrCodeSvgString(
  qr: QrMatrixResult,
  darkColorHex = '#0f172a',
  whiteBackdrop = true,
  quietZoneModules = 3
): string {
  const total = qr.size + quietZoneModules * 2;
  const paths: string[] = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        paths.push(`M${c + quietZoneModules},${r + quietZoneModules}h1v1h-1z`);
      }
    }
  }
  const bgRect = whiteBackdrop
    ? `<rect width="${total}" height="${total}" fill="#ffffff" rx="1.2"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">${bgRect}<path d="${paths.join(
    ''
  )}" fill="${darkColorHex}"/></svg>`;
}

export function renderQrCodePngDataUrl(
  qr: QrMatrixResult,
  pixelSize = 600,
  darkColorHex = '#0f172a',
  whiteBackdrop = true,
  quietZoneModules = 3
): string {
  const total = qr.size + quietZoneModules * 2;
  const scale = Math.max(4, Math.floor(pixelSize / total));
  const canvasSize = total * scale;

  const canvas = document.createElement('canvas');
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext('2d')!;

  if (whiteBackdrop) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasSize, canvasSize);
  } else {
    ctx.clearRect(0, 0, canvasSize, canvasSize);
  }

  ctx.fillStyle = darkColorHex;
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect(
          (c + quietZoneModules) * scale,
          (r + quietZoneModules) * scale,
          scale,
          scale
        );
      }
    }
  }
  return canvas.toDataURL('image/png');
}

function hexToPdfRgb(hex: string) {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return rgb(r, g, b);
  }
  return rgb(0.06, 0.09, 0.16);
}

/**
 * Stamps a 100% vector QR code directly onto the target PDF pages using merged horizontal runs
 * of `page.drawRectangle(...)` so zoom at 1600% stays infinitely sharp!
 */
export async function stampVectorQrOntoPdf(
  sourceBytes: Uint8Array,
  opts: QrStampOptions,
  activePageIndex: number,
  selectedPages: number[]
): Promise<{ bytes: Uint8Array; stampedPages: number; version: number }> {
  const qr = encodeQrMatrix(opts.payload, opts.ecc);
  const doc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const totalPages = doc.getPageCount();

  let targets: number[] = [];
  if (opts.pageScope === 'current') {
    targets = [Math.max(0, Math.min(totalPages - 1, activePageIndex))];
  } else if (opts.pageScope === 'first') {
    targets = [0];
  } else if (opts.pageScope === 'last') {
    targets = [Math.max(0, totalPages - 1)];
  } else if (opts.pageScope === 'selected' && selectedPages.length > 0) {
    targets = [...selectedPages].filter((i) => i >= 0 && i < totalPages);
  } else {
    targets = Array.from({ length: totalPages }, (_, i) => i);
  }

  const mmToPt = 72 / 25.4;
  const qrBoxPt = Math.max(28, Math.min(280, opts.sizeMm * mmToPt));
  const marginPt = Math.max(8, Math.min(100, opts.marginMm * mmToPt));
  const quiet = 2.5;
  const totalModules = qr.size + quiet * 2;
  const modPt = qrBoxPt / totalModules;
  const darkColor = hexToPdfRgb(opts.darkColorHex);

  const cleanCaption = opts.captionText.replace(/[^\x20-\x7e]/g, '').trim();
  const font = cleanCaption ? await doc.embedFont(StandardFonts.HelveticaBold) : null;
  const captionExtraH = cleanCaption ? 12 : 0;

  for (const pageIdx of targets) {
    const page = doc.getPage(pageIdx);
    const box = page.getCropBox() ?? page.getMediaBox();

    let boxX = box.x + box.width - marginPt - qrBoxPt;
    let boxY = box.y + marginPt + captionExtraH;

    if (opts.corner === 'bottom-left') {
      boxX = box.x + marginPt;
      boxY = box.y + marginPt + captionExtraH;
    } else if (opts.corner === 'top-right') {
      boxX = box.x + box.width - marginPt - qrBoxPt;
      boxY = box.y + box.height - marginPt - qrBoxPt;
    } else if (opts.corner === 'top-left') {
      boxX = box.x + marginPt;
      boxY = box.y + box.height - marginPt - qrBoxPt;
    } else if (opts.corner === 'center') {
      boxX = box.x + (box.width - qrBoxPt) / 2;
      boxY = box.y + (box.height - qrBoxPt) / 2;
    }

    if (opts.whiteBackdrop) {
      page.drawRectangle({
        x: boxX,
        y: boxY - captionExtraH,
        width: qrBoxPt,
        height: qrBoxPt + captionExtraH,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.88, 0.91, 0.94),
        borderWidth: 0.6,
      });
    }

    // Merge contiguous horizontal dark modules per row for minimal PDF stream size & zero sub-pixel seams
    for (let r = 0; r < qr.size; r++) {
      const pdfY = boxY + (qr.size - 1 - r + quiet) * modPt;
      let c = 0;
      while (c < qr.size) {
        if (!qr.modules[r][c]) {
          c++;
          continue;
        }
        let runEnd = c + 1;
        while (runEnd < qr.size && qr.modules[r][runEnd]) runEnd++;
        const runLen = runEnd - c;

        page.drawRectangle({
          x: boxX + (c + quiet) * modPt,
          y: pdfY,
          width: runLen * modPt + 0.04,
          height: modPt + 0.04,
          color: darkColor,
        });
        c = runEnd;
      }
    }

    if (cleanCaption && font) {
      const fontSize = Math.max(6.5, Math.min(9.5, qrBoxPt * 0.09));
      const tw = font.widthOfTextAtSize(cleanCaption, fontSize);
      page.drawText(cleanCaption, {
        x: boxX + (qrBoxPt - tw) / 2,
        y: boxY - captionExtraH + 3,
        size: fontSize,
        font,
        color: darkColor,
      });
    }
  }

  const saved = await doc.save({ useObjectStreams: true });
  return { bytes: saved, stampedPages: targets.length, version: qr.version };
}
