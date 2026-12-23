// Console 0.4.18 (PAY-FIX-1). Change ID: unverified (none is recorded in this repo).
// Purpose: captureIssued (the page's "a capture may have happened" flag) is sticky for the page session. A refused pay or buy
// (PRE_CAPTURE_REFUSALS) puts back the value it had before the click, so it does not clear a flag an earlier call set, and it
// does not set the flag by itself. When the flag is set and a later pay or buy is refused, the note shows the claim sentence.
// Harness: the same happy-dom boot as tests/payfix5-round5.test.ts (copied, not imported, so each file stands alone).
// Run: bun test --isolate tests/payfix21-refusal-flag.test.ts (CI runs all of tests/).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

const src = readFileSync(join(import.meta.dir, "../packages/game-pack/zc-flow.js"), "utf8");
const BASE = "http://localhost:8123";
const Q_ENOUGH = { ok: true, game: "bingo", item: "250", label: "Moneypenny", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 6000, usd: "60.00", inrMinor: 420000 }, short: { credits: 0, usd: "0.00", inrMinor: 0 }, enough: true, currency: "INR" };

const tick = () => new Promise((r) => setTimeout(r, 15));
type Reply = { status: number; body?: any; raw?: string };
// A script value is one reply, or a list of replies for successive calls to the same endpoint (the last one repeats).

function boot(script: Record<string, Reply | Reply[]>) {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=WAIT001&console=" + encodeURIComponent(BASE) });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.open = () => ({ location: { href: "" }, close() {} });
  const fakeFetch = async (url: string, init: any = {}) => {
    const u = new URL(url), key = (init.method || "GET") + " " + u.pathname;
    const hit = script[key];
    const out: Reply = Array.isArray(hit) ? (hit.length > 1 ? (hit.shift() as Reply) : hit[0]) : (hit ?? { status: 404, body: { ok: false } });
    return { ok: out.status >= 200 && out.status < 300, status: out.status, json: async () => { if (out.raw !== undefined) throw new SyntaxError("Unexpected token '<'"); return out.body; } };
  };
  const descriptor = 'window.ZFLOW_GAME = { brand: "Game X", payGame: "bingo", consoleOrigin: "https://console.example" };';
  new Function("window", "document", "location", "fetch", descriptor + "\n" + src)(win, win.document, win.location, fakeFetch);
  const F = win.ZFLOW;
  F.state.raw = { cap: 250 }; F.state.info = { published: true, paid: false }; F.state.done = { 1: true, 2: true, 3: true, 4: true, 5: true }; F.state.open = 6; F.state.view = "steps";
  F.draw();
  return { win, F, d: win.document, text: () => win.document.getElementById("zf-sec6").textContent as string, stop: () => { if (F.pay.timer) clearInterval(F.pay.timer); } };
}

const CHECK_FAILED = "The payment status could not be checked just now.";
const CLAIM = /Your payment could not be confirmed\. Please do not pay again\./;
const FAILED_CHECK: Reply = { status: 500, raw: "<html>Bad gateway</html>" };
const UNCERTAIN: Reply = { status: 502, raw: "<html>Bad gateway</html>" };

// WO-07 CON-01: a refusal puts the flag back only when the console says noCapture:true (it refused before the start call was sent). These five answers carry it.
const PAIRS: Array<[string, Reply]> = [
  ["short (402)", { status: 402, body: { ok: false, noCapture: true, error: "short", message: "You need a few more credits for this game." } }],
  ["no_item (404)", { status: 404, body: { ok: false, noCapture: true, error: "no_item", message: "This game size is not on the price list yet." } }],
  ["no_pack (404)", { status: 404, body: { ok: false, noCapture: true, error: "no_pack", message: "No credit pack covers this game yet." } }],
  ["price_changed (409)", { status: 409, body: { ok: false, noCapture: true, error: "price_changed", message: "The price of this game has just changed." } }],
  ["refused (409)", { status: 409, body: { ok: false, noCapture: true, error: "refused", message: "This game could not be paid just now." } }],
];
const NOT_LISTED_PAID: Reply = { status: 409, body: { ok: false, error: "paid", message: "This game is already paid for." } };

// 1. A refused pay or buy alone (no earlier call): the flag stays off and a failed poll shows the neutral words.
for (const [name, refusal] of PAIRS) {
  test(`pay refused alone (${name}): a failed poll shows the neutral words, not the claim`, async () => {
    const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/pay": refusal, "POST /pay/check": FAILED_CHECK });
    try {
      await tick();
      await t.F.payClick("pay"); await tick();
      expect(t.F.pay.captureIssued).toBe(false);
      await t.F.payCheckOnce(); await tick();
      expect(t.text()).toContain(CHECK_FAILED);
      expect(t.text()).not.toMatch(CLAIM);
    } finally { t.stop(); }
  });

  test(name.startsWith("short") ? "client treats a 402 short on buy as refused (the server does not send it): neutral words" : `buy refused alone (${name}): a failed poll shows the neutral words, not the claim`, async () => {
    const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/buy": refusal, "POST /pay/check": FAILED_CHECK });
    try {
      await tick();
      await t.F.payClick("buy"); await tick();
      expect(t.F.pay.captureIssued).toBe(false);
      await t.F.payCheckOnce(); await tick();
      expect(t.text()).toContain(CHECK_FAILED);
      expect(t.text()).not.toMatch(CLAIM);
    } finally { t.stop(); }
  });
}

