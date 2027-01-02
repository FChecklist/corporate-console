// The console's way of talking: to its own sign-in service (/auth/*, with the session cookie) and, in parallel, to each game directly (keys in the header, never a cookie).
// Rules: every game call has its own 6 second limit and its own failure; the other games always render. Only these headers go to a game: content-type, x-organizer, x-console-step.
// Nothing is written to any storage or address bar; the keys live in the vault (memory).
import { createVault } from "./session.js";
import { withCurrency, savedCurrency } from "./currency.js";
import { mergeGames, mergeBilling } from "./merge.js";

export const GAME_TIMEOUT_MS = 6000;
export const PAY_TIMEOUT_MS = 30000;

export function createApi({ games, consoleOrigin = "", fetchFn = (...a) => fetch(...a), timeoutMs = GAME_TIMEOUT_MS, now = () => Date.now(), onExpired = null } = {}) {
  const vault = createVault();
  let gen = 0; // raised by Sign out / Close my account: an answer that arrives later must not put keys back
  const ready = games.filter((g) => g.ready);
  const byId = Object.fromEntries(games.map((g) => [g.id, g]));

  /** one request with its own time limit; never throws: { ok, status, json } or { ok:false, unreachable:true } */
  async function call(url, init = {}, limitMs = timeoutMs) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), limitMs) : null;
    try {
      const r = await Promise.race([fetchFn(url, { ...init, signal: ctl && ctl.signal }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), limitMs + 50))]);
      let json = null; try { json = await r.json(); } catch { /* not json */ }
      return { ok: r.ok && !(json && json.ok === false), unreachable: r.status >= 500, status: r.status, json }; // a game that answers 5xx is as good as unreachable
    } catch { return { ok: false, unreachable: true, status: 0, json: null }; } finally { if (timer) clearTimeout(timer); }
  }

  // ---- the console's own sign-in service ----
  const own = (path, body, method = "POST") => call(consoleOrigin + path, { method, credentials: "include", headers: { "content-type": "application/json", ...(method === "POST" ? { "x-console": "1" } : {}) }, body: method === "POST" ? JSON.stringify(body ?? {}) : undefined });
  const auth = {
    request: (email, consent, shown) => own("/auth/request", { email, consent, shown }),
    // the same request with the token of the optional human check, used only when that check is set up
    requestChecked: (email, consent, shown, turnstileToken) => own("/auth/request", { email, consent, shown, turnstileToken }),
    verify: (email, code) => own("/auth/verify", { email, code }),
    me: () => own("/auth/me", undefined, "GET"),
  };

  /** one signed note per request, from the console; the plain e-mail only when asked for (an account is made / an invitation is matched) */
  async function assertions(requests) {
    const r = await own("/auth/assert", { requests });
    if (!r.ok) { if (r.status === 401 && onExpired) onExpired(); return { ok: false, notes: [], status: r.status }; }
    return { ok: true, notes: r.json.assertions };
  }
  const noteFor = (notes, game) => notes.find((n) => n.game === game && n.assertion)?.assertion || null;

  /** header values for a game call: the key, plus a fresh one-time confirmation when the action is a high-impact one */
  async function headersFor(game, eid, stepAction) {
    let k = vault.keyFor(game, eid, now());
    if (!k) { await connect({ only: [game] }); k = vault.keyFor(game, eid, now()); } // keys last 2 hours: ask for new ones once
    if (!k) return null;
    const h = { "content-type": "application/json", "x-organizer": k.key };
    if (stepAction) {
      const a = await assertions([{ game, act: "stepup", sa: stepAction, eid }]);
      const t = a.ok && noteFor(a.notes, game);
      if (!t) return null;
      h["x-console-step"] = t;
    }
    return h;
  }

  /** after sign-in: ask every ready game for this person's keys (in parallel); each game answers or fails on its own */
  async function connect({ create = false, only = null, onGame } = {}) {
    const g0 = gen; // taken before anything is awaited: a Sign out that happens meanwhile raises gen
    const targets = only ? ready.filter((g) => only.includes(g.id)) : ready; // an account is made only in the game the person chose, never in all of them
    const a = await assertions(targets.map((g) => ({ game: g.id, act: "session", em: create })));
    if (!a.ok) return { ok: false, results: [] };
    const results = await Promise.all(targets.map(async (g) => {
      const note = noteFor(a.notes, g.id);
      if (!note) return finish({ game: g.id, ok: false, error: "no-assertion" });
      const r = await call(g.origin + "/api/console/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ assertion: note, create }) });
      if (!r.ok) return finish({ game: g.id, ok: false, error: r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused" });
      const j = r.json;
      if (g0 !== gen) return finish({ game: g.id, ok: false, error: "signed-out" });
      if (j.organizer) vault.put(g.id, "master", null, j.organizer.key, j.organizer.expiresMs);
      for (const s of j.scoped) vault.put(g.id, s.role, s.eid, s.key, s.expiresMs);
      return finish({ game: g.id, ok: true, created: !!j.created, hasAccount: !!j.organizer, scoped: j.scoped.length });
    }));
    function finish(x) { if (byId[x.game] && byId[x.game].hidden) x.silent = true; if (onGame) onGame(x); return x; } // a hidden game is still asked (so a game already made there stays reachable), but its trouble is never shown and never changes the outcome
    return { ok: true, results };
  }

  /** every ready game is asked at the same moment; onGame(result) fires as EACH one answers, so fast games show up while a slow one is still being waited for */
  async function fanOut(act, path, extraBody, collect, onGame) {
    const a = await assertions(ready.map((g) => ({ game: g.id, act })));
    if (!a.ok) return ready.map((g) => ({ game: g.id, ok: false, error: "signed-out" }));
    return Promise.all(ready.map(async (g) => {
      const res = await (async () => {
        const note = noteFor(a.notes, g.id);
        if (!note) return { game: g.id, ok: false, error: "no-assertion" };
        const out = []; let cursor = null, credit = null, guard = 0; const t0 = now();
        try { do {
          const nn = guard === 0 ? note : noteFor((await assertions([{ game: g.id, act }])).notes, g.id); // a note is good once: a second page needs a fresh one
          if (!nn) return { game: g.id, ok: false, error: "no-assertion" };
          const r = await call(g.origin + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ assertion: nn, ...(cursor ? { cursor } : {}), ...extraBody }) });
          if (!r.ok) return { game: g.id, ok: false, error: r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused" }; // 404 = that game has not switched the console on yet: not a fault
          const part = collect(r.json);
          if (!Array.isArray(part) || part.some((x) => !x || typeof x !== "object" || typeof x.eid !== "string")) throw new Error("bad answer"); // a game that answers nonsense fails alone
          out.push(...part); credit = r.json.credit ?? credit; cursor = r.json.next; guard++;
          if (cursor && now() - t0 > 20000) return { game: g.id, ok: false, error: "unreachable" };
        } while (cursor && guard < 40);
        } catch { return { game: g.id, ok: false, error: "bad-answer" }; }
        return { game: g.id, ok: true, rows: out, credit };
      })();
      if (byId[g.id] && byId[g.id].hidden) res.silent = true; // a hidden game that is down must not show a line, and must not name itself
      if (onGame) onGame(res);
      return res;
    }));
  }

  /** one call of the payment screen (#/pay, switched off: core/flags.js) to the console's own pay routes. 30 seconds, as the game's pay step: a start call may take money,
   *  so it is never given up after the 6 seconds of a game look. Answers { status, j }; j is null when there is no readable answer (the screen then picks its own words). */
  async function payScreen(method, path, body) {
    const r = await call(consoleOrigin + path, { method, credentials: "include", headers: { "content-type": "application/json", "x-console": "1" }, body: body === undefined ? undefined : JSON.stringify(body) }, PAY_TIMEOUT_MS);
    return { status: r.status, j: r.json && typeof r.json === "object" ? r.json : null };
  }

  return {
    payScreen,
    vault, auth, assertions, headersFor, connect, call, ready, byId,
    /** the person's games from every ready game */
    async listGames({ onGame } = {}) { const results = await fanOut("games", "/api/console/games", {}, (j) => j.games, onGame); return { results, ...mergeGames(results) }; },
    async billing({ onGame } = {}) { const results = await fanOut("billing", "/api/console/billing", {}, (j) => j.rows, onGame); return { results, ...mergeBilling(results) }; },
    async invited({ onGame } = {}) { const results = await fanOut("invited", "/api/console/invited", {}, (j) => j.cards, onGame); return { results, cards: results.filter((r) => r.ok).flatMap((r) => r.rows), failed: results.filter((r) => !r.ok && !r.silent).map((r) => r.game) }; },
    /** public answers: version, sizes, prices (what the game itself says, never a number held here) */
    async capabilities() {
      const out = await Promise.all(ready.map(async (g) => { const r = await call(g.origin + "/api/console/capabilities"); return r.ok ? { game: g.id, ok: true, caps: r.json } : { game: g.id, ok: false, error: r.unreachable ? "unreachable" : "refused" }; }));
      return out;
    },
    /** the page of a game that the person may open: asks the game for a one-time address (valid 60 seconds). Only the game's own sign-in address is ever returned. */
    async handoff(game, { eid = null, target = "organizer", free = false } = {}) {
      const g = byId[game]; if (!g) return { ok: false, error: "unknown-game" };
      const h = await headersFor(game, eid);
      if (!h) return { ok: false, error: "no-key" };
      const r = await call(g.origin + "/api/console/handoff", { method: "POST", headers: h, body: JSON.stringify(target === "new" ? (free ? { target, free: true } : { target }) : { eid, target }) });
      if (!r.ok) return { ok: false, error: r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused", message: r.json?.message };
      const url = String(r.json?.url || "");
      if (!url.startsWith(g.origin + "/signin.html?t=")) return { ok: false, error: "wrong-address" };
      return { ok: true, url: withCurrency(url, savedCurrency()) }; // 0.4.10: the currency asked for on entry goes with the person to the game's pay step
    },
    /** "Start a new game": make the person's account in THAT game if it is the first time, then hand over to the game's own Step 1 */
    async startNew(game, { free = false } = {}) {
      if (typeof game !== "string" || !game || !byId[game]) return { ok: false, error: "no-game", message: "Please choose a game to go on." }; // 0.4.12: a new game always starts from a chosen game
      if (byId[game] && byId[game].hidden) return { ok: false, error: "game-hidden" }; // a hidden game cannot be started from the console (existing games stay reachable)
      const begin = await own("/auth/begin", { game }); // 0.4.12: the console's own server checks it too (no game or an unknown game is refused there with a kind line)
      if (!begin.ok) return { ok: false, error: begin.status === 401 ? "no-key" : begin.status === 400 ? "no-game" : begin.unreachable ? "unreachable" : "refused", message: begin.json?.message };
      if (!vault.keyFor(game, null, now())) {
        const c = await connect({ create: true, only: [game] });
        if (!c.ok || !c.results[0]?.ok) return { ok: false, error: c.results?.[0]?.error || "no-account" };
      }
      return this.handoff(game, { target: "new", free });
    },
    /** Start / Pause / Resume of one game (docs/CONTROL_CONTRACT.md section 1). The game decides by the key's role; the console only offers the buttons to an Organizer or Host. */
    async control(game, eid, op) {
      const g = byId[game]; if (!g || !["start", "pause", "resume"].includes(op)) return { ok: false, error: "invalid" };
      const h = await headersFor(game, eid);
      if (!h) return { ok: false, error: "no-key" };
      const r = await call(g.origin + "/api/console/control", { method: "POST", headers: h, body: JSON.stringify({ eid, op }) });
      if (!r.ok) return { ok: false, error: r.status === 403 ? "role" : r.status === 409 ? "state" : r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused" };
      return { ok: true, paused: r.json?.paused === true, state: String(r.json?.state || "") };
    },
    /** what an earlier game lets a new game copy (docs/CONTROL_CONTRACT.md section 3a): never people, time or results */
    async earlier(game, eid) {
      const g = byId[game]; if (!g) return { ok: false, error: "unknown-game" };
      const h = await headersFor(game, eid);
      if (!h) return { ok: false, error: "no-key" };
      const r = await call(g.origin + "/api/console/earlier", { method: "POST", headers: h, body: JSON.stringify({ eid }) });
      if (!r.ok) return { ok: false, error: r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused" };
      return { ok: true, old: r.json };
    },
    /** a new draft in `game` that starts with the copied parts (section 3b); answers { ok, url, eid } */
    async startFrom(game, copy, fromName) {
      if (!vault.keyFor(game, null, now())) {
        const c = await connect({ create: true, only: [game] });
        if (!c.ok || !c.results[0]?.ok) return { ok: false, error: c.results?.[0]?.error || "no-account" };
      }
      const g = byId[game]; const h = await headersFor(game, null);
      if (!g || !h) return { ok: false, error: "no-key" };
      const r = await call(g.origin + "/api/console/handoff", { method: "POST", headers: h, body: JSON.stringify({ target: "new", prefill: copy, from: String(fromName || "").slice(0, 80) }) });
      if (!r.ok) return { ok: false, error: r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused" };
      const url = String(r.json?.url || ""), eid = String(r.json?.eid || "");
      if (!url.startsWith(g.origin + "/signin.html?t=") || !/^[A-Za-z0-9_-]{4,40}$/.test(eid)) return { ok: false, error: "wrong-address" };
      return { ok: true, url, eid };
    },
    /** Billing "Your credit" from Moneypenny: the console first returns the credits of a paid game cancelled before its start, then lists them and the Moneypenny Credits (the console's own route) */
    async payCredits() {
      const r = await own("/pay/credits", {});
      if (!r.ok || !r.json) return { ok: false, returned: [], credit: null };
      return { ok: true, returned: Array.isArray(r.json.returned) ? r.json.returned : [], credit: r.json.credit && Number.isFinite(r.json.credit.inrMinor) ? r.json.credit : null };
    },
    /** a pay link anyone can open: the console's OWN route /pay/link (0.4.11). It serves "Copy Payment Link" and the organizer's own Pay: both end on the console page /pay/<token>, where the secure payment window opens on top of the page.
     *  The game's own paylink route answers 410 once payments are console-only, so it is never asked. `item` is the game's size (its row's `cap`); `currency` (INR or USD) is added only when the person chose one, otherwise the country decides. */
    async payLink(game, eid, { item = "", currency = "" } = {}) {
      if (!byId[game]) return { ok: false, error: "unknown-game" };
      if (!/^\d{1,6}$/.test(String(item))) return { ok: false, error: "no-size" };
      const r = await own("/pay/link", { game, eid, item: String(item), ...(currency === "INR" || currency === "USD" ? { currency } : {}) });
      if (!r.ok) return { ok: false, error: r.status === 401 ? "no-key" : r.unreachable ? "unreachable" : r.json?.error || "refused", message: typeof r.json?.message === "string" ? r.json.message : "" };
      const url = String(r.json?.url || "");
      if (!url.startsWith(consoleOrigin + "/pay/") || !/^[A-Za-z0-9_-]{20,80}$/.test(url.slice((consoleOrigin + "/pay/").length))) return { ok: false, error: "wrong-address" };
      return { ok: true, url, expiresMs: Number(r.json?.expiresMs) || null };
    },
    /** the Player's screen view address of one game (the game checks the key; the console only frames it) */
    async preview(game, eid) {
      const g = byId[game]; const h = await headersFor(game, eid);
      if (!g || !h) return { ok: false, error: "no-key" };
      const r = await call(g.origin + "/api/console/preview", { method: "POST", headers: h, body: JSON.stringify({ eid }) });
      if (!r.ok) return { ok: false, error: r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused" };
      const url = String(r.json?.url || "");
      if (!url.startsWith(g.origin + "/screenview/")) return { ok: false, error: "wrong-address" };
      return { ok: true, url };
    },
    /** answer an invitation (Host / Co-host) with a note for exactly that game and game id */
    async answerInvitation(game, eid, roleId, op) {
      const g = byId[game]; if (!g || !["accept", "decline"].includes(op)) return { ok: false, error: "invalid" };
      const a = await assertions([{ game, act: "role", eid }]);
      const note = a.ok && noteFor(a.notes, game);
      if (!note) return { ok: false, error: "signed-out" };
      const r = await call(g.origin + "/api/console/role", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, eid, roleId, assertion: note }) });
      if (!r.ok) return { ok: false, error: r.status === 404 ? "not-on-console" : r.unreachable ? "unreachable" : r.json?.error || "refused", message: r.json?.message };
      if (op === "accept" && r.json?.scoped) vault.put(game, r.json.scoped.role, r.json.scoped.eid, r.json.scoped.key, r.json.scoped.expiresMs);
      return { ok: true };
    },
    /** "Close my account": every game forgets the person first; only when ALL answered does the console forget them (a game that does not answer is named and nothing is deleted) */
    async closeAccount() {
      if (!ready.length) { const c0 = await own("/auth/close", {}); if (c0.ok) { gen++; vault.clear(); } return c0.ok ? { ok: true, failed: [] } : { ok: false, failed: [], error: "console" }; }
      const a = await assertions(ready.map((g) => ({ game: g.id, act: "purge" })));
      if (!a.ok) return { ok: false, failed: [], error: "console" };
      const done = await Promise.all(ready.map(async (g) => {
        const note = noteFor(a.notes, g.id);
        if (!note) return [g.id, false];
        const r = await call(g.origin + "/api/console/purge-email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ assertion: note }) });
        return [g.id, r.ok || r.status === 404]; // 404 = that game's bridge is dark: nothing to forget there
      }));
      const failed = done.filter(([, ok]) => !ok).map(([id]) => id);
      if (failed.length) return { ok: false, failed };
      const c = await own("/auth/close", {});
      if (c.ok) { gen++; vault.clear(); }
      return c.ok ? { ok: true, failed: [] } : { ok: false, failed: [], error: "console" };
    },
    /** sign out: every held key is ended in its own game, then the console session; failures of one game do not stop the others */
    async signOut({ everywhere = false } = {}) {
      const held = vault.all();
      await Promise.all(held.map((k) => call(byId[k.game].origin + "/api/console/signout", { method: "POST", headers: { "content-type": "application/json", "x-organizer": k.key }, body: "{}" })));
      gen++; vault.clear();
      return own("/auth/signout", { everywhere });
    },
  };
}
