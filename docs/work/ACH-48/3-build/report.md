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

## Proof
- New tests on the old code (3014e46 plus the new test files): 39 tests, 28 pass, 11 fail.
  With the change: 41 tests, 41 pass.
- `sh scripts/gates.sh`: 491 tests, 491 pass, `gates: ok`, exit 0.
- `node tools/verify/drive.mjs ticket-popup`: PASS. `drive.mjs all`: 50 flows passed, about 6 minutes.
- Screenshots: `.verify-evidence/popup-1440x900-models.png` and `popup-390x844-models.png`, both read:
  both names are shown uncut.

## Gate failures
- None. Shell lines the permission check refused were rerun in plain form.

## Not verified
- No real billed run used the new defaults from this code; tests use a fake Claude program.
- No before screenshot: the old pop-up showed "sonnet" where the new one shows the words.
- `status.sh` was run here with both variables set in the session, so the "from the repository" wording
  was checked only by the test.
- The verifier was not run.

## Known limits
- "Helpers" is every model after the costliest; a helper that cost more than its run would be named first.
- The continued builder has no run row of its own (as before). Its record holds its models; in the crew
  list it shares the builder's line.
- A record from before this change reads the saved output by role and attempt, which a retry overwrites.
- The design left `transcript.mjs` alone; it now drops the `<synthetic>` name so a working role is never blank.
