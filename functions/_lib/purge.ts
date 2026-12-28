// The 365-day rule for the console's own data, plus the signed "forget this e-mail" call to every game.
// A login e-mail is deleted at midnight IST at the END of day 365, counted from the last sign-in (day 0 = the day of the last sign-in).
// Invoices and legal records live in the games and are not touched by this.
import { signAssertion, b64uEncode, type Payload } from "../../packages/bridge/src/assertion";
import type { Env } from "./auth-core";
import { tables } from "./tables";
import { dropUnconfirmed, forgetConsent } from "./consent-record";

export const DAY_MS = 86400_000;
const IST_MS = 19_800_000;
export const RETENTION_DAYS = 365;
export const GRACE_MS = 7 * DAY_MS; // a game that cannot be reached is retried for a week, then the console deletes anyway (each game also has its own safety-net tick)

/** start (UTC ms) of the IST calendar day that contains ms */
export const istDayStart = (ms: number) => Math.floor((ms + IST_MS) / DAY_MS) * DAY_MS - IST_MS;
/** the moment (UTC ms) an e-mail last seen at lastSeenMs must be gone: 00:00 IST on the day after day 365 */
export const deleteAtMs = (lastSeenMs: number) => istDayStart(lastSeenMs) + (RETENTION_DAYS + 1) * DAY_MS;

export async function purgeExpired(env: Env, now: number, doFetch: typeof fetch = fetch, opts: { maxEmails?: number; maxCalls?: number } = {}) {
  try { await tables(env).prepare("DELETE FROM report_watch WHERE created_ms<=?").bind(now - 96 * 3600_000).run(); } catch { /* table not there yet */ }
  try { await tables(env).prepare("DELETE FROM report_hold WHERE first_fail_ms<=?").bind(now - 96 * 3600_000).run(); } catch { /* the hold table is made the first time a report needs it */ }
  const out = { codes: 0, sessions: 0, rates: 0, emails: 0, deferred: 0, gameCalls: 0, gameFailures: 0 };
  out.codes = (await tables(env).prepare("DELETE FROM login_code WHERE expires_ms<?").bind(now - DAY_MS).run()).meta.changes;
  out.sessions = (await tables(env).prepare("DELETE FROM session WHERE expires_ms<?").bind(now).run()).meta.changes;
  out.rates = (await tables(env).prepare("DELETE FROM rate WHERE win_start_ms<?").bind(now - 2 * 3600_000).run()).meta.changes;
  // D-24 sign-in record: a showing that never led to a sign-in is not kept past a day
  await dropUnconfirmed(env, now, DAY_MS);
  // e-mails whose time has come: last_seen + 366 IST days (midnight) is not after now
  // One run may make only so many calls out (the host stops a run that makes too many): each removed e-mail asks every game once,
  // so maxCalls limits how many e-mails this run takes. The rest are taken on the next run.
  let origins: Record<string, string> = {};
  try { origins = JSON.parse(env.GAME_ORIGINS); } catch { /* no games configured */ }
  const byCalls = opts.maxCalls ? Math.max(1, Math.floor(opts.maxCalls / Math.max(1, Object.keys(origins).length))) : 500;
  // anything due was last seen more than 365 days ago (the exact IST-midnight rule is checked per row)
  const rows = (await tables(env).prepare("SELECT email_hash, last_seen_ms FROM console_email WHERE last_seen_ms<=? ORDER BY last_seen_ms LIMIT ?").bind(now - RETENTION_DAYS * DAY_MS, Math.max(1, Math.min(500, byCalls, opts.maxEmails ?? 500))).all<{ email_hash: string; last_seen_ms: number }>()).results;
  const due = rows.filter((r) => now >= deleteAtMs(r.last_seen_ms));
  if (!due.length) return out;
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(env.CONSOLE_SIGNING_KEY), (c) => c.charCodeAt(0)), { name: "Ed25519" }, false, ["sign"]);
  for (const r of due) {
    let allOk = true;
    for (const aud of Object.values(origins)) {
      const p: Payload = { v: 1, kid: env.CONSOLE_KID || "k1", aud, sub: r.email_hash, act: "purge", jti: b64uEncode(crypto.getRandomValues(new Uint8Array(16))), iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 60 };
      out.gameCalls++;
      try {
        const res = await doFetch(aud + "/api/console/purge-email", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json" }, body: JSON.stringify({ assertion: await signAssertion(p, key) }) });
        if (!(res.ok || res.status === 404)) { allOk = false; out.gameFailures++; } // 404 = that game's bridge is dark: nothing to forget there
      } catch { allOk = false; out.gameFailures++; }
    }
    if (!allOk && now < deleteAtMs(r.last_seen_ms) + GRACE_MS) { out.deferred++; continue; }
    const gone = await tables(env).prepare("DELETE FROM console_email WHERE email_hash=? AND last_seen_ms=?").bind(r.email_hash, r.last_seen_ms).run();
    if (gone.meta.changes !== 1) continue; // the person signed in again while the games were being asked: keep them
    await tables(env).prepare("DELETE FROM session WHERE email_hash=?").bind(r.email_hash).run();
    await tables(env).prepare("DELETE FROM login_code WHERE email_hash=?").bind(r.email_hash).run();
    // the sign-in record (D-24) goes with the e-mail
    await forgetConsent(env, r.email_hash);
    out.emails++;
  }
  return out;
}

/** The same clean-up, done by the console's own pages when the daily Worker cannot run: at most ONCE a day (whoever opens the console first after the day is up does it, in the background).
    The claim is one atomic write: a marker row in the rate table whose time lies a day AHEAD, so the clean-up itself (which only removes OLD rate rows) never removes it.
    A small number of e-mails per run keeps it quick; a bigger backlog is finished on the following days. Returns null when today's clean-up was already claimed. */
export const LAZY_MARKER = "purge:daily";
export async function lazyPurge(env: Env, now: number, doFetch: typeof fetch = fetch) {
  const claim = await tables(env).prepare("INSERT INTO rate(k,n,win_start_ms) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1, win_start_ms=excluded.win_start_ms WHERE rate.win_start_ms<=?").bind(LAZY_MARKER, now + DAY_MS, now).run();
  if (claim.meta.changes !== 1) return null;
  return purgeExpired(env, now, doFetch, { maxEmails: 20, maxCalls: 36 });
}
