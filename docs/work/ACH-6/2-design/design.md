# ACH-6 design

## Found
The sixth chamber (`#chb5` in `mission-control/public/index.html`) already scrolls inside a
fixed-position box (`.chb{position:absolute;...;overflow-y:auto}`), so the page itself doesn't
grow; what grows unboundedly is the flat list of merged tickets inside it, sorted only by date,
capped at 12 with "+N more". `data.mjs#overview()` gives each app `today`/`week` cost but no
all-time total. The front-end's inline `<script>` is tested by loading it into a `vm` sandbox
(`test/support/dom.mjs`) and calling its top-level functions directly — that's how grouping logic
gets a real test instead of a copy. `story()` and `overviewCard()` are pure functions (no DOM
reads), so they're directly assertable for the word "Done" / absence of "Maintain".

## Shapes considered
1. Keep one flat merged list, add a project-name chip per bar. Rejected: doesn't give a per-project
   cost/count line or a per-project "+N earlier", which the ticket requires.
2. Group in a new `lib/chamber.mjs` module, duplicate the same grouping in the front-end. Rejected:
   fails the ticket's explicit "not a copy of it" test requirement.
3. One pure function `doneGroups(list, cap)` in the inline script, driven by `visible()` (already
   filters by `S.app`) and a cap that differs by view (4 for All, 12 for one project). Chosen: one
   function, one DOM render path, directly testable via the existing `vm` harness.

## Files touched
`mission-control/lib/data.mjs` (total cost per app), `mission-control/public/index.html` (PH
label, legend text, `doneGroups`, chamber 5 render, overview card, click handling, CSS),
`mission-control/test/support/demo-home.mjs` (more merged tickets to satisfy the done-check's
counts), new `mission-control/test/done.test.mjs`, `mission-control/test/mission-control.test.mjs`,
`docs/08-phases.md`, `mission-control/README.md`, `docs/05-unverified.md`.

## Risk
Replacing the flat `.barsg` sync with per-group rows means a change anywhere inside a group
re-renders that whole group's HTML string, not just one bar — acceptable, since groups are few
(one per project) and `sync()` still keys by project so other groups and scroll position are
untouched. No browser run here to see it drawn; the orchestrator's later drive run is the real
check.

## Removed or simplified
Deleted the bespoke imperative `+N more` button (manual `createElement`/`remove()`) in
`renderChambers()`, folding "+N earlier" into each group's own HTML row so the whole chamber uses
one `sync()` call instead of a `sync()` plus hand-rolled DOM patch.
