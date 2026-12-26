# ACH-60 build report

## What changed and why
- What waits is now counted from the live version, not the highest one. That was the cause: after `--back` nothing looked pending and the next release carried the change along unlisted.
- Taken-back changes show apart in `status`, the Overview and `--dry-run`. A full release refuses without `--with-taken-back`; agreed, the notes list them as "live again".
- Both deploys failing records why; no version is named live until the app names its commit and answers, or a release or `--back` succeeds.
- No `deploy`: "released". Failure reasons keep the error lines, not progress. A failed `pgrep` refuses an Achentic release.
- The Discord "Not up yet" card now carries the reason; before it carried none.

## Judgement calls
- Naming a taken-back ticket with `--only` counts as agreeing to it.
- A `--back` whose way back fails also counts as not known.
- A deploy that exits non-zero while the app still answers with a commit shows that commit's version: it is what runs.

## Removed or simplified
- `planned`'s separate "last version" is gone; the live one is the only base. No stored list of taken-back ids.

## Proof
- Tests committed first and seen failing. `tests.txt`: names, results, and steps 2, 6 and 9 failing when switched off.
- `stand-in.txt`: release, back, merge, refused, agreed, notes.
- Pictures in `.verify-evidence/`: `overview-{390,1100,1440}-{taken-back,unknown-live,no-live-command}.png`. I read the 390 and 1440 ones; they showed "not live" under "not known", which I removed (flows re-run after).
- The demo home gained a live command and a failed 1.3.0 so the `overview` flow can show the three states.

## ACH-59 merged in (cf9d41d)
- Five conflicts. A release takes what the development copy runs and counts it from the live version. One `answers`.
- ACH-59 compared "nothing newer" with the highest version, so after `--back` it would have said so instead of refusing. New test, seen failing, then fixed.

## Gate failures
- Three rejections, all on timing tests this change does not reach; `ship.test.mjs:150` in every one. No test was edited for it.
- `ship`: its 150 ms timer must fire after the run first looks at the pull request. It fails on base 0cc67af too, and 3 of 3 with the check failing before the first look. ACH-59 hit and recorded the same.
- `check-request.test.mjs:93` (300 ms limit against a 600 ms builder) and `parallel.test.mjs:283` also failed once or more when busy.
- After the merge: `sh scripts/gates.sh` ok, 715 tests, load 3 to 4. The race is still there, so a busy machine can fail it again. `ship-race.patch` (not applied, 8 of 8 alone) repairs `ship` in its own ticket.

## Not verified
- That the gates pass on a busy machine. No "before" picture: the ordinary card reads as it did.
- A real Docker app, real `docker`/`git` progress text, a real failing `pgrep`, a real Discord post, a real development copy with a release.
- `drive.mjs all` after the merge: 60 of 60 flows passed.
