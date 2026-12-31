# Verdict on ACH-71

**Goal:** the page stays quick while builders work. The smallest change for that is one service class, plus a status line that shows when the class is wrong. The branch does this and merges cleanly into the current `master`.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with `gates: ok`, 859 of 859 tests passing.
- **New tests on master's code** (temporary copy): 4 pass, 3 fail, as the report says.
- **Branch with only the service file put back to `Background`:** 6 pass, 1 fails, so that test guards the fix.
- **`sh setup/status.sh` on the real machine** (read-only): it printed `ProcessType: Interactive` for the page's service and no warning.
- **`launchctl print` for that service:** `spawn type = interactive (4)`, so macOS accepts the value. Apple's manual page describes `Interactive` as running without resource limits.
- **Attempts to break it:** I ran the `sed` line from `status.sh` on odd service files, and the tests with a space in the home folder's path.
  - Windows line endings and a commented-out `Background` entry were read correctly.
  - The status tests passed with the space in the path.
  - Binary files and files with a non-UTF-8 character were not read (note 1).

## Notes (none blocks the merge)
1. **`status.sh` can miss a `Background` file.** For a binary service file, or one with a non-UTF-8 character, the read prints `tr: Illegal byte sequence` and returns nothing. The script would then show `ProcessType: none` and no warning. The design note accepts "none" for binary files but does not mention the stray error or the second case. The templates and the owner's installed file are not affected.
2. **One sentence in `docs/05-unverified.md` is out of date.** It says the installed file on the owner's machine "still has to be changed by hand and loaded again". That file was last changed on 31 December at 04:19, before the 12:05 commit, and the service is loaded as interactive.
3. **The separate-user install still writes `Background` for mission control.** This is in `setup/agent-user/install-daemon.sh`, and `status.sh` does not check that service. The author reports both, and they are outside the ticket.

The code matches the design note and the report. The change adds no comments, type assertions or other escape hatches. The printed commands resemble those from `install-services.sh`, but the ticket asks for them. The `ACH-74.md` file in the diff is a separate commit from mission control, not the author's work.

## What I could not check
- **Page speed under load:** not measured. The ticket leaves this to the live machine.
- **The project's own check:** `drive.mjs all` needs a browser, so I did not run it. `.verify-evidence/orchestrator-check.txt` does not exist yet. None of its flows mention `status.sh` or the service files.
- **My own full upgrade run with made-up homes:** the permission settings refused it. The `Background` warning is therefore proven by the author's tests, which run the real `status.sh`.
- **Process list:** the sandbox blocks it. I started no servers or background commands, nothing listens on ports 7170 to 7179, and my temporary files are removed.

CHECK done-check 1: PASS - The page's service file says Interactive, the other four keep their class, and the test fails when only that file is put back to Background.
CHECK done-check 2: PASS - The real status.sh showed Interactive without a warning on this machine, and the tests with made-up files saw the warning and the three commands for Background.
CHECK done-check 3: PASS - The two named scripts are not in the branch's changes, and the status test saw only read-only launchctl print calls and an unchanged service file.
CHECK typing: PASS - The change is shell, a service file and plain JavaScript tests, with no type escape hatch.
CHECK comments: PASS - The added JavaScript contains no comment.
CHECK subtract: PASS - Nothing could go, because the fix replaces one value and adds one read inside an existing loop.
CHECK lean: PASS - No existing code read the service class before, and nothing is left dead or unneeded.
CHECK notes: PASS - The design note and the report match the code and the test counts I reproduced, apart from the small omission in note 1.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; one out-of-date sentence in docs/05-unverified.md is listed in note 2.

DECIDED: The mission control page now runs in the class for programs a person is waiting on, so the computer no longer holds it back while builders work.
DECIDED: The status command shows which class the installed page service asks for, and prints the commands to change it when it is the slow one.
DECIDED: Installed service files are never rewritten automatically, because some on the owner's machine were made by hand.

VERDICT: PASS+NOTES
