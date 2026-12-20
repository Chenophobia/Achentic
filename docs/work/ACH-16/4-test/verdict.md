I have everything I need. No live code references `orchestrator-drive.txt` anymore — confirming a small inaccuracy in the build report I'll note below. Here is my verdict.

---

# Independent verdict — ACH-16

## What I ran
- `sh scripts/gates.sh` → **257/257 tests, `gates: ok`** (247 before this ticket).
- `node --test orchestrator/test/check.test.mjs orchestrator/test/decisions.test.mjs mission-control/test/parallel.test.mjs` → **18/18**, independently re-run.
- Read the orchestrator's own browser run in `.verify-evidence/orchestrator-drive.txt` → **33/33 flows passed**, including the `ticket` flow that now carries the new Check/Deploy wording assertions (`ticket-*-check-and-deploy-wording.png` screenshots present).
- Read the full diff against `master` (29 files), the design note, the build report, `docs/09-declaring-a-check.md`, and every reworded doc page.
- Could **not** drive a browser myself (headless Chrome is blocked in this sandbox, as expected); I relied on the orchestrator's drive output for the live mission-control checks.

## What I found
The change is clean and matches its notes closely. `orchestrator/lib/check.mjs`'s `checkLine(config)` is a single resolver reused at all three former hardcode sites (`pipeline.mjs` build step, `decisions.mjs` merge recheck, `agents.mjs` verifier prompt). The `verify`→`check` rename is carried through consistently: checklist row/label, `4-test/check.txt`, `.verify-evidence/orchestrator-check.txt`, mission-control crew/phase/panel, and docs. Tests genuinely exercise the three required outcomes (pass logs + commits `check.txt`; fail returns `Check (…) exited 1` with the script's output; a 200 ms timeout against `sleep 5` is reported timed out), plus `ACHENTIC_CHECK=off` skipping entirely with no evidence file and no log line, and the merge-undo on a failing base check.

**Subtract is real:** `decisions.mjs`'s ad-hoc `existsSync(tools/verify/drive.mjs)` branch is gone, both "what runs after a change" paths now share `checkLine`, and the old always-logged trivial-pass step is gone (the ordered-log test lost its `browser drive passed` line — proof of step 7).

**Notes to flag (not blocking):**
1. The build report and the `docs/05-unverified.md` entry claim "Achentic's own self-test keeps that name [`orchestrator-drive.txt`], distinct from the per-project `orchestrator-check.txt`." This mischaracterizes the new code. After this change **nothing writes `orchestrator-drive.txt`** (grep confirms no live code reference); Achentic's own check resolves through the same third rule to `drive.mjs all` and writes `orchestrator-check.txt`. The `orchestrator-drive.txt` file present now exists only because the *pre-merge* (master) orchestrator launched this verification — my own verifier prompt is still the old wording, which confirms it. The code is correct and matches the ticket (output → `orchestrator-check.txt` once the new code runs); only the report's explanation of the file split is wrong.
2. Minor lean: `data.mjs`'s new `publishBranch()` re-derives the `undefined|"off"→undefined` normalization that `orchestrator.mjs` already applies to `publishRaw`. It's a 3-term near-duplicate, defensible because the two read from different sources (env+json vs json-only) and share no module, but it is a duplicate of existing logic.
3. The `4-test/browser.txt` fallback for pre-change tickets (read in both `review.mjs` and `data.mjs`) is correct by inspection but no longer has a fixture that renders it — the demo was switched to `check.txt`. It's a trivial `||`.

## What I could not check
- Done-check 5's **new verifier/sandbox prompt wording** can only be seen in a live Claude run under the new code; I verified it from the `agents.mjs` diff, not a live run (the orchestrator that ran me is still on master).
- The **publish-set** panel sentence (done-check 9) is proven by a unit test on the `publish` field value and by reading the template literal; the live browser flow only exercised the no-publish demo fixture (learn-japanese), as the report admits.
- The three `scripts/check.sh` sketches in the doc page were read for correctness, not run against a real CLI/windowed program (none exists here).

No process left running (checked `pgrep`, ports 7160–7169 clear). Working tree clean, still on `agent/ACH-16`; I changed nothing.

CHECK done-check 1: PASS - `checkLine` and its unit test prove the exact order (setting → `scripts/check.sh` → `tools/verify/drive.mjs all` → none, with `off` disabling and remembered).
CHECK done-check 2: PASS - the check step runs right after gates with `gatesTimeoutMs` and `portEnv`, and `decisions.mjs` reruns it before every merge; the passing-check test reaching `review` confirms the ordering.
CHECK done-check 3: PASS - a non-zero and a timed-out check both send the builder back with the last 60 lines, and `decisions.test.mjs` shows a failing base check undoing the merge and blocking the ticket.
CHECK done-check 4: PASS - the test commits `docs/work/<ID>/4-test/check.txt` and writes `.verify-evidence/orchestrator-check.txt`; both `review.mjs` and `data.mjs` fall back to `4-test/browser.txt` for older tickets (read, not live-rendered).
CHECK done-check 5: PASS - `agents.mjs` reworded the sandbox note and verifier prompt to the project's check (naming the command, or "declares no check") with no browser assumption; verified from the diff since a live verifier run under the new code is not drivable in this sandbox.
CHECK done-check 6: PASS - `checklist.json`/`checklist.mjs` say "Check" and show the command; the orchestrator's `ticket` flow passed asserting the panel shows "Check" and no "Browser check"/"browser drive".
CHECK done-check 7: PASS - the check step is added only when `checkLine !== undefined`, and the ordered-log test losing its `browser drive passed` line proves a project with none logs nothing extra.
CHECK done-check 8: PASS - `docs/09-declaring-a-check.md` has the three worked examples (web app, CLI, windowed program) and states the no-process/no-network/no-sound rules.
CHECK done-check 9: PASS - `index.html` flips both sentences on `t.publish`, `parallel.test.mjs` proves the field reads back branch/`undefined`/`undefined`, and the drive run confirmed the no-publish wording on the demo; the publish-set sentence is verified by code+unit, not a live render.
CHECK typing: PASS - the repo is `.mjs`; no `any`, non-null assertion, unsound assertion or ts-ignore added (the only `any` hit is the word inside a test-name string).
CHECK comments: PASS - no comment added to any JS/MJS; the `#` lines are inside shell code fences in markdown, which do not count.
CHECK subtract: PASS - `decisions.mjs`'s ad-hoc `existsSync(drive.mjs)` branch and the always-logged trivial-pass step were removed before the resolver was added; both run-after-change paths now share `checkLine`.
CHECK lean: PASS - `checkLine` is one resolver reused in three places with the browser naming fully migrated; the only near-duplicate is `data.mjs`'s small off/unset normalization of `publish`, noted above and defensible across module boundaries.
CHECK notes: PASS - the design note and report describe the code accurately except for the `orchestrator-drive.txt` "self-test keeps that name" claim, which the new code contradicts (noted above).
CHECK docs: N/A - the repository has no `scripts/docs-standard.json`, so no separate documentation-writer pass ran; the author's own doc edits were checked for sense and match the code.

VERDICT: PASS+NOTES
