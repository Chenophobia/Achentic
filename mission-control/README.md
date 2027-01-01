# Mission control

One page for every project the agents work on: what is running right now, where each ticket stands, and for any ticket the whole story from idea to merge — who built it, which skills and helper agents were used, what was run, what it cost, why it stopped.

It takes one decision from you: try a blocked ticket again.

```sh
node mission-control/server.mjs
```

Then open http://localhost:4400.

## What you see

The page is the "Six Galleries" layout: a strip on top, six arched chambers filling the width below it, one status line at the bottom. Everything on it is read from this server; where there is no data it says so or shows nothing.

| Part | Shows |
|---|---|
| Top strip | The logo, which shows the chambers from anywhere: a click on it closes whatever is open and keeps the chosen project. The number of agents at work right now, then one cell per role: Dev, Research, Design, Front end, Back end, QA, Review, Documentation, Auto check, Logistics, Sensors. Hover a cell for which tickets it is on and its count over time; click it to keep those tickets highlighted. On a touch screen a tap does both. Under the big number: how many tickets are running, and sessions you run by hand on another machine |
| Tabs | Under the top strip, one tab per project in name order plus All; not shown when there is one project or none. Each tab has a dot for the app (green up, red down, grey when there is no uptime sensor or it cannot be read), the number of tickets running when above zero, and an amber count when something in that project needs you. Clicking a tab filters the chambers, Needs you, All tickets and Overview to that project; the current tab is marked, and the choice is part of the page address, so a reload keeps it and an address naming a project that does not exist shows All |
| Needs you | A button in the top strip that shows the count: amber when something waits, muted with a 0 when nothing does. Click it for a panel with tickets that are ready to merge (Preview, Open) or blocked (Try again, Preview, Open, with the reason), runs that stopped with tickets still waiting (with the command that starts them), and errors the tracker holds that no ticket covers yet (Open monitoring). Oldest first. The panel closes on Escape, on a click outside it, on a second click of the button, and when you open a ticket from it |
| Chambers | Plan, Design, Build, Test, Deploy, Done. A ticket's card sits in the chamber of its phase: id, title, time and cost, and a mark per agent working on it. Queued tickets and ideas not yet numbered are dimmer. One that waits for another says which ticket, what it needs from it, and whether the check found the whole result needed, only a part, or has not looked yet; one that can never start says why. While tickets wait, a line above the chambers says per project how many can start now, how many wait and the longest chain. An idea's id is a forecast, the project's key and the next free number, the same the orchestrator will give it when it drains the inbox; it can only come out differently if someone commits a ticket by hand first. The Done chamber groups merged and done-earlier tickets by project, newest-finished project first: each group's name, how many it has finished and what the project has cost in total (every run, any ticket, any role, at list prices), then its four newest as gold bars (twelve when one project's tab is chosen) and "+N earlier" to open All tickets on that project. Hover a card for its step and last action; on a touch screen, tap the card and the opened ticket shows both |
| A ticket | Click a card. It opens in a pop-up below the top strip. ×, Escape or a click beside it closes it and goes back to where you opened it: All tickets or Overview at the same place, or the chambers. A ticket opened at its own address closes to the chambers, and a click on the logo shows the chambers from any ticket. It shows the title, what can be done with it (Try again and Start over when blocked, Preview when finished), the verdict or reason, for a waiting ticket what it waits for and why, the waits that were taken out with the reason, a note field for a blocked ticket, who is working on it now and who did earlier, then one section per phase with the files that phase saved and the pstack skills loaded there. Plan: the ticket and who asked. Design: the builder's design note. Build: each attempt with model, effort level, duration, cost, tools, files written, commands and helper agents; its report; files changed. Test: the review checklist (the same rows as on the pull request, from `orchestrator/review/checklist.json`), gate output, the project's check output, the verifier, the verdict. Deploy: merged, in a pull request or waiting. Done: what the sensors said since the merge. Then every step in order with times. A merged ticket in a project with the decision log shows none of that: its log entry, its pull request, version, merge day, cost, tries and each run with its model |
| Status line | The free space on the disk, cost and runs today and over seven days, whether each monitored app is up with its seven-day uptime, new errors, other machines. Click it for Overview |
| Overview | A button in the top strip beside All tickets, also reached by clicking the status line. A second click, Escape or the logo shows the chambers, also in a tab that was opened at this address; being on it is part of the page address. One card per project, or only the chosen one when a tab is picked, drawn and not written: app status (up or down, since when, uptime over 24 hours, 7 and 30 days, and the last checks as a strip of marks), the version (the one that is live, or "released" for a project that puts nothing live, or that it is not known what is live and why; the short names of the changes waiting for the next release and, apart from them, of those taken back; before the first version, the changes merged so far; nothing on the page releases), money (cost and runs today, over seven days, and in total, as figures, and a bar per day for the last seven days), tickets (a six-part bar by phase, Plan to Done, with the number running and the number that need you), and errors (how many are open, the newest three, and "All errors" to open the full list for that project in place). A project with no sensors says so in its card, with the same hint as the status line. Clicking a card's name chooses that project's tab. Below the cards: Machines, one tile per reporting computer with its sessions and helper agents; and Activity, each running ticket's step and last action then the last log lines, with ticket ids opening the ticket |
| Workers | A button in the top strip, one press from the board: how many agents are given out of the total Achentic set and how many are working, then each project's share in agents with how many of it are working, and a press for less and for more. When all are given out, + asks which project gives one up and moves it in one step. The shares never add up to more than the total, also from two open pages. A share of 0 shows Paused. The view-only mode shows the numbers without the presses. A waiting ticket says what holds it. How the total moves is in [the orchestrator's README](../orchestrator/README.md#several-tickets-at-once) |
| All tickets | A table of every ticket, including done and rejected ones, needs-you first. It closes as Overview does |
| ? | What the crystals and role marks mean |

The page refreshes every five seconds in place: scroll position, an open ticket and a half-written note are left alone. Until the first data has arrived, the chambers, Overview and All tickets say that they are loading. When mission control itself was updated, the page reloads by itself; while you are typing a note it offers Reload instead.

While the disk of the home folder or of the temporary folder has less free space than `ACHENTIC_MIN_FREE_GB`, a red notice under the tabs names the free space and the limit. No ticket starts until there is room.

On a phone the six chambers stack from top to bottom, and a bar at the bottom switches between the wall, Needs you, Overview, All tickets and Workers. A tablet shows the wall as a wide screen does.

### How the headcount is made

`GET /api/workforce` answers `{ roles, total, byHand, history }`.

| Role | Counted as |
|---|---|
| Dev, Research, Design, Front end, Back end, QA, Review, Documentation | Agents working on a ticket now, by role. A role is inferred, not declared: from the kind of helper agent, the files it wrote, or the words in its task ([lib/crew.mjs](lib/crew.mjs)). The builder counts as Dev unless most of its files are front end, back end or tests; the verifier is Review |
| Auto check | Gates or the check running now |
| Logistics | One per project whose orchestrator is running, unless all its open tickets are paused or wait for a free worker |
| Sensors | Sensor kinds set up in a project's `monitoring.json`: uptime, errors |

A step that waits for a free worker is not counted. Its card shows the role that comes next, dimmed, with the word "next".

`total` is the sum of the agents: Auto check, Logistics and Sensors have cells of their own and are not in it. `byHand` is sessions on other machines; they are reported beside the total, never added to a role. There is no idle count, because agents are started when needed. `history` is the count sampled at most every 30 seconds while some page is asking, the last 120 samples, kept in memory only.

The headcount covers all projects whatever tab is chosen.

### Memory of the computer that builds

The top strip says how the computer mission control runs on is doing for memory. A press on it opens the details. The word is the judgement of macOS itself, in the same colour as the memory pressure graph in Activity Monitor:

| Word | Colour | macOS says | Means |
|---|---|---|---|
| fine | green | 1, normal | There is enough memory |
| tight | yellow | 2, warning | macOS is working to make room |
| critical | red | 4, critical | There is not enough memory, and the computer gets slow |

| Shown | Comes from |
|---|---|
| The word | `sysctl -n kern.memorystatus_vm_pressure_level` |
| Memory in use | `vm_stat`: app memory, wired and compressed. The total is what is built into the computer |
| Moved to the disk | `sysctl -n vm.swapusage` |
| Processor busy | All cores together, since the reading before |
| Free on the disk | The home folder's disk or the temporary folder's, whichever has less |
| What uses the memory | `ps`. A build is a running orchestrator, what runs under it and what stays in their process groups, one row per project, with the number of agents at work. Then the five largest other programs, then the rest. When the programs' own figures add up to more than is in use, they are scaled down to fit |
| Tight or critical in the last 24 hours | `~/.achentic/machine-history.json`, kept by mission control, so it is still there after a restart. It only holds what was read while mission control ran |

A reading is taken every eight seconds, once for all open pages. When none has arrived for fifteen seconds, the page says since when and drops the colour. On a system other than macOS there is no such judgement: the page shows the memory in use without a colour. The view-only copy shows the same, and does not write the history.

This only shows. Nothing sends an alert about it, and no build is held back or stopped because of it.

### An address for something you build

`GET /api/agents` lists the agent files in the order of the line, each with `id`, `name`, `description`, `file`, `model`, `effort`, `hardEffort`, `tools`, `skills` and `history` (`commit`, `at`, `title`). The page does not use it yet.

`GET /api/recent` gives the ten tickets finished last over all projects, newest first, under the same access word as the other addresses. Each has `project`, `id`, `title`, `sentence` and `at`, and `version` (the first version tag that holds it) and `url` when there are any. The page does not use it.

## Where it gets this

It keeps no database. It reads what already exists:

| Shown | Read from |
|---|---|
| Projects | `~/.achentic/<app>/repo`, written by the orchestrator on its first run for a project |
| Ticket status | The ticket files in the project, `state.json`, the verdict files, the decision log. A merged ticket is shown from its log entry, its run records and its pull request |
| Steps and times | `~/.achentic/<app>/orchestrator.log` |
| Cost, attempts | `~/.achentic/<app>/runs.jsonl` |
| Reports | `~/.achentic/<app>/logs/<ticket>-<role>-<n>.json` |
| Skills, tools, helper agents, commands | Claude Code's own record of each run, under `~/.claude/projects/` |
| Running now | The lock while a run holds it (the live check, error sensor, issue intake, publish step and `decide` also take it, and do not count), the checked-out branch, the newest run record |

| Up or down, uptime | Uptime Kuma's status page for the project, through its public status-page API |
| Errors, counts, last seen | GlitchTip's issue list for the project |
| Which ticket a bug became | `~/.achentic/<app>/sensor-errors.json` and `sensor-verify.json`, written by the sensors, and ticket titles (`Live error: …`, `Live check failing: …`) |

So it must run as the same user as the orchestrator.

It reads all this on a thread of its own ([lib/worker.mjs](lib/worker.mjs)), so the page, its icons and a wrong address are answered while it works. A second thread ([lib/watcher.mjs](lib/watcher.mjs)) asks GitHub about tickets filed by pull request. What it read is kept until the file changes, git is asked again only when a branch, tag, HEAD or the repository's settings change, and a growing session record is read only where it grew. The command that asks a live app for its commit is run at most every five seconds, and at once after a release record changes.

## Monitoring

The app status and errors on each project's Overview card work with whatever is set up and say what is missing. With no sensors at all a card shows that, and the steps. When Uptime Kuma or GlitchTip does not answer, it says so and still lists the errors that already became tickets.

Connect a project by writing `~/.achentic/<app>/monitoring.json`. Either half can be left out:

```json
{
  "uptime": { "url": "http://127.0.0.1:3011", "statusPage": "<status page slug>" },
  "errors": { "url": "http://127.0.0.1:8000", "org": "<org slug>", "project": "<project slug>" }
}
```

The file holds no secrets. Uptime is read from an Uptime Kuma status page that holds the app's monitors (see [the uptime check](../sensors/uptime-kuma/README.md), step 4). Errors need `ACHENTIC_GLITCHTIP_TOKEN` in the environment mission control runs with, the same token the errors sensor uses.

Answers are kept for 30 seconds, so the five-second refresh does not hit the trackers each time. Each request gives up after 5 seconds.

## Other machines

Mission control only reads this machine's files, so work you do with Claude Code on another computer is invisible to it unless that computer reports in. `reporter.mjs` does that. It is one file with no dependencies and needs Node 18 or newer; it does not need the rest of this repository.

On the other computer (Windows, macOS or Linux):

```sh
node reporter.mjs http://<this machine's address>:4400
```

Every five seconds it reads Claude Code's own session records under `~/.claude/projects/` and sends a summary: for each session active in the last 30 minutes, the folder name, the opening request (first 100 characters), the model, the last tool call (first 90 characters of the command or file path), whether it is working or idle, and the same for each helper agent. Nothing else leaves that computer, and `node reporter.mjs --once` prints exactly what would be sent without sending it.

The Machines section on the Overview page shows each reporting computer and counts sessions and helper agents at work; sessions at work also show in the status line and under the big number on top. A computer that has not reported for 20 seconds shows as not reporting, and is dropped after a day. Reports are kept in memory only, so restarting mission control clears them until the next report.

| Setting | Where | Meaning |
|---|---|---|
| Address | first argument, or `ACHENTIC_MC_URL` | Where mission control listens. It must listen on an address the other computer can reach: `ACHENTIC_MC_HOST=0.0.0.0`, or a Tailscale address |
| Name | second argument, or `ACHENTIC_MACHINE` | Shown on the page. Defaults to the computer's name |
| Access word | `ACHENTIC_MC_TOKEN` in the reporter's environment | Needed when mission control has one. You set it; it is sent as a bearer token |

"Working" is a reading of the session record, not a process check: a session counts as working while its last entry is a tool call less than 15 minutes old, a request less than 3 minutes old, or an unfinished answer. A build that runs longer than 15 minutes without output shows as idle until it returns.

Without an access word, anything on the network that can reach mission control can post a report or read it, the same as the rest of the page. The reports travel over plain HTTP unless mission control is behind Tailscale or a tunnel.

## Where tickets come from

Mission control does not file tickets; it only shows them. Write one as a file under `tickets/ready` in the project's repository, following `tickets/TEMPLATE.md`, and commit it. A file dropped by hand into `~/.achentic/<app>/inbox/` also works: within a minute when several tickets build at once, otherwise at the start of its next run, the orchestrator gives it the next number and commits it under `tickets/ready/`. Until then the page shows it in Plan as "Idea, not yet a ticket". GitHub issues come in through the [intake](../intake/README.md).

For a project on GitHub, a ticket filed by pull request shows too. Once a minute for each project, apart from any page, mission control asks `gh` (`ACHENTIC_GH_BIN` names another program) for pull requests that add a file under `tickets/ready/`, and keeps the answer in `.git/achentic-filed.json` of the ticket copy. While the pull request is open the card stands in Plan and says which pull request it waits for. After the merge mission control brings the default branch into the ticket copy, when no run holds it and it is clean, and the ticket is queued like any other; a view-only copy shows it and leaves the copy alone. A closed pull request takes its card away. The inbox, the sensors and the intake number past what is filed. Two filings of one number are said on the cards and under Needs you. When GitHub cannot be reached, or a merged ticket cannot be brought in, the banner says so. Pull requests from forks are ignored.

## Try again

A blocked ticket has a Try again button and a note field. Try again carries on from the work that is there: same branch, same count of tries, and the builder gets the last check's finding and your note, which is also added to the ticket under "Notes from your review". Only when the branch is gone does the ticket start fresh, and the log says why. While the ticket's work is not saved yet, the request stays filed.

The pop-up also has Start over, which asks once, keeps the old branch as `stale/…` and queues the ticket from zero (the action `restart`). Once a request is applied, the page says which of the two happened.

The server logs every request when it arrives, with the ticket, the kind, whether a note came with it and where from: this machine or another device, and the kind of browser or program. No address or full browser name is written. A request that a proxy forwarded counts as another device. The line for the applied request repeats this with the time it was asked.

The page never runs git. It writes your choice to `~/.achentic/<app>/decisions/<ID>.json`. If the orchestrator is idle, mission control starts `orchestrator.mjs decide` straight away; if it is building, the choice is applied within a minute when several tickets build at once, otherwise at the start of its next run. Underneath, the server also accepts `merge` and `reject` for a ticket (`POST /api/apps/<app>/tickets/<ID>/decision`); no button sends them.

Merging is the orchestrator's: see [`ACHENTIC_AUTO_MERGE` and `ACHENTIC_MERGE`](../orchestrator/README.md#settings).

## Previews

A ticket that is ready to merge, or blocked with commits on its branch, shows a Preview link on its tile and its Needs you card. A finished one has the button in its pop-up. The link opens a new tab at the preview's address: straight away if it is already showing that ticket at the commit the link stands for (the branch's tip, or the merge) and answering, otherwise the tab starts it at that commit, tails its log, and goes to the address itself once it answers, replaced, or ten minutes pass without one. A merged ticket's link previews the commit that merged it, so the app shows the state right after that change. One preview per project at a time; starting another replaces it, and any tab waiting on the replaced one says which ticket took over.

