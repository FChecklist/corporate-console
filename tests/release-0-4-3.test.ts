// Release 0.4.3 "arriving links are honoured": the version is bumped everywhere the owner's rule names, and nothing claims it is live.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));

test("0.4.3 is in the release list (0.4.4 to 0.4.7 sit above it), dated 1 Dec 2026, with a technical note and a plain sentence", () => {
  const r = releases.find((x: any) => x.version === "0.4.3");
  expect(r.version).toBe("0.4.3");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-01");
  expect(r.note).toContain("not deployed");
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache|cookie|CORS|api/i.test(r.userNote)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(releases.find((x: any) => x.version === "0.4.2").version).toBe("0.4.2");
  // 0.4.6 sits above this release now
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.15").version);
});

test("CHANGELOG.md and docs/KNOWLEDGE.md say what 0.4.3 added and that it is not live", () => {
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.3 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.3 ")).toBeLessThan(c.indexOf("## 0.4.2 "));
  expect(c.slice(c.indexOf("## 0.4.3 "), c.indexOf("\n", c.indexOf("## 0.4.3 ")))).toContain("not deployed");
  const k = read("docs/KNOWLEDGE.md");
  expect(k).toContain("## 2g. What 0.4.3 added");
  expect(k).toContain("not live yet");
});

test("a build carries 0.4.3 and ships the new file", () => {
  const out = mkdtempSync(join(tmpdir(), "rel43-"));
  build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.3").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.3").releasedAt });
  expect(JSON.parse(readFileSync(join(out, "version.json"), "utf8")).version).toBe("0.4.3");
  expect(readFileSync(join(out, "core/intent.js"), "utf8")).toContain("intentRoute");
});
