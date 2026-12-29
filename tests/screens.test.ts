// FALSIFIED BY: screens-home-has-input, screens-mislabel-status, screens-delete-hidden, screens-signin-no-consent, screens-home-fourth-door, screens-create-no-soon-tile, screens-create-account-everywhere, screens-billing-hides-slow, screens-close-before-answers, screens-preview-always, screens-handoff-foreign-address, billing-payee-changed, screens-invoice-any-address
// All six screens (sign in, Home, My games, Create, Billing, Account) plus the Player's screen view run in a DOM against the real sign-in service and five fake games.
import { test, expect, setDefaultTimeout, beforeAll, afterAll } from "bun:test";
import { FLAGS } from "../public/core/flags.js";
// This file tests the payment-LINK path, taken when the console's payment screen is switched off (core/flags.js). The screen itself and the
// route to it (switched on since 0.5.18) are tested in pay-screen-p7.test.ts.
beforeAll(() => { FLAGS.payScreen = false; });
afterAll(() => { FLAGS.payScreen = true; });
import { Window } from "happy-dom";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { world, spies } from "./support/world";
import { emailHash } from "../tools/fake-game/server.mjs";

setDefaultTimeout(90_000);
const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, { window: win, document: win.document, HashChangeEvent: win.HashChangeEvent, Event: win.Event, location: win.location, alert: () => {}, innerWidth: 1280 });
const { renderSignIn } = await import("../public/screens/signin.js");
const { renderHome } = await import("../public/screens/home.js");
const { renderMyGames, filterGames } = await import("../public/screens/mygames.js");
const { renderCreate } = await import("../public/screens/create.js");
const { renderBilling, NO_REFUND } = await import("../public/screens/billing.js");
const { renderAccount } = await import("../public/screens/account.js");
const { renderPlayerView, PREVIEW_LABEL } = await import("../public/screens/playerview.js");
const { STATUS_TEXT } = await import("../public/screens/ui.js");

const ctxOf = (w: any, extra: any = {}) => ({ api: w.api, games: w.games, names: Object.fromEntries(w.games.map((g: any) => [g.id, g.name])), colors: Object.fromEntries(w.games.map((g: any) => [g.id, g.accent])), email: "demo5@demo-test.invalid", ...extra });
const fresh = () => { const o = document.createElement("div"); document.body.replaceChildren(o); return o; };
const until = async (f: () => boolean, ms = 60000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error("timed out waiting"); await new Promise((r) => setTimeout(r, 30)); } };
const click = (n: Element | null | undefined) => (n as any).click();
const byText = (root: ParentNode, sel: string, text: string) => [...root.querySelectorAll(sel)].find((n: any) => n.textContent.trim() === text) as any;

test("signed out: only the sign-in form; there is no agree box; the code form appears after the mail is sent; a right code signs in", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    const o = fresh(); let signed = 0;
    renderSignIn(o, ctxOf(w, { onSignedIn: async () => { signed++; } }));
    expect(o.querySelector("nav,.top,.tabbar")).toBe(null);
    const email = o.querySelector("#si-email") as any;
    const submit = (f: Element) => f.dispatchEvent(new win.Event("submit", { cancelable: true, bubbles: true }));
    const forms = o.querySelectorAll("form"); const form = forms[0]!, codeForm = forms[1]!;
    email.value = "demo5@demo-test.invalid";
    expect(o.querySelector("#si-consent")).toBe(null); // 0.4.4: no agree box at all, only a link line to the terms
    submit(form);
    await until(() => !codeForm.classList.contains("hide"));
    expect(w.mails.length).toBe(1);
    expect(o.querySelector("#si-sent")!.textContent).toContain("demo5@demo-test.invalid");
    (o.querySelector("#si-code") as any).value = "000000"; submit(codeForm);
    await until(() => /not right|run out/.test(o.querySelector("#si-code-err")!.textContent || ""));
    expect(signed).toBe(0);
    (o.querySelector("#si-code") as any).value = /code is (\d{6})/.exec(w.mails[0]!)![1]; submit(codeForm);
    await until(() => signed === 1);
  } finally { w.stop(); }
});

