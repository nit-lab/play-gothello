const release = "af5fa28755fd89a28c27ac3bbab6e04e2d3fa58a404334af135b1bf104f7abb0";
const files = [
  "app.js",
  "engine.wasm",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "index.html",
  "manifest.webmanifest",
  "match-history-store.js",
  "match-history.js",
  "offline.js",
  "review.html",
  "review.js",
  "style.css",
  "theme.js",
  "wasm_exec.js",
  "worker.js",
];
// The build defines release and files for this deployment.
const scope = self.registration.scope;
const releases = scope + "releases/";
const cachePrefix = "gothello:" + scope + ":";
const cacheName = cachePrefix + release;
const assetURL = file => new URL(release + "/" + file, releases).href;

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      await cache.addAll(files.map(file => new Request(assetURL(file), { cache: "reload" })));
    } catch (error) {
      // addAll is atomic. Remove the empty cache left by a failed new installation.
      if (!await cache.match(assetURL("index.html"))) await caches.delete(cacheName);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // An open page from an earlier release may still request its own assets.
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!windows.some(client => client.url.startsWith(scope))) {
      const names = await caches.keys();
      await Promise.all(names.filter(name => name.startsWith(cachePrefix) && name !== cacheName)
        .map(name => caches.delete(name)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;

  if (request.url.startsWith(releases)) {
    const version = request.url.slice(releases.length).split("/")[0];
    if (/^[a-f0-9]{64}$/.test(version)) {
      event.respondWith(caches.match(request, { cacheName: cachePrefix + version })
        .then(cached => cached || fetch(request)));
    }
    return;
  }

  const path = new URL(request.url).pathname.slice(new URL(scope).pathname.length);
  const file = path === "" ? "index.html" : path;
  if ((request.mode === "navigate" && (file === "index.html" || file === "review.html")) ||
      file === "manifest.webmanifest") {
    event.respondWith(caches.match(assetURL(file), { cacheName })
      .then(cached => cached || fetch(request)));
  }
});

self.addEventListener("message", event => {
  if (event.data === "gothello-release") {
    event.source?.postMessage({ gothelloRelease: release });
  }
});
