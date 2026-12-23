# ACH-28 design

## Found
`#detail` is a flex sibling of `#stage` (`#frame{display:flex}`), so opening it shrinks the wall
(`#detail{width:var(--det)}`). Only `history.replaceState` exists; no `pushState`, no close-on-back.
Merge/Send back/Reject are always rendered, just `disabled` — the exact "switched-off button" the
ticket bans. The panel's own Preview button is gated on `needsDecision` (review/blocked only), so it
is permanently disabled on a merged ticket; the only working preview path there is the Deploy-story
link the ticket removes. Needs-you's `stopped` card never gets `data-key`, so its click falls through
to `openDetail(undefined)` — confirmed bug. `Preview: <path>` has no precedent in `lib/preview.mjs`,
`data.mjs` or either `TEMPLATE.md`. `#dnote` is wired into the reload-guard (`reloadGuarded()`).
`/tickets/:id/retry` is dead code (no JS caller; `/decision` is what Send back/Try again use).

## Shapes considered
- **Container query vs. media query** for the two-column break. A container query needs
  `container-type` on an ancestor and is one more moving part for a width (900px of pop-up) that is
  a pure function of `100vw`. Chose a plain `@media (min-width:948px)` (the viewport width at which
  `min(100vw-48px,1120px)` first reaches 900px) — same effect, no new CSS feature.
- **`<dialog>` vs. a styled `div` overlay** for the pop-up. `<dialog>` gives native focus trap,
  top-layer stacking, and a `::backdrop` for free, so Escape/tab-trap/return-focus do not need hand
  rolled code. Chose `<dialog>`; close-on-backdrop-click still needs a manual rect check since
  `::backdrop` is outside the DOM.
- **History**: track the open ticket in the hash (`#app/ID`) vs. a separate `pushState` call with no
  hash change. The address format in done-check 4 names `#Achentic/ACH-25`, so the ticket id joins
  the existing hash scheme; `openDetail`/`closeDetail` now call `pushState`/`back()` instead of only
  `writeHash`'s `replaceState`.

## Files expected to touch
`mission-control/public/index.html` (markup/CSS/JS for the dialog, buttons, Needs-you fix, history),
`mission-control/server.mjs` (drop `/retry`), `mission-control/lib/data.mjs` and
`sensors/lib/tickets.mjs` (`Preview:` line parsing), `tickets/TEMPLATE.md` and
`template/tickets/TEMPLATE.md`, `tools/verify/flows.mjs` + `drive.mjs` (new/updated flows),
`mission-control/test/*.test.mjs` (button/`#dnote`/hash tests), `test/support/dom.mjs`,
`test/support/demo-home.mjs`.

## Risks
The exact wording/command for "a ticket waiting for a decision with automatic merging off" has no
CLI subcommand that creates a merge/reject decision (only `/decision` does, and no button posts to
it any more) and no done-check exercises it — implemented as an informational line, flagged as
reasoned-about-not-verified. `dom.mjs`'s single-`<script>` regex and several tests assert on the
drawer/buttons directly and must move in lockstep with the markup change, or they break for
reasons unrelated to the code under test.

## Removed or simplified
Merge/Send back/Reject buttons, `#dnote`, the Deploy-story preview link, and `/tickets/:id/retry` +
its `retry()`/helper all go. The panel's `needsDecision`-gated Preview button is replaced by one path
that works for any finished ticket. `#detail`'s now-redundant tablet full-screen rule
(`@media max-width:820px`) is dropped since the dialog sizes itself at every width above phone.
