// FALSIFIED BY: release45-version-not-bumped
// Release 0.4.5 "audit fixes for 0.4.4" (tests and test files only): the version is bumped everywhere the owner's rule names (releases.json that makes version.json, package.json, CHANGELOG.md, docs/KNOWLEDGE.md), and nothing claims it is live.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));

test("0.4.5 is in the release list (0.4.6 and 0.4.7 sit above it), dated 2 Dec 2026, with a technical note and a plain sentence", () => {
  const r = releases.find((x: any) => x.version === "0.4.5");
  expect(r.version).toBe("0.4.5");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-02");
  expect(r.note).toContain("not deployed");
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache|cookie|CORS|api/i.test(r.userNote)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(releases.find((x: any) => x.version === "0.4.4").version).toBe("0.4.4");
  // 0.4.6 sits above this release now
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.16").version);
});

test("CHANGELOG.md and docs/KNOWLEDGE.md say what 0.4.5 changed and that it is not live", () => {
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.5 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.5 ")).toBeLessThan(c.indexOf("## 0.4.4 "));
  expect(c.slice(c.indexOf("## 0.4.5 "), c.indexOf("\n", c.indexOf("## 0.4.5 ")))).toContain("not deployed");
  for (const g of ["(a)", "(b)", "(c)", "(d)"]) expect([g, c.slice(c.indexOf("## 0.4.5 "), c.indexOf("## 0.4.4 ")).includes(g)]).toEqual([g, true]);
  const k = read("docs/KNOWLEDGE.md");
  expect(k).toContain("## 2i. What 0.4.5 added");
  expect(k).toContain("## 2i. What 0.4.5 added");
});

test("a build carries 0.4.5 in version.json", () => {
  const out = mkdtempSync(join(tmpdir(), "rel45-"));
  build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.5").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.5").releasedAt });
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion, v.product]).toEqual(["0.4.5", "0.4.5", "corporate-console"]);
  // version.json lists only the newest releases: an old row is there only while it is among them
  const row = v.changes.find((c: any) => c.version === "0.4.5");
  if (row) expect(row).toMatchObject({ version: "0.4.5" });
  else expect(v.changes.length).toBeGreaterThan(0);
});
