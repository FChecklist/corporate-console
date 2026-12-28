// FALSIFIED BY: cancel-credit-no-refund-call, cancel-credit-twice, cancel-credit-after-start, cancel-credit-unpaid, cancel-credit-lost-when-down, cancel-credit-not-shown, cancel-credit-starves, cancel-credit-no-recheck, cancel-credit-fault-silent, cancel-credit-orphan-due, cancel-credit-no-rate-limit, cancel-credit-part-paid
// Owner ruling of 5 Dec 2026: a paid game cancelled BEFORE it starts gets its payment back as Moneypenny Credits (365 days, ending at the end of the 365th day).
// The real console routes (pay-core.ts, cancel-credit.ts), the real bridge of a game behind a real port (fake-host), a fake Moneypenny (no money).
import { test, expect } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePay, CREDITS_PER_HOUR } from "../functions/_lib/pay-core";
import { handleStats } from "../functions/_lib/stats-core";
import { returnCancelled, lazyReturnCancelled, cancelledBeforeStart, CANCEL_CREDIT_WORDS } from "../functions/_lib/cancel-credit";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64);
const OWNER = "If a paid game is cancelled before its start, the payment comes back as Moneypenny Credits in the same currency, valid for at least 365 days from the day of cancellation; a wrong or double charge is refunded in full.";
const ASK = { game: "bingo", eid: "WAIT001", item: "250", price: 5000 };

async function world() {
  const ctx = await makeCtx();
  const h = await makeHost();
  seed(h);
  h.env.CONSOLE_PUBKEYS = "k1:" + ctx.publicB64u;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => (await handleConsole(h.adapter, req, h.env)) ?? new Response("{}", { status: 404 }) });
  h.origin = `http://127.0.0.1:${server.port}`; h.env.PUBLIC_ORIGIN = h.origin;
  const { db, raw } = makeD1(MIGRATIONS);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey));
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: h.origin }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: "1" } as any;
  const fake = makeFakeMoneypenny({ catalogue: [{ product: "bingo", item: "250", credits: 5000 }, { product: "bingo", item: "100", credits: 3400 }] });
  const alice = ctx.people.alice;
  raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(alice.sub, await sealText(env, alice.email), h.clock.ms, h.clock.ms, h.clock.ms);
  raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), alice.sub, h.clock.ms, h.clock.ms, h.clock.ms + 86400_000);
  const call = (method: string, path: string, body?: unknown) =>
    handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: h.origin, cookie: "cbsess=" + SID }, body: body === undefined ? undefined : JSON.stringify(body) }), env, h.clock.ms, { mnp: fake.mnp, fetch }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) as any }));
  const sweep = () => returnCancelled(env, h.clock.ms, { mnp: fake.mnp, fetch });
  const refundCalls = () => fake.state.calls.filter((c) => c === "POST /v1/refund").length;
  const cancel = (eid: string) => { h.raw.run("UPDATE engagement SET status='cancelled', next_action='none' WHERE id=?", [eid]); h.clock.ms += 30 * 60_000; }; // a game still on is looked at again on the next cron run (30 minutes)
  const payWait = async () => { fake.give(alice.email, 5000); const r = await call("POST", "/pay/pay", ASK); expect(r.json).toMatchObject({ ok: true, paid: true }); expect(fake.accounts.get(alice.email.toLowerCase())).toBe(0); };
  return { h, env, raw, fake, alice, call, sweep, refundCalls, cancel, payWait, stop: () => server.stop(true) };
}

