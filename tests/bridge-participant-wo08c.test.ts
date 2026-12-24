// CORP_TAMBOLA / console 0.5.6 / WO-08c / 24 Dec 2026. Purpose: the shared bridge (packages/bridge, copied byte for byte into every game)
// says "participant", never "player", in every sentence a person can read (owner wording rule; the Lucky Draw game's own customer-text test
// refuses the word in the files it takes from here). The two preview answers said "the player's screen view"; they now say "the participant's screen view".
// Every test here fails on the bridge of 0.5.5 (commit 756266133e) and passes on this one.
// FALSIFIED BY: wo08c-player-word-back
import { test, expect } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { handleConsole } from "../packages/bridge/src/bridge";
import { makeHost, seed } from "./support/fake-host";
import { makeCtx, buildAssertion } from "../packages/bridge/test-kit/kit.mjs";

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const NEW_LINE = "This game does not offer the participant's screen view yet.";
const OLD_LINE = "This game does not offer the player's screen view yet.";

/** the word the owner rule refuses, as a whole word, any case (player, players, player's) */
const PLAYER_WORD = /\bplayers?\b/i;

/**
 * Every string literal of a source file (double, single or back quotes), with comments left out.
 * A comment is for developers and is not read; a string is what a person may see.
 */
export function literals(src: string): string[] {
  const out: string[] = [];
  const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;
  for (const m of src.matchAll(re)) {
    const t = m[0];
    // comments start with a slash: they are skipped
    if (t[0] === "/") continue;
    out.push(t.slice(1, -1));
  }
  return out;
}

/** sentence-like strings: at least two words with a letter (a one-word code key such as "not_found" is not text a person reads) */
const sentences = (src: string) => literals(src).filter((s) => /[A-Za-z]/.test(s) && /\s/.test(s.trim()));

/** every file of the shared bridge that the games copy: packages/bridge/src and packages/bridge/test-kit */
const bridgeFiles = () => ["packages/bridge/src", "packages/bridge/test-kit"].flatMap((d) => readdirSync(new URL("../" + d, import.meta.url)).filter((f) => /\.(ts|mjs|js)$/.test(f)).map((f) => d + "/" + f));

test("WO-08c: the scan itself catches the old sentence, so a pass below means something", () => {
  expect(sentences(`return err(404, "not_found", "${OLD_LINE}");`).filter((s) => PLAYER_WORD.test(s))).toEqual([OLD_LINE]);
  expect(sentences(`return err(404, "not_found", "${NEW_LINE}");`).filter((s) => PLAYER_WORD.test(s))).toEqual([]);
  // a word in a comment is not read
  expect(sentences("// the player count\nconst a = 1;").length).toBe(0);
});

test("WO-08c: no sentence of the shared bridge (source and test kit) says player, players or player's", () => {
  const files = bridgeFiles();
  expect(files).toContain("packages/bridge/src/bridge.ts");
  const hits = files.flatMap((f) => sentences(read(f)).filter((s) => PLAYER_WORD.test(s)).map((s) => f + ": " + s));
  expect(hits).toEqual([]);
});

test("WO-08c: both preview answers of bridge.ts say the participant's screen view, word for word, and the old sentence is gone", () => {
  const src = read("packages/bridge/src/bridge.ts");
  expect(src.split(NEW_LINE).length - 1).toBe(2);
  expect(src.includes(OLD_LINE)).toBe(false);
});

test("WO-08c: the contract copied to the games (fixtures, schemas), the contract text and the fake game say participant, never player", () => {
  for (const f of ["contract/fixtures.json", "contract/schemas.json"]) {
    const hits = sentences(read(f)).filter((s) => PLAYER_WORD.test(s));
    expect([f, hits]).toEqual([f, []]);
  }
  const doc = read("docs/CONTRACT_V1.md");
  expect(PLAYER_WORD.test(doc)).toBe(false);
  expect(doc).toContain("Participant's screen view");
  const fake = read("tools/fake-game/server.mjs");
  expect(fake).toContain(NEW_LINE);
  expect(fake.includes(OLD_LINE)).toBe(false);
});

test("WO-08c: behaviour is unchanged apart from the word: 404 not_found with the participant sentence when the game has no screen view, or gives none", async () => {
  const ctx = await makeCtx();
  const h = await makeHost();
  seed(h);
  h.env.CONSOLE_PUBKEYS = "k1:" + ctx.publicB64u;
  h.origin = "http://127.0.0.1:1";
  h.env.PUBLIC_ORIGIN = h.origin;
  const call = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
    const r = (await handleConsole(h.adapter, new Request(h.origin + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), h.env))!;
    return { status: r.status, body: await r.json() as any };
  };
  const session = await call("/api/console/session", { assertion: (await buildAssertion(ctx, { act: "session", person: "alice" }, h.origin, h.clock.ms)).token });
  const alice = session.body.organizer.key as string;

  // a game that gives a screen view answers 200 with its address, as before
  const fine = await call("/api/console/preview", { eid: "READY01" }, { "x-organizer": alice });
  expect(fine.status).toBe(200);

  // the game gives no address for this game: 404 with the new sentence
  const keep = h.adapter.previewUrl;
  h.adapter.previewUrl = async () => null as any;
  const none = await call("/api/console/preview", { eid: "READY01" }, { "x-organizer": alice });
  expect([none.status, none.body.error, none.body.message]).toEqual([404, "not_found", NEW_LINE]);

  // the game has no screen view at all: 404 with the same sentence, before anything else is read
  delete (h.adapter as any).previewUrl;
  const off = await call("/api/console/preview", {}, {});
  expect([off.status, off.body.error, off.body.message]).toEqual([404, "not_found", NEW_LINE]);
  h.adapter.previewUrl = keep;
});
