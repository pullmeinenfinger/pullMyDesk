import { baseDe, baseEn, baseTr, type BaseDictionary } from './sections/base';
import { m2De, m2En, m2Tr, type M2Dictionary } from './sections/m2OverlaysSigQr';
import { m3De, m3En, m3Tr, type M3Dictionary } from './sections/m3Processing';
import { m4De, m4En, m4Tr, type M4Dictionary } from './sections/m4EditorialAiOcr';
import { m5De, m5En, m5Tr, type M5Dictionary } from './sections/m5SecurityLedger';
import { m6De, m6En, m6Tr, type M6Dictionary } from './sections/m6AppViewerCanvas';
import { m7De, m7En, m7Tr, type M7Dictionary } from './sections/m7HandoverSweep';

export type AppLocale = 'en' | 'tr' | 'de';
export type AppThemeMode = 'light' | 'dark';

export const LOCALE_META: Record<
  AppLocale,
  { code: AppLocale; shortLabel: string; nativeName: string; flag: string }
> = {
  en: { code: 'en', shortLabel: 'EN', nativeName: 'English', flag: '🇬🇧' },
  tr: { code: 'tr', shortLabel: 'TR', nativeName: 'Türkçe', flag: '🇹🇷' },
  de: { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch', flag: '🇩🇪' },
};

export interface UiDictionary
  extends BaseDictionary,
    M2Dictionary,
    M3Dictionary,
    M4Dictionary,
    M5Dictionary,
    M6Dictionary,
    M7Dictionary {}

export const TRANSLATIONS: Record<AppLocale, UiDictionary> = {
  en: {
    ...baseEn,
    ...m2En,
    ...m3En,
    ...m4En,
    ...m5En,
    ...m6En,
    ...m7En,
  },
  tr: {
    ...baseTr,
    ...m2Tr,
    ...m3Tr,
    ...m4Tr,
    ...m5Tr,
    ...m6Tr,
    ...m7Tr,
  },
  de: {
    ...baseDe,
    ...m2De,
    ...m3De,
    ...m4De,
    ...m5De,
    ...m6De,
    ...m7De,
  },
};

export function formatI18n(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, key)) {
      return match;
    }
    const value = vars[key];
    if (value === undefined || value === null) {
      return match;
    }
    return String(value);
  });
}

export function detectDefaultLocale(): AppLocale {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('localpdf_locale_v1');
      if (saved === 'en' || saved === 'tr' || saved === 'de') return saved;
    }
    if (typeof navigator !== 'undefined' && navigator.language) {
      const lang = navigator.language.toLowerCase();
      if (lang.startsWith('tr')) return 'tr';
      if (lang.startsWith('de')) return 'de';
    }
  } catch {
    // ignore storage/navigator errors
  }
  return 'en';
}

export function detectDefaultTheme(): AppThemeMode {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('localpdf_theme_v1');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
  } catch {
    // ignore
  }
  return 'light';
}
