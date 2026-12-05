// Cron Worker for the console (Cloudflare cron triggers):
//  - "30 18 * * *" (00:00 IST): the daily clean-up: old codes, sessions, rate counters, and e-mails past day 365.
//  - "*/30 * * * *": a paid game cancelled before its start gets its payment back as Moneypenny Credits (functions/_lib/cancel-credit.ts); Moneypenny down -> tried again on the next run. One run keeps to 45 outside calls and 400 database calls; what does not fit comes first in the next run, or when the console's pages or Billing run.
import { purgeExpired } from "../../../functions/_lib/purge";
import { returnCancelled } from "../../../functions/_lib/cancel-credit";
import { purgeOld, mnpClient } from "../../../functions/_lib/pay-core";
import type { Env } from "../../../functions/_lib/auth-core";

export const DAILY_CRON = "30 18 * * *";

export default {
  async scheduled(e: { cron?: string }, env: Env) {
    const now = Date.now();
    const daily = !e?.cron || e.cron === DAILY_CRON;
    if (daily) console.log(JSON.stringify({ purge: await purgeExpired(env, now) })); // counts only, no e-mail addresses
    // never-paid payment notes past 90 days go only once Moneypenny says the game is not paid: at most 5 a day (5 outside calls), so the sweep below keeps to 40 (Free plan: 50 per run)
    const unpaidNotes = daily && env.PAY_VIA_MONEYPENNY === "1" ? await purgeOld(env, now, { mnp: mnpClient(env) }, 5).catch(() => 0) : 0;
    if (daily) console.log(JSON.stringify({ unpaidNotes }));
    const r = await returnCancelled(env, now, {}, { max: 100, fetchBudget: daily ? 40 : 45 });
    console.log(JSON.stringify({ cancelCredit: r })); // counts only
    if (r.faults > 0) console.error(JSON.stringify({ payFault: "a game is on again after its credits came back", count: r.faults, see: "/stats/pay-faults" })); // loud, for the owner
  },
};
