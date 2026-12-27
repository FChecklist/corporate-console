// FALSIFIED BY: c0413-mygames-null-append, c0413-mygames-null-append-next, c0413-home-nan-word, c0413-billing-undefined-word, c0413-sw-cache-old
// Release 0.4.13 (6 Dec 2026, hotfix for 0.4.12): My games showed the word "nullnullnull" for an organizer who had only completed games (a missing part was handed to append(), which writes "null").
// Each test fails on the old behaviour (tools/mutations/c0413-*.json put it back).
import { test, expect, setDefaultTimeout } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

setDefaultTimeout(60_000);
const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: win, document: win.document, HashChangeEvent: win.HashChangeEvent, Event: win.Event, location: win.location, sessionStorage: win.sessionStorage, alert: () => {}, innerWidth: 1280 });
const { renderMyGames } = await import("../public/screens/mygames.js");
const { renderHome } = await import("../public/screens/home.js");
const { renderBilling } = await import("../public/screens/billing.js");

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const cfg = JSON.parse(read("config/games.json"));
const releases = JSON.parse(read("releases.json"));
const fresh = () => { const o: any = document.createElement("div"); document.body.replaceChildren(o); return o; };
const games = cfg.games.map((g: any) => ({ id: g.id, name: g.name, accent: g.accent, ready: g.ready, status: g.status, ...(cfg.hiddenGames.includes(g.id) ? { hidden: true } : {}) }));
const names = Object.fromEntries(cfg.games.map((g: any) => [g.id, g.name]));
const H = 3600_000;
const grow = (eid: string, o: any = {}) => ({ game: "tambola", eid, name: eid + " party", role: "organizer", roleId: "r", status: "ready", nextAction: "none", startMs: Date.now() + 24 * H, cap: 100, payment: { state: "paid" }, ...o });
const paidRow = (g: any) => ({ game: g.game, eid: g.eid, gameName: g.name, status: "paid", tsMs: Date.now() - 86400_000, amountMinor: 349900, currency: "INR", paidBy: "organizer", invoice: null });
const apiOf = (rows: any[]) => ({ capabilities: async () => [], listGames: async (o: any) => { o && o.onGame && o.onGame({ game: "tambola", ok: true, rows }); return { rows, failed: [], off: [] }; }, byId: { tambola: { origin: "https://housie.test" } }, billing: async () => ({ rows: rows.filter((r) => r.status === "finished").map(paidRow), credits: [], failed: [], off: [] }) });
const ctxOf = (rows: any[]) => ({ api: apiOf(rows), names, colors: {}, games, email: "demo7@demo-test.invalid", go: () => {} });

// the five data shapes that matter: what the person has
const SHAPES: Array<[string, any[]]> = [
  ["only completed games", [grow("DONE001", { status: "finished", startMs: Date.now() - 48 * H }), grow("DONE002", { status: "finished", startMs: Date.now() - 96 * H })]],
  ["no games at all", []],
  ["only drafts", [grow("DRAFT01", { status: "draft", nextAction: "publish" }), grow("DRAFT02", { status: "draft", nextAction: "publish" })]],
  ["only a live game", [grow("LIVE001", { status: "playing", startMs: Date.now() - H })]],
  ["only a not_started game", [grow("NOST001", { status: "not_started", startMs: Date.now() - 2 * H })]],
];
const BAD = /null|undefined|NaN/; // case-sensitive on purpose: these are the words a broken page prints
const badWords = (o: any) => { const t: string = o.textContent; const m = t.match(BAD); return m ? t.slice(Math.max(0, m.index! - 30), m.index! + 30) : null; };
const mygames = async (rows: any[]) => { const o = fresh(); await renderMyGames(o, ctxOf(rows)); return o; };

test("N1: an organizer with ONLY completed games sees the Completed list on My games, and never the word null (the 0.4.12 bug, 'nullnullnull')", async () => {
  const o = await mygames(SHAPES[0][1]);
  expect(o.textContent).not.toContain("null");
  expect(o.textContent).not.toContain("nullnullnull");
  expect(o.querySelector('[data-section="mg-h-done"]')).toBeTruthy();
  expect([...o.querySelectorAll(".donelist [data-eid]")].map((x: any) => x.dataset.eid)).toEqual(["DONE001", "DONE002"]);
  expect(o.querySelector('[data-section="next"]')).toBe(null); // no 'Your next game' strip was invented
  // the body holds only real parts: every child of #mg-body is an element, never a stray text node
  for (const n of [...o.querySelector("#mg-body").childNodes]) expect(n.nodeType).toBe(1);
});

