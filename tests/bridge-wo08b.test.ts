// CORP_TAMBOLA / console 0.5.4 / WO-08b / 24 Dec 2026. Follow-up to PR 40 (WO-08, console 0.5.2): the three Medium findings of the independent audit (M1, M2, M3).
// M1: a failure AFTER the invitation allowances were taken (the game's seal() or sendRoleInvite() throws) must give all three allowances back, remove the role row and answer a plain 503.
// M2: an invitation address is plain printable ASCII only; one trailing dot of the domain is dropped before counting, hashing and the duplicate check.
// M3: what the public What's-new page says about 0.5.2 states only what the console itself changed (wording decided 24 Dec 2026 under the owner's delegation).
// Every test here fails on the bridge of 0.5.2 (commit c6db367f4f) and passes on this one. No special character is written into this file: they are built with String.fromCharCode.
// FALSIFIED BY: wo08b-seal-throw-keeps-counts, wo08b-send-throw-keeps-row, wo08b-error-text-leaks, wo08b-ascii-check-off, wo08b-trailing-dot-kept, wo08b-mailbox-dot-kept
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { handleConsole, inviteMailbox } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx, buildAssertion } from "../packages/bridge/test-kit/kit.mjs";

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
/** one character by code point, built at run time (an astral one as a surrogate pair) so that no odd character is written into this file */
const cp = (n: number) => (n < 0x10000 ? String.fromCharCode(n) : String.fromCharCode(0xd800 + ((n - 0x10000) >> 10), 0xdc00 + ((n - 0x10000) & 0x3ff)));
/** the repo's test rule: a written address is only a numbered demo address at the test domain; every other form is made here at run time from a name and a domain */
const DOM = "demo-test.invalid";
const adr = (name: string, dom: string = DOM) => name + "@" + dom;
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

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
  const invite = async (eid: string, email: string, role = "host") => {
    const s = await asr({ act: "stepup", sa: "role-add", eid, person: "alice" });
    const r = await post("/api/console/role", { op: "invite", eid, role, email }, { "x-organizer": alice, "x-console-step": s });
    const text = await r.text();
    let body: any = null; try { body = JSON.parse(text); } catch { /* not JSON: the game's worker answered an error page */ }
    return { status: r.status, text, body: body ?? { ok: false, error: "(not json)", message: text } };
  };
  const counters = () => h.raw.query("SELECT k, n FROM console_invite_count ORDER BY k").all() as any[];
  const roles = (eid: string) => h.raw.query("SELECT role_id, role, email_hash, state FROM game_role WHERE eid=? ORDER BY invited_ms, role_id").all(eid) as any[];
  return { ctx, h, asr, post, session, alice, invite, counters, roles, stop: () => server.stop(true) };
}
type T = Awaited<ReturnType<typeof up>>;

/** what the public may read of a failed invitation: a short plain sentence, nothing of the game's own error */
const PLAIN_503 = { status: 503, error: "unavailable", message: "The invitation could not be sent just now, and it did not count against your limits. Please try again in a moment." };
const LEAK = "sk_live_SECRET123 at /srv/app/mail.ts:42";
const expectPlain503 = (r: { status: number; text: string; body: any }) => {
  expect([r.status, r.body.ok, r.body.error, r.body.message]).toEqual([PLAIN_503.status, false, PLAIN_503.error, PLAIN_503.message]);
  expect(Object.keys(r.body).sort()).toEqual(["error", "message", "ok"]); // no stack, no detail field
  for (const bad of ["SECRET123", "mail.ts", "seal.ts", "stack", "Error:", " at "]) expect([bad, r.text.includes(bad)]).toEqual([bad, false]);
};

// ---------------------------------------------------------------- M1

