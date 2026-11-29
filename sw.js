// Offline cache for the home-screen version of Batting Practice, served from GitHub Pages
// (https://jgabemartin.github.io/vibegames/). It sits at the top of the site so it covers both
// the fixed address (batting-practice/) and the current version's folder.
// When Batting Practice gets a new version: update BP below and change CACHE, so phones pick it up.
const BP = "batting-practice-v1.9";
const CACHE = "vibegames-batting-practice-1.9-6";
const FILES = [
  "batting-practice/",
  "batting-practice/index.html",
  "batting-practice/manifest.webmanifest",
  "batting-practice/icon-180.png",
  "batting-practice/icon-192.png",
  "batting-practice/icon-512.png",
  `${BP}/`,
  `${BP}/index.html`,
  `${BP}/style-v1.9.css`,
  `${BP}/game-v1.9.js`,
  `${BP}/sfx-v1.9.js`,
  `${BP}/bat-hit-v1.9.js`,
  `${BP}/organ-intro-v1.9.js`,
  `${BP}/bat-hit-2-v1.9.js`,
  `${BP}/bat-hit-hard-v1.9.js`,
  `${BP}/crowd-shocked-v1.9.js`,
  `${BP}/crowd-clapping-v1.9.js`,
  `${BP}/ballgame-organ-v1.9.js`,
  `${BP}/glove-1-v1.9.js`,
  `${BP}/glove-2-v1.9.js`,
  `${BP}/glove-3-v1.9.js`,
  `${BP}/glove-4-v1.9.js`,
];

self.addEventListener("install", (e) => {
  // "reload" fetches fresh copies from GitHub, not the phone's own short-term copies
  const fresh = FILES.map((f) => new Request(f, { cache: "reload" }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(fresh)).then(() => self.skipWaiting()));
});

// Drop caches from older versions
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, so an update shows up as soon as the phone is online; the saved copy when it isn't.
// "no-cache" makes the phone check with GitHub every time instead of reusing its own short-term
// copy of a file, so a page and its stylesheet always come from the same update.
// Only Batting Practice is kept; the other games just load from the network as usual.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.pathname.includes("/batting-practice")) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
