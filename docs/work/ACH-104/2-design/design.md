# ACH-104 design

## Found
- `look.test.mjs` reads `docs/08-phases.md`. `pages.test.mjs` uses only fixtures.
- `guides.test.mjs` would fail without `docs/`: README files and the protected `CLAUDE.md` link there. It cuts the log at its first dated entry.
- `movePages` checks notes and a clean tree; `removeOld` then overwrites `CLAUDE.md` whatever it holds.
- Only `README.md` and `mission-control/README.md` point a ticket's reader at the log. `CLAUDE.md` and `AGENTS.md` do too (protected).

## Shapes considered
- Dead links from `CLAUDE.md`: skip all of `CLAUDE.md` (hides real errors), or skip only its links into `docs/` (chosen, smallest hole).
- Refusal: inside `removeOld` (too late, the writer has run and been paid), or first thing in `movePages` (chosen; covers preview and `--yes`).
- Pages text: copy the guides into the READMEs (agent text again), or carry over only what a person needs (chosen): API key and weekly limit, how to declare a check, the Pocock commands.

## Chosen
- Refuse when root `CLAUDE.md` exists and its trimmed text is neither empty nor `@AGENTS.md`.
- A new test copies the repository without `docs/` (keeping `docs/ADR.md`) and runs the three test files there.
- Guide tests: no README or setup guide link into `docs/`; no changeable page names the old log.

## Removed or simplified
- `guides.test.mjs`: `pageLines` and `LOG_STARTS` go; the whole old log is left out instead.
- `look.test.mjs`: the `docs/08-phases.md` entry goes.
- README files: the guide rows and log pointers into `docs/` go.

## Files
`orchestrator/lib/move.mjs`, `orchestrator/test/{guides,pages,own-pages}.test.mjs`, `mission-control/test/look.test.mjs`, `README.md`, `orchestrator/README.md`, `mission-control/README.md`, `setup/SETUP.md`, `setup/agent-user/README.md`.

## Risks
- `pages.test.mjs` takes about 100 s and the copy test runs it a second time.
- `gates.sh` is protected, so the new test file falls in the `tickets` topic.
- An app with rules in `CLAUDE.md` is now refused until they are moved. That is wanted.
