# ACH-28 report

## Bug fix round 2: the orchestrator's real-browser check, 6 of 43 flows failing
Real root cause, found by re-reading `openDetail()`'s `history.pushState` call character by
character: `` `#${hashFor(...)}` `` doubled the `#`, since `hashFor()` already returns a string
starting with `#`. The resulting hash (`##learn-japanese/LJA-2`) makes `location.hash.slice(1)`
keep one stray `#` glued to the app name (`#learn-japanese`), which matches no real project, so
`renderTabs()`'s own unknown-app guard then reset `S.app` to `''` — exactly the `reload` flow's
"found ''" failure. The other three flows that failed were `reload-guard`, throwing
`TypeError: Cannot set properties of null (setting 'value')`: it set `#dnote`'s value right after
`openLja2` resolves, but `#dnote` only exists once `loadDetail()`'s async fetch resolves and
`renderDetail()` draws it — the dialog itself opens synchronously, before that; added a `waitFor`
on `#dnote` existing. Fixed `openDetail()`'s pushState call to pass `hashFor(...)` directly, with
no extra `#`. Added a `history`/mutable-hash mock to `test/support/dom.mjs` (previously `location`
was a static object with no `pushState`/`replaceState` at all, so no unit test could have caught
this) and a regression test in `project-choice.test.mjs` asserting a single well-formed hash after
opening a ticket, and that a simulated reload from it recovers the same project. Verified with
`sh scripts/gates.sh` (green) and the full suite (422 passed, up from 421 — the new test); the
`reload`/`reload-guard` flows themselves still cannot run in this sandbox, so the fix is argued
from the corrected character-by-character trace and the new unit test, not re-run against a real
browser.

## Bug fix round 1: the orchestrator's real-browser check, 21 of 43 flows failing
Root cause: `tools/verify/flows.mjs` still asserted `document.body.classList.contains('has-detail')`
in every flow except `merging` (fixed last round) — a class the pop-up rewrite stopped setting,
since `<dialog>`'s own `.open` is now the source of truth. Every flow that opens a ticket therefore
waited 6s for a condition that can never become true again, timing out. `merging` passing in the
same real-browser run (it was the one flow already migrated to `.open`) was the evidence that the
dialog itself opens correctly and the bug was in the flows, not the page. Fixed by replacing every
`document.body.classList.contains('has-detail')` with `document.getElementById('detail').open`
across `flows.mjs`. Two further, related fixes found while reading each call site: the `preview`
flow still clicked a `[data-more]` toggle before a Needs-you card's Preview link — that toggle no
longer exists, since Preview is now always visible there, not hidden behind More; and `reloadGuard`
typed into `#dnote` on LJA-2, a `review`-status ticket, but `#dnote` only renders for a *blocked*
ticket now — switched it to LJA-5 (blocked) via a new `id` parameter on `openLja2`. Verified with
`sh scripts/gates.sh` (green) and the full `node --test` suite (421 passed); the browser flows
themselves still cannot run in this sandbox, so the fix is argued from code and the failing run's
own evidence (`merging` passing), not re-run here — flagged below.

## What changed
- `mission-control/public/index.html`: `#detail` is now a native `<dialog>`, centered, sized
  `min(100vw-48,1120)` by `min(100dvh-48,920)`, pinned head (id/project/status/title/close/one
  action) over a scrolling body with a two-column grid (`#dwork`/`#dfacts`) above 948px viewport
  width, one column (facts first) below it. Closes via the close button, Escape (`cancel` event,
  `preventDefault`ed, routed through history), a backdrop click (`event.target === dialog`) and
  `history.back()`. Opening pushes `#<app>/<ticket>`; Overview/All tickets push `#<app>/overview`
  and `#<app>/tickets`; a project tab switch replaces the entry. A single `applyRoute()`, run from
  `popstate`/`hashchange` and at boot, is the only code that opens/closes a view without pushing.
  Merge, Send back, Reject and `#dnote` (unconditional) are gone. A blocked ticket shows "Try
  again" (posts `action:"retry"`, same as the old Send back) with an optional note, shown only
  then. A finished ticket with a configured preview shows one gold "Preview"/"Preview (home page)"
  head button, an `<a>` to `/?preview=<app>/<id>`. A `review` ticket shows one informational line
  (no button) naming `ACHENTIC_AUTO_MERGE=1`. Needs-you's "stopped" item now opens Overview scoped
  to its project instead of falling through to `openDetail(undefined)`. Ticket text, design note,
  report and verdict clamp to 12 lines with a Show all/Show less control (`longBlock`).
- `sensors/lib/tickets.mjs` + `mission-control/lib/data.mjs`: `previewPath(text)` parses a
  `Preview: <path>` line; `ticket()` appends it to `preview.url` and exposes `preview.path`.
- `mission-control/server.mjs`: dropped the unused `POST /tickets/:id/retry` route and its
  `retry()`/`execFile` helper.
- `tickets/TEMPLATE.md`, `template/tickets/TEMPLATE.md`: added the optional `Preview:` line.

## Removed or simplified
Merge/Send back/Reject buttons, the unconditional note field, the Deploy-story preview link, the
`needsDecision`-gated in-panel preview button (replaced by a plain link), the dead `/retry` route,
`confirmGuarded`/`S.confirming` (no control triggers `window.confirm` any more), and the
sessionStorage `REOPEN_KEY` reopen-after-reload mechanism — now redundant, since the open ticket is
already named in the hash via `pushState`, so a self-reload reopens it by parsing the address on
boot, the same path a bookmarked address uses.

## How I proved it
`node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs
mission-control/test/*.test.mjs` — 421 passed. `sh scripts/gates.sh` — green. Added:
`sensors/test/tickets.test.mjs` (`previewPath`), `mission-control/test/review.test.mjs` (`/retry`
now 404s). Updated `mission-control/test/mission-control.test.mjs`, `reload.test.mjs` (dropped the
sessionStorage/`confirmGuarded` assertions those mechanisms no longer have) and `run-status.test.mjs`
(a merging ticket's pop-up now shows no action button, not three disabled ones).

## Gate failures and how they were resolved
First edit of `server.mjs` accidentally deleted `POST /preview/stop` along with the dead retry
route (same hunk) — caught by `review.test.mjs`'s preview tests failing non-deterministically only
in the full suite; restored the route, re-ran to green.

## What I could not verify
I could not start a browser in this sandbox. I updated the `merging` flow in
`tools/verify/flows.mjs` (it asserted three disabled buttons that no longer exist) but ran out of
session budget before updating the `ticket`, `needsYou` and `preview` flows for the dialog, or
writing the two new flows this ticket's done-check requires (`ticket-popup`, `needs-you-open`),
or extending `drive.mjs`'s `mutateHome`/`setRun` to target a second project for the latter. Nothing
in this build was checked in a real browser: the dialog's focus trap, the `::backdrop` click-to-
close, `history.back()` closing it and restoring scroll/focus, the two-column breakpoint, the
phone layout, and the "waiting for your decision, automatic merging is off" line (which has no
exercised producer — no CLI command creates a merge/reject decision once mission control's own
buttons are gone; the line's exact wording is reasoned, not verified against any flow). All of this
is added to `docs/05-unverified.md`. The remaining flow work is the next thing to pick up on this
ticket.
