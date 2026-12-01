// GET /auth/pubkey: the value a game takes as CONSOLE_PUBKEYS, derived from the signing key. Only the public half may ever leave.
import { test, expect } from "bun:test";
import { makeD1 } from "./support/d1-sqlite";
import { handleAuth, type Env } from "../functions/_lib/auth-core";
import { verifyAssertion, parseKeyList } from "../packages/bridge/src/assertion";

const NOW = Date.UTC(2026, 11, 1, 6, 0, 0), ORIGIN = "https://console.test", GAME = "https://luckydraw.test";
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

async function setup(extra: Partial<Env> = {}) {
  const { db } = makeD1();
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
  const jwk = (await crypto.subtle.exportKey("jwk", kp.privateKey)) as JsonWebKey;
  const mails: string[] = [];
  const env: Env = { DB: db, SESSION_PEPPER: "pepper-for-tests", CONSOLE_SIGNING_KEY: b64(pkcs8), CONSOLE_ORIGIN: ORIGIN, GAME_ORIGINS: JSON.stringify({ luckydraw: GAME }), MAILER: async (_to, _s, text) => { mails.push(text); }, ...extra };
  const call = (method: string, path: string, body?: unknown, cookie?: string) => handleAuth(new Request(ORIGIN + path, { method, headers: { "content-type": "application/json", origin: ORIGIN, "x-console": "1", ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, NOW);
  return { env, call, mails, pkcs8, d: jwk.d!, x: jwk.x! };
}

test("it answers one line, kid:publickey, without a sign-in, and that key checks a note the console really signed", async () => {
  const s = await setup();
  const r = await s.call("GET", "/auth/pubkey");
  expect(r.status).toBe(200);
  expect(r.headers.get("content-type")).toStartWith("text/plain");
  expect(r.headers.get("cache-control")).toBe("no-store");
  const line = await r.text();
  expect(line).toBe("k1:" + s.x);
  expect(line).toMatch(/^k1:[A-Za-z0-9_-]{43}$/);
  const keys = parseKeyList(line);
  expect(keys.length).toBe(1);

  await s.call("POST", "/auth/request", { email: "demo4@demo-test.invalid", consent: true });
  const v = await s.call("POST", "/auth/verify", { email: "demo4@demo-test.invalid", code: /code is (\d{6})/.exec(s.mails[0]!)![1] });
  const cookie = /(cbsess=[0-9a-f]{64})/.exec(v.headers.get("set-cookie")!)![1]!;
  const a = (await (await s.call("POST", "/auth/assert", { requests: [{ game: "luckydraw", act: "games" }] }, cookie)).json()) as any;
  const verdict = await verifyAssertion(a.assertions[0].assertion, { keys, aud: GAME, nowS: NOW / 1000, act: "games" });
  expect(verdict.ok).toBe(true);
});

test("the answer holds nothing private: not the setting, not the secret number, not the pepper, in any spelling", async () => {
  const s = await setup();
  const r = await s.call("GET", "/auth/pubkey");
  const all = (await r.text()) + JSON.stringify([...r.headers]);
  const dBytes = Uint8Array.from(atob(s.d.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const hex = [...dBytes].map((n) => n.toString(16).padStart(2, "0")).join("");
  for (const secret of [s.d, b64(dBytes).replace(/=+$/, ""), hex, s.env.CONSOLE_SIGNING_KEY, b64(s.pkcs8).slice(-40), "pepper-for-tests"]) expect(all).not.toContain(secret);
});

test("the key id follows CONSOLE_KID; a key id the games would skip, or an unusable key, gives a plain refusal with nothing from the key in it", async () => {
  expect(await (await (await setup({ CONSOLE_KID: "k2" })).call("GET", "/auth/pubkey")).text()).toStartWith("k2:");
  for (const extra of [{ CONSOLE_KID: "Key One" }, { CONSOLE_SIGNING_KEY: "not-a-key-SECRETWORD" }, { CONSOLE_SIGNING_KEY: "" }] as Partial<Env>[]) {
    const r = await (await setup(extra)).call("GET", "/auth/pubkey");
    expect(r.status).toBe(500);
    const t = await r.text();
    expect(JSON.parse(t)).toEqual({ ok: false, error: "config", message: "The console is not set up yet." });
    expect(t).not.toContain("SECRETWORD");
  }
});

test("only GET answers", async () => {
  expect((await (await setup()).call("POST", "/auth/pubkey", {})).status).toBe(404);
});
