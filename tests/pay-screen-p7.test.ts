// FALSIFIED BY: p7-switch-on, p7-claim-dropped, p7-double-press, p7-payee-changed, p7-reopen-button
// P7: the console's payment screen, built and SWITCHED OFF (public/core/flags.js). The whole screen is driven here against a test double:
// the real pay routes (functions/_lib/pay-core.ts) over a fake Moneypenny and a fake game. No real Moneypenny, game, order or money.
import { test, expect, afterEach } from "bun:test";
import { readFileSync, mkdtempSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Window } from "happy-dom";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePay, MSG } from "../functions/_lib/pay-core";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";
import { build } from "../build.mjs";
import { FLAGS } from "../public/core/flags.js";
import { createApi } from "../public/core/api.js";
import { renderPay, CLAIM, NOTNOW, PAID, NO_INVOICE } from "../public/screens/pay.js";
import { PAYEE } from "../public/screens/billing.js";

const CONSOLE = "https://console.test", SID = "a".repeat(64);
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const realFetch = globalThis.fetch;
const win = new Window({ url: "http://localhost/" });
const g = globalThis as any;
Object.assign(g, { window: win, document: win.document, location: win.location, localStorage: win.localStorage, sessionStorage: win.sessionStorage, HashChangeEvent: win.HashChangeEvent });

let stopWorld = () => {};
afterEach(() => { win.location.hash = "#/home"; win.dispatchEvent(new win.HashChangeEvent("hashchange")); win.localStorage.clear(); win.sessionStorage.clear(); win.document.body.textContent = ""; stopWorld(); stopWorld = () => {}; });

