#!/usr/bin/env node
/**
 * Build-time helper to pre-download Apache-2.0 Tesseract 4.0 LSTM language packs
 * (`@tesseract.js-data` / 4.0.0_best_int) into `public/tesseract/tessdata/` for
 * 100% self-hosted commercial deployment with zero runtime third-party CDN calls.
 *
 * Examples:
 *   npm run ocr:fetch-packs -- fra spa ita por
 *   npm run ocr:fetch-packs -- --all
 *   npm run ocr:fetch-packs -- --list
 *   npm run ocr:fetch-packs -- fra --out ./dist/tesseract/tessdata
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const KNOWN_CODES = [
  'eng', 'tur', 'deu', 'fra', 'spa', 'ita', 'por', 'nld',
  'pol', 'rus', 'ukr', 'ell', 'ara', 'heb', 'jpn', 'kor',
  'chi_sim', 'chi_tra', 'hin', 'vie', 'ces', 'swe', 'ron',
];

const args = process.argv.slice(2);
if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
  console.log('Usage: npm run ocr:fetch-packs -- <lang1> [lang2 ...] [--all] [--list] [--out <dir>]');
  console.log('Example: npm run ocr:fetch-packs -- fra spa ita');
  process.exit(0);
}

if (args.includes('--list')) {
  console.log('Supported common Tesseract LSTM pack codes (Apache-2.0):');
  console.log('  ' + KNOWN_CODES.join(', '));
  process.exit(0);
}

let outDir = path.join(ROOT, 'public', 'tesseract', 'tessdata');
const outIdx = args.indexOf('--out');
if (outIdx >= 0 && args[outIdx + 1]) {
  outDir = path.resolve(ROOT, args[outIdx + 1]);
}

const requested = args.includes('--all')
  ? KNOWN_CODES
  : args.filter((a, i) => !a.startsWith('--') && i !== outIdx + 1);

if (requested.length === 0) {
  console.error('No language codes specified. Use e.g. `npm run ocr:fetch-packs -- fra spa`.');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

let fetched = 0;
let skipped = 0;
let failed = 0;

for (const rawCode of requested) {
  const code = rawCode.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!code) continue;
  const dest = path.join(outDir, `${code}.traineddata.gz`);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 50_000) {
    const mb = (fs.statSync(dest).size / (1024 * 1024)).toFixed(2);
    console.log(`[skip] ${code}.traineddata.gz already exists (${mb} MB)`);
    skipped++;
    continue;
  }

  const url = `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`;
  process.stdout.write(`[fetch] ${code} <- ${url} ... `);
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.log(`FAILED (HTTP ${res.status})`);
      failed++;
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    // Verify gzip magic bytes (0x1f 0x8b) and non-trivial model payload
    if (buf.length < 50_000 || buf[0] !== 0x1f || buf[1] !== 0x8b) {
      console.log(`FAILED (unexpected payload: ${buf.length} bytes)`);
      failed++;
      continue;
    }
    fs.writeFileSync(dest, buf);
    console.log(`OK (${(buf.length / (1024 * 1024)).toFixed(2)} MB, Apache-2.0)`);
    fetched++;
  } catch (err) {
    console.log(`ERROR (${err instanceof Error ? err.message : String(err)})`);
    failed++;
  }
}

console.log(`\nDone -> ${outDir} (fetched: ${fetched}, skipped: ${skipped}, failed: ${failed})`);
if (failed > 0) process.exit(1);
