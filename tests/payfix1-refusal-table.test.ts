// PAY-FIX-1 round 7 (PAY1-A6 CC-M1/CC-M2/CC-M1c, PAY1-B6 CC-M1/CC-M2), console 0.4.18, 19 Dec 2026.
// THE REFUSAL TABLE TEST. It drives the real console routes (handlePay) against a Moneypenny stand-in that answers with one
// forced error code per call, then checks every words-to-payer answer against the table in CHANGELOG.md (0.4.18 section).
// Rules checked for every row of the table:
//  1. a call after a payment may have been taken (stage "start" for codes not proven pre-capture, stage "window", every settle answer)
//     never shows a forbidden phrase, and never shows the "credits will be added" words for payer_mismatch / order_mismatch;
//  2. "on its way" appears in no refusal and no pending answer (it is for a success only);
//  3. the words before any capture are shown only on routes proven to be before any capture (see the table);
//  4. no first-person words on a pay screen (voice);
//  5. every Moneypenny call is the one the row forces: an unforced call fails the test (so no row tests the wrong path).
// Run: bun test tests/payfix1-refusal-table.test.ts. It FAILS on the 0.4.18 head 6344a2f (the proof is in the PR body).
import { test, expect } from "bun:test";
import { readdirSync } from "node:fs";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { handlePay, type Stage } from "../functions/_lib/pay-core";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";

const CONSOLE = "https://console.test", GAME = "https://game.test";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64), TOKEN = "T".repeat(43);
const ASK = { game: "bingo", eid: "WAIT001", item: "250", price: 5000 };
const RESP = { razorpay_order_id: "order_x", razorpay_payment_id: "pay_x", razorpay_signature: "sig_x" };

// ---- the exact words (copied from functions/_lib/pay-core.ts MSG; CHANGELOG.md lists them too) ----
const UNCLEAR = "Your payment could not be confirmed. Please do not pay again. If money was taken, your credits will be added automatically. If they are not there after a while, contact support with your order number.";
const NO_CREDIT = "Your payment needs help. Please do not pay again. Contact support with your order number.";
const REVIEW = "Your payment is being checked. Please do not pay again.";
const PENDING = "Your payment is being checked. It can take a few minutes. Please do not pay again.";
const BUSY = "Payment is not available just now, so it has not started and nothing has been taken from you. Please wait a few minutes, then press the button again. The game stays as it is.";
const NO_ITEM = "This game size is not on the price list yet. Please try again later.";
const PRICE = "The price of this game has just changed. Please check the new amount and try again.";
const REFUSED_BEFORE = "This game could not be paid just now. Nothing has been taken from you. Please ask for help if this happens again.";
const LINK = "This payment link is not valid any more. Please ask the organizer for a new one.";
const ALREADY = "This game is already paid. Thank you.";
const NOT_YOURS = "This game is not in your account. Only the organizer who made the game can pay for it.";
const SIZE_CHANGED = "The size of this game has changed. Please open your game again to see the new price.";

// Codes Moneypenny's game start refuses BEFORE any capture (moneypenny src/gamepay.js gameStart 213-223, openOrder 157 after trySettle 'insufficient').
const PRE_START = ["no_item", "no_pack_covers", "price_changed", "account_frozen", "game_ref_used"];
const NO_CREDIT_CODES = ["payer_mismatch", "order_mismatch"];
const CODES = ["no_item", "no_pack_covers", "price_changed", "account_frozen", "game_ref_used", "bad_currency", "bad_request", "bad_email", "already_paid", "nothing_due", "link_expired", "no_link", "rate_stale", "order_ref_used", "no_game", "no_order", "rail_not_configured", "rail_unavailable", "payment_conflict", "payer_mismatch", "order_mismatch", "some_unknown_code"];

// the words each (stage, code) must show. The table in CHANGELOG.md is this function written out.
const PRE_WORDS: Record<string, string> = { no_item: NO_ITEM, no_pack_covers: NO_ITEM, price_changed: PRICE, game_ref_used: REFUSED_BEFORE, account_frozen: REFUSED_BEFORE, already_paid: ALREADY, link_expired: LINK, no_link: LINK };
function expected(stage: Stage, code: string): string {
  if (NO_CREDIT_CODES.includes(code)) return NO_CREDIT;
  if (stage === "window") return UNCLEAR;
  if (stage === "start") return PRE_START.includes(code) ? PRE_WORDS[code] : UNCLEAR;
  return PRE_WORDS[code] ?? BUSY;
}

