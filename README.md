# Achentic

A personal agentic development cycle. You write a ticket, an agent builds it, scripts and a second agent check it, and it merges when it passes.

**pstack is the engine.** Matt Pocock's skills are for turning a vague idea into tickets. All code work is pstack. Scripts decide what can be decided without AI. The AI work runs on your own Claude Max subscription, on your own Mac.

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

## Start

On any Mac: clone this repository, open Claude Code in it and say **"set this machine up"**. `CLAUDE.md` points it at [setup/SETUP.md](setup/SETUP.md). Or by hand:

```sh
sh setup/doctor.sh              # what is missing on this Mac
sh setup/status.sh              # jobs, queue, runs, last log lines
node mission-control/server.mjs # the same and more in a browser: http://localhost:4400
```

Runs come out of your Claude plan's weekly limit. Keep `ANTHROPIC_API_KEY` unset, or runs are billed to the API.

For an idea too vague to write as one ticket, type these in Claude Code, in this order and in one session:

1. `/mattpocock-skills:grill-with-docs`, which asks you about the idea
2. `/mattpocock-skills:to-spec`, which writes down what you agreed
3. `/mattpocock-skills:to-tickets`, which cuts that into tickets

## Guides

| Guide | For |
|---|---|
| [setup/SETUP.md](setup/SETUP.md) | Setting up a Mac, running it unattended, where the logs are |
| [tickets/TEMPLATE.md](tickets/TEMPLATE.md) | What a ticket holds and how big it should be |
| [orchestrator/README.md](orchestrator/README.md) | Every command and setting, what blocks a ticket, the Discord alerts |
| [mission-control/README.md](mission-control/README.md) | The web page: what it shows, previews, reaching it safely |
| [sensors/README.md](sensors/README.md) | The live check, [uptime](sensors/uptime-kuma/README.md) and [error collection](sensors/glitchtip/README.md) |
| [intake/README.md](intake/README.md) | GitHub issues in |
| [setup/agent-user/README.md](setup/agent-user/README.md) | The sandbox, and the separate macOS user |

## The rest of the repository

| Path | What it is |
|---|---|
| [tickets/](tickets) | This repository's own tickets |
| [scripts/gates.sh](scripts/gates.sh) | This repository's gates: no comments, and every test, sorted into the topics GitHub shows |
| [CLAUDE.md](CLAUDE.md) | What Claude Code does in this repository, and what it leaves to you |

## How a project explains itself

A project has three pages beside its code:

- `README.md` is for you: what the app is, how to start it, and how to do the common things.
- `AGENTS.md` is what every agent reads first: only what is special about this app. Only you approve a change.
- `CLAUDE.md` is one line that points to `AGENTS.md`.

The rules that hold for every project stand in [orchestrator/rules.md](orchestrator/rules.md). The notes for the agents, one per feature, are in the folder named by `ACHENTIC_NOTES`.

To move an existing project to this shape, move its records first, then its pages. `move-pages` refuses while `CLAUDE.md` holds more than the line that points to `AGENTS.md`, so put its rules into `AGENTS.md` first. Each command shows what it would do, and changes nothing you use until you add `--yes`:

```sh
node orchestrator/orchestrator.mjs move-records --repo <path>
node orchestrator/orchestrator.mjs move-pages --repo <path>
```
