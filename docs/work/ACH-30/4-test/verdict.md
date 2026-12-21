All clear — the `//` matches are inside URL strings and the `# tests` TAP summary in test data, not JS comments. No stray processes, worktree untouched.

Here is my verdict.

---

## Independent verification — ACH-30

### What I ran
- `sh scripts/gates.sh` → **green, 334/334 tests**, `gates: ok`.
- `node --test orchestrator/test/ship.test.mjs` in isolation → **21/21 pass**.
- Read `.verify-evidence/orchestrator-check.txt` (the orchestrator's out-of-sandbox run of `node tools/verify/drive.mjs all`) → **42 flows passed, exit 0**. I did not run drive.mjs myself; it opens headless Chrome, which the sandbox blocks, and the mission-control UI flows are unrelated to this orchestrator change.
- Read the diff (`master...agent/ACH-30`), the ticket, the design note, the build report, and the README/`docs/05-unverified.md` changes.

### What I found
- **Done-checks are the orchestrator exercised through `fake-gh`** — there is no browser app for an orchestrator change, and the ticket itself names the fake-gh tests as the proof. I confirmed each:
  - **#1**: two tests show the background `setTimeout` poll (`watchMerging` around the build phase only) firing while a third/other build still runs — a failed check sends back and a closed PR blocks, both while the repo is busy on a ticket branch (`safe=false`, `setTicket`-only branches), and a GitHub merge settles mid-build in worktree mode (`safe=true`). Both assert `pr view` was called ≥3 / ≥2 times, proving the poll ran, not just the round's top-level `syncMerging`. The split of `reconcile` by a `safe` flag is sound: only MERGED-settle and DIRTY touch git and gate on `safe`; CLOSED and failed-check never touch git.
  - **#2**: README states a freed ticket waits for the next round; starting it in a free slot is explicitly out of scope.
  - **#3**: the TAP-extraction test reproduces the ticket's three lines byte-for-byte and asserts the summary line is absent and the finding ≤130 lines. The old `tail(raw,60)` would have returned the trailing `ok`/summary lines and missed `not ok 40`, so the test is meaningfully failing against the old code, not only an import error.
  - **#4**: budget is `config.prWaitMs` (`ACHENTIC_PR_WAIT_MINUTES`, 60min) read from `Math.max` of waiting tickets' `updatedAt` — resets on any real change (poll calls `setTicket` only when state changes), independent of `maxPauses`. The 20×30s test and the own-budget-ends test both pass.
  - **#5**: wording comes from `openPr` ("pull request #n opened, auto-merge requested"); `land` emits it as the notice title in `pr` mode, and the test asserts the log holds it and does **not** hold "merged".
  - **#6**: README's pr-mode section rewritten accurately; `docs/05-unverified.md` has the 2026-12-21 entry with the fake-gh-only caveats.
- **Subtract/lean**: the all-or-nothing clean/on-base guard and its per-tick log line are gone; the merging-wait's `pauses` bookkeeping is replaced by reading tickets' own `updatedAt`. `pollDelay` consolidates the `ghDown ? 5min : 30s` expression that was duplicated inline in `runAll`. No near-duplicates; `relevantLines` is new and `tail` remains only as the fallback. The watcher fires even with zero merging tickets, but `syncMerging` short-circuits — a cheap no-op, not dead code.
- **Typing/comments**: pure `.mjs`, no escape hatches added; no JS comments added (the `//` hits in the diff are inside URL literals and a `# tests` TAP string in test data).
- **Notes vs code**: design note and report match the code, including the single-vs-worktree settle timing and the stop-function race with `land()`.

### What I could not check
Nothing against real GitHub — the sandbox reaches only localhost/npm. So: whether 30s margins hold against real check latency; whether a real `gh run view --log-failed` has the `<job>\t<step>\t<timestamp> <text>` shape the parser assumes (only the TAP path is tested verbatim; a non-TAP framework hits the plain fallback, untried); and the worktree-concurrency safety (`settleMerged` doing git on the main repo while worktree builds run) is reasoned-only, as the design note flags. These are inherent sandbox limits the ticket acknowledges and the author documented.

### Review checklist
CHECK done-check 1: PASS - tests show failed-check send-back, closed-PR block, and worktree merge-settle all firing via the background poll (`pr view` ≥3/≥2) while another build runs.
CHECK done-check 2: PASS - README states a freed ticket waits for the next round and that starting it in a free slot is out of scope.
CHECK done-check 3: PASS - the finding holds the exact `not ok 40`/`EADDRINUSE`/`code` lines and excludes the summary, ≤130 lines, and the old 60-line tail would have failed it.
CHECK done-check 4: PASS - `ACHENTIC_PR_WAIT_MINUTES` budget ends the run on no change and is independent of `maxPauses`; 20×30s waits do not end a run with `maxPauses: 2`.
CHECK done-check 5: PASS - the log and notice read "pull request #1 opened, auto-merge requested" and never "merged" before GitHub merges.
CHECK done-check 6: PASS - `orchestrator/README.md` describes all of it and `docs/05-unverified.md` has the 2026-12-21 entry with fake-gh caveats.
CHECK typing: PASS - `.mjs` only; no `any`, non-null assertion, unsound cast, or ts-ignore added.
CHECK comments: PASS - no comment added to any JS; the `//` in the diff are URL literals in test data.
CHECK subtract: PASS - removed the all-or-nothing clean/on-base guard and its log line and dropped the merging-wait `pauses` counter before adding the watcher and budget.
CHECK lean: PASS - `pollDelay` consolidates the duplicated delay expression; no near-duplicate and no dead code (`syncMerging` short-circuits when nothing is merging).
CHECK notes: PASS - the design note and report describe what the code does, including settle timing and the stop/land race.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no separate documentation-writer pass applies.

VERDICT: PASS+NOTES
