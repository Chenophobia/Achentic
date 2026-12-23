# Set up a Mac

Written for Claude Code to follow when someone opens this repository and says "set this machine up". A person can follow it too. Each step says who does it: **Claude** runs the command, **You** means the person has to, because it needs a password, a browser login or `sudo`.

Two levels. Stop after level 1 on a laptop. Go on to level 2 on the machine that should run unattended.

## Level 1: this Mac can run the loop by hand

| # | Who | Step |
|---|---|---|
| 1 | Claude | `sh setup/doctor.sh`. Fix each `MISSING` line with the command it prints, then run it again until it says `Ready` |
| 2 | You | If the doctor asks for a Claude login: `claude auth login`, with the personal account |
| 3 | Claude | `sh setup/new-project.sh <name>` for the first project. It ends with the next commands |
| 4 | Claude + You | Write the first ticket together from `tickets/TEMPLATE.md`, file it in mission control (`node mission-control/server.mjs`, New ticket), or save it as `tickets/ready/<KEY>-1.md` and commit, where the key is the project's initials |
| 5 | Claude | `ACHENTIC_SANDBOX=1 node orchestrator/orchestrator.mjs run --repo ~/work/<name>` and wait. A simple ticket takes about five minutes |
| 6 | Claude | `sh setup/status.sh`, then show the verdict from `docs/work/<ID>/4-test/verdict.md` on the branch `agent/<ID>` |
| 7 | You | Read the verdict. `git merge agent/<ID>` if you accept it |

Level 1 is done when one ticket has gone from file to verdict on this Mac.

## Level 2: this Mac runs it unattended

Do these in order. Each has its own guide; this table is the order and the check.

| # | Who | Step | Guide | Done when |
|---|---|---|---|---|
| 1 | You | Create the agent user: `sudo sh setup/agent-user/create-user.sh agent` | [agent-user/README.md](agent-user/README.md) | It prints the new home folder |
| 2 | You | Close your own home folder to other users if the script says it is open | same | `chmod 700` done |
| 3 | You | `sudo -u agent -i`, then install Node and Claude Code for that user, clone this repository and the app into `~/work` | same | `sh setup/doctor.sh` says `Ready` as that user, apart from the login |
| 4 | You | As that user: `claude setup-token`, paste the token into `~/.achentic/env` as `CLAUDE_CODE_OAUTH_TOKEN=…` | same | The file has the line; nobody else can read it |
| 5 | You | As that user: one ticket by hand, `sh setup/agent-user/run-as-agent.sh orchestrator ~/work/<app>` | same | It ends in `review` or `blocked`, not an error |
| 6 | You | Schedule the orchestrator: `sudo sh setup/agent-user/install-daemon.sh agent orchestrator /Users/agent/work/<app>`, then the start command it prints | same | `sh setup/status.sh` shows it loaded |
| 6b | You | Keep mission control running: `sudo sh setup/agent-user/install-daemon.sh agent mission-control /Users/agent/work/Achentic`; add `ACHENTIC_MC_TOKEN=…` to the agent's env; publish it behind Cloudflare Access | [../mission-control/README.md](../mission-control/README.md) | The page lists the project and its tickets; a ticket filed there is built on the next run |
| 7 | You | Deploy the app so it has an address (see "Hosting" below) | — | The address answers |
| 8 | You | Schedule the live check: `… install-daemon.sh agent sensor /Users/agent/work/<app> <address>` | [../sensors/README.md](../sensors/README.md) | Loaded; first run logs `ok` |
| 9 | You | Start Uptime Kuma, create its admin, add monitors and the two push monitors | [../sensors/uptime-kuma/README.md](../sensors/uptime-kuma/README.md) | Monitors green |
| 10 | You | Start GlitchTip, register, create the project and token, set `ERROR_DSN` for the app, schedule `errors` | [../sensors/glitchtip/README.md](../sensors/glitchtip/README.md) | A test error shows up as an issue |
| 11 | You | Add `ACHENTIC_GITHUB_REPO=<owner>/<name>` to the agent's `~/.achentic/env` | [../intake/README.md](../intake/README.md) | An issue you open with the label `agent` becomes a ticket on the next scheduled run |
| 11b | You | Create a Discord webhook, add `ACHENTIC_DISCORD_WEBHOOK_URL=…` to the agent's env, and keep the watcher running: `node orchestrator/alerts.mjs` (long-running, like mission control; `--once` for a single pass) | [../orchestrator/README.md](../orchestrator/README.md#alerts-to-discord) | Blocking a ticket on purpose, waiting past `ACHENTIC_ALERT_BLOCK_GRACE`, posts once |
| 12 | You | On GitHub: protect `main`, require the `gates` check | — | A direct push to `main` is refused |

Claude's part in level 2: explain each step, check the "done when" with `sh setup/status.sh` and the logs, and read errors. It does not run the `sudo` steps or handle the token.

## Keeping a project running

What Level 2 above gets you to the start of: the owner's own routine, shipped with the repository under `setup/bin/` so it works the same from a fresh clone on another machine.

