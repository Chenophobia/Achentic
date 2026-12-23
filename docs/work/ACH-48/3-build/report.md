# ACH-48 build report

## What changed and why
- A run record keeps `models`, the exact names from the run's own output, costliest first.
- The pop-up shows them in words, "Sonnet 5.6, helpers on Opus 5.6". Older records read the saved output.
- Every Claude program the orchestrator starts gets the two 5.6 defaults; a machine's own value wins.
- `setup/status.sh` shows the Claude version, what `sonnet` and `opus` mean and from where, and each
  project's last builder and reviewer model. SETUP.md and orchestrator/README.md say the same.
- New module `orchestrator/lib/models.mjs` is the one place the two model names stand in code.

## Removed or simplified
- Three copies of the result fields in the record functions became `measured(result)`.
- The raw `models` line in the pop-up's run row is gone; the row header says it.
- Two copies of the saved-output path became `outputFile`.

## After the reviewer's FAIL
- Bug: the costliest model was named as the run's own, so a costly Opus helper took the Sonnet builder's
  place. Fix: the run's own model is the one of the asked name; the record stays in cost order.
- Real history, read-only, against each lead session: before 12 right, 46 wrong; after 58 right, 0 wrong.
- Smaller note fixed too: an empty model setting now counts as none.
- Five new tests failed on the old code, then passed. The demo ticket's helper now costs more than its builder.

## Proof
- First build's tests on master's code: 11 of 39 fail; with that change 41 of 41 pass.
- `sh scripts/gates.sh`: 496 tests, 496 pass, `gates: ok`, exit 0.
- `node tools/verify/drive.mjs all` after the fix: 50 flows passed.
- `.verify-evidence/popup-1440x900-models.png` and `popup-390x844-models.png`, read: names right and uncut.

## Gate failures
- None. Shell lines the permission check refused were rerun in plain form.

## Not verified
- No real billed run used the new defaults from this code; tests use a fake Claude program.
- No before screenshot: the old pop-up showed "sonnet" where the new one shows the words.
- `status.sh` was run here with both variables set in the session, so the "from the repository" wording
  was checked only by the test.

## Known limits
- An asked name that matches no billed model (a machine pointing `sonnet` at another family) falls back
  to cost order.
- The continued builder has no run row of its own (as before). Its record holds its models; in the crew
  list it shares the builder's line.
- A record from before this change reads the saved output by role and attempt, which a retry overwrites.
- The design left `transcript.mjs` alone; it now drops the `<synthetic>` name so a working role is never blank.
