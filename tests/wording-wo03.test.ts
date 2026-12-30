// FALSIFIED BY: wo03-refund-old-billing, wo03-refund-old-server, wo03-refund-old-banner, wo03-retention-deleted, wo03-retention-account, wo03-cups-gone, wo03-most-chosen-moved, wo03-see-all-renamed, wo03-select-always
// Console 0.5.1 (23 Dec 2026, work order WO-03; NOT deployed). Project CMPL-style header: project corporate-console, version 0.5.1, change id = the pull request number, date 2026-12-23.
// Purpose: pin, word for word, the console wording the owner fixed on 23 Dec 2026 (decision pack answers A):
//   D-06 the one refund sentence; D-15 the retention words ("auto-deleted" for what the timer does); D-05 only "Free up to 10 people";
//   D-07 three cups of 100, 250 and 500 people with 250 marked "Most chosen" and the other sizes behind "See all sizes", no GST line, no money-back line.
// Same style as tests/wording-g.test.ts: every check reads the real source or a real build, so putting an old wording back makes one of them fail.
// The Devanagari mark keeps its own test (tests/mark139.test.ts), untouched here.
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync, readdirSync, statSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "../build.mjs";

const win: any = new Window({ url: "https://console.corporatetambola.com/" });
Object.assign(globalThis, { window: win, document: win.document, Event: win.Event, innerWidth: 1280 });

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const releases = JSON.parse(read("releases.json"));
const out = mkdtempSync(join(tmpdir(), "wordwo03-"));
build({ env: "live", out, version: releases.find((x: any) => x.version === "0.4.18").version, commit: "0123456789ab", releasedAt: releases.find((x: any) => x.version === "0.4.18").releasedAt });
const built = (p: string) => readFileSync(join(out, p), "utf8");
/** what a person can read: a script without its comments (a code comment is for developers) */
const noComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
const said = (p: string) => (p.endsWith(".js") ? noComments(built(p)) : built(p));
const files = (d: string, base = d): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p, base) : [p.slice(base.length + 1).split("\\").join("/")]; });
/** every built text file a person can read, except the generated config numbers and the vendored view pages (the same list as wording-g) */
const readable = files(out).filter((f) => /\.(html|js|css|txt|xml|json|webmanifest)$/.test(f) && f !== "core/games.config.js" && !f.startsWith("view-") && !f.startsWith("owner-funnel/"));
/** the shared setup screens every game vendors (packages/game-pack), without comments */
const pack = noComments(read("packages/game-pack/zc-flow.js"));

// THE fixed sentences (owner answers of 23 Dec 2026), word for word
const REFUND = "If a paid game is cancelled before its start, the payment comes back as Moneypenny Credits in the same currency, valid for at least 365 days from the day of cancellation; a wrong or double charge is refunded in full.";
const RETENTION = "No personal details needed. Participant details are auto-deleted within 24 hours of the game. Winners and the result record are kept 365 days. Billing records are kept as the law requires.";

test("D-06 the one refund sentence: Billing, the server's cancel-credit words, the cancelled banner of the console and of the shared game screens", async () => {
  const { NO_REFUND } = await import("../public/screens/billing.js");
  const { CANCEL_CREDIT_WORDS } = await import("../functions/_lib/cancel-credit.ts");
  const { bannerFor } = await import("../public/core/status.js");
  expect(NO_REFUND).toBe(REFUND);
  expect(CANCEL_CREDIT_WORDS).toBe(REFUND);
  expect(bannerFor("cancelled", { role: "organizer" }, "")).toBe("This game was cancelled. " + REFUND);
  expect(pack).toContain('cancelled: "This game was cancelled. ' + REFUND + ' You can make a copy of it any time.",');
  // the older sentences are gone from everything a person reads
  for (const f of readable.filter((x) => x !== "version.json")) { // version.json is the list of past release notes (history): the 0.4.7 note quotes the sentence of its day
    const t = said(f);
    expect([f, /your payment comes back as Moneypenny Credits|cancelled or unused amount stays|Unused credits end at the end|within 365 days of payment|no refund is given|No refunds|money back/i.test(t)]).toEqual([f, false]);
  }
  expect(/your payment comes back as Moneypenny Credits|cancelled or unused amount stays|money back/i.test(pack)).toBe(false);
});

