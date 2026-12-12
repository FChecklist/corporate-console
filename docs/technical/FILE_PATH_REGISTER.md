# File path register: corporate-console (12 Dec 2026)

- public/ : the served site (index.html, signin.html, 404.html, pay-link pages, core/, screens/, icons/, gamesbar.js, sw.js).
- public/core/ : shared browser code (api, session, routes, forms, consent, prices, currency, version).
- public/screens/ : the console screens (home, mygames, create, createfrom, nextgame, playerview, control, billing, account, signin, ui).
- packages/game-pack/ : per-game browser pieces (confirm, zc-flow, gamelog, pack.css, runbar).
- packages/bridge/ : the bridge between console and games (src, test-kit).
- apps/cron/ : scheduled worker (src, wrangler.toml).
- tools/deploy/ : deploy, check-dist, stamp-release, rollback.
- tests/ : 98 entries (release tests per version, seo, sitemap, terms-privacy-routes and others).
- releases.json, CHANGELOG.md, KNOWLEDGE-MAP.md, README.md : release and knowledge files.
- Deploy: Pages project corporate-console, production branch main, from dist built by build.mjs --env live (tools/deploy/deploy.mjs is the only documented way).
