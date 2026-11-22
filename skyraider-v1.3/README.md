# SkyRaider v1.3

A World War I bombing sortie with 16-bit-style pixel art. Fly a biplane up the screen over farmland, the front-line trenches and army camps, and drop bombs on military targets. Where a bomb lands depends on where you are, when you let go, how fast you're flying and which way the wind is blowing. You have 90 seconds and 2 planes per sortie.

## How to play

You don't need to install anything. The game is plain HTML, CSS and JavaScript, and it runs in any modern browser.

1. Download [vibegames-main.zip](https://github.com/jgabemartin/vibegames/archive/refs/heads/main.zip), or click the green **Code** button on the repo page, then **Download ZIP**.
2. Unzip it.
3. Open the `skyraider-v1.3` folder and double-click `index.html`.

The game opens on a title screen. Press Enter to see your mission orders, and a march starts playing. Press Enter again to accept the mission and take off.

### Controls

| Key | Action |
|---|---|
| Left / Right (or A / D) | Steer |
| Up / Down (or W / S) | Fly forward up the screen, or drop back |
| Enter | See your mission, then accept it and take off (or fly the next level, or again) |
| Space | Drop a bomb (or fly again) |
| P | Pause (the game also pauses when the window loses focus) |
| M | Sound on or off (remembered) |

## Rules

### The sortie

- Each sortie lasts 90 seconds. The map is new every sortie, in four parts:
  1. **Farmland:** fields, villages, a river with a bridge, and supply depots. An air-raid siren wails as you fly over each village.
  2. **The front:** two sets of facing trench lines, four zig-zag lines in all, with barbed wire, shell-cratered no man's land between each pair, and artillery behind them.
  3. **Army camps:** two fenced camps full of tents, trucks, guns and ammo dumps. An alarm sounds as each camp comes into view.
  4. **The final target:** a large fenced complex that's different on each level. See below.
- You get 2 planes. The sortie ends when time runs out or both planes are shot down.

### Levels

There are three levels, flown in order. The level number shows at the top of the screen, and its name flashes up as you take off.

| Level | Name | What's different |
|---|---|---|
| 1 | Daylight raid | The standard sortie, ending at a blimp depot. |
| 2 | Dusk raid | Ends at a munitions factory. Evening light. Buildings stay dark, but trucks show headlights, AA guns sweep searchlights toward you, and gun flashes, flak, fires and explosions light up the gloom. Your plane shows small red and green wingtip lights. The bombsight turns bright yellow. Flak fires about 15% faster. |
| 3 | Winter raid | Ends at a scientific research station. Snow covers the map, the river is frozen and snow falls, drifting with the wind. The bombsight turns dark so it shows against the snow. Flak fires about 25% faster and the wind blows up to a third harder, so bombs drift further. |

- Survive to the end of a sortie to move on to the next level. Press Enter (or Space) on the summary screen to fly it.
- If both planes are shot down, you fly the same level again.
- Finish level 3 and the campaign is won. You can then start again from level 1.
- Each level is scored on its own, with its own rank. Your best score is the best single sortie on any level.

### The final target

Each level ends at a big target, guarded by two AA guns at its gate. An alarm sounds and **TARGET AHEAD!** flashes as it comes into view. It's made of several large structures, each with its own explosion:

| Level | Final target | Structures | How it blows up |
|---|---|---|---|
| 1 | Blimp depot | **Primary: a zeppelin shed.** Also four airships in three sizes moored to masts around a landing circle, two hydrogen gas tanks piped to a gasworks, two racks of gas cylinders and two fuel tanker trucks, with crates and a windsock | Hydrogen: a blinding flash and a huge fireball that billows upward, raining burning fabric, with a recorded deep rumble. Gas tanks and cylinders set off their neighbors |
| 2 | Munitions factory | **Primary: a shell foundry.** Also five smoking smokestacks, two sawtooth-roofed factory halls, four stacks of shells, a train of three boxcars behind a locomotive on the rail line, and three cordite tanks, with a siding, a gantry crane, a coal heap and crates. The locomotive puffs smoke and shows a headlamp at dusk | Munitions: a recorded dynamite blast, and debris, some of it burning, is thrown high into the air and falls back across the yard. Shells cook off after the blast, and shell stacks, wagons and cordite tanks set off their neighbors |
| 3 | Research station | **Primary: a tesla tower** inside a hazard ring, cabled to two radio masts, two sparking transformers and a capacitor bank. Also two observatory domes, three bubbling chemical vats (green and purple) piped to a distillation column, a rack of gas cylinders and two laboratories | Blasts in cyan, magenta and green, with colored flashes, electric bolts crackling outward and one of three recorded electrical explosions, picked at random. The masts blink red |

- Each final target has a **primary target**, marked with flashing red and yellow corner brackets and a blinking **PRIMARY** label. It's animated:

  | Primary target | Before it's hit | After the first hit |
  |---|---|---|
  | Zeppelin shed | Warning beacons flash in turn at each end of its roof | The roof is torn off, showing a zeppelin inside. Hydrogen vents from it and fire flickers along its hull |
  | Shell foundry | Firelight pulses through its roof vents, which throw sparks | The roof is blown off, showing a bubbling crucible of molten metal and racks of finished shells |
  | Tesla tower | A charge ring pulses around its top, and electric bolts crackle off it | Its copper windings are smashed and its core is bared, throbbing white and throwing longer, wilder bolts |

- **The primary target takes 3 bomb hits**. The first blows it open as above, the second leaves it battered, with holes blown through and embers glowing, and the third destroys it in a full explosion.
- **Every other structure takes 2 hits.** The first scorches and cracks it, and the second destroys it.
- Everything smokes and burns harder after each hit. Each hit shows **HIT 1/2** (or **PRIMARY HIT! 1/3**, **2/3**). Destroying the primary target sets off an extra-big explosion and shows **PRIMARY TARGET DESTROYED!**
- Destroy every structure for a **+1000** bonus and a final, even bigger explosion.
- The end-of-sortie summary shows how many of the target's structures you destroyed, or **DESTROYED** if you got them all. A second line shows whether you destroyed the primary target, how many times you hit it, or that you missed it.

### Dropping bombs

- Bombs fall straight down from the plane, but they keep most of the plane's forward speed. **Drop before the target reaches you.** The bomb lands close to where the plane is when it hits the ground, slightly behind.
- Every bomb takes 1.4 seconds to land.
- If you're flying forward when you let go, the bomb carries further ahead. If you're dropping back, it lands shorter.
- The **bombsight**, a set of corner marks on the ground ahead of the plane, shows roughly where a bomb dropped right now would land in still air. It moves as you speed up, drop back and steer, but it **ignores the wind**, so aim upwind of the target to allow for drift. It dims while you're out of bombs.
- The falling bomb's shadow shows where it's heading. Bomb and shadow meet where it lands.
- You carry **5 bombs** at a time and can drop them as fast as you can press Space.
- **3 seconds** after your last drop, you're back to a full load of 5. If you still have bombs left, you can keep dropping, but each drop starts the 3 seconds again. If you're out, you have to wait. There's no limit on reloads.
- **Over the final target the reload speeds up to 1.2 seconds**, and the **BOMBS** label turns gold, so you can keep the bombs coming.
- The **BOMBS** box in the bottom-right corner shows how many bombs you have left, and a bar fills up as the reload counts down. The label turns red when you're out.
- If you're steering when you let go, the bomb keeps half of your sideways speed.

### Wind

- The wind blows left or right. Its strength shifts during the sortie. The **WIND** box shows the direction and strength, and chimney smoke and camp flags lean with it.
- Bombs drift with the wind as they fall.
- The wind also pushes your plane and the blimps a little.
- You can turn the wind off on the mission orders before you take off: press Left or Right to switch **WIND** between ON and OFF. With it off the air stays still all sortie and bombs don't drift. The setting is remembered.

### Flying forward and back

- Up flies the plane forward, up the screen, almost to the top. Down drops it back toward the bottom. This works for the whole sortie on every level.
- The plane tips its nose down as it speeds forward and up as it drops back, and the engine revs up when you push forward.
- Flying forward gets you to targets sooner and gives you more time to bomb them, but shows you less of what's coming. Dropping back gives you more warning of flak and blimps.

### Targets

| Target | Points |
|---|---|
| Trench section | 25 |
| Truck (some drive along the roads) | 50 |
| Tent | 75 |
| Artillery gun | 100 |
| Anti-aircraft gun (stops its fire) | 125 |
| Ammo dump (sets off a big secondary explosion that can take out nearby targets too) | 150 |
| Bridge | 200 |
| Blimp winch (brings its blimp down) | 250 |
| **Village house or church** | **-100** |

Final-target structures, scored when the last hit destroys them:

| Structure | Points |
|---|---|
| Gas cylinder rack, fuel tanker | 100 |
| Stack of shells, boxcar | 120 |
| Smokestack, cordite tank, chemical vat, distillation column | 150 |
| Small airship, hydrogen gas tank, gasworks, locomotive, radio mast, transformer, capacitor bank, laboratory | 200 |
| Medium airship | 250 |
| Large airship, factory hall, observatory dome | 300 |
| Primary target: zeppelin shed, shell foundry or tesla tower | 800 |
| Every structure in the final target | +1000 bonus |

- Each plane still flying at the end of the 90 seconds is worth **+200**.
- Your best score is saved in your browser.

At the end of each sortie you're awarded a rank for your score, to a looping marching-band fanfare:

| Score | Rank |
|---|---|
| Up to 500 | Meritorious Airman |
| 501 to 1000 | Courageous Captain |
| 1001 to 2000 | Squadron Leader |
| 2001 to 3000 | Wing Commander |
| 3001 or more | Supreme Air Marshal |

### Blimps, AA guns and flak

- Barrage blimps float above the map, moored by cables to winches on the ground. They drift with the wind.
- Anti-aircraft guns sit in sandbagged rings on the ground: a couple in the farmland, more at the front and in the camps. Their barrels swing to follow you. They fire while you're coming toward them, and keep firing for a little while after you've passed.
- Blimp gunners and AA guns fire flak shells. You can see each shell fly toward you, with a smoke trail and a glowing fuse, and it bursts where it stops. Ground shells grow as they climb. Steer away from where a shell is heading.
- A flak burst damages your plane. Each plane survives **1 hit**, and a second hit brings it down.
- Flying into a blimp costs a plane straight away. You fly above the mooring cables, so they're safe.
- Bomb a blimp's winch to bring it down in flames. Bomb an AA gun to silence it.
- There are more blimps, and they fire faster, the further you get.

### Damage and losing a plane

- The two pips next to the plane icons at the top show your plane's condition: green when it's undamaged, and one red pip after a hit.
- A damaged plane pours black smoke with sparks of fire, as a reminder that the next hit is fatal.
- A hit makes the plane blink for a second, while it can't be hit again.
- When a plane goes down, it spins and crashes. The next one flies in from the bottom of the screen and blinks for a couple of seconds, while it can't be hit. The clock keeps running.

### Tips

- Keep steady for a moment before you drop, so the bomb doesn't fly off sideways.
- Quick drops make a stick of bombs along your path, good for a row of tents or a line of trucks. Fly forward while you drop to spread them out. Once all 5 are gone you have 3 seconds with no bombs, so don't waste them.
- A moving truck needs a lead: drop ahead of where it's going.
- Ammo dumps sit among other targets, so one good hit can score several times over.

## Change log

### 1.3: Three levels with a big final target each

- Three levels, flown in order: the daylight raid, a dusk raid with headlights, searchlights and glowing gunfire, and a winter raid over snow with falling snowflakes. Survive a sortie to move on. Each level has faster flak, and winter has stronger wind.
- Each level ends at its own final target, after two army camps: a blimp depot with hydrogen explosions, a munitions factory that throws debris into the air, and a research station that blows up in colored flashes and electric bolts. The biggest structures take several hits, and destroying the whole target earns a +1000 bonus.
- At dusk the bombsight turns bright yellow, and in winter it turns dark so it shows against the snow.
- Wind can be switched off on the mission orders.
- Each final target has a flashing, animated primary target: a zeppelin shed, a shell foundry or a tesla tower. The first hit blows it open to show what's inside. The summary shows whether you destroyed the primary target.
- A final target's primary takes 3 hits and its other structures take 2. Each shows more damage after every hit and explodes fully on the last one.
- Bombs reload in 1.2 seconds instead of 3 while the final target is on screen, and the BOMBS label turns gold.
- Final-target explosions have their own recorded sounds: a deep rumble at the blimp depot, dynamite at the munitions factory, and one of three electrical blasts, picked at random, at the research station.
- Around the final target, anti-aircraft fire sounds like heavy artillery.
- A marching-band fanfare fades in under the score and rank at the end of each sortie, loops, and fades out as you take off again.
- The final targets are bigger and more detailed: airships in three sizes, a gasworks, cylinders and tankers at the depot; more smokestacks, a train on a rail line and cordite tanks at the factory; transformers, a capacitor bank, bubbling chemical vats and a still at the research station.
- The plane can fly much further forward, almost to the top of the screen. AA guns now keep firing for a little while after you pass them.

### 1.2: Forward and back flying, mission orders and bigger blasts

- No more altitude. Up and Down now fly the plane forward and back on the screen. A bomb's forward speed comes partly from yours, and every bomb takes the same time to fall. The altitude gauge and score multiplier are gone.
- Bomb loads go up from 3 to 5, shown in a BOMBS box in the bottom-right corner.
- Blimp mooring cables are no longer a hazard.
- A new title screen. Press Enter to see your mission orders on a "TOP SECRET" sheet, then Enter again to accept the mission.
- A march starts with the mission orders and fades out as you take off.
- A rank at the end of each sortie, from Meritorious Airman up to Supreme Air Marshal, based on your score.
- Bigger bomb blasts, with a shock wave ring, more flying debris and a larger crater. Each crater keeps burning and smoking for several seconds afterwards.
- Sorties last 90 seconds instead of 60. The front is twice as deep, with a second pair of trench lines and its own no man's land and artillery. The camp area is longer too, with a fourth camp, and there are more blimps, AA guns and trucks along the way.
- A run is now called a sortie, on screen and in this README.

### 1.1: Bomb loads, plane damage, alarms and more recorded sounds

- Bombs come in loads of 3 that drop as fast as you press Space. The load refills 3 seconds after the last drop, shown in a BOMB box by the altitude gauge.
- A plane survives one flak hit and goes down on the second, with a damage meter and a smoke trail once it's hit.
- An alarm and a flashing "ENEMY BASE AHEAD!" warning as each army camp comes into view.
- An air-raid siren starts as you near each village and fades out once it's behind you.
- Down climbs and Up dives, like pulling back and pushing forward on a flight stick.
- Recorded engine sound: skips the clip's first 2 seconds of start-up and loops the rest, revving up as you climb.
- Each flak shot, from a blimp or an AA gun, plays one of two recorded gunshots picked at random.

### 1.0: First release

- Biplane bombing sortie over farmland, the front and army camps, with a new map every sortie.
- Bombs keep the plane's forward speed and drift with the wind. Altitude sets the fall time and a score multiplier of up to x2.
- A bombsight shows where a bomb would land in still air.
- Targets: trenches, trucks (some moving), tents, guns, ammo dumps with chain explosions, the bridge and blimp winches. Houses cost points.
- Barrage blimps with mooring cables and flak gunners, and anti-aircraft guns that track the plane. Flak shells are shown flying to their burst.
- 60-second sorties with 2 planes, a plane bonus, a sortie summary and a saved best score.
- Pixel art, a bitmap font, clouds, smoke and fire. The plane banks as it steers, lowering one wing and showing the side of the body, and tips its nose up to climb or down to dive.
- Recorded sounds for the falling-bomb whistle, timed to each fall, and the explosions: three blasts picked at random, at a slightly different pitch each time. Other sound effects are made in code: flak, scoring chimes, bugle calls.

## Files

- `index.html`: page layout
- `game-v1.3.js`: map generation, flying, bombs and the bombsight, blimps, AA guns and flak, scoring, screens and drawing
- `sprites-v1.3.js`: the color palette, pixel-art sprites and the bitmap font
- `sfx-v1.3.js`: sound effects, made with the Web Audio API. Plays the recorded clips below, or coded stand-ins until they're ready. Also plays the title music
- `title-music.mp3`: the march on the title card. It's too long to embed, so it plays from the file through an `<audio>` element, which works from disk
- `engine.mp3`, `bomb-whistle.mp3`, `explosion-1.mp3`, `explosion-2.mp3`, `explosion-3.mp3`, `flak-fire-1.mp3`, `flak-fire-2.mp3`, `base-alarm.mp3`, `siren.mp3`, `electric-blast.mp3`, `electric-blast-2.mp3`, `electric-blast-3.mp3`, `hydrogen-blast.mp3`, `artillery.mp3`, `dynamite.mp3`, `fanfare.mp3`: the recorded sounds
- `engine-v1.3.js`, `bomb-whistle-v1.3.js`, `explosion-1-v1.3.js`, `explosion-2-v1.3.js`, `explosion-3-v1.3.js`, `flak-fire-1-v1.3.js`, `flak-fire-2-v1.3.js`, `base-alarm-v1.3.js`, `siren-v1.3.js`, `electric-blast-v1.3.js`, `electric-blast-2-v1.3.js`, `electric-blast-3-v1.3.js`, `hydrogen-blast-v1.3.js`, `artillery-v1.3.js`, `dynamite-v1.3.js`, `fanfare-v1.3.js`: the same sounds embedded as base64, so they play when `index.html` is opened straight from disk
- `style-v1.3.css`: page styling

The folder and the `-v1.3` file names include the version number. For a new version:

- Rename the folder and those files.
- Update `VERSION` at the top of the game file.
- Regenerate the embedded sound files from the mp3s.
- Update the `<title>`, heading and script/style links in `index.html`.
- Update the folder name under "How to play" above.
- Add a change log entry.
- Update the link in the main README.

### Test flags

Adding these to the end of the `index.html` address helps with testing. Players don't need them.

- `?autostart`: skip the title screen.
- `?demo`: the plane flies and bombs on its own, and can't be shot down.
- `&t=30`: start 30 seconds into the sortie.
- `&seed=7`: use the same map every time.
- `&hp=1`: each plane starts with only 1 hit left, to see the damage smoke.
- `&level=2`: start on level 2 (dusk) or 3 (winter).
- `&sim=5`: play 5 seconds instantly before the first frame, and put the sortie's stats in the page title. Used for screenshots in a headless browser.

For example: `index.html?demo&seed=7&t=30&sim=4`.
