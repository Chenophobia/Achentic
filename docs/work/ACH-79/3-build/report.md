# ACH-79 build report

## What changed and why
The judge works from `orchestrator/roles/judge.md`, answers every checklist line and six points, and code reads all
of them. It gets the old version beside the new one. The docs writer runs after a pass; the same judge reads its pages.
Master was merged twice (ACH-78, ACH-77): judge, writer and builder wording moved into their role files,
`models.mjs` and `lenses.mjs` are master's, and `roles.mjs` gained `security-effort` and a line-keeping `lay`.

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
After both merges, the covering test files, one file or small group at a time: 441 of 441. `drive.mjs all`: 41 flows
passed. The judge's prompt was rendered and read. Before the merges, 34 of 35 judge and docs tests failed on old code.
After the first merge 7 tests failed: judge helpers I had added (5, taken out again), my line 4 test expecting the old
refused list (as did one in `parallel.test.mjs`), and agent history before the merge was committed. Large rounds hit a
10 minute command limit and were split. The two load-sensitive tests named to me passed.

## Could not verify
- `sh scripts/gates.sh` and all tests were left to the orchestrator, as asked; only its comment search was run.
- No real judge or writer ran. The two real judged tickets are missing, and so is proof a real judge finds a hole.
- The judge's helper models and levels are asked of it, not enforced; on a security ticket a helper inherits xhigh.
- No before and after picture: no layout changed, and no flow pictures the review table whose row names changed.

## For the owner
- Cost: after a merge, other open pull requests are often judged again. `ACHENTIC_MERGE=local` approvals are not.
- `Effort:` on a ticket no longer reaches the judge. `ACHENTIC_AUTO_MERGE=1` and `notes` now act alike.
- Not edited: `CLAUDE.md` says the docs writer runs at medium (it is low); `template/CLAUDE.md` says it runs
  before the verifier (it now runs after).
