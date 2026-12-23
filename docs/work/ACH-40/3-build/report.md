# ACH-40 report

## What changed and why
`agents.mjs`: `buildPrompt` and `verdictPrompt` share one line, in plain words, that a run ends
with its last message, that anything left in the background is stopped then, and that helpers run
in the foreground and are waited for inside the run — the mistake twelve logged tries made.
`build()` gained a `continuing` flag that sends a new exported `NO_COMMIT_MESSAGE` on the resumed
session instead of the generic retry prompt. `pipeline.mjs`: `attemptOnce` checks for a commit
right after the first build call. With none, it resumes the same session once, same try, with
`NO_COMMIT_MESSAGE`, logs `attempt N · ended without a commit, continued once`, and only runs
gates/check/verifier once a commit exists. If the resumed call still leaves none, it logs
`attempt N · no commit after being continued, sent back` and retries carrying `NO_COMMIT_MESSAGE`
as the next try's finding, not just "Commit the work."

Step 2: `claude --help`/`claude agents --help` list no flag or setting that refuses background
work; `--allowedTools`/`--disallowedTools` only gate whole tools, and the builder's own tool list
already omits the subagent tool, yet real incidents show that does not stop it being used, and
blocking it outright would break `/pstack:poteto-mode`, which builders follow and relies on
background helpers. A live `claude -p` call from this sandbox failed at `Not logged in` since it
denies reading `~/.claude/.credentials.json` by design, so no further live check was possible;
steps 1, 3 and 4 carry the ticket.

## Removed or simplified
Removed the dead "no commit" branch from `inspect()`: `attemptOnce` guarantees a commit before
`inspect()` runs, so the duplicate `rev-list` check was deleted, not kept beside it.

## How I proved it and gate failures
`agents.test.mjs` (new) asserts both prompts carry the rule. `orchestrator.test.mjs`: a builder
that writes nothing then commits once continued ends in `review` after one counted attempt; one
that changes files but never commits is handled the same; one that never commits even once
continued still blocks after 3 attempts as before, with `NO_COMMIT_MESSAGE` as the reason, not
the old line. All fail before the change. Full suite (`orchestrator`, `sensors`, `intake`,
`mission-control` `test/*.test.mjs`) — 425 pass. `sh scripts/gates.sh` — `gates: ok`.

## What I could not verify
No screen changed, so I did not request the project's check, which needs a browser the sandbox
blocks. Step 2's live test only reached the sandbox's own credential denial; I could not watch a
real session actually try and fail to background a helper from inside this sandbox. Playbook
followed: pstack's Bug fix playbook, from `/pstack:poteto-mode`.
