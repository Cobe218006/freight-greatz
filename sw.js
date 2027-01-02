/* Root service worker for verify page and public trust pages. */
var CACHE = 'fg-root-pwa-v2';
var ASSETS = [
  './verify.html',
  './trust.html',
  './status.html',
  './ops/',
  './ops/index.html',
  './config/brand.js',
  './config/runtime.js',
  './ops/css/ops.css',
  './assets/favicon.png',
  './assets/icon-512.png'
];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(caches.match(event.request).then(function (hit) {
    return hit || fetch(event.request).catch(function () { return caches.match('./verify.html'); });
  }));
});
