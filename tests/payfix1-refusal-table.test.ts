// PAY-FIX-1 round 8 (audits PAY1-A7 C-M1, C-M2, C-M3; PAY1-B7 CON-M1), console 0.4.18.
// THE REFUSAL TABLE TEST. It drives the real console routes (handlePay) against a Moneypenny stand-in that answers with one
// forced error code per call, in two capture states:
//   "unmarked": no capture may exist for the order (no row in pay_capture_mark);
//   "marked":   a capturing call was sent before for this order (the row exists), so a capture may exist.
// For every route x every Moneypenny code in tests/fixtures/moneypenny-codes.json x both states, the answer's words must be exactly
// the table in CHANGELOG.md (0.4.18). The rules, checked for every row:
//  1. when a capture may exist (marked state, a window route, or a start route with a code not proven before any capture), the
//     words are one of the after-payment words and never contain a forbidden phrase;
//  2. "on its way" appears in no refusal (it is a success word);
//  3. the words before any capture appear only on rows whose state is unmarked and whose route is proven before any capture;
//  4. no first-person words on a pay screen (voice; the test reads every MSG value);
//  5. every Moneypenny call is the one the row forces: an unforced call fails the test;
//  6. the code list is the one generated from Moneypenny's source (a second test regenerates it when the checkout is present).
// Run: bun test tests/payfix1-refusal-table.test.ts. It FAILS on the 0.4.18 head 893c7dc (the base proof is in the PR body).
import { test, expect } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { handlePay, MSG, type Stage } from "../functions/_lib/pay-core";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test", GAME = "https://game.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64), TOKEN = "T".repeat(43), REF = "GAME-bingo-WAIT001";
const ASK = { game: "bingo", eid: "WAIT001", item: "250", price: 5000 };
const RESP = { razorpay_order_id: "order_x", razorpay_payment_id: "pay_x", razorpay_signature: "sig_x" };
const FIXTURE: { codes: string[] } = JSON.parse(readFileSync(new URL("./fixtures/moneypenny-codes.json", import.meta.url), "utf8"));
const CODES = FIXTURE.codes;

// ---- the exact words (the same text as functions/_lib/pay-core.ts MSG; CHANGELOG.md 0.4.18 lists them) ----
const UNCLEAR = "Your payment could not be confirmed. Please do not pay again. If money was taken, your credits will be added automatically. If they are not there after a while, contact support with your order number.";
const NO_CREDIT = "Your payment needs help. Please do not pay again. Contact support with your order number.";
const REVIEW = "Your payment is being checked. Please do not pay again.";
const PENDING = "Your payment is being checked. It can take a few minutes. Please do not pay again.";
const ALREADY = "This game is already paid. Thank you.";
const BUSY = "Payment is not available just now, so it has not started and nothing has been taken from you. Please wait a few minutes, then press the button again. The game stays as it is.";
const NO_ITEM = "This game size is not on the price list yet. Please try again later.";
const NO_PACK = "No credit pack covers this game yet. Nothing has been taken from you. Please ask for help.";
const PRICE = "The price of this game has just changed. Please check the new amount and try again.";
const REFUSED_BEFORE = "This game could not be paid just now. Nothing has been taken from you. Please ask for help if this happens again.";
const LINK = "This payment link is not valid any more. Please ask the organizer for a new one.";
const NOT_YOURS = "This game is not in your account. Only the organizer who made the game can pay for it.";
const SIZE_CHANGED = "The size of this game has changed. Please open your game again to see the new price.";
const SHORT = "You need a few more credits for this game.";

// Codes that Moneypenny's game start refuses BEFORE any capture (moneypenny src/gamepay.js: gameStart 213-223; openOrder 157 after trySettle 'insufficient', 232).
const PRE_START = ["no_item", "no_pack_covers", "price_changed", "account_frozen", "game_ref_used"];
// Codes after which Moneypenny adds NO credit (src/gamepay.js:247,280; src/gate.js:235,238,239; src/wallet.js:139,142,154,170,174).
const NO_CREDIT_CODES = ["payer_mismatch", "order_mismatch", "payment_mismatch", "order_already_paid", "duplicate_ref", "payment_conflict", "payment_reversed", "amount_exceeds_payment"];
const PRE_WORDS: Record<string, string> = { no_item: NO_ITEM, no_pack_covers: NO_PACK, price_changed: PRICE, game_ref_used: REFUSED_BEFORE, account_frozen: REFUSED_BEFORE, already_paid: ALREADY, link_expired: LINK, no_link: LINK };
const AFTER_SET = [UNCLEAR, NO_CREDIT, REVIEW, PENDING, ALREADY];
const FORBIDDEN = ["nothing has been taken", "pay with the e-mail", "try again", "ask the organizer for a new one", "credits are safe", "on its way"];

