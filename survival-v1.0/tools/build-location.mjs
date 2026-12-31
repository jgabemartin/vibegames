// Turns sampled elevations into a location file: works out where water would
// flow, adds real trails, roads, creeks and land cover from fetch-map.mjs, and places the landmarks.
// Usage: node build-location.mjs <rainier|stevens|adirondacks|whiteface|ontario> <terrain.json> <map.json> <out.js>
import fs from "node:fs";
const t = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const map = JSON.parse(fs.readFileSync(process.argv[4], "utf8"));
if (t.n !== map.n || Math.abs(t.lat0 - map.lat) > 1e-6 || Math.abs(t.lon0 - map.lon) > 1e-6) throw new Error("The terrain and the map cover different areas");
const N = t.n, E = t.elev, id = (r, c) => r * N + c;
const nb = (i) => {
  const r = Math.floor(i / N), c = i % N, o = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++)
    if ((dr || dc) && r + dr >= 0 && r + dr < N && c + dc >= 0 && c + dc < N) o.push(id(r + dr, c + dc));
  return o;
};
// What's particular to each area. Landmarks marked real come from OpenStreetMap, under plain names.
const LANDMARKS_ONTARIO = [
  { id: "station", r: 44, c: 29, name: "the Hamlin fire station", seen: 900, lit: true, note: "The bay doors are lit up, and people are moving inside." }, // 1503 Lake Road
  { id: "harbor", r: 23, c: 37, name: "the mouth of Sandy Creek", seen: 500, note: "The creek runs out between low banks, and the waves can't follow you in." },
  { id: "pavilion", r: 17, c: 17, name: "an open picnic pavilion", seen: 250, note: "A big roof on posts, closed for the winter. Drifts have built up along one side.", shelter: { wind: 0.3, rain: 0.8, ground: 0.4, sun: 0.7 } },
  { id: "bathhouse", r: 16, c: 15, name: "a shuttered beach building", seen: 250, note: "Locked, with plywood over the windows. The deep doorway is out of the wind.", shelter: { wind: 0.6, rain: 0.7, ground: 0.4, sun: 0.7 } },
  { id: "office", r: 19, c: 19, name: "a dark park office", seen: 250, note: "Locked for the season. Nobody has been here in weeks.", shelter: { wind: 0.5, rain: 0.6, ground: 0.4, sun: 0.6 } },
  { id: "camp", r: 22, c: 22, name: "the footings of an old camp", seen: 200, note: "Stone steps that lead up to nothing." },
  { id: "gate", r: 21, c: 28, name: "a closed road gate", seen: 200, note: "Nobody has been through it lately." },
];
const PLACES = {
  rainier: {
    label: "Rainier foothills", variable: "LOC_RAINIER", head: { id: "rainier", name: "Rainier foothills, Washington" }, baseElev: 1000, rock: 1500, alpine: 1500, creek: 12, road: "the valley highway",
    plowed: (w) => w.kind === "secondary" || (w.kind === "residential" && !/Forest/.test(w.name)),
    landmarks: [
      { id: "lookout", r: 28, c: 19, name: "an old fire lookout", seen: 3000, note: "Shuttered and locked, high on bare rock. The porch blocks some wind.", shelter: { wind: 0.4, rain: 0.5, ground: 0.4, sun: 0.6 } },
      { id: "falls1", r: 25, c: 23, name: "a tall waterfall", seen: 600, note: "You can hear it well before you see it.", falls: true },
      { id: "falls2", r: 23, c: 19, name: "a narrow waterfall", seen: 500, note: "You can hear it well before you see it.", falls: true },
      { id: "lot1", r: 36, c: 22, name: "a snowed-in trailhead", seen: 300, note: "Empty. No cars, and no tracks in or out." },
      { id: "lot2", r: 19, c: 10, name: "an empty trailhead", seen: 300, note: "Empty. No cars, and no tracks in or out." },
      { id: "lot3", r: 23, c: 24, name: "a small trailhead clearing", seen: 300, note: "Empty. No cars, and no tracks in or out." },
      { id: "gate1", r: 15, c: 18, name: "a locked road gate", seen: 220, note: "Nobody has been through it lately." },
      { id: "gate2", r: 31, c: 3, name: "a steel road gate", seen: 220, note: "Nobody has been through it lately." },
    ],
  },
  stevens: {
    label: "Stevens Pass", variable: "LOC_STEVENS", head: { id: "stevens", name: "Stevens Pass backcountry, Washington" }, baseElev: 1250, rock: 1750, alpine: 1700, creek: 12, road: "the pass highway",
    plowed: (w) => w.kind === "trunk",
    landmarks: [
      { id: "site", r: 44, c: 26, name: "the footings of an old lookout", seen: 1200, note: "Only the corner stones are left." },
      { id: "ruins", r: 7, c: 9, name: "an old concrete snowshed", seen: 400, note: "Part of a railway that closed long ago. The roof still keeps off the snow.", shelter: { wind: 0.5, rain: 0.8, ground: 0.2, sun: 0.7 } },
    ],
  },
  whiteface: {
    label: "Whiteface", variable: "LOC_WHITEFACE", head: { id: "whiteface", name: "Whiteface Mountain backcountry, New York" }, baseElev: 650, rock: 1230, alpine: 1200, creek: 8, road: "a plowed town road",
    plowed: (w) => /primary|secondary|tertiary|residential|unclassified/.test(w.kind) && w.name && !/Veterans Memorial/.test(w.name), // the summit road closes for the winter
    landmarks: [
      { id: "leanto0", r: 58, c: 10, name: "an old log lean-to", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto1", r: 47, c: 43, name: "a log lean-to by a brook", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
    ],
  },
  adirondacks: {
    label: "Adirondacks", variable: "LOC_ADIRONDACKS", head: { id: "adirondacks", name: "Adirondack backcountry, New York" }, baseElev: 650, rock: 1230, alpine: 1200, creek: 8, road: "a plowed county road",
    plowed: (w) => /Upper Works|Tahawus/.test(w.name) && !/service|track|path/.test(w.kind),
    landmarks: [
      { id: "leanto0", r: 33, c: 55, name: "an old log lean-to", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto1", r: 28, c: 57, name: "a log lean-to by the trail", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto2", r: 19, c: 41, name: "a mossy log lean-to", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto3", r: 1, c: 50, name: "a low log lean-to", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto4", r: 19, c: 32, name: "a log lean-to near water", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto5", r: 29, c: 14, name: "a weathered log lean-to", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto6", r: 35, c: 7, name: "a log lean-to under tall trees", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto7", r: 4, c: 19, name: "a dark log lean-to", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto8", r: 1, c: 15, name: "a log lean-to on a rise", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto9", r: 38, c: 40, name: "a log lean-to with a stone fire ring", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto10", r: 36, c: 52, name: "a log lean-to by a lake", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto11", r: 5, c: 23, name: "a pair of log lean-tos", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "leanto12", r: 26, c: 25, name: "a log lean-to at a bend in the trail", seen: 250, note: "Three log walls and a sound roof, open on one side. No supplies.", wears: "a half-collapsed lean-to", shelter: { wind: 0.6, rain: 0.8, ground: 0.4, sun: 0.7 } },
      { id: "falls", r: 35, c: 8, name: "a long cascade", seen: 600, note: "You can hear it well before you see it.", falls: true },
    ],
  },
  // Flat farmland beside a Great Lake. lake: open water (o) with an ice-edged beach (b), a boat to start in, and creeks where they're mapped, as the land is too flat to work them out
  ontario: {
    label: "Lake Ontario shoreline", variable: "LOC_ONTARIO", head: { id: "ontario", name: "Lake Ontario shoreline, New York" }, baseElev: 80, rock: 1e4, alpine: 1e4, creek: 1e9, lake: 75,
    plowed: () => false, // the storm has buried every road
    village: (r, c) => r >= 41 && r <= 50 && c >= 28 && c <= 34, built: 12, // the village of Hamlin, where each run puts a few lit houses, and how many buildings make a square built-up. Which houses are lit is made up: nobody's real home is marked
    signs: /^(Lake Road|Lake Road (East|West) Fork|Lake Ontario State Parkway|Roosevelt Highway|Redman Road|Camp Road|Brick Schoolhouse Road|Walker-Lake Ontario Road|North Hamlin Road|Moscow Road|Church Road|Hamlin Center Road|Creek Road|Hamlin Beach Boulevard.*)$/,
    landmarks: LANDMARKS_ONTARIO,
  },
};
const P = PLACES[process.argv[2]], { landmarks } = P;
// Priority flood from the edges: every square learns which neighbor it drains to
const down = new Array(N * N).fill(-1), done = new Array(N * N).fill(false), order = [];
let open = [];
for (let i = 0; i < N * N; i++) {
  const r = Math.floor(i / N), c = i % N;
  if (!r || !c || r === N - 1 || c === N - 1) { open.push([E[i], i]); done[i] = true; }
}
while (open.length) {
  open.sort((a, b) => b[0] - a[0]);
  const [h, i] = open.pop();
  order.push(i);
  for (const j of nb(i)) if (!done[j]) { done[j] = true; down[j] = i; open.push([Math.max(h, E[j]), j]); }
}
const acc = new Array(N * N).fill(1);
for (let k = order.length - 1; k >= 0; k--) if (down[order[k]] >= 0) acc[down[order[k]]] += acc[order[k]];
// The squares a real line passes through, in order. Lines are in meters from the northwest corner.
const squares = (pts) => {
  const o = [];
  for (let k = 1; k < pts.length; k++) { const [a, b] = [pts[k - 1], pts[k]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 20)); for (let j = 0; j <= n; j++) { const c = Math.floor((a[0] + ((b[0] - a[0]) * j) / n) / t.cell), r = Math.floor((a[1] + ((b[1] - a[1]) * j) / n) / t.cell), i = r >= 0 && c >= 0 && r < N && c < N ? id(r, c) : -1; if (o.at(-1) !== i) o.push(i); } }
  return o;
};
// A square has a creek if enough land drains through it, or a mapped creek runs there and the slopes agree
const mapped = new Array(N * N).fill(0);
for (const w of map.ways) if (/river|stream/.test(w.kind)) for (const i of squares(w.pts)) if (i >= 0) mapped[i] = Math.max(mapped[i], w.kind === "river" ? 2 : 1);
const stream = acc.map((a, i) => (a >= 90 || (mapped[i] === 2 && a >= 40) ? 2 : a >= 30 || (mapped[i] && a >= P.creek) ? 1 : 0));
for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; if (stream[i] && down[i] >= 0) stream[down[i]] = Math.max(stream[down[i]], stream[i]); }

