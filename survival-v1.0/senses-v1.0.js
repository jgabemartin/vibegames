// Survival!: what the player can see, hear and feel, in words. The panel and the AI both get their
// facts from here, so neither can give away something the player hasn't discovered.
const Senses = (() => {
  const C8 = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  const dirName = (dx, dy) => C8[Math.round(((Math.atan2(dx, -dy) * 180) / Math.PI + 360) / 45) % 8];
  const steps = (v, table) => table.find(([m]) => v >= m)[1];

  function body(S) {
    const s = Engine.scores(S), b = S.body, dry = (b.water / b.mass) * 100;
    const core = b.core >= 38.5 ? "overheating, head pounding" : b.core >= 37.6 ? "uncomfortably hot" : b.core >= 36.5 ? (S.shiver > 0.8 ? "cold and shivering, but holding" : S.shiver > 0.15 ? "chilly" : S.dunk > 0.15 && Engine.env(S).temp < 5 ? "chilled, in wet clothes" : "warm enough")
      : b.core >= 36 ? "cold, shivering" : b.core >= 35 ? "shivering hard" : b.core >= 33 ? "shivering violently, clumsy" : b.core >= 31.5 ? "numb and slurring, shivering in waves" : "strangely calm, no longer shivering";
    return {
      core: { label: "Warmth", word: core, score: s.core },
      water: { label: "Hydration", word: steps(-dry, [[-1, "fine"], [-2, "thirsty"], [-3, "very thirsty, dry mouth"], [-6, "headache, dark urine, weak"], [-99, "dizzy, barely able to walk"]]), score: s.water },
      energy: { label: "Food energy", word: steps(-b.kcal, [[-900, "fed"], [-2500, "hungry"], [-6000, "very hungry"], [-12000, "weak with hunger"], [-1e9, "running on nothing"]]), score: s.energy },
      fatigue: { label: "Stamina", word: steps(-b.fatigue, [[-20, "fresh"], [-40, "a little tired"], [-60, "tired"], [-85, "worn out"], [-101, "ready to drop"]]), score: s.fatigue },
      sleep: { label: "Sleep", word: steps(-b.sleepDebt, [[-5, "awake"], [-8, "sleepy"], [-13, "fighting sleep"], [-99, "nodding off on your feet"]]), score: s.sleep },
      injury: { label: "Injury", word: b.injuries.length ? [...b.injuries.reduce((m, w) => { const k = w.name + (w.treated ? " (treated)" : ""); return m.set(k, (m.get(k) || 0) + 1); }, new Map())].map(([k, n]) => k + (n > 1 ? ` × ${n}` : "")).join(", ") : "unhurt", score: s.injury },
      mind: { label: "Thinking", word: steps(s.mind, [[85, "clear"], [65, "a bit slow"], [40, "foggy"], [0, "confused"]]), score: s.mind },
    };
  }

  function weather(S) {
    const e = Engine.env(S), w = e.wind * e.cv.wind, f = Story.F(e.temp);
    const inches = Math.round(e.ground * 39.4);
    return {
      temp: f <= 10 ? "bitterly cold" : f <= 25 ? "well below freezing" : f <= 32 ? "just below freezing" : f <= 40 ? "raw, a little above freezing" : f <= 52 ? "cool" : f <= 68 ? "mild" : f <= 82 ? "warm" : "hot",
      wind: w < 1 ? "still" : w < 3 ? "a light breeze" : w < 6 ? "a steady wind" : w < 10 ? "a strong wind" : "a punishing wind", gusty: e.gust * e.cv.wind > 9,
      falling: e.kind === "none" ? "nothing falling" : (e.precip < 0.6 ? "light " : e.precip < 2.5 ? "steady " : "heavy ") + e.kind,
      sky: e.phase === "night" && e.cloud < 60 ? (e.moonUp ? "broken clouds with moonlight" : "stars between clouds") : e.cloud < 25 ? "clear" : e.cloud < 60 ? "partly cloudy" : e.cloud < 90 ? "mostly cloudy" : "low, solid clouds",
      seeing: e.blown && e.vis < 2000 ? (e.vis < 400 ? "blowing snow, a few steps of view" : "blowing snow, short views") : e.vis < 400 ? "thick fog, a few steps of view" : e.vis < 2000 ? "misty, short views" : "clear air", change: e.trend < -2.5 ? "the air feels like worse weather is coming" : e.trend > 2.5 ? "it seems to be clearing" : "no obvious change",
      light: e.light > 0.6 ? "good light" : e.light > 0.35 ? "dim light" : e.light > 0.12 ? "very little light" : "near darkness", phase: e.phase, snow: S.boat?.afloat ? "snow driving over the water" : inches < 1 ? "no snow on the ground" : `about ${inches} inches of snow`,
      feels: e.temp, chill: Story.F(Weather.feels(e.temp, w)),
    };
  }

  // The boat, for the panel and the AI. null when a run has none
  function boat(S) {
    const B = S.boat; if (!B) return null; if (!B.afloat) return { where: Engine.boatHere(S) ? "stuck in the slush just off the beach here" : B.left ? "gone, adrift on the lake" : "left behind on the shore" };
    const H = Engine.waves(S), e = Engine.env(S), near = Engine.nearestLand(S), know = Engine.oriented(S, e), L = Engine.loc(S);
    return { where: B.ice ? "stopped by heavy slush at the edge of the shore ice, about 20 yards from the beach" : "out on the open lake", state: B.left ? "gone: you're in the water, swimming, and the wind has taken it" : B.over ? "swamped: you're in the water, holding on to the hull" : B.water < 0.08 ? "nearly dry inside" : B.water < 0.35 ? "a few inches of water in it" : B.water < 0.65 ? "about a third full of water, heavy" : "more than half full, wallowing",
      waves: H < 0.3 ? "a short chop" : H < 0.7 ? "steep little waves, up to your knees" : H < 1.3 ? "waves about 3 feet high" : H < 2 ? "waves 4 to 6 feet high" : "waves higher than your head",
      wind_pushes_you: know ? dirName(-Math.sin((e.dir * Math.PI) / 180), Math.cos((e.dir * Math.PI) / 180)) : "unsure", shore: B.ice ? "about 20 yards off, across slush and broken ice" : B.sighted ? `in sight${know ? ", to the " + dirName(near.x - S.pos.x, near.y - S.pos.y) : ""}` : `out of sight, somewhere to the ${L.boat.shore}` };
  }

  // The weather in a word or two, for the panel: what's falling comes first, then fog, then cloud
  function headline(S) {
    const e = Engine.env(S), w = weather(S), cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), sky = e.cloud < 25 ? "clear" : e.cloud < 60 ? "partly cloudy" : e.cloud < 90 ? "mostly cloudy" : "overcast";
    const fog = e.blown && e.vis < 2000 ? "blowing snow" : e.vis < 400 ? "thick fog" : e.vis < 2000 ? "mist" : "", hard = e.precip < 0.6 ? "light " : e.precip < 2.5 ? "" : "heavy ", fall = e.kind === "none" ? "" : e.kind === "snow" && blizzard(S) ? "blizzard" : hard + { rain: "rain", snow: "snow", sleet: "sleet" }[e.kind];
    const main = fall || fog || sky, rest = [fall && fog, main !== sky && sky, w.temp].filter(Boolean);
    return { main: cap(main), rest: cap(rest.join(", ")) };
  }
  // NWS: a blizzard is snow with wind of 35 mph (15.6 m/s) and sight under a quarter mile
  const blizzard = (S) => { const e = Engine.env(S); return e.wind * e.cv.wind >= 15.6 && e.vis < 400; };

  // An injury in Claude's telling that the player doesn't have. Returns the words, or "" if there's nothing wrong.
  // fresh: the opening, when even an ache would be wrong. Cold hands and tired legs are left alone after that.
  const PART = "ankles?|knees?|wrists?|elbows?|shoulders?|ribs?|hips?|hands?|palms?|fingers?|thumbs?|knuckles?|legs?|shins?|cal(?:f|ves)|thighs?|foot|feet|toes?|heels?|arms?|forearms?|head|skull|scalp|forehead|back|spine|cheeks?|lips?";
  const HARMED = "twisted|sprained|wrenched|bruised|broken|fractured|cracked|dislocated|torn|gashed|sliced|bleeding|bloody|bloodied|swollen|throbbing|injured|wounded|blistered|frostbitten|frost-nipped|bandaged|splinted|bad";
  const TELLS = [`\\b(?:${HARMED}) (?:left |right |lower )?(${PART})\\b`, `\\b(${PART}) (?:[a-z']+ ){0,3}?(?:throb\\w*|hurts?|swell\\w*|swollen|bleed\\w*|sprained|twisted|wrenched|bruised|gives? (?:out|way))\\b`,
    `\\b(?:twist|sprain|wrench|gash|bruise|bang|slice|cut|break|hurt|injure)(?:e?s|e?d)? your (?:[a-z]+ )?(${PART})\\b`, `\\brolls? your (?:[a-z]+ )?(ankle)\\b`, "\\b(?:you(?:'re)? limp\\w*|your limp|your (?:injur|wound|bruis|sprain)\\w*|you(?:'re| are) (?:hurt|injured|bleeding|wounded)|blood (?:runs|drips|seeps|wells|soaks))\\b"].map((x) => new RegExp(x, "i"));
  const ACHES = new RegExp(`\\b(?:sore|aching|stiff|painful) (?:[a-z]+ )?(?:${PART})\\b|\\b(?:${PART}) (?:[a-z']+ ){0,2}?(?:ache|aches|aching|sore|stiff|burn|burns|burning)\\b|\\b(?:exhausted|starving|in pain|injur(?:y|ies|ed))\\b`, "i");
  function phantom(S, text, fresh) {
    const mine = S.body.injuries.map((w) => w.name).join(" "), same = { palm: "hand", thumb: "finger", knuckle: "finger", leg: "knee|ankle", foot: "ankle", feet: "ankle", hand: "hand|finger", finger: "finger|hand", spine: "back", side: "rib" };
    for (const line of String(text).split(/(?<=[.!?])\s+|\n+/)) {
      if (/\b(?:no|not|never|nothing|without|unhurt|uninjured|neither)\b|n['\u2019]t\b/i.test(line)) continue;
      const plain = line.replace(/\u2019/g, "'");
      for (const re of TELLS) {
        const m = re.exec(plain); if (!m) continue;
        const part = (m[1] || "").toLowerCase().replace(/s$/, "");
        if (!part ? mine : new RegExp(same[part] || part, "i").test(mine)) continue;
        if (part && !fresh && /^(?:hand|finger|thumb|knuckle|palm|toe|foot|feet|cheek|lip)$/.test(part) && /\b(?:cold|wind|freez\w*|chill|numb\w*)\b/i.test(plain)) continue;
        return m[0];
      }
      const a = fresh && ACHES.exec(plain); if (a) return a[0];
    }
    return "";
  }
  // Adds any new injury the telling left out, in the game's own words
  function complete(S, text, events) {
    const HURT = /wrench|twist|sprain|bruis|cut|slic|gash|burn|sear|sting|blister|pull|strain|tear|tore|frost|numb|white|feeling|hurt|pain|throb|swell|swoll|ache|bleed|blood|scrap/i, PLACE = { knee: /knee/i, ankle: /ankle/i, ribs: /rib/i, hip: /hip\b/i, hand: /\b(?:hand|palm)/i, fingers: /finger|thumb|knuckle/i, back: /\b(?:your|lower) back\b/i };
    const said = String(text).split(/(?<=[.!?])\s+/), pairs = said.map((x, i) => x + " " + (said[i + 1] || "")); // the part and the harm can be a sentence apart: "your fingers go stiff. They're frost-nipped"
    const left = events.filter((e) => e.type === "injury" && !Object.entries(PLACE).some(([k, re]) => new RegExp("You have [^.]*\\b(?:" + k + "|" + (k === "back" ? "back muscle" : k) + ")\\b").test(e.text) && pairs.some((x) => re.test(x) && HURT.test(x))));
    return left.length ? text.trim() + "\n\n" + left.map((e) => e.text).join(" ") : text;
  }

  // Real names on the player's map, for the referee: so "head for Echo Mountain" can be understood. Only what they've seen
  function named(S) {
    const L = Engine.loc(S), here = Engine.cellAt(S).i, know = Engine.oriented(S, Engine.env(S)), at = new Map(Object.entries(S.seen).map(([k, i]) => [i, k.split(",").map((v) => (+v + 0.5) * L.cell)]));
    return (L.labels || []).map(([kind, name, squares]) => {
      const d = squares.filter((i) => at.has(i) && (kind !== "road" || S.tracks?.[i])).map((i) => { const [y, x] = at.get(i); return { x: x - S.believed.x, y: y - S.believed.y, m: Math.hypot(x - S.believed.x, y - S.believed.y) }; }).sort((a, b) => a.m - b.m)[0];
      return d && { name, kind, right_here: squares.includes(here), rough_direction: know ? dirName(d.x, d.y) : "unsure", rough_distance_miles: +(d.m / 1609).toFixed(1) };
    }).filter(Boolean).sort((a, b) => a.rough_distance_miles - b.rough_distance_miles).slice(0, 10);
  }

  // Everything the AI is allowed to know about the moment
  function perceive(S) {
    const e = Engine.env(S), c = Engine.cellAt(S), nb = Engine.neighbors(S, c.r, c.c), know = Engine.oriented(S, e), lm = Engine.landmarkAt(S, c), st = Engine.site(S), cv = Engine.cover(S), w = weather(S), b = body(S);
    const lo = nb.reduce((m, n) => (n.elev < m.elev ? n : m)), hi = nb.reduce((m, n) => (n.elev > m.elev ? n : m));
    const way = (n) => (know ? dirName(n.c - c.c, n.r - c.r) : null), grade = (hi.elev - lo.elev) / 500;
    const far = Object.entries(S.found).filter(([id]) => id !== lm?.id).map(([id, p]) => {
      const L = Engine.loc(S).landmarks.find((l) => l.id === id), d = Math.hypot(p.x - S.believed.x, p.y - S.believed.y);
      return { id, name: L.name, rough_direction: know ? dirName(p.x - S.believed.x, p.y - S.believed.y) : "unsure", rough_distance_miles: +(d / 1609).toFixed(1) };
    });
    const tk = Engine.trackAt(S, c), T = tk && Rules.TRACK[tk], L0 = Engine.loc(S), runs = tk ? Engine.trackWays(S, c.i).map((x) => { const dr = Math.floor(x.end / L0.n) - c.r, dc = (x.end % L0.n) - c.c; return `${x.elev > c.elev + 15 ? "uphill" : x.elev < c.elev - 15 ? "downhill" : "along the level"}${know ? " to the " + dirName(dc, dr) : ""}`; }) : [];
    const track = tk ? `${Engine.roadName(S, c.i) ? Engine.roadName(S, c.i) + ", " : ""}${Engine.trackName(S, tk, e.ground > 0.08)}, running ${[...new Set(runs)].slice(0, 4).join(" and ") || "nowhere clear"}` : null;
    const d = Math.floor(S.min / 1440), left = Engine.minutesToDark(S), water = Engine.creekDist(S);
    return {
      conscious: !S.out, time: { day: d + 1 - Math.floor(S.startMin / 1440), clock: Story.clock(S.min), hours_since_start: Math.round((S.min - S.startMin) / 60), part: w.phase, sunset_in_minutes: w.phase === "day" ? Math.round(left) : null },
      player_is: S.boat?.afloat ? (S.boat.over ? `in the lake up to the neck, ${S.boat.left ? "swimming, with no boat" : "holding on to the swamped hull"}. Their body, clothes and hands are under water, not out in the air` : "sitting in the rowboat, out of the water") : "on land",
      weather: { temperature: w.temp, wind: w.wind + (w.gusty ? ", gusting" : ""), falling: w.falling, sky: w.sky, view: w.seeing, light: w.light, trend: w.change },
      place: { ground_cover: Engine.loc(S).cover_names?.[c.cover] || e.cv.name, slope: S.boat?.afloat ? "flat water" : grade > 0.45 ? "very steep" : grade > 0.22 ? "steep" : grade > 0.1 ? "sloping" : "gentle", snow: w.snow, downhill_is: S.boat?.afloat ? "none" : way(lo) || "clear from the slope", uphill_is: S.boat?.afloat ? "none" : way(hi) || "clear from the slope",
        creek: S.boat?.afloat ? "you are on the lake" : c.stream ? "a creek runs right here" : water < 250 && Engine.nearStream(S) ? "you can hear running water close by" : Engine.nearStream(S) ? "no running water, but a lake or pond is close by" : water < 350 ? "faint running water, some way off" : "no sound of water", landmark_here: lm && S.found[lm.id] ? lm.name + ". " + lm.note : null, trail_or_road_here: track },
      ...(S.boat ? { boat: boat(S) } : {}), knows_compass_directions: know, remembered_landmarks: far, sense_of_position: S.err < 200 ? "fairly sure where they are" : S.err < 700 ? "only a rough idea" : "badly lost",
      camp_here: { shelter: cv.rain > 0.7 ? "a solid shelter" : cv.rain > 0.4 ? "a rough shelter" : cv.wind > 0.2 ? "a little cover" : "none", bed: cv.ground > 0.5 ? "a thick dry bed" : cv.ground > 0.2 ? "a thin layer" : "bare ground",
        fire: st?.fire > 0 ? `${Engine.fireSize(st) === "banked" ? "banked low" : `a ${Engine.fireSize(st)} fire`}, about ${Engine.span(Engine.burnMins(st, st.fuel))} of wood on it` : Engine.coals(S) ? `hot coals, for about ${Engine.span(Math.max(5, Math.round(Engine.coals(S) / 5) * 5))}` : Engine.laid(S) ? "laid but not lit" : "none", spare_wood: st?.wood > 5 ? `about ${Engine.span(Engine.pileMins(st))} of burning` : "none", ground_signal: st?.signal > 0.5 ? "big and clear" : st?.signal > 0.1 ? "weak" : "none" },
      body: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.word])), injuries: S.body.injuries.length ? S.body.injuries.map((w) => ({ injury: w.name, cause: w.how || "happened earlier in this run", at: w.min ? Story.clock(w.min) : null, treated: w.treated })) : "none: the player is unhurt", clothes: S.wet > 0.6 ? "soaked" : S.wet > 0.35 ? "wet" : S.wet > 0.15 ? "damp" : "dry",
      carrying: S.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty })), safe_water_liters: +S.water.toFixed(1), untreated_water_liters: +S.raw.toFixed(1), foraged_food: S.forage > 0,
      materials_nearby: Rules.MATERIALS.filter((m) => Engine.available(S, m)), distant_animal: S.heard && S.min - S.heard.min <= 60 ? S.heard.what : null, searchers_close_now: S.search.window ? (S.search.window.kind === "air" ? "a helicopter can be heard" : "distant shouts or whistles") : null,
    };
  }
  return { boat, body, weather, headline, perceive, named, phantom, complete, dirName };
})();
