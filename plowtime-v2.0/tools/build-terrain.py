"""Build a PlowTime place's ground heights (places/<id>/terrain.js) from the USGS 3D Elevation Program.

Usage:
    python build-terrain.py <place.json> <cache-dir> <map.js> <output.js>

Downloads bare-earth heights for the map's square at 10 m from the USGS National Map
(3DEPElevation image service, public domain) into <cache-dir>, then:
  - lowers the ground under every lake, pond and river in <map.js> to a little below its water level,
  - cuts a level bench for each road, the height of its smoothed centerline, blending back into the
    hillside beside it, so the road isn't tilted across its width (bridges and tunnels are left out:
    the game draws them straight from one end to the other),
  - levels any "flatten" areas the place asks for (Santa's HQ needs flat ground),
and writes the heights on a 20 m grid, in decimeters, as row-by-row differences, gzipped and base64'd.
The game reads it as window.PLOW_TERRAIN. Run build-map.py first.
"""
import array, base64, gzip, json, math, os, struct, sys, time, urllib.parse, urllib.request

DEM = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
UA = {"User-Agent": "vibegames-map-builder/1.0"}
STEP = 10.0          # meters between downloaded heights
OUT_EVERY = 2        # keep every 2nd: a 20 m grid
KY = 110540.0
ROAD_W = [20, 18, 16.4, 14.8, 13.6]   # as in the game


def read_f32_tiff(data):
    """A one-band float32 GeoTIFF, uncompressed, in strips or tiles: (w, h, values row by row from the top)."""
    bo = {b"II": "<", b"MM": ">"}[data[:2]]
    off = struct.unpack(bo + "I", data[4:8])[0]
    n = struct.unpack(bo + "H", data[off:off + 2])[0]
    size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 11: 4, 12: 8, 16: 8}
    fmt = {1: "B", 2: "c", 3: "H", 4: "I", 5: "II", 7: "B", 11: "f", 12: "d", 16: "Q"}
    tags = {}
    for k in range(n):
        e = off + 2 + k * 12
        tag, typ, cnt = struct.unpack(bo + "HHI", data[e:e + 8])
        nb = size[typ] * cnt
        at = e + 8 if nb <= 4 else struct.unpack(bo + "I", data[e + 8:e + 12])[0]
        tags[tag] = struct.unpack(bo + fmt[typ] * cnt, data[at:at + nb]) if typ != 2 else data[at:at + nb]
    w, h = tags[256][0], tags[257][0]
    geo = (tags[33922][3], tags[33922][4], tags[33550][0], tags[33550][1])   # west edge, north edge, degrees per pixel
    if tags.get(258, (0,))[0] != 32 or tags.get(339, (3,))[0] != 3 or tags.get(259, (1,))[0] != 1:
        sys.exit("expected an uncompressed float32 GeoTIFF")
    px = array.array("f", bytes(4 * w * h))
    if 322 in tags:
        tw, th = tags[322][0], tags[323][0]
        across = (w + tw - 1) // tw
        for t, o in enumerate(tags[324]):
            tile = array.array("f", data[o:o + 4 * tw * th])
            if bo == ">":
                tile.byteswap()
            ty, tx = divmod(t, across)
            for r in range(th):
                y = ty * th + r
                if y >= h:
                    break
                x0 = tx * tw
                cw = min(tw, w - x0)
                px[y * w + x0:y * w + x0 + cw] = tile[r * tw:r * tw + cw]
    else:
        rps = tags.get(278, (h,))[0]
        for s, o in enumerate(tags[273]):
            rows = min(rps, h - s * rps)
            strip = array.array("f", data[o:o + 4 * w * rows])
            if bo == ">":
                strip.byteswap()
            px[s * rps * w:s * rps * w + len(strip)] = strip
    return w, h, px, geo


