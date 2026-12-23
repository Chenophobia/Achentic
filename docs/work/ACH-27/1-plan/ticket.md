# Mission control on an iPhone: the wall becomes one column and the four places move to a bar at the bottom

Short name: Phone layout
In one sentence: Mission control now fits an iPhone: the wall is one column and the four places are a bar at the bottom.
Version: minor

## Goal
The owner opens mission control on an iPhone over Tailscale. Asked on 2026-12-21: "make sure everything is working, all is responsive, and looks good." An audit of the live page at 390x844 and 844x390 found the faults listed under Known. This ticket gives the page a real phone layout, upright and sideways. Two tickets follow it: one for what a finger needs (back gesture, reasons, long blocks), one for tablets. Leave what they cover alone, and change nothing above the phone sizes except where a done-check says "at every size".

## The design, decided
The look stays: the same dark ground, the gold, the typeface, the mine. What changes on a phone is the shape.
- The phone layout applies when the screen is at most 600px wide, or at most 500px high (a phone on its side). Above that, today's rules stay as they are.
- The wall becomes a shaft. A phone held upright is tall and narrow, so the six chambers that stand side by side on a wide screen are stacked as levels: Plan at the surface, then Design, Build, Test, Deploy, and Done at the bottom as the vault with its gold bars. One rail runs down the left edge, as the cart rail runs along the bottom today, with one lamp per level. A level's lamp is lit when it holds tickets. A level that holds nothing is one short row with its name and a zero, so six empty levels cost less than one screen together. Tickets hang off their level as cards as wide as the screen. The page scrolls down and never sideways. The shaft is the one bold thing; keep everything around it quiet, and add no decoration that carries no information.
- A bar pinned to the bottom of the screen holds the four places: Wall, Needs you (with its count), Overview, All tickets. On phones it replaces the three buttons in the top bar and the money strip. Needs you becomes a full view like the other three, with the same rows as today's drop-down and the same words when it is empty. Every figure of the money strip must be readable in Overview; add what is missing there.
- The top bar is one row: the name, how many are working, and the "?" for the legend. The project tabs sit under it and scroll sideways when they do not fit. The role census is not pinned: it scrolls away with the page.
- A ticket opens as a full screen: its id, project, status and the close button stay pinned at the top. Its actions are full-size buttons, and stay pinned at the bottom edge whenever at least one of them can be used.
- Names stay the same everywhere: the bar says "Wall", "Needs you", "Overview", "All tickets", and each view's heading says the same word.

## Done-check (must be able to pass or fail)
1. A flow can name its own screen sizes, and can ask for touch (mobile on, touch events on, so `pointer: coarse` and `hover: none` match). A new flow `phone` in `tools/verify/flows.mjs` runs on the made-up home at 375x667, 390x844, 430x932, 667x375, 844x390 and 932x430 with touch on. It starts one server and one page and changes the size in place. It visits: the wall with All chosen, the wall with one project chosen, Needs you, the legend, Overview, All tickets, a ticket in progress with a live log, a ticket that waits for a decision, and a merged ticket. It saves one screenshot per view and size as `.verify-evidence/phone-<width>x<height>-<view>.png`.
2. A helper `layoutSound` is called in every view of that flow and asserts:
   - the document does not scroll sideways, and no visible element reaches past the left or right edge of the screen unless it is inside the project tabs or the census, the only two sideways scrollers;
   - no two controls overlap, and no text overlaps other text;
   - no text is cut off: no element hides text wider than its box, except a one-line or clamped title that ends in an ellipsis and is shown in full in the opened ticket;
   - no word is broken in the middle: project names and ticket titles wrap at spaces and hyphens only (the made-up home must hold a project named like "Learn-Japanese-Anki" and a title of twelve words or more);
   - every control (button, link, tab, card, gold bar, row that opens something) is at least 44 by 44 CSS pixels;
   - no text is smaller than 12px, and ticket titles and running text are at least 15px;
   - every text field has a font size of at least 16px (Safari zooms the whole page when a smaller field gets the focus).
