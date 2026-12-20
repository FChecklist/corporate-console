// PAY-FIX-1 round 5 (PAY1-A4 CC-M1 / PAY1-B4 C-M1, C-M2), console 0.4.18, 19 Dec 2026.
// Behaviour tests of the shared pay step (packages/game-pack/zc-flow.js) with a BAD REPLY: a non-JSON error page (502, 504) and a
// network failure, for pay, buy and the /pay/check poll. A capturing call that fails must show the unclear words, never
// "nothing has been taken", and the check poll must show a message when its look fails. Harness: same as payfix1-round4.test.ts.
// Run: bun test --isolate tests/payfix5-round5.test.ts (CI runs all of tests/).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

// The two quotes below are copied from tests/payfix1-round4.test.ts (lines 11-12).
const src = readFileSync(join(import.meta.dir, "../packages/game-pack/zc-flow.js"), "utf8");
const BASE = "http://localhost:8123";
const Q_SHORT = { ok: true, game: "bingo", item: "250", label: "Moneypenny", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 2000, usd: "20.00", inrMinor: 140000 }, short: { credits: 3000, usd: "30.00", inrMinor: 210000 }, enough: false };
const Q_ENOUGH = { ...Q_SHORT, balance: { credits: 6000, usd: "60.00", inrMinor: 420000 }, short: { credits: 0, usd: "0.00", inrMinor: 0 }, enough: true };

const tick = () => new Promise((r) => setTimeout(r, 15));

/** A reply from the fake console: `body` (JSON), or `raw` (a body that is not JSON, such as an edge error page). */
type Reply = { status: number; body?: any; raw?: string } | ((init: any) => Reply);

function boot(script: Record<string, Reply>) {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=WAIT001&console=" + encodeURIComponent(BASE) });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.open = () => ({ location: { href: "" }, close() {} });
  const fakeFetch = async (url: string, init: any = {}) => {
    const u = new URL(url), key = (init.method || "GET") + " " + u.pathname;
    const h = script[key];
    const out: Reply = typeof h === "function" ? h(init) : (h ?? { status: 404, body: { ok: false } });
    return { ok: out.status >= 200 && out.status < 300, status: out.status, json: async () => { if (out.raw !== undefined) throw new SyntaxError("Unexpected token '<'"); return out.body; } };
  };
  const descriptor = 'window.ZFLOW_GAME = { brand: "Game X", payGame: "bingo", consoleOrigin: "https://console.example" };';
  new Function("window", "document", "location", "fetch", descriptor + "\n" + src)(win, win.document, win.location, fakeFetch);
  const F = win.ZFLOW;
  F.state.raw = { cap: 250 }; F.state.info = { published: true, paid: false }; F.state.done = { 1: true, 2: true, 3: true, 4: true, 5: true }; F.state.open = 6; F.state.view = "steps";
  F.draw();
  return { win, F, d: win.document, text: () => win.document.getElementById("zf-sec6").textContent as string, stop: () => { if (F.pay.timer) clearInterval(F.pay.timer); } };
}

const quoteOk = (q: any) => ({ "GET /pay/quote": { status: 200, body: q } });
const unclearWords = /Your payment could not be confirmed\. Please do not pay again\./;
const NOT_TAKEN = /nothing has been taken from you/;

test("C5-1 pay answered with a non-JSON 502 page: the unclear words are shown, never 'nothing has been taken'", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/pay": { status: 502, raw: "<html>Bad gateway</html>" } });
  try {
    await tick();
    t.d.getElementById("zf-payprimary").click(); await tick(); await tick();
    const s = t.text();
    expect(s).toMatch(unclearWords);
    expect(s).not.toMatch(NOT_TAKEN);
  } finally { t.stop(); }
});

test("C5-2 buy answered with a non-JSON 504 page: the unclear words are shown", async () => {
  const t = boot({ ...quoteOk(Q_SHORT), "POST /pay/buy": { status: 504, raw: "<html>Gateway timeout</html>" } });
  try {
    await tick();
    t.d.getElementById("zf-buynow").click(); await tick(); await tick();
    const s = t.text();
    expect(s).toMatch(unclearWords);
    expect(s).not.toMatch(NOT_TAKEN);
  } finally { t.stop(); }
});

