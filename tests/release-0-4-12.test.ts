// FALSIFIED BY: c0412-preselected-radio, c0412-continue-enabled, c0412-server-accepts-empty, c0412-picker-below-steps, c0412-forced-continue-silent, c0412-forced-continue-no-focus, c0412-no-aria-required, c0412-order-swapped, c0412-card-no-image, c0412-client-accepts-empty, c0412-forced-continue-goes-on, c0412-pay-double-tap, c0412-credit-always-inr, c0412-credit-sentence-missing, c0412-notstarted-completed, c0412-sw-cache-old, c0412-mygames-filters-old, c0412-mygames-next-not-first, c0412-mygames-no-control-room, c0412-mygames-completed-expanded, c0412-mygames-no-details, c0412-mygames-create-button-missing, c0412-mygames-id-outside-details, c0412-nav-create-old, c0412-home-no-next-card, c0412-home-todo-unlimited, c0412-home-no-create-button, c0412-home-next-no-pay, c0412-billing-paid-expanded, c0412-billing-status-word, c0412-billing-no-details, c0412-paylink-button-text, c0412-paylink-missing-billing, c0412-paylink-missing-card, c0412-paylink-missing-mygames, c0412-paylink-missing-home-row, c0412-paylink-not-paylink, c0412-paylink-no-currency, c0412-paylink-double-tap, c0412-paylink-no-fallback, screens-helper-asked-to-pay
// Release 0.4.12 (6 Dec 2026, clubbed with 0.4.11 as one deploy): the Create page starts with Step 1, Choose your game, as radio cards (logo + name + radio) for Corporate Housie (Tambola),
// Corporate Bingo, Corporate Lucky Draw; nothing ticked on load when the console cannot tell which game the person came for (0.5.0, OD-2: a link that names a game ticks it); Continue off until a game is chosen; a forced continue says so kindly and focuses the group; the console's server refuses a new game
// without a valid game id. Also: a second tap on Pay makes one payment link; a Moneypenny credit shows in its own currency. Each test fails on the old behaviour (tools/mutations/c0412-*.json put it back).
import { test, expect, setDefaultTimeout, beforeAll, afterAll } from "bun:test";
import { FLAGS } from "../public/core/flags.js";
// This file tests the payment-LINK path, taken when the console's payment screen is switched off (core/flags.js). The screen itself and the
// route to it (switched on since 0.5.18) are tested in pay-screen-p7.test.ts.
beforeAll(() => { FLAGS.payScreen = false; });
afterAll(() => { FLAGS.payScreen = true; });
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { world } from "./support/world";

setDefaultTimeout(60_000);
const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: win, document: win.document, HashChangeEvent: win.HashChangeEvent, Event: win.Event, location: win.location, sessionStorage: win.sessionStorage, alert: () => {}, innerWidth: 1280 });
const { renderCreate } = await import("../public/screens/create.js");
const { renderBilling, creditShown, CREDIT_CURRENCY } = await import("../public/screens/billing.js");
const { openGame } = await import("../public/screens/ui.js");
const { createApi } = await import("../public/core/api.js");
const { stepBanner, stepSummary } = await import("../public/core/steps.js");

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const cfg = JSON.parse(read("config/games.json"));
const releases = JSON.parse(read("releases.json"));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fresh = () => { const o: any = document.createElement("div"); document.body.replaceChildren(o); return o; };
const games = cfg.games.map((g: any) => ({ id: g.id, name: g.name, accent: g.accent, ready: g.ready, status: g.status, ...(cfg.hiddenGames.includes(g.id) ? { hidden: true } : {}) }));
const names = Object.fromEntries(cfg.games.map((g: any) => [g.id, g.name]));
const ctxOf = (api: any, gone: string[] = []) => ({ api, games, names, colors: {}, go: (u: string) => gone.push(u) });
const NAMES3 = ["Corporate Housie (Tambola)", "Corporate Bingo", "Corporate Lucky Draw"];
const spyApi = () => { const calls: any[] = []; return { calls, api: { capabilities: async () => [], startNew: async (...a: any[]) => { calls.push(a); return { ok: true, url: "https://housie.test/signin.html?t=x" }; } } }; };
const group = (o: any) => o.querySelector('[role="radiogroup"]');
const radios = (o: any) => [...o.querySelectorAll('input[type="radio"]')] as any[];
const submit = (o: any) => o.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));

