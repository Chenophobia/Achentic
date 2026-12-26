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

## Gate failures
- The orchestrator's gates failed two tests in `ship` and `check-request`. Not caused by this change, and not fixed here: a test is not edited to pass a gate.
- `ship.test.mjs:150` fails on the base commit 0cc67af too (2 of 6 idle, 6 of 6 under load); `check-request.test.mjs:93` failed there 1 of 6 under heavy load.
- Cause of `ship`: its 150 ms timer must fire after the run first looks at the pull request. Under load the look came at +202 ms, saw the failed check, and rebuilt that ticket first. Fix for its own ticket: fail the check once the third build has started.
- Cause of `check-request`: a 300 ms limit must end before a 600 ms builder does; the log says the builder finished first.
- Two reruns here still exited 1 (693 of 695), on a busy machine: `ship` both times, then `check-request` once and `parallel.test.mjs:283` once (passes alone).
- One full `drive all` request timed out in the runner after 45 passing flows; four of the rest passed singly.
- Second rejection: `ship` alone, and again here at load 3 to 14 (694 of 695). With the check failing before the first look it fails 3 of 3, no load needed. `ship-race.patch` (not applied) waits for the events instead: 8 of 8 passed, 3 of them with every `gh` call 1 s slow. It needs its own ticket, merged before this one is tried again.

## Not verified
- `disk` flow (request limit). No "before" picture: the ordinary card reads as it did.
- A real Docker app, real `docker`/`git` progress text, a real failing `pgrep`, a real Discord post.
