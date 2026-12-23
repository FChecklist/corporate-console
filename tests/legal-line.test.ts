// FALSIFIED BY: legal-line-seo-old, legal-line-account-old, legal-line-pack-old, legal-line-retention-old
// CONSOLE 0.4.6, item 4 (owner rule, suite rules v1.2, 4 Dec 2026): participant details are deleted within 24 hours of the game; winners and the result record are kept 365 days; billing records as the law requires.
// The console says exactly that, plural and plain, in EVERY place it speaks about participant data: the front page, the payee page, the games page and llms.txt (seo.mjs), the shared game screens, the Account table,
// the privacy strip, the report mail and the retention module that holds the line. One sentence each; none of the older ones ("All participant information", "personal information of participants", "Auto-deleted after the game") is left.
import { test, expect } from "bun:test";
import { readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { COPY_LINE } from "../functions/_lib/retention";
import { PRIVACY_LINE } from "../seo.mjs";
import { bannerFor } from "../public/core/status.js";
import { build } from "../build.mjs";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
export const THREE = "Participant details are auto-deleted within 24 hours of the game. Winners and the result record are kept 365 days. Billing records are kept as the law requires.";
export const LINE = "No personal details needed. " + THREE;
const out = mkdtempSync(join(tmpdir(), "legal-"));
build({ env: "live", out, version: "0.4.6", commit: "0123456789ab", releasedAt: "2026-12-04T00:00:00.000Z" });
const OLD = [/All participant information/i, /personal information of participants/i, /Auto-deleted after the game/i, /Players' personal (data|details)/i, /Invoices and legal records/i, /Only the Game ID and the payment record remain/i];

test("the one line: the retention module, seo.mjs and the shared game screens hold exactly the owner's words", () => {
  expect(COPY_LINE).toBe(LINE);
  expect(PRIVACY_LINE).toBe(LINE);
  const pack = read("packages/game-pack/zc-flow.js");
  expect(pack).toContain(`top: "${LINE}"`);
  expect(pack).toContain(`privacy: "${LINE} These games are designed to follow US privacy laws, the EU GDPR and India's DPDP."`);
  expect(pack.split(THREE).length - 1).toBeGreaterThanOrEqual(4); // top, privacy, the report note and the completed note
});

test("every page of a real build that speaks about participant data says the three things, and none of the older wording is left", () => {
  for (const f of ["index.html", "pay-link.html", "games/index.html", "llms.txt"]) { const t = readFileSync(join(out, f), "utf8").replace(/&#39;/g, "'"); expect([f, t.includes(LINE)]).toEqual([f, true]); }
  const copy = JSON.parse(readFileSync(join(out, "copy/en.json"), "utf8")).privacy;
  expect(copy.phrases[0]).toBe("Participant details are auto-deleted within 24 hours of the game");
  expect(copy.more).toBe("Winners and the result record are kept 365 days. Billing records are kept as the law requires.");
});

test("the Account table and the deleted-game banner say it the same way", () => {
  const acct = read("public/screens/account.js");
  for (const row of ["[\"Your sign-in e-mail (console)\", \"Until 365 days after you last signed in or took part in a game, then auto-deleted.\"]", "[\"Participant details in a game\", \"Auto-deleted within 24 hours of the game.\"]", "[\"Winners and the result record\", \"Kept 365 days.\"]", "[\"Billing records\", \"Kept as the law requires. They are not deleted when you close the account.\"]"]) expect([row, acct.includes(row)]).toEqual([row, true]);
  expect(acct).toContain("billing records: those stay as the law requires");
  const gone = bannerFor("deleted", { role: "organizer" }, "");
  expect(gone).toBe("The details of this game's participants have been auto-deleted. The Game ID, the winners and the result record stay for 365 days, and billing records stay as the law requires.");
});

test("the game report mail says the same three things, and nowhere in the console's own text is an older sentence left", () => {
  expect(read("functions/_lib/report-core.ts")).toContain(THREE + "\\n\\nIf you did not expect");
  for (const f of ["functions/_lib/report-core.ts", "functions/_lib/retention.ts", "seo.mjs", "chooser.mjs", "packages/game-pack/zc-flow.js", "public/index.html", "public/pay-link.html", "public/copy/en.json", "public/screens/account.js", "public/core/status.js"]) for (const re of OLD) expect([f, String(re), re.test(read(f))]).toEqual([f, String(re), false]);
});