test("Home: Your next game, a short To do list and one big Create a new game button, NO input of any kind; a game that is slow is named", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh();
    await renderHome(o, ctxOf(w));
    expect([...o.querySelectorAll("a.createbig, .createbig a")].map((t: any) => [t.textContent, t.getAttribute("href")])).toEqual([["Create a new game", "#/create"]]);
    expect(o.querySelectorAll("input, textarea, select").length).toBe(0);
    const attn = [...o.querySelectorAll('section[aria-labelledby="h-attn"] .row')].map((r: any) => r.textContent);
    expect(attn.length).toBeLessThanOrEqual(3); // at most three things to do
    expect(attn.some((t: string) => /Waiting for payment/.test(t))).toBe(true);
    expect(attn.some((t: string) => /Invitation/.test(t))).toBe(true);
    expect(o.querySelector(".nextcard")!.dataset.eid).toBe("PLAY001"); // the live game is Your next game
    expect(o.textContent).toContain("Tic-Tac-Toe is slow, try again."); // the one game that is down is named; the rest still show
  } finally { w.stop(); }
});

test("Home: with nothing to show there is no next game and no To do list, only the big Create button and one calm first-game line", async () => {
  const api: any = { listGames: async () => ({ rows: [], failed: [] }) };
  const o = fresh();
  await renderHome(o, { api, names: {}, colors: {}, email: "demo6@demo-test.invalid" });
  expect([...o.querySelector("#home-strips")!.children].map((c: any) => c.id)).toEqual(["first-game"]);
  expect(o.querySelectorAll(".createbig a").length).toBe(1);
});

test("Home: an invitation is accepted or declined with one tap, and the row goes away", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh();
    await renderHome(o, ctxOf(w));
    const inv = [...o.querySelectorAll(".row")].find((r: any) => /Invitation/.test(r.textContent)) as any;
    expect(inv).toBeTruthy();
    const eid = inv.dataset.eid, game = inv.dataset.game;
    click(byText(inv, "button", "Say yes")); // 0.4.19: the button says Say yes, never Accept
    await until(() => !o.querySelector(`.row[data-eid="${eid}"][data-game="${game}"]`));
    expect(w.states[game].roles.some((r: any) => r.eid === eid && r.state === "accepted")).toBe(true);
    expect(w.api.vault.all().some((k: any) => k.game === game && k.eid === eid)).toBe(true); // the helper key for that one game
  } finally { w.stop(); }
});

test("My games: the seven status words are exactly the console's, each card has a role chip, drafts show Delete draft (with a Yes/No), others do not", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    w.games.find((g: any) => g.id === "tambola").approvals = ["cohost-link", "family-link", "open-link"]; // Corporate Tambola does these
    w.games.find((g: any) => g.id === "tambola").name = "Corporate Tambola";
    const o = fresh();
    await renderMyGames(o, ctxOf(w));
    const cards = [...o.querySelectorAll(".gcard")] as any[];
    expect(cards.length).toBeGreaterThan(3); // 0.4.12: the next game is a big card and completed games are one line each, so fewer .gcard cards
    const tam = cards.filter((c) => c.dataset.game === "tambola");
    const word = (eid: string) => (o.querySelector(`[data-game="tambola"][data-eid="${eid}"] .statusword`) as any)?.textContent; // one plain status word on every card that is not a completed line
    expect(word("DRAFT01")).toBe("Draft"); expect(word("WAIT001")).toBe("Payment waiting"); expect(word("READY01")).toBe("Ready"); expect(word("PLAY001")).toBe("Live");
    expect(o.querySelector('[data-section="mg-h-done"] [data-eid="NOST001"]')).toBe(null); // a game that did not start is not a completed one
    for (const e of ["DONE001", "CANC001"]) expect([e, o.querySelector(`[data-section="mg-h-done"] .doneline[data-eid="${e}"]`) !== null]).toEqual([e, true]); // completed ones are one line, last
    const longChip = (eid: string) => (o.querySelector(`.gcard[data-game="tambola"][data-eid="${eid}"] .chip[data-status]`) as any)?.textContent; // the long words live in Details
    expect(longChip("DRAFT01")).toBe("Draft");
    expect(Object.values(STATUS_TEXT)).toEqual(["Draft", "Waiting for payment", "Ready", "Playing now", "Finished", "Cancelled", "Did not start"]); // the console's own words are kept for the filters
    for (const c of cards) expect(c.querySelector(".role")!.textContent).toMatch(/^(Organizer|Host|Co-host)$/);
    for (const c of cards) { // the Game ID, the role line, and (unless it is an invitation) ONE pill with its plain banner
      expect(c.querySelector(".gid")!.textContent).toBe("Game ID " + c.dataset.eid);
      expect(c.querySelector(".who")!.textContent.length).toBeGreaterThan(20);
      if (!c.querySelector(".chip.ready")) { expect(c.querySelectorAll(".chip[data-status]").length).toBe(1); expect(c.querySelector(".banner2")!.textContent.length).toBeGreaterThan(20); }
    }
    expect(o.querySelector("#approval-note")!.textContent).toContain("comes in with nothing else");
    expect(o.querySelector("#approval-note")!.textContent).toContain("Corporate Tambola:");
    const names = (eid: string) => [...tam.find((c) => c.dataset.eid === eid).querySelectorAll("button, a.btn")].map((b: any) => b.textContent);
    expect(names("DRAFT01")).toEqual(["Open", "Publish", "See what participants see", "Make a copy", "Delete draft"]);
    expect(names("READY01")).toEqual(["Open control room", "See what participants see", "Make a copy"]);
    expect(tam.find((c) => c.dataset.eid === "BOBS001").querySelector(".role")!.textContent).toBe("Host");
    expect(names("BOBS001")).toEqual(["Open control room", "See what participants see"]); // a Host cannot copy the organizer's game
    expect(tam.find((c) => c.dataset.eid === "BOBS001").textContent).toContain("Invited by Bob Industries");
    expect(o.textContent).toContain("Tic-Tac-Toe is slow, try again.");
  } finally { w.stop(); }
});

