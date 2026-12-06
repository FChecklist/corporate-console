# Go-live runbook for the master console (draft 2, 29 October 2026)

For the owner. Plain words. NOTHING here has been done. Every step below needs the owner's explicit "go" (decision D20), one step at a time, and none may be done while a game is being played or starts within the hour. No secret value is ever written in a repository or in this file: secrets are typed by the owner into the Cloudflare tools, only their NAMES are listed.

Order (spec 100, section 5.6, wave 4): the console on its own pages.dev address first, then the games one at a time with the bridge switched on (Bingo, Tic Tac Toe, Snakes and Ladders, Luck by Chance), Tambola LAST and only its dark bridge, then the custom address. No other site links to `console.corporatetambola.com` until the last step is done.

Before EVERY step run the guard (it must print QUIET), and for any game whose bridge is still dark also the older check:

```bash
node tools/deploy/guard.mjs
python3 -I C:\ct\test-sites\tools\live_games_now.py 3
```

The second line must print 0. Until the bridge is on in a game, the guard says "could not be asked" for that game: that is correct (it fails closed), use the second line for it.

Tools: the console repo is `C:\ct\test-sites\console`; each game's console branch lives in its own folder (`C:\ct\test-sites\<game>-console`). `wrangler` is `node C:\ct\tools\wrangler3\node_modules\wrangler\bin\wrangler.js`. To switch one game's bridge off again at any time: `node tools/deploy/rollback.mjs --config <copy of that game's settings file>` (dry run; add `--write` to make the changed copy), then redeploy that game's PREVIOUS build.

## Step 0. Questions the owner answers first (nothing is built on a guess)

- **Where the sign-in data lives.** Own small database `corporate-console` (the account is on Workers Paid; confirm it adds no cost) or the same four tables inside an existing database under a prefix (`TABLE_PREFIX = "con_"`, one line in two settings files). Recommendation: own database after the cost check.
- **Free demo size** for every game: 10 people at Rs 0 (three games already do this; the console file says 5 for three games).
- **Terms for accounts made in the console:** may its one tick stand for each game's Terms box?
- **Lawyer:** the privacy-strip wording and whether a seat number kept 365 days is personal data.
- **Prices:** nothing to decide. The console shows today's prices only (Rs 2,399 to Rs 29,499, US$ 34 to US$ 421, no GST). No game's price changes.

Verify: the owner's answers are written in `docs/CONSOLE_DECISIONS.md`. Rollback: nothing was done.

## Step 1. IT Services first (additive)

Branch `console/lucky-draw-origin` in `C:\ct\itservices-console` (commit de6048d): lets `lucky.corporatetambola.com` open and frame the payment window and registers Lucky Draw's site and product. It adds no price (Lucky Draw is a quiet "Tell us you want it" tile until it is built).

