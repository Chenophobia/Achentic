# Mission control

One page for every project the agents work on: what is running right now, where each ticket stands, and for any ticket the whole story from idea to merge — who built it, which skills and helper agents were used, what was run, what it cost, why it stopped.

It also takes your decisions: merge, send back or reject.

```sh
node mission-control/server.mjs
```

Then open http://localhost:4400.

## What you see

The page is the "Six Galleries" layout: a strip on top, six arched chambers filling the width below it, one status line at the bottom. Everything on it is read from this server; where there is no data it says so or shows nothing.

| Part | Shows |
|---|---|
| Top strip | The number of agents at work right now, then one cell per role: Dev, Research, Design, Front end, Back end, QA, Review, Auto check, Logistics, Sensors. Hover a cell for which tickets it is on and its count over time; click it to keep those tickets highlighted. On a touch screen a tap does both. Under the big number: how many tickets are running, and sessions you run by hand on another machine |
| Tabs | Under the top strip, one tab per project in name order plus All; not shown when there is one project or none. Each tab has a dot for the app (green up, red down, grey when there is no uptime sensor or it cannot be read), the number of tickets running when above zero, and an amber count when something in that project needs you. Clicking a tab filters the chambers, Needs you, All tickets and Overview to that project; the current tab is marked, and the choice is part of the page address, so a reload keeps it and an address naming a project that does not exist shows All |
| Needs you | A button in the top strip that shows the count: amber when something waits, muted with a 0 when nothing does. Click it for a panel that drops down under it with tickets that are ready to merge (button: Merge) or blocked (button: Send back, with the reason), and errors the tracker holds that no ticket covers yet (button: Open monitoring). Oldest first. "More" holds Send back, Reject, Preview and Open. After you choose, the card says what you asked for until the orchestrator has done it. The panel closes on Escape, on a click outside it, on a second click of the button, and when you open a ticket from it. When something starts needing you while the page is open, a short notice names it under the button for a few seconds |
| Chambers | Plan, Design, Build, Test, Deploy, Done. A ticket's card sits in the chamber of its phase: id, title, time and cost, and a mark per agent working on it. Queued tickets and ideas not yet numbered are dimmer and say what they wait for. An idea's id is a forecast, the project's key and the next free number, the same the orchestrator will give it when it drains the inbox; it can only come out differently if someone commits a ticket by hand first. The Done chamber groups merged and done-earlier tickets by project, newest-finished project first: each group's name, how many it has finished and what the project has cost in total (every run, any ticket, any role, at list prices), then its four newest as gold bars (twelve when one project's tab is chosen) and "+N earlier" to open All tickets on that project. Hover a card for its step and last action; on a touch screen, tap the card and the opened ticket shows both |
| A ticket | Click a card. A panel opens on the right: verdict or reason, Merge / Send back / Reject / Preview and a note, who is working on it now and who did earlier, then one section per phase with the files that phase saved and the pstack skills loaded there. Plan: the ticket and who asked. Design: the builder's design note. Build: the builder per attempt with model, duration, cost, tools, files written, commands, helper agents and what they did; its report; files changed. Test: the review checklist (the same rows as on the pull request, from `orchestrator/review/checklist.json`), gate output, the project's check output, the verifier, the verdict. Deploy: merged or waiting for you. Done: what the sensors said since the merge. Then every step in order with times |
| Status line | Cost and runs today and over seven days, whether each monitored app is up with its seven-day uptime, new errors, other machines. Click it for Overview |
| Overview | A button in the top strip beside All tickets, also reached by clicking the status line; a second click or Escape goes back to the chambers, and being on it is part of the page address. One card per project, or only the chosen one when a tab is picked, drawn and not written: app status (up or down, since when, uptime over 24 hours, 7 and 30 days, and the last checks as a strip of marks), money (cost and runs today, over seven days, and in total, as figures, and a bar per day for the last seven days), tickets (a six-part bar by phase, Plan to Done, with the number running and the number that need you), and errors (how many are open, the newest three, and "All errors" to open the full list for that project in place). A project with no sensors says so in its card, with the same hint as the status line. Clicking a card's name chooses that project's tab. Below the cards: Machines, one tile per reporting computer with its sessions and helper agents; and Activity, each running ticket's step and last action then the last log lines, with ticket ids opening the ticket |
| All tickets | A table of every ticket, including done and rejected ones, needs-you first |
| ? | What the crystals and role marks mean |

The page refreshes every five seconds in place: scroll position, an open ticket and a half-written note are left alone.

### How the headcount is made

`GET /api/workforce` answers `{ roles, total, byHand, history }`.

| Role | Counted as |
|---|---|
| Dev, Research, Design, Front end, Back end, QA, Review | Agents working on a ticket now, by role. A role is inferred, not declared: from the kind of helper agent, the files it wrote, or the words in its task ([lib/crew.mjs](lib/crew.mjs)). The builder counts as Dev unless most of its files are front end, back end or tests; the verifier is Review |
| Auto check | Gates or the check running now |
| Logistics | One per project whose orchestrator is running |
| Sensors | Sensor kinds set up in a project's `monitoring.json`: uptime, errors |

`total` is the sum. `byHand` is sessions on other machines; they are reported beside the total, never added to a role. There is no idle count, because agents are started when needed. `history` is the count sampled at most every 30 seconds while some page is asking, the last 120 samples, kept in memory only.

The headcount covers all projects whatever tab is chosen.

## Where it gets this

It keeps no database. It reads what already exists:

| Shown | Read from |
|---|---|
| Projects | `~/.achentic/<app>/repo`, written by the orchestrator on its first run for a project |
| Ticket status | The ticket files in the project, `state.json`, the verdict files |
| Steps and times | `~/.achentic/<app>/orchestrator.log` |
| Cost, attempts | `~/.achentic/<app>/runs.jsonl` |
| Reports | `~/.achentic/<app>/logs/<ticket>-<role>-<n>.json` |
| Skills, tools, helper agents, commands | Claude Code's own record of each run, under `~/.claude/projects/` |
| Running now | The lock while a run holds it (the live check, error sensor, issue intake, publish step and `decide` also take it, and do not count), the checked-out branch, the newest run record |

| Up or down, uptime | Uptime Kuma's status page for the project, through its public status-page API |
| Errors, counts, last seen | GlitchTip's issue list for the project |
| Which ticket a bug became | `~/.achentic/<app>/sensor-errors.json` and `sensor-verify.json`, written by the sensors, and ticket titles (`Live error: …`, `Live check failing: …`) |

So it must run as the same user as the orchestrator. On the Mac mini that is the agent user.

## Monitoring

The app status and errors on each project's Overview card work with whatever is set up and say what is missing. With no sensors at all a card shows that, and the steps. When Uptime Kuma or GlitchTip does not answer, it says so and still lists the errors that already became tickets.

Connect a project by writing `~/.achentic/<app>/monitoring.json`. Either half can be left out:

```json
{
  "uptime": { "url": "http://127.0.0.1:3011", "statusPage": "<status page slug>" },
  "errors": { "url": "http://127.0.0.1:8000", "org": "<org slug>", "project": "<project slug>" }
}
```

The file holds no secrets. Uptime is read from an Uptime Kuma status page that holds the app's monitors (see [the uptime check](../sensors/uptime-kuma/README.md), step 5). Errors need `ACHENTIC_GLITCHTIP_TOKEN` in the environment mission control runs with, the same token the errors sensor uses.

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

Mission control does not file tickets; it only shows them. Write one as a file under
`tickets/ready` in the project's repository, following `tickets/TEMPLATE.md`, and commit it.

A file dropped by hand into `~/.achentic/<app>/inbox/` also still works: at the start of its next
run the orchestrator gives it the next number, commits it as `tickets/ready/NNN-<title>.md` and
starts on it. Until then the page shows it in Plan as "Idea, not yet a ticket".

GitHub issue intake ([intake/](../intake/README.md)) still exists and stays off unless `ACHENTIC_GITHUB_REPO` is set. Use any of these.

## Your call: merge, send back or reject

A ticket that is ready to merge (verdict PASS or PASS+NOTES) or blocked waits for you. It is listed under Needs you, and its panel opens with the verdict and its notes (or why it stopped), a note field, a live preview of the ticket's branch and these buttons:

| Button | What the orchestrator does |
|---|---|
| Merge (Merge anyway, if blocked, after a confirmation) | Merges `agent/<ID>` into the base branch with `--no-ff`, on this machine. Runs `npm ci` if the lock file changed, the gates, and the project's check if it has one. If any fails, or the merge conflicts, the merge is undone and the ticket shows as blocked with the reason. Your note goes into the verdict file. Merging a blocked ticket writes a verdict file saying it went in without a pass (`VERDICT: OVERRIDE`) |
| Send back | Your note is added to the ticket under "Notes from your review" and committed; the old branch is kept as `stale/…`; the ticket is queued again and the builder reads the note |
| Reject | The ticket moves to `tickets/rejected/` with your note; its branch is kept as `stale/…`; it never runs again |

The page never runs git. It writes your choice to `~/.achentic/<app>/decisions/<ID>.json`. If the orchestrator is idle, mission control starts `orchestrator.mjs decide` straight away; if it is building, the choice is applied at the start of its next run. Until then you can change your mind. The orchestrator uses the base branch and gate command of its last run, so the decision lands where the run would have.

Nothing is pushed. There is no push, deploy or "run now" button. To have plain PASS verdicts merged without asking, set `ACHENTIC_AUTO_MERGE=1` for the orchestrator; PASS+NOTES and blocked tickets still wait for you.

## Previews

A ticket that can be previewed (ready to merge, blocked with commits on its branch, or merged) shows a Preview link right on its tile, its Needs-you card and, once merged, its panel. The link opens a new tab at the preview's address: straight away if it is already showing that ticket at the commit the link stands for (the branch's tip, or the merge) and answering, otherwise the tab starts it at that commit, tails its log, and goes to the address itself once it answers, replaced, or ten minutes pass without one. The "Preview" button in the panel of a ticket that is ready to merge still runs it the same way, from inside the open panel. A merged ticket's link previews the commit that merged it, so the app shows the state right after that change. One preview per project at a time; starting another replaces it, and any tab waiting on the replaced one says which ticket took over.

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