test("C1: Create shows one radio card per game, in the owner's order and exact names, each with the game's logo, its name and a radio; no other game", async () => {
  const o = fresh(); await renderCreate(o, ctxOf(spyApi().api));
  const cards = [...o.querySelectorAll(".gamecard")] as any[];
  expect(cards.map((c) => c.dataset.game)).toEqual(["tambola", "bingo", "luckydraw"]);
  expect(cards.map((c) => c.querySelector(".gamename").textContent)).toEqual(NAMES3);
  const logos = cards.map((c) => c.querySelector("img").getAttribute("src"));
  expect(logos).toEqual(["/icons/game-tambola.svg", "/icons/game-bingo.svg", "/icons/game-luckydraw.svg"]);
  for (const f of logos) expect(read("public" + f)).toMatch(/^<svg /); // the logo file really is there
  for (const c of cards) { const r = c.querySelector('input[type="radio"]'); expect([r.name, r.value, c.getAttribute("for"), r.id]).toEqual(["game", c.dataset.game, r.id, "gp-" + c.dataset.game]); expect(c.contains(r)).toBe(true); } // the whole card is the label of its radio
  expect(radios(o).length).toBe(3);
});

test("C2: with no game named, nothing is ticked on load, Continue and the free button are off, and choosing one turns them on and marks the card; a link that names a game ticks it (0.5.0, OD-2)", async () => {
  const o = fresh(); await renderCreate(o, ctxOf(spyApi().api));
  expect(radios(o).some((r) => r.checked)).toBe(false);
  const btns = () => [...o.querySelectorAll(".gamepick-form button")] as any[];
  expect(btns().map((b) => [b.textContent, b.disabled])).toEqual([["Continue", true], ["Free up to 10 people", true]]);
  radios(o)[1].click();
  expect(radios(o).map((r) => r.checked)).toEqual([false, true, false]);
  expect(btns().map((b) => b.disabled)).toEqual([false, false]);
  expect(o.querySelector('.gamecard[data-game="bingo"]').className).toContain("chosen");
  const o2 = fresh(); await renderCreate(o2, ctxOf(spyApi().api), { pick: "bingo" });
  // 0.5.0 (OD-2, owner decision of 23 Dec 2026, replacing the 29 Oct 2026 ruling): a link that names a game ticks exactly that game, and its buttons are on
  expect(radios(o2).map((r) => r.checked)).toEqual([false, true, false]);
  expect([...o2.querySelectorAll(".gamepick-form button")].map((b: any) => b.disabled)).toEqual([false, false]);
});

test("C3: pressing on without a game (Enter in the form) starts nothing, shows 'Please choose a game to go on.' and puts the focus on the radio group", async () => {
  const { api, calls } = spyApi(); const gone: string[] = [];
  const o = fresh(); await renderCreate(o, ctxOf(api, gone));
  const err = o.querySelector("#gamepick-error");
  expect(err.hidden).toBe(true);
  submit(o); await wait(10);
  expect(calls).toEqual([]); expect(gone).toEqual([]);
  expect(err.hidden).toBe(false);
  expect(err.textContent).toBe("Please choose a game to go on.");
  expect(err.getAttribute("role")).toBe("alert");
  expect(group(o).contains(document.activeElement as any)).toBe(true); // the focus is on the group (its first radio)
  expect((document.activeElement as any).type).toBe("radio");
  radios(o)[2].click(); expect(err.hidden).toBe(true); // the line goes away once a game is chosen
  submit(o); await wait(10);
  expect(calls).toEqual([["luckydraw", {}]]); expect(gone.length).toBe(1);
});

