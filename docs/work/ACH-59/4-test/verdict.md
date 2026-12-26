# Verdict on ACH-59: development copies

The goal is that each project can have a copy that follows every merge by itself, on its own data, so changes can be tried before a release. It does that. I found nothing that blocks the merge, only small notes.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 702 of 702 tests passing.
- **Browser check:** I can't start a browser here, so I read the orchestrator's saved run: 60 of 60 passed. It ended at 10:31, after the last commit at 10:21. I also looked at three of its pictures.
- **Real keeper, my own stand-in projects:**
  - **Swap under load:** 8 clients sent about 8,560 requests during one swap. 8 failed, which fits one cut keep-alive connection per client.
  - **Leftovers:** a detached helper process of the old state was ended. Stopping in the middle of a build left no process.
  - **Other cases:** a rewritten base branch was followed, and a second keeper did no harm.
- **Achentic's own copy, using the README's command:**
  - It read the real ticket layout, and asked for the access word (401 without it).
  - It refused all 16 changing requests with 403, and no file under the home changed.
  - A merge showed after 1.2 s, with the keeper looking every second instead of every 30.
- **Releases against a stand-in GitHub:** with a broken newest merge, the release took the commit the copy was running and named the ticket that waits.
- **Behaviour switched off in a throwaway clone:** the tests for steps 3, 5, 6, 7, 8 and 11 each failed, and the untouched control passed.

## Notes, none blocking
1. **Edited settings wait for the next merge.** Changing `command` on a running copy did nothing. After a failed update caused by a wrong command, correcting it neither retried nor cleared the alert. `orchestrator/README.md` doesn't say that a new merge or a service restart is needed.
2. **The Discord card is misleading.** A failed update posts "Down: Development" even while the old copy is still up. Only the text below the title says it keeps running.
3. **A release can put a commit on GitHub that is not on its main branch.** This happens when the copy runs a ticket merged only in the clone, and the release does not mention it. The build report names it, and the ticket's wording asks for it.
4. **All README examples use port 4600.** With two projects on one port, the second stays down and says why.
5. **The production guard misses two rare cases.** If the production folder does not exist yet, a link to it or a different letter case gets through. Existing folders were refused in every form I tried.
6. **The design note has small errors.** The state record has no `slot`, view-only mode refuses HEAD on the API, and "no gap" is not quite true.
7. **An older near-duplicate stays.** `answering` in `mission-control/lib/preview.mjs` could probably use the now shared `answers`. The new `inside` is close to `isUnder`, but it also handles `/`, which `isUnder` does not.

There are no type assertions or other escape hatches to judge.

## Not checked
- launchd and a real machine restart.
- The private network address, real GitHub and real Discord.
- A real app or a container as a copy.

## Processes left behind
Three processes of mine are still running: 95781, 84642 and 84747, on ports 7160 to 7162. They come from the clone where I had switched off "a stop ends everything", not from this change. The sandbox refused my `kill`. If they outlive this run, `kill 95781 84642 84747` ends them. The repository is unchanged.

CHECK done-check 1: PASS - A project with the settings file got a copy in my runs, and the author's test shows a project without one gets nothing.
CHECK done-check 2: PASS - Merges made in the clone and only on the remote were both followed with no run active, and the keeper looks every 30 seconds by default.
CHECK done-check 3: PASS - A broken state left the old one serving at the same address with one alert naming project, ticket and reason, and a later good merge cleared it.
CHECK done-check 4: PASS - The test that merges three tickets at once shows only the newest being started, and it passed in my gate run.
CHECK done-check 5: PASS - The data folder survived updates in the tests, and every existing production folder I tried was refused, even on a copy already running.
CHECK done-check 6: PASS - Tests show the copy returning after a crash of itself or its keeper, and my stop in mid-build left no process, but a real machine restart was not tried.
CHECK done-check 7: PASS - One checkout remained after each update, and the tests for the log limit and for low disk space passed.
CHECK done-check 8: PASS - The release tag was exactly the commit the copy was running, and the newer ticket was named as waiting.
CHECK done-check 9: PASS - The saved browser run and its pictures show the card up and down and Preview opening the copy at the ticket's path.
CHECK done-check 10: PASS - The test that posts to a stand-in Discord shows the link and the sentence with a copy, and neither without one.
CHECK done-check 11: PASS - Achentic's copy started from the README command refused all 16 changing requests, and the browser run found no action buttons.
CHECK done-check 12: PASS - The installer wrote the new service file, and status.sh listed the copy with its state, commit and free space.
CHECK done-check 13: PASS - The browser check covers both steps at 1440, 1100 and 390 pixels, and all three pages explain the setup with an example or a link to one.
CHECK typing: PASS - The change is plain JavaScript and its diff has no type escape hatch of any kind.
CHECK comments: PASS - The gate found no comments, and the only JavaScript comment changed is the existing header in tools/verify, where the README allows comments.
CHECK subtract: PASS - The preview code lost its own copies of five helpers, and the release's address check was moved out to be shared.
CHECK lean: PASS - No new duplicate or dead code was found beyond a small path helper that handles a case the existing one gets wrong.
CHECK notes: PASS - The build report matches what I ran, and the design note is right on the approach with only the small errors listed in note 6.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Each project can have a development copy that moves to the newest merged work by itself, on its own data, and keeps the last good state when a new one does not start.
DECIDED: A release takes exactly what the development copy is running, and names the newer tickets that have to wait.
DECIDED: Achentic's own development copy is a mission control that shows the real tickets but cannot change anything.

VERDICT: PASS+NOTES
