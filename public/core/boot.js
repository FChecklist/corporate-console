// Starts the console: loads the words, chooses the laptop or the phone design, registers the offline worker, and shows 'update ready' when a new version waits.
// One core, two designs: width 900 and up = laptop, below = phone. A person can override the choice (kept only in this browser, never required).
import { GAMES } from "./games.config.js";
/** the Terms and Conditions page: one page on the Home site (home 2.6.0); its anchors are #privacy and #game-rules. The sign-in screen links here. */
export const TERMS_URL = "https://home.corporatetambola.com/terms";
import { el, clear } from "./dom.js";
import { createApi } from "./api.js";
import { menuItems, partsOf, menuFor } from "./routes.js";
import { FLAGS } from "./flags.js";
import { mountChat, dropChat } from "./chat.js";
import { showVersion } from "./version.js";
import { startConsent, readOptional, currentState } from "./consent.js";
import { syncOffline } from "./offline.js";
import { setPageSeo } from "./page-seo.js";
import { intentRoute, cameFromGame, namedGame } from "./intent.js";
import { rememberEntryCurrency } from "./currency.js";
import { watchBarLinks } from "./barlinks.js";

export { menuItems };

export const BREAKPOINT = 900;
export const designFor = (width, override) => (override === "laptop" || override === "phone" ? (override === "laptop" ? "laptop" : "phone") : width >= BREAKPOINT ? "laptop" : "phone");

const readOverride = () => readOptional("cg-design"); // a layout a person picked is used only after they allowed "remember your layout" (cookie banner); otherwise the screen width decides

export async function loadCopy() { return (await fetch("/copy/en.json")).json(); }


export function privacyStrip(copy) {
  const p = copy.privacy;
  const more = el("span", { class: "priv-more hide", text: " " + p.more });
  const btn = el("button", { class: "more-btn", type: "button", "aria-expanded": "false", text: p.moreButton, onclick: () => { const open = more.classList.toggle("hide") === false; btn.setAttribute("aria-expanded", String(open)); btn.textContent = open ? p.lessButton : p.moreButton; } });
  const rest = el("span", { class: "priv-rest", text: " · " + p.phrases.slice(1).join(" · ") }); // on a phone only the first phrase shows until More is pressed
  const first = el("span", { text: p.phrases[0] });
  const bar = el("div", { class: "priv", role: "note" }, el("div", { class: "wrap" }, first, rest, el("span", { text: "." }), more, btn));
  btn.addEventListener("click", () => bar.classList.toggle("open", btn.getAttribute("aria-expanded") === "true"));
  return bar;
}

let current = null, last = "", mountedOnce = false;
/** the state the screens share: the api (keys in memory), who is signed in, the games' names and colours */
const names = Object.fromEntries(GAMES.map((g) => [g.id, g.name])), colors = Object.fromEntries(GAMES.map((g) => [g.id, g.accent]));
export const app = { api: null, signedIn: false, email: null };

