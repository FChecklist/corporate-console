// Home: exactly three doors (Create a new game, My games, Billing) and no input anywhere. Under them two thin strips that appear only when they have something:
// "Needs your attention" (waiting for payment, an invitation, starting today) and "Playing now". Nothing else: no prices, no news, no tips.
import { el, clear } from "../core/dom.js";
import { withColor, button, whenText, openGame, confirmPanel, toast, payLinkText } from "./ui.js";
import { needsAttention, startsToday, draftStartsSoon, mergeGames } from "../core/merge.js";
import { gamesFailedLine } from "../core/errors.js";
import { INVITE_YES, INVITE_NO } from "../core/status.js";
import { pickNext, nextCard } from "./nextgame.js";

const ICON = {
  create: "M12 4v16M4 12h16",
  mine: "M4 5h16v14H4zM4 10h16M10 5v14",
  bill: "M3 7h18v10H3zM3 11h18M7 15h3",
};
const svg = (d) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.8"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("aria-hidden", "true"); const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); s.append(p); return s; };
const door = (href, icon, title, text, main) => el("a", { class: "door" + (main ? " main" : ""), href }, svg(icon), el("b", { text: title }), el("span", { text }));

/** the line a strip row shows under the game's name */
export const rowNote = (g, names) => `${names[g.game] || g.game} · Game ID ${g.eid} · ${whenText(g.startMs)}`;

export async function renderHome(outlet, ctx) {
  const { api, names, colors } = ctx;
  clear(outlet);
  const strips = el("div", { id: "home-strips" });
  outlet.append(el("div", { class: "wrap" }, el("div", { class: "page" },
    el("h1", { text: "What would you like to do?" }),
    strips,
    el("p", { class: "createbig" }, el("a", { class: "btn main big", href: "#/create", dataset: { to: "create" }, text: "Create a new game" })))));

  const parts = [];
  const l0 = await api.listGames({ onGame: (r) => { parts.push(r); paint(mergeGames(parts)); } });
  paint(l0);
  function paint(l) {
  const mine = (g) => g.role === "organizer";
  const attnAll = l.rows.filter((g) => (g.status === "waiting_payment" ? mine(g) : needsAttention(g)) || startsToday(g) || draftStartsSoon(g)); // a helper is never asked to pay
  const attn = attnAll.filter((g) => g !== pickNext(l.rows)).slice(0, 3); // 0.4.12: a short "To do" list, at most 3 items, one button each; the next game's own Pay is on its big card
  clear(strips);
  const next = pickNext(l.rows); // 0.4.12: "Your next game": the live game first, otherwise the nearest upcoming one
  if (next) strips.append(el("section", { class: "strip", "aria-labelledby": "h-next", dataset: { section: "next" } }, el("h2", { id: "h-next", text: "Your next game" }), nextCard(ctx, next)));
  if (!l.rows.length && !l.failed.length) strips.append(el("section", { class: "strip", id: "first-game" }, el("h2", { text: "Your first game" }), el("p", { class: "hintline", text: "Keep ready: the date and time, how many people will play, the prizes, and your company name. Then press Create a new game." })));
  if (l.failed.length) strips.append(el("p", { class: "banner", role: "status", text: gamesFailedLine(l.failed.map((id) => names[id] || id)) }));
  const row = (g, label, buttons) => withColor(el("div", { class: "row", dataset: { game: g.game, eid: g.eid } }, el("div", { class: "what" }, el("b", { text: g.name }), el("span", { text: `${label} · ${rowNote(g, names)}` })), el("div", { class: "btns" }, buttons)), colors[g.game] || "#0B3D91");
  const answering = new Set(); // one tap answers once
  async function answer(g, op, rowEl) {
    const key = g.game + g.eid;
    if (answering.has(key) || (op === "decline" && rowEl.querySelector(".confirm"))) return;
    if (op === "decline" && !(await confirmPanel(rowEl, "Say no to this invitation? You can join only if the organizer invites you again.", "Yes, say no", "No, go back"))) return; // a "no" cannot be taken back by the person
    answering.add(key);
    try {
      const r = await api.answerInvitation(g.game, g.eid, g.roleId, op);
      if (r.ok) rowEl.remove(); else toast("That did not work. Please try again.");
    } finally { answering.delete(key); }
  }
  if (attn.length) {
    const sec = el("section", { class: "strip", "aria-labelledby": "h-attn" }, el("h2", { id: "h-attn", text: "To do" }));
    for (const g of attn) {
      const accept = g.nextAction === "accept";
      let rowEl;
      const btns = accept
        ? (g.roleId ? [button(INVITE_YES, { main: true, sm: true, onclick: () => answer(g, "accept", rowEl) }), button(INVITE_NO, { sm: true, onclick: () => answer(g, "decline", rowEl) })] : []) // 0.4.19: "Say yes" / "Say no", never "Accept" (owner rule L2)
        : [button(g.status === "draft" ? "Finish setup" : g.status === "waiting_payment" ? "Pay" : "Open", { main: true, sm: true, label: `${g.status === "draft" ? "Finish setup of" : g.status === "waiting_payment" ? "Pay for" : "Open"} ${g.name}`, onclick: () => openGame(ctx, g, g.status === "draft" ? "publish" : g.status === "waiting_payment" ? "pay" : undefined) }), ...(g.status === "waiting_payment" ? [payLinkText(ctx, g)] : [])];
      rowEl = row(g, accept ? "Invitation" : g.status === "draft" ? "Not published yet" : g.status === "waiting_payment" ? "Waiting for payment" : "Starts today", btns);
      sec.append(rowEl);
    }
    strips.append(sec);
  }
  }
}
