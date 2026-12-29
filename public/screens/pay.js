// The console's payment screen (P7): #/pay/<game>/<game id>/<size>. One switch: FLAGS.payScreen (on since 29 Dec 2026); Pay opens it (screens/ui.js).
// The order (Moneypenny credits, payee IT Services by Rajat Agarwal, ₹ or US$), the result, and the invoice. Every number is Moneypenny's answer through /pay/quote;
// nothing here knows a price. The money words and the "a capture may have been made" rules are those of the game's pay step (packages/game-pack/zc-flow.js, WO-07).
import { el, clear } from "../core/dom.js";
import { PAYEE, NO_REFUND, invoiceNo, paidAmountText } from "./billing.js";
import { savedCurrency, saveCurrency, currencyLabel } from "../core/currency.js";

/** the same sentences as functions/_lib/pay-core.ts MSG.claim and pay-link.js (a test keeps them equal) */
export const CLAIM = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.";
export const NOTNOW = "Payment is not available just now. The game stays as it is.";
export const PAID = "Thank you. The game is paid and ready.";
export const WINDOW_OPEN = "The secure payment window is open. This page updates by itself when the payment arrives.";
export const CHECK_FAILED = "The payment status could not be checked just now. Please open this page again in a few minutes.";
export const NO_INVOICE = "No invoice is listed for this game yet. Invoices and receipts show in Billing.";
const POLL_MS = 15000, POLLS = 80; // 20 minutes, as the game's pay step

