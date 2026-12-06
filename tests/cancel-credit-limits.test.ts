// FALSIFIED BY: cancel-credit-no-budget, cancel-credit-reads-all, cancel-credit-one-blocks-all, cancel-credit-failed-order-refused, cancel-credit-account-date, cancel-credit-counts-reopened
// Audit 047-B (5 Dec 2026): the cancel-credit sweep under the Workers Free plan's limits per run (1,000 database calls, 50 outside calls), with payment notes kept for ever.
// The real console routes and sweep, the real bridge of a game behind a real port (fake-host), a fake Moneypenny (no money). The limits are enforced here the way Cloudflare does:
// the call past the limit throws.
import { test, expect } from "bun:test";
import { readdirSync } from "node:fs";
import { Window } from "happy-dom";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePay } from "../functions/_lib/pay-core";
import { returnCancelled } from "../functions/_lib/cancel-credit";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64);
const ASK = { game: "bingo", eid: "WAIT001", item: "250", price: 5000 };
const HALF_HOUR = 30 * 60_000;

/** the database as one Worker run sees it on the Free plan: the call past `cap` throws; every statement is recorded (SQL and values) */
function limitedDb(env: Env, cap: number, fail?: (sql: string, v: any[]) => boolean) {
  const seen: Array<{ sql: string; v: any[] }> = [];
  let n = 0, rows = 0;
  const db: any = env.DB;
  const go = (sql: string, v: any[], f: () => Promise<any>) => async () => { if (++n > cap) throw new Error("Too many API requests by single worker invocation."); if (fail?.(sql, v)) throw new Error("D1_ERROR"); const r = await f(); rows += Array.isArray(r?.results) ? r.results.length : r && typeof r === "object" && !("meta" in r) ? 1 : 0; return r; };
  const wrap = (sql: string, s: any, v: any[] = []): any => ({ bind: (...x: any[]) => wrap(sql, s.bind(...x), x), run: go(sql, v, () => (seen.push({ sql, v }), s.run())), all: go(sql, v, () => (seen.push({ sql, v }), s.all())), first: go(sql, v, () => (seen.push({ sql, v }), s.first())), _s: s });
  const e = { ...env, DB: { prepare: (q: string) => wrap(q, db.prepare(q)), batch: async (xs: any[]) => { if (++n > cap) throw new Error("Too many API requests by single worker invocation."); return db.batch(xs.map((x) => x._s ?? x)); } } } as Env;
  return { env: e, calls: () => n, rows: () => rows, seen };
}
/** outside calls of one run on the Free plan: the call past `cap` throws */
function limitedOut(fake: ReturnType<typeof makeFakeMoneypenny>, cap: number) {
  let n = 0;
  const tick = () => { if (++n > cap) throw new Error("Too many subrequests."); };
  return { fetch: (async (...a: any[]) => { tick(); return (fetch as any)(...a); }) as typeof fetch, mnp: { get: async (p: string) => { tick(); return fake.mnp.get(p); }, post: async (p: string, b: unknown, o?: any) => { tick(); return fake.mnp.post(p, b, o); } }, calls: () => n };
}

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
  const call = (path: string, body: unknown, e: Env = env, out?: ReturnType<typeof limitedOut>) =>
    handlePay(new Request(CONSOLE + path, { method: "POST", headers: { "content-type": "application/json", "x-console": "1", origin: h.origin, cookie: "cbsess=" + SID }, body: JSON.stringify(body) }), e, h.clock.ms, { mnp: out?.mnp ?? fake.mnp, fetch: out?.fetch ?? fetch }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) as any }));
  /** one cron run inside the Free plan's limits; a run that throws is counted, never hidden */
  let aborted = 0;
  const cronRun = async (fail?: (sql: string, v: any[]) => boolean) => {
    const d = limitedDb(env, 1000, fail), o = limitedOut(fake, 50);
    let r: any = null;
    try { r = await returnCancelled(d.env, h.clock.ms, { mnp: o.mnp as any, fetch: o.fetch }, { max: 100 }); } catch { aborted++; }
    h.clock.ms += HALF_HOUR;
    return { r, d, o };
  };
  const cancel = (eid: string) => h.raw.run("UPDATE engagement SET status='cancelled', next_action='none' WHERE id=?", [eid]);
  const payWait = async () => { fake.give(alice.email, 5000); const r = await call("/pay/pay", ASK); expect(r.json).toMatchObject({ ok: true, paid: true }); };
  const older = (n: number, sub: (i: number) => string) => { for (let i = 0; i < n; i++) raw.query("INSERT INTO pay_order(order_ref,email_hash,email_sealed,game,eid,item,state,created_ms) VALUES(?,?,?,?,?,?,?,?)").run(`GAME-bingo-OLD${String(i).padStart(4, "0")}`, sub(i), "x", "bingo", `OLD${String(i).padStart(4, "0")}`, "100", "told", h.clock.ms - 10 * 86400_000 - i); };
  const bal = () => fake.accounts.get(alice.email.toLowerCase()) ?? 0;
  return { h, env, raw, fake, alice, call, cronRun, aborted: () => aborted, cancel, payWait, older, bal, stop: () => server.stop(true) };
}

