# ACH-61 design: tests wait for events, not for milliseconds

## Found
- The timed tests share one shape: the fake build stands open for `waitMs` and something else must happen inside that window (a `setTimeout` in the test, a sibling ticket merging, a place being filled, a requested check, another researcher).
- When the machine is busy the orchestrator's own steps take longer and the sleep does not, so the window closes first.
- The fakes already have two event tools: `until` (hold the build until a file exists) and `requests` (write a check request and hold until its result exists).

## Shapes considered
1. Longer waits. Rejected: still a race, and the suite gets slower.
2. Retries or running files one at a time. Rejected: hides the race and costs far more than a tenth.
3. The build ends on the event the test is about. Chosen: no race, no added time, and a switched-off behaviour still fails because the event never comes (build time limit 20 s).

## Chosen
- `fake-claude.mjs`: `until` also takes `{ file, has }`, so a plan can say "end once the log says T-1 merged"; the hold moves after the step's writes, so a build can ask for a check and then wait for it to start; `meet` counts processes, not branches, so researchers on one branch can use it.
- Where the test must act from outside (change GitHub, drop an inbox file), it waits for the build to have started, then acts.
- The stand-in for GitHub replaces `prs.json` in one step: a poll that reads a half-written file backs off for five minutes.
- Short time limits that are not waits (`check.test`, `scratch.test`) are changed only if the load run shows they fail.
- The orchestrator is not touched.

## Removed or simplified
- `said()` in `parallel.test.mjs` goes: the orchestrator already writes the same lines to its log, which the fake build can also read.
- One `waitFor` shared by `ship` and `parallel` instead of a second copy.
- The two `setTimeout` pairs, the arena test's span arithmetic and the pointless 300 ms research waits go.
- One `savePrs` instead of two hand-written `prs.json` writes in `ship.test.mjs`.

## Files
`orchestrator/test/{fake-claude,ship.test,parallel.test,check-request.test,arena.test,wait-for}.mjs`, `docs/05-unverified.md`, the work notes.

## Risks
- A switched-off behaviour now fails after the build's 20 s limit, not at once.
- Forced timing has to be simulated (slow `git`, slow request pickup, late researcher); the load runs are the real-world check.
- Ten loaded runs take about an hour and load a machine other tickets share.
