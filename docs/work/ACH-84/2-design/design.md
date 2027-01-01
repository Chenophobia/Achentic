# ACH-84 design

## Found
- `sensors/lib/notes.mjs` and `notes-io.mjs` are the only safe way to the notes folder; finished records are saved at the merge.
- Since ACH-79, `master` runs the writer after the judge, and the same judge looks at the pages.

## Shapes considered
1. A second writer path with a Git ref for unaccepted pages. Built first; judges found faults in its exits.
2. `master`'s one path with a notes draft, and a clash check before the pull request. The check ran too early.
3. The same path, with the clash check where the note is saved. Chosen.

## Chosen
- The project's `docs-standard.json` is the switch: a `notes` section means the new shape.
- Every way out of the writer other than "accepted" puts the branch back on the judged commit.
- The writer works in `drafts/<ticket>.next`; only accepted writing becomes `drafts/<ticket>`.
- The save compares with the newest notes. On a clash, and for a ticket built with the folder away, the writer runs in a throwaway checkout.

## What happens to accepted notes
| Moment | Notes | Who goes on |
|---|---|---|
| Accepted, then merged | saved | nobody |
| Second verdict (other code came in) | kept | the merge |
| Pause, stop, crash, send-back with note | kept; writing not yet accepted is dropped | the writer or the builder |
| Ticket started over | dropped | the builder |
| Save finds a clash | written again, then saved | the writer, after the merge |
| The note changes again during that writing | record and draft stay queued | the next delivery |
| That writing fails twice | both texts saved | note for the owner |
| Usage limit or folder away while saving | stay queued | the next delivery |
| Breaking ticket, folder away | written when it is back | the writer |

## Removed or simplified
- The rewrite before the pull request, its settle branch, and the draft drop at a verdict.
- Template: CHANGELOG.md, docs/ and the rules copied into CLAUDE.md.

## Risks
- The judge does not look at a note written after the merge; only the page check does.
