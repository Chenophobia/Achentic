# ACH-16 design

## Found
The post-build check is hardcoded to `node tools/verify/drive.mjs all` in three places: `pipeline.mjs`'s `verify()` (runs it, writes `.verify-evidence/orchestrator-drive.txt`, saves `4-test/browser.txt`), `decisions.mjs`'s `checksAfterMerge` (reruns it on merge), and the builder/verifier prompts in `agents.mjs`. `checklist.json`/`checklist.mjs` carry a `browser` row that parses `[flow] PASS/FAIL` lines. Mission control's `crew.mjs` and `data.mjs` key off the same literal strings ("browser drive passed", `4-test/browser.txt`) to show phase/crew state. `config.gates`/`config.publish` show the existing pattern for a setting that is read from env, falls back to a remembered value in `orchestrator.json`, and can be turned off.

## Shapes considered
1. Keep `verify`/`browser` names, just change what command runs. Rejected: the ticket explicitly asks every surface ("Browser" labels, file names, log wording) to speak of "the check", not assume a browser.
2. A `checks.json` list of commands. Rejected: ticket asks for one command, found by one fixed priority order, same shape as `gates`.
3. One resolver `checkLine(config)` — explicit setting (env `ACHENTIC_CHECK` or orchestrator.json's remembered `check`, `"off"` disables) else `scripts/check.sh` else `tools/verify/drive.mjs` else none — called at the point of use (build-time `check()` in `pipeline.mjs`, merge-time in `decisions.mjs`), mirroring `gates`/`publish`. Chosen: smallest change, same persistence story as the two existing settings, and the fallback order is naturally expressed as early returns.

## Files touched
`orchestrator/orchestrator.mjs` (config, remembered json), `orchestrator/lib/pipeline.mjs` (`verify`→`check`, conditional step), `orchestrator/lib/decisions.mjs` (shared resolver), `orchestrator/lib/agents.mjs` (prompts), `orchestrator/lib/checklist.mjs` + `review/checklist.json` (row rename), `orchestrator/lib/review.mjs` (read `check.txt`, fall back to `browser.txt`), `mission-control/lib/{crew,data}.mjs`, `mission-control/public/index.html`, `setup/agent-user/README.md`, `mission-control/README.md`, `orchestrator/README.md`, `docs/00-crash-course.md`, `docs/08-phases.md`, new `docs/09-declaring-a-check.md`, matching test files.

## Removed or simplified
`decisions.mjs`'s `checksAfterMerge` had its own ad hoc `existsSync(.../tools/verify/drive.mjs)` branch; it now calls the same `checkLine` the build path uses, so the two "what runs after a change" lists cannot drift apart — one fewer hardcoded path, not two.

## Risks
Old tickets already carry `4-test/browser.txt`/no `4-test/check.txt`; every reader (`review.mjs`, `data.mjs`) must fall back to the old name so history keeps rendering. A project with no check must log nothing new (today's code always logs a line, even skipping); changing that changes `orchestrator.test.mjs`'s ordered-log assertion for every project that lacks `tools/verify/drive.mjs`, including Achentic's own tests that don't create one — need a real fake check command in new/changed fixtures.
