/* JARVIS Astra 2.5 — caché versionada y compatible con subrutas. */
const CACHE = 'jarvis-shell-v29-groq-secure-2-8-0';
const BASE = new URL('./', self.location.href);
const SHELL = ['index.html', 'core.js', 'actioncore.js', 'app.js', 'agent.js', 'ui-effects.js', 'pro.css', 'pro.js', 'min.css', 'min.js', 'manifest.webmanifest', 'icons/jarvis-192.png', 'icons/jarvis-512.png', 'icons/jarvis-aster-red-launcher.webp'].map(path => new URL(path, BASE).toString());
const INDEX_URL = new URL('index.html', BASE).toString();

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('jarvis-shell-') && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  event.respondWith(caches.match(request).then(cached => {
    if (cached) return cached;
    return fetch(request).then(response => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() => request.mode === 'navigate' ? caches.match(INDEX_URL) : Response.error());
  }));
});
