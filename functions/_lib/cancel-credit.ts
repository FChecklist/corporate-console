// A paid game cancelled BEFORE it starts: its payment comes back as Moneypenny Credits (owner ruling of 5 Dec 2026).
// The chain is always: any website or product -> this console -> Moneypenny -> IT Services by Rajat Agarwal -> Razorpay. A refund never goes back down that chain as money:
// the console asks Moneypenny to return the game's credits (POST /v1/refund, type 'order', the hold Moneypenny captured for the game). Moneypenny puts them back on the
// payer's account with the expiry they were bought with (bought credits: 365 days, ending at the end of the 365th day).
// Rules this file keeps:
//  - Game-agnostic: the console reads the game's OWN answer to /api/console/games (the signed 'games' channel every game already has) and only acts on status 'cancelled'.
//  - Only a game this console took payment for (a pay_order note) AND that Moneypenny says is paid (with its hold id). A free game, an unpaid game, a game that is playing,
//    finished or closed (not_started) never gets anything. A game that reports when it was cancelled (cancelledMs) and was cancelled at or after its start gets nothing.
//  - Exactly once: one pay_refund row per game (state 'returned' is final); Moneypenny's own idempotency key (the same request body = the same key) and its
//    'nothing_to_return' answer mean a repeated call can never return the credits twice.
//  - Never lost: Moneypenny down or unclear -> the row stays 'due' and is tried again on a later run (the cron every 30 minutes when it has room, the console's own pages
//    every 10 minutes, the Billing screen).
//  - Every note is looked at in turn (audit 047-A H1), and only when its time has come (audit 047-B H1, M3, M4): pay_check.next_ms says when, by index. A run takes the
//    organizer+game pairs due longest ago, reads that organizer's card list ONCE, and sets each note's next time: a paid game still on before its start in 30 minutes,
//    returned credits every 6 hours until a day after the start, a game that is over (or cancelled after its start, or a day past its start) never again.
//    One run keeps to FETCH_BUDGET outside calls and D1_BUDGET database calls (Workers Free plan); what does not fit is not marked and comes first next time.
//  - A reopened game never gets credits (audit 047-A H2/M1): the card is read again right before each refund call, and a 'due' row whose game is no longer cancelled is parked ('void').
//    A game seen back on AFTER its credits came back is recorded as a fault (state 'reopened_after_return', fault_ms) for the owner (GET /stats/pay-faults), never silently.
import { mnpClient, purgeOld, type Mnp } from "./pay-core";
import type { D1 } from "../../packages/bridge/src/d1";
import type { Env } from "./auth-core";
import { tables } from "./tables";
import { signAssertion, b64uEncode, type Payload } from "../../packages/bridge/src/assertion";

/** The one sentence on this path: the owner refund sentence (owner, 28 Dec 2026, "All say credits"; it replaced D-06 of 23 Dec 2026). Text only: nothing below changed. The Billing screen shows the same sentence (public/screens/billing.js, NO_REFUND). */
export const CANCEL_CREDIT_WORDS = "If a paid game is cancelled before its start, the payment comes back as Moneypenny Credits in the same currency, valid for at least 365 days from the day of cancellation; a wrong or double charge is refunded in full.";
const DAY = 86400_000;
const LEASE_MS = 60_000; // a row being worked on is not taken by a second run for a minute
const MAX_TRIES_BEFORE_SLOW = 12; // after this many failed tries the retry is once a day (never given up)
export const SWEEP_MARKER = "refund:sweep";
export const SWEEP_EVERY_MS = 10 * 60_000;

type Deps = { mnp?: Mnp; fetch?: typeof fetch };
type Out = { looked: number; returned: number; due: number; skipped: number; voided: number; faults: number; held: number };
const EID = /^[A-Za-z0-9_-]{4,40}$/;
const backoff = (tries: number) => (tries >= MAX_TRIES_BEFORE_SLOW ? DAY : Math.min(DAY, 60_000 * 2 ** Math.min(tries, 10)));

