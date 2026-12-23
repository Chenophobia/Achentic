# Version numbers and the New version card work against the real GitHub, and a ticket that is only filed never counts as done

Short name: Versions switched on
In one sentence: Learn Japanese and Achentic now get their version numbers, and a ticket that was only written down is no longer announced as finished.
Version: fix

## Goal
ACH-35 built version numbers, but the watcher cannot read a single release from the real GitHub, so versions cannot be switched on. After this it works there, gives the right number every time, and announces only work that is done. It is one ticket because all of it is the same result: the version numbers and cards the owner asked for on 2026-12-21 are right and can be switched on.

## Done-check (must be able to pass or fail)
New tests go with the watcher's tests.
1. The watcher finds a repository's existing versions and the commit each one stands on with the real `gh` 2.95. The stand-in for `gh` refuses what the real one refuses: asking `release list` for a field outside `createdAt, isDraft, isImmutable, isLatest, isPrerelease, name, publishedAt, tagName` ends with an error and exit code 1. A test shows the watcher still makes and announces versions with that stricter stand-in.
2. A pull request carries a ticket only when its branch is `agent/<ID>` or when it brings that ticket's verdict (`docs/work/<ID>/4-test/verdict.md` among its files). A pull request that names a ticket in its title or branch but brings no verdict (a ticket being filed or edited, such as `Ticket ACH-40: …` from `tickets/ach-40-…`) makes no version and posts no card, neither New version nor Merged. A pull request from the publish branch with three verdicts carries exactly those three tickets, also when its title names only the first and the last. A test for each.
3. The kind of version and the plain sentence are right when the project's checkout does not have the merge commit yet: the ticket's text is read from GitHub at the merge commit. When GitHub cannot give the text, no version is made in that pass, no later pull request of the project gets a number before it, and the next check tries again; a guess is never turned into a number. A ticket that truly has no `Version:` line still counts as `fix`. Tests with a checkout that lacks the commit: a `minor` ticket gives a minor version, and a failing read gives none.
4. What is new is never cut in the middle on a New version card. One line per ticket, whole sentences only, as many as fit in 1000 characters and at most 10, then `and <n> more`. All other limits of the cards stay. A test with 12 tickets of 200 characters each.
5. Comparing two commits asks GitHub for the status only, not for the whole comparison (`--jq .status`). The answer for one real comparison in this repository is over 1 MB today.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 4, each failing without the change.
- In the report: the exact arguments of every `gh` call the watcher makes for versions. If the sandbox lets you, run each read-only one once against this repository's real GitHub and paste what came back; if not, say so.

## Known
- Tried on 2026-12-22 on the Mac mini with the merged ACH-35, the real `gh` 2.95.0 and a stand-in for Discord:
  - `gh release list --json tagName,targetCommitish -L 100` answers `Unknown JSON field: "targetCommitish"` with exit code 1. `gh api "repos/{owner}/{repo}/releases?per_page=100"` answers, and each release there has `tag_name` and `target_commitish`; a release made with `--target <full commit>` has that commit in it.
  - With that one call replaced, versions were made and the card was posted, so the rest of the way works.
  - The pull requests that only filed ACH-40 and LJA-27 each got a version, and the card said their work was done. The same rule has posted wrong Merged cards on Discord today.
  - In a checkout without the merge commits, ACH-36 and ACH-35 (both `minor`) gave 1.0.1 and 1.0.3 instead of 1.1.0 and 1.2.0, with the pull request's title as the sentence.
  - Two or three tickets on one card already ran over 300 characters, and the text ended in the middle of a word.
- `gh pr list` can give `files` for merged pull requests, and `gh api "repos/{owner}/{repo}/contents/<path>?ref=<commit>" -H "Accept: application/vnd.github.raw"` gives a file's text at a commit. Both tried here.
- No project has `live.json` yet. The two files are written by hand after this is merged.
- Never create a real release, tag or Discord post while building or testing; use the stand-ins.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-41`. Do not push.