Set it up once per project in `~/.achentic/<app>/preview.json`:

```json
{ "command": "sh scripts/preview.sh", "port": 3012, "url": "https://<machine>.<tailnet>.ts.net:8444" }
```

| Field | Meaning |
|---|---|
| `command` | Builds and starts the app, run by `sh -c` in a separate checkout of the branch (`~/.achentic/<app>/preview-tree`, a detached git worktree, so the orchestrator's checkout is untouched). It gets `PORT`, `HOST=127.0.0.1`, `PREVIEW_TICKET` and `PREVIEW_BRANCH`. Build and start are the app's business, so keep them in a script in the app repository. It must never point at live data; copy it |
| `port` | Where the command listens. Mission control checks it to say when the preview answers |
| `url` | The link shown on the page, for example the tailnet address that `tailscale serve --bg --https=8444 http://127.0.0.1:3012` gives |

Output goes to `~/.achentic/<app>/preview.log`, shown on the page while the preview starts.

## Development copies

A project with a [development copy](../orchestrator/README.md#development-copies) shows on its Overview card whether the copy is up, which ticket it is at and why it is down, with a link that opens it. On a finished ticket, Preview opens the copy at the ticket's `Preview:` path once the copy has that ticket; until then, and without a copy, it starts a preview as above.

Mission control can run so that it only shows: with `ACHENTIC_MC_VIEW_ONLY=1` the server refuses every request that would change something and the page has no button for one. That is how Achentic's own development copy runs, `<home>/Achentic/development.json`:

```json
{
  "command": "set -a; . \"$HOME/.achentic/env\"; set +a; ACHENTIC_MC_VIEW_ONLY=1 ACHENTIC_MC_HOST=$HOST ACHENTIC_MC_PORT=$PORT node mission-control/server.mjs",
  "port": 4600,
  "url": "https://<machine>.<tailnet>.ts.net:8446",
  "data": "/Users/<you>/development-data/Achentic",
  "production": ["/Users/<you>/.achentic"]
}
```

It reads the real tickets from the Achentic home. Sourcing `~/.achentic/env` gives it the same access word as the live page.

## Reaching it from anywhere, safely

Whoever can open this page can read your tickets and agent reports, and can queue work that spends your quota and becomes an agent's task. So:

1. Run by hand, it listens on `127.0.0.1` only. The service installed by `setup/bin/install-services.sh` listens on every address (`0.0.0.0`), so that other devices on a private network can reach it; set `ACHENTIC_MC_HOST=127.0.0.1` in `~/.achentic/env` to keep it on this machine, or set an access word.
2. Publish it through your Cloudflare Tunnel with **Cloudflare Access** in front, allowing only your own login. That is the real lock.
3. Set an access word as a second lock: add `ACHENTIC_MC_TOKEN=<something long>` to `~/.achentic/env`. The page then asks for it once per browser. You choose it and type it into the file yourself. The page itself and its three icons (`/icon.svg`, `/icon-180.png`, `/icon-192.png`) are given without it, because a browser and a phone fetch them without it; no other file is served.

Built in: requests that change something must come from the page itself (same origin, JSON), ticket names are checked, every piece of data is escaped before it is put on the page, the page loads nothing from other sites, and it cannot be framed by another site.

## Nothing a ticket can shadow the live page

Started on a wildcard host (`ACHENTIC_MC_HOST=0.0.0.0` or `::`, for a tailnet address), mission control checks whether `127.0.0.1` on the same port is already held before it binds anything, then binds the wildcard address, then explicitly claims `127.0.0.1` itself too. That way a second copy — started by hand inside a ticket's build, on whatever host and port it defaults to with no settings of its own — cannot take the loopback address the live page answers over; its own loopback bind gets "address in use" instead of quietly shadowing requests meant for the live one. If something already holds that loopback address when the live page starts, it exits at once with one line naming what holds it, rather than starting half-bound. See [orchestrator/README.md](../orchestrator/README.md#nothing-a-tickets-build-can-touch-the-live-mission-control) for the other half: every build gets its own port and a throwaway home, so it has no reason to start a second mission control on 4400 in the first place.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `ACHENTIC_MC_PORT` | `4400` | Port |
| `ACHENTIC_MC_HOST` | `127.0.0.1` | Address to listen on. Change only if you know why |
| `ACHENTIC_MC_TOKEN` | unset | Access word. Unset means anyone who reaches the page is in |
| `ACHENTIC_MC_VIEW_ONLY` | unset | `1` shows everything and changes nothing |
| `ACHENTIC_HOME` | `~/.achentic` | Where the orchestrator keeps its state |
| `ACHENTIC_MIN_FREE_GB` | `10` | Free space in GB under which the page shows the notice; the same setting the orchestrator reads |
| `ACHENTIC_GLITCHTIP_TOKEN` | unset | Lets Overview read GlitchTip. Same token as the errors sensor |
| `ACHENTIC_MC_HOLD_TOTAL` | unset | `1` stops mission control from setting the total of agents |
| `ACHENTIC_MC_MEMORY_FILE` | unset | For the browser check: a file with a made-up reading, read instead of the computer |

## Keep it running

`sh setup/bin/install-services.sh` installs it as a service under your own account, restarted if it stops ([setup/SETUP.md](../setup/SETUP.md)).

## Tests

```sh
node --test mission-control/test/*.test.mjs
```

| File | Covers |
|---|---|
| `mission-control.test.mjs` | A made-up project and run record: phases and tallies; who worked on a ticket in which role; a ticket's timeline, skills, tools, helper agents and verdict; the server refusing to file a ticket and leaving the inbox empty; requests from another site, with the wrong content type or odd paths refused; the access word; the page being one file that loads nothing from elsewhere |
| `filed.test.mjs` | Tickets filed by pull request, against the stand-in for GitHub: opened, merged, closed, one number twice, a fork, a conflict, GitHub not answering, ten pages asking once a minute |
| `board.test.mjs` | The ways back to the board, from what was opened over it and in a tab opened at the address of Overview, All tickets or a ticket; the page saying that it is loading until the first data has arrived |
| `brand.test.mjs` | The name Achentic in the tab and on a home screen, the three icons byte for byte without the access word, and 404 for any other file or a path with `..` |
| `workforce.test.mjs` | The headcount by role in its fixed order, by-hand sessions kept apart, sensor kinds, the history's interval and size, and `/api/workforce` over HTTP against the demo home |
| `recent.test.mjs` | `/api/recent` over HTTP and its access word; which tickets it lists, in what order, and their pull request addresses |
| `crew.test.mjs` | Role inference for builders, verifiers, helper agents and automatic checks; arena researchers and the judge by name |
| `arena.test.mjs` | A ticket's Design phase carries the arena's winner, decision, record, proposals and runs |
| `monitoring.test.mjs` | Against a fake Uptime Kuma and a fake GlitchTip: uptime and history; errors and live-check failures with counts and linked tickets; nothing set up or a broken settings file; trackers that do not answer and a missing token |
| `limits.test.mjs` | `/api/limits`: saving, refusals, the access word, another site, view only; why a ticket waits |
| `review.test.mjs`, `parallel.test.mjs`, `machines.test.mjs` | Decisions and previews; several tickets at once; reports from other machines |

To look at the page without a real project, build a made-up home and point the server at it:

```sh
node mission-control/test/support/demo-home.mjs /tmp/mc-demo --live
ACHENTIC_HOME=/tmp/mc-demo/home CLAUDE_CONFIG_DIR=/tmp/mc-demo/claude ACHENTIC_MC_PORT=4410 node mission-control/server.mjs
```

`--live` keeps four tickets in progress and serves made-up uptime and error trackers until you stop it. Without it the command returns at once and nothing shows as running.

### The browser check

The page is also driven in a real headless browser, so a change that reads right in the code but is wrong on the screen is caught. It needs no npm package and no network: `tools/verify/lib/cdp.mjs` talks to Chrome over the DevTools protocol and `tools/verify/lib/harness.mjs` starts and stops a made-up home, the server and a muted headless Chrome. Run it from the repository root:

```sh
node tools/verify/drive.mjs all
```

Most flows run at 1440, 1100 and 390 pixels wide, each one in its own made-up home on its own port and its own Chrome, prints `[<flow>-<width>] PASS` or `[<flow>-<width>] FAIL: <what was expected and what was found>` per result and a summary line, and exits 0 only when every one passed. Two runs are under way at a time, so lines come in the order runs end; one after another, the whole check no longer fitted its ten minutes. Pass one flow name from `tools/verify/flows.mjs` instead of `all` to run just that one. Screenshots and a log per flow and width land in `.verify-evidence/`, which git ignores. The orchestrator runs this after every build of a project that has it, outside the sandbox, so a page that breaks sends the ticket back before the verdict.

To add a flow, add an entry to `tools/verify/flows.mjs` with a unique slug. Name any new selectors in the flow's own comments — comments are allowed under `tools/verify/`, unlike the rest of this repository. A ticket that changes the mission control page must add a flow, or update an existing one, for what it changed.

## Limits

- It watches; it does not steer. You cannot talk to an agent mid-run.
- Step by step, not word by word. The last action updates every five seconds; an agent's report appears when that agent finishes.
- The skills and helper-agent details come from Claude Code's own run records, a format that is not a promised interface. If an update changes it, those sections go empty and the rest keeps working.
- One machine. It shows the projects on the Mac it runs on; other machines only report sessions.
- What was checked and what was not is in the [log](../docs/05-unverified.md).