## Reaching it from anywhere, safely

Whoever can open this page can read your tickets and agent reports, and can queue work that spends your quota and becomes an agent's task. So:

1. It listens on `127.0.0.1` only. Leave it that way.
2. Publish it through your Cloudflare Tunnel with **Cloudflare Access** in front, allowing only your own login. That is the real lock.
3. Set an access word as a second lock: add `ACHENTIC_MC_TOKEN=<something long>` to `~/.achentic/env`. The page then asks for it once per browser. You choose it and type it into the file yourself.

Built in: requests that change something must come from the page itself (same origin, JSON), ticket names are checked, every piece of data is escaped before it is put on the page, the page loads nothing from other sites, and it cannot be framed by another site.

## Nothing a ticket can shadow the live page

Started on a wildcard host (`ACHENTIC_MC_HOST=0.0.0.0` or `::`, for a tailnet address), mission control checks whether `127.0.0.1` on the same port is already held before it binds anything, then binds the wildcard address, then explicitly claims `127.0.0.1` itself too. That way a second copy — started by hand inside a ticket's build, on whatever host and port it defaults to with no settings of its own — cannot take the loopback address the live page answers over; its own loopback bind gets "address in use" instead of quietly shadowing requests meant for the live one. If something already holds that loopback address when the live page starts, it exits at once with one line naming what holds it, rather than starting half-bound. See [orchestrator/README.md](../orchestrator/README.md#nothing-a-tickets-build-can-touch-the-live-mission-control) for the other half: every build gets its own port and a throwaway home, so it has no reason to start a second mission control on 4400 in the first place.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `ACHENTIC_MC_PORT` | `4400` | Port |
| `ACHENTIC_MC_HOST` | `127.0.0.1` | Address to listen on. Change only if you know why |
| `ACHENTIC_MC_TOKEN` | unset | Access word. Unset means anyone who reaches the page is in |
| `ACHENTIC_HOME` | `~/.achentic` | Where the orchestrator keeps its state |
| `ACHENTIC_GLITCHTIP_TOKEN` | unset | Lets the Monitoring column read GlitchTip. Same token as the errors sensor |

