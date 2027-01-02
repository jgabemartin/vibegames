"""Build a Plowed place's buildings file (places/<id>/buildings.js): real building shapes, house styles and shop signs.

Usage:
    python build-buildings.py <place.json> <cache-dir> <map.js> <output.js>

Downloads into <cache-dir> (skipped for files already there), by the place's "county":
  - monroe: building outlines and a few property fields from Monroe County, NY's public map server:
    property type, building style, outside wall material, stories, living area, year built and fireplaces.
  - king: building outlines from OpenStreetMap, and each parcel's present use (single family, duplex,
    retail store...) from King County, WA's public map server.
  - osm: building outlines from OpenStreetMap only, each one's use read from its own building tag (no county
    data at all), as in North Albany, OR.
  Never ask a county for the owner, address or value fields: the game doesn't need them.
  - and business names from OpenStreetMap (ODbL).
Only the simplified shapes and a style for each building go into the output, matched to the houses in
<map.js>. Run build-map.py first: the house numbers have to line up.
"""
import json, math, os, re, sys, time, urllib.parse, urllib.request
from collections import defaultdict

COUNTY = "https://maps.monroecounty.gov/server/rest/services/"
KING = "https://gismaps.kingcounty.gov/arcgis/rest/services/"
KING_FIELDS = "PIN,PREUSE_CODE,PREUSE_DESC,PROPTYPE"
# King County's present uses, as the New York property classes the rest of this file was written for
KING_USE = [("single family", 210), ("townhouse", 210), ("duplex", 220), ("triplex", 230), ("4-plex", 411), ("apartment", 411),
            ("condominium", 411), ("mobile home", 270), ("vacant", 311), ("shopping ctr", 452), ("retail", 450),
            ("restaurant(fast food)", 426), ("fast food", 426), ("restaurant", 421), ("tavern", 425), ("service station", 486),
            ("car wash", 435), ("auto showroom", 455), ("service building", 430), ("bank", 461), ("medical", 465), ("office", 464),
            ("daycare", 464), ("mini warehouse", 442), ("warehouse", 440), ("industrial", 710), ("church", 620), ("school(public)", 612),
            ("school", 614), ("library", 611), ("fire", 662), ("governmental", 652), ("golf", 552), ("marina", 570), ("bowling", 541),
            ("health club", 534), ("club", 534), ("hotel", 415), ("nursing", 641), ("hospital", 642), ("park", 590), ("utility", 822)]
FIELDS = "PROPERTYCLASS,YEARBUILT,BUILDINGSTYLE,EXTERIORWALLMATERIAL,NUMBEROFSTORIES,SQUAREFEETLIVINGAREA,NUMBEROFFIREPLACES"
ROAD_W = [20, 18, 16.4, 14.8, 13.6]   # as in game-v1.0.js

KINDS = {k: i for i, k in enumerate(["house", "garage", "shed", "barn", "plain", "store", "school", "library",
                                     "townhall", "fire", "apartment", "church"])}
STYLES = {k: i for i, k in enumerate(["Ranch", "Raised ranch", "Split level", "Cape cod", "Colonial", "Old style",
                                      "Cottage", "Log home", "Contemporary", "Duplex", "A-Frame", "Mobile"])}
STYLE_ALIAS = {"Bungalow": "Cottage", "Mansion": "Colonial", "Townhouse": "Duplex"}
WALLS = {"Alum/vinyl": 0, "Wood": 1, "Composition": 2, "Brick": 3, "Stucco": 4, "Stone": 5, "Concrete": 4}
# property types that are businesses, with the sign to hang when no name is known
CLASS_SIGN = {421: ("food", "RESTAURANT"), 422: ("food", "DINER"), 425: ("food", "BAR & GRILL"), 426: ("food", "FAST FOOD"),
              430: ("auto", "AUTO SERVICE"), 433: ("auto", "AUTO BODY"), 435: ("auto", "CAR WASH"), 436: ("auto", "CAR WASH"),
              442: ("storage", "SELF STORAGE"), 449: ("storage", "STORAGE"), 440: ("storage", "WAREHOUSE"), 446: ("storage", "COLD STORAGE"),
              447: ("storage", "TRUCKING"), 450: ("shop", "SHOP"), 452: ("shop", "PLAZA"), 455: ("auto", "SALES & SERVICE"), 461: ("bank", "BANK"),
              462: ("bank", "BANK"), 464: ("office", "OFFICES"), 465: ("office", "OFFICES"), 471: ("office", "FUNERAL HOME"),
              472: ("office", "KENNEL & VET"), 486: ("gas", "MINI MART"), 534: ("office", "SOCIAL CLUB"), 541: ("fun", "BOWLING"),
              552: ("fun", "GOLF CLUB"), 570: ("fun", "MARINA"), 651: ("storage", "HIGHWAY GARAGE"), 710: ("storage", "MANUFACTURING"),
              170: ("shop", "NURSERY")}
