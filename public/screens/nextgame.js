// 0.4.12: the shared pieces of the slim game screens (My games, Home): the ONE status word, the group a game belongs to, which game is "Your next game", the "starts in ..." line,
// the big "Your next game" card and the "Details" fold-out. Pure rules first, then the small part that draws them. No inline style, no innerHTML.
import { el } from "../core/dom.js";
import { withColor, button, whenText, openGame, payLinkText } from "./ui.js";
import { rowStatus } from "../core/status.js";
import { LOGOS, FALLBACK_LOGO } from "./create.js";

/** the one plain word a card shows (the long banner and the other badges go in Details) */
export const STATUS_WORD = { draft: "Draft", pending: "Payment waiting", overdue: "Payment waiting", paid: "Ready", free: "Ready", live: "Live", completed: "Completed", cancelled: "Cancelled", deleted: "Data deleted" };
export const statusWord = (g, now = Date.now()) => (g.nextAction === "accept" ? "Invitation" : STATUS_WORD[rowStatus(g, now)] || "Draft");
const OVER = new Set(["finished", "cancelled"]); // a game that did not start is still a game to deal with, not a completed one
/** "next" = coming up or playing, "draft" = not published, "completed" = over (finished, cancelled, never started, erased) */
export const groupOf = (g, now = Date.now()) => (OVER.has(g.status) || g.erased === true ? "completed" : rowStatus(g, now) === "draft" ? "draft" : "next");
/** the game "Your next game" shows: the live game first, otherwise the nearest upcoming one. An invitation not yet answered is never picked (nothing to control yet). */
export function pickNext(rows, now = Date.now()) {
  const c = rows.filter((g) => groupOf(g, now) === "next" && g.nextAction !== "accept");
  const live = c.filter((g) => g.status === "playing").sort((a, b) => (a.startMs ?? Infinity) - (b.startMs ?? Infinity));
  if (live.length) return live[0];
  const up = c.filter((g) => g.startMs == null || g.startMs > now).sort((a, b) => (a.startMs ?? Infinity) - (b.startMs ?? Infinity));
  return up[0] || c.sort((a, b) => (a.startMs ?? Infinity) - (b.startMs ?? Infinity))[0] || null; // a late unpaid game is still the one to deal with
}
/** "Starts in 3 days", "Starts in 2 hours 5 minutes", "Live now" ... in plain words */
export function startsIn(g, now = Date.now()) {
  if (g.status === "playing") return "Live now";
  if (g.startMs == null) return "No start time yet";
  const m = Math.round((g.startMs - now) / 60000);
  if (m <= 0) return "The start time has passed";
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60, p = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (d >= 1) return "Starts in " + p(d, "day") + (h ? " " + p(h, "hour") : "");
  if (h >= 1) return "Starts in " + p(h, "hour") + (mi ? " " + p(mi, "minute") : "");
  return "Starts in " + p(mi, "minute");
}
/** who the game is for, in one line (the size, and how many have joined) */
export const forLine = (g) => `For up to ${g.cap} people${Number.isInteger(g.joined) ? `, ${g.joined} joined` : ""}${Number.isInteger(g.yourLimit) ? `, you can add up to ${g.yourLimit}` : ""}`;
export const logoOf = (id) => LOGOS[id] || FALLBACK_LOGO;
/** the "Details" fold-out: closed until the person opens it; everything the slim card does not show goes inside */
export const detailsFold = (...kids) => el("details", { class: "fold", dataset: { fold: "details" } }, el("summary", { text: "Details" }), el("div", { class: "foldbody" }, kids));

/** the big card: logo, game, name, date and time (India time), "starts in", ONE status word, who it is for, Open control room (and Pay when payment is waiting) */
export function nextCard(ctx, g, now = Date.now()) {
  const { names, colors } = ctx, st = rowStatus(g, now), mine = g.role === "organizer";
  const btns = [button("Open control room", { main: true, label: `Open the control room of ${g.name}`, onclick: () => openGame(ctx, g) })];
  if (mine && (st === "pending" || st === "overdue")) { btns.push(button("Pay", { label: `Pay for ${g.name}`, onclick: () => openGame(ctx, g, "pay") })); btns.push(payLinkText(ctx, g)); } // the 0.4.11 pay-link path
  return withColor(el("article", { class: "nextcard", "aria-labelledby": "next-h-" + g.eid, dataset: { next: g.eid, game: g.game, eid: g.eid } },
    el("img", { class: "gamelogo", src: logoOf(g.game), alt: "", width: "64", height: "64" }),
    el("div", { class: "nextbody" },
      el("p", { class: "gname", text: names[g.game] || g.game }), el("h3", { id: "next-h-" + g.eid, text: g.name }),
      el("p", { class: "when", text: whenText(g.startMs) }), el("p", { class: "startsin", text: startsIn(g, now) }),
      el("p", { class: "statusword", dataset: { status: st }, text: statusWord(g, now) }), el("p", { class: "forline", text: forLine(g) }),
      el("div", { class: "btns" }, btns))), colors[g.game] || "#0B3D91");
}
