# ACH-87 design: security checks

## Found
- `lib/pipeline.mjs` lists a ticket's checks three times (attempt, after a pause, after base moved). A `retry` step already costs one of three tries.
- Branches leave the machine from `ship.mjs`, `publish.mjs`, `decisions.mjs`, `release.mjs`. A push carries history, so a key removed in a later commit still leaves.
- Gate output can quote a key and is stored (state, logs, `.verify-evidence`).
- Inbox entries are filed as committed tickets by themselves, so a hole must never be written there.

## Shapes considered
- Steps in each project's `gates.sh`: needs setup, and the project can change it. No.
- A git pre-push hook: per clone, skippable, no finding for the builder. No.
- Chosen: one step in the pipeline after the project's checks, plus one guard before every push.
- Unsafe code: line patterns (fire inside strings and comments), a parser package (no new package), or, chosen, a small masker for strings/comments with argument reading and input followed inside one file.
- "Brought by this ticket": changed lines, or, chosen, findings at HEAD minus findings at base (code and packages). Keys: added lines of every commit.
- Biome: the project's binary, `--only=security` and the GitHub reporter, which 1.8 and newer all answer (their config words and JSON differ), on copies with suppression comments disarmed and a marker line that proves each file was read.
- Input taken whole counts for commands, and for queries on a receiver named like a database. Old package holes are told apart by the file's old path, and by resolving a lockfile where the base had none.
- Masked text is long rows of spaces: no pattern may start inside a row. One list of "checked first" forms serves paths, queries and redirects; redirects add the origin, prefix and own-address forms. The documentation writer now commits after the judge, so keys are searched again then. A false alarm is answered by accepted forms, named in the builder's message and listed in the README from one table (`ACCEPTED`).

## Design
- `lib/keys.mjs` (patterns, `keyCheck`, `redact`), `lib/unsafe.mjs` (`codeCheck`), `lib/holes.mjs` (`packageCheck`), `lib/security.mjs` (gathers changed files, allow list, message, push guard, whole-project report).
- Each check: changed files in, findings `{ rule, path, line, what }` out. A check that cannot run throws; the step blocks.
- Allow list `scripts/security-allow.txt`, read from the base branch, protected like a gate: `<rule> <path>:<line> <reason>`.
- State writes (log, saved output, reason, finding) and evidence files go through `redact`.
- `orchestrator.mjs security --repo <path>` writes the private report and prints only counts.

- A folder below the root that names Biome but has nothing installed (`template/`, the TypeScript example) is read by our rules only and the output says so; blocking would stop Achentic's own tickets on those folders. The root still blocks.

## One list of key forms
`sensors/lib/keys.mjs` (the notes guard, from master) is the shared list plus only the looser shapes: shorter tokens, bare hex, tracker addresses. Loosening the shared list instead would block tickets on placeholders.

## Removed or simplified
- The three check lists become one.
- `command()` and `check()` in the pipeline become one way to run a project line and keep its output.
- Five notes patterns that the shared list covers are deleted; so are the Biome rule config, its JSON reading and an unused import.
## Files
`orchestrator/lib/{keys,unsafe,glued,input,source,redirect,holes,security}.mjs`, `check.mjs`, `shareable.mjs`, `pipeline.mjs`, `state.mjs`, `ship.mjs`, `publish.mjs`, `decisions.mjs`, `release.mjs`, `orchestrator.mjs`, `sensors/lib/keys.mjs`, `ticketlog.mjs`, `roles/builder.md`, `docs/08-phases.md`, `orchestrator/test/`, `orchestrator/README.md`, `docs/05-unverified.md`.

## Risks
- A wrong rule blocks a ticket until the owner allows it. Only JavaScript, TypeScript and npm. A small set of rules can not find everything, so the judge still looks at every change for security.