- Start a run, detached so it outlives the session: `nohup setup/bin/run-tickets.sh ~/work/<name> >> ~/.achentic/<name>/run-$(date +%F).log 2>&1 &`.
- Keep it going unattended, also detached: `nohup setup/bin/keep-tickets-running.sh ~/work/<name> >> ~/.achentic/<name>/keeper.log 2>&1 &`. For Achentic's own tickets, set `AFTER=setup/bin/update-running-copy.sh` first, so the checkout mission control runs from comes forward once the night's tickets are merged.
- Install the four services that should always be running: `sh setup/bin/install-services.sh` (`--replace` to overwrite ones that already differ). It writes mission control, the Discord alerts watcher, the Docker container keeper and the login step as LaunchAgents under `~/Library/LaunchAgents`, and prints the `launchctl` commands that load them.

Settings this routine relies on, and where each lives:

| Setting | Value | Where |
|---|---|---|
| `ACHENTIC_PARALLEL` | `2` | `~/.achentic/env`, read by the launcher |
| `ACHENTIC_MERGE` | `pr` | Remembered per project, in `~/.achentic/<app>/orchestrator.json` once a run sets it |
| `ACHENTIC_AUTO_MERGE` | `notes` | Set by the launcher itself; not stored anywhere |
| `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_OPUS_MODEL` | Only to differ from the repository | `~/.achentic/env`; see "Which models the builds use" |

What no repository holds, and has to be set up again on a new machine: the Claude sign-in, the GitHub sign-in, the tokens and the alert address in `~/.achentic/env`, GitHub's "Allow auto-merge" and required status checks on each project's default branch, and the monitoring containers with their own accounts (Uptime Kuma, GlitchTip).

### Which models the builds use

Every role asks for a model by a short name, `sonnet` or `opus`. `ANTHROPIC_DEFAULT_SONNET_MODEL` and `ANTHROPIC_DEFAULT_OPUS_MODEL` decide which models those two names mean, for every role and for every helper a role starts.

- **The repository sets both**, in `orchestrator/lib/models.mjs`, and that is the only place in the code. When new models come out, change the two names there by a ticket.
- **A machine needs the two settings only to differ from the repository.** Put one or both in `~/.achentic/env`; the machine's value wins for that one, and the other keeps the repository's.
- **A run reads its settings once, when it starts.** A change counts from the next run.
- **Why they are set at all:** a Claude program installed with Homebrew does not update itself. Without the two settings its short names keep meaning the models of the day it was installed.

`sh setup/status.sh` prints the version of the Claude program, what each short name means and whether that comes from the repository or from the machine, and the model of each project's last builder and reviewer run.

To give one role another model, set its own variable in `~/.achentic/env` to a short name or an exact model name:

| Setting | Role | Without it |
|---|---|---|
| `ACHENTIC_BUILDER_MODEL` | Builder, also when it is continued | `sonnet` |
| `ACHENTIC_VERIFIER_MODEL` | Reviewer | `opus` |
| `ACHENTIC_DOCS_MODEL` | Documentation writer | The builder's model |
| `ACHENTIC_ARENA_MODEL` | Researchers | The builder's model |
| `ACHENTIC_JUDGE_MODEL` | Arena judge | The reviewer's model |
| `ACHENTIC_ROUTER_MODEL` | The call that decides whether a ticket needs an arena | `ACHENTIC_ARENA_MODEL`, then the builder's model |

A `model:` line in the documentation writer's role file or in a researcher's lens file wins over `ACHENTIC_DOCS_MODEL` and `ACHENTIC_ARENA_MODEL`.

## Hosting

Nothing in this repository deploys an app. The intended layout on the Mac mini:

- Each app runs as its own Docker Compose project, started by you from a checkout of `main`.
- One Cloudflare Tunnel publishes the apps. Uptime Kuma and GlitchTip stay on `localhost` unless you put them behind Cloudflare Access.
- Deploying is: `git pull` on `main`, rebuild, restart. By you.
- The app gets `ERROR_DSN` in its environment so it reports to GlitchTip.

## Versions

To have a project version itself and let the Discord watcher announce each new version as it goes live, give it two things: changes that arrive as tickets (so every merge carries a `Version:` line), and a `live.json` in its folder under the Achentic home (`~/.achentic/<app>/live.json`) with a command that prints the commit the running app was built from. The watcher then tags each merged pull request as a GitHub release and posts a card once that commit is live. A project without `live.json` is untouched.

The command runs under launchd with `/opt/homebrew/bin:/usr/bin:/bin` as its PATH, so a tool outside those (like `docker` in `/usr/local/bin`) needs its full path. The two projects switched on by hand:

```
Learn-Japanese-Anki: {"name":"Learn Japanese","commit":["/usr/local/bin/docker","inspect","--format","{{index .Config.Labels \"org.opencontainers.image.revision\"}}","learn-japanese"],"url":"https://app.example.com","liveWithinMinutes":45}
Achentic itself: {"name":"Achentic","commit":["git","-C","/Users/<you>/work/Achentic","rev-parse","HEAD"],"url":"https://<machine>.<tailnet>.ts.net:8443"}
```

