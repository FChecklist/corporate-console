// WO-07 (23 Dec 2026). Project CORP_TAMBOLA (console). Version 0.5.3. Change ID: WO-07 (decision pack D-02 and D-10, owner answers A).
// Purpose: pins each 21 Dec audit fix CON-01..CON-08 on the paid path, and each D-10 checkout rule the console itself carries.
// Rules that live in Moneypenny (the daily rate +5%, the 2-hour order hold, the spare pack) are not the console's: they are listed in the PR as not verified here.
// Run: bun test --isolate tests/wo07-pay-audit.test.ts
import { test, expect } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { Window } from "happy-dom";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { handlePay, MSG, softError } from "../functions/_lib/pay-core";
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
const CLAIM = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.";
const RESP = { razorpay_order_id: "a", razorpay_payment_id: "b", razorpay_signature: "c" };
const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

// ---------------- CON-01: after a start call only the owner sentence; a refusal before any call says noCapture ----------------
test("CON-01: every Moneypenny refusal of the start call (own-word codes, short, price moved) is the owner sentence", async () => {
  for (const code of ["no_item", "no_pack_covers", "price_changed", "account_frozen", "game_ref_used", "too_many_new_accounts", "already_paid"]) {
    const w = await world();
    try {
      w.fake.give(w.alice.email, 6000);
      const orig = w.fake.mnp.post; w.fake.mnp.post = (async (p: string, b: any, o: any) => p === "/v1/game_pay/start" ? { status: 409, body: { ok: false, error: { code } } } : orig(p, b, o)) as any;
      for (const route of ["/pay/pay", "/pay/buy"]) { const r = await w.call("POST", route, ASK); expect([code, route, r.status, r.json.message, r.json.noCapture]).toEqual([code, route, 503, CLAIM, undefined]); }
    } finally { w.stop(); }
  }
  const w = await world(); // credits short: Moneypenny answers insufficient_credits after the start call
  try { w.fake.give(w.alice.email, 2000); const r = await w.call("POST", "/pay/pay", ASK); expect([r.status, r.json.message]).toEqual([503, CLAIM]); expect(w.fake.accounts.get(w.alice.email.toLowerCase())).toBe(2000); } finally { w.stop(); }
});
test("CON-01: a pay or buy refused BEFORE the start call carries noCapture:true (no price, bad currency, not the organizer, already paid)", async () => {
  const w = await world();
  try {
    const bob = w.ctx.people.bob; await w.signAs(bob.email, bob.sub);
    for (const route of ["/pay/pay", "/pay/buy"]) {
      expect((await w.call("POST", route, { game: "bingo", eid: "WAIT001", item: "250" })).json).toMatchObject({ ok: false, error: "invalid", noCapture: true });
      expect((await w.call("POST", route, { ...ASK, currency: "EUR" })).json).toMatchObject({ ok: false, error: "currency", noCapture: true });
      expect((await w.callAs("b".repeat(64), "POST", route, ASK)).json).toMatchObject({ ok: false, error: "not_yours", noCapture: true });
    }
    expect(w.fake.state.calls.filter((c: string) => c.includes("game_pay/start"))).toEqual([]);
  } finally { w.stop(); }
});
test("CON-01 (client): only noCapture:true puts the capture flag back; the old list of refusals is gone", async () => {
  const src = read("packages/game-pack/zc-flow.js");
  expect(src).not.toContain("PRE_CAPTURE_REFUSALS = [[");
  for (const [body, want] of [[{ ok: false, noCapture: true, error: "not_yours", message: MSG.notYours }, false], [{ ok: false, error: "busy", message: CLAIM }, true]] as const) {
    const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/pay": () => ({ status: body.error === "busy" ? 503 : 403, body }) });
    try { await tick(); await t.F.payClick("pay"); await tick(); expect(t.F.pay.captureIssued).toBe(want); } finally { t.stop(); }
  }
});

// ---------------- CON-02: no help words and no "already paid" after a capture call or a window ----------------
test("CON-02: on start and window routes the no-credit codes and already_paid give the owner sentence; read routes keep their own words", async () => {
  for (const code of ["payer_mismatch", "order_mismatch", "payment_mismatch", "order_already_paid", "duplicate_ref", "payment_conflict", "payment_reversed", "amount_exceeds_payment", "already_paid"]) {
    for (const route of ["start", "window"] as const) { const b: any = await softError(code, route).json(); expect([code, route, b.message]).toEqual([code, route, CLAIM]); }
  }
  expect(((await softError("payer_mismatch", "read").json()) as any).message).toBe(MSG.startBlocked);
  expect(read("functions/_lib/pay-core.ts")).not.toMatch(/afterCapture\("noCredit"\)/);
});

