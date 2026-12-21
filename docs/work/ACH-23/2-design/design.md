# ACH-23 design
## Found
`refresh()` polls `/api/overview`, `/api/workforce`, `/api/machines` every 5s, always,
regardless of the chosen project. `location.hash` carries `#<project>`, never the open
ticket panel (`S.sel`). Note field `#dnote`; merge/reject use blocking `window.confirm`.
`#banner` sits below `#top`/`#tabs` via `--top`/`--tabsh`, kept in sync by a
`ResizeObserver` in `boot()`. Login cookie is `HttpOnly` — a reload keeps it for free.
`tools/verify/{drive,flows}.mjs` is Achentic's own browser check — "the project's own
check" the ticket means.
## Shapes considered
A new `/api/build` route (rejected: one more poll for one field); `build` on every
route (rejected: touches routes for no gain); `build` added to `/api/workforce`, since
it's already always polled — chosen.
Reload decision: compare only the hash, not the start time. `launchd` restarts after
every publish, even one that never touched `index.html`; start time alone would
reload tabs for nothing. A restart serving byte-identical bytes should not disturb an
open tab; one serving changed bytes should.
## Files touched
`mission-control/server.mjs`, `mission-control/public/index.html`,
`mission-control/test/*.test.mjs` (new), `tools/verify/lib/harness.mjs`,
`tools/verify/flows.mjs`.
## Risks
"A confirmation is open" can't be observed from a poll: `window.confirm` blocks the
whole thread, so nothing runs while it's up. Guarded anyway (a flag around the two
`confirm()` calls) for correctness, but no flow can drive that branch — noted in the
report. Cookie persistence across a scripted reload is inherent, not separately driven.
## Removed or simplified
Nothing removed: one new mechanism, no half-built prior version. The bar reuses the
existing `--top`/`--tabsh` height-sync pattern instead of a second one.
