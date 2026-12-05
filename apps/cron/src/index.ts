// Cron Worker for the console (Cloudflare cron triggers):
//  - "30 18 * * *" (00:00 IST): the daily clean-up: old codes, sessions, rate counters, and e-mails past day 365.
//  - "*/30 * * * *": a paid game cancelled before its start gets its payment back as Moneypenny games credit (functions/_lib/cancel-credit.ts); Moneypenny down -> tried again on the next run.
import { purgeExpired } from "../../../functions/_lib/purge";
import { returnCancelled } from "../../../functions/_lib/cancel-credit";
import type { Env } from "../../../functions/_lib/auth-core";

export const DAILY_CRON = "30 18 * * *";

export default {
  async scheduled(e: { cron?: string }, env: Env) {
    const now = Date.now();
    if (!e?.cron || e.cron === DAILY_CRON) console.log(JSON.stringify({ purge: await purgeExpired(env, now) })); // counts only, no e-mail addresses
    const r = await returnCancelled(env, now, {}, { max: 100 });
    console.log(JSON.stringify({ cancelCredit: r })); // counts only
    if (r.faults > 0) console.error(JSON.stringify({ payFault: "a game is on again after its credits came back", count: r.faults, see: "/stats/pay-faults" })); // loud, for the owner
  },
};