// ---------------- CON-03: after a window finished, only the owner sentence ----------------
test("CON-03: the game page and the payee page show only the owner sentence once a payment window finished (paid or failed), and the watch never ends silently", () => {
  const zc = read("packages/game-pack/zc-flow.js"), pl = read("public/pay-link.js");
  expect(zc).toMatch(/t === "paid"\) \{ pay\.windowDone = true; payOverlayClose\(\); pay\.note = PAY\.claim;/);
  expect(zc).toMatch(/t === "failed"\) \{ pay\.windowDone = true; payOverlayClose\(\); pay\.note = PAY\.claim;/);
  expect(zc).toContain("pay.windowDone ? PAY.claim : PAY.waiting");
  expect(zc).toContain("if (++n > 240) { payStop(); pay.note = pay.captureIssued || pay.windowDone ? PAY.claim : PAY.checkFailed;");
  expect(zc).not.toMatch(/pay\.note = PAY\.(checking|windowFailed)/);
  expect(pl).not.toContain("WINDOW_FAILED");
  expect(pl).not.toContain("Checking your payment");
  expect(pl).toMatch(/m === "failed"\) \{ closeFrame\(\); windowDone = true; \$\("msg"\)\.textContent = CLAIM;/);
});

// ---------------- CON-04: the flag survives a reload or a new tab ----------------
test("CON-03: once a payment window finished, neither page offers to open it again beside 'do not pay again'", () => {
  const zc = read("packages/game-pack/zc-flow.js"), pl = read("public/pay-link.js");
  expect(zc).toContain("pay.frame && !pay.windowDone ? [");
  expect(pl.match(/textContent = CLAIM; \$\("go"\)\.hidden = true;/g)!.length).toBe(2); // paid-window and failed-window paths
});
test("CON-03: a hidden button on the payee page is really hidden (its class sets display)", () => {
  expect(read("public/pay-link.css")).toMatch(/\.btn\[hidden\] \{ display: none; \}/);
});
test("CON-04: a quote that says an order is waiting sets the flag and keeps it for this game; a fresh page with the kept flag shows the owner sentence on a failed look", async () => {
  const t = boot({ ...quoteOk({ ...Q_SHORT, waiting: true }) });
  try { await tick(); expect(t.F.pay.captureIssued).toBe(true); expect(t.win.localStorage.getItem("zf-cap:WAIT001")).toBe("1"); } finally { t.stop(); }
  const t2 = boot({ ...quoteOk(Q_SHORT), "POST /pay/check": () => ({ status: 500, body: null }) }, { stored: { "zf-cap:WAIT001": "1" } });
  try { await tick(); expect(t2.F.pay.captureIssued).toBe(true); await t2.F.payCheckOnce(); await tick(); expect(t2.d.getElementById("zf-paynote").textContent).toBe(CLAIM); } finally { t2.stop(); }
  const t3 = boot({ ...quoteOk(Q_SHORT), "POST /pay/check": () => ({ status: 500, body: null }) });
  try { await tick(); expect(t3.F.pay.captureIssued).toBe(false); await t3.F.payCheckOnce(); await tick(); expect(t3.d.getElementById("zf-paynote").textContent).toBe("The payment status could not be checked just now."); } finally { t3.stop(); }
});

