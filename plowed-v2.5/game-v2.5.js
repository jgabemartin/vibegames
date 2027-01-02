// Plowed v2.5: drive a snow plow around the real roads within 5 miles of a real place (Hamlin NY,
// Hilton NY, Kirkland WA, North Albany OR: see places-v2.5.js), plowing into snowmen, drifts, mailboxes and presents while the fuel lasts.
// Map data (c) OpenStreetMap contributors (see places/*/map.js). Buildings from Monroe County, NY and King County, WA GIS, and OpenStreetMap.
// Fields and forests from the USDA NASS Cropland Data Layer (see places/*/land.js). Hills from the USGS 3D Elevation
// Program (places/*/terrain.js). 3D by three.js (three.min.js, r149).
(() => {
"use strict";
const VERSION = "2.5";
const M = window.PLOW_MAP;
const PLACES = window.PLOW_PLACES, P = PLACES.place, HAMLIN = P.id === "hamlin";
// saved things are kept per place. Hamlin keeps the names it had before there were other places. They all keep
// the game's old name, PlowTime, so best shifts and settings carry over from before it was called Plowed
const KEY = (k) => (HAMLIN ? "plowtime-" : `plowtime-${P.id}-`) + k;
const TAU = Math.PI * 2;
const root = document.documentElement;
const isTouch = root.classList.contains("touch");
const isPhone = root.classList.contains("phone");
const Q = location.search;

// ============================================================ helpers
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
function wrapAng(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}
function store(key, val) {
  try {
    if (val === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, val);
  } catch (e) { /* private mode: no saving */ }
  return null;
}

// ============================================================ the lay of the land
// Places with hills have a grid of ground heights (places/<id>/terrain.js, unpacked by index.html): meters,
// every TER.cell meters, rows from the south. Each square of it is two flat triangles, split the same way
// as the ground's mesh, so anything set at groundH sits exactly on the snow. Hamlin is flat: always 0.
const TER = window.PLOW_TERRAIN && window.PLOW_TERRAIN.z ? window.PLOW_TERRAIN : null;
function groundH(x, y) {
  if (!TER) return 0;
  const w = TER.w, fx = clamp((x - TER.x0) / TER.cell, 0, w - 1.001), fy = clamp((y - TER.y0) / TER.cell, 0, TER.h - 1.001);
  const i = fx | 0, j = fy | 0, tx = fx - i, ty = fy - j, z = TER.z, k = j * w + i;
  if (tx + ty <= 1) return z[k] + (z[k + 1] - z[k]) * tx + (z[k + w] - z[k]) * ty;
  return z[k + w + 1] + (z[k + w] - z[k + w + 1]) * (1 - tx) + (z[k + 1] - z[k + w + 1]) * (1 - ty);
}

// where something rests: the ground, or the ice on a lake or river (the ground under the water is lower).
// waterLev is the ice's height at each point of the height grid, NaN where there's no water
let waterLev = null;
function standH(x, y) {
  const g = groundH(x, y);
  if (!waterLev) return g;
  const i = Math.round((x - TER.x0) / TER.cell), j = Math.round((y - TER.y0) / TER.cell);
  if (i < 0 || j < 0 || i >= TER.w || j >= TER.h) return g;
  const w = waterLev[j * TER.w + i];
  return w > g ? w : g;
}
// Things that move about at ground level (gifts, deer, kids, debris...) keep their heights above the ground.
// On hills each is lifted to the ground under it just while the frame is drawn
const lifted = new Set();
const lift = (o) => { if (TER) lifted.add(o); return o; };

// ============================================================ pixel font and pixel-art drawing
// The same 5x7 bitmap font as SkyRaider, with a few extra characters. Everything on screen is drawn
// at the game's low pixel resolution and scaled up with hard edges, like SkyRaider's canvas.
const FONT_SRC = {
  A: ".###. #...# #...# ##### #...# #...# #...#", B: "####. #...# #...# ####. #...# #...# ####.",
  C: ".###. #...# #.... #.... #.... #...# .###.", D: "####. #...# #...# #...# #...# #...# ####.",
  E: "##### #.... #.... ####. #.... #.... #####", F: "##### #.... #.... ####. #.... #.... #....",
  G: ".###. #...# #.... #.### #...# #...# .####", H: "#...# #...# #...# ##### #...# #...# #...#",
  I: ".###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.", J: "..### ...#. ...#. ...#. ...#. #..#. .##..",
  K: "#...# #..#. #.#.. ##... #.#.. #..#. #...#", L: "#.... #.... #.... #.... #.... #.... #####",
  M: "#...# ##.## #.#.# #.#.# #...# #...# #...#", N: "#...# #...# ##..# #.#.# #..## #...# #...#",
  O: ".###. #...# #...# #...# #...# #...# .###.", P: "####. #...# #...# ####. #.... #.... #....",
  Q: ".###. #...# #...# #...# #.#.# #..#. .##.#", R: "####. #...# #...# ####. #.#.. #..#. #...#",
  S: ".#### #.... #.... .###. ....# ....# ####.", T: "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..",
  U: "#...# #...# #...# #...# #...# #...# .###.", V: "#...# #...# #...# #...# #...# .#.#. ..#..",
  W: "#...# #...# #...# #.#.# #.#.# #.#.# .#.#.", X: "#...# #...# .#.#. ..#.. .#.#. #...# #...#",
  Y: "#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..", Z: "##### ....# ...#. ..#.. .#... #.... #####",
  0: ".###. #...# #..## #.#.# ##..# #...# .###.", 1: "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.",
  2: ".###. #...# ....# ...#. ..#.. .#... #####", 3: "####. ....# ....# .###. ....# ....# ####.",
  4: "...#. ..##. .#.#. #..#. ##### ...#. ...#.", 5: "##### #.... ####. ....# ....# #...# .###.",
  6: ".###. #.... #.... ####. #...# #...# .###.", 7: "##### ....# ...#. ..#.. .#... .#... .#...",
  8: ".###. #...# #...# .###. #...# #...# .###.", 9: ".###. #...# #...# .#### ....# ....# .###.",
  ":": "..... ..#.. ..#.. ..... ..#.. ..#.. .....", ".": "..... ..... ..... ..... ..... .##.. .##..",
  ",": "..... ..... ..... ..... .##.. ..#.. .#...", "-": "..... ..... ..... .###. ..... ..... .....",
  "+": "..... ..#.. ..#.. ##### ..#.. ..#.. .....", "!": "..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..",
  "?": ".###. #...# ....# ...#. ..#.. ..... ..#..", "/": "....# ....# ...#. ..#.. .#... #.... #....",
  "%": "##..# ##..# ...#. ..#.. .#... #..## #..##", "'": "..#.. ..#.. .#... ..... ..... ..... .....",
  "(": "...#. ..#.. .#... .#... .#... ..#.. ...#.", ")": ".#... ..#.. ...#. ...#. ...#. ..#.. .#...",
  "&": ".##.. #..#. .##.. .#... #.#.# #..#. .##.#", "#": ".#.#. ##### .#.#. .#.#. ##### .#.#. .....",
  "*": "..... #.#.# .###. ##### .###. #.#.# .....", "=": "..... ..... ##### ..... ##### ..... .....",
  "<": "...#. ..#.. .#... #.... .#... ..#.. ...#.", ">": ".#... ..#.. ...#. ....# ...#. ..#.. .#...",
};
const FONT = {};
for (const [ch, src] of Object.entries(FONT_SRC)) FONT[ch] = src.split(" ");
const glyphCache = new Map();
function glyph(ch, color) {
  const key = ch + color;
  let c = glyphCache.get(key);
  if (!c) {
    const rows = FONT[ch] || FONT["?"];
    c = document.createElement("canvas");
    c.width = 5; c.height = 7;
    const g = c.getContext("2d");
    g.fillStyle = color;
    rows.forEach((row, y) => { for (let x = 0; x < 5; x++) if (row[x] === "#") g.fillRect(x, y, 1, 1); });
    glyphCache.set(key, c);
  }
  return c;
}
function cleanText(s) {
  return String(s).toUpperCase().replace(/[·—–]/g, "-").replace(/×/g, "X").replace(/[‘’]/g, "'")
    .replace(/[^A-Z0-9 :.,\-+!?/%'()&#*=<>]/g, "");
}
const textWidth = (str, scale = 1) => Math.max(0, cleanText(str).length * 6 * scale - scale);
// upper-case text with a drop shadow. opts: scale, align ("left" | "center" | "right"), shadow (color or false)
function pxText(g, str, x, y, color, opts = {}) {
  const scale = opts.scale || 1;
  str = cleanText(str);
  let x0 = x;
  if (opts.align === "center") x0 = x - Math.floor(textWidth(str, scale) / 2);
  else if (opts.align === "right") x0 = x - textWidth(str, scale);
  x0 = Math.round(x0); y = Math.round(y);
  const shadow = opts.shadow === undefined ? "#1b1b26" : opts.shadow;
  const passes = shadow ? [[shadow, scale], [color, 0]] : [[color, 0]];
  for (const [col, off] of passes) {
    for (let i = 0; i < str.length; i++) {
      if (str[i] === " ") continue;
      g.drawImage(glyph(str[i], col), x0 + i * 6 * scale + off, y + off, 5 * scale, 7 * scale);
    }
  }
}
// a filled box with a 1-pixel edge
function pxBox(g, x, y, w, h, fill, edge, outer) {
  x = Math.round(x); y = Math.round(y);
  if (outer) { g.fillStyle = outer; g.fillRect(x - 1, y - 1, w + 2, h + 2); }
  g.fillStyle = fill; g.fillRect(x, y, w, h);
  if (edge) {
    g.fillStyle = edge;
    g.fillRect(x, y, w, 1); g.fillRect(x, y + h - 1, w, 1); g.fillRect(x, y, 1, h); g.fillRect(x + w - 1, y, 1, h);
  }
}
// an arrow 11 pixels square pointing at compass angle a (0 = up, clockwise)
function pxArrow(g, x, y, a, color) {
  const c = Math.cos(a), s = Math.sin(a);
  g.fillStyle = color;
  for (let py = 0; py < 11; py++) for (let px = 0; px < 11; px++) {
    const dx = px - 5, dy = py - 5;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;
    const head = ly >= -5.2 && ly <= -0.5 && Math.abs(lx) <= (ly + 5.2) * 0.95;
    const shaft = Math.abs(lx) <= 1.05 && ly > -1 && ly <= 4.6;
    if (head || shaft) g.fillRect(x + px, y + py, 1, 1);
  }
}
// street names abbreviated the way real road signs do it
const ABBR = [[/\bRoad\b/g, "Rd"], [/\bStreet\b/g, "St"], [/\bDrive\b/g, "Dr"], [/\bAvenue\b/g, "Ave"], [/\bLane\b/g, "Ln"],
  [/\bBoulevard\b/g, "Blvd"], [/\bHighway\b/g, "Hwy"], [/\bParkway\b/g, "Pkwy"], [/\bCircle\b/g, "Cir"], [/\bCourt\b/g, "Ct"],
  [/\bTerrace\b/g, "Ter"], [/\bPlace\b/g, "Pl"], [/\bExtension\b/g, "Ext"], [/\bTown Line\b/g, "Town Ln"], [/\bState\b/g, "St"],
  [/\bNortheast\b/g, "NE"], [/\bNorthwest\b/g, "NW"], [/\bSoutheast\b/g, "SE"], [/\bSouthwest\b/g, "SW"],
  [/\bNorth\b/g, "N"], [/\bSouth\b/g, "S"], [/\bEast\b/g, "E"], [/\bWest\b/g, "W"], [/\bCrescent\b/g, "Cres"]];
// a compass word that is the street's whole name ("West Avenue") stays a word: WEST AVE, not W AVE
const COMPASS_NAME = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest) [A-Za-z]+$/;
function abbr(name) {
  let s = name;
  const keep = COMPASS_NAME.test(name) ? name.split(" ")[0] : null;
  for (const [re, to] of ABBR) s = s.replace(re, to);
  return keep ? keep + s.slice(s.indexOf(" ")) : s;
}

// ============================================================ the road network
// Map coordinates are meters: x east, y north, origin at the place's own point (575 Martin Road in Hamlin).
// In the 3D scene, X = x and Z = -y. Headings are compass angles (0 = north, clockwise).
const ROAD_W = [20, 18, 16.4, 14.8, 13.6];   // wide, so there is room to weave
const nodes = [];
for (let i = 0; i < M.nodes.length / 2; i++) {
  nodes.push({ i, x: M.nodes[2 * i], y: M.nodes[2 * i + 1], edges: [], boundary: !!M.boundary[i] });
}
// Santa's port is laid out as it is in Hamlin (these numbers are Hamlin's map), then moved and turned to stand on
// the place's own spot: P.santa.at is where the middle goes, P.santa.turn the turn in degrees, counterclockwise
// Santa's HQ is only out for the Christmas season (PLACES.santaSeason, in places-v2.5.js): out of season
// every town plays as if it had none, and the code waits for next year
const SANTA = !PLACES.santaSeason || !P.santa ? null : P.santa === true ? { at: [-1225, 2390], turn: 0 } : P.santa;
const PORT_O = [-1225, 2390], PORT_T = SANTA ? (SANTA.turn * Math.PI) / 180 : 0, PORT_C = Math.cos(PORT_T), PORT_S = Math.sin(PORT_T);
const portXY = (x, y) => (SANTA ? [SANTA.at[0] + PORT_C * (x - PORT_O[0]) - PORT_S * (y - PORT_O[1]), SANTA.at[1] + PORT_S * (x - PORT_O[0]) + PORT_C * (y - PORT_O[1])] : [x, y]);
const portLocal = (x, y) => { const dx = x - SANTA.at[0], dy = y - SANTA.at[1]; return [PORT_O[0] + PORT_C * dx + PORT_S * dy, PORT_O[1] - PORT_S * dx + PORT_C * dy]; };
const portAng = (a) => a - PORT_T;   // a heading in the layout, turned with it
// the lane's line through the layout, west to east
const PORT_LANE = [[-1335.7, 2413.9], [-1312, 2399], [-1290, 2383], [-1266, 2362], [-1236, 2346], [-1196, 2338], [-1161, 2344], [-1139.3, 2357.7]];
// the spot s meters along the layout's lane from its west end and l to its right, moved to the place's own port
function portBeside(s, l) {
  for (let j = 0; j < PORT_LANE.length - 1; j++) {
    const [ax, ay] = PORT_LANE[j], [bx, by] = PORT_LANE[j + 1], L = Math.hypot(bx - ax, by - ay);
    if (s <= L || j === PORT_LANE.length - 2) { const dx = (bx - ax) / L, dy = (by - ay) / L; return portXY(ax + dx * s + dy * l, ay + dy * s - dx * l); }
    s -= L;
  }
}
// North Pole Lane isn't real. In Hamlin it joins the dead ends of Sandy Harbor and Sandy Shore Drives; elsewhere it
// turns off the street at P.santa.road and runs through the port to a dead end by the water
if (SANTA) {
  const end = (x, y) => nodes.reduce((a, n) => (Math.hypot(n.x - x, n.y - y) < Math.hypot(a.x - x, a.y - y) ? n : a));
  const LANE = PORT_LANE, name = M.names.push("North Pole Lane") - 1;
  if (P.santa === true) {
    const a = end(...LANE[0]), b = end(...LANE[LANE.length - 1]);
    M.edges.push([a.i, b.i, name, 3, 0, [a.x, a.y, ...LANE.slice(1, -1).flat(), b.x, b.y]]);
  } else {
    const lane = LANE.map((q) => portXY(...q)), n = end(...SANTA.road);
    if (Math.hypot(lane[0][0] - n.x, lane[0][1] - n.y) > Math.hypot(lane[lane.length - 1][0] - n.x, lane[lane.length - 1][1] - n.y)) lane.reverse();
    const last = lane[lane.length - 1], d = { i: nodes.length, x: last[0], y: last[1], edges: [], boundary: false };
    nodes.push(d);
    M.edges.push([n.i, d.i, name, 3, 0, [n.x, n.y, ...lane.flat()]]);
  }
}
const edges = M.edges.map((e, i) => {
  const pts = e[5], cum = [0];
  for (let j = 0; j < pts.length - 2; j += 2) cum.push(cum[cum.length - 1] + Math.hypot(pts[j + 2] - pts[j], pts[j + 3] - pts[j + 1]));
  const len = Math.max(cum[cum.length - 1], 0.5);
  let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (let j = 0; j < pts.length; j += 2) {
    minx = Math.min(minx, pts[j]); maxx = Math.max(maxx, pts[j]);
    miny = Math.min(miny, pts[j + 1]); maxy = Math.max(maxy, pts[j + 1]);
  }
  return { i, a: e[0], b: e[1], name: M.names[e[2]] || ((e[7] || 0) & 8 ? "Traffic circle" : "Unnamed road"), ref: (M.names[e[4]] || "").split(";").join("/"), cls: e[3], w: ROAD_W[e[3]],
           oneway: e[6] || 0,   // 1: traffic only from a to b (one side of the divided parkway), -1: only b to a
           flags: e[7] || 0,    // 1: a bridge, 2: a motorway, 4: a tunnel, 8: part of a traffic circle (older map files don't have these)
           pts, cum, len, houses: [], bins: null, minx, miny, maxx, maxy };
});
for (const e of edges) {
  nodes[e.a].edges.push(e.i);
  if (e.b !== e.a) nodes[e.b].edges.push(e.i);
}

// Point on an edge at distance s from its "a" end: [x, y, dirx, diry] (direction a -> b)
function edgeAt(e, s, out) {
  const c = e.cum, p = e.pts;
  s = clamp(s, 0, e.len);
  let lo = 0, hi = c.length - 2;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (c[m] <= s) lo = m; else hi = m - 1;
  }
  const L = (c[lo + 1] - c[lo]) || 1e-6, t = (s - c[lo]) / L;
  const ax = p[2 * lo], ay = p[2 * lo + 1], bx = p[2 * lo + 2], by = p[2 * lo + 3];
  out[0] = ax + (bx - ax) * t; out[1] = ay + (by - ay) * t;
  out[2] = (bx - ax) / L; out[3] = (by - ay) / L;
  return out;
}
// Same, but u is measured along the direction of travel
function travelAt(ei, dir, u, out) {
  const e = edges[ei];
  edgeAt(e, dir > 0 ? u : e.len - u, out);
  if (dir < 0) { out[2] = -out[2]; out[3] = -out[3]; }
  return out;
}
const portLane = SANTA ? edges[edges.length - 1] : { i: -1 };   // a stand-in that no truck is ever on
// the ground Santa's port stands on: no trees, fields or paths
const inPort = (x, y) => {
  if (!SANTA) return false;
  const [lx, ly] = portLocal(x, y);
  return lx > -1304 && lx < -1140 && ly > 2262 && ly < 2512 && (ly < 2350 || lx < -1178);
};
const tmpA = [0, 0, 0, 0], tmpB = [0, 0, 0, 0];

// heading into the node at the end of edge ei, driven in direction dir; and heading out of node n along edge oi
function headIn(ei, dir) {
  const e = edges[ei], node = nodes[dir > 0 ? e.b : e.a];
  travelAt(ei, dir, Math.max(0, e.len - 18), tmpA);
  if (Math.hypot(node.x - tmpA[0], node.y - tmpA[1]) < 0.5) return Math.atan2(tmpA[2], tmpA[3]);
  return Math.atan2(node.x - tmpA[0], node.y - tmpA[1]);
}
function headOut(oi, odir, n) {
  travelAt(oi, odir, Math.min(18, edges[oi].len), tmpB);
  return Math.atan2(tmpB[0] - nodes[n].x, tmpB[1] - nodes[n].y);
}
const CIRCLE = 8;   // edge flag: part of a traffic circle
const outWays = (n, skip) => nodes[n].edges.filter((oi) => oi !== skip).map((oi) => ({ oi, odir: edges[oi].a === n ? 1 : -1 }))
  .filter(({ oi, odir }) => !edges[oi].oneway || odir === edges[oi].oneway);

// Coming up to a traffic circle, every exit is a choice, named for the road it leads to: the truck then goes
// round the circle by itself (each option carries the rest of its route) and leaves where it was told.
// turn is the exit's way relative to the way in, for the sign's arrow; bend is the real turn at each node.
function circleOptions(ei, dir, n, hin) {
  const into = outWays(n, ei).filter((w) => edges[w.oi].flags & CIRCLE);
  if (into.length !== 1) return null;
  const exits = [];
  let path = [], cur = into[0], at = n, prevHead = hin;
  for (let hop = 0; hop < 24; hop++) {
    const bend = wrapAng(headOut(cur.oi, cur.odir, at) - prevHead);
    path.push({ edge: cur.oi, dir: cur.odir, bend, node: at });
    const ce = edges[cur.oi], m = cur.odir > 0 ? ce.b : ce.a, hm = headIn(cur.oi, cur.odir);
    if (m === n) break;   // all the way round
    const ways = outWays(m, cur.oi);
    for (const w of ways) {
      if (edges[w.oi].flags & CIRCLE) continue;
      exits.push({ steps: path.slice(), exit: { edge: w.oi, dir: w.odir, bend: wrapAng(headOut(w.oi, w.odir, m) - hm), node: m } });
    }
    const next = ways.find((w) => edges[w.oi].flags & CIRCLE);
    if (!next) break;
    cur = next; at = m; prevHead = hm;
  }
  if (!exits.length) return null;
  const COMPASS = ["NORTH", "EAST", "SOUTH", "WEST"];
  return exits.map(({ steps, exit }, k, all) => {
    const o = edges[exit.edge], h = headOut(exit.edge, exit.dir, exit.node), turn = wrapAng(h - hin);
    // two exits onto the same road (on toward town, or back the way you came): say which way each one goes
    const twin = all.some((q, j) => j !== k && edges[q.exit.edge].name === o.name);
    const ref = twin ? [o.ref, COMPASS[((Math.round(h / (Math.PI / 2)) % 4) + 4) % 4]].filter(Boolean).join(" ") : o.ref;
    let route = [{ ...exit, turn: exit.bend, name: o.name, ref, route: null }];
    for (let j = steps.length - 1; j >= 1; j--) route = [{ ...steps[j], turn: steps[j].bend, name: o.name, ref, route }];
    return { ...steps[0], turn, name: o.name, ref, route, circle: true };
  });
}
// the choices once on a planned route round a circle: just the next piece of it
function routeAhead(route) {
  const r = route[0];
  return { node: r.node, list: [r], def: r, boundary: false, hop: false, route: true };
}

// The choices at the node ahead, sorted left to right. turn > 0 is a right turn.
function nodeOptions(ei, dir) {
  const e = edges[ei], n = dir > 0 ? e.b : e.a, node = nodes[n];
  const hin = headIn(ei, dir);
  const list = [];
  const circ = !(e.flags & CIRCLE) && circleOptions(ei, dir, n, hin);
  if (circ) list.push(...circ);
  else for (const oi of node.edges) {
    if (oi === ei) continue;
    const o = edges[oi], odir = o.a === n ? 1 : -1;
    if (o.oneway && odir !== o.oneway) continue;   // no going the wrong way down one side of a divided road
    list.push({ edge: oi, dir: odir, turn: wrapAng(headOut(oi, odir, n) - hin), name: o.name, ref: o.ref, node: n });
  }
  // the end of one side of a divided road, at the edge of the map: cross over to the start of the other side
  let hop = false;
  if (!list.length && e.oneway) {
    let best = null, bd = 120;
    for (const o of edges) {
      if (!o.oneway || o === e) continue;
      const st = nodes[o.oneway > 0 ? o.a : o.b], d = Math.hypot(st.x - node.x, st.y - node.y) - (o.name === e.name ? 50 : 0);
      if (d < bd) { bd = d; best = o; }
    }
    if (best) { list.push({ edge: best.i, dir: best.oneway, turn: Math.PI, name: best.name, ref: best.ref, node: n }); hop = true; }
  }
  list.sort((p, q) => p.turn - q.turn);
  let def = null;
  for (const o of list) {
    const same = o.name === e.name && Math.abs(o.turn) < 1.75;
    const score = Math.abs(o.turn) - (same ? 1.2 : 0);
    if (!def || score < def.score) def = { o, score };
  }
  return { node: n, list, def: def ? def.o : null, boundary: node.boundary, hop };
}

// ============================================================ grids for scenery placement
const RG = 50;
const roadGrid = new Map();
const gk = (ix, iy) => (ix + 2000) * 8192 + (iy + 2000);
for (const e of edges) {
  const p = e.pts, hw = e.w / 2, m = hw + 60;
  for (let j = 0; j < p.length - 2; j += 2) {
    const seg = [p[j], p[j + 1], p[j + 2], p[j + 3], hw, e.i, e.cum[j / 2]];
    const x0 = Math.floor((Math.min(p[j], p[j + 2]) - m) / RG), x1 = Math.floor((Math.max(p[j], p[j + 2]) + m) / RG);
    const y0 = Math.floor((Math.min(p[j + 1], p[j + 3]) - m) / RG), y1 = Math.floor((Math.max(p[j + 1], p[j + 3]) + m) / RG);
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) {
      const k = gk(ix, iy);
      let a = roadGrid.get(k);
      if (!a) roadGrid.set(k, (a = []));
      a.push(seg);
    }
  }
}
// distance from the nearest road's edge (accurate up to about 60 m, else 99)
function roadDist(x, y) {
  const a = roadGrid.get(gk(Math.floor(x / RG), Math.floor(y / RG)));
  if (!a) return 99;
  let best = 99;
  for (const s of a) {
    const dx = s[2] - s[0], dy = s[3] - s[1];
    const L2 = dx * dx + dy * dy || 1e-9;
    const t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / L2, 0, 1);
    const d = Math.hypot(x - s[0] - dx * t, y - s[1] - dy * t) - s[4];
    if (d < best) best = d;
  }
  return best;
}

// the nearest road to a point: its edge, how far along it, and how far right (+) of its line; or null
// With yaw, only roads running within about 50 degrees of that heading (either way along them) count
function nearestRoad(x, y, yaw) {
  const a = roadGrid.get(gk(Math.floor(x / RG), Math.floor(y / RG)));
  if (!a) return null;
  let best = null, bd = 1e9;
  for (const s of a) {
    const dx = s[2] - s[0], dy = s[3] - s[1], L = Math.hypot(dx, dy) || 1e-6;
    if (yaw !== undefined && Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dy) < 0.64 * L) continue;
    const t = clamp(((x - s[0]) * dx + (y - s[1]) * dy) / (L * L), 0, 1);
    const ox = x - s[0] - dx * t, oy = y - s[1] - dy * t, d = Math.hypot(ox, oy) - s[4];
    if (d < bd) { bd = d; best = { ei: s[5], s: s[6] + t * L, lat: (ox * dy - oy * dx) / L, hw: s[4], d, h: Math.atan2(dx, dy) }; }
  }
  return best;
}

// ---- real buildings: places/<id>/buildings.js, written by tools/build-buildings.py ----
const BD = window.PLOW_BUILDINGS, blds = [];
for (let o = 0, i = 0; i < BD.count; i++) {
  const d = BD.data, n = d[o + 14], q = {
    i, x: d[o] / 10, y: d[o + 1] / 10, ang: d[o + 2] / 1000, kind: BD.kinds[d[o + 3]], style: BD.styles[d[o + 4]], wall: d[o + 5], st: d[o + 6], fl: d[o + 7], h: d[o + 8],
    dx: d[o + 9] / 10, dz: d[o + 10] / 10, gx: d[o + 11] / 10, gz: d[o + 12] / 10, gw: d[o + 13] / 10, rects: [], signs: [], lane: null,
  };
  o += 15;
  for (let k = 0; k < n; k++, o += 4) q.rects.push([d[o] / 10, d[o + 1] / 10, d[o + 2] / 10, d[o + 3] / 10]);
  q.id = q.h >= 0 ? "h" + q.h : "u" + i;
  blds.push(q);
}
for (const [i, cat, text] of BD.signs) blds[i].signs.push([cat, text]);
// the yacht club by its real name
if (HAMLIN) for (const q of blds) if (Math.hypot(q.x + 1319.5, q.y - 2359.4) < 3) q.signs = [["fun", "BROCKPORT YACHT CLUB"]];
// a neon sign out front of 328 Lake Road East Fork: the building nearest its address point
if (HAMLIN) {
  let best = null, bd = 45;
  for (const q of blds) { const d = Math.hypot(q.x + 2045.9, q.y - 998.8); if (d < bd) { bd = d; best = q; } }
  if (best) best.neon = "NUTS CORNER";
}
M.pois = M.pois.filter((p, i) => !BD.drop.includes(i));   // these have their real buildings now
// the churches, for their bells: the landmarks, and the real church buildings (one of each spot)
const CHURCHES = [];
for (const [x, y] of [...M.pois.filter((p) => p[0] === "church").map((p) => [p[1], p[2]]), ...blds.filter((q) => q.kind === "church").map((q) => [q.x, q.y])])
  if (!CHURCHES.some((c) => Math.hypot(c.x - x, c.y - y) < 60)) CHURCHES.push({ x, y });

// houses: [x, y, facing, edge, s, side, distance to road] per house
const HS = 7, H = M.houses, NH = H.length / HS;
for (const q of blds) {
  const s = Math.sin(q.ang), c = Math.cos(q.ang), at = (lx, lz) => [q.x + lx * c - lz * s, q.y - lx * s - lz * c];
  if (q.h >= 0) { H[q.h * HS] = q.x; H[q.h * HS + 1] = q.y; H[q.h * HS + 2] = q.ang; }
  // the driveway, or a shop's parking lot: straight out of the front until it meets the road
  const shop = !["house", "garage", "shed", "barn", "plain"].includes(q.kind);
  if (q.kind !== "house" && !shop) continue;
  const front = Math.min(...q.rects.map((r) => r[1] - r[3] / 2)), x0 = Math.min(...q.rects.map((r) => r[0] - r[2] / 2)), x1 = Math.max(...q.rects.map((r) => r[0] + r[2] / 2));
  const lx = shop ? (x0 + x1) / 2 : q.dx, lz = shop ? front : q.dz;
  for (let d = 1; d < (shop ? 130 : 160); d += 1.5) {
    const p = at(lx, lz - d);
    if (roadDist(...p) > 0.6) continue;
    q.lane = [lx, lz - d / 2, shop ? clamp(x1 - x0, 7, 34) : 3.6, d];
    const r = nearestRoad(...p);
    // the mailbox stands by the driveway
    if (q.h >= 0 && r && r.ei === H[q.h * HS + 3]) H[q.h * HS + 4] = clamp(r.s + 3.2, 0, edges[r.ei].len);
    break;
  }
  // no road straight ahead: a shop still gets somewhere to park
  if (q.kind === "store" && !q.lane) q.lane = [lx, lz - 22, clamp(x1 - x0, 7, 60), 44];
}
const BG = 50, bldGrid = new Map();
for (const q of blds) {
  // every square it or its driveway, or the 30 m around them, might touch
  const parts = q.lane ? [...q.rects, q.lane] : q.rects, s = Math.sin(q.ang), c = Math.cos(q.ang), seen = new Set();
  for (const [x, z, w, d] of parts) for (let t = -d / 2; t <= d / 2 + 0.1; t += Math.max(1, Math.min(25, d / 2))) {
    const X = q.x + x * c - (z + t) * s, Y = q.y - x * s - (z + t) * c, m = 43 + w / 2;
    for (let ix = Math.floor((X - m) / BG); ix <= Math.floor((X + m) / BG); ix++) for (let iy = Math.floor((Y - m) / BG); iy <= Math.floor((Y + m) / BG); iy++) seen.add(gk(ix, iy));
  }
  for (const k of seen) { const a = bldGrid.get(k); if (a) a.push(q); else bldGrid.set(k, [q]); }
}
// how far a spot is from the nearest building or driveway (good to about 30 m, else 99)
function bldDist(x, y, but = null) {
  let best = 99;
  for (const q of bldGrid.get(gk(Math.floor(x / BG), Math.floor(y / BG))) || []) {
    if (q === but) continue;
    const s = Math.sin(q.ang), c = Math.cos(q.ang), ex = x - q.x, ey = y - q.y, lx = ex * c - ey * s, lz = -ex * s - ey * c;
    for (const [rx, rz, w, d] of q.lane ? [...q.rects, q.lane] : q.rects) best = Math.min(best, Math.hypot(Math.max(0, Math.abs(lx - rx) - w / 2), Math.max(0, Math.abs(lz - rz) - d / 2)));
  }
  return best;
}
// is a spot inside a building (or within pad meters of one), other than `but`? Walls only, not driveways.
// The building it's in, or null
function inBuilding(x, y, but = null, pad = 0) {
  for (const q of bldGrid.get(gk(Math.floor(x / BG), Math.floor(y / BG))) || []) {
    if (q === but) continue;
    const s = Math.sin(q.ang), c = Math.cos(q.ang), ex = x - q.x, ey = y - q.y, lx = ex * c - ey * s, lz = -ex * s - ey * c;
    for (const [rx, rz, w, d] of q.rects) if (Math.abs(lx - rx) < w / 2 + pad && Math.abs(lz - rz) < d / 2 + pad) return q;
  }
  return null;
}
// about how tall a building is, roof and all, to keep a sign up above it
const bldTop = (q) => (q.kind === "barn" || q.kind === "church" ? 12 : 3 * Math.max(1, q.st) + 4);
const HG = 40, houseGrid = new Map();
for (let i = 0; i < NH; i++) {
  const k = gk(Math.floor(H[i * HS] / HG), Math.floor(H[i * HS + 1] / HG));
  let a = houseGrid.get(k);
  if (!a) houseGrid.set(k, (a = []));
  a.push(i);
  edges[H[i * HS + 3]].houses.push(i);
}
function housesNear(x, y, r, fn) {
  const x0 = Math.floor((x - r) / HG), x1 = Math.floor((x + r) / HG), y0 = Math.floor((y - r) / HG), y1 = Math.floor((y + r) / HG);
  for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) {
    const a = houseGrid.get(gk(ix, iy));
    if (a) for (const i of a) fn(i);
  }
}
// ---- the places a shift can start, from places-v2.5.js ----
// Each has the truck's parking spot and heading. In Hamlin, 575 Martin Road's is its driveway, filled in when the
// house is built, and the other two get their own buildings, added to the landmarks here. Elsewhere a start
// is a spot on a named road, facing a compass heading.
const STARTS = P.starts.map((s) => ({ ...s, drive: null }));
const clearings = [];   // [x, y, radius]: no trees here
for (const [kind, x, y, a] of M.pois) if (kind === "fuel") for (const d of [0, 24, 44]) clearings.push([x + Math.sin(a) * d, y + Math.cos(a) * d, d ? 15 : 20]);
let hwyHouse = -1;      // the plain house the highway garage stands in for
for (const st of STARTS) {
  if (!st.road) continue;
  // on the named road, at its point nearest the spot, pointing whichever way along it is closer to the heading
  let best = null, bd = 1e9;
  for (const e of edges) {
    if (e.name !== st.road) continue;
    const p = e.pts;
    for (let j = 0; j < p.length - 2; j += 2) {
      const dx = p[j + 2] - p[j], dy = p[j + 3] - p[j + 1], L2 = dx * dx + dy * dy || 1e-9;
      const t = clamp(((st.x - p[j]) * dx + (st.y - p[j + 1]) * dy) / L2, 0, 1), d = Math.hypot(p[j] + dx * t - st.x, p[j + 1] + dy * t - st.y);
      if (d < bd) { bd = d; best = { e, s: e.cum[j / 2] + t * Math.sqrt(L2) }; }
    }
  }
  if (!best) best = { e: edges[nearestRoad(st.x, st.y).ei], s: nearestRoad(st.x, st.y).s };
  const s = clamp(best.s, Math.min(30, best.e.len / 2), Math.max(best.e.len - 30, best.e.len / 2)), a = edgeAt(best.e, s, [0, 0, 0, 0]);
  let yaw = Math.atan2(a[2], a[3]);
  if (Math.cos(yaw - (st.heading || 0)) < 0) yaw = wrapAng(yaw + Math.PI);
  st.drive = { x: a[0], y: a[1], yaw, straight: true, edge: best.e.i, s, gap: 8 };
}
if (HAMLIN) {
  // 91 Railroad Ave is past the dead end of the road, so the yard opens straight onto it
  const MAST = [-3150.4, -3014.2];
  let bd = 1e9;
  for (let i = 0; i < NH; i++) { const d = Math.hypot(H[i * HS] - MAST[0], H[i * HS + 1] - MAST[1]); if (d < bd) { bd = d; hwyHouse = i; } }
  const e = edges[H[hwyHouse * HS + 3]], a = edgeAt(e, 0, [0, 0, 0, 0]);
  const at = (f, l) => [a[0] + a[2] * f + a[3] * l, a[1] + a[3] * f - a[2] * l];   // forward along the road, right of it
  const yaw = Math.atan2(a[2], a[3]), p = at(-40, 0), g = at(-14, -24);   // the garage is to the left, ahead of the truck, where the player can see it
  STARTS[1].drive = { x: p[0], y: p[1], yaw, straight: true, edge: e.i, gap: 40 };
  M.pois.push(["highway", g[0], g[1], yaw + Math.PI / 2, "Hamlin Highway Department", MAST]);
  for (let f = -70; f <= 0; f += 14) clearings.push([...at(f, 0), 24], [...at(f, -24), 18]);
  e.houses = e.houses.filter((h) => h !== hwyHouse);

  // Hamlin Beach State Park, 43 21'07.1"N 77 57'00.8"W: on Park Service Road itself, pointing north
  const q = nearestRoad(-6008.2, 2435.3), b = edgeAt(edges[q.ei], q.s, [0, 0, 0, 0]);
  const spot = (f, l) => [b[0] + b[2] * f + b[3] * l, b[1] + b[3] * f - b[2] * l];   // forward along the road, right of it
  const north = Math.atan2(b[2], b[3]), v = spot(30, 24);
  STARTS[2].drive = { x: b[0], y: b[1], yaw: north, straight: true, edge: q.ei, s: q.s, gap: 8 };
  M.pois.push(["beach", v[0], v[1], north - Math.PI / 2, "Hamlin Beach State Park"]);   // to the right, ahead, facing the road
  clearings.push([...spot(10, 14), 14], [...v, 24], [...spot(24, -14), 8]);
}
let startAt = clamp(+(store(KEY("start")) || 0) | 0, 0, STARTS.length - 1);
// where the title screen looks: home in Hamlin, or the first start
const homeXY = () => (M.home >= 0 ? [H[M.home * HS], H[M.home * HS + 1]] : [STARTS[0].drive.x, STARTS[0].drive.y]);

function pointInPoly(x, y, f) {
  let inside = false;
  for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
    const xi = f[i], yi = f[i + 1], xj = f[j], yj = f[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
let lakeMinY = 1e9;
for (let i = 1; i < M.lake.length; i += 2) lakeMinY = Math.min(lakeMinY, M.lake[i]);
// water the map doesn't outline but the heights show (Sandy Creek's inlet in Hamlin): it joins the rest, at its level
if (TER && TER.water) {
  const n0 = (M.water || []).length;
  M.water = [...(M.water || []), ...TER.water];
  TER.levels = [...(TER.levels || []).slice(0, n0), ...TER.water.map(() => TER.waterLevel)];
}
// lakes, ponds and rivers (newer map files): each a ring of x, y with its box, on a grid for quick lookups
const WATER = (M.water || []).map((f, i) => {
  let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (let k = 0; k < f.length; k += 2) { minx = Math.min(minx, f[k]); maxx = Math.max(maxx, f[k]); miny = Math.min(miny, f[k + 1]); maxy = Math.max(maxy, f[k + 1]); }
  return { i, f, minx, miny, maxx, maxy };
});
const WG = 200, waterGrid = new Map();
for (const w of WATER) for (let ix = Math.floor(w.minx / WG); ix <= Math.floor(w.maxx / WG); ix++) for (let iy = Math.floor(w.miny / WG); iy <= Math.floor(w.maxy / WG); iy++) {
  const k = (ix + 2000) * 8192 + (iy + 2000), a = waterGrid.get(k);
  if (a) a.push(w); else waterGrid.set(k, [w]);
}
function waterAt(x, y) {
  for (const w of waterGrid.get((Math.floor(x / WG) + 2000) * 8192 + (Math.floor(y / WG) + 2000)) || []) {
    if (x >= w.minx && x <= w.maxx && y >= w.miny && y <= w.maxy && pointInPoly(x, y, w.f)) return w;
  }
  return null;
}
const inLake = (x, y) => (y > lakeMinY - 5 && pointInPoly(x, y, M.lake)) || !!waterAt(x, y);
// buildings where Santa's port stands (the shop at 8 Lake Road East Fork, in Hamlin), or out on water traced from
// the heights, make way: they aren't drawn, and their mailboxes and driveways go with them
{
  const gone = new Set();
  for (const q of blds) if (inPort(q.x, q.y) || (TER && TER.water && waterAt(q.x, q.y))) { q.gone = true; if (q.h >= 0) gone.add(q.h); }
  if (gone.size) for (const e of edges) e.houses = e.houses.filter((h) => !gone.has(h));
}
if (TER && TER.levels && WATER.length) {
  // fill each lake's rows of grid points with its ice height, row by row across its outline
  waterLev = new Float32Array(TER.w * TER.h).fill(NaN);
  for (const wa of WATER) {
    const lev = TER.levels[wa.i];
    if (lev === null || lev === undefined) continue;
    const f = wa.f, j0 = Math.max(0, Math.ceil((wa.miny - TER.y0) / TER.cell)), j1 = Math.min(TER.h - 1, Math.floor((wa.maxy - TER.y0) / TER.cell));
    for (let j = j0; j <= j1; j++) {
      const y = TER.y0 + j * TER.cell, xs = [];
      for (let a = 0, b = f.length - 2; a < f.length; b = a, a += 2) {
        const ya = f[a + 1], yb = f[b + 1];
        if ((ya > y) !== (yb > y)) xs.push(f[a] + ((y - ya) * (f[b] - f[a])) / (yb - ya));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let i = Math.max(0, Math.ceil((xs[k] - TER.x0) / TER.cell)); i <= Math.min(TER.w - 1, Math.floor((xs[k + 1] - TER.x0) / TER.cell)); i++) waterLev[j * TER.w + i] = lev + 0.05;
      }
    }
  }
}

const woods = M.woods.map(([orchard, f]) => {
  let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (let i = 0; i < f.length; i += 2) {
    minx = Math.min(minx, f[i]); maxx = Math.max(maxx, f[i]);
    miny = Math.min(miny, f[i + 1]); maxy = Math.max(maxy, f[i + 1]);
  }
  return { orchard, f, minx, miny, maxx, maxy };
});

// ============================================================ three.js setup
const canvas = document.getElementById("scene");
// The 3D view is drawn small (about 200-260 lines) and scaled up with hard pixel edges. A finishing
// pass then adds dark ink outlines and cuts the colors down with ordered dithering, for a 16-bit
// pixel-art look to match SkyRaider.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.localClippingEnabled = true;   // lets the plow carve a channel through a drift
let PIX = 3;   // screen pixels per pixel of the 3D view
// screen (CSS) pixels per HUD pixel: the same as PIX, except on phones, where the labels are drawn on a finer grid
// (about 3/4 the size, still a whole number of the phone's own pixels each) to leave more of the view clear
let HPX = 3;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 1800);
const canDepth = renderer.capabilities.isWebGL2 || renderer.extensions.has("WEBGL_depth_texture");
// with a stencil, for filling in the cut faces of a drift the plow carves through
const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: true });
if (canDepth) {
  rt.depthTexture = new THREE.DepthTexture(4, 4);
  rt.depthTexture.format = THREE.DepthStencilFormat;
  rt.depthTexture.type = THREE.UnsignedInt248Type;
}
const postMat = new THREE.ShaderMaterial({
  uniforms: {
    tColor: { value: rt.texture }, tDepth: { value: rt.depthTexture || null }, uRes: { value: new THREE.Vector2(4, 4) },
    uNear: { value: 1 }, uFar: { value: 1800 }, uLevels: { value: 7 }, uInk: { value: new THREE.Color(0x1b1b26) },
    uOutline: { value: canDepth ? 1 : 0 },
  },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `
    uniform sampler2D tColor, tDepth; uniform vec2 uRes; uniform float uNear, uFar, uLevels, uOutline; uniform vec3 uInk;
    varying vec2 vUv;
    float invDepth(vec2 uv) {
      float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
      return (uFar + uNear - z * (uFar - uNear)) / (2.0 * uNear * uFar);   // 1 / distance: flat across any plane
    }
    float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
    void main() {
      vec3 c = texture2D(tColor, vUv).rgb;
      if (uOutline > 0.5) {
        vec2 px = 1.0 / uRes;
        float w = invDepth(vUv);
        float lap = invDepth(vUv + vec2(px.x, 0.0)) + invDepth(vUv - vec2(px.x, 0.0))
                  + invDepth(vUv + vec2(0.0, px.y)) + invDepth(vUv - vec2(0.0, px.y)) - 4.0 * w;
        float d = 1.0 / w;
        // ink where this pixel sits in front of something much farther away: the outline of an object
        float edge = step(0.3, -lap / w) * (1.0 - smoothstep(180.0, 320.0, d));
        c = mix(c, uInk + c * 0.15, edge * 0.9);
      }
      // fewer colors, with an ordered dither between the bands
      c = pow(max(c, 0.0), vec3(1.0 / 1.35));
      c = floor(c * (uLevels - 1.0) + bayer4(gl_FragCoord.xy)) / (uLevels - 1.0);
      c = pow(clamp(c, 0.0, 1.0), vec3(1.35));
      gl_FragColor = vec4(c, 1.0);
    }`,
  depthTest: false, depthWrite: false,
});
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
scene.fog = new THREE.Fog(0x9aa3c0, 90, 560);

const hemi = new THREE.HemisphereLight(0xc8d4ff, 0x6a78a0, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc9a0, 0.6);
sun.position.set(-300, 120, 200);
scene.add(sun);

// ---- textures drawn on canvases ----
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.magFilter = THREE.NearestFilter;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const snowTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#eef3f9"; g.fillRect(0, 0, w, h);
  const r = mulberry32(7);
  for (let i = 0; i < 2600; i++) {
    const v = 225 + r() * 30 | 0;
    g.fillStyle = `rgba(${v - 8},${v - 3},${v + 5},${0.25 + r() * 0.3})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2);
  }
}, true);
snowTex.repeat.set(700, 700);
const roadTex = canvasTex(64, 256, (g, w, h) => {
  g.fillStyle = "#d3dbe7"; g.fillRect(0, 0, w, h);
  const r = mulberry32(3);
  // drifted patches of fresh snow across the packed snow
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(250,252,255,${0.35 + r() * 0.4})`;
    g.beginPath();
    g.ellipse(r() * w, r() * h, 6 + r() * 16, 3 + r() * 9, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(160,172,192,${r() * 0.3})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 2 + r() * 6);
  }
  // faint tire tracks
  for (const cx of [0.3, 0.38, 0.62, 0.7]) {
    g.fillStyle = "rgba(140,154,178,0.35)";
    g.fillRect(cx * w - 1.5, 0, 3, h);
  }
}, true);
const dotTex = canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.25, "rgba(255,255,255,0.85)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});
const shadowTex = canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, "rgba(0,0,20,0.5)");
  gr.addColorStop(1, "rgba(0,0,20,0)");
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
});

// ---- materials ----
const matSolid = new THREE.MeshLambertMaterial({ vertexColors: true });
const matGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
const lightUniforms = {
  uTime: { value: 0 }, uScale: { value: 400 }, uSize: { value: 0.75 }, uMap: { value: dotTex },
  uFogNear: { value: 90 }, uFogFar: { value: 560 }, uBright: { value: 1 },
};
const matLights = new THREE.ShaderMaterial({
  uniforms: lightUniforms,
  vertexShader: `
    uniform float uTime, uScale, uSize;
    attribute vec3 aColor; attribute float aPhase;
    varying vec3 vColor; varying float vDepth, vTw;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float tw = 0.62 + 0.38 * sin(uTime * (1.3 + aPhase * 1.7) + aPhase * 6.2831);
      vTw = tw; vColor = aColor; vDepth = -mv.z;
      gl_PointSize = max(1.0, uSize * (0.75 + 0.35 * tw) * uScale / -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform sampler2D uMap; uniform float uFogNear, uFogFar, uBright;
    varying vec3 vColor; varying float vDepth, vTw;
    void main() {
      float a = texture2D(uMap, gl_PointCoord).a;
      float f = 1.0 - smoothstep(uFogNear, uFogFar, vDepth);
      gl_FragColor = vec4(vColor * a * (0.55 + 0.65 * vTw) * f * uBright, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});

// ============================================================ merged-geometry builder
// Scenery and objects are built from boxes, prisms, cylinders, cones and spheres with their colors
// baked into the vertices, then merged so a whole chunk of houses and trees is one draw call.
function tpl(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  return { p: g.attributes.position.array, n: g.attributes.normal.array };
}
function prismTpl() {
  // gable roof shape: ridge along X at the top, base 1 wide in Z at the bottom
  const A = [-0.5, -0.5, -0.5], B = [0.5, -0.5, -0.5], C = [0.5, 0.5, 0], D = [-0.5, 0.5, 0], E = [-0.5, -0.5, 0.5], F = [0.5, -0.5, 0.5];
  const tris = [[A, C, B], [A, D, C], [E, F, C], [E, C, D], [A, E, D], [B, C, F]];
  const p = [], n = [];
  for (const [a, b, c] of tris) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3 + 0.17, cz = (a[2] + b[2] + c[2]) / 3;
    let pts = [a, b, c];
    if (nx * cx + ny * cy + nz * cz < 0) { pts = [a, c, b]; nx = -nx; ny = -ny; nz = -nz; }
    const L = Math.hypot(nx, ny, nz);
    for (const q of pts) { p.push(...q); n.push(nx / L, ny / L, nz / L); }
  }
  return { p: new Float32Array(p), n: new Float32Array(n) };
}
// a ragged row of leaves: tall triangles along X, seen from both sides
function zigTpl() {
  const p = [], n = [];
  for (let i = 0; i < 4; i++) {
    const x0 = -0.5 + i * 0.25 - 0.06, x1 = x0 + 0.37, xm = (x0 + x1) / 2 + (i % 2 ? 0.03 : -0.04), top = i % 2 ? 0.86 : 1, z = i % 2 ? 0.5 : -0.5;
    p.push(x0, 0, z, x1, 0, z, xm, top, 0, x1, 0, z, x0, 0, z, xm, top, 0);
    for (let k = 0; k < 3; k++) n.push(0, 0.6, 0.8);
    for (let k = 0; k < 3; k++) n.push(0, 0.6, -0.8);
  }
  return { p: new Float32Array(p), n: new Float32Array(n) };
}
// cones and domes come with zero-area triangles at their tips, which draw nothing: leave them out
function trimTpl(t) {
  const p = [], n = [], d = (a, b) => Math.hypot(t.p[a] - t.p[b], t.p[a + 1] - t.p[b + 1], t.p[a + 2] - t.p[b + 2]);
  for (let i = 0; i < t.p.length; i += 9) {
    if (Math.min(d(i, i + 3), d(i + 3, i + 6), d(i + 6, i)) < 1e-5) continue;
    p.push(...t.p.slice(i, i + 9)); n.push(...t.n.slice(i, i + 9));
  }
  return { p: new Float32Array(p), n: new Float32Array(n) };
}
const T = {
  box: tpl(new THREE.BoxGeometry(1, 1, 1)),
  cyl: tpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 8)),
  cyl12: tpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 12)),
  cone: tpl(new THREE.ConeGeometry(0.5, 1, 8)),
  sph: tpl(new THREE.IcosahedronGeometry(0.5, 0)),
  sph1: tpl(new THREE.IcosahedronGeometry(0.5, 1)),
  prism: prismTpl(),
  // cheap shapes for the thousands of plants in the fields and forests
  spike: tpl(new THREE.ConeGeometry(0.5, 1, 5, 1, true)),
  dome: tpl(new THREE.SphereGeometry(0.5, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2)),
  zig: zigTpl(),
};
for (const k in T) T[k] = trimTpl(T[k]);
const colorCache = new Map();
function rgb(hex) {
  let c = colorCache.get(hex);
  if (!c) {
    const k = new THREE.Color(hex);
    c = [k.r, k.g, k.b];
    colorCache.set(hex, c);
  }
  return c;
}

class Builder {
  // lift: scenery out in the world, where each frame stands on the ground under its origin (on hills), or
  // at the height in hold, so a whole building stands level. gnd is the ground the current frame is on
  constructor(lift) {
    this.p = []; this.n = []; this.c = [];
    this.lift = !!(lift && TER); this.hold = null; this.gnd = 0;
    this.frame(0, 0, 0, 0);
  }
  frame(x, y, z, rot) {
    this.gnd = !this.lift ? 0 : this.hold !== null ? this.hold : groundH(x, -z);
    this.fx = x; this.fy = y + this.gnd; this.fz = z;
    this.fc = Math.cos(rot); this.fs = Math.sin(rot);
    return this;
  }
  // world position of a point in the current frame
  wp(lx, ly, lz) {
    return [this.fx + lx * this.fc + lz * this.fs, this.fy + ly, this.fz - lx * this.fs + lz * this.fc];
  }
  add(t, lx, ly, lz, sx, sy, sz, color, ry = 0, rx = 0) {
    const col = typeof color === "number" ? rgb(color) : color;
    const cr = Math.cos(ry), sr = Math.sin(ry), cx = Math.cos(rx), sx_ = Math.sin(rx);
    const { fc, fs, fx, fy, fz } = this;
    const P = this.p, N = this.n, C = this.c, tp = t.p, tn = t.n;
    for (let i = 0; i < tp.length; i += 3) {
      // scale
      let x = tp[i] * sx, y = tp[i + 1] * sy, z = tp[i + 2] * sz;
      let nx = tn[i] / sx, ny = tn[i + 1] / sy, nz = tn[i + 2] / sz;
      // tilt about X
      if (rx) {
        const y2 = y * cx - z * sx_, z2 = y * sx_ + z * cx; y = y2; z = z2;
        const ny2 = ny * cx - nz * sx_, nz2 = ny * sx_ + nz * cx; ny = ny2; nz = nz2;
      }
      // turn about Y, then move into place
      let x2 = x * cr + z * sr, z2 = -x * sr + z * cr;
      x = x2 + lx; z = z2 + lz; y += ly;
      let nx2 = nx * cr + nz * sr, nz3 = -nx * sr + nz * cr;
      // then the frame
      P.push(fx + x * fc + z * fs, fy + y, fz - x * fs + z * fc);
      const L = Math.hypot(nx2, ny, nz3) || 1;
      nx2 /= L; ny /= L; nz3 /= L;
      N.push(nx2 * fc + nz3 * fs, ny, -nx2 * fs + nz3 * fc);
      C.push(col[0], col[1], col[2]);
    }
    return this;
  }
  geometry() {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat) {
    const g = this.geometry();
    return g ? new THREE.Mesh(g, mat) : null;
  }
}

// Christmas-light strings: points that twinkle, drawn with the additive light shader
class Lights {
  constructor() { this.p = []; this.c = []; this.ph = []; }
  add(x, y, z, hex) {
    const c = rgb(hex);
    this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]); this.ph.push(Math.random());
  }
  // a string from local point a to b in builder b's frame
  line(b, ax, ay, az, bx, by, bz, gap, set, rnd) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.round(L / gap));
    const off = Math.floor(rnd() * set.length);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = b.wp(lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t));
      this.add(w[0], w[1], w[2], set[(i + off) % set.length]);
    }
  }
  points() {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("aColor", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("aPhase", new THREE.Float32BufferAttribute(this.ph, 1));
    g.computeBoundingSphere();
    return new THREE.Points(g, matLights);
  }
}
const LIGHT_SETS = [
  [0xff3030, 0x30ff50, 0x4070ff, 0xffd020, 0xff8020],
  [0xffe2a0],
  [0x70b8ff, 0xe8f4ff],
  [0xff3030, 0xffffff],
  [0xff3030, 0x30ff50],
  [0xff3030, 0x30ff50, 0x4070ff, 0xffd020, 0xff8020],
];

// ============================================================ static world: ground, lake, roads
const SNOW = 0xf3f7fc, SNOW2 = 0xe2e9f2;
const matGround = new THREE.MeshLambertMaterial({ color: 0xdfe6f1, map: snowTex });
const matRoad = new THREE.MeshLambertMaterial({ map: roadTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
const matWater = new THREE.MeshLambertMaterial({ color: 0x9fb6cc, emissive: 0x0a1426 });
const SNOW_UV = 30000 / 700;   // meters per repeat of the snow texture
if (TER) {
  // On hills the ground near the truck is built chunk by chunk (see groundMesh). Farther off, one coarse
  // mesh of the whole grid, kept a little under the fine one: every 4th point, at the lowest of those around it
  const S = 4, w = TER.w, h = TER.h, gw = Math.floor((w - 1) / S) + 1, gh = Math.floor((h - 1) / S) + 1, pos = [], uv = [], idx = [];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    let lo = 1e9;
    for (let b = Math.max(0, j * S - S); b <= Math.min(h - 1, j * S + S); b++) for (let a = Math.max(0, i * S - S); a <= Math.min(w - 1, i * S + S); a++) lo = Math.min(lo, TER.z[b * w + a]);
    const x = TER.x0 + i * S * TER.cell, y = TER.y0 + j * S * TER.cell;
    pos.push(x, lo - 1.5, -y); uv.push(x / SNOW_UV, y / SNOW_UV);
  }
  for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) { const a = j * gw + i; idx.push(a, a + 1, a + gw, a + 1, a + gw + 1, a + gw); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, matGround));
} else {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000, 100, 100), matGround);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
}
// creeks and rivers the map draws as lines: a frozen ribbon each, lying on the ground, left out where it's
// already under a pond's or lake's ice, and cut where it passes under a road (the map tool did that)
{
  const pos = [], nrm = [], mat = matWater.clone();
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;   // drawn over the snow it lies on
  for (const f of M.streams || []) {
    const hw = f[0] / 2, pts = [];
    for (let k = 1; k < f.length - 2; k += 2) {
      const ax = f[k], ay = f[k + 1], bx = f[k + 2], by = f[k + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
      for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]);
    }
    pts.push([f[f.length - 2], f[f.length - 1]]);
    // each point's left and right edge, square to the line through its neighbors, at the height of the ground there
    const side = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
      return [p[0] - nx * hw, p[1] - ny * hw, p[0] + nx * hw, p[1] + ny * hw];
    });
    const vtx = (x, y) => { pos.push(x, standH(x, y) + 0.12, -y); nrm.push(0, 1, 0); };
    for (let i = 0; i < pts.length - 1; i++) {
      if (inLake((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)) continue;
      const [lax, lay, rax, ray] = side[i], [lbx, lby, rbx, rby] = side[i + 1];
      vtx(lax, lay); vtx(rax, ray); vtx(rbx, rby);
      vtx(lax, lay); vtx(rbx, rby); vtx(lbx, lby);
    }
  }
  if (pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
    scene.add(new THREE.Mesh(g, mat));
  }
}
// trees don't grow in the creeks: the creeks' line pieces on a 40 m grid
const streamGrid = new Map();
for (const f of M.streams || []) for (let k = 1; k < f.length - 2; k += 2) {
  const seg = [f[k], f[k + 1], f[k + 2], f[k + 3], f[0] / 2];
  for (let ix = Math.floor(Math.min(f[k], f[k + 2]) / 40) - 1; ix <= Math.floor(Math.max(f[k], f[k + 2]) / 40) + 1; ix++)
    for (let iy = Math.floor(Math.min(f[k + 1], f[k + 3]) / 40) - 1; iy <= Math.floor(Math.max(f[k + 1], f[k + 3]) / 40) + 1; iy++) {
      const key = (ix + 2000) * 8192 + (iy + 2000), a = streamGrid.get(key);
      if (a) a.push(seg); else streamGrid.set(key, [seg]);
    }
}
function inStream(x, y, pad = 1.5) {
  for (const [ax, ay, bx, by, hw] of streamGrid.get((Math.floor(x / 40) + 2000) * 8192 + (Math.floor(y / 40) + 2000)) || []) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9, t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1);
    if (Math.hypot(ax + dx * t - x, ay + dy * t - y) < hw + pad) return true;
  }
  return false;
}
// lakes, ponds and rivers, frozen, each at its own level (the ground under them is a little lower)
for (const wa of WATER) {
  const shape = new THREE.Shape();
  for (let i = 0; i < wa.f.length; i += 2) (i ? shape.lineTo : shape.moveTo).call(shape, wa.f[i], wa.f[i + 1]);
  const lg = new THREE.ShapeGeometry(shape);
  lg.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(lg, matWater), lev = TER && TER.levels ? TER.levels[wa.i] : null;
  m.position.y = (lev !== null && lev !== undefined ? lev : groundH(wa.f[0], wa.f[1])) + 0.05;
  scene.add(m);
}
// how high a road's surface is, s along edge e at x, y: on the ground, except that a bridge runs
// straight from one end to the other
function roadH(e, s, x, y) {
  if (!TER) return 0;
  if (!(e.flags & 1)) return groundH(x, y);
  const a = nodes[e.a], b = nodes[e.b];
  return lerp(groundH(a.x, a.y), groundH(b.x, b.y), clamp(s / e.len, 0, 1));
}
// where something rests: the ground or the ice, except on the deck of the bridge the truck is crossing (gifts
// flying into the bed, debris, snowballs and popups near the truck). Items on other roads, such as one passing
// underneath, stay on the ground. Nothing else stays on a bridge
function restH(x, y, it) {
  if (TER && truck.bridge && (!it || it.fly || it.ei === truck.ei)) {
    const e = edges[truck.ei], p = e.pts;
    let bd = 1e9, bs = 0;
    for (let j = 0; j < p.length - 2; j += 2) {
      const dx = p[j + 2] - p[j], dy = p[j + 3] - p[j + 1], L2 = dx * dx + dy * dy || 1e-9;
      const t = clamp(((x - p[j]) * dx + (y - p[j + 1]) * dy) / L2, 0, 1), d = Math.hypot(p[j] + dx * t - x, p[j + 1] + dy * t - y);
      if (d < bd) { bd = d; bs = e.cum[j / 2] + t * Math.sqrt(L2); }
    }
    if (bd < e.w / 2) return roadH(e, bs, x, y);
  }
  return standH(x, y);
}
// Roads: a ribbon per edge, plus the plowed-up snowbanks along both sides. Hamlin's are built all at once;
// on hills they're built with each chunk, from pieces at most 8 m long that follow the ground.
// list: [edge, segment, from, to] fours (the part of each segment to build, 0 to 1). Returns the meshes.
function roadMeshes(list) {
  const rp = [], ruv = [], bp = [], bc = [];
  for (let q = 0; q < list.length; q += 4) {
    const e = edges[list[q]], j = list[q + 1], f0 = list[q + 2], f1 = list[q + 3];
    const p = e.pts, n = p.length / 2, hw = e.w / 2;
    const nrmAt = (jj) => {
      const j0 = Math.max(0, jj - 1), j1 = Math.min(n - 1, jj + 1);
      const dx = p[2 * j1] - p[2 * j0], dy = p[2 * j1 + 1] - p[2 * j0 + 1], L = Math.hypot(dx, dy) || 1;
      return [dy / L, -dx / L];   // right-hand normal
    };
    const da = nodes[e.a].edges.length > 1, db = nodes[e.b].edges.length > 1;
    const n0 = nrmAt(j), n1 = nrmAt(j + 1);
    const X0 = p[2 * j], Y0 = p[2 * j + 1], X1 = p[2 * j + 2], Y1 = p[2 * j + 3];
    const ax = lerp(X0, X1, f0), ay = lerp(Y0, Y1, f0), bx = lerp(X0, X1, f1), by = lerp(Y0, Y1, f1);
    const anx = lerp(n0[0], n1[0], f0), any = lerp(n0[1], n1[1], f0), bnx = lerp(n0[0], n1[0], f1), bny = lerp(n0[1], n1[1], f1);
    const sa = lerp(e.cum[j], e.cum[j + 1], f0), sb = lerp(e.cum[j], e.cum[j + 1], f1);
    const H = (x, y, s) => roadH(e, s, x, y) + 0.05;
    const va = sa / 9, vb = sb / 9;
    const L1 = [ax - anx * hw, ay - any * hw], R1 = [ax + anx * hw, ay + any * hw];
    const L2 = [bx - bnx * hw, by - bny * hw], R2 = [bx + bnx * hw, by + bny * hw];
    const hL1 = H(...L1, sa), hR1 = H(...R1, sa), hL2 = H(...L2, sb), hR2 = H(...R2, sb);
    rp.push(L1[0], hL1, -L1[1], R1[0], hR1, -R1[1], R2[0], hR2, -R2[1], L1[0], hL1, -L1[1], R2[0], hR2, -R2[1], L2[0], hL2, -L2[1]);
    ruv.push(0, va, 1, va, 1, vb, 0, va, 1, vb, 0, vb);
    // snowbanks, kept back from intersections so side roads stay open
    const s0 = sa, s1 = sb;
    const lo = da ? 12 : 0, hi = e.len - (db ? 12 : 0);
    if (s1 <= lo || s0 >= hi) continue;
    const t0 = clamp((lo - s0) / ((s1 - s0) || 1), 0, 1), t1 = clamp((hi - s0) / ((s1 - s0) || 1), 0, 1);
    const qx0 = lerp(ax, bx, t0), qy0 = lerp(ay, by, t0), qx1 = lerp(ax, bx, t1), qy1 = lerp(ay, by, t1), qs0 = lerp(sa, sb, t0), qs1 = lerp(sa, sb, t1);
    for (const side of [-1, 1]) {
      const prof = [[hw + 0.3, 0.02], [hw + 1.0, 0.75], [hw + 2.3, 0.02]];
      for (let k = 0; k < 2; k++) {
        const [o0, h0] = prof[k], [o1, h1] = prof[k + 1];
        const V = (x, y, h, s) => [x, h + H(x, y, s) - 0.05, -y];
        const A = V(qx0 + anx * o0 * side, qy0 + any * o0 * side, h0, qs0), B = V(qx0 + anx * o1 * side, qy0 + any * o1 * side, h1, qs0);
        const C = V(qx1 + bnx * o1 * side, qy1 + bny * o1 * side, h1, qs1), D = V(qx1 + bnx * o0 * side, qy1 + bny * o0 * side, h0, qs1);
        const quad = side > 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C];
        const cA = rgb(h0 > 0.4 ? SNOW : SNOW2), cB = rgb(h1 > 0.4 ? SNOW : SNOW2);
        for (const v of quad) { bp.push(...v); bc.push(...(v === A || v === D ? cA : cB)); }
      }
    }
  }
  const out = [];
  if (rp.length) {
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
    rg.setAttribute("uv", new THREE.Float32BufferAttribute(ruv, 2));
    rg.computeVertexNormals();
    out.push(new THREE.Mesh(rg, matRoad));
  }
  if (bp.length) {
    const bg = new THREE.BufferGeometry();
    bg.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3));
    bg.setAttribute("color", new THREE.Float32BufferAttribute(bc, 3));
    bg.computeVertexNormals();
    out.push(new THREE.Mesh(bg, matSolid));
  }
  return out;
}
{

  // Lake Ontario, frozen near the shore
  const shape = new THREE.Shape();
  for (let i = 0; i < M.lake.length; i += 2) (i ? shape.lineTo : shape.moveTo).call(shape, M.lake[i], M.lake[i + 1]);
  const lg = new THREE.ShapeGeometry(shape);
  lg.rotateX(-Math.PI / 2);
  const lake = new THREE.Mesh(lg, matWater);
  lake.position.y = 0.03;
  scene.add(lake);

  // roads, all at once on flat ground
  const rp = [], ruv = [], bp = [], bc = [];
  for (const e of TER ? [] : edges) {
    const p = e.pts, n = p.length / 2, hw = e.w / 2;
    const nrm = [];
    for (let j = 0; j < n; j++) {
      const j0 = Math.max(0, j - 1), j1 = Math.min(n - 1, j + 1);
      let dx = p[2 * j1] - p[2 * j0], dy = p[2 * j1 + 1] - p[2 * j0 + 1];
      const L = Math.hypot(dx, dy) || 1;
      nrm.push(dy / L, -dx / L);  // right-hand normal
    }
    const da = nodes[e.a].edges.length > 1, db = nodes[e.b].edges.length > 1;
    for (let j = 0; j < n - 1; j++) {
      const ax = p[2 * j], ay = p[2 * j + 1], bx = p[2 * j + 2], by = p[2 * j + 3];
      const [anx, any] = [nrm[2 * j] ?? nrm[0], nrm[2 * j + 1]];
      const [bnx, bny] = [nrm[2 * j + 2], nrm[2 * j + 3]];
      const va = e.cum[j] / 9, vb = e.cum[j + 1] / 9;
      const L1 = [ax - anx * hw, ay - any * hw], R1 = [ax + anx * hw, ay + any * hw];
      const L2 = [bx - bnx * hw, by - bny * hw], R2 = [bx + bnx * hw, by + bny * hw];
      rp.push(L1[0], 0.05, -L1[1], R1[0], 0.05, -R1[1], R2[0], 0.05, -R2[1], L1[0], 0.05, -L1[1], R2[0], 0.05, -R2[1], L2[0], 0.05, -L2[1]);
      ruv.push(0, va, 1, va, 1, vb, 0, va, 1, vb, 0, vb);
      // snowbanks, kept back from intersections so side roads stay open
      const s0 = e.cum[j], s1 = e.cum[j + 1];
      const lo = da ? 12 : 0, hi = e.len - (db ? 12 : 0);
      if (s1 <= lo || s0 >= hi) continue;
      const t0 = clamp((lo - s0) / ((s1 - s0) || 1), 0, 1), t1 = clamp((hi - s0) / ((s1 - s0) || 1), 0, 1);
      const qx0 = lerp(ax, bx, t0), qy0 = lerp(ay, by, t0), qx1 = lerp(ax, bx, t1), qy1 = lerp(ay, by, t1);
      for (const side of [-1, 1]) {
        const prof = [[hw + 0.3, 0.02], [hw + 1.0, 0.75], [hw + 2.3, 0.02]];
        for (let k = 0; k < 2; k++) {
          const [o0, h0] = prof[k], [o1, h1] = prof[k + 1];
          const A = [qx0 + anx * o0 * side, h0, -(qy0 + any * o0 * side)], B = [qx0 + anx * o1 * side, h1, -(qy0 + any * o1 * side)];
          const C = [qx1 + bnx * o1 * side, h1, -(qy1 + bny * o1 * side)], D = [qx1 + bnx * o0 * side, h0, -(qy1 + bny * o0 * side)];
          const quad = side > 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C];
          for (const v of quad) { bp.push(...v); const c = rgb(v[1] > 0.4 ? SNOW : SNOW2); bc.push(...c); }
        }
      }
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
  rg.setAttribute("uv", new THREE.Float32BufferAttribute(ruv, 2));
  rg.computeVertexNormals();
  const roads = new THREE.Mesh(rg, matRoad);
  if (rp.length) scene.add(roads);
  const bg = new THREE.BufferGeometry();
  bg.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3));
  bg.setAttribute("color", new THREE.Float32BufferAttribute(bc, 3));
  bg.computeVertexNormals();
  if (bp.length) scene.add(new THREE.Mesh(bg, matSolid));
}

// ---- sky dome, stars and moon (they follow the camera) ----
const skyUniforms = { uTop: { value: new THREE.Color(0x3d5a8a) }, uHorizon: { value: new THREE.Color(0xc9a6b8) } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 12), new THREE.ShaderMaterial({
  uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
  fragmentShader: "uniform vec3 uTop, uHorizon; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 2.2, 0.0, 1.0); gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.7)), 1.0); }",
}));
sky.renderOrder = -2;
scene.add(sky);
const stars = (() => {
  const r = mulberry32(11), p = [];
  for (let i = 0; i < 700; i++) {
    const a = r() * TAU, el = 0.08 + r() * 1.4;
    p.push(Math.cos(a) * Math.cos(el) * 1400, Math.sin(el) * 1400, Math.sin(a) * Math.cos(el) * 1400);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  const s = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  s.renderOrder = -1;
  scene.add(s);
  return s;
})();
// The moon is a crescent, in pixel art: its lit edge, with the rest of the disc faintly showing (earthshine).
const moonTex = (() => {
  const c = document.createElement("canvas"), g = c.getContext("2d"), N = 40, R = 15;
  c.width = c.height = N;
  g.fillStyle = "rgba(150,165,200,0.22)";
  g.beginPath(); g.arc(N / 2, N / 2, R, 0, TAU); g.fill();
  const lit = document.createElement("canvas"), h = lit.getContext("2d");   // the lit part points along +x
  lit.width = lit.height = N;
  h.fillStyle = "#f4f0dc"; h.beginPath(); h.arc(N / 2, N / 2, R, 0, TAU); h.fill();
  h.fillStyle = "#d8d2bc"; for (const [x, y, r] of [[27, 15, 1.6], [30, 23, 1.2], [26, 27, 1.4]]) { h.beginPath(); h.arc(x, y, r, 0, TAU); h.fill(); }
  h.globalCompositeOperation = "destination-out";
  h.beginPath(); h.arc(N / 2 - 8, N / 2, R, 0, TAU); h.fill();
  g.globalCompositeOperation = "destination-out";   // no earthshine under the lit edge
  g.beginPath(); g.arc(N / 2, N / 2, R, -1.25, 1.25); g.arc(N / 2 - 8, N / 2, R, 1.12, -1.12, true); g.fill();
  g.globalCompositeOperation = "source-over";
  g.drawImage(lit, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
})();
const moon = new THREE.Mesh(new THREE.PlaneGeometry(96, 96), new THREE.MeshBasicMaterial({ map: moonTex, fog: false, transparent: true, opacity: 0, depthWrite: false }));
moon.renderOrder = -1;
scene.add(moon);

// Where the moon really is over Hamlin on the player's date. A shift starts just after that day's
// sunset, and the clock runs on as dusk turns to night. Sun and moon positions after SunCalc
// (Vladimir Agafonkin, BSD license), good to a fraction of a degree.
const SKY = (() => {
  const rad = Math.PI / 180, e = rad * 23.4397, [lat, lon] = M.origin;
  const days = (ms) => ms / 864e5 - 0.5 + 2440588 - 2451545;
  const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = (l, b) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const sun = (d) => {
    const m = rad * (357.5291 + 0.98560028 * d);
    const l = m + rad * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m)) + rad * 102.9372 + Math.PI;
    return { ra: ra(l, 0), dec: dec(l, 0) };
  };
  const moonC = (d) => {
    const L = rad * (218.316 + 13.176396 * d), m = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
    const l = L + rad * 6.289 * Math.sin(m), b = rad * 5.128 * Math.sin(F);
    return { ra: ra(l, b), dec: dec(l, b) };
  };
  // compass bearing (0 = north, clockwise) and height above the horizon, in radians
  const where = (ms, c) => {
    const d = days(ms), p = c(d), phi = rad * lat, H = rad * (280.16 + 360.9856235 * d) + rad * lon - p.ra;
    const alt = Math.asin(Math.sin(phi) * Math.sin(p.dec) + Math.cos(phi) * Math.cos(p.dec) * Math.cos(H));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(p.dec) * Math.cos(phi)) + Math.PI;
    return { az, alt };
  };
  // that day's sunset: from about noon there, step on until the sun goes down (Hamlin's noon is 17:11 UTC)
  const now = new Date();
  let set = HAMLIN ? Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 17, 11) : Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12) - (lon / 15) * 3600e3;
  while (where(set, sun).alt > -0.833 * rad && set < Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 1, 6)) set += 60e3;
  return {
    sunset: set,
    // night 0.12 is 10 minutes after sunset, and full night (1) about 80
    clock: (n) => set + (10 + ((n - 0.12) / 0.88) * 70) * 60e3,
    sun: (ms) => where(ms, sun),
    moon: (ms) => where(ms, moonC),
  };
})();
const moonDir = new THREE.Vector3(), sunDir = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
let moonUp = false;
const skyDir = (v, p) => v.set(Math.sin(p.az) * Math.cos(p.alt), Math.sin(p.alt), -Math.cos(p.az) * Math.cos(p.alt));
function placeMoon(n) {
  const ms = SKY.clock(n), m = SKY.moon(ms);
  skyDir(moonDir, m);
  skyDir(sunDir, SKY.sun(ms));
  moonUp = m.alt > -0.03;   // under the horizon, it isn't drawn
}

// ============================================================ scenery models
const HOUSE_COLORS = [0xf2efe6, 0xe9e4d6, 0xd9c7a3, 0x9fb3c8, 0xa33b32, 0xe8d27a, 0x9db59a, 0x8c8f94, 0x6b4f3a, 0xc9d3dc, 0x7b8fa6];
const DOOR_COLORS = [0x7a1f1f, 0x1f3f2a, 0x2b3550, 0x3b2a1e, 0x222222];
const GLOW = [0xffd98a, 0xffe6b0, 0xffcf70];

function addRoof(b, w, d, h, roofH, body, snowDepth = 0.28) {
  // gable end in the house color, then two snowy slopes
  b.add(T.prism, 0, h + roofH / 2, 0, w, roofH, d, body);
  const a = Math.atan2(roofH, d / 2), Ls = Math.hypot(roofH, d / 2) + 0.55;
  b.add(T.box, 0, h + roofH / 2 + 0.08, -d / 4 - 0.1, w + 0.7, snowDepth, Ls, SNOW, 0, -a);
  b.add(T.box, 0, h + roofH / 2 + 0.08, d / 4 + 0.1, w + 0.7, snowDepth, Ls, SNOW, 0, a);
  b.add(T.box, 0, h - 0.05, -d / 2 - 0.42, w + 0.7, 0.12, 0.25, 0x3b3f48);   // front eave
}

function pine(b, L, x, z, s, lit, rnd) {
  b.frame(x, 0, z, rnd() * TAU);
  b.add(T.cyl, 0, 0.6 * s, 0, 0.45 * s, 1.2 * s, 0.45 * s, 0x4a3422);
  const green = rnd() < 0.5 ? 0x1d3b2a : 0x23452f;
  const tiers = [[2.6, 1.0, 2.8], [2.0, 2.6, 2.5], [1.35, 4.0, 2.2]];
  for (const [r, y, hh] of tiers) {
    b.add(T.cone, 0, (y + hh / 2) * s, 0, r * 2 * s, hh * s, r * 2 * s, green);
    b.add(T.cone, 0, (y + hh * 0.72) * s, 0, r * 1.25 * s, hh * 0.5 * s, r * 1.25 * s, SNOW);
  }
  if (lit && L) {
    const set = LIGHT_SETS[(rnd() * LIGHT_SETS.length) | 0];
    for (let i = 0; i < 34; i++) {
      const t = i / 34, a = t * TAU * 4.5, r = (2.5 - t * 2.1) * s, y = (1.2 + t * 4.8) * s;
      const w = b.wp(Math.cos(a) * r, y, Math.sin(a) * r);
      L.add(w[0], w[1], w[2], set[i % set.length]);
    }
    const top = b.wp(0, 6.4 * s, 0);
    L.add(top[0], top[1], top[2], 0xfff2a0);
  }
}

function leafy(b, x, z, s, rnd) {
  b.frame(x, 0, z, rnd() * TAU);
  b.add(T.cyl, 0, 1.6 * s, 0, 0.55 * s, 3.2 * s, 0.55 * s, 0x4b3826);
  const leaf = [0x2f4a2b, 0x37502e, 0x3e4a2a][(rnd() * 3) | 0];
  const blobs = [[0, 4.4, 0, 3.4], [1.3, 3.8, 0.6, 2.4], [-1.2, 3.9, -0.5, 2.5], [0.2, 5.6, -0.3, 2.4]];
  for (const [bx, by, bz, r] of blobs) {
    b.add(T.sph, bx * s, by * s, bz * s, r * s, r * 0.85 * s, r * s, leaf);
    b.add(T.sph, bx * s, (by + r * 0.28) * s, bz * s, r * 0.88 * s, r * 0.45 * s, r * 0.88 * s, SNOW);
  }
}

// ---- wreckable structures ----
// While a chunk of scenery is built, each house, barn, landmark, tree, pole and snow stake notes which
// stretch of the chunk's merged vertices is its own and the ground it covers, so the plow can find it
// and cave just that one in. REG is the list for the chunk being built.
let REG = null;
const regMark = (b, gb, L) => [b.p.length, gb ? gb.p.length : 0, L ? L.p.length : 0, DET ? DET.p.length : 0];
function regAdd(id, kind, s0, b, gb, L, shape) {
  if (!REG) return;
  const st = { id, kind, s0, s1: regMark(b, gb, L), gy: b.gnd || 0, ...shape };   // gy: the ground it stands on
  // a center and radius on the ground, for a quick "is the truck anywhere near" check
  if (st.r) { st.cx = st.x; st.cy = st.y; st.R = st.r; }
  else {
    const mx = (st.x0 + st.x1) / 2, mz = (st.z0 + st.z1) / 2;
    st.cx = st.fx + mx * st.fc + mz * st.fs;
    st.cy = -(st.fz - mx * st.fs + mz * st.fc);
    st.R = Math.hypot(st.x1 - st.x0, st.z1 - st.z0) / 2;
  }
  REG.push(st);
}
// an upright box in a builder frame: center (x, -z), turned by rot, with local bounds
const regBox = (fx, fz, rot, x0, x1, z0, z1) => ({ fx, fz, fc: Math.cos(rot), fs: Math.sin(rot), x0, x1, z0, z1 });

// ---- buildings ----
// Real outlines as blocks, and each one's style, come from places/<id>/buildings.js. Everything is drawn in the
// building's own frame: x to the right of the way it faces, z toward its back, so the front is at -z.
// Fine detail (frames, shutters, siding, icicles) goes in DET, a separate mesh shown only close up.
let DET = null, CHIMS = null, BOARDS = null;
const SIDING = [
  [0xf2efe6, 0xe9e4d6, 0xd9cdb4, 0x9fb3c8, 0xc9d3dc, 0x9db59a, 0xe6d9a0, 0xb8b0a4, 0x8fa3b0],   // vinyl
  [0x8a6a4a, 0x6f5640, 0xa33b32, 0xd8cfbe, 0x7a8468, 0x5f6a70],                                 // wood
  [0xa8a498, 0x93a08e, 0xc4b79c, 0x8c8f94, 0xb9a58c],                                           // composition
  [0x8e4a3a, 0x9a5a44, 0x7c4234], [0xe4d9c0, 0xd8c8a8], [0x8d8a84, 0x9a948a],                   // brick, stucco, stone
];
const SIGN_COLORS = {   // board, letters
  food: ["#a3201c", "#fff3d0"], market: ["#b01822", "#ffffff"], shop: ["#5b2a7a", "#ffffff"], auto: ["#1f3f8a", "#ffe24a"], bank: ["#14315c", "#ffffff"],
  office: ["#1f5a3c", "#ffffff"], storage: ["#c25a10", "#ffffff"], santa: ["#a3141c", "#fff3c8"], gas: ["#0f6b4a", "#ffffff"], price: ["#14181f", "#ffcf4a"], fire: ["#a3201c", "#ffffff"], post: ["#1c3f94", "#ffffff"], fun: ["#0e6a72", "#fff3a0"], civic: ["#4a3420", "#ffe9b0"],
};
const shade = (hex, k) => (Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k);
const signCache = new Map(), signPlane = new THREE.PlaneGeometry(1, 1);
// a shop sign in the pixel font, on as many lines as it takes
function signMat(text, cat, wide) {
  const key = text + "|" + cat + "|" + wide;
  if (signCache.has(key)) return signCache.get(key);
  const [bg, fg] = SIGN_COLORS[cat] || SIGN_COLORS.civic, lines = [];
  for (const w of text.split(" ")) {
    const last = lines.length - 1;
    if (last >= 0 && (lines[last] + " " + w).length <= wide) lines[last] += " " + w;
    else lines.push(w);
  }
  const c = document.createElement("canvas"), g = c.getContext("2d");
  if (cat === "neon") {
    // glass tubes on a black backing: hot pink letters with a glow around them, in a cyan frame
    c.width = Math.max(...lines.map((s) => textWidth(s))) + 14; c.height = lines.length * 9 + 11;
    g.fillStyle = "#07060c"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "rgba(60,230,255,0.35)"; g.fillRect(1, 1, c.width - 2, c.height - 2);
    g.fillStyle = "#07060c"; g.fillRect(4, 4, c.width - 8, c.height - 8);
    g.strokeStyle = "#8ff6ff"; g.lineWidth = 1; g.strokeRect(2.5, 2.5, c.width - 5, c.height - 5);
    lines.forEach((s, i) => {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) pxText(g, s, c.width / 2 + dx, 6 + i * 9 + dy, "rgba(255,60,170,0.45)", { shadow: false, align: "center" });
      pxText(g, s, c.width / 2, 6 + i * 9, "#ffd6f0", { shadow: false, align: "center" });
    });
  } else {
    c.width = Math.max(...lines.map((s) => textWidth(s))) + 8; c.height = lines.length * 9 + 5;
    pxBox(g, 0, 0, c.width, c.height, bg, fg);
    lines.forEach((s, i) => pxText(g, s, c.width / 2, 3 + i * 9, fg, { shadow: false, align: "center" }));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  const out = { mat: new THREE.MeshBasicMaterial({ map: tex, fog: cat !== "neon" }), w: c.width, h: c.height };   // neon shines through the haze
  signCache.set(key, out);
  return out;
}
// hang a sign at a world spot, facing a compass heading; it goes when the structure with this id does
function hangSign(text, cat, wide, p, face, per, most, id) {
  const s = signMat(text, cat, wide), k = Math.min(per, most / s.w), m = new THREE.Mesh(signPlane, s.mat);
  m.scale.set(s.w * k, s.h * k, 1); m.position.set(p[0], p[1], p[2]); m.rotation.y = Math.PI - face;
  m.userData.id = id; m.userData.sign = true;
  BOARDS.push(m);
  return m;
}
// Where a sign on posts can stand, in the building's frame: beside its driveway, as near the road as it can
// be without standing in the road (drawn twice as wide as the real one) or in a building. null: nowhere.
function pylonSpot(b, q, wide) {
  const front = Math.min(...q.rects.map((r) => r[1] - r[3] / 2)), L = q.lane;
  const xs = L ? [L[0] + L[2] / 2 + 1, L[0] - L[2] / 2 - 1] : [0];
  const near = L ? L[1] - L[3] / 2 : front - 30;
  const ok = (x, z) => [-wide / 2, 0, wide / 2].every((dz) => {
    const p = b.wp(x, 0, z + dz);
    return roadDist(p[0], -p[2]) > 1.5 && !inBuilding(p[0], -p[2], null, 0.8);
  });
  for (let z = near + 3; z < front - 1.5; z += 1.5) for (const x of xs) if (ok(x, z)) return [x, z];
  return null;
}
const PYLON = 0.15;   // meters per pixel on a roadside sign
// a two-sided sign on posts by the road, one board per line of `list`, top one first
function pylon(b, gb, L, px, pz, face, list, id) {
  const s0 = regMark(b, gb, L), hs = list.map(([c, t]) => signMat(t, c, 11)), top = 2.4 + hs.reduce((a, s) => a + s.h * PYLON + 0.1, 0);
  const wide = Math.max(...hs.map((s) => s.w)) * PYLON;
  let y = 2.4;
  for (const e of [-1, 1]) b.add(T.box, px, top / 2, pz + e * wide * 0.32, 0.3, top, 0.3, 0x5a6068);
  b.add(T.box, px, top + 0.12, pz, 0.5, 0.22, wide + 0.3, SNOW);
  for (let k = list.length - 1; k >= 0; k--) {
    const hh = hs[k].h * PYLON;
    b.add(T.box, px, y + hh / 2, pz, 0.34, hh, hs[k].w * PYLON, 0x2b3038);
    for (const e of [-1, 1]) hangSign(list[k][1], list[k][0], 11, b.wp(px + e * 0.22, y + hh / 2, pz), face + e * Math.PI / 2, PYLON, 99, id);
    y += hh + 0.1;
  }
  const p = b.wp(px, 0, pz);
  regAdd(id, "pole", s0, b, gb, L, { x: p[0], y: -p[2], r: wide / 2 });
}
// a neon sign on posts by the road, beside the driveway, readable from both ways along the road
function neonSign(b, gb, L, q) {
  for (const B of [b, gb]) B.frame(q.x, 0, -q.y, -q.ang);
  const front = Math.min(...q.rects.map((r) => r[1] - r[3] / 2));
  const [x, z] = pylonSpot(b, q, signMat(q.neon, "neon", 11).w * PYLON) || [0, front - 7];
  pylon(b, gb, L, x, z, q.ang, [["neon", q.neon]], q.id + "n");
  gb.add(T.box, x, 0.06, z, 3.4, 0.04, 4.6, 0x7a2a5a);   // its pink glow on the snow
}
// gas pumps under a lit canopy, centered on cx, cz
function gasPumps(b, gb, cx, cz, w) {
  const D = DET;
  b.add(T.box, cx, 5, cz, w, 0.9, 8, 0x0f6b4a);
  b.add(T.box, cx, 5.55, cz, w + 0.2, 0.3, 8.2, SNOW);
  D.add(T.box, cx, 5, cz, w + 0.08, 0.22, 8.08, 0xf4f4ee);
  gb.add(T.box, cx, 4.5, cz, w - 1, 0.1, 7, 0xfff6dc);
  for (const e of [-1, 1]) {
    const x = cx + e * w * 0.3;
    b.add(T.box, x, 2.3, cz, 0.45, 4.6, 0.45, 0xc8ccd2);
    b.add(T.box, x, 0.12, cz, 1.3, 0.24, 5, 0x9a9da2);   // island
    for (const z of [cz - 1.5, cz + 1.5]) {
      b.add(T.box, x, 1.1, z, 0.75, 1.8, 1, 0xe9edf2);
      b.add(T.box, x, 2.1, z, 0.8, 0.35, 1.05, 0x0f6b4a);
      for (const s of [-1, 1]) {
        gb.add(T.box, x + s * 0.39, 1.6, z, 0.04, 0.36, 0.6, 0xbfe6ff);
        D.add(T.box, x + s * 0.42, 0.95, z + 0.3, 0.1, 0.7, 0.14, 0x15171b);
      }
    }
  }
}
// a parked car with snow on it, hit on its own
function parkedCar(b, gb, L, x, z, rot, id, rnd) {
  const s0 = regMark(b, gb, L), col = [0x8a1d1d, 0x2b4a7a, 0x6a6f78, 0x2d3034, 0xb9bec6, 0x35563c][(rnd() * 6) | 0], tall = rnd() < 0.4 ? 0.3 : 0;
  b.frame(x, 0, z, rot);
  b.add(T.box, 0, 0.72 + tall / 2, 0, 1.8, 0.7 + tall, 4.4, col);
  b.add(T.box, 0, 1.3 + tall, 0.25, 1.6, 0.6, 2.4, 0x1b2430);
  b.add(T.box, 0, 1.68 + tall, 0.25, 1.65, 0.2, 2.3, SNOW);
  b.add(T.box, 0, 1.1 + tall, -1.55, 1.6, 0.12, 1.1, SNOW);
  b.add(T.box, 0, 0.36, 0, 1.84, 0.5, 3.4, 0x15171b);
  regAdd(id, "car", s0, b, gb, L, regBox(x, z, rot, -0.9, 0.9, -2.2, 2.2));
}
// a flat strip on the ground in builder b's frame, centered at lx, lz, w across and l along local z. On hills
// it goes in short pieces, each tilted to the slope, thick enough to reach the ground on both sides
function drapeBox(b, lx, lz, w, l, col) {
  if (!TER) { b.add(T.box, lx, 0.04, lz, w, 0.05, l, col); return; }
  const n = Math.max(1, Math.ceil(l / 4)), pl = l / n, gAt = (x, z) => { const p = b.wp(x, 0, z); return groundH(p[0], -p[2]); };
  for (let k = 0; k < n; k++) {
    const z = lz - l / 2 + (k + 0.5) * pl, g0 = gAt(lx, z - pl / 2), g1 = gAt(lx, z + pl / 2), tilt = Math.atan2(g1 - g0, pl);
    const gm = (g0 + g1) / 2, side = [gAt(lx - w / 2, z), gAt(lx + w / 2, z)].map((g) => g - gAt(lx, z));
    const top = gm + Math.max(0, ...side) + 0.06, bottom = gm + Math.min(0, ...side) - 0.15;
    b.add(T.box, lx, (top + bottom) / 2 - b.gnd, z, w, top - bottom, pl / Math.cos(tilt) + 0.15, col, 0, -tilt);
  }
}
// On hills a building stands level: a little above the lowest ground under it, on a foundation that
// reaches down to the ground on the low side
function footing(q) {
  const s = Math.sin(q.ang), c = Math.cos(q.ang);
  let lo = 1e9, hi = -1e9;
  for (const [rx, rz, w, d] of q.rects) for (const [ex, ez] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const lx = rx + ex * w / 2, lz = rz + ez * d / 2, g = groundH(q.x + lx * c - lz * s, q.y - lx * s - lz * c);
    lo = Math.min(lo, g); hi = Math.max(hi, g);
  }
  return [lo + Math.min(0.35 * (hi - lo), 1.2), lo];
}
function building(b, gb, L, q, labels) {
  if (!TER) { buildingBody(b, gb, L, q, labels); return; }
  const [gy, lo] = footing(q);
  for (const B of [b, gb, DET]) B.hold = gy;
  try {
    buildingBody(b, gb, L, q, labels);
    if (gy - lo > 0.15) {
      b.frame(q.x, 0, -q.y, -q.ang);
      for (const [rx, rz, w, d] of q.rects) b.add(T.box, rx, (lo - gy - 0.3) / 2 + 0.05, rz, w + 0.06, gy - lo + 0.4, d + 0.06, 0x8a8478);
    }
  } finally { for (const B of [b, gb, DET]) B.hold = null; }
}
// stand a composite thing (a landmark, a shack) level on a slope while f builds it: like a house, a little above
// the lowest ground within r of x, y, on a snowy terrace down to that ground. The terrace stops short of the road
function standOn(bs, x, y, r, f) {
  if (!TER) { f(); return; }
  let lo = groundH(x, y), hi = lo;
  for (let a = 0; a < 8; a++) { const g = groundH(x + Math.sin(a * 0.785) * r, y + Math.cos(a * 0.785) * r); lo = Math.min(lo, g); hi = Math.max(hi, g); }
  const gy = lo + Math.min(0.35 * (hi - lo), 1.2);
  for (const B of bs) B.hold = gy;
  try {
    f();
    if (gy - lo > 0.15) {
      const rr = clamp(roadDist(x, y) - 1, 2, r);
      bs[0].frame(x, 0, -y, 0);
      bs[0].add(T.cyl12, 0, (lo - gy - 0.3) / 2 + 0.02, 0, rr * 2, gy - lo + 0.3, rr * 2, 0xdfe6f1);
    }
  } finally { for (const B of bs) B.hold = null; }
}
function buildingBody(b, gb, L, q, labels) {
  const rnd = mulberry32(q.i * 7919 + 17), isHome = M.home >= 0 && q.h === M.home,   // only Hamlin has a home house
    id = q.id, D = DET;
  const s0 = regMark(b, gb, L), fz = -q.y;
  const base = () => { for (const B of [b, gb, D]) B.frame(q.x, 0, fz, -q.ang); };
  const [mx, mz, mw, md] = q.rects[0], kind = q.kind, style = kind === "house" ? q.style : "";
  const pick = (a) => a[(rnd() * a.length) | 0];
  // is a point just outside one block inside another, so there's no wall to see?
  const covered = (x, z) => q.rects.some(([rx, rz, w, d]) => Math.abs(x - rx) < w / 2 && Math.abs(z - rz) < d / 2);
  const glow = pick(GLOW);
  let body = pick(SIDING[q.wall] || SIDING[0]);
  if (style === "Log home") body = 0x7a5636;
  if (isHome) body = 0xe9e4d6;
  const trim = q.wall === 3 || q.wall === 5 ? 0xe9e4d6 : body === 0xf2efe6 ? 0xb9bec6 : 0xf6f4ee;
  const shut = pick([0x24384a, 0x2a4a34, 0x5a2020, 0x2b2b2e, 0x3c3550]), shutters = ["Colonial", "Cape cod", "Ranch", "Old style"].includes(style) && rnd() < 0.6;

  // a block with a pitched roof; the ridge runs the long way unless told otherwise
  const gable = ([rx, rz, w, d], h, slope, col, front, siding = true) => {
    const turn = front === undefined ? d > w * 1.1 : front, rot = -q.ang + (turn ? Math.PI / 2 : 0), [W, De] = turn ? [d, w] : [w, d];
    const p = b.wp(rx, 0, rz), roofH = Math.max(0.5, (De / 2) * slope);
    for (const B of [b, D]) B.frame(p[0], 0, p[2], rot);
    b.add(T.box, 0, h / 2, 0, W, h, De, col);
    addRoof(b, W, De, h, roofH, col, 0.3);
    D.add(T.box, 0, 0.17, 0, W + 0.16, 0.34, De + 0.16, 0x7d7f82);   // foundation
    if (siding) {
      // courses of siding, brick or logs, right round the block
      const log = style === "Log home", step = log ? 0.42 : q.wall === 3 || q.wall === 5 ? 0.5 : 0.62, line = shade(col, q.wall === 3 ? 1.25 : log ? 0.62 : 0.84);
      for (let y = 0.75; y < h - 0.1; y += step) D.add(T.box, 0, y, 0, W + 0.05, log ? 0.12 : 0.06, De + 0.05, line);
      if (!log && q.wall < 3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) D.add(T.box, sx * W / 2, h / 2, sz * De / 2, 0.22, h, 0.22, trim);
    }
    base();
    return { turn, roofH, W, De };
  };
  // a block with a flat roof and a parapet
  const flat = ([rx, rz, w, d], h, col) => {
    b.add(T.box, rx, h / 2, rz, w, h, d, col);
    b.add(T.box, rx, h + 0.25, rz, w - 0.5, 0.5, d - 0.5, SNOW);
    for (const sz of [-1, 1]) b.add(T.box, rx, h + 0.25, rz + sz * (d / 2 - 0.12), w + 0.2, 0.8, 0.3, shade(col, 0.8));
    for (const sx of [-1, 1]) b.add(T.box, rx + sx * (w / 2 - 0.12), h + 0.25, rz, 0.3, 0.8, d + 0.2, shade(col, 0.8));
    D.add(T.box, rx, 0.3, rz, w + 0.1, 0.6, d + 0.1, shade(col, 0.7));
    for (let y = 1; y < h - 0.3; y += 0.7) D.add(T.box, rx, y, rz, w + 0.04, 0.06, d + 0.04, shade(col, 0.88));
    if (w * d > 150) { b.add(T.box, rx + w * 0.2, h + 0.8, rz + d * 0.15, 2.2, 1.3, 1.8, 0x9aa0a6); b.add(T.box, rx + w * 0.2, h + 1.5, rz + d * 0.15, 2.3, 0.2, 1.9, SNOW); }
  };
  // a window on any wall: ax "z" for front (s -1) and back (s 1), "x" for the sides
  const pane = (ax, s, x, y, z, w, h, lit) => {
    const put = (B, off, du, yy, wu, hy, t, col) => (ax === "z" ? B.add(T.box, x + du, yy, z + s * off, wu, hy, t, col) : B.add(T.box, x + s * off, yy, z + du, t, hy, wu, col));
    put(lit ? gb : b, 0.05, 0, y, w, h, 0.08, lit ? glow : 0x2a3346);
    for (const e of [-1, 1]) put(D, 0.06, e * (w / 2 + 0.06), y, 0.14, h + 0.26, 0.12, trim);
    put(D, 0.06, 0, y + h / 2 + 0.06, w + 0.26, 0.14, 0.12, trim);
    put(D, 0.11, 0, y, 0.07, h, 0.05, trim); put(D, 0.11, 0, y, w, 0.07, 0.05, trim);
    put(D, 0.14, 0, y - h / 2 - 0.08, w + 0.4, 0.14, 0.28, SNOW);
    if (shutters && s < 0 && ax === "z") for (const e of [-1, 1]) put(D, 0.07, e * (w / 2 + 0.36), y, 0.42, h + 0.1, 0.1, shut);
  };
  // rows of windows round a block, missing doors and neighboring blocks
  const windows = ([rx, rz, w, d], ys, gap, skip = [], ww = 1.1, wh = 1.3, lit = 0.75) => {
    const along = (len, g) => { const n = Math.max(1, Math.floor((len - 0.8) / g)); return Array.from({ length: n }, (_, k) => ((k + 0.5) / n - 0.5) * len); };
    ys.forEach((y, f) => {
      for (const u of along(w, gap)) {
        const x = rx + u, z = rz - d / 2;
        if (!covered(x, z - 0.4) && !(f === 0 && skip.some(([a, hw]) => Math.abs(x - a) < hw + ww / 2 + 0.2))) pane("z", -1, x, y, z, ww, wh, rnd() < lit);
      }
      for (const s of [-1, 1]) for (const u of along(d, gap * 1.5)) if (!covered(rx + s * (w / 2 + 0.4), rz + u)) pane("x", s, rx + s * w / 2, y, rz + u, ww, wh, rnd() < lit);
      for (const u of along(w, gap * 1.8)) if (!covered(rx + u, rz + d / 2 + 0.4)) pane("z", 1, rx + u, y, rz + d / 2, ww, wh, rnd() < lit * 0.7);
    });
  };
  const door = (x, z, y0 = 0, col = pick(DOOR_COLORS)) => {
    b.add(T.box, x, y0 + 1.05, z - 0.06, 1.05, 2.1, 0.12, col);
    for (const e of [-0.62, 0.62]) D.add(T.box, x + e, y0 + 1.1, z - 0.07, 0.16, 2.25, 0.16, trim);
    D.add(T.box, x, y0 + 2.2, z - 0.07, 1.4, 0.18, 0.18, trim);
    D.add(T.box, x, y0 + 1.6, z - 0.14, 0.6, 0.5, 0.05, 0xffdf9a);
    gb.add(T.box, x + 0.95, y0 + 2, z - 0.1, 0.22, 0.3, 0.14, 0xfff1c0);
    if (isHome || rnd() < 0.4) { D.add(T.cyl12, x, y0 + 1.55, z - 0.2, 0.75, 0.12, 0.75, 0x1f5a30, 0, Math.PI / 2); D.add(T.box, x, y0 + 1.25, z - 0.28, 0.22, 0.2, 0.08, 0xd11f2a); }
  };
  const bigDoor = (x, z, w, h, col = 0xe4e6ea, lit = false) => {
    (lit ? gb : b).add(T.box, x, h / 2, z - 0.05, w, h, 0.1, col);
    for (let y = h / 4; y < h - 0.1; y += h / 4) D.add(T.box, x, y, z - 0.12, w, 0.07, 0.06, shade(col, 0.7));
    D.add(T.box, x, h + 0.1, z - 0.08, w + 0.4, 0.2, 0.16, trim);
    for (const e of [-1, 1]) D.add(T.box, x + e * (w / 2 + 0.1), h / 2, z - 0.08, 0.2, h, 0.16, trim);
  };
  const steps = (x, z, h) => { for (let k = 0; k < 3; k++) b.add(T.box, x, (h * (3 - k)) / 6, z - 0.4 - k * 0.4, 1.8, (h * (3 - k)) / 3, 0.4, k ? SNOW : 0x8d8f92); };
  const front = mz - md / 2;
  base();
  const x0 = Math.min(...q.rects.map((r) => r[0] - r[2] / 2)), x1 = Math.max(...q.rects.map((r) => r[0] + r[2] / 2));
  const z0 = Math.min(...q.rects.map((r) => r[1] - r[3] / 2)), z1 = Math.max(...q.rects.map((r) => r[1] + r[3] / 2));
  const yardTrees = [];
  let reg = "house";

  if (kind === "house") {
    const st = q.st;
    const slope = { Ranch: 0.42, "Raised ranch": 0.42, "Split level": 0.45, "Cape cod": 1.0, Colonial: 0.6, "Old style": 0.95, Cottage: 0.75, "Log home": 0.8, Contemporary: 0.3, Duplex: 0.5, "A-Frame": 1.9, Mobile: 0.22 }[style] || 0.5;
    const raised = style === "Raised ranch" ? 1.35 : 0;
    const h = style === "Split level" ? 3 : style === "A-Frame" ? 1 : style === "Mobile" ? 2.7 : style === "Cape cod" ? 2.9 : raised + (st > 1 ? 2.75 * st + 0.2 : 3);
    const split = style === "Split level" && mw > 8.5, side = rnd() < 0.5 ? -1 : 1;
    const garageSkip = q.gw ? [[q.gx, q.gw / 2]] : [];
    let roof;
    // where the front door goes: out of the garage's way, and where no other block is in front
    let dx = mx + (style === "Colonial" || style === "Cape cod" ? 0 : (rnd() - 0.5) * mw * 0.35);
    if (q.gw && Math.abs(dx - q.gx) < q.gw / 2 + 1.2) dx = q.gx + (q.gx > mx ? -1 : 1) * (q.gw / 2 + 1.6);
    if (covered(dx, front - 0.4)) for (const t of [-0.4, 0.4, -0.25, 0.25]) if (!covered(mx + t * mw, front - 0.4)) { dx = mx + t * mw; break; }
    if (split && Math.abs(dx - mx) < 1) dx = mx - side * 1.6;
    const skip = [[dx, 0.55], ...garageSkip];
    if (split) {
      // half a level up on one side
      const tall = [mx + side * mw / 4, mz, mw / 2, md], low = [mx - side * mw / 4, mz, mw / 2, md];
      roof = gable(low, 3, slope, body, false);
      gable(tall, 5.4, slope, body, false);
      windows(low, [1.7], 3, skip);
      windows(tall, [1.5, 4.2], 2.8, skip);
    } else {
      roof = gable(q.rects[0], h, slope, body, style === "Old style" ? md > mw * 0.85 : undefined);
      const ys = raised ? [0.85, 2.95] : st > 1 ? [1.6, 4.4, 7.1].slice(0, st) : [1.6];
      if (style === "A-Frame") gb.add(T.box, mx, 2.4, front - 0.05, mw * 0.3, 2.2, 0.1, glow);
      else if (raised) { windows(q.rects[0], [ys[0]], 3, skip, 1.1, 0.6); windows(q.rects[0], [ys[1]], 2.8, [[dx, 0.55]]); }
      else windows(q.rects[0], ys, style === "Contemporary" ? 3.2 : style === "Mobile" ? 3.4 : 2.7, skip, style === "Contemporary" ? 1.9 : 1.1, 1.3);
    }
    for (const r of q.rects.slice(1)) {
      const low = r[2] * r[3] < mw * md * 0.6 || st < 2, hh = split ? 3 : low ? Math.min(h, 2.9) - 0.1 : h - 0.12;
      gable(r, hh, slope * 0.9, body);
      windows(r, hh > 4 ? [1.6, 4.4] : [1.6], 3, garageSkip);
    }
    if (q.gw) bigDoor(q.gx, q.gz, q.gw, 2.3);
    if (raised) { door(dx, front, 0.95); steps(dx, front, 0.95); } else door(dx, front);
    if ((style === "Old style" || style === "Cottage" || style === "Log home") && rnd() < 0.8 && !covered(mx, front - 1)) {
      // a porch right across the front
      const pw = mw * (style === "Cottage" ? 0.6 : 0.96), pd = 2.1;
      b.add(T.box, mx, 0.2, front - pd / 2, pw, 0.4, pd, 0x8a8378);
      b.add(T.box, mx, 2.72, front - pd / 2 - 0.1, pw + 0.4, 0.16, pd + 0.3, trim, 0, 0.12);
      b.add(T.box, mx, 2.92, front - pd / 2 - 0.1, pw + 0.3, 0.24, pd + 0.2, SNOW, 0, 0.12);
      const n = Math.max(2, Math.round(pw / 2.6));
      for (let k = 0; k <= n; k++) b.add(T.box, mx - pw / 2 + 0.15 + (k / n) * (pw - 0.3), 1.5, front - pd + 0.12, 0.17, 2.3, 0.17, trim);
      for (const e of [-1, 1]) {   // railings, with a way in at the door
        const a = e < 0 ? mx - pw / 2 : dx + 0.8, c = e < 0 ? dx - 0.8 : mx + pw / 2;
        if (c - a < 0.6) continue;
        D.add(T.box, (a + c) / 2, 1.2, front - pd + 0.12, c - a, 0.09, 0.09, trim);
        for (let x = a + 0.2; x < c; x += 0.4) D.add(T.box, x, 0.8, front - pd + 0.12, 0.06, 0.8, 0.06, trim);
      }
    } else if (!raised && style !== "Mobile" && style !== "A-Frame" && rnd() < 0.7 && !covered(dx, front - 1)) {
      // a little roof over the step
      b.add(T.box, dx, 0.12, front - 0.8, 2.2, 0.24, 1.5, 0x8d8f92);
      b.add(T.box, dx, 2.7, front - 0.68, 2.4, 0.2, 1.6, trim);
      b.add(T.box, dx, 2.92, front - 0.68, 2.3, 0.26, 1.5, SNOW);
      for (const e of [-1, 1]) b.add(T.box, dx + e, 1.35, front - 1.3, 0.14, 2.5, 0.14, trim);
    }
    if (style === "Cape cod" && !roof.turn) for (const e of [-1, 1]) {
      // dormers
      const x = mx + e * mw * 0.24, y = h + roof.roofH * 0.36, z = front + md * 0.2;
      b.add(T.box, x, y, z, 1.7, 1.6, 2.2, body);
      b.add(T.box, x, y + 0.86, z, 2.0, 0.14, 2.6, trim);
      b.add(T.box, x, y + 1.06, z, 1.9, 0.28, 2.5, SNOW);
      pane("z", -1, x, y + 0.1, z - 1.1, 0.9, 1, rnd() < 0.7);
    }
    if (style === "Contemporary") gb.add(T.box, mx + side * mw * 0.3, h * 0.55, front - 0.06, 1.6, h * 0.6, 0.08, glow);
    if (q.fl & 1) {
      // the chimney, up the end wall, with smoke if there's a fire lit
      const cx = roof.turn ? mx + 0.6 : mx - side * (mw / 2 - 0.1), cz = roof.turn ? mz + md / 2 - 0.1 : mz + 0.4, top = h + roof.roofH + 0.9;
      b.add(T.box, cx, top / 2, cz, 0.9, top, 1.1, q.wall === 5 ? 0x8d8a84 : 0x8a4434);
      b.add(T.box, cx, top + 0.08, cz, 1.05, 0.2, 1.25, SNOW);
      for (let y = 0.6; y < top; y += 0.6) D.add(T.box, cx, y, cz, 0.94, 0.06, 1.14, 0xb08a78);
      if (rnd() < 0.75 || isHome) { const p = b.wp(cx, top, cz); CHIMS.push({ id, x: p[0], y: -p[2], z: p[1] }); }
    }
    // icicles along the eave
    if (!roof.turn && !split && rnd() < 0.7) for (let x = mx - mw / 2; x < mx + mw / 2; x += 0.45 + rnd() * 0.7) {
      const n = 0.25 + rnd() * 0.5;
      D.add(T.spike, x, h - 0.1 - n / 2, front - 0.5, 0.11, n, 0.11, 0xe6f4ff, 0, Math.PI);
    }
    // Christmas lights: most houses have them
    if (isHome || rnd() < 0.72) {
      const set = isHome ? LIGHT_SETS[0] : pick(LIGHT_SETS), top = h + roof.roofH;
      if (roof.turn) for (const e of [-1, 1]) L.line(b, mx + e * (mw / 2 + 0.3), h, front - 0.5, mx, top + 0.2, front - 0.5, 0.55, set, rnd);
      else if (split) for (const e of [-1, 1]) L.line(b, mx + e * mw / 2, e === side ? 5.4 : 3, front - 0.55, mx, e === side ? 5.4 : 3, front - 0.55, 0.55, set, rnd);
      else {
        L.line(b, mx - mw / 2 - 0.35, h + 0.02, front - 0.55, mx + mw / 2 + 0.35, h + 0.02, front - 0.55, 0.55, set, rnd);
        if (isHome || rnd() < 0.35) L.line(b, mx - mw / 2 - 0.35, top + 0.25, mz, mx + mw / 2 + 0.35, top + 0.25, mz, 0.6, set, rnd);
      }
      if (isHome || rnd() < 0.3) for (const bx of [dx - 2.2, dx + 2.2]) {
        // bushes by the door, draped in lights
        if (covered(bx, front - 1) || (q.gw && Math.abs(bx - q.gx) < q.gw / 2 + 0.8)) continue;
        b.add(T.sph, bx, 0.6, front - 1.0, 1.6, 1.2, 1.2, 0x23402c);
        b.add(T.sph, bx, 0.95, front - 1.0, 1.4, 0.5, 1.0, SNOW);
        for (let k = 0; k < 10; k++) { const w = b.wp(bx + (rnd() - 0.5) * 1.5, 0.4 + rnd() * 0.9, front - 1.0 + (rnd() - 0.5) * 1.1); L.add(w[0], w[1], w[2], set[k % set.length]); }
      }
      if (isHome || rnd() < 0.3) yardTrees.push([q.dx > mx ? x0 - 1.5 : x1 + 1.5, z0 - 4.5, 0.55 + rnd() * 0.25]);
    }
    if (isHome) yardTrees.push([q.dx > mx ? x0 - 6 : x1 + 6, z0 - 6, 0.85]);
  } else if (kind === "garage" || kind === "shed") {
    const col = rnd() < 0.6 ? body : pick([0xd8d4c8, 0x8e8a80, 0xa33b32, 0x6f5640]), h = kind === "garage" ? 2.8 : 2.1;
    for (const r of q.rects) gable(r, r === q.rects[0] ? h : h - 0.3, 0.7, col, r === q.rects[0] ? mw < md * 1.3 : undefined);
    if (kind === "shed") b.add(T.box, mx, 0.95, front - 0.05, Math.min(1.5, mw * 0.6), 1.8, 0.1, shade(col, 0.6));
    else if (mw > 7.4) for (const e of [-1, 1]) bigDoor(mx + e * mw / 4, front, 2.7, 2.2);
    else bigDoor(mx, front, Math.min(4.8, mw * 0.72), 2.2);
    reg = kind;
  } else if (kind === "barn") {
    const old = q.fl & 4 || rnd() < 0.6, col = old ? pick([0x9b2a22, 0x9b2a22, 0x7a6a58, 0x8c8478]) : pick([0xc9ccc8, 0x8fa39a, 0x7a2b26, 0xb9b09a]);
    const h = clamp(Math.min(mw, md) * 0.42, 3.2, 6.4);
    const roof = gable(q.rects[0], h, old ? 0.95 : 0.5, col);
    for (const r of q.rects.slice(1)) gable(r, Math.max(2.6, h * 0.7), 0.6, col);
    const dw = Math.min(5, mw * 0.5), dh = h * 0.72;
    b.add(T.box, mx, dh / 2, front - 0.05, dw + 0.5, dh + 0.25, 0.1, 0xf0ece0);
    b.add(T.box, mx, dh / 2, front - 0.1, dw, dh, 0.1, shade(col, 0.6));
    for (const e of [-1, 1]) {   // white braces on each door
      D.add(T.box, mx + e * dw / 4, dh / 2, front - 0.18, 0.14, dh, 0.05, 0xf0ece0);
      D.add(T.box, mx + e * dw / 4, dh / 2, front - 0.18, dw / 2, 0.14, 0.05, 0xf0ece0);
    }
    if (roof.turn) gb.add(T.box, mx, h + roof.roofH * 0.35, front - 0.08, 0.8, 0.8, 0.12, 0xffe6a0);
    if (old && mw * md > 160 && rnd() < 0.45) {
      const sx = rnd() < 0.5 ? x0 - 3.4 : x1 + 3.4, p = b.wp(sx, 0, mz);
      if (bldDist(p[0], -p[2], q) > 3.5 && roadDist(p[0], -p[2]) > 6) {
        b.add(T.cyl12, sx, 6.5, mz, 4.8, 13, 4.8, 0x8e9aa6); b.add(T.sph1, sx, 13, mz, 4.9, 3.4, 4.9, SNOW);
        for (let y = 1.5; y < 13; y += 1.6) D.add(T.cyl12, sx, y, mz, 4.9, 0.1, 4.9, 0x6f7a86);
      }
    }
    reg = "barn";
  } else if (kind === "church") {
    const roof = gable(q.rects[0], 5.2, 1.15, 0xf4f1ea, md > mw * 0.8), cols = [0xff6b5a, 0x6bc4ff, 0xffd66b, 0x8aff8a];
    for (const r of q.rects.slice(1)) { gable(r, 3.4, 0.6, 0xf4f1ea); windows(r, [1.7], 3.4); }
    for (const s of [-1, 1]) for (let k = 0, n = Math.max(2, Math.floor(md / 4)); k < n; k++) {
      const z = front + ((k + 0.5) / n) * md;
      if (!covered(mx + s * (mw / 2 + 0.4), z)) gb.add(T.box, mx + s * (mw / 2 + 0.04), 2.9, z, 0.1, 3, 1.1, cols[k % 4]);
    }
    const tz = front + 1.6, tw = Math.min(4.2, mw * 0.4), H0 = 5.2 + roof.roofH;
    b.add(T.box, mx, H0 / 2 + 1, tz, tw, H0 + 2, tw, 0xf4f1ea);
    b.add(T.box, mx, H0 + 3.4, tz, tw * 0.75, 2.8, tw * 0.75, 0xe8e4da);
    b.add(T.box, mx, H0 + 2.1, tz, tw + 0.4, 0.3, tw + 0.4, SNOW);
    b.add(T.cone, mx, H0 + 8.6, tz, tw * 0.85, 7.6, tw * 0.85, 0x5b6470);
    gb.add(T.box, mx, H0 + 13, tz, 0.18, 1.6, 0.18, 0xfff3c0); gb.add(T.box, mx, H0 + 13.2, tz, 0.9, 0.18, 0.18, 0xfff3c0);
    gb.add(T.box, mx, 1.5, tz - tw / 2 - 0.05, 1.8, 2.9, 0.1, 0xffd98a);
    gb.add(T.cyl12, mx, H0 - 0.5, tz - tw / 2 - 0.05, 1.4, 0.1, 1.4, 0xffc26b, 0, Math.PI / 2);
    reg = "big";
    labels.push([q.signs.length ? q.signs[0][1] : "Church", q.x, q.y, H0 + 17, id]);
  } else if (kind === "apartment") {
    const st = Math.max(2, q.st);
    for (const r of q.rects) { gable(r, 2.75 * st + 0.2, 0.45, body); windows(r, [1.6, 4.4, 7.1].slice(0, st), 3); }
    door(mx, front);
    reg = "big";
  } else if (kind === "plain") {
    const col = pick([0xc9ccc8, 0xa9b4ba, 0xb9b09a, 0x8fa39a]), h = clamp(Math.min(mw, md) * 0.3, 3.2, 5.5);
    for (const r of q.rects) gable(r, h, 0.3, col);
    bigDoor(mx, front, Math.min(4.4, mw * 0.5), h * 0.75);
    if (mw > 11) door(mx + mw * 0.36, front);
    reg = "big";
  } else {
    // shops, schools and town buildings: flat roofs, big windows, and a sign
    const civic = kind !== "store", cat = q.signs.length ? q.signs[0][0] : "office", st = mw * md > 2500 ? 1 : Math.min(2, Math.max(1, q.st));
    const h = civic ? 3.6 * st + 1 : cat === "storage" ? 3.6 : 3.4 * st + 1.2, col = civic ? pick([0x9a5a44, 0x8e4a3a, 0xa8694e]) : pick([0x9a5a44, 0xc4b08c, 0xb9b4a6, 0x8f7a66, 0xa7adb2]);
    for (const r of q.rects) flat(r, r === q.rects[0] ? h : h - 0.5, col);
    // the widest bit of wall facing the road
    let F = q.rects[0];
    for (const r of q.rects) if (!covered(r[0], r[1] - r[3] / 2 - 0.6) && (covered(F[0], F[1] - F[3] / 2 - 0.6) || r[2] > F[2] * 1.3)) F = r;
    const [fx, fzz, fw, fd] = F, f = fzz - fd / 2, wallH = F === q.rects[0] ? h : h - 0.5, n = Math.max(1, q.signs.length), slot = fw / n;
    if (kind === "fire" || (!civic && (cat === "auto" || cat === "storage"))) {
      const store = cat === "storage" && kind !== "fire", bw = store ? 2.6 : 3.8, bays = clamp(Math.floor((fw - (store ? 0.5 : 3)) / (bw + 0.9)), 1, store ? 12 : 4);
      for (let k = 0; k < bays; k++) bigDoor(fx - fw / 2 + 0.8 + bw / 2 + k * (bw + 0.9), f, bw, store ? 2.4 : 3.2, kind === "fire" ? 0xb5281f : store ? 0xd8702a : 0xffe9b8, cat === "auto" && kind !== "fire");
      if (!store) door(fx + fw / 2 - 1.2, f);
      if (cat === "auto") for (let k = 0; k < 4; k++) b.add(T.cyl12, fx + fw / 2 + 0.9, 0.16 + k * 0.3, f + 0.6, 1, 0.28, 1, 0x1a1b1e);
      for (const r of q.rects) if (r !== F) windows(r, [1.7], 4.5);
    } else if (civic) {
      for (const r of q.rects) windows(r, st > 1 ? [1.9, 5.4] : [1.9], 3, r === F ? [[fx, 1.8]] : [], 1.9, 1.7, 0.6);
      gb.add(T.box, fx, 1.5, f - 0.05, 2.8, 2.8, 0.1, 0xffe0a0);
      b.add(T.box, fx, 3.1, f - 1.4, 4.4, 0.3, 2.8, trim); b.add(T.box, fx, 3.35, f - 1.4, 4.3, 0.24, 2.7, SNOW);
      for (const e of [-1, 1]) b.add(T.box, fx + e * 1.9, 1.5, f - 2.6, 0.25, 3, 0.25, trim);
    } else for (let k = 0; k < n; k++) {
      // a shop front: display windows, a door, a striped awning
      const cx = fx - fw / 2 + (k + 0.5) * slot, w = Math.max(1.6, Math.min(slot - 0.6, 16)), [a1, a2] = (SIGN_COLORS[(q.signs[k] || [cat])[0]] || SIGN_COLORS.civic).map((s) => parseInt(s.slice(1), 16));
      gb.add(T.box, cx, 1.65, f - 0.05, w, 2.1, 0.1, 0xffe6ae);
      b.add(T.box, cx, 1.15, f - 0.1, 1.1, 2.3, 0.12, 0x2b3038);
      for (let x = cx - w / 2; x <= cx + w / 2 + 0.01; x += w / Math.max(2, Math.round(w / 2))) D.add(T.box, x, 1.65, f - 0.13, 0.12, 2.1, 0.08, 0x3a3f46);
      for (let j = 0, m = clamp(Math.round(w / 0.9), 2, 16); j < m; j++) b.add(T.box, cx - w / 2 + ((j + 0.5) * w) / m, 2.95, f - 0.6, w / m, 0.1, 1.3, j % 2 ? a2 : a1, 0, 0.42);
      b.add(T.box, cx, 3.18, f - 0.35, w, 0.14, 0.7, SNOW, 0, 0.42);
      gb.add(T.box, cx + Math.min(w / 2 - 0.5, 1.4), 2.1, f - 0.16, 0.8, 0.34, 0.06, 0xff4a3a);   // OPEN, in neon
    }
    if (st > 1 && !civic) windows(F, [5.4], 3.2);
    // the signs: on the wall, and for a shop on a post by the road too
    q.signs.forEach(([c, t], k) => {
      const sx = fx - fw / 2 + (k + 0.5) * slot, m = hangSign(t, c, 99, b.wp(sx, wallH - 0.3, f - 0.4), q.ang, 0.17, slot * 0.94, id);
      // something in front of this bit of wall (a neighbor, or another part of the building): up on posts on
      // the roof instead, clear of whatever's in front
      let top = 0;
      for (const e of [-0.4, 0, 0.4]) {
        const x = sx + e * m.scale.x, p = b.wp(x, 0, f - 1.2), o = inBuilding(p[0], -p[2], q);
        if (covered(x, f - 1.2)) top = Math.max(top, h + 0.5);
        if (o) top = Math.max(top, bldTop(o));
      }
      if (top) {
        const y0 = Math.max(wallH, top) + 0.3;
        m.position.fromArray(b.wp(sx, y0 + m.scale.y / 2, f + 0.5));
        for (const e of [-0.35, 0.35]) b.add(T.box, sx + e * m.scale.x, (wallH + y0) / 2, f + 0.6, 0.15, y0 - wallH, 0.15, 0x5a6068);
      }
    });
    regAdd(id, "big", s0, b, gb, L, regBox(q.x, fz, -q.ang, x0, x1, z0, z1));
    reg = "";
    if (q.signs.length && q.lane) {
      const list = q.signs.slice(0, 4);
      if (cat === "gas") list.push(["price", "GAS 3.19"]);
      const at = pylonSpot(b, q, Math.max(...list.map(([c, t]) => signMat(t, c, 11).w)) * PYLON);
      if (at) pylon(b, gb, L, at[0], at[1], q.ang, list, id + "p");
    }
    if (kind === "school" || kind === "townhall") {
      const sF = regMark(b, gb, L), p = b.wp(fx + 5, 0, f - 5);
      b.add(T.cyl, fx + 5, 5, f - 5, 0.15, 10, 0.15, 0xd0d4da);
      b.add(T.box, fx + 5.9, 9.2, f - 5, 1.7, 1, 0.06, 0x2a4a8a); b.add(T.box, fx + 5.9, 8.95, f - 5, 1.7, 0.2, 0.08, 0xd8342c);
      regAdd(id + "f", "pole", sF, b, gb, L, { x: p[0], y: -p[2], r: 0.4 });
    }
  }
  if (reg) regAdd(id, reg, s0, b, gb, L, regBox(q.x, fz, -q.ang, x0, x1, z0, z1));
  if (q.lane) {
    // the plowed driveway or parking lot, out to the road (it stays put if the building goes)
    const [lx, lz, lw, ll] = q.lane, near = lz + ll / 2, gas = q.signs.some((s) => s[0] === "gas");
    drapeBox(b, lx, lz, lw, ll, 0x7e8794);
    if (isHome) {
      const p = b.wp(lx, 0, near - Math.min(4.8, ll * 0.4)), r = nearestRoad(p[0], -p[2]);
      STARTS[0].drive = { x: p[0], y: -p[2], yaw: wrapAng(r.h + (r.lat > 0 ? -1 : 1) * Math.PI / 2) };
    } else if (kind === "house" && ll > 9 && rnd() < 0.5) {
      const p = b.wp(lx, 0, near - 2.9);
      parkedCar(b, gb, L, p[0], p[2], -q.ang + (rnd() < 0.3 ? Math.PI : 0), id + "c", rnd);
      base();
    } else if (gas && ll > 11) {
      const sG = regMark(b, gb, L), w = clamp(lw, 11, 15), cz = near - Math.max(7.5, ll * 0.55);
      gasPumps(b, gb, lx, cz, w);
      regAdd(id + "g", "big", sG, b, gb, L, regBox(q.x, fz, -q.ang, lx - w / 2, lx + w / 2, cz - 4, cz + 4));
    } else if (lw > 8 && ll > 12) for (let k = 0, n = Math.min(6, Math.floor(lw / 3.4)); k < n; k++) {
      if (rnd() < 0.45) continue;
      const p = b.wp(lx - lw / 2 + 2 + k * 3.2, 0, near - 4.2);
      parkedCar(b, gb, L, p[0], p[2], -q.ang + (rnd() < 0.5 ? Math.PI : 0), id + "c" + k, rnd);
      base();
    }
  }
  // the lit trees in the yard are hit one by one, apart from the house
  yardTrees.forEach(([lx, lz, s], k) => {
    base();
    const sT = regMark(b, gb, L), p = b.wp(lx, 0, lz);
    if (roadDist(p[0], -p[2]) < 2.5 || bldDist(p[0], -p[2]) < 1.5) return;
    pine(b, L, p[0], p[2], s, true, rnd);
    regAdd(`y${q.i}_${k}`, "tree", sT, b, gb, L, { x: p[0], y: -p[2], r: 1.3 * s });
  });
}

const POI_STYLE = {
  church: { label: "Church" }, school: { label: "School" }, fire: { label: "Fire Department" }, fuel: { label: "Gas" },
  library: { label: "Library" }, townhall: { label: "Town Hall" }, highway: { label: "" }, beach: { label: "" }, barn: { label: "" }, silo: { label: "" },
};
function poi(b, gb, L, p, labels) {
  const [kind, x, y, ang, name] = p;
  const rnd = mulberry32(Math.round(x * 13 + y * 7));
  const id = "p" + Math.round(x) + "," + Math.round(y), s0 = regMark(b, gb, L), nLab = labels.length;
  poiBody(b, gb, L, kind, name, x, y, ang, rnd, labels);
  for (let k = nLab; k < labels.length; k++) labels[k].push(id);
  const W = kind === "school" ? 40 : 18, D = kind === "school" ? 22 : 13;
  const box = kind === "highway" ? [-10, 10, -7, 7] : kind === "beach" ? [-8, 8, -5, 5] : kind === "church" ? [-5.6, 5.6, -11.8, 13.2] : kind === "fuel" ? [-8.2, 8.2, -9.2, 12.7]
    : kind === "barn" || kind === "silo" ? [-2.6, 2.6, -2.6, 2.6] : [-W / 2, W / 2, -D / 2, D / 2];
  regAdd(id, kind === "barn" || kind === "silo" ? "silo" : "big", s0, b, gb, L, regBox(x, -y, -ang, ...box));
  // things standing beside it, hit on their own: a church's lit tree, a flagpole
  b.frame(x, 0, -y, -ang);
  const s1 = regMark(b, gb, L);
  if (kind === "church") {
    const q = b.wp(-9, 0, -10);
    pine(b, L, q[0], q[2], 0.9, true, rnd);
    regAdd(id + "t", "tree", s1, b, gb, L, { x: q[0], y: -q[2], r: 1.2 });
  } else if (kind === "highway") {
    // the salt shed: a big brown cone
    b.add(T.box, 20, 1.2, 1, 11, 2.4, 11, 0x8d949c);
    b.add(T.cone, 20, 5.4, 1, 14, 6.4, 14, 0x6a4a34);
    b.add(T.cone, 20, 7.2, 1, 7, 3.2, 7, SNOW);
    b.add(T.box, 20, 1.5, -4.6, 4.5, 3, 0.3, 0x2a2d33);
    const q = b.wp(20, 0, 1);
    regAdd(id + "s", "silo", s1, b, gb, L, { x: q[0], y: -q[2], r: 6 });
    // the radio mast, where it really stands
    const s2 = regMark(b, gb, L), [mx, my] = p[5];
    b.frame(mx, 0, -my, 0); gb.frame(mx, 0, -my, 0);
    for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) b.add(T.box, dx, 17, dz, 0.16, 34, 0.16, 0xb8c0c8);
    for (let h = 2; h < 34; h += 3.2) b.add(T.box, 0, h, 0, 1.8, 0.14, 1.8, h % 6.4 < 3.2 ? 0xc0443a : 0xe9edf2);
    for (const h of [17, 34.3]) gb.add(T.box, 0, h, 0, 0.8, 0.8, 0.8, 0xff3b30);
    regAdd(id + "m", "pole", s2, b, gb, L, { x: mx, y: my, r: 1.2 });
  } else if (kind === "beach") {
    // the park sign by the road, a lifeguard chair waiting for summer, and picnic tables
    const wood = 0x6b4a2e, stand = (key, what, lx, lz, rad, draw) => {
      const m = regMark(b, gb, L), q = b.wp(lx, 0, lz);
      draw();
      regAdd(id + key, what, m, b, gb, L, { x: q[0], y: -q[2], r: rad });
    };
    stand("g", "pole", -16, -12, 2.6, () => {   // faces the trucks coming up the road
      for (const z of [-14.2, -9.8]) { b.add(T.box, -16, 1.3, z, 0.8, 2.6, 0.8, 0x8d8a84); b.add(T.box, -16, 2.7, z, 1, 0.25, 1, SNOW); }
      b.add(T.box, -16, 1.8, -12, 0.25, 1.5, 3.8, 0x5a3a1e);
      gb.add(T.box, -16.16, 2.1, -12, 0.06, 0.22, 3.1, 0xf2d16b); gb.add(T.box, -16.16, 1.6, -12, 0.06, 0.22, 2.4, 0xf2d16b);
      b.add(T.box, -16, 2.65, -12, 0.5, 0.22, 4, SNOW);
    });
    stand("c", "pole", -6, -38, 1, () => {   // across the road
      for (const [x, z] of [[-6.7, -38.7], [-5.3, -38.7], [-6.7, -37.3], [-5.3, -37.3]]) b.add(T.box, x, 1.3, z, 0.18, 2.6, 0.18, 0xf4f1ea);
      b.add(T.box, -6, 2.6, -38, 1.8, 0.18, 1.8, 0xf4f1ea); b.add(T.box, -6, 3.3, -38.8, 1.6, 1.3, 0.16, 0xc0392b); b.add(T.box, -6, 2.78, -37.9, 1.5, 0.2, 1.3, SNOW);
    });
    [[13, -2], [14, 3], [5, 8.5], [-2, 8.5]].forEach(([x, z], k) => stand("t" + k, "pole", x, z, 1.2, () => {
      b.add(T.box, x, 0.8, z, 2.4, 0.14, 1, wood); b.add(T.box, x, 0.95, z, 2.4, 0.2, 1, SNOW);
      for (const o of [-0.95, 0.95]) b.add(T.box, x, 0.48, z + o, 2.4, 0.12, 0.35, wood);
      for (const o of [-0.8, 0.8]) b.add(T.box, x + o, 0.4, z, 0.14, 0.8, 1.7, wood);
    }));
  } else if (kind === "fuel") {
    pylon(b, gb, L, 11, -9, ang, [["gas", (name || "Gas").toUpperCase()], ["price", "GAS 3.19"]], id + "p");
  } else if (kind !== "barn" && kind !== "silo") {
    const q = b.wp(W / 2 + 3, 0, -D / 2 - 4);
    b.add(T.cyl, W / 2 + 3, 5, -D / 2 - 4, 0.15, 10, 0.15, 0xd0d4da);
    regAdd(id + "f", "pole", s1, b, gb, L, { x: q[0], y: -q[2], r: 0.4 });
  }
}
function poiBody(b, gb, L, kind, name, x, y, ang, rnd, labels) {
  b.frame(x, 0, -y, -ang);
  gb.frame(x, 0, -y, -ang);
  if (kind === "highway") {
    // the town highway garage: three lit truck bays, opening onto a plowed yard
    b.add(T.box, 0, 2.7, 0, 20, 5.4, 14, 0xc4b48c);
    addRoof(b, 20, 14, 5.4, 1.7, 0xc4b48c);
    b.add(T.box, 0, 5, -7.05, 20, 0.5, 0.12, 0x24572f);
    for (const dx of [-6.2, 0, 6.2]) {
      b.add(T.box, dx, 2.1, -7.04, 5, 4.2, 0.1, 0x3b3f48);
      gb.add(T.box, dx, 1.9, -7.1, 4.4, 3.7, 0.1, 0xffe0a0);
      for (const y1 of [1, 2, 3]) b.add(T.box, dx, y1, -7.16, 4.4, 0.1, 0.06, 0x7a7f88);
    }
    b.add(T.box, 0, 0.04, -12.5, 24, 0.05, 11, 0x7e8794);
    b.add(T.box, 9, 0.04, -24, 46, 0.05, 12, 0x7e8794);   // the way out, past the bays
    L.line(b, -10, 5.45, -7.6, 10, 5.45, -7.6, 0.7, LIGHT_SETS[0], rnd);
    labels.push([name, x, y, 11]);
  } else if (kind === "beach") {
    // a picnic pavilion with a stone fireplace, beside the parking lot
    for (const dx of [-7.4, -2.5, 2.5, 7.4]) for (const dz of [-4.4, 4.4]) b.add(T.box, dx, 1.5, dz, 0.4, 3, 0.4, 0x6b4a2e);
    b.add(T.box, 0, 0.1, 0, 16, 0.2, 10, 0x9aa0a8);
    addRoof(b, 16, 10, 3, 2.2, 0x6b4a2e);
    b.add(T.box, 5.5, 2.8, 3, 1.6, 5.6, 1.6, 0x8d8a84);
    b.add(T.box, 5.5, 5.7, 3, 1.8, 0.25, 1.8, SNOW);
    gb.add(T.box, 5.5, 0.9, 2.15, 0.9, 0.8, 0.1, 0xff9a3a);
    for (const dx of [-4.5, 0]) { b.add(T.box, dx, 0.9, 0, 2.6, 0.14, 1.1, 0x7a5636); b.add(T.box, dx, 0.5, 0, 2.2, 0.7, 0.3, 0x5a3f28); }
    b.add(T.box, 0, 0.04, -10.5, 24, 0.05, 11, 0x7e8794);
    L.line(b, -8.3, 3.05, -5.6, 8.3, 3.05, -5.6, 0.6, LIGHT_SETS[2], rnd);
    labels.push([name, x, y, 9]);
  } else if (kind === "church") {
    b.add(T.box, 0, 3.6, 2, 11, 7.2, 22, 0xf4f1ea);
    addRoof(b, 22, 11, 7.2, 4.4, 0xf4f1ea);   // ridge along the nave: built across, then turned
    // (the roof above runs side to side; add a nave roof running front to back)
    b.add(T.prism, 0, 7.2 + 2.2, 2, 11, 4.4, 22.4, 0xf4f1ea, Math.PI / 2);
    const a = Math.atan2(4.4, 5.5), Ls = Math.hypot(4.4, 5.5) + 0.6;
    b.add(T.box, -2.9, 7.2 + 2.3, 2, 22.8, 0.35, Ls, SNOW, Math.PI / 2, a);
    b.add(T.box, 2.9, 7.2 + 2.3, 2, 22.8, 0.35, Ls, SNOW, Math.PI / 2, -a);
    // steeple
    b.add(T.box, 0, 6.5, -9.5, 4.4, 13, 4.4, 0xf4f1ea);
    b.add(T.box, 0, 13.1, -9.5, 4.8, 0.3, 4.8, SNOW);
    b.add(T.box, 0, 14.6, -9.5, 3.4, 3, 3.4, 0xe8e4da);
    b.add(T.cone, 0, 20.5, -9.5, 3.8, 9, 3.8, 0x5b6470);
    b.add(T.cone, 0, 19.3, -9.5, 3.2, 3.2, 3.2, SNOW);
    gb.add(T.box, 0, 25.6, -9.5, 0.18, 1.6, 0.18, 0xfff3c0);
    gb.add(T.box, 0, 25.8, -9.5, 0.9, 0.18, 0.18, 0xfff3c0);
    gb.add(T.box, 0, 2.2, -11.75, 1.8, 3.2, 0.1, 0xffd98a);
    gb.add(T.cyl12, 0, 9.5, -11.75, 1.6, 0.1, 1.6, 0xffc26b, 0, Math.PI / 2);
    const cols = [0xff6b5a, 0x6bc4ff, 0xffd66b, 0x8aff8a];
    for (let k = 0; k < 4; k++) {
      for (const sx of [-5.55, 5.55]) gb.add(T.box, sx, 3.6, -5 + k * 4.6, 0.1, 3.4, 1.3, cols[(k + (sx > 0 ? 1 : 0)) % 4]);
    }
    L.line(b, -5.8, 7.25, -8.95, 5.8, 7.25, -8.95, 0.6, LIGHT_SETS[1], rnd);
    labels.push([name || "Church", x, y, 30]);
  } else if (kind === "fuel") {
    const id = "p" + Math.round(x) + "," + Math.round(y);   // as in poi()
    DET.frame(x, 0, -y, -ang);
    gasPumps(b, gb, 0, -4.5, 15);
    let out = 12;   // plowed from the shop to the road
    while (out < 70 && roadDist(...((q) => [q[0], -q[2]])(b.wp(0, 0, -out))) > 0.6) out += 1.5;
    if (out < 70) b.add(T.box, 0, 0.04, (3.5 - out) / 2, 20, 0.05, out + 3.5, 0x7e8794);
    b.add(T.box, 0, 2.2, 8, 14, 4.4, 9, 0xb9a48a);
    b.add(T.box, 0, 4.5, 8, 14.4, 0.3, 9.4, SNOW);
    gb.add(T.box, 0, 1.8, 3.45, 11, 2.2, 0.1, 0xfff1c0);
    b.add(T.box, 0, 1.2, 3.4, 1.3, 2.4, 0.12, 0x2b3038);
    for (let k = 0; k < 7; k++) DET.add(T.box, -5.5 + (k * 11) / 6, 1.8, 3.37, 0.12, 2.2, 0.1, 0x3a3f46);
    const shop = (name || "Gas").toUpperCase();
    hangSign(shop, "gas", 99, b.wp(0, 3.75, 3.35), ang, 0.12, 12, id);
    hangSign(shop, "gas", 99, b.wp(0, 5, -8.6), ang, 0.1, 13, id);
  } else if (kind === "barn" || kind === "silo") {
    b.add(T.cyl12, 0, 7, 0, 5, 14, 5, 0x8e9aa6);
    b.add(T.sph1, 0, 14, 0, 5.1, 3.6, 5.1, SNOW);
  } else {
    // school, library, town hall, fire hall: a brick building with a flat snowy roof
    const big = kind === "school";
    const W = big ? 40 : 18, D = big ? 22 : 13, Hh = big ? 8 : 6.5;
    const col = kind === "fire" ? 0x8e3a2c : kind === "townhall" ? 0xe7e1d3 : 0x9a5a44;
    b.add(T.box, 0, Hh / 2, 0, W, Hh, D, col);
    b.add(T.box, 0, Hh + 0.2, 0, W + 0.6, 0.45, D + 0.6, SNOW);
    if (kind === "fire") {
      for (const dx of [-5, 0, 5]) gb.add(T.box, dx, 2, -D / 2 - 0.05, 3.8, 3.8, 0.1, 0xfff0c8);
    } else {
      for (let k = 0; k < Math.floor(W / 3.5); k++) {
        const wx = -W / 2 + 2 + k * 3.5;
        if (Math.abs(wx) < 2) continue;
        gb.add(T.box, wx, Hh * 0.35, -D / 2 - 0.05, 1.8, 1.6, 0.1, GLOW[k % 3]);
        if (Hh > 7) gb.add(T.box, wx, Hh * 0.72, -D / 2 - 0.05, 1.8, 1.6, 0.1, GLOW[(k + 1) % 3]);
      }
      gb.add(T.box, 0, 1.5, -D / 2 - 0.05, 2.4, 3, 0.1, 0xffe0a0);
    }
    if (kind === "townhall") {
      b.add(T.box, 0, Hh + 2, -D / 2 + 2, 3, 4, 3, 0xe7e1d3);
      b.add(T.cone, 0, Hh + 5.5, -D / 2 + 2, 3.4, 3, 3.4, 0x4c5a4c);
    }
    L.line(b, -W / 2, Hh + 0.05, -D / 2 - 0.4, W / 2, Hh + 0.05, -D / 2 - 0.4, 0.7, LIGHT_SETS[kind === "school" ? 2 : 1], rnd);
    labels.push([name || POI_STYLE[kind].label, x, y, Hh + 5]);
  }
}

function pole(b, x, y, rot) {
  b.frame(x, 0, -y, rot);
  b.add(T.cyl, 0, 4.5, 0, 0.3, 9, 0.3, 0x5a4632);
  b.add(T.box, 0, 8.3, 0, 2.6, 0.18, 0.18, 0x5a4632);
  b.add(T.box, 0, 8.45, 0, 2.7, 0.1, 0.25, SNOW);
}

// ---- text labels (landmarks, road signs) ----
const labelCache = new Map();
function textTexture(text, bg, fg, border) {
  const key = text + bg + fg;
  if (labelCache.has(key)) return labelCache.get(key);
  const c = document.createElement("canvas");
  const g = c.getContext("2d");
  c.width = textWidth(text) + 8; c.height = 13;
  pxBox(g, 0, 0, c.width, c.height, bg, border);
  pxText(g, text, 4, 3, fg, { shadow: false });
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  const out = { tex: t, aspect: c.width / c.height };
  labelCache.set(key, out);
  return out;
}
function labelSprite(text, x, y, z, size) {
  const { tex, aspect } = textTexture(text, "#16203f", "#f2d16b", "#cfd8ee");
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: true, depthWrite: false }));
  s.scale.set(size * aspect, size, 1);
  s.position.set(x, z, -y);
  return s;
}

// ============================================================ Santa's port
// A surprise by the lake: Santa's shipping operation, next to the Brockport Yacht Club. All of it is made up,
// and so is North Pole Lane, which joins two real dead ends so that any truck can drive through it.
const CANDY = [0xd8202a, 0xffffff], GIFT = [0xd8262b, 0x1f8a3a, 0x2a5bd8, 0x9b3ad8, 0xe8eef6, 0xe39b1a];
const portSite = [];   // [kind, x, y, heading of its front, more]
const WORKS = [-1262, 2428], TREE = [-1249, 2393], PIER = [-1158, 2452], SHIP = [-1154, 2475], BELT = { x: -1212, y0: 2314, y1: 2448, z: 12 };
const CRANES = [-1184, -1136];
const portId = (kind, x, y) => `z${kind}${Math.round(x)},${Math.round(y)}`;
// where a spot in the layout ends up, and its piece's id
const portAt = (x, y) => portXY(x, y), portIdAt = (kind, x, y) => portId(kind, ...portXY(x, y));
if (SANTA) {
  const site = (kind, x, y, ang, ...more) => portSite.push([kind, ...portXY(x, y), portAng(ang), ...more]);
  site("workshop", ...WORKS, 3.5); site("tree", ...TREE, 0); site("pier", ...PIER, 0); site("ship", ...SHIP, Math.PI); site("belt", BELT.x, 2381, 0);
  site("stable", -1290, 2322, 0.6); site("letters", -1196, 2396, Math.PI, "LETTERS TO SANTA"); site("cocoa", -1226, 2367, Math.PI, "HOT COCOA"); site("boxes", -1232, 2482, 0.2);
  [["TOYS A-M", 0xa3262a], ["SHIPPING", 0x1f6b3a], ["TOYS N-Z", 0x27508f]].forEach((w, i) => site("warehouse", -1250 + i * 38, 2296, 0, ...w));
  for (const x of CRANES) site("crane", x, PIER[1], 0);
  const at = (s) => edgeAt(portLane, s, [0, 0, 0, 0]);
  for (const [s, turn] of [[22, Math.PI], [portLane.len - 30, 0]]) { const p = at(s); portSite.push(["arch", p[0], p[1], Math.atan2(p[2], p[3]) + turn]); }
  // candy cane lamps down both sides, strung together with lights
  const n = Math.floor((portLane.len - 70) / 17);
  for (let i = 0; i <= n; i++) for (const e of [-1, 1]) {
    const spot = (k) => { const p = at(36 + k * 17), l = e * (portLane.w / 2 + 2.2); return [p[0] + p[3] * l, p[1] - p[2] * l, Math.atan2(p[2], p[3])]; };
    const p = spot(i), q = i < n ? spot(i + 1) : null;
    if (roadDist(p[0], p[1]) > 1.2) portSite.push(["lamp", ...p, q && roadDist(q[0], q[1]) > 1.2 ? q : null, e]);
  }
}
function portPiece(b, gb, L, p) {
  // on hills the whole piece stands at the ground (or the ice) under its own spot
  const bs = [b, gb, DET];
  for (const B of bs) B.hold = standH(p[1], p[2]);
  try { portPieceAt(b, gb, L, p); } finally { for (const B of bs) B.hold = null; }
}
function portPieceAt(b, gb, L, p) {
  const [kind, x, y, ang, extra, extra2] = p, D = DET, id = portId(kind, x, y), rnd = mulberry32(Math.round(x * 7 + y * 3));
  for (const B of [b, gb, D]) B.frame(x, 0, -y, -ang);
  const s0 = regMark(b, gb, L), rot = -ang, ALL = LIGHT_SETS[0], WARM = LIGHT_SETS[1], RW = LIGHT_SETS[3];
  const done = (how, x0, x1, z0, z1) => regAdd(id, how, s0, b, gb, L, regBox(x, -y, rot, x0, x1, z0, z1));
  const stripes = (lx, lz, w, y0, y1, step = 1, shape = T.cyl12) => {
    for (let k = 0, v = y0; v < y1 - 0.01; k++, v += step) { const h = Math.min(step, y1 - v); b.add(shape, lx, v + h / 2, lz, w, h, w, CANDY[k % 2]); }
  };
  const gift = (lx, ly, lz, w, h, d, c = GIFT[(rnd() * 6) | 0]) => {
    const rib = c === 0xe39b1a || c === 0xe8eef6 ? 0xd8262b : 0xffd23a;
    b.add(T.box, lx, ly + h / 2, lz, w, h, d, c);
    b.add(T.box, lx, ly + h / 2, lz, w + 0.08, h + 0.08, Math.min(0.5, d * 0.2), rib);
    b.add(T.box, lx, ly + h / 2, lz, Math.min(0.5, w * 0.2), h + 0.08, d + 0.08, rib);
  };
  const eave = (x0, x1, v, z, set = ALL) => L.line(b, x0, v, z, x1, v, z, 0.8, set, rnd);
  const star = (lx, ly, lz, s) => {
    for (const r of [0, Math.PI / 2]) { gb.add(T.box, lx, ly, lz, s * 0.3, s, s * 0.3, 0xfff08a, r); gb.add(T.box, lx, ly, lz, s, s * 0.3, s * 0.3, 0xfff08a, r); }
    gb.add(T.sph, lx, ly, lz, s * 0.6, s * 0.6, s * 0.6, 0xfffbe0);
  };
  const wreath = (lx, ly, lz, s) => {
    b.add(T.cyl12, lx, ly, lz, s, 0.25, s, 0x1f6b32, 0, Math.PI / 2);
    b.add(T.cyl12, lx, ly, lz - 0.06, s * 0.5, 0.25, s * 0.5, 0x5a1712, 0, Math.PI / 2);
    b.add(T.box, lx, ly - s * 0.45, lz - 0.2, s * 0.35, s * 0.25, 0.12, 0xd11f2a);
  };
  // a hall with its gable end to the front
  const hall = (lx, lz, w, d, h, roofH, col) => {
    const c = b.wp(lx, 0, lz);
    b.frame(c[0], 0, c[2], rot + Math.PI / 2);
    b.add(T.box, 0, h / 2, 0, d, h, w, col);
    addRoof(b, d, w, h, roofH, col, 0.4);
    b.frame(x, 0, -y, rot);
    const f = lz - d / 2;
    for (const e of [-1, 1]) {
      L.line(b, lx + e * (w / 2 + 0.5), h, f - 0.5, lx, h + roofH + 0.4, f - 0.5, 0.6, ALL, rnd);
      L.line(b, lx + e * (w / 2 + 0.6), h, f, lx + e * (w / 2 + 0.6), h, f + d, 0.9, WARM, rnd);
      D.add(T.box, lx + e * w / 2, h / 2, f, 0.5, h, 0.5, 0xf4f1ea);
    }
    for (let v = 1; v < h; v += 0.8) D.add(T.box, lx, v, lz, w + 0.06, 0.07, d + 0.06, shade(col, 0.8));
  };
  const lit = (lx, ly, z, w, h) => {   // a window on a front wall
    gb.add(T.box, lx, ly, z - 0.06, w, h, 0.1, 0xffdf8a);
    D.add(T.box, lx, ly, z - 0.14, w, 0.1, 0.06, 0xf4f1ea); D.add(T.box, lx, ly, z - 0.14, 0.1, h, 0.06, 0xf4f1ea);
    b.add(T.box, lx, ly - h / 2 - 0.1, z - 0.2, w + 0.4, 0.2, 0.4, SNOW);
  };
  const smoke = (lx, v, lz) => { const q = b.wp(lx, v, lz); CHIMS.push({ id, x: q[0], y: -q[2], z: q[1] }); };
  switch (kind) {
    case "workshop": {
      const red = 0xb3262a, white = 0xf4f1ea;
      b.add(T.box, 0, 0.03, -19, 40, 0.05, 18, 0x99a0ac);   // swept plaza
      b.add(T.box, 0, 3.6, 0, 36, 7.2, 16, red);
      addRoof(b, 36, 16, 7.2, 6.4, red, 0.4);
      for (const e of [-1, 1]) {
        hall(e * 13, -5, 9, 12, 8.2, 5.4, 0x1f6b3a);
        lit(e * 13, 2.4, -11, 3.2, 2.6); lit(e * 13, 6.2, -11, 2.4, 2); lit(e * 13, 9.6, -11, 1.4, 1.4);
        for (const k of [5.2, 7.4]) { lit(e * k, 2.4, -8, 1.5, 2); lit(e * k, 5.4, -8, 1.5, 1.6); }
        stripes(e * 3.6, -11.6, 0.7, 0, 5, 0.7);
        b.add(T.box, e * 15.5, 8, 5, 1.6, 14, 1.6, 0x8a4434);   // chimneys
        b.add(T.box, e * 15.5, 15.1, 5, 1.9, 0.4, 1.9, SNOW);
        smoke(e * 15.5, 15, 5);
      }
      for (let v = 0.8; v < 7; v += 0.8) D.add(T.box, 0, v, 0, 36.06, 0.07, 16.06, shade(red, 0.8));
      // the front door, under a porch, and the clock tower over it
      b.add(T.box, 0, 5.2, -10, 8.6, 0.5, 4.6, white); b.add(T.box, 0, 5.6, -10, 8.4, 0.35, 4.4, SNOW);
      gb.add(T.box, 0, 2, -8.1, 4, 4, 0.15, 0xffcf6a); D.add(T.box, 0, 2, -8.25, 0.16, 4, 0.1, 0x5a3a1e);
      b.add(T.box, 0, 10.5, -4.6, 7, 21, 7, red);
      b.add(T.box, 0, 21.1, -4.6, 8.6, 0.7, 8.6, white); b.add(T.box, 0, 21.6, -4.6, 8.4, 0.4, 8.4, SNOW);
      b.add(T.cone, 0, 27, -4.6, 9.6, 11, 9.6, 0x1f6b3a); b.add(T.cone, 0, 30.4, -4.6, 4.2, 4.6, 4.2, SNOW);
      star(0, 34, -4.6, 3.4);
      gb.add(T.cyl12, 0, 17, -8.2, 4.8, 0.15, 4.8, 0xfff3c8, 0, Math.PI / 2);
      b.add(T.box, 0, 17.9, -8.4, 0.24, 1.9, 0.1, 0x1a1b1e); b.add(T.box, 0, 17.6, -8.45, 0.5, 1.2, 0.1, 0x1a1b1e);   // midnight
      for (const e of [-1, 1]) for (const f of [-1, 1]) {
        b.add(T.box, e * 3.5, 10.5, -4.6 + f * 3.5, 0.6, 21, 0.6, white);
        L.line(b, e * 3.8, 1, -4.6 + f * 3.8, e * 3.8, 21, -4.6 + f * 3.8, 0.8, RW, rnd);
      }
      for (const f of [-9, -0.2]) eave(-4.3, 4.3, 21, f);
      eave(-18.4, 18.4, 7.2, -8.6); eave(-18.4, 18.4, 13.9, 0, WARM);
      wreath(0, 12.6, -8.3, 3);
      hangSign("SANTA'S WORKSHOP", "santa", 99, b.wp(0, 9.2, -11.4), ang, 0.17, 18, id);
      done("big", -18, 18, -12.4, 8);
      break;
    }
    case "tree": {
      b.add(T.cyl12, 0, 1.4, 0, 2.2, 2.8, 2.2, 0x5a3a22);
      const tiers = [[2.2, 16, 8], [6.4, 13.4, 7.6], [10.6, 10.6, 7], [14.6, 7.8, 6.4], [18.4, 5, 6]];
      for (const [v, w, h] of tiers) {
        b.add(T.cone, 0, v + h / 2, 0, w, h, w, 0x1c5230); b.add(T.cone, 0, v + h * 0.76, 0, w * 0.5, h * 0.5, w * 0.5, SNOW);
        for (let ring = 0; ring < 3; ring++) {
          const r = (w / 2) * (1 - ring * 0.27) + 0.15, n = Math.round(r * 5);
          for (let k = 0; k < n; k++) { const a = ((k + ring * 0.5) / n) * TAU, q = b.wp(Math.cos(a) * r, v + h * ring * 0.27 + 0.15, Math.sin(a) * r); L.add(q[0], q[1], q[2], ALL[k % ALL.length]); }
          if (!ring) for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; gb.add(T.sph1, Math.cos(a) * r, v - 0.1, Math.sin(a) * r, 0.9, 0.9, 0.9, [0xff4038, 0xffd24a, 0x4aa8ff][k % 3]); }
        }
      }
      star(0, 26.4, 0, 4);
      for (let k = 0; k < 12; k++) { const a = rnd() * TAU, r = 3.4 + rnd() * 3.6, s = 1 + rnd() * 1.2; gift(Math.cos(a) * r, 0, Math.sin(a) * r, s, s * 0.9, s); }
      regAdd(id, "tree", s0, b, gb, L, { x, y, r: 3 });
      for (let k = 0; k < 44; k++) { const a = (k / 44) * TAU; b.add(T.box, Math.cos(a) * 11.5, 0.06, Math.sin(a) * 11.5, 2, 0.1, 0.4, 0x5a4026, -a); }   // railway sleepers
      break;
    }
    case "warehouse": {
      hall(0, 0, 32, 34, 8.5, 6, extra2);
      for (let k = -1; k <= 1; k++) {
        // loading bays, with the gifts stacked up inside
        gb.add(T.box, k * 9.6, 2.5, -17.05, 5.4, 4.6, 0.1, 0xffe2a0);
        for (const e of [-1, 1]) b.add(T.box, k * 9.6 + e * 2.9, 2.6, -17.2, 0.4, 5.2, 0.4, 0xf4f1ea);
        b.add(T.box, k * 9.6, 5.2, -17.2, 6.2, 0.5, 0.5, 0xf4f1ea);
        for (let j = 0; j < 5; j++) gift(k * 9.6 - 1.8 + (j % 3) * 1.6 + (j > 2 ? 0.8 : 0), j > 2 ? 1.5 : 0.1, -17.5, 1.4, 1.35, 0.8);
        wreath(k * 9.6, 6.9, -17.2, 1.6);
      }
      gb.add(T.cyl12, 0, 12.2, -17.05, 2, 0.1, 2, 0xffe2a0, 0, Math.PI / 2);
      hangSign(extra, "santa", 99, b.wp(0, 9.4, -17.4), ang, 0.22, 20, id);
      done("big", -16, 16, -17.6, 17);
      b.add(T.box, 0, 0.03, -23.5, 34, 0.05, 13, 0x7e8794);   // the yard, with trucks at the bays
      for (const k of [-1, 1]) {
        const s1 = regMark(b, gb, L), lx = k * 9.6 + 4.2, tid = id + "t" + k, c = k < 0 ? 0xb3202a : 0x1f6b3a;
        b.add(T.box, lx, 2.3, -22.4, 2.6, 2.8, 8, 0xf4f4f0); b.add(T.box, lx, 3.8, -22.4, 2.6, 0.3, 8, SNOW); b.add(T.box, lx, 1.4, -22.4, 2.64, 0.5, 8.04, c);
        b.add(T.box, lx, 1.7, -27.9, 2.4, 2.4, 2.4, c); b.add(T.box, lx, 2.3, -29.12, 2.1, 0.8, 0.06, 0x9fd0ff); b.add(T.box, lx, 3, -27.9, 2.4, 0.25, 2.4, SNOW);
        for (const z of [-19.6, -21, -27.8]) b.add(T.cyl12, lx, 0.5, z, 1, 2.7, 1, 0x15171b, Math.PI / 2, Math.PI / 2);
        for (const e of [-1, 1]) {
          gb.add(T.box, lx + e * 0.8, 1, -29.15, 0.4, 0.3, 0.06, 0xfff2c0);
          hangSign("NORTH POLE EXPRESS", "santa", 99, b.wp(lx + e * 1.36, 2.6, -22.4), ang + e * Math.PI / 2, 0.07, 7.4, tid);
        }
        regAdd(tid, "car", s1, b, gb, L, regBox(x, -y, rot, lx - 1.3, lx + 1.3, -29.2, -18.4));
      }
      break;
    }
    case "pier": {
      b.add(T.box, 0, 0.2, 0, 106, 0.4, 13, 0x7a6a56); b.add(T.box, 0, 0.42, 0, 106, 0.04, 10, 0xd8dee8);
      for (let k = -52; k <= 52; k += 4) for (const e of [-1, 1]) D.add(T.box, k, 0.2, e * 6.6, 0.6, 1, 0.5, 0x4a3a2a);
      for (let k = -48; k <= 40; k += 11) for (const e of [-1, 1]) {
        stripes(k, e * 6, 0.35, 0.4, 4.4, 0.5, T.cyl); gb.add(T.sph1, k, 4.7, e * 6, 0.8, 0.8, 0.8, 0xfff0b0);
        if (k < 40) for (const h of [0, 1]) L.line(b, k + h * 5.5, 4.4 - h * 1.1, e * 6, k + 5.5 + h * 5.5, 3.3 + h * 1.1, e * 6, 0.7, ALL, rnd);
      }
      for (let k = 0; k < 9; k++) { const s = 1.4 + rnd(); gift(-40 + k * 8.5 + rnd() * 3, 0.4, 2.5 + rnd() * 2, s, s, s); }
      // the candy-striped lighthouse at the end is all the plow can knock down here
      const s1 = regMark(b, gb, L);
      stripes(48, 0, 5, 0.4, 15.4, 2.5);
      b.add(T.cyl12, 48, 15.7, 0, 6.6, 0.6, 6.6, 0xf4f1ea); gb.add(T.cyl12, 48, 17.2, 0, 3.4, 2.6, 3.4, 0xfff0b0);
      b.add(T.cone, 48, 20, 0, 5, 3.2, 5, 0xb3202a); b.add(T.cone, 48, 20.9, 0, 2.4, 1.6, 2.4, SNOW);
      for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, q = b.wp(48 + Math.cos(a) * 3.4, 16.2, Math.sin(a) * 3.4); L.add(q[0], q[1], q[2], ALL[k % 5]); }
      regAdd(id, "silo", s1, b, gb, L, { x: x + 48, y, r: 2.6 });
      break;
    }
    case "ship": {   // its side faces the pier; -x is the bow, out toward the lake
      const red = 0xa8202a, white = 0xf4f1ea;
      b.add(T.box, 3, 0.9, 0, 72, 1.8, 14, 0x23262c); b.add(T.box, 3, 3.7, 0, 72, 3.8, 14.4, red); b.add(T.box, 3, 5.8, 0, 72.2, 0.5, 14.6, white);
      for (const [lx, w, h] of [[-35.5, 11.6, 6.4], [-39, 8.6, 7], [-42, 5.4, 7.6], [-44.6, 2.4, 8.2]]) { b.add(T.box, lx, h / 2, 0, 5, h, w, red); b.add(T.box, lx, h + 0.1, 0, 5, 0.4, w + 0.2, white); }
      b.add(T.box, 3, 6.15, 0, 70, 0.25, 13.6, SNOW);
      for (let k = 0; k < 6; k++) for (const e of [-1, 1]) for (let j = 0; j < (k % 2) + 2; j++) gift(-27 + k * 8, 6.2 + j * 3, e * 3.2, 7, 2.9, 5.6);
      b.add(T.box, 31, 10, 0, 11, 8, 12.6, white); b.add(T.box, 30, 15.4, 0, 8, 3, 14.6, white); b.add(T.box, 30, 17.1, 0, 8.6, 0.5, 15, SNOW);
      gb.add(T.box, 25.95, 15.6, 0, 0.1, 1.3, 13.4, 0xffdf8a);
      stripes(34, 0, 3.6, 17, 24, 1.4);
      smoke(34, 24, 0);
      for (const lx of [-33, 24]) b.add(T.cyl, lx, 14, 0, 0.4, 18, 0.4, 0x8a5a34);
      for (const [a0, v0, a1, v1] of [[-45, 8.4, -33, 23], [-33, 23, 24, 23], [24, 23, 39, 10]]) L.line(b, a0, v0, 0, a1, v1, 0, 0.9, ALL, rnd);
      star(-33, 24, 0, 2);
      for (const e of [-1, 1]) {
        gb.add(T.box, 30, 15.6, e * 7.36, 7, 1.3, 0.08, 0xffdf8a);
        for (let k = 0; k < 4; k++) for (const v of [8.4, 11.4]) gb.add(T.box, 27.4 + k * 2.4, v, e * 6.36, 1.2, 1.2, 0.08, 0xffdf8a);
        eave(-33, 39, 6.1, e * 7.5, RW); eave(26, 34, 17.4, e * 7.6);
        hangSign("S.S. SLEIGH BELLE", "santa", 99, b.wp(-12, 3.9, e * 7.35), ang + (e > 0 ? Math.PI : 0), 0.22, 30, id);
      }
      done("big", -46, 39, -7.4, 7.4);
      break;
    }
    case "crane": {   // straddles the pier, its arm out over the ship
      for (const e of [-1, 1]) {
        for (const f of [-1, 1]) stripes(e * 3.4, f * 5, 0.9, 0.4, 20, 1.6, T.box);
        b.add(T.box, e * 3.4, 20.4, -9, 0.9, 1.2, 40, 0xb3202a);
        L.line(b, e * 3.4, 21.3, -29, e * 3.4, 21.3, 11, 1, WARM, rnd); L.line(b, e * 3.9, 1, 5.5, e * 3.9, 20, 5.5, 1, RW, rnd);
      }
      for (const z of [-28.6, -9, 10.6]) b.add(T.box, 0, 20.4, z, 7, 0.9, 0.9, 0xf4f1ea);
      b.add(T.box, 0, 20.4, 8, 3, 2.6, 3, 0xf4f1ea); gb.add(T.box, 0, 20.6, 6.4, 2.2, 1.2, 0.1, 0xffdf8a);
      gb.add(T.sph, 0, 22.2, -28.6, 0.9, 0.9, 0.9, 0xff3b30);
      done("big", -4, 4, -5.6, 5.6);
      break;
    }
    case "belt": {   // gifts ride this from the warehouses, over the road, to the pier
      const len = BELT.y1 - BELT.y0;
      b.add(T.box, 0, BELT.z - 0.3, 0, 3, 0.5, len, 0x30343c);
      for (const e of [-1, 1]) {
        b.add(T.box, e * 1.6, BELT.z + 0.1, 0, 0.3, 0.9, len, 0xb3202a);
        L.line(b, e * 1.8, BELT.z - 0.4, -len / 2, e * 1.8, BELT.z - 0.4, len / 2, 0.9, e < 0 ? ALL : RW, rnd);
      }
      for (let z = -len / 2 + 2; z <= len / 2; z += 11) {
        const q = b.wp(0, 0, z);
        if (roadDist(q[0], -q[2]) > 2.5) for (const e of [-1, 1]) stripes(e * 1.5, z, 0.45, 0, BELT.z - 0.5, 1.2, T.box);
      }
      b.add(T.box, 0, 6, -len / 2 - 3.4, 2.8, 0.4, 13.4, 0x8a929c, 0, -1.05);   // the chute down to the pier
      done("big", -2, 2, -len / 2, len / 2);
      break;
    }
    case "stable": {
      hall(0, 0, 11, 15, 4, 4.2, 0x8a5a34);
      for (const e of [-1, 1]) gb.add(T.box, e * 2.6, 1.5, -7.56, 3.4, 2.8, 0.1, 0xffd890);
      hangSign("REINDEER STABLE", "santa", 99, b.wp(0, 4.3, -7.9), ang, 0.1, 10, id);
      for (let k = -9; k <= 9; k += 3) { b.add(T.box, k, 0.7, -16, 0.2, 1.4, 0.2, 0xf4f1ea); if (k < 9) for (const v of [0.6, 1.2]) b.add(T.box, k + 1.5, v, -16, 3, 0.14, 0.1, 0xf4f1ea); }
      eave(-9, 9, 1.5, -16);
      done("barn", -5.5, 5.5, -7.6, 7.5);
      break;
    }
    case "letters": case "cocoa": {
      const big = kind === "letters", w = big ? 11 : 7, d = big ? 8 : 5;
      hall(0, 0, w, d, 3.4, 3, big ? 0x27508f : 0x6f4a30);
      gb.add(T.box, w * 0.2, 1.8, -d / 2 - 0.05, w * 0.4, 1.6, 0.1, 0xffdf8a);
      b.add(T.box, -w * 0.26, 1.1, -d / 2 - 0.08, 1.2, 2.2, 0.12, 0xb3202a); wreath(-w * 0.26, 1.6, -d / 2 - 0.2, 0.8);
      hangSign(extra, "santa", 99, b.wp(0, 3.7, -d / 2 - 0.7), ang, 0.1, w + 1, id);
      if (big) {   // a mailbox the size of a car
        b.add(T.box, -8, 1.8, -4, 2.2, 3.6, 2.2, 0xb3202a); b.add(T.cyl12, -8, 3.6, -4, 2.2, 2.2, 2.2, 0xb3202a, 0, Math.PI / 2);
        b.add(T.box, -8, 3, -5.15, 1.6, 0.3, 0.1, 0x15171b); b.add(T.box, -8, 4.75, -4, 1.6, 0.2, 2.2, SNOW);
      }
      smoke(0, 6.6, 1);
      done("shack", -w / 2, w / 2, -d / 2 - 0.5, d / 2);
      break;
    }
    case "boxes":   // shipping containers, gift-wrapped
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) for (let k = 0, n = 1 + ((rnd() * 3) | 0); k < n; k++) gift(-9 + i * 8, k * 2.8, -15 + j * 9, 2.8, 2.7, 7);
      done("big", -10.5, 8.5, -18.5, 15.5);
      break;
    case "arch":   // two giant candy canes that meet over the road
      for (const e of [-1, 1]) {
        const s1 = regMark(b, gb, L), hid = id + e, q = b.wp(e * 11, 0, 0);
        stripes(e * 11, 0, 1.5, 0, 9.6, 1.2);
        for (let k = 0; k < 7; k++) {
          const a = ((k + 0.5) / 7) * Math.PI / 2;
          b.add(T.box, e * 11 * Math.cos(a), 9.6 + 5.4 * Math.sin(a), 0, 1.5, 2.6, 1.5, CANDY[k % 2], Math.PI / 2, Math.atan2(-e * 11 * Math.sin(a), 5.4 * Math.cos(a)));
        }
        for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI / 2, w = b.wp(e * 12 * Math.cos(a), 9.8 + 6.4 * Math.sin(a), 0); L.add(w[0], w[1], w[2], ALL[k % 5]); }
        for (const f of [-0.9, 0.9]) L.line(b, e * 11, 0.5, f, e * 11, 9.6, f, 0.7, ALL, rnd);
        if (e > 0) {
          star(0, 17.6, 0, 3.4); b.add(T.box, 0, 11.6, 0, 18.6, 2.8, 0.4, 0x7a1419); b.add(T.box, 0, 13.1, 0, 18.8, 0.3, 0.8, SNOW);
          for (const f of [-1, 1]) { hangSign("SANTA'S SECRET PORT", "santa", 99, b.wp(0, 11.6, f * 0.3), ang + (f > 0 ? Math.PI : 0), 0.15, 18, hid); eave(-9.2, 9.2, 10.1, f * 0.5, WARM); }
        }
        regAdd(hid, "pole", s1, b, gb, L, { x: q[0], y: -q[2], r: 0.9 });
      }
      break;
    case "lamp": {
      const e = -extra2;   // the crook leans over the road
      stripes(0, 0, 0.4, 0, 4.8, 0.6, T.cyl);
      for (const [lx, v, c] of [[0.3, 5, 1], [0.8, 5.2, 0], [1.3, 4.95, 1]]) b.add(T.box, e * lx, v, 0, 0.6, 0.4, 0.4, CANDY[c]);
      gb.add(T.sph1, e * 1.45, 4.3, 0, 0.8, 0.8, 0.8, 0xfff0b0);
      if (extra) {
        const mx = (x + extra[0]) / 2, my = (y + extra[1]) / 2;
        b.frame(0, 0, 0, 0);
        L.line(b, x, 4.7, -y, mx, 3.5, -my, 0.7, ALL, rnd); L.line(b, mx, 3.5, -my, extra[0], 4.7, -extra[1], 0.7, ALL, rnd);
      }
      regAdd(id, "pole", s0, b, gb, L, { x, y, r: 0.5 });
      break;
    }
  }
}

// ============================================================ chunks of scenery around the truck
const CH = 200;
const chunkKey = (cx, cy) => (cx + 1000) * 4096 + (cy + 1000);
const chunkPort = new Map(), chunkHouses = new Map(), chunkPois = new Map(), chunkPoles = new Map(), chunkStakes = new Map();
function pushTo(map, x, y, v) {
  const k = chunkKey(Math.floor(x / CH), Math.floor(y / CH));
  let a = map.get(k);
  if (!a) map.set(k, (a = []));
  a.push(v);
}
// the highway yard and the beach have buildings of their own
for (const q of blds) if (!q.gone && (hwyHouse < 0 || q.h !== hwyHouse) && !clearings.some((c) => Math.hypot(c[0] - q.x, c[1] - q.y) < c[2] + 4)) pushTo(chunkHouses, q.x, q.y, q);
for (const p of M.pois) pushTo(chunkPois, p[1], p[2], p);
for (const p of portSite) pushTo(chunkPort, p[1], p[2], p);
for (const e of edges) {
  const da = nodes[e.a].edges.length > 1 ? 14 : 4, db = nodes[e.b].edges.length > 1 ? 14 : 4;
  for (let s = da; s < e.len - db; s += 36) {
    edgeAt(e, s, tmpA);
    for (const side of [-1, 1]) {
      const off = (e.w / 2 + 2.6) * side;
      pushTo(chunkStakes, tmpA[0] + tmpA[3] * off, tmpA[1] - tmpA[2] * off, [tmpA[0] + tmpA[3] * off, tmpA[1] - tmpA[2] * off]);
    }
  }
}
// The Lake Ontario State Parkway has no utility poles: none along it or its ramps (the unnamed class 0
// roads), and none from a crossing road within 15 m of its pavement. Nor do other places' motorways.
// the Lake Ontario State Parkway (through Hamlin and Hilton) and its ramps, the unnamed roads joined to it, have
// no poles, and neither do motorways
const parkwayEdges = new Set(edges.filter((e) => e.name === "Lake Ontario State Parkway").map((e) => e.i));
{
  const on = new Set();
  for (const i of parkwayEdges) on.add(edges[i].a).add(edges[i].b);
  for (let grew = true; grew; ) {
    grew = false;
    for (const e of edges) if (!parkwayEdges.has(e.i) && e.cls === 0 && e.name === "Unnamed road" && (on.has(e.a) || on.has(e.b))) {
      parkwayEdges.add(e.i); on.add(e.a).add(e.b); grew = true;
    }
  }
}
const isParkway = (e) => parkwayEdges.has(e.i) || (e.flags & 2) > 0;
const parkway = edges.filter(isParkway);
function byParkway(x, y) {
  for (const e of parkway) {
    const r = e.w / 2 + 15, p = e.pts;
    if (x < e.minx - r || x > e.maxx + r || y < e.miny - r || y > e.maxy + r) continue;
    for (let j = 0; j < p.length - 2; j += 2) {
      const dx = p[j + 2] - p[j], dy = p[j + 3] - p[j + 1];
      const t = clamp(((x - p[j]) * dx + (y - p[j + 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      if (Math.hypot(p[j] + dx * t - x, p[j + 1] + dy * t - y) < r) return true;
    }
  }
  return false;
}
for (const e of edges) {
  if (e.cls > 2 || isParkway(e)) continue;
  const side = e.i % 2 ? 1 : -1;
  for (let s = 20; s < e.len - 15; s += 48) {
    edgeAt(e, s, tmpA);
    const off = (e.w / 2 + 3.8) * side;
    const px = tmpA[0] + tmpA[3] * off, py = tmpA[1] - tmpA[2] * off;
    if (!byParkway(px, py)) pushTo(chunkPoles, px, py, [px, py, -Math.atan2(tmpA[2], tmpA[3])]);
  }
}

// ---- fields and forests behind the houses ----
// Back from the roads the land is forest, wetland, open snow or one of the crops farmers grow in
// western New York, wherever it really is (see REAL below). Past the edge of the real map, a jittered
// grid of made-up seeds about 330 m apart decides: every 50 m block takes after its nearest seed.
const CROPS = {
  //        row spacing (m), color of the soil showing along the rows
  corn:     { gap: 10 / 3, soil: 0xc2ad84 },
  soybeans: { gap: 10 / 3, soil: 0xb5a288 },
  wheat:    { gap: 2.5, soil: 0xa9bf98 },
  cabbage:  { gap: 5, soil: 0xa8988a },
  pumpkins: { gap: 5, soil: 0xb0a084 },
  apples:   { gap: 10, soil: 0xcfd3cc },
  grapes:   { gap: 5, soil: 0xbcae9c },
  hay:      { gap: 10, soil: 0xd2c698 },
};
const LAND_MIX = [["forest", 36], ["corn", 15], ["wheat", 10], ["cabbage", 9], ["soybeans", 8], ["apples", 8], ["pumpkins", 5], ["hay", 5], ["grapes", 4]];
// The real land comes from places/<id>/land.js: the USDA's satellite crop map, on a grid of 20 m squares, each
// open ground, forest, wetland or a crop. The made-up seeds only fill in where it has nothing.
const REAL = (() => {
  const D = window.PLOW_LAND;
  if (!D) return null;
  const t = new Uint8Array(D.w * D.h), kinds = [];
  D.rows.forEach((row, j) => {
    let i = j * D.w;
    for (const m of row.matchAll(/([a-zA-Z])(\d*)/g)) {
      const n = +(m[2] || 1), c = m[1].toLowerCase(), v = (c.charCodeAt(0) - 97) * 2 + (c !== m[1] ? 1 : 0);   // a capital: rows run north-south
      t.fill(v, i, i + n);
      i += n;
    }
  });
  D.types.forEach((type, k) => { kinds[k * 2] = { type, ns: false }; kinds[k * 2 + 1] = { type, ns: true }; });
  return { ...D, t, kinds };
})();
function realLand(x, y) {
  if (!REAL) return null;
  const i = Math.floor((x - REAL.x0) / REAL.cell), j = Math.floor((y - REAL.y0) / REAL.cell);
  if (i < 0 || j < 0 || i >= REAL.w || j >= REAL.h) return null;
  const v = REAL.t[j * REAL.w + i];
  return v > 1 ? REAL.kinds[v] : null;
}
const SEED_GAP = 330, seedCache = new Map();
function landSeed(i, j) {
  const k = (i + 500) * 2048 + j + 500;
  let s = seedCache.get(k);
  if (!s) {
    const r = mulberry32(k * 2654435 + 91);
    r();
    s = { x: (i + 0.15 + r() * 0.7) * SEED_GAP, y: (j + 0.15 + r() * 0.7) * SEED_GAP, type: "forest", ns: r() < 0.5 };
    let q = r() * 100;
    for (const [type, w] of LAND_MIX) { q -= w; if (q <= 0) { s.type = type; break; } }
    const real = realLand(s.x, s.y);   // where the real map knows, a seed takes after it (footpaths start from forest seeds)
    if (real) s.type = real.type;
    seedCache.set(k, s);
  }
  return s;
}
function landAt(x, y) {
  const real = realLand(x, y);
  if (real) return real;
  x = (Math.floor(x / 50) + 0.5) * 50; y = (Math.floor(y / 50) + 0.5) * 50;
  const i = Math.floor(x / SEED_GAP), j = Math.floor(y / SEED_GAP);
  let best = null, bd = 1e9;
  for (let a = i - 1; a <= i + 1; a++) for (let c = j - 1; c <= j + 1; c++) {
    const s = landSeed(a, c), d = Math.max(Math.abs(s.x - x), Math.abs(s.y - y));
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
// the 10 m squares of a chunk that are field or forest: well back from the road, clear of buildings
const CELL = 10, LAND_SETBACK = 34;
function landCells(cx, cy) {
  const x0 = cx * CH, y0 = cy * CH, out = [];
  const nearPois = M.pois.filter((p) => Math.abs(p[1] - x0 - CH / 2) < CH / 2 + 45 && Math.abs(p[2] - y0 - CH / 2) < CH / 2 + 45);
  const nearWoods = woods.filter((w) => !(w.maxx < x0 || w.minx > x0 + CH || w.maxy < y0 || w.miny > y0 + CH));
  for (let i = 0; i < CH / CELL; i++) for (let j = 0; j < CH / CELL; j++) {
    const x = x0 + (i + 0.5) * CELL, y = y0 + (j + 0.5) * CELL;
    const rd = roadDist(x, y);
    if (x * x + y * y > (M.radius + 300) ** 2 || rd < 13 || inLake(x, y) || inPort(x, y) || inStream(x, y, CELL * 0.45)) continue;
    if (nearPois.some((p) => Math.hypot(p[1] - x, p[2] - y) < 42)) continue;
    const wd = nearWoods.find((w) => pointInPoly(x, y, w.f)), land = landAt(x, y);
    if (wd ? wd.orchard : land.type === "open" || (rd < LAND_SETBACK && land.type !== "forest")) continue;
    if (rd < LAND_SETBACK && clearings.some((c) => Math.hypot(c[0] - x, c[1] - y) < c[2])) continue;
    let clear = true;
    housesNear(x, y, 60, (h) => {
      if (clear && Math.hypot(H[h * HS] - x, H[h * HS + 1] - y) < 21) clear = false;
    });
    if (!clear || bldDist(x, y) < 9) continue;
    // the real woods get their trees in buildChunk, and only brush here; forests thin out toward the road
    out.push({ x, y, type: wd ? "woods" : rd < LAND_SETBACK ? "edge" : land.type, ns: land.ns });
  }
  return out;
}
// ---- footpaths through the forests ----
// About 4 in 10 forests have one: a winding track of trodden snow. Where it can it starts at a road,
// with a trailhead post, and it ends at the far side of the trees.
// the woods on a grid of 200 m squares, so asking about a spot looks at only a few (Kirkland has hundreds)
const woodsGrid = new Map();
for (const w of woods) if (!w.orchard) for (let ix = Math.floor(w.minx / 200); ix <= Math.floor(w.maxx / 200); ix++) for (let iy = Math.floor(w.miny / 200); iy <= Math.floor(w.maxy / 200); iy++) {
  const k = gk(ix, iy), a = woodsGrid.get(k);
  if (a) a.push(w); else woodsGrid.set(k, [w]);
}
const wooded = (x, y) => landAt(x, y).type === "forest" || (woodsGrid.get(gk(Math.floor(x / 200), Math.floor(y / 200))) || []).some((w) => x > w.minx && x < w.maxx && y > w.miny && y < w.maxy && pointInPoly(x, y, w.f));
const TRAIL_REACH = 300, trailCache = new Map();
function trailOpen(x, y) {
  if (x * x + y * y > M.radius ** 2 || inPort(x, y) || inLake(x, y) || inStream(x, y) || !wooded(x, y)) return false;
  if (M.pois.some((p) => Math.hypot(p[1] - x, p[2] - y) < 42)) return false;
  let clear = true;
  housesNear(x, y, 24, (h) => { if (clear && Math.hypot(H[h * HS] - x, H[h * HS + 1] - y) < 22) clear = false; });
  return clear && bldDist(x, y) > 11;
}
function makeTrail(key, x, y, always = false) {
  if (trailCache.get(key) || (trailCache.has(key) && !always)) return trailCache.get(key);
  trailCache.set(key, null);
  const r = mulberry32(key * 7919 + 17);
  r();
  if ((r() > 0.55 && !always) || !trailOpen(x, y) || roadDist(x, y) < 12) return null;
  // set off toward the nearest road that can be reached through the trees
  let ang = r() * TAU, bd = 1e9;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU;
    for (let d = 10; d < Math.min(bd, TRAIL_REACH); d += 10) {
      const px = x + Math.sin(a) * d, py = y + Math.cos(a) * d;
      if (roadDist(px, py) < 6) { bd = d; ang = a; break; }
      if (!trailOpen(px, py)) break;
    }
  }
  const heads = [], walk = (a0) => {
    const out = [], p1 = r() * TAU, p2 = r() * TAU;
    for (let d = 0, px = x, py = y; d < TRAIL_REACH; d += 5) {
      const a = a0 + 0.55 * Math.sin(d / 30 + p1) + 0.3 * Math.sin(d / 13 + p2);
      px += Math.sin(a) * 5; py += Math.cos(a) * 5;
      const rd = roadDist(px, py);
      if (rd < 3.5) { heads.push([px, py, a]); break; }
      if (!trailOpen(px, py)) break;
      out.push([px, py]);
    }
    return out;
  };
  const back = walk(ang), pts = [...back.reverse(), [x, y], ...walk(ang + Math.PI + (r() - 0.5))];
  if (pts.length < (always ? 9 : 16)) return null;
  const t = { pts, heads };
  trailCache.set(key, t);
  return t;
}
// Each square mile with any forest in it gets one shack beside a footpath, with a burn barrel smoking
// out front. If none of its forests has a path, one is given a path.
const MILE = 1609.34, shackCache = new Map(), seedKey = (i, j) => (i + 500) * 2048 + j + 500;
function shackSite(t, key) {
  const mid = t.pts.length >> 1, r = mulberry32(key * 31 + 7);
  for (let k = 0; k < t.pts.length - 4; k++) {
    const i = mid + (k % 2 ? -1 : 1) * ((k + 1) >> 1);
    if (i < 2 || i > t.pts.length - 3) continue;
    const [x, y] = t.pts[i], a = Math.atan2(t.pts[i + 1][0] - t.pts[i - 1][0], t.pts[i + 1][1] - t.pts[i - 1][1]);
    for (const side of r() < 0.5 ? [1, -1] : [-1, 1]) {
      const ux = Math.cos(a) * side, uy = -Math.sin(a) * side;   // away from the path
      const at = (d) => [x + ux * d, y + uy * d], [sx, sy] = at(10), [mx, my] = at(8);
      if (!trailOpen(sx, sy) || roadDist(sx, sy) < 25 || t.pts.some((p) => Math.hypot(p[0] - sx, p[1] - sy) < 7.5)) continue;
      const f = Math.atan2(-ux, -uy), b = at(5);   // it faces the path; the barrel is out front, to one side
      return { id: "k" + key, x: sx, y: sy, mx, my, face: f, bx: b[0] + Math.sin(a) * 2.4, by: b[1] + Math.cos(a) * 2.4 };
    }
  }
  return null;
}
function shackAt(cx, cy) {
  const key = (cx + 50) * 128 + cy + 50;
  if (shackCache.has(key)) return shackCache.get(key);
  const seeds = [];
  for (let i = Math.floor((cx * MILE) / SEED_GAP) - 1; i * SEED_GAP < (cx + 1) * MILE; i++) for (let j = Math.floor((cy * MILE) / SEED_GAP) - 1; j * SEED_GAP < (cy + 1) * MILE; j++) {
    const s = landSeed(i, j);
    if (s.type === "forest" && Math.floor(s.x / MILE) === cx && Math.floor(s.y / MILE) === cy) seeds.push([seedKey(i, j), s]);
  }
  let site = null;
  for (const always of [false, true]) for (const [k, s] of seeds) {
    const t = site ? null : makeTrail(k, s.x, s.y, always);
    if (t) site = shackSite(t, key);
  }
  // nothing yet: try all over the square for a corner of forest with room for a path
  for (let i = 0; i < 256 && !site; i++) {
    const x = (cx + ((i % 16) + 0.5) / 16) * MILE, y = (cy + ((i >> 4) + 0.5) / 16) * MILE;
    if (!trailOpen(x, y)) continue;
    const t = makeTrail(6e6 + key * 256 + i, x, y, true);
    site = t && shackSite(t, key);
    if (site) site.trail = t;   // not one of the forests' own, so chunkTrails has to be told of it
  }
  shackCache.set(key, site);
  return site;
}
function shack(b, gb, L, h) {
  // boards, a rusty tin roof with snow on it, a stovepipe, a lit window and a stack of firewood
  let s0 = regMark(b, gb, L);
  b.frame(h.x, 0, -h.y, -h.face); gb.frame(h.x, 0, -h.y, -h.face);
  h.gz = b.gnd;   // the ground it stands on, for the smoke from its barrel
  b.add(T.box, 0, 1.2, 0, 4.4, 2.4, 3.2, 0x7a6048);
  for (let k = 0; k < 6; k++) b.add(T.box, -2 + k * 0.8, 1.2, -1.62, 0.1, 2.4, 0.06, 0x4c3a2a);
  b.add(T.box, 0, 2.62, -0.2, 5, 0.14, 4.2, 0x8a4a2e, 0, 0.14);
  b.add(T.box, 0.3, 2.8, 0, 4.3, 0.24, 3.4, SNOW, 0, 0.14);
  b.add(T.box, -1, 1, -1.66, 0.95, 1.9, 0.08, 0x3d2c1e);
  gb.add(T.box, 1, 1.45, -1.67, 0.9, 0.7, 0.08, 0xffc86a);
  b.add(T.box, 1, 1.45, -1.72, 0.08, 0.7, 0.04, 0x3d2c1e);
  b.add(T.cyl, 1.5, 3.4, 0.8, 0.3, 1.8, 0.3, 0x3b3f46);
  for (let k = 0; k < 6; k++) b.add(T.cyl, 2.6, 0.2 + (k % 3) * 0.34, -0.8 + (k / 3 | 0) * 1.1, 0.34, 1, 0.34, k % 2 ? 0x8a6a44 : 0x6f5234, 0, Math.PI / 2);
  b.add(T.box, 2.6, 1.12, -0.25, 0.6, 0.14, 2.2, SNOW);
  regAdd(h.id, "shack", s0, b, gb, L, regBox(h.x, -h.y, -h.face, -2.4, 2.9, -1.8, 1.8));
  // the burn barrel
  s0 = regMark(b, gb, L);
  b.frame(h.bx, 0, -h.by, 0); gb.frame(h.bx, 0, -h.by, 0);
  b.add(T.cyl, 0, 0.6, 0, 0.95, 1.2, 0.95, 0x6e3f28);
  for (const y of [0.35, 0.85]) b.add(T.cyl, 0, y, 0, 1.02, 0.08, 1.02, 0x4a2a1c);
  gb.add(T.cyl, 0, 1.19, 0, 0.8, 0.06, 0.8, 0xff8a2a);
  gb.add(T.spike, 0.1, 1.5, 0, 0.5, 0.8, 0.5, 0xffa030);
  gb.add(T.spike, -0.15, 1.4, 0.1, 0.35, 0.6, 0.35, 0xffd860);
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; gb.add(T.box, Math.cos(a) * 0.47, 0.3, Math.sin(a) * 0.47, 0.14, 0.14, 0.14, 0xff7a20); }
  regAdd(h.id + "b", "barrel", s0, b, gb, L, { x: h.bx, y: h.by, r: 0.6 });
}
// the stretches of path in and just around a chunk: { segs: [ax, ay, bx, by], heads, shacks }
function chunkTrails(cx, cy) {
  const x0 = cx * CH, y0 = cy * CH, R = TRAIL_REACH + 10, segs = [], heads = [], shacks = [], list = [];
  for (let i = Math.floor((x0 - R) / SEED_GAP); i <= Math.floor((x0 + CH + R) / SEED_GAP); i++) {
    for (let j = Math.floor((y0 - R) / SEED_GAP); j <= Math.floor((y0 + CH + R) / SEED_GAP); j++) {
      const s = landSeed(i, j);
      if (s.type !== "forest") continue;
      const h = shackAt(Math.floor(s.x / MILE), Math.floor(s.y / MILE));   // first: it may add a path
      if (h && h.trail && !list.includes(h.trail)) list.push(h.trail);
      if (h && !shacks.includes(h) && h.x > x0 - 20 && h.x < x0 + CH + 20 && h.y > y0 - 20 && h.y < y0 + CH + 20) shacks.push(h);
      list.push(makeTrail(seedKey(i, j), s.x, s.y));
    }
  }
  woods.forEach((w, i) => {
    if (w.orchard || w.maxx - w.minx < 90 || w.maxy - w.miny < 90) return;
    const x = (w.minx + w.maxx) / 2, y = (w.miny + w.maxy) / 2;
    if (x > x0 - R && x < x0 + CH + R && y > y0 - R && y < y0 + CH + R) list.push(makeTrail(5e6 + i, x, y));
  });
  const inside = (x, y, m) => x >= x0 - m && x < x0 + CH + m && y >= y0 - m && y < y0 + CH + m;
  for (const t of list) {
    if (!t) continue;
    for (let i = 0; i < t.pts.length - 1; i++) if (inside(...t.pts[i], 12)) segs.push([...t.pts[i], ...t.pts[i + 1]]);
    for (const h of t.heads) if (inside(h[0], h[1], 0)) heads.push(h);
  }
  return { segs, heads, shacks, inside };
}
// how clear a spot is of a chunk's footpaths, and of any shack and its yard
function trailDist({ segs, shacks }, x, y) {
  let best = 1e9;
  for (const h of shacks) best = Math.min(best, Math.hypot(h.mx - x, h.my - y) - 5.5);
  for (const [ax, ay, bx, by] of segs) {
    const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
}
// forest trees are simpler than the ones by the road: there are a lot of them. Most are hardwoods:
// some still in leaf, green or oak brown, and some bare for the winter.
function woodsTree(b, x, y, s, rnd, kind) {
  b.frame(x, 0, -y, rnd() * TAU);
  if (kind < 0.28) {
    b.add(T.spike, 0, 1.5 * s, 0, 0.6 * s, 3 * s, 0.6 * s, 0x4a3422);
    const green = rnd() < 0.5 ? 0x1d3b2a : 0x23452f;
    for (const [r, y1, h] of [[2.5, 0.9, 3.2], [1.7, 3.0, 3.2]]) {
      b.add(T.spike, 0, (y1 + h / 2) * s, 0, r * 2 * s, h * s, r * 2 * s, green);
      b.add(T.spike, 0, (y1 + h * 0.75) * s, 0, r * 1.2 * s, h * 0.56 * s, r * 1.2 * s, SNOW);
    }
  } else if (kind < 0.7) {
    const leaf = [0x2f4a2b, 0x37502e, 0x4a4428, 0x6b4a2a, 0x7a5230][(rnd() * 5) | 0];
    b.add(T.spike, 0, 2 * s, 0, 0.7 * s, 4 * s, 0.7 * s, 0x4a3422);
    b.add(T.sph, 0, 4.4 * s, 0, 4.4 * s, 3.4 * s, 4.4 * s, leaf);
    b.add(T.sph, 0.2 * s, 5.5 * s, 0, 3.4 * s, 2 * s, 3.4 * s, SNOW);
  } else {
    const bark = [0x5a4838, 0x4e4036, 0x8d8880][(rnd() * 3) | 0];   // the pale one is a beech
    b.add(T.spike, 0, 3.6 * s, 0, 0.75 * s, 7.2 * s, 0.75 * s, bark);
    for (let k = 0, a = rnd() * TAU; k < 5; k++, a += 2.4) {
      const y0 = (2 + k * 0.65) * s, len = (3.4 - k * 0.3) * s, tilt = 0.85 - k * 0.07, o = Math.sin(tilt) * len * 0.5;
      b.add(T.spike, Math.sin(a) * o, y0 + Math.cos(tilt) * len * 0.5, Math.cos(a) * o, 0.34 * s, len, 0.34 * s, k === 1 ? SNOW : bark, a, tilt);
    }
  }
}
// tinted strips of soil along the crop rows, drawn far into the distance
const matField = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
function fieldGround(cells, trails) {
  const p = [], n = [], c = [];
  const quad = (x, y, ax, ay, hl, hw, hex) => {   // flat on the ground: center, direction, half length and width
    const col = rgb(hex), q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [l, w] of q) { const px = x + ax * l * hl - ay * w * hw, py = y + ay * l * hl + ax * w * hw; p.push(px, 0.05 + groundH(px, py), -py); n.push(0, 1, 0); c.push(col[0], col[1], col[2]); }
  };
  // the yard between a shack and the path
  for (const h of trails.shacks) if (trails.inside(h.x, h.y, 0)) quad(h.x + Math.sin(h.face) * 5.5, h.y + Math.cos(h.face) * 5.5, Math.sin(h.face), Math.cos(h.face), 4.2, 3, 0xa89c8c);
  for (const [ax, ay, bx, by] of trails.segs) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    if (!trails.inside(mx, my, 0)) continue;
    const L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L;
    quad(mx, my, ux, uy, L / 2 + 0.5, 1.25, 0xa89c8c);   // trodden snow and dirt
    for (let k = -2; k < 2; k++) {   // footprints, left and right
      const f = (k + 0.5) * 1.25, o = k & 1 ? 0.42 : -0.42;
      quad(mx + ux * f - uy * o, my + uy * f + ux * o, ux, uy, 0.34, 0.17, 0x5c5248);
    }
  }
  for (const q of cells) {
    const crop = CROPS[q.type];
    if (!crop) continue;
    const col = rgb(crop.soil), rows = Math.round(CELL / crop.gap), hw = Math.min(crop.gap * 0.28, 1.5);
    for (let r = 0; r < rows; r++) {
      const o = (r + 0.5) * crop.gap - CELL / 2;
      const [ax, ay, bx, by] = q.ns ? [q.x + o - hw, q.y - CELL / 2, q.x + o + hw, q.y + CELL / 2] : [q.x - CELL / 2, q.y + o - hw, q.x + CELL / 2, q.y + o + hw];
      const G = (x, y) => 0.04 + groundH(x, y), gaa = G(ax, ay), gba = G(bx, ay), gbb = G(bx, by), gab = G(ax, by);
      p.push(ax, gaa, -ay, bx, gba, -ay, bx, gbb, -by, ax, gaa, -ay, bx, gbb, -by, ax, gab, -by);
      for (let k = 0; k < 6; k++) { n.push(0, 1, 0); c.push(col[0], col[1], col[2]); }
    }
  }
  if (!p.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  return new THREE.Mesh(g, matField);
}
// one 5 m stretch of a crop row, along local X
function cropPiece(b, type, rnd) {
  const j = () => (rnd() - 0.5) * 0.8;
  if (type === "corn") {
    b.add(T.zig, 0, 0, j() * 0.4, 5, 2.1 + rnd() * 0.6, 0.7, rnd() < 0.5 ? 0xb8985a : 0xa5874c);
  } else if (type === "soybeans") {
    b.add(T.zig, 0, 0, 0, 5, 0.75 + rnd() * 0.25, 0.6, 0x7a5c3a);
  } else if (type === "wheat") {
    b.add(T.zig, 0, 0, 0, 5, 0.3 + rnd() * 0.15, 0.7, rnd() < 0.5 ? 0x5c8a4a : 0x4e7a42);
  } else if (type === "cabbage") {
    for (let k = -1; k <= 1; k++) {
      const s = 0.95 + rnd() * 0.4, red = rnd() < 0.15;
      b.add(T.dome, k * 1.65 + j() * 0.3, 0, j() * 0.3, s, s * 1.1, s, rnd() < 0.3 ? SNOW : red ? 0x7a4a78 : 0x7fa878);
    }
  } else if (type === "pumpkins") {
    b.add(T.zig, 0, 0, 0, 5, 0.3, 0.9, 0x5e6040);
    const n = rnd() < 0.35 ? 2 : rnd() < 0.8 ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const s = 0.8 + rnd() * 0.7, x = (k - (n - 1) / 2) * 2.2 + j(), z = j();
      b.add(T.dome, x, 0, z, s, s * 1.4, s, 0xe07a1c);
      b.add(T.dome, x, s * 0.5, z, s * 0.6, s * 0.5, s * 0.6, SNOW);
    }
  } else if (type === "apples") {
    const s = 0.9 + rnd() * 0.25;
    b.add(T.spike, 0, 1 * s, 0, 0.5, 2.4 * s, 0.5, 0x4b3826);
    b.add(T.sph, 0, 2.5 * s, 0, 3.2 * s, 2.3 * s, 3.2 * s, 0x47562f);
    b.add(T.sph, 0, 3.15 * s, 0, 2.5 * s, 1.3 * s, 2.5 * s, SNOW);
    for (let k = 0; k < 6; k++) {
      const a = rnd() * TAU;
      b.add(T.spike, Math.cos(a) * 1.45 * s, (1.9 + rnd() * 0.9) * s, Math.sin(a) * 1.45 * s, 0.4, 0.4, 0.4, 0xd2302a);
    }
  } else if (type === "grapes") {
    b.add(T.spike, -2.4, 1, 0, 0.3, 2, 0.3, 0x6b5a44);
    b.add(T.zig, 0, 0.5, 0, 5, 1.2, 0.5, rnd() < 0.5 ? 0x5a4432 : 0x6a4a3c);
    b.add(T.box, 0, 1.55, 0, 5, 0.08, 0.08, SNOW);
  } else if (type === "hay" && rnd() < 0.16) {
    // round bales, wrapped in snow on top
    b.add(T.cyl12, j(), 0.8, j(), 1.6, 1.5, 1.6, 0xc9a85a, Math.PI / 2, Math.PI / 2);
    b.add(T.dome, 0, 1.45, 0, 1.4, 0.4, 1.3, SNOW);
  } else if (type === "cattails") {
    // a clump of cattails poking up through the snow on a frozen marsh
    for (let k = 0, n = 5 + ((rnd() * 4) | 0); k < n; k++) {
      const x = j() * 1.6, z = j() * 1.6, h = 1.3 + rnd() * 0.7, lean = j() * 0.3;
      b.add(T.spike, x, h / 2, z, 0.12, h, 0.12, 0x8a7a50, 0, lean);
      b.add(T.cyl, x - Math.sin(lean) * h * 0.4, h * 0.82, z, 0.2, 0.42, 0.2, 0x5a3a22, 0, lean);
    }
    b.add(T.dome, 0, 0, 0, 2.6, 0.35, 2.2, 0xdfe8ee);   // a drift caught around their feet
  } else if (type === "brush") {
    // underbrush: a tangle of bare stems, or a shrub with snow on it
    const s = 0.8 + rnd() * 0.7;
    if (rnd() < 0.6) {
      const col = [0x6a4c38, 0x5a4434, 0x7a4a3c][(rnd() * 3) | 0];
      b.add(T.zig, 0, 0, 0, 2.6 * s, 1.5 * s, 1.1 * s, col);
      b.add(T.zig, 0.2, 0, 0, 2.1 * s, 1.2 * s, 1.1 * s, col, 1.4);
    } else {
      b.add(T.dome, 0, 0, 0, 2.3 * s, 2.3 * s, 2 * s, [0x3a4a2c, 0x5c4a2c, 0x6b4630][(rnd() * 3) | 0]);
      b.add(T.dome, 0.1, 0.62 * s, 0, 1.7 * s, 1.2 * s, 1.5 * s, SNOW);
    }
  } else return false;
  return true;
}
// The plants themselves are only built near the truck. Each 5 m stretch of row remembers its own
// vertices, so the plow can flatten it.
const CROP_R = isTouch ? 230 : 300;   // fewer on phones, to keep them smooth
const flatCrops = new Set();
function buildCrops(k, chunk) {
  const b = new Builder(true), rnd = mulberry32(k * 17 + 3), pieces = [];
  const piece = (x, y, ns, type, rot) => {
    b.frame(x, 0, -y, rot);
    const s0 = b.p.length;
    if (cropPiece(b, type, rnd)) pieces.push({ id: `${k}_${pieces.length}`, x, y, ns, type, s0, s1: b.p.length, flat: false, gy: b.gnd });
  };
  for (const q of chunk.cells) {
    const crop = CROPS[q.type];
    if (q.type === "wetland") {
      if (rnd() < (isTouch ? 0.45 : 0.7)) piece(q.x + (rnd() - 0.5) * CELL * 0.6, q.y + (rnd() - 0.5) * CELL * 0.6, true, "cattails", rnd() * TAU);
      continue;
    }
    if (!crop) {
      for (let n = isTouch ? 1 : 2; n > 0; n--) {
        const x = q.x + (rnd() - 0.5) * CELL, y = q.y + (rnd() - 0.5) * CELL;
        if (rnd() < 0.75 && trailDist(chunk.trails, x, y) > 2.6) piece(x, y, true, "brush", rnd() * TAU);
      }
      continue;
    }
    const rows = Math.round(CELL / crop.gap);
    for (let r = 0; r < rows; r++) for (const al of [-2.5, 2.5]) {
      const o = (r + 0.5) * crop.gap - CELL / 2;
      const x = q.ns ? q.x + o : q.x + al, y = q.ns ? q.y + al : q.y + o;
      piece(x, y, q.ns, q.type, q.ns ? Math.PI / 2 : 0);
    }
  }
  const mesh = b.mesh(matSolid);
  if (mesh) chunk.group.add(mesh);
  chunk.crop = { mesh, pieces };
  for (const pc of pieces) if (flatCrops.has(pc.id)) flattenCrop(chunk.crop, pc);
}
function dropCrops(chunk) {
  if (chunk.crop && chunk.crop.mesh) { chunk.group.remove(chunk.crop.mesh); chunk.crop.mesh.geometry.dispose(); }
  chunk.crop = null;
}
// tell the graphics card about just the changed stretch of a vertex buffer, joined to any still waiting
function touched(attr, from, to) {
  const u = attr.updateRange;
  if (u.count > 0) { to = Math.max(to, u.offset + u.count); from = Math.min(from, u.offset); }
  u.offset = from; u.count = to - from;
  attr.needsUpdate = true;
}
function flattenCrop(crop, pc) {
  pc.flat = true;
  const a = crop.mesh.geometry.attributes.position;
  const gy = pc.gy || 0;
  for (let i = pc.s0 + 1; i < pc.s1; i += 3) a.array[i] = gy + 0.09 + (a.array[i] - gy) * 0.1;
  touched(a, pc.s0, pc.s1);
}

// On hills: which pieces of road each chunk builds ([edge, segment, from, to] fours, each piece at most
// 8 m, in the chunk its middle is in), and the chunk's own patch of ground
const chunkRoads = new Map();
if (TER) for (const e of edges) {
  const p = e.pts;
  for (let j = 0; j < p.length / 2 - 1; j++) {
    const n = Math.max(1, Math.ceil((e.cum[j + 1] - e.cum[j]) / 8));
    for (let q = 0; q < n; q++) {
      const t = (q + 0.5) / n, k = chunkKey(Math.floor(lerp(p[2 * j], p[2 * j + 2], t) / CH), Math.floor(lerp(p[2 * j + 1], p[2 * j + 3], t) / CH));
      let a = chunkRoads.get(k);
      if (!a) chunkRoads.set(k, (a = []));
      a.push(e.i, j, q / n, (q + 1) / n);
    }
  }
}
// the squares of the height grid whose middles are in the chunk, with normals from the grid around each corner
function groundMesh(cx, cy) {
  const c = TER.cell, w = TER.w, Z = TER.z;
  const i0 = Math.max(0, Math.ceil((cx * CH - TER.x0) / c - 0.5)), i1 = Math.min(w - 1, Math.ceil(((cx + 1) * CH - TER.x0) / c - 0.5));
  const j0 = Math.max(0, Math.ceil((cy * CH - TER.y0) / c - 0.5)), j1 = Math.min(TER.h - 1, Math.ceil(((cy + 1) * CH - TER.y0) / c - 0.5));
  if (i1 <= i0 || j1 <= j0) return null;
  const nx = i1 - i0 + 1, pos = [], nrm = [], uv = [], idx = [];
  const at = (i, j) => Z[clamp(j, 0, TER.h - 1) * w + clamp(i, 0, w - 1)];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = TER.x0 + i * c, y = TER.y0 + j * c;
    pos.push(x, Z[j * w + i], -y); uv.push(x / SNOW_UV, y / SNOW_UV);
    const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * c), gy = (at(i, j + 1) - at(i, j - 1)) / (2 * c), L = Math.hypot(gx, 1, gy);
    nrm.push(-gx / L, 1 / L, gy / L);
  }
  for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < i1 - i0; i++) { const a = j * nx + i; idx.push(a, a + 1, a + nx, a + 1, a + nx + 1, a + nx); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return new THREE.Mesh(g, matGround);
}
const chunks = new Map();
function buildChunk(cx, cy) {
  const k = chunkKey(cx, cy);
  const b = new Builder(true), gb = new Builder(true), L = new Lights(), labels = [];
  const rnd = mulberry32(k * 31 + 5);
  const x0 = cx * CH, y0 = cy * CH;
  const reg = (REG = []);
  const det = (DET = new Builder(true)), chims = (CHIMS = []), boards = (BOARDS = []);
  for (const q of chunkHouses.get(k) || []) { building(b, gb, L, q, labels); if (q.neon) neonSign(b, gb, L, q); }
  for (const p of chunkPois.get(k) || []) standOn([b, gb, det], p[1], p[2], p[0] === "school" ? 20 : 10, () => poi(b, gb, L, p, labels));
  for (const p of chunkPort.get(k) || []) portPiece(b, gb, L, p);
  let nPole = 0, nStake = 0, nTree = 0;
  for (const [px, py, r] of chunkPoles.get(k) || []) {
    const s0 = regMark(b, gb, L);
    pole(b, px, py, r);
    regAdd(`l${k}_${nPole++}`, "pole", s0, b, gb, L, { x: px, y: py, r: 0.6 });
  }
  for (const [sx, sy] of chunkStakes.get(k) || []) {
    const s0 = regMark(b, gb, L);
    b.frame(sx, 0, -sy, 0);
    b.add(T.box, 0, 0.85, 0, 0.09, 1.7, 0.09, 0x2b2f38);
    gb.frame(sx, 0, -sy, 0);
    gb.add(T.box, 0, 1.5, 0, 0.16, 0.42, 0.16, 0xff8a3a);
    regAdd(`s${k}_${nStake++}`, "stake", s0, b, gb, L, { x: sx, y: sy, r: 0.4 });
  }

  // footpaths, and the posts where they meet a road
  const trails = chunkTrails(cx, cy);
  trails.heads.forEach(([hx, hy, ha], i) => {
    const s0 = regMark(b, gb, L), px = hx - Math.sin(ha) * 3 + Math.cos(ha) * 2.4, py = hy - Math.cos(ha) * 3 - Math.sin(ha) * 2.4;
    b.frame(px, 0, -py, -ha);
    b.add(T.box, 0, 1.2, 0, 0.3, 2.4, 0.3, 0x6b4a2e);
    b.add(T.box, 0, 2, 0, 2.1, 0.9, 0.16, 0x5a3a1e);
    b.add(T.box, 0, 2.52, 0, 2.3, 0.14, 0.4, SNOW);
    gb.frame(px, 0, -py, -ha);
    gb.add(T.box, 0, 2, 0, 1.4, 0.2, 0.2, 0xf2d16b);
    regAdd(`h${k}_${i}`, "pole", s0, b, gb, L, { x: px, y: py, r: 0.8 });
  });

  for (const h of trails.shacks) if (trails.inside(h.x, h.y, 0)) standOn([b, gb, det], h.x, h.y, 3, () => shack(b, gb, L, h));

  // trees: scattered, in hedgerows, and thick in the woods
  const okTree = (x, y, gap) => {
    if (trailDist(trails, x, y) < 3.4 || inPort(x, y)) return false;
    if (x * x + y * y > (M.radius + 500) ** 2) return false;
    if (roadDist(x, y) < gap || clearings.some((c) => Math.hypot(c[0] - x, c[1] - y) < c[2])) return false;
    let near = false;
    housesNear(x, y, 16, (j) => { if (!near && Math.hypot(H[j * HS] - x, H[j * HS + 1] - y) < 15) near = true; });
    if (near || bldDist(x, y) < 3.6) return false;
    return !inLake(x, y) && !inStream(x, y);
  };
  const plant = (x, y, s, kindR) => {
    const s0 = regMark(b, gb, L);
    if (kindR < 0.38) pine(b, null, x, -y, s, false, rnd);
    else leafy(b, x, -y, s, rnd);
    regAdd(`t${k}_${nTree++}`, "tree", s0, b, gb, L, { x, y, r: 1.3 * s });
  };
  const n = 26 + Math.floor(rnd() * 22);
  for (let t = 0; t < n; t++) {
    const x = x0 + rnd() * CH, y = y0 + rnd() * CH;
    const s = 0.8 + rnd() * 0.6, kindR = rnd();
    if (okTree(x, y, 8) && !(CROPS[landAt(x, y).type] && roadDist(x, y) > LAND_SETBACK - 6)) plant(x, y, s, kindR);
  }
  const rows = rnd() < 0.7 ? 1 + Math.floor(rnd() * 2) : 0;
  for (let r = 0; r < rows; r++) {
    let x = x0 + rnd() * CH, y = y0 + rnd() * CH;
    const a = rnd() * TAU, dx = Math.sin(a) * 7, dy = Math.cos(a) * 7;
    const kindR = rnd();
    for (let t = 0; t < 14; t++, x += dx + (rnd() - 0.5) * 2, y += dy + (rnd() - 0.5) * 2) {
      if (okTree(x, y, 7)) plant(x, y, 0.75 + rnd() * 0.5, kindR);
    }
  }
  for (const wd of woods) {
    if (wd.maxx < x0 || wd.minx > x0 + CH || wd.maxy < y0 || wd.miny > y0 + CH) continue;
    const tries = wd.orchard ? 120 : isTouch ? 190 : 240;
    for (let t = 0; t < tries; t++) {
      const x = x0 + rnd() * CH, y = y0 + rnd() * CH;
      if (pointInPoly(x, y, wd.f) && okTree(x, y, 7)) {
        if (wd.orchard) leafy(b, x, -y, 0.5 + rnd() * 0.2, rnd);
        else plant(x, y, 0.8 + rnd() * 0.7, rnd());
      }
    }
  }

  // forest blocks, well back from the road
  const cells = landCells(cx, cy);
  for (const q of cells) {
    if (q.type !== "forest" && q.type !== "edge" && q.type !== "parkland") continue;
    // one tree to most squares, and a second, always a hardwood, in some. Parks and big lawns have a few
    const thin = q.type === "edge" ? 0.5 : q.type === "parkland" ? 0.3 : 1;
    for (const [chance, kind] of [[isTouch ? 0.55 : 0.75, rnd()], [isTouch ? 0.15 : 0.35, 0.28 + rnd() * 0.72]]) {
      const x = q.x + (rnd() - 0.5) * 9, y = q.y + (rnd() - 0.5) * 9, s = 0.85 + rnd() * 0.7;
      if (rnd() > chance * thin || trailDist(trails, x, y) < 1.6 + 1.3 * s) continue;
      const s0 = regMark(b, gb, L);
      woodsTree(b, x, y, s, rnd, kind);
      regAdd(`t${k}_${nTree++}`, "tree", s0, b, gb, L, { x, y, r: 1.3 * s });
    }
  }
  REG = DET = null;
  const group = new THREE.Group();
  const ground = fieldGround(cells, trails);
  if (ground) group.add(ground);
  if (TER) {
    const gm = groundMesh(cx, cy);
    if (gm) group.add(gm);
    for (const m of roadMeshes(chunkRoads.get(k) || [])) group.add(m);
  }
  const m1 = b.mesh(matSolid), m2 = gb.mesh(matGlow), pts = L.points(), m3 = det.mesh(matSolid);
  if (m1) group.add(m1);
  if (m2) group.add(m2);
  if (pts) group.add(pts);
  if (m3) { m3.visible = false; group.add(m3); }
  for (const m of boards) group.add(m);
  const sprites = [...boards];
  for (const [text, x, y, z, id] of labels) {
    const s = labelSprite(text, x, y, z + groundH(x, y), 3.2);
    s.userData.id = id;
    sprites.push(s);
    group.add(s);
  }
  if (M.home >= 0 && k === chunkKey(Math.floor(H[M.home * HS] / CH), Math.floor(H[M.home * HS + 1] / CH))) {
    const s = labelSprite("Home · 575 Martin Rd", H[M.home * HS], H[M.home * HS + 1], 13 + groundH(H[M.home * HS], H[M.home * HS + 1]), 2.6);
    s.userData.id = "h" + M.home;
    sprites.push(s);
    group.add(s);
  }
  scene.add(group);
  const chunk = { group, cx, cy, m1, m2, m3, pts, chims, reg, sprites, cells, trails, crop: null };
  chunks.set(k, chunk);
  // anything already wrecked this shift stays wrecked
  for (const st of reg) if (wrecked.has(st.id)) collapse(chunk, st, wrecked.get(st.id), 1);
}
function disposeChunk(k) {
  const c = chunks.get(k);
  c.disposed = true;
  scene.remove(c.group);
  c.group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.isSprite) o.material.dispose();
  });
  chunks.delete(k);
}
// a town as built up as Kirkland has several times Hamlin's houses to draw: phones see a bit less far there
const VIEW = P.dense && isTouch ? 0.8 : 1;
const CHUNK_R = 620 * VIEW, DETAIL_R = (isTouch ? 150 : 290) * VIEW;   // fine detail on buildings shows this close
function updateChunks(x, y, maxBuilds) {
  const cx0 = Math.floor(x / CH), cy0 = Math.floor(y / CH), r = Math.ceil(CHUNK_R / CH);
  const want = [];
  for (let cx = cx0 - r; cx <= cx0 + r; cx++) for (let cy = cy0 - r; cy <= cy0 + r; cy++) {
    const dx = (cx + 0.5) * CH - x, dy = (cy + 0.5) * CH - y, d = Math.hypot(dx, dy);
    if (d < CHUNK_R + CH * 0.5 && !chunks.has(chunkKey(cx, cy))) want.push([d, cx, cy]);
  }
  want.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < Math.min(maxBuilds, want.length); i++) buildChunk(want[i][1], want[i][2]);
  for (const [k, c] of chunks) {
    const d = Math.hypot((c.cx + 0.5) * CH - x, (c.cy + 0.5) * CH - y);
    if (d > CHUNK_R + CH * 1.6) { disposeChunk(k); continue; }
    if (c.m3) c.m3.visible = d < DETAIL_R;
    if (!c.crop && d < CROP_R && maxBuilds > 0) { buildCrops(k, c); maxBuilds--; }
    else if (c.crop && d > CROP_R + 130) dropCrops(c);
  }
}

// ---- wrecking things off the road ----
// Each structure's own vertices are moved in place inside its chunk's merged mesh. Buildings cave in:
// they sink to a low heap of rubble and lean the way the plow pushed them. Trees, poles and snow
// stakes tip over away from the plow, pivoting at the base. Their lights go out and windows go dark.
const wrecked = new Map();   // structure id -> push direction [x, z] (three.js axes), for this shift
const collapsing = [];
const TIPS = { tree: 1, pole: 1, stake: 1, barrel: 1 };
function collapse(chunk, st, dir, f) {
  const parts = [chunk.m1, chunk.m2, chunk.pts, chunk.m3];
  if (!st.orig) {
    st.orig = parts.map((m, j) => (m && st.s1[j] > st.s0[j] ? m.geometry.attributes.position.array.slice(st.s0[j], st.s1[j]) : null));
    // power's out: windows go dark and the Christmas lights die
    if (chunk.m2 && st.s1[1] > st.s0[1]) {
      const c = chunk.m2.geometry.attributes.color;
      for (let i = st.s0[1]; i < st.s1[1]; i++) c.array[i] *= 0.14;
      touched(c, st.s0[1], st.s1[1]);
    }
    if (chunk.pts && st.s1[2] > st.s0[2]) {
      const c = chunk.pts.geometry.attributes.aColor;
      for (let i = st.s0[2]; i < st.s1[2]; i++) c.array[i] = 0;
      touched(c, st.s0[2], st.s1[2]);
    }
    for (const s of chunk.sprites) if (s.userData.id === st.id) s.visible = false;
  }
  const tip = TIPS[st.kind], gy = st.gy || 0;
  const bx = tip ? st.x : st.cx, bz = tip ? -st.y : -st.cy;
  const th = f * f * 1.45, ct = Math.cos(th), sn = Math.sin(th);
  const sink = 1 - 0.85 * f, lean = 0.4 * f;
  for (let j = 0; j < 4; j++) {
    const o = st.orig[j];
    if (!o) continue;
    const a = parts[j].geometry.attributes.position, arr = a.array, base = st.s0[j];
    for (let i = 0; i < o.length; i += 3) {
      const x0 = o[i], y0 = o[i + 1] - gy, z0 = o[i + 2];
      if (tip) {
        // fall over away from the plow, turning about the foot of the trunk
        const h = (x0 - bx) * dir[0] + (z0 - bz) * dir[1];
        const h2 = h * ct + y0 * sn, v2 = -h * sn + y0 * ct;
        arr[base + i] = x0 + dir[0] * (h2 - h);
        arr[base + i + 1] = gy + Math.max(0.05, v2 + 0.25 * f);
        arr[base + i + 2] = z0 + dir[1] * (h2 - h);
      } else {
        // cave in: squash down to a heap, lean with the shove, and jumble up a bit
        const jit = Math.sin(i * 12.9898 + st.cx) * 0.35 * f * Math.min(1, y0);
        arr[base + i] = x0 + dir[0] * y0 * lean;
        arr[base + i + 1] = gy + Math.max(0.02, y0 * sink + jit);
        arr[base + i + 2] = z0 + dir[1] * y0 * lean;
      }
    }
    touched(a, base, base + o.length);
  }
}

// flying bits of the wreck: chunks of wall, roof and snow
const debris = [];
const debrisGeo = new Map();
function debrisMesh(col) {
  const key = col.map((v) => v.toFixed(2)).join();
  let g = debrisGeo.get(key);
  if (!g) { const b = new Builder(); b.add(T.box, 0, 0, 0, 1, 0.5, 1.4, col); g = b.geometry(); debrisGeo.set(key, g); }
  return new THREE.Mesh(g, matSolid);
}
function throwDebris(st, chunk, n, power) {
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw);
  const ca = chunk.m1 && chunk.m1.geometry.attributes.color.array;
  const span = st.s1[0] - st.s0[0];
  for (let k = 0; k < n && debris.length < 140; k++) {
    // pick colors from the structure itself
    let col = rgb(SNOW);
    if (ca && span > 0 && Math.random() < 0.75) {
      const i = st.s0[0] + Math.floor((Math.random() * span) / 3) * 3;
      col = [ca[i], ca[i + 1], ca[i + 2]];
    }
    const m = debrisMesh(col);
    const s = 0.4 + Math.random() * (power > 1 ? 1.1 : 0.5);
    m.scale.setScalar(s);
    const a = Math.random() * TAU, out = 2 + Math.random() * 5 * power;
    const x = truck.x + fx * 6.5 + (Math.random() - 0.5) * 4, y = truck.y + fy * 6.5 + (Math.random() - 0.5) * 4;
    m.position.set(x, 0.5 + Math.random() * 2, -y);
    scene.add(lift(m));
    debris.push({ m, x, y, vx: fx * truck.speed * 0.7 + Math.cos(a) * out, vy: fy * truck.speed * 0.7 + Math.sin(a) * out, vz: 4 + Math.random() * 6 * power, spin: 4 + Math.random() * 8, t: 0 });
  }
}
function updateDebris(dt) {
  crunchTimer -= dt;
  for (let i = fallingSigns.length - 1; i >= 0; i--) {
    const q = fallingSigns[i];
    q.t = Math.min(1, q.t + dt / 0.6);
    tipSign(q.g, q.x, q.z, 1.5 * q.t * q.t);
    if (q.t >= 1) fallingSigns.splice(i, 1);
  }
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    d.t += dt;
    d.x += d.vx * dt; d.y += d.vy * dt;
    d.vz -= 18 * dt;
    let z = d.m.position.y + d.vz * dt;
    if (z < 0.15) { z = 0.15; d.vz = -d.vz * 0.25; d.vx *= 0.5; d.vy *= 0.5; d.spin *= 0.4; }
    d.m.position.set(d.x, z, -d.y);
    d.m.rotation.x += d.spin * dt; d.m.rotation.z += d.spin * 0.7 * dt;
    if (d.t > 4) { scene.remove(d.m); debris.splice(i, 1); }
  }
  for (let i = collapsing.length - 1; i >= 0; i--) {
    const c = collapsing[i];
    c.t += dt;
    const f = Math.min(1, c.t / c.T);
    if (!c.chunk.disposed) collapse(c.chunk, c.st, c.dir, TIPS[c.st.kind] ? f : 1 - (1 - f) * (1 - f));
    if (f >= 1) collapsing.splice(i, 1);
  }
}
function clearWrecks() {
  for (const d of debris) scene.remove(d.m);
  debris.length = 0;
  collapsing.length = 0;
  for (const n of signDown) if (signs.has(n)) { scene.remove(signs.get(n)); signs.delete(n); }
  signDown.clear();
  if (flatCrops.size) for (const c of chunks.values()) if (c.crop && c.crop.pieces.some((q) => q.flat)) dropCrops(c);
  flatCrops.clear();
  if (!wrecked.size) return;
  // put the wrecked chunks back together for the new shift
  const redo = [];
  for (const [k, c] of chunks) if (c.reg.some((st) => wrecked.has(st.id))) redo.push([k, c.cx, c.cy]);
  wrecked.clear();
  for (const [k, cx, cy] of redo) { disposeChunk(k); buildChunk(cx, cy); }
}

// what the plow does to each kind of thing: speed kept, shake, debris, snow
const WRECK = {
  house: { keep: 0.65, shake: 0.6, n: 12, power: 1.6, snow: 70, T: 0.7, label: "WRECKED!" },
  barn: { keep: 0.55, shake: 0.7, n: 16, power: 1.8, snow: 90, T: 0.9, label: "BARN DOWN!" },
  big: { keep: 0.5, shake: 0.75, n: 18, power: 1.8, snow: 100, T: 1.0, label: "WRECKED!" },
  silo: { keep: 0.7, shake: 0.5, n: 8, power: 1.4, snow: 50, T: 0.8, label: "WRECKED!" },
  tree: { keep: 0.86, shake: 0.22, n: 0, power: 1, snow: 30, T: 0.9 },
  pole: { keep: 0.88, shake: 0.2, n: 2, power: 0.8, snow: 10, T: 0.8 },
  garage: { keep: 0.75, shake: 0.45, n: 9, power: 1.4, snow: 50, T: 0.6, label: "GARAGE DOWN!" },
  shed: { keep: 0.85, shake: 0.3, n: 7, power: 1.2, snow: 30, T: 0.5, label: "SHED DOWN!" },
  car: { keep: 0.8, shake: 0.4, n: 7, power: 1.2, snow: 30, T: 0.4, label: "CRUNCH!" },
  shack: { keep: 0.8, shake: 0.4, n: 10, power: 1.3, snow: 45, T: 0.6, label: "SHACK DOWN!" },
  barrel: { keep: 0.95, shake: 0.15, n: 3, power: 0.8, snow: 8, T: 0.5 },
  stake: { keep: 0.98, shake: 0, n: 0, power: 0.6, snow: 4, T: 0.5 },
};
function wreck(chunk, st) {
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw);
  const dir = [fx, -fy];   // shoved straight ahead (three.js x, z)
  if (TIPS[st.kind]) {
    // fall away from the plow: ahead, and off to whichever side of the V it was on
    const rx = Math.cos(truck.yaw), ry = -Math.sin(truck.yaw);
    const l = (st.x - truck.x) * rx + (st.y - truck.y) * ry, side = l >= 0 ? 0.8 : -0.8;
    const vx = fx + rx * side, vy = fy + ry * side, L = Math.hypot(vx, vy);
    dir[0] = vx / L; dir[1] = -vy / L;
  }
  wrecked.set(st.id, dir);
  const w = WRECK[st.kind];
  collapsing.push({ chunk, st, dir, t: 0, T: w.T });
  truck.speed *= Math.pow(w.keep, TT.bog);
  shake = Math.max(shake, w.shake);
  burstAt(truck.x + fx * 6.5, truck.y + fy * 6.5, w.snow, 3 + w.power * 1.5);
  if (w.n) throwDebris(st, chunk, w.n, w.power);
  if (st.kind === "tree" || st.kind === "pole") { stats.trees++; SFX.fx(st.kind === "tree" ? "tree" : "crack"); if (st.kind === "pole") SFX.fx("clang"); }
  else if (st.kind === "stake") SFX.fx("clang");
  else if (st.kind === "barrel") SFX.fx("clang");
  else {
    stats.wrecked++;
    SFX.fx("wreck");
    SFX.fx("thump", true);
    popup(w.label, st.cx, st.cy, "#ff8a6a", true);
  }
}
// the plow's footprint: points along the blade (which grows with the plow) and down both sides of the truck
const BLADE_PTS = [[6.6, 0], [6.2, -1.3], [6.2, 1.3], [5.6, -2.4], [5.6, 2.4]];   // the V-plow's, at its tip 6.3
// the angle plow's: along its front edge, from the leading left end to the right
const angleBladePts = () => [0, 0.25, 0.5, 0.75, 1].map((k) => [TT.tip + 0.2 - TT.dz * k, (k * 2 - 1) * (TT.half + 0.15)]);
const bodyPts = () => { const w = TT.body + 0.1, r = -TT.rear; return [[2.5, -w], [2.5, w], [(2.5 + r) / 2, -w], [(2.5 + r) / 2, w], [r, -w], [r, w]]; };
let crunchTimer = 0;
function checkWrecks() {
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw), rx = Math.cos(truck.yaw), ry = -Math.sin(truck.yaw);
  const pts = [...(vOn ? BLADE_PTS.map(([f, l]) => [plowFront(6.3 - f), l * plowK]) : angleBladePts()), ...bodyPts()];
  const reach = (f, pad) => (f > 4.5 ? plowHalf() * 1.25 : TT.body + 0.2) + pad;   // how far out either side, at f ahead
  const ccx = Math.floor(truck.x / CH), ccy = Math.floor(truck.y / CH);
  for (let gx = ccx - 1; gx <= ccx + 1; gx++) for (let gy = ccy - 1; gy <= ccy + 1; gy++) {
    const chunk = chunks.get(chunkKey(gx, gy));
    if (!chunk) continue;
    for (const st of chunk.reg) {
      const dx = st.cx - truck.x, dy = st.cy - truck.y, near = st.R + 9;
      if (dx * dx + dy * dy > near * near || wrecked.has(st.id)) continue;
      let hit = false;
      if (st.r) {
        const f = dx * fx + dy * fy, l = dx * rx + dy * ry;
        hit = f > -TT.rear - 0.4 - st.r && f < plowAt(l) + 0.3 + st.r && Math.abs(l) < reach(f, st.r);
      } else {
        for (const [pf, pl] of pts) {
          const X = truck.x + fx * pf + rx * pl, Y = truck.y + fy * pf + ry * pl;
          const dxw = X - st.fx, dzw = -Y - st.fz;
          const lx = st.fc * dxw - st.fs * dzw, lz = st.fs * dxw + st.fc * dzw;
          if (lx > st.x0 && lx < st.x1 && lz > st.z0 && lz < st.z1) { hit = true; break; }
        }
      }
      if (hit) wreck(chunk, st);
    }
    // crops go down under the blade, a 5 m stretch of row at a time
    if (!chunk.crop || truck.x < gx * CH - 12 || truck.x > (gx + 1) * CH + 12 || truck.y < gy * CH - 12 || truck.y > (gy + 1) * CH + 12) continue;
    for (const pc of chunk.crop.pieces) {
      if (pc.flat) continue;
      const dx = pc.x - truck.x, dy = pc.y - truck.y;
      if (dx * dx + dy * dy > 150) continue;
      // the point of the stretch nearest the blade's middle
      const mx = fx * 5.6 - dx, my = fy * 5.6 - dy;
      const a = clamp(pc.ns ? my : mx, -2.3, 2.3), qx = dx + (pc.ns ? 0 : a), qy = dy + (pc.ns ? a : 0);
      const f = qx * fx + qy * fy, l = qx * rx + qy * ry;
      if (f < -TT.rear + 0.2 || f > plowAt(l) || Math.abs(l) > (f > 4 ? plowHalf() * 1.2 : TT.body) + 0.3) continue;
      flattenCrop(chunk.crop, pc);
      flatCrops.add(pc.id);
      burstAt(pc.x, pc.y, pc.type === "apples" ? 14 : 4, 2.5);
      if (pc.type === "apples" || pc.type === "hay") { truck.speed *= Math.pow(0.94, TT.bog); shake = Math.max(shake, 0.15); stats.trees += pc.type === "apples" ? 1 : 0; SFX.fx(pc.type === "apples" ? "tree" : "thump"); }
      else if (crunchTimer <= 0) { SFX.fx("rustle"); crunchTimer = 0.16; }
    }
  }
  // the street signs on the corners
  for (const [n, g] of signs) {
    if (signDown.has(n)) continue;
    const dx = g.position.x - truck.x, dy = -g.position.z - truck.y, f = dx * fx + dy * fy, l = dx * rx + dy * ry;
    if (f < -TT.rear - 0.4 || f > plowAt(l) + 0.4 || Math.abs(l) > reach(f, 0.2)) continue;
    signDown.add(n);
    fallingSigns.push({ g, x: fx, z: -fy, t: 0 });
    stats.trees++;
    shake = Math.max(shake, 0.2);
    burstAt(truck.x + fx * 6.5, truck.y + fy * 6.5, 10, 3);
    SFX.fx("clang");
  }
}

// ============================================================ street signs at intersections
const signs = new Map();
const signDown = new Set(), fallingSigns = [];   // corner signs knocked over this shift
function tipSign(g, x, z, a) { g.quaternion.setFromAxisAngle(new THREE.Vector3(z, 0, -x), a); }
function buildSign(n) {
  const node = nodes[n];
  const hs = node.edges.map((ei) => {
    const e = edges[ei], dir = e.a === n ? 1 : -1;
    travelAt(ei, dir, Math.min(15, e.len), tmpA);
    return { h: Math.atan2(tmpA[0] - node.x, tmpA[1] - node.y), e };
  }).sort((a, b) => a.h - b.h);
  // a blade for each road (up to three), reading along it
  const seen = new Set(), blades = [];
  for (const q of hs) {
    const name = q.e.name;
    if (seen.has(name) || blades.length > 2) continue;
    seen.add(name);
    const { tex, aspect } = textTexture((q.e.ref ? q.e.ref + "  " : "") + abbr(name), "#11703a", "#ffffff", "#ffffff");
    blades.push({ h: q.h, tex, len: 0.95 * aspect });
  }
  // The post goes on a corner, in a gap between the roads, the widest first. Each blade reaches out from it
  // along its road, away from the intersection, so it never hangs out over the cross street. A corner where
  // the post or a blade would be in a building, or the post in a road, is skipped for the next.
  const gaps = hs.map((q, i) => {
    const a = q.h, b = i + 1 < hs.length ? hs[i + 1].h : hs[0].h + TAU;
    return { size: b - a, h: a + (b - a) / 2 };
  }).sort((a, b) => b.size - a.size);
  const maxW = Math.max(...hs.map((q) => q.e.w));
  const reach = (px, py, q, t) => [px + Math.sin(q.h) * t, py + Math.cos(q.h) * t];
  let px = 0, py = 0, bh = gaps[0].h, found = false;
  for (const extra of [4.5, 6.5, 9]) {
    for (const gp of gaps) {
      if (gp.size < 0.6) continue;
      const x = node.x + Math.sin(gp.h) * (maxW / 2 + extra), y = node.y + Math.cos(gp.h) * (maxW / 2 + extra);
      if (roadDist(x, y) < 0.8 || inBuilding(x, y, null, 0.6)) continue;
      if (blades.some((q) => inBuilding(...reach(x, y, q, q.len), null, 0.2))) continue;
      px = x; py = y; bh = gp.h; found = true;
      break;
    }
    if (found) break;
  }
  if (!found) { px = node.x + Math.sin(bh) * (maxW / 2 + 4.5); py = node.y + Math.cos(bh) * (maxW / 2 + 4.5); }
  const g = new THREE.Group();
  g.position.set(px, 0, -py);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6.4, 6), new THREE.MeshLambertMaterial({ color: 0x8d949c }));
  post.position.y = 3.2;
  g.add(post);
  blades.forEach((q, level) => {
    const mat = new THREE.MeshBasicMaterial({ map: q.tex, fog: true }), o = q.len / 2 - 0.1;
    for (const flip of [0, Math.PI]) {
      const blade = new THREE.Mesh(new THREE.PlaneGeometry(q.len, 0.95), mat);
      blade.position.set(Math.sin(q.h) * o, 6.1 - level * 0.85, -Math.cos(q.h) * o);
      // the blade runs along its road
      blade.rotation.y = -q.h + Math.PI / 2 + flip;
      g.add(blade);
    }
  });
  if (signDown.has(n)) tipSign(g, Math.sin(bh), -Math.cos(bh), 1.5);
  scene.add(lift(g));
  signs.set(n, g);
}
function updateSigns(x, y) {
  for (const node of nodes) {
    if (node.edges.length < 3 && !(node.edges.length === 2 && edges[node.edges[0]].name !== edges[node.edges[1]].name)) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < 280 && !signs.has(node.i)) buildSign(node.i);
    else if (d > 360 && signs.has(node.i)) {
      const g = signs.get(node.i);
      scene.remove(g);
      g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      signs.delete(node.i);
    }
  }
}

// ============================================================ the plow truck
const truckGroup = new THREE.Group();
scene.add(truckGroup);
const beaconMats = [];
const headSpot = new THREE.SpotLight(0xfff2d8, 0.6, 110, 0.62, 0.55, 1);
const beaconLight = new THREE.PointLight(0xffa020, 0, 34, 1);

// ============================================================ the trucks to choose from
// Every truck's front bumper is 5 m ahead of its middle, so the plow sits in the same place on all of
// them; they differ behind it. Each pushes an angle plow, set to roll the snow off to the right (the
// truck keeps to the right of the road), and the big rig trades it for the big V-plow.
//   ft: the blade's length, in feet. body: half the truck's width, m. rear: how far its back end is
//   behind its middle. speed, accel, steer, fuel: times the tandem's. bog: times the speed the tandem
//   loses plowing into a drift or an orchard.
const TRUCK_TYPES = [
  { id: "tandem", name: "Tandem dump", sub: "13 FT PLOW, HEAVY, THIRSTY", kind: "dump", axles: 2, ft: 13, body: 1.3, rear: 4.2, speed: 1, accel: 1, steer: 1, fuel: 1, bog: 1 },
  { id: "single", name: "Single-axle dump", sub: "11 FT PLOW, A BIT QUICKER", kind: "dump", axles: 1, ft: 11, body: 1.3, rear: 2.7, speed: 1.04, accel: 1.1, steer: 1.1, fuel: 0.88, bog: 1.15 },
  { id: "ford", name: "Ford pickup", sub: "9 FT PLOW, QUICK, THRIFTY", kind: "pickup", style: "ford", ft: 9, body: 1.0, rear: 1.05, speed: 1.1, accel: 1.3, steer: 1.3, fuel: 0.72, bog: 1.6 },
  { id: "chevy", name: "Chevy pickup", sub: "8.5 FT PLOW, QUICKEST PICKUP", kind: "pickup", style: "chevy", ft: 8.5, body: 1.0, rear: 1.05, speed: 1.13, accel: 1.4, steer: 1.35, fuel: 0.75, bog: 1.7 },
  { id: "dodge", name: "Dodge pickup", sub: "9 FT PLOW, DIESEL, PUSHES HARD", kind: "pickup", style: "dodge", ft: 9, body: 1.0, rear: 1.05, speed: 1.07, accel: 1.2, steer: 1.25, fuel: 0.78, bog: 1.4 },
  { id: "jeep", name: "Jeep", sub: "7 FT PLOW, NIMBLE, SIPS FUEL", kind: "jeep", ft: 7, body: 0.95, rear: -0.7, speed: 1.16, accel: 1.5, steer: 1.5, fuel: 0.6, bog: 2 },
  { id: "wagon", name: "Power Wagon", sub: "'70S DODGE 4X4, V8, 8 FT PLOW", kind: "wagon", ft: 8, body: 1.0, rear: 0.8, speed: 1, accel: 1.15, steer: 1.15, fuel: 1.05, bog: 1.25 },
];
// the paint: the truck only, the plow stays yellow
const TRUCK_COLORS = [
  { id: "green", name: "Green", hex: 0x24572f },
  { id: "orange", name: "Highway orange", hex: 0xd9621c },
  { id: "yellow", name: "Yellow", hex: 0xe0b01c },
  { id: "red", name: "Red", hex: 0xa3201e },
  { id: "white", name: "White", hex: 0xd8dde3 },
  { id: "blue", name: "Blue", hex: 0x1f4c93 },
  { id: "black", name: "Black", hex: 0x1c1e23 },
  { id: "silver", name: "Silver", hex: 0x9aa2ab },
];
const PLOW_ANGLE = 0.38;   // about 22 degrees: the left end of the blade leads
for (const t of TRUCK_TYPES) {
  const L = t.ft * 0.3048;
  t.blade = L;
  t.half = (L * Math.cos(PLOW_ANGLE)) / 2;   // half the width it clears
  t.dz = L * Math.sin(PLOW_ANGLE);           // how far the left end leads the right
  t.tip = 5.35 + t.dz + 0.1;                 // the leading end, ahead of the truck's middle
}
let TT = TRUCK_TYPES.find((t) => t.id === store("plowtime-truck")) || TRUCK_TYPES[0];
let TC = TRUCK_COLORS.find((c) => c.id === store("plowtime-truck-color")) || TRUCK_COLORS[0];

// The big rig: 10 targets in a row earn a plow half as big again, two tall exhaust stacks and the
// freedom to leave the road. It lasts until the truck has been off the road and then back on one for
// 3 seconds. plowK is the plow's size, 1 to 1.5.
const BIG_RIG_AT = 10, BIG_PLOW = 1.5, RIG_ROAD_TIME = 3;
let bigRig = false, plowK = 1, vOn = false;   // vOn: the V-plow is on (a big rig, or one shrinking back)
let rigOut = false, rigRoadT = 0;   // has this big rig left the road yet, and how long has it been back
let rigFrom = 0;   // the combo when the last big rig ended: the next one takes 10 more hits from there
const plowGroup = new THREE.Group(), stacks = new THREE.Group(), vPlow = new THREE.Group(), anglePlow = new THREE.Group();
const truckBody = new THREE.Group();
const PLOW_PIVOT = 4.6;   // the V-plow grows forward and outward from its mount on the front of the truck
// how far ahead of the truck's middle a point on the plow is, given how far behind its tip
const plowFront = (back) => (vOn ? PLOW_PIVOT + (6.3 - back - PLOW_PIVOT) * plowK : TT.tip - back);
// half the width the plow clears
const plowHalf = () => (vOn ? 2.0 * plowK : TT.half);
// the front of the plow at l meters right of the middle: the angle plow's left end leads
const plowAt = (l, back = 0) => (vOn ? plowFront(back) : TT.tip - back - TT.dz * clamp((l + TT.half) / (2 * TT.half), 0, 1));
// three points along the plow's front: the middle and both ends [ahead, right]
const plowPts = () => (vOn ? [[plowFront(0), 0], [plowFront(1), 2.2 * plowK], [plowFront(1), -2.2 * plowK]]
  : [[TT.tip - TT.dz / 2, 0], [TT.tip - TT.dz, TT.half], [TT.tip, -TT.half]]);
function setPlowSize(k) {
  plowK = k;
  vOn = bigRig || k > 1;
  vPlow.visible = vOn;
  anglePlow.visible = !vOn;
  plowGroup.scale.setScalar(k);
  const grown = (k - 1) / (BIG_PLOW - 1);
  stacks.visible = grown > 0;
  stacks.scale.set(1, Math.max(0.01, grown), 1);
}
const truckMat = (c) => new THREE.MeshLambertMaterial({ color: c });
const TM = {
  dark: truckMat(0x2a2d33), steel: truckMat(0x8b939c), yellow: truckMat(0xf5c41a), glass: truckMat(0x1b2a3a),
  snow: truckMat(0xf6f9fc), chrome: truckMat(0xc9d2dc), soot: truckMat(0x23252b), tire: truckMat(0x202226),
  stripe: new THREE.MeshBasicMaterial({ color: 0xf2d16b }),   // reflective, shows at night
  head: new THREE.MeshBasicMaterial({ color: 0xfff6dc }), tail: new THREE.MeshBasicMaterial({ color: 0xff2020 }),
  orange: new THREE.MeshBasicMaterial({ color: 0xff6a1a }),
};
const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
shadowMesh.rotation.x = -Math.PI / 2;
truckGroup.add(truckBody, plowGroup, stacks, shadowMesh, headSpot, headSpot.target, beaconLight);
plowGroup.position.z = -PLOW_PIVOT;
plowGroup.add(vPlow, anglePlow);
// where the presents caught go: rows across and along the floor of the box or bed, layer on layer
let truckBed = { cols: 3, rows: 5, layers: 4, x: 0.74, y: 1.42, z: 0.03, dz: 0.85, dy: 0.7 };
const bedCap = () => truckBed.cols * truckBed.rows * truckBed.layers;
// a box in group g: w wide, h high, d long, its middle at x, y, z (z: toward the back), turned ry
function tbox(g, w, h, d, x, y, z, mat, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry;
  g.add(m);
  return m;
}
// a round thing facing forward (headlights) or sideways (wheels)
function tdisc(g, r, d, x, y, z, mat, side) {
  const geo = new THREE.CylinderGeometry(r, r, d, 12);
  if (side) geo.rotateZ(Math.PI / 2); else geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}
function dropGroup(g) {
  for (const m of [...g.children]) {
    g.remove(m);
    m.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
}
// the V-plow, the same on every truck: two wings meeting in a point out front, throwing snow off both sides
{
  const pb = (...a) => { tbox(vPlow, ...a).position.z += PLOW_PIVOT; };
  for (const side of [-1, 1]) {
    // each wing runs from the point (0, -6.2) back to (side * 2.1, -5.1)
    pb(2.42, 1.3, 0.28, side * 1.05, 0.8, -5.65, TM.yellow, side * -0.482);
    pb(2.46, 0.18, 0.42, side * 1.05, 1.5, -5.6, TM.snow, side * -0.482);
    pb(0.25, 0.25, 1.0, side * 0.6, 0.85, -4.85, TM.steel);
  }
  pb(0.36, 1.32, 0.36, 0, 0.8, -6.18, TM.yellow, Math.PI / 4);   // the nose of the V
}
let paintMats = [];
// build the chosen truck, in the chosen paint
function buildTruck() {
  dropGroup(truckBody); dropGroup(anglePlow); dropGroup(stacks);
  for (const m of paintMats) m.dispose();
  const T = TT, hex = TC.hex, c = new THREE.Color(hex);
  const shade = (k) => truckMat(new THREE.Color(c.r * k, c.g * k, c.b * k));
  const paint = truckMat(hex), paintDark = shade(0.8), paintDeep = shade(0.55);
  paintMats = [paint, paintDark, paintDeep];
  const B = truckBody, bx = (...a) => tbox(B, ...a);
  const wheels = (r, w, spots) => { for (const [x, z] of spots) tdisc(B, r, w, x, r, z, TM.tire, true); };
  // the light bar: two amber beacons that flash in turn
  beaconMats.length = 0;
  const lightBar = (y, z, span) => {
    bx(span + 0.5, 0.12, 0.36, 0, y, z, TM.dark);
    for (const x of [-span / 2, span / 2]) {
      const m = new THREE.MeshBasicMaterial({ color: 0x553300 });
      beaconMats.push(m); paintMats.push(m);
      bx(0.42, 0.28, 0.34, x, y + 0.19, z, m);
    }
  };
  let top = 3.4, beaconZ = -1.9, stackX = 1.5, stackZ = -0.55, stackY = 1.3;
  if (T.kind === "dump") {
    // a dump truck: cab over the front axle, the box behind it, open and empty at the start of a shift
    const single = T.axles === 1, back = T.rear, bedLen = back + 0.28, bz = (back - 0.5) / 2;   // inside, front wall to tailgate
    bx(2.4, 0.5, back + 4.4, 0, 0.95, (back + 0.5 - 3.9) / 2, TM.dark);   // frame
    bx(2.5, 2.1, 2.4, 0, 2.25, -1.9, paint);               // cab
    bx(2.3, 0.9, 1.5, 0, 2.55, -3.12, TM.glass);             // windshield
    bx(2.56, 0.8, 1.6, 0, 2.6, -1.9, TM.glass);              // side windows
    bx(2.35, 1.2, 1.9, 0, 1.65, -4.0, paint);                // hood
    bx(2.38, 0.2, 1.95, 0, 2.3, -4.0, TM.snow);              // snow on the hood
    bx(1.5, 0.7, 0.06, 0, 1.6, -4.97, TM.dark);              // grille
    bx(2.5, 0.3, 0.3, 0, 0.95, -4.95, TM.dark);              // bumper
    bx(2.6, 0.2, bedLen + 0.12, 0, 1.3, bz, paintDark);       // floor (top at 1.4)
    bx(2.36, 0.02, bedLen - 0.12, 0, 1.41, bz, paintDeep);
    bx(0.12, 1.65, bedLen + 0.12, -1.24, 2.22, bz, paintDark);   // sides
    bx(0.12, 1.65, bedLen + 0.12, 1.24, 2.22, bz, paintDark);
    bx(2.6, 1.65, 0.12, 0, 2.22, -0.39, paintDark);          // front wall, behind the cab
    bx(2.6, 1.65, 0.12, 0, 2.22, back - 0.11, paintDark);    // tailgate
    bx(0.2, 0.1, bedLen + 0.22, -1.26, 3.07, bz, TM.dark);    // rim along the tops of the sides
    bx(0.2, 0.1, bedLen + 0.22, 1.26, 3.07, bz, TM.dark);
    bx(0.04, 0.16, bedLen + 0.02, -1.32, 1.75, bz, TM.stripe);      // on the outside of each wall
    bx(0.04, 0.16, bedLen + 0.02, 1.32, 1.75, bz, TM.stripe);
    bx(2.54, 0.12, 2.3, 0, 1.55, -1.9, TM.stripe);
    bx(2.3, 0.18, 0.06, 0, 1.75, back - 0.04, TM.stripe);    // across the tailgate
    bx(2.62, 0.25, bedLen + 0.14, 0, 1.2, bz, TM.dark);
    wheels(0.58, 0.45, single ? [[-1.2, -3.6], [1.2, -3.6], [-1.2, back - 1.3], [1.2, back - 1.3]]
      : [[-1.2, -3.6], [1.2, -3.6], [-1.2, 1.2], [1.2, 1.2], [-1.2, 2.6], [1.2, 2.6]]);
    for (const x of [-0.85, 0.85]) bx(0.4, 0.25, 0.1, x, 1.75, -4.98, TM.head);
    for (const x of [-1.1, 1.1]) bx(0.3, 0.25, 0.1, x, 1.2, back, TM.tail);
    lightBar(3.36, -1.9, 1.4);
    truckBed = { cols: 3, rows: Math.floor((bedLen - 0.1) / 0.85), layers: 4, x: 0.74, y: 1.42, z: 0.03, dz: 0.85, dy: 0.7 };
  } else if (T.kind === "pickup") {
    // a pickup, jacked up a little for the plow, with its plow lights on posts over the hood
    const s = T.style, hood = s === "dodge" ? 1.62 : s === "chevy" ? 1.58 : 1.55;
    bx(1.7, 0.3, 5.9, 0, 0.72, -1.95, TM.dark);                  // frame
    bx(2.0, 0.56, 6.0, 0, 1.08, -1.95, paint);                   // the body, fenders to tailgate
    bx(2.02, 0.1, 6.02, 0, 0.82, -1.95, paintDark);              // rocker line
    bx(1.96, hood - 1.36, 1.75, 0, (hood + 1.36) / 2, -4.08, paint);   // hood
    if (s === "dodge") { bx(1.2, 0.12, 1.7, 0, hood + 0.06, -4.08, paint); bx(1.22, 0.1, 1.72, 0, hood + 0.15, -4.08, TM.snow); }   // a raised middle, like a big rig
    else bx(1.9, 0.1, 1.7, 0, hood + 0.05, -4.08, TM.snow);
    bx(1.96, 0.42, 2.15, 0, 1.57, -2.15, paint);                 // cab, below the windows
    bx(2.0, 0.44, 1.9, 0, 2.0, -2.15, TM.glass);                 // windows
    bx(1.9, 0.44, 0.08, 0, 2.0, -3.2, TM.glass);                 // windshield
    bx(1.96, 0.1, 2.0, 0, 2.27, -2.2, paint);                    // roof
    bx(1.9, 0.12, 1.9, 0, 2.38, -2.2, TM.snow);
    // the bed, with its floor at 1.36
    bx(1.8, 0.04, 2.0, 0, 1.38, 0, paintDeep);
    bx(0.1, 0.5, 2.1, -0.95, 1.61, 0, paint);
    bx(0.1, 0.5, 2.1, 0.95, 1.61, 0, paint);
    bx(2.0, 0.5, 0.1, 0, 1.61, 1.0, paint);                      // tailgate
    bx(0.12, 0.1, 2.12, -0.95, 1.9, 0, TM.snow);
    bx(0.12, 0.1, 2.12, 0.95, 1.9, 0, TM.snow);
    // the grille: Ford's a chrome box with two bars, Chevy's split by a wide bar, Dodge's a crosshair
    const gy = (hood + 1.0) / 2, gh = hood - 1.05;
    bx(1.4, gh, 0.06, 0, gy, -4.97, s === "ford" ? TM.chrome : TM.dark);
    if (s === "ford") for (const dy of [-gh / 6, gh / 6]) bx(1.3, 0.06, 0.08, 0, gy + dy, -4.98, TM.dark);
    else if (s === "chevy") bx(1.9, 0.12, 0.08, 0, gy + 0.04, -4.98, TM.chrome);
    else { bx(1.36, 0.08, 0.08, 0, gy, -4.98, TM.chrome); bx(0.08, gh - 0.04, 0.08, 0, gy, -4.98, TM.chrome); }
    bx(2.02, 0.26, 0.24, 0, 0.9, -4.95, s === "chevy" ? TM.chrome : TM.dark);   // bumper
    for (const x of [-0.82, 0.82]) {
      bx(0.34, s === "dodge" ? 0.34 : 0.22, 0.06, x, gy + 0.06, -4.97, TM.head);   // headlights
      bx(0.12, 0.34, 0.06, x * 1.12, 1.55, 1.06, TM.tail);        // taillights
      bx(0.06, 0.66, 0.06, x * 0.8, hood + 0.33, -4.75, TM.steel);   // plow light posts
      bx(0.3, 0.2, 0.14, x * 0.8, hood + 0.7, -4.78, TM.head);
    }
    wheels(0.46, 0.34, [[-0.95, -3.95], [0.95, -3.95], [-0.95, -0.15], [0.95, -0.15]]);
    lightBar(2.5, -2.3, 0.9);
    top = 2.6; beaconZ = -2.3; stackX = 1.12; stackZ = -1.05; stackY = 1.0;
    truckBed = { cols: 2, rows: 2, layers: 3, x: 0.78, y: 1.4, z: -0.55, dz: 0.95, dy: 0.62 };
  } else if (T.kind === "wagon") {
    // a '70s Dodge Power Wagon: tall, square and chrome, round headlights, a long bed
    bx(1.7, 0.34, 5.7, 0, 0.82, -2.1, TM.dark);
    bx(2.0, 0.6, 5.8, 0, 1.2, -2.1, paint);
    bx(2.03, 0.08, 5.82, 0, 1.36, -2.1, TM.chrome);             // chrome trim down the side
    bx(1.96, 0.3, 1.7, 0, 1.65, -4.15, paint);                  // hood, flat and square
    bx(1.9, 0.1, 1.66, 0, 1.85, -4.15, TM.snow);
    bx(1.96, 0.36, 1.6, 0, 1.68, -2.5, paint);
    bx(2.0, 0.5, 1.5, 0, 2.11, -2.5, TM.glass);
    bx(1.9, 0.5, 0.08, 0, 2.11, -3.28, TM.glass);
    bx(1.98, 0.12, 1.55, 0, 2.42, -2.5, paint);
    bx(1.9, 0.12, 1.5, 0, 2.54, -2.5, TM.snow);
    bx(1.8, 0.04, 2.3, 0, 1.52, -0.45, paintDeep);              // the bed, floor at 1.54
    bx(0.1, 0.46, 2.4, -0.95, 1.73, -0.45, paint);
    bx(0.1, 0.46, 2.4, 0.95, 1.73, -0.45, paint);
    bx(2.0, 0.46, 0.1, 0, 1.73, 0.75, paint);
    bx(1.5, 0.5, 0.06, 0, 1.45, -5.0, TM.chrome);                // the big grille, with bars up and down
    for (const x of [-0.45, -0.15, 0.15, 0.45]) bx(0.05, 0.42, 0.08, x, 1.45, -5.02, TM.dark);
    bx(2.1, 0.24, 0.26, 0, 0.95, -4.96, TM.chrome);
    for (const x of [-0.78, 0.78]) {
      tdisc(B, 0.14, 0.08, x * 1.1, 1.48, -5.0, TM.head);
      bx(0.14, 0.2, 0.06, x * 1.15, 1.32, 0.81, TM.tail);
    }
    wheels(0.52, 0.38, [[-0.98, -3.9], [0.98, -3.9], [-0.98, -0.5], [0.98, -0.5]]);
    lightBar(2.66, -2.5, 0.9);
    top = 2.8; beaconZ = -2.5; stackX = 1.12; stackZ = -1.5; stackY = 1.1;
    truckBed = { cols: 2, rows: 2, layers: 3, x: 0.78, y: 1.58, z: -1.05, dz: 1.0, dy: 0.62 };
  } else {
    // a Jeep: short, square, flat fenders out front, slots in the grille, a hard top and a spare on the back
    bx(1.5, 0.3, 4.3, 0, 0.72, -2.85, TM.dark);
    bx(1.8, 0.62, 4.2, 0, 1.1, -2.85, paint);
    bx(1.78, 0.18, 1.45, 0, 1.5, -4.25, paint);                  // hood
    bx(1.72, 0.08, 1.4, 0, 1.63, -4.25, TM.snow);
    for (const x of [-0.95, 0.95]) bx(0.32, 0.08, 1.2, x, 1.2, -4.25, paintDark);   // flat fenders
    bx(1.7, 0.6, 0.08, 0, 1.9, -3.5, TM.glass);                  // upright windshield
    bx(1.78, 0.06, 0.12, 0, 2.22, -3.5, paint);
    bx(1.82, 0.5, 2.65, 0, 1.87, -2.15, TM.glass);               // windows all round
    bx(1.82, 0.12, 2.7, 0, 2.18, -2.15, paint);                  // the hard top
    bx(1.6, 0.06, 1.8, 0, 2.3, -2.3, TM.dark);                   // roof rack
    bx(1.0, 0.56, 0.06, 0, 1.12, -4.97, paint);                  // grille, with seven slots
    for (let i = -3; i <= 3; i++) bx(0.07, 0.4, 0.08, i * 0.13, 1.14, -4.99, TM.dark);
    bx(1.9, 0.22, 0.24, 0, 0.82, -4.95, TM.dark);
    for (const x of [-0.66, 0.66]) {
      tdisc(B, 0.13, 0.08, x, 1.18, -4.98, TM.head);
      bx(0.12, 0.2, 0.06, x * 1.3, 1.2, -0.72, TM.tail);
    }
    tdisc(B, 0.4, 0.26, 0, 1.2, -0.58, TM.tire);                 // the spare
    wheels(0.44, 0.34, [[-0.9, -4.2], [0.9, -4.2], [-0.9, -1.55], [0.9, -1.55]]);
    lightBar(2.36, -3.2, 0.8);
    top = 2.5; beaconZ = -3.2; stackX = 1.05; stackZ = -1.3; stackY = 1.0;
    truckBed = { cols: 2, rows: 2, layers: 2, x: 0.72, y: 2.34, z: -2.6, dz: 0.85, dy: 0.6 };   // on the roof rack
  }
  // the angle plow, set to roll the snow off to the right
  {
    const L = T.blade, hgt = T.kind === "dump" ? 1.2 : T.kind === "jeep" ? 0.62 : 0.75, zc = -(5.35 + T.dz / 2), a = -PLOW_ANGLE;
    const sn = Math.sin(PLOW_ANGLE), pb = (...args) => { tbox(anglePlow, ...args).position.z += PLOW_PIVOT; };
    pb(L, hgt, 0.22, 0, 0.2 + hgt / 2, zc, TM.yellow, a);
    pb(L + 0.04, 0.14, 0.34, 0, 0.27 + hgt, zc, TM.snow, a);
    pb(L, 0.12, 0.26, 0, 0.22, zc + 0.02, TM.dark, a);              // the cutting edge
    // the push frame back to the bumper, and a marker rod at each end of the blade
    for (const x of [-0.5, 0.5]) {
      const z1 = zc + x * sn + 0.1, len = -4.95 - z1;
      pb(0.16, 0.16, len, x, 0.55, z1 + len / 2, TM.steel);
    }
    pb(0.5, 0.3, 0.4, 0, 0.6, (zc - 4.95) / 2, TM.steel);
    for (const side of [-1, 1]) {
      const x = side * (L / 2 - 0.1) * Math.cos(PLOW_ANGLE), z = zc + side * (L / 2 - 0.1) * sn;
      pb(0.04, 0.9, 0.04, x, 0.65 + hgt, z, TM.steel);
      pb(0.08, 0.18, 0.08, x, 1.15 + hgt, z, TM.orange);
    }
  }
  // the big rig's chrome exhaust stacks, either side behind the cab (hidden until they're earned)
  for (const x of [-stackX, stackX]) {
    const part = (geo, y, mat) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, 0); stacks.add(m); return m; };
    part(new THREE.CylinderGeometry(0.24, 0.24, 3.6, 10), 2.0, TM.chrome);
    part(new THREE.CylinderGeometry(0.36, 0.36, 1.5, 10), 1.3, TM.soot);          // muffler
    part(new THREE.CylinderGeometry(0.4, 0.26, 0.55, 10), 4.0, TM.chrome);         // flared tip
    part(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 10), 4.28, TM.soot);
  }
  stacks.position.set(0, stackY, stackZ);
  shadowMesh.scale.set(T.body * 2 + 2.5, T.rear + 7.5, 1);
  shadowMesh.position.set(0, 0.09, (T.rear - 6.2) / 2);
  headSpot.position.set(0, T.kind === "dump" ? 2.0 : 1.5, -4.6);
  headSpot.target.position.set(0, 0, -40);
  beaconLight.position.set(0, top + 0.8, beaconZ - 1.3);   // over the front of the cab, so it lights the snow more than the back
  // the presents already in the bed move to the new one
  bedGifts.forEach((m, i) => { const [x, y, z] = bedSlot(i); m.position.set(x, y, z); });
  while (bedGifts.length > bedCap()) truckGroup.remove(bedGifts.shift());
  setPlowSize(plowK);
}

// ============================================================ particles: plow spray, snow bursts, snowfall
const NP = 3000;
const partPos = new Float32Array(NP * 3).fill(-9999);
const partVel = new Float32Array(NP * 3);
const partLife = new Float32Array(NP), partFloor = new Float32Array(NP);
let partNext = 0;
const partGeo = new THREE.BufferGeometry();
partGeo.setAttribute("position", new THREE.BufferAttribute(partPos, 3));
const parts = new THREE.Points(partGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, map: dotTex, transparent: true, depthWrite: false, opacity: 0.95 }));
parts.frustumCulled = false;
scene.add(parts);
function emit(x, y, z, vx, vy, vz, life) {
  const i = partNext;
  partNext = (partNext + 1) % NP;
  // heights are above the ground (or the bridge the truck is on)
  const g = !TER ? 0 : Math.abs(x - truck.x) + Math.abs(z + truck.y) < 14 ? truck.gh : standH(x, -z);
  partPos[i * 3] = x; partPos[i * 3 + 1] = y + g; partPos[i * 3 + 2] = z; partFloor[i] = g;
  partVel[i * 3] = vx; partVel[i * 3 + 1] = vy; partVel[i * 3 + 2] = vz;
  partLife[i] = life;
}
function burstAt(x, y, n, power) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, r = Math.random() * power;
    emit(x + (Math.random() - 0.5), 0.5 + Math.random(), -y + (Math.random() - 0.5), Math.cos(a) * r, 2 + Math.random() * power * 1.2, Math.sin(a) * r, 0.7 + Math.random() * 0.8);
  }
}
function updateParticles(dt) {
  for (let i = 0; i < NP; i++) {
    if (partLife[i] <= 0) continue;
    partLife[i] -= dt;
    const o = i * 3;
    if (partLife[i] <= 0 || partPos[o + 1] < partFloor[i]) { partPos[o + 1] = -9999; partLife[i] = 0; continue; }
    partVel[o + 1] -= 9 * dt;
    partVel[o] *= 1 - dt * 0.8; partVel[o + 2] *= 1 - dt * 0.8;
    partPos[o] += partVel[o] * dt; partPos[o + 1] += partVel[o + 1] * dt; partPos[o + 2] += partVel[o + 2] * dt;
  }
  partGeo.attributes.position.needsUpdate = true;
}

const NF = isTouch ? 900 : 1500, FB = 70;
const flakePos = new Float32Array(NF * 3);
{
  const r = mulberry32(5);
  for (let i = 0; i < NF; i++) {
    flakePos[i * 3] = (r() - 0.5) * FB * 2;
    flakePos[i * 3 + 1] = r() * 45;
    flakePos[i * 3 + 2] = (r() - 0.5) * FB * 2;
  }
}
const flakeGeo = new THREE.BufferGeometry();
flakeGeo.setAttribute("position", new THREE.BufferAttribute(flakePos, 3));
const flakes = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, map: dotTex, transparent: true, depthWrite: false, opacity: 0.9 }));
flakes.frustumCulled = false;
scene.add(flakes);
let flakeOX = 0, flakeOZ = 0;
function updateFlakes(dt, t) {
  const cx = camera.position.x, cz = camera.position.z;
  if (TER) flakes.position.y = groundH(cx, -cz);
  for (let i = 0; i < NF; i++) {
    const o = i * 3;
    flakePos[o + 1] -= (2.2 + (i % 7) * 0.25) * dt;
    flakePos[o] += Math.sin(t * 0.7 + i) * 0.4 * dt + 0.6 * dt;
    if (flakePos[o + 1] < 0) flakePos[o + 1] += 45;
    // keep each flake in a box around the camera
    let dx = flakePos[o] - cx, dz = flakePos[o + 2] - cz;
    if (dx > FB) flakePos[o] -= FB * 2; else if (dx < -FB) flakePos[o] += FB * 2;
    if (dz > FB) flakePos[o + 2] -= FB * 2; else if (dz < -FB) flakePos[o + 2] += FB * 2;
  }
  flakeGeo.attributes.position.needsUpdate = true;
  void flakeOX; void flakeOZ;
}

// dark diesel smoke from the exhaust stacks
const NS = 70, smokePos = new Float32Array(NS * 3).fill(-9999), smokeLife = new Float32Array(NS);
const smokeGeo = new THREE.BufferGeometry();
smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3).setUsage(THREE.DynamicDrawUsage));
const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ color: 0x3b3d46, size: 1.5, map: dotTex, transparent: true, opacity: 0.6, depthWrite: false }));
smoke.frustumCulled = false;
scene.add(smoke);
let smokeNext = 0, smokeTimer = 0;
function updateSmoke(dt) {
  smokeTimer -= dt;
  if (bigRig && state === "play" && smokeTimer <= 0) {
    smokeTimer = 0.05;
    const c = Math.cos(truck.yaw), sn = Math.sin(truck.yaw);
    for (const x of [-1.5, 1.5]) {
      const i = smokeNext; smokeNext = (smokeNext + 1) % NS;
      smokePos[i * 3] = truck.x + c * x + sn * 0.55; smokePos[i * 3 + 1] = 5.8 + truck.gh; smokePos[i * 3 + 2] = -(truck.y - sn * x + c * 0.55);
      smokeLife[i] = 0.8 + Math.random() * 0.5;
    }
  }
  for (let i = 0; i < NS; i++) {
    if (smokeLife[i] <= 0) continue;
    smokeLife[i] -= dt;
    smokePos[i * 3] += Math.sin(i * 7) * dt * 0.8; smokePos[i * 3 + 1] += (2.6 + (i % 5) * 0.3) * dt; smokePos[i * 3 + 2] += Math.cos(i * 5) * dt * 0.8;
    if (smokeLife[i] <= 0) smokePos[i * 3 + 1] = -9999;
  }
  smokeGeo.attributes.position.needsUpdate = true;
}

// Smoke and sparks from the burn barrels of the nearest shacks. Every puff follows the same path over
// and over, each at its own point along it, so nothing needs remembering.
const BARRELS = 3, PUFFS = 34, SPARKS = 8;
const burnLayer = (n, size, color, opacity) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3).fill(-9999), 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: dotTex, transparent: true, opacity, depthWrite: false }));
  m.frustumCulled = false;
  scene.add(m);
  return g.attributes.position;
};
const burnSmoke = burnLayer(BARRELS * PUFFS, 3.6, 0x3c3e47, 0.72), burnSparks = burnLayer(BARRELS * SPARKS, 0.35, 0xffa030, 1);
const HEARTHS = isTouch ? 5 : 10, HEARTH_PUFFS = 12, hearthSmoke = burnLayer(HEARTHS * HEARTH_PUFFS, 1.7, 0xb4b8c6, 0.45);
let burnCount = 0, hearthT = 0, hearths = [];
// thin pale smoke from the chimneys of the nearest houses with a fire lit
function updateHearths(dt, t) {
  const n = HEARTH_PUFFS, a = hearthSmoke.array;
  if ((hearthT -= dt) <= 0) {
    hearthT = 0.5;
    hearths = [];
    for (const c of chunks.values()) for (const h of c.chims) {
      const d = Math.hypot(h.x - truck.x, h.y - truck.y);
      if (d < 280) hearths.push([d, h]);
    }
    hearths = hearths.sort((p, q) => p[0] - q[0]).slice(0, HEARTHS).map((p) => p[1]);
  }
  for (let b = 0; b < HEARTHS; b++) for (let i = 0; i < n; i++) {
    const o = (b * n + i) * 3, h = hearths[b];
    if (!h || wrecked.has(h.id)) { a[o + 1] = -9999; continue; }
    const u = (t / 6 + i / n + b * 0.37) % 1;
    a[o] = h.x + u * u * 4 + Math.sin(i * 2.4 + t * 0.6) * u * 0.7; a[o + 1] = h.z + 0.2 + u * 6.5; a[o + 2] = -h.y + Math.cos(i * 3.1) * u * 0.7;
  }
  hearthSmoke.needsUpdate = true;
}
function updateBarrels(t) {
  const near = [];
  for (const h of shackCache.values()) {
    if (!h || wrecked.has(h.id + "b")) continue;
    const d = Math.hypot(h.bx - truck.x, h.by - truck.y);
    if (d < 500) near.push([d, h]);
  }
  if (!near.length && !burnCount) return;
  near.sort((a, b) => a[0] - b[0]);
  burnCount = Math.min(near.length, BARRELS);
  const put = (attr, n, life, rise, drift) => {
    for (let b = 0; b < BARRELS; b++) for (let i = 0; i < n; i++) {
      const o = (b * n + i) * 3, h = b < burnCount ? near[b][1] : null;
      if (!h) { attr.array[o + 1] = -9999; continue; }
      const u = (t / life + i / n) % 1, w = 0.15 + u * drift;   // it spreads and leans with the wind as it climbs
      attr.array[o] = h.bx + u * u * drift * 1.6 + Math.sin(i * 2.4 + t * 0.5) * w * 0.4;
      attr.array[o + 1] = (h.gz !== undefined ? h.gz : groundH(h.bx, h.by)) + 1.5 + u * rise;   // the ground, before its shack is built
      attr.array[o + 2] = -h.by + Math.cos(i * 3.1 + t * 0.4) * w * 0.4;
    }
    attr.needsUpdate = true;
  };
  put(burnSmoke, PUFFS, 9, 17, 3.4);
  put(burnSparks, SPARKS, 1.6, 3, 0.8);
}

// ============================================================ the plowed trail behind the truck
const TRAIL_SEGS = 12000;
// each segment is 3 strips across x 2 triangles x 3 corners = 18 vertices, 54 floats
const trailPos = new Float32Array(TRAIL_SEGS * 54);
const trailCol = new Float32Array(TRAIL_SEGS * 54);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3).setUsage(THREE.DynamicDrawUsage));
trailGeo.setAttribute("color", new THREE.BufferAttribute(trailCol, 3).setUsage(THREE.DynamicDrawUsage));
trailGeo.setDrawRange(0, 0);
const trailMesh = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
trailMesh.frustumCulled = false;
scene.add(trailMesh);
let trailCount = 0, trailFill = 0, trailLast = null;
const TC_EDGE = rgb(0x8f9aab), TC_MID = rgb(0x3e444f);
function resetTrail() {
  trailCount = 0; trailFill = 0; trailLast = null;
  trailGeo.setDrawRange(0, 0);
}
function trailAdd(x, y, h) {
  const rx = Math.cos(h), ry = -Math.sin(h), hw = plowHalf() * 0.975;
  const pts = [[x - rx * hw, y - ry * hw], [x - rx * hw * 0.55, y - ry * hw * 0.55], [x + rx * hw * 0.55, y + ry * hw * 0.55], [x + rx * hw, y + ry * hw]];
  if (!trailLast) { trailLast = pts; return; }
  const i = trailCount % TRAIL_SEGS, o = i * 54;
  const cols = [TC_EDGE, TC_MID, TC_MID, TC_EDGE];
  let k = o;
  for (let s = 0; s < 3; s++) {
    const a = trailLast[s], b = trailLast[s + 1], c = pts[s + 1], d = pts[s];
    const ca = cols[s], cb = cols[s + 1];
    for (const [p, col] of [[a, ca], [b, cb], [c, cb], [a, ca], [c, cb], [d, ca]]) {
      trailPos[k] = p[0]; trailPos[k + 1] = 0.08 + (!TER ? 0 : truck.bridge ? truck.gh : standH(p[0], p[1])); trailPos[k + 2] = -p[1];
      trailCol[k] = col[0]; trailCol[k + 1] = col[1]; trailCol[k + 2] = col[2];
      k += 3;
    }
  }
  trailLast = pts;
  trailCount++;
  trailFill = Math.min(TRAIL_SEGS, trailFill + 1);
  trailGeo.setDrawRange(0, trailFill * 18);
  const pa = trailGeo.attributes.position, ca2 = trailGeo.attributes.color;
  pa.updateRange.offset = o; pa.updateRange.count = 54;
  ca2.updateRange.offset = o; ca2.updateRange.count = 54;
  pa.needsUpdate = true; ca2.needsUpdate = true;
}

// ============================================================ things on the road
// Targets score; hazards (deer, dogs, kids on sleds) cost points. Each sits on an edge at
// distance s from its "a" end and lateral offset lat (positive = right of the a -> b direction).
const KINDS = {
  drift:   { pts: 15, r: 2.8, label: "Snowdrift" },
  bigdrift:{ pts: 30, r: 4.2, label: "Big drift" },
  hugedrift:{ pts: 50, r: 6.0, label: "Huge drift" },
  snowman: { pts: 25, r: 0.75, label: "Snowman" },
  mailbox: { pts: 10, r: 0.35, label: "Mailbox" },
  present: { pts: 20, r: 0.6, label: "Present" },
  cane:    { pts: 10, r: 0.3, label: "Candy cane" },
  snowmobile: { pts: 40, r: 1.1, label: "Snowmobile" },
  golden:  { pts: 100, r: 0.7, label: "Golden present!" },
  gas:     { pts: 0, r: 0.55, label: "Fuel" },
  deer:    { pts: -50, r: 0.8, label: "Deer", hazard: true },
  dog:     { pts: -50, r: 0.5, label: "Dog", hazard: true },
  kid:     { pts: -75, r: 0.7, label: "Sledder", hazard: true },
};
const geoCache = {};
function kindGeo(kind, variant = 0) {
  const key = kind + variant;
  if (geoCache[key]) return geoCache[key];
  const b = new Builder();
  const PRESENT = [0xd8262b, 0x1f8a3a, 0x2a5bd8, 0x9b3ad8, 0xf0f0f0];
  const RIB = [0xffd23a, 0xffffff, 0xffd23a, 0xffffff, 0xd8262b];
  switch (kind) {
    case "drift":
    case "bigdrift":
    case "hugedrift":
      return driftGeo(kind, 8, 8);
    case "snowman":
      b.add(T.sph1, 0, 0.75, 0, 1.6, 1.5, 1.6, SNOW);
      b.add(T.sph1, 0, 1.95, 0, 1.15, 1.1, 1.15, SNOW);
      b.add(T.sph1, 0, 2.9, 0, 0.8, 0.8, 0.8, SNOW);
      b.add(T.cyl, 0, 3.32, 0, 0.9, 0.08, 0.9, 0x151515);
      b.add(T.cyl, 0, 3.6, 0, 0.55, 0.55, 0.55, 0x151515);
      b.add(T.cone, 0, 2.9, -0.55, 0.14, 0.5, 0.14, 0xff7a1a, 0, -Math.PI / 2);
      b.add(T.box, -0.16, 3.02, -0.37, 0.08, 0.08, 0.05, 0x111111);
      b.add(T.box, 0.16, 3.02, -0.37, 0.08, 0.08, 0.05, 0x111111);
      b.add(T.cyl, 0, 2.48, 0, 0.95, 0.2, 0.95, variant ? 0x1f6fd1 : 0xd11f2a);
      b.add(T.box, 0.25, 2.25, -0.45, 0.2, 0.5, 0.08, variant ? 0x1f6fd1 : 0xd11f2a);
      for (const y of [1.75, 2.0, 2.25]) b.add(T.box, 0, y, -0.57, 0.1, 0.1, 0.06, 0x111111);
      b.add(T.box, 0.8, 2.1, 0, 0.9, 0.06, 0.06, 0x5a3a22, 0.3);
      b.add(T.box, -0.8, 2.15, 0, 0.9, 0.06, 0.06, 0x5a3a22, -0.4);
      break;
    case "mailbox": {
      const col = [0x1c1c1c, 0xb9bfc6, 0x8a1d1d, 0x1d3d6a][variant % 4];
      b.add(T.box, 0, 0.6, 0, 0.13, 1.2, 0.13, 0x5a4026);
      b.add(T.box, 0, 1.28, 0, 0.48, 0.42, 0.85, col);
      b.add(T.box, 0, 1.52, 0, 0.5, 0.1, 0.87, SNOW);
      b.add(T.box, 0.27, 1.38, 0.1, 0.04, 0.32, 0.08, 0xd81f1f);
      break;
    }
    case "present": {
      const c = PRESENT[variant % 5], rb = RIB[variant % 5];
      b.add(T.box, 0, 0.45, 0, 0.95, 0.9, 0.95, c);
      b.add(T.box, 0, 0.45, 0, 0.99, 0.92, 0.16, rb);
      b.add(T.box, 0, 0.45, 0, 0.16, 0.92, 0.99, rb);
      b.add(T.box, 0, 0.98, 0, 0.45, 0.18, 0.18, rb, 0.7);
      b.add(T.box, 0, 0.98, 0, 0.45, 0.18, 0.18, rb, -0.7);
      break;
    }
    case "golden":
      b.add(T.box, 0, 0.55, 0, 1.15, 1.1, 1.15, 0xffc83a);
      b.add(T.box, 0, 0.55, 0, 1.19, 1.12, 0.2, 0xff2a2a);
      b.add(T.box, 0, 0.55, 0, 0.2, 1.12, 1.19, 0xff2a2a);
      b.add(T.box, 0, 1.2, 0, 0.55, 0.22, 0.22, 0xff2a2a, 0.7);
      b.add(T.box, 0, 1.2, 0, 0.55, 0.22, 0.22, 0xff2a2a, -0.7);
      break;
    case "cane":
      for (let k = 0; k < 6; k++) b.add(T.cyl, 0, 0.13 + k * 0.26, 0, 0.18, 0.26, 0.18, k % 2 ? 0xffffff : 0xe0202a);
      b.add(T.box, 0.12, 1.62, 0, 0.3, 0.17, 0.17, 0xffffff, 0);
      b.add(T.box, 0.3, 1.52, 0, 0.17, 0.3, 0.17, 0xe0202a, 0);
      b.add(T.box, 0.3, 1.33, 0, 0.17, 0.14, 0.17, 0xffffff, 0);
      break;
    case "snowmobile": {
      // skis out front, the track at the back; the rider is a separate piece, so they can jump off
      const body = [0xd11f2a, 0xf2c21a, 0x1f6fd1, 0x2aa35a, 0x1c1c1c, 0xff7a1a][variant % 6];
      const trim = variant % 6 === 1 ? 0x1c1c1c : 0xf2f2f2;
      for (const sx of [-0.45, 0.45]) {
        b.add(T.box, sx, 0.06, -0.75, 0.14, 0.08, 1.3, 0x2a2d33);      // skis
        b.add(T.box, sx, 0.16, -1.38, 0.14, 0.18, 0.08, 0x2a2d33, 0, -0.6);
        b.add(T.box, sx, 0.3, -0.55, 0.07, 0.4, 0.07, 0x555a63);       // ski legs
      }
      b.add(T.box, 0, 0.32, 0.55, 0.6, 0.38, 1.4, 0x22252b);           // track
      b.add(T.box, 0, 0.58, -0.45, 0.92, 0.42, 1.2, body);             // hood
      b.add(T.prism, 0, 0.86, -0.75, 0.86, 0.3, 0.7, body, Math.PI / 2);
      b.add(T.box, 0, 0.64, -0.95, 0.94, 0.12, 0.3, trim);
      b.add(T.box, 0, 1.08, -0.2, 0.7, 0.4, 0.06, 0x9fd0ff, 0, -0.5); // windshield
      b.add(T.box, 0, 1.0, 0.1, 0.9, 0.06, 0.06, 0x1c1c1c);            // handlebars
      b.add(T.box, 0, 0.68, 0.6, 0.62, 0.22, 1.1, 0x1c1c1c);           // seat
      b.add(T.box, 0, 0.62, 0.2, 0.96, 0.16, 0.5, body);
      b.add(T.box, 0, 0.64, -1.06, 0.3, 0.12, 0.06, 0xfff2c0);         // headlight
      break;
    }
    case "sledlights":
      b.add(T.box, 0, 0.64, -1.1, 0.42, 0.2, 0.08, 0xfff2c0);
      b.add(T.box, 0, 0.66, 1.2, 0.5, 0.14, 0.08, 0xff3a2a);
      break;
    case "rider": {
      const coat = [0x2a6bd1, 0xf2c21a, 0xd12a6b, 0xff7a1a, 0x2aa35a, 0xe8ecf2][variant % 6];
      for (const sx of [-0.26, 0.26]) {
        b.add(T.box, sx, 0.92, 0.1, 0.22, 0.24, 0.75, 0x22283a);       // legs, bent at the knee
        b.add(T.box, sx * 1.3, 0.6, -0.2, 0.2, 0.6, 0.24, 0x22283a);
      }
      b.add(T.box, 0, 1.3, 0.42, 0.66, 0.85, 0.46, coat);
      for (const sx of [-0.38, 0.38]) b.add(T.box, sx, 1.36, 0.14, 0.17, 0.17, 0.75, coat, 0, 0.35);
      b.add(T.sph1, 0, 1.98, 0.36, 0.56, 0.56, 0.6, coat);             // helmet and visor
      b.add(T.box, 0, 1.98, 0.09, 0.4, 0.2, 0.1, 0x15181f);
      break;
    }
    case "gas":
      b.add(T.box, 0, 0.42, 0, 0.42, 0.72, 0.62, 0xd2231c);
      b.add(T.box, 0, 0.86, 0.12, 0.12, 0.14, 0.34, 0x222222);
      b.add(T.cyl, 0, 0.9, -0.22, 0.1, 0.32, 0.1, 0xf2c21a, 0, 0.6);
      b.add(T.box, 0.22, 0.45, 0, 0.02, 0.3, 0.3, 0xf2c21a);
      b.add(T.box, -0.22, 0.45, 0, 0.02, 0.3, 0.3, 0xf2c21a);
      break;
    case "deer": {
      const fur = 0x7a5534;
      b.add(T.box, 0, 1.15, 0, 0.6, 0.7, 1.5, fur);
      b.add(T.box, 0, 1.65, -0.72, 0.32, 0.8, 0.32, fur, 0, 0.5);
      b.add(T.box, 0, 2.02, -0.98, 0.3, 0.32, 0.55, fur);
      b.add(T.box, 0, 1.98, -1.28, 0.16, 0.14, 0.12, 0x222222);
      b.add(T.box, 0, 1.25, 0.8, 0.18, 0.28, 0.12, 0xffffff);
      for (const [lx, lz] of [[-0.2, -0.55], [0.2, -0.55], [-0.2, 0.55], [0.2, 0.55]]) b.add(T.box, lx, 0.42, lz, 0.12, 0.85, 0.12, 0x5a3d25);
      if (variant) {
        for (const sx of [-1, 1]) {
          b.add(T.box, sx * 0.18, 2.45, -0.9, 0.06, 0.6, 0.06, 0xd8c6a2, 0, 0);
          b.add(T.box, sx * 0.3, 2.65, -0.9, 0.3, 0.06, 0.06, 0xd8c6a2);
          b.add(T.box, sx * 0.24, 2.6, -1.05, 0.06, 0.06, 0.3, 0xd8c6a2);
        }
      }
      break;
    }
    case "dog": {
      const fur = [0x6b4a2b, 0x1c1c1c, 0xc9a26a][variant % 3];
      b.add(T.box, 0, 0.6, 0, 0.36, 0.38, 0.9, fur);
      b.add(T.box, 0, 0.85, -0.52, 0.32, 0.32, 0.38, fur);
      b.add(T.box, 0, 0.78, -0.76, 0.18, 0.16, 0.22, fur);
      b.add(T.box, -0.12, 1.05, -0.48, 0.07, 0.16, 0.1, fur);
      b.add(T.box, 0.12, 1.05, -0.48, 0.07, 0.16, 0.1, fur);
      b.add(T.box, 0, 0.8, 0.55, 0.07, 0.07, 0.4, fur, 0, -0.6);
      b.add(T.box, 0, 0.72, -0.36, 0.34, 0.08, 0.06, 0xd11f2a);
      for (const [lx, lz] of [[-0.12, -0.33], [0.12, -0.33], [-0.12, 0.33], [0.12, 0.33]]) b.add(T.box, lx, 0.22, lz, 0.09, 0.44, 0.09, fur);
      break;
    }
    case "fan": {
      // a kid in a snowsuit, arms up, cheering
      const coat = [0xd12a6b, 0x2a6bd1, 0xe39b1a, 0x2aa35a][variant % 4];
      const hat = [0x2aa35a, 0xd11f2a, 0x2a6bd1, 0xffffff][variant % 4];
      b.add(T.box, -0.12, 0.3, 0, 0.17, 0.6, 0.2, 0x2b3550);
      b.add(T.box, 0.12, 0.3, 0, 0.17, 0.6, 0.2, 0x2b3550);
      b.add(T.box, 0, 0.88, 0, 0.5, 0.62, 0.32, coat);
      b.add(T.box, 0, 1.12, 0, 0.54, 0.12, 0.36, 0xffffff);
      b.add(T.box, -0.33, 1.35, 0, 0.13, 0.55, 0.13, coat, 0, 0);
      b.add(T.box, 0.33, 1.35, 0, 0.13, 0.55, 0.13, coat, 0, 0);
      b.add(T.box, -0.33, 1.66, 0, 0.16, 0.14, 0.16, hat);
      b.add(T.box, 0.33, 1.66, 0, 0.16, 0.14, 0.16, hat);
      b.add(T.sph1, 0, 1.4, 0, 0.4, 0.4, 0.4, 0xf1c9a5);
      b.add(T.cone, 0, 1.72, 0, 0.42, 0.38, 0.42, hat);
      b.add(T.sph, 0, 1.94, 0, 0.15, 0.15, 0.15, 0xffffff);
      b.add(T.box, -0.08, 1.43, -0.19, 0.05, 0.05, 0.03, 0x111111);
      b.add(T.box, 0.08, 1.43, -0.19, 0.05, 0.05, 0.03, 0x111111);
      break;
    }
    case "kid": {
      const coat = [0x2a6bd1, 0xd12a6b, 0x2aa35a, 0xe39b1a][variant % 4];
      b.add(T.box, 0, 0.16, 0, 0.75, 0.1, 1.5, 0xc8202a);
      b.add(T.box, 0, 0.32, -0.75, 0.75, 0.3, 0.1, 0xc8202a, 0, -0.4);
      b.add(T.box, -0.33, 0.05, 0, 0.06, 0.08, 1.5, 0x777777);
      b.add(T.box, 0.33, 0.05, 0, 0.06, 0.08, 1.5, 0x777777);
      b.add(T.box, 0, 0.6, 0.15, 0.48, 0.6, 0.38, coat);
      b.add(T.box, 0, 0.32, -0.3, 0.42, 0.18, 0.6, 0x2b3550);
      b.add(T.sph1, 0, 1.08, 0.12, 0.42, 0.42, 0.42, 0xf1c9a5);
      b.add(T.cone, 0, 1.42, 0.12, 0.44, 0.42, 0.44, coat);
      b.add(T.sph, 0, 1.66, 0.12, 0.16, 0.16, 0.16, 0xffffff);
      b.add(T.box, 0, 0.88, 0.12, 0.5, 0.12, 0.42, 0xffffff);
      break;
    }
  }
  geoCache[key] = b.geometry();
  return geoCache[key];
}

// Snowdrifts are ridges of snow that run right across the road, snowbank to snowbank, and
// sometimes on out into the yards and fields. spanL / spanR are how far they reach to the left
// and right of the road's center line (looking along the road from its "a" end).
const DRIFT_SIZE = {
  drift: { depth: 2.8, height: 1.1 },      // depth along the road, height of the ridge
  bigdrift: { depth: 4.2, height: 1.8 },
  hugedrift: { depth: 6.5, height: 2.7 },
};
function driftGeo(kind, spanL, spanR) {
  const key = `${kind}:${spanL}:${spanR}`;
  if (geoCache[key]) return geoCache[key];
  const { depth, height } = DRIFT_SIZE[kind];
  // A real drift has body: a long gentle slope up from the windward side (-z), a crest, then a
  // steeper drop on the lee side (+z), with low tails of loose snow both ways. It's built as a grid
  // of overlapping snow lumps, rows along the road and columns across it.
  const total = spanL + spanR, nx = Math.max(3, Math.ceil(total / 2.0)), sx = total / nx;
  const z0 = -depth * 0.95, z1 = depth * 0.6, nz = Math.max(4, Math.ceil((z1 - z0) / 1.3)), sz = (z1 - z0) / nz;
  const crest = depth * 0.12;
  const rnd = mulberry32(spanL * 131 + spanR * 17 + Math.round(depth * 7));
  const profile = (z) => {
    if (z < crest) { const t = (z - z0) / (crest - z0); return t * t * (3 - 2 * t); }   // gentle windward slope
    const t = (z1 - z) / (z1 - crest); return Math.pow(clamp(t, 0, 1), 0.6);           // steeper lee face
  };
  const b = new Builder();
  for (let i = 0; i < nx; i++) {
    const x = -spanL + (i + 0.5) * sx;
    // the ridge tapers off at its two ends, and wanders a little along its length
    const end = Math.min(x + spanL, spanR - x);
    const taper = clamp(0.3 + end / 4, 0.3, 1);
    const wander = Math.sin(i * 0.9 + depth) * depth * 0.12;
    const hx = height * taper * (0.85 + rnd() * 0.3);
    for (let j = 0; j < nz; j++) {
      const z = z0 + (j + 0.5) * sz + wander + (rnd() - 0.5) * sz * 0.4;
      const h = Math.max(0.12, hx * profile(z - wander));
      const col = h > height * 0.75 ? 0xf8fbff : j === 0 || j === nz - 1 ? SNOW2 : SNOW;
      b.add(T.sph1, x + (rnd() - 0.5) * sx * 0.3, 0, z, sx * 1.9, h * 2, sz * 2.3, col);
    }
    // a lip of snow curling over the crest on the lee side
    if (taper > 0.6) b.add(T.sph, x, hx * 0.82, crest + wander + depth * 0.08, sx * 1.4, hx * 0.35, depth * 0.3, 0xffffff);
    // loose clumps scattered on the windward slope
    if (rnd() < 0.5) {
      const zc = z0 + (crest - z0) * (0.3 + rnd() * 0.5) + wander;
      b.add(T.sph, x + (rnd() - 0.5) * sx, hx * profile(zc - wander) * 0.9, zc, 0.8 + rnd() * 0.8, 0.5, 0.8 + rnd() * 0.8, SNOW2);
    }
  }
  geoCache[key] = b.geometry();
  return geoCache[key];
}

// presents come in four sizes, worth more the bigger they are
const GIFT_SIZES = [
  { size: 0.6, pts: 10, chance: 0.3 },
  { size: 1.0, pts: 20, chance: 0.45 },
  { size: 1.5, pts: 35, chance: 0.18 },
  { size: 2.2, pts: 60, chance: 0.07 },
];

const active = new Map();   // edge index -> { items, lastWanted }
let items = [];             // every live item, for quick updates
const mailboxHit = new Set();
let genCounter = 1;

function placeItem(it) {
  const e = edges[it.ei];
  edgeAt(e, it.s, tmpA);
  it.x = tmpA[0] + tmpA[3] * it.lat;
  it.y = tmpA[1] - tmpA[2] * it.lat;
  it.ex = tmpA[2]; it.ey = tmpA[3];
}
function makeItem(kind, ei, s, lat, variant, extra) {
  const it = { kind, ei, s, lat, variant, alive: true, fly: null, ...KINDS[kind], ...extra };
  placeItem(it);
  const golden = kind === "golden";
  const drift = kind in DRIFT_SIZE;
  if (drift) {
    it.depth = DRIFT_SIZE[kind].depth;
    it.r = Math.max(it.spanL, it.spanR);   // only used to decide when to look closer
    it.flip = Math.random() < 0.5;         // which way the wind blew it
  }
  it.mesh = new THREE.Mesh(drift ? (it.flip ? driftGeo(kind, it.spanR, it.spanL) : driftGeo(kind, it.spanL, it.spanR)) : kindGeo(kind, variant), golden ? matGlow : matSolid);
  if (kind === "present") {
    if (!it.size) {
      let r = Math.random();
      const g = GIFT_SIZES.find((q) => (r -= q.chance) <= 0) || GIFT_SIZES[1];
      it.size = g.size; it.pts = g.pts;
    }
    it.r = 0.6 * it.size;
    it.mesh.scale.setScalar(it.size);
    it.mesh.userData.size = it.size;
  }
  // targets face across the road; hazards face where they'll run
  it.face = Math.atan2(it.ex, it.ey) + (lat > 0 ? -Math.PI / 2 : Math.PI / 2);
  if (kind === "cane" || kind === "present") it.face = Math.random() * TAU;
  // drifts lie straight across the road
  if (drift) it.face = Math.atan2(it.ex, it.ey) + (it.flip ? Math.PI : 0);
  // snowmobiles ride up or down the road, keeping to the right like any other traffic
  if (kind === "snowmobile") {
    if (!it.dir) it.dir = edges[ei].oneway || (Math.random() < 0.5 ? 1 : -1);
    it.lane = clamp(Math.abs(lat), 1.8, edges[ei].w / 2 - 2);
    it.lat = it.lane * it.dir;
    it.v = it.cruise = 6 + Math.random() * 4;   // 13 to 22 mph: slower than the truck, so it can catch them
    placeItem(it);
    it.face = Math.atan2(it.ex * it.dir, it.ey * it.dir);
    it.rider = new THREE.Mesh(kindGeo("rider", (variant + 1) % 6), matSolid);
    it.mesh.add(it.rider, new THREE.Mesh(kindGeo("sledlights"), matGlow));
  }
  it.mesh.position.set(it.x, 0, -it.y);
  it.mesh.rotation.y = -it.face;
  it.mesh.userData.item = it;
  scene.add(lift(it.mesh));
  items.push(it);
  return it;
}

function genEdge(ei) {
  const e = edges[ei];
  const rec = { items: [], lastWanted: performance.now() };
  active.set(ei, rec);
  const rnd = mulberry32(ei * 1013 + genCounter++ * 7777);
  const hw = e.w / 2;
  const homey = e.houses.length / Math.max(1, e.len / 100);   // houses per 100 m
  const res = homey > 2.5 || e.cls === 4;
  const W = {
    drift: 12, bigdrift: 5, hugedrift: 2.5, snowman: 15, present: 15, cane: 8, golden: 1.4, snowmobile: res ? 4 : 8,
    gas: fuel < 35 ? 19.7 : 10.3,   // 25% more cans than the old 15 : 8 (a bit over 1.25x, since the other kinds share the road)
    deer: res ? 1.5 : 7, dog: res ? 6 : 2, kid: res ? 6 : 1,
  };
  // Santa's lane is nothing but gifts
  if (e === portLane) for (const k in W) W[k] = { present: 30, cane: 20, golden: 8, snowman: 8 }[k] || 0;
  if (TER && (e.flags & 1)) return rec;
  const total = Object.values(W).reduce((a, b) => a + b, 0);
  let s = 18 + rnd() * 30, lastHazard = -999;
  while (s < e.len - 16) {
    let r = rnd() * total, kind = "drift";
    for (const k in W) { r -= W[k]; if (r <= 0) { kind = k; break; } }
    if (KINDS[kind].hazard && s - lastHazard < 170) kind = "present";
    if (KINDS[kind].hazard) lastHazard = s;
    // keep the stretch just past home clear at the start of a shift
    if (truck.depart && ei === truck.ei && Math.abs(s - truck.depart.es) < 28) { s += 15; continue; }
    const v = (rnd() * 8) | 0;
    if (kind === "cane") {
      const lat0 = (rnd() * 2 - 1) * (hw - 2);
      for (let k = 0; k < 3; k++) rec.items.push(makeItem("cane", ei, s + k * 0.4, lat0 + (k - 1) * 1.1, v));
    } else if (kind === "snowman") {
      const side = rnd() < 0.5 ? -1 : 1;
      rec.items.push(makeItem(kind, ei, s, side * (hw - 0.6 + rnd() * 1.0), v % 2));
    } else if (KINDS[kind].hazard) {
      const side = rnd() < 0.5 ? -1 : 1;
      const start = side * (hw + (kind === "kid" ? 8 : 6) + rnd() * 3);
      rec.items.push(makeItem(kind, ei, s, start, kind === "deer" ? (rnd() < 0.4 ? 1 : 0) : v, {
        hz: { state: "wait", side, start, t: 0, stopLat: (rnd() * 2 - 1) * (hw - 1.5), stop: kind === "deer" && rnd() < 0.6, dodged: false },
      }));
    } else if (kind in DRIFT_SIZE) {
      // snowbank to snowbank, and now and then out into the side yards and fields
      const base = Math.ceil(hw + 1.2);
      const r2 = rnd();
      const extL = r2 < 0.15 ? 3 + ((rnd() * 7) | 0) : r2 < 0.3 ? 0 : r2 < 0.4 ? 3 + ((rnd() * 7) | 0) : 0;
      const extR = r2 >= 0.15 && r2 < 0.4 ? 3 + ((rnd() * 7) | 0) : 0;
      rec.items.push(makeItem(kind, ei, s, 0, v, { spanL: base + extL, spanR: base + extR }));
    } else {
      rec.items.push(makeItem(kind, ei, s, (rnd() * 2 - 1) * (hw - 0.8), v));
    }
    s += e === portLane ? 9 + rnd() * 6 : 24 + rnd() * 42;
  }
  // a mailbox at the end of every driveway
  for (const hi of e.houses) {
    if (mailboxHit.has(hi)) continue;
    const hs = H[hi * HS + 4], side = H[hi * HS + 5];
    if (hs < 6 || hs > e.len - 6) continue;
    rec.items.push(makeItem("mailbox", ei, hs, -side * (hw + 0.55), hi % 4, { house: hi }));
  }
}
function dropEdge(ei) {
  const rec = active.get(ei);
  for (const it of rec.items) {
    if (it.mesh.parent) scene.remove(it.mesh);
    if (it.plow) {
      dropCaps(it);
      it.mesh.material.dispose();
      const k = plowing.indexOf(it);
      if (k >= 0) plowing.splice(k, 1);
    }
    it.dead = true;
  }
  active.delete(ei);
  items = items.filter((it) => !it.dead);
}
function clearItems() {
  for (const ei of [...active.keys()]) dropEdge(ei);
  items = [];
}

// ============================================================ game state
let state = "loading";
let paused = false;
let score = 0, best = +(store(KEY("best")) || 0);
// the secrets found over all shifts, for the second opening page: Santa's port, and which shacks
let everSanta = store(KEY("santa")) === "1";
const everShacks = new Set((store(KEY("shacks")) || "").split(",").filter(Boolean));
let fuel = 100, elapsed = 0, combo = 0, comboTimer = 0, bestCombo = 0;
let stats = {};
let stallTimer = 0, lowFuelTimer = 0;
const truck = { ei: 0, dir: 1, u: 0, lat: 2, latV: 0, steer: 0, speed: 0, x: 0, y: 0, yaw: 0, tyaw: 0, choice: null, ahead: null, aheadKey: "", free: false, wheel: 0,
  gh: 0, bridge: false, pitch: 0, roll: 0 };   // the ground (or bridge) under it, and how it tips on hills
// put the truck on the ground, or the bridge it's on, tipped to the slope under its wheels
truckGroup.rotation.order = "YXZ";
function placeTruck(dt) {
  const yaw = truck.yaw + truck.steer;
  if (!TER) { truckGroup.position.set(truck.x, 0, -truck.y); truckGroup.rotation.y = -yaw; return; }
  const e = edges[truck.ei], fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw), rx = fy, ry = -fx;
  truck.bridge = !truck.free && !truck.depart && (e.flags & 1) > 0;
  let pitch, roll = 0;
  if (truck.bridge) {
    const s = truck.dir > 0 ? truck.u : e.len - truck.u, a = nodes[e.a], b = nodes[e.b];
    truck.gh = roadH(e, s, truck.x, truck.y);
    pitch = Math.atan(((groundH(b.x, b.y) - groundH(a.x, a.y)) / e.len) * truck.dir);
  } else {
    const g = (f, r) => standH(truck.x + fx * f + rx * r, truck.y + fy * f + ry * r);
    truck.gh = g(0, 0);
    pitch = Math.atan2(g(2.6, 0) - g(-2.6, 0), 5.2);
    roll = Math.atan2(g(0, 1.2) - g(0, -1.2), 2.4);
  }
  const k = dt === undefined ? 1 : Math.min(1, dt * 10);
  truck.pitch = lerp(truck.pitch, pitch, k); truck.roll = lerp(truck.roll, roll, k);
  truckGroup.position.set(truck.x, truck.gh, -truck.y);
  truckGroup.rotation.set(truck.pitch, -yaw, truck.roll);
}
let camYaw = 0, shake = 0;
const popups = [];
let banner = null, warning = null;
let freshMeters = 0, distance = 0, offMeters = 0;
const roadsDriven = new Set();
const breadcrumbs = [];

function resetTruck() {
  const from = STARTS[startAt].drive;
  truck.latV = 0; truck.steer = 0; truck.speed = 0; truck.choice = null; truck.route = null; truck.aheadKey = "";
  truck.free = false; truck.wheel = 0; truck.corner = null;
  // parked, nose to the road, until the player picks a way to go
  truck.x = from.x; truck.y = from.y;
  truck.yaw = truck.tyaw = camYaw = from.yaw;
  const compass = (h) => ["NORTH", "EAST", "SOUTH", "WEST"][((Math.round(h / (Math.PI / 2)) % 4) + 4) % 4];
  const q = from.straight ? { ei: from.edge, s: from.s || 0, lat: 0, h: from.yaw } : nearestRoad(truck.x, truck.y);
  const way = (side) => {
    const h = from.yaw + side * Math.PI / 2;
    return { edge: q.ei, dir: Math.cos(h - q.h) >= 0 ? 1 : -1, side, turn: side * Math.PI / 2, name: side < 0 ? "Left" : side > 0 ? "Right" : "Go", ref: compass(h), node: -2 };
  };
  const list = from.straight ? [way(0)] : [way(-1), way(1)];
  truck.depart = { from, es: q.s, dist: from.straight ? from.gap : Math.abs(q.lat), s: 0, way: null, ahead: { node: -2, list, def: null } };
  const e = edges[q.ei];
  truck.ei = q.ei; truck.dir = list[list.length - 1].dir; truck.route = null;
  truck.u = truck.dir > 0 ? q.s : e.len - q.s;
  truck.lat = 2.2;
  getAhead();
  panelNode = -1;
  placeTruck();
}

function getAhead() {
  const key = truck.ei + ":" + truck.dir + (truck.route ? ":r" + truck.route.length : "");
  if (truck.aheadKey !== key) {
    truck.ahead = truck.route && truck.route.length ? routeAhead(truck.route) : nodeOptions(truck.ei, truck.dir);
    truck.aheadKey = key;
    truck.choice = null;
    panelNode = -1;
  }
  return truck.ahead;
}

// the point L meters further along the planned route
function aheadPoint(L, out) {
  let ei = truck.ei, dir = truck.dir, u = truck.u + L;
  let ahead = getAhead(), first = true;
  for (let hops = 0; hops < 4 && u > edges[ei].len; hops++) {
    u -= edges[ei].len;
    const opt = first ? truck.choice || ahead.def : ahead.def;
    if (opt) { ei = opt.edge; dir = opt.dir; }
    else { dir = -dir; }
    first = false;
    ahead = opt && opt.route && opt.route.length ? routeAhead(opt.route) : nodeOptions(ei, dir);
  }
  return travelAt(ei, dir, Math.min(u, edges[ei].len), out);
}

function startShift(at = startAt) {
  startAt = at;
  store(KEY("start"), String(at));
  store("plowtime-place", P.id);
  SFX.init();
  SFX.stopMusic();
  clearItems();
  clearFans();
  clearBed();
  plowing.length = 0;
  clearWrecks();
  offRoad = portFound = false;
  metHermits.clear(); hermit.home = null;
  bigRig = rigOut = false;
  rigRoadT = rigFrom = 0;
  setPlowSize(1);
  mailboxHit.clear();
  for (const e of edges) e.bins = null;
  resetTrail();
  breadcrumbs.length = 0;
  roadsDriven.clear();
  popups.length = 0;
  score = 0; fuel = 100; elapsed = 0; combo = 0; comboTimer = 0; bestCombo = 0;
  freshMeters = 0; distance = 0; offMeters = 0; stallTimer = 0; lowFuelTimer = 0;
  stats = { drift: 0, bigdrift: 0, hugedrift: 0, snowman: 0, mailbox: 0, present: 0, cane: 0, golden: 0, snowmobile: 0, gas: 0, hazardHit: 0, dodged: 0, wrecked: 0, trees: 0 };
  resetTruck();
  updateChunks(truck.x, truck.y, 999);
  roadsDriven.add(edges[truck.ei].name);
  state = "play";
  paused = false;
  showScreen(null);
  keys.clear(); pointers.clear();
  banner = null;
  SFX.startLoops();
  SFX.jingle(false);
  window.Telemetry?.started(P.id);
}

function endShift() {
  state = "summary";
  SFX.stopLoops();
  panelHide();
  const newBest = score > best;
  if (newBest) { best = score; store(KEY("best"), String(best)); }
  const ranks = [[0, "Driveway Shoveler"], [600, "Snowbank Rookie"], [1500, "Plow Jockey"], [3000, "Road Warrior"], [5000, P.ranks[0]], [8000, P.ranks[1]]];
  let rank = ranks[0][1];
  for (const [min, name] of ranks) if (score >= min) rank = name;
  window.Telemetry?.ended(rank);
  const mi = (m) => (m / 1609.34).toFixed(1) + " MI";
  summaryData = { score, rank, newBest, rows: [
    ["SHIFT LENGTH", `${Math.floor(elapsed / 60)}:${String(Math.floor(elapsed % 60)).padStart(2, "0")}`],
    ["DISTANCE", mi(distance)],
    ["FRESH ROAD", mi(freshMeters)],
    ["OFF ROAD", mi(offMeters)],
    ["ROADS DRIVEN", roadsDriven.size],
    ["BEST COMBO", bestCombo],
    ["CLOSE CALLS", stats.dodged],
    ["BUMPED (OOPS)", stats.hazardHit],
    ["MAILBOXES", stats.mailbox],
    ["SNOWMEN", stats.snowman],
    ["DRIFTS / HUGE", `${stats.drift + stats.bigdrift} / ${stats.hugedrift}`],
    ["PRESENTS", stats.present],
    ["GOLDEN PRESENTS", stats.golden],
    ["CANDY CANES", stats.cane],
    ["SNOWMOBILES", stats.snowmobile],
    ["GAS CANS", stats.gas],
    ["BUILDINGS WRECKED", stats.wrecked],
    ["TREES & POLES DOWN", stats.trees],
  ] };
  summaryShownAt = performance.now();
  summaryPage = 0; routeCanvas = null;
  showScreen("summary");
  SFX.jingle(true);
}

function setBanner(text, secs) { banner = { text, t: secs }; }
function popup(text, x, y, color, big) { popups.push({ text, x, y, z: 3, t: 0, color, big }); }

// ---- what moves there: gifts on the belt, the cranes, the train, searchlights, Santa, elves and the sleigh ----
const portShow = new THREE.Group(), portBeams = [], portFolk = [];
let portFound = false;
const portMove = SANTA && (() => {
  const solid = (f) => { const b = new Builder(), gb = new Builder(), g = new THREE.Group(); f(b, gb); g.add(b.mesh(matSolid)); const m = gb.mesh(matGlow); if (m) g.add(m); return g; };
  const gifts = Array.from({ length: isTouch ? 9 : 15 }, (_, i) => { const m = new THREE.Mesh(kindGeo("present", i % 4), matSolid); m.scale.setScalar(1.9); portShow.add(m); return m; });
  const loads = CRANES.map((x, i) => {
    const g = solid((b) => {
      b.add(T.box, 0, 0, 0, 5.6, 2.6, 3.4, GIFT[i * 2]); b.add(T.box, 0, 0, 0, 5.7, 2.7, 0.6, 0xffd23a); b.add(T.box, 0, 0, 0, 0.6, 2.7, 3.5, 0xffd23a);
      b.add(T.cone, 0, 2, 0, 2, 1.4, 2, 0x30343c);
    });
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1, 0.2), new THREE.MeshBasicMaterial({ color: 0x1a1b1e }));
    portShow.add(g, rope);
    return { g, rope, x, id: portIdAt("crane", x, PIER[1]), h: standH(...portAt(x, PIER[1])) };
  });
  const train = [0xb3202a, 0x1f6b3a, 0xe39b1a, 0x2a5bd8, 0xb3202a].map((c, k) => {
    const g = solid((b, gb) => {
      b.add(T.box, 0, 0.5, 0, 1.3, 0.3, 2.6, 0x22252b); b.add(T.box, 0, 1.1, k ? 0 : 0.7, 1.4, k ? 1 : 1.7, k ? 2.4 : 1.1, c);
      if (k) for (const z of [-0.6, 0.5]) b.add(T.box, 0, 1.9, z, 0.9, 0.8, 0.8, GIFT[(k + (z > 0 ? 2 : 0)) % 6]);
      else { b.add(T.cyl12, 0, 1.1, -0.6, 1, 1.6, 1, 0x22252b, 0, Math.PI / 2); b.add(T.cyl, 0, 1.9, -1, 0.36, 0.9, 0.36, 0xffd23a); gb.add(T.box, 0, 1.2, -1.45, 0.5, 0.5, 0.1, 0xfff2c0); }
    });
    portShow.add(g);
    return g;
  });
  const ELF = [0x1f8a3a, 0xb3202a, 0x2a5bd8];
  const person = (elf, v) => (b) => {
    const coat = elf ? ELF[v % 3] : 0xc8202a, w = elf ? 1 : 1.7;
    for (const e of [-1, 1]) b.add(T.box, e * 0.15 * w, 0.28, 0, 0.2 * w, 0.56, 0.26, elf ? 0xe8e0c8 : 0x1a1b1e);
    b.add(T.box, 0, 0.95, 0, 0.56 * w, 0.8, 0.42 * w, coat); b.add(T.box, 0, 0.85, 0, 0.6 * w, 0.14, 0.46 * w, 0x1a1b1e); b.add(T.box, 0, 0.6, 0, 0.6 * w, 0.12, 0.46 * w, 0xffffff);
    b.add(T.sph1, 0, 1.6, 0, 0.46, 0.46, 0.46, [0xf1c9a5, 0xc98e62, 0x7a4e32][elf ? v % 3 : 0]);
    if (!elf) b.add(T.sph1, 0, 1.46, -0.14, 0.5, 0.5, 0.34, 0xffffff);   // the beard
    b.add(T.cyl, 0, 1.78, 0, 0.5, 0.12, 0.5, 0xffffff); b.add(T.cone, 0, 2.06, 0, 0.44, 0.55, 0.44, coat); b.add(T.sph, 0.06, 2.34, 0, 0.17, 0.17, 0.17, 0xffffff);
    for (const e of [-1, 1]) b.add(T.box, e * 0.09, 1.66, -0.22, 0.06, 0.06, 0.05, 0x111111);
    b.add(T.box, -0.36 * w, 1, -0.1, 0.17, 0.62, 0.2, coat);
    if (elf && v % 2) { b.add(T.box, 0, 1.05, -0.5, 0.6, 0.5, 0.5, GIFT[v % 6]); b.add(T.box, 0, 1.05, -0.5, 0.12, 0.52, 0.52, 0xffd23a); }
  };
  const armGeo = (c) => { const b = new Builder(); b.add(T.box, 0, 0.36, 0, 0.18, 0.72, 0.2, c); b.add(T.sph, 0, 0.78, 0, 0.24, 0.24, 0.24, 0xffffff); return b.geometry(); };
  const folk = (x, y, face, elf, v, s) => {
    const g = solid(person(elf, v)), arm = new THREE.Mesh(armGeo(elf ? ELF[v % 3] : 0xc8202a), matSolid);
    arm.position.set(elf ? 0.34 : 0.55, 1.15, 0);
    g.add(arm); g.scale.setScalar(s); portShow.add(g);
    portFolk.push({ g, arm, hx: x, hy: y, x, y, face, v, elf });
  };
  // Santa waves from the roadside; the elves are all over the place
  const beside = portBeside;
  for (const [v, s, l] of [[-1, 62, -12], [0, 54, -13], [1, 72, -13], [2, 50, 12.5], [3, 88, 12.5], [4, 104, -13], [5, 126, -13], [6, 150, 12.5], [7, 170, -12.5]]) {
    const p = beside(s, l), q = beside(s, 0);
    folk(...p, Math.atan2(q[0] - p[0], q[1] - p[1]), v >= 0, Math.max(0, v), v < 0 ? 1.7 : 1.15);
  }
  for (const [v, x, y, f] of [[8, -1252, 2410, 3.6], [9, -1270, 2407, 3.2], [10, -1198, 2449, 1.5], [11, -1165, 2449, 0.1], [12, -1128, 2450, 0.1], [13, -1222, 2360, 3.1]]) folk(...portAt(x, y), portAng(f), true, v, 1.15);
  for (const [x, y, f, v] of [[-1284, 2334, 2.4, 1], [-1279, 2331, 0.9, 0], [-1282, 2337, 0.4, 1]]) {
    const m = new THREE.Mesh(kindGeo("deer", v), matSolid), [wx, wy] = portAt(x, y);
    m.position.set(wx, standH(wx, wy), -wy); m.rotation.y = -portAng(f); portShow.add(m);
  }
  // the sleigh: a test flight, round and round over the port
  const sleigh = solid((b, gb) => {
    const red = 0xb3202a, gold = 0xffd23a;
    b.add(T.box, 0, 1, 1, 2, 0.9, 3.4, red); b.add(T.box, 0, 1.8, 2.6, 2, 1.4, 0.4, red); b.add(T.box, 0, 1.2, -0.8, 2, 1.2, 0.3, red);
    for (const e of [-1, 1]) {
      b.add(T.box, e * 0.85, 0.15, 0.8, 0.16, 0.16, 4.8, gold); b.add(T.box, e * 0.85, 0.55, -1.5, 0.16, 0.9, 0.16, gold);
      for (const z of [0, 2]) b.add(T.box, e * 0.85, 0.4, z, 0.12, 0.5, 0.12, gold);
      b.add(T.box, e * 0.15, 1.9, -8.4, 0.05, 0.05, 14.5, 0x5a3a1e);
      for (let k = 0; k < 6; k++) gb.add(T.sph, e * 1.05, 1.3, -0.6 + k * 0.6, 0.25, 0.25, 0.25, k % 2 ? gold : 0x8affa0);
    }
    b.add(T.sph1, 0, 2.2, 2, 2, 2, 1.8, 0x6b4a2e); b.add(T.box, -0.5, 3.1, 1.9, 0.7, 0.7, 0.7, GIFT[0]); b.add(T.box, 0.4, 3.1, 1.9, 0.7, 0.7, 0.7, GIFT[1]);
    b.add(T.box, 0, 1.9, 0.2, 0.8, 1, 0.6, 0x1f8a3a); b.add(T.sph1, 0, 2.7, 0.2, 0.55, 0.55, 0.55, 0xf1c9a5); b.add(T.cone, 0, 3.15, 0.2, 0.5, 0.6, 0.5, 0x1f8a3a);   // an elf at the reins
    const deer = kindGeo("deer", 1).attributes;
    const hitch = (dx, dz) => {
      const { position: p, normal: n, color: c } = deer;
      for (let i = 0; i < p.count; i++) { b.p.push(p.getX(i) + dx, p.getY(i) + 0.4, p.getZ(i) + dz); b.n.push(n.getX(i), n.getY(i), n.getZ(i)); b.c.push(c.getX(i), c.getY(i), c.getZ(i)); }
    };
    for (let k = 0; k < 4; k++) for (const e of [-1, 1]) hitch(e * 0.8, -4 - k * 3.2);
    hitch(0, -17); gb.add(T.sph, 0, 2.4, -18.45, 0.6, 0.6, 0.6, 0xff2a20);
  });
  sleigh.scale.setScalar(1.25);
  portShow.add(sleigh);
  scene.add(portShow);
  // two searchlights on the workshop roof, which show for a mile or so
  for (const e of [-1, 1]) {
    const geo = new THREE.CylinderGeometry(11, 0.8, 210, 14, 1, true);
    geo.translate(0, 105, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: e < 0 ? 0xffe6b0 : 0xff9a8a, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const [wx, wy] = portAt(WORKS[0] + e * 12, WORKS[1]);
    m.position.set(wx, 13 + standH(...portAt(...WORKS)), -wy);
    scene.add(m); portBeams.push(m);
  }
  const [tx, ty] = portAt(...TREE), [bx, by] = portAt(BELT.x, 2381);
  return { gifts, loads, train, sleigh, tree: [tx, ty], treeH: standH(tx, ty), beltH: standH(bx, by) };
})();
// Anyone standing in the truck's way jumps off to one side and stays there until it has gone by.
// f is who (it remembers which side), x, y where they would like to stand. Moves f, and says if they jumped.
function standClear(f, x, y, dt) {
  const s = Math.sin(truck.yaw), c = Math.cos(truck.yaw), local = (px, py) => [(px - truck.x) * s + (py - truck.y) * c, (px - truck.x) * c - (py - truck.y) * s];
  const [F, l] = local(x, y), shy = F > -9 && F < 20 && Math.abs(l) < 6.5;
  if (shy) {
    if (!f.side) f.side = local(f.x, f.y)[1] < 0 ? -1 : 1;
    const push = f.side * 6.5 - l;
    x += c * push; y -= s * push;
  } else f.side = 0;
  const k = Math.min(1, dt * (shy ? 12 : 2));
  f.x = lerp(f.x, x, k); f.y = lerp(f.y, y, k);
  return shy;
}
function updatePort(dt, t) {
  if (!SANTA) return;
  const { tree, treeH, beltH } = portMove;
  const d = Math.hypot(truck.x - tree[0], truck.y - tree[1]), standing = !wrecked.has(portIdAt("workshop", ...WORKS));
  portBeams.forEach((m, i) => { m.visible = d < 1700 && standing; m.rotation.set(0.5 * Math.sin(t * 0.33 + i * 2.2), 0, 0.5 * Math.cos(t * 0.27 + i * 1.7)); });
  portShow.visible = d < 560;
  if (!portShow.visible) return;
  const { gifts, loads, train, sleigh } = portMove, len = BELT.y1 - BELT.y0, running = !wrecked.has(portIdAt("belt", BELT.x, 2381));
  gifts.forEach((m, i) => {
    const v = ((t * 0.045 + i / gifts.length) % 1) * (len + 7), over = Math.max(0, v - len);   // the last bit is down the chute
    m.visible = running;
    const [gx, gy] = portAt(BELT.x, BELT.y0 + v);
    m.position.set(gx, beltH + BELT.z - over * 1.7, -gy);
    m.rotation.y = i;
  });
  loads.forEach((c, i) => {
    // pick up from the pier, swing it over, lower it onto the ship, and back
    const u = (t / 16 + i * 0.5) % 1, k = clamp(u < 0.5 ? (u - 0.12) / 0.26 : 1 - (u - 0.62) / 0.26, 0, 1), s = k * k * (3 - 2 * k);
    const low = Math.max(1 - Math.abs(u - 0.06) / 0.06, 1 - Math.abs(u - 0.5) / 0.1, 0), z = 17 - low * (s > 0.5 ? 1.2 : 14.5);
    c.g.visible = c.rope.visible = !wrecked.has(c.id);
    const [cx, cy] = portAt(c.x, PIER[1] + s * 20);
    c.g.position.set(cx, c.h + z, -cy);
    c.rope.position.set(cx, c.h + (z + 20) / 2, c.g.position.z);
    c.rope.scale.y = 20 - z;
  });
  train.forEach((g, k) => { const a = t * 0.28 - k * 0.27; g.position.set(tree[0] + Math.cos(a) * 11.5, treeH + 0.05, -tree[1] + Math.sin(a) * 11.5); g.rotation.y = Math.PI - a; });
  for (const f of portFolk) {
    // nobody gets hurt. On the lane the snowbank is between them and the truck, so they stay put and wave
    const ox = f.x, oy = f.y;
    if (offRoad || truck.free) standClear(f, f.hx, f.hy, dt);
    else { f.side = 0; f.x = lerp(f.x, f.hx, Math.min(1, dt * 2)); f.y = lerp(f.y, f.hy, Math.min(1, dt * 2)); }
    const moved = Math.hypot(f.x - ox, f.y - oy) > 0.02, busy = f.elf && f.v % 2;
    f.g.position.set(f.x, standH(f.x, f.y) + Math.abs(Math.sin(t * (moved ? 13 : 5) + f.v)) * (moved ? 0.6 : f.elf ? 0.22 : 0.06), -f.y);
    f.g.rotation.y = -f.face;
    f.arm.rotation.z = busy ? -2.6 : -0.35 + Math.sin(t * 7 + f.v) * 0.4;   // carrying something, or waving
  }
  // round and round an oval over the port, turned with it
  const a = t * 0.17, [sx, sy] = portAt(-1215 + Math.cos(a) * 125, 2395 - Math.sin(a) * 95), vx = -Math.sin(a) * 125, vy = -Math.cos(a) * 95;
  sleigh.position.set(sx, treeH + 33 + Math.sin(t * 0.5) * 3, -sy);
  sleigh.rotation.y = -Math.atan2(PORT_C * vx - PORT_S * vy, PORT_S * vx + PORT_C * vy);
  // found it! A full tank and a bonus, once a shift
  if (!portFound && state === "play" && !truck.free && truck.ei === portLane.i && !waiting()) {
    portFound = true;
    if (!everSanta) { everSanta = true; store(KEY("santa"), "1"); }
    score += 250; fuel = 100;
    popup("+250", truck.x, truck.y, "#ffd23a", true);
    setBanner("HO HO HO! Santa's secret port! Full tank, +250", 5);
    SFX.fx("golden");
    if (!SFX.santa()) SFX.jingle(true);   // the choir and Santa's ho-ho-ho, or Jingle Bells if they didn't load
    burstAt(truck.x, truck.y, 60, 6);
  }
}

// ---- whoever lives in the forest shack comes out to wave at the plow ----
const hermit = (() => {
  const b = new Builder(), a = new Builder(), coat = 0xb03028, dark = 0x2a1c1c, hat = 0x6b4a2e;
  for (const e of [-1, 1]) { b.add(T.box, e * 0.16, 0.42, 0, 0.23, 0.84, 0.28, 0x2f3f5c); b.add(T.box, e * 0.16, 0.08, -0.06, 0.25, 0.16, 0.42, 0x3a2a1e); }
  b.add(T.box, 0, 1.16, 0, 0.64, 0.74, 0.4, coat);
  for (const y of [0.95, 1.2, 1.42]) b.add(T.box, 0, y, 0, 0.66, 0.07, 0.42, dark);   // plaid
  for (const x of [-0.18, 0.18]) b.add(T.box, x, 1.16, 0, 0.07, 0.74, 0.42, dark);
  b.add(T.box, -0.42, 1.14, -0.04, 0.18, 0.7, 0.22, coat);
  b.add(T.sph1, 0, 1.74, 0, 0.44, 0.46, 0.44, 0xe0ad86);
  b.add(T.box, 0, 1.6, -0.17, 0.34, 0.26, 0.16, 0x8c8478);   // beard
  for (const e of [-1, 1]) { b.add(T.box, e * 0.09, 1.79, -0.22, 0.06, 0.06, 0.04, 0x111111); b.add(T.box, e * 0.24, 1.74, 0, 0.1, 0.34, 0.26, hat); }
  b.add(T.box, 0, 1.97, 0, 0.5, 0.2, 0.5, hat); b.add(T.box, 0, 1.96, -0.26, 0.4, 0.16, 0.08, 0x9a7a52);
  a.add(T.box, 0, 0.34, 0, 0.18, 0.68, 0.2, coat); a.add(T.box, 0, 0.74, 0, 0.2, 0.2, 0.2, 0x3a2a1e);
  const g = new THREE.Group(), arm = new THREE.Mesh(a.geometry(), matSolid);
  arm.position.set(0.4, 1.4, 0);
  g.add(new THREE.Mesh(b.geometry(), matSolid), arm);
  g.scale.setScalar(1.2);
  g.visible = false;
  scene.add(lift(g));
  return { g, arm, home: null, out: 0, x: 0, y: 0, side: 0 };
})();
// Churches: the bells fade in as the plow comes up to one and out as it goes by
function updateChurches() {
  let near = Infinity;
  for (const c of CHURCHES) near = Math.min(near, Math.hypot(c.x - truck.x, c.y - truck.y));
  SFX.church(near);
}
const metHermits = new Set();   // shacks found this shift
function updateHermit(dt, t) {
  const far = (h) => Math.hypot(h.x - truck.x, h.y - truck.y), m = hermit;
  if (!m.home || (m.out <= 0 && far(m.home) > 60)) {
    m.home = null; m.out = 0;
    for (const h of shackCache.values()) if (h && far(h) < 60 && (!m.home || far(h) < far(m.home))) m.home = h;
  }
  const h = m.home;
  if (!h) { m.g.visible = false; return; }
  const d = far(h), down = wrecked.has(h.id), near = d < 85 && state === "play";
  const c = Math.cos(h.face), s = Math.sin(h.face), at = (lx, lz) => [h.x + lx * c - lz * s, h.y - lx * s - lz * c];
  const side = (h.bx - h.x) * c - (h.by - h.y) * s > 0 ? -1 : 1;   // stand on the side away from the barrel
  m.out = clamp(m.out + (near ? dt : -dt) / 1.6, 0, 1);
  if (down) m.out = 1;   // no shack to go back to
  const door = at(-1, -1.9), spot = at(side * 1.3, -4.4);
  const gx = lerp(door[0], spot[0], m.out), gy = lerp(door[1], spot[1], m.out);
  if (!m.g.visible) { m.x = gx; m.y = gy; m.side = 0; }
  const ox = m.x, oy = m.y, shy = standClear(m, gx, gy, dt);   // out of the plow's way, like everybody else
  const walking = Math.hypot(m.x - ox, m.y - oy) > 0.004;
  m.g.visible = m.out > 0 && d < 260;
  m.g.position.set(m.x, walking ? Math.abs(Math.sin(t * 11)) * (shy ? 0.5 : 0.12) : 0, -m.y);
  m.g.rotation.y = near ? -Math.atan2(truck.x - m.x, truck.y - m.y) : -h.face - Math.PI;   // watch the truck; then home
  m.arm.rotation.z = near && (m.out > 0.5 || shy) ? -0.3 + Math.sin(t * 8) * 0.45 : -2.9;
  if (m.out >= 1 && near && !down && !metHermits.has(h.id)) {
    metHermits.add(h.id);
    if (!everShacks.has(h.id)) { everShacks.add(h.id); store(KEY("shacks"), [...everShacks].join(",")); }
    popup("HOWDY!", m.x, m.y, "#ffe9b0", false);
    SFX.fx("hey");
    // they fill the plow's tank from the can by the woodpile, once a shift at each hut
    fuel = 100;
    popup("FULL TANK", truck.x, truck.y, "#ff8a3a", true);
    setBanner("Howdy! They filled your tank from the can by the woodpile", 4);
    SFX.fx("gas");
  }
}

// ============================================================ intersection panel
// Big street-sign buttons, drawn in the pixel font on small canvases and scaled up like the game
const panel = document.getElementById("turn-panel");
const panelOpts = document.getElementById("turn-options");
let panelNode = -1, panelShown = false, panelRemaining = 0;
function pxCss(c, px = HPX) {
  c.style.width = c.width * px + "px";
  c.style.height = c.height * px + "px";
}
function signCanvas(o, idx, chosen, auto) {
  const name = cleanText(abbr(o.name));
  const subs = [];
  if (o.ref) subs.push(o.ref);
  if (!isTouch) subs.push(`PRESS ${idx + 1}`);
  if (auto && !chosen) subs.push("AUTO");
  const sub = subs.join("  ");
  const tw = Math.max(textWidth(name), sub ? textWidth(sub) : 0);
  const w = 4 + 11 + 4 + tw + 5, h = 25;
  const c = o.canvas || document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  const bg = chosen ? "#f2b51c" : "#136b35";
  pxBox(g, 1, 1, w - 2, h - 2, bg, "#ffffff", "#0b2e17");
  pxArrow(g, 4, 7, o.turn, chosen ? "#1b1400" : "#ffffff");
  pxText(g, name, 19, sub ? 5 : 9, chosen ? "#1b1400" : "#ffffff", { shadow: chosen ? false : "#0b3d1d" });
  if (sub) pxText(g, sub, 19, 14, chosen ? "#5a4200" : "#bfe8c8", { shadow: false });
  pxCss(c, PIX);   // full size to tap, even where the labels are smaller
  return c;
}
function panelShow(ahead) {
  if (panelNode !== ahead.node) {
    panelNode = ahead.node;
    panelOpts.innerHTML = "";
    ahead.list.forEach((o, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "turn-btn";
      b.setAttribute("aria-label", truck.depart ? (o.side ? `Turn ${o.name} to begin` : "Go") : `Turn onto ${o.name}`);
      o.canvas = null;
      o.drawn = "";
      o.canvas = signCanvas(o, idx, false, false);
      b.append(o.canvas);
      b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); choose(o); });
      b.addEventListener("click", (ev) => ev.preventDefault());
      o.btn = b;
      panelOpts.append(b);
    });
    SFX.fx("chime");
  }
  ahead.list.forEach((o, idx) => {
    const chosen = truck.choice === o, auto = !truck.choice && ahead.def === o;
    const key = `${chosen}${auto}${PIX}`;
    if (o.drawn !== key) { signCanvas(o, idx, chosen, auto); o.drawn = key; }
  });
  if (!panelShown) { panel.hidden = false; panelShown = true; }
}
function panelHide() {
  if (panelShown) { panel.hidden = true; panelShown = false; }
}
function choose(o) {
  if (state !== "play" || paused) return;
  if (truck.depart) { pickWay(o); return; }
  const ahead = getAhead();
  if (!ahead.list.includes(o)) return;
  if (edges[truck.ei].len - truck.u < Math.max(6, CORNER_R + 1)) return;   // too late to change (the truck is already into the corner)
  truck.choice = o;
  SFX.fx("click");
  panelShow(ahead);
}

// ============================================================ input
const keys = new Set();
const pointers = new Map();
const padL = document.querySelector(".pad.left"), padR = document.querySelector(".pad.right");
function steerInput() {
  let s = 0;
  if (keys.has("ArrowLeft") || keys.has("KeyA")) s -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) s += 1;
  for (const v of pointers.values()) s += v;
  s = clamp(s, -1, 1);
  if (padL.classList.contains("on") !== s < 0 || padR.classList.contains("on") !== s > 0) {
    padL.classList.toggle("on", s < 0);
    padR.classList.toggle("on", s > 0);
    if (isTouch) drawPads();
  }
  return s;
}
canvas.addEventListener("pointerdown", (e) => {
  if (state !== "play" || paused) return;
  if (waiting()) { const l = truck.depart.ahead.list; pickWay(l[e.clientX < innerWidth / 2 ? 0 : l.length - 1]); return; }
  pointers.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1);
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
canvas.addEventListener("pointermove", (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1);
});
const pointerEnd = (e) => pointers.delete(e.pointerId);
canvas.addEventListener("pointerup", pointerEnd);
canvas.addEventListener("pointercancel", pointerEnd);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

addEventListener("keydown", (e) => {
  // test cheats, on a computer only (not phones or tablets): Alt+F fills the tank, Alt+B makes the truck a big rig
  if (e.altKey && !isTouch && (e.code === "KeyF" || e.code === "KeyB")) {
    e.preventDefault();   // and keep the browser's own Alt+F menu shut
    if (e.repeat || state !== "play" || paused) return;
    if (e.code === "KeyF") { fuel = 100; setBanner("CHEAT: Full tank", 2); SFX.fx("gas"); }
    else if (!bigRig) earnBigRig();
    return;
  }
  if (e.repeat && !e.code.startsWith("Arrow")) return;
  keys.add(e.code);
  if (e.code === "Space" || e.code === "Enter") {
    e.preventDefault();
    screenTap();
  } else if (e.code === "KeyP") togglePause();
  else if (e.code === "KeyM") toggleSound();
  else if (e.code === "KeyH") blowHorn();
  else if (state === "pick" && (e.code === "Escape" || e.code === "Backspace")) pickItem(pickList().find((it) => it.back));
  else if (state === "pick") { const n = e.key === "0" ? 10 : parseInt(e.key, 10), l = pickList(); if (n >= 1 && n <= l.length) pickItem(l[n - 1]); }
  else if (state === "play" && !paused && waiting() && !e.repeat && /^(Arrow(Left|Right)|Key[AD])$/.test(e.code)) {
    const l = truck.depart.ahead.list;
    pickWay(l[/Left|A$/.test(e.code) ? 0 : l.length - 1]);
  } else if (state === "play" && !paused) {
    const ahead = truck.depart ? truck.depart.ahead : truck.ahead;
    if (panelShown && ahead) {
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= ahead.list.length) choose(ahead.list[n - 1]);
      if ((!truck.depart || ahead.list.length === 1) && (e.code === "ArrowUp" || e.code === "KeyW")) {
        let bestO = null;
        for (const o of ahead.list) if (!bestO || Math.abs(o.turn) < Math.abs(bestO.turn)) bestO = o;
        if (bestO) choose(bestO);
      }
    }
  }
  if (e.code.startsWith("Arrow")) e.preventDefault();
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); pointers.clear(); if (state === "play") pause(true); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "play") pause(true);
});

const screens = { title: document.getElementById("title"), summary: document.getElementById("summary"), paused: document.getElementById("paused"), pick: document.getElementById("pick"), loading: document.getElementById("loading") };
function showScreen(name) {
  root.classList.toggle("summary", name === "summary" || name === "pick");
  for (const k in screens) screens[k].hidden = k !== name;
  document.getElementById("steer-pads").classList.toggle("off", name !== null);
  document.getElementById("horn-btn").classList.toggle("off", name !== null);
}
// Where to start: a state, then a county (where the state has more than one), then a town, then a place
// in it (where the town has more than one). A step with only one choice is skipped. Road signs to tap, or
// press 1, 2, 3... The last one used is lit, and Space picks it. A start in another town reloads the page
// with that town's map, and opens on this page again with the start lit, so one more tap starts the shift.
let pickMode = "state", pickState = P.state, pickCounty = P.county, pickTown = P.id;
let pickFirst = "state";   // the first step of choosing where to go, after the truck and its color
const savedStart = (p) => (p.id === P.id ? startAt : clamp(+(store(p.id === "hamlin" ? "plowtime-start" : `plowtime-${p.id}-start`) || 0) | 0, 0, p.starts.length - 1));
const countiesOf = (st) => [...new Set(PLACES.places.filter((p) => p.state === st).map((p) => p.county))];
const townsOf = (st, co) => PLACES.places.filter((p) => p.state === st && (!co || p.county === co)).sort((a, b) => a.town.localeCompare(b.town));
const countyName = (co) => `${co} County`;
const townsLine = (ts, alt) => { const t = ts.map((p) => p.town).join(", "); return textWidth(t) <= 150 ? t : alt || `${ts.length} TOWNS`; };
// the way back up from each step, skipping the steps that have only one choice
function pickBack(mode) {
  if (mode === "start" && townsOf(pickState, pickCounty).length > 1) return { name: "Other towns", sub: "BACK TO THE TOWNS", back: "town" };
  if (mode !== "county" && mode !== "state" && countiesOf(pickState).length > 1) return { name: "Other counties", sub: `BACK TO ${PLACES.states.find((s) => s.id === pickState).name}`, back: "county" };
  if (mode !== "state" && PLACES.states.length > 1) return { name: "Other states", sub: "BACK TO THE MAP OF STATES", back: "state" };
  return null;
}
function pickList() {
  const here = pickState === P.state, list = [];
  if (pickMode === "truck") {
    for (const t of TRUCK_TYPES) list.push({ name: t.name, sub: t.sub, truck: t, on: t === TT });
    return list;
  }
  if (pickMode === "color") {
    for (const c of TRUCK_COLORS) list.push({ name: c.name, sub: `${TT.name}, ${c.name}`, color: c, swatch: c.hex, on: c === TC });
    list.push({ name: "Other trucks", sub: "BACK TO THE TRUCKS", back: "truck", on: false });
    return list;
  }
  if (pickMode === "state") {
    for (const s of PLACES.states) {
      const cs = countiesOf(s.id), ts = townsOf(s.id);
      list.push({ name: s.name, sub: townsLine(ts, cs.length > 1 ? `${cs.length} COUNTIES, ${ts.length} TOWNS` : `${countyName(cs[0])}, ${ts.length} TOWNS`), state: s.id, on: s.id === pickState });
    }
  } else if (pickMode === "county") {
    const cs = countiesOf(pickState);
    for (const c of cs) list.push({ name: countyName(c), sub: townsLine(townsOf(pickState, c)), county: c, on: c === (here ? P.county : cs[0]) });
  } else if (pickMode === "town") {
    const ts = townsOf(pickState, pickCounty), lit = ts.find((p) => p.id === P.id) || ts[0];
    for (const p of ts) list.push({ name: p.town, sub: p.blurb || (p.starts.length > 1 ? `${p.starts.length} PLACES TO START` : p.starts[0].sub), town: p, on: p === lit });
  } else {
    const p = PLACES.places.find((q) => q.id === pickTown);
    p.starts.forEach((s, i) => list.push({ name: s.name, sub: s.sub, place: p, i, on: i === savedStart(p) }));
  }
  // the way back to the truck and its color
  if (pickMode === pickFirst || pickMode === "state") list.push({ name: "Your truck", sub: `${TT.name}, ${TC.name}`, back: "color", garage: true, swatch: TC.hex, on: false });
  const back = pickBack(pickMode);
  if (back) list.push({ ...back, on: false });
  return list;
}
function setTruck(t, c) {
  TT = t; TC = c;
  store("plowtime-truck", t.id);
  store("plowtime-truck-color", c.id);
  buildTruck();
}
// the picker card and its buttons: the buttons stay full size to tap where they fit, and shrink a little
// on a short phone screen so a long list still fits under the heading; the card grows to hold them
const PICK_HEAD = 36, PICK_GAP = 6;   // heading, in HUD pixels; gap between buttons, in CSS pixels
function pickLayout(list) {
  const n = list.length, w = Math.max(...list.map((s) => Math.max(textWidth(s.name), textWidth(s.sub)) + (s.swatch !== undefined ? 18 : 0))) + 34;   // a button's width
  const cols = n > 5 ? 2 : 1, rows = Math.ceil(n / cols);   // a long list in two columns
  const room = Hh - 8 * HPX - PICK_HEAD * HPX - 8, wide = W - 16 * HPX - 16;
  const bp = Math.max(1, Math.min(PIX, (room - (rows - 1) * PICK_GAP) / (rows * 27), (wide - (cols - 1) * PICK_GAP) / (cols * w)));
  const h = Math.min(lh - 8, Math.ceil(PICK_HEAD + (rows * 27 * bp + (rows - 1) * PICK_GAP + 8) / HPX));
  return { bp, w, h, cols, cardW: Math.min(lw - 8, Math.max(250, Math.ceil((cols * w * bp + (cols - 1) * PICK_GAP) / HPX) + 12)), top: Math.round((lh - h) / 2) * HPX + PICK_HEAD * HPX };
}
function drawPickButtons() {
  const box = document.getElementById("pick-options"), list = pickList(), L = pickLayout(list), w = L.w;
  box.style.top = L.top + "px";
  box.style.gridTemplateColumns = `repeat(${L.cols}, auto)`;
  while (box.children.length > list.length) box.lastChild.remove();
  while (box.children.length < list.length) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "turn-btn";
    btn.append(document.createElement("canvas"));
    btn.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); pickItem(pickList()[[...box.children].indexOf(btn)]); });
    btn.addEventListener("click", (e) => { if (e.detail === 0) pickItem(pickList()[[...box.children].indexOf(btn)]); });   // keyboard and screen readers
    box.append(btn);
  }
  list.forEach((st, i) => {
    const btn = box.children[i], c = btn.firstChild, on = st.on;
    btn.setAttribute("aria-label", st.garage ? `Your truck: ${st.sub.toLowerCase()}. Go back and change it` : st.back ? st.name : st.truck ? `Drive the ${st.name}: ${st.sub.toLowerCase()}`
      : st.color ? `Paint it ${st.name.toLowerCase()}` : st.state ? `Plow in ${st.name}` : st.county ? `Towns in ${st.name}` : st.town ? `Plow in ${st.name}` : `Start at ${st.name}`);
    c.width = w; c.height = 27;
    const g = c.getContext("2d");
    pxBox(g, 1, 1, w - 2, 25, on ? "#f2b51c" : st.back ? "#27406e" : st.garage ? "#8a4514" : "#136b35", "#ffffff", st.back ? "#0e1a33" : st.garage ? "#3a1a05" : "#0b2e17");
    pxText(g, String((i + 1) % 10), 7, 7, on ? "#1b1400" : "#ffffff", { scale: 2, shadow: false });
    if (st.swatch !== undefined) pxBox(g, w - 20, 6, 14, 14, "#" + st.swatch.toString(16).padStart(6, "0"), "#ffffff", "#1b1b26");
    pxText(g, st.name, 26, 6, on ? "#1b1400" : "#ffffff", { shadow: on ? false : "#0b3d1d" });
    pxText(g, st.sub, 26, 15, on ? "#5a4200" : "#bfe8c8", { shadow: false });
    pxCss(c, L.bp);   // full size to tap, where there's room
  });
}
// First the truck, then its color, then where: "state" from the top, "start" this town's choices (its starts,
// or the towns around it where it has one)
function showPick(mode = "start") {
  state = "pick";
  pickState = P.state; pickCounty = P.county; pickTown = P.id;
  if (mode === "state") pickFirst = "state";
  else pickFirst = P.starts.length > 1 ? "start" : townsOf(P.state, P.county).length > 1 ? "town" : countiesOf(P.state).length > 1 ? "county" : "state";
  pickMode = "truck";
  drawPickButtons();
  showScreen("pick");
}
// down a step, skipping any with only one choice
function pickInto(mode) {
  if (mode === "county") {
    const cs = countiesOf(pickState);
    if (cs.length > 1) { pickMode = "county"; drawPickButtons(); return; }
    pickCounty = cs[0]; mode = "town";
  }
  if (mode === "town") {
    const ts = townsOf(pickState, pickCounty);
    if (ts.length > 1) { pickMode = "town"; drawPickButtons(); return; }
    pickTown = ts[0].id;
  }
  const p = PLACES.places.find((q) => q.id === pickTown);
  if (p.starts.length > 1) { pickMode = "start"; drawPickButtons(); return; }
  pickItem({ place: p, i: 0 });
}
function pickItem(it) {
  if (state !== "pick" || !it) return;
  SFX.init();
  if (it.back) { pickMode = it.back; drawPickButtons(); }
  else if (it.truck) { setTruck(it.truck, TC); pickMode = "color"; drawPickButtons(); }
  else if (it.color) { setTruck(TT, it.color); pickMode = pickFirst; drawPickButtons(); }
  else if (it.state) { pickState = it.state; pickInto("county"); }
  else if (it.county) { pickCounty = it.county; pickInto("town"); }
  else if (it.town) { pickTown = it.town.id; pickInto("start"); }
  else if (it.place.id === P.id) startShift(it.i);
  else {
    // another town: its own map, so load the page again for it
    store("plowtime-place", it.place.id);
    store(it.place.id === "hamlin" ? "plowtime-start" : `plowtime-${it.place.id}-start`, String(it.i));
    try { sessionStorage.setItem("plowtime-goto", "start"); } catch (e) { /* no matter */ }
    const q = location.search.replace(/^\?/, "").split("&").filter((s) => s && !/^place=/.test(s));
    location.search = "?" + ["place=" + it.place.id, ...q].join("&");
  }
}
let summaryShownAt = 0, summaryPage = 0, routeCanvas = null, titlePage = 0;   // title page 1: the secrets to find   // page 0: route map, page 1: the numbers
function screenTap() {
  SFX.init();
  if (state === "title") { if (titlePage === 0) titlePage = 1; else showPick("state"); }
  else if (state === "pick") pickItem(pickList().find((it) => it.on) || pickList()[0]);
  else if (state === "summary" && performance.now() - summaryShownAt > 1200) {
    if (summaryPage === 0) { summaryPage = 1; summaryShownAt = performance.now() - 700; }
    else showPick();
  }
  else if (state === "play" && paused) pause(false);
}
for (const k of ["title", "summary", "paused"]) {
  screens[k].addEventListener("pointerup", (e) => { e.preventDefault(); screenTap(); });
}
function pause(on) {
  if (state !== "play") return;
  paused = on;
  pointers.clear();
  showScreen(on ? "paused" : null);
  drawButtons();
  if (on) { SFX.drive(0, 0); SFX.church(Infinity); }
  SFX.rigHush(on);
}
function togglePause() {
  if (state === "play") pause(!paused);
}
function toggleSound() {
  SFX.init();
  SFX.setMuted(!SFX.muted);
  drawButtons();
  store("plowtime-muted", SFX.muted ? "1" : "0");
}
if (store("plowtime-muted") === "1") SFX.setMuted(true);
// any tap or key lets the sound play, even where the game didn't ask for it (after switching towns, a shift
// starts before the player has touched the new page). Phone browsers only count a touch as permission when
// the finger lifts (pointerup, touchend, click), not when it lands, so listen for those too
const unlockSound = () => SFX.init();
for (const ev of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(ev, unlockSound, true);
// coming back to the page (after a call, or switching apps) the browser may have paused the sound
document.addEventListener("visibilitychange", () => { if (!document.hidden) SFX.init(); });
document.getElementById("top-buttons").addEventListener("pointerdown", (e) => e.stopPropagation());
document.getElementById("top-buttons").addEventListener("click", (e) => {
  const btn = e.target.closest && e.target.closest("button");
  const act = btn && btn.dataset.act;
  if (act === "pause") togglePause();
  if (act === "sound") toggleSound();
});

// ============================================================ HUD and screens (pixel art, like SkyRaider)
// The 3D view is drawn at vw x vh pixels, PIX screen pixels each. The HUD canvas is lw x lh pixels, HPX screen
// pixels each: the same grid as the view, except finer on phones.
const hud = document.getElementById("hud");
const hg = hud.getContext("2d");
let W = 0, Hh = 0, lw = 320, lh = 200, vw = 320, vh = 200, inset = { t: 0, r: 0, b: 0, l: 0 };
function measureInsets() {
  const p = document.createElement("div");
  p.style.cssText = "position:fixed;top:0;left:0;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.append(p);
  const cs = getComputedStyle(p);
  inset = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  p.remove();
}

// pixel-art labels for the Pause / Sound buttons and the steering pads
function labelCanvas(c, text) {
  c.width = textWidth(text) + 10; c.height = 13;
  const g = c.getContext("2d");
  pxBox(g, 1, 1, c.width - 2, c.height - 2, "rgba(14,22,48,0.85)", "#cfd8ee", "#1b1b26");
  pxText(g, text, 5, 3, "#ffffff", { shadow: false });
  pxCss(c);
}
const btnCanvases = {};
for (const b of document.querySelectorAll("#top-buttons button")) {
  const c = document.createElement("canvas");
  b.textContent = "";
  b.append(c);
  btnCanvases[b.dataset.act] = c;
}
function drawButtons() {
  labelCanvas(btnCanvases.pause, paused ? "RESUME" : "PAUSE");
  labelCanvas(btnCanvases.sound, SFX.muted ? "SOUND OFF" : "SOUND ON");
}
const padCanvases = [...document.querySelectorAll("#steer-pads .pad")].map((p) => {
  p.textContent = "";
  const c = document.createElement("canvas");
  p.append(c);
  return c;
});
function drawPads() {
  padCanvases.forEach((c, i) => {
    const on = c.parentElement.classList.contains("on");
    c.width = c.height = 24;
    const g = c.getContext("2d");
    pxBox(g, 1, 1, 22, 22, on ? "rgba(242,181,28,0.75)" : "rgba(14,22,48,0.45)", "#cfd8ee", null);
    pxArrow(g, 7, 7, i === 0 ? -Math.PI / 2 : Math.PI / 2, "#ffffff");
    pxCss(c, PIX);   // thumb-sized, like the HORN button
  });
}

function resize() {
  W = innerWidth; Hh = innerHeight;
  // about 200-260 lines of pixels, at a whole number of screen pixels each, and at least 340 wide
  PIX = Math.max(2, Math.min(Math.round(Hh / 250), Math.floor(W / 340)));
  vw = Math.ceil(W / PIX); vh = Math.ceil(Hh / PIX);
  // a phone (a touch screen no more than 500 across its short side): the HUD at about 0.72 of the view's pixels
  const dpr = window.devicePixelRatio || 1;
  HPX = isTouch && Math.min(W, Hh) <= 500 ? Math.min(PIX, Math.max(2, Math.round(PIX * dpr * 0.72)) / dpr) : PIX;
  lw = Math.ceil(W / HPX); lh = Math.ceil(Hh / HPX);
  renderer.setPixelRatio(1);
  renderer.setSize(vw, vh, false);
  rt.setSize(vw, vh);
  postMat.uniforms.uRes.value.set(vw, vh);
  camera.aspect = W / Hh;
  camera.fov = W / Hh < 1.2 ? 72 : 60;
  camera.updateProjectionMatrix();
  hud.width = lw; hud.height = lh;
  hud.style.width = lw * HPX + "px"; hud.style.height = lh * HPX + "px";
  hg.imageSmoothingEnabled = false;
  lightUniforms.uScale.value = vh / (2 * Math.tan((camera.fov * Math.PI) / 360));
  measureInsets();
  drawPickButtons();
  drawButtons(); drawPads();
  // the turn signs sit just under the street-name sign and the "intersection ahead" line.
  // On phones everything hugs the top edge: the signs take the street sign's place, and Pause / Sound go in the corner
  const tb = document.getElementById("top-buttons").style;
  tb.top = phone() ? 2 * HPX + inset.t + "px" : "";
  tb.right = phone() ? 2 * HPX + inset.r + "px" : "";
  panel.style.top = (HUD_M() + Math.ceil(inset.t / HPX) + (phone() ? 11 : 38)) * HPX + "px";
  panelNode = -1;
  if (panelShown && truck.ahead) panelShow(truck.depart ? truck.depart.ahead : truck.ahead);
}
addEventListener("resize", resize);
addEventListener("orientationchange", () => setTimeout(resize, 200));

const projV = new THREE.Vector3();
const C_INK = "#1b1b26", C_PANEL = "rgba(14,22,48,0.82)", C_EDGE = "#cfd8ee", C_GOLD = "#f2d16b", C_ICE = "#9fe0ff";
let blink = 0;
const phone = () => HPX < PIX;           // the small-label phone layout
const HUD_M = () => (phone() ? 2 : 4);   // margin from the screen edge, in HUD pixels
let signName = "", signAge = 0;
const SIGN_HOLD = 4;   // seconds the street sign stays up on phones before it fades (over one more second)
function drawHud(dt) {
  placeTip();
  const g = hg;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, lw, lh);
  if (state === "loading") return;
  blink += dt;
  const M = HUD_M(), ph = phone();
  const L = M + Math.ceil(inset.l / HPX), R = lw - M - Math.ceil(inset.r / HPX), T0 = M + Math.ceil(inset.t / HPX), B = lh - M - Math.ceil(inset.b / HPX);

  if (state === "play" || state === "stall" || (state === "summary" && false)) {
    // score and combo
    // on phones the score is one short line, and the lines under it move up
    const sw = ph ? textWidth("SCORE ") + Math.max(textWidth("0000"), textWidth(score.toLocaleString())) + 10 : Math.max(66, textWidth(score.toLocaleString(), 2) + 10);
    const lineY = ph ? T0 + 16 : T0 + 32;
    if (ph) {
      pxBox(g, L, T0, sw, 13, C_PANEL, C_EDGE, C_INK);
      pxText(g, "SCORE", L + 5, T0 + 3, "#9fb4e0", { shadow: false });
      pxText(g, score.toLocaleString(), L + 5 + textWidth("SCORE "), T0 + 3, "#ffffff", { shadow: false });
    } else {
      pxBox(g, L, T0, sw, 28, C_PANEL, C_EDGE, C_INK);
      pxText(g, "SCORE", L + 5, T0 + 4, "#9fb4e0", { shadow: false });
      pxText(g, score.toLocaleString(), L + 5, T0 + 13, "#ffffff", { scale: 2 });
    }
    const mult = comboMult();
    if (combo > 0) {
      pxText(g, `${combo} IN A ROW${mult > 1 ? ` X${mult}` : ""}`, L, lineY, mult > 1 ? C_GOLD : "#dfe7ff");
      g.fillStyle = C_GOLD;
      g.fillRect(L, lineY + 9, Math.round((sw * comboTimer) / 6), 1);
    } else {
      pxText(g, `FRESH ROAD ${(freshMeters / 1609.34).toFixed(2)} MI`, L, lineY, "#b8c6e6");
    }

    // fuel gauge, under the buttons on the right
    const fw = 92, fx = R - fw, fy = T0 + (ph ? 14 : 17);
    pxBox(g, fx, fy, fw, 14, C_PANEL, C_EDGE, C_INK);
    pxText(g, "FUEL", fx + 4, fy + 4, "#ffffff", { shadow: false });
    const bx = fx + 31, bw = fw - 36;
    g.fillStyle = "#2a3350"; g.fillRect(bx, fy + 4, bw, 6);
    const low = fuel < 25, flash = low && Math.floor(elapsed * 3) % 2 === 0;
    g.fillStyle = low ? (flash ? "#ff3b30" : "#ff8a80") : fuel < 50 ? C_GOLD : "#5ad16a";
    g.fillRect(bx, fy + 4, Math.round((bw * fuel) / 100), 6);
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(bx, fy + 4, Math.round((bw * fuel) / 100), 1);

    // how close the big rig is
    if (!bigRig && combo > rigFrom) pxText(g, `${BIG_RIG_AT - combo + rigFrom} MORE FOR BIG RIG`, L, lineY + 13, C_ICE);
    else if (bigRig) pxText(g, rigRoadT > 0 ? `BIG RIG ENDS IN ${Math.max(1, Math.ceil(RIG_ROAD_TIME - rigRoadT))}` : "BIG RIG", L, lineY + 13, rigRoadT > 0 ? C_GOLD : C_ICE);

    // street name sign, top center. On phones it shows when the street changes, then fades out after a few seconds
    const e = truck.free ? { name: "Off Road", ref: "" } : edges[truck.ei];
    const name = waiting() ? STARTS[startAt].name : truck.free ? e.name : abbr(e.name);
    if (name !== signName) { signName = name; signAge = 0; } else signAge += dt;   // game time, so it waits while paused
    g.globalAlpha = ph && panelShown ? 0 : ph && !waiting() ? clamp(1 - (signAge - SIGN_HOLD), 0, 1) : 1;
    const big = textWidth(name, 2) + 16 < lw * 0.44;
    const ns = big ? 2 : 1;
    const refW = e.ref ? textWidth(e.ref) + 8 : 0;
    const signW = textWidth(name, ns) + 14 + (refW ? refW + 4 : 0), sx = Math.round(lw / 2 - signW / 2);
    pxBox(g, sx, T0, signW, 22, "#136b35", "#ffffff", "#0b2e17");
    pxText(g, name, sx + 7, T0 + (big ? 4 : 8), "#ffffff", { scale: ns, shadow: "#0b3d1d" });
    if (e.ref) {
      const rx = sx + 7 + textWidth(name, ns) + 5;
      pxBox(g, rx, T0 + 6, refW, 11, "#ffffff", "#1b1b26");
      pxText(g, e.ref, rx + 4, T0 + 8, "#1b1b26", { shadow: false });
    }
    g.globalAlpha = 1;
    if (waiting()) {
      // just below the two signs
      const py = ph ? T0 + 53 : Math.round(lh * 0.3) + 31;
      if (ph) pxText(g, name, lw / 2, T0 + 1, "#ffffff", { align: "center" });   // the street sign's place holds the turn signs
      pxBox(g, lw / 2 - 98, py, 196, 32, C_PANEL, C_EDGE, C_INK);
      const only = truck.depart.ahead.list.length === 1;
      pxText(g, only ? "READY TO ROLL?" : "LEFT OR RIGHT?", lw / 2, py + 4, C_GOLD, { align: "center", scale: 2, shadow: "#7a4a00" });
      pxText(g, only ? (isTouch ? "TAP TO BEGIN YOUR SHIFT" : "PRESS 1 TO BEGIN YOUR SHIFT") : "CHOOSE A WAY TO BEGIN YOUR SHIFT", lw / 2, py + 21, "#ffffff", { align: "center" });
    } else if (panelShown) {
      const ft = Math.max(0, Math.round((panelRemaining * 3.28084) / 10) * 10);
      pxText(g, `INTERSECTION AHEAD - ${ft} FT`, lw / 2, ph ? T0 + 1 : T0 + 26, C_GOLD, { align: "center" });
    }

    // minimap
    const mr = Math.round(Math.min(lh * 0.17, 40));
    drawMinimap(g, R - mr - 1, B - mr - (isTouch ? Math.ceil(80 / HPX) : 0), mr);

    // off the road: a red notice that stays up until you're back on it
    if (offRoad && state === "play") {
      const txt = "OFF ROAD - NO POINTS - FUEL X2", ow = textWidth(txt) + 14, oy = Math.round(lh * 0.8);
      pxBox(g, lw / 2 - ow / 2, oy - 7, ow, 15, "#8a2a22", "#ffb0a0", C_INK);
      pxText(g, txt, lw / 2, oy - 3, performance.now() % 700 < 450 ? "#ffffff" : "#ffd0c4", { align: "center" });
    }

    // warning and banner
    if (warning && warning.t > 0) {
      warning.t -= dt;
      if (Math.floor(warning.t * 8) % 2 === 0 || warning.t < 0.6) {
        const ww = textWidth(warning.text, 2) + 16, wy = Math.round(lh * 0.5);
        pxBox(g, lw / 2 - ww / 2, wy - 10, ww, 20, "#ffcc00", "#1b1b26", null);
        pxText(g, warning.text, lw / 2, wy - 6, "#1b1b26", { scale: 2, align: "center", shadow: false });
      }
    }
  }
  if (banner && banner.t > 0 && state !== "summary" && state !== "title") {
    banner.t -= dt;
    const bw = textWidth(banner.text) + 14;
    const by = Math.round(phone() && state === "play" ? T0 + (panelShown ? 58 : 30) : panelShown ? lh * 0.64 : lh * 0.34);
    pxBox(g, lw / 2 - bw / 2, by - 7, bw, 15, C_PANEL, C_EDGE, C_INK);
    pxText(g, banner.text, lw / 2, by - 3, "#ffffff", { align: "center" });
  }

  drawSplats(g, dt);
  drawHornButton();

  // score popups that rise from where things were hit
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.t += dt;
    if (p.t > 1.2) { popups.splice(i, 1); continue; }
    projV.set(p.x, p.z + p.t * 4 + restH(p.x, p.y), -p.y).project(camera);
    if (projV.z > 1) continue;
    if (p.t > 0.8 && Math.floor(p.t * 12) % 2) continue;
    const sx = (projV.x * 0.5 + 0.5) * lw, sy = (-projV.y * 0.5 + 0.5) * lh;
    pxText(g, p.text, sx, sy, p.color, { scale: p.big ? 2 : 1, align: "center" });
  }

  if (state === "title") (titlePage ? drawSecrets : drawTitle)(g);
  else if (state === "pick") {
    const list = pickList(), n = list.length, st = PLACES.states.find((s) => s.id === pickState), L = pickLayout(list);
    const where = pickMode === "county" ? st.name : pickMode === "town" ? `${countiesOf(pickState).length > 1 ? "" : st.name + " - "}${countyName(pickCounty)}`
      : pickMode === "start" ? PLACES.places.find((q) => q.id === pickTown).town : pickMode === "truck" ? "STEP 1, EACH DRIVES DIFFERENTLY" : pickMode === "color" ? `STEP 2, THE ${TT.name}` : "";
    const [, y] = card(g, L.cardW, L.h);
    pxText(g, { state: "WHICH STATE?", county: "WHICH COUNTY?", town: "WHICH TOWN?", truck: "WHICH TRUCK?", color: "WHAT COLOR?" }[pickMode] || "WHERE TO START?", lw / 2, y + 8, C_GOLD, { scale: 2, align: "center", shadow: "#7a4a00" });
    const how = isTouch ? "TAP ONE" : n > 9 ? "PRESS A NUMBER, OR CLICK ONE" : `PRESS ${n > 2 ? "1 TO " + n : "1 OR 2"}, OR CLICK ONE`;
    pxText(g, where ? `${where}: ${how}` : how, lw / 2, y + 27, "#ffffff", { align: "center" });
  } else if (state === "summary") drawSummary(g);
  else if (paused) drawPaused(g);
}

function card(g, w, h) {
  const x = Math.round((lw - w) / 2), y = Math.round((lh - h) / 2);
  pxBox(g, x, y, w, h, "rgba(12,20,44,0.9)", C_EDGE, C_INK);
  g.fillStyle = "#2a3a66";
  g.fillRect(x + 2, y + 2, w - 4, 1);
  return [x, y];
}
const blinkOn = () => Math.floor(blink * 2) % 2 === 0;

function drawTitle(g) {
  const lines = [
    isTouch ? "HOLD THE LEFT OR RIGHT SIDE OF THE SCREEN TO STEER" : "STEER ACROSS THE ROAD WITH LEFT/RIGHT OR A/D",
    "PLOW SNOWMEN, DRIFTS, MAILBOXES, SLEDS, PRESENTS",
    "GOLDEN PRESENTS ARE WORTH 100!",
    "RED GAS CANS TOP UP FUEL. THE SHIFT ENDS WHEN EMPTY",
    "MISS THE DEER, DOGS AND KIDS ON SLEDS",
    "HIT 10 IN A ROW FOR A BIG RIG THAT DRIVES ANYWHERE",
    isTouch ? "AT INTERSECTIONS, TAP A STREET SIGN TO TURN" : "AT INTERSECTIONS, CLICK A SIGN OR PRESS 1 2 3",
    isTouch ? "TAP HORN AND THE KIDS RUN OUT TO WAVE" : "PRESS H FOR THE HORN AND THE KIDS RUN OUT",
  ];
  const ts = lh >= 230 && lw >= 330 ? 4 : 3;
  const w = Math.min(lw - 8, Math.max(...lines.map((s) => textWidth(s))) + 16);
  const h = 7 * ts + 8 + 12 + lines.length * 10 + 8 + (best ? 10 : 0) + 12 + 12 + 8;
  const [x, y0] = card(g, w, h);
  let y = y0 + 7;
  const tw = textWidth("PLOWED", ts);
  pxText(g, "PLOWED", lw / 2 - 10, y, C_GOLD, { scale: ts, align: "center", shadow: "#7a4a00" });
  pxText(g, "V" + VERSION, lw / 2 - 10 + tw / 2 + 4, y + 7 * ts - 7, "#dfe7ff");
  y += 7 * ts + 6;
  pxText(g, P.tagline, lw / 2, y, C_ICE, { align: "center" });
  y += 14;
  for (const s of lines) {
    g.fillStyle = "#f2b51c"; g.fillRect(x + 7, y + 3, 2, 2);
    pxText(g, s, x + 12, y, "#ffffff");
    y += 10;
  }
  y += 5;
  if (best) { pxText(g, `BEST SHIFT: ${best.toLocaleString()}`, lw / 2, y, C_ICE, { align: "center" }); y += 10; }
  if (blinkOn()) pxText(g, isTouch ? "TAP TO START" : "PRESS SPACE TO START", lw / 2, y + 2, "#ffffff", { align: "center" });
  y += 14;
  pxText(g, "MAP DATA (C) OPENSTREETMAP CONTRIBUTORS", lw / 2, y, "#7f8db0", { align: "center", shadow: false });
}

// The second opening page: an invitation to find Santa's shipping HQ and the shacks in the woods,
// with what this player has found so far.
function drawSecrets(g) {
  const santa = [
    "SANTA RUNS A SHIPPING HQ SOMEWHERE AROUND HERE.",
    "IT'S BY THE WATER, DOWN A LANE YOU WON'T",
    "FIND ON ANY MAP. LOOK FOR THE SEARCHLIGHTS!",
    "FIND IT FOR A BIG BONUS AND A FULL TANK.",
  ];
  if (!SANTA) santa.length = 0;   // out of season: just the huts
  const santaFound = everSanta;
  const huts = [
    "EVERY SQUARE MILE WITH WOODS HAS A HUT HIDDEN",
    "BY A FOOTPATH. LOOK FOR BURN-BARREL SMOKE ABOVE",
    "THE TREES. SAY HOWDY AND THEY FILL YOUR TANK.",
  ];
  const w = Math.min(lw - 8, Math.max(...[...santa, ...huts].map((s) => textWidth(s))) + 30);
  const h = 24 + (santa.length ? 14 + santa.length * 10 + 6 : 0) + 6 + 14 + huts.length * 10 + 12 + 14 + 6;
  const [x, y0] = card(g, w, h);
  let y = y0 + 7;
  pxText(g, "SECRETS TO FIND", lw / 2, y, C_GOLD, { scale: 2, align: "center", shadow: "#7a4a00" });
  y += 22;
  if (santa.length) {
    // a present for Santa's HQ: red box, gold ribbon
    g.fillStyle = "#d8342c"; g.fillRect(x + 8, y, 9, 8); g.fillStyle = "#f2b51c"; g.fillRect(x + 12, y, 1, 8); g.fillRect(x + 8, y + 3, 9, 1); g.fillRect(x + 10, y - 2, 5, 2);
    pxText(g, "SANTA'S SHIPPING HQ", x + 22, y, "#ff8a80");
    if (santaFound) pxText(g, "FOUND!", x + w - 8, y, "#5ad16a", { align: "right" });
    y += 13;
    for (const s of santa) { pxText(g, s, x + 22, y, "#ffffff"); y += 10; }
    y += 6;
  }
  // a hut: brown walls, rusty roof, a puff of smoke
  g.fillStyle = "#7a6048"; g.fillRect(x + 9, y + 3, 8, 5); g.fillStyle = "#8a4a2e"; g.fillRect(x + 8, y + 1, 10, 2); g.fillStyle = "#ffc86a"; g.fillRect(x + 14, y + 4, 2, 2);
  g.fillStyle = "#8a8f9e"; g.fillRect(x + 15, y - 2, 2, 2); g.fillRect(x + 16, y - 4, 2, 2);
  pxText(g, "HUTS IN THE WOODS", x + 22, y, "#ffd08a");
  if (everShacks.size) pxText(g, `${everShacks.size} VISITED`, x + w - 8, y, "#5ad16a", { align: "right" });
  y += 13;
  for (const s of huts) { pxText(g, s, x + 22, y, "#ffffff"); y += 10; }
  y += 10;
  if (blinkOn()) pxText(g, isTouch ? "TAP TO PICK WHERE TO START" : "PRESS SPACE TO PICK WHERE TO START", lw / 2, y, "#ffffff", { align: "center" });
}

let summaryData = null;
// the whole shift's route on a map of the roads around it, north up
function buildRouteMap(w, h) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d");
  const pts = breadcrumbs.length ? breadcrumbs : [[truck.x, truck.y, 0]];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const sc = Math.min((w - 36) / Math.max(x1 - x0, 500), (h - 36) / Math.max(y1 - y0, 300));
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const X = (x) => w / 2 + (x - mx) * sc, Y = (y) => h / 2 - (y - my) * sc;
  const line = (p, step) => { g.beginPath(); for (let i = 0; i < p.length; i += step) (i ? g.lineTo : g.moveTo).call(g, X(p[i]), Y(p[i + 1])); };
  g.fillStyle = "#16203f"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#35507a"; line(M.lake, 2); g.fill();
  for (const wa of WATER) if (X(wa.maxx) > 0 && X(wa.minx) < w && Y(wa.miny) > 0 && Y(wa.maxy) < h) { line(wa.f, 2); g.fill(); }
  const seen = edges.filter((e) => X(e.maxx) > 0 && X(e.minx) < w && Y(e.miny) > 0 && Y(e.maxy) < h);
  for (const e of seen) {
    g.strokeStyle = e.cls <= 2 ? "#aebbdd" : "#6f7fa8"; g.lineWidth = e.cls <= 2 ? 1.5 : 1;
    line(e.pts, 2); g.stroke();
  }
  // the route: orange on the road, red off it
  g.lineJoin = g.lineCap = "round"; g.lineWidth = 2.5;
  for (let i = 1, j = 0; i < pts.length; i++) {
    if (i < pts.length - 1 && pts[i + 1][2] === pts[i][2]) continue;
    g.strokeStyle = pts[i][2] ? "#ff5a4a" : "#ffa030";
    g.beginPath();
    for (let k = j; k <= i; k++) (k > j ? g.lineTo : g.moveTo).call(g, X(pts[k][0]), Y(pts[k][1]));
    g.stroke();
    j = i;
  }
  // names of the roads, the ones driven first, where there's room
  const boxes = [[w - 20, 0, 20, 34], [0, h - 16, 74, 16]], named = new Set();
  const lens = (e) => (e.maxx - e.minx) + (e.maxy - e.miny) + (roadsDriven.has(e.name) ? 1e5 : 0);
  for (const e of seen.sort((a, c) => lens(c) - lens(a))) {
    if (named.has(e.name) || named.size >= 12) continue;
    const text = abbr(e.name), tw = textWidth(text);
    for (const f of [0.5, 0.3, 0.7, 0.1, 0.9]) {
      edgeAt(e, e.len * f, tmpA);
      const bx = Math.round(X(tmpA[0]) - tw / 2), by = Math.round(Y(tmpA[1]) + 4);
      if (bx < 2 || by < 2 || bx + tw > w - 2 || by + 8 > h - 2 || boxes.some(([a, c, q, z]) => bx < a + q + 2 && bx + tw + 2 > a && by < c + z + 1 && by + 9 > c)) continue;
      pxText(g, text, bx, by, roadsDriven.has(e.name) ? "#ffffff" : "#9aa8cc");
      boxes.push([bx, by, tw, 7]); named.add(e.name);
      break;
    }
  }
  // home, where it started, and where the fuel ran out
  const dot = (x, y, col) => { g.fillStyle = C_INK; g.fillRect(Math.round(X(x)) - 3, Math.round(Y(y)) - 3, 7, 7); g.fillStyle = col; g.fillRect(Math.round(X(x)) - 2, Math.round(Y(y)) - 2, 5, 5); };
  const endP = pts[pts.length - 1];
  dot(pts[0][0], pts[0][1], "#5ad16a");
  dot(endP[0], endP[1], "#ffffff");
  // north arrow and a scale bar
  pxText(g, "N", w - 10, 5, "#ffffff", { align: "center" });
  g.fillStyle = "#ffffff";
  for (let i = 0; i < 5; i++) g.fillRect(w - 10 - i, 15 + i, 1 + i * 2, 1);
  g.fillRect(w - 11, 20, 3, 8);
  const unit = [4, 2, 1, 0.5, 0.25, 0.1].find((m) => m * 1609.34 * sc < 66) || 0.1, ul = Math.round(unit * 1609.34 * sc);
  g.fillRect(5, h - 5, ul, 1); g.fillRect(5, h - 8, 1, 4); g.fillRect(4 + ul, h - 8, 1, 4);
  pxText(g, `${unit} MI`, 5, h - 15, "#ffffff");
  return cv;
}
function drawRoute(g) {
  const w = Math.min(lw - 8, 400), h = Math.min(lh - 8, 250);
  const [x, y] = card(g, w, h);
  pxText(g, "YOUR ROUTE", x + 8, y + 7, C_GOLD, { scale: 2, shadow: "#7a4a00" });
  pxText(g, `${summaryData.score.toLocaleString()} PTS`, x + w - 8, y + 11, "#ffffff", { align: "right" });
  const mw = w - 14, mh = h - 55;
  if (!routeCanvas || routeCanvas.width !== mw || routeCanvas.height !== mh) routeCanvas = buildRouteMap(mw, mh);
  g.drawImage(routeCanvas, x + 7, y + 25);
  let kx = x + 8;
  for (const [col, text] of [["#5ad16a", "START"], ["#ffffff", "END"], ["#ffa030", "ROAD"], ["#ff5a4a", "OFF ROAD"]]) {
    g.fillStyle = col; g.fillRect(kx, y + h - 25, 5, 5);
    pxText(g, text, kx + 8, y + h - 26, "#c8d3ee", { shadow: false });
    kx += textWidth(text) + 18;
  }
  if (blinkOn() && performance.now() - summaryShownAt > 1200) pxText(g, isTouch ? "TAP FOR YOUR RESULTS" : "PRESS SPACE FOR YOUR RESULTS", lw / 2, y + h - 12, "#ffffff", { align: "center" });
}
// The tip button (a link to Ko-fi) shows under the card with the shift's score, or at the bottom of the
// screen where there isn't room. Tapping it doesn't start a new shift
let summaryBottom = 0;
const tipBtn = document.getElementById("tip-btn");
for (const ev of ["pointerdown", "pointerup", "click"]) tipBtn.addEventListener(ev, (e) => e.stopPropagation());
function placeTip() {
  const on = state === "summary" && summaryPage === 1 && summaryBottom > 0;
  if (tipBtn.hidden === on) tipBtn.hidden = !on;
  if (!on) return;
  const top = Math.min((summaryBottom + 6) * HPX, innerHeight - tipBtn.offsetHeight - 8);
  tipBtn.style.top = Math.round(top) + "px";
}
function drawSummary(g) {
  const d = summaryData;
  if (!d) return;
  if (summaryPage === 0) { drawRoute(g); return; }
  const colW = 150, gap = 10;
  const w = Math.min(lw - 8, colW * 2 + gap + 16);
  const rowsPer = Math.ceil(d.rows.length / 2);
  const h = 8 + 14 + 6 + 21 + 6 + 9 + 8 + rowsPer * 9 + 8 + 12 + 6;
  const [x, y0] = card(g, w, h);
  let y = y0 + 8;
  pxText(g, "SHIFT OVER - OUT OF FUEL", lw / 2, y, C_GOLD, { scale: 2, align: "center", shadow: "#7a4a00" });
  y += 20;
  pxText(g, `${d.score.toLocaleString()}`, lw / 2, y, "#ffffff", { scale: 3, align: "center" });
  y += 25;
  pxText(g, d.newBest ? `RANK: ${d.rank}  -  NEW BEST!` : `RANK: ${d.rank}`, lw / 2, y, C_ICE, { align: "center" });
  y += 15;
  const cw = Math.floor((w - 16 - gap) / 2);
  d.rows.forEach(([a, b], i) => {
    const col = i < rowsPer ? 0 : 1, row = i % rowsPer;
    const cx = x + 8 + col * (cw + gap), cy = y + row * 9;
    pxText(g, a, cx, cy, "#c8d3ee", { shadow: false });
    pxText(g, String(b), cx + cw, cy, "#ffffff", { align: "right", shadow: false });
  });
  y += rowsPer * 9 + 8;
  summaryBottom = y0 + h;
  if (blinkOn() && performance.now() - summaryShownAt > 1200) pxText(g, isTouch ? "TAP TO START A NEW SHIFT" : "PRESS SPACE TO START A NEW SHIFT", lw / 2, y, "#ffffff", { align: "center" });
}

function drawPaused(g) {
  const w = 170, h = 44;
  const [, y] = card(g, w, h);
  pxText(g, "PAUSED", lw / 2, y + 8, C_GOLD, { scale: 2, align: "center", shadow: "#7a4a00" });
  if (blinkOn()) pxText(g, isTouch ? "TAP TO KEEP PLOWING" : "PRESS P TO KEEP PLOWING", lw / 2, y + 29, "#ffffff", { align: "center" });
}

function drawMinimap(g, cx, cy, R) {
  g.save();
  g.fillStyle = C_INK;
  g.beginPath(); g.arc(cx, cy, R + 1, 0, TAU); g.fill();
  g.fillStyle = C_EDGE;
  g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
  g.beginPath(); g.arc(cx, cy, R - 1, 0, TAU);
  g.fillStyle = "#16203f"; g.fill();
  g.clip();
  const range = 650, sc = (R - 1) / range, yaw = truck.yaw, c = Math.cos(yaw), s = Math.sin(yaw);
  const tx = truck.x, ty = truck.y;
  const a = c * sc, b = -s * sc, cc = -s * sc, d = -c * sc;
  g.setTransform(a, b, cc, d, cx - (a * tx + cc * ty), cy - (b * tx + d * ty));
  g.fillStyle = "#35507a";
  g.beginPath();
  for (let i = 0; i < M.lake.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, M.lake[i], M.lake[i + 1]);
  g.fill();
  for (const w of WATER) {
    if (w.maxx < tx - range || w.minx > tx + range || w.maxy < ty - range || w.miny > ty + range) continue;
    g.beginPath();
    for (let i = 0; i < w.f.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, w.f[i], w.f[i + 1]);
    g.fill();
  }
  g.lineCap = "square"; g.lineJoin = "miter";
  for (const e of edges) {
    if (e.maxx < tx - range || e.minx > tx + range || e.maxy < ty - range || e.miny > ty + range) continue;
    g.strokeStyle = e.i === truck.ei && !truck.free ? C_GOLD : e.cls <= 2 ? "#e8eefc" : "#8d9cc2";
    g.lineWidth = (e.cls <= 2 ? 1.6 : 1.1) / sc;
    g.beginPath();
    const p = e.pts;
    g.moveTo(p[0], p[1]);
    for (let j = 2; j < p.length; j += 2) g.lineTo(p[j], p[j + 1]);
    g.stroke();
  }
  if (breadcrumbs.length > 1) {
    g.strokeStyle = "#ff8c28"; g.lineWidth = 1.3 / sc;
    g.beginPath();
    let pen = false;
    for (let i = Math.max(0, breadcrumbs.length - 1200); i < breadcrumbs.length; i++) {
      const q = breadcrumbs[i];
      if (pen) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]);
      pen = true;
    }
    g.stroke();
  }
  const [hx, hy] = homeXY();
  g.setTransform(1, 0, 0, 1, 0, 0);
  // home (a red dot; elsewhere, where the shifts start) and the truck (an arrow), drawn as whole pixels
  const hxs = cx + ((hx - tx) * c - (hy - ty) * s) * sc, hys = cy - ((hx - tx) * s + (hy - ty) * c) * sc;
  g.fillStyle = "#ff5a5a"; g.fillRect(Math.round(hxs) - 1, Math.round(hys) - 1, 3, 3);
  pxArrow(g, cx - 5, cy - 5, 0, "#ffb020");
  // compass letters around the rim, turning with the map
  ["N", "E", "S", "W"].forEach((ch, i) => {
    const a = i * Math.PI / 2 - yaw;
    pxText(g, ch, Math.round(cx + Math.sin(a) * (R - 6)), Math.round(cy - Math.cos(a) * (R - 6)) - 3, i ? "#9fe0ff" : "#ffffff", { align: "center" });
  });
  g.restore();
}

// ============================================================ dusk to night
const SKY_TOP = [new THREE.Color(0x4a6aa0), new THREE.Color(0x060b1c)];
const SKY_HOR = [new THREE.Color(0xd9a8a8), new THREE.Color(0x17213d)];
const FOG = [new THREE.Color(0xb3a9c2), new THREE.Color(0x1c2746)];
const tmpC = new THREE.Color();
function setNight(n) {
  skyUniforms.uTop.value.copy(SKY_TOP[0]).lerp(SKY_TOP[1], n);
  skyUniforms.uHorizon.value.copy(SKY_HOR[0]).lerp(SKY_HOR[1], Math.min(1, n * 1.2));
  tmpC.copy(FOG[0]).lerp(FOG[1], n);
  scene.fog.color.copy(tmpC);
  renderer.setClearColor(tmpC);
  hemi.intensity = lerp(0.78, 0.5, n);
  hemi.color.setHex(0xc8d4ff);
  sun.intensity = lerp(0.42, 0.1, n);
  sun.color.setHex(n < 0.5 ? 0xffc9a0 : 0x9fb4ff);
  headSpot.intensity = lerp(0.25, 1.6, n);
  stars.material.opacity = clamp((n - 0.35) * 1.6, 0, 1);
  placeMoon(n);
  moon.material.opacity = clamp((n - 0.12) * 2.2, 0, 1);
  moon.visible = moonUp;
  lightUniforms.uBright.value = lerp(0.75, 1.35, n);
  const far = lerp(600, 480, n) * VIEW;
  scene.fog.far = far; lightUniforms.uFogFar.value = far + 60;
}

// ============================================================ update
const comboMult = () => Math.min(5, 1 + Math.floor(combo / 5));
let offRoad = false;
let panelLockMsg = -1, bankMsg = 0, edgeMsg = 0;

// 10 targets in a row: the big rig
function earnBigRig() {
  bigRig = true;
  setPlowSize(plowK);   // the V-plow goes on
  rigOut = false; rigRoadT = 0;
  setBanner("BIG RIG! Go off road, anywhere you like", 4);
  SFX.fx("golden");
  SFX.fx("airhorn");
  shake = Math.max(shake, 0.5);
  burstAt(truck.x, truck.y, 60, 6);
}
// Once it has been off the road, 3 seconds back on one turns it into an ordinary plow truck again.
// Going off again in time starts the count over.
function updateBigRig(dt) {
  if (!bigRig || state !== "play") return;
  if (offRoad) { rigOut = true; rigRoadT = 0; return; }
  if (!rigOut) return;
  rigRoadT += dt;
  if (rigRoadT < RIG_ROAD_TIME || truck.free) return;   // free: only crossing the road, not driving along it
  bigRig = rigOut = false;
  rigRoadT = 0;
  rigFrom = combo;
  setBanner("Back on the road: big rig over. Hit 10 in a row for another", 3.5);
  SFX.fx("thump", false);
}
function setOffRoad(on) {
  if (on === offRoad) return;
  offRoad = on;
  if (state !== "play") return;
  // a jolt going over the snowbank, either way
  shake = Math.max(shake, 0.3);
  SFX.fx("thump", false);
}

// Off the road the truck drives free: steering turns it and it goes wherever it's pointed. Roll onto
// a road heading roughly along it and the truck picks the road up again by itself.
function updateFree(dt) {
  panelHide();
  const target = state === "stall" ? 0 : Math.min(21, 13 + elapsed * 0.035) * TT.speed * (offRoad ? 0.8 : 1);
  const acc = target > truck.speed ? (plowing.length ? 0 : 5 * TT.accel) : 9;
  truck.speed += clamp(target - truck.speed, -acc * dt, acc * dt);
  const input = state === "play" ? steerInput() : 0;
  truck.wheel += clamp(input - truck.wheel, -2.4 * dt, 2.4 * dt);
  let turn = truck.wheel * Math.min(0.85 * TT.steer, truck.speed * 0.06 * TT.steer);
  // the edge of the map: it swings back toward the middle
  edgeMsg -= dt;
  const inward = wrapAng(Math.atan2(-truck.x, -truck.y) - truck.yaw);
  if (Math.hypot(truck.x, truck.y) > M.radius && Math.abs(inward) > 0.9) {
    turn = Math.sign(inward) * Math.min(0.9, truck.speed * 0.07);
    if (edgeMsg <= 0) { setBanner("End of your plow route: turning around", 3); edgeMsg = 8; }
  }
  truck.yaw = wrapAng(truck.yaw + turn * dt);
  truck.steer *= Math.max(0, 1 - dt * 5);
  const ds = truck.speed * dt;
  truck.x += Math.sin(truck.yaw) * ds;
  truck.y += Math.cos(truck.yaw) * ds;
  distance += ds;
  if (offRoad) offMeters += ds;

  const q = nearestRoad(truck.x, truck.y);
  setOffRoad(!q || q.d > 1.2);
  if (!q || q.d > -1.5) return;
  // on a road: is it going our way?
  const e = edges[q.ei], dir = Math.cos(truck.yaw - q.h) >= 0 ? 1 : -1;
  const h = dir > 0 ? q.h : q.h + Math.PI, off = wrapAng(truck.yaw - h);
  if (Math.abs(off) > 0.5 || (e.oneway && dir !== e.oneway)) return;   // facing the wrong way down a one-way side: keep going
  truck.free = false; truck.corner = null;
  truck.ei = q.ei; truck.dir = dir; truck.route = null;
  truck.u = dir > 0 ? q.s : e.len - q.s;
  truck.lat = q.lat * dir;
  truck.yaw = truck.tyaw = wrapAng(h);
  truck.steer = off; truck.wheel = 0;
  truck.aheadKey = "";
  getAhead();
  roadsDriven.add(e.name);
}

// The start of a shift: the truck waits in the driveway, with the clock and the fuel gauge stopped,
// until the player picks left or right. Then it pulls out and swings into the right-hand lane.
const DEPART_R = 8;   // radius of the turn out of the driveway
const waiting = () => !!truck.depart && !truck.depart.way;
function pickWay(o) {
  const d = truck.depart;
  if (!d || d.way || !d.ahead.list.includes(o)) return;
  d.way = o;
  panelHide();
  SFX.fx("click");
  SFX.voice();
  setBanner(`Shift started: plow the roads of ${P.town}!`, 3);
}
function updateDepart(dt) {
  const d = truck.depart;
  if (!d.way) {
    panelShow(d.ahead);   // steering left or right picks too: see the key and pointer handlers
    return;
  }
  truck.speed = Math.min(7.5, truck.speed + 4 * dt);
  d.s += truck.speed * dt;
  distance += truck.speed * dt;
  // straight down the driveway, then a quarter circle into the lane
  const side = d.way.side, from = d.from, fx = Math.sin(from.yaw), fy = Math.cos(from.yaw);
  if (!side) {
    // the highway yard and the beach: straight ahead along the road, easing over into the lane
    const f = d.s, len = d.dist + 10, t = clamp(f / len, 0, 1), l = 2.2 * t * t * (3 - 2 * t);
    truck.x = from.x + fx * f + fy * l;
    truck.y = from.y + fy * f - fx * l;
    truck.yaw = wrapAng(from.yaw + Math.atan2(2.2 * 6 * t * (1 - t), len));
    if (t < 1) return;
    joinRoad();
    return;
  }
  const straight = d.dist - side * 2.2 - DEPART_R;
  const th = clamp((d.s - straight) / DEPART_R, 0, Math.PI / 2);
  const f = Math.min(d.s, straight) + DEPART_R * Math.sin(th), l = side * DEPART_R * (1 - Math.cos(th));
  truck.x = from.x + fx * f + fy * l;
  truck.y = from.y + fy * f - fx * l;
  truck.yaw = wrapAng(from.yaw + side * th);
  if (th >= Math.PI / 2) joinRoad();
}
function joinRoad() {
  // the road the truck is lined up with: right by an intersection the nearest one may be the cross street
  const q = nearestRoad(truck.x, truck.y, truck.yaw) || nearestRoad(truck.x, truck.y), e = edges[q.ei];
  truck.ei = e.i; truck.dir = Math.cos(truck.yaw - q.h) >= 0 ? 1 : -1; truck.corner = null; truck.route = null;
  truck.u = truck.dir > 0 ? q.s : e.len - q.s;
  truck.lat = q.lat * truck.dir;
  truck.tyaw = truck.yaw;
  truck.depart = null;
  truck.aheadKey = "";
  getAhead();
  roadsDriven.add(e.name);
}

function updateTruck(dt) {
  // the plow and the exhaust stacks grow in over a second, and shrink away again
  if (bigRig && plowK < BIG_PLOW) setPlowSize(Math.min(BIG_PLOW, plowK + dt * 0.5));
  else if (!bigRig && plowK > 1) setPlowSize(Math.max(1, plowK - dt * 0.5));
  if (truck.depart) updateDepart(dt);
  else if (truck.free) updateFree(dt);
  else updateOnRoad(dt);
  updateBigRig(dt);
  updateWake(dt);
}

// Rounded corners: within r meters either side of an intersection, the truck's line is a curve (a quadratic
// Bezier) from r before the corner on the road in, through the corner, to r after it on the road out. It
// meets both roads in line, so the truck eases into the turn and out of it. Not for U-turns or nearly
// straight on, and smaller where a road is short.
const CORNER_R = 14;
function cornerR(inEi, opt) {
  const a = Math.abs(opt.bend ?? opt.turn);
  if (a < 0.2 || a > 2.4) return 0;
  return Math.min(CORNER_R, edges[inEi].len * 0.45, edges[opt.edge].len * 0.45);
}
const tmpP0 = [0, 0, 0, 0], tmpP1 = [0, 0, 0, 0], tmpP2 = [0, 0, 0, 0], tmpBend = [0, 0, 0, 0];
// [x, y, dx, dy] on the curve where the truck is now, or null away from a corner
function cornerCurve() {
  const e = edges[truck.ei];
  let r = 0, t = 0;
  const cn = truck.corner;
  if (cn && cn.ei === truck.ei && cn.dir === truck.dir && cn.r > 0 && truck.u < cn.r) {
    // just past the corner: the road we came off, the corner, the road we're on
    r = cn.r;
    const fe = edges[cn.from.ei];
    travelAt(cn.from.ei, cn.from.dir, fe.len - r, tmpP0);
    travelAt(truck.ei, truck.dir, 0, tmpP1);
    travelAt(truck.ei, truck.dir, r, tmpP2);
    t = (truck.u + r) / (2 * r);
  } else {
    const plan = truck.choice || getAhead().def;
    if (!plan) return null;
    r = cornerR(truck.ei, plan);
    const rem = e.len - truck.u;
    if (r <= 0 || rem >= r) return null;
    // coming up to it: the road we're on, the corner, the road we'll turn onto
    travelAt(truck.ei, truck.dir, e.len - r, tmpP0);
    travelAt(truck.ei, truck.dir, e.len, tmpP1);
    travelAt(plan.edge, plan.dir, r, tmpP2);
    t = (r - rem) / (2 * r);
  }
  const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
  tmpBend[0] = a * tmpP0[0] + b * tmpP1[0] + d * tmpP2[0];
  tmpBend[1] = a * tmpP0[1] + b * tmpP1[1] + d * tmpP2[1];
  tmpBend[2] = (1 - t) * (tmpP1[0] - tmpP0[0]) + t * (tmpP2[0] - tmpP1[0]);
  tmpBend[3] = (1 - t) * (tmpP1[1] - tmpP0[1]) + t * (tmpP2[1] - tmpP1[1]);
  return tmpBend;
}

function updateOnRoad(dt) {
  const e = edges[truck.ei];
  const ahead = getAhead();
  const remaining = e.len - truck.u;
  const plan = truck.choice || ahead.def;

  // speed: faster as the shift goes on, slower for corners and dead ends
  let target = state === "stall" ? 0 : Math.min(21, 13 + elapsed * 0.035) * TT.speed;
  if (state === "play" && remaining < 50) {
    const turn = plan ? Math.abs(plan.bend ?? plan.turn) : 0;
    if (!plan) target = Math.min(target, 6);
    else if (turn > 1.9) target = Math.min(target, 7);
    else if (turn > 0.85 || plan.circle) target = Math.min(target, 10);
  }
  if (state === "play" && e.flags & CIRCLE) target = Math.min(target, 9);   // round a traffic circle
  const acc = target > truck.speed ? (plowing.length ? 0 : 5 * TT.accel) : 9;
  truck.speed += clamp(target - truck.speed, -acc * dt, acc * dt);

  // intersection panel and dead-end notices
  const showDist = Math.max(120, truck.speed * 6.5);
  if (state === "play" && ahead.list.length >= 2 && remaining < showDist) { panelRemaining = remaining; panelShow(ahead); }
  else panelHide();
  if (state === "play" && (ahead.list.length === 0 || ahead.hop) && remaining < 70 && panelLockMsg !== ahead.node) {
    panelLockMsg = ahead.node;
    setBanner(ahead.boundary ? "End of your plow route — turning around" : "Dead end — turning around", 3);
  }

  // move along the road, onto the next road at the node
  truck.u += truck.speed * dt;
  distance += truck.speed * dt;
  let guard = 0;
  while (truck.u >= edges[truck.ei].len && guard++ < 4) {
    const over = truck.u - edges[truck.ei].len;
    const a = getAhead();
    const opt = truck.choice || a.def;
    const from = { ei: truck.ei, dir: truck.dir };
    if (opt) { truck.ei = opt.edge; truck.dir = opt.dir; }
    else truck.dir = -truck.dir;
    truck.route = opt && opt.route && opt.route.length ? opt.route : null;   // on round a traffic circle
    truck.corner = opt ? { ei: truck.ei, dir: truck.dir, r: cornerR(from.ei, opt), from } : null;
    truck.u = over;
    getAhead();
    roadsDriven.add(edges[truck.ei].name);
  }

  // heading: toward a point a little way down the road, smoothed. Near an intersection the truck follows
  // a curve from the road it's on to the next one instead, so it swings round the corner
  const c = travelAt(truck.ei, truck.dir, truck.u, tmpA);
  let cx = c[0], cy = c[1];
  const bend = cornerCurve();
  if (bend) {
    cx = bend[0]; cy = bend[1];
    truck.tyaw = Math.atan2(bend[2], bend[3]);
  } else {
    aheadPoint(7, tmpB);
    if (Math.hypot(tmpB[0] - cx, tmpB[1] - cy) > 0.8) truck.tyaw = Math.atan2(tmpB[0] - cx, tmpB[1] - cy);
  }
  const dy = wrapAng(truck.tyaw - truck.yaw);
  // a heavy truck swings round corners slowly
  truck.yaw = wrapAng(truck.yaw + clamp(dy * Math.min(1, dt * 5), -2.0 * TT.steer * dt, 2.0 * TT.steer * dt));

  // steering across the road
  const input = state === "play" ? steerInput() : 0;
  // Like a real truck, steering turns the nose a little at a time (up to about 22 degrees off the
  // road's line), and that angle is what carries the truck across the road: the faster you go, the
  // quicker you cross, and it takes a moment to straighten out again.
  // a lighter truck turns quicker, and further (the Jeep's nose, about 30 degrees)
  const STEER_MAX = 0.38 * Math.min(1.35, TT.steer), STEER_RATE = 0.75 * TT.steer;
  truck.steer += clamp(input * STEER_MAX - truck.steer, -STEER_RATE * dt, STEER_RATE * dt);
  truck.latV = truck.speed * Math.sin(truck.steer);
  truck.lat += truck.latV * dt;
  // The snowbanks keep the truck on the road, until it's a big rig: then it goes over the top, and
  // from there it drives free. Out there nothing scores and the fuel goes twice as fast.
  const hwE = edges[truck.ei].w / 2, lim = hwE + 0.9;
  bankMsg -= dt;
  if (bigRig) {
    if (Math.abs(truck.lat) > hwE + 1.2 && state === "play") {
      truck.free = true;
      truck.yaw = wrapAng(truck.yaw + truck.steer);
      truck.wheel = Math.sign(truck.steer) * 0.4;
      truck.steer = 0;
      panelHide();
      setOffRoad(true);
      setBanner("Off road! No points out here, and fuel burns 2x", 2.5);
      return;
    }
  } else {
    // nosed into the snowbank: the wheels straighten out
    if ((truck.lat >= lim && truck.steer > 0) || (truck.lat <= -lim && truck.steer < 0)) {
      truck.steer *= Math.max(0, 1 - dt * 4);
      if (bankMsg <= 0 && state === "play") { setBanner("Hit 10 in a row to go off road", 2.5); bankMsg = 20; }
    }
    if (truck.lat > lim) { truck.lat = lim; truck.latV = Math.min(truck.latV, 0); }
    if (truck.lat < -lim) { truck.lat = -lim; truck.latV = Math.max(truck.latV, 0); }
  }
  setOffRoad(false);

  const tx = cx + Math.cos(truck.yaw) * truck.lat, ty = cy - Math.sin(truck.yaw) * truck.lat;
  const k = Math.min(1, dt * 12);
  truck.x = lerp(truck.x, tx, k);
  truck.y = lerp(truck.y, ty, k);

  // fresh road bonus
  const ce = edges[truck.ei];
  if (!ce.bins) ce.bins = new Uint8Array(Math.ceil(ce.len / 20) + 1);
  const bin = Math.floor((truck.dir > 0 ? truck.u : ce.len - truck.u) / 20);
  if (state === "play" && !ce.bins[bin]) {
    ce.bins[bin] = 1;
    freshMeters += 20;
    score += 2;
  }
}

// what the truck leaves behind it: the plowed strip, the route for the map, and the spray
function updateWake(dt) {
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw);
  const bx = truck.x + fx * 3, by = truck.y + fy * 3;
  if (!trailLast || Math.hypot(bx - trailLast.cx, by - trailLast.cy) > 1.4) {
    trailAdd(bx, by, truck.yaw);
    trailLast.cx = bx; trailLast.cy = by;
  }
  const lastB = breadcrumbs[breadcrumbs.length - 1];
  if (!lastB || Math.hypot(truck.x - lastB[0], truck.y - lastB[1]) > 12 || lastB[2] !== (offRoad ? 1 : 0)) breadcrumbs.push([truck.x, truck.y, offRoad ? 1 : 0]);

  // plow spray off both wings of the V, or off the right end of the angle plow
  if (truck.speed > 1 && !vOn) {
    const rx = Math.cos(truck.yaw), ry = -Math.sin(truck.yaw);
    const n = truck.speed * dt * (isTouch ? 8 : 12) * (offRoad ? 1.6 : 1) * (TT.half / 1.84);
    for (let i = 0; i < n || Math.random() < n - i; i++) {
      // most rolls off the trailing end in a long curl, some boils up along the face
      const end = Math.random() < 0.7, along = end ? TT.half - 0.2 + Math.random() * 0.5 : (Math.random() * 2 - 1) * TT.half;
      const fo = plowAt(along, 0.1);
      const ox = truck.x + fx * fo + rx * along, oy = truck.y + fy * fo + ry * along;
      const out = end ? 4 + Math.random() * 8 : 1 + Math.random() * 3, fwd = truck.speed * (0.45 + Math.random() * 0.3);
      emit(ox, 0.5 + Math.random() * 0.9, -oy, rx * out + fx * fwd, 2 + Math.random() * (end ? 7 : 4), -(ry * out + fy * fwd), 0.7 + Math.random() * 0.8);
      if (i > 32) break;
    }
  } else if (truck.speed > 1) {
    const rx = Math.cos(truck.yaw), ry = -Math.sin(truck.yaw);
    const n = truck.speed * dt * (isTouch ? 8 : 12) * (offRoad ? 1.6 : 1) * plowK;
    for (let i = 0; i < n || Math.random() < n - i; i++) {
      // the V splits the snow: most rolls off the end of each wing, some boils up along the faces
      const side = Math.random() < 0.5 ? -1 : 1;
      const along = side * (Math.random() < 0.7 ? 1.7 + Math.random() * 0.7 : Math.random() * 1.8) * plowK;
      const fo = plowFront(0.1) - Math.abs(along) * 0.52;
      const ox = truck.x + fx * fo + rx * along, oy = truck.y + fy * fo + ry * along;
      const out = (3 + Math.random() * 7) * side, fwd = truck.speed * (0.45 + Math.random() * 0.3);
      emit(ox, 0.5 + Math.random() * 0.9, -oy, rx * out + fx * fwd, 2 + Math.random() * 6, -(ry * out + fy * fwd), 0.7 + Math.random() * 0.8);
      if (i > 32 * plowK) break;
    }
  }

  placeTruck(dt);
}

let activeTimer = 0;
function updateActiveEdges() {
  const now = performance.now();
  const want = [];
  if (truck.free) {
    // driving free: every road close by
    const x = truck.x, y = truck.y, m = 160;
    for (const e of edges) if (e.maxx > x - m && e.minx < x + m && e.maxy > y - m && e.miny < y + m) want.push(e.i);
  } else {
    want.push(truck.ei);
    const ahead = getAhead();
    if (edges[truck.ei].len - truck.u < 280) for (const o of ahead.list) want.push(o.edge);
  }
  for (const ei of want) {
    if (!active.has(ei)) genEdge(ei);
    active.get(ei).lastWanted = now;
  }
  for (const [ei, rec] of active) if (now - rec.lastWanted > 6000) dropEdge(ei);
}

function hitTest() {
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw);
  for (const it of items) {
    if (!it.alive || it.fly) continue;
    if (truck.bridge && it.ei !== truck.ei) continue;   // on a bridge, nothing on the road below can be hit
    const dx = it.x - truck.x, dy = it.y - truck.y;
    const reach = 10 + it.r;   // big things (drifts) are touched while their middle is still far off
    if (dx * dx + dy * dy > reach * reach) continue;
    const f = dx * fx + dy * fy, l = dx * fy - dy * fx;
    if (it.depth) {
      if (truck.free) {
        // coming at it from any angle: is the tip or either end of the plow in it?
        for (const [pf, pl] of plowPts()) {
          const qx = fx * pf + fy * pl - dx, qy = fy * pf - fx * pl - dy;
          const al = qx * it.ex + qy * it.ey, ac = qx * it.ey - qy * it.ex;
          if (Math.abs(al) < it.depth * 0.8 && ac > -it.spanL && ac < it.spanR) { onHit(it, l); break; }
        }
        continue;
      }
      // a drift: is the truck within its reach across the road, and has the plow got to it?
      const across = -dx * it.ey + dy * it.ex;   // the truck's place across the drift, + = right
      if (across > -it.spanL - TT.body && across < it.spanR + TT.body && f < it.depth * 0.8 + plowAt(l, 0.1) && f > -(it.depth * 0.8 + TT.rear + 0.2)) onHit(it, l);
      continue;
    }
    const half = f > 4.6 ? plowHalf() : TT.body;
    if (f > -TT.rear - 0.2 && f < plowAt(l, 0.3) && Math.abs(l) < half + it.r) onHit(it, l);
  }
}

function onHit(it, side) {
  if (it.rider) riderJumps(it, side);
  it.alive = false;
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw);
  const sideSign = side >= 0 ? 1 : -1;
  if (it.hazard) {
    // they always leap clear, unharmed: but it costs points and the combo
    score = Math.max(0, score + it.pts);
    combo = 0; comboTimer = 0; rigFrom = 0;
    stats.hazardHit++;
    shake = 0.5;
    popup(`${it.pts} Whoa!`, it.x, it.y, "#ff6b6b", true);
    SFX.fx("horn");
    SFX.fx(it.kind === "dog" ? "bark" : it.kind === "kid" ? "wheee" : "snort");
    SFX.fx("penalty");
    const rx = Math.cos(truck.yaw), ry = -Math.sin(truck.yaw);
    it.fly = { vx: (rx * sideSign * 11 + fx * truck.speed * 0.3), vy: (ry * sideSign * 11 + fy * truck.speed * 0.3), vz: 7.5, spin: 0, t: 0, leap: true };
    it.face = Math.atan2(rx * sideSign, ry * sideSign);
    return;
  }
  const mult = comboMult();
  if (!offRoad) {
    combo++; comboTimer = 6;
    bestCombo = Math.max(bestCombo, combo);
    if (combo % 5 === 0 && combo <= 20) SFX.fx("combo");
    if (combo - rigFrom >= BIG_RIG_AT && !bigRig) earnBigRig();
  }
  stats[it.kind] = (stats[it.kind] || 0) + 1;
  if (it.kind === "gas") {
    fuel = Math.min(100, fuel + 18);
    popup("+FUEL", it.x, it.y, "#ff8a3a", true);
    SFX.fx("gas");
    scene.remove(it.mesh);
    return;
  }
  // nothing scores off the road
  const pts = offRoad ? 0 : it.pts * mult;
  score += pts;
  if (offRoad) popup("NO POINTS", it.x, it.y, "#9aa6b8", false);
  else popup(`+${pts}`, it.x, it.y, it.kind === "golden" ? "#ffd23a" : "#ffffff", it.kind === "golden" || (it.size || 0) >= 1.5);
  if (it.kind === "drift" || it.kind === "bigdrift" || it.kind === "hugedrift" || it.kind === "snowman") {
    const huge = it.kind === "hugedrift";
    if (it.depth) {
      startPlowing(it);
      if (huge) { shake = Math.max(shake, 0.45); setBanner("HUGE DRIFT! The plow bogs down", 2.2); }
      SFX.fx("thump", true);
      return;
    }
    burstAt(it.x, it.y, 45, 4);
    if (huge) { shake = Math.max(shake, 0.45); setBanner("HUGE DRIFT! The plow bogs down", 1.6); }
    scene.remove(it.mesh);
    SFX.fx("thump", it.kind !== "drift");

    return;
  }
  if (it.kind === "present" || it.kind === "golden") {
    SFX.fx(it.kind === "golden" ? "golden" : "gift");
    // start from where it sits relative to the truck: l = right, f = forward
    const dx = it.x - truck.x, dy = it.y - truck.y;
    it.fly = { bed: true, t: 0, T: 0.85, l0: dx * Math.cos(truck.yaw) - dy * Math.sin(truck.yaw), f0: dx * fx + dy * fy, spin: 7 + Math.random() * 5 };
    return;
  }
  if (it.kind === "mailbox") { mailboxHit.add(it.house); SFX.fx("clang"); }
  else if (it.kind === "snowmobile") { SFX.fx("crunch"); burstAt(it.x, it.y, 30, 4); }
  else if (it.kind === "golden") SFX.fx("golden");
  else SFX.fx("bells");
  // the V throws things off to whichever side they were hit on, the angle plow off to the right
  const rx = Math.cos(truck.yaw) * (vOn ? sideSign : 1), ry = -Math.sin(truck.yaw) * (vOn ? sideSign : 1);
  const heavy = it.kind === "snowmobile";
  const out = heavy ? 6 + Math.random() * 3 : 4 + Math.random() * 3;
  it.fly = { vx: fx * truck.speed * (heavy ? 0.5 : 0.8) + rx * out, vy: fy * truck.speed * (heavy ? 0.5 : 0.8) + ry * out, vz: heavy ? 5 + Math.random() * 2 : 6 + Math.random() * 4, spin: heavy ? 3 + Math.random() * 3 : 6 + Math.random() * 6, t: 0 };
}

// ---- plowing through a drift ----
// The drift stays where it is. Its own copy of the snow material gets three clipping planes that cut
// away a blade-wide channel behind the front of the plow, so the truck visibly carves its way
// through. The truck loses speed bit by bit over the drift's length (it can't speed up again until
// it's through), snow boils off the blade, and the channel stays behind afterwards.
const DRIFT_LOSS = { drift: 0.1, bigdrift: 0.2, hugedrift: 0.5 };
const plowing = [];
function startPlowing(it) {
  const mat = matSolid.clone();
  mat.side = THREE.DoubleSide;               // so the cut walls of the channel show as snow
  mat.clipIntersection = true;               // cut only where all three planes agree: the channel
  mat.clippingPlanes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
  it.mesh.material = mat;
  it.plow = { len: it.depth * 1.55 + 1, done: 0, loss: DRIFT_LOSS[it.kind], tick: 0 };
  addCaps(it);
  setChannel(it);
  plowing.push(it);
}
// The cut faces of the channel are filled in solid, so the drift doesn't look hollow: for each of the three
// cutting planes, the stencil counts how far inside the drift each point of the plane is (its back faces
// count up, its front faces down, everything the other side of the plane), and a flat sheet of snow lying
// in the plane is drawn wherever the count isn't zero, then the count is cleared for the next plane.
const capGeo = new THREE.PlaneGeometry(40, 24).translate(0, 6, 0);
let capSlot = 0;
const capped = new Set();   // drifts with a channel cut through them
function addCaps(it) {
  capped.add(it);
  const planes = it.mesh.material.clippingPlanes, base = 50 + (capSlot++ % 20) * 4;
  it.capPlanes = planes.map(() => new THREE.Plane());   // each one turned round: the channel side
  it.caps = planes.map((pl, i) => {
    for (const [side, op] of [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]]) {
      const m = new THREE.Mesh(it.mesh.geometry, new THREE.MeshBasicMaterial({
        side, clippingPlanes: [pl], colorWrite: false, depthWrite: false, depthTest: false,
        stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op,
      }));
      m.renderOrder = base + i;
      it.mesh.add(m);
    }
    const cap = new THREE.Mesh(capGeo, new THREE.MeshLambertMaterial({
      color: 0xe6f2fc, side: THREE.DoubleSide, clippingPlanes: i === 2 ? [it.capPlanes[0], it.capPlanes[1]] : [it.capPlanes[2]],
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
    }));
    cap.renderOrder = base + i + 0.5;
    cap.frustumCulled = false;
    cap.matrixAutoUpdate = false;
    cap.onAfterRender = (r) => r.clearStencil();
    it.mesh.add(cap);
    return cap;
  });
}
function dropCaps(it) {
  capped.delete(it);
  for (const m of [...it.mesh.children]) if (m.material && m.material.stencilWrite) { it.mesh.remove(m); m.material.dispose(); }
}
// The filling costs a few extra draws of the drift: only while it's close, and not behind the camera
function updateCaps() {
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw);
  for (const it of capped) {
    const dx = it.x - truck.x, dy = it.y - truck.y, f = dx * fx + dy * fy, on = dx * dx + dy * dy < 90 * 90 && f > -(it.depth + 8);   // the camera rides 10 m behind the truck
    for (const m of it.mesh.children) if (m.material && m.material.stencilWrite) m.visible = on;
  }
}
const _capM = new THREE.Matrix4(), _capInv = new THREE.Matrix4();
// lay the three sheets in the planes, in the drift's own frame (it's lifted onto the ground as it's drawn)
function placeCaps(it, half, front) {
  const h = truck.yaw, gx = truck.x, gy = truck.y;
  it.mesh.updateMatrix();
  _capInv.copy(it.mesh.matrix).invert();
  const rx = Math.cos(h), ry = -Math.sin(h), fx = Math.sin(h), fy = Math.cos(h);
  const put = (cap, x, y, rot) => { _capM.makeRotationY(rot).setPosition(x, it.mesh.position.y, -y); cap.matrix.multiplyMatrices(_capInv, _capM); };
  put(it.caps[0], gx + rx * half, gy + ry * half, Math.PI / 2 - h);
  put(it.caps[1], gx - rx * half, gy - ry * half, Math.PI / 2 - h);
  put(it.caps[2], gx + fx * front, gy + fy * front, Math.PI - h);
  it.capPlanes.forEach((p, i) => p.copy(it.mesh.material.clippingPlanes[i]).negate());
}
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _pos = new THREE.Vector3();
function setChannel(it) {
  const h = truck.yaw;
  _fwd.set(Math.sin(h), 0, -Math.cos(h));
  _right.set(Math.cos(h), 0, Math.sin(h));
  _pos.set(truck.x, 0, -truck.y);
  const [a, b, c] = it.mesh.material.clippingPlanes;
  const half = plowHalf() * 1.1;   // half the width of the plow
  a.normal.copy(_right); a.constant = -(_right.dot(_pos) + half);
  b.normal.copy(_right).negate(); b.constant = _right.dot(_pos) - half;
  c.normal.copy(_fwd); c.constant = -(_fwd.dot(_pos) + plowAt(0));
  placeCaps(it, half, plowAt(0));
}
function updatePlowing(dt) {
  for (let i = plowing.length - 1; i >= 0; i--) {
    const it = plowing[i], p = it.plow;
    const ds = truck.speed * dt;
    p.done += ds;
    // lose the drift's share of speed spread over its length
    truck.speed *= Math.pow(1 - Math.min(0.9, p.loss * TT.bog), ds / p.len);
    setChannel(it);
    // snow boiling up off the blade and thrown out both sides, with a thump now and then
    p.tick -= dt;
    const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw), rx = Math.cos(truck.yaw), ry = -Math.sin(truck.yaw);
    const big = it.kind === "hugedrift" ? 3 : it.kind === "bigdrift" ? 2 : 1.3;
    for (let k = 0; k < 10 * big; k++) {
      // the V boils it off both sides, the angle plow mostly off to the right
      const side = vOn ? (Math.random() < 0.5 ? -1 : 1) : Math.random() < 0.85 ? 1 : -1;
      const along = vOn ? side * Math.random() * 2.4 * plowK : (Math.random() * 2 - 1) * TT.half;
      const fo = vOn ? plowFront(0) - Math.abs(along) * 0.5 : plowAt(along);
      const ox = truck.x + fx * fo + rx * along, oy = truck.y + fy * fo + ry * along;
      const out = (2 + Math.random() * 6) * side;
      emit(ox, 0.4 + Math.random() * 2, -oy, rx * out + fx * truck.speed * 0.6, 3 + Math.random() * 6 * big, -(ry * out + fy * truck.speed * 0.6), 0.6 + Math.random() * 0.9);
    }
    if (p.tick <= 0) {
      p.tick = 0.22;
      SFX.fx("thump", it.kind !== "drift");
      shake = Math.max(shake, 0.08 * big);
    }
    if (p.done >= p.len) plowing.splice(i, 1);   // through: the channel stays as it is
  }
  updateCaps();
}

// presents caught in the dump bed pile up there for the rest of the shift
const bedGifts = [];
function bedSlot(i) {
  // rows across and along the floor of the box or bed (the tandem's holds 3 x 5, 4 high: 60 in all),
  // then layer on layer; local x, height, z (behind the cab). Fill from the front back, a little jumbled
  const B = truckBed, per = B.cols * B.rows, layer = Math.floor(i / per) % B.layers, k = i % per;
  const jx = ((i * 37) % 7 - 3) * 0.02, jz = ((i * 53) % 7 - 3) * 0.03;
  return [(k % B.cols - (B.cols - 1) / 2) * B.x + jx, B.y + layer * B.dy, B.z + Math.floor(k / B.cols) * B.dz + jz];
}
function landInBed(mesh) {
  const [x, y, z] = bedSlot(bedGifts.length);
  if (mesh.parent) mesh.parent.remove(mesh);
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, (Math.random() - 0.5) * 0.8, 0);
  mesh.scale.setScalar(Math.min(mesh.userData.size || 1, 1.4) * 0.72);
  truckGroup.add(mesh);
  bedGifts.push(mesh);
  if (bedGifts.length > bedCap()) truckGroup.remove(bedGifts.shift());
  SFX.fx("thump", false);
}
function clearBed() {
  for (const m of bedGifts) truckGroup.remove(m);
  bedGifts.length = 0;
}
buildTruck();

// The rider always gets off in time: they leap away from the plow and land sitting in the snow.
function riderJumps(it, side) {
  const s = side >= 0 ? 1 : -1, rx = Math.cos(truck.yaw) * s, ry = -Math.sin(truck.yaw) * s, rec = active.get(it.ei);
  it.mesh.remove(it.rider);
  const r = { kind: "rider", ei: it.ei, x: it.x, y: it.y, s: it.s, lat: it.lat, r: 0, alive: false, mesh: it.rider, face: Math.atan2(-rx, -ry),
    fly: { vx: rx * 12, vy: ry * 12, vz: 6.5, spin: 0, t: 0, leap: true, sit: -0.55 } };
  it.rider = null;
  r.mesh.position.set(r.x, 0, -r.y);
  scene.add(lift(r.mesh));
  items.push(r);
  if (rec) rec.items.push(r);
  SFX.fx("wheee");
}
// the nearest moving snowmobile this frame, for its engine sound: how far, and how fast it's moving away
let sledD = Infinity, sledAway = 0;
function updateSled(it, dt, t) {
  const hx = Math.sin(it.face), hy = Math.cos(it.face), dx = truck.x - it.x, dy = truck.y - it.y;
  const f = dx * hx + dy * hy, l = dx * hy - dy * hx, near = dx * dx + dy * dy;
  const d = Math.sqrt(near);
  if (it.rider && it.v > 1 && d < sledD) { sledD = d; sledAway = it.lastD !== undefined && dt > 0 ? (d - it.lastD) / dt : 0; }
  it.lastD = d;
  let want = it.rider ? it.cruise : 0;
  // don't run into the back of the truck, or into it while it's parked
  const stopped = truck.depart || state !== "play", sameWay = Math.sin(truck.yaw) * hx + Math.cos(truck.yaw) * hy > 0.3;
  if (f > 0 && f < (stopped ? 26 : 18) && Math.abs(l) < 4 && (stopped || sameWay)) want = Math.min(want, stopped ? 0 : truck.speed * 0.8);
  it.v += clamp(want - it.v, -(it.rider ? 9 : 4) * dt, 4 * dt);
  // the plow is nearly on them: off they jump
  if (it.rider && near < 1600 && !stopped) {
    const tx = Math.sin(truck.yaw), ty = Math.cos(truck.yaw), tf = -dx * tx - dy * ty, tl = -dx * ty + dy * tx;
    const closing = truck.speed - it.v * (hx * tx + hy * ty);
    if (tf > 0 && tf < plowFront(0) + 1.5 + closing * 0.7 && Math.abs(tl) < 2.2 * plowK + 1.8) riderJumps(it, tl);
  }
  // steer round whatever is in the way
  let lane = it.lane * it.dir, up = 0;
  const e = edges[it.ei], rec = active.get(it.ei), lim = e.w / 2 - 1.2;
  if (it.rider && rec) for (const o of rec.items) {
    if (o === it || !o.alive) continue;
    const ds = (o.s - it.s) * it.dir;
    if (o.depth) {   // ride up and over a drift
      const q = Math.abs(ds) / (o.depth + 0.8);
      if (q < 1) up = Math.max(up, DRIFT_SIZE[o.kind].height * (1 - q * q));
    } else if (ds > -1 && ds < 16 && Math.abs(o.lat - lane) < 1.5 + o.r) {
      const a = o.lat - (1.7 + o.r), b = o.lat + 1.7 + o.r;
      lane = a < -lim ? b : b > lim ? a : Math.abs(a - lane) < Math.abs(b - lane) ? a : b;
    }
  }
  it.lat += clamp(lane - it.lat, -2.6 * dt, 2.6 * dt);
  it.s += it.v * it.dir * dt;
  if (it.s < 0 || it.s > e.len) {
    // on to the next road, or back the way it came
    const over = it.s < 0 ? -it.s : it.s - e.len, opt = nodeOptions(it.ei, it.dir).def;
    const side = it.lat * it.dir;
    if (opt) {
      const to = active.get(opt.edge);
      if (to && rec) { rec.items.splice(rec.items.indexOf(it), 1); to.items.push(it); it.ei = opt.edge; it.dir = opt.dir; }
      else if (!to) { it.gone = true; return; }   // off down a road the truck isn't near
    } else it.dir = -it.dir;
    it.lane = clamp(it.lane, 1.8, edges[it.ei].w / 2 - 2);
    it.s = it.dir > 0 ? over : edges[it.ei].len - over;
    it.lat = side * it.dir;
  }
  // settle onto the line, so corners come out round
  const ox = it.x, oy = it.y;
  placeItem(it);
  const k = Math.min(1, dt * 7);
  it.x = lerp(ox, it.x, k); it.y = lerp(oy, it.y, k);
  if (it.v > 0.5) it.face = wrapAng(it.face + wrapAng(Math.atan2(it.ex * it.dir, it.ey * it.dir) - it.face) * Math.min(1, dt * 5));
  it.up = lerp(it.up || 0, up, Math.min(1, dt * 8));
  it.mesh.position.set(it.x, it.up + (it.v > 1 ? Math.abs(Math.sin(t * 14 + it.variant)) * 0.07 : 0), -it.y);
  it.mesh.rotation.y = -it.face;
  if (near < 90 * 90 && it.v > 3) {
    it.puff = (it.puff || 0) - dt;
    if (it.puff <= 0) { it.puff = 0.14; emit(it.x - hx * 1.4, 0.3 + it.up, -(it.y - hy * 1.4), -hx * 2, 1.6, hy * 2, 0.5); }
    if (near < 50 * 50 && !it.buzzed) { it.buzzed = true; SFX.fx("sled"); }
  }
}

function updateItems(dt, t) {
  sledD = Infinity;
  const sTruck = truck.dir > 0 ? truck.u : edges[truck.ei].len - truck.u;
  for (const it of items) {
    if (it.fly && it.fly.bed) {
      const f = it.fly;
      f.t += dt;
      const u = Math.min(1, f.t / f.T);
      const slot = bedSlot(bedGifts.length);
      const l = lerp(f.l0, slot[0], u), fw = lerp(f.f0, -slot[2], u);
      const z = lerp(0.3, slot[1], u) + 7 * Math.sin(Math.PI * u);
      const c = Math.cos(truck.yaw), sn = Math.sin(truck.yaw);
      it.x = truck.x + sn * fw + c * l; it.y = truck.y + c * fw - sn * l;
      it.mesh.position.set(it.x, z, -it.y);
      it.mesh.rotation.x += f.spin * dt * (1 - u);
      it.mesh.rotation.z += f.spin * 0.6 * dt * (1 - u);
      if (u >= 1) {
        it.fly = null;
        landInBed(it.mesh);
      }
      continue;
    }
    if (it.fly) {
      const f = it.fly;
      f.t += dt;
      it.x += f.vx * dt; it.y += f.vy * dt;
      f.vz -= 18 * dt;
      let z = it.mesh.position.y + f.vz * dt;
      if (z < 0) {
        z = 0;
        if (f.leap) { f.vz = 0; f.vx *= 0.97; f.vy *= 0.97; }
        else { f.vz = -f.vz * 0.3; f.vx *= 0.6; f.vy *= 0.6; f.spin *= 0.5; }
      }
      it.mesh.position.set(it.x, z, -it.y);
      if (f.leap) {
        it.mesh.rotation.y = -it.face;
        it.mesh.position.y = f.sit ? Math.max(f.sit, z + f.sit) : z + (z === 0 ? Math.abs(Math.sin(f.t * 10)) * 0.3 : 0);
      } else {
        it.mesh.rotation.x += f.spin * dt;
        it.mesh.rotation.z += f.spin * 0.7 * dt;
      }
      if (f.t > (f.leap ? 3 : 2.2) && it.mesh.parent) scene.remove(it.mesh);
      continue;
    }
    if (!it.alive) continue;
    if (it.kind === "snowmobile") { updateSled(it, dt, t); if (it.gone) { it.alive = false; scene.remove(it.mesh); } continue; }
    if (it.kind === "golden" || it.kind === "gas") {
      it.mesh.rotation.y = t * 1.5;
      it.mesh.position.y = 0.25 + Math.sin(t * 3 + it.s) * 0.2;
    }
    const hz = it.hz;
    if (!hz) continue;
    const e = edges[it.ei];
    if (hz.state === "wait") {
      if ((truck.free || it.ei === truck.ei) && state === "play") {
        const d = truck.free ? (it.x - truck.x) * Math.sin(truck.yaw) + (it.y - truck.y) * Math.cos(truck.yaw) : (it.s - sTruck) * truck.dir;
        if (truck.free && Math.hypot(it.x - truck.x, it.y - truck.y) > d + 12) { it.mesh.position.y = 0; continue; }
        const trigger = truck.speed * (it.kind === "kid" ? 2.6 : 2.2) + 10;
        if (d > 0 && d < trigger) {
          hz.state = "go";
          hz.speed = it.kind === "deer" ? 8 : it.kind === "dog" ? 7 : 5.5;
          warning = { text: it.kind === "deer" ? "⚠ DEER!" : it.kind === "dog" ? "⚠ DOG!" : "⚠ SLEDDER!", t: 1.6 };
          SFX.fx(it.kind === "dog" ? "bark" : it.kind === "kid" ? "wheee" : "snort");
        }
      }
      // idle: a little fidget
      it.mesh.position.y = it.kind === "dog" ? Math.abs(Math.sin(t * 6 + it.s)) * 0.15 : 0;
      continue;
    }
    if (hz.state === "go" || hz.state === "stopped") {
      const dirSign = -hz.side;   // run toward the other side
      if (hz.state === "stopped") {
        hz.t -= dt;
        if (hz.t <= 0) hz.state = "go";
      } else {
        it.lat += dirSign * hz.speed * dt;
        if (hz.stop && Math.sign(hz.stopLat - it.lat) !== dirSign) { hz.stop = false; hz.state = "stopped"; hz.t = 1.1; }
        if (Math.abs(it.lat) > e.w / 2 + 9 && Math.sign(it.lat) === dirSign) {
          hz.state = "done";
          if (!hz.dodged) { hz.dodged = true; stats.dodged++; }
        }
      }
      placeItem(it);
      const h = Math.atan2(it.ey * dirSign, -it.ex * dirSign);
      it.mesh.position.set(it.x, hz.state === "go" && it.kind !== "kid" ? Math.abs(Math.sin(t * 12)) * 0.25 : 0, -it.y);
      it.mesh.rotation.y = -h;
    }
  }
}

function update(dt, t) {
  if (state === "play" || state === "stall") {
    const parked = waiting();
    if (!parked) elapsed += dt;
    if (state === "play" && !parked) {
      fuel -= (0.55 + elapsed * 0.0025) * dt * (offRoad ? 2 : 1) * TT.fuel;
      if (fuel < 25) {
        lowFuelTimer -= dt;
        if (lowFuelTimer <= 0) { SFX.fx("lowFuel"); lowFuelTimer = 3; }
      }
      if (fuel <= 0) {
        fuel = 0;
        state = "stall";
        stallTimer = 0;
        setBanner("Out of fuel!", 3);
        SFX.fx("stall");
        panelHide();
      }
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) combo = rigFrom = 0;
      }
    } else if (state === "stall") {
      stallTimer += dt;
      if (stallTimer > 2.8) { endShift(); return; }
    }
    updateTruck(dt);
    activeTimer -= dt;
    if (activeTimer <= 0) { updateActiveEdges(); activeTimer = 0.25; }
    if (state === "play") {
      hitTest();
      // the big rig flattens whatever stands beside the road, or anywhere else
      if (bigRig && (truck.free || Math.abs(truck.lat) > edges[truck.ei].w / 2 - 1.5)) checkWrecks();
    }
    updateItems(dt, t);
    updateFans(dt, t);
    updatePlowing(dt);
    updateDebris(dt);
    SFX.drive(truck.speed, state === "play" ? (plowing.length ? 2.5 : 1) : 0);
    SFX.sleds(sledD, sledAway);
    if (state === "play") updateChurches(); else SFX.church(Infinity);
    SFX.rig(bigRig && state === "play");
  } else {
    updateItems(dt, t);
    updateDebris(dt);
  }
}

// ============================================================ the air horn: kids run out to the road
// Blowing the horn brings kids out of the houses just ahead. They run to the snowbank at the edge of
// the road and cheer as the plow goes by, and some throw snowballs at the truck. They stay off the
// road, so they never get in the way, and a snowball that hits splats on the screen for a moment.
const HORN_COOLDOWN = 0;   // blow it as often as you like
let hornTimer = 0;
// each blast of the horn cheers once, when its first kid reaches the edge of the road
let hornBlast = 0, cheeredBlast = 0;
const fans = [], snowballs = [], splats = [];
const snowballGeo = (() => { const b = new Builder(); b.add(T.sph, 0, 0, 0, 0.32, 0.32, 0.32, SNOW); return b.geometry(); })();

function clearFans() {
  for (const f of fans) scene.remove(f.mesh);
  for (const s of snowballs) scene.remove(s.mesh);
  fans.length = 0; snowballs.length = 0; splats.length = 0;
  hornTimer = 0;
}

function addFan(x, y, tx, ty, variant) {
  if (fans.length > 40) {
    // the oldest kids head home to make room
    scene.remove(fans[0].mesh);
    fans.shift();
  }
  const mesh = new THREE.Mesh(kindGeo("fan", variant), matSolid);
  mesh.position.set(x, 0, -y);
  scene.add(lift(mesh));
  fans.push({
    mesh, x, y, tx, ty, state: "run", t: 0, phase: Math.random() * TAU,
    blast: hornBlast, thrower: Math.random() < 0.55, throws: 1 + Math.floor(Math.random() * 3), nextThrow: 0.6 + Math.random() * 1.2,
    speed: 4 + Math.random() * 1.5,
  });
}

function blowHorn() {
  if (state !== "play" || paused || hornTimer > 0) return;
  hornTimer = HORN_COOLDOWN;
  hornBlast++;
  SFX.fx("airhorn");
  shake = Math.max(shake, 0.15);
  // houses on this road and the roads just ahead, 90-260 m up the road, so the kids are waiting out front
  const e = edges[truck.ei];
  const sTruck = truck.dir > 0 ? truck.u : e.len - truck.u;
  const picks = [];
  for (const hi of e.houses) {
    const d = (H[hi * HS + 4] - sTruck) * truck.dir;
    if (d > 90 && d < 260) picks.push(hi);
  }
  const fxT = Math.sin(truck.yaw), fyT = Math.cos(truck.yaw);
  if (truck.free) {
    // off the road: from the houses somewhere out in front
    picks.length = 0;
    housesNear(truck.x, truck.y, 220, (hi) => {
      const dx = H[hi * HS] - truck.x, dy = H[hi * HS + 1] - truck.y, d = Math.hypot(dx, dy);
      if (d > 70 && d < 220 && dx * fxT + dy * fyT > d * 0.75) picks.push(hi);
    });
  } else if (e.len - truck.u < 260) {
    for (const o of getAhead().list) {
      const oe = edges[o.edge];
      for (const hi of oe.houses) {
        const s = H[hi * HS + 4], d = o.dir > 0 ? s : oe.len - s;
        const total = d + (e.len - truck.u);
        if (total > 90 && total < 260) picks.push(hi);
      }
    }
  }
  picks.sort(() => Math.random() - 0.5);
  let n = 0;
  for (const hi of picks.filter((h) => !wrecked.has("h" + h)).slice(0, 6)) {
    const o = hi * HS, he = edges[H[o + 3]], side = H[o + 5];
    const ang = H[o + 2];
    // out of the front door ...
    const fx0 = H[o] + Math.sin(ang) * 6, fy0 = H[o + 1] + Math.cos(ang) * 6;
    // ... to the snowbank beside the mailbox
    edgeAt(he, H[o + 4], tmpA);
    const kids = 1 + (Math.random() < 0.6 ? 1 : 0) + (Math.random() < 0.25 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const lat = -side * (he.w / 2 + 2.2 + Math.random() * 1.2), along = (k - (kids - 1) / 2) * 1.6 + (Math.random() - 0.5);
      const tx = tmpA[0] + tmpA[3] * lat + tmpA[2] * along, ty = tmpA[1] - tmpA[2] * lat + tmpA[3] * along;
      addFan(fx0 + (Math.random() - 0.5) * 2, fy0 + (Math.random() - 0.5) * 2, tx, ty, (hi + k) % 4);
      n++;
    }
  }
  // out in the country, a couple of kids come running across the fields anyway
  if (n === 0) {
    const dist = 140 + Math.random() * 80;
    if (truck.free) {
      for (const side of [-1, 1]) {
        const x = truck.x + fxT * dist, y = truck.y + fyT * dist;
        addFan(x + fyT * side * 34, y - fxT * side * 34, x + fyT * side * 9, y - fxT * side * 9, side > 0 ? 2 : 3);
      }
    } else if (dist < e.len - truck.u) {
      const sK = sTruck + dist * truck.dir;
      edgeAt(e, sK, tmpA);
      for (let k = 0; k < 2; k++) {
        const side = k ? 1 : -1;
        const lat = side * (e.w / 2 + 2.4);
        addFan(tmpA[0] + tmpA[3] * side * 30, tmpA[1] - tmpA[2] * side * 30, tmpA[0] + tmpA[3] * lat, tmpA[1] - tmpA[2] * lat, k + 2);
      }
    }
  }
}

function throwSnowball(f) {
  const T0 = 0.85 + Math.random() * 0.25;
  const fx = Math.sin(truck.yaw), fy = Math.cos(truck.yaw);
  // aim where the truck will be, give or take a few meters: some hit, some miss
  const miss = Math.random() < 0.35 ? 2.5 + Math.random() * 3 : Math.random() * 1.0;
  const ma = Math.random() * TAU;
  const px = truck.x + fx * truck.speed * T0 + Math.cos(ma) * miss, py = truck.y + fy * truck.speed * T0 + Math.sin(ma) * miss;
  const z0 = 1.5, z1 = 2.2, g = 18;
  const s = {
    mesh: new THREE.Mesh(snowballGeo, matSolid), x: f.x, y: f.y, z: z0,
    vx: (px - f.x) / T0, vy: (py - f.y) / T0, vz: (z1 - z0) / T0 + 0.5 * g * T0, t: 0,
  };
  s.mesh.position.set(s.x, s.z, -s.y);
  scene.add(lift(s.mesh));
  snowballs.push(s);
  SFX.fx("whoosh");
}

function updateFans(dt, t) {
  if (hornTimer > 0) hornTimer -= dt;
  for (let i = fans.length - 1; i >= 0; i--) {
    const f = fans[i];
    f.t += dt;
    const dxT = truck.x - f.x, dyT = truck.y - f.y, dTruck = Math.hypot(dxT, dyT);
    // the truck is coming right at them: they dive aside, and the plow never touches them
    const fF = -(dxT * Math.sin(truck.yaw) + dyT * Math.cos(truck.yaw)), fL = -(dxT * Math.cos(truck.yaw) - dyT * Math.sin(truck.yaw));
    const safe = 2.5 * plowK + 1.4;
    if (fF > -6 && fF < 26 && Math.abs(fL) < safe) {
      const side = fL >= 0 ? 1 : -1, step = fF < 10 ? safe - Math.abs(fL) : Math.min(safe - Math.abs(fL), 9 * dt);
      const mx = Math.cos(truck.yaw) * side, my = -Math.sin(truck.yaw) * side;
      f.x += mx * step; f.y += my * step; f.tx = f.x; f.ty = f.y;
      f.mesh.rotation.y = -Math.atan2(mx, my);
      f.mesh.position.set(f.x, Math.abs(Math.sin(f.t * 15 + f.phase)) * 0.3, -f.y);
    } else if (f.state === "run") {
      const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy);
      // the cheer goes up as the first kid of this blast gets to the snowbank
      if (d < 2.5 && f.blast > cheeredBlast) { cheeredBlast = f.blast; SFX.fx("cheer"); }
      if (d < 0.3) f.state = "cheer";
      else {
        const step = Math.min(d, f.speed * dt);
        f.x += (dx / d) * step; f.y += (dy / d) * step;
        f.mesh.rotation.y = -Math.atan2(dx, dy);
        f.mesh.position.set(f.x, Math.abs(Math.sin(f.t * 13 + f.phase)) * 0.22, -f.y);
      }
    } else {
      // face the truck, jump up and down, and maybe let a snowball fly
      f.mesh.rotation.y = -Math.atan2(dxT, dyT);
      f.mesh.position.set(f.x, Math.max(0, Math.sin(t * 9 + f.phase)) * 0.45, -f.y);
      if (f.thrower && f.throws > 0 && state === "play") {
        f.nextThrow -= dt;
        // only toward a truck that's coming, not one that's gone by
        const ahead = dxT * Math.sin(truck.yaw) + dyT * Math.cos(truck.yaw) < 0;
        if (f.nextThrow <= 0 && dTruck > 7 && dTruck < 45 && ahead) {
          throwSnowball(f);
          f.throws--;
          f.nextThrow = 1.1 + Math.random() * 0.9;
        }
      }
    }
    // gone once the truck is well past them, or after a while
    const behind = dxT * Math.sin(truck.yaw) + dyT * Math.cos(truck.yaw) > 0;
    if ((behind && dTruck > 70) || f.t > 40) {
      scene.remove(f.mesh);
      fans.splice(i, 1);
    }
  }
  for (let i = snowballs.length - 1; i >= 0; i--) {
    const s = snowballs[i];
    s.t += dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.vz -= 18 * dt; s.z += s.vz * dt;
    s.mesh.position.set(s.x, s.z, -s.y);
    let done = false;
    // splat on the truck's windshield (it's the camera's view too)
    if (s.vz < 0 && s.z < 3.6 && s.z > 0.6 && Math.hypot(s.x - truck.x, s.y - truck.y) < 2.8) {
      splats.push({ x: 0.2 + Math.random() * 0.6, y: 0.2 + Math.random() * 0.5, r: 7 + Math.random() * 7, t: 0, seed: Math.random() * 1000 | 0 });
      popup("SPLAT!", truck.x, truck.y, "#ffffff", false);
      SFX.fx("splat");
      burstAt(s.x, s.y, 14, 2.5);
      done = true;
    } else if (s.z <= 0) {
      burstAt(s.x, s.y, 8, 1.8);
      done = true;
    }
    if (done) {
      scene.remove(s.mesh);
      snowballs.splice(i, 1);
    }
  }
}

// snowball splats on the screen: lumpy white blobs that slide down and fade
function drawSplats(g, dt) {
  for (let i = splats.length - 1; i >= 0; i--) {
    const s = splats[i];
    s.t += dt;
    if (s.t > 2.2) { splats.splice(i, 1); continue; }
    if (s.t > 1.6 && Math.floor(s.t * 14) % 2) continue;
    const cx = Math.round(s.x * lw), cy = Math.round(s.y * lh + s.t * 6), r = Math.round(s.r);
    const rnd = mulberry32(s.seed);
    for (let y = -r - 3; y <= r + 3; y++) {
      for (let x = -r - 3; x <= r + 3; x++) {
        const a = Math.atan2(y, x), wob = r * (0.75 + 0.35 * Math.sin(a * 5 + s.seed) + 0.15 * Math.sin(a * 11 + s.seed * 2));
        const d = Math.hypot(x, y);
        if (d <= wob) {
          g.fillStyle = d > wob - 1.2 ? "#b9c6dc" : (x + y) % 5 === 0 && d < wob * 0.5 ? "#ffffff" : "#eef3fa";
          g.fillRect(cx + x, cy + y, 1, 1);
        }
      }
    }
    // a few drips
    for (let k = 0; k < 3; k++) {
      const dx = Math.round((rnd() - 0.5) * r * 1.2), len = 2 + Math.round(rnd() * 5 + s.t * 5);
      g.fillStyle = "#e4ebf5";
      g.fillRect(cx + dx, cy + Math.round(r * 0.6), 2, len);
    }
  }
}

// the HORN button: a big pixel-art button at the bottom of the screen
const hornBtn = document.getElementById("horn-btn");
const hornCanvas = document.createElement("canvas");
hornBtn.textContent = "";
hornBtn.append(hornCanvas);
let hornDrawn = "";
function drawHornButton() {
  const ready = hornTimer <= 0;
  const key = `${ready}${PIX}`;
  if (key === hornDrawn) return;
  hornDrawn = key;
  const c = hornCanvas;
  c.width = textWidth("HORN", 2) + 16; c.height = 26;
  const g = c.getContext("2d");
  pxBox(g, 1, 1, c.width - 2, c.height - 2, ready ? "#c0443a" : "#5a3a40", "#ffffff", "#1b1b26");
  g.fillStyle = ready ? "#e0705a" : "#6a4a50"; g.fillRect(3, 3, c.width - 6, 2);
  pxText(g, "HORN", c.width / 2, 7, ready ? "#ffffff" : "#b8a0a6", { scale: 2, align: "center", shadow: ready ? "#7c2a20" : false });
  pxCss(c, PIX);   // thumb-sized, even where the labels are smaller
}
hornBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); blowHorn(); });
hornBtn.addEventListener("click", (e) => e.preventDefault());

// ============================================================ camera and frame
let chunkTimer = 0, signTimer = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let titleAngle = 0;
let testLook = null;   // for tests: [angle round the truck, distance, height] to look at it from
function placeCamera(dt, t) {
  if (testLook) {
    const [a, d, h] = testLook, y = truck.yaw + a;
    camera.position.set(truck.x + Math.sin(y) * d, truck.gh + h, -(truck.y + Math.cos(y) * d));
    camera.lookAt(truck.x, truck.gh + 1.4, -truck.y);
  } else if (state === "title" || state === "loading") {
    titleAngle += dt * 0.12;
    const [hx, hy] = M.home >= 0 ? homeXY() : [truck.x + Math.sin(truck.yaw) * 14, truck.y + Math.cos(truck.yaw) * 14];
    const mx = (hx + truck.x) / 2, my = (hy + truck.y) / 2;
    const a = truck.yaw + 0.7 + Math.sin(titleAngle) * 0.5;
    const gm = groundH(mx, my), cx = mx + Math.sin(a) * 34, cy = my + Math.cos(a) * 34;
    camera.position.set(cx, Math.max(gm, groundH(cx, cy)) + 12 + Math.sin(titleAngle * 0.7) * 2, -cy);
    camera.lookAt(mx, gm + 3, -my);
  } else {
    camYaw = wrapAng(camYaw + wrapAng(truck.yaw - camYaw) * Math.min(1, dt * 3));
    const fx = Math.sin(camYaw), fy = Math.cos(camYaw);
    // in the driveway it looks down over the roof of the house, then settles in behind the truck
    const dp = truck.depart, k = dp ? 1 - clamp(dp.s / (dp.dist + 4), 0, 1) : 0, back = 10.5 - 1.5 * k;
    camPos.set(truck.x - fx * back, truck.gh + 6.4 + 6.1 * k, -(truck.y - fy * back));
    if (waiting() && camera.position.distanceTo(camPos) > 6) camera.position.copy(camPos);   // cut to it, don't fly through the house
    camera.position.lerp(camPos, Math.min(1, dt * 8));
    if (shake > 0) {
      shake -= dt;
      camera.position.x += (Math.random() - 0.5) * shake * 1.2;
      camera.position.y += (Math.random() - 0.5) * shake * 0.8;
    }
    // on hills, never down in the snow behind the truck over a crest
    if (TER) camera.position.y = Math.max(camera.position.y, standH(camera.position.x, -camera.position.z) + 2);
    camLook.set(truck.x + fx * 24, truck.gh + 0.6, -(truck.y + fy * 24));
    camera.lookAt(camLook);
  }
  sky.position.copy(camera.position);
  stars.position.copy(camera.position);
  moon.position.copy(camera.position).addScaledVector(moonDir, 1250);
  moon.lookAt(camera.position);
  // turn the crescent so its lit edge faces the sun
  const sv = sunDir.clone().applyQuaternion(tmpQ.copy(moon.quaternion).invert());
  moon.rotateZ(Math.atan2(sv.y, sv.x));
  void t;
}

let last = performance.now();
// how far dusk has gone, 0 to 1: it deepens over the first 170 s of a shift
const nightNow = () => state === "play" || state === "stall" || state === "summary" || (state === "pick" && elapsed > 0) ? 0.12 + 0.88 * clamp(elapsed / 170, 0, 1) : 0.42;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  const t = now / 1000;
  const portraitPhone = isPhone && innerHeight > innerWidth;
  if (portraitPhone && state === "play" && !paused) pause(true);
  if (!paused) update(dt, t);

  const night = nightNow();
  setNight(/[?&]night\b/.test(Q) ? 1 : night);

  // beacons flash
  const flash = (Math.floor(t * 3.2) % 2 === 0);
  beaconMats[0].color.setHex(flash ? 0xffb020 : 0x4a2c00);
  beaconMats[1].color.setHex(flash ? 0x4a2c00 : 0xffb020);
  beaconLight.intensity = 0.25 + 0.55 * Math.abs(Math.sin(t * 10));

  placeCamera(dt, t);
  // place names that would fill the view, or whose building is down, are hidden
  for (const c of chunks.values()) for (const q of c.sprites) q.visible = !wrecked.has(q.userData.id) && (q.userData.sign || Math.hypot(q.position.x - camera.position.x, q.position.z - camera.position.z) > (waiting() ? 90 : 24));
  chunkTimer -= dt;
  if (chunkTimer <= 0) { updateChunks(truck.x, truck.y, 1); chunkTimer = 0.12; }
  signTimer -= dt;
  if (signTimer <= 0) { updateSigns(truck.x, truck.y); signTimer = 0.5; }
  if (!paused) { updateParticles(dt); updateSmoke(dt); updateBarrels(t); updateHearths(dt, t); updatePort(dt, t); updateHermit(dt, t); updateFlakes(dt, t); }
  lightUniforms.uTime.value = t;
  renderer.setRenderTarget(rt);
  for (const o of lifted) { if (o.parent !== scene) { lifted.delete(o); continue; } o.userData.gl = restH(o.position.x, -o.position.z, o.userData.item); o.position.y += o.userData.gl; }
  renderer.render(scene, camera);
  for (const o of lifted) o.position.y -= o.userData.gl;
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCam);
  drawHud(paused ? 0 : dt);

}

// ============================================================ start up
function boot() {
  resize();
  updateChunks(...homeXY(), 999);   // home first: the truck starts in its driveway
  const remembered = startAt;
  startAt = 0; resetTruck(); startAt = remembered;   // the title screen always shows home
  setNight(0.42);
  updateSigns(truck.x, truck.y);
  const homeChunk = chunks.size;
  void homeChunk;
  state = "title";
  showScreen("title");
  camera.position.set(truck.x + 30, 12 + groundH(truck.x + 30, truck.y), -truck.y);
  requestAnimationFrame((n) => { last = n; frame(n); });
  if (/[?&]autostart\b/.test(Q)) startShift();
  // just switched towns from the start page: straight to the chosen start, ready to roll. The browser keeps
  // the sound off until the next tap or key, which the ready screen waits for anyway (see unlockSound)
  else {
    let back = null;
    try { back = sessionStorage.getItem("plowtime-goto"); sessionStorage.removeItem("plowtime-goto"); } catch (e) { /* no matter */ }
    if (back === "start") startShift();
    else if (back === "pick") { titlePage = 1; showPick("start"); }
  }
  if (/[?&]elapsed=(\d+)/.test(Q)) elapsed = +RegExp.$1;
  // a handle for testing from the browser console
  window.PLOWTIME = { VERSION, nodeOptions, poles: chunkPoles, trails: trailCache, blds, bldDist, chunks, portLane, portSite, get portFound() { return portFound; }, portFolk, portMove, hermit, metHermits, chunkTrails, shackAt, trailOpen, inLake, get items() { return items; }, truck, edges, nodes, get state() { return state; }, choose, startShift, set fuel(v) { fuel = v; }, get horn() { return { fans: fans.length, snowballs: snowballs.length, splats: splats.length }; },
    get bed() { return bedGifts.length; }, setTruck: (t, c) => setTruck(TRUCK_TYPES.find((x) => x.id === t) || TT, TRUCK_COLORS.find((x) => x.id === c) || TC), get truckType() { return TT.id + " " + TC.id; }, get vOn() { return vOn; }, set look(v) { testLook = v; }, signPos: (n) => signs.has(n) ? [signs.get(n).position.x, -signs.get(n).position.z] : null, bigRig: earnBigRig, get rig() { return bigRig; }, get rigRoadT() { return rigRoadT; }, get combo() { return combo; }, landAt, nearestRoad, pickStart: (i) => { if (state === "pick") startShift(i); }, pickItem, pickList, P, standH, restH, get depart() { return truck.depart; }, get elapsed() { return elapsed; }, get plowK() { return plowK; }, set combo(v) { combo = v; comboTimer = 6; },
    get sky() { const ms = SKY.clock(nightNow()), m = SKY.moon(ms), s = SKY.sun(ms), d = (v) => +(v * 180 / Math.PI).toFixed(1); return { sunset: new Date(SKY.sunset).toISOString(), clock: new Date(ms).toISOString(), moonAz: d(m.az), moonAlt: d(m.alt), sunAz: d(s.az), sunAlt: d(s.alt), shown: moon.visible, opacity: +moon.material.opacity.toFixed(2) }; },
    get info() { return { calls: renderer.info.render, crops: flatCrops.size, signs: signDown.size, fans: fans.map((f) => [f.x, f.y]), tris: [...chunks.values()].reduce((a, c) => a + (c.m1 ? c.m1.geometry.attributes.position.count : 0) + (c.crop && c.crop.mesh ? c.crop.mesh.geometry.attributes.position.count : 0), 0) }; },
    get offRoad() { return offRoad; }, get fuel() { return fuel; }, get score() { return score; },
    get wrecks() { return { wrecked: wrecked.size, debris: debris.length, collapsing: collapsing.length, stats: { b: stats.wrecked, t: stats.trees } }; },
    // drop something on the road just ahead of the truck, in its path
    spawn(kind, ahead = 30, more = {}) {
      const e = edges[truck.ei], sT = truck.dir > 0 ? truck.u : e.len - truck.u;
      if (!active.has(truck.ei)) genEdge(truck.ei);
      const extra = kind in DRIFT_SIZE ? { spanL: Math.ceil(e.w / 2 + 1.2), spanR: Math.ceil(e.w / 2 + 1.2) + 6 } : {};
      active.get(truck.ei).items.push(makeItem(kind, truck.ei, sT + ahead * truck.dir, kind in DRIFT_SIZE ? 0 : truck.lat * truck.dir, 0, { ...extra, ...more }));
    } };
}
// give the "Loading" card a chance to paint before the heavy first build
setTimeout(boot, 30);
})();
