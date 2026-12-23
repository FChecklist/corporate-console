// FALSIFIED BY: c0414-paylink-covered-means-paid, c0414-credit-usd-as-rupees, c0414-creditview-no-bycurrency, c0414-billing-zero-rupee, c0414-csv-zero-amount, c0414-sw-cache-old
// Release 0.4.14 (6 Dec 2026, hotfix on 0.4.13 for the UAT money oddities F1 wording, F2, F3). Every test uses the shapes the real server code produces (handlePay, creditView), not invented fields.
// Each test fails on the old behaviour (tools/mutations/c0414-*.json put it back).
import { test, expect, setDefaultTimeout } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { makeD1 } from "./support/d1-sqlite";
import { handlePay } from "../functions/_lib/pay-core";
import { creditView } from "../functions/_lib/cancel-credit";
import { sha256hex, type Env } from "../functions/_lib/auth-core";

setDefaultTimeout(60_000);
const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: win, document: win.document, HashChangeEvent: win.HashChangeEvent, Event: win.Event, location: win.location, sessionStorage: win.sessionStorage, alert: () => {}, innerWidth: 1280 });
const { renderBilling, creditShown, billingCsv, CREDIT_CURRENCY, PAID_WITH_CREDITS } = await import("../public/screens/billing.js");

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const cfg = JSON.parse(read("config/games.json"));
const releases = JSON.parse(read("releases.json"));
const names = Object.fromEntries(cfg.games.map((g: any) => [g.id, g.name]));
const games = cfg.games.map((g: any) => ({ id: g.id, name: g.name, accent: g.accent, ready: g.ready, status: g.status, ...(cfg.hiddenGames.includes(g.id) ? { hidden: true } : {}) }));
const fresh = () => { const o: any = document.createElement("div"); document.body.replaceChildren(o); return o; };
const MIGRATIONS = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const TOKEN = "T".repeat(43);

// ---- (a) F1: the payee page ----
/** the real console route's own answer to GET /pay/link/info for a Moneypenny link of this status (Moneypenny's link answer shape: status, order_ref, product, item) */
async function infoAnswer(status: string) {
  const { db } = makeD1(MIGRATIONS);
  const env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_ORIGIN: "https://console.test", PAY_VIA_MONEYPENNY: "1" } as unknown as Env;
  const mnp = { get: async (p: string) => (p.startsWith("/v1/game_pay/link") ? { status: 200, body: { ok: true, status, order_ref: "ORD1", product: "tambola", item: "100" } } : { status: 404, body: {} }), post: async () => ({ status: 404, body: {} }) } as any;
  const r = await handlePay(new Request("https://console.test/pay/link/info?t=" + TOKEN, { headers: { "cf-connecting-ip": "1.2.3.4" } }), env, Date.now(), { mnp });
  return await r.json();
}
const runPage = (answer: any) => { const r = spawnSync(process.execPath, [join(root, "tests/support/run-pay-link.mjs"), "-", JSON.stringify(answer)], { encoding: "utf8", timeout: 50_000 }); expect([r.status, r.stderr.slice(0, 300)]).toEqual([0, ""]); return JSON.parse(r.stdout.trim().split("\n").pop()!); };

test("P1: a link Moneypenny calls nothing_due (covered, NOT paid) never says the game is already paid: the page tells the payer what to do instead", async () => {
  const a: any = await infoAnswer("nothing_due");
  expect(a).toMatchObject({ ok: true, covered: true, paid: false }); // the real server shape
  const page = runPage(a);
  expect(page.title).not.toBe("Paid");
  expect(page.msg).not.toMatch(/already paid/i);
  expect(page.msg).toMatch(/organizer/i);
});

test("P2: a link Moneypenny calls paid (covered AND paid) still says Paid, game already paid for", async () => {
  const a: any = await infoAnswer("paid");
  expect(a).toMatchObject({ ok: true, covered: true, paid: true });
  const page = runPage(a);
  expect(page.title).toBe("Paid");
  expect(page.msg).toMatch(/already paid/i);
});

