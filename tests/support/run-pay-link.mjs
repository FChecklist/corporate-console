// Runs the shipped public/pay-link.js against a stub page in its own process (so no global of the test run is touched) and prints what the page showed, as JSON.
// usage: bun tests/support/run-pay-link.mjs <kept e-mail or "-"> ; the import of the version line is swapped for a no-op, everything else is the shipped file.
import { Window } from "happy-dom";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const kept = process.argv[2] && process.argv[2] !== "-" ? process.argv[2] : null;
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = readFileSync(join(root, "public/pay-link.js"), "utf8").replace(/^import \{ showVersion \} from "\/core\/version\.js";/, "const showVersion = () => {};");
const dir = mkdtempSync(join(tmpdir(), "paylink-")); const file = join(dir, "pay-link.mjs"); writeFileSync(file, src);
const w = new Window({ url: "https://console.test/pay/" + "T".repeat(40) });
w.document.body.innerHTML = `<h1 id="title"></h1><p id="msg"></p><p id="due"></p><p id="mailrow" hidden><input id="mail" type="email"><span id="mail-err" class="hide"></span></p><button id="go" hidden></button><button id="retry" hidden></button>`;
if (kept) w.sessionStorage.setItem("cg-pay-email", kept);
Object.assign(globalThis, { window: w, document: w.document, location: w.location, sessionStorage: w.sessionStorage, fetch: async () => new Response(JSON.stringify(process.argv[3] ? JSON.parse(process.argv[3]) : { ok: true, covered: false, gameName: "WAIT party", due: { currency: "INR", amountMinor: 349900 } }), { status: 200 }) }); // argv[3]: the info answer to serve (0.4.14 tests pass the real server's covered shapes)
await import(pathToFileURL(file).href);
const $ = (id) => w.document.getElementById(id);
for (let i = 0; i < 100 && $("mailrow").hidden && $("title").textContent === ""; i++) await new Promise((r) => setTimeout(r, 20));
console.log(JSON.stringify({ shown: !$("mailrow").hidden, mail: $("mail").value, left: w.sessionStorage.getItem("cg-pay-email"), title: $("title").textContent, due: $("due").textContent, msg: $("msg").textContent, goShown: !$("go").hidden }));
process.exit(0);
