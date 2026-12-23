// PAY-FIX-1 round 10 (audits PAY1-A9, PAY1-B9), console 0.4.18. THE REFUSAL TABLE TEST.
// It drives the real console routes (handlePay) once per route x Moneypenny code, and the real Moneypenny client over a network that throws, times
// out, returns a 5xx or returns a page that is not JSON. Each route is classified by its KIND (below), and the expected words follow from the kind:
//   "start"  the game start (/pay/pay, /pay/buy). The start call IS a capture call: a failure after it sends the payment-claim words.
//            Own words only for codes refused with no capture in that call (PROVEN_START), too_many_new_accounts and already_paid.
//   "window" a payment window has finished (/pay/confirm, /pay/link/confirm): every failure sends the payment-claim words, except already_paid. /pay/check is a read (it sends no capture): its failures get the no-claim words.
//   "read"   no capture call (quote, link create, payee look and start): the accurate refusal words for the code, else the no-claim words.
// The rules this file enforces (the owner's PAY-FIX-1 rule, restated here; CHANGELOG.md does not list them):
//  R1 the payment-claim sentence ("Your payment could not be confirmed...") appears on no READ route (quote, link create, payee look and start, check).
//    Window routes can show it without a capture call: the payee confirm rate limit (pay-core.ts:288) and the payee confirm look-up failures (:295, :302),
//    both before captureSent is set at :317; a throw in the ownership check mine() (:386) comes before captureSent (:388) and reaches the catch's WINDOW_PATHS branch (:428-429).
//  R2 "nothing has been taken" (and the other forbidden phrases) appear nowhere on a payment path;
//  R3 the 402 "short of credits" answer, ownership 403s, link expired / not valid, too_many_new_accounts and the other refusals carry their accurate words;
//  R4 every route x every code of tests/fixtures/moneypenny-codes.json is checked (the fixture is the snapshot of Moneypenny's source; see its "refresh" note);
//  R5 a Moneypenny code that the source has and the fixture lacks fails the code-list test; the live compare runs where the sibling checkout exists.
// Run: bun test tests/payfix1-refusal-table.test.ts (CI runs all of tests/). The PR base is 9bbe244.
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

// the words the table expects (the text of pay-core MSG; the client copies are checked in payfix1-words-scan.test.ts)
const CLAIM = MSG.claim, NOTNOW = MSG.notNow;
const PROVEN_START = ["no_item", "no_pack_covers", "price_changed", "account_frozen", "game_ref_used"];
const NO_CREDIT_CODES = ["payer_mismatch", "order_mismatch", "payment_mismatch", "order_already_paid", "duplicate_ref", "payment_conflict", "payment_reversed", "amount_exceeds_payment"];
// the accurate refusal words of a code (the same mapping as ownWords in pay-core.ts)
const OWN: Record<string, string> = { no_item: MSG.noItem, no_pack_covers: MSG.noPack, price_changed: MSG.price, account_frozen: MSG.refusedBefore, game_ref_used: MSG.refusedBefore, already_paid: MSG.alreadyPaid, link_expired: MSG.link, no_link: MSG.link, too_many_new_accounts: MSG.startBlocked };
const START_OWN = [...PROVEN_START, "too_many_new_accounts", "already_paid"];
const FORBIDDEN = ["nothing has been taken", "nothing was taken", "no money", "try again", "press the button again", "use another", "new link", "ask the organizer for a new", "credits are safe", "on its way", "credited automatically", "a few minutes"];

type Kind = "start" | "window" | "read";
/** The expected words of a code on a route of a given kind. Explicit per kind: no default code list decides the claim. */
function expected(kind: Kind, code: string): string {
  if (kind === "read") {
    if (NO_CREDIT_CODES.includes(code)) return MSG.startBlocked;
    return OWN[code] ?? NOTNOW;
  }
  // WO-07 CON-01, CON-02 (owner answer A on D-02): after a start call or a payment window, every code gets the owner sentence
  return CLAIM;
}

