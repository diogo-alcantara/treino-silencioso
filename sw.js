const CACHE_NAME = "treino-silencioso-v8";
const APP_SHELL = [
  "/treino-silencioso/",
  "/treino-silencioso/index.html",
  "/treino-silencioso/manifest.json",
  "/treino-silencioso/cloud.js",
  "/treino-silencioso/firebase-config.js",
  "/treino-silencioso/icons/icon-192.png",
  "/treino-silencioso/icons/icon-512.png"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  const isPage = event.request.mode === "navigate" || new URL(event.request.url).pathname.endsWith("/index.html");
  if (isPage) {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
      return response;
    }).catch(() => caches.match(event.request).then(cached => cached || caches.match("/treino-silencioso/"))));
    return;
  }
  const pathname = new URL(event.request.url).pathname;
  const alwaysFresh = pathname.endsWith("/cloud.js") || pathname.endsWith("/firebase-config.js");
  if (alwaysFresh) {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
      return response;
    }).catch(() => caches.match(event.request)));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
    return response;
  })));
});