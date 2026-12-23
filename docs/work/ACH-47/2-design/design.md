# ACH-47 design

## Found
- Front page, crash course, phases page, setup guide and three READMEs still describe the first version: hand merging, a 30-minute schedule, ticket filing and Merge/Send back/Reject buttons in mission control.
- The code today: `setup/bin/run-tickets.sh` runs `run --all`, two side by side, sandboxed, auto-merge `notes`. The page's one decision is Try again. The server still accepts merge and reject. A ticket opens in a pop-up.
- `01`, `03` and `04` are the pre-build research: sketches, a rollout plan, a budget for an API key nothing uses.
- Unused code is small: `pstackFor`, 11 other exports with no importer, one dead colour (`--ok`), one dead parameter (`story(t, app)`).

## Shapes considered
- Patch the stale sentences in place. Smallest diff, but the three duplicate pages and two "proven/not yet" tables would drift again.
- Delete the three pages and rewrite the front page and crash course short, giving each subject one owner; patch the rest. **Chosen**: it takes away more than it adds.
- Link and setting test: a gate script step (gate files are off limits) or a test file the gates already pick up. **Chosen**: `orchestrator/test/guides.test.mjs`.
- "A setting code reads": any mention in code, or a read (`env.X`, `env["X"]`, `number("X")`, `$X` in a script, outside tests). **Chosen**: a read, so a name that is only assigned or only in a test fails.

## Subjects and their one page
Map and state: README. Loop and words: `00`. Phases and ticket ids: `08`. Running and scheduling: `setup/SETUP.md`. Settings: each component's README. Check: `09`. Record: `05`.

## Files
README, `docs/00,02,05,06,07,08,09`, `setup/SETUP.md`, `setup/agent-user/README.md`, component READMEs, `setup/new-project.sh` (printed text names a button that is gone), the `.mjs` files that export unused names, `index.html`, the new test.
Gone: `docs/01,03,04`, two decks, the PDF, `tools/decks/`, `research_notes/`, `reports/`, `orchestrator/install-launchd.sh`, `orchestrator/launchd/`.

## Risks
- A guide saying something new that is wrong: each claim is checked against code; commands only read are listed in the report.
- Dropping `export` breaks an importer knip missed: the tests and the browser check cover it.
- A private detail slipping into new text: the private-names test, plus a search of the diff.

## Removed or simplified
Three guide pages, two decks and their PDF, the deck scripts, the research files, the second scheduler, `pstackFor`, 11 `export` words, `--ok`, an unused parameter, the duplicate "proven / not yet" tables in the front page and crash course.
