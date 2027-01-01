# ACH-78 report: one file per agent

## Changed
- `orchestrator/roles/`: `builder.md`, `judge.md`, `docs-writer.md`, `researcher.md` and one `researcher-<lens>.md` each: settings in the header, instructions below. Read at every start.
- Builder at Sonnet medium (`xhigh` on `Hardness: hard`), docs writer now `low`, researchers now Opus medium with $8 and 15 minutes a round.
- `--tools`, `--allowedTools`, `--strict-mcp-config` come from the file. Helpers: `searcher` (Haiku) and `coder` (Sonnet) at `low`; the hook refuses others, larger models, forking skills and the arena.
- File tools are in `--tools` only, never pre-approved, so editing stays inside the checkout as before. A machine setting wins only when set, and the log says so. `GET /api/agents` lists the files with history.

## Removed or simplified
- Four tool lists, the prompt texts in code, `readLens`, `orchestrator/arena/lenses/` (moved), model and research-limit defaults in `orchestrator.mjs`.

## Proof, by done-check line (tests in `orchestrator/test/effort.test.mjs`)
1 "have one file with everything in it" · 2 "a change in one agent's file" · 3 "with the model, level, tools and limit" · 4 that test and "marked hard" · 5 "the builder's helpers" · 6 `docs.test.mjs` "replace the writer's personality" · 7 "mission control lists the agent files".
`node tools/verify/drive.mjs all` (asked for after the review fixes): 76 flows passed, exit 0.
Arguments before and after: `arguments.md`. The prompts of that run were compared sentence by sentence: only the builder's two helper sentences are new.

## Gate failures and how they were resolved
- My new builder line mentioned the arena, then "a larger model"; tests forbid both words there. Reworded.
- A project's unnamed lens got a new name and its own `model:` lost to the machine. Both restored.
- The routing call's limit had risen from $3 to $8. Restored.
- `billed-models` expected Sonnet researchers; updated, as the ticket moves them to Opus. Effort tests updated for `--effort` and the writer's `low`; the hook matcher test for `Read`.

- Independent review, then fixed: file tools and `Monitor` had become pre-approved on any path; `ACHENTIC_HELPERS` broke two tests inside a builder's own run; a full model name in `helpers:` refused every helper; a project file's unknown `effort:` stopped the run; two writer messages were still in code; a README line.
- Full gates under load (averages up to 160): 2 timing tests failed on one run, 1 other on the next; each file passed alone, and the last full run exited 0.

## Decided
- A project's own file sets voice or lens, model, effort and engine, never tools. Its `model:` still wins over the machine, as before.
- The sandbox and port notes, the router, arena judge and wait checker stay in code (no file in this ticket). The wait checker still uses `judge.md`'s model and level, as it used the verifier's before.
- `researcher.md`'s header applies to a project's own new lens and is what `status` shows; each built-in researcher has its own level in its own file.

## Needs the owner (protected)
- `CLAUDE.md` still says the documentation writer runs at medium and does not mention `Hardness: hard`.

## Not verified
- Nothing ran on the real Claude: tool names, `--agents` fields, helper effort and hook input names are from its help and documentation.
- In the sandbox, `Bash(...)` patterns do not limit commands, so the judge's "cannot change code" rests on its having no edit tool and on the existing void check.
- A helper could still be started by a `claude` command from a script; only the sandbox's network block stops that, and the sandbox is off unless set.
- The arena refusal covers the skill and its files read by `Read`, not `cat` or a search; agents started that way are still only `searcher` or `coder`.
- Git history does not follow six of the seven moved lenses (their headers outweigh the old text); it starts at 67f14ae for them.
