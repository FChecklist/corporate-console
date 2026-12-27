// Project CORP_TAMBOLA (console), CHG-CONSOLE-20261227-001 (27 Dec 2026). Why: a plain health address so a monitor can see the
// console is up. It says only "ok" and the product name; it reads no database and no setting. Build details stay in /version.json.
export const onRequest = async () =>
  new Response(JSON.stringify({ ok: true, product: "corporate-console" }), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
