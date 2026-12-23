# In a ticket's pop-up the Preview button looks like a button and shows the finished state, and the review checklist fits

Short name: Pop-up finish
In one sentence: In a ticket's pop-up the Preview button now looks like a button and always shows the finished state, and the review checklist fits the pop-up.
Version: fix
Preview: /#learn-japanese/LJA-1

## Goal
ACH-28 made a ticket open in a large pop-up. A look at the live page right after it went live, on 2026-12-23, found four things in that pop-up that are not right yet. They are one ticket because they are one result: the pop-up ACH-28 built is finished. What a touch screen needs between a phone and a wide screen is ACH-29's and is not repeated here.

## The design, decided
- The pop-up's action is a button the size of its label: gold, the label in its middle, not underlined, under the title with its left edge on the title's left edge. One button never stretches across the pop-up. On a phone it stays the row at the bottom, as wide as the screen.
- The review checklist is a table that fits its column: the check's name with its reason under it on the left, wrapping onto as many lines as it needs, and the mark on the right, always whole.

## Done-check (must be able to pass or fail)
1. The Preview button looks like a button. In the flow `ticket-popup`, on a finished ticket at every size the flow runs: the label is not underlined, and the middle of the label is within 1px of the middle of the button, across and down. Wider than 600px and higher than 500px, the button is no wider than its label and padding need, at most 280px, and its left edge is the title's left edge. On a phone it is the full-width row at the bottom, 44px high, as today. "Try again" on a blocked ticket has the same sizes.
2. Nothing inside an open ticket reaches past the pop-up. The made-up home gets a finished ticket whose review checklist has at least 30 rows, one of them with a reason longer than 200 characters. With that ticket open at every size of `ticket-popup`: no element inside the pop-up's scrolling body has its right edge beyond the body's right edge, the body's scroll width equals its client width, every row's mark lies whole inside the body, and the long reason takes more than one line. All tickets keeps each row on one line, as today.
3. The uptime strip in Overview looks as it did. The flows that cover Overview stay green, and the report holds a picture of Overview at 1440x900 from before the change and one from after; the verifier opens both and says whether the strip is the same.
4. Preview shows the finished state. When a preview of a ticket is already running at another commit than the one its Preview button stands for now (the tip of its branch while it waits for you or is blocked, its merge once it is merged), pressing Preview starts the preview again at that commit. When it runs at that very commit it opens at once, as today. A test on the server's answer for both cases, and the `preview` flow shows the first case: a preview started while the ticket was blocked, the ticket then merged, Preview pressed, and the preview that opens is at the merge's commit.
5. A phone, measured in `ticket-popup` at 390x844 on a finished ticket and on one being built: under the title is one rule, not two with an empty band between them; and the body's free room at its end is the height of the action row when the ticket has a button, and no more than 24px plus the safe area when it has none.
6. `needs-you-open` really has a blocked ticket in each of two projects. After it changes the made-up home it waits for the second project's ticket to be in the list, clicks it and shows that the pop-up opened that ticket. It does not wait for a count that is already reached when the page loads.
7. Every earlier flow stays green, and the whole check stays under ten minutes on this machine. The report says how long it took.
8. By eye: the verifier opens the screenshots of the finished ticket at 1440x900 and at 390x844, and of its review checklist at both sizes, and says what it saw.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The whole check's output, with the flows above failing on the page as it is today: done-checks 1, 2, 4 and 5 each fail before the change.
- The screenshots named in done-checks 3 and 8.

## Known
- All of this was measured on the live page with a headless browser at 375x667, 390x844, 844x390, 744x1133, 820x1180, 834x1194, 1180x820 and 1440x900. Everything else ACH-28 promised held at every size: the pop-up opens from the wall, All tickets, Needs you and Overview, closes with the cross, with Escape and with the browser's back, the wall keeps its width, and Merge, Send back and Reject are gone.
- The Preview button is a link that wears the button's look. Measured: its label is underlined and sits in the top left corner; at 1440x900 it is 1078px wide and 30px high, across the whole pop-up; at 390x844 it is 366px by 44px with the label in the top left corner. "Try again" is a real button and its label is in the middle, but it is 1078px wide too.
- The review checklist, measured on ACH-28's own ticket with 73 rows: the table is 1090px wide in a column of 678px at 1440x900, and 1185px wide in a column of 323px at 390x844. The body does not scroll sideways, so at 1440 wide a mark shows as "✓ p", and on a phone no mark and no end of a reason can be seen. Measured on the table: it is laid out as a flexible row, not as a table, and its cells do not wrap. Two different things on the page share the name `checks`, this table and the uptime strip in Overview, and the rule that keeps a row of All tickets on one line is written for every table cell on the page. It has been so since 2026-12-18; the drawer cut the table off the same way.
- Preview: on 2026-12-22 a preview of ACH-28 was started while it was blocked. After ACH-28 merged, Preview on the finished ticket opened that old preview at once, at the earlier commit: a running preview of the same ticket counts as showing it, whatever its commit. After the preview was stopped, pressing Preview showed the waiting page and then the merged state, as it should.
- A phone at 390x844: the pinned head ends at 113px with a rule, and the head's box ends at 130px with a second rule, with nothing between them. The body keeps 132px free at its end, the height of the old row of three buttons with its note field; the row is 65px high now and is only there when the ticket has a button.
- `needs-you-open` as merged: its first wait, for four needs, is already true when the page loads, because the made-up home starts with five. The flow is over in 350ms, before the page has taken in the change to the home, which takes about five seconds, and the second project's blocked ticket is never in the list while it runs. Tried on the merged page by hand on 2026-12-23: with a wait for that ticket's own item and a click on it, the flow passes at all three widths, so the page is right and only the flow is weak.
- The close button on a touch screen wider than a phone is 30px by 30px. That is ACH-29's, done-check 8 there, not this ticket's.
- ACH-29 is being built at the same time and changes the same page. If this branch then has to be joined with the base by hand, ACH-29's sizes for a touch screen win, and what is listed here is kept.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-44`. Do not push.