// Audit 047-B: one run must stay inside the Workers Free limits (50 outside calls, 1,000 database calls per run) and only read what it needs.
export const FETCH_BUDGET = 45; // outside calls (the games' card lists and Moneypenny) one run may make
export const D1_BUDGET = 400; // database calls one run may make (a batch is one call)
export const FAR = 9e15; // next_ms of a note that is never looked at again (its game is over, or it can never come back)
const WATCH_MS = 30 * 60_000; // a paid game not cancelled yet, before its start: looked at again in 30 minutes
const RETURNED_WATCH_MS = 6 * 3600_000; // credits came back: looked at every 6 hours until a day after its start (a reopen is a fault for the owner)
const UNLISTED_MS = 7 * DAY; // the game does not list it any more: looked at once a week
const PAIR_NOTES = 500; // notes of one organizer+game looked at in one run (one card list covers them all)
const DUE_ROWS = 2000; // due turn marks one run reads to choose its pairs (oldest first)
const SEED_ROWS = 200; // notes written by any path without a turn mark get one, oldest first, this many per run
const WAITING = new Set(["awaiting_payment", "pending_rail"]); // the only order states Moneypenny itself calls waiting (an order that failed or ran out is not open)

type Budget = { fetch: number; d1: number };
/** the database, counting every call against the run's budget */
function counted(db: D1, b: Budget): D1 {
  const wrap = (s: any): any => ({ bind: (...v: any[]) => wrap(s.bind(...v)), run: () => (b.d1--, s.run()), all: () => (b.d1--, s.all()), first: () => (b.d1--, s.first()), raw: s });
  return { prepare: (q: string) => wrap(db.prepare(q)), batch: (xs: any[]) => (b.d1--, db.batch(xs.map((x) => x.raw ?? x))) } as any;
}
/** outside calls, counted the same way */
function countedFetch(f: typeof fetch, b: Budget): typeof fetch { return ((...a: any[]) => { b.fetch--; return (f as any)(...a); }) as typeof fetch; }
function countedMnp(m: Mnp, b: Budget): Mnp { return { get: (p) => (b.fetch--, m.get(p)), post: (p, x, o) => (b.fetch--, m.post(p, x, o)) }; }

function gameOrigins(env: Env): Record<string, string> { try { return JSON.parse(env.GAME_ORIGINS); } catch { return {}; } }

async function signGames(env: Env, now: number, aud: string, sub: string): Promise<string> {
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(env.CONSOLE_SIGNING_KEY), (c) => c.charCodeAt(0)), { name: "Ed25519" }, false, ["sign"]);
  const p: Payload = { v: 1, kid: env.CONSOLE_KID || "k1", aud, sub, act: "games", jti: b64uEncode(crypto.getRandomValues(new Uint8Array(16))), iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 60 };
  return signAssertion(p, key);
}

