# Mission control with a finger and on an iPad: nothing needs a mouse, and the wall fills the screen at every size

Depends on: ACH-28
Short name: Touch and iPad
In one sentence: Mission control now fills an iPad's screen, and everything on it works with a finger.
Version: minor

## Goal
Mission control must work and look right on an iPad, upright and sideways, and with a finger at every size. ACH-27 did the phone layout and ACH-28 made a ticket open in a pop-up. This ticket covers every size between a phone and a wide screen, and what a touch screen needs anywhere. It is the second half of one result, mission control works on iPhone and iPad, and is a ticket apart from ACH-27 only because the whole was too big to build and check in one go: the phone half alone took five tries. The faults under Known were found on the live page on 2026-12-21. Two faults that ACH-27 left when a phone is held sideways belong to this ticket too: they were measured on ACH-27's branch on 2026-12-22 and are the last bullets under Known.

## The design, decided
- From 601px wide (and more than 500px high) up to 1250px the page is the wall as on a wide screen: six chambers side by side, the top bar, the tabs, the money strip. No shaft here; a tablet is wide enough for the chambers.
- The wall always fills the screen: the six chambers share the full width and the full height between the tabs and the strip, at every size. Nothing scrolls sideways.
- A ticket opens in ACH-28's pop-up at these sizes too. This ticket builds no other way to show a ticket.
- The top bar never garbles. Role names are either written in full or left out together below a width, so the census shows marks and counts only; a name is never cut to a letter and dots. The marks and counts never overlap. With names left out, a tap on a mark says which role it is.

## Done-check (must be able to pass or fail)
1. A new flow `tablet` in `tools/verify/flows.mjs` runs on the made-up home with touch on at 744x1133, 820x1180, 834x1194, 1024x1366, 1133x744, 1180x820 and 1366x1024, one server and one page, the size changed in place. It visits the wall with All chosen, the wall with one project chosen, the wall with a ticket open, Needs you, the legend, Overview and All tickets, calls `layoutSound` in each, and saves a screenshot per view and size as `.verify-evidence/tablet-<width>x<height>-<view>.png`. It collects every failed assertion and fails once at the end with the whole list.
2. At every one of these sizes the wall's six chambers are all fully visible without scrolling, share the width evenly with Done allowed to be wider, and reach from under the tabs down to the strip. The page has no empty band below the strip and no scroll of its own.
3. No word is broken in the middle anywhere at these sizes: project names in Done and in the tabs and ticket titles on cards wrap at spaces and hyphens only, and a card shows at least two lines of its title. "Achentic" is never split; "Learn-Japanese-Anki" breaks only after a hyphen.
4. The census at every one of these sizes: no mark or count overlaps another, and no name ends in dots. Where names are left out, each mark has an accessible name and a tap shows the role's name.
5. All tickets shows every column at 1024 wide and above without scrolling sideways. Below that it drops columns in this order: crew now, tries, phase. What it drops is still in the opened ticket. Overview shows its project cards two to a row from 744 wide when there are two or more projects.
6. Turning the device: the flow changes from 820x1180 to 1180x820 and back with a ticket open, and the ticket stays open with its scroll position kept.
7. Nothing needs a mouse. Everything the page shows only on hover or in a `title` tooltip today is written on the page or opens on a tap when the screen has no hover: a card's last action, the full name behind a shortened role name, the meaning of a role mark. The legend no longer says "Hover a card" on such a screen. The report lists every `title` attribute the page had and what became of each.
8. Touch size at every size: whenever the pointer is coarse, every control is at least 44 by 44 CSS pixels, also on a tablet and on a wide touch screen (the flow also runs the wall, an open ticket and All tickets at 1440x900 with touch on). With a fine pointer the wide layout keeps today's sizes.
9. Touch feedback: a tapped control shows its pressed state, Safari's grey tap flash is replaced by the page's own, and a double tap on a control does not zoom the page (`touch-action: manipulation` on controls).
10. But for step 13, the phone sizes and the wide sizes are unchanged: the flows `phone`, `ticket-popup`, `needs-you-open` and all earlier flows stay green.
11. The whole check stays under twelve minutes on this machine. The report says how long it took. If it would not, say so in the report and make the tablet flow visit fewer views at the middle sizes, never fewer sizes.
12. By eye, from the screenshots at 820x1180 and 1180x820: the wall uses the whole screen, a card's title can be read, and nothing looks squeezed. The verifier opens these screenshots and says what it saw.
13. A phone held sideways, proved in the `phone` flow at 667x375 and 844x390 and still true at the four upright phone sizes. (a) With Needs you, Overview or All tickets open, the view reaches down to the top edge of the bottom bar. This was fixed on 2026-12-22 and `reachesBottomBar` in `tools/verify/lib/layout.mjs` asserts it in the `phone` flow: it stays green, and the `tablet` flow does not need it, a tablet has no bottom bar. (b) The open legend lies wholly between the bottom of the tabs and the top of the bottom bar, scrolls inside itself when it is longer than that, and its last row can be scrolled into view. (c) The "Needs you" notice meets no button, no tab and not the bottom bar, with a ticket open and with none open. (b) and (c) are each their own assertion in `tools/verify/lib/layout.mjs` or the flow, and each fails on the page as it was on 2026-12-22.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with the new flow passing at the seven sizes.
- The report names each fault under Known and what became of it.
- In the report: anything that was only reasoned about. Nobody has checked this on a real iPad; say so in `docs/05-unverified.md`.

## Known
- You cannot start a browser in the sandbox. Expect the orchestrator's run of the check to send the ticket back with what really happened, and open the screenshots in `.verify-evidence/` first when it does. Do not start mission control yourself; the harness starts its own. If your instructions say how to have the check run while you build, use that before you commit.
- At 820x1180 and below, the rule `@media (max-width:820px)` of 2026-12-21 set the wall to 620px high and 900px wide: 375px of the screen stayed empty under the strip and the Done chamber was cut off. ACH-27 changed the rules for phones; read what it left for these sizes first.
- At 1180x820 the page is mostly right. Done breaks "Achenti c" and "Learn-Japane se-Anki", and role names are cut to "Docum..." and "Auto ch...". At 834x1194 the census read "D... R... D...".
- The page had about twenty `title` attributes on 2026-12-21.
- Fixed already, on 2026-12-22, so do not look for them: a phone view ended 15px above the bottom bar and the wall showed through (the view's bottom was set for a bar 60px high, the bar is 45px), and at 744 and 820 wide the phone's row of roles `#census-m` showed as a list 602px tall between the tabs and the wall, because nothing hid it outside the phone rule.
- Measured on ACH-27's branch on 2026-12-22 with a phone held sideways, the legend: at 667x375 `#legendp` was fixed from y=54 to y=547, 491px tall with no max-height, on a screen 375px high whose bottom bar begins at y=330. It covered the right half of the bar and its lower rows could not be reached.
- Same day, the notice: `#nynotice` is placed above the bottom bar's Needs you button, which is right on the wall. With a ticket open at 390x844 it lay on the top edge of the pinned action row and touched its buttons, and at 667x375 it hung in the middle of the ticket. ACH-28 changed the ticket's screen after that: read what it left before you decide where the notice goes while a ticket is open.
- Since ACH-27 the text check in `tools/verify/lib/layout.mjs` compares two texts only inside one named view and leaves `<pre>` out. It does not see a floating layer that lies over a control. Do not widen it to floating layers again: that reported forty pairs that were no faults. Step 13 (b) and (c) get their own assertions.
- The check has twenty minutes in all.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-29`. Do not push.
