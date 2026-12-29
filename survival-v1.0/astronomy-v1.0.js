// Survival!: sun and moon from place, date and clock. Needs no network.
// Sun: NOAA Global Monitoring Laboratory solar calculation method (after Meeus). Moon: Meeus, short series.
const Astronomy = (() => {
  const R = Math.PI / 180, sin = (d) => Math.sin(d * R), cos = (d) => Math.cos(d * R), tan = (d) => Math.tan(d * R);
  const norm = (d) => ((d % 360) + 360) % 360;
  const jd = (ms) => ms / 864e5 + 2440587.5;

  function sunCoords(ms) {
    const T = (jd(ms) - 2451545) / 36525;
    const L = norm(280.46646 + T * (36000.76983 + T * 0.0003032)), M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
    const om = 125.04 - 1934.136 * T, lam = L + C - 0.00569 - 0.00478 * sin(om);
    const eps = 23.4392911 - 0.0130042 * T + 0.00256 * cos(om);
    const dec = Math.asin(sin(eps) * sin(lam)) / R, y = tan(eps / 2) ** 2;
    const eot = (4 / R) * (y * sin(2 * L) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L) - 0.5 * y * y * sin(4 * L) - 1.25 * e * e * sin(2 * M));
    return { dec, eot, lam: norm(lam), eps };
  }

  // Height above the horizon and compass direction, in degrees (no refraction)
  function sun(ms, lat, lon) {
    const { dec, eot } = sunCoords(ms);
    const utcMin = (ms / 6e4) % 1440, H = (utcMin + eot + 4 * lon) / 4 - 180;
    return horizon(H, dec, lat);
  }
  function horizon(H, dec, lat) {
    const alt = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)) / R;
    const az = norm(Math.atan2(sin(H), cos(H) * sin(lat) - tan(dec) * cos(lat)) / R + 180);
    return { alt, az };
  }

  function moon(ms, lat, lon) {
    const d = jd(ms) - 2451545, T = d / 36525;
    const Lp = 218.316 + 13.176396 * d, D = 297.85 + 12.190749 * d, M = 357.529 + 0.98560028 * d, Mp = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d;
    const l = Lp + 6.289 * sin(Mp) + 1.274 * sin(2 * D - Mp) + 0.658 * sin(2 * D) + 0.214 * sin(2 * Mp) - 0.186 * sin(M) - 0.114 * sin(2 * F);
    const b = 5.128 * sin(F) + 0.281 * sin(Mp + F) + 0.278 * sin(Mp - F) + 0.173 * sin(2 * D - F);
    const { lam, eps } = sunCoords(ms);
    const dec = Math.asin(sin(b) * cos(eps) + cos(b) * sin(eps) * sin(l)) / R;
    const ra = Math.atan2(sin(l) * cos(eps) - tan(b) * sin(eps), cos(l)) / R;
    const gmst = 280.46061837 + 360.98564736629 * d + 0.000387933 * T * T;
    const p = horizon(norm(gmst + lon - ra + 180) - 180, dec, lat);
    const parallax = 0.95 * cos(p.alt);
    const elong = Math.acos(Math.max(-1, Math.min(1, cos(b) * cos(l - lam)))) / R;
    return { alt: p.alt - parallax, az: p.az, illum: (1 - cos(elong)) / 2, waxing: norm(l - lam) < 180 };
  }

  // When something crosses a height during a local day. null = it doesn't that day.
  function crossings(altAt, startMs, level) {
    let up = null, dn = null, a = altAt(startMs) - level;
    for (let m = 5; m <= 1440; m += 5) {
      const b = altAt(startMs + m * 6e4) - level;
      if (a < 0 !== b < 0) {
        const t = startMs + (m - 5 + (5 * a) / (a - b)) * 6e4;
        if (b > a) up ??= t; else dn ??= t;
      }
      a = b;
    }
    return { up, dn };
  }

  // date "YYYY-MM-DD", offset = hours from UTC. Times come back as minutes after local midnight, or null.
  function day(lat, lon, date, offset) {
    const s = Date.parse(date + "T00:00Z") - offset * 36e5, min = (t) => (t === null ? null : (t - s) / 6e4);
    const sAlt = (t) => sun(t, lat, lon).alt, mAlt = (t) => moon(t, lat, lon).alt;
    const rise = crossings(sAlt, s, -0.833), civil = crossings(sAlt, s, -6), mo = crossings(mAlt, s, 0.133 - 0.7);
    const noon = sAlt(s + 12 * 36e5);
    return {
      dawn: min(civil.up), sunrise: min(rise.up), sunset: min(rise.dn), dusk: min(civil.dn),
      moonrise: min(mo.up), moonset: min(mo.dn), illum: moon(s + 12 * 36e5, lat, lon).illum,
      daylight: rise.up !== null && rise.dn !== null ? min(rise.dn) - min(rise.up) : noon > 0 ? 1440 : 0,
    };
  }
  return { sun, moon, day };
})();
