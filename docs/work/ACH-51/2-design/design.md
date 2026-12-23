# ACH-51 design: ticket work never fills the disk

## Found
- Baseline: `sh scripts/gates.sh` with an empty TMPDIR passes 499 tests in 73 s and leaves 402 entries. About 40 test files call mkdtemp; most never remove.
- `claude()` in agents.mjs is the only place a Claude program starts; `runCheckLine` in pipeline.mjs the only place gates and checks start.
- Claude 2.1.212: `CLAUDE_CODE_TMPDIR=<d>` puts its files in `<d>/claude-<uid>`; if that path is over 44 bytes, shell commands fall back to the shared `/tmp/claude-<uid>`.
- A check run is time-limited by SIGKILL of its process group, so drive.mjs cannot clean up after that itself.
- Headless Chrome writes outside TMPDIR: app copies in `X/` (7,028), `com.google.Chrome.*` socket folders (7,254) and updater folders (3,138). The installed Chrome knows the `MacAppCodeSignClone` feature and `MAC_CHROMIUM_TMPDIR`.
- `state.json` is written in place, so a full disk truncates it. It needs a rename.

## Shapes considered
1. Tests: `t.after` per call (62 edits, needs `t`), or one `tempDir()` module that owns a per-process root, points TMPDIR at it and removes it on exit. The second also catches what child processes make.
2. Cleanup for agents, gates and checks: each caller removes its own, or one `inScratch(config, work)` that makes a short folder, hands it over as TMPDIR and removes it in `finally`. A sweep removes folders of this home whose recorded pids are all dead.
3. Chrome copy: close politely then delete leftovers, or never make the copy (`--disable-features=MacAppCodeSignClone`). The second also holds when Chrome is SIGKILLed.

## Chosen
The second of 1, 2 and 3. One owner per resource, removal in one place, nothing to search for afterwards.
- Folders: `<tryRoot>/ach-<hash of home>-XXXXXX`; tryRoot is `CLAUDE_CODE_TMPDIR` or `/tmp` from orchestrator.mjs (short), os.tmpdir() when unset (tests).
- Disk: `lib/disk.mjs` reads statfs; the pipeline, status.sh and mission control share it. The alert is the existing alert file (`disk-space`), posted and cleared by alerts.mjs.
- drive.mjs: one run folder as TMPDIR and MAC_CHROMIUM_TMPDIR, removed on exit.
- Sandbox settings are passed inline: a shared settings file holding a per-try path would be overwritten by the ticket built alongside.

## Removed or simplified
- Every `mkdtempSync(join(tmpdir(), ...))` in tests, with its imports and hand-written removals, becomes `tempDir(...)`.
- The `agent-settings.json` file and its write go.
- Four copies of "split the line and run it" (gates, merge checks, ship checks, tree setup) become one `runLine`.

## Files
orchestrator/lib/{scratch,disk}.mjs (new), agents, check, decisions, pipeline, proc, ship, state; setup/bin/keep-tickets-running.sh; orchestrator.mjs; mission-control/server.mjs, public/index.html; tools/verify/{drive,flows}.mjs, lib/harness.mjs; setup/status.sh; tests; READMEs, SETUP, docs/05.

## Risks
- A real sandboxed Claude run with `CLAUDE_CODE_TMPDIR` cannot be made from here.
- MAC_CHROMIUM_TMPDIR makes Chrome's socket path longer (limit 104 bytes); only a real check run shows it.
- A reused pid keeps a stale folder until a later run.
