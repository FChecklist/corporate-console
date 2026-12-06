// Create (0.4.12): Step 1 is to CHOOSE THE GAME, as radio buttons: one card per game (its own logo, its name, the radio), the whole card clickable, nothing ticked on load.
// Continue and "Free up to 10 people" stay switched off until one is chosen; pressing on without a choice (Enter in the form) shows a kind line and puts the focus back on the radio group.
// After the choice the game's own first step takes over (the game makes the draft with its own defaults); there is no second wizard here. The six steps that come after are shown below the choice (numbered 2 to 7).
// A game still in test mode shows "Opening soon"; a game that is not built shows "Coming soon". Neither is a radio or has a button (boss ruling 29 Oct 2026).
import { el, clear } from "../core/dom.js";
import { withColor, toast } from "./ui.js";
import { priceLine } from "../core/prices.js";
import { openError, CHOOSE_GAME } from "../core/errors.js";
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

/** the cards come in this order (owner, 6 Dec 2026); any other game follows in the order of config/games.json */
export const GAME_ORDER = ["tambola", "bingo", "luckydraw"];
/** each game's own logo: the badge its own site and the Games bar already use (public/icons/game-*.svg are copies of those badges, not new art); a game without one shows the console's own icon */
export const LOGOS = { tambola: "/icons/game-tambola.svg", bingo: "/icons/game-bingo.svg", luckydraw: "/icons/game-luckydraw.svg" };
export const FALLBACK_LOGO = "/icons/icon-192.png";

