const CACHE_VERSION = 'devic-wealth-pwa-v1.0.3';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/dashboard.css',
  './assets/vendor/chart.umd.min.js',
  './assets/vendor/lucide.min.js',
  './assets/js/main.js',
  './assets/js/dashboardCore.js',
  './assets/js/db.js',
  './assets/js/syncQueue.js',
  './assets/js/conflictResolver.js',
  './assets/js/backupRestore.js',
  './assets/js/modals.js',
  './assets/js/pwaLifecycle.js',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon.png',
  './assets/icons/icon.svg',
  './assets/icons/pwa-192x192.png',
  './assets/icons/pwa-512x512.png',
  './assets/icons/pwa-maskable-512x512.png',
  './assets/icons/splash-iphone-1170x2532.png'
];

const NETWORK_ONLY_HOSTS = [
  'script.google.com',
  'script.googleusercontent.com',
  'docs.google.com',
  'generativelanguage.googleapis.com',
  'api.openai.com',
  'api.anthropic.com',
  'api.deepseek.com',
  'api.groq.com',
  'api.cerebras.ai',
  'openrouter.ai',
  'api.mistral.ai',
  'integrate.api.nvidia.com',
  'api.x.ai',
  'api.together.xyz',
  'vps.com.vn',
  'tcbs.com.vn',
  'vndirect.com.vn',
  'dnse.com.vn',
  'allorigins.win',
  'corsproxy.io'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (NETWORK_ONLY_HOSTS.some((host) => url.hostname.includes(host)) || url.pathname.startsWith('/api/')) {
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
  }
});
