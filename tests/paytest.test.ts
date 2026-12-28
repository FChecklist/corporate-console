// Project CORP_TAMBOLA, CHG-CORP_TAMBOLA-20261228-PAYTEST. The owner's Rs 1 / US$ 1 test: off by default, owner only, and it runs the real pay step.
// The Moneypenny here is the local stand-in of the other pay tests: no money, no network.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePaytest, type Env } from "../functions/_lib/paytest";
import { sealText, sha256hex } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test", OWNER = "demo1@demo-test.invalid", SID = "a".repeat(64);
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);

async function world(who = OWNER, flag = "1") {
  const { db, raw } = makeD1(MIGRATIONS);
  const k = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]) as CryptoKeyPair;
  const env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey("pkcs8", k.privateKey)))), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ tambola: "https://game.test", bingo: "https://bingo.test", luckydraw: "https://draw.test" }), PAY_VIA_MONEYPENNY: "1", PAYTEST_ENABLED: flag, PAYTEST_OWNER_EMAIL: OWNER } as unknown as Env;
  const now = Date.now();
  raw.query("INSERT INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES('h',?,?,?,?)").run(await sealText(env, who), now, now, now);
  raw.query("INSERT INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,'h',?,?,?)").run(await sha256hex("sid|" + SID), now, now, now + 86400_000);
  const rail = async (a: any) => ({ rail_order_id: "order_" + a.order_id, payframe: { key: "rzp_test", order_id: "order_" + a.order_id, amount: a.amount_minor, currency: a.currency } });
  const fake = makeFakeMoneypenny({ catalogue: ["tambola", "bingo", "luckydraw"].map((product) => ({ product, item: "rs1_test", credits: 100 })), packs: [100, 3400], inrPacks: { 100: 100 }, rail });
  // the real Moneypenny's status answer also names the order; the shared stand-in does not, so it is added here
  const get = fake.mnp.get;
  fake.mnp.get = async (path: string) => {
    const r: any = await get(path);
    const o = path.startsWith("/v1/game_pay/status") ? [...fake.orders.values()][0] : undefined;
    return o ? { ...r, body: { ...r.body, order: { status: o.status, credits: o.credits, amount_minor: o.amountMinor, currency: "INR" } } } : r;
  };
  const asked: string[] = [];
  let hook: any = { ok: true, received: true, events: ["payment.captured"] };
  const doFetch = (async (u: any) => { asked.push(String(u)); return new Response(JSON.stringify(hook), { status: hook ? 200 : 404 }); }) as unknown as typeof fetch;
  const call = async (path: string, body?: unknown, signedIn = true) => {
    const r = await handlePaytest(new Request(CONSOLE + "/pay/test/" + path, { method: body === undefined ? "GET" : "POST", headers: { "content-type": "application/json", "x-console": "1", origin: CONSOLE, ...(signedIn ? { cookie: "cbsess=" + SID } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now, { mnp: fake.mnp, fetch: doFetch });
    return { status: r.status, j: (await r.json()) as any };
  };
  return { call, fake, asked, setHook: (h: any) => { hook = h; } };
}
const results = (a: any) => a.j.steps.map((s: any) => s.n + ":" + s.result);

describe("Rs 1 payment test", () => {
  test("off by default, not signed in, or not the owner: nothing there and Moneypenny is not asked", async () => {
    for (const [who, flag, signedIn] of [[OWNER, "0", true], [OWNER, "", true], [OWNER, "1", false], ["demo2@demo-test.invalid", "1", true]] as const) {
      const w = await world(who, flag);
      expect((await w.call("state", undefined, signedIn)).status).toBe(404);
      expect((await w.call("quote", { currency: "INR" }, signedIn)).status).toBe(404);
      expect(w.fake.state.calls).toEqual([]);
    }
  });
  test("the whole chain: seven steps pass, through the real pay step, and no game site is called", async () => {
    const w = await world();
    const q = await w.call("quote", { currency: "INR" });
    expect(results(q)).toEqual(["1:PASS"]);
    const s = await w.call("start", { ref: q.j.ref });
    expect(results(s)).toEqual(["2:PASS"]);
    expect(s.j.frame.opts.amount).toBe(100);
    const resp = w.fake.windowAnswer(s.j.frame.orderId);
    const c = await w.call("confirm", { ref: q.j.ref, orderId: s.j.frame.orderId, resp });
    expect(results(c)).toEqual(["4:PASS", "5:PASS", "6:PASS"]);
    expect(w.fake.accounts.get(OWNER)).toBe(0);
    expect(w.fake.state.calls).toContain("POST /v1/game_pay/start");
    expect(w.fake.state.calls).toContain("POST /v1/game_pay/confirm");
    const h = await w.call("webhook", { ref: q.j.ref, resp });
    expect(results(h)).toEqual(["7:PASS"]);
    expect(w.asked.every((u) => u.endsWith("/api/pay/webhook-seen"))).toBe(true);
  });
  test("Bingo and Lucky Draw each run the chain on their own price-list entry", async () => {
    for (const game of ["bingo", "luckydraw"]) {
      const w = await world();
      const q = await w.call("quote", { currency: "INR", game });
      expect(results(q)).toEqual(["1:PASS"]);
      const s = await w.call("start", { ref: q.j.ref, game });
      expect(results(s)).toEqual(["2:PASS"]);
      const c = await w.call("confirm", { ref: q.j.ref, game, orderId: s.j.frame.orderId, resp: w.fake.windowAnswer(s.j.frame.orderId) });
      expect(results(c)).toEqual(["4:PASS", "5:PASS", "6:PASS"]);
      expect([...w.fake.orders.values()].length).toBe(1);
      expect(w.asked.length).toBe(0); // no game site is called
    }
  });
  test("a game without a test entry is refused and Moneypenny is not asked", async () => {
    const w = await world();
    expect((await w.call("quote", { currency: "INR", game: "tictactoe" })).status).toBe(400);
    expect(w.fake.state.calls).toEqual([]);
  });
  test("a price that is not the test price opens no order", async () => {
    const w = await world();
    w.fake.give(OWNER, 500);
    const q = await w.call("quote", { currency: "INR" });
    expect(results(q)).toEqual(["1:FAIL"]);
    await w.call("start", { ref: q.j.ref });
    expect(w.fake.state.calls.some((c) => c.startsWith("POST"))).toBe(false);
  });
  test("webhook not received, bad signature, or IT Services not answering", async () => {
    const w = await world();
    const ref = "GMPT-INR-0123456789ab";
    w.setHook({ ok: true, received: false });
    expect(results(await w.call("webhook", { ref, resp: {} }))).toEqual(["7:FAIL"]);
    w.setHook({ ok: true, received: false, badSignature: true });
    expect((await w.call("webhook", { ref, resp: {} })).j.steps[0].detail).toContain("signature");
    w.setHook(null);
    expect(results(await w.call("webhook", { ref, resp: {} }))).toEqual(["7:CHECK BY HAND"]);
  });
});
