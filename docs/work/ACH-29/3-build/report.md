# ACH-29 report
## Changed
- 601-1250px is the six-chamber wall filling the screen; the 900x620 shaft rule is deleted.
- Top-bar role names are left out at 1400px and below (beyond the ticket from 1251: they did not
  fit); above that, cells are as wide as their name, no longer equal. Own row at 1150px and below.
- No mid-word breaks. Legend fits held sideways. No arrival notice while a ticket is open.
- Touch: 44px size, pressed state, no double-tap zoom. A tip opens on screen, above if need be.
- Fixed: opening a ticket from Activity lost its scroll to the live log (this branch caused it).
- Removed: the 820px rule, phone-only touch sizes, copied `soft` and failure-cap blocks.
## Every `title` the page had, on a touch screen
- Removed: "Close" on the pop-up's × (has `aria-label`); a bug ticket button's status (in its text).
- One 44px strip each, a tap lists every entry: top-bar activity line, day bars, uptime marks
  (60 lines, scrolls), phase bar ("No tickets" too).
- Written out: agent rows and session/helper lines now wrap; Done project name; "Paused" (top bar,
  Overview); the list-price sentence (Done total and figure, money "in total") is in the legend.
- A card's last action is in the opened ticket. Small titled items also still open on a tap.
## Where each control is measured (6 phone and 8 tablet sizes, incl. 1440x900 touch)
| State | Controls |
|---|---|
| wall | top or bottom bar places, legend `?`, role cells, tabs, money strip, cards, Done bars, "+N earlier", card Preview and pull request link |
| overview | project name, GlitchTip link, bug's ticket, "Show fewer", running ticket, day/uptime/phase strips |
| paused | top-bar activity line |
| needs-you | item card, "Open monitoring", More/Less, GlitchTip link, Try again, Open, Preview |
| ticket-finished / -blocked / -live | close, Preview, file line, "Show log", "Show all" / Try again, note / "Jump to newest" |
| ticket-in-pull-request, books | pull request links, ticket row |
| update-bar, login (switched on by the flow) | Reload, access word field, Sign in |
Each state also checks that every `title` in it is written out or in a strip.
## Proof
- With `master` (ACH-48) merged: `drive.mjs all` 51 flows passed, about 7 minutes; gates ok, 499.
- Unfixed: strips 14-38px and opening nothing; tips to 1916px on an 844px screen; live log 6px in
  view at 667x375; session and agent lines cut.
- One earlier gates run had 1 failure, name lost, then five green.
## Found, not fixed (also on `master`)
- In Needs you, tapping "More" on an error closes the panel; opening it again shows the link.
## Not verified
- No real iPad, iPhone or Safari; no real finger, so the tip was never scrolled by one.
- "Hide log" and "Show less" are not measured.
