# ACH-84 design

## Found
- `sensors/lib/notes.mjs` and `notes-io.mjs` are the only safe way to the notes folder; finished records are saved at the merge.
- Since ACH-79, `master` runs the writer after the judge, and the same judge looks at the pages.
- `check-docs.mjs` is copied into each project, so old projects keep their own copy.

## Shapes considered
1. A second writer path for the new shape, with a Git ref marking unaccepted pages. Built first; three judges found faults in its exits.
2. `master`'s one path, with a notes draft added. Chosen.

## Chosen
- The project's `docs-standard.json` is the switch: a `notes` section means the new shape.
- One rule: every way out of the writer other than "accepted" puts the branch back on the judged commit.
- The writer works in `drafts/<ticket>.next`; only accepted writing becomes `drafts/<ticket>`, which the merge saves.
- A new verdict drops the draft. A clash is written once more, by the same writer path.

## Every way out
| Way out | Kept | Taken back | Who goes on |
|---|---|---|---|
| Accepted | pages, draft | nothing | the merge |
| Rejected twice, writer fails twice, judge cannot look or changes the repository | code | this writing | merge; note (a clash keeps the earlier draft) |
| Usage limit (writer or look), notes folder away | code, verdict | this writing | the writer |
| Owner pause during writing | code, verdict | this writing | the writer, after Resume |
| Owner pause after writing | pages, draft | nothing | the merge; a later clash keeps both texts |
| Stop or crash | code, verdict | this writing | the writer |
| `retry --keep --note` | code | nothing left to take | the builder |
There is no block exit left in the writer.

## Removed or simplified
- My second writer, second judge call, judge prompt variant, the marker refs and the draft rebase and restore.
- Template: CHANGELOG.md, docs/ and the rules copied into CLAUDE.md.

## Risks
- Old-shape projects change in one way: unaccepted pages leave the branch at a pause, not at the resume.
