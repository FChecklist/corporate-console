// Plain sentences for things that go wrong. One game failing never hides the others.
// Rule (0.2.2): every sentence says what to do next. A test reads this folder and fails on an error sentence with no next step.
export const HELP_EMAIL = "hello@corporatetambola.com";
export const notOpenYet = (name) => `${name} is not open on the console yet. Please choose another game, or write to ${HELP_EMAIL}.`;
export const couldNotReach = (name) => `${name} is slow, try again.`;
export const gamesFailedLine = (names) => (names.length === 1 ? couldNotReach(names[0]) : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} are slow, try again.`);
export const SIGNED_OUT = "Please sign in again.";
export const OPEN_FAILED = "The system could not open that game just now. Please try again.";
/** 0.4.10: the game answered with a page address this copy of the console does not expect (an older console copy still in the browser, 6 Dec 2026). A reload fetches the new copy. */
export const wrongAddress = (name) => `${name} could not be opened from this copy of the console. Please reload this page and press Start again. If it still does not open, write to ${HELP_EMAIL}.`;
/** what to tell the person when a hand-over did not work: each cause has its own plain sentence */
/** 0.4.12: the kind line when no game was chosen for a new game */
export const CHOOSE_GAME = "Please choose a game to go on.";
export const openError = (r, name) => (r && r.error === "no-game" ? CHOOSE_GAME : r && r.error === "no-key" ? "Please sign in again." : r && r.error === "unreachable" ? `${name} is slow, try again.` : r && (r.error === "not_found" || r.error === "not-on-console") ? notOpenYet(name) : r && r.error === "wrong-address" ? wrongAddress(name) : OPEN_FAILED);
/** 0.4.11: what to tell the person when Pay could not open the payment. The console's own sentence (it already says what to do) wins; otherwise one calm line. */
export const PAY_FAILED = "Your payment could not be confirmed. Please do not pay again. If money was taken and no credits appear, contact support with your order number.";
export const payError = (r) => (r && r.error === "no-key" ? SIGNED_OUT : r && typeof r.message === "string" && r.message.trim() ? r.message : PAY_FAILED);
