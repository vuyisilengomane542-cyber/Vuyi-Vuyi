const CACHE_NAME = "vuyi-app-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./about.html",
  "./edits.html",
  "./style.css",
  "./pics/VV.jpg"
];

// Install the service worker and cache core files
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
});

// Serve cached files when offline or load from network
self.addEventListener("fetch", (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});