1. Apply `migrations/0014_lucky_draw_site.sql` to the IT Services database (the owner's usual way).
2. `python build.py`, then deploy `dist` to the Pages project `itservices-rajat-agarwal` (same command as the last deploy).
3. The owner sets the site key for Lucky Draw with `scripts/setup-central.mjs` (shown once, never saved in a repository).

Verify: `https://itservices-rajat-agarwal.pages.dev/payframe/pay.js` contains `lucky.corporatetambola.com`; an old game's test payment still opens and completes. Rollback: redeploy the previous Pages deployment (the migration only adds rows and can stay).

## Step 2. The console on its own pages.dev address (no custom address yet)

Copy and paste, in this order, from a bash window. Nothing here runs by itself. Do each block only after the owner's "go" for this step and a QUIET guard (see above).

**Who gives what.** The owner gives ONE thing: `RESEND_API_KEY` (from the owner's Resend account; only the owner has it). You can make the other two yourself with the repo's own tool in 2.5: `CONSOLE_SIGNING_KEY` (a new Ed25519 key) and `SESSION_PEPPER` (a new random value). The tool shows them once on the screen and saves nothing. Nobody else needs to see them.

**2.0 Get ready** (the console folder, the tests, the tool name for wrangler):

```bash
cd /c/ct/test-sites/console
git status --short            # must print nothing
git checkout claude/master-console-complete-882589
bun test --isolate tests      # must end with: 0 fail
W="node C:/ct/tools/wrangler3/node_modules/wrangler/bin/wrangler.js"
```

**2.1 Make the sign-in database** (the output shows a `database_id`; keep that window open):

```bash
$W d1 create corporate-console
```

**2.2 Put that id into the console's settings file** (replace `PASTE-THE-ID` with the id printed above; since 0.4.8 the cron Worker `apps/cron` has NO database, so its file takes no id):

```bash
ID=PASTE-THE-ID
sed -i "s/REPLACE_AFTER_THE_DATABASE_EXISTS/$ID/" wrangler.toml
grep -n database_id wrangler.toml                     # the line must show the id
grep -c "d1_databases\|database_id" apps/cron/wrangler.toml   # must print 0: the cron Worker has no database
```

**2.3 Make the tables** (one migration, `migrations/0001_console.sql`). If Step 0 chose prefixed tables, do NOT run 2.1-2.3: point `DB` at the existing database, set `TABLE_PREFIX = "con_"` in BOTH files and run `bun tools/prefix-migration.mjs con_ > .tmp/prefixed.sql` then `$W d1 execute <existing database name> --remote --file=.tmp/prefixed.sql`.

```bash
$W d1 execute corporate-console --remote --file=migrations/0001_console.sql
```

**2.4 Check the console's own address (do NOT change it).** `wrangler.toml` already says `CONSOLE_ORIGIN = "https://console.corporatetambola.com"` and `CONSOLE_ALT_ORIGINS = "https://corporate-console.pages.dev"`. The sign-in service accepts both (the browser's Origin must be one of them: that is the protection against forged requests). Mails and payment links use the live address. Never set `CONSOLE_ORIGIN` back to the pages.dev address: sign-in mails and links would point at the wrong site. Only look:

```bash
grep -n "CONSOLE_ORIGIN\|CONSOLE_ALT_ORIGINS" wrangler.toml apps/cron/wrangler.toml
```

Check that the live address is first, that the custom domain `console.corporatetambola.com` is attached to this Pages project (Step 9), and that no dashboard variable of the same name overrides the file.

**2.5 Make the two secrets you can make** (copy each line when asked in 2.7; the window then closes and they are gone):

```bash
node tools/deploy/make-secrets.mjs
```

**2.6 Build the console for this address and check the build is fresh** (preview = the pages.dev addresses; the guard prints STALE if anything changed after the build):

```bash
node tools/deploy/stamp-release.mjs     # the release time becomes NOW, so every screen shows the true date and time (IST) of this release
git add releases.json && git commit -m "Release stamp for the deploy"   # commit nothing else after this
node build.mjs --env preview           # stamps the real git commit into version.json (never a placeholder)
node tools/deploy/check-dist.mjs --deploy   # must print: dist/ is fresh and carries the version (commit = the one checked out, release time = today)
```

**2.7 Make the Pages project, set the three secrets by name, deploy:**

```bash
$W pages project create corporate-console --production-branch main
$W pages secret put CONSOLE_SIGNING_KEY --project-name corporate-console     # paste the value from 2.5
$W pages secret put SESSION_PEPPER --project-name corporate-console          # paste the value from 2.5
$W pages secret put RESEND_API_KEY --project-name corporate-console          # the owner's key
node tools/deploy/check-dist.mjs --deploy
$W pages deploy dist --project-name corporate-console --branch main --commit-dirty=true
```

**2.8 The cron Worker `corporate-console-cron`** (0.4.8, CON-CRON-1; optional: if the Cloudflare token cannot deploy Workers, skip it; the console's own pages then do the same work themselves in the background when the console is opened: the daily clean-up once a day, the credits-back check at most every 10 minutes).

The Worker holds NO console key and NO database: no `CONSOLE_SIGNING_KEY`, no `SESSION_PEPPER`, no `MNP_KEY`/`MNP_SECRET`, no D1 binding. Do NOT copy any of them into it. It only POSTs `CONSOLE_ORIGIN/cron/sweep` with `Authorization: Bearer <CRON_SWEEP_TOKEN>` (`{"daily":true}` on the 00:00 IST run, every 30 minutes without it); the console's own route does the work with its own settings. Its one secret is `CRON_SWEEP_TOKEN`, and the console's Pages project holds the SAME value.

Make ONE token at deploy, pipe it into BOTH places from stdin, never print it, never write it to a file or this repo (bash, from the repo root):

```bash
T=$(openssl rand -hex 32)
printf %s "$T" | $W pages secret put CRON_SWEEP_TOKEN --project-name corporate-console
(cd apps/cron && printf %s "$T" | $W secret put CRON_SWEEP_TOKEN)
unset T
```

Then deploy the console Pages project (2.7) BEFORE the Worker, then the Worker:

```bash
cd apps/cron
$W deploy
cd ../..
```

Until `CRON_SWEEP_TOKEN` (32 characters or more) is set on the Pages project, `POST /cron/sweep` answers 503 (shut, nothing runs); a missing or wrong token gets 401 before anything runs; at most 6 accepted calls an hour (then 429). The token is a different secret from `TICK_SECRET` (`/report/tick`). To change it: run the four lines above again, then deploy Pages again (a Pages secret is read by the next deployment).

0.4.7: before the console deploy run `migrations/0005_pay_refund.sql` (adds `pay_refund`, `pay_check`, `pay_mark` and one index on `pay_order`; nothing existing changes). The Worker triggers the credits-back check every 30 minutes (`*/30 * * * *`) and the clean-up at 00:00 IST (`30 18 * * *`); each run of the console route keeps to 45 outside calls and 400 database calls, so what does not fit is returned on the next run, or sooner when the console's pages (every 10 minutes) or Billing run.

**2.9 First sign-in on a COPY with `TEST_MODE=1`**: in the Pages project settings add the plain variable `TEST_MODE` = `1`, sign in with `demo1@demo-test.invalid`, code `123456` (no e-mail is sent), then delete `TEST_MODE` again and sign in with a real address.

Verify: `https://corporate-console.pages.dev/` shows the sign-in screen, the Corporate Games bar and the version line ("Version 0.2.1, released ... IST": the number of the release you are deploying, see `releases.json`); `https://corporate-console.pages.dev/version.json` carries `version`, `releasedAt` and `releasedAtIST`; `/auth/me` answers `{"ok":true,"signedIn":false}`; the response headers carry the Content-Security-Policy and `frame-ancestors 'none'`; a real sign-in code arrives by e-mail. The link inside that e-mail points to `https://console.corporatetambola.com`, which works only after the custom domain is attached (Step 9): until then type the code on the pages.dev screen and ignore the link. Rollback: unlink the project's domain, `$W pages project delete corporate-console` and `$W delete --name corporate-console-cron` if nothing else uses them, and put `CONSOLE_ORIGIN` back with `git checkout wrangler.toml apps/cron/wrangler.toml` (the database can stay: it holds only sign-in codes and sessions).

## Step 3. Each game's console work, merged locally and deployed with the bridge DARK (order: Bingo, Tic Tac Toe, Snakes and Ladders, Luck by Chance, Tambola last)

For one game at a time, after "go", a QUIET guard and the game's own work packages (spec 100: edge package, then console page package) being finished:

1. In the game's console worktree run its FULL test suite once and compare with the recorded baseline (all new break-it checks red when broken, green when restored).
2. Merge the console branches into a local release branch of the game (owner's go), build, apply the add-only migrations (check the next free number on the day), deploy with the game's usual script.
3. `node tools/deploy/smoke.mjs --game <id> --expect-commit <commit>`; then `curl -s -o /dev/null -w "%{http_code}" https://<game address>/api/console/capabilities` must print **404** (the bridge is dark).

Verify: version.json shows the new commit; the dark address prints 404; the game's own live smoke script passes. Rollback: redeploy the game's previous Pages deployment; stop; do not do the next game.

## Step 4. Bridge ON for Bingo only (first game)

Set `CONSOLE_PUBKEYS` = `k1:<console public key>` as a plain setting on Bingo only and redeploy. With two e-mail addresses the owner controls, test: sign in, Create (Start a new game opens Bingo's Step 1), My games shows the game, a Host invitation is accepted, Billing, the Player's screen view, Sign out, and the two-account hand-off test (account A cannot open account B's game).

Verify: `/api/console/capabilities` prints the game's name and version; the two-account test passes. Rollback: `node tools/deploy/rollback.mjs --config <copy of Bingo's settings>`, redeploy Bingo's previous build; the address answers 404 again and Bingo is unaffected.

## Step 5. Bridge ON for Tic Tac Toe

Same as Step 4 for Tic Tac Toe, plus: the tournament page opens from the console and the keep-open bar is shown. Verify and Rollback as Step 4 (the game's own address and previous build).

## Step 6. Bridge ON for Snakes and Ladders

Same as Step 4 for Snakes and Ladders, plus: an 11th person on the free 10-person game is refused and the test logins `demo1/2/demo7@demo-test.invalid` do not work in live mode. Verify and Rollback as Step 4.

## Step 7. Bridge ON for Luck by Chance (only after its Tambola hardening port is live)

Same as Step 4 for Luck by Chance. If the port is not live, this step is skipped and the Luck tile stays; nothing else waits for it. Verify and Rollback as Step 4.

## Step 8. Tambola LAST: the dark bridge only (its own console page is not touched)

After Tambola 1.6.7 and the wording pass are live and the bridge branch has been re-cut from the live commit, with 0 live games and no game booked within 3 hours: deploy the dark bridge, then (a second "go") set `CONSOLE_PUBKEYS`. Check five old participant links, that a seated participant keeps the seat and that the payment ledger has no paid-but-unfulfilled order.

Verify: `/api/console/capabilities` prints the name and version; the five old links open the same pages; the ledger is clean. Rollback: `node tools/deploy/rollback.mjs --config <copy of Tambola's settings>`, then redeploy Tambola's previous deployment (use the deploy script on branch `wip/join-redesign` only).

## Step 9. The custom address `console.corporatetambola.com` (only now may other sites link to it)

Attach the domain to the Pages project; install the app on a real phone; test the Host and Co-host invitations with two real addresses. Then (separately, each its own "go") let the home site and the games link to the console.

Verify: `https://console.corporatetambola.com/` shows the sign-in screen with the privacy strip; the install prompt appears; both invitation mails arrive and Accept works. Rollback: detach the domain and remove the links again (the pages.dev address keeps working).