Achentic has no `liveWithinMinutes` because its running copy is updated between runs, sometimes hours after a merge.

## A new project later

```sh
sh setup/new-project.sh <name>
```

On the unattended Mac, also clone it for the agent user and repeat level 2 steps 6, 8 and 10 for it.

## Achentic as a project

Achentic's own changes go through the same cycle as any app: a ticket, the builder, the gates, a verifier that did not write it, a merge. The orchestrator must not change under a run, so the tickets are built in a second clone and never in the checkout that runs the orchestrator and mission control. The orchestrator refuses `--repo` pointing at its own checkout.

```sh
git clone https://github.com/Chenophobia/Achentic ~/work/projects/Achentic
ACHENTIC_BASE=master ~/work/Achentic/setup/bin/run-tickets.sh ~/work/projects/Achentic
```

The folder must be named `Achentic`: that name is the project in mission control, the folder under `~/.achentic/` and the ticket key, `ACH`. After the first run the project is listed in mission control and New ticket can file to it; the base branch is remembered. Its gates are `sh scripts/gates.sh`: no comments, and every test.

Add `ACHENTIC_PUBLISH=achentic-tickets` to put merged tickets on GitHub by itself: each run pushes the clone's `master` to that branch and keeps a pull request into the default branch open or ready, and brings `master` back up to date once that pull request is merged. Still needed from you: pulling the running checkout and restarting mission control after the merge, same as for any other project.

Add `ACHENTIC_MERGE=pr` instead to have every would-be merge go through the ticket's own pull request, with GitHub asked to auto-merge it, rather than merging on the machine; see [orchestrator/README.md](../orchestrator/README.md#shipping-each-ticket-through-its-own-pull-request). The GitHub repository needs "Allow auto-merge" turned on, and a ruleset or branch protection on the default branch with required status checks, since without required checks GitHub merges a pull request as soon as it opens. Still needed from you: pulling the running checkout and restarting mission control once a ticket's pull request merges.

## Where to look

| Question | Command or file |
|---|---|
| Everything at a glance, with each ticket's full story | Mission control: http://localhost:4400 |
| The same in a terminal | `sh setup/status.sh` |
| What is in the queue, what is waiting for me | `node orchestrator/orchestrator.mjs status --repo <app>` |
| What happened, step by step | `~/.achentic/<app>/orchestrator.log` |
| What an agent actually said | `~/.achentic/<app>/logs/<ticket>-builder-1.json`, `…-verifier-1.json` |
| What it cost | `~/.achentic/<app>/runs.jsonl` |
| Why a ticket is blocked | `status` shows the reason; then the builder or verifier file above |
| Output of the scheduled job, own user | `~/Library/Logs/achentic-<app>.log`, `~/Library/Logs/achentic-sensor-<app>.log` |
| Output of the scheduled job, agent user | `/Users/agent/.achentic/<job>-<app>.log` |
| Is a job loaded, when did it last run | `launchctl print system/com.achentic.orchestrator.<app>` |
| Run a job now | `sudo launchctl kickstart system/com.achentic.orchestrator.<app>` |
| Browser evidence of the last check | `<app>/.verify-evidence/` |
| Screenshots from a failed live check | `~/.achentic/<app>/sensor-evidence/<ticket>/` |
| Uptime Kuma, GlitchTip | `http://localhost:3011`, `http://localhost:8000`, `docker logs <container>` |

When the jobs run as the agent user, `~/.achentic` means `/Users/agent/.achentic`; read it with `sudo -u agent sh setup/status.sh`.

## When something is wrong

| Sign | Likely cause | Do |
|---|---|---|
| Ticket `blocked`: "Builder run failed" with a login message | Token expired or wrong account | As the agent user: `claude setup-token` again, update `~/.achentic/env`, then `retry` |
| Ticket `blocked`: `error_max_budget_usd` | One run went over the guard | Read the builder file. Raise `ACHENTIC_BUILD_MAX_USD` or split the ticket, then `retry` |
| Ticket `blocked`: "protected files" | The agent tried to change a gate | Read its report. If the gate is wrong, change it yourself; then `retry` |
| Ticket `blocked`: "Still failing after 3 attempts" | The ticket is too big or the done-check is unclear | Rewrite the ticket smaller, `retry` |
| `skipped: working tree is not clean` | Someone left changes in the agent's clone | Commit or stash them there |
| `skipped: daily cap` | Three tickets already started today | Wait, or raise `ACHENTIC_DAILY_CAP` |
| Nothing has run for hours | Job not loaded, or the Mac slept | `sh setup/status.sh`; `sudo pmset -a sleep 0` on the Mac mini |
| Uptime Kuma says a push monitor is down | The job stopped running or crashes before its end | The job's own log file, above |
| Live check `down` | The app or the tunnel is unreachable | That is hosting, not code: check the container and `cloudflared` |