test("C5-3 pay with a non-2xx answer that has no message: the unclear words are shown", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/pay": { status: 500, body: {} } });
  try {
    await tick();
    t.d.getElementById("zf-payprimary").click(); await tick(); await tick();
    const s = t.text();
    expect(s).toMatch(unclearWords);
    expect(s).not.toMatch(NOT_TAKEN);
  } finally { t.stop(); }
});

test("C5-4 the check poll with the network down shows a message (the no-claim words: no window has finished), not a silent page", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/check": () => { throw new Error("network down"); } });
  try {
    await tick();
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toMatch(/Payment is not available just now\. The game stays as it is\./);
    expect(t.text()).not.toMatch(NOT_TAKEN);
  } finally { t.stop(); }
});

test("C5-5 the check poll with a non-JSON 502 shows the no-claim words (round 14: no payment window has finished, so the poll never shows the claim)", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/check": { status: 502, raw: "<html>Bad gateway</html>" } });
  try {
    await tick();
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toMatch(/Payment is not available just now\. The game stays as it is\./);
  } finally { t.stop(); }
});

test("C5-6 a normal 'not paid yet' check answer (200, ok) shows no message: no false alarm while the payer waits", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/check": { status: 200, body: { ok: true, paid: false } } });
  try {
    await tick();
    await t.F.payCheckOnce(); await tick();
    expect(t.F.pay.note).toBe("");
    expect(t.text()).not.toMatch(unclearWords);
  } finally { t.stop(); }
});

// ---- round 15 (audits PAY1-A14 M1, PAY1-B14 M1): the status poll and the server's /pay/check answer ----
// /pay/check is a status read (no capture). The server answers it with no-claim words; the client's poll picks its words by pay.windowDone,
// and never takes the server's message. A reply that carries the claim must not reach the payer before a payment window has finished.
const CLAIM_15 = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.";
const NOT_NOW_15 = "Payment is not available just now. The game stays as it is.";
test("R15-1 status poll, the server's failure carries the claim as its message, NO payment window has finished: the payer sees the no-claim words", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/check": { status: 503, body: { ok: false, error: "busy", message: CLAIM_15 } } });
  try {
    await tick();
    t.F.pay.windowDone = false;
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toContain(NOT_NOW_15);
    expect(t.text()).not.toContain(CLAIM_15);
  } finally { t.stop(); }
});
test("R15-2 the same failure after a payment window has finished: the claim (the window is finished and the status is asked)", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/check": { status: 503, body: { ok: false, error: "busy", message: NOT_NOW_15 } } });
  try {
    await tick();
    t.F.pay.windowDone = true;
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toContain(CLAIM_15);
  } finally { t.stop(); }
});
test("R15-3 (round 15, A15): after the pay call answers PENDING (a capture was issued), a refused status poll keeps the claim sentence; the no-claim words are not shown", async () => {
  const t = boot({
    ...quoteOk(Q_ENOUGH),
    "POST /pay/pay": { status: 200, body: { ok: true, paid: false, pending: true, message: CLAIM_15 } },
    "POST /pay/check": { status: 409, body: { ok: false, error: "review", message: "The game's status cannot be shown just now. Please contact support and say which game." } },
  });
  try {
    await tick();
    await t.F.payClick("pay"); await tick(); // the pending answer shows the claim and starts the status poll
    expect(t.text()).toContain(CLAIM_15);
    t.F.pay.windowDone = false;
    await t.F.payCheckOnce(); await tick(); // the status poll is refused: the claim must still be shown (a capture was issued)
    expect(t.F.pay.captureIssued).toBe(true);
    expect(t.text()).toContain(CLAIM_15);
    expect(t.text()).not.toContain(NOT_NOW_15);
  } finally { t.stop(); }
});
test("R15-4 (round 15, A15): a quote with no capture issued: a refused status poll shows the no-claim words", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/check": { status: 503, body: { ok: false, error: "busy", message: CLAIM_15 } } });
  try {
    await tick();
    t.F.pay.windowDone = false; t.F.pay.captureIssued = false;
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toContain(NOT_NOW_15);
    expect(t.text()).not.toContain(CLAIM_15);
  } finally { t.stop(); }
});
