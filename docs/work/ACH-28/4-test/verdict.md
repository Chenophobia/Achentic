All checks complete. The leftover `sessionStorage` is `RELOAD_KEY` (ACH-23's reload throttle, correctly kept) — distinct from the removed `REOPEN_KEY`; `confirmGuarded`/`has-detail`/`REOPEN_KEY` are all gone (12 refs on master → 0). `docs/05-unverified.md` records the reasoned-only items. No stray processes remain.

---

# Verdict: independent verification of ACH-28 (Ticket pop-up)

## What I ran
- `sh scripts/gates.sh` → **green**, `451/451` tests pass, `gates: ok`.
- Read the orchestrator's real-browser check, `.verify-evidence/orchestrator-check.txt` → `node tools/verify/drive.mjs all`, **exit 0, 50 flows passed**, including the two new flows `ticket-popup` and `needs-you-open-{1440,1100,390}`. (I cannot start headless Chrome in the sandbox, so I relied on this run as instructed.)
- Opened the screenshots by eye (done-check 13): `popup-1440x900-{finished,building,blocked}`, `popup-820x1180-finished`.
- Exercised `previewPath()` directly against 8 edge cases (line anchoring, tabs, query strings, trailing punctuation) — all correct.
- Grepped the page and the diff for banned controls, comments, typing escape-hatches, and removed-mechanism leftovers.

## What I found
- **The code matches the notes.** `/retry` route + `retry()`/`execFile` helper dropped from `server.mjs` (README section dropped with them); `previewPath()`/`withPath()` added cleanly; `confirmGuarded`, `S.confirming`, `REOPEN_KEY`, and `has-detail` are gone (12 refs on master → 0). The remaining `sessionStorage` is `RELOAD_KEY`, ACH-23's reload throttle — correctly kept, not the removed reopen mechanism.
- **Screenshots confirm the design.** Finished (LJA-1): centered pop-up over the dimmed full-width wall, pinned head with the one gold "Preview (home page)" button directly under the title (first thing the eye lands on), two columns with the phase story given the most room. Building (LJA-7): no action button, Live list fully in view unscrolled at 1440×900. 820×1180 finished: one column, facts first. Blocked (LJA-5): one gold "Try again" button, optional note field, design note clamped with "Show all". Same dark surface and gold line throughout, no new colour.
- **Subtract before add is real.** Three disabled buttons, the note field, the deploy-story preview link, the `needsDecision`-gated preview button, the dead `/retry` route+helper, `confirmGuarded`, the reopen-after-reload `sessionStorage`, and a redundant tablet full-screen CSS rule all removed.
- **`CHOSEN.merge`/`CHOSEN.reject` are not dead:** they label an already-recorded decision ("Merge requested, waiting for the orchestrator") — reading state the orchestrator's own commands may still write — not a control. Correct to keep.
- **Comments:** none added to product code (`index.html`, `server.mjs`, `data.mjs`, `tickets.mjs`). The added comments live only in `tools/verify/flows.mjs`/`drive.mjs`, which already carry 108 comment lines as their established done-check-mapping style, and sit outside CLAUDE.md's `orchestrator/`+`sensors/` no-comment scope.

## What I could not check
- No browser in the sandbox: done-checks 1–12 are proven by the orchestrator's headless run (50/50) and the screenshots, not re-driven by me.
- The "waiting for your decision, automatic merging off" informational line has no producer any flow exercises (no CLI creates a merge/reject decision now) — reasoned, not verified; the author flagged this in `docs/05-unverified.md`, as did real-iPhone edge-swipe and real-iPad behaviour.
- Done-check 14 timing: taken from the author's measured 5m28s; the orchestrator file carries no total, but 50 flows is consistent with being under ten minutes.

## Review checklist
CHECK done-check 1: PASS - ticket-popup flow passed in the orchestrator run and the screenshots show the centered pop-up over a full-width dimmed wall with margins and no sideways scroll.
CHECK done-check 2: PASS - the 1440×900 building screenshot shows two columns and the Live list fully in view without scrolling.
CHECK done-check 3: PASS - ticket-popup (covering close/Escape/backdrop/back, scroll+focus restore, Tab trap) passed in the real-browser run.
CHECK done-check 4: PASS - ticket-popup plus the new project-choice/reload unit tests exercise the history and address scheme and passed.
CHECK done-check 5: PASS - the reload-guard flow passed in the orchestrator run.
CHECK done-check 6: PASS - no Merge/Send back/Reject control or `#dnote` remains in the page, and `review.test.mjs` asserts the removed `/retry` route answers 404.
CHECK done-check 7: PASS - the finished screenshot shows one enabled gold Preview button in the first screen; building and blocked show no Preview control.
CHECK done-check 8: PASS - `previewPath()` is sound across my edge-case run and its unit test, both templates gained the line, and the no-line finished ticket reads "Preview (home page)".
CHECK done-check 9: PASS - the blocked screenshot shows "Try again" in the head with an optional note, and the code posts the same `retry` decision Send back used.
CHECK done-check 10: PASS - needs-you-open passed at all three widths with the four expected screenshots present.
CHECK done-check 11: PASS - the blocked screenshot shows the 12-line clamp with a "Show all" control on the design note.
CHECK done-check 12: PASS - ticket-popup passed and all 15 `popup-<w>x<h>-<state>.png` screenshots exist at the required sizes.
CHECK done-check 13: PASS - I opened the 1440×900 and 820×1180 screenshots; the pop-up reads as part of the same page, what is being done has the most room, and Preview is the first thing after the title.
CHECK done-check 14: PASS - the report measures the whole check at 5m28s, under ten minutes.
CHECK typing: PASS - the diff adds no `any`, non-null assertion, unsound type assertion or ts-ignore (matches were `overflow-wrap:anywhere` and prose).
CHECK comments: PASS - no comments added to product JS; the test-harness comments match that file's established style and fall outside the repo's no-comment scope.
CHECK subtract: PASS - three disabled buttons, the note field, the deploy-story link, the gated preview button, the dead `/retry` route+helper, `confirmGuarded`, the reopen `sessionStorage` and a redundant CSS rule were all removed.
CHECK lean: PASS - no near-duplicates; `CHOSEN.merge/reject` and `RELOAD_KEY` are live, not dead.
CHECK notes: PASS - the design note and build report accurately describe the dialog, history, needs-you fix, `/retry` removal and preview-path parsing in the code.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
