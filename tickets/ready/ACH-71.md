# Mission control stays quick while every builder is working

Short name: Quick page under load
In one sentence: The board answers in about a second also while all builders are working, instead of taking ten seconds and more.
Change: fixed

## Goal
The owner opens mission control while several builders are working and sees the board in about a second, as on a calm machine. Since version 2.8.0 the page's own work is quick. But the service that serves the live page is set to the operating system's lowest priority class, so the page is held back exactly when the machine is busy, which is when the owner looks at it.

## Done-check (must be able to pass or fail)
1. `setup/bin/launchd/com.achentic.mission-control.plist` asks for the class meant for programs a person is waiting on: its `ProcessType` is `Interactive`. The other service files keep their class. A test reads the service files and fails when the page's service is in the `Background` class again.
2. `sh setup/status.sh` says for the installed mission control service which class its file asks for, and when that is `Background` it says in one plain line that the page will be slow while builders work, with the commands that change it (`sh setup/bin/install-services.sh --replace`, then the `launchctl bootout` and `launchctl bootstrap` lines for that one service, because a `kickstart` keeps the class the service was loaded with). With the class set right it adds no warning. Tested against a folder of made-up installed files, not the real one.
3. Nothing is loaded, stopped or rewritten on the machine by this ticket's code. `setup/bin/update-running-copy.sh` and `setup/bin/install-services.sh` behave as before.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests of points 1 and 2 failing on the code as it is and passing after the change.
- Not possible in the builder's sandbox and not asked for: loading real services or measuring on the real machine. That is measured on the live machine by whoever filed this ticket.

## Known
- Measured on 2026-12-31 with version 2.8.0 live, three projects, 116 tickets.
  - Calm machine: each request of the page takes about 0.3 seconds.
  - Seven and more builders at work (load 20 to 35): the overview took 6 to 20 seconds, the worker list up to 16 seconds and once gave no answer within 40 seconds; with three pages open, requests ran into a 120 second limit. At the same moments the same data code in a separate process at normal priority needed 0.13 to 0.56 seconds per part, and the development copy (same code, no `ProcessType` line in its service file) needed 0.7 to 1.4 seconds per round where the live page took 1.5 to 7.4.
  - While answers took 14 to 16 seconds the live process used about 6 percent of one processor: it was held back, not busy.
  - Priorities as `ps -o pri` shows them: the live page's service 4, the development copy's service 20, a process started from a shell 31.
  - Side by side on a calm machine (load 5): two view-only copies of the server on spare ports at the same moment, one plain and one started in the background class (`taskpolicy -b`, priority 4). One page: 0.28 to 0.35 seconds per round against 0.71 to 0.99. Three pages at once: 0.6 to 1.0 against 1.7 to 2.6. An address that does not exist: 0.11 to 0.51 against 0.70 to 1.52. Same code, same data, only the class differs.
- `taskpolicy -B -p <pid>` does not lift a running service out of the class (tried, the priority stayed 4). The service file has to change and the service has to be loaded again.
- `setup/bin/update-running-copy.sh` restarts services with `launchctl kickstart -k`, which keeps the settings a service was loaded with. `setup/bin/install-services.sh` writes the files from the templates and only prints the `launchctl` lines; it leaves an existing file that differs alone unless `--replace` is given.
- On the owner's machine four of the five installed service files were made by hand before the templates existed and differ from what `install-services.sh` writes (they start scripts from the settings folder, not from the repository). That is why this ticket does not make a release rewrite installed service files: it would replace hand-made files unattended. The installed file of the page's service is changed by hand on that machine.
- `Background` fits the keeper, the alerts watcher and the sensors, which nobody waits for. Only the page's service changes.
- Not part of this ticket: the page's data code. Two observations for a later look, should the page still be slow under load after this change: one worker answers all requests one after another, so the machines list, which is only read from memory, waited 1.3 to 21 seconds behind other answers; and an address that does not exist took 284 to 357 milliseconds on the development copy where ACH-65 aimed for under 100.
- This ticket touches `setup/` and tests only. ACH-64, ACH-66 and ACH-70 are changing mission control's page at the moment and are not affected.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-71`. Do not push.
