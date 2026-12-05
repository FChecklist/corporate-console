// FALSIFIED BY: cancel-credit-no-refund-call, cancel-credit-twice, cancel-credit-after-start, cancel-credit-unpaid, cancel-credit-lost-when-down, cancel-credit-not-shown
// Owner ruling of 5 Dec 2026: a paid game cancelled BEFORE it starts gets its payment back as Moneypenny games credit (365 days, ending at the end of the 365th day).
// The real console routes (pay-core.ts, cancel-credit.ts), the real bridge of a game behind a real port (fake-host), a fake Moneypenny (no money).
import { test, expect } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePay } from "../functions/_lib/pay-core";
import { returnCancelled, lazyReturnCancelled, cancelledBeforeStart, CANCEL_CREDIT_WORDS } from "../functions/_lib/cancel-credit";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64);
const OWNER = "If you cancel a paid game before it starts, your payment comes back as Moneypenny games credit, valid for 365 days. Unused credit ends at the end of the 365th day.";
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
  const cancel = (eid: string) => h.raw.run("UPDATE engagement SET status='cancelled', next_action='none' WHERE id=?", [eid]);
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
    expect(c.json.credit).toMatchObject({ credits: 5000, inrMinor: 350000, expiresMs: w.fake.state.nextExpiry });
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
    expect(await w.sweep()).toEqual({ looked: 0, returned: 0, due: 0, skipped: 0 });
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
  // Billing "Your credit" shows the Moneypenny games credit (rupee sign, its expiry)
  const o = win.document.createElement("div"); win.document.body.replaceChildren(o);
  const api = { listGames: async () => ({ rows: [], failed: [] }), billing: async () => ({ rows: [], credits: [], failed: [] }), payCredits: async () => ({ ok: true, returned: [{ game: "bingo", eid: "WAIT001", credits: 5000, returnedMs: 1 }], credit: { credits: 5000, usd: "50.00", inrMinor: 350000, expiresMs: Date.UTC(2027, 11, 5, 18, 29, 59) } }), byId: {} };
  await renderBilling(o as any, { api, names: { bingo: "Bingo" }, colors: {} });
  const li = o.querySelector("#bill-mnp-credit")!;
  expect(li.textContent).toContain("Moneypenny games credit");
  expect(li.textContent).toContain("₹3,500");
  expect(li.textContent).toContain("Valid until 5 Dec 2027");
  expect(li.textContent).toContain("Came back from 1 cancelled game");
  expect(o.textContent!.split(OWNER).length - 1).toBe(1);
  expect(o.textContent).not.toMatch(/\bRs\b|\bfree\b/i);
});
