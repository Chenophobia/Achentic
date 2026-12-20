## ACH-13 independent verdict

### What I ran
- `sh scripts/gates.sh` → **green**, 225 tests pass, 0 fail, exit 0. This run includes the two new HTTP-server tests that drive the real `/api/overview` and assert the stopped state, ready count, default start command, and `ACHENTIC_MC_RUN_COMMAND` injection.
- Read `.verify-evidence/orchestrator-drive.txt` → **27/27 flows pass**, including `run-state` at 1440, 1100 and 390 (headless Chrome can't start in this sandbox, so I relied on the orchestrator's run as the prompt permits).
- Read the full diff, the ticket, `design.md`, `report.md`, `pipeline.mjs` `queue()`/`resumes()`/`unmet()`, and `decisions.mjs`.
- Did not drive the browser myself; the live-page done-checks (4,5,6,8) are proven by the orchestrator drive, the data-layer done-checks (1,2,3) by my own gate run.

### What I found
- The core reuse is sound. `runState()` resolves building/waiting/stopped/idle, and `workLeft()` calls the orchestrator's own `queue()` rather than re-deriving readiness. Done-check 2 follows directly: a blocked or human-waiting dependency is un-judged, so it stays in `unmet` and the held-back ticket is excluded. The `run-state.test` "held back by blocked → idle" case confirms this live through `overview()`.
- The `statusOf` `resume → paused` fix is the real bug the ticket named, and the old inline top-bar rendering was extracted into `totsHtml` with `waitPhrase` shared across top bar, tab and overview card. No near-duplicate, no dead code left.
- **Note 1 (conflation).** `resume` has two producers: the account-limit pause (`pipeline.mjs:278`, with `notBefore`) and the human "Send back" decision (`decisions.mjs:180`, **no** `notBefore`). `statusOf` maps *all* `resume` to `paused`, so a sent-back ticket now reads "Paused, continues " with an empty time and the reason "Sent back to the builder on the same branch" until the orchestrator re-runs it. It read "Queued" before. This is outside done-check 3's scope (that is account-limit pauses, which always carry `notBefore`), no test covers the send-back path, and the ticket's own framing conflates the two, so I log it rather than fail on it.
- **Note 2 (top-bar count).** `totsHtml` returns only the waiting phrase(s) when any shown project is waiting, dropping the "N tickets running" line even if another shown project is building. The ticket says the waiting text goes "where the working count is," so this is defensible, but the running count disappears while a run elsewhere is live.

### What I could not check
- The browser done-checks on a page I drove myself; no headless Chrome in-sandbox. The orchestrator's drive output covers them.
- A live custom `ACHENTIC_MC_RUN_COMMAND` end to end beyond the HTTP-server test (the fixture builder hit sandbox write guards); the server test proves the templating.

No stray processes; I started none that outlived their command. Worktree clean, still on `agent/ACH-13`.

CHECK done-check 1: PASS - overview()'s `run` resolves building/waiting/stopped/idle, proven live by the HTTP-server test and `run-state.test` in my gate run.
CHECK done-check 2: PASS - `queue()`/`unmet()` exclude a ticket whose blocker is un-judged, and the "held back by blocked → idle" test confirms it.
CHECK done-check 3: PASS - paused status shows on card, in All tickets and in the panel with the continue time, covered by `run-status.test` DOM rendering in the green gate.
CHECK done-check 4: PASS - the orchestrator drive shows the waiting phrase in the top bar, tab and Overview card, with no need and no notice, at all three widths.
CHECK done-check 5: PASS - the drive shows the stopped run as a counted need with a card naming reason, ticket count and start command, and a notice naming the project.
CHECK done-check 6: PASS - the drive shows the need and waiting state clearing once a run goes active.
CHECK done-check 7: PASS - `shownApps()` filters by the selected project, so All shows every state and one project shows only its own.
CHECK done-check 8: PASS - the drive passes at 1440/1100/390 and asserts the buttons stay in the viewport with a title on clipped text.
CHECK typing: PASS - all changes are `.mjs`; no any, non-null assertion, type assertion or ts-ignore added.
CHECK comments: PASS - no comment added to any JS; only the pre-existing `flows.mjs` header doc was updated to stay accurate.
CHECK subtract: PASS - the missing `resume` misclassification was fixed and the top-bar render extracted and reused, with readiness reused from `queue()` instead of re-derived.
CHECK lean: PASS - `waitPhrase` is shared across three sites, the old inline tots code was removed, and the per-poll `queue()` git cost is the same order as the existing `tickets()`.
CHECK notes: PASS - the design note and report match the shipped code, including the flow's `needs()`-scoped baseline fix; they omit only the send-back conflation noted above.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
