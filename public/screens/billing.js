// Billing: three blocks across all games. "To pay" (a game that is published but not paid, with Pay and a link for the finance team), "Paid" (what, how much, when, who paid, the invoice),
// "Your credit". Money is shown per currency and never added across currencies. One sentence on refunds and one on who takes the payment, each once. The whole list can be downloaded as a CSV.
import { el, clear } from "../core/dom.js";
import { withColor, button, whenText, openGame, emptyNote, copyText, copyPayLink, payLinkText, toast } from "./ui.js";
import { gamesFailedLine, payError } from "../core/errors.js";
import { detailsFold } from "./nextgame.js";
import { savedCurrency, saveCurrency } from "../core/currency.js";

/** the one refund sentence (owner, 28 Dec 2026, "All say credits"; it replaced the D-06 sentence of 23 Dec 2026); functions/_lib/cancel-credit.ts holds the same words */
export const NO_REFUND = "If a paid game is cancelled before its start, the payment comes back as Moneypenny Credits in the same currency, valid for at least 365 days from the day of cancellation; a wrong or double charge is refunded in full.";
export const PAYEE = "Payment is taken by IT Services by Rajat Agarwal through Razorpay. Invoices and receipts name IT Services by Rajat Agarwal as the seller.";
export const CREDIT_WORDS = "Credit is used automatically when you pay for a game: the payment step shows it and takes it off the price.";
/** 0.4.12: the console's server tells only the credit's worth in rupees and in US$ (Moneypenny's quote); it holds no word for the currency the game was paid in, so none is claimed */
export const CREDIT_CURRENCY = "A US$ credit is shown in US$ and a rupee credit in rupees. Credit is valid for 365 days, only in the currency it was paid in.";
/** the Moneypenny credit as the real server sends it: { credits, usd: "51.00", inrMinor } */
export const creditShown = (mc) => {
  const bc = mc.byCurrency; // 0.4.14: only when Moneypenny told how the credits split by currency; then a US$ credit is never printed as rupees
  if (bc && typeof bc === "object") {
    const usd = Number(bc.USD) || 0, inr = (Number(bc.INR) || 0) + (Number(bc.none) || 0);
    if (usd > 0 && inr <= 0) return money(usd, "USD"); // US$ credits are US cents-of-credit: 4300 credits = US$ 43
    if (usd > 0) return money(usd, "USD") + ` and ${inr.toLocaleString("en-IN")} credits in rupees`;
    return money(mc.inrMinor, "INR"); // only rupee credits: rupees, no US$ figure
  }
  return money(mc.inrMinor, "INR") + (Number.isFinite(Number(mc.usd)) && !(bc && Number(bc.USD) > 0) ? ` (${money(Math.round(Number(mc.usd) * 100), "USD")})` : "");
};
const SYMBOL = { INR: "₹", USD: "US$ " };
const PAYER = { organizer: "you", host: "a Host", cohost: "a Co-host", link: "a finance link" };
export const money = (minor, currency) => (SYMBOL[currency] || currency + " ") + (minor / 100).toLocaleString(currency === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 });
const dayText = (ms) => new Date(ms).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
/** the number printed on an invoice link: the last 8 letters of its id */
export const invoiceNo = (path) => "inv_" + String(path || "").slice(-8);

