// FALSIFIED BY: c0410-js-imports-unversioned, c0410-html-cache, c0410-sw-cache-first, c0410-build-env-default, c0410-deploy-preview-main, c0410-luckydraw-preview-host, c0410-wrong-address-generic, c0410-entry-currency-ignored, c0410-handoff-drops-currency, c0410-paystep-entry-currency, c0410-version
// Release 0.4.10 (6 Dec 2026, urgent real-user bug): a browser that loaded the console earlier kept the old (preview) core/games.config.js and api.js from its HTTP cache and
// ES-module cache, so Start said "could not open that game" until a hard reload (seen on a real Android phone). Each fix below has its own test and its own mutation.
import { test, expect, setDefaultTimeout } from "bun:test";
import { readFileSync, mkdtempSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { Window } from "happy-dom";
import { build, envArgProblem } from "../build.mjs";
import { envProblems } from "../tools/deploy/deploy.mjs";
setDefaultTimeout(60_000);

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));
const C = "0123456789ab";
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
let built: string | null = null;
const liveBuild = () => { if (!built) { built = mkdtempSync(join(tmpdir(), "rel410-")); build({ env: "live", out: built, version: releases.find((x: any) => x.version === "0.4.13").version, commit: C, releasedAt: releases.find((x: any) => x.version === "0.4.13").releasedAt }); } return built; };

// ---- 1. cache ----
test("C1: every local module address inside the shipped scripts carries ?v=<commit> (static, dynamic, the ternary, the words file); the worker's own address never", () => {
  const out = liveBuild();
  const boot = readFileSync(join(out, "core/boot.js"), "utf8");
  for (const s of [`"./games.config.js?v=${C}"`, `"./api.js?v=${C}"`, `"../screens/create.js?v=${C}"`, `"../view-laptop/shell.js?v=${C}"`, `"../view-mobile/shell.js?v=${C}"`, `"/copy/en.json?v=${C}"`, `"./currency.js?v=${C}"`]) expect(boot).toContain(s);
  expect(readFileSync(join(out, "core/api.js"), "utf8")).toContain(`"./session.js?v=${C}"`);
  const plain: string[] = [];
  for (const f of walk(out).filter((x) => x.endsWith(".js") && !/[\\/]sw\.js$/.test(x))) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/\b(?:from|import)\s*\(?\s*["']((?:\.\.?\/|\/)[^"'?]+\.js)["']/g)) plain.push(f.slice(out.length) + ": " + m[1]);
  }
  expect(plain).toEqual([]);
  expect(readFileSync(join(out, "core/offline.js"), "utf8")).not.toContain("/sw.js?v=");
  expect(readFileSync(join(out, "sw.js"), "utf8")).toBe(read("public/sw.js"));
});

test("C2: the pages are asked for again on every visit (Cache-Control: no-cache on /, /index.html and the other pages; /core/* and /copy/* too)", () => {
  const h = readFileSync(join(liveBuild(), "_headers"), "utf8");
  const L = h.split("\n"), block = (p: string) => L.flatMap((x, i) => (x === p ? [L.slice(i + 1, i + 3).join("\n")] : [])).join("\n"); // every block for this path (Pages applies all of them)
  for (const p of ["/", "/index.html", "/signin.html", "/pay-link.html", "/changes.html", "/core/*", "/copy/*"]) expect(block(p)).toContain("Cache-Control: no-cache");
});

/** runs public/sw.js in a small fake worker world and asks it for one script */
async function swFetch(o: { cached?: string; net: string | "offline" }) {
  const src = read("public/sw.js"), on: Record<string, Function> = {}, store = new Map<string, Map<string, any>>();
  const resp = (body: string) => ({ ok: true, type: "basic", body, clone() { return resp(body); } });
  if (o.cached !== undefined) store.set("console-shell-v3", new Map([["https://c.example/core/api.js?v=1", resp(o.cached)]]));
  const caches = { keys: async () => [...store.keys()], open: async (k: string) => { if (!store.has(k)) store.set(k, new Map()); const m = store.get(k)!; return { put: async (r: any, v: any) => m.set(r.url, v), addAll: async () => {} }; }, delete: async (k: string) => store.delete(k), match: async (r: any) => { for (const m of store.values()) if (m.has(r.url)) return m.get(r.url); return undefined; } };
  const self: any = { addEventListener: (n: string, f: Function) => (on[n] = f), location: new URL("https://c.example/sw.js"), cookieStore: { get: async () => ({ value: "v1.prefs" }) }, navigator: {}, registration: {}, clients: {}, skipWaiting: async () => {} };
  const fetchFn = async () => { if (o.net === "offline") throw new Error("offline"); return resp(o.net); };
  new Function("self", "caches", "fetch", src)(self, caches, fetchFn);
  let p: any; on.fetch({ request: { method: "GET", url: "https://c.example/core/api.js?v=1" }, respondWith: (x: any) => (p = x) });
  return (await p).body;
}
test("C3: the offline worker asks the network first (a kept copy is used only offline), and its cache name is the current one (v3 since 0.4.11) so older copies are dropped", async () => {
  expect(await swFetch({ cached: "OLD", net: "NEW" })).toBe("NEW");
  expect(await swFetch({ cached: "OLD", net: "offline" })).toBe("OLD");
  expect(read("public/sw.js")).toContain('const CACHE = "console-shell-v8"');
});