// 2. An answer that is not in the list (409 paid) sets the flag like any unknown answer, so the failed poll shows the claim.
test("pay answered 409 paid (not a listed pair): the flag is set and a failed poll shows the claim", async () => {
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/pay": NOT_LISTED_PAID, "POST /pay/check": FAILED_CHECK });
  try {
    await tick();
    await t.F.payClick("pay"); await tick();
    expect(t.F.pay.captureIssued).toBe(true);
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toMatch(CLAIM);
  } finally { t.stop(); }
});

// 3. Trace A: buy #1 was answered (the server may have captured); pay #2 is refused 402 short. The flag must stay set.
test("trace A: buy answered, then pay refused 402 short: the flag stays set and a failed poll shows the claim", async () => {
  const t = boot({
    "GET /pay/quote": { status: 200, body: Q_ENOUGH },
    "POST /pay/buy": { status: 200, body: { ok: true, message: "Your payment window is open." } },
    "POST /pay/pay": PAIRS[0][1],
    "POST /pay/check": FAILED_CHECK,
  });
  try {
    await tick();
    await t.F.payClick("buy"); await tick();
    expect(t.F.pay.captureIssued).toBe(true);
    await t.F.payClick("pay"); await tick();
    expect(t.F.pay.captureIssued).toBe(true);
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toMatch(CLAIM);
  } finally { t.stop(); }
});

// 4. Trace B: pay #1 is uncertain (non-JSON 502: the note is the claim); pay #2 is refused 409 refused. The claim must stay in the note.
test("trace B: pay uncertain, then pay refused 409 refused: the note keeps the claim and the flag stays set", async () => {
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/pay": [UNCERTAIN, PAIRS[4][1]], "POST /pay/check": FAILED_CHECK });
  try {
    await tick();
    await t.F.payClick("pay"); await tick();
    expect(t.text()).toMatch(CLAIM);
    await t.F.payClick("pay"); await tick();
    expect(t.F.pay.captureIssued).toBe(true);
    expect(t.text()).toMatch(CLAIM);
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toMatch(CLAIM);
  } finally { t.stop(); }
});

// 4b. Trace B without the earlier uncertain answer: the same refusal shows its own words and the flag stays off.
test("pay refused 409 refused with no earlier call: the refusal words show and the flag stays off", async () => {
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/pay": PAIRS[4][1] });
  try {
    await tick();
    await t.F.payClick("pay"); await tick();
    expect(t.F.pay.captureIssued).toBe(false);
    expect(t.text()).toContain("This game could not be paid just now.");
  } finally { t.stop(); }
});

// 5. An uncertain pay (non-JSON 502) keeps the flag, so the failed poll shows the claim.
test("pay with an unknown outcome (non-JSON 502) keeps the flag, so the failed poll shows the claim", async () => {
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/pay": UNCERTAIN, "POST /pay/check": FAILED_CHECK });
  try {
    await tick();
    await t.F.payClick("pay"); await tick();
    expect(t.F.pay.captureIssued).toBe(true);
    await t.F.payCheckOnce(); await tick();
    expect(t.text()).toMatch(CLAIM);
  } finally { t.stop(); }
});

// 6. WO-07 CON-01 guard: the old list of "refusals before capture" is gone; the same answers WITHOUT noCapture (as the console sends them after a start call) keep the flag set.
test("guard (WO-07 CON-01): no PRE_CAPTURE_REFUSALS list; only noCapture:true puts the flag back", () => {
  expect(src).not.toMatch(/const PRE_CAPTURE_REFUSALS = \[\[/);
  expect(src).toContain("const refusedBeforeCapture = (which === \"pay\" || which === \"buy\") && !!r.j && !r.j.ok && r.j.noCapture === true;");
});
for (const [name, refusal] of PAIRS) {
  test(`WO-07 CON-01: the same refusal without noCapture (${name}) keeps the flag set and a failed poll shows the claim`, async () => {
    const { noCapture, ...bodyNo } = refusal.body; void noCapture;
    const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/pay": { status: refusal.status, body: bodyNo }, "POST /pay/check": FAILED_CHECK });
    try {
      await tick();
      await t.F.payClick("pay"); await tick();
      expect(t.F.pay.captureIssued).toBe(true);
      await t.F.payCheckOnce(); await tick();
      expect(t.text()).toMatch(CLAIM);
    } finally { t.stop(); }
  });
}
