// Project CORP_TAMBOLA, CHG-CORP_TAMBOLA-20261228-PAYTEST. The screen of the owner's temporary ₹1 / US$ 1 test.
// The server (/pay/test/*) decides who may run it and what is charged; this page asks, opens the same payment window a customer sees, and shows PASS or FAIL.
import { showVersion } from "/core/version.js";
const NAMES = ["Price check (quote)", "Order created", "Payment window", "Credit added", "Credit spent on the test item", "Balance back to 0", "Payment webhook received"];
const $ = (id) => document.getElementById(id);
let done = null;
const items = NAMES.map((n) => { const li = document.createElement("li"); li.textContent = "- " + n; $("steps").append(li); return li; });
const show = (list) => (list || []).forEach((s) => { items[s.n - 1].textContent = s.result + " " + NAMES[s.n - 1] + ". " + s.detail; });
const ask = async (path, body) => {
  const r = await fetch("/pay/test/" + path, { method: "POST", headers: { "content-type": "application/json", "x-console": "1" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(r.status === 404 ? "The test is off, or you are not signed in as the owner." : (j && j.message) || "No answer (" + r.status + ").");
  show(j.steps);
  return j;
};
const win = (frame) => new Promise((ok, no) => {
  const o = document.createElement("div"); o.className = "overlay"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Secure payment");
  const box = document.createElement("div"); box.className = "frame";
  const close = document.createElement("button"); close.type = "button"; close.className = "btn"; close.textContent = "Close";
  const f = document.createElement("iframe"); f.title = "Secure payment"; f.src = frame.url; f.setAttribute("allow", "payment");
  box.append(close, f); o.append(box); document.body.append(o);
  let sent = false;
  const end = (fn, v) => { o.remove(); window.removeEventListener("message", on); fn(v); };
  const on = (ev) => {
    if (ev.source !== f.contentWindow || ev.origin !== frame.origin || !ev.data) return;
    if (ev.data.t === "ready" && !sent) { sent = true; f.contentWindow.postMessage({ t: "open", opts: frame.opts }, frame.origin); }
    else if (ev.data.t === "paid") end(ok, ev.data.resp);
    else if (ev.data.t === "failed" || ev.data.t === "dismissed") end(no, new Error("The window was " + ev.data.t + "."));
  };
  close.addEventListener("click", () => end(no, new Error("The window was closed.")));
  window.addEventListener("message", on);
});
const check = async () => { await ask("confirm", done); await new Promise((r) => setTimeout(r, 5000)); await ask("webhook", done); };
const guard = async (work) => {
  for (const id of ["inr", "usd", "again", "game"]) $(id).disabled = true;
  $("msg").textContent = "Working...";
  try { await work(); $("msg").textContent = ""; } catch (e) { $("msg").textContent = e.message; }
  for (const id of ["inr", "usd", "again", "game"]) $(id).disabled = false;
  $("again").hidden = !done;
};
const run = (currency) => guard(async () => {
  done = null; items.forEach((li, i) => { li.textContent = "- " + NAMES[i]; });
  const game = $("game").value;
  const q = await ask("quote", { currency, game });
  if (q.steps[0].result !== "PASS") return;
  const s = await ask("start", { ref: q.ref, game });
  if (!s.frame) return;
  let resp;
  try { resp = await win(s.frame); } catch (e) { show([{ n: 3, result: "FAIL", detail: e.message }]); return; }
  show([{ n: 3, result: "PASS", detail: "Paid." }]);
  done = { ref: q.ref, game, orderId: s.frame.orderId, resp };
  await check();
});
$("inr").addEventListener("click", () => run("INR"));
$("usd").addEventListener("click", () => run("USD"));
$("again").addEventListener("click", () => guard(check));
showVersion();
