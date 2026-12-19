// PAY-FIX-1 round 9 (audit rounds 1-8). THE WORDS SCAN: it reads every string a payer can see on a payment path and fails when one is not
// classified or is in the wrong place. Sources (all payer-visible): functions/_lib/pay-core.ts (the server's words), public/pay-link.js (the payee
// page), packages/game-pack/zc-flow.js (the pay step: the PAY block and every line that uses a pay function), public/screens/billing.js and
// public/screens/ui.js (pay lines), public/core/errors.js (PAY_FAILED, the console's Pay fallback).
// Classes:
//   "unclear"   the ONE after-payment wording (pay-core MSG.unclear). Every copy in the client must be exactly this text.
//   "noCredit"  the help words for the codes after which Moneypenny adds no credit (MSG.noCredit). No credit promise.
//   "pre"       the four proven own words (MSG.noItem, noPack, price, refusedBefore): they may say "nothing has been taken" and may appear ONLY in
//               pay-core.ts (the MSG block and the preCapture mapping), because only the game start can show them (see the refusal table test).
//   "neutral"   other words that are true and carry no forbidden phrase.
// Rules: R1 every scanned string is classified (a new string fails here until it is classified); R2 "unclear" and "noCredit" are exactly the
// server's words; R3 a forbidden phrase appears only in a "pre" string in pay-core.ts; R4 no "pre" string in any client file; R5 every client copy
// of the after-payment wording is the server's text; R6 the removed wordings (the busy words, the old unclear text, "credits will be added")
// appear nowhere in the payer-visible files.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { MSG } from "../functions/_lib/pay-core";

const ROOT = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");
// phrases that must never reach a payer except in a proven own word (see R3)
const FORBIDDEN = ["nothing has been taken", "nothing was taken", "credits will be added", "credited automatically", "on its way", "credits are safe", "pay with the e-mail"];
const PAYFN = /PAY\.|pay\.|payCall|payClick|payWatch|payOverlay|payPaid|payCheckOnce|payRedraw|payAsk|payItem|payLoad|payError/;

// every double-quoted string literal of a code line (comments removed; SQL, content types and ids are not words)
function literals(line: string): string[] {
  const code = line.replace(/\s\/\/ .*$/, "");
  const out: string[] = [];
  for (const m of code.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) {
    const v = m[1];
    if (v.includes(" ") && v.length >= 12 && !/^(SELECT|INSERT|UPDATE|DELETE|DO |GET,|content-|text\/|application\/|x-)/.test(v) && !v.includes("pay_")) out.push(v);
  }
  return out;
}
// the scanned strings of a source, with their file and line number (comment lines are skipped)
function scanned(path: string, keep: (line: string, i: number) => boolean) {
  const lines = read(path).split("\n");
  const out: Array<{ where: string; path: string; text: string }> = [];
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (!keep(line, i)) return;
    for (const text of literals(line)) out.push({ where: `${path}:${i + 1}`, path, text });
  });
  return out;
}

// the classification: a literal is classified by its prefix
const PRE_PREFIXES = ["This game size is not on the price list", "No credit pack covers this game yet", "The price of this game has just changed", "This game could not be paid just now"];
const NEUTRAL_PREFIXES = [
  "Please type your e-mail address", "Please type your email address", "Please sign in to your console", "Paying for games is not open yet", "This request did not come from a Corporate Games page",
  "Payment is in Indian rupees or US dollars", "The request is not complete", "Please wait a little, then look again", "This payment link is not valid any more",
  "Nothing is due on this link yet", "The organizer asked you to pay for this game", "This game is already paid", "Checking your payment.", "Your secure payment window is open",
  "Open the payment window again", "Secure payment", "Amount due", "There is nothing at this address", "This notice could not be checked", "Credits for your game",
  "Corporate Games", "Corporate Housie", "Corporate Bingo", "Corporate Tic Tac Toe", "Corporate Snakes and Ladders", "Corporate Luck by Chance", "Corporate Lucky Draw",
  "moneypenny not configured", "unknown game", "Game only starts when you pay", "The payment is small", "You don't have to buy software", "Thank you. Your game is paid",
  "Payment link copied", "Copy payment link", "Payment link", "It works until", "Waiting for your payment", "Checking your credits", "Pay with your credits",
  "Please copy the payment link by hand", "Sign in to your console", "Cost of this game", "Nothing to pay", "Payment pending", "Payment is pending", "Your existing credits",
  "Credit is used automatically", "If you cancel a paid game", "This game was cancelled", "No personal details needed", "Payment is taken by IT Services",
  "Download the list as CSV", "Your receipts and invoices", "No payments yet", "A game that waits for payment", "Currency for the payment", "a finance link", "zf-banner paid",
  "Payment is pending and the start time has passed", "Open your Game dashboard", "Pay for", "Please ask the organizer to press Pay in their console.",
  "Thank you. The game is paid", "Payment waiting", "Copy Payment Link", "Waiting for payment", "Did not start", "Paid from credit", "Not paid yet", "Link copied.", "Link ready.",
  "copy payment link", "The link to copy", "First publish your game and pay.", "Please sign in again.", "Please choose a game to go on.",
  "Your payment could not be confirmed. Please do not pay again. If money was taken", // (classified below; kept only to make the prefix list explicit)
];
const CLASSES: Array<[string, "unclear" | "noCredit" | "pre" | "neutral"]> = [
  ["Your payment could not be confirmed.", "unclear"],
  ["Your payment needs help.", "noCredit"],
  ...PRE_PREFIXES.map((p): [string, "pre"] => [p, "pre"]),
  ...NEUTRAL_PREFIXES.filter((p) => !p.startsWith("Your payment could not be confirmed.")).map((p): [string, "neutral"] => [p, "neutral"]),
];
const classify = (s: string): "unclear" | "noCredit" | "pre" | "neutral" | null => {
  for (const [prefix, cls] of CLASSES) if (s.startsWith(prefix) || s.trim().startsWith(prefix)) return cls;
  return null;
};

