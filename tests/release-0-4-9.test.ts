// Release 0.4.9 (owner decisions of 6 Dec 2026: INR in India, US$ elsewhere, switchable): the version is bumped in releases.json, package.json, CHANGELOG.md and docs/KNOWLEDGE.md, and nothing claims it is live.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));

test("the newest release is 0.4.9, dated 6 Dec 2026, not deployed, with a plain sentence for /changes", () => {
  const r = releases[0];
  expect(r.version).toBe("0.4.9");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-06");
  expect(r.note).toContain("Not deployed");
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(/\bfree\b|GST/i.test(r.userNote)).toBe(false);
  expect(releases[1].version).toBe("0.4.8");
  expect(releases[2].version).toBe("0.4.7");
  expect(JSON.parse(read("package.json")).version).toBe("0.4.9");
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.9 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.9 ")).toBeLessThan(c.indexOf("## 0.4.8 "));
  expect(c.indexOf("## 0.4.8 ")).toBeLessThan(c.indexOf("## 0.4.7 "));
  expect(read("docs/KNOWLEDGE.md")).toContain("## 2m. What 0.4.9 added");
});

test("a build carries 0.4.9 in version.json", () => {
  const out = mkdtempSync(join(tmpdir(), "rel49-"));
  build({ env: "live", out, version: releases[0].version, commit: "0123456789ab", releasedAt: releases[0].releasedAt });
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion]).toEqual(["0.4.9", "0.4.9"]);
  expect(v.changes[0]).toMatchObject({ version: "0.4.9" });
});
