# ACH-79 build report
## What changed and why
A judge of its own (`roles/judge.md`) answers every checklist line and six points on the old and new copy, code reads
all rows, and the docs writer follows a pass. This round fixes what was left, each after a failing test: indented
command blocks are tried, a second judge gets its own old copy and empty data folders, and a bold `PAGES:` line is
read. Master is merged through ACH-82.
## Removed or simplified
Long verifier prompt, `CHECK` parser, seven review items, two "docs writer failed" stops, ACH-86's `writeDocs` step.
## Checklist
1. `orchestrator/roles/judge.md`, `judgePrompt`: try-out skill, blast-radius, interrogate when hard or security.
2. `roles/builder.md` asks per line; `unanswered` in `lib/judge.mjs` and `inspect` send gaps back.
3. `readAnswer` in `lib/judge.mjs` reads every line and point row; any FAIL or missing row stops the merge.
4. `filedWords` compared with the base's ticket in `inspect`; the judge has no edit tool.
5. `withOldCopy` in `lib/judge.mjs`, one for each judge: old beside new, throwaway data, removed with its processes.
6. `verdict` in `lib/pipeline.mjs`: BLOCKED or a died run is judged once more, then blocked with an alert.
7. `noes` in `work`, kept with the ticket across a pass; the third no stops it; judging again is no try.
8. `security-effort: xhigh` in the judge's file, else medium.
9. `DOES NOT APPLY - <reason>` rows pass in `readAnswer`.
10. `isCode` in `lib/docs.mjs`: merged code, also Markdown outside README, CHANGELOG and `docs/`, is judged again.
11. `settlePages` in `lib/pipeline.mjs` starts the writer only after a pass, with what the judge saw.
12. `beyondPages`, `brokenCommands`, `check-docs.mjs` (links), then `lookAgain` in the same judge session.
13. `document` in `lib/docs.mjs`: two wrong tries, then merged with the old pages and a note.
14. `document` skips the second look when no page changed, and a project without the standard has no writer.
15. `saveChecklist` writes `checklists/<id>.json`; `mission-control/lib/data.mjs` serves it.
16. The judge's file lists the attacks; a PASS without an `ATTACKS:` row does not merge.
## Beyond the checklist
Mission control's live role after the docs step, auto-merge off during a rejudge, a pause holds judge and writer.
## Proof and gate failures
The 3 newest tests failed first. Now: judge, docs, agents 48 of 48, effort and mission control 44, `gates.sh quick`.
Earlier: parallel 39, ship 51, notes, queue 16. Try 5's judge timed out on a full machine and named no fault.
The full round is GitHub's, as the ticket now says; the project check is left to the run.
## Could not verify
- No real judge or writer ran here, no app with screens was judged, and the two real judged tickets are missing.
- GitHub's CRLF is the verdict's knowledge, not fetched. The command check accepts a script from any named folder.
## For the owner
- Left as notes: a `## Checklist` written as a paragraph is unprotected; a FAIL in a table or list row is not read.
- A merge conflict or failing pull request check is no "no": it can still get the builder a further run.
- Not edited: `CLAUDE.md` gives the docs writer medium (it is low); `template/CLAUDE.md` puts it before the verifier.
- Older than this ticket: a moved `CLAUDE.md` passes the protected-files check. Suggested: `changedFiles` in `inspect`.
