# Discord gets a message only when a ticket is blocked, its work is merged on GitHub, or something is down

## Goal
The owner, 2026-12-21: "I wanted to have more structure and I wanted to push less things. So only give me something when there is a block or whenever there is a final merge or something like that." After this, one watcher in the repository is the only thing that posts to Discord, it posts three kinds of message and nothing else, and every message has the same shape.

## Done-check (must be able to pass or fail)
New tests go in `orchestrator/test/alerts.test.mjs`, with a local stand-in for the Discord webhook, the existing stand-in for `gh` (`orchestrator/test/fake-gh.mjs`, extend it rather than writing a second one) and a stand-in Uptime Kuma status page. Every repository a test makes gets its own git identity.
1. One sender. A long-running watcher, `node orchestrator/alerts.mjs` (with `--once` for a single pass), is the only code in the repository that posts to Discord. `notify()` in the orchestrator keeps writing its log line but never posts. The orchestrator, the sensors and intake no longer read `ACHENTIC_DISCORD_WEBHOOK_URL`. A test shows that a ticket's steps, a failing sensor and an intake issue, all with the webhook variable set, make no request to it.
2. Blocked. A ticket whose status in `<home>/<app>/state.json` is `blocked` and has stayed blocked with the same reason for 10 minutes (`ACHENTIC_ALERT_BLOCK_GRACE`, in seconds) is posted once. A block that turns into any other status within that time is never posted. The same ticket blocked again later with a different reason is posted again; with the same reason it is not.
3. Merged. A pull request merged into a watched repository's default branch on GitHub is posted once when it carries tickets: its head branch is `agent/<ID>`, or its title names ticket ids. The message lists each ticket id with its title (from `tickets/ready/<ID>.md` in the project's repository, else from the pull request title), at most 10, then "and N more". Pull requests without a ticket (a thread's branch, Dependabot) are not posted. A ticket merged on the machine (status `merged` without a pull request) is not posted. GitHub is asked every 5 minutes with a time limit; when `gh` fails, one log line says so and the next look tries again; nothing is posted about it.
4. Down and Back up.
   a. Live site: for each project whose `<home>/<app>/monitoring.json` names an Uptime Kuma status page (`uptime.url`, `uptime.statusPage`), the watcher reads `GET <url>/api/status-page/heartbeat/<slug>` every minute. Two failed heartbeats in a row: one Down message with the monitor's name and the last error. When it answers again: one Back up message that says how long it was down. A status page that cannot be read is logged, not posted.
   b. Alert files: a file `<home>/alerts/<key>.txt` means Down while it exists (first line: what is wrong, the rest: details); removing it posts Back up. A file must be there for two passes in a row before it is posted.
   c. The sensors use alert files instead of posting: the live check writes one when it fails and could not file a ticket (ticket cap reached, repository busy) and removes it when the check passes again; the errors sensor writes one when the error tracker does not answer or live errors wait because the ticket cap is reached, and removes it when that is over. "Unreachable" is left to Uptime Kuma (4a), so the live check writes no file for it.
5. One layout. Every message is plain text in this shape, nothing more:
   - line 1: an icon, then in bold the kind and its subject, then the short title. Icons: ⛔ Blocked, 🔴 Down, ✅ Merged, 🟢 Back up.
   - line 2: the project's GitHub name (as mission control shows it), then when (a Discord timestamp `<t:unix:t>`, so it shows in the reader's own time), then one fact (attempts, the branch it went into, how long it was down).
   - line 3, only for Blocked and Down: the reason as a quote, at most 3 lines and 300 characters.
   - last line, small text (`-# `): the links, as masked links. Blocked: mission control `<ACHENTIC_MC_PUBLIC_URL>/#<project>`. Merged: the pull request and mission control. Down: the status page.
   Examples the tests check exactly (times shown as Discord timestamps in the real text):
   ```
   ⛔ **Blocked · ACH-26** Discord gets a message only when…
   Achentic · since <t:…:t> · attempt 3 of 3
   > Gates failed: 3 mission-control tests failing
   -# [Open in mission control](https://example/#Achentic)
   ```
   ```
   ✅ **Merged · Learn-Japanese-Anki #8** into main
   LJA-19 Talk tab: typed conversation partner
   LJA-20 …
   -# [Pull request](https://github.com/…/pull/8) · [Mission control](https://example/#learn-japanese-anki)
   ```
   ```
   🔴 **Down · Learn Japanese (public)** not answering
   Learn-Japanese-Anki · since <t:…:t>
   > 502 Bad Gateway
   -# [Status page](http://…/status/learn-japanese-anki)
   ```
   ```
   🟢 **Back up · Learn Japanese (public)**
   Learn-Japanese-Anki · down for 14 min
   ```
   Every post sends `username: "Achentic"`, `allowed_mentions: { parse: [] }` and `flags: 4` (no link previews), and is under 2000 characters.
