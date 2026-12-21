I have everything I need. The repo is clean, I started no servers, and no test processes remain. Here is my verdict.

---

# ACH-21 independent verdict — shipping each ticket through its own pull request

## What I ran
- `sh scripts/gates.sh` → **green**, 272 tests pass, 0 fail, `gates: ok`.
- `node --test orchestrator/test/ship.test.mjs` → **15/15 pass** (the ticket scopes every done-check to the `gh` stand-in and local repos, so this test run *is* the running-app check for this ticket).
- Read the orchestrator's out-of-sandbox run in `.verify-evidence/orchestrator-check.txt` → `node tools/verify/drive.mjs all` → `drive: 33 flow(s) passed`, exit 0.
- Read the full diff (`master...HEAD`), the design note, the build report, and the README/SETUP changes. Confirmed `git status` clean on `agent/ACH-21` after my runs; I edited nothing.

## What I found
- The design and build report match the code. `lib/ship.mjs` owns the per-ticket PR lifecycle; `decisions.mjs#shipOrMerge` dispatches on `config.merge`; `runOnce` calls `syncMerging` first and returns `"stopped"` on a levelling conflict; `runAll` waits 30s (5 min after a `gh` failure) while a ticket is `merging`. The orchestrator's earlier FAIL on done-check 9 (base left untouched + run stops on conflict) is fixed and has a reproducing test.
- **Subtract is real:** `doSync`'s rebase-onto-origin levelling and the `gh`/`defaultBranchOf`/`quietGit` helpers were lifted out of `publish.mjs` into the shared `lib/gh.mjs`; `publish.mjs` now imports them. `land` routes through the shared `shipOrMerge`; the `fake-gh.mjs` stand-in was extended, not duplicated.
- **No base push in `pr` mode:** `syncBase` is a no-op without `ACHENTIC_PUBLISH`, and `publish()`'s only push targets the publish branch. The sole force path is `--force-with-lease` onto `agent/<ID>` (done-check 11), proven by the from-scratch-restart test.
- No comments added to JS; no `any`/non-null/assertion escape hatches (these are plain `.mjs`).

Three non-blocking notes (none makes a done-check fail; all are cosmetic/operator-facing):
1. `land` (pipeline.mjs:310) always notifies with the headline `"<ID>: merged"` in `pr` mode because `shipTicket` returns `ok:true` even when it only shipped a PR — or when it sent the ticket back ("base moved"). The body is correct ("pull request #N opened…" / "sent back to the builder…"), but the headline reads "merged" for a ticket that is only `merging` or `resumed`. Control flow is correct; only the notification wording misleads.
2. The ACH-10 waiting file (done-check 4) records `reason: "pull request"` and lists the *merging ticket ids*, not the PR number; "which pull request it waits for" is one state hop away rather than literal.
3. `ship.mjs#checkOn` re-runs gates/check on the branch in the main checkout, a small near-duplicate of pipeline's worktree gate/check runners. The contexts differ (main checkout vs isolated tree, different env/reporting), the copy-paste gate cleared it, and ~5 lines don't earn a shared abstraction — acceptable.

## What I could not check
- No real `gh`/GitHub from the sandbox. The JSON fields `syncMerging` reads (`state`, `statusCheckRollup[].conclusion`, `mergeStateStatus`/`mergeable`, `mergedBy`, `detailsUrl` containing `/runs/<id>/`) and the behaviour of `gh pr merge --auto --squash` are exercised only against `fake-gh.mjs`. The build report flags these honestly as assumed, which is the right disclosure.
- The theoretical case where `settleMerged`'s `merge-base` returns undefined and `levelBase` would then `reset --hard` cannot arise with a normally-fetched `origin/<default>`, and I could not construct a run that triggers it — not a provable finding.

---

