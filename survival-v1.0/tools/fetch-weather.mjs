// Saves past weather windows for offline play and tests.
// Usage: node fetch-weather.mjs <rainier|stevens|adirondacks|whiteface> <out.js or - to only look> <YYYY-MM-DD> [more start dates]
import fs from "node:fs";
import vm from "node:vm";
const here = new URL(".", import.meta.url);
const ctx = vm.createContext({ fetch, console, setTimeout, AbortSignal });
const [place, out, ...dates] = process.argv.slice(2);
for (const f of ["location-rainier", "location-stevens", "location-adirondacks", "location-whiteface", "weather-saved", "weather-saved-stevens", "weather-saved-adirondacks", "weather-saved-whiteface", "locations", "weather"].map((x) => x + "-v1.0.js").filter((x) => fs.existsSync(new URL("../" + x, here)))) vm.runInContext(fs.readFileSync(new URL("../" + f, here), "utf8"), ctx);
const wins = await Promise.all(dates.map((d) => vm.runInContext(`Weather.fetchWindow(LOCATIONS["${place}"], "${d}")`, ctx)));
for (const w of wins) console.log(w.start, "T", Math.min(...w.temp), Math.max(...w.temp), "gust", Math.max(...w.gust), "mm", w.precip.reduce((a, b) => a + b, 0).toFixed(1), "vis", Math.min(...w.vis), "challenge", vm.runInContext("Weather.challenge", ctx)(w).toFixed(0));
if (out !== "-") fs.writeFileSync(out, `// Real past weather saved for offline play. Data: Open-Meteo.com (CC BY 4.0). Made by tools/fetch-weather.mjs\nconst ${place === "rainier" ? "WEATHER_SAVED" : "WEATHER_SAVED_" + place.toUpperCase()} = ${JSON.stringify(wins).replace(/\{"start"/g, '\n{"start"')};\n`);
