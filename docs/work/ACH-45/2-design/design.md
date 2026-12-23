# ACH-45 design

## Found
- Host name: 4 lines. Account home folder: 3 lines (setup guide, both ACH-35 copies). Live app address: 3 lines. Owner's name: 42 lines in ticket texts, their copies and the test log. The comments in keep-running.sh already say "the owner".
- A test fixture in mission-control names a machine after the account. The slides and PDF hold none of it.
- The orchestrator writes into a project from four places: `close()` (ticket, gate, check and docs output, verdict), the arena's notes and ADR, the merge-override verdict, and review notes (written twice, in `decisions.mjs` and `ship.mjs`). Pull request text goes through `gh()` in `gh.mjs`, the checklist comment through `bodyFor` in `review.mjs`.

## Shapes considered
1. Scrub where output is produced (`run()`): changes the logs under `~/.achentic/`, which must keep full paths.
2. Scrub each string at each call site: seven places to remember, and the next one is forgotten.
3. One small module that owns "text leaving the machine": `shareable`, `writeShared`, `appendNote`; `gh()` applies `shareable` to its arguments.

Chosen: 3. Cut order: a worktree under `<home>/worktrees/<name>`, then the checkout, then the home folder to `~`, each in both its real and symlinked spelling.

The repository test: `git grep` the tracked files for `.ts.net`, `/Users/` and `/home/`, compare each hit with one allowed list, report `file:line` only so a failure's own log repeats no name. It does not check the owner's name, which it would have to hold.

## Removed or simplified
- The second copy of "append a note to the verdict and commit" (`ship.mjs`) goes; both use `appendNote`.
- The arena's own `save` and the repeated mkdir-then-write in `close()` and the override go; all use `writeShared`.
- `close()` no longer needs `copyFileSync`.

## Files
`orchestrator/lib/{shareable,pipeline,arena,decisions,ship,gh,review}.mjs`, two tests under `orchestrator/test/`, `orchestrator/README.md`, `docs/05-unverified.md`, both ticket templates, `mission-control/README.md`, `setup/SETUP.md`, the machines test fixture, ticket texts and their `docs/work/` copies.

## Risks
- The running orchestrator is the old one while this ticket builds, so its saved output here is not cut.
- A replacement that is too wide would eat a neighbouring path (`repo` inside `repo-two`): the match ends at a name boundary.
- Notes a builder agent writes itself are not filtered; in this repository the new test catches them.