// ---------------- CON-05: confirm after a window ----------------
test("CON-05: after a payment window, /pay/confirm refusals (sign-in, page not ours, incomplete, not the organizer) keep their status and give the owner sentence", async () => {
  const w = await world();
  try {
    const conf = { ...ASK, orderId: "o1", resp: RESP };
    const r401 = await w.call("POST", "/pay/confirm", conf, { cookie: false }); expect([r401.status, r401.json.error, r401.json.message]).toEqual([401, "sign_in", CLAIM]);
    const r403 = await w.call("POST", "/pay/confirm", conf, { headers: { "x-console": "0" } }); expect([r403.status, r403.json.error, r403.json.message]).toEqual([403, "csrf", CLAIM]);
    const r400 = await w.call("POST", "/pay/confirm", { ...ASK }); expect([r400.status, r400.json.message]).toEqual([400, CLAIM]);
    const bob = w.ctx.people.bob; await w.signAs(bob.email, bob.sub);
    const rNo = await w.callAs("b".repeat(64), "POST", "/pay/confirm", conf); expect([rNo.status, rNo.json.error, rNo.json.message]).toEqual([403, "not_yours", CLAIM]);
    const p400 = await w.call("POST", "/pay/link/confirm", { t: "T".repeat(40) }, { cookie: false }); expect(p400.json.message).toBe(CLAIM);
    const pBad = await w.call("POST", "/pay/link/confirm", { t: "!" }, { cookie: false }); expect([pBad.status, pBad.json.message]).toEqual([404, CLAIM]);
    // before a window the same refusals keep their own words
    expect((await w.call("GET", Q, undefined, { cookie: false })).json.message).toBe(MSG.signIn);
  } finally { w.stop(); }
});
test("CON-05: the organizer whose game size was edited during the window still gets the Moneypenny confirm call", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const b = await w.call("POST", "/pay/buy", ASK); const oid = b.json.frame.orderId;
    w.h.raw.run("UPDATE engagement SET cap=? WHERE id=?", [100, "WAIT001"]);
    const before = w.fake.state.calls.length;
    await w.call("POST", "/pay/confirm", { ...ASK, orderId: oid, resp: w.fake.windowAnswer(oid) });
    expect(w.fake.state.calls.slice(before)).toContain("POST /v1/game_pay/confirm");
  } finally { w.stop(); }
});

// ---------------- CON-06: the payee look says paid only once the game is told ----------------
test("CON-06: Moneypenny says the link is paid but the game refused to be told: the payee look answers pending, never paid; the page shows the owner sentence", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const t = (await w.call("POST", "/pay/link", ASK)).json.url.split("/pay/")[1];
    const s = await w.call("POST", "/pay/link/start", { t, email: "demo9@demo-test.invalid" }, { cookie: false });
    w.h.adapter.markPaid = async () => { throw Object.assign(new Error("no"), { definite: true }); };
    await w.call("POST", "/pay/link/confirm", { t, orderId: s.json.frame.orderId, resp: w.fake.windowAnswer(s.json.frame.orderId) }, { cookie: false });
    const info = await w.call("GET", "/pay/link/info?t=" + t, undefined, { cookie: false });
    expect(info.json).toMatchObject({ ok: true, covered: true, paid: false, pending: true });
  } finally { w.stop(); }
  const r = spawnSync(process.execPath, [join(root, "tests/support/run-pay-link.mjs"), "-", JSON.stringify({ ok: true, covered: true, paid: false, pending: true, gameName: "Corporate Bingo" })], { encoding: "utf8", timeout: 50_000 });
  const shown = JSON.parse(r.stdout.trim().split("\n").pop()!);
  expect(shown.msg).toBe(CLAIM); expect(shown.title).not.toBe("Paid");
});

// ---------------- CON-07: the balance line is credits only ----------------
test("CON-07: the quote's balance is the credits that count for this game, in credits only (no rupee or dollar figure); the page shows credits only", async () => {
  const w = await world();
  try { w.fake.give(w.alice.email, 2000); const q = await w.call("GET", Q); expect(q.json.balance).toEqual({ credits: 2000 }); } finally { w.stop(); }
  const t = boot(quoteOk({ ...Q_SHORT, currency: "USD", balance: { credits: 2000 } }));
  try { await tick(); expect(t.d.getElementById("zf-payhave").textContent).toBe("2,000 Moneypenny credits"); } finally { t.stop(); }
});

// ---------------- CON-08: ?api= cannot send the organizer key to another site ----------------
test("CON-08: ?api= is used only on this computer for a local address; on a real site every game call goes to the page's own site", () => {
  const zc = read("packages/game-pack/zc-flow.js");
  const line = zc.split("\n").find((l) => l.trim().startsWith("const apiBase = "))!;
  const apiBase = new Function(line.trim() + " return apiBase;")();
  expect(apiBase("https://evil.example", "game.example")).toBe("");
  expect(apiBase("https://evil.example", "localhost")).toBe("");
  expect(apiBase("http://localhost:8123/", "localhost")).toBe("http://localhost:8123");
  expect(apiBase("http://localhost:8123", "game.example")).toBe("");
  expect(zc).toContain('const BASE = apiBase(q.get("api"), location.hostname);');
});

