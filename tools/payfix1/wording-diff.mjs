// PAY-FIX-1 round 13: the payer-visible wording diff between two git refs (audit A12 MAJOR, B12 M1).
// Usage (from the repo root):  node tools/payfix1/wording-diff.mjs [liveRef=d8abc5f16c58] [headRef=HEAD] > docs/payfix1-wording-diff.md
// Reads git objects with `git cat-file -p` (no shell pipes, no working tree). For every changed file under a payer-visible path it lists the
// string literals (JS/TS/MJS: quoted and template literals, comments stripped; HTML: text nodes and alt/title/aria-label/placeholder/value
// attributes; releases.json: userNote and what) that exist in one ref and not the other, as a multiset difference.
// JavaScript literals are listed only when they contain a space (a sentence or a label); identifiers, status codes, paths and type names are not payer words.
// Limits: a string that moves within a file is shown as removed and added; a string that is also used elsewhere in the same file is counted once per occurrence;
// CSS and images carry no words and are listed without strings. Tests, docs, migrations, configs and tools are not payer-visible and are listed by name only.
import { execFileSync } from "node:child_process";

const live = process.argv[2] || "d8abc5f16c58";
const head = process.argv[3] || "HEAD";
const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const blob = (ref, path) => { try { return git("cat-file", "-p", `${ref}:${path}`); } catch { return null; } };
// A sentence matching FORBIDDEN_SENTENCE (phrases like "nothing has been taken" / "nothing was taken", and close variants) is shown as a placeholder. Other forbidden phrases are not covered here.
const FORBIDDEN_SENTENCE = /nothing\s+(has|was)\s+(been\s+)?taken/i;
const safe = (s) => (FORBIDDEN_SENTENCE.test(s) ? "[text omitted: contains a phrase the payment rules forbid]" : s);
const sha = (ref) => git("rev-parse", "--short=12", ref).trim();

const VISIBLE = /^(public\/|packages\/game-pack\/|functions\/|build\.mjs$|seo\.mjs$|releases\.json$)/;
const WORDY = /\.(m?js|ts|html|json)$/;

// A small scanner, not a regex: it walks the source once and keeps the text of each string literal (single, double and template, with
// their escapes as written). Comments and regular-expression literals are skipped, so a regex or a comment never becomes a "word".
function jsStrings(src) {
  const out = [];
  const n = src.length;
  let i = 0, prev = "";
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; prev = " "; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1, s = "";
      while (j < n && src[j] !== c && src[j] !== "\n") { if (src[j] === "\\") { s += src[j] + (src[j + 1] ?? ""); j += 2; } else { s += src[j]; j++; } }
      out.push(s); i = j + 1; prev = c; continue;
    }
    if (c === "`") {
      let j = i + 1, s = "", depth = 0;
      while (j < n && (src[j] !== "`" || depth > 0)) {
        if (src[j] === "\\") { if (depth === 0) s += src[j] + (src[j + 1] ?? ""); j += 2; continue; }
        if (src[j] === "$" && src[j + 1] === "{") { depth++; j += 2; continue; }
        if (src[j] === "}" && depth > 0) { depth--; j++; continue; }
        if (depth === 0) s += src[j];
        j++;
      }
      out.push(s); i = j + 1; prev = "`"; continue;
    }
    // a "/" after an operator, an opening bracket, or at the start is a regular-expression literal: skip it to its closing "/"
    if (c === "/" && (prev === "" || "(,=:[!&|?{};+-*%<>~^".includes(prev))) {
      let j = i + 1, inClass = false;
      while (j < n && src[j] !== "\n") {
        if (src[j] === "\\") { j += 2; continue; }
        if (src[j] === "[") inClass = true; else if (src[j] === "]") inClass = false;
        else if (src[j] === "/" && !inClass) break;
        j++;
      }
      i = j + 1; prev = "/"; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}
