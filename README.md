# Achentic

A personal agentic development cycle. You write a ticket, an agent builds it, scripts and a second agent check it, and it merges when it passes.

**pstack is the engine.** Matt Pocock's skills are for turning a vague idea into tickets, and a few named jobs besides ([which tool when](docs/06-which-tool-when.md)). Scripts decide what can be decided without AI. The AI work runs on your own Claude Max subscription, on your own Mac.

## The loop

1. **Ticket.** A file in the project's `tickets/ready/`: the goal, a done-check that can pass or fail, the proof wanted. A sensor, or a GitHub issue through the intake, can write one too.
2. **Build.** A script, not an AI, starts `claude -p "/pstack:poteto-mode …"` on a branch of its own.
3. **Check.** The gates and the project's own check run, then Achentic's security checks for keys, unsafe code and packages with known holes. A failure goes back to the builder.
4. **Verdict.** A second agent, which did not write the change, tries every line of the ticket's checklist on the running program and tries to break it. It passes or fails six points, and one fail sends the ticket back.
5. **Merge.** The orchestrator merges a passing ticket, either on the machine or as the ticket's own pull request that GitHub squash-merges when its checks pass. With automatic merging off, it waits for you.
6. **Watch.** Sensors watch the live app and write a ticket when it breaks.

[Mission control](mission-control/README.md) is one web page showing every project and every ticket. One watcher posts to Discord, and only when something is stuck, merged or live, down, or back up.

## State

On 2026-12-23:

- It runs unattended on the owner's machine, and has since 2026-12-18: two tickets side by side, sandboxed, each through its own pull request, waiting out the account's usage limit.
- It has built more than 40 of its own tickets and 23 of a real app with a database, sign-in and dependencies.
- The separate macOS user to run everything as was never set up. Its [guide and scripts](setup/agent-user/README.md) are here.
- Nothing here deploys an app. A project brings its own step for that.

What was run, when, and what it did not prove: [docs/05-unverified.md](docs/05-unverified.md).

## Start

On any Mac: clone this repository, open Claude Code in it and say **"set this machine up"**. `CLAUDE.md` points it at [setup/SETUP.md](setup/SETUP.md). Or by hand:

```sh
sh setup/doctor.sh              # what is missing on this Mac
sh setup/new-project.sh my-app  # new project from the template, gates green, first commit
sh setup/status.sh              # jobs, queue, runs, last log lines
node mission-control/server.mjs # the same and more in a browser: http://localhost:4400
```

## Guides

| Guide | For |
|---|---|
| [docs/00-crash-course.md](docs/00-crash-course.md) | How it works: the parts, what talks to what, what costs tokens. Read first |
| [setup/SETUP.md](setup/SETUP.md) | Setting up a Mac, running it unattended, where the logs are |
| [docs/08-phases.md](docs/08-phases.md) | The six phases of a ticket, what each saves, ticket ids |
| [docs/09-declaring-a-check.md](docs/09-declaring-a-check.md) | How a project declares the check that runs after its build |
| [tickets/TEMPLATE.md](tickets/TEMPLATE.md) | What a ticket holds and how big it should be |
| [orchestrator/README.md](orchestrator/README.md) | Every command and setting, what blocks a ticket, the Discord alerts |
| [mission-control/README.md](mission-control/README.md) | The web page: what it shows, previews, reaching it safely |
| [sensors/README.md](sensors/README.md) | The live check, [uptime](sensors/uptime-kuma/README.md) and [error collection](sensors/glitchtip/README.md) |
| [intake/README.md](intake/README.md) | GitHub issues in |
| [setup/agent-user/README.md](setup/agent-user/README.md) | The sandbox, and the separate macOS user |
| [docs/06-which-tool-when.md](docs/06-which-tool-when.md) | pstack or Pocock: the fixed rule |
| [docs/07-code-standards.md](docs/07-code-standards.md) | Every standard and the script that enforces it |
| [docs/02-clean-code-rules.md](docs/02-clean-code-rules.md) | How pstack keeps code clean |
| [docs/05-unverified.md](docs/05-unverified.md) | Open questions and the log of every run |

## The rest of the repository

| Path | What it is |
|---|---|
| [template/](template) | Starting point for a new app: TypeScript strict, gates, CI, agent rules |
| [examples/tiny-notes-ts/](examples/tiny-notes-ts) | A small app built on the template by one pstack run, with its verdict |
| [examples/tiny-notes/](examples/tiny-notes) | The plain JavaScript app the loop was first tested on |
| [tickets/](tickets) | This repository's own tickets |
| [scripts/gates.sh](scripts/gates.sh) | This repository's gates: no comments, every test |
| [CLAUDE.md](CLAUDE.md) | What Claude Code does in this repository, and what it leaves to you |

## How a project explains itself

A new project has three pages beside its code:

- `README.md` is for you: what the app is, how to start it, and how to do the common things.
- `AGENTS.md` is what every agent reads first: only what is special about this app. Only you approve a change.
- `CLAUDE.md` is one line that points to `AGENTS.md`.

The rules that hold for every project stand in [orchestrator/rules.md](orchestrator/rules.md). The notes for the agents, one per feature, are in the folder named by `ACHENTIC_NOTES`.

To move an existing project to this shape, move its records first, then its pages. Each command shows what it would do, and changes nothing you use until you add `--yes`:

```sh
node orchestrator/orchestrator.mjs move-records --repo <path>
node orchestrator/orchestrator.mjs move-pages --repo <path>
```
