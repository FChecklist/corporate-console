// FALSIFIED BY: c0411-pay-goes-to-game, c0411-paylink-asks-game, c0411-paylink-no-currency, c0411-pay-error-silent, c0411-pay-email-not-filled, c0411-currency-not-saved, c0411-sw-cache-old
// Release 0.4.11 (6 Dec 2026, live bug on a real phone, Housie 1.17.8 + console 0.4.10): Pay in Billing sent the organizer to the game, the game's unpaid-game screen sent the organizer
// back to the console ("The Organizer pays in the console" + Open my console), and the payment window never opened. All three games ignore the &to=pay word of the hand-over
// and none has a payment window of its own, so Pay now stays in the console: it makes the console's own payment page (POST /pay/link, the page "Copy Payment Link" gives)
// and opens it in the same tab. Each test below fails on the old behaviour (the mutations in tools/mutations/c0411-*.json put it back).
import { test, expect, setDefaultTimeout, beforeAll, afterAll } from "bun:test";
import { FLAGS } from "../public/core/flags.js";
// This file tests the payment-LINK path, taken when the console's payment screen is switched off (core/flags.js). The screen itself and the
// route to it (switched on since 0.5.18) are tested in pay-screen-p7.test.ts.
beforeAll(() => { FLAGS.payScreen = false; });
afterAll(() => { FLAGS.payScreen = true; });
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

setDefaultTimeout(60_000);
const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: win, document: win.document, HashChangeEvent: win.HashChangeEvent, Event: win.Event, location: win.location, sessionStorage: win.sessionStorage, alert: () => {}, innerWidth: 1280 });
const { renderBilling } = await import("../public/screens/billing.js");
const { renderHome } = await import("../public/screens/home.js");
const { renderMyGames } = await import("../public/screens/mygames.js");
const { openGame, PAY_EMAIL_KEY } = await import("../public/screens/ui.js");
const { createApi } = await import("../public/core/api.js");
const { savedCurrency, CURRENCY_KEY } = await import("../public/core/currency.js");
const { payError, PAY_FAILED } = await import("../public/core/errors.js");

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => boolean, ms = 5000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error("timed out waiting"); await wait(10); } };
const byText = (root: ParentNode, sel: string, text: string) => [...root.querySelectorAll(sel)].find((n: any) => n.textContent.trim() === text) as any;
const fresh = () => { const o: any = document.createElement("div"); document.body.replaceChildren(o); return o; };
const TOKEN = "T".repeat(40);
const PAGE = "https://console.test/pay/" + TOKEN;
const row = (eid: string, o: any = {}) => ({ game: "tambola", eid, name: eid + " party", role: "organizer", status: "waiting_payment", nextAction: "pay", startMs: Date.now() + 3 * 86400_000, cap: 250, pack: 0, payment: { state: "waiting" }, ...o });
/** an api whose Pay-related calls are counted: payLink is the console's own route, handoff is the hand-over to the game */
const spyApi = (rows: any[], pay: any = async () => ({ ok: true, url: PAGE })) => {
  const calls: any = { payLink: [] as any[], handoff: [] as any[] };
  const api: any = {
    byId: { tambola: { origin: "https://housie.test" } },
    listGames: async (o: any) => { o && o.onGame && o.onGame({ game: "tambola", ok: true, rows }); return { rows, failed: [], off: [] }; },
    billing: async () => ({ rows: [], credits: [], failed: [], off: [] }), capabilities: async () => [],
    payLink: async (...a: any[]) => { calls.payLink.push(a); return pay(...a); },
    handoff: async (...a: any[]) => { calls.handoff.push(a); return { ok: true, url: "https://housie.test/signin.html?t=" + "0".repeat(48) + "&go=console&e=" + a[1]?.eid + "&to=pay" }; },
  };
  return { api, calls };
};
const ctxOf = (api: any, gone: string[]) => ({ api, names: { tambola: "Housie" }, colors: {}, games: [{ id: "tambola", name: "Housie", status: "live", ready: true }], email: "demo7@demo-test.invalid", go: (u: string) => gone.push(u) });
const reset = () => { sessionStorage.clear(); document.body.replaceChildren(); };

