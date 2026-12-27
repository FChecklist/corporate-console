// FALSIFIED BY: pay-flag-open-by-default, pay-price-in-code, pay-calls-other-host, pay-double-spend, pay-refused-keeps-credits, pay-event-unsigned, pay-event-twice, pay-link-shows-balance, pay-down-hard-error, pay-store-contract
// The console's pay step, whole: a fake Moneypenny (no money), the real console routes, the real bridge of a game behind a real port.
import { test, expect } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePay, GAME_NAMES, PAYEE_INFO_PER_HOUR } from "../functions/_lib/pay-core";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64);

async function world(o: { flag?: boolean; catalogue?: any[] } = {}) {
  const ctx = await makeCtx();
  const h = await makeHost();
  seed(h);
  h.env.CONSOLE_PUBKEYS = "k1:" + ctx.publicB64u;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => (await handleConsole(h.adapter, req, h.env)) ?? new Response("{}", { status: 404 }) });
  h.origin = `http://127.0.0.1:${server.port}`; h.env.PUBLIC_ORIGIN = h.origin;
  const { db, raw } = makeD1(MIGRATIONS);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey));
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: h.origin, tambola: h.origin }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: o.flag === false ? "0" : "1" } as any;
  const fake = makeFakeMoneypenny({ catalogue: o.catalogue ?? [{ product: "bingo", item: "250", credits: 5000 }, { product: "bingo", item: "100", credits: 3400 }] });
  const hosts: string[] = [];
  const doFetch = (async (u: any, init: any) => { hosts.push(new URL(String(u)).origin); return fetch(u, init); }) as typeof fetch;
  const alice = ctx.people.alice;
  const sign = async (email: string, hash: string) => { // a signed-in person, as the sign-in service would have left it
    raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(hash, await sealText(env, email), h.clock.ms, h.clock.ms, h.clock.ms);
    raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), hash, h.clock.ms, h.clock.ms, h.clock.ms + 86400_000);
  };
  await sign(alice.email, alice.sub);
  const call = (method: string, path: string, body?: unknown, o2: { cookie?: boolean; headers?: Record<string, string>; raw?: string } = {}) =>
    handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: h.origin, ...(o2.cookie === false ? {} : { cookie: "cbsess=" + SID }), ...(o2.headers || {}) }, body: o2.raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), env, h.clock.ms, { mnp: fake.mnp, fetch: doFetch }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) as any, headers: r.headers }));
  const state = (eid: string) => h.raw.query("SELECT status, pay_state FROM engagement WHERE id=?").get(eid) as any;
  const event = async (payload: any, secret = "whsec", ts = h.clock.ms) => {
    const text = JSON.stringify(payload);
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ts + "." + text)))].map((x) => x.toString(16).padStart(2, "0")).join("");
    return call("POST", "/pay/event", undefined, { cookie: false, raw: text, headers: { "x-mnp-timestamp": String(ts), "x-mnp-signature": sig } });
  };
  const signAs = async (email: string, hash: string) => { // a second signed-in person, cookie "b" x 64
    raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(hash, await sealText(env, email), h.clock.ms, h.clock.ms, h.clock.ms);
    raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + "b".repeat(64)), hash, h.clock.ms, h.clock.ms, h.clock.ms + 86400_000);
  };
  const callAs = (sid: string, method: string, path: string, body?: unknown) => handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: h.origin, cookie: "cbsess=" + sid }, body: body === undefined ? undefined : JSON.stringify(body) }), env, h.clock.ms, { mnp: fake.mnp, fetch: doFetch }).then(async (r) => ({ status: r.status, json: await r.clone().json().catch(() => ({})) as any }));
  return { ctx, h, env, fake, call, signAs, callAs, state, event, hosts, alice, raw, stop: () => server.stop(true) };
}
const ASK = { game: "bingo", eid: "WAIT001", item: "250", price: 5000 };
const Q = "/pay/quote?game=bingo&eid=WAIT001&item=250";

test("DARK: with the flag off every pay route says 'not open yet'", async () => {
  const w = await world({ flag: false });
  try { const r = await w.call("GET", Q); expect(r.status).toBe(503); expect(r.json.error).toBe("not_open"); expect(w.fake.state.calls).toEqual([]); } finally { w.stop(); }
});

test("not signed in: a polite sign-in answer, Moneypenny is not asked", async () => {
  const w = await world();
  try { const r = await w.call("GET", Q, undefined, { cookie: false }); expect(r.status).toBe(401); expect(r.json.error).toBe("sign_in"); expect(w.fake.state.calls).toEqual([]); } finally { w.stop(); }
});

test("quote when credits are short: price, own credits and the credits to buy (the listed pack), every figure from Moneypenny", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const r = await w.call("GET", Q);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ ok: true, paid: false, enough: false, price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 2000 }, short: { credits: 3000, usd: "30.00", inrMinor: 210000 } });
    expect(w.fake.state.calls).toContain("GET /v1/game_pay/quote");
    expect(JSON.stringify(r.json)).not.toContain(w.alice.email);
  } finally { w.stop(); }
});

test("a shortfall buys the smallest LISTED pack, not the exact gap (Moneypenny's rule): 2,000 missing -> the 2,000 pack; 2,500 missing -> the 3,000 pack", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 3000); expect((await w.call("GET", Q)).json.short.credits).toBe(2000);
    w.fake.accounts.set(w.alice.email.toLowerCase(), 2500); expect((await w.call("GET", Q)).json.short.credits).toBe(3000);
  } finally { w.stop(); }
});

test("no price is written in the console: change Moneypenny's price list and the quote follows", async () => {
  const w = await world({ catalogue: [{ product: "bingo", item: "250", credits: 7777 }] });
  try {
    w.fake.give(w.alice.email, 100);
    const r = await w.call("GET", Q); expect(r.json.price.credits).toBe(7777); expect(r.json.price.usd).toBe("77.77");
  } finally { w.stop(); }
});

test("enough credits: ONE button pays, Moneypenny takes the credits in one step, the game is marked PAID; a second click changes nothing", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    const r = await w.call("POST", "/pay/pay", ASK);
    expect(r.json).toEqual({ ok: true, paid: true });
    expect(w.state("WAIT001")).toEqual({ status: "ready", pay_state: "paid" });
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(1000);
    expect(w.fake.state.calls.some((c) => /spend\/(reserve|capture)/.test(c))).toBe(false); // Moneypenny reserves and captures itself
    const again = await w.call("POST", "/pay/pay", ASK);
    expect(again.json.ok).toBe(true);
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(1000); // not spent twice
    expect((await w.call("GET", Q)).json.paid).toBe(true);
  } finally { w.stop(); }
});

