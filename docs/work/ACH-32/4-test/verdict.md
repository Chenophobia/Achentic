All verified. The `json` helper exists and the new call sites are sound. I started no servers and no background processes; nothing is left running.

## What I ran

- `sh scripts/gates.sh` → `gates: ok`, 336 tests pass, exit 0.
- Project check: I cannot start headless Chrome in the sandbox, so I read the orchestrator's run in `.verify-evidence/orchestrator-check.txt` → `drive: 42 flow(s) passed`, exit 0.
- `node --test …` full suite (via gates) → 336 pass, including the 7 new tests for `addTo`/`joinReason`, the join/`Follows:` drain paths, `status`, and mission control's `additions`.
- Live `orchestrator.mjs status` on a made-up project (one `Add to: 001-thing` file + one new idea): printed `001-thing: addition: Follow-up` and `THI-2: idea — Second idea` — the addition took no number and the idea kept the number it would have had regardless.
- `template/scripts/check-docs.mjs` against the template → `docs: ok (6 pages)`.
- Node comparison of the six-point text across `tickets/TEMPLATE.md`, `template/tickets/TEMPLATE.md`, `orchestrator/README.md` → byte-identical.

## What I found

- **Done-checks hold.** Part 1: the "How big a ticket is" section is in all five places, byte-identical in the three full-copy locations, and `intake/README.md` + `template/CLAUDE.md` state points a and b then link to `orchestrator/README.md`. Both templates gained `Add to:`, `Short name:`, `In one sentence:`. Part 2: `status`/mission-control classify the joining file as an addition that consumes no number (confirmed live for `status`; mission-control's `additions` field confirmed by its passing test); the join-commit and the `Follows:` fallback are exercised by real `runOnce → drainInbox → addToTicket` runs in the orchestrator tests (real git commits in a temp repo).
- **Template gate safe.** `CLAUDE.md` and `tickets/` are in the template's `docs-standard.json` `ignore` list, so editing `template/CLAUDE.md` and `template/tickets/TEMPLATE.md` cannot break its docs gate. Verified by running it.
- **Typing/comments clean.** `.mjs` only; the diff adds no `any`, `!`, `as`, or ts-ignore, and `git diff | grep '^+ *//'` is empty.
- **Subtract.** The "every inbox file becomes a ticket" assumption was replaced in place in `inboxIdeas`, `drainInbox` and `data.mjs`'s `inbox()`; `inboxFiles` became `inboxEntries`; no legacy path was left beside the new one. The genuinely tricky logic (`joinReason`, `addTo`) is shared via `sensors/lib/tickets.mjs`, so the orchestrator and mission control cannot drift.
- **Notes accurate.** Design note and build report match the code, including the "merged before ready-to-join" precedence (checked first in `joinReason`) and the removed-or-simplified claims. The report's demo reproduces.

## What I could not check

- I did not drive a full agent-backed orchestrator run of the join/`Follows:` drain (build agents can't run in the sandbox); I relied on the new tests exercising the real `drainInbox`/`addToTicket` production path plus my live `status` confirmation that no number is consumed.
- Mission control and the orchestrator UIs were not driven in a browser (sandbox), matching the ticket's Known note that showing `additions` on the page is a different ticket.

## Minor (non-blocking)

- `inboxEntries` and the small `classified` wrapper are mirrored in both `orchestrator/lib/pipeline.mjs` and `mission-control/lib/data.mjs` (slightly divergent signatures). This is a thin near-duplicate, but it continues the repository's existing orchestrator/mission-control mirror and the hard logic is shared; jscpd passed. Worth collapsing only if a shared classifier is wanted later.
- In `data.mjs`, `tickets()` now reads the inbox from disk twice per call (`inbox` + `additionsByTarget`). Harmless, slightly wasteful.

CHECK done-check 1: PASS - the six-point section stands in all five files, byte-identical across the three full copies, with a and b plus a pointer in the two that abbreviate.
CHECK done-check 2: PASS - both templates gained the three lines and the template's own `check-docs.mjs` reports `docs: ok` because CLAUDE.md and tickets/ are ignored.
CHECK done-check 3: PASS - the real `drainInbox`/`addToTicket` run in the orchestrator test commits the addition before `## Constraints`, removes the inbox file, logs `added to`, and preserves the next number, and my live `status` confirmed no number was consumed.
CHECK done-check 4: PASS - the ineligible-target test shows the file becoming its own ticket with `Add to:` rewritten to `Follows:` and the log stating why.
CHECK done-check 5: PASS - live `status` printed `001-thing: addition: Follow-up` with the idea keeping `THI-2`, and mission control's passing test shows the `additions` field and the idea-list exclusion.
CHECK typing: PASS - the change is `.mjs` only and adds no `any`, non-null assertion, `as`, or ts-ignore/ts-expect-error.
CHECK comments: PASS - the JS diff adds no comments.
CHECK subtract: PASS - the blanket "every inbox file becomes a ticket" assumption was replaced in place (inboxFiles→inboxEntries, per-file classification) with no legacy path kept beside it.
CHECK lean: PASS - the hard logic is shared via `joinReason`/`addTo`; only a thin `classified`/`inboxEntries` wrapper is mirrored, which jscpd did not flag and which follows the existing module mirror.
CHECK notes: PASS - the design note and build report describe what the code does, including the merged-before-join precedence and the removed-or-simplified claims.
CHECK docs: N/A - this repository has no `scripts/docs-standard.json` at its root and no documentation-writer note was left.

VERDICT: PASS+NOTES
