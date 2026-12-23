// Console 0.4.18 (PAY-FIX-1). Change ID: unverified (none is recorded in this repo).
// Purpose: a status look (/pay/check) that is still in flight when a pay or buy click or a watch stop happens must not write the
// wrong words. The failed-look words are read when the look FAILS (after the await), and a look whose watch was stopped (payStop,
// which bumps pay.gen) writes nothing.
// Harness: the happy-dom boot of tests/payfix21-refusal-flag.test.ts; a script value may be a function that returns a Promise,
// so a test can hold the look open until it releases it.
// Run: bun test --isolate tests/payfix22-poll-race.test.ts (CI runs all of tests/).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

const src = readFileSync(join(import.meta.dir, "../packages/game-pack/zc-flow.js"), "utf8");
const BASE = "http://localhost:8123";
const Q_ENOUGH = { ok: true, game: "bingo", item: "250", label: "Moneypenny", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 6000, usd: "60.00", inrMinor: 420000 }, short: { credits: 0, usd: "0.00", inrMinor: 0 }, enough: true, currency: "INR" };

const tick = () => new Promise((r) => setTimeout(r, 15));
type Reply = { status: number; body?: any; raw?: string };
type Script = Record<string, Reply | Reply[] | (() => Promise<Reply>)>;

function boot(script: Script) {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=WAIT001&console=" + encodeURIComponent(BASE) });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.open = () => ({ location: { href: "" }, close() {} });
  const fakeFetch = async (url: string, init: any = {}) => {
    const u = new URL(url), key = (init.method || "GET") + " " + u.pathname;
    const hit = script[key];
    const out: Reply = typeof hit === "function" ? await hit() : Array.isArray(hit) ? (hit.length > 1 ? (hit.shift() as Reply) : hit[0]) : (hit ?? { status: 404, body: { ok: false } });
    return { ok: out.status >= 200 && out.status < 300, status: out.status, json: async () => { if (out.raw !== undefined) throw new SyntaxError("Unexpected token '<'"); return out.body; } };
  };
  const descriptor = 'window.ZFLOW_GAME = { brand: "Game X", payGame: "bingo", consoleOrigin: "https://console.example" };';
  new Function("window", "document", "location", "fetch", descriptor + "\n" + src)(win, win.document, win.location, fakeFetch);
  const F = win.ZFLOW;
  F.state.raw = { cap: 250 }; F.state.info = { published: true, paid: false }; F.state.done = { 1: true, 2: true, 3: true, 4: true, 5: true }; F.state.open = 6; F.state.view = "steps";
  F.draw();
  return { win, F, d: win.document, text: () => win.document.getElementById("zf-sec6").textContent as string, stop: () => { if (F.pay.timer) clearInterval(F.pay.timer); } };
}

function deferred(): { hold: () => Promise<Reply>; release: (r: Reply) => void } {
  let resolve!: (r: Reply) => void;
  const p = new Promise<Reply>((r) => (resolve = r));
  return { hold: () => p, release: (r: Reply) => resolve(r) };
}

const CHECK_FAILED = "The payment status could not be checked just now.";
const CLAIM = /Your payment could not be confirmed\. Please do not pay again\./;
const FAILED_CHECK: Reply = { status: 500, raw: "<html>Bad gateway</html>" };
const REFUSED_SHORT: Reply = { status: 402, body: { ok: false, noCapture: true, error: "short", message: "You need a few more credits for this game." } };
const BUY_OPEN: Reply = { status: 200, body: { ok: true, message: "Your payment window is open." } };

test("in-flight look, then a buy sets the flag: the look that fails shows the claim (words read at failure time)", async () => {
  const look = deferred();
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/buy": BUY_OPEN, "POST /pay/check": look.hold });
  try {
    await tick();
    const poll = t.F.payCheckOnce(); // started while captureIssued is false
    await t.F.payClick("buy"); await tick();
    expect(t.F.pay.captureIssued).toBe(true);
    look.release(FAILED_CHECK); await poll; await tick();
    expect(t.text()).toMatch(CLAIM);
    expect(t.text()).not.toContain(CHECK_FAILED);
  } finally { t.stop(); }
});

test("in-flight look, then a refused pay restores the flag to false: the look that fails shows the neutral words", async () => {
  const look = deferred();
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/pay": REFUSED_SHORT, "POST /pay/check": look.hold });
  try {
    await tick();
    const poll = t.F.payCheckOnce();
    await t.F.payClick("pay"); await tick();
    expect(t.F.pay.captureIssued).toBe(false);
    look.release(FAILED_CHECK); await poll; await tick();
    expect(t.text()).toContain(CHECK_FAILED);
    expect(t.text()).not.toMatch(CLAIM);
  } finally { t.stop(); }
});

test("a look still in flight when payStop runs writes nothing", async () => {
  const look = deferred();
  const t = boot({ "GET /pay/quote": { status: 200, body: Q_ENOUGH }, "POST /pay/check": look.hold });
  try {
    await tick();
    t.F.pay.note = "SENTINEL";
    const poll = t.F.payCheckOnce();
    t.F.payStop();
    look.release(FAILED_CHECK); await poll; await tick();
    expect(t.F.pay.note).toBe("SENTINEL");
  } finally { t.stop(); }
});
