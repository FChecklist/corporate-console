// CORP_TAMBOLA / console 0.5.2 / WO-08 / 23 Dec 2026. Decision D-23 (owner answer A): role-invitation mail limits and the shared bridge fixes.
// Point ids: REG-S0920, REG-S0967, REG-S1019, REG-S1158. Every test here fails on the bridge of 0.5.1 (commit 4cd3b79) and passes on this one.
// FALSIFIED BY: d23-no-recipient-cap, d23-handoff-null-maker, d23-handoff-ended, d23-pay-flag-ignored, d23-erase-keeps-roles, d23-zero-width-allowed
import { test, expect } from "bun:test";
import { handleConsole, eraseRoles, inviteMailbox, INVITE_LIMITS, BRIDGE_SCHEMA_NUMBER } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx, buildAssertion } from "../packages/bridge/test-kit/kit.mjs";

async function up() {
  const ctx = await makeCtx();
  const h = await makeHost();
  seed(h);
  h.env.CONSOLE_PUBKEYS = "k1:" + ctx.publicB64u;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => (await handleConsole(h.adapter, req, h.env)) ?? new Response("{}", { status: 404 }) });
  h.origin = `http://127.0.0.1:${server.port}`; h.env.PUBLIC_ORIGIN = h.origin;
  const asr = async (spec: any) => (await buildAssertion(ctx, spec, h.origin, h.clock.ms)).token;
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) => fetch(h.origin + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const session = async (person: string) => (await (await post("/api/console/session", { assertion: await asr({ act: "session", person }) })).json());
  const alice = (await session("alice")).organizer.key as string;
  /** one invitation by alice (organizer of orgA) with a fresh step-up proof for that game */
  const invite = async (eid: string, email: string, role = "host", path = "/api/console/role", key = alice, step?: string | null) => {
    const s = step === undefined ? await asr({ act: "stepup", sa: "role-add", eid, person: "alice" }) : step;
    const r = await post(path, { op: "invite", eid, role, email }, { "x-organizer": key, ...(s ? { "x-console-step": s } : {}) });
    return { status: r.status, body: await r.json() as any };
  };
  const counters = () => h.raw.query("SELECT k, n FROM console_invite_count ORDER BY k").all() as any[];
  return { ctx, h, asr, post, session, alice, invite, counters, stop: () => server.stop(true) };
}

test("D-23 defaults: the allowances are numbers a game can read, and the bridge build number moved to 3", () => {
  expect(INVITE_LIMITS).toEqual({ activePerRole: 5, perGame: 20, perOrganizerDay: 30, perRecipientDay: 3 });
  expect(Object.isFrozen(INVITE_LIMITS)).toBe(true);
  expect(BRIDGE_SCHEMA_NUMBER).toBe(3);
});

test("cap: at most 5 live Hosts on one game; the 6th is refused with no mail; Co-hosts have their own 5", async () => {
  const t = await up();
  try {
    for (let i = 0; i < 5; i++) expect((await t.invite("READY01", `demo${60 + i}@demo-test.invalid`)).status).toBe(200);
    const sixth = await t.invite("READY01", "demo66@demo-test.invalid");
    expect([sixth.status, sixth.body.error, sixth.body.message]).toEqual([429, "rate_limited", "This game already has 5 Hosts. Remove one first."]);
    expect(t.h.mails.length).toBe(5);
    expect((await t.invite("READY01", "demo66@demo-test.invalid", "cohost")).status).toBe(200);
    expect(t.h.mails.length).toBe(6);
  } finally { t.stop(); }
});

test("cap per game: a game may send only so many invitations in its life; removing a person does not give one back", async () => {
  const t = await up();
  try {
    t.h.adapter.inviteLimits = () => ({ perGame: 2 });
    const a = await t.invite("READY01", "demo61@demo-test.invalid");
    expect((await t.invite("READY01", "demo62@demo-test.invalid")).status).toBe(200);
    const step = await t.asr({ act: "stepup", sa: "role-remove", eid: "READY01", person: "alice" });
    expect((await t.post("/api/console/role", { op: "remove", eid: "READY01", roleId: a.body.roleId }, { "x-organizer": t.alice, "x-console-step": step })).status).toBe(200);
    const third = await t.invite("READY01", "demo63@demo-test.invalid");
    expect([third.status, third.body.message]).toEqual([429, "This game has sent as many invitations as it may."]);
    expect(t.h.mails.length).toBe(2);
  } finally { t.stop(); }
});

