# ACH-86 build report

Goal: an approved ticket starts by itself when a place is free, and you can change the order and pause work.

## What changed
- A new service, `orchestrator/queue.mjs` (`com.achentic.queue`), starts a run for any project that has work.
- Order: breaking bugs, moved up, waited for by others, filed first. Pauses and order are kept on disk.
- A pause is honoured before each agent and before an automatic merge; the ticket waits with its work saved.
- Mission control has `GET /api/queue` and `POST /api/queue/{pause,resume,up}`. CLI: `pause`, `resume`, `move-up`.

## Removed or simplified
- `setup/bin/keep-tickets-running.sh`, its test and its fake-node states. The service replaces them.
- One ticket reader for runs and list (filing times and ACH-81's start helpers included); one path for both pauses.

## After the verifier's FAIL (a test failed first for each)
- A paused project's inbox notes are filed again, so a breaking bug there is listed and alerts.
- Answered arena calls and a reviewer's pass are kept on the ticket and not asked again. No merge until Resume, then the
  usual catch-up with the base (a conflict goes back to the builder).
- Pause, resume and move up make the queue look again at once. "Oldest" is the filing time for runs and list.
- One project resumes while all are paused. A ticket that cannot be resumed alone, and a nested list, are refused.

## Known limits
- A merge already begun is finished while paused (also one re-run after a stopped run), and so is an open pull request.
- A documentation writer paused between two of its own rounds starts its rounds again.
- A ticket already waiting for the notes folder keeps its place if its project is paused then.
## To do after the release
- `sh setup/bin/install-services.sh`, then the printed `launchctl` lines for `com.achentic.queue`. Until then no run
  starts by itself. Once loaded, every registered project with a ready ticket builds on its own.
- A release refuses while a run is at work, so `pause all` before it and `resume all` after.

## Proof
Done-check lines 1 to 11 are covered by `queue.test.mjs` (orchestrator and mission control), `install-services.test.mjs`
(start after a restart) and `parallel.test.mjs` (a finished ticket frees its place). After the FAIL the real service,
commands and server were run with the fake agent: findings 1 to 4 no longer occur.
## Gate failures and fixes
- `update-running-copy.test.mjs` counted 3 restarted services; a release restarts the queue too, so 4 and 8 now.
## Not verified
- The full `sh scripts/gates.sh` and the browser check are left to the run (watcher's note of 05:55). No page changed.
- launchd, a restart of the machine, the real Claude (also continuing a researcher's session), this machine's projects.
- Nothing in gate or CI files, `CLAUDE.md`, `.claude/` or `package.json` has to change.
