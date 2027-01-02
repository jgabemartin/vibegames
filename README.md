# vibegames
repo for vibe-coded games

## Games

- [platformer-game-v1.5](platformer-game-v1.5/): **SkidRoller v1.5**, a browser BMX platformer with three levels (Day, Sunset and Night), each ending in a boss fight, plus five weather zones, SuperHop double jumps, music and sound effects. See [its README](platformer-game-v1.5/README.md) for controls and details.
- [batting-practice-v1.9](batting-practice-v1.9/): **Batting Practice v1.9**, a top-down baseball hitting game. Time your swing with Space to place hits away from seven fielders. Each round is 20 pitches, and points come from shaded zones: holes in the infield, outfield hits, gappers, down the line, off the wall and home runs. Opens with a ballpark organ intro and has a recorded bat crack plus sound effects. See [its README](batting-practice-v1.9/README.md) for controls and details.
- [skyraider-v1.3](skyraider-v1.3/): **SkyRaider v1.3**, a World War I biplane bombing sortie with 16-bit-style pixel art. Fly over farmland, trenches and army camps and bomb military targets in 90 seconds with 2 planes. Fly forward and back up the screen and drop 5-bomb loads; bombs keep the plane's speed and drift in the wind. A bombsight helps you aim. Spare the villages and dodge flak shells from barrage blimps and anti-aircraft guns: a plane survives one hit. Recorded sounds include the engine, bomb whistle, explosions, gunfire, air-raid sirens over the villages and an alarm at each enemy base. Three levels take you from a daylight raid to a dusk raid lit by searchlights and gunfire, then a winter raid in the snow, each ending at a big target: a blimp depot, a munitions factory and a research station. It opens with your mission orders and a march, and awards you a rank at the end of each sortie. See [its README](skyraider-v1.3/README.md) for controls and details.
- [grocerygrab-v1.0](grocerygrab-v1.0/): **GroceryGrab v1.0**, a trip to the grocery store. Walk from your car into the store, then push your cart down three pseudo-3D aisles and click items off the shelves as they stream past, steering around other shoppers and spills. Every item scores, and rare golden items are worth 100. Finish at the checkout, where a cashier with an animated face scans your cart, chats about what you bought and awards you a shopper rank. Uses your own photos of the car, the store and the player. See [its README](grocerygrab-v1.0/README.md) for controls and details.
- [plowed-v2.5](plowed-v2.5/): **Plowed v2.5** (called PlowTime until 2.5), a snow plow game on real roads, in a 3D chase view drawn as 16-bit pixel art. Pick your truck (dump trucks, pickups, a Jeep or a '70s Power Wagon) and its color, then a state and a town: eight towns in Monroe County, NY, around Rochester (the back roads of Hamlin, where you can start from home, the town highway garage or Hamlin Beach State Park; the villages of Hilton, Brockport, Spencerport, Fairport, Pittsford and Webster; and the suburbs of Greece), the hilly streets within 5 miles of Lake Park in Kirkland, WA, or the river hills and farm roads around NW North Albany Road in North Albany, OR, with the real hills. The truck drives itself while you steer across the road into snowmen, drifts, mailboxes, snowmobiles, presents and rare golden presents, and dodge deer, dogs and kids on sleds. Blow the air horn and kids run out to cheer and throw snowballs. Big street signs pop up at every intersection so you can pick your road. Grab gas cans to keep the shift going from dusk into a night lit by Christmas lights on thousands of real houses, past the real fields and forests. Plays on phones in landscape. Map data from OpenStreetMap. See [its README](plowed-v2.5/README.md) for controls and details. [plowtime-v1.0](plowtime-v1.0/) is the Hamlin-only version, from when it was called PlowTime.
- [survival-v1.0](survival-v1.0/): **Survival! v1.0**, an AI-run survival game. Pick the Pacific Northwest, the Adirondacks or the Lake Ontario shoreline. You're lost in real backcountry, from Glacier Peak to the Five Ponds Wilderness, or out in a rowboat in a blizzard, with only what you carried in and 72 hours to reach help or be found. Type anything you want to try, and explain how you'll do the hard parts. Claude tells the story while a separate engine works out the consequences, using real recorded weather. The full game needs internet and your own Anthropic API key, which costs money to use; a practice mode is free and works without either. See [its README](survival-v1.0/README.md) for setup and details.

## Play counts

On the website, the games count three things: the page was opened, a game was started, and how it ended (such as "SkyRaider level 1, survived"). Counts go to [GoatCounter](https://www.goatcounter.com/), which uses no cookies and doesn't store IP addresses. It also sees the site you came from and your browser and country. Scores, names, API keys and anything you type are never sent. Downloaded copies count nothing.

To leave your own browser out, open any game with `#dontcount` on the end of its address. Use `#count` to put it back.

The code is in [telemetry-v1.0.js](telemetry-v1.0.js). A new game needs its script line in `index.html`, plus a call when a game starts and another when it ends.

## How to play

These games need no install. They also need no internet connection, except for the full version of Survival!

**Batting Practice on an iPhone:** open [jgabemartin.github.io/vibegames/batting-practice](https://jgabemartin.github.io/vibegames/batting-practice/) in Safari, tap **Share**, then **Add to Home Screen**. It plays full screen with touch controls and works offline. See [its README](batting-practice-v1.9/README.md#on-an-iphone-or-any-phone-or-tablet) for details.

**Plowed on an iPhone:** open [jgabemartin.github.io/vibegames/plowed](https://jgabemartin.github.io/vibegames/plowed/) in Safari, tap **Share**, then **Add to Home Screen**. Hold the phone sideways. See [its README](plowed-v2.5/README.md#on-an-iphone-or-any-phone-or-tablet) for details. The old plowtime/ address still works.

On a computer:

1. Download [vibegames-main.zip](https://github.com/jgabemartin/vibegames/archive/refs/heads/main.zip). You can also click the green **Code** button on the repo page, then **Download ZIP**.
2. Unzip it.
3. Open the game's folder (for example, `platformer-game-v1.5`) and double-click `index.html`. It opens in your browser.
