// Games bar links inside the console. Project CORP_TAMBOLA, 28 Dec 2026, Games bar v6.
// The shared bar (gamesbar.js, never edited here) links each game to the console's full address, the same from every site.
// Inside the console that would load the whole page again (and leave a preview copy for the live one), so the console
// answers the click itself and moves to that game's Create screen. Nothing is made or paid by following a link.

/** the game a bar link asks this console for, or null (the home link, a hidden or unknown game, any other address) */
export function barGame(href, games) {
  let u;
  try { u = new URL(href); } catch { return null; }
  if (u.origin !== "https://console.corporatetambola.com" || u.pathname !== "/") return null;
  const id = u.searchParams.get("demo");
  return games.some((g) => g.id === id && !g.hidden) ? id : null;
}

/** calls go(id) for a plain click on a game of the bar; a click with a modifier key or another mouse button is left to the browser */
export function watchBarLinks(doc, games, go) {
  doc.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.(".cgb a[data-game]");
    const id = a && barGame(a.href, games);
    if (!id) return;
    e.preventDefault();
    const sheet = doc.querySelector(".cgb-sheet");
    if (sheet && !sheet.hidden) doc.querySelector(".cgb-close").click(); // the phone sheet closes, as it would on a new page
    go(id);
  });
}