// ---- the world: real console routes and real D1; Moneypenny is the forced answers (or the real client on a failing network) ----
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

// Each row: its kind, the Moneypenny call it forces, and how to send the request.
type W = Awaited<ReturnType<typeof world>>;
type Row = { name: string; kind: Kind; forcedKey: string; go: (w: W) => Promise<{ status: number; j: any }> };
const ROWS: Row[] = [
  { name: "quote", kind: "read", forcedKey: "GET /v1/game_pay/quote", go: (w) => w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250") },
  { name: "pay", kind: "start", forcedKey: "POST /v1/game_pay/start", go: (w) => w.call("POST", "/pay/pay", ASK) },
  { name: "buy", kind: "start", forcedKey: "POST /v1/game_pay/start", go: (w) => w.call("POST", "/pay/buy", ASK) },
  { name: "confirm", kind: "window", forcedKey: "POST /v1/game_pay/confirm", go: (w) => w.call("POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }) },
  { name: "check", kind: "read", forcedKey: "GET /v1/game_pay/status", go: (w) => w.call("POST", "/pay/check", ASK) },
  { name: "link", kind: "read", forcedKey: "POST /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link", ASK) },
  { name: "link/info (lookup)", kind: "read", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("GET", "/pay/link/info?t=" + TOKEN) },
  { name: "link/start (lookup)", kind: "read", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }) },
  { name: "link/start (order)", kind: "read", forcedKey: "POST /v1/game_pay/link/start", go: (w) => { w.raw.query("INSERT OR IGNORE INTO pay_order(order_ref,email_hash,email_sealed,game,eid,item,state,created_ms) VALUES(?,?,?,?,?,?,'open',?)").run("GAME-bingo-WAIT001", "h", "x", "bingo", "WAIT001", "250", Date.now()); return w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }); } },
  { name: "link/confirm (lookup)", kind: "window", forcedKey: "GET /v1/game_pay/link", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
  { name: "link/confirm (confirm)", kind: "window", forcedKey: "POST /v1/game_pay/confirm", go: (w) => w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }) },
];
// the payee's lookup succeeds for the rows that force a later call
const needsLookupOk = (row: Row) => row.forcedKey !== "GET /v1/game_pay/link";

test("R4 the refusal table: every route x every Moneypenny code shows exactly the words of its kind", async () => {
  const bad: string[] = [];
  let rows = 0;
  for (const row of ROWS) {
    for (const code of CODES) {
      const w = await world();
      if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
      w.forced.set(row.forcedKey, fail(code));
      const r = await row.go(w);
      rows++;
      const want = expected(row.kind, code);
      if (r.j?.message !== want) bad.push(`${row.name} / ${code}: got "${String(r.j?.message).slice(0, 70)}" want "${want.slice(0, 70)}"`);
      if (w.unforced.length) bad.push(`${row.name} / ${code}: unforced Moneypenny call ${w.unforced.join(", ")}`);
    }
  }
  expect(bad).toEqual([]);
  expect(rows).toBe(ROWS.length * CODES.length);
}, 240_000);

test("R1 + R2: no read route shows the payment-claim sentence; no forbidden phrase on any path", async () => {
  const offenders: string[] = [];
  for (const row of ROWS) {
    for (const code of CODES) {
      const w = await world();
      if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
      w.forced.set(row.forcedKey, fail(code));
      const msg = String((await row.go(w)).j?.message ?? "");
      if (msg.includes("Please do not pay again") && row.kind === "read") offenders.push(`${row.name} / ${code}: claim on a read route`);
      for (const f of FORBIDDEN) if (msg.toLowerCase().includes(f)) offenders.push(`${row.name} / ${code}: "${f}"`);
    }
  }
  expect(offenders).toEqual([]);
}, 240_000);

