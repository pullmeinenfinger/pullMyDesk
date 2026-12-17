import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/* ============================================================================
 * Zero-Dependency Anti-Aliased PNG Icon Generator for pullMyDesk
 * Produces PWA (192, 512, 512-maskable, 180 apple-touch) & Tauri (256, 512) PNGs
 * matching public/icons/icon.svg with 2x2 supersampling.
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

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

// Pre-sample the signature ink wave curve in 512x512 icon space
const SIG_PTS = [];
for (let i = 0; i <= 80; i++) {
  const t = i / 80;
  const x = 166 + t * 180;
  const y = 368 - Math.sin(t * Math.PI * 2.15) * 20 - Math.sin(t * Math.PI) * 8;
  SIG_PTS.push([x, y]);
}

function distToSigWave(x, y) {
  let minD = 1e9;
  for (let i = 0; i < SIG_PTS.length - 1; i++) {
    const [ax, ay] = SIG_PTS[i];
    const [bx, by] = SIG_PTS[i + 1];
    const vx = bx - ax;
    const vy = by - ay;
    const l2 = vx * vx + vy * vy || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2));
    const d = Math.hypot(x - (ax + u * vx), y - (ay + u * vy));
    if (d < minD) minD = d;
  }
  return minD;
}

function sampleIconPixel(nx, ny, maskable) {
  // Map normalized [0..1] to 512x512 space (inset slightly for maskable safe zone)
  const scale = maskable ? 0.82 : 1.0;
  const x = (nx - 0.5) / scale * 512 + 256;
  const y = (ny - 0.5) / scale * 512 + 256;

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

  // 2. White PDF Page Sheet (120..364, 96..444) with dog-ear cut at top-right (296,96)->(364,164)
  const dPageBox = sdRoundedBox(x, y, 242, 270, 122, 174, 26);
  const cutPlane = (x - 296) + (96 - y); // > 0 outside the cut triangle
  if (dPageBox <= 0 && cutPlane <= 0) {
    r = 255;
    g = 255;
    b = 255;

    // 3. Folded corner triangle (#bae6fd) inside x in [296..364], y in [96..164]
    if (x >= 296 && y <= 164) {
      r = 186;
      g = 230;
      b = 253;
    }

    // 4. Three crisp document text lines
    if (sdRoundedBox(x, y, 244, 221, 80, 11, 11) <= 0) {
      r = 15; g = 23; b = 42; // #0f172a
    } else if (
      sdRoundedBox(x, y, 256, 265, 92, 9, 9) <= 0 ||
      sdRoundedBox(x, y, 232, 303, 68, 9, 9) <= 0
    ) {
      r = 100; g = 116; b = 139; // #64748b
    }

    // 5. Signature ink accent wave (#38bdf8 -> #2563eb)
    if (x >= 150 && x <= 362 && y >= 328 && y <= 414) {
      const dSig = distToSigWave(x, y);
      if (dSig <= 10.5) {
        const st = Math.max(0, Math.min(1, (x - 166) / 180));
        r = lerp(56, 37, st);
        g = lerp(189, 99, st);
        b = lerp(248, 235, st);
      }
    }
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
  { file: 'src-tauri/icons/128x128@2x.png', size: 256, maskable: false },
  { file: 'src-tauri/icons/icon.png', size: 512, maskable: false },
];

for (const t of targets) {
  const abs = path.resolve(process.cwd(), t.file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const png = renderIconPng(t.size, t.maskable);
  fs.writeFileSync(abs, png);
  console.log(`Generated ${t.file} (${t.size}x${t.size}, ${(png.length / 1024).toFixed(1)} KB)`);
}
