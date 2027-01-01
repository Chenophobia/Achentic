# Crash course

How the system works, how the parts talk, what costs tokens.

## 1. The idea

You write a ticket. A script hands it to an agent that builds it. Plain scripts check the code. A second agent, which did not write it, tries to break it. A passing ticket is merged. Sensors watch the live app and write tickets themselves when something breaks.

The six phases a ticket goes through: [08-phases.md](08-phases.md).

## 2. Words

| Word | Meaning |
|---|---|
| Headless | `claude -p "prompt"`: Claude Code with no chat window. Runs, prints a result, exits. This is how every agent here is called |
| pstack | Lauren Tan's plugin. The engine. `/pstack:poteto-mode` picks a playbook for the task |
| Ticket | A markdown file: goal, a done-check that can pass or fail, proof wanted. See [the template](../tickets/TEMPLATE.md) |
| Gates | `scripts/gates.sh` in the project. The exit code decides. No AI |
| Check | The project's own check after a build: a web app clicked through, a tool's commands run. See [09](09-declaring-a-check.md) |
| Verdict | `PASS`, `PASS+NOTES` or `FAIL` from an agent that did not write the change |
| Orchestrator | The script that runs the loop. Not an AI |
| Sensor | A script that watches the live app |

## 3. The parts

| Part | Where | What it does |
|---|---|---|
| Template | `template/` | Start of every app: TypeScript strict, gates, CI file, agent rules |
| Orchestrator | `orchestrator/` | Takes tickets through build, checks, verdict and merge |
| Mission control | `mission-control/` | One web page for all projects: running now, and every ticket's history |
| Alerts | `orchestrator/alerts.mjs` | Posts to Discord: stuck, merged or live, down, back up |
| Intake | `intake/` | A GitHub issue becomes a ticket |
| Live check | `sensors/verify-live.mjs` | Is the live app working for a user? Files a ticket if not |
| Uptime check | `sensors/uptime-kuma/` | Is it up? |
| Error collection | `sensors/glitchtip/`, `sensors/errors.mjs` | A new error in the live app becomes a ticket |
| Launchers | `setup/bin/` | Start runs, keep them going, keep the services up |
| Agent user | `setup/agent-user/` | A separate macOS account that owns nothing valuable. Never set up |

## 4. What talks to what

```
 you, a sensor, or the intake
              │
              ▼
   project repo: tickets/ready/MA-1.md
              │
              ▼
       ORCHESTRATOR (script, no AI) ── branch agent/MA-1
              │
              ▼
 ┌──► BUILDER    claude -p, Sonnet, pstack          uses tokens
 │            ▼
 │    branch checks  (commit? clean? gate files untouched? notes written?)
 │            ▼
 ├──── GATES      sh scripts/gates.sh               no tokens
 │            ▼
 ├──── CHECK      the project's check, if any       no tokens
 │            ▼
 │    documentation writer, if the project has the standard without notes
 │            ▼
 └──── VERIFIER   claude -p, Opus, fresh process    uses tokens
              │ PASS
              ▼
       with notes: the documentation writer runs here, and the verifier looks at its pages
              ▼
       merge: on the machine, or a pull request GitHub merges when its checks pass

 LIVE APP ◄── live check, errors ──► a new ticket
 LIVE APP ◄── uptime check ──► alerts.mjs ──► Discord
```

A finding goes back up to the builder, three attempts in all. Rules that hold it together:

- The orchestrator talks to agents only by starting `claude -p` and reading what it prints. Agents never talk to each other.
- State lives in files: open tickets, their notes and verdict (`docs/work/<ID>/`) and, once merged, one entry each in the decision log (`docs/ADR.md`) in the project's repository, everything else in `~/.achentic/<app>/`.
- A ticket reaches the base branch only with a verifier's passing verdict, unless a person merges it. Nothing here pushes to the default branch or deploys an app.

## 5. How an agent is called

The orchestrator builds the command; you never type it.

