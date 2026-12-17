import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  TRANSLATIONS,
  detectDefaultLocale,
  detectDefaultTheme,
  formatI18n,
  type AppLocale,
  type AppThemeMode,
  type UiDictionary,
} from './translations';

export interface UiPreferencesContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  t: UiDictionary;
  fmt: typeof formatI18n;
  theme: AppThemeMode;
  setTheme: (next: AppThemeMode) => void;
  toggleTheme: () => void;
}

export const UiPreferencesContext = createContext<UiPreferencesContextValue>({
  locale: 'en',
  setLocale: () => {},
  t: TRANSLATIONS.en,
  fmt: formatI18n,
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
});

export const UiPreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<AppLocale>(() => detectDefaultLocale());
  const [theme, setThemeState] = useState<AppThemeMode>(() => detectDefaultTheme());

  const setLocale = (next: AppLocale) => {
    setLocaleState(next);
    try {
      localStorage.setItem('localpdf_locale_v1', next);
    } catch {
      // ignore
    }
  };

  const setTheme = (next: AppThemeMode) => {
    setThemeState(next);
    try {
      localStorage.setItem('localpdf_theme_v1', next);
    } catch {
      // ignore
    }
  };

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light');
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.lang = locale;
    // Keep PWA / Android status bar theme-color synchronized with active Soft Pastel theme
    const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.content = theme === 'light' ? '#f5f4f8' : '#16161e';
    }
  }, [theme, locale]);

  const value = useMemo<UiPreferencesContextValue>(
    () => ({
      locale,
      setLocale,
      t: TRANSLATIONS[locale],
      fmt: formatI18n,
      theme,
      setTheme,
      toggleTheme,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, theme]
  );

  return (
    <UiPreferencesContext.Provider value={value}>{children}</UiPreferencesContext.Provider>
  );
};

export function useUiPreferences(): UiPreferencesContextValue {
  return useContext(UiPreferencesContext);
}