test("M1: seal() throws after the allowances were taken: all three counters are back to their old values, no role row, no mail, a plain 503, and the same invitation then works", async () => {
  const t = await up();
  try {
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(200); // counters are not empty before the failure
    const before = JSON.stringify(t.counters());
    expect(t.counters().length).toBe(3);
    const realSeal = t.h.adapter.seal;
    t.h.adapter.seal = async () => { throw new Error("seal broke: " + LEAK); };
    const failed = await t.invite("READY01", "demo62@demo-test.invalid");
    expectPlain503(failed);
    expect(JSON.stringify(t.counters())).toBe(before);
    expect(t.roles("READY01").length).toBe(1); // only the first, real one
    expect(t.h.mails.length).toBe(1);
    t.h.adapter.seal = realSeal;
    const retry = await t.invite("READY01", "demo62@demo-test.invalid");
    expect(retry.status).toBe(200);
    expect(t.roles("READY01").length).toBe(2);
    expect(t.h.mails.length).toBe(2);
    expect(t.counters().find((c) => c.k === "g/READY01").n).toBe(2);
  } finally { t.stop(); }
});

test("M1: sendRoleInvite() throws after the role row was made: the row is removed, all three counters are back, a plain 503, and a retry for the same address works (not 409)", async () => {
  const t = await up();
  try {
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(200);
    const before = JSON.stringify(t.counters());
    const realSend = t.h.adapter.sendRoleInvite;
    t.h.adapter.sendRoleInvite = async () => { throw new Error("mail provider down: " + LEAK); };
    const failed = await t.invite("READY01", "demo62@demo-test.invalid");
    expectPlain503(failed);
    expect(JSON.stringify(t.counters())).toBe(before);
    expect(t.roles("READY01").length).toBe(1); // the row made for the failed invitation is gone
    expect(t.h.mails.length).toBe(1);
    t.h.adapter.sendRoleInvite = realSend;
    const retry = await t.invite("READY01", "demo62@demo-test.invalid");
    expect([retry.status, retry.body.ok]).toEqual([200, true]);
    expect(t.roles("READY01").length).toBe(2);
    expect(t.h.mails.length).toBe(2);
    expect(t.counters().map((c) => c.n)).toEqual(t.counters().map((c) => (c.k.startsWith("r/") ? 1 : 2))); // the two real invitations; each mailbox once
  } finally { t.stop(); }
});

test("M1: a mail outage cannot use up a game's invitations or close a mailbox for the day", async () => {
  const t = await up();
  try {
    t.h.adapter.inviteLimits = () => ({ perGame: 3 });
    const realSend = t.h.adapter.sendRoleInvite;
    t.h.adapter.sendRoleInvite = async () => { throw new Error("outage"); };
    for (let i = 0; i < 5; i++) expectPlain503Quiet(await t.invite("READY01", `demo${61 + i}@demo-test.invalid`)); // five failed sends on a game that may send three
    for (let i = 0; i < 3; i++) expectPlain503Quiet(await t.invite(["READY01", "PLAY001", "DRAFT01"][i] as string, "demo70@demo-test.invalid")); // three failed sends to one mailbox (allowed 3 a day)
    expect(t.counters()).toEqual([]);
    expect(t.roles("READY01")).toEqual([]);
    t.h.adapter.sendRoleInvite = realSend;
    for (let i = 0; i < 3; i++) expect((await t.invite("READY01", `demo${61 + i}@demo-test.invalid`)).status).toBe(200); // the game still has all three
    expect((await t.invite("READY01", "demo64@demo-test.invalid")).status).toBe(429);
    expect((await t.invite("PLAY001", "demo70@demo-test.invalid")).status).toBe(200); // the mailbox is still open
    expect(t.h.mails.length).toBe(4);
  } finally { t.stop(); }
  function expectPlain503Quiet(r: { status: number; body: any }) { expect([r.status, r.body.error]).toEqual([503, "unavailable"]); }
});

