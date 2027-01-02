// Project CORP_TAMBOLA (console). Date 2026-12-30. Purpose: the optional human check, off and on.
// The keys are Cloudflare's published test keys; the verify service is stubbed, so no network is needed.
import { afterEach, describe, expect, test } from "bun:test";
import { humanCheckKey, humanCheckPassed } from "../functions/_lib/human-check";
import { handleAuth, type Env } from "../functions/_lib/auth-core";
import { headersFile, lintHeaders } from "../build.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const on = { TURNSTILE_SITE_KEY: "1x00000000000000000000AA", TURNSTILE_SECRET: "1x0000000000000000000000000000000AA" };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const stub = (success: boolean) => { globalThis.fetch = (async () => new Response(JSON.stringify({ success }))) as unknown as typeof fetch; };
const base = { CONSOLE_ORIGIN: "https://console.example", GAME_ORIGINS: "{}", SESSION_PEPPER: "p", CONSOLE_SIGNING_KEY: "k" };
const config = async (extra: object) => (await handleAuth(new Request("https://console.example/auth/config"), { ...base, ...extra } as unknown as Env, Date.now())).json();
const request = (extra: object, body: object) => handleAuth(new Request("https://console.example/auth/request", { method: "POST", headers: { "content-type": "application/json", "x-console": "1" }, body: JSON.stringify(body) }), { ...base, ...extra } as unknown as Env, Date.now());

describe("off", () => {
  test("no settings, or only one of them: no key is offered and every request carries on", async () => {
    for (const env of [{}, { TURNSTILE_SITE_KEY: on.TURNSTILE_SITE_KEY }, { TURNSTILE_SECRET: on.TURNSTILE_SECRET }]) {
      expect(humanCheckKey(env)).toBe("");
      expect(await humanCheckPassed(env, undefined, "1.1.1.1")).toBe(true);
      expect(await config(env)).toEqual({ turnstileSiteKey: "" });
    }
  });
});

describe("on", () => {
  test("the key is offered", async () => { expect(await config(on)).toEqual({ turnstileSiteKey: on.TURNSTILE_SITE_KEY }); });
  test("a code request without a passed check is refused before anything is counted or sent", async () => {
    stub(false);
    const sent: string[] = [];
    for (const extra of [{}, { turnstileToken: "bad" }]) {
      // there is no database in this environment: reaching the counting step would throw
      const r = await request({ ...on, MAILER: async (to: string) => { sent.push(to); } }, { email: "demo1@demo-test.invalid", consent: true, ...extra });
      expect(r.status).toBe(400);
      expect(((await r.json()) as any).error).toBe("human_check");
    }
    expect(sent).toEqual([]);
  });
  test("a passed check carries on; a verify service that cannot be reached does not", async () => {
    stub(true);
    expect(await humanCheckPassed(on, "good", "1.1.1.1")).toBe(true);
    globalThis.fetch = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await humanCheckPassed(on, "good", "1.1.1.1")).toBe(false);
  });
  test("the page rules allow the check and nothing else new", () => {
    const cfg = JSON.parse(readFileSync(join(import.meta.dir, "..", "config/games.json"), "utf8"));
    const text = headersFile(cfg, "live", false);
    expect(text).toContain("script-src 'self' https://challenges.cloudflare.com;");
    expect(text).toContain("frame-src https://challenges.cloudflare.com ");
    expect(lintHeaders(text, false)).toEqual([]);
    expect(lintHeaders(text.replace("script-src 'self'", "script-src 'self' https://other.example"), false).join()).toContain("script-src");
  });
});

describe("the sign-in page box", () => {
  const load = async () => { const { Window } = await import("happy-dom"); const w = new Window(); (globalThis as any).document = w.document; (globalThis as any).Node = w.Node; return { w, humanCheck: (await import("../public/screens/humancheck.js")).humanCheck }; };
  test("not set up: nothing is loaded and no token is asked for", async () => {
    const { w, humanCheck } = await load();
    const c = humanCheck({ doFetch: async () => new Response(JSON.stringify({ turnstileSiteKey: "" })), doc: () => w.document });
    expect(await c.token()).toBe("");
    expect(c.on()).toBe(false);
    expect(w.document.querySelectorAll("script").length).toBe(0);
  });
  test("set up: a slow box is waited for, and its token is used", async () => {
    const { w, humanCheck } = await load();
    let pass: (t: string) => void = () => {};
    const turnstile = { render: (_n: unknown, o: any) => { pass = o.callback; return "w1"; }, reset: () => {} };
    const c = humanCheck({ doFetch: async () => new Response(JSON.stringify({ turnstileSiteKey: on.TURNSTILE_SITE_KEY })), win: () => ({ turnstile }) as any, doc: () => w.document });
    let waited = 0;
    const got = c.token(() => { waited++; });
    await new Promise((r) => setTimeout(r, 30));
    pass("tok");
    expect(await got).toBe("tok");
    expect(waited).toBe(1);
  });
});
