# Verdict on ACH-68: effort per role

**Goal:** every agent works at the effort its job needs, a ticket can ask for more, and the levels live in the repository. The change does this. One half of done-check 9 cannot be met, because the page it names no longer exists.

## What I ran
- **Gates:** `sh scripts/gates.sh` ended `gates: ok`, with 841 tests passing and none failing.
- **Project check:** a browser cannot start in my sandbox, so I read the orchestrator's run. It shows 68 of 68 flows passed, exit 0.
- **Real Claude Code 2.1.212 against my own local stand-in for the service.** The environment said `max`, the personal settings `high`/`xhigh`, and the project settings `xhigh`. Each agent started a helper on another model:

| Asked | Agent sent | Helper sent |
|---|---|---|
| sonnet, low | `claude-sonnet-5-6`, low | `claude-opus-5-6`, low |
| opus, medium | `claude-opus-5-6`, medium | `claude-sonnet-5-6`, medium |
| haiku, low | `claude-haiku-5-5`, low | `claude-opus-5-6`, low |

- **Behaviour switched off, in a temporary copy:**
  - Without the level in the environment, 4 of the 8 effort tests fail.
  - Without it in `--settings`, 4 fail.
  - With the ticket line ignored, 1 fails.
  - Unchanged, all 8 pass.
- **Edge cases:** I tried 11 forms of the `Effort:` line and 5 setting values.
- **Mission control on port 7160 with demo data:** merged tickets return the level for every run.
- **Callers:** every place that starts an agent passes a level.

## What I found
None of these blocks the merge.

1. **No page for writing tickets.** Done-check 9 wants the choice offered there, but ACH-8 removed that page. The author reported this and did not rebuild it, which I agree with. The owner should know this part, and its picture, were not delivered.
2. **One documentation line is now untrue.** `docs/00-crash-course.md:94` says `--settings` holds "The sandbox rules (only in sandbox mode)". It is now always passed and also carries the level.
3. **`Effort:` is read from the whole ticket, not only the header.** A line under Known such as "Effort: spent so far was large." blocks the ticket, with a clear reason. The report says so. `**Effort:** high` and an indented line are silently ignored.
4. **`status` shows a wrong setting as if it were valid.** With `ACHENTIC_JUDGE_EFFORT=bogus` it prints `arena judge: bogus`. A run still refuses to start.
5. **The notes overstate one removal.** They say the sandbox-only branch of `settingsArgs` went. The early return went, but a condition on `config.sandbox` remains.
6. **`CLAUDE.md` still says `CLAUDE_CODE_EFFORT_LEVEL` sets the level.** Tickets may not edit that file, so it needs a direct pull request.

## What I could not check
- Anything against the real service, including whether this account may use Haiku 5.5. The report gives the command to try it.
- The pop-up in a live browser. I looked at the author's "after" pictures at 390 and 1440 wide, and both show "medium effort" beside the model.
- The full process list, which the sandbox restricts. Both ports I used are closed, and my temporary folders are removed.

CHECK done-check 1: PASS - The repository's table gives medium to builder, reviewer, documentation writer and researchers, low to the routing call and xhigh to the arena judge, and a full test cycle started each role at that level.
CHECK done-check 2: PASS - Each role's own setting changed its level, and "max" ended `run` and `waits` at the start with a sentence naming the setting.
CHECK done-check 3: PASS - The ticket's line won over the machine for every role but the documentation writer, and other words blocked the ticket before any agent started.
CHECK done-check 4: PASS - With the installed program, helpers on a different model sent the same level as the agent that started them.
CHECK done-check 5: PASS - Agents kept Achentic's level against conflicting values in the environment, the personal settings and the project settings.
CHECK done-check 6: PASS - An inherited `max` had no effect, and the status test shows the line saying the setting is not used and can be taken out.
CHECK done-check 7: PASS - Runs are recorded with their level, `status.sh` printed all six levels with their source, and the pop-up pictures show the level beside the model.
CHECK done-check 8: PASS - `haiku` is set beside the other two names, and the installed program asked for `claude-haiku-5-5` when given the short name.
CHECK done-check 9: N/A - Both ticket templates explain the line with the owner's rule, but the mission control page it also names was removed by ACH-8, so that half could not be delivered or checked.
CHECK done-check 10: PASS - `orchestrator/README.md` and `setup/SETUP.md` list the settings, the level without them and which one wins, and these match the code.
CHECK typing: PASS - The change is plain JavaScript and the diff adds no type assertion, ignore comment or other escape hatch.
CHECK comments: PASS - The diff adds no comment to any JavaScript file.
CHECK subtract: PASS - The early return that skipped `--settings` outside the sandbox went, and the blocked-ticket checks were merged into one function, though little else could go.
CHECK lean: PASS - All roles share one lookup and one launch point, and I found no near-duplicate code and nothing left dead.
CHECK notes: PASS - The notes match the code on levels, precedence and gaps, apart from slightly overstating the removal in `settingsArgs`.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`, but `docs/00-crash-course.md:94` is now out of date and should be corrected.

DECIDED: Everyday agents now work at medium effort, the call that decides whether a ticket needs competing designs at low, and only the judge that picks a design at extra high.
DECIDED: A ticket can ask for another level with an `Effort:` line, which counts for everyone working on it except the documentation writer.
DECIDED: Mission control offers no effort choice when writing a ticket, because the page for writing tickets was taken out earlier and was not brought back.

VERDICT: PASS+NOTES
