// Cloudflare Pages Function: POST /cron/sweep, called only by the cron Worker apps/cron with CRON_SWEEP_TOKEN. All logic is in functions/_lib/cron-core.ts.
import { handleCronSweep, type CronEnv } from "../_lib/cron-core";

export const onRequest = async (ctx: { request: Request; env: CronEnv }) => handleCronSweep(ctx.request, ctx.env, Date.now());
