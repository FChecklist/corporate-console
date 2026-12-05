// Cron Worker for the console (Cloudflare cron triggers). CON-CRON-1 (6 Dec 2026), design (b):
// the console is a Pages project (no cron there), so this tiny Worker only knocks on the console's door. It holds NO console secret and NO database:
// its one secret is CRON_SWEEP_TOKEN (the same value is set on the Pages project; both with `wrangler secret put`, never in the repo).
//  - "30 18 * * *" (00:00 IST): POST /cron/sweep {"daily":true}: the daily clean-up (old codes, sessions, rate counters, e-mails past day 365, never-paid notes) and the credits-back sweep.
//  - "*/30 * * * *": POST /cron/sweep: a paid game cancelled before its start gets its payment back as Moneypenny Credits (functions/_lib/cancel-credit.ts via functions/_lib/cron-core.ts).
// The console does the work with its own settings; a failed call is simply tried again at the next run (the sweep is idempotent).
export const DAILY_CRON = "30 18 * * *";
export type CronWorkerEnv = { CONSOLE_ORIGIN: string; CRON_SWEEP_TOKEN?: string };

export async function runSweep(cron: string | undefined, env: CronWorkerEnv, doFetch: typeof fetch = fetch) {
  if (!env.CRON_SWEEP_TOKEN) { console.error(JSON.stringify({ cron: "CRON_SWEEP_TOKEN is not set" })); return null; }
  const daily = !cron || cron === DAILY_CRON;
  const res = await doFetch(env.CONSOLE_ORIGIN + "/cron/sweep", { method: "POST", headers: { authorization: "Bearer " + env.CRON_SWEEP_TOKEN, "content-type": "application/json" }, body: JSON.stringify({ daily }) });
  const body: any = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) { console.error(JSON.stringify({ cron: "sweep refused", status: res.status })); return null; } // never the token
  console.log(JSON.stringify({ daily, purge: body.purge, unpaidNotes: body.unpaidNotes, cancelCredit: body.cancelCredit })); // counts only
  const r = body.cancelCredit ?? { faults: 0 };
  if (r.faults > 0) console.error(JSON.stringify({ payFault: "a game is on again after its credits came back", count: r.faults, see: "/stats/pay-faults" })); // loud, for the owner
  return body;
}

export default {
  async scheduled(e: { cron?: string }, env: CronWorkerEnv) { await runSweep(e?.cron, env); },
};