test("short of credits: 'pay' answers with the owner sentence (WO-07 CON-01: the start call was sent) and takes nothing", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const r = await w.call("POST", "/pay/pay", ASK);
    expect(r.status).toBe(503); expect(r.json.message).toBe("Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.");
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(2000); expect(w.state("WAIT001").status).toBe("waiting_payment");
  } finally { w.stop(); }
});

test("the game refuses for sure AFTER Moneypenny took the credits: the answer is the unclear words (never 'paid') and the game stays unpaid", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    w.h.adapter.markPaid = async () => { throw Object.assign(new Error("no"), { definite: true }); };
    const r = await w.call("POST", "/pay/pay", ASK);
    expect(r.status).toBe(409); expect(r.json.message).toMatch(/^Your payment could not be confirmed\./);
    expect(w.state("WAIT001")).toEqual({ status: "waiting_payment", pay_state: "waiting" });
  } finally { w.stop(); }
});

test("C-1: only the game's own organizer can use any pay route: a stranger, a host and a wrong size are refused BEFORE Moneypenny is asked; the organizer is not blocked afterwards", async () => {
  const w = await world();
  try {
    const bob = w.ctx.people.bob;
    await w.signAs(bob.email, bob.sub);
    w.fake.give(bob.email, 9000);
    const eve = { cookie: "cbsess=" + "b".repeat(64) };
    // round 8: the status stays 403 for every ownership refusal; a refusal after a payment window (check, confirm) gets the after-payment words
    for (const [m, p, b] of [["GET", Q, undefined], ["POST", "/pay/pay", ASK], ["POST", "/pay/buy", ASK], ["POST", "/pay/link", ASK], ["POST", "/pay/check", ASK], ["POST", "/pay/confirm", { ...ASK, orderId: "x", resp: { razorpay_order_id: "a", razorpay_payment_id: "b", razorpay_signature: "c" } }]] as const) {
      const r = await w.callAs("b".repeat(64), m, p, b);
      expect([m + p, r.status, r.json.error]).toEqual([m + p, 403, "not_yours"]);
      if (p === "/pay/check") expect(r.json.message).toContain("This game is not in your account");
      if (p === "/pay/confirm") expect(r.json.message).toBe("Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game."); // WO-07 CON-05: after a payment window, the owner sentence
    }
    expect(w.fake.state.calls).toEqual([]); // Moneypenny was never asked and no game was claimed
    expect(w.fake.games.size).toBe(0);
    const wrongSize = await w.call("POST", "/pay/pay", { ...ASK, item: "100" }); expect(wrongSize.status).toBe(403); expect(w.fake.games.size).toBe(0);
    w.fake.give(w.alice.email, 6000);
    expect((await w.call("POST", "/pay/pay", ASK)).json.paid).toBe(true); // the real organizer pays as usual
  } finally { w.stop(); }
});

test("Moneypenny down: soft words, nothing taken, no hard error", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000); w.fake.state.down = true;
    for (const [m, p, b] of [["GET", Q, undefined]] as const) {
      const r = await w.call(m, p, b);
      expect([r.status, r.json.error]).toEqual([503, "busy"]);
      expect(r.json.message).toBe("Payment is not available just now. The game stays as it is."); expect(r.json.message).not.toMatch(/error|failed|exception/i);
    }
    // round 15: "check" is a status read (no capture): the no-claim words; the claim reaches the payer only from the client, after a finished window
    { const r = await w.call("POST", "/pay/check", ASK); expect([r.status, r.json.error]).toEqual([503, "busy"]); expect(r.json.message).toBe("Payment is not available just now. The game stays as it is."); expect(r.json.message).not.toMatch(/nothing has been taken/i); }
    // round 3 (A2 CON-M1): start (pay, buy) can capture credits, so a failure there gets the unclear words too
    for (const p of ["/pay/pay", "/pay/buy"]) { const r = await w.call("POST", p, ASK); expect([r.status, r.json.error]).toEqual([503, "busy"]); expect(r.json.message).toContain("Your payment could not be confirmed"); expect(r.json.message).not.toMatch(/nothing has been taken/i); }
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(6000); expect(w.state("WAIT001").status).toBe("waiting_payment");
    w.fake.state.down = false;
    expect((await w.call("POST", "/pay/pay", ASK)).json.paid).toBe(true); // the next click simply works
  } finally { w.stop(); }
});

test("the game fails to save right after Moneypenny took the credits: 'on its way' (202); after the short lease the next look tells the game again and it is marked once (C-3)", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    const real = w.h.adapter.markPaid!;
    w.h.adapter.markPaid = async () => { throw new Error("disk went away"); };
    const r = await w.call("POST", "/pay/pay", ASK);
    expect([r.status, r.json.pending]).toEqual([202, true]); expect(r.json.message).toContain("Please do not pay again"); expect(r.json.message).not.toContain("on its way");
    expect(w.state("WAIT001").status).toBe("waiting_payment");
    w.h.adapter.markPaid = real;
    w.h.clock.ms += 31_000;
    const look = await w.call("POST", "/pay/check", ASK); expect(look.json.paid).toBe(true);
    expect(w.state("WAIT001")).toEqual({ status: "ready", pay_state: "paid" });
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(1000); // taken once
  } finally { w.stop(); }
});