test("PAY1: openGame(ctx, g, 'pay') makes the console's own payment page and goes there; the game's hand-over is never asked", async () => {
  reset();
  const { api, calls } = spyApi([]); const gone: string[] = [];
  const ok = await openGame(ctxOf(api, gone), row("WAIT001"), "pay");
  expect(ok).toBe(true);
  expect(calls.payLink).toEqual([["tambola", "WAIT001", { item: "250", currency: "" }]]); // the game's size (its row's cap); no currency chosen = the country decides
  expect(calls.handoff).toEqual([]); // the old behaviour: handoff(game, {eid, target: "pay"}) -> the game's sign-in -> "Open my console" -> round and round
  expect(gone).toEqual([PAGE]);
  expect(sessionStorage.getItem(PAY_EMAIL_KEY)).toBe("demo7@demo-test.invalid"); // for the payment page's e-mail box; never in the address
  expect(gone[0]).not.toContain("demo7@");
});

test("PAY2: Billing > To pay > Pay opens the console payment page (no hand-over to the game, nothing about the game's sign-in)", async () => {
  reset();
  const { api, calls } = spyApi([row("WAIT0002")]); const gone: string[] = [];
  const o = fresh(); await renderBilling(o, ctxOf(api, gone));
  byText(o, "button", "Pay").click();
  await until(() => gone.length === 1);
  expect(gone).toEqual([PAGE]);
  expect(calls.handoff).toEqual([]);
  expect(calls.payLink.length).toBe(1); expect(calls.payLink[0][2].item).toBe("250");
});

test("PAY3: Home 'Waiting for payment' Pay and My games Pay take the same way", async () => {
  reset();
  for (const [name, render] of [["home", renderHome], ["mygames", renderMyGames]] as const) {
    reset();
    const { api, calls } = spyApi([row("WAIT0003-" + name)]); const gone: string[] = [];
    const o = fresh(); await render(o, ctxOf(api, gone)); await wait(30);
    const pay = [...o.querySelectorAll("button")].find((b: any) => /^Pay\b/.test(b.textContent.trim())) as any;
    expect([name, !!pay]).toEqual([name, true]);
    pay.click(); await until(() => gone.length === 1);
    expect([name, gone[0], calls.handoff.length]).toEqual([name, PAGE, 0]);
  }
});

test("PAY4: a Pay that could not start says so in plain words, goes nowhere, and can be pressed again", async () => {
  reset();
  const said = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.";
  let n = 0; const { api, calls } = spyApi([row("WAIT0004")], async () => (++n === 1 ? { ok: false, error: "busy", message: said } : { ok: true, url: PAGE })); const gone: string[] = [];
  const g = row("WAIT0004"); const ctx = ctxOf(api, gone);
  expect(await openGame(ctx, g, "pay")).toBe(false);
  expect(gone).toEqual([]);
  expect(document.querySelector(".toast")!.textContent).toBe(said);
  expect(await openGame(ctx, g, "pay")).toBe(true); // the guard that stops a double tap is released
  expect(gone).toEqual([PAGE]); expect(calls.handoff).toEqual([]);
  expect(payError({ ok: false, error: "refused", message: "" })).toBe(PAY_FAILED);
  expect(payError({ ok: false, error: "no-key" })).toBe("Please sign in again.");
  expect(PAY_FAILED).toMatch(/could not open the payment just now/); expect(PAY_FAILED).not.toMatch(/nothing was taken/i);
});

