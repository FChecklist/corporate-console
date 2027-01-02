// FALSIFIED BY: c050-od2-no-tick, c050-od2-from-ignored, c050-od2-referrer-ignored, c050-od2-boot-no-from, c050-od2-from-beats-link
// Console 0.5.0 (23 Dec 2026, owner UX decision OD-2, option A; NOT deployed). Change ID: unverified (the PR number is the change id).
// OD-2: the Create screen ticks the game the person came for: the game a link names (#/create/<id>), or else the game site the person came from
// (?from=<game> on the arriving address, or the browser's referrer when its origin is a game's own address). Nothing is ticked only when the console cannot tell.
// This replaces the 29 Oct 2026 ruling "nothing ticked on load" (owner decision of 23 Dec 2026). A tick only chooses: nothing is made until the person presses on.
// Each test fails on the old behaviour (the mutations in tools/mutations/c050-*.json put it back).
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const win: any = new Window({ url: "https://console.corporatetambola.com/" });
Object.assign(globalThis, { window: win, document: win.document, location: win.location, Event: win.Event, innerWidth: 1280 });
const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const { renderCreate } = await import("../public/screens/create.js");
const { cameFromGame, intentRoute } = await import("../public/core/intent.js");

// the three live games and one hidden game, with the addresses the build writes into core/games.config.js (origin)
const games = [
  { id: "tambola", name: "Corporate Housie (Tambola)", status: "live", ready: true, origin: "https://housie.corporatetambola.com" },
  { id: "bingo", name: "Corporate Bingo", status: "live", ready: true, origin: "https://bingo.corporatetambola.com" },
  { id: "luckydraw", name: "Corporate Lucky Draw", status: "live", ready: true, origin: "https://luckydraw.corporatetambola.com" },
  { id: "tictactoe", name: "Corporate Tic Tac Toe", status: "live", ready: true, hidden: true, origin: "https://tictactoe.corporatetambola.com" },
];
const names = Object.fromEntries(games.map((g) => [g.id, g.name]));
const spy = () => { const calls: any[] = []; return { calls, api: { capabilities: async () => [], startNew: async (...a: any[]) => { calls.push(a); return { ok: true, url: "https://bingo.test/signin.html?t=x" }; } } }; };
const draw = async (opts: any, api: any = spy().api, gone: string[] = []) => { const o: any = document.createElement("div"); document.body.replaceChildren(o); await renderCreate(o, { api, games, names, colors: {}, go: (u: string) => gone.push(u) } as any, opts); return o; };
const ticked = (o: any) => [...o.querySelectorAll('input[type="radio"]')].filter((r: any) => r.checked).map((r: any) => r.value);
const buttons = (o: any) => [...o.querySelectorAll(".gamepick-form button")].map((b: any) => [b.textContent, b.disabled]);

test("OD-2: a link that names a game (#/create/bingo) ticks that game on load; Continue and the free button are on; its details show; nothing is made by itself", async () => {
  const { api, calls } = spy();
  const o = await draw({ pick: "bingo" }, api);
  expect(ticked(o)).toEqual(["bingo"]);
  expect(buttons(o)).toEqual([["Continue", false], ["Free up to 10 people", false]]);
  expect(o.querySelector('.gamecard[data-game="bingo"]').className).toContain("chosen");
  expect(o.querySelector('[data-for="bingo"]').hidden).toBe(false);
  expect((document.activeElement as any).value).toBe("bingo"); // the focus is on the ticked radio, as before
  await wait(10);
  expect(calls).toEqual([]); // a tick only chooses
});

test("OD-2: one press of Continue goes on with the ticked game (no second choice needed)", async () => {
  const { api, calls } = spy(); const gone: string[] = [];
  const o = await draw({ pick: "luckydraw" }, api, gone);
  o.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true })); await wait(10);
  expect(calls).toEqual([["luckydraw", {}]]);
  expect(gone.length).toBe(1);
});

test("OD-2: with no game in the link, the game site the person came from is ticked", async () => {
  expect(ticked(await draw({ from: "luckydraw" }))).toEqual(["luckydraw"]);
  expect(ticked(await draw({ pick: undefined, free: false, from: "tambola" }))).toEqual(["tambola"]);
});

test("OD-2: the game the link names wins over the site the person came from", async () => {
  expect(ticked(await draw({ pick: "bingo", from: "luckydraw" }))).toEqual(["bingo"]);
  const o = await draw({ pick: "luckydraw", free: true, from: "bingo" }); // a 'Try a free game' link from the Bingo site for Lucky Draw
  expect(ticked(o)).toEqual(["luckydraw"]);
  expect(o.querySelector('[data-free-for="luckydraw"]').textContent).toBe('Corporate Lucky Draw is chosen. Press "Free up to 10 people" to go on.');
});

