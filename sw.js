// Service worker: keeps Routine Tracker working offline.
// It only handles this site's own files and the Firebase code from gstatic.com.
// Spotify, Firebase data and sign-in requests are never touched.
const APP = "rt-app-v2"; // bump this whenever the app files change, so every device refetches them
const FIREBASE = "rt-firebase";
const FILES = [
  "./", "./index.html", "./player.js", "./library.js", "./spotify.js", "./manifest.webmanifest",
  "./icons/icon.svg", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png",
];
const INDEX = new URL("./index.html", self.location).href;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(APP).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== APP && k !== FIREBASE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Online: always get the newest file (and refresh the saved copy). Offline or very slow: use the saved copy.
async function networkFirst(req, isPage) {
  const cache = await caches.open(APP);
  try {
    // cache: "no-cache" makes the browser check with the server instead of reusing its own copy (Safari keeps those for minutes).
    const res = await Promise.race([fetch(req.url, { cache: "no-cache" }), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 4000))]);
    if (res && res.ok && res.type === "basic") cache.put(isPage ? INDEX : req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: true })) || (isPage ? await cache.match(INDEX) : null);
    if (hit) return hit;
    throw err;
  }
}

// Versioned Firebase files never change, so the saved copy is used first.
async function cacheFirst(req) {
  const cache = await caches.open(FIREBASE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) {
    if (u.pathname.endsWith("/sw.js")) return;
    e.respondWith(networkFirst(req, req.mode === "navigate"));
  } else if (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) {
    e.respondWith(cacheFirst(req));
  }
});