# OpenStreetMap building tags, as the same property classes (osm places)
OSM_CLASS = {"apartments": 411, "dormitory": 411, "retail": 450, "commercial": 450, "supermarket": 450, "office": 464,
             "industrial": 710, "warehouse": 440, "church": 620, "chapel": 620, "school": 612, "fire_station": 662,
             "public": 652, "civic": 652, "government": 652, "hotel": 415, "hospital": 642, "barn": 100, "farm_auxiliary": 100,
             "stable": 100, "greenhouse": 170, "semidetached_house": 220, "mobile_home": 270, "static_caravan": 270}
CLASS_KIND = {612: "school", 614: "school", 611: "library", 652: "plain", 662: "fire", 620: "church", 411: "apartment"}


def http(url, data=None):
    for attempt in range(8):
        try:
            req = urllib.request.Request(url, urllib.parse.urlencode(data).encode(), headers={"User-Agent": "vibegames-map-builder/1.0"})
            text = urllib.request.urlopen(req, timeout=120).read().decode("utf-8")
            if text.lstrip().startswith("{"):
                j = json.loads(text)
                if "error" not in j:
                    return j
                print("retry", j["error"])
        except Exception as e:
            print("retry", attempt, e)
        time.sleep(4 * (attempt + 1))
    sys.exit("could not download " + url)


def cached(cache, name, make):
    path = os.path.join(cache, name + ".json")
    if not os.path.exists(path):
        data = make()
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def king_class(at):
    desc = (at.get("PREUSE_DESC") or "").lower()
    return next((c for k, c in KING_USE if k in desc), 0)


def osm_outlines(obb):
    """Building outlines from OpenStreetMap, in 3 x 3 pieces so no one answer is too big: county-style features."""
    la0, lo0, la1, lo1 = map(float, obb.split(","))
    out = []
    for a in range(3):
        for b in range(3):
            box = f"{la0 + (la1 - la0) * a / 3:.5f},{lo0 + (lo1 - lo0) * b / 3:.5f},{la0 + (la1 - la0) * (a + 1) / 3:.5f},{lo0 + (lo1 - lo0) * (b + 1) / 3:.5f}"
            els = http("https://overpass-api.de/api/interpreter", {"data": f"[out:json][timeout:300];way[building]({box});out geom;"})["elements"]
            for e in els:
                g = e.get("geometry") or []
                if len(g) < 4:
                    continue
                t = e.get("tags", {})
                kind = t.get("building", "yes")
                out.append({"attributes": {"COMMERCIAL": 1 if kind in ("commercial", "retail", "office", "industrial", "warehouse") else 0,
                                           "osm": e["id"], "levels": t.get("building:levels"), "btype": kind},
                            "geometry": {"rings": [[[p["lon"], p["lat"]] for p in g]]}})
            print("outlines", a, b, len(els))
    seen, uniq = set(), []
    for f in out:   # a building on the line between two pieces comes back twice
        if f["attributes"]["osm"] not in seen:
            seen.add(f["attributes"]["osm"]); uniq.append(f)
    return uniq


def county(layer, fields, bb, base=COUNTY, batch=250):
    url = base + layer + "/query"
    ids = sorted(http(url, dict(where="1=1", geometry=bb, geometryType="esriGeometryEnvelope", inSR=4326,
                                spatialRel="esriSpatialRelIntersects", returnIdsOnly="true", f="json"))["objectIds"])
    out = []
    for i in range(0, len(ids), batch):
        out += http(url, dict(objectIds=",".join(map(str, ids[i:i + batch])), outFields=fields, outSR=4326, geometryPrecision=6,
                              returnGeometry="true", f="json"))["features"]
    return out


