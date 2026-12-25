// REG-S1212: a slow game list (one game answers late) must not redraw over the game the person has just picked.
import { test, expect } from "bun:test";
import { Window } from "happy-dom";

const win: any = new Window({ url: "https://console.corporatetambola.com/" });
Object.assign(globalThis, { window: win, document: win.document });

const row = { role: "organizer", game: "bingo", eid: "OLD001", name: "Diwali", status: "completed" };
const games = [{ id: "bingo", name: "Bingo", status: "live", ready: true, features: ["clone"] }];

test("a list that answers after 'Use this game' leaves the choice on screen, and Back then shows the list", async () => {
  const { renderCreateFrom } = await import("../public/screens/createfrom.js");
  const o: any = document.createElement("div"); document.body.replaceChildren(o);
  let onGame: any, finishList: any, finishRead: any;
  const api = {
    listGames: (opts: any) => { onGame = opts.onGame; return new Promise((r) => { finishList = r; }); },
    earlier: () => new Promise((r) => { finishRead = r; }),
  };
  const done = renderCreateFrom(o, { api, names: { bingo: "Bingo" }, colors: {}, games });
  const answer = { game: "bingo", ok: true, rows: [row] };
  onGame(answer);
  o.querySelector('[data-eid="OLD001"] button').click();
  onGame({ game: "luckydraw", ok: true, rows: [] }); // the slow game answers while the earlier game is being read
  expect(o.querySelector("#cf-body").textContent).toContain("Reading the earlier game.");
  finishList({ rows: [row], failed: [], off: [] });
  await done;
  expect(o.querySelector("#cf-body").textContent).toContain("Reading the earlier game.");
  finishRead({ ok: true, old: {} });
  await new Promise((r) => setTimeout(r, 0));
  expect(o.querySelector("#cf-body").textContent).toContain("Which game is the new one?");
  [...o.querySelectorAll("button")].find((b: any) => b.textContent === "Back").click();
  expect(o.querySelector('[data-eid="OLD001"]')).not.toBeNull();
});
