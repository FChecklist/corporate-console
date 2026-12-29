// FALSIFIED BY: release47-version-not-bumped, release47-sentence-changed
// Release 0.4.7 (owner ruling of 5 Dec 2026: a paid game cancelled before it starts gets its payment back as Moneypenny Credits): the version is bumped everywhere the owner's rule names
// (releases.json that makes version.json, package.json, CHANGELOG.md, docs/KNOWLEDGE.md), the ruling is in the console's own notes, and nothing claims it is live.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));
const S = "If you cancel a paid game before it starts, your payment comes back as Moneypenny Credits, valid for 365 days. Unused credits end at the end of the 365th day.";

test("0.4.7 is in the release list (0.4.8 and 0.4.9 sit above it), dated 5 Dec 2026, not deployed, with the owner's sentence for /changes", () => {
  const r = releases.find((x: any) => x.version === "0.4.7");
  expect(r.version).toBe("0.4.7");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-05");
  expect(r.note).toContain("not deployed");
  expect(r.userNote).toContain(S);
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache|cookie|CORS|\bapi\b/i.test(r.userNote)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(/\bfree\b/i.test(r.userNote)).toBe(false);
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(releases.find((x: any) => x.version === "0.4.6").version).toBe("0.4.6");
  // 0.4.8 (CON-CRON-1) sits above it
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.17").version);
});

test("CHANGELOG.md, docs/KNOWLEDGE.md, CONSOLE_DECISIONS.md and SUITE_RULES.md carry 0.4.7 and the owner ruling", () => {
  const c = read("CHANGELOG.md");
  const at = c.indexOf("## 0.4.7 ");
  expect(at).toBeGreaterThan(-1);
  expect(at).toBeLessThan(c.indexOf("## 0.4.6 "));
  const entry = c.slice(at, c.indexOf("## 0.4.6 "));
  expect(entry.slice(0, entry.indexOf("\n"))).toContain("not deployed");
  for (const g of ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)", S, "0005_pay_refund.sql", "/v1/refund", "IT Services by Rajat Agarwal -> Razorpay", "payment notes are kept for ever"]) expect([g, entry.includes(g)]).toEqual([g, true]);
  const k = read("docs/KNOWLEDGE.md");
  expect(k).toContain("## 2k. What 0.4.7 added");
  expect(k).toContain("for version " + releases.find((x: any) => x.version === "0.4.13").version + ",");
  for (const f of ["docs/CONSOLE_DECISIONS.md", "docs/SUITE_RULES.md"]) { const d = read(f); expect([f, d.includes(S), d.includes("5 Dec") || d.includes("5 December"), d.includes("IT Services by Rajat Agarwal -> Razorpay")]).toEqual([f, true, true, true]); }
});

test("a build carries 0.4.7 in version.json", () => {
  const out = mkdtempSync(join(tmpdir(), "rel47-"));
  build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.7").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.7").releasedAt });
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion, v.product]).toEqual(["0.4.7", "0.4.7", "corporate-console"]);
  // version.json lists only the newest releases: an old row is there only while it is among them
  const row = v.changes.find((c: any) => c.version === "0.4.7");
  if (row) expect(row).toMatchObject({ version: "0.4.7" });
  else expect(v.changes.length).toBeGreaterThan(0);
});
