# Verdict on ACH-60 (Honest releases), commit a7b2c55

The goal is that nothing the owner took back goes live again without a yes, and that the live version shown is the real one. **Both held in every run I made.** I have two notes about the failure reason, and neither blocks the merge.

## What I ran
- **Gates:** `sh scripts/gates.sh` ended with `gates: ok`, 744 of 744 tests.
- **Project check:** I can't start Chrome here, so I read the orchestrator's run instead. It passed 60 of 60 flows and is newer than the last commit. I looked at four of its Overview pictures: three at 390 wide (taken back, unknown live, no live command) and one at 1440 (unknown live).
- **My own stand-in project:** a real HTTP app started by its deploy script, with the real command line and the real mission control server on port 7160.
    - **Main walk:** three releases, two steps back, a new merge, a refused release, a hotfix with `--only`, and a taken-back ticket named with `--only`. Then an agreed release that failed, one that worked, a double failure, a repair with `--back`, and another agreed release.
    - **Result:** `status` and `/api/overview` matched what the app served at every step where it was up. After the double failure, both said it is not known what is live.
- **States the author did not record:**
    - Old release records from before this change still show the taken-back ticket.
    - An app moved by hand to an unreleased commit is shown by that commit.
    - GitHub refusing an agreed release leaves no tag, and the ticket stays taken back.
    - With a commit command that takes 5 seconds, `status` and the card together took 4.4 seconds and were right.
    - An app that starts answering again after a double failure ends the "not known" state.
- **Behaviours switched off, in a copy:** 12 release tests fail without the refusal (step 2), 6 without the unknown state (step 6), and 2 when a failed `pgrep` is let through (step 9). Unchanged, all 65 pass.

## What I found
1. **Some tool chatter can stay in a failure reason (note).**
    - A real `git clone` before the error gave `Cloning into '…'...; the service did not start` in the terminal and in the GitHub notes.
    - Typed-in sample lines such as `#0 building with "default" instance…` and `#9 pushing layers 1.2s done` also stay when they are among the last three lines kept.
    - The error itself was always there. Transfer and percentage lines from git, and the usual Docker pull and Compose lines, were dropped.
    - The README and the build report both say unknown lines stay. I count step 8 as met on that basis, which is a judgement call.
2. **The filter can drop a real message that looks like progress (note).** The made-up line `Total 3 services failed to start` disappears, because anything starting with `Total` and a digit counts as git progress. I know of no real tool that prints this. Requiring git's own `Total 3 (delta` would close it.
3. **A ticket that never ran can count as taken back (documented).** This happens after a double failure where the app names no commit, followed by `--back`. The README says so, and the only cost is one extra question to the owner.

**Code:** I found no mismatch between the notes and the code. `liveNow`, the separate "last version" base and the old waiting count are gone, replaced by `askLive` and `waitingSince`. Two default arguments exist only for tests, and the report says so.

## What I could not check
- Real Docker or Compose output, real Discord, and a release from a real development copy. The Discord text is covered only by a test that posts to a local stand-in.
- The browser flows first-hand.
- The process list is blocked here. I stopped what I started, nothing listens on ports 7160 to 7169, my scratch files are removed and the checkout is clean.

CHECK done-check 1: PASS - After one and two steps back, status, the Overview data and the dry run all listed the taken-back tickets apart from the new ones.
CHECK done-check 2: PASS - The full release was refused with each short name and both ways on, and tags, records and branch were identical before and after.
CHECK done-check 3: PASS - With `--with-taken-back` the release went live, its notes had "New, live again" and "Improved, live again", and nothing counted as taken back afterwards.
CHECK done-check 4: PASS - `--only AP-4` went live alone while AP-2 and AP-3 stayed taken back, and the running app served neither of them.
CHECK done-check 5: PASS - Two steps back marked both tickets, and going forward again by releases left no ticket marked wrongly.
CHECK done-check 6: PASS - After a double failure both places said it is not known what is live and why, until the app named its commit again or `--back` succeeded.
CHECK done-check 7: PASS - A project without a live command showed "1.0.0 released" in status, and the Overview picture says "released" and never "is live".
CHECK done-check 8: PASS - The error was in the reason in the terminal, the notes and the tested Discord card with transfer progress dropped, though a line like "Cloning into" can stay.
CHECK done-check 9: PASS - A `pgrep` that failed, was killed or gave a usage error refused the release with that reason and made no tag.
CHECK done-check 10: PASS - The orchestrator README describes steps 1 to 9, and SETUP.md says what a session tells the owner and that it asks once.
CHECK typing: N/A - The change is plain JavaScript without types, and it adds no ts-ignore or similar escape hatch.
CHECK comments: PASS - A scan of the added lines in the JavaScript and the page found no comment.
CHECK subtract: PASS - The release code's own live lookup, its separate last-version base and the old waiting count were removed in favour of one shared answer.
CHECK lean: PASS - I found no near-duplicate and no dead code in the diff, and the gates are green.
CHECK notes: PASS - The design note and build report match what the code did in my runs, including the limits they admit.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, though I found nothing untrue in the README and setup pages this change edits.

DECIDED: A change you took back stays out until you say yes to it, and a full release that would bring it back is refused and names it.
DECIDED: Naming a taken-back change in a release of single tickets counts as your yes to that change.
DECIDED: When a release and the way back both fail, Achentic says it does not know what is live, and why, instead of naming a version.

VERDICT: PASS+NOTES
