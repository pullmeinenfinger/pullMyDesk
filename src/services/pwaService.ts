import { isTauriRuntime } from './platformAdapter';

const SHARED_INBOX_CACHE = 'localpdf-shared-inbox-v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface LaunchQueueHandle {
  getFile: () => Promise<File>;
}

interface LaunchParams {
  files?: LaunchQueueHandle[];
}

declare global {
  interface Window {
    launchQueue?: {
      setConsumer: (consumer: (launchParams: LaunchParams) => void) => void;
    };
  }
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;

export function registerOfflinePwaAndListeners(callbacks: {
  onInstallAvailable: (available: boolean) => void;
  onOfflineReady: () => void;
  onExternalFilesOpened: (files: File[]) => void;
}): () => void {
  // 1. Register Offline Service Worker only in production Web HTTP(S) contexts;
  // in Vite dev mode, cleanly unregister any prior SW so HMR & /src/* modules are never stale-cached.
  const isViteDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
  if (!isTauriRuntime() && 'serviceWorker' in navigator) {
    if (isViteDev) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
    } else if (window.location.protocol === 'https:' || window.location.hostname === 'localhost') {
      navigator.serviceWorker
        .register('./sw.js')
        .then(() => {
          callbacks.onOfflineReady();
        })
        .catch(() => {});
    }
  }

  // 2. Capture PWA Install Prompt (`beforeinstallprompt`)
  const onBeforeInstall = (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    callbacks.onInstallAvailable(true);
  };
  const onAppInstalled = () => {
    deferredPrompt = null;
    callbacks.onInstallAvailable(false);
  };

  window.addEventListener('beforeinstallprompt', onBeforeInstall);
  window.addEventListener('appinstalled', onAppInstalled);

  // 3. Chromium / Desktop PWA `window.launchQueue` OS "Open With" File Handling API
  if (window.launchQueue && typeof window.launchQueue.setConsumer === 'function') {
    window.launchQueue.setConsumer(async (launchParams) => {
      if (!launchParams.files || launchParams.files.length === 0) return;
      const loadedFiles: File[] = [];
      for (const handle of launchParams.files) {
        try {
          loadedFiles.push(await handle.getFile());
        } catch {
          // ignore revoked handle
        }
      }
      if (loadedFiles.length > 0) {
        callbacks.onExternalFilesOpened(loadedFiles);
      }
    });
  }

  // 4. Consume Android Share-Target files cached by `./sw.js` (`/?shared=1`)
  const params = new URLSearchParams(window.location.search);
  if (params.has('shared') && 'caches' in window) {
    (async () => {
      try {
        const inbox = await caches.open(SHARED_INBOX_CACHE);
        const manifestRes = await inbox.match('/__shared_manifest');
        if (!manifestRes) return;
        const metaList = (await manifestRes.json()) as {
          key: string;
          name: string;
          type: string;
        }[];
        const recovered: File[] = [];
        for (const item of metaList) {
          const fileRes = await inbox.match(item.key);
          if (fileRes) {
            const blob = await fileRes.blob();
            recovered.push(new File([blob], item.name, { type: item.type }));
          }
        }
        await caches.delete(SHARED_INBOX_CACHE);
        // Clean `?shared=1` from URL bar without reloading
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, '', cleanUrl);
        if (recovered.length > 0) {
          callbacks.onExternalFilesOpened(recovered);
        }
      } catch {
        // ignore
      }
    })();
  }

  return () => {
    window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    window.removeEventListener('appinstalled', onAppInstalled);
  };
}

export async function promptInstallPwa(): Promise<boolean> {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  if (choice.outcome === 'accepted') {
    deferredPrompt = null;
    return true;
  }
  return false;
}
