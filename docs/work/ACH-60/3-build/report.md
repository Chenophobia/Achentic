# ACH-60 build report

## What changed and why
- After "go back", taken-back changes show apart in `status`, the Overview and `--dry-run`. A full release refuses without `--with-taken-back`; agreed, the notes list them as "live again".
- One function, `askLive`, says what is live to `status`, the Overview, the dry run, `release`, `--only` and `--back`.
- Both deploys failing records why; no version is named live until the app names its commit and answers, or a release or `--back` succeeds.
- No `deploy`: "released". A failed or killed `pgrep` refuses an Achentic release. The "Not up yet" card carries the reason.

## The last verdict's findings
- 1: two answers to "what is live", and "taken back" worked out from the running commit. Now one answer, and the ids are remembered until an agreed release carrying them is confirmed. A table test of six states, plus a second `--back`, holds status, Overview, dry run and the refusal together.
- One more case found the same way: moved back by hand, then an agreed release that failed and kept running. Test added.
- 2: `run()` hands on the signal as `killedBy`; only a plain exit 1 means no run.
- 3: the last three non-progress lines of each output are always kept, error lines are added. Git pull's lines are progress.
- `--back` no longer says a version replaced itself.

## Fourth verdict
- A version that was only attempted was counted as having run. Now the running commit decides what `--back` takes out, also after a `--back` that failed.
- With no version yet the app's commit is no longer shown as one. Git's detached-head advice and docker's default-tag line are progress.
- Left as is: two default arguments that only tests use; removing them means rewriting mission control tests.

## Judgement calls
- Naming a taken-back ticket with `--only` counts as agreeing to it.
- A failed release whose commit answers shows as that version, with its earlier taken-back tickets still listed as taken back.
- After a double failure where the app names no commit, `--back` cannot rule out the failed version, so its tickets become taken back. When the app names a commit, that alone decides.
- Release now gives the `commit` and address the same two seconds as `status`.

## Removed or simplified
- `seenRunning`, release's `liveNow`, `versionRunning`, the "last version" base and the second `answers` are gone.

## Proof
- `sh scripts/gates.sh` ok, 741 tests. `drive.mjs all` on request: 60 of 60 flows. Each finding had a test seen failing first.
- `tests.txt`: the release tests, and steps 1, 2, 5, 6 and 9 failing when switched off. `stand-in.txt`: release, back, merge, refused, agreed, notes.
- Pictures in `.verify-evidence/`: `overview-{390,1100,1440}-{taken-back,unknown-live,no-live-command}.png`.

## Gate failures
- Earlier tries: timing tests this change does not reach, mostly `ship.test.mjs:150`, which also fails on base 0cc67af. Not edited; `ship-race.patch` (not applied) is for its own ticket.

## Not verified
- Real Docker or Compose output: those lines are handwritten. A `commit` command slower than two seconds counts as unnamed.
- A real Docker app, a real Discord post, a real development copy with a release. No "before" picture: the ordinary card reads as it did.