test("a paid game cancelled before its start: exactly one refund (type order, the game's hold), the credits are back on the payer's Moneypenny account, and Billing shows them", async () => {
  const w = await world();
  try {
    await w.payWait();
    expect((await w.sweep()).returned).toBe(0); // not cancelled yet: nothing
    expect(w.refundCalls()).toBe(0);
    w.cancel("WAIT001");
    const r = await w.sweep();
    expect(r.returned).toBe(1);
    expect(w.refundCalls()).toBe(1);
    expect(w.fake.state.bodies.filter((b) => b.p === "/v1/refund").map((b) => b.b)).toEqual([{ type: "order", hold_id: "h_WAIT001" }]);
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(5000);
    expect(w.raw.query("SELECT state, credits FROM pay_refund WHERE order_ref='GAME-bingo-WAIT001'").get()).toEqual({ state: "returned", credits: 5000 });
    const c = await w.call("POST", "/pay/credits", {});
    expect(c.status).toBe(200);
    expect(c.json.returned).toEqual([expect.objectContaining({ game: "bingo", eid: "WAIT001", credits: 5000 })]);
    expect(c.json.credit).toEqual({ credits: 5000, usd: "50.00", inrMinor: 350000 }); // no account-wide date (audit 047-B M2)
    expect(c.json.words).toBe(OWNER);
    expect(JSON.stringify(c.json)).not.toContain(w.alice.email);
    expect(w.refundCalls()).toBe(1); // the Billing look did not ask again
  } finally { w.stop(); }
});

test("asked again and again (cron, pages, Billing): never a second refund", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    await w.sweep(); await w.sweep(); await w.call("POST", "/pay/credits", {}); w.h.clock.ms += 3 * 86400_000; await w.sweep();
    expect(w.refundCalls()).toBe(1);
    expect(w.fake.state.refunds.length).toBe(1);
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(5000);
    // the console's note lost (another database) but Moneypenny already returned it: the same request gets its first answer again (or nothing_to_return), nothing more comes back
    w.raw.run("DELETE FROM pay_refund");
    w.h.clock.ms += 6 * 3600_000; // returned credits are looked at again every 6 hours
    await w.sweep();
    expect(w.fake.state.refunds.length).toBe(1);
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(5000);
    expect((w.raw.query("SELECT state FROM pay_refund").get() as any).state).toBe("returned");
  } finally { w.stop(); }
});

test("no refund: a game cancelled after its start, a game still on, an unpaid game, a free game", async () => {
  const w = await world();
  try {
    await w.payWait();
    // the game says it was cancelled AFTER its start (cancelledMs >= startMs)
    const list = w.h.adapter.listGames;
    w.h.adapter.listGames = async (e: any, a: any) => { const r = await list(e, a); for (const g of r.games) if (g.eid === "WAIT001") g.cancelledMs = g.startMs + 1000; return r; };
    w.cancel("WAIT001");
    await w.sweep();
    expect(w.refundCalls()).toBe(0);
    w.h.adapter.listGames = list;
    // a paid game still on (ready, playing, finished, not started): nothing
    for (const s of ["ready", "playing", "finished", "not_started"]) { w.h.raw.run("UPDATE engagement SET status=? WHERE id='WAIT001'", [s]); await w.sweep(); }
    expect(w.refundCalls()).toBe(0);
    // an unpaid game: the console started a purchase (a note exists) but nothing was paid, then the game was cancelled
    w.h.raw.run("UPDATE engagement SET status='waiting_payment', pay_state='waiting' WHERE id='DRAFT01'");
    w.h.raw.run("UPDATE engagement SET cap=250 WHERE id='DRAFT01'");
    const b = await w.call("POST", "/pay/buy", { game: "bingo", eid: "DRAFT01", item: "250", price: 5000 });
    expect(b.json.ok).toBe(true);
    w.cancel("DRAFT01");
    await w.sweep();
    expect(w.refundCalls()).toBe(0);
    // a free game (Free up to 10 people) never passes the pay step: the console has no note, and the game's own cancelled card (CANC001) gets nothing
    expect(w.raw.query("SELECT COUNT(*) n FROM pay_order WHERE eid='CANC001'").get()).toEqual({ n: 0 });
    expect(w.refundCalls()).toBe(0);
    expect(w.fake.state.refunds).toEqual([]);
    expect(w.raw.query("SELECT COUNT(*) n FROM pay_refund").get()).toEqual({ n: 0 });
  } finally { w.stop(); }
});