test("Buy now: Moneypenny opens a purchase for THIS game and gives the secure window's details; the window's answer goes to /pay/confirm; the game is paid once", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const b = await w.call("POST", "/pay/buy", ASK);
    expect(b.json.ok).toBe(true); expect(b.json.frame.url).toMatch(/\/payframe\/$/); expect(b.json.frame.opts).toMatchObject({ key: "rzp_test_stub", currency: "INR", amount: 3000 * 70, prefill: { email: w.alice.email } });
    expect(w.fake.games.get("WAIT001")!.credits).toBe(5000);
    expect(w.state("WAIT001").status).toBe("waiting_payment"); // not paid until Moneypenny says so
    expect((await w.call("GET", Q)).json.waiting).toBe(true);
    const bad = await w.call("POST", "/pay/confirm", { ...ASK, orderId: b.json.frame.orderId, resp: { ...w.fake.windowAnswer(b.json.frame.orderId), razorpay_signature: "wrong" } });
    expect(bad.json).toMatchObject({ ok: true, paid: false, pending: true }); expect(w.state("WAIT001").status).toBe("waiting_payment");
    const good = await w.call("POST", "/pay/confirm", { ...ASK, orderId: b.json.frame.orderId, resp: w.fake.windowAnswer(b.json.frame.orderId) });
    expect(good.json).toEqual({ ok: true, paid: true }); expect(w.state("WAIT001")).toEqual({ status: "ready", pay_state: "paid" });
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(0); // the pack (3,000) came in, the game's 5,000 went out
    w.h.raw.run("UPDATE engagement SET status='waiting_payment', pay_state='waiting' WHERE id='WAIT001'");
    await w.call("POST", "/pay/confirm", { ...ASK, orderId: b.json.frame.orderId, resp: w.fake.windowAnswer(b.json.frame.orderId) });
    expect(w.state("WAIT001").status).toBe("waiting_payment"); // the repeat did not mark it again
  } finally { w.stop(); }
});

test("Moneypenny's signed game.paid notice marks the game paid once; bad signature, old time and other kinds of notice change nothing", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    await w.call("POST", "/pay/buy", ASK);
    const ev = w.fake.complete("WAIT001");
    const bad = await w.event(ev, "wrong-secret"); expect(bad.status).toBe(401); expect(w.state("WAIT001").status).toBe("waiting_payment");
    const old = await w.event(ev, "whsec", w.h.clock.ms - 10 * 60_000); expect(old.status).toBe(401);
    const good = await w.event(ev); expect(good.status).toBe(200); expect(w.state("WAIT001")).toEqual({ status: "ready", pay_state: "paid" });
    w.h.raw.run("UPDATE engagement SET status='waiting_payment', pay_state='waiting' WHERE id='WAIT001'");
    const twice = await w.event(ev); expect(twice.status).toBe(200);
    expect(w.state("WAIT001").status).toBe("waiting_payment"); // the second notice did not mark it again
    expect((await w.event({ id: "x", type: "credit.added", data: { game_ref: "WAIT001", product: "bingo" } })).json.ignored).toBe(true);
    expect((await w.event({ id: "y", type: "game.paid", data: { game_ref: "OTHER999", product: "someothergame" } })).json.ignored).toBe(true); // every notice reaches every endpoint
    expect((await w.event({ id: "z", type: "game.paid", data: { game_ref: "OTHER999", product: "bingo" } })).status).toBe(200); // a game this console never noted: nothing to tell
  } finally { w.stop(); }
});

test("backup path: /pay/check asks Moneypenny and tells the game when it is paid", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    await w.call("POST", "/pay/buy", ASK);
    expect((await w.call("POST", "/pay/check", ASK)).json.paid).toBe(false);
    w.fake.complete("WAIT001");
    expect((await w.call("POST", "/pay/check", ASK)).json.paid).toBe(true);
    expect(w.state("WAIT001").pay_state).toBe("paid");
  } finally { w.stop(); }
});

test("payment link: a console page /pay/<token>; the payee sees only an amount due (no credits balance, no e-mail); the money goes into the organizer's account for this game", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const l = await w.call("POST", "/pay/link", ASK);
    expect(l.json.url).toMatch(/^https:\/\/console\.test\/pay\/[A-Za-z0-9_-]{20,80}$/);
    const t = l.json.url.split("/pay/")[1];
    const info = await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false });
    expect(info.json.due).toEqual({ currency: "INR", amountMinor: 3000 * 70 }); expect(info.json.gameName).toBe("Corporate Bingo");
    const text = JSON.stringify(info.json); expect(text).not.toContain(w.alice.email); expect(info.json.balance).toBeUndefined(); expect(text).not.toContain('"credits"');
    const noMail = await w.call("POST", "/pay/link/start", { t }, { cookie: false }); expect(noMail.status).toBe(400);
    const s = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false });
    expect(s.json.frame.opts.prefill.email).toBe("demo9@demo-test.invalid");
    const done = await w.call("POST", "/pay/link/confirm", { t, orderId: s.json.frame.orderId, resp: w.fake.windowAnswer(s.json.frame.orderId) }, { cookie: false });
    expect(done.json).toEqual({ ok: true, paid: true });
    expect(w.state("WAIT001")).toEqual({ status: "ready", pay_state: "paid" });
    expect((await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false })).json).toMatchObject({ ok: true, covered: true, paid: true });
    expect((await w.call("GET", "/pay/link/info?t=" + "0".repeat(48), undefined, { cookie: false })).status).toBe(404); // round 10: an unknown link is refused with the link words
  } finally { w.stop(); }
});

test("a game that has ended: an earlier payment link and an open window start no payment; Buy now and a new link are refused", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1];
    const mail = { t, email: "demo9@demo-test.invalid" };
    expect((await w.call("POST", "/pay/link/start", mail, { cookie: false })).json.ok).toBe(true); // a window was opened while the game ran
    const real = w.h.adapter.payInfo!; // the game has ended: it says there is nothing to pay
    w.h.adapter.payInfo = async (e, o) => { const i = await real(e, o); return { ...i, item: null }; };
    const before = w.fake.state.calls.length;
    const info = await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false });
    expect(info.status).toBe(409); expect(info.json).toMatchObject({ ok: false, error: "closed" });
    const s = await w.call("POST", "/pay/link/start", mail, { cookie: false });
    expect(s.status).toBe(409); expect(s.json).toMatchObject({ ok: false, error: "closed" }); expect(s.json.frame).toBeUndefined();
    for (const p of ["/pay/pay", "/pay/buy", "/pay/link"]) expect((await w.call("POST", p, ASK)).json.ok).toBe(false);
    expect(w.fake.state.calls.slice(before).some((c) => /POST .*game_pay\/(start|link)/.test(c))).toBe(false);
  } finally { w.stop(); }
});

test("a payee who pays after the organizer's tab is closed: the game is still told, by the signed notice", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1];
    const s = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false });
    expect(s.json.ok).toBe(true);
    await w.event(w.fake.complete("WAIT001"));
    expect(w.state("WAIT001")).toEqual({ status: "ready", pay_state: "paid" });
  } finally { w.stop(); }
});

