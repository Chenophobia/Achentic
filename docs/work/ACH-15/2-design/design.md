# ACH-15: Preview link on a ticket's tile

## Found
`mission-control/lib/preview.mjs` already runs one preview at a time via a git worktree keyed by branch; `startPreview` verifies existence with `git branch --list`, so it only accepts a branch, never a commit. `data.mjs#ticket()` exposes `review.preview` only for `status in {review, blocked}`; the ticket list (`tickets()`) carries no preview signal at all. The panel's Preview button (`#dacts`/`#dprev`) starts the preview and polls from inside the open panel — that must keep working unchanged (done-check 9). Branches are never deleted after merge (`decisions.mjs` checks `hasBranch` before merging, never removes it), but a merged ticket must preview the *merge* commit, not the raw branch tip, so other tickets landed since are reflected (done-check 5). A browser only opens a tab inside the click itself, so the link must be a real `<a target="_blank">` to our own page with a marker in `location.search`, not a JS-timed `window.open`.

## Shape chosen
One `preview` status object (today's `previewFor()` shape) exposed at `ticket.preview` for `review`, `blocked`, and `merged` (ref = branch, branch, merge commit respectively), replacing the `review.preview` nesting. A plain `needsDecision` boolean replaces `review` as the "waits on you" flag. The ticket **list** gains a cheap sync `previewable` boolean (configured && (review, or blocked with commits ahead of the repo's HEAD)) so tiles need no per-poll network round trip. `startPreview`'s existence check moves from `git branch --list` to `git rev-parse --verify <ref>^{commit}`, so it accepts either. One link markup (`<a data-preview target="_blank" href="/?preview=<app>/<id>">`) is reused by the tile, the Needs-you card, and the merged-ticket panel. The page, booted with that query marker, skips its normal render and runs a small wait-and-redirect loop: GET the ticket, redirect if already answering for this id, else POST to start (unless already starting for this id) and poll every 2s, showing the log tail, until answering, replaced by another ticket, or 10 minutes pass — never blank.

## Removed or simplified
Collapsed `review: { preview }` into two flat fields (`needsDecision`, `preview`) used by every status instead of one nested shape used by two. Replaced the Needs-you card's "More → Preview" button (fire-and-forget POST, no way to see it start) with the same link every other surface uses, so there is one preview entry point's worth of client code instead of two.

## Files
`mission-control/lib/{preview,data}.mjs`, `mission-control/server.mjs`, `mission-control/public/index.html`, `mission-control/README.md`, `mission-control/test/*`, new `scripts/preview.{sh,mjs}` + its test, `tools/verify/{drive,flows}.mjs`.

## Risks
Headless Chrome cannot start in this sandbox, so the new verify flow and the new tab's own rendering are unverified here; the orchestrator runs them after. "Branch has commits" is read against this repo's current `HEAD`, not the orchestrator's configured base, which can disagree right after a rebase. The `window.open`-free, anchor-based tab is new to this page; CDP's handling of a second target is new to the verify harness too.
