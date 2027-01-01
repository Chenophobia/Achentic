# ACH-83 design

## Part 1: the slowest tests (watcher's note, built first)
Found: `processesOnDarwin` reads every program's folder with `lsof` for each look, and `endProcesses` looks every 50 ms.
Measured here: `lsof` is about 11 ms + 0.3 ms per folder (148-165 ms for 420-450). `ps` is blocked in the builder's sandbox (setuid).
`parallel.test.mjs` before: 54.6 s user + 165.2 s system, 5,182 git starts, of which about 195 build example repositories.
Shapes: (a) cache folders per pid: a program that changes folder would be missed; (b) `ps` for the list, folders only for programs that pass the cheap tests first; (c) only look less often.
Chosen (b) plus (c): `ps` for the list, `lsof` as the list when `ps` is refused; folders asked only for programs that can matter
(started after the folder was made, not running when the ticket started, orphan, command, group), once per list; waiting loop
checks the signalled pids with `kill 0` and lists again only when all are gone or every 250 ms; concurrent waits share a list.
Git: on a Mac call the real program that `xcrun` names, unless another `git` is first on PATH. Example repositories: build once, copy.
Risks: a program older than the ticket or folder that only later moves into it is no longer ended (nothing an agent starts can be older).
The `ps` path cannot run in the sandbox: tested with a stand-in for both tools; without its own pid in the answer it falls back.

## Removed or simplified
- `pidsSnapshot(dir)` loses its folder lookup: "running before" is the list of pids, no `lsof`.
