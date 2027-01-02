/* Freight Greatz ops service worker — offline cache for the console and verify page. */
var CACHE = 'fg-ops-pwa-v2';
var ASSETS = [
  './',
  './index.html',
  './css/ops.css',
  './manifest.webmanifest',
  '../config/brand.js',
  '../config/runtime.js',
  '../verify.html',
  '../assets/favicon.png',
  '../assets/emblem-96.png',
  '../assets/icon-512.png',
  './js/crypto.js',
  './js/rules.js',
  './js/store.js',
  './js/vault.js',
  './js/trihaul.js',
  './js/dispatch.js',
  './js/finance.js',
  './js/compliance.js',
  './js/ai.js',
  './js/sync.js',
  './js/auth.js',
  './js/extract.js',
  './js/fraud.js',
  './js/eld.js',
  './js/timestamp.js',
  './js/pack.js',
  './js/webhooks.js',
  './js/metrics.js',
  './js/app.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(function (hit) {
      return hit || fetch(event.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
        return res;
      }).catch(function () { return caches.match('./index.html'); });
    })
  );
});
