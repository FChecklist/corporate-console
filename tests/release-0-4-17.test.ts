import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
// 0.4.17 (11-12 Dec 2026): the live release (commit d8abc5f16c58), merged into the 0.4.18 line in PAY-FIX-1 round 5.
// Its entry sits directly under the newest release (0.4.18), with 0.4.16 under it. package.json now carries the newest number (0.4.18).
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("V1: 0.4.17 sits directly under 0.4.18 in the release list, 0.4.16 under it; the CHANGELOG has the same order", () => {
  const rel = JSON.parse(read("releases.json"));
  // Looked up by version, not by place in the list, so a newer release does not shift anything here.
  const at = (v: string) => rel.findIndex((r: any) => r.version === v);
  const order = ["0.5.6", "0.5.5", "0.5.4", "0.5.3", "0.5.2", "0.5.1", "0.5.0", "0.4.19", "0.4.18", "0.4.17", "0.4.16"];
  for (const v of order) expect([v, at(v) >= 0]).toEqual([v, true]);
  for (let i = 1; i < order.length; i++) expect([order[i], at(order[i]) - at(order[i - 1])]).toEqual([order[i], 1]); // newest first, nothing in between
  for (const v of ["0.5.6", "0.5.5", "0.5.4"]) expect(rel[at(v)].releasedAt).toBeNull();
  expect(read("CHANGELOG.md").indexOf("## 0.4.18 ")).toBeLessThan(read("CHANGELOG.md").indexOf("## 0.4.17 "));
  expect(read("CHANGELOG.md").indexOf("## 0.4.17 ")).toBeLessThan(read("CHANGELOG.md").indexOf("## 0.4.16 "));
});
