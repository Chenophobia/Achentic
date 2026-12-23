All checks complete. Nothing I started is still running (only synchronous `node --test` and `sh scripts/gates.sh`). Here is the verdict.

## Independent verification — ACH-41

### What I ran
- `sh scripts/gates.sh` → **green**, 412 tests pass / 0 fail, no-comments gate clean.
- `node --test orchestrator/test/alerts.test.mjs` → **40 pass / 0 fail**, including every new done-check test.
- Read `.verify-evidence/orchestrator-check.txt` (the orchestrator's out-of-sandbox `drive.mjs all`) → **43 flows passed, exit 0**. Headless Chrome cannot start in the sandbox, so I relied on this for the browser-driven project check; it confirms no regression to mission control (unrelated to this change).
- Read the full diff (`git diff master...HEAD`), the design note and the build report, and the surrounding `alerts.mjs` functions (`checkMerged`, `createVersions`, `seedVersions`).

### What I found
The "running app" for this ticket is the version watcher itself; its done-checks are exercised through the watcher's tests, which I ran and read. All five map cleanly to passing tests whose assertions match the ticket:

1. `listReleases` now calls `gh api repos/{owner}/{repo}/releases?per_page=100` (maps `tag_name`/`target_commitish`); the stand-in refuses a `release list` field outside gh 2.95's allowed set and the test proves versions are still made and the old call is never issued.
2. `ticketIds` short-circuits on `agent/<ID>` branches, else collects ids from `VERDICT_FILE` matches in `pull.files` (now requested), sorted by `ticketNumber`. Tests prove a title-only PR carries nothing, a multi-verdict PR carries all, and a publish-branch PR titled "ACH-10 to ACH-12" carries exactly the three verdict files.
3. Ticket text is read from GitHub at the merge commit via new `ghFileAt`; `versionTicketInfo` lets the error propagate and `createVersions` `break`s the mergedAt-ascending loop, so a failed read blocks that pass and no later PR jumps ahead — the test with `oid1` failing and `oid2` available proves neither gets a number. `mergedTicketInfo` catches and falls back to the title (no number to protect).
4. `multiSentences` packs whole sentences to 1000 chars / 10 lines then `and N more`; `wideField` takes the 1000 limit. The 12×200-char test lands 4 whole sentences + "and 8 more" under 1000.
5. `compareCommits` uses `--jq .status`; the test asserts every recorded `/compare/` call carries `--jq .status`.

**Subtract/lean:** the title-regex half of `ticketIds` is deleted (the bug itself); `VERDICT_FILE` is now defined once in `gh.mjs` and imported by `alerts.mjs`, `publish.mjs`, `review.mjs` (two duplicate definitions removed); the local-git `ticketTextAt` path is replaced outright, not layered. No near-duplicate added, no dead code — `quietGit` is still used for remote-url lookups, and no production caller of `gh release list` remains.

**Notes match code:** every claim in the design note and build report checks out against the diff, including the exact `gh` argument arrays.

**Typing/comments:** JS (`.mjs`); the diff adds no `any`, non-null assertion, unsound cast or ts-ignore, and no code comments (the only `as` are import aliases).

**Docs:** no `scripts/docs-standard.json`, so no separate doc-writer pass. The author's own `orchestrator/README.md` edit matches the new behavior (GitHub-sourced ticket text, verdict-file Merged rule, 1000-char ticket-sentence field).

### What I could not check
- No real-GitHub run (sandbox reaches only localhost/npm); I relied on the stricter fake and the ticket's "Known" section, as the report states. Real `pr list --json files` shape beyond `path` and releases pagination past 100 are untested against real GitHub.
- I did not re-run the tests against pre-fix code (read-only; no edits), so "each fails without the change" rests on reading the tie between each test and its fix, not a rerun.
- One minor, non-blocking observation (not reproduced by a run, so not a finding): `multiSentences`' budget counts only sentence lengths, not the trailing `and N more` line, so in a near-1000 edge the summary line alone could be clipped by the 1000-char field cap. The done-check's core guarantee — sentences never cut mid-word — holds, and 1000 < Discord's 1024 field limit, so no API violation.

CHECK done-check 1: PASS - the strict-stand-in test shows the watcher reads releases via `gh api .../releases?per_page=100` and never issues the refused `release list` call.
CHECK done-check 2: PASS - title-only, multi-verdict, and publish-branch tests confirm tickets are carried only by `agent/<ID>` branch or verdict files.
CHECK done-check 3: PASS - tests show ticket text read from GitHub at the merge commit and a failed read blocking the pass without a later PR jumping ahead.
CHECK done-check 4: PASS - the 12×200-char test yields four whole sentences plus "and 8 more" within the 1000-char budget, no mid-sentence cut.
CHECK done-check 5: PASS - the compare test asserts every `/compare/` call carries `--jq .status`.
CHECK typing: PASS - JS change adds no any, non-null assertion, unsound cast or ts-ignore.
CHECK comments: PASS - the diff adds no comment to any .mjs file.
CHECK subtract: PASS - removed the title-regex guess, collapsed two duplicate VERDICT_FILE regexes to one import, and replaced the local-git text path outright.
CHECK lean: PASS - no near-duplicate added and no dead code left; quietGit and the single VERDICT_FILE are all still used.
CHECK notes: PASS - the design note and build report accurately describe the code, down to the gh argument arrays.
CHECK docs: N/A - the repository has no scripts/docs-standard.json, so no separate documentation pass applies.

VERDICT: PASS
