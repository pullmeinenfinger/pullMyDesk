/* pullMyDesk — 100% Offline App-Shell, WASM OCR & Share-Target Service Worker */
const SHELL_CACHE = 'localpdf-studio-shell-v4';
const SHARED_INBOX_CACHE = 'localpdf-shared-inbox-v1';

const CORE_PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './fonts/NotoSans-Regular.ttf',
  './fonts/NotoSerif-Regular.ttf',
  './tesseract/tessdata/eng.traineddata.gz',
  './tesseract/tessdata/tur.traineddata.gz',
  './tesseract/tessdata/deu.traineddata.gz',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(CORE_PRECACHE)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== SHARED_INBOX_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 1. Local Android / Web Share Target POST Interceptor (Zero Cloud Server!)
  if (event.request.method === 'POST' && url.searchParams.has('share-target')) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const files = formData.getAll('shared_files');
          const inbox = await caches.open(SHARED_INBOX_CACHE);
          const metaList = [];

          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            if (f && typeof f.arrayBuffer === 'function') {
              const key = `/__shared_file_${i}`;
              const buf = await f.arrayBuffer();
              await inbox.put(
                key,
                new Response(buf, {
                  headers: { 'Content-Type': f.type || 'application/octet-stream' },
                })
              );
              metaList.push({
                key,
                name: f.name || `Shared-Item-${i + 1}.pdf`,
                type: f.type || 'application/pdf',
              });
            }
          }

          await inbox.put(
            '/__shared_manifest',
            new Response(JSON.stringify(metaList), {
              headers: { 'Content-Type': 'application/json' },
            })
          );
        } catch {
          // ignore malformed share payload
        }
        return Response.redirect('./?shared=1', 303);
      })()
    );
    return;
  }

  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Never intercept or cache Vite dev server HMR or raw /src/ modules
  if (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // 2. Navigation requests: Network-first with instant offline index.html fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const net = await fetch(event.request);
          const cache = await caches.open(SHELL_CACHE);
          cache.put('./index.html', net.clone());
          return net;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
        }
      })()
    );
    return;
  }

  // 3. Static JS/CSS bundles, PDF.js worker & local Tesseract WASM/traineddata: Cache-First + Populate
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const cached = await cache.match(event.request);
      if (cached) return cached;

      try {
        const net = await fetch(event.request);
        if (net && net.status === 200) {
          cache.put(event.request, net.clone());
        }
        return net;
      } catch {
        return Response.error();
      }
    })()
  );
});
