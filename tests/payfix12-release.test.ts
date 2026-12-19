// PAY-FIX-1 round 12 (audit A11 MAJOR-2): the public "What's new" page shows only stamped releases. An unreleased 0.4.18 (releasedAt null, the
// state until tools/deploy/stamp-release.mjs sets it at deploy) must never appear on it, and its public note carries no payment-claim wording.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { changesHtml, publicReleases } from "../seo.mjs";

const root = join(import.meta.dir, "..");
const cfg = JSON.parse(readFileSync(join(root, "config/games.json"), "utf8"));
const releases = JSON.parse(readFileSync(join(root, "releases.json"), "utf8"));
const env = Object.keys(cfg.consoleOrigin)[0];
const istText = (s: string) => s;

test("the unreleased 0.4.18 (releasedAt null) is not shown on the public What's new page", () => {
  const unreleased = releases.find((r: any) => r.version === "0.4.18");
  expect(unreleased && unreleased.releasedAt).toBeNull();
  const html = changesHtml(cfg, env, releases, istText);
  expect(html).not.toContain("Version 0.4.18");
  expect(html).not.toContain(unreleased.userNote);
});

test("a stamped release is shown (the filter is by releasedAt, not by version alone)", () => {
  const stamped = releases.find((r: any) => r.version === "0.4.17");
  expect(stamped.releasedAt).toBeTruthy();
  expect(changesHtml(cfg, env, releases, istText)).toContain("Version 0.4.17");
});

test("the public user note of 0.4.18 has no payment-claim wording", () => {
  const note = releases.find((r: any) => r.version === "0.4.18").userNote;
  expect(note).not.toMatch(/could not be confirmed|do not pay again|contact support|money was taken/i);
});

test("version.json's changes list (build.mjs) uses the same filter: an unstamped release is not in it", () => {
  const list = publicReleases(releases);
  expect(list.map((r: any) => r.version)).not.toContain("0.4.18");
  expect(list.every((r: any) => r.releasedAt)).toBe(true);
  const build = readFileSync(join(root, "build.mjs"), "utf8");
  expect(build).toContain("changes: publicReleases(releases).slice(0, 20)");
  expect(build).not.toContain("releases.slice(0, 20).filter");
});
