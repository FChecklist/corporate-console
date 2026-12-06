// FALSIFIED BY: gamesbar-bare-name, gamesbar-copy-edited, gamesbar-missing-from-page, gamesbar-vendored-copy-edited
// The Corporate Games bar is ONE shared component. This site's copy (public/gamesbar.js, public/gamesbar.css) must equal the copy kept IN THIS REPO (vendor/gamesbar/) byte for byte, and both must have the SHA-256 recorded in vendor/gamesbar/CANONICAL.json.
// 0.4.6: the test no longer reads a folder outside git (the corporate-games-bar folder on the owner's laptop), so it gives the same answer on every machine. The canonical source still lives there; CANONICAL.json says so and says which version is recorded.
// If this fails: change the bar at its source, copy it into vendor/gamesbar/ and public/, record the new hashes in CANONICAL.json. Never edit a copy by hand.
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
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
      expect(html).toContain('<link rel="stylesheet" href="/gamesbar.css?v=4">');
      expect(html).toContain('<script src="/gamesbar.js?v=4" defer></script>');
    }
    const js = readFileSync(new URL("../public/gamesbar.js", import.meta.url), "utf8");
    expect(js).not.toMatch(/setAttribute\(\s*["']style["']|\.cssText|innerHTML\s*=\s*["'`]<style/);
  });
  test("the bar's own addresses are the real ones: Tambola at housie., the home site at home., never the console and never the old hub", () => {
    const js = readFileSync(new URL("../public/gamesbar.js", import.meta.url), "utf8");
    expect(js).toContain("https://housie.corporatetambola.com/");
    expect(js).toContain("https://home.corporatetambola.com/");
    expect(js).not.toContain("console.corporatetambola.com");
    expect(js).not.toContain("games.corporatetambola.com");
  });
  test("the bar says each game by its full name and the Lucky Draw row says plainly that it is coming soon", () => {
    const js = readFileSync(new URL("../public/gamesbar.js", import.meta.url), "utf8");
    for (const n of ["Corporate Tambola", "Corporate Bingo", "Corporate Tic Tac Toe", "Corporate Snakes and Ladders", "Corporate Luck by Chance", "Corporate Lucky Draw"]) expect(js).toContain('name: "' + n + '"');
    expect(js).not.toMatch(/name: "(Tambola|Bingo|Tic Tac Toe|Snakes and Ladders|Luck by Chance|Lucky Draw)"/);
    expect(js).toContain('note: "Coming soon, ask for it"');
    expect(js).not.toContain("Tell us you want it");
  });
});