## Keep it running on the Mac mini

```sh
sudo sh setup/agent-user/install-daemon.sh agent mission-control /Users/agent/work/Achentic
```

It prints the command that starts it. The job restarts the server if it stops.

## Tests

```sh
node --test mission-control/test/*.test.mjs
```

| File | Covers |
|---|---|
| `mission-control.test.mjs` | A made-up project and run record: phases and tallies; who worked on a ticket in which role; a ticket's timeline, skills, tools, helper agents and verdict; the server refusing to file a ticket and leaving the inbox empty; requests from another site, with the wrong content type or odd paths refused; the access word; the page being one file that loads nothing from elsewhere |
| `workforce.test.mjs` | The headcount by role in its fixed order, by-hand sessions kept apart, sensor kinds, the history's interval and size, and `/api/workforce` over HTTP against the demo home |
| `crew.test.mjs` | Role inference for builders, verifiers, helper agents and automatic checks; arena researchers and the judge by name |
| `arena.test.mjs` | A ticket's Design phase carries the arena's winner, decision, record, proposals and runs |
| `monitoring.test.mjs` | Against a fake Uptime Kuma and a fake GlitchTip: uptime and history; errors and live-check failures with counts and linked tickets; nothing set up or a broken settings file; trackers that do not answer and a missing token |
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

