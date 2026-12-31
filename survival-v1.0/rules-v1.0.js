// Survival!: every number the simulation runs on.
// Where a number comes from is given beside it. "tuning" means it was chosen to play well, not measured.
// A game, not medical or safety advice.
//   [WMS-C] Wilderness Medical Society, Accidental Hypothermia, 2019
//   [WMS-H] Wilderness Medical Society, Heat Illness, 2024 (American Family Physician summary)
//   [ACSM]  American College of Sports Medicine, Exercise and Fluid Replacement, 2007
//   [ARMY]  U.S. Army Survival Manual FM 21-76
//   [PA]    2024 Adult Compendium of Physical Activities
//   [SLEEP] Williamson & Feyer 2000
//   [ATLS]  Hemorrhage classes, via StatPearls
//   [NDE-1] Charland-Verville et al., Frontiers in Human Neuroscience 8:203, 2014 (140 people who had been in a coma)
//   [NDE-2] Martial et al., Frontiers in Human Neuroscience 11:311, 2017 (154 written accounts)
//   [NDE-3] Cassol et al., Memory 27(8), 2019 (123 written accounts)
//   [COLD]  Rothschild & Schneider 1995: undressing in 25% of 69 deaths from cold
const Rules = (() => {
  const RUN_MIN = 72 * 60, STEP = 10;

  // Score curves: [value, score] points joined by straight lines
  const CURVES = {
    core: [[28, 0], [32, 25], [35, 50], [36, 70], [36.5, 90], [37, 100], [37.5, 90], [38, 70], [39, 50], [40, 25], [42, 0]], // 35/32/28 [WMS-C], 40 [WMS-H], rest tuning
    water: [[0, 100], [1, 90], [2, 70], [3, 50], [6, 25], [9, 0]], // % body weight. 2 [ACSM]; 3/6/9 = 5/10/15% of body fluid [ARMY]
    energy: [[0, 100], [800, 90], [2500, 70], [6000, 58], [12000, 42], [20000, 26]], // kcal, tuning; 2,000 kcal a day is the minimum [ARMY]
    fatigue: [[0, 100], [15, 90], [40, 70], [60, 50], [85, 25], [100, 5]], // tuning
    sleep: [[0, 100], [2, 90], [4, 70], [8, 50], [16, 25], [30, 5]], // hours owed; impaired after about 17 h awake [SLEEP], rest tuning
    blood: [[0, 100], [5, 70], [15, 50], [30, 25], [40, 0]], // % lost; 15/30/40 [ATLS]
    injury: [[0, 100], [0.15, 88], [0.35, 70], [0.6, 48], [0.85, 25], [1, 1]], // worst wound 0-1, tuning
  };
  const BANDS = [[90, "Optimal"], [70, "Good"], [50, "Caution"], [25, "Danger"], [0.5, "Critical"], [-1, "Failed"]];
  function score(kind, v) {
    const c = CURVES[kind];
    if (v <= c[0][0]) return c[0][1];
    for (let i = 1; i < c.length; i++) if (v <= c[i][0]) {
      const [a, sa] = c[i - 1], [b, sb] = c[i];
      return sa + ((sb - sa) * (v - a)) / (b - a);
    }
    return c[c.length - 1][1];
  }
  const band = (s) => BANDS.findIndex(([m]) => s >= m);
  const bandName = (s) => BANDS[band(s)][1];

  const COVER = {
    F: { name: "thick forest", wind: 0.25, rain: 0.5, light: 0.6, speed: 0.62, see: 0.25, open: 0.05, snow: 0.6 },
    f: { name: "open forest", wind: 0.45, rain: 0.75, light: 0.8, speed: 0.78, see: 0.5, open: 0.3, snow: 0.85 },
    c: { name: "old clearcut, thick with brush", wind: 0.7, rain: 0.95, light: 0.95, speed: 0.5, see: 0.7, open: 0.6, snow: 1 },
    h: { name: "bare hardwood forest", wind: 0.55, rain: 0.85, light: 0.9, speed: 0.82, see: 0.55, open: 0.3, snow: 0.95 },
    w: { name: "swampy ground, hummocks and black water", wind: 0.6, rain: 0.9, light: 0.95, speed: 0.42, see: 0.7, open: 0.6, snow: 0.9 },
    l: { name: "a lakeshore", wind: 0.95, rain: 1, light: 1, speed: 0.65, see: 1.1, open: 0.9, snow: 0.9 },
    m: { name: "open meadow", wind: 0.95, rain: 1, light: 1, speed: 0.9, see: 1, open: 1, snow: 1.1 },
    o: { name: "open water", wind: 1.25, rain: 1, light: 1, speed: 0.5, see: 1.2, open: 1, snow: 0 },
    b: { name: "a stony beach, crusted with ice", wind: 1.05, rain: 1, light: 1, speed: 0.6, see: 1.1, open: 1, snow: 0.7 },
    v: { name: "streets of dark houses", wind: 0.6, rain: 1, light: 1, speed: 0.9, see: 0.5, open: 0.6, snow: 1 },
    r: { name: "bare rock and scree", wind: 1.1, rain: 1, light: 1, speed: 0.55, see: 1.2, open: 0.9, snow: 0.7 },
  }; // tuning

  // What an action can do. min/max minutes and METs limit whatever the referee says.
  // Hiking at a normal pace is 5.3 METs [PA]; the other METs are estimates.
  const EFFECTS = {
    wait: { min: 1, max: 240, mets: [1, 2] }, rest: { min: 5, max: 240, mets: [1, 1.6] }, sleep: { min: 20, max: 600, mets: [0.95, 1] },
    move: { min: 5, max: 480, mets: [3, 9] }, scout: { min: 5, max: 90, mets: [2, 6] },
    navigate: { min: 5, max: 60, mets: [1.5, 4], tech: "navigation" }, eat: { min: 2, max: 30, mets: [1.2, 2] }, drink: { min: 1, max: 15, mets: [1.2, 2] },
    shelter: { min: 15, max: 300, mets: [3, 7], tech: "shelter", work: 90 }, insulate_ground: { min: 10, max: 60, mets: [2.5, 5], work: 25 },
    insulate_clothes: { min: 5, max: 40, mets: [2, 4], work: 15 }, dry_clothes: { min: 10, max: 180, mets: [1.2, 2.5] },
    gather_wood: { min: 10, max: 180, mets: [3.5, 6.5] }, fire: { min: 5, max: 90, mets: [2, 4], tech: "fire", work: 25 }, feed_fire: { min: 2, max: 30, mets: [1.5, 4] },
    collect_water: { min: 5, max: 90, mets: [2, 5] }, melt_snow: { min: 10, max: 90, mets: [1.5, 3] }, treat_water: { min: 2, max: 60, mets: [1.3, 3], tech: "water_safe" },
    forage: { min: 15, max: 180, mets: [2.5, 5], tech: "forage" }, trap: { min: 20, max: 180, mets: [2, 5], tech: "forage" },
    signal: { min: 5, max: 150, mets: [2, 6], tech: "signal", work: 40 }, signal_sound: { min: 1, max: 60, mets: [1.5, 3] },
    first_aid: { min: 3, max: 60, mets: [1.3, 3], tech: "first_aid", work: 15 }, craft: { min: 5, max: 120, mets: [1.5, 4] },
    row: { min: 5, max: 240, mets: [3, 10] }, bail: { min: 5, max: 60, mets: [3, 6] }, other: { min: 1, max: 120, mets: [1, 6] },
  };
  const COMPASS = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 };
  const DIRECTIONS = [...Object.keys(COMPASS), "downhill", "uphill", "downstream", "upstream", "trail", "trail_down", "trail_up", "backtrack", "to_landmark", "to_shore", "wander", "none"];
  // Real trails and roads. speed replaces the ground's own if it's better; find is the chance per 10 minutes of noticing
  // one underfoot in good light on bare ground; bury is how much snow hides it. All tuning.
  const TRACK = {
    t: { name: "a narrow trail", snowy: "a narrow trail, just a dent in the snow", speed: 0.88, find: 0.6, bury: 2.5, lose: 0.16, rank: 1 },
    l: { name: "an old logging road", snowy: "an old logging road under unbroken snow", speed: 0.97, find: 0.85, bury: 0.6, lose: 0.03, rank: 2 },
    p: { name: "a plowed road", snowy: "a plowed road", speed: 1, find: 1, bury: 0, lose: 0, rank: 3 },
  };
  const MATERIALS = ["dead_wood", "live_boughs", "bark", "moss_or_needles", "snow", "rocks", "stream_water", "fallen_log", "mud"];
  const HAZARDS = ["cut", "fall", "burn", "smoke", "soaking", "strain", "cold_hands"];
  const THREATS = ["cold", "wetness", "wind", "dehydration", "hunger", "exhaustion", "darkness", "getting_lost", "injury", "not_being_found", "heat", "swamping"];

  // What good technique looks like. The referee marks which steps the player actually described.
  // The player never sees these during a run; the debrief shows what was missed. Based on [ARMY] and [WMS-C].
  const TECH = {
    fire: { name: "Building a fire", steps: {
      ignition: "Have something that makes a flame or spark", tinder: "Use dry, fine tinder, such as inner bark, or twigs snapped from dead lower branches", kindling: "Build up from thin sticks to thicker wood",
      fuel_ready: "Gather plenty of wood before lighting", wind_block: "Shield the flame from wind and rain", dry_base: "Build on rocks or logs, not directly on snow or wet ground" } },
    shelter: { name: "Building a shelter", steps: {
      site: "Pick a protected spot, away from cold hollows, dead trees and water", frame: "Make a sturdy frame, or use a log, boulder or tree well", cover: "Cover it thickly, with layers overlapping like shingles",
      ground: "Put a thick, springy layer between you and the ground", small: "Keep it small, so your body can warm it", wind_side: "Turn the opening away from the wind" } },
    navigation: { name: "Finding your way", steps: {
      reference: "Use a steady reference, such as the sun, a compass, a ridge or a creek", landmarks: "Aim at landmarks you can see, one after another", mark: "Mark your route so you can return",
      plan: "Have a destination and a time to turn back", pace: "Keep track of distance or time" } },
    signal: { name: "Signaling", steps: {
      open_place: "Choose an open place that can be seen from above", contrast: "Use strong contrast with the ground", big: "Make it big, with straight lines or an X", smoke_or_flash: "Use smoke, flame, a mirror or a light", three: "Repeat signals in threes" } },
    first_aid: { name: "Treating an injury", steps: {
      stop_bleeding: "Press firmly on bleeding until it stops", clean: "Clean the wound with the safest water you have", cover: "Cover it with something clean", support: "Splint or wrap joints and possible breaks", warm: "Keep yourself warm and dry while you treat it" } },
    water_safe: { name: "Making water safe", steps: {
      clear_source: "Start with clear, moving water or clean snow", boil: "Bring it to a rolling boil for at least a minute", treat: "Or use a filter or tablets as directed", clean_container: "Keep treated water away from untreated" } },
    forage: { name: "Finding food", steps: {
      known: "Eat only what you can identify with certainty", easy: "Go for food that costs little effort", safe_place: "Stay close to shelter and don't get wet", many: "Set several traps or check several spots" } },
  };

  const ITEMS = {
    water_bottle: { name: "water bottle", holds: 1 }, metal_bottle: { name: "steel water bottle", holds: 0.75, boil: true }, bladder: { name: "hydration bladder", holds: 2 },
    granola_bar: { name: "granola bar", kcal: 190 }, trail_mix: { name: "bag of trail mix", kcal: 600 }, jerky: { name: "strip of jerky", kcal: 80 }, sandwich: { name: "half a sandwich", kcal: 300 }, candy: { name: "chocolate bar", kcal: 230 },
    swiss_knife: { name: "Swiss Army knife", tool: true }, lighter: { name: "disposable lighter", ignite: 0.8 }, matches: { name: "match", many: "matches", ignite: 0.55 } /* counted singly; the odds are for 1 match */, ferro_rod: { name: "fire-starter rod", ignite: 0.6 }, flare: { name: "road flare", ignite: 0.97, uses: 1, signal: 0.5 },
    foil_blanket: { name: "foil blanket", clo: 0.5, rain: 0.35, signal: 0.35 }, whistle: { name: "whistle", sound: 0.45 }, paper_map: { name: "folded paper map", map: true }, compass: { name: "small compass", compass: true },
    headlamp: { name: "headlamp", light: 0.45, signal: 0.25 }, bandana: { name: "bandana", cloth: true }, first_aid_kit: { name: "tiny first-aid kit", aid: true }, garbage_bag: { name: "large garbage bag", rain: 0.45, clo: 0.15 },
    rope: { name: "20 feet of cord", cord: true }, spare_socks: { name: "dry spare socks", clo: 0.08 }, bright_vest: { name: "bright orange vest", signal: 0.25 }, camera: { name: "camera with flash", signal: 0.15 }, basket: { name: "mushroom basket" },
    snowshoes: { name: "snowshoes", snow: 0.6 }, skis: { name: "touring skis", snow: 0.65 }, tow_strap: { name: "tow strap", cord: true }, purify_tabs: { name: "water purification tablets", purify: 6 }, sit_pad: { name: "foam sit pad", ground: 0.35 },
    xc_skis: { name: "cross-country skis", snow: 0.6 }, splitboard: { name: "splitboard", snow: 0.6 }, microspikes: { name: "microspikes" }, binoculars: { name: "binoculars" }, bike_tool: { name: "bike multi-tool", tool: true },
    life_jacket: { name: "life jacket", clo: 0.15, signal: 0.15 }, bailer: { name: "bailing bucket" }, duck_call: { name: "duck call", sound: 0.35 },
    inner_tube: { name: "spare bike tube", cord: true }, fishing_line: { name: "hand line and hooks", cord: true }, hand_saw: { name: "small folding saw", tool: true },
  };

  // Passing out. When warmth, water or blood falls this low, the player blacks out instead of dying on the spot. Each blackout
  // gives at least one chance to come round: two the first time, one after that. All tuning; real people often don't wake.
  const FAINT = { at: 10, tries: [2, 1], odds: [[0.72, 0.6], [0.5], [0.3]], cold: 32, hot: 39.6, water: 0.063, blood: 32 };
  // What a near-death experience may hold. p: percent of people reporting each [NDE-1]; tunnel is from [NDE-2]
  const NDE = {
    start: { body: 35, tunnel: 23, peace: 16, light: 13 }, // what came first, percent of accounts [NDE-2]
    dark: 14, // percent of accounts that were frightening [NDE-3]
    undress: 25, // [COLD]
    seen: { peace: 91, body: 79, light: 76, time: 75, place: 72, joy: 70, unity: 69, border: 61, senses: 60, insight: 54, presence: 51, tunnel: 47, thoughts: 44, past: 26 },
  };

  // Things a player can wait for. The engine works out when each one comes
  const UNTIL = { daylight: "daylight", dark: "dark", dry_sky: "the rain or snow stops", fire_low: "the fire burns low", time: "a set time" };
  const LONGEST = 960; // minutes a wait, rest or sleep "until" something may last: a whole winter night

  // Being in a creek or lake. part: how much of the body the water chills; wet: how wet clothes get. Water takes heat far faster than
  // air. loss, in W/m²K, is tuned so that near-freezing water brings on hypothermia within the hour. Tuning
  // Wind chill takes heat from the face, hands and every gap in the clothing. gap: degrees C that the wind makes it feel colder.
  // rate: W lost per degree, which shivering can't win back; sag: how far below 37 C a body working hard settles, per degree, up to most.
  // It fades out at deep times that, where skin blood flow has shut down; past there, wet clothes and cold air do the rest (tuning)
  const WINDCHILL = { rate: 3, sag: 0.03, most: 0.35, deep: 1.4 };
  // soaked: how far below 37 C a body on the move settles when its clothes are full of icy water, in freezing air (tuning). It lasts until they dry
  const SOAKED = 1.6;
  const WATER = { wading: { part: 0.2, wet: 0.35, legs: 0.8 } /* legs: how much of the chill shivering can't make up for, because cold legs send cold blood back to the core (tuning) */, in_it: { part: 1, wet: 1 }, shore: { part: 0.25, wet: 0 } /* wading in from the boat; land() decides how wet they get */, loss: 15 };

  // An open rowboat. speed: m per hour in calm water; drift: the part of the wind's speed that a boat is pushed along at; head: speed lost for
  // each m/s of wind against you; kick: m per hour swimming with a swamped hull. Wave height follows the JONSWAP fetch formula,
  // H = 0.0016 * sqrt(g * fetch / wind^2) * wind^2 / g. Everything else is tuning
  // bow: share of the wind's push on a boat kept pointed by the oars, next to one lying side-on (tuning)
  // lee: waves never drop below this share of what the wind would raise on the open lake, so high wind always means high waves (tuning).
  // mets: rowing effort by pace, from the Compendium of Physical Activities (7 moderate, 8.5 vigorous). strain: how fast arms and back tire next to walking at the same effort, plus more per meter of wave (tuning).
  const BOAT = { lee: 0.5, bow: 0.5, spray: 0.42, mets: { slow: 5.5, normal: 7, fast: 8.5 }, strain: 1.25, rough: 0.3, speed: 4000, drift: 0.022, head: 0.021, kick: 600, open: 60000, wave: (wind, fetch) => 0.0016 * Math.sqrt((9.81 * fetch) / Math.max(1, wind * wind)) * ((wind * wind) / 9.81) };

  // How big a fire is kept. heat: 0 to 1; hold: the most wood it can have on it; coals: minutes they stay hot after the flames die.
  // One hour of ordinary gathering in dense, snow-free forest by day is about 165 units of wood. All tuning
  const FIRES = { banked: { heat: 0.15, hold: 85, coals: 120 }, small: { heat: 0.4, hold: 85, coals: 60 }, medium: { heat: 0.7, hold: 130, coals: 90 }, big: { heat: 1, hold: 220, coals: 120 } };
  const burnRate = (heat) => 0.07 + 0.77 * heat; // units of wood a minute

  // Jobs that never go ahead until the player has said how. Engine.described checks it
  const NEEDS_DETAIL = ["fire", "shelter", "first_aid", "treat_water", "signal", "trap", "navigate", "forage", "craft"];

  return { RUN_MIN, STEP, CURVES, BANDS, score, band, bandName, COVER, EFFECTS, COMPASS, DIRECTIONS, TRACK, MATERIALS, HAZARDS, THREATS, TECH, ITEMS, NEEDS_DETAIL, UNTIL, LONGEST, WATER, SOAKED, WINDCHILL, BOAT, FIRES, burnRate, FAINT, NDE };
})();
