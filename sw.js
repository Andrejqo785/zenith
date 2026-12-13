/* ============================================================
   ZENITH — offline service worker
   Bump CACHE_VERSION whenever the shell changes.
   ============================================================ */

const CACHE_VERSION = 'zenith-1.2.2';
const SHELL = [
  './',
  './index.html',
  './guide.html',
  './privacy.html',
  './terms.html',
  './css/style.css',
  './css/pages.css',
  './js/main.js',
  './js/app.js',
  './js/actions.js',
  './js/audio.js',
  './js/backdrop.js',
  './js/cloud.js',
  './js/config.js',
  './js/data.js',
  './js/game.js',
  './js/game-art-utils.js',
  './js/game-background.js',
  './js/game-draw.js',
  './js/game-render.js',
  './js/previews.js',
  './js/save.js',
  './js/util.js',
  './js/views.js',
  './assets/fonts/sora-latin.woff2',
  './assets/fonts/inter-latin.woff2',
  './favicon.svg',
  './manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-192.png',
  './assets/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch((err) => console.warn('ZENITH shell could not be fully cached', err))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;
  // API responses are live data (boards, entitlements, checkout state) and
  // must never be served from the shell cache or reused across query strings.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request, { ignoreSearch: true });
          if (cached) return cached;
          return caches.match('./index.html');
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) {
        fetch(request)
          .then((response) => {
            if (!response || response.status !== 200 || response.type === 'opaque') return;
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, response)).catch(() => {});
          })
          .catch(() => {});
        return cached;
      }
      return fetch(request)
        .then((response) => {
          if (!response || response.status !== 200) return response;
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
