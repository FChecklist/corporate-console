# Console release recipe (master console, after the owner says yes)

Live now: read the live deployment id in Cloudflare before deploying (project corporate-console); do not trust an id written here. As of 30 Nov 2026 it is **cf852866** (0.4.2) and the rollback target is **9398f062** (0.4.1). That live id becomes the rollback target of your deploy: if anything is wrong, roll the project back to it in the Pages dashboard (Deployments, the id, Rollback) or `wrangler pages deployment list` then redeploy that build. Note the new deployment id next to it.

Before you start: the head is the tested head (suite counts known), the working tree is clean, `docs/OWNER_ACTIONS.md` items 1-6 are done or knowingly skipped (the mail key and the report secrets are only needed for the report mail).

1. Database: apply `migrations/0002_report_hold.sql` (report_hold, report_watch) and `migrations/0003_funnel_hit.sql` (funnel_hit) to the console database. The code also creates the tables on first use.
2. `node tools/vendor-core.mjs <corporate-game-core clone> --expect 0.1.0` only if the core changed; otherwise the vendored manifests stay (pinned 0.1.0, 9c6419d).
3. Stamp: `node tools/deploy/stamp-release.mjs`
4. Commit **releases.json last** (nothing else after it): `git add releases.json && git commit -m "Release stamp for the deploy"`
5. Build: `node build.mjs --env live` (`--env` is required since 0.4.10; `--env preview` only for a pages.dev preview branch). It refuses if config/games.json and the vendored core disagree.
6. Check: `node tools/deploy/check-dist.mjs --deploy` must say dist is fresh and carries the commit and today's release time.
7. Deploy: `node tools/deploy/deploy.mjs --branch main` (0.4.10: refuses unless dist/ is a live build for branch main, then runs `wrangler pages deploy dist --project-name corporate-console --branch main --commit-dirty=true`)
8. Verify: the sign-in screen, `/version.json` (version, commit, release time), `#/control` and `#/create/from` open after sign-in.
9. Roll back if needed: to the id you read as live before deploying (as of 30 Nov 2026 the live one is cf852866 and its rollback is 9398f062).
