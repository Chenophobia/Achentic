# ACH-84 build report

## Changed
- A new project has README.md, AGENTS.md and a one-line CLAUDE.md; shared rules are in `orchestrator/rules.md`, given to every agent.
- AGENTS.md is protected. The page check has a `--notes` mode and the limits of the ticket.
- Notes are written as a draft by the writer `master` already runs after the judge, and count at the merge.
- Every agent is given the map and the reading list; only the writer can write notes, and only its draft.
- `move-records` takes merged work files along; the new `move-pages` moves a project to the new pages.

## After the fourth verdict
- `master` merged (ACH-79). Its writer and second look replace mine, and with them the marker refs.
- One rule for every way out; the table is in the design note, with a test for each exit.
- `retry --keep --note` reaches the builder; a usage limit during a clash rewrite now pauses.
- A judge that changes the repository at a look no longer blocks: as on `master`, the pages are dropped and the code merges.

## Removed or simplified
- `writePages`, `judgePages`, the judge prompt variant, the draft rebase and restore.
- Template: CHANGELOG.md, four pages under docs/, and the copied rules in CLAUDE.md.

## Proof
- `sh scripts/gates.sh quick`: `gates: quick ok`.
- `pages.test.mjs`: 28 pass. Docs, page check, billed models, notes, agents, judge, stop, limits, guides and private names: 189 pass.
- Not all tests were run, as the ticket now says; GitHub runs them before the merge.

## Not verified, and for the owner
- No real agent ran: what the writer writes and the judge says is shown with the fake only.
- The refused write to the notes folder is shown by a fake that applies the settings.
- Achentic's notes are not written. Run `move-records`, then `move-pages`, after the release.
- Before that: `guides.test.mjs` and `look.test.mjs` read pages under docs/, and `CLAUDE.md` names some. They need their own ticket and pull request.
- A pause by the owner between the writing and the merge keeps both texts of a clash instead of writing again.
- A breaking ticket built while the notes folder is away merges without notes.
