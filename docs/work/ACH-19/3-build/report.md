# ACH-19 report

## What changed
`mission-control/public/index.html`: `.dhead` now wraps (`flex-wrap:wrap`);
`.dnm` lost its `nowrap/overflow:hidden/ellipsis` (replaced with
`overflow-wrap:anywhere`) and gained a `title` with the full name; `.dfig`
gained `margin-left:auto` so it still sits on the right whether it shares
the name's row or falls to its own. Flexbox's own line-breaking (an item
goes on the current line only if it still fits) now does the "same line
when there's room, own line when not" decision that JS used to force by
truncating the name instead.

`tools/verify/flows.mjs` / `drive.mjs`: extended the `done` flow (already
run at the ticket's three widths via `WIDTHS`) to assert, for the fixture's
"Learn-Japanese-Anki" group: the full name and its tooltip, the finished/cost
figure staying visible, and nothing pushed past the chamber's edge — first
with the ticket panel closed, then (at 1440/1100, skipped at 390 where the
panel overlays instead of shrinking the board) with it open. Added
`setRemoteName` to the flow's ctx (points the fixture's git remote at a
given name, read live by `repoTitle`) to also drive a 40-char no-space name
through the same geometry check, covering the ellipsis/wrap case.

## Removed or simplified
See `2-design/design.md`: `.dnm`'s truncation rule is deleted, not kept
behind a condition.

## Proof
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`: 267/267 pass.
- `sh scripts/gates.sh`: ok (no comments gate, same test run).
- Found, while wiring the long-name test, that the demo fixture already
  points `learn-japanese`'s git remote at `.../Learn-Japanese-Anki.git`
  (pre-existing, from ACH-9's own testing) — so no fixture change was needed
  for the "Learn-Japanese-Anki" scenario, only for the 40-char one.

## Gate failures
None.

## Not verified
The actual rendered layout at 1440/1100/390px, panel open/closed, and the
flex-wrap line-breaking this relies on — this sandbox cannot start headless
Chrome. The new `done` flow assertions are written to prove it, but only the
orchestrator's post-build run of `node tools/verify/drive.mjs done`
(`.verify-evidence/orchestrator-check.txt`) exercises them for real. The
flow checks "pushes nothing out of the chamber"; it does not separately
assert that the 40-char name visibly wraps versus ellipsizes, since the
done-check accepts either.

Followed the **Bug fix** playbook (CSS/layout bug, scientific binary-search
of the cause via static CSS/flexbox reasoning since the runtime couldn't be
driven here, fix sized to the evidence, then the project's own check
extended to prove it on the real surface).
