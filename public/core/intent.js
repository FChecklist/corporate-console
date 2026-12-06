// What the address the person arrived with asks for. Home's "Try a free game" links carry ?demo=<game>; a game that sends its organizer here carries ?game=<game>&eid=<game id>.
// Read once, kept in memory only (nothing is stored), and it only ever chooses a screen of this console: nothing is created, answered or paid by following a link.
const EID = /^[A-Za-z0-9_-]{4,40}$/;

/** "?demo=bingo" -> "create/bingo/free"; "?game=bingo&eid=AB-12" -> "mygames/bingo/AB-12"; anything else (unknown game, odd game id, home's own from= / visit=) -> null */
export function intentRoute(search, games) {
  const q = new URLSearchParams(search || "");
  const known = (id) => !!id && games.some((g) => g.id === id);
  const demo = q.get("demo");
  if (known(demo)) return `create/${demo}/free`;
  const game = q.get("game"), eid = q.get("eid") || "";
  if (known(game) && EID.test(eid)) return `mygames/${game}/${eid}`;
  return null;
}
