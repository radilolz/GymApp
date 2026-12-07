// Service worker: cache the app shell so logging works with no signal in the gym.
// Bump CACHE_VERSION whenever you change a shell file.

const CACHE_VERSION = 'gymapp-23e6cbc845';

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/reset.css',
  'css/theme.css',
  'css/app.css',
  'js/main.js',
  'js/router.js',
  'js/store.js',
  'js/db.js',
  'js/models.js',
  'js/program.js',
  'js/chrome.js',
  'js/lib/dom.js',
  'js/lib/storage.js',
  'js/lib/install.js',
  'js/lib/date.js',
  'js/lib/export.js',
  'js/views/exercise-list.js',
  'js/views/program.js',
  'js/views/quick-log.js',
  'js/views/exercise-detail.js',
  'js/views/log-entry-form.js',
  'js/views/history.js',
  'js/views/settings.js',
  'data/seed-exercises.json',
  'data/programs.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    // addAll is all-or-nothing; add one by one so a missing icon cannot break install.
    // 'reload' bypasses the HTTP cache, so a new deploy really is the new bytes.
    await Promise.all(SHELL.map((url) => cache
      .add(new Request(url, { cache: 'reload' }))
      .catch((err) => console.warn('skip', url, err))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  // Navigations: try the network so updates land, fall back to the cached shell.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        const cache = await caches.open(CACHE_VERSION);
        return (await cache.match('index.html')) || Response.error();
      }
    })());
    return;
  }

  // Assets: cache first, refresh the copy in the background.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request);
    const network = fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => cached || Response.error());
    return cached || network;
  })());
});
