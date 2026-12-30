# Mission control answers at once, however many pages are open

Short name: Fast loading
In one sentence: Mission control fills its board in about a second instead of twelve, and stays that quick with several pages open and as finished tickets pile up.
Change: fixed

## Goal
The board is filled about a second after the page asks, and it stays that quick with several pages open, while tickets are being built, and as finished tickets pile up. On 2026-12-30 the owner waited 12 to 14 seconds for the board.

## Done-check (must be able to pass or fail)
1. Nothing is worked out twice. With nothing changed in a project since the last answer, a further request for its tickets, for the overview or for the head count reads no session record and starts no git command. A test counts both over ten rounds of one page on a stand-in home and finds none after the first round.
2. More pages do not mean more work. Ten pages asking within the same five seconds cause no more reading and no more commands than one page. Counted by the same kind of test.
3. Finished tickets do not slow it down. On a stand-in home with 400 merged tickets, a round after the first reads no more files and starts no more commands than on one with 100.
4. A ticket that is being built does not slow it down. With a running ticket whose session record is 30 MB and grows by one line, the next round reads less than 1 MB of it, and what the board and the ticket's pop-up show about that ticket is the same as when the whole record is read.
5. A change still shows at once. After each of these, an answer asked for two seconds later holds it: a ticket moves to another phase, a run writes a line, a run ends, a ticket is merged, a decision is waiting, a ticket file appears or disappears, a ticket appears in the inbox, a release is made.
6. The server keeps answering while it works. While the data of a large stand-in home is worked out for the first time, a request for the page itself, for an icon and for an address that does not exist, each sent after that work has begun, is answered before that work is done. The test waits for these events, not for a number of milliseconds.
7. The answers are the same as before. For a stand-in home with tickets in every state (waiting in the inbox, queued, building with helpers, in review, blocked, held, rejected, merged with and without a pull request, with an arena), every answer of the server equals the one the code before this change gives, apart from fields that carry the time of asking.
8. Measured for the report, not asserted in the test run, so that the test run does not depend on how busy the machine is: the time from a page asking until it has all it needs for a filled board. Measured on the code before the change and after it, one right after the other, each started on a free port and only showing, against the machine's real state if the build can read it, otherwise against a stand-in home of the size named under Known. After the change it is under one second from the second round on, with one page and with three pages asking at once, and under five seconds for the first round after a start. An address that does not exist is answered in under 100 milliseconds while three pages ask.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of the counting tests of points 1 to 4 and of the test of point 6 on the code as it is today, where they fail, and after the change.
- The table of the times of point 8, before and after, with what state they were measured against and how busy the machine was.

## Known
- Measured on 2026-12-30 on the live version 2.7.1, with 99 tickets in three projects (61, 30 and 8) and two tickets of another project being built: from asking until the board can be filled, 12 to 14 seconds, five measurements. The same six requests on the development copy, which nobody else was looking at: 1.6 to 2.1 seconds with one page, 3.4 to 4.7 seconds with three pages asking at once.
- While pages asked, an address that does not exist was answered after 1 to 2 seconds on the development copy and after 5 to 11 seconds on the live version. With nobody asking, in under a millisecond. While the server works on one answer it answers nothing else.
- A page asks every five seconds: for the overview, the head count and the machines, then for the tickets of each project, then for the monitoring of each project. When a round takes longer than five seconds the next one starts right away, so a slow server never gets a rest.
- The head count works out every project's tickets again, so one round of one page works them out twice.
- Measured with a profile of the data functions on the same state, outside the server: the tickets of all three projects took 2.5 seconds the first time and 0.55 seconds the second time, the overview 0.75 seconds each time. About 40 percent of the time was waiting for git commands, started for each merged ticket and for the release state. About 45 percent was reading session records, which are read in full for every run of every ticket on every request.
- The development copies and the ticket previews run the same server, so they gain the same way.
- Another ticket changes the page at the same time (ACH-62). This ticket changes how the server gathers and hands out its data and leaves the page's own file alone. If a change to what the page asks for turns out to be needed, say so in the report instead of making it.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-65`. Do not push.
