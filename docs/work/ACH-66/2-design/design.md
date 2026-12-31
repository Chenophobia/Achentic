# ACH-66 design

## Found
- The board reads ticket files in the ticket copy, state, decision log and inbox. Nothing knows about pull requests that file tickets.
- `forecastIds` (sensors/lib/tickets.mjs) numbers inbox, error, issue and live-check tickets from the copy and log only.
- A run does not level the copy at start unless `publish` is set or a ticket is merging, contrary to the ticket's Known section.

## Shapes considered
1. Ask GitHub from the request that builds the board. Rejected: slows pages and grows with them.
2. Cache in mission control's memory. Rejected: the orchestrator, sensors and intake could not number from it.
3. A record beside the ticket copy, `<repo>/.git/achentic-filed.json`, refreshed by a timer. Chosen.

## Chosen
- `orchestrator/lib/filed.mjs`: `askFiled` (at most once a minute per project) writes `{askedAt, unreachable, tickets:[{id, state, number, url, text, oid}]}`;
  `levelFiled` brings a merged filing into the copy under the errand lock, only when the copy is clean and on base.
- `forecastIds` counts the record's numbers, so every numbering path does without a new argument.
- Mission control ticks apart from requests. Requests only read the record. A view-only copy asks but never levels.
- A record entry whose id is not yet in the copy, state or log is a card: `proposed` while open, `queued` once merged. Same id before and after.
- A run levels at start when the record holds entries.

## Removed or simplified
- `inboxEntries` was written twice (data.mjs, pipeline.mjs); now once in sensors/lib/tickets.mjs.

## Files
filed.mjs (new), gh.mjs unchanged, sensors/lib/tickets.mjs, pipeline.mjs, orchestrator.mjs, mission-control server.mjs, data.mjs, index.html,
fake-gh.mjs, tools/verify (flow + fake gh so the demo never calls GitHub), tests, READMEs, docs/05-unverified.md.

## Risks
- A 60 s limit and "within a minute" meet exactly: worst case is about 62 s.
- Sensors and intake number from the last record; with mission control stopped it can be old.
- A pull request that files a number already in the copy is not shown as a second card.

## Merging ACH-65 (server answers from a worker thread)
- `asks()` moves to `lib/worker.mjs`; `server.mjs` takes master's shape.
- The watcher runs git synchronously, so it gets its own thread (`lib/watcher.mjs`), not the main or reader thread.
- Review note closed: an unreachable remote during levelling now sets `stuck`, so the banner says it.
- `inboxEntries` and `filedRecord` use master's kept readers, or each request would re-read them.