test("R3 (WO-07 CON-01): after the start call even a shortfall Moneypenny proves is the owner sentence; so is an answer with no reason", async () => {
  const a = await world();
  a.forced.set("POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment", reason: "insufficient_credits" } });
  const ra = await a.call("POST", "/pay/pay", ASK);
  expect([ra.status, ra.j.message]).toEqual([503, CLAIM]);
  const b = await world();
  b.forced.set("POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment" } });
  const rb = await b.call("POST", "/pay/pay", ASK); // no reason: not a shortfall we can prove, so the payment-claim words
  expect([rb.status, rb.j.message]).toEqual([503, CLAIM]);
});

test("network failures on every route (the real Moneypenny client: a throw, a timeout, a 5xx, a page that is not JSON): capture routes get the claim, read routes the no-claim words", async () => {
  const bad: string[] = [];
  for (const net of ["throw", "timeout", "5xx", "html"] as const) {
    for (const row of ROWS) {
      const w = await world(net);
      const r = await row.go(w);
      const want = row.kind === "read" ? NOTNOW : CLAIM;
      if (r.j?.message !== want) bad.push(`${row.name} / ${net}: got "${String(r.j?.message).slice(0, 60)}"`);
      if (r.status < 400) bad.push(`${row.name} / ${net}: a 2xx answer on a failed network (${r.status})`);
    }
  }
  expect(bad).toEqual([]);
}, 240_000);

