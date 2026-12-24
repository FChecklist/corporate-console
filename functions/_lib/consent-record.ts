/*
 * CORP_TAMBOLA / console 0.5.5 / WO-09 / 24 Dec 2026.
 * Purpose: proof without boxes (owner decision D-24, answer A; points REG-S1327, REG-S0477, P1-G9).
 * There is no tick box on the sign-in screen. Instead, when a person presses "Get your code" under the
 * one approved sign-in sentence, the server keeps a small record: WHICH version of that sentence was shown,
 * the sha256 of the exact text, and WHEN. The record is completed when the sign-in finishes.
 * No extra personal data: the only key is the e-mail hash the console already keeps (no IP, no device, no name).
 * The record is deleted together with the sign-in e-mail (the 365-day rule, or "Close my account").
 */
import type { D1 } from "../../packages/bridge/src/d1";
import { tables } from "./tables";

/**
 * Every version of the sign-in sentence the console has shown, by its version id.
 * The text must be EXACTLY what public/screens/signin.js renders in #si-terms (a test hashes the rendered line).
 * A new wording gets a NEW id here; old ids stay so records made with them can still be read back.
 */
export const SIGNIN_TEXTS: Readonly<Record<string, string>> = Object.freeze({
  "signin-2026-11-01": "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules.",
});

/** the version id the current sign-in page shows (the same id is in public/screens/signin.js) */
export const SIGNIN_CURRENT = "signin-2026-11-01";

/** the record table; the code makes it on first use (as report_hold and funnel_hit), migrations/0006_consent_record.sql makes the same table */
export const CONSENT_TABLE_SQL = "CREATE TABLE IF NOT EXISTS consent_record (email_hash TEXT NOT NULL, kind TEXT NOT NULL, doc_version TEXT NOT NULL, text_sha256 TEXT NOT NULL, shown_ms INTEGER NOT NULL, first_ms INTEGER, last_ms INTEGER, PRIMARY KEY (email_hash, kind, doc_version, text_sha256))";

const enc = new TextEncoder();
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

/** sha256 of a text, as 64 lower-case hex characters */
export const textSha256 = async (s: string) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));

export type Shown = { v: string; sha256: string };

/**
 * Reads what the page says it showed: { v, sha256 } in the request body.
 * Returns the version and hash to record, or null when the request names a text the server does not know
 * (an unknown version, or a hash that is not the hash of that version's text): such a request is refused.
 * A request without "shown" comes from the same deployed page as this server, so it is recorded with the current version.
 */
export async function shownOf(raw: unknown): Promise<Shown | null> {
  if (raw === undefined || raw === null) return { v: SIGNIN_CURRENT, sha256: await textSha256(SIGNIN_TEXTS[SIGNIN_CURRENT]) };
  if (typeof raw !== "object") return null;
  const v = (raw as any).v, sha = (raw as any).sha256;
  if (typeof v !== "string" || !Object.prototype.hasOwnProperty.call(SIGNIN_TEXTS, v)) return null;
  const want = await textSha256(SIGNIN_TEXTS[v]);
  // the page may leave the hash out (a browser without crypto.subtle); if it sends one, it must be the hash of that version's text
  if (sha !== undefined && sha !== want) return null;
  return { v, sha256: want };
}

async function ensure(db: D1) {
  await db.prepare(CONSENT_TABLE_SQL).run();
}

/** "Get your code" was pressed under this text: remember the version, the hash and the time (only these, keyed by the e-mail hash) */
export async function noteShown(env: { DB: D1; TABLE_PREFIX?: string }, emailHash: string, shown: Shown, now: number) {
  const db = tables(env);
  await ensure(db);
  await db.prepare("INSERT INTO consent_record(email_hash,kind,doc_version,text_sha256,shown_ms) VALUES(?,?,?,?,?) ON CONFLICT(email_hash,kind,doc_version,text_sha256) DO UPDATE SET shown_ms=excluded.shown_ms").bind(emailHash, "signin", shown.v, shown.sha256, now).run();
}

/**
 * The sign-in finished (code or link): the text shown for THIS code is now confirmed with the time of the sign-in.
 * Only a text shown within the life of a code counts (a code works for codeTtlMs), so an old showing is never confirmed by a later sign-in.
 */
export async function confirmSignIn(env: { DB: D1; TABLE_PREFIX?: string }, emailHash: string, now: number, codeTtlMs: number) {
  const db = tables(env);
  await ensure(db);
  await db.prepare("UPDATE consent_record SET first_ms=COALESCE(first_ms,?), last_ms=? WHERE email_hash=? AND kind=? AND shown_ms>=?").bind(now, now, emailHash, "signin", now - codeTtlMs).run();
}

/** forget every record of one e-mail (it goes with the e-mail itself) */
export async function forgetConsent(env: { DB: D1; TABLE_PREFIX?: string }, emailHash: string) {
  try {
    await tables(env).prepare("DELETE FROM consent_record WHERE email_hash=?").bind(emailHash).run();
  } catch {
    // the table is made on first use: before any sign-in there is nothing to forget
  }
}

/** a showing that never led to a sign-in (a typo, or a code nobody used) is not kept past a day */
export async function dropUnconfirmed(env: { DB: D1; TABLE_PREFIX?: string }, now: number, dayMs: number) {
  try {
    await tables(env).prepare("DELETE FROM consent_record WHERE last_ms IS NULL AND shown_ms<?").bind(now - dayMs).run();
  } catch {
    // the table is made on first use
  }
}
