# Agent rules

## Engine

pstack is the engine. Any task that touches code runs through `/pstack:poteto-mode`, which picks the playbook (Feature, Bug fix, Refactoring).

mattpocock-skills are used only when a human types one of these by name:

- `/mattpocock-skills:grill-with-docs`, then `/mattpocock-skills:to-spec`, then `/mattpocock-skills:to-tickets` — turning an idea into tickets
- `/mattpocock-skills:triage` — labelling incoming issues
- `/mattpocock-skills:improve-codebase-architecture` — a report, never edits

Do not use mattpocock-skills for building, testing, reviewing, debugging, prototyping or research. Use the pstack playbook instead.

## The owner's standing rules

These hold for every session that works on this app.

- All work goes through tickets, so it shows in mission control. File the ticket first, then build.
- Tickets that do not need each other's result build side by side, when the machine's settings let more than one build at once.
- Every ticket ships through its own pull request, which merges itself once its checks pass.
- Judge routine steps yourself instead of asking. A step that follows from what the owner asked for and can be undone is done first and reported afterwards. Ask only before something that cannot be undone or goes beyond the request.
- A run nobody watches must not stop on a question. When a command is refused or a prompt appears, say so in one line and take the route that needs no approval, and keep the run going.
- Screens: clarity before decoration. Every screen works on a phone, a tablet and a computer, with a finger as well as a mouse. Show the owner a before and an after picture of a changed screen.
- Never play sound out loud on the machine. Mute test browsers, and inspect a sound file with a tool instead of playing it.

## Definition of done

1. The checks pass: Achentic runs them and all tests, so run only the tests and browser flows of what you changed. Never edit `scripts/gates.sh`, `scripts/no-comments.sh`, `biome.json`, `tsconfig.json`, `knip.json` or `.github/` to get there; if a gate is wrong, stop and say so.
2. The ticket's done-check passes on the running app, driven with the project's `verify-<app>` skill, with evidence saved.
3. The report says what was not verified.

## Code

Enforced by gates, listed here so the first attempt passes. The TypeScript rules are pstack's `typescript-best-practices`, turned into checks:

- As simple as it can be, and take something away before adding something.
- TypeScript strict. No `any`, no non-null `!`, no `as` except `as const`, no enums or other non-erasable syntax. Where a cast tempts you, narrow instead: a union with a literal tag and a `switch`, `in`, `instanceof`, or `satisfies`.
- Data from outside is `unknown` until it is parsed. Write `const raw: unknown = JSON.parse(text)` or `const raw: unknown = await res.json()` on one line, then narrow `raw` or parse it with the project's schema library, and derive the type from the schema.
- Every promise is awaited or marked `void`. No nested ternaries.
- No comments in TypeScript or JavaScript, with no exceptions: no links, no doc comments, no `biome-ignore`, no `@ts-expect-error`. If code needs one, rename or restructure.
- No unused files, exports or dependencies. No copy-pasted blocks.
- Imports use the `.ts` extension.

## Notes every ticket leaves

The orchestrator names two files in its prompt, under `docs/work/<ticket>/`. Write them; the branch check sends the work back without them.

- `2-design/design.md`, before changing code: what you found, the shapes you considered, the one you chose and why, files you expect to touch, risks.
- `3-build/report.md`, when done: what changed and why, how you proved it, gate failures and how you resolved them, what you could not verify.

## Documentation

`README.md`, `CHANGELOG.md` and the pages under `docs/` have one fixed shape, set in `scripts/docs-standard.json` and checked by `npm run docs`. A documentation writer, a separate agent, updates them after your gates pass and before the verifier reads the change. When you build a ticket, leave those pages alone and say in the build report what a reader now needs to know: a new command, a new setting, a changed behaviour. Never edit `scripts/check-docs.mjs` or `scripts/docs-standard.json`.

## How big a ticket is

Would the owner describe both pieces of work as the same result, in one sentence? If yes, they are one ticket, even across several screens — "the app works on iPhone and iPad" is one ticket, every screen included. If no, they are separate tickets that build side by side. Never group by what happens to be waiting, by which files are touched, or by who asked when. See Achentic's `orchestrator/README.md`, "How big a ticket is", for the rest of the rule, including how a follow-up joins a ticket that is still open.

A ticket waits for another one (`Depends on:`) only when it cannot be finished, with its own done-check passing, before the other one is merged. Say what it needs with one line `Needs from <id>: <what>` for each. When only a part is needed, put that part into the ticket that is built first, or let the later ticket bring it itself, so that the wait can go. Two tickets that change the same place are no reason to wait. Before filing, run `node orchestrator/orchestrator.mjs waits --repo <this checkout>` from Achentic's checkout; it checks every wait and changes nothing. A line `Not waiting for <id>: <reason>` in your ticket means that wait was checked and taken out: that ticket is built beside yours, so do not count on its result.

## Tickets

Goal, pass/fail done-check, proof wanted, known facts, real constraints. See `tickets/TEMPLATE.md`. The `Change:` line (`new`, `improved` or `fixed`) is the ticket writer's call, as defined in Achentic's `orchestrator/README.md`; it decides the heading the ticket stands under in the release notes. A merge makes no version: the owner asks for a release.

## Limits

Commit locally on the branch the ticket names. Do not push, deploy, delete data, or write under `.claude/`. Stop every process you start.
