// FALSIFIED BY: c055-r41-tick-message-back, c055-r41-usd-on-page
/*
 * CORP_TAMBOLA / console 0.5.5 / WO-09 / 24 Dec 2026. Gate P1-G9, the legal-words test R41 read-through, console part.
 * R41 (replica-tests cases.csv): read the legal and footer words; no address (India only as a place), never the word USD (US$ instead),
 * no money-back wording, the one refund sentence, and (D-24, owner answer A) no agree box: proof without boxes is the server record.
 * Read-through: every page of the built console a person or a search engine can read, the sign-in screen as it renders,
 * and every sentence the sign-in service can answer with. On 0.5.4 it fails: the sign-in service still says "Please tick the box to continue.".
 */
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const win: any = new Window({ url: "https://console.corporatetambola.com/" });
Object.assign(globalThis, { window: win, document: win.document, location: win.location, Event: win.Event, innerWidth: 1280 });
const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));
const released = releases.find((x: any) => x.releasedAt);
const out = mkdtempSync(join(tmpdir(), "r41-"));
build({ env: "live", out, version: released.version, commit: "0123456789ab", releasedAt: released.releasedAt });
const files = (d: string, base = d): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p, base) : [p.slice(base.length + 1).split("\\").join("/")]; });
/** the words of a page: no scripts, no styles, no tags */
const words = (h: string) => h.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const pages = files(out).filter((f) => f.endsWith(".html"));

// the one refund sentence (owner, 28 Dec 2026; supersedes D-06, answer A, 23 Dec 2026)
const REFUND = "If a paid game is cancelled before its start, the payment comes back as Moneypenny Credits in the same currency, valid for at least 365 days from the day of cancellation; a wrong or double charge is refunded in full.";
// the sign-in sentence decided on 23 Dec 2026 (decision 40 of 1 Nov), kept exactly
const LINE = "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules.";
/** R41's word list: each is a problem wherever a person can read it */
const BAD: Array<[RegExp, string]> = [
  [/Ghaziabad|Uttar Pradesh|Noida|Gurgaon|Gurugram|Indirapuram|Sector \d+|\bPIN ?code\b|\bpincode\b/i, "an address or city word (India only as a place)"],
  [/\bUSD\b/, "the word USD (US$ instead)"],
  [/money.?back|refund(ed)? (to|into) your (card|bank|account)/i, "money-back wording"],
  [/tick the box|tick this box|\bI agree\b|\bI accept\b/i, "an agree box (D-24: no box, the server keeps the record)"],
];
const problems = (where: string, text: string) => BAD.filter(([re]) => re.test(text)).map(([re, what]) => `${where}: ${what} (${(text.match(re) || [""])[0]})`);

test("R41: the console has pages to read, and each built page is free of address words, USD, money-back wording and agree boxes", () => {
  expect(pages.length).toBeGreaterThanOrEqual(5);
  const found: string[] = [];
  for (const p of pages) {
    const html = readFileSync(join(out, p), "utf8");
    found.push(...problems(p, words(html)));
    if (/<input[^>]*type=["']?checkbox/i.test(html)) found.push(`${p}: a tick box on the page`);
  }
  expect(found).toEqual([]);
});

test("R41: a built page that talks of refunds says the one refund sentence", () => {
  const off: string[] = [];
  for (const p of pages) {
    const t = words(readFileSync(join(out, p), "utf8"));
    if (/refund/i.test(t) && !t.includes(REFUND)) off.push(p);
  }
  expect(off).toEqual([]);
  expect(read("public/screens/billing.js")).toContain(`export const NO_REFUND = "${REFUND}";`);
});

test("R41 and D-24: the sign-in screen as it renders shows the kept sentence and nothing R41 forbids; there is no tick box", async () => {
  const { renderSignIn } = await import("../public/screens/signin.js");
  const o: any = document.createElement("div");
  document.body.replaceChildren(o);
  renderSignIn(o, { api: { auth: { request: async () => ({ ok: true, json: {} }), verify: async () => ({ ok: false, json: {} }) } }, onSignedIn: async () => {}, resendAfterMs: 0, termsUrl: "https://home.test/terms" });
  expect(o.querySelector("#si-terms").textContent).toBe(LINE);
  expect(problems("sign-in", o.textContent)).toEqual([]);
  expect(o.querySelectorAll('input[type="checkbox"]').length).toBe(0);
});

test("R41 and D-24: every sentence the sign-in service can answer with is free of agree boxes, address words, USD and money-back wording", () => {
  const src = read("functions/_lib/auth-core.ts");
  const said = [...src.matchAll(/fail\(\d{3}, "[a-z_]+", (?:"([^"]+)"|`([^`]+)`)\)/g)].map((m) => m[1] || m[2]);
  expect(said.length).toBeGreaterThanOrEqual(10);
  const found = said.flatMap((s) => problems("auth-core: " + s, s));
  expect(found).toEqual([]);
});