// Beside a Great Lake: squares of open water joined to the north edge, all at lake level. Creeks run the way they're mapped
const open_ = new Set();
if (P.lake) {
  const isWater = (i) => (map.cover[i][11] || 0) / 64 > 0.5, todo = []; for (let c = 0; c < N; c++) todo.push(c);
  while (todo.length) { const i = todo.pop(); if (open_.has(i) || !isWater(i)) continue; open_.add(i); todo.push(...nb(i)); }
  for (let i = 0; i < N * N; i++) { stream[i] = 0; if (open_.has(i)) { E[i] = P.lake; down[i] = -1; } else E[i] = Math.max(E[i], P.lake + 1); }
  const flow = new Map(), runs = (i, to) => { for (let k = 0; i >= 0 && k < N * N; k++) { if (i === to) return true; i = flow.get(i) ?? -1; } return false; };
  for (const w of map.ways.filter((x) => x.kind === "river" || (x.kind === "stream" && x.name)).sort((a, b) => (a.kind === "river" ? 0 : 1) - (b.kind === "river" ? 0 : 1))) { const q = squares(w.pts); for (let k = 0; k < q.length; k++) { const a = q[k], b = q[k + 1] ?? -1; if (a < 0 || open_.has(a)) continue; stream[a] = Math.max(stream[a], w.kind === "river" ? 2 : 1); if (b >= 0 && !flow.has(a) && nb(a).includes(b) && !runs(b, a)) flow.set(a, b); } }
  for (const [a, b] of flow) down[a] = b;
}
const byLake = (i) => !open_.has(i) && nb(i).some((j) => open_.has(j) && (Math.abs(j - i) === 1 || Math.abs(j - i) === N));

