# Changelog - corporate-console

Newest first. Rule: every deploy bumps the version and adds an entry here (standard of 20 Nov 2026).
Numbering: 0.4.0 = `GET /api/me` for Home and the games. 0.3.2 = the line before it (audit fixes for 0.3.1: the one-time sign-in code survives a reload; the offline worker in browsers without `cookieStore`). 0.3.1 = audit fixes for 0.3.0: a decline ends the worker and cache on every page. 0.3.0 = consent order, step banner text, forms, 404 (the same branch; it was audited FAIL on its first head and is not deployed). 0.2.2 = banners, SEO, plain errors (live). 0.1.1 = PR #4 (bridge tests, no code change). 0.2.0 and 0.2.1 = PR #2 (these entries). They deploy together; the build carries 0.2.1.

## 0.5.21 - 2 Jan 2027 (Help button no longer covers the tabs on a phone)

- On a phone the Help button covered the Account tab, so a tap there opened Help. It now sits above the bottom bar. Style only; no price, key, mode or database change.

## 0.5.20 - 2 Jan 2027 (Pay now works for every people limit)

- A game whose people limit is between two sizes (for example 50) could not be paid: Pay now asked for the price of "50" and the screen said the size had changed. It now asks for the size the game is sold as (100). Same prices. Test: `tests/free-upgrade-pay.test.ts`. No price, key, mode or database change.

## 0.5.19 - 29 Dec 2026 (REG-S0449 and REG-S1161)

- REG-S1161: in the shared organizer flow (`packages/game-pack/zc-flow.js`, `?flow=new`), the occasion "Diwali party" is offered only under India time. Under any other zone it is left out and an earlier pick falls back to "Team party". No new words, no price, payment or switch changed. Test: `tests/flow-pack.test.ts` (fails on the old pack, passes on this one). The games take it when they re-vendor the pack (`tools/vendor-pack.mjs`).
- REG-S0449: the Tambola copy of the setup screens (`packages/game-pack-games/corporate-tambola/zc-flow.js`) named the ID column in the waiting table "ID"; it now says "Employee, Associate, Vendor or Member ID", like the shared pack and the Bingo copy. Housie's own copy of this file (`apps/web/public/pack/zc-flow.js`) takes the same change from the vendor tool after this is merged.
- Test: `tests/employee-id.test.ts`. No price, payment, key or mode change.

## 0.5.18 - 29 Dec 2026 (payment screen on; sits on top of 0.5.17)

- The console payment screen is switched on (`public/core/flags.js`, `payScreen`); Pay opens it, so Moneypenny Credits can be spent. One switch turns it off.
- `public/screens/pay.js`: behaviour on reload, Back and retry.
- Test: `tests/pay-screen-p7.test.ts`. No price, key, mode or server setting change. Not yet run with a real payment. Rollback: the deploy that was live before it.

## 0.5.17 - 29 Dec 2026 (REG-S1324; sits on top of 0.5.16)

- `/terms`, `/privacy`, `/dpa` (and `.html`) forward with 301 (was 302).
- Test: `tests/terms-privacy-routes.test.ts`. No price, payment, key or mode change. Rollback: the deploy that was live before it.

## 0.5.16 - 29 Dec 2026 (Help chat on; sits on top of 0.5.15)

- The Moneypenny Help chat is switched on for signed-in organizers and hosts (`public/core/flags.js`, `helpChat`). One switch turns it off again.
- Test: `tests/console-minors-0-5-14.test.ts`. No price, payment, key or mode change. Rollback: the deploy that was live before it.

## 0.5.15 - 28 Dec 2026 (payment test for three games; sits on top of 0.5.14)

- Owner-only `/paytest`: a game choice (Housie, Bingo, Lucky Draw). Each uses its own Moneypenny entry `<game>/rs1_test` (100 credits).
- Test: `tests/paytest.test.ts`. No public price, payment key or mode change. Rollback: the deploy that was live before it.

## 0.5.14 - 28 Dec 2026 (minor points of the 21 Dec review; Help chat loader, off; not deployed when written; sits on top of 0.5.13)

- `/stats/e` (funnel intake): a report must come from one of the sites' pages, a visitor with Global Privacy Control or Do Not Track is not counted, and there is one hourly ceiling (no address is kept).
- `/report/submit`: the same signed report sent again is answered `duplicate` and nobody is mailed twice.
- Clean-up: one run makes a bounded number of calls to the games (cron: 12, leaving 30 for the credits-back work); the rest are taken on the next run.
- Billing: US dollars use US grouping and show cents when there are any. Cookie question: "nothing optional is stored".
- Docs: `docs/PAY_STEP.md` says "already paid" means by the same order; `config/SECRETS_NAMES.md` names every setting the code reads; one price comment corrected.
- REG-S0517, S0520, S0526: the Moneypenny Help chat loader (`public/core/chat.js`), switched OFF (`FLAGS.helpChat`). Off, nothing is loaded and the security policy is unchanged.
- Test: `tests/console-minors-0-5-14.test.ts`. No price, payment, key or mode change. Rollback: the deploy that was live before it.

## 0.5.13 - 28 Dec 2026 (REG-S0449, REG-S0531, REG-S1161; not deployed when written; sits on top of 0.5.12)

- REG-S0449: "Employee, Associate, Vendor or Member ID" is written in full on `/games/` (and its search description), `llms.txt`, the family-link note (`public/core/status.js`), the winners table of the PDF report (the head row now wraps inside its column) and the ID choice of the game pack. The copies under `packages/game-pack-games` are not changed (games lane).
- REG-S0531: the payment screen, still switched off (`FLAGS.payScreen`), adds "Moneypenny Credits needed" and, when the credits are short, "You need to pay" in the chosen currency (default A). The other lines are unchanged. The rate date, rate source and price-hold lines are not built: Moneypenny's quote does not supply them.
- REG-S1161: the game pack takes a game's own occasion list when it has one.
- Tests: `tests/pay-screen-p7.test.ts`, `tests/flow-pack.test.ts`, `tests/rules-410/report-pdf.test.ts`; `tests/employee-id.test.ts` now lets the fixed ID label through. No price, payment, key or mode change. Rollback: the deploy that was live before it.

## 0.5.12 - 28 Dec 2026 (REG-S0445, REG-S0458, REG-S1337; not deployed when written; sits on top of 0.5.11)

- REG-S0445: the game pack (`packages/game-pack/zc-flow.js` and the Bingo and Tambola copies) writes a US-dollar prize worth as "US$", not "$". The games get it when they next take the pack; no console page changes.
- REG-S0458 (owner decision 28 Dec: only name, location and ID): the My games line about an open Housie game asking for a mobile number and e-mail is removed (`public/core/status.js`, `open-link` in `config/games.json`).
- REG-S1337: `/dpa` and `/dpa.html` (Account > Legal) forward to `https://home.corporatetambola.com/terms#processors`; they were 404.
- Owner, 28 Dec 2026, "All say credits" (supersedes D-06 of 23 Dec): the refund sentence on Billing, the pay step, the cancelled banner, the shared setup screens and the cancel-credit answer now reads: "If a paid game is cancelled before its start, the payment comes back as Moneypenny Credits in the same currency, valid for at least 365 days from the day of cancellation; a wrong or double charge is refunded in full." Words and tests only; no payment code, price or switch changed.
- Staying signed in: a visit to Home or a game (`GET /api/me`) now also renews the sign-in cookie, as opening the console already did. A person stays signed in until Sign out, as long as they come back within the existing 365-day rule for the sign-in e-mail. Owner and server settings, database and prices are unchanged. Test `tests/me-api.test.ts`, mutation `me-no-cookie-renewal`.
- Tests: `tests/smoke-flow.test.ts`, `tests/status-matrix.test.ts`, `tests/terms-privacy-routes.test.ts`. No payment code, price, key or mode change. Rollback: the deploy that was live before it.

## 0.5.11 - 28 Dec 2026 (console points REG-S1143, REG-S0964; any-country mobile numbers; AI crawlers; owner payment test, off; not deployed when written; sits on top of 0.5.10)

- REG-S1143: `/games/` (`chooser.mjs`) no longer has an "Open <game>" button to a game's own site; games are reached only through the console.
- REG-S1143 (second part): the game list in the structured data of `/games/` (`chooser.mjs`) and in `llms.txt` (`seo.mjs`) now gives each game's console address (`<console>/#/create/<id>`), not the game site's own address. Tests: `tests/seo.test.ts`; mutations `tools/mutations/c0511-games-list-own-address.json`, `c0511-llms-own-address.json`.
- REG-S0964: a typed `#/mygames/<game>/<id>` passes the same Game ID check as an arriving link (`namedGame`, `public/core/intent.js`); a badly formed one shows the plain list.
- A games bar pick made before `/auth/me` answered is kept for after sign-in (`public/core/boot.js`).
- Tests: `tests/console-points-0-5-11.test.ts`; mutations `tools/mutations/c0511-*.json`. Rollback: the deploy that was live before it.
- Changed (owner decision 28 Dec 2026): robots.txt no longer blocks AI training crawlers on the public pages; sign-in, payment, report, stats and owner paths stay closed to every crawler (also `/signin`, `/pay-link`, `/api/`, `/cron/`). Fixed: `_headers` named some paths twice, so `/signin` and `/pay-link` lost their noindex header.
- The publish step of the game pack accepts a mobile number from any country (7 to 15 digits; it asked for 10), also in the Bingo and Tambola copies. Owner decision 28 Dec 2026. No price, currency or payment change.
- Added, SWITCHED OFF (PR 62, CHG-CORP_TAMBOLA-20261228-PAYTEST): an owner-only Rs 1 / US$ 1 payment test (`/paytest`, `/pay/test/*`, `functions/_lib/paytest.ts`, test `tests/paytest.test.ts`). It runs only when the server variable `PAYTEST_ENABLED` is "1" and the signed-in e-mail equals `PAYTEST_OWNER_EMAIL`; neither is set in `wrangler.toml`. While off, `/pay/test/*` answers 404. The files `paytest.html` and `paytest.js` are published, and the front page asks `/pay/test/state` once on each load. No price, key, pack or public switch changed.

## 0.5.10 - 28 Dec 2026 (payment screen P7, switched OFF; payee page reopen button; not deployed when written; sits on top of the live 0.5.9)

0.5.8 was the first number of the payment screen; it was never released, so no 0.5.8 exists.

### Payment screen, switched OFF (PR 46)

- New screen `public/screens/pay.js` at `#/pay/<game>/<game id>/<size>`: order (Moneypenny credits, payee IT Services by Rajat Agarwal, ₹ or US$), result, invoice. No tick box, no Accept button.
- OFF: `public/core/flags.js` `payScreen: false`. The address shows Home, nothing links to it, and no new call is made.
- It calls only the existing `/pay/quote`, `/pay/pay`, `/pay/buy`, `/pay/confirm`, `/pay/check`. No server code, price or live switch changed.
- After a finished payment window it shows the "do not pay again" words with no button to open the window again.
- The invoice is the game's own invoice address from Billing. When Billing lists none, the screen says so.
- Tests: `tests/pay-screen-p7.test.ts` (test double: the real pay routes over a fake Moneypenny and a fake game; mutations `tools/mutations/p7-*.json`).

### Payee page after a payment window (PR 57)

Point id: AUD-CON-03. After a payment window finishes, the page opened from a payment link shows the "do not pay again" words without a button that opens the window again, and a hidden button on that page is really hidden. The game pack source has the same rule for the game page; games take it by re-vendoring.

### Games bar v6 (PR 58)

Point id: REG-S0587. The console now ships the canonical Games bar v6 byte for byte, as Home and the three game sites do; the build no longer rewrites it. Game links in the bar open that game's Create screen inside the console (`public/core/barlinks.js`). Test: `tests/gamesbar.test.ts`.

## 0.5.9 - 27 Dec 2026 (game link wording, health address, game pack ticket count; not deployed when written; sits on top of the live 0.5.7)

0.5.8 was the number first given to the payment screen in PR 46, which is not part of this release.

### "game link" wording

Point id: REG-S0513 (owner answer, 27 Dec 2026). The button that copies the link in the console's live games list now says "Copy game link" (was "Copy link"; its spoken label is "Copy the game link of ...", was "join link").

### Game pack: 3 tickets

`packages/game-pack/zc-flow.js` now carries the 3-ticket support the game site's copy gained (corporate-tambola commit e506a75), so the next re-vendor keeps it: a game that offers 3 opens a saved game at its ticket count, with the break limit, words and sample tickets (A, B, C) for 3. It also carries the two later fixes to the same file (commits 55fe7d4 and 9b60b8a): a ticket count that cannot be read is never replaced by 1, and the Prizes step, the Brand step and Make a copy keep the game's count. Other differences between the two copies of this file remain, so compare them before any re-vendor. A game that offers only 1 or 2 makes no extra call and is unchanged. Test: `tests/pack-three-tickets.test.ts`.

### Health address

Added (REG-S0024): /health answers ok and the product name.

## Not yet numbered - Pay to make a free game bigger (not deployed when written; live in 0.5.7 since 27 Dec 2026, commit 6358838)

A game that has ended takes no payment: a payment link for it is not offered and starts no payment window.

A game row may carry `upgradeTo` (the paid size the organizer chose in the game). My games then shows Pay now, and Pay and Copy payment link ask for that size. Test: `tests/free-upgrade-pay.test.ts`.

## Not yet numbered - US dollars need the owner's switch (not deployed when written; live in 0.5.7 since 26 Dec 2026)

Point id: REG-S0536 (owner decision D-21). Buy now, a new payment link and the payee's start accept US dollars only when `RAZORPAY_INTERNATIONAL` is `1`; otherwise they ask for rupees, before any order is made. With no choice made, the switch off means rupees everywhere. Pay now with credits already held, quotes and the two confirm routes are as before. No switch is changed here: **with the switch unset, a visitor outside India must pick rupees to buy**. Tests: four in `tests/pay-core.test.ts`.

## Not yet numbered - Start from an earlier game keeps your pick (not deployed when written; live in 0.5.7 since 26 Dec 2026)

Point id: REG-S1212. A game list that answers after "Use this game" was pressed no longer redraws over the choice; Back and a failed read show the newest list. Test: `tests/createfrom-late-list.test.ts`.

## Not yet numbered - Ownership line in the console footer (not deployed when written; live in 0.5.7 since 26 Dec 2026)

Point id: REG-S0506. Every console page's footer now carries "© 2026 Rajat Agarwal" with links to All games and the Corporate Games home page. Test: `tests/footer-owner-line.test.ts`.

## 0.5.7 - 24 Dec 2026 (work order WO-09 second pass, owner decision D-24; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.5.6)

Point ids: REG-S0477, REG-S1327, P1-G9. Closes two gaps left by 0.5.5.
- `packages/game-pack/zc-flow.js`: a game that sets `publishLine: { v, text }` gets a publish step with no tick box; the pack sends the version and sha256 of the line shown. Without it the game's own boxes stay, so **publish is not yet box-free in any game**. Each game server must accept and store the record first (`docs/GAME_PACK.md`).
- `functions/_lib/auth-core.ts`: a sign-in request that names no shown text signs in as before and writes no record. 0.5.5 assumed the current version, which could record a sentence the person never saw.
- R41 read-through: unchanged. Sign-in sentence, payment code and every switch: unchanged.
- Tests: `tests/publish-line-d24.test.ts`, one more in `tests/consent-record-d24.test.ts` (mutations `tools/mutations/c057-*.json`).

## 0.5.6 - 24 Dec 2026 (work order WO-08c, owner wording rule "participant"; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.5.5)

