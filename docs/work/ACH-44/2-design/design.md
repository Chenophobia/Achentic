# ACH-44 design

## Found
- Preview/Try again button: `.dacts .btn{flex:1 1 auto;...}` (index.html:178) stretches the single
  action button across `#dh`'s full width; `<a class="btn gold">` (previewLink, :608) has no
  `text-decoration:none` so it renders underlined, top-left. The phone media query (:404-408)
  already gives the right full-width 44px row, untouched by this ticket.
- Checklist table: generator emits `<table class="checks">` (:1049). `.checks` is also the Overview
  uptime strip's class (:309-312, `display:flex`), defined later in the stylesheet, so it wins and
  turns the table into a flex row. Separately, the site-wide `td{white-space:nowrap}` (:286) leaks
  into the checklist's label cell and blocks wrapping.
- Phone double rule: `#dh{border-bottom:1px solid var(--line)}` (base, :167) is never cleared when
  `#dpin` (:405) becomes the sticky header with its own border-bottom on phone; `#dh`'s leftover
  16px bottom padding (never zeroed for phone) is the empty band between the two rules.
- `#db{padding-bottom:calc(132px + ...)}` (:406) is a fixed leftover from the old three-button +
  note-field action row ACH-28 removed; today's single-button row is ~64px (10+44+10).
- Preview "shows the finished state": `previewFor()` (lib/preview.mjs:61) reports `showing`/`commit`
  for a running preview but never compares it to the ticket's *current* expected ref. The client
  (`previewWait`, index.html:1612) treats `showing === id` as sufficient regardless of commit.
  `previewRef()` (lib/data.mjs:317) already computes the right ref (branch tip, or merge commit).
- `needs-you-open` (tools/verify/flows.mjs:1419): mutates only one project's home (`achentic-tools`)
  and waits on `Number(#nyc) >= 4`, a count the fixture already satisfies on load (5 needs), so the
  wait never actually waits for the mutation, and the flow never proves a second project's item.

## Shapes considered
For the preview check: (a) have the client re-derive the expected ref itself, or (b) have the server
include a precomputed match flag in the `preview` object. Chose (b): the server already has the git
repo and `previewRef`; computing one `current` boolean next to `commit` keeps the client a dumb
poller, matches how `answering` already works, and needs one new server-side unit test instead of
duplicating ref/commit logic in the browser.

For the checklist/strip collision: rename the checklist's class instead of scoping the strip's flex
rule more narrowly, since the two widgets never overlap in markup and a plain rename removes the
coincidence for good rather than adding a tie-breaker.

## Files touched
`mission-control/public/index.html` (CSS + the `checks()` table generator + `previewWait`),
`mission-control/lib/preview.mjs`, `mission-control/lib/data.mjs`, `tools/verify/flows.mjs`,
new `mission-control/test/preview.test.mjs`.

## Removed or simplified
- `.dacts .btn`'s `min-width:0`/`overflow:hidden`/`text-overflow:ellipsis` are dead weight from the
  old multi-button row (Merge/Send back/Reject); with one button that no longer stretches, dropped.
- Reused the already-computed `merged` value in `data.mjs`'s `ticket()` instead of adding a second
  call into `previewRef` (which would redo the `merge()` git-log lookup) to get the expected ref.
- No table-layout hack for the checklist: once the flex collision and the `white-space` leak are
  fixed, plain table auto-layout already wraps the label and keeps the mark whole, so no column
  widths need hardcoding.

## Risks
- `previewFor`'s new `ref` parameter changes its signature; only one caller (`data.mjs`) exists.
- `#db`'s padding-bottom now depends on `:has(.dacts .btn)`; relies on existing `:has()` usage
  elsewhere in this file, so no new browser-support risk.
- Renaming `.checks` to `.checklist` must not touch the Overview strip's `.checks` rules or markup.
