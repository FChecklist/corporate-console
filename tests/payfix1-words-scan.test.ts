// PAY-FIX-1 round 8 (audit PAY1-A7 C-M3). THE WORDS SCAN. It reads every string a payer can see on a payment path and fails when
// one is not classified. The sources: functions/_lib/pay-core.ts (the server's words), public/pay-link.js (the payee page),
// packages/game-pack/zc-flow.js (the pay step: the PAY block and every line that uses a pay function), public/screens/billing.js (pay lines).
// Classes (the owner's rule):
//   "after"   the after-payment words. Each must be EXACTLY one of the words afterCapture() can produce (pay-core MSG.unclear, noCredit, review, pending).
//   "pre"     words that are true only before any capture (the proof is in the CHANGELOG table). Only these may carry a forbidden phrase,
//             and they may not appear on a payee confirm line or on a payee event line (those follow a window).
//   "neutral" words that are true after a payment and carry no forbidden phrase.
// Rules: R1 every scanned string is classified; R2 an "after" string is exactly an afterCapture word; R3 a forbidden phrase appears only in
// a "pre" string; R4 a "pre" string is not on a line that handles a payment window's answer (pay-link.js confirm and event lines).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { MSG } from "../functions/_lib/pay-core";

const ROOT = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");
const FORBIDDEN = ["nothing has been taken", "pay with the e-mail", "try again", "ask the organizer for a new one", "credits are safe", "on its way"]; // "added automatically" is correct in the generic unclear words; the refusal table checks it per code
const PAYFN = /PAY\.|pay\.|payCall|payClick|payWatch|payOverlay|payPaid|payCheckOnce|payRedraw|payAsk|payItem|payLoad/;

// every string literal of a line (comments removed; SQL and content types skipped: they are not words)
function literals(line: string): string[] {
  const code = line.replace(/\s\/\/ .*$/, "");
  const out: string[] = [];
  for (const m of code.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
    const v = m[1];
    if (v.includes(" ") && v.length >= 12 && !/^(SELECT|INSERT|UPDATE|DELETE|DO |GET,|content-|text\/|application\/|x-)/.test(v) && !v.includes("pay_")) out.push(v);
  }
  return out;
}
// the scanned lines of a source, with their file and line number
function scanned(path: string, keep: (line: string, i: number, all: string[]) => boolean) {
  const lines = read(path).split("\n");
  const out: Array<{ where: string; line: string; text: string }> = [];
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (!keep(line, i, lines)) return;
    for (const text of literals(line)) out.push({ where: `${path}:${i + 1}`, line, text });
  });
  return out;
}

