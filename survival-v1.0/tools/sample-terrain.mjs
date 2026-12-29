// Samples real elevations for a location once, at build time (Open-Meteo elevation service).
// Usage: node sample-terrain.mjs <centerLat> <centerLon> <out.json> [squares across, normally 40]
// Writes a grid of 250 m squares, row 0 in the north, column 0 in the west.
import fs from "node:fs";
const [lat0, lon0, out] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]];
const N = Number(process.argv[5]) || 40, CELL = 250;
const mLat = 111200, mLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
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
