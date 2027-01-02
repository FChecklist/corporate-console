# Knowledge: Corporate Games master console (corporate-console)

Central theme (29 Dec 2026): see KNOWLEDGE.md in FChecklist/corporate-home.

Written 20 Nov 2026, updated 6 Dec 2026 for version 0.4.13, version and status lines corrected 27 Dec 2026 for live 0.5.9, for a future AI session that has never seen this repo (standard: marketing-ledger plans/VERSION-AND-KNOWLEDGE-STANDARD-2026-11-20.md). It describes the CURRENT state only, from the code and existing docs. Anything not found is marked "unknown". Do not publish this file on the website.

## 1. What this is
One sign-in, six games, billing. The organizer/host website: set up, invite, pay, approve, monitor. Plain static pages plus a small sign-in service on Cloudflare Pages. Also holds the test tools shared by every game repo.
- Live site: https://console.corporatetambola.com (Cloudflare Pages project `corporate-console`). LIVE VERSION (live `/version.json` read 27 Dec 2026): **0.5.9**, commit `a03308f43feb`, deploy `7b7fead0`, rollback `412d9527`. Versions 0.4.18 to 0.5.7 went live together with 0.5.7 (26 Dec 2026); "NOT deployed" in the headings below was true when each was written. 0.5.8 (PR 46) is not merged. Earlier record, true when written: LIVE VERSION (live `/version.json` read 7 Dec 2026 13:06 UTC and again by the drift check of 7 Dec 2026 17:50 UTC): **0.4.15**, commit `9e6bc18b6566`, deploy `f3bf93c3-3112-49e8-b018-5ab90b4f83dd`, rollback `c74efaba-ab1d-4f3a-9b0b-1bfd8235e269` (0.4.14). Live history since 1 Dec 2026: 0.4.3 `6888f90a`, 0.4.5 `e32143c3` (0.4.4 content inside it), 0.4.6 `76a37a57`, 0.4.7 `3547a635`, 0.4.8 `5b57b907`, 0.4.9 `303b22ce`, 0.4.10 `0b7e2328`, 0.4.11+0.4.12 `8a5b4cf6`, 0.4.13+0.4.14 `c74efaba`, 0.4.15 `f3bf93c3`. Every section heading below that says "not live yet" was written before that version was deployed (the release tests pin that wording); the live state is this line. The older reading that follows is history only: Live version per the CHANGELOG reconcile of 30 Nov 2026: the live console is **0.4.2** (LIVE: built from commit 569537ef3fa5, released 30 Nov 2026, 04:08 IST, Cloudflare Pages deployment cf852866, rollback id 9398f062; `OWNER_NOTICE_EMAIL` is not set, so the failure-notice fallback goes to the brand mailbox `grievance@` on corporatetambola.com, whose Cloudflare mail forward rule is enabled; no test mail was sent). Before it, live was **0.4.1** (commit 59df455; hides three games; previously 0.4.0 = `claude/quirky-tesla-44pwvj`; cut from the 0.3.2 line, `claude/console-0-3-0` at 9a70667). Read `/version.json` on the site for the truth; it now also carries `product` and `changes`.
- Other repos and what they are for: `KNOWLEDGE-MAP.md` in the repo root.

## 0.5.18 (29 Dec 2026, payment screen on)

`#/pay/<game>/<game id>/<size>` is on (`FLAGS.payScreen`); the Pay buttons open it (`screens/ui.js`).

## 0.5.17 (29 Dec 2026, REG-S1324)

The old legal addresses in `public/_redirects` answer 301.

## 0.5.16 (29 Dec 2026, Help chat on)

The Help chat loader (`public/core/chat.js`) is on for signed-in organizers (`FLAGS.helpChat`).

## 0.5.15 (28 Dec 2026, payment test for three games)

`functions/_lib/paytest.ts` accepts `game` = tambola (default), bingo or luckydraw; Moneypenny needs `<game>/rs1_test` for each one tested.

## 0.5.14 (28 Dec 2026, minor points of the 21 Dec review, NOT deployed)

See the CHANGELOG entry. New file `public/core/chat.js` (Help chat loader, switch `FLAGS.helpChat` = false).

## 0.5.13 (28 Dec 2026, REG-S0449, REG-S0531, REG-S1161, NOT deployed)
- The ID is written in full (Employee, Associate, Vendor or Member ID) on `/games/`, `llms.txt`, the family-link note, the PDF winners table and the pack's ID choice.
- Payment screen (switched off) lists the credits needed and the amount to pay. The game pack uses a game's own occasion list.

## 0.5.12 (28 Dec 2026, REG-S0445, REG-S0458, REG-S1337, NOT deployed)
- Game pack: US-dollar prize worth reads "US$". No "open game" mobile/e-mail line on My games. `/dpa(.html)` forwards to Home `/terms#processors` (`public/_redirects`).
- A cancelled paid game's payment is worded as coming back as Moneypenny Credits (PR 67). A signed-in `GET /api/me` renews the sign-in cookie, so sign-in lasts until Sign out, within the 365-day rule (PR 69).

## 0.5.11 (28 Dec 2026, REG-S1143 and REG-S0964, NOT deployed)
- `/games/` has one button per game (Create a game); nothing on it links to a game's own site.
- Arriving links and typed `#/mygames/<game>/<id>` use one check, `namedGame` in `public/core/intent.js`.
- A games bar pick made before `/auth/me` answered is kept (`boot.js`).

## 0.5.10 (28 Dec 2026, payment screen P7 switched OFF, AUD-CON-03, NOT deployed; 0.5.8 was never released)
- `public/screens/pay.js`, route `#/pay/<game>/<eid>/<size>`, behind `FLAGS.payScreen` (`public/core/flags.js`, **false**). Turning it on needs the owner's yes and a release.
- Uses the existing `/pay/*` routes; its money words and capture-flag rules copy the game pack's pay step (`zc-flow.js`): change both together.
- Open before switching on: (1) nothing links to the screen; (2) it has no Copy payment link; (3) the invoice shown is the game's, from Billing: whether a game lists one after a Moneypenny credit payment is not checked, and the console has no route to IT Services' invoice for a credit purchase; (4) never run against the real Moneypenny or payment window; looked at once in a browser at phone width with a made-up quote (the top bar reads "Home" on this screen); (5) a paid quote is answered only for a size that the game accepts. (6) While `RAZORPAY_INTERNATIONAL` is not `1` (REG-S0536) the US$ button still shows; buying in US$ is refused by the server with its own words.
- After a finished payment window, the payee page, the game page (pack source) and this screen offer no reopen button.

## 0.5.9 (27 Dec 2026, REG-S0024 and REG-S0513, live since 27 Dec 2026; 0.5.8 was never released)
- `/health` answers ok and the product name. The copy button in the live games list says "game link".
- `packages/game-pack/zc-flow.js` keeps a game's ticket count at every save (3-ticket games). The two copies of the file still differ: compare before any re-vendor.

