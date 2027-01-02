// Signed out: the sign-in screen is all there is. E-mail (no agree box; a plain button and one line under it that links to the terms, owner 2 Dec 2026; the line's words are decision 40 of 1 Nov, console 0.4.19) -> a code by e-mail (or its one-tap link) -> signed in. No password.
// Kind to slow mail: the Send button is locked while it works, "Send a new code" opens after 30 seconds, the newest e-mail is the one to use, and there is always a way back.
import { el, clear } from "../core/dom.js";
import { button } from "./ui.js";
import { describeField } from "../core/forms.js";
import { keepOptional, readOptional } from "../core/consent.js";
import { HELP_EMAIL } from "../core/errors.js";

/* e-mail ID: the same function as packages/bridge/src/email.ts (a test keeps the two identical). The system reads an address in lower case, so it shows it that way. */
const normEmail = (e) => String(e == null ? "" : e).normalize("NFKC").replace(/\s+/g, "").toLowerCase(); // inner spaces go too (checklist A3)
export const RESEND_AFTER_MS = 30_000;
/* D-24 (owner answer A, 24 Dec 2026): proof without boxes. The version id of the one sentence under the button; the server keeps the same id and text
   (functions/_lib/consent-record.ts, SIGNIN_TEXTS) and records the version, the sha256 of the text and the time. A new wording needs a new id in both places. */
