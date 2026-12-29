// Anonymous play counts for all the games, sent to GoatCounter (https://www.goatcounter.com).
// Each game's index.html loads this with its short name:
//   <script async src="../telemetry-v1.0.js" data-game="skyraider"></script>
// Three things are counted:
//   opened    the page loaded              /skyraider
//   started   the player began a game      skyraider/started/level-1
//   ended     how that game finished       skyraider/ended/level-1-shot-down
// Only fixed labels like these are sent, plus the site the player came from. Never scores, names,
// keys or anything typed. Games call it as window.Telemetry?.started("level-1"), so a missing or
// blocked copy of this file never stops a game.
(() => {
  // The yourname part of yourname.goatcounter.com. Nothing is sent if this is empty.
  // Survival! only connects to sites on its list: if this changes, change connect-src
  // in survival-v1.0/index.html too.
  const SITE = "jgabemartin";
  const HOST = "jgabemartin.github.io"; // only the live site counts, not local copies or forks
  const OFF_KEY = "vibegamesDontCount";

  const game = document.currentScript.dataset.game;

  // Open any game with #dontcount on the end of its address to leave this browser out, or #count to put it back
  let off = false;
  try {
    if (location.hash === "#dontcount") {
      localStorage.setItem(OFF_KEY, "1");
      alert("Your plays in this browser won't be counted, in any of the games.");
    } else if (location.hash === "#count") {
      localStorage.removeItem(OFF_KEY);
      alert("Your plays in this browser will be counted.");
    }
    off = localStorage.getItem(OFF_KEY) === "1";
  } catch (e) { /* storage blocked: count as usual */ }

  const testing = navigator.webdriver || /[?&](autostart|demo|sim=|scene=|ai=mock)/.test(location.search);
  const live = SITE && game && !off && !testing && location.protocol === "https:" && location.hostname === HOST;

  function send(params) {
    if (!live) return;
    try {
      const url = `https://${SITE}.goatcounter.com/count?` + new URLSearchParams({ ...params, rnd: Math.random().toString(36).slice(2) });
      if (!navigator.sendBeacon?.(url)) fetch(url, { method: "POST", mode: "no-cors", keepalive: true }).catch(() => {});
    } catch (e) { /* counting must never break a game */ }
  }

  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  // ns: count every game, even several by the same player in one visit
  const event = (what, detail) => send({ p: [game, what, detail && slug(detail)].filter(Boolean).join("/"), e: "true", ns: "true" });

  window.Telemetry = {
    started: (detail) => event("started", detail),
    ended: (detail) => event("ended", detail),
  };

  // Opened: an ordinary page view, so reloads within a visit count once
  let from = "";
  try { const u = new URL(document.referrer); if (u.host !== location.host) from = u.origin; } catch (e) { /* no referrer */ }
  send({ p: "/" + game, t: document.title, ...(from && { r: from }) });
})();
