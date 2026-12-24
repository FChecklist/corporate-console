// FALSIFIED BY: c057-publish-box-back
// CORP_TAMBOLA / console 0.5.7 / WO-09. Owner decision D-24: no tick box on publish.
// The sentence below is a test placeholder, not legal text: each game supplies its own approved words.
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../packages/game-pack/zc-flow.js", import.meta.url), "utf8");
const TEXT = "Test sentence shown above Publish.";
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

test("REG-S1327: a game with a publishLine renders publish with no tick box and no Accept button, and sends the version and sha256 of the line shown, nothing more about the person", async () => {
  const posted: any[] = [];
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=E1" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZFLOW_GAME = { publishLine: { v: "publish-test-1", text: TEXT } };
  // the game's own box maker is present and must not be used
  win.CBConsent = { wire: () => posted.push(["wire"]), html: () => '<input type="checkbox">', payload: () => ({ boxes: ["A"] }) };
  win.sessionStorage.setItem("ctz-org", "x");
  const fetchFake = async (u: string, o: any = {}) => { if (o.method === "POST") posted.push(["post", u, JSON.parse(o.body)]); return { ok: true, json: async () => ({ ok: true, paid: false }) }; };
  new Function("window", "document", "location", "fetch", "sessionStorage", src)(win, win.document, win.location, fetchFake, win.sessionStorage);
  const F = win.ZFLOW, d = win.document;
  for (const n of [1, 2, 3, 4]) F.state.done[n] = true;
  F.state.open = 5; F.state.eid = "E1"; F.draw();
  expect(d.getElementById("zf-terms").textContent).toBe(TEXT);
  expect(d.querySelectorAll('input[type="checkbox"]').length).toBe(0);
  expect([...d.querySelectorAll("button")].some((b: any) => /accept|agree/i.test(b.textContent))).toBe(false);
  expect(d.getElementById("zf-publish").disabled).toBe(false);
  const em = d.getElementById("zf-pemail"); em.value = "demo11@demo-test.invalid"; em.dispatchEvent(new win.Event("input"));
  const ph = d.getElementById("zf-pphone"); ph.value = "98765 43210"; ph.dispatchEvent(new win.Event("input"));
  d.getElementById("zf-publish").click();
  await new Promise((r) => setTimeout(r, 60));
  expect(posted.map((x) => x[0])).toEqual(["post"]);
  expect(posted[0][2].consent).toEqual({ v: "publish-test-1", sha256: await sha(TEXT) });
});
