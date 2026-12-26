"""Embed a sound recording in a .js file, so the game can play it when opened straight from disk (file://).

Usage:
    python embed-sound.py <in.mp3> <out.js> <NAME> [start-seconds end-seconds]
    python embed-sound.py --list <out.js> <NAME> <in1.mp3>[@start-end] <in2.mp3>[@start-end] ...

Writes `const NAME = "<base64>";`, or with --list an array of them. With start and end, keeps only the MP3
frames between them (cut on frame boundaries, no re-encoding), which keeps the download small.
"""
import base64, os, sys

BITRATES = {  # MPEG-1 Layer III, kbps
    1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],   # MPEG-2 and 2.5
}
RATES = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def frames(d):
    """(offset, length, seconds) of each MPEG audio frame, after any ID3 tag."""
    i = 0
    if d[:3] == b"ID3":
        i = 10 + ((d[6] & 127) << 21 | (d[7] & 127) << 14 | (d[8] & 127) << 7 | (d[9] & 127))
    out = []
    while i + 4 <= len(d):
        if d[i] != 0xFF or (d[i + 1] & 0xE0) != 0xE0:
            i += 1
            continue
        ver, layer, bri, sri, pad = (d[i + 1] >> 3) & 3, (d[i + 1] >> 1) & 3, d[i + 2] >> 4, (d[i + 2] >> 2) & 3, (d[i + 2] >> 1) & 1
        if layer != 1 or ver == 1 or bri in (0, 15) or sri == 3:   # Layer III only
            i += 1
            continue
        rate = RATES[ver][sri]
        kbps = BITRATES[1 if ver == 3 else 2][bri]
        samples = 1152 if ver == 3 else 576
        n = samples // 8 * kbps * 1000 // rate + pad
        out.append((i, n, samples / rate))
        i += n
    return out


def cut(src, a=None, b=None):
    d = open(src, "rb").read()
    if a is None:
        return d
    t, keep = 0.0, bytearray()
    for o, n, dur in frames(d):
        if a <= t < b:
            keep += d[o:o + n]
        t += dur
    return bytes(keep)


def main():
    if sys.argv[1] == "--list":
        # --list <out.js> <NAME> <in1.mp3>[@start-end] <in2.mp3>[@start-end] ...: an array of sounds
        out, name, rest = sys.argv[2], sys.argv[3], sys.argv[4:]
        parts, names = [], []
        for arg in rest:
            src, _, span = arg.rpartition("@") if "@" in arg else (arg, "", "")
            a, b = (float(v) for v in span.split("-")) if span else (None, None)
            parts.append(cut(src, a, b))
            names.append(os.path.basename(src))
        with open(out, "w", encoding="utf-8", newline="\n") as f:
            f.write("// " + ", ".join(names) +
                    "\n// embedded as base64 so they load when index.html is opened straight from disk (file://)\n")
            f.write(f"const {name} = [\n" + "".join(f'  "{base64.b64encode(p).decode("ascii")}",\n' for p in parts) + "];\n")
        print(f"wrote {out}: {len(parts)} sounds, {os.path.getsize(out)} bytes of js")
        return
    src, out, name = sys.argv[1:4]
    d = cut(src, float(sys.argv[4]), float(sys.argv[5])) if len(sys.argv) > 5 else cut(src)
    b64 = base64.b64encode(d).decode("ascii")
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(f"// {os.path.basename(src)} embedded as base64 so it loads when index.html is opened straight from disk (file://)\n")
        f.write(f'const {name} = "{b64}";\n')
    print(f"wrote {out}: {len(d)} bytes of audio, {os.path.getsize(out)} bytes of js")


if __name__ == "__main__":
    main()
