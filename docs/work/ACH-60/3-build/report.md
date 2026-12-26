# ACH-60 build report

## What changed and why
- After "go back", taken-back changes show apart in `status`, the Overview and `--dry-run`. A full release refuses without `--with-taken-back`; agreed, the notes list them as "live again".
- One function, `liveAt`, says what is live for `status`, the Overview and `release`. The commit live may have no version; notes and what waits then count from the newest good version it contains.
- Both deploys failing records why; no version is named live until the app names its commit and answers, or a release or `--back` succeeds.
- No `deploy`: "released". Failure reasons drop progress lines. A failed `pgrep` refuses an Achentic release. The "Not up yet" card carries the reason.

## Verdict findings (the non-author FAIL)
- 1: a failed deploy stored a short hash that `release` could not read, so it fell back to the highest version. A regression for `--back`, from this branch. Runs A, B and C are tests, seen failing.
- 2: progress is now recognised by the shape of the line, not by missing error words. The Compose lines from the verdict are a test.
- 3: the Overview waits 2 s for the app in the not-known state, not 10.
- 4: the two answers to "what is live" and the doubled bookkeeping (`restore`, `settle`) are merged. 5: README row updated.

## Judgement calls
- Naming a taken-back ticket with `--only` counts as agreeing to it.
- A `--back` whose way back fails also counts as not known.
- A deploy that fails while the app answers with a failed version's commit shows that version: it is what runs.

## Removed or simplified
- `versionRunning` and `planned`'s "last version" are gone; one `answers` (ACH-59's). No stored list of taken-back ids.

## Proof
- `sh scripts/gates.sh` ok, 720 tests. `drive.mjs all` on request: 60 of 60 flows.
- `tests.txt`: the release tests, and steps 2, 6 and 9 failing when switched off. `stand-in.txt`: release, back, merge, refused, agreed, notes.
- Pictures in `.verify-evidence/`: `overview-{390,1100,1440}-{taken-back,unknown-live,no-live-command}.png`.

## Gate failures
- Earlier tries: timing tests this change does not reach, mostly `ship.test.mjs:150`, which also fails on base 0cc67af. Not edited. `ship-race.patch` (not applied) is for its own ticket; a busy machine can still fail it.

## Not verified
- Real Docker or Compose output: the lines tested are handwritten, and progress of an unknown shape can still show.
- A commit command that hangs still holds the Overview up to 10 s in the not-known state.
- In that state, if the app cannot name its commit, a release counts from the last confirmed version.
- A real Docker app, a real Discord post, a real development copy with a release. No "before" picture: the ordinary card reads as it did.
