// A paid game cancelled BEFORE it starts: its payment comes back as Moneypenny games credit (owner ruling of 5 Dec 2026).
// The chain is always: any website or product -> this console -> Moneypenny -> IT Services by Rajat Agarwal -> Razorpay. A refund never goes back down that chain as money:
// the console asks Moneypenny to return the game's credits (POST /v1/refund, type 'order', the hold Moneypenny captured for the game). Moneypenny puts them back on the
// payer's account with the expiry they were bought with (bought credits: 365 days, ending at the end of the 365th day).
// Rules this file keeps:
//  - Game-agnostic: the console reads the game's OWN answer to /api/console/games (the signed 'games' channel every game already has) and only acts on status 'cancelled'.
//  - Only a game this console took payment for (a pay_order note) AND that Moneypenny says is paid (with its hold id). A free game, an unpaid game, a game that is playing,
//    finished or closed (not_started) never gets anything. A game that reports when it was cancelled (cancelledMs) and was cancelled at or after its start gets nothing.
//  - Exactly once: one pay_refund row per game (state 'returned' is final); Moneypenny's own idempotency key (the same request body = the same key) and its
//    'nothing_to_return' answer mean a repeated call can never return the credits twice.
//  - Never lost: Moneypenny down or unclear -> the row stays 'due' and is tried again later (cron every 30 minutes, the console's own pages, the Billing screen).
import { mnpClient, type Mnp } from "./pay-core";
import type { Env } from "./auth-core";
import { tables } from "./tables";
import { signAssertion, b64uEncode, type Payload } from "../../packages/bridge/src/assertion";

/** The one sentence on this path, the owner's own words (5 Dec 2026). The Billing screen shows the same sentence (public/screens/billing.js, NO_REFUND). */
export const CANCEL_CREDIT_WORDS = "If you cancel a paid game before it starts, your payment comes back as Moneypenny games credit, valid for 365 days. Unused credit ends at the end of the 365th day.";
const DAY = 86400_000;
const LEASE_MS = 60_000; // a row being worked on is not taken by a second run for a minute
const MAX_TRIES_BEFORE_SLOW = 12; // after this many failed tries the retry is once a day (never given up)
export const SWEEP_MARKER = "refund:sweep";
export const SWEEP_EVERY_MS = 10 * 60_000;

type Deps = { mnp?: Mnp; fetch?: typeof fetch };
type Out = { looked: number; returned: number; due: number; skipped: number };
const EID = /^[A-Za-z0-9_-]{4,40}$/;
const backoff = (tries: number) => (tries >= MAX_TRIES_BEFORE_SLOW ? DAY : Math.min(DAY, 60_000 * 2 ** Math.min(tries, 10)));

function gameOrigins(env: Env): Record<string, string> { try { return JSON.parse(env.GAME_ORIGINS); } catch { return {}; } }

async function signGames(env: Env, now: number, aud: string, sub: string): Promise<string> {
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(env.CONSOLE_SIGNING_KEY), (c) => c.charCodeAt(0)), { name: "Ed25519" }, false, ["sign"]);
  const p: Payload = { v: 1, kid: env.CONSOLE_KID || "k1", aud, sub, act: "games", jti: b64uEncode(crypto.getRandomValues(new Uint8Array(16))), iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 60 };
  return signAssertion(p, key);
}

