# The test run no longer fails because the machine is busy

Short name: Steady tests
In one sentence: Finished work is no longer sent back because a test ran at an unlucky moment while the machine was busy.
Change: fixed

## Goal
A finished ticket is never blocked again because an older test of Achentic depends on exact timing. ACH-60 was stopped three times that way, though no test of its own change failed.

## Done-check (must be able to pass or fail)
1. The test of a failed check and a closed pull request on two merging tickets, while a third ticket is built, no longer depends on how fast the run gets going. The stand-in for GitHub changes only once the third build has started, and that build ends only after both pull requests are handled. It passes when the change comes at once and when it comes late.
2. The test of a requested check that outlasts the time limit, and the test of a ticket that merges while its slower sibling is still building, wait for the event they are about, not for a number of milliseconds.
3. Every other test under the four test folders that starts something after a fixed wait and then expects it to have happened in between is listed in the build report, and each is either changed the same way or named with the reason why it is safe.
4. The changed tests still fail when the behaviour they prove is switched off.
5. The whole test run passes ten times in a row while other work keeps every processor core of the machine busy.
6. The test run takes no more than a tenth longer than before.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- For each changed test: its output with the behaviour switched off, and its output with the unlucky timing forced, before and after the change.
- The ten results under load, with the time each took, and the time of one run before the change.

## Known
- This ticket is about the tests themselves, so changing them is its work. What the orchestrator does stays the same.
- With the unlucky timing forced, the first test failed 3 of 3 times on the code without ACH-60. Unchanged and on a quiet machine it passed 14 of 14 times.
- Two tickets building side by side are enough to make the machine that busy.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