test("M1: whatever is thrown (a text, nothing, an object) gives the same plain 503; a refused duplicate or a full game still answers as before", async () => {
  const t = await up();
  try {
    const realSend = t.h.adapter.sendRoleInvite;
    for (const thrown of ["boom " + LEAK, undefined, { code: LEAK }]) {
      t.h.adapter.sendRoleInvite = async () => { throw thrown; };
      expectPlain503(await t.invite("READY01", "demo61@demo-test.invalid"));
    }
    expect(t.counters()).toEqual([]);
    t.h.adapter.sendRoleInvite = realSend;
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(200);
    expect((await t.invite("READY01", "demo61@demo-test.invalid")).status).toBe(409); // a real duplicate is still a 409
    t.h.adapter.inviteLimits = () => ({ perGame: 1 });
    expect((await t.invite("READY01", "demo62@demo-test.invalid")).status).toBe(429); // and a real limit still a 429
  } finally { t.stop(); }
});

// ---------------------------------------------------------------- M2

/** the hidden and direction characters of the audit, plus the six the 0.5.2 list already had */
const HIDDEN: Array<[string, number[]]> = [
  ["the six of 0.5.2 (next-line, zero-width space, non-joiner, joiner, word joiner, Mongolian vowel separator)", [0x85, 0x200b, 0x200c, 0x200d, 0x2060, 0x180e]],
  ["soft hyphen", [0xad]],
  ["combining grapheme joiner and Arabic letter mark", [0x34f, 0x61c]],
  ["direction marks", [0x200e, 0x200f]],
  ["direction embeddings and overrides U+202A to U+202E", [0x202a, 0x202b, 0x202c, 0x202d, 0x202e]],
  ["direction isolates U+2066 to U+2069", [0x2066, 0x2067, 0x2068, 0x2069]],
  ["invisible operators U+2061 to U+2064", [0x2061, 0x2062, 0x2063, 0x2064]],
  ["variation selectors U+FE00 to U+FE0F", Array.from({ length: 16 }, (_, i) => 0xfe00 + i)],
  ["Hangul fillers", [0x115f, 0x1160, 0x3164, 0xffa0]],
  ["tag characters", [0xe0001, 0xe0020, 0xe0041, 0xe007f]],
  ["control characters", [0x00, 0x01, 0x08, 0x1b, 0x1f, 0x7f, 0x9f]],
];
const nothingHappened = (t: T) => {
  expect(t.h.mails.length).toBe(0);
  expect(t.counters()).toEqual([]);
  expect(t.h.raw.query("SELECT COUNT(*) c FROM game_role WHERE eid='READY01'").get()).toEqual({ c: 0 });
};

test("M2: every hidden or direction character, in the name or in the domain, is refused (400): nothing counted, nothing written, no mail", async () => {
  const t = await up();
  try {
    for (const [what, codes] of HIDDEN) {
      for (const n of codes) {
        const c = cp(n);
        for (const email of [adr(`demo71${c}`), adr(`${c}demo71`), adr(`demo${c}71`), adr("demo71", `demo-test${c}.invalid`)]) {
          const r = await t.invite("READY01", email);
          expect([what, n.toString(16), r.status, r.body.error]).toEqual([what, n.toString(16), 400, "invalid"]);
        }
      }
    }
    nothingHappened(t);
    expect((await t.invite("READY01", "demo71@demo-test.invalid")).status).toBe(200); // the plain address is still fine
  } finally { t.stop(); }
});

test("M2: only plain printable ASCII is taken: other letters, other scripts, emoji and the ASCII marks outside the usual ones are refused; the usual marks and a +tag are fine", async () => {
  const t = await up();
  try {
    const refused = [
      adr(`demo72${cp(0xe9)}`), // e with acute
      adr("demo72", `demo-t${cp(0xe9)}st.invalid`), // IDN domain
      adr(`demo72${cp(0x4e2d)}`), adr(`demo72${cp(0x1f600)}`),
      adr("de(mo72"), adr("de<mo72"), adr("de,mo72"), adr('de"mo72'), adr("de\\mo72"), adr("de;mo72"), adr("de:mo72"),
      adr("demo72", "demo_test.invalid"), adr("demo72", "demo-test.invalid/"), adr("demo72", "[127.0.0.1]"), "@" + DOM, "demo72@", "demo72", adr("demo72@"),
      adr("a".repeat(65)), // a name over 64 characters
    ];
    for (const email of refused) { const r = await t.invite("READY01", email); expect([email, r.status, r.body.error]).toEqual([email, 400, "invalid"]); }
    nothingHappened(t);
    for (const [i, ok] of [adr("de.mo72"), adr("de_mo73"), adr("de%mo74"), adr("de-mo75"), adr("demo76+party"), adr("Demo77", "Demo-Test.Invalid")].entries()) {
      const r = await t.invite(["READY01", "PLAY001", "DRAFT01", "WAIT001", "READY01", "PLAY001"][i] as string, ok);
      expect([ok, r.status]).toEqual([ok, 200]);
    }
    expect(t.h.mails.map((m) => m.to)).toEqual([adr("de.mo72"), adr("de_mo73"), adr("de%mo74"), adr("de-mo75"), adr("demo76+party"), adr("demo77")]); // goes to the address in its one form
  } finally { t.stop(); }
});

