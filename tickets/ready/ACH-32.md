# A Discord alert's mission control link opens its own project, and a Down time is right all year

## Goal
Two small faults in the Discord watcher from ACH-26, found when it was run against the real Mac mini on 2026-12-21: the mission control link in a Learn-Japanese-Anki message opens "All" instead of that project, and the time a site went down can be an hour off in summer.

## Done-check (must be able to pass or fail)
New tests go in `orchestrator/test/alerts.test.mjs`.
1. Every mission control link in a Blocked or Merged message uses the project's folder name under the home (the name mission control matches in `#<project>`), not its GitHub name. The GitHub name stays as the text the message shows. A test with a project folder `learn-japanese-anki` whose GitHub name is `Learn-Japanese-Anki` shows the link ends in `/#learn-japanese-anki` and the text says `Learn-Japanese-Anki`.
2. Uptime Kuma heartbeat times (`"2026-12-21 08:11:59.588"`, no zone) are read as UTC whatever the machine's time zone. A test run with `TZ=Europe/Lisbon` and a heartbeat in July shows the Down message's Discord timestamp is the UTC moment of that heartbeat.
3. An alert file whose key names a project (`<project>-<what>`) shows the project once: line 1 says what is wrong after the project name, line 2 does not repeat it as the only fact. For a key that names no project, line 2 says `Mac mini`.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 3, each failing without the change.
- In the report, the text of one Merged message for a project whose folder and GitHub names differ, as the stand-in webhook received it.

## Known
- Run for real on 2026-12-21 against a stand-in webhook: the Learn-Japanese-Anki Merged message linked `…:8443/#Learn-Japanese-Anki`; mission control's project tabs match on the folder name and fall back to All when nothing matches.
- The Mac mini's clock zone is WET, which is UTC only in winter.
- An alert-file Down today reads `🔴 **Down · dryrun-test** …` then `dryrun-test · since …`: the key appears twice.
- Do not start mission control while you build this, and do not touch `mission-control/public/index.html`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-32`. Do not push.