## 0.5.7 (24 Dec 2026, work order WO-09 second pass, D-24, NOT deployed)
- Publish without a box is opt-in per game: `publishLine: { v, text }` in `zc-flow-game.js`. Game server first, then the descriptor (`docs/GAME_PACK.md`). No game has it yet.
- A sign-in request without `shown` writes no consent record.

## 0.5.6 (24 Dec 2026, work order WO-08c, owner wording rule "participant", NOT deployed; sits on top of the unreleased 0.5.5)
- Point id: WO-08c. Shared bridge only (`packages/bridge`): the two `POST /api/console/preview` answers say "This game does not offer the participant's screen view yet." (404 `not_found`, checks unchanged). Same word in `contract/fixtures.json`, `docs/CONTRACT_V1.md` and `tools/fake-game/server.mjs`.
- Rule: no sentence in `packages/bridge` (source and test kit) or the contract files says player; `tests/bridge-participant-wo08c.test.ts` scans them (mutation `tools/mutations/wo08c-player-word-back.json`). The games take it by re-vendoring.
- No payment logic, price, seller identity or switch changed.

## 0.5.5 (24 Dec 2026, work order WO-09, owner decision D-24 answer A: proof without boxes, NOT deployed; sits on top of the unreleased 0.5.4)
- Point ids: REG-S0477, REG-S1327 (sign-in half only: publish is stored by the game servers), P1-G9 (console part of the legal-words test R41).
- Sign-in record: `functions/_lib/consent-record.ts`. `SIGNIN_TEXTS` holds every version of the one sentence under Get your code (now only `signin-2026-11-01`, the sentence decided on 23 Dec); `public/screens/signin.js` has the same id in `SIGNIN_LINE_VERSION` and sends `{ v, sha256 }` of the rendered `#si-terms` text with `/auth/request`. The server refuses an unknown version or a wrong hash (400 `consent`), keeps `consent_record(email_hash, kind, doc_version, text_sha256, shown_ms, first_ms, last_ms)` and fills `first_ms`/`last_ms` on `/auth/verify` and `/auth/link` for a showing within the life of a code. A request without `shown` still signs in and writes no consent record.
- A new sign-in wording needs a NEW id in both places; old ids stay so old records can be read back.
- Table made on first use; `migrations/0006_consent_record.sql` is the repo copy (in `TABLES`, so `TABLE_PREFIX` covers it). Deleted with the e-mail (`purgeExpired`, `/auth/close`); unconfirmed showings after a day.
- Legal words: `tests/legal-words-r41.test.ts` is the console's R41 read-through (built pages, rendered sign-in, sign-in service sentences).
- No payment logic, price, seller identity or switch changed.

## 0.5.4 (24 Dec 2026, work order WO-08b, follow-up to PR 40 for the audit findings M1, M2, M3, NOT deployed; sits on top of the unreleased 0.5.3 (WO-07, PR 42) and 0.5.2)
- Findings: M1, M2, M3 of the independent audit of PR 40 (PASS with three Medium findings). Shared bridge only (`packages/bridge`); the bridge build number stays 3 (no game has taken build 3 yet; WO-29, WO-31, WO-32).
- M1: a throw after the invitation allowances were taken (the game's `seal` or `sendRoleInvite`) removes the role row of that invitation, gives all three allowances back and answers 503 `unavailable` with one plain sentence (no stack, no detail); the same invitation can be tried again. New code `unavailable` in `docs/CONTRACT_V1.md` (each game's guide catalog needs an entry).
- M2: `inviteAddress` accepts only plain printable ASCII (name: letters, digits, `. _ % + -`; domain: letters, digits, hyphens in dot-separated parts) after dropping exactly one trailing dot of the domain; every hidden, direction, filler, tag or control character is the existing 400, nothing counted. `inviteMailbox` drops the dot too. `/api/console/session` (organizer creation) still uses the older wider pattern.
- M3: the public What's-new sentence of 0.5.2 now says only what the console changed ("New shared checks for inviting Hosts and Co-hosts are ready for the games to start using."); it and the 0.5.4 sentence were worded on 24 Dec 2026 under the owner's delegation. `releasedAt` unchanged.
- No payment logic, price, seller identity, TEST_MODE or switch changed. Tests: `tests/bridge-wo08b.test.ts` (mutations `tools/mutations/wo08b-*.json`).

