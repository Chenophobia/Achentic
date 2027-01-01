# ACH-84 build report

## Changed
- A new project has README.md, AGENTS.md and a one-line CLAUDE.md; shared rules are in `orchestrator/rules.md`, given to every agent.
- AGENTS.md is protected. The page check has a `--notes` mode and the limits of the ticket.
- With a `notes` section in the standard, the writer runs after the judge, into a draft saved at the merge; the judge looks at the pages.
- Every agent is given the map and the reading list; only the writer can write notes, and only its draft.
- New command `move-pages`. Old-shape projects work as before.

## Removed or simplified
- Template: CHANGELOG.md, four pages under docs/, and the copied rules in CLAUDE.md.

## Proof
- `sh scripts/gates.sh`: exit 0, 1008 tests pass, `gates: ok`.
- New tests in `orchestrator/test/pages.test.mjs` cover lines 1 to 9, 12, 13 and 14.
- Copy of Achentic: `move-records`, then `move-pages` preview and `--yes`, with a fake writer.
- A second agent reviewed the diff; its findings on code were fixed and the gates run again.

## After the first verdict
- The first judge is now told the pages come later and gives `CHECK docs: N/A`.
- The notes check refuses empty parts, every missing or unmarked path under Files, and a map that misses a note; `sh check` runs in the project.
- A test lets a builder try to write in the notes folder; without `denyWrite` it fails. The fake Claude applies the settings, not the OS.
- A rewrite after a clash had dropped the ticket's other drafted notes; it keeps them now.
- `rules.md` no longer contradicts the writer; three repeats merged; four guide pages corrected.
- `treeFor` now adds to `config.writable` instead of replacing it.

## After the second verdict
- The judge's look at the pages is voided when the judge changes the repository, as its first look is.
- Each note for the foreman gets its own file; a failed rewrite says that both texts were merged.
- The notes check refuses a page outside the known places.
- A writer or page-look run that fails no longer holds back judged code; a usage limit still pauses.
- Guide pages show the new order. The new tests no longer run `npm ci`.

## After the third verdict
- Pages the judge has not accepted are thrown away before a ticket goes on after a pause or stop.
- A notes folder that leaves during a rewrite pauses the ticket instead of merging.
- `move-records` takes merged work files along itself; the example app moves as it ships.
- `move-pages` removes all of `docs/`, and names each file that is not a page.

## Failures and fixes
- One Biome import order in the template page check. Fixed.
- The example app failed the check while old docs/ were still there. They now go before the check.

## Not verified, and for the owner
- No real agent ran (no network to the API here): lines 1, 7, 11, 14 and 16 are shown with the fake only.
- Line 8: the refused write is shown as settings handed to Claude, not by a real refusal.
- Line 16: Achentic's notes are not written. Run `move-records`, then `move-pages`, after the release.
- Before running that on Achentic: `guides.test.mjs` reads `docs/05-unverified.md`, `look.test.mjs` reads `docs/08-phases.md`, and `CLAUDE.md` names pages under docs/. They need their own ticket and pull request.
- Achentic's CLAUDE.md still needs its pull request to point to AGENTS.md.
- With pull-request merging, two tickets still merging at once keep both texts without a rewrite.
- A note for the foreman lies in the project's inbox and files no ticket; nothing shows it yet.
- Sessions started by hand in a new project see AGENTS.md, not `orchestrator/rules.md`.
