// The shared setup screens (packages/game-pack/zc-flow.js) with a game that offers 3 tickets, and with one that does not.
// The real screen code runs in a DOM; only its server calls are answered here.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";

const src = readFileSync(new URL("../packages/game-pack/zc-flow.js", import.meta.url), "utf8");
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

/** The screens opened on a saved game that holds `saved` tickets, for a game that offers `offers`. */
async function open(offers: number[], saved: number) {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=E1" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZFLOW_GAME = { brand: "Other Game", tickets: offers };
  win.sessionStorage.setItem("ctz-org", "test-organizer");
  const calls: string[] = [];
  const fetchFake = async (u: unknown, o: any = {}) => {
    calls.push((o.method || "GET") + " " + String(u));
    return new Response(JSON.stringify({ draft: true, tickets: saved }), { headers: { "content-type": "application/json" } });
  };
  for (const k of ["Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if (win[k] === undefined) win[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", "MutationObserver", src)(win, win.document, win.location, fetchFake, win.sessionStorage, globalThis.crypto, win.MutationObserver);
  await wait();
  return { win, api: win.ZFLOW, calls, infoCalls: () => calls.filter((c) => /^GET .*\/info$/.test(c)).length };
}

test("a game that offers 3 tickets opens a saved game at its number and has its own break limit", async () => {
  for (const n of [1, 2, 3]) expect((await open([1, 2, 3], n)).api.prizes.tix).toBe(n);
  const { api } = await open([1, 2, 3], 3);
  expect(api.breakMax(3, false)).toBe(7);
  expect(api.breakMax(3, true)).toBe(6);
  const many = Array.from({ length: 8 }, () => ({ title: "", link: "" }));
  expect(api.breakProblems(many, 3, false)).toEqual(["You can add up to 7 message breaks for a 3-ticket game."]);
});

test("a game that offers only 1 or 2 tickets is unchanged: no extra call, same limits", async () => {
  for (const offers of [[1], [1, 2]]) {
    const three = await open([1, 2, 3], 2), other = await open(offers, 2);
    expect(other.infoCalls()).toBe(three.infoCalls() - 1); // only the screen's own start-up check
    expect(other.api.prizes.tix).toBe(1);
    expect(other.api.breakMax(1, false)).toBe(3);
    expect(other.api.breakMax(2, false)).toBe(5);
    expect(other.api.breakMax(1, true)).toBe(2);
  }
});
