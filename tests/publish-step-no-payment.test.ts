// FALSIFIED BY: publish-step-draft-caption-pay, publish-step-next-pay, publish-step-line-pay, publish-step-rehearsal-pay
// CONSOLE 0.4.6, item 3 (owner rule): a game of up to 10 people has nothing to pay, and the console cannot see inside a draft to know the size. So the Publish step (step 5, "Check and publish")
// never mentions payment: not in the console's step banner for a draft (caption, "Next" line, the game row's line), and not on the game's own step 5 screen (the shared pack).
// Step 6 may talk about paying, but says who pays: only a game of more than 10 people.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as S from "../public/core/steps.js";

const PAY = /\bpay(s|ing|ment|ments)?\b|credit|₹|price|cost|buy/i;

test("the console's step banner for a draft (the game is at Publish) says nothing about paying: caption, Next line, row line", () => {
  expect(S.stepsFor("draft").now).toBe(5);
  expect(S.stepsFor("draft").caption).not.toMatch(PAY);
  expect(S.stepSummary("draft").now).not.toMatch(PAY);
  expect(S.stepSummary("draft").next).not.toMatch(PAY);
  expect(S.stepLine("draft")).not.toMatch(PAY);
  expect(S.stepsFor("draft").caption).toContain("press Publish");
});

test("step 5 itself, in the list of six: its own sentence has no payment word; step 6 says that only a game of more than 10 people pays", () => {
  const five = S.STEPS.find((s: any) => s.n === 5)!, six = S.STEPS.find((s: any) => s.n === 6)!;
  expect(five.plain).not.toMatch(PAY);
  expect(six.plain).toMatch(/more than 10 people/);
  expect(six.plain.split(/\s+/).length).toBeLessThanOrEqual(14);
});

test("a game that is published and not paid still says to pay (that is step 6, and only a game of more than 10 people is ever in that state)", () => {
  expect(S.stepsFor("pending").caption).toMatch(/pay/);
  expect(S.stepsFor("pending").now).toBe(6);
});

test("the shared game screen (pack): the code of step 5 and of its rehearsal cards has no payment word in any sentence it shows", () => {
  const src = readFileSync(join(import.meta.dir, "../packages/game-pack/zc-flow.js"), "utf8");
  const block = (from: string, to: string) => { const a = src.indexOf(from), b = src.indexOf(to, a); expect([from, a > -1, b > a]).toEqual([from, true, true]); return src.slice(a, b); };
  const shown = (code: string) => [...code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "").matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1]).filter((s) => /[A-Za-z]{3}/.test(s) && /\s/.test(s));
  const five = shown(block("registry[5] = (box) => {", "/* ---- Step 6"));
  const cards = shown(block("function rehearsalPreview() {", "function rehearsalBlock"));
  expect(five).toContain("Please check everything. You can go back to any step to change it.");
  expect(cards).toContain("Opens after you publish");
  for (const s of [...five, ...cards]) expect([s, PAY.test(s.replace(/the invoice/gi, ""))]).toEqual([s, false]);
}, 60_000);
