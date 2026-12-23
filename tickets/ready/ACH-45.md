# The public repository names no machine and no account of the owner's

Short name: No private names
In one sentence: The repository on GitHub no longer shows the Mac mini's own address or the account's home folder, and a test keeps it that way.
Version: fix

## Goal
This repository is public. Four of its files hold the tailnet host name of the owner's Mac mini, and three of them the home folder path of the owner's account. After this ticket no tracked file holds either, the examples that held them still read as working examples, and a test stops the next one.

## Done-check (must be able to pass or fail)
1. No tracked file holds a host name ending in `.ts.net`, except the placeholder `<machine>.<tailnet>.ts.net`. The four places that hold the real name today hold the placeholder: the preview example in mission control's README, the `live.json` example in the setup guide, and both copies of ACH-35's ticket text.
2. No tracked file holds a home folder path with a real account's name. `/Users/agent`, `/Users/Shared` and `/Users/Guest` stay as they are, and the placeholder is `/Users/<you>`.
3. A test the gates run fails, naming the file and the line, when a tracked file holds a host name or a home folder path that items 1 and 2 do not allow. What is allowed stands in one list in that test. The test does not hold the real names itself. The report shows it failing on the repository as it is today and passing after the change.
4. Both ticket templates say, in the line that describes Known, that a ticket holds no host name, address, login or folder of the owner's machines.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The new test's output on the repository before the change, with the four files named, and after.

## Known
- Found on 2026-12-23 by searching the tracked files. The example in mission control's README has held the host name since 2026-12-14; the setup guide and ACH-35's ticket text since 2026-12-22.
- No webhook link, token or e-mail address is in the tracked files; that was searched for too.
- The git history is left alone. The owner decides about that separately. Nothing is rewritten and nothing is force-pushed.
- Nothing reads these files for the real name: every machine's own addresses live in its own settings outside the repository, and the files here are examples and records.
- Do not write the real host name or the account's name into this ticket's notes, report or tests. Say "the real host name" and "the account's name".


## Added 2026-12-23: The public repositories hold no other private detail of the owner's either

### Goal
Added on 2026-12-23 from the tidy-up the owner asked for that day: three more kinds of private detail turned up in the same search, and one of them comes back with every ticket. They have the same result as this ticket, so they belong to it.

### Done-check (must be able to pass or fail)
A. The owner's first name stands in no tracked file, any case. Ticket texts, their copies under `docs/work/`, the test log and the comments in `setup/bin/keep-running.sh` say "the owner". Words quoted from the owner may stay when they carry no private detail.
B. The address of the owner's live app stands in no tracked file. The `live.json` example in the setup guide and both copies of ACH-35's ticket text use `https://app.example.com`.
C. What Achentic writes into a project's repository names no folder of the machine. Everything the orchestrator saves under `docs/work/<ID>/` (the gates' output, the check's output, the documentation check's output, the verdict) and puts in a pull request has the ticket's working folder cut to a relative path and the home folder written as `~`. A test with a gate that prints an absolute path of its working folder and a path in the home folder fails before the change and passes after it. The files under `~/.achentic/` keep the full paths.
D. The line about Known in both ticket templates also names the owner's own name.

### Proof wanted
- The new test's output for C, before and after.
- The count of matches for A and B, before and after, without the words searched for.

### Known
- The Japanese app's public repository has the account's home folder in 18 tickets' saved gate output, eight lines each, because a test there prints an error with full paths. Its own tidy-up ticket cleans those files. C stops the next one, in every project.
- The rule about not writing the real names into notes, report or tests holds for these as well. Say "the owner's name" and "the live address".

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-45`. Do not push.
