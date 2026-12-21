# ACH-19 design

## Found
The Done chamber's per-project heading lives in `mission-control/public/index.html`.
JS builds it at line 712: `.dhead > .dnm` (name) + `.dfig` (count · cost).
CSS (lines 102-105) makes `.dhead` a non-wrapping flex row, `.dnm{flex:1;
white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`. The name always
shrinks to whatever room `.dfig` leaves, so it truncates well before the
column itself runs out of width. Column width is computed in JS (`G.cw`,
`G.cardW`) from the actual rendered `#cols` box, which is the same whether
the page is 1440/1100/390px wide (390px uses a fixed 900px scrollable board,
per the existing `@media (max-width:820px)` rule) or narrower because the
detail panel opened (`#stage` shrinks via flexbox). No JS change is needed
for any of that — only the CSS shape of `.dhead`.

## Shapes considered
1. JS-measured: canvas-measure the name's text width, compare to available
   space, toggle a class. Rejected — duplicates the wrap decision that flex
   line-breaking already makes for free, and the codebase's existing
   JS-measured flags (`G.narrow`, `G.micro`) exist for decisions CSS can't
   make (choosing different text), not this one.
2. `flex-wrap:wrap` on `.dhead`, drop `.dnm`'s nowrap/ellipsis, keep `.dfig`
   as a plain flex item with `margin-left:auto`. Flex line-breaking places an
   item on the current line only if it still fits; a long name's hypothetical
   (max-content) width already exceeds the row, so `.dfig` is pushed to its
   own line automatically — exactly the "same line when there's room, own
   line when not" rule, with no measurement code.

Chose (2): it is the smaller change and reuses the platform's own line-
breaking instead of re-implementing it.

## Removed or simplified
`.dnm`'s `white-space:nowrap;overflow:hidden;text-overflow:ellipsis` is
deleted outright rather than kept behind a condition — flex-wrap plus
`overflow-wrap:anywhere` already covers the one case that still needs
truncat­ion-like behavior (a 40-char no-space name), so no extra rule for it.

## Files touched
- `mission-control/public/index.html`: `.dhead/.dnm/.dfig` CSS, and the
  `.dnm` span gets a `title` with the full name for the tooltip requirement.

## Risks
- Flex line-breaking is a spec behavior, not something unit tests here
  exercise (no DOM layout in Node tests), so the three-width visual check
  rests on the project's own check, run outside this sandbox.
- `.dfig`'s `margin-left:auto` changes how it sits when alone on its own
  row (right-aligned, matching its position when sharing the row).
