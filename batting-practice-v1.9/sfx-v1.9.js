const Sfx = (() => {
  const VOLUME = 0.6;

  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  let flight = null;
  let batHit = null; // decoded bat-hit.mp3
  let batHitStart = 0; // seconds of leading silence to skip

  let organ = null; // decoded organ-intro.mp3
  let organWanted = false; // intro requested, waiting for the decode to finish
  let organPlay = null; // { src, gain } while the intro is playing

  // Extra recordings, each embedded in its own *-v1.9.js file: decoded buffers by name
  const clips = {};
  const CLIP_SOURCES = {
    shocked: () => typeof CROWD_SHOCKED_MP3 !== "undefined" && CROWD_SHOCKED_MP3, // crowd-shocked.mp3
    ballgame: () => typeof BALLGAME_ORGAN_MP3 !== "undefined" && BALLGAME_ORGAN_MP3, // ballgame-organ.mp3
    batHit2: () => typeof BAT_HIT_2_MP3 !== "undefined" && BAT_HIT_2_MP3, // bat-hit-2.mp3
    batHitHard: () => typeof BAT_HIT_HARD_MP3 !== "undefined" && BAT_HIT_HARD_MP3, // bat-hit-hard.mp3
    clapping: () => typeof CROWD_CLAPPING_MP3 !== "undefined" && CROWD_CLAPPING_MP3, // crowd-clapping.mp3
    glove1: () => typeof GLOVE_1_MP3 !== "undefined" && GLOVE_1_MP3, // glove-1.mp3 ... glove-4.mp3
    glove2: () => typeof GLOVE_2_MP3 !== "undefined" && GLOVE_2_MP3,
    glove3: () => typeof GLOVE_3_MP3 !== "undefined" && GLOVE_3_MP3,
    glove4: () => typeof GLOVE_4_MP3 !== "undefined" && GLOVE_4_MP3,
  };
  const clipStart = {}; // seconds of leading silence to skip, for clips that need to land on the moment
  let lastGlove = null; // the glove recording played last, so the next one is different
  let batHit2Start = 0; // leading silence in bat-hit-2.mp3
  let crowd = null; // { src, gain } while the crowd clapping loops during a round
  let crowdWanted = false; // round under way, waiting for the clapping to decode
  let lastShock = -10; // when the crowd last gasped, so several wall bounces gasp once
  let ballgamePlay = null; // { src, gain } while the end-of-round organ plays

  // Seconds of near-silence at the front of a buffer
  function leadIn(buf) {
    const d = buf.getChannelData(0);
    let i = 0;
    while (i < d.length && Math.abs(d[i]) < 0.02) i++;
    return Math.max(0, i / buf.sampleRate - 0.002);
  }

  function loadClips() {
    Object.entries(CLIP_SOURCES).forEach(([name, get]) => {
      const b64 = get();
      if (!b64) return;
      decodeEmbedded(b64, buf => {
        clips[name] = buf;
        if (name === "batHit2") batHit2Start = leadIn(buf);
        if (name.startsWith("glove") || name === "batHitHard") clipStart[name] = leadIn(buf);
        if (name === "clapping" && crowdWanted) crowdOn();
      }, () => {});
    });
  }

  // Play a decoded clip once at the given volume; returns { src, gain } or null
  function playClip(name, vol, offset = 0) {
    if (!ready() || !clips[name]) return null;
    const src = ctx.createBufferSource();
    src.buffer = clips[name];
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(gain).connect(master);
    src.start(ctx.currentTime, offset);
    return { src, gain };
  }

  // One of the recorded glove pops, never the same one twice in a row. False until they've decoded
  function gloveClip(vol) {
    const names = ["glove1", "glove2", "glove3", "glove4"].filter(n => clips[n] && n !== lastGlove);
    if (!names.length) return false;
    const name = names[Math.floor(Math.random() * names.length)];
    lastGlove = name;
    playClip(name, vol, clipStart[name] || 0);
    return true;
  }

  // Fade out and stop a { src, gain } pair
  function fadeOut(p, secs) {
    if (!p) return;
    const t = ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0, t + secs);
    try { p.src.stop(t + secs + 0.05); } catch (e) { /* already stopped */ }
  }

  // Quiet crowd clapping, looped from the first pitch of a round to the last
  const CROWD_VOL = 0.24;
  function crowdOn() {
    if (!ready()) return;
    crowdWanted = true;
    if (crowd || !clips.clapping) return;
    crowdWanted = false;
    const src = ctx.createBufferSource();
    src.buffer = clips.clapping;
    src.loop = true;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(CROWD_VOL, t + 1.5);
    src.connect(gain).connect(master);
    src.start(t, Math.random() * clips.clapping.duration * 0.8); // a different stretch of crowd each round
    crowd = { src, gain };
  }

  function crowdOff() {
    crowdWanted = false;
    if (!crowd) return;
    fadeOut(crowd, 1.5);
    crowd = null;
  }

  // Decode an embedded base64 mp3 into a buffer
  function decodeEmbedded(b64, onOk, onFail) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    ctx.decodeAudioData(bytes.buffer, onOk, onFail);
  }

  // Decode the embedded bat-hit.mp3 (bat-hit-v1.9.js)
  function loadBatHit() {
    if (typeof BAT_HIT_MP3 === "undefined") return;
    decodeEmbedded(BAT_HIT_MP3, buf => {
      batHit = buf;
      // Skip silence at the front so the crack lands right on contact
      const d = buf.getChannelData(0);
      let i = 0;
      while (i < d.length && Math.abs(d[i]) < 0.02) i++;
      batHitStart = Math.max(0, i / buf.sampleRate - 0.002);
    }, () => {});
  }

  // Decode the embedded organ-intro.mp3 (organ-intro-v1.9.js)
  function loadOrgan() {
    if (typeof ORGAN_INTRO_MP3 === "undefined") return;
    decodeEmbedded(ORGAN_INTRO_MP3, buf => {
      organ = buf;
      if (organWanted) playOrgan();
    }, () => {});
  }

  function playOrgan() {
    organWanted = false;
    const src = ctx.createBufferSource();
    src.buffer = organ;
    const gain = ctx.createGain();
    src.connect(gain).connect(master);
    src.onended = () => {
      if (organPlay && organPlay.src === src) organPlay = null;
    };
    src.start();
    organPlay = { src, gain };
  }

  // Ballpark organ on the title screen. If the browser hasn't allowed audio
  // yet, it starts from the top on the first click or key press.
  function organIntro() {
    if (!ready()) return;
    if (organ) playOrgan();
    else organWanted = true;
  }

  // Start the organ again from the top. On a phone the first tap does this: the phone may have
  // let it "play" silently before then
  function restartOrgan() {
    if (organPlay) {
      organPlay.src.stop();
      organPlay = null;
    }
    organIntro();
  }

  // Cut the organ short with a quick fade
  function stopOrgan() {
    organWanted = false;
    if (!organPlay) return;
    const { src, gain } = organPlay;
    organPlay = null;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.25);
    src.stop(t + 0.3);
  }

  // Must be called from a user gesture so the browser lets audio start
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      // Limiter so loud moments (bat crack, crowd) don't clip
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 4;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.15;
      master.connect(limiter).connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate * 2);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      loadBatHit();
      loadOrgan();
      loadClips();
    }
    // iPhone can also leave audio "interrupted" after a call or switching apps
    if (ctx.state === "suspended" || ctx.state === "interrupted") ctx.resume();
  }

  function ready() {
    return !!ctx;
  }

  // False while the browser is holding audio until the player interacts
  function audioRunning() {
    return !ctx || ctx.state === "running";
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : VOLUME;
    return muted;
  }

  // Freeze every playing sound (flight whistle, crowd) while the game is paused
  function setPaused(p) {
    if (!ctx) return;
    if (p) ctx.suspend();
    else ctx.resume();
  }

  function tone(type, freqStart, freqEnd, dur, vol, delay = 0) {
    const time = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, time);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, time + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(vol, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain).connect(master);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  function noise(filterType, filterFreq, dur, vol, delay = 0, q = 1) {
    const time = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(time, Math.random() * 1.0);
    src.stop(time + dur);
  }

  // Noise burst whose filter sweeps between two frequencies, for whooshes
  function sweep(filterType, f0, f1, dur, vol, attack, delay = 0) {
    const time = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = 1.5;
    filter.frequency.setValueAtTime(f0, time);
    filter.frequency.exponentialRampToValueAtTime(f1, time + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(vol, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(time, Math.random() * 1.0);
    src.stop(time + dur + 0.02);
  }

  // Pitcher's grunt and the ball whooshing out of the hand
  function pitchRelease() {
    if (!ready()) return;
    tone("sawtooth", 140, 90, 0.12, 0.08);
    sweep("bandpass", 500, 2200, 0.28, 0.35, 0.08);
  }

  // Airy swish of the bat through the zone
  function swing() {
    if (!ready()) return;
    sweep("highpass", 1200, 4000, 0.2, 0.45, 0.06);
    sweep("bandpass", 300, 900, 0.18, 0.2, 0.05);
  }

  // Wooden crack; quality 0..1 makes it sharper and louder. A hard-hit ball (hard = true) gets the
  // big crack with the stadium echo
  function hit(quality, hard = false) {
    if (!ready()) return;
    if (hard && clips.batHitHard) {
      playClip("batHitHard", 1.2, clipStart.batHitHard || 0);
      return;
    }
    if (batHit) {
      // Recorded bat crack, one of two recordings picked at random: weak contact plays it lower and quieter
      const alt = clips.batHit2 && Math.random() < 0.5;
      const src = ctx.createBufferSource();
      src.buffer = alt ? clips.batHit2 : batHit;
      src.playbackRate.value = 0.82 + quality * 0.23;
      const gain = ctx.createGain();
      gain.gain.value = 0.55 + quality * 0.75;
      src.connect(gain).connect(master);
      src.start(ctx.currentTime, alt ? batHit2Start : batHitStart);
      return;
    }
    // Synthesized fallback until the recording has decoded
    if (quality > 0.45) {
      noise("highpass", 1800 + quality * 1800, 0.11, 0.9 + quality * 0.8);
      tone("square", 1900 + quality * 600, 1200, 0.06, 0.35 + quality * 0.25);
      tone("triangle", 520, 260, 0.14, 0.6);
      noise("bandpass", 900, 0.25, 0.45, 0.01, 2);
      // Low body so the crack has weight
      tone("sine", 180, 90, 0.12, 0.45);
    } else {
      // Dull, off-the-handle thunk
      tone("triangle", 260, 120, 0.16, 0.7);
      noise("lowpass", 900, 0.12, 0.7);
    }
  }

  // Whistle that rises and falls with the arc of the ball
  function ballFlight(duration, apexFraction = 0.5) {
    if (!ready() || duration < 0.3) return;
    stopFlight();
    const time = ctx.currentTime;
    const end = time + duration;
    const apex = time + duration * apexFraction;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.linearRampToValueAtTime(1600, apex);
    filter.frequency.linearRampToValueAtTime(700, end);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(700, time);
    osc.frequency.linearRampToValueAtTime(1100, apex);
    osc.frequency.linearRampToValueAtTime(500, end);
    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.55, time + 0.15);
    gain.gain.linearRampToValueAtTime(0.35, apex);
    gain.gain.linearRampToValueAtTime(0.5, end - 0.05);
    gain.gain.linearRampToValueAtTime(0.0001, end);

    src.connect(filter).connect(gain);
    osc.connect(oscGain).connect(gain);
    gain.connect(master);
    src.start(time);
    osc.start(time);
    src.stop(end + 0.05);
    osc.stop(end + 0.05);
    flight = { src, osc, gain };
  }

  function stopFlight() {
    if (!flight) return;
    try {
      flight.gain.gain.cancelScheduledValues(ctx.currentTime);
      flight.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      flight.src.stop();
      flight.osc.stop();
    } catch (e) { /* already stopped */ }
    flight = null;
  }

  // Thump of the ball hitting turf; intensity 0..1
  function groundImpact(intensity) {
    if (!ready()) return;
    const v = Math.max(0.05, Math.min(1, intensity));
    tone("sine", 160 + v * 60, 55, 0.12 + v * 0.08, 0.15 + v * 0.5);
    noise("lowpass", 400 + v * 600, 0.08 + v * 0.06, 0.1 + v * 0.35);
  }

  // Ball clanging off the outfield wall
  function wallHit() {
    if (!ready()) return;
    tone("sine", 120, 50, 0.25, 0.6);
    noise("lowpass", 700, 0.2, 0.5);
    noise("bandpass", 1800, 0.12, 0.2, 0, 4);
    // The crowd gasps, once per ball even if it bounces off the wall again
    if (ctx.currentTime - lastShock > 2.5) {
      lastShock = ctx.currentTime;
      playClip("shocked", 0.8);
    }
  }

  // Leather pop when the ball reaches the catcher
  // (and a fielder catching or picking up a batted ball)
  function catcherMitt() {
    if (!ready()) return;
    if (gloveClip(1)) return;
    noise("bandpass", 1400, 0.06, 0.8, 0, 1.2);
    tone("sine", 300, 120, 0.07, 0.3);
  }

  // Soft whoosh of a fielder's throw
  function throwBall() {
    if (!ready()) return;
    sweep("bandpass", 600, 1800, 0.18, 0.16, 0.05);
  }

  // Lighter leather pop when a fielder or the pitcher catches a throw
  function glove() {
    if (!ready()) return;
    if (gloveClip(0.55)) return;
    noise("bandpass", 1500, 0.05, 0.4, 0, 1.2);
    tone("sine", 280, 130, 0.06, 0.16);
  }

  // Little descending "aww" for a foul ball
  function foul() {
    if (!ready()) return;
    tone("triangle", 660, 620, 0.14, 0.12);
    tone("triangle", 494, 440, 0.24, 0.12, 0.15);
  }

  // Crowd swell plus a rising fanfare
  function homeRun() {
    if (!ready()) return;
    const time = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1100;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.45, time + 0.7);
    gain.gain.setValueAtTime(0.45, time + 1.6);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 4);
    src.connect(filter).connect(gain).connect(master);
    src.start(time);
    src.stop(time + 4.1);

    [523, 659, 784, 1047].forEach((f, i) => {
      tone("square", f, f, i === 3 ? 0.5 : 0.14, 0.1, 0.1 + i * 0.12);
    });
  }

  // "Take Me Out to the Ballgame" on the organ when a round ends, over the score. The synthesized
  // "charge" riff stands in until the recording has decoded
  function roundOver() {
    if (!ready()) return;
    crowdOff();
    if (clips.ballgame) {
      ballgamePlay = playClip("ballgame", 0.9);
      return;
    }
    [392, 523, 659, 784, 659, 784].forEach((f, i) => {
      const last = i === 5;
      tone("square", f, f, last ? 0.6 : 0.14, 0.09, i * 0.15 + (last ? 0.1 : 0));
      tone("triangle", f / 2, f / 2, last ? 0.6 : 0.14, 0.08, i * 0.15 + (last ? 0.1 : 0));
    });
  }

  // Cut the end-of-round organ short when the next round starts
  function stopRoundMusic() {
    if (!ballgamePlay) return;
    fadeOut(ballgamePlay, 0.4);
    ballgamePlay = null;
  }

  return { crowdOn, crowdOff, stopRoundMusic, unlock, audioRunning, toggleMute, setPaused, roundOver, organIntro, restartOrgan, stopOrgan, pitchRelease,swing, hit, ballFlight, stopFlight, groundImpact, wallHit, catcherMitt, throwBall, glove, foul, homeRun };
})();