// ---------------- audit of PR 42, MED-1 and MED-2 ----------------
test("MED-1: after any unpaid answer to pay or buy the page asks for a new quote at once, and keeps the owner sentence as the note", async () => {
  for (const [which, q, route] of [["pay", Q_ENOUGH, "POST /pay/pay"], ["buy", Q_SHORT, "POST /pay/buy"]] as const) {
    const t = boot({ ...quoteOk(q), [route]: () => ({ status: 503, body: { ok: false, error: "busy", message: CLAIM } }) });
    try {
      await tick();
      const before = t.log.filter((x) => x.url.endsWith("/pay/quote")).length;
      await t.F.payClick(which); await tick(); await tick();
      const after = t.log.filter((x) => x.url.endsWith("/pay/quote")).length;
      expect([which, before, after]).toEqual([which, 1, 2]);
      expect(t.d.getElementById("zf-paynote").textContent).toBe(CLAIM);
    } finally { t.stop(); }
  }
});
test("R2-MAJ-1: after an unpaid pay or buy answer the follow-up quote fails (503, a page that is not JSON, 409 review): the screen still shows the owner sentence", async () => {
  const FAILS: Array<[string, () => any]> = [
    ["503", () => ({ status: 503, body: { ok: false, error: "busy", message: MSG.notNow } })],
    ["not JSON", () => ({ status: 502, body: null })],
    ["409 review", () => ({ status: 409, body: { ok: false, error: "review", message: MSG.statusUnknown } })],
  ];
  for (const [which, q, route] of [["pay", Q_ENOUGH, "POST /pay/pay"], ["buy", Q_SHORT, "POST /pay/buy"]] as const) {
    for (const [label, second] of FAILS) {
      let n = 0;
      const t = boot({ "GET /pay/quote": () => (++n === 1 ? { status: 200, body: q } : second()), [route]: () => ({ status: 503, body: { ok: false, error: "busy", message: CLAIM } }) });
      try {
        await tick();
        await t.F.payClick(which); await tick(); await tick();
        expect([which, label, n]).toEqual([which, label, 2]);
        const s = t.text();
        expect([which, label, s.includes(CLAIM)]).toEqual([which, label, true]);
        expect([which, label, s.includes(MSG.notNow), s.includes(MSG.statusUnknown)]).toEqual([which, label, false, false]);
      } finally { t.stop(); }
    }
  }
});
test("R2-MAJ-1: a reload with the kept flag and a failing quote shows the owner sentence; without the flag the usual words", async () => {
  const fail = { "GET /pay/quote": () => ({ status: 503, body: { ok: false, error: "busy", message: MSG.notNow } }) };
  const t = boot(fail, { stored: { "zf-cap:WAIT001": "1" } });
  try { await tick(); expect(t.d.getElementById("zf-payerr").textContent).toBe(CLAIM); } finally { t.stop(); }
  const t2 = boot(fail);
  try { await tick(); expect(t2.d.getElementById("zf-payerr").textContent).toBe(MSG.notNow); } finally { t2.stop(); }
});
test("MED-2: the payee presses Pay and the answer is paid-but-not-told (pending): the owner sentence, no amount, no Pay button, and the page keeps checking", () => {
  const open = { ok: true, covered: false, gameName: "Corporate Bingo", due: { currency: "INR", amountMinor: 349900 } };
  const pending = { ok: true, covered: true, paid: false, pending: true, gameName: "Corporate Bingo" };
  const r = spawnSync(process.execPath, [join(root, "tests/support/run-pay-link.mjs"), "-", JSON.stringify({ scenario: { info: [open, pending], start: pending, click: true } })], { encoding: "utf8", timeout: 50_000 });
  expect([r.status, r.stderr.slice(0, 300)]).toEqual([0, ""]);
  const shown = JSON.parse(r.stdout.trim().split("\n").pop()!);
  expect(shown.msg).toBe(CLAIM); expect(shown.due).toBe(""); expect(shown.goShown).toBe(false); expect(shown.title).not.toBe("Paid");
  expect(read("public/pay-link.js")).toMatch(/s\.j\.pending === true\) \{ \$\("due"\)\.textContent = ""; go\.hidden = true; \$\("msg"\)\.textContent = CLAIM; watch\(\);/);
});

