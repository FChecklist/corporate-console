import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
// 0.4.17 (11 Dec 2026): patch release. The newest release is 0.4.17; package.json and CHANGELOG agree with it.
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("V1: 0.4.17 is the newest release; package.json and CHANGELOG agree, and 0.4.16 sits directly under it", () => {
  const rel = JSON.parse(read("releases.json"));
  expect(rel[0].version).toBe("0.4.17");
  expect(rel[1].version).toBe("0.4.16");
  expect(JSON.parse(read("package.json")).version).toBe("0.4.17");
  expect(read("CHANGELOG.md").indexOf("## 0.4.17 ")).toBeLessThan(read("CHANGELOG.md").indexOf("## 0.4.16 "));
});