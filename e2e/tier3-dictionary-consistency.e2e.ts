import { describe, expect, it } from 'vitest';
import { LOCALE_META, TRANSLATIONS, formatI18n, type AppLocale } from '../src/i18n/translations';
import { baseDe, baseEn, baseTr } from '../src/i18n/sections/base';
import { m2De, m2En, m2Tr } from '../src/i18n/sections/m2OverlaysSigQr';
import { m3De, m3En, m3Tr } from '../src/i18n/sections/m3Processing';
import { m4De, m4En, m4Tr } from '../src/i18n/sections/m4EditorialAiOcr';
import { m5De, m5En, m5Tr } from '../src/i18n/sections/m5SecurityLedger';
import { m6De, m6En, m6Tr } from '../src/i18n/sections/m6AppViewerCanvas';
import {
  auditDictionaries,
  collectDictionaryKeyUsages,
} from '../src/i18n/__tests__/residualStringScanner';

const fsSpec = 'node:fs';
const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
  readdirSync: (path: URL) => string[];
  readFileSync: (path: URL, enc: string) => string;
};

const componentsDirUrl = new URL('../src/components/', import.meta.url);
const componentFiles = fsMod
  .readdirSync(componentsDirUrl)
  .filter((name) => name.endsWith('.tsx'))
  .sort();

const allTsxFiles = [
  { label: 'src/App.tsx', url: new URL('../src/App.tsx', import.meta.url) },
  ...componentFiles.map((name) => ({
    label: `src/components/${name}`,
    url: new URL(`../src/components/${name}`, import.meta.url),
  })),
];

describe('Tier 3: Cross-locale dictionary consistency & TSX key usage integrity', () => {
  const dictMap = TRANSLATIONS as unknown as Record<string, Record<string, string>>;
  const audit = auditDictionaries(dictMap);

  it('has exact key parity across en, tr, and de with zero missing or extra keys', () => {
    expect(audit.missingKeys).toEqual([]);
    expect(audit.extraKeys).toEqual([]);
  });

  it('has zero empty or whitespace-only values in en, tr, and de', () => {
    expect(audit.emptyKeys).toEqual([]);
  });

  it('maintains identical {token} placeholders and zero malformed braces across all locales', () => {
    expect(audit.placeholderMismatches).toEqual([]);
    expect(audit.malformedBraceKeys).toEqual([]);
  });

  it('contains zero verbatim English copies in tr/de outside allowlisted cognates/acronyms', () => {
    expect(audit.untranslatedCopyKeys).toEqual([]);
  });

  it('contains zero leaked English function-word phrases in tr/de translations', () => {
    expect(audit.leakedEnglishPhraseKeys).toEqual([]);
  });

  it('maintains terminal punctuation parity across en, tr, and de', () => {
    expect(audit.punctuationMismatches).toEqual([]);
  });

  it('exposes complete LOCALE_META ({ code, shortLabel, nativeName, flag }) and formats placeholders across all locales', () => {
    const locales: AppLocale[] = ['en', 'tr', 'de'];
    for (const loc of locales) {
      expect(LOCALE_META[loc].code).toBe(loc);
      expect(LOCALE_META[loc].shortLabel.trim().length).toBeGreaterThan(0);
      expect(LOCALE_META[loc].nativeName.trim().length).toBeGreaterThan(0);
      expect(LOCALE_META[loc].flag.trim().length).toBeGreaterThan(0);
    }
    expect(formatI18n('Page {current} / {total}', { current: 1, total: 5 })).toBe('Page 1 / 5');
  });

  it('guards against cross-section key collisions across base and m2–m6 dictionary sections', () => {
    const enSections = [
      ['baseEn', baseEn],
      ['m2En', m2En],
      ['m3En', m3En],
      ['m4En', m4En],
      ['m5En', m5En],
      ['m6En', m6En],
    ] as const;

    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const [sectionName, sectionObj] of enSections) {
      for (const key of Object.keys(sectionObj)) {
        const prev = seen.get(key);
        if (prev) {
          duplicates.push(`${key} (in ${prev} and ${sectionName})`);
        } else {
          seen.set(key, sectionName);
        }
      }
    }

    expect(duplicates).toEqual([]);
    expect(
      Object.keys(baseEn).length +
        Object.keys(m2En).length +
        Object.keys(m3En).length +
        Object.keys(m4En).length +
        Object.keys(m5En).length +
        Object.keys(m6En).length
    ).toBe(Object.keys(TRANSLATIONS.en).length);

    expect(
      Object.keys(baseTr).length +
        Object.keys(m2Tr).length +
        Object.keys(m3Tr).length +
        Object.keys(m4Tr).length +
        Object.keys(m5Tr).length +
        Object.keys(m6Tr).length
    ).toBe(Object.keys(TRANSLATIONS.tr).length);

    expect(
      Object.keys(baseDe).length +
        Object.keys(m2De).length +
        Object.keys(m3De).length +
        Object.keys(m4De).length +
        Object.keys(m5De).length +
        Object.keys(m6De).length
    ).toBe(Object.keys(TRANSLATIONS.de).length);
  });

  it('verifies every t.<key> property access across all 36 TSX files exists in TRANSLATIONS.{en,tr,de}', () => {
    const enDict = TRANSLATIONS.en as unknown as Record<string, unknown>;
    const trDict = TRANSLATIONS.tr as unknown as Record<string, unknown>;
    const deDict = TRANSLATIONS.de as unknown as Record<string, unknown>;

    const invalidUsages: string[] = [];

    for (const file of allTsxFiles) {
      const sourceText = fsMod.readFileSync(file.url, 'utf8');
      const usages = collectDictionaryKeyUsages(file.label, sourceText);
      for (const usage of usages) {
        if (
          !Object.prototype.hasOwnProperty.call(enDict, usage.key) ||
          !Object.prototype.hasOwnProperty.call(trDict, usage.key) ||
          !Object.prototype.hasOwnProperty.call(deDict, usage.key)
        ) {
          invalidUsages.push(`${usage.filePath}:${usage.line}:${usage.column} -> ${usage.objectName}.${usage.key}`);
        }
      }
    }

    expect(invalidUsages).toEqual([]);
  });
});