test("My games: Delete draft asks Yes/No first, then really deletes in the game; the filters show Next and Current, Completed or Draft only", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh();
    await renderMyGames(o, ctxOf(w));
    const eids = () => [...o.querySelectorAll(".gcard")].map((c: any) => c.dataset.game + "/" + c.dataset.eid);
    const card = () => o.querySelector('[data-eid="DRAFT01"][data-game="tambola"]') as any;
    click(byText(card(), "button", "Delete draft"));
    await until(() => !!card().querySelector(".confirm"));
    click(byText(card(), "button", "No"));
    await until(() => !card().querySelector(".confirm"));
    expect(w.states.tambola.games.some((g: any) => g.eid === "DRAFT01")).toBe(true); // No changed nothing
    click(byText(card(), "button", "Delete draft"));
    await until(() => !!card().querySelector(".confirm"));
    click(byText(card(), "button", "Yes, delete"));
    await until(() => !eids().includes("tambola/DRAFT01"));
    expect(w.states.tambola.games.some((g: any) => g.eid === "DRAFT01")).toBe(false);
    const pick = (v: string) => { const i = [...o.querySelectorAll('input[name="mf"]')].find((x: any) => x.value === v) as any; i.checked = true; i.dispatchEvent(new win.Event("change", { bubbles: true })); };
    pick("completed");
    await until(() => o.querySelectorAll(".doneline").length > 0 && o.querySelectorAll(".gcard, .nextcard").length === 0);
    pick("next");
    await until(() => o.querySelectorAll(".doneline").length === 0 && o.querySelectorAll(".nextcard").length === 1);
    pick("draft");
    await until(() => o.querySelectorAll(".gcard").length > 0 && [...o.querySelectorAll(".gcard")].every((c: any) => c.dataset.group === "draft") && o.querySelectorAll(".nextcard").length === 0);
    const g = (status: string) => ({ status });
    expect(filterGames([g("draft"), g("finished"), g("playing"), g("cancelled")], "next").map((x: any) => x.status)).toEqual(["playing"]);
    expect(filterGames([g("draft"), g("finished"), g("playing"), g("cancelled")], "draft").map((x: any) => x.status)).toEqual(["draft"]);
    expect(filterGames([g("draft"), g("finished"), g("playing"), g("cancelled")], "completed").map((x: any) => x.status)).toEqual(["finished", "cancelled"]);
  } finally { w.stop(); }
});

test("My games: Open hands over to the game's own sign-in address and nowhere else", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh(); const went: string[] = [];
    await renderMyGames(o, ctxOf(w, { go: (u: string) => went.push(u) }));
    click(byText(o.querySelector('[data-eid="READY01"][data-game="tambola"]')!, "button", "Open control room"));
    await until(() => went.length === 1);
    expect(went[0]).toMatch(new RegExp("^" + w.states.tambola.origin.replace(/[.]/g, "\\.") + "/signin\\.html\\?t=[0-9a-f]{48}&go=console&e=READY01(&to=organizer)?$"));
    // a game that answers with an address that is not its own is refused: the page never goes there
    w.states.bingo.origin = "https://evil.example";
    const bad = await w.api.handoff("bingo", { eid: "READY01", target: "organizer" });
    expect(bad).toEqual({ ok: false, error: "wrong-address" });
  } finally { w.stop(); }
});