test("rate limit per organizer per day: counted over all games of the account, open again the next day, and yesterday's counters are swept", async () => {
  const t = await up();
  try {
    t.h.adapter.inviteLimits = () => ({ perOrganizerDay: 2 });
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(200);
    expect((await t.invite("PLAY001", "demo62@demo-test.invalid")).status).toBe(200);
    const third = await t.invite("DRAFT01", "demo63@demo-test.invalid");
    expect([third.status, third.body.message]).toEqual([429, "You have sent as many invitations as are allowed today. Please try again tomorrow."]);
    t.h.clock.ms += 86400_000;
    const fresh = (await t.session("alice")).organizer.key;
    expect((await t.invite("DRAFT01", "demo63@demo-test.invalid", "host", "/api/console/role", fresh)).status).toBe(200);
    const day = new Date(t.h.clock.ms).toISOString().slice(0, 10);
    expect(t.counters().filter((c) => c.k.startsWith("o/") || c.k.startsWith("r/")).every((c) => c.k.includes(day))).toBe(true); // nothing of yesterday is left
  } finally { t.stop(); }
});

test("alias: one mailbox written with a +tag or in capitals shares one per-recipient allowance (3 a day)", async () => {
  const t = await up();
  try {
    // the repo's test rule allows only numbered demo addresses at demo-test.invalid as written addresses, so the alias forms are made from one at run time (they stay on the .invalid domain)
    const tag = (base: string, t: string) => base.replace("@", "+" + t + "@");
    expect((await t.invite("READY01", "demo70@demo-test.invalid")).status).toBe(200);
    expect((await t.invite("PLAY001", tag("demo70@demo-test.invalid", "party"))).status).toBe(200);
    expect((await t.invite("DRAFT01", tag("DEMO70@Demo-Test.Invalid", "Other"))).status).toBe(200);
    const fourth = await t.invite("WAIT001", tag("demo70@demo-test.invalid", "again"));
    expect([fourth.status, fourth.body.message]).toEqual([429, "That e-mail address has been invited as many times as are allowed today. Please try again tomorrow."]);
    expect(t.h.mails.length).toBe(3);
    expect(inviteMailbox(tag("Demo70@demo-test.invalid", "X"))).toBe("demo70@demo-test.invalid");
    const dotted = "demo70@demo-test.invalid".replace("demo", "de.mo");
    expect(inviteMailbox(dotted)).toBe(dotted); // dots are only one mailbox at the Gmail domains
  } finally { t.stop(); }
});

test("zero-width: an address with a hidden character is refused before anything is written or sent", async () => {
  const t = await up();
  try {
    for (const hidden of ["​", "‌", "‍", "⁠", "\u0085"]) {
      const r = await t.invite("READY01", `demo71${hidden}@demo-test.invalid`);
      expect([JSON.stringify(hidden), r.status]).toEqual([JSON.stringify(hidden), 400]);
    }
    expect(t.h.mails.length).toBe(0);
    expect(t.counters()).toEqual([]);
    expect(t.h.raw.query("SELECT COUNT(*) c FROM game_role WHERE eid='READY01'").get()).toEqual({ c: 0 });
  } finally { t.stop(); }
});

test("slash: /role/ and /role// are the same door and use the same allowances", async () => {
  const t = await up();
  try {
    t.h.adapter.inviteLimits = () => ({ perGame: 1 });
    expect((await t.invite("READY01", "demo61@demo-test.invalid", "host", "/api/console/role/")).status).toBe(200);
    expect((await t.invite("READY01", "demo62@demo-test.invalid", "host", "/api/console/role//")).status).toBe(429);
    expect((await t.invite("READY01", "demo62@demo-test.invalid", "host", "/api/console/role")).status).toBe(429);
    expect(t.h.mails.length).toBe(1);
  } finally { t.stop(); }
});

