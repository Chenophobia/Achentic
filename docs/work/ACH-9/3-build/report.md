# ACH-9 report

## What changed
`listApps` (mission-control/lib/data.mjs) now reads each project's `title` from its
repository's own `remote.origin.url` with `git config --get`, falling back to the
folder's name when there is no origin or the repository can't be read. `overview()`
serves that `title` alongside `name`. The page (mission-control/public/index.html)
adds a `titleFor(appName)` lookup against `S.apps` and uses it, instead of the raw
folder name, at every place that renders a project's name as text: the tabs, the
Done chamber's groups, Overview cards, the Overview activity feed, the status line,
the Project column of All tickets, ticket cards, Needs-you cards (both ticket and
error rows), the role census tooltip, the "0 in \<project\>" caption, and the ticket
panel header (both its loading and loaded states) and its hover tooltip. Every
identity use kept the folder name untouched: `data-app`, `data-more-app`,
`data-ov-err`, `data-open`, `keyOf`, `api()` paths and `S.watch` keys.

`mission-control/test/support/demo-home.mjs`'s `learn-japanese` demo repository now
gets an `origin` of `git@github.com:demo/Learn-Japanese-Anki.git`, so the demo home
has a project whose title differs from its folder, matching the ticket's own story.

## Removed or simplified
Nothing qualified for removal: the touched functions kept their shape, with one
field added in `listApps`/`overview` and one lookup substituted per display site.

## How I proved it
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`
  — 186 tests pass (up from 178 before this change), including four new ones for
  `repoTitle` (both URL forms, no origin, a missing repository) and four new
  page-level ones that run the page's own `cardItem`, `overviewCard` and
  `renderTabs` to show a title replaces the folder name in rendered text while
  `data-app` and the sync key stay the folder name.
- `sh scripts/gates.sh` — exit 0.
- Read the CSS: `#tabs .in` already scrolls horizontally (`overflow-x:auto;
  white-space:nowrap`) and `.tab` never wraps, so a longer title widens its own tab
  without pushing the top bar or the row out of place, at any width. Unchanged by
  this ticket; just confirmed it still holds.

## Gate failures
None.

## What I could not verify
No browser is available in this sandbox. Everything in done-check point 3 that
needs a running page in an actual browser — the demo home with `--live`, a project
whose title differs from its folder shown by title in each listed place, tabs at
1440/1100/390px — was read from the code and exercised against the page's own
functions directly, not seen rendered. The orchestrator's own browser drive runs
after this and is expected to cover that gap.
