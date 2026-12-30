// Gets the real names of peaks, passes, lakes, rivers, creeks and waterfalls (OpenStreetMap) for every location, once, at build time.
// Lines each one up with the game's own 250 m squares, so a label sits on the lake or creek that's drawn.
// Usage: node tools/fetch-names.mjs            (writes names-v1.0.js)
//        node tools/fetch-names.mjs saved DIR  (keeps the downloads in DIR and reuses them)
import fs from "node:fs";
import vm from "node:vm";
const here = new URL("../", import.meta.url), dir = process.argv[2] === "saved" ? process.argv[3] : null, agent = { "user-agent": "survival-game-map-builder/1.0" };
const ids = ["rainier", "stevens", "adirondacks", "whiteface"], out = {};
const get = async (id, q) => {
  const file = dir && `${dir}/${id}.json`; if (file && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  let why; for (const host of ["overpass-api.de", "overpass.private.coffee"]) try {
    const r = await fetch(`https://${host}/api/interpreter`, { method: "POST", body: new URLSearchParams({ data: q }), headers: agent, signal: AbortSignal.timeout(50000) });
    if (!r.ok) throw new Error(host + " " + r.status); const j = await r.json(); if (file) fs.writeFileSync(file, JSON.stringify(j)); return j;
  } catch (e) { why = e; }
  throw why;
};
for (const id of ids) {
  const src = fs.readFileSync(new URL(`location-${id}-v1.0.js`, here), "utf8"), L = vm.runInNewContext(src + `;LOC_${id.toUpperCase()}`), N = L.n, half = (N * L.cell) / 2;
  const dLat = half / 111200, dLon = half / (111320 * Math.cos((L.lat * Math.PI) / 180)), box = [L.lat - dLat, L.lon - dLon, L.lat + dLat, L.lon + dLon], b = box.map((x) => x.toFixed(5)).join();
  const at = (p) => [((box[2] - p.lat) / (2 * dLat)) * N, ((p.lon - box[1]) / (2 * dLon)) * N], inside = ([r, c]) => r >= 0 && c >= 0 && r < N && c < N; // in squares: row, column
  const j = await get(id, `[out:json][timeout:45];(node[natural~"^(peak|saddle)$"][name](${b});nwr[natural=water][name](${b});nwr[waterway=waterfall][name](${b}););out body geom;way[waterway~"^(river|stream)$"][name](${b});out tags geom;`);
  const list = [], squares = new Map(), dots = [], waters = new Map(), votes = new Map(), ponds = [], put = (m, name, i) => m.set(name, (m.get(name) || new Set()).add(i)), wet = (r, c) => +L.stream[r]?.[c] > 0, lake = (r, c) => L.cover[r]?.[c] === "l";
  const near = (r, c, ok) => { for (const d of [0, 1]) for (let y = -d; y <= d; y++) for (let x = -d; x <= d; x++) if (ok(Math.floor(r) + y, Math.floor(c) + x)) return (Math.floor(r) + y) * N + Math.floor(c) + x; return -1; };
  const walk = (g, f) => { for (let k = 1; k < g.length; k++) { const p = at(g[k - 1]), q = at(g[k]), n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) * 4)); for (let s = 0; s <= n; s++) { const z = [p[0] + ((q[0] - p[0]) * s) / n, p[1] + ((q[1] - p[1]) * s) / n]; if (inside(z)) f(z); } } };
  for (const e of j.elements) {
    const t = e.tags, name = t.name;
    if (e.type === "node" && (t.natural === "peak" || t.natural === "saddle" || t.waterway === "waterfall")) { const p = at(e); if (inside(p)) dots.push([t.natural === "peak" ? "peak" : t.natural === "saddle" ? "pass" : "falls", name, p]); }
    else if (t.waterway === "river" || t.waterway === "stream") walk(e.geometry, ([r, c]) => { const i = near(r, c, wet); if (i < 0) return; const v = votes.get(i) || {}; v[name] = (v[name] || 0) + (i === Math.floor(r) * N + Math.floor(c) ? 3 : 1); votes.set(i, v); });
    else if (t.natural === "water" && t.water !== "river") { // the squares under the shore, and everything inside it
      const rings = e.type === "way" ? [e.geometry] : (e.members || []).filter((m) => m.role !== "inner" && m.geometry).map((m) => m.geometry), pts = rings.flat().map(at); if (!pts.length) continue;
      const hold = (r, c) => { let k = false; for (const g of rings) for (let q = 1; q < g.length; q++) { const [y1, x1] = at(g[q - 1]), [y2, x2] = at(g[q]); if (y1 > r !== y2 > r && c < ((x2 - x1) * (r - y1)) / (y2 - y1) + x1) k = !k; } return k; };
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (lake(r, c) && hold(r + 0.5, c + 0.5)) put(waters, name, r * N + c);
      if (!waters.has(name)) for (const g of rings) walk(g, ([r, c]) => { if (lake(Math.floor(r), Math.floor(c))) put(waters, name, Math.floor(r) * N + Math.floor(c)); });
      if (!waters.has(name)) { const m = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]), i = inside(m) ? near(m[0], m[1], lake) : -1; if (i >= 0) ponds.push([name, i]); else console.log("  not drawn:", name, inside(m) ? "" : "(outside)"); }
    }
  }
  // Lakes too small to fill a square: the lake square right beside them, if no other lake has it
  const had = new Set([...waters.values()].flatMap((s) => [...s])); for (const [name, i] of ponds) if (!had.has(i)) { had.add(i); put(waters, name, i); } else console.log("  shares a square:", name);
  // Where creeks meet, each square goes to the one that runs through it most
  for (const [i, v] of votes) put(squares, Object.keys(v).sort((a, b) => v[b] - v[a])[0], i);
  for (const [kind, name, p] of dots) { if (/ - |\(/.test(name)) continue; // lesser tops of a named mountain
    const i = Math.floor(p[0]) * N + Math.floor(p[1]); if (!list.some((x) => x[1] === name && x[0] === kind)) list.push([kind, name, [i]]); }
  // One label for each lake: two far apart that share a name are separate, and no square is in two lakes
  const taken = new Set(); for (const [name, s] of waters) {
    const left = new Set([...s].filter((i) => !taken.has(i)).sort((a, b) => a - b));
    while (left.size) { const one = [left.values().next().value]; left.delete(one[0]); for (const i of one) for (const k of [...left]) if (Math.hypot(Math.floor(i / N) - Math.floor(k / N), (i % N) - (k % N)) <= 3) { left.delete(k); one.push(k); } one.forEach((i) => taken.add(i)); list.push(["lake", name, one.sort((a, b) => a - b)]); }
  }
  for (const [name, s] of squares) if (s.size > 2) list.push(["creek", name, [...s].sort((a, b) => a - b)]); // a square or two is just a mouth
  out[id] = list; const n = (k) => list.filter((x) => x[0] === k).length; console.log(id, "peaks", n("peak"), "passes", n("pass"), "lakes", n("lake"), "creeks", n("creek"), "falls", n("falls"), "of", j.elements.length);
}
fs.writeFileSync(new URL("names-v1.0.js", here), `// Survival!: real names for the map. Made by tools/fetch-names.mjs; edit that, not this. © OpenStreetMap contributors (ODbL).
// Each is [kind, name, the squares it covers]. Only the map uses these: Claude never sees them, as each story is set in a different real place.
const MAP_NAMES = {
${ids.map((id) => `${id}: [\n${out[id].map((x) => " " + JSON.stringify(x)).join(",\n")}\n]`).join(",\n")}
};
for (const id in MAP_NAMES) if (typeof LOCATIONS !== "undefined" && LOCATIONS[id]) LOCATIONS[id].labels = MAP_NAMES[id];
`);
