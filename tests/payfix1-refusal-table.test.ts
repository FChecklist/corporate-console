// PAY-FIX-1 round 9 (audit rounds 1-8), console 0.4.18. THE REFUSAL TABLE TEST (simplified: there is no capture mark any more).
// It drives the real console routes (handlePay) against a Moneypenny stand-in that answers one forced code per route, and against the
// REAL Moneypenny client (mnpClient) with a network that throws, times out, returns a 5xx or returns a page that is not JSON.
// The rule the table checks (the owner's rule, CHANGELOG.md 0.4.18 "Refusal table"):
//  1. every answer on a payment path shows the ONE unclear words, except:
//     a. the five game-start codes proven before any capture (PRE_START), on the game start only (/pay/pay, /pay/buy): their own words;
//     b. the codes after which Moneypenny adds no credit (NO_CREDIT_CODES): the help words, with no credit promise;
//  2. the words "nothing has been taken" appear only in the proven own words of (a);
//  3. every network failure, timeout, 5xx, non-JSON answer and thrown error gives the unclear words (never the own words);
//  4. ownership refusals keep status 403 and use the unclear words; the 402 "short" answer keeps its status and code and uses the unclear words;
//  5. no first-person words in any message the pay step can show (every MSG value);
//  6. the code list is the fixture, and the fixture must list every code the Moneypenny source can send to the console (the test reads the source
//     when its checkout is next to this repo, and fails when the source gains a code that is not in the fixture).
// Run: bun test tests/payfix1-refusal-table.test.ts. It FAILS on the 0.4.18 head 30e4313 (the base proof is in the PR body).
import { test, expect } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { handlePay, MSG, mnpClient } from "../functions/_lib/pay-core";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test", GAME = "https://game.test", MNP = "https://mnp.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64), TOKEN = "T".repeat(43);
const ASK = { game: "bingo", eid: "WAIT001", item: "250", price: 5000 };
const RESP = { razorpay_order_id: "order_x", razorpay_payment_id: "pay_x", razorpay_signature: "sig_x" };
const CODES: string[] = JSON.parse(readFileSync(new URL("./fixtures/moneypenny-codes.json", import.meta.url), "utf8")).codes;

// ---- the words (the same text as functions/_lib/pay-core.ts MSG; the copies in the client are checked in payfix1-words-scan.test.ts) ----
const UNCLEAR = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support with your order number.";
const NO_CREDIT = "Your payment needs help. Please do not pay again. Contact support with your order number.";
const NO_ITEM = "This game size is not on the price list yet. Please try again later.";
const NO_PACK = "No credit pack covers this game yet. Nothing has been taken from you. Please ask for help.";
const PRICE = "The price of this game has just changed. Please check the new amount and try again.";
const REFUSED_BEFORE = "This game could not be paid just now. Nothing has been taken from you. Please ask for help if this happens again.";
const PRE_WORDS: Record<string, string> = { no_item: NO_ITEM, no_pack_covers: NO_PACK, price_changed: PRICE, game_ref_used: REFUSED_BEFORE, account_frozen: REFUSED_BEFORE };
// the five codes Moneypenny's game start refuses before any capture (moneypenny src/gamepay.js: gameStart 213-223; openOrder 157 after trySettle 'insufficient')
const PRE_START = Object.keys(PRE_WORDS);
// the codes after which Moneypenny adds NO credit (src/gamepay.js:247,280; src/gate.js:235,238,239; src/wallet.js:139,142,154,170,174)
const NO_CREDIT_CODES = ["payer_mismatch", "order_mismatch", "payment_mismatch", "order_already_paid", "duplicate_ref", "payment_conflict", "payment_reversed", "amount_exceeds_payment"];
const FORBIDDEN = ["nothing has been taken", "nothing was taken", "credits will be added", "credited automatically", "on its way", "credits are safe", "try again"];

/** The words a (route, code) must show. The table in CHANGELOG.md is this function written out. */
function expected(route: string, code: string): string {
  if ((route === "pay" || route === "buy") && PRE_START.includes(code)) return PRE_WORDS[code];
  if (NO_CREDIT_CODES.includes(code)) return NO_CREDIT;
  return UNCLEAR;
}

