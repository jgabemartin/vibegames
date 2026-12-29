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
};
for (const [area, a] of Object.entries(AREAS)) for (const id of a.places) LOCATIONS[id].area = area;
