# Report: ACH-22

## What changed

Mission control now recognizes the `"merging"` ticket status ACH-21 added to the orchestrator:

- `mission-control/lib/data.mjs`: `statusOf()` reports `"merging"` instead of falling through to `"done"`;
  `phaseOf()` puts it in Deploy (phase 4); `tickets()` carries `entry.pr`; `ticket()` adds `prMerge` (is this
  project's merging done through pull requests).
- `mission-control/public/index.html`: `WORDS`/`ORDER`/`kind()` learn `"merging"`; the Deploy chamber's
  membership filter includes it; a merging card shows the "In pull request" badge and a "Pull request #<n> ·
  waiting for GitHub's checks" line linking to the PR; the ticket panel shows the same line, disables Merge and
  Send back with a "GitHub merges it when its checks pass" tooltip, and leaves Reject enabled; the phase-story
  Deploy section and the one preview-panel sentence about merging now say a pull request is involved, for a
  project configured that way, instead of claiming merging always happens locally with nothing pushed; All
  Tickets shows "In pull request #<n>".
- `mission-control/server.mjs`: `decide()`'s 409 gate now lets `reject` through for a `"merging"` ticket (the
  orchestrator already knew how to close its pull request; the server just refused to ask it to).
- `orchestrator/lib/ship.mjs`: when GitHub reports a failed check, the reason recorded on the ticket now names
  the check (e.g. "Pull request #12's checks failed: lint") instead of the generic "Sent back to the builder on
  the same branch" placeholder, so mission control's existing `reason` display already shows it with no new
  field to thread through.

## Removed or simplified

`ticket()` in `data.mjs` read `orchestrator.json` from disk twice per call; it now reads it once into a local and
derives `base`, `publish` and `prMerge` from that. No other deletion was available: the gap was a missing case,
not dead code.

## How I proved it

- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`
  — 291 pass, including new tests: `ship.test.mjs` on `syncMerging()`'s reason text; `data.test.mjs` and
  `review.test.mjs` on `statusOf`/`phaseOf`/`pr`/`prMerge` plumbing and the `decide()` gate (merge/retry still
  409, reject now 202); `run-status.test.mjs` on the card, the chamber, `needs()`/`needsCountFor()`, the panel's
  verdict box and button disabling, the phase story's two sentences, and the All Tickets row.
- `sh scripts/gates.sh` — exit 0 ("gates: ok"), no comments gate and the full test run both pass.

## Gate failures and how I resolved them

None. The only snag during writing was my own test calling `sandbox.kind(...)` directly — `kind` is a `const`
arrow function, and `vm`'s sandbox only exposes top-level `function` declarations as globals (confirmed by every
working example in the existing tests using `function`, not `const`). Rewrote that assertion to check the
rendered card's class instead of calling `kind` directly.

## Not verified

The three widths (1440/1100/390px) and the actual click-through of Merge/Send back/Reject and the pull request
link opening in a new tab are not verified here: headless Chrome cannot start in this sandbox. The orchestrator's
own check, run after this build outside the sandbox, covers steps 1-4 and 6 of the done-check at those widths per
its instructions; its output lands in `.verify-evidence/orchestrator-check.txt`. Steps 5, 7 and 8 (the failed-check
reason, the top bar/tab counts, and no overlap at the three widths) are covered here by unit tests and the
`statusOf`/`phaseOf`/chamber-membership fix, but not by an actual rendered screenshot.