def fetch_tile(cache, name, bbox, nx, ny):
    path = os.path.join(cache, name + ".tif")
    if not os.path.exists(path):
        q = dict(bbox=",".join(f"{v:.7f}" for v in bbox), bboxSR=4326, imageSR=4326, size=f"{nx},{ny}", format="tiff",
                 pixelType="F32", noData="", compression="None", interpolation="RSP_BilinearInterpolation", f="image")
        url = DEM + "?" + urllib.parse.urlencode(q)
        for attempt in range(8):
            try:
                data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read()
                if data[:2] in (b"II", b"MM"):
                    with open(path, "wb") as f:
                        f.write(data)
                    break
                print("not a TIFF:", data[:200])
            except Exception as e:
                print("retry", attempt, e)
            time.sleep(5 * (attempt + 1))
        else:
            sys.exit("could not download " + name)
    with open(path, "rb") as f:
        return read_f32_tiff(f.read())


def point_in(x, y, f):
    c = False
    j = len(f) - 2
    for i in range(0, len(f), 2):
        xi, yi, xj, yj = f[i], f[i + 1], f[j], f[j + 1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def main():
    place_json, cache, map_js, out = sys.argv[1:5]
    place = json.load(open(place_json, encoding="utf-8"))
    os.makedirs(cache, exist_ok=True)
    text = open(map_js, encoding="utf-8").read()
    M = json.loads(text[text.index("PLOW_MAP = ") + 11:].rstrip().rstrip(";"))
    lat0, lon0 = M["origin"]
    kx = 111320.0 * math.cos(math.radians(lat0))
    E = M["radius"] + 900
    N = int(2 * E / STEP) + 1            # heights across, on a 10 m grid centered on the origin
    x0 = y0 = -E

    # ---- download in tiles, then sample each grid point from its tile ----
    # The service makes its pixels square in degrees, so a tile covers what it says it does, not
    # always what was asked: where each one really is comes from its own header.
    dem = array.array("f", [-9999.0]) * (N * N)
    T = 600
    deg = STEP / KY   # degrees per pixel, both ways: 10 m north-south, a bit less east-west
    for tj in range(0, N, T):
        for ti in range(0, N, T):
            nx, ny = min(T, N - ti), min(T, N - tj)
            xa, xb = x0 + (ti - 2) * STEP, x0 + (ti + nx + 1) * STEP
            ya, yb = y0 + (tj - 2) * STEP, y0 + (tj + ny + 1) * STEP
            bbox = (lon0 + xa / kx, lat0 + ya / KY, lon0 + xb / kx, lat0 + yb / KY)
            w, h, px, (west, north, sx, sy) = fetch_tile(cache, f"deg-{ti}-{tj}", bbox, math.ceil((bbox[2] - bbox[0]) / deg),
                                                          math.ceil((bbox[3] - bbox[1]) / deg))
            for j in range(tj, tj + ny):
                fy = (north - (lat0 + (y0 + j * STEP) / KY)) / sy - 0.5
                r = max(0, min(h - 2, int(fy)))
                v = fy - r
                for i in range(ti, ti + nx):
                    fx = (lon0 + (x0 + i * STEP) / kx - west) / sx - 0.5
                    c = max(0, min(w - 2, int(fx)))
                    u = fx - c
                    o = r * w + c
                    dem[j * N + i] = (px[o] * (1 - u) + px[o + 1] * u) * (1 - v) + (px[o + w] * (1 - u) + px[o + w + 1] * u) * v
            print("tile", ti, tj, "ok")
    lo = min(v for v in dem if v > -1000)
    for i, v in enumerate(dem):
        if v < -1000:   # no data: out over the water, maybe
            dem[i] = lo
    print(f"heights {lo:.1f} to {max(dem):.1f} m")

    # a little smoothing: a 3x3 average
    sm = array.array("f", dem)
    for j in range(1, N - 1):
        r0, r1, r2 = (j - 1) * N, j * N, (j + 1) * N
        for i in range(1, N - 1):
            sm[r1 + i] = (dem[r0 + i - 1] + dem[r0 + i] + dem[r0 + i + 1] + dem[r1 + i - 1] + dem[r1 + i] + dem[r1 + i + 1]
                          + dem[r2 + i - 1] + dem[r2 + i] + dem[r2 + i + 1]) / 9
    dem = sm
    raw = array.array("f", dem)

    def hat(x, y):
        fx, fy = (x - x0) / STEP, (y - y0) / STEP
        i, j = max(0, min(N - 2, int(fx))), max(0, min(N - 2, int(fy)))
        u, v = fx - i, fy - j
        a, b, c, d = raw[j * N + i], raw[j * N + i + 1], raw[(j + 1) * N + i], raw[(j + 1) * N + i + 1]
        return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v

    # ---- water: each lake, pond and river a little below its own level ----
    polys = list(M.get("water", []))
    big = None   # the big lake along the edge of the map (Lake Ontario): drawn flat at height 0 by the game
    if M.get("lake"):
        polys.append(M["lake"])
        big = len(polys) - 1
    levels = []
    for pi, f in enumerate(polys):
        xs, ys = f[0::2], f[1::2]
        i0, i1 = max(0, int((min(xs) - x0) / STEP)), min(N - 1, int((max(xs) - x0) / STEP) + 1)
        j0, j1 = max(0, int((min(ys) - y0) / STEP)), min(N - 1, int((max(ys) - y0) / STEP) + 1)
        inside = []
        for j in range(j0, j1 + 1):   # row by row: where the outline crosses the row, filled between pairs
            y = y0 + j * STEP
            xc = []
            k2 = len(f) - 2
            for k in range(0, len(f), 2):
                ya_, yb_ = f[k + 1], f[k2 + 1]
                if (ya_ > y) != (yb_ > y):
                    xc.append(f[k] + (y - ya_) * (f[k2] - f[k]) / (yb_ - ya_))
                k2 = k
            xc.sort()
            for a_, b_ in zip(xc[0::2], xc[1::2]):
                for i in range(max(i0, math.ceil((a_ - x0) / STEP)), min(i1, math.floor((b_ - x0) / STEP)) + 1):
                    inside.append(j * N + i)
        if not inside:
            levels.append(None)
            continue
        hs = sorted(raw[k] for k in inside)
        lev = hs[len(hs) // 3]   # the water's surface, low in the range: shallow edges come out a bit high
        if pi == big and place.get("lake_level") is not None:
            lev = float(place["lake_level"])   # the lake's real surface (the heights out over it may be its bed)
        levels.append(round(lev, 1))
        for k in inside:
            dem[k] = min(dem[k], lev if pi == big else lev - 1.2)
    print(len([v for v in levels if v is not None]), "water levels")

    # ---- "dem_water": open water the map doesn't outline (Sandy Creek's inlet in Hamlin, say), traced from the
    # heights themselves: the USGS flattens water to its surface, so inside each box [x0, y0, x1, y1] every spot
    # within 0.6 m of the big lake's level is taken as water, joined up, outlined and smoothed. It is lowered a
    # little under its ice like any other water, and its outlines go in the output for the game to draw ----
    dem_water = []
    if place.get("dem_water") and big is not None and levels[big] is not None:
        lev = levels[big]
        lake = polys[big]
        for bx0, by0, bx1, by1 in place["dem_water"]:
            i0, i1 = max(1, int((bx0 - x0) / STEP)), min(N - 2, int((bx1 - x0) / STEP))
            j0, j1 = max(1, int((by0 - y0) / STEP)), min(N - 2, int((by1 - y0) / STEP))
            wet = set()
            for j in range(j0, j1 + 1):
                for i in range(i0, i1 + 1):
                    x, y = x0 + i * STEP, y0 + j * STEP
                    if raw[j * N + i] < lev + 0.6 and not point_in(x, y, lake):
                        wet.add((i, j))
            # drop specks: keep only patches of at least 20 cells (2,000 square meters)
            seen, keep = set(), set()
            for c in wet:
                if c in seen:
                    continue
                patch, stack = [], [c]
                seen.add(c)
                while stack:
                    ci, cj = stack.pop()
                    patch.append((ci, cj))
                    for n in ((ci + 1, cj), (ci - 1, cj), (ci, cj + 1), (ci, cj - 1)):
                        if n in wet and n not in seen:
                            seen.add(n)
                            stack.append(n)
                if len(patch) >= 20:
                    keep.update(patch)
            # the outline: each wet cell's sides that face a dry one, chained into rings (counterclockwise)
            nxt = {}
            for ci, cj in keep:
                cx_, cy_ = ci - 0.5, cj - 0.5
                if (ci, cj - 1) not in keep: nxt[(cx_, cy_)] = (cx_ + 1, cy_)
                if (ci + 1, cj) not in keep: nxt[(cx_ + 1, cy_)] = (cx_ + 1, cy_ + 1)
                if (ci, cj + 1) not in keep: nxt[(cx_ + 1, cy_ + 1)] = (cx_, cy_ + 1)
                if (ci - 1, cj) not in keep: nxt[(cx_, cy_ + 1)] = (cx_, cy_)
            while nxt:
                start = next(iter(nxt))
                ring, p = [], start
                while p in nxt:
                    ring.append(p)
                    p = nxt.pop(p)
                if len(ring) < 8:
                    continue
                pts = [(x0 + a_ * STEP, y0 + b_ * STEP) for a_, b_ in ring]
                for _ in range(3):   # round off the stair steps
                    sm_ = []
                    for k in range(len(pts)):
                        (ax, ay), (bx, by) = pts[k], pts[(k + 1) % len(pts)]
                        sm_ += [(0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by), (0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by)]
                    pts = sm_
                pts = pts[::4]
                dem_water.append([round(v, 1) for q in pts for v in q])
            for ci, cj in keep:
                k = cj * N + ci
                dem[k] = min(dem[k], lev - 0.8)
        print(len(dem_water), "outlines of water traced from the heights")

    # ---- roads: a level bench along each one ----
    best_d = array.array("f", [1e9]) * (N * N)
    best_h = array.array("f", bytes(4 * N * N))
    best_w = array.array("f", bytes(4 * N * N))
    nodes = M["nodes"]
    for e in M["edges"]:
        flags = e[7] if len(e) > 7 else 0
        if flags & 5:   # bridges and tunnels don't touch the ground under them
            continue
        f, hw = e[5], ROAD_W[e[3]] / 2
        pts = []   # every 5 m along it: x, y, s
        s = 0.0
        for k in range(0, len(f) - 2, 2):
            ax, ay, bx, by = f[k], f[k + 1], f[k + 2], f[k + 3]
            L = math.hypot(bx - ax, by - ay)
            n = max(1, int(L / 5))
            for t in range(n):
                pts.append((ax + (bx - ax) * t / n, ay + (by - ay) * t / n, s + L * t / n))
            s += L
        pts.append((f[-2], f[-1], s))
        hs = [hat(x, y) for x, y, _ in pts]
        # smooth along the road over about 30 m, but keep the very ends where they are, so roads meet level
        k = 3
        sh = []
        for i in range(len(hs)):
            a, b = max(0, i - k), min(len(hs), i + k + 1)
            avg = sum(hs[a:b]) / (b - a)
            edge = min(i, len(hs) - 1 - i)
            t = min(1.0, edge / k)
            sh.append(hs[i] * (1 - t) + avg * t)
        R = hw + 16
        for (x, y, _), h in zip(pts, sh):
            i0, i1 = max(0, int((x - R - x0) / STEP)), min(N - 1, int((x + R - x0) / STEP) + 1)
            j0, j1 = max(0, int((y - R - y0) / STEP)), min(N - 1, int((y + R - y0) / STEP) + 1)
            for j in range(j0, j1 + 1):
                gy = y0 + j * STEP - y
                row = j * N
                for i in range(i0, i1 + 1):
                    d = math.hypot(x0 + i * STEP - x, gy)
                    if d < R and d - hw < best_d[row + i] - best_w[row + i]:
                        best_d[row + i], best_h[row + i], best_w[row + i] = d, h, hw
    benched = 0
    for k in range(N * N):
        d = best_d[k]
        if d > 1e8:
            continue
        hw = best_w[k]
        w = 1.0 if d <= hw + 3 else max(0.0, 1 - (d - hw - 3) / 13)
        w = w * w * (3 - 2 * w)
        dem[k] = dem[k] * (1 - w) + best_h[k] * w
        benched += 1
    print(benched, "grid points benched for roads")

    # ---- flat ground the place asks for: [x, y, half width, half depth, heading, blend] ----
    flats = list(place.get("flatten", []))
    # ---- with "bench_pois": a level square under each landmark (schools, churches, fire halls...), so it stands level ----
    if place.get("bench_pois"):
        for p in M.get("pois", []):
            half = 24 if p[0] == "school" else 12
            flats.append([p[1], p[2], half, half, 0.0, 10])
        print(len(M.get("pois", [])), "landmarks benched")
    for fx, fy, hwid, hdep, ang, blend in flats:
        c, s_ = math.cos(ang), math.sin(ang)
        lev = hat(fx, fy)
        R = math.hypot(hwid, hdep) + blend
        for j in range(max(0, int((fy - R - y0) / STEP)), min(N, int((fy + R - y0) / STEP) + 2)):
            for i in range(max(0, int((fx - R - x0) / STEP)), min(N, int((fx + R - x0) / STEP) + 2)):
                dx, dy = x0 + i * STEP - fx, y0 + j * STEP - fy
                lx, lz = dx * c - dy * s_, dx * s_ + dy * c   # right of, and along, the heading
                o = max(abs(lx) - hwid, abs(lz) - hdep, 0)
                w = 1.0 if o <= 0 else max(0.0, 1 - o / blend)
                w = w * w * (3 - 2 * w)
                dem[j * N + i] = dem[j * N + i] * (1 - w) + lev * w

    # ---- with a big lake, every height is measured from its surface, so the lake (drawn at 0) meets its shore ----
    base = levels[big] if big is not None and levels[big] is not None else 0.0
    if base:
        for k in range(N * N):
            dem[k] -= base
        levels = [None if v is None else round(v - base, 1) for v in levels]
        dem_water = [[round(v, 1) for v in f] for f in dem_water]
        print(f"heights measured from the lake, {base:.1f} m above sea level")

    # ---- every 2nd point: a 20 m grid, decimeters, differences along each row ----
    G = (N - 1) // OUT_EVERY + 1
    vals = array.array("h")
    for j in range(0, N, OUT_EVERY):
        prev = 0
        for i in range(0, N, OUT_EVERY):
            v = int(round(dem[j * N + i] * 10))
            vals.append(max(-32768, min(32767, v - prev)))
            prev = v
    if sys.byteorder == "big":
        vals.byteswap()
    gz = base64.b64encode(gzip.compress(vals.tobytes(), 9)).decode("ascii")
    data = {"x0": x0, "y0": y0, "cell": STEP * OUT_EVERY, "w": G, "h": G, "levels": levels, "gz": gz}
    if dem_water:   # extra water outlines, all at the big lake's level
        data["water"] = dem_water
        data["waterLevel"] = round(levels[big], 1)
    with open(out, "w", encoding="utf-8", newline="\n") as fo:
        fo.write(f"// PlowTime ground heights for {place.get('about', place['id'])}: a {G} x {G} grid, {STEP * OUT_EVERY:.0f} m apart,\n")
        fo.write("// in decimeters as differences along each row (west to east, rows south to north), gzipped.\n")
        fo.write("// Bare-earth heights from the USGS 3D Elevation Program (public domain), with level benches cut for the roads.\n")
        fo.write("// Generated by tools/build-terrain.py; don't edit by hand.\n")
        fo.write("window.PLOW_TERRAIN = ")
        json.dump(data, fo, separators=(",", ":"))
        fo.write(";\n")
    print(f"{G} x {G} grid, {os.path.getsize(out) // 1024} KB")


if __name__ == "__main__":
    main()
