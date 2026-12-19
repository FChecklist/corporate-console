// FALSIFIED BY: no-address-in-page, no-address-in-source, no-address-new-words-in-page
// Owner ruling X8 (2 Dec 2026, binding): in any terms, privacy, contact page, legal paper, footer, structured data or mail template, never write the city, the street, the
// building, the postal code or the state. Only "India". This test reads every text file of the source tree AND every text file of a real build and fails on any of those words.
// The words are built from pieces below so that a plain search of the repository finds them nowhere, not even in this test. The planted text of the mutation files in
// tools/mutations/no-address-*.json is written with \uXXXX escapes for one letter of each word, so those files hold no plain word either; the JSON reader turns the escapes back into the real word when it plants it.
// (Version 0.4.5: the list grew from 7 to 11 words and the mutation files no longer carry plain words; a repository-wide case-blind search finds nothing.)
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const WORDS = [["Ghazi", "abad"], ["Shi", "pra"], ["Krishna", " Vista"], ["Indira", "puram"], ["B-", "1105"], ["201", "014"], ["Uttar", " Pradesh"], ["Sec", "tor 14"], ["Guru", "gram"], ["Gur", "gaon"], ["Vai", "bhav Khand"]].map((p) => p.join(""));
const FORBIDDEN = new RegExp(WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(" ", "\\s+")).join("|"), "i");
const TEXT = /\.(html|htm|txt|json|xml|js|mjs|ts|css|svg|md|yml|yaml|toml|csv|webmanifest)$/i;
const SKIP_DIR = new Set(["node_modules", ".git", "dist", "tests", "mutations"]);

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (SKIP_DIR.has(e.name)) return [];
  const p = join(dir, e.name);
  return e.isDirectory() ? walk(p) : TEXT.test(e.name) ? [p] : [];
});
const rel = (base: string, p: string) => p.slice(base.length + 1).split("\\").join("/");
const offenders = (base: string): string[] => walk(base).filter((p) => FORBIDDEN.test(readFileSync(p, "utf8"))).map((p) => rel(base, p));

describe("owner ruling X8: only India, never the city, street, building, PIN or state", () => {
  test("the words are really there to be searched for (the test checks itself)", () => {
    expect(FORBIDDEN.test(WORDS.join(", "))).toBe(true);
    for (const w of WORDS) expect([w, FORBIDDEN.test("Visit " + w + ", India.")]).toEqual([w, true]);
    expect(FORBIDDEN.test("Delhi, India")).toBe(false);
    expect(WORDS.length).toBe(11);
  });

  test("no source file (src, public, functions, docs, llms and other text files, JSON-LD, mail templates) has any of them", () => {
    expect(offenders(root)).toEqual([]);
  }, 60000);

  test("no page or text file of a real build has any of them", () => {
    const releases = JSON.parse(readFileSync(join(root, "releases.json"), "utf8"));
    const out = mkdtempSync(join(tmpdir(), "no-address-"));
    build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.18").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.18").releasedAt });
    const files = walk(out);
    expect(files.length).toBeGreaterThan(10);
    expect(files.some((f) => f.endsWith("index.html"))).toBe(true);
    expect(offenders(out)).toEqual([]);
  }, 60000);

  test("the pay-link page still names the payee as IT Services by Rajat Agarwal through Razorpay, and nothing else about where", () => {
    const billing = readFileSync(join(root, "public/screens/billing.js"), "utf8");
    expect(billing).toContain("IT Services by Rajat Agarwal");
    expect(billing).toContain("Razorpay");
  });
});
