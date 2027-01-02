// Small building blocks shared by every screen in both designs. No inline styles (the page's policy forbids them): colours are set through custom properties.
import { el } from "../core/dom.js";
import { OPEN_FAILED, openError, payError } from "../core/errors.js";
import { savedCurrency } from "../core/currency.js";
import { FLAGS } from "../core/flags.js";

export const STATUS_TEXT = { draft: "Draft", waiting_payment: "Waiting for payment", ready: "Ready", playing: "Playing now", finished: "Finished", cancelled: "Cancelled", not_started: "Did not start" };
export const STATUS_CLASS = { draft: "draft", waiting_payment: "pay", ready: "ready", playing: "live", finished: "done", cancelled: "cancel", not_started: "nostart" };
export const ROLE_TEXT = { organizer: "Organizer", host: "Host", cohost: "Co-host", participant: "Participant" };

export const withColor = (node, color) => { node.style.setProperty("--c", color); return node; };
export const chip = (status) => el("span", { class: "chip " + (STATUS_CLASS[status] || ""), text: STATUS_TEXT[status] || "" });
export const roleChip = (role) => el("span", { class: "role", text: ROLE_TEXT[role] || role });
export const button = (text, o = {}) => el("button", { type: "button", class: "btn" + (o.main ? " main" : "") + (o.gold ? " gold" : "") + (o.sm ? " sm" : "") + (o.danger ? " danger" : ""), title: o.title, "aria-label": o.label, onclick: o.onclick, disabled: o.disabled }, text);
export const link = (text, href, cls = "btn sm") => el("a", { class: cls, href }, text);
export const emptyNote = (title, text) => el("div", { class: "calmempty" }, el("b", { text: title }), el("br"), text);

