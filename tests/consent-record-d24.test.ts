// FALSIFIED BY: c055-consent-not-noted, c055-consent-not-confirmed, c055-consent-any-hash, c055-consent-kept-after-close, c055-consent-unconfirmed-kept, c057-record-made-up
/*
 * CORP_TAMBOLA / console 0.5.5 / WO-09 / 24 Dec 2026. Owner decision D-24, answer A: proof without boxes.
 * Points: REG-S1327 (the server stores the document version, the sha256 of the shown text and a timestamp at sign-in, no extra personal data),
 * REG-S0477 (no tick box or "tick the box" anywhere on sign-in). The sign-in sentence decided on 23 Dec stays exactly as it is.
 * On 0.5.4 these tests fail: there is no consent_record table, nothing is recorded, and the server still answers "Please tick the box to continue.".
 */
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeD1 } from "./support/d1-sqlite";
import { handleAuth, emailHashOf, type Env } from "../functions/_lib/auth-core";
import { purgeExpired, DAY_MS } from "../functions/_lib/purge";

const win: any = new Window({ url: "https://console.corporatetambola.com/" });
Object.assign(globalThis, { window: win, document: win.document, location: win.location, Event: win.Event, innerWidth: 1280 });
const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const NOW = Date.UTC(2026, 11, 24, 6, 0, 0);
const ORIGIN = "https://console.test";
// the sentence decided on 23 Dec 2026 (decision 40 of 1 Nov), word for word
const LINE = "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules.";
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

async function setup() {
  const { db, raw } = makeD1();
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
  const mails: Array<{ to: string; text: string }> = [];
  const env: Env = { DB: db, SESSION_PEPPER: "pepper-for-tests", CONSOLE_SIGNING_KEY: btoa(String.fromCharCode(...pkcs8)), CONSOLE_ORIGIN: ORIGIN, GAME_ORIGINS: "{}", MAILER: async (to, _s, text) => { mails.push({ to, text }); } };
  const call = async (path: string, body: unknown, now: number, cookie?: string) => {
    const headers: Record<string, string> = { "content-type": "application/json", origin: ORIGIN, "x-console": "1", "cf-connecting-ip": "1.2.3.4" };
    if (cookie) headers.cookie = cookie;
    const r = await handleAuth(new Request(ORIGIN + path, { method: "POST", headers, body: JSON.stringify(body) }), env, now);
    return { status: r.status, json: (await r.json().catch(() => null)) as any, headers: r.headers };
  };
  const codeOf = () => /code is (\d{6})/.exec(mails[mails.length - 1].text)![1];
  const linkOf = () => /t=([0-9a-f]{48})/.exec(mails[mails.length - 1].text)![1];
  const rows = () => {
    try {
      return raw.query("SELECT * FROM consent_record ORDER BY email_hash").all() as any[];
    } catch {
      return [];
    }
  };
  return { env, raw, call, codeOf, linkOf, rows };
}

test("REG-S1327: a sign-in by code stores the version of the sentence shown, the sha256 of its exact text and the times; nothing else", async () => {
  const s = await setup();
  const email = "demo31@demo-test.invalid";
  const shown = { v: "signin-2026-11-01", sha256: await sha(LINE) };
  expect((await s.call("/auth/request", { email, consent: true, shown }, NOW)).status).toBe(200);
  const asked = s.rows();
  expect(asked.length).toBe(1);
  expect(asked[0]).toEqual({ email_hash: await emailHashOf(email), kind: "signin", doc_version: "signin-2026-11-01", text_sha256: await sha(LINE), shown_ms: NOW, first_ms: null, last_ms: null });
  const v = await s.call("/auth/verify", { email, code: s.codeOf() }, NOW + 60_000);
  expect(v.status).toBe(200);
  const done = s.rows();
  expect(done.length).toBe(1);
  expect([done[0].shown_ms, done[0].first_ms, done[0].last_ms]).toEqual([NOW, NOW + 60_000, NOW + 60_000]);
  // no extra personal data: exactly these columns, and the e-mail itself is nowhere in the record
  const cols = (s.raw.query("PRAGMA table_info(consent_record)").all() as any[]).map((c) => c.name);
  expect(cols).toEqual(["email_hash", "kind", "doc_version", "text_sha256", "shown_ms", "first_ms", "last_ms"]);
  expect(JSON.stringify(done)).not.toContain("demo31");
  expect(JSON.stringify(done)).not.toContain("1.2.3.4");
});

test("REG-S1327: a sign-in by the one-tap link is recorded the same way; a second sign-in keeps the first time and moves the latest", async () => {
  const s = await setup();
  const email = "demo32@demo-test.invalid";
  await s.call("/auth/request", { email, consent: true, shown: { v: "signin-2026-11-01", sha256: await sha(LINE) } }, NOW);
  expect((await s.call("/auth/link", { t: s.linkOf() }, NOW + 1000)).status).toBe(200);
  await s.call("/auth/request", { email, consent: true, shown: { v: "signin-2026-11-01" } }, NOW + DAY_MS);
  expect((await s.call("/auth/verify", { email, code: s.codeOf() }, NOW + DAY_MS + 5000)).status).toBe(200);
  const r = s.rows();
  expect(r.length).toBe(1);
  expect([r[0].doc_version, r[0].text_sha256, r[0].first_ms, r[0].last_ms]).toEqual(["signin-2026-11-01", await sha(LINE), NOW + 1000, NOW + DAY_MS + 5000]);
});

