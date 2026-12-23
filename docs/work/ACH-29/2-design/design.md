# ACH-29 design

## Found
Mission control is one `index.html`. The wide wall already fills any box and compacts itself from
its own column width (`measure()`). The fault below 820px was `@media (max-width:820px)`: a
900x620 shaft left from before ACH-27 gave phones their own rule. Names and titles broke mid-word
through `overflow-wrap:anywhere`, the census had no narrow form, `#legendp` had no sideways-phone
rule, several facts were hover-only, and the ticket pop-up is modal, so anything outside it
(arrival notice, `#tip`) is painted behind it.

## Shapes considered
- Touch sizing: per-breakpoint copies, or one rule for `pointer:coarse` plus the phone queries.
  Chose the one rule: the phone needs the same sizes with a mouse too.
- Title-only facts: a handler per element, or one delegated click on `[title]` opening `#tip`.
  Chose the delegated one. `#tip` moves into the pop-up when the title is inside it.
- Census at 744-1150: smaller marks, sideways scroll, or its own row. Chose its own row: eleven
  44px targets do not fit beside the buttons.
- Notice with a ticket open: move it into the pop-up, or do not show it. Chose not to show it: it
  was already hidden behind the pop-up, and the Needs you count still updates.
- Proof of touch size: assert per control, or draw every state and let one selector walk measure
  all it sees, each state naming what it must find. Chose the second (`everyControl`).
- Bars and marks a few px wide: a 44px target each (60 uptime marks cannot), the figures written
  on the page, or one target per strip that lists them. Chose the last; cut text just wraps.

## Files
`mission-control/public/index.html`, its test, `tools/verify/flows.mjs` (`tablet` flow, step 13
checks in `phone`), `tools/verify/lib/layout.mjs`.

## Removed or simplified
- The whole `@media (max-width:820px)` block.
- Six phone-only touch-size declarations, folded into the one shared rule.
- The phone override of title wrapping, once the base rule stopped breaking anywhere.
- Two `title` attributes that repeated what was already there (close button, bug-ticket button).
- The `soft` helper and failure cap copied in three flows, now `softly` and `failAll`.

## Risks
No real iPad: sizes and touch are headless Chrome emulation. Keeping the ticket's scroll position
across a turn needs a small amount of state, because a shorter layout clamps it.