test("a game that is already paid cannot be bought twice from a link or from Buy now", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1];
    await w.call("POST", "/pay/pay", ASK);
    expect((await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false })).json).toMatchObject({ covered: true, paid: true });
    const again = await w.call("POST", "/pay/link", ASK); expect(again.status).toBe(409); expect(again.json.message).toBe("This game is already paid. Thank you."); // round 10: its own words (the game is paid)
  } finally { w.stop(); }
});

// X-01 (21 Dec 2026): the game says it is paid but the console has no note of it (paid through another route): no new order, no capture, no note.
test("X-01: a game that says it is paid, with no console note of it, gets no new order: Pay now, Buy now and a payment link are refused before Moneypenny is asked", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    w.h.raw.run("UPDATE engagement SET status='ready', pay_state='paid' WHERE id='WAIT001'"); // paid by another route; the console never noted it
    for (const p of ["/pay/pay", "/pay/buy", "/pay/link"]) {
      const r = await w.call("POST", p, ASK);
      expect([p, r.status, r.json.error]).toEqual([p, 409, "paid"]);
      expect(r.json.message).toBe("This game is already paid. Thank you."); // the plain words: nothing was captured, so no payment-claim sentence
    }
    expect(w.fake.state.calls.some((c) => /game_pay\/(start|link)/.test(c))).toBe(false); // Moneypenny was never asked for an order
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(6000); // no credits spent
    expect(w.raw.query("SELECT COUNT(*) AS c FROM pay_order").get()).toEqual({ c: 0 }); // no console note written
  } finally { w.stop(); }
});

test("X-01 (payee): a payment link made before the game was paid gets no new order from its start: refused with the plain already-paid words, Moneypenny is not asked", async () => {
  const w = await world();
  try {
    const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1]; // the organizer makes the link; the console notes the game
    w.h.raw.run("UPDATE engagement SET status='ready', pay_state='paid' WHERE id='WAIT001'"); // the game is paid by another order
    const before = w.fake.state.calls.length;
    const s = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false });
    expect(s.status).toBe(409); expect(s.json).toMatchObject({ ok: false, error: "paid", message: "This game is already paid. Thank you." });
    expect(w.fake.state.calls.slice(before).some((c) => /game_pay\/link\/start/.test(c))).toBe(false); // no new order was made
  } finally { w.stop(); }
});

// X-01 round 2 (21 Dec 2026): the paid check must not depend on the console's own note. A note is written before any proof of payment.
const PAID_ROUTES = ["/pay/pay", "/pay/buy", "/pay/link", "/pay/link/start"];
const markPaid = (w: any) => w.h.raw.run("UPDATE engagement SET status='ready', pay_state='paid' WHERE id='WAIT001'"); // paid by another route
const startPaid = (w: any, p: string, t: string) => (p === "/pay/link/start" ? w.call("POST", p, { t, email: "demo9@demo-test.invalid" }, { cookie: false }) : w.call("POST", p, ASK));
const noOrderMade = (w: any, from = 0) => expect(w.fake.state.calls.slice(from).some((c: string) => /game_pay\/(start|link\/start)/.test(c))).toBe(false);

for (const p of PAID_ROUTES) {
  test(`X-01 round 2: ${p}: a paid game with no console note is refused, no new order`, async () => {
    const w = await world();
    try {
      w.fake.give(w.alice.email, 2000);
      const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1]; // makes a link for the payee route
      w.raw.query("DELETE FROM pay_order").run(); // no console note at all
      markPaid(w);
      const before = w.fake.state.calls.length;
      const r = await startPaid(w, p, t);
      expect([p, r.status]).toEqual([p, 409]);
      noOrderMade(w, before);
      expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(2000);
    } finally { w.stop(); }
  });

  test(`X-01 round 2: ${p}: a paid game whose note came from an earlier unpaid attempt is refused`, async () => {
    const w = await world();
    try {
      w.fake.give(w.alice.email, 2000);
      const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1]; // the earlier unpaid attempt leaves a note
      expect(w.raw.query("SELECT COUNT(*) AS c FROM pay_order").get()).toEqual({ c: 1 });
      markPaid(w);
      const before = w.fake.state.calls.length;
      const r = await startPaid(w, p, t);
      expect([p, r.status]).toEqual([p, 409]);
      noOrderMade(w, before);
      expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(2000);
    } finally { w.stop(); }
  });
}

test("X-01 round 2: /pay/confirm with an invented order on a paid game leaves no note, so a later start is still refused", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    markPaid(w);
    await w.call("POST", "/pay/confirm", { ...ASK, orderId: "order_invented", resp: { razorpay_order_id: "order_invented", razorpay_payment_id: "pay_x", razorpay_signature: "sig_x" } });
    expect(w.raw.query("SELECT COUNT(*) AS c FROM pay_order").get()).toEqual({ c: 0 });
    for (const p of ["/pay/pay", "/pay/buy", "/pay/link"]) { const r = await w.call("POST", p, ASK); expect([p, r.status, r.json.error]).toEqual([p, 409, "paid"]); }
    noOrderMade(w);
  } finally { w.stop(); }
});

test("X-01 round 2: a repeat of the order Moneypenny already holds still finishes, even when the game now says paid", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const b = await w.call("POST", "/pay/buy", ASK); expect(b.json.ok).toBe(true); // Moneypenny now holds an open order for this game
    markPaid(w);
    const again = await w.call("POST", "/pay/buy", ASK);
    expect(again.status).toBe(200); expect(again.json.ok).toBe(true); expect(again.json.frame.orderId).toBe(b.json.frame.orderId); // the same order, not a new one
    const link = await w.call("POST", "/pay/link", ASK); expect(link.status).toBe(200); // the held order lets the repeat through on the link route too
  } finally { w.stop(); }
});

// X-01 round 3 (21 Dec 2026): "Moneypenny holds an order for this game" is not enough. The held order must be the SAME order: same game id, game, size and amount.
// Each test makes Moneypenny hold a real open order, marks the game paid, then changes what Moneypenny holds (as a stale tab or a different order would leave it).
const heldThenPaid = async (w: any) => { w.fake.give(w.alice.email, 2000); const b = await w.call("POST", "/pay/buy", ASK); expect(b.json.ok).toBe(true); markPaid(w); return b; };

