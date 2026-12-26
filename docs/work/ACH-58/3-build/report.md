# ACH-58 build report

## Changed and why
- `orchestrator.mjs release` (new `lib/release.mjs`): `--fix`, `--big`, `--dry-run`, `--back`, `--only`. A merge makes no version.
- Watcher: a Merged card for every merged ticket, New version and Not up yet from what `release` recorded, silent about older merges.
- `Change: new|improved|fixed` in tickets and log entries; old `Version:` lines are still read. Templates updated.
- `update-running-copy.sh <version> [commit]` goes to a release, and now restarts the Discord watcher too (else old code keeps running).
- `status` and the Overview card show the live version and what waits. READMEs, SETUP.md, `docs/05-unverified.md`.

## Removed or simplified
- The version-per-merge code and its 25 or so tests, the release list and compare calls, version levels and type labels.
- The keeper's `AFTER` and `night-by-hand` hook, the script's default-branch logic, `version` in ticket state.

## Proof
- `sh scripts/gates.sh`: exit 0, 683 tests, 0 fail.
- Steps 1 to 14 by name in `docs/05-unverified.md`, with the three-group release notes. Steps 1, 8, 10, 14 fail when switched off.
- Browser check on the final code: 54 flows pass. Pictures: `.verify-evidence/overview-{390,1100,1440}-releases.png`.
- A separate Opus agent reviewed the diff: six findings by reading, all fixed (`--back` target, record before tagging, rollback label,
  one "on GitHub" test, finished-list versions), with three new tests. The record and finished-list fixes have no test of their own.

## Gate and check failures
- Old tests for per-merge versions, `version` fields and log lines: rewritten to the ticket's behaviour; two page fixtures got `release`.
- `release` clashed with an existing function in `orchestrator.mjs` (the first full test run hung): import renamed.
- Browser check 1: ids in a hover-only tooltip (2 flows); removed.
- One full run: `ship.test.mjs` "handled at once" failed on its timing; passed alone, in its file and in later full runs.

## Decisions to check
- A release that did not go live does not count as "the last version": its changes still wait; the number still moves on.
- `--back` goes to the version the live one replaced, not merely the next lower number.
- I wrote the code myself instead of delegating it (the brief would have repeated the whole trace); the review was delegated.

## Not verified
- Real GitHub, a real Docker app, real launchd restarts, a release killed while waiting (no card; its changes are listed again).
- Once after merge: `git pull` in the running copy and restart both services; it has no `release` command before that (SETUP.md).
- A long list of waiting changes makes a long card (notably a project with no version yet).
