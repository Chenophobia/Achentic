# Mission control on an iPad: the wall fills the screen and a ticket opens over it

Depends on: ACH-28

## Goal
Mission control must work and look right on an iPad, upright and sideways. The two tickets before this one did the phone layout and what a finger needs. This one covers every size between a phone and a wide screen. The faults under Known were found on the live page on 2026-12-21.

## The design, decided
- From 601px wide (and more than 500px high) up to 1250px the page is the wall as on a wide screen: six chambers side by side, the top bar, the tabs, the money strip. No shaft here; a tablet is wide enough for the chambers.
- The wall always fills the screen: the six chambers share the full width and the full height between the tabs and the strip, at every size. Nothing scrolls sideways.
- A ticket never squeezes the wall. Wherever the wall would be left narrower than 720px beside the ticket, the ticket opens over the wall as a sheet from the right edge, at most 480px wide and never wider than 92% of the screen, with the wall dimmed behind it. A tap on the dimmed wall closes it, and so does back. From the width where 720px of wall remain beside it, the ticket stands beside the wall as today.
- The top bar never garbles. Role names are either written in full or left out together below a width, so the census shows marks and counts only; a name is never cut to a letter and dots. The marks and counts never overlap. With names left out, a tap on a mark says which role it is.

## Done-check (must be able to pass or fail)
1. A new flow `tablet` in `tools/verify/flows.mjs` runs on the made-up home with touch on at 744x1133, 820x1180, 834x1194, 1024x1366, 1133x744, 1180x820 and 1366x1024, one server and one page, the size changed in place. It visits the wall with All chosen, the wall with one project chosen, the wall with a ticket open, Needs you, the legend, Overview and All tickets, calls `layoutSound` in each, and saves a screenshot per view and size as `.verify-evidence/tablet-<width>x<height>-<view>.png`.
2. At every one of these sizes the wall's six chambers are all fully visible without scrolling, share the width evenly with Done allowed to be wider, and reach from under the tabs down to the strip. The page has no empty band below the strip and no scroll of its own.
3. The ticket: at 744, 820, 834 and 1024 wide it is a sheet over the wall as described, the wall behind it keeps its width to the pixel, a tap outside closes it, and the sheet's own scroll does not move the wall. At 1180 and 1366 wide it stands beside the wall and at least 720px of wall remain. In both forms `layoutSound` holds for the wall and for the ticket.
4. No word is broken in the middle anywhere at these sizes: project names in Done and in the tabs and ticket titles on cards wrap at spaces and hyphens only, and a card shows at least two lines of its title. "Achentic" is never split; "Learn-Japanese-Anki" breaks only after a hyphen.
5. The census at every one of these sizes: no mark or count overlaps another, and no name ends in dots. Where names are left out, each mark has an accessible name and a tap shows the role's name.
6. All tickets shows every column at 1024 wide and above without scrolling sideways. Below that it drops columns in this order: crew now, tries, phase. What it drops is still in the opened ticket. Overview shows its project cards two to a row from 744 wide when there are two or more projects.
7. Turning the device: the flow changes from 820x1180 to 1180x820 and back with a ticket open, and the ticket stays open, in the form that belongs to the size, with its scroll position kept.
8. The phone sizes and the wide sizes are unchanged: the flows `phone` and `touch` and all earlier flows stay green.
9. The whole check stays under nine minutes on this machine. The report says how long it took. If it would not, say so in the report and make the tablet flow visit fewer views at the middle sizes, never fewer sizes.
10. By eye, from the screenshots at 820x1180 and 1180x820: the wall uses the whole screen, a card's title can be read, the sheet looks like part of the same page, and nothing looks squeezed. The verifier opens these screenshots and says what it saw.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with the new flow passing at the seven sizes.
- The report names each fault under Known and what became of it.
- In the report: anything that was only reasoned about. Nobody has checked this on a real iPad; say so in `docs/05-unverified.md`.

## Known
- You cannot start a browser in the sandbox. Expect the orchestrator's run of the check to send the ticket back with what really happened, and open the screenshots in `.verify-evidence/` first when it does.
- At 820x1180 and below, today's rule `@media (max-width:820px)` sets the wall to 620px high and 900px wide: 375px of the screen stay empty under the strip and the Done chamber is cut off.
- At 834x1194 with a ticket open the side panel takes 368px and leaves the wall 466px: chambers 70px wide, a title reads "Nothi ng a...", Done reads "Ache ntic", the census reads "D... R... D...", and "Jump to newest" covers the heading "Phase story".
- At 1180x820 the page is mostly right. Done breaks "Achenti c" and "Learn-Japane se-Anki", and role names are cut to "Docum..." and "Auto ch...".
- The ticket before this one set the size of controls for coarse pointers and made back close an open ticket. Build on both.
- The check has ten minutes in all.
- Do not start mission control yourself. The harness starts its own.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-29`. Do not push.
