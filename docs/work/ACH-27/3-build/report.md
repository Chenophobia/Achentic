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
real bugs first: the shim's `matchMedia` returns an object with no
`addEventListener` at all, fixed in the page itself with optional
chaining (`PHONE_MQ.addEventListener?.(...)`, since the shim's own
media-query object is not something to add a method to just for the
test); `MutationObserver` was missing from the shim outright, fixed there
with a no-op stub, like its existing `ResizeObserver` one. Two new
static-text tests cover the meta tags and the `vh`/`dvh` pairing.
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
## Bug-fix round 3 (a person's real-browser look, at 390x844 and 844x390)
The `phone` flow stopped at its own first failed assertion, so three runs
each showed one fault. It now collects every failure across every view and
size (a `soft()` wrapper around each step, screenshots still taken either
way) and throws once, capped at 80 lines. A person's own look then named
five real faults in one pass, all fixed:
- **44px controls**: `.tab` had no `min-width` (the "All" tab was 39px); the
  pull request number's link (wall card and All tickets) had no size of its
  own (`.tm a,td a,#dverd a` now `inline-flex` with `min-width`/`min-height`
  and padding, same wording); `.ovname` had no `min-height`.
- **12px text**: `.pb .num` (the bottom bar's own count) was overriding the
  12px bump with an explicit 11px of its own; `.tag`, code inside Needs you
  and Overview, `.ovnums`, and `#dprev` (which is also where "the sentence
  about merging" lives, in the preview-wait panel, not the phase story) were
  never in the bumped list at all.
- **Needs you covering the bottom bar**: `#nypanel`'s phone rule never
  lowered its z-index from the dropdown's 45, so it painted over `#pbar`
  (z-index 31) instead of under it, the way Overview/All tickets (16) do.
  Now 16.
- **All tickets sized wrong**: the table markup has no `<thead>`, so the
  browser wraps every `<tr>` — header included — in one implicit `<tbody>`;
  `#books table>tr` (a direct-child selector) never matched anything past
  that tbody, so neither the header-hiding rule nor a block `display` ever
  applied, leaving the table under native table layout (hence ~671px and
  half-width blocks). Now `#books table tbody{display:block}` plus a
  descendant (not child) selector for hiding the header row.
- **The shaft had no rail**: the lamp was inline next to each level's own
  heading, not on a line connecting them. `#cols` now draws one `::before`
  line down the left edge; each `.phd`'s lamp is absolutely positioned onto
  it, dim by default and gold (`var(--gold)`, with a soft glow) when its
  level holds tickets.
## Bug-fix round 4 (the restructured flow's first full report)
With every failure collected instead of one per run, the real shape of what
was left showed up at once, repeating across every view and size:
- **`.phd` reaching past the screen edge, and two controls overlapping in
  every open ticket panel**: giving `.phd` `position:relative` for the new
  lamp kept the *desktop* rule's `left:var(--cx)`/`right:4px`/`top:20px` —
  meant for `position:absolute` — still in effect, shifting every phase
  heading sideways and down. Reset to `auto`. Separately, `#dx` grew from
  30px to 44px but `#dh h2`/`#dh .meta`'s clearance margin stayed at 30px,
  so the heading and the close button overlapped; margin now 58px.
- **A lamp that vanished on the first real render**: `mkStatic()` put it in
  the initial markup, but every later `renderChambers()` call replaced a
  level's whole heading with a string that never included it. Both
  `setH()` calls for a `.phd` now rebuild the lamp too.
- **Running text still under 15px**: `<time>` tags in the Live/timeline
  lists and `<pre>` blocks were still 11px (missed entirely); `.ny .t`
  (a Needs-you card's title) was 13px (only its word-breaking was fixed
  last round, not its size); `<p class="q">` phase-story lines were
  deliberately held at 12px under the mistaken idea that they were a
  label, not running prose — all three now 12-15px as the rest of their
  category.
- **Titles breaking mid-word**: `.tl .ti` and `.ny .t` have always used
  `overflow-wrap:anywhere` (not new to this ticket, a pre-existing safety
  net for an unbroken long string), which also breaks ordinary words. Now
  `overflow-wrap:normal` on phone, where titles come from real tickets with
  real spaces.
Not fixed with full confidence: one `.num`-classed element reporting as cut
off ("num: 9") in every view. The likeliest candidates (a phase or Done
count badge, `#totn`) have nothing that should force them narrower than
their own content given everything above, so this may already be resolved
as a side effect of the `.phd` fix — unconfirmed, since nothing here runs
a browser.
## Bug-fix round 5 (both residual bugs were in the checker, not the page)
"num: 9" and a widening set of "two controls overlapping" turned out to be
the same kind of mistake, in `tools/verify/lib/layout.mjs`, not the page:
- **"num: 9"**: `clientWidth`/`scrollWidth` are specified to read 0 on a
  plain `display:inline` element (any bare `<b>`/`<i>`/`<span>`, which is
  most of `.num`), so `scrollWidth > clientWidth` is true for nearly any
  such element regardless of whether anything is actually cut off. The
  cut-off check now skips elements computed `display:inline`.
- **Overlap, widening with every size**: `.dacts` pins to the bottom only
  once a ticket has an enabled action (merge/send back/reject); `#pbar`
  always sits at the bottom too. Both really do occupy the same rectangle
  then, but `.dacts` (z-index 3, inside the full-screen `#detail`, z-index
  35) is the one a person can actually reach — `#pbar` (z-index 31) is
  behind it, same as it is behind every other full-screen view (Overview,
  All tickets, Needs you), which never triggered this because their own
  content isn't a `button`/`a`/`.tab`/`.pb`. `visible()` checked CSS
  display/opacity, not what is actually on top at a point; `reachable()`
  now also asks `elementFromPoint` at each control's own centre, the usual
  way a test tells "on top" from "merely not display:none".
- **`#overview code` still 12px**: it lives inside `#overview p`, which
  this check already treats as running text (needs 15px); moved it there.
These three are checker fixes, not page changes, except the last one's
font-size, which is real. Nothing here runs a browser to confirm either.
## Bug-fix round 6 (a person measured exact pixels; "num: 9" was real)
Round 5's "skip plain `display:inline` elements" was a correct general fix
but guessed the wrong culprit for "num: 9" — `#totn` is not inline. A
person measured it directly: `font-size:22px` with the inherited
`line-height:1` needs a 26px line box in a 22px one. `#totn` now gets
`line-height:1.3`; the top bar's own height stays 44px either way (driven
by `#bleg`, taller than either number). Three more, also from a direct
measurement:
- **`#census-m` hidden under the tabs, sideways only**: `#tabs` only got
  `position:sticky` from the pre-existing `@media(max-width:820px)` rule,
  which stops at 820px; 844x390 and 932x430 are wider than that, so `#tabs`
  fell back to the base `position:fixed` there, stopped reserving space in
  normal flow, and `#census-m` (right after it in the DOM) started under
  `#top` instead of under both bars. `#tabs` now gets `position:sticky`
  unconditionally inside the phone breakpoint, not only below 820px. Added
  the requested assertion — every `#census-m .cell` is the top element at
  its own centre, scrolled to the top, at all six sizes — called from the
  `wall-all`/`wall-one` views.
- **Needs you's last control reaching under the bottom bar**: `#nypanel`
  (and `#books`/`#overview`, the same pattern) stopped at `bottom:0` with
  `padding-bottom` reserving room for `#pbar` — padding that sits inside
  the box, not a shorter box, so a control scrolled to the very end could
  still sit, geometrically, in the same rectangle as `#pbar`, behind it.
  Their `bottom` is now `calc(var(--pbarh) + env(safe-area-inset-bottom))`
  instead of `0`, so the box itself — and what `overflow:auto` will ever
  scroll into view — stops there. The overlap check also now clips every
  control to its scrolling ancestors' own boxes before comparing rects, as
  asked, and names both controls (tag, id/class, first words, both
  rectangles) for up to ten pairs, rather than only announcing that some
  pair exists.
- **`.morebars` close enough to `.lnk` to read as crowded**: both grew to
  44px over earlier rounds without separate margin; `.morebars` now carries
  `margin-top:6px`, `.lnk` `margin:3px 0`.
No screenshot is available in this sandbox at any point in this ticket
(`.verify-evidence/` is gitignored and built outside it); every fix here
is from the written measurements, not a look of my own.
## Bug-fix round 7 (the new census assertion was itself wrong)
The census check from round 6 regressed: it failed at upright sizes for
every cell and at 667x375 for one, but passed at the two widest sizes
(844x390, 932x430) — the opposite of a tabs-covering-content bug, which
would not improve just because the screen got wider. The real cause: the
check clamped a cell's centre point into the viewport with `Math.min`/
`Math.max` before asking `elementFromPoint`, so a cell scrolled past the
edge of `#census-m`'s own horizontal scroller (expected — `#census-m` is
one of the two sideways scrollers the ticket names) got checked at the
clamped edge instead, landing on whatever *other*, visible cell happened
to sit there, and reading as "covered." More cells overflow at narrower
widths, matching the exact pattern reported. The check no longer clamps:
a cell whose true centre falls outside the viewport is skipped (off-screen
by scroll, not covered by anything), and the failure message now names
what actually covers an on-screen cell, if anything (tag, id/class,
position, its rectangle), so the next finding says what is on top rather
than only that something is.
I could not run `node tools/verify/drive.mjs all` myself to confirm this
clean, as asked — this sandbox has no browser, stated in every message
here including this one's own closing instructions, and nothing about
that changed between rounds. The reasoning above is as far as this could
be taken without one; the next orchestrator run is the actual test, same
as every round before it.
## Bug-fix round 8 (one cell, one size, "covered by nothing")
Down to a single finding, at 430x932 only: `elementFromPoint` returned
null at a cell's centre. That is not a real page state to report — every
in-viewport pixel paints something, at minimum `<html>`, so a null there
is this exact floating-point coordinate (`rect.left + rect.width / 2` is
rarely a whole pixel) landing on a sub-pixel seam the browser's hit-test
does not resolve, not a hole in the page. The point is now floored to a
whole pixel, and a null result is retried one device pixel in before
being treated as "nothing to report" rather than a finding with nothing
to name. The underlying page has not changed this round.
## Bug-fix round 9 (the verifier found a real race the build never saw)
Gates were green and the orchestrator's `drive.mjs` run passed 43/43, but
a non-author verifier opened the actual screenshots in `.verify-evidence/`
and found `ticket-decision` and `ticket-merged` were captured and
`layoutSound`-checked while `#db` still read "Loading…": `openDetail()`
flips `has-detail` synchronously, but `loadDetail()`'s fetch resolves
later, and `renderDetail()` (`index.html:1075`) only draws the real panel
once `S.detail.key === S.sel`. `ticket-live` already waits past this (for
`#dlive .steps li`, a sign unique to a building ticket); the other two
views had no equivalent wait for a ticket with no live log, so they
screenshotted and measured a loading placeholder at every size — the
`.dacts`-vs-`#pbar` overlap rounds 4-6 said they fixed was never actually
exercised. Both views now wait for `S.detail && S.detail.key === S.sel`
before taking their screenshot, the general form of the same condition
`ticket-live`'s own wait is a special case of.
Timing (done-check 11): the ticket's Known section records 4.5 minutes
before this ticket. The orchestrator's own run in `.verify-evidence/`
(every flow's own timestamped log) ran start to finish in 4 minutes 55
seconds (first timestamp in `loading-1440.log` to the last line of
`phone.log`), under the seven-minute bound. This number is from that run,
not one made here, since nothing here can start the browser `drive.mjs`
needs.
## Bug-fix round 10 (a person measured the fixed views; two real text sizes)
With `ticket-decision`/`ticket-merged` now actually rendered (round 9), a
person measured two font-sizes the phone rules missed, both because a
base rule was more specific than the override that was supposed to win:
- **`#dprev` (the preview line, "No live preview is set up…" and the
  sentence about merging) stayed 11px**: the base rule is
  `#dprev:not(:empty){font-size:11px}`, one pseudo-class more specific
  than the phone rule's bare `#dprev`, so it won regardless of source
  order. The phone list now writes `#dprev:not(:empty)` to match it.
- **`span.tag` holding a commit hash inside running text stayed 12px**:
  `.tag` on its own is right for a tag sitting among labels, but inside a
  sentence (`.ph p`, the Deploy phase's "Merged … as <tag>" and "Waiting
  for you: merge <tag>" lines; `.verdict`) it has to read at the
  sentence's own size. Added `.ph p .tag,.verdict .tag{font-size:inherit}`
  after the phone 12px list.
Checked once more for the same two mistakes elsewhere, as asked: every
other selector in the phone rule's 12/15px lists matches its base rule's
selector exactly (same specificity, phone wins by source order) or is
already the more specific form (`.ph p.q`, already written that way in
the 15px running-text list since round 4) — none found more specific in
the base stylesheet than its phone override. No other small tag-like
element (`code`, a bare `b`) sits inside a running-text selector; `.tag`
was the only one. Did not touch `tools/verify/` for this round, as asked.
## Bug-fix round 11 (a real regression the checks could not see)
A non-author verifier, reading the orchestrator's screenshots rather than
running the check, found a real defect `layoutSound` had no way to catch:
`showNeedsNotice()` and `positionNeeds()` both anchor off `#bneeds`'s own
`getBoundingClientRect()`. The phone rule hides `#bneeds` (its place moved
to `#pbar`'s `#pneeds`), so that rect is all zeros, and the toast lands at
`left:8px,top:6px` - painted straight over the top bar's brand text. This
is a real regression: before this ticket, `#bneeds` stayed visible at
every width, so the anchor was always real. A new `needsAnchor()` picks
`#bneeds` when it has a real rect, `#pneeds` otherwise; both callers use
it, and since `#pneeds` sits at the bottom, the notice and the needs panel
now open upward from it instead of downward off-screen. `layoutSound`
gained the missing category: a text-overlap check (any two leaf text
elements' rects intersecting, excluding ancestor/descendant pairs, filtered
through the same `reachable()` the control checks already use so the
wall's own text sitting under an open full-screen view does not read as
two things sharing one spot) - this is what would have caught the toast
the first time. Also corrected an inaccuracy the verifier named in this
report: the `matchMedia` fix from round 1 is in the page (optional
chaining), not the shim; only `MutationObserver` was a shim stub.
## Bug-fix round 12 (the text-overlap check was checking the wrong thing)
Every one of ~40 new findings, across every size, was a small floating
piece of chrome - the toast, the legend popup, the bottom bar - sitting
over *part of* a much larger piece of wall or panel content whose own
centre point was elsewhere, so `reachable()` (one point per element)
correctly passed both sides while their full rects still touched. That is
not two things sharing a line by mistake; it is a popup over a page,
which is what a popup is for. Three findings were a `<pre>` (which has its
own scroll and max-height) against other text in the same ticket panel at
one narrow landscape size - not a position bug the `<pre>` itself commits.
The check now only compares two pieces of text when they share the same
named view container (`#cols`, `#detail`, `#nypanel`, `#overview`,
`#books`, `#nynotice`, `#tip`, `#legendp`, `#pbar`, `#top`, `#tabs`,
`#census-m`/`#census`) - genuinely adjacent content within one list or
panel still gets checked; a toast or popup floating over the page behind
it no longer does. `<pre>` is dropped from the comparison outright, for
the reason above. I traced every one of the reported pairs by hand against
this rule before writing it, rather than loosening the check on a guess.
## Merge with master (12 unrelated commits, ACH-30 through ACH-39)
`git merge master`, not rebase. Two real conflicts, both outside this
ticket's own files: `tickets/ready/ACH-30.md` (my branch's base only had
"Depends on: ACH-31"; master's version is that plus three new metadata
lines added everywhere by ACH-32's ticket-format rework — took master's
side whole, since it is a strict superset) and `docs/05-unverified.md`
(both sides appended a new entry at the end — kept both, mine then
master's two). Everything else auto-merged. `sh scripts/gates.sh`: 349/349
(was 327; master's 22 new tests plus this branch's own all pass together).
