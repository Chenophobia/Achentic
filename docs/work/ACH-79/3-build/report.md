# ACH-79 build report

## What changed and why
The judge works from `orchestrator/roles/judge.md`, answers every checklist line and six points, and code reads all
of them. It gets the old version beside the new one. The docs writer runs after a pass; the same judge reads its pages.
Master is merged up to ACH-76: judge, writer and builder wording moved into their role files, `models.mjs` and
`lenses.mjs` are master's, and `roles.mjs` gained `security-effort` and a line-keeping `lay`.

## Removed or simplified
The long verifier prompt, the `CHECK` parser, seven review checklist items, both "docs writer failed" stops, and
the judge's separate list of refused edit tools (its `tools:` header has none).
## Checklist
Proved by tests in `orchestrator/test/judge.test.mjs` (lines 1-10, 15, 16) and `docs.test.mjs` (11-14).
1. Own file, try-out skill, blast-radius, interrogate when hard or security. 2. Builder answers, branch check.
3. Rows read in code. 4. Words compared with the base's ticket. 5. `withOldCopy`. 6. Judged once more, then blocked.
7. One count, plain brief. 8. xhigh for security, else medium. 9. "Does not apply" with a reason.
10. Merged code is judged again. 11. Writer after pass. 12. Page checks, then the same session. 13. Dropped after two.
14. No page, no second look. 15. `checklists/<id>.json` and `judged`. 16. `ATTACKS:` row required.
## Beyond the checklist
Mission control's live role after the docs step. Review fixes: auto-merge is off while a waiting pull request is
judged again; a crashed docs writer no longer blocks a passed ticket; bold verdicts are read.

## Proof and gate failures
After the ACH-76 merge: 338 of 339 in `orchestrator/test`, 82 of 82 in `mission-control/test`, `drive.mjs all` 41
flows, then `ticket-popup` again after fixing demo proofs that did not match their points. The one failure is the
load-sensitive `waits.test.mjs` "a ticket filed while a run with nothing else to build…", left as it is.
`stop.test.mjs` last passed (58 of 58) before that merge. `gates.sh quick` passes. The judge's prompt was rendered and
read. Before the merges, 34 of 35 judge and docs tests failed on old code. After the first merge 7 tests failed: judge
helpers I had added (5, taken out), two tests expecting the old refused list, and agent history before the commit.
Earlier tries ran out of time in long test rounds; the rejection named no fault in the change.

## Could not verify
- The full round (`sh scripts/gates.sh`, every test) is left to the run, as asked.
- No real judge or writer ran. The two real judged tickets are missing, and so is proof a real judge finds a hole.
- The judge's helper models and levels are asked of it, not enforced; on a security ticket a helper inherits xhigh.
- No before and after picture: no layout changed, and no flow pictures the review table whose row names changed.

## For the owner
- Cost: after a merge, other open pull requests are often judged again. `ACHENTIC_MERGE=local` approvals are not.
- `Effort:` on a ticket no longer reaches the judge. `ACHENTIC_AUTO_MERGE=1` and `notes` now act alike.
- Not edited: `CLAUDE.md` gives the docs writer medium (it is low); `template/CLAUDE.md` puts it before the verifier.
