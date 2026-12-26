# ACH-59 design: a development copy per project

## Found
- Preview (`mission-control/lib/preview.mjs`) starts one ticket on empty data, stops the old one first, started by mission control. A development copy needs the opposite on all four.
- With PR merges the clone's base moves only while a run looks at GitHub, so the copy must fetch by itself. A fetch into a private ref cannot collide with a run's fetch.
- Runs end processes by cwd under worktrees and temp folders, and their own descendants. A copy started by launchd from `<home>/<app>/development/` is neither.

## Shapes
- A: mission control starts the copies. Rejected: it restarts at every release, and the view-only copy would start copies of itself.
- B: stop the old instance, start the new one on the public port. Rejected: a failing state takes the copy down.
- C (chosen): one keeper process (`orchestrator/development.mjs`, LaunchAgent). It holds each project's public port and forwards TCP to the instance behind it on `port+1` or `port+2`. A new state is checked out and started in the free slot; when it answers, the forward moves and the old instance ends. Same address, no gap, websockets work, and listening on the port is also the lock against a second keeper.
- Data model, one record per project in `development-state.json`: `keeper`, `up`, `slot`, `commit`, `ticket`, `note`. Release, mission control, the Discord card and status all read that record; only the keeper writes it.
- Read side in `orchestrator/lib/development.mjs`; process side in `orchestrator/development.mjs`.
- Tip: `origin/<base>` (private ref) unless the local base already contains it.
- View-only: the server refuses every request other than GET/HEAD (sign-in excepted) and marks `<body>`, so the page never builds an action button.

## Removed or simplified
- `preview.mjs` loses its own copies of read-JSON, git, commit lookup, alive and log tail; it uses `proc.mjs` and one `alive`.
- The "does the address answer" check in `release.mjs` is shared with the keeper instead of written again.

## Files
`orchestrator/{development.mjs,lib/development.mjs,lib/release.mjs,lib/alerts.mjs,lib/proc.mjs}`, `mission-control/{server.mjs,lib/data.mjs,lib/preview.mjs,public/index.html}`,
`setup/{status.sh,bin/install-services.sh,bin/launchd/,SETUP.md}`, `tools/verify/`, tests, the two READMEs, `docs/05-unverified.md`.

## Risks
- Old and new instance share the data folder for the seconds both run.
- A slot port taken by another process would answer for the new instance: the keeper refuses a taken slot.
- A base that has diverged from GitHub follows GitHub until it is synced.
- `--only` releases are a cherry-pick the copy never ran; they are limited to tickets the copy has.
