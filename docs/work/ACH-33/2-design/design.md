# ACH-33 design

## Found
`orchestrator/lib/alerts.mjs` builds four plain-text messages and posts `{username, content, allowed_mentions, flags:4}`. Three faults (ticket's Known section): (1) the mission control link uses `repoTitle` (GitHub name) for both the shown project text and the `#<slug>` anchor; mission control matches the home folder name (`app.name`), never plumbed through as the link slug. (2) Kuma's heartbeat `time` ("...08:11:59.588", no zone) goes through `new Date(...).toISOString()`; V8 reads a zone-less, space-separated string as local time, so it drifts by the machine's offset. (3) `checkAlertFiles` reuses one `repoTitle` value as both title-subject and project line, printing the project twice (or the raw key twice, when unmatched).

## Shape chosen
One embed-builder per kind, returning `{color, title, fields, timestamp}`; a shared `post()` wraps it as `{username, content:"", embeds:[embed], allowed_mentions}`. Shared helpers: `fieldStamp` (`<t:unix:t|f>`, "today" picked by UTC date vs `now()`), `shortNameOf`/`mergedSentence`/`blockSentence` (`Short name:`/`In one sentence:` lines, else heading/Goal fallback, capped), `clip` (300/256). Alert-file subject/project now split from the matched app's name instead of one reused value. Considered patching the three faults in place first, but Part 2 replaces the whole render path, so that would redo the same lines twice.

## Removed or simplified
`quote()`, `cap()`, `MESSAGE_LIMIT`/`REASON_LINES`/`REASON_CHARS`, and the four `*Message()` string builders are deleted — the embed/field shape replaces markdown quoting and the content cap with per-field caps; nothing carries over. `flags: 4` is dropped (it hides the embed).

## Files touched
`orchestrator/lib/alerts.mjs`, `orchestrator/test/alerts.test.mjs`, `orchestrator/README.md` (its "Alerts to Discord" section described the old format). `orchestrator/lib/alertfiles.mjs` re-checked, untouched: it only writes/clears the file, not its rendering.

## Risks
"First sentence, attribution stripped" and "file paths taken out" are judgment calls the ticket doesn't pin to exact strings; tests assert the behaviour this design chose. Existing tests assert the old plain-text content verbatim; all change to assert on `embeds[0]` shape, per the ticket's Part 2.
