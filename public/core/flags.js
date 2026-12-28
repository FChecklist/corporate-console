// Screens of the console that are built but not switched on. A switch is turned on only by a code change that the owner has approved and a new release.
// payScreen (P7, 24 Dec 2026): the console's own payment screen, #/pay/<game>/<game id>/<size> (screens/pay.js). OFF: the address shows Home and nothing on the screen calls the pay routes.
// helpChat (REG-S0517, S0520, S0526): the Moneypenny Help chat for a signed-in organizer (core/chat.js). OFF: nothing is loaded and the security policy does not name the chat's address.
export const FLAGS = { payScreen: false, helpChat: false };
