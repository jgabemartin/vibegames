// Gets the real trails, roads, creeks and shelters (OpenStreetMap) and land cover (USGS) for an area, once, at build time.
// Usage: node fetch-map.mjs <centerLat> <centerLon> <squares across> <out.json>
import fs from "node:fs";
import zlib from "node:zlib";
const [lat, lon, N] = process.argv.slice(2, 5).map(Number), out = process.argv[5], CELL = 250, half = (N * CELL) / 2;
const dLat = half / 111200, dLon = half / (111320 * Math.cos((lat * Math.PI) / 180)), box = [lat - dLat, lon - dLon, lat + dLat, lon + dLon], agent = { "user-agent": "survival-game-map-builder/1.0" };
const xy = (p) => [Math.round(((p.lon - box[1]) / (2 * dLon)) * N * CELL), Math.round(((box[2] - p.lat) / (2 * dLat)) * N * CELL)]; // meters from the northwest corner

async function osm() {
  const b = box.map((x) => x.toFixed(5)).join(), q = `[out:json][timeout:55];(way[highway](${b});way[waterway~"^(river|stream)$"](${b});nwr[amenity~"^(shelter|parking)$"](${b});node[barrier=gate](${b});nwr[man_made=tower](${b});nwr[waterway=waterfall](${b});nwr[historic](${b}););out tags geom;`;
  let why;
  for (const host of ["overpass-api.de", "overpass.private.coffee"]) try {
    const r = await fetch(`https://${host}/api/interpreter`, { method: "POST", body: new URLSearchParams({ data: q }), headers: agent, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(host + " " + r.status);
    const j = await r.json(), ways = [], points = [];
    for (const e of j.elements) {
      const t = e.tags || {}, line = e.type === "way" && (t.highway || /^(river|stream)$/.test(t.waterway));
      if (line) ways.push({ id: e.id, kind: t.highway || t.waterway, name: t.name || "", access: t.access || "", ends: [e.nodes?.[0], e.nodes?.at(-1)], pts: e.geometry.map(xy) });
      else { const g = e.type === "node" ? e : e.bounds ? { lat: (e.bounds.minlat + e.bounds.maxlat) / 2, lon: (e.bounds.minlon + e.bounds.maxlon) / 2 } : null; if (g) points.push({ kind: t.amenity || t.barrier || t.man_made || t.waterway || t.historic, name: t.name || "", at: xy(g) }); }
    }
    return { ways, points };
  } catch (e) { why = e; }
  throw why;
}

// The USGS map server sends land cover as a colored picture. Read the pixels and match them to the published legend.
const LEGEND = { 11: "466b9f", 12: "d1def8", 21: "dec5c5", 22: "d99282", 23: "eb0000", 24: "ab0000", 31: "b3ac9f", 41: "68ab5f", 42: "1c5f2c", 43: "b5c58f", 52: "ccb879", 71: "dfdfc2", 81: "dcd939", 82: "ab6c28", 90: "b8d9eb", 95: "6c9fb8" };
function pixels(png) {
  let p = 8, W, H, type, pal, trns = [], data = [];
  while (p < png.length) { const n = png.readUInt32BE(p), k = png.toString("latin1", p + 4, p + 8), d = png.subarray(p + 8, p + 8 + n); if (k === "IHDR") { W = d.readUInt32BE(0); H = d.readUInt32BE(4); if (d[8] !== 8 || d[12]) throw new Error("Unexpected PNG format"); type = d[9]; } else if (k === "PLTE") pal = d; else if (k === "IDAT") data.push(d); p += 12 + n; }
  const raw = zlib.inflateSync(Buffer.concat(data)), bpp = { 2: 3, 3: 1, 6: 4 }[type], row = W * bpp, img = Buffer.alloc(row * H);
  for (let y = 0; y < H; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) { const a = x >= bpp ? img[y * row + x - bpp] : 0, b = y ? img[(y - 1) * row + x] : 0, c = x >= bpp && y ? img[(y - 1) * row + x - bpp] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); img[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]; } }
  return { W, H, rgb: (x, y) => { const o = (y * W + x) * bpp; return type === 3 ? [...pal.subarray(img[o] * 3, img[o] * 3 + 3)] : [img[o], img[o + 1], img[o + 2]]; } };
}
async function landCover() {
  const K = 8, px = N * K, u = "https://www.mrlc.gov/geoserver/mrlc_display/wms?" + new URLSearchParams({ service: "WMS", version: "1.1.1", request: "GetMap", layers: "NLCD_2021_Land_Cover_L48", styles: "", srs: "EPSG:4326", bbox: [box[1], box[0], box[3], box[2]].join(), width: px, height: px, format: "image/png" });
  const r = await fetch(u, { headers: agent, signal: AbortSignal.timeout(60000) }), im = pixels(Buffer.from(await r.arrayBuffer())), keys = Object.entries(LEGEND).map(([k, h]) => [+k, parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)]);
  let worst = 0;
  const cells = Array.from({ length: N * N }, (_, i) => { const n = {}; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { const c = im.rgb((i % N) * K + b, Math.floor(i / N) * K + a), m = keys.map((k) => [Math.hypot(c[0] - k[1], c[1] - k[2], c[2] - k[3]), k[0]]).sort((x, y) => x[0] - y[0])[0]; worst = Math.max(worst, m[0]); n[m[1]] = (n[m[1]] || 0) + 1; } return n; });
  console.log("land cover: farthest color from the legend", worst.toFixed(0));
  return cells;
}
const [m, cover] = await Promise.all([osm(), landCover()]);
fs.writeFileSync(out, JSON.stringify({ lat, lon, n: N, ...m, cover }));
const tally = (a) => JSON.stringify(a.reduce((o, x) => ((o[x.kind] = (o[x.kind] || 0) + 1), o), {}));
console.log(tally(m.ways), tally(m.points)); const sum = {}; for (const c of cover) for (const [k, v] of Object.entries(c)) sum[k] = (sum[k] || 0) + v / (N * N * 64); console.log(Object.entries(sum).map(([k, v]) => k + ":" + Math.round(v * 100) + "%").join(" "));
for (const p of m.points) console.log(p.kind, p.name, "row", Math.floor(p.at[1] / 250), "col", Math.floor(p.at[0] / 250));
