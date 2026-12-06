# Part 1 results: organizer journey, local build

Run of 2026-12-06T08:28:53.279Z against the **local build of this repository** (console + real sign-in service + fake games + test mailbox + payment stand-in). Scenarios: **181** = 162 pass, 0 fail, 19 blocked (cannot be tested from this repository, reason given).

Legend: `pass N` = N scenarios passed; `FAIL a/b` = a of b failed; `(+k blocked)` = k scenarios in that cell cannot run here; `-` = no scenario for that combination.

## Step x permutation table

| # | Step | new | returning | desktop | mobile | slow | refresh | back | expired | dblclick | wrong | badids | fmt |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | First-time landing (home + console) | pass 3 (+1 blocked) | - | pass 2 (+1 blocked) | pass 1 | pass 1 | pass 1 | - | - | - | pass 1 | - | - |
| 2 | Console login | pass 3 | - | pass 2 | pass 1 | pass 1 | pass 1 | - | pass 1 | pass 2 | pass 6 | - | - |
| 3 | Repeat visit | - | pass 4 | pass 3 | pass 1 | pass 1 | pass 1 | pass 1 | - | - | - | - | - |
| 4 | Auto login / session | - | pass 5 | pass 4 | pass 1 | - | - | pass 1 | pass 6 | - | - | - | - |
| 5 | Create game | pass 5 (+1 blocked) | - | pass 4 (+1 blocked) | pass 1 | pass 1 | pass 1 | pass 1 | pass 1 | pass 1 | pass 1 | - | - |
| 6 | Manage | pass 1 | pass 5 | pass 5 | pass 1 | pass 1 | pass 1 | pass 1 | - | - | pass 2 | - | - |
| 7 | Edit | - | pass 3 (+1 blocked) | pass 3 (+1 blocked) | - | - | pass 1 | - | - | pass 1 | pass 2 | - | - |
| 8 | Date | blocked | pass 6 | pass 5 (+1 blocked) | pass 1 | - | - | - | - | - | pass 2 | - | - |
| 9 | Options | pass 2 (+1 blocked) | pass 1 | pass 2 (+1 blocked) | pass 1 | - | - | - | - | - | pass 1 | - | - |
| 10 | Upload IDs | blocked | - | pass 3 (+1 blocked) | pass 1 | - | pass 1 | - | - | - | - | pass 4 | - |
| 11 | Publish link | blocked | pass 4 | pass 3 (+1 blocked) | pass 1 | - | pass 1 | - | - | - | pass 2 | - | - |
| 12 | Moneypenny credit | pass 1 (+1 blocked) | pass 3 | pass 3 (+1 blocked) | pass 1 | - | - | - | - | - | pass 1 | - | - |
| 13 | Payment | - | pass 4 (+1 blocked) | pass 3 (+1 blocked) | pass 1 | pass 1 | pass 1 | pass 1 | pass 1 | pass 1 | pass 3 | - | - |
| 14 | Payment confirmation | - | pass 2 (+1 blocked) | pass 1 (+1 blocked) | pass 1 | - | pass 1 | - | - | pass 1 | pass 1 | - | - |
| 15 | Start | blocked | pass 3 | pass 2 (+1 blocked) | pass 1 | pass 1 | pass 1 | pass 1 | pass 1 | pass 1 | pass 2 | - | - |
| 16 | Play (all 4 start formats) | - | pass 2 | pass 1 | pass 1 | - | - | - | - | - | - | - | pass 12 (+4 blocked) |
| 17 | Complete | - | pass 3 (+1 blocked) | pass 2 (+1 blocked) | pass 1 | - | - | - | - | - | pass 2 | - | - |
| 18 | E-mails after each step | pass 1 (+1 blocked) | pass 1 | pass 2 (+1 blocked) | pass 1 | - | - | - | - | - | pass 1 | - | - |
| 19 | Data to organizer | - | pass 2 (+1 blocked) | pass 2 (+1 blocked) | pass 1 | - | - | - | - | - | pass 3 | - | - |
| 20 | Deletion within 24 h | - | pass 4 (+1 blocked) | pass 4 (+1 blocked) | pass 1 | - | pass 1 | - | pass 1 | pass 1 | pass 1 | - | - |

