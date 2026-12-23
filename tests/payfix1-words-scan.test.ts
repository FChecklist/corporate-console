// PAY-FIX-1 round 11 (audits PAY1-A10, PAY1-B10). THE WORDS SCAN. It reads every string a payer can see on a payment path (double-quoted,
// single-quoted and template literals, comments excluded) and checks the rules R1-R5 listed below. It has no whitelist of
// neutral sentences: a new sentence is checked by the rules below, not by being listed.
// R1 forbidden phrases appear in no payer-visible string (nothing has been taken, a money claim the window does not prove, a pay/try-again instruction).
// R2 the sentences that say "pay again" are exactly the server's claim and help sentences (MSG.claim, MSG.noCredit) and their client copies.
// R3 the claim sentence is built only in afterCapture() (server) and used only by the capture-issued paths (client: CLAIM / PAY.claim lines
//    that belong to the start, confirm, check and payee confirm calls).
// R4 every client copy of a server word is the server's text exactly.
// R5 the removed wordings appear nowhere in the payer-visible files.
import { test, expect } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { MSG } from "../functions/_lib/pay-core";

const ROOT = new URL("../", import.meta.url);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");

// phrases no payer-visible string may contain (case-insensitive)
const FORBIDDEN = [
  "nothing has been taken", "nothing was taken", "no money has moved", "money has moved", "money has been taken", "was taken from you",
  "try again", "press the button again", "pay now", "pay with the e-mail", "use another", "new link", "ask the organizer for a new", "on its way", "credits are safe",
  "credited automatically", "will be added automatically", "a few minutes", "went wrong", "please pay", "pay the game", "you can pay", "try later",
  // round 13: the retired retry prompts (the old rate-limit text, the old payee help line)
  "please wait a little", "ask the person who sent you", "for a new one", "press try again",
];
// the only sentences allowed to say "pay again": the claim and the help sentence (exact text), and their client copies
const PAY_AGAIN = ["pay again"];
const AGAIN_OK = [MSG.claim, MSG.noCredit];
const REMOVED = ["Payment is not available just now, so it has not started", "Nothing was taken from you. Please try again", "If money was taken, your credits will be added automatically", "The system could not open the payment just now. Nothing was taken", "Your payment is being checked. It can take a few minutes", "contact support with your order number", "It works for 7 days", "Nothing has been taken from you", "You can try again", "Please do not pay again. If you"];

