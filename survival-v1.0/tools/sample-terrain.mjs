// Samples real elevations for a location once, at build time (Open-Meteo elevation service).
// Usage: node sample-terrain.mjs <centerLat> <centerLon> <out.json> [squares across, normally 40] [--usgs]
// --usgs: bare-ground heights from the USGS 3D Elevation Program (US only), averaged over each square and kept to 0.1 m.
// Best on flat land, where the trees and roofs in the usual data would look like hills.
// Writes a grid of 250 m squares, row 0 in the north, column 0 in the west.
import fs from "node:fs";
const [lat0, lon0, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const N = Number(process.argv[5]) || 40, CELL = 250;
const mLat = 111200, mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
if (process.argv.includes("--usgs")) {
  const K = 25, W = N * K, h = (N * CELL) / 2; // a height every 10 m
  const q = new URLSearchParams({ bbox: [lon0 - h / mLon, lat0 - h / mLat, lon0 + h / mLon, lat0 + h / mLat].join(), bboxSR: 4326, imageSR: 4326, size: W + "," + W, adjustAspectRatio: false, // or the server widens the area to make its pixels square
    format: "bip", pixelType: "F32", interpolation: "RSP_BilinearInterpolation", f: "image" });
  const res = await fetch("https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage?" + q, { signal: AbortSignal.timeout(100000) }), b = Buffer.from(await res.arrayBuffer());
  if (!res.ok || b.length < W * W * 4) throw new Error("No USGS elevations: " + b.toString("utf8", 0, 300));
  const elev = Array.from({ length: N * N }, (_, i) => {
    let sum = 0;
    for (let y = 0; y < K; y++) for (let x = 0; x < K; x++) { const v = b.readFloatLE(((Math.floor(i / N) * K + y) * W + (i % N) * K + x) * 4); if (!(v > -100 && v < 9000)) throw new Error("A gap in the USGS elevations"); sum += v; }
    return Math.round((sum / (K * K)) * 10) / 10;
  });
  fs.writeFileSync(out, JSON.stringify({ lat0, lon0, n: N, cell: CELL, source: "usgs", elev }));
  console.log("min", Math.min(...elev), "max", Math.max(...elev));
  process.exit();
}
const pts = [];
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
  pts.push([lat0 + ((N / 2 - 0.5 - r) * CELL) / mLat, lon0 + ((c - N / 2 + 0.5) * CELL) / mLon]);
const elev = [];
for (let i = 0; i < pts.length; i += 100) {
  const p = pts.slice(i, i + 100);
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${p.map((x) => x[0].toFixed(5))}&longitude=${p.map((x) => x[1].toFixed(5))}`;
  let j;
  for (let t = 0; t < 5; t++) { // the service limits requests by the minute, hour and day
    const res = await fetch(url);
    j = await res.json();
    if (j.elevation) break;
    await new Promise((ok) => setTimeout(ok, 15000));
  }
  if (!j.elevation) throw new Error(JSON.stringify(j));
  elev.push(...j.elevation.map(Math.round));
}
fs.writeFileSync(out, JSON.stringify({ lat0, lon0, n: N, cell: CELL, elev }));
console.log("min", Math.min(...elev), "max", Math.max(...elev));
