// Survival!: how each run begins, plus the built-in text used when the AI isn't available.
const Story = (() => {
  // Each activity: when it fits, clothing (clo and rain shell 0-1), gear always carried, and gear sometimes carried
  const ACTIVITIES = [
    { id: "hike", name: "a day hike", clo: 1.7, shell: 0.55, maxSnow: 0.5, always: [], maybe: ["paper_map", "sit_pad", "spare_socks", "headlamp", "whistle"] },
    { id: "snowshoe", name: "a snowshoe trip", clo: 2, shell: 0.6, minSnow: 0.3, always: ["snowshoes"], maybe: ["sit_pad", "headlamp", "foil_blanket", "metal_bottle"] },
    { id: "snowmobile", name: "a snowmobile ride", clo: 2.4, shell: 0.7, minSnow: 0.3, open: true, always: [], maybe: ["tow_strap", "flare", "lighter", "bright_vest", "headlamp"] },
    { id: "ski", name: "a ski tour", clo: 1.9, shell: 0.7, minSnow: 0.3, always: ["skis"], maybe: ["foil_blanket", "headlamp", "metal_bottle", "whistle"] },
    { id: "hunt", name: "a late-season elk hunt", clo: 2.2, shell: 0.5, months: [10, 11, 12], always: ["bright_vest"], maybe: ["rope", "lighter", "garbage_bag", "ferro_rod"] },
    { id: "mushroom", name: "a mushroom-picking trip", clo: 1.5, shell: 0.45, maxSnow: 0.15, always: ["basket"], maybe: ["bandana", "garbage_bag", "lighter", "paper_map"] },
    { id: "xcski", name: "a cross-country ski trip", clo: 1.7, shell: 0.6, minSnow: 0.2, always: ["xc_skis"], maybe: ["spare_socks", "headlamp", "sit_pad", "foil_blanket", "paper_map"] },
    { id: "bike", name: "a mountain bike ride", snowy: "a winter mountain bike ride", clo: 1.7, shell: 0.6, maxSnow: 0.5, open: true, always: ["bike_tool"], maybe: ["inner_tube", "headlamp", "bright_vest", "lighter"] },
    { id: "board", name: "a backcountry snowboard trip", clo: 2, shell: 0.7, minSnow: 0.35, always: ["splitboard"], maybe: ["foil_blanket", "headlamp", "whistle", "bright_vest"] },
    { id: "climb", name: "a peak climb", snowy: "a winter peak climb", clo: 2, shell: 0.65, always: ["microspikes"], maybe: ["headlamp", "foil_blanket", "paper_map", "rope", "spare_socks"] },
    { id: "bird", name: "a birdwatching trip", clo: 1.9, shell: 0.5, always: ["binoculars"], maybe: ["sit_pad", "bandana", "paper_map", "spare_socks", "headlamp"] },
    { id: "run", name: "a long trail run", clo: 1.4, shell: 0.55, maxSnow: 0.15, always: [], maybe: ["headlamp", "foil_blanket", "whistle", "bright_vest"] },
    { id: "icefish", name: "an ice-fishing trip", clo: 2.3, shell: 0.6, minSnow: 0.15, area: "adirondacks", months: [12, 1, 2, 3], always: ["fishing_line"], maybe: ["lighter", "sit_pad", "headlamp", "rope", "garbage_bag"] },
    { id: "tree", name: "a trip to cut a Christmas tree", clo: 1.9, shell: 0.5, area: "pnw", months: [11, 12], open: true, always: ["hand_saw", "rope"], maybe: ["lighter", "bright_vest", "headlamp", "tow_strap"] },
    { id: "duck", name: "a duck hunt", clo: 2.4, shell: 0.75, boat: true, months: [11, 12, 1], always: ["duck_call"], maybe: ["lighter", "headlamp", "rope", "flare"] },
    { id: "trout", name: "a brown trout fishing trip", clo: 2.2, shell: 0.7, boat: true, always: ["fishing_line"], maybe: ["lighter", "headlamp", "rope", "metal_bottle"] },
    { id: "ferry", name: "a trip to row an old boat back to its winter berth", clo: 2.1, shell: 0.65, boat: true, always: ["rope"], maybe: ["headlamp", "flare", "garbage_bag", "bandana"] },
    { id: "ice", name: "a trip to photograph the lake ice", clo: 2.1, shell: 0.65, boat: true, always: ["camera"], maybe: ["headlamp", "garbage_bag", "spare_socks", "lighter"] },
    { id: "seabird", name: "a trip to count winter ducks and gulls", clo: 2.1, shell: 0.65, boat: true, always: ["binoculars"], maybe: ["headlamp", "spare_socks", "garbage_bag", "flare"] },
    { id: "photo", name: "a photography outing", clo: 1.8, shell: 0.5, always: ["camera"], maybe: ["headlamp", "garbage_bag", "spare_socks", "sit_pad", "lighter"] },
  ];
  // How they got lost. group: only when others were along. wx: only when that morning's real weather fits. only: trips it suits.
  const SLOPES = ["ski", "board", "climb", "snowshoe", "hike"], LOOKING = ["photo", "bird", "mushroom", "tree", "hunt"], RIDES = ["snowmobile", "bike"]; // rides have their own reasons, since the machine has to be left behind
  const LOST = {
    fog: { text: "lost sight of the group when the clouds dropped over the slope", group: true, wx: "clouds" }, clouds: { text: "lost the trail when the clouds came down and hid every landmark", wx: "clouds" }, squall: { text: "got caught in a burst of heavy snow that covered the tracks back", wx: "snow" },
    help: { text: "went looking for a companion who had fallen behind, and lost the track", group: true }, ahead: { text: "went on ahead of the others and missed the place where they turned off", group: true }, split: { text: "split up from the others to look for the trail, and couldn't find them again", group: true },
    turn: { text: "took a wrong turn at an unmarked fork and kept going too long" }, dusk: { text: "followed what looked like a trail until it faded out" }, blazes: { text: "trusted a line of old trail markers that led nowhere" },
    shortcut: { text: "tried a shortcut between two trails and never came out on the second one" }, blowdown: { text: "worked around a long tangle of fallen trees and couldn't find the trail on the other side" }, creek: { text: "crossed a creek to get past a bad stretch, and couldn't find the trail on the far side" },
    washout: { text: "came to a place where the trail had slid away, went around it, and never picked it up again" }, dropped: { text: "went back for something dropped along the trail and took the wrong fork" },
    bank: { text: "walked down a long snowy bank to look for the trail, and found it too slick to climb back up", snow: 0.15 }, tracks: { text: "followed someone else's tracks, which ended in the middle of nowhere", snow: 0.05 },
    ridge: { text: "came down the wrong side of a ridge and didn't notice until the bottom", only: SLOPES }, animal: { text: "followed fresh animal tracks away from the trail and lost the way back", only: ["photo", "bird", "hunt", "snowshoe"] },
    absorbed: { text: "drifted from one good spot to the next, then looked up with no idea which way was back", only: LOOKING },
    breakdown: { text: "had the snowmobile bog down and die in deep snow, then walked away from it in the wrong direction", only: ["snowmobile"] }, gas: { text: "ran the snowmobile out of gas on a loop that was longer than it looked, and set off on foot the wrong way", only: ["snowmobile"] }, buried: { text: "got the snowmobile stuck in a creek bed, went for help on foot, and lost the way", only: ["snowmobile"] },
    chain: { text: "broke the bike's chain far from anywhere, left it, and tried to walk out a shorter way", only: ["bike"] }, flat: { text: "ruined a wheel on a hidden rock, left the bike, and lost the trail on the walk out", only: ["bike"] }, deep: { text: "left the bike where the snow got too deep to ride, went on by foot, and couldn't find the way back to it", snow: 0.1, only: ["bike"] },
  };
  Object.assign(LOST, Object.fromEntries(Object.entries({ // in the boat
    whiteout: "lost sight of the shore when the snow closed in", motor: "had the outboard motor quit, and drifted a long way while trying to start it", anchor: "had the anchor line part in the wind, and were blown along before the oars were out",
    chase: "rowed after a bag of gear that had blown overboard, and looked up to find the shore gone", late: "stayed out for one more hour after the sky went dark in the west", bank: "rowed toward what looked like the shore, and it was only a wall of snow over the water",
    gull: "followed a raft of ducks farther out than planned, and turned around into the wind", launch: "misjudged how fast the wind was pushing the boat along, and couldn't find the launch again", calm: "went out in a calm between two bands of snow, and the second one came sooner than expected",
  }).map(([k, text]) => ["boat_" + k, { text, boat: true }])));
  const lost = (o) => LOST[o.how].text;
  // Why they went, and how the telling begins: small things that make each opening its own
  const WHY_GO = ["it was the first free day in weeks", "a friend had talked about this place for years", "they wanted one quiet day in the woods", "they were keeping a promise to themselves to get outside more", "they had been here once as a child and wanted to see it again", "it was their birthday, and this was the present they wanted", "they were trying out new gear", "they were training for something bigger in the spring", "they had seen one photo of this place and couldn't let it go", "a hard week at work made the woods look good", "it was a yearly tradition", "they had canceled this trip twice already and weren't going to do it again"];
  const ANGLES = ["Begin at the moment they admit to themselves that they're lost, then go back to the morning.", "Begin with one ordinary detail of the drive or the trailhead this morning.", "Begin with a sound, or with the lack of one.", "Begin with the exact mistake, told plainly.", "Begin with what they were enjoying just before it went wrong.", "Begin with something someone said to them before they left.", "Begin with their own tracks, or the ground at their feet.", "Begin with the plan for the day, and when they were supposed to be back."];
  const WHO = {
    partner: "They were with other people, who will have noticed by now that they're missing.", tonight: "Someone at home expects a call tonight.",
    two_days: "They told people they'd be out for a couple of days, so nobody is expecting them yet.", nobody: "They didn't tell anyone where they were going.",
  };
  const PHONE = ["left in the car", "dead, because the cold drained the battery", "showing no service, then dead within the hour", "lost somewhere on the way down"];
  // The same, for a run that starts on the water
  // Nobody is ashore, nobody is waiting to hear from them, and the blizzard rules out any rescue: the way out is on foot
  const WHO_BOAT = "They came alone. Nobody is waiting for them on shore, and nobody is expecting a call. The blizzard has stopped all rescue on the water, on the roads and in the air, so nobody is coming. The only way to survive is to get ashore and hike to safety.";
  const PHONE_BOAT = ["left in the car", "dead, because the cold drained the battery", "soaked by spray, and dead", "dropped over the side"];
  const who = (S) => (S.boat ? WHO_BOAT : WHO[S.origin.who]);
  const ALWAYS = ["water_bottle", "compass", "matches", "swiss_knife"]; // in every backpack

  function origin(r, w, player, difficulty, L = LOCATIONS.rainier, spot = {}, past = {}) {
    // fresh: picks one that hasn't come up in recent runs, when there is one
    const pick = (a) => a[Math.floor(r() * a.length)], fresh = (key, a) => { const b = a.filter((x) => !past[key]?.includes(x)), c = a.filter((x) => x !== past[key]?.[0]); return pick(b.length ? b : c.length ? c : a); }, month = +w.start.slice(5, 7);
    const mean = w.temp.reduce((m, x) => m + x, 0) / w.temp.length;
    const snow = mean > 6 ? 0 : +((L.startSnow[month] || 0) * (0.75 + r() * 0.5)).toFixed(2);
    const suits = ACTIVITIES.filter((a) => !a.boat === !L.boat && (!a.open || spot.sled) && (a.id !== "hunt" || !spot.park) && (!a.area || a.area === L.area) && snow >= (a.minSnow || 0) && snow <= (a.maxSnow ?? 9) && (!a.months || a.months.includes(month)));
    const actId = fresh("activity", suits.flatMap((a) => (a.open ? [a.id, a.id, a.id] : [a.id]))), act = ACTIVITIES.find((a) => a.id === actId); // rides fit few places, so they're likelier there
    const who = pick(L.boat ? ["nobody"] : { easy: ["partner", "tonight", "tonight"], normal: ["partner", "tonight", "tonight", "two_days", "nobody"], hard: ["tonight", "two_days", "two_days", "nobody", "nobody"] }[difficulty]);
    const morning = (k) => w[k].slice(7, 14).reduce((m, x) => m + x, 0), wx = { clouds: morning("cloud") / 7 > 80, snow: morning("snow") > 0.3 };
    const how = fresh("how", Object.keys(LOST).filter((k) => { const x = LOST[k]; return !x.boat === !L.boat && (x.only ? x.only.includes(act.id) : !RIDES.includes(act.id)) && (!x.group || who === "partner") && (!x.wx || wx[x.wx]) && snow >= (x.snow || 0); }).flatMap((k) => (LOST[k].wx ? [k, k] : [k])));
    const items = new Map(ALWAYS.map((i) => [i, 1])), snacks = ["granola_bar", "trail_mix", "jerky", "sandwich", "candy"];
    for (let i = 0, n = { easy: 3, normal: 2, hard: 1 }[difficulty]; i < n; i++) { const s = pick(snacks); items.set(s, (items.get(s) || 0) + 1); }
    items.set("matches", { easy: 7, normal: 4, hard: 2 }[difficulty] + Math.floor(r() * { easy: 4, normal: 4, hard: 3 }[difficulty])); // counted, because each one matters
    if (L.boat) for (const i of ["life_jacket", "bailer"]) items.set(i, 1);
    act.always.forEach((i) => items.set(i, 1));
    const wild = act.maybe.concat("lighter", "foil_blanket", "whistle"), n = { easy: 2, normal: 1 + Math.floor(r() * 2), hard: Math.floor(r() * 2) }[difficulty];
    for (let i = 0; i < n * 3 && [...items.keys()].filter((k) => wild.includes(k)).length < n; i++) items.set(pick(wild), 1);
    const o = {
      activity: act.id, activityName: L.names?.[act.id] || (snow > 0.05 && act.snowy) || act.name, how, who, why: fresh("why", L.boat ? WHY_GO.filter((x) => !/wood|friend/.test(x)) : WHY_GO), angle: fresh("angle", L.boat ? ANGLES.filter((x) => !/trailhead|tracks|someone|supposed to be back/.test(x)) : ANGLES), phone: pick(L.boat ? PHONE_BOAT : PHONE), snow,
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

  // A time on day 1 when the blizzard is really blowing, with some daylight left
  function stormAt(w, l, r) {
    const hours = Array.from({ length: 24 }, (_, i) => i).filter((i) => i * 60 >= l.sunrise + 45 && i * 60 <= l.sunset - 120), hard = (i) => Math.min(w.precip[i], 1.5) * w.wind[i], top = Math.max(...hours.map(hard));
    const full = hours.filter((i) => w.precip[i] >= 0.3 && Math.min(w.wind[i], w.wind[i + 1]) >= 12.5), good = full.length ? full : hours.filter((i) => hard(i) >= top * 0.6); // 12.5 m/s here is a blizzard's 15.6 out on the open water
    return good[Math.floor(r() * good.length)] * 60 + 5 * Math.floor(r() * 9);
  }

  // Look for a start that both a careful stayer and a steady walker can win at least sometimes
  function newRun({ seed, weather, difficulty = "normal", player = {}, locId = "rainier", avoid = [], spot = null, past = {} }) {
    if (!spot) { const a = SPOTS[LOCATIONS[locId].area].filter((x) => x.land === locId); spot = a[Math.abs(seed) % a.length]; }
    let S, fair = false;
    for (let k = 0; k < 10 && !fair; k++) {
      const s0 = { rng: (seed + k * 7919) | 0 }, r = () => Engine.rnd(s0);
      const land = (seed + k * 7919) | 0, L = Land.make(LOCATIONS[locId], land), o = origin(r, weather, player, difficulty, L, spot, past), against = L.boat ? [11, 13, 15].reduce((m, i) => m + weather.wind[i] * Math.cos(((weather.dir[i] - Engine.bearing(L.boat.shore)) * Math.PI) / 180), 0) / 3 : 0, st = Land.start(L, r, difficulty, avoid, against);
      o.hint = st.hints[Math.floor(r() * st.hints.length)]; // always, so hiking out is a real choice
      o.go = st.go;
      const l = Astronomy.day(L.lat, L.lon, weather.start, weather.offset), startMin = Math.round((l.sunset - 60 * (2.2 + r() * 1.8)) / 5) * 5;
      S = Engine.create({ seed: seed + k * 7919, weather, origin: o, startCell: st, startMin: L.storm ? stormAt(weather, l, r) : startMin, player, locId, land });
      S.difficulty = difficulty; S.spot = spot.id;
      fair = Bots.fair(S);
    }
    S.fair = fair;
    return S;
  }

  // The real place this run's story is set in. Runs saved by earlier builds have only the land to go by
  const spot = (S) => { const L = LOCATIONS[S.loc]; return SPOTS[L.area].find((x) => x.id === S.spot) || { name: L.place, state: L.state, where: "near " + L.place, town: L.place, about: "" }; };
  const pack = (S) => [...S.items.map((i) => Rules.ITEMS[i.id]?.many ? `${i.qty} ${i.qty === 1 ? i.name : Rules.ITEMS[i.id].many}` : i.name + (i.qty > 1 ? ` × ${i.qty}` : i.qty < 1 ? " (partly eaten)" : "")), `${(S.water * 33.8).toFixed(0)} oz of safe water`, S.raw > 0.03 ? `${(S.raw * 33.8).toFixed(0)} oz of untreated water` : "", S.forage ? "A handful of foraged food" : ""].filter(Boolean);
  // Ends every opening, whoever wrote the story above it, so the pack and the way out are always exact
  const facts = (S) => `In your pack:\n${pack(S).map((x) => "• " + x).join("\n")}\n\nKEY INFORMATION: ${S.origin.hint}`;

  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), you = (t) => t.replace(/they had/g, "you had").replace(/they were/g, "you were").replace(/they /g, "you ").replace(/themselves/g, "yourself").replace(/their/g, "your");
  function opening(S) { // built-in version; the AI writes a fuller one
    const o = S.origin, L = spot(S), n = S.player.name ? S.player.name + ", you" : "You";
    return `${n} left ${L.town}, ${L.state}, this morning on ${o.activityName}. ${o.why ? cap(you(o.why)) + ". " : ""}${L.about}\n\n` +
      `Somewhere along the way you ${lost(o)}. Now it's ${clock(S.min)}, ${S.boat ? `and you're ${L.where}. There's nothing to see but gray water and flying snow` : `and you're lost ${L.where}. Nothing around you looks familiar`}.\n\n` +
      `Your phone was no help: ${o.phone}. ${who(S).replace(/They came/, "You came").replace(/waiting for them/, "waiting for you").replace(/They were/, "You were").replace(/they're/g, "you're").replace(/They told/, "You told").replace(/they'd/, "you'd").replace(/expecting them/, "expecting you").replace(/They didn't/, "You didn't").replace(/they were/, "you were")} ${forecast(S.w, S.startMin)}\n\n${facts(S)}`;
  }

  // The first thing to settle, asked at the start of every run. It names what matters and leaves the weighing to the player
  const FIRST = "First decision: stay put and wait to be found, or hike out? Think about who will miss you and when, how much daylight is left, the weather, and how far that road might be. You can change your mind later.";
  const FIRST_BOAT = "No rescue can reach you in this blizzard. Your only way out is to get ashore and hike to safety. First decision: keep rowing for the shelter of the creek, or go ashore at the nearest beach? Think about the wind and waves, how far each one is, how cold and wet you'll be when you land, and the hike that comes after. You can change your mind later.";
  const PLANS_BOAT = { row: ["Keep rowing", "You'll keep rowing for the creek. What do you do first?"], shore: ["Go ashore", "You'll make for the nearest beach. What do you do first?"] };
  const first = (S) => (S.boat ? FIRST_BOAT : FIRST), plans = (S) => (S.boat ? PLANS_BOAT : PLANS);
  const PLANS = { stay: ["Stay and wait", "You'll stay and make yourself easy to find. What do you do first?"], go: ["Hike out", "You'll hike out. What do you do first?"] };

  const WHY = {
    got_colder: "The cold is getting into you.", fire_died: "The fire has died down.", cold_water: "You drag yourself out of the water, shaking hard. The cold has gone deep.", cold_swim: "The cold of the water is going deep. Your arms and legs are slowing down.", condition_core: "You stop: your body temperature is changing.", condition_water: "You stop. Thirst is getting hard to ignore.", condition_fatigue: "You stop to catch your breath. You're wearing out.",
    condition_injury: "You stop.", condition_mind: "You stop, confused for a moment about what you were doing.", weather: "The weather is turning.", darkness: "The light is going.", woke_cold: "You wake up shivering hard.", injury: "You're hurt, and you have to stop.", something_noticed: "", passed_out: "",
  };
  function narrate(S, turn) { // built-in telling of a turn
    const p = [], lately = (S.chat || []).slice(-6).map((m) => m.text).join(" "), why = (k) => (WHY[k] && !lately.includes(WHY[k]) ? WHY[k] : ""); // don't repeat a warning from the last few turns
    for (const r of turn.results) {
      const t = r.actual >= 60 ? `${Math.floor(r.actual / 60)} h ${r.actual % 60 ? (r.actual % 60) + " min" : ""}`.trim() : `${r.actual} min`;
      p.push(`${r.label} (${t}). ${r.note || ""} ${why(r.why)}`.trim());
    }
    for (const e of turn.events) p.push((["fire_out", "coals_out"].includes(e.type) && e.min ? clock(e.min) + ": " : "") + e.text);
    return p.join("\n");
  }

  // What each part of a near-death experience is like. The AI gets the first text as a fact; the built-in telling uses the second.
  // How often each turns up comes from Rules.NDE.
  const SEEN = {
    peace: ["deep peace, with every worry gone", "Everything goes quiet. You hadn't known how loud the worry was until it stopped."], body: ["being outside their own body and looking down at it without alarm", "You are a little above the ground, looking at someone curled there in your clothes. You feel sorry for them, the way you would for a stranger."],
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
    awake: `You come back into your body all at once, like a dropped weight. Air drags into you, and your body is heavy again. About ${t.minutes} minutes are gone. You're awake, just barely, and you've been given a little time.`,
    deeper: "You reach for it. For a moment there's cold on your face and the sound of your own breath. Then your grip slides, and you're under again, deeper. It hasn't let go of you yet. What do you hold on to?",
    rescued: "Voices. Hands under your shoulders, a light in your eyes, someone saying your name over and over.", dead: "You reach for it, and it's so far away. After a while you stop reaching.", timeout: "The dark goes on, and the hours go with it.",
  })[t.result];

  return { ACTIVITIES, LOST, lost, SEEN, first, plans, who, vision, back, WHO, origin, newRun, opening, spot, pack, facts, forecast, narrate, WHY, clock, F };
})();

