const CACHE_NAME = 'dayquest-shell-v1';
const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

function isVideoOrStreamRequest(request, url) {
  if (request.headers.has('range')) return true;
  const path = url.pathname.toLowerCase();
  return (
    path.startsWith('/videos/') ||
    path.endsWith('.mp4') ||
    path.endsWith('.mov') ||
    path.endsWith('.webm') ||
    path.endsWith('.m3u8')
  );
}

function isStaticShellAsset(url) {
  const path = url.pathname;
  return (
    path.startsWith('/_expo/static/') ||
    path === '/manifest.json' ||
    path === '/icon-192.png' ||
    path === '/icon-512.png' ||
    path === '/apple-touch-icon.png' ||
    path === '/favicon.ico'
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Never cache cross-origin API, CDN, or algorithm responses
  if (url.origin !== self.location.origin) return;
  if (isVideoOrStreamRequest(request, url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html'))
    );
    return;
  }

  if (isStaticShellAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response && response.status === 200) {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
  }
});
