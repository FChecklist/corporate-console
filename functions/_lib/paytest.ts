// Project CORP_TAMBOLA, unreleased, CHG-CORP_TAMBOLA-20261228-PAYTEST, 28 Dec 2026.
// Purpose: the owner's temporary Rs 1 / US$ 1 payment test. It is OFF unless PAYTEST_ENABLED is "1", and only the signed-in owner may run it.
//
// It does NOT have its own payment code. Each step calls the REAL pay step (handlePay in pay-core.ts: /pay/quote, /pay/buy, /pay/confirm),
// so the signed Moneypenny calls, the payment window and the confirm are exactly what a customer goes through.
// Only three things differ:
//   1. the item is "rs1_test" (100 credits in Moneypenny's price list) instead of a game size;
//   2. there is no game, so the two questions the console puts to a game ("is this yours?", "it is paid") are answered here;
//   3. US dollars are allowed for this one test call only. The public RAZORPAY_INTERNATIONAL switch is not changed.
import { handlePay, mnpClient, type PayDeps } from "./pay-core";
import { sessionOf, unsealText, type Env as BaseEnv } from "./auth-core";
import { tables } from "./tables";

export type Env = BaseEnv & { PAYTEST_ENABLED?: string; PAYTEST_OWNER_EMAIL?: string };
// Each of the three games has its own "rs1_test" entry in Moneypenny's price list; the page sends the chosen one with every step (none sent = Housie).
export const GAMES = ["tambola", "bingo", "luckydraw"] as const;
export const ITEM = "rs1_test", CREDITS = 100, AMOUNT_MINOR = 100;
type Game = (typeof GAMES)[number];
type Cur = "INR" | "USD";
export type Step = { n: number; result: "PASS" | "FAIL" | "CHECK BY HAND"; detail: string };

const REF = /^GMPT-(INR|USD)-[0-9a-f]{12}$/;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const step = (n: number, pass: boolean, detail: string): Step => ({ n, result: pass ? "PASS" : "FAIL", detail });
const newRef = (cur: Cur) => `GMPT-${cur}-` + [...crypto.getRandomValues(new Uint8Array(6))].map((x) => x.toString(16).padStart(2, "0")).join("");
const site = (env: Env) => String(env.PAYFRAME_ORIGIN || "https://itservices-rajat-agarwal.pages.dev").replace(/\/$/, "");

async function isOwner(req: Request, env: Env, now: number): Promise<boolean> {
  const want = String(env.PAYTEST_OWNER_EMAIL || "").trim().toLowerCase();
  const s = want ? await sessionOf(req, env, now) : null;
  if (!s) return false;
  const r = await tables(env).prepare("SELECT email_sealed FROM console_email WHERE email_hash=?").bind(s.emailHash).first<{ email_sealed: string }>();
  return !!r && (await unsealText(env, r.email_sealed)).trim().toLowerCase() === want;
}

/** Stands in for the game's two answers about the test item; every other call (Moneypenny) goes out as usual. */
const noGame = (env: Env, doFetch: typeof fetch, game: Game): typeof fetch => {
  const origin = JSON.parse(env.GAME_ORIGINS)[game];
  return (async (input: any, init?: any) => {
    const u = String(input);
    if (u === origin + "/api/console/payable") return json(200, { ok: true, owner: true, item: ITEM, paid: false });
    if (u === origin + "/api/console/paid") return json(200, { ok: true });
    return doFetch(input, init);
  }) as typeof fetch;
};