/** The game's own cards for this person (as the console's pages see them), through the existing signed 'games' channel. null = the game did not answer (try later); "budget" = this run has no outside calls left. */
async function cardsOf(env: Env, doFetch: typeof fetch, now: number, aud: string, sub: string, b: Budget): Promise<any[] | null | "budget"> {
  const out: any[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 10; page++) {
    if (b.fetch < 1) return "budget";
    let r: Response;
    try { r = await doFetch(aud + "/api/console/games", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json" }, body: JSON.stringify({ assertion: await signGames(env, now, aud, sub), limit: 100, ...(cursor ? { cursor } : {}) }) }); }
    catch { return null; }
    if (r.status !== 200) return null;
    const j: any = await r.json().catch(() => null);
    if (!j || j.ok !== true || !Array.isArray(j.games)) return null;
    out.push(...j.games);
    cursor = typeof j.next === "string" && j.next ? j.next : null;
    if (!cursor) break;
  }
  return out;
}

/** cancelled before its start, by the game's own card. A card that says when it was cancelled must say BEFORE the start; a game that cannot cancel a paid game after its start (all six games today) may leave cancelledMs out. */
export function cancelledBeforeStart(card: any): boolean {
  if (!card || card.status !== "cancelled" || card.role !== "organizer") return false;
  if (card.cancelledMs != null) return Number.isFinite(card.cancelledMs) && Number.isFinite(card.startMs) && Number(card.cancelledMs) < Number(card.startMs);
  return true;
}
const OVER = new Set(["finished", "not_started"]); // a game that is over can never be cancelled any more
/** a day past the game's own start: nothing can come back any more, and a reopen can no longer happen */
const pastStart = (card: any, now: number) => Number.isFinite(card?.startMs) && Number(card.startMs) + DAY < now;

type Note = { order_ref: string; game: string; eid: string; email_hash: string };
type RefundRow = { state: string; tries: number; next_ms: number; hold_id: string | null } | null;
type One = { kind: "returned" | "due" | "not_paid" | "void" | "budget"; next: number };

/** Moneypenny's answer says the game is paid in full: both flags, the captured hold, the right product, and no order of it still waiting for a payment.
 *  Owner ruling 5 Dec 2026: "no refund applicable if payment not done". An earlier order that failed or ran out does not make a paid game unpaid (audit 047-B M1). */
export function paidInFull(b: any, game: string): string | null {
  if (!b || b.paid !== true || b.status !== "paid" || b.product !== game || typeof b.hold_id !== "string" || !b.hold_id) return null;
  if (b.order != null && WAITING.has(String(b.order.status))) return null;
  return b.hold_id;
}

/** Ask Moneypenny to return one game's credits. The card is read again first (a game moved to a new date in the meantime gets nothing). */
async function returnOne(env: Env, db: D1, mnp: Mnp, doFetch: typeof fetch, now: number, aud: string, row: Note, have: RefundRow, b: Budget): Promise<One> {
  let holdId: string | null = have?.hold_id ?? null;
  if (!holdId) {
    let s: { status: number; body: any } | null = null;
    try { s = await mnp.get(`/v1/game_pay/status?order_ref=${encodeURIComponent(row.eid)}`); } catch { s = null; }
    if (!s || s.status !== 200 || !s.body?.ok) {
      if (have?.state === "due") { const t = now + backoff(have.tries + 1); await db.prepare("UPDATE pay_refund SET tries=?, next_ms=? WHERE order_ref=? AND state='due'").bind(have.tries + 1, t, row.order_ref).run(); return { kind: "due", next: t }; }
      return { kind: "due", next: now }; // no row yet: the next run asks again
    }
    holdId = paidInFull(s.body, row.game);
    if (!holdId) return { kind: "not_paid", next: now };
  }
  // claim it (one run at a time): a new row, or a 'due'/'void' row whose time has come
  const claim = have
    ? await db.prepare("UPDATE pay_refund SET state='due', next_ms=?, hold_id=? WHERE order_ref=? AND state IN ('due','void') AND next_ms<=?").bind(now + LEASE_MS, holdId, row.order_ref, now).run()
    : await db.prepare("INSERT OR IGNORE INTO pay_refund(order_ref,email_hash,game,eid,hold_id,state,tries,next_ms,created_ms) VALUES(?,?,?,?,?,'due',0,?,?)").bind(row.order_ref, row.email_hash, row.game, row.eid, holdId, now + LEASE_MS, now).run();
  if (claim.meta.changes !== 1) return { kind: "due", next: now + LEASE_MS };
  const tries = Number(have?.tries ?? 0);
  const later = async (): Promise<One> => { const t = now + backoff(tries + 1); await db.prepare("UPDATE pay_refund SET tries=?, next_ms=? WHERE order_ref=? AND state='due'").bind(tries + 1, t, row.order_ref).run(); return { kind: "due", next: t }; };
  // right before the money moves: is the game STILL cancelled (not moved to a new date)? A game that does not answer now is tried again later.
  const fresh = await cardsOf(env, doFetch, now, aud, row.email_hash, b);
  if (fresh === "budget") return { kind: "budget", next: now + LEASE_MS };
  if (!fresh) return later();
  if (!cancelledBeforeStart(fresh.find((c) => c && c.eid === row.eid && c.role === "organizer"))) {
    await db.prepare("UPDATE pay_refund SET state='void', next_ms=? WHERE order_ref=? AND state='due'").bind(now, row.order_ref).run();
    return { kind: "void", next: now + WATCH_MS };
  }
  let r: { status: number; body: any } | null = null;
  try { r = await mnp.post("/v1/refund", { type: "order", hold_id: holdId }); } catch { r = null; } // the same body every time = the same idempotency key: Moneypenny repeats its first answer
  const code = String(r?.body?.error?.code ?? "");
  if (r && ((r.status === 200 && r.body?.ok !== false) || code === "nothing_to_return")) {
    const credits = r.status === 200 && Number.isSafeInteger(r.body.returned_credits) ? Number(r.body.returned_credits) : null;
    const until = r.status === 200 && Number.isSafeInteger(r.body.expires_at) ? Number(r.body.expires_at) : null; // the date Moneypenny gives the returned credit; never worked out here
    await db.prepare("UPDATE pay_refund SET state='returned', credits=COALESCE(?, credits), expires_ms=COALESCE(?, expires_ms), returned_ms=?, tries=? WHERE order_ref=? AND state='due'").bind(credits, until, now, tries + 1, row.order_ref).run();
    return { kind: "returned", next: now + RETURNED_WATCH_MS };
  }
  return later();
}

/** Notes written without a turn mark (by an older console, or before this code was live) get one, oldest first, SEED_ROWS per run: one indexed read from a kept watermark, never the whole table. */
async function seed(db: D1) {
  const wm = Number((await db.prepare("SELECT v FROM pay_mark WHERE k='seed'").first<any>())?.v ?? 0);
  const rows = (await db.prepare("SELECT order_ref, email_hash, game, eid, created_ms FROM pay_order WHERE created_ms>=? ORDER BY created_ms LIMIT " + SEED_ROWS).bind(wm).all<any>()).results;
  if (!rows.length) return;
  await db.batch(rows.map((r: any) => db.prepare("INSERT OR IGNORE INTO pay_check(order_ref,email_hash,game,eid,next_ms) VALUES(?,?,?,?,0)").bind(r.order_ref, r.email_hash, r.game, r.eid)));
  let next = Number(rows[rows.length - 1].created_ms);
  if (rows.length === SEED_ROWS && next === wm) next = wm + 1; // more than a page made in one millisecond: move on
  await db.prepare("INSERT INTO pay_mark(k,v) VALUES('seed',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(next).run();
}

/** A note is looked at now (a pay step touched it, or Moneypenny told the console it is paid). Used by pay-core when it writes a note. */
export async function watchNote(db: D1, o: { orderRef: string; emailHash: string; game: string; eid: string }, now: number) {
  await db.prepare("INSERT INTO pay_check(order_ref,email_hash,game,eid,next_ms) VALUES(?,?,?,?,?) ON CONFLICT(order_ref) DO UPDATE SET next_ms=MIN(pay_check.next_ms, excluded.next_ms)").bind(o.orderRef, o.emailHash, o.game, o.eid, now).run();
}

/**
 * Looks at the games this console took payment for and returns the credits of each one cancelled before its start; notes a game back on after its credits came back.
 * Only notes whose time has come are read (pay_check.next_ms, by index): a game that is over, or can never give anything back, is never read again (audit 047-B H1, M4).
 * `emailHash` limits it to one person (the Billing screen, every note of theirs still watched); without it the organizer+game pairs due longest ago come first, at most `max` pairs.
 * One run never makes more than FETCH_BUDGET outside calls or D1_BUDGET database calls: what does not fit is NOT marked as looked at and comes first in the next run (audit 047-B M3).
 * One organizer that fails never stops the others.
 */
export async function returnCancelled(env: Env, now: number, deps: Deps = {}, o: { emailHash?: string; max?: number; fetchBudget?: number } = {}): Promise<Out> {
  const out: Out = { looked: 0, returned: 0, due: 0, skipped: 0, voided: 0, faults: 0, held: 0 };
  if (env.PAY_VIA_MONEYPENNY !== "1") return out; // dark with the pay step
  const b: Budget = { fetch: Math.min(FETCH_BUDGET, o.fetchBudget ?? FETCH_BUDGET), d1: D1_BUDGET };
  const doFetch = countedFetch(deps.fetch ?? fetch, b), mnp = deps.mnp ? countedMnp(deps.mnp, b) : mnpClient(env, doFetch), db = counted(tables(env), b), origins = gameOrigins(env);
  const max = Math.max(1, Math.min(200, o.max ?? 50));
  if (!o.emailHash) await seed(db);
  const pairs = o.emailHash
    ? (await db.prepare("SELECT email_hash, game, MIN(next_ms) AS m FROM pay_check WHERE email_hash=? AND next_ms<? GROUP BY game ORDER BY m LIMIT ?").bind(o.emailHash, FAR, max).all<any>()).results
    : (await db.prepare("SELECT email_hash, game, MIN(next_ms) AS m FROM (SELECT email_hash, game, next_ms FROM pay_check WHERE next_ms<=? ORDER BY next_ms LIMIT " + DUE_ROWS + ") GROUP BY email_hash, game ORDER BY m LIMIT ?").bind(now, max).all<any>()).results; // only due rows, by the next_ms index, at most DUE_ROWS
  for (const pr of pairs) {
    if (b.d1 < 30 || b.fetch < 1) { out.held++; continue; } // no room left in this run: the pair keeps its turn
    try { if ((await onePair(env, db, mnp, doFetch, now, origins[pr.game], pr, o.emailHash ? FAR : now, b, out)) === "stop") break; }
    catch { try { await db.prepare("UPDATE pay_check SET next_ms=? WHERE email_hash=? AND game=? AND next_ms<=?").bind(now + WATCH_MS, pr.email_hash, pr.game, now).run(); } catch { /* the next run */ } out.skipped++; } // this organizer failed: the others go on
  }
  return out;
}

async function onePair(env: Env, db: D1, mnp: Mnp, doFetch: typeof fetch, now: number, aud: string | undefined, pr: any, upTo: number, b: Budget, out: Out): Promise<"ok" | "stop"> {
  const notes = (await db.prepare("SELECT order_ref, eid FROM pay_check WHERE email_hash=? AND game=? AND next_ms" + (upTo === FAR ? "<" : "<=") + "? ORDER BY next_ms LIMIT " + PAIR_NOTES).bind(pr.email_hash, pr.game, upTo).all<any>()).results;
  if (!notes.length) return "ok";
  const stamps: Array<[string, number]> = [];
  const stamp = async () => { for (let i = 0; i < stamps.length; i += 100) await db.batch(stamps.slice(i, i + 100).map(([ref, next]) => db.prepare("UPDATE pay_check SET next_ms=?, checked_ms=? WHERE order_ref=?").bind(next, now, ref))); };
  if (!aud) { for (const n of notes) { out.looked++; out.skipped++; stamps.push([n.order_ref, now + DAY]); } await stamp(); return "ok"; }
  const list = await cardsOf(env, doFetch, now, aud, pr.email_hash, b); // ONE call for all of this organizer's notes of this game
  if (list === "budget") { out.held += notes.length; return "stop"; } // not looked at: not marked
  if (!list) { for (const n of notes) { out.looked++; out.skipped++; stamps.push([n.order_ref, now + WATCH_MS]); } await stamp(); return "ok"; } // the game did not answer: in 30 minutes
  const have = new Map<string, any>();
  for (let i = 0; i < notes.length; i += 90) {
    const part = notes.slice(i, i + 90);
    for (const r of (await db.prepare("SELECT order_ref, state, tries, next_ms, hold_id FROM pay_refund WHERE order_ref IN (" + part.map(() => "?").join(",") + ")").bind(...part.map((n: any) => n.order_ref)).all<any>()).results) have.set(r.order_ref, r);
  }
  let stop = false;
  for (const n of notes) {
    const row: Note = { order_ref: n.order_ref, game: pr.game, eid: n.eid, email_hash: pr.email_hash };
    const h = have.get(row.order_ref) ?? null;
    const card = EID.test(row.eid) ? list.find((c) => c && c.eid === row.eid && c.role === "organizer") : undefined;
    let next: number;
    if (!EID.test(row.eid)) { out.skipped++; next = FAR; }
    else if (!card) { out.skipped++; next = h?.state === "due" ? now + WATCH_MS : now + UNLISTED_MS; } // the game does not list it (now)
    else if (h?.state === "returned" || h?.state === "reopened_after_return") {
      if (h.state === "returned" && card.status !== "cancelled") { // the credits came back, and the game is on again: a fault for the owner
        await db.prepare("UPDATE pay_refund SET state='reopened_after_return', fault_ms=? WHERE order_ref=? AND state='returned'").bind(now, row.order_ref).run();
        out.faults++;
      }
      next = h.state === "returned" && card.status === "cancelled" && !pastStart(card, now) ? now + RETURNED_WATCH_MS : FAR;
    } else if (!cancelledBeforeStart(card)) {
      if (h?.state === "due") { await db.prepare("UPDATE pay_refund SET state='void' WHERE order_ref=? AND state='due'").bind(row.order_ref).run(); out.voided++; }
      else out.skipped++;
      next = OVER.has(card.status) || card.status === "cancelled" || pastStart(card, now) ? FAR : now + WATCH_MS; // over, or cancelled after its start: never anything; still on before its start: watched
    } else if (h && h.state === "due" && h.next_ms > now) { out.due++; next = h.next_ms; } // waiting for its next try
    else {
      if (b.fetch < 12 || b.d1 < 12) { out.held++; stop = true; break; } // no room for a refund in this run: not marked, first in the next run
      const r = await returnOne(env, db, mnp, doFetch, now, aud, row, h, b);
      if (r.kind === "budget") { out.held++; stop = true; break; }
      if (r.kind === "returned") out.returned++; else if (r.kind === "due") out.due++; else if (r.kind === "void") out.voided++; else out.skipped++;
      next = r.kind === "not_paid" ? (pastStart(card, now) ? FAR : now + DAY) : r.kind === "returned" && pastStart(card, now) ? FAR : r.next;
    }
    out.looked++;
    stamps.push([row.order_ref, next]);
  }
  await stamp();
  return stop ? "stop" : "ok";
}

/** The same work done by the console's own pages when the cron Worker is not deployed: at most once every 10 minutes (one atomic claim in the rate table, like lazyPurge). */
export async function lazyReturnCancelled(env: Env, now: number, deps: Deps = {}) {
  if (env.PAY_VIA_MONEYPENNY !== "1") return null;
  const claim = await tables(env).prepare("INSERT INTO rate(k,n,win_start_ms) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1, win_start_ms=excluded.win_start_ms WHERE rate.win_start_ms<=?").bind(SWEEP_MARKER, now + SWEEP_EVERY_MS, now).run();
  if (claim.meta.changes !== 1) return null;
  const doFetch = deps.fetch ?? fetch, mnp = deps.mnp ?? mnpClient(env, doFetch);
  const purged = await purgeOld(env, now, { mnp }, 3).catch(() => 0); // never-paid notes past 90 days that Moneypenny says are not paid (3 outside calls at most)
  return { ...(await returnCancelled(env, now, { mnp, fetch: doFetch }, { max: 20, fetchBudget: 27 })), purged }; // a page has its own calls to make: 3 + 27 here
}

/** The faults for the owner: games seen back on after their credits came back (GET /stats/pay-faults). No e-mail. */
export async function payFaults(env: Env) {
  return (await tables(env).prepare("SELECT game, eid, credits, returned_ms, fault_ms FROM pay_refund WHERE state='reopened_after_return' ORDER BY fault_ms DESC LIMIT 500").all<any>()).results
    .map((r) => ({ game: String(r.game), eid: String(r.eid), credits: r.credits == null ? null : Number(r.credits), returnedMs: Number(r.returned_ms), faultMs: Number(r.fault_ms) }));
}

/** What the Billing screen shows under "Your credit" for Moneypenny: the games whose payment came back (each with its own valid-until date when Moneypenny gave one;
 *  a game seen back on afterwards is not counted), and the Moneypenny Credits now on the account (every figure from Moneypenny; no account-wide date, audit 047-B M2). */
export async function creditView(env: Env, mnp: Mnp, emailHash: string, email: string) {
  const back = (await tables(env).prepare("SELECT game, eid, credits, returned_ms, expires_ms FROM pay_refund WHERE email_hash=? AND state='returned' ORDER BY returned_ms DESC LIMIT 50").bind(emailHash).all<any>()).results
    .map((r) => ({ game: String(r.game), eid: String(r.eid), credits: r.credits == null ? null : Number(r.credits), returnedMs: Number(r.returned_ms), validUntilMs: r.expires_ms == null ? null : Number(r.expires_ms) }));
  let credit: { credits: number; usd: string; inrMinor: number; byCurrency?: Record<string, number> } | null = null;
  try {
    const b = await mnp.get(`/v1/balance?email=${encodeURIComponent(email)}`);
    const n = Number(b.body?.balance);
    if (b.status === 200 && Number.isSafeInteger(n) && n > 0) {
      const q = await mnp.get(`/v1/quote?credits=${n}`);
      const bc = b.body?.by_currency; // 0.4.14: credits per currency as Moneypenny holds them (INR, USD, none), so the screen can print a US$ credit as US$ only
      const byCurrency = bc && typeof bc === "object" ? Object.fromEntries(Object.entries(bc).filter(([k, v]) => /^(INR|USD|none)$/.test(k) && Number.isSafeInteger(v) && (v as number) > 0).map(([k, v]) => [k, Number(v)])) : null;
      if (q.status === 200) credit = { credits: n, usd: String(q.body.usd), inrMinor: Number(q.body.inr_minor), ...(byCurrency && Object.keys(byCurrency).length ? { byCurrency } : {}) }; // no date here: the account's soonest date is not the date of a returned credit (audit 047-B M2)
    }
  } catch { /* Moneypenny did not answer: the list still shows, the amount next time */ }
  return { returned: back, credit, words: CANCEL_CREDIT_WORDS };
}