test("Create: a radio card only for games that are live; a game in test mode or not built is not shown at all (0.4.19, rule C7: no 'soon' tile); the chosen game shows the game's own price line", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh();
    await renderCreate(o, ctxOf(w));
    const cards = [...o.querySelectorAll(".gamecard")] as any[];
    expect(cards.map((t) => t.dataset.game)).toEqual(["tambola", "bingo", "tictactoe", "snakesladders", "luckbychance"]); // 0.4.12: radio cards (the owner's order first); a game not live has no card
    for (const c of cards) expect([c.querySelectorAll('input[type="radio"]').length, c.querySelectorAll("img").length]).toEqual([1, 1]);
    expect([...o.querySelectorAll(".gamepick-form button")].map((b: any) => [b.textContent, b.disabled])).toEqual([["Continue", true], ["Free up to 10 people", true]]); // nothing chosen: nothing to press
    // 0.4.19: the game that is not built (luckydraw in this fake world) has no tile and nothing says "soon"
    expect(o.querySelectorAll(".tile, .soonword").length).toBe(0);
    expect(o.querySelector('[data-game="luckydraw"]')).toBe(null);
    expect(o.textContent).not.toMatch(/coming soon|opening soon/i);
    // games still in test mode: not shown either
    const o2 = fresh();
    const games2 = w.games.map((g: any) => (["tictactoe", "snakesladders", "luckbychance"].includes(g.id) ? { ...g, ready: false, status: "opening" } : g));
    await renderCreate(o2, ctxOf(w, { games: games2 }));
    expect(o2.querySelectorAll(".tile, .soonword").length).toBe(0);
    expect(o2.textContent).not.toMatch(/coming soon|opening soon/i);
    expect([...o2.querySelectorAll(".gamecard")].map((t: any) => t.dataset.game)).toEqual(["tambola", "bingo"]);
    await until(() => !!(o.querySelector('[data-price="tambola"]') as any).textContent);
    expect((o.querySelector('[data-price="tambola"]') as any).textContent).toBe("From ₹2,399 for up to 100 people, one game. Free up to 10 people.");
  } finally { w.stop(); }
});

test("Create: Continue hands over to the chosen game's Step 1 (target new) and makes an account ONLY in that game, only the first time", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn("demo12@demo-test.invalid"); await w.api.connect();
    expect(w.api.vault.size).toBe(0); // a brand-new person has no key anywhere
    const o = fresh(); const went: string[] = [];
    await renderCreate(o, ctxOf(w, { go: (u: string) => went.push(u), email: "demo12@demo-test.invalid" }));
    click(o.querySelector('input[value="tambola"]')!); click(byText(o, "button", "Continue")); // 0.4.12: choose the game (radio), then Continue
    await until(() => went.length === 1);
    expect(went[0]).toBe(w.states.tambola.origin + "/signin.html?t=" + /t=([0-9a-f]{48})/.exec(went[0])![1] + "&go=console&e=_new_");
    const me = await emailHash("demo12@demo-test.invalid");
    expect(w.states.tambola.people.has(me)).toBe(true); // the account exists in Tambola
    for (const g of ["bingo", "tictactoe", "snakesladders", "luckbychance"]) expect([g, w.states[g].people.has(me)]).toEqual([g, false]); // and in no other game
    expect(w.api.vault.all().map((k: any) => k.game)).toEqual(["tambola"]);
    // the second time no new account is made
    const sessions = () => w.states.tambola.calls.filter((c: string) => c === "POST /api/console/session").length;
    const before = sessions();
    click(o.querySelector('input[value="tambola"]')!); click(byText(o, "button", "Continue")); // 0.4.12: choose the game (radio), then Continue
    await until(() => went.length === 2);
    expect(sessions()).toBe(before);
  } finally { w.stop(); }
});

