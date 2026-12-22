# Every app has a version number, and Discord says when a new version is up

Short name: App versions
In one sentence: Every finished ticket now gives its app a new version number, and Discord tells you when that version is up and what is new in it.
Version: minor

## Goal
Yao on 2026-12-21: "Could you start creating versioning for all of my work? … you can decide on what is major, what is minor … bug fix … and then also on my Discord alerts, alert me whenever there is a new version that is up for a certain app?" After this, a merged ticket gives its app the next version number by itself, the list of versions with what was new stands on GitHub, and one card in Discord says when a version is really running. Nobody approves or types a number.

## Done-check (must be able to pass or fail)
The one long-running Discord watcher does all of this, for every project that has a settings file `live.json` in its folder under the Achentic home. New tests go with the watcher's tests.

### Part 1: which project has versions
1. `live.json` holds `name` (what the owner calls the app), `commit` (a command as a list of words that prints the commit the running app was built from), `url` (where the app opens) and, optionally, `liveWithinMinutes`. A project without the file behaves exactly as before this ticket, Merged card included; a test proves it. A file that cannot be read, or lacks `name`, `commit` or `url`, is logged once a pass by project name and otherwise treated as missing.
2. A project with `live.json` whose GitHub repository has no version yet gets version 1.0.0 on the commit that is running now, with no card. If the command fails, takes over 10 seconds or prints something that is not a commit, nothing is created and the next pass tries again.

### Part 2: the number
3. Both ticket templates gain the line `Version: <major, minor or fix>` directly under `Depends on:` (ACH-32 adds `Short name:` and `In one sentence:` at the same place; this ticket does not need them to be there), with this meaning in plain words, also stated once in `orchestrator/README.md`:
   - `major`: the owner has to get used to it. The app works or looks different throughout, something they used is gone, or their data or settings need a change by hand.
   - `minor`: something new they can do or see.
   - `fix`: something broken or awkward now works, or work nobody sees.
   Whoever writes the ticket decides. `template/CLAUDE.md` says so in its section on tickets. A ticket without the line, or with another word there, counts as `fix`.
4. Each pull request that carries tickets and is merged into the default branch gets the next version, oldest first: from 1.2.3, `fix` gives 1.2.4, `minor` gives 1.3.0, `major` gives 2.0.0. A pull request with several tickets makes one version, by its biggest ticket. Versions are compared as numbers (1.10.0 comes after 1.9.0); a test covers that.
5. A pull request without a ticket (Dependabot, a workflow change) makes no version; its change is simply part of the next one.
6. A version is a GitHub release with the tag `v1.3.0` on exactly that pull request's merge commit, titled `<name> 1.3.0`. Its text has one line per ticket, the ticket's one plain sentence followed by its id and the pull request's number, and ends with a link to all changes since the version before.
7. The same pull request never gets two versions: not when the watcher is stopped right after creating one, and not when its memory file is lost. A test covers both. The watcher works this out from GitHub. It never fetches, tags or writes in the project's checkout, because a build may be using that at the same moment.
8. When GitHub refuses or cannot be reached, nothing is skipped: the next check makes the same version. No later pull request of that project gets a number before it.

### Part 3: the card when it is up
9. A version is up when the commit the app runs is that version's commit or a later one. The watcher asks once a minute while a version is waiting to go up, and asks GitHub about a given pair of commits only once.
10. When a version is up, one card is posted in the look of ACH-33:
   - colour bar blue `37119` (#0090FF);
   - title `New version: <name> 1.3.0`;
   - inline fields `Type` (`Big change`, `New feature` or `Bug fix`), `Before` (`1.2.4`), `Ticket` (the id or ids);
   - a full-width field with what is new, the ticket's one plain sentence; several tickets give one line each, at most 10, then `and <n> more`;
   - as the last full-width field `[Open the app](<url>) · [All that changed](<the release>)`;
   - `timestamp` is the moment the watcher saw it running.
   ACH-33's limits on lengths hold here too, tested with 12 tickets with the longest sentences.
11. Several versions that go up together give one card, for the newest: `Before` is the version that ran until then, `Type` is the biggest among them, and what is new lists the tickets of all of them.
12. This card replaces the Merged card. In a project with `live.json` a merged ticket posts no Merged card, so each merge gives at most one card. Blocked, Down and Back up do not change.
13. A version is announced once, also after a restart. When the memory file is lost, the newest version that is running counts as announced, without a card. An app that goes back to an older commit posts nothing.
14. With `liveWithinMinutes` set, a version that is not up that many minutes after its merge, while the command does answer, posts one red card (`15026253`), once per version: title `Not up yet: <name> 1.3.0`, inline fields `Project`, `Merged` (a Discord time) and `Still running` (the version that runs), the sentence `It was merged, but the app has not picked it up.`, and the link `[See the change](<the release>)`. When it does go up, the normal card follows.

### Part 4: how to switch it on
15. The setup guide has a short section "Versions" with the two real examples below, and what a project needs: a command that prints the commit it runs, and changes that arrive as tickets.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A test for each of steps 1, 2, 4 to 14, each failing without the change, against the stand-ins for GitHub and Discord.
- In the report: the exact JSON body of the card for one ticket, for three versions that went up together, and of the `Not up yet` card; and the exact arguments the stand-in for `gh` received when a version was made.

## Known
- The two projects that will be switched on by hand after this is merged:
  - Learn-Japanese-Anki: `{"name":"Learn Japanese","commit":["/usr/local/bin/docker","inspect","--format","{{index .Config.Labels \"org.opencontainers.image.revision\"}}","learn-japanese"],"url":"https://learn.chenaners.com","liveWithinMinutes":45}`. Tried on 2026-12-21: it prints the full commit of the merged pull request that is live. A merge there is up after about five to ten minutes.
  - Achentic itself: `{"name":"Achentic","commit":["git","-C","/Users/chenanigans/work/Achentic","rev-parse","HEAD"],"url":"https://mac-mini.tail6a33d8.ts.net:8443"}`. Its running copy is updated between runs, sometimes hours after a merge, so it has no `liveWithinMinutes`.
- GitHub can compare two commits without a checkout (`gh api repos/<owner>/<repo>/compare/<a>...<b>`, field `status`: `ahead`, `behind`, `identical`, `diverged`). Tried on this repository.
- `gh release create` can put a new tag on a given commit (`--target` with the full commit).
- Neither repository has a tag or a release today. Neither has a workflow that starts on a tag or a release, and none is to be added: nothing here needs GitHub Actions.
- Two tickets of one project are often built side by side, so a number written into a file on each branch would clash. That is why the number is given after the merge.
- The watcher runs under launchd with `/opt/homebrew/bin:/usr/bin:/bin` as its PATH, and `docker` is in `/usr/local/bin`. That is why the command above has a full path; the setup guide says so.
- Never create a real release, tag or Discord post while building or testing; use the stand-ins.
- ACH-33 turns the alerts into cards and reads `Short name:` and `In one sentence:` from a ticket. This ticket builds on that, which is why it waits for ACH-33.
- ACH-32 adds those two lines to the ticket templates and so changes the same two template files as step 3. This ticket does not need ACH-32's result and does not wait for it: put the `Version:` line under `Depends on:` whether or not the other two lines are there.

Depends on: ACH-33

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-35`. Do not push.
