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
- None. The one full `drive all` request timed out in the runner after 45 passing flows; four of the rest were run singly and passed.

## Not verified
- `disk` flow (request limit). No "before" picture: the ordinary card reads as it did.
- A real Docker app, real `docker`/`git` progress text, a real failing `pgrep`, a real Discord post.