test("Billing: To pay, Paid and Your credit; the no-refund sentence once; a slow game is named while the others still show", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh(); const went: string[] = [];
    await renderBilling(o, ctxOf(w, { go: (u: string) => went.push(u) }));
    expect([...o.querySelectorAll("h2.sechead")].map((h: any) => h.textContent)).toEqual(["To pay", "Paid", "Your credit"]);
    expect(o.textContent!.split(NO_REFUND).length - 1).toBe(1);
    expect(o.querySelectorAll("#bill-topay li").length).toBeGreaterThan(0);
    expect(o.querySelectorAll("#bill-paid li").length).toBeGreaterThan(0);
    expect(o.querySelector("#bill-paid")!.textContent).toContain("₹2,399");
    expect(o.querySelector("#bill-paid a")!.getAttribute("href")).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/api\/invoice\/inv_/);
    expect(o.querySelector("#bill-credit")!.textContent).toMatch(/₹[\d,]+/);
    expect(o.textContent).toContain("Tic-Tac-Toe is slow, try again.");
    click(byText(o.querySelector("#bill-topay li")!, "button", "Pay"));
    await until(() => !!document.querySelector(".toast")); // 0.4.11: Pay is the console's own payment page (this fake world's console has no pay routes, so it says so calmly); it is never a hand-over to a game
    expect(went).toEqual([]);
  } finally { w.stop(); }
});

test("Account: Sign out and Sign out on every device end the keys and call back; Close my account asks Yes/No", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    expect(w.api.vault.size).toBeGreaterThan(0);
    const o = fresh(); let out = 0;
    await renderAccount(o, ctxOf(w, { onSignedOut: () => { out++; } }));
    expect(o.querySelector("#acct-email")!.textContent).toBe("demo5@demo-test.invalid");
    expect([...o.querySelectorAll("button")].map((b: any) => b.textContent)).toEqual(["Sign out", "Sign out on every device", "Download your payments first (CSV)", "Close your account"]);
    click(byText(o, "button", "Sign out"));
    await until(() => out === 1);
    expect(w.api.vault.size).toBe(0);
    expect((await w.api.auth.me()).json.signedIn).toBe(false);
  } finally { w.stop(); }
});

test("Close my account: every game is asked first; one that does not answer is named, NOTHING is deleted and the person stays signed in; when all answer the account is closed", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh(); let out = 0;
    await renderAccount(o, ctxOf(w, { onSignedOut: () => { out++; } }));
    const closeAll = async () => { click(byText(o, "button", "Close your account")); await until(() => !!o.querySelector(".confirm")); click(byText(o, "button", "Yes, close it")); };
    await closeAll();
    await until(() => /did not answer/.test(o.querySelector(".signmsg")!.textContent || ""));
    expect(o.querySelector(".signmsg")!.textContent).toContain("Tic-Tac-Toe");
    expect(out).toBe(0);
    expect((await w.api.auth.me()).json.signedIn).toBe(true); // still signed in
    w.states.tictactoe.persona = "normal"; // the game comes back
    await w.api.connect();
    await closeAll();
    await until(() => out === 1);
    expect((await w.api.auth.me()).json.signedIn).toBe(false);
    for (const id of ["tambola", "bingo", "tictactoe", "snakesladders", "luckbychance"]) expect([id, w.states[id].calls.includes("POST /api/console/purge-email")]).toEqual([id, true]);
  } finally { w.stop(); }
});

test("Player's screen view: shows the game's own preview address in a frame, with the exact label, and only for a game that can show it", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh();
    await renderPlayerView(o, ctxOf(w), "tambola", "READY01");
    await until(() => !!o.querySelector("iframe"));
    expect(o.querySelector("#pv-label")!.textContent).toBe(PREVIEW_LABEL);
    expect(PREVIEW_LABEL).toBe("Preview only. This is not a game.");
    const src = o.querySelector("iframe")!.getAttribute("src")!;
    expect(src.startsWith(w.states.tambola.origin + "/screenview/READY01?t=")).toBe(true);
    expect([...o.querySelectorAll('input[name="pv"]')].map((i: any) => i.value)).toEqual(["laptop", "phone"]);
    const phone = [...o.querySelectorAll('input[name="pv"]')].find((i: any) => i.value === "phone") as any;
    phone.checked = true; phone.dispatchEvent(new win.Event("change", { bubbles: true }));
    await until(() => !!o.querySelector(".pvbox.phone"));
    // a game without the feature shows a calm note and no frame
    w.states.tambola.persona = "old";
    const before = w.states.tambola.calls.filter((c: string) => c === "POST /api/console/preview").length;
    const o2 = fresh();
    await renderPlayerView(o2, ctxOf(w), "tambola", "READY01");
    await until(() => !!o2.querySelector(".calmempty"));
    expect(o2.querySelector("iframe")).toBe(null);
    expect(o2.querySelector(".calmempty")!.textContent).toContain("This game cannot show that yet."); // said from what the game announced, before any preview is asked for
    expect(w.states.tambola.calls.filter((c: string) => c === "POST /api/console/preview").length).toBe(before); // no preview request was even made
  } finally { w.stop(); }
});

