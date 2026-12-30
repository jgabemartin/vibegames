// Survival!: the hand-drawn map. During a run it shows only what the player has seen, placed where
// they believe it is. The debrief shows the true map. Both have red contour lines and can be zoomed and dragged.
const MapView = (() => {
  const TONE = { F: [94, 122, 84], f: [139, 160, 112], c: [176, 170, 116], m: [203, 201, 146], r: [178, 168, 152], h: [171, 160, 124], w: [142, 156, 136], l: [126, 164, 178], o: [150, 186, 200], b: [214, 208, 186], v: [208, 196, 172] };
  const INK = "#2f3a34";
  const RED = "214,28,20", FT = 3.28084, MAX = 90; // MAX: the closest zoom, in pixels to a map square
  const views = new WeakMap(); // each canvas's zoom, and the point it's centered on (null: whatever fits)

  // Smooth contour lines through the squares given, as { feet: [x1, y1, x2, y2, ...] } in map squares.
  // Only seen squares count. Squares noted from different guesses of the player's position don't join up.
  function contours(L, cells, at, step) {
    const out = {}, memo = new Map(), SUB = cells.length > 500 ? 4 : 8; // finer curves when there are few squares to work through
    const node = (r, c, off) => { // the height at the middle of a square; just past the edge, the average of those beside it
      const key = r + "," + c + "," + off; let v = memo.get(key); if (v !== undefined) return v;
      const own = (a, b) => { const i = at(a, b); return i !== undefined && i - (a * L.n + b) === off ? L.elev[i] * FT : null; };
      v = own(r, c);
      for (let d = 1; v === null && d < 3; d++) { let t = 0, k = 0; for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) { const e = own(r + a, c + b); if (e !== null) { t += e; k++; } } if (k) v = t / k; }
      memo.set(key, v); return v;
    };
    const curve = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    for (const [r, c, i] of cells) {
      const off = i - (r * L.n + c), P = [];
      for (let y = 0; y <= SUB; y++) for (let x = 0; x <= SUB; x++) {
        const fy = r - 0.5 + y / SUB, fx = c - 0.5 + x / SUB, r0 = Math.floor(fy), c0 = Math.floor(fx);
        const row = (k) => curve(...[-1, 0, 1, 2].map((q) => node(r0 + k, c0 + q, off) ?? L.elev[i] * FT), fx - c0);
        P.push(curve(row(-1), row(0), row(1), row(2), fy - r0));
      }
      for (let y = 0; y < SUB; y++) for (let x = 0; x < SUB; x++) {
        const k = y * (SUB + 1) + x, h = [P[k], P[k + 1], P[k + SUB + 2], P[k + SUB + 1]], lo = Math.min(...h), hi = Math.max(...h);
        for (let ft = Math.ceil(lo / step) * step; ft <= hi; ft += step) {
          const cut = [];
          for (let e = 0; e < 4; e++) { const a = h[e], b = h[(e + 1) % 4]; if (a >= ft === b >= ft) continue; const t = (ft - a) / (b - a), q = [[t, 0], [1, t], [1 - t, 1], [0, 1 - t]][e]; cut.push(c + (x + q[0]) / SUB, r + (y + q[1]) / SUB); }
          if (cut.length >= 4) (out[ft] ??= []).push(...cut);
        }
      }
    }
    return out;
  }

  // Zoom buttons, the mouse wheel, pinching, dragging and keys. The debrief scrolls, so there the wheel needs Ctrl,
  // and one finger only drags the map once it's zoomed in
  function controls(cv, V) {
    const box = document.createElement("div"), bar = document.createElement("div"); box.className = "mapbox"; bar.className = "zoom";
    cv.replaceWith(box); box.append(cv, bar); cv.tabIndex = 0;
    const redraw = () => { V.wait ||= requestAnimationFrame(() => { V.wait = 0; paint(cv, V); }); };
    // Zoom by k, keeping the spot under (x, y) still
    const zoom = (k, x = cv.clientWidth / 2, y = cv.clientHeight / 2) => {
      const f = V.now; if (!f) return; const z = Math.max(V.truth ? 1 : 0.5, Math.min(Math.max(1, MAX / f.fit), V.z * k)), u = f.fit * z, dx = x - cv.clientWidth / 2, dy = y - cv.clientHeight / 2;
      V.mid = Math.abs(z - 1) < 0.01 ? null : [f.cx + dx / f.u - dx / u, f.cy + dy / f.u - dy / u]; V.z = V.mid ? z : 1; f.cx = V.mid ? V.mid[0] : f.cx; f.cy = V.mid ? V.mid[1] : f.cy; f.u = u; redraw();
    };
    const pan = (dx, dy) => { const f = V.now; if (!f || (V.truth && V.z === 1)) return; const lim = (v, a) => Math.max(a[0], Math.min(a[1], v)); f.cx = lim(f.cx - dx / f.u, f.xs); f.cy = lim(f.cy - dy / f.u, f.ys); V.mid = [f.cx, f.cy]; redraw(); };
    const fit = () => { V.z = 1; V.mid = null; redraw(); };
    for (const [text, name, go] of [["+", "Zoom in", () => zoom(1.5)], ["\u2212", "Zoom out", () => zoom(1 / 1.5)], ["Fit", "Fit the whole map", fit]]) { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.title = name; b.setAttribute("aria-label", name); b.onclick = go; bar.append(b); }
    cv.addEventListener("wheel", (e) => { if (V.truth && !e.ctrlKey) return; e.preventDefault(); const r = cv.getBoundingClientRect(); zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * 0.0022), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    const down = new Map();
    cv.addEventListener("pointerdown", (e) => { if (e.button) return; cv.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.clientX, e.clientY]); });
    cv.addEventListener("pointermove", (e) => {
      const was = down.get(e.pointerId); if (!was) return; const now = [e.clientX, e.clientY], other = [...down].find(([id]) => id !== e.pointerId)?.[1]; down.set(e.pointerId, now);
      if (!other) return pan(now[0] - was[0], now[1] - was[1]);
      const r = cv.getBoundingClientRect(), gap = (p) => Math.max(20, Math.hypot(p[0] - other[0], p[1] - other[1])); pan((now[0] - was[0]) / 2, (now[1] - was[1]) / 2); zoom(gap(now) / gap(was), (now[0] + other[0]) / 2 - r.left, (now[1] + other[1]) / 2 - r.top);
    });
    for (const k of ["pointerup", "pointercancel"]) cv.addEventListener(k, (e) => down.delete(e.pointerId));
    cv.addEventListener("dblclick", (e) => { const r = cv.getBoundingClientRect(); zoom(1.8, e.clientX - r.left, e.clientY - r.top); });
    cv.addEventListener("keydown", (e) => { const go = { "+": () => zoom(1.5), "=": () => zoom(1.5), "-": () => zoom(1 / 1.5), 0: fit, ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60) }[e.key]; if (go && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); go(); } });
  }

  // Real names, on what's drawn: every one on the true map as room allows, and otherwise only what has been seen, where the player
  // believes it is. Each tries a few spots, always in the same order, so names hold still while the map moves
  const WATER = "#1d5673";
  function names(g, S, truth, L, cells, at, { X, Y, u, W, H, busy }) {
    const where = new Map(cells.map(([r, c, i]) => [i, [r, c]])), rank = { peak: 0, lake: 1, creek: 2, pass: 3, falls: 4, road: 5 };
    const free = (q) => q[0] > 2 && q[1] > 2 && q[2] < W - 2 && q[3] < H - 2 && !busy.some((o) => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]);
    const write = (text, x, y, turn, color) => { g.save(); g.translate(x, y); g.rotate(turn); g.lineJoin = "round"; g.lineWidth = 4; g.strokeStyle = "rgba(240,232,208,.92)"; g.strokeText(text, 0, 4); g.fillStyle = color; g.fillText(text, 0, 4); g.restore(); };
    g.textAlign = "center";
    const size = ([k, , s]) => (k === "lake" || k === "creek" ? s.length : 0);
    for (const [kind, name, squares] of L.labels.slice().sort((a, b) => rank[a[0]] - rank[b[0]] || size(b) - size(a))) {
      const seen = squares.filter((i) => where.has(i) && (kind !== "road" || truth || S.tracks?.[i])); if (!seen.length || (kind === "road" && (squares.length < 8 || u < 7))) continue;
      const wet = kind === "lake" || kind === "creek"; g.font = `${wet ? "italic " : ""}${kind === "peak" ? 13 : 12}px Readout, Consolas, monospace`;
      const w = g.measureText(name).width / 2 + 3, spot = (i) => { const [r, c] = where.get(i); return [X(c + 0.5), Y(r + 0.5)]; };
      if (kind === "creek") { // along the water, turned to follow it
        if (seen.length < 2 && u < 30) continue;
        const flow = seen.slice().sort((a, b) => L.elev[b] - L.elev[a] || a - b);
        for (const f of [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95]) {
          const k = Math.floor(f * flow.length), i = flow[k], [x, y] = spot(i), d = L.down[i]; let turn = 0;
          if (d >= 0) { let e = d; for (let n = 0; n < 2 && L.down[e] >= 0; n++) e = L.down[e]; turn = Math.atan2(Math.floor(e / L.n) - Math.floor(i / L.n), (e % L.n) - (i % L.n)); if (turn > Math.PI / 2) turn -= Math.PI; if (turn < -Math.PI / 2) turn += Math.PI; }
          const cos = Math.abs(Math.cos(turn)), sin = Math.abs(Math.sin(turn)), a = w * cos + 7 * sin, b = w * sin + 7 * cos, q = [x - a, y - b, x + a, y + b];
          if (!free(q)) continue; busy.push(q); write(name, x, y, turn, WATER); break;
        }
        continue;
      }
      let x = 0, y = 0;
      if (kind === "lake") { for (const i of seen) { const p = spot(i); x += p[0] / seen.length; y += p[1] / seen.length; } [x, y] = seen.map(spot).sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0]; } else [x, y] = spot(seen[kind === "road" ? seen.length >> 1 : 0]);
      const put = [[x, kind === "lake" ? y : y - 15], [x, y + 17], [x + w + 10, y], [x - w - 10, y], [x, y - 17]].find(([a, b]) => free([a - w, b - 7, a + w, b + 8])); if (!put) continue;
      busy.push([put[0] - w, put[1] - 7, put[0] + w, put[1] + 8]);
      if (kind !== "lake" && kind !== "road") { // a white-topped triangle for a peak, two curves for a pass, falling lines for a waterfall
        busy.push([x - 6, y - 7, x + 6, y + 6]); g.lineWidth = 1.6; g.strokeStyle = kind === "falls" ? WATER : INK; g.fillStyle = "#fffaf0"; g.beginPath();
        if (kind === "peak") { g.moveTo(x, y - 6); g.lineTo(x + 6, y + 5); g.lineTo(x - 6, y + 5); g.closePath(); g.fill(); } else if (kind === "pass") { g.arc(x - 7, y, 5, -0.9, 0.9); g.moveTo(x + 7 - 5 * Math.cos(0.9), y + 5 * Math.sin(0.9)); g.arc(x + 7, y, 5, Math.PI - 0.9, Math.PI + 0.9); } else for (const k of [-3, 0, 3]) { g.moveTo(x + k, y - 5); g.lineTo(x + k, y + 5); }
        g.stroke();
      }
      write(name, ...put, 0, wet || kind === "falls" ? WATER : INK);
    }
  }

  function draw(cv, S, truth) {
    let V = views.get(cv); if (!V) { views.set(cv, V = { z: 1, mid: null, truth: !!truth, lines: {} }); controls(cv, V); }
    const here = S.believed.x + "," + S.believed.y;
    if (V.run !== S.seed) { V.z = 1; V.mid = null; } else if (V.here !== here && V.z !== 1) { const c = Engine.loc(S).cell; V.mid = [S.believed.x / c, S.believed.y / c]; } // a new run starts fitted; a move brings a zoomed map back to the player
    V.run = S.seed; V.here = here; V.S = S; V.lines = {}; paint(cv, V);
  }
  function paint(cv, V) {
    const S = V.S, truth = V.truth;
    const L = Engine.loc(S), g = cv.getContext("2d"), dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#e6dcc0"; g.fillRect(0, 0, W, H);
    // Frame the part that's been explored, or everything for the true map
    let x0 = 0, y0 = 0, n = L.n;
    const keys = Object.keys(S.seen).map((k) => k.split(",").map(Number)), me = { r: S.believed.y / L.cell, c: S.believed.x / L.cell };
    if (!truth) {
      const rs = keys.map((k) => k[0]).concat(me.r), cs = keys.map((k) => k[1]).concat(me.c), span = Math.max(Math.max(...rs) - Math.min(...rs), Math.max(...cs) - Math.min(...cs)) + 4;
      n = Math.max(12, Math.min(L.n, span)); y0 = (Math.max(...rs) + Math.min(...rs) + 1 - n) / 2; x0 = (Math.max(...cs) + Math.min(...cs) + 1 - n) / 2;
    }
    const fit = Math.min(W, H) / n, u = Math.min(fit * V.z, Math.max(fit, MAX)), [cx, cy] = V.mid || [x0 + n / 2, y0 + n / 2]; x0 = cx; y0 = cy;
    const reach = (k) => (truth ? [0, L.n] : [Math.min(...keys.map((q) => q[k])), Math.max(...keys.map((q) => q[k])) + 1]);
    V.now = { fit, u, cx, cy, xs: reach(1), ys: reach(0) }; cv.style.touchAction = truth && V.z === 1 ? "pan-y" : "none"; cv.style.cursor = truth && V.z === 1 ? "" : "grab";
    const ox = W / 2, oy = H / 2, X = (c) => ox + (c - x0) * u, Y = (r) => oy + (r - y0) * u, M = (p) => [X((p.x ?? p[0]) / L.cell), Y((p.y ?? p[1]) / L.cell)];
    const cells = truth ? Array.from({ length: L.n * L.n }, (_, i) => [Math.floor(i / L.n), i % L.n, i]) : keys.map(([r, c]) => [r, c, S.seen[r + "," + c]]);
    const at = truth ? (r, c) => (r >= 0 && c >= 0 && r < L.n && c < L.n ? r * L.n + c : undefined) : (r, c) => S.seen[r + "," + c];
    for (const [r, c, i] of cells) {
      if (X(c + 1) < 0 || X(c) > W || Y(r + 1) < 0 || Y(r) > H) continue;
      const tr = Math.floor(i / L.n), tc = i % L.n, e = L.elev[i], shade = Math.max(-1, Math.min(1, ((L.elev[Math.min(L.n * L.n - 1, i + L.n)] ?? e) - e + ((tc + 1 < L.n ? L.elev[i + 1] : e) - e)) / 120));
      const k = truth && !S.seenTrue[tr + "," + tc] ? 0.55 : 1, t = TONE[L.cover[tr][tc]].map((v) => Math.round((v + shade * -26) * k + [230, 220, 192][0] * (1 - k)));
      g.fillStyle = `rgb(${t})`; g.fillRect(X(c), Y(r), u + 0.6, u + 0.6);
      if (u > 9 && "Ff".includes(L.cover[tr][tc])) { g.fillStyle = "rgba(38,60,44,.45)"; for (let q = 0; q < (L.cover[tr][tc] === "F" ? 3 : 1); q++) { const a = X(c) + u * (0.25 + 0.25 * q), b = Y(r) + u * (0.35 + 0.3 * ((q + r) % 2)); g.beginPath(); g.moveTo(a, b - u * 0.17); g.lineTo(a + u * 0.1, b + u * 0.1); g.lineTo(a - u * 0.1, b + u * 0.1); g.fill(); } }
    }
    // Real buildings, as many as stand in each square, though not exactly where
    if (L.buildings && u > 6) for (const [r, c, i] of cells) { const n = Math.min(9, parseInt(L.buildings[Math.floor(i / L.n)][i % L.n], 36)); g.fillStyle = "rgba(60,52,44,.62)"; for (let k = 0; k < n; k++) { const a = Math.abs(Math.sin(i * 12.9 + k * 78.2) * 43758.5) % 1, b = Math.abs(Math.sin(i * 39.3 + k * 11.1) * 24634.6) % 1, z = Math.max(1.4, u * 0.075); g.fillRect(X(c) + u * (0.08 + 0.8 * a), Y(r) + u * (0.08 + 0.8 * b), z, z); } }
    // Red contour lines: every 100 feet up close, 200 or 400 from farther out, with every fifth one heavier and marked with its height
    const step = (u < 12 ? 400 : u < 24 ? 200 : 100) / (L.boat ? 10 : 1), // the lakeshore is nearly flat, so its lines are closer together
       lines = (V.lines[step] ??= contours(L, cells, at, step)), tags = [];
    g.lineCap = "round";
    for (const heavy of [false, true]) {
      g.strokeStyle = `rgba(${RED},${heavy ? 0.95 : truth ? 0.55 : 0.8})`; g.lineWidth = heavy ? (u < 12 ? 1.3 : 2) : truth ? 0.9 : 1.2; g.beginPath();
      for (const [ft, p] of Object.entries(lines)) if ((ft % (step * 5) === 0) === heavy) for (let k = 0; k < p.length; k += 4) {
        const a = X(p[k]), b = Y(p[k + 1]), a2 = X(p[k + 2]), b2 = Y(p[k + 3]);
        if (Math.max(a, a2) < 0 || Math.min(a, a2) > W || Math.max(b, b2) < 0 || Math.min(b, b2) > H) continue;
        g.moveTo(a, b); g.lineTo(a2, b2);
      }
      g.stroke();
    }
    // Heights are spread out over the whole map, not just the part in view, so they hold still while it's dragged
    const apart = 150 / u;
    for (const [ft, p] of Object.entries(lines)) if (ft % (step * 5) === 0) for (let k = 0; k < p.length; k += 4) if (!tags.some((t) => Math.hypot(t.x - p[k], t.y - p[k + 1]) < apart)) tags.push({ x: p[k], y: p[k + 1], ft, turn: Math.atan((p[k + 3] - p[k + 1]) / (p[k + 2] - p[k] || 1e-6)) });
    g.strokeStyle = "#3d7c9c"; g.lineCap = "round";
    for (const [r, c, i] of cells) { const s = +L.stream[Math.floor(i / L.n)][i % L.n], d = L.down[i]; if (!s || d < 0) continue; g.lineWidth = Math.max(1.2, u * 0.09 * s); g.beginPath(); g.moveTo(X(c + 0.5), Y(r + 0.5)); g.lineTo(X(c + 0.5 + (d % L.n) - (i % L.n)), Y(r + 0.5 + Math.floor(d / L.n) - Math.floor(i / L.n))); g.stroke(); }
    // Trails and roads the player has noticed, drawn where they think they are; all of them on the true map
    const spot = (i) => { const o = truth ? [0, 0] : S.tracks?.[i]; return o && [X((i % L.n) + 0.5 + o[0] / L.cell), Y(Math.floor(i / L.n) + 0.5 + o[1] / L.cell)]; };
    for (const [a, b, k] of L.tracks || []) { if (k === "p" && truth) continue; const p = spot(a), q = spot(b); if (!p || !q) continue; if (truth) { g.setLineDash([]); g.strokeStyle = "rgba(244,236,212,.75)"; g.lineWidth = k === "t" ? 3.4 : 4.4; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } g.strokeStyle = k === "t" ? "rgba(94,52,30,.9)" : "rgba(110,84,56,.85)"; g.lineWidth = k === "t" ? 1.4 : 2.4; g.setLineDash(k === "t" ? [3, 3] : []); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }
    g.setLineDash([]);
    // Plowed roads: yellow with a dark edge, as red is for contours
    if (truth) for (const [col, w] of [[INK, 3], ["#f4c531", 0]]) { g.strokeStyle = col; g.lineWidth = Math.min(9, Math.max(3, u * 0.24)) + w; g.beginPath(); for (const [a, b, k] of L.tracks || []) if (k === "p") { g.moveTo(...spot(a)); g.lineTo(...spot(b)); } if (!L.tracks) for (const r of L.roads) r.cells.forEach(([y, x], k) => (k ? g.lineTo(X(x + 0.5), Y(y + 0.5)) : g.moveTo(X(x + 0.5), Y(y + 0.5)))); g.stroke(); }
    const line = (pts, col, dash) => { if (pts.length < 2) return; g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(dash); g.beginPath(); pts.forEach((p, k) => { const [a, b] = M(p); k ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); g.setLineDash([]); };
    line(truth ? S.fullPath || S.path : S.trail, INK, truth ? [] : [5, 4]);
    g.font = '13px Readout, Consolas, monospace'; g.textAlign = "center";
    // Labels keep clear of the player, camps and each other
    const busy = [M(truth ? S.pos : S.believed), ...Object.values(S.sites).filter((s) => s.shelter.wind > 0.1 || s.fire > 0 || s.signal > 0.1).map(M)].map(([a, b]) => [a - 10, b - 10, a + 10, b + 10]);
    busy.push([0, 0, 36, 49], [0, H - 38, 130, H], [W - 54, 0, W, 152]);
    const tagAt = (x, y0, text) => { const w = g.measureText(text).width / 2 + 4; x = Math.max(w, Math.min(W - w, x)); const box = (y) => [x - w, y - 11, x + w, y + 4], hits = (y) => busy.some((o) => { const q = box(y); return q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]; }); const y = [y0, y0 - 28, y0 + 16, y0 - 44].find((v) => v > 12 && v < H - 4 && !hits(v)) ?? y0; busy.push(box(y)); g.fillStyle = "rgba(240,232,208,.88)"; g.fillRect(x - w, y - 11, w * 2, 15); g.fillStyle = INK; g.fillText(text, x, y); };
    for (const l of L.landmarks) {
      const p = truth ? { x: (l.c + 0.5) * L.cell, y: (l.r + 0.5) * L.cell } : S.found[l.id];
      if (!p) continue;
      const [a, b] = M(p); if (l.lit) { for (const [col, w] of [[INK, 7], ["#f4c531", 5]]) { g.fillStyle = col; g.beginPath(); g.moveTo(a - w - 1, b - 1); g.lineTo(a, b - w - 3); g.lineTo(a + w + 1, b - 1); g.lineTo(a + w - 1, b - 1); g.lineTo(a + w - 1, b + w); g.lineTo(a - w + 1, b + w); g.lineTo(a - w + 1, b - 1); g.fill(); } if (!truth || S.found[l.id] || u > 14) tagAt(a, b + 20, l.name.replace(/^an? /, "").replace(/ with .*| by .*|,.*/, "")); continue; }
      g.fillStyle = INK; g.beginPath(); g.moveTo(a, b - 6); g.lineTo(a + 5, b + 4); g.lineTo(a - 5, b + 4); g.fill();
      if (!truth || S.found[l.id] || u > 14) tagAt(a, b + 18, l.name.replace(/^an? /, ""));
    }
    for (const s of Object.values(S.sites)) {
      if (!(s.shelter.wind > 0.1 || s.fire > 0 || s.signal > 0.1)) continue;
      const [a, b] = M(s); g.lineWidth = 2; g.strokeStyle = INK; g.fillStyle = "#efe6cb";
      if (s.shelter.wind > 0.1) { g.beginPath(); g.moveTo(a - 8, b + 5); g.lineTo(a, b - 8); g.lineTo(a + 8, b + 5); g.closePath(); g.fill(); g.stroke(); }
      if (s.fire > 0) { g.fillStyle = "#d9622b"; g.beginPath(); g.arc(a + 11, b + 2, 4, 0, 7); g.fill(); }
      if (s.signal > 0.1) { g.strokeStyle = "#a83f2b"; g.beginPath(); g.moveTo(a - 17, b - 4); g.lineTo(a - 9, b + 4); g.moveTo(a - 9, b - 4); g.lineTo(a - 17, b + 4); g.stroke(); }
    }
    if (L.labels) names(g, S, truth, L, cells, at, { X, Y, u, W, H, busy });
    g.font = "11px Readout, Consolas, monospace"; g.textAlign = "center"; g.lineJoin = "round";
    for (const t of tags) {
      const a = X(t.x), b = Y(t.y), s = Number(t.ft).toLocaleString("en-US") + " ft", w = g.measureText(s).width / 2, dx = w * Math.abs(Math.cos(t.turn)) + 5 * Math.abs(Math.sin(t.turn)), dy = w * Math.abs(Math.sin(t.turn)) + 5 * Math.abs(Math.cos(t.turn));
      if (a < -30 || a > W + 30 || b < -30 || b > H + 30 || busy.some((o) => a - dx < o[2] && a + dx > o[0] && b - dy < o[3] && b + dy > o[1])) continue;
      g.save(); g.translate(a, b); g.rotate(t.turn); g.strokeStyle = "rgba(240,232,208,.9)"; g.lineWidth = 4; g.strokeText(s, 0, 4); g.fillStyle = `rgb(${RED})`; g.fillText(s, 0, 4); g.restore();
    }
    const [px, py] = M(truth ? S.pos : S.believed);
    if (!truth) { g.fillStyle = "rgba(31,79,163,.13)"; g.strokeStyle = "rgba(31,79,163,.75)"; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.arc(px, py, Math.max(10, (S.err / L.cell) * u), 0, 7); g.fill(); g.stroke(); g.setLineDash([]); }
    g.fillStyle = "#1f4fa3"; g.strokeStyle = "#f4ecd4"; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 6, 0, 7); g.fill(); g.stroke();
    // North arrow and scale
    g.font = '13px Readout, Consolas, monospace'; g.textAlign = "center";
    const half = 804.7 / L.cell * u, long = half < 50 ? 2 : 1;
    g.fillStyle = "rgba(240,232,208,.88)"; g.fillRect(6, 6, 28, 41); g.fillRect(6, H - 36, Math.max(half * long, 56) + 16, 30);
    g.fillStyle = INK; g.strokeStyle = INK; g.beginPath(); g.moveTo(20, 12); g.lineTo(26, 28); g.lineTo(20, 24); g.lineTo(14, 28); g.fill(); g.fillText("N", 20, 41);
    g.lineWidth = 2; g.beginPath(); g.moveTo(14, H - 12); g.lineTo(14 + half * long, H - 12); g.stroke(); g.textAlign = "left"; g.fillText(long === 2 ? "1 mile" : "½ mile", 14, H - 18);
  }
  return { draw };
})();
