import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { UiPreferencesProvider } from './i18n/I18nContext';
import { isTauriRuntime } from './services/platformAdapter';
import './index.css';

const isProdBuild = Boolean(
  (import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD
);

if (isProdBuild && isTauriRuntime()) {
  window.addEventListener('contextmenu', (event) => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
  });

  window.addEventListener(
    'keydown',
    (event) => {
      const key = event.key.toLowerCase();
      const ctrlOrMeta = event.ctrlKey || event.metaKey;
      const isDevToolsShortcut =
        event.key === 'F12' ||
        (ctrlOrMeta && event.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
        (ctrlOrMeta && key === 'u');
      if (isDevToolsShortcut) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <UiPreferencesProvider>
      <App />
    </UiPreferencesProvider>
  </React.StrictMode>
);
