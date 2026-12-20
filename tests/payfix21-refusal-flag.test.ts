// Console 0.4.18 (PAY-FIX-1). Change ID: unverified (none is recorded in this repo).
// Purpose: a pay or buy refused BEFORE any capture must not leave pay.captureIssued set, so a later failed status poll shows the neutral
// check words, not the payment claim. A pay whose outcome is unknown (a bad reply) keeps the flag, so its failed poll shows the claim.
// Harness: the same happy-dom boot as tests/payfix5-round5.test.ts (copied, not imported, so each file stands alone).
// Run: bun test --isolate tests/payfix21-refusal-flag.test.ts (CI runs all of tests/).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

const src = readFileSync(join(import.meta.dir, "../packages/game-pack/zc-flow.js"), "utf8");
const BASE = "http://localhost:8123";
const Q_ENOUGH = { ok: true, game: "bingo", item: "250", label: "Moneypenny", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 6000, usd: "60.00", inrMinor: 420000 }, short: { credits: 0, usd: "0.00", inrMinor: 0 }, enough: true, currency: "INR" };

const Q_SHORT = { ok: true, game: "bingo", item: "250", label: "Moneypenny", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 2000, usd: "20.00", inrMinor: 140000 }, short: { credits: 3000, usd: "30.00", inrMinor: 210000 }, enough: false };

const tick = () => new Promise((r) => setTimeout(r, 15));
type Reply = { status: number; body?: any; raw?: string };

function boot(script: Record<string, Reply>) {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=WAIT001&console=" + encodeURIComponent(BASE) });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.open = () => ({ location: { href: "" }, close() {} });
  const fakeFetch = async (url: string, init: any = {}) => {
    const u = new URL(url), key = (init.method || "GET") + " " + u.pathname;
    const out: Reply = script[key] ?? { status: 404, body: { ok: false } };
    return { ok: out.status >= 200 && out.status < 300, status: out.status, json: async () => { if (out.raw !== undefined) throw new SyntaxError("Unexpected token '<'"); return out.body; } };
  };
  const descriptor = 'window.ZFLOW_GAME = { brand: "Game X", payGame: "bingo", consoleOrigin: "https://console.example" };';
  new Function("window", "document", "location", "fetch", descriptor + "\n" + src)(win, win.document, win.location, fakeFetch);
  const F = win.ZFLOW;
  F.state.raw = { cap: 250 }; F.state.info = { published: true, paid: false }; F.state.done = { 1: true, 2: true, 3: true, 4: true, 5: true }; F.state.open = 6; F.state.view = "steps";
  F.draw();
  return { win, F, d: win.document, text: () => win.document.getElementById("zf-sec6").textContent as string, stop: () => { if (F.pay.timer) clearInterval(F.pay.timer); } };
}

const quote = { "GET /pay/quote": { status: 200, body: Q_ENOUGH } };
const CHECK_FAILED = "The payment status could not be checked just now.";
const CLAIM = /Your payment could not be confirmed\. Please do not pay again\./;

// Refusals the server gives before any capture: the poll that fails afterwards must show the neutral words.
const REFUSALS: Array<[string, Reply]> = [
  ["short (402)", { status: 402, body: { ok: false, error: "short", message: "You need a few more credits for this game." } }],
  ["no_item (404)", { status: 404, body: { ok: false, error: "no_item", message: "This game size is not on the price list." } }],
  ["price_changed (409)", { status: 409, body: { ok: false, error: "price_changed", message: "The price has changed." } }],
  ["already_paid (409)", { status: 409, body: { ok: false, error: "paid", message: "This game is already paid for." } }],
  ["too_many_new_accounts (429)", { status: 429, body: { ok: false, error: "blocked", message: "Too many new accounts." } }],
];

for (const [name, refusal] of REFUSALS) {
  test(`pay refused before capture (${name}), then a failed poll shows the neutral words, not the claim`, async () => {
    const t = boot({ ...quote, "POST /pay/pay": refusal, "POST /pay/check": { status: 500, raw: "<html>Bad gateway</html>" } });
    try {
      await tick();
      t.d.getElementById("zf-payprimary").click(); await tick(); await tick();
      expect(t.F.pay.captureIssued).toBe(false);
      await t.F.payCheckOnce(); await tick();
      const s = t.text();
      expect(s).toContain(CHECK_FAILED);
      expect(s).not.toMatch(CLAIM);
    } finally { t.stop(); }
  });
}

test("buy refused before capture (402 short), then a failed poll shows the neutral words", async () => {
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_SHORT }, "POST /pay/buy": REFUSALS[0][1], "POST /pay/check": { status: 500, raw: "<html>Bad gateway</html>" } });
  try {
    await tick();
    t.d.getElementById("zf-buynow").click(); await tick(); await tick();
    expect(t.F.pay.captureIssued).toBe(false);
    await t.F.payCheckOnce(); await tick();
    const s = t.text();
    expect(s).toContain(CHECK_FAILED);
    expect(s).not.toMatch(CLAIM);
  } finally { t.stop(); }
});

test("pay with an unknown outcome (non-JSON 502) keeps the flag, so the failed poll shows the claim", async () => {
  const t = boot({ ...quote, "POST /pay/pay": { status: 502, raw: "<html>Bad gateway</html>" }, "POST /pay/check": { status: 500, raw: "<html>Bad gateway</html>" } });
  try {
    await tick();
    t.d.getElementById("zf-payprimary").click(); await tick(); await tick();
    expect(t.F.pay.captureIssued).toBe(true);
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toMatch(CLAIM);
  } finally { t.stop(); }
});
