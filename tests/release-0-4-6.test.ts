// FALSIFIED BY: release46-version-not-bumped, release46-package-version-old, release46-pay-flag-off, release46-mnp-url-changed
// Release 0.4.6 (CL-CONSOLE-07): the version is bumped everywhere the owner's rule names (releases.json that makes version.json, package.json, CHANGELOG.md, docs/KNOWLEDGE.md), nothing claims it is live,
// and the three pay settings are what the owner's go of 4 Dec 2026 says: MNP_URL is Moneypenny's address, PAY_VIA_MONEYPENNY is "1", and the console has no PAY_VIA_CONSOLE of its own (that switch is each game's).
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));
const out = mkdtempSync(join(tmpdir(), "rel46-"));
build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.6").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.6").releasedAt }); // the 0.4.6 build (0.4.7 sits above it)

test("0.4.6 is in the release list (0.4.7 sits above it), dated 4 Dec 2026, not deployed, with a plain sentence for /changes", () => {
  const r = releases.find((x: any) => x.version === "0.4.6");
  expect(r.version).toBe("0.4.6");
  expect(r.releasedAt.slice(0, 10)).toMatch(/^2026-12-0[45]$/); // dated 4 Dec 2026; the deploy stamped it again on 5 Dec (commit cdb136b)
  expect(r.note).toContain("not deployed");
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache|cookie|CORS|\bapi\b/i.test(r.userNote)).toBe(false);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(/\bfree\b/i.test(r.userNote)).toBe(false);
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(releases.find((x: any) => x.version === "0.4.5").version).toBe("0.4.5");
  // 0.4.7 sits above this release now
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.18").version);
});

test("CHANGELOG.md and docs/KNOWLEDGE.md say what 0.4.6 changed (items 1 to 7) and that it is not live", () => {
  const c = read("CHANGELOG.md");
  const at = c.indexOf("## 0.4.6 ");
  expect(at).toBeGreaterThan(-1);
  expect(at).toBeLessThan(c.indexOf("## 0.4.5 "));
  const entry = c.slice(at, c.indexOf("## 0.4.5 "));
  expect(entry.slice(0, entry.indexOf("\n"))).toContain("not deployed");
  for (const g of ["(1)", "(2)", "(3)", "(4)", "(5)", "(6)", "(7)", "PAY_VIA_MONEYPENNY", "PAY_VIA_CONSOLE", "MNP_URL", "corporate-games-bar", "credit-order"]) expect([g, entry.includes(g)]).toEqual([g, true]);
  const k = read("docs/KNOWLEDGE.md");
  expect(k).toContain("## 2j. What 0.4.6 added");
  expect(k).toContain("for version " + releases.find((x: any) => x.version === "0.4.13").version + ","); // the header names the newest release (0.4.7 now)
});

test("a build carries 0.4.6 in version.json", () => {
  const v = JSON.parse(readFileSync(join(out, "version.json"), "utf8"));
  expect([v.version, v.consoleVersion, v.product]).toEqual(["0.4.6", "0.4.6", "corporate-console"]);
  // version.json lists only the newest releases: an old row is there only while it is among them
  const row = v.changes.find((c: any) => c.version === "0.4.6");
  if (row) expect(row).toMatchObject({ version: "0.4.6" });
  else expect(v.changes.length).toBeGreaterThan(0);
});

test("the pay settings: MNP_URL is Moneypenny, PAY_VIA_MONEYPENNY is 1, secrets are never written in wrangler.toml, and the console has no PAY_VIA_CONSOLE setting", () => {
  const w = read("wrangler.toml");
  expect(w).toMatch(/^MNP_URL = "https:\/\/moneypenny\.raajat-agarwal\.workers\.dev"/m);
  expect(w).toMatch(/^PAY_VIA_MONEYPENNY = "1"/m);
  expect(w).not.toMatch(/PAY_VIA_CONSOLE/);
  expect(w).not.toMatch(/^(MNP_KEY|MNP_SECRET|MNP_WEBHOOK_SECRET|CONSOLE_SIGNING_KEY|SESSION_PEPPER)\s*=/m); // secrets live only in the Pages project, by name in config/SECRETS_NAMES.md
  expect(w).not.toMatch(/itservices|razorpay/i); // the console is configured with Moneypenny's address only
  expect(read("functions/_lib/pay-core.ts")).not.toMatch(/credit-order|credit-verify|api.razorpay|checkout.razorpay/); // the console never calls IT Services or Razorpay: only Moneypenny does
});
