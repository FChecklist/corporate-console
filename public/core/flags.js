// Screens of the console that are built but not switched on. A switch is turned on only by a code change that the owner has approved and a new release.
// payScreen (P7, 24 Dec 2026): the console's own payment screen, #/pay/<game>/<game id>/<size> (screens/pay.js). One switch: false shows Home at that address and calls no pay route.
// helpChat (REG-S0517, S0520, S0526): the Moneypenny Help chat for a signed-in organizer (core/chat.js). OFF: nothing is loaded and the security policy does not name the chat's address.
// Switched ON on 29 Dec 2026 (owner: "A: add now"), for signed-in organizers and hosts only.
// payScreen switched ON on 29 Dec 2026 (owner answer "A": organizers can spend their credits).
export const FLAGS = { payScreen: true, helpChat: true };