for (const p of ["/pay/pay", "/pay/buy", "/pay/link"]) {
  test(`X-01 round 3: ${p}: Moneypenny holds an order for this game but for a DIFFERENT amount: refused, no new order`, async () => {
    const w = await world();
    try {
      await heldThenPaid(w);
      w.fake.games.get("WAIT001")!.credits = 3400; // Moneypenny's order for this game is another amount than the 5000 on the screen
      const before = w.fake.state.calls.length;
      const r = await w.call("POST", p, ASK);
      expect([p, r.status, r.json.error]).toEqual([p, 409, "paid"]);
      noOrderMade(w, before);
      expect(w.fake.state.calls.slice(before).some((c: string) => /game_pay\/link$/.test(c))).toBe(false);
    } finally { w.stop(); }
  });

  test(`X-01 round 3: ${p}: Moneypenny holds an order for this game but for a different size: refused, no new order`, async () => {
    const w = await world();
    try {
      await heldThenPaid(w);
      w.fake.games.get("WAIT001")!.item = "100"; // Moneypenny's order is for size 100, the screen says 250
      const before = w.fake.state.calls.length;
      const r = await w.call("POST", p, ASK);
      expect([p, r.status, r.json.error]).toEqual([p, 409, "paid"]);
      noOrderMade(w, before);
      expect(w.fake.state.calls.slice(before).some((c: string) => /game_pay\/link$/.test(c))).toBe(false);
    } finally { w.stop(); }
  });
}

test("X-01 round 3: a start with no price on it cannot be matched to the held order: refused", async () => {
  const w = await world();
  try {
    await heldThenPaid(w);
    const before = w.fake.state.calls.length;
    const r = await w.call("POST", "/pay/link", { game: "bingo", eid: "WAIT001", item: "250" }); // no price to compare
    expect([r.status, r.json.error]).toEqual([409, "paid"]);
    expect(w.fake.state.calls.slice(before).some((c: string) => /game_pay\/link$/.test(c))).toBe(false);
  } finally { w.stop(); }
});

test("X-01 round 3: /pay/link/start: Moneypenny holds an order for this game but for another amount: refused with the review words, no new order", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1];
    const first = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false }); expect(first.status).toBe(200); // Moneypenny now holds the order the link shows
    w.raw.query("DELETE FROM pay_order").run(); // no console note: the identity check is the only guard
    markPaid(w);
    for (const o of w.fake.orders.values()) o.amountMinor += 7000; // the held order is now another amount than the link shows
    const before = w.fake.state.calls.length;
    const r = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false });
    expect([r.status, r.json.error]).toEqual([409, "review"]);
    noOrderMade(w, before);
  } finally { w.stop(); }
});

test("X-01 round 3: the SAME order (same game, size, amount), awaiting payment: the retry is allowed and finishes", async () => {
  const w = await world();
  try {
    const b = await heldThenPaid(w);
    const again = await w.call("POST", "/pay/buy", ASK);
    expect(again.status).toBe(200); expect(again.json.frame.orderId).toBe(b.json.frame.orderId); // the same order again, nothing new
    expect((await w.call("POST", "/pay/link", ASK)).status).toBe(200);
  } finally { w.stop(); }
  const v = await world();
  try { // the payee route: same order, link amount equal to the held order
    v.fake.give(v.alice.email, 2000);
    const l = await v.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1];
    const s1 = await v.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false }); expect(s1.status).toBe(200);
    markPaid(v);
    const s2 = await v.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false });
    expect(s2.status).toBe(200); expect(s2.json.frame.orderId).toBe(s1.json.frame.orderId);
  } finally { v.stop(); }
});

test("X-01 round 3: an unpaid game still starts normally (the identity check never touches it)", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const before = w.fake.state.calls.length;
    expect((await w.call("POST", "/pay/buy", ASK)).status).toBe(200);
    expect(w.fake.state.calls.slice(before).some((c: string) => /game_pay\/status/.test(c))).toBe(false); // an unpaid game never asks Moneypenny for the held order
  } finally { w.stop(); }
});

test("X-01 round 2: an unpaid game still starts normally on every start route", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const l = await w.call("POST", "/pay/link", ASK); expect(l.status).toBe(200);
    const t = l.json.url.split("/pay/")[1];
    expect((await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false })).status).toBe(200);
    expect((await w.call("POST", "/pay/buy", ASK)).status).toBe(200);
  } finally { w.stop(); }
  const v = await world();
  try { v.fake.give(v.alice.email, 6000); expect((await v.call("POST", "/pay/pay", ASK)).json).toEqual({ ok: true, paid: true }); } finally { v.stop(); }
});

test("the console talks to the game and to Moneypenny only: never IT Services, never Razorpay by name", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000); await w.call("POST", "/pay/pay", ASK);
    expect([...new Set(w.hosts)]).toEqual([w.h.origin]);
    const src = readFileSync(new URL("../functions/_lib/pay-core.ts", import.meta.url), "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n").replace(/razorpay_(order_id|payment_id|signature)/g, "").replace("itservices-rajat-agarwal.pages.dev", "").replace(/\bRAZORPAY_INTERNATIONAL\b/g, ""); // the window's own address is a setting, not a call
    expect(src).not.toMatch(/razorpay|itservices|it-services|api\/pay\//i);
  } finally { w.stop(); }
});

test("game names here are the names in config/games.json", () => {
  const cfg = JSON.parse(readFileSync(new URL("../config/games.json", import.meta.url), "utf8")).games;
  expect(Object.fromEntries(cfg.map((g: any) => [g.id, g.name]))).toEqual(GAME_NAMES);
});

// ---- seamless: everything the organizer, host and payee see is a console screen ----
test("the screen flips to Paid by itself: while the purchase is open the quote says 'waiting'; after the notice (even on a reopened tab) it says 'paid'; the payee's page says paid too", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const l = await w.call("POST", "/pay/link", ASK); const t = l.json.url.split("/pay/")[1];
    await w.call("POST", "/pay/buy", ASK);
    const q1 = await w.call("GET", Q); expect(q1.json.paid).toBe(false); expect(q1.json.waiting).toBe(true);
    await w.event(w.fake.complete("WAIT001"));
    const q2 = await w.call("GET", Q); expect(q2.json).toMatchObject({ ok: true, paid: true });
    const i = await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false }); expect(i.json).toMatchObject({ ok: true, covered: true, paid: true });
  } finally { w.stop(); }
});

