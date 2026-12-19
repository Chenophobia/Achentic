# Needs you and New ticket move into the top bar, and the page is always the wall

## Goal
The six chambers fill the whole width of mission control all the time, and what needs the person drops down from a button in the top bar instead of taking a column on the left.

## Done-check (must be able to pass or fail)
On the mission control page, run against the made-up demo home with `--live` (one ticket ready to merge, one blocked, one error that no ticket covers):
1. There is no column on the left. The chambers start at the left edge of the frame and use its full width, at 1440, 1100 and 390 pixels wide.
2. The top bar has a Needs you button that shows the count. It is amber when something waits, and muted with a 0 when nothing does. It is there at every width.
3. Clicking it opens a panel directly under it with the same cards the left column had, oldest first: ready to merge with Merge, blocked with Send back, an error that no ticket covers with Open monitoring, and "More" with Send back, Reject, Preview and Open. Each does what it did before, and after a choice the card says what was asked for until the orchestrator has done it.
4. With nothing waiting, the panel says so in one line.
5. The panel closes on Escape, on a click outside it and on a second click on the button. It stays open, with its scroll position and an open "More", across the five-second refresh. Opening a ticket from it closes it.
6. Hovering a card in the panel still highlights that ticket in its chamber.
7. When something starts needing the person while the page is open, a short notice that names it appears under the button for a few seconds. Nothing appears for what was already waiting when the page loaded.
8. The top bar has a + New ticket button that opens the same form, and the form files the same way.
9. There is no Wall button and no wall mode. Escape closes the open panel, form or ticket and never changes the layout. The status line at the bottom, its Details, the hover notes on cards and roles, and the legend work at all times.
10. Nothing in the top bar overlaps or is cut off at 1440 and 1100 pixels wide. At 390 it wraps the way it does today.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests on the page's text that fail without the change: the page has no left column and no Wall control; the Needs you button, its panel and + New ticket sit in the top bar; the page is still one file that loads nothing from elsewhere.
- The mission control README's "What you see" section matches the new page.
- In the report: for each step above, whether it was seen in a browser or only read from the code. The build sandbox cannot start a browser, so say plainly what nobody has looked at.

## Known
- The person asked for this by voice on 2026-12-19: the left side with New ticket and Needs you should go, it should show up as a drop-down notification on the nav bar, the page should make better use of the space and "should just be the wall", so the Wall button can go too.
- In the same request the person said they do not like that the details at the bottom disappear when the Wall button is clicked. So the status line at the bottom stays visible. ACH-2 replaces the Details drawer; leave it working here.
- An existing test lists words the page must contain, and "Wall" is one of them. Removing the Wall button is the purpose of this ticket, so that expectation changes with it. That is not editing a test to get past a gate.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.
- The page refreshes in place every five seconds and must not lose the scroll position, an open ticket, a half-written note or the form.
- The demo home is the way to look at the page without a real project; the mission control README says how to start it.

## Constraints
- No new dependency. The page stays one file.
- No change to what the server answers.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