function htmlStrings(src) {
  const body = src.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, " ");
  const out = [];
  for (const m of body.matchAll(/>([^<]+)</g)) out.push(m[1]);
  for (const m of body.matchAll(/\s(?:alt|title|aria-label|placeholder|value)="([^"]*)"/gi)) out.push(m[1]);
  return out;
}
function jsonStrings(src) {
  const out = [];
  for (const m of src.matchAll(/"(userNote|what)":\s*"((?:[^"\\]|\\.)*)"/g)) out.push(m[2]);
  return out;
}
const keep = (s) => { const t = s.replace(/\s+/g, " ").trim(); return t.length >= 3 && /[A-Za-z]/.test(t) ? t : null; };
function wordsOf(path, text) {
  if (text == null) return [];
  if (path.endsWith(".html")) return htmlStrings(text).map(keep).filter(Boolean);
  if (path.endsWith(".json")) return jsonStrings(text).map(keep).filter(Boolean);
  // JavaScript: only literals that contain a space (a sentence or a label). Identifiers, codes, paths and type names are not payer words.
  return jsStrings(text).filter((x) => /\s/.test(x.trim())).map(keep).filter(Boolean);
}
function multisetDiff(a, b) {
  const count = (xs) => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) || 0) + 1); return m; };
  const ca = count(a), cb = count(b);
  const removed = [], added = [];
  for (const [k, n] of ca) { const d = n - (cb.get(k) || 0); for (let i = 0; i < d; i++) removed.push(k); }
  for (const [k, n] of cb) { const d = n - (ca.get(k) || 0); for (let i = 0; i < d; i++) added.push(k); }
  return { removed, added };
}

const changed = git("diff", "--name-only", live, head).split("\n").filter(Boolean).sort();
const visible = changed.filter((p) => VISIBLE.test(p));
const notVisible = changed.filter((p) => !VISIBLE.test(p));
const lines = [];
lines.push("# Payer-visible wording: live 0.4.17 to this head");
lines.push("");
lines.push(`Generated by \`tools/payfix1/wording-diff.mjs ${live} ${head}\` (0.4.17 reference = \`${live}\` at ${sha(live)}; the commit that is live is not verified: the repo has no live version.json, and build.mjs:156 writes the commit into version.json at build time; head = \`${head}\` at ${sha(head)}). Do not edit by hand; regenerate.`);
lines.push("");
lines.push("Every file that differs between the two refs and lies under a payer-visible path is listed below, with the string literals that were removed and added. A file with no word change is listed as such. The method and its limits are in the header of `tools/payfix1/wording-diff.mjs`.");
lines.push("");
let totalRemoved = 0, totalAdded = 0, wordFiles = 0;
const body = [];
for (const path of visible) {
  const a = WORDY.test(path) ? wordsOf(path, blob(live, path)) : [];
  const b = WORDY.test(path) ? wordsOf(path, blob(head, path)) : [];
  const { removed, added } = multisetDiff(a, b);
  totalRemoved += removed.length; totalAdded += added.length;
  const status = blob(live, path) == null ? "new file" : blob(head, path) == null ? "deleted" : "changed";
  body.push(`## \`${path}\` (${status})`);
  if (!removed.length && !added.length) { body.push("No payer-visible words changed (code or markup only)."); body.push(""); continue; }
  wordFiles++;
  body.push(`Removed (${removed.length}):`);
  for (const r of removed) body.push(`- "${safe(r).replace(/\|/g, "\\|")}"`);
  body.push(`Added (${added.length}):`);
  for (const x of added) body.push(`- "${safe(x).replace(/\|/g, "\\|")}"`);
  body.push("");
}
lines.push(`Summary: ${visible.length} payer-visible files changed; ${wordFiles} of them change words; ${totalRemoved} string literals removed and ${totalAdded} added.`);
lines.push("");
lines.push(...body);
lines.push("## Changed files that are not payer-visible (words not diffed)");
lines.push("");
for (const p of notVisible) lines.push(`- \`${p}\``);
lines.push("");
process.stdout.write(lines.join("\n"));
