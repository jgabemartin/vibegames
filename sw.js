// Offline cache for the home-screen versions of Batting Practice and Plowed (once called PlowTime), served from GitHub Pages
// (https://jgabemartin.github.io/vibegames/). It sits at the top of the site so it covers both games'
// fixed addresses (batting-practice/, plowed/, and plowtime/, Plowed's old one) and their current versions' folders.
// When Batting Practice gets a new version: update BP below and change CACHE, so phones pick it up.
// When Plowed gets a new version: update PT below and change PT_CACHE.
const BP = "batting-practice-v1.9";
const CACHE = "vibegames-batting-practice-1.9-7";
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
  `${BP}/big-win-organ-v1.9.js`,
  `${BP}/glove-1-v1.9.js`,
  `${BP}/glove-2-v1.9.js`,
  `${BP}/glove-3-v1.9.js`,
  `${BP}/glove-4-v1.9.js`,
];

const PT = "plowed-v2.5";
const PT_CACHE = "vibegames-plowed-2.5-1";
// Hamlin's data is saved ahead of time; another town's (Kirkland's is big) is saved the first time it's played
const PT_FILES = [
  "plowed/",
  "plowed/index.html",
  "plowed/manifest.webmanifest",
  "plowed/icon-180.png",
  "plowed/icon-192.png",
  "plowed/icon-512.png",
  "plowtime/",
  "plowtime/index.html",
  "plowtime/manifest.webmanifest",
  "plowtime/icon-180.png",
  "plowtime/icon-192.png",
  "plowtime/icon-512.png",
  `${PT}/`,
  `${PT}/index.html`,
  `${PT}/style-v2.5.css`,
  `${PT}/three.min.js`,
  `${PT}/places-v2.5.js`,
  `${PT}/places/hamlin/map.js`,
  `${PT}/places/hamlin/buildings.js`,
  `${PT}/places/hamlin/land.js`,
  `${PT}/places/hamlin/terrain.js`,
  `${PT}/sfx-v2.5.js`,
  `${PT}/engine-loop-v2.5.js`,
  `${PT}/horn-v2.5.js`,
  `${PT}/sled-loop-v2.5.js`,
  `${PT}/gifts-v2.5.js`,
  `${PT}/barks-v2.5.js`,
  `${PT}/cheers-v2.5.js`,
  `${PT}/bonks-v2.5.js`,
  `${PT}/trees-v2.5.js`,
  `${PT}/wrecks-v2.5.js`,
  `${PT}/rig-music-v2.5.js`,
  `${PT}/santa-v2.5.js`,
  `${PT}/church-v2.5.js`,
  `${PT}/voices-v2.5.js`,
  `${PT}/game-v2.5.js`,
];

self.addEventListener("install", (e) => {
  // "reload" fetches fresh copies from GitHub, not the phone's own short-term copies
  const fill = (name, files) => caches.open(name).then((c) => c.addAll(files.map((f) => new Request(f, { cache: "reload" }))));
  e.waitUntil(Promise.all([fill(CACHE, FILES), fill(PT_CACHE, PT_FILES)]).then(() => self.skipWaiting()));
});

// Drop caches from older versions
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== PT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, so an update shows up as soon as the phone is online; the saved copy when it isn't.
// "no-cache" makes the phone check with GitHub every time instead of reusing its own short-term
// copy of a file, so a page and its stylesheet always come from the same update.
// Only Batting Practice and Plowed are kept; the other games just load from the network as usual.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const game = url.pathname.includes("/batting-practice") ? CACHE : url.pathname.includes("/plowed") || url.pathname.includes("/plowtime") ? PT_CACHE : null;
  if (!game) return;
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(game).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
