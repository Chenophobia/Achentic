# ACH-60 design

## Found
- `releaseStatus` and `planned` count what waits from the highest good version, not the live one. After `--back` that is the version gone back from: status says nothing waits, and the next release carries the change along unlisted.
- `records.live` stays on the old version when both deploys fail, so status names a version nobody has confirmed.
- `status` and the card print "is live" whether or not the project has a `deploy` command.
- The reason is the last 3 lines of stderr, which is where git and docker print progress.
- The active-run check treats any `pgrep` answer but 0 as "no run". The Discord card carries no reason at all.

## Shapes
- A stored list of taken-back ids, written by `--back` and cleared by releases: a second truth that drifts over several steps back.
- Derived (chosen): `liveAt` answers "what is live" for every reader. Waiting = tickets not in the newest good version the live commit contains; taken back = waiting, held by a good version outside its history, and not in the live commit.
- Unknown live: one stored reason, `records.unknown`, cleared by any confirmed deploy. While set, readers ask the app; it is known again when it names its commit and its address answers (the release's own test of "live"). Readers never write.
- `releaseStatus` stays synchronous and takes the running commit; only the CLI and the server ask for it.

## Removed or simplified
- `planned`'s separate `last` version goes: the live version is the one base for changes, notes, compare link and "nothing new".
- One `answers` (ACH-59's). No stored taken-back state. `records.live` is always a version; `records.astray` holds a put-back commit that has none.

## Files
`orchestrator/lib/{versions,release,alerts}.mjs`, `orchestrator.mjs`, `mission-control/{server.mjs,lib/data.mjs,public/index.html}`, demo home and the `overview` flow (pictures), release tests, the two READMEs, SETUP.md, `docs/05-unverified.md`.

## Decisions
- Option name: `--with-taken-back`. Naming a taken-back ticket in `--only` is agreeing to it; its notes mark it live again.
- A failed `--back` whose way back also fails counts as unknown too.

## Risks
- A deploy that exits non-zero while the app stays up and names its commit shows that commit's version at once: it is what runs.
- Taken back reads each version outside the live one's history; normally none or a few.