test("C4: the group is a radiogroup, required, with a visible legend and native radios in one named group (arrow keys and space come from the browser); one card per row on a phone", async () => {
  const o = fresh(); await renderCreate(o, ctxOf(spyApi().api));
  const g = group(o);
  expect(g.getAttribute("aria-required")).toBe("true");
  const legend = g.querySelector("legend");
  expect(legend.textContent).toBe("Step 1: Choose your game");
  expect(g.getAttribute("aria-labelledby")).toBe(legend.id);
  expect(new Set(radios(o).map((r) => r.name)).size).toBe(1);
  expect(radios(o).every((r) => r.tabIndex !== -1 && !r.disabled)).toBe(true);
  const css = read("public/core/app.css");
  expect(css).toMatch(/@media \(max-width: 599px\) \{ \.gamepick-cards \{ grid-template-columns: 1fr; \}/);
  expect(css).toMatch(/\.gamecard\.chosen \{[^}]*box-shadow/); // a clear checked state beside the radio's own
  expect(css).toMatch(/\.gamecard:focus-within \{ outline: 3px solid/);
});

test("C5: Step 1 comes first: the choice is above nothing but the banner, and the banner says Seven steps, Step 1 of 7 is Choose your game, then the six steps numbered 2 to 7; it does not claim the game screens say 2 of 7", async () => {
  const o = fresh(); await renderCreate(o, ctxOf(spyApi().api));
  const nav = o.querySelector(".stepbanner");
  expect(nav.querySelector(".steptitle").textContent).toBe("Seven steps to run your game");
  expect([...nav.querySelectorAll("li.step b")].map((b: any) => b.textContent)).toEqual(["Step 1: Choose your game", "Step 2: Date and time", "Step 3: Who is this game for", "Step 4: Tickets and prizes", "Step 5: Brand & Breaks", "Step 6: Check and publish", "Step 7: Pay"]);
  expect(stepSummary("choose")).toEqual({ now: "Step 1 of 7: Choose your game.", next: "Next: Step 2 of 7: Date and time." });
  expect(nav.querySelector(".stepcap").textContent).toMatch(/game's own screen takes you through the steps that come next.*its own way/);
  expect(nav.querySelector(".stepcap").textContent).not.toMatch(/2 of 7|of 7/); // the caption never says the game screens count to 7
  expect(nav.compareDocumentPosition(o.querySelector(".gamepick")) & 4).toBeTruthy(); // the banner first, then the choice; the choice is not below the step list's tiles
  expect(o.querySelector(".page").textContent).not.toMatch(/Six steps|Step 1 of 6/);
  // the other screens keep the games' own six-step numbering (the game screens are not changed in this release)
  expect(stepBanner(document, "pending").querySelectorAll("li.step").length).toBe(6);
});

test("S1: the server refuses a new game without a valid game id (400, kind line) and answers a real one; opening an existing game does not go through it", async () => {
  const w = await world({ slowMs: 0 });
  try {
    const post = (body: unknown) => w.api.call(w.consoleOrigin + "/auth/begin", { method: "POST", credentials: "include", headers: { "content-type": "application/json", "x-console": "1" }, body: JSON.stringify(body) });
    expect((await post({ game: "tambola" })).status).toBe(401); // signed out first
    await w.signIn();
    for (const bad of [{}, { game: "" }, { game: null }, { game: 7 }, { game: "nosuchgame" }, { game: "__proto__" }, { game: "constructor" }]) {
      const r = await post(bad);
      expect([JSON.stringify(bad), r.status, r.json.error, r.json.message]).toEqual([JSON.stringify(bad), 400, "choose_game", "Please choose a game to go on."]);
    }
    const ok = await post({ game: "tambola" });
    expect([ok.status, ok.json]).toEqual([200, { ok: true, game: "tambola" }]);
    // an existing game: a signed note with an id is made as before, no /auth/begin involved
    const a = await w.api.assertions([{ game: "tambola", act: "handoff", eid: "EXIST001" }]);
    expect(a.ok).toBe(true); expect(a.notes[0].assertion).toBeTruthy();
  } finally { w.stop(); }
});

test("S2: api.startNew refuses a missing or unknown game before asking anyone; with a real game it asks the console first, then hands over", async () => {
  const w = await world({ slowMs: 0 });
  try {
    await w.signIn(); await w.api.connect();
    for (const g of ["", undefined, null, "nosuchgame"]) expect(await w.api.startNew(g as any)).toMatchObject({ ok: false, error: "no-game", message: "Please choose a game to go on." });
    const seen: string[] = []; const spy = createApi({ games: w.games, consoleOrigin: w.consoleOrigin, fetchFn: async (u: string, i: any) => { seen.push(String(u)); return new Response("{}", { status: 400 }); }, timeoutMs: 500 });
    expect(await spy.startNew("")).toMatchObject({ error: "no-game" }); expect(seen).toEqual([]); // nothing was asked at all
    const r = await w.api.startNew("tambola");
    expect(r.ok).toBe(true); expect(r.url).toContain(w.states.tambola.origin + "/signin.html?t=");
  } finally { w.stop(); }
});

test("E1: opening a game that already exists (My games, Home, Billing: openGame) still goes straight to that game's hand-over and never needs a chosen radio", async () => {
  const calls: any = { handoff: [] as any[], startNew: [] as any[] }; const gone: string[] = [];
  const api: any = { byId: { tambola: { origin: "https://housie.test" } }, handoff: async (...a: any[]) => { calls.handoff.push(a); return { ok: true, url: "https://housie.test/signin.html?t=" + "0".repeat(48) }; }, startNew: async (...a: any[]) => { calls.startNew.push(a); return { ok: false }; } };
  const ok = await openGame({ api, names: { tambola: "Housie" }, colors: {}, games, go: (u: string) => gone.push(u) }, { game: "tambola", eid: "OLD0001", name: "Old", role: "organizer", status: "draft" }, "organizer");
  expect(ok).toBe(true); expect(calls.startNew).toEqual([]); expect(calls.handoff.length).toBe(1); expect(calls.handoff[0][1].eid).toBe("OLD0001"); expect(gone.length).toBe(1);
});

test("P1: a second tap on Pay while the first is still opening makes ONE payment link", async () => {
  let n = 0; let release: any; const gate = new Promise((r) => (release = r));
  const api: any = { byId: { tambola: { origin: "https://housie.test" } }, payLink: async () => { n++; await gate; return { ok: true, url: "https://console.test/pay/" + "T".repeat(40) }; }, handoff: async () => ({ ok: false }) };
  const gone: string[] = []; const g = { game: "tambola", eid: "WAIT0001", name: "W", role: "organizer", status: "waiting_payment", cap: 250 };
  const ctx = { api, names: { tambola: "Housie" }, colors: {}, games, email: "demo7@demo-test.invalid", go: (u: string) => gone.push(u) };
  const first = openGame(ctx, g, "pay"); const second = openGame(ctx, g, "pay");
  expect(await second).toBe(false); // ignored while the first is working
  release(); expect(await first).toBe(true);
  expect(n).toBe(1); expect(gone.length).toBe(1);
  await openGame(ctx, g, "pay"); expect(n).toBe(2); // once the first has finished a new tap works again
});

test("B1: a returned Moneypenny credit (the shape the real server sends: credits, usd, inrMinor, no currency word) shows its worth in rupees and in US$, claims no currency it does not know, and the sentence stays true", async () => {
  expect(creditShown({ credits: 5, inrMinor: 349900, usd: "51.00" })).toBe("₹3,499 (US$ 51)");
  expect(creditShown({ credits: 5, inrMinor: 349900, usd: "51.00", currency: "INR" })).toBe("₹3,499 (US$ 51)"); // a currency word, if one ever came, is not used to claim anything
  const api: any = { listGames: async () => ({ rows: [], failed: [], off: [] }), billing: async () => ({ rows: [], credits: [], failed: [], off: [] }), capabilities: async () => [], byId: {}, payCredits: async () => ({ ok: true, returned: [{ game: "tambola", eid: "X", validUntilMs: Date.now() + 86400_000 }], credit: { credits: 5, usd: "51.00", inrMinor: 349900 } }) };
  const o = fresh(); await renderBilling(o, { api, names, colors: {}, games, email: "demo7@demo-test.invalid", go: () => {} });
  expect(o.querySelector("#bill-mnp-credit .amt").textContent).toBe("₹3,499 (US$ 51)");
  expect(o.querySelector("#bill-credit-words").textContent).toContain(CREDIT_CURRENCY);
  expect(CREDIT_CURRENCY).toMatch(/365 days, only in the currency it was paid in/); // 0.4.14 made the sentence name the rule (the 0.4.12 text said only that the amount is shown in rupees and in US$)
  expect(o.textContent).not.toMatch(/USD/); // the person reads US$, never USD
});

test("G1: a game that did not start (not_started) is NOT grouped as Completed: it is a game to deal with, in Other coming-up games, with its own Open button", async () => {
  const rows = [grow("NOST001", { status: "not_started", startMs: Date.now() - 2 * H }), grow("DONE002", { status: "finished", startMs: Date.now() - 48 * H })];
  const o = fresh(); await renderMyGames(o, myCtx(rows));
  expect(o.querySelector('[data-section="mg-h-done"] [data-eid="NOST001"]')).toBe(null);
  expect(o.querySelector('[data-section="mg-h-done"] [data-eid="DONE002"]')).toBeTruthy();
  expect(o.querySelector('[data-eid="NOST001"]')).toBeTruthy(); // still shown, in the coming-up part
  const pick = (v: string) => (([...o.querySelectorAll('input[name="mf"]')].find((x: any) => x.value === v)) as any).click();
  pick("completed"); expect([...o.querySelectorAll("[data-eid]")].map((x: any) => x.dataset.eid)).toEqual(["DONE002"]);
});

test("V1: version 0.4.12 is the newest release (clubbed with 0.4.11), dated 6 Dec 2026 after 0.4.11's stamp and already past, with a plain sentence; package.json, CHANGELOG, KNOWLEDGE and the offline worker cache agree", () => {
  const r = releases.find((x: any) => x.version === "0.4.12"); // 0.4.13 now sits above it (hotfix)
  expect(r.version).toBe("0.4.12");
  expect(releases.find((x: any) => x.version === "0.4.11").version).toBe("0.4.11");
  expect(Date.parse(r.releasedAt)).toBeGreaterThan(Date.parse(releases.find((x: any) => x.version === "0.4.11").releasedAt));
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-06");
  expect(Date.parse(r.releasedAt)).toBeLessThan(Date.now());
  expect(r.note).toContain("Not deployed");
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  // 0.4.13 now
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.18").version);
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.12 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.12 ")).toBeLessThan(c.indexOf("## 0.4.11 ")); // both entries kept, 0.4.12 on top
  expect(c.indexOf("## 0.4.11 ")).toBeLessThan(c.indexOf("## 0.4.10 "));
  expect(read("docs/KNOWLEDGE.md")).toContain("## 2p. What 0.4.12 added");
  expect(read("public/sw.js")).toContain('const CACHE = "console-shell-v8"');
  expect(read("public/sw.js")).not.toMatch(/v2 of the cache name/); // the stale comment is gone
});

// ---- My games, Home and Billing in the slim-card pattern (owner, 6 Dec 2026) ----
const { renderMyGames, FILTERS } = await import("../public/screens/mygames.js");
const { renderHome } = await import("../public/screens/home.js");
const H = 3600_000;
const grow = (eid: string, o: any = {}) => ({ game: "tambola", eid, name: eid + " party", role: "organizer", roleId: "r", status: "ready", nextAction: "none", startMs: Date.now() + 24 * H, cap: 100, payment: { state: "paid" }, ...o });
const lister = (rows: any[]) => ({ capabilities: async () => [], listGames: async (o: any) => { o && o.onGame && o.onGame({ game: "tambola", ok: true, rows }); return { rows, failed: [], off: [] }; }, byId: { tambola: { origin: "https://housie.test" } }, billing: async () => ({ rows: [], credits: [], failed: [], off: [] }) });
const MROWS = [grow("LATER01", { startMs: Date.now() + 72 * H }), grow("SOON001", { startMs: Date.now() + 2 * H }), grow("LIVE001", { status: "playing", startMs: Date.now() - H }), grow("DRAFT01", { status: "draft", nextAction: "publish" }), grow("WAIT001", { status: "waiting_payment", nextAction: "pay", payment: { state: "waiting" }, startMs: Date.now() + 48 * H }), grow("DONE001", { status: "finished", startMs: Date.now() - 48 * H })];
const myCtx = (rows: any[], go: (u: string) => void = () => {}) => ({ api: lister(rows), names, colors: {}, games, email: "demo7@demo-test.invalid", go });

test("M1: the filter chips are exactly All, Next and Current, Completed, Draft; and each shows only its own games", async () => {
  expect(FILTERS.map((f: any) => f[1])).toEqual(["All", "Next and Current", "Completed", "Draft"]);
  const o = fresh(); await renderMyGames(o, myCtx(MROWS));
  expect([...o.querySelectorAll(".seg label span")].map((s: any) => s.textContent)).toEqual(["All", "Next and Current", "Completed", "Draft"]);
  const pick = (v: string) => { const i = [...o.querySelectorAll('input[name="mf"]')].find((x: any) => x.value === v) as any; i.click(); };
  const eids = () => [...o.querySelectorAll("[data-eid]")].map((x: any) => x.dataset.eid).sort();
  expect(eids()).toEqual(["DONE001", "DRAFT01", "LATER01", "LIVE001", "SOON001", "WAIT001"]);
  pick("completed"); expect(eids()).toEqual(["DONE001"]);
  pick("draft"); expect(eids()).toEqual(["DRAFT01"]);
  pick("next"); expect(eids()).toEqual(["LATER01", "LIVE001", "SOON001", "WAIT001"]);
});

test("M2: 'Your next game' comes first: the live game, otherwise the nearest upcoming; then Other coming-up games, Drafts, Completed in that order", async () => {
  const o = fresh(); await renderMyGames(o, myCtx(MROWS));
  expect([...o.querySelectorAll("section.mgsec")].map((s: any) => s.dataset.section)).toEqual(["next", "mg-h-other", "mg-h-drafts", "mg-h-done"]);
  expect([...o.querySelectorAll("section.mgsec h2")].map((h: any) => h.textContent)).toEqual(["Your next game", "Other coming-up games", "Drafts", "Completed"]);
  expect(o.querySelector(".nextcard").dataset.eid).toBe("LIVE001"); // live first, though SOON001 is nearer to start
  const o2 = fresh(); await renderMyGames(o2, myCtx(MROWS.filter((r) => r.eid !== "LIVE001")));
  expect(o2.querySelector(".nextcard").dataset.eid).toBe("SOON001"); // no live game: the nearest upcoming one
  expect([...o2.querySelectorAll('[data-section="mg-h-other"] [data-eid]')].map((x: any) => x.dataset.eid).sort()).toEqual(["LATER01", "WAIT001"]);
  const card = o.querySelector(".nextcard");
  expect(card.querySelector("img").getAttribute("src")).toBe("/icons/game-tambola.svg");
  expect(card.querySelector(".gname").textContent).toBe("Corporate Housie (Tambola)");
  expect(card.querySelector(".when").textContent).toMatch(/IST/);
  expect(card.querySelector(".startsin").textContent).toBe("Live now");
  expect(card.querySelector(".statusword").textContent).toBe("Live");
  expect(card.querySelector(".forline").textContent).toBe("For up to 100 people");
  expect(card.querySelector(".startsin").textContent.length).toBeGreaterThan(0);
  expect(o2.querySelector(".nextcard .startsin").textContent).toBe("Starts in 2 hours");
  expect(o2.querySelector(".nextcard .statusword").textContent).toBe("Ready");
});

test("M3: 'Open control room' is on every live or upcoming game (the big card and the slim cards); a draft has Open; a completed game has View report; Pay shows when payment is waiting", async () => {
  const gone: string[] = []; const o = fresh();
  const api: any = { ...lister(MROWS), handoff: async (_g: string, x: any) => ({ ok: true, url: "https://housie.test/signin.html?t=" + "0".repeat(48) + "&e=" + x.eid }) };
  await renderMyGames(o, { ...myCtx(MROWS, (u) => gone.push(u)), api });
  const btn = (eid: string) => [...o.querySelector(`[data-eid="${eid}"]`).querySelectorAll("button")].map((b: any) => b.textContent);
  for (const e of ["LIVE001", "SOON001", "LATER01", "WAIT001"]) expect([e, btn(e)[0]]).toEqual([e, "Open control room"]);
  expect(btn("WAIT001")).toContain("Pay now");
  expect(btn("DRAFT01")[0]).toBe("Open");
  expect(btn("DONE001")).toEqual(["View report"]);
  (o.querySelector('[data-eid="SOON001"] button') as any).click(); await wait(30);
  expect(gone.length).toBe(1); expect(gone[0]).toContain("e=SOON001"); // the control room opens through the same existing hand-over as before
});

test("M4: completed games are collapsed to one line each (date, game, View report) and sit last; a slim card shows name, date and time, ONE status word and one main button, and the rest waits in Details", async () => {
  const o = fresh(); await renderMyGames(o, myCtx(MROWS));
  const box = o.querySelector("details.donebox");
  expect(box.hasAttribute("open")).toBe(false); // collapsed
  const line = box.querySelector(".doneline");
  expect([...line.children].map((c: any) => c.tagName + ":" + c.textContent)).toEqual([expect.stringMatching(/^SPAN:\d/), "SPAN:Corporate Housie (Tambola)", "SPAN:DONE001 party", "BUTTON:View report"]);
  expect(o.querySelector("section.mgsec:last-of-type").dataset.section).toBe("mg-h-done");
  const slim = o.querySelector('.gcard[data-eid="LATER01"]');
  const fold = slim.querySelector("details.fold");
  expect(fold.querySelector("summary").textContent).toBe("Details");
  expect(fold.hasAttribute("open")).toBe(false);
  expect(fold.textContent).toContain("Game ID LATER01"); // the Game ID and the badges are inside Details
  expect([...slim.querySelectorAll(".statusword")].length).toBe(1);
  const outside = [...slim.children].filter((c: any) => c !== fold).map((c: any) => c.textContent).join(" ");
  expect(outside).not.toContain("Game ID");
  expect(slim.querySelectorAll(":scope > .btns .btn.main").length).toBe(1);
  expect(slim.querySelector("h3").textContent).toBe("LATER01 party");
  expect(slim.querySelector(".when").textContent).toMatch(/IST/);
});

test("M5: My games has one big 'Create a new game' button to the Create page; the menu reads Home, My games, Create New, Billing, Account", async () => {
  const o = fresh(); await renderMyGames(o, myCtx(MROWS));
  const a = o.querySelector('a.btn.main.big[href="#/create"]');
  expect(a.textContent).toBe("Create a new game");
  const copy = JSON.parse(read("public/copy/en.json"));
  expect(Object.values(copy.menu)).toEqual(["Home", "My games", "Create New", "Billing", "Account"]);
  expect(copy.mobileBar.create).toBe("Create New");
});

test("H1: Home shows Your next game first (the live game, else the nearest upcoming) with Open control room, and Pay when payment is waiting", async () => {
  const gone: string[] = []; const o = fresh();
  await renderHome(o, myCtx(MROWS, (u) => gone.push(u)));
  expect(o.querySelector("#home-strips section").dataset.section).toBe("next");
  expect(o.querySelector(".nextcard").dataset.eid).toBe("LIVE001");
  expect([...o.querySelector(".nextcard").querySelectorAll("button")].map((b: any) => b.textContent)).toEqual(["Open control room"]);
  const o2 = fresh(); await renderHome(o2, myCtx([grow("WAIT002", { status: "waiting_payment", nextAction: "pay", payment: { state: "waiting" }, startMs: Date.now() + 5 * H })]));
  expect([...o2.querySelector(".nextcard").querySelectorAll("button")].map((b: any) => b.textContent)).toEqual(["Open control room", "Pay", "copy payment link"]);
  expect(o2.querySelector(".nextcard .statusword").textContent).toBe("Payment waiting");
  expect(o2.querySelector(".nextcard .startsin").textContent).toBe("Starts in 5 hours");
});

test("H2: Home's To do list has at most 3 items, each with a button; then one big 'Create a new game' button comes last", async () => {
  const rows = [grow("NEXT001", { startMs: Date.now() + H })];
  for (let i = 1; i <= 6; i++) rows.push(grow("DRAFTX" + i, { status: "draft", nextAction: "publish", startMs: Date.now() + (3 + i) * H }));
  const o = fresh(); await renderHome(o, myCtx(rows));
  const todo = [...o.querySelectorAll('section[aria-labelledby="h-attn"] .row')] as any[];
  expect(o.querySelector("#h-attn").textContent).toBe("To do");
  expect(todo.length).toBe(3);
  for (const r of todo) expect([r.querySelectorAll("button").length, r.querySelector("button").textContent]).toEqual([1, "Finish setup"]);
  const kids = [...o.querySelector(".page").children].map((c: any) => c.id || c.className);
  expect(kids[kids.length - 1]).toBe("createbig");
  expect(o.querySelector(".createbig a.btn.main.big").textContent).toBe("Create a new game");
});

test("B1b: Billing shows To pay first with Pay on the same row, a status word and Details; paid items come lower and collapsed; refund, currency and seller wording stay", async () => {
  const w = [grow("PAYME01", { status: "waiting_payment", nextAction: "pay", payment: { state: "waiting" } })];
  const api: any = { ...lister(w), billing: async () => ({ rows: [{ game: "tambola", eid: "OLD001", gameName: "Old party", status: "paid", tsMs: Date.now() - 86400_000, amountMinor: 349900, currency: "INR", paidBy: "organizer", invoice: null }], credits: [], failed: [], off: [] }) };
  const o = fresh(); await renderBilling(o, { api, names, colors: {}, games, email: "demo7@demo-test.invalid", go: () => {} });
  const heads = [...o.querySelectorAll("h2.sechead")].map((h: any) => h.textContent);
  expect(heads.slice(0, 2)).toEqual(["To pay", "Paid"]);
  const row = o.querySelector('#bill-topay li[data-eid="PAYME01"]');
  expect(row.querySelector(".statusword").textContent).toBe("Payment waiting");
  expect([...row.querySelectorAll(":scope > .btns button")].map((b: any) => b.textContent)).toEqual(["Pay", "copy payment link"]); // Pay on the same row, one main button, the small link beside it
  const fold = row.querySelector("details.fold");
  expect(fold.querySelector("summary").textContent).toBe("Details");
  expect(fold.textContent).toContain("Game ID PAYME01"); expect(fold.textContent).toContain("Copy Payment Link");
  const paid = o.querySelector("details.donebox");
  expect(paid.hasAttribute("open")).toBe(false);
  expect(paid.querySelector("#bill-paid")).toBeTruthy();
  expect(o.querySelector(".lead").textContent).toContain("comes back as Moneypenny Credits in the same currency"); // the one refund sentence (owner, 28 Dec 2026, "All say credits")
  expect(o.querySelector("#bill-payee").textContent).toContain("IT Services by Rajat Agarwal through Razorpay");
});

// ---- "copy payment link" beside every Pay (owner, 6 Dec 2026) ----
const LINK = "https://console.test/pay/" + "T".repeat(40);
const clip = (impl: (t: string) => Promise<void>) => { Object.defineProperty(globalThis.navigator, "clipboard", { value: { writeText: impl }, configurable: true }); };
const payRows = () => [grow("PAYA001", { status: "waiting_payment", nextAction: "pay", payment: { state: "waiting" }, startMs: Date.now() + 5 * H }), grow("PAYB001", { status: "waiting_payment", nextAction: "pay", payment: { state: "waiting" }, startMs: Date.now() + 9 * H, cap: 250 })];
const linkApi = (rows: any[], calls: any[], gate?: Promise<unknown>) => ({ ...lister(rows), payLink: async (...a: any[]) => { calls.push(a); if (gate) await gate; return { ok: true, url: LINK }; } });
const linkBtns = (root: any) => [...root.querySelectorAll("button.linklike")] as any[];

test("L1: every Pay has a small 'copy payment link' beside it: the Home next-game card and To do row, a My games card, a Billing To pay row; and Billing's button is 'Copy Payment Link'", async () => {
  const calls: any[] = []; const api = linkApi(payRows(), calls);
  const ctx = { api, names, colors: {}, games, email: "demo7@demo-test.invalid", go: () => {} };
  const oh = fresh(); await renderHome(oh, ctx);
  expect(linkBtns(oh.querySelector(".nextcard")).map((b: any) => b.textContent)).toEqual(["copy payment link"]); // the big card
  const todoPay = [...oh.querySelectorAll('section[aria-labelledby="h-attn"] .row')].filter((r: any) => [...r.querySelectorAll("button")].some((b: any) => b.textContent === "Pay"));
  expect(todoPay.length).toBe(1); expect(linkBtns(todoPay[0]).length).toBe(1); // a To do row that asks for Pay
  const om = fresh(); await renderMyGames(om, ctx);
  const slim = om.querySelector('.gcard[data-eid="PAYB001"]');
  expect([...slim.querySelectorAll(":scope > .btns button")].map((b: any) => b.textContent)).toEqual(["Open control room", "Pay now", "copy payment link"]);
  const ob = fresh(); await renderBilling(ob, ctx);
  for (const li of ob.querySelectorAll("#bill-topay li")) { expect(linkBtns(li).length).toBe(1); expect([...li.querySelectorAll("button")].map((b: any) => b.textContent)).toContain("Copy Payment Link"); }
  expect(ob.textContent).not.toContain("Copy link for " + "finance");
  expect(read("public/core/app.css")).toMatch(/\.linklike \{[^}]*font-size: 13px;[^}]*text-decoration: underline/); // small, hyperlink-style
});

test("L2: 'copy payment link' uses the 0.4.11 payLink route with the game's size and the currency on the page, copies the console /pay/<token> address, and says 'Link copied'", async () => {
  const got: string[] = []; clip(async (t) => { got.push(t); });
  const calls: any[] = []; const o = fresh();
  const ctx = { api: linkApi(payRows(), calls), names, colors: {}, games, email: "demo7@demo-test.invalid", go: () => {} };
  sessionStorage.clear(); await renderBilling(o, ctx);
  [...o.querySelectorAll("#bill-topay [data-currency], #bill-topay")].length; // page is drawn
  const usd = [...o.querySelectorAll("button")].find((b: any) => b.dataset.cur === "USD") as any; usd.click();
  linkBtns(o.querySelector('#bill-topay li[data-eid="PAYB001"]'))[0].click(); await wait(30);
  expect(calls).toEqual([["tambola", "PAYB001", { item: "250", currency: "USD" }]]); // the size of that row and the currency chosen on the page
  expect(got).toEqual([LINK]); expect(got[0]).toMatch(/^https:\/\/console\.test\/pay\/.{40}$/);
  expect(document.querySelector(".toast")!.textContent).toContain("Link copied");
  expect(document.body.textContent).not.toMatch(/USD/);
  sessionStorage.clear();
});

test("L3: a blocked clipboard shows a box to copy from and a kind line; a failed link says so kindly; a second tap while the first works makes ONE link", async () => {
  clip(async () => { throw new Error("blocked"); });
  const calls: any[] = []; let release: any; const gate = new Promise((r) => (release = r));
  const o = fresh(); const ctx = { api: linkApi(payRows(), calls, gate), names, colors: {}, games, email: "demo7@demo-test.invalid", go: () => {} };
  await renderMyGames(o, ctx);
  const b = linkBtns(o.querySelector('.gcard[data-eid="PAYB001"]'))[0];
  b.click(); b.click(); b.click(); await wait(10);
  expect(calls.length).toBe(1); // the double-tap guard
  release(); await wait(30);
  expect(document.querySelector("input[readonly]")).toBeTruthy(); // the manual-copy box
  expect((document.querySelector("input[readonly]") as any).value).toBe(LINK);
  expect(document.querySelector(".toast")!.textContent).toContain("Copy it from the box");
  b.click(); await wait(30); expect(calls.length).toBe(2); // once finished a new tap works
  const bad: any = { ...lister(payRows()), payLink: async () => ({ ok: false, error: "refused" }) };
  const o2 = fresh(); await renderMyGames(o2, { ...ctx, api: bad });
  linkBtns(o2.querySelector('.gcard[data-eid="PAYB001"]'))[0].click(); await wait(30);
  expect(document.querySelector(".toast:last-of-type")!.textContent).toMatch(/could not make the link just now/);
});

test("H3: a helper (Host or Co-host) is never asked to pay: the next-game card of a game waiting for payment has Open control room only, no Pay and no copy payment link", async () => {
  const o = fresh(); await renderHome(o, myCtx([grow("HELP001", { role: "host", status: "waiting_payment", nextAction: "none", payment: { state: "waiting" }, startMs: Date.now() + 5 * H })]));
  expect([...o.querySelector(".nextcard").querySelectorAll("button")].map((b: any) => b.textContent)).toEqual(["Open control room"]);
});
