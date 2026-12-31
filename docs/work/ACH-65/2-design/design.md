# ACH-65 design

## Found
- One round of one page works out each project's tickets 3 to 4 times. Nothing is kept between requests.
- Each time: all files re-read, git started per merged ticket and tag, ADR.md parsed again for every `isJudged` (quadratic).
- Session records are kept by mtime for `activity` and, separately, for `sessionSteps`; a grown file is read whole.
- All of it is synchronous on the server thread, so even a 404 waits.

## Shapes considered
1. Keep whole answers, invalidate by fingerprint or `fs.watch`. A missed input is stale for ever, and a run ending changes no file.
2. A short time-to-live on answers. Re-reads after it expires (fails points 1 and 3) and hides changes until it does.
3. Keep the inputs: a file by its stat, a git answer by the stat of HEAD, refs and config, a session record as a running
   digest fed only the appended bytes. The code that builds answers is unchanged, so answers are the same.
4. For answering while working: make every reader async (rewrites all of data.mjs and shared libs), or run the
   unchanged synchronous code in one worker thread.

## Chosen: 3, plus a worker thread
- `orchestrator/lib/kept.mjs`: opt-in. Only the mission control worker turns it on; the orchestrator reads as before.
- A git answer about a full commit id (tickets at a version) is kept for ever, so a builder's commit does not redo them.
- The live-commit command keeps its answer for 5 s, and is asked again at once when releases.json, live.json or refs change.
- `lib/worker.mjs` holds the API. server.mjs keeps sign-in, static files and request checks. Disk room stays on the
  main thread and is passed in (tests inject a function, which cannot cross to a worker).

## Removed or simplified
- data.mjs `read`, `json`, `git`, `jsonLines` catch blocks: replaced by the shared `readText`, `readJson`, `quietGit`.
- transcript.mjs: two caches, two parsers and the `stamp` function become one digest per file.
- `repoTitle` uses `quietGit`; `pending` uses `readJson`.

## Files
kept.mjs (new), proc, state, decisions, versions, checklist, pipeline (one read), sensors/lib/log, mission-control
server, worker (new), data, transcript, recent, monitoring; tests; README line; docs/05-unverified.md.

## Risks
- A git object that arrives with no ref, HEAD or config change would keep a failed lookup until one changes.
- A live app changed by hand, with no record, shows up to 5 s later.
- A record rewritten in place with the same last 64 bytes before the old end would be missed; records only grow.
