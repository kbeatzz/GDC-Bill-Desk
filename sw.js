const CACHE_VERSION = 'gdc-bill-desk-v6';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.ico',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './pwa-maskable-512x512.png',
  './apple-touch-icon.png',
  './assets/aistudio/WhatsApp_Image_2026-12-17_at_7.32.57_PM_117867a8.jpeg',
  './assets/aistudio/upscale-this-image__3__ee88737b.png',
  './assets/aistudio/stamp__c0660eac.jpeg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(
        STATIC_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept Vite dev-server transforms, HMR, or proxy module scripts
  if (
    url.search.includes('html-proxy') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules')
  ) {
    return;
  }

  // Never intercept Firebase Auth, Firestore, or Google API traffic
  if (
    url.hostname.endsWith('googleapis.com') &&
    url.hostname !== 'fonts.googleapis.com'
  ) {
    return;
  }
  if (
    url.hostname.endsWith('firebaseapp.com') ||
    url.hostname.endsWith('firebaseio.com')
  ) {
    return;
  }

  // Navigation requests: network-first so updates arrive immediately, falling back to cached shell offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put('./index.html', copy);
            });
          }
          return response;
        })
        .catch(async () => {
          const cached = (await caches.match('./index.html')) || (await caches.match('./'));
          return cached || new Response('Offline — please reconnect to load GDC Bill Desk.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        })
    );
    return;
  }

  // Same-origin static assets & Google Fonts: network-first for JS/HTML/CSS, stale-while-revalidate for media/fonts
  const isSameOrigin = url.origin === self.location.origin;
  const isGoogleFont =
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com';

  if (isSameOrigin || isGoogleFont) {
    const isCodeAsset = isSameOrigin && /\.(js|mjs|css|html)$/i.test(url.pathname);
    if (isCodeAsset) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => caches.match(request))
      );
      return;
    }

    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cachedResponse);

        return cachedResponse || networkFetch;
      })
    );
  }
});
