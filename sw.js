// Offline support for Cut plan.
// Bump VERSION (for example to 'cut-plan-v5') to force every file to refresh.
const VERSION = 'cut-plan-v5';

const FILES = [
  './',
  'index.html',
  'plan-data.js',
  'chart.js',
  'chart.css',
  'app.js',
  'gym-core.js',
  'gym.js',
  'gym-stats.js',
  'gym.css',
  'gym-stats.css',
  'manifest.webmanifest',
  'fonts/archivo-latin.woff2',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // Added one by one so a single missing file does not fail the install.
    await Promise.all(FILES.map((file) =>
      cache.add(new Request(file, { cache: 'no-cache' }))
        .catch((err) => console.warn('Not cached:', file, err))
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Only remove this app's old caches: other sites on the same
    // github.io address share this storage.
    await Promise.all(keys
      .filter((key) => key.startsWith('cut-plan-') && key !== VERSION)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  const cacheReady = caches.open(VERSION);
  const cachedReady = cacheReady.then((cache) => cache.match(request));

  // Always try to refresh from the network in the background.
  const networkReady = cachedReady.then(async () => {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok && response.type === 'basic' && !response.redirected) {
      const cache = await cacheReady;
      await cache.put(request, response.clone());
    }
    return response;
  });

  // Keep the worker alive until the refresh has finished.
  event.waitUntil(networkReady.catch(() => {}));

  event.respondWith((async () => {
    const cached = await cachedReady;
    if (cached) return cached;
    try {
      return await networkReady;
    } catch (err) {
      if (request.mode === 'navigate') {
        const page = await (await cacheReady).match('index.html');
        if (page) return page;
      }
      throw err;
    }
  })());
});
