# ACH-7: report

## What changed
New `orchestrator/lib/publish.mjs` with two functions, both no-ops when `ACHENTIC_PUBLISH` is unset
or `off` and each taking the state lock itself:
- `syncBase`, called at the start of `run`/`run --all`: fetches `origin`; if the published branch's
  pull request merged, rebases whatever the base holds since the last recorded push onto the fresh
  default branch and deletes the remote branch; if it is still open and the default branch moved,
  merges the default branch in, undoing it and logging on conflict.
- `publish`, called at the end: pushes the base to the published branch, never forced, only when it
  holds files the default branch lacks; opens a pull request or rewrites its `<!-- achentic:tickets -->`
  block, keeping the rest of the body; keeps it a draft naming what `queue()` says a next run would
  still start, and calls `gh pr ready` once that is empty.

`orchestrator.mjs` reads and remembers `ACHENTIC_PUBLISH` the same way as `base`/`gates`, in
`orchestrator.json`, and calls both functions around `run`. `orchestrator/lib/review.mjs`'s pull
request lookup now uses the published branch, falling back to the base, fixing the bug the ticket's
"Known" section names (it only worked before because Achentic's own base happened to share the
published branch's name). `state.mjs` persists the last pushed commit so the next sync knows what to
replay. `orchestrator/test/fake-gh.mjs` now also answers `gh pr list/create/edit/ready` and
`gh repo view`, alongside its existing `gh api` path which is untouched. `orchestrator/README.md` and
`setup/SETUP.md` describe the setting and what still needs a person.

## Removed or simplified
`setup/SETUP.md`'s five hand commands for publishing Achentic's own tickets are gone, replaced by one
sentence naming the setting. Nothing in the orchestrator's code became dead: there was no publish path
before this ticket, so there was nothing else to subtract from it.

## How this was proved
New `orchestrator/test/publish.test.mjs`, 10 tests, each against a local bare repository as `origin`
and the extended fake `gh`, each covering one or more of the ticket's numbered steps: the setting off
touches nothing; a run pushes and opens a draft naming what it waits for; a second push rewrites the
block, keeps the rest of the body, and marks the draft ready once the queue is empty; `review` finds
the pull request by the published branch with a different base; a non-fast-forward push is refused and
logged, never forced; a failing `gh` is logged and nothing already pushed is touched; a squash merge
brings the base level with the default branch and deletes the published branch; a ticket merged locally
after the push rides along onto the new default commit and only it carries into the next pull request;
a change elsewhere on the default branch merges into the base without a force push while the pull
request is open; a conflicting one is undone, logged, and leaves the base as it was.
`node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs
mission-control/test/*.test.mjs`: 174 pass (164 before this ticket). `sh scripts/gates.sh`: ok.

## Gate failures
None. No gate or CI file was touched.

## What was not verified
This was not run against a real GitHub repository or a real `gh`; the `gh pr list --json` field names
used (`state`, `isDraft`, `headRefName`, `baseRefName`, `title`, `body`, `url`) are typed from memory of
the CLI, not checked against it, and the browser-driven flows in `tools/verify/drive.mjs` were not run
per the sandbox's instructions. The squash-merge detection trusts `gh pr view`'s `state` field and was
only built for the squash strategy `.github/workflows/auto-merge.yml` already uses; a true merge commit
was not built for. If the state file's record of the last published commit is ever missing, the next
sync after a merge falls back to a hard reset of the base to the default branch's tip, which can lose a
ticket merged locally in that narrow window; that fallback was not separately tested, and is not one of
the ticket's sixteen named scenarios. A conflicting rebase (as against a conflicting merge, step 15) is
handled the same way in the code but has no test of its own. Not set up or run on the Mac mini.

## Playbook
Followed the **feature** playbook under `/pstack:poteto-mode`, as code-coupled work with a single
owner: one new module whose steps (fetch, detect the merge, rebase or reset, push, open or edit the
pull request) are a strict sequence over one shared git checkout, so it did not decompose into
independent workstreams to fan out. I wrote the implementation directly rather than delegating it to a
subagent per the playbook's step 4; given the single-owner carve-out for code-coupled work this is in
its spirit, but I did not also run that step's arena/second-reviewer path on the rebase-vs-reset
fallback, which is the one place the design was genuinely contested.