def area(r):
    return abs(sum(r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1] for i in range(len(r)))) / 2


def in_ring(x, y, r):
    c = False
    for i in range(len(r)):
        (x1, y1), (x2, y2) = r[i - 1], r[i]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def blocks(ring):
    """A building outline as a direction (radians, mod 90 degrees) and up to 8 aligned blocks around a center."""
    acc = [0.0, 0.0]
    for i in range(len(ring)):
        dx, dy = ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]
        L, a = math.hypot(dx, dy), math.atan2(dx, dy) * 4   # 4x: edges at right angles agree
        acc[0] += L * math.cos(a); acc[1] += L * math.sin(a)
    th = math.atan2(acc[1], acc[0]) / 4
    c, s = math.cos(th), math.sin(th)
    loc = [(x * c - y * s, x * s + y * c) for x, y in ring]   # right of, and forward along, heading th
    x0, x1 = min(p[0] for p in loc), max(p[0] for p in loc)
    y0, y1 = min(p[1] for p in loc), max(p[1] for p in loc)
    A = area(ring)
    if A > 0.9 * (x1 - x0) * (y1 - y0):
        return th, [((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0)]
    q = 0.5 if A < 700 else 1.0 if A < 4000 else 2.0
    nx, ny = max(1, round((x1 - x0) / q)), max(1, round((y1 - y0) / q))
    g = [[in_ring(x0 + (i + 0.5) * q, y0 + (j + 0.5) * q, loc) for i in range(nx)] for j in range(ny)]
    out, most = [], 3 if A < 400 else 8
    while len(out) < most:
        best, hs = (0,), [0] * nx
        for j in range(ny):   # the biggest filled rectangle, row by row
            for i in range(nx):
                hs[i] = hs[i] + 1 if g[j][i] else 0
            st = []
            for i in range(nx + 1):
                h = hs[i] if i < nx else 0
                k = i
                while st and st[-1][1] >= h:
                    k, hh = st.pop()
                    if hh * (i - k) > best[0]:
                        best = (hh * (i - k), k, i, j - hh + 1, j + 1)
                st.append((k, h))
        if best[0] * q * q < max(6, 0.06 * A):
            break
        _, i0, i1, j0, j1 = best
        for j in range(j0, j1):
            for i in range(i0, i1):
                g[j][i] = False
        out.append((x0 + (i0 + i1) / 2 * q, y0 + (j0 + j1) / 2 * q, (i1 - i0) * q, (j1 - j0) * q))
    return th, out or [((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0)]


def sign_text(s):
    s = s.replace("\u2019", "'").upper()
    for a, b in ((" FEDERAL CREDIT UNION", " CREDIT UNION"), ("OLD FASHIONED ", ""), (" SMOKE VAPE & CBD", " SMOKE SHOP"), (" SMOKE VAPE CBD & CBG", " SMOKE SHOP"),
                 (" PHARMACY", ""), (" EVANGELICAL", ""), (" VOLUNTEER FIRE DEPARTMENT", " FIRE DEPT")):
        s = s.replace(a, b)
    return re.sub(r"[^A-Z0-9 &'.\-]", "", s)


def main():
    place_json, cache, map_js, out = sys.argv[1:5]
    place = json.load(open(place_json, encoding="utf-8"))
    os.makedirs(cache, exist_ok=True)
    text = open(map_js, encoding="utf-8").read()
    M = json.loads(text[text.index("PLOW_MAP = ") + 11:].rstrip().rstrip(";"))
    LAT0, LON0 = M["origin"]
    R = M["radius"]
    KX, KY = 111320.0 * math.cos(math.radians(LAT0)), 110540.0
    la, lo = R / KY * 1.01, R / KX * 1.01
    bb = f"{LON0 - lo:.4f},{LAT0 - la:.4f},{LON0 + lo:.4f},{LAT0 + la:.4f}"
    obb = f"{LAT0 - la:.4f},{LON0 - lo:.4f},{LAT0 + la:.4f},{LON0 + lo:.4f}"
    xy = lambda lon, lat: ((lon - LON0) * KX, (lat - LAT0) * KY)
    rings = lambda f: [[xy(*p) for p in r[:-1]] for r in f["geometry"]["rings"] if len(r) > 3]

    if place.get("county") == "king":
        outlines = cached(cache, "buildings", lambda: osm_outlines(obb))
        parcels = cached(cache, "parcels", lambda: county("Property/KingCo_PropertyInfo/MapServer/2", KING_FIELDS, bb, KING, 1000))
        for f in parcels:   # in the terms the rest of this was written for
            f["attributes"]["PROPERTYCLASS"] = king_class(f["attributes"])
    elif place.get("county") == "osm":
        outlines = cached(cache, "buildings", lambda: osm_outlines(obb))
        parcels = []   # no county data: each outline is its own lot, its use from its building tag
        for f in outlines:
            a = f["attributes"]
            try:
                lv = float(a.get("levels") or 0)
            except ValueError:
                lv = 0
            parcels.append({"attributes": {"PROPERTYCLASS": OSM_CLASS.get(a.get("btype"), 0), "NUMBEROFSTORIES": lv}, "geometry": f["geometry"]})
    else:
        outlines = cached(cache, "buildings", lambda: county("BaseLayers/Base_Layers/MapServer/5", "COMMERCIAL", bb))
        parcels = cached(cache, "parcels", lambda: county("Base_Map/Monroe_Basemap_911/MapServer/4", FIELDS, bb))
    biz = cached(cache, "biz", lambda: http("https://overpass-api.de/api/interpreter", {"data":
                 "[out:json][timeout:90];(" + "".join(f"nwr[{k}]({obb});" for k in ("shop", "amenity", "office", "craft")) + ");out center tags;"}))["elements"]

    # ---- roads, to keep the (double width) game roads clear ----
    G, roads = 60.0, defaultdict(list)
    for ei, e in enumerate(M["edges"]):
        f, hw = e[5], ROAD_W[e[3]] / 2
        for j in range(0, len(f) - 2, 2):
            seg = (f[j], f[j + 1], f[j + 2], f[j + 3], hw)
            for gx in range(int(min(f[j], f[j + 2]) // G) - 1, int(max(f[j], f[j + 2]) // G) + 2):
                for gy in range(int(min(f[j + 1], f[j + 3]) // G) - 1, int(max(f[j + 1], f[j + 3]) // G) + 2):
                    roads[gx, gy].append(seg)

    def road(x, y, far=0):
        best = None
        for gx in range(-far, far + 1):
            for gy in range(-far, far + 1):
                for ax, ay, bx, by, hw in roads.get((int(x // G) + gx, int(y // G) + gy), ()):
                    dx, dy = bx - ax, by - ay
                    t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy or 1e-9)))
                    px, py = ax + dx * t, ay + dy * t
                    d = math.hypot(px - x, py - y) - hw
                    if best is None or d < best[0]:
                        best = (d, px, py)
        return best

    # ---- parcels: which one is a point in? ----
    P, pgrid = [], defaultdict(list)
    for f in parcels:
        if not f.get("geometry"):
            continue
        rs = rings(f)
        i = len(P)
        P.append((f["attributes"], rs))
        xs, ys = [p[0] for r in rs for p in r], [p[1] for r in rs for p in r]
        for gx in range(int(min(xs) // 100), int(max(xs) // 100) + 1):
            for gy in range(int(min(ys) // 100), int(max(ys) // 100) + 1):
                pgrid[gx, gy].append(i)

    def parcel(x, y):
        for i in pgrid.get((int(x // 100), int(y // 100)), ()):
            if sum(in_ring(x, y, r) for r in P[i][1]) % 2:
                return i
        return None

    # ---- outlines to blocks ----
    B, by_parcel, bgrid = [], defaultdict(list), defaultdict(list)
    for f in outlines:
        if not f.get("geometry"):
            continue
        rs = rings(f)
        if not rs:
            continue
        ring = max(rs, key=area)
        A = area(ring)
        if A < 9:
            continue
        th, bl = blocks(ring)
        bl.sort(key=lambda r: -r[2] * r[3])
        m = bl[0]
        c, s = math.cos(th), math.sin(th)
        x, y = m[0] * c + m[1] * s, -m[0] * s + m[1] * c   # the main block's middle
        if math.hypot(x, y) > R + 250:
            continue
        b = dict(x=x, y=y, th=th, bl=[(q[0] - m[0], q[1] - m[1], q[2], q[3]) for q in bl], A=A, ring=ring, par=parcel(x, y), house=-1, signs=[],
                 com=f["attributes"].get("COMMERCIAL") == 1)
        by_parcel[b["par"]].append(len(B))
        bgrid[int(x // 50), int(y // 50)].append(len(B))
        B.append(b)

    def near(x, y, r):
        n = int(r // 50) + 1
        return [i for gx in range(-n, n + 1) for gy in range(-n, n + 1) for i in bgrid.get((int(x // 50) + gx, int(y // 50) + gy), ())]

    def gap(b, x, y):
        if in_ring(x, y, b["ring"]):
            return 0.0
        best = 1e9
        for i in range(len(b["ring"])):
            (ax, ay), (bx, by) = b["ring"][i - 1], b["ring"][i]
            dx, dy = bx - ax, by - ay
            t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy or 1e-9)))
            best = min(best, math.hypot(ax + dx * t - x, ay + dy * t - y))
        return best

    # ---- each address gets its building ----
    H = M["houses"]
    NH = len(H) // 7
    extra = []   # more addresses in a building that already has one
    lost = 0
    for h in range(NH):
        x, y = H[h * 7], H[h * 7 + 1]
        pi = parcel(x, y)
        own = [i for i in (by_parcel[pi] if pi is not None else []) if B[i]["A"] > 38]
        d = sorted((gap(B[i], x, y), -B[i]["A"], i) for i in set(near(x, y, 60)) | set(own) if B[i]["A"] > 38)
        pick = next((t for t in d if t[0] == 0), None)
        if not pick and own:
            # the biggest building near the point on its own land, barns aside
            res = [i for i in own if B[i]["A"] < 420] or own
            pick = (0, 0, min(res, key=lambda i: gap(B[i], x, y) - min(B[i]["A"], 200) * 0.12))
        if not pick and d and d[0][0] < 25:
            pick = d[0]
        if not pick:
            # none drawn here in the county's outlines: an ordinary house
            lost += 1
            w, dd = 9.5 + h * 37 % 40 / 10, 7.5 + h * 53 % 25 / 10
            by_parcel[None].append(len(B))
            B.append(dict(x=x, y=y, th=H[h * 7 + 2], bl=[(0, 0, w, dd)], A=w * dd, par=None, house=h, signs=[], com=False,
                          ring=[(x - 4, y - 4), (x + 4, y - 4), (x + 4, y + 4), (x - 4, y + 4)]))
        elif B[pick[2]]["house"] >= 0:
            extra.append(h)
        else:
            B[pick[2]]["house"] = h

    # ---- landmarks and businesses ----
    named = []   # (x, y, category, sign, kind)
    cats = {"restaurant": "food", "fast_food": "food", "ice_cream": "food", "bar": "food", "pub": "food", "cafe": "food", "bank": "bank",
            "dentist": "office", "doctors": "office", "veterinary": "office", "childcare": "office", "post_office": "post", "recycling": "shop",
            "social_centre": "office", "fuel": "fuel", "car_wash": "auto", "pharmacy": "shop"}
    for e in biz:
        t, c = e["tags"], e.get("center", e)
        n, a, sh = t.get("name"), t.get("amenity", ""), t.get("shop", "")
        if not n or sh == "vacant":
            continue
        kind = {"school": "school", "library": "library", "townhall": "townhall", "fire_station": "fire", "place_of_worship": "church"}.get(a)
        cat = cats.get(a) or ({"supermarket": "market", "convenience": "market", "storage_rental": "storage", "car_repair": "auto"}.get(sh, "shop") if sh
                              else "office" if t.get("craft") else None)
        if kind or cat:
            named.append((*xy(c["lon"], c["lat"]), cat or "civic", sign_text(n), kind or "store"))
    drop = []   # landmarks on the old map that now have a real building
    for i, p in enumerate(M["pois"]):
        if p[0] in ("church", "school", "library", "townhall", "fire"):
            named.append((p[1], p[2], "civic", sign_text(p[4]), p[0]))
    seen = []
    for x, y, cat, sign, kind in named:
        if math.hypot(x, y) > R or cat == "fuel":
            continue
        d = sorted((gap(B[i], x, y), -B[i]["A"], i) for i in near(x, y, 60) if B[i]["A"] > 60)
        if not d or d[0][0] > 45:
            continue
        b = B[d[0][2]]
        key = re.sub("[^A-Z]", "", sign)[:7]
        if sign and any(k == key and math.hypot(x - a, y - c) < 700 for k, a, c in seen):
            continue
        seen.append((key, x, y))
        if kind == "store" and b.get("kind") in (None, "store") or kind != "store":
            b["kind"] = kind
        if sign and len(b["signs"]) < 7:
            b["signs"].append((x, y, cat, sign))
    for i, p in enumerate(M["pois"]):
        if p[0] in ("church", "school", "library", "townhall", "fire") and any(B[k].get("kind") == p[0] for k in near(p[1], p[2], 90)
                                                                              if math.hypot(B[k]["x"] - p[1], B[k]["y"] - p[2]) < 130):
            drop.append(i)
        elif p[0] == "fuel":   # its canopy and shop are drawn specially: clear the spot
            for k in near(p[1], p[2], 50):
                if gap(B[k], p[1], p[2]) < 14 and B[k]["A"] < 400 and not B[k]["signs"]:
                    B[k]["gone"] = True

    # ---- what is each building? ----
    osm = place.get("county") == "osm"

    def town(b):
        """Built up around it: addressed houses, or a crowd of buildings (whole streets have no address points)."""
        ks = [k for k in near(b["x"], b["y"], 80) if B[k] is not b and B[k]["A"] > 38 and math.hypot(B[k]["x"] - b["x"], B[k]["y"] - b["y"]) < 80]
        return sum(B[k]["house"] >= 0 for k in ks) >= 3 or len(ks) >= 6
    for pi, ids in by_parcel.items():
        if not ids:
            continue
        at = P[pi][0] if pi is not None else {}
        cl = at.get("PROPERTYCLASS") or 0
        big = max(ids, key=lambda i: B[i]["A"])
        farm = 100 <= cl < 200 or cl in (240, 241, 312, 321)
        for i in ids:
            b, A = B[i], B[i]["A"]
            b["at"] = at
            if b.get("kind"):
                continue
            if 400 <= cl < 900 or cl == 170 or cl in (331, 341):
                if i == big:
                    b["kind"] = CLASS_KIND.get(cl, "store" if 400 <= cl < 600 or cl in CLASS_SIGN else "plain")
                    if cl in CLASS_SIGN and not b["signs"]:
                        b["signs"].append((b["x"], b["y"], *CLASS_SIGN[cl]))
                    if b["kind"] == "fire" and not b["signs"]:
                        b["signs"].append((b["x"], b["y"], "fire", "FIRE DEPT"))
                    if b["kind"] == "church" and (A < 90 or any(B[k].get("kind") == "church" and k != i for k in ids)):
                        b["kind"] = "plain"
                elif b["house"] >= 0 and A < 260 and cl not in (442, 449):
                    b["kind"] = "house"
                else:
                    b["kind"] = "plain" if A > 40 else "shed"
            elif b["house"] >= 0:
                b["kind"] = "apartment" if cl in (411,) or A > 520 and not farm and not at.get("BUILDINGSTYLE") else "house"
            elif 200 <= cl < 300 and i == big and 50 <= A < 600 and not any(B[k]["house"] >= 0 for k in ids):
                b["kind"] = "house"   # a home's lot (say the county's records) whose address point missed its outline
            elif osm and not cl and not b["com"] and 60 <= A < 420 and town(b):
                b["kind"] = "house"   # OpenStreetMap misses many addresses in town: a house-sized building among houses is one too
            elif pi is None and A > 60 and not b["com"]:
                b["kind"] = "plain"
            elif A < 26:
                b["kind"] = "shed"
            elif A < 85:
                b["kind"] = "garage"
            else:
                b["kind"] = "barn" if farm or A < 420 else "plain"

    # ---- face the road, stand clear of it, and write it all down ----
    flat, signs, count, moved, n_out, dropped = [], [], defaultdict(int), {}, 0, 0
    order = sorted(range(len(B)), key=lambda i: B[i]["house"] < 0)
    final = defaultdict(list)   # what has been placed, by 50 m square
    for i in order:
        b = B[i]
        if b.get("gone"):
            continue
        h = b["house"]
        near_road = road(b["x"], b["y"], 3)
        if h >= 0 and b["kind"] == "house":
            want = H[h * 7 + 2]
        elif len(b["signs"]) > 2:   # a plaza faces the way its shops do
            want = math.atan2(sum(q[0] - b["x"] for q in b["signs"]), sum(q[1] - b["y"] for q in b["signs"]))
        elif near_road:
            want = math.atan2(near_road[1] - b["x"], near_road[2] - b["y"])
        else:
            want = 0.0
        k = round((want - b["th"]) / (math.pi / 2))
        ang = b["th"] + k * math.pi / 2
        # blocks, turned to suit: x to the right of the way it faces, z toward its back
        rot = []
        for px, pf, w, d in b["bl"]:
            for _ in range(k % 4):   # a quarter turn clockwise of the heading
                px, pf, w, d = -pf, px, d, w
            rot.append((px, -pf, w, d))
        c, s = math.cos(ang), math.sin(ang)
        x, y = b["x"], b["y"]
        world = lambda lx, lz: (x + lx * c - lz * s, y - lx * s - lz * c)
        margin = 3.0 if b["kind"] in ("shed", "garage") else 4.0
        ok = False
        for _ in range(12):
            worst = None
            for px, pz, w, d in rot:
                for sx in (-0.5, 0, 0.5):
                    for sz in (-0.5, 0, 0.5):
                        q = world(px + sx * w, pz + sz * d)
                        r = road(*q)
                        if r and r[0] < margin and (worst is None or r[0] < worst[0]):
                            worst = (r[0], r[1], r[2])
            if not worst:
                ok = True
                break
            ux, uy = x - worst[1], y - worst[2]
            L = math.hypot(ux, uy) or 1
            x += ux / L * (margin - worst[0] + 0.3); y += uy / L * (margin - worst[0] + 0.3)
        if not ok and (not worst or worst[0] < 1):
            dropped += 1
            continue
        rad = max(math.hypot(abs(px) + w / 2, abs(pz) + d / 2) for px, pz, w, d in rot)
        if h < 0 and not b["signs"] and any(
                math.hypot(x - o[0], y - o[1]) < (o[2] + rad) * 0.45
                for gx in (-1, 0, 1) for gy in (-1, 0, 1) for o in final.get((int(x // 50) + gx, int(y // 50) + gy), ())):
            dropped += 1   # shoved into something by the wider road
            continue
        final[int(x // 50), int(y // 50)].append((x, y, rad))
        at = b["at"]
        A = b["A"]
        st = at.get("NUMBEROFSTORIES") or 0
        style = at.get("BUILDINGSTYLE") or ""
        style = STYLE_ALIAS.get(style, style)
        if at.get("PROPERTYCLASS") in (416, 270) and A < 170:
            style = "Mobile"
        old = 0 < (at.get("YEARBUILT") or 2000) < 1930
        if place.get("county") in ("king", "osm") and style not in STYLES and b["kind"] == "house":
            # no styles on record here: a mix that suits the size of the house, the same every time
            r = ((round(x) * 73856093) ^ (round(y) * 19349663)) % 1000 / 1000
            mix = ([("Cottage", .25), ("Ranch", .45), ("Raised ranch", .15), ("Split level", .15)] if A < 110 else
                   [("Ranch", .3), ("Split level", .2), ("Raised ranch", .2), ("Colonial", .15), ("Contemporary", .15)] if A < 200 else
                   [("Colonial", .4), ("Contemporary", .4), ("Split level", .1), ("Ranch", .1)])
            for style, w in mix:
                r -= w
                if r < 0:
                    break
            st = st or (2 if style in ("Colonial", "Contemporary") else 1)
            if (round(x) * 31 + round(y) * 17) % 10 < 6:
                at = dict(at, NUMBEROFFIREPLACES=1)
        if place.get("county") in ("king", "osm") and at.get("PROPERTYCLASS") == 411 and not st:
            st = 3
        if style not in STYLES:
            style = "Old style" if old else "Colonial" if st >= 2 else "Ranch"
        if style in ("Ranch", "Raised ranch", "Cottage", "Mobile"):
            st = 1
        stories = max(1, min(3, round(st or 1)))
        flags = (1 if (at.get("NUMBEROFFIREPLACES") or 0) > 0 else 0) | (4 if old else 0)
        # an attached garage: the outline is a good deal bigger than the living space needs
        gx = gz = gw = 0
        drive = []
        if b["kind"] == "house":
            live = (at.get("SQUAREFEETLIVINGAREA") or 0) * 0.0929 / max(1, st or 1)
            spare = A - live if live else 0
            m = rot[0]
            wing = [r for r in rot[1:] if 24 < r[2] * r[3] < 95 and r[2] > 3.4 and r[1] - r[3] / 2 < m[1] + m[3] / 2 - 2]
            if spare > 24 and style != "Mobile":
                if wing:
                    g = max(wing, key=lambda r: r[2] * r[3])
                    gx, gz, gw = g[0], g[1] - g[3] / 2, 5 if g[2] > 5.8 else 2.8
                elif m[2] > 13.5:
                    side = 1 if (h * 7919) % 2 else -1
                    gw = 5 if m[2] > 16 else 2.8
                    gx, gz = side * (m[2] / 2 - gw / 2 - 0.7), -m[3] / 2
            if gw:
                flags |= 2
                drive = [gx, gz]
            else:
                # to a garage of its own, or just up beside the house
                right, left = max(r[0] + r[2] / 2 for r in rot), min(r[0] - r[2] / 2 for r in rot)
                det = [B[j] for j in by_parcel[b["par"]] if b["par"] is not None and B[j].get("kind") == "garage"]
                det = [((o["x"] - x) * c - (o["y"] - y) * s, -((o["x"] - x) * s + (o["y"] - y) * c)) for o in det]
                det = [q for q in det if math.hypot(*q) < 45]
                if det:
                    q = min(det, key=lambda q: math.hypot(*q))
                    drive = [max(q[0], right + 2.2) if q[0] > 0 else min(q[0], left - 2.2), q[1] - 3.5]
                else:
                    drive = [right + 2.2 if (h * 31) % 2 else left - 2.2, 0.0]
        count[b["kind"]] += 1
        if b["kind"] == "house":
            count["style " + style] += 1
        i10 = lambda v: round(v * 10)
        flat += [i10(x), i10(y), round(math.atan2(math.sin(ang), math.cos(ang)) * 1000), KINDS[b["kind"]], STYLES[style],
                 WALLS.get(at.get("EXTERIORWALLMATERIAL"), 0), stories, flags, h]
        flat += [i10(v) for v in (drive or [0, 0])] + [i10(gx), i10(gz), i10(gw), len(rot)]
        for r in rot:
            flat += [i10(v) for v in r]
        # signs in order along the front, left to right
        for q in sorted(((sx - x) * c - (sy - y) * s, cat, t) for sx, sy, cat, t in b["signs"]):
            signs.append([n_out, q[1], q[2]])
        n_out += 1

    with open(out, "w", encoding="utf-8", newline="\n") as fo:
        fo.write("// Plowed buildings: simplified outlines and styles for the area around the start point.\n")
        fo.write({"king": "// Outlines and business names (c) OpenStreetMap contributors, ODbL; what each parcel is used for from King County, WA public GIS.\n",
                  "osm": "// Outlines, uses and business names (c) OpenStreetMap contributors, ODbL.\n"}.get(place.get("county"),
                 "// Outlines and styles from Monroe County, NY public GIS; business names (c) OpenStreetMap contributors, ODbL.\n"))
        fo.write("// Generated by tools/build-buildings.py; don't edit by hand. Each building: x, y (decimeters), heading\n")
        fo.write("// (milliradians), kind, style, walls, stories, flags (1 chimney, 2 garage, 4 old), house, driveway x z,\n")
        fo.write("// garage door x z width, block count, then x z width depth per block.\n")
        fo.write("window.PLOW_BUILDINGS = ")
        json.dump({"kinds": list(KINDS), "styles": list(STYLES), "count": n_out, "data": flat, "signs": signs, "drop": drop, "extra": extra}, fo,
                  separators=(",", ":"))
        fo.write(";\n")
    print(n_out, "buildings,", lost, "addresses with none,", len(extra), "sharing,", dropped, "dropped,", os.path.getsize(out) // 1024, "KB")
    print(dict(count))
    for q in signs:
        print("  ", q)
    print("landmarks replaced:", drop)


if __name__ == "__main__":
    main()
