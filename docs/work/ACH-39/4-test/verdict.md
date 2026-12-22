I have everything I need. Here is my verdict.

---

## Independent verification — ACH-39 "the wall says truthfully why a ticket is not building"

### What I ran
- `sh scripts/gates.sh` → **green, 399 tests pass, "gates: ok"**.
- Read the actual change. The branch is behind master (merge-base `b917120` ≠ master head `4b94698`), so `git diff master..branch` is polluted by master's later work. The real change is the single commit `7e3258e`, 7 files: `mission-control/lib/data.mjs`, `mission-control/public/index.html`, `orchestrator/lib/limits.mjs`, two test files, and the two `docs/work/ACH-39` notes.
- **Independent red check**: copied `mission-control` + `orchestrator` + `sensors` to a temp tree, reverted only `data.mjs` and `limits.mjs` to the merge-base, and ran the *new* tests against that old source. Result: `# tests 32 / # fail 4` — the four done-check tests (steps 1, 2, 3, 4) fail without the change and pass with it. Non-vacuous.
- Read `data.mjs`, `index.html`, `limits.mjs` line by line against each done-check and the CLAUDE.md standards. Traced every caller of `tickets()` and `statusOf`.

### What I found
- The logic is right. `heldBack` gates "paused" on `notBefore > now`; `resumesAt`/`heldUntil` are only emitted when the status is actually "paused", so no past time ever leaves the data layer (step 5). `reasonOf` clears the stale limit message only for the expired-limit case and keeps a manual send-back's reason, so `queuedText` prints "Waiting for a free place" vs "Continues its earlier work" correctly (steps 1 and 3). `limitReset` is split out of `nextLimitReset` and reused in both the orchestrator and mission control, no second copy of the regex/zone math. The both-times `heldUntil` branch computes the right value (test asserts `2026-12-20T04:46:00.000Z`, I re-derived it from 11:45pm NY) and collapses to one time when the reset is within a minute of the retry (step 4).
- **Subtract before add**: four hand-built `Continues …` strings collapse into one `pausedText`/`queuedText` pair; `nextLimitReset` now delegates to `limitReset` rather than duplicating. No dead code: `nextLimitReset` is still used by `pipeline.mjs`, the new helpers (`heldUntilOf`, `reasonOf`, `lowerFirst`) are each used.
- **Backward compatible**: `tickets()` gained `nowMs = Date.now()`; all nine production callers pass no arg and keep real-time behaviour.
- No comments, no `any`, no non-null or type assertions, no ts-ignore added (JS/.mjs; escape-hatch concerns don't arise).

### What I could not check / notes
- **Done-check 6 (browser at 1440 and 390 wide)**: headless Chrome cannot start in-sandbox, so I could not render it or take the before/after screenshots; the orchestrator runs `tools/verify/drive.mjs` after me (`.verify-evidence/orchestrator-check.txt` is still empty). The author's jsdom tests (`run-status.test.mjs`) check `metaOf`/`renderDetail` text at `G.narrow` true and false and pass in gates — the closest the sandbox reaches.
- Steps 1–5 I verified at the data layer the ticket itself scopes them to ("tested on the data the page receives") via the red/green run above, not through the live browser.
- Minor: the build report says "All five [new run-state tests] failed against the pre-change code." Four do; the fifth (named reset inside the retry window → `heldUntil` undefined) passes on old code too, because the old code never set `heldUntil` at all. The claim is slightly overstated; the code description itself is accurate.
- The branch trails master — a rebase/merge concern for the orchestrator, not a defect in this change.

CHECK done-check 1: PASS - new code returns status "queued" with reason and resumesAt undefined for an expired limit while a run holds the places; proven by the red/green run on the data the page receives.
CHECK done-check 2: PASS - the red check showed the same ticket reads "queued" with and without an active run.
CHECK done-check 3: PASS - a manual send-back (no notBefore) reads "queued" and keeps its "Sent back…" reason, which the page prints as "Continues its earlier work".
CHECK done-check 4: PASS - a still-ahead wait reads "paused"; the far-reset case emits both heldUntil and resumesAt (asserted value re-derived by hand), the within-window case emits one time.
CHECK done-check 5: PASS - resumesAt/heldUntil are set only when status is "paused" (notBefore > now), so no past time is ever shown; confirmed in data.mjs and all four index.html sites.
CHECK done-check 6: N/A - browser render at 1440/390 cannot run in-sandbox; jsdom text/width tests stand in and pass in gates, full render deferred to the orchestrator's post-run check.
CHECK typing: PASS - diff adds no any, no non-null assertion, no unsound type assertion, no ts-ignore/ts-expect-error.
CHECK comments: PASS - no comment added to any JS file (grep of added lines is clean).
CHECK subtract: PASS - four duplicated "Continues …" strings collapsed into pausedText/queuedText and nextLimitReset's zone math reused via limitReset instead of copied.
CHECK lean: PASS - no near-duplicate added and no code left dead; nextLimitReset and every new helper still have live callers.
CHECK notes: PASS - design note and report describe the code accurately; one minor overstatement (report says all five new tests go red, four do).
CHECK docs: N/A - repository has no scripts/docs-standard.json.

VERDICT: PASS+NOTES
