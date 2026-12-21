# Mission control works with a finger: back closes what is open, reasons are written out, nothing needs a mouse

Depends on: ACH-27

## Goal
The ticket before this one gave mission control its phone layout. This one makes it behave on a touch screen, at every size: a phone, a tablet, and a wide screen with a touch display. The faults under Known were found on the live page on 2026-12-21.

## Done-check (must be able to pass or fail)
1. Back, at every size. Opening a ticket, Needs you (where it is a view), Overview or All tickets adds one entry to the browser's history, and going back closes it and shows what was there before, with the scroll position of the wall kept. Going back with nothing open leaves the page as it always did. Choosing another project tab replaces the entry and adds none. Closing with the close button goes back one entry and does not add one, so back never reopens what was just closed.
2. The address names what is open: `#Achentic`, `#Achentic/ACH-25`, `#/overview`, `#/tickets`, `#/needs-you`. Opening such an address shows that view, and a ticket's address chooses its project. An address that names a ticket that does not exist shows the wall and one plain line that says so.
3. ACH-23 still holds: after the page reloads itself for an update it shows the same project and the same open ticket, and adds no history entry.
4. Reasons are on the page. When Merge, Send back, Reject or Preview cannot be used, the reason is written under the actions in words, once per reason, and no longer lives only in a tooltip. When none of the four can be used, one line says why and the row of dead buttons is not pinned.
5. Nothing needs a mouse. Everything the page shows only on hover or in a `title` tooltip today is written on the page or opens on a tap when the screen has no hover: a card's last action, the full name behind a shortened role name, the meaning of a role mark. The legend no longer says "Hover a card" on such a screen. List in the report every `title` attribute the page had and what became of each.
6. Long blocks. The ticket text, the design note, the report and the verdict show their first twelve lines and a control "Show all" that opens the block in full and then reads "Show less". No block scrolls inside the scrolling ticket any more, at any size. The Live list keeps its own short scroll, since it grows by itself, and "Jump to newest" never covers a heading.
7. The note field. With Send back or Reject chosen, the field and its confirm and cancel buttons are fully visible at 390x400, which is what is left of the screen with the keyboard out, and the field has the focus. A test shrinks the screen to that size.
8. Touch size at every size: whenever the pointer is coarse, every control is at least 44 by 44 CSS pixels, also on a tablet and on a wide touch screen. With a fine pointer the wide layout keeps today's sizes.
9. Touch feedback: a tapped control shows its pressed state, the grey tap flash of Safari is replaced by the page's own, and a double tap on a control does not zoom the page (`touch-action: manipulation` on controls).
10. A new flow `touch` in `tools/verify/flows.mjs` proves 1 to 9 on the made-up home at 390x844 with touch on and at 1440x900 without, using real history calls (`history.back()`), not by calling the page's own functions. It uses `layoutSound` from the phone flow in every state it reaches. The existing flows stay green.
11. The whole check stays under eight minutes on this machine. The report says how long it took.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with the new flow passing.
- In the report: anything that was only reasoned about, above all the swipe from the screen's edge and the keyboard on a real iPhone, which an emulated screen does not have. Add it to `docs/05-unverified.md`.

## Known
- You cannot start a browser in the sandbox. Expect the orchestrator's run of the check to send the ticket back with what really happened, and open the screenshots in `.verify-evidence/` first when it does.
- The page keeps its place with `history.replaceState` only (around line 1114 of `mission-control/public/index.html`), listens to `hashchange`, and uses `sessionStorage` to reopen a ticket after a reload. Overview sets `#/overview`; a ticket and All tickets set nothing. From an open ticket, back leaves mission control.
- Merge's and Preview's reasons are in `title` attributes; Send back and Reject have none. The page has about twenty `title` attributes.
- The ticket text is a `pre` 318px high with 3683px of text inside the scrolling ticket.
- `#dnote` is the note field.
- Do not start mission control yourself. The harness starts its own.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-28`. Do not push.
