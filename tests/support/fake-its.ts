// IT SERVICES BY RAJAT AGARWAL, as a test stand-in that runs the REAL code of its credit-order route and Moneypenny's REAL rail adapter (both copied byte for byte into tests/support/its/, see SOURCES.json there).
// Nothing here is a re-write of their rules: the site check, the key check, the server price list (credits -> amount in paise), the currency check, the payer e-mail rule and the repeat rule are the vendored file's own.
// Only the outside is faked: a small SQLite database for the two tables the route touches (site, pay_order), and Razorpay's order call.
// The console never calls this: it talks only to Moneypenny. Moneypenny's rail (itServicesRail) is what calls /api/pay/credit-order; the fake Moneypenny of the pay tests takes this rail as its `rail`.
import { Database } from "bun:sqlite";
import { onRequestPost } from "./its/functions/api/pay/credit-order.js";
import { itServicesRail } from "./its/moneypenny/itservices-rail.js";
import { sha256, MNP_HOST } from "./its/functions/_lib.js";

export const ITS_BASE = "https://its.test";
export const SITE_KEY = "test-site-key-not-a-secret";
export const RZP_BASE = "https://razorpay.test/v1";

export type Its = Awaited<ReturnType<typeof makeIts>>;
export async function makeIts(o: { creditPacks?: string; razorpay?: boolean; siteKey?: string; down?: boolean; razorpayDown?: boolean } = {}) {
  const raw = new Database(":memory:");
  raw.exec("CREATE TABLE site (host TEXT PRIMARY KEY, name TEXT NOT NULL, webhook_url TEXT, active INTEGER NOT NULL DEFAULT 1, key_hash TEXT);");
  raw.exec("CREATE TABLE pay_order (rzp_order_id TEXT PRIMARY KEY, site TEXT NOT NULL, stream TEXT NOT NULL DEFAULT 'sales', product TEXT, plan TEXT, site_payment_ref TEXT, payer_user TEXT, payer_email TEXT, payer_phone TEXT, currency TEXT NOT NULL, amount_minor INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'created', created_ms INTEGER NOT NULL, paid_ms INTEGER, txn_id TEXT, game_id TEXT);");
  raw.query("INSERT INTO site(host,name,active,key_hash) VALUES(?,?,1,?)").run(MNP_HOST, "Moneypenny", await sha256(SITE_KEY));
  const stmt = (sql: string, vals: unknown[] = []): any => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    run: async () => { const r = raw.query(sql).run(...(vals as any[])); return { meta: { changes: r.changes } }; },
    all: async () => ({ results: raw.query(sql).all(...(vals as any[])) as any[] }),
    first: async () => (raw.query(sql).get(...(vals as any[])) as any) ?? null,
  });
  const DB = { prepare: (s: string) => stmt(s) };
  const env: any = { DB, RAZORPAY_BASE_URL: RZP_BASE, ...(o.razorpay === false ? {} : { RAZORPAY_KEY_ID: "rzp_test_ITS", RAZORPAY_KEY_SECRET: "rzp-secret-not-real" }), ...(o.creditPacks !== undefined ? { CREDIT_PACKS: o.creditPacks } : {}) };
  const seen = { requests: [] as { headers: Record<string, string>; body: any; status: number; answer: any }[], razorpayOrders: [] as any[] };
  let n = 0;
  /** Razorpay's order call (the only outside call the route makes) */
  const razorpay = async (url: string, init: any) => {
    if (o.razorpayDown) throw new Error("razorpay unreachable");
    const body = JSON.parse(String(init.body));
    const order = { id: "order_RZP" + ++n, entity: "order", ...body };
    seen.razorpayOrders.push({ url, auth: init.headers.authorization, body });
    return new Response(JSON.stringify(order), { status: 200, headers: { "content-type": "application/json" } });
  };
  /** the network of IT Services: what Moneypenny's rail calls */
  const fetchImpl = async (url: any, init: any): Promise<Response> => {
    if (o.down) throw new Error("IT Services unreachable");
    const u = new URL(String(url));
    if (u.origin !== ITS_BASE || u.pathname !== "/api/pay/credit-order") return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
    const request = new Request(String(url), init);
    const headers = Object.fromEntries(request.headers.entries());
    const body = JSON.parse(String(init.body));
    const realFetch = globalThis.fetch;
    (globalThis as any).fetch = razorpay; // the route's own rzpFetch uses the global fetch
    let res: Response;
    try { res = await onRequestPost({ request, env }); } finally { (globalThis as any).fetch = realFetch; }
    seen.requests.push({ headers, body, status: res.status, answer: await res.clone().json().catch(() => null) });
    return res;
  };
  /** Moneypenny's own adapter for IT Services (copied from its branch), pointed at this stand-in */
  const rail = itServicesRail({ baseUrl: ITS_BASE, site: MNP_HOST, siteKey: o.siteKey ?? SITE_KEY, fetchImpl: fetchImpl as any });
  return {
    raw, env, seen, rail, fetchImpl,
    /** what the fake Moneypenny of the pay tests takes as its `rail` */
    railFor: async (a: { order_id: string; order_ref: string; amount_minor: number; currency: string; credits: number; payer_email: string; game_ref: string }) => rail.createOrder(a) as Promise<{ rail_order_id: string; payframe: any }>,
    orders: () => raw.query("SELECT * FROM pay_order").all() as any[],
  };
}
