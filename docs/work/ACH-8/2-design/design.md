# ACH-8 design

## Found
The button is `#newt` in `#acts` (`public/index.html:331`), opening `#modal`/`#form` (the
"New ticket" block, lines 363-373), driven by `openNew()` and four listeners (`#newt` click,
`#cancel` click, `#modal` mousedown-outside, `#form` submit) plus one branch of the Escape
handler. `#modal`'s CSS (`.modal`, `.modal form`, etc.) is shared with the `#login` dialog, so
that CSS stays. The server route is the first branch of `post()` in `server.mjs`, guarded by
`idea()` and the `FIELDS` list, calling `fileIdea` in `lib/data.mjs`, which calls a local `slug()`.
`fileIdea` and `slug` have no other caller. The inbox itself (`inbox()` in `data.mjs`, drained by
`orchestrator/lib/pipeline.mjs#drainInbox`) is untouched — it reads whatever `.md` files sit in
`~/.achentic/<app>/inbox/`, regardless of how they got there. Docs that describe the form:
`mission-control/README.md` (table row 24, "## Creating tickets"), `docs/00-crash-course.md`
line 149. The empty-chambers message at `index.html:686` and the page-content test
(`mission-control.test.mjs:215`) both still expect "+ New ticket".

## Shapes considered
1. Hide the button with CSS / a feature flag. Rejected: ticket says the button, its form, styles,
   script and shortcut must be gone, not hidden.
2. Leave `fileIdea`/`slug` in `data.mjs` as unused exports "in case something needs them".
   Rejected: nothing else calls them; dead exports are exactly what Subtract Before You Add exists
   to catch.
3. Delete the button, form, its styles, its four listeners and its Escape branch; delete the
   server route branch, `idea()`, `FIELDS`, `fileIdea`, `slug`, and the now-unused `mkdirSync`/
   `writeFileSync` imports in `data.mjs`; repoint the two "how to file a ticket" strings (empty
   chamber message, README, crash-course) at `tickets/ready`. Chosen: matches the done-check
   exactly and leaves no orphaned code.

## Files touched
`mission-control/public/index.html`, `mission-control/server.mjs`, `mission-control/lib/data.mjs`,
`mission-control/README.md`, `docs/00-crash-course.md`,
`mission-control/test/mission-control.test.mjs`, `docs/05-unverified.md`.

## Risk
`#modal`'s CSS must stay for `#login`; deleting the shared rules would break sign-in styling.
No browser run is possible here, so the three pixel-width layout checks (1440/1100/390) in the
done-check are read from the CSS, not seen rendered — the orchestrator's later drive run is the
real check for those and for the visual absence of a gap.

## Removed or simplified
`#newt` button and CSS rule, the `#modal`/`#form` "New ticket" markup, `openNew()`, its four event
listeners, the Escape branch for `#modal`; the `post()` branch for `tickets` POST, `idea()`,
`FIELDS`; `fileIdea`, `slug`, and the `mkdirSync`/`writeFileSync` imports they alone used in
`data.mjs`. Net deletion, no new abstractions added.
