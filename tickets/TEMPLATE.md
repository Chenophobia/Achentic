# <short title>

## Goal
<one sentence: what a user can do after this, or what must never happen again>

## Done-check (must be able to pass or fail)
<observable behaviour of the orchestrator, a sensor, mission control or a setup script, as a test or a command with its output>

## Proof wanted
- `sh scripts/gates.sh` output, green.
- <output of the test that fails without the change>

## Known
<facts, links, earlier decisions. No file paths, no code, no theory of the cause.>

Depends on: <ids of tickets that must be merged first, or delete this line>

Version: <major, minor or fix>

Arena: <two to five lenses, for example "scalability, speed, sceptic", or a number, or "auto"; researchers propose and criticise designs and a judge decides before the build. It costs several times more, so delete this line for ordinary tickets>

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