3. The wall: the six levels come in the order Plan, Design, Build, Test, Deploy, Done from top to bottom; a level without tickets is at most 48px high; a level with tickets shows each one as a card whose width is the screen's minus the margins, with its id, its title in full on up to three lines, its project when All is chosen, its status, its running time and its role marks; Done groups its gold bars by project with the count and the cost as today, at least three bars to a row at 375px, and "+N earlier" opens the rest in place. The wall scrolls down only.
4. Pinned parts: the top bar, the tabs and the bottom bar together take at most 22% of the screen's height upright and at most 40% sideways, at every size of the flow. The bottom bar marks the current place, shows the Needs you count, and uses the same gold emphasis as today's button when the count is above zero.
5. Safe areas: the viewport tag gets `viewport-fit=cover`; the bottom bar and every pinned bottom edge add `env(safe-area-inset-bottom)`, and sideways the content keeps clear of the notch with `env(safe-area-inset-left)` and `env(safe-area-inset-right)`. A test reads the page's styles for these, since an emulated screen has no notch.
6. Overview, All tickets and Needs you end above the bottom bar: scrolled to the end, the last line of each is fully visible. All three are fully opaque at every size.
7. All tickets on a phone is a list, not a table: per ticket its id, title, project and status, and under them its phase, tries, cost and when it was updated. Tapping a row opens the ticket. The order and the heading stay as today.
8. A ticket on a phone: the header is pinned as described; the actions are buttons at least 44px high, in one row or two by two, never wider than the screen, pinned at the bottom whenever at least one can be used; nothing of the ticket's text is hidden behind a pinned part when scrolled to the end. In the Live list and in Activity the time never touches the text after it, also with a twelve-hour clock ("09:50 AM").
9. Safari details, at every size: `-webkit-text-size-adjust: 100%`; nothing that must fit the visible screen is sized in `vh` (use `dvh` with a `vh` line before it as the fallback, or percentages); a `theme-color` meta tag with the page's ground colour; reduced motion is still respected; keyboard focus stays visible.
10. Wide screens are unchanged: the existing flows stay green at 1440 and 1100. At 390 they stay green too; where one of them asserted the old phone layout (chambers scrolled sideways, buttons in the top bar, the drop-down), move the assertion to the new layout and keep what the flow is there to prove.
11. The whole check (`node tools/verify/drive.mjs all`) stays under seven minutes on this machine. The report says how long it took before and after.
12. By eye, from the screenshots of done-check 1 at 390x844 and 844x390: the levels read as one shaft with its rail and lamps, the cards are easy to tell apart, nothing looks squeezed or lost, and the page is recognisably the same mission control as at 1440. The verifier opens these screenshots and says what it saw.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with the new flow passing at the six sizes.
- The report names each fault under Known and what became of it.
- In the report: anything that was only reasoned about, above all what a real iPhone does differently from an emulated screen (the bars that hide, the notch, the home indicator). Nobody has checked this on a real iPhone or in the iOS Simulator; say so in `docs/05-unverified.md`.

## Known
- You cannot start a browser in the sandbox. Write the page and the flow from the code, and expect the orchestrator's run of the check to send the ticket back with what really happened. When it does, open the screenshots in `.verify-evidence/` first: they are the only way you can see your own work. Look at them before you change anything.
- The page is `mission-control/public/index.html`. It has two small-screen rules today, `@media (max-width:1250px)` and `@media (max-width:820px)`. The second one makes the wall a strip 900px wide and 620px high that scrolls sideways.
- Measured on the live page at 390x844: the top bar is 148px and the tabs 39px, both pinned (187px, 28% of the 664px that Safari shows with its bars out). Buttons are 30px high, tabs 26px, gold bars 59 by 26, "+20 earlier" 19px, the close button 30 by 30. The fields `#dnote` and `#l-token` are 13px. Overview and All tickets are `position: fixed` down to the screen's edge and end under the strip (last row's bottom at 820, the strip's top at 807); their ground is `rgba(13,11,8,.98)`, so the wall shows through. All tickets is a nine-column table 939px wide. The Live list shows "09:50 AMbuilder" with a twelve-hour clock.
- At 844x390 the page gets the wide layout: the census icons and counts overlap, the wall is 283px high, cards are cut, and "Achentic" breaks as "Achen tic".
- The check drives every flow at 1440, 1100 and 390 wide (`WIDTHS` in `tools/verify/flows.mjs`); `setViewport` in `tools/verify/lib/cdp.mjs` switches `mobile` on only at 390 and never switches touch on. The made-up home is `mission-control/test/support/demo-home.mjs`.
- The check has ten minutes in all and took four and a half before this ticket.
- Do not start mission control yourself. The harness starts its own on its own port with a made-up home.
- If the frontend-design skill is available to you, read it before you write the styles. The palette and the typeface are settled; the shape is what this ticket designs.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-27`. Do not push.
