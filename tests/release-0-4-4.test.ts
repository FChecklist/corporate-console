// FALSIFIED BY: release44-version-not-bumped
// Release 0.4.4 "wording and legal fixes": the version is bumped everywhere the owner's rule names (releases.json that makes version.json, package.json, CHANGELOG.md, docs/KNOWLEDGE.md), and nothing claims it is live.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));

test("0.4.4 is in the release list (0.4.5 to 0.4.7 sit above it), dated 2 Dec 2026, with a technical note and a plain sentence", () => {
  const r = releases.find((x: any) => x.version === "0.4.4");
  expect(r.version).toBe("0.4.4");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-02");
  expect(r.note).toContain("not deployed");
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache|cookie|CORS|api/i.test(r.userNote)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(releases.find((x: any) => x.version === "0.4.3").version).toBe("0.4.3");
  // 0.4.6 sits above this release now
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.12").version);
});

test("CHANGELOG.md and docs/KNOWLEDGE.md say what 0.4.4 changed and that it is not live", () => {
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.4 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.4 ")).toBeLessThan(c.indexOf("## 0.4.3 "));
  expect(c.slice(c.indexOf("## 0.4.4 "), c.indexOf("\n", c.indexOf("## 0.4.4 ")))).toContain("not deployed");
  for (const g of ["G-2", "G-3", "G-4", "G-5", "G-6", "G-8", "G-10", "Mark 139"]) expect([g, c.slice(c.indexOf("## 0.4.4 "), c.indexOf("## 0.4.3 ")).includes(g)]).toEqual([g, true]);
  const k = read("docs/KNOWLEDGE.md");
  expect(k).toContain("## 2h. What 0.4.4 added");
  expect(k).toContain("not live yet");
});

test("a build carries 0.4.4 in version.json", () => {
  const out = mkdtempSync(join(tmpdir(), "rel44-"));
  build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.4").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.4").releasedAt });
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion, v.product]).toEqual(["0.4.4", "0.4.4", "corporate-console"]);
});
