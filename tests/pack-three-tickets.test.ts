// The shared setup screens (packages/game-pack/zc-flow.js) with a game that offers 3 tickets, and with one that does not.
// The real screen code runs in a DOM; only its server calls are answered here, and every body it sends is kept.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";

const src = readFileSync(new URL("../packages/game-pack/zc-flow.js", import.meta.url), "utf8");
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const HOUSES = [{ id: "early5", label: "Early Five", how: "Five numbers." }, { id: "full", label: "Full House", how: "All numbers." }];

/** The screens opened on a saved game. `server` can be changed by the test while the screen is open. */
async function open(offers: number[], saved: number, more: Record<string, unknown> = {}) {
  const server = { tickets: saved, infoFails: false, hold: null as Promise<void> | null, info: more };
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=E1" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZFLOW_GAME = { brand: "Other Game", tickets: offers };
  win.ZG = { PRIZE_HOUSES: HOUSES, roundAt: () => 1, ticketsFor: (_e: string, _p: string, n: number) => Array.from({ length: n }, () => [[1, null, 21], [null, 33, 45]]) };
  win.sessionStorage.setItem("ctz-org", "test-organizer");
  const calls: { method: string; path: string; body: any }[] = [];
  const fetchFake = async (u: unknown, o: any = {}) => {
    const c = { method: o.method || "GET", path: String(u), body: o.body ? JSON.parse(o.body) : undefined };
    calls.push(c);
    const reply = (j: unknown, status = 200) => new Response(JSON.stringify(j), { status, headers: { "content-type": "application/json" } });
    if (c.method === "GET" && c.path.endsWith("/info")) {
      const held = server.hold, t = server.tickets;
      if (held) await held;
      return server.infoFails ? reply({ error: "no" }, 500) : reply({ draft: true, tickets: t, ...server.info });
    }
    if (c.body?.tickets) server.tickets = c.body.tickets;
    return reply({});
  };
  for (const k of ["Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout", "Uint8Array"]) if (win[k] === undefined) win[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", "MutationObserver", src)(win, win.document, win.location, fetchFake, win.sessionStorage, globalThis.crypto, win.MutationObserver);
  await wait();
  const api = win.ZFLOW;
  const click = async (sel: string) => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.click(); await wait(); };
  const step = async (n: number) => { api.prizes.sel = { full: { on: true, n: 1, gift: "Gift hamper", other: "", worth: "" } }; api.state.done = { 1: true, 2: true, 3: n > 3 }; api.state.open = n; api.state.view = "steps"; api.draw(); await wait(); };
  /** Press the step's Save button and give back the body it sent. */
  const save = async (n: 3 | 4) => { const at = calls.length; await click("#zf-save" + n); await wait(); const p = calls.slice(at).filter((c) => c.method === "PATCH"); expect([p.length, p.length ? "" : win.document.querySelector("#zf-msg, #zf-msg3, #zf-msg4")?.textContent]).toEqual([1, ""]); return p[0].body; };
  return { win, api, server, calls, click, step, save, infoCalls: () => calls.filter((c) => c.method === "GET" && c.path.endsWith("/info")).length };
}

test("a game that offers 3 tickets opens a saved game at its number and both save steps keep it", async () => {
  for (const n of [1, 2, 3]) {
    const s = await open([1, 2, 3], n);
    expect(s.api.prizes.tix).toBe(n);
    await s.step(3); expect((await s.save(3)).tickets).toBe(n);
    await s.step(4); expect((await s.save(4)).tickets).toBe(n);
  }
});

test("a ticket count that cannot be read is never sent as 1: both save steps send no count", async () => {
  const s = await open([1, 2, 3], 3);
  const t = await open([1, 2, 3], 3);
  for (const x of [s, t]) { x.server.infoFails = true; x.api.prizes.known = false; x.api.prizes.saved = undefined; x.api.prizes.tix = 1; }
  await s.step(3); expect("tickets" in (await s.save(3))).toBe(false);
  await t.step(4); expect("tickets" in (await t.save(4))).toBe(false);
  expect(t.server.tickets).toBe(3);
});

test("Brand step drawn before the count arrives, or after it changed elsewhere, sends the count the game holds now", async () => {
  const s = await open([1, 2, 3], 1);
  await s.step(4);
  s.server.tickets = 3; // changed elsewhere after this step was drawn with 1
  expect((await s.save(4)).tickets).toBe(3);
});

test("a ticket choice the person pressed is kept when a late answer arrives, and is what Prizes saves", async () => {
  const s = await open([1, 2, 3], 3);
  let release!: () => void;
  s.server.hold = new Promise<void>((r) => { release = r; });
  const late = s.api.resolveTickets();
  await s.step(3); await s.click('[data-tix="2"]');
  release(); await late; s.server.hold = null;
  expect(s.api.prizes.tix).toBe(2);
  expect((await s.save(3)).tickets).toBe(2);
});

test("Make a copy of a 3-ticket game: the copy and its save steps stay at 3, even if the count cannot be read again", async () => {
  const s = await open([1, 2, 3], 3, { draft: false, cancelled: true, startMs: Date.now() - 86400000 });
  expect(s.api.state.view).toBe("dash");
  s.api.prizes.tix = s.api.prizes.saved = 1; // whatever the screen held before
  await s.click("#zf-copygame");
  expect(s.calls.find((c) => c.method === "POST" && c.path === "/api/z")!.body.tickets).toBe(3);
  expect(s.api.prizes.tix).toBe(3);
  s.server.info = {};
  await s.step(3); expect((await s.save(3)).tickets).toBe(3);
  await s.step(4); expect((await s.save(4)).tickets).toBe(3);
});

test("3 tickets: its own break limit, and sample tickets named A, B and C", async () => {
  const s = await open([1, 2, 3], 3);
  expect(s.api.breakMax(3, false)).toBe(7);
  expect(s.api.breakMax(3, true)).toBe(6);
  const many = Array.from({ length: 8 }, () => ({ title: "", link: "" }));
  expect(s.api.breakProblems(many, 3, false)).toEqual(["You can add up to 7 message breaks for a 3-ticket game."]);
  await s.step(5);
  expect([...s.win.document.querySelectorAll(".zf-pvticket")].map((e: any) => e.getAttribute("aria-label"))).toEqual(["Ticket A", "Ticket B", "Ticket C"]);
});

test("a game that offers only 1 or 2 tickets is unchanged: no extra call, same limits", async () => {
  for (const offers of [[1], [1, 2]]) {
    const three = await open([1, 2, 3], 2), other = await open(offers, 2);
    expect(other.infoCalls()).toBe(three.infoCalls() - 1); // only the screen's own start-up check
    expect(other.api.prizes.tix).toBe(1);
    await other.step(3); expect((await other.save(3)).tickets).toBe(1);
    await other.step(4); expect((await other.save(4)).tickets).toBe(1);
    expect(other.infoCalls()).toBe(1);
    expect(other.api.breakMax(1, false)).toBe(3);
    expect(other.api.breakMax(2, false)).toBe(5);
    expect(other.api.breakMax(1, true)).toBe(2);
  }
});
