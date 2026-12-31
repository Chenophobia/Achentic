# ACH-71 design

## Found
- `setup/bin/launchd/com.achentic.mission-control.plist` asks for `ProcessType` `Background`. That is the cause the ticket measured.
- Three other templates say `Background`, `development` has none. They stay.
- `setup/status.sh` lists installed services (loaded, runs, last exit) and never reads their class.
- `setup/agent-user/install-daemon.sh` also writes `Background`, for every job including `mission-control`.

## Shapes considered
1. Have a release rewrite and reload installed files. Ruled out by the ticket: it would replace hand-made files unattended.
2. A Node helper that parses plists for `status.sh`. More code than one value needs.
3. Chosen: change the one template value; in the existing `status.sh` loop, read the class with `sed` for the label `com.achentic.mission-control` and print it, plus the warning and commands on `Background`.
   `sed` over `plutil` so the test runs without macOS. A binary plist would read as "none"; the templates and hand-made files are XML.

## Choices
- Only `Background` warns. No `ProcessType` prints "none" and no warning.
- The warning says `--replace` rewrites every differing service file, because the owner's machine has hand-made ones.

## Removed or simplified
Nothing could go: the change is one value and one read in an existing loop, with no duplicate of it anywhere.

## Files
The mission-control plist, `setup/status.sh`, `orchestrator/test/install-services.test.mjs`, `docs/05-unverified.md`.

## Risks
- Speed under load cannot be measured here.
- The separate-user daemon (`install-daemon.sh`) keeps `Background`; outside this ticket's done-check, reported as a follow-up.
