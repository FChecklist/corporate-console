// FALSIFIED BY: release48-version-not-bumped (hand-run in fix round 1)
// Release 0.4.8 (CON-CRON-1): POST /cron/sweep + a cron Worker with no console key. The version is bumped everywhere the owner's rule names
// (releases.json that makes version.json, package.json, CHANGELOG.md, docs/KNOWLEDGE.md), and the runbook no longer copies console keys into the Worker.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));

test("the newest release is 0.4.8, dated 6 Dec 2026, not deployed, package.json agrees", () => {
  const r = releases[0];
  expect(r.version).toBe("0.4.8");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-06");
  expect(r.note).toContain("not deployed");
  expect(r.note).toContain("/cron/sweep");
  expect(/audit|commit|rollback|bridge|token|secret|worker|cache|cookie|CORS|\bapi\b/i.test(r.userNote)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(/\bfree\b/i.test(r.userNote)).toBe(false);
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(releases[1].version).toBe("0.4.7");
  expect(JSON.parse(read("package.json")).version).toBe("0.4.8");
});

test("CHANGELOG.md and docs/KNOWLEDGE.md carry 0.4.8; the runbook's cron step copies no console key and no database id", () => {
  const c = read("CHANGELOG.md");
  const at = c.indexOf("## 0.4.8 ");
  expect(at).toBeGreaterThan(-1);
  expect(at).toBeLessThan(c.indexOf("## 0.4.7 "));
  const entry = c.slice(at, c.indexOf("## 0.4.7 "));
  expect(entry.slice(0, entry.indexOf("\n"))).toContain("not deployed");
  for (const g of ["CON-CRON-1", "/cron/sweep", "CRON_SWEEP_TOKEN", "503", "deploy Pages first, then the Worker"]) expect([g, entry.includes(g)]).toEqual([g, true]);
  const k = read("docs/KNOWLEDGE.md");
  expect(k).toContain("## 2l. What 0.4.8 added");
  expect(k).toContain("for version 0.4.8,");
  const rb = read("docs/GO_LIVE_RUNBOOK.md").replace(/\r/g, "");
  const s28 = rb.slice(rb.indexOf("**2.8 "), rb.indexOf("**2.9 "));
  expect(s28).toContain("CRON_SWEEP_TOKEN");
  expect(s28).toContain("503");
  expect(/secret put (CONSOLE_SIGNING_KEY|SESSION_PEPPER|MNP_KEY|MNP_SECRET)/.test(s28)).toBe(false);
  expect(rb.split("\n").filter((l) => l.startsWith("sed ") && l.includes("apps/cron/wrangler.toml")).length).toBe(0); // no database id goes into the Worker's file
  for (const f of ["docs/KNOWLEDGE.md", "docs/PAY_STEP_DEPLOY.md", "config/SECRETS_NAMES.md"]) expect([f, /cron Worker's `MNP_KEY`|cron Worker secrets: `MNP_KEY`|\(console project\) and the cron Worker/.test(read(f))]).toEqual([f, false]);
});

test("a build carries 0.4.8 in version.json", () => {
  const out = mkdtempSync(join(tmpdir(), "rel48-"));
  build({ env: "live", out, version: releases[0].version, commit: "0123456789ab", releasedAt: releases[0].releasedAt });
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion, v.product]).toEqual(["0.4.8", "0.4.8", "corporate-console"]);
  expect(v.changes[0]).toMatchObject({ version: "0.4.8" });
});