## 0.5.3 (23 Dec 2026, work order WO-07, owner decision-pack answers A for D-02 and D-10, NOT deployed; sits on top of the unreleased 0.5.2)
- Point ids fixed: AUD-CON-01 to AUD-CON-08 (21 Dec audit). Pinned as already true: REG-S0467, REG-S0534 (console part), REG-S0538, REG-S1368. Waiting for the owner: REG-S0530, REG-S0531, REG-S1423 (words), REG-S1367 (decision).
- Pay words: after a start call or a payment window, only `MSG.claim` (`softError` non-read routes, `refuse` on the confirm routes); pre-call refusals on pay/buy carry `noCapture: true` (the only thing that clears the page's capture flag). The flag is kept per game in `localStorage` (`zf-cap:<id>`).
- `/pay/link/info` says `paid` only once the game is told, else `pending`. The quote's `balance` is `{ credits }` only (`usableBalance`). `?api=` on game pages is local only (`apiBase`).
- No payment switch, price or hand-off changed. Tests: `tests/wo07-pay-audit.test.ts`.

## 0.5.2 (23 Dec 2026, work order WO-08, owner decision-pack answer A for D-23, NOT deployed; sits on top of the unreleased 0.5.1)
- Point ids: REG-S0920, REG-S0967, REG-S1019, REG-S1158 (built and tested here; the invitation numbers wait for the owner's words; the three games re-vendor in WO-29, WO-31, WO-32).
- Shared bridge build 3 (`packages/bridge`): role-invitation allowances `INVITE_LIMITS` (5 live Hosts / 5 live Co-hosts per game, 20 per game, 30 per organizer per day, 3 per mailbox per day; `Adapter.inviteLimits` overrides) in table `console_invite_count`; slash, race, alias, zero-width and step-up bypasses closed; hand-off only for console-made keys (no `c:<account>` fallback) and, for a game that is over, only the Organizer's results page; `/payable` and `/paid` only with `Adapter.payFlag(env) === "1"`; `eraseRoles` deletes Host and Co-host e-mail rows with the game.
- No payment logic, price, seller identity, TEST_MODE or switch changed. Tests: `tests/bridge-d23.test.ts` (mutations `tools/mutations/d23-*.json`). Follow-up: 0.5.4 (WO-08b) fixes the audit findings M1 and M2 of this entry and rewords its public sentence (M3).

## 0.5.1 (23 Dec 2026, work order WO-03, owner decision-pack answers A, NOT deployed; sits on top of the unreleased 0.5.0)
- Point ids fixed: REG-S0499, REG-S1740, P1-REFUND-8 (console part), P1-REFUND-ONE (console part), REG-S0442, REG-S0532. Already true and now pinned word for word: REG-S1481, REG-S1145, REG-S0590, REG-S1000, REG-S1142. Left for the owner's words: REG-S0444, REG-S0455, REG-S1355. Not in this text-only order: REG-S0964 (code follow-ups).
- Refund sentence (owner, 28 Dec 2026, "All say credits"; supersedes D-06), the same everywhere in the console: "If a paid game is cancelled before its start, the payment comes back as Moneypenny Credits in the same currency, valid for at least 365 days from the day of cancellation; a wrong or double charge is refunded in full." (`NO_REFUND` in `public/screens/billing.js`, `CANCEL_CREDIT_WORDS` in `functions/_lib/cancel-credit.ts` (the constant only), the cancelled banners in `public/core/status.js` and `packages/game-pack/zc-flow.js`).
- D-15 retention: what the timer does is "auto-deleted" (`COPY_LINE`, `PRIVACY_LINE`, the copy file, the Account table, the deleted-game banners, the report e-mail line). A person's own action still says "deleted".
- D-07 size step of the shared setup screens (`packages/game-pack/zc-flow.js` step 2): three cups of 100, 250 and 500 people (only those the game offers), 250 marked "Most chosen", every other size behind "See all sizes". Prices still come from the game. The pay step's own size list is unchanged (pay screens are WO-07).
- No payment logic, price, seller identity, TEST_MODE or switch changed. Tests: `tests/wording-wo03.test.ts` (mutations `tools/mutations/wo03-*.json`).

## 0.5.0 (23 Dec 2026, owner UX decision OD-2, NOT deployed; sits on top of the unreleased 0.4.19)
- OD-2: Create ticks the game the person came for: the game the link names (`#/create/<id>`), else the game site they came from (`cameFromGame` in `public/core/intent.js`: `?from=<game>` first, else the referrer's origin compared with the games' own addresses). Nothing is ticked only when the console cannot tell. Replaces the 29 Oct 2026 "nothing ticked on load" ruling.
- `boot.js` keeps the came-from game in memory only (`cameFrom`), passes it to Create as `opts.from`, and clears it at sign-out. The landing screen is unchanged.
- No payment code, price or switch changed. Tests: `tests/release-0-5-0.test.ts`; `release-0-4-12` C2 and `arriving-link` changed to the new behaviour.

## 0.4.19 (23 Dec 2026, audit fixes, NOT deployed; sits on top of the unreleased 0.4.18)
- Point ids fixed: REG-S1326, REG-S0475, REG-S0495. Sign-in: the one line under "Get your code" is "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules." (`public/screens/signin.js`).
- Create and the /games/ chooser show live games only: no "Coming soon" or "Opening soon" tile or card; a link to a game that is not offered says "That game is not offered here..." (`public/screens/create.js` `NOT_OFFERED`, `chooser.mjs`).
- Invitation buttons say "Say yes" / "Say no", never "Accept" (`INVITE_YES`, `INVITE_NO` in `public/core/status.js`; Home and My games use them). The ids sent to the game stay `accept` / `decline`.
- No payment code, price or switch changed. Tests: `tests/release-0-4-19.test.ts`, plus `wording-g`, `screens`, `hidden-games`, `forms-idiot-proof`.

## 0.4.16 (8 Dec 2026, built, waiting for release; live stays 0.4.15)
- Every console e-mail starts with `१३९` and a blank line (added only in the two senders in `functions/_lib/auth-core.ts`; a new sender must go through them). Owner word in visible text: participants, not players.

## 2g. What 0.4.3 added (1 Dec 2026, not live yet; live stays 0.4.2) [written before deploy; now 0.4.3: LIVE since 1 Dec 2026 23:15 IST, status corrected 7 Dec 2026]
- `GET /auth/pubkey` (no sign-in): one plain line `<kid>:<public key>` for a game's `CONSOLE_PUBKEYS`, derived from `CONSOLE_SIGNING_KEY` by `publicKeyLine` in `functions/_lib/auth-core.ts`. Public information only. Not yet tried on Cloudflare.
`public/core/intent.js` reads `?demo=<game>` and `?game=&eid=` once; `public/core/boot.js` keeps the screen through the code sign-in; `public/screens/create.js` (free button ready) and `public/screens/mygames.js` (game marked). It switches no game on: a game is reached only when it holds `CONSOLE_PUBKEYS` and mounts the bridge's session and hand-off routes.

## 2. How it connects
Players and organizers reach the suite like this: home.corporatetambola.com (login gate) -> console.corporatetambola.com (set up, invite, pay) -> moneypenny.corporatetambola.com (credits; the single payment gate) -> IT Services by Rajat Agarwal -> Razorpay. Each game is its own website and takes settings from the console by API; a game calls ONLY Moneypenny for payment, never IT Services or Razorpay. The console-to-game contract is `docs/CONTRACT_V1.md` and `contract/` in corporate-console; the pay contract is `GAME_PAY_CONTRACT.md` (in the console pay-step branch: unknown on the default branch). Moneypenny chat: moneypennychat.corporatetambola.com.

## 2a. What 0.2.2 added (21 Nov 2026) and where it lives
- **Cookie banner**: `public/core/consent.js` (rules and banner), `consent.css`, `page-consent.js` (for pages that are not the app; the app starts it in `boot.js`). Stores nothing before an answer; the answer is the cookie `cg_consent` (`v1.needed` or `v1.prefs`, 180 days). Global Privacy Control and Do Not Track always mean "only what is needed". The optional things it governs are `cg-email` (sign-in screen fills in the e-mail) and `cg-design` (layout choice). Any new thing kept in the browser MUST go through `keepOptional` / `readOptional` and be added to `OPTIONAL_KEYS`, or it breaks the promise on the banner (a test reads boot.js for stray `localStorage.setItem`).
- **Step banner**: `public/core/steps.js`. Six steps = the game setup screen's steps (`packages/game-pack/zc-flow.js` `STEPS`; a test keeps them equal). `stepsFor(status)` says where a game is; a draft claims nothing done.
- **Plain errors**: `public/core/errors.js` (`HELP_EMAIL`, `notOpenYet`) and a test (`tests/plain-errors.test.ts`) that reads every console file: an error sentence must say what to do next; no "I / me / my" (only the menu label "My games"); no "we / our / us".
- **SEO and AI search**: `seo.mjs` (page list, head block, JSON-LD, robots, sitemap, llms.txt, /changes page) called by `build.mjs`. Every page in `public/` that has a public or private role has a `<!--seo-->` marker in its head; a page without it stops the build. Only a live build says index; the pages.dev build says noindex and `Disallow: /`. Indexed: `/`, `/games/`, `/changes`. Not indexed: sign-in link page, payee page, owner page, `/auth`, `/pay`, `/report`, `/stats`. robots.txt has one group for every crawler, AI training crawlers included (owner decision, 28 Dec 2026); never add a bot-only group, it would replace the group with the Disallow lines. The Cloudflare zone can still refuse AI bots before the site is reached.
- **/changes**: built from `releases.json`; each row needs a `userNote` (plain words, no security or internal detail). The technical `note` never shows.
- **Footer standard**: `public/core/version.js` + `footer.css`: line 1 "Version X, released ...", line 2 `vX.Y.Z: what's new` (to /changes), Cookie choices, help address.

## 2b. What 0.3.0 added (21 Nov 2026) and where it lives
- **Consent order**: `public/core/offline.js` is the ONLY place that registers the offline worker (`/sw.js`). It does so only after the answer "Also remember your choices" (`prefs`); before an answer, after "Only what is needed", and with Global Privacy Control or Do Not Track it registers nothing and removes any worker and any cache starting `console-shell-`. `boot.js` follows the answer through the event `cg-consent-changed` (sent by `consent.js` after a click). A test fails if `boot.js` ever calls `.register(` itself. Every page that shows the footer must start the banner (`page-consent.js` or `boot.js`); a test reads the build.
- **Step banner**: `stepSummary(stage)` in `public/core/steps.js` gives "Step N of 6: name" and "Next: Step N+1 of 6: name" (`TOTAL` = number of steps). Shown on Create and on "Start from an earlier game"; game rows add "Next: ..." to their line.
- **Forms**: `public/core/forms.js` (`describeField` = example line + error line + aria-invalid; `once`, `lockAll` are tested helpers for NEW screens; the existing screens each guard themselves with a flag, and `forms-idiot-proof.test.ts` tests every one). Rule: a new field gets an example and its own error line; a new button that sends something locks itself while it works; something that cannot be undone asks Yes / No first (`confirmPanel` in `public/screens/ui.js`).
- **Search safety**: `public/core/page-seo.js` (signed-in screens: `noindex,nofollow` and a title of their own); `X-Robots-Tag: noindex, nofollow` in `_headers` for private paths (`build.mjs` `headersFile`; static files only: Pages Functions set their own headers); `public/404.html`.
- Browser check at 360 px: `node tools/browser-tests/mobile-360.mjs` (a built `dist/` and the pre-installed Chromium).
- Tests: `consent-order`, `accessibility`, `sitemap-content`, `step-next`, `forms-idiot-proof`, `release-0-3-0`.

## 2c. What 0.3.1 added (21 Nov 2026) and where it lives
- **A decline ends the worker on every page.** Three layers. (1) `public/sw.js` re-reads `cg_consent` (`cookieStore`) before every write and before copying the shell; it writes only with `v1.prefs` and no privacy signal; it obeys the messages `go` and `stop` (`stop`: stop writing, clear `console-shell-*`, answer `stopped`); a worker that starts without a "remember" answer clears its cache and unregisters itself. Without `cookieStore` (some browsers) it writes only after `go`. (2) `removeWorker` in `public/core/offline.js`: sends `stop` to every worker it can reach, waits up to 400 ms for `stopped`, unregisters, deletes the console caches; if the page is held by a worker that did not answer (the 0.2.2 and 0.3.0 workers), it reloads the page once (a mark `cgFreed` in the history state, nothing stored). (3) `public/core/page-consent.js` follows `cg-consent-changed` on every page that is not the console app (pay link, sign-in link, owner page, 404, chooser, what's new) and runs the same clean-up once on load.
- Rule: any new page that shows the footer's "Cookie choices" must load `page-consent.js` (or `boot.js`); any new place that could register or write for the worker must go through `offline.js` and `sw.js`'s `mayKeep`.
- Smaller: one Yes / No when Decline is tapped twice in My games; true "Next" line for playing and finished games; a draft says it may be at an earlier step; `X-Robots-Tag` also on the addresses without `.html`.
- Tests: `consent-decline-everywhere` (the real `sw.js` in a fake worker; mutations `consent31-*`), `release-0-3-1`; real browser: `node tools/browser-tests/decline-everywhere.mjs`.

## 2d. What 0.3.2 added (22 Nov 2026) and where it lives
- **The one-time sign-in code survives a reload.** `public/signin.js` keeps `?t=` in the address until `GET /auth/me` says the person is signed in (`sessionConfirmed`), and only then removes it and goes to `/`. The sign-in cookie is HttpOnly: never try to confirm it with `document.cookie` or `cookieStore` (neither can see it); ask `/auth/me`. One press posts the code once. `removeWorker` in `public/core/offline.js` never reloads a page that `holdsOneTimeInput` (sign-in, pay-link, pay, owner pages, any address with `t=`). `public/sw.js` never keeps `/signin` or an address with `t=`.
- **Browsers without `cookieStore` (Firefox, older Safari).** `public/sw.js` `answer()` says yes, no or unknown. Unknown = the page's `go` decides, and `go` is remembered in the marker cache `console-shell-grant` (so a restarted worker still serves the saved pages). Install copies nothing until `go`. Every decline removes the marker with the other `console-shell-*` caches. Rule: anything new that makes the worker remember something must live under the `console-shell-` prefix, or a decline will not remove it.
- Tests: `signin-token-reload`, `consent-decline-everywhere` (new cases), `release-0-3-2`; mutations `signin32-*`, `worker32-*`, `release32-*`.

## 2e. What 0.4.0 added (22 Nov 2026) and where it lives
- **`GET /api/me`: "who is signed in?" for Home and the games.** `functions/api/me.ts` (route) calls `handleMe` in `functions/_lib/me-core.ts`. It reads the one sign-in cookie `cbsess` (HttpOnly, Secure, SameSite=Lax, host-only on the console address; never widen it with a `Domain`) through `sessionOf`, and answers `{ signedIn: true, name, id }` or exactly `{ signedIn: false }`. Home, games and console are one site, so a credentialed `fetch` with `credentials: "include"` from Home carries the cookie; that is the "one sign-in" rule.
- **CORS rules (tested).** Only `HOME_ORIGIN` (default `https://home.corporatetambola.com`) and the `GAME_ORIGINS` addresses, each an exact https origin on `corporatetambola.com` (`meOrigins`); they get `Access-Control-Allow-Origin: <that address>` and `Access-Control-Allow-Credentials: true`. Any other Origin: 403, no CORS header. Never `*`. The answer holds no e-mail, no e-mail hash and no cookie value; a signed-in answer sends the person's own sign-in cookie again (same value and flags), because browsers keep a cookie for at most 400 days; no other answer sets a cookie; GET and OPTIONS only; 1200 asks an hour per sign-in (429).
- **Name and ID.** There is no stored name: `displayNameOf` makes it from the e-mail's first part (letters only, 40 characters at most, "Organizer" as the fallback). `organizerIdOf` = `org_` + 16 hex of `sha256("organizer|" + email hash)`; it is NOT the join key games match on (games get that only in a signed assertion from `/auth/assert`). A real name needs a sign-in form field and a migration: not built.
- Still to do elsewhere: Home and each game must call the route (their own releases). The live base was not readable from the build session (network refused the console host): check `/version.json` before deploying.
- Tests: `me-api`, `release-0-4-0`; mutations `me-*`, `release40-*`.

## 2f. What 0.4.1 added
(Owner note: the hidden games stay named in the shipped config, CSP and source copy of the games bar, but on no page. Hidden games are still asked by the fan-out so existing games stay reachable, and their errors are silent: see `silent` in `public/core/api.js` and `merge.js`.) (27 Nov 2026) and where it lives
- **Three games shown, three hidden (boss decision 27 Nov 2026).** The one switch is `"hiddenGames"` in `config/games.json` (tictactoe, snakesladders, luckbychance). `visible-games.mjs` reads it for everything that shows games as a choice: Create screen, "Start from an earlier game" target list, `api.startNew`, public chooser `/games/`, `llms.txt`, JSON-LD, search title and description, and the built games bar (`dist/gamesbar.js`; the canonical `public/gamesbar.js` is never edited).
- **Nothing deleted.** The hidden games stay in the config, the CSP, the API fan-out, My games, Billing, Control and the player view, so existing games stay reachable. `hiddenGames: []` restores the six-game build exactly (`tests/hidden-games.test.ts`).
- To show a game again: remove its id from `hiddenGames`, build, deploy. Tests: `tests/hidden-games.test.ts`, `tests/release-0-4-1.test.ts`.

## 2h. What 0.4.4 added (2 Dec 2026, not live yet) and where it lives [written before deploy; now 0.4.4: content live inside 0.4.5 from 2 Dec 2026, status corrected 7 Dec 2026]
- **Wording only, owner orders of 2 Dec 2026 (G-2 to G-10).** One name for the first game (`config/games.json`), one free wording ("Free up to 10 people": `FREE_LINE` in `public/screens/create.js` and `chooser.mjs`), no size boast on cards or tiles, rupee sign, no first-person words.
- **Sign-in has no agree box.** `public/screens/signin.js` shows a plain button and a line of three links to Home's Terms page (`TERMS_URL`, `public/core/boot.js`; anchors #privacy and #game-rules). The request still sends `consent: true`; the server is unchanged.
- **The Games bar is shipped unchanged (v6, 28 Dec 2026).** `dist/gamesbar.js` and `public/gamesbar.js` are the canonical bytes; the build no longer rewrites or trims them. The bar lists the three shown games itself, so `hiddenGames` does not change it. `public/core/barlinks.js` answers a bar game link inside the console (Create screen of that game).
- **Do not edit `caps` or `rehearsalMax` in `config/games.json` alone.** The vendored core manifests own them and the build refuses to finish if they differ; screens simply no longer show them.
- **Mark 139 on every page.** `.mark139` (CSS in `public/core/tokens.css` and `packages/game-pack/pack.css`) is the first element of every page's body, also on the pages made by code (`chooser.mjs`, `seo.mjs`, the sign-in link page in `auth-core.ts`). A new page must carry it: `tests/mark139.test.ts` walks every page of a real build and fails otherwise.
- **Only India (owner ruling X8, 2 Dec 2026).** Never write the city, area, street, building, postal code or state anywhere (pages, documents, JSON-LD, llms files, mail templates). `tests/no-address.test.ts` reads every text file of the source tree and of a real build; the words are built from pieces inside the test so a plain search finds them nowhere. The payee text stays 'IT Services by Rajat Agarwal through Razorpay'.
- Tests: `tests/wording-g.test.ts`, `tests/mark139.test.ts`, `tests/no-address.test.ts`, `tests/release-0-4-4.test.ts`; mutations `wording-g-*`, `mark139-*`, `no-address-*`.

## 2i. What 0.4.5 added (2 Dec 2026, not live yet) and where it lives [written before deploy; now 0.4.5: LIVE since 2 Dec 2026, status corrected 7 Dec 2026]
- **Tests and test files only; nothing a visitor sees changed.** `tests/no-address.test.ts` holds eleven place words (built from pieces). Its mutation files `tools/mutations/no-address-*.json` write the planted words with unicode escapes so no plain word exists in the repository: never paste a plain word into a mutation file, a test or a doc.
- **`tests/customer-text-guard.test.ts` is the general guard for customer wording** (erase words, first-person we/our/us, Rs before a number, fourteen hard words). A new sentence in `public/` that breaks it fails the suite; fix the sentence, do not weaken the guard. Mutations `customer-text-*` prove it goes red.
- The `tests/gamesbar.test.ts` canonical-hash test was red because it read a folder outside git; since 0.4.6 it compares with `vendor/gamesbar/` (section 2j).

## 2p. What 0.4.12 added (6 Dec 2026, not live yet; clubbed with 0.4.11 as one deploy) and where it lives [written before deploy; now 0.4.12: LIVE 6 Dec 2026 13:01 IST, status corrected 7 Dec 2026]
- **Create starts with choosing the game** (`public/screens/create.js`): radio cards (logo + name + radio), order Housie, Bingo, Lucky Draw (`GAME_ORDER`, `LOGOS`), nothing ticked on load (since 0.5.0, OD-2: only when the console cannot tell which game the person came for), Continue and the free button off until chosen, kind line + focus on a forced continue. Logos are `public/icons/game-*.svg` (copies of the Games bar badges). The step banner stage `choose` (`public/core/steps.js`) is 7 steps on this page only; the game screens still say 1 to 6 (a later release).
- The console server refuses a new game without a valid game id: `POST /auth/begin` (`functions/_lib/auth-core.ts`), asked first by `api.startNew`. Plain link `console.../#/create` has nothing preselected. Later: the four websites' start buttons will point at this page (not built).
- Billing shows a returned Moneypenny credit in rupees with the US$ worth beside it (`creditShown`; the server sends no currency word on a credit, so none is claimed); `sw.js` cache `console-shell-v4`. Tests: `tests/release-0-4-12.test.ts`, mutations `tools/mutations/c0412-*.json`.

## 2s. What 0.4.15 changed (6 Dec 2026, copy only, not live yet) [written before deploy; now 0.4.15: LIVE 6 Dec 2026 about 21:55 IST, status corrected 7 Dec 2026]
- Sign-in and payment-page wording: email, never work e-mail; placeholder is just email (the example line reads name@company.com).
- Tests: `tests/release-0-4-15.test.ts`.

## 2r. What 0.4.14 changed (6 Dec 2026, hotfix on 0.4.13, not live yet) [written before deploy; now 0.4.14: LIVE 6 Dec 2026 18:10 IST, status corrected 7 Dec 2026]
- **Pay link page**: `covered` alone no longer means paid; "already paid" only when `paid === true` (Moneypenny `nothing_due` gives `covered:true, paid:false`).
- **Billing credit**: `creditView` adds `byCurrency` (Moneypenny `/v1/balance` `by_currency`); a US$ lot prints as US$ only, never converted to rupees.
- **Paid list**: amount 0 prints "Paid with Moneypenny Credits"; CSV Amount empty, Currency "Credits".
- Tests: `tests/release-0-4-14.test.ts`; mutations `tools/mutations/c0414-*.json`.

## 2q. What 0.4.13 changed (6 Dec 2026, hotfix for 0.4.12, not live yet) [written before deploy; now 0.4.13: LIVE 6 Dec 2026 18:10 IST, status corrected 7 Dec 2026]
- **My games no longer prints "nullnullnull"** for an organizer who has only completed games (replica test R12). `public/screens/mygames.js` `draw()` passed `next ? ... : null` and `section(...)` (null when empty) straight to DOM `append()`, which writes the text "null" for each; the list is now `.filter(Boolean)`ed. `el()` (`public/core/dom.js`) already skips null/undefined/false, so only raw `append`/`prepend`/`replaceChildren` calls matter; every other one in `public/screens`, `public/core` and the top-level scripts was read and is safe. Rule for new code: never hand a possibly-missing value to a raw `append()`; build the list and filter it.
- Tests: `tests/release-0-4-13.test.ts` (guard: My games, Home and Billing for five shapes, none may show null/undefined/NaN). Mutations `tools/mutations/c0413-*.json`. `sw.js` cache `console-shell-v5`. Older release tests moved their `releases.json` indexes up by one (the usual shift).

## 2o. What 0.4.11 added (6 Dec 2026, not live yet) and where it lives [written before deploy; now 0.4.11: LIVE 6 Dec 2026 13:01 IST inside 0.4.12, status corrected 7 Dec 2026]
- **Pay no longer goes to the game (live bug, real phone).** Billing / Home / My games "Pay" called `openGame(ctx, g, "pay")`, a hand-over to the game's sign-in address with `&to=pay`; all three games ignore `to` and land on a screen that says "pay in the console" with an "Open my console" button, so the two pages sent each other round in a circle (the games have no payment window: pay routes 410, no payment host in their CSP). Now `public/screens/ui.js` `payGame` asks the console's own `POST /pay/link` (via `public/core/api.js` `payLink`, item = the row's `cap`, currency = the host's Billing choice or none = country) and opens the console page `/pay/<token>` (the finance link page) in the same tab; the secure window opens on top of it. The organizer's e-mail is passed in session storage `cg-pay-email` (never in the address) and fills the page's box (`public/pay-link.js`).
- "Copy Payment Link" used the game's own paylink route (410 since payments are console-only) and could never work; it uses the same console route now.
- Billing has an INR / US$ switch (`public/screens/billing.js` `currencySwitch`, `saveCurrency` in `public/core/currency.js`). Tests: `tests/release-0-4-11.test.ts`.

## 2n. What 0.4.10 added (6 Dec 2026, not live yet) and where it lives [written before deploy; now 0.4.10: LIVE 6 Dec 2026 08:30 IST, status corrected 7 Dec 2026]
- **Cache (urgent real-user bug).** Old browsers kept the preview `core/games.config.js` (4 h custom-domain cache + ES-module cache). Now every module address inside the shipped scripts carries `?v=<commit>` (`tools/cache-bust.mjs` `versionImports`), every page is `no-cache`, and `public/sw.js` is network-first with cache `console-shell-v2`.
- **Build/deploy guard.** `node build.mjs --env live` (no default any more); deploy only via `node tools/deploy/deploy.mjs --branch main` (refuses a non-live dist for main).
- `wrong-address` message in `public/core/errors.js`; `?currency=INR|USD` entry word in `public/core/currency.js`, passed to the game and preselected by the pay step. Tests: `tests/release-0-4-10.test.ts`.

## 2m. What 0.4.9 added (6 Dec 2026, not live yet) and where it lives [written before deploy; now 0.4.9: LIVE 6 Dec 2026, status corrected 7 Dec 2026]
- **INR and US$ (owner decisions 6 Dec 2026).** `functions/_lib/pay-core.ts`: `PRICE_TABLE` is the one price list (housie common.js TB.PACKS, exact figures, never changed here); `currencyByCountry` (request.cf.country, else CF-IPCountry: IN = INR, any other = USD, unknown = INR); `currencyOf` (the host's choice wins; anything but INR/USD is refused 400). `/pay/quote` answers `currency`, `currencyDefault`, `sizes`; `/pay/pay` and `/pay/buy` send the currency to Moneypenny `/v1/game_pay/start`.
- Pay step: an INR / US$ switch kept in sessionStorage `zf-paycur`, sent with each order; figures in the chosen currency only; no GST line.
- Needs Moneypenny 0.5.0 and IT Services 0.3.0 before a US$ payment reaches Razorpay. Tests: CUR-1..4 (`tests/pay-core.test.ts`), CUR-UI-1..2 (`tests/pay-step.test.ts`), `tests/release-0-4-8.test.ts`.

## 2l. What 0.4.8 added (6 Dec 2026, CON-CRON-1, not live yet) and where it lives [written before deploy; now 0.4.8: LIVE 6 Dec 2026, status corrected 7 Dec 2026]
- **The scheduled work runs inside the console.** New route `POST /cron/sweep` (`functions/cron/sweep.ts` -> `functions/_lib/cron-core.ts`, `handleCronSweep`) runs `returnCancelled` and, when the body says `{"daily":true}`, `purgeExpired` + `purgeOld`, with the console's own settings and database. Output is counts only.
- **Route rules:** POST only (405); shut with 503 while `CRON_SWEEP_TOKEN` is unset or under 32 characters; a missing or wrong `Authorization: Bearer` token gets 401 before anything runs (compared in constant time, `sameToken`); at most 6 accepted calls an hour (`rate` key `cron:sweep`, then 429). Wrong-token attempts are not counted (the 256-bit token cannot be guessed; noted in audit A-L2).
- **The cron Worker `apps/cron` (`corporate-console-cron`) holds NO console key and NO database:** no `CONSOLE_SIGNING_KEY`, `SESSION_PEPPER`, `MNP_KEY`, `MNP_SECRET`, no D1 binding, no imports. Its one secret is `CRON_SWEEP_TOKEN` (the same value as on the Pages project); it POSTs `CONSOLE_ORIGIN/cron/sweep` at 00:00 IST (`30 18 * * *`, daily) and every 30 minutes.
- **Deploy:** one token made at deploy (`openssl rand -hex 32`), piped from stdin into both `wrangler pages secret put CRON_SWEEP_TOKEN` and the Worker's `wrangler secret put CRON_SWEEP_TOKEN`, never printed; deploy Pages first, then the Worker (`docs/GO_LIVE_RUNBOOK.md` 2.8).
- **Tests:** `tests/cron-sweep.test.ts` (CC-1 to CC-8).

## 2k. What 0.4.7 added (5 Dec 2026, not live yet) and where it lives [written before deploy; now 0.4.7: LIVE 5 Dec 2026, status corrected 7 Dec 2026]
- **Owner ruling (5 Dec 2026):** any website or product -> console -> Moneypenny -> IT Services by Rajat Agarwal -> Razorpay is the only chain; a paid game cancelled before it starts gets its payment back as Moneypenny Credits (365 days, ending at the end of the 365th day). Sentence: "If you cancel a paid game before it starts, your payment comes back as Moneypenny Credits, valid for 365 days. Unused credits end at the end of the 365th day." (`docs/CONSOLE_DECISIONS.md`, `docs/SUITE_RULES.md`).
- **Code:** `functions/_lib/cancel-credit.ts` (`returnCancelled`, `lazyReturnCancelled`, `creditView`, `cancelledBeforeStart`); route `POST /pay/credits` in `pay-core.ts`; table `pay_refund` (`migrations/0005_pay_refund.sql`); cron trigger `*/30 * * * *` in `apps/cron` (since 0.4.8 it only calls `POST /cron/sweep`, see 2l); lazy run from `functions/auth/[[path]].ts`; Billing `#bill-mnp-credit` (`public/screens/billing.js`, `api.payCredits`).
- **Moneypenny calls used (all existing):** `GET /v1/game_pay/status` (paid, `hold_id`), `POST /v1/refund` type `order`, `GET /v1/balance`, `GET /v1/quote`.
- **What the games must give:** status `cancelled` on the organizer's card. A game that can cancel a paid game after its start must also give `cancelledMs`. Housie cannot (paid games cancel only before the start), so it needs nothing for the check; it must stop moving a console-paid cancelled game to a new date once the credits came back.
- **Payment notes are kept for ever** (owner decision 5 Dec 2026): a paid `pay_order` note (`told`), a note with a credits-back row, and every `pay_refund` row are never deleted by the system (`RETENTION.paidPayNotes` in `functions/_lib/retention.ts`, `purgeOld` in `pay-core.ts`). A never-paid note still goes after 90 days, and only once Moneypenny says that game is not paid (audit 047-B L3; at most 5 a day from the cron, 3 per pages run).
- **365 days, and only for a complete payment** (owner rulings, 5 Dec 2026): "365 days is from the cancellation date only if complete payment was done" and "no refund applicable if payment not done". The console asks for the credits back only when Moneypenny says the game is completely paid (paid, the captured hold, no credit order of the game still open); a part-paid or unpaid game gets nothing. Only an order still waiting for a payment (`awaiting_payment`, `pending_rail`) counts as open: an earlier order that failed or ran out does not stop a game later paid in full (audit 047-B M1). Moneypenny gives the returned credit its valid-until date (the end of the 365th day, IST, from the return); the console stores and shows Moneypenny's date and never works one out. When Moneypenny's refund answer has no date (Moneypenny 0.4.2), Billing says "valid for 365 days from the cancellation date"; it never shows the account's soonest date as the date of a returned credit (audit 047-B M2). A game seen back on is not counted as a returned game (L2).
- **Go-live gate (audit 047-A H2):** no game may switch `PAY_VIA_CONSOLE` on until it refuses to reopen (move to a new date) a cancelled game that was paid through the console, with a test on the game's side. Until then the console's credits-back check would return the credits and the game could still be played.
- **Every note gets its turn, inside the Free plan's limits** (audits 047-A H1, 047-B H1/M3/M4): `pay_check.next_ms` says when each note is next looked at, and only due notes are read, by index. A run takes the organizer+game pairs due longest ago and reads each organizer's card list once. A paid game still on before its start is looked at every 30 minutes; returned credits every 6 hours until a day after the start (to spot a reopen); a game the game no longer lists once a week; a game that is over, cancelled after its start or a day past its start never again. A run keeps to 45 outside calls and 400 database calls (Workers Free: 50 and 1,000 per run); what does not fit is not marked and comes first next time, so a cancellation comes back on the next cron run with room, or sooner when the console's pages or Billing run. One organizer that fails never stops the others. Notes written without a turn mark get one from a kept watermark (`pay_mark`), 200 a run.
- **A reopened game:** the card is read again right before each refund call (a game on again parks the row as `void`); a game seen on again AFTER its credits came back becomes `reopened_after_return`, listed for the owner at `GET /stats/pay-faults` (owner key) and logged loudly by the sweep.
- **Sealed e-mail:** `pay_order.email_sealed` stays (encrypted) for ever with a paid note, by the owner's for-ever choice.
- **Deploy needs:** migration `0005_pay_refund.sql`. (0.4.7 also copied `MNP_KEY`/`MNP_SECRET` into the cron Worker; 0.4.8 removed that: the Worker holds no console key, see 2l.)
- **Tests:** `tests/cancel-credit.test.ts`, `tests/rules-410/retention-wording.test.ts` (payment notes kept for ever).

## 2j. What 0.4.6 added (4 Dec 2026, not live yet) and where it lives [written before deploy; now 0.4.6: LIVE 5 Dec 2026, status corrected 7 Dec 2026]
- **The pay step is open in the settings.** `wrangler.toml`: `MNP_URL` = Moneypenny's address, `PAY_VIA_MONEYPENNY = "1"`. `PAY_VIA_CONSOLE` is not a console setting (each game has its own; the console neither sets nor reads it). Secrets by name only: `MNP_KEY`, `MNP_SECRET`, `MNP_WEBHOOK_SECRET` (set or not: unknown from the repo). The console calls only Moneypenny; Moneypenny's rail calls IT Services' `/api/pay/credit-order`, which opens the Razorpay order; the secure window comes from IT Services (`PAYFRAME_ORIGIN`, default the IT Services pages address).
- **What the live Moneypenny means for this flow (read on 4 Dec 2026):** its `/health` shows `rail.ok:false` because its deployed worker uses `unconfiguredRail`; the real rail (`src/itservices-rail.js`) and the game-pay routes exist only on its branch `claude/game-pay-chain-085185`, never merged. Until a Moneypenny with that rail and the three IT Services settings is live, a game whose organizer has too few credits cannot be paid: the buy is refused kindly (the "Payment is not available just now" message) and nothing is taken. The price still shows. The pay-with-existing-credits step works only if the organizer already has credits, and credits come only through that rail.
- **The paid-path test** is `tests/pay-chain-its.test.ts`: the real `credit-order.js`, `_lib.js` (IT Services, commit ca4fbac, PR 8) and the real `itservices-rail.js` (Moneypenny, commit df5d6f2) are copied byte for byte into `tests/support/its/` (`SOURCES.json` has repo, commit, SHA-256). Refresh by copying again and reading the diff. Moneypenny's price list (`inr_packs`) must equal IT Services' `DEFAULT_PACKS` (or its `CREDIT_PACKS` setting), or IT Services refuses the order with 400.
- **Customer text guard (wider):** `tests/customer-text-guard.test.ts` reads one-word labels, `functions/**/*.ts`, `packages/game-pack` and `packages/report/src` as well as the build, and has the rule `free` (only "Free up to N people"). The reader `lex` skips regular expressions and comments. A server `throw new Error(...)` line is not read.
- **One legal line** (owner rule, suite rules v1.2): participant details deleted within 24 hours of the game; winners and the result record kept 365 days; billing records as the law requires. Held in `functions/_lib/retention.ts` (`COPY_LINE`) and `seo.mjs` (`PRIVACY_LINE`); `tests/legal-line.test.ts` checks every place.
- **Games bar:** `vendor/gamesbar/` (v6 and its hashes in `CANONICAL.json`) is what `tests/gamesbar.test.ts` compares with. The canonical source folder is the owner's laptop folder `corporate-games-bar`.
- **Publish step:** the console banner for a draft and the game's step 5 never mention payment (`tests/publish-step-no-payment.test.ts`).
- Games need the new shared screens (`tools/vendor-pack.mjs --game <game>`) to show the new words.

## 3. Map of folders and the files that matter
public/ (the pages: index.html, signin.html and the screens), functions/ (auth, api/me, report, stats, _lib: Cloudflare Pages Functions), migrations/ (0001_console, 0002_report_hold, 0003_funnel_hit), packages/bridge (the one bridge module copied byte for byte into every game), packages/game-pack (shared game setup pack), packages/report (end-of-game PDF report), contract/ and docs/CONTRACT_V1.md (frozen console-game contract), config/games.json, tools/ (falsify-run, heavy-run, baseline, deploy, game-port, fake-game, prices), tests/, vendor/ (vendored corporate-game-core, pinned 0.1.0), build.mjs, releases.json.

Files that matter: build.mjs; seo.mjs; chooser.mjs; releases.json; config/games.json; docs/CONTRACT_V1.md; docs/CONTROL_CONTRACT.md; docs/STATE.md; docs/RELEASE_RECIPE.md; docs/GO_LIVE_RUNBOOK.md; packages/bridge; functions/auth; functions/report.

## 4. Rules in force
- Suite rules version 1.1 (20 Nov 2026): `docs/SUITE_RULES.md` (on branch docs/suite-rules-v1-1-2026-11-20 until merged); source in the ledger `plans/SUITE-RULES-VERSION-2026-11-20.md`.
- One login (home), one console, one credit/payment system (Moneypenny), one chatbot system; no game or console has its own login, payment or chat; pay only via Moneypenny.
- Invite by ID only: one alphanumeric ID field, no names or personal details; strip every non-alphanumeric and uppercase before matching; not-on-list people need organizer/host approval; optional family invites (default 4) with approval.
- Console voice = "you", polite, simple English; privacy line "designed to follow US privacy laws, EU GDPR and India's DPDP"; participant details deleted within 24 hours of the game, winners and the result record kept 365 days, billing records as the law requires (suite rules v1.2, 4 Dec 2026; see section 2j for the wording in use)
- Fairness wording: "No one knows the next number: not the organizer, not the host, not even the software." Prices with the rupee sign. Prizes: "You (the company) give the prizes directly to the winners."
- Do not claim "100% secure", "most secure gateway", "played by major companies".

## 5. How to run the tests
`bun test --isolate tests`; `node tools/falsify-run.mjs` (breaks the code on purpose; every case must go red). Heavy runs: `node tools/heavy-run.mjs -- <command>` takes the heavy lock.
Tests that build a page list compare paths with `/` (turn Windows `\` into `/` first); a dynamic `import()` with a literal `?query` does not type-check, so build the string (`"...js?page=" + name`).
Typecheck: `npx tsc -p tsconfig.json` (strict, no emit) over `functions/`, `packages/` and the test files listed in `tsconfig.json` (the 0.2.2 and 0.3.0 ones); older test files are not in its scope yet. `tests/heavy-run.test.ts` is green on Linux since 0.3.0 (the job now runs in its own process group).
RAM on the owner's laptop is tight: no full builds or browsers without the heavy lock (C:/ct/HEAVY_JOB_PROTOCOL.md).

## 6. Deploy and roll back
docs/RELEASE_RECIPE.md: stamp, releases.json last, build, check-dist, deploy to Cloudflare Pages project corporate-console. Rollback: Pages keeps every deployment; read the live id in Cloudflare before deploying. As of 30 Nov 2026 live is `cf852866` (0.4.2) and the rollback target is `9398f062` (0.4.1); older rollback ids in CHANGELOG: `5221e107`, `706f8e60`, `7489a57e-72a7-4a35-b7b5-3e4b824cf23c`. The 0.2.x line is branch claude/console-game-pay-step-91b60a (PR #2 merged there); the repo default branch claude/master-console-complete-882589 is still 0.1.1.
Nothing is deployed from a docs-only change. Cloudflare only, no Vercel. Every deploy needs a version bump and a CHANGELOG entry (standard section 1).

## 7. Known issues and open failures
This branch is cut from the 0.2.2 line (PR #6), not from the repo default branch (which is 0.1.1 and lacks PR #2 and PR #6). Two lines to reconcile before they are one: CHANGELOG, releases.json and docs/GAME_PAY_CONTRACT.md conflict (PR #4, version 0.1.1). The pay flag `PAY_VIA_MONEYPENNY` is "1" in `wrangler.toml` since 0.4.6 (not live yet); no money has moved; the live Moneypenny cannot open a credit order yet (section 2j). Audits of 0.3.2: pending (0.3.0 was marked FAIL on two Mediums, fixed in 0.3.1; 0.3.1 got one PASS and one FAIL, a High and a Medium, fixed in 0.3.2). PR #5 (e2e) clicks "Send me a code" and "Sign me in", which are now "Get your code" and "Sign in". Smoke failure map: `docs/SMOKE-20NOV-CONSOLE.md`.

## 8. Owner-only steps still open
Secrets and keys are the owner's (names only in config/SECRETS_NAMES.md where present). Deploy, domain, payment live mode and the Rs 1 payment test are the owner's decisions via BOSS. Versioning: `version.json` now has `product` and `changes`, the footer shows `vX.Y.Z` linked to /changes, and /changes exists (0.2.2); every deploy still bumps the version and adds a CHANGELOG entry with two audit PASS ids and the previous deploy's rollback id.
