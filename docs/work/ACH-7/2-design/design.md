# ACH-7: design

## Found
Nothing pushes today. `review.mjs` already finds a PR by `gh api .../pulls?head={owner}:${config.base}`,
which only worked for Achentic because its own base happened to share the published branch's name
(the real bug the ticket's "Known" section names). `decisions.mjs` has the merge/retry/reject pattern
and `state.mjs` persists `tickets`/`days`; `orchestrator.mjs` already remembers `base`/`gates` in
`orchestrator.json` the same way a new `ACHENTIC_PUBLISH` setting should be remembered. `pipeline.mjs`
exports `queue`/`held`, which is exactly "a ticket a next run could start".
`.github/workflows/auto-merge.yml` only squash-merges, so the sync problem (steps 10-16) only ever
needs to handle a squash, not an arbitrary merge commit.

## Shapes considered
- Push and PR management via `gh api` only, matching `review.mjs`'s existing style. Rejected: REST has
  no "mark ready for review" field; that needs the GraphQL mutation `gh pr ready` already wraps.
- Detect squash-merges by comparing tree hashes between the default branch and what was pushed.
  Rejected: breaks as soon as something else also lands on the default branch (ticket's case in point 12).
- Track the exact commit last pushed to the published branch in state, then on the next sync
  `git rebase --onto origin/<default> <that-commit> <base>`. Covers 11/12 (nothing to replay, so it is
  a plain fast-forward) and 13 (anything committed to base after that point rides along) with one
  operation, so no separate code path is needed for each. Chosen.

## Chosen
A new `orchestrator/lib/publish.mjs`: `syncBase` (start of a run) and `publish` (end of a run), both
no-ops when `config.publish` is unset and each taking `state.lock()` itself so they never run next to a
build. `syncBase` asks `gh pr list --head <publish> --state all` for the one PR on that branch; if it
is `MERGED` it rebases local commits made since the last recorded push onto the fetched default branch
and deletes the remote branch, otherwise it merges the default branch into base and aborts cleanly on
conflict. `publish` pushes (no force) only when base and the default branch differ, then creates or
edits the PR's tracked block (`<!-- achentic:tickets -->`) and calls `gh pr ready` once `queue()` is
empty. `review.mjs`'s PR lookup moves from `config.base` to `config.publish ?? config.base`. The
setting itself follows `base`/`gates`: read from env, fall back to what's remembered, written back to
`orchestrator.json`, `off` remembered as off.

## Files
`orchestrator/lib/publish.mjs` (new), `orchestrator/lib/state.mjs` (persist the last published sha),
`orchestrator/lib/review.mjs` (PR lookup), `orchestrator.mjs` (the setting, call both functions),
`orchestrator/test/fake-gh.mjs` (add `pr list/create/edit/ready` and `repo view` alongside the
existing `api` path), `orchestrator/test/publish.test.mjs` (new), `orchestrator/README.md`,
`setup/SETUP.md`.

## Removed or simplified
`setup/SETUP.md`'s five hand commands for publishing Achentic's own tickets go; the paragraph says
what now happens by itself and what still needs a person. Nothing in the code is deleted: there is no
publish path today to subtract from, so this is net new, kept to two functions and one new module
rather than spreading push/PR logic across `pipeline.mjs`.

## Risks
The rebase-onto-fallback with no recorded sha (state lost, or a human published once by hand) resets
base straight to the default branch's tip, which can only lose a ticket merged locally in that narrow
window; not one of the ticket's numbered scenarios. `gh pr list --json` field names are typed from
memory, not run against real GitHub.
