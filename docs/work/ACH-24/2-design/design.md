# Design: ACH-24

## Found

ACH-22 built mission control's `"merging"` rendering (card badge/line, panel, All tickets, phase story) but
added no `tools/verify/` flow and no merging ticket in the demo fixture, so its own report's claim that the
project check "covers steps 1-4 and 6" was false — the verifier caught this (PASS+NOTES, "What this report gets
wrong"). Reading the actual rendering code (`cardItem`, `renderDetail`, `renderBooks`, `story`, `needs`,
`needsCountFor`, chamber membership in `renderChambers`) against ACH-24's done-check found every item correct
at desktop widths, with one real bug at the 390px mobile width: `cardItem()`'s narrow-width path
(`G.narrow`) replaces a merging card's whole meta line with just the status tag, dropping the pull request
number and link entirely — the badge survives, the line does not. That violates done-check 1 ("the badge …
and the line … " at all three widths, including the link).

## Shapes considered

1. Give merging cards their own narrow-width layout distinct from the ready/blocked tag-swap.
2. Simply exempt `merging` from the existing tag-swap, since its meta line is not optional decoration (cost,
   crew) but the one actionable fact the card exists to show — same treatment the `.tm` span already gets for
   overflow (ellipsis), reused rather than duplicated.

Chose (2): smallest diff, reuses the existing `.tm` ellipsis style instead of adding new CSS, and keeps the
badge visible in the header too (unlike other narrow cards, which drop the header badge once the tag moves
into the meta row) — `In pull request` and the full pull-request line both stay visible at 390px.

## Files touched

- `mission-control/public/index.html` — `cardItem()`'s header-tag and meta-line conditionals, narrowed to
  exempt `merging`.
- `mission-control/test/support/dom.mjs` — expose `G` (the layout-state object) to tests, the same way `S` is
  already exposed, so the narrow-width case is testable without a real browser.
- `mission-control/test/run-status.test.mjs` — one new test pinning the narrow-width fix.
- `mission-control/test/support/demo-home.mjs` — `achentic-tools` gets `orchestrator.json` with `merge: "pr"`
  and one ticket, `AT-4`, with `status: "merging"` and a `pr` field (kept off `learn-japanese`, whose own
  `ticket` flow already asserts the *non*-pull-request wording).
- `tools/verify/flows.mjs` — new `merging` flow driving `AT-4` through every done-check item at all three
  widths; registered in `FLOWS`.
- `docs/05-unverified.md` — the ACH-22 entry gets a line on what this ticket settles.

## Risks

- The fixture adds a second project with `merge: "pr"`; checked that no other test or flow assumes
  `achentic-tools` has no tickets or a particular `orchestrator.json`.
- Exempting `merging` from the narrow tag-swap could, in principle, make the card taller or wider than its
  neighbors at 390px; the new flow's own overlap/viewport checks are the only way to see this for real, since
  headless Chrome cannot start in this sandbox.

## Removed or simplified

Nothing in the touched files was dead code or duplicated; the `cardItem()` fix is a two-condition narrowing,
not a new code path. The flow and fixture are additions the ticket calls for, not a replacement for anything
existing.
