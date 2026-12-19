// FALSIFIED BY: mark139-index-missing, mark139-changes-missing, mark139-size-changed, mark139-link-page-missing, mark139-chooser-missing
// Owner order (25 Nov 2026, repeated 2 Dec 2026): the small mark "१३९" (6px, bold) sits at the very top centre of EVERY page, exactly once, exactly as approved.
// Markup and CSS are the ones of the open Mark 139 pull request (corporate-console #10). This test reads the source pages, the pages made by code (games chooser, what's new,
// the sign-in link page) and every page of a real build, so a new page without the mark fails here.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8").split("\r").join("");
const MARK = '<div class="mark139" lang="hi" aria-hidden="true"><span>\u0967\u0969\u096F</span></div>';
const CSS = '.mark139{position:absolute;top:0;left:0;right:0;margin:0;padding:1px 0 0;text-align:center;line-height:1;pointer-events:none;user-select:none;z-index:2147483647;font-family:"Noto Sans Devanagari","Mukta","Nirmala UI","Mangal","Kohinoor Devanagari","Devanagari Sangam MN",sans-serif;font-size:6px;font-weight:700;color:#0B2A6B}\n.mark139 span{display:inline-block;border-bottom:.5px solid #7A1010;padding-bottom:.5px}';
const count = (s: string, n: string) => s.split(n).length - 1;
const walk = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
  if (e.name === "node_modules" || e.name === "dist" || e.name.startsWith(".")) return [];
  const p = dir ? dir + "/" + e.name : e.name;
  return e.isDirectory() ? walk(p) : e.name.endsWith(".html") ? [p] : [];
});
const releases = JSON.parse(read("releases.json"));
const out = mkdtempSync(join(tmpdir(), "mark139-"));
build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.18").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.18").releasedAt });
const builtPages = (d: string, base = d): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? builtPages(p, base) : n.endsWith(".html") ? [p.slice(base.length + 1).split("\\").join("/")] : []; });

const sources: Record<string, string> = {};
for (const f of walk("")) sources[f] = read(f);
sources["chooser.mjs (the games page)"] = read("chooser.mjs");
sources["seo.mjs (the what's-new page)"] = read("seo.mjs");
sources["functions/_lib/auth-core.ts (the sign-in link page)"] = read("functions/_lib/auth-core.ts");

describe("the 139 mark, source pages and pages made by code", () => {
  for (const [name, src] of Object.entries(sources)) {
    test(`${name} has the mark exactly once, as approved, first in the body`, () => {
      expect(count(src, 'class="mark139"')).toBe(1);
      expect(count(src, MARK)).toBe(1);
      expect(src).toMatch(/<body[^>]*>\s*<div class="mark139"/);
    });
  }
  test("the shared stylesheets carry the approved CSS once", () => {
    for (const f of ["public/core/tokens.css", "packages/game-pack/pack.css"]) {
      const css = read(f);
      expect([f, count(css, ".mark139{")]).toEqual([f, 1]);
      expect(css).toContain(CSS);
    }
  });
  test("the mark is 6px, bold, dark blue with a thin dark red line, never blocks a click and is hidden from screen readers", () => {
    const css = read("public/core/tokens.css");
    for (const s of ["#0B2A6B", "#7A1010", "font-size:6px", "font-weight:700", ".5px solid", "padding-bottom:.5px", "pointer-events:none", "user-select:none", "position:absolute", "text-align:center", "top:0"]) expect(css).toContain(s);
    expect(MARK).toContain("aria-hidden=\"true\"");
    expect(MARK).toContain("\u0967\u0969\u096F");
  });
});

describe("the 139 mark, every page of a real build", () => {
  const pages = builtPages(out);
  test("the build has the pages that are expected (home, sign-in, pay link, owner page, 404, games, what's new)", () => {
    for (const p of ["index.html", "signin.html", "pay-link.html", "owner-funnel/index.html", "404.html", "games/index.html", "changes.html"]) expect([p, pages.includes(p)]).toEqual([p, true]);
  });
  for (const p of builtPages(out)) {
    test(`built ${p}: exactly one mark, first in the body, and the page loads a stylesheet that has the CSS`, () => {
      const html = readFileSync(join(out, p), "utf8").split("\r").join("");
      expect(count(html, 'class="mark139"')).toBe(1);
      expect(html).toMatch(/<body[^>]*>\s*<div class="mark139"/);
      expect(html).toContain(MARK);
      const m = /href="\/(core\/tokens)\.css/.exec(html);
      expect(m).not.toBeNull();
      expect(readFileSync(join(out, "core/tokens.css"), "utf8").split("\r").join("")).toContain(CSS);
    });
  }
});
