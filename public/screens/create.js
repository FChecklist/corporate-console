// Create: one screen, one tile per game. A tile hands over to that game's own first step (the game makes the draft with its own defaults); there is no second wizard here.
// A game still in test mode shows "Opening soon"; a game that is not built shows "Coming soon". Neither has a button or a link (boss ruling 29 Oct 2026).
import { el, clear } from "../core/dom.js";
import { withColor, button, toast } from "./ui.js";
import { priceLine } from "../core/prices.js";
import { openError } from "../core/errors.js";
import { factLines } from "../core/features.js";
import { stepBanner } from "../core/steps.js";

/** the one wording of the free offer (owner, 2 Dec 2026) */
export const FREE_LINE = "Free up to 10 people";
const WORDS = {
  tambola: "Numbers are called, players mark their tickets.",
  bingo: "Numbers are called, players mark their cards.",
  tictactoe: "A knock-out tournament of quick matches.",
  snakesladders: "A board race: everyone throws and climbs.",
  luckbychance: "Quick rounds where luck picks the winner.",
  luckydraw: "A draw for gifts among your people.",
};

export async function renderCreate(outlet, ctx, opts = {}) {
  const { api, names, colors } = ctx;
  clear(outlet);
  const prices = {};
  const tiles = el("div", { class: "tiles" });
  outlet.append(el("div", { class: "wrap" }, el("div", { class: "page" }, el("h1", { text: "Create a new game" }), el("p", { class: "lead", text: "Choose a game. It opens in its own screen, with the date, size and prizes ready to fill in." }), stepBanner(document, "create"), el("p", {}, el("a", { class: "btn sm", href: "#/create/from", dataset: { from: "earlier" }, text: "Start from an earlier game" })), tiles)));

  let starting = false; // one tap makes one draft: while a game is being made, every Start and Try button on the screen is locked (a double tap, or Start then Try a free game, must not make two drafts)
  async function start(game, btn, o = {}) {
    if (starting) return;
    starting = true;
    const all = [...outlet.querySelectorAll(".tile button")], was = all.map((b) => b.disabled);
    all.forEach((b) => { b.disabled = true; });
    let r;
    try { r = await api.startNew(game, o); } catch { r = { ok: false }; } finally { all.forEach((b, i) => { b.disabled = was[i]; }); starting = false; }
    if (!r.ok) return toast(openError(r, (names[game] || "That game")));
    (ctx.go || ((u) => location.assign(u)))(r.url);
  }
  for (const g of ctx.games) {
    if (g.hidden) continue; // a hidden game (config/games.json "hiddenGames") is not offered as a choice; games already made stay in My games
    const title = names[g.id] || g.name;
    const status = g.status || (g.ready ? "live" : "planned");
    if (status !== "live") {
      tiles.append(withColor(el("article", { class: "tile soon", dataset: { game: g.id, status } }, el("h3", { text: title }), el("p", { text: WORDS[g.id] || "" }), el("p", { class: "soonword", text: status === "opening" ? "Opening soon" : "Coming soon" })), colors[g.id] || "#0B3D91"));
      continue;
    }
    const price = el("p", { class: "hintline", dataset: { price: g.id } });
    const b = button("Start", { main: true, sm: true, label: `Start a new ${title} game` });
    b.addEventListener("click", () => start(g.id, b));
    const free = button(FREE_LINE, { sm: true, label: `${FREE_LINE}: start a free ${title} game`, onclick: () => start(g.id, free, { free: true }) });
    prices[g.id] = price;
    tiles.append(withColor(el("article", { class: "tile", dataset: { game: g.id } }, el("h3", { text: title }), el("p", { text: WORDS[g.id] || "" }), el("ul", { class: "facts", dataset: { facts: g.id } }, factLines(g).map((l) => el("li", { text: l }))), price, el("div", { class: "btns" }, b, free)), colors[g.id] || "#0B3D91"));
  }
  const hiddenPick = opts.pick && ctx.games.find((g) => g.hidden && g.id === String(opts.pick)); // a direct link to a hidden game (#/create/<id>): a gentle note, no tile, no way to start it
  if (hiddenPick) outlet.querySelector(".page").insertBefore(el("p", { class: "banner", role: "status", dataset: { comingSoon: hiddenPick.id }, text: "That game is coming soon. Please choose one of the games below." }), tiles);
  const picked = opts.pick && tiles.querySelector(`[data-game="${String(opts.pick).replace(/[^a-z0-9_-]/gi, "")}"]`); // a link from the games chooser: that game is marked and its Start button is ready
  if (picked) { picked.classList.add("picked"); const s = picked.querySelectorAll("button")[opts.free ? 1 : 0]; if (s && s.focus) s.focus(); }
  if (opts.free && picked && picked.querySelector("button")) outlet.querySelector(".page").insertBefore(el("p", { class: "banner", role: "status", dataset: { freeFor: picked.dataset.game }, text: `Press "${FREE_LINE}" under ${names[picked.dataset.game] || "that game"}.` }), tiles);
  const caps = await api.capabilities().catch(() => []);
  for (const c of caps) if (c.ok && prices[c.game]) prices[c.game].textContent = priceLine(c.caps);
}
