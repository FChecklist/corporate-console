import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
// 0.4.17 (11-12 Dec 2026): the live release (commit d8abc5f16c58), merged into the 0.4.18 line in PAY-FIX-1 round 5.
// Its entry sits directly under the newest release (0.4.18), with 0.4.16 under it. package.json now carries the newest number (0.4.18).
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("V1: 0.4.17 sits directly under 0.4.18 in the release list, 0.4.16 under it; the CHANGELOG has the same order", () => {
  const rel = JSON.parse(read("releases.json"));
  expect(rel[2].version).toBe("0.5.6");
  expect(rel[2].releasedAt).toBeNull();
  expect(rel[3].version).toBe("0.5.5");
  expect(rel[3].releasedAt).toBeNull();
  expect(rel[4].version).toBe("0.5.4");
  expect(rel[4].releasedAt).toBeNull();
  // 0.5.3 (WO-07, 23 Dec 2026) sits above 0.5.2
  expect(rel[5].version).toBe("0.5.3");
  // 0.5.2 (WO-08, 23 Dec 2026) now sits above 0.5.1: the usual shift
  expect(rel[6].version).toBe("0.5.2");
  // 0.5.1 (WO-03, 23 Dec 2026) sits above 0.5.0
  expect(rel[7].version).toBe("0.5.1");
  // 0.5.0 (OD-2, 23 Dec 2026) sits above 0.4.19
  expect(rel[8].version).toBe("0.5.0");
  // 0.4.19 (audit fixes of 23 Dec 2026) sits above 0.4.18
  expect(rel[9].version).toBe("0.4.19");
  expect(rel[10].version).toBe("0.4.18");
  expect(rel[11].version).toBe("0.4.17");
  expect(rel[12].version).toBe("0.4.16");
  expect(read("CHANGELOG.md").indexOf("## 0.4.18 ")).toBeLessThan(read("CHANGELOG.md").indexOf("## 0.4.17 "));
  expect(read("CHANGELOG.md").indexOf("## 0.4.17 ")).toBeLessThan(read("CHANGELOG.md").indexOf("## 0.4.16 "));
});
