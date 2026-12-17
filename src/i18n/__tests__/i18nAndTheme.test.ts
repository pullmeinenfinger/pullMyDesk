import { describe, expect, it } from 'vitest';
import {
  LOCALE_META,
  TRANSLATIONS,
  detectDefaultLocale,
  detectDefaultTheme,
  formatI18n,
  type AppLocale,
} from '../translations';

describe('i18n dictionary & Soft Pastel dual-theme defaults', () => {
  const locales: AppLocale[] = ['en', 'tr', 'de'];

  it('defines matching non-empty translation keys across English, Turkish, and German', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    expect(enKeys.length).toBeGreaterThan(100);

    for (const loc of locales) {
      const dict = TRANSLATIONS[loc];
      const keys = Object.keys(dict).sort();
      expect(keys).toEqual(enKeys);

      for (const key of keys) {
        const value = dict[key as keyof typeof dict];
        expect(typeof value).toBe('string');
        expect(value.trim().length, `Missing/blank value for ${loc}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('provides localized Turkish and German UI labels distinct from English', () => {
    expect(LOCALE_META.en.nativeName).toBe('English');
    expect(LOCALE_META.tr.nativeName).toBe('Türkçe');
    expect(LOCALE_META.de.nativeName).toBe('Deutsch');

    expect(TRANSLATIONS.tr.allFeaturesBtn).toBe('Tüm Araçlar');
    expect(TRANSLATIONS.tr.modeLedger).toBe('Muhasebe');
    expect(TRANSLATIONS.tr.btnPrint).toBe('Yazdır');
    expect(TRANSLATIONS.tr.hubCatReadEdit).not.toBe(TRANSLATIONS.en.hubCatReadEdit);

    expect(TRANSLATIONS.de.allFeaturesBtn).toBe('Alle Tools');
    expect(TRANSLATIONS.de.modeLedger).toBe('Buchhaltung');
    expect(TRANSLATIONS.de.btnPrint).toBe('Drucken');
    expect(TRANSLATIONS.de.hubCatReadEdit).not.toBe(TRANSLATIONS.en.hubCatReadEdit);
  });

  it('returns valid default locale and Soft Pastel theme cleanly in headless environments', () => {
    const loc = detectDefaultLocale();
    const theme = detectDefaultTheme();
    expect(['en', 'tr', 'de']).toContain(loc);
    expect(['light', 'dark']).toContain(theme);
  });

  it('enforces flat gradient-free, blur-free dual-theme CSS architecture in src/index.css', async () => {
    const fsSpec = 'node:fs';
    const fsMod = (await import(/* @vite-ignore */ fsSpec)) as {
      readFileSync: (url: URL, enc: string) => string;
    };
    const css = fsMod.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
    expect(css.length).toBeGreaterThan(50000);
    // Zero backdrop-filter glass fading
    expect(css).not.toMatch(/backdrop-filter\s*:/i);
    // Zero decorative UI color gradients (only 1px dot/grid/hatch canvas textures allowed via background-image or repeating-linear-gradient)
    const uiGradients = css
      .split(/\r?\n/)
      .filter((line: string) => /background\s*:\s*(?:linear|radial)-gradient\(/i.test(line));
    expect(uiGradients).toEqual([]);
    // Zero leftover hardcoded dark slate translucent chrome backgrounds
    expect(css).not.toMatch(/background\s*:\s*rgba\(\s*15\s*,\s*23\s*,\s*42\s*,/i);
    // Both explicit light and dark themes define full pastel semantic tokens
    expect(css).toContain("[data-theme='dark']");
    expect(css).toContain("[data-theme='light']");
    expect(css).toContain('--sky-bg:');
    expect(css).toContain('--mint-fg:');
    expect(css).toContain('--on-solid:');
  });

  it('formats {token} placeholders safely across numeric zero, repeated tokens, missing/prototype vars, malformed braces, and $ characters', () => {
    expect(formatI18n('Page {current} of {total}', { current: 2, total: 10 })).toBe(
      'Page 2 of 10'
    );
    expect(formatI18n('{count} selected', { count: 0 })).toBe('0 selected');
    expect(formatI18n('{x} × {x} ({unit})', { x: 4, unit: 'px' })).toBe('4 × 4 (px)');
    expect(formatI18n('No placeholders here')).toBe('No placeholders here');
    expect(formatI18n('Keep {token} when vars omitted')).toBe('Keep {token} when vars omitted');
    expect(formatI18n('Hello {name}, {unknown}, {toString}', { name: 'Ada' })).toBe(
      'Hello Ada, {unknown}, {toString}'
    );
    expect(formatI18n('Empty {val}', { val: '' })).toBe('Empty ');
    expect(formatI18n('50% {} {unclosed } {a b} {ok}', { ok: 'yes' })).toBe(
      '50% {} {unclosed } {a b} yes'
    );
    expect(formatI18n('Total: {amount}', { amount: "$100 $& $$ $1 $` $'" })).toBe(
      "Total: $100 $& $$ $1 $` $'"
    );
  });

  it('maintains identical sorted {token} placeholder sets across English, Turkish, and German for every key', () => {
    const extractPlaceholders = (text: string): string[] =>
      Array.from(
        new Set(Array.from(text.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]))
      ).sort();

    const enKeys = Object.keys(TRANSLATIONS.en) as Array<keyof typeof TRANSLATIONS.en>;
    for (const key of enKeys) {
      const enTokens = extractPlaceholders(TRANSLATIONS.en[key]);
      const trTokens = extractPlaceholders(TRANSLATIONS.tr[key]);
      const deTokens = extractPlaceholders(TRANSLATIONS.de[key]);
      expect(trTokens, `Placeholder mismatch in tr.${key}`).toEqual(enTokens);
      expect(deTokens, `Placeholder mismatch in de.${key}`).toEqual(enTokens);
    }

    // Also verify tr/de do not contain extra keys with placeholders missed by enKeys
    for (const loc of ['tr', 'de'] as const) {
      for (const key of Object.keys(TRANSLATIONS[loc]) as Array<keyof typeof TRANSLATIONS.en>) {
        expect(Object.prototype.hasOwnProperty.call(TRANSLATIONS.en, key)).toBe(true);
      }
    }
  });
});
