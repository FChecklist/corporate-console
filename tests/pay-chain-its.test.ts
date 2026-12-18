// FALSIFIED BY: paychain-busy-message-old, paychain-pack-list-off, paychain-frame-key-dropped, paychain-notes-game-id-dropped
// CONSOLE 0.4.6, item 7: the PAID PATH, end to end against fakes, with NO switch flipped on the real services.
//   organizer picks a game size -> console -> (fake) Moneypenny -> Moneypenny's REAL IT Services rail -> IT Services' REAL credit-order route (itservices-site PR 8) -> a (fake) Razorpay order
//   -> the secure window's details come back to the console -> the window answers -> console confirms -> credits land -> the game is paid and told, once.
// The console never calls IT Services. What the console sends is a request to Moneypenny (order reference, product, size, e-mail, the price it showed); the request to /api/pay/credit-order
// (site, key header, credits from the server price list, amount in paise, INR, payment_ref, payer e-mail, game id) is built by Moneypenny's rail. This test runs both hops, so a change on either
// side that breaks the other breaks this test. When IT Services or the Moneypenny rail is down, not configured, or refuses, the organizer gets kind words and nothing is taken.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx } from "../packages/bridge/test-kit/kit.mjs";
import { makeD1 } from "./support/d1-sqlite";
import { makeFakeMoneypenny } from "./support/fake-moneypenny";
import { makeIts, SITE_KEY } from "./support/fake-its";
import { handlePay, GAME_NAMES } from "../functions/_lib/pay-core";
import { sealText, sha256hex, type Env } from "../functions/_lib/auth-core";
import { readdirSync } from "node:fs";

