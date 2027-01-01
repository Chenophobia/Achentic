# ACH-84 build report

## Changed
- A new project has README.md, AGENTS.md and a one-line CLAUDE.md; shared rules are in `orchestrator/rules.md`, given to every agent.
- AGENTS.md is protected. The page check has a `--notes` mode and the limits of the ticket.
- Notes are drafted by the writer that runs after the judge, and count at the merge.
- Every agent is given the map and the reading list; only the writer can write notes, and only its draft.
- `move-records` takes merged work files along; the new `move-pages` moves a project to the new pages.

## After the fifth verdict
- A second verdict no longer drops accepted notes. Only starting a ticket over does.
- The clash check is made when the note is saved, so open pull requests are covered.
- A breaking ticket built while the folder is away gets its notes written when it is back.

## After the sixth verdict
- `master` merged again (ticket log, cancel, disk clean-up).
- A record leaves the queue only once it is saved; a second clash keeps it and its draft.
- A clash on notes written late crashed the delivery; fixed.
- The reading list takes a path from any list line; a note of 60 lines passes.
- One writer loop for all three uses; `--affected` runs only for old-shape projects.
- Proof: failing tests committed first; quick gates ok; 427 orchestrator and 339 sensor, intake and mission control tests pass, and `pages` and `docs` 50.

## Removed or simplified
- The rewrite before the pull request and its branch in `settle`.
- Template: CHANGELOG.md, four pages under docs/, and the copied rules in CLAUDE.md.

## Proof
- `sh scripts/gates.sh quick`: `gates: quick ok`.
- 225 tests (pages, notes, docs, release, private names, stop, limits, billed models) and 165 (orchestrator, parallel, decisions, check request, tidy, kept, ship): all pass.
- Not all tests were run, as the ticket says; GitHub runs them before the merge.

## Not verified, and for the owner
- No real agent ran. The writer that runs after a merge was run with the fake only, and no judge looks at what it writes.
- The two-pull-request case is shown by changing the live note before the save, not with two real pull requests.
- The refused write to the notes folder is shown by a fake that applies the settings.
- Achentic's notes are not written. Run `move-records`, then `move-pages`, after the release.
- Before that: `guides.test.mjs` and `look.test.mjs` read pages under docs/, and `CLAUDE.md` names some. They need their own ticket and pull request.
