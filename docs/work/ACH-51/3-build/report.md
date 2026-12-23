# ACH-51 report: ticket work never fills the disk

## Changed, and why
- Tests make folders through `orchestrator/test/temp.mjs`, which removes them when the test process exits, failed or not.
- Every Claude program, gate run and check gets its own folder under `/tmp` (`lib/scratch.mjs`), removed when it ends; a new run removes those of killed runs.
- Under `ACHENTIC_MIN_FREE_GB` (10) nothing starts: one alert, a line from status.sh, a notice on mission control. The wall starts below the notice.
- `state.json` is written beside itself and renamed. It was written in place, so a full disk truncated it.
- The check's Chrome no longer makes an app copy, and its temporary files live in the run's folder.
- The night keeper does not give up on runs that end at once while the disk is low.

## Removed or simplified
- Every hand-made `mkdtemp(tmpdir())` in tests and their removals; four copies of running a command line; the `agent-settings.json` file.

## Proof
- `sh scripts/gates.sh`: green, 523 tests.
- Entries left in an empty TMPDIR: 402 before (73 s, 499 tests), 0 after (50 s).
- `node tools/verify/drive.mjs all` outside the sandbox: 52 flows passed; notice read on screenshots at 1440, 820 and 390.
- Real Chrome, app copies in `X/com.google.Chrome.code_sign_clone`: `disk` flow 7036 before and after; `tabs` flow (three browsers) 7086 before and after, socket folders 7323 before and after, updater folders 3161 before and after.
- Earlier whole runs saw the counts rise; 1 of 20 new copies in one of them was born during this run's browser starts.
- After merging master (ACH-50): 544 tests green, 0 entries left, 52 flows passed. App copies (7137), socket folders (7375) and updater folders (3183) read the same after that whole run as before it.

## Gate failures
- 19 tests failed after the codemod: it put an import inside a child script's template string. Moved to the top.
- Merging master: both tickets had appended to `docs/05-unverified.md`; both sections kept. ACH-50's new `kept.test.mjs` made its own folders, which failed the guard test and left 21 behind; it now uses the helper.
- The orchestrator's gate run then failed on 2 tests, both mine. New made-up `/home/...` paths broke the private-names test, which reads tracked files only, so a run before the commit missed them. The helper's extra folder level pushed a fixture path past the 90 characters the ticket log keeps (macOS temp folder only). Fixed in the two tests; gates rerun after the commit, with a short and a long temp path.

## Not verified
- A real sandboxed Claude run with `CLAUDE_CODE_TMPDIR` and inline `--settings`. Read from the 2.1.212 binary and its help only. Check the first ticket built after this merges.
- A real Discord post of the disk alert; it uses the existing alert-file road, which posts "Down: Disk space" and later "Back up".
- A real Chrome killed by the time limit (the stub was; the real one was not).
- Leftovers already on the machine are not removed: about 7,000 app copies and 10,000 Chrome temp folders, plus old `/tmp/claude-<uid>` entries.
- Still left behind, outside this ticket: `scripts/preview.mjs` keeps its demo folder; a preview server a flow started survives a signalled check.
- Read in the code, not run, and as before: in a parallel run, `state.json` failing at admission can leave a branch without a record.