function allScanned() {
  const core = scanned("functions/_lib/pay-core.ts", () => true);
  const link = scanned("public/pay-link.js", () => true);
  const zc = scanned("packages/game-pack/zc-flow.js", (line, i) => (i >= 215 && i <= 231) || PAYFN.test(line));
  const bill = scanned("public/screens/billing.js", (line) => /pay/i.test(line));
  const ui = scanned("public/screens/ui.js", (line) => /pay|link/i.test(line));
  const errs = scanned("public/core/errors.js", (line) => /pay/i.test(line)); // the open-game errors are not payment words
  return [...core, ...link, ...zc, ...bill, ...ui, ...errs];
}

test("R1: every payer-visible string on a payment path is classified (a new string fails here until it is classified)", () => {
  const unclassified = [...new Set(allScanned().filter((x) => classify(x.text) === null).map((x) => `${x.where}: ${x.text.slice(0, 90)}`))];
  expect(unclassified).toEqual([]);
});

test("R2: the unclear and no-credit strings are exactly the server's words", () => {
  const bad = allScanned()
    .filter((x) => classify(x.text) === "unclear")
    .filter((x) => x.text !== MSG.unclear)
    .map((x) => `${x.where}: ${x.text.slice(0, 90)}`);
  expect([...new Set(bad)]).toEqual([]);
  const bad2 = allScanned().filter((x) => classify(x.text) === "noCredit").filter((x) => x.text !== MSG.noCredit).map((x) => `${x.where}: ${x.text.slice(0, 90)}`);
  expect([...new Set(bad2)]).toEqual([]);
});

test("R3: a forbidden phrase appears only in a pre-capture string in pay-core.ts (the proof is in the refusal table)", () => {
  const bad: string[] = [];
  for (const x of allScanned()) {
    const f = FORBIDDEN.find((p) => x.text.toLowerCase().includes(p));
    if (!f) continue;
    if (classify(x.text) !== "pre" || x.path !== "functions/_lib/pay-core.ts") bad.push(`${x.where}: "${f}" in a ${classify(x.text)} string`);
  }
  expect([...new Set(bad)]).toEqual([]);
});

test("R4: no pre-capture string is in a client file (the client shows what the server sends, or the unclear words)", () => {
  const bad = allScanned().filter((x) => classify(x.text) === "pre" && x.path !== "functions/_lib/pay-core.ts").map((x) => `${x.where}: ${x.text.slice(0, 80)}`);
  expect([...new Set(bad)]).toEqual([]);
});

test("R5: every client copy of the after-payment wording is the server's text exactly (no drifted copy)", () => {
  for (const p of ["public/pay-link.js", "packages/game-pack/zc-flow.js", "public/core/errors.js", "public/screens/ui.js"]) {
    expect([p, read(p).includes(MSG.unclear)]).toEqual([p, true]);
  }
});

test("R6: the removed wordings appear nowhere in the payer-visible files (no busy words, no old unclear text, no automatic-credit promise)", () => {
  const OLD = ["Payment is not available just now", "Nothing was taken from you. Please try again", "If money was taken, your credits will be added automatically", "The system could not open the payment just now", "The system could not make the link just now", "Your payment is being checked. It can take a few minutes", "You need a few more credits", "This game is not in your account", "The size of this game has changed"];
  const bad: string[] = [];
  for (const p of ["functions/_lib/pay-core.ts", "public/pay-link.js", "packages/game-pack/zc-flow.js", "public/core/errors.js", "public/screens/ui.js", "public/screens/billing.js"]) {
    const lines = read(p).split("\n");
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      for (const o of OLD) if (line.includes(o)) bad.push(`${p}:${i + 1}: ${o}`);
    });
  }
  expect(bad).toEqual([]);
});
