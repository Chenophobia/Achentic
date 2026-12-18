# <short title>

## Goal
<one sentence: what a user can do after this, or what must never happen again>

## Done-check (must be able to pass or fail)
<observable behaviour on the running app>

## Proof wanted
- `npm run gates` output, green.
- <screenshot of X / output of Y from the verify skill>

## Known
<facts, links, earlier decisions. No file paths, no code, no theory of the cause.>

Depends on: <ids of tickets that must be merged first, or delete this line>

Crew: <2 to 5 helpers who each propose a competing design before the build; costs 3 to 5 times as much, so delete this line for ordinary tickets>

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
