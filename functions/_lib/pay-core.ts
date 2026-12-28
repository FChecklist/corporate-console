// The pay step of the organizer's game flow (last step, all six games). The console talks ONLY to Moneypenny; it never calls IT Services or Razorpay.
// Every number (price, balance, shortfall, dollars, rupees) comes from Moneypenny's answers. The one price held here is PRICE_TABLE below: the list shown before Moneypenny is asked.
// Moneypenny's game-pay routes (contract/v1/openapi.json, game_pay): the game id is the order reference.
//   GET  /pay/quote?game=&eid=&item=   price of this game, the organizer's credits, the credits still to buy (the smallest listed pack); says 'paid' once it is paid
//   POST /pay/pay                      enough credits: Moneypenny reserves and captures in one step; then the game is told it is paid
//   POST /pay/buy                      credits are short: Moneypenny opens a purchase and gives the secure payment window's details (shown on top of the page)
//   POST /pay/confirm                  the window finished: Moneypenny checks what really happened and pays the game
//   POST /pay/link                     a payment link (a console page /pay/<token>); the money goes to the organizer's own account for this game
//   GET  /pay/link/info, POST /pay/link/start, /pay/link/confirm   the payee's page (no sign-in; sees only an amount due)
//   POST /pay/check                    asks Moneypenny whether this game is paid (a closed tab, a missed notice)
//   POST /pay/event                    Moneypenny's signed "game.paid" notice; the console then tells the game (act 'paid', once per order id)
//   POST /pay/credits                  Billing "Your credit": first returns the credits of this person's paid games cancelled before their start (cancel-credit.ts), then lists them and the Moneypenny Credits
// Dark by default: PAY_VIA_MONEYPENNY must be "1". Voice: 'you', polite, simple English, no threats.
import type { D1 } from "../../packages/bridge/src/d1";
import { sessionOf, unsealText, sealText, sha256hex, bump, type Env } from "./auth-core";
import { tables } from "./tables";
import { signAssertion, b64uEncode, type Payload } from "../../packages/bridge/src/assertion";
import { returnCancelled, creditView, watchNote } from "./cancel-credit";
import { RETENTION, DAY_MS } from "./retention";

export type Mnp = { get(path: string): Promise<{ status: number; body: any }>; post(path: string, body: unknown, o?: { fresh?: boolean }): Promise<{ status: number; body: any }> };
export interface PayDeps { mnp?: Mnp; fetch?: typeof fetch; assets?: (path: string) => Promise<Response> }

/** the six games' names (labels only; no price anywhere). A test keeps this list equal to config/games.json. */
export const GAME_NAMES: Record<string, string> = { tambola: "Corporate Housie (Tambola)", bingo: "Corporate Bingo", tictactoe: "Corporate Tic Tac Toe", snakesladders: "Corporate Snakes and Ladders", luckbychance: "Corporate Luck by Chance", luckydraw: "Corporate Lucky Draw" };
/** limits per hour: the payee page looks (info) at most about every 20 s, so a tab left open for an hour needs 180 looks; starting and confirming are far rarer */
export const PAYEE_INFO_PER_HOUR = 400, PAYEE_ACTIONS_PER_HOUR = 60, PAYEE_STARTS_PER_HOUR = 12;
/** Billing's credit look (POST /pay/credits) per signed-in person per hour: each one may read the games and ask Moneypenny */
export const CREDITS_PER_HOUR = 30;
/** Owner decisions 6 Dec 2026: the ONE price list (housie common.js TB.PACKS) - [games, INR rupees, US$]. Never invented or changed here. */
export const PRICE_TABLE: ReadonlyArray<readonly [number, number, number]> = [[100, 2399, 34], [250, 3499, 51], [500, 4699, 67], [750, 5899, 84], [1000, 7099, 101], [2500, 11799, 169], [5000, 17699, 253], [10000, 29499, 421]];
export type Cur = "INR" | "USD";
/** The default currency from the visitor's country (Cloudflare's request.cf.country, else the CF-IPCountry header): India -> INR, any other country -> USD, unknown -> INR. */
export function currencyByCountry(req: Request): Cur {
  const c = String((req as any).cf?.country ?? req.headers.get("cf-ipcountry") ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c) || c === "XX" || c === "T1") return "INR";
  return c === "IN" ? "INR" : "USD";
}
/** The host's own choice wins; none = the country default (rupees while US dollars are closed); anything other than INR or USD = null (refused). */
export function currencyOf(req: Request, chosen: unknown, usd = true): Cur | null {
  if (chosen === undefined || chosen === null || chosen === "") return usd ? currencyByCountry(req) : "INR";
  return chosen === "INR" || chosen === "USD" ? chosen : null;
}
/** US-dollar payments are taken only when the owner's RAZORPAY_INTERNATIONAL switch is "1" (owner decision D-21, MY10). */
export const usdOpen = (env: Env) => env.RAZORPAY_INTERNATIONAL === "1";
/** The eight sizes in one currency, exact table figures (minor units: paise or cents). */
export const sizesIn = (cur: Cur) => PRICE_TABLE.map(([games, inr, usd]) => ({ games, currency: cur, amountMinor: (cur === "INR" ? inr : usd) * 100 }));
const EID = /^[A-Za-z0-9_-]{4,40}$/, ITEM = /^[A-Za-z0-9_.-]{1,40}$/, TOKEN = /^[A-Za-z0-9_-]{20,80}$/;

