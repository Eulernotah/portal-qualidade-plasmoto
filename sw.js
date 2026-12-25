const CACHE_NAME = 'plasmoto-sgq-pwa-v5';
const CORE_ASSETS = [
  './portal-qualidade-plasmoto.html',
  './gestao-moldes-plasmoto.html',
  './central-qualidade-plasmoto.html',
  './ficha-tecnica/index.html',
  './ficha-tecnica/app.js',
  './ficha-tecnica/machines-data.js',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never intercept Google Apps Script, external APIs, or the independent SGQ 3.0 subfolder
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/sgq3/')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
