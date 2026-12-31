# ACH-66 report

## What changed and why
- A ticket filed by pull request is on the board: a card in Plan with its number, title, text and a link, saying which pull request it waits for.
- `orchestrator/lib/filed.mjs` asks GitHub at most once a minute per project, apart from any page, into `.git/achentic-filed.json` of the ticket copy.
- After the merge mission control brings the default branch into the copy, so the ticket is queued without a run. A run does the same at start, which it did not do before for every project.
- Inbox, sensor and intake numbers count what is filed. Two filings of one number are said on the cards and under Needs you.
- The banner says when GitHub cannot be reached, or a merged ticket cannot be brought in. Pull requests from forks are ignored (the repository is public).

- Master moved (ACH-65): the merge is in commit `960cfe0`. `asks()` is in `lib/worker.mjs`, the watcher has its own thread, and the new readers use the kept ones. The merge itself removed nothing further.

## Removed or simplified
- `inboxEntries` existed twice; now once in `sensors/lib/tickets.mjs`.

## How it was proved
- After the merge: `sh scripts/gates.sh` `gates: ok`, 802 tests, 0 failed. `drive.mjs all`: 65 of 65. Card (390, 1440) and pop-up (1440) pictures looked at.
- `filed.test.mjs`, now 14 tests against the stand-in: opened with text, merged (one card throughout), watcher levels, view-only does not, closed, number twice, number already taken, conflict, fork, GitHub down, ten pages, not on GitHub, a real `orchestrator.mjs run`.
- The check has a new `filed` flow.
- Pictures: `filed-1440-card.png` and `filed-390-card.png` beside this report. Before this change the board showed none of these three cards.
- The demo home of the browser check now uses the stand-in for `gh`; it would otherwise have asked the real GitHub.

## Gate failures
- The new test made its temporary folders itself. It now uses `orchestrator/test/temp.mjs`.
- The fetch test failed first as meant (nothing was said). A first fix covered only `git fetch`; with the remote gone `ls-remote` fails earlier, so both now report.

## Review
A second agent found five defects, fixed: a view-only copy could keep the live one from levelling; a failed levelling was silent; some number collisions were hidden; a fork could file tickets and push the numbering up; levelling could run over an unrecovered merge.

## Not verified, and limits
- The real GitHub was never asked. `gh pr list` fields are as the stand-in has them.
- The limit is 60 s, so the worst case for "within a minute" is a few seconds over.
- A pull request opened less than 60 s before the inbox is drained can get the same number. Sensors and intake number from the last record.
- A merged ticket not yet in the copy (a run holds it) shows as queued without its waits, and that run does not build it.
- Mission control killed in the middle of the rebase could leave the copy mid-rebase.
- The wait line given for the check was refused (`$(...)`); the request file was written directly instead.
