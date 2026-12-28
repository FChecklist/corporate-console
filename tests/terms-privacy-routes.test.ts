// Project: CORP_TAMBOLA (console) | Version: 0.4.17 | Change ID: pending | Date: 2026-12-11
// Purpose: the console must have a working Terms link and a working Privacy link. Before this fix, /terms and /privacy
// (and the .html forms that the Account screen uses) returned 404, so the legal links led nowhere.
// The test reads the source files, so it needs no build and no network: it checks that
//   1. the Pages routes file forwards /terms and /privacy (and their .html forms) to the Home site's Terms page,
//   2. the sign-in screen gets that same Terms address from boot.js (so its "Terms and Conditions" link is not "#"),
//   3. the Account screen's legal links are the ones the routes file covers.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

// The Terms address the console already uses (one place: boot.js). Read it from the file, never retyped here.
const TERMS_URL = /export const TERMS_URL = "([^"]+)";/.exec(read("public/core/boot.js"))![1];
// Each route the console's legal links use, and where it must forward to.
const ROUTES: Record<string, string> = {
  "/terms": TERMS_URL,
  "/terms.html": TERMS_URL,
  "/privacy": TERMS_URL + "#privacy",
  "/privacy.html": TERMS_URL + "#privacy",
  // REG-S1337: the data processing terms are a part of the same document
  "/dpa": TERMS_URL + "#processors",
  "/dpa.html": TERMS_URL + "#processors",
};

// Parse the Pages routes file: "from to status" per line, ignoring blank lines and # comments.
const routes = read("public/_redirects")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"))
  .map((l) => l.split(/\s+/));

test("the Terms and Privacy routes exist and forward to the Home site Terms page (no 404)", () => {
  for (const [from, to] of Object.entries(ROUTES)) {
    const hit = routes.find((r) => r[0] === from);
    expect([from, hit?.[1]]).toEqual([from, to]);
    expect([from, hit?.[2]]).toEqual([from, "302"]);
  }
});

test("the sign-in screen gets the Terms address from boot.js and links to it (not '#')", () => {
  expect(TERMS_URL).toBe("https://home.corporatetambola.com/terms");
  expect(read("public/core/boot.js")).toMatch(/termsUrl:\s*TERMS_URL/);
  const signin = read("public/screens/signin.js");
  expect(signin).toMatch(/const terms = ctx\.termsUrl \|\| "#";/);
  expect(signin).toContain('"Terms and Conditions"');
  expect(signin).toContain('terms + "#privacy"');
});

test("the Account screen's Terms and Privacy links are covered by the routes file", () => {
  const legal = /export const LEGAL = (\[[\s\S]*?\]);/.exec(read("public/screens/account.js"))![1];
  const paths = [...legal.matchAll(/\["([^"]+)", "([^"]+)"\]/g)].map((m) => m[2]);
  for (const p of ["/terms.html", "/privacy.html", "/dpa.html"]) {
    expect(paths).toContain(p);
    expect(Object.keys(ROUTES)).toContain(p);
  }
});
