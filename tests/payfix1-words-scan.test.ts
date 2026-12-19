// PAY-FIX-1 round 10 (audits PAY1-A9, PAY1-B9). THE WORDS SCAN: every string a payer can see on a payment path is read from its source, classified,
// and checked against the two rules (CHANGELOG.md 0.4.18, "The rule"):
//  (1) "nothing has been taken" and the other FORBIDDEN phrases never appear on a payment path (not even for the proven codes);
//  (2) the payment-claim sentence (MSG.claim, and its help twin MSG.noCredit) appears only where a capture call was issued or a window has finished:
//      in pay-core.ts only inside afterCapture(), and in the client only in the copies named claim / CLAIM / PAY.claim.
// Sources: functions/_lib/pay-core.ts, public/pay-link.js, packages/game-pack/zc-flow.js (the PAY block and every pay line), public/screens/billing.js,
// public/screens/ui.js (pay and link lines), public/core/errors.js (pay lines).
// Rules here: R1 every scanned string is classified (a new string fails until it is classified); R2 the server's words are exactly the MSG values;
// R3 the forbidden phrases appear in no scanned string; R4 the claim and help sentences appear only where the rule allows (pay-core afterCapture; client
// copies); R5 every client copy of a server word is the server's text exactly; R6 the removed wordings appear nowhere in the payer-visible files.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { MSG } from "../functions/_lib/pay-core";

const ROOT = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");
const FORBIDDEN = ["nothing has been taken", "nothing was taken", "no money", "try again", "press the button again", "use another", "new link", "ask the organizer for a new", "credits are safe", "on its way", "credited automatically", "a few minutes", "pay with the e-mail"];
// the sentences that say "do not pay again": allowed only where the claim rule allows them (R4)
const AGAIN = ["do not pay again", "pay again"];
const PAYFN = /PAY\.|pay\.|payCall|payClick|payWatch|payOverlay|payPaid|payCheckOnce|payRedraw|payAsk|payItem|payLoad|payError|PAY_FAILED/;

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
function scanned(path: string, keep: (line: string, i: number) => boolean) {
  const lines = read(path).split("\n");
  const out: Array<{ where: string; path: string; line: string; text: string }> = [];
  lines.forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (!keep(line, i)) return;
    for (const text of literals(line)) out.push({ where: `${path}:${i + 1}`, path, line, text });
  });
  return out;
}

// ---- classes: the server's own words come from MSG (so a change there is seen here), the rest are the neutral words that stay true ----
const SERVER: Array<[string, string]> = Object.entries(MSG).map(([k, v]) => [String(v), k]);
const CLAIM_TEXT = MSG.claim, HELP_TEXT = MSG.noCredit;
const NEUTRAL_PREFIXES = [
  // the console's and the game pack's own words (not payment claims; none says money moved or invites a second payment)
  "Please type your email address", "Please sign in to your console", "Paying for games is not open yet", "This request did not come from a Corporate Games page",
  "Payment is in Indian rupees or US dollars", "The request is not complete", "Please wait a little, then look again", "Nothing is due on this link yet", "The organizer asked you to pay for this game",
  "This game is already paid", "Checking your payment.", "Your secure payment window is open", "Open the payment window again", "Secure payment", "Amount due", "There is nothing at this address",
  "This notice could not be checked", "Credits for your game", "Corporate Games", "Corporate Housie", "Corporate Bingo", "Corporate Tic Tac Toe", "Corporate Snakes and Ladders",
  "Corporate Luck by Chance", "Corporate Lucky Draw", "moneypenny not configured", "unknown game", "Game only starts when you pay", "The payment is small", "You don't have to buy software",
  "Thank you. The game is paid", "Payment link copied", "Copy payment link", "Payment link", "It works until", "Waiting for your payment", "Checking your credits", "Pay with your credits",
  "Please copy the payment link by hand", "Sign in to your console", "Cost of this game", "Nothing to pay", "Payment pending", "Payment is pending", "Your existing credits",
  "Credit is used automatically", "If you cancel a paid game", "This game was cancelled", "No personal details needed", "Payment is taken by IT Services", "Download the list as CSV",
  "Your receipts and invoices", "No payments yet", "A game that waits for payment", "Currency for the payment", "a finance link", "zf-banner paid", "Payment is pending and the start time has passed",
  "Open your Game dashboard", "Pay for", "Please ask the organizer to press Pay in their console.", "Payment waiting", "Copy Payment Link", "Waiting for payment", "Did not start", "Paid from credit",
  "Not paid yet", "Link copied.", "Link ready.", "copy payment link", "The link to copy", "First publish your game and pay.", "Please sign in again.", "Please choose a game to go on.",
  "Thank you. Your game is paid", "The system could not open the payment just now.", "The system could not make the link just now.", "Payment link copied",
  "Link copied. Whoever opens it can pay for this game.", "Payment is not available just now.",
];
function classify(s: string): string | null {
  for (const [text, key] of SERVER) if (s === text || s.trim() === text) return "server:" + key;
  for (const p of NEUTRAL_PREFIXES) if (s.startsWith(p) || s.trim().startsWith(p)) return "neutral";
  return null;
}

