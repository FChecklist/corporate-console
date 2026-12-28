// Console 0.4.3: the address a person arrives with is honoured. Home's "Try a free game" links (?demo=<game>) land on Create with that game's free button ready
// (0.5.0, OD-2 of 23 Dec 2026: and that game ticked, replacing the 29 Oct 2026 "nothing ticked" ruling);
// a game's own redirect (?game=&eid=) lands on My games with that game marked. Following a link never creates, opens or pays anything by itself.
import { test, expect, setDefaultTimeout } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { intentRoute } from "../public/core/intent.js";

setDefaultTimeout(60_000);
const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: win, document: win.document, HashChangeEvent: win.HashChangeEvent, Event: win.Event, location: win.location, alert: () => {}, innerWidth: 1280 });
const { renderCreate } = await import("../public/screens/create.js");
const { renderMyGames } = await import("../public/screens/mygames.js");

const games = [{ id: "bingo", name: "Corporate Bingo", status: "live" }, { id: "luckydraw", name: "Corporate Lucky Draw", status: "live" }, { id: "tictactoe", name: "Corporate Tic Tac Toe", status: "live", hidden: true }];
const names = Object.fromEntries(games.map((g) => [g.id, g.name]));
const fresh = () => { const o = document.createElement("div"); document.body.replaceChildren(o); return o; };

test("the address words become a screen of this console, and anything odd is ignored", () => {
  expect(intentRoute("?from=home&visit=first&demo=luckydraw", games)).toBe("create/luckydraw/free");
  expect(intentRoute("?game=bingo&eid=AB-12cd", games)).toBe("mygames/bingo/AB-12cd");
  for (const s of ["", "?from=home&visit=first", "?demo=nothing", "?game=bingo", "?eid=AB12", "?game=nothing&eid=AB12", "?game=bingo&eid=a", "?game=bingo&eid=../x/y", "?game=bingo&eid=%3Cb%3E1234"]) expect([s, intentRoute(s, games)]).toEqual([s, null]);
});

test("a demo link: that game is ticked (0.5.0, OD-2), its radio has the focus and a line says what to press; nothing is started by itself", async () => {
  const o = fresh(); let started = 0;
  const api = { startNew: async () => { started++; return { ok: false }; }, capabilities: async () => [] };
  await renderCreate(o, { api, names, colors: {}, games }, { pick: "luckydraw", free: true });
  const tile = o.querySelector('.gamecard[data-game="luckydraw"]')!; // 0.4.12: a card with a radio; the link marks it and puts the focus on its radio; 0.5.0 (OD-2): and ticks that game, and only that game
  expect(tile.className).toContain("picked");
  expect((document.activeElement as any).value).toBe("luckydraw");
  expect(tile.contains(document.activeElement as any)).toBe(true);
  expect([...o.querySelectorAll('input[type="radio"]:checked')].map((r: any) => r.value)).toEqual(["luckydraw"]);
  expect((o.querySelector("[data-free]") as any).disabled).toBe(false); // the free button is ready: one press goes on
  expect(o.querySelector('[data-free-for="luckydraw"]')!.textContent).toContain("up to 10 people");
  expect(started).toBe(0);
});

test("a demo link for a hidden game offers no way to start it (and ticks nothing); an ordinary pick focuses that game's radio and ticks it (0.5.0, OD-2)", async () => {
  const api = { capabilities: async () => [] };
  const o = fresh();
  await renderCreate(o, { api, names, colors: {}, games }, { pick: "tictactoe", free: true });
  expect(o.querySelector("[data-free-for]")).toBe(null);
  expect(o.querySelectorAll('input[type="radio"]:checked').length).toBe(0); // a game that is not offered is never ticked in its place
  expect(o.querySelector('[data-not-offered="tictactoe"]')).not.toBe(null); // 0.4.19: a calm "not offered here" line, never "coming soon" (rule C7)
  const o2 = fresh();
  await renderCreate(o2, { api, names, colors: {}, games }, { pick: "bingo" });
  expect((document.activeElement as any).value).toBe("bingo");
  expect([...o2.querySelectorAll('input[type="radio"]:checked')].map((r: any) => r.value)).toEqual(["bingo"]);
  expect(o2.querySelector("[data-free-for]")).toBe(null);
});

const row = (eid: string) => ({ game: "luckydraw", eid, role: "organizer", status: "draft", startMs: Date.now() + 86_400_000, cap: 10, pack: 0, name: "Draw " + eid, payment: { state: "none" }, nextAction: "publish" });
const listApi = (rows: any[]) => ({ capabilities: async () => [], listGames: async () => ({ rows, failed: [], results: [] }) });

test("a game redirect: the named game is marked in My games; a game that is not in the list is said so", async () => {
  const o = fresh();
  await renderMyGames(o, { api: listApi([row("LD-aaaa"), row("LD-bbbb")]), names, colors: {}, games }, { game: "luckydraw", eid: "LD-bbbb" });
  expect([...o.querySelectorAll(".gcard.picked")].map((c: any) => c.dataset.eid)).toEqual(["LD-bbbb"]);
  expect(o.querySelector("[data-not-listed]")).toBe(null);
  const o2 = fresh();
  await renderMyGames(o2, { api: listApi([row("LD-aaaa")]), names, colors: {}, games }, { game: "bingo", eid: "ZZ-9999" });
  expect(o2.querySelector(".gcard.picked")).toBe(null);
  expect(o2.querySelector('[data-not-listed="ZZ-9999"]')!.textContent).toContain("is not in this list");
});

test("the console's start passes the arriving link on to those screens, also after signing in", () => {
  const boot = readFileSync(join(import.meta.dir, "../public/core/boot.js"), "utf8");
  expect(boot).toContain('wanted = intentRoute(location.search, GAMES) || wanted;');
  expect(boot).toContain('location.hash = "#/" + (wanted || "home")');
  expect(boot).toContain('free: parts[2] === "free"');
  expect(boot).toContain("namedGame(parts[1], parts[2], GAMES)");
});