```sh
claude -p "/pstack:poteto-mode Implement the ticket in tickets/ready/MA-1.md. …" \
  --model sonnet --permission-mode acceptEdits \
  --allowedTools "Bash(node *)" "Bash(npm *)" "Bash(git *)" … \
  --settings '{"sandbox":{"enabled":true, …}}' \
  --max-budget-usd 25 \
  --add-dir ~/.claude/plugins/cache/cursor-plugins/pstack \
  --output-format json
```

| Piece | Why |
|---|---|
| `-p "…"` | Headless. `/pstack:poteto-mode` loads pstack and picks the playbook |
| `--model` | `sonnet` builds, `opus` judges. Which models the short names mean is set by the repository; a machine differs only with `ANTHROPIC_DEFAULT_SONNET_MODEL` or `ANTHROPIC_DEFAULT_OPUS_MODEL` in its settings. See [setup/SETUP.md](../setup/SETUP.md#which-models-the-builds-use) |
| `--permission-mode`, `--allowedTools` | Nobody is there to answer a prompt |
| `--settings` | The sandbox rules (only in sandbox mode) |
| `--max-budget-usd` | Stops a runaway run |
| `--add-dir` | Lets pstack read its own playbooks |
| `--output-format json` | The orchestrator reads result, cost and session id from it |

The builder keeps one session; a finding resumes it. The verifier is always a new process that knows nothing of the builder's reasoning, and if the repository changed while it ran, its verdict is void.

## 6. What uses tokens

| Uses your Claude Max quota | Uses none |
|---|---|
| Builder and its helpers, verifier, documentation writer, arena researchers and judge | Orchestrator, branch checks, gates, the project's check, GitHub Actions, intake, sensors, Discord posts |

On a subscription you are not billed per run; it comes out of the weekly limit. Each run's API-equivalent cost is in `~/.achentic/<app>/runs.jsonl` and on mission control. The brakes (tickets per day, attempts per ticket, tickets at once, spend per run) are [orchestrator settings](../orchestrator/README.md#settings). Keep `ANTHROPIC_API_KEY` unset, or a run bills the API instead.

## 7. Run it

One ticket by hand, or all of them unattended: [setup/SETUP.md](../setup/SETUP.md).

To try the gates and a browser check on the example, no tokens needed:

```sh
cd examples/tiny-notes-ts && npm ci && npm run gates && node tools/verify/drive.mjs all
```

## 8. What keeps it safe

| Guard | Stops |
|---|---|
| [Sandbox](../setup/agent-user/README.md) (`ACHENTIC_SANDBOX=1`) | Agent commands writing outside the repository, reading key folders, reaching the internet beyond npm and localhost |
| Protected files | A change to gate files, `.github/`, `.claude/`, `AGENTS.md`, `CLAUDE.md` or `package.json` scripts blocks the ticket at once |
| Verifier cannot edit | A verdict from a verifier that touched the repository is thrown away |
| Required checks | GitHub does not merge a ticket's pull request until they pass |
| Caps | Tickets per day, attempts per ticket, one run per project |

The sandbox does not cover the gates and the check, which the orchestrator runs itself on code the agent just wrote. The separate macOS user would; it is not set up.

A text from outside (an issue, an error message from a live app) can become part of a builder's task. The intake accepts only the owner's issues, and sensor tickets mark such text as data.

## 9. What catches bugs

| When | What |
|---|---|
| Before merge | Gates: types, lint, no comments, dead code, duplication, tests |
| Before merge | The project's check |
| Before merge | The verifier, trying what the author did not |
| On the pull request | The project's GitHub Actions, on a clean machine |
| Live | Uptime check, live check, error collection |

## 10. Why these choices

| Choice | Reason |
|---|---|
| pstack runs all code work | One engine, one method: [06-which-tool-when.md](06-which-tool-when.md) |
| Scripts enforce the standards | pstack advises, it does not enforce: [07-code-standards.md](07-code-standards.md) |
| The manager is a script | An AI manager spends tokens to decide what a loop can decide |
| Sonnet builds, Opus judges | Building is the volume. Judging gains from a different, stronger model |
| Outages alert, bugs become tickets | An agent editing code cannot fix a dead tunnel |
