# ACH-60 build report

## What changed and why
- After "go back", taken-back changes show apart in `status`, the Overview and `--dry-run`. A full release refuses without `--with-taken-back`; agreed, the notes list them as "live again".
- One function, `liveAt`, says what is live for `status`, the Overview and `release`, starting with the commit the app names.
- Both deploys failing records why; no version is named live until the app names its commit and answers, or a release or `--back` succeeds.
- No `deploy`: "released". A failed `pgrep` refuses an Achentic release. The "Not up yet" card carries the reason.

## Verdict findings
- First FAIL: `release` could not read a stored hash and fell back to the highest version; progress lines leaked into reasons; a hung app held the Overview 10 s.
- Second FAIL, 1: "was live" was read from a version's good or failed mark, but a failed version can be running. `--back` now stores the commit it takes out (`takenOut`), before it deploys. What the live commit holds is no longer listed as waiting.
- 2: the filter dropped any line with `->`, `%` or `...`, even the error. It now drops only whole lines in a known progress shape. Checked with real git refusing a tag.
- Smaller: a release without `deploy` ends the not-known state; readers always ask the app; one "name (id)" list.

## Judgement calls
- Naming a taken-back ticket with `--only` counts as agreeing to it.
- The Overview now runs each project's `commit` command at every refresh, with 2 s to answer.
- An unknown progress line stays in a reason: better noise than a lost error.

## Removed or simplified
- `versionRunning`, the "last version" base and the second `answers` are gone. Taken-back ids are worked out, not stored.

## Proof
- `sh scripts/gates.sh` ok, 724 tests. `drive.mjs all` on request: 60 of 60 flows. Each verdict finding has a test seen failing first.
- `tests.txt`: the release tests, and steps 2, 6 and 9 failing when switched off. `stand-in.txt`: release, back, merge, refused, agreed, notes.
- Pictures in `.verify-evidence/`: `overview-{390,1100,1440}-{taken-back,unknown-live,no-live-command}.png`.

## Gate failures
- Earlier tries: timing tests this change does not reach, mostly `ship.test.mjs:150`, which also fails on base 0cc67af. Not edited. `ship-race.patch` (not applied) is for its own ticket; a busy machine can still fail it.

## Not verified
- Real Docker or Compose output: those lines are handwritten.
- While it is not known what is live and the app names no commit, `--back` cannot tell that a failed version was running, and does not mark it.
- A real Docker app, a real Discord post, a real development copy with a release. No "before" picture: the ordinary card reads as it did.
