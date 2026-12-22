# A builder's try is never lost to a helper that was still working when the builder stopped

Depends on: ACH-38
Short name: No lost tries
In one sentence: A try is no longer thrown away when the builder hands the work to a helper and ends its turn before the helper has finished.

Version: fix

## Goal
A builder is one `claude -p` run. The run ends with the builder's last message, and everything it left going in the background ends with it. Builders keep forgetting this: they start a helper agent in the background, write "I'll wait for its completion notification", and stop. The helper is stopped, nothing is committed, and the orchestrator counts a failed try with the finding "There is no commit on the branch. Commit the work." On 2026-12-22 ACH-35 lost two tries in a row this way, 32 minutes and about five dollars, and was one try away from being blocked with its work nearly done. The logs on the owner's machine show the same ending in at least twelve tries since 2026-12-18 (list under Known). After this ticket a builder knows that its run ends with its message, the orchestrator does not let background work start where the CLI can prevent it, and a run that still ends without a commit is continued once before a try is counted.

## Done-check (must be able to pass or fail)
Tests go in `orchestrator/test/`, with the stand-in agents the other pipeline tests use.
1. The builder's instructions and the reviewer's, in `orchestrator/lib/agents.mjs`, say in plain words: the run ends with your last message; a helper, a monitor or a command left in the background is stopped then; run helpers in the foreground and wait for them inside this run; never end a turn to wait for a notification. A test reads the text both get.
2. Where the CLI can refuse background work in a `-p` run, the orchestrator uses it for builders and reviewers. Look in the CLI's own help and documentation for a setting, an environment value or a tool to refuse, and try it for real once outside the tests. The report names what was found, what is used and how it was tried. If the CLI has no such way, the report says so, and steps 1, 3 and 4 carry the ticket.
3. A builder's run that ends with no new commit on the branch is continued once, in the same session, and no try is counted for it. The message it gets says: your run ended without a commit; whatever you left in the background was stopped; do what is left yourself, in the foreground, and commit. Tested with a stand-in builder that commits nothing the first time and commits when continued: the ticket goes on to the gates as the same try, and its count of tries is the same as for a builder that committed at once.
4. When the continued run ends without a commit as well, the try is counted as today, and the finding the next try gets is the message of step 3, not only "Commit the work." Tested with a stand-in that never commits: three tries, then blocked, as today.
5. The same holds when the builder changed files and committed nothing.
6. The live log says what happened, in one line each: `attempt 1 · ended without a commit, continued once` and, for step 4, `attempt 1 · no commit after being continued, sent back`. Mission control shows these lines as it shows the others; nothing in the page changes.
7. The money the continued run costs is added to the ticket's cost and to the day's total like any other run. A usage limit met during the continued run pauses the ticket as it does in any other run.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests of steps 1, 3, 4 and 5, each failing without the change.
- In the report: what step 2 found, with the command that was tried and what happened.

## Known
- The finding comes from `orchestrator/lib/pipeline.mjs` ("There is no commit on the branch. Commit the work."), in the branch checks after the build.
- The builder is started in `orchestrator/lib/agents.mjs` with `-p`, a model, a permission mode and a list of allowed tools.
- Tries that ended this way, from the builders' own last messages in the logs under `~/.achentic/`: ACH-11 try 1, ACH-14 tries 1 and 2, ACH-26 tries 1 and 2, ACH-30 try 1, ACH-33 try 1, ACH-35 tries 1 and 2, and in another project LJA-7, LJA-23 and LJA-24, try 1 each. Typical last messages: "I'll wait for the background agent's completion notification rather than polling", "I'll stop here and wait for the Monitor notification", "I've resumed the subagent to finish the test suite, verify gates, and commit. It's running in the background".
- On ACH-35 the second try was told "There is no commit on the branch. Commit the work." and did the same thing again: it resumed the helper in the background and stopped. The finding must say why nothing was committed.
- This ticket waits for ACH-38. Both rewrite the builder's instructions and what the orchestrator does after a build, in the same places of `orchestrator/lib/agents.mjs` and `orchestrator/lib/pipeline.mjs`; built side by side, the second one loses a try to the conflict, as ACH-27 and ACH-35 each did on 2026-12-22. Build on what ACH-38 left and keep its text.
- You are a builder yourself: do this ticket's work in the foreground and commit before your last message.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-40`. Do not push.
