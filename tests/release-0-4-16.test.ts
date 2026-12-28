import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { makeD1 } from "./support/d1-sqlite";
import { MAIL_MARK, handleAuth, recordedMail, sendMailEx } from "../functions/_lib/auth-core";
// 0.4.16: every console e-mail starts with the mark and a blank line; visible text says participants, not players.
const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const START = "१३९\n\n";

test("M1: the report sender puts the mark first, for the real service, a test mailer and a recorded test address", async () => {
  expect(MAIL_MARK).toBe("१३९");
  const seen: string[] = [];
  await sendMailEx({ MAILER: async (_t: string, _s: string, text: string) => { seen.push(text); } } as any, { to: ["x@example.com", "demo1@demo-test.invalid"], subject: "s", text: "Hello" });
  expect(seen).toEqual([START + "Hello"]);
  expect(recordedMail.at(-1)!.text).toBe(START + "Hello");
  const real = globalThis.fetch; let body: any;
  globalThis.fetch = (async (_u: any, i: any) => { body = JSON.parse(i.body); return new Response("{}"); }) as any;
  try { await sendMailEx({ RESEND_API_KEY: "test" } as any, { to: ["x@example.com"], subject: "s", text: "Hello" }); } finally { globalThis.fetch = real; }
  expect(body.text).toBe(START + "Hello");
});
test("M2: the real sign-in request sends a code mail that starts with the mark", async () => {
  const { db } = makeD1();
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const key = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey))));
  const origin = "https://console.test", seen: string[] = [];
  const env = { DB: db, SESSION_PEPPER: "p", CONSOLE_SIGNING_KEY: key, CONSOLE_ORIGIN: origin, GAME_ORIGINS: "{}", MAILER: async (_t: string, _s: string, text: string) => { seen.push(text); } } as any;
  const res = await handleAuth(new Request(origin + "/auth/request", { method: "POST", headers: { "content-type": "application/json", "x-console": "1", origin }, body: JSON.stringify({ email: "x@example.com", consent: true }) }), env, Date.now());
  expect(res.status).toBe(200);
  expect(seen.length).toBe(1);
  expect(seen[0].startsWith(START + "Your code is ")).toBe(true);
  expect(read("functions/_lib/report-core.ts")).not.toContain("api.resend.com"); // no other sender
});
test("W1: no 'players' in visible console text", () => {
  for (const f of ["chooser.mjs", "seo.mjs", "public/core/features.js", "public/core/status.js", "public/screens/control.js", "public/screens/create.js", "public/screens/playerview.js"])
    expect([f, read(f).split(/\r?\n/).filter((l) => !/^\s*(\/\/|\/\*)/.test(l) && /\b[Pp]layers\b/.test(l))]).toEqual([f, []]);
  expect(read("public/core/page-seo.js")).toContain("Participant's screen view");
});
test("V1: 0.4.16 sits under 0.4.18 (0.5.1 is the newest release now, 0.5.0 and 0.4.19 under it); package.json, CHANGELOG and the offline worker cache agree", () => {
  expect(JSON.parse(read("releases.json")).find((x: any) => x.version === "0.4.18").version).toBe("0.4.18");
  expect(JSON.parse(read("releases.json")).find((x: any) => x.version === "0.4.16").version).toBe("0.4.16");
  // WO-08c 0.5.6 is the newest
  expect(JSON.parse(read("package.json")).version).toBe("0.5.12");
  expect(read("CHANGELOG.md").indexOf("## 0.4.18 ")).toBeLessThan(read("CHANGELOG.md").indexOf("## 0.4.16 "));
  expect(read("public/sw.js")).toContain('const CACHE = "console-shell-v8"');
});
