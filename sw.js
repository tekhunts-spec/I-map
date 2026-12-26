const CACHE = "iita-map-v1";
const ASSETS = ["./", "./index.html", "./styles.css", "./config.js", "./live.js", "./app.js", "./data/places.json", "./manifest.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
});

self.addEventListener("fetch", (e) => {
  e.respondWith(caches.match(e.request).then((res) => res || fetch(e.request)));
});