// ---- 2. build and deploy guards ----
test("G1: build.mjs has no default env: no --env (or an unknown one) = refused, nothing built", () => {
  expect(envArgProblem([])).not.toBe("");
  expect(envArgProblem(["--out", "x"])).not.toBe("");
  expect(envArgProblem(["--env"])).not.toBe("");
  expect(envArgProblem(["--env", "prod"])).not.toBe("");
  for (const e of ["live", "preview", "test"]) expect(envArgProblem(["--env", e])).toBe("");
  const out = join(mkdtempSync(join(tmpdir(), "rel410-noenv-")), "dist");
  const r = spawnSync(process.execPath, [join(root, "build.mjs"), "--out", out], { cwd: root, encoding: "utf8" });
  expect(r.status).toBe(1);
  expect(r.stderr).toContain("node build.mjs --env live"); // refused for the missing --env, not for another reason
  expect(existsSync(out)).toBe(false);
});

test("G2: the deploy script refuses a preview (or unknown) build for the production branch main; a live build passes; a preview build may go to a preview branch", () => {
  expect(envProblems({ env: "preview" }, "main").length).toBe(1);
  expect(envProblems({ env: "test" }, "main").length).toBe(1);
  expect(envProblems({}, "main").length).toBe(1);
  expect(envProblems({ env: "live" }, "main")).toEqual([]);
  expect(envProblems({ env: "preview" }, "preview-0410")).toEqual([]);
  expect(read("docs/RELEASE_RECIPE.md")).toContain("node tools/deploy/deploy.mjs --branch main");
});

test("G3: Lucky Draw's preview address is the real project corporate-luckydraw.pages.dev", () => {
  const ld = JSON.parse(read("config/games.json")).games.find((g: any) => g.id === "luckydraw");
  expect(ld.preview).toBe("https://corporate-luckydraw.pages.dev");
  expect(ld.live).toBe("https://luckydraw.corporatetambola.com");
});

// ---- 3. a clear message for wrong-address ----
test("E1: wrong-address has its own message that says what to do (reload, Start again, the help address), not the generic one", async () => {
  const { openError, OPEN_FAILED, HELP_EMAIL } = await import("../public/core/errors.js");
  const m = openError({ ok: false, error: "wrong-address" }, "Corporate Housie (Tambola)");
  expect(m).not.toBe(OPEN_FAILED);
  expect(m).toContain("Corporate Housie (Tambola)");
  expect(m).toMatch(/reload this page/i);
  expect(m).toContain(HELP_EMAIL);
  expect(/\b(we|our|us)\b/i.test(m)).toBe(false);
});

// ---- 4. ?currency=INR|USD on entry ----
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
test("CY1: ?currency on entry is read (INR, USD, also inr / US$), kept for the session; anything else is ignored; no word keeps the earlier choice", async () => {
  const { entryCurrency, rememberEntryCurrency, currencyLabel } = await import("../public/core/currency.js");
  expect([entryCurrency("?currency=INR"), entryCurrency("?x=1&currency=usd"), entryCurrency("?currency=US%24"), entryCurrency("?currency=EUR"), entryCurrency("")]).toEqual(["INR", "USD", "USD", null, null]);
  const s = mem();
  expect(rememberEntryCurrency("?currency=USD", s)).toBe("USD");
  expect(rememberEntryCurrency("?go=create", s)).toBe("USD");
  expect(rememberEntryCurrency("?currency=GBP", s)).toBe("USD");
  expect(rememberEntryCurrency("?currency=INR", s)).toBe("INR");
  expect(currencyLabel("USD")).toBe("US$");
  expect(read("public/core/boot.js")).toMatch(/rememberEntryCurrency\(location\.search\);[^\n]*\n\s*wanted = intentRoute/);
});

