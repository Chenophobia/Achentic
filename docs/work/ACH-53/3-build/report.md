# ACH-53 build report

## Changed
- Cause of the silence: waiting branches were compared with a clone base that was behind GitHub. Every look now fetches and levels it, and settles the decision log's pull request.
- `CHANGELOG.md` is joined section by section like the log. Branches are updated in a side checkout; gates are skipped when only record files arrived (`RECORDS`, `closing.mjs`).
- A stuck pull request is a `stuck` field: logged at begin and end, shown in `status`, on the wall and in the pop-up, then acted on after `ACHENTIC_PR_STUCK_MINUTES`.

## Removed or simplified
Switching the main checkout during updates, the second trip through `openPr`, duplicate ancestor tests and setup lines, a second `hasBranch`.

## Proof: tests by step (`ship.test.mjs`), and the result with the behaviour off
1 "two tickets built side by side both merge without their builder, and the decision log..." off: fail (squash conflicts)
2 "two tickets that each add a changelog line..." off: fail (squash conflicts); also the `parallel.test.mjs` changelog test
3 "a real conflict in a source file is still a builder's work..."
4, 5 "during a round, what reached GitHub is brought into the clone..." off (either half): fail, "never saw the look"
6 "...only record files is pushed without..." and "...also brought a source file..." off: each fails
7 "a conflict the run cannot clear is logged once when it begins and once when it ends..."
8 `mission-control/test/stuck.test.mjs`; 9 "...outlasts the limit blocks..." and "...goes back to the builder after the limit..."
10 "a pull request with no check at all after the limit..." off: fail; 11 "a single ticket ... no extra gates, push or log line"

Step 4, one stand-in run:
- 20:53:17.935 a commit the clone does not have is on GitHub (while ticket 002 builds)
- 20:53:18.745 ship: 001-thing: pull request #1 brought up to date with main and pushed; gates and check skipped, ...
- 20:53:20.988 ship: 001-thing: merged by octocat via pull request #1

Step 8, wall and pop-up as the test reads them: "Pull request #42 · Conflicts with main in CHANGELOG.md. The run cannot clear it and keeps trying · since 08:08 PM".
Pictures in `.verify-evidence/`: before `merging-*-card.png`, `-panel.png`; after `-card-stuck.png`, `-panel-stuck.png`.
`sh scripts/gates.sh` exits 0; the full check passed 53 of 53 flows.

## Failures on the way
- A merged ticket's file came back on another branch: updates ran before later merges were settled, and I had dropped the log sweep. Fixed both.
- A review agent found six faults (stale base before a first pull request, a decision landing mid-update, a crash leaving an unchecked merge, a fake ticket in mission control, lost wrapped changelog lines, a repeating log line). Each is fixed with a test that fails without the fix; so are two I found myself.
- Sent back for a conflict with master (ACH-49 taken out, ACH-54 sent back): master's text of `docs/05-unverified.md` and `ACH-54.md` kept, my section re-added. After the merge: 609 of 609 tests, gates exit 0, 53 of 53 flows.
- Sent back again when ACH-54 (logo, #77) reached master: only `docs/05-unverified.md` conflicted, both sections kept. After it: 619 of 619 tests, gates exit 0, 54 of 54 flows (`check-result-1.txt`); the stuck pictures show the new logo and the stuck text together. No code was edited by hand. The verdict's findings 1 to 3 are still open.

## Not verified
- Nothing on real GitHub: late `mergeable`, auto-merge surviving the run's push (it is not asked for again), an empty check list. A stale CONFLICTING after a push could log one extra begin and end.
- Linux, a real builder, a check needing files that only the main checkout has.
- With `ACHENTIC_PARALLEL=1` the waiting branch is cleared during a build, but the clone's base is levelled when the build ends.
- Levelling mid-build can, as local merges already can, make a builder look like it edited `package.json` scripts if GitHub changed them.
