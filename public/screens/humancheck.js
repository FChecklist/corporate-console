// Project CORP_TAMBOLA (console). Date 2026-12-30. Purpose: the box of the optional human check on the sign-in screen.
// The server says whether the check is set up (/auth/config). Not set up: this is an empty space, nothing is loaded from anywhere else, and sign-in works as before.
import { el } from "../core/dom.js";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
export const CHECK_WAIT_MS = 90_000; // long on purpose: a slow connection must not be taken for a failure

export function humanCheck({ doFetch = (...a) => fetch(...a), win = () => window, doc = () => document, waitMs = CHECK_WAIT_MS } = {}) {
  const node = el("div", { class: "humancheck" });
  let key = null; // null = not known yet, "" = not set up
  let current = "", widget = null, failed = false, asking = null, loading = null, waiters = [];
  const answer = (v) => { const w = waiters; waiters = []; for (const f of w) f(v); };

  const loadScript = () => (loading = loading || new Promise((ok, no) => {
    if (win().turnstile) return ok();
    const s = doc().createElement("script");
    s.src = SCRIPT; s.async = true; s.onload = () => ok(); s.onerror = () => { loading = null; s.remove(); no(new Error("human check")); };
    doc().head.appendChild(s);
  }));

  async function show() {
    await loadScript();
    if (widget !== null) return;
    widget = win().turnstile.render(node, {
      sitekey: key,
      callback: (t) => { current = t; failed = false; answer(t); },
      "expired-callback": () => { current = ""; },
      "error-callback": () => { current = ""; failed = true; answer(null); },
    });
  }

  function ask() {
    if (asking) return asking;
    asking = (async () => {
      try {
        const r = await doFetch("/auth/config", { credentials: "same-origin", cache: "no-store" });
        const j = await r.json();
        key = (j && j.turnstileSiteKey) || "";
      } catch {
        asking = null; // ask again at the next press; for now the server has the last word
        return false;
      }
      if (key) show().catch(() => {});
      return true;
    })();
    return asking;
  }
  ask();

  return {
    node,
    /** false = certainly not set up; true = set up; null = not known yet */
    on: () => (key === null ? null : key !== ""),
    /** "" = no check needed; a token = passed; null = the check did not finish */
    async token(onWaiting) {
      await ask();
      if (!key) return "";
      try { await show(); } catch { return null; }
      if (current) return current;
      if (failed) { failed = false; try { win().turnstile.reset(widget); } catch { return null; } }
      if (onWaiting) onWaiting();
      return new Promise((done) => {
        const timer = setTimeout(() => done(null), waitMs);
        waiters.push((v) => { clearTimeout(timer); done(v); });
      });
    },
    reset() {
      current = "";
      if (widget !== null) try { win().turnstile.reset(widget); } catch { /* the box may be gone */ }
    },
  };
}
