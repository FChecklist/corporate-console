// Phone, 2 Jan 2027: the Moneypenny Help button (fixed at the bottom right by its own stylesheet) covered the Account tab.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

test("on a phone the Help button sits above the tab bar", () => {
  const css = readFileSync(new URL("../public/core/app.css", import.meta.url), "utf8");
  expect(css).toMatch(/body\.has-tabbar \.mpc-fab \{ bottom: 92px; \}/);
});
