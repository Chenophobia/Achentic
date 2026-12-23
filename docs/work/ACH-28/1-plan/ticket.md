# A ticket opens in a large pop-up with one Preview button that works once it is finished; Merge, Send back and Reject go; Needs you opens the right thing

Depends on: ACH-27, ACH-38
Short name: Ticket pop-up
In one sentence: A ticket now opens in a large pop-up with one Preview button once it is finished, and Merge, Send back and Reject are gone.
Version: major

## Goal
The owner on 2026-12-21, about opening a ticket in mission control and acting on it: the Preview button cannot be clicked on a finished ticket; Merge, Send back and Reject are never used because everything merges by itself, so they go; an item in Needs you opens the wrong ticket; and a ticket should open in a large pop-up in the middle of the screen instead of the drawer on the right, with room to see clearly what is being done. All of it is one ticket because it is one result: opening a ticket and acting on it works the way the owner wants. The faults under Known were reproduced on the live page that day.

## The design, decided
- The pop-up. A click or a tap on a ticket anywhere (a card on the wall, a bar in Done, a row in All tickets, an item in Needs you, a ticket named in Overview) opens it in a pop-up in the middle of the screen, over the dimmed wall. The drawer on the right is gone, and with it everything that made room for it: the wall keeps its full width whatever is open.
  - Size: the screen's width minus 24px on each side, at most 1120px; the screen's height (in `dvh`) minus 24px above and below, at most 920px.
  - Head, pinned: id, project, status, title, the close button, and the ticket's one action when it has one. Only the body under it scrolls.
  - Body, from 900px of pop-up width: two columns. Left, about two thirds: what is being done, which is "Working on it now" with the live list while the ticket is being built, then the phase story. Right, about one third: the facts (phase, updated, cost, tries), the verdict, the pull request, who worked on it earlier. Narrower than 900px: one column, the facts first.
  - On a phone, as ACH-27 defines a phone, the ticket fills the screen the way ACH-27 built it. Its pinned row of actions holds the one action, or is not there.
  - It closes with the close button, with Escape, with a click on the dimmed wall and with back. The wall does not scroll while it is open and is where it was afterwards. The focus moves into the pop-up, stays inside it, and returns to what opened it. It is a `dialog`, modal, named by the ticket's title.
  - It looks like the same page: today's dark surface and gold line, no new colour. At most one short opening motion, none when the reader asks for reduced motion.
- The buttons.
  - Merge, Send back and Reject are gone from the ticket, from Needs you and from the phone's action row, in every state, and the note field with them. Their code in the page goes, and so do the server routes nothing else uses. The orchestrator's own commands stay as they are.
  - Preview shows only on a finished ticket (merged or done), as the one gold button in the head. It opens the preview of the state right after this ticket's change, on the screen the ticket changed. A ticket that is not finished has no Preview, not even a switched-off one. The link "Preview the state right after this change" at the bottom of the ticket goes; it is this button now. In a project without a preview the button is not shown and one line among the facts says no preview is set up and where to read how.
  - A blocked ticket has one button, "Try again", in the head and on its Needs you item. It does what Send back did (the ticket continues on its branch), with a note that may stay empty.
  - A ticket that waits for a decision, which only happens with automatic merging switched off, shows one line with the command to run. No button.
  - Nowhere in a ticket is there a switched-off button: a button is there and works, or it is not there.
- The screen a ticket changed. A ticket may hold the line `Preview: <path>`, written like `Depends on:`, for example `Preview: /talk` or `Preview: #/overview`. Mission control reads it from the ticket's text and opens the preview at that path. Without the line the preview opens the home page and the button reads "Preview (home page)".
- Needs you. Every item opens what its text names. A ticket's item opens that ticket. "Run stopped" and a new error are not tickets: they open Overview at that project and never a ticket.

