"""Build a PlowTime place's land file (places/<id>/land.js): where the real fields, forests and wetlands are.

Usage:
    python build-land.py <cache-dir> <map.js> <output.js> [year]

Downloads into <cache-dir> (skipped if the file is already there) the USDA NASS Cropland Data Layer for
the map's area: a satellite-made map of what grew on every 10 m of US farmland that year. It is public
domain and free to redistribute. The request carries only the map's corners. year defaults to 2025.

The output is a grid of 20 m squares over the map, each one forest, wetland, open ground or one of the
game's crops, smoothed so the edges aren't blocky, with the crop rows of each field running along its
long side.
"""
import json, math, os, re, struct, sys, time, urllib.request, zlib
from collections import Counter, deque

CDL = "https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLFile"
UA = {"User-Agent": "vibegames-map-builder/1.0"}
GRID = 20.0      # m: one square of the output
MARGIN = 450.0   # m past the map's radius, for the scenery at the edge

# what each Cropland Data Layer class becomes in the game (anything not listed is open ground)
GROUPS = {
    "forest": [141, 142, 143, 190, 70, 63],
    "wetland": [195],
    "corn": [1, 12, 13, 225, 226, 228, 237, 241],
    "soybeans": [5, 26, 42, 53, 254, 239, 240],
    "wheat": [4, 21, 22, 23, 24, 25, 27, 28, 29, 205, 236, 238],
    "hay": [36, 37, 58, 59, 224],
    "cabbage": [43, 44, 47, 49, 206, 214, 219, 227, 243, 244, 245, 246, 247],
    "pumpkins": [209, 213, 222, 229, 249],
    "apples": [66, 67, 68, 71, 77, 210, 218, 220, 223],
    "grapes": [69, 221, 242],
    # "developed, open space": in a town, the parks, greenbelts and big wooded lots between the streets
    "parkland": [121],
}
# new types go on the end, so an older land file's letters keep their meaning
TYPES = ["", "open", "forest", "wetland", "corn", "soybeans", "wheat", "hay", "cabbage", "pumpkins", "apples", "grapes", "parkland"]
CLASS_TYPE = {c: TYPES.index(g) for g, cs in GROUPS.items() for c in cs}
FIELD = set(range(4, TYPES.index("parkland")))   # the types with crop rows


# ---- Albers equal-area conic on GRS 80, as the CDL uses it (EPSG:5070) ----
A, F = 6378137.0, 1 / 298.257223563
E2 = 2 * F - F * F
E = math.sqrt(E2)


def _q(phi):
    s = math.sin(phi)
    return (1 - E2) * (s / (1 - E2 * s * s) - math.log((1 - E * s) / (1 + E * s)) / (2 * E))


def _m(phi):
    s = math.sin(phi)
    return math.cos(phi) / math.sqrt(1 - E2 * s * s)


P1, P2, P0, L0 = (math.radians(v) for v in (29.5, 45.5, 23.0, -96.0))
N = (_m(P1) ** 2 - _m(P2) ** 2) / (_q(P2) - _q(P1))
C = _m(P1) ** 2 + N * _q(P1)
RHO0 = A * math.sqrt(C - N * _q(P0)) / N


def albers(lat, lon):
    rho = A * math.sqrt(C - N * _q(math.radians(lat))) / N
    th = N * (math.radians(lon) - L0)
    return rho * math.sin(th), RHO0 - rho * math.cos(th)


# ---- a small GeoTIFF reader: 8-bit, one band, strips or tiles, none / LZW / deflate ----
def lzw(data):
    out, table = bytearray(), None
    bits, nbits, width, prev, pos = 0, 0, 9, None, 0
    for byte in data:
        bits = (bits << 8) | byte
        nbits += 8
        while nbits >= width:
            nbits -= width
            code = (bits >> nbits) & ((1 << width) - 1)
            if code == 256:
                table = [bytes([i]) for i in range(256)] + [b"", b""]
                width, prev = 9, None
                continue
            if code == 257:
                return bytes(out)
            if prev is None:
                entry = table[code]
            else:
                entry = table[code] if code < len(table) else prev + prev[:1]
                table.append(prev + entry[:1])
            out += entry
            prev = entry
            if len(table) + 1 >= (1 << width) and width < 12:
                width += 1
        bits &= (1 << nbits) - 1
    return bytes(out)


