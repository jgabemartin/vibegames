# Plowed v2.5

Called PlowTime until version 2.5.

A snow plow game on real roads. Pick a state, then a town and a place to start: eight towns in Monroe County, New York, around Rochester (the back roads within 5 miles of 575 Martin Road in Hamlin, the villages of Hilton, Brockport, Spencerport, Fairport, Pittsford and Webster, and the suburbs of Greece), the hilly streets within 5 miles of Lake Park in Kirkland, Washington, or the river hills and farm roads within 5 miles of NW North Albany Road in North Albany, Oregon. Plow into snowmen, drifts, mailboxes and presents for points. In Hamlin, start each shift from 575 Martin Road, the Hamlin Highway Department or Hamlin Beach State Park. In Hilton, start on West Avenue, heading east into the village, and in the other Monroe County towns on the main street at the middle of town. In Kirkland, start on 72nd Avenue NE at Lake Park, heading north. In North Albany, start on NW North Albany Road by the middle school, heading north. It starts at dusk and gets darker as you go. It lasts until the fuel runs out. The 3D view, from above and behind the truck, is drawn in 16-bit-style pixel art to match SkyRaider.

## How to play

You don't need to install anything, and the game works without an internet connection.

1. Download [vibegames-main.zip](https://github.com/jgabemartin/vibegames/archive/refs/heads/main.zip), or click the green **Code** button on the repo page, then **Download ZIP**.
2. Unzip it.
3. Open the `plowed-v2.5` folder and double-click `index.html`.

### On an iPhone (or any phone or tablet)

1. In Safari, open **https://jgabemartin.github.io/vibegames/plowed/** (the old plowtime/ address works too).
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Open **Plowed** from your home screen. It runs full screen, like an app, and works offline once it's been opened.

Hold the phone sideways. The game asks you to turn it if it's upright.

- **Steer:** hold the left or right side of the screen. The arrow pads in the bottom corners light up as you steer.
- **Turn:** at an intersection, tap a street sign.
- **Horn:** tap the red **HORN** button above the left steering pad.
- **Pause and sound:** use the **Pause** and **Sound** buttons at the top right. The game also pauses when you switch apps.
- iPhone mutes game sound while the ring/silent switch is set to silent.
- The fixed address always opens the newest version, and the app picks up new versions the next time it's opened online.

### On a computer

| Key | Action |
|---|---|
| Left / Right (or A / D) | Steer across the road |
| 1, 2, 3 (before a shift) | Pick your truck, its color, then a state and a starting place. 0 picks a tenth button. Space picks the highlighted one (your last choice). Esc goes back a step |
| 1, 2, 3 | Pick a street sign at an intersection (left to right). You can also click a sign |
| Up (or W) | At an intersection, pick the sign that goes most nearly straight |
| H | Blow the horn (or click the HORN button at the bottom left) |
| Space (or Enter) | Start a shift, or start a new one from the summary |
| P | Pause / resume (also pauses when the window loses focus) |
| M | Sound on / off (remembered) |

## Rules

### Driving

- After the title screen, a second page invites you to find the huts hidden in the woods, and in the Christmas season Santa's shipping HQ too (it's packed away until next December). It shows what you've found so far (Santa's HQ, and how many huts you've visited), and remembers it between shifts. Each town keeps its own.
- Then pick your truck, then its color (see **Your truck** below), then a state: **New York** (eight towns in Monroe County), **Washington** (Kirkland) or **Oregon** (North Albany). Then pick a town (a long list comes in two columns), and in Hamlin where to start. A state with towns in more than one county will ask for the county first. A step with only one choice is skipped. The game remembers your last choices. After a shift it asks for your truck and color again, then goes back to the same town's starts, or to the list of towns, with a button at the bottom to go back a step (or press Esc). Picking a place in another town loads that town's map and goes straight to that start, ready to roll.
  - **575 Martin Rd** (Hamlin): parked in the driveway. Left is north on Martin Road, right is south.
  - **Hamlin Highway Dept** (91 Railroad Ave): parked in the yard by the town garage, past the dead end of Railroad Avenue. The only way out is west, so there's one **Go** sign.
  - **Hamlin Beach State Park:** stopped on Park Service Road beside the picnic pavilion, pointing north. There's one **Go** sign here too.
  - **Hilton Village** (Hilton): stopped on West Avenue just west of the village center, pointing east toward Main Street, with one **Go** sign.
  - **Brockport, Fairport, Greece, Pittsford, Spencerport and Webster:** stopped on the main road in the middle of town (Main Street; South Main Street in Fairport and Pittsford; South Union Street in Spencerport; Long Pond Road by the town hall in Greece), pointing north, or east on West Main Street in Webster, with one **Go** sign.
  - **Lake Park** (Kirkland): stopped on 72nd Avenue NE by the Lake Park neighborhood, pointing north, with one **Go** sign.
  - **North Albany** (North Albany): stopped on NW North Albany Road by North Albany Middle School, pointing north, with one **Go** sign.
