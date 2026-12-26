# A change you took back never comes back unnoticed, and the live version shown is always the real one

Short name: Honest releases
In one sentence: After "go back", the change you took back stays out until you agree to it, and Achentic always shows the version that is really live.
Change: fixed

## Goal
The owner can say "go back" and "release" without a surprise: nothing that was taken back goes live again without the owner agreeing to it, and what the command line, mission control and the release notes say about the live version is true.

## Done-check (must be able to pass or fail)
1. After `release --back`, the tickets that left production with it are shown as taken back, apart from the ones that wait for the first time, in `orchestrator.mjs status`, on mission control's Overview and in `release --dry-run`.
2. A full `release` that would bring a taken-back ticket live again is refused. It names each such ticket by its short name and the two ways on: release again with the option that agrees to them, or release only named tickets with `--only`. Nothing is changed by the refusal.
3. With that option the release goes ahead, and its notes list the taken-back tickets once more under their own headings, marked as live again. After it is live they no longer count as taken back.
4. `release --only` still releases a ticket alone while others are taken back, and does not bring those along.
5. A ticket counts as taken back also after several steps back, and going back and then forward by a release leaves no ticket marked wrongly.
6. When a release does not come up and putting the old version back fails too, `status` and the Overview do not name any version as live. They say that it is not known what is live, with the reason, until the running commit is known again or a later release or `--back` succeeds.
7. A project with no command that puts a version live shows its last version as "released", never as "is live", in `status` and on the Overview.
8. The reason shown when a version did not go live holds what went wrong and no progress output of the tools that ran, on GitHub, in the notes file, on Discord and in the terminal.
9. When the check for an active run cannot be made, a release of Achentic is refused with that reason, instead of going ahead.
10. `orchestrator/README.md` describes steps 1 to 9, and `setup/SETUP.md` says what a session tells the owner before it brings a taken-back change live again.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 9. The tests for 2, 6 and 9 fail when the behaviour they prove is switched off.
- The output of one stand-in project: release, go back, merge another ticket, release refused, release agreed, with the notes of the last one.
- Pictures of the Overview card with a taken-back change, with an unknown live version and for a project without a live command, on a phone's width and a computer's.

## Known
- These are the five notes in the verdict on ACH-58 (pull request 81). It merged with them because none blocked it.
- The reviewer released a ticket, went back, merged another and released: the first ticket was live again, the notes listed only the second, and `status` had said nothing was waiting.
- The owner approves releases, so a session asks once, in plain words, before it uses the option in step 3.
- ACH-59 is being built at the same time and changes which commit a release takes. The two do not need each other's result.

Preview: /#/overview

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
