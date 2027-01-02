// A free game whose organizer chose a paid size in the game (row field upgradeTo) is paid for at that size, never at the free game's own size.
import { test, expect, beforeAll, afterAll } from "bun:test";
import { FLAGS } from "../public/core/flags.js";
// This file tests the payment-LINK path, taken when the console's payment screen is switched off (core/flags.js). The screen itself and the
// route to it (switched on since 0.5.18) are tested in pay-screen-p7.test.ts.
beforeAll(() => { FLAGS.payScreen = false; });
afterAll(() => { FLAGS.payScreen = true; });
import { Window } from "happy-dom";

const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: win, document: win.document, location: win.location, sessionStorage: win.sessionStorage });
// @ts-ignore plain browser module
const { openGame, copyPayLink, paySize, PAID_SIZES } = await import("../public/screens/ui.js");
import { PRICE_TABLE } from "../functions/_lib/pay-core";

test("Pay and Copy payment link ask for the chosen size", async () => {
  const asked: string[] = [];
  const ctx = { api: { payLink: async (_g: string, _e: string, o: { item: string }) => { asked.push(o.item); return { ok: false, message: "stop" }; } } };
  const g = { game: "tambola", eid: "free0001", role: "organizer", cap: 10, upgradeTo: 250 };
  await openGame(ctx, g, "pay");
  await copyPayLink(ctx, g);
  await openGame(ctx, { ...g, cap: 100, upgradeTo: undefined }, "pay");
  expect(asked).toEqual(["250", "250", "100"]);
});

test("a people limit between two sizes is paid as the next size up, never as the limit itself", async () => {
  expect(PAID_SIZES).toEqual(PRICE_TABLE.map((r) => r[0]));
  expect([paySize({ cap: 11 }), paySize({ cap: 50 }), paySize({ cap: 100 }), paySize({ cap: 101 }), paySize({ cap: 10, upgradeTo: 250 }), paySize({})]).toEqual(["100", "100", "100", "250", "250", ""]);
  FLAGS.payScreen = true;
  try {
    await openGame({ api: {} }, { game: "luckydraw", eid: "paid0050", role: "organizer", cap: 50 }, "pay");
    expect(win.location.hash).toBe("#/pay/luckydraw/paid0050/100");
  } finally { FLAGS.payScreen = false; }
});
