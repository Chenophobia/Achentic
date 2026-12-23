# ACH-44 design

## Found
- Button: `.dacts .btn{flex:1 1 auto}` stretched the one action across the header, and the `<a class="btn">`
  kept a link's underline and top-left label.
- Checklist: the table and the Overview uptime strip both used `.checks`, so the strip's `display:flex` hit
  the table. The page-wide `td{white-space:nowrap}` also stopped its cells wrapping.
- Phone: `#dh` kept its own rule and 16px padding under the sticky `#dpin`, and `#db` still left 132px for
  the old three-button row. The action row is in the header, not inside `#db`.
- Preview: a running preview of the same ticket counted as current, whatever its commit.
- `needs-you-open` waited for a count that was already true on load.

## Shapes considered
- Stale preview: (a) the browser works out the expected ref, or (b) the server sends a `current` flag.
  Chose (b): the server has the repository and already knows the ref.
- Table and strip: scope the strip's rule more narrowly, or rename the table's class. Chose the rename.
- Button styling: on `.btn` or on `.dacts .btn`. Chose `.dacts .btn`: `display` on every `.btn` would
  override `hidden` on "Jump to newest".

## Files touched
`mission-control/public/index.html`, `lib/preview.mjs`, `lib/data.mjs`, `README.md`, its tests and demo home,
`tools/verify/flows.mjs`, `tools/verify/drive.mjs` (merge a ticket, a preview server that names its commit).

## Removed or simplified
- `.dacts`' button gap and the button's `flex`, `min-width`, `overflow` and `text-overflow`, all left from
  the three-button row.
- `refExists` in `preview.mjs` is now `commitOf`, which serves both the existence check and the new compare.
- `data.mjs` reuses the merge it already looked up instead of calling `previewRef` for it again.
- No column widths for the checklist: plain table layout works once the two leaks are gone.

## Risks
- `previewFor` takes a new `ref` argument; `data.mjs` is its only caller.
- A preview restarted on the same port relies on the old process letting go of it first.
- ACH-29 changes the same page; on a conflict its touch-screen sizes win.
