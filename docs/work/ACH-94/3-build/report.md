# ACH-94 build report

## What changed and why
- `orchestrator/lib/features.mjs` works the list out on every read: waiting tickets, `state.json`, the decision log and what is live. Nothing is stored about states.
- The decision log entry keeps `Feature:` and `Removes feature:`, because the ticket file is gone after a merge.
- `orchestrator.mjs features [--draft|--accept] --repo <path>`; `GET /api/apps/<name>/features`; a new role `feature-lister`; both ticket templates ask for the two lines.
- The accepted list is `features.md` in the project's folder on the machine, the draft `features-draft.md` beside it.

## Rules I chose
- A feature is judged by its `Change: new` tickets, so a fix or improvement does not take a live feature back.
- Listed with no ticket, or with a ticket nothing knows, means it was there before: live.
- A project with no development copy and no release record goes live with its merges, without a version.
- A removed feature leaves the list when the removing ticket is merged, not only at the release. Order of merges counts, not ticket numbers; waiting tickets stay listed.
- `--draft` and `--accept` never replace an existing draft or accepted list.

## Removed or simplified
`namedIn` moved beside the other ticket header readers; no code did any part of this before, so nothing else could go.

## How it was proved
Tests listed in `docs/05-unverified.md` (175 and 94, all passing, `private-names` among them), quick gates, browser check 41 of 41, `example-draft.md`.

## Gate failures
One test run failed: the new role sorted before the builder. Its order was moved and its name added to the list of roles in `effort.test.mjs`.

## Since the last verdict
Judged commit: `8cb783b`.
- `private-names` red: the example path read like a home folder; the draft now shows `<data>/...`.
- Removed feature stayed: removal compared ticket numbers; it now follows the merge order of the decision log.
- Waiting ticket vanished: only merged tickets are dropped by a removal now.
- Corrections lost: `--draft` and `--accept` refuse when the file is already there.
- Untrue notes: the counts above and in `docs/05-unverified.md` are from after the fix.
- Notes: header true after accept, `no feature named` makes one line, unknown arguments show the usage, the space added.

## Not verified, and what a reader needs to know
- No real agent ran for the draft.
- A live feature that gets a second `Change: new` ticket shows as being built or planned until that ticket is live. Extensions should be `improved`.
- Renaming a feature in the list does not rename it in older log entries, which then make a line of their own.
- No ticket-writing agent exists yet; whoever builds it should give it `featureBoard`. Today writers get the list from the command.
- `CLAUDE.md`, "When writing a ticket", should name the `Feature:` line; I did not edit it.
- Guide pages for the documentation writer: the command, the route, the two ticket lines and the new role.
- No screen changed, so there is no before and after picture.

## Checklist
1. `GET /api/apps/<name>/features`, one row per feature with its tickets and states; `mission-control/test/features.test.mjs`.
2. `features.mjs`; the test "a feature goes from planned to being built, to the test copy, to live since its version, and back" in `orchestrator/test/features.test.mjs`.
3. Test "several tickets give one line, and a fix makes no new line and keeps a live feature live".
4. `Removes feature:` line; test "a removed feature leaves the list, and the decision log says when and why".
5. `features --draft` and `--accept`; test "features --draft writes a draft outside the repository..." and `example-draft.md`.
6. `features.md` under the project's machine folder; `features` prints it for the ticket writer, and both templates say so.
7. The row "no feature named"; test "a ticket without a feature stands under no feature named...".

## Beyond the checklist
A listed feature whose only tickets were cancelled drops out. The new role appears among the agents mission control's server lists. A value left as `<...>` from the template is not read as a name.