export async function renderCreate(outlet, ctx, opts = {}) {
  const { api, names, colors } = ctx;
  clear(outlet);
  const prices = {};
  const rank = (id) => { const i = GAME_ORDER.indexOf(id); return i < 0 ? GAME_ORDER.length : i; };
  const games = ctx.games.map((g, i) => [g, i]).sort((a, b) => rank(a[0].id) - rank(b[0].id) || a[1] - b[1]).map((x) => x[0]);
  const live = games.filter((g) => !g.hidden && (g.status || (g.ready ? "live" : "planned")) === "live");
  const cards = el("div", { class: "gamepick-cards" });
  const legend = el("legend", { id: "gamepick-legend", class: "gamepick-legend", text: "Step 1: Choose your game" });
  const group = el("fieldset", { class: "gamepick", role: "radiogroup", "aria-required": "true", "aria-labelledby": "gamepick-legend", "aria-describedby": "gamepick-note", tabindex: "-1" }, legend, el("p", { id: "gamepick-note", class: "hintline", text: "Tick one game. You must choose one to go on." }), cards);
  const err = el("p", { class: "gamepick-error", id: "gamepick-error", role: "alert", hidden: true });
  const detail = el("div", { class: "gamepick-detail", "aria-live": "polite", dataset: { detail: "" } });
  const cont = el("button", { type: "submit", class: "btn main", disabled: true, "aria-label": "Continue with the game you chose", dataset: { continue: "" } }, "Continue");
  const freeBtn = el("button", { type: "button", class: "btn sm", disabled: true, dataset: { free: "" } }, FREE_LINE);
  const form = el("form", { class: "gamepick-form", novalidate: true, dataset: { createForm: "" } }, group, err, detail, el("div", { class: "btns" }, cont, freeBtn));
  const soon = el("div", { class: "tiles" });
  outlet.append(el("div", { class: "wrap" }, el("div", { class: "page" }, el("h1", { text: "Create a new game" }), el("p", { class: "lead", text: "Step 1 is to choose your game. After that, the game's own screen takes you through the date, size and prizes." }), stepBanner(document, "choose"), el("p", {}, el("a", { class: "btn sm", href: "#/create/from", dataset: { from: "earlier" }, text: "Start from an earlier game" })), form, soon)));

  const radios = () => [...cards.querySelectorAll('input[type="radio"]')];
  const chosen = () => { const r = radios().find((x) => x.checked); return r ? r.value : ""; };
  const sync = () => { // the buttons follow the choice; the card's own outline follows the radio
    const g = chosen();
    cont.disabled = !g; freeBtn.disabled = !g;
    for (const c of cards.querySelectorAll(".gamecard")) c.classList.toggle("chosen", c.dataset.game === g);
    if (g) { err.hidden = true; err.textContent = ""; group.removeAttribute("aria-invalid"); }
    for (const d of detail.querySelectorAll("[data-for]")) d.hidden = d.dataset.for !== g;
  };

  let starting = false; // one tap makes one draft: while a game is being made, Continue and the free button are locked (a double tap must not make two drafts)
  /** the person pressed on: with no game chosen say so kindly and put the focus on the radio group; otherwise hand over to the chosen game */
  async function start(o = {}) {
    if (starting) return;
    const game = chosen();
    if (!game || !live.some((g) => g.id === game)) {
      err.textContent = CHOOSE_GAME; err.hidden = false; group.setAttribute("aria-invalid", "true");
      const f = radios()[0]; if (f && f.focus) f.focus(); else if (group.focus) group.focus();
      return;
    }
    starting = true;
    const all = [cont, freeBtn], was = all.map((b) => b.disabled);
    all.forEach((b) => { b.disabled = true; });
    let r;
    try { r = await api.startNew(game, o); } catch { r = { ok: false }; } finally { all.forEach((b, i) => { b.disabled = was[i]; }); starting = false; }
    if (!r.ok) return toast(openError(r, (names[game] || "That game")));
    (ctx.go || ((u) => location.assign(u)))(r.url);
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); start(); });
  freeBtn.addEventListener("click", () => start({ free: true }));

  for (const g of live) {
    const title = names[g.id] || g.name;
    const id = "gp-" + g.id;
    const input = el("input", { type: "radio", name: "game", id, value: g.id, class: "gamepick-radio", dataset: { game: g.id } });
    input.addEventListener("change", sync);
    cards.append(withColor(el("label", { class: "gamecard", for: id, dataset: { game: g.id } }, el("img", { class: "gamelogo", src: LOGOS[g.id] || FALLBACK_LOGO, alt: "", width: "64", height: "64" }), el("span", { class: "gamename", text: title }), input), colors[g.id] || "#0B3D91"));
    const price = el("p", { class: "hintline", dataset: { price: g.id } });
    prices[g.id] = price;
    detail.append(el("div", { class: "gamedetail", hidden: true, dataset: { for: g.id } }, el("p", { text: WORDS[g.id] || "" }), el("ul", { class: "facts", dataset: { facts: g.id } }, factLines(g).map((l) => el("li", { text: l }))), price));
  }
  for (const g of games) { // not offered yet: a calm card, no radio, no button
    if (g.hidden) continue; // a hidden game (config/games.json "hiddenGames") is not offered as a choice; games already made stay in My games
    const status = g.status || (g.ready ? "live" : "planned");
    if (status === "live") continue;
    soon.append(withColor(el("article", { class: "tile soon", dataset: { game: g.id, status } }, el("h3", { text: names[g.id] || g.name }), el("p", { text: WORDS[g.id] || "" }), el("p", { class: "soonword", text: status === "opening" ? "Opening soon" : "Coming soon" })), colors[g.id] || "#0B3D91"));
  }
  const hiddenPick = opts.pick && ctx.games.find((g) => g.hidden && g.id === String(opts.pick)); // a direct link to a hidden game (#/create/<id>): a gentle note, no radio, no way to start it
  if (hiddenPick) outlet.querySelector(".page").insertBefore(el("p", { class: "banner", role: "status", dataset: { comingSoon: hiddenPick.id }, text: "That game is coming soon. Please choose one of the games below." }), form);
  // a link from the games chooser (#/create/<id>) points at a game: its card is marked and its radio has the focus, but NOTHING is ticked: the person still makes the choice
  const picked = opts.pick && cards.querySelector(`[data-game="${String(opts.pick).replace(/[^a-z0-9_-]/gi, "")}"]`);
  if (picked) { picked.classList.add("picked"); const r = picked.querySelector("input"); if (r && r.focus) r.focus(); }
  if (opts.free && picked) outlet.querySelector(".page").insertBefore(el("p", { class: "banner", role: "status", dataset: { freeFor: picked.dataset.game }, text: `Choose ${names[picked.dataset.game] || "that game"}, then press "${FREE_LINE}".` }), form);
  sync();
  const caps = await api.capabilities().catch(() => []);
  for (const c of caps) if (c.ok && prices[c.game]) prices[c.game].textContent = priceLine(c.caps);
}
