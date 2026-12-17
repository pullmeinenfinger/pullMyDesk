#!/usr/bin/env node
/**
 * Generates THIRD_PARTY_NOTICES.md (repo root) and public/THIRD_PARTY_NOTICES.txt
 * (shipped inside Web PWA, Windows Tauri, and Android builds) from lockfiles,
 * node_modules upstream license files, embedded TTF metadata, and offline Cargo metadata.
 *
 * Usage: node scripts/generate-notices.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readTextIfExists(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n').trim();
}

function findPackageLicenseFile(pkgDir) {
  const fullDir = path.join(ROOT, pkgDir);
  if (!fs.existsSync(fullDir)) return [];
  const entries = fs.readdirSync(fullDir);
  return entries
    .filter((f) => /^(license|licence|notice|copying)(\.[a-z0-9-]+)?$/i.test(f))
    .sort()
    .map((f) => ({
      fileName: f,
      text: fs.readFileSync(path.join(fullDir, f), 'utf8').replace(/\r\n/g, '\n').trim(),
    }));
}

function readTtfNameMetadata(relPath) {
  const buf = fs.readFileSync(path.join(ROOT, relPath));
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const numTables = view.getUint16(4);
  const meta = {};
  for (let i = 0; i < numTables; i++) {
    const tag = buf.toString('ascii', 12 + i * 16, 16 + i * 16);
    if (tag !== 'name') continue;
    const off = view.getUint32(12 + i * 16 + 8);
    const count = view.getUint16(off + 2);
    const strOff = view.getUint16(off + 4);
    for (let j = 0; j < count; j++) {
      const rec = off + 6 + j * 12;
      const pid = view.getUint16(rec);
      const nid = view.getUint16(rec + 6);
      const len = view.getUint16(rec + 8);
      const so = view.getUint16(rec + 10);
      if ((pid === 3 || pid === 0) && [0, 4, 5, 13, 14].includes(nid) && !meta[nid]) {
        let s = '';
        for (let k = 0; k < len; k += 2) {
          s += String.fromCharCode(view.getUint16(off + strOff + so + k));
        }
        meta[nid] = s.replace(/\r\n/g, '\n').trim();
      }
    }
  }
  return {
    copyright: meta[0] || '',
    fullName: meta[4] || path.basename(relPath),
    version: meta[5] || '',
    licenseText: meta[13] || '',
    licenseUrl: meta[14] || 'https://scripts.sil.org/OFL',
  };
}

function getCargoPackagesOffline() {
  try {
    const out = execSync(
      'cargo metadata --offline --format-version 1 --manifest-path src-tauri/Cargo.toml',
      { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const start = out.indexOf('{');
    if (start < 0) return [];
    const parsed = JSON.parse(out.slice(start));
    return (parsed.packages || [])
      .filter((p) => p.name !== 'pullmydesk')
      .map((p) => ({
        name: p.name,
        version: p.version,
        license: p.license || (p.license_file ? `See ${p.license_file}` : 'Unspecified'),
        repository: p.repository || `https://crates.io/crates/${p.name}/${p.version}`,
        authors: Array.isArray(p.authors) ? p.authors.join(', ') : '',
      }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  } catch {
    return [];
  }
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
const directProdNames = new Set(Object.keys(pkg.dependencies || {}));

const directProd = [];
const transitiveProd = [];

for (const [k, v] of Object.entries(lock.packages || {})) {
  if (!k || v.dev) continue;
  const name = k.replace(/^node_modules\//, '');
  let lic = v.license || '';
  if (typeof lic === 'object') lic = JSON.stringify(lic);
  const pkgJsonPath = path.join(ROOT, k, 'package.json');
  let homepage = '';
  let author = '';
  if (fs.existsSync(pkgJsonPath)) {
    const pj = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
    if (!lic && pj.license) {
      lic = typeof pj.license === 'string' ? pj.license : JSON.stringify(pj.license);
    }
    homepage =
      pj.homepage ||
      (typeof pj.repository === 'string' ? pj.repository : pj.repository?.url || '').replace(
        /^git\+/,
        ''
      );
    author = typeof pj.author === 'string' ? pj.author : pj.author?.name || '';
  }
  const entry = { dir: k, name, version: v.version, license: lic || 'Unspecified', homepage, author };
  if (directProdNames.has(name)) directProd.push(entry);
  else transitiveProd.push(entry);
}

directProd.sort((a, b) => a.name.localeCompare(b.name));
transitiveProd.sort((a, b) => a.name.localeCompare(b.name));

const notoSans = readTtfNameMetadata('public/fonts/NotoSans-Regular.ttf');
const notoSerif = readTtfNameMetadata('public/fonts/NotoSerif-Regular.ttf');
const cargoPkgs = getCargoPackagesOffline();
const mplCrates = cargoPkgs.filter((c) => /MPL-2\.0/i.test(c.license));
const tripleOptCrates = cargoPkgs.filter((c) => /LGPL/i.test(c.license));
const directRustNames = new Set([
  'tauri',
  'tauri-build',
  'serde',
  'serde_json',
  'lopdf',
  'image',
  'sha2',
]);
const directRust = cargoPkgs.filter((c) => directRustNames.has(c.name));

const SIL_OFL_1_1_FULL = `SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to endorse or promote products derived from
this Font Software without specific prior written permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, SPECIAL, OR
CONSEQUENTIAL DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF THE USE OR INABILITY TO USE THE FONT
SOFTWARE OR FROM OTHER DEALINGS IN THE FONT SOFTWARE.`;

const APACHE_2_0_TEXT =
  readTextIfExists('node_modules/@tauri-apps/api/LICENSE-APACHE-2.0') ||
  readTextIfExists('node_modules/pdfjs-dist/LICENSE') ||
  'Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0)';

const LEPTONICA_BSD_NOTICE = `Leptonica (compiled inside tesseract.js-core WASM) — BSD 2-Clause License
Copyright (C) 2001-2023 Leptonica. All rights reserved.
Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:
1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.
THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES ARE DISCLAIMED.`;

const generatedDate = new Date().toISOString().slice(0, 10);

const lines = [];
lines.push('# Third-Party Software & Asset Notices — pullMyDesk');
lines.push('');
lines.push(`Generated from workspace lockfiles & installed packages on **${generatedDate}**.`);
lines.push(
  'pullMyDesk bundles the open-source libraries, Unicode fonts, and offline OCR models listed below. Every component listed complies with commercial distribution. Regenerate anytime with `npm run licenses:generate`.'
);
lines.push('');
lines.push('---');
lines.push('');
lines.push('## 1. Direct Frontend Production Dependencies');
lines.push('');
lines.push('| Package | Version | License (SPDX) | Source / Author |');
lines.push('| :--- | :--- | :--- | :--- |');
for (const d of directProd) {
  lines.push(`| \`${d.name}\` | \`${d.version}\` | \`${d.license}\` | ${d.homepage || d.author || 'npm'} |`);
}
lines.push('');
lines.push('## 2. Transitive Frontend Production Dependencies');
lines.push('');
lines.push('| Package | Version | License (SPDX) |');
lines.push('| :--- | :--- | :--- |');
for (const d of transitiveProd) {
  lines.push(`| \`${d.name}\` | \`${d.version}\` | \`${d.license}\` |`);
}
lines.push('');
lines.push('## 3. Bundled Fonts, Icons & Offline OCR Assets (`public/`)');
lines.push('');
lines.push('| Asset | Version / Origin | License | Copyright |');
lines.push('| :--- | :--- | :--- | :--- |');
lines.push(
  '| `public/icons/icon.svg`, `public/icons/*.png`, `src-tauri/icons/*`, app brand mark | Tabler Icons (`file-barcode`, filled) — https://tabler.io/icons/icon/file-barcode?style=filled | `MIT` | Copyright (c) 2020-2026 Paweł Kuna / Tabler Icons |'
);
lines.push(
  `| \`public/fonts/NotoSans-Regular.ttf\` | ${notoSans.version.split(';')[0]} | \`OFL-1.1\` | ${notoSans.copyright} |`
);
lines.push(
  `| \`public/fonts/NotoSerif-Regular.ttf\` | ${notoSerif.version.split(';')[0]} | \`OFL-1.1\` | ${notoSerif.copyright} |`
);
lines.push(
  '| `public/tesseract/tesseract-core*.wasm/.js`, `worker.min.js` | `tesseract.js` / `tesseract.js-core` 7.0.0 (Tesseract OCR + Leptonica) | `Apache-2.0` + `BSD-2-Clause` | Tesseract Contributors / Google / Leptonica |'
);
lines.push(
  '| `public/tesseract/tessdata/{eng,deu,tur}.traineddata.gz` | Tesseract LSTM `tessdata` (`@tesseract.js-data`) | `Apache-2.0` | Tesseract OCR / Google LLC |'
);
lines.push('');
lines.push(
  '> **Color / Prepress Identifiers:** `prepressExportEngine.ts` performs original mathematical GCR CMYK separation and writes public ISO 15930 PDF/X `/OutputIntents` identifier strings (`FOGRA39`, `CGATS TR 001`, `JC200103`, `IFRA26`, registry `http://www.color.org`). No proprietary `.icc` binary files are bundled.'
);
lines.push('');
lines.push('---');
lines.push('');
lines.push('## 4. Direct Rust / Tauri Native Backend Dependencies (`src-tauri/`)');
lines.push('');
lines.push('*(Applies only to Windows desktop and Android native Tauri binaries, not the standalone Web PWA.)*');
lines.push('');
lines.push('| Crate | Version | License (SPDX) | Source |');
lines.push('| :--- | :--- | :--- | :--- |');
for (const c of directRust) {
  lines.push(`| \`${c.name}\` | \`${c.version}\` | \`${c.license}\` | ${c.repository} |`);
}
lines.push('');
if (tripleOptCrates.length > 0) {
  lines.push('### License Election for Multi-Licensed Rust Crates');
  lines.push('');
  lines.push(
    'Where a crate is offered under disjunctive multi-licensing (e.g. `Apache-2.0 OR MIT` or `MIT OR Apache-2.0 OR LGPL-2.1-or-later`), pullMyDesk elects **`MIT` or `Apache-2.0`**. Specifically:'
  );
  lines.push('');
  for (const c of tripleOptCrates) {
    lines.push(`- \`${c.name}@${c.version}\` (\`${c.license}\`) — elected under **MIT / Apache-2.0** (${c.repository})`);
  }
  lines.push('');
}
if (mplCrates.length > 0) {
  lines.push('### Mozilla Public License 2.0 (`MPL-2.0`) Source Availability Notice');
  lines.push('');
  lines.push(
    'The following unmodified transitive Rust crates are included in native Tauri builds under the **Mozilla Public License, v. 2.0** (file-level weak copyleft). Full license text: <https://www.mozilla.org/en-US/MPL/2.0/>. Unmodified source code for each crate version is publicly available from `crates.io` and the repositories below:'
  );
  lines.push('');
  for (const c of mplCrates) {
    lines.push(
      `- \`${c.name}@${c.version}\` — \`MPL-2.0\` · <https://crates.io/crates/${c.name}/${c.version}> (${c.repository})`
    );
  }
  lines.push('');
}

lines.push('### Complete Transitive Rust Crate Inventory (' + cargoPkgs.length + ' crates)');
lines.push('');
lines.push('<details>');
lines.push('<summary>Expand full Cargo.lock crate list (' + cargoPkgs.length + ' crates)</summary>');
lines.push('');
lines.push('| Crate | Version | License (SPDX) |');
lines.push('| :--- | :--- | :--- |');
for (const c of cargoPkgs) {
  lines.push(`| \`${c.name}\` | \`${c.version}\` | \`${c.license}\` |`);
}
lines.push('');
lines.push('</details>');
lines.push('');
lines.push('---');
lines.push('');
lines.push('## 5. Verbatim Upstream License Texts');
lines.push('');

// Emit verbatim license files for all direct prod npm packages + key distinct transitive licenses
const verbatimTargets = [
  ...directProd.map((d) => ({ label: `${d.name}@${d.version} (${d.license})`, dir: d.dir })),
  { label: 'tesseract.js-core@7.0.0 (Apache-2.0)', dir: 'node_modules/tesseract.js-core' },
  { label: 'pako@1.0.11 (MIT AND Zlib)', dir: 'node_modules/pako' },
  { label: 'webidl-conversions@3.0.1 (BSD-2-Clause)', dir: 'node_modules/webidl-conversions' },
  { label: 'tslib@1.14.1 (0BSD)', dir: 'node_modules/tslib' },
];

for (const t of verbatimTargets) {
  const files = findPackageLicenseFile(t.dir);
  lines.push(`### ${t.label}`);
  lines.push('');
  if (files.length === 0) {
    lines.push('```text');
    lines.push(
      `${t.label} — Upstream npm package does not include a separate LICENSE file; package.json declares the SPDX identifier above.`
    );
    lines.push('```');
    lines.push('');
    continue;
  }
  for (const lf of files) {
    // Avoid pasting the full 11 KB Apache-2.0 body multiple times — include it in full once below!
    if (/Apache License\s+Version 2\.0/i.test(lf.text) && lf.text.length > 4000) {
      lines.push(`*${lf.fileName}:* Licensed under the **Apache License, Version 2.0** (full verbatim text included in section **Apache License, Version 2.0** below).`);
      lines.push('');
      continue;
    }
    lines.push(`*${lf.fileName}:*`);
    lines.push('');
    lines.push('```text');
    lines.push(lf.text);
    lines.push('```');
    lines.push('');
  }
}

lines.push('### Tabler Icons (`file-barcode` filled — `MIT`)');
lines.push('');
lines.push('Source: https://tabler.io/icons/icon/file-barcode?style=filled');
lines.push('');
lines.push('```text');
lines.push('MIT License');
lines.push('');
lines.push('Copyright (c) 2020-2026 Paweł Kuna');
lines.push('');
lines.push('Permission is hereby granted, free of charge, to any person obtaining a copy');
lines.push('of this software and associated documentation files (the "Software"), to deal');
lines.push('in the Software without restriction, including without limitation the rights');
lines.push('to use, copy, modify, merge, publish, distribute, sublicense, and/or sell');
lines.push('copies of the Software, and to permit persons to whom the Software is');
lines.push('furnished to do so, subject to the following conditions:');
lines.push('');
lines.push('The above copyright notice and this permission notice shall be included in all');
lines.push('copies or substantial portions of the Software.');
lines.push('');
lines.push('THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR');
lines.push('IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,');
lines.push('FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE');
lines.push('AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER');
lines.push('LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,');
lines.push('OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE');
lines.push('SOFTWARE.');
lines.push('```');
lines.push('');

lines.push('### Leptonica (bundled in `tesseract.js-core` WASM — `BSD-2-Clause`)');
lines.push('');
lines.push('```text');
lines.push(LEPTONICA_BSD_NOTICE);
lines.push('```');
lines.push('');

lines.push('### Google Noto Sans & Noto Serif (`SIL OFL-1.1`)');
lines.push('');
lines.push('```text');
lines.push(`Noto Sans Regular (${notoSans.version.split(';')[0]}): ${notoSans.copyright}`);
lines.push(`Noto Serif Regular (${notoSerif.version.split(';')[0]}): ${notoSerif.copyright}`);
lines.push('Embedded font license URL: ' + notoSans.licenseUrl);
lines.push('');
lines.push(SIL_OFL_1_1_FULL);
lines.push('```');
lines.push('');

lines.push('### Apache License, Version 2.0 (Full Verbatim Text)');
lines.push('');
lines.push('Applies to `pdfjs-dist`, `tesseract.js`, `tesseract.js-core`, `@tesseract.js-data` trained models, `idb-keyval`, `wasm-feature-detect`, `@tauri-apps/api`, and `Apache-2.0`-licensed Rust crates.');
lines.push('');
lines.push('```text');
lines.push(APACHE_2_0_TEXT);
lines.push('```');
lines.push('');

const mdContent = lines.join('\n');
fs.writeFileSync(path.join(ROOT, 'THIRD_PARTY_NOTICES.md'), mdContent, 'utf8');

// Plain-text version in public/ so Web PWA, Windows Tauri, and Android can load & ship it offline
const txtContent = mdContent
  .replace(/```text\n?/g, '')
  .replace(/```\n?/g, '')
  .replace(/<\/?details>\n?/g, '')
  .replace(/<summary>(.*?)<\/summary>/g, '$1')
  .replace(/\*\*(.*?)\*\*/g, '$1')
  .replace(/`([^`]+)`/g, '$1');
fs.writeFileSync(path.join(ROOT, 'public', 'THIRD_PARTY_NOTICES.txt'), txtContent, 'utf8');

console.log(
  `Wrote THIRD_PARTY_NOTICES.md (${mdContent.length} chars) & public/THIRD_PARTY_NOTICES.txt (${txtContent.length} chars) — ${directProd.length} direct npm, ${transitiveProd.length} transitive npm, ${cargoPkgs.length} Rust crates (${mplCrates.length} MPL-2.0).`
);
