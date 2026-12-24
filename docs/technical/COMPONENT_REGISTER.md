# Component register: corporate-console (12 Dec 2026)

Status: LIVE (served now), BUILT (in repo, not proven live), PARTIAL, NOT APPLICABLE. Real repo paths.

| # | Component | Path | Status | Notes |
|---|---|---|---|---|
| 1 | Build script (stamps version and release time) | build.mjs | LIVE | run with --env live; refuses a stale release time |
| 2 | Deploy guard | tools/deploy/deploy.mjs, check-dist.mjs, stamp-release.mjs | LIVE | 30-minute release-time rule |
| 3 | Version and releases | releases.json, package.json, CHANGELOG.md | LIVE (0.4.17) | newest row first |
| 4 | Redirects (Terms and Privacy forwards) | public/_redirects | LIVE | /terms, /privacy forward to Home |
| 5 | Sign-in page | public/signin.html, signin.js | LIVE (200) | |
| 6 | Home screen (console) | public/index.html, screens/home.js | LIVE (200) | |
| 7 | My games | public/screens/mygames.js | LIVE | |
| 8 | Create a game | public/screens/create.js, createfrom.js | LIVE | |
| 9 | Next game | public/screens/nextgame.js | LIVE | |
| 10 | Player view | public/screens/playerview.js | LIVE | |
| 11 | Control (pause, resume) | public/screens/control.js | LIVE | |
| 12 | Billing and credits | public/screens/billing.js | BUILT | payment OFF per owner |
| 13 | Account | public/screens/account.js | LIVE | Terms and Privacy links use the console Terms address (TERMS_URL, with #privacy); no DPA link. Game origins are not checked here |
| 14 | Core: api, session, routes, forms | public/core/api.js, session.js, routes.js, forms.js | LIVE | |
| 15 | Core: consent and SEO | public/core/consent.js, page-consent.js, page-seo.js, page-version.js | LIVE | |
| 16 | Core: prices and currency | public/core/prices.js, currency.js | LIVE | |
| 17 | Game pack (per game) | packages/game-pack/ (confirm.js, zc-flow.js, gamelog.js, pack.css) | LIVE | |
| 18 | Bridge (console to games) | packages/bridge/src, test-kit | LIVE | |
| 19 | Pay-link pages | public/pay-link.html, pay-link.js | BUILT | |
| 20 | Owner funnel | public/owner-funnel | BUILT | |
| 21 | Cron worker | apps/cron/src, wrangler.toml | BUILT | not checked live |
| 22 | Service worker | public/sw.js, sw-config.json | LIVE | |
