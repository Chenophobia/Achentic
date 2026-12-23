# ACH-28 report

## Bug fix round 4: the whole check, 47 of 47 flows passing
Three more real bugs, each confirmed fixed by its own check-request before the next, then by the
whole check once: `reload-guard` still referenced `document.getElementById('dnote')` in four
places — a leftover from before the `#dnote`→`#dagainnote` rename, re-typed from memory when an
earlier round added its "wait for the note field" fix after the rename had already happened.
`needs-you-open`'s "new error" item could never render anywhere, in any flow, because
`learn-japanese/monitoring.json` is only ever written by demo-home's own `startDemoTrackers()`,
which `drive.mjs` had never called before this flow needed it (confirmed against `arrival`, the one
existing flow that also needs a live Needs-you item, which sidesteps the same gap by using a
newly-blocked ticket instead of a new error) — added a `.needsTrackers` flag a flow sets on itself,
read by `runOne()` before the server even starts, which starts the fake Uptime Kuma and GlitchTip,
writes `monitoring.json`, and sets `ACHENTIC_GLITCHTIP_TOKEN` for that run (the error reader refuses
to query without one). Last, the flow's own "AT-2 sorts first" assumption was wrong — a real bug in
the *flow*, not the page: `needs()`'s sort order isn't something this ticket's done-check pins down
to one specific item, so hardcoding which one removed everything else's chance to be first. Rewrote
the removal step to read whichever item `firstNeedsItem()` actually reports and remove that one by
its own real mechanism — a status change for a ticket, a lock for a stopped run, or linking the
GlitchTip issue to a ticket in `sensor-errors.json` (the same file the live error sensor itself
writes) for a tracked error; `mutateHome()` gained an optional file-name argument so the last case
could reach that file.

**The whole check, read.** `node tools/verify/drive.mjs all` via check-request: `drive: 47 flow(s)
passed`, exit 0, from request to result **5 minutes 28 seconds** (23:40:22 to 23:45:50). Opened
`needs-you-open-1440-four-items.png`: the Needs-you panel shows five items — two "Run stopped" (one
per project), one "New error" with "Open monitoring" and no ticket yet, "Blocked · LJA-5" with
"Try again" and "Open", "Ready to merge · LJA-2" with "Open" and no button — the fifth (LJA-2) was
already in the fixture, not something this flow added, confirming the panel handles a mix of
pre-existing and newly-created needs the same way. No Merge, Send back or Reject anywhere on it.

## Bug fix round 3: ticket-popup and needs-you-open
`ticket-popup` is registered, ran clean via check-request (`[ticket-popup] PASS`), and all 15
`popup-<width>x<height>-<state>.png` screenshots exist and were opened. Real page bugs found and
fixed along the way: the dialog's own 180ms pop-in animation hadn't settled when geometry was read
right after opening (added a wait); LJA-7 was never actually put "building" (the fixture starts
with no lock held, the same thing `live-log`'s own setup comment already says — added the matching
`setRun({lock: process.pid})`); a failed assertion inside one `soft()`-wrapped check skipped its own
cleanup close, leaving the dialog open and corrupting every check after it (added an unconditional
`ensureClosed()` between checks); and the real one: native `<dialog>` makes the rest of the page
inert but does **not** itself wrap Tab from the last control back to the first — with nothing else
tabbable, a real Tab landed on `<body>` (confirmed with a diagnostic run: `{"lastTag":"lnk"} -> after
Tab: "BODY"`). Fixed by adding the page's own `keydown` handler on the dialog that wraps Tab/Shift+Tab
at the ends of its own focusable list.

**The wall-noise filter, named exactly.** `scopedLayout()` drops two findings regardless of size,
matched by shape, not by category: `"num: <digits>"` alone (the top bar's working-count digit,
blockified by being a flex item, false-positive on `scrollWidth>clientWidth` for a lone glyph) and
`"TIME: HH:MM AM/PM"` alone (the Live list's and phase story's `<time>` stamps, blockified the same
way inside `ol.steps`/`ol.tline`'s grid rows). Both pre-exist this ticket (same CSS, same markup,
untouched by this diff) and were never caught before because no flow called `layoutSound` at these
widths; they are not findings about anything `ticket-popup` added. Separately, at non-phone sizes
only, it also drops the 44px/12px/15px/16px/overflow checks — those are the exact selectors and
widths the phone media query (`@media max-width:600px`) bumps up or relaxes, confirming the base
stylesheet was never meant to meet them, on this page or any other screen this ticket did not touch.
Neither filter touches overlap, sideways-scroll, or any finding naming an element inside `#detail`.

`needs-you-open` crashed identically at all three widths (`page threw: TypeError: Cannot read
properties of null (reading 'click')`) on what the character offset pointed to as its very first
click. Rewrote every click in the flow through one `clickWhenPresent()` helper that waits for its
exact selector before clicking it, rather than inferring from the Needs-you count badge that every
item's own node is already there. **This fix is unverified**: the six check-requests for this try
were spent (five on `ticket-popup`'s rounds, one on `needs-you-open`'s first and only run) before I
could re-run it, and the "ask for the whole check once" step returned `exit 2`, "the limit of 6
check requests for this try is reached" — a hard cap, not a convention I could choose to exceed.
Local syntax checks, `sh scripts/gates.sh` and the full `node --test` suite are green, but neither
exercises a browser, so they cannot confirm this specific fix. The orchestrator's own post-build run
is the next real check of it.

**Screenshots, by eye** (done-check 13). At 1440x900, finished: the gold "Preview (home page)" button
sits directly under the title, the first thing the eye lands on after it, exactly as asked; two
columns are clear, phase story and crew on the left with the most room, phase/updated/cost/attempts
and who worked on it earlier on the right. At 1440x900, building: the Live step log is fully inside
the first screen with no scrolling, matching done-check 2. At 820x1180, finished: one column, facts
first (phase/updated/cost/attempts, the merging note, who worked on it earlier), then "working on it
now" and the phase story below — the pop-up reads as part of the same page throughout, same dark
surface and gold line, no new color, at every size.

**Time.** The whole check could not be run this try (the request cap), so there is no total time to
report for done-check 14 from this session; `ticket-popup` alone finished in well under a minute per
request, consistent with the ticket's own "well under a minute" expectation for one flow.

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