test("CY2: Start hands the person to the game WITH the currency asked for on entry; without one the address is unchanged", async () => {
  const { createApi } = await import("../public/core/api.js");
  const G = "https://housie.example";
  const fetchFn = async (url: string) => {
    const body = url.endsWith("/auth/assert") ? { ok: true, assertions: [{ game: "tambola", assertion: "n" }] } : url.endsWith("/api/console/session") ? { ok: true, organizer: { key: "k", expiresMs: Date.now() + 3600_000 }, scoped: [] } : url.endsWith("/api/console/handoff") ? { ok: true, url: G + "/signin.html?t=abc" } : { ok: false };
    return { ok: body.ok !== false, status: 200, json: async () => body } as any;
  };
  const api = createApi({ games: [{ id: "tambola", origin: G, ready: true }], consoleOrigin: "https://c.example", fetchFn });
  const s = mem(); (globalThis as any).sessionStorage = s;
  try {
    expect((await api.handoff("tambola", { eid: "E1" })).url).toBe(G + "/signin.html?t=abc");
    s.setItem("cg-currency", "USD");
    expect((await api.handoff("tambola", { eid: "E1" })).url).toBe(G + "/signin.html?t=abc&currency=USD");
  } finally { delete (globalThis as any).sessionStorage; }
});

test("CY3: the pay step preselects the currency on its own address (?currency=USD) and asks the quote in it; the switch reads US$", async () => {
  const src = read("packages/game-pack/zc-flow.js");
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=WAIT001&currency=USD&console=" + encodeURIComponent("http://localhost:8123") });
  win.document.body.innerHTML = '<main id="app"></main>';
  const asked: string[] = [];
  const fakeFetch = async (url: string) => { asked.push(url); return { ok: true, status: 200, json: async () => ({ ok: true, game: "bingo", item: "250", price: { credits: 5000, usd: "50.00", inrMinor: 350000 }, balance: { credits: 0, usd: "0.00", inrMinor: 0 }, short: { credits: 5000, usd: "50.00", inrMinor: 350000 }, enough: false, currency: "USD", sizes: [] }) }; };
  new Function("window", "document", "location", "fetch", 'window.ZFLOW_GAME = { brand: "Game X", payGame: "bingo", consoleOrigin: "https://console.example" };\n' + src)(win, win.document, win.location, fakeFetch);
  const F = win.ZFLOW;
  expect(F.pay.cur).toBe("USD");
  expect(win.sessionStorage.getItem("zf-paycur")).toBe("USD");
  F.state.raw = { cap: 250 }; F.state.info = { published: true, paid: false }; F.state.done = { 1: true, 2: true, 3: true, 4: true, 5: true }; F.state.open = 6; F.state.view = "steps"; F.draw();
  await new Promise((r) => setTimeout(r, 30));
  try {
    expect(asked.find((u) => u.includes("/pay/quote"))).toContain("currency=USD");
    expect(win.document.getElementById("zf-cur-usd").textContent).toBe("US$");
    expect(win.document.getElementById("zf-cur-usd").getAttribute("aria-pressed")).toBe("true");
  } finally { if (F.pay.timer) clearInterval(F.pay.timer); }
});

// ---- 5. version ----
test("V1: 0.4.10 is in the release list (0.4.11 sits above it), dated 6 Dec 2026, not deployed, with a plain sentence; package.json, CHANGELOG.md and KNOWLEDGE.md agree; the build carries it", () => {
  const r = releases.find((x: any) => x.version === "0.4.10");
  expect(r.version).toBe("0.4.10");
  expect(r.releasedAt.slice(0, 10)).toBe("2026-12-06");
  expect(r.note).toContain("Not deployed");
  expect(r.userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us)\b/i.test(r.userNote)).toBe(false);
  expect(releases.find((x: any) => x.version === "0.4.9").version).toBe("0.4.9");
  // 0.4.11 now sits above it
  expect(JSON.parse(read("package.json")).version).toBe(releases.find((x: any) => x.version === "0.5.17").version);
  const c = read("CHANGELOG.md");
  expect(c.indexOf("## 0.4.10 ")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.4.10 ")).toBeLessThan(c.indexOf("## 0.4.9 "));
  expect(read("docs/KNOWLEDGE.md")).toContain("## 2n. What 0.4.10 added");
  expect(JSON.parse(readFileSync(join(liveBuild(), "version.json"), "utf8")).version).toBe(releases.find((x: any) => x.version === "0.4.13").version);
});
