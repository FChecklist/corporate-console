// What the address the person arrived with asks for. Home's "Try a free game" links carry ?demo=<game>; a game that sends its organizer here carries ?game=<game>&eid=<game id>.
// Read once, kept in memory only (nothing is stored), and it only ever chooses a screen of this console: nothing is created, answered or paid by following a link.
// Console 0.5.0 (23 Dec 2026): cameFromGame() added for OD-2 (tick the game the person came for).
const EID = /^[A-Za-z0-9_-]{4,40}$/;

/** the one Game ID check: a known game and a well-formed id, for an arriving link and for a typed #/mygames/<game>/<id> address alike (REG-S0964); else {} and nothing is marked */
export const namedGame = (game, eid, games) => (games.some((g) => g.id === game) && EID.test(eid || "") ? { game, eid } : {});

/** "?demo=bingo" -> "create/bingo/free"; "?game=bingo&eid=AB-12" -> "mygames/bingo/AB-12"; anything else (unknown game, odd game id, home's own from= / visit=) -> null */
export function intentRoute(search, games) {
  const q = new URLSearchParams(search || "");
  const known = (id) => !!id && games.some((g) => g.id === id);
  const demo = q.get("demo");
  if (known(demo)) return `create/${demo}/free`;
  const { game, eid } = namedGame(q.get("game"), q.get("eid") || "", games);
  return game ? `mygames/${game}/${eid}` : null;
}

/**
 * OD-2 (owner decision of 23 Dec 2026, option A): which game site the person came from, so the Create screen can tick that game for them.
 * A game's own links carry ?from=<game> (for example "?from=bingo&visit=first"); otherwise the browser may tell the page it came from (document.referrer),
 * and only its origin is compared with the games' own addresses. Home's own "?from=home" and any address that is not a game give null: then nothing is ticked.
 * Read once at start, kept in memory only (nothing stored, nothing sent anywhere); it only ever pre-ticks a radio, it never creates, opens or pays anything.
 */
export function cameFromGame(search, referrer, games) {
  const from = new URLSearchParams(search || "").get("from");
  if (from && games.some((g) => g.id === from)) return from;
  let origin = "";
  try { origin = referrer ? new URL(referrer).origin : ""; } catch { origin = ""; } // an odd referrer is simply "cannot tell"
  const site = origin && games.find((g) => g.origin && g.origin === origin);
  return site ? site.id : null;
}