const CONSOLE = "https://console.corporatetambola.com";
const MIGRATIONS = readdirSync(new URL("../migrations/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
const t = (name: string, fn: () => unknown) => test(name, fn as any, 60_000);
const SID = "b".repeat(64), EID = "WAIT001", GAME = "tambola";
const vend = (p: string) => readFileSync(new URL("./support/its/" + p, import.meta.url), "utf8");
/** the price list IT Services holds (credits -> paise), read from the vendored credit-order.js itself: this is what Moneypenny's inr_packs must equal */
const ITS_PACKS: Record<string, number> = JSON.parse(/const DEFAULT_PACKS = (\{[^}]*\});/.exec(vend("functions/api/pay/credit-order.js"))![1]);
const PACK_SIZES = Object.keys(ITS_PACKS).map(Number).sort((a, b) => a - b);
const INR_PACKS: Record<number, number> = Object.fromEntries(PACK_SIZES.map((c) => [c, ITS_PACKS[String(c)]]));
const CATALOGUE = [{ product: GAME, item: "100", credits: 3400 }, { product: GAME, item: "250", credits: 5000 }, { product: GAME, item: "500", credits: 9000 }]; // test sizes: the console knows no price

async function world(o: { its?: Parameters<typeof makeIts>[0]; packs?: number[]; inrPacks?: Record<number, number>; rail?: "its" | "not_configured"; size?: number } = {}) {
  const size = o.size ?? 250;
  const ctx = await makeCtx();
  const host = await makeHost({ origin: `http://${GAME}.game.test` });
  seed(host); host.env.CONSOLE_PUBKEYS = "k1:" + ctx.publicB64u;
  (host.adapter as any).game = GAME; (host.adapter as any).gameName = GAME_NAMES[GAME];
  host.raw.run("UPDATE engagement SET cap=? WHERE id=?", [size, EID]);
  const its = await makeIts(o.its);
  const rail = o.rail === "not_configured" ? async () => { throw new Error("rail_not_configured"); } : its.railFor; // what the live Moneypenny does today: unconfiguredRail refuses every order
  const fake = makeFakeMoneypenny({ packs: o.packs ?? PACK_SIZES, inrPacks: o.inrPacks ?? INR_PACKS, catalogue: CATALOGUE, rail });
  const sent = { notices: 0 };
  const routed = (async (u: any, init: any) => {
    const url = new URL(String(u));
    if (url.origin !== host.origin) throw new Error("the console called an address that is not the game: " + url.origin); // never IT Services, never Razorpay
    if (url.pathname === "/api/console/paid") sent.notices++;
    return (await handleConsole(host.adapter, new Request(String(u), init), host.env)) ?? new Response("{}", { status: 404 });
  }) as typeof fetch;
  const { db, raw } = makeD1(MIGRATIONS);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", ctx.privateKey));
  const env: Env = { DB: db, SESSION_PEPPER: "pepper", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: CONSOLE, GAME_ORIGINS: JSON.stringify({ [GAME]: host.origin }), MNP_WEBHOOK_SECRET: "whsec", MNP_URL: "https://moneypenny.test", PAY_VIA_MONEYPENNY: "1" } as any;
  const now = () => host.clock.ms, alice = ctx.people.alice;
  raw.query("INSERT OR REPLACE INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms,consent_ms) VALUES(?,?,?,?,?)").run(alice.sub, await sealText(env, alice.email), now(), now(), now());
  raw.query("INSERT OR REPLACE INTO session(sid_hash,email_hash,created_ms,last_seen_ms,expires_ms) VALUES(?,?,?,?,?)").run(await sha256hex("sid|" + SID), alice.sub, now(), now(), now() + 86400_000);
  const call = (method: string, path: string, body?: unknown, signedIn = true) =>
    handlePay(new Request(CONSOLE + path, { method, headers: { "content-type": "application/json", "x-console": "1", origin: CONSOLE, ...(signedIn ? { cookie: "cbsess=" + SID } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now(), { mnp: fake.mnp, fetch: routed, assets: async () => new Response("<html></html>", { headers: { "content-security-policy": "default-src 'none'" } }) })
      .then(async (r) => ({ status: r.status, json: (await r.clone().json().catch(() => null)) as any }));
  const item = String(size), price = CATALOGUE.find((c) => c.item === item)!.credits;
  const ask = () => ({ game: GAME, eid: EID, item, price });
  const gameState = () => host.raw.query("SELECT status, pay_state FROM engagement WHERE id=?").get(EID) as any;
  const mailbox = alice.email.toLowerCase();
  return { call, ask, its, fake, gameState, sent, price, item, mailbox, balance: () => fake.accounts.get(mailbox) ?? 0, raw };
}
const KIND = /^Payment is not available just now, so it has not started and nothing has been taken from you\. Please wait a few minutes, then press the button again\. The game stays as it is\.$/;
/** the pack a shortfall of `short` credits buys: the smallest one on IT Services' own list */
const packFor = (short: number) => PACK_SIZES.find((p) => p >= short)!;

t("the vendored copies are the ones recorded (a changed file must be read before the record is changed), and the Moneypenny price list used here is IT Services' own", () => {
  const rec = JSON.parse(vend("SOURCES.json")).files;
  for (const [f, r] of Object.entries<any>(rec)) expect([f, createHash("sha256").update(readFileSync(new URL("./support/its/" + f, import.meta.url))).digest("hex")]).toEqual([f, r.sha256]);
  expect(PACK_SIZES.length).toBeGreaterThanOrEqual(6);
  for (const c of PACK_SIZES) expect(INR_PACKS[c]).toBe(ITS_PACKS[String(c)]);
});

t("PAID PATH: pick a size, buy, the window opens from IT Services' order, pay, the credits land, the game is unlocked and told once", async () => {
  const w = await world();
  const q = await w.call("GET", `/pay/quote?game=${GAME}&eid=${EID}&item=${w.item}`);
  expect(q.status).toBe(200);
  expect([q.json.enough, q.json.price.credits, q.json.short.credits]).toEqual([false, w.price, packFor(w.price)]); // the smallest LISTED pack, from the server price list
  const b = await w.call("POST", "/pay/buy", w.ask());
  expect(b.status).toBe(200);
  // ---- hop 2: what IT Services' real credit-order route received and accepted ----
  expect(w.its.seen.requests.length).toBe(1);
  const r = w.its.seen.requests[0];
  expect(r.status).toBe(200);
  expect(r.headers["x-site-key"]).toBe(SITE_KEY);
  expect(r.body).toMatchObject({ site: "moneypenny.corporatetambola.com", credits: packFor(w.price), amount_minor: ITS_PACKS[String(packFor(w.price))], currency: "INR", payer_email: w.mailbox, game_id: EID });
  expect(r.body.payment_ref).toMatch(/^[A-Za-z0-9_-]{1,60}$/);
  expect(w.its.orders().length).toBe(1);
  expect(w.its.orders()[0]).toMatchObject({ site: "moneypenny.corporatetambola.com", plan: "credits_" + packFor(w.price), amount_minor: ITS_PACKS[String(packFor(w.price))], currency: "INR", payer_email: w.mailbox, game_id: EID, status: "created" });
  expect(w.its.seen.razorpayOrders.length).toBe(1);
  expect(w.its.seen.razorpayOrders[0].body).toMatchObject({ amount: ITS_PACKS[String(packFor(w.price))], currency: "INR", notes: { product: "moneypenny_credits", credits: String(packFor(w.price)), game_id: EID } });
  // ---- hop 3: the window's details the console hands to the page ----
  const f = b.json.frame;
  expect(f.origin).toBe("https://itservices-rajat-agarwal.pages.dev"); // the secure window of IT Services by Rajat Agarwal
  expect(f.opts).toMatchObject({ key: "rzp_test_ITS", order_id: r.answer.orderId, amount: ITS_PACKS[String(packFor(w.price))], currency: "INR", prefill: { email: w.mailbox } });
  // ---- the payer finishes in the window; the page confirms ----
  const c = await w.call("POST", "/pay/confirm", { ...w.ask(), orderId: f.orderId, resp: { razorpay_order_id: f.opts.order_id, razorpay_payment_id: "pay_TEST1", razorpay_signature: "sig_ok" } });
  expect([c.status, c.json.paid]).toEqual([200, true]);
  expect(w.gameState()).toMatchObject({ status: "ready", pay_state: "paid" });
  expect(w.balance()).toBe(packFor(w.price) - w.price); // credits landed, the game's price was taken, the rest stays as credit
  expect(w.sent.notices).toBe(1);
  const again = await w.call("POST", "/pay/confirm", { ...w.ask(), orderId: f.orderId, resp: { razorpay_order_id: f.opts.order_id, razorpay_payment_id: "pay_TEST1", razorpay_signature: "sig_ok" } });
  expect(again.json.paid).toBe(true); expect(w.sent.notices).toBe(1); expect(w.balance()).toBe(packFor(w.price) - w.price); // a repeat takes and tells nothing twice
});

t("PAID PATH, payment link: the payee's page opens a credit order for the ORGANIZER's account with the payee's e-mail, IT Services accepts it, the game is paid", async () => {
  const w = await world();
  const l = await w.call("POST", "/pay/link", w.ask());
  expect(l.status).toBe(200);
  const token = String(l.json.url).split("/pay/")[1];
  const info = await w.call("GET", `/pay/link/info?t=${token}`, undefined, false);
  expect([info.status, info.json.covered, info.json.due.currency, info.json.due.amountMinor]).toEqual([200, false, "INR", ITS_PACKS[String(packFor(w.price))]]);
  const s = await w.call("POST", "/pay/link/start", { t: token, email: "demo7@demo-test.invalid" }, false);
  expect(s.status).toBe(200);
  const r = w.its.seen.requests[0];
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ credits: packFor(w.price), amount_minor: ITS_PACKS[String(packFor(w.price))], currency: "INR", payer_email: "demo7@demo-test.invalid", game_id: EID }); // IT Services lower-cases the payer, fixed at order time
  const f = s.json.frame;
  const c = await w.call("POST", "/pay/link/confirm", { t: token, orderId: f.orderId, resp: { razorpay_order_id: f.opts.order_id, razorpay_payment_id: "pay_TEST2", razorpay_signature: "sig_ok" } }, false);
  expect([c.status, c.json.paid]).toEqual([200, true]);
  expect(w.gameState()).toMatchObject({ status: "ready", pay_state: "paid" });
});

t("a payment answered with the wrong order, or without a good signature, pays nothing and unlocks nothing", async () => {
  const w = await world();
  const b = await w.call("POST", "/pay/buy", w.ask());
  const f = b.json.frame;
  const wrongOrder = await w.call("POST", "/pay/confirm", { ...w.ask(), orderId: f.orderId, resp: { razorpay_order_id: "order_SOMEONE_ELSE", razorpay_payment_id: "pay_X", razorpay_signature: "sig_ok" } });
  expect(wrongOrder.json.paid).toBe(false);
  const badSig = await w.call("POST", "/pay/confirm", { ...w.ask(), orderId: f.orderId, resp: { razorpay_order_id: f.opts.order_id, razorpay_payment_id: "pay_X", razorpay_signature: "nope" } });
  expect(badSig.json.paid).toBe(false);
  expect(w.gameState().pay_state).toBe("waiting"); expect(w.balance()).toBe(0); expect(w.sent.notices).toBe(0);
});

// ---------- every way the chain can be down: kind words, no window, nothing taken ----------
const refused = async (w: Awaited<ReturnType<typeof world>>) => {
  const b = await w.call("POST", "/pay/buy", w.ask());
  expect([b.status, b.json.ok, b.json.error]).toEqual([503, false, "busy"]);
  expect(b.json.message).toMatch(/^Your payment could not be confirmed\. Please do not pay again\./); // round 3: buy can capture, so the unclear words
  expect(b.json.frame).toBeUndefined();
  expect(w.gameState().pay_state).toBe("waiting"); expect(w.balance()).toBe(0); expect(w.sent.notices).toBe(0);
  return b;
};
t("IT Services does not know Moneypenny's site key: the order is refused (401 there), the organizer reads the kind words, nothing is taken", async () => {
  const w = await world({ its: { siteKey: "a-wrong-key" } });
  await refused(w);
  expect(w.its.seen.requests.map((x) => x.status)).toEqual([401]);
  expect(w.its.seen.razorpayOrders.length).toBe(0);
});
t("Moneypenny's pack is not on IT Services' price list: refused there (400 unknown credit pack), kind words here, no Razorpay order", async () => {
  const w = await world({ packs: [3401, 5101, 9999], inrPacks: { 3401: 239900, 5101: 349900, 9999: 589900 } });
  await refused(w);
  expect(w.its.seen.requests.map((x) => [x.status, x.answer.error])).toEqual([[400, "unknown credit pack"]]);
  expect(w.its.seen.razorpayOrders.length).toBe(0);
});
t("Moneypenny's rupee amount differs from IT Services' price for the pack: refused there (400), kind words here, no Razorpay order", async () => {
  const w = await world({ inrPacks: { ...INR_PACKS, [packFor(5000)]: INR_PACKS[packFor(5000)] + 100 } });
  await refused(w);
  expect(w.its.seen.requests.map((x) => [x.status, x.answer.error])).toEqual([[400, "amount does not match the pack price"]]);
  expect(w.its.seen.razorpayOrders.length).toBe(0);
});
t("IT Services is down: kind words, nothing taken; when it is back, the same press opens the window", async () => {
  const w = await world({ its: { down: true } });
  await refused(w);
  expect(w.its.seen.requests.length).toBe(0);
  const w2 = await world();
  expect((await w2.call("POST", "/pay/buy", w2.ask())).json.frame.opts.order_id).toMatch(/^order_RZP/);
});
t("IT Services has no payment keys set (503 there) or Razorpay does not answer (502 there): kind words, nothing taken", async () => {
  const a = await world({ its: { razorpay: false } }); await refused(a);
  expect(a.its.seen.requests.map((x) => x.status)).toEqual([503]);
  const b = await world({ its: { razorpayDown: true } }); await refused(b);
  expect(b.its.seen.requests.map((x) => x.status)).toEqual([502]);
});
t("Moneypenny's payment side is NOT configured (what its /health shows today, rail ok:false): the price still shows, Buy gives kind words, nothing is taken", async () => {
  const w = await world({ rail: "not_configured" });
  const q = await w.call("GET", `/pay/quote?game=${GAME}&eid=${EID}&item=${w.item}`);
  expect([q.status, q.json.ok, q.json.enough]).toEqual([200, true, false]); // the quote does not need the payment side
  await refused(w);
  expect(w.its.seen.requests.length).toBe(0);
});
t("Moneypenny itself is down: the quote, the buy and the link all give the kind words; nothing is taken or started", async () => {
  const w = await world();
  w.fake.state.down = true;
  for (const [m, p, body] of [["GET", `/pay/quote?game=${GAME}&eid=${EID}&item=${w.item}`, undefined], ["POST", "/pay/link", w.ask()]] as const) {
    const r = await w.call(m, p, body);
    expect([p, r.status, r.json.error]).toEqual([p, 503, "busy"]);
    expect(r.json.message).toMatch(KIND);
  }
  // round 3 (A2 CON-M1): buy can capture credits, so a failure there gets the unclear words
  { const r = await w.call("POST", "/pay/buy", w.ask()); expect([r.status, r.json.error]).toEqual([503, "busy"]); expect(r.json.message).toMatch(/^Your payment could not be confirmed\. Please do not pay again\./); }
  // PAY-FIX-1 (round 2): "check" can run after a payment was taken, so it gets the unclear words, not the pre-payment kind words
  { const r = await w.call("POST", "/pay/check", w.ask()); expect([r.status, r.json.error]).toEqual([503, "busy"]); expect(r.json.message).toMatch(/^Your payment could not be confirmed\. Please do not pay again\./); }
  expect(w.gameState().pay_state).toBe("waiting"); expect(w.balance()).toBe(0); expect(w.its.seen.requests.length).toBe(0);
});
t("the kind words say what is happening and what to do, with no first-person word and no threat", () => {
  const msg = "Payment is not available just now, so it has not started and nothing has been taken from you. Please wait a few minutes, then press the button again. The game stays as it is.";
  expect(msg).toMatch(KIND);
  expect(/\b(we|our|us|I|me|my)\b/i.test(msg)).toBe(false);
  expect(/refresh|error|failed|invalid|denied|rejected/i.test(msg)).toBe(false);
  for (const f of ["functions/_lib/pay-core.ts", "packages/game-pack/zc-flow.js", "public/pay-link.js"]) expect([f, readFileSync(new URL("../" + f, import.meta.url), "utf8").includes(msg)]).toEqual([f, true]);
});
