/* Odatlar — service worker (offline rejim va yangilanishlar uchun) */
const CACHE_NAME = 'odatlar-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './config.js',
  './app.js',
  './vendor/supabase.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first: internet bo‘lsa eng yangi versiya olinadi va keshga yoziladi;
// internet bo‘lmasa (yoki server javob bermasa) keshdan ishlaydi.
// Boshqa domenlar (Supabase API) bu service worker orqali o‘tmaydi.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const fromCache = () =>
    caches.match(request, { ignoreSearch: request.mode === 'navigate' })
      .then(cached => cached || (request.mode === 'navigate' ? caches.match('./index.html') : null))
      .then(cached => cached || new Response('', { status: 503, statusText: 'Offline' }));

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          return response;
        }
        // Server xatosi (500/502/503/504) bo‘lsa — keshdan qaytaramiz
        if (response && response.status >= 500) return fromCache();
        return response;
      })
      .catch(fromCache)
  );
});
