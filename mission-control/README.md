# Mission control

One page for every project the agents work on: what is running right now, where each ticket stands, and for any ticket the whole story from idea to merge — who built it, which skills and helper agents were used, what was run, what it cost, why it stopped.

It is also where you create tickets. Nothing has to live in GitHub issues.

```sh
node mission-control/server.mjs
```

Then open http://localhost:4400.

## What you see

| Part | Shows |
|---|---|
| Working now | For each project with a run in progress: the ticket, the step it is at, how long it has run, the agent's last action, how many helper agents are at work |
| Tickets | Every ticket of every project, by short id and title, on a line of six phases: Plan, Design, Build, Test, Deploy, Maintain. Blocked tickets show the phase and the reason |
| A ticket | One section per phase, each with the files that phase saved and the pstack skills loaded there. Plan: the ticket and who asked. Design: the builder's design note. Build: the builder per attempt with model, duration, cost, tools, files written, commands, helper agents and what they did; its report; files changed. Test: gate output, browser output, the verifier, the verdict. Deploy: merged or waiting for you. Maintain: what the sensors said since the merge. Then every step in order with times |
| New ticket | A form: title, goal, done-check, proof wanted, known |
| Monitoring tab | Per project: is the app up, since when, uptime over 24 hours, 7 and 30 days, and its last 100 checks. Every bug and error the sensors know of, with how often and when it was last seen, and the tickets it became with where each stands. Click a ticket to open it |
| Machines tab | Claude Code sessions on your other computers, such as a desktop where you work with Claude by hand: how many are working, what each is doing, and their helper agents. See "Other machines" below |
| Top line | Agent runs and cost today and over seven days, across all projects |

The page refreshes every five seconds.

## Who is on a ticket

Each ticket is a card with an animated pixel art cave, and the agents are miners. An agent working on the ticket walks in, swings its pickaxe at an ore boulder (the robot drills), and walks out when it has reported back. Under the cave the card names who is in it, by role. Opening the ticket lists everyone who came and went, with task, model and time.

Every cave has its own mineral, and the cave follows what is happening to the ticket:

| Ticket | Cave |
|---|---|
| New idea, waiting for a number | Copper survey camp |
| Queued | Coal pit entrance, at night |
| Building, before the design note exists, or mostly design helpers | Amethyst geode |
| Building, mostly research helpers | Sapphire grotto |
| Building | Gold mine |
| Gates or browser check running | Emerald assay cave, with the robot |
| Verifier judging | Diamond vault |
| Ready to merge | Ruby shaft, loaded cage waiting |
| Merged in the last day | Ruby shaft, hoist hauling the rubies up |
| Merged earlier | Silver treasury |
| Blocked | Cave-in, with lava (obsidian) |
| Done earlier, rejected | Opal hot spring |

The art is drawn by code, with no image files: `public/art/core.mjs` (palette and pixel drawing), `people.mjs` (the eight miners and their poses), `cavekit.mjs` (rock, ore, crystals, timber, carts, lanterns), `rooms/*.mjs` (one file per cave), `scene.mjs` (who digs where, walking in and out). The server serves these files at `/art/`. Caves off screen are not drawn, empty caves are drawn at half speed, and with "reduce motion" set each cave is drawn once per change.

There are two real agents per ticket, the builder and the verifier, plus the helper agents the builder starts and the two automatic checks (gates, browser check). Nothing declares a role, so `lib/crew.mjs` works it out:

| Who | Role shown |
|---|---|
| Builder | Development, or Front end, Back end or QA when at least 60% of the files it edited sit there |
| Verifier | Review |
| Helper of type `Explore` | Research |
| Helper of type `Plan` | Design |
| Any other helper | From its type name, then the files it wrote, then the words of its task; Development if nothing fits |
| Gates, browser check | QA, drawn as a robot |

Which step is running comes from the last line of the attempt in `orchestrator.log`. A helper is at work while the builder's record holds no answer from it yet.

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
| Running now | The lock, the checked-out branch, the newest run record |

