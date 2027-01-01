# ACH-96 build report

## What changed and why
- Each card now names its project folder, and `channelFor` in `orchestrator/lib/alerts.mjs` picks that project's address or the common one.
- `orchestrator/alerts.mjs` hands the settings to the watcher.
- `setup/bin/run-tickets.sh` removes every setting that begins with `ACHENTIC_DISCORD_WEBHOOK_URL`.
- A failed post names the setting and the status or kind of error (line 9).
- An alert file goes to the longest folder name that fits, so `my-app-…` is not taken for a project `my`.

## Removed or simplified
- The one-name `unset` is replaced by the prefix loop, and the two-part empty test in `post` is one test. Nothing else could go.

## Proof
- `node --test` on `alerts`, `run-tickets` and `private-names`: 42 of 42 pass.
- `sh scripts/gates.sh quick`: `gates: quick ok`.
- With the three source files put back, the 7 new tests fail and the other 35 pass.
- One watcher pass sequence with made-up projects `my-app` and `notes`, servers on 7331 and 7332 (`.verify-evidence/ach-96-pass.txt`):
  - 7331: `New version: my-app 1.1.0`, `Blocked: Stuck in my-app`, `Down: Live check`.
  - 7332: `New version: notes 1.1.0`, `Blocked: Stuck in notes`, `Down: Errors`.
  - Log only (no common address in that run): `Down: Backup service`.

## Gate failures
None.

## Not verified
- Nothing was sent to real Discord, and `~/.achentic/env` was not read.
- A channel that accepts the connection and never answers was not tried; the existing 10 s limit covers it.
- The record in test 7 is made by the new code with only the common address; its shape is unchanged.
- The watcher pass shows new version, blocked and alert-file cards; the other kinds are shown by tests only.

## Since the last verdict
- Judged: `1621ff5`; GitHub then failed on `0e27fe9`, 1 of 1280 tests.
- `ENOTEMPTY` removing `home/notes` at the end of `mission-control/test/review.test.mjs`: its cleanup did not wait for the detached `decide` run, which still held the lock in 2 of 3 local runs. The cleanup now waits for the lock to go; 6 of 6 runs then found it free. No assertion changed. The test is the same on `master`, so this was not caused by the channels.
- `ENOTEMPTY` itself did not happen locally.

## For the documentation writer
- `orchestrator/README.md` (alerts and settings table) and `setup/SETUP.md` step 7: a project gets its own channel with `ACHENTIC_DISCORD_WEBHOOK_URL_<FOLDER>` (folder under `~/.achentic`, capitals, `_` for anything but A-Z and 0-9), then the watcher is restarted. Empty or unset means the common address.
- Folders that differ only in punctuation share one setting. A letter such as `é` counts as `_`, since a setting name cannot hold it.
- `docs/05-unverified.md`: the proof and limits above.

There is a private note in `.verify-evidence/private-note.md`.

## Checklist
1. `channelFor` in `orchestrator/lib/alerts.mjs`; test "every kind of card goes to its own project's channel and to no other" (`my-app`, `_MY_APP`).
2. Every `send` names its folder; the same test and "a merge read from a clone, or of a watched repository that is a project's, …".
3. Fallback in `channelFor`; test "without an address of its own, and for a card of no project, the common channel is used".
4. Machine cards carry no folder; same test as 3.
5. Test "with only a project's address its cards are posted and the others are logged".
6. Test "a channel that refuses or does not answer holds back only its own cards, and no address is logged".
7. Record shape unchanged; test "adding a project's address posts nothing again that the one channel already got".
8. Loop in `setup/bin/run-tickets.sh`; test "no Discord address reaches the run, whatever its project, and the other settings do".
9. Failure lines in `post`; the test of line 6.
10. `post` sends no `username` or `avatar_url`; `assertCardShape` in `orchestrator/test/alerts.test.mjs`.

## Beyond the checklist
The longest-folder-name rule for alert files, and the cleanup wait in `mission-control/test/review.test.mjs`.
