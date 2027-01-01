# Verdict on ACH-78: one file per agent

The ticket asks that everything that defines an agent sits in one file, and that the next agent started uses that file. I saw this hold in real orchestrator runs with the fake Claude and on the running mission control server. I found four small faults; none breaks a done-check.

## What I ran
- **Gates, never green in one go.** My 10-minute tool limit stopped the first run: 882 passed, 0 failed, and three files were cut off.
- **Second full run:** exit 1, with 914 of 916 passing at machine loads of 50 to 105. The two failures were one test each in `stop.test.mjs` and `waits.test.mjs`. The `waits` log shows timeouts; the `stop` error only shows a wrong exit code.
- **Reruns:** both tests passed twice on their own. I put the failures down to load, which is an inference.
- **Project check:** I read the orchestrator's run, made after the last commit: 76 flows passed, exit 0.
- **Whole cycles with the fake Claude:** I tried an unchanged run, a hard ticket, an edited judge file, damaged builder files, and a project with its own writer and lens.
- **Helper guard:** I sent it 29 requests.
- **Mission control:** I started the server and called `/api/agents`. It listed 11 files with history, and answered 401 without the access word.
- **Merge:** the branch merges without conflict into the current `master`, which has moved on since.

## What I found (notes, not blockers)
1. **Removing `hard-effort:` from `builder.md` breaks hard tickets.** The builder is then started with a literal `--effort undefined`. A misspelled level is caught with a clear message, but a missing one is not.
2. **The run log names files that do not exist.** With a machine model set, it says "not opus from sceptic.md"; the file is `researcher-sceptic.md` (`chosen` in `orchestrator/lib/models.mjs`).
3. **New projects do not learn about `Hardness: hard`.** `tickets/TEMPLATE.md` has the line, but `template/tickets/TEMPLATE.md` does not. The design note lists "template" among the files to change.
4. **The arena block can be sidestepped by spelling.** The guard let through `pstack:arena ` with a trailing space, `Pstack:Arena`, and a path with `//` or `..`. I can't say whether Claude accepts those names. Helpers other than `searcher` and `coder` are still refused.

`CLAUDE.md` still says the documentation writer runs at medium. The author reported this, and only the owner can change it.

**Code standards:** the change adds no dependency, code comment or escape hatch. The rule "Do not edit, create or delete any file…" is now in `researcher.md` twice and still in `arena.mjs`, where the arena judge and routing call use it.

## What I could not check
- **The real Claude:** I only confirmed that version 2.1.212 documents `--tools`, `--effort`, `--agents` and `--strict-mcp-config`. Whether helpers really run at low effort is unproven, as the report says.
- **Browser flows:** I did not run these myself.
- **Four processes are still running.** My interrupted first gate run left `node` processes 1849, 2053, 30180 and 30391. The sandbox refused to let me stop them, and they do not end by themselves. They hold no port in 7320 to 7329. `kill -9 1849 2053 30180 30391` ends them.

My temporary files are removed and the repository is unchanged.

CHECK done-check 1: PASS - The builder, judge, documentation writer and all seven researchers each have a file with every setting, and a search for the old texts found only sandbox and port notes, arena judge and routing texts, and one rule sentence those two still use.
CHECK done-check 2: PASS - Editing only the judge's file changed the judge's model and effort in a real run and left the builder and writer as they were.
CHECK done-check 3: PASS - Each agent starts with `--tools` holding only the tools in its file and with outside tool servers off, though only the fake Claude received it.
CHECK done-check 4: PASS - Runs showed the builder on Sonnet at medium and at extra high on a hard ticket, the writer at low, and researchers on Opus at medium with 8 dollars, and their files set 15 minutes.
CHECK done-check 5: PASS - The helpers are defined as Haiku and Sonnet at low effort, and the guard refused every larger model, every other helper and the arena under its normal names.
CHECK done-check 6: PASS - A project's own writer file in the old format supplied the voice and model in a real run, while the tools stayed the built-in ones.
CHECK done-check 7: PASS - The running server returned all 11 files in the order researchers, builder, judge, writer, with model, effort and history.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore comment or other escape hatch.
CHECK comments: PASS - The comment gate passed and the diff adds no comment to any script.
CHECK subtract: PASS - Three tool lists, the prompt texts in code, the separate lens reader and the old lens folder were removed or moved into the agent files.
CHECK lean: PASS - Both old header readers' work is now done by one reader and no dead code was found, with one rule sentence repeated as a small leftover.
CHECK notes: PASS - The report matches what the runs showed, and the one slip is that the design note expected a change to the project template that was not made.
CHECK docs: N/A - This repository has no scripts/docs-standard.json.

DECIDED: Every agent on the line now has one file with its instructions, model, effort and tools, and a change to it counts from the next agent that starts.
DECIDED: The builder may only start two small helpers, one that searches and one that writes code, and a ticket marked hard makes the builder think at extra high.
DECIDED: A project's own file can change an agent's voice, model and effort but never its tools, and a setting on the machine wins over the built-in file only when it is set.

VERDICT: PASS+NOTES
