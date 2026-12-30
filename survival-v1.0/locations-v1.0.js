// Survival!: the areas you can choose, and the mapped land in each that runs are played on. The land is in the location files,
// and the weather for offline play is in the weather-saved files. The places named in the stories are in the spots file.
const LOCATIONS = {
  rainier: Object.assign(LOC_RAINIER, {
    place: "Mount Rainier", state: "Washington",
    tz: "America/Los_Angeles", saved: typeof WEATHER_SAVED === "undefined" ? [] : WEATHER_SAVED,
    startSnow: { 11: 0.18, 12: 0.45, 1: 0.45, 2: 0.45, 3: 0.45, 4: 0.18 }, // m on the ground at camp height, tuning
  }),
  stevens: Object.assign(LOC_STEVENS, {
    place: "Stevens Pass", state: "Washington",
    tz: "America/Los_Angeles", saved: typeof WEATHER_SAVED_STEVENS === "undefined" ? [] : WEATHER_SAVED_STEVENS,
    startSnow: { 11: 0.3, 12: 0.5, 1: 0.55, 2: 0.55, 3: 0.55, 4: 0.4 }, far: 0.5, // tuning; far scales how far from a road you start
  }),
  adirondacks: Object.assign(LOC_ADIRONDACKS, {
    place: "Saranac Lake", state: "New York",
    tz: "America/New_York", saved: typeof WEATHER_SAVED_ADIRONDACKS === "undefined" ? [] : WEATHER_SAVED_ADIRONDACKS,
    startSnow: { 11: 0.1, 12: 0.3, 1: 0.4, 2: 0.5, 3: 0.45, 4: 0.15 }, // tuning
    far: 1.4, names: { hunt: "a late-season deer hunt" }, cover_names: { c: "blowdown, a tangle of fallen trees" },
  }),
  ontario: Object.assign(LOC_ONTARIO, {
    place: "Hamlin Beach State Park", state: "New York",
    tz: "America/New_York", saved: typeof WEATHER_SAVED_ONTARIO === "undefined" ? [] : WEATHER_SAVED_ONTARIO, wx: { lat: 43.4, lon: -77.93 }, // the weather is for a point just offshore
    startSnow: { 11: 0.1, 12: 0.2, 1: 0.25, 2: 0.3, 3: 0.15 }, // tuning
    storm: true, // always one of the saved blizzards, starting while it's blowing
    blows: true, // wind-driven snow cuts the view
    boat: { shore: "south", harbor: "harbor", cols: [5, 14] }, // cols: which stretch of water runs start on, off the park
    cover_names: { m: "an open farm field", w: "a frozen marsh, all cattails and humps", c: "brushy old field", h: "bare hardwoods" },
    track_names: { t: "a park path, just a dent in the snow", l: "a road buried under drifts" }, road_text: "The ground turns flat and hard underfoot: a plowed town road. Headlights are crawling toward you through the snow.",
    odds: [
      { names: ["a boarded-up summer cottage", "a shuttered lake cottage"], seen: 250, note: "Closed up for the winter. The porch is deep and out of the wind.", shelter: { wind: 0.6, rain: 0.7, ground: 0.45, sun: 0.7 }, on: "mhb" },
      { names: ["a leaning tool shed", "an old fruit stand", "a tumbledown barn"], seen: 300, note: "Part of the roof still stands. No supplies.", shelter: { wind: 0.55, rain: 0.6, ground: 0.4, sun: 0.6 }, on: "mc" },
      { names: ["a tangle of driftwood logs", "a big cottonwood log, washed up long ago"], seen: 200, note: "The wood underneath is dry.", drywood: true, shelter: { wind: 0.4, rain: 0.25, ground: 0.2, sun: 0.3 }, on: "b" },
      { names: ["a wall of broken concrete blocks", "a row of boulders set against the waves"], seen: 200, note: "It breaks the wind a little.", shelter: { wind: 0.35, rain: 0.1, ground: 0, sun: 0.2 }, on: "b" },
      { names: ["a line of old fence posts", "a rusted hay rake", "a row of bent apple trees"], seen: 160, note: "The snow has drifted deep against it.", on: "mc" },
      { names: ["a duck blind made of reeds", "a plywood hunting blind"], seen: 200, note: "Empty, and not used this week.", shelter: { wind: 0.4, rain: 0.2, ground: 0.2, sun: 0.3 }, on: "wb" },
    ],
  }),
  whiteface: Object.assign(LOC_WHITEFACE, {
    place: "Whiteface Mountain", state: "New York",
    tz: "America/New_York", saved: typeof WEATHER_SAVED_WHITEFACE === "undefined" ? [] : WEATHER_SAVED_WHITEFACE,
    startSnow: { 11: 0.15, 12: 0.4, 1: 0.45, 2: 0.5, 3: 0.45, 4: 0.2 }, // tuning. Roads ring these woods, so runs start deep inside
    ringed: true, start: { easy: [2800, 5200], normal: [4300, 7500], hard: [4800, 9000] }, names: { hunt: "a late-season deer hunt" }, cover_names: { c: "blowdown, a tangle of fallen trees" },
  }),
};
const AREAS = {
  pnw: {
    name: "Pacific Northwest", places: ["rainier", "stevens"], intro: "The Cascade Range of Washington.",
    terrain: "Steep valleys, cliffs and deep creek gullies under big fir and hemlock. Old logging roads run everywhere, and many of them just end.",
    weather: "Wet and quick to change. From fall to spring it hovers near freezing, so rain turns to heavy, soaking snow as you climb. Low clouds can hide everything for days.",
    risks: ["Wet cold: soaked clothes near freezing drain your heat fast.", "Bad footing: cliffs, slick logs and steep creek banks.", "Losing your bearings in fog and thick timber.", "Deep, heavy snow that wears you out."],
  },
  adirondacks: {
    name: "Adirondacks", places: ["adirondacks", "whiteface"], intro: "The mountains of northern New York.",
    terrain: "Rounded, wooded mountains with ponds, bogs and slow rivers between them. Thick spruce and fallen trees make it hard to leave a trail. A few trails have log lean-tos.",
    weather: "Colder and drier than the Cascades. Winter nights can drop below 0\u00b0F, wind bites on open ground, and a thaw can bring rain in the middle of it.",
    risks: ["Hard cold, worst at night and in wind.", "Bogs and brooks that soak your feet.", "Slow going through spruce and blowdown, and long gaps between roads.", "Early dark: winter days are short this far north."],
  },
  ontario: {
    name: "Lake Ontario Shoreline", places: ["ontario"], intro: "Off Hamlin Beach State Park, New York. You're in an open rowboat, in a blizzard.",
    terrain: "Open water, then an icy, stony beach. Behind it are a closed state park, marshes and flat farm fields. Sandy Creek, a few miles east of the park, is the nearest sheltered water.",
    weather: "A real blizzard from the last few years. Snow and wind hide the shore, and the lake is barely above freezing. The storm eases in time, but the cold stays.",
    risks: ["Cold water: a swamped boat puts you in it, and you have minutes, not hours.", "Wind that pushes you off course, or out into the lake.", "Waves breaking over the side, and surf at the beach.", "Whiteout: on land or water, you may not see 100 yards."],
  },
};
for (const [area, a] of Object.entries(AREAS)) for (const id of a.places) LOCATIONS[id].area = area;
