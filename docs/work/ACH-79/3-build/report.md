# ACH-79 build report
## What changed and why
A judge of its own (`roles/judge.md`) answers every checklist line and six points on the old and new copy, code reads
all rows, and the docs writer follows a pass. This round fixes the three findings, each after a failing test: a moved
code file stops the writer, subfolder commands pass, and the whole filed section is compared and shown to the judge.
## Removed or simplified
Long verifier prompt, `CHECK` parser, seven review items, two "docs writer failed" stops, `beyondPages`' status parser.
## Checklist
1. `orchestrator/roles/judge.md`, `judgePrompt`: try-out skill, blast-radius, interrogate when hard or security.
2. `roles/builder.md` asks per line; `unanswered` in `lib/judge.mjs` and `inspect` send gaps back.
3. `readAnswer` in `lib/judge.mjs` reads every line and point row; any FAIL or missing row stops the merge.
4. `filedWords` compared with the base's ticket in `inspect`; the judge has no edit tool.
5. `withOldCopy` in `lib/judge.mjs`: old version beside new, throwaway data, removed afterwards.
6. `verdict` in `lib/pipeline.mjs`: BLOCKED or a died run is judged once more, then blocked with an alert.
7. One try count in `work`; `briefOf` writes the plain brief.
8. `security-effort: xhigh` in the judge's file, else medium.
9. `DOES NOT APPLY - <reason>` rows pass in `readAnswer`.
10. `isCode` in `lib/docs.mjs`: merged-in code is judged again, guide pages are not.
11. `settlePages` in `lib/pipeline.mjs` starts the writer only after a pass, with what the judge saw.
12. `beyondPages`, `brokenCommands`, `check-docs.mjs` (links), then `lookAgain` in the same judge session.
13. `document` in `lib/docs.mjs`: two wrong tries, then merged with the old pages and a note.
14. `document` skips the second look when no page changed, and a project without the standard has no writer.
15. `saveChecklist` writes `checklists/<id>.json`; `mission-control/lib/data.mjs` serves it.
16. The judge's file lists the attacks; a PASS without an `ATTACKS:` row does not merge.
## Beyond the checklist
Mission control's live role after the docs step, auto-merge off during a rejudge, role files are not guide pages.
## Proof and gate failures
Judge, docs and agents tests 41 of 41 (the 5 new failed first). Same lines as before on all 83 tickets in history.
Earlier: 338 of 339 (load-sensitive `waits.test.mjs` "a ticket filed while…"), 82 of 82 mission control, 41 flows.
After merging ACH-81 (its wait for the notes folder now sits before the judge): 39 of 39 notes, 22 of 22 judge tests.
## Could not verify
- No real writer ran, no app with screens was judged, and the ticket's two real judged tickets are still missing.
- The command check is lenient: a script in any folder the page names is accepted. The judge reads the pages after.
## For the owner
- After a merge, other open pull requests are often judged again. `Effort:` no longer reaches the judge.
- Not edited: `CLAUDE.md` gives the docs writer medium (it is low); `template/CLAUDE.md` puts it before the verifier.
- Older than this ticket: a moved `CLAUDE.md` or `.github/` file passes the protected-files check, which sees only
  the new name. Suggested fix, as its own ticket: use `changedFiles` in `inspect` (`lib/pipeline.mjs`).
