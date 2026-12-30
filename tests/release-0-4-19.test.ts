// FALSIFIED BY: c0419-signin-line-old, c0419-hidden-note-soon, c0419-accept-label-back, c0419-chooser-soon-back
// Console 0.4.19 (23 Dec 2026, audit fixes; NOT deployed). Change ID: unverified (the PR number is the change id).
// Each test reads the real screen code and fails on the old behaviour (the mutations in tools/mutations/c0419-*.json put it back):
//   REG-S1326 (decision 40): the one line below the sign-in button is the approved sentence, word for word.
//   REG-S0475 (rule C7): nothing that cannot be played is shown: no "Coming soon" / "Opening soon" tile, card or note.
//   REG-S0495 (rule L2): no "Accept" button anywhere; invitations are answered with "Say yes" / "Say no".
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const win: any = new Window({ url: "https://console.corporatetambola.com/" });
Object.assign(globalThis, { window: win, document: win.document, location: win.location, Event: win.Event, innerWidth: 1280 });
const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LINE = "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules.";

test("REG-S1326: sign-in shows ONE tiny line below the action button, the approved sentence with its three links, and no box or Accept", async () => {
  const { renderSignIn } = await import("../public/screens/signin.js");
  const o: any = document.createElement("div"); document.body.replaceChildren(o);
  renderSignIn(o, { api: { auth: { request: async () => ({ ok: true, json: {} }), verify: async () => ({ ok: false, json: {} }) } }, onSignedIn: async () => {}, resendAfterMs: 0, termsUrl: "https://home.test/terms" });
  const line = o.querySelector("#si-terms");
  expect(line.textContent).toBe(LINE);
  expect([...line.querySelectorAll("a")].map((a: any) => a.textContent)).toEqual(["Terms and Conditions", "Privacy and Data", "Game rules"]);
  const btn = o.querySelector("button[type=submit]");
  expect(btn.textContent).toBe("Get your code");
  expect(btn.compareDocumentPosition(line) & 4).toBeTruthy(); // below the button
  expect(o.querySelectorAll('input[type="checkbox"]').length).toBe(0);
  expect([...o.querySelectorAll("button")].some((b: any) => /^accept$/i.test(b.textContent.trim()))).toBe(false);
});

test("REG-S0475: Create shows no tile, card or note that says 'soon', for a game in test mode, a game not built, or a link to a hidden game", async () => {
  const { renderCreate, NOT_OFFERED } = await import("../public/screens/create.js");
  const games = [
    { id: "tambola", name: "Corporate Housie (Tambola)", status: "live", ready: true },
    { id: "bingo", name: "Corporate Bingo", status: "opening", ready: false },
    { id: "luckydraw", name: "Corporate Lucky Draw", status: "planned", ready: false },
    { id: "tictactoe", name: "Tic Tac Toe", status: "live", ready: true, hidden: true },
  ];
  for (const pick of [undefined, "tictactoe", "bingo"]) {
    const o: any = document.createElement("div"); document.body.replaceChildren(o);
    await renderCreate(o, { api: { capabilities: async () => [], startNew: async () => ({ ok: false }) }, games, names: {}, colors: {} } as any, pick ? { pick } : {});
    expect([pick, /coming soon|opening soon/i.test(o.textContent)]).toEqual([pick, false]);
    expect([pick, o.querySelectorAll(".tile, .soonword").length]).toEqual([pick, 0]);
    expect([...o.querySelectorAll(".gamecard")].map((c: any) => c.dataset.game)).toEqual(["tambola"]);
    const note = o.querySelector("[data-not-offered]");
    expect([pick, note ? note.textContent : null]).toEqual([pick, pick ? NOT_OFFERED : null]);
  }
  expect(NOT_OFFERED).toBe("That game is not offered here. Please choose one of the games below.");
});

test("REG-S0475: the /games/ chooser shows only live games, with no 'Opening soon' card", async () => {
  const { chooserHtml } = await import("../chooser.mjs");
  const cfg = JSON.parse(read("config/games.json"));
  const env = Object.keys(cfg.consoleOrigin)[0];
  const notLive = { ...cfg, hiddenGames: [], games: cfg.games.map((g: any) => (g.id === "bingo" ? { ...g, status: "opening", ready: false } : g)) };
  const html = chooserHtml(notLive, env);
  expect(html).not.toMatch(/soon/i);
  expect(html).not.toContain("g-bingo\"><h2>");
});

