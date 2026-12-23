# The helper agents are gone, and the list of recently finished tickets stays

Short name: Helpers removed
In one sentence: The eleven helper agents that would have cost API credit are gone, because Achentic or a question in chat already does what they did; the list of recently finished tickets still answers for a widget.
Version: fix

## Goal
Achentic no longer holds the eleven helper agents with a personality that ACH-49 brought, nor anything that exists only for them, while the list of recently finished tickets that came with them keeps working as it does today. The owner decided this on 2026-12-23, before any helper had ever answered: "A lot of these are already existent in our agentic workflow. So why would we do it twice? Using tokens?"

## Done-check (must be able to pass or fail)
1. The personalities, their shared briefing and environments, the command that lists, asks and syncs them, their guide, their settings and their tests are gone. A search of the tracked files for `helpers.env`, `ACHENTIC_HELPERS_DAILY_USD`, `ACHENTIC_ANT_BIN`, `api/helpers`, `helpers.mjs` and `helpers/README` finds nothing outside the records of the past: `docs/ADR.md`, `docs/05-unverified.md` and the work files of tickets.
2. `GET /api/recent` in mission control answers exactly as before: the ten tickets finished last over all projects, newest first, with `project`, `id`, `title`, `sentence`, `at`, and `version` and `url` when there are any, under the same access word as the other addresses. Every test ACH-49 wrote for it is kept and passes, in a test file that no longer needs anything of the helpers. `mission-control/README.md` describes the address and its fields itself.
3. `GET /api/helpers`, `GET /api/helpers/teacher` and `POST /api/helpers/teacher/ask` answer 404, and no process is started.
4. The alerts watcher starts no other program after a merge, a block or a newly filed ticket. The Discord cards are unchanged: the existing alert tests pass. A saved watcher state that still holds the marks the helpers needed is read without an error, sends no old card again, and no longer holds those marks after the next look. A test covers this.
5. `sh setup/doctor.sh` no longer mentions `ant` or a key file, and `setup/SETUP.md` no longer has steps, a key or a file for the helpers.
6. What ACH-49 improved for everything else stays, with its tests: a project's lock that two processes can never both hold, the text of a ticket that has left the main branch, and the link to a ticket's pull request. What only the helpers used goes, also inside shared files: options, exports, results and rules that nothing else reads.
7. Everything else that is called a helper stays as it is: the agents a builder starts itself, how mission control shows and counts them, and the helpers in tests and examples.
8. `docs/05-unverified.md` says in one short entry that the helpers were removed, that no real request was ever made with them, and why. Their entry in the decision log stays as history.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of the search in step 1.
- The output of the tests for steps 2, 3 and 4.
- The change's line counts, added and removed: far more is removed than added.

## Known
- The list of recently finished tickets does not depend on the helpers. The helpers read it, not the other way round. It was tried on a copy of the main branch with the helpers taken out: the list answered and the helpers' address gave 404.
- This is not a plain revert of ACH-49: that change also carried the improvements in step 6, and later work stands on top of it.
- The key file was never created and no helper has ever run, so there are no answers to keep.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-55`. Do not push.

## Rejected (2026-12-23 21:03)
Withdrawn before it was built: the owner chose to undo the helper agents by reverting their merge (a direct pull request) instead of a removal ticket.
