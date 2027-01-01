# ACH-84 design

## Found
- `sensors/lib/notes.mjs` and `notes-io.mjs` are the only safe way to the notes folder; finished records wait in an outbox and are saved at the merge.
- `docs.mjs` runs the writer before the judge; `claude()` in `agents.mjs` is the one place that starts an agent.
- `check-docs.mjs` is copied into each project, so old projects keep their own copy.
- The inbox turns every file into a ticket; there is no cancel command.

## Shapes considered
1. A new notes service beside the docs writer: two ways to write pages.
2. A per-project switch in settings: one more thing to set, can disagree with the repo.
3. The project's `docs-standard.json` is the switch, a `notes` section means the new shape. Chosen.

## Chosen
- New shape: the writer runs after the judge's yes, then the same judge looks at the pages; two tries, then merge without new text and leave a note.
- A draft is `<project>/drafts/<ticket>/{base,new}` in the notes folder, saved by the same write as the decision entry (three-way merge, both sides kept).
- The reading list and the shared rules are added in `claude()`, only for projects with AGENTS.md.
- `move-pages` prepares on a branch and a draft and prints all of it; `--yes` applies it.
- A new project reuses `move-records` to get its notes folder.

## Removed or simplified
- The template loses CHANGELOG.md, docs/ (index, architecture, how-to, reference) and the shared rules copied into CLAUDE.md.
- The old pages stay only as test fixtures for old-shape projects.

## Files
`orchestrator/lib/{pages(new),docs,agents,pipeline}.mjs`, `orchestrator/{orchestrator.mjs,rules.md}`, `roles/{docs-writer,judge}.md`,
`sensors/lib/notes-io.mjs`, `template/`, `setup/new-project.sh`, tests, `AGENTS.md`, READMEs, `docs/05-unverified.md`.

## Risks
- Old-shape projects must not change: every new behaviour sits behind AGENTS.md or the `notes` section.
- The sandbox cannot run a real agent, so model behaviour is not proven here.
