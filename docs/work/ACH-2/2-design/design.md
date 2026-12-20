# ACH-2 design

## Found
Project switching is one `<select id="proj">` in `#brand`, driven purely by `S.app` (in-memory, no URL state — `location.*` is unused anywhere). The "Details" drawer (`#drawer`: `#dw-money`, `#dw-watch`, `#dw-machines`, `#dw-activity`) is built by `renderDrawer()` (money/uptime/bugs/machines/activity blocks) and toggled by clicking `#status`. `overview()` in `lib/data.mjs` returns only two rolling windows per project, `today`/`week` `{usd,runs}` via a local `cost(runs, sinceMs)` helper — no daily buckets exist anywhere. `sync()`/`setH()` already patch DOM by key and no-op unchanged HTML, which is what keeps scroll position and open state alive across the 5s poll; the same pattern carries an Overview page for free. Reusable visual primitives: `.ny`/`.tl` card shells, `.mach`/`.feed .e`/`.err` (drawer's per-project rows), `.checks` (uptime strip), `.stats` (KPI grid). ACH-1 already anticipated this: its report flags "ACH-2 replaces the Details drawer."

## Shapes considered
1. Keep `#drawer`, add tabs/Overview alongside it. Rejected: ticket requires the drawer gone and its content folded into Overview; keeping both duplicates money/monitoring/machines/activity rendering.
2. Server-side daily buckets as a new `/api/days` endpoint. Rejected: `overview()` already assembles `runs` per app; adding one `days` field there is smaller than a new route and keeps one fetch.
3. URL state via `history.pushState` + a server route per project. Rejected: ticket forbids new dependencies/routes beyond what's needed and the page must stay one file with no new network surface; `location.hash` gets reload-persistence and back/forward for free with zero server change.

Chosen: `location.hash` as `#<project>/<view>` (`view` omitted or `overview`), parsed into `S.app`/`S.view` on load and on `hashchange`, and written (via `history.replaceState` to avoid scroll-jump) whenever a tab/Overview toggle changes them. Unknown project in the hash falls back to `''` (All), same guard `renderProjects` already uses for a stale `S.app`. Add `days` (7 local-calendar-day buckets, oldest first, zero-filled) to each `overview()` app via a small `costPerDay(runs, now)` helper next to `cost()`.

## Files touched
`mission-control/public/index.html` (markup, CSS, `S`, tabs, Overview page, drawer removal), `mission-control/lib/data.mjs` (`costPerDay`, wired into `overview()`), `mission-control/test/mission-control.test.mjs` (word-list: drop "Details" drawer assumptions it implies, add tabs/Overview, keep "Details" itself only if still textually present), `mission-control/test/data.test.mjs` (new, `costPerDay` midnight-boundary test), `mission-control/README.md` ("What you see").

## Removed or simplified
`#drawer`, `#dw-money/#dw-watch/#dw-machines/#dw-activity`, `setDrawer()`, `renderDrawer()`, and the drawer-only CSS block fold into one `renderOverview()` reusing `uptimeBlock`/`errorsNote`/`bugRows`/`sessionRow` logic (renamed, not duplicated) against the Overview card markup. `#proj` `<select>` and `renderProjects()` are replaced by tab rendering (no two project-filter widgets side by side). `renderStatus()` drops its drawer open/close toggle; clicking it now sets `S.view='overview'` through the same hash-write path the Overview button uses, so there is one place that enters Overview, not two.

## Risks
Daily buckets must use the server process's local calendar day (`Date` local getters), so the midnight-boundary test fixes `now` explicitly rather than depending on the machine's real clock. Hash-parsing must not fight `S.app`'s existing reset-on-stale-project guard — `S.view`/`S.app` become the source of truth and the hash is written from them, never the reverse during a render. Pixel-exact layout at 1440/1100/390 and live scroll-position-across-refresh cannot be verified without a browser in this sandbox; the orchestrator's post-build drive is the first real look, as ACH-1 flagged for the same reason.
