// Survival!: makes a fresh version of an area for every run. The mountains, water and main trails are real and
// stay put. Clearings, blowdown, washed-out trails, odd landmarks and the starting point change each time.
// The same seed always makes the same land, so a saved run only has to remember its seed.
const Land = (() => {
  const dice = (seed) => { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const NAMES = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  // Invented things to come across. on: ground it can sit on; water: must be by a creek
  const ODDS = [
    { names: ["a collapsed trapper's cabin", "a fallen-in hunting camp", "a roofless log cabin"], seen: 300, note: "Part of the roof still stands. No supplies.", shelter: { wind: 0.6, rain: 0.55, ground: 0.4, sun: 0.6 }, on: "Ffhm" },
    { names: ["a house-sized boulder", "a leaning slab of rock", "a boulder as big as a truck"], seen: 250, note: "One side hangs over like a roof.", shelter: { wind: 0.5, rain: 0.6, ground: 0.1, sun: 0.5 }, on: "Ffhr" },
    { names: ["a hollow standing trunk", "a lightning-split tree", "a huge uprooted tree"], seen: 250, note: "The wood inside is dry.", drywood: true, shelter: { wind: 0.35, rain: 0.35, ground: 0.2, sun: 0.4 }, on: "Ffh" },
    { names: ["an old beaver dam", "a wide gravel bar", "a frozen beaver pond"], seen: 450, note: "The sky opens up here.", on: "Ffhw", water: true, clear: true },
    { names: ["a rotted log bridge", "a pair of old bridge footings"], seen: 250, note: "Nobody has crossed here in decades.", on: "Ffhwm", water: true },
    { names: ["a rusted logging winch", "the shell of an old truck", "a heap of rusted cable"], seen: 220, note: "Nothing on it is any use now.", on: "Ffhc" },
    { names: ["a rock outcrop", "a bare granite knob"], seen: 900, note: "It stands clear of the trees around it.", on: "Ffhr", high: true, clear: true },
    { names: ["a faded survey marker", "a line of old paint blazes", "a rusted tin sign, unreadable"], seen: 160, note: "Someone marked this once.", on: "Ffh" },
    { names: ["a hunter's tree stand", "a bough-roofed deer blind"], seen: 250, note: "Empty, and not used this season.", on: "Ffh" },
  ];
  const HOMES = { lit: 6, apart: 2.8, seen: 900 }; // where no road is plowed: lit places in the village, squares between dark buildings, and meters a light shows in clear air. Tuning
  const memo = new Map();

  function make(base, seed) {
    if (seed === undefined || seed === null) return base;
    const key = base.id + ":" + seed; if (memo.has(key)) return memo.get(key);
    const r = dice(seed ^ 0x51f15e), N = base.n, id = (a, b) => a * N + b, cover = base.cover.map((x) => [...x]), pick = (a) => a[Math.floor(r() * a.length)];
    const real = new Set(base.landmarks.map((l) => id(l.r, l.c)));
    // Thick and open forest, which satellites can't tell apart, in new patches
    const ox = r() * 500, oy = r() * 500, h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const noise = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), u = x - x0, v = y - y0; return (h2(x0, y0) * (1 - u) + h2(x0 + 1, y0) * u) * (1 - v) + (h2(x0, y0 + 1) * (1 - u) + h2(x0 + 1, y0 + 1) * u) * v; };
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) if ("Ff".includes(cover[a][b])) cover[a][b] = noise(ox + b / 3.2, oy + a / 3.2) > 0.6 ? "f" : "F";
    // Meadows and blowdown
    for (let k = 0, n = Math.round((N * N) / 130); k < n; k++) { const a = Math.floor(r() * N), b = Math.floor(r() * N), t = r() < 0.45 ? "m" : "c", size = 1 + Math.floor(r() * 4); for (let j = 0, y = a, x = b; j < size; j++) { if (y >= 0 && x >= 0 && y < N && x < N && "Ffh".includes(cover[y][x])) cover[y][x] = t; if (r() < 0.5) y += r() < 0.5 ? -1 : 1; else x += r() < 0.5 ? -1 : 1; } }
    // Slides and washouts: short gaps in trails and logging roads, never in plowed ones
    const gaps = Array.from({ length: Math.round((N * N) / 200) }, () => [r() * N, r() * N]);
    const tracks = base.tracks.filter(([a, b, k]) => k === "p" || !gaps.some(([y, x]) => Math.hypot((Math.floor(a / N) + Math.floor(b / N)) / 2 - y, ((a % N) + (b % N)) / 2 - x) < 1.1));
    const plowed = new Set(tracks.filter((x) => x[2] === "p").flatMap((x) => x.slice(0, 2)));
    // Real shelters are in better or worse repair
    const landmarks = base.landmarks.map((l) => (l.wears && r() < 0.35 ? { ...l, name: l.wears, note: "Half of it has come down.", shelter: { wind: 0.45, rain: 0.35, ground: 0.2, sun: 0.4 } } : l));
    // Where every road is buried, help is in the village: the fire station, and a few houses with someone home. The farms outside it are dark, but they're shelter
    const homes = []; if (base.homeSites) {
      const at = (i) => [Math.floor(i / N), i % N], mix = (list) => list.map((i) => [r(), i]).sort((x, y) => x[0] - y[0]).map((x) => at(x[1])), clear = (a, b, d) => landmarks.every((l) => Math.hypot(l.r - a, l.c - b) >= d), names = base.home_names.slice(), darks = base.dark_names.flatMap((d) => d.names.map((name) => ({ ...d, name }))).map((d) => [r(), d]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
      homes.push(landmarks.find((l) => l.id === base.station));
      for (const [a, b] of mix(base.homeSites)) if (homes.length < HOMES.lit && names.length && clear(a, b, 1.5)) { const h = { id: "home" + homes.length, r: a, c: b, name: names.splice(Math.floor(r() * names.length), 1)[0], seen: HOMES.seen, lit: true, note: "Someone is home." }; homes.push(h); landmarks.push(h); }
      for (const [a, b] of mix(base.darkSites)) if (darks.length && clear(a, b, HOMES.apart)) { const d = darks.pop(); landmarks.push({ id: "dark" + darks.length, r: a, c: b, name: d.name, seen: 300, note: d.note, shelter: d.shelter, drywood: d.drywood }); }
    }
    const list = base.odds || ODDS, kinds = [...list, ...list].map((o) => [r(), o]).sort((x, y) => x[0] - y[0]).slice(0, Math.round(6 + (N - 40) / 5 + r() * 3)).map((x) => x[1]), used = new Set();
    kinds.forEach((o, k) => {
      for (let t = 0; t < 60; t++) {
        const a = 2 + Math.floor(r() * (N - 4)), b = 2 + Math.floor(r() * (N - 4)), i = id(a, b);
        if (!o.on.includes(cover[a][b]) || plowed.has(i) || real.has(i) || (o.water && !+base.stream[a][b])) continue;
        if (o.high && [-1, 0, 1].some((y) => [-1, 0, 1].some((x) => base.elev[id(a + y, b + x)] > base.elev[i]))) continue;
        if (landmarks.some((l) => Math.hypot(l.r - a, l.c - b) < 3)) continue;
        const names = o.names.filter((x) => !used.has(x)); if (!names.length) return;
        const name = pick(names); used.add(name); landmarks.push({ id: "odd" + k, r: a, c: b, name, seen: o.seen, note: o.note, shelter: o.shelter, drywood: o.drywood }); if (o.clear) cover[a][b] = "m"; return;
      }
    });
    const L = { ...base, ...(base.homeSites ? { roads: homes.map((h) => ({ id: h.id, name: h.name, cells: [[h.r, h.c]] })) } : {}), key, cover: cover.map((x) => x.join("")), tracks, landmarks };
    if (memo.size > 12) memo.clear(); memo.set(key, L); return L;
  }

  // The compass direction that runs into a plowed road soonest, so a hint never sends anyone past the end of one
  const DIRS = NAMES.map((n, k) => [n, Math.sin((k * Math.PI) / 4), -Math.cos((k * Math.PI) / 4)]);
  function wayOut(L, plowed, r, c) {
    let best = null;
    for (const [name, dx, dy] of DIRS) for (let s = 1; s < L.n * 1.5; s += 0.5) { const a = Math.round(r + dy * s), b = Math.round(c + dx * s); if (a < 0 || b < 0 || a >= L.n || b >= L.n) break; if (best && s * L.cell >= best.d) break; if (plowed.has(a * L.n + b)) { // not just the tip of it: a walker drifts a little either way
      const side = Math.max(1, Math.round(s * 0.16)), hit = (m) => { for (let z = s - side * 2; z < s + side * 2 + 1; z += 0.5) { const y = Math.round(r + dy * z + dx * m), x = Math.round(c + dx * z - dy * m); if (y >= 0 && x >= 0 && y < L.n && x < L.n && plowed.has(y * L.n + x)) return true; } return false; };
      if (hit(side) && hit(-side)) best = { go: name, d: s * L.cell }; break; } }
    return best;
  }
  // A starting point somewhere new: in the woods, off any trail, a hard but possible distance from a plowed road
  const FAR = { easy: [2200, 4500], normal: [3200, 6500], hard: [4500, 8500] }; // meters in a straight line, tuning
  const side = (dx, dy) => NAMES[Math.round(((Math.atan2(dx, -dy) * 180) / Math.PI + 360) / 45) % 8], miles = (m) => { const h = Math.max(1, Math.round(m / 804.7)); return h === 1 ? "half a mile" : h === 2 ? "1 mile" : h % 2 ? `${(h - 1) / 2}\u00bd miles` : `${h / 2} miles`; };
  // Out on the lake: any point in the starting zone, with the shore, the village and the nearest sheltered creek given as directions
  function afloat(L, r, avoid) {
    const { x: [x0, x1], off: [lo, hi] } = L.boat.zone, mid = (l) => ({ x: (l.c + 0.5) * L.cell, y: (l.r + 0.5) * L.cell }), far = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), beach = [];
    for (let a = 0; a < L.n; a++) for (let b = 0; b < L.n; b++) if (L.cover[a][b] === "b") beach.push(mid({ r: a, c: b }));
    const last = avoid.slice(0, 3).map(([a, b]) => mid({ r: a, c: b })); // the zone is small, so it only steers clear of the last 3 starts
    let s = null;
    for (let t = 0; t < 4000; t++) {
      const p = { x: x0 + r() * (x1 - x0), y: r() * L.n * L.cell }; if (L.cover[Math.floor(p.y / L.cell)][Math.floor(p.x / L.cell)] !== "o") continue;
      const d = beach.reduce((m, q) => Math.min(m, far(p, q)), 1e9) - L.cell / 2; if (d < lo || d > hi) continue; // measured the way the engine does
      s = { ...p, d }; if (!last.some((q) => far(p, q) < 1000)) break;
    }
    const h = mid(L.landmarks.find((l) => l.id === L.boat.harbor)), v = mid(L.landmarks.find((l) => l.id === L.station)), dx = v.x - s.x, shore = beach.reduce((m, q) => (far(s, q) < far(s, m) ? q : m));
    const where = `about ${miles(v.y - s.y)} south${Math.abs(dx) < 400 ? "" : ` and ${miles(Math.abs(dx))} ${dx > 0 ? "east" : "west"}`} of you`, closer = far(h, v) < far(shore, v) - 400 ? ", and closer to the village" : "";
    return { r: Math.floor(s.y / L.cell), c: Math.floor(s.x / L.cell), x: s.x, y: s.y, go: L.boat.shore, hints: [`Shore is to the ${L.boat.shore}, about ${miles(s.d)} away when you last saw it. The storm has buried every road and knocked out the power. The farms are dark and empty, and nobody can come looking for you. To be rescued, you have to walk to the village of Hamlin, where the fire station is open. It's inland, ${where}, and Lake Road runs into it. The mouth of Sandy Creek, where the water is sheltered, is to the ${side(h.x - s.x, h.y - s.y)}, about ${miles(far(s, h))} away${closer}.`] };
  }
  function start(L, r, difficulty, avoid = []) {
    if (L.boat) return afloat(L, r, avoid);
    const on = new Set(L.tracks.flatMap((x) => x.slice(0, 2))), k = L.far || 1, [lo, hi] = L.start?.[difficulty] || FAR[difficulty].map((x) => x * k), roads = L.roads.flatMap((w) => w.cells), plowed = new Set(roads.map(([a, b]) => a * L.n + b));
    const near = (a, b) => roads.reduce((m, [y, x]) => Math.min(m, Math.hypot(y - a, x - b)), 1e9) * L.cell;
    let spare = null;
    for (let ease = 1; !spare && ease > 0.2; ease *= 0.8) for (let t = 0; t < 6000; t++) { // draw squares until one suits, coming closer if nowhere is that far out
      const a = 3 + Math.floor(r() * (L.n - 6)), b = 3 + Math.floor(r() * (L.n - 6));
      if (!"Ffh".includes(L.cover[a][b]) || on.has(a * L.n + b) || L.landmarks.some((l) => Math.hypot(l.r - a, l.c - b) < 2)) continue;
      const d = near(a, b); if (d < lo * ease || d > hi) continue;
      const out = wayOut(L, plowed, a, b); if (!out || out.d > hi * 1.25) continue;
      spare = { r: a, c: b, go: out.go };
      if (!avoid.some(([y, x]) => Math.hypot(y - a, x - b) * L.cell < 1000)) break;
    }
    const s = spare, go = s.go;
    return { r: s.r, c: s.c, go, hints: [`There's a plowed road somewhere to the ${go}. You don't know how far.`, `The nearest road that stays open in winter is to the ${go}, a long walk away.`] };
  }
  return { make, start, dice };
})();