test("REG-S1327: a page that names a text the server does not know (another version, or a hash of other words) is refused and nothing is stored", async () => {
  const s = await setup();
  const email = "demo33@demo-test.invalid";
  for (const shown of [{ v: "signin-1999-01-01", sha256: await sha(LINE) }, { v: "signin-2026-11-01", sha256: await sha(LINE + " ") }, "signin-2026-11-01", 7]) {
    const r = await s.call("/auth/request", { email, consent: true, shown }, NOW);
    expect([JSON.stringify(shown), r.status, r.json.error]).toEqual([JSON.stringify(shown), 400, "consent"]);
  }
  expect(s.rows()).toEqual([]);
});

test("REG-S1327: a sign-in request that names no shown text signs in as before but writes no record", async () => {
  const s = await setup();
  const email = "demo39@demo-test.invalid";
  expect((await s.call("/auth/request", { email, consent: true }, NOW)).status).toBe(200);
  expect((await s.call("/auth/verify", { email, code: s.codeOf() }, NOW + 1000)).status).toBe(200);
  expect(s.rows()).toEqual([]);
});

test("REG-S0477: the refusal of a request without consent no longer asks to tick a box", async () => {
  const s = await setup();
  const r = await s.call("/auth/request", { email: "demo34@demo-test.invalid" }, NOW);
  expect([r.status, r.json.error]).toEqual([400, "consent"]);
  expect(r.json.message).not.toMatch(/tick|box|agree|accept/i);
  expect(read("functions/_lib/auth-core.ts")).not.toMatch(/tick the box/i);
});

test("REG-S1327: a showing never followed by a sign-in is gone after a day; a confirmed record goes with the e-mail (365-day rule and Close my account)", async () => {
  const s = await setup();
  const shown = { v: "signin-2026-11-01", sha256: await sha(LINE) };
  await s.call("/auth/request", { email: "demo35@demo-test.invalid", consent: true, shown }, NOW);
  await s.call("/auth/request", { email: "demo36@demo-test.invalid", consent: true, shown }, NOW);
  expect((await s.call("/auth/verify", { email: "demo36@demo-test.invalid", code: s.codeOf() }, NOW + 1000)).status).toBe(200);
  await purgeExpired(s.env, NOW + DAY_MS + 1, (async () => new Response("{}")) as any);
  expect(s.rows().map((r) => r.email_hash)).toEqual([await emailHashOf("demo36@demo-test.invalid")]);
  await purgeExpired(s.env, NOW + 367 * DAY_MS, (async () => new Response("{}")) as any);
  expect(s.rows()).toEqual([]);
  // Close my account
  await s.call("/auth/request", { email: "demo37@demo-test.invalid", consent: true, shown }, NOW);
  const v = await s.call("/auth/verify", { email: "demo37@demo-test.invalid", code: s.codeOf() }, NOW + 1000);
  const cookie = /(cbsess=[0-9a-f]{64})/.exec(v.headers.get("set-cookie") || "")![1];
  expect(s.rows().length).toBe(1);
  expect((await s.call("/auth/close", {}, NOW + 2000, cookie)).status).toBe(200);
  expect(s.rows()).toEqual([]);
});

test("REG-S1327: the repo migration makes the same table the code makes on first use, with the e-mail hash as the only key to a person", () => {
  const sql = read("migrations/0006_consent_record.sql");
  expect(sql).toContain("CREATE TABLE IF NOT EXISTS consent_record (");
  for (const c of ["email_hash TEXT NOT NULL", "kind TEXT NOT NULL", "doc_version TEXT NOT NULL", "text_sha256 TEXT NOT NULL", "shown_ms INTEGER NOT NULL", "first_ms INTEGER", "last_ms INTEGER", "PRIMARY KEY (email_hash, kind, doc_version, text_sha256)"]) expect([c, sql.includes(c)]).toEqual([c, true]);
  expect(sql).not.toMatch(/\b(ip|user_agent|device|name|email_sealed|phone)\b\s+(TEXT|INTEGER)/i);
});

test("REG-S1327 and REG-S0477: the sign-in screen keeps the 23 Dec sentence exactly, has no box or Accept, and Get your code sends the version and the sha256 of the sentence it shows, which is the text the server knows", async () => {
  const { renderSignIn, SIGNIN_LINE_VERSION } = await import("../public/screens/signin.js");
  const { SIGNIN_TEXTS, SIGNIN_CURRENT } = await import("../functions/_lib/consent-record");
  const calls: any[] = [];
  const o: any = document.createElement("div");
  document.body.replaceChildren(o);
  renderSignIn(o, { api: { auth: { request: async (...a: any[]) => { calls.push(a); return { ok: true, json: {} }; }, verify: async () => ({ ok: false, json: {} }) } }, onSignedIn: async () => {}, resendAfterMs: 0, termsUrl: "https://home.test/terms" });
  const line = o.querySelector("#si-terms").textContent;
  expect(line).toBe(LINE);
  expect(o.querySelectorAll('input[type="checkbox"]').length).toBe(0);
  expect([...o.querySelectorAll("button")].some((b: any) => /accept|agree/i.test(b.textContent))).toBe(false);
  expect(SIGNIN_LINE_VERSION).toBe(SIGNIN_CURRENT);
  expect(SIGNIN_TEXTS[SIGNIN_CURRENT]).toBe(line);
  o.querySelector("#si-email").value = "demo38@demo-test.invalid";
  // the screen makes the hash once when it is drawn; a person needs far longer than this to type an address
  await wait(30);
  o.querySelector("form").dispatchEvent(new win.Event("submit", { cancelable: true }));
  await wait(60);
  expect(calls.length).toBe(1);
  expect(calls[0]).toEqual(["demo38@demo-test.invalid", true, { v: "signin-2026-11-01", sha256: await sha(LINE) }]);
  expect(read("public/core/api.js")).toContain('request: (email, consent, shown) => own("/auth/request", { email, consent, shown }),');
});
