# Survival! v1.0

You're lost in the backcountry of the Pacific Northwest or the Adirondacks, or caught by a blizzard in a rowboat on Lake Ontario, with only what you carried in. You have 72 hours to reach help or stay alive until someone finds you. Type anything you want to try. Claude, an AI, works out what you're attempting and tells the story, and a separate rules engine decides what happens to you. The weather is real: a stretch from the last two weeks, or a past blizzard on the lake.

**This is a game, not a survival guide.** Don't use it to plan a trip or make a medical decision.

## How to play

1. Download [vibegames-main.zip](https://github.com/jgabemartin/vibegames/archive/refs/heads/main.zip), or click the green **Code** button on the repo page, then **Download ZIP**.
2. Unzip it.
3. Open the `survival-v1.0` folder and double-click `index.html`.

The full game needs an internet connection and your own Anthropic API key. **Practice without AI** needs neither: you play with buttons, and if the weather service can't be reached the game uses weather saved with it.

### Getting a key

1. Sign in at [console.anthropic.com](https://console.anthropic.com). This is separate from a Claude subscription, which doesn't include API use.
2. Add a little credit and set a low monthly spending limit.
3. Create a key just for this game and paste it on the start screen.

You pay Anthropic for what you use. These are estimates, not measurements. The debrief shows what your own session cost.

| Model | Estimated cost of a full run |
|---|---|
| Claude Opus 5.6 (default) | about $1.50 |
| Claude Sonnet 5.6 | about $0.75 |
| Claude Haiku 5.5 | under $0.10 |

### Your key and your privacy

- The key goes only to Anthropic. It's forgotten when you close the tab unless you tick **Remember the key on this device**.
- If you do tick it, the key is stored in your browser, where other pages on the same website could read it. Don't tick it on a shared computer.
- What you type goes to Anthropic so Claude can respond. Leave out private details.
- The weather service gets the location of the area you picked, never yours.
- On the website, the game counts plays without identifying you: that it was opened, that a run started (practice or with AI) and how it ended. Your key, your name and what you type are never included. See [Play counts](../README.md#play-counts).
- Your run is saved in your browser, so you can close the page and pick it up later.

## Starting a run

The first screen introduces the game. Click **Get Started** to choose a location, or to continue your last run if you have one.

1. **Pick an area.** Each card shows its real skyline.
2. **Read about it.** The next card covers the terrain, the weather and what can kill you there. Your name, difficulty and API key are here too. Click **Start**.
3. **Read your story.** It has the screen to itself: where you were going, how you got lost and who will miss you, then a list of what's in your pack and the **KEY INFORMATION**: which way help lies.
4. **Click Continue and decide.** Play begins with your first choice: stay and wait, or hike out. On the lake it's keep rowing, or go ashore.

In the first two areas, your story is set in a real place: a peak, river, wilderness or mountain range in the Cascades of Washington or the Adirondacks of New York. There are 26 in each area, and a place won't come up again for at least 19 runs there. The lake always starts off the shore near Hamlin Beach State Park, New York, but where you are on the water, the storm, your pack and how you got there change.

You play on real terrain from the same range, not a map of the exact place named. There are five pieces of it:

| Area | Terrain from | What it's like |
|---|---|---|
| Pacific Northwest | Southwest of Mount Rainier. 10 km (6 miles) across | Wet snow, steep creeks, big timber and a maze of old logging roads |
| Pacific Northwest | South of Stevens Pass. 15 km (9 miles) across | Higher and snowier: rocky ridges, small lakes, long creek valleys |
| Adirondacks | South of Saranac Lake. 15 km (9 miles) across | Hard cold, bogs and lakes, thick spruce, a few long trails and log lean-tos |
| Adirondacks | Around Whiteface Mountain. 15 km (9 miles) across | Hardwood slopes, spruce higher up, brooks and beaver ponds |
| Lake Ontario Shoreline | From Hamlin Beach State Park to the village of Hamlin. 13 km (8 miles) across | Open water, icy beaches, a closed park, marshy creeks, windswept farm fields and a village inland |

The recent weather is for the place named in your story. Weather saved with the game is for the terrain. The lake always uses one of four saved blizzards, so there's no weather to choose.

### Every run is different

- You always start healthy, fed, rested, dry and unhurt. If you get hurt during a run, the game says what caused it at that moment, and Claude's telling is checked for injuries you don't have.
- The trip changes: hiking, snowshoeing, cross-country skiing, snowmobiling, mountain biking, ice fishing, birdwatching and more, to suit the place, season and snow. So does how you got lost, and why you went. The game remembers your last few stories and avoids repeating them.
- Clouds or a snow squall can be the cause only if that morning's real weather had them.
- You start somewhere new each time, off any trail and a hard walk from a plowed road. The game remembers your last 12 starts on each piece of terrain and keeps at least 1 km (0.6 miles) away from them when it can. On the lake, it does this for your last 3.
- The land changes too: clearings, blowdown, thick and open forest, washed-out stretches of trail, the state of the lean-tos, odd landmarks and the depth of the snow.
- The mountains, water, main trail routes and plowed roads are real and stay the same.

### Trails and roads

- Trails and old logging roads are easier walking than the woods, and they help you keep your bearings. You can follow one onward, uphill, downhill or by compass direction.
- You have to notice one first. Snow and darkness hide trails, and you can lose one you're on.
- **Only a plowed road counts as reaching help**, except on the lake, where it's the village of Hamlin. Nobody drives the logging roads in winter, and many just end.

## Your backpack

Every run starts with a water bottle, a small compass, a few matches and a Swiss Army knife. Your trip and the difficulty decide your snacks, water and any extras. 

**Matches are counted.** You start with 7 to 10 on easy, 4 to 7 on normal and 2 to 4 on hard, and your pack always shows how many are left. Every try at lighting a fire uses 1, whether it catches or not. If it doesn't, the fire stays laid for 3 hours, so you can strike another match there in about 5 minutes or save it and improve your setup first. A match struck for light or to be seen is used up too. A lighter or fire-starter rod, if you have one, doesn't run out.

## Keeping a fire going

| Fire | Heat | Burns for, fully loaded |
|---|---|---|
| Small | low | about 3 h 45 min |
| Medium | middle | about 3 h 35 min |
| Big | high | about 4 h 20 min |
| Banked | very low | about 7 h 40 min |

- **You choose the size.** Say "keep it small" or "build it up". If you don't say, a new fire is medium. An hour of gathering in dense, dry forest by daylight burns for about 7 hours as a small fire, 4 h 30 min as a medium one and 3 h 15 min as a big one. Snow, darkness and thin forest all mean less wood.
- **Awake beside it, you keep it fed** from your pile. Asleep or away, it has only the wood that's on it.
- **Bank it before you sleep** and it burns low through most of a night. It gives little warmth, and it can't boil water until you build it back up.
- **When the flames die, coals stay hot** for 1 to 2 hours, less in the rain. Add tinder and wood in that time and the fire usually comes back without a match.

These numbers are set for game balance, not measured.

## On the lake

You start in an open rowboat in a blizzard, with the shore out of sight. Each run picks a random point in a zone ½ to 1 mile offshore, about 5 miles long, from the west end of Hamlin Beach to the end of Martin Road. It's the same zone at every difficulty. The opening tells you which way it lies, and which way to the mouth of Sandy Creek.

- **Go ashore** and you're off the water soonest, but on an empty beach with a closed park behind it. **Keep rowing** for the creek and it's usually a longer pull, to sheltered water. If you start at the west end, it's also a shorter walk to the village.
- **The wind decides how hard each one is.** It pushes the boat the whole time, even while you rest. Rowing into it is slow, and a wind off the land can carry you out.
- **The harder it blows, the higher the waves,** the wetter you get from spray, and the more water comes over the side.
- **Rowing wears you out.** It's hard work in calm water and harder in waves, into the wind or with water in the boat. A slower pace costs less Stamina.
- **Waves put water in the boat.** Bail before it gets heavy. A full boat can roll and leave you in the lake, holding on to the hull. You can try to right it or kick for shore.
- **The map fills in along the way you row,** as far as you can see, which in a blizzard is only the water around you.
- **You can't land the boat.** Heavy slush and a shelf of ice stop it about 20 yards from the beach, so you have to step into the lake and wade. It costs Warmth however you do it, and just stepping in soaks you to the thighs. Saying how you'll keep your clothes dry helps, but a wave can still knock you down. The creek mouth is shallower and calmer. In freezing air, soaked clothes keep your Warmth down until they dry, however hard you walk.
- Once ashore, the boat stays where you left it, and you can push off again.
- **Every road is buried, the power is out, and nobody can come looking for you.** To be rescued, you have to walk to the village of Hamlin, about 4 miles inland. The fire station is open, and a few houses near it have someone home.
- **Plan on a night outdoors.** In deep snow and wind it's most of a day's walk, and the first day is already half gone. The farms along the way are dark and empty, but a porch gives some shelter and a barn gives more.
- **Roads still help.** Reaching one isn't a rescue, but signs give you their names, and both forks of Lake Road lead to the village. Lights show from about half a mile in clear air, and hardly at all in blowing snow, so it can pay to wait for the storm to ease.

## Cold water

Creeks and lakes here are cold all year. Floating, swimming or falling in soaks you to the skin and pulls heat out of you many times faster than air. In winter, half an hour in a creek is enough for dangerous cold, and an hour can knock you out. Wading soaks your legs and costs less. Getting out doesn't end it: wet clothes keep chilling you until you dry them.

## Wind chill

Below about 50°F, wind takes heat from you faster than still air does, even while you're working hard. Wet clothes make it worse, and a windproof layer, shelter or a fire makes it better. The extra chill follows the National Weather Service's wind chill formula; how much Warmth it costs was chosen for the game.

## Letting time pass

- **Say how long, or say until when.** "Rest for an hour", "sleep until daylight", "wait until dark", "sit here until the snow stops", "rest until the fire burns low" and "wait until 6am" all work. The game works out the time.
- **You're interrupted when something changes:** you get clearly colder, the fire dies down, the weather turns, searchers come near or you're hurt. Each warning comes once. If you carry on anyway, you're stopped again only when it gets worse, or hours later.
- **A cold night can pass in a few turns.** You'll sleep badly, and it costs you warmth. When the cold wakes you, the game says what is taking your heat.

## Playing well

- **Say what you do in your own words.** "Follow the creek down for an hour, then look for a flat spot" works.
- **Explain the hard jobs.** Fires, shelters, signals, first aid, making water safe, finding your way, foraging, traps and crafting never go ahead until you've said how you'll do them. What you describe sets your chance of success, given the weather and what's around you. Plain wording counts the same as fancy wording. If you've been asked twice and still haven't said, you make a poor attempt. Once a method has worked, you can say "same as before".
- **Say why.** Naming the danger you're worried about, or the supplies you're weighing, helps your decision score.
- **Fires need you.** While you're awake beside one, you feed it from your woodpile. If you sleep or walk away, it burns only what's already on it, so feed it first.
- **Things take time.** Every action moves the clock, and daylight is short in winter.
- **Your first decision: stay and wait, or hike out** (on the lake: keep rowing, or go ashore). You're always told roughly which way help lies, and who will miss you and when. Pick a button or answer in your own words. Choosing takes no time, and you can change your mind.
- There's no phone service.

### If you pass out

If your warmth, water or blood falls critically low, you black out instead of dying on the spot. You live through a near-death experience, and then get a chance to come round.

- **Hold on to something.** Type a thought or an effort, or pick a button. It shapes the story, not the odds.
- **The odds come from your body and your camp.** Shelter and a fire help. Wet clothes and night hurt.
- **The first blackout gives you two chances, and later ones give one.** Each blackout is harder to wake from. If your last chance fails, the run ends.
- **Waking buys time, not safety.** Fix whatever knocked you out, or it will happen again.
- **Time keeps passing.** Searchers can still find you while you're out.

### The screen

- **Conditions:** the weather in a word or two (such as Clear, Light rain or Heavy snow), with a picture of the light, sun or moon, cloud, wind, fog, rain and snow as you'd see them now, with gauges for daylight, light and wind.
- **Status panel:** the hours left, the day and the time, how you feel, what's around you, your camp and your pack. Your exact body temperature stays hidden until the end.
- **Story:** what happens, and where you type.
- **Map:** fills in as you see the land, farther from high ground in clear weather. It shows where you *think* you are. The circle shows how unsure you are. Red contour lines show the shape of the land you've seen, with heights in feet: lines close together mean steep ground. Mountains, passes, lakes, rivers, creeks and waterfalls you've seen carry their real names, and more fit as you zoom in. Zoom with the **+** and **−** buttons, the mouse wheel or a pinch, drag to look around, and press **Fit** to see it all again. The true map in the debrief zooms too (hold Ctrl to use the wheel there).

On a phone, these are three tabs: Story, Status and Map.

### Scoring

| Part | Points |
|---|---|
| Decision quality | 40 |
| Objective: found, or reached a road (on the lake, the village) | 30 |
| Condition at the end | 30 |

Decision quality is judged on what you could have known at the time, not on luck. For each big decision the game plays out your choice and several others and compares the average results. The debrief shows your best and riskiest decisions, what your technique was missing, the real dates of the weather and the true map.

## What's real and what isn't

- **Weather:** real hourly records from [Open-Meteo](https://open-meteo.com/). The forecast you remember is the real one from the day before, mistakes included. The lake's four blizzards are records for a point just offshore, starting December 24, 2022, February 16, 2025, December 26, 2025 and February 18, 2026. The game adds blowing snow, which the records leave out, so you see less than they say.
- **Sun and moon:** calculated for the terrain and date, using NOAA's method for the sun.
- **The lake:** wave height comes from the wind and how far it has blown over open water, using the JONSWAP formula. Waves never fall below half their open-lake height, even close to land, so high wind always means high waves; that part was chosen for the game. How the boat rows, drifts, fills and rolls was chosen to play well. The roads, their names, the village, the fire station and the number of buildings in each square are real. The rest is made up: every road staying buried for 72 hours, the power cut, the empty farms, and which houses are lit or can shelter you. Those are picked at random and say nothing about the real ones.
- **Land:** real elevations in all five pieces of terrain. Trails, logging roads, lakes, lean-tos, trailheads and the fire lookout come from OpenStreetMap, and forest type comes from USGS satellite maps. Creeks are worked out from the slopes and checked against mapped ones.
- **Not a real map:** everything is rounded to 250 m squares, and some landmarks are invented (such as the cabins, boulders and hollow trees). The opening story names a real place, but the land, the names on the map and the way to the road belong to the piece of terrain being used, not that place. Never use it to find your way.
- **Passing out:** the chances of waking are made up for play. In real life, people this cold, dry or hurt often don't wake without help.
- **Near-death experiences:** what you see is drawn at random, using how often people report each part in published studies. Peace, leaving the body, a bright light and altered time are the most common. About 1 in 7 turns frightening. Most people who come close to death report nothing like this, and the game doesn't claim to know what these experiences are.
- **Body:** simplified models. Some limits come from the sources below; others were chosen to play well. `rules-v1.0.js` says which is which.

Sources: Wilderness Medical Society guidelines on hypothermia (2019) and heat illness (2024), American College of Sports Medicine on fluid replacement (2007), U.S. Army Survival Manual FM 21-76, the 2024 Adult Compendium of Physical Activities, Williamson and Feyer on sleep loss (2000), and the hemorrhage classes in StatPearls.

For passing out: [Charland-Verville and others, 2014](https://www.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2014.00203/full) and [Martial and others, 2017](https://www.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2017.00311/full) on what near-death experiences contain and in what order, [Cassol and others, 2019](https://orbi.uliege.be/handle/2268/238260) on frightening ones, and [Rothschild and Schneider, 1995](https://pubmed.ncbi.nlm.nih.gov/7632602/) on undressing in extreme cold.

None of them reviewed or endorsed this game.

## Credits

- Weather data by [Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its free service is for non-commercial use, so this game must stay free.
- Elevations from the Copernicus DEM, through Open-Meteo. On the Lake Ontario shoreline, bare-ground elevations from the USGS 3D Elevation Program (public domain), averaged over each 250 m square.
- Trails, roads, water and shelters © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/). The `location-` files are built from it and are shared under the same license.
- Land cover from the USGS National Land Cover Database 2021 (public domain).
- Building counts around Hamlin from [USA Structures](https://disasters.geoplatform.gov/USA_Structures/), by FEMA and Oak Ridge National Laboratory. The game keeps only how many stand in each 250 m square, with no addresses.
- Campfire sound: "Fireplace crackling", recorded by Joshua Chivers.
- Creek sound: "Heavy creek water ambience", by Jam FX.
- Night sounds: "Werewolf howl, spacious" by Locran, "Wolf howls in distance" by GFX Sounds, "Tawny owls hooting at night" by Ivo Vicic, "Owl hooting in the night" by Epic Stock Media and "Owl whooing" by Jeff Kaale.
- Day sounds: "Small melodic bird" 2 and 3 by Gamemaster Audio, "Hawk call" by GFX Sounds and "Spring forest birdsong ambience" by Ivo Vicic.
- Typefaces: Share Tech Mono by Carrois Type Design, and DSEG14 Classic by keshikan, both under the SIL Open Font License 1.1 (`fonts-LICENSE.txt`).
- `anthropic.min.js` is Anthropic's TypeScript SDK, under the Apache License 2.0 (`anthropic-LICENSE.txt`).

## Change log

### 1.0: First release

- Three areas, with 53 real places for stories and five pieces of real terrain. Each run has a new starting point and changed land.
- Lake Ontario Shoreline: start in a rowboat somewhere off Hamlin Beach in a real past blizzard, with wind, waves and a boat to keep afloat.
- A guide to each area before you start, and an opening story on its own screen.
- Real trails, logging roads, lakes, land cover and shelters.
- Wind and rain sounds, a recorded campfire, a recorded creek that gets louder as you near it, cues for what you do, and now and then an owl or a howl far off at night, never more than 2 a night. By day there are up to 4 bird calls, only while the sky is clear or partly cloudy. The **Sound** button turns them off.
- Free-text play with Claude as referee and storyteller, and a new origin story each run.
- Real past weather, calculated daylight and moonlight, and a map you fill in.
- A digital-display look, with a live picture of the sky and gauges for daylight, light and wind.
- Passing out, near-death experiences and a chance to come round.
- Decision scoring, a debrief and a practice mode.

## Files

- `index.html`, `style-v1.0.css`, `fonts-v1.0.css`: layout, styling and typefaces
- `images/logo-v1.0.webp`: the logo on the first screen, trimmed and shrunk from the original PNG beside it
- `game-v1.0.js`: screens, turns, saving, practice buttons and the debrief
- `ai-v1.0.js`: the referee and storyteller instructions, and calls to Claude
- `engine-v1.0.js`: the simulation: dice, time, body, travel, searchers and decision scoring
- `rules-v1.0.js`: every limit and technique checklist, with sources
- `astronomy-v1.0.js`, `weather-v1.0.js`: sun and moon, and past weather
- `locations-v1.0.js`: the areas, their text and the settings for each piece of terrain
- `spots-v1.0.js`: the real places stories are set in
- `land-v1.0.js`: makes each run's own version of an area
- `location-rainier-v1.0.js`, `location-stevens-v1.0.js`, `location-adirondacks-v1.0.js` (Saranac Lake), `location-whiteface-v1.0.js`, `location-ontario-v1.0.js`: the land
- `weather-saved-v1.0.js` (Mount Rainier) and the other `weather-saved-` files: weather for offline play
- `story-v1.0.js`, `senses-v1.0.js`: origin stories, built-in text, and what the player can perceive
- `names-v1.0.js`: real names of peaks, lakes and creeks, made by `tools/fetch-names.mjs`
- `map-v1.0.js`, `sky-v1.0.js`, `sfx-v1.0.js`: the map, the sky picture and the sounds
- `fire-loop-v1.0.js`, `creek-loop-v1.0.js`: the campfire and creek recordings, packed so they play from disk
- `night-*-v1.0.js`, `day-*-v1.0.js`: the night animals and daytime birds, packed the same way and loaded only when one is about to play
- `sounds/`: the original recordings
- `anthropic.min.js`: Anthropic's SDK
- `tools/`: tests, and the scripts that built the land, saved the weather and bundled the SDK

For a new version, rename the folder and the `-v1.0` files, then update `VERSION` in the game file, the links, `<title>` and heading in `index.html`, the file names in `tools/`, the folder name under "How to play", the change log and the main README.

### Tests

These need [Node.js](https://nodejs.org/).

- `node tools/test-engine.mjs`: checks the rules engine. Add `body`, `blackout`, `injury`, `rulings`, `method`, `matches`, `fires`, `water`, `waiting`, `judging`, `sight` or `lake` to run one group, or `land-` or `balance-` followed by `rainier`, `stevens`, `adirondacks`, `whiteface` or `ontario`.
- `node tools/test-referee.mjs --dry`: checks the referee test set without calling Claude.
- `node tools/test-referee.mjs`: sends 70 typed actions to Claude and checks the rulings. It costs money and reads your key from the `ANTHROPIC_API_KEY` environment variable. Add a model ID to test another model.