test("the payee's link is a console page: /pay/<token> serves the one payee page (no redirect, no other site)", async () => {
  const w = await world();
  try {
    const asked: string[] = [];
    const assets = async (p: string) => { asked.push(p); return new Response("<html>payee page</html>", { status: 200 }); };
    const r = await handlePay(new Request(CONSOLE + "/pay/" + "a".repeat(43)), w.env, w.h.clock.ms, { mnp: w.fake.mnp, assets });
    expect(r.status).toBe(200); expect(await r.text()).toContain("payee page"); expect(asked).toEqual(["/pay-link.html"]); expect(r.headers.get("location")).toBe(null);
  } finally { w.stop(); }
});

test("the organizer's e-mail is kept sealed in the console's own note of the order", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000); await w.call("POST", "/pay/pay", ASK);
    const rows = w.raw.query("SELECT * FROM pay_order").all() as any[];
    expect(rows.length).toBe(1); expect(rows[0].state).toBe("told");
    expect(JSON.stringify(rows).toLowerCase()).not.toContain(w.alice.email.toLowerCase());
  } finally { w.stop(); }
});

test("error words: nothing the organizer or payee reads names the backend, and Moneypenny's own error text is never shown", async () => {
  const w = await world();
  try {
    const seen: string[] = [];
    const note = (r: any) => { if (r?.json?.message) seen.push(r.json.message); };
    w.fake.state.down = true;
    note(await w.call("GET", Q)); note(await w.call("POST", "/pay/pay", ASK)); note(await w.call("POST", "/pay/buy", ASK)); note(await w.call("POST", "/pay/link", ASK));
    w.fake.state.down = false;
    note(await w.call("GET", Q, undefined, { cookie: false })); note(await w.call("GET", "/pay/link/info?t=" + "0".repeat(48), undefined, { cookie: false }));
    note(await w.call("POST", "/pay/pay", { game: "x" })); w.fake.give(w.alice.email, 2000); note(await w.call("POST", "/pay/pay", ASK)); // short of credits
    note(await w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=999")); // an error code from Moneypenny: our own words
    note(await w.call("GET", "/pay/nothing"));
    const src = readFileSync(new URL("../functions/_lib/pay-core.ts", import.meta.url), "utf8");
    for (const m of src.match(/^  [a-zA-Z]+: "[^"]+",$/gm) || []) seen.push(m);
    expect(seen.length).toBeGreaterThan(8);
    for (const s of seen) expect(s).not.toMatch(/moneypenny|\bapi\b|it services|razorpay|payu|server|exception|\berror\b|failed|invalid|undefined|text the console must not show/i);
  } finally { w.stop(); }
});

// ---- audit B fixes ----
import { mnpClient } from "../functions/_lib/pay-core";

test("C-2/C-6: link creation and start always use a fresh idempotency key (an old answer is never replayed, so a second link has its token and a stale 'short' answer is never repeated); a plain call keeps the repeatable key", async () => {
  const seen: string[] = [];
  const stub = (async (_u: any, init: any) => { seen.push(init.headers["idempotency-key"] ?? ""); return new Response("{}", { status: 200 }); }) as typeof fetch;
  const env: any = { MNP_URL: "https://mnp.test", MNP_KEY: "k", MNP_SECRET: "s" };
  const c = mnpClient(env, stub);
  await c.post("/v1/game_pay/link", { a: 1 }, { fresh: true }); await c.post("/v1/game_pay/link", { a: 1 }, { fresh: true });
  expect(seen[0]).not.toBe(seen[1]);
  await c.post("/v1/game_pay/confirm", { a: 1 }); await c.post("/v1/game_pay/confirm", { a: 1 });
  expect(seen[2]).toBe(seen[3]);
  const w = await world();
  try {
    const used: Array<[string, boolean]> = []; const real = w.fake.mnp.post;
    (w.fake.mnp as any).post = async (p: string, b: any, o?: any) => { used.push([p, !!o?.fresh]); return real(p, b); };
    w.fake.give(w.alice.email, 2000);
    await w.call("POST", "/pay/link", ASK); await w.call("POST", "/pay/link", ASK); await w.call("POST", "/pay/buy", ASK);
    expect(used.filter(([p]) => p === "/v1/game_pay/link" || p === "/v1/game_pay/start").every(([, f]) => f)).toBe(true);
    expect(used.filter(([p]) => p === "/v1/game_pay/link").length).toBe(2);
  } finally { w.stop(); }
});

test("C-2: a second payment link for the same game is made, has its own token, and the first one stops working", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const a = await w.call("POST", "/pay/link", ASK), b = await w.call("POST", "/pay/link", ASK);
    expect(a.json.ok && b.json.ok).toBe(true); expect(a.json.url).not.toBe(b.json.url);
    expect((await w.call("GET", "/pay/link/info?t=" + a.json.url.split("/pay/")[1], undefined, { cookie: false })).status).toBe(404); // round 10: a replaced link is refused with the link words
    expect((await w.call("GET", "/pay/link/info?t=" + b.json.url.split("/pay/")[1], undefined, { cookie: false })).json.ok).toBe(true);
  } finally { w.stop(); }
});

test("C-5: the price the screen showed is pinned: if the list moved since, nothing is taken and the organizer is told the price changed; without a price the call is refused", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    const r = await w.call("POST", "/pay/pay", { ...ASK, price: 4000 }); // the screen showed 4,000; the list now says 5,000
    expect([r.status, r.json.error]).toEqual([503, "busy"]); expect(r.json.message).toBe("Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game."); // WO-07 CON-01: the start call was sent
    expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(6000); expect(w.state("WAIT001").status).toBe("waiting_payment");
    const none = await w.call("POST", "/pay/pay", { game: "bingo", eid: "WAIT001", item: "250" }); expect(none.status).toBe(400);
    expect((await w.call("POST", "/pay/pay", ASK)).json.paid).toBe(true);
  } finally { w.stop(); }
});

test("C-7: the payee's calls are limited per link and per address, so nobody can use up the console's budget at Moneypenny", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const t = (await w.call("POST", "/pay/link", ASK)).json.url.split("/pay/")[1];
    let slow = 0;
    for (let i = 0; i < 14; i++) { const r = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false }); if (r.status === 429) slow++; }
    expect(slow).toBeGreaterThan(0); expect((await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false })).json.message).toBe("Too many requests just now. The game stays as it is."); // round 13: no retry instruction
  } finally { w.stop(); }
});