test("races: eight invitations sent at the same moment give exactly 5 Hosts; the same address sent five times at once gives one", async () => {
  const t = await up();
  try {
    const many = await Promise.all(Array.from({ length: 8 }, (_, i) => t.invite("READY01", `demo${80 + i}@demo-test.invalid`)));
    expect(many.filter((r) => r.status === 200).length).toBe(5);
    expect(many.filter((r) => r.status === 429).length).toBe(3);
    expect(t.h.raw.query("SELECT COUNT(*) c FROM game_role WHERE eid='READY01' AND role='host'").get()).toEqual({ c: 5 });
    const same = await Promise.all(Array.from({ length: 5 }, () => t.invite("PLAY001", "demo90@demo-test.invalid", "cohost")));
    expect(same.filter((r) => r.status === 200).length).toBe(1);
    expect(t.h.raw.query("SELECT COUNT(*) c FROM game_role WHERE eid='PLAY001'").get()).toEqual({ c: 1 });
    expect(t.h.mails.length).toBe(6);
    // a refused one gave its allowance back: the game counter is the number of invitations made
    expect(t.counters().find((c) => c.k === "g/READY01").n).toBe(5);
    expect(t.counters().find((c) => c.k === "g/PLAY001").n).toBe(1);
  } finally { t.stop(); }
});

test("step-up: without a valid step-up proof of this organizer for this game nothing is counted, so nobody can use up or lock out another person's allowance", async () => {
  const t = await up();
  try {
    t.h.adapter.inviteLimits = () => ({ perGame: 1, perRecipientDay: 1 });
    const no = await t.invite("READY01", "demo61@demo-test.invalid", "host", "/api/console/role", t.alice, null);
    expect(no.status).toBe(403);
    const wrongAct = await t.invite("READY01", "demo61@demo-test.invalid", "host", "/api/console/role", t.alice, await t.asr({ act: "stepup", sa: "role-remove", eid: "READY01", person: "alice" }));
    expect(wrongAct.status).toBe(403);
    const otherGame = await t.invite("READY01", "demo61@demo-test.invalid", "host", "/api/console/role", t.alice, await t.asr({ act: "stepup", sa: "role-add", eid: "PLAY001", person: "alice" }));
    expect(otherGame.status).toBe(401);
    const otherPerson = await t.invite("READY01", "demo61@demo-test.invalid", "host", "/api/console/role", t.alice, await t.asr({ act: "stepup", sa: "role-add", eid: "READY01", person: "bob" }));
    expect(otherPerson.status).toBe(403);
    const bob = (await t.session("bob")).organizer.key; // another account's key on alice's game
    expect((await t.invite("READY01", "demo61@demo-test.invalid", "host", "/api/console/role", bob, await t.asr({ act: "stepup", sa: "role-add", eid: "READY01", person: "bob" }))).status).toBe(403);
    expect((await t.invite("READY01", "demo61@demo-test.invalid", "boss")).status).toBe(400); // a junk role is refused before counting too
    expect(t.counters()).toEqual([]);
    expect(t.h.mails.length).toBe(0);
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(200); // the one real invitation still has its allowance
  } finally { t.stop(); }
});

test("a refused duplicate gives its allowance back", async () => {
  const t = await up();
  try {
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(200);
    const before = JSON.stringify(t.counters());
    expect((await t.invite("READY01", "demo61@demo-test.invalid", "cohost")).status).toBe(409);
    expect(JSON.stringify(t.counters())).toBe(before);
  } finally { t.stop(); }
});

test("a bad override never widens the gate: 0, negative, fractions, text and huge numbers keep the default", async () => {
  const t = await up();
  try {
    t.h.adapter.inviteLimits = () => ({ activePerRole: 0, perGame: -1, perOrganizerDay: 1.5 as any, perRecipientDay: "99" as any });
    for (let i = 0; i < 5; i++) expect((await t.invite("READY01", `demo${60 + i}@demo-test.invalid`)).status).toBe(200);
    expect((await t.invite("READY01", "demo66@demo-test.invalid")).status).toBe(429);
    t.h.adapter.inviteLimits = () => ({ activePerRole: 5000 });
    expect((await t.invite("READY01", "demo67@demo-test.invalid")).status).toBe(429);
  } finally { t.stop(); }
});