// ---- the world: real console routes, real D1, a Moneypenny stand-in that answers only what a row forces ----
async function world() {
  const ctx = await makeCtx();
  const { db, raw } = makeD1(MIGRATIONS);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey));
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: GAME }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: "1" } as any;
  const now = Date.now();
  const email = "demo1@demo-test.invalid", hash = await sha256hex("hash|" + email);
  raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(hash, await sealText(env, email), now, now, now);
  raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), hash, now, now, now + 86400_000);
  const forced = new Map<string, { status: number; body: any }>(); // "GET /v1/x" -> the answer for every call of that route in the current row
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
  let paidMode: "ok" | "refused" | "down" = "ok"; // what the game says to "paid"
  const doFetch = (async (u: any) => {
    const s = String(u);
    if (s.includes("/api/console/payable")) return new Response(JSON.stringify({ ok: true, owner: owner.owner, item: owner.item, paid: false }), { status: 200 });
    if (s.includes("/api/console/paid")) {
      if (paidMode === "ok") return new Response("{}", { status: 200 });
      if (paidMode === "refused") return new Response(JSON.stringify({ ok: false, error: "game_refused", message: "x" }), { status: 409 });
      return new Response("{}", { status: 500 });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  let n = 0;
  const call = async (method: string, path: string, body?: unknown) => {
    n++; // a fresh client address and a fresh link token each call, so the per-hour limits never decide a row
    const r = await handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: CONSOLE, cookie: "cbsess=" + SID, "cf-connecting-ip": "10.0." + Math.floor(n / 250) + "." + (n % 250) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now, { mnp: mnp as any, fetch: doFetch });
    return { status: r.status, j: (await r.json().catch(() => ({}))) as any };
  };
  return { forced, unforced, setOwner: (o: typeof owner) => (owner = o), setPaid: (m: typeof paidMode) => (paidMode = m), call, env };
}

// The Moneypenny answer that makes a route refuse with `code`.
const fail = (code: string) => ({ status: 409, body: { ok: false, error: { code, message: "x" } } });
const LINK_OK = { status: 200, body: { ok: true, status: "open", product: "bingo", item: "250", order_ref: "WAIT001", currency: "INR", amount_minor: 350000, expires_at: 9e15 } };

type Row = { name: string; stage: Stage; forcedKey: string; go: (w: Awaited<ReturnType<typeof world>>, code: string) => Promise<{ status: number; j: any }> };
const ROWS: Row[] = [
  { name: "quote", stage: "before", forcedKey: "GET /v1/game_pay/quote", go: (w) => w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250") },
  { name: "pay", stage: "start", forcedKey: "POST /v1/game_pay/start", go: (w) => w.call("POST", "/pay/pay", ASK) },
  { name: "buy", stage: "start", forcedKey: "POST /v1/game_pay/start", go: (w) => w.call("POST", "/pay/buy", ASK) },
  { name: "confirm", stage: "window", forcedKey: "POST /v1/game_pay/confirm", go: (w) => w.call("POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }) },
  { name: "check", stage: "window", forcedKey: "GET /v1/game_pay/status", go: (w) => w.call("POST", "/pay/check", ASK) },
  { name: "link", stage: "before", forcedKey: "POST /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link", ASK) },
  { name: "link/info", stage: "before", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("GET", "/pay/link/info?t=" + TOKEN) },
  { name: "link/start", stage: "before", forcedKey: "POST /v1/game_pay/link/start", go: (w) => w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }) },
  { name: "link/confirm (lookup)", stage: "window", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
  { name: "link/confirm (confirm)", stage: "window", forcedKey: "POST /v1/game_pay/confirm", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
];

// Route + code rows: the Moneypenny answer is forced, then the console's words are read.
test("the refusal table: every route x every code shows exactly the table's words", async () => {
  const bad: string[] = [];
  let rows = 0;
  for (const row of ROWS) {
    for (const code of CODES) {
      const w = await world();
      w.forced.set("GET /v1/game_pay/link", LINK_OK); // the payee lookup answers OK unless the row forces it
      w.forced.set(row.forcedKey, fail(code));
      const r = await row.go(w, code);
      const want = expected(row.stage, code);
      rows++;
      if (r.j?.message !== want) bad.push(`${row.name} / ${code}: got "${r.j?.message}" want "${want}"`);
      if (w.unforced.length) bad.push(`${row.name} / ${code}: unforced Moneypenny call ${w.unforced.join(", ")}`);
    }
  }
  expect(bad).toEqual([]);
  expect(rows).toBe(ROWS.length * CODES.length);
});

// The organizer's ownership refusals (the game says "not yours" or "the size changed"): console-side codes, read from the game, not Moneypenny.
test("ownership refusals: before a capture their own words, after a window the unclear words", async () => {
  const bad: string[] = [];
  const OWN = ["quote", "pay", "buy", "link", "confirm", "check"];
  for (const row of ROWS.filter((r) => OWN.includes(r.name))) {
    for (const [label, o, want] of [["not_yours", { owner: false, item: "250" }, NOT_YOURS], ["size_changed", { owner: true, item: "999" }, SIZE_CHANGED]] as const) {
      const w = await world();
      w.setOwner(o as any);
      const r = await row.go(w, label);
      const exp = row.stage === "window" ? UNCLEAR : want;
      if (r.j?.message !== exp) bad.push(`${row.name} / ${label}: got "${r.j?.message}" want "${exp}"`);
    }
  }
  expect(bad).toEqual([]);
});

test("the table's forbidden phrases never reach a row after a payment may be taken", async () => {
  const FORBIDDEN = ["nothing has been taken", "pay with the e-mail", "try again", "ask the organizer for a new one", "credits are safe", "on its way"];
  const offenders: string[] = [];
  for (const row of ROWS.filter((r) => r.stage !== "before")) {
    for (const code of CODES) {
      if (row.stage === "start" && PRE_START.includes(code)) continue; // proven before any capture: its own words may say "try again"
      const w = await world();
      w.forced.set("GET /v1/game_pay/link", LINK_OK);
      w.forced.set(row.forcedKey, fail(code));
      const r = await row.go(w, code);
      const msg = String(r.j?.message ?? "").toLowerCase();
      for (const f of FORBIDDEN) if (msg.includes(f)) offenders.push(`${row.name} / ${code}: "${f}"`);
      if (NO_CREDIT_CODES.includes(code) && /added automatically|credits will/.test(msg)) offenders.push(`${row.name} / ${code}: promises credits`);
    }
  }
  expect(offenders).toEqual([]);
});

test("after a capture, the settle answers (paid by Moneypenny, game refused or unclear) use the after-payment words only", async () => {
  const cases: Array<{ name: string; paid: any; mode: "ok" | "refused" | "down"; want: string; status: number }> = [
    { name: "paid with no size", paid: { ok: true, paid: true, status: "paid" }, mode: "ok", want: REVIEW, status: 409 },
    { name: "paid, game refused the notice", paid: { ok: true, paid: true, status: "paid", item: "250" }, mode: "refused", want: REVIEW, status: 409 },
    { name: "paid, game unclear", paid: { ok: true, paid: true, status: "paid", item: "250" }, mode: "down", want: PENDING, status: 202 },
  ];
  for (const c of cases) {
    const w = await world();
    w.forced.set("GET /v1/game_pay/status", { status: 200, body: c.paid });
    w.setPaid(c.mode);
    const r = await w.call("POST", "/pay/check", ASK);
    expect({ name: c.name, message: r.j?.message, status: r.status }).toEqual({ name: c.name, message: c.want, status: c.status });
  }
});

test("voice: no first-person words in any words the payer can see on a pay screen (this table)", () => {
  for (const m of [UNCLEAR, NO_CREDIT, REVIEW, PENDING, BUSY, NO_ITEM, PRICE, REFUSED_BEFORE, LINK, ALREADY, NOT_YOURS, SIZE_CHANGED]) {
    expect(m).not.toMatch(/\b(I|my|me|we|our)\b/);
  }
});
