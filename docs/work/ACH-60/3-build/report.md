# ACH-60 build report

## What changed and why
- Taken-back changes show apart in `status`, the Overview and `--dry-run`. A full release refuses without `--with-taken-back`; agreed, the notes list them as "live again".
- One function, `askLive`, says what is live to every reader, `release` and `--back` included.
- Both deploys failing records why; no version is named live until the app names its commit and answers, or a release or `--back` succeeds.
- No `deploy`: "released". A failed or killed `pgrep` refuses an Achentic release. The "Not up yet" card carries the reason.

## Verifier findings, five rounds
- Taken back was worked out from version marks, then from the running commit, and each missed a failure state. It is now remembered; only what was really out of production is added.
- Failure reasons: progress is dropped by the shape of the line, and the last three other lines of each output always stay. On a long reason the card keeps the end.
- `run()` hands on the signal. An unreadable `live.json` names no version. An agreed dry run stops asking for the option.

## Judgement calls
- Naming a taken-back ticket with `--only` counts as agreeing to it.
- A failed release whose commit answers shows as that version, with earlier taken-back tickets still listed.
- After a double failure where the app names no commit, the next `--back` counts the failed version's tickets as taken back.
- `release` gives the `commit` command and address the same two seconds as `status`.

## Removed or simplified
- `seenRunning`, release's `liveNow`, `versionRunning`, the "last version" base and the second `answers` are gone.

## Proof
- `sh scripts/gates.sh` ok, 744 tests. `drive.mjs all` on request: 60 of 60 flows. Each finding had a test seen failing first.
- `tests.txt`: the release tests, and steps 1, 2, 5, 6 and 9 failing when switched off. `stand-in.txt`: release, back, merge, refused, agreed, notes.
- Pictures in `.verify-evidence/`: `overview-{390,1100,1440}-{taken-back,unknown-live,no-live-command}.png`.

## Gate failures
- Earlier tries: timing tests this change does not reach, mostly `ship.test.mjs:150`, which fails on base 0cc67af too. Not edited; `ship-race.patch` (not applied) is for its own ticket.

## Not verified or left
- Real Docker, Compose or Discord; a development copy with a release. No "before" picture: the ordinary card reads as it did.
- Some tool chatter can stay in a reason. `--back` after a hand move to a failed version returns to the recorded live one (README).
- Two default arguments that only tests use.
