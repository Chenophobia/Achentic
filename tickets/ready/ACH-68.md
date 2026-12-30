# Each agent works at the effort its job needs

Short name: Effort per job
In one sentence: Everyday work costs less of the usage limit, and a ticket that needs deeper thinking gets it.
Change: new

## Goal
The owner's words on 2026-12-30: "I want you to set the effort level to medium or low. Unless it's a necessary task like architectural design or security or whatever it is, then you can keep it on extra high. But you can decide. But like most of the other stuff, keep it on low or medium effort on Opus. For Sonnet, you can do whatever you decide." And: "Not just architecture and security, but whatever you deem is necessary for extra high." And on models: "if it's something like building or just writing code or etc., Sonnet or Haiku should probably do fine."

One setting on the machine now puts every agent and every helper of every project on medium. That is coarse: it cannot tell a routine ticket from one about security, or the documentation writer from the reviewer, and it is on one machine only. This ticket gives every role its own level, lets a ticket ask for more, and keeps the levels in the repository.

## Done-check (must be able to pass or fail)
1. The repository holds one level for every role, beside the models it already names: builder, reviewer, documentation writer, researchers, arena judge and the routing call. None is above medium, except the arena judge, which is extra high because it chooses a design.
2. A machine can set another level for one role, the same way as it can set another model for one role. A name that is not a level ends the run at its start with a sentence that names the setting.
3. A ticket can carry the line `Effort:` with low, medium, high or xhigh in its header. Every role that works on that ticket then uses that level, except the documentation writer. The line wins over the repository and the machine. Any other word is refused in plain words when the ticket is taken up, before an agent has started.
4. The helpers a role starts work at the level of that role, also when they run on another model.
5. The level is always given by Achentic. With another level in the machine's personal Claude settings or in the project's own, the agents still work at the level from steps 1 to 3.
6. The setting `CLAUDE_CODE_EFFORT_LEVEL` in the machine's settings no longer decides for all roles at once. If it is still there, `sh setup/status.sh` says that it is not used and can be taken out.
7. Every run of an agent is recorded with the level it worked at. `sh setup/status.sh` prints the level of every role and where it comes from, and the ticket's pop-up in mission control shows it beside the model.
8. The short name `haiku` means the newest Haiku, set in the same place as the other two, so that a role can be given Haiku by its short name.
9. The ticket template explains the `Effort:` line in one or two sentences with the owner's rule: medium is normal, xhigh is for work that needs it, such as architecture or security, with the reason in one sentence. The page in mission control where a ticket is written offers the same choice and starts at the normal level.
10. `orchestrator/README.md` and `setup/SETUP.md` list the settings, what each role uses without them, and which wins.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 8. The tests for 3, 4 and 5 look at what the started program is really given, and fail when the behaviour is switched off.
- One real agent on Sonnet and one on Opus, each asked to print the level it works at, with a different level in the machine's personal settings. If the place where the ticket is built cannot reach the service, say so and give the exact command, so that it can be tried afterwards.
- Pictures of the pop-up and of the page where a ticket is written, at a phone's and a computer's width.

## Known
- Measured on 2026-12-30 with Claude Code 2.1.212: an agent prints its own level with `printenv CLAUDE_EFFORT`. Until that day every agent worked at high, which came from the machine's personal Claude settings.
- In that version `CLAUDE_CODE_EFFORT_LEVEL` in an agent's surroundings wins over everything else. The `--effort` option wins over the settings files, and in a trial with a Sonnet agent and an Opus helper the helper followed both. The documentation says that a level given with the option does not reach a helper on another model, so step 4 needs its own proof.
- Haiku 4.5 has no levels. Haiku 5.5 has, by the documentation. Try whether the installed program runs it.
- Of the usage in the saved outputs of three projects, building takes by far the most, then the review. The documentation writer takes little.
- `.claude/settings.json` in this repository names medium for sessions that work on it. It stays.
- The builder is already on Sonnet and the reviewer on Opus. This ticket does not change which model a role uses.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-68`. Do not push.