const num = (n) => Number(n).toLocaleString("en-IN");
/** what an amount is worth, in the one currency chosen */
export const worthText = (w, cur) => (cur === "USD" ? "US$ " + Number(w.usd).toFixed(2) : "₹" + (Number(w.inrMinor) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
const credits = (w, cur) => `${num(w.credits)} Moneypenny credits (${worthText(w, cur)})`;

let live = null; // the one payment screen in use: a redraw of the page (laptop <-> phone) keeps it, leaving the address ends it

export function renderPay(outlet, ctx, want) {
  const key = [want.game, want.eid, want.item].join("/");
  if (live && live.key === key && live.api === ctx.api) return live.attach(outlet);
  live?.stop();
  live = session(key, ctx, want);
  return live.attach(outlet);
}

function session(key, ctx, { game, eid, item }) {
  const { api, names } = ctx;
  const capKey = "zf-cap:" + eid; // "a capture may have been made": kept for this tab only (nothing more is left on the device, as the cookie question says), so a reload never shows "not available" after money may have moved
  const kept = () => { try { return sessionStorage.getItem(capKey) === "1"; } catch { return false; } };
  const keep = (on) => { s.capture = on; try { if (on) sessionStorage.setItem(capKey, "1"); else sessionStorage.removeItem(capKey); } catch { /* page memory only */ } };
  const s = { cur: savedCurrency(), q: null, loading: true, err: "", signIn: false, note: "", paid: false, invoice: undefined, busy: false, waiting: false, capture: false, frame: null, windowDone: false, gone: false, unsure: false, pollNote: false };
  s.capture = kept();
  let box = null, timer = null, listener = null;

  const closeFrame = () => { document.getElementById("pay-overlay")?.remove(); if (listener) { window.removeEventListener("message", listener); listener = null; } };
  const stopWatch = () => { if (timer) clearInterval(timer); timer = null; s.waiting = false; };
  function stop() { s.gone = true; stopWatch(); closeFrame(); window.removeEventListener("hashchange", left); if (live && live.key === key) live = null; }
  // While the payment window is open the screen is kept, so a Back press does not close a payment half way; it ends when the window does.
  const here = () => location.hash.startsWith("#/pay/" + key);
  const windowOpen = () => !!document.getElementById("pay-overlay");
  const left = () => { if (!here() && !windowOpen()) stop(); };
  const shut = () => { closeFrame(); if (here()) draw(); else stop(); }; // closed by the person, unpaid
  window.addEventListener("hashchange", left);

  const ask = () => ({ game, eid, item, ...(s.q?.price?.credits ? { price: s.q.price.credits } : {}), ...(s.cur || s.q?.currency ? { currency: s.cur || s.q.currency } : {}) });
  const call = (method, path, body) => api.payScreen(method, path, body);

  /** the words on top: what was said, or the claim words while a payment is unclear or waiting with no window opened by this visit (a reload, or coming back) */
  const noteNow = () => s.note || (s.unsure || (s.waiting && !s.frame) ? CLAIM : "");

  async function load() {
    s.loading = true; s.err = ""; s.signIn = false; draw();
    const r = await call("GET", `/pay/quote?game=${encodeURIComponent(game)}&eid=${encodeURIComponent(eid)}&item=${encodeURIComponent(item)}${s.cur ? "&currency=" + s.cur : ""}`);
    if (s.gone) return;
    s.loading = false;
    if (r.status === 200 && r.j?.ok) {
      if (r.j.paid) return paid();
      s.q = r.j;
      if (r.j.waiting) { keep(true); if (!s.waiting) watch(); }
    } else { s.q = null; s.err = s.capture ? CLAIM : r.j?.message || NOTNOW; s.signIn = r.status === 401; }
    draw();
  }

  async function paid() {
    keep(false); stopWatch(); closeFrame(); s.paid = true; s.note = ""; s.unsure = false; s.loading = false; s.invoice = undefined; draw();
    let row = null;
    try { row = (await api.billing()).rows.find((x) => x.game === game && x.eid === eid && x.status === "paid") || null; } catch { /* the Billing line is shown */ }
    if (s.gone) return;
    s.invoice = row; draw();
  }

  async function check() {
    const r = await call("POST", "/pay/check", ask());
    if (s.gone || s.paid || !s.waiting) return;
    if (r.j?.paid) return paid();
    if (!(r.status >= 200 && r.status < 300 && r.j?.ok)) { s.note = s.capture ? CLAIM : CHECK_FAILED; s.pollNote = true; draw(); }
    else if (s.pollNote && !s.windowDone) { s.note = ""; s.pollNote = false; draw(); } // a later good check takes a failed check's words away, unless a payment window finished
  }
  function watch() {
    stopWatch(); s.waiting = true; let n = 0;
    timer = setInterval(() => { if (++n > POLLS) { stopWatch(); s.note = s.capture ? CLAIM : CHECK_FAILED; draw(); return; } check(); }, POLL_MS);
  }

  /** the secure payment window opens on top of this page (a frame), so nobody leaves the console */
  function openFrame(frame) {
    closeFrame(); s.frame = frame; s.windowDone = false;
    const f = el("iframe", { id: "pay-iframe", title: "Secure payment", src: frame.url, allow: "payment" });
    document.body.append(el("div", { id: "pay-overlay", class: "overlay", role: "dialog", "aria-modal": "true", "aria-label": "Secure payment" },
      el("div", { class: "frame" }, el("button", { type: "button", class: "btn", id: "pay-close", onclick: shut, text: "Close" }), f)));
    let sent = false;
    listener = async (ev) => {
      if (ev.source !== f.contentWindow || ev.origin !== frame.origin || !ev.data) return;
      const m = ev.data.t;
      if (m === "ready" && !sent) { sent = true; f.contentWindow.postMessage({ t: "open", opts: frame.opts }, frame.origin); }
      else if (m === "paid") {
        closeFrame(); s.windowDone = true; s.note = CLAIM; draw(); // after a payment window, only the payment-claim sentence until the server says paid
        const r = await call("POST", "/pay/confirm", { ...ask(), orderId: frame.orderId, resp: ev.data.resp });
        if (s.gone || s.paid) return;
        if (r.j?.paid) return paid();
        s.note = r.j?.message || CLAIM; watch(); draw();
      } else if (m === "failed") { closeFrame(); s.windowDone = true; s.note = CLAIM; watch(); draw(); } // a failed window proves neither a payment nor none
      else if (m === "dismissed") shut();
    };
    window.addEventListener("message", listener);
  }

  /** "Check again" under the claim words: asks whether the game is paid; only a clear "not paid, nothing waiting" with no finished window lets the buttons work again */
  async function recheck() {
    const r = await call("POST", "/pay/check", ask());
    if (s.gone || s.paid) return;
    if (r.j?.paid) return paid();
    if (r.status >= 200 && r.status < 300 && r.j?.ok && !r.j.pending && !s.windowDone) { s.unsure = false; s.note = ""; }
    await load();
  }

  async function press(which) {
    if (s.busy) return; // one press starts one payment
    const earlier = s.capture, body = ask();
    s.busy = true; s.note = ""; keep(true); draw();
    const r = await call("POST", which === "pay" ? "/pay/pay" : "/pay/buy", body);
    s.busy = false;
    if (s.gone) return;
    if (r.j?.paid) return paid();
    if (which === "buy" && r.j?.ok && r.j.frame) { s.note = ""; openFrame(r.j.frame); watch(); draw(); return; }
    // noCapture: the console says it refused the press before anything was sent to Moneypenny
    const refused = !!r.j && !r.j.ok && r.j.noCapture === true;
    if (refused) keep(earlier);
    s.note = refused && earlier ? CLAIM : r.j?.message || CLAIM;
    if (r.j?.pending) watch();
    const note = s.note;
    await load(); // any unpaid answer: fresh figures; the note stays
    if (!s.gone && !s.paid) { s.unsure = !refused && note === CLAIM; s.note = s.q ? note : ""; draw(); }
  }

  function setCur(c) { if (c === s.q?.currency) return; s.cur = c; saveCurrency(c); s.q = null; load(); }

  const line = (dt, dd, id) => [el("dt", { text: dt }), el("dd", { id, text: dd })];
  function order() {
    const q = s.q, cur = q.currency;
    const sw = el("p", { class: "btns", id: "pay-cur", role: "group", "aria-label": "Currency for the payment" }, "Pay in: ",
      ["INR", "USD"].map((c) => el("button", { type: "button", class: c === cur ? "btn sm main" : "btn sm", dataset: { cur: c }, "aria-pressed": String(c === cur), onclick: () => setCur(c), text: currencyLabel(c) })));
    return [
      el("h2", { class: "sechead", text: "The order" }),
      el("dl", { id: "pay-order" },
        line("Game", names[game] || q.gameName || game), line("Game ID", eid), line("Size", `Up to ${num(item)} people`),
        line("Cost of this game", credits(q.price, cur), "pay-cost"),
        line("Your Moneypenny credits for this game", `${num(q.balance.credits)} credits`, "pay-have"),
        line("Moneypenny Credits needed", num(q.price.credits), "pay-mcn"),
        q.enough ? null : line("You need to pay", worthText(q.short, cur), "pay-due"),
        q.enough ? null : line("Credits to buy", credits(q.short, cur), "pay-need"),
        line("Paid to", "IT Services by Rajat Agarwal")),
      sw,
      el("p", { class: "hintline", id: "pay-payee", text: PAYEE }),
      el("p", { class: "hintline", text: NO_REFUND }),
      el("p", { class: "btns" }, el("button", { type: "button", class: "btn main", id: q.enough ? "pay-now" : "pay-buy", disabled: s.busy || s.waiting || noteNow() === CLAIM, onclick: () => press(q.enough ? "pay" : "buy"), text: q.enough ? "Pay with your credits" : "Buy credits and pay" })),
    ];
  }

  function result() {
    const r = s.invoice, origin = r && api.byId[game]?.origin;
    const good = r?.invoice && origin && /^\/api\/invoice\/inv_[0-9a-f]{32}$/.test(r.invoice);
    return [
      el("h2", { class: "sechead", text: "Paid" }),
      el("p", { class: "banner", id: "pay-done", role: "status", text: PAID }),
      el("h2", { class: "sechead", text: "Invoice" }),
      s.invoice === undefined ? el("p", { class: "hintline", text: "One moment." })
        : good ? el("p", { id: "pay-invoice" }, `${r.gameName}: ${paidAmountText(r)}, ${invoiceNo(r.invoice)}. `, el("a", { class: "btn sm", href: origin + r.invoice, target: "_blank", rel: "noopener", text: "Download invoice" }))
          : el("p", { class: "hintline", id: "pay-noinvoice", text: NO_INVOICE }),
      el("p", { class: "btns" }, el("a", { class: "btn sm", href: "#/billing", text: "Billing" }), " ", el("a", { class: "btn sm", href: "#/mygames", text: "My games" })),
    ];
  }

  function draw() {
    if (!box || s.gone) return;
    clear(box);
    const note = noteNow();
    const parts = s.paid ? result() : [
      note && !(!s.q && !s.loading && note === s.err) ? el("p", { class: "banner", id: "pay-note", role: "status", text: note }) : null, // never the same sentence twice
      // AUD-CON-03: once the payment window finished, no "window is open" line and no reopen button beside "do not pay again"
      s.waiting && !s.windowDone && s.frame ? el("p", { class: "hintline", id: "pay-wait", role: "status" }, windowOpen() ? WINDOW_OPEN + " " : "", el("button", { type: "button", class: "btn sm", id: "pay-again", onclick: () => { openFrame(s.frame); draw(); }, text: "Open the payment window again" })) : null,
      note === CLAIM && !s.waiting && s.q ? el("p", {}, el("button", { type: "button", class: "btn sm", id: "pay-recheck", onclick: recheck, text: "Check again" })) : null,
      s.q ? order() : s.loading ? el("p", { class: "hintline", text: "Checking your credits." }) : [
        el("p", { class: "banner", id: "pay-err", role: "status", text: s.err }),
        s.signIn ? el("p", {}, el("a", { class: "btn sm", href: "#/home", text: "Sign in" })) : null,
        el("p", {}, el("button", { type: "button", class: "btn sm", id: "pay-retry", onclick: load, text: "Check again" })),
      ],
    ];
    box.append(...parts.flat().filter(Boolean));
  }

  const started = () => (names[game] && /^[A-Za-z0-9_-]{4,40}$/.test(eid || "") && /^\d{1,6}$/.test(item || ""));
  let loaded = false;
  function attach(outlet) {
    clear(outlet);
    box = el("div", { id: "pay-body" });
    outlet.append(el("div", { class: "wrap" }, el("div", { class: "page" }, el("h1", { text: "Payment" }), box)));
    if (!started()) { box.append(el("p", { class: "banner", id: "pay-err", role: "status", text: "This game could not be found. Please open it from My games." })); return Promise.resolve(); }
    if (loaded) { draw(); return Promise.resolve(); }
    loaded = true;
    return load();
  }
  return { key, api, attach, stop };
}
