// Survival!: the little pixel picture of the sky, and the gauges under it. It shows only what the player can see
// from where they stand: the light, sun or moon when cloud lets them through, cloud, wind, fog and anything falling.
const SkyView = (() => {
  const W = 120, H = 54, GROUND = 45, still = matchMedia("(prefers-reduced-motion: reduce)");
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), css = (c, a = 1) => `rgba(${c},${a})`, clamp = Engine.clamp;
  // Fixed scatter for stars, clouds, drops and trees
  const dice = (n) => { let x = n; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
  const r = dice(77), many = (n, f) => Array.from({ length: n }, f), stars = many(34, () => [r() * W, r() * 30, r()]), puffs = many(11, () => [r() * 150, 4 + r() * 13, 9 + r() * 12]), drops = many(70, () => [r() * 150, r() * H, 0.7 + r() * 0.6]), trees = many(17, (_, i) => [i * 7.3 + r() * 4, 8 + r() * 11]);
  // Top and bottom of a clear sky at each sun height, in degrees
  const SKY = [[-12, [8, 12, 30], [16, 24, 44]], [-6, [22, 30, 66], [92, 66, 92]], [-1, [52, 74, 118], [232, 128, 74]], [4, [86, 130, 172], [244, 188, 122]], [14, [78, 142, 196], [178, 212, 224]]];
  function clear(alt) { if (alt <= SKY[0][0]) return SKY[0].slice(1); for (let i = 1; i < SKY.length; i++) if (alt <= SKY[i][0]) { const [a, t0, b0] = SKY[i - 1], [b, t1, b1] = SKY[i], k = (alt - a) / (b - a); return [mix(t0, t1, k), mix(b0, b1, k)]; } return SKY[SKY.length - 1].slice(1); }
  let now = null, timer = 0, frame = 0;

  function paint() {
    const g = $c("sky").getContext("2d"), e = now, t = frame / 10; if (!e) return;
    if (e.out) { // unconscious: a slow pulse and nothing else
      g.fillStyle = "#050706"; g.fillRect(0, 0, W, H); const k = still.matches ? 0.4 : 0.25 + 0.25 * Math.sin(t * 2); g.fillStyle = `rgba(238,138,74,${k})`; g.fillRect(0, 27, W, 1); for (const [x, y] of [[56, -5], [57, -9], [58, -4], [59, 5], [60, 8], [61, 3]]) g.fillRect(x, 27 + Math.min(0, y), 1, Math.abs(y)); return;
    }
    const day = clamp((e.alt + 6) / 14, 0, 1), dull = clamp((e.cloud - 20) / 75, 0, 1) * 0.9, gray = mix([20, 24, 32], [150, 160, 164], day), [top, low] = clear(e.alt).map((c) => mix(c, gray, dull));
    for (let b = 0; b < 9; b++) { g.fillStyle = css(mix(top, low, b / 8)); g.fillRect(0, b * 5, W, 5); }
    if (e.alt < -4 && e.cloud < 75) for (const [x, y, k] of stars) if (k > e.cloud / 90) { g.fillStyle = css([226, 232, 220], still.matches ? 0.8 : 0.5 + 0.5 * Math.abs(Math.sin(t * 0.7 + k * 20))); g.fillRect(x | 0, y | 0, 1, 1); }
    // Looking south: east is on the left, west on the right
    const spot = (az, alt) => [((az - 90) / 180) * W, 38 - clamp(alt / 50, 0, 1) * 30], disc = (x, y, R, f) => { for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R + 1 && f(dx, dy)) g.fillRect(Math.round(x + dx), Math.round(y + dy), 1, 1); };
    if (e.alt > -2 && e.cloud < 90) { const [x, y] = spot(e.az, e.alt); g.fillStyle = css([255, 226, 150], 0.25 * (1 - dull)); disc(x, y, 8, () => true); g.fillStyle = css(e.alt < 5 ? [255, 176, 96] : [255, 236, 170], 1 - dull * 0.7); disc(x, y, 4, () => true); }
    if (e.moonAlt > 0 && e.cloud < 85 && e.alt < 3) { const [x, y] = spot(clamp(e.moonAz, 95, 265), e.moonAlt), edge = 4 - 8 * e.moon; g.fillStyle = css([232, 234, 220], 1 - dull * 0.6); disc(x, y, 4, (dx, dy) => { const half = Math.sqrt(Math.max(0, 17 - dy * dy)) / 4.1; return (e.waxing ? dx : -dx) >= edge * half - 0.7; }); }
    const n = Math.round((e.cloud / 100) * puffs.length), wet = e.kind !== "none", tone = mix(gray, wet ? [64, 72, 80] : [214, 220, 220], (wet ? 0.45 : 0.4) * (0.25 + 0.75 * day));
    for (const [x0, y, w] of puffs.slice(0, n)) { const x = ((x0 + t * (0.3 + e.wind * 0.35)) % 150) - 20; g.fillStyle = css(tone, 0.92); g.fillRect(x | 0, y | 0, w * 1.5, 4); g.fillRect((x + 3) | 0, (y - 2) | 0, w, 3); g.fillStyle = css(mix(tone, [0, 0, 0], 0.18), 0.9); g.fillRect((x + 1) | 0, (y | 0) + 4, w * 1.4, 1); }
    // Ground and trees, darker as the light goes
    const lit = clamp(e.light, 0.08, 1), earth = mix([10, 14, 14], e.snow ? [226, 232, 234] : [86, 92, 62], lit), pine = mix([5, 9, 9], [40, 74, 54], lit);
    if (!e.lake || e.shore) g.fillStyle = css(mix(low, pine, 0.45)); for (let x = 0; x < W && (!e.lake || e.shore); x++) { const h = e.lake ? 9 + Math.sin(x / 9) : 7 + 4 * Math.sin(x / 13) + 3 * Math.sin(x / 5.3 + 2); g.fillRect(x, GROUND - h, 1, h); }
    g.fillStyle = css(earth); g.fillRect(0, GROUND, W, H - GROUND);
    const bend = still.matches ? 0 : Math.sin(t * (1 + e.wind * 0.25)) * Math.min(2.4, e.wind * 0.3) + Math.min(2.5, e.wind * 0.2);
    if (e.lake) { // on the water: waves, and the rowboat riding them
      const swell = 1 + e.waves * 1.6, sea = mix([8, 14, 20], [70, 98, 112], lit), foam = mix(sea, [226, 234, 238], 0.7), top = (x) => GROUND - 5 + Math.sin(x / 7 + t * 1.6) * swell + Math.sin(x / 3.1 - t * 1.1) * swell * 0.35, still_ = still.matches;
      for (let x = 0; x < W; x++) { const y = Math.round(still_ ? GROUND - 5 + Math.sin(x / 7) * swell : top(x)); g.fillStyle = css(sea); g.fillRect(x, y, 1, H - y); if (e.waves > 0.5 && (x + Math.floor(t * 4)) % 13 < 3) { g.fillStyle = css(foam); g.fillRect(x, y, 1, 1); } }
      const by = Math.round(still_ ? GROUND - 5 : top(60)), hull = mix([20, 14, 10], [150, 84, 46], Math.max(lit, 0.35)); g.fillStyle = css(hull);
      if (e.left) { g.fillStyle = css(mix([20, 20, 22], [226, 196, 168], Math.max(lit, 0.35))); g.fillRect(59, by - 2, 2, 3); } // just a head above the water
      else if (e.over) { g.fillRect(53, by - 1, 14, 2); g.fillRect(56, by - 2, 8, 1); } else { g.fillRect(51, by - 3, 18, 1); g.fillRect(52, by - 2, 16, 2); g.fillRect(54, by, 12, 1); g.fillStyle = css(mix([20, 20, 22], [226, 120, 60], Math.max(lit, 0.35))); g.fillRect(58, by - 8, 4, 5); g.fillStyle = css(mix([20, 20, 22], [226, 196, 168], Math.max(lit, 0.35))); g.fillRect(59, by - 11, 2, 3); g.fillStyle = css(hull); g.fillRect(47, by - 1, 6, 1); g.fillRect(67, by - 1, 6, 1); }
    } else for (const [x, h] of trees) for (let k = 0; k < h; k++) { const w = 1 + Math.floor(k * 0.42) - (k % 3 === 0 ? 1 : 0), dx = bend * ((h - k) / h); g.fillStyle = css(e.snow && k % 3 === 1 ? mix(pine, earth, 0.55) : pine); g.fillRect(Math.round(x + dx - w), GROUND + 2 - h + k, w * 2 + 1, 1); }
    if (wet) { const hard = clamp(e.precip / 3, 0.15, 1), slant = Math.min(1.6, e.wind * 0.14); for (const [i, [x0, y0, v]] of drops.slice(0, Math.round(drops.length * (0.25 + 0.75 * hard))).entries()) { const flake = e.kind === "snow" || (e.kind === "sleet" && i % 2), sp = flake ? 9 : 52, y = (y0 + t * sp * v) % H, x = (x0 + t * sp * v * slant + (flake ? Math.sin(t * 2 + x0) * 2 : 0)) % W; g.fillStyle = flake ? css([240, 244, 246], 0.35 + 0.6 * Math.max(day, 0.4)) : css([170, 200, 220], 0.65); flake ? g.fillRect(x | 0, y | 0, 1, 1) : g.fillRect(x | 0, y | 0, 1, 3); } }
    if (e.wind > 5.5 && !still.matches) { g.fillStyle = css([230, 236, 236], 0.3); for (let k = 0; k < 4; k++) g.fillRect(((t * (30 + e.wind * 4) + k * 47) % 170) - 30, 12 + k * 8, 14, 1); }
    if (e.vis < 4000) { const k = clamp(1 - e.vis / 4000, 0, 1) * 0.85; for (let y = 8; y < H; y += 4) { g.fillStyle = css(gray, k * (0.65 + 0.35 * Math.sin(y + t * 0.4))); g.fillRect(0, y, W, 4); } }
  }
  const $c = (id) => document.getElementById(id);

  const bar = (on, of, color) => `<div class="segs" style="--c:${color}" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<i${i < on ? ' class="on"' : ""}></i>`).join("")}</div>`;
  function show(S) {
    const e = Engine.env(S), w = Senses.weather(S), L = Engine.loc(S), moon = Astronomy.moon(Date.parse(S.w.start + "T00:00Z") - S.w.offset * 36e5 + S.min * 6e4, L.lat, L.lon);
    now = { out: !!S.out, alt: e.sunAlt, az: e.sunAz, moonAlt: moon.alt, moonAz: moon.az ?? 180, moon: moon.illum, waxing: moon.waxing, cloud: e.cloud, kind: e.kind, precip: e.precip, wind: e.wind * e.cv.wind, vis: e.vis, light: e.light, snow: e.ground > 0.03, lake: !!S.boat?.afloat, shore: !!S.boat?.sighted, over: !!S.boat?.over, left: !!S.boat?.left, waves: S.boat?.afloat ? Engine.waves(S, e) : 0 };
    const d = Math.floor(S.min / 1440), m = S.min - d * 1440, a = Engine.daylight(S, d), b = Engine.daylight(S, d + 1), up = m >= a.sunrise && m < a.sunset, hm = (x) => `${x >= 60 ? Math.floor(x / 60) + " h " : ""}${Math.floor(x % 60)} min`;
    const toRise = m < a.sunrise ? a.sunrise - m : 1440 - m + b.sunrise, part = up ? (a.sunset - m) / (a.sunset - a.sunrise) : 1 - toRise / (1440 - a.sunset + b.sunrise), n = up ? Math.ceil(part * 12) : Math.floor(part * 12);
    const text = up ? `${hm(a.sunset - m)} to sunset` : `${hm(toRise)} to sunrise`, name = w.phase === "day" ? (a.sunset - m < 60 ? "Low sun" : "Day") : w.phase === "twilight" ? (m < 720 ? "Dawn" : "Dusk") : "Night", row = (k, segs, t) => `<div><span>${k}</span>${segs}<em>${t}</em></div>`;
    $c("gauges").innerHTML = row(name, bar(n, 12, up ? "#f0c75e" : "#7f97d8"), text) + row("Light", bar(Math.max(1, Math.round(e.light * 12)), 12, "#d5ddd4"), w.light) + row("Wind", bar(clamp(Math.round(now.wind * 1.1), 0, 12), 12, now.wind < 6 ? "#8fbf7f" : now.wind < 10 ? "#e3c35a" : "#f0665a"), w.wind + (w.gusty ? ", gusting" : ""));
    $c("sky").setAttribute("aria-label", `${Senses.headline(S).main}, ${name.toLowerCase()}, ${w.sky}, ${w.falling}, ${w.wind}, ${w.seeing}, ${text}`);
    const h = S.out ? { main: "", rest: "" } : Senses.headline(S); $c("skysay").firstChild.textContent = h.main; $c("skysay").lastChild.textContent = h.rest;
    paint(); clearInterval(timer); timer = 0;
    if (S.status === "play" && !still.matches) timer = setInterval(() => { if (!document.hidden) { frame++; paint(); } }, 100);
  }
  return { show };
})();
