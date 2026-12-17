const CACHE = "prysm-static-v2";
const OFFLINE_PAGE = "/offline";
const PRECACHE = [OFFLINE_PAGE, "/icon.svg"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isCacheableStaticAsset(request, url) {
  if (request.method !== "GET" || url.origin !== self.location.origin) return false;
  if (url.pathname.startsWith("/_next/static/")) return true;
  if (url.pathname === "/icon.svg") return true;
  return /\\.(?:avif|css|gif|ico|jpe?g|js|mjs|png|svg|webp|woff2?)$/i.test(url.pathname);
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  // Never cache document/navigation requests, API calls, auth routes, or user data.
  if (request.mode === "navigate" || url.pathname.startsWith("/api/")) {
    if (request.mode === "navigate" && url.origin === self.location.origin) {
      event.respondWith(
        fetch(request).catch(() => caches.match(OFFLINE_PAGE))
      );
    }
    return;
  }

  if (!isCacheableStaticAsset(request, url)) return;

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          void caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
