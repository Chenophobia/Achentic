# ACH-9 design

## Found
`listApps` (mission-control/lib/data.mjs) names each project after its folder under
the Achentic home. `overview()` serves that folder name as `app.name`, and the page
(mission-control/public/index.html) uses `app.name` / `t.app` / `report.app` both as
the visible project name and as the identity key for routing, API calls, `data-*`
attributes and `S.watch` lookups. Everything is read from git locally already (`git`
helper in data.mjs, used elsewhere with `execFileSync`, swallowing errors).

## Shapes considered
1. Rename folders to match the repo name. Rejected: the ticket forbids it (ticket
   keys and worktree/scheduler paths depend on the folder name).
2. Compute the title on the client from a repo URL fetched per-app. Rejected: adds a
   network round trip and client-side git parsing for no benefit.
3. Compute a `title` once in `listApps`, from `git config --get remote.origin.url`,
   and thread it through `overview()`; let the page look title up by folder name and
   swap it in at every place that renders a project's name, leaving every identity
   use (`data-app`, keys, `api()` paths, `S.watch`) on the folder name. Chosen: one
   small pure function, no network, no change to any identity path.

## Files touched
- `mission-control/lib/data.mjs`: add `repoTitle(repo, fallback)`, wire it into
  `listApps` and `overview`.
- `mission-control/public/index.html`: add a `titleFor(appName)` lookup against
  `S.apps`; swap it in at every spot that renders a project's name as text (tabs,
  Overview cards, Done groups, ticket cards, Needs-you cards, the status line, the
  ticket panel and tooltip, the "in \<project\>" caption, the Overview activity feed,
  the role tooltip). `data-app`, `keyOf`, `api()` and `S.watch` keep the folder name.
- `mission-control/test/support/demo-home.mjs`: give the demo `learn-japanese` repo
  an `origin` so the demo has a project whose title differs from its folder, matching
  the ticket's own story.
- `mission-control/test/data.test.mjs`, a new page-level test: cover `repoTitle` and
  the title showing up in place of the folder name while identity stays the folder
  name.

## Risks
- Parsing `remote.origin.url` with a split on `/` and `:` must handle both the HTTPS
  and the SSH form without over-matching; covered directly by a unit test.
- The dom.mjs test harness's `document.querySelector` always returns a fresh node, so
  `renderTabs`'s output can only be read back by swapping in a capturing node for one
  selector; done the same way other tests read back `setH` output.
- No browser is available in this sandbox; the pixel-layout and live-page parts of the
  done-check (point 5, and the browser-driven half of point 3) are read from the code
  only, not seen running.

## Removed or simplified
Nothing in the touched files was dead weight to remove: `listApps` and the page's
rendering functions keep the same shape, with one field added and one lookup
substituted at each display site. No code path became redundant.
