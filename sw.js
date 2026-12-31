// Garde l'application ouvrable sans réseau. Réseau d'abord : les mises à jour arrivent toutes seules.
const CACHE = "app-v1";
const FICHIERS = ["./", "index.html", "app.js", "config.js", "leaflet.js", "leaflet.css",
  "leaflet.markercluster.js", "MarkerCluster.css", "manifest.webmanifest", "icon-192.png"];
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copie))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
