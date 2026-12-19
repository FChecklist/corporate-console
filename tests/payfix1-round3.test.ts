// PAY-FIX-1 round 3 (B2 CON-M1, A2 CON-M1), console 0.4.16 addition, 19 Dec 2026.
// The client pay paths must give the post-payment words after a payment may have been taken, and the pre-payment words before.
// These are text checks of the shipped client files: they fail on the base commit (9bbe244), where the post-payment words do not exist.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const UNCLEAR = "Your payment could not be confirmed. Please do not pay again.";

test("R3-C1 pay-link.js: a failed confirm after the payment frame says the unclear words, not nothing-taken", () => {
  const src = read("public/pay-link.js");
  expect(src).toContain(UNCLEAR);
  expect(src).toMatch(/call\("POST", "\/pay\/link\/confirm", \{[^}]*\}, UNCLEAR\)/);
});

test("R3-C2 zc-flow.js: the confirm after a payment passes the unclear words as its failure text", () => {
  const src = read("packages/game-pack/zc-flow.js");
  expect(src).toContain(UNCLEAR);
  expect(src).toMatch(/payCall\("POST", "\/pay\/confirm", [^;]*PAY\.unclear\)/);
  expect(src).toMatch(/async function payCall\(method, path, body, failText = PAY\.unclear\)/);
});

test("R3-C3 the client shows no pre-payment words on the payee page (round 9: the unclear words only)", () => {
  const src = read("public/pay-link.js");
  expect(src).not.toContain("nothing has been taken from you");
  expect(src).toContain(UNCLEAR);
  expect(src).toMatch(/call\("GET", "\/pay\/link\/info\?t="[^)]*\)/);
});