test("no screen, copy file or page of the console uses the banned word, 'Retire a key' or an 'Ideas to improve' box", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(js|html|json|css|webmanifest)$/.test(n) && !/^gamesbar\./.test(n)) files.push(p); } };
  walk(join(import.meta.dir, "../public"));
  for (const f of files) { const t = readFileSync(f, "utf8"); expect([f, /private/i.test(t.replace(/privacy/gi, ""))]).toEqual([f, false]); expect([f, /Retire a key|Ideas to improve/i.test(t)]).toEqual([f, false]); }
});

test("payments: the console says once that IT Services by Rajat Agarwal takes the payment through Razorpay; no other payee or gateway exists anywhere in the console and it never talks to Razorpay itself", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    const o = fresh();
    await renderBilling(o, ctxOf(w));
    expect(o.querySelector("#bill-payee")!.textContent).toBe("Payment is taken by IT Services by Rajat Agarwal through Razorpay. Invoices and receipts name IT Services by Rajat Agarwal as the seller.");
    expect(o.textContent!.split("IT Services by Rajat Agarwal through Razorpay").length - 1).toBe(1);
  } finally { w.stop(); }
  const files: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(js|html|json|css|webmanifest)$/.test(n) && !/^gamesbar\./.test(n)) files.push(p); } };
  walk(join(import.meta.dir, "../public"));
  for (const f of files) {
    const t = readFileSync(f, "utf8");
    expect([f, /stripe|paypal|paytm|phonepe|cashfree|payu|gpay|google pay|braintree|square/i.test(t)]).toEqual([f, false]); // no other gateway or payee
    if (!f.endsWith("billing.js")) expect([f, /razorpay/i.test(t)]).toEqual([f, false]); // the word appears only in the one sentence
    expect([f, /checkout\.razorpay|api\.razorpay|rzp_/i.test(t)]).toEqual([f, false]); // the console never opens or calls the gateway
  }
  const headers = readFileSync(join(import.meta.dir, "../build.mjs"), "utf8");
  expect(/razorpay/i.test(headers)).toBe(false); // and the page's policy lists no payment origin
});

test("sign-in: a wrong code is told on the code step itself (the message is outside the hidden form) and there is a way back to change the e-mail", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    const o = fresh();
    renderSignIn(o, ctxOf(w, { onSignedIn: async () => {} }));
    const submit = (f: Element) => f.dispatchEvent(new win.Event("submit", { cancelable: true, bubbles: true }));
    const forms = o.querySelectorAll("form"); const form = forms[0]!, codeForm = forms[1]!;
    (o.querySelector("#si-email") as any).value = "demo5@demo-test.invalid"; submit(form);
    await until(() => !codeForm.classList.contains("hide"));
    (o.querySelector("#si-code") as any).value = "000000"; submit(codeForm);
    await until(() => /not right|run out/.test(o.querySelector("#si-code-err")!.textContent || ""));
    expect(form.contains(o.querySelector(".signmsg"))).toBe(false);
    expect(codeForm.contains(o.querySelector(".signmsg"))).toBe(false);
    expect(codeForm.contains(o.querySelector("#si-code-err"))).toBe(true); // the wrong-code line sits right under the code box, on the visible step
    click(byText(codeForm, "button", "Use a different e-mail"));
    expect(form.classList.contains("hide")).toBe(false);
    expect(codeForm.classList.contains("hide")).toBe(true);
  } finally { w.stop(); }
});

test("Billing: an invoice link that is not an invoice path of the game's own address is not shown", async () => {
  const w = await world({ slowMs: 0 }); spies();
  try {
    await w.signIn(); await w.api.connect();
    w.states.tambola.billing.forEach((b: any) => { if (b.invoice) b.invoice = "@evil.example/x"; });
    const o = fresh();
    await renderBilling(o, ctxOf(w));
    expect([...o.querySelectorAll("#bill-paid a")].some((a: any) => /evil/.test(a.getAttribute("href")))).toBe(false);
  } finally { w.stop(); }
});
