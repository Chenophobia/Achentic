# ACH-27 report
## What changed
`index.html` gets one new rule, `@media (max-width:600px),(max-height:
500px)`, reflowing the existing wall DOM into a vertical shaft with a lamp
rail (`:has(.phd.z)` collapses an empty level), moving Needs you/Overview/
All tickets to full screens, turning the All-tickets `<table>` into a list
via `order`/`flex` (Crew hidden), and adding a fixed `#pbar` that calls the
same `setNeeds`/`setOverview`/`setBooks` the desktop buttons call, kept
current by one `MutationObserver`. A duplicate `#census-m` mount lets census
scroll away on phone. The ticket panel's header sticks at top; its actions
pin at the bottom only while a button is usable. `measure()` gets a phone
branch so desktop-only text-shrinking never fires on a full-width card.
`viewport-fit=cover`, `theme-color`, `-webkit-text-size-adjust`, and a `dvh`
fallback on the two pre-existing `vh` uses cover the Safari items; `clock()`
passes `hour12:true`. This addresses every item under the ticket's Known —
small controls/fields, the 820px strip, the table, "09:50 AMbuilder" (a
widened `ol.steps li` column), and the 844x390 squeeze (height-based, so a
short landscape phone now gets the phone layout, not a squeezed desktop one).
## Removed or simplified
No second ticket-card/Needs-you/All-tickets renderer: phone reuses
`cardItem()`/`doneGroups()`/the same table, styled differently. `clock()`
took one added option, not a new formatter. `.parr` arrows are hidden.
## Verify-tool changes
`cdp.mjs`'s `setViewport` takes a `touch` option; `drive.mjs` lets a flow
declare `.sizes`/`.touch` to run once, on one page, moving through its own
sizes in place — reusable by ACH-29's planned `tablet`. New `lib/layout.mjs
#layoutSound` checks overflow, overlap, 44px controls, 12/15/16px text,
cut-off text and mid-word breaks. The new `phone` flow visits the nine
required views at all six sizes. `done`/`overview` needed no change at 390;
`merging`'s stale comment was corrected; `runState` now reads `#bleg`, since
its three buttons moved to `#pbar`. One pre-existing test asserted the page
never says "Wall"; this ticket overturns that, so it now asserts the
opposite, by name.
## How I proved it, and gate failures
`sh scripts/gates.sh` (327/327, was 326) and the full `mission-control`
suite: both green, `node --check` on every touched `.mjs`. That suite runs
the page's inline `<script>` in real V8 via `dom.mjs`'s shim, catching two
real bugs first: `matchMedia(...).addEventListener` and `MutationObserver`,
both missing from the shim (fixed there with a no-op stub, like its
existing `ResizeObserver` one). Two new static-text tests cover the meta
tags and the `vh`/`dvh` pairing.
## What I could not verify
No browser runs here: the shaft, the bottom bar, the full-screen panels and
the `phone` flow's own screenshots were never rendered. Full list, including
that nobody has checked a real iPhone, in `docs/05-unverified.md`.
## Bug-fix round (orchestrator's first real run)
Real Chrome found two bugs no amount of reasoning here had: `loading` at
390px failed because the bottom bar legitimately renders "Wall" now, and the
flow's old "no Wall" check didn't know that — fixed by flipping it below the
phone breakpoint. `phone` failed because `setDecision` wrote to
`state.json`, but a pending decision lives in `<app>/decisions/<id>.json`
(`orchestrator/lib/decisions.mjs`), a file the client polls for, not a
ticket field — added a `setDecision` ctx helper that writes the right file.
While fixing that I also found, by re-reading rather than running, that
nothing paused between `cdp.setViewport` and reading layout in the `phone`
flow's per-size loop, racing the page's own resize/matchMedia handlers; it
now waits for `innerWidth`/`innerHeight` to match and settles briefly. None
of the nine views' own geometry has run in a real browser yet — this round
only got the flow as far as the decision wait.
## Bug-fix round 2 (orchestrator's second real run)
`phone` got into the view loop this time and failed the pinned-chrome
budget at 375x667: 179px (27%) against a 22% (147px) ceiling. The 44x44
control-size fix and the bar's own padding were both adding up: `#top .in`
and `#tabs .in` each had 6-8px of vertical padding on top of a 44px-tall
child, and `#pbar` had 12px of padding around a 48px `.pb`. Removed the
vertical padding from both `.in` rules (phone-scoped only) and dropped `.pb`
from 48px to the 44px floor the done-check actually asks for, so each bar's
height now equals its tallest control (44px) plus a 1px border — 135px
total, under every one of the six sizes' budgets (the smallest, 147px at
375x667, 390x844 and 430x932; landscape gets 150-172px). Still unseen: the
rest of each view's geometry, since the orchestrator's run stops at the
first failure.