Permutation words: new = first-time organizer (no account, no games), returning = organizer who has signed in before and has games; desktop 1280x800, mobile 390x844 touch; slow = 400 ms delay and 400 kbit/s; refresh = page reloaded mid-step; back = browser Back/Forward; expired = session or code that has run out; dblclick = double click; wrong = wrong or hostile input, game down, bad data; badids = ID list with bad rows; fmt = the four start formats.

## Failures in the last run

None. (Failures found earlier and fixed are listed under Findings.)

## Blocked (cannot be tested from this repository)

| Step | Permutation | What | Why |
|---|---|---|---|
| 1 | new+desktop | home.corporatetambola.com first-time landing | The home site is another repository (corporate-home); this repo has no copy of it. Run against live with E2E_HOME_URL (read-only GET only). |
| 5 | new+desktop | the game's own Step 1 (name, company, size) after the hand-over | Lives in corporate-tambola (and the other game repos). Here the hand-over page is a stand-in; the hand-over itself is tested above. |
| 7 | returning+desktop | editing name, size, people, prizes, brand inside the game | Editing happens on the game's own pages (corporate-tambola etc.), not in the console; the console's only part is the hand-over, tested above. |
| 8 | new+desktop | picking the date and time in the game's wizard (calendar, past dates refused) | The date picker is in the game repository. Here only the display of a date is tested. |
| 9 | new+desktop | setting options in the game (prizes, tickets per person, auto-claim, brand) | Options are chosen on the game's own pages; the console only shows what the game declares (tested above and in the start-format file). |
| 10 | new+desktop | the game's upload screen (file picker, CSV/Excel, size limit, 'download the bad rows') | Lives in each game repo (corporate-tambola etc.). Only the shared ID reader is in this repo and is tested above. |
| 11 | new+desktop | the publish screen itself and the share page (QR code, WhatsApp text, 'Ready' check) | Game repository. The console only hands over and shows the link the game provides. |
| 12 | new+desktop | Moneypenny credit being applied to a price at checkout (credit minus price = amount to pay) | Checkout, the credit maths and Moneypenny live in the game / payment repositories and need the provider; this repo has no Moneypenny code. Only the display of credit is tested here. |
| 13 | returning+desktop | the real payment page (Razorpay via IT Services), card/UPI, failed and retried payments | Never run from here: no real payments. The page is in the game repo; PAY_VIA_MONEYPENNY on/off lives there. Stand-in modes ok / busy / fail are tested above. |
| 14 | returning+desktop | the 'payment received' e-mail and the invoice PDF content | Sent by the game / payment service, not by the console. The stand-in only records that a mail would be sent; the real mail is for the game repo's own run. |
| 15 | new+desktop | auto-start at the scheduled second (the game's own timer) | The timer is the game's; the console shows the result (tested in step 16 by moving the game state). |
| 16 | fmt:auto-start-auto-play | playing the game itself (numbers called, tickets marked, claims, prizes, ties) | Gameplay is in the game repositories (corporate-tambola etc.) with their own engine tests; this repo's stack has no game engine. |
| 16 | fmt:auto-start-manual-play | Host calling numbers by hand | Gameplay is in the game repository. |
| 16 | fmt:manual-start-auto-play | auto number calling after a manual start | Gameplay is in the game repository. |
| 16 | fmt:manual-start-manual-play | manual calling after a manual start | Gameplay is in the game repository. |
| 17 | returning+desktop | the game ending itself (last prize, 'Game over' screen for players) | Game repository. |
| 18 | new+desktop | mails after create, publish, payment, start, finish (invitation, 'game is on', payment received, report) | Sent by the games and the payment service, not by the console. Only sign-in and the end-of-game report are console mails (both tested). The stand-in records the 'payment received' mail but it is not the real one. |
| 19 | returning+desktop | downloading the report PDF from the game within 24 hours, winners list, ID/e-mail export | The download page is in the game repository; the e-mail PDF is built by the console (size checked above) but the stand-in mailbox keeps no attachment for .invalid addresses. |
| 20 | returning+desktop | participant names, e-mails, IDs and mobiles really gone from the game within 24 hours (20 h in code), seen from the organizer's side | Done by each game's own clean-up job against its own database. The console holds no participant data; the due-time rule is checked above. |

## Live run

Not run yet. See `e2e/README.md` for how (read-only steps only; anything that signs in, creates or pays is skipped and flagged `skipped-live`).

## Findings: failure points, root causes, what was changed

### Fixed on this branch (each has a test that was seen red without the fix, green with it)

| # | Step | What failed | Root cause (this repo) | Fix | Test (red before, green after) |
|---|---|---|---|---|---|
| F1 | 13 Payment (also Open, Publish, Control room Open: every hand-over button) | Double-clicking **Pay** (or Open / Publish) asked the game for **two** one-time links. | `openGame()` in `public/screens/ui.js` had no "already working" guard. Only the Create screen's Start button disabled itself. | Fixed independently on the base branch (console 0.4.x: one hand-over per game row at a time); on the merge of 29 Nov the base's version was kept and this branch's own version dropped. The scenario passes on the base's fix. | e2e step 13 `dblclick` "double-clicking Pay opens the game once" |
| F2 | 19 Data to organizer | The payments CSV wrote a game name such as `=HYPERLINK("http://evil.example","click")` **raw**. Finance opening the CSV in Excel/Sheets would run it as a formula. The organizer chooses the game name. | `billingCsv()` in `public/screens/billing.js` quoted commas and quotes but did not neutralise a leading `=`, `+`, `-`, `@`, tab or carriage return. | Text cells (game name, what) that start with one of those get a leading `'`. Amount, date, status are unchanged. | e2e step 19 "cannot become a spreadsheet formula" + unit test `tests/csv-formula.test.ts` |
| F3 | 15 Start (same path as every call that needs a key) | When the game did not answer at the moment the console needed a fresh key, the person was told **"Please sign in again."** Signing in again could not help. | `headersFor()` in `public/core/api.js` threw away the reason the key could not be fetched, so every caller reported `no-key`. | The reason is kept: a game that did not answer gives `unreachable` ("The game is slow, try again."); only a real missing key gives `no-key`. | e2e step 15 "the game is down at the moment of Start" |
| F4 | 3 Repeat visit / 4 Auto login (found as an intermittent failure of the Publish test) | A signed-in person who pressed a menu link (for example **My games**) while the first screen was still loading saw the address change but the **screen stay on Home**. The press did nothing until a second press. With a slow game this lasts seconds. | `start()` in `public/core/boot.js` attached the `hashchange` (and `resize`) listeners only **after** `await mount(...)`, and the first mount waits for the games' answers. A hash change in that window was lost. | The two listeners are attached **before** the first screen is drawn (3 lines moved). | `e2e/part1/03-repeat-visit.spec.ts` "a menu link pressed while the first screen is still loading ..." (game answers after 3 s): red without the fix (My games never shown, 20 s timeout), green with it. |

Unit tests of the repo after the fixes (on the 0.4.1 base): 430 pass; the one failure (`tests/heavy-run.test.ts`, "a job that runs too long is killed...", 20 s timeout) failed the same way **before** any change on this container and is not caused by this branch.

### Test mistakes found and corrected while writing the suite (not repo bugs)
- Chrome stores a cookie for at most 400 days, so the browser copy of the 5-year session cookie shows about 400 days. The server asks for 5 years and re-sends the cookie on every visit (the code already says so). The test now checks both.
- A `.invalid` address is recorded by the console and, when a test mailer is set, also passed to that mailer. "Never given to the real mail service" is already covered by `tests/mail-test-mode.test.ts`; the e2e check was reduced to what a browser run can see.
- The 365-day clean-up forgets at most 20 e-mails per tick, and a visit by the person themselves counts as activity (their own `/auth/me` kept them). The test ticks until the backlog is empty and does not touch the account first.
- `bad row !!` is a valid ID under the owner's rule (it becomes `BADROW`); the bad-row list now uses rows the rule really refuses (empty, symbols only, 31+ characters, other alphabets' digits, repeats after cleaning).

