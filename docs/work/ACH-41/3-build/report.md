# ACH-41 report

## What changed and why
Fixed the five bugs the ticket found in the version watcher (`orchestrator/lib/alerts.mjs`, `versions.mjs`, `gh.mjs`):
1. `listReleases` now reads `gh api repos/{owner}/{repo}/releases?per_page=100` instead of `gh release list --json tagName,targetCommitish`, which real gh 2.95 refuses.
2. `ticketIds(pull)` now carries a ticket only when the branch is `agent/<ID>` or a `docs/work/<ID>/4-test/verdict.md` is among the PR's `files` (now requested via `--json ...,files`); the old title-regex guess is gone.
3. Ticket text for both the Merged and New version cards is read from GitHub at the merge commit (`gh api .../contents/... -H "Accept: ...raw"`, new `ghFileAt` in `gh.mjs`), never local `git show`. A failed read aborts that pull request and every later one in the same pass (`createVersions` logs and `break`s, same guarantee as a failed `compareCommits`/`createRelease`); the Merged card, which has no number to protect, falls back to the PR-title guess instead.
4. `multiSentences` now packs whole sentences up to 1000 characters and 10 lines, then `and N more`, instead of a blunt 300-char mid-word `clip`; `wideField` takes an optional limit so only this one field uses 1000.
5. `compareCommits` now asks `gh api .../compare/A...B --jq .status`, so GitHub filters the response instead of the watcher parsing a multi-megabyte payload.

## Removed or simplified
Deleted the title-regex half of `ticketIds` (the bug). Deduplicated the `VERDICT_FILE` regex, which was defined separately in `publish.mjs` and `review.mjs`; both now import it from `gh.mjs`, where `alerts.mjs` also gets it from.

## How I proved it
`orchestrator/test/fake-gh.mjs` now: rejects a `release list --json` field outside gh 2.95's allowed set (exit 1); serves `/releases` and `/contents/<path>?ref=<ref>` (the latter falls back to `git show` in the test repo unless a test sets an explicit override, so the new "checkout lacks it" tests can prove the production code never touches local git for this); honours `--jq .status` on compare; records each call's full `args` for assertions.

18 new/changed tests in `orchestrator/test/alerts.test.mjs` cover every done-check item, each written to fail against the pre-fix code:
- the fake's strictness plus a normal version-creation run through the new `gh api .../releases` path (item 1)
- a PR naming a ticket only in its title/branch (no verdict) now carries and posts nothing, a multi-ticket PR now carries via verdict files, and a publish-branch PR with three verdicts whose title names only the first and last carries exactly those three (item 2)
- ticket text read from GitHub when the commit's tree has no ticket file, and a failing read blocking that pass without letting a later PR jump the queue (item 3)
- 12 tickets of 200 characters land as 4 whole sentences + "and 8 more" under 1000 characters (item 4)
- every recorded `/compare/` call's args include `--jq .status` (item 5)

`sh scripts/gates.sh` — green, 412 tests pass (0 fail), no-comments gate clean.

The exact `gh` calls the watcher makes for versions (args arrays, confirmed via the fake's call log):
- `["api", "repos/{owner}/{repo}/releases?per_page=100"]`
- `["release", "create", "<tag>", "--target", "<commit>", "--title", "<title>", "--notes", "<notes>"]`
- `["api", "repos/{owner}/{repo}/compare/<base>...<head>", "--jq", ".status"]`
- `["pr", "list", "--state", "merged", "--base", "<branch>", "--json", "number,title,headRefName,mergedAt,mergeCommit,files", "--limit", "30"]`
- `["api", "repos/{owner}/{repo}/contents/tickets/ready/<id>.md?ref=<oid>", "-H", "Accept: application/vnd.github.raw"]`

## Could not verify
The sandbox reaches only localhost and the npm registry, so none of the above ran against this repository's real GitHub; only against the stricter fake. The ticket's "Known" section already reports the real `gh` 2.95 behavior I built against (`release list` with `targetCommitish` fails; `gh api repos/.../releases` and the contents API both work). Real gh's paginate behavior past 100 releases, and the exact shape of `pr list --json files` entries beyond `path`, are likewise untested against real GitHub.
