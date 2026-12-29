// Survival!: the hand-drawn map. During a run it shows only what the player has seen, placed where
// they believe it is. The debrief shows the true map.
const MapView = (() => {
  const TONE = { F: [94, 122, 84], f: [139, 160, 112], c: [176, 170, 116], m: [203, 201, 146], r: [178, 168, 152], h: [171, 160, 124], w: [142, 156, 136], l: [126, 164, 178] };
  const INK = "#2f3a34";
  function draw(cv, S, truth) {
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
    const u = Math.min(W, H) / n, ox = (W - u * n) / 2, oy = (H - u * n) / 2, X = (c) => ox + (c - x0) * u, Y = (r) => oy + (r - y0) * u, M = (p) => [X((p.x ?? p[0]) / L.cell), Y((p.y ?? p[1]) / L.cell)];
    const cells = truth ? Array.from({ length: L.n * L.n }, (_, i) => [Math.floor(i / L.n), i % L.n, i]) : keys.map(([r, c]) => [r, c, S.seen[r + "," + c]]);
    const at = truth ? (r, c) => (r >= 0 && c >= 0 && r < L.n && c < L.n ? r * L.n + c : undefined) : (r, c) => S.seen[r + "," + c];
    for (const [r, c, i] of cells) {
      const tr = Math.floor(i / L.n), tc = i % L.n, e = L.elev[i], shade = Math.max(-1, Math.min(1, ((L.elev[Math.min(L.n * L.n - 1, i + L.n)] ?? e) - e + ((tc + 1 < L.n ? L.elev[i + 1] : e) - e)) / 120));
      const k = truth && !S.seenTrue[tr + "," + tc] ? 0.55 : 1, t = TONE[L.cover[tr][tc]].map((v) => Math.round((v + shade * -26) * k + [230, 220, 192][0] * (1 - k)));
      g.fillStyle = `rgb(${t})`; g.fillRect(X(c), Y(r), u + 0.6, u + 0.6);
      if (u > 9 && "Ff".includes(L.cover[tr][tc])) { g.fillStyle = "rgba(38,60,44,.45)"; for (let q = 0; q < (L.cover[tr][tc] === "F" ? 3 : 1); q++) { const a = X(c) + u * (0.25 + 0.25 * q), b = Y(r) + u * (0.35 + 0.3 * ((q + r) % 2)); g.beginPath(); g.moveTo(a, b - u * 0.17); g.lineTo(a + u * 0.1, b + u * 0.1); g.lineTo(a - u * 0.1, b + u * 0.1); g.fill(); } }
    }
    // Contour lines every 50 m (every 100 m and fainter on the true map, so trails stand out), between squares that have both been seen
    const gap = truth ? 100 : 50; g.strokeStyle = truth ? "rgba(94,66,38,.2)" : "rgba(94,66,38,.42)"; g.lineWidth = 1; g.beginPath();
    for (const [r, c, i] of cells) for (const [dr, dc] of [[0, 1], [1, 0]]) { const j = at(r + dr, c + dc); if (j !== undefined && Math.floor(L.elev[i] / gap) !== Math.floor(L.elev[j] / gap)) { if (dc) { g.moveTo(X(c + 1), Y(r)); g.lineTo(X(c + 1), Y(r + 1)); } else { g.moveTo(X(c), Y(r + 1)); g.lineTo(X(c + 1), Y(r + 1)); } } }
    g.stroke();
    g.strokeStyle = "#3d7c9c"; g.lineCap = "round";
    for (const [r, c, i] of cells) { const s = +L.stream[Math.floor(i / L.n)][i % L.n], d = L.down[i]; if (!s || d < 0) continue; g.lineWidth = Math.max(1.2, u * 0.09 * s); g.beginPath(); g.moveTo(X(c + 0.5), Y(r + 0.5)); g.lineTo(X(c + 0.5 + (d % L.n) - (i % L.n)), Y(r + 0.5 + Math.floor(d / L.n) - Math.floor(i / L.n))); g.stroke(); }
    // Trails and roads the player has noticed, drawn where they think they are; all of them on the true map
    const spot = (i) => { const o = truth ? [0, 0] : S.tracks?.[i]; return o && [X((i % L.n) + 0.5 + o[0] / L.cell), Y(Math.floor(i / L.n) + 0.5 + o[1] / L.cell)]; };
    for (const [a, b, k] of L.tracks || []) { if (k === "p" && truth) continue; const p = spot(a), q = spot(b); if (!p || !q) continue; if (truth) { g.setLineDash([]); g.strokeStyle = "rgba(244,236,212,.75)"; g.lineWidth = k === "t" ? 3.4 : 4.4; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); } g.strokeStyle = k === "t" ? "rgba(94,52,30,.9)" : "rgba(110,84,56,.85)"; g.lineWidth = k === "t" ? 1.4 : 2.4; g.setLineDash(k === "t" ? [3, 3] : []); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }
    g.setLineDash([]);
    if (truth) for (const [a, b, k] of (L.tracks || []).filter((x) => x[2] === "p")) { g.strokeStyle = "#a83f2b"; g.lineWidth = Math.max(2, u * 0.28); g.beginPath(); g.moveTo(...spot(a)); g.lineTo(...spot(b)); g.stroke(); }
    if (truth && !L.tracks) for (const w of L.roads) { g.strokeStyle = "#a83f2b"; g.lineWidth = Math.max(2, u * 0.28); g.beginPath(); w.cells.forEach(([r, c], k) => (k ? g.lineTo(X(c + 0.5), Y(r + 0.5)) : g.moveTo(X(c + 0.5), Y(r + 0.5)))); g.stroke(); }
    const line = (pts, col, dash) => { if (pts.length < 2) return; g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(dash); g.beginPath(); pts.forEach((p, k) => { const [a, b] = M(p); k ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); g.setLineDash([]); };
    if (truth) line(S.trail, "rgba(47,58,52,.45)", [3, 5]);
    line(truth ? S.fullPath || S.path : S.trail, INK, truth ? [] : [5, 4]);
    g.font = '13px Readout, Consolas, monospace'; g.textAlign = "center";
    // Labels keep clear of the player, camps and each other
    const busy = [M(truth ? S.pos : S.believed), ...Object.values(S.sites).filter((s) => s.shelter.wind > 0.1 || s.fire > 0 || s.signal > 0.1).map(M)].map(([a, b]) => [a - 10, b - 10, a + 10, b + 10]);
    const tagAt = (x, y0, text) => { const w = g.measureText(text).width / 2 + 4; x = Math.max(w, Math.min(W - w, x)); const box = (y) => [x - w, y - 11, x + w, y + 4], hits = (y) => busy.some((o) => { const q = box(y); return q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]; }); const y = [y0, y0 - 28, y0 + 16, y0 - 44].find((v) => v > 12 && v < H - 4 && !hits(v)) ?? y0; busy.push(box(y)); g.fillStyle = "rgba(240,232,208,.88)"; g.fillRect(x - w, y - 11, w * 2, 15); g.fillStyle = INK; g.fillText(text, x, y); };
    for (const l of L.landmarks) {
      const p = truth ? { x: (l.c + 0.5) * L.cell, y: (l.r + 0.5) * L.cell } : S.found[l.id];
      if (!p) continue;
      const [a, b] = M(p); g.fillStyle = INK; g.beginPath(); g.moveTo(a, b - 6); g.lineTo(a + 5, b + 4); g.lineTo(a - 5, b + 4); g.fill();
      if (!truth || S.found[l.id] || u > 14) tagAt(a, b + 18, l.name.replace(/^an? /, ""));
    }
    for (const s of Object.values(S.sites)) {
      if (!(s.shelter.wind > 0.1 || s.fire > 0 || s.signal > 0.1)) continue;
      const [a, b] = M(s); g.lineWidth = 2; g.strokeStyle = INK; g.fillStyle = "#efe6cb";
      if (s.shelter.wind > 0.1) { g.beginPath(); g.moveTo(a - 8, b + 5); g.lineTo(a, b - 8); g.lineTo(a + 8, b + 5); g.closePath(); g.fill(); g.stroke(); }
      if (s.fire > 0) { g.fillStyle = "#d9622b"; g.beginPath(); g.arc(a + 11, b + 2, 4, 0, 7); g.fill(); }
      if (s.signal > 0.1) { g.strokeStyle = "#a83f2b"; g.beginPath(); g.moveTo(a - 17, b - 4); g.lineTo(a - 9, b + 4); g.moveTo(a - 9, b - 4); g.lineTo(a - 17, b + 4); g.stroke(); }
    }
    const [px, py] = M(truth ? S.pos : S.believed);
    if (!truth) { g.fillStyle = "rgba(168,63,43,.13)"; g.strokeStyle = "rgba(168,63,43,.6)"; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.arc(px, py, Math.max(10, (S.err / L.cell) * u), 0, 7); g.fill(); g.stroke(); g.setLineDash([]); }
    g.fillStyle = "#a83f2b"; g.strokeStyle = "#f4ecd4"; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 6, 0, 7); g.fill(); g.stroke();
    // North arrow and scale
    g.fillStyle = INK; g.strokeStyle = INK; g.beginPath(); g.moveTo(20, 12); g.lineTo(26, 28); g.lineTo(20, 24); g.lineTo(14, 28); g.fill(); g.fillText("N", 20, 41);
    const half = 804.7 / L.cell * u, long = half < 50 ? 2 : 1; g.lineWidth = 2; g.beginPath(); g.moveTo(14, H - 12); g.lineTo(14 + half * long, H - 12); g.stroke(); g.textAlign = "left"; g.fillText(long === 2 ? "1 mile" : "½ mile", 14, H - 18);
  }
  return { draw };
})();
