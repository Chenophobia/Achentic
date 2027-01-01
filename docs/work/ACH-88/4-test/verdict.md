I read the README and the scripts to work out how to start it, because there is no try-out skill. I drove the real modules and the real orchestrator with a stand-in agent, and did not run the project's tests or gates. `.verify-evidence/orchestrator-check.txt` was missing, so I asked for the whole check myself: 41 flows passed, exit 0. My scripts and their output are in `/tmp/ach-ae38-xbZAXU/data-new`.

**The fault from the last round is fixed.** I saw each of these twice, at a limit of 0.4 GB:
- Four 250 MB programs whose starter had already ended were counted as one command (1.0 GB in the first run) and ended.
- `set -m` jobs, directly and through `bash -c`, were counted together and ended.
- Three separate 250 MB commands of one agent stayed alive.

**Blast radius.** The change is safe because only programs descended from an agent, or that macOS holds that agent responsible for, can be ended. I ran that with a stranger's program and a second project's program beside it, and both stayed. The launcher kept the environment names, a prompt of 300,000 characters and the exit code unchanged.

**Notes (none fails the ticket):**
- **Remaining gap:** if one command starts programs through several short-lived starters, and each program moves into its own session, they are counted apart. I saw this twice with two 250 MB programs. The README names exactly this limit, and the notes sent back with the ticket allow it where the origin cannot be told. Each program is still watched alone.
- **Missing `claude`:** the ticket is still blocked, but the reason is now a Python traceback instead of "spawn … ENOENT". The traceback does not name the missing program.
- **Passing read failure:** the log says "none is ended" once, although the next look works again and does end commands.
- **Program name:** the first word of a command line is shown as it is, so a program that puts a key in its own name would show it.
- **Moved-out memory test:** on macOS it skips itself when the machine does not move the memory out. My own made-up program was not moved out either, so I used programs already on the machine.

LINE 1: PASS - cases.txt and cases-second.txt: plain, piped, daemon, left-behind and `set -m` commands were each found and added up per command; the one gap is the limit named in the README
LINE 2: PASS - every command found above the limit was gone at the first or second look, 2.3 to 4.3 s after the agent started, with all its programs, also one that ignores polite signals; the default is 4 GB, and "0" and "abc" did not end a 300 MB program (stop.txt)
LINE 3: PASS - moved.txt: a program already on the machine had 670 MB resident and was measured at 2559 MB, others 40 against 191 and 47 against 146; the test "memory the machine has moved out still counts in full" exists
LINE 4: PASS - e2e-new.txt: the stand-in agent went on in the same session and got the command, 0.7 GB, the 0.3 GB limit and "Do the same work with less memory, for example in parts" through the real hook; a real Claude was not reachable here, as the report says
LINE 5: PASS - e2e-new.txt: the same command was started twice and ended twice with the same words; the ticket reached review after 1 attempt, neither paused nor blocked
LINE 6: PASS - a 700 MB program of the same name started by somebody else stayed alive in both rounds; second.txt: a second project's 700 MB program stayed while the first project's was ended
LINE 7: PASS - the agent stayed alive in every case, also while holding 300 MB itself; the run finished normally; mission control and previews are not below an agent, so they are never candidates (read in the code, not run); programs are known by lasting id and start time, and a test covers a reused number
LINE 8: PASS - e2e-new.txt: one dated line per ended command in orchestrator.log and in the ticket's log, with the command and 0.7 GB; `--token=hunter2secret` and `-u me:hunter2` were shown as "…"
LINE 9: PASS - odd.txt: with a missing reader and with one that ends at once, nothing was ended and one line was written over several looks
LINE 10: PASS - cost.txt: six agents for 60 s cost 0.76 s of processor time in all, of which a 2 s run already costs 0.70 s, so watching is about 0.1 percent; the report states 0.42 percent
POINT 1: PASS - all ten lines hold in my own runs, with output saved in /tmp/ach-ae38-xbZAXU/data-new
POINT 2: PASS - the whole check passed with 41 flows and exit 0 (.verify-evidence/check-result-1.txt); the same ticket reaches review on old and new, and stopping a run still ends its agent and commands
POINT 3: PASS - a deaf program, a daemon, a failing reader, nonsense settings, a stop halfway and eleven watches side by side left nothing stuck and ended nothing wrong
POINT 4: PASS - the ticket asked for no removal; the environment lookup, key pattern list and `familyOf` named in the report are gone from orchestrator/lib/memory.mjs, and it reuses `withFamily` and `holdsKey`
POINT 5: PASS - no comments, no new package and no gate file changed; the new behaviour has tests in orchestrator/test/memory.test.mjs
POINT 6: PASS - the report's claims on counting, ending, logging and cost match what I saw, and it names its limit and what was not verified, including that no real agent ran through the launcher
ATTACKS: Keys in arguments were hidden. Markup and a key in a program's name did not reach the log, because Python showed its own name. Line breaks and terminal codes were dropped. A very large prompt passed unchanged. There is no new page or address, so sign-in and other people's data do not apply.
DECIDED: A command of an agent that takes more than 4 GB is now ended within seconds, and the agent is told to do the work in smaller parts.
DECIDED: Nothing else on the machine is touched, and the ticket loses no try.
DECIDED: macOS now judges `claude` by its own privacy permissions, so a project under Desktop, Documents, Downloads or iCloud may need `claude` to be allowed there once.
VERDICT: PASS
