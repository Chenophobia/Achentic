# A command of an agent can not use up the memory

## Goal
One runaway command of an agent never takes the memory of the whole machine again. Achentic ends it by itself and tells the agent why, and nothing else on the machine is touched.

## Done-check (must be able to pass or fail)
1. While an agent works, Achentic watches the memory of every command that this agent or one of its helpers started. A command counts together with everything it started itself.
2. A command above the limit is ended within 10 seconds, with everything it started. The limit is 4 GB and is a setting. A test with a small limit and a program that keeps growing shows it.
3. Memory that the machine has moved to the disk counts too. A test shows that a program whose memory was moved out is still measured with its full size.
4. The agent goes on working in the same session. It reads which command was ended, how much memory it had, what the limit is, and that it should do the same work with less, for example in parts. A test shows that this text reaches the agent.
5. It costs no try, and the ticket is neither paused nor blocked by it. When the agent starts the same command again, it is ended again with the same words.
6. Achentic ends only programs that its own agents started. It never picks one by its name, its folder or its size alone. A test runs a program of the same name and above the limit beside it, started by somebody else, and it stays. Another test does the same with a program of a second project's run.
7. The agent itself, the run, mission control and the preview of an app are never ended by this. A number of a program that was given to another program in the meantime is not ended either.
8. The log of the ticket gets one line in plain words for each ended command: what it was, how much it had taken, and when. A command line that holds a key is shown without it.
9. When the memory can not be read, nothing is ended, and the log says so once and not at every look.
10. Watching costs less than one percent of one processor with six agents at work. The measured number stands in the report.

## Proof wanted
- `sh scripts/gates.sh quick` output, green.
- For every line above, the test that fails without the change.
- One real run on the machine with a made-up program that grows, outside the locked-down environment if it can not be done inside: the times, the memory and the line in the log. If the builder can not do it, the report says so and gives the command for it.

## Known
- The owner approved this on 1 January 2027, after one command took 16 GB and another 17 GB within three hours. Both were started by a judge. One was a search, the other a test script that read a file without an end. All the memory of the machine was used, and the apps that run beside it could have stopped.
- Such a command can grow by more than 300 MB a second, so a look every half minute is too slow.
- On macOS the usual resident size (`ps -o rss`) is misleading. The second command showed 0.5 GB there while it held 17 GB, because the rest had been moved to the disk. `top -l 1 -stats pid,mem` showed the full size, without special rights.
- Achentic already follows the programs of its agents, to end what is left behind when an agent has ended. Use that, and do not build a second way.
- The locked-down environment of the builder and the judge refuses some ways to list programs. The run itself is outside of it.
- A browser check and a test round start many small programs. Measure what the largest normal command of this repository and of the example projects needs, and write it into the report, so that the limit does not hit ordinary work.
- High effort, because a mistake here could end a program that has nothing to do with Achentic.

Short name: memory limit for agents

In one sentence: A runaway command of an agent is ended by itself before it takes the memory of the whole machine.

Change: new

Effort: high

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.

## Added 2027-01-01, 13:10: fewer and shorter rounds

The owner wants the open tickets to use less. Real faults still count, and nothing merges with less proof.

- **Builder:** keep one section "Since the last verdict" in the build report: the commit that was judged, each finding in one line and what you did about it. Replace it each round.
- **Judge, when the ticket was judged before:** start with that section. Check each finding, then read what changed since the judged commit (`git diff <commit>..HEAD`) and try to break that and what it touches. The rest of the ticket was judged already, so do not start over there. Fill in the whole checklist all the same, from the earlier proof where nothing changed.
- **Judge, always:** when you find a fault, finish looking before you answer, and name every fault you know in one verdict. Style, wording and small repetitions are notes.

## Which tests run on the machine

All tests run at GitHub before anything merges. This replaces every line in `CLAUDE.md` and in your instructions that asks for a full round on the machine.

- **Builder:** run `sh scripts/gates.sh quick` and only the test files that cover what you changed. Do not run them all, also not at the end.
- **Both:** always run `node --test orchestrator/test/private-names.test.mjs` as well. It reads every file, takes a few seconds and is not part of the quick checks.
- **Judge:** where your instructions say `sh scripts/gates.sh`, run `sh scripts/gates.sh quick`, then only the test files that cover the change. Use the time for the running app and for trying to break the change. A full round that was not run on the machine is not a fault of the ticket.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-88`. Do not push.
