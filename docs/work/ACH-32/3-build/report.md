# Build report: ACH-32, bigger tickets

## What changed and why

Part 1: a "How big a ticket is" section, the same six points everywhere, now stands in
`tickets/TEMPLATE.md` and `template/tickets/TEMPLATE.md` (full copy, above the first heading),
`orchestrator/README.md` (full copy, in a new "The inbox" section — there was no section
explaining the inbox before), and `template/CLAUDE.md` / `intake/README.md` (points a and b, then
a pointer to `orchestrator/README.md`). Both templates gained `Add to:`, `Short name:` and
`In one sentence:` lines next to `Depends on:`.

Part 2: `sensors/lib/tickets.mjs` gained `addTo(text)` (parses `Add to: <id>` like `dependsOn`)
and `joinReason(repo, ticketsState, id)` (returns `undefined` when a target is open to join, else
`merged`, `rejected`, `started` or `not a ticket here`). `orchestrator/lib/pipeline.mjs`'s inbox
handling now classifies each file as an addition or an idea before numbering: an addition is
merged into its target's text as `## Added <date>: <title>` before `## Constraints`, its headings
demoted one level, committed as `<id>: added: <title>`, and takes no ticket number; an inbox file
that names an ineligible target becomes a ticket as before, with `Add to:` rewritten to
`Follows: <id>` and the run log saying why. `inboxIdeas` and the new `inboxAdditions` only forecast
numbers for files that will really become tickets. `orchestrator.mjs status` and
`mission-control/lib/data.mjs` (`tickets()`'s new `additions` field, `inbox()` no longer listing a
joining file as an idea) both read the same `joinReason`, so the orchestrator and mission control
cannot drift on what counts as joinable.

## Removed or simplified

No standalone code path for "every inbox file becomes a ticket" was kept beside the new one — the
per-file idea/addition classification replaced it in place, in both `pipeline.mjs` and `data.mjs`.
Nothing else touched was dead.

## How I proved it

- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`: 336 pass (329 before this ticket), including 7 new tests that fail without the change: `addTo`/`joinReason` parsing and precedence (sensors), an addition joining and leaving the next idea's number untouched, an ineligible join falling back to `Follows:` with a reason, `status` printing `<id>: addition: <title>` (orchestrator), and mission control's `additions` field / exclusion from the idea list (mission-control).
- `sh scripts/gates.sh`: green (no-comments, then the same suite).
- Proof-wanted demo, a made-up project with an addition file (`Add to: 001-thing`) and a new idea
  in its inbox:
  ```
  001-thing: addition: Follow-up
  APP-2: idea — Second idea
  ```
  After draining: `tickets/ready/001-thing.md` reads
  ```
  # Thing

  ## Added 2026-12-21: Follow-up

  ### Notes
  Small fix.
  ```
  committed as `001-thing: added: Follow-up`, with `APP-2: Second idea (from mission control)` as
  its own commit — the addition took no number.
- Checked the six-point text is byte-identical across `tickets/TEMPLATE.md`,
  `template/tickets/TEMPLATE.md` and `orchestrator/README.md` with a direct diff.

## Gate failures

None on this branch.

## Not verified

The mission control and orchestrator UIs were not driven in a browser (sandboxed, no headless
Chrome); `additions` is only checked through the API response, matching the ticket's Known note
that showing it on the page is a different ticket. The orchestrator's own `status` CLI was proven
indirectly, through `pipeline.mjs`'s exported functions and `execFileSync` in the test suite, plus
one direct run outside the test harness (above); I did not separately verify the Discord alert
wording for `Short name:`/`In one sentence:`, since that reader lives in the sibling Discord-alerts
ticket, not this one.

## Merge with master, 2026-12-22

While the pull request waited, master gained ACH-30, ACH-33 and ACH-34. `git merge master`
conflicted only in `orchestrator/lib/pipeline.mjs`'s import lines (this branch's `addTo`,
`joinReason`, `today` from `sensors/lib/tickets.mjs` versus master's `pollDelay` from
`./ship.mjs`); both halves are read later in the file, so I kept the union of both lines. Every
other touched file (`CLAUDE.md`, `orchestrator/README.md`, `orchestrator.mjs`, `ship.mjs`,
`alerts.mjs`, their tests) auto-merged with no marker, since master's changes there don't overlap
this ticket's code.

Proved with `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs
intake/test/*.test.mjs mission-control/test/*.test.mjs` (346 pass, 0 fail) and `sh scripts/gates.sh`
(exit 0) after resolving, both run again post-merge. No gate failures. Not verified: the merge
commit's diff against each parent individually beyond `git diff --cached`; I did not re-run the
orchestrator's own CLI end to end, relying on the test suite as before.

Followed the poteto-mode skill, the Feature playbook.
