**Goal:** an independent verdict on whether ACH-64 lets the owner set one total of workers and a cap per project from mission control, with changes counting right away. It does. I found one gap that nothing on this machine can reach today, and two small notes.

## What I ran
- **Gates:** `sh scripts/gates.sh` gave 833 of 833 tests and `gates: ok`.
- **Browser check:** I can't start Chrome here, so I read the orchestrator's run. It is newer than the last commit: 68 flows passed, exit 0. I looked at four of its pictures: the Workers page on a phone, and a waiting ticket on a phone, a tablet and a computer.
- **Full run through the real server:** two projects with five tickets each and stand-in agents. I changed the numbers through mission control's web address.

| Moment | Result |
| --- | --- |
| Both runs started with the total at 0 | nothing worked, both runs stayed alive |
| Mission control restarted | numbers still there |
| Total raised to 3 | first agent after 2.1 s |
| p's cap raised from 1 to 3 | three tickets under way after 7.5 s |
| p's cap lowered to 0 | nothing stopped, next steps held, p's run alive |
| p's cap raised to 2 | merged again after 3.3 s |
| End | 10 of 10 tickets merged, no worker left in use, never above the total |

- **The author's kill test, rerun:** a run was killed mid-work, the other project finished its five tickets, and no worker stayed used up.
- **Ledger under pressure (my own):** ten processes competed for 5 workers and one was killed. It peaked at 5 and ended at 0. The two small projects waited 2 and 11 ms on average, the busy one 62 ms.
- **Installed Claude Code 2.1.212 against a local stub (my own):** with a total of 3, an agent asked for three helpers. Two ran and one did not. The count went 1, 3, 1 for foreground, background and instantly finishing helpers.
- **Refusals:** 401 without the word, 403 from another site, 403 in view-only mode. Caps of 21, 1.5, "2" and -1, and a total of 101, got a plain sentence.

## Findings (none blocks)
1. **A forked skill is not counted.** A skill marked `context: fork` starts its own agent through the `Skill` tool. With a total of 1, the stub saw that second agent while the ledger still said 1.
   - The agent that started it waits meanwhile.
   - I found no such skill in the installed plugins, and the seven built-in skills I tried did not fork. So the total holds today, but a project that adds one would slip past it.
   - `orchestrator/README.md` does not mention this.
2. **`docs/05-unverified.md` is out of date.** It says the helper hooks were never seen working in the installed program. The build report says they were, and my run confirms it.
3. **Tiny:** `openWorkers()` in `index.html` only wraps `openPlace('workers')`.

## Not checked
- A restart of the machine, real touch devices, and agents on the real Claude service.
- The usage-limit sentence in a browser; it is only tested through the data.
- A full process list, which the sandbox blocks. None of my ports is listening, no listed process runs in my temp folders, and those folders are removed. The repository is unchanged.

Principle applied: Prove It Works. It is why I ran the installed program instead of trusting the stand-in agent, and that is how the forked skill turned up.

CHECK done-check 1: PASS - The browser check opens Workers with one press from the board and the pictures show the total and each project with what is in use and both presses.
CHECK done-check 2: PASS - Numbers survived a restart of mission control and reached a running run in under 8 seconds, while a restart of the machine was not tried.
CHECK done-check 3: PASS - Raising the total and then a cap started the next tickets by themselves after 2.1 and 7.5 seconds.
CHECK done-check 4: PASS - Lowering stopped no agent and lost no work, and waiting steps went before new tickets in the tests.
CHECK done-check 5: PASS - Zero for the total and for a cap held everything with the runs alive, raising it continued, and the page names the number that pauses.
CHECK done-check 6: PASS - The total was never exceeded in my runs and the installed program ran only two of three helpers, with the forked-skill gap noted as unreachable by the skills found here.
CHECK done-check 7: PASS - With eight processes of one project against one each of two others, the small projects got workers at once and none starved.
CHECK done-check 8: PASS - Killed processes and a killed run left no worker used up, and helpers were freed however they ended.
CHECK done-check 9: PASS - I saw the sentences for the cap, the used-up total and both pauses, and tests cover the daily limit, the usage limit and the disk.
CHECK done-check 10: PASS - The limits command showed the same numbers the page had set, and the passing tests cover setting them and the lines in status.
CHECK done-check 11: PASS - With nothing set, the projects showed the machine's setting as not set, and a number set in mission control won over it.
CHECK done-check 12: PASS - Senseless numbers got a plain sentence, and tests show no two tickets or a run's own port sharing ports.
CHECK done-check 13: PASS - The running server answered 401 without the word, 403 from another site and 403 in view-only mode, and the browser check found no presses there.
CHECK done-check 14: PASS - The orchestrator's browser check passed at every width it runs, with presses of at least 44 pixels, and the pictures I opened are readable.
CHECK done-check 15: PASS - All three pages say what the two numbers count, where they are set and what lowering does.
CHECK typing: PASS - The change is plain JavaScript and adds no type escape hatch.
CHECK comments: PASS - No new comment was added; only the existing list of selectors at the top of tools/verify/flows.mjs was updated.
CHECK subtract: PASS - The slot bookkeeping in the pipeline and the two separate view toggles in the page went, and the existing lock is reused.
CHECK lean: PASS - I found no near-duplicate and no dead code, only one trivial one-line wrapper.
CHECK notes: PASS - The design note and the build report match the code and what I saw when running it.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: You set one total of workers for the whole machine and a cap of tickets per project in mission control, and a change counts within seconds without a restart.
DECIDED: Lowering a number never stops work under way, and zero pauses everything it covers until you raise it again.
DECIDED: When the total is used up, an agent that wants a helper is told so at once and does the work itself.

VERDICT: PASS+NOTES
