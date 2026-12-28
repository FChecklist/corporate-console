# The game pack (spec 100, package C3)

A small set of files that are the SAME in every game's console page. They hold no game rules. The console repo keeps the one source in `packages/game-pack/`; `node tools/vendor-pack.mjs --game <game worktree>` copies it byte for byte into `<game>/apps/web/public/pack/` with a hash list, and `--check` (and `tests/game-pack.test.ts`) fails if a game's copy differs by one byte.

| File | What it is |
|---|---|
| `runbar.js` | The live control bar of Step 9 (Game day): one sentence of status, ONE big primary button (Start / Pause / Resume), small buttons (Add 30 more minutes, End the game with a Yes/No, Message to everyone with six ready messages or one line of 160 letters, Big screen, Board page), a people line, the PAUSED banner, prizes won with a "Prize given" tick, Download results, What changed, Game log. A button exists only if the game says it can do it. |
| `confirm.js` | The one Yes / No panel used instead of the browser's confirm() box. |
| `polish.js` | `window.__ctDirty` (unsaved work), the 40 second time-out sentence, the e-mail at the top. |
| `gamelog.html`, `gamelog.js` | The printable Game log: time + one sentence + seat number only. |
| `pack.css` | Styles for the above, light and dark. |

Each game adds ONE small file, `live-game.js`, that tells the pack what the game can do (`can`, `do`, `links`), what to say (`story`, counts) and, for the log page, `window.CTLogLoad`. Changing the pack: edit it in the console repo, run its tests, then run `vendor-pack` for each game inside that game's own package (never edit the copy).

## Publish without a tick box (decision D-24, console 0.5.7)

A game switches its publish step to the box-free form by adding `publishLine: { v, text }` to `window.ZFLOW_GAME`: `v` is a version id for the sentence, `text` is the sentence. The words are the game's own approved legal text; the pack writes none.

- The pack shows the sentence above **Publish**, draws no box, and sends `consent: { v, sha256 }` (`sha256` of the sentence shown; left out only where the browser cannot hash).
- **Change the game's server first.** It must accept this form, refuse a version or hash it does not know, and store version, sha256 and its own time, with no extra personal data. Setting `publishLine` before that stops publishing.
- Without `publishLine` the game's own terms boxes are drawn as before.

## Per-game settings (pack sync, 28 December 2026)

Where games differ, the difference is kept in `packages/game-pack-games/`, and the vendor tool applies it:

- `<slug>.json`: `skip` (files that game does not take) and `replace` (pairs of shared text and that game's text: the seat noun, a title, a message). A pair that no longer finds its text stops the run.
- `<slug>/<file>`: a whole file that game has forked. Today: Tambola `zc-flow.js` and `zc-flow.css`, Bingo `zc-flow.js`. **A change to the shared `zc-flow.js` does not reach these two games; make it in the forked file too, or merge the fork back.**

The slug is the `name` in the game's `package.json`; `--as <slug>` overrides it. After editing, run `node tools/vendor-pack.mjs --game <game copy> --check` against a temporary copy of each game.