def read_tiff(path):
    d = open(path, "rb").read()
    bo = {b"II": "<", b"MM": ">"}[d[:2]]
    off = struct.unpack(bo + "I", d[4:8])[0]
    n = struct.unpack(bo + "H", d[off:off + 2])[0]
    size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 11: 4, 12: 8, 16: 8}
    fmt = {1: "B", 2: "c", 3: "H", 4: "I", 5: "II", 7: "B", 11: "f", 12: "d", 16: "Q"}
    tags = {}
    for k in range(n):
        e = off + 2 + k * 12
        tag, typ, cnt = struct.unpack(bo + "HHI", d[e:e + 8])
        nb = size[typ] * cnt
        at = e + 8 if nb <= 4 else struct.unpack(bo + "I", d[e + 8:e + 12])[0]
        vals = struct.unpack(bo + fmt[typ] * cnt, d[at:at + nb]) if typ != 2 else d[at:at + nb]
        tags[tag] = vals
    w, h = tags[256][0], tags[257][0]
    if tags.get(258, (8,))[0] != 8 or tags.get(277, (1,))[0] != 1:
        sys.exit("expected an 8-bit, one-band GeoTIFF")
    comp, pred = tags.get(259, (1,))[0], tags.get(317, (1,))[0]

    def unpack(b):
        if comp == 1:
            return b
        if comp == 5:
            return lzw(b)
        if comp in (8, 32946):
            return zlib.decompress(b)
        sys.exit(f"TIFF compression {comp} isn't supported")

    def undiff(b, rw):
        if pred != 2:
            return b
        b = bytearray(b)
        for r in range(len(b) // rw):
            o = r * rw
            for i in range(o + 1, o + rw):
                b[i] = (b[i] + b[i - 1]) & 255
        return bytes(b)

    px = bytearray(w * h)
    if 322 in tags:   # tiles
        tw, th = tags[322][0], tags[323][0]
        across = (w + tw - 1) // tw
        for t, (o, c) in enumerate(zip(tags[324], tags[325])):
            tile = undiff(unpack(d[o:o + c]), tw)
            ty, tx = divmod(t, across)
            for r in range(th):
                y = ty * th + r
                if y >= h:
                    break
                x0 = tx * tw
                cw = min(tw, w - x0)
                px[y * w + x0:y * w + x0 + cw] = tile[r * tw:r * tw + cw]
    else:             # strips
        rps = tags.get(278, (h,))[0]
        for s, (o, c) in enumerate(zip(tags[273], tags[279])):
            strip = undiff(unpack(d[o:o + c]), w)
            y0 = s * rps
            n = min(len(strip), (h - y0) * w)
            px[y0 * w:y0 * w + n] = strip[:n]
    sx, sy = tags[33550][:2]
    tie = tags[33922]   # pixel (i, j) sits at map (x, y)
    return w, h, px, tie[3] - tie[0] * sx, tie[4] + tie[1] * sy, sx, sy


def fetch(cache, year, bbox):
    tif = os.path.join(cache, f"cdl-{year}.tif")
    if os.path.exists(tif):
        return tif
    url = f"{CDL}?year={year}&bbox={','.join(f'{v:.0f}' for v in bbox)}"
    for attempt in range(6):
        try:
            xml = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read().decode("utf-8", "replace")
            m = re.search(r"<returnURL>\s*([^<\s]+)\s*</returnURL>", xml)
            if not m:
                print("no file in the answer:", xml[:300])
                return None
            data = urllib.request.urlopen(urllib.request.Request(m.group(1), headers=UA), timeout=300).read()
            if data[:2] not in (b"II", b"MM"):
                sys.exit("the download isn't a TIFF")
            with open(tif, "wb") as f:
                f.write(data)
            return tif
        except Exception as e:
            print("retry", attempt, e)
            time.sleep(5 * (attempt + 1))
    return None

def majority(grid, gw, gh, r, keep):
    """Each square takes the most common type around it, if that type has more than `keep` of the window."""
    out = grid[:]
    for j in range(gh):
        for i in range(gw):
            cnt = Counter()
            for b in range(max(0, j - r), min(gh, j + r + 1)):
                row = b * gw
                for a in range(max(0, i - r), min(gw, i + r + 1)):
                    cnt[grid[row + a]] += 1
            t, c = cnt.most_common(1)[0]
            if t != grid[j * gw + i] and c > keep * sum(cnt.values()):
                out[j * gw + i] = t
    return out


def main():
    cache, map_js, out = sys.argv[1:4]
    year = int(sys.argv[4]) if len(sys.argv) > 4 else 2025
    os.makedirs(cache, exist_ok=True)
    text = open(map_js, encoding="utf-8").read()
    M = json.loads(text[text.index("PLOW_MAP = ") + 11:].rstrip().rstrip(";"))
    LAT0, LON0 = M["origin"]
    KX, KY = 111320.0 * math.cos(math.radians(LAT0)), 110540.0
    R = M["radius"] + MARGIN
    ll = lambda x, y: (LAT0 + y / KY, LON0 + x / KX)   # game meters to latitude and longitude

    corners = [albers(*ll(sx * R, sy * R)) for sx in (-1.05, 0, 1.05) for sy in (-1.05, 0, 1.05)]
    bbox = (min(c[0] for c in corners), min(c[1] for c in corners), max(c[0] for c in corners), max(c[1] for c in corners))
    tif = None
    for y in (year, year - 1):
        tif = fetch(cache, y, bbox)
        if tif:
            year = y
            break
    if not tif:
        sys.exit("could not download the Cropland Data Layer")
    w, h, px, ox, oy, sx, sy = read_tiff(tif)
    print(f"CDL {year}: {w} x {h} pixels of {sx:g} m, {Counter(px).most_common(12)}")

    # sample it onto the game's grid, 3 x 3 looks per square, most common wins
    gw = gh = int(math.ceil(2 * R / GRID))
    g0 = -gw * GRID / 2
    grid = [0] * (gw * gh)
    for j in range(gh):
        for i in range(gw):
            cnt = Counter()
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    x, y = g0 + (i + 0.5 + a / 3) * GRID, g0 + (j + 0.5 + b / 3) * GRID
                    if x * x + y * y > R * R:
                        continue
                    X, Y = albers(*ll(x, y))
                    pi, pj = int((X - ox) / sx), int((oy - Y) / sy)
                    if 0 <= pi < w and 0 <= pj < h:
                        cnt[CLASS_TYPE.get(px[pj * w + pi], 1) if px[pj * w + pi] else 0] += 1
            if cnt:
                grid[j * gw + i] = cnt.most_common(1)[0][0]
    # smooth: speckles go, edges round off
    grid = majority(grid, gw, gh, 1, 0.5)
    grid = majority(grid, gw, gh, 2, 0.4)
    grid = majority(grid, gw, gh, 1, 0.5)

    # each field's rows run along its long side: north-south or east-west
    ns = bytearray(gw * gh)
    seen = bytearray(gw * gh)
    for s in range(gw * gh):
        if seen[s] or grid[s] not in FIELD:
            continue
        t, part, q = grid[s], [], deque([s])
        seen[s] = 1
        while q:
            c = q.popleft()
            part.append(c)
            ci, cj = c % gw, c // gw
            for ni, nj in ((ci + 1, cj), (ci - 1, cj), (ci, cj + 1), (ci, cj - 1)):
                if 0 <= ni < gw and 0 <= nj < gh and not seen[nj * gw + ni] and grid[nj * gw + ni] == t:
                    seen[nj * gw + ni] = 1
                    q.append(nj * gw + ni)
        xs = [c % gw for c in part]
        ys = [c // gw for c in part]
        flag = 1 if (max(ys) - min(ys)) > (max(xs) - min(xs)) else 0
        for c in part:
            ns[c] = flag

    # rows of runs: a letter for the type (capital when its rows run north-south), then a count if over 1
    rows = []
    for j in range(gh):
        s, i = [], 0
        while i < gw:
            t, f = grid[j * gw + i], ns[j * gw + i]
            k = i
            while k < gw and grid[j * gw + k] == t and ns[j * gw + k] == f:
                k += 1
            ch = chr(97 + t)
            s.append((ch.upper() if f else ch) + (str(k - i) if k - i > 1 else ""))
            i = k
        rows.append("".join(s))
    cnt = Counter(grid)
    print("squares:", {TYPES[t] or "none": c for t, c in cnt.most_common()})
    data = {"year": year, "cell": GRID, "x0": g0, "y0": g0, "w": gw, "h": gh, "types": TYPES, "rows": rows}
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write("// PlowTime land: real fields, forests and wetlands, from the USDA NASS Cropland Data Layer "
                f"{year} (public domain).\n// Generated by tools/build-land.py; don't edit by hand.\n")
        f.write("window.PLOW_LAND = " + json.dumps(data, separators=(",", ":")) + ";\n")
    print("wrote", out, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
