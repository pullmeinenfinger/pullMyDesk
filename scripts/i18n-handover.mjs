import fs from 'node:fs';
import path from 'node:path';

/**
 * pullMyDesk — Zero-Source-Leak i18n Handover Script
 * Subcommands:
 *   node scripts/i18n-handover.mjs scan
 *   node scripts/i18n-handover.mjs build <batch-id>
 *   node scripts/i18n-handover.mjs check <batch-id>
 */

const ROOT = process.cwd();
const COMP_DIR = path.join(ROOT, 'src', 'components');
const HANDOVER_DIR = path.join(ROOT, 'docs', 'handover');
const WORK_DIR = path.join(HANDOVER_DIR, 'work');
const CARD_PATH = path.join(HANDOVER_DIR, 'translations.md');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function isLikelyUiEnglish(str) {
  const s = str.trim();
  if (s.length < 2 || s.length > 140) return false;
  if (!/[A-Za-z]{2,}/.test(s)) return false;
  // Skip CSS/code-like tokens, URLs, pure symbols, hex, numbers, mime types
  if (/^(https?:|mailto:|data:|application\/|image\/|text\/|#[0-9a-fA-F]{3,8}$)/.test(s)) return false;
  if (/^[a-z0-9_.:/-]+$/i.test(s) && !/^[A-Z][a-z]{2,}$/.test(s)) return false;
  if (/^[A-Z0-9_/-]+$/.test(s) && s.length <= 4) return false; // short acronyms like PDF, SVG, PNG, DPI, RGB
  if (s.includes('=>') || s.includes('===') || s.includes('&&') || s.includes('||')) return false;
  return true;
}

function scanComponentHardcodedStrings(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const hits = new Map(); // text -> { context, line }
  const lines = src.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // 1. title="...", placeholder="...", aria-label="..."
    const attrRe = /\b(title|placeholder|aria-label)="([^"{}]+)"/g;
    let m;
    while ((m = attrRe.exec(line)) !== null) {
      const txt = m[2].trim();
      if (isLikelyUiEnglish(txt) && !hits.has(txt)) {
        hits.set(txt, { context: m[1], line: i + 1 });
      }
    }
    // 2. JSX text directly between > and < on a single line (excluding comments/SVG/code)
    const jsxRe = />([^<>{}`]+)</g;
    while ((m = jsxRe.exec(line)) !== null) {
      const txt = m[1].replace(/\s+/g, ' ').trim();
      if (isLikelyUiEnglish(txt) && !hits.has(txt)) {
        hits.set(txt, { context: 'label', line: i + 1 });
      }
    }
  }
  return Array.from(hits.entries()).map(([en, meta]) => ({ en, ...meta }));
}

function cmdScan() {
  const files = fs
    .readdirSync(COMP_DIR)
    .filter((f) => f.endsWith('.tsx'))
    .sort();
  let total = 0;
  console.log('=== Remaining Hardcoded English UI Strings by Component ===');
  for (const f of files) {
    const list = scanComponentHardcodedStrings(path.join(COMP_DIR, f));
    if (list.length > 0) {
      total += list.length;
      console.log(`${String(list.length).padStart(4)}  ${f}`);
    }
  }
  console.log(`----\n${String(total).padStart(4)}  TOTAL candidate strings`);
}

function stripNotSentSections(cardMd) {
  // Remove any `## ... (not sent)` section up to the next `## ` heading
  return cardMd.replace(/^## [^\n]*\(not sent\)[\s\S]*?(?=^## |\Z)/gm, '').trim();
}

function assertNoPrivateLeaks(text) {
  const badPatterns = [
    /[A-Za-z]:\\Users\\/i,
    /\/Users\/[A-Za-z0-9_.-]+/i,
    /AIza[0-9A-Za-z_-]{20,}/,
    /sk-[A-Za-z0-9]{20,}/,
  ];
  for (const re of badPatterns) {
    if (re.test(text)) {
      throw new Error(`Refused to build prompt: matched forbidden private pattern ${re}`);
    }
  }
}

function cmdBuild(batchId) {
  if (!batchId) {
    console.error('Usage: node scripts/i18n-handover.mjs build <batch-id>');
    process.exit(1);
  }
  ensureDir(WORK_DIR);
  const specPath = path.join(WORK_DIR, `${batchId}.batch.json`);
  if (!fs.existsSync(specPath)) {
    console.error(`Missing batch spec: ${specPath}`);
    process.exit(1);
  }
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const rawCard = fs.readFileSync(CARD_PATH, 'utf8');
  const cleanCard = stripNotSentSections(rawCard).replaceAll('{{for}}', spec.scopeLabel || batchId);

  const itemsBlock = JSON.stringify(spec.items, null, 2);
  const prompt = `${cleanCard}

---

## Batch to Translate: ${spec.scopeLabel || batchId} (${spec.items.length} entries)

Translate EVERY entry below from \`en\` into \`tr\` (natural Turkish) and \`de\` (German, formal \`Sie\` / concise UI infinitives or imperatives). Return ONLY the JSON object specified in **The answer** section above.

\`\`\`json
${itemsBlock}
\`\`\`
`;

  assertNoPrivateLeaks(prompt);
  const outPath = path.join(WORK_DIR, `${batchId}.prompt.md`);
  fs.writeFileSync(outPath, prompt, 'utf8');
  console.log(`Wrote clean prompt (${spec.items.length} entries, ${prompt.length} chars): ${outPath}`);
}

function extractPlaceholders(str) {
  return Array.from(new Set((str.match(/\{[a-zA-Z0-9_]+\}/g) || []))).sort();
}

function stripCodeFences(raw) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function cmdCheck(batchId) {
  if (!batchId) {
    console.error('Usage: node scripts/i18n-handover.mjs check <batch-id>');
    process.exit(1);
  }
  const specPath = path.join(WORK_DIR, `${batchId}.batch.json`);
  const ansPath = path.join(WORK_DIR, `${batchId}.answer.json`);
  if (!fs.existsSync(specPath)) {
    console.error(`Missing batch spec: ${specPath}`);
    process.exit(1);
  }
  if (!fs.existsSync(ansPath)) {
    console.error(`Missing answer file: ${ansPath}`);
    process.exit(1);
  }

  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const rawAns = fs.readFileSync(ansPath, 'utf8').replace(/^\uFEFF/, '');
  let parsed;
  try {
    parsed = JSON.parse(stripCodeFences(rawAns));
  } catch (err) {
    console.error('Invalid JSON in answer file:', err.message);
    process.exit(1);
  }

  const trMap = parsed.tr || {};
  const deMap = parsed.de || {};
  const doubts = Array.isArray(parsed.doubts) ? parsed.doubts : [];

  const issues = [];
  const expectedKeys = new Set(spec.items.map((x) => x.key));

  for (const item of spec.items) {
    const { key, en } = item;
    const ph = extractPlaceholders(en);
    const tr = trMap[key];
    const de = deMap[key];

    if (typeof tr !== 'string' || !tr.trim()) {
      issues.push({ key, lang: 'tr', reason: 'Missing or empty Turkish translation', en });
    } else {
      const trPh = extractPlaceholders(tr);
      if (JSON.stringify(ph) !== JSON.stringify(trPh)) {
        issues.push({ key, lang: 'tr', reason: `Placeholder mismatch: expected ${ph.join(', ')}, got ${trPh.join(', ')}`, en, got: tr });
      }
      if (en.length >= 10 && tr.trim().toLowerCase() === en.trim().toLowerCase()) {
        issues.push({ key, lang: 'tr', reason: 'Identical to English (looks untranslated)', en, got: tr });
      }
    }

    if (typeof de !== 'string' || !de.trim()) {
      issues.push({ key, lang: 'de', reason: 'Missing or empty German translation', en });
    } else {
      const dePh = extractPlaceholders(de);
      if (JSON.stringify(ph) !== JSON.stringify(dePh)) {
        issues.push({ key, lang: 'de', reason: `Placeholder mismatch: expected ${ph.join(', ')}, got ${dePh.join(', ')}`, en, got: de });
      }
      if (en.length >= 10 && de.trim().toLowerCase() === en.trim().toLowerCase()) {
        issues.push({ key, lang: 'de', reason: 'Identical to English (looks untranslated)', en, got: de });
      }
    }
  }

  for (const k of Object.keys(trMap)) {
    if (!expectedKeys.has(k)) issues.push({ key: k, lang: 'tr', reason: 'Unexpected extra key' });
  }
  for (const k of Object.keys(deMap)) {
    if (!expectedKeys.has(k)) issues.push({ key: k, lang: 'de', reason: 'Unexpected extra key' });
  }

  console.log(`Checked ${spec.items.length} keys -> ${issues.length} issue(s), ${doubts.length} flagged doubt(s).`);

  if (doubts.length > 0) {
    console.log('\nFlagged doubts from model:');
    for (const d of doubts) console.log(`  - ${typeof d === 'string' ? d : JSON.stringify(d)}`);
  }

  // Print a compact 6-item scannable sample for quick human eye-check
  console.log('\nSample (for quick tone check):');
  for (const item of spec.items.slice(0, 6)) {
    console.log(`  [${item.key}]`);
    console.log(`    EN: ${item.en}`);
    console.log(`    TR: ${trMap[item.key] ?? '(missing)'}`);
    console.log(`    DE: ${deMap[item.key] ?? '(missing)'}`);
  }

  if (issues.length > 0) {
    const fixLines = [
      `Please fix ONLY the ${issues.length} issue(s) below and return the corrected full JSON in the same format:\n`,
      ...issues.map(
        (iss) =>
          `- \`${iss.key}\` (${iss.lang}): ${iss.reason}${iss.en ? ` | EN: "${iss.en}"` : ''}${iss.got ? ` | Got: "${iss.got}"` : ''}`
      ),
    ];
    const fixPath = path.join(WORK_DIR, `${batchId}.fix.md`);
    fs.writeFileSync(fixPath, fixLines.join('\n') + '\n', 'utf8');
    console.log(`\nWrote fix prompt for the same chat: ${fixPath}`);
    process.exit(2);
  }
}

function slugifyKey(prefix, text, usedKeys) {
  const words = text
    .replace(/\{[^}]+\}/g, ' ')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .map((w, idx) => (idx === 0 ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()));
  const base = `${prefix}${words.join('') || 'Text'}`;
  let key = base;
  let n = 2;
  while (usedKeys.has(key)) {
    key = `${base}${n++}`;
  }
  usedKeys.add(key);
  return key;
}

function cmdExtractBatches() {
  ensureDir(WORK_DIR);
  const batches = [
    {
      id: 'batch-1-canvas-rest',
      prefix: 'cv',
      scopeLabel: 'Batch 1 — Canvas Studio (Inspector, Alignment, Guides & Dialogs)',
      files: ['SketchCanvasStudio.tsx'],
    },
    {
      id: 'batch-2-print-layout',
      prefix: 'pl',
      scopeLabel: 'Batch 2 — Print Production, Page Layout & Prepress Studios',
      files: ['PrintProductionModal.tsx', 'PageLayoutStudioModal.tsx', 'PrepressExportModal.tsx'],
    },
    {
      id: 'batch-3-ledger',
      prefix: 'lg',
      scopeLabel: 'Batch 3 — CSV Bookkeeping Ledger, Reports & Visual PDF Matcher',
      files: ['LedgerStudioWorkspace.tsx', 'LedgerReportsAndReconcile.tsx', 'VisualPdfLedgerMatcher.tsx'],
    },
    {
      id: 'batch-4-viewer-tools',
      prefix: 'vt',
      scopeLabel: 'Batch 4 — PDF Viewer, Convert, Batch, Split View & Utility Modals',
      files: [
        'PdfSingleViewer.tsx',
        'ConvertStudioModal.tsx',
        'BatchStudioModal.tsx',
        'SplitViewPane.tsx',
        'SecurityStudioModal.tsx',
        'OpenSourceNoticesModal.tsx',
        'QrStudioModal.tsx',
        'ViewerReadingHelpers.tsx',
        'ArchivalAndDeskewModal.tsx',
        'EditorialTemplateModal.tsx',
        'UpscalerStudioModal.tsx',
      ],
    },
  ];

  const usedKeys = new Set();
  for (const b of batches) {
    const seenEn = new Set();
    const items = [];
    for (const file of b.files) {
      const fullPath = path.join(COMP_DIR, file);
      if (!fs.existsSync(fullPath)) continue;
      const compLabel = file.replace(/\.tsx$/, '');
      const scanned = scanComponentHardcodedStrings(fullPath);
      for (const hit of scanned) {
        if (seenEn.has(hit.en)) continue;
        seenEn.add(hit.en);
        items.push({
          key: slugifyKey(b.prefix, hit.en, usedKeys),
          en: hit.en,
          context: `${compLabel} (${hit.context})`,
        });
      }
    }
    const spec = {
      batchId: b.id,
      scopeLabel: `${b.scopeLabel} (${items.length} strings)`,
      files: b.files,
      items,
    };
    const specPath = path.join(WORK_DIR, `${b.id}.batch.json`);
    fs.writeFileSync(specPath, JSON.stringify(spec, null, 2), 'utf8');
    cmdBuild(b.id);
  }
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'scan') cmdScan();
else if (cmd === 'extract-batches') cmdExtractBatches();
else if (cmd === 'build') cmdBuild(arg);
else if (cmd === 'check') cmdCheck(arg);
else {
  console.log('Usage: node scripts/i18n-handover.mjs <scan | extract-batches | build <batch-id> | check <batch-id>>');
}
