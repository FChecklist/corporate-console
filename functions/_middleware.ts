// Project CORP_TAMBOLA, live check 30 Dec 2026: Cloudflare adds its own bot-check script to each page and the security policy blocked it.
// It puts the policy's one-time code (nonce) on that script, so every page gets a fresh one. Nothing else changes. The page is not stored, so an old code is never reused.
export function withBotCheckNonce(req: Request, res: Response): Response {
  const csp = res.headers.get("Content-Security-Policy");
  if (req.method !== "GET" || res.status !== 200 || !csp || csp.includes("'nonce-") || !/text\/html/i.test(res.headers.get("content-type") || "")) return res;
  const tok = `'nonce-${crypto.randomUUID().replace(/-/g, "")}'`;
  const out = new Response(res.body, res);
  out.headers.set("Content-Security-Policy", /(^|;)\s*script-src\s/.test(csp) ? csp.replace(/((?:^|;)\s*script-src\s+)/, `$1${tok} `) : csp.replace(/;?\s*$/, `; script-src 'self' ${tok}`));
  out.headers.set("Cache-Control", "private, no-store");
  out.headers.delete("ETag");
  out.headers.delete("Last-Modified");
  return out;
}

export const onRequest = async (ctx: { request: Request; next: () => Promise<Response> }) => withBotCheckNonce(ctx.request, await ctx.next());
