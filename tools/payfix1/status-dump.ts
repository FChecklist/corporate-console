// PAY-FIX-1 round 13 (audit B12 MAJOR/M2, A12 MAJOR-2): THE RESPONSE HARNESS. Run the SAME file in two trees (the repo head and a checkout of the
// live commit d8abc5f16c58 with this file copied to tests/) and diff the JSON with tools/payfix1/status-diff.mjs. It drives every route through
// the real handlePay with a forced Moneypenny: every fixture code, four failing networks, thrown errors, game unreachable, ownership variants,
// named Moneypenny answers (real answer shapes only: MoneyPenny sends link statuses open, paid, nothing_due, price_changed; link_expired and
// no_link arrive as error codes), and rate-limit sequences. Not run by `bun test tests`. Usage:
//   copy this file to the SAME path (tools/payfix1/status-dump.ts) in a tree that has node_modules, then:
//   DUMP_OUT=<file>.json bun test ./tools/payfix1/status-dump.ts
import { test } from "bun:test";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { makeCtx } from "../../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "../../tests/support/d1-sqlite";
import { handlePay, mnpClient } from "../../functions/_lib/pay-core";
import { sealText, sha256hex, type Env } from "../../functions/_lib/auth-core";

const CONSOLE = "https://console.test", GAME = "https://game.test", MNP = "https://mnp.test";
const MIGRATIONS = readdirSync(new URL("../../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const SID = "a".repeat(64), TOKEN = "T".repeat(43);
const ASK = { game: "bingo", eid: "WAIT001", item: "250", price: 5000 };
const RESP = { razorpay_order_id: "order_x", razorpay_payment_id: "pay_x", razorpay_signature: "sig_x" };
const CODES: string[] = JSON.parse(readFileSync(new URL("../../tests/fixtures/moneypenny-codes.json", import.meta.url), "utf8")).codes;

async function world(opts: { net?: "throw" | "timeout" | "5xx" | "html"; paidMode?: "ok" | "refused" | "down"; owner?: any; gameThrows?: boolean } = {}) {
  const ctx = await makeCtx();
  const { db, raw } = makeD1(MIGRATIONS);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey));
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ bingo: GAME }), MNP_WEBHOOK_SECRET: "whsec", PAY_VIA_MONEYPENNY: "1", MNP_URL: MNP, MNP_KEY: "test-key", MNP_SECRET: "test-secret" } as any;
  const now = Date.now();
  const email = "demo1@demo-test.invalid", hash = await sha256hex("hash|" + email);
  raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(hash, await sealText(env, email), now, now, now);
  raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), hash, now, now, now + 86400_000);
  const forced = new Map<string, any>();
  const answer = async (method: string, p: string) => {
    const f = forced.get(method + " " + p.split("?")[0]);
    if (f) { if ("throw" in f) throw f.throw; return f; }
    return { status: 500, body: { ok: false, error: { code: "unforced" } } };
  };
  const netFetch = (async () => {
    if (opts.net === "throw") throw new TypeError("fetch failed");
    if (opts.net === "timeout") throw new DOMException("The operation timed out.", "TimeoutError");
    if (opts.net === "5xx") return new Response("<html>Bad gateway</html>", { status: 503 });
    return new Response("<html>Oops</html>", { status: 200 });
  }) as unknown as typeof fetch;
  const mnp = opts.net ? mnpClient(env, netFetch) : { get: (p: string) => answer("GET", p), post: (p: string) => answer("POST", p) };
  let owner: any = opts.owner ?? { owner: true, item: "250" };
  const doFetch = (async (u: any) => {
    const s = String(u);
    if (opts.gameThrows) throw new TypeError("game unreachable");
    if (s.includes("/api/console/payable")) return new Response(JSON.stringify({ ok: true, owner: owner.owner, item: owner.item, paid: false }), { status: 200 });
    if (s.includes("/api/console/paid")) {
      if (opts.paidMode === "refused") return new Response(JSON.stringify({ ok: false, error: "game_refused", message: "x" }), { status: 409 });
      if (opts.paidMode === "down") return new Response("{}", { status: 500 });
      return new Response("{}", { status: 200 });
    }
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  let n = 0;
  const call = async (method: string, path: string, body?: unknown, ip?: string) => {
    n++;
    const r = await handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: CONSOLE, cookie: "cbsess=" + SID, "cf-connecting-ip": ip ?? ("10.0." + Math.floor(n / 250) + "." + (n % 250)) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now, { mnp, fetch: doFetch, assets: async () => new Response("<html></html>") } as any);
    const j = (await r.json().catch(() => ({}))) as any;
    return { status: r.status, error: j?.error ?? null, message: j?.message ?? null, paid: j?.paid ?? null, pending: j?.pending ?? null };
  };
  return { forced, call, setOwner: (o: any) => (owner = o) };
}