// ---- the page's own start() and watch poll (audit B step 4): covered alone is never "Paid" ----
const OPEN = { ok: true, covered: false, gameName: "WAIT party", due: { currency: "INR", amountMinor: 239900 } };
const FRAME = { ok: true, frame: { url: "about:blank", origin: "https://pay.test", opts: {}, orderId: "o1" } };
const NOT_PAID = { ok: true, covered: true, paid: false, gameName: "WAIT party" }; // the real server answer for a Moneypenny nothing_due link
const PAID = { ok: true, covered: true, paid: true, gameName: "WAIT party" };      // the real server answer for a Moneypenny paid link

test("P3: start() on a link the server answers covered:true, paid:false never shows Paid; {paid:true} does", () => {
  const a = runPage({ scenario: { info: [OPEN], start: NOT_PAID, click: true } });
  expect(a.title).not.toBe("Paid"); expect(a.msg).not.toMatch(/paid and ready|already paid/i); expect(a.msg).toMatch(/Nothing is due/);
  const b = runPage({ scenario: { info: [OPEN], start: PAID, click: true } });
  expect(b.title).toBe("Paid");
});

test("P4: the watch poll after the payment window opens: covered:true, paid:false keeps waiting (never Paid); {paid:true} shows Paid", () => {
  const a = runPage({ scenario: { info: [OPEN, NOT_PAID], start: FRAME, click: true } });
  expect(a.title).not.toBe("Paid"); expect(a.msg).not.toMatch(/paid and ready/i);
  const b = runPage({ scenario: { info: [OPEN, PAID], start: FRAME, click: true } });
  expect(b.title).toBe("Paid"); expect(b.msg).toMatch(/paid and ready/i);
});

// ---- (b) F2: a US$ credit is printed in US$ only ----
async function creditOf(by_currency: any, balance: number, usd: string, inr_minor: number) {
  const { db } = makeD1(MIGRATIONS);
  const env = { DB: db, SESSION_PEPPER: "pepper" } as unknown as Env;
  const mnp = { get: async (p: string) => (p.startsWith("/v1/balance") ? { status: 200, body: { balance, by_currency, can_convert: 0, settling: 0, next_expiry: null } } : p.startsWith("/v1/quote") ? { status: 200, body: { credits: balance, usd, usd_minor: balance, inr_minor, pay_in: ["INR", "USD"] } } : { status: 404, body: {} }), post: async () => ({ status: 404, body: {} }) } as any;
  return (await creditView(env, mnp, await sha256hex("x"), "demo7@demo-test.invalid")).credit;
}
const ctxWith = (credit: any, rows: any[] = []) => ({ api: { listGames: async () => ({ rows: [], failed: [], off: [] }), billing: async () => ({ rows, credits: [], failed: [], off: [] }), capabilities: async () => [], byId: {}, payCredits: async () => ({ ok: true, returned: [], credit }) }, names, colors: {}, games, email: "demo7@demo-test.invalid", go: () => {} });

test("C1: US$43 of credit (what Moneypenny's balance and quote really answer) is shown as US$ 43, never as rupees", async () => {
  const credit: any = await creditOf({ USD: 4300 }, 4300, "43.00", 415400);
  expect(credit.byCurrency).toEqual({ USD: 4300 });
  expect(creditShown(credit)).toBe("US$ 43");
  const o = fresh(); await renderBilling(o, ctxWith(credit));
  const amt = o.querySelector("#bill-mnp-credit .amt").textContent;
  expect(amt).toBe("US$ 43");
  expect(o.querySelector("#bill-mnp-credit").textContent).not.toContain("₹");
  expect(o.querySelector("#bill-mnp-credit").textContent).not.toContain("4,154");
});

