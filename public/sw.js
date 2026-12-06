// Shell-only service worker. It keeps the app's own files (pages, styles, scripts, icons) so the console opens fast and can be installed.
// It NEVER keeps: anything under /auth/, anything from another address (the games), any non-GET request, anything with a cookie-bearing or personal answer.
// Kill switch: if /sw-config.json says {"enabled": false} this worker removes its caches and unregisters itself (also used when this file is retired).
// 0.3.1: it keeps pages ONLY while the visitor's cookie answer is "Also remember your choices" (cg_consent=v1.prefs). After a decline it stops writing at once, even while an
// already-open page is still controlled by it: it re-reads the answer before every write, and it obeys the page's "stop" message (which also clears its cache). Where the browser
// cannot show a worker the cookie (no cookieStore: Firefox, older Safari), it writes only after the page has said "go", and never after "stop". 0.3.2: the page's "go" is remembered across worker restarts
// by a marker cache (console-shell-grant, removed together with the other console caches by a decline), so a restarted worker keeps serving the saved pages; and the install step copies nothing there until "go".
const CACHE = "console-shell-v7", GRANT = "console-shell-grant";
const SHELL = ["/", "/index.html", "/core/tokens.css", "/core/boot.js", "/manifest.webmanifest"];
const COOKIE = "cg_consent", PREFS = "v1.prefs";
let stopped = false, granted = false;

/** the cookie answer as far as this worker can see it: "yes", "no", or "unknown" (the browser cannot show a worker the cookie: the page's messages decide) */
async function answer() {
  if (stopped) return "no";
  try { if (self.navigator && (self.navigator.globalPrivacyControl === true || self.navigator.doNotTrack === "1")) return "no"; } catch { /* no signal to read */ } // a privacy signal always means no
  try { if (self.cookieStore && self.cookieStore.get) { const c = await self.cookieStore.get(COOKIE); return c && c.value === PREFS ? "yes" : "no"; } } catch { /* fall through: the page's messages decide */ }
  return "unknown";
}
/** where the cookie cannot be read: did the page say "go" (now, or before this worker was restarted)? The marker cache is removed by every decline, like the other console caches. */
const hasGrant = async () => granted || (await caches.keys()).includes(GRANT);
/** may this worker keep a page right now? */
async function mayKeep() { const a = await answer(); return a === "unknown" ? await hasGrant() : a === "yes"; }
const dropCaches = async () => { for (const k of await caches.keys()) if (k.startsWith("console-shell-")) await caches.delete(k); };
const keepShell = async () => { await (await caches.open(CACHE)).addAll(SHELL); };

self.addEventListener("install", (e) => { e.waitUntil((async () => { if (await mayKeep()) await keepShell(); await self.skipWaiting(); })()); });

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    if ((await answer()) === "no") { await dropCaches(); await self.registration.unregister(); return; } // a "no" answer: this worker has no reason to exist ("unknown" waits for the page's "go")
    for (const k of await caches.keys()) if (k !== CACHE && k !== GRANT) await caches.delete(k);
    try { const r = await fetch("/sw-config.json", { cache: "no-store" }); const j = await r.json(); if (j && j.enabled === false) { await dropCaches(); await self.registration.unregister(); return; } } catch { /* offline: keep working */ }
    await self.clients.claim();
  })());
});

const cacheable = (url) => url.origin === self.location.origin && !url.pathname.startsWith("/auth/") && !url.pathname.startsWith("/api/") && url.pathname !== "/signin.html" && url.pathname !== "/signin" && !url.searchParams.has("t") && url.pathname !== "/version.json" && url.pathname !== "/sw-config.json" && url.pathname !== "/sw.js" && !/^\/(pay|stats|report)\//.test(url.pathname); // the pay step, the statistics and the reports answer with the moment's own facts (a quote, an amount due, "paid"): never kept, never shown late

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || !cacheable(url) || stopped) return; // the browser handles it as if there were no worker
  e.respondWith((async () => {
    const keep = await mayKeep();
    if (!keep) return fetch(req); // declined (or stopped): the page is served straight from the network and nothing is written
    // 0.4.10: network first. The kept copy is used ONLY when the network does not answer (offline). Before, a kept page or script was shown first, so a browser kept
    // running an older console (old games.config.js: "could not open that game") until a hard reload. the cache name is bumped on a release that changes shipped code (v2 dropped the v1 copies; v3 the old Pay code; v4 the new Create page), so a returning browser drops the copies of the older worker.
    try {
      const res = await fetch(req);
      if (res.ok && res.type === "basic" && (await mayKeep())) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch (err) { const hit = await caches.match(req); if (hit) return hit; throw err; }
  })());
});

self.addEventListener("message", (e) => {
  if (e.data === "skip-waiting") self.skipWaiting();
  else if (e.data === "go") e.waitUntil((async () => { // the page says the answer allows it. Only used where the browser cannot show a worker the cookie; elsewhere the cookie decides. Remembered, so a restart does not forget it.
    if ((await answer()) !== "unknown") return;
    granted = true;
    try { const had = (await caches.keys()).includes(GRANT); await caches.open(GRANT); if (!had) await keepShell(); } catch { /* offline: the pages are kept as they are visited */ }
    if (stopped) { granted = false; await dropCaches(); } // a "stop" that came in while this was running wins: nothing stays behind
  })());
  else if (e.data === "stop") e.waitUntil((async () => { stopped = true; granted = false; await dropCaches(); try { e.source && e.source.postMessage("stopped"); } catch { /* the page is gone */ } })());
});
