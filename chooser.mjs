// The public games chooser (/games/), made at build time (robots.txt, sitemap.xml and llms.txt are made by seo.mjs) from config/games.json so the addresses can never disagree with the rest of the console.
// The console app itself (signed in) stays out of search; this one page is for people and search engines. Wording: calm, no "we/our", nothing about deleting beyond the one fixed privacy line.
import { headBlock, pageList, PRIVACY_LINE as SEO_PRIVACY } from "./seo.mjs";
import { hiddenIds } from "./visible-games.mjs";
export const PRIVACY_LINE = SEO_PRIVACY;
export const ID_LINE = "A game can be played with only an employee ID or an e-mail.";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** the one wording of the free offer, everywhere (owner, 2 Dec 2026): "Free up to 10 people" */
export const FREE_LINE = (n) => `Free up to ${n} people`;

/** the games people can use today, in the order of the file */
export const liveGames = (cfg) => cfg.games.filter((g) => g.status === "live" && g.ready === true && !hiddenIds(cfg).includes(g.id));

/** the facts a card shows, only what the game declares */
export function cardFacts(g) {
  const f = [];
  // 0.4.4: no 'Up to N people' boast on a card. The only size line is the free one, in the one wording the owner fixed (2 Dec 2026).
  if (Number.isInteger(g.freeCap) && g.freeCap > 0) f.push(FREE_LINE(g.freeCap));
  f.push(g.goldenButton === "claim" ? "Participants press Claim when they have a winning line." : "The game claims for the participants. The button says You won.");
  return f;
}

/** one game's colour as a class (the page allows no inline style) */
export const gamesCss = (cfg) => cfg.games.map((g) => `.g-${g.id}{--accent:${/^#[0-9A-Fa-f]{6}$/.test(g.accent) ? g.accent : "#0B3D91"}}`).join("\n") + "\n";

export function chooserHtml(cfg, env) {
  const consoleOrigin = cfg.consoleOrigin[env];
  const live = liveGames(cfg), soon = cfg.games.filter((g) => !live.includes(g) && !hiddenIds(cfg).includes(g.id));
  const page = pageList(cfg).games;
  const card = (g) => `<article class="gcard g-${esc(g.id)}"><h2>${esc(g.name)}</h2><ul>${cardFacts(g).map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="btns"><a class="btn main" href="${esc(consoleOrigin)}/#/create/${esc(g.id)}" aria-label="Create a game in ${esc(g.name)}">Create a game</a> <a class="btn" href="${esc(g[env])}/" aria-label="Open ${esc(g.name)}">Open ${esc(g.name.replace(/^Corporate /, ""))}</a></p></article>`;
  const soonCard = (g) => `<article class="gcard soon g-${esc(g.id)}"><h2>${esc(g.name)}</h2><p>Opening soon.</p></article>`;
  const ld = { "@type": "ItemList", "@id": consoleOrigin + page.path + "#list", name: "Corporate games", itemListElement: live.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: g[env] + "/" })) };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${headBlock(cfg, env, "games", [ld])}
<meta name="theme-color" content="#0A2A66">
<link rel="icon" href="/icons/icon-192.png">
<link rel="stylesheet" href="/core/tokens.css">
<link rel="stylesheet" href="/core/chooser.css">
<link rel="stylesheet" href="/games/games.css">
<script type="module" src="/core/page-version.js"></script>
<script type="module" src="/core/page-consent.js"></script>
</head>
<body>
<div class="mark139" lang="hi" aria-hidden="true"><span>१३९</span></div>
<main class="chooser">
<h1>Choose a game for your team</h1>
<p class="lead">Pick a game, create it in a few minutes and share one link. ${esc(ID_LINE)}</p>
<div class="grid">
${live.map(card).join("\n")}
${soon.map(soonCard).join("\n")}
</div>
<p class="line">${esc(PRIVACY_LINE)}</p>
<p class="line"><a href="${esc(consoleOrigin)}/">Already organizing a game? Sign in to the console.</a></p>
</main>
</body>
</html>
`;
}
