# Parity map with Corporate Tambola (REG-S1381, 31 Dec 2026)

Corporate Housie (Tambola) is the reference game. Its feature list is mapped here. The games' own maps are in corporate-bingo/docs/PARITY_MAP.md and corporate-luckydraw/docs/PARITY_MAP.md. Go-live evidence is in docs/GO_LIVE_CHECKLIST.md in this repository.

Status words: ADOPTED, ADAPTED (say how), NOT APPLICABLE (say why), TODO, NOT CHECKED. Evidence was checked on 31 Dec 2026 from this repository, its CI and public pages only. The console's own GO_LIVE file (docs/GO_LIVE_CHECKLIST.md) holds rows A, H, I, J, K, L only; its claims are listed here and were not re-run.

| # | Tambola feature | Status | Note and evidence |
|---|---|---|---|
| 1 | Brand kit header, footer, six-item menu, games bar | TODO | The console's own GO_LIVE row I1 says the look is TODO. Brand kit not compared here. |
| 2 | Footer: Version + release date (time IST) | ADOPTED | Console claim (GO_LIVE I1: done, tests/status-matrix.test.ts, deploy ddf54f7a). Not re-run here. |
| 3 | Employee ID cleaner (NFKC, A-Z 0-9, 30 cap, old games unchanged) | ADAPTED | The console never touches a raw employee ID (pass-through only; GO_LIVE A1-A2). Cleaner lives in the games. |
| 4 | Email cleaner (case-insensitive) | ADAPTED | Console claim (GO_LIVE A3): NFKC and case handled, tests/email-case.test.ts. Inner-space removal is listed as a next release. Not re-run here. |
| 5 | Email ID list criterion (Employee ID or Email ID, list decides) | NOT APPLICABLE | The criterion is chosen inside each game (GO_LIVE A7). |
| 6 | Same person after cleaning flagged in list check | NOT APPLICABLE | The console has no list check (GO_LIVE A4). |
| 7 | Game log kept 365 days, personal data erased within 24 h | ADAPTED | Console claim (GO_LIVE J2): daily purge of codes, sessions and counters; e-mail record removed after 365 unused days. Consent and privacy audit is TODO. |
| 8 | 5 organizer steps + Game dashboard | NOT CHECKED | The console's create and game screens were not compared with this step flow in this check. |
| 9 | Game ID always shown; status pills with plain banners | NOT CHECKED | Not checked in this repo. |
| 10 | Host and Co-host sign-in, roles, limits | NOT CHECKED | Host and Co-host roles on the console were not checked in this repo. |
| 11 | Family Passes | NOT APPLICABLE | Family Passes are a game feature. |
| 12 | Open join (Name, Mobile, Email) | NOT APPLICABLE | Open join is in each game; the console has no player join. |
| 13 | Approvals by role | NOT APPLICABLE | Approvals are in each game. |
| 14 | Check-in 'I am here' | NOT APPLICABLE | Check-in is a player step in each game. |
| 15 | Links: common / personal / family / Co-host / Host | NOT CHECKED | Links on the console not checked here. |
| 16 | Payment lifecycle (Pay now / copy link, pending, paid) | TODO | Billing per game is TODO (GO_LIVE J1, L4). |
| 17 | Rehearsals | NOT APPLICABLE | Rehearsals are a game feature. |
| 18 | Claims, claim pause, heartbeat and claim signal | NOT APPLICABLE | Claims are a game feature. |
| 19 | Prizes: tags, 1-5 wins, gift, worth | NOT APPLICABLE | Prizes are a game feature. |
| 20 | Full House 1st-5th, Super Bumper, A/B ticket | NOT APPLICABLE | Tambola-specific rule; each game owns its prize rules. |
| 21 | 24 h erase | ADAPTED | Same as row 7 (console claim, partial). |
| 22 | Thank-you and Game completed pages (Share + WhatsApp) | NOT APPLICABLE | Thank-you pages are game pages. |
| 23 | Rules row only inside the game | NOT APPLICABLE | Rules row is inside each game. |
| 24 | Retro / Modern minimal player look | TODO | Retro and Modern look: GO_LIVE I1 says TODO. |
| 25 | Previous-screens link | NOT APPLICABLE | The previous-screens link belongs to the game screens. |
| 26 | Consent version safe | TODO | Consent text audit is TODO (GO_LIVE J2). |