- The game remembers your truck and its color, and lights them up, so Space keeps them. After a shift it asks again, then goes back to the same town. An orange **Your truck** button on the first place step goes back to change them.
- Then choose **left** or **right** to pull out: tap a sign or that side of the screen, or press Left / Right, A / D, or 1 / 2. Where there's one **Go** sign, tap it or press 1. The clock and the fuel gauge don't start until you do.
- The truck drives itself along the road and gets a little faster as the shift goes on. It slows down for sharp turns and dead ends.
- You steer across the road to line the plow up with things to hit. The roads are drawn twice as wide as real ones, so there's room to weave. The snowbanks keep you on the road until you earn the **big rig** (below).
- Steering is heavy, like a real truck. Holding left or right turns the nose a little at a time, up to about 22 degrees in the tandem (lighter trucks turn quicker and further), and that angle carries the truck across the road. The faster you're going, the quicker you cross, and it takes a moment to straighten out again, so line up early. Crossing a side street takes about 2 to 3 seconds.
- The truck also swings round corners at intersections more slowly.
- The roads are covered in packed snow with fresh drifted patches. The angle plow rolls it off to the right, throwing a long curl of snow off the right end of the blade into the snowbank, since you drive on the right. The big rig's V-plow splits it off both sides.
- The street you're on is shown on the green sign at the top of the screen. On phones the labels are drawn smaller and packed against the top edge, with the turn signs taking the street sign's place, to leave more of the road and scenery in view (the turn signs and the HORN and steering buttons stay full size, so they're easy to tap), and the street sign shows when you turn onto a new street, then fades away after a few seconds. The minimap at the bottom right turns with the truck, with N, E, S and W around its rim. It shows the roads around you, your road in yellow, where you've plowed in orange and home as a red dot (in Hilton and Kirkland, the red dot is where you started).

### Your truck

Before every shift, pick a truck, then its color: green (the start), highway orange, yellow, red, white, blue, black or silver. Only the truck is painted: the plow stays yellow. Every truck's plow is angled to roll the snow off to the right. The big rig (below) swaps any of them to the big V-plow.

| Truck | Plow | How it drives |
|---|---|---|
| Tandem dump | 13 ft | The widest plow and the best in drifts, but the slowest to turn and the thirstiest |
| Single-axle dump | 11 ft | A little quicker and lighter on fuel than the tandem |
| Ford pickup | 9 ft | Quick, nimble and thrifty, but slowed more by drifts |
| Chevy pickup | 8.5 ft | The quickest pickup, with the narrowest plow of the three |
| Dodge pickup | 9 ft | A diesel: the pickup that pushes through drifts best |
| Jeep | 7 ft | The fastest and most nimble, and sips fuel, but the narrowest plow, and drifts bog it down |
| Power Wagon | 8 ft | A '70s Dodge 4x4: heavy and strong in drifts, but its V8 burns the most fuel |

### Intersections

- About 400 feet before an intersection, big green street signs appear, one for each road you can take. Each has an arrow showing which way the road goes, and road numbers such as NY 18 where a road has one. Street names are abbreviated the way real road signs are (RD, ST, DR, AVE).
- Tap or click a sign, or press its number, to take that road. Your pick turns yellow. You can change your mind until the last few feet.
- If you don't pick, the sign marked **AUTO** is taken: the road you're on if it carries on, otherwise the straightest way.
- Real green street-name signs stand on a post at each corner, too.
- At a dead end, or where a road leaves the 5-mile area, the truck turns around on its own.
- One-way roads are one-way here too. The Lake Ontario State Parkway is two roads with a median between them, one each way, and the signs only offer the side going your way: to head the other way, cross the first side and turn onto the far one. Where the Parkway leaves the 5-mile area, the truck crosses over to the other side.

### Points

| Target | Points |
|---|---|
| Mailbox (one at the end of every driveway, at the real addresses) | 10 |
| Candy cane (they come in rows of three) | 10 |
| Snowdrift (a ridge right across the road) | 15 |
| Present: small / regular / large / giant | 10 / 20 / 35 / 60 |
| Snowman | 25 |
| Snowmobile (riding along the road in both directions; more of them out in the country) | 40 |
| Big drift | 30 |
| Huge drift (cuts your speed in half) | 50 |
| Golden present (rare) | 100 |
| Fresh road (every 20 meters of road you haven't plowed yet this shift) | 2 |

- **Combo:** each target you hit within 6 seconds of the last one adds to your run. Every 5 in a row raises the multiplier, up to ×5. The multiplier applies to target points, not to fresh road.
- Snowdrifts are ridges of snow that run right across the road, from snowbank to snowbank, and sometimes on out into the yards and fields on one or both sides. You can't steer around them. Each one has real body: a long gentle slope up from the side the wind came from, a crest with a curl of snow over the top, then a steeper drop on the other side, with lumps and loose clumps along it. They come in three sizes, each deeper and taller than the last: regular (about 4 m from front to back), big (about 6 m) and huge (about 10 m). Hitting one doesn't make it vanish: the plow carves a channel through it as you push forward, with solid snow walls either side, a very light blue where they're cut, and snow boiling up off the blade and thrown out to the side, thumping and shaking all the way. The truck loses speed bit by bit until it's through, and can't speed up again until then: in the tandem, 10% in all for a regular drift, 20% for a big one and 50% for a huge one (lighter trucks lose more), which also brings a jolt and a "HUGE DRIFT!" banner. The rest of the drift stays where it was, with your channel cut through it. Huge drifts are the rarest.
- Snowmobiles keep to the right, like any traffic: some come toward you in the other lane and some are ahead of you, going a little slower than the truck. They steer around things and ride up over drifts. The rider always jumps clear into the snow before the plow gets there, so only the empty sled gets hit.
- Mailboxes, candy canes and snowmobiles go flying off to the right, or on a big rig to whichever side of the V they were hit on.
- Presents come in four sizes: small (10 points), regular (20), large (35) and giant (60). Giant ones are rare.
- Presents and golden presents fly up over the cab and land in the dump box. The box starts each shift empty and fills up as you catch them, from the front wall back and then layer on layer: up to 60 in the tandem (4 layers) and 36 in the single-axle. A pickup's bed or the Power Wagon's holds 12, and the Jeep carries 8 on its roof rack.
- A mailbox you've knocked over stays down for the rest of the shift.

### The big rig

- Hit **10 targets in a row** (each within 6 seconds of the last) and the truck becomes a big rig: two tall chrome exhaust stacks puffing dark smoke, and a V-plow in place of the angle plow, half as big again as the tandem's, which hits things across a wider path and throws snow off both sides. Every truck gets the same one. The count to go shows under your score.
- The big rig can leave the road. Until then, the snowbanks hold you in.
- It lasts until you've been off the road and come back. After **3 seconds back on a road** it turns into an ordinary plow truck again, with a countdown under your score. Leave the road again before then and the count starts over. If you never leave the road, you keep it.
- Hit another 10 in a row to earn it again, as many times as you like.

### Off road

- Steer the big rig over the snowbank and it drives free: left and right turn the truck, and it goes wherever it's pointed, anywhere on the map. At the edge of the 5-mile area it swings back on its own.
- To get back on a road, roll onto it heading roughly along it. The truck picks the road up by itself, and the street signs work again. Cross a road at a steeper angle and you carry straight on over it.
- It knocks down anything in its way. Houses, garages, sheds, barns, shops, gas pumps, churches, schools and parked cars cave in to a heap of rubble, with walls and roof flying and the lights going out. Trees, telephone poles, flagpoles, street signs and snow stakes tip over, and crops go flat under the plow. Each crash slows the truck: a lot for a building, a little for a tree or pole.
- Kids always dive clear of the plow.
- **Nothing scores off the road:** no points for wrecking things, and no points, combo or fresh-road bonus for anything you hit out there.
- **Fuel burns twice as fast** while you're off the road. A red **OFF ROAD - NO POINTS - FUEL X2** notice stays up until you're back on it.
- Whatever you wreck stays wrecked for the rest of the shift. Everything is back up for the next one.

### Fuel

- The fuel gauge at the top right slowly runs down, a little faster as the shift goes on, and twice as fast off the road. It flashes and beeps when it's low.
- **Red gas cans** on the road add fuel. They turn up more often when you're running low.
- When the tank is empty, the truck stalls and the shift ends.

### Deer, dogs and kids on sleds

- They wait at the side of the road and dash across as you get near. A yellow warning flashes.
- Deer sometimes stop in the middle of the road for a moment.
- If you hit one, it leaps clear, unharmed, but you lose points (50 for a deer or dog, 75 for a sledder) and your combo.

### The horn

- Blow the truck's air horn and kids come running out of the houses further up the road, 90 to 260 meters (300 to 850 feet) ahead, so they're waiting for you when you get there. They run to the snowbank beside their mailbox, and the cheer goes up as the first kid reaches the road. Then they jump up and down cheering as you go by.
- Some of them throw snowballs at the truck. The ones that hit splat on the screen for a moment. Snowballs don't cost anything, and the kids always stay off the road.
- Out in the country, where there are no houses nearby, a couple of kids come running across the fields instead.
- Blow it as often as you like. Each blast brings out more kids, up to about 40 at once. The oldest ones head home to make room.

### End of a shift

First comes a map of your route, north up: orange where you were on the road, red where you were off it, with a green dot at the start, a white one where the fuel ran out, the names of the roads and a scale. Tap (or press Space) for the results.

The summary shows your score, a rank and a breakdown: shift length, distance, fresh road plowed, distance off road, roads driven, best combo, close calls dodged, hazards bumped, each kind of target, and the buildings, trees and poles you wrecked. Your best shift is saved in the browser, one for each town. Under it, a blue **Support me on Ko-fi** button opens the game maker's Ko-fi tip page in a new tab (tapping it doesn't start a new shift).

| Rank | Score |
|---|---|
| Driveway Shoveler | 0 |
| Snowbank Rookie | 600 |
| Plow Jockey | 1,500 |
| Road Warrior | 3,000 |
| Hamlin Highway Hero (Hilton: Hilton Highway Hero; Kirkland: Kirkland Hill Climber; North Albany: North Albany Hill Climber) | 5,000 |
| Legend of Martin Road (Hilton: Legend of West Ave; Kirkland: Legend of Lake Park; North Albany: Legend of North Albany Rd) | 8,000 |

## The world

### Hamlin, New York

- **Roads:** every public road within 5 miles of 575 Martin Road, about 160 miles (262 km) in all, with their real names (plus one short lane that you won't find on any map). They come from OpenStreetMap. The north edge of the area is the frozen shore of Lake Ontario.
- **Ground:** gently rolling, the way it really is, from the Lake Ontario shore up to about 58 m (190 feet) above the lake in the south. The heights come from the US Geological Survey's 3D Elevation Program, with each road given a level bed across its width.
- **Buildings:** about 8,500 real ones, each the size and shape it really is, L-shapes and wings included, turned the way it really stands. Any too close to the road are moved back, because the game's roads are twice as wide as real ones.
- **Houses:** about 5,500, drawn in the style the county has on record for each: ranch, raised ranch, split level, Cape Cod, Colonial, old-style farmhouse, cottage, log home, contemporary, duplex, A-frame and mobile home. Walls are siding, wood, brick, stucco, stone or logs to match. Up close there are window frames, shutters, dormers, porches with railings, wreaths, foundations and icicles. Houses with a fireplace have a chimney, and many have smoke rising from it. Colors, shutters, porches and decorations are made up. About 340 addresses with no building on the county's map get a plain house.
- **Driveways and lights:** driveways are plowed out to the road, some with a snow-covered car. Most houses have Christmas lights along the eaves, and some have lit bushes or a lit tree in the yard.
- **575 Martin Road:** gets extra lights, a wreath, lit trees and a "Home" sign.
- **Hamlin Highway Department:** a garage with three lit truck bays, a salt shed and a radio mast. The buildings are invented, at the real address.
- **Hamlin Beach State Park:** a picnic pavilion, park sign, lifeguard chair and picnic tables along Park Service Road. These are invented too.
- **Barns, garages and sheds:** about 2,600, where they really stand. Some of the big old barns get a silo.
- **Shops and businesses:** about 110, with lit shop windows, striped awnings and a parking lot. Those we know something about have a sign on the wall and another on posts by the road. Named ones, such as Tops, China Moon and the Hamlin Post Office, use their real names in plain lettering. The rest say what kind of place they are: DINER, AUTO BODY, STORAGE. Garages have lit bays and a stack of tires, and storage places have rows of orange doors. The Tops gas station and the mini marts have pumps under a lit canopy, with a made-up price on the sign.
- **A secret:** something big is going on by the lake this winter. Keep an eye out for lights in the night sky.
- **Landmarks:** churches with steeples and glowing stained-glass windows, brick schools, town halls, libraries and fire halls with red bay doors stand where they really are.
- **Fields and forests:** they're where they really are. A satellite crop map from the US Department of Agriculture shows what grew on every patch of farmland in 2025: corn, soybeans, winter wheat and other grains, hay, vegetables (drawn as cabbages), pumpkins and squash, apple orchards and grapes. In the game each field has its crop's stubble poking through the snow, with the rows running along the field's long side. Real forests are full of trees, and marshes have clumps of cattails sticking up through the snow. Pasture, lawns and fallow ground are plain snow. The edges are smoothed, so a field is a little rounder than the real one. Phones get slightly thinner forests and see the plants from a shorter distance.
- **In the forests:** mostly hardwoods, some still in green or oak-brown leaf and some bare for the winter, with evergreens mixed in and brush underneath that goes flat under the plow. About 4 in 10 forests have a winding footpath of trodden snow. Some start at a road, with a wooden trailhead post. The paths are invented, but they run through the real woods.
- **Shacks:** each square mile that has forest has one small shack beside a footpath, with a lit window, a stack of firewood and a smoking burn barrel out front. Look for the smoke above the trees. Drive up close and whoever lives there comes out to wave, and fills your fuel tank (once a shift at each shack). The plow can knock down the shack and tip the barrel.
- **Scenery:** snow-covered evergreens and leafy trees, scattered, in hedgerows and thick in the real woods. Telephone poles line the main roads, except the Lake Ontario State Parkway, and reflective snow stakes mark the road edges.

### Hilton, New York

- **Roads:** every public road within 5 miles of West Avenue in the village of Hilton, about 238 miles (382 km) of them, with their real names, from OpenStreetMap. Hilton is about 4 miles east of Hamlin, so the two maps overlap. Lake Ontario's frozen shore runs along the north edge, and the ponds and creeks are frozen too. Where two state routes share a road, the sign shows both, such as NY 18/NY 259 on Main Street.
- **Buildings:** about 15,800 real ones from Monroe County's public map, drawn just as in Hamlin: about 12,800 houses in the styles the county has on record, with chimneys where there's a fireplace, about 1,100 barns, about 1,200 garages and sheds, and about 200 shops and businesses, with real names where OpenStreetMap has them.
- **Fields, forests and shacks:** the farms, orchards and woods around the village, from the same 2025 crop map, with a shack in each square mile that has forest.
- The ground rises gently from the lakeshore, as much as 90 m (300 feet) higher in the south, with the real heights from the USGS, as in Hamlin and Kirkland.
- **A secret:** at Christmas, Santa sets up shop here too. Watch the sky over the lake for searchlights.
### Around Rochester, New York

Six more towns in Monroe County, each with every public road within 5 miles of the middle of town, from OpenStreetMap, the real buildings from Monroe County's public map drawn just as in Hamlin and Hilton, with house styles, chimneys and real business names, the real fields and woods from the 2025 crop map, and the real ground from the USGS. Neighboring towns' maps overlap.

| Town | Start | Roads | Buildings | Houses | Shops and businesses | Ground |
|---|---|---|---|---|---|---|
| Brockport | Main St (NY 19), heading north | 212 miles | 10,000 | 6,500 | 270 | 97 to 219 m above sea level |
| Fairport | S Main St (NY 250), heading north | 590 miles | 38,800 | 33,200 | 930 | 75 to 282 m above sea level |
| Greece | Long Pond Rd by the town hall, heading north | 520 miles | 48,000 | 40,200 | 810 | up to 91 m above Lake Ontario |
| Pittsford | S Main St (NY 96), heading north | 780 miles | 57,900 | 47,800 | 1,640 | 74 to 260 m above sea level |
| Spencerport | S Union St (NY 259), heading north | 350 miles | 24,500 | 19,700 | 490 | 94 to 206 m above sea level |
| Webster | W Main St (NY 404), heading east | 440 miles | 26,600 | 22,100 | 500 | up to 115 m above Lake Ontario |

- **The Erie Canal** runs frozen through Brockport, Spencerport, Fairport and Pittsford at its real width, with the village streets crossing it on bridges, Fairport's lift bridge among them.
- **Lake Ontario** is frozen along the north edge of Greece and Webster. Their ground is measured up from the lake, as in Hamlin and Hilton.
- **Village main streets** have their real shops, restaurants and offices, signed with their real names where OpenStreetMap has them.
- **Buildings:** where a home's address point doesn't line up with its outline, the county's record of what each lot is used for still tells the game it's a house, so the suburbs aren't full of barns.

### Kirkland, Washington

- **Roads:** every public road within 5 miles of Lake Park, about 1,150 miles (1,850 km) of them, from quiet cul-de-sacs to Interstate 405, with their real names, from OpenStreetMap. Lake Washington, frozen over, is to the west, and the lakes, ponds and creeks are frozen too. One-way streets and both sides of I-405 are only driven the right way, and there are no telephone poles along the freeway.
- **Hills:** the ground rises and falls the way it really does, from the lakeshore up to the hilltops, as much as 170 m (550 feet) higher. The heights come from the US Geological Survey's 3D Elevation Program, 10 m apart, smoothed a little, with each road given a level bed across its width and each landmark a level patch of ground to stand on. The truck tips forward, back and sideways with the slope, and bridges run straight across from one end to the other.
- **Buildings:** about 126,000 real ones, in their real shapes, standing level on the slopes with a foundation showing on the low side. Their outlines are from OpenStreetMap and what each one is (house, apartments, shop, church, school and so on) is from King County's public parcel map.
- **Houses:** about 89,000. King County's public map doesn't say what style a house is, how many stories it has or whether it has a fireplace, so each house gets a style that suits its size (ranch, split level, Colonial, contemporary and so on), and about 6 in 10 have a chimney. Apartment buildings are 3 stories.
- **Parks and big lawns:** dotted with a few trees. Woods are full of trees, with the odd footpath and a shack in each square mile that has forest.
- **Phones** see a little less far in Kirkland, because there are so many more houses to draw.
- **A secret:** at Christmas, Santa sets up shop here too. Watch the sky over the water for searchlights.

### North Albany, Oregon

- **Roads:** every public road within 5 miles of NW North Albany Road, about 400 miles (650 km) of them, with their real names, from OpenStreetMap: North Albany's hillside streets, downtown Albany across the Willamette River, Millersburg and the farm roads between, with US 20 and Interstate 5. The Willamette River, the ponds and the creeks are frozen over.
- **Hills:** the real ground from the USGS, from the riverbank at about 49 m (160 feet) above sea level up to the hilltops north of town at about 196 m (640 feet).
- **Buildings:** about 32,000 real ones, in their real shapes from OpenStreetMap. Benton and Linn counties' records weren't used, so what each building is comes from OpenStreetMap: its address, its building tag and the names of shops, schools and churches. Whole streets here have no address points in OpenStreetMap, so a house-sized building among other buildings is drawn as a house. About 21,400 houses, in styles that suit their size, as in Kirkland; about 2,900 barns and 6,000 garages and sheds out on the farms; and about 300 shops and businesses.
- **Fields and forests:** mostly the valley's grass-seed fields and pasture, with hay, orchards, wetlands and woods, from the 2025 crop map, and a shack in each square mile that has forest.
- **A secret:** at Christmas, Santa sets up shop here too. Watch the sky over the river for searchlights.

### Every town

- **Weather and sky:** snow falls the whole time. The sky goes from a pink dusk to a starry night with a moon over the first 3 minutes.
- **The truck:** the one you picked, in the color you picked (dark green tandem dump truck to start), with a yellow angle plow that rolls snow off to the right, flashing amber beacons and headlights. It leaves a dark plowed strip behind it. The camera rides close behind and above it, looking down the road.

## Pixel-art look

The 3D scene is drawn at a low resolution, about 200 to 300 lines depending on the screen, and scaled up with hard pixel edges. A finishing pass outlines objects in dark ink and cuts the colors down with ordered dithering, like 16-bit console art. The HUD, the title and summary screens, the street signs and the buttons all use SkyRaider's 5×7 pixel font.

## Sound

Some sounds are recordings: the diesel engine, which revs up with speed, the truck's double-honk horn, both for the HORN button and when you bump a deer, dog or sledder, five magic chimes and a magic puff that take turns each time you plow up a present, two dogs that take turns barking, kids cheering when the horn brings them out, church bells that ring louder as you come up to a church and fade as it goes by, a cartoon bonk for knocking over mailboxes, street signs, poles, snow stakes and burn barrels, snowmobiles that grow louder as one comes near and fade as it goes, two trees crashing down that take turns (each a little faster or slower than the last), wood and glass smashing when a building caves in, a choir that leads into Santa's ho-ho-ho and sleigh when you find his HQ, a voice that greets you as you pull out to start a shift (three recordings that take turns, one each shift, played a little slow for a deeper voice), and a song that plays while you're driving a big rig, from the top each time you earn one, fading out when the rig turns back into a plow truck. The rest are made in code: the blade scraping the road, snow thumps, a crunch when a snowmobile is hit, sleigh bells for candy canes, a sparkle for golden presents, a glug for gas cans, snowballs whooshing and splatting, a kid's "wheee", a post snapping (and the trees in between when a lot go down at once), crops rustling down, a chime when signs appear, a low-fuel beep and Jingle Bells at the start and end of a shift.

## Credits

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the Open Database License.
- Hamlin and Hilton: building outlines, house styles and land-use types from the public map service of [Monroe County, NY GIS](https://www.monroecounty.gov/gis). Only the style, walls, number of stories, size, year built, fireplaces and type of property were used: no owners, addresses or values. Business names are from OpenStreetMap.
- Kirkland: building outlines from OpenStreetMap, and the present use of each parcel from the public map service of [King County GIS](https://gis-kingcounty.opendata.arcgis.com/). Only the use was taken: no owners, addresses or values.
- North Albany: building outlines, uses and business names from OpenStreetMap only.
- The ground's heights in every town from the [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program), public domain.
- Fields, forests and wetlands from the [USDA NASS Cropland Data Layer](https://www.nass.usda.gov/Research_and_Science/Cropland/SARS1a.php) 2025, public domain.
- 3D by [three.js](https://threejs.org/) r149 (MIT license), kept in the folder as `three.min.js`.
- Jingle Bells by James Lord Pierpont (1857), public domain.
- Sound recordings: truck engine revs (Epic Stock Media), truck horn double honk (ra_music), Christmas magic chimes, ding and sparkle (gfx sounds) and puff of magic treasure chest (smartsound_fx) dog barks (smartsound_fx, Epic Stock Media) happy kids cheer (gfx sounds), cartoon bonk (Epic Stock Media), snowmobile starting and speeding away (fascinatedsound), trees falling in forest (jam_fx), crash of wood and glass (Epic Stock Media), Christmas choir music intro (soundroll) and ho ho ho Santa sleigh transition (gfx sounds).

## Change log

### 2.5: Plowed: pick your truck, and more towns around Rochester

- PlowTime is now called **Plowed**, at a new address, [jgabemartin.github.io/vibegames/plowed](https://jgabemartin.github.io/vibegames/plowed/). The old address still works and leads here, and your best shifts, secrets found and settings carry over.
- A voice greets you as you pull out to start a shift: three recordings take turns, one per shift.
- A **Support me on Ko-fi** button under the score at the end of a shift, for tips. It's a plain link: nothing from Ko-fi loads until you tap it.
- Before every shift, pick your truck and then its color: a tandem or single-axle dump truck, a Ford, Chevy or Dodge pickup, a Jeep, or a '70s Dodge Power Wagon, in eight colors. Each drives differently: plow width, speed, steering, fuel and how well it pushes through drifts.
- Every truck now pushes an angle plow that rolls the snow off to the right. The big rig still gets the V-plow.
- The channel the plow cuts through a drift has solid snow walls, packed a very light blue inside, not a hollow shell.
- Shop signs no longer stand in the road or inside other buildings: a sign on posts goes beside the driveway where there's room (or not at all), and a wall sign with a building in front of it goes up on posts on the roof. Street signs at corners pick a corner clear of buildings, and reach out along their road instead of over the cross street.
- Six more towns in Monroe County, around Rochester: Brockport, Fairport, Greece, Pittsford, Spencerport and Webster, each with its real roads, buildings and house styles from the county, businesses, fields and woods, the frozen Erie Canal and Lake Ontario, and the real ground from the USGS.
- The picker now goes state, county (where a state has more than one), town, then where to start, skipping any step with only one choice. A long list of towns comes in two columns.
- Santa's HQ is packed away until next Christmas. The code stays: set `santaSeason` in `places-v2.5.js` to bring it back.
- Houses whose address point misses their outline are drawn as houses (from the county's record of what the lot is used for), not barns. Hamlin and Hilton have fewer barns and more houses.
- Fixed: a start just before an intersection could turn the truck onto the cross street as it pulled out.

### 2.0: More towns, and hills

- Pick a state, then where to start. New York has Hamlin and Hilton, Washington has Kirkland, and Oregon has North Albany.
- North Albany, Oregon: every road within 5 miles of NW North Albany Road, about 32,000 buildings from OpenStreetMap, the frozen Willamette River, and real hills from the USGS. Shifts start on NW North Albany Road, heading north. Santa's HQ is on the river.
- The state and start pickers grow to fit a longer list, and shrink their buttons a little on short phone screens.
- Fixed: in Hilton and Kirkland, buildings without an address (barns, garages, sheds, shops, schools and churches) weren't drawn.
- Traffic circles: coming up to one, the signs offer every exit, named for the road it leads to (with NORTH, SOUTH and so on where two exits are on the same road). Pick one and the truck slows down, goes round by itself and takes that exit.
- Fixed: on phones the game could start with no sound until SOUND was toggled. A tap now turns the sound on when the finger lifts, as phone browsers require, and the sound comes back after a call or switching apps.
- Hilton: every road within 5 miles of West Avenue, about 15,800 real buildings from Monroe County, and the farms and woods around the village. Shifts start on West Avenue, heading east into the village.
- Church bells fade in and out as you drive past a church.
- Test cheats on a computer (not phones or tablets): Alt+F fills the fuel tank, Alt+B turns the truck into a big rig.
- Creeks and streams in every town, frozen over: narrow ribbons of ice that wind through the fields and woods, with crops and trees kept back from their banks. They stop at the edge of a road (it goes over them on a culvert) and run on under bridges. Hamlin also gets its ponds and small lakes.
- In Hamlin, Sandy Creek and its inlets are frozen over, traced from the USGS heights, and Santa has moved his HQ to new waterfront.
- Hamlin and Hilton have their real rolling ground too, from the USGS, measured up from Lake Ontario: gentle in Hamlin (up to about 58 m above the lake), more in Hilton.
- The truck swings round intersections on a rounded curve instead of turning on the corner point.
- On phones, smaller labels packed against the top of the screen and a street sign that fades after a few seconds, for more room to see the road.
- Santa's shipping HQ in every town: Hamlin's, plus new ones in Hilton and Kirkland, each down its own North Pole Lane.
- Street signs show both routes where two share a road (NY 18/NY 259), and keep a compass word that is a street's whole name (WEST AVE, not W AVE).
- Kirkland: every road within 5 miles of Lake Park, about 126,000 real buildings, the frozen lakes and creeks, and real hills from the USGS 3D Elevation Program. The truck tips with the slope.
- Shifts start on 72nd Avenue NE at Lake Park in Kirkland, heading north.
- Each town keeps its own best shift, last starting place and secrets found. Hamlin's carry over from 1.0.
- The sky's sunset and moon follow the town you're in.
- Road signs shorten Northeast, Northwest, Southeast and Southwest to NE, NW, SE and SW.

### 1.0: First version

- Drive a plow around the real roads within 5 miles of 575 Martin Road, Hamlin NY, in a 3D chase view drawn as 16-bit pixel art.
- Start from 575 Martin Road, the Hamlin Highway Department or Hamlin Beach State Park.
- Plow into snowmen, drifts, mailboxes, snowmobiles, presents, candy canes and golden presents. Dodge deer, dogs and kids on sleds.
- Pick your way at intersections with big street-sign buttons.
- An air horn that brings kids running out to cheer and throw snowballs.
- Presents you hit land in the empty dump box and fill it up.
- Hit 10 in a row to earn the big rig, with exhaust stacks and a plow 50% bigger, and drive off the road anywhere on the map to wreck anything, for no points and twice the fuel. It ends 3 seconds after you're back on a road.
- About 8,500 real buildings in their real shapes, with a dozen house styles, barns and garages, and shops with signs and lit windows.
- The real farm fields, forests and marshes, from the USDA's 2025 satellite crop map, with brush, the odd footpath and a shack with a smoking burn barrel in each square mile.
- A second opening page inviting you to find Santa's shipping HQ and the huts in the woods, with what you've found so far.
- One-way roads, including both sides of the divided Lake Ontario State Parkway, are only driven the right way.
- N, E, S and W on the minimap, and a map of your route at the end of the shift.
- Fuel gauge and gas cans, combo multiplier, fresh-road bonus, ranks and a saved best shift.
- Dusk into night, with Christmas lights on most houses.
- Plays on phones in landscape and installs as a home-screen app that works offline.

## Files

- `index.html`: the page. It loads the chosen town's data, then the sounds, then the game, and unpacks the hills first where a town has them. Add `?place=kirkland` (or `?place=hamlin`, `?place=hilton` or `?place=northalbany`) to the address to open a town directly.
- `places-v2.5.js`: the states, counties and towns: each town's data files, title line, picker line, ranks, starting places, and where Santa's HQ stands, with `santaSeason` to bring the HQ out at Christmas.
- `style-v2.5.css`: layout for the full-window view, the buttons and the intersection signs.
- `game-v2.5.js`: the game: road network, hills, driving, scenery, targets, HUD and screens.
- `sfx-v2.5.js`: the sounds and music, made with Web Audio.
- `engine-loop-v2.5.js`, `horn-v2.5.js`, `gifts-v2.5.js`, `barks-v2.5.js`, `cheers-v2.5.js`, `bonks-v2.5.js`, `sled-loop-v2.5.js`, `trees-v2.5.js`, `wrecks-v2.5.js`, `santa-v2.5.js`, `church-v2.5.js`, `voices-v2.5.js` (the shift-start voices, from `sounds/New Recording 39-41.m4a`), `rig-music-v2.5.js` (the big rig song, from `sounds/bb.m4a`): the recorded sounds, trimmed from the MP3s in `sounds/` and embedded so they play from disk. Made by `tools/embed-sound.py`: don't edit them by hand.
- `sounds/`: the original recordings, and a list of the names to use for new ones.
- `places/<town>/`: each town's data, generated by the tools below. Don't edit them by hand.
  - `map.js`: roads, houses, landmarks, woods, lakes and ponds, and creeks and streams.
  - `buildings.js`: the buildings (shapes, styles and signs).
  - `land.js`: the fields, forests, wetlands and parks, on a grid of 20 m squares.
  - `terrain.js`: the ground's height every 20 m, gzipped. On a browser too old to unzip it (iPhones before iOS 16.4) the town plays on flat ground.
- `three.min.js`: three.js r149, the 3D library. It has no version suffix: leave it as is on a version bump.
- `tools/places/<town>.json`: each town's settings for the tools: its center point, radius and which data to fetch.
- `tools/build-map.py`: downloads the OpenStreetMap data and rebuilds a town's map: `python tools/build-map.py tools/places/<town>.json <cache-folder> places/<town>/map.js`.
- `tools/build-buildings.py`: downloads the building data and rebuilds the buildings, from the county named in the town's settings (`"monroe"` or `"king"`), or from OpenStreetMap alone with `"osm"`. Run it after the map: `python tools/build-buildings.py tools/places/<town>.json <cache-folder> places/<town>/map.js places/<town>/buildings.js`.
- `tools/build-land.py`: downloads the USDA crop map and rebuilds the land: `python tools/build-land.py <cache-folder> places/<town>/map.js places/<town>/land.js [crop-map-year]`.
- `tools/build-terrain.py`: downloads the USGS heights and rebuilds the hills, with level beds for the roads. With `"bench_pois": true` in the town's settings it also levels the ground under each landmark. Where a town has Lake Ontario along its edge, every height is measured from the lake's surface, so the lake meets its shore. With `"dem_water": [[x0, y0, x1, y1]]` it also finds open water the map doesn't outline inside each box (water is flat at the lake's level in the USGS heights), and writes its outlines for the game to draw as ice. Run it after the map: `python tools/build-terrain.py tools/places/<town>.json <cache-folder> places/<town>/map.js places/<town>/terrain.js`.
- `tools/embed-sound.py`: turns an MP3 into one of the embedded sound files, keeping only the stretch you give it: `python tools/embed-sound.py sounds/<file>.mp3 <name>-v2.5.js <NAME_MP3> <start-seconds> <end-seconds>`. With `--list` it puts several in one file, as `gifts-v2.5.js`, `trees-v2.5.js` and the other sets do: `python tools/embed-sound.py --list <name>-v2.5.js <NAME_MP3S> sounds/<file1>.mp3@<start>-<end> sounds/<file2>.mp3 ...`.
- `../plowed/`: the fixed address for the home-screen app (`index.html`, `manifest.webmanifest` and icons). `../sw.js` keeps it working offline.
- `../plowtime/`: the game's old address, from when it was called PlowTime. It leads to `../plowed/`, so old links and home-screen apps keep working, and never needs changing.

To add a town: write its `tools/places/<town>.json`, run the tools into `places/<town>/`, and add it (and its state, if new) to `places-v2.5.js`.

To move to a new version:

1. Rename the folder and the `-v2.5` files (the files in `places/` have no version suffix).
2. Update `VERSION` in `game-v2.5.js`.
3. In `index.html`, update the `<title>`, the hidden `<h1>` and the script and style links, including the list the loader goes through.
4. Point `../plowed/index.html` at the new folder.
5. In `../sw.js`, update `PT`, the file names and `PT_CACHE`.
