# ACH-29 report
## Changed
- 601-1250px is the six-chamber wall filling the screen; the 900x620 shaft rule is deleted.
- Top-bar role names are left out at 1400px and below (beyond the ticket from 1251: they did not
  fit); above that, cells are as wide as their name, no longer equal. Own row at 1150px and below.
- No mid-word breaks. Legend fits held sideways. No arrival notice while a ticket is open.
- Touch: 44px size, pressed state, no double-tap zoom. A tap opens role names and `title`s.
- `tablet` and `phone` draw every state below; README says what a tap does. Removed: the 820px
  rule, phone-only touch sizes, copied `soft` and failure-cap blocks.
## Every `title` the page had
- Removed: "Close" on the pop-up's × (has `aria-label`); the status on a bug's ticket button (its
  text says it). A card's last action is in the opened ticket.
- Open on a tap: top-bar activity line; agent row; Done total (two forms); Done project name and
  figure; money "in total"; uptime dots (two strips); session and helper last action; day bars;
  phase bar segments and "No tickets"; "Paused" on a tab (also selects the tab).
- One listener does all of these. The flow taps a role mark, a Done figure and "Paused" only.
## Where each control is measured (6 phone and 8 tablet sizes, incl. 1440x900 touch)
| State | Controls |
|---|---|
| wall | top or bottom bar places, legend `?`, role cells, tabs, money strip, cards, Done bars, "+N earlier", card Preview and pull request link |
| overview | project name, GlitchTip link, bug's ticket, "Show fewer", running ticket |
| needs-you | item card, "Open monitoring", More/Less, GlitchTip link, Try again, Open, Preview |
| ticket-finished / -blocked / -live | close, Preview, file line, "Show log", "Show all" / Try again, note / "Jump to newest" |
| ticket-in-pull-request, books | pull request links, ticket row |
| update-bar, login (switched on by the flow) | Reload, access word field, Sign in |
## Proof
- `drive.mjs all`: 51 flows passed, about 7 minutes. `sh scripts/gates.sh`: ok, 481 tests.
- "Paused" tip before the fix: 127px above and 354px left of its tab.
- The unit test for the deleted 820px rule could not fail; it now fails on `master`'s page.
- Unfixed page: error link 89x15, Deploy link 22x18, login field 40px.
- One earlier gates run had 1 failure, name lost, then five green.
## Found, not fixed (also on `master`)
- In Needs you, tapping "More" on an error closes the panel; opening it again shows the link.
## Not verified
- No real iPad, iPhone or Safari; no real finger. Pressed state is checked as a CSS rule.
- "Hide log" and "Show less" are not measured. Tap-to-explain figures and bars are under 44px.