test("N2: only drafts, only a live game, only a not_started game: My games shows each game in its place, with no text node left between the parts", async () => {
  for (const [name, rows] of SHAPES.slice(2)) {
    const o = await mygames(rows);
    expect([name, badWords(o)]).toEqual([name, null]);
    expect([name, [...o.querySelectorAll("[data-eid]")].map((x: any) => x.dataset.eid).sort()]).toEqual([name, rows.map((r) => r.eid).sort()]);
    for (const n of [...o.querySelector("#mg-body").childNodes]) expect([name, n.nodeType]).toEqual([name, 1]);
  }
});

test("N3: no games at all: My games says so kindly, with no stray word", async () => {
  const o = await mygames([]);
  expect(o.textContent).toContain("No games yet.");
  expect(badWords(o)).toBe(null);
});

test("N4: GUARD: My games, Home and Billing, for each of the five shapes (and each My games filter), show none of the words null, undefined or NaN anywhere", async () => {
  for (const [name, rows] of SHAPES) {
    const c = ctxOf(rows);
    const home = fresh(); await renderHome(home, c);
    expect([name, "home", badWords(home)]).toEqual([name, "home", null]);
    expect(home.textContent.length).toBeGreaterThan(40); // it did draw something
    const bill = fresh(); await renderBilling(bill, c);
    expect([name, "billing", badWords(bill)]).toEqual([name, "billing", null]);
    expect(bill.querySelector("h2.sechead")).toBeTruthy();
    const mg = fresh(); await renderMyGames(mg, c);
    expect([name, "mygames", badWords(mg)]).toEqual([name, "mygames", null]);
    for (const f of ["next", "completed", "draft", "all"]) {
      (([...mg.querySelectorAll('input[name="mf"]')].find((x: any) => x.value === f)) as any).click();
      expect([name, "mygames/" + f, badWords(mg)]).toEqual([name, "mygames/" + f, null]);
    }
  }
});

test("N5: the code never hands a possibly missing part to append(): a source scan of every public screen and core file finds no append(next ? ... : null) pattern", () => {
  const files = ["screens", "core"].flatMap((d) => readdirSync(join(root, "public", d)).filter((f) => f.endsWith(".js")).map((f) => `public/${d}/${f}`));
  for (const f of files) {
    const s = read(f);
    // a multi-line .append( ... ) whose arguments end a line with ': null,' or '? null' is the old pattern
    expect([f, /\.append\(\s*\n?[^;]*:\s*null\s*,/.test(s.replace(/\.filter\(Boolean\)/g, "")) && !/\.append\(\.\.\.\[/.test(s)]).toEqual([f, false]);
  }
  expect(read("public/screens/mygames.js")).toContain(".filter(Boolean)");
});

test("V1: version 0.4.13 is the newest release, dated 6 Dec 2026 after 0.4.12's stamp (07:31 UTC) and already past, with a plain sentence; package.json, CHANGELOG, KNOWLEDGE and the offline worker cache agree", () => {
  const r = releases.find((x: any) => x.version === "0.4.13");
  expect(r.version).toBe("0.4.13");
  expect(releases.find((x: any) => x.version === "0.4.12").version).toBe("0.4.12");
  expect(Date.parse(r.releasedAt)).toBeGreaterThan(Date.parse("2026-12-06T07:31:00Z"));
  expect(Date.parse(r.releasedAt)).toBeLessThan(Date.now());
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-06");
  expect(r.note).toContain("Not deployed");
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  // 0.4.14 now sits above it (hotfix)
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.10").version);
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.13 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.13 ")).toBeLessThan(c.indexOf("## 0.4.12 ")); // the earlier entries are kept, 0.4.13 on top
  expect(c.indexOf("## 0.4.12 ")).toBeLessThan(c.indexOf("## 0.4.11 "));
  expect(read("docs/KNOWLEDGE.md")).toContain("## 2q. What 0.4.13 changed");
  expect(read("public/sw.js")).toContain('const CACHE = "console-shell-v8"');
});
