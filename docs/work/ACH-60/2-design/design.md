# ACH-60 design

## Found
- `releaseStatus` and `planned` count what waits from the highest good version, not the live one. After `--back` that is the version gone back from: status says nothing waits, and the next release carries the change along unlisted.
- `records.live` stays on the old version when both deploys fail, so status names a version nobody has confirmed.
- `status` and the card print "is live" whether or not the project has a `deploy` command.
- The reason is the last 3 lines of stderr, which is where git and docker print progress.
- The active-run check treats any `pgrep` answer but 0 as "no run". The Discord card carries no reason at all.

## Shapes
- Working "taken back" out from the versions and the running commit: tried first, and wrong. A failed agreed release can leave its commit running, and then the ticket looked live.
- Remembered (chosen): `records.takenBack` gets what `--back` took out of production, and whatever already counts as taken back when a release is attempted; only a confirmed release carrying a ticket removes it. A version live by its tag but not in the running commit still counts too (moved by hand).
- Unknown live: one stored reason, `records.unknown`, cleared by any confirmed deploy. What was live is what the app names; only when it names nothing does `records.tried`, a failed version not ruled out, count as possibly running.
- `askLive` is the one question about what is live, for every reader, release and `--back` included.

## Removed or simplified
- `planned`'s separate `last` version, `seenRunning`, release's own `liveNow` and `takenOut` are gone.
- One `answers` (ACH-59's). `records.live` is always a version; `records.astray` holds a put-back commit that has none.

## Files
`orchestrator/lib/{versions,release,alerts,proc}.mjs`, `orchestrator.mjs`, `mission-control/{server.mjs,lib/data.mjs,public/index.html}`, demo home and the `overview` flow (pictures), release tests, the two READMEs, SETUP.md, `docs/05-unverified.md`.

## Decisions
- Option name: `--with-taken-back`. Naming a taken-back ticket in `--only` is agreeing to it; its notes mark it live again.
- A failed `--back` whose way back also fails counts as unknown too.

## Risks
- A deploy that exits non-zero while the app stays up and names its commit shows that commit's version at once: it is what runs.
- Taken back reads each version outside the live one's history; normally none or a few.