test("D-15 retention: what the timer does is 'auto-deleted', on every page, the copy file, the Account table, the e-mail and the shared game screens; never 'erased'", async () => {
  expect(read("functions/_lib/retention.ts")).toContain("export const COPY_LINE = " + JSON.stringify(RETENTION) + ";");
  expect(read("seo.mjs")).toContain("export const PRIVACY_LINE = " + JSON.stringify(RETENTION) + ";");
  for (const f of ["index.html", "pay-link.html", "games/index.html", "llms.txt"]) expect([f, built(f).replace(/&#39;/g, "'").includes(RETENTION)]).toEqual([f, true]);
  expect(JSON.parse(built("copy/en.json")).privacy.phrases[0]).toBe("Participant details are auto-deleted within 24 hours of the game");
  const acct = read("public/screens/account.js");
  expect(acct).toContain('["Participant details in a game", "Auto-deleted within 24 hours of the game."]');
  expect(acct).toContain('["Your sign-in e-mail (console)", "Until 365 days after you last signed in or took part in a game, then auto-deleted."]');
  const { bannerFor } = await import("../public/core/status.js");
  expect(bannerFor("deleted", { role: "organizer" }, "")).toBe("The details of this game's participants have been auto-deleted. The Game ID, the winners and the result record stay for 365 days, and billing records stay as the law requires.");
  expect(pack).toContain('deleted: "The details of this game\'s participants have been auto-deleted.');
  expect(read("functions/_lib/report-core.ts")).toContain("Participant details are auto-deleted within 24 hours of the game.");
  // no timer sentence says plain "deleted within 24 hours" any more ("erase" words are guarded by tests/customer-text-guard.test.ts)
  for (const f of readable.filter((x) => x !== "version.json")) { // past release notes (history) quote the words of their day
    const t = said(f);
    expect([f, /(?<!auto-)deleted within 24 hours|participants have been deleted/i.test(t)]).toEqual([f, false]);
  }
  expect(/(?<!auto-)deleted within 24 hours|participants have been deleted/i.test(pack)).toBe(false);
});

test("D-05 the free offer: only 'Free up to 10 people'; no 'free demo' size label, no 'Rs 0 - no payment needed', no 'try it first with up to 20 people' on /games/", async () => {
  expect(read("public/screens/create.js")).toContain('export const FREE_LINE = "Free up to 10 people";');
  const chooser = built("games/index.html");
  const cards = chooser.split("<article").slice(1).filter((c) => c.includes("Create a game"));
  expect(cards.length).toBe(3);
  for (const c of cards) expect(c).toContain("<li>Free up to 10 people</li>");
  expect(chooser).not.toMatch(/try it first|up to 20 people/i);
  for (const f of readable) {
    const t = said(f);
    expect([f, /free demo|no payment needed|Rs\.? ?0\b|try it first|up to 20 people/i.test(t)]).toEqual([f, false]);
  }
  expect(/free demo|no payment needed|Rs\.? ?0\b|try it first|up to 20 people/i.test(pack)).toBe(false);
  // the game's capability stays 10 (freeDemoCap), and the price line says it in the one wording
  const { priceLine } = await import("../public/core/prices.js");
  expect(priceLine({ sizes: [{ pack: 100, inrMinor: 239900, usdMinor: 3400, free: false }], freeDemoCap: 10 })).toBe("From ₹2,399 for up to 100 people, one game. Free up to 10 people.");
});

/** the shared setup screens in a page of their own (as tests/flow-pack.test.ts loads them) */
function flowPage() {
  const w: any = new Window({ url: "http://localhost/zc.html?flow=new" });
  w.document.body.innerHTML = '<main id="app"></main>';
  new Function("window", "document", "location", "fetch", read("packages/game-pack/zc-flow.js"))(w, w.document, w.location, async () => ({ ok: true, json: async () => ({}) }));
  return w;
}
// the 3 December table ladder as a game's manifest sends it (sizes and rupees come from the game; none is held in the pack)
const LADDER = [[100, 2399], [250, 3499], [500, 4699], [1000, 5899], [2000, 7099], [5000, 11799], [10000, 29499]].map(([upTo, inr]) => ({ upTo, inr }));

test("D-07 the size step: three cups of 100, 250 and 500 people, 250 marked 'Most chosen', every other size behind 'See all sizes', no GST and no money-back line", () => {
  const w = flowPage(), F = w.ZFLOW;
  F.state.packs = LADDER;
  const box = w.document.createElement("div"); F.registry[2](box);
  const cups = [...box.querySelectorAll("#zf-cups [data-cup]")];
  expect(cups.map((b: any) => b.getAttribute("data-cup"))).toEqual(["100", "250", "500"]);
  expect(cups.map((b: any) => b.querySelector("b").textContent)).toEqual(["Up to 100 participants · ₹2,399", "Up to 250 participants · ₹3,499", "Up to 500 participants · ₹4,699"]);
  expect(cups.map((b: any) => (b.querySelector(".zf-tag") ? b.querySelector(".zf-tag").textContent : ""))).toEqual(["", "Most chosen", ""]);
  expect(cups.map((b: any) => b.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]); // the smallest size is still chosen for you
  expect(box.querySelector("#zf-size")).toBe(null); // the other sizes wait behind the button
  const all = box.querySelector("#zf-allsizes");
  expect(all.textContent).toBe("See all sizes");
  expect(box.textContent).not.toMatch(/See more sizes|GST|money back|refund/i);
  all.click();
  expect(F.who.allSizes).toBe(true);
  const box2 = w.document.createElement("div"); F.registry[2](box2);
  expect([...box2.querySelectorAll("#zf-size option")].map((o: any) => o.value)).toEqual(LADDER.map((k) => String(k.upTo)));
  expect(box2.querySelector("#zf-allsizes")).toBe(null);
  expect(box2.querySelectorAll("#zf-cups [data-cup]").length).toBe(3); // the cups stay on top
  // a size picked from the full list that is not a cup keeps the full list open
  const w3 = flowPage(), F3 = w3.ZFLOW; F3.state.packs = LADDER; F3.who.upTo = 1000;
  const box3 = w3.document.createElement("div"); F3.registry[2](box3);
  expect(box3.querySelector("#zf-size option[selected]").getAttribute("value")).toBe("1000");
  expect(/See more sizes/.test(pack)).toBe(false);
});

test("V1: 0.5.1 is the newest release, unstamped (not deployed), above 0.5.0; package.json, CHANGELOG and KNOWLEDGE agree and name the point ids", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  expect(rel[11].version).toBe("0.5.6");
  expect(rel[11].releasedAt).toBeNull();
  expect(rel[12].version).toBe("0.5.5");
  expect(rel[12].releasedAt).toBeNull();
  expect(rel[13].version).toBe("0.5.4");
  expect(rel[13].releasedAt).toBeNull();
  // 0.5.3 (WO-07, 23 Dec 2026) sits above it too
  expect(rel[14].version).toBe("0.5.3");
  // 0.5.2 (WO-08, 23 Dec 2026) sits above it: the usual shift
  expect(rel[15].version).toBe("0.5.2");
  expect(rel[16].version).toBe("0.5.1");
  expect(rel[16].releasedAt).toBeNull();
  expect(rel[17].version).toBe("0.5.0");
  expect(rel[16].userNote).toMatch(/\byou\b/i);
  expect(/\b(we|our|us|I|my)\b/.test(rel[16].userNote)).toBe(false);
  // WO-08c 0.5.6 is the newest
  expect(JSON.parse(read("package.json")).version).toBe("0.5.18");
  const c = read("CHANGELOG.md"), k = read("docs/KNOWLEDGE.md");
  expect(c.indexOf("## 0.5.1 - 23 Dec 2026")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.5.1 ")).toBeLessThan(c.indexOf("## 0.5.0 "));
  expect(k).toContain("## 0.5.1 (23 Dec 2026");
  expect(k.indexOf("## 0.5.1 ")).toBeLessThan(k.indexOf("## 0.5.0 "));
  for (const id of ["REG-S0499", "REG-S1740", "P1-REFUND-8", "P1-REFUND-ONE", "REG-S0442", "REG-S0532"]) { expect([id, c.includes(id)]).toEqual([id, true]); expect([id, k.includes(id)]).toEqual([id, true]); }
});
