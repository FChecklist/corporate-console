// FALSIFIED BY: c0511-bar-pick-lost, c0511-typed-id-unchecked, c0511-open-button-back
// Console 0.5.11: the built console is started for real (a stand-in answers /auth/*), then driven as a person would.
import { test, expect, setDefaultTimeout } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { build } from "../build.mjs";

setDefaultTimeout(60_000);
const win: any = new Window({ url: "https://console.corporatetambola.com/" });
for (const k of ["window", "document", "navigator", "location", "history", "HashChangeEvent", "Event", "CustomEvent"]) Object.defineProperty(globalThis, k, { value: k === "window" ? win : win[k], configurable: true, writable: true });
Object.assign(globalThis, { innerWidth: 1280 });
Object.defineProperty(win, "innerWidth", { value: 1280, configurable: true });

const out = mkdtempSync(join(tmpdir(), "c0511-"));
build({ env: "live", out, commit: "0123456789ab" });
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => any) => { for (let i = 0; i < 100 && !ok(); i++) await wait(20); return ok(); };
const json = (body: any) => ({ ok: true, status: 200, json: async () => body });

let answerMe: (v: any) => void = () => {};
let signedIn = false, meCalls = 0;
globalThis.fetch = (async (url: any) => {
  const u = String(url);
  if (u.includes("/copy/en.json")) return json(JSON.parse(readFileSync(join(out, "copy/en.json"), "utf8")));
  if (u.endsWith("/auth/me")) return ++meCalls === 1 ? new Promise((r) => { answerMe = r; }) : json(signedIn ? { signedIn: true, email: "demo1@demo-test.invalid" } : { signedIn: false });
  if (u.endsWith("/auth/request")) return json({ ok: true, codeMinutes: 30 });
  if (u.endsWith("/auth/verify")) { signedIn = true; return json({ ok: true }); }
  return json({ ok: false });
}) as any;

const { start } = await import(pathToFileURL(join(out, "core/boot.js")).href);

test("a game picked in the bar before /auth/me answers is still there after signing in", async () => {
  document.body.innerHTML = '<div id="app"></div><nav class="cgb"><a data-game="bingo" href="https://console.corporatetambola.com/?demo=bingo">Bingo</a></nav>';
  const running = start();
  await until(() => meCalls === 1);
  (document.querySelector(".cgb a") as any).click();
  answerMe(json({ signedIn: false }));
  await running;
  const email: any = await until(() => document.querySelector("#si-email"));
  email.value = "demo1@demo-test.invalid";
  email.closest("form").dispatchEvent(new win.Event("submit", { cancelable: true }));
  const code: any = document.querySelector("#si-code");
  await until(() => !code.closest("form").classList.contains("hide"));
  code.value = "482913";
  location.hash = "#/home"; // the person looks elsewhere on the sign-in screen: only the kept pick can bring Create back
  await wait();
  const again: any = document.querySelector("#si-email");
  again.value = "demo1@demo-test.invalid";
  again.closest("form").dispatchEvent(new win.Event("submit", { cancelable: true }));
  const code2: any = document.querySelector("#si-code");
  await until(() => !code2.closest("form").classList.contains("hide"));
  code2.value = "482913";
  code2.closest("form").dispatchEvent(new win.Event("submit", { cancelable: true }));
  await until(() => location.hash === "#/create/bingo");
  expect(location.hash).toBe("#/create/bingo");
});

test("a typed #/mygames address is checked like an arriving link: a good id is looked for, a bad one is ignored", async () => {
  const go = async (hash: string) => { location.hash = hash; window.dispatchEvent(new win.HashChangeEvent("hashchange")); await wait(400); };
  await go("#/mygames/bingo/ZZ-9999");
  expect(await until(() => document.querySelector('[data-not-listed="ZZ-9999"]'))).toBeTruthy();
  for (const bad of ["#/mygames/bingo/a", "#/mygames/nothing/ZZ-9999", "#/mygames/bingo/%3Cb%3Ex"]) {
    await go(bad);
    expect([bad, !!document.querySelector("#mg-body"), !!document.querySelector("[data-not-listed]")]).toEqual([bad, true, false]); // booleans: printing a page element in a failure takes minutes
  }
});

test("the games page: one button for each game, into the console; no link to a game's own site", () => {
  const html = readFileSync(join(out, "games/index.html"), "utf8");
  const cards = html.split("<article").slice(1).map((c) => c.split("</article>")[0]!);
  expect(cards.length).toBe(3);
  for (const c of cards) expect([...c.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!.replace(/create\/\w+$/, "create/"))).toEqual(["https://console.corporatetambola.com/#/create/"]);
});