test("H1: an organizer with 600 kept paid notes of one game: no run breaks the 1,000 database calls, the new cancellation comes back, and Billing answers", async () => {
  const w = await world();
  try {
    w.older(600, () => w.alice.sub);
    await w.payWait(); w.cancel("WAIT001");
    for (let k = 0; k < 6; k++) { const { d } = await w.cronRun(); expect(d.calls()).toBeLessThanOrEqual(400); }
    expect(w.aborted()).toBe(0);
    expect(w.fake.state.refunds.length).toBe(1);
    expect(w.bal()).toBe(5000);
    const d = limitedDb(w.env, 1000), o = limitedOut(w.fake, 50);
    const b = await w.call("/pay/credits", {}, d.env, o);
    expect(b.status).toBe(200);
    expect(b.json.returned).toEqual([expect.objectContaining({ eid: "WAIT001", credits: 5000 })]);
  } finally { w.stop(); }
}, 120000);

test("H1: another organizer's 600 notes never block this organizer's cancellation, and a failing organizer never stops the others", async () => {
  const w = await world();
  const heavy = "e".repeat(60) + "0000";
  try {
    w.older(600, () => heavy);
    await w.payWait();
    await w.cronRun(); // alice's game still on: her note has been looked at once
    w.cancel("WAIT001");
    // the heavy organizer's database rows fail every time (a broken row, a lost index): the run goes on to alice
    for (let k = 0; k < 4 && w.fake.state.refunds.length === 0; k++) await w.cronRun((_sql, v) => v.includes(heavy));
    expect(w.aborted()).toBe(0);
    expect(w.fake.state.refunds.length).toBe(1);
  } finally { w.stop(); }
}, 120000);

test("M3: 150 other organizers already looked at once, then a cancellation: every run keeps to 45 outside calls, nothing is marked unless looked at, and it comes back on the next run", async () => {
  const w = await world();
  try {
    w.older(150, (i) => "0".repeat(60) + String(i).padStart(4, "0"));
    await w.payWait();
    for (let k = 0; k < 4; k++) { const { o } = await w.cronRun(); expect(o.calls()).toBeLessThanOrEqual(45); } // the first look at everyone, within the limit
    expect((w.raw.query("SELECT COUNT(*) n FROM pay_check WHERE checked_ms IS NULL").get() as any).n).toBe(0);
    w.cancel("WAIT001");
    const { o, r } = await w.cronRun();
    expect(o.calls()).toBeLessThanOrEqual(45);
    expect(r.returned).toBe(1);
    expect(w.aborted()).toBe(0);
  } finally { w.stop(); }
}, 120000);

test("M3: a run with no outside calls left does not mark the notes it did not look at", async () => {
  const w = await world();
  try {
    w.older(60, (i) => "0".repeat(60) + String(i).padStart(4, "0"));
    const r = await returnCancelled(w.env, w.h.clock.ms, { mnp: w.fake.mnp, fetch }, { max: 100, fetchBudget: 10 });
    expect(r.held).toBeGreaterThan(0);
    expect((w.raw.query("SELECT COUNT(*) n FROM pay_check WHERE checked_ms IS NOT NULL").get() as any).n).toBe(10); // 10 card lists = 10 notes looked at, the other 50 keep their turn
    expect((w.raw.query("SELECT COUNT(*) n FROM pay_check WHERE checked_ms IS NULL AND next_ms<=?").get(w.h.clock.ms) as any).n).toBe(50);
  } finally { w.stop(); }
}, 120000);

