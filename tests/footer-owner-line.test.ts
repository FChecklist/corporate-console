// REG-S0506: the console footer carries the ownership line and the way to the other products, once.
import { test, expect } from "bun:test";
import { Window } from "happy-dom";

test("the footer shows the ownership line and two cross-links, also after a second call", async () => {
  const win: any = new Window({ url: "https://console.corporatetambola.com/" });
  const { showVersion } = await import("../public/core/version.js");
  const fetchFn = async () => ({ json: async () => ({ version: "1.2.3", releasedAtIST: "1 Dec 2026, 10:00 IST" }) });
  await showVersion(win.document, fetchFn as any);
  await showVersion(win.document, fetchFn as any);
  const foot: any = win.document.getElementById("footer-links");
  expect(foot.textContent.split("© 2026 Rajat Agarwal").length).toBe(2);
  expect(foot.querySelector("#footer-games").getAttribute("href")).toBe("/games/");
  expect(foot.querySelector("#footer-home").getAttribute("href")).toBe("https://corporatetambola.com/");
});
