const CACHE_NAME = "you-lian-shell-v5";
const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/app-icon.svg",
  "/brand/mark.svg",
  "/brand/wordmark.svg",
  "/app-icon-192.png",
  "/app-icon-512.png",
  "/credits",
  "/fonts/tc-sans-ui.woff2",
  "/fonts/tc-serif-ui.woff2",
  "/fonts/tc-sans-book.woff2",
  "/fonts/tc-serif-book.woff2",
  "/fonts/plex.woff2",
  "/fonts/newsreader.woff2",
  "/fonts/yujiboku.woff2",
  "/club/shore.webp",
  "/club/gym-640.webp",
  "/club/bell-640.webp",
  "/club/plate-640.webp",
  "/club/lift-640.webp",
  "/club/reach-640.webp",
  "/club/bend-640.webp"
];

async function installShell() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(PRECACHE);
  // On a first visit, Vite's JS and CSS already loaded before the worker took control.
  // Only include built, local scripts, module preloads and styles from this same HTML.
  const shell = await cache.match("/");
  const html = await shell.text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[\w.-]+\.(?:css|js))"/g)].map(match => match[1]);
  if (assets.length) await cache.addAll([...new Set(assets)]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("you-lian-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/") || ["/version.json", "/ai-workouts", "/ai-workouts.md", "/llms.txt"].includes(url.pathname)) return;

  // Video requests may use a partial response (206). Let the browser stream it.
  // The independent poster is in the shell and remains visible when the clip is unavailable.
  if (url.pathname === "/club/shore.mp4") return;
  if (request.mode === "navigate") {
    // A standalone credits document must never replace the cached workout app.
    const page = ["/credits", "/credits.html"].includes(url.pathname) ? "/credits" : "/";
    if (page === "/" && !["/", "/index.html"].includes(url.pathname)) return;
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(page, copy)));
      }
      return response;
    }).catch(() => caches.match(page).then((cached) => cached || Response.error())));
    return;
  }

  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
    }
    return response;
  }).catch(async () => {
    // A high-density screen can still use the local small edition of a club photo.
    if (/^\/club\/[a-z]+-1600\.webp$/.test(url.pathname)) {
      return await caches.match(url.pathname.replace("-1600", "-640")) || Response.error();
    }
    return Response.error();
  })));
});