// the classification: a literal is classified by its prefix (the first words of the string are enough to be unique)
const CLASSES: Array<[string, "after" | "pre" | "neutral"]> = [
  // ---- after-payment words (must equal an afterCapture word; checked by R2)
  ["Your payment could not be confirmed.", "after"],
  ["Your payment needs help.", "after"],
  ["Your payment is being checked.", "after"],
  // ---- pre-capture words (proven before any capture; see the CHANGELOG table)
  ["Payment is not available just now", "pre"], // BUSY: the call cannot capture (quote, info, link create, payee start)
  ["This game size is not on the price list", "pre"], // NO_ITEM: catalogueItem before any write (gamepay.js:38)
  ["No credit pack covers this game yet", "pre"], // NO_PACK: openOrder after trySettle insufficient (gamepay.js:157, :232)
  ["The price of this game has just changed", "pre"], // PRICE: gameStart:214, linkStart:368, linkInfo:339 (no capture)
  ["This game could not be paid just now", "pre"], // REFUSED_BEFORE: gameStart:217, :223; createLink:309, :313
  ["This payment link is not valid any more", "pre"], // LINK: linkOf:294-297 before any write (payee start on a link that was never paid)
  ["You need a few more credits", "pre"], // SHORT: game start answered insufficient, no capture (trySettle)
  // ---- neutral words (true after a payment; no forbidden phrase)
  ["Thank you. The game is paid", "neutral"],
  ["This game is already paid", "neutral"],
  ["Checking your payment.", "neutral"],
  ["Your secure payment window is open", "neutral"],
  ["Open the payment window again", "neutral"],
  ["Secure payment", "neutral"],
  ["Please type your e-mail address", "neutral"],
  ["Please type your email address", "neutral"],
  ["Please sign in to your console", "neutral"],
  ["Paying for games is not open yet", "neutral"],
  ["This request did not come from a Corporate Games page", "neutral"],
  ["You already have enough credits", "neutral"],
  ["Payment is in Indian rupees or US dollars", "neutral"],
  ["The request is not complete", "neutral"],
  ["Please wait a little, then look again", "neutral"],
  ["Nothing is due on this link yet", "neutral"],
  ["The organizer asked you to pay for this game", "neutral"],
  ["This game is already paid for", "neutral"],
  ["Amount due", "neutral"],
  ["There is nothing at this address", "neutral"],
  ["This notice could not be checked", "neutral"],
  ["Credits for your game", "neutral"],
  ["Corporate Games", "neutral"],
  ["Corporate Housie", "neutral"],
  ["Corporate Bingo", "neutral"],
  ["Corporate Tic Tac Toe", "neutral"],
  ["Corporate Snakes and Ladders", "neutral"],
  ["Corporate Luck by Chance", "neutral"],
  ["Corporate Lucky Draw", "neutral"],
  ["moneypenny not configured", "neutral"],
  ["unknown game", "neutral"],
  ["Game only starts when you pay", "neutral"],
  ["The payment is small", "neutral"],
  ["You don't have to buy software", "neutral"],
  ["First publish your game and pay", "neutral"],
  ["Published, payment pending", "neutral"],
  ["Published, nothing to pay", "neutral"],
  ["Payment pending", "neutral"],
  ["Payment is pending", "neutral"],
  ["Payment is taken by IT Services", "neutral"],
  ["No personal details needed", "neutral"],
  ["Thank you. Your game is paid and ready", "neutral"],
  ["This game is not in your account", "pre"], // NOT_YOURS: ownership is checked before any call (mine, pay-core)
  ["The size of this game has changed", "pre"], // SIZE_CHANGED: same check, before any call
  ["Please copy the payment link by hand", "neutral"],
  ["It works until", "neutral"],
  ["Copy payment link", "neutral"],
  ["Copy Payment Link", "neutral"],
  ["Payment link", "neutral"],
  ["Payment link copied", "neutral"],
  ["Waiting for your payment", "neutral"],
  ["Payment waiting", "neutral"],
  ["Nothing to pay", "neutral"],
  ["Cost of this game", "neutral"],
  ["Your existing credits", "neutral"],
  ["Checking your credits", "neutral"],
  ["Pay with your credits", "neutral"],
  ["Open your Game dashboard", "neutral"],
  ["Sign in to your console", "neutral"],
  ["zf-banner paid", "neutral"],
  ["Payment is pending and the start time has passed", "neutral"],
  ["This game was cancelled", "neutral"],
  ["Credit is used automatically", "neutral"],
  ["If you cancel a paid game", "neutral"],
  ["Currency for the payment", "neutral"],
  ["A game that waits for payment", "neutral"],
  ["No payments yet", "neutral"],
  ["Your receipts and invoices", "neutral"],
  ["Download the list as CSV", "neutral"],
  ["a finance link", "neutral"],
];
// the after-payment words the server can produce, from pay-core (R2 compares client copies with these)
const AFTER_WORDS = [MSG.unclear, MSG.noCredit, MSG.review, MSG.pending];
const classify = (s: string): "after" | "pre" | "neutral" | null => {
  for (const [prefix, cls] of CLASSES) if (s.startsWith(prefix) || s.trim().startsWith(prefix)) return cls;
  return null;
};

function allScanned() {
  const pc = scanned("functions/_lib/pay-core.ts", () => true);
  const pl = scanned("public/pay-link.js", () => true);
  const zc = scanned("packages/game-pack/zc-flow.js", (line, i) => (i >= 215 && i <= 231) || PAYFN.test(line));
  const bl = scanned("public/screens/billing.js", (line) => /\/pay\/|pay/i.test(line));
  return [...pc, ...pl, ...zc, ...bl];
}

test("R1: every payer-visible string on a payment path is classified (a new string fails here until it is classified)", () => {
  const unclassified = [...new Set(allScanned().filter((x) => classify(x.text) === null).map((x) => `${x.where}: ${x.text.slice(0, 90)}`))];
  expect(unclassified).toEqual([]);
});

test("R2: every after-payment string is exactly a word afterCapture() can produce", () => {
  const bad = allScanned()
    .filter((x) => classify(x.text) === "after")
    .filter((x) => !AFTER_WORDS.includes(x.text))
    .map((x) => `${x.where}: ${x.text.slice(0, 90)}`);
  expect([...new Set(bad)]).toEqual([]);
});

test("R3: a forbidden phrase appears only in a pre-capture string (where the proof is)", () => {
  const bad: string[] = [];
  for (const x of allScanned()) {
    const f = FORBIDDEN.find((p) => x.text.toLowerCase().includes(p));
    if (f && classify(x.text) !== "pre") bad.push(`${x.where}: "${f}" in ${classify(x.text)} string`);
  }
  expect([...new Set(bad)]).toEqual([]);
});

test("R4: a pre-capture string is not on a payee confirm line or a payment-window event line (those follow a capture)", () => {
  const lines = read("public/pay-link.js").split("\n");
  const bad: string[] = [];
  lines.forEach((line, i) => {
    const followsWindow = /\/pay\/link\/confirm|m === "paid"|m === "failed"|m === "dismissed"|UNCLEAR|PENDING/.test(line);
    if (!followsWindow) return;
    for (const text of literals(line)) if (classify(text) === "pre") bad.push(`public/pay-link.js:${i + 1}: pre string "${text.slice(0, 60)}"`);
  });
  expect(bad).toEqual([]);
});

test("R5: the payee page and the game pack copy the after-payment words exactly (no drifted copy)", () => {
  const pl = read("public/pay-link.js"), zc = read("packages/game-pack/zc-flow.js");
  expect(pl).toContain(MSG.unclear);
  expect(pl).toContain(MSG.pending);
  expect(zc).toContain(MSG.unclear);
});
