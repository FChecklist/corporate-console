// FALSIFIED BY: wording-g-name-old, wording-g-free-line-old, wording-g-100000-back, wording-g-agree-box-back, wording-g-no-refunds-back, wording-g-bar-coming-soon, wording-g-bar-old-sites, wording-g-rs-back, wording-g-we-our-back
// Console 0.4.4 (owner orders of 2 Dec 2026, items G-2 to G-10): one name for the first game, one wording for the free offer, no "100,000 people",
// a sign-in screen with no agree box, a kind billing sentence, a Games bar that opens this console and says Lucky Draw is live, the rupee sign, no first-person words.
// Every check reads the real source or the real built site, so putting an old wording back makes one of them fail.
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";
import { factLines } from "../public/core/features.js";

const win: any = new Window({ url: "https://console.corporatetambola.com/" });
Object.assign(globalThis, { window: win, document: win.document, Event: win.Event, innerWidth: 1280 });

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const cfg = JSON.parse(read("config/games.json"));
const releases = JSON.parse(read("releases.json"));
const out = mkdtempSync(join(tmpdir(), "wordg-"));
build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.18").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.18").releasedAt });
const built = (p: string) => readFileSync(join(out, p), "utf8");
/** what a person or a search engine can read: a script file without its comments (a code comment is for developers) */
const said = (p: string) => { const t = built(p); return p.endsWith(".js") ? t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "") : t; };
const files = (d: string, base = d): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p, base) : [p.slice(base.length + 1).split("\\").join("/")]; });
/** every built text file a person or a search engine can read, except the generated config (numbers for the screens) and the vendored view pages */
const readable = files(out).filter((f) => /\.(html|js|css|txt|xml|json|webmanifest)$/.test(f) && f !== "core/games.config.js" && !f.startsWith("view-") && !f.startsWith("owner-funnel/"));
const chooser = built("games/index.html");
const bar = built("gamesbar.js");
const barEntries = bar.split("\n").filter((l) => /^\s*\{ id: "/.test(l)).map((l) => l.trim());

test("G-2 the first game is called Corporate Housie (Tambola) in the config, the games config, the chooser, the bar and the payment names", async () => {
  expect(cfg.games.find((g: any) => g.id === "tambola").name).toBe("Corporate Housie (Tambola)");
  expect(built("core/games.config.js")).toContain('"name": "Corporate Housie (Tambola)"');
  expect(chooser).toContain("Corporate Housie (Tambola)");
  expect(chooser).toContain("Open Housie (Tambola)");
  expect(barEntries.find((l) => l.includes('id: "tambola"'))).toContain('name: "Corporate Housie (Tambola)"');
  expect(read("functions/_lib/pay-core.ts")).toContain('tambola: "Corporate Housie (Tambola)"');
  for (const f of readable) expect([f, /Corporate Tambola\b/.test(said(f))]).toEqual([f, false]);
});

test("G-3 the free offer has one wording, Free up to 10 people, on the cards, the Create buttons and the sign-in free screens", async () => {
  const cards = chooser.split("<article").slice(1).filter((c) => c.includes("Create a game"));
  expect(cards.length).toBe(3);
  for (const c of cards) expect(c).toContain("<li>Free up to 10 people</li>");
  for (const f of readable) expect([f, /Try it first|Try a free game|free demo game/i.test(said(f))]).toEqual([f, false]);
  expect(read("public/screens/create.js")).toContain('export const FREE_LINE = "Free up to 10 people";');
  // the Create tile's fact lines no longer carry an older wording of the same offer
  expect(factLines({ rehearsalMax: 20, goldenButton: "claim", features: [] }).join(" ")).not.toMatch(/Try it first|up to 20/i);
});

test("G-4 nothing a person reads says 100,000 people or any other 'Up to N people' boast (the games config keeps its numbers: the vendored core checks them)", async () => {
  for (const f of readable) expect([f, /100,000|100000/.test(said(f))]).toEqual([f, false]);
  expect(factLines({ caps: { auto: 100000, manual: 1000 }, rehearsalMax: 20 }).join(" ")).not.toMatch(/Up to|100,000/);
  expect(chooser).not.toMatch(/Up to [\d,]+ people/);
});

test("G-5 sign-in: no agree box, a plain button, one link line to the Terms, and a good e-mail goes straight to the code step", async () => {
  const { renderSignIn } = await import("../public/screens/signin.js");
  const calls: any[] = [];
  const o: any = document.createElement("div"); document.body.replaceChildren(o);
  renderSignIn(o, { api: { auth: { request: async (...a: any[]) => { calls.push(a); return { ok: true, json: {} }; }, verify: async () => ({ ok: false, json: {} }) } }, onSignedIn: async () => {}, resendAfterMs: 0, termsUrl: "https://home.test/terms" });
  expect(o.querySelectorAll('input[type="checkbox"]').length).toBe(0);
  expect(o.querySelector("#si-consent")).toBe(null);
  expect(o.textContent).not.toMatch(/tick|\bI agree\b|accept/i); // no box, no "I agree", no Accept (owner rule 23 Nov); the notice line below says "you agree" (decision 40)
  // 0.4.19 (REG-S1326, decision 40 of 1 Nov): the one tiny line BELOW the action button is the approved sentence, word for word
  const line = o.querySelector("#si-terms");
  expect(line.textContent).toBe("By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules.");
  expect(o.querySelector("button[type=submit]").compareDocumentPosition(line) & 4).toBeTruthy(); // the line comes after (below) the Get your code button
  const links = [...o.querySelectorAll("#si-terms a")].map((a: any) => [a.textContent, a.getAttribute("href")]);
  expect(links).toEqual([["Terms and Conditions", "https://home.test/terms"], ["Privacy and Data", "https://home.test/terms#privacy"], ["Game rules", "https://home.test/terms#game-rules"]]);
  expect(o.querySelector("button[type=submit]").textContent).toBe("Get your code");
  const [form] = o.querySelectorAll("form");
  o.querySelector("#si-email").value = "demo9@demo-test.invalid";
  form.dispatchEvent(new win.Event("submit", { cancelable: true }));
  await new Promise((r) => setTimeout(r, 30));
  expect(calls.length).toBe(1);
  expect(calls[0][0]).toBe("demo9@demo-test.invalid");
  expect(o.querySelector("#si-sent").textContent).toContain("is on its way to demo9@demo-test.invalid");
  expect(read("public/core/boot.js")).toContain('export const TERMS_URL = "https://home.corporatetambola.com/terms";');
});

test("G-5 billing: the 'No refunds' line is gone; it says kindly that the unused amount stays as credit for 365 days; the cookie line says deleted, not erased", async () => {
  const { NO_REFUND } = await import("../public/screens/billing.js");
  expect(NO_REFUND).toBe("A cancelled or unused amount stays with the game as credit for 365 days; a wrong or double charge is refunded in full."); // the one refund sentence (owner decision D-06, 23 Dec 2026; it replaced the sentence of 5 Dec 2026, which had replaced the G-5 line)
  expect(NO_REFUND).not.toMatch(/no refund/i);
  const { WORDS } = await import("../public/core/consent.js");
  expect(WORDS.saved("needed")).toContain("deleted from this device");
  for (const f of readable) expect([f, /No refunds/.test(said(f))]).toEqual([f, false]);
  expect(said("core/consent.js")).not.toMatch(/erased/);
});

test("G-6 the Games bar of the built console: Housie (Tambola), Bingo and Lucky Draw only, each opens its Create screen in this console, nobody is 'coming soon'", async () => {
  expect(barEntries.length).toBe(3);
  expect(barEntries[0]).toBe('{ id: "tambola", name: "Corporate Housie (Tambola)", url: "https://console.corporatetambola.com/#/create/tambola", badge: "cgb-tambola" },');
  expect(barEntries[1]).toBe('{ id: "bingo", name: "Corporate Bingo", url: "https://console.corporatetambola.com/#/create/bingo", badge: "cgb-bingo" },');
  expect(barEntries[2]).toBe('{ id: "draw", name: "Corporate Lucky Draw", url: "https://console.corporatetambola.com/#/create/luckydraw", badge: "cgb-draw" }');
  expect(bar).not.toMatch(/Coming soon|ask for it|\/contact/);
  for (const old of ["housie.corporatetambola.com", "bingo.corporatetambola.com", "tictactoe.", "snakes.", "luck.corporatetambola.com"]) expect([old, bar.includes(old)]).toEqual([old, false]);
  expect(bar).not.toMatch(/Tic Tac Toe|Snakes and Ladders|Luck by Chance/); // the hidden games are not in the bar at all
  // the shared source stays byte for byte as it is (its own test pins it); only this site's built copy changes
  expect(read("public/gamesbar.js")).toContain('note: "Coming soon, ask for it"');
});

test("G-8/G-10 the rupee sign and no first-person words: ₹ not Rs in prices and billing, no we/our/us in what a person reads, no festive banner, no old 8-pack price text", async () => {
  const { priceLine } = await import("../public/core/prices.js");
  const { money } = await import("../public/screens/billing.js");
  expect(priceLine({ sizes: [{ pack: 100, inrMinor: 287200, usdMinor: null, free: false }], freeDemoCap: 10 })).toBe("From ₹2,872 for up to 100 people, one game. Free up to 10 people.");
  expect(money(487200, "INR")).toBe("₹4,872");
  for (const f of readable) {
    const t = said(f);
    expect([f, /\bRs\.? ?\d/.test(t)]).toEqual([f, false]);
    expect([f, /festive|50% off|8-pack|eight-pack|Rs 2,399/i.test(t)]).toEqual([f, false]);
  }
  expect(read("public/pay-link.html")).not.toMatch(/\bOur games\b/);
  expect(read("public/pay-link.html")).toContain("These games are designed to follow");
});
