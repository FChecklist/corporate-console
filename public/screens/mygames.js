// My games: ONE merged list of every game the person has, from all games. A card shows the game, the name, the Game ID, the time (India time), the people, ONE status pill with its plain banner, the person's role and who lets people in.
// One main button (Open). "Create one like this" on the person's own games, "Delete draft" on drafts (two taps), "See what players see" where the game can show it.
import { el, clear } from "../core/dom.js";
import { withColor, roleChip, button, whenText, emptyNote, toast, confirmPanel, openGame, payLinkText } from "./ui.js";
import { STATUSES, rowStatus, bannerFor, roleLine, rowActions, approvalNote } from "../core/status.js";
import { gamesFailedLine } from "../core/errors.js";
import { mergeGames } from "../core/merge.js";
import { has } from "../core/features.js";
import { stepLine } from "../core/steps.js";
import { statusWord, groupOf, pickNext, detailsFold, nextCard, logoOf } from "./nextgame.js";

const dayText = (ms) => new Date(ms).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
export const FILTERS = [["all", "All"], ["next", "Next and Current"], ["completed", "Completed"], ["draft", "Draft"]]; // 0.4.12: the owner's exact words
/** the filter the person chose -> the games to show, in the order the console keeps (attention, playing, soonest first) */
export const filterGames = (rows, filter) => rows.filter((g) => (filter === "all" ? true : groupOf(g) === filter));