test("Moneypenny down: nothing is lost, it is tried again later and returned once", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    w.fake.state.down = true; // Moneypenny does not answer at all
    expect((await w.sweep()).returned).toBe(0);
    w.fake.state.down = false;
    w.fake.state.refundFails = 1; // it answers the status, then the refund call fails
    const r1 = await w.sweep();
    expect([r1.returned, r1.due]).toEqual([0, 1]);
    expect((w.raw.query("SELECT state, tries FROM pay_refund").get() as any)).toEqual({ state: "due", tries: 1 });
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(0);
    await w.sweep(); // too soon: waits for its time
    expect(w.fake.state.refunds.length).toBe(0);
    w.h.clock.ms += 3 * 60_000;
    expect((await w.sweep()).returned).toBe(1);
    await w.sweep();
    expect(w.fake.state.refunds.length).toBe(1);
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(5000);
    // and the console's own pages run the same check, at most once every 10 minutes
    const env = w.env;
    expect(await lazyReturnCancelled(env, w.h.clock.ms, { mnp: w.fake.mnp, fetch })).not.toBe(null);
    expect(await lazyReturnCancelled(env, w.h.clock.ms + 60_000, { mnp: w.fake.mnp, fetch })).toBe(null);
    expect(w.fake.state.refunds.length).toBe(1);
  } finally { w.stop(); }
});

test("the game's card decides 'before start'; the pay step dark means nothing runs", async () => {
  expect(cancelledBeforeStart({ status: "cancelled", role: "organizer", startMs: 100 })).toBe(true);
  expect(cancelledBeforeStart({ status: "cancelled", role: "organizer", startMs: 100, cancelledMs: 99 })).toBe(true);
  expect(cancelledBeforeStart({ status: "cancelled", role: "organizer", startMs: 100, cancelledMs: 100 })).toBe(false);
  expect(cancelledBeforeStart({ status: "cancelled", role: "host", startMs: 100 })).toBe(false);
  expect(cancelledBeforeStart({ status: "finished", role: "organizer", startMs: 100 })).toBe(false);
  expect(cancelledBeforeStart(undefined)).toBe(false);
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    (w.env as any).PAY_VIA_MONEYPENNY = "0";
    expect(await w.sweep()).toEqual({ looked: 0, returned: 0, due: 0, skipped: 0, voided: 0, faults: 0, held: 0 });
    expect(w.refundCalls()).toBe(0);
  } finally { w.stop(); }
});

test("one sentence everywhere on this path: the owner's words, in Billing, the cancelled banner, the shared game screens and the server", async () => {
  expect(CANCEL_CREDIT_WORDS).toBe(OWNER);
  const win = new Window({ url: "http://localhost/" });
  Object.assign(globalThis, { window: win, document: win.document });
  const { renderBilling, NO_REFUND } = await import("../public/screens/billing.js");
  const { bannerFor } = await import("../public/core/status.js");
  expect(NO_REFUND).toBe(OWNER);
  expect(bannerFor("cancelled", { role: "organizer" }, "")).toContain(OWNER);
  expect(readFileSync(new URL("../packages/game-pack/zc-flow.js", import.meta.url), "utf8")).toContain(OWNER);
  // Billing "Your credit" shows the Moneypenny Credits (rupee sign, its expiry)
  const o = win.document.createElement("div"); win.document.body.replaceChildren(o);
  const api = { listGames: async () => ({ rows: [], failed: [] }), billing: async () => ({ rows: [], credits: [], failed: [] }), payCredits: async () => ({ ok: true, returned: [{ game: "bingo", eid: "WAIT001", credits: 5000, returnedMs: 1, validUntilMs: Date.UTC(2027, 11, 5, 18, 29, 59) }], credit: { credits: 5000, usd: "50.00", inrMinor: 350000 } }), byId: {} };
  await renderBilling(o as any, { api, names: { bingo: "Bingo" }, colors: {} });
  const li = o.querySelector("#bill-mnp-credit")!;
  expect(li.textContent).toContain("Your Moneypenny Credits"); // the whole Moneypenny Credits, labelled as such (audit 047-A L5)
  expect(li.textContent).toContain("₹3,500");
  expect(li.textContent).toContain("Bingo: valid until 5 Dec 2027"); // the returned credit's own date from Moneypenny
  expect(li.textContent).toContain("Came back from 1 cancelled game");
  expect(o.textContent!.split(OWNER).length - 1).toBe(1);
  expect(o.textContent).not.toMatch(/\bRs\b|\bfree\b/i);
});

