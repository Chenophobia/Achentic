# A version is made only when the owner asks for a release, with release notes

Short name: Releases on request
In one sentence: Merging a ticket no longer makes a version; when you say "release", everything since the last one goes live as one version with release notes, and "go back" puts the version before it live again.
Version: minor

## Goal
Today the Discord watcher makes a version of every merged pull request, and an app that follows its default branch goes live with every merge. Achentic got 19 versions between 2026-12-22 and 2026-12-24, and one app's production copy was replaced 32 times in eight days. The owner's words on 2026-12-26: "way too many versions being compiled every single time. So basically, every single ticket is like a version. [...] I would prefer to like group batches or like make fixes, and when I think something is stable, then I will tell you to make a release", and: "the release notes should drop when you make a release on GitHub".

After this ticket a merge makes no version, anywhere. Changes collect on the base branch. The owner asks for a release, a session runs one command, and that command makes one version of everything since the last one, writes its release notes, puts it live and checks that it is live. If it does not come up, the version before it is put back. An urgent fix can be released alone, without the other changes that wait.

## Done-check (must be able to pass or fail)
1. A merged pull request with tickets makes no version and no GitHub release, in a project with and without `live.json`. The code that made one per merge is gone, not switched off.
2. `orchestrator.mjs release --repo <app>` makes the next version of the base branch's tip: the middle number goes up. With `--fix` the last number goes up, with `--big` the first. It counts on from the highest version tag the project has; a project without one gets 1.0.0. Nothing merged since the last version: it says so and makes none.
3. `release --dry-run` prints the number, the commit and the release notes, and changes nothing here or on GitHub.
4. The release notes list every ticket merged since the last version once, by its plain sentence and id with its pull request when it has one, grouped under New, Improved and Fixed; an empty group is left out. They end with the link that compares the two versions when the project is on GitHub.
5. A ticket says its group with a line `Change:`, one of `new`, `improved` or `fixed`. Without the line it counts as improved. An old `Version:` line, in a ticket or in a decision log entry, is still read: `major` and `minor` as new, `fix` as fixed. New log entries carry `Change:`. The ticket templates here and in `template/` ask for `Change:` and no longer for `Version:`.
6. In a project on GitHub the version is a tag and a GitHub release with those notes. It is marked as a pre-release until it is live, then as the latest. In a project whose base is not on GitHub, or whose settings say so, nothing is pushed and `gh` is not called: the version is a tag in the clone, and the notes are a file in the project's folder under the Achentic home.
7. How a version goes live is the project's own: `live.json` may name a command that backs up its data and a command that puts a version live, which get the version and the commit. The release runs the backup first and stops if it fails. It then runs the second command and waits until the running commit is the released one and the app's address answers, at most `liveWithinMinutes`.
8. When that does not happen, the version before is put live with the same command, the release stays a pre-release whose notes say that it did not go live and why, the command exits with an error that says what is live now, and no "New version" card is posted. A project without such a command gets the version and the notes, and the command says that nothing was put live.
9. `release --back` puts the version before the live one live, checked in the same way. It makes no version. It leaves the data as it is.
10. `release --fix --only <ID>` (several ids allowed) makes a version of what is live now plus only those tickets. It is made in a checkout of its own, the gates and the project's check run there, and the base branch is not touched. When a ticket does not apply without the ones that wait, or a check fails, it names the reason and changes nothing. The next full release lists the tickets that still waited, not the ones already released this way.
11. Two releases of one project never run at once, and a release of Achentic itself is refused while a run is active on the machine, as bringing its running copy forward is today. A ticket's builder and reviewer cannot start one for a real project.
12. The script that brings Achentic's running copy forward goes to a released version, forward or back, instead of the default branch's tip, and still goes back by itself when the page does not answer. The keeper no longer moves the running copy after tickets merge.
13. Discord: every merged ticket gives one Merged card, in every project, which says that it is merged and waits for the next release. A release that is live gives one New version card with the number, the number before, how many changes it carries and links to the app and the notes. The Not up yet card is posted for a release that did not go live, never for a merge.
14. The first pass of the new watcher posts no card for a pull request that was merged before it started, also in a project that had `live.json` and therefore never recorded its merged pull requests as seen.
15. `status` and mission control's Overview card of a project show the live version and the changes that wait for the next release, by their short names; for a project without a version, the changes merged so far. The page has no button that releases. The page's browser check covers it at every width it runs.
16. The parts of `orchestrator/README.md`, `setup/SETUP.md` and `mission-control/README.md` on versions, alerts and the running copy say what is true after this ticket, with the commands, the settings and an example of `live.json` for an app in Docker and for Achentic itself.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 14, against the stand-in for GitHub. The tests for 1, 8, 10 and 14 fail when the behaviour they prove is switched off.
- The release notes of one stand-in release with all three groups, as text.
- Pictures of the Overview card with changes waiting, on a phone's width and a computer's.

## Known
- Versions are made today by the watcher that posts to Discord, from the pull requests merged on GitHub. It posts the Merged card only for projects without `live.json`, and only those projects have their merged pull requests recorded as seen. That is what step 14 is about.
- Existing versions stay. Achentic is at 2.5.3.
- An app in Docker is built into an image by its own GitHub workflow. When a version tag starts that workflow, the image is ready some minutes after the tag, so the command that puts it live has to be allowed to wait.
- One project's repository is private on GitHub's free plan and nothing of it may be pushed for now. It is the reason for the second half of step 6.
- A squash merge leaves one commit per ticket on the base branch, a local merge a merge commit. Step 10 has to work with both.
- The owner says it in words ("release", "release this as a fix", "go back") and a session runs the command.
- This ticket and the next still carry a `Version:` line, because the copy that builds them reads it.

Preview: /#/overview

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