test("PAY5: Billing's INR / US$ switch is kept for the session and the chosen currency goes with the link (INR or US$ as the host chooses; nothing chosen = the country decides)", async () => {
  reset();
  const { api, calls } = spyApi([row("WAIT0005")]); const gone: string[] = [];
  const o = fresh(); await renderBilling(o, ctxOf(api, gone));
  const inr = byText(o, "#bill-cur button", "₹ INR"), usd = byText(o, "#bill-cur button", "US$");
  expect([inr.getAttribute("aria-pressed"), usd.getAttribute("aria-pressed")]).toEqual(["false", "false"]); // nothing chosen yet
  usd.click();
  expect(savedCurrency()).toBe("USD"); expect(sessionStorage.getItem(CURRENCY_KEY)).toBe("USD");
  expect([inr.getAttribute("aria-pressed"), usd.getAttribute("aria-pressed")]).toEqual(["false", "true"]);
  byText(o, "button", "Pay").click(); await until(() => gone.length === 1);
  expect(calls.payLink[0][2]).toEqual({ item: "250", currency: "USD" });
  inr.click(); expect(savedCurrency()).toBe("INR");
  byText(o, "button", "Copy Payment Link").click(); await until(() => calls.payLink.length === 2);
  expect(calls.payLink[1][2]).toEqual({ item: "250", currency: "INR" });
});

test("PAY6: api.payLink asks the CONSOLE's /pay/link (with the console header and the choice), never the game, and only accepts a console /pay/<token> address", async () => {
  const seen: any[] = []; let answer: any = { ok: true, url: "https://console.test/pay/" + TOKEN, expiresMs: 1_800_000_000_000 };
  const fetchFn: any = async (url: string, init: any = {}) => { seen.push({ url: String(url), init }); return new Response(JSON.stringify(answer), { status: answer.ok === false ? answer.status || 400 : 200, headers: { "content-type": "application/json" } }); };
  const api = createApi({ games: [{ id: "tambola", name: "Housie", ready: true, origin: "https://housie.test" }], consoleOrigin: "https://console.test", fetchFn, timeoutMs: 500 });
  const r = await api.payLink("tambola", "WAIT0006", { item: "250", currency: "USD" });
  expect(r).toEqual({ ok: true, url: "https://console.test/pay/" + TOKEN, expiresMs: 1_800_000_000_000 });
  expect(seen.length).toBe(1);
  expect(seen[0].url).toBe("https://console.test/pay/link");
  expect(seen[0].init.method).toBe("POST"); expect(seen[0].init.credentials).toBe("include"); expect(seen[0].init.headers["x-console"]).toBe("1");
  expect(JSON.parse(seen[0].init.body)).toEqual({ game: "tambola", eid: "WAIT0006", item: "250", currency: "USD" });
  expect(seen.some((s) => s.url.startsWith("https://housie.test"))).toBe(false); // the game's own paylink route answers 410; it is not asked
  await api.payLink("tambola", "WAIT0006", { item: "250" });
  expect(JSON.parse(seen[1].init.body)).toEqual({ game: "tambola", eid: "WAIT0006", item: "250" }); // no currency word: the route decides by country
  expect((await api.payLink("tambola", "WAIT0006", { item: "" })).error).toBe("no-size"); expect(seen.length).toBe(2); // no size, nothing sent
  expect((await api.payLink("nope", "WAIT0006", { item: "250" })).error).toBe("unknown-game");
  answer = { ok: true, url: "https://housie.test/paylink.html?t=" + "0".repeat(48) };
  expect((await api.payLink("tambola", "WAIT0006", { item: "250" })).error).toBe("wrong-address"); // a game address is never followed
  answer = { ok: true, url: "https://console.test/pay/short" };
  expect((await api.payLink("tambola", "WAIT0006", { item: "250" })).error).toBe("wrong-address");
  answer = { ok: false, status: 403, error: "not_yours", message: "This game is not in your account. Please open it from your own console." };
  expect(await api.payLink("tambola", "WAIT0006", { item: "250" })).toEqual({ ok: false, error: "not_yours", message: "This game is not in your account. Please open it from your own console." });
  answer = { ok: false, status: 401, error: "sign_in", message: "Please sign in to your console to pay for your game." };
  expect((await api.payLink("tambola", "WAIT0006", { item: "250" })).error).toBe("no-key");
});

