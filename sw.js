const CACHE_NAME = "codexia-cache-v100-1";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./verify.html",
  "./manifest.json",
  "./styles/codexia-core.css",
  "./styles/studio.css",
  "./js/config-and-data.js",
  "./js/cloud-and-owner.js",
  "./js/codexia-features.js",
  "./js/features-growth.js",
  "./js/features-learning.js",
  "./js/features-studio-portfolio.js",
  "./js/features-notifications.js",
  "./js/studio.js",
  "./js/app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
