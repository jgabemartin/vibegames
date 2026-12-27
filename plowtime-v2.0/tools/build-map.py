"""Build a PlowTime place's map file (places/<id>/map.js) from OpenStreetMap data.

Usage:
    python build-map.py <place.json> <cache-dir> <output.js>

<place.json> (in tools/places/) says where: the center point, the radius, the road the network has
to connect to, and what water to draw. Downloads the roads, address points, landmarks, woods and
water for that circle into <cache-dir> (skipped for files already there), then writes a compact road
network the game reads as window.PLOW_MAP.

Map data (c) OpenStreetMap contributors, available under the Open Database License (ODbL).
"""
import json, math, os, sys, time, urllib.parse, urllib.request
from collections import defaultdict

ROAD_TYPES = "motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street"
PLACE = {}
LAT0 = LON0 = RADIUS = KX = 0.0
KY = 110540.0
QUERIES = {}


def setup(place):
    """Set the center, the radius and the downloads for a place."""
    global LAT0, LON0, RADIUS, KX
    PLACE.update(place)
    LAT0, LON0 = place["origin"]
    RADIUS = float(place.get("radius", 8047))   # 5 miles in meters
    KX = 111320.0 * math.cos(math.radians(LAT0))
    dlat, dlon = RADIUS / KY * 1.01, RADIUS / KX * 1.01
    bb = f"{LAT0 - dlat:.4f},{LON0 - dlon:.4f},{LAT0 + dlat:.4f},{LON0 + dlon:.4f}"
    # address points: Hamlin's are nodes; in King County most are tags on the building outlines
    addr = (f'node["addr:housenumber"]({bb});out;' if place.get("address_points", "node") == "node"
            else f'nwr["addr:housenumber"]({bb});out center;')
    QUERIES.update({
        "roads": f'[out:json][timeout:180];way["highway"~"^({ROAD_TYPES})$"]({bb});out body geom;',
        "pois": f'[out:json][timeout:180];(nwr["amenity"~"place_of_worship|school|fire_station|fuel|library|townhall"]({bb});nwr["building"~"church|barn|farm|silo"]({bb});nwr["man_made"="silo"]({bb}););out center tags;',
        "addr": "[out:json][timeout:240];" + addr,
        "land": f'[out:json][timeout:180];(way["natural"="wood"]({bb});way["landuse"="forest"]({bb});way["landuse"="orchard"]({bb}););out body geom;',
        # creeks and rivers drawn as lines (the wide ones may also have outlines, in "water")
        "streams": f'[out:json][timeout:180];way["waterway"~"^(river|stream|canal)$"]({bb});out geom tags;',
    })
    if place.get("lake_relation"):   # one big lake along the edge of the map, closed off beyond its shore
        QUERIES["lake"] = f'[out:json][timeout:120];rel({place["lake_relation"]});way(r)({bb});out geom({bb});'
    if place.get("water"):           # every lake, pond and river: outlines to fill
        # (the big lake, if there is one, is left out: it is drawn from its shoreline instead)
        skip = f'-rel({place["lake_relation"]});' if place.get("lake_relation") else ""
        QUERIES["water"] = (f'[out:json][timeout:240];((way["natural"="water"]({bb});rel["natural"="water"]({bb});'
                            f'way["waterway"="riverbank"]({bb});rel["waterway"="riverbank"]({bb}););{skip});out geom;')


def fetch(cache, name):
    path = os.path.join(cache, name + ".json")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)["elements"]
    body = urllib.parse.urlencode({"data": QUERIES[name]}).encode()
    for attempt in range(8):
        try:
            req = urllib.request.Request("https://overpass-api.de/api/interpreter", body,
                                         headers={"User-Agent": "vibegames-map-builder/1.0"})
            text = urllib.request.urlopen(req, timeout=200).read().decode("utf-8")
            if text.lstrip().startswith("{"):
                with open(path, "w", encoding="utf-8") as f:
                    f.write(text)
                return json.loads(text)["elements"]
        except Exception as e:  # busy server: back off and retry
            print(name, "retry", attempt, e)
        time.sleep(5 * (attempt + 1))
    sys.exit("could not download " + name)


def xy(lat, lon):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def inside(p):
    return p[0] * p[0] + p[1] * p[1] <= RADIUS * RADIUS


