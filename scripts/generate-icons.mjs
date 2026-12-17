import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/* ============================================================================
 * Zero-Dependency Anti-Aliased PNG & ICO Icon Generator for pullMyDesk
 * Produces PWA (192, 512, 512-maskable, 180 apple-touch) & Tauri
 * (32, 128, 256, 512 PNG + multi-resolution Windows .ico) matching
 * public/icons/icon.svg (Tabler file-barcode) with 2x2 supersampling.
 * ========================================================================== */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * (width * 4 + 1);
    raw[rowOff] = 0; // filter None
    rgba.copy(raw, rowOff + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodePngsToIco(entries) {
  // Vista+ PNG-in-ICO container supporting 32, 64, 128, 256px crisp icons
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirSize = entries.length * 16;
  let offset = 6 + dirSize;
  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0; // palette colors
    dir[3] = 0; // reserved
    dir.writeUInt16LE(1, 4); // color planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirBuffers.push(dir);
    dataBuffers.push(png);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function isInsideFileBarcodeGlyph(gx, gy) {
  // Exact Tabler `icon-tabler-file-barcode` geometry in 0..24 viewBox space:
  // 1. Folded corner triangle: (15, 2.586) -> (19.414, 7) -> (15, 7)
  if (gx >= 15 && gy <= 7 && (gx - 15) <= (gy - 2.586)) {
    return true;
  }

  // 2. Main page body: x in [4, 20], y in [2, 22], rounded corners r=3
  if (sdRoundedBox(gx, gy, 12, 12, 8, 10, 3) > 0) {
    return false;
  }

  // Top-right corner notch: remove x > 13 && y < 9, with inner fillet r=2 at (15, 7)
  if (gx > 13 && gy < 9) {
    if (gx >= 15 || gy <= 7) {
      return false;
    }
    // Inside [13..15] x [7..9]: keep only the concave fillet outside the circle centered at (15, 7) r=2
    if (Math.hypot(gx - 15, gy - 7) < 2) {
      return false;
    }
  }

  // 3. Three barcode cutouts (punched out of the filled page)
  // Left bar: x in [7, 10], y in [12, 17], r=1
  if (sdRoundedBox(gx, gy, 8.5, 14.5, 1.5, 2.5, 1) <= 0) return false;
  // Middle thin bar: x in [11, 13], y in [12, 17], r=1
  if (sdRoundedBox(gx, gy, 12, 14.5, 1.0, 2.5, 1) <= 0) return false;
  // Right bar: x in [14, 17], y in [12, 17], r=1
  if (sdRoundedBox(gx, gy, 15.5, 14.5, 1.5, 2.5, 1) <= 0) return false;

  return true;
}

function sampleIconPixel(nx, ny, maskable) {
  // Map normalized [0..1] to 512x512 space (inset slightly for maskable safe zone)
  const scale = maskable ? 0.82 : 1.0;
  const x = ((nx - 0.5) / scale) * 512 + 256;
  const y = ((ny - 0.5) / scale) * 512 + 256;

  // 1. Background gradient (#0f172a -> #1d4ed8)
  const gradT = (nx + ny) * 0.5;
  let r = lerp(15, 29, gradT);
  let g = lerp(23, 78, gradT);
  let b = lerp(42, 216, gradT);
  let a = 255;

  if (!maskable) {
    const dBg = sdRoundedBox(nx * 512, ny * 512, 256, 256, 256, 256, 112);
    if (dBg > 0.75) return [0, 0, 0, 0];
    if (dBg > -0.75) {
      a = Math.round(255 * Math.max(0, Math.min(1, 0.5 - dBg / 1.5)));
    }
  }

  // 2. Map 512x512 icon space to Tabler 0..24 viewBox (translate 88, scale 14)
  const gx = (x - 88) / 14;
  const gy = (y - 88) / 14;
  if (isInsideFileBarcodeGlyph(gx, gy)) {
    r = 255;
    g = 255;
    b = 255;
  }

  return [Math.round(r), Math.round(g), Math.round(b), a];
}

function renderIconPng(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const offsets = [0.25, 0.75];
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (const oy of offsets) {
        for (const ox of offsets) {
          const [r, g, b, a] = sampleIconPixel((px + ox) / size, (py + oy) / size, maskable);
          sr += r * a;
          sg += g * a;
          sb += b * a;
          sa += a;
        }
      }
      const idx = (py * size + px) * 4;
      const outA = Math.round(sa / 4);
      if (sa > 0) {
        rgba[idx] = Math.round(sr / sa);
        rgba[idx + 1] = Math.round(sg / sa);
        rgba[idx + 2] = Math.round(sb / sa);
        rgba[idx + 3] = outA;
      }
    }
  }
  return encodeRgbaToPng(size, size, rgba);
}

const targets = [
  { file: 'public/icons/apple-touch-icon.png', size: 180, maskable: true },
  { file: 'public/icons/icon-192.png', size: 192, maskable: false },
  { file: 'public/icons/icon-512.png', size: 512, maskable: false },
  { file: 'public/icons/icon-512-maskable.png', size: 512, maskable: true },
  { file: 'src-tauri/icons/32x32.png', size: 32, maskable: false },
  { file: 'src-tauri/icons/128x128.png', size: 128, maskable: false },
  { file: 'src-tauri/icons/128x128@2x.png', size: 256, maskable: false },
  { file: 'src-tauri/icons/icon.png', size: 512, maskable: false },
];

const generatedBySize = new Map();
for (const t of targets) {
  const abs = path.resolve(process.cwd(), t.file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const png = renderIconPng(t.size, t.maskable);
  fs.writeFileSync(abs, png);
  if (!t.maskable) generatedBySize.set(t.size, png);
  console.log(`Generated ${t.file} (${t.size}x${t.size}, ${(png.length / 1024).toFixed(1)} KB)`);
}

// Multi-resolution Windows ICO (32, 64, 128, 256)
const icoEntries = [32, 64, 128, 256].map((size) => ({
  size,
  png: generatedBySize.get(size) || renderIconPng(size, false),
}));
const icoBuf = encodePngsToIco(icoEntries);
const icoPath = path.resolve(process.cwd(), 'src-tauri/icons/icon.ico');
fs.writeFileSync(icoPath, icoBuf);
console.log(`Generated src-tauri/icons/icon.ico (32/64/128/256px, ${(icoBuf.length / 1024).toFixed(1)} KB)`);
