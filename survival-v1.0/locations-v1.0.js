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
    // Every run starts at a random point in this zone, 1/2 to 1 mile off the nearest shore. x: meters from the map's west edge,
    // from the west end of the sand at Hamlin Beach to where Martin Road meets the lake (both from OpenStreetMap)
    boat: { shore: "south", harbor: "harbor", zone: { x: [3179, 10976], off: [805, 1609] } },
    cover_names: { m: "an open farm field", w: "a frozen marsh, all cattails and humps", c: "brushy old field", h: "bare hardwoods", v: "a street of dark houses, all locked" },
    track_names: { t: "a park path, just a dent in the snow", l: "a road buried under drifts" },
    station: "station", // the landmark that is the way out
    home_names: ["a white house with a lamp in the window", "a brick house with smoke at the chimney", "a low ranch house with its porch light on", "a house with a generator running", "a gray house with lights on upstairs", "a small blue house with a lit kitchen", "a yellow house with candles in the window"], // made up, as is which houses are lit
    dark_names: [
      { names: ["a white farmhouse, dark", "a brick farmhouse, dark", "a gray farmhouse, dark", "a yellow farmhouse, dark", "a blue ranch house, dark", "a green ranch house, dark", "a brown ranch house, dark", "a tall old farmhouse, dark", "a cobblestone farmhouse, dark", "a peeling farmhouse, dark", "a farmhouse with green shutters, dark", "a small house by the road, dark"], note: "Locked, with nobody home. The porch is out of the wind.", shelter: { wind: 0.6, rain: 0.75, ground: 0.5, sun: 0.7 } },
      { names: ["a red barn", "a gray barn", "a long metal barn", "a white dairy barn", "an old hay barn", "a barn with a tin roof", "a pole barn", "a barn with one door gone", "a stone-footed barn", "a horse barn, empty"], note: "The side door isn't locked. It's dry inside, with old hay on the floor. Nobody is here.", shelter: { wind: 0.85, rain: 0.95, ground: 0.75, sun: 0.9 }, drywood: true },
    ],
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
    name: "Lake Ontario Shoreline", places: ["ontario"], intro: "Off the shore near Hamlin Beach State Park, New York. You're in an open rowboat, in a blizzard.",
    terrain: "Open water, then an icy, stony beach. Behind it are a closed state park, marshes and flat farm fields. Sandy Creek, a few miles east of the beach, is the nearest sheltered water. The village of Hamlin is about 4 miles inland. Every road is buried, and the farms along the way are dark and empty.",
    weather: "A real blizzard from the last few years. Snow and wind hide the shore, and the lake is barely above freezing. The storm eases in time, but the cold stays.",
    risks: ["Cold water: a swamped boat puts you in it, and you have minutes, not hours.", "Wind that pushes you off course, or out into the lake.", "Waves breaking over the side.", "Ice and heavy slush along the shore: no boat can land, so you'll have to wade the last stretch.", "Whiteout: on land or water, you may not see 100 yards.", "No plows and no search parties: to be rescued, you have to walk to the village of Hamlin. You will probably have to camp on the way."],
  },
};
for (const [area, a] of Object.entries(AREAS)) for (const id of a.places) LOCATIONS[id].area = area;
