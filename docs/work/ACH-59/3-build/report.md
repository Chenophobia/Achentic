# ACH-59 build report

## Changed, and why
- `orchestrator/development.mjs`: a keeper (LaunchAgent) holds each project's port and forwards to the instance on port+1 or +2. A new merge is started beside the old one and takes over only when it answers, so the address never goes down.
- Release takes the copy's commit; mission control shows the copy, points a finished ticket's Preview at it, and has a view-only mode; the Merged card links it; status, the services and the docs know it. The app gets its folder in `DEVELOPMENT_DATA`.
- `update-running-copy.sh` also restarts the keeper (so it runs the released code). Its test and the services test expect the extra service.

## Removed or simplified
- `preview.mjs` lost its own read-JSON, git, commit lookup, alive and log tail. The address check of `release.mjs` is now shared.

## Proof
- `sh scripts/gates.sh`: `gate: no comments`, `gate: tests`, 701 pass, 0 fail, `gates: ok`.
- Tests per step, and the switch-offs for 3, 5, 6, 8, 11 that each made them fail: `docs/05-unverified.md`.
- `drive.mjs development` and `view-only`: PASS at 1440, 1100, 390. Pictures of the card up and down: `.verify-evidence/development-{390,1440}-card-{up,down}.png`.
- Stand-in logs:
```
[merged APP-2] 08:43:48.962Z
08:43:49.538Z starting bf145ab on port 7165
08:43:49.781Z bf145ab (APP-2) answers; the copy now runs it
[merged APP-3] 08:43:49.903Z
08:43:50.540Z starting 992ee01 on port 7164
cannot start: missing setting
08:43:50.862Z alert: app: the development copy did not take APP-3, and the one before it keeps running
```

## Failures and how they were resolved
- Guides test: documented `ACHENTIC_DATA` is read by no code; renamed to `DEVELOPMENT_DATA`.
- A timing test ("two tickets already merging") failed once under load; passed alone and in the next full run.
- Browser flow: hash navigation fires no load event; routed by `location.hash`. A picture showed "No live preview is set up" beside a working Preview; fixed.
- Independent review (I wrote the code myself and delegated only the review): fixed a restarted copy staying down on low disk, a full disk crashing the keeper, leftovers of a crashed instance, slow sequential stop, a locked checkout.

## Not fixed, for the owner to weigh
- On a GitHub project, if the copy runs a commit that exists only in the clone, a release tags it (its objects go to GitHub with the tag, not onto the base branch).
- A second failing merge updates the one alert but posts no second card. A state that answers and then keeps crashing is restarted without an alert.
- A keeper killed outright finds orphans only by their working folder.

## Not verified
- launchd, a machine restart, the private network's web server, a real app or container, real GitHub and Discord, `status.sh` with a real copy, the full `drive.mjs all` (the on-request run timed out).
- Two of my test servers (ports 7161, 7162, from the run with stopping switched off) could not be ended from a later command; they run from this run's temp folder.
