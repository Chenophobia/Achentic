# Verdict on ACH-45: no private names in the public repository

**Goal:** no tracked file shows the owner's machine, account, name or live address, a test guards the host name and home folder, and nothing the orchestrator writes into a repository names a folder of the machine.

The change does this. The new guard test still has one gap that an earlier verdict reported. It's worth a small fix but doesn't block the merge.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 460 of 460 tests passing.
- **Project check:** it opens a browser, so I read the orchestrator's saved run: 50 flows passed, exit 0.
- **New tests on the old code:** in a temporary clone of `master`, the repository test failed and named the same four files and lines as the report. Both path tests failed there too. All pass on the branch.
- **Search of tracked files, `master` against the branch:**

| Detail | Before | After |
|---|---|---|
| Owner's name, lines | 42 | 0 |
| Live address, lines | 3 | 0 |
| Host name, lines | 4 | 0 |
| Account's name, lines | 5 | 0 |

- **Other files:** the text of both slide decks and the PDF is clean. So are the two of the six tracked screenshots I opened.
- **Runs the author did not make**, with a fake Claude, a fake `gh` and a temporary home folder. The gates, ticket and verdict all contained absolute paths:
  - a failed verdict merged by override with a note, and a ticket rejected with a note
  - a pull request with the check, the documentation check and the checklist comment
  - two tickets built side by side in worktrees

Nothing under `docs/work/`, in the pull request or in the comment held a full path. The private gate logs I checked kept theirs. This covers the override, review note and checklist routes that the report lists as untested.

## What I found
1. **The guard test misses a home folder path that directly follows a letter, digit, dot or dash.**
   - I ran its own pattern on sample lines. It missed `-I/Users/<you>/include`, `-C/Users/<you>/x`, `/System/Volumes/Data/Users/<you>/x`, a path right after an escaped `\n`, and a path right after a terminal colour code, each with a made-up account name.
   - It catches plain, quoted, `file://`, `=` and `host:` forms.
   - The cause is the `(?<![\w.-])` lookbehind at `orchestrator/test/private-names.test.mjs:11`. Only `/home/` needs it, because saved logs contain `projects/home/notes`. No tracked file has such a character before `/Users/`, so limiting the lookbehind to `/home/` closes the gap.
   - No tracked file has a missed form today.
2. **The notes don't mention that gap.** The design note says the test catches what a builder writes in its own notes, and `docs/05-unverified.md` says it fails on the next home folder. Both are slightly too strong.
3. **The path cutter leaves encoded forms alone.** URL-encoded paths, lower-cased paths and Claude's dash-joined folder names keep the account's name. The report says the account's name outside a path is not cut.

**Code quality:** `writeShared` and `appendNote` replace the arena's `save`, `commitNote`, its copy in `ship.mjs`, and the repeated folder-then-write steps. The change edits no gate, CI or `CLAUDE.md` file, and it merges with `master` without conflicts.

## What I could not check
- The browser flows myself, a real pull request on GitHub, or a run with real Claude.
- The arena's files with absolute paths in them. They use the same `writeShared` function.
- The process list, which the sandbox blocks. Everything I started ran in the foreground and ended, nothing listens on ports 7170 to 7179, my temporary clones are removed, and the working tree is clean.

CHECK done-check 1: PASS - A search finds no `.ts.net` host in a tracked file except the placeholder, and all four named places now hold it.
CHECK done-check 2: PASS - The only home folders left in tracked files are the allowed ones, the placeholder and shell patterns that name no account.
CHECK done-check 3: PASS - The test fails on the old code naming four files and lines and passes now, with one allowed list and no real names, though it misses a path glued to a preceding letter, digit, dot or dash.
CHECK done-check 4: PASS - The Known line in both ticket templates rules out a host name, address, login or folder of the owner's machines.
CHECK done-check A: PASS - Text lines with the owner's name went from 42 to 0, and the slide decks and the PDF do not hold it either.
CHECK done-check B: PASS - Lines with the live address went from 3 to 0, and the setup guide and both ACH-35 copies use `https://app.example.com`.
CHECK done-check C: PASS - Runs through the override, pull request, comment and worktree routes left no full path in saved files or sent text, while the private gate logs I checked kept theirs.
CHECK done-check D: PASS - The Known line in both ticket templates also says not to write the owner's name.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - The no-comments gate passes and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - The arena's `save`, `commitNote`, its copy in `ship.mjs` and the `copyFileSync` steps in `close()` were replaced by two shared functions.
CHECK lean: PASS - I found no near-duplicate of existing code and no import or function left unused in the changed library files.
CHECK notes: PASS - The files, removals, counts and before-and-after results in both notes match what I ran, apart from the unmentioned gap in the guard test.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`.

VERDICT: PASS+NOTES
