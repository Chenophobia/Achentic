The change passes. This project has no try-out skill, so I worked out how to start and use it from `README.md` and its scripts, and ran both versions through their real commands. My scripts and their output are in `.verify-evidence/judge/`. I did not run the test files, as instructed.

**Blast radius**
- **What it does:** it adds one guard to `movePages` (`orchestrator/lib/move.mjs:225`). Everything else is pages and tests.
- **The one fact it is safe because of:** the guard runs before the draft, the branch and the paid writer. I proved this with the real command: a refusal made 0 writer calls and left the repository and notes folder unchanged.
- **Cleared:**
  - A `CLAUDE.md` that is missing, empty or only the pointer (also with Windows line endings, a byte-order mark or no final newline) moves the same in both versions.
  - Mission control serves the same page, script and style in both versions.
  - The branch merges with today's master without conflict.

**Notes (none fails the ticket)**
- `setup/agent-user/README.md:37` links "ask for the check while it works" to a setup guide section that does not say how to ask.
- The README no longer leads to the one-time `/mattpocock-skills:setup-matt-pocock-skills`, which the page behind the removed link named.
- A `CLAUDE.md` that is a symlink to `AGENTS.md` is refused with a message that does not quite fit. The old version failed there too, after 4 writer calls over two previews.
- If `CLAUDE.md` is a folder, both versions stop with a raw system error. Nothing is lost.
- `own-pages.test.mjs` runs `pages.test.mjs` a second time, about 4 minutes by the builder's count. GitHub's limit for that job is 15 minutes.
- `CLAUDE.md:85` and `AGENTS.md:44` still ask for entries in the old log. Both are protected, and the builder reported it.

LINE 1: PASS - On a copy without `docs/`, the guide test's own checking code finds 0 problems (old version: 14), and every file `look.test.mjs` reads is there (old version misses `docs/08-phases.md`); `pages.test.mjs` uses fixtures and the standard folder, not `docs/`. `own-pages.test.mjs` runs all three on such a copy; I read it but did not run it, and the builder reports it passing. Both versions caught all 16 errors I planted in three README files and the setup guide (`pages-probe.txt`).
LINE 2: PASS - My own link search over the README files and `setup/SETUP.md` finds no link into `docs/`, no dead link and no missing heading (`links.txt`). Setup, start, weekly limit, API key, idea commands and declaring a check stand in them, written for a person.
LINE 3: PASS - A search of all tracked files outside `docs/` finds the old log named only in the protected `CLAUDE.md` and `AGENTS.md`, the guard test and ticket files; searching the numbered guides under `docs/` for "unverified" found no request for entries. `docs/05-unverified.md` is unchanged and the README pointers to it are gone.
LINE 4: PASS - With rules in `CLAUDE.md`, two previews and two `--yes` runs each exit 1, name `CLAUDE.md`, say to put its rules into `AGENTS.md` first, and change nothing; the old version overwrote the rules. Pointer, empty and missing files move as before (`move-probe.txt`).
POINT 1: PASS - All four lines hold, with proof in `.verify-evidence/judge/`.
POINT 2: PASS - Achentic's own check shows 41 flows passed and exit 0 in `orchestrator-check.txt`, the saved quick gates exit 0, and the normal `move-pages` cases and mission control's pages are the same in both versions (`move-probe.txt`, `mc.txt`).
POINT 3: PASS - 15 shapes of `CLAUDE.md`, two runs at once, and rules added between preview and `--yes` lost no rules and left nothing stuck (`move-probe.txt`, `race.txt`).
POINT 4: PASS - The guide rows and log pointers in the README files, the `docs/08-phases.md` entry in `look.test.mjs`, and `pageLines` and `LOG_STARTS` in `guides.test.mjs` are gone; I saw nothing unused left.
POINT 5: PASS - The changed code has no comments and no new dependency, is one line in the orchestrator with a test for it, and touches no protected file.
POINT 6: PASS - The report matches what I saw, including that Achentic itself is refused until its rules have moved, and it says what was not verified.
ATTACKS: On throwaway projects I tried a 10 MB `CLAUDE.md`, a symlink, a folder in its place, a git-ignored rules file, rules hidden after the pointer, two runs at once and rules added after the preview; no rules were lost. Addresses on mission control that climb out of its folder gave 404. Signing in and other people's data do not fit this change.
DECIDED: The command that moves a project's pages now stops when `CLAUDE.md` still holds rules, so none are lost.
DECIDED: Achentic's README files and setup guide no longer depend on its old guide pages.
DECIDED: Achentic's own pages can move only after its rules are put into `AGENTS.md`, which is a separate change.
VERDICT: PASS