test("OD-2: nothing is ticked when the console cannot tell: no link and no game site, an unknown or hidden game, or a link to a game that is not offered", async () => {
  for (const opts of [{}, { from: null }, { from: "home" }, { from: "nosuchgame" }, { from: "tictactoe" }, { pick: "nosuchgame" }]) {
    const o = await draw(opts);
    expect([JSON.stringify(opts), ticked(o), buttons(o)]).toEqual([JSON.stringify(opts), [], [["Continue", true], ["Free up to 10 people", true]]]);
  }
  const o = await draw({ pick: "tictactoe", from: "bingo" }); // a link to a game that is not offered: the calm line asks the person to choose; no guess is ticked
  expect(ticked(o)).toEqual([]);
  expect(o.querySelector('[data-not-offered="tictactoe"]')).not.toBe(null);
});

test("OD-2: cameFromGame reads ?from=<game> first, else only the ORIGIN of the referrer against the games' own addresses; anything else is 'cannot tell'", () => {
  expect(cameFromGame("?from=bingo&visit=first", "", games)).toBe("bingo"); // the games' own links to the console carry ?from=<game>
  expect(cameFromGame("?from=bingo&visit=first&demo=luckydraw", "", games)).toBe("bingo"); // (the demo link itself still goes to create/luckydraw/free and wins on Create)
  expect(intentRoute("?from=bingo&visit=first&demo=luckydraw", games)).toBe("create/luckydraw/free");
  expect(cameFromGame("", "https://luckydraw.corporatetambola.com/zc.html?flow=new#x", games)).toBe("luckydraw");
  expect(cameFromGame("?from=tambola", "https://bingo.corporatetambola.com/", games)).toBe("tambola");
  for (const [s, r] of [["", ""], ["?from=home&visit=first", ""], ["?from=nothing", ""], ["", "https://www.example.com/"], ["", "https://bingo.corporatetambola.com.evil.test/"], ["", "http://bingo.corporatetambola.com/"], ["", "not a url"], ["", "https://console.corporatetambola.com/#/home"]])
    expect([s, r, cameFromGame(s, r, games)]).toEqual([s, r, null]);
  expect(intentRoute("?from=bingo&visit=first", games)).toBe(null); // the screen the person lands on does not change: only the tick on Create does
});

test("OD-2: the console's start reads the came-from game once (memory only), passes it to Create, and forgets it at sign-out", () => {
  const boot = read("public/core/boot.js");
  expect(boot).toContain("cameFrom = cameFromGame(location.search, document.referrer, GAMES);");
  expect(boot).toContain('renderCreate(outlet, ctx, { pick: parts[1], free: parts[2] === "free", from: cameFrom })');
  expect(boot).toMatch(/function onSignedOut\(\) \{\n  wanted = null; cameFrom = null;/);
  expect(boot.indexOf("cameFrom = cameFromGame(")).toBeLessThan(boot.indexOf("history.replaceState(")); // read before the address bar is tidied
  expect(read("public/core/intent.js")).not.toMatch(/localStorage|sessionStorage|document\.cookie|fetch\(/); // nothing is stored or sent
});

test("V1: 0.5.0 sits under the newest release 0.5.1, unstamped (not deployed), above 0.4.19; package.json, CHANGELOG and KNOWLEDGE agree and name OD-2", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  expect(rel[11].version).toBe("0.5.6");
  expect(rel[11].releasedAt).toBeNull();
  expect(rel[12].version).toBe("0.5.5");
  expect(rel[12].releasedAt).toBeNull();
  expect(rel[13].version).toBe("0.5.4");
  expect(rel[13].releasedAt).toBeNull();
  // 0.5.3 (WO-07), 0.5.2 (WO-08) and 0.5.1 (WO-03) sit above it too
  expect(rel[14].version).toBe("0.5.3");
  expect(rel[15].version).toBe("0.5.2");
  expect(rel[16].version).toBe("0.5.1");
  expect(rel[17].version).toBe("0.5.0");
  expect(rel[17].releasedAt).toBeNull();
  expect(rel[18].version).toBe("0.4.19");
  expect(rel[17].userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us|I|my)\b/.test(rel[17].userNote)).toBe(false);
  // WO-08c 0.5.6 is the newest
  expect(JSON.parse(read("package.json")).version).toBe("0.5.18");
  const c = read("CHANGELOG.md"), k = read("docs/KNOWLEDGE.md");
  expect(c.indexOf("## 0.5.0 - 23 Dec 2026")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.5.0 ")).toBeLessThan(c.indexOf("## 0.4.19 "));
  expect(k).toContain("## 0.5.0 (23 Dec 2026");
  expect(k.indexOf("## 0.5.0 ")).toBeLessThan(k.indexOf("## 0.4.19 "));
  for (const t of [c, k]) expect(t.includes("OD-2")).toBe(true);
});
