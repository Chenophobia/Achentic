# Verdict on ACH-66

**Goal:** a ticket is on the board, with its number, within a minute of being filed, however it was filed, and no two tickets share a number.

The change does this. I found one gap worth fixing and a few small notes; none of them breaks a done-check.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with `gates: ok`, 794 tests, 0 failed.
- **Ticket's own tests:** I reran `filed.test.mjs` on its own, and all 12 passed.
- **Project check:** I read the orchestrator's run of `drive.mjs all`, because Chrome cannot start here. All 65 flows passed, including `filed` at three widths. It ran after the commit under review. I also looked at its card picture at computer width and its pop-up picture at phone width.
- **My own runs:** I called the product's functions on throwaway git repositories with the stand-in for GitHub:

| Case | Result |
|---|---|
| Two pull requests file one number, also when one is written `4-old-style` and the other `APP-4` | Both cards say so |
| One pull request files two tickets | Two cards |
| Pull request only adds lines to an existing ticket | No second card |
| New push to the pull request | Pop-up text follows |
| One of two clashing pull requests merges | The merged one is queued, the open one is still flagged |
| Ticket copy has uncommitted changes | Left alone, and the banner record says why |
| Ticket copy has its own local commit | Brought up to date, local commit kept |
| Project with a publish branch | Ticket brought in |
| Lock already held | Copy not touched |
| Ticket file missing on GitHub (404) | Only that card is missing |

## What I found
1. **A failed `git fetch` is silent.** When `gh` answers but `git fetch` fails, `levelFiled` returns without recording a reason (`orchestrator/lib/filed.mjs`). In my run the merged ticket stayed out of the copy and no reason was recorded, so the banner has nothing to show. `mission-control/README.md` and the build report both say the banner reports a merged ticket that cannot be brought in. The board still shows the ticket as queued.
2. **The check can briefly hold up pages.** Every merged pull request that filed a ticket costs one blocking git call per check. With 100 of them the event loop stopped for up to 973 ms, once a minute. Pages do not wait for GitHub itself.
3. **Projects not on GitHub are rechecked every second.** Nothing is recorded for them, so one small git call repeats each second. GitHub is never asked.
4. **Small repetition.** The merge-or-abort lines in `bringIn` repeat a short pattern already in `publish.mjs` and `gh.mjs`.
5. **"Within a minute" can be about 62 seconds or slightly more.** The ticket also allows only one question a minute, so the two limits meet. The report says this openly.
6. **A number can still clash for up to a minute.** This happens if a pull request opens just before the inbox is numbered. The report says so, and the board then flags it.

## What I could not check
- **Real GitHub:** it was never asked, by the author or by me. `gh` could not list its field names here either.
- **Live server:** starting it with test settings needed an approval nobody was there to give. I therefore did not time the one-minute rhythm on a running server; the evidence for it is the tests and the orchestrator's check.
- **Leftover processes:** the process list is blocked here. Nothing listens on ports 7160 to 7169, all my commands ran in the foreground and ended, and my temporary files are removed. The repository is unchanged.

Principles used: none cited, as I did not open their pages this session.

CHECK done-check 1: PASS - The orchestrator's check on the real server showed the card in Plan with number, title, waiting mark and link, though the interval of 60 seconds plus the asking time can run slightly over a minute.
CHECK done-check 2: PASS - The pop-up picture shows the ticket's text while the pull request is open, and my run showed the text following a new push.
CHECK done-check 3: PASS - The tests and my runs showed one queued card before and after the merge, the file brought into the copy without a run, and a run bringing it in at its start.
CHECK done-check 4: PASS - The rerun test showed the card gone at the first check after the pull request was closed.
CHECK done-check 5: PASS - Inbox numbers counted past open pull requests in my run, and clashes were said on both cards and under Needs you, with a disclosed gap of under a minute.
CHECK done-check 6: PASS - The rerun test counted one question to GitHub for ten pages, and the code asks apart from any page request.
CHECK done-check 7: PASS - The rerun test over HTTP kept the card and returned the banner text that tickets may be missing, then cleared it when GitHub answered again.
CHECK done-check 8: PASS - The tests showed a view-only watcher showing the ticket without touching the copy, and a project not on GitHub never being asked about.
CHECK done-check 9: PASS - An inbox file showed at once as an idea with its forecast number in my run.
CHECK typing: PASS - The change is plain JavaScript and the diff adds no type escape of any kind.
CHECK comments: PASS - A search of the added JavaScript and page lines found no comment.
CHECK subtract: PASS - The two copies of inboxEntries in data.mjs and pipeline.mjs were replaced by one in sensors/lib/tickets.mjs.
CHECK lean: PASS - Levelling reuses levelBase and mergeKeepingLog and I found no dead code, with only a short merge-or-abort pattern repeated in bringIn.
CHECK notes: PASS - The design and report match the code and state its limits, except that the banner stays silent when only git fetch fails.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: A ticket filed by pull request appears on the board about a minute after the pull request is opened, and becomes an ordinary queued ticket by itself once that is merged.
DECIDED: Mission control asks GitHub at most once a minute for each project, however many pages are open, and ignores pull requests from strangers' copies of the repository.
DECIDED: New ticket numbers count the tickets in open pull requests, and if two still get the same number the board says so on the cards and under Needs you.

VERDICT: PASS+NOTES
