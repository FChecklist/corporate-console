import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
// Owner order 6 Dec 2026: sign-in says "email", never "work e-mail"; placeholder is just "email".
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const files = ["public/index.html", "public/pay-link.html", "public/pay-link.js", "public/screens/signin.js", "seo.mjs"];
test("no 'work e-mail' / 'work email' / yourcompany anywhere in sign-in surfaces", () => {
  for (const f of files) expect(read(f)).not.toMatch(/work e-?mail|yourcompany/i);
});
test("sign-in intro, label and placeholder are as ordered", () => {
  const s = read("public/screens/signin.js");
  expect(s).toContain("Use your email. The system sends you a code. There is no password to remember.");
  expect(s).toContain('placeholder: "email"');
  expect(s).toContain('text: "Your email"');
  expect(read("public/index.html")).toContain("Sign in with your email. There is no password to remember.");
  expect(read("public/pay-link.html")).toContain('placeholder="email"');
});
test("V1: 0.4.15 sits under 0.4.16; package.json, CHANGELOG and the offline worker cache agree", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  expect(rel.findIndex((x: any) => x.version === "0.4.15")).toBe(rel.findIndex((x: any) => x.version === "0.4.16") + 1);
  expect(JSON.parse(read("package.json")).version).toBe(rel[0].version);
  expect(read("CHANGELOG.md").indexOf("## 0.4.15 ")).toBeLessThan(read("CHANGELOG.md").indexOf("## 0.4.14 "));
  expect(read("public/sw.js")).toContain('const CACHE = "console-shell-v8"');
});
