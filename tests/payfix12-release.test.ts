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
  // an old row leaves the page as newer ones arrive, so the check uses the stamped release just below the newest
  const stamped = releases.filter((r: any) => r.releasedAt)[1];
  expect(stamped.releasedAt).toBeTruthy();
  expect(changesHtml(cfg, env, releases, istText)).toContain("Version " + stamped.version);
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

test("round 14: the build's version, footer source (version.json) and sitemap date take the latest RELEASED entry, never an unstamped head", () => {
  const latest = publicReleases(releases)[0];
  expect(latest.version).toBe(releases.find((r: any) => r.releasedAt).version); // the newest stamped row, so this holds before and after a deploy stamp
  expect(latest.releasedAt).toBeTruthy();
  expect(releases.find((r: any) => r.version === "0.5.6")!.version).toBe("0.5.6");
  expect(releases.find((r: any) => r.version === "0.5.6")!.releasedAt).toBeNull();
  expect(releases.find((r: any) => r.version === "0.5.5")!.version).toBe("0.5.5");
  expect(releases.find((r: any) => r.version === "0.5.5")!.releasedAt).toBeNull();
  expect(releases.find((r: any) => r.version === "0.5.4")!.version).toBe("0.5.4");
  expect(releases.find((r: any) => r.version === "0.5.4")!.releasedAt).toBeNull();
  // 0.5.3 (WO-07, 23 Dec 2026) sits above it too
  expect(releases.find((r: any) => r.version === "0.5.3")!.version).toBe("0.5.3");
  expect(releases.find((r: any) => r.version === "0.5.3")!.releasedAt).toBeNull();
  // 0.5.2 (WO-08, 23 Dec 2026) sits above the unstamped 0.5.1, 0.5.0, 0.4.19 and 0.4.18; all seven are unstamped
  expect(releases.find((r: any) => r.version === "0.5.2")!.version).toBe("0.5.2");
  expect(releases.find((r: any) => r.version === "0.5.2")!.releasedAt).toBeNull();
  expect(releases.find((r: any) => r.version === "0.5.1")!.version).toBe("0.5.1");
  expect(releases.find((r: any) => r.version === "0.5.1")!.releasedAt).toBeNull();
  expect(releases.find((r: any) => r.version === "0.5.0")!.version).toBe("0.5.0");
  expect(releases.find((r: any) => r.version === "0.5.0")!.releasedAt).toBeNull();
  expect(releases.find((r: any) => r.version === "0.4.19")!.version).toBe("0.4.19");
  expect(releases.find((r: any) => r.version === "0.4.19")!.releasedAt).toBeNull();
  expect(releases.find((r: any) => r.version === "0.4.18")!.version).toBe("0.4.18");
  expect(releases.find((r: any) => r.version === "0.4.18")!.releasedAt).toBeNull();
  const build = readFileSync(join(root, "build.mjs"), "utf8");
  expect(build).toContain("const lastReleased = publicReleases(releases)[0];");
  expect(build).toContain("publicReleases(existsSync(join(ROOT, \"releases.json\"))");
  expect(build).not.toContain("releases[5] && releases[5].releasedAt");
  expect(build).not.toMatch(/JSON\.parse\(readFileSync\(join\(ROOT, "releases\.json"\), "utf8"\)\)\[0\]/);
  const check = readFileSync(join(root, "tools/deploy/check-dist.mjs"), "utf8");
  expect(check).toContain("publicReleases(JSON.parse(readFileSync(rf, \"utf8\")))[0]");
});

test("the payee help line is hidden until the page's own look fails (round 16, audit A16): it never asserts unavailability in the normal state", () => {
  const html = readFileSync(join(root, "public/pay-link.html"), "utf8");
  const js = readFileSync(join(root, "public/pay-link.js"), "utf8");
  expect(html).toContain('id="helpnext" hidden');
  // the only place that reveals it is the failed-look branch (the same branch that reveals the reload button)
  expect(js.match(/helpnext"\)\.hidden = false/g) ?? []).toHaveLength(1);
  const branch = js.slice(js.indexOf('helpnext").hidden = false'), js.indexOf('helpnext").hidden = false') + 200);
  expect(branch).toContain('rt.hidden = false');
});