test("a thrown error from the Moneypenny stand-in (every route): the same words as a failed network", async () => {
  const bad: string[] = [];
  for (const row of ROWS) {
    const w = await world();
    if (needsLookupOk(row)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
    w.forced.set(row.forcedKey, { throw: new Error("moneypenny exploded") } as any);
    const r = await row.go(w);
    const want = row.kind === "read" ? NOTNOW : CLAIM;
    if (r.j?.message !== want) bad.push(`${row.name}: got "${String(r.j?.message).slice(0, 60)}"`);
  }
  expect(bad).toEqual([]);
}, 120_000);

test("the game's own answer failing (its ownership check throws): no capture was sent on the start, so no claim there; the window routes keep the claim", async () => {
  const bad: string[] = [];
  for (const row of ROWS.filter((r) => ["quote", "pay", "buy", "link", "confirm", "check"].includes(r.name))) {
    const w = await world();
    w.setGameThrows(true);
    const r = await row.go(w);
    const want = row.kind === "window" ? CLAIM : NOTNOW; // start: the ownership check runs before the start call
    if (r.j?.message !== want) bad.push(`${row.name}: got "${String(r.j?.message).slice(0, 60)}" want kind ${row.kind}`);
  }
  expect(bad).toEqual([]);
}, 120_000);

test("ownership refusals: 403 always, with the accurate words (not in your account; size changed) and no claim", async () => {
  const bad: string[] = [];
  for (const row of ROWS.filter((r) => ["quote", "pay", "buy", "link", "confirm", "check"].includes(r.name))) {
    for (const [label, o, want] of [["not_yours", { owner: false, item: "250" }, MSG.notYours], ["size_changed", { owner: true, item: "999" }, MSG.sizeChanged]] as const) {
      // WO-07 CON-05: on confirm (a payment window finished) the organizer of an edited game gets the Moneypenny confirm call (pinned in tests/wo07-pay-audit.test.ts);
      // anybody else gets 403 with the owner sentence
      if (row.name === "confirm" && label === "size_changed") continue;
      const w = await world();
      w.setOwner(o as any);
      const r = await row.go(w);
      if (r.status !== 403) bad.push(`${row.name} / ${label}: status ${r.status}, want 403`);
      if (r.j?.message !== (row.name === "confirm" ? CLAIM : want)) bad.push(`${row.name} / ${label}: got "${String(r.j?.message).slice(0, 60)}"`);
    }
  }
  expect(bad).toEqual([]);
}, 120_000);

test("review and pending answers: a quote never shows the claim (review: no-claim words); start and window routes keep the claim", async () => {
  const bad: string[] = [];
  const review = { status: 200, body: { ok: true, paid: false, status: "review" } };
  // a quote issues no capture: review (which Moneypenny also uses for non-payment reasons) gets the accurate no-claim words
  { const w = await world(); w.forced.set("GET /v1/game_pay/quote", review); const r = await w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250"); if (r.status !== 409 || r.j.message !== MSG.statusUnknown) bad.push(`quote review: ${r.status} "${r.j.message}"`); }
  // start: the start call was sent, so review carries the claim
  { const w = await world(); w.forced.set("POST /v1/game_pay/start", review); const r = await w.call("POST", "/pay/pay", ASK); if (r.status !== 409 || r.j.message !== CLAIM) bad.push(`pay review: ${r.status}`); }
  { const w = await world(); w.forced.set("POST /v1/game_pay/confirm", { status: 200, body: { ok: true, paid: false } }); const r = await w.call("POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }); if (r.status !== 202 || r.j.message !== CLAIM) bad.push(`confirm pending: ${r.status}`); }
  expect(bad).toEqual([]);
});

test("a quote with no purchase option (no pack covers the shortfall) shows the pack words, never the claim or the item words", async () => {
  const w = await world();
  w.forced.set("GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment", can_pay_now: false, short_by: 500 } });
  const r = await w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250");
  expect([r.status, r.j.message]).toEqual([404, MSG.noPack]);
});

test("a quote whose settle fails is not 'paid' on screen: 409 review with the no-claim words (the game is not told yet)", async () => {
  const w = await world(undefined, "down");
  w.forced.set("GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: true, status: "paid", item: "250" } });
  const r = await w.call("GET", "/pay/quote?game=bingo&eid=WAIT001&item=250");
  expect([r.status, r.j.error, r.j.message]).toEqual([409, "review", MSG.statusUnknown]);
});

test("settle answers on the status check (Moneypenny says paid; the game refuses the notice, or cannot be reached) carry the status words (round 15: /pay/check is a read)", async () => {
  for (const [mode, want] of [["refused", 409], ["down", 202]] as const) {
    const w = await world(undefined, mode);
    w.forced.set("GET /v1/game_pay/status", { status: 200, body: { ok: true, paid: true, status: "paid", item: "250" } });
    const r = await w.call("POST", "/pay/check", ASK);
    expect({ mode, status: r.status, message: r.j?.message }).toEqual({ mode, status: want, message: MSG.statusUnknown });
  }
});

test("voice: no first-person words in any words the pay step can show (every MSG value)", () => {
  for (const m of Object.values(MSG)) expect(String(m)).not.toMatch(/\b(I|my|me|we|our)\b/);
});

test("R5 the code list: every code in every Moneypenny src/**/*.js file is in the fixture (passes WITHOUT comparing when no Moneypenny checkout is beside this repo, as in CI)", () => {
  const src = new URL("../../moneypenny/src/", import.meta.url); // the Moneypenny checkout beside this repo (payfix5/moneypenny)
  if (!existsSync(new URL("gamepay.js", src))) return; // no sibling checkout (always the case in CI): the test returns without comparing and passes; it is not a check there
  const found = new Set<string>();
  const pats = [/ApiError\(\s*\d+\s*,\s*'([a-z_]+)'/g, /code:\s*'([a-z_]+)'/g, /error:\s*'([a-z_]+)'/g, /reason:\s*'([a-z_]+)'/g];
  const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith(".js"));
  for (const f of files) {
    const s = readFileSync(new URL(f, src), "utf8");
    for (const p of pats) for (const m of s.matchAll(p)) found.add(m[1]);
  }
  // the ternary codes the regexes cannot see: each must still be in its file
  expect(readFileSync(new URL("api.js", src), "utf8")).toContain("'try_again'");
  expect(readFileSync(new URL("wallet.js", src), "utf8")).toContain("'payment_already_used'");
  for (const c of ["try_again", "payment_already_used"]) if (!CODES.includes(c)) found.add(c);
  const missing = [...found].filter((c) => !CODES.includes(c));
  expect(missing).toEqual([]);
});