// the payer-visible strings of a source: literals of any quote kind (comment lines and comment tails removed), with their line numbers
function strings(path: string, keep: (line: string, i: number) => boolean = () => true) {
  const out: Array<{ where: string; text: string; line: string }> = [];
  read(path).split("\n").forEach((raw, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(raw) || !keep(raw, i)) return;
    const line = raw.replace(/\s\/\/ .*$/, "");
    for (const m of line.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\\n]|\\.)*)`/g)) {
      const v = m[1] ?? m[2] ?? m[3] ?? "";
      if (v.length >= 4 && /[a-z]/i.test(v)) out.push({ where: `${path}:${i + 1}`, text: v, line: raw });
    }
  });
  return out;
}
const PAYFN = /PAY\.|pay\.|payCall|payClick|payWatch|payOverlay|payPaid|payCheckOnce|payRedraw|payAsk|payItem|payLoad|payError|PAY_FAILED|CLAIM|NOTNOW|WINDOW_FAILED|\/pay\//;
function allScanned() {
  return [
    ...strings("functions/_lib/pay-core.ts"),
    ...strings("public/pay-link.js"),
    ...strings("packages/game-pack/zc-flow.js", (line, i) => (i >= 215 && i <= 240) || PAYFN.test(line)),
    ...strings("public/screens/billing.js", (line) => /pay/i.test(line)),
    ...strings("public/screens/ui.js", (line) => /pay|link/i.test(line)),
    ...strings("public/core/errors.js", (line) => /pay/i.test(line)),
  ];
}

test("R1: no forbidden phrase in any payer-visible string (no 'nothing has been taken', no money claim the window does not prove, no pay or try-again instruction)", () => {
  const bad: string[] = [];
  for (const x of allScanned()) {
    const f = FORBIDDEN.find((p) => x.text.toLowerCase().includes(p));
    if (f) bad.push(`${x.where}: "${f}" in "${x.text.slice(0, 60)}"`);
  }
  expect([...new Set(bad)]).toEqual([]);
});

test("R2: 'pay again' appears only in the server's claim and help sentences (exact) and their client copies", () => {
  const bad: string[] = [];
  for (const x of allScanned()) {
    if (!PAY_AGAIN.some((p) => x.text.toLowerCase().includes(p))) continue;
    if (!AGAIN_OK.includes(x.text)) bad.push(`${x.where}: "${x.text.slice(0, 80)}"`);
  }
  expect([...new Set(bad)]).toEqual([]);
});

test("R3: the claim sentence is built only in the server's afterCapture() and used only on capture-issued paths in the client", () => {
  const core = read("functions/_lib/pay-core.ts").split("\n");
  const fn = core.findIndex((l) => l.startsWith("export function afterCapture"));
  const end = core.findIndex((l, i) => i > fn && l === "}");
  const outside = core
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => !/^\s*(\/\/|\/\*|\*)/.test(l) && (l.includes("MSG.claim") || l.includes("MSG.noCredit")))
    .filter(({ i }) => !(i > fn && i <= end))
    .filter(({ l }) => !/MSG\.(claim|noCredit)\b.*\b(afterCapture)/.test(l))
    .map(({ i }) => `pay-core.ts:${i + 1}`);
  // the claim sentence is reached only through afterCapture(...) or the MSG block itself: no other place in pay-core may hold the words
  expect(outside).toEqual([]);
  // the client (R3 part 2) is checked by R3-client below
});

test("R4: every client copy of a server word is the server's text exactly (no drifted copy)", () => {
  for (const p of ["public/pay-link.js", "packages/game-pack/zc-flow.js"]) {
    expect([p, read(p).includes(MSG.claim)]).toEqual([p, true]);
    expect([p, read(p).includes(MSG.notNow)]).toEqual([p, true]);
  }
  expect(read("public/core/errors.js")).toContain("The system could not open the payment just now. Please ask for help.");
  expect(read("public/screens/ui.js")).toContain("The system could not make the link just now. Please ask for help.");
});

test("R5: the removed wordings appear nowhere in the payer-visible files", () => {
  const bad: string[] = [];
  for (const p of ["functions/_lib/pay-core.ts", "public/pay-link.js", "packages/game-pack/zc-flow.js", "public/core/errors.js", "public/screens/ui.js", "public/screens/billing.js"]) {
    read(p).split("\n").forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      for (const o of REMOVED) if (line.includes(o)) bad.push(`${p}:${i + 1}: ${o}`);
    });
  }
  expect(bad).toEqual([]);
});

test("R3 (client): the claim is used only on capture-issued calls (pay and buy, the payee confirm) and in the status poll when a capture was sent or a window finished; never on quote, link create, look or start", () => {
  // every line that uses the claim (not its definition) must be one of these capture-issued uses, and each use must exist
  const USES: Array<[string, RegExp]> = [
    ["zc-flow.js", /failWords = pay\.captureIssued \|\| pay\.windowDone \? PAY\.claim : PAY\.checkFailed;/], // the status poll: the claim only after a finished window (see R7)
    ["zc-flow.js", /payCall\("POST", "\/pay\/confirm", \{ \.\.\.a, orderId: frame\.orderId, resp: ev\.data\.resp \}, PAY\.claim\)/], // the payment window finished: confirm
    ["zc-flow.js", /pay\.note = (noteOverride \|\| )?r\.j\.message \|\| PAY\.claim; \/\/ pay can capture credits/], // pay: the start call was sent
    ["zc-flow.js", /else \{ pay\.note = (noteOverride \|\| )?r\.j\.message \|\| PAY\.claim; pay\.loaded = false; \} \/\/ buy can capture credits too/], // buy: the start call was sent (WO-07 MED-1: then a new quote)
    ["zc-flow.js", /const noteOverride = refusedBeforeCapture && earlierCapture \? PAY\.claim : null;/], // a refused click with an earlier capture: the claim (the flag was set before the click)
    ["zc-flow.js", /which === "link" \? PAY\.notNow : PAY\.claim\);/], // pay and buy calls failing: claim; the link call: no-claim words
    ["pay-link.js", /call\("POST", "\/pay\/link\/confirm", \{ t, orderId: frame\.orderId, resp: ev\.data\.resp \}, CLAIM\)/], // payee confirm after a window
    ["pay-link.js", /\(r\.j && r\.j\.message\) \|\| CLAIM; watch\(\);/], // payee confirm answer fallback
    // WO-07 CON-03, CON-06 (23 Dec 2026): after a payment window finished, only the owner sentence; a paid-but-not-told payee look
    ["zc-flow.js", /pay\.windowDone = true; payOverlayClose\(\); pay\.note = PAY\.claim; payRedraw\(\);/], // window paid or failed
    ["zc-flow.js", /pay\.windowDone \? PAY\.claim : PAY\.waiting/], // the waiting banner after a window
    ["zc-flow.js", /pay\.note = pay\.captureIssued \|\| pay\.windowDone \? PAY\.claim : PAY\.checkFailed;/], // the watch ends (CON-03)
    ["pay-link.js", /windowDone = true; \$\("msg"\)\.textContent = CLAIM;/], // payee window paid or failed
    ["pay-link.js", /r\.j\.pending === true\) \{ \$\("msg"\)\.textContent = CLAIM; watch\(\);/], // payee look: paid, game not told yet
    // WO-07 R2-MAJ-1: a failed or review quote once a capture may have been made (captureIssued, windowDone, or the kept flag)
    ["zc-flow.js", /pay\.err = mayHaveCaptured \? PAY\.claim : r\.j\.message \|\| PAY\.notNow;/],
    ["pay-link.js", /s\.j\.pending === true\) \{ \$\("due"\)\.textContent = ""; go\.hidden = true; \$\("msg"\)\.textContent = CLAIM; watch\(\);/], // payee Pay answered pending (WO-07 MED-2)
  ];
  for (const [file, re] of USES) {
    const src = read(file.endsWith("zc-flow.js") ? "packages/game-pack/zc-flow.js" : "public/pay-link.js");
    expect([file, re.test(src)]).toEqual([file, true]);
  }
  const usageLines: Array<{ p: string; line: string; n: number }> = [];
  for (const p of ["packages/game-pack/zc-flow.js", "public/pay-link.js"]) {
    read(p).split("\n").forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      if (/^\s*(const CLAIM =|claim: ")/.test(line)) return; // the definitions
      if (/PAY\.claim|\bCLAIM\b/.test(line)) usageLines.push({ p, line, n: i + 1 });
    });
  }
  const unexplained = usageLines.filter(({ line }) => !USES.some(([, re]) => re.test(line)) && !/failText = PAY\.notNow|failText = NOTNOW/.test(line));
  expect(unexplained.map((u) => `${u.p}:${u.n}: ${u.line.trim().slice(0, 100)}`)).toEqual([]);
});

test("R7: the payment-status poll (zc-flow payCheckOnce) uses the claim only when a capture call was sent (captureIssued) or a payment window has finished (windowDone); otherwise the no-claim words", () => {
  const zc = read("packages/game-pack/zc-flow.js");
  const a = zc.indexOf("async function payCheckOnce() {");
  const b = zc.indexOf("api.payCheckOnce = payCheckOnce;");
  expect([a > 0, b > a]).toEqual([true, true]);
  const body = zc.slice(a, b);
  // the only claim in the poll is the gated one; any other use of the claim in the poll fails here
  const gated = "pay.captureIssued || pay.windowDone ? PAY.claim : PAY.checkFailed";
  expect(body.includes(gated)).toBe(true);
  expect(body.split(gated).join("").match(/PAY\.claim|CLAIM/g) ?? []).toEqual([]);
  // round 15: the poll never takes the server's message (a server reply carrying the claim must not reach the payer before the window finished)
  expect(body.includes("r.j.message")).toBe(false);
  // round 15 (A15): captureIssued is set once, in payCall, for a call that may capture money (pay, buy, confirm); the poll reads it
  // WO-07 CON-04: plus a quote that says an order is waiting, and the flag kept for this game in the browser (a reload, a new tab)
  expect(zc.split("\n").filter((l) => l.includes("captureIssued = true")).length).toBe(3);
  // the window flag is set only by the window's own events (paid, failed), never by a poll, quote or start answer
  const flags = zc.split("\n").map((l, i) => ({ l, i: i + 1 })).filter(({ l }) => l.includes("windowDone = true"));
  expect(flags.map(({ l }) => l.match(/t === "(\w+)"/)?.[1])).toEqual(["paid", "failed"]);
  // pay-link.js: its watch() poll ignores failures (no claim there); the claim appears only on the window's confirm answer
  const pl = read("public/pay-link.js");
  const watchBody = pl.slice(pl.indexOf("const watch = () => {"), pl.indexOf("const openFrame"));
  expect(watchBody.match(/CLAIM|NOTNOW|WINDOW_FAILED/g) ?? []).toEqual([]);
});

// The payee page's help line and the generated docs are payer-visible text too; they are scanned here.
test("R8: the payee help line (pay-link.html) carries no forbidden phrase", () => {
  const html = read("public/pay-link.html");
  const m = html.match(/<p class="small" id="helpnext"[^>]*>([^<]*)<\/p>/);
  const helpText = m ? m[1] : "";
  expect(helpText.length).toBeGreaterThan(0);
  for (const phrase of FORBIDDEN) expect([phrase, helpText.toLowerCase().includes(phrase)]).toEqual([phrase, false]);
  expect(html.toLowerCase()).not.toContain("nothing has been taken");
});

test("R9: the generated docs (docs/payfix1-*.md) contain neither 'nothing has been taken' nor 'nothing was taken' (only these two phrases are checked)", () => {
  const files = readdirSync(new URL("docs/", ROOT)).filter((f) => /^payfix1-.*\.md$/.test(f));
  expect(files.length).toBeGreaterThan(0);
  for (const f of files) {
    const t = read("docs/" + f).toLowerCase();
    for (const p of ["nothing has been taken", "nothing was taken"]) expect([f, p, t.includes(p)]).toEqual([f, p, false]);
  }
});