// ================= D-10 checkout rules the console carries (owner answer A, 23 Dec 2026) =================
test("D-10 MY4 (REG-S0530): every money figure comes from Moneypenny (GET /v1/quote for credits); the console holds no rate (100 credits = US$1 is Moneypenny's)", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const q = await w.call("GET", Q);
    expect(q.json.price).toEqual({ credits: 5000, usd: "50.00", inrMinor: 350000 }); // the fake Moneypenny's 100 credits = US$1
    expect(w.fake.state.calls).toContain("GET /v1/quote");
    const src = read("functions/_lib/pay-core.ts");
    expect(src).toContain("mnp.get(`/v1/quote?credits=${credits}`)");
    expect(src).not.toMatch(/1\.05|\* ?0\.01|\/ ?100\b.*usd/);
    // a rate failure: no figures, no claim (the exact "try again shortly" sentence waits for the owner's words)
    const orig = w.fake.mnp.get; w.fake.mnp.get = (async (p: string) => p.startsWith("/v1/quote") ? { status: 503, body: {} } : orig(p)) as any;
    const bad = await w.call("GET", Q); expect([bad.status, bad.json.message]).toEqual([503, MSG.notNow]);
  } finally { w.stop(); }
});
test("D-10 MY8 / 82 (REG-S0534, REG-S1367): one payment link per game: a new link stops the old one; after payment the link asks for nothing", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 2000);
    const t1 = (await w.call("POST", "/pay/link", ASK)).json.url.split("/pay/")[1];
    const t2 = (await w.call("POST", "/pay/link", ASK)).json.url.split("/pay/")[1];
    expect(t2).not.toBe(t1);
    expect((await w.call("GET", "/pay/link/info?t=" + t1, undefined, { cookie: false })).status).toBe(404);
    const s = await w.call("POST", "/pay/link/start", { t: t2, email: "demo9@demo-test.invalid" }, { cookie: false });
    await w.call("POST", "/pay/link/confirm", { t: t2, orderId: s.json.frame.orderId, resp: w.fake.windowAnswer(s.json.frame.orderId) }, { cookie: false });
    const after = await w.call("GET", "/pay/link/info?t=" + t2, undefined, { cookie: false });
    expect(after.json).toMatchObject({ ok: true, covered: true, paid: true }); expect(after.json.due).toBeUndefined();
  } finally { w.stop(); }
});
test("D-10 MY12 (REG-S0538): a payee link pays into the organizer's own account for that one game", async () => {
  const w = await world();
  try {
    await w.call("POST", "/pay/link", ASK);
    const sent = w.fake.state.bodies.find((x: any) => x.p === "/v1/game_pay/link")!.b;
    expect(sent).toMatchObject({ order_ref: "WAIT001", product: "bingo", item: "250", email: w.alice.email });
  } finally { w.stop(); }
});
test("D-10 F12 (REG-S0467): Pay is the last step, and the payment window opens on top of the console page (no new window)", async () => {
  let opened = 0;
  const t = boot({ ...quoteOk(Q_SHORT), "POST /pay/buy": () => ({ status: 200, body: { ok: true, frame: FRAME } }) });
  try {
    t.win.open = () => { opened++; return null; };
    expect([...t.d.querySelectorAll(".zf-bar [data-step]")].pop()!.textContent!.replace(/\s+/g, " ").trim()).toBe("6 Pay");
    await tick(); t.d.getElementById("zf-buynow").click(); await tick(); await tick();
    expect(t.d.getElementById("zf-payoverlay")).not.toBe(null); expect(t.d.getElementById("zf-payiframe").getAttribute("src")).toBe(FRAME.url); expect(opened).toBe(0);
  } finally { t.stop(); }
});
test("D-10 138 (REG-S1423): the unpaid and paid banners as written", () => {
  const zc = read("packages/game-pack/zc-flow.js"), st = read("public/core/status.js");
  for (const s of [zc, st]) { expect(s).toContain("Published, payment is pending. Don’t worry."); expect(s).toContain("Congratulations, your game is on!"); expect(s).toMatch(/change (it|anything)[^"]*up to 5 minutes before/); }
});
test("D-10 83 (REG-S1368): one payment = one game: the quote and the start name this game id and its size", async () => {
  const w = await world();
  try {
    w.fake.give(w.alice.email, 6000);
    await w.call("GET", Q); const p = await w.call("POST", "/pay/pay", ASK); expect(p.json.paid).toBe(true);
    const start = w.fake.state.bodies.find((x: any) => x.p === "/v1/game_pay/start")!.b;
    expect(start).toMatchObject({ order_ref: "WAIT001", product: "bingo", item: "250", credits: 5000 });
  } finally { w.stop(); }
});

// ---- the game page harness (copied from tests/pay-step.test.ts so this file stands alone) ----
import { join } from "node:path";
import { Window } from "happy-dom";

const src = readFileSync(join(import.meta.dir, "../packages/game-pack/zc-flow.js"), "utf8");
const CBASE = "http://localhost:8123";
const Q_SHORT = { ok: true, game: "bingo", item: "250", label: "Moneypenny", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 2000, usd: "20.00", inrMinor: 140000 }, short: { credits: 3000, usd: "30.00", inrMinor: 210000 }, enough: false };
const Q_ENOUGH = { ...Q_SHORT, balance: { credits: 6000, usd: "60.00", inrMinor: 420000 }, short: { credits: 0, usd: "0.00", inrMinor: 0 }, enough: true };
function bare(): any { const w: any = new Window({ url: "http://localhost/zc.html?flow=new" }); w.document.body.innerHTML = '<main id="app"></main>'; new Function("window", "document", "location", "fetch", src)(w, w.document, w.location, async () => ({})); return w; }
const tick = () => new Promise((r) => setTimeout(r, 15));

function boot(script: Record<string, (init: any) => any>, o: { descriptor?: string; stored?: Record<string, string>; url?: string } = {}) {
  const log: Array<{ url: string; method: string; credentials?: string; body?: any }> = [];
  const win: any = new Window({ url: o.url ?? "http://localhost/zc.html?flow=new&e=WAIT001&console=" + encodeURIComponent(CBASE) });
  for (const [k, v] of Object.entries(o.stored ?? {})) win.localStorage.setItem(k, v);
  win.document.body.innerHTML = '<main id="app"></main>';
  win.open = () => ({ location: { href: "" }, close() {} });
  const fakeFetch = async (url: string, init: any = {}) => {
    const u = new URL(url), key = (init.method || "GET") + " " + u.pathname;
    log.push({ url: u.origin + u.pathname, method: init.method || "GET", credentials: init.credentials, body: init.body ? JSON.parse(init.body) : undefined });
    const h = script[key];
    const out = h ? h(init) : { status: 404, body: { ok: false } };
    return { ok: out.status < 400, status: out.status, json: async () => out.body };
  };
  const descriptor = o.descriptor ?? 'window.ZFLOW_GAME = { brand: "Game X", payGame: "bingo", consoleOrigin: "https://console.example" };';
  new Function("window", "document", "location", "fetch", descriptor + "\n" + src)(win, win.document, win.location, fakeFetch);
  const F = win.ZFLOW;
  F.state.raw = { cap: 250 }; F.state.info = { published: true, paid: false }; F.state.done = { 1: true, 2: true, 3: true, 4: true, 5: true }; F.state.open = 6; F.state.view = "steps";
  F.draw();
  return { win, F, d: win.document, log, text: () => win.document.getElementById("zf-sec6").textContent as string, stop: () => { if (F.pay.timer) clearInterval(F.pay.timer); } };
}
const FRAME = { url: "https://window.example/payframe/", origin: "https://window.example", opts: { key: "k", order_id: "order_o1", amount: 1, currency: "INR" }, orderId: "o1" };
const quoteOk = (q: any) => ({ "GET /pay/quote": () => ({ status: 200, body: q }) });
test("V1: 0.5.3 sits under 0.5.4 (WO-08b) and the newest release 0.5.5 (WO-09), unstamped (not deployed), above 0.5.2; package.json, CHANGELOG and KNOWLEDGE agree and name the point ids", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  expect([rel[11].version, rel[12].version, rel[13].version, rel[14].version, rel[14].releasedAt, rel[15].version]).toEqual(["0.5.6", "0.5.5", "0.5.4", "0.5.3", null, "0.5.2"]);
  expect(JSON.parse(read("package.json")).version).toBe("0.5.18");
  const c = read("CHANGELOG.md"), k = read("docs/KNOWLEDGE.md");
  expect(c.indexOf("## 0.5.3 - 23 Dec 2026")).toBeGreaterThan(-1); expect(c.indexOf("## 0.5.3 ")).toBeLessThan(c.indexOf("## 0.5.2 "));
  expect(k.indexOf("## 0.5.3 (23 Dec 2026")).toBeGreaterThan(-1); expect(k.indexOf("## 0.5.3 ")).toBeLessThan(k.indexOf("## 0.5.2 "));
  for (let n = 1; n <= 8; n++) { expect(c).toContain("AUD-CON-0" + n); expect(rel[14].note).toContain("AUD-CON-0" + n); }
  expect(/\b(we|our|us|I|my)\b/.test(rel[14].userNote)).toBe(false);
});