def simplify(pts, tol=1.2):
    """Douglas-Peucker on a list of (x, y)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1e-9
        best, bi = -1, -1
        for i in range(a + 1, b):
            d = abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def oneway(tags):
    """1 if traffic only goes from the road's first point to its last (like each side of a divided
    parkway), -1 if only the other way, 0 if both."""
    v = tags.get("oneway", "")
    if v in ("yes", "true", "1"):
        return 1
    if v in ("-1", "reverse"):
        return -1
    if v == "no":
        return 0
    return 1 if tags.get("junction") in ("roundabout", "circular") or tags.get("highway") in ("motorway", "motorway_link") else 0


def road_flags(tags):
    """1: a bridge, 2: a motorway (no utility poles along it), 4: a tunnel, 8: part of a traffic circle."""
    return ((1 if tags.get("bridge") not in (None, "no") else 0) | (2 if tags.get("highway", "").startswith("motorway") else 0)
            | (4 if tags.get("tunnel") not in (None, "no") else 0) | (8 if tags.get("junction") in ("roundabout", "circular") else 0))


def rings_of(el):
    """Closed outer rings, as lists of (x, y), from a way or a multipolygon relation with geometry."""
    if el["type"] == "way":
        pts = [xy(g["lat"], g["lon"]) for g in el.get("geometry", []) if g]
        return [pts] if len(pts) > 3 and pts[0] == pts[-1] else []
    chains = [[xy(g["lat"], g["lon"]) for g in m.get("geometry", []) if g] for m in el.get("members", [])
              if m["type"] == "way" and m.get("role", "outer") in ("outer", "")]
    chains = [c for c in chains if len(c) > 1]
    out = []
    while chains:
        ring = chains.pop(0)
        grew = True
        while ring[0] != ring[-1] and grew:
            grew = False
            for i, c in enumerate(chains):
                if c[0] == ring[-1]:
                    ring += c[1:]
                elif c[-1] == ring[-1]:
                    ring += c[::-1][1:]
                elif c[-1] == ring[0]:
                    ring = c[:-1] + ring
                elif c[0] == ring[0]:
                    ring = c[::-1][:-1] + ring
                else:
                    continue
                chains.pop(i)
                grew = True
                break
        if len(ring) > 3 and ring[0] == ring[-1]:
            out.append(ring)
    return out


def clip_square(ring, h):
    """Sutherland-Hodgman: the part of a ring inside the square |x|, |y| <= h."""
    for axis, sign in ((0, 1), (0, -1), (1, 1), (1, -1)):
        if not ring:
            break
        inside_ = lambda p: p[axis] * sign <= h
        out = []
        for i in range(len(ring)):
            a, b = ring[i - 1], ring[i]
            if inside_(b):
                if not inside_(a):
                    t = (h * sign - a[axis]) / (b[axis] - a[axis])
                    out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
                out.append(b)
            elif inside_(a):
                t = (h * sign - a[axis]) / (b[axis] - a[axis])
                out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        ring = out
    return ring


def area(r):
    return abs(sum(r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1] for i in range(len(r)))) / 2


def road_class(hw):
    if hw.startswith(("motorway", "trunk", "primary")):
        return 0
    if hw.startswith("secondary"):
        return 1
    if hw.startswith("tertiary"):
        return 2
    if hw == "unclassified":
        return 3
    return 4


def main():
    place_json, cache, out = sys.argv[1:4]
    with open(place_json, encoding="utf-8") as f:
        setup(json.load(f))
    os.makedirs(cache, exist_ok=True)
    roads = fetch(cache, "roads")
    pois = fetch(cache, "pois")
    addr = fetch(cache, "addr")
    land = fetch(cache, "land")
    lake = fetch(cache, "lake") if "lake" in QUERIES else []
    water = fetch(cache, "water") if "water" in QUERIES else []
    streams = fetch(cache, "streams")

    # ---- road graph: split ways at shared nodes (intersections) ----
    use = defaultdict(int)
    for w in roads:
        ns = w["nodes"]
        for i, n in enumerate(ns):
            use[n] += 2 if i in (0, len(ns) - 1) else 1
    node_xy = {}
    raw_edges = []  # (nodeA, nodeB, [(x,y)...], tags)
    for w in roads:
        ns, geo = w["nodes"], w["geometry"]
        start = 0
        for i in range(1, len(ns)):
            if i == len(ns) - 1 or use[ns[i]] >= 2:
                pts = [xy(g["lat"], g["lon"]) for g in geo[start:i + 1]]
                node_xy[ns[start]] = pts[0]
                node_xy[ns[i]] = pts[-1]
                raw_edges.append((ns[start], ns[i], pts, w["tags"]))
                start = i

    # ---- clip to the 5-mile circle; cut points become "edge of the map" nodes ----
    edges = []
    boundary = set()
    next_id = [-1]

    def new_node(p):
        nid = next_id[0]; next_id[0] -= 1
        node_xy[nid] = p
        boundary.add(nid)
        return nid

    def crossing(p, q):
        # point on segment p->q where it meets the circle
        lo, hi = 0.0, 1.0
        pin = inside(p)
        for _ in range(30):
            m = (lo + hi) / 2
            r = (p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m)
            if inside(r) == pin:
                lo = m
            else:
                hi = m
        return (p[0] + (q[0] - p[0]) * lo, p[1] + (q[1] - p[1]) * lo)

    for a, b, pts, tags in raw_edges:
        run, run_start = [], None
        prev_in = False
        for i, p in enumerate(pts):
            pin = inside(p)
            if i == 0:
                if pin:
                    run, run_start = [p], a
            elif pin and not prev_in:
                c = crossing(pts[i - 1], p)
                run, run_start = [c, p], new_node(c)
            elif pin and prev_in:
                run.append(p)
            elif not pin and prev_in:
                c = crossing(pts[i - 1], p)
                run.append(c)
                edges.append([run_start, new_node(c), run, tags])
                run = []
            prev_in = pin
        if run and prev_in:
            edges.append([run_start, b, run, tags])

    # ---- keep only what's reachable from the place's own road near the start ----
    adj = defaultdict(list)
    for i, e in enumerate(edges):
        adj[e[0]].append(i); adj[e[1]].append(i)

    def dist_pt_seg(p, a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L2 = dx * dx + dy * dy or 1e-9
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
        cx, cy = a[0] + dx * t, a[1] + dy * t
        return math.hypot(p[0] - cx, p[1] - cy), t

    best = (1e9, None)
    for i, e in enumerate(edges):
        if e[3].get("name") != PLACE["connect_road"]:
            continue
        for j in range(len(e[2]) - 1):
            d, _ = dist_pt_seg((0, 0), e[2][j], e[2][j + 1])
            if d < best[0]:
                best = (d, i)
    seen_e, stack = set(), [best[1]]
    while stack:
        i = stack.pop()
        if i in seen_e:
            continue
        seen_e.add(i)
        for n in (edges[i][0], edges[i][1]):
            stack += [k for k in adj[n] if k not in seen_e]
    edges = [e for i, e in enumerate(edges) if i in seen_e]

    # ---- compact ids, names, simplified polylines ----
    names, name_idx = [], {}

    def nm(s):
        if s not in name_idx:
            name_idx[s] = len(names); names.append(s)
        return name_idx[s]

    node_ids, nodes_out = {}, []
    edges_out = []
    for a, b, pts, tags in edges:
        for n in (a, b):
            if n not in node_ids:
                node_ids[n] = len(node_ids)
                nodes_out.append((node_xy[n], n in boundary))
        pts = simplify(pts)
        name = tags.get("name") or ""
        ref = tags.get("ref") or ""
        flat = []
        for x, y in pts:
            flat += [round(x, 1), round(y, 1)]
        edges_out.append([node_ids[a], node_ids[b], nm(name), road_class(tags["highway"]), nm(ref), flat, oneway(tags), road_flags(tags)])

    # spatial grid of edge segments for the address/POI lookups below
    G = 60.0
    grid = defaultdict(list)
    for ei, e in enumerate(edges_out):
        f = e[5]
        for j in range(0, len(f) - 2, 2):
            ax, ay, bx, by = f[j], f[j + 1], f[j + 2], f[j + 3]
            for gx in range(int(math.floor(min(ax, bx) / G)) - 1, int(math.floor(max(ax, bx) / G)) + 2):
                for gy in range(int(math.floor(min(ay, by) / G)) - 1, int(math.floor(max(ay, by) / G)) + 2):
                    grid[(gx, gy)].append((ei, j))

    seg_len_cache = {}

    def edge_cum(ei):
        if ei not in seg_len_cache:
            f = edges_out[ei][5]
            cum = [0.0]
            for j in range(0, len(f) - 2, 2):
                cum.append(cum[-1] + math.hypot(f[j + 2] - f[j], f[j + 3] - f[j + 1]))
            seg_len_cache[ei] = cum
        return seg_len_cache[ei]

    def nearest_edge(p, maxd):
        gx, gy = int(math.floor(p[0] / G)), int(math.floor(p[1] / G))
        best = None
        rng = int(maxd // G) + 1
        for dx in range(-rng, rng + 1):
            for dy in range(-rng, rng + 1):
                for ei, j in grid.get((gx + dx, gy + dy), ()):
                    f = edges_out[ei][5]
                    a, b = (f[j], f[j + 1]), (f[j + 2], f[j + 3])
                    d, t = dist_pt_seg(p, a, b)
                    if d <= maxd and (best is None or d < best[0]):
                        cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
                        s = edge_cum(ei)[j // 2] + t * math.hypot(b[0] - a[0], b[1] - a[1])
                        best = (d, ei, s, 1 if cross > 0 else -1, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        return best

    # ---- houses from address points, each facing its road, with its mailbox's spot on that road ----
    houses = []
    home_i, home_d = -1, 1e9
    seen_pos = set()
    for n in addr:
        c = n.get("center", n)
        if "lat" not in c:
            continue
        p = xy(c["lat"], c["lon"])
        if not inside(p):
            continue
        key = (round(p[0] / 4), round(p[1] / 4))
        if key in seen_pos:   # apartments etc. share one point
            continue
        seen_pos.add(key)
        ne = nearest_edge(p, 180)
        if ne is None:
            continue
        d, ei, s, side, cx, cy = ne
        if d < 9:   # an address point sitting on the road: push it back into its yard
            continue
        ang = math.atan2(cx - p[0], cy - p[1])  # direction the front door faces (0 = north)
        dd = math.hypot(p[0], p[1])
        if dd < home_d:
            home_d, home_i = dd, len(houses)
        houses.append((round(p[0], 1), round(p[1], 1), round(ang, 2), ei, round(s, 1), side, round(d)))
    houses_flat = []
    for h in houses:
        houses_flat += list(h)

    # ---- landmarks ----
    kinds = {"place_of_worship": "church", "school": "school", "fire_station": "fire", "fuel": "fuel",
             "library": "library", "townhall": "townhall"}
    pois_out, seen_poi = [], []
    for e in pois:
        t = e["tags"]
        if "lat" in e:
            lat, lon = e["lat"], e["lon"]
        elif "center" in e:
            lat, lon = e["center"]["lat"], e["center"]["lon"]
        else:
            continue
        p = xy(lat, lon)
        if not inside(p):
            continue
        kind = kinds.get(t.get("amenity", ""))
        if not kind:
            b = t.get("building", "")
            kind = "church" if b == "church" else "school" if b == "school" else "barn" if b in ("barn", "farm") else "silo" if (b == "silo" or t.get("man_made") == "silo") else None
        if not kind:
            continue
        name = t.get("name", "")
        if any(k == kind and (abs(q[0] - p[0]) < 120 and abs(q[1] - p[1]) < 120) and (n2 == name or not name or not n2) for k, q, n2 in seen_poi):
            continue
        seen_poi.append((kind, p, name))
        ne = nearest_edge(p, 300)
        ang = math.atan2(ne[4] - p[0], ne[5] - p[1]) if ne else 0.0
        pois_out.append([kind, round(p[0], 1), round(p[1], 1), round(ang, 2), name])

    # ---- woods and orchards ----
    woods = []
    for w in land:
        pts = [xy(g["lat"], g["lon"]) for g in w.get("geometry", [])]
        if len(pts) < 4 or not any(inside(p) for p in pts):
            continue
        pts = simplify(pts, 4)
        flat = []
        for x, y in pts:
            flat += [round(x), round(y)]
        woods.append([1 if w["tags"].get("landuse") == "orchard" else 0, flat])

    # ---- lakes, ponds and rivers: their outlines, cut down to the map ----
    water_out = []
    for el in water:
        for ring in rings_of(el):
            ring = clip_square(simplify(ring[:-1], 3), RADIUS + 900)
            if len(ring) < 3 or area(ring) < 400:
                continue
            flat = []
            for x, y in ring:
                flat += [round(x), round(y)]
            water_out.append(flat)

    # ---- creeks and rivers: [width, x, y, x, y...] each, cut where they pass under a road (but not a bridge) ----
    road_w = [20, 18, 16.4, 14.8, 13.6]   # as in the game

    def under_road(x, y):
        for ei, j in grid.get((int(math.floor(x / G)), int(math.floor(y / G))), ()):
            e = edges_out[ei]
            if e[7] & 1:
                continue
            f = e[5]
            ax, ay, bx, by = f[j], f[j + 1], f[j + 2], f[j + 3]
            dx, dy = bx - ax, by - ay
            L2 = dx * dx + dy * dy or 1e-9
            t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / L2))
            if math.hypot(ax + dx * t - x, ay + dy * t - y) < road_w[e[3]] / 2 + 2.5:
                return True
        return False

    streams_out = []
    for w in streams:
        t = w.get("tags", {})
        width = {"river": 9.0, "canal": 7.0}.get(t.get("waterway"), 3.5)
        try:
            width = max(2.5, min(14.0, float(str(t.get("width", "")).replace("m", "").strip())))
        except ValueError:
            pass
        pts = [xy(g["lat"], g["lon"]) for g in w.get("geometry", []) if g]
        dense = []   # every 3 m or so, so the cuts at roads are tight
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(bx - ax, by - ay) / 3))
            dense += [(ax + (bx - ax) * k / n, ay + (by - ay) * k / n) for k in range(n)]
        if pts:
            dense.append(pts[-1])
        run = []
        for p in dense + [None]:
            if p is not None and inside(p) and not under_road(*p):
                run.append(p)
                continue
            if len(run) > 3 and math.hypot(run[-1][0] - run[0][0], run[-1][1] - run[0][1]) > 8:
                flat = [width]
                for x, y in simplify(run, 1.0):
                    flat += [round(x, 1), round(y, 1)]
                streams_out.append(flat)
            run = []

    # ---- one big lake (Lake Ontario): stitch the shoreline ways, west to east, then close it off to the north ----
    lake_flat = []
    chains = [[xy(g["lat"], g["lon"]) for g in w["geometry"] if g] for w in lake]
    chains = [c for c in chains if len(c) > 1]
    shore = chains.pop(0) if chains else []
    while chains:
        best = None
        for i, c in enumerate(chains):
            for rev in (False, True):
                cc = c[::-1] if rev else c
                d1 = math.hypot(cc[0][0] - shore[-1][0], cc[0][1] - shore[-1][1])
                d2 = math.hypot(cc[-1][0] - shore[0][0], cc[-1][1] - shore[0][1])
                for d, end in ((d1, "tail"), (d2, "head")):
                    if best is None or d < best[0]:
                        best = (d, i, rev, end)
        d, i, rev, end = best
        c = chains.pop(i)
        c = c[::-1] if rev else c
        shore = shore + c if end == "tail" else c + shore
    if shore:
        if shore[0][0] > shore[-1][0]:
            shore = shore[::-1]
        shore = simplify(shore, 3)
        far = RADIUS * 1.6
        lake_poly = [(shore[0][0] - 3000, shore[0][1])] + shore + [(shore[-1][0] + 3000, shore[-1][1]), (shore[-1][0] + 3000, far), (shore[0][0] - 3000, far)]
        for x, y in lake_poly:
            lake_flat += [round(x), round(y)]

    # ---- start: on Martin Road in front of 575, heading south ----
    d, ei, s, side, cx, cy = nearest_edge((0.0, 0.0), 200)
    f = edges_out[ei][5]
    cum = edge_cum(ei)
    # find the segment direction at s
    j = max(0, min(len(cum) - 2, next((k for k in range(len(cum) - 1) if cum[k + 1] >= s), len(cum) - 2)))
    dy = f[2 * j + 3] - f[2 * j + 1]
    direction = 1 if dy < 0 else -1   # +1 = travel from node a toward node b

    nodes_flat, edge_flags = [], []
    for (x, y), bnd in nodes_out:
        nodes_flat += [round(x, 1), round(y, 1)]
        edge_flags.append(1 if bnd else 0)

    data = {
        "origin": [LAT0, LON0],
        "radius": RADIUS,
        "names": names,
        "nodes": nodes_flat,
        "boundary": edge_flags,
        "edges": edges_out,
        "houses": houses_flat,
        "home": home_i if PLACE.get("home") else -1,
        "pois": pois_out,
        "woods": woods,
        "lake": lake_flat,
        "water": water_out,
        "streams": streams_out,
        "start": {"edge": ei, "s": round(s, 1), "dir": direction},
    }
    with open(out, "w", encoding="utf-8", newline="\n") as fo:
        fo.write(f"// PlowTime map: real roads within {RADIUS / 1609.34:.0f} miles of {PLACE.get('about', PLACE['id'])}.\n")
        fo.write("// Map data (c) OpenStreetMap contributors, ODbL. Generated by tools/build-map.py; don't edit by hand.\n")
        fo.write("window.PLOW_MAP = ")
        json.dump(data, fo, separators=(",", ":"), ensure_ascii=False)
        fo.write(";\n")
    print(f"{len(edges_out)} edges, {len(nodes_out)} nodes, {len(houses)} houses, {len(pois_out)} landmarks, "
          f"{len(woods)} woods, {len(water_out)} water, {len(streams_out)} creeks, home house {home_i} at {home_d:.0f} m, start edge {ei} s={s:.0f} dir={direction}, "
          f"{os.path.getsize(out) // 1024} KB")


if __name__ == "__main__":
    main()