## Done-check (must be able to pass or fail)
1. Opening: from each of the five places a ticket can be opened, the pop-up shows that ticket, at 1440x900, 1100x800, 820x1180 and 1180x820. The wall's width with the pop-up open equals its width with it closed, to the pixel. The pop-up keeps its 24px margins, never leaves the screen, and nothing in it scrolls sideways.
2. The two columns are there from 900px of pop-up width and one column below it. With a ticket that is being built, the live list is in view without scrolling at 1440x900.
3. Closing: the close button, Escape, a click on the dimmed wall and `history.back()` each close it, the wall's scroll position is what it was, and the focus is back on what opened it. Tab from the last control goes to the first one inside.
4. Back and the address. Opening a ticket, Overview or All tickets adds one entry to the browser's history, and back closes it. Closing with the close button goes back one entry and adds none, so back never reopens what was just closed. Choosing another project tab replaces the entry. The address names what is open: `#Achentic`, `#Achentic/ACH-25`, `#/overview`, `#/tickets`. Opening such an address shows that view, a ticket's address chooses its project and opens the pop-up, and a ticket that does not exist gives the wall and one plain line that says so.
5. ACH-23 still holds: after the page reloads itself for an update it shows the same project and the same open ticket and adds no history entry.
6. The words Merge, Send back and Reject appear on no control of the page in any state of the made-up home, and `#dnote` is gone. The report lists the page functions and server routes that were removed, and a test shows a removed route answers 404.
7. Preview: a finished ticket of a project with a preview shows the one button, enabled, at least 44px high on a phone, inside the first screen without scrolling. A ticket that is planned, being built, being tested, in its pull request or blocked shows no control with the word Preview. The old link at the bottom is gone.
8. The screen: for a ticket whose text holds `Preview: /talk`, the button's address ends with that path after the preview's own address, and the page that waits for the preview to start goes on to that path. Without the line it goes to the home page and the button reads "Preview (home page)". Both ticket templates gain the optional line with one sentence on it.
9. Try again: a blocked ticket shows the button in the head and on its Needs you item, and pressing it records the same decision Send back recorded, with the note when one was written. No other state shows it.
10. Needs you opens the right thing. A new flow `needs-you-open` runs on a made-up home that has a blocked ticket in each of two projects, a stopped run and a new error. It clicks every item and shows: a ticket's item opens the pop-up with that ticket's id; the stopped run and the error open Overview, and no ticket is shown, also when another ticket was open before. Then, with the list open, the home changes so that the first item leaves the list, and after the page has taken that in a click on what is now the first item opens the ticket that item names.
11. Long blocks: the ticket text, the design note, the report and the verdict show their first twelve lines and a control "Show all" that opens the block in full and then reads "Show less". No block scrolls inside the scrolling ticket. The Live list keeps its own short scroll, and "Jump to newest" never covers a heading.
12. A new flow `ticket-popup` proves 1 to 9 and 11 with real clicks and real history calls, saves `.verify-evidence/popup-<width>x<height>-<state>.png` for a ticket being built, a blocked one and a finished one at the four sizes of step 1 and at 390x844, and calls `layoutSound` in each. Like the phone flow, it collects every failed assertion and fails once at the end with the whole list. The flows that looked at the drawer or at the removed buttons are changed to the new screen, and every flow is green.
13. By eye, from the screenshots at 1440x900 and 820x1180: the pop-up reads as part of the same page, what is being done has the most room, and a finished ticket's Preview button is the first thing the eye lands on after the title. The verifier opens these screenshots and says what it saw.
14. The whole check stays under ten minutes on this machine. The report says how long it took.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with the two new flows passing.
- In the report: each fault under Known and what became of it, and anything that was only reasoned about (a real iPhone's swipe from the edge, a real iPad). Add those to `docs/05-unverified.md`.

## Known
- Waits for ACH-38 as well as ACH-27. A builder cannot open a browser where it works, so on a page ticket every look at the page costs a whole try: ACH-27 needed ten. With ACH-38 the builder can have the project's check run in a real browser while it builds and read the result and the screenshots. Use that before you say you are done.
- You cannot start a browser in the sandbox. Expect the orchestrator's run of the check to send the ticket back with what really happened, and open the screenshots in `.verify-evidence/` first when it does. Do not start mission control yourself; the harness starts its own.
- Seen on the live page on 2026-12-21, on a computer and at 390x844, with finished tickets of both projects (ACH-24, LJA-20, LJA-23): the ticket shows Merge, Send back, Reject and Preview at the top, all four switched off. Preview's reason, "A preview can be started when the ticket waits for your decision", is in a tooltip. The link that does work, "Preview the state right after this change", is 26px high and between 4,400 and 4,800px down the ticket. Both projects' preview addresses answered; the link itself was not pressed that day.
- Seen the same day on the made-up home: a click on a "Run stopped" item in Needs you opens the drawer with no ticket chosen. With nothing open before, the drawer is empty; with LJA-2 open before, it went on showing LJA-2 although the item belonged to another project. The click handler of the list hands the item's ticket key to the function that opens a ticket, and a stopped run has none. Items of tickets opened the right ticket in that try; the last part of step 10 covers a list that changes while it is open, which was not tried.
- The address: on load the page takes the project and Overview from the address and nothing else, so `#Achentic/ACH-24` chooses the project and opens no ticket. The page keeps its place with `history.replaceState` only, so back from an open ticket leaves mission control. It uses `sessionStorage` to reopen a ticket after a reload.
- With a ticket open at 834x1194 the drawer left the wall 466px wide. The pop-up ends that.
- The ticket text is a `pre` 318px high with 3,683px of text inside the scrolling ticket.
- ACH-27 gave the phone its ticket screen with a pinned row for four actions.
- The check has twenty minutes in all.
- Why this is one ticket and not four: the owner asked for it, and the four parts are one result, opening a ticket and acting on it.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-28`. Do not push.
