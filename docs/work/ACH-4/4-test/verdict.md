I have everything I need. No servers or background processes were started, so there is nothing to stop. The temp copy lives under `/tmp/claude` (outside the repo); the repo is untouched.

Summary of what I ran and found:

## What I ran
- `sh scripts/gates.sh` → **green, 159 tests pass** (including the 5 new `notice.test.mjs` tests).
- Reproduced the regression independently: copied `master`'s `mission-control/public/index.html` into a temp dir with the branch's `notice.test.mjs` and ran it → **4 of 5 fail** against the unfixed page, with the exact ticket symptom (a notice naming already-waiting tickets `LJA-5`/`LJA-2`, silence for the already-waiting error). All 5 pass against the branch.
- Read the diff, the design note, the build report, and traced `checkNeedsNotice`/`renderRail`/`refresh`/`renderAll` end to end.

## What I found
- **The fix is correct and order-independent.** `checkNeedsNotice` now bails while `!S.loaded` (so the synchronous premature `renderAll()` at load touches nothing), and gates diffing on both `ticketsLoaded && watchLoaded`, reseeding on every call until the first call where both are true. I traced every arrival order (tickets-first, monitoring-first, empty-first, the `.then`-fallback when monitoring errors, interaction-triggered `renderRail()` before monitoring resolves): in each, the first *complete* snapshot reseeds the baseline and never notices, and only genuinely new needs after that fire a notice. Gone-then-back works because `needKey` is identity-based and `seenNeeds` is rewritten each diff.
- **The test drives the real page logic**, not a copy: it extracts the inline `<script>` from `index.html` and runs it in a `node:vm` context, then overrides the global `showNeedsNotice` to capture notices. My master-vs-branch run confirms it is coupled to the real code.
- **Subtracts cleanly**: the `watchSeeded` flag and its `fromWatch && !watchSeeded` branch are gone (grep confirms no remnants), replaced by the `!complete || !wasComplete` guard — one fewer branch for one more flag. No dead code, no near-duplicate, no escape hatches, no JS comments added.
- **Done-check 4** (count on the button and the cards unchanged) holds by the diff: it touches only `checkNeedsNotice`'s body and the flag declaration, never `renderRail`'s `$('#nyc')` count or the card `items`/`sync`.

## What I could not check
- **Done-check steps 1–3 on a running browser.** This sandbox cannot start headless Chrome; there is no `tools/verify/drive.mjs` and no `.verify-evidence/orchestrator-drive.txt` yet (the orchestrator runs that after me). The notice is browser-rendered, so a plain-HTTP fetch would not exercise it. I verified the underlying behavior through the real-page `vm` test instead.
- **Docs**: the repo has no `scripts/docs-standard.json`, so there is no separate documentation note to check.

## One note
The build report claims the pre-fix test "failed 3 of 5"; against `master` it actually fails **4 of 5** (only "genuinely empty first answer" passes unfixed). This is an inaccuracy in the proof narrative, not in how the report describes the code — the code description matches what it does.

CHECK done-check 1: N/A - No browser in this sandbox and no drive.mjs/orchestrator evidence yet, so no-notice-on-load/reload at 1440/390px was proven via the real page script in a vm test, not seen on a running app.
CHECK done-check 2: N/A - The "new need gives one notice naming only it, then fades" step is browser-rendered and could not be seen here; the real-script vm test confirms exactly one notice naming only the new need.
CHECK done-check 3: N/A - Gone-then-reannounced was proven by running the real page script in the vm test, not seen on a running app in a browser.
CHECK done-check 4: PASS - The diff touches only checkNeedsNotice and its flags, leaving the button count and the panel cards untouched.
CHECK typing: PASS - The diff adds no any, non-null assertion, type assertion, or ts-ignore/ts-expect-error (plain JS throughout).
CHECK comments: PASS - No comment was added to any JS/TS; grep over added lines finds none.
CHECK subtract: PASS - The watchSeeded flag and its fromWatch&&!watchSeeded branch were removed and the seenNeeds===null check replaced, netting one fewer branch.
CHECK lean: PASS - No near-duplicate of existing code and no dead code; the old flags are fully gone with no remnants.
CHECK notes: PASS - Design note and report accurately describe the code; only the "failed 3 of 5" proof figure is off (actually 4 of 5).
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

VERDICT: PASS+NOTES
