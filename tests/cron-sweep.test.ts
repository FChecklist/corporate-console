// CON-CRON-1 (6 Dec 2026): the scheduled sweep behind POST /cron/sweep and the tiny cron Worker (apps/cron) that calls it.
// FALSIFIED BY (each mutation was applied by hand, the named test went red, then the mutation was reverted): see the builder record
// ops-register/audit-reports/2026-12-06/console-cron-builder.md (token check removed; sweep run twice without the exactly-once guard; revive line; rate limit removed).
import { test, expect } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePay } from "../functions/_lib/pay-core";
import { handleCronSweep, sameToken, SWEEPS_PER_HOUR } from "../functions/_lib/cron-core";
import { runSweep } from "../apps/cron/src/index";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64);
const TOKEN = "t".repeat(20) + "0123456789abcdefXYZ"; // a test value, 39 characters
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
  const env: Env & { CRON_SWEEP_TOKEN?: string } = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: h.origin }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: "1", CRON_SWEEP_TOKEN: TOKEN } as any;
  const fake = makeFakeMoneypenny({ catalogue: [{ product: "bingo", item: "250", credits: 5000 }] });
  const alice = ctx.people.alice;
  raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(alice.sub, await sealText(env, alice.email), h.clock.ms, h.clock.ms, h.clock.ms);
  raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), alice.sub, h.clock.ms, h.clock.ms, h.clock.ms + 86400_000);
  const call = (method: string, path: string, body?: unknown) =>
    handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: h.origin, cookie: "cbsess=" + SID }, body: body === undefined ? undefined : JSON.stringify(body) }), env, h.clock.ms, { mnp: fake.mnp, fetch }).then(async (r) => ({ status: r.status, json: await r.json() as any }));
  const hit = (headers: Record<string, string> = { authorization: "Bearer " + TOKEN }, method = "POST", body?: unknown) =>
    handleCronSweep(new Request(CONSOLE + "/cron/sweep", { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, h.clock.ms, { mnp: fake.mnp, fetch });
  const refundCalls = () => fake.state.calls.filter((c: string) => c === "POST /v1/refund").length;
  const cancel = (eid: string) => { h.raw.run("UPDATE engagement SET status='cancelled', next_action='none' WHERE id=?", [eid]); h.clock.ms += 30 * 60_000; };
  const payWait = async () => { fake.give(alice.email, 5000); const r = await call("POST", "/pay/pay", ASK); expect(r.json).toMatchObject({ ok: true, paid: true }); };
  return { h, env, raw, fake, alice, hit, refundCalls, cancel, payWait, stop: () => server.stop(true) };
}

test("CC-1 refuses without the token: missing, wrong, other scheme, near miss -> 401, and nothing is swept", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    for (const hd of [{}, { authorization: "Bearer wrong" }, { authorization: "Basic " + TOKEN }, { authorization: "Bearer " + TOKEN.slice(0, -1) + "Q" }, { authorization: "Bearer " + TOKEN + "x" }, { "x-tick-token": TOKEN }]) {
      const r = await w.hit(hd as any);
      expect([JSON.stringify(hd), r.status]).toEqual([JSON.stringify(hd), 401]);
    }
    expect(w.refundCalls()).toBe(0);
    expect((w.raw.query("SELECT COUNT(*) n FROM pay_refund").get() as any).n).toBe(0);
    expect((w.raw.query("SELECT COUNT(*) n FROM rate WHERE k='cron:sweep'").get() as any).n).toBe(0); // a refused call does not even use up the rate count
  } finally { w.stop(); }
});

test("CC-2 the route is shut (503) when no token, or a short token, is configured; GET is refused", async () => {
  const w = await world();
  try {
    w.env.CRON_SWEEP_TOKEN = undefined; expect((await w.hit()).status).toBe(503);
    w.env.CRON_SWEEP_TOKEN = ""; expect((await w.hit({ authorization: "Bearer " })).status).toBe(503);
    w.env.CRON_SWEEP_TOKEN = "short"; expect((await w.hit({ authorization: "Bearer short" })).status).toBe(503);
    w.env.CRON_SWEEP_TOKEN = TOKEN; expect((await w.hit(undefined, "GET")).status).toBe(405);
    expect(w.refundCalls()).toBe(0);
  } finally { w.stop(); }
});

test("CC-3 idempotent: the sweep run twice (and again later) gives exactly one credit return", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    const a = await (await w.hit()).json() as any;
    expect(a.ok).toBe(true); expect(a.cancelCredit.returned).toBe(1);
    const b = await (await w.hit()).json() as any;
    expect(b.cancelCredit.returned).toBe(0);
    w.h.clock.ms += 7 * 3600_000;
    const c = await (await w.hit(undefined, "POST", { daily: true })).json() as any;
    expect(c.daily).toBe(true); expect(c.cancelCredit.returned).toBe(0);
    expect(w.refundCalls()).toBe(1);
    expect(w.fake.state.refunds.length).toBe(1);
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(5000);
    expect(w.raw.query("SELECT state, credits FROM pay_refund").all()).toEqual([{ state: "returned", credits: 5000 }]);
  } finally { w.stop(); }
});