export const SIGNIN_LINE_VERSION = "signin-2026-11-01";
/** sha256 of the sentence as the page shows it, so the server can check it is the text it knows; undefined where the browser cannot hash (the server then uses its own copy of this version) */
export async function shownLine(text) {
  try {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return { v: SIGNIN_LINE_VERSION, sha256: [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("") };
  } catch {
    return { v: SIGNIN_LINE_VERSION };
  }
}
const clock = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");

export function renderSignIn(outlet, ctx) {
  const { api, onSignedIn } = ctx;
  const waitMs = ctx.resendAfterMs ?? RESEND_AFTER_MS;
  const check = ctx.humanCheck || null; // the optional human check (screens/humancheck.js, handed in by boot.js); it shows nothing when not set up
  const msg = el("p", { class: "signmsg", role: "status", "aria-live": "polite" });
  const say = (text, bad) => { msg.textContent = text; msg.classList.toggle("bad", !!bad); };
  const email = el("input", { id: "si-email", type: "email", autocomplete: "email", inputmode: "email", required: true, placeholder: "email", "aria-label": "Your email" });
  const kept = readOptional("cg-email"); if (kept && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(kept)) email.value = kept; // only after you allowed "remember your e-mail" in the cookie banner
  const emailF = describeField(email, "For example: name@company.com");
  const terms = ctx.termsUrl || "#";
  const sendBtn = button("Get your code", { main: true });
  sendBtn.type = "submit";
  const form = el("form", { class: "zform", novalidate: true },
    el("div", { class: "field" }, el("label", { for: "si-email", text: "Your email" }), email, emailF.hint, emailF.err),
    el("p", { class: "hintline", id: "si-note", text: "One code is sent to this address. No password." }),
    sendBtn,
    // 0.4.19 (REG-S1326, decision 40 of 1 Nov): the one tiny line under the button is the approved sentence, word for word the same as the games' sign-in (consent.js). No box to tick, no Accept button.
    el("p", { class: "hintline", id: "si-terms" }, "By continuing, you agree to the ", el("a", { href: terms, target: "_blank", rel: "noopener" }, "Terms and Conditions"), ", ", el("a", { href: terms + "#privacy", target: "_blank", rel: "noopener" }, "Privacy and Data"), ", and ", el("a", { href: terms + "#game-rules", target: "_blank", rel: "noopener" }, "Game rules"), "."));
  const codeBox = el("input", { id: "si-code", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", pattern: "[0-9]{6}", placeholder: "482913", "aria-label": "The 6-digit code" });
  const codeF = describeField(codeBox, "For example: 482913. The 6 digits are in the e-mail the system sent you.");
  const signBtn = button("Sign in", { main: true });
  signBtn.type = "submit";
  const resendBtn = button("Send a new code", { sm: true, onclick: () => send(true) });
  const backBtn = button("Use a different e-mail", { sm: true, onclick: () => { stopTimer(); codeForm.classList.add("hide"); form.classList.remove("hide"); say(""); email.focus(); } });
  const codeForm = el("form", { class: "zform hide", novalidate: true },
    el("div", { class: "field" }, el("label", { for: "si-code", text: "The 6-digit code from your e-mail" }), codeBox, codeF.hint, codeF.err),
    signBtn,
    el("p", { class: "hintline", id: "si-newest", text: "Mail can take a minute. If you ask for more than one, use the newest e-mail: older codes stop working. You can also open the link in the e-mail and press the button there." }),
    el("div", { class: "btns" }, resendBtn, backBtn));

  // D-24: the version and sha256 of the sentence this screen shows, made once, ready long before anyone presses Get your code
  let shown = null;
  shownLine(form.querySelector("#si-terms").textContent).then((s) => { shown = s; });

  let timer = null;
  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
  /** "Send a new code" opens after the wait; until then it says how long is left */
  function lockResend() {
    stopTimer();
    const until = Date.now() + waitMs;
    const tick = () => {
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left <= 0) { resendBtn.disabled = false; resendBtn.textContent = "Send a new code"; stopTimer(); return; }
      resendBtn.disabled = true; resendBtn.textContent = `Send a new code (in ${left} s)`;
    };
    tick(); if (waitMs > 0) timer = setInterval(tick, 1000);
  }

  async function send(again) {
    emailF.clear(); say("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) return emailF.show("Please type your email address, then press Get your code.");
    sendBtn.disabled = true; resendBtn.disabled = true; say("Sending…"); // locked while it works: a second tap would make the first code useless
    // the server records which sentence this page showed under the button (version and sha256 of its text) and when: no box to tick.
    // The hash is made once when the screen is drawn; if it is not ready yet, only the version goes and the server uses its own copy of that text.
    let token = "";
    if (check && check.on() !== false) {
      // the box is waited for, however slow the connection is, so the request is never sent half ready
      token = await check.token(() => say("Please complete the human check shown below."));
      if (token === null) {
        sendBtn.disabled = false; resendBtn.disabled = false;
        return say("The human check did not finish. Please check your internet connection, then press Get your code again.", true);
      }
      say("Sending…");
    }
    const r = token
      ? await api.auth.requestChecked(email.value.trim(), true, shown || { v: SIGNIN_LINE_VERSION }, token)
      : await api.auth.request(email.value.trim(), true, shown || { v: SIGNIN_LINE_VERSION });
    if (check) check.reset(); // one token is good for one request only
    sendBtn.disabled = false;
    if (!r.ok && r.json?.error === "mail_slow") { // the mail service may still deliver this mail and its code works: keep the code box open and make the person wait before asking again (a second mail would replace this code)
      say(""); form.classList.add("hide"); codeForm.classList.remove("hide"); codeBox.focus();
      outlet.querySelector("#si-sent").textContent = `The e-mail to ${normEmail(email.value)} is taking longer than usual and may still arrive. If it does, type its code here. Please wait a minute before asking for another one.`;
      lockResend(); return;
    }
    if (!r.ok) { resendBtn.disabled = false; return say(r.json?.message || "The system could not send the code. Please press Get your code again. If it keeps failing, write to " + HELP_EMAIL + ".", true); }
    if (r.json?.testAddress) { resendBtn.disabled = false; return say("This looks like a test address, so no e-mail can be sent to it. Please type your own email address and press Get your code.", true); } // a code that can never arrive must not be waited for
    say(""); form.classList.add("hide"); codeForm.classList.remove("hide"); codeBox.focus();
    outlet.querySelector("#si-sent").textContent = `${again ? "A new code" : "A code"} is on its way to ${normEmail(email.value)}. It works for ${r.json?.codeMinutes || 30} minutes (until ${clock(r.json?.expiresMs || Date.now() + 30 * 60_000)}).`;
    lockResend();
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); if (!sendBtn.disabled) send(false); });
  codeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (signBtn.disabled) return;
    codeF.clear(); say("");
    if (!/^\d{6}$/.test(codeBox.value.trim())) return codeF.show("The code has 6 digits, for example 482913. Please type all 6 digits from the newest e-mail.");
    signBtn.disabled = true;
    const r = await api.auth.verify(email.value.trim(), codeBox.value.trim());
    signBtn.disabled = false;
    if (!r.ok) return codeF.show(r.json?.message || "That code is not right. Check the newest e-mail and type its 6 digits again, or press Send a new code.");
    stopTimer(); keepOptional("cg-email", normEmail(email.value)); say("Signing you in…");
    await onSignedIn();
  });

  clear(outlet);
  outlet.append(el("div", { class: "wrap" }, el("div", { class: "page signin" }, el("h1", { text: "Sign in" }), el("p", { class: "lead", text: "Use your email. The system sends you a code. There is no password to remember." }), el("p", { id: "si-sent", class: "hintline", role: "status" }), msg, form, codeForm, ...(check ? [check.node] : []))));
}