test("null createdBy: a key with no console maker (or one filed under the account) cannot make a hand-off link; nothing is filed under c:<account>", async () => {
  const t = await up();
  try {
    const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const bare = "cbk_" + "a".repeat(48), filed = "cbk_" + "b".repeat(48);
    t.h.raw.run("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,expires_ms,label,eid,created_by) VALUES (?,?,?,0,1,?,?,NULL,NULL)", [await sha("key|" + bare), "orgA", "master", t.h.clock.ms + 3600_000, "own"]);
    t.h.raw.run("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,expires_ms,label,eid,created_by) VALUES (?,?,?,0,1,?,?,NULL,?)", [await sha("key|" + filed), "orgA", "master", t.h.clock.ms + 3600_000, "console", "c:orgA"]);
    for (const k of [bare, filed]) {
      expect((await t.post("/api/console/handoff", { eid: "PLAY001", target: "organizer" }, { "x-organizer": k })).status).toBe(403);
      expect((await t.post("/api/console/handoff", { target: "new" }, { "x-organizer": k })).status).toBe(403);
    }
    expect(t.h.raw.query("SELECT COUNT(*) c FROM console_handoff").get()).toEqual({ c: 0 });
    expect((await t.post("/api/console/handoff", { eid: "PLAY001", target: "organizer" }, { "x-organizer": t.alice })).status).toBe(200); // a console key still works
    expect(t.h.raw.query("SELECT created_by FROM console_handoff").get()).toEqual({ created_by: "c:" + t.h.people.alice });
  } finally { t.stop(); }
});

test("ended game: Hosts get no hand-off, the Organizer only the organizer page (results); a link made before the end does not open for a Host after it", async () => {
  const t = await up();
  try {
    const host = (await t.session("alice")).scoped[0].key; // alice is Host of Bob's game BOBS001
    const bob = (await t.session("bob")).organizer.key;
    const early = /t=([0-9a-f]{48})/.exec((await (await t.post("/api/console/handoff", { eid: "BOBS001", target: "host" }, { "x-organizer": host })).json()).url)![1];
    t.h.raw.run("UPDATE engagement SET ended=1 WHERE id='BOBS001'"); // the game says it is over; endRoles has not run yet (the gap the audit found)
    const late = await t.post("/api/console/handoff", { eid: "BOBS001", target: "host" }, { "x-organizer": host });
    expect([late.status, (await late.json()).error]).toEqual([409, "too_late"]);
    expect((await t.post("/api/console/handoff/redeem", { t: early })).status).toBe(409);
    for (const target of ["host", "big", "tournament", "pay", "publish"]) expect([target, (await t.post("/api/console/handoff", { eid: "BOBS001", target }, { "x-organizer": bob })).status]).toEqual([target, 409]);
    const res = await t.post("/api/console/handoff", { eid: "BOBS001", target: "organizer" }, { "x-organizer": bob });
    expect(res.status).toBe(200);
    const tok = /t=([0-9a-f]{48})/.exec((await res.json()).url)![1];
    expect((await t.post("/api/console/handoff/redeem", { t: tok })).status).toBe(200);
  } finally { t.stop(); }
});

test("pay flag: /payable and /paid answer only when the game's own PAY_VIA_CONSOLE is exactly 1; otherwise the ordinary 404 and nothing is marked", async () => {
  const t = await up();
  try {
    const ask = async (act: "payable" | "paid", extra: any = {}) => {
      const a = await t.asr({ act, person: "alice", eid: "WAIT001" });
      const r = await t.post("/api/console/" + act, { assertion: a, eid: "WAIT001", ...extra });
      return r.status;
    };
    for (const flag of [undefined, "0", "", "true", "1 "]) {
      t.h.env.PAY_VIA_CONSOLE = flag;
      expect([flag, await ask("payable"), await ask("paid", { item: "250", orderRef: "tambola-order0901" })]).toEqual([flag, 404, 404]);
    }
    expect(t.h.raw.query("SELECT status, pay_state FROM engagement WHERE id='WAIT001'").get()).toEqual({ status: "waiting_payment", pay_state: "waiting" });
    expect(t.h.raw.query("SELECT COUNT(*) c FROM console_paid").get()).toEqual({ c: 0 });
    const noMethod = { ...t.h.adapter }; delete (noMethod as any).payFlag; t.h.env.PAY_VIA_CONSOLE = "1";
    const r = await handleConsole(noMethod, new Request(t.h.origin + "/api/console/payable", { method: "POST", body: JSON.stringify({ assertion: await t.asr({ act: "payable", person: "alice", eid: "WAIT001" }), eid: "WAIT001" }) }), t.h.env);
    expect(r!.status).toBe(404); // a game that never says its switch is on stays closed
    expect(await ask("payable")).toBe(200);
    expect(await ask("paid", { item: "250", orderRef: "tambola-order0902" })).toBe(200);
  } finally { t.stop(); }
});

