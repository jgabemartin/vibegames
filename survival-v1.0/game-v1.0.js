// Survival!: screens, turns, saving, scoring and the debrief.
(() => {
  const VERSION = "1.0", SAVE = "survivalPnwRun", PAST = "survivalPnwPast";
  const $ = (id) => document.getElementById(id), clamp = Engine.clamp;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const mock = new URLSearchParams(location.search).get("ai") === "mock"; // for testing: canned AI, no key, no cost
  const ai = mock && window.MockAI ? window.MockAI : AI;
  let S = null, area = "pnw", busy = false, exchange = [], attempt = "", retry = null;

  function store(key, val) {
    try { if (val === undefined) return localStorage.getItem(key); if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) { /* private mode: no saving */ }
    return null;
  }
  const save = () => S && store(SAVE, JSON.stringify({ S, exchange, attempt }));

  // ---- Chat
  // Puts text on the page. The opening has a list and a key line; everything else is plain
  function fill(d, text) {
    if (!/^• /m.test(text)) { d.textContent = text; return; }
    const el = (tag, t) => { const x = document.createElement(tag); x.textContent = t; return x; }, KEY = "KEY INFORMATION:"; d.textContent = "";
    for (const part of text.trim().split(/\n{2,}/)) {
      const lines = part.split("\n"), list = lines.filter((x) => x.startsWith("• ")), rest = lines.filter((x) => !x.startsWith("• ")).join("\n");
      if (rest.startsWith(KEY)) { const p = el("p", rest.slice(KEY.length)); p.className = "key"; p.prepend(el("b", KEY)); d.append(p); } else if (rest) d.append(el("p", rest));
      if (list.length) { const u = el("ul", ""); u.append(...list.map((x) => el("li", x.slice(2)))); d.append(u); }
    }
  }
  function bubble(who, text) { const d = document.createElement("div"); d.className = who; fill(d, text); $("log").append(d); $("log").scrollTop = 1e9; return d; }
  function say(who, text) { S.chat.push({ who, text }); return bubble(who, text); }
  function stream(who, d = bubble(who, "")) { // fills in as the AI writes; an empty call starts over
    d.classList.add("wait"); let all = "";
    return { d, on: (t, reset) => { if (reset) all = ""; all += t; if (all) d.classList.remove("wait"); const near = $("log").scrollHeight - $("log").scrollTop - $("log").clientHeight < 140; d.textContent = all; if (near) $("log").scrollTop = 1e9; }, done: (t) => { d.classList.remove("wait"); fill(d, t); S.chat.push({ who, text: t }); $("log").scrollTop = 1e9; } };
  }
  function lock(on) { busy = on; $("send").disabled = on; document.querySelectorAll("#choices button").forEach((b) => (b.disabled = on)); if (!on && !S?.practice && innerWidth > 900) $("text").focus(); }

  // ---- Side panels
  function refresh() {
    if (!S) return;
    const b = Senses.body(S), w = Senses.weather(S), p = Senses.perceive(S);
    $("body").innerHTML = Object.values(b).map((x) => `<div class="stat b${Rules.band(x.score)}"><p><span>${x.label}</span><b>${esc(x.word)}</b></p><div class="bar"><i style="width:${Math.max(2, x.score)}%"></i></div></div>`).join("");
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), rows = (o) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(cap(v))}</dd>`).join("");
    $("around").innerHTML = rows({ Air: `${w.temp}${w.chill < Story.F(w.feels) - 6 && w.chill < 32 ? ", and the wind bites" : ""}`, View: w.seeing, ...(p.boat ? { Boat: S.boat.ice ? "stopped by slush" : p.boat.state || p.boat.where, Waves: p.boat.waves, Shore: p.boat.shore } : {}), Ground: S.boat?.afloat ? "" : `${p.place.ground_cover}, ${w.snow}`, Clothes: p.clothes });
    $("camp").innerHTML = S.boat?.afloat ? rows({ Camp: "none: you're out on the lake" }) : rows({ Shelter: p.camp_here.shelter, Bed: p.camp_here.bed, Fire: p.camp_here.fire, Wood: p.camp_here.spare_wood, Signal: p.camp_here.ground_signal });
    $("pack").innerHTML = Story.pack(S).map((x) => `<li>${esc(x)}</li>`).join("");
    const left = Math.max(0, S.endMin - S.min);
    const lost = !!S.out; document.body.classList.toggle("out", lost);
    $("left").textContent = lost ? "--:--" : `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(Math.floor(left % 60)).padStart(2, "0")}`; $("now").textContent = lost ? "Unconscious" : `Day ${p.time.day}, ${p.time.clock}`;
    $("text").placeholder = lost ? "What do you hold on to?" : "What do you do?"; $("send").textContent = lost ? "Hold on" : "Do it"; $("hint").textContent = lost ? "You've passed out. The state of your body and your camp set the odds of waking." : "Try anything, in your own words. Saying why helps your decision score.";
    $("mapnote").textContent = S.err < 200 ? "You're fairly sure where you are." : S.err < 700 ? "The circle is where you think you are. It's a rough guess." : "You could be anywhere in that circle, or outside it.";
    SkyView.show(S); MapView.draw($("mapc"), S); Sfx.scene(S);
  }

  // ---- A turn
  async function turn(text) {
    if (busy || !S || S.status !== "play") return;
    Sfx.init(); lock(true); clearRetry(); const before = JSON.stringify(S), asked = exchange.slice(); say("you", text);
    if (S.out) { try { await comeBack(text, true); } catch (e) { undo(before, asked, e); } finally { lock(false); save(); } return; }
    const wait = bubble("note", ""); wait.classList.add("wait");
    try {
      const r = await ai.referee(S, text, exchange);
      wait.remove(); settle(r.plan);
      if (!exchange.length) attempt = text;
      const asked = (job) => exchange.filter((x) => x.who === "Referee" && x.job === job).length, ask = (job) => { const q = AI.question(job, asked(job)); exchange.push({ who: "Player", text }, { who: "Referee", text: q, job }); say("ask", q); save(); };
      if (r.status === "clarify" && asked(r.clarify_job) < 2) return ask(r.clarify_job);
      const full = exchange.length ? exchange.filter((x) => x.who === "Player").map((x) => x.text).concat(text).join(" ") : text;
      if (r.status === "talk" || (r.status === "impossible" && !r.actions?.length) || !r.actions?.length) { exchange = []; say("story", r.reply || "Nothing comes of it."); save(); return; }
      // Whatever the referee let through, a complex job waits until the player has said how. After two tries it goes ahead as badly as it was described
      const told = new Map(); // one description can't cover two different jobs
      for (const [i, a] of r.actions.entries()) {
        const how = String(a.method || "").trim().toLowerCase(), reused = how && told.has(how) && told.get(how) !== a.effect && Rules.NEEDS_DETAIL.includes(a.effect); told.set(how, a.effect);
        if ((!reused && Engine.described(S, a, full, asked(a.effect) > 0)) || (!i && Engine.cannot(S, a))) continue;
        if (asked(a.effect) < 2) return ask(a.effect);
        a.quality = 0; a.done_steps = [];
      }
      exchange = [];
      await resolve(full, r, true);
    } catch (e) {
      if (!e?.kind) { undo(before, asked, e); if (!$("text").value) $("text").value = text; return; }
      wait.remove(); S.chat.pop(); $("log").querySelector(".you:last-of-type")?.remove(); if (!$("text").value) $("text").value = text;
      trouble(e);
    } finally { lock(false); save(); }
  }
  function trouble(e) {
    retry = bubble("note", e.message + " Your turn wasn't used. Send it again, or use the buttons for now.");
    choices();
  }
  // A bug in the game itself: put everything back as it was before the turn, so the run can go on
  function undo(before, asked, e) {
    console.error(e); S = JSON.parse(before); exchange = asked;
    $("log").textContent = ""; S.chat.forEach((m) => bubble(m.who, m.text)); $("say").hidden = $("hint").hidden = !!S.practice; refresh();
    retry = bubble("note", `The game hit a bug on that action, so it was undone. Sending the same thing will probably fail again: try something different, or use the buttons. (Details: ${String(e?.message || e).slice(0, 140)})`);
    choices();
  }
  function clearRetry() { retry?.remove(); retry = null; if (!S.practice) $("choices").hidden = true; }

  async function resolve(text, ruling, useAI) {
    const big = ruling.actions.some((a) => a.minutes >= 40 || Rules.UNTIL[a.until] || Rules.EFFECTS[a.effect]?.tech), before = big ? weigh(ruling) : null, alarm0 = Engine.scores(S);
    const t = Engine.run(S, ruling.actions); Sfx.act(t.results); Sfx.animals(S, t.from);
    for (const r of t.results) {
      if (r.tech) { const k = S.tech[r.tech] ??= { quality: -1, steps: [], best: [], tries: 0, worked: false }; k.tries++; k.best = [...new Set([...k.best, ...r.steps])]; if (r.ok && r.quality >= k.quality) Object.assign(k, { quality: r.quality, steps: r.steps, worked: true }); }
      S.log.push({ min: S.min, text: `${Story.clock(S.min)}: ${r.label}. ${r.note || ""}`.trim() });
    }
    for (const e of t.events) S.log.push({ min: S.min, text: e.text });
    if (before) S.decisions.push({ ...before, min: t.from, text: text.slice(0, 160) });
    save(); refresh();
    const s1 = Engine.scores(S);
    if (S.status === "play") { if (Object.keys(alarm0).some((k) => Rules.band(s1[k]) > Rules.band(alarm0[k]) && Rules.band(s1[k]) >= 3)) Sfx.warn(); else if (t.events.some((e) => ["searchers", "landmark"].includes(e.type))) Sfx.notice(); }
    const plain = () => Story.narrate(S, t);
    if (useAI) { const st = stream("story"); try { st.done(Senses.complete(S, await ai.narrate(S, text, t, st.on), t.events)); } catch (e) { st.done(plain()); if (!e.kind) console.error(e); } } else say("story", plain());
    if (S.status !== "play") await finish(); else if (S.out) await goUnder(useAI); else if (S.practice) choices();
  }

  // ---- The first decision: stay or hike out. S.plan is null while it's being asked; firstPlan is what the player chose
  function settle(plan) { if (S.plan === undefined) return; if (S.plan === null) $("choices").hidden = true; if (Story.plans(S)[plan] || plan === "stay" || plan === "go") { S.plan = plan; S.firstPlan ??= plan; } else S.plan ??= "open"; }
  function choosePlan(k) { if (busy) return; Sfx.init(); clearRetry(); exchange = []; say("you", Story.plans(S)[k][0]); settle(k); S.log.push({ min: S.min, text: `${Story.clock(S.min)}: Decided to ${{ stay: "stay and wait", go: "hike out", row: "keep rowing", shore: "go ashore" }[k]}.` }); say("ask", Story.plans(S)[k][1]); save(); if (S.practice) choices(); else { $("choices").hidden = true; if (innerWidth > 900) $("text").focus(); } }

  // ---- Passed out: what they live through, then a try at coming back
  async function tell(who, plain, useAI, call) { if (!useAI) return say(who, plain); const st = stream(who); try { st.done(await call(st.on)); } catch (e) { st.done(plain); if (!e.kind) console.error(e); } }
  async function goUnder(useAI) {
    Sfx.faint(); await tell("vision", Story.vision(S), useAI, (on) => ai.vision(S, on));
    S.out.told = true; save(); choices();
  }
  async function comeBack(text, useAI) {
    const t = Engine.revive(S), whole = (x) => (t.result === "awake" ? Senses.complete(S, x, t.events) : x), plain = whole(Story.back(t));
    for (const e of t.events) S.log.push({ min: S.min, text: e.text });
    save(); if (t.result === "awake") Sfx.wake();
    refresh(); $("choices").hidden = true;
    await tell(t.result === "deeper" ? "vision" : "story", plain, useAI, async (on) => whole(await ai.back(S, text, t, on)));
    if (S.status !== "play") await finish(); else if (S.out || S.practice) choices();
  }
  const HOLDS = ["Move one finger, then the next", "Listen for someone saying your name", "Feel for the cold ground under your back"];

  // Scores one decision before the dice are rolled, from what the player knew
  const FACES = { shelter: ["cold", "wetness", "wind"], insulate_ground: ["cold"], insulate_clothes: ["cold"], fire: ["cold", "wetness", "darkness"], gather_wood: ["cold"], feed_fire: ["cold"], dry_clothes: ["wetness", "cold"], collect_water: ["dehydration"], melt_snow: ["dehydration"], drink: ["dehydration"], sleep: ["exhaustion"], rest: ["exhaustion"], first_aid: ["injury"], signal: ["not_being_found"], signal_sound: ["not_being_found"], navigate: ["getting_lost"], eat: ["hunger"], row: ["swamping", "cold", "wind"], bail: ["swamping"] };
  function weigh(r) {
    const main = Engine.mainThreats(S), j = Engine.judge(S, r.actions), said = (r.threats_mentioned || []).some((t) => main.includes(t)), did = r.actions.some((a) => (FACES[a.effect] || []).some((t) => main.includes(t)));
    const threat = said ? 25 : did ? 19 : 4, supplies = r.considered_supplies ? 15 : 7;
    const crude = r.actions.some((a) => Rules.EFFECTS[a.effect]?.tech && (a.quality ?? 2) <= 1); // a good idea done badly isn't a good decision
    return { score: Math.round((threat + supplies + j.risk + j.options + j.margin) * (crude ? 0.7 : 1)), main: main[0], threat, better: j.better };
  }

  // ---- Buttons: practice mode, or a stand-in when the AI can't be reached
  const METHODS = {
    fire: ["How will you make the fire?", [["Snap dry twigs from low branches, build up from thin to thick, and light it on a base of rocks behind a log", 3, ["ignition", "tinder", "kindling", "wind_block", "dry_base", "fuel_ready"]], ["Pile up sticks from the ground and light them", 1, ["ignition"]], ["Hold a flame to a big fallen log", 0, ["ignition"]]]],
    shelter: ["How will you build it?", [["Lean poles on a fallen log, pile on boughs, and make a thick bed inside", 3, ["site", "frame", "cover", "ground", "small"]], ["Prop a few big branches together", 1, ["frame"]], ["Build a roomy hut so you can stand up", 1, ["frame", "cover"]]]],
    signal: ["How will you signal?", [["Stamp and line a big X with dark boughs in the most open spot", 3, ["open_place", "contrast", "big"]], ["Hang something on a tree here", 1, ["contrast"]]]],
    navigate: ["How will you work out where you are?", [["Line up the compass with ridges and creeks you can see, and check them against how far you've walked", 3, ["reference", "landmarks", "pace"]], ["Look for the brightest part of the sky and guess", 1, ["reference"]], ["Go with your gut feeling", 0, []]]],
    first_aid: ["How will you treat it?", [["Clean it, press, cover it and wrap it firmly", 3, ["stop_bleeding", "clean", "cover", "support"]], ["Wrap something around it quickly", 1, ["cover"]]]],
  };
  function options() {
    const st = Engine.site(S), o = [], add = (label, a, why) => o.push([label, { label, quality: 2, ...a }, why]), night = Engine.env(S).phase === "night", ign = Engine.flame(S), left = Engine.matches(S), laid = Engine.laid(S);
    if (S.boat?.afloat) {
      const B = S.boat, id = Engine.loc(S).boat.harbor;
      if (B.left) { add("Swim for shore", { effect: "row", direction: "to_shore", minutes: 20 }); add("Float and rest", { effect: "wait", minutes: 5 }); return o; }
      if (B.over) { add("Try to right the boat", { effect: "bail", minutes: 10 }); add("Kick for shore with the hull", { effect: "row", direction: "to_shore", minutes: 20 }); add("Hold on and rest", { effect: "wait", minutes: 5 }); return o; }
      if (B.ice) { add("Step into the water and wade ashore", { effect: "row", direction: "to_shore", in_water: "wading", quality: 1, minutes: 10 }); add("Take off your boots, socks and pants, then wade ashore", { effect: "row", direction: "to_shore", in_water: "wading", quality: 3, minutes: 10 }); }
      else add("Row for the nearest shore", { effect: "row", direction: "to_shore", minutes: 40 }); add("Row for the mouth of Sandy Creek", { effect: "row", direction: "to_landmark", target: id, minutes: 40 });
      if (B.water >= 0.03) add("Bail out the boat", { effect: "bail", minutes: 15 }); add("Ship the oars and rest", { effect: "rest", minutes: 15, mets: 1.3 }); add("Look for the shore", { effect: "scout", minutes: 10 }); add("Work out where you are", { effect: "navigate", minutes: 10 });
      add("Drink", { effect: "drink", amount: 0.4, minutes: 5 }); if (S.items.some((i) => Rules.ITEMS[i.id]?.kcal)) add("Eat something", { effect: "eat", minutes: 5 }); if (S.body.injuries.some((w) => !w.treated)) add("Treat your injury", { effect: "first_aid", minutes: 15 });
      return o;
    }
    if (S.boat) { const go = S.origin.go; for (const l of Engine.loc(S).landmarks) if (S.found[l.id] && l.shelter && !Engine.isHome(S, l.id) && Engine.landmarkAt(S)?.id !== l.id && Engine.dist(S.believed, S.found[l.id]) < 1200) add(`Go to ${l.name.replace(/^an? /, "the ").replace(/, dark$/, " (dark)").replace(/, (?!dark).*/, "")}`, { effect: "move", direction: "to_landmark", target: l.id, minutes: 40 }); for (const h of Engine.loc(S).roads) if (S.found[h.id]?.told) add("Head for Hamlin", { effect: "move", direction: "to_landmark", target: h.id, minutes: 60 }); else if (S.found[h.id]) add(`Go to ${h.name.replace(/^an? /, "the ").replace(/ with .*| by .*|,.*/, "")}`, { effect: "move", direction: "to_landmark", target: h.id, minutes: 40 }); add(`Walk ${go}, away from the lake`, { effect: "move", direction: go, minutes: 60 }); if (Engine.boatHere(S)) add("Push the boat back out and row for Sandy Creek", { effect: "row", direction: "to_landmark", target: Engine.loc(S).boat.harbor, minutes: 40 }); }
    else add("Follow the slope down for an hour", { effect: "move", direction: "downhill", minutes: 60 }); if (Engine.nearStream(S)) add("Follow the creek downstream", { effect: "move", direction: "downstream", minutes: 60 });
    if (Engine.trackAt(S) && S.boat) { const n = Engine.loc(S).n, c = Engine.cellAt(S), seen = new Set(); for (const w of Engine.trackWays(S)) { const d = Senses.dirName((w.end % n) - c.c, Math.floor(w.end / n) - c.r); if (!seen.has(d) && seen.size < 4) { seen.add(d); add(`Follow ${Engine.roadName(S, c.i, w.to) || (w.kind === "t" ? "the path" : "the buried road")} ${d}`, { effect: "move", direction: "trail", target: d, minutes: 60 }); } } } else if (Engine.trackAt(S)) { const up = Engine.trackWays(S), h = Engine.cellAt(S).elev; add("Follow the track onward", { effect: "move", direction: "trail", minutes: 60 }); if (up.some((x) => x.elev < h - 10)) add("Follow the track downhill", { effect: "move", direction: "trail_down", minutes: 60 }); if (up.some((x) => x.elev > h + 10)) add("Follow the track uphill", { effect: "move", direction: "trail_up", minutes: 60 }); }
    if (S.path.length > 2) add("Go back the way you came", { effect: "move", direction: "backtrack", minutes: 60 }); add("Climb for a better view", { effect: "move", direction: "uphill", minutes: 40 }); add("Look around", { effect: "scout", minutes: 15 });
    add("Build a shelter", { effect: "shelter", minutes: 90, mets: 5 }); add("Gather firewood", { effect: "gather_wood", minutes: 60, mets: 4.5 });
    if (st?.fire > 0) { const size = Engine.fireSize(st); add(size === "banked" ? "Build the fire back up" : "Feed the fire", { effect: "feed_fire", minutes: 5 }); for (const [k, t] of [["small", "Make the fire small, to save wood"], ["big", "Build a big fire, for more heat"], ["banked", "Bank the fire so it burns slowly"]]) if (k !== size) add(t, { effect: "feed_fire", minutes: 5, fire_size: k }); add("Dry your clothes by the fire", { effect: "dry_clothes", minutes: 60 }); add("Melt snow", { effect: "melt_snow", minutes: 40 }); } else if (Engine.coals(S)) add("Bring the fire back from the coals", { effect: "feed_fire", minutes: 10 }); else { if (laid && ign) add(ign.id === "matches" ? `Strike another match (${left} left)` : "Try lighting it again", { effect: "fire", minutes: 5, items: [ign.id], quality: laid.quality, done_steps: laid.steps, again: true }); add(ign?.id === "matches" ? (left === 1 ? "Light a fire (uses your last match)" : `Light a fire (uses 1 of your ${left} matches)`) : "Light a fire", { effect: "fire", minutes: 25, items: ign ? [ign.id] : [] }); }
    if (S.water + S.raw > 0.05 || Engine.nearStream(S)) add("Drink", { effect: "drink", amount: 0.4, minutes: 5 }); if (Engine.nearStream(S)) add("Fill up at the creek", { effect: "collect_water", minutes: 10 });
    if (S.items.some((i) => Rules.ITEMS[i.id]?.kcal) || S.forage) add("Eat something", { effect: "eat", minutes: 5 }); if (S.body.injuries.some((w) => !w.treated)) add("Treat your injury", { effect: "first_aid", minutes: 15 });
    if (!S.boat) { add("Make a ground signal", { effect: "signal", minutes: 40, mets: 4 }); add("Shout and listen", { effect: "signal_sound", minutes: 10 }); } add("Work out where you are", { effect: "navigate", minutes: 15 });
    add("Rest for an hour", { effect: "rest", minutes: 60, mets: 1.3 }); if (night) { add("Rest until daylight", { effect: "rest", minutes: 240, mets: 1.3, until: "daylight" }); add("Sleep until daylight", { effect: "sleep", minutes: 360, until: "daylight" }); } else add("Take a long nap", { effect: "sleep", minutes: 90 });
    return o;
  }
  function choices() {
    const box = $("choices"); box.hidden = false; box.textContent = "";
    const button = (label, fn) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.onclick = fn; box.append(b); };
    const act = async (label, a) => { if (busy) return; Sfx.init(); lock(true); clearRetry(); const before = JSON.stringify(S); exchange = []; say("you", label); try { await resolve(label, { actions: [a], threats_mentioned: [], considered_supplies: false }, false); } catch (e) { undo(before, [], e); } finally { lock(false); save(); } };
    requestAnimationFrame(() => ($("log").scrollTop = 1e9)); // the buttons take room from the story
    if (S.plan === null) { for (const [k, [label]] of Object.entries(Story.plans(S))) button(label, () => choosePlan(k)); return; }
    if (S.out) { for (const h of HOLDS) button(h, async () => { if (busy) return; Sfx.init(); lock(true); clearRetry(); const before = JSON.stringify(S); say("you", h); try { await comeBack(h, !S.practice); } catch (e) { undo(before, [], e); } finally { lock(false); save(); } }); return; }
    for (const [label, a] of options()) button(label, () => {
      const m = METHODS[a.effect]; if (!m || a.again) return act(label, a);
      box.innerHTML = `<p>${esc(m[0])}</p>`;
      const start = S.min % m[1].length; m[1].map((_, i) => m[1][(i + start) % m[1].length]).forEach(([t, quality, done_steps]) => button(t, () => act(t, { ...a, quality, done_steps }))); button("Never mind", choices);
    });
  }

  // ---- The end
  function tally() {
    const D = S.decisions, dq = D.length ? D.reduce((m, d) => m + d.score, 0) / D.length : 50, won = S.status === "reached" || S.status === "rescued", s = Engine.scores(S);
    const alive = S.status !== "dead", cond = alive ? (s.core + s.water + s.energy + s.fatigue + s.sleep + s.injury + s.mind) / 7 : 0;
    const objective = won ? 30 : alive ? 8 : Math.round((8 * (S.min - S.startMin)) / Rules.RUN_MIN);
    return { dq: Math.round(dq), decision: Math.round(dq * 0.4), objective, condition: Math.round(cond * 0.3), won, total: Math.round(dq * 0.4) + objective + Math.round(cond * 0.3) };
  }
  const title = () => (S.boat && S.status === "timeout" ? "Time ran out" : S.boat && S.status === "reached" ? "You reached the village" : TITLES[S.status]);
  const TITLES = { rescued: "Found", reached: "You made it out", dead: "You didn't make it", timeout: "The search was called off" };
  async function finish() {
    const T = tally(); T.won ? Sfx.saved() : Sfx.lost(); Sfx.scene(S);
    if (!S.closed) {
      window.Telemetry?.ended(S.status);
      const st = stream("story"), plain = { rescued: "Hands under your arms, a blanket, a voice asking your name. You've been found.", reached: S.boat ? "Someone wraps you in a blanket and sits you down by the stove. The road is still buried, but you're inside, and you're not alone." : "You step out onto the pavement and stand there swaying, one arm raised in the headlights.", dead: `${S.boat ? "The snow goes on falling over the lake." : "The forest goes on as it was."} In the end, it was ${S.cause}.`, timeout: "You're alive, but nobody is coming. Whatever happens next, you'll do it alone." }[S.status];
      try { S.closed = S.practice ? plain : await ai.close(S, { result: title(), cause: S.cause, hours_survived: Math.round((S.min - S.startMin) / 60), times_passed_out: S.faints?.length || 0, condition: Senses.perceive(S).body }, st.on); } catch (e) { S.closed = plain; }
      st.done(S.closed);
      const past = JSON.parse(store(PAST) || "[]"); past.unshift({ when: new Date().toISOString().slice(0, 10), result: title(), score: T.total, dq: T.dq, activity: S.origin.activityName, area: Story.spot(S).name, hours: Math.round((S.min - S.startMin) / 60) }); store(PAST, JSON.stringify(past.slice(0, 20)));
    }
    save(); debrief(T);
    const b = document.createElement("button"); b.type = "button"; b.textContent = "See your debrief"; b.onclick = () => debrief(T); $("choices").hidden = false; $("choices").replaceChildren(b); $("say").hidden = $("hint").hidden = true;
  }
  function debrief(T) {
    const D = S.decisions.slice().sort((a, b) => b.score - a.score), at = (d) => `Day ${Math.floor(d.min / 1440) - Math.floor(S.startMin / 1440) + 1}, ${Story.clock(d.min)}`, i0 = Math.floor(S.startMin / 60), i1 = Math.min(95, Math.ceil(S.min / 60)), cut = (a) => a.slice(i0, i1 + 1);
    const BETTER = { rest: "Resting would probably have been safer.", shelter: "Building a shelter would probably have served you better.", travel: "Moving on would probably have served you better.", signal: "Making a signal would probably have served you better.", fire: "Making a fire would probably have served you better.", shore: "Making for the nearest shore would probably have served you better.", harbor: "Rowing for the creek would probably have served you better.", bail: "Bailing would probably have served you better." };
    const THREAT = { cold: "the cold", wetness: "getting wet", wind: "the wind", dehydration: "dehydration", hunger: "hunger", exhaustion: "exhaustion", darkness: "the coming dark", getting_lost: "getting more lost", injury: "your injury", not_being_found: "not being found", heat: "the heat", swamping: "the boat filling with water" };
    const row = (n, v, m) => `<div><span>${n}</span><span class="bar"><i style="width:${(100 * v) / m}%"></i></span><span>${v} / ${m}</span></div>`;
    const date = (n) => new Date(Date.parse(S.w.start + "T00:00Z") + Math.floor(n / 1440) * 864e5).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
    const rain = cut(S.w.precip).reduce((a, b) => a + b, 0), q = S.search, heard = q.passes.slice(0, q.next).length;
    const luck = T.won && T.dq < 50 ? "You got out, but luck did a lot of the work." : !T.won && T.dq >= 65 ? "You decided well. This time it wasn't enough." : T.won ? "Good decisions, and they paid off." : "Some of your decisions made a hard situation harder.";
    const tips = Object.entries(S.tech).map(([k, t]) => [Rules.TECH[k], t]).filter(([d, t]) => t.best.length < Object.keys(d.steps).length).map(([d, t]) => `<li><b>${d.name}.</b> You didn't mention: ${Object.entries(d.steps).filter(([id]) => !t.best.includes(id)).slice(0, 3).map(([, x]) => x.charAt(0).toLowerCase() + x.slice(1)).join("; ")}.</li>`).join("");
    const item = (d) => `<li><b>${at(d)}:</b> “${esc(d.text)}” (${d.score} / 100)${d.better ? " " + BETTER[d.better] : ""}${d.threat < 10 ? ` The biggest danger just then was ${THREAT[d.main]}.` : ""}</li>`;
    const past = JSON.parse(store(PAST) || "[]").slice(1, 6);
    $("deb").innerHTML = `<h2>${title()}</h2><p class="story">${esc(S.closed || "")}</p>
      <div class="score"><div class="big">${T.total}</div>${row("Decisions", T.decision, 40)}${row("Objective", T.objective, 30)}${row("Condition", T.condition, 30)}</div><p>${luck} Your decision quality was ${T.dq} out of 100.</p>
      <div class="cols"><div><h3>Your best decisions</h3><ul>${D.slice(0, 3).map(item).join("") || "<li>No big decisions to judge.</li>"}</ul></div><div><h3>Your riskiest decisions</h3><ul>${D.length > 3 ? D.slice(-3).reverse().map(item).join("") : "<li>Too few to compare.</li>"}</ul></div></div>
      <h3>The real map</h3><canvas id="truemap" role="img" aria-label="The true map with your actual route"></canvas><p class="fine">The solid line is where you ${S.boat ? "rowed and walked" : "walked"}. ${S.boat ? "Places with someone there are yellow, contour lines red with heights in feet, buried roads solid brown, trails dashed. The land and its names are real, from near " + Engine.loc(S).place + ", but which houses are lit is made up." : "Plowed roads are yellow, contour lines red with heights in feet, old logging roads solid brown, trails dashed. The land and its names are real, from near " + Engine.loc(S).place + "."} You covered ${(S.walked / 1609).toFixed(1)} miles${S.boat ? ` on foot, and ${((S.rowed || 0) / 1609).toFixed(1)} on the water` : ""}.</p>
      <div class="cols"><div><h3>What you couldn't see</h3><ul>${S.boat && S.firstPlan ? `<li>You first chose to ${{ row: "keep rowing", shore: "go ashore" }[S.firstPlan] || "wait and see"}. ${S.landed ? `You reached land after about ${Math.max(5, Math.round((S.landed - S.startMin) / 5) * 5)} minutes on the water.` : "You never reached land."} Going straight in ends the danger from the lake sooner. The creek is usually a longer pull, but it's sheltered, and the village is about 3½ miles from there.</li>` : ""}${S.firstPlan && !S.boat ? `<li>You first chose to ${S.firstPlan === "stay" ? "stay and wait" : "hike out"}. ${S.origin.who === "nobody" ? "Nobody knew where you were, so hiking out usually gave better odds." : Engine.loc(S).ringed ? "Someone was going to miss you, but roads ring these woods, so staying and hiking out gave about the same odds." : "Someone was going to miss you, so staying usually gave better odds."}</li>` : ""}<li>This was real weather from ${date(S.startMin)} to ${date(S.min)}: ${Story.F(Math.min(...cut(S.w.temp)))} to ${Story.F(Math.max(...cut(S.w.temp)))}°F, gusts to ${Math.round(Math.max(...cut(S.w.gust)) * 2.237)} mph, and ${(rain / 25.4).toFixed(1)} inches of rain or melted snow.</li>
        <li>Your lowest body temperature was ${(S.coreLow * 1.8 + 32).toFixed(1)}°F.</li><li>${S.boat ? `No plow or search party could get out. The fire station and ${Engine.loc(S).roads.length - 1} houses in the village had someone there. Every farm outside it was empty.` : q.alarm === null ? "Nobody ever reported you missing." : q.alarm > S.min ? "Nobody had reported you missing yet." : `You were reported missing after about ${Math.round((q.alarm - S.startMin) / 60)} hours. Searchers went out ${heard} time${heard === 1 ? "" : "s"}.`}</li>
        ${(S.faints || []).map((f) => `<li>You passed out on ${at(f).replace("Day", "day")}, from ${f.cause}. ${f.woke ? `You came round about ${f.woke - f.min} minutes later.` : T.won ? "You were still out when they found you." : "You didn't come round."}</li>`).join("")}
        ${S.rawDrunk > 0.1 ? "<li>You drank untreated water. Most stomach bugs take days to show, so in a 72-hour emergency drinking it can be the right call.</li>" : ""}</ul></div>
        <div><h3>Technique</h3><ul>${tips || "<li>Nothing important was missing from the methods you described.</li>"}</ul></div></div>
      ${past.length ? `<h3>Earlier runs</h3><ul>${past.map((p) => `<li>${esc(p.when)}: ${esc(p.result)} on ${esc(p.activity)}${p.area ? ", " + esc(p.area) : ""}, ${p.score} points</li>`).join("")}</ul>` : ""}
      <p class="fine">A game, not a survival guide. Weather by Open-Meteo.com. Map data © OpenStreetMap contributors.${ai.usage.calls ? ` AI cost this session: about $${ai.usage.cost.toFixed(2)}.` : ""}</p><div class="row"><button id="again" type="button">New run</button><button id="shut" type="button" class="quiet">Close</button></div>`;
    $("debrief").showModal(); $("debrief").scrollTop = 0; MapView.draw($("truemap"), S, true);
    $("again").onclick = () => { $("debrief").close(); openStart(); }; $("shut").onclick = () => $("debrief").close();
  }

  // ---- Starting
  // Where the last runs in each area began, so the next one starts somewhere else
  function been(id, cell) { let all = {}; try { all = JSON.parse(store("survivalStarts")) || {}; } catch (e) { /* unreadable: start over */ } const a = Array.isArray(all[id]) ? all[id] : []; if (cell) { all[id] = [[cell.r, cell.c], ...a].slice(0, 12); store("survivalStarts", JSON.stringify(all)); } return a; }
  // What the last few stories used, so the next one is a different trip, gone wrong a different way. With an origin, notes it
  function told(o) { let p = {}; try { p = JSON.parse(store("survivalStories")) || {}; } catch (e) { /* unreadable: start over */ } for (const [k, n] of [["activity", 5], ["how", 8], ["why", 8], ["angle", 5]]) { p[k] = Array.isArray(p[k]) ? p[k] : []; if (o) p[k] = [o[k], ...p[k]].slice(0, n); } if (o) store("survivalStories", JSON.stringify(p)); return p; }
  async function begin(practice) {
    const msg = $("start-msg"), dif = $("p-dif").value, k = $("p-key").value.trim();
    if (!practice && !mock) { if (k) AI.setKey(k, $("p-remember").checked); if (!AI.key()) { $("keybox").open = true; msg.textContent = "Paste an API key, or choose Practice without AI."; $("p-key").focus(); return; } AI.setModel($("p-model").value); }
    $("go").disabled = $("practice").disabled = true;
    try {
      const seed = mock ? 4242 : (Math.random() * 2 ** 31) | 0, spot = spots(), id = spot.land, L = LOCATIONS[id];
      let w = null;
      if (!practice && !mock) { msg.textContent = "Checking your key..."; await AI.test(); }
      if ($("p-wx").value === "recent" && !L.storm && !mock) { msg.textContent = "Finding a stretch of real weather..."; try { w = await Weather.recent({ ...L, lat: spot.lat, lon: spot.lon }, dif, Math.random); } catch (e) { msg.textContent = "Couldn't get recent weather. Using a saved stretch."; } }
      if (!w) { const a = L.saved.slice().sort((x, y) => Weather.challenge(x) - Weather.challenge(y)); w = a[mock ? 2 : { easy: 0, normal: 1, hard: 2 }[dif] + Math.floor(Math.random() * 2)]; }
      msg.textContent = L.boat ? "Losing sight of shore..." : "Losing the trail...";
      await new Promise((ok) => setTimeout(ok, 30));
      S = Story.newRun({ seed, weather: w, locId: id, spot, past: mock ? {} : told(), avoid: been(id), difficulty: dif, player: { name: $("p-name").value.trim().replace(/[<>{}]/g, ""), experience: $("p-exp").value } });
      if (!mock) { been(id, Engine.cellAt(S)); spots(spot); told(S.origin); }
      window.Telemetry?.started(practice ? "practice" : "with-ai");
      S.chat = []; S.practice = practice; S.version = VERSION; exchange = [];
      $("log").textContent = ""; $("p-key").value = ""; msg.textContent = ""; lock(true); Sfx.hush(); show(); openIntro(); $("start").close(); Sfx.begin();
      const st = stream("story", $("intro-text"));
      if (practice) st.done(Story.opening(S)); else try { st.done((await ai.open(S, st.on)).trim() + "\n\n" + Story.facts(S)); } catch (e) { st.done(Story.opening(S)); if (!e.kind) console.error(e); }
      bubble("story", S.chat[0].text); S.intro = true; save(); openIntro();
    } catch (e) { msg.textContent = e.kind ? e.message : "Something went wrong starting the run."; if (!e.kind) console.error(e); lock(false); } finally { $("go").disabled = $("practice").disabled = false; }
  }
  // The opening story has a screen to itself. Play starts, with the first decision, when the player moves on
  function openIntro() {
    const L = Story.spot(S), done = !!S.intro, d = $("intro"); $("intro-place").textContent = `${L.name}, ${L.state}`; $("intro-when").textContent = `Day 1, ${Story.clock(S.startMin)}`;
    if (done) fill($("intro-text"), S.chat[0].text); else { $("intro-text").textContent = ""; $("intro-text").classList.add("wait"); }
    $("intro-go").hidden = !done; if (!d.open) { d.showModal(); d.scrollTop = 0; $("intro-place").focus(); } ridges();
  }
  function enter() {
    if (!S?.intro) return;
    Sfx.init(); delete S.intro; $("intro").close(); lock(false);
    if (S.plan === undefined) { S.plan = null; say("ask", Story.first(S)); }
    save(); refresh(); choices();
  }
  function show() { $("brand").textContent = Story.spot(S).name; $("say").hidden = $("hint").hidden = !!S.practice; $("choices").hidden = !S.practice; refresh(); }
  function resume() {
    const d = JSON.parse(store(SAVE)); S = d.S; for (const i of S.items) if (i.name === "book of matches") Object.assign(i, { name: "match", qty: 5 }); /* saved before matches were counted */ exchange = d.exchange || []; attempt = d.attempt || "";
    $("log").textContent = ""; S.chat.forEach((m) => bubble(m.who, m.text)); $("start").close(); show();
    if (S.intro) { lock(true); return openIntro(); }
    if (S.status !== "play") finish(); else if (S.out) { if (S.out.told) choices(); else { lock(true); goUnder(!S.practice).finally(() => { lock(false); save(); }); } } else if (S.practice || S.plan === null) choices();
  }
  function openStart(first) { // first: the page has just opened, so introduce the game before the choice of location
    let can = false; try { const d = JSON.parse(store(SAVE)); can = d?.S?.version === VERSION && d.S.v === 2 && d.S.status === "play" && d.S.chat.length > 0; } catch (e) { /* unreadable save */ }
    $("resume").hidden = !can; $("p-key").placeholder = AI.key() ? "Using the key you entered" : "sk-ant-..."; $("p-remember").checked = AI.remembered(); $("forget").hidden = !AI.key();
    $("keysay").textContent = AI.key() ? ": ready" : ": needs a key"; $("keybox").open = !AI.key() && !mock;
    step(null);
    if (first) $("step-welcome").hidden = !($("step-area").hidden = true);
    if (!$("start").open) $("start").showModal();
    if (first) { $("welcome-go").focus(); $("start").scrollTop = 0; }
    ridges();
  }
  // The real place this run's story is set in: one the last 19 runs in this area didn't use. With a place, notes it as used
  function spots(used) {
    let all = {}; try { all = JSON.parse(store("survivalSpots")) || {}; } catch (e) { /* unreadable: start over */ }
    const list = SPOTS[area], old = Array.isArray(all[area]) ? all[area] : [], ask = new URLSearchParams(location.search).get("place");
    if (used) return store("survivalSpots", JSON.stringify({ ...all, [area]: [used.id, ...old].slice(0, 19) }));
    if (mock) return list.find((x) => x.land === ask || x.id === ask) || list[0];
    const left = list.filter((x) => !old.includes(x.id)); const from = left.length ? left : list; return from[Math.floor(Math.random() * from.length)];
  }
  // Step one: where. Step two: what that place is like, and the settings
  function step(id) {
    $("step-welcome").hidden = true;
    $("step-area").hidden = !!id; $("step-setup").hidden = !id; $("start-title").textContent = id ? AREAS[id].name : "Survival!";
    if (id) {
      area = id; const A = AREAS[id]; $("resume").hidden = true; $("start-msg").textContent = ""; $("lead").textContent = A.intro; $("about-pic").dataset.loc = A.places[0]; $("p-wx").closest("label").hidden = !!LOCATIONS[A.places[0]].storm; // the lake always has its blizzard
      $("about").innerHTML = `<div><h3>Terrain</h3><p>${A.terrain}</p></div><div><h3>Weather</h3><p>${A.weather}</p></div><div><h3>What can kill you</h3><ul>${A.risks.map((x) => `<li>${x}</li>`).join("")}</ul></div>`;
      ridges();
    }
    $("start").scrollTop = 0; $("start-title").focus();
  }
  // Each picture shows the place's real ridgelines, looking north, with no hint of where anything is
  function ridges() {
    if (S) $("intro-pic").dataset.loc = S.loc;
    document.querySelectorAll("canvas[data-loc]").forEach((cv) => {
      const L = LOCATIONS[cv.dataset.loc], W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), g = cv.getContext("2d"); if (!W) return;
      cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const lo = Math.min(...L.elev), hi = Math.max(...L.elev), sky = g.createLinearGradient(0, 0, 0, H), cold = L.area === "adirondacks";
      sky.addColorStop(0, cold ? "#34475c" : "#3f5450"); sky.addColorStop(1, cold ? "#d9a68a" : "#c9b98f"); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      if (L.boat) { // flat country: a gray lake and snow
        const deep = g.createLinearGradient(0, 0, 0, H); deep.addColorStop(0, "#3a4650"); deep.addColorStop(0.5, "#8b98a0"); g.fillStyle = deep; g.fillRect(0, 0, W, H);
        const wave = (y, a, len, x) => y + Math.sin(x / len) * a + Math.sin(x / (len * 0.43) + 1) * a * 0.4;
        for (let k = 0; k < 5; k++) { const y = H * (0.5 + 0.11 * k), a = 2 + k * 1.6, len = 16 + k * 9;
          g.fillStyle = `rgb(${[92, 110, 120].map((v, i) => Math.round(v + ([20, 32, 40][i] - v) * (k / 4)))})`; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 3) g.lineTo(x, wave(y, a, len, x)); g.lineTo(W, H); g.fill(); }
        g.fillStyle = "rgba(240,244,246,.75)"; for (let i = 0; i < W / 4; i++) { const x = (i * 97.3) % W, y = (i * 53.7) % H, z = 1 + (i % 3) * 0.6; g.fillRect(x, y, z * 2.2, z); }
        return;
      }
      [0.1, 0.3, 0.52, 0.75, 0.95].map((f) => Math.floor(f * L.n)).forEach((r, k) => { const t = k / 4, a = cold ? [122, 138, 156] : [128, 150, 138], b = cold ? [24, 34, 42] : [22, 36, 29]; g.fillStyle = `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`; g.beginPath(); g.moveTo(0, H); for (let c = 0; c < L.n; c++) g.lineTo((c / (L.n - 1)) * W, H * (0.5 + 0.13 * k) - ((L.elev[r * L.n + c] - lo) / (hi - lo)) * H * 0.42); g.lineTo(W, H); g.fill(); });
    });
  }
  for (const id of ["p-model", "s-model"]) $(id).innerHTML = Object.entries(AI.MODELS).map(([k, m]) => `<option value="${k}"${k === AI.model() ? " selected" : ""}>${m.name.replace("Claude ", "")}: ${m.run}</option>`).join("");
  document.querySelectorAll(".area").forEach((b) => { const A = AREAS[b.dataset.area]; b.querySelector("b").textContent = A.name; b.querySelector("canvas").dataset.loc = A.places[0]; b.onclick = () => { Sfx.init(); step(b.dataset.area); }; });
  $("welcome-go").onclick = () => { Sfx.init(); openStart(); };
  $("back").onclick = () => openStart();
  $("intro-go").onclick = enter;
  $("intro").addEventListener("cancel", (e) => { e.preventDefault(); enter(); });
  $("f-start").onsubmit = (e) => { e.preventDefault(); Sfx.init(); begin(false); };
  $("practice").onclick = () => { Sfx.init(); begin(true); };
  $("resume").onclick = () => { Sfx.init(); if (AI.key() || mock || JSON.parse(store(SAVE)).S.practice) resume(); else { const k = $("p-key").value.trim(); if (!k) { step(LOCATIONS[JSON.parse(store(SAVE)).S.loc].area); $("resume").hidden = false; $("keybox").open = true; $("start-msg").textContent = "Paste your API key to continue that run."; $("p-key").focus(); return; } AI.setKey(k, $("p-remember").checked); $("p-key").value = ""; resume(); } };
  $("forget").onclick = () => { AI.forget(); $("start-msg").textContent = "Key forgotten."; openStart(); };
  $("intro").addEventListener("close", enter); // a second Escape closes a dialog whatever the page says
  $("start").addEventListener("cancel", (e) => { if (!S) e.preventDefault(); });
  $("say").onsubmit = (e) => { e.preventDefault(); const t = $("text").value.trim(); if (!t || busy) return; $("text").value = ""; turn(t); };
  $("text").onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("say").requestSubmit(); } };
  $("b-new").onclick = () => { if (!busy) openStart(); };
  $("b-sound").onclick = () => { Sfx.init(); Sfx.toggle(); if (S) Sfx.scene(S); soundLabel(); if (!Sfx.isMuted()) Sfx.notice(); };
  // Any tap or key lets the sound play or brings it back. Phones count a touch only when the finger lifts, so listen for that too
  for (const ev of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(ev, () => Sfx.init(), true);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && S) Sfx.init(); });
  function soundLabel() { $("b-sound").textContent = Sfx.isMuted() ? "Sound: off" : "Sound: on"; }
  soundLabel();
  $("b-settings").onclick = () => { const u = AI.usage; $("usage").textContent = u.calls ? `This session: ${u.calls} AI calls, about $${u.cost.toFixed(3)}, averaging ${(u.ms.reduce((a, b) => a + b, 0) / u.ms.length / 1000).toFixed(1)} seconds each.` : "No AI calls yet this session."; $("s-remember").checked = AI.remembered(); $("s-model").value = AI.model(); $("settings").showModal(); };
  $("s-save").onclick = () => { const k = $("s-key").value.trim() || AI.key(); if (k) AI.setKey(k, $("s-remember").checked); AI.setModel($("s-model").value); $("p-model").value = AI.model(); $("s-key").value = ""; $("settings").close(); };
  $("s-forget").onclick = () => { AI.forget(); $("usage").textContent = "Key forgotten."; $("s-remember").checked = false; };
  $("tabs").onclick = (e) => { const t = e.target.dataset.tab; if (!t) return; $("game").dataset.tab = t; document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === t)); refresh(); };
  addEventListener("resize", () => { refresh(); ridges(); });
  document.fonts?.ready.then(() => S && refresh());
  openStart(true);
})();
