# ACH-86 build report

Goal: an approved ticket starts by itself when a place is free, and you can change the order and pause work.

## What changed
- A new service, `orchestrator/queue.mjs` (`com.achentic.queue`), starts a run for any project that has work.
- Order: breaking bugs, moved up, waited for by others, oldest. Pauses and order are kept on disk.
- A pause is honoured before each agent; the ticket waits with its work saved. A held breaking bug raises one alert.
- Mission control has `GET /api/queue` and `POST /api/queue/{pause,resume,up}`. CLI: `pause`, `resume`, `move-up`.

## Removed or simplified
- `setup/bin/keep-tickets-running.sh`, its test and its fake-node states. The service replaces them.
- The account-limit pause and the owner's pause share one path. Runs and the queue list share one ticket reader.
- In the merge, ACH-81's own "is it breaking" and "may it start without notes" helpers went into that reader.

## Merge with ACH-81 (notes folder)
- The queue list gives "Waiting for the notes folder" as a reason; its test line failed before the change.
- Not handled: a ticket already waiting for the notes folder keeps its place if its project is paused then.

## To do after the release
- Run `sh setup/bin/install-services.sh`, then the printed `launchctl` lines for `com.achentic.queue`. Until then no run
  starts by itself, and the old helper script is gone.
- Once it is loaded, every registered project with a ready ticket builds on its own. `pause` stops that.
- A release refuses while a run is at work, so `pause all` before it and `resume all` after.

## Proof, by done-check line (`queue.test.mjs` in `orchestrator/test` unless marked "page server")
1 service builds and merges with no command; plist has RunAtLoad and KeepAlive (`install-services.test.mjs`). 2 order test.
3 page server: one list; paused and release reasons. 4 move-up tests, both places. 5 pause scopes; agent finishes its step.
6 breaking bug alert. 7 places go to others. 8 order and pauses in a new process and server. 9 already true before:
`parallel.test.mjs`, "a free place is filled at once". 10 two starts build once. 11 page server: routes behind sign-in.

## Gate failures and fixes
- `update-running-copy.test.mjs` counted 3 restarted services. A release now restarts the queue too, so it keeps no old
  code. I changed the expected counts to 4 and 8 for that reason.

## Not verified
- The full `sh scripts/gates.sh` and the browser check are left to the run, as the watcher's note of 05:55 asked.
- launchd itself, a restart of the machine, the real Claude, and this machine's own projects.
- No page changed, so I asked for no browser check. The buttons come with the pages ticket.
- Nothing in gate or CI files, `CLAUDE.md`, `.claude/` or `package.json` has to change.
