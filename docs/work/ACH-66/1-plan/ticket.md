# A new ticket is on the board the moment it is filed

Short name: Tickets show at once
In one sentence: A new ticket is on the board within a minute of being created, however it was filed, and two tickets can no longer get the same number.
Change: improved

## Goal
A ticket shows on the board, with its number, within a minute of being filed, whichever way it was filed and whether or not a run is going, and two tickets never get the same number. On 2026-12-30 the owner looked for two tickets that had been filed a quarter of an hour before and asked why tickets are not on the board as soon as they are created.

## Done-check (must be able to pass or fail)
1. A ticket filed by a pull request that adds a ticket file shows on the board within one minute of the pull request being opened: with its number and title, in the first phase, marked so that the owner sees it waits for its pull request, with a link to that pull request. No run is going during this test, and nobody levels the ticket copy by hand.
2. Its pop-up shows the ticket's text while the pull request is still open.
3. When the pull request has merged, the ticket is an ordinary queued ticket within one minute, without anybody's hand and without a run: one card all the time, never two, never gone in between. A run that starts after that builds it.
4. When the pull request is closed without merging, the ticket leaves the board within one minute.
5. Two tickets never get the same number. The number a ticket in the inbox is shown with, and gets, counts the tickets filed by open pull requests: with a pull request open that files number n, an inbox ticket gets n+1. When two open pull requests file the same number, the board says so on both cards and under Needs you.
6. Asking GitHub does not slow the board down and does not grow with the number of pages: it happens at most once a minute for each project, however many pages are open, and no answer to a page waits for it. Counted by a test.
7. When GitHub cannot be reached, the board shows what it has and says where it reports such things today that tickets filed by pull request may be missing.
8. This holds for every project whose repository is on GitHub. A project without one behaves as today. It also shows on a copy of mission control that only shows.
9. A ticket put into the inbox still shows at once, as today.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of tests with the stand-in for GitHub for points 1 to 7: pull request opened, merged, closed, the same number twice, GitHub not answering, and ten pages asking.
- Pictures of the card of a ticket whose pull request is open, at computer and phone width.

## Known
- The board lists the tickets in the inbox, the ticket files in the ticket copy on the build machine, the tickets a run has touched, and the decision log.
- The inbox is the quick way on the build machine: a ticket put there shows at once with the number it will get. A session that does not run on the build machine cannot reach the inbox, so it files by pull request.
- A ticket filed by pull request reaches the ticket copy only after its pull request has merged and the copy has been leveled with GitHub, which a run does when it starts, or a hand. On 2026-12-30 three tickets filed that way were not on the board for a quarter of an hour and longer, because GitHub's checks were queued, until their files were committed into the copy by hand.
- The inbox takes the next number after the highest one in the ticket copy. It does not know about open pull requests. On 2026-12-30 three sessions agreed their numbers by messages.
- The alerts already ask GitHub every five minutes about merged pull requests.
- Two other tickets work on mission control at the same time: ACH-62 changes the page, and another one makes the server answer quickly by not working anything out twice. This ticket must not add work to a page's request.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-66`. Do not push.