test("CC-4 a cancelled paid game is never revived by the sweep, and one reopened before the sweep gets no credits", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    await w.hit(); await w.hit();
    expect((w.h.raw.query("SELECT status FROM engagement WHERE id='WAIT001'").get() as any).status).toBe("cancelled");
    // a second paid game: cancelled, then on again before any sweep -> nothing comes back
    const w2 = await world();
    try {
      await w2.payWait();
      w2.h.raw.run("UPDATE engagement SET status='cancelled', next_action='none' WHERE id='WAIT001'");
      const st = (w2.h.raw.query("SELECT status FROM engagement WHERE id='WAIT001'").get() as any).status;
      expect(st).toBe("cancelled");
      w2.h.raw.run("UPDATE engagement SET status='scheduled' WHERE id='WAIT001'"); // back on before the sweep
      w2.h.clock.ms += 30 * 60_000;
      const r = await (await w2.hit()).json() as any;
      expect(r.cancelCredit.returned).toBe(0);
      expect(w2.refundCalls()).toBe(0);
      expect((w2.h.raw.query("SELECT status FROM engagement WHERE id='WAIT001'").get() as any).status).toBe("scheduled");
    } finally { w2.stop(); }
  } finally { w.stop(); }
});

test("CC-5 rate-limited: at most SWEEPS_PER_HOUR accepted calls an hour, then 429; the next hour works again", async () => {
  const w = await world();
  try {
    for (let i = 0; i < SWEEPS_PER_HOUR; i++) expect((await w.hit()).status).toBe(200);
    expect((await w.hit()).status).toBe(429);
    w.h.clock.ms += 3600_000;
    expect((await w.hit()).status).toBe(200);
  } finally { w.stop(); }
});

test("CC-6 sameToken: equal only for the identical string, whatever the lengths", async () => {
  expect(await sameToken(TOKEN, TOKEN)).toBe(true);
  expect(await sameToken(TOKEN, TOKEN + "a")).toBe(false);
  expect(await sameToken("", TOKEN)).toBe(false);
  expect(await sameToken(TOKEN.toUpperCase(), TOKEN)).toBe(false);
});

test("CC-7 the cron Worker holds no console secret and no database, and drives the real route end to end", async () => {
  const src = readFileSync(new URL("../apps/cron/src/index.ts", import.meta.url), "utf8");
  const toml = readFileSync(new URL("../apps/cron/wrangler.toml", import.meta.url), "utf8");
  for (const s of ["CONSOLE_SIGNING_KEY", "SESSION_PEPPER", "MNP_KEY", "MNP_SECRET", "MNP_WEBHOOK_SECRET", "env.DB"]) expect([s, src.includes(s)]).toEqual([s, false]);
  expect(src).not.toMatch(/^import /m); // imports nothing from the console (no shared code, no settings)
  expect(toml).not.toContain("d1_databases");
  expect(toml).toContain("*/30 * * * *");
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    const seen: string[] = [];
    const viaConsole = (async (url: string, init: RequestInit) => { seen.push(url); return handleCronSweep(new Request(url.replace("https://c.example", CONSOLE), init), w.env, w.h.clock.ms, { mnp: w.fake.mnp, fetch }); }) as any;
    const b = await runSweep("*/30 * * * *", { CONSOLE_ORIGIN: "https://c.example", CRON_SWEEP_TOKEN: TOKEN }, viaConsole);
    expect(seen).toEqual(["https://c.example/cron/sweep"]);
    expect(b.daily).toBe(false); expect(b.cancelCredit.returned).toBe(1);
    expect(await runSweep("*/30 * * * *", { CONSOLE_ORIGIN: "https://c.example", CRON_SWEEP_TOKEN: "x".repeat(40) }, viaConsole)).toBeNull(); // wrong token: refused
    expect(await runSweep("*/30 * * * *", { CONSOLE_ORIGIN: "https://c.example" }, viaConsole)).toBeNull(); // no token: no call
    expect(seen.length).toBe(2);
    expect(w.refundCalls()).toBe(1);
  } finally { w.stop(); }
});

test("CC-8 a game already 'returned' is skipped by the sweep itself: no second Moneypenny call, no new claim, and a reopen is a fault", async () => {
  const w = await world();
  try {
    await w.payWait(); w.cancel("WAIT001");
    expect((await (await w.hit()).json() as any).cancelCredit.returned).toBe(1);
    const calls = w.fake.state.calls.length;
    // make its note due again at once, so the sweep must look at the 'returned' row (not just skip it by time)
    w.h.clock.ms += 60 * 60_000; w.raw.run("UPDATE pay_check SET next_ms=?", [w.h.clock.ms]);
    const b = await (await w.hit()).json() as any;
    expect([b.cancelCredit.returned, b.cancelCredit.due, b.cancelCredit.faults]).toEqual([0, 0, 0]); // the 'returned' branch, not the claim, decided it
    expect(w.fake.state.calls.length).toBe(calls); // no Moneypenny call of any kind
    expect(w.raw.query("SELECT state FROM pay_refund").all()).toEqual([{ state: "returned" }]);
    expect((w.raw.query("SELECT MIN(next_ms) m FROM pay_check").get() as any).m).toBeGreaterThan(w.h.clock.ms + 60 * 60_000); // looked at again only after the 6-hour watch, not the 1-minute lease;
    // the game is on again after its credits came back: recorded as a fault, still no call
    w.h.raw.run("UPDATE engagement SET status='scheduled' WHERE id='WAIT001'");
    w.h.clock.ms += 60 * 60_000; w.raw.run("UPDATE pay_check SET next_ms=?", [w.h.clock.ms]);
    const c = await (await w.hit()).json() as any;
    expect(c.cancelCredit.faults).toBe(1);
    expect(w.refundCalls()).toBe(1);
    expect((w.raw.query("SELECT state FROM pay_refund").get() as any).state).toBe("reopened_after_return");
  } finally { w.stop(); }
});