// Real roads and trails, as links between neighboring squares: p plowed, l logging or woods road, t trail
const links = new Map(), RANK = { t: 1, l: 2, p: 3 };
for (const w of map.ways) {
  if (/river|stream/.test(w.kind)) continue;
  const kind = P.plowed(w) ? "p" : /path|footway|bridleway|pedestrian|steps/.test(w.kind) ? "t" : "l", q = squares(w.pts);
  for (let k = 1; k < q.length; k++) if (q[k] >= 0 && q[k - 1] >= 0) { const key = Math.min(q[k], q[k - 1]) + "," + Math.max(q[k], q[k - 1]); if (nb(q[k]).includes(q[k - 1]) && !(RANK[links.get(key)] >= RANK[kind])) links.set(key, kind); }
}
const tracks = [...links].map(([k, v]) => [...k.split(",").map(Number), v]).filter(([a, b]) => !open_.has(a) && !open_.has(b));
const roads = P.village ? [] : [{ id: "road", name: P.road, cells: [...new Set(tracks.filter((x) => x[2] === "p").flatMap((x) => x.slice(0, 2)))].map((i) => [Math.floor(i / N), i % N]) }];

// Ground cover, from the USGS National Land Cover Database: F thick forest, f open forest, h bare hardwoods, m meadow,
// c brush or old clearcut, w swamp or bog, l lakeshore, r bare rock and scree. Satellites can't tell thick forest from open, so that part is made up.
const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (x, y) => {
  const x0 = Math.floor(x), y0 = Math.floor(y), u = x - x0, v = y - y0;
  return (h2(x0, y0) * (1 - u) + h2(x0 + 1, y0) * u) * (1 - v) + (h2(x0, y0 + 1) * (1 - u) + h2(x0 + 1, y0 + 1) * u) * v;
};
const cover = [];
for (let i = 0; i < N * N; i++) {
  const r = Math.floor(i / N), c = i % N;
  const steep = Math.max(...nb(i).map((j) => Math.abs(E[j] - E[i])));
  const n = smooth(c / 3.2 + 7, r / 3.2 + 3);
  const k = map.cover[i], part = (...x) => x.reduce((m, y) => m + (k[y] || 0), 0) / 64;
  if (P.lake) { cover.push(open_.has(i) ? "o" : byLake(i) ? "b" : map.buildings[i] >= P.built ? "v" : part(90, 95) > 0.35 ? "w" : part(41, 42, 43) > 0.35 ? "h" : part(52) > 0.35 ? "c" : "m"); continue; }
  cover.push(part(11) > 0.4 ? "l" : (E[i] > P.rock && steep > 110) || steep > 210 || part(31) > 0.4 ? "r" : part(90, 95) > 0.35 ? "w" : part(71, 81, 82) > 0.4 ? "m" : part(52) > 0.35 ? "c" : E[i] > P.alpine ? "f"
    : part(41) > 0.5 ? "h" : part(43) + part(41) > 0.45 ? "f" : n > 0.66 ? "f" : "F");
}
// Names for the map: other areas get theirs from fetch-names.mjs, but here the lake and creeks come from the same download as the land
const labels = P.lake ? [["lake", "Lake Ontario", [...open_].sort((a, b) => a - b)], ...["Sandy Creek", "Yanty Creek", "Cowsucker Creek", "Brush Creek"].map((n) => ["creek", n, [...new Set(map.ways.filter((w) => /river|stream/.test(w.kind) && w.name === n).flatMap((w) => squares(w.pts)).filter((i) => i >= 0 && stream[i]))].sort((a, b) => a - b)]).filter((x) => x[2].length > 2)] : null;
// Where houses really stand beside a road. Lit ones go in the village; the ones outside it are dark
const onRoad = new Set(tracks.filter((x) => x[2] === "l").flatMap((x) => x.slice(0, 2))), houses = P.village && [...onRoad].filter((i) => map.buildings[i] > 0 && !"ob".includes(cover[i])).sort((a, b) => a - b), inVillage = (i) => P.village(Math.floor(i / N), i % N);
const homeSites = houses && houses.filter((i) => inVillage(i) && map.buildings[i] > 4), darkSites = houses && houses.filter((i) => !inVillage(i) && Math.floor(i / N) > 21);
if (P.signs) { const by = {}; for (const w of map.ways) if (P.signs.test(w.name)) for (const i of squares(w.pts)) if (onRoad.has(i)) (by[w.name] ??= new Set()).add(i); for (const [name, set] of Object.entries(by)) if (set.size > 3) labels.push(["road", name.replace("Walker-Lake Ontario", "Walker\u2013Lake Ontario"), [...set].sort((a, b) => a - b)]); }
const rows = (a, w) => Array.from({ length: N }, (_, r) => a.slice(r * N, r * N + N).map((x) => String(x).padStart(w)).join(w > 1 ? "," : ""));
const out = `// Survival!: the ${P.label} location. Made by tools/build-location.mjs; edit that, not this.
// Real elevations (${t.source === "usgs" ? "USGS 3D Elevation Program, bare ground, averaged over each square" : "Open-Meteo elevation service, Copernicus DEM"}); streams follow the real slopes.
// Trails, roads, lakes and creeks: © OpenStreetMap contributors (ODbL). Land cover: USGS National Land Cover Database 2021.${P.village ? " Buildings per square: USA Structures (FEMA and Oak Ridge National Laboratory)." : ""}
// Real names are in names-v1.0.js. Some landmarks are invented, so this is no use as a real map. ${N} x ${N} squares of 250 m, row 0 in the north.
const ${P.variable} = ${JSON.stringify({ ...P.head, lat: t.lat0, lon: t.lon0, n: N, cell: t.cell, baseElev: P.baseElev, canopySnowM: 0.45 }).slice(0, -1)},
"elev":[
${rows(E, 4).join(",\n")}
],
"cover":${JSON.stringify(rows(cover, 1), null, 0).replace(/","/g, '",\n"')},
"stream":${JSON.stringify(rows(stream, 1), null, 0).replace(/","/g, '",\n"')},
"down":${JSON.stringify(down)},
"roads":${JSON.stringify(roads)},${homeSites ? `\n"homeSites":${JSON.stringify(homeSites)},\n"darkSites":${JSON.stringify(darkSites)},\n"buildings":${JSON.stringify(map.buildings.map((n) => Math.min(35, n).toString(36)).join("").match(new RegExp(`.{${N}}`, "g")))},` : ""}
"tracks":${JSON.stringify(tracks).replace(/\],\[/g, "],[")},
"landmarks":${JSON.stringify(landmarks, null, 1)}${labels ? `,\n"labels":${JSON.stringify(labels)}` : ""}
};
`;
fs.writeFileSync(process.argv[5], out);
const on = new Array(N * N).fill(""); for (const [a, b, k] of tracks) for (const i of [a, b]) if (!(RANK[on[i]] >= RANK[k])) on[i] = k;
for (let r = 0; r < N; r++) console.log(String(r).padStart(2), Array.from({ length: N }, (_, c) => { const i = id(r, c); return (landmarks.some((q) => q.r === r && q.c === c) ? "*" : stream[i] ? "~" : cover[i] === "F" ? "." : cover[i]) + ({ p: "=", l: "#", t: ":" }[on[i]] || " "); }).join(""));
