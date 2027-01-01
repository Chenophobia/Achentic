# Every project posts in its own Discord channel

## Goal
Each project's cards land in that project's own Discord channel, so the owner sees at once which app a message is about and can mute one without missing another.

## Done-check (must be able to pass or fail)
1. A project can have a Discord address of its own in `~/.achentic/env`. The name of the setting is `ACHENTIC_DISCORD_WEBHOOK_URL_` and the name of the project's folder under `~/.achentic`, in capitals, with an underscore for every character that is no letter or digit: `my-app` has `ACHENTIC_DISCORD_WEBHOOK_URL_MY_APP`.
2. Every card about a project goes to that address and to no other: blocked, held by a pause, merged, new version, not up yet, down and back up of its live app, and an alert file that names the project. A test with two projects and two made-up addresses shows it for each kind of card.
3. A project without an address of its own, or with an empty one, posts to `ACHENTIC_DISCORD_WEBHOOK_URL` as today.
4. A card that belongs to no project, such as a service of the machine that is down, goes to `ACHENTIC_DISCORD_WEBHOOK_URL`.
5. With no address at all a card is written to the log as today. With only a project's address set, that project's cards are posted and the others are written to the log.
6. When one channel refuses a card or does not answer, the cards for the other channels still go out in the same pass, and the refused one is tried again as today. It is not posted in another channel instead.
7. The change posts nothing twice and nothing old. A test starts with a record of what was posted from before this change, and nothing of it is posted again, also after an address is added.
8. `setup/bin/run-tickets.sh` takes every setting whose name begins with `ACHENTIC_DISCORD_WEBHOOK_URL` out of what a run gets, so no agent can see one. A test with three made-up addresses shows that none arrives, and that the other settings still do.
9. No address stands in a log, an error, a card or the page. Where one has to be named, the name of the setting is used. A test with an address that can not be reached shows it.
10. Each channel's bot keeps the name and the picture that the owner gave it in Discord: a card sends neither a `username` nor an `avatar_url`. Today `post` sends the username "Achentic" with every card, which covers the bot's own name, and `orchestrator/test/alerts.test.mjs` expects it. Added after the build had started.

## Proof wanted
- `sh scripts/gates.sh quick` output, green.
- For every line above, the test that fails without the change.
- The output of one pass of the watcher with two made-up projects and two small servers on this machine in place of Discord: which card arrived at which address.

## Known
- The watcher is `orchestrator/alerts.mjs` with `orchestrator/lib/alerts.mjs`. All cards go through one `post`, and today it knows one address.
- The sections about the cards and the settings in `orchestrator/README.md`, and the line about Discord in `setup/SETUP.md`, describe one address. They have to say how a project gets its own.
- Keep it small. No new page, no new kind of card, no change to what a card says or when it is posted, and no other service than Discord.
- The real addresses are secret. Use made-up ones on this machine in tests, and never read `~/.achentic/env`.

Short name: A Discord channel for each project

In one sentence: Every project posts its messages in its own Discord channel.

Change: new

Effort: medium

## Tests while you build
All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick`, only the test files that cover the code you changed, and only the browser flows of the screens you changed. Do not run them all, also not at the end. If a test fails only because its time ran out, run it alone first, before you look for a fault.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.

## Few and short rounds
Real faults always count, and nothing merges with less proof.

- **Builder, when the ticket was judged before:** keep one section "Since the last verdict" in the build report: the commit that was judged, each finding in one line and what you did about it. Replace it each round.
- **Judge, when the ticket was judged before:** start with that section. Check each finding, then read what changed since the judged commit (`git diff <commit>..HEAD`) and try to break that and what it touches. The rest was judged already, so do not start over there. Fill in the whole checklist all the same, from the earlier proof where nothing changed.
- **Judge, always:** when you find a fault, finish looking before you answer, and name every fault you know in one verdict. Style, wording and small repetitions are notes.

## Constraints
- What works today keeps working. Somebody with only the one address notices nothing.
- An agent that is unsure takes the most likely meaning, says so in its report and goes on.
- No key, password, address or private detail in the code, a ticket, a log or a picture.
- This repository is public, and so are the work files, the commit messages and a passing verdict. None of them describes something that is unsafe today. Write that to `.verify-evidence/private-note.md`, which is not committed, and say only that there is a note.
- Do not edit gate or CI configuration, `CLAUDE.md`, `.claude/` or the scripts in `package.json`. If something there has to change, name it in the build report.
- Commit locally on the branch `agent/ACH-96`. Do not push.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-96`. Do not push.

## Notes from your review (2027-01-01 18:07)
From the agent watching this run, not from the owner. The judge passed this ticket before point 10 of its checklist had reached the branch. The point is there now and is not built yet. Everything else stays as the judge passed it.

Point 10: a card sends neither a `username` nor an `avatar_url`, so each channel's bot keeps the name and the picture that the owner gave it in Discord.

1. In `post` in `orchestrator/lib/alerts.mjs`, take `username: "Achentic"` out of the body. Add nothing in its place.
2. In `orchestrator/test/alerts.test.mjs`, the line that expects the username becomes a check that a posted card has neither field. Show that it fails without the change.
3. Where `orchestrator/README.md` tells how to make the webhook, say in one sentence that the name and the picture come from the webhook in Discord.

Do nothing else and start no helper: it is one line of code, one test and one sentence. Leave the checklist as it is. Judge: the rest was judged already, so look at what changed since that commit.

## Notes from your review (2027-01-01 19:21)
From the agent watching this run, not from the owner.

Master has moved since your last commit: ACH-93 is in, the starter kit and the notes apps are out, and the checks at GitHub have new names. Run `git merge master` first, before anything else. Expect one conflict, in `orchestrator/lib/alerts.mjs`. Keep both changes: what ACH-93 added there, and your channel for each project. Then run `sh scripts/gates.sh quick` and the tests of the files you touched, and commit. Nothing else is open, so add nothing new.

Judge: the ticket was passed before this join. Look only at what the join changed and at what that touches.

## Notes from your review (2027-01-01 19:53)
From the agent watching this run, not from the owner.

Master has moved since your last commit. Run `git merge master` first, before anything else. Expect one conflict, in `orchestrator/lib/alerts.mjs`. Keep both changes: what master added there (ACH-93, and the New version card that names changes without a ticket), and your channel for each project. In `orchestrator/lib/pipeline.mjs` master took out the part that ran GitHub's tests beside the judge (`besideRound`, `openDraft`) on purpose. It must not come back. Then run `sh scripts/gates.sh quick` and the tests of the files you touched, and commit. Nothing else is open, so add nothing new.

Judge: the ticket was passed before this join. Look only at what the join changed and at what that touches.
