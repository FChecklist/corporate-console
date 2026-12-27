// FALSIFIED BY: gamesbar-bare-name, gamesbar-copy-edited, gamesbar-missing-from-page, gamesbar-vendored-copy-edited, gamesbar-built-copy-edited, gamesbar-link-not-kept
// The Corporate Games bar is ONE shared component. This site's copy (public/gamesbar.js, public/gamesbar.css) must equal the copy kept IN THIS REPO (vendor/gamesbar/) byte for byte, and both must have the SHA-256 recorded in vendor/gamesbar/CANONICAL.json.
// 0.4.6: the test no longer reads a folder outside git (the corporate-games-bar folder on the owner's laptop), so it gives the same answer on every machine. The canonical source still lives there; CANONICAL.json says so and says which version is recorded.
// If this fails: change the bar at its source, copy it into vendor/gamesbar/ and public/, record the new hashes in CANONICAL.json. Never edit a copy by hand.
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Window } from "happy-dom";
import { build } from "../build.mjs";
import { barGame, watchBarLinks } from "../public/core/barlinks.js";
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8").split(String.fromCharCode(13)).join(""); // line endings do not count (git may check files out with CRLF)
const sha = (p: string) => createHash("sha256").update(read(p)).digest("hex");
const REC = JSON.parse(read("vendor/gamesbar/CANONICAL.json"));
describe("the shared Corporate Games bar", () => {
  test("the hashes are recorded for both files, and the copy kept in this repo (vendor/gamesbar) has exactly them", () => {
    expect(Object.keys(REC.sha256).sort()).toEqual(["gamesbar.css", "gamesbar.js"]);
    for (const f of ["gamesbar.js", "gamesbar.css"]) { expect(REC.sha256[f]).toMatch(/^[0-9a-f]{64}$/); expect([f, sha("vendor/gamesbar/" + f)]).toEqual([f, REC.sha256[f]]); }
    expect(REC.canonicalSource).toContain("corporate-games-bar");
  });
  test("gamesbar.js and gamesbar.css of the site are identical to the copy kept in this repo, and carry the recorded hashes", () => {
    for (const f of ["gamesbar.js", "gamesbar.css"]) { expect([f, sha("public/" + f)]).toEqual([f, REC.sha256[f]]); expect([f, read("public/" + f) === read("vendor/gamesbar/" + f)]).toEqual([f, true]); }
  });
  test("both pages of the console load the bar, and the bar needs no inline script or style", () => {
    for (const page of ["index.html", "signin.html"]) {
      const html = readFileSync(new URL("../public/" + page, import.meta.url), "utf8");
      expect(html).toContain('<link rel="stylesheet" href="/gamesbar.css?v=6">');
      expect(html).toContain('<script src="/gamesbar.js?v=6" defer></script>');
    }
    const js = readFileSync(new URL("../public/gamesbar.js", import.meta.url), "utf8");
    expect(js).not.toMatch(/setAttribute\(\s*["']style["']|\.cssText|innerHTML\s*=\s*["'`]<style/);
  });
  test("the recorded copy is the canonical bar v6, the one the home site and the three game sites carry", () => {
    expect(REC.version).toBe(6);
    expect(REC.sha256).toEqual({ "gamesbar.js": "bb18b686ffe41feab374b94c472ed1de45790d5de55ce5404ac29114e20cc8a5", "gamesbar.css": "d65bc37004de56b0bc1511b21116ccadf36bff27e0fcdb4f0301623d66976355" });
  });
  test("the built console ships the bar unchanged, in the live and the preview build", () => {
    for (const env of ["live", "preview"]) {
      const out = mkdtempSync(join(tmpdir(), "bar-"));
      build({ env, out, commit: "0123456789ab" });
      for (const f of ["gamesbar.js", "gamesbar.css"]) expect([env, f, createHash("sha256").update(readFileSync(join(out, f), "utf8").split("\r").join("")).digest("hex")]).toEqual([env, f, REC.sha256[f]]);
    }
  }, 60000);
  test("the bar lists Housie (Tambola), Bingo and Lucky Draw only, by their full names, and each one opens through the console", () => {
    const js = read("public/gamesbar.js");
    const rows = [...js.matchAll(/^\s*\{ id: "(\w+)", name: "([^"]+)",[^\n]*console: true/gm)].map((m) => [m[1], m[2]]);
    expect(rows).toEqual([["tambola", "Corporate Housie (Tambola)"], ["bingo", "Corporate Bingo"], ["draw", "Corporate Lucky Draw"]]);
    expect([...js.matchAll(/^\s*\{ id: "/gm)].length).toBe(3);
    expect(js).not.toMatch(/Tic Tac Toe|Snakes and Ladders|Luck by Chance|Coming soon,/);
  });
  test("inside the console a game link of the bar stays on the page: it asks for that game's Create screen", () => {
    const win: any = new Window({ url: "https://console.corporatetambola.com/" });
    const doc = win.document;
    doc.body.innerHTML = '<div class="cgb"><a data-game="draw" href="https://console.corporatetambola.com/?from=games&visit=first&demo=luckydraw">d</a><a href="https://home.corporatetambola.com/">h</a></div>';
    const games = [{ id: "luckydraw" }, { id: "tictactoe", hidden: true }], asked: string[] = [];
    watchBarLinks(doc, games, (id: string) => asked.push(id));
    const click = (i: number, init: any = {}) => { const e = new win.MouseEvent("click", { bubbles: true, cancelable: true, ...init }); doc.querySelectorAll("a")[i].dispatchEvent(e); return e.defaultPrevented; };
    expect(click(0)).toBe(true);
    expect(asked).toEqual(["luckydraw"]);
    expect(click(0, { ctrlKey: true })).toBe(false); // a new tab is left to the browser
    expect(barGame("https://home.corporatetambola.com/", games)).toBe(null);
    expect(barGame("https://console.corporatetambola.com/?demo=tictactoe", games)).toBe(null);
    expect(asked).toEqual(["luckydraw"]);
    expect(read("public/core/boot.js")).toContain("watchBarLinks(document, GAMES,");
  });
});