const IST = { timeZone: "Asia/Kolkata" };
/** "Fri 31 Oct, 4:00 pm IST" - one place so every screen writes a time the same way */
export function whenText(ms) {
  if (ms == null) return "Not scheduled yet";
  const d = new Date(ms), day = d.toLocaleDateString("en-GB", { ...IST, weekday: "short", day: "numeric", month: "short" });
  const t = d.toLocaleTimeString("en-US", { ...IST, hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");
  const mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!mine || mine === "Asia/Kolkata" || mine === "Asia/Calcutta") return `${day}, ${t} IST`;
  const own = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");
  return `${day}, ${t} IST (${own} your time)`;
}
export const paidText = (g) => (g.payment.state === "paid" ? (g.payment.amountMinor != null ? "Paid" : "Paid") : g.payment.state === "free" ? "Nothing to pay" : g.payment.state === "waiting" ? "Waiting for payment" : g.payment.state === "credit" ? "Paid from credit" : "Not paid yet");

/** a calm message at the bottom of the screen for a few seconds (not an alert box) */
export function toast(text) {
  const t = el("div", { class: "toast", role: "status", text });
  document.body.append(t);
  setTimeout(() => t.remove(), 4500);
}

/** a Yes / No panel inside the page (never the browser's own box). Shown in `host`; resolves true on Yes, false on No. */
export function confirmPanel(host, text, yes = "Yes", no = "No") {
  return new Promise((done) => {
    const close = (v) => { panel.remove(); done(v); };
    const yesBtn = button(yes, { danger: true, onclick: () => close(true) }), noBtn = button(no, { onclick: () => close(false) });
    const panel = el("div", { class: "confirm", role: "alertdialog", "aria-modal": "true", "aria-label": text, onkeydown: (e) => { if (e.key === "Escape") close(false); } }, el("p", { text }), el("div", { class: "btns" }, noBtn, yesBtn));
    host.append(panel); noBtn.focus();
  });
}

/** hand over to a game's own page: the console asks the game for a one-time address and goes there (the game checks it; the console never opens a game by itself) */
const opening = new WeakSet(); // one tap opens the game once: a second tap while the first is still working is ignored
export async function openGame(ctx, g, target) {
  if (opening.has(g)) return false;
  opening.add(g);
  try { return target === "pay" ? await payGame(ctx, g) : await openGameOnce(ctx, g, target); } finally { opening.delete(g); }
}
/** 0.4.11: Pay never goes to the game (the game only sends the person back to the console, so the two pages sent each other round in a circle, and the game has no payment window of its own).
 *  The console makes its own payment page for this game (the same page "Copy Payment Link" gives) and opens it here: the secure payment window opens on top of that console page. */
export const PAY_EMAIL_KEY = "cg-pay-email"; // the organizer's own sign-in e-mail, kept for this tab so the payment page can fill it in (never in the address)
/** The sizes a game is sold in (the same eight as PRICE_TABLE in functions/_lib/pay-core.ts; a test keeps them equal). A game for 50 people is paid as
 *  the 100 size: asking for "50" made the game answer "the size of this game has changed" and no price was shown, so it could not be paid for. */
export const PAID_SIZES = [100, 250, 500, 750, 1000, 2500, 5000, 10000];
export function paySize(g) {
  const people = Number(g.upgradeTo || g.cap || 0);
  return people > 0 ? String(PAID_SIZES.find((p) => p >= people) ?? people) : "";
}
async function payGame(ctx, g) {
  // With the console's payment screen switched on (core/flags.js), Pay opens it: it can also spend the organizer's credits. "Copy payment link" is unchanged.
  const size = paySize(g);
  if (FLAGS.payScreen && size) { location.hash = `#/pay/${g.game}/${g.eid}/${size}`; return true; }
  const r = await ctx.api.payLink(g.game, g.eid, { item: paySize(g), currency: savedCurrency() || "" });
  if (!r.ok) { toast(payError(r)); return false; }
  try { if (ctx.email) sessionStorage.setItem(PAY_EMAIL_KEY, ctx.email); } catch { /* the person types it instead */ }
  (ctx.go || ((u) => location.assign(u)))(r.url);
  return true;
}
async function openGameOnce(ctx, g, target) {
  const r = await ctx.api.handoff(g.game, { eid: g.eid, target: target || (g.role === "organizer" ? "organizer" : "host") });
  if (!r.ok) { toast(openError(r, (ctx.names && ctx.names[g.game]) || "That game")); return false; }
  (ctx.go || ((u) => location.assign(u)))(r.url);
  return true;
}

/** put a text on the clipboard; when the browser will not allow it, show it in a box the person can copy by hand. Returns true when copied. */
/** 0.4.12: "copy payment link": the same console route as 0.4.11 (api.payLink -> POST /pay/link), the console /pay/<token> address goes to the clipboard (a box to copy from when the clipboard is blocked), a kind line says so.
 *  One tap makes one link (a second tap while it works is ignored); the currency is the one chosen on the page (rupees or US$), else the country decides. */
const copying = new WeakSet();
export async function copyPayLink(ctx, g) {
  if (copying.has(g)) return false;
  copying.add(g);
  try {
    const r = await ctx.api.payLink(g.game, g.eid, { item: paySize(g), currency: savedCurrency() || "" });
    if (!r.ok) { toast(r.message || (r.error === "no-key" ? payError(r) : "The system could not make the link just now. Please ask for help.")); return false; }
    const done = await copyText(r.url, ctx);
    toast(done ? "Link copied. Whoever opens it can pay for this game." : "Link ready. Copy it from the box.");
    return true;
  } finally { copying.delete(g); }
}
/** the small hyperlink-style text under or beside a Pay button */
export const payLinkText = (ctx, g) => el("button", { type: "button", class: "linklike", "aria-label": `Copy a payment link for ${g.name}`, dataset: { copyPaylink: g.eid }, onclick: () => copyPayLink(ctx, g) }, "copy payment link");
export async function copyText(text, ctx) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  const box = el("input", { type: "text", readonly: true, value: text, "aria-label": "The link to copy", class: "copybox" });
  document.body.append(box); box.focus(); box.select();
  setTimeout(() => box.remove(), 20000);
  return false;
}