test("M4: once the kept notes are looked at, a run reads only what is due, by index: a handful of rows, never the whole table", async () => {
  const w = await world();
  try {
    w.older(600, (i) => "0".repeat(60) + String(i % 10).padStart(4, "0")); // 10 organizers x 60 old notes the games no longer list
    await w.payWait(); // one paid game still on, before its start: watched every 30 minutes
    for (let k = 0; k < 4; k++) await w.cronRun(); // the first look at all of them
    const { d } = await w.cronRun();
    expect(d.calls()).toBeLessThanOrEqual(12);
    expect(d.rows()).toBeLessThanOrEqual(12); // rows the run read back: the one watched note, not 601
    for (const s of d.seen) {
      const plan = (w.raw.query("EXPLAIN QUERY PLAN " + s.sql).all(...s.v) as any[]).map((p) => String(p.detail));
      expect([s.sql, plan.filter((p) => /^SCAN (pay_order|pay_check|pay_refund|p|c|r)\b/.test(p))]).toEqual([s.sql, []]); // no full scan of a payment table
    }
  } finally { w.stop(); }
}, 120000);

test("M1: a game paid in full from credits after an earlier credit order FAILED gets its credits back (only a waiting order is open)", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    expect((await w.call("/pay/buy", ASK)).json.ok).toBe(true); // a credit order for the rest
    const g = w.fake.games.get("WAIT001")!;
    (w.fake.orders.get(g.orderId!) as any).status = "failed"; // Moneypenny: an order past its time -> failed; the game keeps pointing at it
    w.fake.give(w.alice.email, 3000);
    expect((await w.call("/pay/pay", ASK)).json).toMatchObject({ ok: true, paid: true });
    const st = await w.fake.mnp.get("/v1/game_pay/status?order_ref=WAIT001");
    expect([st.body.paid, st.body.status, st.body.hold_id, st.body.order?.status]).toEqual([true, "paid", "h_WAIT001", "failed"]);
    w.cancel("WAIT001"); w.h.clock.ms += HALF_HOUR;
    await w.cronRun();
    expect(w.fake.state.refunds.length).toBe(1);
    expect(w.bal()).toBe(5000);
  } finally { w.stop(); }
}, 120000);

test("M2 + L2: Billing shows each returned credit's own date (or '365 days from the cancellation date' when Moneypenny gave none), never the account's soonest date, and does not count a reopened game", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001"); w.h.clock.ms += HALF_HOUR;
    await w.cronRun(); // the real Moneypenny 0.4.2 refund answer: { returned_credits, money_due_minor }, no expires_at
    const c = await w.call("/pay/credits", {});
    expect(c.json.returned).toEqual([expect.objectContaining({ eid: "WAIT001", validUntilMs: null })]);
    expect(c.json.credit.expiresMs).toBe(undefined);
    const win = new Window({ url: "http://localhost/" });
    Object.assign(globalThis, { window: win, document: win.document });
    const { renderBilling } = await import("../public/screens/billing.js");
    const show = async (pc: any) => { const o = win.document.createElement("div"); win.document.body.replaceChildren(o); await renderBilling(o as any, { api: { listGames: async () => ({ rows: [], failed: [] }), billing: async () => ({ rows: [], credits: [], failed: [] }), payCredits: async () => pc, byId: {} }, names: { bingo: "Bingo" }, colors: {} }); return o.querySelector("#bill-mnp-credit")!.textContent!; };
    const t1 = await show(c.json);
    expect(t1).toContain("Bingo: valid for 365 days from the cancellation date");
    expect(t1).not.toContain("2027"); // the account's soonest date (Moneypenny's next_expiry) is never shown as this credit's date
    // Moneypenny 0.4.3 gives the returned credit's date: it is kept and shown
    w.fake.state.returnExpiry = Date.UTC(2027, 11, 5, 18, 29, 59, 999);
    w.raw.run("UPDATE pay_refund SET expires_ms=?", [w.fake.state.returnExpiry]);
    expect(await show(await w.call("/pay/credits", {}).then((r) => r.json))).toContain("Bingo: valid until 5 Dec 2027");
    // the game back on after its credits came back: a fault row, not "came back from 1 cancelled game"
    w.h.raw.run("UPDATE engagement SET status='ready' WHERE id='WAIT001'"); w.h.clock.ms += 6 * 3600_000;
    await w.cronRun();
    expect((w.raw.query("SELECT state FROM pay_refund").get() as any).state).toBe("reopened_after_return");
    const c3 = await w.call("/pay/credits", {});
    expect(c3.json.returned).toEqual([]);
    expect(await show(c3.json)).not.toContain("Came back from");
  } finally { w.stop(); }
}, 120000);
