Verification complete. No stray processes, working tree clean (I changed nothing).

## What I ran
- `sh scripts/gates.sh` → exit 0 (`gate: no comments`, `gate: tests`, `gates: ok`).
- `node --test orchestrator/test/alerts.test.mjs` → **35 pass, 0 fail**. These exercise the watcher's single pass (`runOnce`) against a throwaway git repo, the extended `fake-gh.mjs` (new `release create`/`release list`/`.../compare/` handlers) and an in-process Discord/Kuma stub — all over plain HTTP, no browser.
- Read the orchestrator's own check at `.verify-evidence/orchestrator-check.txt` → `drive: 43 flow(s) passed`, exit 0 (mission-control UI; unrelated to this change but confirms nothing else broke).
- Read the full diff of `versions.mjs`, `alerts.mjs`, `fake-gh.mjs`, the templates, `orchestrator/README.md`, `setup/SETUP.md`, both work docs.

## What I found
The code matches the design note and build report. Dedup is genuinely re-derived from GitHub each pass (`listReleases` + `compareCommits` against the latest tag), never from `seen`, so the lost-memory and stopped-watcher cases cannot double-version — the test drops `seen` mid-stream and proves it. On any GitHub failure `createVersions` **breaks** (not continues), so no later PR gets a number ahead of a stuck one (step 8). `checkMerged` skips any app with a valid `live.json`, so a live project gets the version card instead of a Merged card, at most one per merge (step 12). The `mergedTicketInfo` split into `ticketTextAt`/`ticketInfoFrom` is a real subtract-before-add: `versionTicketInfo` reuses the same text-reading/fallback logic rather than copying it.

**Typing**: these are `.mjs` files; no `any`, no `!` non-null assertions, no `as` casts, no ts-ignore. Boundary access uses optional chaining (`pull.mergeCommit?.oid`) with the `.oid` dereference guarded by a prior `.filter(pull => pull.mergeCommit?.oid)`. Sound.

**One minor note (does not block)**: `multiSentences` (new) is a near-duplicate of the pre-existing `multiLines` — both slice to 10, push `and <n> more`, and join on newline, differing only in the field mapped (`ticket.sentence || ticket.id` vs `ticket.shortName`). A shared `multiList(tickets, pick)` would remove the duplication. The design note anticipated and defended keeping them separate; it is 4 lines and the copy-paste gate passed, so it is a cleanup suggestion, not a defect.

## What I could not check
No real `docker inspect` / `git rev-parse` and no real GitHub `compare`/release — forbidden (never create real releases) and partly sandbox-blocked. `runningCommit` and the three `gh` calls are proven only through the stub `run` and `fake-gh.mjs`, which model GitHub's four `compare` statuses with `git merge-base --is-ancestor`. The "asks once a minute" cadence (step 9) is the pass interval, which I verified in code (`comparedPairs` cache keys each pair once) but did not time on a live app. These are the same limits the author recorded.

CHECK done-check 1: PASS - tests "a project without live.json versions nothing and keeps its Merged card" and "an invalid live.json is treated as missing, logged once" both pass.
CHECK done-check 2: PASS - test "a live project with no release yet gets v1.0.0 on the running commit, with no card" passes and asserts the exact release args.
CHECK done-check 3: PASS - both ticket templates gain `Version:` under `Depends on:`/`In one sentence:`, and the three meanings are stated in `orchestrator/README.md` and `template/CLAUDE.md` (diff).
CHECK done-check 4: PASS - "a merged PR bumps the version by its biggest ticket" and "versions are compared as numbers (1.10.0 > 1.9.0)" pass, oldest-first ordering by `mergedAt`.
CHECK done-check 5: PASS - "a merged PR without any ticket id makes no version" passes.
CHECK done-check 6: PASS - up-card test asserts the `v1.1.0` tag on the merge commit, title `App 1.1.0`, and the exact `--notes` line format with the compare link.
CHECK done-check 7: PASS - "the same PR never gets two versions, across a double run and a lost memory file" passes; dedup reads GitHub, never `seen`.
CHECK done-check 8: PASS - "when gh release create fails, nothing is created and a later PR gets no number ahead of it" passes; `createVersions` breaks on error.
CHECK done-check 9: PASS - up-card tests show a version counts as up only when running is identical/ahead; the `comparedPairs` cache asks each commit pair once.
CHECK done-check 10: PASS - the blue up-card test asserts color 37119, title, Type/Before/Ticket fields, the sentence field and the two-link full-width field, and length limits with 12 tickets.
CHECK done-check 11: PASS - "several versions going up together give one card for the newest" asserts title 2.0.0, Before 1.0.0, Type "Big change", ten lines then "and 2 more".
CHECK done-check 12: PASS - "in a live project a merge posts the version card path only, never a Merged card" passes.
CHECK done-check 13: PASS - "announced once / restart re-posts nothing", "lost memory file taken as announced", and "regress posts nothing" all pass.
CHECK done-check 14: PASS - "with liveWithinMinutes set, a late version posts one red card then the normal card" asserts the red `Not up yet` card fields and single-post behaviour.
CHECK done-check 15: PASS - `setup/SETUP.md` gains a "Versions" section with the launchd PATH note and both real `live.json` examples (diff).
CHECK typing: PASS - `.mjs` files; no any, no non-null assertion, no cast, no ts-ignore; boundary `.oid` access guarded by a prior filter.
CHECK comments: PASS - no comments added to any JS; the grep hits are string literals and a regex.
CHECK subtract: PASS - `mergedTicketInfo` was split into `ticketTextAt`/`ticketInfoFrom` and reused by the new `versionTicketInfo` instead of copying the text-reading logic.
CHECK lean: PASS - no dead or unneeded code (unused-export gate green); the one near-duplicate (`multiSentences` vs `multiLines`) is a 4-line minor note, not blocking.
CHECK notes: PASS - the design note and build report accurately describe the GitHub-derived dedup, the break-on-failure path, and the Merged-card replacement; code matches.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no separate documentation-writer pass applies.

VERDICT: PASS+NOTES