// ---- audit 047-A, fix round 1 ----
const older = (w: any, n: number, sub: (i: number) => string) => { for (let i = 0; i < n; i++) w.raw.query("INSERT INTO pay_order(order_ref,email_hash,email_sealed,game,eid,item,state,created_ms) VALUES(?,?,?,?,?,?,?,?)").run(`GAME-bingo-OLD${String(i).padStart(4, "0")}`, sub(i), "x", "bingo", `OLD${String(i).padStart(4, "0")}`, "100", "told", w.h.clock.ms - 10 * 86400_000 - i); };

test("H1: 120 older paid notes (same organizer) do not hide a newer cancellation: cron and Billing return it", async () => {
  const w = await world();
  try {
    older(w, 120, () => w.alice.sub);
    await w.payWait(); w.cancel("WAIT001");
    for (let k = 0; k < 5; k++) { await returnCancelled(w.env, w.h.clock.ms, { mnp: w.fake.mnp, fetch }, { max: 100 }); w.h.clock.ms += 30 * 60_000; }
    await w.call("POST", "/pay/credits", {});
    expect(w.fake.state.refunds.length).toBe(1);
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(5000);
  } finally { w.stop(); }
});

test("H1: 150 other organizers' notes looked at in turn: within the Free plan's 50 outside calls a run, the newer cancellation is returned and every note gets its turn in 4 cron runs", async () => {
  const w = await world();
  try {
    older(w, 150, (i) => "f".repeat(60) + String(i).padStart(4, "0"));
    await w.payWait(); w.cancel("WAIT001");
    for (let k = 0; k < 4; k++) { await returnCancelled(w.env, w.h.clock.ms, { mnp: w.fake.mnp, fetch }, { max: 100 }); w.h.clock.ms += 30 * 60_000; } // 151 card lists at 45 a run: 4 runs
    expect(w.fake.state.refunds.length).toBe(1);
    expect((w.raw.query("SELECT COUNT(*) n FROM pay_check WHERE checked_ms IS NOT NULL").get() as any).n).toBe(151); // every note was really looked at
  } finally { w.stop(); }
});

test("H2/M1: a game moved to a new date before the refund call gets nothing (card read again; the 'due' row is parked as void)", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    w.fake.state.refundFails = 1;
    await w.sweep(); // row 'due'
    w.h.raw.run("UPDATE engagement SET status='ready' WHERE id='WAIT001'"); // moved to a new date: on again, still paid
    w.h.clock.ms += 5 * 60_000;
    await w.sweep();
    expect(w.fake.state.refunds.length).toBe(0);
    expect((w.raw.query("SELECT state FROM pay_refund").get() as any).state).toBe("void");
    // the card changes between the first look and the call: still nothing
    w.cancel("WAIT001");
    const list = w.h.adapter.listGames; let n = 0;
    w.h.adapter.listGames = async (e: any, a: any) => { const r = await list(e, a); if (n++ >= 1) for (const g of r.games) if (g.eid === "WAIT001") g.status = "ready"; return r; };
    w.h.clock.ms += 5 * 60_000;
    await w.sweep();
    expect(w.fake.state.refunds.length).toBe(0);
    expect((w.raw.query("SELECT state FROM pay_refund").get() as any).state).toBe("void");
    // cancelled again for real: now it comes back, once (on the next cron run)
    w.h.adapter.listGames = list;
    w.h.clock.ms += 30 * 60_000;
    await w.sweep();
    expect(w.fake.state.refunds.length).toBe(1);
  } finally { w.stop(); }
});

