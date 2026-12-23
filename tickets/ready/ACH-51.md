# Ticket work never fills the machine's disk

Short name: Disk stays free
In one sentence: Test runs and checks remove what they put into the temporary folders, and a run stops taking tickets and says so before the disk is full, so the machine no longer runs out of room because of ticket work.
Version: fix

## Goal
On 2026-12-23 the machine that builds the tickets ran out of disk space in the middle of a run: 142 MB were free of 228 GB. The orchestrator could not write its ticket records ("ENOSPC: no space left on device" on `state.json`) and blocked the ticket it was working on, and for ten minutes no command could be started on the machine at all. Four days earlier 115 GB had been free.

The space was held by leftovers of test runs. Almost every test that needs a folder makes one in the temporary folder and never removes it. Each builder, each gate run and each review runs the test suites again, so every ticket leaves thousands of folders behind, and nothing clears them.

After this ticket a test run, a gate run and a check leave the temporary folders as they found them, what a ticket's builders and reviewers leave behind is cleared when their try ends, and a run that finds the disk nearly full stops taking tickets and tells the owner, before anything fails.

## Done-check (must be able to pass or fail)
1. A run of the whole test suite (`sh scripts/gates.sh`) leaves no new entry in the temporary folder it was given: started with an empty folder as its temporary folder, that folder is empty again when the run has ended. This holds when every test passes, and a test added for this shows it also holds when a test fails or throws. On today's code this fails with hundreds of entries.
2. The same for the project check (`tools/verify`): after a run that passes and after a run in which a flow fails or the time limit ends it, no browser profile and no other folder of that run remains in the temporary folder.
3. A test browser that the check harness started leaves no copy of the browser's app behind. On macOS a Chrome that is killed leaves a copy of its app bundle in the user's `X` folder beside the temporary folder (`…/X/com.google.Chrome.code_sign_clone/`); after a check run, passed or failed, the number of entries there is what it was before. Where this cannot be tested in the gates (no Chrome in the sandbox), the builder says so and shows the count before and after from a real run of the check.
4. What the Claude programs of a ticket leave behind is cleared too: every builder, reviewer, documentation writer, researcher and judge that the orchestrator starts gets a temporary folder of its own for that try, and the orchestrator removes it when the try has ended, whatever the outcome (pass, fail, block, pause, a crash of the Claude program). A test with a made-up Claude program that writes files into its temporary folder shows the folder gone after each of these outcomes. A paused ticket's unfinished work is not kept there, so nothing is lost by this.
5. Leftovers of runs that ended badly (the machine restarted, the run was killed) do not pile up: when a run starts, per-try temporary folders that no running program of that home folder uses are removed. A test shows a stale one removed and one that a live process uses left alone.
6. Before a run takes a ticket, and before it continues a paused or sent-back one, it reads the free space of the disk that holds the home folder and of the disk that holds the temporary folder. Under a limit (`ACHENTIC_MIN_FREE_GB`, default 10) it starts no ticket, leaves the waiting tickets as they are (not blocked, not failed, no try used), writes one line to the log that names the free space and the limit, and the owner gets one alert for it through the same road as a blocked ticket, once and not once per ticket. Tickets already in flight finish. When there is room again, the next run takes the tickets as usual. Tests cover both sides of the limit with a made-up free-space reading.
7. `sh setup/status.sh` prints the free space of both disks and marks a value under the limit. Mission control's page shows a notice while the free space is under the limit and none otherwise; the notice names the free space, and its place and look follow the notices the page already has.
8. A write of the ticket records that fails half way leaves the earlier records whole and readable: a test in which the disk is full at the write (the write call made to fail) finds the old `state.json` unchanged, and the run reports the failure by its real name. If today's code already writes through a second file and a rename, the test is still added.
9. The tests of the repository pass as before, a full gate run takes no more than a tenth longer than today, and no test relies on a leftover of another test.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The count of entries in the gate run's temporary folder before and after, on today's code and after the change.
- For check 3: the count of app copies before and after a real check run on the machine, or a plain statement that it could not be run there.

## Known
- Measured on the machine on 2026-12-23, 08:45 UTC: the temporary folder of the Claude programs (`/tmp/claude-<user number>`, where every builder's and reviewer's shell commands put their temporary files) held 122,488 entries and 78 GB; the user's own temporary folder (where the orchestrator's gate and check runs put theirs) held 51,564 entries and 24 GB. One leftover is about 0.3 to 0.6 MB: a made-up home folder with a small git repository in it.
- The names tell where they come from: `arena-` 15,243, `check-docs-` 10,896, `orchestrator-` 9,486, `unattended-` 8,359, `ship-` 5,893, `publish-` 5,187, `parallel-` 4,563, `decisions-` 4,489, `client-` 3,847, then about sixty more prefixes with `mc-…`, `sensor-`, `errors-`, `intake-`, `tickets-`, `review-`. All are prefixes of `mkdtemp` calls in test files.
- In this repository 42 test files make temporary folders in 62 places, and 37 of those files never remove anything. `orchestrator/test/scripts-harness.mjs` is one shared place that makes them for many tests. One helper that makes a folder and registers its removal with the test runner (`t.after`, or `after` of `node:test`), used everywhere, is likely the smallest change; the builder decides.
- The check harness (`tools/verify/lib/harness.mjs`) removes its browser profile in `stopChrome`, but it stops Chrome with a kill, and a killed Chrome leaves its app copy behind: 6,957 copies were in `…/X/com.google.Chrome.code_sign_clone/` on that day, the oldest three days old. They share their content with the installed app, so they cost less than they look, but each still costs room and time to remove. Ending Chrome the polite way first (the browser's own close command over the debugging connection, then a wait, then the kill) lets it remove its copy; if that does not hold, remove the copy the harness's own Chrome made.
- The Claude program puts the temporary files of its shell commands into its own folder and takes another one from the setting `CLAUDE_CODE_TMPDIR`. The orchestrator starts every Claude program in `claude()` in `orchestrator/lib/agents.mjs`; `setup/bin/run-tickets.sh` passes `TMPDIR` on. Check the setting's name and behaviour against the installed program before relying on it.
- The records survived this time: both projects' `state.json` were whole afterwards.
- The other app built by this orchestrator has four test files that make temporary folders. Its tests are that repository's business; checks 4 to 8 cover it all the same, because the per-try folder and the limit are the orchestrator's.
- This touches the orchestrator, the tests, the check harness, `setup/status.sh` and one notice on mission control's page. It can be built beside other tickets.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-51`. Do not push.
