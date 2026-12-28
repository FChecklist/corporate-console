// CON-CRON-1 (6 Dec 2026): the scheduled sweep, called by the tiny cron Worker apps/cron (Cloudflare cron triggers).
// Design (b): the console is a Pages project (Pages has no cron), so a separate Worker drives it. That Worker holds NO console secret
// (no CONSOLE_SIGNING_KEY, SESSION_PEPPER, MNP_KEY/MNP_SECRET, no database): it only POSTs here with ONE narrow shared token, CRON_SWEEP_TOKEN,
// set in BOTH projects with `wrangler secret put` (never in the repo). The token opens this one route and nothing else.
// Rules this file keeps:
//  - POST only; no token configured (or one shorter than 32 characters) -> 503, the route stays shut; a wrong or missing token -> 401.
//  - The token is compared in constant time (SHA-256 of both sides, then a byte-wise OR of the differences: no early exit, no length leak).
//  - Rate-limited: at most SWEEPS_PER_HOUR accepted calls an hour (the cron runs every 30 minutes; a little room for a manual re-run).
//  - Idempotent: it only calls returnCancelled (exactly once per game: pay_refund 'returned' is final, Moneypenny's own idempotency key)
//    and the daily purges; running it twice never returns credits twice, and a game that is on again is never given credits (cancel-credit.ts).
import { bump, type Env } from "./auth-core";
import { purgeExpired } from "./purge";
import { returnCancelled } from "./cancel-credit";
import { purgeOld, mnpClient, type Mnp } from "./pay-core";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const fail = (status: number, error: string, message: string) => json(status, { ok: false, error, message });

export const SWEEP_PATH = "/cron/sweep";
export const SWEEPS_PER_HOUR = 6;
export const MIN_TOKEN_LEN = 32;
export type CronEnv = Env & { CRON_SWEEP_TOKEN?: string };

/** constant-time equality of two strings: both are hashed first, so the time does not depend on where or whether they differ, nor on their lengths */
export async function sameToken(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const p = new Uint8Array(x), q = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < p.length; i++) d |= p[i] ^ q[i];
  return d === 0;
}

export async function handleCronSweep(req: Request, env: CronEnv, now: number, deps: { mnp?: Mnp; fetch?: typeof fetch } = {}): Promise<Response> {
  if (new URL(req.url).pathname !== SWEEP_PATH) return fail(404, "not_found", "No such page.");
  if (req.method !== "POST") return fail(405, "method", "Not allowed.");
  const want = env.CRON_SWEEP_TOKEN || "";
  if (want.length < MIN_TOKEN_LEN) return fail(503, "off", "Not set up.");
  const auth = req.headers.get("authorization") || "";
  const got = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!(await sameToken(got, want))) return fail(401, "auth", "Not allowed.");
  if (!(await bump(env, "cron:sweep", SWEEPS_PER_HOUR, now)).ok) return fail(429, "slow", "Too many runs this hour.");
  let daily = false;
  try { daily = (await req.json() as any)?.daily === true; } catch { /* no body: the 30-minute sweep */ }
  let purge: unknown = null, unpaidNotes = 0;
  if (daily) {
    try { purge = await purgeExpired(env, now, deps.fetch ?? fetch, { maxCalls: 12 }); } catch { /* tried again tomorrow */ }
    if (env.PAY_VIA_MONEYPENNY === "1") unpaidNotes = await purgeOld(env, now, { mnp: deps.mnp ?? mnpClient(env) }, 5).catch(() => 0);
  }
  const cancelCredit = await returnCancelled(env, now, deps, { max: 100, fetchBudget: daily ? 30 : 45 });
  if (cancelCredit.faults > 0) console.error(JSON.stringify({ payFault: "a game is on again after its credits came back", count: cancelCredit.faults, see: "/stats/pay-faults" }));
  return json(200, { ok: true, daily, purge, unpaidNotes, cancelCredit }); // counts only, no e-mail addresses
}
