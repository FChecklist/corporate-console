// Minor points of the 21 Dec review and the Help chat loader (console 0.5.14).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { makeD1 } from "./support/d1-sqlite";
import { handleStats, resetStatsEnsured } from "../functions/_lib/stats-core";
import { handleReport, resetEnsured } from "../functions/_lib/report-core";
import { purgeExpired, DAY_MS } from "../functions/_lib/purge";
import { money } from "../public/screens/billing.js";
import { mountChat, dropChat, CHAT_SRC, CHAT_HOST } from "../public/core/chat.js";
import { FLAGS } from "../public/core/flags.js";
import { headersFile } from "../build.mjs";
import { Window } from "happy-dom";

const NOW = Date.UTC(2026, 11, 28, 6, 0, 0), ORIGIN = "https://console.test";

test("funnel intake: a page's address is required and a no-tracking visitor is not counted", async () => {
  resetStatsEnsured();
  const { db, raw } = makeD1();
  const env = { DB: db, CONSOLE_ORIGIN: ORIGIN, GAME_ORIGINS: "{}" } as any;
  const send = (headers: Record<string, string>) => handleStats(new Request(ORIGIN + "/stats/e", { method: "POST", headers, body: JSON.stringify({ event: "viewed", at: NOW, visit: "abcdef123", game: "tambola" }) }), env, NOW);
  // the table is made by the first counted report, so no table means nothing was counted
  const rows = () => (raw.query("SELECT 1 FROM sqlite_master WHERE name='funnel_hit'").get() ? (raw.query("SELECT COUNT(*) c FROM funnel_hit").get() as any).c : 0);
  expect((await send({})).status).toBe(403);
  expect((await send({ origin: ORIGIN, "sec-gpc": "1" })).status).toBe(202);
  expect((await send({ origin: ORIGIN, dnt: "1" })).status).toBe(202);
  expect(rows()).toBe(0);
  expect((await send({ origin: ORIGIN })).status).toBe(202);
  expect(rows()).toBe(1);
});

test("the same signed report sent twice is mailed once", async () => {
  resetEnsured();
  const { db } = makeD1(["migrations/0001_console.sql", "migrations/0002_report_hold.sql"]);
  const env = { DB: db, SESSION_PEPPER: "p", CONSOLE_ORIGIN: ORIGIN, GAME_ORIGINS: "{}", RESEND_API_KEY: "test-key-not-real", REPORT_SECRETS: JSON.stringify({ tambola: "s" }) } as any;
  const report = { v: 1, game: { id: "tambola", name: "Corporate Tambola" }, gameId: "G1", organizers: [{ email: "org@" + "example.org" }], hosts: [], startMs: NOW - 3600_000, endMs: NOW, gameOverMs: NOW, winners: [], stats: { joined: 1 }, log: [] };
  const body = JSON.stringify(report);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("s"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  let mails = 0;
  const saved = globalThis.fetch;
  (globalThis as any).fetch = async () => { mails++; return new Response(JSON.stringify({ id: "em" + mails }), { status: 200 }); };
  try {
    const submit = () => handleReport(new Request(ORIGIN + "/report/submit", { method: "POST", body, headers: { "x-report-sig": sig } }), env, NOW + 60_000);
    expect(((await (await submit()).json()) as any).sent).toBe(1);
    expect(((await (await submit()).json()) as any).duplicate).toBe(true);
    expect(mails).toBe(1);
  } finally { (globalThis as any).fetch = saved; }
});

test("clean-up: maxCalls bounds the calls to the games in one run", async () => {
  const { db, raw } = makeD1();
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pk = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey))));
  const env = { DB: db, SESSION_PEPPER: "p", CONSOLE_SIGNING_KEY: pk, GAME_ORIGINS: JSON.stringify({ a: "https://a.test", b: "https://b.test" }) } as any;
  for (let i = 0; i < 5; i++) raw.query("INSERT INTO console_email(email_hash,email_sealed,created_ms,last_seen_ms) VALUES(?,?,?,?)").run(String(i).repeat(64), "x", NOW, NOW);
  let calls = 0;
  const out = await purgeExpired(env, NOW + 400 * DAY_MS, (async () => { calls++; return new Response("{}"); }) as any, { maxCalls: 5 });
  expect([out.emails, calls]).toEqual([2, 4]);
});

test("Billing money: US grouping for dollars, Indian for rupees, cents only when there are any", () => {
  expect(money(12345600, "USD")).toBe("US$ 123,456");
  expect(money(150, "USD")).toBe("US$ 1.50");
  expect(money(12345600, "INR")).toBe("\u20b91,23,456");
});

test("Help chat: switched on; only a signed-in page loads it and the policy names its address", () => {
  expect(FLAGS.helpChat).toBe(true);
  const win: any = new Window({ url: ORIGIN + "/" });
  expect(mountChat({ signedIn: () => true, on: false, doc: win.document, win })).toBe(false);
  expect(mountChat({ signedIn: () => false, on: true, doc: win.document, win })).toBe(false);
  expect(win.document.querySelectorAll("script").length).toBe(0);
  let signedIn = true;
  expect(mountChat({ signedIn: () => signedIn, on: true, doc: win.document, win })).toBe(true);
  expect(mountChat({ signedIn: () => signedIn, on: true, doc: win.document, win })).toBe(false);
  expect(win.document.getElementById("mpc-loader").src).toBe(CHAT_SRC);
  expect(win.MPC_CONFIG.role()).toBe("organizer");
  signedIn = false;
  expect(win.MPC_CONFIG.role()).toBe("");
  // sign-out: a page with the chat is loaded again; one without it is left alone
  let reloads = 0;
  expect(dropChat({ doc: win.document, win: { location: { reload: () => { reloads++; } } } as any })).toBe(true);
  expect(dropChat({ doc: new Window({ url: ORIGIN + "/" }).document as any, win: { location: { reload: () => { reloads++; } } } as any })).toBe(false);
  expect(reloads).toBe(1);
  expect(readFileSync(new URL("../public/core/boot.js", import.meta.url), "utf8")).toContain("dropChat(); //");
  const cfg = JSON.parse(readFileSync(new URL("../config/games.json", import.meta.url), "utf8"));
  expect(headersFile(cfg, "live", false)).not.toContain(CHAT_HOST);
  expect(headersFile(cfg, "live")).toContain(CHAT_HOST);
  expect(headersFile(cfg, "live", true)).toContain("script-src 'self' " + CHAT_HOST);
});
