// FALSIFIED BY: customer-text-erased, customer-text-penalty, customer-text-we-back, customer-text-rs-back, customer-text-free-label, customer-text-server-reply, customer-text-one-word
// Console 0.4.5, widened in 0.4.6 (CL-CONSOLE-07). ONE general guard over everything a visitor of the built console can read or hear (owner rulings of 2 Dec 2026):
//   - never erase / erased / erasing / erasure (say deleted or auto-deleted),
//   - no first-person we / our / us (the only sentences the owner approved with those words are listed in APPROVED below, matched as exact text),
//   - no "Rs" in front of a number (the rupee sign is used),
//   - 0.4.6: no "free" except the one phrase "Free up to <N> people" (owner rule), in a sentence AND as a one-word label,
//   - none of these hard words: violation, penalty, banned, blocked, forbidden, illegal, "you must", terminated, suspended, fraud, abuse, denied, rejected, invalid.
// What is read: a real build; the text of every page (comments, scripts and styles left out) plus the words in content, aria-label, alt, title and placeholder;
// every sentence-like string of every script file (comments left out, one-word code keys left out); every sentence-like string of the JSON files (the what-is-new notes, the copy file, the manifest);
// and the plain text files (llms.txt, robots.txt). A code comment is for developers and is not read.
// 0.4.6 also reads (a) ONE-WORD labels (a quoted word that starts with a capital, such as "Free" or "Paid", and a one-word value of label, text, title, placeholder, name, note, message or caption),
// and (b) the SERVER REPLY words the build does not contain: every string of functions/**/*.ts (replies, mail text, messages), packages/game-pack (the setup screens vendored into each game) and packages/report/src (the PDF text).
// A throw new Error(...) line and a console line are for developers and are left out.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const releases = JSON.parse(readFileSync(join(root, "releases.json"), "utf8"));
const out = mkdtempSync(join(tmpdir(), "textguard-"));
build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.18").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.18").releasedAt });

/** the three sentences the owner approved with a first-person word or an ownership name (billing, footer ownership, winners). Matched as exact text only; none of them is in the console's own pages today. */
export const APPROVED = [
  "We keep billing data for audit and tax reasons.",
  "IT Services by Rajat Agarwal is the trade name of Rajat Agarwal, a sole proprietorship in India.",
  "You (the company) give the prizes directly to the winners.",
];

export const RULES: { name: string; re: RegExp; hint: string }[] = [
  { name: "erase", re: /\berase[ds]?\b|\berasing\b|\berasure\b/i, hint: "say deleted or auto-deleted" },
  { name: "first-person", re: /\b(we|We|WE|our|Our|ours|us|Us)\b/, hint: "speak to the visitor as you" },
  { name: "Rs", re: /\bRs\.?\s*\d/, hint: "use the rupee sign" },
  { name: "hard word", re: /\b(violations?|penalt(?:y|ies)|banned|blocked|forbidden|illegal|you must|terminated|suspended|fraud\w*|abuse[ds]?|denied|rejected|invalid)\b/i, hint: "say it kindly" },
  // owner rule (4 Dec 2026): the ONLY free phrase is "Free up to 10 people". The lookahead is case-blind-free on purpose: "free up to 10 people" and "FREE" are offences too.
  { name: "free", re: /\b(?!Free up to (?:\d+|\$\{\}) people)[Ff][Rr][Ee][Ee]\b/, hint: "the only free wording is Free up to 10 people" },
];

