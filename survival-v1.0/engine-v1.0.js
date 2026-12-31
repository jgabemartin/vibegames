// Survival!: the rules engine. No page, no network, no AI. The same seed, weather and rulings
// always give the same run. The AI says what the player is attempting; only this file changes the player.
// Time is minutes after midnight at the start of day 1. Position is meters from the map's northwest corner.
const Engine = (() => {
  const R = Rules, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), num = (v, d) => (Number.isFinite(v) ? v : d);
  const LOCS = LOCATIONS;
  const DEG = Math.PI / 180, STEP = R.STEP;

  // ---- Seeded dice, kept inside the state so a saved run continues the same way
  function rnd(S) {
    S.rng = (S.rng + 0x6d2b79f5) | 0;
    let t = Math.imul(S.rng ^ (S.rng >>> 15), 1 | S.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const pick = (S, a) => a[Math.floor(rnd(S) * a.length)];

  // ---- The land
  const loc = (S) => Land.make(LOCS[S.loc], S.land);
  function cellAt(S, p = S.pos) {
    const L = loc(S), c = clamp(Math.floor(p.x / L.cell), 0, L.n - 1), r = clamp(Math.floor(p.y / L.cell), 0, L.n - 1);
    return { r, c, i: r * L.n + c, elev: L.elev[r * L.n + c], cover: L.cover[r][c], stream: +L.stream[r][c] };
  }
  const center = (S, r, c) => ({ x: (c + 0.5) * loc(S).cell, y: (r + 0.5) * loc(S).cell });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function neighbors(S, r, c) {
    const L = loc(S), o = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++)
      if ((dr || dc) && r + dr >= 0 && r + dr < L.n && c + dc >= 0 && c + dc < L.n)
        o.push({ r: r + dr, c: c + dc, i: (r + dr) * L.n + c + dc, elev: L.elev[(r + dr) * L.n + c + dc], stream: +L.stream[r + dr][c + dc], lake: "lo".includes(L.cover[r + dr][c + dc]), d: Math.hypot(dr, dc) * L.cell });
    return o;
  }
  // Meters to the nearest square with a creek in it: 0 in one, Infinity when none is within earshot
  const EARSHOT = 500; // tuning
  function creekDist(S, p = S.pos) {
    const L = loc(S), k = L.cell, c = cellAt(S, p), far = Math.ceil(EARSHOT / k); let best = Infinity;
    for (let r = Math.max(0, c.r - far); r <= Math.min(L.n - 1, c.r + far); r++) for (let q = Math.max(0, c.c - far); q <= Math.min(L.n - 1, c.c + far); q++) if (+L.stream[r][q]) best = Math.min(best, Math.hypot(Math.max(q * k - p.x, 0, p.x - (q + 1) * k), Math.max(r * k - p.y, 0, p.y - (r + 1) * k)));
    return best < EARSHOT ? best : Infinity;
  }
  const nearStream = (S) => { const c = cellAt(S); return c.stream > 0 || neighbors(S, c.r, c.c).some((n) => n.d === loc(S).cell && (n.stream > 0 || n.lake)) || "lo".includes(c.cover); };
  const roadAt = (S, c) => loc(S).roads.find((w) => w.cells.some(([r, k]) => r === c.r && k === c.c));
  const landmarkAt = (S, c = cellAt(S)) => loc(S).landmarks.find((l) => l.r === c.r && l.c === c.c);
  const siteKey = (S) => { const c = cellAt(S); return c.r + "," + c.c; };
  const site = (S) => S.sites[siteKey(S)];
  const makeSite = (S) => (S.sites[siteKey(S)] ??= { x: S.believed.x, y: S.believed.y, shelter: { wind: 0, rain: 0, ground: 0, sun: 0 }, fire: 0, fuel: 0, wood: 0, signal: 0 });
  // A road's real name, where the map has it: the one these squares share
  const roadName = (S, ...i) => (loc(S).labels || []).find((l) => l[0] === "road" && i.every((x) => l[2].includes(x)))?.[1] || "";
  const seenHome = (S, id) => isHome(S, id) && !!S.found[id] && !S.found[id].told; // told: they know where it is, but haven't seen it
  const isHome = (S, id) => !!loc(S).homeSites && loc(S).roads.some((h) => h.id === id);
  const arrived = (S, road) => (loc(S).homeSites ? `You come to ${road.name}. You pound on the door until it opens, and hands pull you in out of the snow.` : `The trees open, and there it is: ${road.name}. Headlights are coming.`);
  const over = (S) => (loc(S).homeSites ? "Three days have passed, and you never reached the village." : "Three days have passed. The search has been called off.");
  // Trails and roads: which squares join, worked out once per area
  const nets = new Map();
  function net(S) { const L = loc(S); if (!nets.has(L.key || L.id)) { if (nets.size > 12) nets.clear(); const m = new Map(); for (const [a, b, k] of L.tracks || []) for (const [x, y] of [[a, b], [b, a]]) { if (!m.has(x)) m.set(x, []); m.get(x).push({ to: y, kind: k }); } nets.set(L.key || L.id, m); } return nets.get(L.key || L.id); }
  // The best trail or road in a square, if the player has noticed it
  function trackAt(S, c = cellAt(S)) { const v = S.tracks?.[c.i] && net(S).get(c.i); return v ? v.reduce((m, x) => (R.TRACK[x.kind].rank > R.TRACK[m].rank ? x.kind : m), "t") : null; }
  // Where each way along it leads, a few squares on: { to, kind, end, elev }
  function trackWays(S, i = cellAt(S).i, from = -1) {
    const L = loc(S), m = net(S);
    return (m.get(i) || []).filter((x) => x.to !== from).map((x) => { let a = i, b = x.to; for (let k = 0; k < 4; k++) { const o = (m.get(b) || []).filter((y) => y.to !== a); if (!o.length) break; const bend = (y) => ((Math.floor(y / L.n) - Math.floor(b / L.n)) * (Math.floor(b / L.n) - Math.floor(a / L.n)) + ((y % L.n) - (b % L.n)) * ((b % L.n) - (a % L.n))); const nx = o.reduce((p, y) => (bend(y.to) > bend(p.to) ? y : p)).to; a = b; b = nx; } return { ...x, end: b, elev: L.elev[b] }; });
  }
  function noticeTrack(S, e, boost, out) {
    const c = cellAt(S), v = net(S).get(c.i); if (!v || S.tracks?.[c.i]) return;
    const kind = v.reduce((m, x) => (R.TRACK[x.kind].rank > R.TRACK[m].rank ? x.kind : m), "t"), T = R.TRACK[kind], seen = Math.max(e.light, best(S, "light"));
    if (rnd(S) > clamp(T.find * boost * (0.2 + 0.8 * seen) / (1 + e.ground * T.bury), 0, 1)) return;
    const near = neighbors(S, c.r, c.c).some((n) => S.tracks?.[n.i]);
    (S.tracks ??= {})[c.i] = [Math.round(S.believed.x - S.pos.x), Math.round(S.believed.y - S.pos.y)];
    if (!near) out?.push({ type: "track", stop: true, text: `You come onto ${trackName(S, kind, e.ground > 0.08)}.${roadName(S, c.i) ? ` The top of a sign reads ${roadName(S, c.i)}.` : ""}` });
  }

  const trackName = (S, k, snowy) => (snowy && loc(S).track_names?.[k]) || R.TRACK[k][snowy ? "snowy" : "name"];

  // ---- The boat, where a run starts in one. S.boat: { afloat, water: how full it is (0-1), over: swamped, with the player in the lake, left: they went over the side themselves and the boat is gone }
  const afloat = (S) => !!S.boat?.afloat, onLake = (S, p) => cellAt(S, p).cover === "o", boatHere = (S) => { const c = cellAt(S), b = S.boat; return !!b && !b.afloat && Math.max(Math.abs(b.r - c.r), Math.abs(b.c - c.c)) <= 1; };
  // How far the wind has blown over open water to get here, which sets how high the waves are. Off the map to the lake side, it's a long way
  function waves(S, e = env(S)) {
    const L = loc(S), dx = Math.sin(e.dir * DEG) * L.cell, dy = -Math.cos(e.dir * DEG) * L.cell, W = L.n * L.cell; let f = 125;
    for (let k = 1; k < L.n * 2; k++) { const p = { x: S.pos.x + dx * k, y: S.pos.y + dy * k }; if (p.x < 0 || p.y < 0 || p.x >= W || p.y >= W) { f = R.BOAT.open; break; } if (!onLake(S, p)) break; f = k * L.cell; }
    const U = e.wind * R.COVER.o.wind; return Math.max(R.BOAT.wave(U, f), R.BOAT.lee * R.BOAT.wave(U, R.BOAT.open));
  }
  function nearestLand(S) {
    const L = loc(S); let b = null; for (let r = 0; r < L.n; r++) for (let c = 0; c < L.n; c++) if (L.cover[r][c] === "b") { const p = center(S, r, c), d = Math.max(0, dist(S.pos, p) - L.cell / 2); if (!b || d < b.d) b = { ...p, d }; }
    return b;
  }
  const canSee = (e) => Math.max(120, Math.min(6000, e.vis * 1.2) * e.light); // m across open water
  function rowAngle(S, a, e) {
    const L = loc(S), to = (p, q) => (Math.atan2(q.x - p.x, -(q.y - p.y)) / DEG + 360) % 360, D = a.direction, near = nearestLand(S), seen = near && near.d <= canSee(e);
    let ang = D in R.COMPASS ? R.COMPASS[D] : D === "to_landmark" && S.found[a.target] ? to(S.believed, S.found[a.target]) : seen ? to(S.pos, near) : R.COMPASS[L.boat.shore];
    if (!seen || D in R.COMPASS) { const w = oriented(S, e) ? 7 : 45; a.bias ??= (rnd(S) - 0.5) * 2 * w; ang += a.bias + (rnd(S) - 0.5) * w; }
    if (D === "to_landmark" && S.found[a.target] && dist(S.believed, S.found[a.target]) > 500) // keeps off the shore until they're close
      for (const t of [0, 30, -30, 60, -60, 90, -90]) { const x = (ang + t) * DEG; if ([200, 400].every((m) => onLake(S, { x: S.pos.x + Math.sin(x) * m, y: S.pos.y - Math.cos(x) * m }))) { ang += t; break; } }
    if (D === "to_landmark") { // points the bow a little upwind, so the boat goes where they mean it to
      const U = e.wind * R.COVER.o.wind, v = R.BOAT.speed * clamp(1 - R.BOAT.head * U * Math.cos((ang - e.dir) * DEG), 0.25, 1.15) * (1 - 0.5 * S.boat.water), side = U * 3600 * R.BOAT.drift * R.BOAT.bow * Math.sin((e.dir + 180 - ang) * DEG);
      ang -= Math.asin(clamp(side / v, -0.77, 0.77)) / DEG;
    }
    return (ang + 360) % 360;
  }
  const TIPPED = "A wave breaks over the side and the boat rolls. You're in the lake, holding on to the swamped hull.";
  const byHarbor = (S) => { const l = loc(S).landmarks.find((x) => x.id === loc(S).boat.harbor); return !!l && dist(S.pos, center(S, l.r, l.c)) < 800; }; // close enough that they've arrived
  // One slice of time on the water: the wind pushes, the oars pull, and waves come over the side
  function sail(S, mins, a, e, out) {
    if (S.boat.ice && a.wade) return land(S, S.boat.ice, waves(S, e), out, a.wade);
    if (S.boat.ice && a.row !== undefined) S.boat.ice = null; // backing out of the slush
    const held = !!S.boat.ice; // the slush grips the boat, and flattens the waves around it
    const B = S.boat, h = mins / 60, L = loc(S), W = L.n * L.cell - 1, U = e.wind * R.COVER.o.wind, H = waves(S, e) * (held ? 0.4 : 1), to = (e.dir + 180) * DEG, d = held ? 0 : U * 3600 * R.BOAT.drift * h * (B.over ? 0.7 : a.row !== undefined ? R.BOAT.bow : 1);
    let dx = Math.sin(to) * d, dy = -Math.cos(to) * d, rx = 0, ry = 0;
    if (a.row !== undefined) {
      const x = a.row * DEG, head = U * Math.cos(x - e.dir * DEG), v = (B.over ? R.BOAT.kick : R.BOAT.speed * ({ slow: 0.75, fast: 1.2 }[a.pace] || 1) * (1 - 0.5 * B.water)) * (1 - S.body.fatigue * 0.0045) * mobility(S) * clamp(1 - R.BOAT.head * head, 0.25, 1.15);
      rx = Math.sin(x) * v * h; ry = -Math.cos(x) * v * h; S.heading = a.row;
    }
    // They feel the wind pushing them, but not quite how far
    S.believed = { x: clamp(S.believed.x + rx + dx * 0.85, 0, W), y: clamp(S.believed.y + ry + dy * 0.85, 0, W) }; S.err = clamp(S.err + d * 0.3 + Math.hypot(rx, ry) * 0.08, 0, 4000);
    const from = S.pos, go = Math.hypot(dx + rx, dy + ry), bits = Math.max(1, Math.ceil(go / 50)); let shore = null;
    for (let k = 1; k <= bits && !shore; k++) { const p = { x: clamp(from.x + ((dx + rx) * k) / bits, 0, W), y: clamp(from.y + ((dy + ry) * k) / bits, 0, W) }; if (!onLake(S, p)) shore = p; else S.pos = p; }
    if (!S.sim) { (S.fullPath ??= [[...S.path[0]]]).push([Math.round(S.pos.x), Math.round(S.pos.y)]); S.trail.push([Math.round(S.believed.x), Math.round(S.believed.y)]); S.rowed = (S.rowed || 0) + go; }
    S.wet = clamp(S.wet + (0.02 + R.BOAT.spray * H) * (1 - 0.7 * S.shell) * h + (B.water > 0.4 ? 0.12 * h : 0), 0, 1); // spray, and sitting in what comes aboard
    if (!B.over) {
      const beam = a.row !== undefined ? 1 : 1.6, was = B.water, k = mins / 10; // a boat left to itself swings side-on to the waves
      B.water = clamp(B.water + (Math.max(0, H - 0.3) * 0.09 * beam * (0.5 + rnd(S)) + 0.004 * e.precip) * k, 0, 1);
      if (B.water >= 1 || rnd(S) < (Math.max(0, H - 0.9) * 0.014 + Math.max(0, B.water - 0.6) * 0.12) * beam * k) { B.over = true; B.water = 1; S.wet = 1; if (!shore) out?.push({ type: "swamped", stop: true, text: TIPPED }); }
      else if (!shore) for (const [m, t] of [[0.65, "The boat is more than half full of water. It wallows, and every wave adds more."], [0.35, "Water is slopping over your boots. The boat is getting heavy."]]) if (was < m && B.water >= m) { out?.push({ type: "boat", stop: true, text: t }); break; }
    }
    if (shore && B.over) return land(S, shore, H, out);
    if (shore) { // the lake edge is frozen: a boat can't get through to the beach
      B.ice = { x: shore.x, y: shore.y }; if (!S.sim) { B.sighted = true; B.seenAt = S.min; }
      out?.push({ type: "ice", stop: true, text: "Heavy slush closes around the boat and stops it. Past the bow is a broken shelf of shore ice, then the beach, about 20 yards away. The oars can't push you any closer. To get ashore, you'll have to step into the water." }); return;
    }
    const near = S.sim ? null : nearestLand(S), see = near && near.d <= canSee(e);
    if (see && !(S.min - (B.seenAt ?? -999) < 60)) out?.push({ type: "shore", stop: true, text: `Through the snow, a dark line shows${oriented(S, e) ? ` to the ${Object.keys(R.COMPASS)[Math.round(((Math.atan2(near.x - S.pos.x, -(near.y - S.pos.y)) / DEG + 360) % 360) / 45) % 8]}` : ""}: the shore.` });
    if (!S.sim) { B.sighted = see; if (see) B.seenAt = S.min; }
  }
  // Wading through lake ice costs body heat at once: the legs go numb, and their cold blood comes back to the core
  function legChill(S, deg) { S.body.core -= (deg * (33 - waterTemp(env(S)))) / 31 * (S.body.core > 35 ? 1 : 0.3); }
  // how: "careful" if they kept their boots, socks and pants out of it, "plain" if they just stepped in, "swim" if they went right under
  function land(S, p, H, out, how = "plain") {
    const B = S.boat, L = loc(S), over = B.over; S.pos = p; const c = cellAt(S), surf = H * (c.stream ? 0.3 : 1); // a creek mouth is out of the waves
    Object.assign(B, { ice: null, afloat: false, over: false, water: 0, r: c.r, c: c.c, sighted: false });
    if (B.left) B.r = B.c = -9; // it's out on the lake somewhere
    if (!S.sim) { S.fullPath.push([Math.round(p.x), Math.round(p.y)]); S.path.push([Math.round(p.x), Math.round(p.y)]); S.landed ??= S.min; }
    const deep = c.stream ? "knees" : "thighs"; let t = `You step over the side into slush and lake water up to your ${deep}, so cold it burns. You break through the shore ice step by step and stumble out onto the stones. You're ashore, with your boots full of water. The boat stays stuck in the slush.`;
    if (over) t = "Your feet hit stones. You fight through the slush, haul yourself over the shelf of shore ice and crawl out of the lake. You're ashore, soaked through.";
    else if (how === "swim") { S.wet = 1; t = "You go into the lake over your head. The cold knocks the breath out of you. You thrash through the slush, claw over the shore ice and crawl onto the stones, soaked through. You're ashore. The boat stays stuck in the slush."; }
    else if (rnd(S) < clamp(surf * 0.2 - 0.05, 0, 0.45)) { S.wet = Math.max(S.wet, 0.85); t = "You step over the side into the slush, and a wave heaves the ice against you and knocks you down. You get up soaked to the chest and break your way to the stones. You're ashore. The boat stays stuck in the slush."; if (rnd(S) < 0.15 * surf) hurt(S, "fall", 0.1 + rnd(S) ** 2 * 0.4, out, "The next wave drives a slab of ice into your legs, and you go down on the stones."); }
    else if (how === "careful") { S.wet = clamp(S.wet + 0.1, 0, 1); t = `You keep what clothing you can dry, then lower yourself into slush and lake water up to your ${deep}. The cold burns, then goes numb. You break through the shore ice step by step and stumble out onto the stones. You're ashore, with your dry things still dry. The boat stays stuck in the slush.`; }
    else S.wet = Math.max(clamp(S.wet + 0.2, 0, 1), c.stream ? 0.4 : 0.5);
    if (!over) legChill(S, how === "swim" ? 0.4 : S.wet >= 0.85 ? 1 : (how === "careful" ? 0.65 : 0.8) * (c.stream ? 0.75 : 1)); // knocked down costs the most, dry clothes and shallow water the least
    S.dunk = over || how === "swim" || S.wet >= 0.85 ? S.wet : Math.max(S.dunk || 0, how === "careful" ? 0.35 : 0.5);
    out?.push({ type: "landfall", stop: true, text: t });
    const road = roadAt(S, c); if (road && !S.sim) { S.status = "reached"; out?.push({ type: "end", stop: true, text: arrived(S, road) }); }
  }

  // What protects the player here: something built, or a natural roof
  function cover(S) {
    if (afloat(S)) return { wind: 0, rain: 0, ground: 0.4, sun: 0 };
    const a = site(S)?.shelter || { wind: 0, rain: 0, ground: 0, sun: 0 }, b = landmarkAt(S)?.shelter || a;
    return { wind: Math.max(a.wind, b.wind), rain: Math.max(a.rain, b.rain), ground: Math.max(a.ground, b.ground, has(S, "sit_pad") ? 0.35 : 0), sun: Math.max(a.sun, b.sun) };
  }

  // ---- Air, light, snow
  const skyMemo = new Map(), dayMemo = new Map(); // the sky only depends on place and time, so work each moment out once
  function memo(m, key, make) { let v = m.get(key); if (v === undefined) { if (m.size > 6000) m.clear(); m.set(key, (v = make())); } return v; }
  const sky = (S, ms) => { const L = loc(S), t = Math.round(ms / 6e4); return memo(skyMemo, L.id + t, () => ({ sun: Astronomy.sun(t * 6e4, L.lat, L.lon), moon: Astronomy.moon(t * 6e4, L.lat, L.lon) })); };
  function dateMs(S, min = S.min) { return Date.parse(S.w.start + "T00:00Z") - S.w.offset * 36e5 + min * 6e4; }
  function believedAir(S, min, elev) { // in what-if runs: the forecast the player heard, shifted to match what they feel now
    const n = S.belief, t = S.w.told, i = clamp(Math.floor(min / 60), 0, 94), k = clamp(Math.floor(n.min / 60), 0, 94);
    const a = { ...n.air };
    if (t) { a.temp += t.temp[i] - t.temp[k]; a.precip = t.precip[i]; a.wind = Math.max(0.5, a.wind + (t.wind[i] - t.wind[k])); }
    a.kind = a.precip < 0.05 ? "none" : a.temp <= 0.8 ? "snow" : a.temp < 2 ? "sleet" : "rain";
    return a;
  }
  function env(S, min = S.min) {
    const L = loc(S), c = cellAt(S), cv = R.COVER[c.cover];
    const a = S.sim ? believedAir(S, min, c.elev) : Weather.at(S.w, min, c.elev, L.baseElev);
    if (L.blows && a.temp < 1 && a.wind * cv.wind > 9 && (a.kind === "snow" || (S.snow > 0.05 && a.temp < -1))) { a.blown = true; a.vis = Math.max(60, Math.min(a.vis, 9000 * Math.exp((-a.wind * cv.wind) / 4) * (a.kind === "snow" ? 1 : 6))); } // wind-driven snow, which the weather data leaves out. Tuning
    const { sun, moon } = sky(S, dateMs(S, min));
    let light = sun.alt >= 6 ? 1 : sun.alt >= 0 ? 0.8 + (0.2 * sun.alt) / 6 : sun.alt >= -6 ? 0.25 + (0.55 * (sun.alt + 6)) / 6 : 0;
    if (light) light *= (1 - 0.25 * (a.cloud / 100)) * cv.light;
    else light = 0.03 + Math.max(0, Math.sin(moon.alt * DEG)) * moon.illum * 0.3 * (1 - 0.8 * (a.cloud / 100)) * (0.4 + 0.6 * cv.light);
    if (a.vis < 1000) light *= 0.7 + (0.3 * a.vis) / 1000;
    const phase = sun.alt >= -0.833 ? "day" : sun.alt >= -6 ? "twilight" : "night";
    return { ...a, cv, elev: c.elev, light: clamp(light, 0.02, 1), phase, sunAlt: sun.alt, sunAz: sun.az, moonUp: moon.alt > 0, moonIllum: moon.illum, moonAlt: moon.alt,
      ground: S.snow * cv.snow * (1 + clamp((c.elev - L.baseElev) / 600, -0.8, 1.2)) };
  }
  const daylight = (S, dayN) => { const L = loc(S), d = new Date(Date.parse(S.w.start + "T00:00Z") + dayN * 864e5).toISOString().slice(0, 10); return memo(dayMemo, L.id + d + S.w.offset, () => Astronomy.day(L.lat, L.lon, d, S.w.offset)); };
  // Can the player tell north from south right now?
  const oriented = (S, e = env(S)) => has(S, "compass") || (e.phase === "day" && e.cloud < 70) || (e.phase === "night" && e.cloud < 40);

  // ---- Things carried
  const has = (S, id) => S.items.some((i) => i.id === id && i.qty > 0);
  const best = (S, prop) => S.items.reduce((m, i) => Math.max(m, i.qty > 0 ? num(R.ITEMS[i.id]?.[prop], 0) : 0), 0);
  const holds = (S) => S.items.reduce((m, i) => m + (R.ITEMS[i.id]?.holds || 0) * i.qty, 0) + (S.items.some((i) => i.use === "container") ? 0.4 : 0);
  const canBoil = (S) => S.items.some((i) => i.qty > 0 && R.ITEMS[i.id]?.boil);
  // The best thing to light a fire with. Matches run out, so anything else comes first
  const flame = (S) => S.items.filter((i) => i.qty > 0 && R.ITEMS[i.id]?.ignite && !R.ITEMS[i.id].uses).sort((a, b) => (a.id === "matches") - (b.id === "matches") || R.ITEMS[b.id].ignite - R.ITEMS[a.id].ignite)[0] || S.items.find((i) => i.qty > 0 && R.ITEMS[i.id]?.ignite);
  const matches = (S) => S.items.find((i) => i.id === "matches")?.qty || 0;
  function strike(S, out) { if (!spend(S, "matches")) return; const n = matches(S); out.push({ type: "match", text: n ? `That used 1 match. You have ${n} left.` : "That was your last match." }); }
  // A fire that was laid here but didn't light. For a few hours the next try needs only another match
  const laid = (S) => (S.laid && S.laid.at === siteKey(S) && S.min - S.laid.min < 180 ? S.laid : null);
  function spend(S, id, n = 1) { const i = S.items.find((x) => x.id === id && x.qty > 0); if (!i) return false; i.qty -= n; if (i.qty <= 0) S.items = S.items.filter((x) => x !== i); return true; }

  // ---- Condition
  function scores(S) {
    const b = S.body, worst = b.injuries.reduce((m, w) => Math.max(m, w.sev * (w.treated ? 0.75 : 1)), 0);
    const s = {
      core: R.score("core", b.core), water: R.score("water", (b.water / b.mass) * 100), energy: R.score("energy", b.kcal),
      fatigue: R.score("fatigue", b.fatigue), sleep: R.score("sleep", Math.max(0, b.sleepDebt - 4)), // up to 4 h owed is just an ordinary evening
      injury: Math.min(R.score("injury", worst), R.score("blood", b.blood)),
    };
    // Thinking: colder than 35 °C, over 2% dry [ACSM], and over 17 h awake [SLEEP] all hurt it. How they add up is tuning.
    s.mind = clamp(100 - Math.max(0, 36 - b.core) * 12 - Math.max(0, b.core - 38.5) * 18 - Math.max(0, (b.water / b.mass) * 100 - 2) * 7
      - Math.max(0, b.awake / 60 - 17) * 1.6 - Math.max(0, b.fatigue - 60) * 0.4 - worst * 15 - b.kcal / 900, 0, 100);
    const body = [s.core, s.water, s.energy, s.fatigue, s.sleep, s.injury];
    const low = Math.min(...body);
    s.health = clamp(low - 4 * Math.max(0, body.filter((x) => x < 50).length - 1), 0, 100);
    return s;
  }
  // Every injury has a cause the player can see. how: what just happened, told with the injury and remembered with it
  function hurt(S, type, sev, out, how) {
    const names = { cut: "a cut on your hand", fall: pick(S, ["a wrenched knee", "a twisted ankle", "bruised ribs", "a badly bruised hip"]), burn: "a burn on your fingers", strain: "a pulled back muscle", cold_hands: "numb, frost-nipped fingers" };
    const w = { type, name: names[type] || "an injury", sev: clamp(sev, 0.05, 1), bleed: type === "cut" ? sev * 1.2 : type === "fall" && sev > 0.5 ? sev : 0, treated: false, how, min: S.min };
    S.body.injuries.push(w);
    out?.push({ type: "injury", text: `${how} You have ${w.name}${sev > 0.55 ? ", and it's bad" : sev < 0.25 ? ", but it's minor" : ""}.` });
  }
  // What went wrong, from what they were doing and the conditions right then
  function cause(S, type, effect, slope = 0, swept = false) {
    const e = env(S);
    if (swept) return "The current throws you against a rock.";
    if (type === "cold_hands" && afloat(S)) return "With your bare hands wet and out in the freezing wind, you lose the feeling in your fingers.";
    if (type === "cold_hands") return "Working bare-handed in the freezing air, you lose the feeling in your fingers.";
    if (type === "burn") return effect === "fire" ? "A flame catches your fingers as you work at the fire." : "You reach too close to the fire.";
    if (type === "strain" && effect === "row") return "An oar catches in a wave and wrenches you around.";
    if (type === "strain") return effect === "move" ? "You lurch to catch your balance, and something pulls in your back." : "You heave at a heavy load, and something pulls in your back.";
    if (type === "cut") return effect === "forage" ? "You reach into the brush, and a broken stem slices your hand." : effect === "gather_wood" ? "A branch snaps, and the sharp end rakes across your hand." : "Your hand slips as you work, and a sharp edge slices it.";
    if (afloat(S)) return "The boat pitches on a wave and throws you across the seat.";
    if (e.light < 0.2) return "In the dark you don't see the drop in the ground, and you fall hard.";
    if (Math.abs(slope) > 0.25) return "The steep ground slides out from under you, and you fall hard.";
    if (e.ground > 0.1) return "Your foot breaks through the snow into a gap underneath, and you fall hard.";
    if (e.kind !== "none") return "Your boot skids on the wet ground, and you fall hard.";
    return S.body.fatigue > 60 ? "You're worn out. You catch your toe on a root and fall hard." : "You catch your foot on a hidden root and fall hard.";
  }
  // Whether this action could really cause this injury here. The referee names the risks, and some don't fit
  const RISKY = { cut: ["shelter", "insulate_ground", "gather_wood", "fire", "craft", "trap", "signal", "forage", "other"], fall: ["move", "scout", "gather_wood", "collect_water", "forage", "shelter", "signal", "trap", "other"],
    strain: ["row", "move", "gather_wood", "shelter", "insulate_ground", "signal", "other"], burn: ["fire", "feed_fire", "melt_snow", "treat_water", "dry_clothes", "other"],
    cold_hands: ["row", "bail", "shelter", "insulate_ground", "insulate_clothes", "gather_wood", "fire", "collect_water", "melt_snow", "forage", "trap", "signal", "craft", "other"] };
  function couldHappen(S, type, effect) {
    if (type === "smoke") return effect === "fire" || site(S)?.fire > 0;
    if (type === "soaking") return nearStream(S) || env(S).kind !== "none" || env(S).ground > 0.03;
    if (!RISKY[type]?.includes(effect)) return false;
    if (type === "burn") return effect === "fire" || site(S)?.fire > 0;
    if (type === "cold_hands") { const e = env(S); return Weather.feels(e.temp, e.wind * e.cv.wind) < -4; }
    return true;
  }
  const mobility = (S) => clamp(1 - S.body.injuries.reduce((m, w) => Math.max(m, w.type === "fall" || w.type === "strain" ? w.sev * (w.treated ? 0.6 : 0.95) : 0), 0), 0.12, 1);

  // ---- Heat. A one-compartment body: heat made, minus heat lost through clothing, breath, ground and wet cloth.
  // Clothing in clo (1 clo = 0.155 m²K/W). Shivering up to about 5 times resting [WMS-C]. Most coefficients are tuning.
  // Creeks here run off mountains, so they're cold all year, and colder still with snow on the ground
  const waterTemp = (e) => clamp(2 + 0.5 * e.temp, 0.5, e.ground > 0.03 ? 4 : 14);
  function heat(S, e, mets, h, o) {
    const b = S.body, k = b.mass / 70, REST = 81 * k, AREA = 1.8 * k ** 0.6;
    const cv = o.still ? cover(S) : { wind: 0, rain: 0, ground: 0, sun: 0 }, st = o.still ? site(S) : null;
    const wind = e.wind * 0.55 * e.cv.wind * (1 - cv.wind), shell = S.shell;
    let clo = S.clo * (o.still ? 1 : 0.82) + best(S, "clo") * (o.still ? 1 : 0.4) + S.stuffed * 0.5;
    clo = clo * (1 - 0.65 * S.wet) * (1 - clamp(0.045 * wind * (1 - shell), 0, 0.5));
    const air = 0.62 / (1 + 0.9 * Math.sqrt(wind)), tEnv = e.temp + cv.wind * cv.rain * 5;
    const solar = e.sun * 0.35 * e.cv.light * (1 - cv.sun), fire = st && st.fire > 0 ? 230 * st.fire : coals(S, st) ? 14 : 0;
    const bath = R.WATER[o.water], out = 1 - (bath?.part || 0), chill = bath ? AREA * R.WATER.loss * bath.part * (33 - waterTemp(e)) : 0;
    const dry = (out * AREA * (33 - tEnv)) / (0.155 * (clo + air)), wetLoss = out * S.wet * 75 * (1 + 0.12 * wind);
    const groundLoss = o.still ? (o.lying ? 1.7 : 0.8) * (33 - clamp(e.temp, -4, 14)) * (1 - cv.ground) : 0;
    const made = REST * mets, net = made * 0.92 + out * (solar + fire) - dry - wetLoss - out * groundLoss - chill;
    const gust = e.wind * e.cv.wind * (1 - cv.wind), colder = e.temp < 10 ? Math.max(0, e.temp - Weather.feels(e.temp, gust)) * out * (1 - 0.5 * shell) * (1 + S.wet) * (fire > 40 ? 0.4 : 1) : 0;
    // S.dunk: how much of the wet is lake or creek water. Until it dries, walking can't bring them back to fully warm in cold air; a fire can
    const soaked = bath ? 0 : R.SOAKED * Math.min(S.dunk || 0, S.wet) * clamp((10 - e.temp) / 10, 0, 1) * (fire > 40 ? 0.25 : 1);
    const sag = Math.min(R.WINDCHILL.most, R.WINDCHILL.sag * colder), bite = R.WINDCHILL.rate * colder * clamp((b.core - (37 - sag * R.WINDCHILL.deep)) / 0.3, 0, 1);
    let sweat = 0, shiver = 0, stored = 0;
    if (net >= 0) {
      const need = ((37 - sag - soaked - b.core) * 67.5 * k) / h, warm = need > 0 ? Math.min(need, net, 130) : Math.max(need, -bite * 2); // in a cold wind, even hard work can't keep them fully warm
      let rest = net - Math.max(0, warm);
      rest -= Math.min(rest, Math.max(0, 0.8 * dry) + 45); // open a zipper, take off a hat
      const evap = Math.min(rest, 620 * (1 - 0.45 * clamp((e.rh - 40) / 60, 0, 1)) * (b.water / b.mass > 0.04 ? 0.7 : 1));
      sweat = evap / 680; // L per hour
      stored = warm + rest - evap;
    } else {
      let short = -net - 0.25 * Math.max(0, dry); // skin blood flow shuts down first
      if (short > 0) {
        const cap = REST * 3.8 * (b.core > 35 ? 1 : b.core > 32 ? 0.65 : b.core > 30 ? 0.2 : 0) * clamp(1 - b.kcal / 11000, 0.35, 1) * (1 - b.fatigue * 0.004) * (o.sleep ? 0.6 : 1);
        shiver = Math.min(short, cap);
        short -= shiver;
        stored = -short - 0.15 * Math.max(0, shiver - 65);
      }
      stored -= bite;
    }
    b.core += ((stored - chill * (bath?.legs || 0) * (b.core > 35 ? 1 : 0.3)) * h) / (67.5 * k);
    // Getting wet and drying out
    const hit = e.precip * e.cv.rain * (1 - cv.rain) * (1 - 0.8 * Math.max(shell, best(S, "rain"))) * (e.kind === "snow" ? 0.12 : 0.3);
    const brush = !o.still && e.ground > 0.05 ? 0.05 * (1 - 0.6 * shell) : 0;
    const drying = (0.03 + 0.05 * (1 - e.rh / 100) + 0.008 * wind + (fire ? 0.3 * st.fire : 0) + (made > 200 ? 0.03 : 0)) * (hit > 0.05 ? 0.4 : 1) * (e.temp < 0 && !fire ? 0.5 : 1);
    S.wet = bath ? Math.max(S.wet, bath.wet) : clamp(S.wet + (hit + brush + sweat * 0.35 - drying) * h, 0, 1);
    S.dunk = bath ? Math.max(S.dunk || 0, bath.wet) : Math.min(S.dunk || 0, S.wet);
    return { sweat, shiver: shiver / REST, net, warmEnough: net > -40 * k, lost: { wet: wetLoss + dry * 0.5 * S.wet, ground: groundLoss * out, wind: dry * clamp(0.13 * wind, 0, 0.6) + bite * 2, air: dry * (1 - clamp(0.13 * wind, 0, 0.6)) * 0.45 } };
  }

  // Tells a chilled player what changed and what is taking their heat: facts they could feel, with no advice
  const DRAINS = { wet: "Your wet clothes are drawing the heat out of you.", ground: "The ground is pulling the heat out of you.", wind: "The wind cuts straight through your clothes.", air: "The air is colder than your clothes can hold off." };
  function whyCold(S, t, before) {
    const top = Object.entries(t.lost).filter(([k]) => k !== "ground" || !afloat(S)).sort((a, b) => b[1] - a[1]), st = site(S), say = [before - S.body.core > 0.15 ? "You're colder than when you settled in." : "You're badly chilled."];
    for (const [k, v] of top.slice(0, 2)) if (v > top[0][1] * 0.5) say.push(DRAINS[k]);
    if (st && !(st.fire > 0) && st.coals !== undefined) say.push(coals(S) ? "The fire has died down to coals." : "The fire is out.");
    return say.join(" ");
  }

  // How long wood lasts. A bigger fire burns it faster; rain, which isn't counted here, faster still
  const burnMins = (st, wood) => Math.max(5, Math.round(wood / R.burnRate(st.fire || R.FIRES.medium.heat) / 5) * 5),
    pileMins = (st) => burnMins({ fire: st.fire > 0.2 ? st.fire : 0 }, st.wood), // the pile, burned as the fire is now, or as a medium fire
    fireSize = (st) => (st.fire <= 0.2 ? "banked" : st.fire <= 0.5 ? "small" : st.fire < 0.85 ? "medium" : "big"), 
    span = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);

  // Minutes the coals of a dead fire will stay hot, or 0. While they do, it can be brought back without a match
  function coals(S, st = site(S)) { return st && !(st.fire > 0) && st.coals > S.min ? st.coals - S.min : 0; }
  // Sets how big the fire is and loads it from the pile. Wood it no longer needs goes back on the pile
  function tend(st, size) { const F = R.FIRES[size]; st.fire = F.heat; const u = clamp(F.hold - st.fuel, -st.fuel, st.wood); st.fuel += u; st.wood -= u; st.coals = 0; }

  // One 10-minute (or shorter) slice of time
  function tick(S, mins, a, out) {
    if (afloat(S) && S.boat.over) a = { ...a, water: "in_it", mets: Math.min(a.mets, 3) };
    const h = mins / 60, b = S.body, e = env(S), t = heat(S, e, a.mets, h, a);
    b.kcal += (a.mets + t.shiver) * b.mass * h; // 1 MET is about 1 kcal per kg per hour
    b.water += (0.095 * (a.mets > 2 ? 1.25 : 1) + t.sweat + (b.sick ? 0.12 : 0)) * h; // about 2-3 L a day at rest [ARMY]
    const work = Math.max(0, a.mets - 2);
    if (a.sleep) {
      const q = clamp((t.warmEnough ? 1 : 0.45) * (0.7 + 0.3 * cover(S).ground) * (1 - 0.4 * S.wet), 0.2, 1);
      b.sleepDebt = Math.max(0, b.sleepDebt - q * h); b.fatigue = Math.max(0, b.fatigue - 11 * q * h); b.awake = Math.max(0, b.awake - 150 * q * h);
    } else {
      b.sleepDebt += h / 3; b.awake += mins;
      const rest = a.still && a.mets < 1.7 ? -7 * (1 - 0.5 * S.wet) : 0;
      b.fatigue = clamp(b.fatigue + (work ** 1.1 * 2.6 * (a.strain || 1) + 0.8 + t.shiver * 1.6 + rest) * h, 0, 100);
    }
    for (const w of b.injuries) {
      if (w.bleed > 0) { b.blood += w.bleed * h * 4; w.bleed = Math.max(0, w.bleed - (w.treated ? 6 : 0.5) * h); }
      if (!a.still && (w.type === "fall" || w.type === "strain")) w.sev = clamp(w.sev + (w.treated ? 0.0015 : 0.005) * h * a.mets, 0, 0.95);
      else w.sev = Math.max(0.05, w.sev - 0.004 * h);
    }
    if (b.sickAt && S.min >= b.sickAt && !b.sick) { b.sick = true; out?.push({ type: "sick", text: "Your stomach cramps hard. The untreated water has caught up with you." }); }
    if (e.kind === "snow" && !S.sim) S.snow += (e.precip * 0.01) * h; // about 1 cm of snow per mm of water
    else if (e.temp > 2 && !S.sim) S.snow = Math.max(0, S.snow - (0.0006 * (e.temp - 2) + 0.0008 * e.precip) * h);
    // Frost-nip: NWS puts exposed-skin frostbite within 30 minutes near a wind chill of -28 °C. Not under water, which is never cold enough to freeze skin
    if (a.water !== "in_it" && Weather.feels(e.temp, e.wind * e.cv.wind * (a.still ? 1 - cover(S).wind : 1)) < -27 && rnd(S) < 0.12 * h && !b.injuries.some((w) => w.type === "cold_hands")) hurt(S, "cold_hands", 0.3, out, "The wind is so bitterly cold that your fingers go white and numb.");
    for (const k in S.sites) {
      const s = S.sites[k];
      if (s.fire > 0) {
        s.fuel -= mins * R.burnRate(s.fire);
        const open = k === siteKey(S) ? Math.max(cover(S).rain, 0) : s.shelter.rain;
        if (e.precip > 1 && e.kind !== "snow") s.fuel -= mins * e.precip * 0.11 * (0.3 + s.fire) * (1 - open);
        const here = k === siteKey(S);
        if (here && !a.sleep && !a.away && !a.letBurn && s.fuel < 25 && s.wood > 0) { const u = Math.min(s.wood, 45); s.fuel += u; s.wood -= u; } // anyone awake beside a fire keeps it going
        if (s.fuel <= 0) { s.coals = S.min + mins + R.FIRES[fireSize(s)].coals; s.fuel = 0; s.fire = 0; if (here) out?.push({ type: "fire_out", text: `The fire died down to coals${a.sleep ? " while you slept" : ""}. ${s.wood > 5 ? `You still have wood for about ${span(pileMins(s))}.` : "The wood is gone."} The coals should stay hot for about ${span(s.coals - S.min - mins)}.` }); }
      } else if (s.coals) {
        if (e.precip > 1 && e.kind !== "snow") s.coals -= mins * e.precip * 0.4 * (1 - (k === siteKey(S) ? cover(S).rain : s.shelter.rain));
        if (s.coals <= S.min + mins) { s.coals = 0; if (k === siteKey(S)) out?.push({ type: "coals_out", text: "The last of the coals have gone cold." }); }
      }
      if (s.signal > 0 && e.kind === "snow") s.signal = Math.max(0, s.signal - 0.02 * e.precip * h);
    }
    S.shiver = t.shiver; S.coreLow = Math.min(S.coreLow ?? 37, b.core); S.coreHigh = Math.max(S.coreHigh ?? 37, b.core);
    S.min += mins;
    if (afloat(S)) sail(S, mins, a, e, out);
    return { e, t };
  }

  // ---- Being looked for
  function planSearch(S) {
    if (loc(S).homeSites) return { alarm: null, passes: [], next: 0, window: null, last: { ...S.pos } }; // nobody can get out to look: every road is buried
    const p = [], who = S.origin.who, s = S.startMin;
    const alarm = { partner: s + 150 + rnd(S) * 120, tonight: s + 420 + rnd(S) * 240, two_days: s + 1980 + rnd(S) * 420, nobody: rnd(S) < 0.3 ? s + 2600 + rnd(S) * 700 : Infinity }[who];
    for (let d = 0; d <= 4; d++) {
      const l = daylight(S, d);
      if (l.sunrise === null) continue;
      const from = d * 1440 + l.sunrise + 45, to = d * 1440 + l.sunset - 20;
      for (let t = from + rnd(S) * 80; t < to; t += 95 + rnd(S) * 110) if (t > alarm + 60) p.push({ t: Math.round(t), kind: rnd(S) < 0.42 ? "air" : "ground" });
    }
    const a = rnd(S) * 6.283, d = 300 + rnd(S) * 700;
    return { alarm: Number.isFinite(alarm) ? Math.round(alarm) : null, passes: p.filter((q) => q.t < S.endMin), next: 0, window: null, last: S.boat ? { x: nearestLand(S).x, y: nearestLand(S).y } : { x: S.pos.x + Math.cos(a) * d, y: S.pos.y + Math.sin(a) * d } };
  }
  const passive = (S, e) => { // how easy the player is to spot without doing anything
    const st = site(S), smoke = st && st.fire > 0 ? (e.wind < 7 ? 0.3 : 0.12) * (0.25 + 1.07 * st.fire) : 0;
    return { see: clamp((st?.signal || 0) * 0.75 + smoke + e.cv.open * 0.16 + (S.origin.bright ? 0.05 : 0) + best(S, "signal") * 0.2, 0, 0.95), hear: smoke };
  };
  function search(S, out) {
    const q = S.search, e = env(S);
    if (q.window && S.min > q.window.until) q.window = null;
    while (q.next < q.passes.length && q.passes[q.next].t <= S.min) {
      const p = q.passes[q.next++], d = dist(S.pos, q.last), v = passive(S, e);
      if (p.kind === "air") {
        if (e.vis < 2500 || e.gust > 15 || (e.precip > 1.2)) continue; // grounded
        if (d > 7000) continue;
        out.push({ type: "searchers", stop: true, text: S.boat ? "Somewhere above the snow, you hear a helicopter." : "Somewhere above the trees, you hear a helicopter." });
        q.window = { kind: "air", until: S.min + 20 };
        if (rnd(S) < Math.exp(-d / 3800) * (0.03 + 0.6 * v.see)) return found(S, out, "A helicopter crew spots you.");
      } else {
        if (d > 3500 || (afloat(S) && nearestLand(S).d > 400)) continue; // teams on foot search the shore
        if (rnd(S) < 0.55) { out.push({ type: "searchers", stop: true, text: "Very faintly, you think you hear a shout or a whistle." }); q.window = { kind: "ground", until: S.min + 25 }; }
        if (rnd(S) < Math.exp(-d / 1500) * (0.05 + 0.3 * v.see + 0.4 * v.hear)) return found(S, out, S.boat ? "A search team walks out of the blowing snow and calls your name." : "A search team walks out of the trees and calls your name.");
      }
    }
  }
  function found(S, out, text) { S.status = "rescued"; out.push({ type: "end", stop: true, text }); }

  // ---- What the player has seen, and where they think they are
  // What shows on the map from one spot: at is where they are, felt is where they think they are
  function reveal(S, e, boost, at, felt) {
    const L = loc(S), me = cellAt(S, at), rise = me.elev - neighbors(S, me.r, me.c).reduce((m, n) => m + n.elev, 0) / 8;
    let far = Math.min(e.vis, 6000) * e.light * e.cv.see * boost * clamp(0.5 + rise / 60, 0.25, 1.6);
    far = clamp(far, 120, 6000);
    const reach = Math.ceil(far / L.cell), off = { r: Math.round((felt.y - at.y) / L.cell), c: Math.round((felt.x - at.x) / L.cell) };
    for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) {
      const r = me.r + dr, c = me.c + dc, d = Math.hypot(dr, dc) * L.cell;
      if (r < 0 || c < 0 || r >= L.n || c >= L.n || d > far) continue;
      if (d > L.cell * 1.5) { // a ridge between hides what's behind it
        let hidden = false;
        for (let s = 1, n = Math.ceil(d / L.cell); s < n; s++) {
          const e1 = L.elev[Math.round(me.r + (dr * s) / n) * L.n + Math.round(me.c + (dc * s) / n)];
          if (e1 > me.elev + 8 + ((L.elev[r * L.n + c] - me.elev) * s) / n) { hidden = true; break; }
        }
        if (hidden) continue;
      }
      S.seenTrue[r + "," + c] = 1;
      const br = r + off.r, bc = c + off.c;
      if (br >= 0 && bc >= 0 && br < L.n && bc < L.n) S.seen[br + "," + bc] = r * L.n + c;
    }
  }
  // Fills in the map along the way they came, not only where each step ended
  function revealWay(S, e, way, felt) {
    const L = loc(S), len = (w) => w.slice(1).reduce((m, p, i) => m + dist(w[i], p), 0), n = Math.ceil(Math.max(len(way), len(felt)) / 10);
    const along = (w, f) => { let d = len(w) * f; for (let i = 1; i < w.length; i++) { const s = dist(w[i - 1], w[i]); if (d <= s && s > 0) return { x: w[i - 1].x + ((w[i].x - w[i - 1].x) * d) / s, y: w[i - 1].y + ((w[i].y - w[i - 1].y) * d) / s }; d -= s; } return w.at(-1); };
    const spots = Array.from({ length: n + 1 }, (_, i) => [along(way, n ? i / n : 1), along(felt, n ? i / n : 1)]);
    spots.forEach(([p, b], i) => { if (i % 15 === 0) reveal(S, e, 1, p, b); });
    for (const [p, b] of spots) { const c = cellAt(S, p), k = cellAt(S, b); S.seenTrue[c.r + "," + c.c] = 1; S.seen[k.r + "," + k.c] ??= c.r * L.n + c.c; } // so the line they drew never crosses blank map
  }
  function lookAround(S, e, out, boost = 1) {
    const L = loc(S); reveal(S, e, boost, S.pos, S.believed);
    for (const l of L.landmarks) {
      const p = center(S, l.r, l.c), d = dist(S.pos, p);
      if (d > Math.max(130, Math.min(l.seen * (l.falls || l.lit ? 1 : clamp(e.light * 1.3, 0.2, 1)) * boost, l.falls ? 600 : e.vis))) continue;
      if (!S.found[l.id] || S.found[l.id].told) {
        S.found[l.id] = { x: p.x + S.believed.x - S.pos.x, y: p.y + S.believed.y - S.pos.y };
        out?.push({ type: "landmark", stop: true, id: l.id, text: `You notice ${l.name}. ${l.note}` });
      } else if (d < 200 && S.err > 150) { // somewhere familiar: now they know where they are relative to it
        S.believed = { x: S.found[l.id].x + S.pos.x - p.x, y: S.found[l.id].y + S.pos.y - p.y };
        S.err = 80;
        out?.push({ type: "fix", text: `You recognize ${l.name}. You know where you are again.` });
      }
    }
  }

  // Choose the next square along a trail: keep going the way you were, or pick a way that fits what was asked
  function nextOnTrack(S, a, i, from) {
    const L = loc(S), o = trackWays(S, i, from).filter((x) => !a.been?.has(x.to)); if (!o.length) return null;
    const here = [i % L.n, Math.floor(i / L.n)], turn = (x, deg, far) => { const p = far ? x.end : x.to, b = (Math.atan2((p % L.n) - here[0], -(Math.floor(p / L.n) - here[1])) / DEG + 360) % 360; return Math.abs(((b - deg + 540) % 360) - 180); };
    const big = (x) => R.TRACK[x.kind].rank * 12, first = from < 0;
    const cost = a.target in R.COMPASS ? (x) => turn(x, R.COMPASS[a.target], true) - big(x) : first && a.direction !== "trail" ? (x) => (a.direction === "trail_down" ? 1 : -1) * x.elev - big(x) / 10 : (x) => turn(x, S.heading) - big(x);
    return o.reduce((m, x) => (cost(x) < cost(m) ? x : m));
  }

  function walk(S, a, mins, e, out) {
    const L = loc(S), c = cellAt(S), nb = neighbors(S, c.r, c.c);
    let ang = null, follow = false, target = null; // ang: compass degrees
    const toward = (p) => (Math.atan2(p.x - S.pos.x, -(p.y - S.pos.y)) / DEG + 360) % 360;
    const D = a.direction;
    if (D in R.COMPASS) ang = R.COMPASS[D];
    else if (D === "downhill" || D === "downstream" || D === "upstream") {
      follow = true;
      if (D === "upstream") target = nb.filter((n) => L.down[n.i] === c.i).sort((x, y) => y.stream - x.stream)[0];
      else if (D === "downstream" && !c.stream) target = nb.filter((n) => n.stream).sort((x, y) => x.elev - y.elev)[0];
      if (!target && D !== "upstream" && L.down[c.i] >= 0) target = { r: Math.floor(L.down[c.i] / L.n), c: L.down[c.i] % L.n };
      if (!target) return { blocked: D === "upstream" ? "The water splits into seeps and disappears under the ground." : "The ground is too confusing here to follow." };
      ang = toward(center(S, target.r, target.c));
    } else if (D.startsWith("trail")) {
      if (!trackAt(S, c)) return { blocked: "You don't see a trail or a road here to follow." };
      follow = true; a.been ??= new Set([c.i]);
      if (S.sim) ang = S.heading; // judging: they can't know where it goes
      else {
        if (!a.next) { const w = S.along, same = w && w.at === c.i && w.mode === D + a.target; a.next = nextOnTrack(S, a, c.i, same ? w.from : -1); a.at = c.i; }
        if (!a.next) return { blocked: S.boat ? "The track fades out here under the drifts." : "The track fades out here. Beyond it, there's only forest." };
        if (rnd(S) < R.TRACK[a.next.kind].lose * (1.15 - Math.max(e.light, best(S, "light"))) * (1 + e.ground * 1.5) * (mins / 10)) { S.along = null; S.err = clamp(S.err + 60, 0, 4000); return { blocked: "You lose the track and have to cast around for it." }; }
        ang = toward(center(S, Math.floor(a.next.to / L.n), a.next.to % L.n));
      }
    } else if (D === "uphill") { target = nb.slice().sort((x, y) => (y.elev - c.elev) / y.d - (x.elev - c.elev) / x.d)[0]; if (target.elev <= c.elev) return { blocked: "You're already at the top of this rise." }; follow = true; ang = toward(center(S, target.r, target.c)); }
    else if (D === "backtrack") {
      const p = S.path[S.path.length - 2];
      if (!p) return { blocked: "You're back where you started." };
      ang = toward({ x: p[0], y: p[1] }); follow = true;
      if (dist(S.pos, { x: p[0], y: p[1] }) < 60) { S.path.pop(); }
    } else if (D === "to_landmark" && S.found[a.target]) {
      const f = S.found[a.target], home = isHome(S, a.target) && L.landmarks.find((l) => l.id === a.target), at = home && center(S, home.r, home.c);
      if (home && seenHome(S, a.target) && dist(S.pos, at) < Math.max(400, Math.min(home.seen, e.vis))) { follow = true; ang = toward(at); } else { // a light to steer by, or only a memory of where it was
      if (dist(S.believed, f) < 60) return { blocked: "By your reckoning you should be there, but you may be off." , arrived: true };
      ang = (Math.atan2(f.x - S.believed.x, -(f.y - S.believed.y)) / DEG + 360) % 360; }
    } else ang = (S.heading + (rnd(S) - 0.5) * 80 + 360) % 360;

    const intended = ang, know = oriented(S, e), skill = clamp(a.navQ ?? 0, 0, 1);
    if (!follow) { // without a reference, people drift and circle
      const wander = (know ? 7 : e.light > 0.4 && e.vis > 800 ? 24 : 48) * (1 - 0.6 * skill);
      if (a.bias === undefined) a.bias = (rnd(S) - 0.5) * 2 * wander * (know ? 0.6 : 1.6);
      a.bias += (rnd(S) - 0.5) * wander * 0.7;
      ang = (ang + a.bias + 360) % 360;
    }
    const dx = Math.sin(ang * DEG), dy = -Math.cos(ang * DEG);
    const ahead = cellAt(S, { x: S.pos.x + dx * 200, y: S.pos.y + dy * 200 }), slope = (ahead.elev - c.elev) / 250;
    const snowAid = best(S, "snow"), snow = 1 / (1 + e.ground * 1.7 * (1 - snowAid));
    const light = clamp(Math.max(e.light, best(S, "light")) * 1.3, 0.25, 1);
    const pace = { slow: 0.75, normal: 1, fast: 1.25 }[a.pace] || 1;
    const on = D.startsWith("trail") ? R.TRACK[S.sim ? trackAt(S, c) : a.next.kind] : null;
    const speed = 3300 * Math.max(e.cv.speed, on ? on.speed : 0) * snow * Math.exp(-2.6 * Math.abs(slope + 0.03)) * (1 - S.body.fatigue * 0.0045) * light * mobility(S) * pace; // m per hour, tuning
    const go = (speed * mins) / 60;
    let nx = S.pos.x + dx * go, ny = S.pos.y + dy * go; const legs = [];
    if (on && !S.sim) { // go square by square along the track, however far this step reaches
      let left = go, p = S.pos;
      while (left > 0 && a.next) {
        const t = center(S, Math.floor(a.next.to / L.n), a.next.to % L.n), d = dist(p, t);
        if (d > left) { // stops partway to the next square
          p = { x: p.x + ((t.x - p.x) * left) / d, y: p.y + ((t.y - p.y) * left) / d };
          const q = cellAt(S, p).i, to = a.next.to; S.heading = (Math.atan2(t.x - p.x, -(t.y - p.y)) / DEG + 360) % 360;
          if (q !== a.at) { // over the line, or cutting a corner: they're on the track in the next square now
            if (q !== to) p = { x: t.x + clamp(p.x - t.x, -L.cell * 0.45, L.cell * 0.45), y: t.y + clamp(p.y - t.y, -L.cell * 0.45, L.cell * 0.45) };
            (S.tracks ??= {})[to] ??= [Math.round(S.believed.x - S.pos.x), Math.round(S.believed.y - S.pos.y)]; S.along = { at: to, from: a.at, mode: D + a.target }; a.been.add(to); const was = a.at; a.at = to; a.next = nextOnTrack(S, a, to, was);
          }
          legs.push(p); break;
        }
        left -= d; p = t; legs.push(p); a.been.add(a.next.to); S.heading = d > 1 ? ang : S.heading;
        (S.tracks ??= {})[a.next.to] ??= [Math.round(S.believed.x - S.pos.x), Math.round(S.believed.y - S.pos.y)];
        const was = a.at; a.at = a.next.to; S.along = { at: a.at, from: was, mode: D + a.target };
        S.heading = (Math.atan2((a.at % L.n) - (was % L.n), -(Math.floor(a.at / L.n) - Math.floor(was / L.n))) / DEG + 360) % 360;
        if (roadAt(S, cellAt(S, p))) break;
        a.next = nextOnTrack(S, a, a.at, was);
      }
      nx = p.x; ny = p.y;
    }
    const W = L.n * L.cell - 1;
    // Nobody walks out onto the lake: they go along the edge of it, or stop
    if (S.boat && !on) { const dry = (x, y) => [0.34, 0.67, 1].every((k) => !onLake(S, { x: S.pos.x + (x - S.pos.x) * k, y: S.pos.y + (y - S.pos.y) * k })); if (!dry(nx, ny)) { if (Math.abs(dx) > 0.35 && dry(nx, S.pos.y)) ny = S.pos.y; else if (Math.abs(dy) > 0.35 && dry(S.pos.x, ny)) nx = S.pos.x; else return S.sim ? { speed } : { blocked: "You come to the edge of the lake. Gray waves break over the ice, and there's no going farther this way." }; } }
    const slip = () => {
      const mind = scores(S).mind, fall = (0.0014 + Math.max(0, Math.abs(slope) - 0.25) * 0.05) * (1 + 3 * (1 - light)) * (1 + S.body.fatigue / 60) * (1.6 - mind / 160) * pace * (e.kind === "none" ? 1 : 1.3) * (on ? 0.55 : 1) * (mins / 10);
      if (rnd(S) < fall) hurt(S, "fall", 0.1 + rnd(S) ** 2.5 * 0.6, out, cause(S, "fall", "move", slope, a.water === "in_it" && nearStream(S)));
    };
    if (S.sim) { S.simDist = (S.simDist || 0) + go * light; S.simBlind = (S.simBlind || 0) + (mins / 60) * Math.max(0, 1 - 2 * Math.max(e.light, best(S, "light"))); slip(); return { speed }; } // judging: distance and risk count, hidden ground doesn't. In the dark you'd walk past a road or landmark
    if (nx < 0 || ny < 0 || nx > W || ny > W) {
      if (roadAt(S, c)) return { speed };
      return { blocked: S.boat ? "Ahead there are only more white, empty fields. You stop." : "The country ahead only gets wilder: ridge after ridge with no end. You stop." };
    }
    // A fast walker can cross a whole square in one step, so look for a road all along the way
    let road = null; const was = S.pos, bits = Math.ceil(go / 50);
    S.pos = { x: nx, y: ny };
    let from = was;
    for (const leg of legs.length ? legs : [S.pos]) { for (let k = 1; k <= bits && !road; k++) { const p = { x: from.x + ((leg.x - from.x) * k) / bits, y: from.y + ((leg.y - from.y) * k) / bits }; road = roadAt(S, cellAt(S, p)); if (road) S.pos = p; } from = leg; }
    if (!on) S.heading = intended; S.walked += go; (S.fullPath ??= [[...S.path[0]]]).push([Math.round(nx), Math.round(ny)]);
    if (on) S.believed = { x: clamp(S.believed.x + S.pos.x - was.x, 0, W), y: clamp(S.believed.y + S.pos.y - was.y, 0, W) };
    else S.believed = { x: clamp(S.believed.x + Math.sin(intended * DEG) * go * (know || follow ? 1 : 0.95), 0, W), y: clamp(S.believed.y - Math.cos(intended * DEG) * go, 0, W) };
    S.err = clamp(S.err + go * (on ? 0.04 : follow ? 0.1 : know ? 0.12 : 0.35) * (1 - 0.6 * skill), 0, 4000);
    const lp = S.path[S.path.length - 1];
    if (D !== "backtrack" && dist({ x: lp[0], y: lp[1] }, S.pos) > 90) { S.path.push([Math.round(nx), Math.round(ny)]); S.trail.push([Math.round(S.believed.x), Math.round(S.believed.y)]); }
    else if (D === "backtrack") S.trail.push([Math.round(S.believed.x), Math.round(S.believed.y)]);
    // Falls, and creeks to get across
    slip();
    const n = cellAt(S);
    if (n.i !== c.i && n.stream && !c.stream && !follow && rnd(S) < 0.12 * n.stream) { S.wet = clamp(S.wet + 0.18, 0, 1); out.push({ type: "wet", text: "Crossing the creek, you go in over your boots." }); }
    if (road) { S.status = "reached"; out.push({ type: "end", stop: true, text: arrived(S, road) }); }
    if (S.status === "play" && !on) noticeTrack(S, e, 1, out);
    return { speed };
  }

  // Did the player really say how they'd do this job? The referee quotes the words that say so. This checks that the quote is
  // theirs, and that it holds more than the name of the job. asked: they've been asked about it, so a short answer will do.
  const words = (t) => String(t || "").toLowerCase().replace(/['\u2019]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  const NAMING = new Set("a an the i ill im my me it its this that some of to for in on at and then so with using use up do does make makes making build building builds built light lighting start starting get getting create set try trying go going want will can need quick quickly fast now here please just good big best perfect expert carefully fire campfire shelter signal sign trap traps snare water safe drinkable clean treat wound injury bandage navigate way find figure out where am are food forage look craft something".split(" "));
  function described(S, a, said, asked) {
    if (!R.NEEDS_DETAIL.includes(a.effect)) return true;
    if (S.tech[R.EFFECTS[a.effect].tech]?.worked && /\b(same|before|last time|like i did|as usual)\b/i.test(said)) return true; // a method that has worked
    if (a.effect === "fire" && coals(S)) return true; // hot coals only need tinder and wood
    if (a.effect === "fire" && laid(S) && /\b(another|again|same|next|one more|retry|relight|second|third|last)\b/i.test(said)) return true; // the fire they already described is still laid
    const theirs = new Set(words(said)), quote = words(a.method), real = new Set(quote.filter((w) => theirs.has(w) && !NAMING.has(w)));
    return quote.length > 0 && quote.filter((w) => theirs.has(w)).length >= quote.length * 0.75 && real.size >= (asked ? 1 : ["fire", "shelter"].includes(a.effect) ? 3 : 2);
  }

  // ---- Checking a ruling from the referee. Anything odd is limited or dropped; nothing here is trusted.
  function clean(S, a) {
    a = a && typeof a === "object" ? a : {};
    const list = (v) => (Array.isArray(v) ? v : []);
    const effect = !R.EFFECTS[a?.effect] ? "other" : a.effect === "move" && afloat(S) ? "row" : a.effect, E = R.EFFECTS[effect], T = E.tech && R.TECH[E.tech];
    const steps = T ? [...new Set(list(a.done_steps).filter((s) => T.steps[s]))] : [];
    let q = clamp(Math.round(num(a.quality, 1)), 0, 4);
    if (T) q = Math.min(q, Math.round(1 + (3.4 * steps.length) / Object.keys(T.steps).length)); // no top marks without the steps
    const items = [...new Set(list(a.items).filter((i) => S.items.some((x) => x.id === i && x.qty > 0)))];
    return {
      label: String(a.label || effect).slice(0, 80), effect, tech: E.tech || null, steps, quality: q, items,
      missing: list(a.items).filter((i) => i && !S.items.some((x) => x.id === i && x.qty > 0)).slice(0, 3).map(String),
      until: R.UNTIL[a.until] && ["wait", "rest", "sleep", "move", "row", "dry_clothes"].includes(effect) ? a.until : "", untilClock: clockMins(a.until_clock),
      water: ["wading", "in_it"].includes(a.in_water) ? a.in_water : a.effect === "move" && S.boat?.ice ? "wading" : "", // walking off a boat stopped at the ice means wading
      size: R.FIRES[a.fire_size] ? a.fire_size : "",
      minutes: clamp(Math.round(num(a.minutes, 20)), E.min, E.max), mets: clamp(num(a.mets, 2), E.mets[0], E.mets[1]),
      materials: list(a.materials).filter((m) => R.MATERIALS.includes(m)), hazards: [...new Set(list(a.hazards).filter((h) => R.HAZARDS.includes(h)))].slice(0, 2),
      direction: R.DIRECTIONS.includes(a.direction) ? a.direction : "none", target: S.found[a.target] || (String(a.direction).startsWith("trail") && a.target in R.COMPASS) ? a.target : "", pace: ["slow", "normal", "fast"].includes(a.pace) ? a.pace : "normal",
      amount: clamp(num(a.amount, 0), 0, 3), craft: String(a.craft_name || "").replace(/[<>{}]/g, "").slice(0, 40), use: ["container", "tool", "insulation", "signal", "carry", "other"].includes(a.craft_use) ? a.craft_use : "other",
    };
  }
  function available(S, m) {
    const c = cellAt(S), e = env(S), wood = "Ffchwb".includes(c.cover); // on a beach, driftwood
    if (afloat(S)) return m === "stream_water";
    return { dead_wood: wood, live_boughs: "Ffcw".includes(c.cover) || (S.boat && c.cover === "h"), bark: wood, moss_or_needles: wood && c.cover !== "b", fallen_log: wood, snow: e.ground > 0.03, rocks: c.cover === "r" || nearStream(S) || e.ground < 0.05, stream_water: nearStream(S), mud: nearStream(S) && e.ground < 0.05 }[m];
  }

  // "Until..." in the player's own terms. Times are worked out here, so nobody has to guess when the sun comes up
  function clockMins(t) { const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(t || "").trim()); return m ? +m[1] * 60 + +m[2] : null; }
  function untilMins(S, a) { // minutes to wait, or Infinity when it depends on what happens
    const d = Math.floor(S.min / 1440), next = (f) => { for (let k = d; k <= d + 2; k++) { const v = f(k); if (v !== null && v !== undefined && k * 1440 + v > S.min) return k * 1440 + v - S.min; } return Infinity; };
    if (a.until === "daylight") return next((k) => daylight(S, k).sunrise);
    if (a.until === "dark") return next((k) => daylight(S, k).sunset);
    if (a.until === "time" && a.untilClock !== null) return next(() => a.untilClock);
    return a.until === "time" ? a.minutes : Infinity;
  }
  function untilMet(S, a) {
    if (a.until === "dry_sky") return env(S).kind === "none";
    if (a.until === "fire_low") { const st = site(S); return !(st?.fire > 0) || burnMins(st, st.fuel) <= 30; }
    return false;
  }

  // Extra checks on what each kind of action needs. Returns a reason it can't be done, or null.
  function cannot(S, a) {
    const st = site(S), wood = available(S, "dead_wood");
    if (["row", "bail"].includes(a.effect) && !S.boat) return "You have no boat.";
    if (a.effect === "row" && !afloat(S) && !boatHere(S)) return S.boat.left ? "The boat is gone. It blew away across the lake." : "The boat isn't here. You left it on the shore.";
    if (a.effect === "bail" && S.boat.left) return "The boat is gone. The wind took it faster than you could swim.";
    if (a.effect === "bail" && !afloat(S)) return "The boat is up on the shore, and there's nothing to bail.";
    if (afloat(S) && !ABOARD.has(a.effect)) return "You can't do that out here in the boat.";
    if (afloat(S) && S.boat.over && !["row", "bail", "wait", "signal_sound", "other"].includes(a.effect)) return S.boat.left ? "You're swimming in the lake. There's no way to do that." : "You're in the water, holding on to the hull. There's no way to do that.";
    if (a.effect === "bail" && !S.boat.over && S.boat.water < 0.03) return "The boat is about as dry as it's going to get.";
    if (a.until === "daylight" && env(S).phase === "day" && S.min % 1440 < 660) return "It's already light."; // just after dawn they mean this morning, not tomorrow
    if (a.until === "dark" && env(S).phase !== "day") return "It's already dark.";
    if (a.until === "dry_sky" && env(S).kind === "none") return "Nothing is falling right now.";
    if (a.until === "fire_low" && untilMet(S, a)) return st?.fire > 0 ? "The fire is already burning low." : "There's no fire burning here.";
    if (a.effect === "fire" && st?.fire > 0) return "A fire is already burning here.";
    if (a.effect === "fire" && !(wood || st?.wood > 0)) return "There's nothing here to burn.";
    if (a.effect === "gather_wood" && !wood) return "There's no wood within reach here.";
    if (a.effect === "feed_fire" && !(st?.fire > 0) && !coals(S)) return "There's no fire to feed.";
    if (a.effect === "feed_fire" && !(st?.wood > 0) && !wood) return "There's no wood left to burn.";
    if (a.effect === "melt_snow" && !available(S, "snow")) return "There's no snow here to melt.";
    if (["melt_snow", "collect_water"].includes(a.effect) && holds(S) <= 0) return a.effect === "melt_snow" ? "You have nothing to melt snow in." : null;
    if (a.effect === "collect_water" && !nearStream(S)) return "You search, but there's no running water near here.";
    if (a.effect === "treat_water" && S.raw <= 0) return "You have no untreated water to treat.";
    if (a.effect === "treat_water" && !has(S, "purify_tabs") && !(st?.fire > 0.2 && canBoil(S))) return "You have no way to make water safe right now. Boiling needs a fire with real flames and something that can sit in it.";
    if (a.effect === "drink" && S.water + S.raw <= 0 && !nearStream(S) && !available(S, "snow")) return "You have nothing to drink.";
    if (a.effect === "eat" && !S.items.some((i) => R.ITEMS[i.id]?.kcal) && !S.forage) return "You have no food left.";
    if (a.effect === "first_aid" && !S.body.injuries.some((w) => !w.treated)) return "You have no untreated injuries.";
    if (["shelter", "insulate_ground"].includes(a.effect) && !available(S, "live_boughs") && !available(S, "snow") && !available(S, "rocks")) return "There's nothing here to build with.";
    if (a.effect === "insulate_clothes" && !available(S, "moss_or_needles")) return "There's nothing dry enough here to stuff your clothes with.";
    return null;
  }

  const ABOARD = new Set(["row", "bail", "wait", "rest", "sleep", "scout", "navigate", "eat", "drink", "collect_water", "treat_water", "first_aid", "signal", "signal_sound", "craft", "other"]);
  const STILL = new Set(["wait", "rest", "sleep", "eat", "drink", "first_aid", "treat_water", "melt_snow", "dry_clothes", "feed_fire", "signal_sound", "craft", "navigate"]);

  // Run one checked action. Pushes events; returns what happened.
  function act(S, a, out) {
    const res = { label: a.label, effect: a.effect, ok: null, planned: a.minutes, actual: 0, status: "done", quality: a.quality, steps: a.steps, tech: a.tech };
    const no = cannot(S, a);
    if (no) { res.ok = false; res.status = "impossible"; res.note = no; if (!S.sim) tick(S, 5, { mets: 1.6, still: true }, out); res.actual = 5; return res; }
    const E = R.EFFECTS[a.effect], m0 = scores(S);
    if (a.effect === "drink") drink(S, a, out);
    if (a.effect === "eat") eat(S, a, out);
    const settled = ["wait", "rest", "sleep"].includes(a.effect); let need = a.minutes, rough = 0;
    if (a.until) need = Math.max(1, Math.ceil(Math.min(untilMins(S, a), settled ? R.LONGEST : E.max)));
    if (E.work) { // building jobs take the work they take
      const e = env(S), slow = 1 / (clamp(0.45 + e.light * 0.9, 0.45, 1) * (1 - S.body.fatigue * 0.004) * (0.6 + 0.4 * (m0.mind / 100)) * (S.body.injuries.some((w) => ["cut", "burn", "cold_hands"].includes(w.type) && w.sev > 0.25) ? 0.8 : 1));
      need = Math.round(clamp(Math.max(a.minutes, E.work * 0.6) * slow * (0.85 + rnd(S) * 0.4), E.min, E.max * 1.5));
      need = Math.max(5, Math.round(need * (1 - (S.progress[a.effect] && S.progress[a.effect].at === siteKey(S) ? S.progress[a.effect].part : 0))));
      if (a.effect === "fire" && laid(S) && a.quality <= laid(S).quality) need = 5;
    }
    if (["fire", "feed_fire"].includes(a.effect) && coals(S)) need = 10;
    const still = STILL.has(a.effect), sleep = a.effect === "sleep", b0 = Object.fromEntries(Object.entries(m0).map(([k, v]) => [k, R.band(v)])), e0 = env(S);
    const how = { mets: a.mets, still, sleep, lying: sleep || a.effect === "rest", away: a.effect === "move", letBurn: a.until === "fire_low" }, core0 = S.body.core;
    const rowed0 = { ...S.pos };
    const mv = { direction: a.direction === "none" ? "wander" : a.direction, target: a.target, pace: a.pace, water: a.water, navQ: S.navUntil > S.min ? S.navQ : 0 };
    if (a.effect === "row" && !afloat(S)) { // pushing off again
      const L = loc(S), q = neighbors(S, S.boat.r, S.boat.c).filter((n) => L.cover[n.r][n.c] === "o").sort((x, y) => x.d - y.d)[0]; if (q) { S.pos = center(S, q.r, q.c); Object.assign(S.boat, { afloat: true, water: 0.1, over: false, sighted: true }); S.wet = Math.max(clamp(S.wet + 0.15, 0, 1), 0.4); S.dunk = Math.max(S.dunk || 0, 0.4); legChill(S, 0.7); out.push({ type: "launch", text: "You wade back out through the slush, rock the boat loose and scramble in, soaked to the thighs." }); }
    }
    if (a.water === "in_it" && afloat(S) && !S.boat.over && !(S.boat.ice && a.effect === "row")) { // over the side by choice, out on the lake
      Object.assign(S.boat, { over: true, left: true, ice: null, water: 1 }); S.wet = 1;
      out.push({ type: "soak", min: S.min, text: "You go over the side into the lake, up to your neck. The cold knocks the breath out of you and soaks you to the skin. Behind you, the wind carries the empty boat away." });
    }
    while (res.actual < need) {
      const dt = Math.min(STEP, need - res.actual), mark = out.length, way = [{ ...S.pos }], felt = [{ ...S.believed }], n0 = [S.fullPath?.length || 0, S.trail.length];
      let e = env(S);
      if (a.effect === "move") {
        how.mets = clamp(5.3 * ({ slow: 0.8, normal: 1, fast: 1.3 }[a.pace]) + e.ground * 3 * (1 - best(S, "snow")), 3, 9);
        const w = walk(S, mv, dt, e, out);
        if (w.blocked && !res.actual && a.water && nearStream(S)) how.water = a.water;
        if (w.blocked) { res.status = w.arrived ? "done" : "blocked"; res.note = w.blocked; if (!res.actual) { tick(S, 5, how, out); res.actual = 5; } break; }
      }
      how.wade = ""; if (a.effect === "row" && S.boat.ice && !S.boat.over) { // stuck at the ice: anything that heads for land means getting out and wading
        const to = (Math.atan2(S.boat.ice.x - S.pos.x, -(S.boat.ice.y - S.pos.y)) / DEG + 360) % 360, D = mv.direction, turn = D in R.COMPASS ? Math.abs(((R.COMPASS[D] - to + 540) % 360) - 180) : 0;
        if (a.water || (D in R.COMPASS ? turn < 80 : !(D === "to_landmark" && mv.target === loc(S).boat.harbor && !byHarbor(S)))) how.wade = a.water === "in_it" ? "swim" : a.quality >= 3 ? "careful" : "plain";
        if (how.wade && !a.water && !S.sim) { how.wade = ""; tick(S, 5, how, out); res.actual += 5; res.status = "blocked"; res.note = "You pull hard, but the oars only churn slush and the bow knocks against ice. The boat won't go any closer. The beach is about 20 yards away, through the water."; break; } // stepping in is their choice to make
      }
      if (a.effect === "row") { how.row = rowAngle(S, mv, e); how.pace = a.pace; const H = waves(S, e); how.mets = Math.min(10, R.BOAT.mets[a.pace] + 0.5 * Math.min(H, 3) + S.boat.water); how.strain = S.boat.over ? 1 : R.BOAT.strain + R.BOAT.rough * Math.min(H, 3); } // waves and water in the boat make every stroke harder
      if (a.effect === "bail" && !S.boat.over) { how.row = undefined; S.boat.water = Math.max(0, S.boat.water - (has(S, "bailer") ? 0.35 : 0.15) * (dt / 10) * (1 - S.body.fatigue * 0.004)); }
      const out0 = afloat(S), over0 = S.boat?.over;
      if (out0 && over0) { res.water = "in_it"; res.lake = true; } // swimming, or holding on to a swamped hull
      how.water = a.water && !out0 && nearStream(S) ? a.water : ""; // only where there is water to be in
      if (how.wade) { how.water = res.water = how.wade === "swim" ? "in_it" : "shore"; res.lake = true; how.row = undefined; how.mets = 5; how.strain = 1; }
      if (how.water === "in_it") how.mets = Math.min(how.mets, 2.5); // the current does the work, so there's little heat from effort
      if (how.water && !res.water) { const T = waterTemp(e), icy = T < 6 ? "icy" : T < 11 ? "very cold" : "cold"; res.water = how.water; out.push({ type: "soak", text: how.water === "in_it" ? `You're in the water, and it's ${icy}. It takes your breath away and soaks you to the skin.` : `The water is ${icy}. It fills your boots and soaks your legs.` }); }
      const t = tick(S, dt, how, out);
      res.actual += dt; for (const x of out.slice(mark)) x.min ??= S.min;
      const ashore = out0 && !afloat(S), tipped = afloat(S) && S.boat.over && !over0; // a landing or a swamping ends whatever they were doing
      if (S.shiver > 0.8 || S.body.core < 35.8) rough += dt; // shivering hard enough to feel it all night
      if (S.sim) { if (ended(S) || untilMet(S, a) || ashore || tipped) break; continue; }
      if (a.effect === "bail" && !S.boat.over && S.boat.water < 0.03) { res.status = "done"; if (S.status === "play") search(S, out); break; }
      e = env(S);
      if (!S.sim && (a.effect === "move" || out0)) { const pts = (w, k) => (w || []).slice(k).map(([x, y]) => ({ x, y })); revealWay(S, e, [...way, ...pts(S.fullPath, n0[0]), { ...S.pos }], [...felt, ...pts(S.trail, n0[1]), { ...S.believed }]); }
      if (["move", "scout", "row"].includes(a.effect) || out0) lookAround(S, e, out, a.effect === "scout" ? 1.7 : 1);
      if (a.effect === "scout" && S.status === "play") noticeTrack(S, e, 1.5, out);
      if (S.status === "play") search(S, out);
      if (ended(S, out)) { if (S.out) { res.status = "interrupted"; res.why = "passed_out"; } break; }
      // Reasons to stop and let the player think again
      const left = need - res.actual, s = scores(S);
      let why = out.slice(mark).some((x) => x.stop) ? "something_noticed" : out.slice(mark).some((x) => x.type === "injury") ? "injury" : null;
      // Each warning is given once. It comes back only when things get worse, or hours later, so a choice to carry on is respected
      const warned = (S.warned ??= {}), fresh = (k, level) => { const w = warned[k]; if (w && w.level >= level && S.min - w.min < 240) return false; warned[k] = { level, min: S.min }; return true; };
      if (S.body.core > 36.3 && warned.chill) delete warned.chill;
      if (!why && left >= 15) {
        for (const k of ["core", "water", "fatigue", "injury", "mind"]) if (R.band(s[k]) > b0[k] && R.band(s[k]) >= 2 && !(sleep && k !== "core")) { b0[k] = R.band(s[k]); if (!fresh(k, b0[k])) continue; why = k !== "core" || S.body.core > 37 ? "condition_" + k : afloat(S) && S.boat.over ? "cold_swim" : how.water ? "cold_water" : sleep ? "woke_cold" : "got_colder"; break; }
        if (why === "condition_injury") { // say which one, and why it's worse
          const b = S.body, bled = b.injuries.filter((w) => w.bleed > 0).sort((x, y) => y.bleed - x.bleed)[0], w = R.score("blood", b.blood) <= s.injury && bled || b.injuries.slice().sort((x, y) => y.sev - x.sev)[0], it = w.name.replace(/^an? /, "");
          out.push({ type: "worse", text: w === bled ? `You've lost a lot of blood from the ${it}.` : `The ${it} from earlier ${/ribs|fingers/.test(it) ? "are" : "is"} getting worse with all this moving around.` });
        }
        if (!why && !sleep && e.kind !== "none" && e0.kind === "none" && e.precip > 0.3 && a.until !== "dry_sky" && fresh("weather", 1)) why = "weather";
        if (!why && !sleep && e.phase !== "day" && e0.phase === "day" && a.effect !== "rest" && a.until !== "dark") why = "darkness";
        // Asleep and chilled: wakes once, then again only after losing about another 2°F
        if (!why && sleep && S.body.core < 35.6 && t.t.net < 0 && (!warned.chill || S.body.core <= warned.chill.core - 1)) why = "woke_cold";
        if (!why && settled && out.slice(mark).some((x) => x.type === "fire_out") && a.until !== "fire_low") why = "fire_died";
        if (["woke_cold", "got_colder"].includes(why)) { warned.chill = { core: S.body.core }; out.push({ type: "cold", min: S.min, text: whyCold(S, t.t, core0) }); }
        if (!why && sleep && !a.until && e.phase === "day" && e0.phase !== "day" && S.body.sleepDebt < 3) { res.status = "done"; res.note = "You wake to daylight."; break; }
      }
      if (ashore && a.effect === "row") { res.status = "done"; break; }
      if (why) { res.status = left > 0 ? "interrupted" : "done"; res.why = why; if (left > 0) break; }
      if (untilMet(S, a)) { res.note = a.until === "dry_sky" ? "It has stopped falling." : "The fire has burned low."; break; }
    }
    if (S.status !== "play" || S.out) return res;
    if (settled && !S.sim && !res.note && res.actual >= 30) { // a whole night can pass in one turn, so say how it went
      const at = Story.clock(S.min);
      if (sleep) res.note = rough > res.actual / 2 ? `You doze and wake, shivering, until ${at}.` : `You sleep until ${at}.`;
      else if (a.until) res.note = `It's ${at}${rough > res.actual / 2 ? ", and you've been shivering most of that time" : ""}.`;
    }
    if (E.work) {
      const part = res.actual / need, old = S.progress[a.effect]?.at === siteKey(S) ? S.progress[a.effect].part : 0;
      if (res.status === "interrupted" && part < 0.95) { S.progress[a.effect] = { at: siteKey(S), part: clamp(old + (1 - old) * part, 0, 0.95) }; res.ok = null; res.note = `About ${Math.round(100 * S.progress[a.effect].part)}% finished.`; return res; }
      delete S.progress[a.effect];
    }
    outcome(S, a, res, out);
    if (a.effect === "row" && afloat(S) && !S.boat.over && res.actual >= 10 && !S.sim) { // how much of the pulling got them anywhere, which a rower can feel
      const x = S.heading * DEG, made = ((S.pos.x - rowed0.x) * Math.sin(x) - (S.pos.y - rowed0.y) * Math.cos(x)) / (res.actual / 60);
      if (made < R.BOAT.speed * 0.35) res.note = `${made < 150 ? "You pull hard, but the wind takes back every yard." : "You pull hard into the wind, but gain ground very slowly."} ${res.note || ""}`.trim();
    }
    if (["other", "signal", "scout", "navigate"].includes(a.effect) && a.items.includes("matches")) strike(S, out); // struck for light, warmth or to be seen
    const base = { cut: 0.05, fall: 0.05, burn: 0.04, smoke: 0.08, soaking: 0.12, strain: 0.04, cold_hands: 0.05 };
    const under = res.water === "in_it" || (afloat(S) && S.boat.over); // with hands and body under water, nothing from the air, tools or footing can hurt them. A creek can still throw them on the rocks
    for (const h of a.hazards) if (!(under && (h !== "fall" || res.lake || afloat(S))) && couldHappen(S, h, a.effect) && rnd(S) < base[h] * (1.5 - a.quality * 0.2) * (1.6 - scores(S).mind / 160)) {
      if (h === "soaking") { S.wet = clamp(S.wet + 0.35, 0, 1); out.push({ type: "wet", text: nearStream(S) ? "You lose your footing at the water's edge and end up soaked." : "Kneeling and crawling in the wet, you soak through your clothes." }); }
      else if (h === "smoke") out.push({ type: "smoke", text: "Smoke stings your eyes and sets you coughing." });
      else hurt(S, h, 0.1 + rnd(S) ** 2 * 0.45, out, cause(S, h, a.effect, 0, under));
    }
    return res;
  }

  function drink(S, a, out) {
    let want = a.amount || 0.4;
    want = Math.min(want, 0.35 * Math.max(1, a.minutes / 10) + 0.35);
    const safe = Math.min(want, S.water); S.water -= safe;
    let raw = Math.min(want - safe, S.raw); S.raw -= raw;
    let snow = 0;
    if (safe + raw < want) { if (nearStream(S)) raw += want - safe - raw; else if (safe + raw <= 0 && available(S, "snow")) { snow = 0.12; S.body.core -= 0.12; out.push({ type: "note", text: "You eat snow. It chills you and gives very little water." }); } }
    const total = safe + raw + snow;
    if (raw > 0.05) { S.rawDrunk += raw; if (!S.body.sickAt && rnd(S) < 0.05 + 0.03 * raw) S.body.sickAt = S.min + 1300 + rnd(S) * 1500; }
    // Over about 1.4 L an hour is too much at once [NIOSH: no more than 6 cups]
    S.body.water = Math.max(-0.3, S.body.water - total);
    S.drank += total;
    out.push({ type: "drink", text: `You drink about ${total.toFixed(1)} L${raw > 0.05 ? ", untreated" : ""}.` });
  }
  function eat(S, a, out) {
    let foods = S.items.filter((i) => R.ITEMS[i.id]?.kcal && (!a.items.length || a.items.includes(i.id)));
    if (!foods.length) foods = S.items.filter((i) => R.ITEMS[i.id]?.kcal);
    let kcal = 0;
    if (a.items.length || !S.forage) for (const f of foods.slice(0, a.items.length ? 4 : 1)) {
      const all = R.ITEMS[f.id].kcal * f.qty, share = a.amount > 0 && a.amount <= 1 ? a.amount : 1;
      if (f.qty > 1 && share === 1) { kcal += R.ITEMS[f.id].kcal; spend(S, f.id); } else { kcal += all * share; f.qty = +(f.qty * (1 - share)).toFixed(2); }
    }
    S.items = S.items.filter((i) => i.qty >= 0.05);
    if (!kcal && S.forage) { kcal = S.forage; S.forage = 0; }
    S.body.kcal = Math.max(-500, S.body.kcal - kcal);
    out.push({ type: "eat", text: `You eat about ${Math.round(kcal / 10) * 10} calories.` });
  }

  function outcome(S, a, res, out) {
    const e = env(S), s = scores(S), q = a.quality, st = makeSite(S), roll = rnd(S), cv = cover(S);
    const hands = clamp(0.5 + s.mind / 200, 0.5, 1) * (S.body.core < 35.5 ? 0.7 : 1) * (S.body.injuries.some((w) => ["cut", "burn", "cold_hands"].includes(w.type) && w.sev > 0.25) ? 0.8 : 1);
    const lm = landmarkAt(S), wetOut = clamp((e.kind === "none" ? 0 : e.precip * (e.kind === "snow" ? 0.12 : 0.28)) * e.cv.rain * (1 - cv.rain), 0, 0.7);
    const say = (ok, note) => { res.ok = ok; res.note = note; };
    if (["row", "bail"].includes(a.effect) && res.status !== "blocked" && !S.sim) {
      const B = S.boat, full = B.water < 0.08 ? "nearly dry" : B.water < 0.35 ? "wet in the bottom, but riding well" : B.water < 0.65 ? "about a third full of water" : "more than half full of water";
      if (a.effect === "bail" && B.afloat && B.over) { const p = clamp(0.5 - 0.15 * waves(S, e), 0.12, 0.5) * hands; if (roll < p) { B.over = false; B.water = 0.7; return say(true, "You get the hull upright, heave yourself in over the end, and lie there in the water with it still afloat."); } return say(false, "You heave at the hull, but it rolls and won't come up."); }
      return say(a.effect === "bail" || !B.over || !!res.lake, B.over ? "" : B.afloat ? `The boat is ${full}.` : "");
    }
    switch (["fire", "feed_fire"].includes(a.effect) && coals(S) ? "revive_fire" : a.effect) {
      case "revive_fire": { // blowing coals back to life takes tinder and wood, and never a match
        res.chance = clamp([0.4, 0.65, 0.85, 0.94, 0.97][q] * (1 - 0.7 * wetOut) * (0.6 + 0.4 * hands), 0.05, 0.97);
        if (roll < res.chance) { if (!st.wood) st.wood = 25; tend(st, a.size || "medium"); say(true, `You coax the coals back into flame, with no match needed. The wood on it should last about ${span(burnMins(st, st.fuel))}.`); }
        else { st.coals -= 30; const left = coals(S); if (!left) st.coals = 0; say(false, left ? `The tinder smokes but won't catch. The coals should stay hot for about ${span(Math.max(5, Math.round(left / 5) * 5))} more.` : "The tinder smokes, and the last of the coals go dark."); }
        break;
      }
      case "fire": {
        const tools = a.items.map((i) => [i, R.ITEMS[i]?.ignite || 0]).sort((x, y) => y[1] - x[1])[0], own = tools && tools[1] ? tools[1] : 0;
        const p = clamp((own || 0.03) * [0.08, 0.35, 0.65, 0.92, 1.08][q] * (1 - wetOut) * (1 - clamp(e.gust * e.cv.wind * (1 - cv.wind) - 5, 0, 12) * (q >= 3 ? 0.02 : 0.045)) * hands * (lm?.drywood ? 1.15 : 1), 0.004, 0.97);
        res.chance = p;
        if (own && R.ITEMS[tools[0]].uses) spend(S, tools[0]);
        if (tools?.[0] === "matches") strike(S, out); // 1 match for each try, whether it lights or not
        S.laid = roll < p || !own ? null : { at: siteKey(S), min: S.min, quality: q, steps: a.steps };
        if (roll < p) { const size = a.size || "medium"; st.wood += 25 + q * 9; st.fuel = 0; tend(st, size); S.lit++; say(true, `The fire catches and holds, ${size === "banked" ? "banked low" : "a " + size + " one"}. With all your wood, it should last about ${span(burnMins(st, st.fuel + st.wood))} if you stay awake to feed it.`); }
        else say(false, !own ? "Without a proper way to make a flame, all you get is sore hands and a little warm dust." : wetOut > 0.3 ? "The flame dies in the wet." : q < 2 ? "It flares, smokes and goes out. Something about the setup isn't right." : "It almost catches, then gutters out.");
        break;
      }
      case "gather_wood": { const f = { F: 1, f: 0.9, c: 1.2, b: 0.6 }[cellAt(S).cover] || 0.3, got = Math.round(res.actual * (3.2 + rnd(S) * 1.6) * f * (0.7 + q * 0.12) * (1 - Math.min(0.5, e.ground * 0.5)) * (0.4 + 0.6 * e.light)); st.wood += got; say(true, `You have a pile that would burn for about ${span(pileMins(st))}${st.fire > 0 ? "" : " as a medium fire"}.`); break; }
      case "feed_fire": { const was = fireSize(st), size = a.size || (was === "banked" ? "medium" : was); if (!st.wood && size !== "banked") st.wood = 25; tend(st, size);
        say(true, `${size === "banked" ? "You bank the fire: it burns low and slow under ash and thick wood. It" : (size === was ? "" : `It's a ${size} fire now. `) + "The wood on it"} should last about ${span(burnMins(st, st.fuel))}${st.wood > 5 ? `, and you have more in the pile` : ""}.`); break; }
      case "shelter": {
        const g = clamp((0.25 + q * 0.17) * (0.85 + rnd(S) * 0.3) * (0.8 + 0.2 * hands) * ("Ffcw".includes(cellAt(S).cover) ? 1 : cellAt(S).cover === "h" || boatHere(S) ? 0.85 : 0.65) * (best(S, "rain") ? 1.12 : 1), 0.1, 0.92), o = st.shelter;
        o.wind = Math.max(o.wind, g); o.rain = Math.max(o.rain, clamp(g * (a.steps.includes("cover") ? 1 : 0.6), 0, 0.92)); o.sun = Math.max(o.sun, g);
        if (a.steps.includes("ground")) o.ground = Math.max(o.ground, clamp(0.35 + q * 0.13, 0, 0.88));
        S.built++; say(g > 0.4, g > 0.7 ? "It's solid: tight, low and well covered." : g > 0.4 ? "It's rough, but it cuts the wind." : "It's a flimsy thing that barely slows the wind."); break;
      }
      case "insulate_ground": st.shelter.ground = Math.max(st.shelter.ground, clamp(0.3 + q * 0.14, 0, 0.88)); say(true, "You have a thick bed between you and the cold ground."); break;
      case "insulate_clothes": S.stuffed = clamp(0.4 + q * 0.15, 0, 1) * (e.ground > 0.2 || e.kind !== "none" ? 0.75 : 1); say(true, "It's scratchy, but it traps warm air."); break;
      case "dry_clothes": say(S.wet < 0.3, S.wet < 0.3 ? "Your clothes are close to dry." : st.fire > 0 ? "They're drier, but still damp." : "Without a fire, they hardly dry at all."); break;
      case "collect_water": { const room = holds(S) - S.water - S.raw; if (room <= 0) say(true, "You find a creek, and everything you carry is already full."); else { S.raw += room; say(true, `You fill up with ${room.toFixed(1)} L of untreated water.`); } break; }
      case "melt_snow": { const room = Math.max(0, holds(S) - S.water - S.raw), hot = st.fire > 0.2, r = hot && canBoil(S) ? 1.2 : hot ? 0.6 : st.fire > 0 || coals(S) ? 0.3 : 0.15, got = Math.min(room, (r * res.actual) / 60); if (hot && canBoil(S)) S.water += got; else S.raw += got; if (st.fire <= 0 && !coals(S)) S.body.core -= 0.08; say(got > 0.05, got > 0.05 ? `You melt about ${got.toFixed(1)} L.` : "You get barely a mouthful."); break; }
      case "treat_water": { const n = has(S, "purify_tabs") ? Math.min(S.raw, S.items.find((i) => i.id === "purify_tabs").qty * 1) : S.raw; if (!(st.fire > 0.2 && canBoil(S))) spend(S, "purify_tabs", Math.ceil(n)); if (roll < 0.45 + q * 0.14) { S.raw -= n; S.water += n; say(true, `${n.toFixed(1)} L is now safe to drink.`); } else say(false, "You can't be sure it worked. The water still isn't safe."); break; }
      case "forage": { const cold = e.ground > 0.15, p = (cold ? 0.06 : 0.3) * (0.4 + q * 0.25); if (roll < p) { S.forage += Math.round(40 + rnd(S) * 90); say(true, "You find a little that you're sure is safe to eat."); } else say(false, cold ? "Under the snow there's nothing you'd trust." : "Nothing you can identify with confidence."); break; }
      case "trap": if (roll < 0.02 + q * 0.02) { S.forage += 350; say(true, "Against the odds, you catch something."); } else say(false, "The traps are set, but nothing comes."); break;
      case "signal": { const g = clamp((0.15 + q * 0.17) * (0.45 + 0.55 * e.cv.open) * (st.fire > 0 && a.steps.includes("smoke_or_flash") ? 1.3 : 1) + best(S, "signal") * 0.3, 0.05, 1); st.signal = Math.max(st.signal, g); S.signals++; if (S.search.window) hail(S, out, "air", 0.2 + g * 0.6); say(g > 0.3, g > 0.55 ? "Anyone flying over should see this." : g > 0.3 ? "It might be seen from above, with luck." : S.boat ? "From above, it would be lost in the blowing snow." : "From above, it would be lost among the trees."); break; }
      case "signal_sound": { const v = Math.max(best(S, "sound"), 0.14) * (0.7 + q * 0.12) * clamp(1 - e.wind * e.cv.wind * 0.04, 0.4, 1); if (S.search.window) hail(S, out, "ground", 0.2 + v); if (S.status === "play") say(null, "You listen. Nothing answers."); break; }
      case "first_aid": { const w = S.body.injuries.filter((x) => !x.treated).sort((x, y) => y.sev - x.sev)[0]; const p = 0.35 + q * 0.16 + (has(S, "first_aid_kit") ? 0.15 : 0); if (roll < p) { w.treated = true; w.sev = Math.max(0.05, w.sev - 0.05 - 0.03 * q); w.bleed *= 0.15; say(true, `You've taken care of ${w.name}.`); } else { w.bleed *= 0.6; say(false, `You do what you can for ${w.name}, but it doesn't hold well.`); } break; }
      case "navigate": { const know = oriented(S, e), aid = (has(S, "paper_map") ? 0.35 : 0) + (know ? 0.25 : 0); S.navQ = clamp(0.1 + q * 0.13 + aid, 0, 1); S.navUntil = S.min + 240; if (roll < 0.15 + q * 0.14 + aid) { const k = 1 - 0.55 * S.navQ; S.believed = { x: S.pos.x + (S.believed.x - S.pos.x) * k, y: S.pos.y + (S.believed.y - S.pos.y) * k }; S.err *= k; say(true, "You have a clearer idea of where you are."); } else say(false, "Nothing around you gives it away."); break; }
      case "scout": lookAround(S, e, out, 1.7); say(true, "You take a careful look around."); break;
      case "craft": if (a.craft && S.items.filter((i) => i.made).length < 6 && roll < 0.35 + q * 0.17) { S.items.push({ id: "made_" + S.items.length + "_" + S.min, name: a.craft, qty: 1, made: true, use: a.use }); if (a.use === "insulation") S.stuffed = Math.max(S.stuffed, 0.35); say(true, `You make ${a.craft}.`); } else say(false, "It falls apart in your hands."); break;
      default: if (res.ok === null) res.ok = true;
    }
  }
  // Making contact while searchers are close
  function hail(S, out, kind, p) {
    const w = S.search.window, d = dist(S.pos, S.search.last);
    if (rnd(S) < p * (w.kind === kind ? 1 : 0.35) * Math.exp(-d / (w.kind === "air" ? 5000 : 2200))) found(S, out, w.kind === "air" ? "The helicopter banks, circles back and hovers. They've seen you." : "A voice shouts back, closer this time. Then lights, moving through the " + (S.boat ? "snow" : "trees") + " toward you.");
  }

  function ended(S, out) {
    if (S.status !== "play") return true;
    if (S.out) return true;
    const cause = failing(S, S.sim ? 0 : R.FAINT.at);
    if (cause && S.sim) { S.status = "dead"; S.cause = cause; return true; }
    if (S.min >= S.endMin) { S.status = "timeout"; out?.push({ type: "end", stop: true, text: over(S) }); return true; }
    if (cause) { passOut(S, cause, out); return true; }
    return false;
  }

  // ---- Passing out, and coming round
  // Which vital sign has fallen to this score, if any
  function failing(S, at) {
    const s = scores(S), b = S.body, v = [[s.core, b.core < 36 ? "the cold" : "the heat"], [s.water, "dehydration"], [R.score("blood", b.blood), "blood loss"]].sort((x, y) => x[0] - y[0])[0];
    return v[0] <= at ? v[1] : null;
  }
  const DOWN = {
    "the cold": "The cold stops hurting. Warmth floods through you, false and wonderful, and the ground comes up to meet you.", "the heat": "Your skin prickles. The world shrinks to a bright ring, tilts, and is gone.",
    dehydration: "You try to straighten up. Gray closes in from the edges, and your legs aren't there.", "blood loss": "Your ears ring. Your hands look very far away. Then everything goes gray, and out.",
  };
  function passOut(S, cause, out) {
    const N = R.NDE, seen = [], n = (S.faints ??= []).length, roll = (o) => { let x = rnd(S) * Object.values(o).reduce((a, b) => a + b, 0); return Object.keys(o).find((k) => (x -= o[k]) < 0) || Object.keys(o)[0]; };
    const dark = rnd(S) * 100 < N.dark; seen.push(roll(N.start)); // then three more, the common ones most often
    while (seen.length < 4) { const k = roll(Object.fromEntries(Object.entries(N.seen).filter(([x]) => !seen.includes(x)))); seen.push(k); }
    S.out = { cause, n, seen, dark, undress: cause === "the cold" && rnd(S) * 100 < N.undress, tries: R.FAINT.tries[Math.min(n, 1)], used: 0, told: false };
    S.faints.push({ min: S.min, cause, woke: null });
    out?.push({ type: "faint", stop: true, text: DOWN[cause] });
  }
  // The odds come from the body and the camp, never from how well the player writes
  function reviveOdds(S) {
    const o = S.out, base = R.FAINT.odds[Math.min(o.n, 2)], c = cover(S);
    return clamp((base[o.used] ?? base[base.length - 1]) + 0.12 * ((c.wind + c.rain) / 2) + (site(S)?.fire > 0 ? 0.08 : 0) - 0.12 * S.wet - (env(S).phase === "night" ? 0.04 : 0), 0.15, 0.92);
  }
  // One try at coming round. Time passes, and searchers can still find the player. The body hangs on where it was until the dice are rolled.
  function revive(S) {
    const o = S.out, out = [], from = S.min, b = S.body; if (!o || S.status !== "play") return null;
    const hold = { core: b.core, water: b.water, blood: b.blood }, p = reviveOdds(S); let left = 10 + Math.round(rnd(S) * 25);
    while (left > 0 && S.status === "play") { const dt = Math.min(STEP, left); tick(S, dt, { mets: 0.95, still: true, sleep: true, lying: true }, out); left -= dt; search(S, out); if (S.status === "play" && S.min >= S.endMin) { S.status = "timeout"; out.push({ type: "end", stop: true, text: over(S) }); } }
    Object.assign(b, hold); o.used++;
    const f = S.faints[S.faints.length - 1], done = (result) => ({ from, to: S.min, minutes: S.min - from, result, events: out, results: [] });
    if (S.status !== "play") { delete S.out; return done(S.status); }
    if (rnd(S) < p) { // a last reserve buys some time, not safety
      const F = R.FAINT;
      if (b.core < 36) b.core = Math.max(b.core, F.cold); else b.core = Math.min(b.core, F.hot);
      b.water = Math.min(b.water, F.water * b.mass); b.blood = Math.min(b.blood, F.blood); b.fatigue = Math.min(b.fatigue, 80); for (const w of b.injuries) w.bleed *= 0.3;
      f.woke = S.min; delete S.out; S.err = clamp(S.err + 40, 0, 4000); S.along = null;
      out.push({ type: "wake", text: "Air. You drag it in, and you're back." }); return done("awake");
    }
    if (o.used < o.tries) { out.push({ type: "deeper", text: "You almost surface. Then it closes over you again." }); return done("deeper"); }
    S.status = "dead"; S.cause = o.cause; delete S.out; out.push({ type: "end", stop: true, text: `You don't wake. In the end, it's ${S.cause}.` }); return done("dead");
  }

  // ---- The whole turn
  function run(S, actions) {
    const out = [], results = [], from = S.min; let struck = false;
    for (const raw of S.out ? [] : (actions || []).slice(0, 5)) {
      const a = clean(S, raw), match = a.effect === "fire" && a.items.includes("matches") && !a.items.some((i) => i !== "matches" && R.ITEMS[i]?.ignite);
      if (match && struck) continue; // 1 match at a time: after each one, the player decides whether to spend another
      struck ||= match;
      const r = act(S, a, out);
      results.push(r);
      if (S.status !== "play" || S.out || r.status === "interrupted" || r.status === "blocked") break;
      if (S.body.fatigue >= 99.5 && r.effect !== "sleep") { out.push({ type: "collapse", text: "Your legs fold. You sink down where you are and lose some time." }); results.push(act(S, clean(S, { effect: "sleep", minutes: 60, label: "Collapsed" }), out)); break; }
    }
    if (S.status === "play" && !S.out) { lookAround(S, env(S), out, 0.7); ended(S, out); }
    return { from, to: S.min, minutes: S.min - from, results, events: out, stopped: results.some((r) => r.status === "interrupted") };
  }

  // ---- Judging a decision by average result, not by luck. Uses only what the player could know:
  // the forecast they heard, today's conditions and the kind of ground they're on.
  function fork(S, seed) {
    const { w, log, decisions, seenTrue, seen, path, trail, fullPath, chat, ...rest } = S;
    const c = structuredClone(rest);
    return Object.assign(c, { w, log: [], decisions: [], seenTrue: {}, seen: {}, path: [[S.pos.x, S.pos.y], [S.pos.x, S.pos.y]], trail: [], sim: true, rng: seed, simDist: 0, belief: S.belief, sites: structuredClone(S.sites) });
  }
  function trial(S, actions, seed, horizon) {
    const F = fork(S, seed), start = F.min, out = [];
    let low = 100;
    for (const a of actions) { act(F, clean(F, a), out); low = Math.min(low, scores(F).health); if (F.status !== "play") break; }
    while (F.status === "play" && F.min < start + horizon) { // then behave sensibly: drink, sleep at night, rest
      const e = env(F), night = e.phase === "night";
      if (afloat(F)) { act(F, clean(F, F.boat.water > 0.5 && !F.boat.over ? { effect: "bail", minutes: 10 } : { effect: "row", direction: "to_shore", minutes: 30 }), out); low = Math.min(low, scores(F).health); continue; }
      if ((F.body.water / F.body.mass) * 100 > 1.2 && F.water + F.raw > 0.2) act(F, clean(F, { effect: "drink", amount: 0.5, minutes: 5 }), out);
      act(F, clean(F, night && F.body.sleepDebt > 3 ? { effect: "sleep", minutes: 60 } : { effect: "rest", minutes: 60, mets: 1.3 }), out);
      low = Math.min(low, scores(F).health);
    }
    if (actions.some((a) => a.direction === "to_landmark" && seenHome(S, a.target)) && F.status !== "dead") return { value: 95, low }; // a house they've seen, with someone home
    const alone = S.origin.who === "nobody" || !!loc(S).homeSites; // no search is coming
    const st = site(F), s = scores(F), hope = Math.min(14, (F.simDist || 0) / 260) * (alone ? 1.1 : 0.7) + (st ? st.signal * 14 + (st.fire > 0 ? 3 : 0) : 0) * (loc(S).homeSites ? 0 : alone ? 0.5 : 1);
    const astray = Math.min(15, 6 * (F.simBlind || 0)); // hours walked in the dark: the likeliest way to end up more lost
    const lake = afloat(F) ? -12 : 0;
    return { value: F.status === "dead" ? 0 : lake + 20 + 0.5 * s.health + 0.2 * low + hope - astray, low: F.status === "dead" ? 0 : low };
  }
  function judge(S, actions, n = 10) {
    S.belief = { min: S.min, air: Weather.at(S.w, S.min, cellAt(S).elev, loc(S).baseElev) };
    const horizon = Math.min(600, Math.max(120, S.endMin - S.min)), avg = (acts) => {
      const r = Array.from({ length: n }, (_, i) => trial(S, acts, 1000 + i * 77, horizon));
      return { value: r.reduce((m, x) => m + x.value, 0) / n, low: r.map((x) => x.low).sort((x, y) => x - y)[Math.floor(n * 0.1)] };
    };
    const alts = { rest: [{ effect: "rest", minutes: 60, mets: 1.3 }], shelter: [{ effect: "shelter", minutes: 90, mets: 5, quality: 3, done_steps: ["site", "frame", "cover", "ground"] }],
      travel: [{ effect: "move", minutes: 90, mets: 5.3, direction: "downhill" }], signal: [{ effect: "signal", minutes: 40, mets: 4, quality: 3, done_steps: ["open_place", "contrast", "big"] }] };
    if (S.boat) alts.travel[0].direction = S.origin.go;
    if (loc(S).homeSites) { delete alts.signal; const h = loc(S).roads.find((x) => seenHome(S, x.id)) || loc(S).roads[0]; if (h && S.found[h.id]) Object.assign(alts.travel[0], { direction: "to_landmark", target: h.id }); }
    if (afloat(S)) { delete alts.shelter; delete alts.travel; delete alts.signal; alts.shore = [{ effect: "row", minutes: 60, direction: "to_shore" }]; alts.harbor = [{ effect: "row", minutes: 60, direction: "to_landmark", target: loc(S).boat.harbor }]; if (S.boat.water > 0.15) alts.bail = [{ effect: "bail", minutes: 15 }]; }
    const ign = afloat(S) ? null : flame(S);
    if (coals(S)) alts.fire = [{ effect: "feed_fire", minutes: 10, quality: 2 }];
    else if (ign && !(site(S)?.fire > 0)) alts.fire = [{ effect: "gather_wood", minutes: 40, mets: 4.5, quality: 2 }, { effect: "fire", minutes: 25, mets: 2.5, quality: 3, items: [ign.id], done_steps: ["ignition", "tinder", "kindling", "fuel_ready", "dry_base"] }];
    const mine = avg(actions), others = Object.entries(alts).map(([k, v]) => ({ k, ...avg(v) })), top = others.slice().sort((a, b) => b.value - a.value)[0];
    delete S.belief;
    const gap = Math.max(0, top.value - mine.value), beaten = others.filter((o) => mine.value >= o.value - 1).length / others.length;
    // Don't suggest the kind of thing they were already doing
    const KIND = { move: "travel", shelter: "shelter", signal: "signal", fire: "fire", rest: "rest", wait: "rest", sleep: "rest", bail: "bail" }, same = actions.some((a) => (a?.effect === "row" ? (a.direction === "to_landmark" ? "harbor" : "shore") : KIND[a?.effect]) === top.k);
    return { risk: Math.round(25 * clamp(1 - gap / 22, 0, 1)), options: Math.round(20 * beaten), margin: Math.round(15 * clamp((mine.low - 15) / 50, 0, 1)), better: gap > 5 && !same ? top.k : null };
  }

  // The most pressing real danger right now, for checking what the player noticed
  function mainThreats(S) {
    const s = scores(S), e = env(S), c = cover(S), t = [];
    const add = (k, v) => t.push([k, v]);
    add("cold", (100 - s.core) + Math.max(0, 8 - e.temp) * 3 * (1 - 0.5 * c.wind)); add("wetness", S.wet * 70 + (e.kind !== "none" ? 20 * (1 - c.rain) : 0) * (e.temp < 12 ? 1 : 0.3));
    add("wind", Math.max(0, e.wind * e.cv.wind * (1 - c.wind) - 3) * 8); add("dehydration", 100 - s.water + (S.water + S.raw < 0.3 && !nearStream(S) ? 12 : 0)); add("exhaustion", (100 - s.fatigue) * 0.7);
    add("darkness", e.phase !== "day" ? 25 : minutesToDark(S) < 120 ? 38 : 0); add("injury", (100 - s.injury) * 0.9); add("getting_lost", Math.min(30, S.err / 60)); add("not_being_found", 15); add("hunger", (100 - s.energy) * 0.4); add("heat", Math.max(0, e.temp - 26) * 6);
    if (afloat(S)) add("swamping", 25 + 60 * S.boat.water + 15 * waves(S, e));
    return t.sort((a, b) => b[1] - a[1]).slice(0, 3).filter((x, i) => i === 0 || x[1] > 18).map((x) => x[0]);
  }
  function minutesToDark(S) { const d = Math.floor(S.min / 1440), m = S.min - d * 1440, l = daylight(S, d); return l.sunset === null ? 0 : Math.max(0, l.sunset - m); }

  // ---- Starting a run
  function create({ seed, weather, origin, startCell, startMin, player = {}, locId = "rainier", land = null }) {
    const S = { v: 2, seed, rng: seed | 0, loc: locId, land, w: weather, startMin, min: startMin, endMin: startMin + R.RUN_MIN, status: "play", cause: null, origin, player,
      // Everyone starts healthy, fed, rested, dry and unhurt. Anything wrong with them later happened during the run
      body: { mass: 70, core: 37, water: 0, kcal: 0, fatigue: 0, sleepDebt: 0, awake: Math.max(240, (startMin % 1440) - 390), blood: 0, injuries: [], sick: false, sickAt: 0 },
      wet: 0.05, clo: origin.clo, shell: origin.shell, stuffed: 0, items: origin.items.map(([id, qty]) => ({ id, name: R.ITEMS[id].name, qty })), water: origin.water, raw: 0, forage: 0,
      snow: origin.snow, pos: { x: 0, y: 0 }, believed: { x: 0, y: 0 }, err: 350, heading: 0, navQ: 0, navUntil: 0, sites: {}, progress: {}, seen: {}, seenTrue: {}, found: {}, tracks: {}, along: null, path: [], trail: [], walked: 0,
      drank: 0, rawDrunk: 0, lit: 0, built: 0, signals: 0, log: [], decisions: [], tech: {} };
    const p = center(S, startCell.r, startCell.c);
    S.pos = startCell.x !== undefined ? { x: startCell.x, y: startCell.y } : { x: p.x + (rnd(S) - 0.5) * 180, y: p.y + (rnd(S) - 0.5) * 180 };
    S.believed = { ...S.pos };
    S.path = [[Math.round(S.pos.x), Math.round(S.pos.y)]]; S.trail = [[...S.path[0]]];
    S.wet = origin.wet || 0;
    const B = loc(S).boat; if (B) { S.boat = { afloat: true, water: 0.05, over: false, sighted: false }; const h = loc(S).landmarks.find((l) => l.id === B.harbor); S.found[h.id] = { ...center(S, h.r, h.c) }; const v = loc(S).landmarks.find((l) => l.id === loc(S).station); if (v) S.found[v.id] = { ...center(S, v.r, v.c), told: true }; }
    S.search = planSearch(S);
    lookAround(S, env(S), null, 0.7);
    return S;
  }

  return { bearing: (d) => R.COMPASS[d], afloat, isHome, seenHome, roadName, boatHere, waves, nearestLand, trackName, create, run, flame, matches, laid, coals, fireSize, pileMins, revive, reviveOdds, creekDist, EARSHOT, described, cannot, judge, scores, env, clean, act, cellAt, site, cover, neighbors, nearStream, landmarkAt, roadAt, trackAt, trackWays, oriented, daylight, minutesToDark, mainThreats, available, burnMins, span, holds, has, best, mobility, rnd, pick, dist, center, loc, fork, tick, clamp };
})();
