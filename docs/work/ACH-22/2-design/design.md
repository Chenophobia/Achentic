# Design: ACH-22

## Found

ACH-21 already gives the orchestrator a `"merging"` ticket status plus `entry.pr.{number,url}` while a ticket's own
pull request is open (`orchestrator/lib/ship.mjs`). Mission control never learned about it:
`mission-control/lib/data.mjs`'s `statusOf()` falls through `"merging"` to `"done"`, and `phaseOf()` has no case for
it either, so a merging ticket vanishes into the Done column. The front end (`public/index.html`) has no `"merging"`
entry in `WORDS`/`ORDER`/`kind()`, and `renderChambers()`'s chamber membership list omits it, so it never draws a
card at all. The decision gate in `mission-control/server.mjs`'s `decide()` only allows an action when status is
`"review"` or `"blocked"`, so even though `orchestrator/lib/decisions.mjs`'s `reject()` already knows how to close a
merging ticket's pull request, the server would 409 before ever calling it. Separately, when GitHub reports a failed
check, `ship.mjs`'s `sentBack()` always records the generic reason "Sent back to the builder on the same branch" and
buries the actual check name in `entry.finding`, which mission control never reads.

## Shapes considered

1. Thread `entry.finding` through `data.mjs` and the panel as a second "detail" field, read only for this one case.
2. Fix `ship.mjs` so the reason it records for a failed check already names the check, and let mission control keep
   reading `entry.reason` as it always has.

Chose (2): `entry.reason` is already the one field every status (blocked, paused, rejected) uses for "why", and
`finding` is purely internal builder feedback. Making the orchestrator record a true reason is a smaller, more
honest fix than adding a second display-only field mission control would have to know to prefer.

For the chamber card's PR line and link: `metaOf()`'s live `.tm` span is updated by setting `textContent` each tick
(cheap, no HTML). A PR number and link do not change tick to tick, so a merging card bypasses `metaOf()`/the `after`
callback and renders its line as part of the static card HTML instead, exactly like the "Needs you"/"Blocked" tag
already does for its header badge.

## Files touched

- `orchestrator/lib/ship.mjs` — `sentBack()` takes an explicit reason; the failed-check call site in `reconcile()`
  passes one naming the check(s).
- `orchestrator/test/ship.test.mjs` — new test on `syncMerging()` for that reason text.
- `mission-control/lib/data.mjs` — `statusOf`/`phaseOf` learn `"merging"`; `tickets()` carries `entry.pr`; `ticket()`
  reads `orchestrator.json` once and adds `prMerge`.
- `mission-control/public/index.html` — `WORDS`, `ORDER`, `kind()`, chamber membership, `cardItem()` (PR line + tag),
  `renderDetail()` (`#dverd` line, `#dacts` button disabling, the preview-block sentence), `story()`'s Deploy
  sentence, `renderBooks()`'s status cell.
- `mission-control/server.mjs` — `decide()` allows `reject` on a `"merging"` ticket.
- Tests: `mission-control/test/mission-control.test.mjs` or `review.test.mjs` (status/phase/pr plumbing, decide gate),
  `mission-control/test/run-status.test.mjs`-style front-end tests for `kind`, chamber membership, button state.

## Risks

- The chamber card's PR line is static HTML rather than `textContent`; `t.pr.url`/`number` are escaped before
  insertion, so this carries no injection risk, but it is a second code path to keep in sync with the panel's.
- Changing `sentBack()`'s reason text only affects the one call site that names a failing check; the other two
  `sentBack()` call sites (conflicts while a pull request waited) keep the existing generic reason, since the ticket
  does not ask for those to change and no test covers different wording there.

## Removed or simplified

`ticket()` in `data.mjs` read `orchestrator.json` from disk twice (once for `base`, once for `publish`) on every
call; reading it once into a local and deriving `base`, `publish`, and the new `prMerge` from it removes the
duplicate read. No other deletion was possible here: the gap this ticket fixes is a missing case, not dead code.
