// Cloudflare Pages Function: /pay/test/* (the owner's temporary Rs 1 / US$ 1 test). All logic is in functions/_lib/paytest.ts. Off unless PAYTEST_ENABLED is "1".
import { handlePaytest, type Env } from "../../_lib/paytest";

export const onRequest = async (ctx: { request: Request; env: Env }) => handlePaytest(ctx.request, ctx.env, Date.now());
