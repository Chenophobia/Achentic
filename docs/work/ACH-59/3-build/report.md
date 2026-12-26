# ACH-59 build report

## Changed, and why
- `orchestrator/development.mjs`: a keeper (LaunchAgent) holds each project's port and forwards to the instance on port+1 or +2. A new merge starts beside the old one and takes over only when it answers.
- Release takes the copy's commit; mission control shows the copy, points a finished ticket's Preview at it, and has a view-only mode; the Merged card links it; status, the services and the docs know it. The app gets its folder in `DEVELOPMENT_DATA`.
- `update-running-copy.sh` also restarts the keeper. Its test and the services test expect the extra service.

## Removed or simplified
- `preview.mjs` lost its own read-JSON, git, commit lookup, alive and log tail. The address check of `release.mjs` is now shared.

## Proof
- `sh scripts/gates.sh`: 702 pass, 0 fail, `gates: ok`. `drive.mjs all` on request: 60 of 60 pass in 315 s.
- Tests per step, switch-offs for 3, 5, 6, 8, 11 and the stand-in logs: `docs/05-unverified.md`.
- Pictures of the card: `.verify-evidence/development-{390,1440}-card-{up,down}.png`.

## Sent back (2): the whole check timed out
- No flow failed. Older flows took about 592 s of 600 s; my two added about 29 s. My first `all` request timed out for this reason and I misread it.
- `tools/verify/drive.mjs` now runs two at a time: no assertion changed, a new test failed before it, 315 s after it. Not tried on a heavily loaded machine.

## Sent back (1): the gates failed. Not fixed in code, the owner decides
- `ship.test.mjs:166` races its own 150/300 ms timers against the run's first look. It fails on the base commit too: under load, and every time that look is 400 ms later. This ticket changes no file it runs.
- Two other timing tests also fail under load, one of them or both on the base as well. So a rerun on a busy machine can fail again.
- A tested repair of the merging test is in `ship-test.patch` beside this report (`git apply`). Not applied: a build does not edit a test to pass the gates.

## Failures and how they were resolved
- Guides test: documented `ACHENTIC_DATA` is read by no code; renamed to `DEVELOPMENT_DATA`.
- Browser flow: hash navigation fires no load event; routed by `location.hash`. A picture showed "No live preview is set up" beside a working Preview; fixed.
- Independent review fixed: a restarted copy staying down on low disk, a full disk crashing the keeper, leftovers of a crashed instance, slow sequential stop, a locked checkout.

## Not fixed, for the owner to weigh
- On a GitHub project, if the copy runs a commit that exists only in the clone, a release tags it.
- A second failing merge updates the one alert but posts no second card. A state that answers and then keeps crashing is restarted without an alert.
- A keeper killed outright finds orphans only by their working folder.

## Not verified
- launchd, a machine restart, the private network's web server, a real app or container, real GitHub and Discord, `status.sh` with a real copy.
