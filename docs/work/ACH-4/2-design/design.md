# ACH-4 design
## What I found
`checkNeedsNotice` (`mission-control/public/index.html`) keeps a `seenNeeds`
Set, seeded once on the first call ever, plus a one-shot `watchSeeded` flag
for when monitoring data first appears. Bug: `renderAll()` runs once,
synchronously, before `refresh()` is ever called, with `S.tickets`/`S.watch`
still empty. That call is the "first call ever" and seeds `seenNeeds` as an
*empty* set. When real ticket data arrives moments later, every already-
waiting ticket looks fresh against that empty baseline, so a notice fires
for things that were waiting before the page loaded — matching the browser
repro. The watch-seeding path hides pre-existing errors correctly, which is
why only tickets were named. Second flaw: the single `seenNeeds === null`
check protects only whichever source (tickets or monitoring) calls in first;
the other source, whenever it first appears, gets diffed against a baseline
that never included it.
## Shapes considered
1. Move the one seeded-flag check past the premature call. Rejected: still
   fragile to order; the test must also cover monitoring-before-tickets.
2. One "have we loaded this source" flag per source (`ticketsLoaded`,
   `watchLoaded`); diff against `seenNeeds` only once both are true,
   reseeding silently on every call before that. Gate the whole function on
   `S.loaded` so the premature call never touches the flags. Chosen:
   order-independent by construction.
## Files touched
- `mission-control/public/index.html`: `checkNeedsNotice` and its flags.
- `mission-control/test/notice.test.mjs` (new): runs the real inline script
  in a `vm` context, drives `needs()`/`checkNeedsNotice` for all three
  arrival orders plus new-need-after-baseline and gone-then-back.
## Removed or simplified
Two flags become three, but `checkNeedsNotice` loses its separate
`fromWatch && !watchSeeded` branch — one fewer branch for one more flag.
## Risks
- The `vm` test stubs DOM/canvas/fetch enough for the whole script to load
  once; a later change needing a new DOM return value may need a new stub.
- Browser verification (done-check steps 1/2) can't run in this sandbox; the
  orchestrator's drive step covers that.