test("C-8: the payee page keeps the console's security headers (no framing, no referrer, the CSP of the asset)", async () => {
  const w = await world();
  try {
    const assets = async () => new Response("<html></html>", { headers: { "content-security-policy": "default-src 'self'", "referrer-policy": "no-referrer" } });
    const r = await handlePay(new Request(CONSOLE + "/pay/" + "a".repeat(43)), w.env, w.h.clock.ms, { mnp: w.fake.mnp, assets });
    expect(r.headers.get("content-security-policy")).toBe("default-src 'self'"); expect(r.headers.get("x-frame-options")).toBe("DENY"); expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    const bare = await handlePay(new Request(CONSOLE + "/pay/" + "a".repeat(43)), w.env, w.h.clock.ms, { mnp: w.fake.mnp, assets: async () => new Response("<html></html>") });
    expect(bare.headers.get("x-frame-options")).toBe("DENY"); expect(bare.headers.get("referrer-policy")).toBe("no-referrer");
  } finally { w.stop(); }
});

test("N-1: an open payee tab (looks every POLL_MS) stays far under the per-address look limit for a whole hour, and a burst of looks is still refused", async () => {
  const src = readFileSync(new URL("../public/pay-link.js", import.meta.url), "utf8");
  const pollMs = Number((src.match(/const POLL_MS = (\d+)/) || [])[1]);
  const cap = Number((src.match(/\+\+n > (\d+)/) || [])[1]);
  expect(pollMs).toBeGreaterThanOrEqual(15000);
  const perHour = 3600000 / pollMs;
  expect(perHour * 2).toBeLessThan(PAYEE_INFO_PER_HOUR); // even two tabs behind one office address
  expect(cap).toBeLessThanOrEqual(PAYEE_INFO_PER_HOUR / 2);
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const t = (await w.call("POST", "/pay/link", ASK)).json.url.split("/pay/")[1];
    let refused = 0;
    for (let i = 0; i < Math.ceil(perHour * 2); i++) { const r = await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false }); if (r.status === 429) refused++; }
    expect(refused).toBe(0);
    for (let i = 0; i < PAYEE_INFO_PER_HOUR; i++) { const r = await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false }); if (r.status === 429) refused++; }
    expect(refused).toBeGreaterThan(0);
  } finally { w.stop(); }
});

// ---- INR + US$ (owner decisions 6 Dec 2026): country default, the host's switch, the one price table, refusal of anything else ----
import { PRICE_TABLE, currencyByCountry, currencyOf, sizesIn } from "../functions/_lib/pay-core";
const reqFrom = (country?: string, cf?: string) => { const r: any = new Request(CONSOLE + "/pay/quote", { headers: country ? { "cf-ipcountry": country } : {} }); if (cf) r.cf = { country: cf }; return r as Request; };

test("CUR-1: India -> INR, any other country -> USD, unknown -> INR (request.cf.country first, else CF-IPCountry)", () => {
  expect(currencyByCountry(reqFrom("IN"))).toBe("INR");
  expect(currencyByCountry(reqFrom("US"))).toBe("USD");
  expect(currencyByCountry(reqFrom("GB"))).toBe("USD");
  expect(currencyByCountry(reqFrom())).toBe("INR");
  expect(currencyByCountry(reqFrom("XX"))).toBe("INR");
  expect(currencyByCountry(reqFrom("US", "IN"))).toBe("INR"); // cf.country wins
  expect(currencyOf(reqFrom("IN"), "USD")).toBe("USD"); // the host's switch wins over the country
  expect(currencyOf(reqFrom("US"), "INR")).toBe("INR");
  for (const bad of ["EUR", "usd", "GBP", 5]) expect(currencyOf(reqFrom("US"), bad)).toBeNull();
});

test("CUR-2: the eight sizes carry the exact table figures in both currencies (housie TB.PACKS)", () => {
  expect(PRICE_TABLE).toEqual([[100, 2399, 34], [250, 3499, 51], [500, 4699, 67], [750, 5899, 84], [1000, 7099, 101], [2500, 11799, 169], [5000, 17699, 253], [10000, 29499, 421]]);
  expect(sizesIn("INR").map((z) => z.amountMinor)).toEqual([239900, 349900, 469900, 589900, 709900, 1179900, 1769900, 2949900]);
  expect(sizesIn("USD").map((z) => z.amountMinor)).toEqual([3400, 5100, 6700, 8400, 10100, 16900, 25300, 42100]);
});

test("CUR-3: the quote answers in the country's currency; the host's choice switches it; Buy now sends that currency to Moneypenny", async () => {
  const w = await world();
  w.env.RAZORPAY_INTERNATIONAL = "1"; // US$ needs the owner's switch (REG-S0536)
  try {
    w.fake.give(w.alice.email, 2000);
    const us = await w.call("GET", Q, undefined, { headers: { "cf-ipcountry": "US" } });
    expect(us.json.currency).toBe("USD"); expect(us.json.currencyDefault).toBe("USD"); expect(us.json.sizes[0]).toEqual({ games: 100, currency: "USD", amountMinor: 3400 });
    const inr = await w.call("GET", Q + "&currency=INR", undefined, { headers: { "cf-ipcountry": "US" } });
    expect(inr.json.currency).toBe("INR"); expect(inr.json.sizes[7].amountMinor).toBe(2949900);
    expect((await w.call("GET", Q, undefined, { headers: { "cf-ipcountry": "IN" } })).json.currency).toBe("INR");
    await w.call("POST", "/pay/buy", { ...ASK, currency: "USD" }, { headers: { "cf-ipcountry": "IN" } });
    expect(w.fake.state.bodies.filter((x: any) => x.p === "/v1/game_pay/start").at(-1).b.currency).toBe("USD");
    await w.call("POST", "/pay/buy", ASK, { headers: { "cf-ipcountry": "IN" } });
    expect(w.fake.state.bodies.filter((x: any) => x.p === "/v1/game_pay/start").at(-1).b.currency).toBe("INR");
  } finally { w.stop(); }
});

test("CUR-4: an unsupported currency is refused politely and Moneypenny is not asked", async () => {
  const w = await world();
  try {
    const q = await w.call("GET", Q + "&currency=EUR");
    expect(q.status).toBe(400); expect(q.json.error).toBe("currency");
    const b = await w.call("POST", "/pay/buy", { ...ASK, currency: "EUR" });
    expect(b.status).toBe(400); expect(b.json.error).toBe("currency");
    expect(w.fake.state.calls.filter((c: string) => c.includes("game_pay"))).toEqual([]);
  } finally { w.stop(); }
});

