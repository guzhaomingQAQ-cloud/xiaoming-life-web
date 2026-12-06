/* Service Worker：离线缓存应用外壳 */
const CACHE = 'life-app-v1.2.3';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './skin.css',
  './manifest.json',
  './manifest-v3.json',
  './apple-touch-icon.png',
  './js/app.js',
  './js/db.js',
  './js/util.js',
  './js/logic.js',
  './js/data.js',
  './js/mascot.js',
  './js/views/home.js',
  './js/views/diet.js',
  './js/views/money.js',
  './js/views/sport.js',
  './js/views/study.js',
  './js/views/wish.js',
  './js/views/health.js',
  './js/views/settings.js',
  './js/views/checkin.js',
  './icons/icon-180-v3.png',
  './icons/icon-192-v3.png',
  './icons/icon-512-v3.png',
  './icons/icon-1024-v3.png',
  './icons/icon-512-maskable-v3.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
