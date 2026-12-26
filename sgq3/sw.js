/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — Service Worker (PWA)
   Habilita instalação nativa como App em Tablets Android, Celulares e Desktop
   e mantém o portal rápido e resiliente no chão de fábrica.
   ========================================================================== */
const CACHE_NAME = 'plasmoto-sgq3-prod-v10';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/views.css',
  './js/data.js',
  './js/utils.js',
  './js/charts.js',
  './js/store.js',
  './js/cloud.js',
  './js/ai-analyst.js',
  './js/actions.js',
  './js/views-geral.js',
  './js/views-fabrica.js',
  './js/views-qualidade.js',
  './js/views-moldes.js',
  './js/views-ficha.js',
  './js/views-laudos.js',
  './js/views-rnc.js',
  './js/views-utilitarios.js',
  './js/views-sistema.js',
  './js/app.js',
  './assets/logo.jpg',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .catch(function () {})
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  const url = new URL(req.url);
  // Nunca interceptar APIs de nuvem (Apps Script, Supabase, Google Forms, Gemini)
  if (url.origin !== self.location.origin) return;

  // Imagens (POPs/ícones): cache-first com atualização em segundo plano
  if (url.pathname.indexOf('/assets/') >= 0) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        const net = fetch(req).then(function (resp) {
          if (resp && resp.ok) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(function (c) { c.put(req, clone); });
          }
          return resp;
        }).catch(function () { return cached; });
        return cached || net;
      })
    );
    return;
  }

  // HTML/JS/CSS: network-first (sempre pega a versão mais nova, com fallback offline)
  event.respondWith(
    fetch(req).then(function (resp) {
      if (resp && resp.ok) {
        const clone = resp.clone();
        caches.open(CACHE_NAME).then(function (c) { c.put(req, clone); });
      }
      return resp;
    }).catch(function () {
      return caches.match(req).then(function (cached) { return cached || caches.match('./index.html'); });
    })
  );
});