/** 0.4.14: a game paid through the console with Moneypenny Credits has no money amount in the game's own books (0): say how it was paid, never "Rs 0" */
export const PAID_WITH_CREDITS = "Paid with Moneypenny Credits";
export const paidAmountText = (r) => (Number(r.amountMinor) === 0 ? PAID_WITH_CREDITS : money(r.amountMinor, r.currency));
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
/** the paid list as a CSV text for the finance team (game, date, what, amount, currency, paid by, invoice number) */
export function billingCsv(rows, names = {}) {
  const head = ["Game", "Game name", "Date", "What", "Amount", "Currency", "Status", "Paid by", "Invoice"];
  const lines = rows.map((r) => [names[r.game] || r.game, r.gameName, new Date(r.tsMs).toISOString().slice(0, 10), r.what, Number(r.amountMinor) === 0 ? "" : (r.amountMinor / 100).toFixed(2), Number(r.amountMinor) === 0 ? "Credits" : r.currency, r.status, PAYER[r.paidBy] || r.paidBy, r.invoice ? invoiceNo(r.invoice) : ""]);
  return [head, ...lines].map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
export function downloadCsv(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name;
  document.body.append(a); a.click(); a.remove();
}

/** 0.4.11: INR or US$ for the payment page that Pay (and Copy Payment Link) opens. Nothing chosen = the visitor's country decides (₹ in India, US$ elsewhere). The choice is kept for this browser session. */
function currencySwitch() {
  const wrap = el("p", { class: "hintline", id: "bill-cur", role: "group", "aria-label": "Currency for the payment" }, "Pay in: ");
  const mk = (code, label) => { const btn = button(label, { sm: true, label: `Pay in ${label}`, onclick: () => { if (saveCurrency(code)) mark(); } }); btn.dataset.cur = code; return btn; };
  const mark = () => { const c = savedCurrency(); for (const x of wrap.querySelectorAll("button")) x.setAttribute("aria-pressed", String(x.dataset.cur === c)); };
  wrap.append(mk("INR", "₹ INR"), " ", mk("USD", "US$"), el("span", { text: " Not chosen: your country's own currency." }));
  mark();
  return wrap;
}

export async function renderBilling(outlet, ctx) {
  const { api, names, colors } = ctx;
  clear(outlet);
  const body = el("div", { id: "bill-body" }, el("p", { class: "hintline", text: "One moment." }));
  outlet.append(el("div", { class: "wrap" }, el("div", { class: "page" }, el("h1", { text: "Billing" }), el("p", { class: "lead", text: NO_REFUND }), el("p", { class: "hintline", id: "bill-payee", text: PAYEE }), body)));
  const [games, bill, mnp] = await Promise.all([api.listGames(), api.billing(), api.payCredits ? api.payCredits().catch(() => ({ ok: false, returned: [], credit: null })) : { ok: false, returned: [], credit: null }]);
  clear(body);
  const failed = [...new Set([...games.failed, ...bill.failed])];
  if (failed.length) body.append(el("p", { class: "banner", role: "status", text: gamesFailedLine(failed.map((id) => names[id] || id)) }));

  const toPay = games.rows.filter((g) => g.status === "waiting_payment" && g.role === "organizer"); // only the organizer pays; a helper is never asked
  body.append(el("h2", { class: "sechead", text: "To pay" }));
  if (!toPay.length) body.append(emptyNote("Nothing to pay.", "A game that waits for payment shows here."));
  else body.append(currencySwitch(), el("ul", { class: "list", id: "bill-topay" }, toPay.map((g) => withColor(el("li", { dataset: { game: g.game, eid: g.eid } }, el("div", { class: "what" }, el("b", { text: g.name }), el("span", { text: `${names[g.game] || g.game} · ${whenText(g.startMs)}` })),
    el("span", { class: "statusword", dataset: { status: "pending" }, text: "Payment waiting" }),
    el("div", { class: "btns" }, button("Pay", { main: true, sm: true, label: `Pay for ${g.name}`, onclick: () => openGame(ctx, g, "pay") }), payLinkText(ctx, g)),
    detailsFold(el("p", { class: "gid", text: "Game ID " + g.eid }),
      button("Copy Payment Link", { sm: true, label: `Copy a payment link for ${g.name} to send to your finance team`, onclick: () => copyPayLink(ctx, g) }))), colors[g.game] || "#0B3D91"))));

  const paid = bill.rows.filter((r) => r.status === "paid");
  body.append(el("h2", { class: "sechead", text: "Paid" }));
  if (!paid.length) body.append(emptyNote("No payments yet.", "Your receipts and invoices will show here."));
  else {
    body.append(el("details", { class: "donebox", dataset: { collapsed: "paid" } }, el("summary", { text: `Paid (${paid.length}): show` }), el("ul", { class: "list", id: "bill-paid" }, paid.map((r) => {
      const origin = api.byId[r.game]?.origin;
      const good = r.invoice && origin && /^\/api\/invoice\/inv_[0-9a-f]{32}$/.test(r.invoice);
      return el("li", { dataset: { game: r.game, eid: r.eid } },
        el("div", { class: "what" }, el("b", { text: r.gameName }), el("span", { text: `${names[r.game] || r.game} · ${dayText(r.tsMs)} · paid by ${PAYER[r.paidBy] || r.paidBy}${good ? " · " + invoiceNo(r.invoice) : ""}` })),
        el("span", { class: "amt", text: paidAmountText(r) }),
        good ? el("a", { class: "btn sm", href: origin + r.invoice, target: "_blank", rel: "noopener", "aria-label": `Download the invoice for ${r.gameName}`, text: "Download invoice" }) : null);
    }))));
    body.append(el("p", {}, button("Download the list as CSV", { sm: true, onclick: () => downloadCsv("payments.csv", billingCsv(paid, names)) })));
  }

  body.append(el("h2", { class: "sechead", text: "Your credit" }));
  const mc = mnp && mnp.ok ? mnp.credit : null, back = mnp && mnp.ok ? mnp.returned : [];
  if (!bill.credits.length && !mc) body.append(emptyNote("No credit.", "Credit appears here when a paid game is cancelled."));
  else body.append(el("p", { class: "hintline", id: "bill-credit-words", text: CREDIT_WORDS + " " + CREDIT_CURRENCY }), el("ul", { class: "list", id: "bill-credit" }, [
    ...(mc ? [el("li", { id: "bill-mnp-credit", dataset: { game: "moneypenny" } },
      el("div", { class: "what" }, el("b", { text: "Your Moneypenny Credits" }), el("span", { text: back.length ? `Came back from ${back.length} cancelled game${back.length === 1 ? "" : "s"}` : "" }),
        ...back.map((r) => el("span", { class: "backline", text: `${names[r.game] || r.game}: ${r.validUntilMs ? `valid until ${dayText(r.validUntilMs)}` : "valid for 365 days from the cancellation date"}` }))), // the returned credit's own date from Moneypenny, never the account's soonest date (audit 047-B M2)
      el("span", { class: "amt", text: creditShown(mc) }),
      el("a", { class: "btn sm", href: "#/create", text: "Use it for a new game" }))] : []),
    ...bill.credits.map((c) => el("li", { dataset: { game: c.game } },
    el("div", { class: "what" }, el("b", { text: names[c.game] || c.game }), el("span", { text: `Valid until ${dayText(c.expiresMs)}` })),
    el("span", { class: "amt", text: money(c.balanceMinor, c.currency) }),
    el("a", { class: "btn sm", href: "#/create", text: "Use it for a new game" })))]));
}
