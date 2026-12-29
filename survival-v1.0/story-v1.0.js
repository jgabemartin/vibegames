// Survival!: how each run begins, plus the built-in text used when the AI isn't available.
const Story = (() => {
  // Each activity: when it fits, clothing (clo and rain shell 0-1), gear always carried, and gear sometimes carried
  const ACTIVITIES = [
    { id: "hike", name: "a day hike", clo: 1.7, shell: 0.55, maxSnow: 0.5, always: [], maybe: ["paper_map", "sit_pad", "spare_socks", "headlamp", "whistle"] },
    { id: "snowshoe", name: "a snowshoe trip", clo: 2, shell: 0.6, minSnow: 0.3, always: ["snowshoes"], maybe: ["sit_pad", "headlamp", "foil_blanket", "metal_bottle"] },
    { id: "snowmobile", name: "a snowmobile ride", clo: 2.4, shell: 0.7, minSnow: 0.3, always: [], maybe: ["tow_strap", "flare", "lighter", "bright_vest", "headlamp"] },
    { id: "ski", name: "a ski tour", clo: 1.9, shell: 0.7, minSnow: 0.3, always: ["skis"], maybe: ["foil_blanket", "headlamp", "metal_bottle", "whistle"] },
    { id: "hunt", name: "a late-season elk hunt", clo: 2.2, shell: 0.5, months: [10, 11, 12], always: ["bright_vest"], maybe: ["rope", "lighter", "garbage_bag", "ferro_rod"] },
    { id: "mushroom", name: "a mushroom-picking trip", clo: 1.5, shell: 0.45, maxSnow: 0.15, always: ["basket"], maybe: ["bandana", "garbage_bag", "lighter", "paper_map"] },
    { id: "photo", name: "a photography outing", clo: 1.8, shell: 0.5, always: ["camera"], maybe: ["headlamp", "garbage_bag", "spare_socks", "sit_pad", "lighter"] },
  ];
  const LOST = {
    fog: "lost sight of the group when cloud dropped over the slope", turn: "took a wrong turn at an unmarked fork and kept going too long", dusk: "followed what looked like a trail until it faded out",
    help: "went looking for a companion who had fallen behind, and lost the track", fall: "slid down a long snowy bank, unhurt, and couldn't climb back up", breakdown: "had the snowmobile bog down and die in deep snow, then walked away from it in the wrong direction",
  };
  const WHO = {
    partner: "They were with other people, who will have noticed by now that they're missing.", tonight: "Someone at home expects a call tonight.",
    two_days: "They told people they'd be out for a couple of days, so nobody is expecting them yet.", nobody: "They didn't tell anyone where they were going.",
  };
  const PHONE = ["left in the car", "dead: the cold drained the battery", "showing no service, then dead within the hour", "lost somewhere on the way down"];
  const ALWAYS = ["water_bottle", "compass", "matches", "swiss_knife"]; // in every backpack

  function origin(r, w, player, difficulty, L = LOCATIONS.rainier, spot = {}) {
    const pick = (a) => a[Math.floor(r() * a.length)], month = +w.start.slice(5, 7);
    const mean = w.temp.reduce((m, x) => m + x, 0) / w.temp.length;
    const snow = mean > 6 ? 0 : +((L.startSnow[month] || 0) * (0.75 + r() * 0.5)).toFixed(2);
    const act = pick(ACTIVITIES.filter((a) => (a.id !== "snowmobile" || spot.sled) && (a.id !== "hunt" || !spot.park) && snow >= (a.minSnow || 0) && snow <= (a.maxSnow ?? 9) && (!a.months || a.months.includes(month))));
    const how = pick(Object.keys(LOST).filter((k) => k !== "breakdown" || act.id === "snowmobile"));
    const who = { easy: ["partner", "tonight", "tonight"], normal: ["partner", "tonight", "tonight", "two_days", "nobody"], hard: ["tonight", "two_days", "two_days", "nobody", "nobody"] }[difficulty];
    const items = new Map(ALWAYS.map((i) => [i, 1])), snacks = ["granola_bar", "trail_mix", "jerky", "sandwich", "candy"];
    for (let i = 0, n = { easy: 3, normal: 2, hard: 1 }[difficulty]; i < n; i++) { const s = pick(snacks); items.set(s, (items.get(s) || 0) + 1); }
    act.always.forEach((i) => items.set(i, 1));
    const wild = act.maybe.concat("lighter", "foil_blanket", "whistle"), n = { easy: 2, normal: 1 + Math.floor(r() * 2), hard: Math.floor(r() * 2) }[difficulty];
    for (let i = 0; i < n * 3 && [...items.keys()].filter((k) => wild.includes(k)).length < n; i++) items.set(pick(wild), 1);
    const o = {
      activity: act.id, activityName: L.names?.[act.id] || act.name, how, who: who[Math.floor(r() * who.length)], phone: pick(PHONE), snow,
      clo: act.clo + { easy: 0.3, normal: 0.1, hard: -0.1 }[difficulty] + (mean < 2 ? 0.2 : mean > 10 ? -0.6 : 0), shell: act.shell,
      items: [...items], water: +(({ easy: 0.8, normal: 0.55, hard: 0.3 }[difficulty] + r() * 0.2).toFixed(2)), bright: items.has("bright_vest"),
    };
    if (o.clo < 1) o.clo = 1;
    return o;
  }

  const F = (c) => Math.round(c * 1.8 + 32), clock = (m) => { const x = ((Math.round(m) % 1440) + 1440) % 1440, h = Math.floor(x / 60); return `${h % 12 || 12}:${String(x % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`.replace(" ", ""); };

  // The real forecast from the day before, as the player would remember it
  function forecast(w, startMin) {
    if (!w.told) return "You didn't check the forecast before you left.";
    const d0 = Math.floor(startMin / 1440), names = ["Today", "Tomorrow", "The day after"];
    return "The forecast you saw yesterday: " + names.map((n, i) => {
      const a = (d0 + i) * 24, t = w.told.temp.slice(a, a + 24), p = w.told.precip.slice(a, a + 24).reduce((x, y) => x + y, 0), wind = Math.max(...w.told.wind.slice(a, a + 24)) * 2.237;
      const lo = Math.min(...t), hi = Math.max(...t), kind = hi < 1.5 ? "snow" : lo < 0.5 ? "rain or snow" : "rain";
      return `${n}, ${F(lo)} to ${F(hi)}°F, ${p < 0.5 ? "dry" : p < 5 ? "a little " + kind : p < 15 ? kind : "heavy " + kind}${wind > 18 ? ", windy" : ""}.`;
    }).join(" ");
  }

  // Look for a start that both a careful stayer and a steady walker can win at least sometimes
  function newRun({ seed, weather, difficulty = "normal", player = {}, locId = "rainier", avoid = [], spot = null }) {
    if (!spot) { const a = SPOTS[LOCATIONS[locId].area].filter((x) => x.land === locId); spot = a[Math.abs(seed) % a.length]; }
    let S, fair = false;
    for (let k = 0; k < 10 && !fair; k++) {
      const s0 = { rng: (seed + k * 7919) | 0 }, r = () => Engine.rnd(s0);
      const land = (seed + k * 7919) | 0, L = Land.make(LOCATIONS[locId], land), o = origin(r, weather, player, difficulty, L, spot), st = Land.start(L, r, difficulty, avoid);
      o.hint = st.hints[Math.floor(r() * st.hints.length)]; // always, so hiking out is a real choice
      o.go = st.go;
      const l = Astronomy.day(L.lat, L.lon, weather.start, weather.offset), startMin = Math.round((l.sunset - 60 * (2.2 + r() * 1.8)) / 5) * 5;
      S = Engine.create({ seed: seed + k * 7919, weather, origin: o, startCell: st, startMin, player, locId, land });
      S.difficulty = difficulty; S.spot = spot.id;
      fair = Bots.fair(S);
    }
    S.fair = fair;
    return S;
  }

  // The real place this run's story is set in. Runs saved by earlier builds have only the land to go by
  const spot = (S) => { const L = LOCATIONS[S.loc]; return SPOTS[L.area].find((x) => x.id === S.spot) || { name: L.place, state: L.state, where: "near " + L.place, town: L.place, about: "" }; };
  const pack = (S) => [...S.items.map((i) => i.name + (i.qty > 1 ? ` × ${i.qty}` : i.qty < 1 ? " (partly eaten)" : "")), `${(S.water * 33.8).toFixed(0)} oz of safe water`, S.raw > 0.03 ? `${(S.raw * 33.8).toFixed(0)} oz of untreated water` : "", S.forage ? "A handful of foraged food" : ""].filter(Boolean);
  // Ends every opening, whoever wrote the story above it, so the pack and the way out are always exact
  const facts = (S) => `In your pack:\n${pack(S).map((x) => "• " + x).join("\n")}\n\nKEY INFORMATION: ${S.origin.hint}`;

  function opening(S) { // built-in version; the AI writes a fuller one
    const o = S.origin, L = spot(S), n = S.player.name ? S.player.name + ", you" : "You";
    return `${n} left ${L.town}, ${L.state}, this morning on ${o.activityName}. ${L.about}\n\n` +
      `Somewhere along the way you ${LOST[o.how]}. Now it's ${clock(S.min)}, and you're lost ${L.where}. Nothing around you looks familiar.\n\n` +
      `Your phone was no help: ${o.phone}. ${WHO[o.who].replace(/They were/, "You were").replace(/they're/g, "you're").replace(/They told/, "You told").replace(/they'd/, "you'd").replace(/expecting them/, "expecting you").replace(/They didn't/, "You didn't").replace(/they were/, "you were")} ${forecast(S.w, S.startMin)}\n\n${facts(S)}`;
  }

  // The first thing to settle, asked at the start of every run. It names what matters and leaves the weighing to the player
  const FIRST = "First decision: stay put and wait to be found, or hike out? Think about who will miss you and when, how much daylight is left, the weather, and how far that road might be. You can change your mind later.";
  const PLANS = { stay: ["Stay and wait", "You'll stay and make yourself easy to find. What do you do first?"], go: ["Hike out", "You'll hike out. What do you do first?"] };

  const WHY = {
    condition_core: "You stop: your body temperature is changing.", condition_water: "You stop. Thirst is getting hard to ignore.", condition_fatigue: "You stop to catch your breath. You're wearing out.",
    condition_injury: "You stop. The injury is getting worse.", condition_mind: "You stop, confused for a moment about what you were doing.", weather: "The weather is turning.", darkness: "The light is going.", woke_cold: "You wake up shivering hard.", injury: "You have to stop.", something_noticed: "", passed_out: "",
  };
  function narrate(S, turn) { // built-in telling of a turn
    const p = [], lately = (S.chat || []).slice(-6).map((m) => m.text).join(" "), why = (k) => (WHY[k] && !lately.includes(WHY[k]) ? WHY[k] : ""); // don't repeat a warning from the last few turns
    for (const r of turn.results) {
      const t = r.actual >= 60 ? `${Math.floor(r.actual / 60)} h ${r.actual % 60 ? (r.actual % 60) + " min" : ""}`.trim() : `${r.actual} min`;
      p.push(`${r.label} (${t}). ${r.note || ""} ${why(r.why)}`.trim());
    }
    for (const e of turn.events) p.push((e.type === "fire_out" && e.min ? clock(e.min) + ": " : "") + e.text);
    return p.join("\n");
  }

  // What each part of a near-death experience is like. The AI gets the first text as a fact; the built-in telling uses the second.
  // How often each turns up comes from Rules.NDE.
  const SEEN = {
    peace: ["deep peace; nothing hurts any more", "Nothing hurts. You hadn't known how loud the hurting was until it stopped."], body: ["being outside their own body and looking down at it without alarm", "You are a little above the ground, looking at someone curled there in your clothes. You feel sorry for them, the way you would for a stranger."],
    light: ["a brilliant light that doesn't hurt to look at", "There's a light. It's brighter than snow at noon, and it doesn't hurt to look at."], tunnel: ["moving through a dark tunnel or passage", "You're moving, though you aren't walking, down a long dark passage with soft sides."],
    time: ["time stretching or stopping", "Time has come loose. This might be a second. It might be all winter."], place: ["being somewhere that is not the forest and not on any map", "The trees are gone. This is somewhere else, wide and quiet, with a sky you don't recognize."],
    joy: ["a plain, unreasonable joy", "Joy goes through you for no reason at all, like being small and picked up."], unity: ["feeling joined to everything, with no edge between self and world", "You can't find the place where you stop and everything else begins."],
    border: ["coming to an edge, and knowing that past it there's no coming back", "Ahead is an edge: a fence, a shoreline, a line in the grass. You know, without being told, that people don't come back across it."], senses: ["senses sharper than in life", "Everything is sharper than it ever was. You can hear each snowflake, each needle, land."],
    insight: ["suddenly understanding everything, in a way that won't go into words", "You understand it, all of it. It's so simple. You reach for the words and there aren't any."], presence: ["an unnamed presence close by, familiar, not identified", "Someone is with you. You can't see who. You've always known them."],
    thoughts: ["thoughts racing, very clear", "Your mind is quick and clear, faster than it has ever been."], past: ["scenes from their own life passing by, small ordinary ones", "Small things go by: a kitchen in the morning, a wet dog, a hand on the back of a bicycle seat."],
  };
  const vision = (S) => { // the built-in telling
    const o = S.out, p = o.seen.map((k) => SEEN[k][1]);
    if (o.undress) p.unshift("You're so warm. You fumble at your collar, wanting the jacket off.");
    return p.slice(0, -2).join(" ") + "\n\n" + p.slice(-2).join(" ") + "\n\n" + (o.dark ? "Then the comfort drains out of it. There's no floor, no sound and nobody, and it goes on in every direction. Somewhere behind you is a small, cold, heavy thing: your body." : "Somewhere behind you is a small, cold, heavy thing. It takes you a while to remember it: your body.") + " What do you hold on to?";
  };
  const back = (t) => ({
    awake: `You come back into your body all at once, like a dropped weight. Air drags into you, and everything hurts again. About ${t.minutes} minutes are gone. You're awake, just barely, and you've been given a little time.`,
    deeper: "You reach for it. For a moment there's cold on your face and the sound of your own breath. Then your grip slides, and you're under again, deeper. It hasn't let go of you yet. What do you hold on to?",
    rescued: "Voices. Hands under your shoulders, a light in your eyes, someone saying your name over and over.", dead: "You reach for it, and it's so far away. After a while you stop reaching.", timeout: "The dark goes on, and the hours go with it.",
  })[t.result];

  return { ACTIVITIES, LOST, SEEN, FIRST, PLANS, vision, back, WHO, origin, newRun, opening, spot, pack, facts, forecast, narrate, WHY, clock, F };
})();

