// The Moneypenny Help chat (REG-S0517, S0520, S0526): the chat is Moneypenny's own; the console only loads it by one script tag.
// One switch: FLAGS.helpChat (on since 29 Dec 2026). Only a signed-in organizer's screens call this: never a player's screen and never the payee's page.
import { FLAGS } from "./flags.js";

export const CHAT_HOST = "https://moneypenny.corporatetambola.com";
export const CHAT_SRC = CHAT_HOST + "/mpc/mpc-embed.js";

export function mountChat({ signedIn, on = FLAGS.helpChat, doc = document, win = window }) {
  if (!on || !signedIn() || doc.getElementById("mpc-loader")) return false;
  // the chat reads this: the role is empty for anyone who is not signed in, and it then does not start
  win.MPC_CONFIG = { enabled: true, site: "console", role: () => (signedIn() ? "organizer" : ""), base: CHAT_HOST + "/mpc", askPersonHref: "https://home.corporatetambola.com/contact" };
  const s = doc.createElement("script");
  s.id = "mpc-loader"; s.src = CHAT_SRC; s.defer = true;
  doc.body.appendChild(s);
  return true;
}

/** The chat draws itself outside the console's own screen and reads the role only when it starts, so on sign-out the page is loaded again: nothing of the chat stays. */
export function dropChat({ doc = document, win = window } = {}) {
  if (!doc.getElementById("mpc-loader")) return false;
  win.location.reload();
  return true;
}
