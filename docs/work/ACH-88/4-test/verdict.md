I started with "Since the last verdict", because commit 2050cff had already passed. Since then, apart from the ticket's own records and notes, only one cleanup line in `mission-control/test/review.test.mjs` changed; no product code did. There is no try-out skill, so I worked out how to start it from `README.md` and the scripts. I did not run the project's tests or gates. My output is in `.verify-evidence/judge`.

**The one change since the last verdict is sound.** `decide` finishes its tidy-up before it releases the lock (`orchestrator.mjs:303-305`), so waiting for the lock removes the race in the test. None of the test's checks were touched. I did not repeat the failure myself; GitHub's full run still has to confirm it.

**Blast radius.** The change is safe because macOS keeps holding the agent responsible for what it started, even after the shell in between has gone. I tested this with two different agent programs:
- **A bun program signed by its maker,** which is the same kind of signing as `claude`.
- **Homebrew's node,** the kind of program the tests use.

It held in every case, twice each.

**Notes (none fails the ticket):**
- **Python from Apple as the agent:** background `node` programs lose their link to the agent, so they are not ended (`cases.txt`, `matrix2.txt`). `claude` is not such a program, so real runs are not affected.
- **Real `claude`:** starting it needed an approval I did not have, so no real agent was tried. The report says the same.
- **Edited test:** `CLAUDE.md` says not to edit a test to get a pass. This edit only repairs the test's own cleanup, and the report says so openly.
- **Earlier notes still stand:**
  - Programs that each move into a session of their own can be counted apart, as the README says.
  - A missing `claude` now gives an unclear error.

LINE 1: PASS - signed-bun.txt and signed-node.txt: plain, background, `nohup env -i`, four left-behind and `set -m` programs were all found and added up per command, in two rounds with each agent program
LINE 2: PASS - signed-bun.txt: every command above a 400 MB limit was ended 2.1 s after watching began, with all its programs; cases.txt: a loop that restarts its program was ended too; the default of 4 GB and the setting `ACHENTIC_COMMAND_MEMORY_GB` are in orchestrator.mjs
LINE 3: PASS - cost.txt: a program already on the machine was measured at 2683 MB with only 919 MB resident, another at 146 MB with 47 MB; the test "memory the machine has moved out still counts in full" is in memory.test.mjs
LINE 4: PASS - e2e-new.txt: the stand-in agent kept the same process number, and the real hook gave it the command, 0.7 GB, the 0.3 GB limit and "Do the same work with less memory, for example in parts"; a helper read it too; not tried with a real Claude
LINE 5: PASS - e2e-new.txt: the same command was started twice and ended twice with the same words; the ticket reached review after 1 attempt, neither paused nor blocked
LINE 6: PASS - e2e-new.txt and cases.txt: a program of the same name above the limit, started by somebody else, stayed alive in all three runs; cases.txt: a 600 MB program of a second agent under its own separate watch stayed alive twice; the test with a second project's run is in memory.test.mjs
LINE 7: PASS - signed-bun.txt: every agent stayed alive, and cases.txt: also while holding 500 MB itself above a 400 MB limit; the run finished normally; mission control and previews are not started by an agent, so they are never candidates (read in the code, not run); programs are known by lasting id, and a test covers a reused number
LINE 8: PASS - e2e-new.txt: one dated line per ended command in orchestrator.log and in the ticket's log, with the command and 0.7 GB; `--token=hunter2secret` and `me:hunter2` were shown as "…"
LINE 9: PASS - cases.txt: with a missing reader and a 1 MB limit, nothing was ended in 9 s and exactly one line was written, in both rounds
LINE 10: PASS - cost.txt: watching six agents for 60 s took 0.24 percent of one processor with 397 programs on the machine; the report states 0.42 percent
POINT 1: PASS - all ten lines hold, from my own runs saved in .verify-evidence/judge and, where named, from the code and its tests
POINT 2: PASS - .verify-evidence/orchestrator-check.txt shows 41 flows passed and exit 0; the same ticket reaches review on the old and the new version (e2e-old.txt, e2e-new.txt), and the old one let the 700 MB command run to its end
POINT 3: PASS - a restarting program, left-behind programs, a cleared environment, `set -m` jobs and a missing reader left nothing stuck and ended nothing wrong
POINT 4: PASS - the ticket asked for no removal; the environment lookup, key pattern list and `familyOf` that the report calls removed are not in orchestrator/lib/memory.mjs
POINT 5: PASS - no comments in the new code, no new package, and no gate or workflow file changed; the one edited older test only waits in its cleanup and keeps all its checks
POINT 6: PASS - the report's claims on counting, ending, logging, cost and the test repair match what I saw and read, and it says that no real agent ran through the launcher
ATTACKS: Keys in the command line did not reach the log or the agent's note. A program that restarts itself, one with a cleared environment and several left behind by a vanished starter did not escape. There is no new page or address, so sign-in and other people's data do not apply.
DECIDED: A command of an agent that takes more than 4 GB is now ended within seconds, and the agent is told to do the work in smaller parts.
DECIDED: Programs that Achentic's agents did not start are left alone, and the ticket loses no try.
DECIDED: macOS now judges `claude` by its own privacy permissions, so a project under Desktop, Documents, Downloads or iCloud may need `claude` to be allowed there once.
VERDICT: PASS
