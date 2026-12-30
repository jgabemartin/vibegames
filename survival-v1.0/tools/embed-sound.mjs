// Packs a recording from sounds/ into a script, so it also plays when the game is opened straight from disk.
// Usage: node tools/embed-sound.mjs sounds/some-file.mp3 fire-loop-v1.0.js FIRE_MP3 "what it is" [seconds]
// With seconds, only the start of the recording is kept.
import fs from "node:fs";
const [from, to, name, what, secs] = process.argv.slice(2);
let d = fs.readFileSync(from);
if (d.subarray(0, 3).toString("latin1") === "ID3") d = d.subarray(10 + ((d[6] << 21) | (d[7] << 14) | (d[8] << 7) | d[9])); // drop the title and artwork tags
if (secs) { // cut between MP3 frames (MPEG-1 Layer III), leaving out the first, which only describes the full length
  const RATE = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], HZ = [44100, 48000, 32000]; let at = 0, first = 0, t = 0;
  while (at + 4 < d.length && t < +secs) { if (d[at] !== 0xff || (d[at + 1] & 0xfe) !== 0xfa) throw new Error("Not the kind of MP3 this can cut"); const hz = HZ[(d[at + 2] >> 2) & 3], n = Math.floor((144000 * RATE[d[at + 2] >> 4]) / hz) + ((d[at + 2] >> 1) & 1); at += n; if (!first) first = n; else t += 1152 / hz; }
  d = d.subarray(first, at);
}
fs.writeFileSync(to, `// Survival!: ${what}. Made by tools/embed-sound.mjs from ${from}\nconst ${name} = "${d.toString("base64")}";\n`);
console.log(to, Math.round(fs.statSync(to).size / 1024) + " KB");