6. No repeats, no flood. What was posted is kept in `ACHENTIC_NOTIFY_SEEN` (default `<home>/alerts.seen.json`). On the very first pass, with no such file, the current state of tickets, pull requests, status pages and alert files is taken as the starting point and nothing is posted. A post that fails is tried again at the next pass and is never posted twice. A restart of the watcher posts nothing that was posted before.
7. Settings: `ACHENTIC_DISCORD_WEBHOOK_URL` (unset: each message that would be posted is written to the log, nothing is posted), `ACHENTIC_MC_PUBLIC_URL`, `ACHENTIC_NOTIFY_REPOS` (extra repositories to watch, colon-separated), `ACHENTIC_ALERT_BLOCK_GRACE`. Watched repositories are every `<home>/<app>/repo` plus `ACHENTIC_NOTIFY_REPOS`; two clones of the same GitHub repository are asked once.
8. Docs: `orchestrator/README.md` (the row that says every step is posted goes), `sensors/README.md`, `intake/README.md`, `setup/SETUP.md` and the top `README.md` say what is posted, when, with one example of each kind, and how to run the watcher.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 6, each failing without the change, also passing with `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1`.
- In the report, the exact text of one message of each kind as the stand-in webhook received it.
- In the report: what was only run against stand-ins (GitHub, Discord, Uptime Kuma), naming the `gh` commands, JSON fields and Kuma fields that were assumed.

## Known
- Today the posting is done by a script on the Mac mini outside the repository, which watches every `state.json`. From 2026-12-18 22:00 to 2026-12-21 09:50 it posted 91 messages, 48 of them in the last day: 36 tickets merged on the machine, 24 tickets going back to "resume" (a status it had no wording for), 11 blocks, 9 "pull request ready for you", 8 "waiting for a push", 2 "ready to merge" and 1 "merging". 7 of the 11 blocks were over within 2 minutes because the night keeper retried them. Under the rules above, the last day would have had 3 blocks and 10 merges.
- In pull request mode a ticket's state carries `pr.number` and `pr.url`, and its status becomes `merged` after GitHub merged it. Learn-Japanese-Anki still merges on the machine and reaches GitHub in one pull request from the branch `lja-tickets`, titled like "Tickets LJA-19 LJA-20 LJA-21 LJA-22".
- Uptime Kuma's `GET /api/status-page/heartbeat/<slug>` answers `{"heartbeatList": {"<monitor id>": [{"status": 1, "time": "…", "msg": "…"}, …]}}` (1 up, 0 down); the monitor names come from `GET /api/status-page/<slug>`. Uptime Kuma also has its own Discord notification today; it is removed on the machine once this is live, so a site going down is posted once.
- Mission control's link to a project is `#<project>`; there is no link to one ticket.
- Times: the owner reads Discord on a phone in their own time zone; Discord timestamps take care of that.
- No agent can reach GitHub, Discord or Uptime Kuma from the sandbox.
- Do not start mission control while you build this, and do not touch `mission-control/public/index.html`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-26`. Do not push.