### Seen but NOT changed (owner's call)
- `tools/browser-tests/console-shell.mjs` (the older Windows browser test) still expects the privacy phrase "100% data deletion of player data", but `public/copy/en.json` now says "Participant details are deleted within 24 hours of the game". The older test is stale (on 0.4.12 as well). Wording is the owner's, so neither was edited.
- The home site (`home.corporatetambola.com`) and every game's own wizard, upload, payment page, play and e-mails live in other repositories; their steps are `blocked` in the table with the reason. Moneypenny itself is not in this repository. Since console 0.4.11/0.4.12 the console's own pay routes are (`/pay/link`, `/pay/<token>`, `/pay/credits`, switched by `PAY_VIA_MONEYPENNY`): the stack runs them for real against the repo's own stand-in (`tests/support/fake-moneypenny.ts`), and "off / busy" is `PAY_VIA_MONEYPENNY` off. The old ok / busy / fail game-side stand-in is kept only to flip a game to paid.
- The live sites could not be reached from this cloud session (the network proxy refuses `home.corporatetambola.com`), so the live run is written and its skip logic was checked against a local address, but it has not been run against the real sites.

### Re-run on the 29 Nov base (console 0.4.1, merged into this branch)
The base moved from 0.1.1 to the live 0.4.1 code while this PR was open. The suite was updated to it and re-run; no new code bug was found, only changes the tests had to follow: sign-in buttons now read "Get your code" / "Sign in" and errors sit under each field; the one-time link now stays in the address until the sign-in is proven (0.3.2); Account buttons read "Close your account" / "Download your payments first (CSV)"; Create offers three games (Tambola, Bingo, Lucky Draw) and hides the other three, which a new scenario checks (step 5). Fixes F2 and F3 merged cleanly. Unit tests of the repo after the merge: 1448 pass, 0 fail.