/** The game's own cards for this person (as the console's pages see them), through the existing signed 'games' channel. null = the game did not answer (try later). */
async function cardsOf(env: Env, doFetch: typeof fetch, now: number, aud: string, sub: string): Promise<any[] | null> {
  const out: any[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 10; page++) {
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

/** cancelled before its start, by the game's own card. A card that says when it was cancelled must say BEFORE the start; a game that cannot cancel a paid game after its start (Housie's rule) may leave cancelledMs out. */
export function cancelledBeforeStart(card: any): boolean {
  if (!card || card.status !== "cancelled" || card.role !== "organizer") return false;
  if (card.cancelledMs != null) return Number.isFinite(card.cancelledMs) && Number.isFinite(card.startMs) && Number(card.cancelledMs) < Number(card.startMs);
  return true;
}

/** Ask Moneypenny to return one game's credits. Returns 'returned', 'due' (try again later) or 'not_paid'. */
async function returnOne(env: Env, mnp: Mnp, now: number, row: { order_ref: string; game: string; eid: string; email_hash: string }): Promise<"returned" | "due" | "not_paid"> {
  const db = tables(env);
  const have = await db.prepare("SELECT state, tries, next_ms, hold_id FROM pay_refund WHERE order_ref=?").bind(row.order_ref).first<any>();
  if (have?.state === "returned") return "returned";
  if (have && have.next_ms > now) return "due"; // waiting for its next try, or another run holds it
  let holdId: string | null = have?.hold_id ?? null;
  if (!holdId) {
    let s: { status: number; body: any };
    try { s = await mnp.get(`/v1/game_pay/status?order_ref=${encodeURIComponent(row.eid)}`); } catch { return have ? (await later(env, now, row.order_ref, have.tries), "due") : "due"; }
    if (s.status !== 200 || !s.body?.ok) return have ? (await later(env, now, row.order_ref, have.tries), "due") : "due";
    const b = s.body;
    if (!(b.paid === true || b.status === "paid") || b.product !== row.game || typeof b.hold_id !== "string" || !b.hold_id) return "not_paid"; // nothing was paid through Moneypenny: nothing to return (looked at again next time while the note lives)
    holdId = b.hold_id;
  }
  // claim it (one run at a time): insert the row, or take it when its time has come
  const claim = have
    ? await db.prepare("UPDATE pay_refund SET next_ms=?, hold_id=? WHERE order_ref=? AND state='due' AND next_ms<=?").bind(now + LEASE_MS, holdId, row.order_ref, now).run()
    : await db.prepare("INSERT OR IGNORE INTO pay_refund(order_ref,email_hash,game,eid,hold_id,state,tries,next_ms,created_ms) VALUES(?,?,?,?,?,'due',0,?,?)").bind(row.order_ref, row.email_hash, row.game, row.eid, holdId, now + LEASE_MS, now).run();
  if (claim.meta.changes !== 1) return "due";
  const tries = Number(have?.tries ?? 0);
  let r: { status: number; body: any } | null = null;
  try { r = await mnp.post("/v1/refund", { type: "order", hold_id: holdId }); } catch { r = null; } // the same body every time = the same idempotency key: Moneypenny repeats its first answer
  const code = String(r?.body?.error?.code ?? "");
  if (r && ((r.status === 200 && r.body?.ok !== false) || code === "nothing_to_return")) {
    const credits = r.status === 200 && Number.isSafeInteger(r.body.returned_credits) ? Number(r.body.returned_credits) : null;
    await db.prepare("UPDATE pay_refund SET state='returned', credits=COALESCE(?, credits), returned_ms=?, tries=? WHERE order_ref=? AND state='due'").bind(credits, now, tries + 1, row.order_ref).run();
    return "returned";
  }
  await later(env, now, row.order_ref, tries);
  return "due";
}
async function later(env: Env, now: number, ref: string, tries: number) {
  await tables(env).prepare("UPDATE pay_refund SET tries=?, next_ms=? WHERE order_ref=? AND state='due'").bind(tries + 1, now + backoff(tries + 1), ref).run();
}

/**
 * Looks at the games this console took payment for and returns the credits of each one cancelled before its start.
 * `emailHash` limits it to one person (the Billing screen); without it every open note is looked at (cron, the console's pages), at most `max` games per run.
 */
export async function returnCancelled(env: Env, now: number, deps: Deps = {}, o: { emailHash?: string; max?: number } = {}): Promise<Out> {
  const out: Out = { looked: 0, returned: 0, due: 0, skipped: 0 };
  if (env.PAY_VIA_MONEYPENNY !== "1") return out; // dark with the pay step
  const doFetch = deps.fetch ?? fetch, mnp = deps.mnp ?? mnpClient(env, doFetch), db = tables(env), origins = gameOrigins(env);
  const max = Math.max(1, Math.min(200, o.max ?? 50));
  const rows = (await db.prepare(
    "SELECT p.order_ref, p.email_hash, p.game, p.eid FROM pay_order p LEFT JOIN pay_refund r ON r.order_ref=p.order_ref WHERE (r.state IS NULL OR (r.state='due' AND r.next_ms<=?))" + (o.emailHash ? " AND p.email_hash=?" : "") + " ORDER BY COALESCE(r.next_ms, 0), p.created_ms LIMIT ?",
  ).bind(...(o.emailHash ? [now, o.emailHash, max] : [now, max])).all<any>()).results;
  const cards = new Map<string, any[] | null>(); // one call per person and game
  for (const row of rows) {
    out.looked++;
    const aud = origins[row.game];
    if (!aud || !EID.test(row.eid)) { out.skipped++; continue; }
    const k = row.email_hash + "|" + row.game;
    if (!cards.has(k)) cards.set(k, await cardsOf(env, doFetch, now, aud, row.email_hash));
    const list = cards.get(k);
    if (!list) { out.skipped++; continue; } // the game did not answer: next time
    const card = list.find((c) => c && c.eid === row.eid && c.role === "organizer");
    const was = await db.prepare("SELECT state FROM pay_refund WHERE order_ref=?").bind(row.order_ref).first<any>();
    if (!was && !cancelledBeforeStart(card)) { out.skipped++; continue; } // not cancelled (or cancelled after its start): nothing to return. A row already 'due' was checked when it was made.
    const r = await returnOne(env, mnp, now, row);
    if (r === "returned") out.returned++; else if (r === "due") out.due++; else out.skipped++;
  }
  return out;
}

/** The same work done by the console's own pages when the cron Worker is not deployed: at most once every 10 minutes (one atomic claim in the rate table, like lazyPurge). */
export async function lazyReturnCancelled(env: Env, now: number, deps: Deps = {}) {
  if (env.PAY_VIA_MONEYPENNY !== "1") return null;
  const claim = await tables(env).prepare("INSERT INTO rate(k,n,win_start_ms) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1, win_start_ms=excluded.win_start_ms WHERE rate.win_start_ms<=?").bind(SWEEP_MARKER, now + SWEEP_EVERY_MS, now).run();
  if (claim.meta.changes !== 1) return null;
  return returnCancelled(env, now, deps, { max: 20 });
}

/** What the Billing screen shows under "Your credit" for Moneypenny: the games whose payment came back, and the Moneypenny games credit now on the account (every figure from Moneypenny). */
export async function creditView(env: Env, mnp: Mnp, emailHash: string, email: string) {
  const back = (await tables(env).prepare("SELECT game, eid, credits, returned_ms FROM pay_refund WHERE email_hash=? AND state='returned' ORDER BY returned_ms DESC LIMIT 50").bind(emailHash).all<any>()).results
    .map((r) => ({ game: String(r.game), eid: String(r.eid), credits: r.credits == null ? null : Number(r.credits), returnedMs: Number(r.returned_ms) }));
  let credit: { credits: number; usd: string; inrMinor: number; expiresMs: number | null } | null = null;
  try {
    const b = await mnp.get(`/v1/balance?email=${encodeURIComponent(email)}`);
    const n = Number(b.body?.balance);
    if (b.status === 200 && Number.isSafeInteger(n) && n > 0) {
      const q = await mnp.get(`/v1/quote?credits=${n}`);
      if (q.status === 200) credit = { credits: n, usd: String(q.body.usd), inrMinor: Number(q.body.inr_minor), expiresMs: Number.isFinite(b.body.next_expiry) ? Number(b.body.next_expiry) : null };
    }
  } catch { /* Moneypenny did not answer: the list still shows, the amount next time */ }
  return { returned: back, credit, words: CANCEL_CREDIT_WORDS };
}
