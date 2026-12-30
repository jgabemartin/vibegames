// Survival!: real past weather. Everything is hourly and metric (°C, m/s, mm/h, m, W/m²).
const Weather = (() => {
  const API = "https://api.open-meteo.com/v1/forecast";
  const OLD = "https://previous-runs-api.open-meteo.com/v1/forecast"; // forecasts as they were issued at the time
  const HOURS = 96; // 4 days: a run starts partway through day 1 and lasts 72 hours

  const day = (d, n) => new Date(Date.parse(d + "T00:00Z") + n * 864e5).toISOString().slice(0, 10);

  async function get(url) {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    const j = await res.json();
    if (!res.ok || !j.hourly) throw new Error(j.reason || "Weather service error " + res.status);
    return j;
  }

  const query = (loc, start, days) => `latitude=${loc.lat}&longitude=${loc.lon}&elevation=${loc.baseElev}&timezone=${encodeURIComponent(loc.tz)}` +
    `&start_date=${start}&end_date=${day(start, days - 1)}&wind_speed_unit=ms`;

  // Hourly weather for a run of days, cut into 4-day windows starting on the days asked for. One request.
  async function windows(loc, start, days, offsets) {
    const now = await get(`${API}?${query(loc, start, days)}&hourly=temperature_2m,relative_humidity_2m,precipitation,snowfall,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,visibility,shortwave_radiation,pressure_msl`);
    return offsets.map((n) => {
      const cut = (k, d) => (now.hourly[k] || []).slice(n * 24, n * 24 + HOURS).map((x) => x ?? d);
      return {
        start: day(start, n), offset: now.utc_offset_seconds / 3600,
        temp: cut("temperature_2m", null), rh: cut("relative_humidity_2m", 85), precip: cut("precipitation", 0),
        snow: cut("snowfall", 0), wind: cut("wind_speed_10m", 2), gust: cut("wind_gusts_10m", 4),
        dir: cut("wind_direction_10m", 225), cloud: cut("cloud_cover", 80), vis: cut("visibility", 10000),
        sun: cut("shortwave_radiation", 0), press: cut("pressure_msl", 1013), told: null,
      };
    }).filter((w) => w.temp.length === HOURS && !w.temp.includes(null));
  }

  // Adds the forecast that was issued the day before the window began
  async function addForecast(loc, w) {
    try {
      // Day 1 as forecast 1 day ahead, day 2 as forecast 2 days ahead, and so on: all issued the day before
      const v = [1, 2, 3, 4].flatMap((n) => ["temperature_2m", "precipitation", "wind_speed_10m"].map((k) => `${k}_previous_day${n}`));
      const o = (await get(`${OLD}?${query(loc, w.start, 4)}&hourly=${v}`)).hourly;
      const pick = (k) => Array.from({ length: HOURS }, (_, i) => o[`${k}_previous_day${Math.floor(i / 24) + 1}`][i]);
      const told = { temp: pick("temperature_2m"), precip: pick("precipitation"), wind: pick("wind_speed_10m") };
      if (!told.temp.includes(null)) w.told = told;
    } catch (e) { /* no old forecast: the player just didn't check */ }
    return w;
  }

  async function fetchWindow(loc, start) {
    const [w] = await windows(loc, start, 4, [0]);
    if (!w) throw new Error("Weather data has gaps");
    return addForecast(loc, w);
  }

  // How hard a window is on an unprepared person, 0 (pleasant) to 100
  function challenge(w) {
    let s = 0;
    for (let i = 12; i < 84; i++) {
      const cold = Math.max(0, 14 - w.temp[i]) * 2.2, heat = Math.max(0, w.temp[i] - 27) * 5;
      const wet = Math.min(20, w.precip[i] * (w.temp[i] > 0 ? 12 : 6));
      s += cold + heat + wet + Math.min(20, w.wind[i] * 2) + (w.vis[i] < 1000 ? 8 : 0);
    }
    return Math.min(100, s / 72);
  }

  // Look back over about two weeks and pick the 3-day stretch that suits the difficulty
  async function recent(loc, difficulty, rand) {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: loc.tz }); // YYYY-MM-DD
    const got = await windows(loc, day(today, -15), 14, [0, 2, 4, 6, 8, 10]);
    if (!got.length) throw new Error("No recent weather available");
    got.sort((a, b) => challenge(a) - challenge(b));
    const k = { easy: 0, normal: Math.floor(got.length / 2), hard: got.length - 1 }[difficulty] ?? 0;
    const near = got.filter((_, i) => Math.abs(i - k) <= 1);
    return addForecast(loc, near[Math.floor(rand() * near.length)]);
  }

  // Conditions at a moment: minutes after midnight starting day 1, blended between hours,
  // and adjusted for height above or below the camp the data is for (6.5 °C per km)
  function at(w, min, elev = 1000, base = 1000) {
    const x = Math.max(0, Math.min(HOURS - 1.001, min / 60)), i = Math.floor(x), f = x - i;
    const mix = (a) => a[i] * (1 - f) + a[i + 1] * f;
    const temp = mix(w.temp) - ((elev - base) / 1000) * 6.5;
    const precip = w.precip[i];
    return {
      temp, rh: mix(w.rh), precip, wind: mix(w.wind) * (1 + Math.max(0, elev - base) / 2000), gust: mix(w.gust), dir: w.dir[i],
      cloud: mix(w.cloud), vis: Math.max(50, mix(w.vis)), sun: mix(w.sun), press: mix(w.press),
      kind: precip < 0.05 ? "none" : temp <= 0.8 ? "snow" : temp < 2 ? "sleet" : "rain",
      trend: w.press[Math.min(HOURS - 1, i + 1)] - w.press[Math.max(0, i - 3)],
    };
  }

  // NWS wind chill, in °C. The body model uses it for the extra heat that wind takes; see WINDCHILL in the rules.
  function feels(tC, ms) {
    const t = tC * 1.8 + 32, v = ms * 2.237;
    if (t > 50 || v < 3) return tC;
    const p = v ** 0.16;
    return (35.74 + 0.6215 * t - 35.75 * p + 0.4275 * t * p - 32) / 1.8;
  }

  return { fetchWindow, recent, challenge, at, feels, HOURS };
})();