| Up or down, uptime | Uptime Kuma's status page for the project, through its public status-page API |
| Errors, counts, last seen | GlitchTip's issue list for the project |
| Which ticket a bug became | `~/.achentic/<app>/sensor-errors.json` and `sensor-verify.json`, written by the sensors, and ticket titles (`Live error: …`, `Live check failing: …`) |

So it must run as the same user as the orchestrator. On the Mac mini that is the agent user.

## Monitoring

The Monitoring tab works with whatever is set up and says what is missing. With no sensors at all it shows that, and the steps. When Uptime Kuma or GlitchTip does not answer, it says so and still lists the errors that already became tickets.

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

The Machines tab shows each reporting computer and counts sessions and helper agents at work; the count is also on the tab itself. A computer that has not reported for 20 seconds shows as not reporting, and is dropped after a day. Reports are kept in memory only, so restarting mission control clears them until the next report.

| Setting | Where | Meaning |
|---|---|---|
| Address | first argument, or `ACHENTIC_MC_URL` | Where mission control listens. It must listen on an address the other computer can reach: `ACHENTIC_MC_HOST=0.0.0.0`, or a Tailscale address |
| Name | second argument, or `ACHENTIC_MACHINE` | Shown on the tab. Defaults to the computer's name |
| Access word | `ACHENTIC_MC_TOKEN` in the reporter's environment | Needed when mission control has one. You set it; it is sent as a bearer token |

"Working" is a reading of the session record, not a process check: a session counts as working while its last entry is a tool call less than 15 minutes old, a request less than 3 minutes old, or an unfinished answer. A build that runs longer than 15 minutes without output shows as idle until it returns.

Without an access word, anything on the network that can reach mission control can post a report or read the tab, the same as the rest of the page. The reports travel over plain HTTP unless mission control is behind Tailscale or a tunnel.

## Creating tickets

The form does not touch the project's repository. It writes the idea to `~/.achentic/<app>/inbox/`. At the start of its next run the orchestrator gives it the next number, commits it as `tickets/ready/NNN-<title>.md` and starts on it. Until then the page shows it as "Waiting for the orchestrator".

That keeps the web page away from git, and means a ticket can be filed while a build is in progress.

GitHub issue intake ([intake/](../intake/README.md)) still exists and stays off unless `ACHENTIC_GITHUB_REPO` is set. Use one or both.

## Your call: merge, send back or reject

A ticket that is ready to merge (verdict PASS or PASS+NOTES) or blocked waits for you. Its page opens with a box holding the verdict and its notes (or why it stopped), a live preview of the ticket's branch, a note field and three buttons:

| Button | What the orchestrator does |
|---|---|
| Approve and merge (Merge anyway, if blocked) | Merges `agent/<ID>` into the base branch with `--no-ff`, on this machine. Runs `npm ci` if the lock file changed, the gates, and the browser drive if the app has one. If any fails, or the merge conflicts, the merge is undone and the ticket shows as blocked with the reason. Your note goes into the verdict file. Merging a blocked ticket writes a verdict file saying it went in without a pass (`VERDICT: OVERRIDE`) |
| Send back to the builder | Your note is added to the ticket under "Notes from your review" and committed; the old branch is kept as `stale/…`; the ticket is queued again and the builder reads the note |
| Reject | The ticket moves to `tickets/rejected/` with your note; its branch is kept as `stale/…`; it never runs again |

The page never runs git. It writes your choice to `~/.achentic/<app>/decisions/<ID>.json`. If the orchestrator is idle, mission control starts `orchestrator.mjs decide` straight away; if it is building, the choice is applied at the start of its next run. Until then you can change your mind. The orchestrator uses the base branch and gate command of its last run, so the decision lands where the run would have.

Nothing is pushed. There is no push, deploy or "run now" button. To have plain PASS verdicts merged without asking, set `ACHENTIC_AUTO_MERGE=1` for the orchestrator; PASS+NOTES and blocked tickets still wait for you.

## Previews

"Start a live preview of this ticket" runs the ticket's branch so you can click through it before deciding. One preview per project at a time; starting another replaces it.

Set it up once per project in `~/.achentic/<app>/preview.json`:

```json
{ "command": "sh scripts/preview.sh", "port": 3012, "url": "https://mac-mini.tail6a33d8.ts.net:8444" }
```

| Field | Meaning |
|---|---|
| `command` | Builds and starts the app, run by `sh -c` in a separate checkout of the branch (`~/.achentic/<app>/preview-tree`, a detached git worktree, so the orchestrator's checkout is untouched). It gets `PORT`, `HOST=127.0.0.1`, `PREVIEW_TICKET` and `PREVIEW_BRANCH`. Build and start are the app's business, so keep them in a script in the app repository. It must never point at live data; copy it |
| `port` | Where the command listens. Mission control checks it to say when the preview answers |
| `url` | The link shown on the page, for example the tailnet address that `tailscale serve --bg --https=8444 http://127.0.0.1:3012` gives |

Output goes to `~/.achentic/<app>/preview.log`, shown on the page while the preview starts.

## The retry endpoint

`POST /api/apps/<app>/tickets/<ID>/retry` still does what `orchestrator.mjs retry` does, refused while the orchestrator is working on that project. The page uses "Send back" instead.

## Reaching it from anywhere, safely

Whoever can open this page can read your tickets and agent reports, and can queue work that spends your quota and becomes an agent's task. So:

1. It listens on `127.0.0.1` only. Leave it that way.
2. Publish it through your Cloudflare Tunnel with **Cloudflare Access** in front, allowing only your own login. That is the real lock.
3. Set an access word as a second lock: add `ACHENTIC_MC_TOKEN=<something long>` to `~/.achentic/env`. The page then asks for it once per browser. You choose it and type it into the file yourself.

Built in: requests that change something must come from the page itself (same origin, JSON), ticket names are checked, text is never inserted as HTML, and the page cannot be framed by another site.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `ACHENTIC_MC_PORT` | `4400` | Port |
| `ACHENTIC_MC_HOST` | `127.0.0.1` | Address to listen on. Change only if you know why |
| `ACHENTIC_MC_TOKEN` | unset | Access word. Unset means anyone who reaches the page is in |
| `ACHENTIC_HOME` | `~/.achentic` | Where the orchestrator keeps its state |
| `ACHENTIC_GLITCHTIP_TOKEN` | unset | Lets the Monitoring tab read GlitchTip. Same token as the errors sensor |

## Keep it running on the Mac mini

```sh
sudo sh setup/agent-user/install-daemon.sh agent mission-control /Users/agent/work/Achentic
```

It prints the command that starts it. The job restarts the server if it stops.

## Tests

```sh
node --test mission-control/test/mission-control.test.mjs
```

Four more in `monitoring.test.mjs`, against a fake Uptime Kuma and a fake GlitchTip: uptime and history read from a status page; every error and live-check failure with its count, last seen and linked tickets, closed ones last; a project with nothing set up, or a broken settings file; trackers that do not answer and a missing token, with ticketed errors still listed.

Five tests against a made-up project and run record: stations and tallies; a ticket's timeline, skills, tools, helper agents and verdict; a new ticket landing in the inbox without touching the repository; requests from another site, with the wrong content type or odd paths refused; the access word.

## What was checked, and what was not

- The tests above.
- Run against the real history of the sandbox project (five tickets, including the one where pstack ran three competing versions): the ticket page showed `pstack:poteto-mode`, the feature playbook, the arena skill, the four helper agents with their models and tool counts, and the verdict. Looked at on a desktop and a phone-sized screen.
- An inbox idea becoming a numbered, committed ticket is covered by an orchestrator test.

Not checked: the "Working now" panel during a real run (no agent was started; the Claude login on the test machine was a work account at the time). The page behind Cloudflare Access. The daemon install.

## Limits

- It watches; it does not steer. You cannot talk to an agent mid-run.
- Step by step, not word by word. The last action updates every five seconds; an agent's report appears when that agent finishes.
- The skills and helper-agent details come from Claude Code's own run records, a format that is not a promised interface. If an update changes it, those sections go empty and the rest keeps working.
- One machine. It shows the projects on the Mac it runs on.