const fail = (code: string) => ({ status: 409, body: { ok: false, error: { code, message: "x" } } });
const LINK_OK = { status: 200, body: { ok: true, status: "open", product: "bingo", item: "250", order_ref: "WAIT001", currency: "INR", amount_minor: 350000, expires_at: 9e15 } };
const ROUTES: Array<[string, string, string, string, any?]> = [
  // name, key of the forced Moneypenny call, method, path, body
  ["quote", "GET /v1/game_pay/quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250"],
  ["pay", "POST /v1/game_pay/start", "POST", "/pay/pay", ASK],
  ["buy", "POST /v1/game_pay/start", "POST", "/pay/buy", ASK],
  ["confirm", "POST /v1/game_pay/confirm", "POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }],
  ["check", "GET /v1/game_pay/status", "POST", "/pay/check", ASK],
  ["link", "POST /v1/game_pay/link", "POST", "/pay/link", ASK],
  ["info", "GET /v1/game_pay/link", "GET", "/pay/link/info?t=" + TOKEN],
  ["lstart_lookup", "GET /v1/game_pay/link", "POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }],
  ["lstart_order", "POST /v1/game_pay/link/start", "POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }],
  ["lconfirm_lookup", "GET /v1/game_pay/link", "POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }],
  ["lconfirm_confirm", "POST /v1/game_pay/confirm", "POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }],
];
const NEEDS_LOOKUP = (key: string) => key !== "GET /v1/game_pay/link";
const out: any[] = [];
const rec = (key: string, r: any) => out.push({ key, ...r });

test("dump every route response", async () => {
  // 1. every route x every Moneypenny code (forced error answer)
  for (const [name, key, m, p, b] of ROUTES) for (const code of CODES) {
    const w = await world();
    if (NEEDS_LOOKUP(key)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
    w.forced.set(key, fail(code));
    rec(`code|${name}|${code}`, await w.call(m, p, b));
  }
  // 2. every route x network failure (real client)
  for (const net of ["throw", "timeout", "5xx", "html"] as const) for (const [name, , m, p, b] of ROUTES) {
    const w = await world({ net });
    rec(`net|${name}|${net}`, await w.call(m, p, b));
  }
  // 3. every route x thrown stand-in and x game unreachable
  for (const [name, key, m, p, b] of ROUTES) {
    const w = await world();
    if (NEEDS_LOOKUP(key)) w.forced.set("GET /v1/game_pay/link", LINK_OK);
    w.forced.set(key, { throw: new Error("moneypenny exploded") } as any);
    rec(`throw|${name}`, await w.call(m, p, b));
    const g = await world({ gameThrows: true });
    rec(`gamethrow|${name}`, await g.call(m, p, b));
  }
  // 4. ownership refusals
  for (const [name, , m, p, b] of ROUTES.filter((r) => ["quote", "pay", "buy", "link", "confirm", "check"].includes(r[0]))) {
    for (const o of [{ owner: false, item: "250" }, { owner: true, item: "999" }]) {
      const w = await world({ owner: o });
      rec(`owner${o.owner ? "-size" : "-not"}|${name}`, await w.call(m, p, b));
    }
  }
  // 5. named answers (Moneypenny states that are not a code)
  type V = [string, string, string, string, any, Array<[string, any]>, any?];
  const variants: V[] = [
    ["quote-review", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: false, status: "review" } }]]],
    ["quote-paid-settle-down", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: true, status: "paid", item: "250" } }]], { paidMode: "down" }],
    ["quote-paid-settle-refused", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: true, status: "paid", item: "250" } }]], { paidMode: "refused" }],
    ["quote-nopack", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment", can_pay_now: false, short_by: 500 } }]]],
    ["quote-shortfall", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment", can_pay_now: false, short_by: 500, to_buy: { credits: 500 }, cost_credits: 5000, cost_usd: "50", cost_inr_minor: 350000, balance: 4500 } }], ["GET /v1/quote", { status: 200, body: { usd: "50.00", inr_minor: 350000 } }]]],
    ["pay-reason-price", "pay", "POST", "/pay/pay", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "open", reason: "price_changed" } }]]],
    ["buy-reason-price", "buy", "POST", "/pay/buy", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "open", reason: "price_changed" } }]]],
    ["pay-reason-review", "pay", "POST", "/pay/pay", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "review" } }]]],
    ["buy-reason-review", "buy", "POST", "/pay/buy", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "review" } }]]],
    ["pay-reason-insufficient", "pay", "POST", "/pay/pay", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment", reason: "insufficient_credits" } }]]],
    ["buy-reason-insufficient", "buy", "POST", "/pay/buy", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment", reason: "insufficient_credits" } }]]],
    ["pay-no-reason", "pay", "POST", "/pay/pay", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment" } }]]],
    ["buy-no-reason", "buy", "POST", "/pay/buy", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "awaiting_payment" } }]]],
    ["pay-paid-settle-down", "pay", "POST", "/pay/pay", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: true, status: "paid", item: "250" } }]], { paidMode: "down" }],
    ["pay-no-frame", "pay", "POST", "/pay/pay", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "open", reason: "insufficient_credits", order: null } }]]],
    ["buy-no-frame", "buy", "POST", "/pay/buy", ASK, [["POST /v1/game_pay/start", { status: 200, body: { ok: true, paid: false, status: "open", order: null } }]]],
    ["confirm-not-paid", "confirm", "POST", "/pay/confirm", { ...ASK, orderId: "o1", resp: RESP }, [["POST /v1/game_pay/confirm", { status: 200, body: { ok: true, paid: false } }]]],
    ["lconfirm-not-paid", "lconfirm", "POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }, [["GET /v1/game_pay/link", LINK_OK], ["POST /v1/game_pay/confirm", { status: 200, body: { ok: true, paid: false } }]]],
    ["lconfirm-paid-settle-down", "lconfirm", "POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }, [["GET /v1/game_pay/link", LINK_OK], ["POST /v1/game_pay/confirm", { status: 200, body: { ok: true, paid: true, item: "250" } }]], { paidMode: "down" }],
    ["check-review", "check", "POST", "/pay/check", ASK, [["GET /v1/game_pay/status", { status: 200, body: { ok: true, paid: false, status: "review" } }]]],
    ["check-silent", "check", "POST", "/pay/check", ASK, [["GET /v1/game_pay/status", { status: 200, body: { ok: true, paid: false, status: "open" } }]]],
    ["check-paid-refused", "check", "POST", "/pay/check", ASK, [["GET /v1/game_pay/status", { status: 200, body: { ok: true, paid: true, status: "paid", item: "250" } }]], { paidMode: "refused" }],
    ["info-price-changed", "info", "GET", "/pay/link/info?t=" + TOKEN, undefined, [["GET /v1/game_pay/link", { status: 200, body: { ...LINK_OK.body, status: "price_changed" } }]]],
    ["info-paid", "info", "GET", "/pay/link/info?t=" + TOKEN, undefined, [["GET /v1/game_pay/link", { status: 200, body: { ...LINK_OK.body, status: "paid" } }]]],
    ["info-nothing-due", "info", "GET", "/pay/link/info?t=" + TOKEN, undefined, [["GET /v1/game_pay/link", { status: 200, body: { ...LINK_OK.body, status: "nothing_due" } }]]],
    ["lstart-no-frame", "lstart_order", "POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }, [["GET /v1/game_pay/link", LINK_OK], ["POST /v1/game_pay/link/start", { status: 200, body: { ok: true } }]]],
    ["lstart-price", "lstart_lookup", "POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }, [["GET /v1/game_pay/link", { status: 200, body: { ...LINK_OK.body, status: "price_changed" } }]]],
    ["lstart-bad-email", "lstart_lookup", "POST", "/pay/link/start", { t: TOKEN, email: "nope" }, [["GET /v1/game_pay/link", LINK_OK]]],
    ["link-create-no-url", "link", "POST", "/pay/link", ASK, [["POST /v1/game_pay/link", { status: 200, body: { ok: true } }]]],
    ["quote-no-item", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", fail("no_item")]]],
    ["lconfirm-notopen-price", "lconfirm", "POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }, [["GET /v1/game_pay/link", { status: 200, body: { ...LINK_OK.body, status: "price_changed" } }]]],
    ["quote-review-enough", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: false, status: "review", can_pay_now: true, short_by: 0, cost_credits: 5000, cost_usd: "50", cost_inr_minor: 350000, balance: 9000 } }], ["GET /v1/quote", { status: 200, body: { usd: "50.00", inr_minor: 350000 } }]]],
    ["quote-review-pack", "quote", "GET", "/pay/quote?game=bingo&eid=WAIT001&item=250", undefined, [["GET /v1/game_pay/quote", { status: 200, body: { ok: true, paid: false, status: "review", can_pay_now: false, short_by: 500, to_buy: { credits: 500 }, cost_credits: 5000, cost_usd: "50", cost_inr_minor: 350000, balance: 4500 } }], ["GET /v1/quote", { status: 200, body: { usd: "50.00", inr_minor: 350000 } }]]],
  ];
  for (const [name, , m, p, b, forced, opts] of variants) {
    const w = await world(opts ?? {});
    for (const [k, v] of forced) w.forced.set(k, v);
    rec(`variant|${name}`, await w.call(m, p, b));
  }
  // 6. rate limits: same world, same address
  { const w = await world(); w.forced.set("GET /v1/game_pay/link", LINK_OK); let last: any = null;
    for (let i = 0; i < 401; i++) last = await w.call("GET", "/pay/link/info?t=" + TOKEN, undefined, "192.0.2.1"); rec("ratelimit|info-401st", last); }
  { const w = await world(); w.forced.set("GET /v1/game_pay/link", LINK_OK); w.forced.set("POST /v1/game_pay/confirm", { status: 200, body: { ok: true, paid: false } }); let last: any = null;
    for (let i = 0; i < 13; i++) last = await w.call("POST", "/pay/link/confirm", { t: TOKEN, orderId: "o1", resp: RESP }, "192.0.2.2"); rec("ratelimit|lconfirm-13th", last); }
  { const w = await world(); w.forced.set("GET /v1/game_pay/link", LINK_OK); w.forced.set("POST /v1/game_pay/link/start", { status: 200, body: { ok: true } }); let last: any = null;
    for (let i = 0; i < 13; i++) last = await w.call("POST", "/pay/link/start", { t: TOKEN, email: "demo2@demo-test.invalid" }, "192.0.2.3"); rec("ratelimit|lstart-13th", last); }
  { const w = await world(); let last: any = null;
    for (let i = 0; i < 31; i++) last = await w.call("POST", "/pay/credits", undefined, "192.0.2.4"); rec("ratelimit|credits-31st", last); }
  writeFileSync(process.env.DUMP_OUT!, JSON.stringify(out, null, 1));
}, 600_000);
