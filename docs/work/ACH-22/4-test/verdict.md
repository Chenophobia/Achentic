Everything checks out: repo untouched, no stray files, no lingering processes. Here is my verdict.

---

# Independent verdict — ACH-22 (mission control shows a ticket waiting in its pull request)

## What I ran

- `sh scripts/gates.sh` → **exit 0, "gates: ok"**, 291 tests pass, 0 fail. No-comments gate green.
- Read `.verify-evidence/orchestrator-check.txt` → the project check (`node tools/verify/drive.mjs all`) ran **33 flows, all PASS, exit 0**. (I cannot run it myself — headless Chrome is blocked in the sandbox.)
- `node --test` on the four touched test files independently → every merging-related test passes.
- Read the full diff, the design note, the build report, the ticket, and the relevant `index.html` / `data.mjs` / `server.mjs` / `ship.mjs` code paths.
- Attempted an independent HTTP/data probe; blocked by write permissions, so I relied on re-running the real render-function and HTTP tests against merging fixtures instead.

## What I found

**The feature is correctly built and every testable done-check holds.** The data layer learns `merging` (`statusOf`/`phaseOf` → Deploy phase 4), carries `entry.pr` and derives `prMerge` from `orchestrator.json.merge === "pr"`; the front end draws the "In pull request" badge (reusing the existing `.tg wait` gold class — no new CSS), the PR line and link (`target="_blank" rel="noopener noreferrer"`, number escaped), disables Merge/Send back with the GitHub tooltip while leaving Reject live, and the `decide()` 409 gate now admits `reject` on a merging ticket. The sent-back reason now names the failed check (`Pull request #N's checks failed: lint`); a sent-back ticket maps `resume` → `paused`, and the paused panel already renders `t.reason`, so the name surfaces — sound reuse.

**Subtract/lean are honest.** `ticket()` read `orchestrator.json` twice; it now reads once into `orchestratorConfig` and derives `base`/`publish`/`prMerge` — a real deletion. The `prLine` helper consolidates the sentence used in card, panel and story rather than duplicating it. No dead code, no near-duplicate, no escape hatch, no comment added (the only `//` in the diff are inside `https://` URLs). Typing is N/A beyond that — this is `.mjs`.

**One real gap, notes-level.** The ticket's "Proof wanted" asked for a **new project-check flow that creates one merging ticket and verifies steps 1–4 and 6 at the three widths**. The diff touches no file under `tools/verify/`, the fake home has no merging ticket, and the orchestrator check's 33 flows contain none for a pull request. So the project's own check never exercises this feature. The build report's "Not verified" paragraph nonetheless states the orchestrator check "covers steps 1-4 and 6 of the done-check at those widths" — that claim is false. The feature's done-checks are instead carried by unit tests of the real render functions, which is why the code still verifies, but a reader of the report is misled about what was seen rendered.

## What I could not check

Steps 1–4, 6 on a real browser, step 8 (overlap at 1440/1100/390 px), and the actual click-through of the buttons and the PR link opening in a new tab — headless Chrome cannot start in this sandbox and no merging flow exists in the project check to cover them outside it. These rest on unit tests of `cardItem`/`renderDetail`/`renderBooks`/`story` and on the `target="_blank"` attribute in the diff, not on a rendered run.

## Review checklist

CHECK done-check 1: PASS - A run of the real `cardItem` places the merging ticket in the Deploy chamber (class `k-work`) with the "In pull request" badge and the escaped `#<n>` link carrying `target="_blank"`, and it is absent from Done.
CHECK done-check 2: PASS - `needs()` and `needsCountFor()` return 0 for a merging ticket in a run of the real functions.
CHECK done-check 3: PASS - `renderDetail` shows the PR line and link, disables Merge and Send back with the "GitHub merges it when its checks pass" tooltip and leaves Reject enabled, and the HTTP decide gate returns 409/409/202 for merge/retry/reject.
CHECK done-check 4: PASS - `renderBooks` run shows the "In pull request" status chip with the `#<n>` PR link.
CHECK done-check 5: PASS - `ship.mjs` records the reason `Pull request #N's checks failed: <names>` (proven by `ship.test.mjs`) and the sent-back ticket renders as paused, whose panel already shows `t.reason`.
CHECK done-check 6: PASS - `story()` and the `#dprev` sentence say the ticket gets its own pull request merged by GitHub for a `prMerge` project, dropping the local-only wording.
CHECK done-check 7: PASS - the finished tally (line 700) excludes `merging` and chamber membership puts it in Deploy phase 4 with `kind` `work`, so it counts as in progress, not finished.
CHECK done-check 8: N/A - no overlap at the three widths could not be checked; headless Chrome is blocked and the project check has no merging flow to render it.
CHECK typing: PASS - the diff is `.mjs` and adds no `any`, non-null assertion, unsound cast or ts-ignore.
CHECK comments: PASS - no comment was added to any JS file; the only `//` in the diff are inside `https://` URLs.
CHECK subtract: PASS - the duplicate `orchestrator.json` read in `ticket()` was collapsed to one read before the new `prMerge` field was added.
CHECK lean: PASS - the `prLine` helper replaces three would-be copies of the sentence and leaves no dead or near-duplicate code.
CHECK notes: PASS - the design note and report describe the code's behaviour accurately; note that the report's verification claim (orchestrator check "covers steps 1-4 and 6") is false, since no merging flow was added to the project check.
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