test("REG-S0495: an invitation on Home and on My games is answered with Say yes / Say no; no button anywhere says Accept; the answers sent stay accept / decline", async () => {
  const { INVITE_YES, INVITE_NO, rowActions } = await import("../public/core/status.js");
  expect([INVITE_YES, INVITE_NO]).toEqual(["Say yes", "Say no"]);
  const inv = { game: "bingo", eid: "INV0019", name: "Friday quiz", role: "host", roleId: "r1", status: "ready", nextAction: "accept", startMs: Date.now() + 86_400_000, cap: 50, payment: { state: "paid" } };
  expect(rowActions(inv).map((a: any) => [a.id, a.label])).toEqual([["accept", "Say yes"], ["decline", "Say no"]]);
  const calls: string[] = [];
  const api: any = { listGames: async (o: any) => { o && o.onGame && o.onGame({ game: "bingo", ok: true, rows: [inv] }); return { rows: [inv], failed: [], off: [] }; }, capabilities: async () => [], byId: {}, answerInvitation: async (_g: string, _e: string, _r: string, op: string) => { calls.push(op); return { ok: true }; }, billing: async () => ({ rows: [], credits: [] }) };
  const ctx = { api, names: { bingo: "Bingo" }, colors: {}, games: [{ id: "bingo", name: "Bingo", status: "live", ready: true }], email: "demo19@demo-test.invalid" };
  const { renderHome } = await import("../public/screens/home.js");
  const { renderMyGames } = await import("../public/screens/mygames.js");
  for (const render of [renderHome, renderMyGames]) {
    const o: any = document.createElement("div"); document.body.replaceChildren(o);
    await render(o, ctx as any); await wait(20);
    const words = [...o.querySelectorAll("button")].map((b: any) => b.textContent.trim());
    expect(words).toContain("Say yes");
    expect(words).toContain("Say no");
    expect(words.some((w) => /^(accept|decline)$/i.test(w))).toBe(false);
  }
  const o: any = document.createElement("div"); document.body.replaceChildren(o);
  await renderHome(o, ctx as any); await wait(20);
  ([...o.querySelectorAll("button")].find((b: any) => b.textContent.trim() === "Say yes") as any).click(); await wait(20);
  expect(calls).toEqual(["accept"]); // the bridge contract is unchanged
  for (const f of ["public/core/status.js", "public/screens/home.js", "public/screens/mygames.js"]) expect([f, /button\("Accept"|label: "Accept"/.test(read(f))]).toEqual([f, false]);
});

test("V1: 0.4.19 sits under 0.5.0 (the newest release is 0.5.1), unstamped (not deployed), above 0.4.18; package.json, CHANGELOG and KNOWLEDGE agree and name the fixed point ids", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  expect(rel[11].version).toBe("0.5.6");
  expect(rel[11].releasedAt).toBeNull();
  expect(rel[12].version).toBe("0.5.5");
  expect(rel[12].releasedAt).toBeNull();
  expect(rel[13].version).toBe("0.5.4");
  expect(rel[13].releasedAt).toBeNull();
  // 0.5.3 (WO-07), 0.5.2 (WO-08), 0.5.1 (WO-03) and 0.5.0 (OD-2), all unstamped, sit above it too
  expect(rel[14].version).toBe("0.5.3");
  expect(rel[15].version).toBe("0.5.2");
  expect(rel[16].version).toBe("0.5.1");
  expect(rel[17].version).toBe("0.5.0");
  expect(rel[18].version).toBe("0.4.19");
  expect(rel[18].releasedAt).toBeNull();
  expect(rel[19].version).toBe("0.4.18");
  // WO-08c 0.5.6 is the newest
  expect(JSON.parse(read("package.json")).version).toBe("0.5.18");
  const c = read("CHANGELOG.md"), k = read("docs/KNOWLEDGE.md");
  expect(c.indexOf("## 0.4.19 - 23 Dec 2026")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.19 ")).toBeLessThan(c.indexOf("## 0.4.18 "));
  expect(k).toContain("## 0.4.19 (23 Dec 2026");
  for (const id of ["REG-S1326", "REG-S0475", "REG-S0495"]) { expect([id, c.includes(id)]).toEqual([id, true]); expect([id, k.includes(id)]).toEqual([id, true]); }
});