export async function renderMyGames(outlet, ctx, opts = {}) { // opts.game + opts.eid: the game the arriving link named (core/intent.js); it is only marked, never opened or paid by itself
  const { api, names, colors } = ctx;
  let filter = "all", data = null, caps = {}, loaded = false;
  clear(outlet);
  const body = el("div", { id: "mg-body" }, el("p", { class: "hintline", text: "One moment." }));
  const seg = el("div", { class: "seg", role: "radiogroup", "aria-label": "Show" }, FILTERS.map(([v, t]) => el("label", {}, el("input", { type: "radio", name: "mf", value: v, checked: v === filter, onchange: () => { filter = v; draw(); } }), el("span", { text: t }))));
  outlet.append(el("div", { class: "wrap" }, el("div", { class: "page" }, el("h1", { text: "My games" }), el("p", { class: "lead", text: "Every game you organize, host or help with, in one list." }), el("p", {}, el("a", { class: "btn main big", href: "#/create", dataset: { to: "create" }, text: "Create a new game" }), " ", el("a", { class: "btn sm", href: "#/control", dataset: { to: "control" }, text: "Control room" })), el("ul", { class: "approve", id: "approval-note" }, approvalNote(ctx.games || []).map((l) => el("li", { text: l }))), seg, body)));

  const EID = /^[A-Za-z0-9_-]{4,40}$/;
  const working = new Set(); // one tap does the job once: a second tap on the same game's button while it works is ignored
  const alone = (key, fn) => async (...a) => { if (working.has(key)) return; working.add(key); try { return await fn(...a); } finally { working.delete(key); } };
  const removeDraft = async (g, card) => { // asked once (a second tap while the question is open does nothing), then done once
    if (!EID.test(g.eid) || card.querySelector(".confirm")) return;
    if (!(await confirmPanel(card, "Delete this draft? This cannot be undone.", "Yes, delete", "No"))) return;
    return alone("del:" + g.game + g.eid, _removeDraft)(g);
  };
  const copyOf = (g) => alone("copy:" + g.game + g.eid, _copyOf)(g);
  const answer = (g, op) => alone("ans:" + g.game + g.eid, _answer)(g, op);
  async function _removeDraft(g) {
    const h = await api.headersFor(g.game, g.eid, "draft-delete");
    if (!h) return toast("Please sign in again.");
    const r = await api.call(`${api.byId[g.game].origin}/api/z/${g.eid}/discard`, { method: "POST", headers: h, body: "{}" });
    if (r.ok) { data.rows = data.rows.filter((x) => !(x.game === g.game && x.eid === g.eid)); draw(); } else toast("That draft could not be deleted. Please try again.");
  }
  async function _copyOf(g) {
    if (!EID.test(g.eid)) return;
    const h = await api.headersFor(g.game, g.eid);
    if (!h) return toast("Please sign in again.");
    const r = await api.call(`${api.byId[g.game].origin}/api/z/${g.eid}/clone`, { method: "POST", headers: h, body: "{}" });
    const id = r.ok && typeof r.json?.id === "string" && EID.test(r.json.id) && r.json.id !== g.eid ? r.json.id : null;
    if (id) await openGame(ctx, { game: g.game, eid: id, role: "organizer" }); else toast("The copy could not be made, so nothing was opened. Please try again."); // never open the original by mistake
  }
  async function _answer(g, op) {
    const r = await api.answerInvitation(g.game, g.eid, g.roleId, op);
    if (!r.ok) return toast("That did not work. Please try again.");
    data = await api.listGames(); draw();
  }
  function card(g) {
    const btns = [], st = rowStatus(g);
    const desc = (ctx.games || []).find((x) => x.id === g.game);
    for (const a of rowActions(g, caps[g.game], st)) {
      if (a.id === "copy" && desc && Array.isArray(desc.features) && !has(desc, "clone")) continue; // a game that does not declare copying shows no copy button
      if (a.id === "accept") btns.push(button(a.label, { main: true, sm: true, label: `Say yes to the invitation to ${g.name}`, onclick: () => answer(g, "accept") })); // 0.4.19: "Say yes", never "Accept" (owner rule L2)
      else if (a.id === "decline") btns.push(button(a.label, { sm: true, label: `Say no to the invitation to ${g.name}`, onclick: async () => { if (c.querySelector(".confirm")) return; if (await confirmPanel(c, "Say no to this invitation? You can join only if the organizer invites you again.", "Yes, say no", "No, go back")) answer(g, "decline"); } })); // declining cannot be taken back by the person, so it is asked once more
      else if (a.id === "open-in-game") btns.push(el("span", { class: "hintline", text: "Open the game itself to answer this invitation." }));
      else if (a.id === "open") btns.push(button(a.label, { main: true, sm: true, label: `Open ${g.name}`, onclick: () => openGame(ctx, g) }));
      else if (a.id === "publish" || a.id === "pay") btns.push(button(a.label, { sm: true, label: `${a.label}: ${g.name}`, onclick: () => openGame(ctx, g, a.target) }));
      else if (a.id === "preview") btns.push(el("a", { class: "btn sm", href: `#/view/${g.game}/${g.eid}`, text: a.label }));
      else if (a.id === "copy") btns.push(button(a.label, { sm: true, label: `Make a copy of ${g.name}`, onclick: () => copyOf(g) }));
      else if (a.id === "delete-draft") btns.push(button(a.label, { sm: true, danger: true, label: `Delete the draft ${g.name}`, onclick: () => removeDraft(g, c) }));
    }
    // a free game whose organizer chose a paid size in the game (upgradeTo): paid for here like any other game
    if (g.upgradeTo && g.role === "organizer") btns.push(button("Pay now", { sm: true, label: `Pay to make ${g.name} bigger: up to ${g.upgradeTo} people`, onclick: () => openGame(ctx, g, "pay") }));
    const upcoming = groupOf(g) === "next" && g.nextAction !== "accept";
    const mainLabel = g.nextAction === "accept" ? null : upcoming ? "Open control room" : groupOf(g) === "completed" ? "View report" : "Open";
    const main = mainLabel ? button(mainLabel, { main: true, sm: true, label: `${mainLabel}: ${g.name}`, onclick: () => openGame(ctx, g) }) : null;
    const inFold = btns.filter((x) => !(x.textContent === "Open" || x.textContent === "Results and game log")); // the one main button is shown on the card; the rest wait in Details
    const showPay = inFold.filter((x) => x.textContent === "Pay now"); // a payment that is waiting stays in sight
    const c = withColor(el("article", { class: "gcard slim", dataset: { game: g.game, eid: g.eid, group: groupOf(g) } },
      el("img", { class: "gamelogo sm", src: logoOf(g.game), alt: "", width: "40", height: "40" }),
      el("div", { class: "gname", text: names[g.game] || g.game }), el("h3", { text: g.name }),
      el("p", { class: "when", text: whenText(g.startMs) }),
      el("p", { class: "statusword", dataset: { status: st }, text: statusWord(g) }),
      el("div", { class: "btns" }, main, showPay, showPay.length ? payLinkText(ctx, g) : null, g.nextAction === "accept" ? inFold : null),
      detailsFold(
        el("div", { class: "chips" }, roleChip(g.role), g.nextAction === "accept" ? el("span", { class: "chip ready", text: "Invitation" }) : el("span", { class: "chip " + STATUSES[st].cls, dataset: { status: st }, text: STATUSES[st].label })),
        el("p", { class: "gid", text: "Game ID " + g.eid }),
        g.nextAction === "accept" ? null : el("p", { class: "banner2", dataset: { banner: st }, text: bannerFor(st, g, whenText(g.startMs)) }),
        g.nextAction !== "accept" && g.role === "organizer" && stepLine(st) ? el("p", { class: "stepline", dataset: { stepline: st }, text: stepLine(st) }) : null, // where the game is on the six steps
        el("ul", { class: "facts" }, el("li", { text: whenText(g.startMs) }), el("li", { text: `up to ${g.cap} people${Number.isInteger(g.joined) ? `, ${g.joined} joined` : ""}${Number.isInteger(g.yourLimit) ? `, you can add up to ${g.yourLimit}` : ""}` })),
        g.role !== "organizer" && g.invitedBy ? el("p", { class: "by", text: `Invited by ${g.invitedBy}` }) : null,
        el("p", { class: "who", dataset: { who: g.role }, text: roleLine(g.role, (ctx.games || []).find((x) => x.id === g.game)) }),
        el("div", { class: "btns" }, g.nextAction === "accept" ? null : inFold.filter((x) => !showPay.includes(x))))), colors[g.game] || "#0B3D91");
    if (g.game === opts.game && g.eid === opts.eid) c.classList.add("picked");
    return c;
  }
  /** a completed game: ONE line (date, game, name, View report); nothing else shows until Details is opened */
  function doneLine(g) {
    return withColor(el("li", { class: "doneline", dataset: { game: g.game, eid: g.eid, group: "completed" } },
      el("span", { class: "when", text: g.startMs == null ? "No date" : dayText(g.startMs) }), el("span", { class: "gname", text: names[g.game] || g.game }), el("span", { class: "dname", text: g.name }),
      button(g.status === "finished" ? "View report" : "Open", { sm: true, label: g.status === "finished" ? `View the report of ${g.name}` : `Open ${g.name}`, onclick: () => openGame(ctx, g) })), colors[g.game] || "#0B3D91");
  }
  const section = (title, id, kids) => (kids.length ? el("section", { class: "mgsec", "aria-labelledby": id, dataset: { section: id } }, el("h2", { class: "sechead", id, text: title }), kids) : null);
  function draw() {
    clear(body);
    if (data.failed.length) body.append(el("p", { class: "banner", role: "status", text: gamesFailedLine(data.failed.map((id) => names[id] || id)) }));
    const rows = filterGames(data.rows, filter);
    if (!data.rows.length && data.failed.length) body.append(emptyNote("The system could not reach your games just now.", "Nothing is lost. Please try again."), button("Try again", { main: true, onclick: () => load() })); // never "No games yet" when the games simply did not answer
    else if (!rows.length) body.append(emptyNote(data.rows.length ? "Nothing here." : "No games yet.", data.rows.length ? "Try another choice above." : `Press Create to start your first game. Waiting for an invitation? You are signed in as ${ctx.email || "this e-mail"}. A game shows here once its organizer has added exactly this e-mail address.`));
    else {
      const by = (k) => rows.filter((g) => groupOf(g) === k);
      const next = filter === "draft" || filter === "completed" ? null : pickNext(rows);
      const others = by("next").filter((g) => g !== next);
      const done = by("completed");
      body.append(...[ // 0.4.13: only real parts; a missing one is left out (append(null) would write the word "null")
        next ? el("section", { class: "mgsec", "aria-labelledby": "mg-h-next", dataset: { section: "next" } }, el("h2", { class: "sechead", id: "mg-h-next", text: "Your next game" }), nextCard(ctx, next)) : null,
        section("Other coming-up games", "mg-h-other", others.length ? [el("div", { class: "gcards" }, others.map(card))] : []),
        section("Drafts", "mg-h-drafts", by("draft").length ? [el("div", { class: "gcards" }, by("draft").map(card))] : []),
        section("Completed", "mg-h-done", done.length ? [el("details", { class: "donebox", dataset: { collapsed: "completed" } }, el("summary", { text: `Completed games (${done.length}): show` }), el("ul", { class: "donelist" }, done.map(doneLine)))] : [])].filter(Boolean));
    }
    if (opts.eid && loaded && !data.rows.some((g) => g.game === opts.game && g.eid === opts.eid)) body.prepend(el("p", { class: "banner", role: "status", dataset: { notListed: opts.eid }, text: `The game you came from (Game ID ${opts.eid}) is not in this list. Please check that you are signed in with the e-mail that made it.` }));
  }
  async function load() {
    loaded = false;
    const parts = [];
    clear(body); body.append(el("p", { class: "hintline", text: "One moment." }));
    api.capabilities().then((c) => { caps = Object.fromEntries(c.filter((x) => x.ok).map((x) => [x.game, x.caps])); if (data) draw(); }).catch(() => {});
    // each game is drawn the moment it answers: a slow one never holds the others back
    data = await api.listGames({ onGame: (r) => { parts.push(r); data = mergeGames(parts); draw(); } });
    loaded = true; // only now can a game be said to be missing
    draw();
  }
  await load();
}
