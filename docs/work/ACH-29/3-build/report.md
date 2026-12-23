# ACH-29 report
## Changed
- 601-1250px is the six-chamber wall filling the screen; the 900x620 shaft rule is deleted.
- Top-bar role names are left out at 1400px and below (beyond the ticket from 1251: they did not
  fit), with the census on its own row at 1150px and below. A tap on a mark names the role.
- No mid-word breaks. Legend fits held sideways. No arrival notice while a ticket is open.
- Touch: 44px size, pressed state, no double-tap zoom, tap for each `title`. This round added the
  error tracker's link, the login field and the Deploy section's pull request link.
- `tablet` and `phone` now draw every state below; README says what a tap does. Removed: the
  820px rule, phone-only touch sizes, two `title`s, copied `soft` and failure-cap blocks.
## Where each control is measured (6 phone and 8 tablet sizes, incl. 1440x900 touch)
| Control: where drawn | State |
|---|---|
| Needs you, Overview, All tickets: top bar (tablet) or bottom bar (phone) | wall |
| Legend `?`, role cells, project tabs, money strip (tablet only) | wall |
| Ticket card, Done bar, "+N earlier", card Preview, card pull request link | wall |
| Project name, GlitchTip link, bug's ticket, "Show fewer", running ticket | overview |
| Item card, "Open monitoring", More/Less, GlitchTip link, Try again, Open, Preview | needs-you |
| Close, Preview, file line (opened), "Show log", "Show all" | ticket-finished |
| Try again, note field | ticket-blocked |
| Pull request link: verdict box and Deploy section | ticket-in-pull-request |
| "Jump to newest" | ticket-live |
| Ticket row, pull request link | books |
| Reload (bar switched on by the flow) | update-bar |
| Access word field, Sign in (box switched on by the flow) | login |
The notice and the legend panel hold no control; the preview waiting page writes none.
## Proof
- With `master` (ACH-46) merged: `sh scripts/gates.sh` ok, 479 tests; `drive.mjs all` 51 flows
  passed, about 7 minutes.
- One earlier gates run had 1 failing test, name lost; the next five were green.
- The first try rewrote one unit test: it read the deleted 820px rule.
- Unfixed page: error link 89x15, Deploy link 22x18, login field 40px. Each state also fails if
  a control it names is not there to measure.
## Found, not fixed (also on `master`)
- In Needs you, tapping "More" on an error closes the panel; opening it again shows the link.
## Not verified
- No real iPad, iPhone or Safari; no real finger. Pressed state is checked as a CSS rule.
- "Hide log" and "Show less" (the same buttons, other label) are not measured.
- Tap-to-explain figures, dots and bars are not 44px: they are text and marks, not buttons.
- At 744 wide the merging card's line wraps to three lines.