### Re-run on the 6 Dec base (console 0.4.12, merged into this branch)
The base moved again (0.4.1 to 0.4.12) and the first re-run had 52 failures out of 179. All but one were the tests following owner-decided screen changes, not code bugs:
- Sign-in has no agree box any more (terms are links under the button); the privacy strip says "Participant details are deleted within 24 hours of the game"; the menu says "Create New".
- Create is a choice of game cards (a radio each) and then a **Continue** button, no Start button on a tile; the detail no longer repeats "Up to N people" / "Try it first".
- Home has one big "Create a new game" button (no three doors), a **Your next game** card, and a short **To do** list. My games has the next game as a big card, the others as slim cards (Details fold holds Publish / Make a copy / Delete draft), and finished or cancelled games as one-line rows in a folded Completed list. The filter buttons are All / Next and Current / Completed / Draft.
- Billing: Pay and "copy payment link" now open the console's own `/pay/<token>` page (they no longer hand over to the game). Paid is a folded list. Amounts read ₹2,399. The payment tests were rewritten to run the console's real pay routes against the repo's Moneypenny stand-in, including the switched-off state, a provider that does not answer, the double press (one link made) and Moneypenny Credits.
- The one real code bug found in this round is F4 above.

Seen, not changed (owner's call): in My games a **completed** game now has only "View report". Its "Make a copy" button, which 0.4.1 showed, is gone from this list (copying an earlier game is under Create, "Start from an earlier game"). The test that copied a finished game now copies a ready game.

Unit tests on the 0.4.12 base, run all in one process on this container: **the untouched base and this branch give the same 184 failures** (1451 pass on the base, 1452 on the branch, the one extra is `tests/csv-formula.test.ts`). The failing files (`bridge`, `contract`, `pay-core`, `screens`, `cancel-credit` ...) pass when run on their own (for example `bun test tests/pay-core.test.ts tests/bridge.test.ts`: 90 pass, 0 fail, on both). So this is files interfering with each other when run together here, not a defect of this branch; the repo's own CI run is green on the PR head. It was not looked into further.