export async function handlePaytest(req: Request, env: Env, now: number, deps: PayDeps = {}): Promise<Response> {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, "").replace(/^\/pay\/test\//, "");
  // Off, or not the owner: the same "nothing here", so the public learns nothing.
  if (env.PAYTEST_ENABLED !== "1" || !(await isOwner(req, env, now))) return json(404, { ok: false, on: false, message: "There is nothing at this address." });
  if (req.method === "GET" && path === "state") return json(200, { ok: true, on: true });
  if (req.method !== "POST" || req.headers.get("x-console") !== "1") return json(403, { ok: false, message: "This request did not come from the test page." });
  const b: any = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return json(400, { ok: false, message: "The request is not complete." });

  const game = GAMES.find((g) => g === (b.game ?? "tambola"));
  if (!game) return json(400, { ok: false, message: "Choose Housie, Bingo or Lucky Draw." });
  const doFetch = deps.fetch ?? fetch;
  const mnp = deps.mnp ?? mnpClient(env, doFetch);
  const testEnv: Env = { ...env, RAZORPAY_INTERNATIONAL: "1" }; // this call only
  /** one call of the real pay step, as the same signed-in person */
  const pay = async (method: "GET" | "POST", p: string, body?: unknown) => {
    const h: Record<string, string> = { "x-console": "1", "content-type": "application/json" };
    for (const k of ["cookie", "origin"]) { const v = req.headers.get(k); if (v) h[k] = v; }
    const r = await handlePay(new Request(url.origin + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), testEnv, now, { ...deps, mnp, fetch: noGame(env, doFetch, game) });
    return { status: r.status, j: (await r.json().catch(() => ({}))) as any };
  };
  const why = (a: { status: number; j: any }) => `The pay step answered ${a.status}${a.j?.error ? ` (${a.j.error})` : ""}. ${a.j?.message ?? ""}`;
  const quote = (ref: string, cur: Cur) => pay("GET", `/pay/quote?game=${game}&eid=${ref}&item=${ITEM}&currency=${cur}`);
  const priced = (q: { status: number; j: any }) => q.status === 200 && q.j.ok === true && q.j.paid === false && q.j.price?.credits === CREDITS && q.j.short?.credits === CREDITS && q.j.balance?.credits === 0 && q.j.enough === false;

  const cur: Cur | null = path === "quote" ? (b.currency === "INR" || b.currency === "USD" ? b.currency : null) : ((REF.exec(String(b.ref ?? ""))?.[1] as Cur) ?? null);
  if (!cur) return json(400, { ok: false, message: "Choose ₹1 or US$ 1." });
  const ref = path === "quote" ? newRef(cur) : String(b.ref);

  if (path === "quote") {
    const q = await quote(ref, cur);
    const ok = priced(q);
    return json(200, { ok: true, ref, steps: [step(1, ok, ok ? "No credits yet; 100 credits to buy." : q.status === 200 ? `Expected no credits and 100 credits to buy; price ${q.j.price?.credits}, balance ${q.j.balance?.credits}, to buy ${q.j.short?.credits}.` : why(q))] });
  }
  if (path === "start") {
    const q = await quote(ref, cur); // asked again: no order unless the price is exactly the test price
    if (!priced(q)) return json(200, { ok: true, steps: [step(1, false, q.status === 200 ? "The price or balance is no longer the test one." : why(q))] });
    const s = await pay("POST", "/pay/buy", { game, eid: ref, item: ITEM, price: CREDITS, currency: cur });
    const f = s.j.frame;
    const ok = !!f && f.opts?.amount === AMOUNT_MINOR && f.opts?.currency === cur;
    return json(200, { ok: true, steps: [step(2, ok, ok ? `Payment order for ${cur} 1.00.` : f ? `The order is for ${f.opts?.amount} ${f.opts?.currency}, not the test amount.` : why(s))], ...(ok ? { frame: f } : {}) });
  }
  if (path === "confirm") {
    const c = await pay("POST", "/pay/confirm", { game, eid: ref, item: ITEM, orderId: b.orderId, resp: b.resp });
    const st = await mnp.get(`/v1/game_pay/status?order_ref=${ref}`).catch(() => null);
    const m = st?.status === 200 ? st.body : null, o = m?.order;
    const credited = o?.status === "paid" && o.credits === CREDITS && o.amount_minor === AMOUNT_MINOR && o.currency === cur;
    const spent = c.j.paid === true && m?.paid === true && !!m.hold_id;
    const steps = [
      step(4, credited, credited ? "100 credits added." : m ? `Order ${o?.status ?? "missing"}${m.reason ? ` (${m.reason})` : ""}.` : why(c)),
      step(5, credited && spent, credited && spent ? "Spent; the test item is paid." : `Not spent. ${c.j.message ?? ""}`),
    ];
    const q = await quote(newRef(cur), cur); // a new test item shows what is left on the account
    const zero = q.status === 200 && q.j.balance?.credits === 0;
    steps.push(step(6, credited && spent && zero, !(credited && spent) ? "Not counted: an earlier step failed." : zero ? "Balance 0." : q.status === 200 ? `Balance ${q.j.balance?.credits}.` : why(q)));
    return json(200, { ok: true, steps });
  }
  if (path === "webhook") {
    // IT Services says whether Razorpay's own notice for this payment arrived with a good signature. Read only.
    let w: any = null, status = 0;
    try { const r = await doFetch(site(env) + "/api/pay/webhook-seen", { method: "POST", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json" }, body: JSON.stringify(b.resp ?? {}) }); status = r.status; w = await r.json().catch(() => null); }
    catch { /* reported below */ }
    if (status !== 200 || w?.ok !== true) return json(200, { ok: true, steps: [{ n: 7, result: "CHECK BY HAND", detail: `IT Services could not be asked (${status || "no answer"}). Check the webhook log in the payment dashboard.` }] });
    return json(200, { ok: true, steps: [step(7, w.received === true, w.received ? `Received: ${(w.events ?? []).join(", ")}.` : w.badSignature ? "A webhook arrived but its signature did not match: check the webhook secret." : "No webhook yet. Wait a minute and check again.")] });
  }
  return json(404, { ok: false, message: "There is nothing at this address." });
}
