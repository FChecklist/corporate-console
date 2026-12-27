import { showVersion } from "/core/version.js";
// The page a payee opens from the organizer's "Copy payment link". No sign-in. It shows only the amount due; the money goes into the organizer's own credits for this one game, and the game is marked paid by itself.
const t = (location.pathname.match(/\/pay\/([A-Za-z0-9_-]{20,80})$/) || [])[1] || new URLSearchParams(location.search).get("t") || "";
const $ = (id) => document.getElementById(id);
// PAY-FIX-1 (round 3, B2 CON-M1): a failed confirm (after a payment window) shows the claim words. Same words as the server (pay-core.ts MSG.claim).
const CLAIM = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support and say which game.";
const NOTNOW = "Payment is not available just now. The game stays as it is.";
// round 6 (PAY1-B5 CC-M2): the call has the same 30-second limit as the game pack payCall (zc-flow.js), so a hung request ends with failText.
// failText: the words shown when the request does not reach the server. Confirm calls pass CLAIM (a payment may have been taken).
// round 8 (A7 C-M1 class): the payee's order is not known until the server answers; a failed look or start shows the no-claim words, a failed confirm the claim words.
const call = async (method, path, body, failText = NOTNOW) => {
  // round 5 (PAY1-B4 C-M1): a reply that is not JSON (an edge error page) says nothing about the outcome, so it gets failText, like a network error.
  try { const r = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined }); const j = await r.json().catch(() => null); return { status: r.status, j: j && typeof j === "object" ? j : { message: failText } }; }
  catch { return { status: 503, j: { message: failText } }; }
};
const money = (d) => d.currency === "USD" ? "US$ " + (d.amountMinor / 100).toFixed(2) : (() => { const r = d.amountMinor / 100; return "₹" + r.toLocaleString("en-IN", { minimumFractionDigits: r % 1 ? 2 : 0, maximumFractionDigits: 2 }); })();
// round 7: a pending answer shows the claim words (pay-core.ts MSG.claim). Not "on its way": a pending answer is not a success.
// the secure payment window opens on top of this page (a frame): nobody leaves the console. When the money arrives this page says so by itself.
let timer = null, listener = null, windowDone = false;
const closeFrame = () => { const o = $("overlay"); if (o) o.remove(); if (listener) { window.removeEventListener("message", listener); listener = null; } };
const paidNow = () => { if (timer) clearInterval(timer); closeFrame(); $("go")?.remove(); $("mailrow")?.remove(); $("due").textContent = ""; $("title").textContent = "Paid"; $("msg").textContent = "Thank you. The game is paid and ready."; };
const POLL_MS = 20000; // the console limits each address to a few hundred looks an hour: an open tab must stay far below that (a test checks)
const watch = () => {
  if (timer) clearInterval(timer); let n = 0;
  timer = setInterval(async () => { if (++n > 180) { clearInterval(timer); return; } const r = await call("GET", "/pay/link/info?t=" + encodeURIComponent(t)); if (r.j && r.j.ok && r.j.paid === true) paidNow(); }, POLL_MS); // 0.4.14: only paid === true is paid; covered alone is not
};
const openFrame = (frame) => {
  closeFrame();
  const o = document.createElement("div"); o.id = "overlay"; o.className = "overlay"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "Secure payment");
  const box = document.createElement("div"); box.className = "frame";
  const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.id = "closeframe"; b.textContent = "Close"; b.addEventListener("click", closeFrame);
  const f = document.createElement("iframe"); f.id = "payiframe"; f.title = "Secure payment"; f.src = frame.url; f.setAttribute("allow", "payment");
  box.append(b, f); o.append(box); document.body.append(o);
  let sent = false;
  listener = async (ev) => {
    if (ev.source !== f.contentWindow || ev.origin !== frame.origin || !ev.data) return;
    const m = ev.data.t;
    if (m === "ready" && !sent) { sent = true; f.contentWindow.postMessage({ t: "open", opts: frame.opts }, frame.origin); }
    else if (m === "paid") {
      closeFrame(); windowDone = true; $("msg").textContent = CLAIM; $("go").hidden = true; // CON-03: no reopen button beside "do not pay again". WO-07 CON-03: after a payment window, only the owner sentence
      const r = await call("POST", "/pay/link/confirm", { t, orderId: frame.orderId, resp: ev.data.resp }, CLAIM);
      if (r.j && r.j.paid) return paidNow();
      // round 6 (CC-M2): a failed confirm with no message gets the unclear words; a successful answer that is not paid yet gets the pending words.
      $("msg").textContent = (r.j && r.j.message) || CLAIM; watch();
    } else if (m === "failed") { closeFrame(); windowDone = true; $("msg").textContent = CLAIM; $("go").hidden = true; watch(); } // WO-07 CON-03: the owner sentence; the page still checks the status // a failed window does not show whether a payment was made, so the page checks the status (round 5, C-M2)
    else if (m === "dismissed") closeFrame();
  };
  window.addEventListener("message", listener);
};
(async () => {
  const r = await call("GET", "/pay/link/info?t=" + encodeURIComponent(t));
  if (!r.j.ok) { $("msg").textContent = r.j.message || NOTNOW; $("helpnext").hidden = false; /* round 16: the help line appears only after the page's own look failed */ const rt = $("retry"); rt.hidden = false; rt.addEventListener("click", () => location.reload()); return; }
  $("title").textContent = "Pay for " + (r.j.gameName || "a game");
  if (r.j.covered && r.j.pending === true) { $("msg").textContent = CLAIM; watch(); return; } // WO-07 CON-06: Moneypenny says paid but the game is not told yet: never "paid and ready"; the page keeps checking
  if (r.j.covered && r.j.paid === true) { $("title").textContent = "Paid"; $("msg").textContent = "This game is already paid for. Thank you."; return; }
  if (r.j.covered) { $("msg").textContent = "Nothing is due on this link yet. Please ask the organizer to press Pay in their console."; return; } // 0.4.14: covered but not paid (the answer says nothing_due): never "already paid for"
  $("msg").textContent = "The organizer asked you to pay for this game. The game starts as soon as the payment is done.";
  $("due").textContent = "Amount due: " + money(r.j.due);
  $("mailrow").hidden = false;
  try { const k = sessionStorage.getItem("cg-pay-email"); if (k) { sessionStorage.removeItem("cg-pay-email"); if (!$("mail").value) $("mail").value = k; } } catch { /* the person types it */ } // 0.4.11: an organizer who pressed Pay in the console arrives with their own sign-in e-mail kept for this tab by the console (never in the address); a finance link opened elsewhere has none
  const go = $("go"); go.hidden = false; let last = null;
  const start = async () => {
    const email = $("mail").value.trim();
    const bad = $("mail-err"); bad.classList.add("hide"); bad.textContent = ""; $("mail").removeAttribute("aria-invalid");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { bad.textContent = "Please type your email address. The system uses it to match your payment to the right game."; bad.classList.remove("hide"); $("mail").setAttribute("aria-invalid", "true"); $("mail").focus(); return; }
    if (go.disabled) return; // one press starts one payment
    go.disabled = true;
    const s = await call("POST", "/pay/link/start", { t, email });
    go.disabled = false;
    if (s.j.ok && s.j.frame) { last = s.j.frame; $("msg").textContent = "Your secure payment window is open. This page updates by itself when the payment arrives."; openFrame(last); watch(); go.textContent = "Open the payment window again"; return; }
    if (s.j.ok && s.j.covered && s.j.pending === true) { $("due").textContent = ""; go.hidden = true; $("msg").textContent = CLAIM; watch(); return; } // WO-07 MED-2: paid at Moneypenny, game not told yet: the owner sentence, no amount, no button, keep checking
    if (s.j.ok && s.j.covered) { if (s.j.paid === true) return paidNow(); $("msg").textContent = "Nothing is due on this link yet. Please ask the organizer to press Pay in their console."; return; } // 0.4.14: covered but not paid is never "Paid"
    $("msg").textContent = s.j.message || NOTNOW;
  };
  // a window opened earlier is not opened again once the link is closed (for example the game has ended)
  const reopen = async () => {
    const s = await call("GET", "/pay/link/info?t=" + encodeURIComponent(t));
    if (s.j && s.j.error === "closed") { go.hidden = true; $("due").textContent = ""; $("msg").textContent = s.j.message || NOTNOW; return; }
    openFrame(last);
  };
  go.addEventListener("click", () => { if (last && $("mail").value.trim() === (last.opts.prefill && last.opts.prefill.email)) reopen(); else start(); });
})();
showVersion();
