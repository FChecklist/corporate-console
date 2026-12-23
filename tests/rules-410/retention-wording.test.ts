// Owner rules R10 (retention) and R13 (wording guard).
import { fileURLToPath } from "node:url";
import { test, expect } from "bun:test";
import { readFileSync, readdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { RETENTION, COPY_LINE, HOUR_MS, DAY_MS, participantDataDueMs, winnersRecordDueMs } from "../../functions/_lib/retention";
import { build } from "../../build.mjs";

// 4 Dec 2026 (suite rules v1.2, console 0.4.6): the owner's words now say details, 365 days for winners and the result record, and billing records as the law requires
const LINE = "No personal details needed. Participant details are auto-deleted within 24 hours of the game. Winners and the result record are kept 365 days. Billing records are kept as the law requires.";
const root = fileURLToPath(new URL("../../", import.meta.url));

test("R10 all participant data is deleted within 24 hours of game over (promise 24, code 20)", () => {
  expect(RETENTION.participantDataHours).toBe(24);
  expect(RETENTION.participantDataCodeHours).toBe(20);
  expect(participantDataDueMs(0)).toBe(20 * HOUR_MS);
  expect(participantDataDueMs(0)).toBeLessThanOrEqual(24 * HOUR_MS);
});
test("R10 game details and winners audit record kept 365 days then auto-deleted", () => {
  expect(RETENTION.gameDetailsDays).toBe(365);
  expect(RETENTION.winnersRecordDays).toBe(365);
  expect(winnersRecordDueMs(0)).toBe(365 * DAY_MS);
  expect(readFileSync(join(root, "functions/_lib/purge.ts"), "utf8")).toMatch(/365/); // an automatic purge exists
});
test("R10 organizer and host e-mails are kept for invoices", () => { expect(RETENTION.organizerHostEmails).toBe("for invoices"); });
test("R10 tax records are not deleted by the system", () => { expect(RETENTION.taxRecords).toBe("never deleted by the system"); });
test("R10 no saved people list", () => { expect(RETENTION.savedPeopleList).toBe(false); });
// Owner decision 5 Dec 2026 ("How long payment notes are kept: for ever"): a paid game's note and every credits-back row stay for ever; only a never-paid note goes after 90 days.
test("R10 payment notes: a PAID note and every credits-back row are kept for ever; only a never-paid note goes after 90 days", async () => {
  expect(RETENTION.paidPayNotes).toBe("kept for ever");
  expect(RETENTION.unpaidPayNoteDays).toBe(90);
  const { makeD1 } = await import("../support/d1-sqlite");
  const { purgeOld } = await import("../../functions/_lib/pay-core");
  const migs = readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort().map((f) => "migrations/" + f);
  for (const prefix of ["", "con_"]) {
    const { db, raw } = makeD1(migs);
    if (prefix) for (const t of ["pay_order", "pay_refund", "pay_check", "pay_mark"]) raw.exec(`ALTER TABLE ${t} RENAME TO ${prefix}${t}`);
    const now = Date.UTC(2036, 11, 5);
    const note = (ref: string, state: string, ageDays: number) => raw.query(`INSERT INTO ${prefix}pay_order(order_ref,email_hash,email_sealed,game,eid,item,state,created_ms) VALUES(?,?,?,?,?,?,?,?)`).run(ref, "h", "s", "bingo", ref.slice(-7), "250", state, now - ageDays * DAY_MS);
    note("GAME-bingo-PAIDOLD", "told", 3650);       // paid ten years ago
    note("GAME-bingo-PAIDNEW", "told", 1);
    note("GAME-bingo-OPENBCK", "open", 3650);       // never told, but its credits came back
    note("GAME-bingo-OPENOLD", "open", 91);         // a pay step started and left
    note("GAME-bingo-OPENNEW", "open", 89);
    note("GAME-bingo-OPENPAY", "open", 91);         // looks unpaid (never told), but Moneypenny says it IS paid (audit 047-B L3): kept
    raw.query(`INSERT INTO ${prefix}pay_refund(order_ref,email_hash,game,eid,hold_id,state,tries,next_ms,created_ms,returned_ms,credits) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run("GAME-bingo-OPENBCK", "h", "bingo", "OPENBCK", "h1", "returned", 1, 0, now - 3000 * DAY_MS, now - 3000 * DAY_MS, 5000);
    const asked: string[] = [];
    const mnp = { get: async (p: string) => { const eid = new URL("http://x" + p).searchParams.get("order_ref")!; asked.push(eid); return { status: 200, body: eid === "OPENPAY" ? { ok: true, paid: true, status: "paid", hold_id: "h1" } : { ok: true, paid: false, status: "awaiting_payment", hold_id: null } }; }, post: async () => ({ status: 404, body: {} }) };
    expect(await purgeOld({ DB: db, TABLE_PREFIX: prefix } as any, now)).toBe(0); // no Moneypenny to ask: nothing goes
    expect(await purgeOld({ DB: db, TABLE_PREFIX: prefix } as any, now, { mnp } as any, 10)).toBe(1);
    expect([prefix, asked.sort()]).toEqual([prefix, ["OPENOLD", "OPENPAY"]]); // only never-paid-looking notes past 90 days are asked about
    const left = (raw.query(`SELECT order_ref FROM ${prefix}pay_order ORDER BY order_ref`).all() as any[]).map((r) => r.order_ref);
    expect([prefix, left]).toEqual([prefix, ["GAME-bingo-OPENBCK", "GAME-bingo-OPENNEW", "GAME-bingo-OPENPAY", "GAME-bingo-PAIDNEW", "GAME-bingo-PAIDOLD"]]);
    expect([prefix, (raw.query(`SELECT COUNT(*) n FROM ${prefix}pay_refund`).get() as any).n]).toEqual([prefix, 1]);
  }
  for (const f of ["functions/_lib/purge.ts", "apps/cron/src/index.ts", "functions/_lib/cron-core.ts", "functions/_lib/cancel-credit.ts"]) expect([f, /DELETE FROM pay_(order|refund)/.test(readFileSync(join(root, f), "utf8"))]).toEqual([f, false]); // no other purge touches the payment notes
});

test("R13 the on-screen retention line is exactly the owner's words", () => {
  expect(COPY_LINE).toBe(LINE);
  expect(readFileSync(join(root, "packages/game-pack/zc-flow.js"), "utf8")).toContain(`"${LINE}"`);
});
test("R13 the word 'private' never appears in customer text; 'close group' is used", () => {
  const out = mkdtempSync(join(tmpdir(), "dist-"));
  build({ env: "preview", out });
  const bad: string[] = [];
  const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(html|json|js|webmanifest)$/.test(e.name) && /\bprivate\b/i.test(readFileSync(p, "utf8"))) bad.push(p.replace(out, "")); } };
  walk(out);
  expect(bad, "customer-facing built files containing 'private'").toEqual([]);
  expect(readFileSync(join(root, "docs/DRAFT_TERMS_WORDING.md"), "utf8")).not.toMatch(/\bprivate\b/i);
  const en = readFileSync(join(out, "copy/en.json"), "utf8");
  expect(/\bprivate\b/i.test(en)).toBe(false);
});
test("R13 English only: the copy file has one language and its text is ASCII/Latin-1", () => {
  expect(readdirSync(join(root, "public/copy"))).toEqual(["en.json"]);
  expect(/[\u0900-\u097F\u0600-\u06FF\u4e00-\u9fff]/.test(readFileSync(join(root, "public/copy/en.json"), "utf8"))).toBe(false);
});
