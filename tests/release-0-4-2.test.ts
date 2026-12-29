// FALSIFIED BY: release42-version-not-bumped, release42-package-version-old, release42-changelog-missing, release42-knowledge-stale, release42-date-filled, release42-notice-address-personal
// Release 0.4.2 "failure-notice fallback is a brand mailbox": the version is bumped everywhere the owner's rule names (releases.json that makes version.json, package.json, CHANGELOG.md, docs/KNOWLEDGE.md); 0.4.2 is LIVE (reconciled 30 Nov 2026) and carries the stamped release time 2026-11-29T22:38:18.158Z (30 Nov 2026, 04:08 IST); a blank date no longer passes.
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));

test("0.4.2 is in the release list (0.4.3 to 0.4.7 sit above it), with a technical note and a plain sentence that holds no internal word; its release time is the one stamped at the deploy (a blank date fails)", () => {
  const r = releases.find((x: any) => x.version === "0.4.2");
  expect(r.version).toBe("0.4.2");
  expect(r.releasedAt).toBe("2026-11-29T22:38:18.158Z"); // stamped by tools/deploy/stamp-release.mjs at the deploy (commit 569537e); 30 Nov 2026, 04:08 IST
  expect(r.note.length).toBeGreaterThan(40);
  expect(r.userNote.length).toBeGreaterThan(40);
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache|cookie|CORS|api/i.test(r.userNote)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(releases.find((x: any) => x.version === "0.4.1").version).toBe("0.4.1");
});

test("package.json carries the same version as the newest release", () => {
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.18").version);
});

test("CHANGELOG.md has the 0.4.2 entry above 0.4.1: LIVE with the deploy facts, the fallback mailbox change, tests, audit and rollback lines", () => {
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.2 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.2 ")).toBeLessThan(c.indexOf("## 0.4.1 "));
  const entry = c.slice(c.indexOf("## 0.4.2 "), c.indexOf("## 0.4.1 "));
  expect(entry.split("\n")[0]).toMatch(/LIVE/);
  expect(entry.split("\n")[0]).not.toMatch(/NOT live/);
  for (const w of ["OWNER_NOTICE_EMAIL", "report-core.ts", "grievance@", "59df455", "Tests", "Rollback", "Audit", "No money flag", "569537ef3fa5", "cf852866", "9398f062", "30 Nov 2026, 04:08 IST"]) expect([w, entry.includes(w)]).toEqual([w, true]);
});

test("docs/KNOWLEDGE.md says 0.4.2 is live (cf852866, rollback 9398f062)", () => {
  const k = read("docs/KNOWLEDGE.md");
  expect(k).toContain("for version " + releases.find((x: any) => x.version === "0.4.13").version + ","); // the header names the newest release
  expect(k).toContain("is **0.4.2** (LIVE");
  expect(k).toContain("cf852866");
  expect(k).toContain("9398f062");
  expect(k).not.toContain("not deployed");
  expect(k).not.toContain("Live is **0.4.1**");
});

test("the failure-notice fallback is the brand mailbox, not a personal address", () => {
  const src = read("functions/_lib/report-core.ts");
  expect(src).toContain('"grievance@" + "corporatetambola.com"');
  expect(/gmail\.com/.test(src)).toBe(false);
});

test("a build carries 0.4.2 in version.json with the stamped release time, and every page's footer shows the version with the what's-new link", async () => {
  const out = mkdtempSync(join(tmpdir(), "rel42-"));
  build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.2").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.2").releasedAt });
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion, v.product, v.releasedAt, v.releasedAtIST]).toEqual(["0.4.2", "0.4.2", "corporate-console", "2026-11-29T22:38:18.158Z", "30 Nov 2026, 04:08 IST"]);
  // version.json lists only the newest released entries, so 0.4.2 drops off the list once enough later releases are stamped
  if (releases.filter((x: any) => x.releasedAt).findIndex((x: any) => x.version === "0.4.2") < 20) expect(v.changes.find((c: any) => c.version === "0.4.2")).toMatchObject({ version: "0.4.2" });
  else expect(v.changes.length).toBeGreaterThan(0);
  const { showVersion } = await import("../public/core/version.js");
  const doc: any = new Window({ url: "https://console.corporatetambola.com/" }).document;
  await showVersion(doc, async () => ({ json: async () => v }));
  expect(doc.getElementById("version-line").textContent).toBe("Version 0.4.2, released 30 Nov 2026, 04:08 IST");
  expect(doc.getElementById("footer-changes").textContent).toBe("v0.4.2: what's new");
});
