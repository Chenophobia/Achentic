# Achentic's own guide pages can move to the notes

## Brief
What happens today: every project can keep its notes in one folder, and a command moves them there. Achentic's own guide pages can not go, because its tests and some of its pages still need the folder `docs`.
Suggested fix: take out what ties them to that folder, and let the command refuse when it would throw rules away.
Would you notice? No. Agents find what they need faster and read less old text.

## Goal
`move-pages` can move Achentic's own guide pages, and no written rule gets lost on the way.

## Done-check (must be able to pass or fail)
1. With `docs/` taken away, except the decision log `docs/ADR.md`, all tests that read pages still pass: `guides.test.mjs`, `look.test.mjs` and `pages.test.mjs`. A test shows it on a copy of this repository. The checks they make on the README files stay as strict as today.
2. The README files of this repository and the setup guide link to no page under `docs/`. What a person needs to install, start and use Achentic stands in them, and what is only for agents does not.
3. `docs/05-unverified.md` gets no new entries: no instruction that a ticket may change asks for one. What a build did and did not prove already stands in its report and its pull request.
4. `move-pages` refuses when `CLAUDE.md` holds more than the line that points to `AGENTS.md`. It names the file, says that its rules belong in `AGENTS.md` first, and changes nothing. In every other case it works as today.

## Proof wanted
- `sh scripts/gates.sh quick` output, green, and for every line above a test that fails without the change.

## Known
- This ticket does not move the pages and does not delete them. The notes folder can not be written from a build, so the command runs on the owner's machine after the next release.
- The parts of `move-pages` are in `orchestrator/lib/move.mjs`: `oldPages`, `removeOld`, `prepare`. `removeOld` replaces `CLAUDE.md` with one line today.
- `CLAUDE.md` and `AGENTS.md` still name `docs/00-crash-course.md`, `docs/02-clean-code-rules.md` and `docs/05-unverified.md`. They are protected and change by a pull request of their own, after this ticket and before the move. Leave them, and let no test need those lines.
- The old entries of `docs/05-unverified.md`, most of `docs/` by size, stay readable in Git's history.

Depends on: none

Short name: Own pages can move

In one sentence: Achentic's own guide pages can move to your notes folder without losing a rule.

Change: improved

Effort: medium

## Tests while you build
Run `sh scripts/gates.sh quick`, the test files named above and `node --test orchestrator/test/private-names.test.mjs`. GitHub runs all tests once before the merge, so no agent runs them all here. A test that only ran out of time is run alone first.

## Constraints
- What works today keeps working. A project that is not touched behaves as before.
- This repository is public: no key, private detail or open hole in the code, a ticket, a log or a picture.
- Do not edit gate or CI configuration, `CLAUDE.md`, `AGENTS.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch the orchestrator checked out. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-104`. Do not push.