It runs every flow at 1440, 1100 and 390 pixels wide, each one in its own made-up home on its own port and its own Chrome, prints `[<flow>-<width>] PASS` or `[<flow>-<width>] FAIL: <what was expected and what was found>` per result and a summary line, and exits 0 only when every one passed. Pass one flow name (`loading`, `needs-you`, `arrival`, `tabs`, `done`, `overview` or `ticket`) instead of `all` to run just that one. Screenshots and a log per flow and width land in `.verify-evidence/`, which git ignores. The orchestrator runs this after every build of a project that has it, outside the sandbox, so a page that breaks sends the ticket back before the verdict.

To add a flow, add an entry to `tools/verify/flows.mjs` with a unique slug; it runs at all three widths unless the flow special-cases a width check inline (as the Overview flow does at 390). Name any new selectors in the flow's own comments — comments are allowed under `tools/verify/`, unlike the rest of this repository. A ticket that changes the mission control page must add a flow, or update an existing one, for what it changed.

## What was checked, and what was not

- The tests above.
- Run against the real history of the sandbox project (five tickets, including the one where pstack ran three competing versions): the ticket page showed `pstack:poteto-mode`, the feature playbook, the arena skill, the four helper agents with their models and tool counts, and the verdict. Looked at on a desktop and a phone-sized screen.
- An inbox idea becoming a numbered, committed ticket is covered by an orchestrator test.

- The Six Galleries page was driven in headless Chromium against the demo home; the run and what it did not prove are in [docs/05-unverified.md](../docs/05-unverified.md).

Not checked: the page during a real run (no agent was started; the Claude login on the test machine was a work account at the time). The page behind Cloudflare Access. The daemon install.

## Limits

- It watches; it does not steer. You cannot talk to an agent mid-run.
- Step by step, not word by word. The last action updates every five seconds; an agent's report appears when that agent finishes.
- The skills and helper-agent details come from Claude Code's own run records, a format that is not a promised interface. If an update changes it, those sections go empty and the rest keeps working.
- One machine. It shows the projects on the Mac it runs on; other machines only report sessions.
- The page is built for a desktop or wall screen. On a phone it stacks and the chambers scroll sideways; that layout is basic.