Point id: WO-08c. Patch bump: the shared bridge (`packages/bridge`) only; nothing else the console shows or saves changes.
- `packages/bridge/src/bridge.ts`, `POST /api/console/preview`: both answers (the game has no screen view; the game gives no address for this game) now say "This game does not offer the participant's screen view yet." (was "This game does not offer the player's screen view yet."). Status 404, code `not_found` and the order of the checks are unchanged. The Lucky Draw game's own customer-text test refuses the old word in the files it takes from here.
- The same word in what goes with the bridge: `contract/fixtures.json` (the name of the preview fixture, copied into each game's contract tests), `docs/CONTRACT_V1.md` (three mentions of the Participant's screen view, the name the console's own screen already uses) and `tools/fake-game/server.mjs` (its copy of the answer). No other sentence of `packages/bridge` (source and test kit) or of the contract files used the word.
- The games take the new bridge by re-vendoring (`tools/vendor-bridge.mjs --game <game>`; `--check` reports the drift until then). Nothing was run against a game here.
- No payment logic, price, seller identity, TEST_MODE or switch changed. Tests: `tests/bridge-participant-wo08c.test.ts` (5 tests; 3 fail on the 0.5.5 bridge, commit 756266133e, and all pass on this one; mutation `tools/mutations/wo08c-player-word-back.json`). Release pins shifted by one.

## 0.5.5 - 24 Dec 2026 (work order WO-09, owner decision D-24 answer A: proof without boxes; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.5.4)

Point ids: REG-S0477, REG-S1327 (sign-in half; the publish half is stored by the three game servers and is not in this repo), P1-G9 (the console part of the legal-words test R41 read-through).
- REG-S1327: no tick box on sign-in. When the person presses Get your code under the sign-in sentence, the page sends the sentence's version id (`signin-2026-11-01`) and the sha256 of the text it shows; the server checks both against its own copy (`functions/_lib/consent-record.ts`, `SIGNIN_TEXTS`) and keeps a row in `consent_record`: e-mail hash (the existing join key), kind `signin`, the version, the sha256 and the time shown; the first and latest sign-in times are added when the code or link is used. No IP, device, name or e-mail is stored. A request naming an unknown version or a hash of other words is refused (400 `consent`).
- The table is made on first use (as `report_hold` and `funnel_hit`); `migrations/0006_consent_record.sql` is the same table as a repo migration. Nothing is applied to a live database here. The rows go with the sign-in e-mail (the 365-day rule and Close my account); a showing never followed by a sign-in goes after a day.
- REG-S0477: the sign-in service no longer answers "Please tick the box to continue."; a request without consent now gets the existing sentence "The request is not complete." (a better sentence is a DRAFT for the owner in the PR).
- P1-G9: `tests/legal-words-r41.test.ts` reads every built page, the rendered sign-in screen and every sentence of the sign-in service: no address or city word, never USD, no money-back wording, no agree box, the one refund sentence; the sign-in sentence decided on 23 Dec stays word for word.
- No payment logic, price, seller identity, TEST_MODE, PAY_VIA_CONSOLE, CLAIM_HOLD, console hand-off or any other switch changed. Tests: `tests/consent-record-d24.test.ts`, `tests/legal-words-r41.test.ts` (mutations `tools/mutations/c055-*.json`).

## 0.5.4 - 24 Dec 2026 (work order WO-08b, follow-up to PR 40 / console 0.5.2 for the three Medium findings M1, M2 and M3 of its independent audit; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.5.3 (WO-07, PR 42) and 0.5.2)

Findings built: M1, M2, M3 of the independent audit of PR 40 (PASS with three Medium findings). Patch bump: the shared bridge (`packages/bridge`) only; nothing the console shows or saves changes. The bridge build number stays 3: no game has taken build 3 yet (WO-29 Tambola, WO-31 Bingo, WO-32 Lucky Draw re-vendor it after this merges), so these fixes ship inside the same build. No payment logic (`functions/_lib/pay-core.ts` untouched), price, seller identity, TEST_MODE, PAY_VIA_CONSOLE default, CLAIM_HOLD or any other switch changed.

**M1 - a failed invitation is taken back completely (`packages/bridge/src/bridge.ts`, `op: invite`)**
- 0.5.2 gave the three allowances (per game, per organizer per day, per mailbox per day) back only on the two planned refusals. If the game's `seal` threw, the three counters stayed one higher with no invitation and no mail; if `sendRoleInvite` threw, the role row stayed, the allowances stayed used, no mail went out, and the next try for that address answered 409 "already on this game". The per-game counter lasts for the life of the game, so a mail outage could use up a game's 20 invitations with nothing delivered, and three failed sends closed a mailbox for the day.
- Now every step after the counters were taken sits in one `try`. Any throw removes the role row made for that invitation (only while it is still `invited`), gives all three allowances back (`giveBack` never throws and never gives one back twice) and answers 503 `unavailable` with one plain sentence: "The invitation could not be sent just now, and it did not count against your limits. Please try again in a moment." Nothing of the game's own error (stack, detail, secret) is passed on. If the role row itself cannot be removed, it stays and so do the allowances (the row is an invitation that exists).
- New error code `unavailable` (503) in `docs/CONTRACT_V1.md`; each game's guide catalog needs an entry for it (the three re-vendor work orders).
- REQUIREMENT for the re-vendor work orders WO-29 (Tambola), WO-31 (Bingo) and WO-32 (Lucky Draw) (audit of PR 41, Medium M2): the give-back after a throw is safe only if each game's `sendRoleInvite` throws ONLY when the mail was NOT handed to the mail provider; after a successful hand-over it must not throw (a time-out after the provider accepted, or a failed log write after the send, is caught inside the game's function). A function that sends and then throws lets that mail go out uncounted against all three allowances, for a role row that is then removed. Each of the three work orders must check its game's function against this rule. Written as a rule in `docs/CONTRACT_V1.md` section 8(e) and as comments in `packages/bridge/src/bridge.ts` (Adapter and `op: invite`); comment and text only, behaviour unchanged.

**M2 - plain printable ASCII only, one trailing dot (`inviteAddress`, `inviteMailbox`)**
- 0.5.2 refused six hidden code points (U+0085, U+200B, U+200C, U+200D, U+2060, U+180E) and let everything else that is not a space or an at-sign through (soft hyphen, direction marks and embeddings, U+034F, U+061C, U+2061-U+2064, variation selectors, Hangul fillers, tag characters, control characters): each made a "different" address with its own allowance and duplicate check. A trailing dot on the domain counted as a second mailbox and switched the Gmail dot rule off.
- Now `inviteAddress` reads the address as everywhere else (`normEmail`: full-width look-alikes plain, spaces out, lower case), drops exactly ONE trailing dot of the domain, and accepts only plain printable ASCII: letters, digits and `. _ % + -` before the at-sign (1 to 64 characters), letters, digits and hyphens in parts split by single dots after it (no empty part, no part that starts or ends with a hyphen, last part at least 2 characters). Anything else is the existing 400 `invalid`, nothing counted, no mail. The mail, the sealed copy, the hash, the duplicate check and the counters all use that one form. `inviteMailbox` drops one trailing dot too. Normal addresses behave as before (all 0.5.2 tests stay green).
- Consequence to know: an address with an apostrophe or one of the other rare marks the standard allows (`' ! # $ & * / = ? ^ { | } ~`) is refused for an invitation; so is a domain written with non-ASCII letters. `/api/console/session` (creating an organizer account for an address the console has just proven) still uses the old, wider pattern: not changed here.

**M3 - the public sentence of 0.5.2 (`releases.json`)**
- The 0.5.2 sentence promised a user three things (a fair daily limit, a finished game opens only its results, Host and Co-host details deleted with the game). None of them is true in the console itself: the bridge runs inside the games, which take it only through WO-29, WO-31 and WO-32, and `eraseRoles` has no caller in this repository. The sentence now says only what the console changed: "New shared checks for inviting Hosts and Co-hosts are ready for the games to start using." Wording decided 24 Dec 2026 under the owner's delegation. `releasedAt` is unchanged (null). The 0.5.4 sentence has the same plain, third-person form and also waits for the owner's words.

**Tests**: `tests/bridge-wo08b.test.ts` (12 tests; 11 fail on the 0.5.2 bridge, commit c6db367f4f, and pass on this one; the twelfth pins behaviour that stays), mutations `tools/mutations/wo08b-*.json` (6 new) and `d23-zero-width-allowed.json` re-pointed to the new check. Release pins shifted by one. Noticed and not touched: the mutation files `email-no-lowercase` and `email-no-nfkc` already did not match `packages/bridge/src/email.ts` before this change.

## 0.5.3 - 23 Dec 2026 (work order WO-07, owner decision-pack answers A for D-02 and D-10; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.5.2)

Decisions built: D-02 (fix the 21 Dec audit findings in money code) and D-10 (paid checkout rules: tests). Patch bump. No PAY_VIA_CONSOLE, PAY_VIA_MONEYPENNY, CLAIM_HOLD, TEST_MODE, console hand-off, price, seller identity or secret changed.

**Pay path (21 Dec audit, `functions/_lib/pay-core.ts`, `packages/game-pack/zc-flow.js`, `public/pay-link.js`)**
- AUD-CON-01: once the start (capture) call was sent, every refusal is the owner sentence (`MSG.claim`), including credits short and a moved price. A pay or buy refused before any call carries `noCapture: true`; only that puts the page's capture flag back (`PRE_CAPTURE_REFUSALS` removed).
- AUD-CON-02: on start and window routes the no-credit codes and `already_paid` give the owner sentence (no "needs help", no "already paid" after a window). Read routes keep their own words.
- AUD-CON-03: after a payment window finished (paid or failed), the game page and the payee page show only the owner sentence; the waiting banner then shows it too; the 20-minute watch no longer ends silently.
- AUD-CON-04: the capture flag is kept per game in the browser (`localStorage` key `zf-cap:<game id>`, value "1", nothing personal; removed when the game is paid) and is set by a quote that says an order is waiting.
- AUD-CON-05: confirm-route refusals (sign-in, page not ours, incomplete, link not valid, not the organizer) keep their status and code and give the owner sentence; the organizer of a game whose size was edited still gets the Moneypenny confirm call.
- AUD-CON-06: the payee look answers `pending` (not paid) while the game has not been told; the payee page then shows the owner sentence and keeps checking.
- AUD-CON-07: the pay screen's balance line shows credits only (the credits that count for this game), never the whole balance converted into one currency.
- AUD-CON-08: `?api=` is read only on localhost for a local address, so a crafted link cannot send the organizer key to another site.