test("H2: a game back on AFTER its credits came back is a fault row the owner sees (GET /stats/pay-faults), and the cron says it loudly", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    await w.sweep();
    w.h.raw.run("UPDATE engagement SET status='ready' WHERE id='WAIT001'");
    w.h.clock.ms += 6 * 3600_000; // returned credits are looked at every 6 hours until a day after the start
    const r = await w.sweep();
    expect(r.faults).toBe(1);
    expect((w.raw.query("SELECT state, fault_ms FROM pay_refund").get() as any)).toEqual({ state: "reopened_after_return", fault_ms: w.h.clock.ms });
    expect((await w.sweep()).faults).toBe(0); // recorded once
    expect(w.fake.state.refunds.length).toBe(1);
    (w.env as any).STATS_OWNER_KEY = "owner-key-for-test";
    const no = await handleStats(new Request("https://console.test/stats/pay-faults"), w.env, w.h.clock.ms);
    expect(no.status).toBe(401);
    const f = await (await handleStats(new Request("https://console.test/stats/pay-faults", { headers: { "x-owner-key": "owner-key-for-test" } }), w.env, w.h.clock.ms)).json() as any;
    expect(f.faults).toEqual([expect.objectContaining({ game: "bingo", eid: "WAIT001", credits: 5000 })]);
    expect(JSON.stringify(f)).not.toContain(w.alice.email);
    expect(readFileSync(new URL("../apps/cron/src/index.ts", import.meta.url), "utf8")).toMatch(/r\.faults > 0\) console\.error/);
    expect(readFileSync(new URL("../functions/_lib/cron-core.ts", import.meta.url), "utf8")).toMatch(/cancelCredit\.faults > 0\) console\.error/);
  } finally { w.stop(); }
});

test("L1: a 'due' row whose note is gone is still tried again and returned", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    w.fake.state.refundFails = 1;
    await w.sweep();
    w.raw.run("DELETE FROM pay_order");
    w.h.clock.ms += 2 * 86400_000;
    await w.sweep();
    expect(w.fake.state.refunds.length).toBe(1);
    expect((w.raw.query("SELECT state FROM pay_refund").get() as any).state).toBe("returned");
  } finally { w.stop(); }
});

test("L5: Billing's credit look is limited per person per hour, like the other pay routes", async () => {
  const w = await world();
  try {
    for (let i = 0; i < CREDITS_PER_HOUR; i++) expect((await w.call("POST", "/pay/credits", {})).status).toBe(200);
    const r = await w.call("POST", "/pay/credits", {});
    expect([r.status, r.json.error]).toEqual([429, "slow"]);
  } finally { w.stop(); }
});

// ---- owner rulings 5 Dec 2026: "no refund applicable if payment not done"; 365 days from the cancellation, only for a complete payment ----
test("part paid or not paid: nothing comes back (a credit order still open, or Moneypenny not saying 'paid' with both flags)", async () => {
  const w = await world();
  try {
    // part paid: 2,000 of 5,000 credits on the account, a credit order opened for the rest and never paid; then cancelled
    w.fake.give(w.alice.email, 2000);
    const b = await w.call("POST", "/pay/buy", ASK);
    expect(b.json.ok).toBe(true);
    w.cancel("WAIT001");
    await w.sweep();
    expect(w.refundCalls()).toBe(0);
    // a Moneypenny answer that says paid while a credit order of the game is still open: not a complete payment, nothing
    const g = w.fake.games.get("WAIT001")!; g.status = "paid";
    w.h.clock.ms += 86400_000; // a cancelled game not paid in full is asked about again once a day until its start
    await w.sweep();
    expect(w.refundCalls()).toBe(0);
    expect(w.fake.state.refunds).toEqual([]);
    // the open order is paid: now the payment is complete, and it comes back once
    w.fake.orders.get(g.orderId!)!.status = "paid";
    w.h.clock.ms += 86400_000;
    await w.sweep();
    expect(w.fake.state.refunds.length).toBe(1);
  } finally { w.stop(); }
});

test("the valid-until date is Moneypenny's own: kept from its refund answer and shown as it gave it, never worked out by the console", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    const until = Date.UTC(2027, 11, 5, 18, 29, 59, 999); // Moneypenny: the end of the 365th day (IST) from the return
    w.fake.state.returnExpiry = until;
    await w.sweep();
    expect((w.raw.query("SELECT expires_ms FROM pay_refund").get() as any).expires_ms).toBe(until);
    const c = await w.call("POST", "/pay/credits", {});
    expect(c.json.returned[0].validUntilMs).toBe(until);
    expect(c.json.credit.expiresMs).toBe(undefined); // never the account's soonest date
    expect(readFileSync(new URL("../functions/_lib/cancel-credit.ts", import.meta.url), "utf8")).not.toMatch(/365\s*\*\s*(DAY|86400)/); // no date is computed here
  } finally { w.stop(); }
});