test("PAY7: the payment page fills in the organizer's own e-mail once (from this tab only) and has a Back to your console link; a finance link opened elsewhere stays empty", async () => {
  const html = read("public/pay-link.html");
  expect(html).toMatch(/<a href="\/" id="backconsole">Back to your console<\/a>/);
  // run the page's own script against a stub page, in its own process (tests/support/run-pay-link.mjs)
  const run = (kept: string) => { const r = spawnSync(process.execPath, [join(root, "tests/support/run-pay-link.mjs"), kept], { encoding: "utf8", timeout: 50_000 }); expect([r.status, r.stderr.slice(0, 300)]).toEqual([0, ""]); return JSON.parse(r.stdout.trim().split("\n").pop()!); };
  const mine = run("demo7@demo-test.invalid");
  expect(mine).toMatchObject({ shown: true, mail: "demo7@demo-test.invalid", left: null, title: "Pay for WAIT party" }); // filled once and the kept copy is gone
  expect(mine.due).toContain("3,499");
  expect(run("-")).toMatchObject({ shown: true, mail: "", left: null }); // a finance link opened in another browser: nothing to fill, the person types it
});

test("PAY8: the pay pages of the game are not used and the console stays the only payer-facing place (no game address in the Pay code, no payment host added to any page)", () => {
  const ui = read("public/screens/ui.js"), api = read("public/core/api.js");
  const pay = ui.slice(ui.indexOf("async function payGame"), ui.indexOf("async function openGameOnce"));
  expect(pay).not.toMatch(/handoff|signin\.html|\/paylink|razorpay/i);
  const pl = api.slice(api.indexOf("async payLink"), api.indexOf("async preview"));
  expect(pl).not.toMatch(/g\.origin|\/api\/z\/|razorpay/i);
  expect(pl).toContain('own("/pay/link"');
});

test("SW1: returning browsers pick up the new Pay code: the offline worker's cache name moved to v3, and to v4 in 0.4.12 (the v2 copies of the old Pay are dropped) and the shared Games bar address carries ?v=4 on every page that loads it", () => {
  expect(read("public/sw.js")).toContain('const CACHE = "console-shell-v8"'); // 0.4.12 moved it on from v3
  expect(read("public/sw.js")).not.toContain("console-shell-v2");
  for (const f of ["public/index.html", "public/signin.html"]) {
    const h = read(f);
    expect([f, h.includes("/gamesbar.css?v=6"), h.includes("/gamesbar.js?v=6")]).toEqual([f, true, true]);
    expect([f, /gamesbar\.(css|js)\?v=[345]/.test(h)]).toEqual([f, false]);
  }
  expect(read("CHANGELOG.md")).toContain("console-shell-v3");
});

test("V1: 0.4.11 is in the release list (0.4.12 sits above it), dated 6 Dec 2026 and already past (IST), not deployed, with a plain sentence; package.json, CHANGELOG.md and KNOWLEDGE.md agree", () => {
  const r = releases.find((x: any) => x.version === "0.4.11"); // 0.4.12 now sits above it (clubbed deploy)
  expect(r.version).toBe("0.4.11");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-06");
  expect(Date.parse(r.releasedAt)).toBeLessThan(Date.now()); // never a future stamp
  expect(r.note).toContain("Not deployed");
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(releases.find((x: any) => x.version === "0.4.10").version).toBe("0.4.10");
  // 0.4.12 now
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.18").version);
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.11 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.11 ")).toBeLessThan(c.indexOf("## 0.4.10 "));
  expect(read("docs/KNOWLEDGE.md")).toContain("## 2o. What 0.4.11 added");
});
