const CACHE_NAME = 'whoru-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/icon.svg',
  './styles/tokens.css',
  './styles/layout.css',
  './styles/components.css',
  './styles/animations.css',
  './src/app.js',
  './src/data/wordbank.js',
  './src/core/engine.js',
  './src/core/storage.js',
  './src/core/sound.js',
  './src/ui/dom.js',
  './src/ui/setupView.js',
  './src/ui/passRevealView.js',
  './src/ui/playView.js',
  './src/ui/resultView.js',
  './src/ui/wordbankView.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ||
        fetch(event.request)
          .then((res) => {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            return res;
          })
          .catch(() => caches.match('./index.html')),
    ),
  );
});
