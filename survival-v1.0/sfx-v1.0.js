// Survival!: wind and rain made from filtered noise, a recorded campfire and creek (the -loop files), and recorded animals (the night- and day- files).
const Sfx = (() => {
  const MUTE = "survivalPnwSoundOff", phone = matchMedia("(pointer: coarse)").matches, LOUD = phone ? 1.8 : 0.9; // phone speakers are quiet
  let ctx = null, master, noise, ch = {}, muted = false;
  try { muted = localStorage.getItem(MUTE) === "1"; } catch (e) { /* storage blocked */ }
  function init() { // browsers allow audio only after a click or key press
    // "suspended" until a tap allows it; "interrupted" on iPhones after a call, a locked screen or another app's sound
    if (ctx) { if (ctx.state !== "running" && ctx.state !== "closed") wakeUp(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* only on iPhones: play even with the ring switch off */ }
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : LOUD;
    const cap = ctx.createDynamicsCompressor(); cap.threshold.value = -14; master.connect(cap); cap.connect(ctx.destination); wakeUp();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = buf;
    const layer = (type, freq, q) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(master); s.start(0, Math.random() * 3); return { s, f, g }; };
    ch = { wind: layer("bandpass", 320, 0.9), rain: layer("highpass", 2600, 0.4), creek: layer("bandpass", 900, 0.6), fire: layer("bandpass", 1500, 2.5) };
    const sway = ctx.createOscillator(), amt = ctx.createGain(); sway.frequency.value = 0.09; amt.gain.value = 130; sway.connect(amt); amt.connect(ch.wind.f.frequency); sway.start();
    const pop = ctx.createOscillator(), pg = ctx.createGain(); pop.type = "square"; pop.frequency.value = 7.3; pg.gain.value = 700; pop.connect(pg); pg.connect(ch.fire.f.frequency); pop.start();
  }
  // Resumes, and plays a moment of silence inside the tap: older iPhones only start the sound for something played then
  function wakeUp() { if (ctx.state !== "running") ctx.resume().catch(() => {}); const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(); }
  // Recordings are big, so each is fetched the first time it's needed. The made-up sound plays until it's ready, or if it never is.
  // from, to: the steady part, in seconds
  const LOOPS = { fire: { data: () => FIRE_MP3, from: 0.1, to: 99, fade: 1 }, creek: { data: () => CREEK_MP3, from: 1.2, to: 13.8, fade: 1.5 } };
  function load(k) {
    const R = LOOPS[k]; if (R.asked) return; R.asked = true;
    const el = document.createElement("script"); el.src = k + "-loop-v1.0.js"; el.onerror = () => { el.remove(); R.asked = false; };
    el.onload = () => ctx.decodeAudioData(Uint8Array.from(atob(R.data()), (c) => c.charCodeAt(0)).buffer, (buf) => {
      const old = ch[k], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = seamless(buf, R); s.loop = true; g.gain.value = 0; s.connect(g); g.connect(master); s.start();
      old.g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); old.s.stop(ctx.currentTime + 3); ch[k] = { s, g }; R.real = true; if (last) scene(last);
    }, () => {});
    document.head.append(el);
  }
  // Animals heard far off at night. Each recording is fetched only when its turn comes. vol brings them all to about the same distance
  const NIGHT = {
    howl: { data: () => NIGHT_HOWL_MP3, vol: 0.32, heard: "a long, lone howl, far off" }, wolves: { data: () => NIGHT_WOLVES_MP3, vol: 0.36, heard: "wolves howling, far off" },
    tawny: { data: () => NIGHT_TAWNY_MP3, vol: 3.2, heard: "owls calling to each other" }, owl: { data: () => NIGHT_OWL_MP3, vol: 1.1, heard: "an owl hooting" }, whoo: { data: () => NIGHT_WHOO_MP3, vol: 1.1, heard: "an owl's single call" },
  };
  // Birds by day, only when the sky is at least partly clear, with nothing falling and no fog
  const DAY = {
    songa: { data: () => DAY_SONGA_MP3, vol: 0.65, heard: "a small bird singing" }, songb: { data: () => DAY_SONGB_MP3, vol: 0.9, heard: "a small bird singing" },
    hawk: { data: () => DAY_HAWK_MP3, vol: 0.36, heard: "a hawk's cry, high up" }, forest: { data: () => DAY_FOREST_MP3, vol: 1.1, heard: "birdsong through the trees" },
  };
  let nightTimer = 0, nightNow = null, nightTurn = 0;
  function hush() { nightTurn++; clearTimeout(nightTimer); nightTimer = 0; try { nightNow?.stop(); } catch (e) { /* already over */ } nightNow = null; }
  // Plays one after a pause, so it comes while the player is reading
  function call(k, wait) {
    const N = NIGHT[k] || DAY[k]; if (!ctx || muted || !N) return false; hush();
    const due = performance.now() + wait * 1000, mine = nightTurn, play = (buf) => { nightTimer = setTimeout(() => { nightTimer = 0; if (muted || !last || last.status !== "play" || last.out) return; const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = buf; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(N.vol, t + 0.15); g.gain.setValueAtTime(N.vol, t + Math.max(0.2, buf.duration - 0.6)); g.gain.linearRampToValueAtTime(0, t + buf.duration); s.connect(g); g.connect(master); s.start(); nightNow = s; s.onended = () => { if (nightNow === s) nightNow = null; }; api.nights.push(k); }, Math.max(0, due - performance.now())); };
    N.ready ??= new Promise((ok, no) => { const el = document.createElement("script"); el.src = `${NIGHT[k] ? "night" : "day"}-${k}-v1.0.js`; el.onerror = () => { el.remove(); N.ready = null; no(); }; el.onload = () => ctx.decodeAudioData(Uint8Array.from(atob(N.data()), (c) => c.charCodeAt(0)).buffer, ok, no); document.head.append(el); });
    N.ready.then((buf) => { if (mine === nightTurn) play(buf); }, () => {}); return true; // a newer sound, or quiet, may have been asked for meanwhile
  }
  // After a turn that touched the night: maybe an animal, and never more than 2 in one night. Returns the turn's sound, or null
  function night(S, from) {
    const dark = (m) => Engine.env(S, m).phase === "night"; if (!ctx || muted || S.status !== "play" || S.out) return null;
    let at = null; for (let m = S.min; m >= from && at === null; m -= 30) if (dark(m)) at = m; if (at === null) return null;
    const id = Math.floor((at - 720) / 1440), N = S.nightSounds?.id === id ? S.nightSounds : (S.nightSounds = { id, left: [0, 1, 1, 2][Math.floor(Math.random() * 4)], used: S.nightSounds?.used || [] });
    if (!N.left || Math.random() > (S.min - from >= 180 ? 0.7 : 0.35)) return null; // long turns may be most of the night
    let pool = Object.keys(NIGHT).filter((k) => !N.used.includes(k)); if (!pool.length) { pool = Object.keys(NIGHT).filter((k) => k !== N.used.at(-1)); N.used = []; }
    const k = pool[Math.floor(Math.random() * pool.length)]; if (!call(k, 3 + Math.random() * 7)) return null;
    N.left--; N.used.push(k); S.heard = { min: S.min, what: NIGHT[k].heard }; return k;
  }
  // After a turn that touched clear daylight: 3 or 4 birds a day, spread between sunrise and sunset. Ones missed under
  // cloud come later that day if it clears, at least 45 minutes apart
  const fair = (e) => e.phase === "day" && e.kind === "none" && e.cloud < 60 && e.vis >= 2000;
  function day(S, from) {
    if (!ctx || muted || S.status !== "play" || S.out) return null;
    let at = null; for (let m = S.min; m >= from && at === null; m -= 30) if (fair(Engine.env(S, m))) at = m; if (at === null) return null;
    const id = Math.floor(at / 1440); let D = S.daySounds;
    if (D?.id !== id) {
      const l = Engine.daylight(S, id), rise = id * 1440 + l.sunrise, set = id * 1440 + l.sunset, a = Math.max(rise, S.startMin), n = Math.max(1, Math.round(((3 + Math.floor(Math.random() * 2)) * (set - a)) / (set - rise)));
      D = S.daySounds = { id, due: Array.from({ length: n }, (_, i) => Math.round(a + ((i + Math.random() * 0.8) * (set - a)) / n)), played: 0, last: -999, used: D?.used || [] };
    }
    if (D.played >= D.due.filter((x) => x <= at).length || at - D.last < 45) return null;
    let pool = Object.keys(DAY).filter((k) => !D.used.includes(k)); if (!pool.length) { pool = Object.keys(DAY).filter((k) => k !== D.used.at(-1)); D.used = []; }
    const k = pool[Math.floor(Math.random() * pool.length)]; if (!call(k, 3 + Math.random() * 7)) return null;
    D.played++; D.last = at; D.used.push(k); S.heard = { min: S.min, what: DAY[k].heard }; return k;
  }
  const animals = (S, from) => (S.boat ? null : night(S, from) || day(S, from)); // one a turn at most, and none beside the lake: the recordings are of forest animals
  // A loop with no seam: the last moments are blended into the start
  function seamless(buf, { from, to, fade }) {
    const rate = buf.sampleRate, lead = Math.floor(rate * from), F = Math.floor(rate * fade), n = Math.min(buf.length, Math.floor(rate * to)) - lead - F, out = ctx.createBuffer(buf.numberOfChannels, n, rate);
    for (let c = 0; c < buf.numberOfChannels; c++) { const s = buf.getChannelData(c), d = out.getChannelData(c); d.set(s.subarray(lead, lead + n)); for (let i = 0; i < F; i++) d[i] = s[lead + i] * Math.sqrt(i / F) + s[lead + n + i] * Math.sqrt(1 - i / F); }
    return out;
  }
  // How loud a creek is, 0 to 1: full beside it, fading to nothing at the edge of earshot
  const creekAt = (m) => (m <= 0 ? 1 : m >= Engine.EARSHOT ? 0 : 0.7 * (1 - m / Engine.EARSHOT) ** 2);
  let last = null;
  function scene(S) {
    last = S; if (S.status !== "play" || S.out) hush(); if (!ctx) return;
    const e = Engine.env(S), set = (k, v) => ch[k].g.gain.setTargetAtTime(v, ctx.currentTime, 1.5), st = Engine.site(S), on = S.status === "play" && !S.out;
    set("wind", on ? Math.min(0.9, 0.17 + e.wind * e.cv.wind * 0.1) : 0); set("rain", on && e.kind !== "none" && e.kind !== "snow" ? Math.min(0.3, 0.06 + e.precip * 0.05) : 0);
    const creek = on ? creekAt(Engine.creekDist(S)) : 0, fire = on && st?.fire > 0;
    set("creek", creek * (LOOPS.creek.real ? 0.62 : 0.16)); set("fire", fire ? (LOOPS.fire.real ? 0.3 + 0.35 * st.fire : 0.16 + 0.12 * st.fire) : 0); if (creek) load("creek"); if (fire) load("fire");
  }
  function tone(f0, f1, dur, vol, at = 0) { if (!ctx) return; if (phone) { const up = f0 < 150 ? 4 : f0 < 350 ? 2 : 1; f0 *= up; f1 *= up; } /* phone speakers can't play low notes */ const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05); }
  // Short bursts of noise: footsteps, chopping, a match, water
  function burst(type, freq, q, dur, vol, at = 0) { if (!ctx) return; const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 3, dur + 0.05); }
  const times = (n, gap, fn) => { for (let i = 0; i < n; i++) fn(i * gap, i); };
  const steps = (at) => times(6, 0.36, (t, i) => burst("bandpass", i % 2 ? 1500 : 1150, 0.8, 0.17, 0.7, at + t)), chop = (at) => times(4, 0.42, (t) => { burst("lowpass", 420, 1, 0.12, 1, at + t); burst("bandpass", 2300, 2, 0.05, 0.6, at + t); });
  const rustle = (at) => times(4, 0.3, (t) => burst("highpass", 2600, 0.5, 0.26, 0.28, at + t)), water = (at) => times(5, 0.17, (t, i) => tone(330 + 70 * (i % 3), 560 + 60 * i, 0.12, 0.16, at + t)), strike = (at) => { burst("highpass", 3200, 0.7, 0.3, 0.6, at); burst("bandpass", 1100, 0.7, 0.9, 0.45, at + 0.25); };
  const CUES = { move: steps, scout: steps, shelter: chop, gather_wood: chop, craft: chop, signal: chop, fire: strike, feed_fire: chop, insulate_ground: rustle, insulate_clothes: rustle, forage: rustle, eat: rustle, first_aid: rustle, drink: water, collect_water: water, melt_snow: water, treat_water: water, signal_sound: (at) => times(3, 0.55, (t) => tone(620, 420, 0.4, 0.22, at + t)) };
  function act(results) { let at = 0; for (const r of results) { const c = CUES[r.effect]; if (c && r.status !== "impossible" && at < 5) { c(at); at += 2.2; } } }
  const begin = () => [196, 233, 294].forEach((f, i) => tone(f, f, 1.6, 0.16, i * 0.28));
  const warn = () => { tone(300, 210, 0.5, 0.3); }, notice = () => { tone(520, 660, 0.3, 0.24); }, saved = () => [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.7, 0.24, i * 0.16)), lost = () => { tone(220, 110, 1.8, 0.3); };
  // Passing out: a heartbeat that slows. Waking: a gasp
  const faint = () => { let at = 0; for (let i = 0; i < 7; i++) { tone(74, 42, 0.16, 0.55, at); tone(62, 38, 0.18, 0.4, at + 0.26); at += 0.85 + i * 0.13; } tone(520, 516, 6, 0.05, 1); };
  const wake = () => { burst("bandpass", 900, 0.8, 0.9, 0.8); burst("bandpass", 600, 0.8, 0.8, 0.45, 1); tone(196, 294, 0.9, 0.18, 0.1); };
  function toggle() { muted = !muted; if (muted) hush(); try { localStorage.setItem(MUTE, muted ? "1" : "0"); } catch (e) { /* storage blocked */ } if (ctx) master.gain.setTargetAtTime(muted ? 0 : LOUD, ctx.currentTime, 0.1); return muted; }
  const api = { nights: [], init, scene, act, begin, warn, notice, saved, lost, faint, wake, toggle, isMuted: () => muted, night, day, animals, hush, NIGHT, DAY };
  return api;
})();
