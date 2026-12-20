I have everything I need. Gates pass (250/250), the orchestrator's browser run passed all three `preview` flows, and the HTTP-level done-checks are proven by tests I ran in the gates. Let me confirm no process I started is still alive (only my gates run, which exited 0) and write the verdict.

## What I ran
- `sh scripts/gates.sh` → `gates: ok`, 250/250 tests pass (matches the report's "250 of 250").
- Read `.verify-evidence/orchestrator-drive.txt` → `drive: 33 flow(s) passed`, exit 0, including `preview-1440/1100/390 PASS` (the browser flow I cannot run in this sandbox; headless Chrome is blocked here).
- Read the full diff vs `master`, the ticket, design note, build report, and `docs/05-unverified.md`.
- I started no server; my only process was the gates run (exited 0). No `scripts/preview.sh` command was invoked by me.

## What I found
- **The change is lean and subtracts first.** It collapses the old nested `review: { preview }` into two flat fields (`needsDecision`, `preview`) and removes the nested shape entirely — no leftover `t.review` reads anywhere in the JS. It replaces the Needs-you card's fire-and-forget "More → Preview" button with the one shared `<a target="_blank">` link used by the tile, the card, and the merged panel. The panel's own Preview button (`data-act="preview"` → `startPreview`) is kept, so done-check 9's path is live, not dead.
- **`startPreview` now takes a ref, not a branch**, with `refExists` using `rev-parse --verify <ref>^{commit}`, so a merged ticket previews its merge commit (`previewRef` → `merge().commit`). `review.test.mjs` proves on a real HTTP server that the served commit is the merge commit, not the branch tip.
- **The `data.preview` bug fix is real** and matches `index.html:1368` (`const pv = data.preview`); the `userGesture: true` fix matches `cdp.mjs:130` and is why the orchestrator's re-run of the `preview` flow passed. Both have browser-free tests that the report says it confirmed fail on the pre-fix line.
- **Typing:** pure `.mjs`; no `any`, non-null `!`, type assertion, or ts-ignore added.
- **README** accurately describes the shipped behavior; `notes` (design + report) match the code.

Two minor observations, neither sinking the change:
- `server.mjs` `preview()` scans `tickets(app)` twice per POST (once for the `found`/404, once inside `previewRef`); `found` is now used only for the 404. Harmless, slightly redundant.
- The 390px link height/overlap (done-check 10) is only read from the CSS (`min-height:32px`, `display:block`, own `margin-top`), never measured on a rendered page — the build report says as much.

On comments: the change adds JavaScript comments, but **only in `tools/verify/`** (`drive.mjs`, `flows.mjs`, `harness.mjs`), which is outside CLAUDE.md's no-comment scope (orchestrator/ and sensors/ only) and matches `flows.mjs`'s existing literate style. CLAUDE.md governs here and overrides the generic default, so this is within the repo's standard. No comment was added to any no-comment-zone file, or to `mission-control/` source.

## What I could not check
- Any browser-rendered behavior myself (sandbox blocks headless Chrome): the new-tab click, the wait view's live redirect, and the 390px geometry. I relied on the orchestrator's `preview` flow passing and on the `vm`-sandbox unit tests that ran inside the gates.
- The real 2s poll cadence and 10-minute wall clock — the tests mock `fetch`/`setInterval`/`Date.now` and exercise only the branches.

CHECK done-check 1: PASS - the orchestrator's `preview` flow passed at all three widths, asserting the Preview link on the ready tile, the blocked-with-commits tile, and the Needs-you card.
CHECK done-check 2: PASS - the flow saw the click open a new page target pointed at the preview, and `preview-wait.test.mjs` proves the already-answering redirect and the starting/log-tail view.
CHECK done-check 3: PASS - `preview-wait.test.mjs` (run in gates) proves a failed start and a >10-minute wait each render a message with the log tail, never blank.
CHECK done-check 4: PASS - the flow asserted that after the click the page opened no detail panel and did not change its selection.
CHECK done-check 5: PASS - `review.test.mjs` proves on a live server that a merged ticket previews the merge commit, not the branch tip, and the panel link renders in `story()`.
CHECK done-check 6: PASS - `preview-wait.test.mjs` proves a replaced tab names the replacing ticket, and `startPreview` stops any running preview before starting.
CHECK done-check 7: PASS - the flow saw zero `[data-preview]` links before `preview.json` exists, and `review.test.mjs` shows `previewable` false with the panel's setup hint intact.
CHECK done-check 8: PASS - `preview-script.test.mjs` runs `scripts/preview.sh` on a free port, gets a 200 HTML page, and confirms a real-looking `HOME/.achentic` is never touched.
CHECK done-check 9: PASS - `review.test.mjs` exercises the panel's Preview POST, polls `preview.answering`, and stops it; the panel button and `#dprev` state wiring are intact on the new flat shape.
CHECK done-check 10: N/A - the 32px height and non-overlap at 390px were only read from the CSS (`min-height:32px`, block, own margin), not measured on a rendered page.
CHECK typing: PASS - pure `.mjs`; the diff adds no `any`, non-null `!`, type assertion, or ts-ignore/ts-expect-error.
CHECK comments: PASS - the only JS comments added are in `tools/verify/`, which CLAUDE.md's no-comment rule (orchestrator/ and sensors/ only) does not cover and where `flows.mjs` already establishes comments as the convention.
CHECK subtract: PASS - the nested `review:{preview}` shape was flattened to `needsDecision`/`preview` and removed, and the Needs-you fire-and-forget Preview button was replaced by the one shared link.
CHECK lean: PASS - no near-duplicate or dead code (gates green for unused); the only nit is `server.mjs` scanning `tickets(app)` twice per preview POST.
CHECK notes: PASS - the design note and build report match the code, including the `data.preview` and `userGesture` fixes.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
