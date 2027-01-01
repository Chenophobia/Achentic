# Verdict on ACH-84: every project explains itself in the same way

The goal is that every project has a README for people, one instruction file for any AI, and short checked notes per feature. The change does this. I found no fault that blocks it, but I did find five small ones. Two promises can only be proven with a real Claude.

## What I ran
- **Quick checks:** `sh scripts/gates.sh quick` printed `gates: quick ok`. I did not run the full round, because the ticket leaves it to GitHub.
- **Tests:** I ran 20 test files, and all 488 tests passed (86, 196 and 206). They include `pages`, `docs`, `private-names`, `orchestrator`, `parallel`, `decisions`, `release`, `tidy`, `notes` and `ship`.
- **Project check:** I read the orchestrator's run, made after the last commit. All 41 flows passed with exit 0.
- **My own runs:** I ran the page check on a fresh copy of the template, with notes I had broken myself.
    - It refused a dead link, a dead heading link, a missing file, an unmarked Files line and a feature missing from the map.
    - It accepted the clean project.

I also read every way out of the writer in the code: limit, pause, folder away, second verdict, clash and crash. The code matches the tables in the design note and in `orchestrator/README.md`.

## What I found (none blocks)
1. **The notes check has a gap.** A note whose Files section holds only an indented line, such as `  nothing named here`, passes with exit 0 although it names no file. The cause is the `/^\s+\S/` exception in `checkFileLine` in `template/scripts/check-docs.mjs`.
2. **One message gives wrong advice.** For a stray page, the check in a new project says "move it under docs/ or to docs/archive/". I put a page in `docs/` and it was refused with the same message.
3. **`move-pages` would stop in a project with no tracked `scripts/` folder.** Git reports the new folder as `scripts/`, and I confirmed `loosePaths` returns exactly that. By reading, `writeFirst` then treats it as a file that is not a page. Projects made from the template are not affected.
4. **The README commands leave out the settings loader.** `README.md:83` and `README.md:84` run the move commands without `setup/bin/with-env.sh`, which `setup/SETUP.md` uses. Nothing in the orchestrator loads the settings file itself, so they report `ACHENTIC_NOTES` as empty unless the shell has it. I found this by reading.
5. **The shared rules reach only agents the orchestrator starts.** A Claude opened by hand in a new project sees `AGENTS.md`, which does not mention `orchestrator/rules.md`.

**Older code that stays:** the template's page check still has `--affected`, the front matter check and the `docs/README.md` index check. Only projects with the old pages use them, and those have their own copy. They can go once the last project has moved.

**Design note and build report:** both match the code, and the report is open about what was not proven.

## What I could not check
- **A real Claude:** none could run here. Nobody has asked Claude in a new project whether it knows the rules, and nobody has seen what a real writer writes.
- **Achentic's own notes:** they are not written yet. The author tried the command on a copy with a stand-in writer.
- **The refused write to the notes folder:** it is shown by a stand-in that applies the settings, not by macOS refusing it.
- **More break attempts:** this session's permission rules refused my extra test file, `new-project.sh` with a stand-in home folder, and `move-records` and `move-pages` on a copy of Achentic. For these I relied on the author's tests and on reading.
- **Leftover processes:** I started no server, and nothing listens on ports 7300 to 7309. The sandbox does not allow listing processes, so I could not confirm more than that. My temporary copies are removed.

CHECK done-check 1: N/A - The files are right and pass their check, but asking a real Claude whether it knows the rules was not possible in this sandbox.
CHECK done-check 2: PASS - The shared rules stand in `orchestrator/rules.md`, the template's CLAUDE.md is one line, and a test shows the builder and the judge receive the rules.
CHECK done-check 3: PASS - A test run stopped a ticket that touched AGENTS.md with "Change touches protected files: AGENTS.md".
CHECK done-check 4: PASS - A fresh copy of the template holds only the three pages plus its ticket template, and the page check accepted it unchanged.
CHECK done-check 5: PASS - My broken notes were refused for a dead link, a missing file and a missing map entry, and tests cover missing parts and both lengths, with the one gap in finding 1.
CHECK done-check 6: PASS - The template has no change list and no page list any more, and its standard puts the how-tos under Usage in the README.
CHECK done-check 7: PASS - Two test tickets with a stand-in writer show no page change for a new colour, and a new note and how-to for a new feature.
CHECK done-check 8: PASS - Tests read what each stand-in agent was given, and the builder's write to the notes folder was refused under the settings handed to it.
CHECK done-check 9: PASS - Tests show drafts count at the merge, go with a dropped ticket, keep both changes, and are written again when the same sentence changed.
CHECK done-check 10: PASS - Without `--notes` the check read only the README and AGENTS.md, and the notes are checked before the judge's second look.
CHECK done-check 11: PASS - The writer's instructions say to correct or delete first and write only what it saw, and code throws away anything outside the guide pages.
CHECK done-check 12: PASS - A test shows a remark about AGENTS.md arriving as an inbox note while the file stays unchanged.
CHECK done-check 13: PASS - A test shows AGENTS.md refused above 200 lines, and the big-picture page is held to the stricter 100 lines.
CHECK done-check 14: PASS - A test moves the example app with a stand-in writer, shows every change first, and removes `docs` only after yes.
CHECK done-check 15: PASS - Achentic now has AGENTS.md in the same shape and a how-to in its README, and its README and setup guide stay.
CHECK done-check 16: N/A - The command exists, but Achentic's real notes need a real Claude and the real folder, which the ticket leaves until after the release.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore comment or other escape hatch.
CHECK comments: PASS - The no-comments check passed and the diff adds none.
CHECK subtract: PASS - The template lost its change list, its pages under `docs/` and 68 lines of copied rules, and one writer loop now serves all three uses.
CHECK lean: PASS - I found no near-duplicate, and the older parts of the page check stay only for projects that still have the old pages.
CHECK notes: PASS - The design note's table of exits and the build report match the code I read, including what they say was not proven.
CHECK docs: N/A - This repository has no `scripts/docs-standard.json`, though finding 4 names a README command that needs its settings loader.

DECIDED: Every new project now has a README for you, one instruction file for all agents, and a one-line file that points Claude to it.
DECIDED: Notes for the agents are drafts until their ticket is merged, and when two tickets change the same sentence it is written again so that both changes stay.
DECIDED: Existing projects stay as they are until you move them with a command that first shows every change.

VERDICT: PASS+NOTES
