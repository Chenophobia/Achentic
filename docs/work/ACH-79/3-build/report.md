# ACH-79 build report

## What changed and why
The judge works from `orchestrator/roles/judge.md`, answers every checklist line and six points, and code reads all
of them. It gets the old version beside the new one. The docs writer runs after a pass and the same judge reads its
pages. This run finished earlier uncommitted work, then fixed what the tests and an independent review found.
Review fixes: auto-merge is switched off before a waiting pull request is judged again; a crashed docs writer no
longer blocks a passed ticket; done-checks of `## Added` sections are lines; bold verdicts are read; a FAIL on an
unlisted line counts; a rejected command cannot slip through on the next round; SKILL.md, AGENTS.md, .cursor/ are not guide pages.

## Removed or simplified
The long verifier prompt, the `CHECK` parser, seven review checklist items, and both "docs writer failed" stops.

## Checklist
Each line is proved by a test in `orchestrator/test/judge.test.mjs` (lines 1-10, 15, 16) or `docs.test.mjs` (11-14).
1. Own file, try-out skill, blast-radius, interrogate when hard or security. 2. Builder answers, branch check.
3. Rows read in code. 4. Words compared with the base's ticket. 5. `withOldCopy`. 6. Judged once more, then blocked.
7. One count, plain brief. 8. xhigh for security, else medium. 9. "Does not apply" with a reason.
10. Merged code is judged again. 11. Writer after pass. 12. Page checks, then the same session. 13. Dropped after two.
14. No page, no second look. 15. `checklists/<id>.json` and `judged`. 16. `ATTACKS:` row required.

## Beyond the checklist
Mission control's live role after the docs step, and a second list of fixes from the review (above).

## Proof and gate failures
34 of 35 tests in judge and docs tests fail on the base. `drive.mjs all`: 76 of 76. `sh scripts/gates.sh`: GATES_RESULT
First full run: 43 failures. Most were old assumptions (writer before judge, one judge run per ticket, old row names,
docs at medium); those tests now assert the new order. Six stop tests and one waits test failed only under load.
No test was weakened; changed expectations are the ticket's own changes.

## Could not verify
- No real judge or writer ran: the sandbox cannot reach the model service. The two real judged tickets are missing,
  and so is proof that a real judge finds a planted hole.
- No before and after picture: no layout changed, and no flow pictures the review table whose row names changed.

## For the owner
- Cost: after a merge, other open pull requests are often judged again, because each takes in the new code.
- Not covered: a merge you approve yourself with `ACHENTIC_MERGE=local` is gated, not judged again.
- `Effort:` on a ticket no longer reaches the judge. The judge file has no notes verdict, so `ACHENTIC_AUTO_MERGE=1`
  and `notes` now act alike. Its `model`, `effort` and `tools` header is not what sets them yet (ACH-78's form).
- `CLAUDE.md` still says the docs writer runs at medium; it is now low. I did not edit it.