function allScanned() {
  const core = scanned("functions/_lib/pay-core.ts", () => true);
  const link = scanned("public/pay-link.js", () => true);
  const zc = scanned("packages/game-pack/zc-flow.js", (line, i) => (i >= 215 && i <= 240) || PAYFN.test(line));
  const bill = scanned("public/screens/billing.js", (line) => /pay/i.test(line));
  const ui = scanned("public/screens/ui.js", (line) => /pay|link/i.test(line));
  const errs = scanned("public/core/errors.js", (line) => /pay/i.test(line));
  return [...core, ...link, ...zc, ...bill, ...ui, ...errs];
}

test("R1: every payer-visible string on a payment path is classified (a new string fails here until it is classified)", () => {
  const unclassified = [...new Set(allScanned().filter((x) => classify(x.text) === null).map((x) => `${x.where}: ${x.text.slice(0, 90)}`))];
  expect(unclassified).toEqual([]);
});

test("R2: every server word in the scanned files is exactly a MSG value (a copied or altered server word fails)", () => {
  const bad = allScanned().filter((x) => x.path === "functions/_lib/pay-core.ts" && /^[A-Z]/.test(x.text) && classify(x.text) === null).map((x) => `${x.where}: ${x.text.slice(0, 90)}`);
  expect([...new Set(bad)]).toEqual([]);
});

test("R3: no forbidden phrase appears in any scanned payer-visible string", () => {
  const bad: string[] = [];
  for (const x of allScanned()) {
    const f = FORBIDDEN.find((p) => x.text.toLowerCase().includes(p));
    if (f) bad.push(`${x.where}: "${f}"`);
  }
  expect([...new Set(bad)]).toEqual([]);
});

test("R4: 'do not pay again' (the claim and help sentences) appears only in the server's MSG claim / noCredit and in the client copies named for them", () => {
  const bad: string[] = [];
  for (const x of allScanned()) {
    if (!AGAIN.some((p) => x.text.includes(p))) continue;
    const ok = x.text === CLAIM_TEXT || x.text === HELP_TEXT;
    if (!ok) bad.push(`${x.where}: "${x.text.slice(0, 70)}"`);
  }
  expect([...new Set(bad)]).toEqual([]);
  // the server: the claim may be built only in afterCapture() and the MSG block
  const core = read("functions/_lib/pay-core.ts").split("\n");
  const outside = core.map((l, i) => ({ l, i })).filter(({ l }) => !/^\s*(\/\/|\/\*|\*)/.test(l) && (l.includes("MSG.claim") || l.includes("MSG.noCredit")));
  const fn = core.findIndex((l) => l.startsWith("export function afterCapture"));
  const end = core.findIndex((l, i) => i > fn && l === "}");
  const misplaced = outside.filter(({ i }) => !(i > fn && i <= end) && !core[i].includes("const claimWords")).map(({ i }) => `pay-core.ts:${i + 1}`);
  expect(misplaced).toEqual([]);
});

test("R5: every client copy of a server word is the server's text exactly (no drifted copy)", () => {
  for (const p of ["public/pay-link.js", "packages/game-pack/zc-flow.js"]) {
    expect([p, read(p).includes(MSG.claim)]).toEqual([p, true]);
    expect([p, read(p).includes(MSG.notNow)]).toEqual([p, true]);
  }
  expect(read("public/core/errors.js")).toContain("The system could not open the payment just now. Please ask for help.");
});

test("R6: the removed wordings appear nowhere in the payer-visible files (busy words, the old unclear text, the automatic-credit promise, the 7-day promise)", () => {
  const OLD = ["Payment is not available just now, so it has not started", "Nothing was taken from you. Please try again", "If money was taken, your credits will be added automatically", "The system could not open the payment just now. Nothing was taken", "Your payment is being checked. It can take a few minutes", "contact support with your order number", "It works for 7 days", "Nothing has been taken from you"];
  const bad: string[] = [];
  for (const p of ["functions/_lib/pay-core.ts", "public/pay-link.js", "packages/game-pack/zc-flow.js", "public/core/errors.js", "public/screens/ui.js", "public/screens/billing.js"]) {
    read(p).split("\n").forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      for (const o of OLD) if (line.includes(o)) bad.push(`${p}:${i + 1}: ${o}`);
    });
  }
  expect(bad).toEqual([]);
});