test("host e-mail rows go with the game: eraseRoles deletes the game's role rows (sealed addresses), its unopened links and its counter; keys stop; other games keep theirs", async () => {
  const t = await up();
  try {
    const host = (await t.session("alice")).scoped[0].key;
    const bobKey = (await t.session("bob")).organizer.key;
    expect((await t.post("/api/console/handoff", { eid: "BOBS001", target: "host" }, { "x-organizer": host })).status).toBe(200);
    expect((await t.post("/api/console/handoff", { eid: "BOBS001", target: "organizer" }, { "x-organizer": bobKey })).status).toBe(200);
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(200);
    t.h.raw.run("INSERT INTO console_invite_count(k,n,day) VALUES ('g/BOBS001',3,NULL)");
    expect(await eraseRoles(t.h.adapter, t.h.env, "BOBS001")).toBe(1);
    expect(t.h.raw.query("SELECT COUNT(*) c FROM game_role WHERE eid='BOBS001'").get()).toEqual({ c: 0 });
    expect(t.h.raw.query("SELECT COUNT(*) c FROM console_handoff WHERE eid='BOBS001'").get()).toEqual({ c: 0 });
    expect(t.counters().map((c) => c.k)).not.toContain("g/BOBS001");
    expect((await t.post("/api/console/preview", { eid: "BOBS001" }, { "x-organizer": host })).status).toBe(403);
    expect(t.h.raw.query("SELECT COUNT(*) c FROM game_role WHERE eid IN ('READY01','CARO001')").get()).toEqual({ c: 2 });
    expect(t.counters().find((c) => c.k === "g/READY01").n).toBe(1);
  } finally { t.stop(); }
});

import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("V1: 0.5.2 sits under 0.5.3, 0.5.4 and the newest release 0.5.5, unstamped (not deployed), above 0.5.1; package.json, CHANGELOG and KNOWLEDGE agree and name the D-23 point ids", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  expect(rel[11].version).toBe("0.5.6");
  expect(rel[11].releasedAt).toBeNull();
  expect(rel[12].version).toBe("0.5.5");
  expect(rel[12].releasedAt).toBeNull();
  expect(rel[13].version).toBe("0.5.4");
  expect(rel[13].releasedAt).toBeNull();
  expect(rel[14].version).toBe("0.5.3");
  expect(rel[15].version).toBe("0.5.2");
  expect(rel[15].releasedAt).toBeNull();
  expect(rel[16].version).toBe("0.5.1");
  // its sentence was reworded in 0.5.4 (M3, tests/bridge-wo08b.test.ts): third person, no promise to "you"
  expect(/\b(we|our|us|I|my)\b/.test(rel[15].userNote)).toBe(false);
  // WO-08c 0.5.6 is the newest
  expect(JSON.parse(read("package.json")).version).toBe("0.5.18");
  const c = read("CHANGELOG.md"), k = read("docs/KNOWLEDGE.md");
  expect(c.indexOf("## 0.5.2 - 23 Dec 2026")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.5.2 ")).toBeLessThan(c.indexOf("## 0.5.1 "));
  expect(k).toContain("## 0.5.2 (23 Dec 2026");
  expect(k.indexOf("## 0.5.2 ")).toBeLessThan(k.indexOf("## 0.5.1 "));
  for (const id of ["REG-S0920", "REG-S0967", "REG-S1019", "REG-S1158"]) { expect([id, c.includes(id)]).toEqual([id, true]); expect([id, k.includes(id)]).toEqual([id, true]); expect([id, rel[15].note.includes(id)]).toEqual([id, true]); }
});