// Two simple computer players, used to check that a run can be won and to balance the game
const Bots = (() => {
  const Q = { shelter: ["site", "frame", "cover", "ground"], fire: ["ignition", "tinder", "kindling", "fuel_ready"], signal: ["open_place", "contrast", "big"] };
  function basics(S, q) {
    const e = Engine.env(S), dry = (S.body.water / S.body.mass) * 100, st = Engine.site(S);
    if (S.body.injuries.some((w) => !w.treated && w.sev > 0.2) && S.min - (S.botAid || -999) > 200) { S.botAid = S.min; return { effect: "first_aid", minutes: 15, quality: q, done_steps: ["stop_bleeding", "cover", "support"] }; }
    if (dry > 1 && S.water + S.raw > 0.15) return { effect: "drink", amount: 0.6, minutes: 10 };
    if (dry > 1 && Engine.nearStream(S)) return { effect: "collect_water", minutes: 10 };
    if (dry > 1.5 && st?.fire > 0 && Engine.holds(S) > 0) return { effect: "melt_snow", minutes: 40 };
    if (S.body.kcal > 2500 && S.items.some((i) => Rules.ITEMS[i.id]?.kcal)) return { effect: "eat", minutes: 5 };
    return null;
  }
  function camp(S, q) {
    const st = Engine.site(S), ign = S.items.find((i) => Rules.ITEMS[i.id]?.ignite), e = Engine.env(S);
    if (!(st?.shelter.rain > 0.3)) return { effect: "shelter", minutes: 90, mets: 5, quality: q, done_steps: Q.shelter };
    if (S.search.window) return null; // someone is close: go and make noise instead
    const chilly = S.wet > 0.2 || e.temp < 3 || Engine.scores(S).core < 95, tired = S.body.fatigue > 45;
    if (ign && chilly && !tired && st.wood + st.fuel < 60 && e.phase !== "night") return { effect: "gather_wood", minutes: 60, mets: 4.5, quality: q };
    if (ign && chilly && !(st.fire > 0) && st.wood > 40 && S.min - (S.botFire || -999) > 90) { S.botFire = S.min; return { effect: "fire", minutes: 25, quality: q, items: [ign.id], done_steps: Q.fire }; }
    if (st.fire > 0 && st.fuel < 90 && st.wood > 0) return { effect: "feed_fire", minutes: 5 };
    return null;
  }
  function stay(S, q) {
    const e = Engine.env(S), b = basics(S, q); if (b) return b;
    if (Engine.minutesToDark(S) > 160 && !(Engine.site(S)?.signal > 0) && S.min < S.startMin + 60) return { effect: "signal", minutes: 40, mets: 4, quality: q, done_steps: Q.signal };
    const c = camp(S, q); if (c) return c;
    if (S.search.window) return { effect: "signal_sound", minutes: 10, quality: q };
    if (e.phase === "day" && !(Engine.site(S)?.signal > 0.15)) return { effect: "signal", minutes: 40, mets: 4, quality: q, done_steps: Q.signal };
    return e.phase === "night" && S.body.sleepDebt > 2 ? { effect: "sleep", minutes: 180 } : { effect: "rest", minutes: 60, mets: 1.3 };
  }
  function goer(S, q) {
    const e = Engine.env(S), b = basics(S, q); if (b) return b;
    if (e.phase === "night" || Engine.minutesToDark(S) < 75) return camp(S, q) || (S.body.sleepDebt > 1.5 ? { effect: "sleep", minutes: 180 } : { effect: "rest", minutes: 60, mets: 1.3 });
    if (S.body.fatigue > 72) return { effect: "rest", minutes: 60, mets: 1.3 };
    // Heads the way the map hint points, taking a trail or road when one goes about that way
    const go = S.origin.go || "downstream", deg = Rules.COMPASS[go], c = Engine.cellAt(S), n = Engine.loc(S).n;
    if (deg === undefined) return { effect: "move", direction: go, minutes: 60 };
    const fits = Engine.trackAt(S) && Engine.trackWays(S).some((x) => Math.abs((((Math.atan2((x.end % n) - c.c, c.r - Math.floor(x.end / n)) * 180) / Math.PI - deg + 900) % 360) - 180) < 55);
    const slow = S.botLast !== undefined && S.min - S.botLast < 15; S.botLast = S.min; // got nowhere last time: try something else
    if (slow && S.botTurn !== 1) { S.botTurn = 1; return { effect: "move", direction: "downhill", minutes: 40 }; }
    S.botTurn = 0;
    if (fits && !slow) { return { effect: "move", direction: "trail", target: go, minutes: 60 }; }
    return { effect: "move", direction: go, minutes: 60, pace: "normal" };
  }
  function play(S, brain, q) { for (let i = 0; i < 400 && S.status === "play"; i++) if (S.out) Engine.revive(S); else Engine.run(S, [brain(S, q)]); return S; }
  function copy(S, rng) { const { w, ...rest } = S; return Object.assign(structuredClone(rest), { w, rng }); }
  function fair(S) {
    const wins = (b) => { for (let i = 0; i < 4; i++) { const r = play(copy(S, i * 991 + 7), b, 3); if (r.status === "rescued" || r.status === "reached") return true; } return false; };
    return wins(stay) || wins(goer);
  }
  return { stay, goer, play, copy, fair };
})();
