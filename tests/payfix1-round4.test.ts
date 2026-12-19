// PAY-FIX-1 round 4 (A3 M-CC-1, B3 C-1): behaviour tests of the shared pay step with the NETWORK failing.
// The harness below is the same as tests/pay-step.test.ts (copied, not imported). A handler that throws makes fetch reject, which is a
// network failure as far as zc-flow.js is concerned. Run: bun test --isolate tests/payfix1-round4.test.ts (CI runs all of tests/).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

const src = readFileSync(join(import.meta.dir, "../packages/game-pack/zc-flow.js"), "utf8");
const BASE = "http://localhost:8123";
const Q_SHORT = { ok: true, game: "bingo", item: "250", label: "Moneypenny", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 2000, usd: "20.00", inrMinor: 140000 }, short: { credits: 3000, usd: "30.00", inrMinor: 210000 }, enough: false };
const Q_ENOUGH = { ...Q_SHORT, balance: { credits: 6000, usd: "60.00", inrMinor: 420000 }, short: { credits: 0, usd: "0.00", inrMinor: 0 }, enough: true };
function bare(): any { const w: any = new Window({ url: "http://localhost/zc.html?flow=new" }); w.document.body.innerHTML = '<main id="app"></main>'; new Function("window", "document", "location", "fetch", src)(w, w.document, w.location, async () => ({})); return w; }
const tick = () => new Promise((r) => setTimeout(r, 15));

function boot(script: Record<string, (init: any) => any>, o: { descriptor?: string } = {}) {
  const log: Array<{ url: string; method: string; credentials?: string; body?: any }> = [];
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=WAIT001&console=" + encodeURIComponent(BASE) });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.open = () => ({ location: { href: "" }, close() {} });
  const fakeFetch = async (url: string, init: any = {}) => {
    const u = new URL(url), key = (init.method || "GET") + " " + u.pathname;
    log.push({ url: u.origin + u.pathname, method: init.method || "GET", credentials: init.credentials, body: init.body ? JSON.parse(init.body) : undefined });
    const h = script[key];
    const out = h ? h(init) : { status: 404, body: { ok: false } };
    return { ok: out.status < 400, status: out.status, json: async () => out.body };
  };
  const descriptor = o.descriptor ?? 'window.ZFLOW_GAME = { brand: "Game X", payGame: "bingo", consoleOrigin: "https://console.example" };';
  new Function("window", "document", "location", "fetch", descriptor + "\n" + src)(win, win.document, win.location, fakeFetch);
  const F = win.ZFLOW;
  F.state.raw = { cap: 250 }; F.state.info = { published: true, paid: false }; F.state.done = { 1: true, 2: true, 3: true, 4: true, 5: true }; F.state.open = 6; F.state.view = "steps";
  F.draw();
  return { win, F, d: win.document, log, text: () => win.document.getElementById("zf-sec6").textContent as string, stop: () => { if (F.pay.timer) clearInterval(F.pay.timer); } };
}

const quoteOk = (q: any) => ({ "GET /pay/quote": () => ({ status: 200, body: q }) });
const unclearWords = /Your payment could not be confirmed\. Please do not pay again\./;
const NOT_TAKEN = /nothing has been taken from you/;

test("R4-C1 credits cover the game: pressing Pay with the network down shows the unclear words, never 'nothing has been taken'", async () => {
  const t = boot({ ...quoteOk(Q_ENOUGH), "POST /pay/pay": () => { throw new Error("network down"); } });
  try {
    await tick();
    t.d.getElementById("zf-payprimary").click(); await tick(); await tick();
    const s = t.text();
    expect(s).toMatch(unclearWords);
    expect(s).not.toMatch(NOT_TAKEN);
  } finally { t.stop(); }
});

test("R4-C2 short of credits: Buy now with the network down shows the unclear words (buy can capture)", async () => {
  const t = boot({ ...quoteOk(Q_SHORT), "POST /pay/buy": () => { throw new Error("network down"); } });
  try {
    await tick();
    t.d.getElementById("zf-buynow").click(); await tick(); await tick();
    const s = t.text();
    expect(s).toMatch(unclearWords);
    expect(s).not.toMatch(NOT_TAKEN);
  } finally { t.stop(); }
});

test("R4-C3 control: Copy payment link with the network down shows the no-claim words (round 10: a link creation issues no capture)", async () => {
  const t = boot({ ...quoteOk(Q_SHORT), "POST /pay/link": () => { throw new Error("network down"); } });
  try {
    await tick();
    t.d.getElementById("zf-copypay").click(); await tick(); await tick();
    const s = t.text();
    expect(s).toContain("Payment is not available just now. The game stays as it is.");
    expect(s).not.toMatch(unclearWords);
    expect(s).not.toMatch(NOT_TAKEN);
  } finally { t.stop(); }
});

test("R4-C4 control: the quote with the network down shows the no-claim words (round 10: a quote issues no capture)", async () => {
  const t = boot({ "GET /pay/quote": () => { throw new Error("network down"); } });
  try {
    await tick();
    expect(t.text()).toContain("Payment is not available just now. The game stays as it is.");
    expect(t.text()).not.toMatch(unclearWords);
  } finally { t.stop(); }
});