test("M2: a space-like character inside the address is still taken out first (the e-mail rule of 30 Oct 2026), so it can never be a second mailbox", async () => {
  const t = await up();
  try {
    expect((await t.invite("READY01", "demo78@demo-test.invalid")).status).toBe(200);
    for (const n of [0x20, 0x09, 0xa0, 0x2003, 0x3000, 0xfeff]) {
      const r = await t.invite("READY01", adr(`demo${cp(n)}78`));
      expect([n.toString(16), r.status]).toEqual([n.toString(16), 409]); // the same person as the plain address
    }
    expect(t.h.mails.length).toBe(1);
    expect(t.counters().find((c) => c.k === "g/READY01").n).toBe(1);
  } finally { t.stop(); }
});

test("M2: one trailing dot of the domain is dropped before counting, hashing and the duplicate check: it is the same person and the same mailbox; the mail and the sealed copy hold the address without it", async () => {
  const t = await up();
  try {
    const dotted = "demo79@demo-test.invalid.";
    const first = await t.invite("READY01", dotted);
    expect([first.status, first.body.ok]).toEqual([200, true]);
    expect(t.h.mails.map((m) => m.to)).toEqual(["demo79@demo-test.invalid"]);
    const row = t.roles("READY01")[0];
    expect(row.email_hash).toBe(await sha("email|demo79@demo-test.invalid"));
    expect(await t.h.adapter.unseal(t.h.env, t.h.raw.query("SELECT email_sealed s FROM game_role WHERE role_id=?").get(row.role_id).s)).toBe("demo79@demo-test.invalid");
    // the plain form and the dotted form are one person on this game ...
    expect((await t.invite("READY01", "demo79@demo-test.invalid")).status).toBe(409);
    expect((await t.invite("READY01", dotted, "cohost")).status).toBe(409);
    // ... and one mailbox for the daily allowance of 3 (the refused duplicates above gave theirs back)
    expect((await t.invite("PLAY001", "demo79@demo-test.invalid")).status).toBe(200);
    expect((await t.invite("DRAFT01", dotted)).status).toBe(200);
    const fourth = await t.invite("WAIT001", "demo79@demo-test.invalid.");
    expect([fourth.status, fourth.body.message]).toEqual([429, "That e-mail address has been invited as many times as are allowed today. Please try again tomorrow."]);
    expect(t.counters().filter((c) => c.k.startsWith("r/")).length).toBe(1); // one mailbox counter, not two
    expect(t.h.mails.length).toBe(3);
  } finally { t.stop(); }
});

test("M2: exactly one dot goes: two dots, a bare dot, an empty or hyphen-edged part of the domain are refused (400)", async () => {
  const t = await up();
  try {
    const bad = [DOM + "..", DOM + ". .", ".", "." + DOM, "demo-test..invalid", "-" + DOM, "demo-test-.invalid", DOM + "-", "invalid", "demo-test.i"];
    for (const email of bad.map((d) => adr("demo80", d))) {
      const r = await t.invite("READY01", email);
      expect([email, r.status]).toEqual([email, 400]);
    }
    nothingHappened(t);
  } finally { t.stop(); }
});

