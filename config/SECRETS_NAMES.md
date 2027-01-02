# Names of secrets and settings (NAMES ONLY - no value is ever written in this repository)

| Name | What | Where it is set | Kind |
|---|---|---|---|
| `TURNSTILE_SITE_KEY` | public key of the optional human check on the sign-in code request (both settings, or no check) | `wrangler pages secret put` (console project) | setting |
| `TURNSTILE_SECRET` | secret of the same human check | `wrangler pages secret put` (console project) | secret |
| `RESEND_API_KEY` | sends the sign-in mails from corporatetambola.com | `wrangler pages secret put` (console project) | secret |
| `CONSOLE_SIGNING_KEY` | the console's private signing key (Ed25519, base64 PKCS8); its public half goes to every game as `CONSOLE_PUBKEYS` | `wrangler pages secret put` (console project) only (never the cron Worker, 0.4.8) | secret |
| `SESSION_PEPPER` | mixes into code hashes and seals the stored e-mail | `wrangler pages secret put` (console project) only (never the cron Worker, 0.4.8) | secret |
| `CRON_SWEEP_TOKEN` | opens `POST /cron/sweep` (at least 32 characters; unset = the route answers 503). ONE value made at deploy and piped from stdin into both places, never printed | `wrangler pages secret put` (console project) AND `wrangler secret put` on the cron Worker `corporate-console-cron` (its only secret) | secret |
| `CONSOLE_KID` | name of the signing key currently used (default `k1`) | `wrangler.toml` | plain variable |
| `CONSOLE_ORIGIN` | the console's own address | `wrangler.toml` | plain variable |
| `GAME_ORIGINS` | the six game addresses the console may address | `wrangler.toml` | plain variable |
| `MAIL_FROM` | sender shown on sign-in mails | `wrangler.toml` | plain variable |
| `TABLE_PREFIX` | `""` = own database; `"con_"` = same four tables inside an existing database | `wrangler.toml` and `apps/cron/wrangler.toml` | plain variable |
| `TEST_MODE` | `1` only on a test copy: demo logins demo1/2/3@xyz.in with code 123456, no mail | test copy only | plain variable |
| `CONSOLE_ALT_ORIGINS` | other addresses the console also answers on (the trial address) | `wrangler.toml` | plain variable |
| `HOME_ORIGIN` | the home page's address, allowed to send funnel steps (default: home.corporatetambola.com) | `wrangler.toml` if it changes | plain variable |
| `PAYFRAME_ORIGIN` | where the secure payment window comes from (default: the IT Services address) | `wrangler.toml` if it changes | plain variable |
| `TICK_SECRET` | opens `POST /report/tick` for the 15-minute GitHub Action (its repository secrets are `CONSOLE_TICK_URL` and `CONSOLE_TICK_SECRET`) | `wrangler pages secret put` (console project) | secret |
| `REPORT_SECRETS` | one signing secret per game for `/report/submit` | `wrangler pages secret put` | secret |
| `STATS_OWNER_KEY` | the owner's key for the funnel numbers | `wrangler pages secret put` | secret |
| `FUNNEL_KEYS` | the key for each game's own funnel | `wrangler pages secret put` | secret |
| `BOUNCE_TOKEN` | checks the mail service's bounce notices (`/report/bounce`) | `wrangler pages secret put` | secret |
| `BOUNCE_ADDRESS`, `OWNER_NOTICE_EMAIL` | where replies to report mails and the owner's failure notices go (both have a default) | `wrangler.toml` if they change | plain variable |
| `PAYTEST_ENABLED`, `PAYTEST_OWNER_EMAIL` | switch and one allowed address of the owner's payment test (off) | `wrangler pages secret put` | secret |
| `ASSETS`, `MAILER` | the host's static-file binding; a mail stand-in used only by tests | host / tests | binding |
| `DB` | the console's D1 database `corporate-console` | `wrangler.toml` binding | binding |
| `MNP_URL` | Moneypenny's address. The console calls ONLY Moneypenny for payment (never IT Services, never Razorpay) | `wrangler.toml` | plain variable |
| `MNP_KEY`, `MNP_SECRET` | the console's spend key at Moneypenny (made by the owner's signed setup call; one product only) | `wrangler pages secret put` | secret |
| `MNP_WEBHOOK_SECRET` | checks the signed "game paid" notice Moneypenny sends to `/pay/event` | `wrangler pages secret put` | secret |
| `RAZORPAY_INTERNATIONAL` | the owner's switch: `1` allows US-dollar payments (D-21); anything else: Buy now and payment links are in rupees only |
| `PAY_VIA_MONEYPENNY` | `1` opens the pay step (owner go only); anything else keeps `/pay/*` answering "not open yet" | `wrangler.toml` | plain variable |