- Audit of PR 42 (23 Dec 2026): MED-1, after any unpaid answer to pay or buy the game page asks for a new quote at once (fresh figures and buttons, the owner sentence kept as the note). Round 2 (R2-MAJ-1): if that quote fails or says review, or any quote fails once a capture may have been made (also after a reload with the kept flag), the screen shows the owner sentence instead of "not available just now" or "cannot be shown just now". MED-2, when the payee presses Pay and Moneypenny says paid but the game is not told yet (`pending`), the payee page shows the owner sentence, clears the amount, hides the Pay button and keeps checking. MAJ-1, three rows in `tests/smoke-pay.test.ts` had a comment in the middle of the line that switched off the assertions after it; every assertion runs again.
- Known gap, accepted by the owner for this release (answer A, 23 Dec 2026), open for a later pull request: after a payment window, four refusals of `/pay/confirm` (not signed in, a page that is not the console's, an incomplete request, not the organizer) make no confirm call to Moneypenny. The payer is told not to pay again and to contact support; settling the game then depends on Moneypenny's own signed notice (`/pay/event`).

**D-10 rules pinned** (`tests/wo07-pay-audit.test.ts`): every figure from Moneypenny via GET /v1/quote (REG-S0530, console part); one pay link per game, stopped after payment (REG-S0534, console part); the link pays into the organizer's account for that game (REG-S0538); Pay is the last step and the window opens on top of the console (REG-S0467); the banners (REG-S1423, the two banners); one payment = one game (REG-S1368).
**Waiting for the owner**: words for REG-S0530 ("try again shortly"), REG-S0531 (exact price block), REG-S1423 (7-day link line, reimburse line); decision on REG-S1367 (the paid-game refusal of X-01). Drafts in the pull request.

**Tests**: `tests/wo07-pay-audit.test.ts` (new). Changed to the new rules: `tests/pay-core.test.ts`, `tests/smoke-pay.test.ts`, `tests/pay-step.test.ts`, `tests/payfix1-refusal-table.test.ts`, `tests/payfix1-words-scan.test.ts`, `tests/payfix6-round6.test.ts`, `tests/payfix21-refusal-flag.test.ts`, `tests/payfix22-poll-race.test.ts`. Release tests shifted by one for the new top entry.

## 0.5.2 - 23 Dec 2026 (work order WO-08, owner decision-pack answer A for D-23; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.5.1)

Decision built: D-23 (owner answer A, 23 Dec 2026): role-invitation mail limits and the shared bridge fixes. Patch bump: the shared bridge (`packages/bridge`, build number 2 -> 3) gets limits and refusals; nothing the console shows or saves changes. No payment logic (`functions/_lib/pay-core.ts` untouched), price, seller identity, TEST_MODE, PAY_VIA_CONSOLE default, CLAIM_HOLD or any other switch changed. Point ids: REG-S0920, REG-S0967, REG-S1019, REG-S1158. The three games take the fix by re-vendoring (WO-29 Tambola, WO-31 Bingo, WO-32 Lucky Draw), after this merges.

**Rules (packages/bridge/src/bridge.ts, schema.ts)**
- REG-S0967, REG-S1019, REG-S1158 (cap and rate limit): `POST /api/console/role` `op: invite` now uses up four allowances (`INVITE_LIMITS`, numbers as built, overridable per game with `Adapter.inviteLimits`): 5 live Hosts and 5 live Co-hosts per game, 20 invitations in a game's life, 30 per organizer account per day, 3 per mailbox per day. Over a limit: 429 `rate_limited`, no mail. New table `console_invite_count` (counters only, no address; daily rows swept the next day).
- The four rounds of bypasses found in the Bingo 1.7.0 audits are closed inside the bridge itself: slash (the limits sit inside the route the bridge matches after it strips trailing slashes, so `/role/` and `/role//` count the same), races (each allowance is one atomic upsert; the Host count and the duplicate check are inside the one INSERT statement), alias (`inviteMailbox`: `+tag` and capitals, and at the Gmail domains dots, are one mailbox for the per-recipient allowance), zero-width (an address holding U+200B-U+200D, U+2060, U+0085 or U+180E is 400) - this list was too narrow, 0.5.4 (M2) replaces it with plain printable ASCII only, step-up (nothing is counted before the Organizer key, the game, the step-up proof, the role and the address are all checked, so nobody can use up or lock out another person's allowance). A refused invitation gives its allowances back.
- REG-S0920, REG-S1158 (null createdBy): a hand-off link is made only for a key the console made (`c:<person>` or `r:<role>`); the old fallback `"c:" + org` is gone and a key filed that way is refused (403).
- REG-S0920, REG-S1019, REG-S1158 (payable/paid flag gate): `/api/console/payable` and `/api/console/paid` answer only when `Adapter.payFlag(env)` (the game's own PAY_VIA_CONSOLE) is exactly "1"; otherwise the ordinary 404 (closed). A 404 is not a refusal: the console keeps the order and repeats it.
- REG-S0920, REG-S1158 (hand-off of ended games): a game that is over is handed off only to its Organizer for the organizer page (its results); Hosts, Co-hosts and every other page get 409 `too_late`, also when a Host link made before the end is opened after it.
- REG-S1019 (host e-mail rows with the game, ties to D-15): new `eraseRoles(ad, env, eid)` ends the keys and deletes the game's role rows (sealed e-mail addresses), its unopened hand-off links and its invitation counter. Each game calls it where it erases a game's personal data (re-vendor work orders).

**Tests**: `tests/bridge-d23.test.ts` (15 tests; all 15 fail on the 0.5.1 bridge, commit 4cd3b79, and pass on this one), mutations `tools/mutations/d23-*.json`. The miniature test game (`tests/support/fake-host.ts`) now says its pay switch is on so the existing pay tests reach the routes. Release pins shifted by one. Follow-up: 0.5.4 (WO-08b) fixes the three Medium findings of the audit of this entry (M1, M2) and rewords its public sentence (M3).

## 0.5.1 - 23 Dec 2026 (work order WO-03, owner decision-pack answers A; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.5.0)

Decisions built: D-05, D-06, D-07, D-12, D-15 (owner answers A, 23 Dec 2026). Patch bump: wording, and the size step shows its choices in a different order; what is saved is unchanged. No payment logic, price, seller identity, TEST_MODE, PAY_VIA_CONSOLE, CLAIM_HOLD or any other switch changed. The sign-in sentence is unchanged.

**Copy and wording**
- REG-S0499, REG-S1740, P1-REFUND-8 and P1-REFUND-ONE (console part): the one refund sentence, word for word: "A cancelled or unused amount stays with the game as credit for 365 days; a wrong or double charge is refunded in full." It replaces the sentence of 5 Dec 2026 on Billing (`NO_REFUND`), in the server's cancel-credit words (`CANCEL_CREDIT_WORDS`, the string only) and in the cancelled banners (`public/core/status.js`, `packages/game-pack/zc-flow.js`).
- REG-S0442 (D-15): what the timer does now says "auto-deleted": "Participant details are auto-deleted within 24 hours of the game." on every page, in the copy file, the report e-mail and the shared game screens; the Account table ("Auto-deleted within 24 hours of the game.", "... then auto-deleted.") and the deleted-game banners ("... have been auto-deleted."). A person's own action still says "deleted".

**Size step (shared setup screens)**
- REG-S0532 (D-07): step 2 "How big is your game?" shows three cups first, 100, 250 and 500 people (only the sizes the game offers), 250 marked "Most chosen"; every other size is behind "See all sizes". The prices on the cups come from the game, as before. No GST line, no money-back line. The pay step's own size list is unchanged (pay screens belong to WO-07).

**Already true, now pinned word for word**: REG-S1481 (no "free demo" size label, no "Rs 0 - no payment needed"), REG-S1145, REG-S0590, REG-S1000 (no "try it first ... up to 20 people"; only "Free up to 10 people"; freeDemoCap stays 10), REG-S1142 (the console holds no price; it shows the game's table prices).

**Left for the owner's words** (drafts in the pull request): REG-S0444, REG-S0455, REG-S1355.

**Tests**: `tests/wording-wo03.test.ts` (new; mutations `tools/mutations/wo03-*.json`). Changed to the new sentences: `tests/wording-g.test.ts`, `tests/cancel-credit.test.ts`, `tests/legal-line.test.ts`, `tests/pay-step.test.ts`, `tests/flow-pack.test.ts`, `tests/seo.test.ts`, `tests/shell.test.ts`, `tests/rules-410/retention-wording.test.ts`; mutation `wording-g-no-refunds-back` re-pointed. Release tests shifted by one for the new top entry. The Devanagari mark test (`tests/mark139.test.ts`) is unchanged.

## 0.5.0 - 23 Dec 2026 (owner UX decision OD-2, option A; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.4.19)

Decision built: OD-2 (owner, 23 Dec 2026, from the independent UX review, rule R4 "prefilled where possible"). Minor bump: a screen behaves differently on load. No payment code, price, seller identity, TEST_MODE or switch changed.

**Create screen**
- OD-2: Step 1 "Choose your game" now ticks the game the person came for: the game a link names (`#/create/<id>`, which also covers the "Try a free game" links `?demo=<game>`), or, when the link names none, the game site the person came from (`?from=<game>` on the arriving address, as the games' own links send it, or else the origin of the browser's referrer when it is a game's own address). Nothing is ticked only when the console cannot tell (no link, no game site, an unknown or hidden game, or a link to a game that is not offered). A tick only chooses: Continue or the free button still has to be pressed. (`public/screens/create.js`, `public/core/intent.js` `cameFromGame`, `public/core/boot.js`.)
- This replaces the ruling of 29 Oct 2026 "nothing ticked on load" (owner decision of 23 Dec 2026). The "Try a free game" line now reads "<game> is chosen. Press "Free up to 10 people" to go on." instead of "Choose <game>, then press ...".
- The came-from game is read once at start and kept in memory only (nothing stored, nothing sent); it is forgotten at sign-out. The screen the person lands on does not change.

**Tests**: `tests/release-0-5-0.test.ts` (new; mutations `tools/mutations/c050-*.json`). Changed to the new behaviour: `tests/release-0-4-12.test.ts` C2 (a link that names a game now ticks it; with no game named nothing is ticked, as before) and `tests/arriving-link.test.ts` (a demo link and an ordinary pick tick that game; a hidden game ticks nothing). Release tests shifted by one for the new top entry.

## 0.4.19 - 23 Dec 2026 (audit fixes; not deployed when written; live in 0.5.7 since 26 Dec 2026; sits on top of the unreleased 0.4.18)

Point ids fixed: REG-S1326, REG-S0475, REG-S0495. No payment code, price, seller identity, TEST_MODE or switch changed.

**Copy and wording**
- REG-S1326 (decision 40, 1 Nov): the one tiny line below the sign-in button now reads "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules." with the same three links (`public/screens/signin.js`). Still no box to tick and no Accept button.
- REG-S0495 (rule L2: no Accept button anywhere): invitation buttons on Home and My games say "Say yes" and "Say no" (`INVITE_YES`, `INVITE_NO` in `public/core/status.js`). What is sent to the game is unchanged (`accept` / `decline`).

**Rules**
- REG-S0475 (rule C7: anything the engine cannot do is hidden, no "coming soon", no stub): the Create screen and the /games/ chooser show only live games; a game in test mode or not built gets no tile or card. A direct link to a game that is not offered shows "That game is not offered here. Please choose one of the games below." (`public/screens/create.js`, `chooser.mjs`). This replaces the 29 Oct 2026 "Opening soon / Coming soon" tiles.

**Tests**: `tests/release-0-4-19.test.ts` (new); `tests/wording-g.test.ts`, `tests/screens.test.ts`, `tests/hidden-games.test.ts`, `tests/forms-idiot-proof.test.ts` updated; release tests shifted by one for the new top entry. Mutations `tools/mutations/c0419-*.json`; `screens-create-no-soon-tile` re-pointed at the new code.

## 0.4.18 - 20 Dec 2026 (PAY-FIX-1; not deployed when written; live in 0.5.7 since 26 Dec 2026; do not ship before the Moneypenny cron is verified live)

Line numbers are at code commit `dcd47a0e6524`. Each cited line was re-opened for this section.

**Payer words**
1. `MSG.claim` (`functions/_lib/pay-core.ts:52`) is used in `afterCapture` (`pay-core.ts:81`, `:82`, `:84`). `captureSent` is set at `:317`, `:367`, `:388`. The catch at `:428-429` gives the claim when `captureSent` is true or the path is in `WINDOW_PATHS` (`:265`).
2. Read routes (`softError(..., "read")`, `pay-core.ts:239-240`): 409 `MSG.startBlocked` for no-credit codes; the code's own words where `ownWords` lists them (`:223-234`, for example 404 no_pack at `:226`); 503 `MSG.notNow` for other codes and failed calls. A quote review (`:353`) and a check review (`:421`) give 409 `MSG.statusUnknown`.
3. A pay refused with 402 "short" as a reason (`pay-core.ts:376`) gives `MSG.short`. The feature-off answer is 503 `MSG.notOpen` (`:260`). The `/pay/link/confirm` rate limit gives the claim (`:288`); other rate limits give `MSG.slow` (`:65`). Known limit: a 402 short sent as an error code (not a reason) goes through `softError(..., "start")` (`:369`, `:242-243`) to the claim (`:84`). The Moneypenny reply shape is unverified here.
4. The game page sets `pay.captureIssued` before each pay, buy or confirm call (`packages/game-pack/zc-flow.js:772`). A pay or buy click resets only `windowDone` (`zc-flow.js:855`). No answer clears a flag that an earlier call set.
5. A pay or buy refused with one of the five `PRE_CAPTURE_REFUSALS` (`zc-flow.js:768`: 402 short, 404 no_item, 404 no_pack, 409 price_changed, 409 refused) puts the flag back to its value before the click (`zc-flow.js:866`). These pairs are for answers Moneypenny reports as refusals before any capture (Moneypenny premise: unverified here). In this repo the answers are produced after `captureSent=true` (`pay-core.ts:367-376`). If the flag was set, the refused click shows the claim (`zc-flow.js:867`, `:870`, `:876`). Answers not in the list (409 paid, 429 blocked, 503 not_open, 400, 401, 403, timeouts, non-JSON replies, pending answers, 5xx) leave the flag set. The restore clearing a concurrent flag is practically unreachable (modal overlay; busy guard at `zc-flow.js:853`).
6. The status poll reads the words when its answer fails (`zc-flow.js:844`): the claim if the flag or `windowDone` is set then, otherwise `PAY.checkFailed` (`zc-flow.js:228`, "The payment status could not be checked just now."). A look whose watch was stopped by `payStop` (`pay.gen`, `zc-flow.js:822`, `:841`) writes nothing.
7. Known limit (sticky flag): after any earlier call that may have captured, a later failed poll in the same page session shows the claim, and a refused click shows the claim too when the flag was already set. The flag lives in the page object only (`zc-flow.js:759`): after a reload or a new tab, a captured payment followed by a failed poll shows `checkFailed`.
8. `payWatch` (`zc-flow.js:824`) is called after a buy window opens (`:875`), after a pending pay answer (`:871`), after a quote whose status is `waiting` (`:794`, `pay-core.ts:356`) and after window events (`:812`, `:815`). A refused pay does not call it. A fresh page on a waiting quote starts with the flag false (known limit).
9. "Open the payment window again" (`PAY.again`, `zc-flow.js:224`) is shown when `pay.frame` is set (`zc-flow.js:928`) and on the payee page (`public/pay-link.js:70`). The payee help line (`public/pay-link.html:22`) starts hidden; `public/pay-link.js:53` un-hides it with a reload button. A failed window shows `public/pay-link.js:8`, `:46`, and the page then checks the status. Its watch (`public/pay-link.js:25-26`) drops failed looks silently (known limit).
10. "This payment cannot start just now. Please ask for help." (`pay-core.ts:72`) is the text for `too_many_new_accounts` (`:231`) on a route where a start call was sent (`:367`). The wording premise is unverified here.

**Tests, CI and generated docs**
11. `tests/payfix21-refusal-flag.test.ts` covers the five pairs alone for pay and for buy (the buy 402 case is named "client treats a 402 short on buy as refused (the server does not send it)"), 409 paid (not listed), trace A, trace B, an uncertain 502 and a guard. The guard checks that the list holds none of the afterCapture answers (review, help, busy). It does NOT check the start-route answers, which come after `captureSent=true`.
12. `tests/payfix22-poll-race.test.ts` (new) covers a look in flight when a buy sets the flag (claim), a look in flight when a refused click restores the flag (neutral words), and a look that payStop stops (writes nothing). The mutation `pay21-poll-reads-flag-at-start` must go red.
13. `tests/payfix1-refusal-table.test.ts:261` (title) returns at `:263` and passes without comparing when no Moneypenny checkout is beside the repo; `.github/workflows/test.yml` has no checkout step. So the answers in item 3 are not exercised in CI. `tests/payfix1-words-scan.test.ts:169` (R9) checks `docs/payfix1-*.md` for "nothing has been taken" and "nothing was taken" only.
14. The mutation gate is new in this PR (base `9bbe244` `test.yml` has no mutation step). The step runs only the named dispatch ids, with `set -o pipefail`, and fails unless each is reported CAUGHT. Of 500 specs in `tools/mutations`, 33 name a sibling checkout and 27 have find text that does not occur exactly once. A broader dispatch of the pay set (run 50658053554, dispatched by PAY1-A23) reports 49 of 52 caught, with `c0412-paylink-no-fallback`, `paychain-busy-message-old` and `smoke-pay-settle-fail-open` not applicable. Run 50646440822 reports 56 of 59 caught. Only the named ids are evidence.
15. `docs/payfix1-wording-diff.md` is regenerated at `dcd47a0e6524`: `node tools/payfix1/wording-diff.mjs d8abc5f16c58 dcd47a0e6524`. `docs/payfix1-status-diff.md` is built from the head dump at 7ff4b44; its live column and the 31 / 160 / 1222 split are unverified (`:3`). The live `version.json` (console.corporatetambola.com) read on 20 Dec 2026 reports version 0.4.17 and commit `d8abc5f16c58` (self-reported by the build).

## 0.4.18 addendum - 21 Dec 2026 (X-01 fix round 2; not deployed when written; live in 0.5.7 since 26 Dec 2026; no version bump: 0.4.18 is still unreleased and many release tests pin it)

X-01 (Critical, owner rule): a game that is already paid must never get a new payment order. Fixes for the two audited Major findings (`functions/_lib/pay-core.ts`).
1. All four start routes (`/pay/pay`, `/pay/buy`, `/pay/link`, `/pay/link/start`) now refuse a paid game with the plain already-paid words, whether or not the console holds a pay_order note. The one exception is a repeat of the order Moneypenny itself still holds (status awaiting_payment, or already paid there: Moneypenny then answers paid and takes nothing), so a retry can finish. `/pay/link/start` no longer keys the refusal on the note; with no note it cannot ask the game, so it refuses unless Moneypenny holds the order.
2. `/pay/confirm` writes its note only after Moneypenny says paid, so an invented order id leaves no note behind.
3. Tests in `tests/pay-core.test.ts` (names start "X-01 round 2"): each start route with no note and with a note from an earlier unpaid attempt, a fake confirm, a held-order repeat, an unpaid game.
4. Round 3 (audit B, Major): the held-order exception now needs the SAME order, not just the same game. `holdsOrder` compares what Moneypenny holds with the request: game id (order_ref), game, item (size) and amount (the screen's price in credits on `/pay/pay`, `/pay/buy`, `/pay/link`; the link's amount and currency on `/pay/link/start`). Anything else, or a missing amount or field, is refused with the same words (409 paid on the organizer routes, 409 review on the payee start). Tests named "X-01 round 3" in `tests/pay-core.test.ts`.

## 0.4.17 - 12 Dec 2026 (live per version.json read on 20 Dec 2026: version 0.4.17, commit d8abc5f16c58 as the build reports it; merged into 0.4.18 by PR 35)

### Changed
- The addresses `/terms`, `/terms.html`, `/privacy` and `/privacy.html` now forward (302) to the Terms page on the Home site. Before this, they showed a 404 page. So what a visitor sees does change: the Terms and Privacy links now open the Terms text. `/privacy` goes to the `#privacy` section of that page (live check, 11 Dec 2026: `home.corporatetambola.com/terms` has `<h2 id="privacy">`). File: `public/_redirects`, commit `a47c931`.
- Release tests now expect 0.4.17 on top and 0.4.16 directly under it. No other wording or rule change.

### Tests
- Files changed in the range `git diff --name-status 9bbe244 d8abc5f16c58` (31 files: 3 added, 26 modified, 2 deleted). This list is complete.
- Tests: added `tests/release-0-4-17.test.ts` and `tests/terms-privacy-routes.test.ts`. Modified (23): `tests/release-0-2-2` to `release-0-4-16` (21 files), `tests/seo.test.ts`, `tests/sitemap-content.test.ts`.
- Other: added `public/_redirects`; modified `package.json`, `releases.json`, `CHANGELOG.md`; deleted `docs/PAYMENTS.md` and `docs/STATUS-2026-12-12-1520GMT.md`.

## 0.4.16 - 8 Dec 2026 (not deployed when written; live in 0.5.7 since 26 Dec 2026)
In plain words: console e-mails begin with the mark १३९, and the console says participants instead of players.
### Changed
- `functions/_lib/auth-core.ts`: both mail senders put `१३९` and a blank line before the text (plain-text mail only; there is no HTML body).
- Visible wording players to participants: `chooser.mjs`, `seo.mjs`, `public/core/{features,status,page-seo}.js`, `public/screens/{control,create,playerview}.js`. Code names unchanged.
- Offline worker cache `console-shell-v8`.
### Tests
- `tests/release-0-4-16.test.ts`.

## 0.4.15 - 6 Dec 2026 (copy only; owner order; LIVE since 6 Dec 2026 about 21:55 IST, live file says 21:46: deploy `f3bf93c3-3112-49e8-b018-5ab90b4f83dd`, rollback `c74efaba-ab1d-4f3a-9b0b-1bfd8235e269` = 0.4.14, commit `9e6bc18`, merged to the default branch by PR #27)
In plain words: the sign-in page says email instead of work e-mail, and the email box shows the word email.
### Changed
- `public/screens/signin.js`, `public/index.html`, `public/pay-link.html`, `public/pay-link.js`, `seo.mjs`: wording only. No validation, behaviour or money change.
### Tests
- `tests/release-0-4-15.test.ts`.

## 0.4.14 - 6 Dec 2026 (not deployed when written; LIVE since 6 Dec 2026 18:10 IST, together with 0.4.13: Cloudflare Pages deploy `c74efaba-ab1d-4f3a-9b0b-1bfd8235e269`, rollback `8a5b4cf6` = 0.4.12; hotfix on 0.4.13, stacks on PR 25; superseded live by 0.4.15; status corrected 7 Dec 2026)
In plain words: Billing shows a US$ credit in US$ (not as rupees), a game paid with credits says so instead of showing 0, and a payment link with nothing due no longer says "already paid".
### Fixed
- F1 wording (`public/pay-link.js`): "Paid / This game is already paid for" only when the console's answer has `paid: true` (`functions/_lib/pay-core.ts` answers `covered:true, paid:false` for a Moneypenny `nothing_due` link). Otherwise the page says nothing is due on this link yet and the organizer should press Pay in the console. UI only: the console has no amount for a `nothing_due` link, so it does not invent one (the root cause, a US$ credit counted on an INR game, is fixed in Moneypenny 0.5.1).
- F2 (`functions/_lib/cancel-credit.ts` `creditView`, `public/screens/billing.js` `creditShown`, `CREDIT_CURRENCY`): the credit answer carries Moneypenny's `by_currency`; a US$ credit prints as "US$ 43", never as converted rupees; a rupee credit as rupees; both kinds: "US$ 43 and 3,400 credits in rupees". Sentence: valid for 365 days, only in the currency it was paid in. An answer without `by_currency` prints as before.
- F3 (`public/screens/billing.js`): a Paid row with amount 0 prints "Paid with Moneypenny Credits"; the CSV leaves Amount empty and writes Credits as Currency for it.
### Tests
- `tests/release-0-4-14.test.ts` (real handlePay / creditView answers). Mutations `tools/mutations/c0414-*.json`. `tests/support/run-pay-link.mjs` can serve a given info answer.
### Other
- Offline worker cache `console-shell-v6` (screens changed). Older release tests: `releases.json` indexes moved up by one; 0.4.10-0.4.13 tests and `c0411-c0413-sw-cache-old` mutations point at cache v6; the 0.4.12 test's credit sentence follows the new wording.
- No change to Pay, payments, prices, hand-off, or server money logic.

## 0.4.13 - 6 Dec 2026 (not deployed when written; LIVE since 6 Dec 2026 18:10 IST, together with 0.4.14: deploy `c74efaba-ab1d-4f3a-9b0b-1bfd8235e269`, rollback `8a5b4cf6` = 0.4.12; hotfix for 0.4.12; status corrected 7 Dec 2026)
In plain words: My games no longer shows a stray "nullnullnull" for someone who has only finished games.
### Fixed
- `public/screens/mygames.js`: the parts of the page (Your next game, Other coming-up games, Drafts, Completed) are filtered before `append()`; a missing part was handed over as `null`, which the DOM writes as the text "null" (three missing parts, "nullnullnull"). Found by the replica tests (group A, case R12). Every other `append`/`appendChild`/`replaceChildren`/`el()` call in `public/` was checked; this was the only real spot.
### Tests
- `tests/release-0-4-13.test.ts`: the five shapes (only completed, no games, only drafts, only a live game, only a not_started game) on My games, Home and Billing never show null, undefined or NaN. Mutations `tools/mutations/c0413-*.json`.
### Other
- Offline worker cache `console-shell-v5` (screens changed). Older release tests: `releases.json` indexes moved up by one.
- No change to Pay, payments, prices, hand-off or server code.

## 0.4.12 - 6 Dec 2026 (not deployed when written; LIVE since 6 Dec 2026 13:01 IST: deploy `8a5b4cf6-ecea-4ac3-84b7-c54b2ef8c4e2`, rollback `0b7e2328` = 0.4.10; clubbed with 0.4.11, deployed together as ONE deploy at version 0.4.12; status corrected 7 Dec 2026)
In plain words: creating a game starts with choosing the game, on three picture cards with a radio each; nothing is chosen for you.
### Changed
- `public/screens/create.js`: Step 1 is **Choose your game**. A `fieldset` with `role="radiogroup"`, `aria-required="true"` and a visible legend holds one card per game, in this order: Corporate Housie (Tambola), Corporate Bingo, Corporate Lucky Draw (any other live game follows). Each card is a `label` (the whole card is the click target) with the game's logo, its name and a native radio (arrow keys and space work as the browser gives them). No radio is ticked on load, also when a link names a game (`#/create/<id>` only marks the card and puts the focus on its radio). Continue and "Free up to 10 people" are disabled until a game is chosen; pressing on without one (Enter in the form) shows "Please choose a game to go on." (`role="alert"`) and focuses the radio group. One card per row on a phone. The chosen game's short line, facts and price line appear under the cards. Games that are "Opening soon" or "Coming soon" stay calm tiles without a radio. The game's own screen still makes the draft (nothing changed in the games).
- Logos: `public/icons/game-tambola.svg`, `game-bingo.svg`, `game-luckydraw.svg` are exact copies of the badges the Games bar and each game's site already show (extracted from `public/gamesbar.js`; no new or redrawn art). A game without one shows the console icon.
- `public/core/steps.js`: new stage `choose` used by the Create page only: "Seven steps to run your game", Step 1 of 7 is Choose your game, the existing six steps are numbered 2 to 7, and a line says the game's own screen takes you through the rest and may count them its own way for now. The game screens still count 1 to 6 and are NOT changed in this release. My games, Billing and "Start from an earlier game" keep the six-step wording (the game's own numbers).
- Server side: new `POST /auth/begin` in `functions/_lib/auth-core.ts` (signed-in, rate limited): no game, an unknown game or a game this console does not talk to is refused with 400 `choose_game` and "Please choose a game to go on."; `api.startNew` asks it first and refuses a missing game itself. Opening a game that already exists (My games, Home, Billing: `handoff` with an id) does not use it.
- Billing: a returned Moneypenny credit is shown as its worth in rupees with the US$ worth beside it, exactly as the console's server sends it (credits, US$ and rupees; the server holds no word for the currency the game was paid in, so none is claimed), and one sentence says the amount is shown in rupees and in US$. Known limits (left as they are, UI only): the Home "To do" list shows at most 3 items; a completed game is one collapsed line.
- `public/sw.js`: cache `console-shell-v4` (was v3); the stale "v2" comment is fixed. The Games bar address `?v=` is not changed (the Games bar did not change; every script and style address already gets `?v=<commit>` at build).
### Tests
- `tests/release-0-4-12.test.ts` with mutations `tools/mutations/c0412-*.json` (preselected radio, enabled Continue, server accepts an empty game, picker below the steps, and more); a Pay double-tap test with `c0412-pay-double-tap`. Older tests that pinned the tile screen, the six-step Create banner or the release list were updated.
### Not changed
- Prices, refund rule, currency rules, seller identity, the payment chain, the three games.

## 0.4.11 - 6 Dec 2026 (not deployed when written; LIVE since 6 Dec 2026 13:01 IST inside the 0.4.12 deploy `8a5b4cf6-ecea-4ac3-84b7-c54b2ef8c4e2`; never deployed alone; status corrected 7 Dec 2026)
In plain words: Pay in Billing opens the payment window instead of sending the organizer back and forth between the console and the game; Copy Payment Link works again.
### Fixed
- Root cause (seen live on a real phone, Housie 1.17.8 + console 0.4.10): Pay called `openGame(ctx, g, "pay")`, a hand-over to the game's `signin.html?...&to=pay`. Housie, Bingo and Lucky Draw all ignore `to` and land on `zc.html?e=<id>`, whose unpaid-game screen says the organizer pays in the console with an "Open my console" button, so console and game sent each other round in a circle. None of the three games has a payment window of its own (their pay routes answer 410 and their CSP has no payment host), and the console had no organizer pay screen of its own.
- `public/screens/ui.js`: `openGame(ctx, g, "pay")` (Billing Pay, Home "Waiting for payment", My games Pay) now calls the console's own pay route and opens the console page `/pay/<token>` in the same tab. The game is never asked. The organizer's sign-in e-mail is kept for that tab (`cg-pay-email`, session storage, never in the address) and fills the payment page's e-mail box.
- `public/core/api.js` `payLink(game, eid, {item, currency})` now calls `POST /pay/link` on the console (it asked the game's own `/api/z/<id>/paylink`, which answers 410 since payments are console-only, so "Copy Payment Link" could never make a link). The answer must be a console `/pay/<token>` address. `item` is the game row's `cap` (the same size the shared pay step sends).
- Currency: Billing has an INR / US$ switch (kept for the browser session with the choice a link made on entry); nothing chosen = the visitor's country decides (the route's existing rule). The chosen currency travels with the link.
- `public/pay-link.html` / `.js`: a Back to your console link; the e-mail box is filled for the organizer who pressed Pay.
- Cache: `public/sw.js` cache name `console-shell-v3` (was v2) and the Games bar address `?v=4` (was 3) in `public/index.html` / `public/signin.html`, so a browser that held the old shell fetches the new Pay code. Every module address inside the shipped scripts already gets `?v=<commit>` at build (`tools/cache-bust.mjs`), so billing.js, ui.js, api.js and pay-link.js change address with the commit.
### Not changed
- The games (Housie 1.17.8, Bingo 1.8.4, Lucky Draw 1.6.5): no game-side Razorpay call, no new route, game CSP unchanged. The `to=pay` word of the hand-over contract is simply no longer used by the console.
- No price, seller identity, brand or MNP_MASTER_SECRET.
- Tests: `tests/release-0-4-11.test.ts` with mutations `tools/mutations/c0411-*.json`; the two older tests that expected the game's paylink address now expect the console's.

## 0.4.10 - 6 Dec 2026 (not deployed when written; LIVE since 6 Dec 2026 08:30 IST: deploy `0b7e2328-2a7c-4487-9db7-384207c58bce`, rollback `303b22ce` = 0.4.9; status corrected 7 Dec 2026)
In plain words: a browser that held an older console now picks up the new one on its next normal load, so Start opens the game again; a link can pick rupees or US$ for the pay step.
### Fixed
- Cache: `tools/cache-bust.mjs` `versionImports` gives every local module address inside the shipped scripts `?v=<commit>` (static and dynamic imports, `/copy/en.json`; never `/sw.js`). `_headers`: `Cache-Control: no-cache` on every page and `/copy/*`. `public/sw.js`: network first (the kept copy only when offline), cache `console-shell-v2` (v1 copies dropped on activate).
- Build guard: `node build.mjs` refuses without `--env live|preview|test`; new `tools/deploy/deploy.mjs` refuses a dist/ that is not a live build for branch `main` (then runs wrangler). Lucky Draw preview origin `corporate-luckydraw.pages.dev`.
- `public/core/errors.js`: `wrong-address` has its own sentence (reload, Start again, help address).
### Added
- `public/core/currency.js`: `?currency=INR|USD` on entry kept for the session (`cg-currency`) and added to the game's one-time sign-in address; the pay step (`packages/game-pack/zc-flow.js`) preselects `?currency=` from its own address. The person reads "US$", never "USD".
- Tests: `tests/release-0-4-10.test.ts` (C1-C3, G1-G3, E1, CY1-CY3, V1), each with a mutation in `tools/mutations/c0410-*.json`.
### Needs
- The games pick up the pay-step change only when they vendor this game-pack, and their sign-in page must keep `currency` on the way to the setup page.

## 0.4.9 - 6 Dec 2026 (not deployed when written; LIVE on 6 Dec 2026: deploy `303b22ce` (the rebuilt live build; first deploy `3c14a70d`), rollback `5b57b907` = 0.4.8; status corrected 7 Dec 2026)
Numbering: rebased onto live 0.4.8 (CON-CRON-1, PR #19 + release stamp 3fc869b); 0.4.8 stays the previous release, the /cron/sweep code is unchanged.
In plain words: prices in Indian rupees in India and in US dollars elsewhere, with a switch on the pay screen.
### Added
- `functions/_lib/pay-core.ts`: `PRICE_TABLE` (the one list, housie common.js TB.PACKS, exact figures), `currencyByCountry` (request.cf.country, else CF-IPCountry: IN = INR, other = USD, unknown = INR), `currencyOf` (the host's choice wins; anything but INR/USD = refused), `sizesIn`.
- `/pay/quote`: takes `currency`, asks Moneypenny's quote in it, answers `currency`, `currencyDefault`, `sizes` (eight sizes in that currency).
- `/pay/link`: the shared pay link carries the host's currency (Moneypenny stores it on the link, PR #8); 400 `currency` for anything else.
- `/pay/pay` and `/pay/buy`: send the chosen currency to Moneypenny `/v1/game_pay/start` (was the fixed `"INR"`); Moneypenny's order keeps it. 400 `currency` for anything else.
- Pay step (`packages/game-pack/zc-flow.js`): an INR / US$ switch, remembered in sessionStorage (`zf-paycur`) and sent with each order; figures and the eight sizes in the chosen currency only; no GST line.
- Tests: CUR-1..4 in `tests/pay-core.test.ts`, CUR-UI-1..2 in `tests/pay-step.test.ts`.
- Fix round 1 (audit console-049-A): the currency switch and the prize-currency list read "US$" (was "US$ USD" / "$ USD"; internal codes stay USD); tests CUR-UI-3 (no visible "USD") and PRICE-GUARD (a lower price or a request amount never sets the charge). Left as is, noted: the INR worth line shows only ₹ (L1); the host's choice lasts per browser session (L3).
### Needs
- Moneypenny 0.5.0 (USD from the table, currency on quote) and IT Services 0.3.0 (USD credit orders) before a US$ payment can reach Razorpay.

## 0.4.8 - 6 Dec 2026 (not deployed when written; LIVE on 6 Dec 2026: deploy `5b57b907` (first attempt `0ef85d58`), rollback `3547a635` = 0.4.7; status corrected 7 Dec 2026)
In plain words: the credits-back check and the daily clean-up run on time even when nobody has the console open, and the cron Worker no longer holds any console key (CON-CRON-1). Branch `con-cron-1`, from the 0.4.7 head 7d4eb03. Not deployed.
### Added
- **`POST /cron/sweep`** (`functions/cron/sweep.ts` -> `functions/_lib/cron-core.ts`): runs the already-audited `returnCancelled` and, on the daily run (`{"daily":true}`), `purgeExpired` + `purgeOld`, with the console's own settings and database. Answers counts only.
- **`CRON_SWEEP_TOKEN`**: the route's one key (Pages secret, at least 32 characters). Unset or short -> **503** (the route is shut, the default until deploy); missing or wrong `Authorization: Bearer` -> 401 before anything runs (constant-time compare); POST only (405); at most 6 accepted calls an hour (429). Wrong-token attempts are not rate-counted (audit A-L2, noted: a 256-bit token cannot be guessed, and the existing rate pattern counts per accepted caller).
### Changed
- **The cron Worker `apps/cron` (`corporate-console-cron`)** now has NO D1 binding, imports nothing and holds NO console key (no `CONSOLE_SIGNING_KEY`, `SESSION_PEPPER`, `MNP_KEY`, `MNP_SECRET`); it only POSTs `CONSOLE_ORIGIN/cron/sweep` with the token (00:00 IST daily, and every 30 minutes).
- **New deploy order** (`docs/GO_LIVE_RUNBOOK.md` 2.8): make ONE token at deploy (`openssl rand -hex 32`), pipe it from stdin into the Pages project and the Worker (`wrangler ... secret put CRON_SWEEP_TOKEN`), never print it; deploy Pages first, then the Worker. The runbook no longer copies console keys into the Worker or a database id into `apps/cron/wrangler.toml`.
### Tests
- `tests/cron-sweep.test.ts` CC-1 to CC-8 (CC-8, audit A-L1: a game already `returned` is skipped by the sweep's own branch: no second Moneypenny call, no new claim, a reopen recorded as a fault). `tests/release-0-4-8.test.ts`.

## 0.4.7 - 5 Dec 2026 (not deployed when written; LIVE on 5 Dec 2026: deploy `3547a635`, rollback `76a37a57` = 0.4.6; status corrected 7 Dec 2026)
In plain words: a paid game cancelled before it starts gets its payment back as Moneypenny Credits (owner ruling of 5 Dec 2026, priority 1). Branch `console-cancel-credit`, from the live 0.4.6 stamp cdb136b. Not deployed.
### Owner ruling (recorded in `docs/CONSOLE_DECISIONS.md` and `docs/SUITE_RULES.md`)
- The only chain for every game: any website or product -> console -> Moneypenny -> IT Services by Rajat Agarwal -> Razorpay.
- Refund = Moneypenny Credits, valid for 365 days, ending at the end of the 365th day; for the Organizer and Host a credit to use again within 365 days. Never money back down the chain.
- The one sentence on this path: "If you cancel a paid game before it starts, your payment comes back as Moneypenny Credits, valid for 365 days. Unused credits end at the end of the 365th day."
### Added
- **(1) credits back for a cancelled paid game.** `functions/_lib/cancel-credit.ts` (`returnCancelled`). For each game the console took payment for (`pay_order`), it reads the game's OWN card through the signed `games` channel every game already has (`/api/console/games`, no new channel, no bridge change). Only when the card says `cancelled` (role organizer; a card that gives `cancelledMs` must give it before `startMs`) AND Moneypenny's `/v1/game_pay/status` says paid with a `hold_id` does it call `POST /v1/refund` `{type:"order", hold_id}` (Moneypenny's existing route, `src/spend.js` refundOrder). Moneypenny puts the credits back with the expiry they were bought with.
- **(2) never twice, never lost.** One `pay_refund` row per game (migration `0005_pay_refund.sql`): `due` -> `returned` (final). The same request body gives the same idempotency key, so Moneypenny repeats its first answer; its `nothing_to_return` counts as done. A failed or unclear call keeps the row `due` with a growing wait (2 minutes up to once a day), never dropped. A one-minute lease stops two runs working on one game.
- **(3) runs without the console open.** The cron Worker (`apps/cron`) has a second trigger every 30 minutes (the daily clean-up still runs only at 00:00 IST); the console's own pages do the same check at most every 10 minutes (`lazyReturnCancelled`, like `lazyPurge`); Billing asks for the signed-in person first.
- **(4) Billing "Your credit"** asks the new `POST /pay/credits`: it lists the games whose payment came back, each with its own valid-until date from Moneypenny, and the Moneypenny Credits (rupee sign, every figure from Moneypenny's `/v1/balance` and `/v1/quote`).
- **(5) wording.** The owner's sentence replaces "If a paid game is cancelled, the unused amount stays as credit for 365 days." (Billing) and "Nothing is charged." (the cancelled banner in My games and in the shared game screens `packages/game-pack/zc-flow.js`).
- **(6) payment notes are kept for ever** (owner decision of 5 Dec 2026: "How long payment notes are kept: for ever"). A `pay_order` note of a game that was paid (`told`), a note with a credits-back row, and every `pay_refund` row are never deleted by the system (`RETENTION.paidPayNotes`, `purgeOld` in `pay-core.ts`). Only a note of a game that was never paid (a pay step started and left) goes after 90 days, as before (`RETENTION.unpaidPayNoteDays`). A game booked months ahead and cancelled before its start therefore always gets its credits back. `tests/rules-410/retention-wording.test.ts` checks it (with and without a table prefix); mutations `retention-paid-note-purged`, `retention-refund-row-note-purged`.
### Game pack: Bingo 1.8.1 question marks kept
- Merged `game-pack-question-marks` (e53f51c): the question marks on step 1 of the organizer flow, which Bingo 1.8.1 runs live, are now in the console pack, so a later vendor-pack run keeps them. The cancelled-game wording in `packages/game-pack/zc-flow.js` is kept too.
- The step-1 section of `zc-flow.js` (the screen and the date/time/zone helpers) is now byte-identical to Bingo's live copy, including Bingo 1.8.0's zone names ("Gulf time (UTC+4)", "UK time (UTC+0/+1)", ...). Housie and Lucky Draw get these names on their next pack copy.

### Fix round 1 (audit 047-A FAIL on 291e335) and owner rulings of 5 Dec 2026
- **H1 every note gets its turn.** New table `pay_check` (migration 0005): when each note was last looked at; a run takes the organizer+game pairs looked at longest ago, reads that organizer's whole card list ONCE and checks every note of the pair. A game that is over with nothing to return is set aside (`done`). Tests: 120 older notes of the same organizer, and 150 other organizers' notes.
- **H2/M1 a reopened game.** The card is read again right before each refund call; a game on again parks the row as `void` (looked at again if it is cancelled once more). A game seen on again AFTER its credits came back becomes `reopened_after_return` (with `fault_ms`), listed for the owner at `GET /stats/pay-faults` (owner key, no e-mail) and logged by the cron with `console.error`. Go-live gate written in `docs/CONSOLE_DECISIONS.md`, `docs/KNOWLEDGE.md` and `docs/PAY_STEP_DEPLOY.md`: no game switches `PAY_VIA_CONSOLE` on until it refuses to reopen a console-paid cancelled game.
- **L1** a `due` row is retried even when its note is gone (the run also starts from `pay_refund`), and a note with a credits-back row is never purged.
- **L2** `settle()` is NOT changed (an earlier report said it was): a game cancelled before it was told it is paid is covered by this check instead (its note stays, the card says cancelled, Moneypenny says paid).
- **L3** payment notes kept for ever (see (6)); the sealed e-mail stays with them by the owner's choice; `docs/PAY_STEP.md` says so.
- **L5** `POST /pay/credits` is limited to 30 per person per hour (`CREDITS_PER_HOUR`, answer 429 "slow"); the Billing row reads "Your Moneypenny Credits" (it is the whole Moneypenny balance) with the cancelled-games count under it; the deploy steps list migration 0005 and the cron's `MNP_KEY`/`MNP_SECRET` (`docs/GO_LIVE_RUNBOOK.md` 2.8, `docs/PAY_STEP_DEPLOY.md`).
- **Owner: only a complete payment.** "no refund applicable if payment not done": the refund is asked only when Moneypenny's status says paid (both flags), gives the hold, and no credit order of the game is still open. A part-paid game gets nothing (test).
- **Owner: 365 days from the cancellation.** Moneypenny gives the returned credit its date (being changed there: the end of the 365th day, IST, from the return). The console keeps the `expires_at` of Moneypenny's refund answer (`pay_refund.expires_ms`) and shows Moneypenny's dates only; nothing is worked out here.
### Fix round 2 (audit 047-B FAIL on c0ebebf)
- **H1, M4 only what is due is read.** `pay_check` is now a turn mark per note with `next_ms` (when it is next looked at) and two indexes; a run reads only due notes, never the whole of `pay_order`. A game that is over, cancelled after its start or a day past its start is set far ahead and never read again; returned credits are watched every 6 hours until a day after the start; a game no longer listed, once a week. Notes are stamped in batches. One organizer that fails never stops the others. Tests: 600 kept notes of one organizer, another organizer's 600 failing notes, and a run after everything is looked at reads a handful of rows with no full table scan (`EXPLAIN QUERY PLAN`).
- **M3 inside the Free plan's limits.** One run keeps to 45 outside calls (cron; 40 on the daily run, 40 for Billing, 27 for the pages run) and 400 database calls; what does not fit is NOT marked as looked at and comes first next time. Docs now say: returned on the next run with room, or sooner when the console's pages or Billing run.
- **M1 a failed earlier order.** Only an order still waiting for a payment (`awaiting_payment`, `pending_rail`) counts as open; a game paid in full after an earlier order failed gets its credits back.
- **M2 the returned credit's own date.** Billing shows each returned game's date from Moneypenny's refund answer (`expires_at`, being added in Moneypenny 0.4.2's next round), or "valid for 365 days from the cancellation date" when it has none; the account's soonest date (`next_expiry`) is no longer shown or sent.
- **L2** a game back on after its credits came back is not counted as a returned game in Billing. **L3** a never-paid-looking note past 90 days goes only once Moneypenny says the game is not paid (5 a day from the cron, 3 per pages run); it is no longer purged on every pay request.
- Migration 0005 (not run anywhere yet) changed: `pay_check(order_ref, email_hash, game, eid, next_ms, checked_ms)`, `pay_mark`, index `pay_order_made`; `pay_order_who` dropped (nothing reads it).
- Tests: `tests/cancel-credit-limits.test.ts` (new; the Free-plan limits enforced the way Cloudflare does), `tests/rules-410/retention-wording.test.ts` (L3). Mutations: five `cancel-credit-*` rewritten for the new code, seven new.
### Tests
`tests/cancel-credit.test.ts` (new; mutations `cancel-credit-*`), `tests/release-0-4-7.test.ts` (new). `wording-g` holds the new sentence; the older release tests moved down one row; `sitemap-content`/`seo` read the 0.4.7 date; the fake Moneypenny gained `/v1/refund`, `/v1/balance` and `hold_id`.
### Not changed, on purpose
No price, seller identity or `MNP_MASTER_SECRET`. No bridge or contract change. Before a deploy: run `migrations/0005_pay_refund.sql` on the console database; give the cron Worker `MNP_KEY` and `MNP_SECRET` from the existing `api_console` Moneypenny key (BOSS sets them at deploy with `wrangler secret put` from stdin; names only here, never in this repo). Housie must stop a console-paid cancelled game from being moved to a new date once its credits came back (described in the pull request; not done here).

## 0.4.6 - 4 Dec 2026 (not deployed when written; LIVE on 5 Dec 2026: deploy `76a37a57`, rollback `e32143c3` = 0.4.5; status corrected 7 Dec 2026)
In plain words: the pay step opens (owner go of 4 Dec 2026, kept from the first commit of this branch), and the seven open follow-ups CONSOLE-0.4.6 / CL-CONSOLE-07 are done. Branch `console-0.4.6`, from the live 0.4.5 stamp 0328e97. Not pushed, not deployed.
### Settings (the WIP commit f5c9854, kept)
- `wrangler.toml`: `MNP_URL = "https://moneypenny.corporatetambola.com"` (the only payment system the console calls) and `PAY_VIA_MONEYPENNY = "1"` (the pay step is open). `PAY_VIA_CONSOLE` is NOT a console setting: it is each game's own switch (its old pay screens redirect to the console when it is "1"); this repo does not set or read it. The spend key and the signed-notice secret (`MNP_KEY`, `MNP_SECRET`, `MNP_WEBHOOK_SECRET`) are Pages secrets, names only: whether they are set was NOT checked from this clone. The WIP note said "no code changes" and "set as secrets": that is replaced by this entry.
### Fixed and added (items 1 to 7)
- **(1) the customer-text guard reads more.** `tests/customer-text-guard.test.ts` now also reads one-word labels (a capitalised word such as "Free", and a one-word value after label, text, title, placeholder, name, note, message or caption), every string of `functions/**/*.ts` (server replies, the report mail, messages), the shared game screens (`packages/game-pack`) and the report text (`packages/report/src`). A small reader (`lex`) replaces the old quote matching: a regular expression with a quote in it can no longer pair with a real string. Found and fixed: first-person wording in the shared game screens ("We could not load the game log", "We could not reach the service", "We start in a minute", "We are taking a short break", "We could not make/read that picture", "join our", "Our games are designed"); each now speaks to the visitor or says what happened.
- **(2) the only free phrase is "Free up to 10 people".** New rule `free` in the guard. Fixed: "Published, free game" and "It is a free game" (My games status, `public/core/status.js`), "Free game" (`public/screens/ui.js`), the aria label "start a free ... game" (`public/screens/create.js`), the same words in the shared game screens, and two older What's-new sentences (0.4.3, 0.4.4). The status now reads "Published, nothing to pay"; the pill "Nothing to pay".
- **(3) the Publish step never mentions payment.** For a draft the console banner no longer says "Then pay (step 6)" or "Next: Step 6 of 6: Pay"; its Next line is "after you press Publish, the game tells you if anything is left to do". The game screen's rehearsal cards on step 5 say "Opens after you publish". Step 6's own sentence says only a game of more than 10 people pays. `tests/publish-step-no-payment.test.ts`.
- **(4) one legal line.** Participant details are deleted within 24 hours of the game; winners and the result record are kept 365 days; billing records are kept as the law requires. Same words on the front page, the payee page, the games page, llms.txt, the shared game screens, the Account table, the privacy strip, the deleted-game note and the report mail (`functions/_lib/retention.ts` holds the line; `tests/legal-line.test.ts`). The older R13 test (`tests/rules-410/retention-wording.test.ts`) now holds the new line.
- **(5) the "Credits are refreshing" message** is now: "Payment is not available just now, so it has not started and nothing has been taken from you. Please wait a few minutes, then press the button again. The game stays as it is." (`functions/_lib/pay-core.ts`, the shared game screens, the payee page.)
- **(6) the Games bar test is reproducible.** The bar this console ships (v3) is kept in `vendor/gamesbar/` with its SHA-256 in `vendor/gamesbar/CANONICAL.json`; `tests/gamesbar.test.ts` compares the site's copy with it and with the recorded hashes, and no longer reads a folder outside git. **Where the canonical bar lives:** the `corporate-games-bar` source folder on the owner's laptop, `C:\ct\test-sites\corporate-games-bar` (not in git). That folder holds a NEWER bar (v6); it was not copied in, because it changes what every visitor sees. Copy it in only on the owner's decision (then update the vendored files, `public/`, and the hashes together).
- **(7) the paid path, end to end against fakes (no switch flipped).** The console calls only Moneypenny. Moneypenny's IT Services rail calls IT Services' `/api/pay/credit-order` (itservices-site PR 8, branch `its-0.2.2-credit-orders`). `tests/pay-chain-its.test.ts` runs the REAL `credit-order.js` (and its `_lib.js`) and the REAL `itservices-rail.js` of Moneypenny, copied byte for byte into `tests/support/its/` (`SOURCES.json` records repo, commit and SHA-256), behind a fake Moneypenny (`tests/support/fake-moneypenny.ts`, new `rail` and `inrPacks` options) and a fake Razorpay order call (`tests/support/fake-its.ts`). Covered: organizer buy to window to confirm to credits to game paid and told once; the payment-link path; wrong order or signature pays nothing; IT Services refusing (wrong site key 401, pack not on its list 400, rupee amount differing from its price 400, no payment keys 503, Razorpay down 502); IT Services down; Moneypenny's payment side not configured (what its `/health` shows today); Moneypenny down. Every refusal gives the kind words and takes nothing.
### Tests
`tests/pay-chain-its.test.ts`, `tests/publish-step-no-payment.test.ts`, `tests/legal-line.test.ts`, `tests/release-0-4-6.test.ts` (new); `customer-text-guard`, `gamesbar` (changed); the older release tests moved down one row; mutations `customer-text-free-label`, `customer-text-one-word`, `customer-text-server-reply`, `paychain-*`, `legal-line-*`, `publish-step-*`, `gamesbar-vendored-copy-edited`, `release46-*`.
### Not changed, on purpose
No price number, refund wording or seller identity. No migration, bridge code, contract or secret. The games must take the new shared screens (`tools/vendor-pack.mjs --game <game>`) to show the new wording and messages. Audit: not yet audited. Rollback: re-promote the live 0.4.5 deployment (read its id in Cloudflare first).

## 0.4.5 - 2 Dec 2026 (not deployed when written; LIVE since 2 Dec 2026: deploy `e32143c3-76cd-4d15-b6ee-a42bfe7c9197`, rollback `6888f90a` = 0.4.3; status corrected 7 Dec 2026)
In plain words: tests and test files only. No page, screen or setting changes. Fixes after the independent audit of 0.4.4 failed.
### Fixed
- **(a) place-word list.** `tests/no-address.test.ts` now holds eleven words: the earlier seven, plus the building name, the sector, and both spellings of the second city (the colony word stays). The word count check says 11. The words stay split into pieces inside the test, and the planted-word self-test now plants every one of the eleven in a sentence.
- **(b) no plain word anywhere.** The two mutation files `no-address-in-page.json` and `no-address-in-source.json` used to carry the plain words, and the test header claimed none existed. Their planted text is now written with unicode escapes for some letters of each word; the JSON reader turns them into the real word only when the plant is applied. A new mutation, `no-address-new-words-in-page`, plants the four new words. A repository-wide case-blind search for the words returns nothing (checked on the whole tree, tracked and untracked files, node_modules excluded).
- **(c) one general customer-text guard.** New `tests/customer-text-guard.test.ts` builds the console and reads what a visitor can read (page text, the content/aria-label/alt/title/placeholder words, every sentence-like string of the script files, the JSON notes and copy file, llms.txt and robots.txt; code comments and one-word code keys are left out) and fails on: erase, erased, erasing, erasure; first-person we, our, us (three exact owner sentences are whitelisted: the billing line, the footer ownership line and the winners line; none of them is in the console's own text today); Rs before a number; and violation, penalty, banned, blocked, forbidden, illegal, you must, terminated, suspended, fraud, abuse, denied, rejected, invalid. The built text already passed with zero offences, so no wording had to change. Four plant mutations (`customer-text-erased` on the pay-link page, `customer-text-penalty` and `customer-text-we-back` on the 404 page, `customer-text-rs-back` on the Create screen) each turn it red.
- **(d) the three tests that already failed on 0.4.4.** The status-matrix scenario walk needs about 7 s on this laptop and bun's default limit is 5 s: it now has an explicit 60 s limit and passes. `tests/gamesbar.test.ts` (the canonical-hash test) still fails: the canonical bar folder on this laptop is a newer version (v6) than the copy here; copying it over would change the Games bar, which this release does not do. `tests/seo.test.ts` line 154 passed here, both on its own and in the full run (it is date-dependent, so it is still to watch). Full run of `bun test --isolate tests`: 1505 pass, 1 fail (the gamesbar canonical hash only).
### Version
- `package.json`, `releases.json` (so the built `version.json` and the version shown on the pages) and the release tests are at 0.4.5. The older release tests moved down by one row.

## 0.4.4 - 2 Dec 2026 (not deployed when written; no deploy of its own recorded: its independent audit failed and its content went live in the 0.4.5 deploy `e32143c3` of 2 Dec 2026; status corrected 7 Dec 2026)
In plain words: wording and legal fixes only. Nothing about how a game is made, paid or played changes.
### Changed (owner orders of 2 Dec 2026)
- **G-2 one name.** The first game is called "Corporate Housie (Tambola)" in `config/games.json`, the chooser, the Games bar, the payment names (`functions/_lib/pay-core.ts`) and every card.
- **G-3 one free wording.** "Free up to 10 people" on the chooser cards and on the Create buttons (`FREE_LINE` in `public/screens/create.js`, `chooser.mjs`). The older "Try it first ... no prizes, no payment" line and the "Try a free game" button text are gone.
- **G-4 no size boast.** No "Up to 100,000 people" and no "or 1,000 when a Host calls the numbers" on the chooser cards or on the Create tiles. The numbers stay in `config/games.json` because the vendored core 0.1.0 manifests own them (`build.mjs` conformance stops the build if they differ); a core release is needed to change the data itself.
- **G-5 sign-in.** The "Tick this box to agree" box is gone. A plain "Get your code" button, then one line of links: Terms and Conditions, Privacy and Data, Game rules (all on Home's `/terms` page, `TERMS_URL` in `public/core/boot.js`). The sign-in request still sends `consent: true`; the server is unchanged. Billing: "No refunds..." is now "If a paid game is cancelled, the unused amount stays as credit for 365 days." Cookie-banner text: "erased" is now "deleted".
- **G-6 Games bar.** The shared bar source is untouched (its checksum test still pins it). The built copy now (`consoleGamesBar` in `visible-games.mjs`, called by `build.mjs`) names each game as the config does, opens that game's Create screen in this console, and drops the Lucky Draw "Coming soon, ask for it" note. Hidden games are still left out of the built bar.
- **G-8 words.** Rupee sign instead of the older short form in prices and billing; "Our games are..." on the pay link page is now "These games are..."; one internal constant no longer says "by us".
- **G-10 prices.** The console never held a price list; it shows what each game answers. Only the rupee sign changed. No festive banner or eight-pack price text exists in the console (a test guards it).
- **Mark 139 (owner order 25 Nov, repeated 2 Dec 2026).** The small mark १३९ (6px, bold, dark blue, thin dark red line) at the very top centre of every page, once per page, never blocking a click, hidden from screen readers. Markup and CSS are copied from the open Mark 139 pull request (corporate-console #10): `public/core/tokens.css`, `packages/game-pack/pack.css`, the six HTML pages, the games page (`chooser.mjs`), the what's-new page (`seo.mjs`) and the sign-in link page (`functions/_lib/auth-core.ts`). Guard: `tests/mark139.test.ts` (source pages, pages made by code and every page of a real build); mutations `mark139-*`. If #10 merges first, take its markup unchanged: the lines are identical.
- **X8 only India (owner ruling of 2 Dec 2026, binding).** No page, document, structured-data block, llms file or mail template names the city, the area, the street, the building, the postal code or the state: the country, India, is the only place named. A search of the whole source found none to remove here; `tests/no-address.test.ts` now reads every text file of the source and of a real build and fails if one comes back (plant-checks `no-address-in-page` and `no-address-in-source`). The payee wording stays: IT Services by Rajat Agarwal, through Razorpay.
### Not changed, on purpose
- `rehearsalMax` 20 and `caps.auto` 100000 in `config/games.json` (core 0.1.0 owns them). Nothing displays them now.
- `public/gamesbar.js` canonical source: the same one-word name change must be made in the `corporate-games-bar` source before the next re-copy.
- No money flag, pay contract, bridge, pack, secret, setting or migration touched. Server message "Please tick the box to continue." in `functions/_lib/auth-core.ts` stays; the screen can no longer reach it.
### Tests
`tests/wording-g.test.ts` (7 tests, one per item group; fails on 0.4.3, passes now); nine mutations `wording-g-*` in `tools/mutations`; `tests/release-0-4-4.test.ts`. Older release tests moved down by one release.

## 0.4.3 - 1 Dec 2026 (not deployed when written; LIVE since 1 Dec 2026 23:15 IST: deploy `6888f90a-789f-43d2-a3cf-e530e1373b11`; status corrected 7 Dec 2026)
In plain words: the console now reads the address a person arrives with. This is step 1 of "every game is reached only through the console". It does not switch any game on.
### Changed
- **`?demo=<game>`** (the "Try a free game" and "Try the demo" links on Home) opens Create with that game marked, its "Try a free game" button focused and one line saying what to press. It still works after signing in with the code on the same page. Home's `from=` and `visit=` words are still ignored.
- **`GET /auth/pubkey`** answers one plain line, `<kid>:<public key>`, which is the value a game takes as `CONSOLE_PUBKEYS`. It is derived from `CONSOLE_SIGNING_KEY` when asked; only the public half is returned. No key has to be changed or typed anew. Not yet tried on Cloudflare (not deployed).
- **`?game=<game>&eid=<id>`** (a game's redirect to the console) opens My games with that game marked, or says it is not in the list.
- New file `public/core/intent.js`. The question part leaves the address bar once read; nothing is stored.
### Not changed and not covered
- No money flag, pay contract, bridge, pack, secret, setting or migration touched. Following a link creates, opens and pays nothing.
- The one-tap link in the sign-in e-mail opens the console's front page, so the arriving link is forgotten on that path (the 6-digit code keeps it).
- While a game's bridge is off, its tile answers "not open yet" as before.
- Tests: `tests/arriving-link.test.ts` (new), `tests/release-0-4-3.test.ts` (new); the older release tests now read their rows one place lower. Audit: not yet audited. Rollback: not needed before a deploy.

## 0.4.2 - 30 Nov 2026 (LIVE: production runs 0.4.2 built from commit 569537ef3fa5; Cloudflare Pages deploy id cf852866; rollback id 9398f062; released 30 Nov 2026, 04:08 IST = 2026-11-29T22:38:18.158Z, the stamp in releases.json)
**Live status (reconcile of 30 Nov 2026).** Console 0.4.2 is live. Source: the person who deployed it. Facts as given: built from commit `569537ef3fa5` (the release-stamp commit, on top of the 0.4.2 release merge f0e2fce); release time as stamped in releases.json; Cloudflare Pages deployment id `cf852866`; rollback id `9398f062` (the previous live deployment, 0.4.1). Checked after the deploy: `/version.json` says 0.4.2; `/`, `/changes`, `/api/me`, `/sitemap.xml` and `/llms.txt` answer 200; the D1 binding and 11 settings are present; `OWNER_NOTICE_EMAIL` is NOT set, so the brand mailbox fallback applies, and its Cloudflare mail forward rule is enabled (no test mail was sent, so delivery to the forward target is not proven). Not re-checked from this clone (no access to Cloudflare). This reconcile changes records and tests only, no product code. Older lines in this entry that say "not live" or "before the deploy" were written before the deploy and are superseded by this note.
Branch `release-0-4-2`, cut from the default branch at 2915e0a. Before this deploy live was 0.4.1 (built from commit 59df455, Cloudflare deploy id 9398f062, its own rollback id 5221e107: see the 0.4.1 entry). In plain words: nothing changes on screen; one runtime line changes where a failure notice goes.
### Changed (runtime, one line)
- **Failure-notice fallback address.** When `OWNER_NOTICE_EMAIL` is not set, the no-names failure notice of the game report (`functions/_lib/report-core.ts`, `ownerAddr`) goes to the brand mailbox `grievance@` on corporatetambola.com instead of a personal address that was written in public code (PR #14). Before the deploy, either confirm that mailbox forwards or set `OWNER_NOTICE_EMAIL` in the Pages project. (Done at the deploy: `OWNER_NOTICE_EMAIL` is not set and the mailbox's mail forward rule is enabled.)
### Changed (comment, docs and tests only; PR #13 and the 0.1.1 bridge tests)
- **Example e-mails.** Docs, comments and tests use `asha.rao+x@...` (name example) and `organizer@example.com` (an ordinary non-test address) instead of a real person's address. The comment in `functions/_lib/me-core.ts` changed; its code did not.
- **Test fixes.** `tests/accessibility.test.ts` turns the Windows backslash into `/` before comparing page paths; `tests/consent-decline-everywhere.test.ts` builds an import string so `tsc` is clean. The checks themselves are unchanged.
- **Docs.** `docs/GAME_PAY_CONTRACT.md`: bridge 0.1.1 or later is required (`MARK_LEASE_MS`); `docs/KNOWLEDGE.md`: how the tests are run on Windows. CHANGELOG gained the 0.1.1 and 0.1.0 entries and the 0.4.1 live note.
- **Tests added.** `tests/bridge-stale-marking.test.ts` (the 0.1.1 regression tests for the bridge lease; no bridge code changed).
- **Release tests.** `tests/release-0-4-2.test.ts` (new) checks 0.4.2 on top; since the reconcile of 30 Nov 2026 it requires the stamped release date 2026-11-29T22:38:18.158Z (a blank date fails; `sitemap-content` and `seo` require its lastmod 2026-11-29 too; mutation `release42-date-filled` now blanks the stamped date), package.json, CHANGELOG, KNOWLEDGE and the build. `release-0-4-1`, `release-0-4-0` and `sitemap-content` now check 0.4.1 as the second row and handle the blank date of the newest row. Mutations `release42-*` added; `release41-package-version-old` removed (package.json is now checked by the 0.4.2 test).
### Not changed
- No money flag, pay contract, bridge, pack, secret, migration, dependency or shipped screen touched. `PAY_VIA_MONEYPENNY` and `PAY_VIA_CONSOLE` stay OFF.
- Audit: not yet audited. Rollback: re-promote the previous live deployment `9398f062` (0.4.1; confirm it in Cloudflare before use).

## Unreleased - 29 Nov 2026, failure-notice fallback address (folded into 0.4.2 above)
Branch `fix/notice-address-not-personal`. When `OWNER_NOTICE_EMAIL` is not set, the no-names failure notice now goes to the brand mailbox `grievance@` on corporatetambola.com instead of a personal address written in public code. This is a runtime change: before the next deploy, either confirm that mailbox forwards or set `OWNER_NOTICE_EMAIL` in the Pages project.

## Unreleased - 29 Nov 2026 (folded into 0.4.2 above)
Branch `fix/example-email-and-baseline`. Test and documentation changes only; no runtime behaviour, no shipped file and no version changes.
- **Example e-mails.** Docs, comments and tests no longer use a real person's address as the example. They use `asha.rao+x@...` (name example) and `organizer@example.com` (an ordinary non-test address). Left on purpose: the owner notice fallback address in `functions/_lib/report-core.ts` and its tests (that is runtime behaviour, not an example), and the legal payee name "IT Services by ..." and its `pages.dev` address (required, public).
- **Test fix (accessibility).** "the built site has the pages the plan needs, including a 404 page" failed only because page paths were compared with `\` on Windows while the plan uses `/`; the test now turns `\` into `/` before comparing. The check itself is unchanged.
- **Test fix (type-check).** `tests/consent-decline-everywhere.test.ts` imported a module with a literal `?page=` query, which `tsc` cannot resolve (TS2307); it now builds the string the way the other imports in that file do. `tsc` is clean.
- **Not changed.** `.github/workflows/test.yml` still lists its two allowed baseline failures; the second (seo "each page is reachable...") did not fail in this run, and the first may still differ on other systems, so the list is left alone.

## 0.4.1 - 27 Nov 2026 (LIVE: production runs 0.4.1 built from commit 59df455; Cloudflare deploy id 9398f062; rollback id 5221e107; the build stamp in releases.json is 27 Nov 2026 09:00 UTC)
**Live status (reconcile of 29 Nov 2026).** Console 0.4.1 is live. Source of this fact: the operations register (the owner's record of deploys), which reads the live version as 0.4.1 built from commit `59df455` and records Cloudflare deploy id `9398f062` with rollback id `5221e107`; both ids were read from Cloudflare on 29 Nov 2026. That date is when the ids were read, not necessarily the deploy date (the deploy may be earlier, so no deploy date is claimed here). Not checked from this clone: it has no access to Cloudflare, so the ids and the live version were not re-read here. Rollback: re-promote deployment `5221e107`.
The default branch had lagged live (its last version entry was 0.1.1, bridge tests only); branch `ver/reconcile-0-4-1` merges commit `59df455` into it so that the branch holds the live code. The 0.1.1 and 0.1.0 entries below come from the default branch and are kept as written.
Older lines in this entry that say "not deployed" were written before the deploy and are superseded by this note.

Branch `feat/hide3-games-2026-11-27`, cut from commit `910d202e4d8a` (console 0.4.0), which is the commit the live `/version.json` reports (read 27 Nov 2026: version 0.4.0, commit 910d202e4d8a, built 23 Nov 2026 03:06 UTC).
In plain words: the console now offers three games: Tambola, Bingo and Lucky Draw. Tic Tac Toe, Snakes and Ladders and Luck by Chance are hidden from everyone as a choice, but nothing is deleted and a game already made in one of them can still be opened.
### Changed: one switch, `hiddenGames` in `config/games.json`
- **The switch.** `"hiddenGames": ["tictactoe", "snakesladders", "luckbychance"]`. `visible-games.mjs` is the one place that reads it (`hiddenIds`, `shownGames`, `searchNamesText`, `hideInGamesBar`). `[]` shows all six again and every page is built exactly as in 0.4.0 (a test builds both ways and compares).
- **Hidden from:** the Create screen (`public/screens/create.js`), the target list of "Start from an earlier game" (`createfrom.js`), `api.startNew` (a hidden game answers `game-hidden`), the public chooser `/games/` and its structured data (`chooser.mjs`), `llms.txt`, the search title and description of the home and games pages (`seo.mjs`), and the games bar in the built pages (`build.mjs` leaves `public/gamesbar.js`, the canonical copy, untouched and removes the three entries from `dist/gamesbar.js`). `sitemap.xml` lists pages, not games, so it is unchanged.
- **Direct links:** opening `#/create/<hidden game>` shows a gentle "coming soon" note and no tile or Start button (signed-in screens are already `noindex`). Billing, My games and the pay-link page still list a game that was already created or paid for, on purpose, so nobody loses a paid game.
- **Kept on purpose:** the three games stay in `config/games.json`, in the Content-Security-Policy (`connect-src`, `frame-src`), in the API fan-out (My games, Billing, Control, the player view), in `functions/_lib/pay-core.ts` names, in the cron worker and in all tests of those games. A game already created or paid for stays reachable. `core/games.config.js` carries `hidden: true` on the three so the screens can tell.
### Audit fixes (27 Nov 2026, after the audit of PR #11)
- **My games note:** `approvalNote` (`public/core/status.js`) no longer names a hidden game in the "who lets people in" lines.
- **A hidden game that is down:** every result from a hidden game is marked silent in `public/core/api.js` (fan-out and `connect`), and `public/core/merge.js` and `invited()` leave silent results out of `failed` and `off`. So Home, My games, Billing, Control and Create-from never print "<hidden game> could not be reached", and a hidden game's outage never changes a list or the sign-in. The hidden games are still ASKED (needed so a game already made there stays reachable); only their trouble is silent. Close my account still waits for every game, but a hidden one that does not answer is called "Another game".
- **Tests:** `tests/hidden-screens.test.ts` (new) draws Home, My games, Billing, Create, Control room and Account with the hidden flag and a DOWN hidden game and checks that no hidden name or id appears in the text or the markup; `tests/kept-games-flow.test.ts` (new) runs create, invite, pay, run and result for Tambola, Bingo and Lucky Draw against the fake games with the three others hidden; `tests/hidden-games.test.ts` also checks ids in every built page. New mutations `hidden3-approval-note-names-hidden` and `hidden3-failure-line-names-hidden`. `tests/support/world.ts` got `hidden` and `luckydraw` options.
- **CI:** `.github/workflows/test.yml` runs `bun test --isolate tests` on every pull request and fails on any failure except the two known baseline ones (accessibility "built site has the pages ... 404 page" and seo "each page is reachable from the console's own links", both failing on the unchanged base 910d202e).
- **Owner note:** the hidden games stay NAMED in shipped files that a visitor can open with "view source": `core/games.config.js` (ids, names, addresses, `hidden: true`), `_headers` (the Content-Security-Policy origins), `gamesbar.js` (the source copy; the built one is trimmed) and `functions/_lib/pay-core.ts`. No page shows them. This is on purpose (a game already made there must stay reachable) and is tested.
### Tests
- New: `tests/hidden-games.test.ts` (hidden: no card, no link, no text in `/games/`, `llms.txt`, JSON-LD, built home and games titles, built games bar, Create screen has no tile, `startNew` refuses; flag `[]`: the whole `dist/` equals a build of the 0.4.0 wording; hidden games stay in the CSP and in `games.config.js`), `tests/release-0-4-1.test.ts`. Older release tests now say 0.4.0 is the second release.
- Raw numbers are in the pull request.
### Not changed on purpose
- No money flag, pay contract, bridge, pack, payment link, secret or migration touched. The hidden games' own websites and their own games bars are not changed here (their bar copy still lists six).
### Not changed / open
- Audit: not yet audited. Rollback: re-promote the previous Pages deployment of `corporate-console` (id in the pull request).
- The number of existing games in the three hidden types is not known from here (no production data read); they stay reachable either way.

## 0.4.0 - 22 Nov 2026 (not deployed when written; the code is in the live 0.5.7; the release time is stamped at deploy)
Branch `claude/quirky-tesla-44pwvj`, cut from `claude/console-0-3-0` at 9a70667, which holds the live 0.3.2 build (deployment 6c51d98b, build commit b406fd0). The repo's default branch (`claude/master-console-complete-882589`) is still at 0.1.1, so it is not the base. No money flag, no pay contract, no bridge, no pack, no secret, no migration and no existing route touched: `functions/auth/`, `functions/pay/`, `functions/report/`, `functions/stats/`, `functions/_lib/auth-core.ts`, `packages/`, `vendor/`, `contract/`, `config/`, `migrations/`, `public/` and `docs/GAME_PAY_CONTRACT.md` are byte for byte as in 0.3.2. `PAY_VIA_MONEYPENNY` and `PAY_VIA_CONSOLE` stay OFF; no real payment was made.
In plain words: you sign in once, and Home and every game can ask the console "who is signed in?" and get your name, so you do not sign in again on each page.
### Added: `GET /api/me` (`functions/api/me.ts`, `functions/_lib/me-core.ts`)
- **What it does.** Reads the one sign-in cookie (`cbsess`: `HttpOnly`, `Secure`, `SameSite=Lax`, set on the console address only, never with a `Domain`). Signed in: `{ "signedIn": true, "name": "Asha Rao", "id": "org_0123456789abcdef" }`. Anything else (no cookie, a wrong one, a signed-out one, a closed account): exactly `{ "signedIn": false }`.
- **Why the cookie arrives.** Home (`home.corporatetambola.com`), the games and the console are the same site (`corporatetambola.com`), so a browser sends a `SameSite=Lax` cookie on a credentialed `fetch` from Home to the console. The page calls `fetch("https://console.corporatetambola.com/api/me", { credentials: "include" })`. Nothing is copied to another host; the cookie stays on the console host only.
- **CORS.** `Access-Control-Allow-Origin` is the exact calling address (never `*`) and `Access-Control-Allow-Credentials: true` is sent only when the caller is `HOME_ORIGIN` (default `https://home.corporatetambola.com`) or one of the `GAME_ORIGINS` addresses, and only if it is an exact `https` origin on `corporatetambola.com` (a pages.dev, http, path or other-domain entry in the settings is ignored). Any other `Origin` gets 403 `{ "signedIn": false }` and no CORS header; the console's own page and a request with no `Origin` are served without CORS headers. `Vary: Origin, Cookie`, `Cache-Control: no-store`, `X-Robots-Tag: noindex`.
- **Safe on purpose.** GET (and the OPTIONS preflight) only; other methods get 405 and change nothing. No e-mail address, no e-mail hash (the join key the games match on) and no cookie value in the answer. No `Set-Cookie` (this route never sets or renews the cookie; `GET /auth/me` on the console still renews it). 1200 asks an hour per sign-in, then 429 (fixed hour window, the same `rate` table). The only write is the hourly "last seen" the session already does in `sessionOf`.
- **Name and ID.** The console stores no name, only the sealed e-mail, so `name` is made from the part of the e-mail before the `@` (`asha.rao+x@...` gives "Asha Rao"; letters only, at most 4 words and 40 characters; "Organizer" when nothing is left). `id` is `org_` plus the first 16 hex of `sha256("organizer|" + email hash)`: stable for the person, one way, and not the join key. Games that need the join key still get it only in a signed assertion from `POST /auth/assert`. If the owner wants a real name field later, it needs a sign-in form field and a migration; that is not in this release.
### Tests
- New: `tests/me-api.test.ts` (12 tests: name and ID for Home and each of the six games; every kind of "not signed in"; closed account; no e-mail, hash or cookie in the answer; same person same ID; foreign, look-alike, http, port and pages.dev origins refused; the settings filter; preflight and other methods; hourly limit; name rules; the Pages Function wrapper), `tests/release-0-4-0.test.ts`. Mutations in `tools/mutations/` (ids `me-*`, `release40-*`); each new test is red without its fix.
- Updated: `release-0-3-2`, `release-0-3-1`, `release-0-3-0`, `release-0-2-2`, `sitemap-content` (0.4.0 now sits on top); the mutation `release32-package-version-old` was removed (its test moved to `release-0-4-0`).
- Not run: a real Home page calling the route from a browser (Home does not call it yet); the cross-site cookie rule is covered by this note and the tests of the cookie flags in `console-auth.test.ts` (`auth-cookie-not-httponly`, `auth-cookie-strict`), not by a browser.
### Not changed on purpose
- `HOME_ORIGIN` is read as before (stats route); no new setting, no secret. The cookie stays `SameSite=Lax` and host-only: it is not widened to `.corporatetambola.com`.
- The Home page and the games must still be changed to call `/api/me`; that is their own release.
### Not changed / open
- Audit: not yet audited. Rollback: the previous deployment is 0.3.2 (deployment 6c51d98b); Pages keeps every deployment, so a rollback is the dashboard's "rollback" on that deployment.
- Base check: the live `/version.json` could not be read from this session (the network refused the console host), so "live is 0.3.2" is taken from the 0.3.2 entry below, which records deployment 6c51d98b.

## 0.3.2 - 22 Nov 2026 (DEPLOYED 22 Nov 2026 16:12 IST, deployment 6c51d98b)
Branch `claude/console-0-3-0` (PR #7), on top of 0.3.1 (head 7135fec). Of the two independent audits of that head, one passed and one failed (one High, one Medium). This release fixes exactly those two. No money flag, no pay contract, no bridge, no pack, no function, no secret touched: `functions/`, `packages/`, `vendor/`, `contract/`, `config/`, `migrations/` and `docs/GAME_PAY_CONTRACT.md` are byte for byte as in 0.3.1. `PAY_VIA_MONEYPENNY` and `PAY_VIA_CONSOLE` stay OFF; no real payment was made.
In plain words: the sign-in link in the e-mail no longer breaks if the page reloads itself once, and the saved copy of the pages keeps working in Firefox and older Safari.
### Fixed: H1, an automatic reload killed the one-time sign-in code (`public/signin.js`, `public/core/offline.js`)
- **What went wrong.** `signin.js` took the one-time code (`?t=`) out of the address bar at once and kept it only in memory. For a returning visitor who still held an older offline worker (0.2.2 or 0.3.0), the clean-up that runs on every page (`page-consent.js` then `removeWorker`) loaded the page once more to free it. The reload had no code in its address, so the button sent an empty code and showed "That link has run out" (untrue).
- **Now.** (1) The code stays in the address until the sign-in is proven: after the button, the page posts the code once, then asks the server `GET /auth/me`; only when that says signed in does it remove the code from the address and go to `/`. If the server does not confirm (a browser that refuses the cookie), the page says so in plain words and keeps the address. A reload at any time before that finds the code again and uses it once. (2) `removeWorker` never reloads a page that holds a one-time code or typed input (`holdsOneTimeInput`: sign-in, pay-link and pay pages, the owner page, any address with `t=`); the worker is still removed and its cache deleted, and the page is free on its next load. (3) One press sends the code once (a second press while it runs does nothing). (4) `public/sw.js` never keeps `/signin` or any address that carries `t=` (it already skipped `/signin.html`; the plain pay-link page without a code stays kept as before).
- Why `/auth/me` and not a cookie read: the sign-in cookie is `HttpOnly`, so no script can read it, neither `document.cookie` nor `cookieStore`. The server's answer works in every browser.
### Fixed: M1, browsers without `cookieStore` (Firefox, older Safari) (`public/sw.js`)
- **What went wrong.** Where a worker cannot read the cookie it relied on a flag in memory set by the page's `go`. Browsers stop and restart workers all the time; a restarted worker started at "no", so it neither wrote nor served the saved pages (offline load failed although the copy was there). Its install step also copied the shell without waiting for `go`.
- **Now.** The feature check is explicit (`answer()` returns yes, no, or unknown). Where it is unknown: install copies nothing and the worker stays until the page says `go`; on `go` it leaves a marker cache `console-shell-grant` and copies the shell once; after a restart the marker tells it the page said yes, so the saved pages are served again. The marker lives under the `console-shell-` prefix, so every decline (the page's `removeWorker`, or the worker's own `stop`) deletes it with the rest, and a `stop` that arrives while `go` is running wins. A privacy signal (GPC, Do Not Track) still means no first. Where `cookieStore` works, nothing changes: the cookie decides.
### Tests
- New: `tests/signin-token-reload.test.ts` (the real `public/signin.js` in a fake page and a fake server that spends the code once: reload before the press, strip only after `/auth/me`, cookie refused, double press), new cases in `tests/consent-decline-everywhere.test.ts` (restart without `cookieStore` still serves, install copies nothing before `go`, a decline removes the marker, token addresses never kept, no reload on a page with a code; the same page is reloaded as before otherwise), `tests/release-0-3-2.test.ts`. Mutations in `tools/mutations/` (ids `signin32-*`, `worker32-*`, `release32-*`); each new test is red without its fix.
- Updated: `release-0-3-1`, `release-0-3-0`, `release-0-2-2`, `sitemap-content` (0.3.2 now sits on top); the test of the worker without `cookieStore` now expects the shell copy that `go` makes.
- Not run: a real Firefox or Safari (none in this container); "no `cookieStore`" is tested by a worker that has none, and in Chromium with `cookieStore` hidden.
### Not changed on purpose
- The other Lows of the 0.3.1 audits (path names in `robots.txt` and `llms.txt`, the 24-hour privacy line, the `/404` header on arbitrary addresses, the owner's address in `functions/`) stay as written in 0.3.1: they are owner decisions or outside this fix.
### Not changed / open
- Audits: two independent AUDIT: PASS on b90d0867880d1ea02f1cc27fb2dec4c8bbfad477 (PR #7). Deployed to Cloudflare Pages project corporate-console as deployment 6c51d98b; build commit b406fd082afc is the audited head plus the release-stamp commit (changes only `releases.json`). Rollback id: 244264ce (0.2.2, commit 32e16034). Live `/version.json` shows 0.3.2.

## 0.3.1 - 21 Nov 2026 (not deployed when written; superseded by 0.3.2, deployed 22 Nov 2026)
Branch `claude/console-0-3-0` (PR #7), on top of 0.3.0 (head 25dca5c), which both independent audits marked FAIL. This release fixes everything they found. No money flag, no pay contract, no bridge, no pack, no function, no secret touched: `functions/`, `packages/bridge/`, `packages/game-pack/`, `docs/GAME_PAY_CONTRACT.md`, `vendor/`, `contract/` and `config/` are byte for byte as in 0.3.0. The pay flag `PAY_VIA_MONEYPENNY` stays OFF.
In plain words: when you choose "Only what is needed", the saved copy of the console's pages is now really gone on every page, and nothing is put back afterwards.
### Fixed: the cookie decline (both audit Mediums)
- **M1, the old worker put the cache back after a decline.** An unregistered worker keeps holding the page that is open, and `public/sw.js` kept writing the cache for every later request. Now: (1) `public/sw.js` re-reads the cookie answer (`cookieStore`, where the browser has it) before every write and before it copies the shell; with a privacy signal or any answer except "Also remember your choices" it writes nothing, and on start it clears its cache and removes itself. Where the browser cannot show a worker the cookie, it writes only after the page has said `go`, never after `stop`, and a restarted worker starts from "no". (2) `public/core/offline.js` (`removeWorker`) tells every worker it can reach `stop` before removing the registration; the worker stops writing, clears its cache and answers `stopped`. (3) A page held by an older worker that does not answer (the 0.2.2 and 0.3.0 workers) is loaded once more, which frees it; it is done once only (a mark in the page's history state, nothing is stored) and only in that case. Then the console cache is deleted.
- **M2, a decline on the pay link page, the sign-in link page, the owner page and the 404 page left the worker and cache.** `public/core/page-consent.js` now follows the answer on every page (`cg-consent-changed`, and once on load to clear leftovers), through the same `syncOffline`. The words "Anything else was erased from this device" are now true on every page.
### Fixed: the cheap Lows
- Tapping Decline twice in My games opened two Yes / No questions; now one (`public/screens/mygames.js`, as on Home).
- "Next" for a game that is playing or has finished no longer says "your game runs at its time" (`stepSummary` in `public/core/steps.js`).
- A draft no longer claims a place it cannot know: "You may be at an earlier step: open the game to see how far you are" (banner) and "This draft may still be at an earlier step. Step 5 of 6 is ..." (game row).
- `X-Robots-Tag: noindex, nofollow` now also covers `/signin`, `/pay-link`, `/owner-funnel` and `/404`, the addresses without `.html` (`headersFile` in `build.mjs`).
- The public note of 0.3.0 and 0.3.1 says the double-press rule is for the console's own screens (the pack's setup screens are not part of it).
- `tools/serve-dist.mjs` (test server) serves a folder's index page for an address ending in "/", like Pages does.
- `once` and `lockAll` in `public/core/forms.js` are tested helpers for new screens; the screens guard themselves with a flag each (tests in `forms-idiot-proof.test.ts`). `docs/KNOWLEDGE.md` now says so instead of presenting them as what the screens use.
### Not changed on purpose (with the reason)
- `robots.txt` and `llms.txt` still name the private paths (`/auth/`, `/pay/`, `/report/`, `/stats/`, `/owner-funnel/`). These were audited in 0.2.2 and are locked by tests; the owner page still needs the owner key; every private page has `noindex` in its head and in the header. Whether to drop the names is a wording decision for the owner.
- "All participant information is deleted within 24 hours of the game" (llms.txt, from `PRIVACY_LINE`, inherited from 0.2.2) differs from the game pack's own text (winners' and organizer records are kept 365 days). Not edited here: it is the owner's legal wording to settle.
- On Cloudflare Pages an unknown address answers with the 404 page at that address, so the header rule for `/404.html` cannot apply to it; the page's own `noindex` and the 404 status cover it. Check with `curl -I` after deploy.
### Deploy note (people who visited 0.2.2)
- The live 0.2.2 worker serves the cached `/` and `boot.js` first, so the new clean-up reaches such a visitor on the second visit after deploy, not the first. Anyone who answered "e-mail and layout" under the 0.2.2 wording (`cg_consent=v1.prefs`) now gets the saved copy of the pages under that same answer, without being asked again. This is still stricter than live 0.2.2, which set the worker up for everyone before any answer.
### Tests
- New: `tests/consent-decline-everywhere.test.ts` (runs the real `public/sw.js` in a fake worker, and `offline.js` / `page-consent.js` in a fake browser: 12 tests), `tests/release-0-3-1.test.ts`, a My games double-Decline test, and tests for the "Next" line and the draft wording. Mutations in `tools/mutations/` (ids `consent31-*`, `forms3-mygames-double-decline`, `release31-*`).
- Real browser: `node tools/browser-tests/decline-everywhere.mjs` (20 checks in Chromium: accept, reload, decline from the footer, keep using the page, nothing comes back; the same on `/pay-link.html`, `/signin.html`, `/owner-funnel/`, `/404.html`; and a page held by the 0.3.0 worker). Run on the 0.3.0 files it goes red (8 of 18 then); on 0.3.1 it passes.
- Updated: `release-0-3-0` (0.3.0 now sits under 0.3.1), `release-0-2-2`, `sitemap-content`, `step-next`, `step-banner`.
### Not changed / open
- Audit: pending (two independent audits on the exact head SHA gate every deploy). Rollback id of the previous deploy (live 0.2.2): unknown to this branch, BOSS records it at deploy; before it `706f8e60` (commit 9c57a81).
- Same open items as 0.3.0 (default branch is 0.1.1; pack setup screens have their own fields).

## 0.3.0 - 21 Nov 2026 (not deployed when written; superseded by 0.3.2, deployed 22 Nov 2026)
Branch `claude/console-0-3-0`, cut from 0.2.2 (`claude/console-banners-seo-v0-2-2`, commit 32e1603, the version that is live). No money flag, no pay contract, no bridge, no pack, no function, no secret touched: `functions/`, `packages/bridge/`, `packages/game-pack/`, `docs/GAME_PAY_CONTRACT.md` are byte for byte as in 0.2.2. The pay flag `PAY_VIA_MONEYPENNY` stays OFF.
In plain words: the cookie box is stricter, the steps banner tells you what is next, every box you fill in shows an example and says what to fix, and pressing a button twice no longer does the job twice.
### Changed: cookie consent
- **No offline worker and no saved page copy before you answer.** Until now the console set up its offline worker (a saved copy of its own pages on your device) on the first visit, before the cookie question was answered. Now `public/core/offline.js` registers it only after the second answer, "Also remember your choices". Before an answer, after "Only what is needed", and with Global Privacy Control or Do Not Track, no worker is registered and no cached file exists; a worker or cache left by an earlier visit is removed at once. `public/core/boot.js` only follows the answer (the banner announces it with the event `cg-consent-changed`).
- Declining everything is one tap, the same size as accepting (unchanged). The words are warmer and say what each answer means, including the saved copy of the pages. "Cookie choices" in the footer changes your answer at any time.
- The owner page (`/owner-funnel/`) now starts the banner too: its footer had a "Cookie choices" link that opened nothing.
### Changed: step banner
- The banner says **"Step N of 6: name"** and **"Next: Step N+1 of 6: name"** in two lines above the six steps (`stepSummary` in `public/core/steps.js`). On the last step it says nothing more is left; for a cancelled or deleted game it claims nothing. Game rows in My games add "Next: ..." to their one-line step. "Start from an earlier game" shows the same banner.
### Changed: form fields, one press, confirm
- Every form field now has an example and its own error line right under it, in plain words, announced by screen readers and marked wrong (not by colour alone): sign-in e-mail, the agree box, the 6-digit code (a wrong shape is told without asking the server), the payee e-mail, the owner key and the two days of the owner page (`public/core/forms.js`, `signin.js`, `pay-link.*`, `owner-funnel/*`).
- One press does one job (no double sends, no double drafts): Get your code, Sign in, Start / Try a free game / Make it in (all buttons lock together, so no two drafts), open a game, copy, answer an invitation, sign out, close account, the owner page's Show and Download.
- Saying no to an invitation (Home and My games) asks Yes / No first; a failed answer on Home now says so instead of doing nothing.
### Changed: search and AI-search
- Signed-in screens ask search engines to stay away (`noindex,nofollow`) and have their own page title (`public/core/page-seo.js`); signed out, the public head comes back.
- `X-Robots-Tag: noindex, nofollow` headers on `/auth/`, `/pay/`, the sign-in link page, the pay link page, `/report/`, `/stats/`, the owner page and `/404.html` (in `build.mjs` `headersFile`; they cover static files; the function answers set their own headers, which this release does not touch).
- New `public/404.html`: says what happened in plain words and links to the console, the games, What's new and the help address (no dead end); built with `noindex`.
- Already in 0.2.2 and kept, now tested: unique title and description per page, canonical, Open Graph, JSON-LD Organization and WebSite, sitemap.xml (three public pages), robots.txt, llms.txt, no `<img>` without alt.
### Fixed
- `tools/heavy-run.mjs` starts the job in its own process group on Linux and Mac, so a job that runs too long is really killed (`tests/heavy-run.test.ts` was red on Linux since 0.2.1; it is green now).
### Tests
- New: `tests/consent-order.test.ts`, `accessibility.test.ts`, `sitemap-content.test.ts`, `step-next.test.ts`, `forms-idiot-proof.test.ts`, `release-0-3-0.test.ts`. They were run on the 0.2.2 code first and fail there (see the pull request for the list); mutations in `tools/mutations/` (ids `consent3-*`, `a11y3-*`, `sitemap3-*`, `step3-*`, `forms3-*`, `release3-*`).
- Updated for the new wording: `step-banner`, `screens`, `plain-errors`, `cookie-banner`, `release-0-2-2`.
- Browser check at 360 px: `node tools/browser-tests/mobile-360.mjs` (needs a built `dist/`).
### Not changed / open
- Audit: pending (two independent audits on the exact head SHA gate every deploy). Rollback id of the previous deploy (live 0.2.2): unknown to this branch, BOSS records it at deploy; before it `706f8e60` (commit 9c57a81).
- The game setup screens (the pack) have their own fields and are not part of this release; their form wording is the games' own work.
- The default branch (`claude/master-console-complete-882589`) is still 0.1.1; this branch is cut from the 0.2.2 line. Merging the lines needs the CHANGELOG, releases.json and `docs/GAME_PAY_CONTRACT.md` conflicts resolved (see 0.2.1 notes).
- `version.json` is made by `node build.mjs` from the first row of `releases.json`; there is no hand-written `version.json` in the repository.

## 0.2.2 - 21 Nov 2026 (not deployed when written; live later according to the 0.3.x notes; superseded by 0.3.2, deployed 22 Nov 2026)
Branch `claude/console-banners-seo-v0-2-2`, cut from the 0.2.1 line (`claude/console-game-pay-step-91b60a`, commit 395b2cb = PR #2). No money flag, no pay code, no function, no secret touched. Pay flag `PAY_VIA_MONEYPENNY` stays OFF.
### Added
- **Cookie banner** (`public/core/consent.js`, `consent.css`, `page-consent.js`). Until the visitor answers, the page stores nothing of its own (no cookie, nothing in browser storage); the only cookie the console needs, the sign-in cookie, is set by the server after a sign-in. Two answers of the same size ("Only what is needed" / "Also remember your e-mail and layout"), no pre-picked box, no countdown, the page is never blocked. Global Privacy Control and Do Not Track are honoured: no banner, nothing optional stored, and a click cannot switch it on. The answer is one small cookie `cg_consent` (180 days, this site, written only after a click). "Cookie choices" in the footer changes it; "Only what is needed" erases what was kept. Works from 320 px. The optional part is real: the sign-in screen fills in your e-mail (`cg-email`) and a chosen layout (`cg-design`) is used, only with the second answer.
- **Step banner** (`public/core/steps.js`, styles in `app.css`): the six organizer steps in plain English with the current one marked ("You are here", `aria-current="step"`, not colour alone). Shown on the Create screen; My games shows "You are at step N of 6" on an organizer's own games. The names are the game setup screen's own (`packages/game-pack/zc-flow.js`), a test keeps them equal. A draft claims nothing is done (the console cannot see inside the game's setup).
- **SEO and AI-search** (`seo.mjs`, made by `build.mjs`): title and description per page, canonical, Open Graph and Twitter tags, JSON-LD Organization and WebSite (plus ItemList on /games/, CollectionPage on /changes), `sitemap.xml` (3 public pages), `robots.txt`, `llms.txt`. Only a LIVE build asks to be indexed; the pages.dev build says noindex and `Disallow: /`. Sign-in link page, payee page and owner page stay noindex. Training crawlers are told no (list in `seo.mjs`); search and answer crawlers follow the general rule.
- **/changes** ("What's new"): the last 10 releases in plain words (`userNote` of each row of `releases.json`; the technical `note`, ids and audit details never show). `version.json` gains `product` and `changes` (last 20).
- **Footer standard**: line 1 stays "Version X, released ...", line 2 is `vX.Y.Z: what's new` (to /changes), Cookie choices, and the help address, on every page.
### Changed
- Idiot-proofing: every error sentence says what to do next (sign-in, hand-over, Control room, preview, payee page); the payee page has Try again and a help line; pages that need JavaScript say what to do without it; the console page has real text for search before the app starts. Voice: "Send me a code" is now "Get your code", "Sign me in" is "Sign in", "I agree" is "Tick this box to agree", "Close my account" is "Close your account", "Download my payments" is "Download your payments". The menu name "My games" stays (owner-approved label, pinned by tests).
- Page titles now carry the brand for search ("Corporate Games console: ...", was "Console"); menu and app labels stay brand-free.
### Tests
- New: `tests/cookie-banner.test.ts`, `step-banner.test.ts`, `plain-errors.test.ts`, `seo.test.ts`, `release-0-2-2.test.ts`; mutations in `tools/mutations/` (named in each file's first line). Updated for the new wording: `screens`, `wp07-screens`, `wp09-screens`, `shell`.
### Not changed / open
- Audit: pending (two independent audits on the exact head SHA gate every deploy). Rollback id of the previous deploy (live 0.2.1): unknown to this branch, BOSS records it at deploy; the one before it is `706f8e60` (commit 9c57a81).
- `tests/heavy-run.test.ts` "a job that runs too long is killed" fails on Linux on the base too: `tools/heavy-run.mjs` spawns without `detached` so `process.kill(-pid)` kills nothing. Out of this task's files; one-line fix: `detached: process.platform !== "win32"` in its `spawn` call.
- Branch base: the default branch (`claude/master-console-complete-882589`) is still 0.1.1 and does not have PR #2. Merging both lines needs the CHANGELOG, releases.json and `docs/GAME_PAY_CONTRACT.md` conflicts resolved (see 0.2.1 notes).
- The e2e suite of PR #5 clicks buttons by their old words ("Send me a code", "Sign me in"): update its two selectors when it is rebased on this.

## 0.2.1 - 20 Nov 2026 (not deployed when written; live later according to the 0.2.2 notes; superseded by 0.3.2, deployed 22 Nov 2026)
### Fixed
- Audit HIGH-A / X-1 (fail closed): a game is told ONLY the size Moneypenny says was paid. When an answer (quote, status, start, confirm, payee link, signed notice) says paid but carries no `item`, the console tells the game nothing and answers "review". Before, it fell back to the console's own note, which an organizer's edit could have moved to a bigger size. Also, the paid branches of `/pay/quote` and `/pay/check` now only CREATE a note when none exists; they never move an existing one to the size on a screen. Where: `functions/_lib/pay-core.ts` (`settle`, `noteGame`).
- Audit MEDIUM-B / X-4: tests now guard every place the paid size is passed (quote, check, pay, buy, confirm, payee info, payee confirm, signed notice), each with a Moneypenny that carries `item`, one that omits it, and a note already moved to the new size; plus the preflight header (`x-console`) and the console's other address in the pay routes' page list.
- Audit M-3 (guard test): the runbook check was hollow (an escaped pipe never matched). It now looks at every line, and a second test proves it finds the old `sed ... pages.dev` line. Runbook: step 2 verify line no longer says "Version 0.1.0" and says the mail link works only after Step 9 (X-6).
- Audit X-5 / L-2: after "the e-mail is taking longer than usual" the sign-in screen opens the code box (a late mail's code works) and keeps "Send a new code" locked for the wait. Where: `public/screens/signin.js`.
- Audit X-3 / L-1: the "we, our, us" wording test is now case-insensitive and has no lowercase-start exemption (it shows red for "We use it ..."). The stored mutation for the payee page was brought up to date and 13 new ones added (settle fail-open, note moved on a paid answer, one per paid-size call site, csrf guard, preflight header, other address, slow-mail screen, runbook).
- Docs: `docs/PAY_STEP.md` says `item` must be on every "paid" answer; confirm with the Moneypenny owner and in the O-11 test-mode payment before the flag goes on (still a deploy gate).
### Not changed (open, for the owner)
- The pay flag `PAY_VIA_MONEYPENNY` stays OFF. Games must re-vendor `zc-flow.js` (header `x-console`). The CORS list in `pay-core.ts` / `stats-core.ts` uses the console address plus the other address only for pay pages (X-8). Merge with PR #4 (0.1.1): CHANGELOG, releases.json and docs/GAME_PAY_CONTRACT.md conflict (docs only): keep 0.2.1 on top, add the 0.1.1 entry, re-run the suite on the result (X-2). The ID-upload branch needs its own audit.
- Rollback id of the previous deploy: `706f8e60` (commit 9c57a81).

## 0.2.0 - 20 Nov 2026 (not deployed when written; superseded by 0.3.2, deployed 22 Nov 2026)
### Fixed
- Sign-in mail (F-01..F-05): the settings carry the live address, `CONSOLE_ALT_ORIGINS` keeps the trial address; a failed mail keeps the code the person holds; 10 s limit on the mail call; the reason is logged; a test address is told so. Where: `wrangler.toml`, `functions/_lib/auth-core.ts`, `public/screens/signin.js`.
- Pay note and payee page (F-06..F-12): the note follows the game's size while the order is open; a game Moneypenny calls paid is told; the payee page also tells the game; no price number in the shared flow; "we" removed from the pay words; the installed app no longer keeps `/pay/*`. Where: `functions/_lib/pay-core.ts`, `packages/game-pack/zc-flow.js`, `public/pay-link.js`, `public/sw.js`.
- Audit HIGH-1: a game paid at one size and then edited to a bigger size is never marked paid at the bigger size; the game is told the size Moneypenny says was paid. Where: `functions/_lib/pay-core.ts` (`settle`).
- Audit M-4: every signed-in pay route needs the console header (`x-console: 1`) and a console or game page as origin; other pages of the same site cannot act as the organizer. Where: `functions/_lib/pay-core.ts`, `packages/game-pack/zc-flow.js`. **Every game must re-vendor the pack** or its Pay step answers "did not come from a Corporate Games page".
- Audit M-2: a mail that TIMES OUT may still arrive, so its code is kept (not deleted) and the screen says it may still arrive. Where: `functions/_lib/auth-core.ts`.
- Audit M-3: the go-live runbook no longer sets `CONSOLE_ORIGIN` back to the pages.dev address (step 2.4 only checks it). Where: `docs/GO_LIVE_RUNBOOK.md`, `tests/deploy-dist.test.ts`.
- Audit Lows: the pay routes also accept the console's other address; tests now count the notices sent to a game and check the payee page wording line by line.
- Tests: each fix has a test shown to go red when the fix is removed (`tests/smoke-*.test.ts`, `tests/deploy-dist.test.ts`).
### Changed
- PR: https://github.com/FChecklist/corporate-console/pull/2. Audit: pending (re-audit on the final commit). Rollback id of the previous deploy: `706f8e60` (commit 9c57a81); before that `7489a57e-72a7-4a35-b7b5-3e4b824cf23c`.

## 0.1.1 - 20 Nov 2026 (not deployed when written; superseded by 0.3.2, deployed 22 Nov 2026)
### Fixed
- A paid notice whose first try failed with a one-off error (for example a busy database) is no longer stuck: the order row stays `marking` only for a 30 second lease; the next try after it takes the row over (one winner) and finishes marking the game. A game that is already paid is never marked again. Where: `packages/bridge/src/bridge.ts` (`MARK_LEASE_MS`, route `/api/console/paid`). The lease itself was added in the pay step (commit eceb9ce, finding C-3); this release adds the regression tests and the note that every game must **re-vendor the bridge** (older vendored copies still answer 409 `in_progress` for ever).
- Tests: `tests/bridge-stale-marking.test.ts` (database error then retry; wait inside the lease; two retries at once; already paid is a no-op; repeated failures). Checked by breaking the takeover on purpose: the tests go red, then green again.
### Changed
- `docs/GAME_PAY_CONTRACT.md`: re-vendor note.
- PR: see the pull request for branch `claude/bridge-stale-marking-fix`. Audit: pending. Rollback id of the previous deploy: `706f8e60` (commit 9c57a81); before that `7489a57e-72a7-4a35-b7b5-3e4b824cf23c`.

## 0.1.0 - 20 Nov 2026
### Added
- The pay step for all six games (dark: `PAY_VIA_MONEYPENNY` off): `functions/_lib/pay-core.ts`, `packages/game-pack/zc-flow.js`, `public/pay-link.*`, migration `0004_game_pay.sql`. Audits: two PASS on 3173ba7. Deployment `706f8e60`; rollback `7489a57e-72a7-4a35-b7b5-3e4b824cf23c`.