test("CUR-5: the shared pay link carries the host's currency to Moneypenny; anything else is refused", async () => {
  const w = await world();
  w.env.RAZORPAY_INTERNATIONAL = "1"; // US$ needs the owner's switch (REG-S0536)
  try {
    await w.call("POST", "/pay/link", { ...ASK, currency: "USD" }, { headers: { "cf-ipcountry": "IN" } });
    expect(w.fake.state.bodies.filter((x: any) => x.p === "/v1/game_pay/link").at(-1).b.currency).toBe("USD");
    await w.call("POST", "/pay/link", ASK, { headers: { "cf-ipcountry": "US" } });
    expect(w.fake.state.bodies.filter((x: any) => x.p === "/v1/game_pay/link").at(-1).b.currency).toBe("USD");
    await w.call("POST", "/pay/link", ASK, { headers: { "cf-ipcountry": "IN" } });
    expect(w.fake.state.bodies.filter((x: any) => x.p === "/v1/game_pay/link").at(-1).b.currency).toBe("INR");
    const n = w.fake.state.bodies.length;
    expect((await w.call("POST", "/pay/link", { ...ASK, currency: "EUR" })).status).toBe(400);
    expect(w.fake.state.bodies.length).toBe(n);
  } finally { w.stop(); }
});

// L2 (audit console-049-A): the console never sets the charged amount. The browser's `price` travels only as the
// `credits` guard; any amount field in the request is dropped; a lower price is refused by Moneypenny and nothing is opened.
// FALSIFIED BY: forward `amount_minor`/`amount` from the request in gp(), or send a fixed lower credits: this test fails.
test("PRICE-GUARD: a lower price or an amount in the request never changes the charge; only Moneypenny's answer is used", async () => {
  const w = await world();
  try {
    const starts = () => w.fake.state.bodies.filter((x: any) => x.p === "/v1/game_pay/start");
    const keys = ["credits", "currency", "email", "item", "order_ref", "product"];
    const low = await w.call("POST", "/pay/buy", { ...ASK, price: 1, amount: 1, amount_minor: 1, amountMinor: 1, credits: 1 });
    let sent = starts().at(-1).b;
    expect(Object.keys(sent).sort()).toEqual(keys);
    expect(sent.credits).toBe(1); // only the guard
    expect(JSON.stringify(sent)).not.toMatch(/amount/i);
    expect(low.json.ok).not.toBe(true); expect(low.json.frame).toBeUndefined(); expect(low.json.paid).not.toBe(true);
    const good = await w.call("POST", "/pay/buy", { ...ASK, amount: 1, amount_minor: 1, amountMinor: 1 });
    sent = starts().at(-1).b;
    expect(Object.keys(sent).sort()).toEqual(keys);
    expect(sent.credits).toBe(5000);
    expect(JSON.stringify(sent)).not.toMatch(/amount/i);
    expect(good.json.ok).toBe(true);
    const link = await w.call("POST", "/pay/link", { ...ASK, price: 1, amount_minor: 1 });
    const lb = w.fake.state.bodies.filter((x: any) => x.p === "/v1/game_pay/link").at(-1).b;
    expect(Object.keys(lb).sort()).toEqual(keys); expect(lb.credits).toBe(1); expect(JSON.stringify(lb)).not.toMatch(/amount/i);
    expect(link.status).toBeGreaterThan(0);
  } finally { w.stop(); }
});

// ---- US dollars need the owner's switch (REG-S0536, decision D-21) ----
test("US dollars with the switch off: Buy now and a new payment link are refused before Moneypenny is asked; rupees work", async () => {
  const w = await world();
  try {
    for (const p of ["/pay/buy", "/pay/link"]) {
      const r = await w.call("POST", p, { ...ASK, currency: "USD" });
      expect([p, r.status, r.json.error]).toEqual([p, 409, "currency"]);
      expect(r.json.message).toBe("Payment in US dollars is not open yet. Please pick Indian rupees.");
    }
    expect(w.fake.state.calls.filter((c) => c.startsWith("POST "))).toEqual([]);
    const inr = await w.call("POST", "/pay/buy", { ...ASK, currency: "INR" });
    expect(inr.json.frame.opts.currency).toBe("INR");
    const us = { headers: { "cf-ipcountry": "US" } }; // abroad with no choice: rupees while the switch is off
    const q = await w.call("GET", Q, undefined, us);
    expect([q.json.currency, q.json.currencyDefault]).toEqual(["INR", "INR"]);
    for (const p of ["/pay/buy", "/pay/link"]) expect((await w.call("POST", p, ASK, us)).json.ok).toBe(true);
    expect(w.fake.state.bodies.filter((x) => x.p.startsWith("/v1/game_pay/")).map((x) => x.b.currency)).toEqual(["INR", "INR", "INR"]);
  } finally { w.stop(); }
});

test("US dollars with the switch on: the order carries USD to Moneypenny", async () => {
  const w = await world();
  try {
    w.env.RAZORPAY_INTERNATIONAL = "1";
    const r = await w.call("POST", "/pay/buy", { ...ASK, currency: "USD" });
    expect(r.status).toBe(200);
    expect(w.fake.state.bodies.find((x) => x.p === "/v1/game_pay/start")?.b.currency).toBe("USD");
  } finally { w.stop(); }
});

test("US dollars with the switch off: a payment link in US$ makes no order for the payee", async () => {
  const w = await world();
  try {
    const l = await w.call("POST", "/pay/link", ASK);
    const t = String(l.json.url).split("/pay/")[1];
    const get = w.fake.mnp.get;
    w.fake.mnp.get = async (p: string) => { const r = await get(p); return p.startsWith("/v1/game_pay/link?") ? { ...r, body: { ...r.body, currency: "USD" } } : r; };
    const s = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false });
    expect([s.status, s.json.error]).toEqual([409, "currency"]);
    expect(w.fake.state.calls).not.toContain("POST /v1/game_pay/link/start");
  } finally { w.stop(); }
});

test("US dollars with the switch off: a payment window in US$ is never handed to the page", async () => {
  const w = await world();
  try {
    const post = w.fake.mnp.post;
    w.fake.mnp.post = async (p: string, b: any) => { const r: any = await post(p, b); if (r.body?.order?.payframe) r.body.order.payframe.currency = "USD"; return r; };
    const r = await w.call("POST", "/pay/buy", ASK);
    expect(r.json.ok).toBe(false);
    expect(r.json.frame).toBeUndefined();
  } finally { w.stop(); }
});
