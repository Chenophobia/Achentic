# ACH-104 report

## What changed and why
- `move-pages` refuses while `CLAUDE.md` holds more than `@AGENTS.md`, before any writer runs (`orchestrator/lib/move.mjs`).
- The tests and README files no longer need the pages under `docs/`. No page was moved or deleted.
- The READMEs and setup guide carry over what a person needs: the weekly limit and `ANTHROPIC_API_KEY`, the Pocock commands, and how to declare a check.

## Removed or simplified
- `guides.test.mjs` no longer cuts the old log at its first dated entry. It leaves the whole file out.
- `look.test.mjs` no longer reads `docs/08-phases.md`. The guide rows and log pointers into `docs/` left the READMEs.

## Proof
- `guides`, `look`, `private-names` and `own-pages` tests on the final tree: 19 pass, 0 fail.
- `pages.test.mjs`: 33 pass (run by the helper; it also passes inside `own-pages`).
- `sh scripts/gates.sh quick`: `gate: no comments` / `gates: quick ok`.
- Against the old code, the new tests for lines 1 to 4 each fail.

## Gate failures
- None. The shell tool refused two compound commands before they ran; the same work was done with file edits and a script.

## Not verified
- All tests were not run; GitHub runs them once.
- `move-pages` was not run on Achentic's real pages or notes folder, and no real documentation writer was used.
- The README wording was not tried by a person setting up a Mac.

## For the owner, before the move
- `move-pages` will now refuse Achentic itself: its `CLAUDE.md` holds the standing rules. They have to move to `AGENTS.md` first. The page standard limits `AGENTS.md` to 200 lines, so they need shortening or sharing with `orchestrator/rules.md`.
- The same pull request should drop the links to `docs/00`, `docs/02` and `docs/05` in `CLAUDE.md` and `AGENTS.md`. The guide test ignores `CLAUDE.md` links into `docs/` only.
- `CLAUDE.md` still asks builds to record in `docs/05-unverified.md`. This build did not, as line 3 asks.
- The new test file runs under the gate topic `tickets` and takes about 4 minutes, as it runs `pages.test.mjs` again.

## Checklist
1. `orchestrator/test/own-pages.test.mjs` runs the three test files on a copy without `docs/` (except `docs/ADR.md`). README checks are unchanged in strength.
2. Links into `docs/` removed from the READMEs; a test in `guides.test.mjs` holds it. Person-facing text is in `README.md`, `setup/SETUP.md` and `orchestrator/README.md`.
3. The two pointers to the log are gone from `README.md` and `mission-control/README.md`; a test in `guides.test.mjs` holds it. `docs/05-unverified.md` is untouched.
4. Refusal in `movePages`, for preview and `--yes`; test in `pages.test.mjs`. The old older-app fixture lost its `CLAUDE.md` rules so that it still moves.

## Beyond the checklist
Nothing.
