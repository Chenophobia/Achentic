# Set up a Mac

Written for Claude Code to follow when someone opens this repository and says "set this machine up". A person can follow it too. Each step says who does it: **Claude** runs the command, **You** means the person has to, because it needs a password, a browser login or `sudo`.

Two levels. Stop after level 1 on a laptop. Go on to level 2 on the machine that should run unattended.

## Level 1: this Mac can run the loop by hand

| # | Who | Step |
|---|---|---|
| 1 | Claude | `sh setup/doctor.sh`. Fix each `MISSING` line with the command it prints, then run it again until it says `Ready` |
| 2 | You | If the doctor asks for a Claude login: `claude auth login`, with the personal account |
| 3 | Claude | Set up the first project: [a new project](#a-new-project) |
| 4 | Claude + You | Write the first ticket together from `tickets/TEMPLATE.md`, save it as `tickets/ready/<KEY>-1.md` and commit, where the key is the project's initials, or the first three letters of a one-word name |
| 5 | Claude | `ACHENTIC_SANDBOX=1 node orchestrator/orchestrator.mjs run --repo ~/work/<name>` and wait |
| 6 | Claude | `sh setup/status.sh`, then show the verdict from `docs/work/<ID>/4-test/verdict.md` on the branch `agent/<ID>`. In a project with the decision log, look one commit back instead, at `agent/<ID>~1`. A project that has the documentation standard keeps the file where it is until you add `docs/ADR.md` to the `ignore` list in its `scripts/docs-standard.json` |
| 7 | You | Read the verdict. This run merges nothing by itself; `git merge agent/<ID>` if you accept it |

Level 1 is done when one ticket has gone from file to verdict on this Mac.

## Level 2: this Mac runs it unattended

The scripts in `setup/bin/` run everything under your own account. The machine must log that account in by itself and must not sleep (`sudo pmset -a sleep 0`, run by you).

| # | Who | Step | Done when |
|---|---|---|---|
| 1 | You | Put the settings in `~/.achentic/env`, one `NAME=value` per line (below) | The file exists, readable by you alone |
| 2 | Claude | `sh setup/bin/install-services.sh`, then the `launchctl` commands it prints. It installs mission control, the Discord watcher, the keeper of the development copies, the container keeper, the login step and the queue that starts ready tickets (`--replace` overwrites ones that differ) | http://localhost:4400 answers |
| 3 | You | To have each ticket merge through its own pull request: on GitHub turn on "Allow auto-merge" and require status checks on the default branch. Without required checks GitHub merges a pull request as soon as it opens | A direct push to the default branch is refused |
| 4 | Claude | Have a ticket ready; the queue starts it (below) | The log shows a ticket being built |
| 5 | You | Deploy the app so it has an address (see "Hosting"), and choose how you open mission control from your phone ([signing in](#signing-in-to-mission-control)) | The address answers |
| 6 | You | Add the [live check](../sensors/README.md), [uptime check](../sensors/uptime-kuma/README.md) and [error collection](../sensors/glitchtip/README.md) | Monitors green; a test error shows up as an issue |
| 7 | You | Optional: create a Discord webhook and add `ACHENTIC_DISCORD_WEBHOOK_URL=…` to `~/.achentic/env` ([alerts](../orchestrator/README.md#alerts-to-discord)) | Blocking a ticket on purpose posts once |

Claude's part in level 2: explain each step, check the "done when" with `sh setup/status.sh` and the logs, and read errors. It does not run the `sudo` steps or handle a token or the webhook.

To run everything as a separate macOS user instead, with more walls around the agents, see [agent-user/README.md](agent-user/README.md). That has never been set up.

## Signing in to mission control

Mission control opens three ways and checks each one itself. Everything else gets a refusal ([the exact rules](../mission-control/README.md#who-can-open-it)).

| Way | Where you open it | What to set up |
|---|---|---|
| This machine | http://localhost:4400 | Nothing |
| Private network (Tailscale) | `http://<machine name>:4400`, or the HTTPS address from `tailscale serve` | Tailscale, signed in on this machine and on your phone and computer. Nothing in Achentic |
| Public address with a login (Cloudflare Tunnel and Access) | `https://<your address>` | Two settings in `~/.achentic/env` |

**Private network.** All of it is yours to do. Mission control asks Tailscale's own program (`tailscale status --json`) whether this machine is connected and at which addresses, and opens this way only while Tailscale confirms it.

1. Install Tailscale on this machine, your phone and your computer, and sign all three in to your account.
2. Open `http://<machine name>:4400` on the phone. For an HTTPS address instead, run `tailscale serve --bg --https=8443 http://127.0.0.1:4400` on this machine. Use `serve`, never `funnel`: funnel is the public internet. A device that has a tag in Tailscale names no user over the HTTPS address, so open the plain one from it.

**Public address.** All of it is yours to do, in this order.

1. In Cloudflare Zero Trust, under Access, add a self-hosted application for the address, with a policy that lets in only your own login.
2. Add the address to your tunnel, pointing at `http://localhost:4400`. The tunnel has to run on this machine and reach it that way.
3. Put two lines in `~/.achentic/env`: the team name (the first part of `<team>.cloudflareaccess.com`) and the application's "Application Audience (AUD) Tag", which its overview page shows.

```
ACHENTIC_MC_ACCESS_TEAM=<team>
ACHENTIC_MC_ACCESS_AUD=<tag>
```

4. Restart it: `launchctl kickstart -k gui/$(id -u)/com.achentic.mission-control`, and the same for `com.achentic.development` if you use the development copy.

**Done when** the log, `~/Library/Logs/achentic-mission-control.log`, names the ways that are open, the phone opens the page, and `curl -s -o /dev/null -w '%{http_code}' http://<this machine's home network address>:4400/` prints `403`.

### When a sign-in does not work

You can always get in on this machine, at http://localhost:4400. Then:

| What you see | What to do |
|---|---|
| "Mission control does not open this way" over the private network | Check that Tailscale is connected on both ends (`tailscale status`). Use the Tailscale name or address, not the home network one. If your home network itself uses addresses from 100.64 to 100.127, only the HTTPS address from `tailscale serve` opens |
| The same at the public address | The log says once why: no team name and tag set, made for another application (check the tag), run out, the team's key could not be read (the machine could not reach Cloudflare), or it did not come through a tunnel on this machine (point the tunnel at `http://localhost:4400`). Correct it and restart |
| Cloudflare lets you in, and later does not | Sign out at `https://<team>.cloudflareaccess.com/cdn-cgi/access/logout` and sign in again |
| The page asks for an access word you do not have | It is the line `ACHENTIC_MC_TOKEN` in `~/.achentic/env`. Change it or take it out, then restart |

## Keeping a project running

- The queue service starts a run by itself whenever a project has work. The run builds every ready ticket, sandboxed, two side by side, merges `PASS` and `PASS+NOTES`, and waits out the account's usage limit. Its output is in `~/.achentic/<name>/run-<date>.log`, the queue's own in `~/Library/Logs/achentic-queue.log`. Pause it with `node orchestrator/orchestrator.mjs pause <name>` ([the queue](../orchestrator/README.md#the-queue)).
- A project's first run is started by hand if its branch is not `main`: `ACHENTIC_BASE=<branch> setup/bin/run-tickets.sh ~/work/<name>`. The branch is remembered.
- The container keeper starts the containers named in `~/.achentic/keep-running.txt` when Docker leaves them stopped; copy `setup/bin/keep-running.txt.example` there.

How much is worked on at once can be changed while runs are going: mission control's Settings page, or `node orchestrator/orchestrator.mjs limits`. It has a cap per project, the tickets of that project at once, which wins over `ACHENTIC_PARALLEL`, and one total, the agents and their helpers at work on the whole machine. Lowering stops no agent: nothing new starts until there is room again, and 0 pauses: no ticket, agent or helper starts, also not the next step of a ticket under way. See `orchestrator/README.md`, "How much is worked on at once".

| Setting | The launcher uses | Where it is kept |
|---|---|---|
| `ACHENTIC_PARALLEL` | `2` unless set | `~/.achentic/env` |
| `ACHENTIC_DAILY_CAP` | `8` unless set | The shell that starts the run, or `~/.achentic/env` |
| `ACHENTIC_MERGE` | Not set, so it merges on this machine. Set `pr` for a pull request per ticket | `~/.achentic/env`; also remembered per project in `~/.achentic/<app>/orchestrator.json` |
| `ACHENTIC_PR_STUCK_MINUTES` | `10` unless set: how long a pull request may be stuck before the run acts or names it | `~/.achentic/env` |
| `ACHENTIC_MIN_FREE_GB` | `10` unless set: with less free space no ticket starts | `~/.achentic/env` |
| `ACHENTIC_COMMAND_MEMORY_GB` | `4` unless set: a command of an agent that takes more memory is ended, and the agent is told | `~/.achentic/env` |
| `ACHENTIC_AUTO_MERGE` | `notes`, always | Set by the launcher itself |
| `ACHENTIC_SANDBOX` | `1`, always | Set by the launcher itself |
| `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL` | The repository's names, unless set | `~/.achentic/env`, only to differ; see "Which models the builds use" |
| `ACHENTIC_<ROLE>_EFFORT` | The repository's level for the role, unless set | `~/.achentic/env`, only to differ; see "How hard each agent thinks" |

Every other setting is in [orchestrator/README.md](../orchestrator/README.md#settings).

What no repository holds, and has to be set up again on a new machine: the Claude sign-in, the GitHub sign-in, the tokens and the alert address in `~/.achentic/env`, GitHub's branch settings, and the monitoring containers with their own accounts (Uptime Kuma, GlitchTip).

### Which models the builds use

Every role asks for a model by a short name, `sonnet`, `opus` or `haiku`. `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_OPUS_MODEL` and `ANTHROPIC_DEFAULT_HAIKU_MODEL` decide which models those names mean, for every role and for every helper a role starts.

- **The repository sets all three**, in `orchestrator/lib/models.mjs`, and that is the only place in the code. When new models come out, change the names there by a ticket.
- **A machine needs the settings only to differ from the repository.** Put any of them in `~/.achentic/env`; the machine's value wins for that one, and the others keep the repository's.
- **A run reads its settings once, when it starts.** A change counts from the next run.
- **Why they are set at all:** a Claude program installed with Homebrew does not update itself. Without these settings its short names keep meaning the models of the day it was installed.

`sh setup/status.sh` prints the version of the Claude program, what each short name means and whether that comes from the repository or from the machine, and the model of each project's last builder and reviewer run.

To give one role another model, set its own variable in `~/.achentic/env` to a short name or an exact model name:

| Setting | Role | Without it |
|---|---|---|
| `ACHENTIC_BUILDER_MODEL` | Builder, also when it is continued | `sonnet` |
| `ACHENTIC_VERIFIER_MODEL` | Reviewer | `opus` |
| `ACHENTIC_DOCS_MODEL` | Documentation writer | `sonnet` |
| `ACHENTIC_ARENA_MODEL` | Researchers | `opus` |
| `ACHENTIC_JUDGE_MODEL` | Arena judge | The reviewer's model |
| `ACHENTIC_ROUTER_MODEL` | The call that decides whether a ticket needs an arena | `ACHENTIC_ARENA_MODEL`, then the builder's model |

"Without it" is what the agent's own file says, see [Agent files](../orchestrator/README.md#agent-files). A setting on the machine wins over that file, and the run's log says so. A `model:` line in a project's own documentation writer file or lens file wins over the machine.

### How hard each agent thinks

Every agent, and every helper it starts, works at the effort level `low`, `medium`, `high` or `xhigh`. To give one role another level on this machine, set its variable in `~/.achentic/env`:

| Setting | Role | Without it |
|---|---|---|
| `ACHENTIC_BUILDER_EFFORT` | Builder, also when it is continued | `medium` |
| `ACHENTIC_VERIFIER_EFFORT` | Reviewer, also when it checks the waits between tickets | `medium` |
| `ACHENTIC_DOCS_EFFORT` | Documentation writer | `low` |
| `ACHENTIC_ARENA_EFFORT` | Researchers | `medium` |
| `ACHENTIC_JUDGE_EFFORT` | Arena judge | `xhigh` |
| `ACHENTIC_ROUTER_EFFORT` | The call that decides whether a ticket needs an arena | `low` |

A ticket's `Effort:` line wins over the machine's setting, and the machine's setting over the level in the agent's file. Without either, the builder works at `xhigh` on a ticket marked `Hardness: hard`. The documentation writer and the judge ignore the ticket's line; the judge works at `xhigh` on a `Security: yes` ticket whatever else is set. `CLAUDE_CODE_EFFORT_LEVEL` is no longer used, and `sh setup/status.sh` says so while it is still in `~/.achentic/env`. The same command prints every role's level and where it comes from.

## The folder for notes and records

Optional. It keeps decision logs, release notes and ticket descriptions off this Mac's own disk.

1. Make an empty folder inside the disk you want, not at its top level. Achentic never makes it, so that an unplugged disk is not replaced by a folder on the internal one.
2. Write `ACHENTIC_NOTES=<that folder>` into `~/.achentic/env` yourself. The path stays on this Mac; never put it into a repository.
3. Keys never go into the folder. Code refuses to save a note that looks like it holds one.
4. Restart the services, then move one project at a time: `sh setup/bin/with-env.sh node orchestrator/orchestrator.mjs move-records --repo <app-repo>` shows every change, and `--yes` does it.
5. The first time a background service opens an external disk, macOS may ask whether it may. Only you can allow it: answer on the Mac's own screen, or open System Settings > Privacy & Security > Files & Folders and allow `node` to use removable volumes. Until somebody answers, a read hangs; Achentic gives up on it, carries on showing the page, and sends one alert saying this.

There is no second copy of the folder yet. Its Git history beside it protects against a bad edit, not against a broken disk.

## Hosting

Nothing in this repository deploys an app. The intended layout on a Mac mini:

- Each app runs as its own Docker Compose project, from a checkout of its default branch.
- One Cloudflare Tunnel publishes the apps. Uptime Kuma and GlitchTip stay on `localhost` unless you put them behind Cloudflare Access.
- Putting a merged change live (pull, rebuild, restart) is the app's own step.
- The app gets `ERROR_DSN` in its environment so it reports to GlitchTip.

## Releases

A merge makes no version. When the owner says "release", a session runs `node orchestrator/orchestrator.mjs release --repo <app>` (`--fix`, `--big`, `--only <id>`, `--back`, `--with-taken-back`, `--dry-run`: [what each does](../orchestrator/README.md#releases)). Give each project a `live.json` in its folder under the Achentic home (`~/.achentic/<app>/live.json`) so a release can put it live and check it:

```
{"name":"My app","commit":["/usr/local/bin/docker","inspect","--format","{{index .Config.Labels \"org.opencontainers.image.revision\"}}","my-app"],"url":"https://app.example.com","backup":["sh","/Users/<you>/my-app/backup.sh"],"deploy":["sh","/Users/<you>/my-app/put-live.sh"],"liveWithinMinutes":45}
{"name":"Achentic","commit":["git","-C","/Users/<you>/work/Achentic","rev-parse","HEAD"],"url":"https://<machine>.<tailnet>.ts.net:8443","deploy":["sh","/Users/<you>/work/Achentic/setup/bin/update-running-copy.sh"]}
```

Before a session brings a taken-back change live again, it tells the owner in plain words which changes were taken back (by their short names), that this release would put them live again, and that the other way is to release only named tickets. It asks once, and uses `--with-taken-back` or names such a ticket with `--only` only after the owner said yes.

`put-live.sh` and `backup.sh` stand for the app's own scripts; each is given the version and the commit, and `put-live.sh` of an app built by a GitHub workflow waits for the image of the new tag. A command you run without a shell's PATH needs its full path (like `docker` in `/usr/local/bin`). Without `deploy`, a release makes the version and the notes and puts nothing live. `"push": false` keeps a project's versions off GitHub.

To try merged changes before they are released, give the project a development copy: `~/.achentic/<app>/development.json` with the command that builds and starts it, a port, its own data folder and the production folders it must never touch.

```
{"command":"npm ci && DATABASE_FILE=$DEVELOPMENT_DATA/app.db npm start","port":4600,"url":"https://<machine>.<tailnet>.ts.net:8445","data":"/Users/<you>/development-data/my-app","production":["/Users/<you>/my-app/data"]}
```

The service installed by `setup/bin/install-services.sh` picks the file up by itself, and a release then takes what that copy is running ([every key](../orchestrator/README.md#development-copies), [Achentic's own](../mission-control/README.md#development-copies)). The private network's address in front of the port is set up by you.

A running copy from before releases existed has no `release` command: the first time, bring it forward with `git pull` in that checkout and restart the two services (`launchctl kickstart -k gui/$(id -u)/com.achentic.mission-control`, and the same for `com.achentic.notify-tickets`). From then on a release does both.

Achentic's running copy, after it went back to a version from before releases existed, has the old script and no `release` command: bring it forward with `git checkout master && git pull` in that checkout.

## A new project

Achentic has no starter kit. A project is any Git repository in `~/work/<name>` with its own code and checks. It needs:

1. Gates: `scripts/gates.sh`, which ends with an error when something is wrong. Another command goes into `ACHENTIC_GATES`.
2. A folder `tickets/ready/`, and the base branch `main` unless `ACHENTIC_BASE` names another.
3. The plugin the builders use. Once per machine: `claude plugin marketplace add cursor/plugins`. Then inside the project: `claude plugin install pstack@cursor-plugins --scope project`, and commit the settings file it changes.
4. With a [notes folder](#the-folder-for-notes-and-records), the pages every project has: run `node orchestrator/orchestrator.mjs move-records --repo <path>`, then `move-pages`. Each shows what it would do, and `--yes` does it.

It appears in mission control after its first run.

### The project's check

Optional. It is one command that drives the real thing and sees whether it still behaves: a web app clicked through in a browser, or a tool's commands run and their output compared. Achentic runs it after the gates and takes the first of these:

1. The setting `ACHENTIC_CHECK`, remembered for the project. `ACHENTIC_CHECK=off` means no check.
2. `sh scripts/check.sh`, when the project has that file.
3. `node tools/verify/drive.mjs all`, when the project has that file.

The command must:

- exit non-zero when something is wrong, which sends the ticket back to the builder
- leave no process behind
- need no network beyond localhost
- play no sound

## Achentic as a project

Achentic's own changes go through the same cycle as any app. The orchestrator must not change under a run, so the tickets are built in a second clone and never in the checkout that runs the orchestrator and mission control. The orchestrator refuses `--repo` pointing at its own checkout.

```sh
git clone https://github.com/Chenophobia/Achentic ~/work/projects/Achentic
ACHENTIC_BASE=master ~/work/Achentic/setup/bin/run-tickets.sh ~/work/projects/Achentic
```

The folder must be named `Achentic`: that name is the project in mission control, the folder under `~/.achentic/` and the ticket key, `ACH`. The base branch is remembered. Its gates are `sh scripts/gates.sh`: no comments, and every test.

Set `ACHENTIC_MERGE=pr` in `~/.achentic/env` to have every ticket go through its own pull request ([how](../orchestrator/README.md#shipping-each-ticket-through-its-own-pull-request)). `ACHENTIC_PUBLISH=achentic-tickets` additionally carries to GitHub whatever the clone's base holds that no ticket's pull request does, such as a ticket filed there. Merged tickets change nothing that runs: the checkout that runs mission control and the orchestrator moves only by a release (see [Releases](#releases)), which runs `setup/bin/update-running-copy.sh <version>` there. That script goes to a released version, forward or back, restarts the page, the Discord watcher, the queue and the keeper of the development copies (each copy is down while it is built again), and goes back by itself when the page does not answer.

## Where to look

| Question | Command or file |
|---|---|
| Everything at a glance, with each ticket's full story | Mission control: http://localhost:4400 |
| The same in a terminal | `sh setup/status.sh` |
| What is in the queue, what is waiting for me | `node orchestrator/orchestrator.mjs status --repo <app>` |
| What happened, step by step | `~/.achentic/<app>/orchestrator.log` |
| Output of a run, and of the queue that starts it | `~/.achentic/<app>/run-<date>.log`, `~/Library/Logs/achentic-queue.log` |
| What an agent actually said | `~/.achentic/<app>/logs/<ticket>-builder-1.json`, `…-verifier-1.json` |
| What it cost | `~/.achentic/<app>/runs.jsonl` |
| The Discord watcher's output | `~/Library/Logs/achentic-notify-tickets.log` |
| A development copy's output | `~/.achentic/<app>/development.log` |
| The live check's output | `~/Library/Logs/achentic-sensor-<app>.log` |
| Jobs of the separate agent user | `/Users/agent/.achentic/<job>-<app>.log` |
| Browser evidence of the last check | `<app>/.verify-evidence/` |
| Screenshots from a failed live check | `~/.achentic/<app>/sensor-evidence/<ticket>/` |
| Uptime Kuma, GlitchTip | `http://localhost:3011`, `http://localhost:8000`, `docker logs <container>` |

## When something is wrong

| Sign | Likely cause | Do |
|---|---|---|
| Ticket `blocked`: "Builder run failed" with a login message | Token expired or wrong account | `claude auth status`, sign in again, then `retry` |
| Ticket `blocked`: `error_max_budget_usd` | One run went over the guard | Read the builder file. Raise `ACHENTIC_BUILD_MAX_USD` or split the ticket, then `retry` |
| Ticket `blocked`: "protected files" | The agent tried to change a gate | Read its report. If the gate is wrong, change it yourself; then `retry` |
| Ticket `blocked`: "Still failing after 3 attempts" | The ticket is too big or the done-check is unclear | Send it back with what you found: `retry <ID> --keep --note "…"`, or rewrite it smaller |
| `skipped: working tree is not clean` | Someone left changes in the project's clone | Commit or stash them there |
| `skipped: daily cap` | The day's cap is reached | Wait, or raise `ACHENTIC_DAILY_CAP` |
| Nothing has run for hours | A pause, the queue service is not loaded, or the Mac slept | `node orchestrator/orchestrator.mjs status --repo <app>`; `~/Library/Logs/achentic-queue.log`; `sh setup/status.sh` |
| Uptime Kuma says a push monitor is down | The job stopped running or crashes before its end | The job's own log file, above |
| Live check `down` | The app or the tunnel is unreachable | That is hosting, not code: check the container and `cloudflared` |