const routeOf = () => location.hash.replace(/^#\/?/, "") || "home";
let wanted = null; // the screen the arriving link asked for (core/intent.js), until the person has seen it signed in; memory only
let cameFrom = null; // OD-2 (23 Dec 2026): the game site the person came from (core/intent.js cameFromGame); Create ticks that game when the link names none; memory only

async function screenFor(route, outlet, copy) {
  const ctx = { api: app.api, copy, names, colors, games: GAMES, designIsPhone: window.innerWidth < BREAKPOINT, email: app.email, onSignedIn, onSignedOut, termsUrl: TERMS_URL };
  if (!app.signedIn) return (await import("../screens/signin.js")).renderSignIn(outlet, { ...ctx, humanCheck: (await import("../screens/humancheck.js")).humanCheck() });
  const parts = partsOf("#/" + route), first = parts[0];
  if (first === "mygames") return (await import("../screens/mygames.js")).renderMyGames(outlet, ctx, namedGame(parts[1], parts[2], GAMES)); // a typed address is checked like an arriving link
  if (first === "create" && parts[1] === "from") return (await import("../screens/createfrom.js")).renderCreateFrom(outlet, ctx);
  if (first === "create") return (await import("../screens/create.js")).renderCreate(outlet, ctx, { pick: parts[1], free: parts[2] === "free", from: cameFrom });
  if (first === "control") return (await import("../screens/control.js")).renderControl(outlet, ctx);
  if (first === "billing") return (await import("../screens/billing.js")).renderBilling(outlet, ctx);
  if (first === "pay" && FLAGS.payScreen) return (await import("../screens/pay.js")).renderPay(outlet, ctx, { game: parts[1], eid: parts[2], item: parts[3] }); // switched off: the address shows Home
  if (first === "account") return (await import("../screens/account.js")).renderAccount(outlet, ctx);
  if (first === "view") return (await import("../screens/playerview.js")).renderPlayerView(outlet, ctx, parts[1], parts[2]);
  return (await import("../screens/home.js")).renderHome(outlet, ctx);
}

export async function mount(root, copy, design) {
  const route = routeOf();
  if (current === design + "|" + route + "|" + app.signedIn) return;
  current = design + "|" + route + "|" + app.signedIn;
  document.body.classList.toggle("has-tabbar", design === "phone" && app.signedIn);
  setPageSeo(document, { signedIn: app.signedIn, route }); // a signed-in screen asks search engines to stay away and has its own title
  document.documentElement.dataset.design = design;
  const mod = await import(design === "laptop" ? "../view-laptop/shell.js" : "../view-mobile/shell.js");
  clear(root);
  const outlet = mod.mountShell(root, { copy, items: menuItems(copy), strip: privacyStrip(copy), route: menuFor(route), email: app.email, signedIn: app.signedIn });
  const help = el("p", { class: "helpline" }, copy.help.text + " ", el("a", { href: "mailto:" + copy.help.email + "?subject=" + encodeURIComponent("Help with a game") }, copy.help.email), " ", copy.help.eventDay);
  root.querySelector("main").after(help);
  mountChat({ signedIn: () => app.signedIn }); // Help chat (core/flags.js): signed-in organizers only
  showVersion(); // the version and release time on every screen, as the owner asked
  await screenFor(route, outlet, copy);
  const main = document.getElementById("main"); if (main && main.focus && mountedOnce) main.focus({ preventScroll: true }); // after a move to another screen keyboard users land at the top of it (not on the first load: there they start at the bar and menu)
  mountedOnce = true;
}

async function onSignedIn() {
  const me = await app.api.auth.me();
  app.signedIn = !!me.json?.signedIn; app.email = me.json?.email || null;
  if (app.signedIn) app.api.connect(); // keys arrive in the background: the person is at Home at once, and a hand-over asks again if a key is not there yet
  current = null; location.hash = "#/" + (wanted || "home"); wanted = null; window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** after Sign out or Close my account: back to the sign-in screen, nothing of the person kept on the page */
function onSignedOut() {
  wanted = null; cameFrom = null; app.signedIn = false; app.email = null; current = null; location.hash = "#/home"; window.dispatchEvent(new HashChangeEvent("hashchange"));
  dropChat(); // the Help chat is for a signed-in organizer only
}

function updateBar(copy, reg) {
  if (document.querySelector(".updatebar")) return;
  const bar = el("div", { class: "updatebar", role: "status" }, el("span", { text: copy.updateReady }), el("button", { type: "button", text: copy.updateButton, onclick: () => { reg.waiting && reg.waiting.postMessage("skip-waiting"); location.reload(); } }));
  document.body.append(bar);
}

export async function start() {
  const root = document.getElementById("app");
  clear(root); // the page's first text (for search engines and for visitors without scripts) gives way to the app at once, so a signed-in person never sees a sign-in welcome flash by
  startConsent(); // the cookie banner: stores nothing until the visitor answers
  const copy = await loadCopy();
  // a game picked in the Games bar opens its Create screen here; before sign-in the pick is kept for after it
  watchBarLinks(document, GAMES, (id) => { if (!app.signedIn) wanted = "create/" + id; location.hash = "#/create/" + id; });
  app.api = createApi({ games: GAMES, consoleOrigin: location.origin, onExpired: () => { if (app.signedIn) onSignedOut(); } }); // the console sign-in ended: back to the sign-in screen
  const me = await app.api.auth.me();
  app.signedIn = !!me.json?.signedIn; app.email = me.json?.email || null;
  if (app.signedIn) app.api.connect(); // keys arrive in the background; each game on its own
  rememberEntryCurrency(location.search); // ?currency=INR|USD on entry: kept for the session before the question part leaves the address bar (0.4.10)
  wanted = intentRoute(location.search, GAMES) || wanted; // a bar pick made while /auth/me was still answering is kept
  cameFrom = cameFromGame(location.search, document.referrer, GAMES); // read before the question part leaves the address bar
  if (wanted) history.replaceState(null, "", location.pathname + "#/" + wanted); // the question part leaves the address bar; the screen it asked for stays
  if (app.signedIn) wanted = null;
  const pick = () => designFor(window.innerWidth, readOverride());
  await mount(root, copy, pick());
  let t;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => mount(root, copy, pick()), 80); });
  window.addEventListener("hashchange", () => { current = null; last = routeOf(); mount(root, copy, pick()); });
  // the offline worker follows the cookie answer: none before an answer, none after "Only what is needed", one only after "Also remember your choices" (0.3.0)
  const worker = () => syncOffline({ state: currentState(), onUpdate: (reg) => updateBar(copy, reg) });
  window.addEventListener("cg-consent-changed", worker);
  await worker();
}

if (typeof document !== "undefined" && document.getElementById("app")) start();
