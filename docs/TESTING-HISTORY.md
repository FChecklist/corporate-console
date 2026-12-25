# Testing history: corporate-console (Corporate Games master console)

Last updated 17 Dec 2026.

Product: P05 Games (the sign-in, billing and payee console shared by the game sites). Repository `FChecklist/corporate-console`. Default branch `claude/master-console-complete-882589`. Live site: Cloudflare Pages project for the console (see `README.md`).

This file is a record only. It does not change any code, test or release. It was written from the sources listed in section 1 and no test suite was run to produce it.

## 1. Scope and sources

- **Window:** 18 Oct 2026 to 17 Dec 2026. GitHub run dates are UTC dates, as in the master collation.
- **Master note (source of truth for this window):** https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md (registry pull request FChecklist/ops-register#286, not merged). Sections used here: 6 (P05 Games), 15 (known failures), 19 (owner steps), 20 (gaps).
- **Registry rows:** `tests.csv` in the ops register, cited as "registry row N" (CSV line N). Where a row cites a file that was not opened for this record (for example `shared notes (console audits)`), that is said in the row.
- **CI source:** per-repository run data collated 17 Dec 2026 from `gh run list`. The collation found two transient network errors on the first fetch for this repository; the second fetch succeeded.
- **Repository's own test commands:** `package.json` scripts, listed in section 7. Not run for this record.

## 2. Dated table of test and check runs

Layers: unit, integration, e2e, browser/UI, API, security, performance, independent audit, live smoke check. The registry records no unit, e2e, security or performance run for this repository in window beyond the rows below.

| Date | Layer | What | Count or result | Commit | Source |
|---|---|---|---|---|---|
| 2026-12-05 | live smoke check (after deploy) | version 0.4.6; `/` returns 200; `/pay/<48>` payee page returns 200; `/pay/quote` without the page origin refused (CSRF 403, by design) | PASS. 4 checks | cdb136b | registry row 30 (`NOW.md` 10:40, not opened here) |
| 2026-12-12 | integration (CI `tests`, run 49005913397) | `bun test --isolate tests` (latest success in window) | success. Test-case counts not recorded | d064d1b2c6187c8cf61b7f28a54fc603208e5937 | https://github.com/FChecklist/corporate-console/actions/runs/49005913397 (repository run data) |
| 2026-12-12 | CI and live checks | CI `bun test --isolate` success; live version 0.4.17; `/terms` and `/privacy` 302 to home; `/`, `/games/` and `/signin` return 200 | PASS. 4 checks | d8abc5f | registry row 75 (`shared notes (console audits)`, not opened here) |
| 2026-12-12 | CI evidence (P05 Games step 76) | not counted for this repository | NOT COUNTED. Registry row 86 states the console commit 740fec1 has no separate typecheck or build job in its CI | 740fec1 | registry row 86 (`projects/P05/GROUP_C_EVIDENCE.md`, not opened here) |

Notes on this table:

- Registry row 86 is the Games-step evidence. It counts Home, Lucky Draw, Bingo and Housie, and states that the console is not counted.
- The 12 Dec 2026 SHA d8abc5f (row 75) and the latest `tests` run SHA d064d1b2c (run 49005913397) are different commits. Both are recorded as the source gives them.

## 3. CI runs per workflow in window

Source: repository run data collated 17 Dec 2026. Counts are GitHub Actions runs, not test cases.

| Workflow | In window | Success | Failure | Cancelled or skipped | Oldest to newest (UTC) |
|---|---|---|---|---|---|
| report-tick | 145 | 0 | 145 | 0 | 2026-10-31 to 2026-12-17 |
| tests | 57 | 48 | 9 | 0 | 2026-11-27 to 2026-12-12 |
| **Total** | **202** | **48** | **154** | **0** | |

The master note section 6 gives the same figures (`report-tick` 145 of 145 failed; `tests` 48 of 57 passed).

## 4. Latest run per workflow

| Workflow | Date (UTC) | Commit | Branch | Result | Run URL |
|---|---|---|---|---|---|
| report-tick | 2026-12-17 15:29 | b62f5a25b2289ed3f7be70f52cfcd6c246d64a18 | claude/master-console-complete-882589 | failure (step "tick :: Call the console") | https://github.com/FChecklist/corporate-console/actions/runs/50088935598 |
| tests | 2026-12-12 17:47 | d064d1b2c6187c8cf61b7f28a54fc603208e5937 | fix/console-release-holds-2026-12-11 | success | https://github.com/FChecklist/corporate-console/actions/runs/49005913397 |

The default branch head is b62f5a25b (merge of PR 31, 12 Dec 2026 20:48 IST). It is the same commit as the latest failing `report-tick` run.

## 5. Known failures and flaky results

**Owner-named failures (master note section 15):** none name this repository.

**Recurring red runs in window (not named by the owner):**

- `report-tick`: 145 of 145 runs in window failed. The latest run (17 Dec 2026 15:29 UTC, commit b62f5a25b) failed at the step "Call the console". The cause is `unverified`: the sources read do not say whether the console site, the call, or the workflow itself is at fault. The master note lists this under recurring red workflows.
- `tests`: 9 of 57 runs failed in window. The latest run is a success. The sources read do not give the cause of the 9 failures.

**Flaky results recorded in the registry:** none for this repository.

## 6. Gaps and open owner steps

**Never tested or not recorded in the registry:**

- Unit-level test counts for each test file: not recorded. Only the run status and the 4-check live rows above are recorded.
- End-to-end and browser/UI runs: none recorded in window.
- Security: no SAST, DAST or penetration test is recorded for any product (master note section 20).
- Performance: none recorded for this repository.
- Real-money payment tests: the only live payment test in window (Rs 1, 5 Dec 2026) is recorded under Moneypenny and IT Services (registry row 29), not this repository. M1 (commercial line) is open in master note section 19. The note does not map M1 to a repository, so whether it covers the console is `unverified`.

**Owner items still open (master note sections 19 and 20):**

- None is named for this repository in section 19.
- The `report-tick` red runs need a cause before the console can be counted as passing on that job (see section 5).

## 7. How to run each suite

These are the scripts in `package.json`. They are listed here only and were not run for this record. The root listing has no `bun.lock`, and the install step is not written in `package.json`.

| Purpose | Command (from repository root) |
|---|---|
| Unit and integration tests | `bun test --isolate tests` (script `test`) |
| Falsification run (breaks copies to check the tests catch it) | `node tools/falsify-run.mjs` (script `falsify`) |

The README lists `tools/` as the shared test tools (falsification runner, one-heavy-job wrapper, viewport kit). The README does not give other test commands.

## 8. Master note

Full collation for all products, including this repository: https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md
