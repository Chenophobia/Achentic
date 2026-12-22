# ACH-41 design

## Found
The version watcher is `orchestrator/lib/alerts.mjs` + `orchestrator/lib/versions.mjs` + `orchestrator/lib/gh.mjs`, tested by `orchestrator/test/alerts.test.mjs` against the stand-in `orchestrator/test/fake-gh.mjs`. Five bugs, matching the done-check:
1. `listReleases` calls `gh release list --json tagName,targetCommitish`; real gh 2.95 rejects `targetCommitish` for that command.
2. `ticketIds(pull)` trusts a branch match OR a title regex scan — a PR that only names a ticket in its title carries it with no verdict check. `gh pr list` isn't even asked for `files`.
3. `ticketTextAt` reads the ticket with local `git show <oid>:path`; when the app's clone hasn't fetched the merge commit this silently returns `undefined`, and the caller falls back to guessing `fix` from the PR title.
4. `multiSentences` caps at 10 lines but has no character budget; `wideField`'s 300-char `clip` then cuts whatever full block mid-word.
5. `compareCommits` fetches the whole `/compare/A...B` payload (>1MB) and picks `.status` in JS instead of asking GitHub to filter it.

`orchestrator/lib/publish.mjs` already has the right shape for item 2 (`carriedTickets`, branch-independent, verdict-file based) but reads files from local git diff, not GitHub, and isn't reused by the watcher. The same `VERDICT_FILE` regex is duplicated a third time in `review.mjs`.

## Shapes considered
For item 2/3, considered keeping `ticketIds`/`ticketTextAt` local-git-based and only patching the regressions ad hoc. Rejected: the ticket is explicit that GitHub, not the local clone, must be the source of truth, since the clone can lag the merge.
For the GitHub ticket-text read, considered a ticket-specific helper in `versions.mjs`. Chose a generic `ghFileAt(config, path, ref)` in `gh.mjs` (raw contents API, one line) and kept the `tickets/ready/<id>.md` path and PR/branch logic in `alerts.mjs`, matching how `gh.mjs` already hosts the generic `gh()`/`quietGit()` primitives used by every other module.

## Chosen
- `listReleases`/`compareCommits` (`versions.mjs`): switch to `gh api repos/{owner}/{repo}/releases?per_page=100` (mapping `tag_name`/`target_commitish`) and add `--jq .status` to the compare call, returning the plain string instead of parsing JSON.
- `ticketIds` (`alerts.mjs`): branch `agent/<ID>` short-circuits to that one id; otherwise collect ids from `VERDICT_FILE` matches in `pull.files` (now requested via `--json ...,files`), sorted by `ticketNumber`, exactly mirroring `publish.mjs`'s `carriedTickets`.
- `ticketTextAt` (`alerts.mjs`): now `async`, calls the new `ghFileAt`. `mergedTicketInfo` catches a failed read and falls back to the PR-title guess (the Merged card has no "number" to protect). `versionTicketInfo` lets the error propagate; `createVersions` logs and `break`s the carried-PR loop on it, the same ordering guarantee already used for a failed `compareCommits`/`createRelease`.
- `multiSentences`/`wideField`: `multiSentences` now packs whole sentences until 1000 chars or 10 lines, then `and N more`; `wideField` takes an optional limit (default unchanged) so this one field can use 1000 instead of 300.

## Files touched
`orchestrator/lib/gh.mjs`, `orchestrator/lib/versions.mjs`, `orchestrator/lib/alerts.mjs`, `orchestrator/lib/publish.mjs`, `orchestrator/lib/review.mjs` (import, not redefine, `VERDICT_FILE`), `orchestrator/test/fake-gh.mjs`, `orchestrator/test/alerts.test.mjs`.

## Removed or simplified
Deleted the title-regex half of `ticketIds` (the bug itself) and the two duplicate `VERDICT_FILE` regexes in `publish.mjs`/`review.mjs`, now imported once from `gh.mjs`. No local-git ticket-text path is kept as a "fallback" — it is replaced outright, not layered on top of.

## Risks
- The fake gh's `/contents/` endpoint falls back to `git show` in the test repo when no explicit override is set, to avoid rewriting every existing version test; only the two new "GitHub vs. checkout" tests use an explicit override. This is a test-double shortcut, not a production behavior.
- Real gh's exact JSON field name for `pr list --json files` entries, and the releases API's pagination beyond 100, are not exercised against the real GitHub (sandboxed, no network beyond localhost/npm).