// the words a (stage, code) must show. The table in CHANGELOG.md is this function written out.
function expected(stage: Stage, code: string): string {
  if (stage === "window") { // a payment window has finished or a capture may exist
    if (code === "already_paid") return ALREADY; // true after a capture: the game IS paid, and the words invite no payment
    return NO_CREDIT_CODES.includes(code) ? NO_CREDIT : UNCLEAR;
  }
  if (NO_CREDIT_CODES.includes(code)) return NO_CREDIT;
  if (stage === "start") return PRE_START.includes(code) ? PRE_WORDS[code] : UNCLEAR;
  return PRE_WORDS[code] ?? BUSY;
}

// ---- the world: real console routes, real D1, a Moneypenny stand-in that answers only what a row forces ----
async function world(marked: boolean, paidMode: "ok" | "refused" | "down" = "ok") {
  const ctx = await makeCtx();
  const { db, raw } = makeD1(MIGRATIONS);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey));
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: GAME }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: "1" } as any;
  const now = Date.now();
  const email = "demo1@demo-test.invalid", hash = await sha256hex("hash|" + email);
  raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(hash, await sealText(env, email), now, now, now);
  raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), hash, now, now, now + 86400_000);
  if (marked) raw.query("INSERT INTO pay_capture_mark(order_ref, at_ms) VALUES(?,?)").run(REF, now); // an earlier capturing call for this order
  const forced = new Map<string, { status: number; body: any }>(); // "GET /v1/x" -> the answer for every call of that route in this row
  const unforced: string[] = [];
  const answer = async (method: string, p: string) => {
    const key = method + " " + p.split("?")[0];
    const f = forced.get(key);
    if (f) return f;
    unforced.push(key);
    return { status: 500, body: { ok: false, error: { code: "unforced" } } };
  };
  const mnp = { get: (p: string) => answer("GET", p), post: (p: string, _b?: unknown) => answer("POST", p) };
  let owner = { owner: true, item: "250" }; // what the game says about the organizer (mine() checks)
  const doFetch = (async (u: any) => {
    const s = String(u);
    if (s.includes("/api/console/payable")) return new Response(JSON.stringify({ ok: true, owner: owner.owner, item: owner.item, paid: false }), { status: 200 });
    if (s.includes("/api/console/paid")) {
      if (paidMode === "refused") return new Response(JSON.stringify({ ok: false, error: "game_refused", message: "x" }), { status: 409 });
      if (paidMode === "down") return new Response("{}", { status: 500 });
      return new Response("{}", { status: 200 });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  let n = 0;
  const call = async (method: string, path: string, body?: unknown) => {
    n++; // a fresh client address each call, so the per-hour limits never decide a row
    const r = await handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: CONSOLE, cookie: "cbsess=" + SID, "cf-connecting-ip": "10.0." + Math.floor(n / 250) + "." + (n % 250) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now, { mnp: mnp as any, fetch: doFetch });
    return { status: r.status, j: (await r.json().catch(() => ({}))) as any };
  };
  return { forced, unforced, setOwner: (o: typeof owner) => (owner = o), call, env, raw };
}

const fail = (code: string) => ({ status: 409, body: { ok: false, error: { code, message: "x" } } });
const LINK_OK = { status: 200, body: { ok: true, status: "open", product: "bingo", item: "250", order_ref: "WAIT001", currency: "INR", amount_minor: 350000, expires_at: 9e15 } };

// Each row: the route, the Moneypenny call it forces, and the stage it is in for a given capture state.
type Row = { name: string; forcedKey: string; stageOf: (marked: boolean) => Stage; go: (w: Awaited<ReturnType<typeof world>>, code: string) => Promise<{ status: number; j: any }> };
const ROWS: Row[] = [
  { name: "quote", forcedKey: "GET /v1/game_pay/quote", stageOf: (m) => (m ? "window" : "before"), go: (w) => w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250") },
  { name: "pay", forcedKey: "POST /v1/game_pay/start", stageOf: (m) => (m ? "window" : "start"), go: (w) => w.call("POST", "/pay/pay", ASK) },
  { name: "buy", forcedKey: "POST /v1/game_pay/start", stageOf: (m) => (m ? "window" : "start"), go: (w) => w.call("POST", "/pay/buy", ASK) },
  { name: "confirm", forcedKey: "POST /v1/game_pay/confirm", stageOf: () => "window", go: (w) => w.call("POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }) },
  { name: "check", forcedKey: "GET /v1/game_pay/status", stageOf: () => "window", go: (w) => w.call("POST", "/pay/check", ASK) },
  { name: "link", forcedKey: "POST /v1/game_pay/link", stageOf: (m) => (m ? "window" : "before"), go: (w) => w.call("POST", "/pay/link", ASK) },
  { name: "link/info (lookup)", forcedKey: "GET /v1/game_pay/link", stageOf: () => "window", go: (w) => w.call("GET", "/pay/link/info?t=" + TOKEN) },
  { name: "link/start (lookup)", forcedKey: "GET /v1/game_pay/link", stageOf: () => "window", go: (w) => w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }) },
  { name: "link/start (order)", forcedKey: "POST /v1/game_pay/link/start", stageOf: (m) => (m ? "window" : "before"), go: (w) => w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }) },
  { name: "link/confirm (lookup)", forcedKey: "GET /v1/game_pay/link", stageOf: () => "window", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
  { name: "link/confirm (confirm)", forcedKey: "POST /v1/game_pay/confirm", stageOf: () => "window", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
];
// the payee's lookup succeeds for the rows that force a later call
const needsLookupOk = (row: Row) => row.forcedKey !== "GET /v1/game_pay/link";

test("the refusal table: every route x every Moneypenny code x both capture states shows exactly the table's words", async () => {
  const bad: string[] = [];
  let rows = 0;
  for (const marked of [false, true]) {
    for (const row of ROWS) {
      for (const code of CODES) {
        const w = await world(marked);
        if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
        w.forced.set(row.forcedKey, fail(code));
        const r = await row.go(w, code);
        const want = expected(row.stageOf(marked), code);
        rows++;
        const tag = `${marked ? "marked" : "unmarked"} ${row.name} / ${code}`;
        if (r.j?.message !== want) bad.push(`${tag}: got "${r.j?.message}" want "${want}"`);
        if (w.unforced.length) bad.push(`${tag}: unforced Moneypenny call ${w.unforced.join(", ")}`);
      }
    }
  }
  expect(bad).toEqual([]);
  expect(rows).toBe(2 * ROWS.length * CODES.length);
}, 120_000);

test("a capture may exist (marked, a window route, or a start code not proven before capture): only after-payment words, no forbidden phrase", async () => {
  const offenders: string[] = [];
  for (const marked of [false, true]) {
    for (const row of ROWS) {
      for (const code of CODES) {
        const stage = row.stageOf(marked);
        const mayFollowCapture = marked || stage === "window" || (stage === "start" && !PRE_START.includes(code));
        if (!mayFollowCapture) continue;
        const w = await world(marked);
        if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
        w.forced.set(row.forcedKey, fail(code));
        const r = await row.go(w, code);
        const msg = String(r.j?.message ?? "");
        const tag = `${marked ? "marked" : "unmarked"} ${row.name} / ${code}`;
        if (!AFTER_SET.includes(msg)) offenders.push(`${tag}: not an after-payment message: "${msg.slice(0, 60)}"`);
        for (const f of FORBIDDEN) if (msg.toLowerCase().includes(f)) offenders.push(`${tag}: forbidden "${f}"`);
        if (NO_CREDIT_CODES.includes(code) && /added automatically|credits will/.test(msg)) offenders.push(`${tag}: promises credits`);
      }
    }
  }
  expect(offenders).toEqual([]);
}, 120_000);

test("ownership refusals: 403 always; own words before a capture may exist, after-payment words when it may", async () => {
  const bad: string[] = [];
  for (const marked of [false, true]) {
    for (const row of ROWS.filter((r) => ["quote", "pay", "buy", "link", "confirm", "check"].includes(r.name))) {
      for (const [label, o, want] of [["not_yours", { owner: false, item: "250" }, NOT_YOURS], ["size_changed", { owner: true, item: "999" }, SIZE_CHANGED]] as const) {
        const w = await world(marked);
        w.setOwner(o as any);
        const r = await row.go(w, label);
        // the ownership check runs before any call: its stage is the capture mark (check and confirm are after a window)
        const ownStage: Stage = marked || ["check", "confirm"].includes(row.name) ? "window" : "before";
        const exp = ownStage === "before" ? want : UNCLEAR;
        const tag = `${marked ? "marked" : "unmarked"} ${row.name} / ${label}`;
        if (r.status !== 403) bad.push(`${tag}: status ${r.status}, want 403`);
        if (r.j?.message !== exp) bad.push(`${tag}: got "${r.j?.message}" want "${exp}"`);
      }
    }
  }
  expect(bad).toEqual([]);
}, 120_000);

test("review answers (Moneypenny: credits arrived, the game is not paid) carry the review words on every route that can see them", async () => {
  const reviewBody = { status: 200, body: { ok: true, paid: false, status: "review" } };
  const cases: Array<[string, string, string, any]> = [
    ["quote", "GET /v1/game_pay/quote", "GET", reviewBody],
    ["pay", "POST /v1/game_pay/start", "POST", reviewBody],
    ["check", "GET /v1/game_pay/status", "GET", reviewBody],
  ];
  const bad: string[] = [];
  for (const [name, key, , answer] of cases) {
    const w = await world(false);
    w.forced.set(key, answer);
    const r = name === "quote" ? await w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250") : await w.call("POST", name === "pay" ? "/pay/pay" : "/pay/check", ASK);
    if (r.j?.message !== REVIEW) bad.push(`${name}: got "${r.j?.message}" status ${r.status}`);
  }
  expect(bad).toEqual([]);
});

test("the short answer (402) only when Moneypenny says the credits are short and no capture may exist", async () => {
  const short = { status: 200, body: { ok: true, paid: false, status: "awaiting_payment" } };
  const a = await world(false);
  a.forced.set("POST /v1/game_pay/start", short);
  const ra = await a.call("POST", "/pay/pay", ASK);
  expect([ra.status, ra.j.message]).toEqual([402, SHORT]);
  const b = await world(true);
  b.forced.set("POST /v1/game_pay/start", short);
  const rb = await b.call("POST", "/pay/pay", ASK);
  expect([rb.status, rb.j.message]).toEqual([503, UNCLEAR]); // a capture may exist: not "a few more credits"
});

test("settle answers (Moneypenny says paid; the game is told): review or pending words, never the pre-payment ones", async () => {
  const cases: Array<{ name: string; paid: any; mode: "refused" | "down"; want: string; status: number }> = [
    { name: "paid with no size", paid: { ok: true, paid: true, status: "paid" }, mode: "refused", want: REVIEW, status: 409 },
    { name: "paid, game refused the notice", paid: { ok: true, paid: true, status: "paid", item: "250" }, mode: "refused", want: REVIEW, status: 409 },
    { name: "paid, game unclear", paid: { ok: true, paid: true, status: "paid", item: "250" }, mode: "down", want: PENDING, status: 202 },
  ];
  for (const c of cases) {
    const w = await world(false, c.mode);
    w.forced.set("GET /v1/game_pay/status", { status: 200, body: c.paid });
    const r = await w.call("POST", "/pay/check", ASK);
    expect({ name: c.name, message: r.j?.message, status: r.status }).toEqual({ name: c.name, message: c.want, status: c.status });
  }
});

test("voice: no first-person words in any words the pay step can show (every MSG value)", () => {
  for (const m of Object.values(MSG)) expect(String(m)).not.toMatch(/\b(I|my|me|we|our)\b/);
});

test("the code list matches Moneypenny's source when the checkout is present (a new code fails here until it is in the fixture)", () => {
  const src = new URL("../../moneypenny/src/", import.meta.url);
  if (!existsSync(new URL("gamepay.js", src))) return; // no sibling checkout: the fixture is the list (see the PR body)
  const found = new Set<string>();
  for (const f of ["gamepay.js", "gate.js", "wallet.js", "api.js", "auth.js"]) {
    const s = readFileSync(new URL(f, src), "utf8");
    for (const m of s.matchAll(/ApiError\(\s*\d+\s*,\s*'([a-z_]+)'/g)) found.add(m[1]);
    for (const m of s.matchAll(/code: '([a-z_]+)'/g)) found.add(m[1]);
  }
  for (const c of ["try_again", "invalid_rate"]) found.add(c); // api.js:322 ternary
  const missing = [...found].filter((c) => !CODES.includes(c));
  expect(missing).toEqual([]);
});
