// Plowed v2.5 sounds, made with Web Audio. Some are recordings, embedded in their own files so
// they load from disk: the diesel engine (engine-loop-v2.5.js), the truck horn (horn-v2.5.js), the
// snowmobiles, louder the nearer one is (sled-loop-v2.5.js), and sets
// that take turns: six magic chimes and puffs for the presents (gifts-v2.5.js), two dog barks
// (barks-v2.5.js), the kids cheering (cheers-v2.5.js) and a cartoon bonk for knocking over mailboxes, signs,
// poles, stakes and barrels (bonks-v2.5.js), two trees crashing down (trees-v2.5.js) and a building
// smashed in (wrecks-v2.5.js), the choir and Santa's ho-ho-ho for finding his HQ (santa-v2.5.js),
// a voice as a shift starts (voices-v2.5.js), plus the big rig's song (rig-music-v2.5.js), looping while the big rig lasts.
// If one doesn't load, its made-in-code sound plays.
// The rest are made in code: the blade scraping the road, snow thumps, mailbox clangs, sleigh bells,
// a dog's bark, a kid's "wheee", a low-fuel beep, a Jingle Bells tune and more.
const SFX = (() => {
  let ctx = null, master = null, muted = false, noise = null;
  let engine = null, scrape = null, music = null, sledV = null, rigV = null, bellsV = null;
  const clips = {}, sets = { gift: [], bark: [], cheer: [], bonk: [], tree: [], wreck: [], voice: [] }, turns = { gift: 0, bark: 0, cheer: 0, bonk: 0, tree: 0, wreck: 0, voice: 0 };
  let lastTree = -9;
  const santaClips = [];   // the choir, then Santa: played as recorded, not tidied

  // ---- recordings ----
  function loadClips() {
    const src = {
      engine: typeof ENGINE_MP3 !== "undefined" && ENGINE_MP3,
      horn: typeof HORN_MP3 !== "undefined" && HORN_MP3,
      sled: typeof SLED_MP3 !== "undefined" && SLED_MP3,
      rig: typeof RIG_M4A !== "undefined" && RIG_M4A,
    };
    for (const k in src) {
      if (!src[k]) continue;
      decode(src[k], (buf) => {
        clips[k] = k === "engine" ? seamless(buf, 0.6) : k === "sled" ? seamless(buf, 0.4) : k === "rig" ? song(buf) : buf;
        if (k === "engine" && engine && !engine.s) { stopLoops(); startLoops(); }   // the made-in-code engine got going first
      });
    }
    const lists = { gift: typeof GIFT_MP3S !== "undefined" && GIFT_MP3S, bark: typeof BARK_MP3S !== "undefined" && BARK_MP3S,
                    cheer: typeof CHEER_MP3S !== "undefined" && CHEER_MP3S, bonk: typeof BONK_MP3S !== "undefined" && BONK_MP3S,
                    tree: typeof TREE_MP3S !== "undefined" && TREE_MP3S, wreck: typeof WRECK_MP3S !== "undefined" && WRECK_MP3S,
                    voice: typeof VOICE_M4AS !== "undefined" && VOICE_M4AS };
    if (typeof CHURCH_MP3 !== "undefined") decode(CHURCH_MP3, (buf) => { clips.bells = seamless(buf, 1); });   // church bells, a loop
    if (typeof SANTA_MP3S !== "undefined") SANTA_MP3S.forEach((b64, i) => decode(b64, (buf) => { santaClips[i] = buf; }));
    for (const k in lists) if (lists[k]) lists[k].forEach((b64, i) => decode(b64, (buf) => { sets[k][i] = tidy(buf); }));
  }

  function decode(b64, ok) {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    ctx.decodeAudioData(bytes.buffer, ok, () => {});
  }

  // a one-shot made ready: the silence at the front cut off, the tail faded out, and all of them as loud
  function tidy(buf) {
    const c0 = buf.getChannelData(0);
    let start = 0, peak = 0;
    while (start < c0.length && Math.abs(c0[start]) < 0.01) start++;
    for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
    const n = Math.max(1, buf.length - start), out = ctx.createBuffer(buf.numberOfChannels, n, buf.sampleRate);
    const F = Math.min(n, Math.floor(buf.sampleRate * 0.3)), k = peak > 0 ? 0.8 / peak : 1;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const s = buf.getChannelData(c), d = out.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = s[start + i] * k * (i > n - F ? (n - i) / F : 1);
    }
    return out;
  }

  // a loop with no click: skip the first moment, then blend the last `fade` seconds into the start
  function seamless(buf, fade) {
    const lead = Math.floor(buf.sampleRate * 0.15), F = Math.floor(buf.sampleRate * fade);
    const n = buf.length - lead - F;
    const out = ctx.createBuffer(buf.numberOfChannels, n, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const s = buf.getChannelData(c), d = out.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = s[lead + i];
      for (let i = 0; i < F; i++) {
        const u = i / F;
        d[i] = s[lead + i] * Math.sqrt(u) + s[lead + n + i] * Math.sqrt(1 - u);
      }
    }
    return out;
  }

  // the big rig's song, a phone recording: the quiet start and the fade at the end cut off, turned up so
  // its loudest moment is full volume, and the end blended into the start so it loops
  function song(buf) {
    const c0 = buf.getChannelData(0), W = Math.floor(buf.sampleRate * 0.25);
    const loud = (i) => { let s = 0; for (let j = i; j < Math.min(c0.length, i + W); j++) s += c0[j] * c0[j]; return Math.sqrt(s / W); };
    let a = 0, b = c0.length - W;
    while (a < b && loud(a) < 0.008) a += W;
    while (b > a && loud(b) < 0.008) b -= W;
    let peak = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(d[i])); }
    const k = peak > 0 ? 1 / peak : 1, F = Math.floor(buf.sampleRate * 1.5), n = b - a - F;
    const out = ctx.createBuffer(buf.numberOfChannels, n, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const s = buf.getChannelData(c), d = out.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = s[a + i] * k;
      for (let i = 0; i < F; i++) { const u = i / F; d[i] = (s[a + i] * Math.sqrt(u) + s[a + n + i] * Math.sqrt(1 - u)) * k; }
    }
    return out;
  }

  // the big rig's song: on while the big rig lasts, from the top each time one is earned. A compressor
  // lifts the quiet parts so it carries over the engine. hush quiets it while the game is paused.
  const RIG_VOL = 1.5;
  function rig(on) {
    if (!ctx || !clips.rig) return;
    const t = ctx.currentTime;
    if (on && !rigV) {
      const s = ctx.createBufferSource(), comp = ctx.createDynamicsCompressor(), g = ctx.createGain();
      s.buffer = clips.rig; s.loop = true;
      comp.threshold.value = -24; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.setTargetAtTime(RIG_VOL, t, 0.15);
      s.connect(comp).connect(g).connect(master);
      s.start(t);
      rigV = { s, g };
    } else if (!on && rigV) {
      const v = rigV;
      rigV = null;
      v.g.gain.setTargetAtTime(0.0001, t, 0.4);
      setTimeout(() => v.s.stop(), 2500);
    }
  }
  function rigHush(h) {
    if (rigV) rigV.g.gain.setTargetAtTime(h ? 0.0001 : RIG_VOL, ctx.currentTime, 0.1);
  }

  // play the next sound of a set, if any has loaded
  function nextOf(k, vol, rate = 1) {
    const ready = sets[k].filter(Boolean);
    if (!ready.length) return false;
    playClip(ready[turns[k]++ % ready.length], vol, rate);
    return true;
  }

  // a voice at the start of a shift: the three recordings take turns, across shifts and visits,
  // played 10% slow so the voice is deeper. The music fades out so the voice is heard.
  const VOICE_KEY = "plowtime-voice";   // the old name, like the game's other saved keys
  function voice() {
    if (!ready() || !sets.voice.some(Boolean)) return false;
    try { turns.voice = +localStorage.getItem(VOICE_KEY) || 0; } catch (e) {}
    stopMusic();
    nextOf("voice", 1, 0.9);
    try { localStorage.setItem(VOICE_KEY, turns.voice % 3); } catch (e) {}
    return true;
  }

  function playClip(buf, vol, rate = 1) {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf;
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g).connect(master);
    s.start();
  }

  function init() {
    if (ctx) {
      // "suspended" until a tap allows it; "interrupted" on iPhones after a call or another app's sound
      if (ctx.state !== "running" && ctx.state !== "closed") {
        ctx.resume().catch(() => {});
        kick();
      }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    loadClips();
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    kick();
  }
  // a moment of silence played inside the tap: older iPhones only start the sound for something played then
  function kick() {
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    s.connect(ctx.destination);
    s.start();
  }

  const ready = () => ctx && ctx.state === "running";

  function setMuted(m) {
    muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.03);
  }

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  function tone(type, freq, t, dur, vol, dest = master, slideTo = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    env(g, t, 0.005, vol, dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function burst(t, dur, vol, ftype, freq, q = 0.8, dest = master) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = ftype;
    f.frequency.value = freq;
    f.Q.value = q;
    env(g, t, 0.006, vol, dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  // ---- continuous: engine and blade ----
  function startLoops() {
    if (!ctx || engine) return;
    const t = ctx.currentTime;
    if (clips.engine) {
      // the recorded diesel, looping, faster and brighter with speed
      const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = clips.engine; s.loop = true;
      lp.type = "lowpass"; lp.frequency.value = 1200;
      g.gain.value = 0.0001;
      s.connect(lp).connect(g).connect(master);
      s.start(t, Math.random() * clips.engine.duration);
      engine = { s, lp, g };
    } else {
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o1.type = "sawtooth"; o2.type = "square";
      o1.frequency.value = 40; o2.frequency.value = 80.7;
      lp.type = "lowpass"; lp.frequency.value = 260; lp.Q.value = 3;
      g.gain.value = 0.0001;
      const g2 = ctx.createGain(); g2.gain.value = 0.35;
      o1.connect(lp); o2.connect(g2).connect(lp);
      lp.connect(g).connect(master);
      o1.start(t); o2.start(t);
      engine = { o1, o2, lp, g };
    }

    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), sg = ctx.createGain();
    s.buffer = noise; s.loop = true;
    bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    sg.gain.value = 0.0001;
    s.connect(bp).connect(sg).connect(master);
    s.start(t);
    scrape = { s, bp, g: sg };
  }

  function stopLoops() {
    if (!engine) return;
    const t = ctx.currentTime;
    engine.g.gain.setTargetAtTime(0.0001, t, 0.1);
    scrape.g.gain.setTargetAtTime(0.0001, t, 0.1);
    const e = engine, s = scrape;
    setTimeout(() => { if (e.s) e.s.stop(); else { e.o1.stop(); e.o2.stop(); } s.s.stop(); }, 600);
    engine = scrape = null;
    rig(false);
    church(Infinity);
    if (sledV) {
      const v = sledV;
      v.g.gain.setTargetAtTime(0.0001, t, 0.1);
      setTimeout(() => v.s.stop(), 600);
      sledV = null;
    }
  }

  // the snowmobiles: one recorded engine, fading in as the nearest one comes close and out as it goes,
  // a little higher while it's coming toward the truck and lower going away. d in m, away in m/s.
  function sleds(d, away) {
    if (!engine || !clips.sled) return;
    const t = ctx.currentTime;
    if (!sledV) {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = clips.sled; s.loop = true;
      g.gain.value = 0.0001;
      s.connect(g).connect(master);
      s.start(t, Math.random() * clips.sled.duration);
      sledV = { s, g };
    }
    const u = Math.max(0, 1 - d / 160);
    sledV.g.gain.setTargetAtTime(0.0001 + 0.8 * u * u, t, 0.3);
    sledV.s.playbackRate.setTargetAtTime(Math.min(1.15, Math.max(0.85, 1 - away * 0.012)), t, 0.3);
  }

  // church bells: fading in as the plow comes up to a church and out as it goes by. d in m to the nearest one
  function church(d) {
    if (!ctx) return;
    const t = ctx.currentTime, u = Math.max(0, 1 - d / 200);
    if (u <= 0 || !engine || !clips.bells || muted) {
      if (bellsV) {
        const v = bellsV;
        v.g.gain.setTargetAtTime(0.0001, t, 0.4);
        setTimeout(() => v.s.stop(), 2500);
        bellsV = null;
      }
      return;
    }
    if (!bellsV) {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = clips.bells; s.loop = true;
      g.gain.value = 0.0001;
      s.connect(g).connect(master);
      s.start(t, Math.random() * clips.bells.duration);
      bellsV = { s, g };
    }
    bellsV.g.gain.setTargetAtTime(0.0001 + 0.6 * u * u, t, 0.5);
  }

  // speed in m/s; level 0..1 for the blade
  function drive(speed, level) {
    if (!engine) return;
    const t = ctx.currentTime;
    if (engine.s) {
      const v = Math.min(speed, 24);
      engine.s.playbackRate.setTargetAtTime(0.8 + v * 0.018, t, 0.25);
      engine.lp.frequency.setTargetAtTime(1200 + v * 150, t, 0.2);
      engine.g.gain.setTargetAtTime(0.85 + v * 0.03, t, 0.2);
    } else {
      const f = 36 + speed * 2.2;
      engine.o1.frequency.setTargetAtTime(f, t, 0.15);
      engine.o2.frequency.setTargetAtTime(f * 2.02, t, 0.15);
      engine.lp.frequency.setTargetAtTime(220 + speed * 22, t, 0.15);
      engine.g.gain.setTargetAtTime(0.05 + Math.min(speed, 22) * 0.0035, t, 0.2);
    }
    scrape.g.gain.setTargetAtTime(0.0001 + level * 0.05, t, 0.15);
    scrape.bp.frequency.setTargetAtTime(500 + speed * 25, t, 0.2);
  }

  // ---- one-shots ----
  // Santa's HQ found: the choir, and as its last chord fades, Santa's ho-ho-ho and sleigh. False if they
  // haven't loaded, so the made-in-code tune can play instead.
  const CHOIR_END = 9.7;   // seconds into the choir where its music stops and the echo fades
  function santa() {
    const [choir, ho] = santaClips;
    if (!ready() || muted || !choir || !ho) return false;
    const t = ctx.currentTime + 0.05, g = ctx.createGain();
    g.gain.setValueAtTime(0.75, t);
    g.gain.setValueAtTime(0.75, t + CHOIR_END);
    g.gain.linearRampToValueAtTime(0.0001, t + CHOIR_END + 0.8);
    const s1 = ctx.createBufferSource(); s1.buffer = choir; s1.connect(g).connect(master); s1.start(t); s1.stop(t + CHOIR_END + 0.9);
    const g2 = ctx.createGain(); g2.gain.value = 0.85;
    const s2 = ctx.createBufferSource(); s2.buffer = ho; s2.connect(g2).connect(master); s2.start(t + CHOIR_END);
    return true;
  }

  const play = {
    thump(big) {
      const t = ctx.currentTime;
      burst(t, big ? 0.45 : 0.28, big ? 0.55 : 0.4, "lowpass", big ? 500 : 800);
      tone("sine", big ? 90 : 120, t, 0.18, 0.35, master, 45);
    },
    clang() {
      if (nextOf("bonk", 0.55)) return;   // the recorded cartoon bonk; else a metal clang made in code
      const t = ctx.currentTime;
      for (const [f, v] of [[523, 0.16], [811, 0.1], [1347, 0.07], [2109, 0.04]]) tone("sine", f * (0.97 + Math.random() * 0.06), t, 0.6, v);
      burst(t, 0.05, 0.3, "highpass", 3000);
    },
    bells() {
      const t = ctx.currentTime;
      for (let i = 0; i < 7; i++) {
        const f = 2400 + Math.random() * 1400, tt = t + i * 0.045 + Math.random() * 0.02;
        tone("triangle", f, tt, 0.22, 0.07);
        tone("sine", f * 2.7, tt, 0.12, 0.03);
      }
    },
    golden() {
      const t = ctx.currentTime;
      [1047, 1319, 1568, 2093, 2637].forEach((f, i) => { tone("triangle", f, t + i * 0.07, 0.35, 0.12); tone("sine", f * 2, t + i * 0.07, 0.2, 0.04); });
      play.bells();
    },
    gas() {
      const t = ctx.currentTime;
      for (let i = 0; i < 3; i++) tone("sine", 180, t + i * 0.1, 0.09, 0.3, master, 90);
      tone("triangle", 1568, t + 0.32, 0.4, 0.14);
      tone("triangle", 2093, t + 0.42, 0.5, 0.12);
    },
    gift() {
      // the next of the recorded chimes, in turn; sleigh bells made in code if none has loaded
      if (!nextOf("gift", 0.5)) play.bells();
    },
    horn() {
      if (clips.horn) { playClip(clips.horn, 0.45); return; }   // the recorded double honk
      const t = ctx.currentTime;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; lp.connect(master);
      for (const f of [233, 294]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sawtooth"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
        g.gain.setValueAtTime(0.12, t + 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
        o.connect(g).connect(lp);
        o.start(t); o.stop(t + 0.7);
      }
    },
    airhorn() {
      // the HORN button: the recorded double honk, or else a big three-note air horn made in code
      if (clips.horn) { playClip(clips.horn, 0.55); return; }
      const t = ctx.currentTime;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400; lp.connect(master);
      const sh = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.2); }
      sh.curve = curve; sh.connect(lp);
      for (const f of [175, 220, 262]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(f * 0.94, t);
        o.frequency.linearRampToValueAtTime(f, t + 0.08);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
        g.gain.setValueAtTime(0.16, t + 1.15);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);
        o.connect(g).connect(sh);
        o.start(t); o.stop(t + 1.5);
      }
    },
    hey() {
      // a friendly "hey-ho!" from the shack
      const t = ctx.currentTime;
      for (const [d, f, to] of [[0, 190, 250], [0.24, 260, 170]]) { tone("sawtooth", f, t + d, 0.22, 0.05, master, to); tone("sine", f * 2, t + d, 0.2, 0.05, master, to * 2); }
    },
    cheer() {
      if (nextOf("cheer", 0.55)) return;   // the recorded kids
      // kids shouting "yay!"
      const t = ctx.currentTime;
      for (let i = 0; i < 6; i++) {
        const tt = t + i * 0.09 + Math.random() * 0.15, f = 700 + Math.random() * 500;
        tone("triangle", f, tt, 0.4, 0.05, master, f * 1.5);
        tone("sine", f * 2, tt, 0.25, 0.015, master, f * 2.6);
      }
    },
    crunch() {
      // plastic and metal: a snowmobile tumbling away
      const t = ctx.currentTime;
      burst(t, 0.3, 0.5, "bandpass", 900, 1.2);
      for (const [fq, vol] of [[310, 0.12], [467, 0.08], [990, 0.05]]) tone("square", fq * (0.95 + Math.random() * 0.1), t, 0.25, vol, master, fq * 0.6);
      tone("sine", 90, t, 0.3, 0.3, master, 45);
    },
    tree() {
      // a recorded tree crashing down, each at its own speed and pitch; one at a time, so a forest
      // going down doesn't turn to a roar: the ones in between just crack
      if (ctx.currentTime - lastTree > 0.7 && nextOf("tree", 0.7, 0.8 + Math.random() * 0.4)) { lastTree = ctx.currentTime; return; }
      play.crack();
    },
    wreck() {
      if (nextOf("wreck", 0.7, 0.92 + Math.random() * 0.16)) return;   // the recorded crash of wood and glass
      // a building caving in: a deep boom, splintering wood, then rubble settling
      const t = ctx.currentTime;
      tone("sine", 70, t, 0.7, 0.45, master, 32);
      burst(t, 0.6, 0.6, "lowpass", 700);
      for (let i = 0; i < 7; i++) {
        const tt = t + 0.04 + i * 0.07 + Math.random() * 0.05;
        burst(tt, 0.09, 0.3, "bandpass", 1200 + Math.random() * 1800, 3);
        tone("square", 180 + Math.random() * 260, tt, 0.07, 0.05, master, 90);
      }
      burst(t + 0.45, 0.8, 0.22, "lowpass", 500);
    },
    crack() {
      // a tree trunk or a post snapping
      const t = ctx.currentTime;
      burst(t, 0.12, 0.45, "bandpass", 1600, 2);
      tone("square", 240, t, 0.1, 0.08, master, 110);
      burst(t + 0.08, 0.35, 0.2, "lowpass", 900);
    },
    // a snowmobile going by
    sled() {
      if (clips.sled) return;   // the recorded engine is already fading in
      const t = ctx.currentTime;
      tone("sawtooth", 150, t, 1.3, 0.05, master, 105);
      tone("square", 78, t, 1.3, 0.03, master, 55);
    },
    rustle() {
      // dry crops going down under the plow
      const t = ctx.currentTime;
      burst(t, 0.14, 0.16, "highpass", 2200 + Math.random() * 1200);
      burst(t + 0.05, 0.12, 0.12, "bandpass", 900, 1);
    },
    whoosh() { burst(ctx.currentTime, 0.18, 0.08, "bandpass", 1400, 1.2); },
    splat() {
      const t = ctx.currentTime;
      burst(t, 0.16, 0.45, "lowpass", 1300);
      tone("sine", 160, t, 0.12, 0.25, master, 70);
    },
    bark() {
      if (nextOf("bark", 0.6)) return;   // the recorded barks, in turn
      const t = ctx.currentTime;
      for (const dt of [0, 0.22]) {
        tone("sawtooth", 520, t + dt, 0.12, 0.13, master, 260);
        burst(t + dt, 0.1, 0.18, "bandpass", 900, 2);
      }
    },
    wheee() {
      const t = ctx.currentTime;
      tone("sine", 600, t, 0.7, 0.12, master, 1300);
      tone("sine", 1200, t, 0.7, 0.03, master, 2600);
    },
    snort() {
      const t = ctx.currentTime;
      burst(t, 0.25, 0.3, "bandpass", 400, 1.5);
      tone("sawtooth", 150, t, 0.25, 0.08, master, 90);
    },
    penalty() {
      const t = ctx.currentTime;
      tone("square", 196, t, 0.18, 0.08);
      tone("square", 147, t + 0.17, 0.3, 0.08);
    },
    chime() {
      const t = ctx.currentTime;
      tone("sine", 880, t, 0.25, 0.1);
      tone("sine", 1319, t + 0.11, 0.35, 0.09);
    },
    click() { tone("triangle", 1500, ctx.currentTime, 0.06, 0.12); },
    lowFuel() {
      const t = ctx.currentTime;
      tone("square", 988, t, 0.1, 0.06);
      tone("square", 988, t + 0.18, 0.1, 0.06);
    },
    combo() {
      const t = ctx.currentTime;
      tone("triangle", 1047, t, 0.12, 0.09);
      tone("triangle", 1568, t + 0.08, 0.18, 0.09);
    },
    stall() {
      const t = ctx.currentTime;
      tone("sawtooth", 70, t, 1.2, 0.12, master, 30);
      burst(t + 0.2, 0.5, 0.15, "lowpass", 300);
    },
  };

  function fx(name, arg) {
    if (!ready() || muted) return;
    play[name](arg);
  }

  // ---- Jingle Bells (public domain, James Lord Pierpont, 1857) ----
  const N = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, A: 880, B: 987.77, c: 1046.5 };
  const LINE1 = "E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 E1 D1 D1 E1 D2 G2";
  const LINE2 = "E1 E1 E2 E1 E1 E2 E1 G1 C1.5 D.5 E4 F1 F1 F1.5 F.5 F1 E1 E1 E.5 E.5 G1 G1 F1 D1 C4";
  const BASS = ["C", "C", "C", "C", "F", "C", "G", "G", "C", "C", "C", "C", "F", "C", "G", "C"];

  function jingle(full) {
    if (!ready()) return;
    stopMusic();
    const g = ctx.createGain();
    g.gain.value = 0.9;
    g.connect(master);
    music = g;
    const beat = 0.23;
    let t = ctx.currentTime + 0.08;
    const t0 = t;
    const notes = (full ? LINE1 + " " + LINE2 : LINE2).split(" ");
    for (const n of notes) {
      const f = N[n[0]], len = parseFloat(n.slice(1));
      tone("triangle", f, t, Math.max(0.18, len * beat * 0.9), 0.1, g);
      tone("sine", f * 2, t, 0.12, 0.03, g);
      t += len * beat;
    }
    const bars = Math.round((t - t0) / (beat * 4));
    for (let i = 0; i < bars; i++) {
      const root = N[BASS[(full ? i : i + 8) % BASS.length]] / 4;
      for (let k = 0; k < 4; k += 2) tone("sine", root, t0 + (i * 4 + k) * beat, beat * 1.6, 0.11, g);
      // sleigh bells on the off-beats
      for (let k = 1; k < 4; k += 2) burst(t0 + (i * 4 + k) * beat, 0.08, 0.05, "highpass", 6000, 0.8, g);
    }
  }

  function stopMusic() {
    if (!music) return;
    const g = music;
    music = null;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
    setTimeout(() => g.disconnect(), 400);
  }

  return { init, setMuted, startLoops, stopLoops, drive, sleds, church, rig, rigHush, santa, fx, jingle, stopMusic, voice, get muted() { return muted; },
    get recordings() { return { loaded: Object.keys(clips), santa: santaClips.filter(Boolean).length, sets: Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.filter(Boolean).length])), turns, engine: engine ? (engine.s ? "recorded" : "code") : "off", sled: sledV ? +sledV.g.gain.value.toFixed(3) : "off", rig: rigV ? +rigV.g.gain.value.toFixed(3) : "off", state: ctx && ctx.state }; } };
})();