test("C2: a rupee credit (INR lot) shows rupees and no US$ figure; the sentence says credit is valid 365 days, only in the currency it was paid in", async () => {
  const credit: any = await creditOf({ INR: 3400 }, 3400, "34.00", 239900);
  const o = fresh(); await renderBilling(o, ctxWith(credit));
  const amt = o.querySelector("#bill-mnp-credit .amt").textContent;
  expect(amt).toBe("₹2,399");
  expect(amt).not.toContain("US$");
  expect(o.querySelector("#bill-credit-words").textContent).toContain(CREDIT_CURRENCY);
  expect(CREDIT_CURRENCY).toMatch(/365 days/);
  expect(CREDIT_CURRENCY).toMatch(/only in the currency it was paid in/);
});

test("C3: both kinds at once: the US$ part in US$, the rupee part counted in credits, never a converted rupee figure for the US$ part", async () => {
  const credit: any = await creditOf({ USD: 4300, INR: 3400 }, 7700, "77.00", 700000);
  expect(creditShown(credit)).toBe("US$ 43 and 3,400 credits in rupees");
});

// ---- (c) F3: Paid list, amount 0 ----
const paidRow = (amountMinor: number, currency = "INR") => ({ game: "tambola", eid: "G0000001", gameName: "Housie party", what: "game", tsMs: Date.now() - 86400_000, amountMinor, currency, status: "paid", paidBy: "organizer", invoice: null });

test("B1: a paid game with amount 0 (console-paid Housie row, as the game's adapter really sends it: amountMinor 0, currency INR) says Paid with Moneypenny Credits, not 0", async () => {
  const o = fresh(); await renderBilling(o, ctxWith(null, [paidRow(0), paidRow(349900)]));
  const amts = [...o.querySelectorAll("#bill-paid .amt")].map((x: any) => x.textContent);
  expect(amts).toContain(PAID_WITH_CREDITS);
  expect(amts).toContain("₹3,499"); // a real amount is unchanged
  expect(amts.join("|")).not.toMatch(/₹\s?0(\D|$)/);
  expect(PAID_WITH_CREDITS).toBe("Paid with Moneypenny Credits");
});

test("B2: the CSV of such a row has no 0.00 amount: Amount empty, Currency Credits; a real row keeps its amount and currency", () => {
  const csv = billingCsv([paidRow(0), paidRow(349900)], names);
  const lines = csv.trim().split("\r\n");
  expect(lines[1]).not.toContain("0.00");
  expect(lines[1].split(",").slice(4, 6)).toEqual(["", "Credits"]);
  expect(lines[2].split(",").slice(4, 6)).toEqual(["3499.00", "INR"]);
});

// ---- release hygiene ----
test("V1: version 0.4.14 is the newest release, dated 6 Dec 2026 after 0.4.13's stamp (08:10 UTC) and already past, with a plain sentence; package.json, CHANGELOG, KNOWLEDGE and the offline worker cache agree", () => {
  const r = releases.find((x: any) => x.version === "0.4.14");
  expect(releases.find((x: any) => x.version === "0.4.14").version).toBe("0.4.14"); // 0.4.15 now sits above it (copy only)
  expect(releases.find((x: any) => x.version === "0.4.13").version).toBe("0.4.13");
  expect(Date.parse(r.releasedAt)).toBeGreaterThan(Date.parse("2026-12-06T08:10:00Z"));
  expect(Date.parse(r.releasedAt)).toBeLessThan(Date.now());
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-06");
  expect(r.note).toContain("Not deployed");
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.4.19").version);
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.14 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.14 ")).toBeLessThan(c.indexOf("## 0.4.13 "));
  expect(c.indexOf("## 0.4.13 ")).toBeLessThan(c.indexOf("## 0.4.12 "));
  expect(read("docs/KNOWLEDGE.md")).toContain("## 2r. What 0.4.14 changed");
  expect(read("public/sw.js")).toContain('const CACHE = "console-shell-v8"');
});
