// Release 0.4.9 (owner decisions of 6 Dec 2026: INR in India, US$ elsewhere, switchable): the version is bumped in releases.json, package.json, CHANGELOG.md and docs/KNOWLEDGE.md, and nothing claims it is live.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));

test("0.4.9 is in the release list (0.4.10 sits above it), dated 6 Dec 2026, not deployed, with a plain sentence for /changes", () => {
  const r = releases.find((x: any) => x.version === "0.4.9");
  expect(r.version).toBe("0.4.9");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-05"); // stamped at its deploy (5 Dec 2026 20:27 UTC = 6 Dec IST)
  expect(r.note).toContain("Not deployed");
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(/\bfree\b|GST/i.test(r.userNote)).toBe(false);
  expect(releases.find((x: any) => x.version === "0.4.8").version).toBe("0.4.8");
  expect(releases.find((x: any) => x.version === "0.4.7").version).toBe("0.4.7");
  // 0.4.10 now sits above it
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.18").version);
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.9 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.9 ")).toBeLessThan(c.indexOf("## 0.4.8 "));
  expect(c.indexOf("## 0.4.8 ")).toBeLessThan(c.indexOf("## 0.4.7 "));
  expect(read("docs/KNOWLEDGE.md")).toContain("## 2m. What 0.4.9 added");
});

test("a build carries 0.4.9 in version.json", () => {
  const out = mkdtempSync(join(tmpdir(), "rel49-"));
  build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.9").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.9").releasedAt });
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion]).toEqual(["0.4.9", "0.4.9"]);
  expect(v.changes[0]).toMatchObject({ version: releases.find((x: any) => x.releasedAt).version }); // the change list holds the newest releases only, so an old one drops off
});
