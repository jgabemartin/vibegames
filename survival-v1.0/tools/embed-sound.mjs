// Packs a recording from sounds/ into a script, so it also plays when the game is opened straight from disk.
// Usage: node tools/embed-sound.mjs sounds/some-file.mp3 fire-loop-v1.0.js FIRE_MP3 "what it is"
import fs from "node:fs";
const [from, to, name, what] = process.argv.slice(2);
let d = fs.readFileSync(from);
if (d.subarray(0, 3).toString("latin1") === "ID3") d = d.subarray(10 + ((d[6] << 21) | (d[7] << 14) | (d[8] << 7) | d[9])); // drop the title and artwork tags
fs.writeFileSync(to, `// Survival!: ${what}. Made by tools/embed-sound.mjs from ${from}\nconst ${name} = "${d.toString("base64")}";\n`);
console.log(to, Math.round(fs.statSync(to).size / 1024) + " KB");
