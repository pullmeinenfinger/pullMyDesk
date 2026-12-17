import fs from 'node:fs';
import path from 'node:path';

/**
 * Deterministic i18n Handover Applier
 * 1. Reads batch-1..4 specs + answers from docs/handover/work/
 * 2. Generates src/i18n/sections/m7HandoverSweep.ts (100% EN/TR/DE parity)
 * 3. Injects `useUiPreferences` into components that don't have it yet
 * 4. Safely wires exact JSX attributes (title/placeholder/aria-label) & JSX text nodes to `{t.<key>}`
 */

const ROOT = process.cwd();
const WORK_DIR = path.join(ROOT, 'docs', 'handover', 'work');
const COMP_DIR = path.join(ROOT, 'src', 'components');
const OUT_SECTION = path.join(ROOT, 'src', 'i18n', 'sections', 'm7HandoverSweep.ts');

const BATCH_IDS = [
  'batch-1-canvas-rest',
  'batch-2-print-layout',
  'batch-3-ledger',
  'batch-4-viewer-tools',
];

const EXCLUDED_KEYS = new Set([
  'cvMathHypotPtX',
  'plPromise',
  'plVoidPromise',
  'vtPromise',
  'vtVoidPromise',
]);

function escapeTsSingle(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n');
}

function decodeHtmlEntities(str) {
  return str.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ensureUseUiPreferences(src) {
  let out = src;
  const hasImport = /import\s+\{[^}]*\buseUiPreferences\b[^}]*\}\s+from\s+['"]\.\.\/i18n\/I18nContext['"]/.test(out);
  if (!hasImport) {
    // Insert right after the first import block line (after React import)
    const firstImportEnd = out.indexOf('\n');
    out =
      out.slice(0, firstImportEnd + 1) +
      "import { useUiPreferences } from '../i18n/I18nContext';\n" +
      out.slice(firstImportEnd + 1);
  }

  // Ensure every exported React.FC component in this file has `const { t } = useUiPreferences();`
  const compRe = /(export const [A-Za-z0-9_]+\s*:\s*React\.FC<[^>]*>\s*=\s*\([\s\S]*?\)\s*=>\s*\{)/g;
  out = out.replace(compRe, (match, _g1, offset, full) => {
    const after = full.slice(offset + match.length, offset + match.length + 320);
    if (/\buseUiPreferences\s*\(/.test(after)) return match;
    return `${match}\n  const { t } = useUiPreferences();`;
  });

  return out;
}

function main() {
  const allEntries = []; // { key, rawEn, en, tr, de, files }
  const seenKeys = new Set();

  for (const bid of BATCH_IDS) {
    const spec = JSON.parse(fs.readFileSync(path.join(WORK_DIR, `${bid}.batch.json`), 'utf8'));
    const ans = JSON.parse(fs.readFileSync(path.join(WORK_DIR, `${bid}.answer.json`), 'utf8'));

    for (const item of spec.items) {
      const { key, en: rawEn } = item;
      if (EXCLUDED_KEYS.has(key) || seenKeys.has(key)) continue;
      const tr = ans.tr?.[key];
      const de = ans.de?.[key];
      if (!tr || !de) continue;
      const cleanEn = decodeHtmlEntities(rawEn);
      // Skip strings that are identical across all 3 languages (proper nouns, acronyms, file extensions)
      if (tr === cleanEn && de === cleanEn) continue;
      seenKeys.add(key);
      allEntries.push({
        key,
        rawEn,
        en: cleanEn,
        tr,
        de,
        files: spec.files,
      });
    }
  }

  // Group entries by target component file
  const entriesByFile = new Map();
  for (const e of allEntries) {
    for (const f of e.files) {
      if (!entriesByFile.has(f)) entriesByFile.set(f, []);
      entriesByFile.get(f).push(e);
    }
  }

  // Wire each target TSX file safely
  const wiredKeys = new Set();
  const report = [];

  for (const [fileName, fileEntries] of entriesByFile.entries()) {
    const fullPath = path.join(COMP_DIR, fileName);
    if (!fs.existsSync(fullPath)) continue;
    let src = fs.readFileSync(fullPath, 'utf8');
    let replacementsInFile = 0;

    // Sort longest strings first so shorter substrings never shadow longer ones
    const sorted = [...fileEntries].sort((a, b) => b.rawEn.length - a.rawEn.length);

    // Find the start of the first exported component so we never touch module-level helper components or types
    const firstExportMatch = src.match(/export (?:const|function) [A-Za-z0-9_]+/);
    const safeStart = firstExportMatch ? firstExportMatch.index : 0;
    let prefix = src.slice(0, safeStart);
    let body = src.slice(safeStart);

    for (const entry of sorted) {
      const candidates = entry.rawEn === entry.en ? [entry.rawEn] : [entry.rawEn, entry.en];
      for (const literal of candidates) {
        const esc = escapeRegExp(literal);

        // 1. Safe JSX attributes: title="...", placeholder="...", aria-label="..."
        const attrRe = new RegExp(`(\\b(?:title|placeholder|aria-label)=)"${esc}"`, 'g');
        body = body.replace(attrRe, (_, attrPrefix) => {
          replacementsInFile++;
          wiredKeys.add(entry.key);
          return `${attrPrefix}{t.${entry.key}}`;
        });

        // 2. Safe JSX element text nodes: >LITERAL< (with optional surrounding whitespace/newlines)
        // Guard: only replace when preceded by `>` (not `=>`!) and followed by `<` (a closing or opening JSX tag)
        const jsxRe = new RegExp(`([^=]>\\s*)${esc}(\\s*<\\/?[A-Za-z])`, 'g');
        body = body.replace(jsxRe, (_, left, right) => {
          replacementsInFile++;
          wiredKeys.add(entry.key);
          return `${left}{t.${entry.key}}${right}`;
        });
      }
    }

    if (replacementsInFile > 0) {
      let updated = prefix + body;
      updated = ensureUseUiPreferences(updated);
      fs.writeFileSync(fullPath, updated, 'utf8');
      report.push({ fileName, replacementsInFile });
    }
  }

  // Emit m7HandoverSweep.ts with all wired keys (guaranteed 100% EN/TR/DE parity, zero dead keys)
  const finalEntries = allEntries.filter((e) => wiredKeys.has(e.key));

  const lines = [];
  lines.push('export interface M7Dictionary {');
  for (const e of finalEntries) {
    lines.push(`  ${e.key}: string;`);
  }
  lines.push('}\n');

  lines.push('export const m7En: M7Dictionary = {');
  for (const e of finalEntries) {
    lines.push(`  ${e.key}: '${escapeTsSingle(e.en)}',`);
  }
  lines.push('};\n');

  lines.push('export const m7Tr: M7Dictionary = {');
  for (const e of finalEntries) {
    lines.push(`  ${e.key}: '${escapeTsSingle(e.tr)}',`);
  }
  lines.push('};\n');

  lines.push('export const m7De: M7Dictionary = {');
  for (const e of finalEntries) {
    lines.push(`  ${e.key}: '${escapeTsSingle(e.de)}',`);
  }
  lines.push('};\n');

  fs.writeFileSync(OUT_SECTION, lines.join('\n'), 'utf8');

  console.log(`Generated ${OUT_SECTION} with ${finalEntries.length} keys (EN / TR / DE).`);
  console.log('Wired replacements by component:');
  let totalRep = 0;
  for (const r of report.sort((a, b) => b.replacementsInFile - a.replacementsInFile)) {
    totalRep += r.replacementsInFile;
    console.log(`  ${String(r.replacementsInFile).padStart(4)}  ${r.fileName}`);
  }
  console.log(`  ----\n  ${String(totalRep).padStart(4)}  TOTAL JSX replacements across ${report.length} components`);
}

main();
