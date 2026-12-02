// FALSIFIED BY: customer-text-erased, customer-text-penalty, customer-text-we-back, customer-text-rs-back
// Console 0.4.5. ONE general guard over everything a visitor of the built console can read or hear (owner rulings of 2 Dec 2026):
//   - never erase / erased / erasing / erasure (say deleted or auto-deleted),
//   - no first-person we / our / us (the only sentences the owner approved with those words are listed in APPROVED below, matched as exact text),
//   - no "Rs" in front of a number (the rupee sign is used),
//   - none of these hard words: violation, penalty, banned, blocked, forbidden, illegal, "you must", terminated, suspended, fraud, abuse, denied, rejected, invalid.
// What is read: a real build; the text of every page (comments, scripts and styles left out) plus the words in content, aria-label, alt, title and placeholder;
// every sentence-like string of every script file (comments left out, one-word code keys left out); every sentence-like string of the JSON files (the what-is-new notes, the copy file, the manifest);
// and the plain text files (llms.txt, robots.txt). A code comment is for developers and is not read.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const releases = JSON.parse(readFileSync(join(root, "releases.json"), "utf8"));
const out = mkdtempSync(join(tmpdir(), "textguard-"));
build({ env: "live", out, version: releases[0].version, commit: "0123456789ab", releasedAt: releases[0].releasedAt });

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
];

const files = (d: string, base = d): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p, base) : [p.slice(base.length + 1).split("\\").join("/")]; });
const stripJs = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
/** sentence-like strings of a script: quoted text that has a space and three letters in a row (one-word keys and codes are not read by a person) */
const strings = (js: string) => [...stripJs(js).matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]).filter((s) => /\s/.test(s) && /[A-Za-z]{3}/.test(s));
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
  const ps = f.endsWith(".html") ? htmlPieces(t) : f.endsWith(".js") ? strings(t) : f.endsWith(".json") || f.endsWith(".webmanifest") ? [...t.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1]).filter((s) => /\s/.test(s) && /[A-Za-z]{3}/.test(s)) : [t];
  return ps.map((p) => [f, p]);
});
const clean = (s: string) => APPROVED.reduce((a, ok) => a.split(ok).join(" "), s);
export const offences = (list: [string, string][], rule: (typeof RULES)[number]) =>
  list.flatMap(([f, p]) => { const t = rule.name === "first-person" ? clean(p) : p; const m = t.match(rule.re); return m ? [`${f}: "${t.slice(Math.max(0, (m.index ?? 0) - 40), (m.index ?? 0) + 50).replace(/\s+/g, " ")}"`] : []; });

const built = pieces(out);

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

  for (const rule of RULES) {
    test(`nothing a visitor reads breaks the rule: ${rule.name} (${rule.hint})`, () => {
      expect(offences(built, rule)).toEqual([]);
    });
  }
});