CHECK done-check 1: PASS - Local/default mode merges on the machine unchanged (test "without the setting…") and `ACHENTIC_MERGE` is written to `orchestrator.json` and reloaded from `last.merge`; all 272 existing tests pass.
CHECK done-check 2: PASS - Test "with the pr setting…" shows the branch pushed as `agent/<ID>`, a ready (non-draft) PR titled `<ID>: Thing`, auto-merge requested, and the machine's base unmoved.
CHECK done-check 3: PASS - Status becomes `merging`, PR number+url stored, and `status` prints `<ID>: merging in pull request #<number>` (dedicated test).
CHECK done-check 4: PASS - `runAll` keeps running while a ticket is `merging` and builds an independent ticket meanwhile (test); it waits via `waitOut` which writes the ACH-10 waiting file (names the merging ticket; see note 2).
CHECK done-check 5: PASS - Test "once GitHub merges…" shows the base levelled onto origin's default, ticket `merged` with `mergedBy`, `agent/<ID>` deleted on origin, and the dependent starting.
CHECK done-check 6: PASS - Test shows a FAILURE check sends the ticket back on the same branch and re-ships on the same PR, with `gh run view --log-failed` tailed (against the stand-in).
CHECK done-check 7: PASS - Test "needs the base merged in" shows a DIRTY PR brings the branch up to date, re-checks and re-pushes on the same PR without opening a second one.
CHECK done-check 8: PASS - Test shows a CLOSED PR blocks the ticket with "pull request #<n> was closed without merging".
CHECK done-check 9: PASS - Two tests prove a filed-while-open commit survives levelling into the next PR, and a levelling conflict leaves the base at its prior SHA, logs "left main as it was, the run stops", and returns `"stopped"`.
CHECK done-check 10: PASS - Test "a commit the base holds that GitHub lacks…" shows `logLeftover` naming the commit in one log line; the `ACHENTIC_PUBLISH` carry path reuses existing `publish()`.
CHECK done-check 11: PASS - `syncBase` no-ops without `ACHENTIC_PUBLISH` and no code pushes the base/default branch; the only force is `--force-with-lease` onto `agent/<ID>` (restart test), and merges are only ever `gh pr merge --auto --squash`.
CHECK done-check 12: PASS - Test "gh being unreachable…" leaves the ticket `merging` and sleeps exactly `[300000]` ms (5 min), not a tight loop, ending "idle, the waits are used up".
CHECK done-check 13: PASS - Test shows rejecting a `merging` ticket closes its PR (`state: CLOSED`) with a comment and deletes the pushed branch on origin.
CHECK done-check 14: PASS - Test shows `ACHENTIC_PR_REVIEW` posts the checklist on the ticket's own PR (one comment, `### <ID> Thing: PASS`) via `postOwnPulls`.
CHECK done-check 15: PASS - README gains a "Shipping each ticket through its own pull request" section and the env table row; SETUP.md documents "Allow auto-merge", required-check ruleset/branch protection, and that a failing check sends the ticket back.
CHECK typing: PASS - Changed files are plain `.mjs`; the diff adds no `any`, non-null assertion, unsound assertion, or ts-ignore/ts-expect-error.
CHECK comments: PASS - The diff adds no comments to any JavaScript.
CHECK subtract: PASS - `doSync`'s levelling and the `gh`/`defaultBranchOf`/`quietGit` helpers were removed from `publish.mjs` and shared via new `lib/gh.mjs`; `land` reuses `shipOrMerge` and the `fake-gh` stand-in was extended, not duplicated.
CHECK lean: PASS - No dead code left behind; the only near-duplicate is `ship.mjs#checkOn` vs pipeline's gate runners (~5 lines, different checkout context, copy-paste gate clean) which is justified (note 3).
CHECK notes: PASS - The design note and build report accurately describe the code, including the honest list of assumed `gh` JSON fields and the one un-tested `bringUpToDate` conflict branch.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, so no separate documentation-writer pass applies.

VERDICT: PASS+NOTES