// ---- the world: real console routes and real D1; the Moneypenny calls are the forced answers (or the real client on a failing network) ----
async function world(net?: "throw" | "timeout" | "5xx" | "html", paidMode: "ok" | "refused" | "down" = "ok") {
  const ctx = await makeCtx();
  const { db, raw } = makeD1(MIGRATIONS);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey));
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: GAME }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: "1", MNP_URL: MNP, MNP_KEY: "test-key", MNP_SECRET: "test-secret" } as any;
  const now = Date.now();
  const email = "demo1@demo-test.invalid", hash = await sha256hex("hash|" + email);
  raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(hash, await sealText(env, email), now, now, now);
  raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), hash, now, now, now + 86400_000);
  const forced = new Map<string, { status: number; body: any } | { throw: Error }>(); // "GET /v1/x" -> the answer for every call of that route in this row
  const unforced: string[] = [];
  const answer = async (method: string, p: string) => {
    const key = method + " " + p.split("?")[0];
    const f = forced.get(key);
    if (f) { if ("throw" in f) throw f.throw; return f; }
    unforced.push(key);
    return { status: 500, body: { ok: false, error: { code: "unforced" } } };
  };
  // the Moneypenny client: the forced stand-in, or the real signed client over a network that fails in the chosen way
  const netFetch = (async () => {
    if (net === "throw") throw new TypeError("fetch failed");
    if (net === "timeout") throw new DOMException("The operation timed out.", "TimeoutError");
    if (net === "5xx") return new Response("<html>Bad gateway</html>", { status: 503 });
    if (net === "html") return new Response("<html>Oops</html>", { status: 200 });
    throw new Error("no network mode");
  }) as unknown as typeof fetch;
  const stub = { get: (p: string) => answer("GET", p), post: (p: string, _b?: unknown) => answer("POST", p) };
  const mnp = net ? mnpClient(env, netFetch) : stub;
  let owner = { owner: true, item: "250" }; // what the game says about the organizer (mine() checks)
  let gameThrows = false;
  const doFetch = (async (u: any) => {
    const s = String(u);
    if (gameThrows) throw new TypeError("game unreachable");
    if (s.includes("/api/console/payable")) return new Response(JSON.stringify({ ok: true, owner: owner.owner, item: owner.item, paid: false }), { status: 200 });
    if (s.includes("/api/console/paid")) { // the game is told it is paid: ok, a definite refusal, or an unclear answer
      if (paidMode === "refused") return new Response(JSON.stringify({ ok: false, error: "game_refused", message: "x" }), { status: 409 });
      if (paidMode === "down") return new Response("{}", { status: 500 });
      return new Response("{}", { status: 200 });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  let n = 0;
  const call = async (method: string, path: string, body?: unknown) => {
    n++; // a fresh client address each call, so the per-hour limits never decide a row
    const r = await handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: CONSOLE, cookie: "cbsess=" + SID, "cf-connecting-ip": "10.0." + Math.floor(n / 250) + "." + (n % 250) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now, { mnp, fetch: doFetch, assets: async () => new Response("<html></html>") } as any);
    return { status: r.status, j: (await r.json().catch(() => ({}))) as any };
  };
  return { forced, unforced, setOwner: (o: typeof owner) => (owner = o), setGameThrows: (v: boolean) => (gameThrows = v), call, env, raw };
}

const fail = (code: string) => ({ status: 409, body: { ok: false, error: { code, message: "x" } } });
const LINK_OK = { status: 200, body: { ok: true, status: "open", product: "bingo", item: "250", order_ref: "WAIT001", currency: "INR", amount_minor: 350000, expires_at: 9e15 } };

// Each row: the route, the Moneypenny call it forces, and how to send the request.
type W = Awaited<ReturnType<typeof world>>;
type Row = { name: string; route: string; forcedKey: string; go: (w: W) => Promise<{ status: number; j: any }> };
const ROWS: Row[] = [
  { name: "quote", route: "quote", forcedKey: "GET /v1/game_pay/quote", go: (w) => w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250") },
  { name: "pay", route: "pay", forcedKey: "POST /v1/game_pay/start", go: (w) => w.call("POST", "/pay/pay", ASK) },
  { name: "buy", route: "buy", forcedKey: "POST /v1/game_pay/start", go: (w) => w.call("POST", "/pay/buy", ASK) },
  { name: "confirm", route: "confirm", forcedKey: "POST /v1/game_pay/confirm", go: (w) => w.call("POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }) },
  { name: "check", route: "check", forcedKey: "GET /v1/game_pay/status", go: (w) => w.call("POST", "/pay/check", ASK) },
  { name: "link", route: "link", forcedKey: "POST /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link", ASK) },
  { name: "link/info (lookup)", route: "info", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("GET", "/pay/link/info?t=" + TOKEN) },
  { name: "link/start (lookup)", route: "start", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }) },
  { name: "link/start (order)", route: "start", forcedKey: "POST /v1/game_pay/link/start", go: (w) => w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }) },
  { name: "link/confirm (lookup)", route: "lconfirm", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
  { name: "link/confirm (confirm)", route: "lconfirm", forcedKey: "POST /v1/game_pay/confirm", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
];
// the payee's lookup succeeds for the rows that force a later call
const needsLookupOk = (row: Row) => row.forcedKey !== "GET /v1/game_pay/link";

test("the refusal table: every route x every Moneypenny code shows exactly the table's words", async () => {
  const bad: string[] = [];
  let rows = 0;
  for (const row of ROWS) {
    for (const code of CODES) {
      const w = await world();
      if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
      w.forced.set(row.forcedKey, fail(code));
      const r = await row.go(w);
      const want = expected(row.route, code);
      rows++;
      const tag = `${row.name} / ${code}`;
      if (r.j?.message !== want) bad.push(`${tag}: got "${r.j?.message}" want "${want}"`);
      if (w.unforced.length) bad.push(`${tag}: unforced Moneypenny call ${w.unforced.join(", ")}`);
    }
  }
  expect(bad).toEqual([]);
  expect(rows).toBe(ROWS.length * CODES.length);
}, 240_000);

test("no route shows 'nothing has been taken' except the five proven game-start refusals", async () => {
  const offenders: string[] = [];
  for (const row of ROWS) {
    for (const code of CODES) {
      const w = await world();
      if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
      w.forced.set(row.forcedKey, fail(code));
      const msg = String((await row.go(w)).j?.message ?? "");
      const proven = Object.values(PRE_WORDS).includes(msg) && (row.route === "pay" || row.route === "buy");
      for (const f of FORBIDDEN) if (msg.toLowerCase().includes(f) && !proven) offenders.push(`${row.name} / ${code}: "${f}" in "${msg.slice(0, 50)}"`);
    }
  }
  expect(offenders).toEqual([]);
}, 240_000);

test("network failures on every route (the real Moneypenny client: a throw, a timeout, a 5xx, a page that is not JSON) give the unclear words", async () => {
  const bad: string[] = [];
  for (const net of ["throw", "timeout", "5xx", "html"] as const) {
    for (const row of ROWS) {
      const w = await world(net);
      const r = await row.go(w);
      const tag = `${row.name} / ${net}`;
      if (r.j?.message !== UNCLEAR) bad.push(`${tag}: got "${r.j?.message}" status ${r.status}`);
      if (r.status < 400) bad.push(`${tag}: a 2xx answer on a failed network (${r.status})`);
    }
  }
  expect(bad).toEqual([]);
}, 240_000);

test("a thrown error from the Moneypenny stand-in (every route) gives the unclear words", async () => {
  const bad: string[] = [];
  for (const row of ROWS) {
    const w = await world();
    if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
    w.forced.set(row.forcedKey, { throw: new Error("moneypenny exploded") } as any);
    const r = await row.go(w);
    if (r.j?.message !== UNCLEAR) bad.push(`${row.name}: got "${r.j?.message}"`);
  }
  expect(bad).toEqual([]);
}, 120_000);

test("the game's own answer failing (its ownership check throws) gives the unclear words on every organizer route", async () => {
  const bad: string[] = [];
  for (const row of ROWS.filter((r) => ["quote", "pay", "buy", "link", "confirm", "check"].includes(r.name))) {
    const w = await world();
    w.setGameThrows(true);
    const r = await row.go(w);
    if (r.j?.message !== UNCLEAR) bad.push(`${row.name}: got "${r.j?.message}" status ${r.status}`);
  }
  expect(bad).toEqual([]);
}, 120_000);

test("ownership refusals: 403 always, and the unclear words always", async () => {
  const bad: string[] = [];
  for (const row of ROWS.filter((r) => ["quote", "pay", "buy", "link", "confirm", "check"].includes(r.name))) {
    for (const [label, o] of [["not_yours", { owner: false, item: "250" }], ["size_changed", { owner: true, item: "999" }]] as const) {
      const w = await world();
      w.setOwner(o as any);
      const r = await row.go(w);
      if (r.status !== 403) bad.push(`${row.name} / ${label}: status ${r.status}, want 403`);
      if (r.j?.message !== UNCLEAR) bad.push(`${row.name} / ${label}: got "${r.j?.message}"`);
    }
  }
  expect(bad).toEqual([]);
}, 120_000);

test("review and pending answers (Moneypenny says the credits arrived, or not paid yet) carry the unclear words", async () => {
  const bad: string[] = [];
  const review = { status: 200, body: { ok: true, paid: false, status: "review" } };
  { const w = await world(); w.forced.set("GET /v1/game_pay/quote", review); const r = await w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250"); if (r.status !== 409 || r.j.message !== UNCLEAR) bad.push(`quote review: ${r.status} "${r.j.message}"`); }
  { const w = await world(); w.forced.set("POST /v1/game_pay/start", review); const r = await w.call("POST", "/pay/pay", ASK); if (r.status !== 409 || r.j.message !== UNCLEAR) bad.push(`pay review: ${r.status} "${r.j.message}"`); }
  { const w = await world(); w.forced.set("POST /v1/game_pay/confirm", { status: 200, body: { ok: true, paid: false } }); const r = await w.call("POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }); if (r.status !== 202 || r.j.message !== UNCLEAR) bad.push(`confirm pending: ${r.status} "${r.j.message}"`); }
  expect(bad).toEqual([]);
});

test("the 402 short answer keeps its status and code, and shows the unclear words", async () => {
  const w = await world();
  w.forced.set("POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment", reason: "insufficient_credits" } });
  const r = await w.call("POST", "/pay/pay", ASK);
  expect([r.status, r.j.error, r.j.message]).toEqual([402, "short", UNCLEAR]);
});

test("settle answers (Moneypenny says paid; the game refuses the notice, or cannot be reached) carry the unclear words", async () => {
  const cases: Array<{ name: string; mode: "refused" | "down"; want: number }> = [
    { name: "game refused the notice", mode: "refused", want: 409 },
    { name: "game unclear", mode: "down", want: 202 },
  ];
  for (const c of cases) {
    const w = await world(undefined, c.mode);
    w.forced.set("GET /v1/game_pay/status", { status: 200, body: { ok: true, paid: true, status: "paid", item: "250" } });
    const r = await w.call("POST", "/pay/check", ASK);
    expect({ name: c.name, status: r.status, message: r.j?.message }).toEqual({ name: c.name, status: c.want, message: UNCLEAR });
  }
});

test("voice: no first-person words in any words the pay step can show (every MSG value)", () => {
  for (const m of Object.values(MSG)) expect(String(m)).not.toMatch(/\b(I|my|me|we|our)\b/);
});

test("the code list is complete: every code Moneypenny's source can send to the console is in the fixture (a new code fails here)", () => {
  const src = new URL("../../moneypenny/src/", import.meta.url); // the Moneypenny checkout beside this repo (payfix5/moneypenny)
  if (!existsSync(new URL("gamepay.js", src))) return; // no sibling checkout: this test passes WITHOUT comparing, and the fixture is the list (CHANGELOG 0.4.18)
  const found = new Set<string>(["invalid_rate", "try_again"]); // api.js:322 ternary
  const pats = [/ApiError\(\s*\d+\s*,\s*'([a-z_]+)'/g, /code:\s*'([a-z_]+)'/g, /error:\s*'([a-z_]+)'/g, /reason:\s*'([a-z_]+)'/g];
  for (const f of ["gamepay.js", "gate.js", "wallet.js", "api.js", "auth.js", "spend.js", "status.js"]) {
    const s = readFileSync(new URL(f, src), "utf8");
    for (const p of pats) for (const m of s.matchAll(p)) found.add(m[1]);
  }
  const missing = [...found].filter((c) => !CODES.includes(c));
  expect(missing).toEqual([]);
});
