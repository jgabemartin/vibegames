// PlowTime v2.0: the places a shift can happen in, grouped by state. Each place has its own data in
// places/<id>/ (map, buildings, land, and terrain where there are hills), written by the tools/ scripts.
// index.html loads the chosen place's files, then the game. Switching place reloads the page.
// santa: where Santa's HQ goes. The layout (drawn first by the Brockport Yacht Club in Hamlin) is moved so its middle is at `at` (meters from the map's
// origin) and turned `turn` degrees counterclockwise; its lane turns off the street at the corner nearest `road`.
window.PLOW_PLACES = (() => {
  const states = [
    { id: "NY", name: "New York" },
    { id: "WA", name: "Washington" },
    { id: "OR", name: "Oregon" },
  ];
  const places = [
    {
      id: "hamlin", state: "NY", town: "Hamlin",
      files: ["map", "buildings", "land", "terrain"],
      tagline: "SNOWY BACK ROADS OF HAMLIN, NY",
      credit: "Building data from Monroe County, NY GIS.",
      ranks: ["Hamlin Highway Hero", "Legend of Martin Road"],
      santa: { at: [-1683.7, 2230.1], turn: 280, road: [-1737.7, 2185.9] },   // 8 Lake Road East Fork, its ship in the Sandy Creek inlet
      // the game itself fills in where these three are
      starts: [
        { name: "575 Martin Rd", sub: "HOME SWEET HOME" },
        { name: "Hamlin Highway Dept", sub: "91 RAILROAD AVE" },
        { name: "Hamlin Beach State Park", sub: "PARK SERVICE RD" },
      ],
    },
    {
      id: "hilton", state: "NY", town: "Hilton",
      files: ["map", "buildings", "land", "terrain"],
      tagline: "SNOWY VILLAGE STREETS OF HILTON, NY",
      credit: "Building data from Monroe County, NY GIS.",
      ranks: ["Hilton Highway Hero", "Legend of West Ave"],
      // Santa's HQ: in the woods on the Lake Ontario shore, up a lane off the end of Zellweger Beach Road
      santa: { at: [1253, 5553], turn: 45, road: [1370.5, 5628.4] },
      starts: [
        { name: "Hilton Village", sub: "WEST AVE, HEADING EAST", road: "West Avenue", x: 0, y: 0, heading: Math.PI / 2 },
      ],
    },
    {
      id: "kirkland", state: "WA", town: "Kirkland",
      files: ["map", "buildings", "land", "terrain"],
      tagline: "SNOWY HILLS OF KIRKLAND, WA",
      credit: "Building data from King County GIS.",
      ranks: ["Kirkland Hill Climber", "Legend of Lake Park"],
      // Santa's HQ: on the shore of Juanita Bay, down a lane off 98th Avenue NE
      santa: { at: [2753, -2487], turn: 130, road: [2902, -2577.8] },
      dense: true,   // phones see a little less far, to keep up
      // on the named road, at the point nearest x, y (meters from the map's origin), facing heading (radians clockwise from north: 0 = north, Math.PI / 2 = east)
      starts: [
        { name: "Lake Park", sub: "72ND AVE NE, HEADING NORTH", road: "72nd Avenue Northeast", x: 0, y: 0, heading: 0 },
      ],
    },
    {
      id: "northalbany", state: "OR", town: "North Albany",
      files: ["map", "buildings", "land", "terrain"],
      tagline: "SNOWY RIVER HILLS OF NORTH ALBANY, OR",
      credit: "Building data from OpenStreetMap.",
      ranks: ["North Albany Hill Climber", "Legend of North Albany Rd"],
      // Santa's HQ: in a field on the north bank of the Willamette River, down a lane off US 20
      santa: { at: [-880, -1440], turn: 260, road: [-885, -1266.2] },
      starts: [
        { name: "North Albany", sub: "NW NORTH ALBANY RD, HEADING NORTH", road: "Northwest North Albany Road", x: 0, y: 0, heading: 0 },
      ],
    },
  ];
  let saved = null;
  try { saved = localStorage.getItem("plowtime-place"); } catch (e) { /* private mode */ }
  const asked = (location.search.match(/[?&]place=([a-z]+)/) || [])[1];
  const place = places.find((p) => p.id === asked) || places.find((p) => p.id === saved) || places[0];
  return { states, places, place };
})();
