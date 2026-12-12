/* Service Worker — منيو مشويات الباشا (PWA + Offline) */
var CACHE_NAME = 'elbasha-menu-v2';
var CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './menu-data.js',
  './menu-images.js',
  './manifest.json',
  './logo.webp',
  './logo.png',
  './assets/197-add.mp3'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(CORE_ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);

  /* لا نكاش طلبات Google Sheets الخارجية هنا (الكود يكاشها في localStorage) */
  if (url.origin !== self.location.origin) {
    /* للخطوط (Google Fonts) نستخدم network-first مع fallback للكاش */
    if (url.hostname.indexOf('fonts.googleapis.com') > -1 || url.hostname.indexOf('fonts.gstatic.com') > -1) {
      event.respondWith(
        caches.match(req).then(function (cached) {
          var fetched = fetch(req).then(function (res) {
            if (res && res.ok) {
              var clone = res.clone();
              caches.open(CACHE_NAME).then(function (c) { c.put(req, clone); });
            }
            return res;
          }).catch(function () { return cached; });
          return cached || fetched;
        })
      );
    }
    return;
  }

  /* الصور: Cache-first ثم الشبكة مع التخزين للعمل Offline */
  if (url.pathname.indexOf('/images/') > -1) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          if (res && res.ok) {
            var clone = res.clone();
            caches.open(CACHE_NAME).then(function (c) { c.put(req, clone); });
          }
          return res;
        });
      })
    );
    return;
  }

  /* الملفات الأساسية: Stale-while-revalidate عشان التحديثات توصل بسرعة وفي نفس الوقت يشتغل Offline */
  event.respondWith(
    caches.match(req).then(function (cached) {
      var networkFetch = fetch(req).then(function (res) {
        if (res && res.ok) {
          var clone = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(req, clone); });
        }
        return res;
      }).catch(function () { return cached; });

      return cached || networkFetch;
    })
  );
});
