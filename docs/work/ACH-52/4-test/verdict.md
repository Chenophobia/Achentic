# Verdict on ACH-52

The goal is that a merged ticket leaves one decision log entry and a pull request, and nothing else. The change does that. I found nothing that has to go back to the builder, but the owner has one step to take.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 578 tests passing and none failing.
- **Project check:** I can't start Chrome here, so I read the orchestrator's run from 15:34, made after the last commit (15:23). All 53 flows passed. I also looked at four of its pictures of the merged-ticket screens.
- **Author's quick proof:** it gave the results the report claims: 430 items removed, then 0; 50 tickets brought over once; 0 alert cards differ.

My own runs, with a made-up builder and a made-up GitHub:

| Run | Result |
|---|---|
| `run --all` with local merges, three tickets and one old one | Main ended with the log, the code and only the blocked ticket's file. |
| The same by pull request, with a failed GitHub check, a second try and a conflict between two open tickets | Each ticket got one entry, with the second try's decision, and the branches were gone locally and on the stand-in for GitHub. |
| Tidy step with 24 look-alike branches, 6 stashes and 9 saved outputs | Only the merged tickets' things went. Outputs stayed at 6.9 days and went at 7.1. A removed stash came back from the restore list. |
| Combined pull request and review comments after local merges | Both found their tickets, and the links point at commits that still hold the work files. |
| Copy of `learn-japanese-anki` | Nothing moved until the log was allowed. Then 28 tickets came over once, and tracked files went from 1,113 to 874. A failing project check undid the change cleanly. |
| Mission control on a copy of this project | All 50 merged tickets had an entry, pull request link, models, cost and tries. Removing 330 saved outputs changed none of it. |

## What I found
None of these blocks the merge.

1. **The owner has to act for other projects.** `learn-japanese-anki`, and every project made from `template/`, keeps its old files until `docs/ADR.md` is on the `ignore` list in its `scripts/docs-standard.json`. That file is a gate, so the builder was right not to edit it. `status` and mission control both ask for the line.
2. **The merge day on GitHub can be wrong for a while.** A ticket prepared on the 23rd and merged on the 26th showed the 23rd on GitHub, below a ticket dated the 25th. The machine's copy was right at once. GitHub gets the correction with the next ticket's pull request, as the report says.
3. **`status` prints `merged on undefined —`** for a brought-over ticket that had no earlier record.
4. **One small repeat.** The expression that reads the verdict word is now in `orchestrator/lib/closing.mjs:27` as well as `publish.mjs` and `checklist.mjs`.

The design note and the build report match the code. The change adds no type assertions or other escape hatches.

## What I could not check
- Real GitHub, including auto-merge after the second push, and real Docker. Both are made up in the tests.
- A real reviewer writing `DECIDED:` lines.
- `sh setup/status.sh` itself, which needed an approval I did not have. I ran the `orchestrator.mjs status` command whose output it prints in full.
- The process list, which the sandbox blocks. I stopped both servers I started and waited for them to exit, and nothing listens on ports 7170 to 7179. The repository is unchanged.

CHECK done-check 1: PASS - The log holds 50 entries here in the right form and order, and my own merges added correct ones, though a merge on a later day shows its right day on GitHub only with the next pull request.
CHECK done-check 2: PASS - After my local and pull request runs the main branch held the entry and neither the work files nor the ticket file of each merged ticket.
CHECK done-check 3: PASS - The bring-over ran once and not again on this project and on a copy of the other one, which first needs the owner to allow the log in its documentation standard.
CHECK done-check 4: PASS - Merged tickets kept their preview path and version step in their record, and the version tests and the preview flow passed.
CHECK done-check 5: PASS - All 50 merged tickets were complete over HTTP with no phase story, and the merged flow passed at computer, iPad and phone size.
CHECK done-check 6: PASS - Checkouts, branches, stashes and the branch on the stand-in for GitHub went, and every branch and stash was in the restore list with its commit.
CHECK done-check 7: PASS - Outputs stayed at 6.9 days and went at 7.1 days, and removing 330 of them changed nothing shown for 50 tickets.
CHECK done-check 8: PASS - The first tidy on a copy of this project cleared 430 leftovers of earlier tickets and the next found none.
CHECK done-check 9: PASS - The test removed only idle preview folders and asked Docker only to prune build cache older than a day, with a made-up Docker.
CHECK done-check 10: PASS - With 24 look-alike branches and tickets in every unmerged state, only the merged tickets' things were removed.
CHECK done-check 11: PASS - The dry run listed items with sizes and removed nothing, and the status command that setup/status.sh prints showed the last tidy and what is held with its age.
CHECK done-check 12: PASS - The pictures show the free disk space in the bottom strip on computer and iPad and in the same status line on the phone's Overview, with no shortage present.
CHECK done-check 13: PASS - The orchestrator guide describes the tidy step and both settings in the two places asked, and docs/08-phases.md says where a finished ticket's story is.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ts-ignore or other escape hatch.
CHECK comments: PASS - A search of the added JavaScript lines found no comment.
CHECK subtract: PASS - The work folders and ticket files of 50 tickets went, and duplicate ticket readers, file helpers and the two ways of recording a merge note were merged into one each.
CHECK lean: PASS - The duplication and unused-code gates are green and I found no dead code, only one short verdict-word expression that now appears a third time.
CHECK notes: PASS - The design note and the build report match the code and my reruns, including the limits they admit.
CHECK docs: N/A - This repository has no scripts/docs-standard.json.

VERDICT: PASS+NOTES
