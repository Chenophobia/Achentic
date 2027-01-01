The change passes. I worked out how to start and use it from `README.md` and its scripts, because this project has no try-out skill. I used both versions through their real commands. My scripts and their output are in `.verify-evidence/judge/`.

**Blast radius**
- **What it does:** one new guard in `movePages` (`orchestrator/lib/move.mjs:225`). The rest is pages and tests.
- **The fact it is safe because of:** the guard runs before the notes draft, the branch and the paid writer. I proved this by running the real command: a refusal made 0 writer calls and left the repository and notes folder identical.
- **Cleared:**
  - `CLAUDE.md` missing, empty, only the pointer, or the pointer with Windows line endings moves exactly as in the old version.
  - Mission control answers the same in both versions.
- **Merge with today's master:** only the ticket files ACH-101 and ACH-102 conflict. The code and pages merge cleanly.

**Notes (none fails the ticket)**
- `setup/agent-user/README.md:37` links "ask for the check while it works" to a section of the setup guide that does not describe asking.
- The README lists the three Pocock commands but not the one-time `/mattpocock-skills:setup-matt-pocock-skills`, which the removed link's page named. Two of those skills ask for it themselves.
- If `CLAUDE.md` is a symlink to `AGENTS.md`, it is refused with a message that does not quite fit. The old version failed there too, after two writer calls.
- A `CLAUDE.md` holding the pointer plus only an HTML comment is refused as well, which follows the ticket's wording.
- `own-pages.test.mjs` runs `pages.test.mjs` a second time, about 4 minutes by the builder's count. GitHub's limit for that topic is 15 minutes.
- `CLAUDE.md:85` and `AGENTS.md:44` still ask for entries in the old log. Both are protected, and the builder reported them.
- I did not run the test files, as instructed. For line 1 I ran the guide test's own checking code and looked up the files the other two read.

LINE 1: PASS - On a copy without `docs/`, the guide check finds no problems (the old version finds 14 dead links), and every file `look.test.mjs` reads exists (the old one misses `docs/08-phases.md`); `pages.test.mjs` reads only fixtures and `orchestrator/standard`. `own-pages.test.mjs` runs all three on such a copy; I read it but did not run it, and the builder reports it passing. Wrong links and made-up settings planted in three guides were caught the same in both versions (`pages-probe.txt`, `strict-probe.txt`).
LINE 2: PASS - My own link counter over all 8 README files and `setup/SETUP.md` finds no link into `docs/`, no dead link and no missing heading (`pages-probe.txt`). Installing, starting, the weekly limit, the API key, the idea commands and declaring a check stand in them, and the new text is addressed to a person.
LINE 3: PASS - A search of the whole repository finds the old log named only in the protected `CLAUDE.md` and `AGENTS.md`, in the guard test, and in old tickets and work notes; `docs/05-unverified.md` is unchanged, and the two README pointers to it are gone.
LINE 4: PASS - With rules in `CLAUDE.md`, both the preview and `--yes` exit 1, name `CLAUDE.md`, say to put its rules into `AGENTS.md` first, and change nothing, seen twice; the old version overwrote the rules. Pointer, empty and missing files move as before (`move-probe.txt`).
POINT 1: PASS - All four lines hold, with proof in `.verify-evidence/judge/`.
POINT 2: PASS - Achentic's own check shows 41 flows passed and exit 0 in `orchestrator-check.txt`; the normal `move-pages` cases end the same in both versions, and mission control serves the same pages.
POINT 3: PASS - Eleven shapes of `CLAUDE.md`, including a 10 MB file, a symlink, a dangling symlink and a git-ignored file, lost no data and left no branch behind in the new version.
POINT 4: PASS - The links and log pointers into `docs/`, the `docs/08-phases.md` entry in `look.test.mjs` and the log-cutting code in `guides.test.mjs` are gone; I saw nothing unused left.
POINT 5: PASS - The changed code has no comments, adds no dependency, is one line in the orchestrator and comes with a test for it; no protected file was changed.
POINT 6: PASS - The report matches what I saw, including that Achentic itself will be refused until its rules have moved, and it says what was not verified.
ATTACKS: On throwaway projects I tried a 10 MB `CLAUDE.md`, symlinks, a git-ignored rules file, rules hidden after the pointer line, and `--yes` without a preview; rules were never lost. A path-walking address on mission control gave 404. Sign-in and other people's data do not fit this change.
DECIDED: The command that moves a project's pages now stops when `CLAUDE.md` still holds rules, so none are lost.
DECIDED: Achentic's README files and setup guide no longer depend on its old guide pages.
DECIDED: Achentic's own pages can move only after its rules are put into `AGENTS.md`, which is a separate change.
VERDICT: PASS
