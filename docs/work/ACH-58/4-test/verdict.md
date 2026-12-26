# Verdict on ACH-58: a version only when the owner asks for a release

The goal is that a merge makes no version, and one command makes, checks and can take back a release. The change does that. I found no failure of the done-check, and five smaller things to know.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 683 tests passed and 0 failed.
- **Browser check:** I can't start Chrome here, so I read the orchestrator's run. It is newer than the last commit, and 54 flows passed. I also looked at the Overview pictures at 390 and 1440 wide.
- **My own releases:** I drove the real command in throwaway projects with a stand-in GitHub, covering:
  - two `--only` releases in a row, two releases at once, and odd tags
  - broken settings, and a clone with unsaved changes on another branch
  - a deploy that hangs, a put-back that also fails, and a release killed halfway
- **Achentic's real history:** in a copy set back to 2.5.0, ACH-53 went out alone as 2.5.1. ACH-56 and ACH-57 were refused, naming the files they clash on. The next dry run listed only those two.
- **The running-copy script as the real deploy command:** I tried forward, page silent, forward again, back, and back to 2.5.3. Service restarts were stubbed.
- **Behaviours switched off:** I turned off seven, one at a time, in a copy (steps 1, 7, 8, 10 twice, 11 and 14). Each made its test fail.

## What I found (none blocks)
1. **After "go back", the next release quietly brings the backed-out change live again.** I released AP-2, went back, merged AP-3 and released. AP-2 was live again, but the notes listed only AP-3, and `status` had said nothing was waiting. This follows the ticket's wording, but the owner should know it.
2. **The recorded live version can be wrong.** When putting the old version back also fails, the command says so, but the record that `status` and Overview read still names the old version as live.
3. **"Is live" is also shown for a project with no deploy command.** For those projects the release itself says nothing was put live.
4. **The reason in the release notes can carry git's own output.** `update-running-copy.sh` fetches without `-q`, so lines like `* [new tag] v2.7.0` end up in the "Did not go live" text.
5. **The "is a run active" guard lets the release through if `pgrep` itself fails.** In this sandbox `pgrep` exits 3 and the release went ahead. With `pgrep` working, it refuses correctly.

**Code:** there are no added comments, type escapes or gate edits. The "Putting … back failed too" sentence is written twice in `release.mjs`, which is small. The design note and report match the code.

## What I could not check
- Real GitHub, a real Docker app, real Discord posts and real service restarts.
- The process list is blocked here. Ports 7160 to 7169 are free, my temp files are gone and the checkout is clean. The one stand-in that could have outlived its run was a 60-second sleep.

CHECK done-check 1: PASS - A merged pull request gave one Merged card and no version with and without live.json, and the per-merge code is deleted.
CHECK done-check 2: PASS - My runs gave the right middle, last and first number steps, 1.0.0 for a new project, and no version when nothing was merged.
CHECK done-check 3: PASS - The dry run printed number, commit and notes, and the passing test shows it changes nothing here or on GitHub.
CHECK done-check 4: PASS - The notes listed each ticket once under the right heading, left out empty groups and ended with the compare link.
CHECK done-check 5: PASS - New, improved and fixed, a missing or unknown word and old Version lines were all grouped as asked, and both templates ask for Change.
CHECK done-check 6: PASS - The stand-in GitHub showed a pre-release until live and then the latest, and a clone-only project got a tag and a notes file without calling gh.
CHECK done-check 7: PASS - The backup runs first and stops the release when it fails, and a deploy that hung was cut off at the time limit.
CHECK done-check 8: PASS - A version that did not come up was replaced by the one before, stayed a pre-release with the reason, and gave no New version card.
CHECK done-check 9: PASS - Going back put the earlier version live and checked it, with no new version and no call to the backup.
CHECK done-check 10: PASS - Single tickets went out alone from squash and merge commits, including Achentic's real history, and clashes were refused by name with nothing changed.
CHECK done-check 11: PASS - The second of two simultaneous releases was refused, as were a release of Achentic during a run and one started by a ticket's agent.
CHECK done-check 12: PASS - The script went forward, back, and back by itself when the page was silent, and the keeper no longer moves the running copy.
CHECK done-check 13: PASS - The cards and their fields came out as asked against a stand-in for Discord, once each.
CHECK done-check 14: PASS - The first pass posted nothing for older merges, and the test for it fails when that rule is removed.
CHECK done-check 15: PASS - Status and the Overview pictures show the live version and the waiting changes by short name, with no release button, and the browser check passed at each width.
CHECK done-check 16: PASS - The three pages describe the commands, settings, cards and running copy as the code behaves, with both live.json examples.
CHECK typing: PASS - The code is plain JavaScript and the diff adds no type escape of any kind.
CHECK comments: PASS - The comment gate passed and a search of the added lines found none.
CHECK subtract: PASS - The version-per-merge code, its tests, the keeper's end hook and the script's default-branch logic were removed.
CHECK lean: PASS - I found no dead code or copy of existing code, only one message sentence repeated inside the new release file.
CHECK notes: PASS - The design note and build report match the code, the test counts and the switched-off behaviours I reran.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Merging a ticket no longer makes a version; everything merged collects until you ask for a release, which gets its own release notes.
DECIDED: If a release does not come up, the version before it is put back by itself and the changes wait for the next release.
DECIDED: After you go back a version, the next full release brings the backed-out changes live again, without listing them in its notes.

VERDICT: PASS+NOTES