// Two simple computer players, used to check that a run can be won and to balance the game
const Bots = (() => {
  const Q = { shelter: ["site", "frame", "cover", "ground"], fire: ["ignition", "tinder", "kindling", "fuel_ready"], signal: ["open_place", "contrast", "big"] };
  // On the water: bail when it gets deep, and pull for the beach or for the creek
  function aboard(S, harbor, q) {
    const B = S.boat, id = Engine.loc(S).boat.harbor; if (B.ice && !B.over) return { effect: "row", direction: "to_shore", in_water: "wading", quality: q, minutes: 10 };
    if (B.over) return B.left || Engine.nearestLand(S).d < 300 ? { effect: "row", direction: "to_shore", minutes: 20 } : { effect: "bail", minutes: 10 };
    if (B.water > 0.4) return { effect: "bail", minutes: 15 };
    if (S.body.fatigue > 88) return { effect: "rest", minutes: 10 };
    if (harbor && S.min - S.startMin < 150) return { effect: "row", direction: "to_landmark", target: id, minutes: 40 };
    return { effect: "row", direction: "to_shore", minutes: 40 }; // and gives up on the creek if it isn't getting there
  }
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
    const st = Engine.site(S), ign = Engine.flame(S), e = Engine.env(S);
    if (!(st?.shelter.rain > 0.3)) return { effect: "shelter", minutes: 90, mets: 5, quality: q, done_steps: Q.shelter };
    if (S.search.window) return null; // someone is close: go and make noise instead
    const chilly = S.wet > 0.2 || e.temp < 3 || Engine.scores(S).core < 95, tired = S.body.fatigue > 45;
    if (ign && chilly && !tired && st.wood + st.fuel < 60 && e.phase !== "night") return { effect: "gather_wood", minutes: 60, mets: 4.5, quality: q };
    if (ign && chilly && !(st.fire > 0) && !Engine.coals(S) && st.wood > 40 && S.min - (S.botFire || -999) > 90) { S.botFire = S.min; return { effect: "fire", minutes: 25, quality: q, items: [ign.id], done_steps: Q.fire }; }
    if (chilly && Engine.coals(S) && st.wood > 0) return { effect: "feed_fire", minutes: 10, quality: q };
    if (st.fire > 0 && st.fuel < 90 && st.wood > 0) return { effect: "feed_fire", minutes: 5 };
    return null;
  }
  function stay(S, q) {
    if (S.boat?.afloat) return aboard(S, false, q);
    const e = Engine.env(S), b = basics(S, q); if (b) return b;
    if (Engine.minutesToDark(S) > 160 && !(Engine.site(S)?.signal > 0) && S.min < S.startMin + 60) return { effect: "signal", minutes: 40, mets: 4, quality: q, done_steps: Q.signal };
    const c = camp(S, q); if (c) return c;
    if (S.search.window) return { effect: "signal_sound", minutes: 10, quality: q };
    if (e.phase === "day" && !(Engine.site(S)?.signal > 0.15)) return { effect: "signal", minutes: 40, mets: 4, quality: q, done_steps: Q.signal };
    return e.phase === "night" && S.body.sleepDebt > 2 ? { effect: "sleep", minutes: 180 } : { effect: "rest", minutes: 60, mets: 1.3 };
  }
  function goer(S, q) {
    if (S.boat?.afloat) {
      const e = Engine.env(S), h = S.found[Engine.loc(S).boat.harbor], ang = Math.atan2(h.x - S.believed.x, -(h.y - S.believed.y)); // only makes for the creek when it isn't straight into the wind
      const off = Math.cos(((e.dir - Engine.bearing(Engine.loc(S).boat.shore)) * Math.PI) / 180) * e.wind; // or when a gale off the land would carry them out
      return aboard(S, off < 9 && Math.cos(ang - (e.dir * Math.PI) / 180) * e.wind < 6, q);
    }
    const e = Engine.env(S), b = basics(S, q); if (b) return b;
    if (e.phase === "night" || Engine.minutesToDark(S) < 75) return camp(S, q) || (S.body.sleepDebt > 1.5 ? { effect: "sleep", minutes: 180 } : { effect: "rest", minutes: 60, mets: 1.3 });
    if (S.body.fatigue > 72) return { effect: "rest", minutes: 60, mets: 1.3 };
    // Where every road is buried: makes for the village, along a road whenever one goes about that way
    if (Engine.loc(S).homeSites) {
      const M = Engine.loc(S), h = M.roads.find((x) => Engine.seenHome(S, x.id)) || M.roads[0]; if (Engine.seenHome(S, h.id)) return { effect: "move", direction: "to_landmark", target: h.id, minutes: 60 };
      const at = Engine.cellAt(S), f = S.found[h.id], deg = (dx, dy) => (Math.atan2(dx, -dy) * 180) / Math.PI, aim = deg(f.x - S.believed.x, f.y - S.believed.y), off = (a) => Math.abs(((a - aim + 900) % 360) - 180), stuck = S.min - (S.botLast ?? -99) < 15; S.botLast = S.min;
      const way = !stuck && Engine.trackAt(S) && Engine.trackWays(S).filter((x) => x.kind !== "t").map((x) => ({ d: off(deg((x.end % M.n) - at.c, Math.floor(x.end / M.n) - at.r)), to: Senses.dirName((x.end % M.n) - at.c, Math.floor(x.end / M.n) - at.r) })).sort((a, b) => a.d - b.d)[0];
      return way && way.d < 62 ? { effect: "move", direction: "trail", target: way.to, minutes: 40 } : { effect: "move", direction: "to_landmark", target: h.id, minutes: 40 };
    }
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
  // Lands at the nearest beach, shelters until it can see where it's going, then walks out by day
  function later(S, q) {
    if (S.boat?.afloat) return aboard(S, false, q);
    const e = Engine.env(S), rough = e.phase === "night" || Engine.minutesToDark(S) < 75 || e.vis < 300 || Engine.scores(S).core < 85;
    if (rough) { // a barn or a porch they've noticed beats the open
      const here = Engine.landmarkAt(S)?.shelter?.wind || 0, near = Engine.loc(S).landmarks.filter((l) => l.shelter?.wind > here + 0.1 && S.found[l.id]).map((l) => ({ l, d: Engine.dist(S.believed, S.found[l.id]) })).filter((x) => x.d < 900 && x.d > 60).sort((a, b) => a.d - b.d)[0];
      if (near && !(S.botTried ??= {})[near.l.id]) { S.botTried[near.l.id] = 1; return { effect: "move", direction: "to_landmark", target: near.l.id, minutes: 40 }; }
    }
    if (S.botGone && rough && Engine.scores(S).core < 85) return stay(S, q);
    if (S.botGone || (e.phase === "day" && e.vis > 700 && Engine.minutesToDark(S) > 150 && Engine.scores(S).core > 85) || Engine.loc(S).roads.some((h) => Engine.seenHome(S, h.id))) { S.botGone = true; return goer(S, q); }
    return stay(S, q);
  }
  function play(S, brain, q) { for (let i = 0; i < 400 && S.status === "play"; i++) if (S.out) Engine.revive(S); else Engine.run(S, [brain(S, q)]); return S; }
  function copy(S, rng) { const { w, ...rest } = S; return Object.assign(structuredClone(rest), { w, rng }); }
  function fair(S) {
    const wins = (b) => { for (let i = 0; i < 4; i++) { const r = play(copy(S, i * 991 + 7), b, 3); if (r.status === "rescued" || r.status === "reached") return true; } return false; };
    return wins(stay) || wins(goer) || (!!Engine.loc(S).homeSites && wins(later));
  }
  return { stay, goer, later, play, copy, fair };
})();