const files = (d: string, base = d): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p, base) : [p.slice(base.length + 1).split("\\").join("/")]; });
/** A small script reader: walks the text once and returns every string with the object key in front of it (label: "Free" gives key "label"). Comments are skipped; a regular expression such as /["\\]/g is skipped, so its quote can never pair with a real one; a template string gives its words with each ${...} turned into ${} and the strings inside ${...} are read too. */
export const lex = (src: string): { s: string; key: string }[] => {
  const out: { s: string; key: string }[] = [];
  const keyBefore = (i: number) => { const m = /([A-Za-z_$][\w$]*)\s*:\s*$/.exec(src.slice(Math.max(0, i - 60), i)); return m ? m[1] : ""; };
  const REGEX_AFTER = new Set(["(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^", ""]);
  let prev = "";
  for (let i = 0; i < src.length; ) {
    const c = src[i], n = src[i + 1];
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (c === "/" && (REGEX_AFTER.has(prev) || /(?:return|typeof)$/.test(src.slice(Math.max(0, i - 7), i).trimEnd()))) { // a regular expression literal
      let j = i + 1, inClass = false;
      for (; j < src.length && src[j] !== "\n"; j++) { if (src[j] === "\\") j++; else if (src[j] === "[") inClass = true; else if (src[j] === "]") inClass = false; else if (src[j] === "/" && !inClass) break; }
      i = j + 1; while (/[a-z]/.test(src[i] || "")) i++; prev = "x"; continue;
    }
    if (c === '"' || c === "'") { let j = i + 1, s = ""; for (; j < src.length && src[j] !== c && src[j] !== "\n"; j++) { if (src[j] === "\\") { s += src[j] + (src[j + 1] ?? ""); j++; } else s += src[j]; } out.push({ s, key: keyBefore(i) }); i = j + 1; prev = "x"; continue; }
    if (c === "`") {
      let j = i + 1, s = "";
      for (; j < src.length && src[j] !== "`"; j++) {
        if (src[j] === "\\") { s += src[j] + (src[j + 1] ?? ""); j++; }
        else if (src[j] === "$" && src[j + 1] === "{") { let d = 1, k = j + 2; for (; k < src.length && d > 0; k++) { if (src[k] === "{") d++; else if (src[k] === "}") d--; } out.push(...lex(src.slice(j + 2, k - 1))); s += "${}"; j = k - 1; }
        else s += src[j];
      }
      out.push({ s, key: keyBefore(i) }); i = j + 1; prev = "x"; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
};
const LABEL_KEYS = new Set(["label", "text", "title", "placeholder", "name", "note", "message", "caption"]);
/** what a person can read in a script: sentence-like strings (a space and three letters in a row), plus one-word LABELS (0.4.6): a capitalised word such as "Free", or a one-word value after label:, text:, title:, placeholder:, name:, note:, message: or caption:. A lowercase one-word string is a code key and is not read. */
export const strings = (js: string) => [...new Set(lex(js).filter(({ s, key }) => (/\s/.test(s) && /[A-Za-z]{3}/.test(s)) || /^[A-Z][a-z-][A-Za-z-]+$/.test(s) || (LABEL_KEYS.has(key) && /^[A-Za-z][A-Za-z-]{2,}$/.test(s))).map(({ s }) => s))];
const htmlPieces = (h: string) => {
  const t = h.replace(/<!--[\s\S]*?-->/g, " ");
  const attrs = [...t.matchAll(/\s(?:content|aria-label|alt|title|placeholder)="([^"]*)"/g)].map((m) => m[1]);
  const body = t.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&rsquo;/g, "\u2019");
  const inline = [...t.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => strings(m[1]));
  return [body, ...attrs, ...inline];
};
/** every piece of text a visitor can meet, as [file, text]; a piece never holds code */
export const pieces = (dir: string): [string, string][] => files(dir).flatMap((f): [string, string][] => {
  if (!/\.(html|js|txt|json|webmanifest)$/.test(f)) return [];
  const t = readFileSync(join(dir, f), "utf8");
  const ps = f.endsWith(".html") ? htmlPieces(t) : f.endsWith(".js") ? strings(t) : f.endsWith(".json") || f.endsWith(".webmanifest") ? [...t.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1]).filter((s) => (/\s/.test(s) && /[A-Za-z]{3}/.test(s)) || /^[A-Z][a-z-][A-Za-z-]+$/.test(s)) : [t];
  return ps.map((p) => [f, p]);
});
/** a source line for developers only (a thrown error, a console line): never shown to a visitor */
const forDevelopers = (line: string) => /throw new Error\(|console\.(log|warn|error|info)\(/.test(line);
/** the words that leave the SERVER and the shared game screens but are not in the build: replies, messages and mail text of functions/, the setup screens vendored into each game (packages/game-pack) and the PDF text (packages/report/src) */
export const sourcePieces = (base: string): [string, string][] => ["functions", "packages/game-pack", "packages/report/src"].flatMap((d) => files(join(base, d)).filter((f) => /\.(ts|js)$/.test(f)).flatMap((f): [string, string][] => {
  const code = readFileSync(join(base, d, f), "utf8").split("\n").filter((l) => !forDevelopers(l)).join("\n");
  return strings(code).map((s): [string, string] => [d + "/" + f, s]);
}));
const clean = (s: string) => APPROVED.reduce((a, ok) => a.split(ok).join(" "), s);
export const offences = (list: [string, string][], rule: (typeof RULES)[number]) =>
  list.flatMap(([f, p]) => { const t = rule.name === "first-person" ? clean(p) : p; const m = t.match(rule.re); return m ? [`${f}: "${t.slice(Math.max(0, (m.index ?? 0) - 40), (m.index ?? 0) + 50).replace(/\s+/g, " ")}"`] : []; });

const built = pieces(out);
const served = sourcePieces(root);

describe("customer text guard: what a visitor of the built console reads", () => {
  test("the guard can see each kind of planted wording, and lets the three approved sentences and plain code words through", () => {
    const plant = (s: string): [string, string][] => [["plant.html", s]];
    const hit = (name: string, s: string) => offences(plant(s), RULES.find((r) => r.name === name)!).length;
    for (const w of ["erase", "erased", "erasing", "erasure", "Erased"]) expect([w, hit("erase", "Your details are " + w + " now.")]).toEqual([w, 1]);
    for (const s of ["We keep it safe.", "Our games are fun.", "Talk to us today."]) expect([s, hit("first-person", s)]).toEqual([s, 1]);
    for (const s of ["Rs 2,872 for a game", "Rs. 4,872", "Rs2,399"]) expect([s, hit("Rs", s)]).toEqual([s, 1]);
    for (const w of ["violation", "penalty", "banned", "blocked", "forbidden", "illegal", "you must", "terminated", "suspended", "fraud", "abuse", "denied", "rejected", "invalid"]) expect([w, hit("hard word", "This was " + w + " today.")]).toEqual([w, 1]);
    for (const ok of APPROVED) expect([ok, hit("first-person", ok)]).toEqual([ok, 0]);
    expect(hit("erase", "Everything is deleted within 24 hours.")).toBe(0);
    expect(hit("Rs", "From \u20B92,872 for up to 100 participants.")).toBe(0);
    expect(hit("hard word", "Please check the e-mail address and try again.")).toBe(0);
  });

  test("the build is really being read: many pages and script files, with the screens' own sentences in it", () => {
    const names = new Set(built.map(([f]) => f));
    expect(names.size).toBeGreaterThan(30);
    for (const f of ["index.html", "pay-link.html", "signin.html", "screens/signin.js", "screens/billing.js", "screens/create.js", "version.json", "copy/en.json", "llms.txt"]) expect([f, names.has(f)]).toEqual([f, true]);
    expect(built.some(([f, p]) => f === "screens/signin.js" && /Get your code/.test(p))).toBe(true);
  });

  test("0.4.6: the free rule: only the one phrase passes, as a sentence and as a one-word label", () => {
    const hit = (s: string) => offences([["plant.js", s]], RULES.find((r) => r.name === "free")!).length;
    for (const s of ["Free up to 10 people", "From ₹2,399. Free up to 10 people.", "Press \"Free up to 10 people\" under Housie."]) expect([s, hit(s)]).toEqual([s, 0]);
    for (const s of ["Free", "free", "FREE", "Free game", "Published, free game", "It is a free game.", "free up to 10 people", "Try a free game", "start a free Housie game"]) expect([s, hit(s)]).toEqual([s, 1]);
  });

  test("0.4.6: one-word labels are read (a capitalised word, and a one-word value after label: or text:), a lowercase code key is not", () => {
    const js = `const a = { label: "Free" }; const b = el("button", {}, "Free"); const c = { state: "free", id: "free" }; const d = { text: "free" };`;
    expect(strings(js).sort()).toEqual(["Free", "free"]);
    expect(offences(strings(js).map((s): [string, string] => ["plant.js", s]), RULES.find((r) => r.name === "free")!).length).toBe(2);
    expect(strings(`call("GET", "/pay/quote", { game: "tambola" }, "Paid")`)).toEqual(["Paid"]);
  });

  test("0.4.6: the server reply words are read: a planted reply, mail line and pack sentence each turn a rule on, and a thrown developer error does not", () => {
    const hit = (code: string, name: string) => offences(strings(code.split("\n").filter((l) => !forDevelopers(l)).join("\n")).map((s): [string, string] => ["plant.ts", s]), RULES.find((r) => r.name === name)!).length;
    expect(hit(`return fail(409, "review", "Your free game is on hold.");`, "free")).toBe(1);
    expect(hit(`return json(403, { ok: false, message: "This request was rejected." });`, "hard word")).toBe(1);
    expect(hit("const text = `Our report is attached.`;", "first-person")).toBe(1);
    expect(hit(`throw new Error("invalid signature");`, "hard word")).toBe(0);
    const names = new Set(served.map(([f]) => f));
    for (const f of ["functions/_lib/pay-core.ts", "functions/_lib/auth-core.ts", "functions/_lib/report-core.ts", "packages/game-pack/zc-flow.js", "packages/report/src/report.ts"]) expect([f, names.has(f)]).toEqual([f, true]);
    expect(served.some(([f, p]) => f === "functions/_lib/pay-core.ts" && /Payment is not available just now/.test(p))).toBe(true);
  });

  for (const rule of RULES) {
    test(`nothing a visitor reads breaks the rule: ${rule.name} (${rule.hint})`, () => {
      expect(offences(built, rule)).toEqual([]);
    });
    test(`no server reply, mail line or shared game screen breaks the rule: ${rule.name} (${rule.hint})`, () => {
      expect(offences(served, rule)).toEqual([]);
    });
  }
});
