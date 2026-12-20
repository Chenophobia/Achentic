# ACH-5 report

## What changed and why
`mission-control/public/index.html`, two one-line fixes:

1. `renderTabs()`'s guard that clears `S.app` when it isn't in `S.apps` now
   also requires `S.loaded`. Before, the very first synchronous
   `renderAll()` on page load ran this guard while `S.apps` was still `[]`,
   wiping the project named in the address before the real list ever
   arrived — this was ACH-2's done-check step 3, marked N/A because no
   browser could run in that build sandbox.
2. On a phone (`max-width:820px`), `#books,#overview` moved from
   `position:fixed;top:0;z-index:34` to
   `position:fixed;top:calc(var(--top) + var(--tabsh));z-index:16`, so
   Overview and All tickets open below the sticky top bar and tab row
   instead of covering them (and their own close buttons).

## Removed or simplified
Extracted the fake-DOM `vm` harness duplicated between `notice.test.mjs`
and this ticket's new test into `test/support/dom.mjs`; both files now
import it instead of each holding its own copy.

## How I proved it
- `sh scripts/gates.sh`: green (164 tests).
- `mission-control/test/project-choice.test.mjs` (new): drives the page's
  own `renderTabs()` through the real init order — hash read before any
  project list exists, then the list arriving. Confirmed by reverting only
  the `index.html` change: both of its address-matches and
  address-doesn't-match cases fail without the fix (`S.app` comes back
  `''` instead of the named project).
- `mission-control/test/mission-control.test.mjs` (new case): reads the
  served page's own `@media (max-width:820px)` text and asserts
  `#books,#overview` doesn't sit at `top:0`. Confirmed failing without the
  CSS fix, passing with it.
- Full suite: `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs` — 164 pass.
- Started the server on port 4511 against `test/support/demo-home.mjs`'s
  two-project fixture (`learn-japanese`, `achentic-tools`); confirmed
  `/api/overview` lists both and the served page's HTML contains both
  one-line fixes verbatim. Stopped the process afterward.

## Gate failures
None.

## What I could not verify
Everything that needs an actual browser: clicking a tab then reloading,
Overview staying open across reload, the tab bar's visual position at
390/820/1440/1100px, and that nothing changes at 1440/1100px. The sandbox
cannot start headless Chrome; the orchestrator's own drive of
`tools/verify/drive.mjs` runs after this and is saved to
`.verify-evidence/orchestrator-drive.txt`. Everything above was read from
the code and the two new tests, plus a plain-HTTP smoke test of the
running server.

Followed the **Bug fix** playbook from `pstack:poteto-mode` (poteto-mode's
non-negotiables: Subtract Before You Add drove the harness extraction;
Fix Root Causes drove tracing the premature clear to the first
`renderAll()` rather than patching symptoms downstream; Test Behavior,
Not Implementation drove exercising the page's real `renderTabs()` and
served CSS text instead of re-deriving the logic in the test).