test("M2: inviteMailbox drops one trailing dot too, so the Gmail dot rule stays on (checked on the function alone; the Gmail domain is made at run time)", () => {
  const gm = ["gmail", "com"].join("."), gg = ["googlemail", "com"].join(".");
  const plain = inviteMailbox("de.mo81@" + gm);
  expect(plain).toBe("demo81@" + gm);
  expect(inviteMailbox("de.mo81@" + gm + ".")).toBe(plain); // on 0.5.2 the dotted form was a second mailbox with the Gmail dot rule switched off
  expect(inviteMailbox("De.Mo81+tag@" + gg + ".")).toBe(plain);
  expect(inviteMailbox(adr("de.mo81", DOM + "."))).toBe(adr("de.mo81")); // dots are still only one mailbox at the Gmail domains
});

// ---------------------------------------------------------------- M3 and the release records

test("M3: the 0.5.2 sentence the public What's-new page shows states only what the console itself changed: no claim of a limit, a results-only page or deleted details for a user", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  const r = rel.find((x: any) => x.version === "0.5.2");
  expect(r.releasedAt).toBeNull(); // not touched
  expect(r.userNote).toBe("New shared checks for inviting Hosts and Co-hosts are ready for the games to start using."); // wording decided 24 Dec 2026 under the owner's delegation
  expect(rel.find((x: any) => x.version === "0.5.4").userNote).toBe("The new invitation checks for the games now accept only plain e-mail addresses and are built not to count an invitation that could not be sent.");
  expect(/\b(you|your|we|our|us|I|my)\b/i.test(r.userNote)).toBe(false); // neutral, third person
  expect(/limit|results|deleted|erase|fair/i.test(r.userNote)).toBe(false);
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache/i.test(r.userNote)).toBe(false);
  expect(r.note).toContain("The three games take it by re-vendoring (WO-29, WO-31, WO-32)"); // the technical note still says who delivers it to a user
});

test("V1: 0.5.4 (WO-08b) sits directly under the newest release 0.5.5 (WO-09), unstamped (not deployed), directly above 0.5.3 (WO-07); package.json, CHANGELOG, KNOWLEDGE and the contract text agree and name the three points", () => {
  const releases0 = JSON.parse(read("releases.json")), rel = releases0.slice(releases0.findIndex((x: any) => x.version === "0.5.18")); // counted from 0.5.18, so a newer release on top moves nothing
  expect([rel[11].version, rel[12].version, rel[13].version, rel[14].version, rel[15].version]).toEqual(["0.5.6", "0.5.5", "0.5.4", "0.5.3", "0.5.2"]);
  expect([rel[11].releasedAt, rel[12].releasedAt, rel[13].releasedAt]).toEqual([null, null, null]);
  expect(JSON.parse(read("package.json")).version).toBe("0.5.18");
  expect(rel[13].userNote.length).toBeGreaterThan(40);
  expect(/\b(you|your|we|our|us|I|my)\b/i.test(rel[13].userNote)).toBe(false);
  expect(/audit|commit|rollback|bridge|re-vendor|token|secret|worker|cache/i.test(rel[13].userNote)).toBe(false);
  const c = read("CHANGELOG.md"), k = read("docs/KNOWLEDGE.md");
  expect(c.indexOf("## 0.5.4 - 24 Dec 2026")).toBeGreaterThan(-1);
  expect(c.indexOf("## 0.5.4 ")).toBeLessThan(c.indexOf("## 0.5.2 "));
  expect(k).toContain("## 0.5.4 (24 Dec 2026");
  expect(k.indexOf("## 0.5.4 ")).toBeLessThan(k.indexOf("## 0.5.2 "));
  for (const id of ["M1", "M2", "M3", "PR 40", "WO-08b"]) { expect([id, c.includes(id)]).toEqual([id, true]); expect([id, k.includes(id)]).toEqual([id, true]); expect([id, rel[13].note.includes(id)]).toEqual([id, true]); }
  expect(rel[13].note).toContain("NOT deployed");
  const doc = read("docs/CONTRACT_V1.md");
  expect(doc).toContain("`unavailable` 503");
  expect(doc).toContain("one trailing dot");
});
