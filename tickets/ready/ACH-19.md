# A project's name is not cut short in the Done chamber

Depends on: ACH-17

## Goal
In the Done chamber each group shows its project's whole name. Today the name shares one line with the count and the cost and is cut to "Learn-Japan…" on a wide screen, and to "Ac…" and "L…" while a ticket's panel is open.

## Done-check (must be able to pass or fail)
1. With a project titled "Learn-Japanese-Anki" the group's heading shows the whole name at 1440 px, at 1100 px and at 390 px, with a ticket's panel closed and with it open at 1440 px and 1100 px.
2. The count and the cost ("11 finished · $212.50") stay visible in every one of those cases, on the name's line when there is room and on a line of their own when there is not.
3. A name too long for the chamber's width even on its own line (40 characters without a space) wraps or ends in "…" inside the chamber, pushes nothing out of it, and its whole text is in the element's tooltip.
4. The bars, "+N earlier" and the top line of the chamber are unchanged.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check after the build, with a flow for steps 1 to 3 at the three widths.
- In the report: anything that was only reasoned about.

## Known
- Seen by hand on 2026-12-20 on the Mac mini's real data, on the commit that merged ACH-9.
- The group heading comes from ACH-6. The title comes from ACH-9 (`app.title ?? app.name`).

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-19`. Do not push.
