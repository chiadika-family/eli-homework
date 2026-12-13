// Service worker for Eli's Homework App (/eli-homework/).
// Cache-first for content-hashed assets and app icons; network-first with shell fallback for navigations.
// All other requests (non-GET, cross-origin, unhashed files, other scopes) pass through untouched.
const CACHE_VERSION = "eli-sw-v2";
const CACHE_PREFIX = "eli-homework-";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const BASE_PATH = "/eli-homework/";
const HASHED_ASSET_RE = /^\/eli-homework\/assets\/[^/]+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2?|ttf|otf)$/;
const ICON_RE = /^\/eli-homework\/(?:icon-[^/]+\.png|apple-touch-icon\.png|icon\.svg)$/;

const isCacheable = (res) => Boolean(res && res.ok && res.status === 200 && res.type === "basic");
const isCacheFirst = (p) => HASHED_ASSET_RE.test(p) || ICON_RE.test(p);
const isShellPath = (p) => p === BASE_PATH || p === BASE_PATH + "index.html";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (!request || request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE_PATH)) return;

  if (isCacheFirst(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) =>
          cached || fetch(request).then((res) =>
            isCacheable(res) ? cache.put(request, res.clone()).then(() => res, () => res) : res
          )
        )
      )
    );
    return;
  }

  if (request.mode === "navigate" || isShellPath(url.pathname)) {
    const shellKey = new URL(BASE_PATH, self.location.origin).href;
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        fetch(request)
          .then((res) =>
            isCacheable(res) && isShellPath(url.pathname)
              ? cache.put(shellKey, res.clone()).then(() => res, () => res)
              : res
          )
          .catch((err) => cache.match(shellKey).then((cached) => {
            if (cached) return cached;
            throw err;
          }))
      )
    );
  }
});