async function world(o: { flag?: boolean; credits?: number; invoice?: string | null } = {}) {
  const ctx = await makeCtx(), h = await makeHost(); seed(h); h.env.CONSOLE_PUBKEYS = "k1:" + ctx.publicB64u;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => (await handleConsole(h.adapter, req, h.env)) ?? new Response("{}", { status: 404 }) });
  stopWorld = () => server.stop(true);
  h.origin = `http://127.0.0.1:${server.port}`; h.env.PUBLIC_ORIGIN = h.origin;
  const { db, raw } = makeD1(MIGRATIONS);
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey)))), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: h.origin }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: o.flag === false ? "0" : "1" } as any;
  const fake = makeFakeMoneypenny({ catalogue: [{ product: "bingo", item: "250", credits: 5000 }] });
  const alice = ctx.people.alice;
  raw.query("INSERT INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(alice.sub, await sealText(env, alice.email), h.clock.ms, h.clock.ms, h.clock.ms);
  raw.query("INSERT INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), alice.sub, h.clock.ms, h.clock.ms, h.clock.ms + 86400_000);
  if (o.credits) fake.give(alice.email, o.credits);
  const paths: string[] = [], hooks: { override?: (path: string) => Response | null } = {};
  // the screen's own api, with the console's origin answered by the real pay routes
  const fetchFn = async (url: string, init: any = {}) => {
    const u = new URL(url); paths.push(u.pathname);
    const forced = hooks.override?.(u.pathname); if (forced) return forced;
    return handlePay(new Request(url, { method: init.method, body: init.body, headers: { ...init.headers, origin: CONSOLE, cookie: "cbsess=" + SID } }), env, h.clock.ms, { mnp: fake.mnp, fetch: realFetch });
  };
  const games = [{ id: "bingo", name: "Bingo", ready: true, origin: "https://bingo.test" }];
  const api = createApi({ games, consoleOrigin: CONSOLE, fetchFn });
  const rows = o.invoice === null ? [] : [{ game: "bingo", eid: "WAIT001", gameName: "Friday game", status: "paid", amountMinor: 0, currency: "INR", invoice: o.invoice ?? "/api/invoice/inv_" + "0123456789abcdef".repeat(2) }];
  api.billing = (async () => ({ rows, credits: [], failed: [] })) as any;
  const outlet = win.document.createElement("div"); win.document.body.append(outlet);
  win.location.hash = "#/pay/bingo/WAIT001/250";
  const open = (item = "250", eid = "WAIT001") => renderPay(outlet as any, { api, names: { bingo: "Bingo" } } as any, { game: "bingo", eid, item });
  return { env, fake, api, outlet, open, paths, hooks, alice, h };
}
const $ = (id: string) => win.document.getElementById(id) as any;
const txt = (id: string) => $(id)?.textContent ?? null;
const until = async (f: () => unknown) => { for (let i = 0; i < 300; i++) { if (f()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error("timed out: " + win.document.body.textContent); };
const clean = () => {
  const t = win.document.body.textContent!;
  expect(/\bRs\.?\s?\d|\bRs\b|\bUSD\b/.test(t)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(t.replaceAll("US$", ""))).toBe(false); // third person
  expect(win.document.querySelectorAll('input[type="checkbox"]').length).toBe(0);
  expect([...win.document.querySelectorAll("button")].some((b) => /accept|agree/i.test(b.textContent!))).toBe(false);
};

test("the switch is OFF, and the route that draws the screen asks it", async () => {
  expect(FLAGS.payScreen).toBe(false);
  expect(readFileSync(new URL("../public/core/boot.js", import.meta.url), "utf8")).toContain('if (first === "pay" && FLAGS.payScreen)');
});

test("switched off, the built console shows Home at #/pay/... and calls no pay route", async () => {
  const out = mkdtempSync(join(tmpdir(), "p7-"));
  build({ env: "preview", out });
  const boot = await import(join(out, "core/boot.js").replace(/\\/g, "/"));
  const calls: string[] = [];
  boot.app.signedIn = true; boot.app.email = "demo5@demo-test.invalid";
  boot.app.api = new Proxy({ byId: {}, payScreen: async () => { calls.push("payScreen"); return { status: 200, j: null }; } } as any, { get: (t, k: string) => t[k] ?? (async () => { calls.push(k); return { ok: false, rows: [], cards: [], credits: [], failed: [], results: [] }; }) });
  const root = win.document.createElement("div"); win.document.body.append(root);
  g.navigator ??= win.navigator; g.history ??= win.history; g.CustomEvent ??= win.CustomEvent;
  win.location.hash = "#/pay/bingo/WAIT001/250";
  const before = g.fetch; g.fetch = async () => new Response("{}");
  try { await boot.mount(root, JSON.parse(readFileSync(join(out, "copy/en.json"), "utf8")), "laptop"); } finally { g.fetch = before; }
  expect(root.querySelector("#pay-body")).toBeNull();
  expect(calls).toContain("listGames"); // Home's own look
  expect(calls).not.toContain("payScreen");
});

test("order: Moneypenny credits, IT Services as payee, ₹ then US$; no tick box and no Accept button", async () => {
  const w = await world({ credits: 6000 });
  await w.open();
  expect(txt("pay-cost")).toContain("5,000 Moneypenny credits (₹");
  expect(txt("pay-have")).toBe("6,000 credits");
  expect(txt("pay-need")).toBeNull();
  expect(txt("pay-mcn")).toBe("5,000");
  expect(txt("pay-due")).toBeNull(); // the credits cover the price
  expect(txt("pay-order")).toContain("IT Services by Rajat Agarwal");
  expect(txt("pay-payee")).toBe(PAYEE);
  expect($("pay-now")).not.toBeNull();
  clean();
  (win.document.querySelector('#pay-cur [data-cur="USD"]') as any).click();
  await until(() => txt("pay-cost")?.includes("US$ "));
  expect(txt("pay-cost")).not.toContain("₹");
  expect(win.sessionStorage.getItem("cg-currency")).toBe("USD");
  clean();
});

test("US$ closed by the owner's switch: buying in US$ is refused with the server's words, no window opens, rupees still work", async () => {
  const w = await world({ credits: 1000 });
  await w.open();
  (win.document.querySelector('#pay-cur [data-cur="USD"]') as any).click();
  await until(() => txt("pay-cost")?.includes("US$ "));
  $("pay-buy").click();
  await until(() => txt("pay-note"));
  expect(txt("pay-note")).toBe(MSG.usdClosed);
  expect($("pay-iframe")).toBeNull();
  expect(win.localStorage.getItem("zf-cap:WAIT001")).toBeNull(); // nothing was sent: no "may have taken money" mark
  await until(() => $("pay-buy") && !$("pay-buy").disabled);
  (win.document.querySelector('#pay-cur [data-cur="INR"]') as any).click();
  await until(() => txt("pay-cost")?.includes("₹"));
  $("pay-buy").click();
  await until(() => $("pay-iframe"));
  clean();
});

test("pay with credits: one press sends one order; the result and the invoice show", async () => {
  const w = await world({ credits: 6000 });
  await w.open();
  const button = $("pay-now");
  button.click(); button.click(); // the same button twice, before the redraw replaces it
  await until(() => $("pay-invoice"));
  expect(w.paths.filter((p) => p === "/pay/pay").length).toBe(1);
  expect(txt("pay-done")).toBe(PAID);
  expect(txt("pay-invoice")).toContain("Paid with Moneypenny Credits, inv_89abcdef.");
  expect(win.document.querySelector("#pay-invoice a")!.getAttribute("href")).toStartWith("https://bingo.test/api/invoice/inv_");
  expect(w.h.raw.query("SELECT pay_state FROM engagement WHERE id='WAIT001'").get()).toBeTruthy();
  expect(win.localStorage.getItem("zf-cap:WAIT001")).toBeNull();
  clean();
});

test("no invoice listed (or an address that is not an invoice): the screen says so and makes no link", async () => {
  for (const invoice of [null, "https://evil.test/x"]) {
    const w = await world({ credits: 6000, invoice });
    await w.open(); $("pay-now").click();
    await until(() => $("pay-noinvoice"));
    expect(txt("pay-noinvoice")).toBe(NO_INVOICE);
    expect($("pay-invoice")).toBeNull();
    win.location.hash = "#/home"; win.dispatchEvent(new win.HashChangeEvent("hashchange")); win.document.body.textContent = ""; stopWorld();
  }
});

test("short of credits: the window opens on top, only the confirmed answer is Paid", async () => {
  const w = await world({ credits: 1000 });
  await w.open();
  expect(txt("pay-need")).toContain("Moneypenny credits (₹");
  expect(txt("pay-mcn")).toBe("5,000");
  expect(txt("pay-due")).toStartWith("₹");
  (win.document.querySelector('#pay-cur [data-cur="USD"]') as any).click();
  await until(() => txt("pay-due")?.startsWith("US$ "));
  expect(txt("pay-mcn")).toBe("5,000");
  (win.document.querySelector('#pay-cur [data-cur="INR"]') as any).click();
  await until(() => txt("pay-due")?.startsWith("₹"));
  $("pay-buy").click();
  await until(() => $("pay-iframe"));
  const orderId = [...w.fake.orders.keys()][0] as string;
  const frame = $("pay-iframe"), src = new URL(frame.src);
  const say = (data: unknown, origin = src.origin) => win.dispatchEvent(new win.MessageEvent("message", { data, origin, source: frame.contentWindow } as any));
  say({ t: "paid", resp: w.fake.windowAnswer(orderId) }, "https://evil.test"); // another origin is ignored
  expect($("pay-iframe")).not.toBeNull();
  say({ t: "paid", resp: w.fake.windowAnswer(orderId) });
  await until(() => $("pay-done"));
  expect($("pay-overlay")).toBeNull();
  expect(w.paths).toContain("/pay/confirm");
  clean();
});

test("a failed payment window shows only the claim sentence, the same as the server's; leaving the address closes everything", async () => {
  expect(CLAIM).toBe(MSG.claim);
  const w = await world({ credits: 1000 });
  await w.open(); $("pay-buy").click();
  await until(() => $("pay-iframe"));
  const frame = $("pay-iframe");
  win.dispatchEvent(new win.MessageEvent("message", { data: { t: "failed" }, origin: new URL(frame.src).origin, source: frame.contentWindow } as any));
  await until(() => txt("pay-note"));
  expect(txt("pay-note")).toBe(CLAIM);
  expect($("pay-done")).toBeNull();
  expect($("pay-again")).toBeNull(); // AUD-CON-03: no reopen button beside "do not pay again"
  expect($("pay-wait")).toBeNull();
  expect($("pay-buy").disabled).toBe(true); // no second purchase while the first is being looked for
  win.location.hash = "#/billing"; win.dispatchEvent(new win.HashChangeEvent("hashchange"));
  expect($("pay-overlay")).toBeNull();
});

test("a start call with no readable answer shows the claim sentence, and so does a reload where the quote fails", async () => {
  const w = await world({ credits: 6000 });
  await w.open();
  w.hooks.override = () => new Response("<html>edge error</html>", { status: 502 });
  $("pay-now").click();
  await until(() => txt("pay-err"));
  expect(txt("pay-err")).toBe(CLAIM);
  expect(win.localStorage.getItem("zf-cap:WAIT001")).toBe("1");
  win.location.hash = "#/home"; win.dispatchEvent(new win.HashChangeEvent("hashchange"));
  win.location.hash = "#/pay/bingo/WAIT001/250";
  await w.open();
  expect(txt("pay-err")).toBe(CLAIM);
});

test("Back while the window is open keeps it; closing it away from the page ends the screen", async () => {
  const w = await world({ credits: 1000 });
  await w.open(); $("pay-buy").click();
  await until(() => $("pay-iframe"));
  win.location.hash = "#/home"; win.dispatchEvent(new win.HashChangeEvent("hashchange"));
  expect($("pay-overlay")).not.toBeNull();
  $("pay-close").click();
  expect($("pay-overlay")).toBeNull();
});

test("after a reload while a payment is waiting: the claim words, not 'the window is open', and no buying", async () => {
  const w = await world({ credits: 1000 });
  await w.open(); $("pay-buy").click();
  await until(() => $("pay-iframe"));
  $("pay-close").click();
  win.location.hash = "#/home"; win.dispatchEvent(new win.HashChangeEvent("hashchange"));
  win.location.hash = "#/pay/bingo/WAIT001/250";
  await w.open();
  await until(() => txt("pay-note"));
  expect(txt("pay-note")).toBe(CLAIM);
  expect($("pay-wait")).toBeNull();
  expect($("pay-buy").disabled).toBe(true);
});

test("an unreadable answer to a press leaves no active button beside 'do not pay again'", async () => {
  const w = await world({ credits: 6000 });
  await w.open();
  w.hooks.override = (p) => (p === "/pay/pay" ? new Response("<html>edge error</html>", { status: 502 }) : null);
  $("pay-now").click();
  await until(() => txt("pay-note"));
  await until(() => $("pay-recheck"));
  expect(txt("pay-note")).toBe(CLAIM);
  expect($("pay-now").disabled).toBe(true);
});

test("a status check that fails once and then works takes its own words away", () => {
  const src = readFileSync(new URL("../public/screens/pay.js", import.meta.url), "utf8");
  expect(src).toContain("s.pollNote = true");
  expect(src).toContain("s.pollNote && !s.windowDone");
});

test("switched off, Pay still makes the payment link; the screen's address is used only when the switch is on", () => {
  const src = readFileSync(new URL("../public/screens/ui.js", import.meta.url), "utf8");
  expect(src).toContain("if (FLAGS.payScreen && size)");
  expect(FLAGS.payScreen).toBe(false);
});

test("the server's refusals keep their words: paying not open, not the organizer's game; a bad address asks nothing", async () => {
  const off = await world({ flag: false });
  await off.open();
  expect(txt("pay-err")).toBe(MSG.notOpen);
  expect($("pay-now")).toBeNull();
  off.paths.length = 0;
  win.location.hash = "#/pay/bingo/x/250"; win.dispatchEvent(new win.HashChangeEvent("hashchange"));
  await off.open("250", "x");
  expect(txt("pay-err")).toContain("could not be found");
  expect(off.paths).toEqual([]);
  stopWorld();
  win.location.hash = "#/home"; win.dispatchEvent(new win.HashChangeEvent("hashchange"));
  win.document.body.textContent = "";
  const w = await world({ credits: 6000 });
  win.location.hash = "#/pay/bingo/NOTMINE1/250"; // the screen ends itself when the address is another
  await w.open("250", "NOTMINE1");
  expect(txt("pay-err")).toBe(MSG.notYours);
  expect(txt("pay-err")).not.toBe(NOTNOW);
});