const json = (status: number, body: unknown, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
export const MSG = {
  // THE PAYMENT-CLAIM SENTENCE. Shown ONLY where a capture call was sent in this request (game start, /pay/confirm, /pay/link/confirm), or where a
  // call fails after a payment window has finished (the two confirm routes). The status read (/pay/check) never shows it; the game pack's poll picks its own words (packages/game-pack/zc-flow.js payCheckOnce).
  claim: "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.",
  // the help words for the codes after which Moneypenny adds NO credit: a capture route only (a payment exists there)
  noCredit: "Your payment needs help. Please do not pay again. Contact support and say which game.",
  // a failed call that issued NO capture (quote, link create, payee look and start): no money claim and no invitation to pay again
  notNow: "Payment is not available just now. The game stays as it is.",
  // a quote whose status is review or not yet told: true for every review state (credits may be on the account; the game is not paid by this answer). No money claim either way.
  statusUnknown: "The game's status cannot be shown just now. Please contact support and say which game.",
  notOpen: "Paying for games is not open yet. Please check again soon.",
  csrf: "This request did not come from a Corporate Games page. Please open the game from the console again.",
  signIn: "Please sign in to your console to pay for your game.",
  bad: "The request is not complete.",
  currency: "Payment is in Indian rupees or US dollars. Please pick one of the two.",
  usdClosed: "Payment in US dollars is not open yet. Please pick Indian rupees.",
  usdClosedLink: "Payment in US dollars is not open yet. Please ask the organizer for a payment link in Indian rupees.",
  email: "Please type your e-mail address. The system uses it to match your payment to the right game.",
  slow: "Too many requests just now. The game stays as it is.",
  // accurate refusal words: the base wording, minus anything that claims money was (not) taken or invites a second payment
  short: "You need a few more credits for this game.",
  noItem: "This game size is not on the price list yet.",
  noPack: "No credit pack covers this game yet. Please ask for help.",
  price: "The price of this game has just changed. Please check the new amount.",
  refusedBefore: "This game could not be paid just now. Please ask for help.",
  startBlocked: "This payment cannot start just now. Please ask for help.",
  alreadyPaid: "This game is already paid. Thank you.",
  notPayable: "This game cannot be paid for now. It may have ended. Please open your game to check.",
  link: "This payment link is not valid any more.",
  notYours: "This game is not in your account. Only the organizer who made the game can pay for it.",
  sizeChanged: "The size of this game has changed. Please open your game again to see the new price.",
};
const fail = (status: number, error: string, message: string, extra: Record<string, unknown> = {}) => json(status, { ok: false, error, message, ...extra });
/** THE ONE function for the payment-claim answers (see MSG.claim). Nothing else builds them. */
export function afterCapture(kind: "claim" | "noCredit" | "review" | "pending", status?: number, error?: string, extra: Record<string, unknown> = {}): Response {
  if (kind === "pending") return json(status ?? 202, { ok: true, paid: false, pending: true, message: MSG.claim });
  if (kind === "review") return fail(status ?? 409, "review", MSG.claim);
  if (kind === "noCredit") return fail(status ?? 409, "help", MSG.noCredit);
  return fail(status ?? 503, error ?? "busy", MSG.claim, extra); // WO-07 CON-05: a confirm-route refusal keeps its own status and code, with the owner sentence
}

/** Codes after which Moneypenny adds NO credit for the order (the payment side took the money, or nothing was credited). Source: moneypenny src/gamepay.js:247,280;
 *  src/gate.js:235,238,239; src/wallet.js:139,142,154,170,174 . The refusal table test compares against a Moneypenny checkout beside this repository; without one (as in CI) its R5 test returns early and passes without comparing (tests/payfix1-refusal-table.test.ts:263). */
const NO_CREDIT_CODES = ["payer_mismatch", "order_mismatch", "payment_mismatch", "order_already_paid", "duplicate_ref", "payment_conflict", "payment_reversed", "amount_exceeds_payment"];

function origins(env: Env): Record<string, string> { try { return JSON.parse(env.GAME_ORIGINS); } catch { return {}; } }
/** the pages that may call the signed-in pay routes: the console (also its other addresses) and the games */
function pageOrigins(env: Env): string[] { return [env.CONSOLE_ORIGIN, ...String(env.CONSOLE_ALT_ORIGINS || "").split(",").map((x) => x.trim()).filter(Boolean), ...Object.values(origins(env))] as string[]; }
function cors(env: Env, req: Request): Record<string, string> {
  const o = req.headers.get("origin") || "";
  const ok = !!o && pageOrigins(env).includes(o);
  return ok ? { "access-control-allow-origin": o, "access-control-allow-credentials": "true", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type, x-console", vary: "origin" } : { vary: "origin" };
}

/** The signed client to Moneypenny (API.md "Signing"). Three seconds at most per call. */
export function mnpClient(env: Env, doFetch: typeof fetch = fetch): Mnp {
  const te = new TextEncoder();
  const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const call = async (method: string, path: string, body?: unknown, fresh = false) => {
    if (!env.MNP_URL || !env.MNP_KEY || !env.MNP_SECRET) throw new Error("moneypenny not configured");
    const text = body === undefined ? "" : JSON.stringify(body);
    const ts = String(Date.now()), nonce = b64uEncode(crypto.getRandomValues(new Uint8Array(12)));
    // the same request repeated returns Moneypenny's first answer; a click that must see the CURRENT state (start, new link) uses a fresh key, so an old answer is never replayed
    const idem = method === "GET" ? "" : fresh ? b64uEncode(crypto.getRandomValues(new Uint8Array(24))) : (await sha256hex(method + path + text)).slice(0, 64);
    const key = await crypto.subtle.importKey("raw", te.encode(env.MNP_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = hex(await crypto.subtle.sign("HMAC", key, te.encode([ts, nonce, method, path, await sha256hex(text), idem].join("\n"))));
    const r = await doFetch(env.MNP_URL.replace(/\/$/, "") + path, { method, signal: AbortSignal.timeout(3000), headers: { "content-type": "application/json", "x-mnp-key": env.MNP_KEY, "x-mnp-timestamp": ts, "x-mnp-nonce": nonce, "x-mnp-signature": sig, ...(idem ? { "idempotency-key": idem } : {}) }, body: method === "GET" ? undefined : text });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  return { get: (p) => call("GET", p), post: (p, b, o) => call("POST", p, b, !!o?.fresh) };
}

type Who = { emailHash: string; email: string };
async function whoIs(req: Request, env: Env, now: number): Promise<Who | null> {
  const s = await sessionOf(req, env, now);
  if (!s) return null;
  const r = await tables(env).prepare("SELECT email_sealed FROM console_email WHERE email_hash=?").bind(s.emailHash).first<{ email_sealed: string }>();
  if (!r) return null;
  return { emailHash: s.emailHash, email: await unsealText(env, r.email_sealed) };
}

/** What a number of credits is worth, from Moneypenny's own quote (US$ and rupees). Nothing is worked out here. */
async function worth(mnp: Mnp, credits: number) {
  if (credits <= 0) return { credits: 0, usd: "0.00", inrMinor: 0 };
  const q = await mnp.get(`/v1/quote?credits=${credits}`);
  if (q.status !== 200) throw new Error("quote_failed");
  return { credits, usd: String(q.body.usd), inrMinor: Number(q.body.inr_minor) };
}

/** WO-07 CON-07 (23 Dec 2026): Moneypenny spends only credits of the order's currency, so the whole balance converted into one currency can disagree with short_by
 *  and mixes rupees and dollars. The pay screen therefore shows the credits that count for THIS game, in credits only (no money figure): when they are short,
 *  the price less Moneypenny's own short_by; when they cover the game, the balance Moneypenny reports. Nothing is converted here. */
function usableBalance(Q: any, enough: boolean): { credits: number } {
  const cost = Number(Q.cost_credits) || 0, short = Math.max(0, Number(Q.short_by) || 0);
  return { credits: enough ? Math.max(0, Number(Q.balance) || 0) : Math.max(0, cost - short) };
}
const asks = (b: any): { game: string; eid: string; item: string; price?: number } | null => (b && typeof b.game === "string" && typeof b.eid === "string" && typeof b.item === "string" && EID.test(b.eid) && ITEM.test(b.item) ? { game: b.game, eid: b.eid, item: b.item, ...(Number.isSafeInteger(b.price) && b.price > 0 ? { price: b.price } : {}) } : null);
const orderRefOf = (game: string, eid: string) => `GAME-${game}-${eid}`; // the id the game's "paid" notice carries (a game marks itself paid once per id)

async function signFor(env: Env, now: number, aud: string, sub: string, act: "paid" | "payable", eid: string): Promise<string> {
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(env.CONSOLE_SIGNING_KEY), (c) => c.charCodeAt(0)), { name: "Ed25519" }, false, ["sign"]);
  const p: Payload = { v: 1, kid: env.CONSOLE_KID || "k1", aud, sub, act, eid, jti: b64uEncode(crypto.getRandomValues(new Uint8Array(16))), iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 60 };
  return signAssertion(p, key);
}

/** The game decides: is this game the signed-in person's own (as its ORGANIZER, not a host) and is this its size? Asked before every organizer action, so nobody can start, quote or link a game that is not theirs. */
async function ownGame(env: Env, doFetch: typeof fetch, now: number, me: { emailHash: string }, a: { game: string; eid: string; item: string }): Promise<{ yours: boolean; owner: boolean; paid: boolean; closed: boolean }> {
  const aud = origins(env)[a.game];
  if (!aud) return { yours: false, owner: false, paid: false, closed: false };
  const r = await doFetch(aud + "/api/console/payable", { method: "POST", signal: AbortSignal.timeout(5000), headers: { "content-type": "application/json" }, body: JSON.stringify({ assertion: await signFor(env, now, aud, me.emailHash, "payable", a.eid), eid: a.eid }) });
  if (r.status !== 200) throw new Error("game_unclear_" + r.status); // the game did not answer: the caller gives the unclear words
  const j: any = await r.json().catch(() => ({}));
  const owner = j.ok === true && j.owner === true; // the person IS the organizer; the size on their screen may be an old one (the game was edited)
  // closed: the game says there is nothing to pay for it now (for example it has ended)
  return { yours: owner && j.item === a.item, owner, paid: j.paid === true, closed: owner && j.item === null && j.paid !== true };
}

/** X-01 (21 Dec 2026): a game that says it is paid must never get a NEW payment order (the customer would be charged twice).
 *  The only start allowed through is a repeat of the order Moneypenny itself still holds for this game (status 'awaiting_payment', or 'paid' when Moneypenny already has it: it then answers paid and takes nothing), so a retry of that order can finish.
 *  X-01 round 3: "holds an order for this game" is not enough. A stale tab, or an order for another size or price, must not pass. Every field below must equal what Moneypenny holds, or the start is refused:
 *    - game id (order_ref) and the game's product: so the answer is about THIS game and not another one;
 *    - item (the size): a different size is a different order;
 *    - amount: the price in credits the screen showed (console routes), or the amount and currency the payment link shows (payee route), against the order Moneypenny holds.
 *  This looks at Moneypenny, never at the console's own note: a note is written before any proof of payment, so it proves nothing. Any doubt (no answer, missing field, other status) says no. */
type Want = { game: string; eid: string; item: string; credits?: number; amountMinor?: number; currency?: string };
async function holdsOrder(mnp: Mnp, w: Want): Promise<boolean> {
  try {
    const s = await mnp.get(`/v1/game_pay/status?order_ref=${encodeURIComponent(w.eid)}`);
    const b = s.body;
    if (s.status !== 200 || b?.ok !== true) return false;
    if (!(b.status === "awaiting_payment" || b.status === "paid" || b.paid === true)) return false;
    if (b.order_ref !== w.eid || b.product !== w.game || b.item !== w.item) return false; // same game, same game name, same size
    if (w.credits === undefined && w.amountMinor === undefined) return false; // no amount to compare: cannot prove it is the same order, so no
    if (w.credits !== undefined && b.credits !== w.credits) return false; // console routes: the price on the screen is the price Moneypenny holds
    if (w.amountMinor !== undefined) { // payee route: the order Moneypenny holds has the amount and currency the link shows (a missing order cannot be matched)
      if (!b.order || Number(b.order.amount_minor) !== w.amountMinor || String(b.order.currency) !== w.currency) return false;
    }
    return true;
  } catch { return false; }
}

/** Tell the game it is paid (its bridge, act 'paid'). A definite refusal throws with definite:true; anything unclear throws plainly and is repeated. */
export async function tellGamePaid(env: Env, doFetch: typeof fetch, now: number, o: { game: string; eid: string; item: string; orderRef: string; emailHash: string }) {
  const aud = origins(env)[o.game];
  if (!aud) throw Object.assign(new Error("unknown game"), { definite: true });
  const r = await doFetch(aud + "/api/console/paid", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json" }, body: JSON.stringify({ assertion: await signFor(env, now, aud, o.emailHash, "paid", o.eid), eid: o.eid, item: o.item, orderRef: o.orderRef }) });
  if (r.status === 200) return;
  const j: any = await r.json().catch(() => ({}));
  if (r.status === 409 && j.error === "game_refused") throw Object.assign(new Error(String(j.message || "refused")), { definite: true });
  throw new Error("game_unclear_" + r.status);
}

/** Payment notes are kept for ever (owner decision, 5 Dec 2026): a note of a PAID game ('told') is never deleted, nor one that has a credits-back row (pay_refund, itself never deleted).
 *  Only a note of a game that was never paid (a pay step started and left) goes, RETENTION.unpaidPayNoteDays after it was made, and only once Moneypenny itself says
 *  that game is not paid (audit 047-B L3: a paid game whose note was never marked 'told' is kept). At most `max` notes per run (each is one outside call); no Moneypenny, nothing goes. */
export async function purgeOld(env: Env, now: number, deps: { mnp?: Mnp } = {}, max = 5) {
  if (!deps.mnp) return 0;
  const db = tables(env);
  const rows = (await db.prepare("SELECT order_ref, eid FROM pay_order WHERE created_ms<? AND state<>'told' AND NOT EXISTS (SELECT 1 FROM pay_refund r WHERE r.order_ref=pay_order.order_ref) ORDER BY created_ms LIMIT ?").bind(now - RETENTION.unpaidPayNoteDays * DAY_MS, Math.max(0, max)).all<any>()).results;
  let gone = 0;
  for (const r of rows) {
    let s: { status: number; body: any } | null = null;
    try { s = await deps.mnp.get(`/v1/game_pay/status?order_ref=${encodeURIComponent(r.eid)}`); } catch { s = null; }
    if (!s || s.status !== 200 || !s.body?.ok) continue; // Moneypenny did not answer: kept, asked again next time
    if (s.body.paid === true || s.body.status === "paid" || s.body.hold_id) continue; // Moneypenny says paid: kept for ever
    await db.prepare("DELETE FROM pay_order WHERE order_ref=? AND state<>'told' AND NOT EXISTS (SELECT 1 FROM pay_refund r WHERE r.order_ref=pay_order.order_ref)").bind(r.order_ref).run();
    await db.prepare("DELETE FROM pay_check WHERE order_ref=? AND NOT EXISTS (SELECT 1 FROM pay_refund r WHERE r.order_ref=pay_check.order_ref)").bind(r.order_ref).run(); // its turn mark goes with it
    gone++;
  }
  return gone;
}

/** The console's own note of a game being paid for: who (sealed e-mail), which game, and whether the game has been told. */
async function noteGame(env: Env, db: D1, now: number, o: { email: string; emailHash: string; game: string; eid: string; item: string }, follow = true) {
  // follow=true (start, link, confirm: nothing is known to be paid yet): the size follows the game while the order is still open, so an organizer who edits the game's size and then pays has the game told THAT size (the game checks it). A paid ('told') note never changes.
  // follow=false (quote and check, where Moneypenny has just said the game IS paid): the note is only created when none exists; an existing note is never moved by a screen that may show a size edited after the payment.
  const conflict = follow ? "DO UPDATE SET item=excluded.item WHERE pay_order.state='open' AND pay_order.email_hash=excluded.email_hash" : "DO NOTHING";
  await db.prepare("INSERT INTO pay_order(order_ref,email_hash,email_sealed,game,eid,item,state,created_ms) VALUES(?,?,?,?,?,?,'open',?) ON CONFLICT(order_ref) " + conflict).bind(orderRefOf(o.game, o.eid), o.emailHash, await sealText(env, o.email), o.game, o.eid, o.item, now).run();
  await watchNote(db, { orderRef: orderRefOf(o.game, o.eid), emailHash: o.emailHash, game: o.game, eid: o.eid }, now); // the cancel-credit sweep looks at it on its next run
}

/** Moneypenny says this game is paid: tell the game (once per order id; repeated safely). Returns null when the game knows, or an answer to send when it does not yet.
 *  FAIL CLOSED: the game is told only the size Moneypenny says was PAID. When Moneypenny's answer carries no (valid) `item`, nothing is told and the answer is 'review': the console's own note (or the size on a screen) may have been edited after the payment, so it is never a stand-in. The signed notice (which carries `item`) or a later look settles it. */
async function settle(env: Env, doFetch: typeof fetch, now: number, db: D1, game: string, eid: string, paidItem?: unknown): Promise<Response | null> {
  const ref = orderRefOf(game, eid);
  const o = await db.prepare("SELECT order_ref, email_hash, game, eid, item, state FROM pay_order WHERE order_ref=?").bind(ref).first<any>();
  if (!o) return null; // not a game this console is paying for: nothing to tell
  if (o.state === "told") return null;
  // Moneypenny says PAID, so money was captured: every answer here is an after-payment answer and goes through afterCapture().
  if (typeof paidItem !== "string" || !ITEM.test(paidItem)) return afterCapture("review"); // no paid size from Moneypenny: tell nothing
  try { await tellGamePaid(env, doFetch, now, { game: o.game, eid: o.eid, item: paidItem, orderRef: o.order_ref, emailHash: o.email_hash }); } // the size Moneypenny says it was PAID for: a game edited to a bigger size after paying is refused by the game, never marked paid at the new size
  catch (e: any) { return e?.definite ? afterCapture("review") : afterCapture("pending"); } // the next look tells the game again
  await db.prepare("UPDATE pay_order SET state='told' WHERE order_ref=?").bind(ref).run();
  await watchNote(db, { orderRef: ref, emailHash: o.email_hash, game: o.game, eid: o.eid }, now); // paid now: looked at on the next run
  return null;
}

/** Moneypenny's error code -> our own soft words (its text is never shown). */
// Round 10: each refusal's words follow from the ROUTE (not from a default code list):
//  "start"  the game start (/pay/pay, /pay/buy): the start call is a capture call, so a failure after it sends the payment-claim words.
//           Own words only for codes listed in PROVEN_START (their refusal before any capture is cited from Moneypenny's source, not checked here), too_many_new_accounts, already_paid.
//  "window" a payment window has finished (/pay/confirm, /pay/link/confirm): every failure sends the payment-claim words, except already_paid. (/pay/check is a read.)
//  "read"   no capture call (quote, link create, payee look and start, ownership check): accurate refusal words, or the no-claim words (notNow).
export type Route = "start" | "window" | "read";
// codes the game start refuses before any capture in THAT call (moneypenny src/gamepay.js: no_item :38 catalogue check; no_pack_covers :157 after
// trySettle answered insufficient_credits :232; price_changed :214 in gameStart before any write; account_frozen :217 before any write;
// game_ref_used :223 comes AFTER ensureAccount (:221), which may create an account row (no money moves)). Line numbers are Moneypenny's, cited from its repository and not checked here.
const PROVEN_START = ["no_item", "no_pack_covers", "price_changed", "account_frozen", "game_ref_used"];
/** The accurate refusal words of a code; null when the code has no own words. */
function ownWords(code: string): Response | null {
  switch (code) {
    case "no_item": return fail(404, "no_item", MSG.noItem);
    case "no_pack_covers": return fail(404, "no_pack", MSG.noPack);
    case "price_changed": return fail(409, "price_changed", MSG.price);
    case "account_frozen": case "game_ref_used": return fail(409, "refused", MSG.refusedBefore);
    case "already_paid": return fail(409, "paid", MSG.alreadyPaid);
    case "link_expired": case "no_link": return fail(404, "bad_link", MSG.link);
    case "too_many_new_accounts": return fail(429, "blocked", MSG.startBlocked);
    default: return null;
  }
}
/** kept for the record of which codes Moneypenny refuses before any capture (cited above); since WO-07 they no longer change the words after a start call */
export const START_REFUSED_BEFORE_CAPTURE = [...PROVEN_START, "too_many_new_accounts", "already_paid"];
/** A Moneypenny refusal -> the words for this route. */
// WO-07 CON-01, CON-02 (21 Dec audit, owner answer A on D-02, 23 Dec 2026): once a start (capture) call has been sent or a payment window has finished,
// the payer sees ONLY the owner sentence (MSG.claim), whatever Moneypenny's code: no "no item", "no pack", "price changed", "refused", "short",
// "already paid", "blocked" or "needs help" words there. The own words stay for read routes, where no capture call was made.
export function softError(code: string, route: Route): Response {
  if (route === "read") return NO_CREDIT_CODES.includes(code) ? fail(409, "blocked", MSG.startBlocked) : ownWords(code) ?? fail(503, "busy", MSG.notNow);
  return afterCapture("claim");
}
const codeOf = (r: { status: number; body: any }) => String(r?.body?.error?.code ?? "");

/** The secure payment window's details (Moneypenny's order.payframe) plus where the window comes from. The page opens the window on top of itself. */
function frameOf(env: Env, order: any, email: string) {
  const f = order?.payframe;
  if (!f || typeof f.key !== "string" || typeof f.order_id !== "string") return null;
  if (f.currency === "USD" && !usdOpen(env)) return null; // no US$ payment window while the switch is off, whatever currency was asked for
  const base = String(env.PAYFRAME_ORIGIN || "https://itservices-rajat-agarwal.pages.dev").replace(/\/$/, "");
  return { url: base + "/payframe/", origin: base, opts: { key: f.key, order_id: f.order_id, amount: f.amount, currency: f.currency, name: "Corporate Games", description: "Credits for your game", prefill: { email } }, orderId: String(order.order_id || f.order_id) };
}
const respOf = (b: any) => (b && b.resp && typeof b.resp.razorpay_order_id === "string" && typeof b.resp.razorpay_payment_id === "string" && typeof b.resp.razorpay_signature === "string" ? { razorpay_order_id: b.resp.razorpay_order_id, razorpay_payment_id: b.resp.razorpay_payment_id, razorpay_signature: b.resp.razorpay_signature } : null);

export async function handlePay(req: Request, env: Env, now: number, deps: PayDeps = {}): Promise<Response> {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, ""), c = cors(env, req);
  const reply = (r: Response) => { for (const [k, v] of Object.entries(c)) r.headers.set(k, v); return r; };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...c, "access-control-max-age": "600" } });
  if (env.PAY_VIA_MONEYPENNY !== "1") return reply(fail(503, "not_open", MSG.notOpen));
  const doFetch = deps.fetch ?? fetch, mnp = deps.mnp ?? mnpClient(env, doFetch), db = tables(env);
  // true once a call that may capture money has been SENT in this request: a failure after that gets the payment-claim words
  let captureSent = false;
  // routes that are answers AFTER a capture call (confirm sends one): their failures are the claim words. /pay/check is a status read that issues no capture (round 15): it is not here, and the client decides its words by pay.windowDone
  const WINDOW_PATHS = ["/pay/confirm", "/pay/link/confirm"];
  // WO-07 CON-05 (23 Dec 2026): on the two confirm routes the payer has just finished a payment window, so money may have been taken.
  // A refusal there (incomplete request, link no longer valid, not signed in, a page that is not ours, a game that is not theirs) must not
  // read as "nothing happened": it keeps its status and code, and its words are the payment-claim sentence (MSG.claim).
  const onWindow = WINDOW_PATHS.includes(path);
  const refuse = (status: number, error: string, message: string, extra: Record<string, unknown> = {}) => (onWindow ? afterCapture("claim", status, error, extra) : fail(status, error, message, extra));
  // WO-07 CON-01: a pay or buy click refused BEFORE the start call was sent carries noCapture:true, a fact this server knows (nothing was sent to Moneypenny),
  // so the game page can put its "a capture may have been made" flag back. Answers after the start call never carry it.
  const before = (r: Response) => r.json().then((b: any) => json(r.status, { ...b, noCapture: true }));
  try {
    const rawText = req.method === "POST" ? await req.text().catch(() => "") : "";
    let body: any = null; try { body = rawText ? JSON.parse(rawText) : null; } catch { body = null; }

    // ---- Moneypenny's signed notice: a game is paid ----
    if (req.method === "POST" && path === "/pay/event") return reply(await onEvent(env, doFetch, now, req, body, rawText));

    // ---- the payee's page is a console page: /pay/<token> (the same page for every token; it asks /pay/link/info) ----
    if (req.method === "GET" && /^\/pay\/[A-Za-z0-9_-]{20,80}$/.test(path) && deps.assets) {
      const r = await deps.assets("/pay-link.html");
      const h = new Headers(r.headers); // keeps the console's own security headers (CSP, no framing, no referrer) that the asset carries
      h.set("content-type", "text/html; charset=utf-8"); h.set("cache-control", "no-store"); h.set("x-robots-tag", "noindex");
      if (!h.has("referrer-policy")) h.set("referrer-policy", "no-referrer"); if (!h.has("x-frame-options")) h.set("x-frame-options", "DENY"); // the link's token must not leak by Referer, and the page must not be framed
      return new Response(r.body, { status: r.status, headers: h });
    }

    // ---- the payee's calls: no sign-in; the link is the key ----
    if (path === "/pay/link/info" || path === "/pay/link/start" || path === "/pay/link/confirm") {
      const t = path.endsWith("info") ? url.searchParams.get("t") : body?.t;
      if (typeof t !== "string" || !TOKEN.test(t)) return reply(refuse(404, "bad_link", MSG.link));
      const isConfirm = path === "/pay/link/confirm"; // the payer has finished the payment window: after-payment words
      // a rate limit on the payee's confirm comes after a payment window: the payment-claim words; the others keep "slow" (no call was made)
      const slowFor = (p: string) => (p === "/pay/link/confirm" ? afterCapture("claim") : fail(429, "slow", MSG.slow));
      const ip = req.headers.get("cf-connecting-ip") || "none"; // each call here makes a signed call to Moneypenny: nobody may use up its budget
      const kind = path === "/pay/link/info" ? "info" : "act"; // looking is cheap and repeated by an open tab; acting is not
      if (!(await bump(env, "pay:ip:" + kind + ":" + (await sha256hex("ip|" + ip)), kind === "info" ? PAYEE_INFO_PER_HOUR : PAYEE_ACTIONS_PER_HOUR, now)).ok) return reply(slowFor(path));
      if (path !== "/pay/link/info" && !(await bump(env, "pay:link:" + (await sha256hex("pl|" + t)), PAYEE_STARTS_PER_HOUR, now)).ok) return reply(slowFor(path));
      const li = await mnp.get(`/v1/game_pay/link?token=${encodeURIComponent(t)}`);
      // the token does not name the order until Moneypenny answers
      if (li.status !== 200 || !li.body?.ok) return reply(softError(codeOf(li), isConfirm ? "window" : "read"));
      const L = li.body, gameName = GAME_NAMES[String(L.product)] ?? "a game";
      if (L.status === "paid" || L.status === "nothing_due") {
        // the payee's page looks every 20 s: it also carries the news to the game when Moneypenny's notice was lost (nothing to tell if the console has no note of this game)
        // WO-07 CON-06 (23 Dec 2026): the page says "paid and ready" only once the game has been told. While the game is not told yet (settle left an answer),
        // the look says pending: the payee page keeps checking (and each look tells the game again), as the organizer's quote does.
        // The same answer reaches /pay/link/start (the page then shows the owner sentence, clears the amount and keeps checking) and /pay/link/confirm.
        const left = L.status === "paid" ? await settle(env, doFetch, now, db, String(L.product), String(L.order_ref), L.item) : null;
        if (left) return reply(json(200, { ok: true, covered: true, paid: false, pending: true, gameName }));
        return reply(json(200, { ok: true, covered: true, paid: L.status === "paid", gameName }));
      }
      // a link that is not open: before a payment the link words (price_changed keeps its own words); after a window the payment-claim words
      if (L.status !== "open") return reply(isConfirm ? afterCapture("claim") : softError(L.status === "price_changed" ? "price_changed" : "link_expired", "read"));
      const due = { currency: String(L.currency), amountMinor: Number(L.amount_minor) };
      if (path === "/pay/link/info") {
        // a link for a game that takes no payment any more (for example it has ended) is not offered. If the game cannot be asked now, the start asks again and fails closed.
        const own = await db.prepare("SELECT email_hash FROM pay_order WHERE order_ref=?").bind(orderRefOf(String(L.product), String(L.order_ref))).first<{ email_hash: string }>();
        const g = own ? await ownGame(env, doFetch, now, { emailHash: own.email_hash }, { game: String(L.product), eid: String(L.order_ref), item: "" }).catch(() => null) : null;
        if (g?.closed) return reply(fail(409, "closed", MSG.link));
      }
      if (path === "/pay/link/info") return reply(json(200, { ok: true, covered: false, gameName, due, expiresMs: Number(L.expires_at) || null }));
      if (path === "/pay/link/start") {
        const email = typeof body?.email === "string" ? body.email.trim() : "";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return reply(fail(400, "email", MSG.email));
        if (L.currency === "USD" && !usdOpen(env)) return reply(fail(409, "currency", MSG.usdClosedLink)); // no order is made
        // X-01 (21 Dec 2026): the paid check applies on EVERY start, whether or not the console holds a note (a note is written before any proof of payment).
        // The game is asked as the organizer the note names (this page has no sign-in). With no note nobody can be asked, so the start is refused (fail closed) unless Moneypenny holds this very order.
        // A game that says it is paid is refused with the plain already-paid words, except for a repeat of the order Moneypenny already holds (so a retry can finish).
        // the order the payer is shown (this link): same game id, game, size, and the amount and currency on the link; only an identical held order may pass
        const heldFor: Want = { game: String(L.product), eid: String(L.order_ref), item: String(L.item), amountMinor: Number(L.amount_minor), currency: String(L.currency) };
        const own = await db.prepare("SELECT email_hash FROM pay_order WHERE order_ref=?").bind(orderRefOf(String(L.product), String(L.order_ref))).first<{ email_hash: string }>();
        if (!own) { if (!(await holdsOrder(mnp, heldFor))) return reply(fail(409, "review", MSG.statusUnknown)); } // cannot ask the game who owns it: no new order unless Moneypenny holds this very order
        else {
          const owned = await ownGame(env, doFetch, now, { emailHash: own.email_hash }, { game: String(L.product), eid: String(L.order_ref), item: "" });
          // the game says there is nothing to pay (it has ended): no payment window, even for an order already held
          if (owned.closed) return reply(fail(409, "closed", MSG.link));
          if (owned.paid && !(await holdsOrder(mnp, heldFor))) return reply(fail(409, "paid", MSG.alreadyPaid));
        }
        // creates the order only (no capture call): a failure here is not a payment claim
        const s = await mnp.post("/v1/game_pay/link/start", { token: t, payer_email: email, currency: L.currency }, { fresh: true });
        if (s.status !== 200 || !s.body?.ok) return reply(softError(codeOf(s), "read"));
        const frame = frameOf(env, s.body.order, email);
        return reply(frame ? json(200, { ok: true, frame }) : softError("", "read"));
      }
      // confirm: the payment window finished; Moneypenny checks what really happened
      const resp = respOf(body), oid = typeof body?.orderId === "string" ? body.orderId : "";
      if (!resp || !oid) return reply(refuse(400, "invalid", MSG.bad));
      captureSent = true; // the window finished: a capture may exist from here on
      const cf = await mnp.post("/v1/game_pay/confirm", { order_ref: String(L.order_ref), order_id: oid, ...resp });
      if (cf.status !== 200 || !cf.body?.ok) return reply(softError(codeOf(cf), "window"));
      if (!cf.body.paid) return reply(afterCapture("pending")); // the window finished and Moneypenny has not said paid yet
      // the size Moneypenny says was paid; if its answer carries none, the size on this payee link (what the payer was shown). settle() refuses any size that is not valid, so an invalid answer gets the review words and nothing is told to the game.
      const left = await settle(env, doFetch, now, db, String(L.product), String(L.order_ref), cf.body.item ?? L.item);
      return reply(left ?? json(200, { ok: true, paid: true }));
    }

    // ---- everything below is the signed-in organizer ----
    // The cookie is sent on same-site calls from any corporatetambola.com page, so a page that is not ours must not be able to act as the organizer: a custom header (it cannot be sent cross-site without a permission check that only our pages pass) and, when the browser says where the call comes from, that place must be the console or a game.
    { const o = req.headers.get("origin"); if (req.headers.get("x-console") !== "1" || (o && !pageOrigins(env).includes(o))) return reply(refuse(403, "csrf", MSG.csrf)); }
    const me = await whoIs(req, env, now);
    if (!me) return reply(refuse(401, "sign_in", MSG.signIn, { signIn: env.CONSOLE_ORIGIN }));
    const gp = (a: { game: string; eid: string; item: string; price?: number }) => ({ order_ref: a.eid, product: a.game, item: a.item, email: me.email, ...(a.price ? { credits: a.price } : {}) }); // credits = the price the screen showed: if the list moved since, Moneypenny says so instead of charging a price nobody saw
    // C-1: the game decides who owns it. Its refusals keep their accurate words (the check issues no capture).
    // X-01 (21 Dec 2026): a start route (Pay now, Buy now, a payment link) is refused when the game itself says the game is already paid, whether or not the console holds a note
    // (a note is written before any proof of payment, so it must never let a start through). The one exception is a repeat of the order Moneypenny already holds. The refusal is the plain already-paid words: no capture was sent.
    const mine = async (a: { game: string; eid: string; item: string; price?: number }, startRoute = false): Promise<Response | null> => {
      const g = await ownGame(env, doFetch, now, me, a);
      if (g.yours) {
        if (startRoute && g.paid && !(await holdsOrder(mnp, { game: a.game, eid: a.eid, item: a.item, credits: a.price }))) return fail(409, "paid", MSG.alreadyPaid);
        return null;
      }
      if (g.closed) return refuse(409, "not_payable", MSG.notPayable);
      return refuse(403, g.owner ? "size_changed" : "not_yours", g.owner ? MSG.sizeChanged : MSG.notYours);
    };

    if (req.method === "GET" && path === "/pay/quote") { // no capture call: a failure is not a payment claim
      const a = asks({ game: url.searchParams.get("game"), eid: url.searchParams.get("eid"), item: url.searchParams.get("item") });
      if (!a || !origins(env)[a.game]) return reply(fail(400, "invalid", MSG.bad));
      const cur = currencyOf(req, url.searchParams.get("currency"), usdOpen(env));
      if (!cur) return reply(fail(400, "currency", MSG.currency));
      { const no = await mine(a); if (no) return reply(no); }
      const q = await mnp.get(`/v1/game_pay/quote?order_ref=${encodeURIComponent(a.eid)}&product=${encodeURIComponent(a.game)}&item=${encodeURIComponent(a.item)}&email=${encodeURIComponent(me.email)}&currency=${cur}`);
      if (q.status !== 200 || !q.body?.ok) return reply(softError(codeOf(q), "read"));
      const Q = q.body;
      if (Q.paid === true || Q.status === "paid") { await noteGame(env, db, now, { ...me, ...a }, false); // a quote issues no capture. Moneypenny says the game is paid: the answer says so only once the game has been told (settle returned nothing).
        const left = await settle(env, doFetch, now, db, a.game, a.eid, Q.item);
        if (left) return reply(fail(409, "review", MSG.statusUnknown)); // the game is not told yet: no 'paid' on the screen, and no claim on a quote
        return reply(json(200, { ok: true, paid: true, game: a.game, eid: a.eid })); }
      // Moneypenny sets review for payment reasons AND for non-payment reasons (account frozen, no item): a quote never claims a payment, so the accurate no-claim words
      if (Q.status === "review") return reply(fail(409, "review", MSG.statusUnknown));
      const enough = Q.can_pay_now === true || Number(Q.short_by) <= 0;
      if (!enough && !(Q.to_buy && Number.isSafeInteger(Q.to_buy.credits))) return reply(ownWords("no_pack_covers") as Response); // no credit pack covers the shortfall (the quote has no purchase option)
      return reply(json(200, { ok: true, paid: false, waiting: Q.status === "awaiting_payment", game: a.game, gameName: GAME_NAMES[a.game], eid: a.eid, item: a.item, label: "Moneypenny", price: { credits: Number(Q.cost_credits), usd: String(Q.cost_usd), inrMinor: Number(Q.cost_inr_minor) }, balance: usableBalance(Q, enough), short: enough ? await worth(mnp, 0) : await worth(mnp, Q.to_buy.credits), enough, currency: cur, currencyDefault: currencyOf(req, "", usdOpen(env)), sizes: sizesIn(cur) }));
    }

    if (req.method === "POST" && (path === "/pay/pay" || path === "/pay/buy")) {
      const a = asks(body);
      if (!a || !origins(env)[a.game]) return reply(await before(fail(400, "invalid", MSG.bad)));
      if (!a.price) return reply(await before(fail(400, "invalid", MSG.bad)));
      const cur = currencyOf(req, body?.currency, usdOpen(env)); // the host's choice on the pay screen, else the country default; stored on Moneypenny's order
      if (!cur) return reply(await before(fail(400, "currency", MSG.currency)));
      // only Buy now opens a payment; Pay now spends credits the organizer already holds, so it is not held back
      if (path === "/pay/buy" && cur === "USD" && !usdOpen(env)) return reply(await before(fail(409, "currency", MSG.usdClosed)));
      { const no = await mine(a, true); if (no) return reply(await before(no)); } // nothing was sent to Moneypenny yet
      await noteGame(env, db, now, { ...me, ...a });
      captureSent = true; // game start may capture the payer's credits: from here on a failure gets the payment-claim words
      const s = await mnp.post("/v1/game_pay/start", { ...gp(a), currency: cur }, { fresh: true });
      if (s.status !== 200 || !s.body?.ok) return reply(softError(codeOf(s), "start"));
      if (s.body.status === "review") return reply(afterCapture("review")); // credits arrived, the game is not paid: a capture exists (owner sentence)
      if (s.body.paid === true || s.body.status === "paid") { const left = await settle(env, doFetch, now, db, a.game, a.eid, s.body.item); return reply(left ?? json(200, { ok: true, paid: true })); }
      // WO-07 CON-01: the start call was sent, so every unpaid answer (price moved, credits short, anything else) is the owner sentence.
      // The game page then asks for a new quote at once (zc-flow.js payClick sets pay.loaded = false after any unpaid pay or buy answer),
      // so a moved price or a shortfall shows in fresh figures and buttons, with the owner sentence kept as the note; if that quote fails,
      // the page shows the owner sentence in its place (zc-flow.js payLoad, R2-MAJ-1).
      if (path === "/pay/pay") return reply(afterCapture("claim"));
      const frame = frameOf(env, s.body.order, me.email);
      return reply(frame ? json(200, { ok: true, frame }) : afterCapture("claim")); // start ran: it may have captured
    }

    if (req.method === "POST" && path === "/pay/confirm") { // the payment window finished: Moneypenny checks what really happened and pays the game
      const a = asks(body), resp = respOf(body), oid = typeof body?.orderId === "string" ? body.orderId : "";
      if (!a || !resp || !oid || !origins(env)[a.game]) return reply(refuse(400, "invalid", MSG.bad));
      // WO-07 CON-05: the payment window has finished. The organizer of the game (even when its size was edited meanwhile) gets the confirm call, so
      // Moneypenny checks what really happened; settle() tells the game only the size Moneypenny says was paid. Somebody who is not the organizer gets the owner sentence and no call.
      { const g = await ownGame(env, doFetch, now, me, a); if (!g.owner) return reply(refuse(403, "not_yours", MSG.notYours)); }
      captureSent = true;
      const cf = await mnp.post("/v1/game_pay/confirm", { order_ref: a.eid, order_id: oid, ...resp });
      if (cf.status !== 200 || !cf.body?.ok) return reply(softError(codeOf(cf), "window"));
      if (!cf.body.paid) return reply(afterCapture("pending")); // the window finished and Moneypenny has not said paid yet
      // X-01: the note is written only now, once Moneypenny itself says paid. A confirm with an invented order id must not leave a note behind (the console's note is not proof of payment); settle() needs it to tell the game.
      await noteGame(env, db, now, { ...me, ...a }, false);
      const left = await settle(env, doFetch, now, db, a.game, a.eid, cf.body.item);
      return reply(left ?? json(200, { ok: true, paid: true }));
    }

    if (req.method === "POST" && path === "/pay/link") { // creates a payment link (no capture call)
      const a = asks(body);
      if (!a || !origins(env)[a.game]) return reply(fail(400, "invalid", MSG.bad));
      { const no = await mine(a, true); if (no) return reply(no); }
      const lcur = currencyOf(req, body?.currency, usdOpen(env)); // the host's INR / US$ choice travels with the link (BOSS ruling 6 Dec 2026)
      if (!lcur) return reply(fail(400, "currency", MSG.currency));
      if (lcur === "USD" && !usdOpen(env)) return reply(fail(409, "currency", MSG.usdClosed));
      await noteGame(env, db, now, { ...me, ...a }); // so the game is told even if the payee pays after this tab is closed
      const l = await mnp.post("/v1/game_pay/link", { ...gp(a), currency: lcur }, { fresh: true }); // a new link each time (the old one stops); never an old answer without its token
      if (l.status !== 200 || !l.body?.ok || typeof l.body.token !== "string") return reply(softError(codeOf(l), "read"));
      return reply(json(200, { ok: true, url: `${env.CONSOLE_ORIGIN}/pay/${l.body.token}`, expiresMs: Number(l.body.expires_at) || null }));
    }

    if (req.method === "POST" && path === "/pay/credits") { // a paid game cancelled before its start: its payment comes back as Moneypenny Credits (owner ruling, 5 Dec 2026)
      if (!(await bump(env, "pay:credits:" + me.emailHash, CREDITS_PER_HOUR, now)).ok) return reply(fail(429, "slow", MSG.slow));
      await returnCancelled(env, now, { mnp, fetch: doFetch }, { emailHash: me.emailHash, max: 20, fetchBudget: 40 }); // 40: the look at the account below needs its own calls
      return reply(json(200, { ok: true, ...(await creditView(env, mnp, me.emailHash, me.email)) }));
    }

    if (req.method === "POST" && path === "/pay/check") { // a closed tab, a missed notice: ask Moneypenny whether this game is paid
      const a = asks(body);
      if (!a || !origins(env)[a.game]) return reply(fail(400, "invalid", MSG.bad));
      { const no = await mine(a); if (no) return reply(no); }
      // round 15: a status READ. It issues no capture, and the server cannot know whether a payment window has finished (the client does): so no claim words here.
      const s = await mnp.get(`/v1/game_pay/status?order_ref=${encodeURIComponent(a.eid)}`);
      if (s.status !== 200 || !s.body?.ok) return reply(softError(codeOf(s), "read"));
      if (s.body.status === "review") return reply(fail(409, "review", MSG.statusUnknown));
      if (s.body.paid === true || s.body.status === "paid") { await noteGame(env, db, now, { ...me, ...a }, false); const left = await settle(env, doFetch, now, db, a.game, a.eid, s.body.item); if (left) return reply(left.status === 202 ? json(202, { ok: true, paid: false, pending: true, message: MSG.statusUnknown }) : fail(409, "review", MSG.statusUnknown)); return reply(json(200, { ok: true, paid: true })); } // a game Moneypenny calls paid is told even when the console's own note is gone (older than 90 days, another database): the signed-in organizer is the owner the game just confirmed
      return reply(json(200, { ok: true, paid: false })); // not paid yet: silent by design (the poll keeps looking)
    }
    return reply(fail(404, "not_found", "There is nothing at this address."));
  } catch {
    // a call that may capture money was sent, or a payment window has finished: the payment-claim words. Otherwise no money was asked for: the no-claim words.
    const claimRoute = captureSent || WINDOW_PATHS.includes(path);
    return reply(claimRoute ? afterCapture("claim") : fail(503, "busy", MSG.notNow));
  }
}

async function onEvent(env: Env, doFetch: typeof fetch, now: number, req: Request, body: any, text: string): Promise<Response> {
  const secret = env.MNP_WEBHOOK_SECRET;
  const ts = req.headers.get("x-mnp-timestamp") || "", sig = req.headers.get("x-mnp-signature") || "";
  if (!secret || !text || !/^\d{10,15}$/.test(ts) || Math.abs(now - Number(ts)) > 5 * 60_000) return fail(401, "bad_signature", "This notice could not be checked.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const want = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ts + "." + text)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (want.length !== sig.length || [...want].reduce((d, ch, i) => d | (ch.charCodeAt(0) ^ sig.charCodeAt(i)), 0) !== 0) return fail(401, "bad_signature", "This notice could not be checked.");
  const d = body?.data;
  if (!body || body.type !== "game.paid" || !d || typeof d.product !== "string" || typeof d.game_ref !== "string" || !EID.test(d.game_ref) || !origins(env)[d.product]) return json(200, { ok: true, ignored: true }); // every notice reaches every endpoint: only a game of ours is for the pay step
  const r = await settle(env, doFetch, now, tables(env), d.product, d.game_ref, d.item);
  return r ?? json(200, { ok: true });
}
