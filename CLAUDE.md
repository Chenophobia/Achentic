# Achentic

This repository is the tooling for an agentic development cycle: an orchestrator script that walks tickets through build, gates and a non-author verdict; sensors that watch live apps; a template for new app repositories. It is not an app itself.

Map: [README.md](README.md). How it works: [docs/00-crash-course.md](docs/00-crash-course.md).

## When asked to set up this machine

Follow [setup/SETUP.md](setup/SETUP.md) from the top. Start by running `sh setup/doctor.sh` and reading its output; it tells you what is missing. Do not skip ahead.

## When asked to start a new project

Run `sh setup/new-project.sh <name>`. It creates `~/work/<name>` from `template/`, installs both plugins for it, runs the gates and makes the first commit. Then help write the first ticket from `tickets/TEMPLATE.md`.

## When asked how things are going

Run `sh setup/status.sh` and summarise it. The same picture, with every ticket's full history, is the mission control page: `node mission-control/server.mjs`, then http://localhost:4400. Log locations are in the last section of `setup/SETUP.md`.

## Limits that hold in every session here

- Never type, generate or store a password, a login token or an API key. The person creates the Claude token, the GlitchTip token and every account, and pastes secrets into files themselves. Tell them which file.
- Never run `sudo`. Print the exact command and let the person run it.
- Never push, merge or deploy unless asked for that specific action.
- Check `claude auth status` shows the personal account before any headless run. A work login must not be used for this.
- Do not edit `template/scripts/`, `template/biome.json`, `template/tsconfig.json` or `template/knip.json` to make something pass. Those are the gates.

## When writing a ticket, for this repository or any project

Fewer, bigger tickets. The owner set this rule on 2026-12-21, after three days had produced 32 tickets here and 26 in one app, many of them work that belonged together.

- One ticket is one goal: something the owner would name as one thing, with everything it needs (the behaviour, the look, the tests, the docs). Do not cut a goal into tickets by file, by layer or by step.
- Connected work is one ticket: work on the same screen or the same part of the machinery for the same reason, or work that makes no sense without the other. A `Depends on:` between two tickets nobody has started is a sign they are one ticket.
- A follow-up joins the open ticket. A fix, a missing test or a small addition for a ticket that is not merged goes into that ticket. While it waits, add it to the ticket's text: `tickets/ready/<id>.md` on the base branch of the clone the tickets are built in, committed, with the working tree clean, or the inbox's own way of adding where [orchestrator/README.md](orchestrator/README.md) describes one. Once it has started, send it back with a note (`orchestrator.mjs retry <id> --keep --note`). It gets a ticket of its own only when the first one is merged.
- Small fixes share a ticket. Small unconnected fixes that wait at the same time go into one ticket named for what they are.
- Split only for a reason you can name, and name it in the ticket: it could not be built and checked in one go, or one half must be live before the other can be judged.
- Before filing, read what is waiting (`node orchestrator/orchestrator.mjs status --repo <project>`) and add to a waiting ticket when the work belongs there. Say the number of the ticket the work went into, not a new one.

## Working on this repository itself

- Plain Node 22, no dependencies, `.mjs`. No comments in code under `orchestrator/` and `sensors/`.
- Tests: `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`. They must pass before a commit.
- A change to the orchestrator or a sensor needs a test that fails without it.
- Record what was run and what happened in `docs/05-unverified.md`, with what it did not prove.

## When building one of this repository's own tickets

Achentic is also a project of its own orchestrator: tickets in `tickets/ready/ACH-<n>.md`, built in a second clone, never in the checkout the orchestrator runs from ([setup/SETUP.md](setup/SETUP.md), "Achentic as a project"). The cycle is the same as for any app.

- pstack is the engine: any task that touches code runs through `/pstack:poteto-mode`, which picks the playbook. mattpocock-skills only when a human types one by name.
- Done means `sh scripts/gates.sh` exits 0, the ticket's done-check passes, and the report says what was not verified. Never edit `scripts/gates.sh`, `.github/` or a test to get there; if a gate is wrong, stop and say so.
- The orchestrator names two files in its prompt, under `docs/work/<ticket>/`. Write them; the branch check sends the work back without them. `2-design/design.md` before changing code: what you found, the shapes you considered, the one you chose and why, files you expect to touch, risks. `3-build/report.md` when done: what changed and why, how you proved it, gate failures and how you resolved them, what you could not verify.
- Commit locally on the branch the orchestrator checked out. Do not push, and do not write under `.claude/`. Stop every process you start.
- Ticket format: [tickets/TEMPLATE.md](tickets/TEMPLATE.md).
