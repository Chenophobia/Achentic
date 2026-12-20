# The publish tests pass on a machine that has no git identity

## Goal
The check "Orchestrator pipeline tests" is green on GitHub again, so the pull request that carries ACH-6 to ACH-9 can merge. A test that leans on the machine's own git settings fails on the Mac mini too, not only on GitHub.

## Done-check (must be able to pass or fail)
1. `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 node --test orchestrator/test/publish.test.mjs` passes. Before the change five of its tests fail there with "Author identity unknown".
2. `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 node --test orchestrator/test/` passes as a whole.
3. Every git command that `orchestrator/test/publish.test.mjs` runs for a test is run with the machine's global and system git settings hidden, so the same mistake shows on any machine. Proof: take the identity away from one of the test's repositories again and the test fails on this machine without any variable set by hand.
4. Nothing outside `orchestrator/test/` changes. No product code changes.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of the commands of steps 1 and 2.
- For step 3: the failing output with the identity taken away, then the passing output with it back.
- In the report: anything that was only reasoned about.

## Known
- What failed on GitHub on 2026-12-20 for pull request 23, with all other checks green: five tests of `orchestrator/test/publish.test.mjs` ("a push that is not a fast-forward is refused, logged, and nothing is forced", "once the pull request is merged, the base catches up to the default branch and the published branch is deleted", "a ticket merged locally after the push rides along onto the new default branch commit, and only it carries into the next pull request", "while the pull request is still open, a change elsewhere on the default branch is merged into the base without a force push", "when bringing in the default branch would conflict, the merge is undone and the base is left as it was"). Each stopped at `git commit` with "Author identity unknown … fatal: empty ident name".
- The cause: `setup()` gives its repository a `user.name` and a `user.email`, but the helper `clone()` makes a second repository ("elsewhere") and the tests commit there without one. The Mac mini has a global git identity, so the gates were green here and for the verifier.
- The other test files give every repository they make its own identity (`git(repo, "config", "user.name", "t")`).
- Keep the change small. The pull request waits on it.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-18`. Do not push.
