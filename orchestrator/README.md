# Orchestrator

A plain script, not an AI. It takes tickets from the queue and walks each through the loop. It spends AI quota only where judgment is needed: building and judging, asking whether a ticket really has to wait for another, and, when a ticket or project asks, the arena and the documentation writer.

```
tickets/ready/<ID>.md
        │
        ▼
  builder (Sonnet, pstack) ──► checks ──► gates ──► check ──► judge (Opus, fresh process)
        ▲                        │          │         │              │
        └──── same session, finding as a bug report ◄─┴──── FAIL ◄───┤
                                                                     ▼
                     PASS: guide pages written and looked at, ticket closed on the branch, then merged
```

## Use

```sh
node orchestrator/orchestrator.mjs run --repo <app-repo>        # one ticket, or ACHENTIC_PARALLEL at once
node orchestrator/orchestrator.mjs run --all --repo <app-repo>  # until the queue is empty
node orchestrator/orchestrator.mjs status --repo <app-repo>
node orchestrator/orchestrator.mjs waits --repo <checkout>       # does each waiting ticket really have to wait? changes nothing
node orchestrator/orchestrator.mjs retry <ticket-id> --repo <app-repo>
node orchestrator/orchestrator.mjs cancel <ticket-id> --repo <app-repo>  # deletes its work; the description stays
node orchestrator/orchestrator.mjs decide --repo <app-repo>
node orchestrator/orchestrator.mjs review --repo <app-repo>
node orchestrator/orchestrator.mjs tidy --dry-run --repo <app-repo>  # what would go; without --dry-run it goes
node orchestrator/orchestrator.mjs security --repo <app-repo>        # the security checks over the whole project
```

The app repo is a clone that belongs to the orchestrator. It must be on the base branch with a clean tree and have gates (`sh scripts/gates.sh` unless set otherwise). The pstack plugin must be installed for it ([a new project](../setup/SETUP.md#a-new-project)).

The everyday way to run it, sandboxed and unattended, is the launcher in [setup/SETUP.md](../setup/SETUP.md), "Keeping a project running".

To queue work, commit a ticket to `tickets/ready/` on the base branch. It starts by itself; see "The queue".

## Ticket names and files

A ticket is `tickets/ready/<ID>.md`, where the id is the project's initials (the first three letters of a one-word name) and a number (`TN-6`). The orchestrator numbers tickets that come from the inbox; name one you write by hand the same way, with the next free number. Its title is the first heading in the file. Everything the ticket produces is saved by phase under `docs/work/<ID>/` on its branch.

A ticket says which heading of the release notes it stands under with a line `Change:`, one of three words:

- `new`: something new a person can do or see.
- `improved`: something that was there works or looks better. A ticket without the line counts as this.
- `fixed`: something broken now works.

The line sizes no version: the owner does that when asking for a release (see "Releases"). An old `Version:` line, in a ticket or in a decision log entry, is still read: `major` and `minor` as `new`, `fix` as `fixed`.

## The inbox

A file dropped into `~/.achentic/<app>/inbox/` is not yet a ticket: it has no number and nothing is built from it. At the start of every run, before taking a ticket, each inbox file in file name order either joins a ticket already waiting or becomes a new one. A file whose text holds a line `Add to: <id>` (read like `Depends on:`) joins `tickets/ready/<id>.md` instead, as long as that ticket is still in `tickets/ready`, has not started and is not judged: its text, minus its title and the `Add to:` line, is added to the target as a section `## Added <date>: <its title>` before that ticket's `## Constraints`, committed as `<id>: added: <its title>`, and the inbox file is gone — it never gets a number and never shows as a new idea. `status` and mission control show it, before that, as `<id>: addition: <its title>`. When the ticket it names has started, is merged, is rejected or does not exist, the file becomes a new ticket as usual, with the line kept as `Follows: <id>` and the run record saying why it could not join.

### How big a ticket is

Would the owner describe both pieces of work as the same result, in one sentence? If yes, they are one ticket, even across several screens — "the app works on iPhone and iPad" is one ticket, every screen included. If no, they are separate tickets that build side by side.

Never group by what happens to be waiting, by which files are touched, or by who asked when. Unrelated work is not added to a waiting ticket to save a number.

A follow-up joins its own ticket while that is open: a fix, a missing test or a small addition to a result that is not merged yet goes into that ticket, added to it while it waits with `Add to: <id>`, or sent back with a note once it has started. After it is merged, it is a new ticket.

`Depends on:` only when a ticket really needs the other one's result, with one line `Needs from <id>: <what it needs>` for each ticket it names. Ask of each: could this ticket be finished, with its own done-check passing, before the other one is merged? If yes, leave the wait out. If only a part of the other one's result is needed, put that part into the ticket that is built first, or let the later ticket bring it itself, so that the wait can go. Two tickets that change the same place are no reason to wait. Two tickets nobody has started that have the same result and depend on each other are one ticket.

Split one goal only when it is too big to build and check in one go, and say so in the ticket.

Before filing, read what is waiting (`orchestrator.mjs status`), apply the test above, and check the waits with `orchestrator.mjs waits --repo <the checkout the ticket lies in>`: it reads the tickets as they lie there, also uncommitted ones, answers the question above for every wait, changes nothing, and ends with an error when a wait can go. Then tell the owner the number the work went into.

## What one run does

1. Takes a lock. A lock whose process is dead is cleared. A program that takes the lock without being a run leaves `lock/errand` in it, so mission control does not show it as a run at work. Then it cleans up after a run that died (see "Stopping a run").
2. Skips if the disk is nearly full (see "Room on the disk"), the tree is dirty, the repo is off the base branch, or the daily cap is reached.
3. Creates `agent/<ticket-id>` from the base branch.
4. Runs the builder: `claude -p "/pstack:poteto-mode …"` on the ticket.
5. Checks the branch: there is a commit, the tree is clean, no protected file changed, and the builder's design note and build report exist.
6. Runs the gates, then the project's check if the app declares one (`ACHENTIC_CHECK`, else `scripts/check.sh`, else `tools/verify/drive.mjs all`), then its own security checks (see "Security checks"), in that order.
7. Runs the judge in a new process (see "The judge"). The code and the logs also call it the verifier or the reviewer. It cannot edit; if the repository changed while it ran, the verdict is void. It runs neither the project's tests nor the whole of its check: it tries the running app. For a project whose round runs at GitHub, see "All tests once, at GitHub".
8. On a pass, and after the documentation writer in a project with the documentation standard: saves the ticket, the gate output, the check output, the filled checklist and the verdict under `docs/work/<ID>/`, commits them on the branch, marks the ticket `review`. A second commit then writes the ticket's entry into the decision log, `docs/ADR.md`, and takes `docs/work/<ID>/` and the ticket file out of the branch (see "The decision log", also for the one case where it cannot). Once the branch is merged, the entry on the base branch is what keeps the ticket out of the queue. In these files, and in what is sent to a pull request, paths inside the checkout are cut to relative ones and the home folder is written as `~`; the files under `~/.achentic/` keep the full paths.
9. On a failed check, gate, security check or verdict: resumes the builder's session with the finding and tries again. Gates, check and judge share one count of three attempts. After the third no the ticket is blocked, and the reason says in plain words what stopped it. The count stays with the ticket after a pass: a no from a new judging, or from gates that fail with the base merged in, counts with the earlier ones, and judging again is not an attempt of its own. A merge conflict or a failing pull request check is no such no. Only your own send-back starts the count again.
10. Returns to the base branch and logs what happened. What the builder of a paused or blocked ticket had not committed is kept as a commit on the ticket's branch; anything else left behind is stashed. Nothing here posts anywhere; see "Alerts to Discord" for what does.

It never deploys, and never pushes to the default branch. It merges when `ACHENTIC_AUTO_MERGE=1` and the verdict is a plain PASS, when `ACHENTIC_AUTO_MERGE=notes` and the verdict is PASS or PASS+NOTES, or on a merge decision. Without one of those, a passing ticket waits as `review`. A ticket never reaches the base branch without the judge's verdict unless a person merges it. With `ACHENTIC_MERGE=pr` the merge is a pull request; see "Shipping each ticket through its own pull request".

## The queue

One small service, `orchestrator/queue.mjs` (`com.achentic.queue`, installed by `setup/bin/install-services.sh`), looks at every project every 15 seconds. When a project has a ready ticket, a note in its inbox, a waiting decision or a merging pull request, and no run of it is at work, it starts one (`setup/bin/run-tickets.sh`). It runs again after the machine restarts. The same work that a run left as it was is tried again after 15 minutes, or at once after you pause, resume or move something up.

The order in a project: finished tickets that came back from a conflict or are judged again at their turn to merge, breaking bugs (a ticket with a line `Breaking: yes`), tickets you moved up, tickets that others wait for, then the oldest (filed first; the number decides only between tickets filed together). Across projects the limits decide who gets a free place (see "How much is worked on at once"); among projects with the same claim to it, a breaking bug and then a moved-up ticket go first.

```sh
node orchestrator/orchestrator.mjs move-up my-app/MA-7           # ahead of all but breaking bugs and finished tickets
node orchestrator/orchestrator.mjs move-up my-app/MA-9 --both    # with the tickets it needs, in the right order
node orchestrator/orchestrator.mjs pause my-app my-other-app     # or all, my-app/MA-7, my-app/EP-2
node orchestrator/orchestrator.mjs resume my-app                 # resume all clears every pause
```

- A ticket that needs another one is not moved up alone; the refusal names the other one.
- A pause lets an agent finish its step, then the ticket waits with its work saved. That includes what an arena has found so far, and a reviewer's pass: the ticket merges after `resume`, without asking the reviewer again. Nothing new starts there until `resume`, and other projects use the places.
- A merge that had already begun is finished, and GitHub still merges a pull request that was already open. A merge you order yourself is carried out.
- Notes in the inbox of a paused project are still filed as tickets, which starts no agent.
- A breaking bug in a paused project waits too, and the alerts watcher says so within a minute or so of the ticket being filed.
- `resume <project>` while all are paused leaves each of the other projects paused by name. A ticket or epic cannot be resumed alone while its project, its epic or all are paused; the refusal says what to resume.
- Order and pauses are kept in `$ACHENTIC_HOME/workers/queue.json`, so a restart keeps them.
- A release of Achentic refuses while any run is at work, so `pause all` first and `resume all` after.

Mission control gives the same over HTTP, behind its sign-in: `GET /api/queue` lists what waits for your yes, what is being built and by which agent, and what comes next with the reason each ticket waits. `POST /api/queue/pause` and `/api/queue/resume` take `{"names": ["my-app"]}`, `/api/queue/up` takes `{"project": "my-app", "ticket": "MA-9", "both": true}`.

## Stopping a run

The queue starts a run again while there is work, so pause first (`orchestrator.mjs pause all`). Then press Ctrl-C in the run's terminal, or send its process SIGINT or SIGTERM:

```sh
pkill -TERM -f "orchestrator.mjs run --all --repo <app-repo>"
```

- **Agents and commands.** Every agent, gate run, check, `gh` call, `git push` and `git fetch` of the run gets SIGTERM, with everything it started, and SIGKILL two seconds later if it is still there. So do processes an agent or command left behind: those in its scratch folder, and, for what ran as part of a ticket's try, those in that ticket's checkout whose parent is gone and that were not there when it started. None of this needs the state folder, so a stop also ends them when that folder is gone or cannot be written, as on a full disk; the log lines then reach only the run's output.
- **Tickets.** Each ticket in work is saved as `resume` with the reason "The run was stopped". Unfinished changes become a commit on its branch, as at a pause, also when a reviewer or documentation writer was at work. The try that was cut off is not counted. The log has one line per ticket with its branch and commit. A stop raises no alert and leaves no note for the builder.
- **Merges.** A merge on this machine whose checks had not passed is undone, and the decision to merge is filed again. Tickets whose pull requests wait for GitHub stay as they are.
- **Without a stop.** A `git push`, `fetch` or `ls-remote` that hangs for 10 minutes is ended and reported as failed.
- **The run.** It removes its scratch folders, gives up the lock and exits 0. A git command that works only on this machine is waited for, so that it is not cut off halfway. If one hangs, a commit hook for example, the run ends hard 8 seconds after the signal: it kills everything it started, gives up the lock and exits 1. A second signal does the same at once. The next run then does the rest. However a run ends, also by an error of its own, it kills what it started that still runs, and what its agents and commands left in their temporary folders or, their parent gone, in a ticket's checkout.

**What an agent leaves behind** is ended as its try ends, before the ticket's next step, whether the agent was a builder, a reviewer, a documentation writer or any other. That is every process working in the agent's temporary folder, even one since deleted, and every process working in the ticket's checkout that has lost its parent and was not there before the try, each with its children. Processes of other tickets, other projects and programs of yours that still have their parent are left alone. With one ticket at a time the ticket's checkout is the project's own folder, so a program you detach there while an agent works (`nohup`, for example) cannot be told from the agent's and is ended too. Checks that the run makes outside a ticket's try, such as those of a merge or of a waiting pull request brought up to date, count only their temporary folder: a program of yours that appears in the project's folder meanwhile is safe, and a process such a check detaches into that folder stays. The log has one line for every process ended, with its number, its name and why.

The next run continues every stopped ticket on its branch, with the unfinished changes back in the checkout. If only the review was missing, only the reviewer runs.

A run can also be cut off while its own git command is changing the checkout of the base branch: merging a ticket, rebasing onto GitHub's default branch or committing. The run marks the checkout before every such command. The next run that finds the mark ends the git command if it still runs, aborts the rebase or merge, stashes what was half written (`orchestrator interrupted`, which the tidy step keeps and `status` names), returns to the base branch and does the work again. A file you edit in this checkout after a run was cut off and before the next one is stashed with it, and a merge you have half done there at that moment is aborted. A merge you finish and commit yourself is left alone. After a killed run, `retry --keep` is refused until the next run has saved the ticket's work.

A run that ends with an error of its own, such as a git command that fails, is not a stop. With one ticket at a time the next run blocks that ticket instead of trying it again by itself; `retry --keep` continues it.

A run that was killed or crashed could not do any of this, so the next run (or `decide`) does it before anything else. It ends the dead run's agents, which it knows by their scratch folders: a process working in such a folder, or one whose number or group is noted there and which works in the checkout noted there, each with everything it started. It also ends whatever still runs in a ticket's own worktree. Any other process in the main checkout is left alone after a crash, because nothing says whose it is; a server a dead agent left there has to be ended by hand. Agents of a run that is alive, and of other projects, are left alone too.

## The decision log

`docs/ADR.md` on the base branch holds one entry per merged ticket, newest first: id and title, the day it merged, the ticket's short name when it has one, the release notes group (`Change:`; older entries carry `Version:`) and the pull request number when there is one, the ticket's "In one sentence" line, and at most three sentences on what was decided. Those come from `DECIDED:` lines in the reviewer's verdict; without any, the entry says how the review went.

The work files stay in the branch until the review has passed. They remain readable afterwards in the branch's commits and in the pull request. A ticket that is sent back gets them back before its builder continues. Two open ticket branches both add to the log, and in a project with a `CHANGELOG.md` often a line at the same place in it. Every merge the orchestrator makes joins both by itself, so neither ticket goes back to its builder: the log's entries are put in order, and each changelog line stays in the section it was written into. The changelog is joined only when both sides added lines and neither changed or removed one; anything else is a real conflict. A merge by hand reports a conflict, resolved by keeping both.

A project with the documentation standard must list `docs/ADR.md` under `ignore` in `scripts/docs-standard.json`; until it does, its ticket files stay where they are. `status` (and `sh setup/status.sh`) and a line across the top of mission control say so until the line is there. That file is one of the project's gates, so the orchestrator never adds the line itself.

Tickets merged before the log existed are brought over by themselves, before the project's next ticket starts, as one change on the same road as a ticket's (a local merge, or a pull request from `agent/decision-log`).

## The judge

The judge works from [roles/judge.md](roles/judge.md), not from poteto-mode. The orchestrator adds the ticket, the checklist, the project's try-out skill (`.claude/skills/verify*` or `.cursor/skills/verify*`) and pstack's blast-radius. A ticket marked `Security: yes` or `Hardness: hard` also gets interrogate. It runs at medium effort, and at `xhigh` for `Security: yes`. The ticket's `Effort:` line does not change that.

Before it starts, the orchestrator checks out the version before the change in a temporary folder and runs the project's set-up command there. The judge gets that copy, two empty data folders and two halves of the ticket's ports, and starts both copies itself. The copy and the folders are removed when it ends, with everything started in them; a judge that is started once more gets its own.

**The checklist.** The lines are the numbered or bulleted lines under `## Checklist` in the ticket, or under `## Done-check` when there is none. The build report answers each one as `<number>. <what was made and where>` under `## Checklist`, and names anything else under `## Beyond the checklist`. The branch check sends a ticket back when an answer is missing, or when the builder changed any word of that section, also an introduction, a heading or a code block in it. The judge is given the section as filed beside the numbered lines. The judge answers with one `LINE <number>:` row for each line, one `POINT <number>:` row for each of the six points (`PASS`, `FAIL` or `DOES NOT APPLY`, each with its proof), an `ATTACKS:` row and the `VERDICT:` line.

**What the code reads.** One `FAIL` row stops the merge, also beside `VERDICT: PASS`. A passing answer with a missing row, `VERDICT: BLOCKED`, or a judge that the machine ended is judged once more without using an attempt. The second time the ticket is blocked with both reasons. The filled checklist is saved as `4-test/checklist.json` on the branch and in `~/.achentic/<app>/checklists/`, and mission control's server returns it as `judged` on the ticket.

**Code that changes after the verdict is judged again.** That includes code a merge of the base branch brings into the ticket's branch, also while its pull request waits. Auto-merge is switched off on the waiting pull request, and the merged branch is pushed only after the new verdict. With several pull requests open, one merge can therefore send others to the judge again. A base that brought only guide pages or record files does not. Guide pages are a `README.md`, a `CHANGELOG.md` and the Markdown under `docs/`; all other Markdown counts as code.

## Records in one folder

`ACHENTIC_NOTES` names one folder for notes and records, with a folder in it for each project. A project moves there when you say so, and until then everything above holds for it, whatever the setting says.

```
sh setup/bin/with-env.sh node orchestrator/orchestrator.mjs move-records --repo <app-repo>         # shows every change
sh setup/bin/with-env.sh node orchestrator/orchestrator.mjs move-records --repo <app-repo> --yes   # does it
```

The command writes the decision log, the descriptions of finished tickets and the release notes, reads them back, and only then removes `docs/ADR.md` (a commit on the base branch, or a pull request) and `~/.achentic/<app>/releases/`. It refuses while a ticket is being built or waits for a merge. A key in any of it refuses the whole move. A hand edit in the folder is committed to its history before Achentic writes over that file. A ticket whose description is not in Git history is named in the plan and gets its log entry only. The move is marked in the clone's own Git config (`achentic.recordsMoved`), so run it again after cloning the project anew. A second run never rewrites what the folder already says about a ticket: the plan names the entries that differ from the old log, and they are kept. If the pull request that removes the log is closed or conflicts, an alert says to run the command again.

```
<the folder>/
  mistakes.md
  <app>/
    decisions.md          the decision log
    tickets/<id>.md       a finished ticket, with links to its decision, epic and feature
    epics/<id>.md  features/<name>.md
    releases/releases.md  releases/v<version>.md
```

The folder is a Git repository of its own, with its history in `<the folder>.git` beside it and no remote. Code looks for keys before it saves anything, by their shape and against the keys in this machine's settings (a key of a shape it does not know can still get in); a refused note is named in an alert, never its content, and stays queued. A saved record leaves `~/.achentic/<app>/notes-outbox/`, which holds only what has not been written yet.

After the move, which tickets a commit holds is read from Git history: the merge that removed `tickets/ready/<id>.md`, a squash subject `<id>: … (#<n>)`, or a local `Merge agent/<id>`. Release notes take their words from the folder. No entry is written to `docs/ADR.md` on the base branch; a version cut before the move still has its own copy of the log, which is read, and which a fix released onto it keeps up to date.

Every look at the folder runs in a process of its own and is given up on after `ACHENTIC_NOTES_LIMIT_MS`. While the folder cannot be read there is one alert, no new ticket of a moved project starts and no release is made (`release --back` still works). A project whose `decisions.md` is gone gets an alert of its own. A record that could not be written, or holds a key, stays queued with an alert that names it. A ticket with `Breaking: yes`, and one already started, goes on; the latter waits before the judge. A moved project builds every ticket in its own checkout, so a breaking one can start while another waits, even past the number set for the project. What a breaking ticket wrote is saved when the folder is back. A run waits for that by itself, looking every `ACHENTIC_NOTES_POLL_MS`, and mission control writes what is left when no run is active. `status` only reports the folder and raises no alert.

## The review checklist, and posting it on the pull request

Every ticket is shown against the same list, [review/checklist.json](review/checklist.json): each gate by name, the project's check, each checklist line, the six points and, for an arena ticket, its lenses, winner and decision record. Each row is pass, fail or n.a. with a one-line reason, followed by the attempts and the cost.

Nothing new is stored for it. The gate rows are read from the saved `4-test/gates.txt` (its `gate:` lines and exit code), the check rows from `4-test/check.txt` (a ticket built before this change still carries `4-test/browser.txt`; its `[flow] PASS` and `[flow] FAIL` lines, when it ran browser flows), the line and point rows from `4-test/verdict.md`, the arena rows from `docs/adr/<ID>.md`, attempts and cost from `runs.jsonl`. A verdict written before the six points shows "not reported" for them.

```sh
node orchestrator/orchestrator.mjs review --repo <app-repo>
```

`review` finds the open pull request whose head is the published branch (`ACHENTIC_PUBLISH`), or the base branch (`ACHENTIC_BASE`) when nothing is published, takes every ticket whose verdict that pull request adds, and posts one comment per ticket with its checklist and the verifier's report folded underneath. It uses the `gh` login already on the machine. Running it again edits a comment only if its checklist changed, so it is safe to run after every push. With `ACHENTIC_PR_REVIEW=1` every `run` ends with it. It only describes commits that have been pushed, never pushes itself, and a failure is logged and does not fail the run.

At the start of every run, before taking a ticket, it applies the decisions waiting in `~/.achentic/<app>/decisions/`: merge, retry, restart or reject. `decide` does only that and is what mission control starts when the orchestrator is idle. See [mission-control/README.md](../mission-control/README.md#try-again). A merge runs `npm ci` if the lock file changed, the gates and the project's check on the base branch, and is undone if any fails. Each `run` saves its base branch and gate command in `~/.achentic/<app>/orchestrator.json`, which `decide` uses when the variables are not set.

## Publishing to GitHub by itself

`ACHENTIC_PUBLISH=achentic-tickets` names the branch on `origin` that the base branch is pushed to; it is remembered the same way as the base and the gates, and `ACHENTIC_PUBLISH=off` turns it off and is remembered too. Unset or `off`, a run pushes, fetches and asks `gh` about nothing, exactly as without this setting.

With it on, every `run` and `run --all` starts by bringing the base up to date: it fetches `origin`, and if the published branch's pull request has been merged, rebases whatever the base holds since the last push onto the fresh default branch (so a squash merge is picked up cleanly and a ticket merged locally in the meantime rides along), or if the pull request is still open and the default branch moved, merges it in, undoing the merge and logging it if that would conflict. At the end of the run, if the base now holds files the default branch lacks, it is pushed to the published branch (never forced), and a pull request into the default branch is opened or, if one is already open, has its tracked block (`<!-- achentic:tickets -->`) rewritten with one line per ticket it carries and a link to each verdict, leaving the rest of the body as it is. The pull request stays a draft, naming what it is waiting for, until no ticket is left that a next run could start, then it is marked ready. `review` finds this pull request by the published branch instead of the base, so the two can differ. Nothing here merges that pull request or pushes to the default branch.

## Shipping each ticket through its own pull request

`ACHENTIC_MERGE=pr` changes what a would-be merge does: remembered the same way as the base and the gates, and `local` (or unset) turns it off and is remembered too. Unset or `local`, every merge still happens with `git merge --no-ff` on the machine, exactly as above.

With `pr` on, a ticket that would be merged today — a plain PASS with auto-merge on, a PASS+NOTES with `ACHENTIC_AUTO_MERGE=notes`, or a merge decision — is not merged on the machine. Its branch is first brought up to date with the base and with GitHub's default branch if either moved (see "When two tickets meet" below). The branch is then pushed to `origin` as `agent/<ID>` and a pull request into the default branch is opened, ready and titled `<ID>: <ticket title>`, with the verdict and the verifier's notes in its body, or the existing one for that branch is reused. GitHub is asked for auto-merge with a squash (`gh pr merge <number> --auto --squash`), the ticket's status becomes `merging`, and the log line and the notice read "`<ID>: pull request #<n> opened, auto-merge requested`"; "merged" appears only once GitHub has actually merged it. `status` prints which pull request. `run --all` does not end while a ticket is `merging` (up to `ACHENTIC_PR_WAIT_MINUTES` without a change) — other, independent tickets build meanwhile, and the open pull request is looked at every 30 seconds (five minutes after `gh` fails), while that other build runs and not only between rounds: a closed pull request blocks it, and a failed check sends it back to the builder at once, with the failing test's own lines pulled out of `gh run view --log-failed` (each line that names a failure with what follows it, 120 lines at most, and the last 15; the last 60 when no failing line is recognised) rather than waiting for the next round and a summary that may not even name the failure. A merge is settled the same way, but only when the checkout the orchestrator itself would have to touch to level the base is free: with `ACHENTIC_PARALLEL` unset or `1`, that is the whole build, so a merge lands once the round ends, as before; with several tickets building at once in their own worktrees, the main checkout sits idle on the base throughout, so a merge there settles while the others keep building. A ticket freed up this way (an earlier dependency now merged) starts in the next free place at once, alongside whatever else is already building, instead of waiting for a new round. Rejecting a `merging` ticket closes its pull request with a comment and deletes the branch instead of only setting the local branch aside. `ACHENTIC_PR_REVIEW` posts the checklist on each ticket's own pull request instead of one aggregate pull request. `ACHENTIC_PUBLISH` still carries over to GitHub whatever the base holds that no ticket's own pull request does — a ticket filed or rejected while another's pull request was open; without it, one log line names those commits once nothing is left to build. For a project whose round runs on the machine, the orchestrator never merges a pull request itself, and it never pushes or force-pushes the base or the default branch; the repository needs "Allow auto-merge" on, and a ruleset or branch protection with required checks, since without required checks GitHub merges a pull request at once. Waiting on a `merging` ticket between rounds does not spend `ACHENTIC_MAX_PAUSES`; it has its own budget, `ACHENTIC_PR_WAIT_MINUTES`, counted from the last time any waiting pull request changed, not from the first wait.

### All tests once, at GitHub

A project says where its full round runs. `github` needs three things, all of them: `ACHENTIC_MERGE=pr`; a quick gate line (`ACHENTIC_QUICK`, or `<gates> quick` when the gate script knows the word); and the project's own word, `achentic.json` on the base branch with `{ "round": "github" }` (`ACHENTIC_ROUND=github` or `machine` overrides it for a run). Anything else is `machine`: the gates run on the machine after the builder, and the verifier does not run them again. GitHub runs tests for free only for public repositories, so check a private one's minutes and branch protection before its project says `github`. A ticket keeps the choice it started with.

With `github`:

1. After the builder, the quick line runs on the machine in place of the gates. The project's check runs as before, then the verifier, then the documentation writer. Nothing of the ticket is at GitHub yet, so nothing is tested there. A ticket that waits for your yes starts no tests either.
2. A ticket that may merge lines up. One ticket at a time has the turn to merge; building and judging go on side by side. The line is in the order the tickets finished, and one that came back from a conflict goes first. `status` and mission control say which ticket another one waits behind.
3. At its turn, and only then, the ticket takes in the base and GitHub's default branch. The quick line and the check run on the result, and the verifier judges it again when the base brought code. Then the branch is pushed once and its pull request opened, which starts all tests, on the code that merges.
4. Achentic merges the pull request itself (`gh pr merge --squash --match-head-commit <commit>`), only when every check of exactly that commit is green, one of them comes from a GitHub Actions run (checks of other services alone count as a round that never started), no workflow run on it is still going, and the verifier's pass covers it: later commits may only join the base or change records. Without one of the two nothing merges. Branch protection with required checks is still worth having. Then the next ticket has its turn.
5. A failed test goes back to the same builder with the failed check's lines. It is one of the ticket's tries. The turn goes to the next ticket meanwhile, and the same happens when the verifier turns the joined code down, when the owner pauses the ticket or when the account's usage limit stops it.
6. A round that was cancelled, ran out of time or never started is started once more without costing a try. When it happens again, running out of time goes to the builder with the slowest tests, and anything else blocks the ticket with the reason. While GitHub cannot be reached, answers with a server error or limits the rate, the ticket keeps its turn and is tried again at every look. Only an answer that is clearly a refusal (a rejected push, a 4xx, a GraphQL error) blocks it with what GitHub said: a refused push or pull request at once, a refused merge after `ACHENTIC_PR_STUCK_MINUTES`, ten by default.

So a ticket costs one round of tests. A second one comes only from a failed test, or when something other than a ticket reaches the default branch while the round runs: then the pull request takes that in and is tested again, because what merges has changed.

The log has one line for every commit Achentic sends to a ticket's pull request, and one for a round GitHub is asked to start again: what started it (the builder's change or fix, the join with the base, the records, the guide pages or a new pull request), how long it took from the push and how it ended, also a round Achentic stopped waiting for. The records are on the branch before it is pushed; the pull request's number is added to them when it has merged.

### When two tickets meet

A project whose round runs at GitHub joins a ticket with the base only at the ticket's turn, see above. The rest of this section holds for it from then on; for a project whose round runs on the machine it holds for every open pull request.

While pull requests wait, every look (30 seconds) also fetches GitHub's default branch and brings the clone's base level with it, settles the decision log's own pull request, and first records every ticket GitHub has merged. It then brings a waiting branch up to date, in a checkout of its own, when GitHub reports a conflict or when what reached the default branch touches a file the pull request touches, and pushes it. This also happens while a build runs. With one build at a time, the base itself is levelled once that build ends.

The gates and the project's check run again on the build machine only when the base brought something that can change their result. When all it brought is the decision log, `CHANGELOG.md`, ticket files or the work files of merged tickets, the branch is pushed without them and the log line says so. That list is `RECORDS` in [lib/closing.mjs](lib/closing.mjs). GitHub's own checks run on every push, as before.

A pull request never waits without a word:

- A conflict in any other file sends the ticket back to its builder, with the files named. It goes ahead of every other ticket for the next free place. A merged result that no longer passes sends it back too.
- A conflict the run cannot clear is logged once when it begins and once when it ends, and shows on the ticket in mission control and in `status`. After `ACHENTIC_PR_STUCK_MINUTES` the ticket goes back to its builder with the files named. If only record files are in conflict, no builder is called: the ticket is blocked with the reason, under Needs you, with a Blocked alert.
- A pull request that shows no check at all `ACHENTIC_PR_STUCK_MINUTES` after it was opened or last pushed is named the same way: no checks have started, and since when. One whose checks are running or have passed is never named.

## The documentation writer

A repository that has `scripts/docs-standard.json` and `scripts/check-docs.mjs` gets a documentation writer after the judge passed the code. A repository without them skips this. It runs on Sonnet at low effort.

- The standard is one JSON file: the pages a repository may have, the H2 sections of each kind of page in order, the front matter (`type`, `title`, `sources`), the words not to use and the length limits. `node scripts/check-docs.mjs` checks a repository against it. `move-pages` copies both files from `orchestrator/standard/scripts/`, and they are protected like the gates.
- The writer's file is `orchestrator/roles/docs-writer.md`, see [Agent files](#agent-files). A project replaces its voice with its own `tickets/roles/docs-writer.md`; a `model:` or `effort:` line there replaces the built-in one (a machine's `ACHENTIC_DOCS_EFFORT` still wins over `effort:`), and its tools stay the built-in ones.
- The writer reads the ticket, the design note, the build report, the diff and what the judge saw. The orchestrator runs `node scripts/check-docs.mjs --affected <base>` first and tells it which pages list a changed file in their `sources`. It changes pages only when something changed that matters, and writes `docs/work/<ticket>/4-test/documentation.md`: what it changed, the evidence, what it did not verify. Under `## For the owner` it names what only a person may fix; that goes into the verdict file and the pull request.
- It may touch guide pages only (a `README.md`, a `CHANGELOG.md`, the Markdown under `docs/`), and never a `CLAUDE.md`, `AGENTS.md` or `SKILL.md`, `docs/ADR.md`, `tickets/`, `orchestrator/roles/`, `.claude/`, `.cursor/`, `.github/` or another ticket's notes. If it touches anything else, also by moving or deleting it, its work is thrown away and it is asked again.
- After it, the orchestrator runs the check, and looks that each `npm run` script and each script file named in a shell block of a changed page exists: at the root, beside the page, or in a folder the page's `cd` or `--prefix` names. The output of the check is saved as `4-test/docs.txt`.
- Then the same judge, in the same session, reads the changed pages and ends with `PAGES: PASS` or `PAGES: FAIL`. A ticket that changed no guide page skips this.
- A failed check, a wrong page or a writer run that fails goes back to the writer, never to the builder. After two tries the ticket merges with the guide pages as they were, and the verdict file and the pull request say so.

## Several tickets at once

`ACHENTIC_PARALLEL=3` lets one run take up to three ready tickets and build them at the same time. Left unset it is 1, and everything above holds unchanged for a plain `run`.

### How much is worked on at once

Two numbers can be changed while runs are going, in mission control under Workers or with one command:

```
node orchestrator/orchestrator.mjs limits                 # the numbers, with what is in use
node orchestrator/orchestrator.mjs limits total 0         # pause everything; any other number starts again
node orchestrator/orchestrator.mjs limits my-app 2        # agents for one project
```

- **The total** (0 to 100) counts every agent at work for any project on the machine: builders, reviewers, documentation writers, researchers, and the helpers they start. Claude sessions you talk to yourself are not counted.
- **Mission control sets the total.** It reads the machine every 8 seconds. After 3 bad readings in a row (memory tight or critical, disk under `ACHENTIC_MIN_FREE_GB`) it takes one away, never below 3. A total under 3 set by hand stays, and a busy processor takes nothing away. After 8 good ones in a row (memory fine, processor under 75%, 25 GB free) while work waits (a ticket, a step, or a helper refused in the last two minutes) it adds one, but not within 10 minutes of taking one away. Anything in between changes nothing. A total of 0 set by hand is left alone. `ACHENTIC_MC_HOLD_TOTAL=1` stops mission control from setting it. Without mission control there is no total until one is set by hand.
- **A project's share** counts agents, and the shares never add up to more than the total. Under a lower total each project gives up a fair part and keeps at least one while there are enough; the numbers you set come back when the total rises. A project with a share of 0 that you set is paused. Without a total the number counts tickets, and unset it is that project's `ACHENTIC_PARALLEL`.
- **Borrowing.** A project may use places another one does not use. When the owner of a place has work, it gets the next one; a ticket under way is never stopped for it.
- Numbers saved by an earlier version are fitted into the total at mission control's first start, and the Settings page says once what changed.
- **The Claude plan.** `GET /api/limits` gives the total, the shares, the machine and the plan's five-hour and weekly use. The use is recorded from the agents' runs and is "not known" unless Claude sent a percentage in the last 15 minutes.
- Total and shares are kept in `$ACHENTIC_HOME/workers/` and win over the settings. A running run sees a change within ten seconds.
- **Lowering stops nothing.** No new ticket starts until the project is below its cap; a ticket under way finishes its step, and its next step waits while the total is used up, ahead of new tickets. Projects take turns for a free worker.
- **Zero pauses.** No new ticket, agent or helper starts, also not the next step of a ticket under way. A total of 0 does this for every project, a cap of 0 for one. The run stays alive and goes on when the number is raised.
- A helper that would go over the total is refused at once, and the agent does the work itself. The `Workflow` and `SendMessage` tools are off for these agents, because the agents they start or wake again cannot be counted.
- A skill marked `context: fork` starts an agent of its own, so it is a helper like any other: counted while it runs, refused when no worker is free. It is recognised by its file, a skill or a command, in the project's or the personal `.claude` folder or in an installed plugin, under its folder or file name or the `name:` written in it. One whose file is in none of these, such as a skill built into Claude Code, is not counted.
- A worker is free again when its agent ends, however it ends. After a killed run it stays counted only as long as its agent still lives.
- `run --all`, and any run once a number is set, gives each ticket its own checkout. Port blocks are handed out across all projects, so no two tickets share one. A run's own `ACHENTIC_MC_PORT` is kept out of them, and moves to the next free port if a ticket already holds it. A ticket keeps its ports while any agent or command of it lives, even after its run is killed.

With more than one place, or under either number:

1. Each ticket gets its own checkout, a git worktree in `$ACHENTIC_HOME/<app>/worktrees/<ID>` on `agent/<ID>`, made from the base branch. The app repo itself stays on the base branch the whole time.
2. `npm ci` runs in each checkout when there is a `package-lock.json` (`ACHENTIC_TREE_SETUP` replaces that command). If it fails the ticket is blocked.
3. Each ticket gets ten ports of its own, 4510 to 4519 for the first, 4520 to 4529 for the second and so on (`ACHENTIC_PORT_BASE`). `PORT` is set to the first of them for the builder, the gates, the check and the verifier, and the agents are told to stay inside their ports and never stop a process they did not start.
4. Builder, checks, gates, the project's check and verifier run per ticket exactly as above, all tickets side by side.
5. Each ticket lands the moment its own verdict is in — pushed, merged, or marked `review` — without waiting for the others; a slower sibling keeps building regardless.
6. With `ACHENTIC_AUTO_MERGE=1` and a PASS: if the base branch moved because an earlier ticket of the same run was merged, the base is merged into the ticket's branch first. A clean merge reruns the gates and the project's check there. A conflict, or a clean merge that fails those checks, goes back to the same builder session as a finding, and the whole loop including the verifier runs again. The same holds with `ACHENTIC_MERGE=pr` while the round runs on the machine; with the round at GitHub the joining waits for the ticket's turn (see "All tests once, at GitHub"). Finished tickets take turns to merge, one at a time, and a ticket sent back gives up its turn: the others merge meanwhile, it keeps its place among the tickets being built, and it is brought up to date again on its next turn. All its rounds after the first lost turn share `ACHENTIC_MAX_ATTEMPTS` tries, then it is blocked. A ticket that has to wait for a turn says in the log and in mission control which ticket it waits behind, and logs when it goes on. Blocked, paused and `review` results need no turn. Your own decisions and the inbox are taken in only while no merge holds the turn, and they hold the turn while they are taken in: a merge that comes up meanwhile waits, also while GitHub is slow to answer, so taking a merge back never takes a filed ticket or a note with it. Then the branch is merged into the base. The check runs there once more. The gates run there again when anything differs from what already passed them on this machine, apart from the records Achentic writes itself; a guide page written after the gates is such a difference, the changelog too.
7. Each checkout is removed as soon as that ticket lands, not held until every ticket started alongside it is done. Anything uncommitted in one is first kept or stashed, as in step 10 above.
8. A free place never waits: the moment one opens — a sibling landed, the account's limit paused a ticket, a decision set one aside — the next ready ticket starts there at once, with a port range none of the others holds. The inbox and any pending decisions are taken in whenever a place frees, and every ten seconds while anything builds or waits, exactly as at the start of a round. A ticket held on `Depends on:` joins in the moment that dependency merges, even mid-build. The account's limit still pauses only the ticket that hit it; the others keep building, but no new ticket starts until that pause is due.

The daily cap still counts every ticket started, so a run never starts more than the cap has left, even when a place frees mid-run. All tickets share one Claude account: three at once use the weekly limit three times as fast, and may hit rate limits a single run would not.

### Tickets that build on each other

Tickets started together all begin from the same base, so one cannot see another's work. If a ticket needs an earlier one, say so in the ticket with a line of its own:

```
Depends on: TN-6, TN-7
Needs from TN-6: the list of saved places, because this screen shows it.
Needs from TN-7: the names of the map's colours.
```

Such a ticket stays in the queue until every ticket it names is merged into the base branch. This holds with or without `ACHENTIC_PARALLEL`. A ticket with only the `Depends on:` line is read the same way.

A run does not take these lines on trust. For every wait on a ticket that is not merged yet, an agent that did not write the ticket (the verifier's model, read-only) answers one question: could this ticket be finished, with its own done-check passing, before the other one is merged?

- `needed`: the wait stays, and the reason is kept with it.
- `only a part is needed`: the wait stays, and the part is named. To let it go, put that part into the ticket that is built first, or let the later ticket bring it itself.
- `not needed`: the run takes the wait out of the ticket in one commit, leaves the line `Not waiting for TN-7: <reason>` for the builder, and starts the ticket as soon as a place is free.

All open waits of a project go into one question, asked beside the builds, so a ticket that waits for nothing does not wait for the answer. A run with nothing else to build stays for the answer and meanwhile looks at the queue, the inbox and the decisions once a minute, so what is filed then starts before the check ends. The answers are kept in `~/.achentic/<app>/waits.json`; the same text is asked about once, a changed ticket again. When no usable answer comes (a limit, the time limit, a reply that cannot be read or is unclear), the waits stay as written and show as not checked yet, and the run asks again after the next ticket lands, and so does the next run.

Two things need no agent. A wait that another wait already covers is taken out as `Not waiting for TN-6, covered by TN-7: …`, and put back if TN-7 stops leading to it. A ticket that waits in a circle, for itself, or for a ticket that does not exist or was rejected is named with that reason as one that can never start.

`status` and mission control show for each waiting ticket what it needs from which ticket and what the check found. `orchestrator.mjs waits` asks the same before a ticket is filed. It also says when two tickets nobody has started have the same result and belong together, and it ends with an error when a wait is not needed, is needed only for a part, has no `Needs from` line, can never end or could not be checked.

### The arena: research and decide before building

Building is the easy part of a ticket; choosing the design is where extra agents pay off. A ticket can ask for an arena with a line of its own:

```
Arena: scalability, speed, sceptic
```

or `Arena: 3` for the first three lenses of the default order, or `Arena: auto` to let a routing call decide. The orchestrator itself then runs these steps before the builder starts, each agent a separate read-only run with its own cap:

1. **Routing** (only with `auto`). One cheap call reads the ticket and answers `ROUTE: FAST` (one builder, as usual) or `ROUTE: ARENA` with the two to four lenses whose disagreement is most useful. No usable answer means the fast path.
2. **Research.** One researcher per lens, all started at once. Each traces the code, may search the web, and returns a proposal from its lens, including what existing code it would remove.
3. **Critique.** Each researcher is resumed, reads the others' proposals, gives its strongest objection to each and what it would steal, and revises its own. Also at once. `ACHENTIC_ARENA_CRITIQUE=0` skips this round.
4. **Decision.** A judge that wrote no proposal scores them against the rubric and crowns one or merges parts of several. It ends with `WINNER: <lens>` or `WINNER: MERGED`.
5. **Build.** The builder is told to read the decision and build exactly that. Gates and the verifier are unchanged.

Everything is saved in the ticket's branch under `docs/work/<ticket>/2-design/arena/`: `<lens>.md`, `<lens>-critique.md`, `decision.md`.

What goes wrong and what happens: a researcher that fails or returns nothing is left out; with fewer than two proposals the arena is skipped and the ticket is built the plain way; a failed critique keeps that researcher's first proposal; a judge that fails or names no winner leaves the proposals for the builder to choose from; any arena agent that changes the repository voids the arena and blocks the ticket. The arena is held once, not again when a finding is sent back.

`Crew: N`, from the earlier version where the builder started its own helpers, still works and now means `Arena: N`.

#### The parts you can swap

| Part | Where | How to change it |
|---|---|---|
| Lenses | [`roles/researcher-*.md`](roles/) | One file per lens: its settings in the front matter, then what to argue for. What every researcher is told is in [`roles/researcher.md`](roles/researcher.md). Built in: minimalist, sceptic, scalability, speed, user-advocate, architect, wildcard. An app adds or replaces lenses in its own `tickets/arena/lenses/` |
| Default order | `ACHENTIC_ARENA_LENSES` | `Arena: N` takes the first N of this list |
| Rubric | [`arena/rubric.md`](arena/rubric.md) | What the judge scores. It always scores net simplicity, scalability and speed, so every decision weighs them even when no lens argues for them. An app replaces it with `tickets/arena/rubric.md` |
| Model per lens | `model:` in a lens file | That researcher runs on that model |
| Another model family | `engine:` in a lens file, and one function in the `ENGINES` table of [`lib/agents.mjs`](lib/agents.mjs) | Only `claude` exists today. A lens naming an engine that is not there counts as a researcher that did not answer |

#### What the judge remembers

Two layers, the project's own first.

- **Decision records.** Each decision is also written to `docs/adr/<ticket>.md` in the app's repository, on the ticket's branch, so it merges with the ticket. It is Markdown with YAML front matter (`title`, `ticket`, `date`, `winner`, `lenses`, `tags`) and `[[ticket]]` links to the earlier records it builds on, so the folder opens as an Obsidian vault as it is. Before deciding, the judge and the routing call are given an index of the newest 60 records, one line each with file, title and tags, and open the ones that match. Edit or delete a record like any other file.
- **Shared lessons.** One-sentence lessons that hold for any project. A curated list ships in [`arena/lessons.md`](arena/lessons.md). When a judge ends with a `LESSON:` line, the orchestrator adds it to `~/.achentic/lessons.md` with the ticket and date, once. The judge is given the newest 40 lines of both, whole. Where a lesson and the project's records disagree, the records win. The file on the machine is not in version control; move a lesson worth keeping into `arena/lessons.md`.

#### Cost and time

Not measured with real Claude. Estimate for three lenses: three research runs and three critiques on the builder's model, one judge run on the verifier's model, roughly $4 to $10 and 10 to 20 minutes on top of the ticket. Each round takes as long as its slowest agent, not the sum. Every arena run has its own cap (`ACHENTIC_ARENA_MAX_USD`), so the worst case for N lenses is `2 × N × cap` plus one verdict cap for the judge.

### Subtract first

Every ticket, with or without an arena: the builder is told to look first for what the ticket lets it delete, merge or simplify, to do that before adding, and to list it under "Removed or simplified" in its design note and in its report. The verifier is told to say where the change duplicates what existed, leaves old code dead, or added beside code it could have replaced; unused files and exports and copy-pasted blocks are already caught by the gates (knip and the duplicate check), so it looks for what those cannot see. In the arena, proposals must say what they remove and the rubric counts net simplicity double.

## Security checks

Every ticket of every project gets three checks of Achentic's own after the gates and the project's check. They run again when a ticket with new commits is judged again or resumes, when the base branch is brought in during a build, and after the documentation writer. The reruns right at a merge run the gates and the project's check only; every push is still searched for keys. The project sets nothing up.

| Check | Looks at | Stops the ticket when |
|---|---|---|
| Keys | every line, message and new file name of every commit the branch adds | it finds a key of a known form, or a long random value directly beside a word such as password or token: before or after it, with nothing between but spaces, quotes, brackets, bold or table marks, `=` or `:`, or one joining word such as `is` |
| Unsafe code | changed JavaScript and TypeScript: six rules in [lib/unsafe.mjs](lib/unsafe.mjs), plus the security rules of the project's own Biome (1.8 or newer) where it has Biome | the ticket brings a finding the base did not have |
| Packages | `npm audit` on the lockfile, only when the ticket changes the packages | the ticket brings a hole of level high or critical; one that was there before gives a note. Where the base had no lockfile, npm works one out for it, to tell old from new |

Correct code that is reported all the same is written another way: the builder gets the accepted forms of the rule with the finding. They are these.

| Rule | Accepted |
|---|---|
| command-from-text | a fixed program started with execFile or spawn without a shell, each value as its own argument |
| query-from-text | ? parameters for values; for a column or table name a fixed table, Number() around a number, or a variable checked first (a list with has or includes, an anchored pattern with test or match, in, Object.hasOwn, some with ===, a comparison with fixed texts that returns, a check named like isSafeName, or a cleaner assigned back to the same name, or cut to listed characters with replace(/[^a-z0-9-]/g, "")) |
| input-as-code | textContent, res.type("text/plain") before send for a page that is only text, a function with escape or quote in its name around the input, replace(/</g, "&lt;"), a value cut to listed characters with replace(/[^a-z0-9-]/g, ""), or JSON.parse instead of eval |
| path-from-input | basename() around the name, startsWith or relative against the folder, or a variable checked first (a list with has or includes, an anchored pattern with test or match, in, Object.hasOwn, some with ===, a comparison with fixed texts that returns, a check named like isSafeName, or a cleaner assigned back to the same name, or cut to listed characters with replace(/[^a-z0-9-]/g, "")) |
| redirect-to-input | a fixed path, new URL("/page", request.url), url.origin + "/page", startsWith("/") and not startsWith("//"), a check of url.origin, or a variable checked first (a list with has or includes, an anchored pattern with test or match, in, Object.hasOwn, some with ===, a comparison with fixed texts that returns, a check named like isSafeName, or a cleaner assigned back to the same name, or cut to listed characters with replace(/[^a-z0-9-]/g, "")) |
| weak-random | randomUUID or randomBytes from node:crypto, or crypto.getRandomValues |

A redirect also accepts the app's own address read through `nextUrl`, `window.location` or `c.req.url`, a path of the app on it, and a prefix held in a variable; it stays reported when input can change the host.

A finding sends the ticket back to its builder with the file, the line and the rule, and counts as one of the tries. A check that cannot run (no internet for `npm audit`, Biome named but not installed or older than 1.8, packages without an npm lockfile) blocks the ticket. A folder below the root that names Biome and has nothing installed is read by Achentic's own rules only, and the saved output says so. The value of a key is never kept: logs, saved output and shared files show its kind and place, and nothing tries the key.

Before every push the commits that are not yet on GitHub are searched for keys again, and a hit stops the push. A key has to leave the history; deleting it in a later commit is not enough. The notes folder refuses the same forms ([lib/keys.mjs](lib/keys.mjs)) and some looser ones of its own.

A false alarm is allowed by a line in `scripts/security-allow.txt`: `<rule> <path>:<line> <reason>`. It is read from the base branch and protected like a gate, so only a pull request the owner asked for adds one.

`security --repo <path>` runs all three over a whole project. What it finds goes to `~/.achentic/<app>/security/`, readable by you only; the screen shows numbers. It exits 2 when a check could not run to the end.

A small set of rules can not find everything, so the judge still looks at every change for security. The unsafe-code rules cover JavaScript and TypeScript only, and the package check npm only.

## Blocked at once, no retry

- A security check that cannot run.
- A change to `scripts/security-allow.txt`, `scripts/gates.sh`, `scripts/no-comments.sh`, `scripts/check-docs.mjs`, `scripts/docs-standard.json`, `biome.json`, `tsconfig.json`, `knip.json`, `AGENTS.md`, `CLAUDE.md`, `.github/` or `.claude/`.
- A change to the `scripts` in `package.json`.
- A builder run that errors, times out or goes over its spending cap (expired login, runaway run). The account's usage limit pauses the ticket instead.
- A judge that could not judge, twice: it errored, answered `VERDICT: BLOCKED` or left a row out.
- A judge that changed the repository.
- An arena researcher, judge or routing call that changed the repository.
- A branch for the ticket that already exists.

A blocked ticket stays out of the queue until `retry`, which keeps the old branch as `stale/<ticket-id>-<time>`, or Try again in mission control, which continues on its branch (Start over there does what `retry` does). A rejected ticket moves to `tickets/rejected/`, never runs again, and its work is deleted (see "What is cleaned up, and when").

## Nothing a ticket's build can touch the live mission control

What a run changes in the environment of every process it starts for a ticket — builder, documentation writer, verifier, gates, the check — and why:

- `ACHENTIC_MC_PORT` (inside the ticket's own port block) and `ACHENTIC_MC_HOST=127.0.0.1`. A stray `node mission-control/server.mjs` run by hand inside a build then never takes port 4400, the live page's own.
- `ACHENTIC_HOME`, a throwaway folder made for that attempt under `$ACHENTIC_HOME/<app>/attempt-homes/<ticket-id>/`. So a process started for the build never reads or writes the real `~/.achentic`.
- `PORT`, the start of the ticket's own port block. So a server the agent starts by hand stays inside the ports the prompt tells it to use.
- Everything else, `CLAUDE_CONFIG_DIR` included, is inherited unchanged from the orchestrator's own environment. The builder and verifier are real `claude` processes; an empty or different one logs them out ("Not logged in") and drops the session mission control's Live view reads, so the orchestrator never substitutes its own.

This holds even when `ACHENTIC_PARALLEL` is 1: every ticket now gets a port block from `ACHENTIC_PORT_BASE`, not only tickets built together. When a ticket's attempt ends, the orchestrator ends every process left running whose working directory is inside the repository, that was not there when the attempt started, and whose parent is process 1 — with everything that process started: SIGTERM, then SIGKILL five seconds later if it is still there, one log line per process ended, so nothing the build left behind outlives it without also ending an unrelated shell or another session's work in the same clone. In the worktree path, used when `ACHENTIC_PARALLEL` lets more than one ticket build at once, that same cleanup instead ends everything still inside the worktree, right before it is removed, since nothing there belongs to anyone else. See [mission-control/README.md](../mission-control/README.md#nothing-a-ticket-can-shadow-the-live-page) for the other half.

## Memory of the agents' commands

While an agent is at work, the run reads every 2 seconds how much memory each command of that agent and its helpers takes. One command is every program it started that shares its session or process group, or has the same starter, directly or through others the run has seen; their memory is added up. The number is the physical footprint on macOS, which `top` shows and which includes what was moved to the disk (`VmRSS` plus `VmSwap` on Linux). A command above `ACHENTIC_COMMAND_MEMORY_GB` is ended at once with everything it started (SIGKILL).

- Only programs that one of the run's own agents started are ever ended. Nothing is picked by name, folder or size, and the agent, the run, mission control and previews are never candidates. A process number that has gone to another program is recognised by its start time.
- The agent goes on in the same session. A hook hands it the command, the memory, the limit and the advice to work in parts; every helper reads it once. No try is counted and the ticket is not paused or blocked.
- The ticket's log and `orchestrator.log` get a line per ended command. It shows the program, its flags and file names; every other word is shown as `…`, so no value that could be a key is written down. The agent reads the same words.
- If the memory cannot be read, nothing is ended and the log says so once. macOS needs `/usr/bin/python3`, which comes with the command line tools.
- A background command is still watched after its shell has gone, macOS's own programs and a cleared environment included. Each agent is started through a small launcher that makes macOS hold the agent responsible for everything it starts.
- **For the owner:** macOS therefore judges `claude` by its own privacy permissions, not by those of the program that started the run. A project under Desktop, Documents, Downloads or iCloud may need `claude` to be allowed there.
- **One limit of the adding up:** programs that each moved into a session of their own are counted apart when macOS can not tell that they share a starter, because each had a different one that ended before the run's first look, or it ended before the program had finished starting.
- **Not covered:** a program that macOS itself starts on request (`open`, `launchctl`) is not the agent's. On Linux a command whose shell has gone is not watched.

## Room on the disk

- Every Claude program, gate run and check gets a temporary folder of its own, `/tmp/ach-…`, as `TMPDIR`; a Claude program also as `CLAUDE_CODE_TMPDIR`. It is removed when that try ends, whatever the outcome. Folders left by a run that was killed are removed when the project's next run starts, once the agents that used them are ended.
- Before a ticket is started or continued, the free space on the disks of the home folder and of the temporary folder is read. Under `ACHENTIC_MIN_FREE_GB` nothing starts: waiting tickets stay as they are, tickets being built finish, and one alert is posted (`alerts/disk-space.txt`). It clears itself at the next run that finds room.
- Under `ACHENTIC_WARN_FREE_GB` mission control and `status` warn. `status` also prints the free space, and what took the most at the last clean-up.

### What is cleaned up, and when

The tidy step runs right after every merge and cancelled ticket, at the start and end of every run, and when a release is confirmed live. It works out what may go from what is on disk, so a step that failed is tried again by the next one.

| When | What goes |
|---|---|
| A ticket is merged | Its checkout, its preview, its branches here (`agent/<ID>`, `kept/<ID>`, `stale/<ID>-…`) and `agent/<ID>` on GitHub, and the stashes the orchestrator made for it |
| A pull request without a ticket is merged | Its branch, here and on GitHub |
| A version is confirmed live | Everything saved inside its tickets: outputs under `logs/`, the agents' session records under `~/.claude`, their lines in `orchestrator.log`, `run-<date>.log` and `keeper.log`, the judge's list under `checklists/`, the words of its log under `ticket-logs/`, and a sensor ticket's pictures under `sensor-evidence/`. The description stays |
| A project with no command that puts a version live | Saved outputs only, `ACHENTIC_KEEP_OUTPUTS_DAYS` days after the merge. `release` only makes a version there, so nothing more goes |
| A ticket is cancelled (`cancel <ticket-id>`) | All of the above at once. A run that is building it stops its agents first and never merges it, and its open pull request is closed. The description stays, marked as cancelled |

- A branch goes only if the merge is proven to hold its last commit. One that is not merged, or got new commits afterwards, stays and is listed by `status`, one on GitHub as the last clean-up saw it. A commit GitHub itself added to the pull request, as "Update branch" does, is fetched before this is judged. A branch without a ticket that any pull request was ever made into, such as `develop`, is taken to be a long-lived one and stays. Each removed branch and stash is first written with its commit to `~/.achentic/<app>/restore.tsv`; `git branch <name> <commit>` or `git stash apply <commit>` brings it back for as long as git holds the commit.
- A ticket that was taken back with `release --back` counts as waiting for a release again, so what is still saved of it stays.
- Before a ticket's branch goes, its description is copied to `~/.achentic/<app>/descriptions/`, for a ticket whose text the base branch never held.
- Session records are removed only by the exact session id Achentic noted itself (`sessions.tsv`, `runs.jsonl`). Your own chats are never touched.
- After a release, only the Docker images of the live version and the one before it stay. An image counts as the app's only when its `org.opencontainers.image.revision` label is a commit of the repository; images without that label are left alone. An image a container uses stays.
- Also removed: preview home folders that no running preview uses, and Docker's build cache older than a day. `ACHENTIC_TIDY_DOCKER=off` keeps the step away from Docker. A Docker that is installed and answers with an error is a failed clean-up, shown as a warning.
- At the start of a run the project's repository gets `receive.denyDeletes` and `receive.denyNonFastForwards`, unless it is bare or has them set. A copy made with `git clone` has the project as its `origin`, and could otherwise delete a waiting ticket's branch there.
- Never removed: work that is not merged (a stuck ticket is listed with its size), tickets that wait for a release, app data and backups, settings, and the cost and time of each run (`runs.jsonl`).
- Each clean-up appends what it removed, how much came free and what failed to `~/.achentic/<app>/cleanup.log`. A failure shows as a warning in `status`.
- Mission control ends a preview nobody has had a connection to for an hour. Opening it starts it again.

## Settings

Environment variables, all optional.

| Variable | Default | Meaning |
|---|---|---|
| `ACHENTIC_HOME` | `~/.achentic` | State, logs and lock, one folder per app |
| `ACHENTIC_BASE` | `main` | Base branch |
| `ACHENTIC_GATES` | `sh scripts/gates.sh` | Gate command |
| `ACHENTIC_QUICK` | `<gates> quick` when the gate script knows the word | The quick checks of a project whose round runs at GitHub. See "All tests once, at GitHub" |
| `ACHENTIC_ROUND` | what `achentic.json` on the base says, else `machine` | `github` or `machine`: where the full round of tests runs |
| `ACHENTIC_STOP_LIMIT_MS` | 8000 | How long a stop may take to save the work before the run is cut off |
| `ACHENTIC_PUBLISH` | unset | Branch on `origin` the base is pushed to and a pull request kept up on; `off` turns it off. See "Publishing to GitHub by itself" |
| `ACHENTIC_MERGE` | `local` | `pr` ships every would-be merge as the ticket's own pull request with GitHub auto-merge instead of merging on the machine; remembered like the base and the gates. See "Shipping each ticket through its own pull request" |
| `ACHENTIC_CHECK` | unset | Command run after the gates to check the running app; remembered like the base and gates. Unset falls back to `scripts/check.sh`, then `tools/verify/drive.mjs all`, then no check. `off` turns it off |
| `ACHENTIC_LIVE_POLL_MS` | `5000` | How often `release` asks whether the released commit is running, in milliseconds |
| `ACHENTIC_DAILY_CAP` | `3` | Tickets started per day; continuing a ticket paused at the account's usage limit does not count. The launcher in `setup/bin/` raises it to 8 |
| `ACHENTIC_MIN_FREE_GB` | `10` | Free space in GB under which no ticket is started or continued. See "Room on the disk" |
| `ACHENTIC_WARN_FREE_GB` | `25` | Free space in GB under which mission control and `status` warn |
| `ACHENTIC_KEEP_OUTPUTS_DAYS` | `7` | For a project with no command that puts a version live: days after the merge for which saved outputs are kept |
| `ACHENTIC_TIDY_DOCKER` | unset | `off` keeps the tidy step away from Docker |
| `ACHENTIC_NOTES` | unset | The folder for notes and records. Unset, everything stays where it is. See "Records in one folder" |
| `ACHENTIC_NOTES_LIMIT_MS` | `10000` | How long one look at that folder may take before it is given up on |
| `ACHENTIC_NOTES_POLL_MS` | `30000` | How often a waiting run looks for the folder again |
| `ACHENTIC_PARALLEL` | `1` | Tickets built at the same time, until a cap is set for the project. See "How much is worked on at once" |
| `ACHENTIC_PORT_BASE` | `4510` | First port handed to a ticket's own block of ten, whether it builds alone or alongside others |
| `ACHENTIC_TREE_SETUP` | `npm ci` when there is a lockfile | Command that prepares a ticket's checkout when building several at once |
| `ACHENTIC_MAX_ATTEMPTS` | `3` | Builder attempts per ticket |
| `ACHENTIC_BUILD_MAX_USD` | `25` | Runaway guard for one builder run, API-equivalent. Going over blocks the ticket |
| `ACHENTIC_VERDICT_MAX_USD` | `8` | Same for one judge run |
| `ACHENTIC_DOCS_MAX_USD` | `5` | Same for one documentation writer run |
| `ACHENTIC_DOCS_MINUTES` | `20` | Timeout for one documentation writer run |
| `ACHENTIC_DOCS_MODEL` | `sonnet`, from its file | Model for the documentation writer, unless the project's own file names one |
| `ACHENTIC_BUILDER_MODEL` | `sonnet`, from its file | Model for the builder |
| `ACHENTIC_VERIFIER_MODEL` | `opus`, from its file | Model for the judge and the wait checker |
| `ANTHROPIC_DEFAULT_SONNET_MODEL`, `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_HAIKU_MODEL` | set by the repository in `lib/models.mjs` | The models `sonnet`, `opus` and `haiku` mean for every agent and helper. See [setup/SETUP.md](../setup/SETUP.md#which-models-the-builds-use) |
| `ACHENTIC_BUILDER_EFFORT`, `ACHENTIC_VERIFIER_EFFORT`, `ACHENTIC_DOCS_EFFORT`, `ACHENTIC_ARENA_EFFORT` | from the agent's file | Effort level for the builder, the judge (and the wait checker), the documentation writer and the researchers. See "How hard each agent thinks" |
| `ACHENTIC_JUDGE_EFFORT` | `xhigh` | Effort level for the arena judge |
| `ACHENTIC_ROUTER_EFFORT` | `low` | Effort level for the routing call |
| `ACHENTIC_PR_STUCK_MINUTES` | 10 | How long a pull request may stay in a conflict the run cannot clear before its ticket goes back to the builder or is blocked, and how long one may show no check before it is named. See "When two tickets meet" |
| `ACHENTIC_PR_REVIEW` | unset | `1` ends every run with `review`, which covers only pull requests still open then |
| `ACHENTIC_BUILD_MINUTES` | `60` | Builder timeout |
| `ACHENTIC_VERDICT_MINUTES` | `30` | Judge timeout, and the arena judge's |
| `ACHENTIC_ARENA_AUTO` | off | `1` sends every ticket without an `Arena:` line through the routing call |
| `ACHENTIC_ARENA_LENSES` | `minimalist,sceptic,scalability,speed,user-advocate` | Order that `Arena: N` picks from |
| `ACHENTIC_ARENA_CRITIQUE` | on | `0` skips the critique round |
| `ACHENTIC_ARENA_MODEL` | `opus`, from their files | Model for researchers, unless a project's own lens names one |
| `ACHENTIC_JUDGE_MODEL` | the verifier's model | Model for the arena judge |
| `ACHENTIC_ROUTER_MODEL` | the arena model | Model for the routing call |
| `ACHENTIC_ARENA_MAX_USD` | `8`, from the researcher files; routing `3` | Cap for each research, critique and routing run. The judge uses `ACHENTIC_VERDICT_MAX_USD` |
| `ACHENTIC_ARENA_MINUTES` | `15`, from the researcher files | Timeout for each research, critique and routing run |
| `ACHENTIC_GATES_MINUTES` | `10` | Gates and check timeout |
| `ACHENTIC_COMMAND_MEMORY_GB` | `4` | Memory one command of an agent may take before it is ended. See "Memory of the agents' commands" |
| `ACHENTIC_AUTO_MERGE` | unset | `1` merges a plain PASS into the base branch on this machine, after gates on the base; PASS+NOTES and blocked tickets wait for you. `notes` merges PASS+NOTES too; the notes stay in the ticket's `4-test/verdict.md` |
| `ACHENTIC_READ_LIMIT` | `30` | Percent of a project's code an agent should need to read. `status` and mission control warn when the last ten tickets average more |
| `ACHENTIC_PAUSE_MINUTES` | 30 | Fallback wait after the builder hits the account's usage limit, used only when the limit message names no time, or one more than six hours off. Otherwise the ticket continues one minute past the time the message names, in the zone it names or the machine's own |
| `ACHENTIC_MAX_PAUSES` | 12 | How many account-limit waits, and how many day-rollovers past the daily cap, `run --all` sits through before it gives up. Waiting on a `merging` ticket does not count against this; see `ACHENTIC_PR_WAIT_MINUTES` |
| `ACHENTIC_PR_WAIT_MINUTES` | 60 | How long `run --all` keeps polling a ticket's own pull request with no change in any of them before it ends the run and names the pull requests it leaves waiting; the next run picks them up at its start |
| `ACHENTIC_SANDBOX` | unset | `1` runs both agents inside Claude Code's sandbox. See [setup/agent-user](../setup/agent-user/README.md) |
| `ACHENTIC_GH_BIN` | `gh` | Used by the tests to substitute a fake |
| `ACHENTIC_HEARTBEAT_URL` | unset | Pinged with the result after every run. See [sensors/uptime-kuma](../sensors/uptime-kuma/README.md) |
| `ACHENTIC_CLAUDE_BIN` | `claude` | Used by the tests to substitute a fake |

## Agent files

The builder, the judge (called the verifier in the code), the documentation writer and each researcher have one file in [`roles/`](roles/). The front matter holds the settings, the text below it holds the instructions, and a `## ` heading starts a text used only in that situation. `{name}` is filled in at the start. The files are read at every start, so a change counts from the next agent. `git log` of a file is its history, and mission control's `/api/agents` lists them all.

| Setting | What it does |
|---|---|
| `name`, `description`, `order` | What the agent is called and where it stands in the list |
| `model`, `effort`, `hard-effort`, `security-effort` | Which model, and how hard it thinks; `hard-effort` is the builder's level for a ticket marked `Hardness: hard`, `security-effort` the judge's for `Security: yes` |
| `tools` | Every tool the agent has. One that is not listed cannot be used |
| `skills` | The skills it is started with |
| `helpers`, `helper-effort`, `<helper>-tools` | The only helpers it may start, their models, level and tools. A larger model and pstack's arena are refused |
| `max-usd`, `minutes` | A researcher's limit per round |

The environment notes every agent gets (the sandbox, its ports) are added by the orchestrator. The arena judge, the routing call and the wait checker have no file yet.

## How hard each agent thinks

Every agent is started with an effort level: `low`, `medium`, `high` or `xhigh`. The builder's helpers work at `low`; the helpers of any other agent work at its level. The level is chosen in this order, the first that says something wins:

1. The ticket's `Effort:` line, for every role that works on the ticket except the documentation writer and the judge. A `Security: yes` ticket is judged at `xhigh` whatever else is set.
2. The role's `ACHENTIC_<ROLE>_EFFORT` setting on the machine. An empty one counts as not set.
3. The level in the agent's file (`effort:`, or the builder's `hard-effort:` for a ticket marked `Hardness: hard`); `xhigh` for the arena judge and `low` for the routing call, which have no file.

A setting that is not a level ends `run` and `waits` at the start with a sentence that names it. A ticket whose `Effort:` line says anything else is blocked when it is taken up, before an agent has started. The level replaces what the orchestrator's own environment and the Claude settings files say, so `CLAUDE_CODE_EFFORT_LEVEL` is no longer used. Every record in `runs.jsonl` has the level in `effort`.

## pstack runs at its defaults

The orchestrator does not restrict how pstack works. pstack may hand parts of a ticket to subagents on larger models, or build competing versions and pick one (its arena). `--model sonnet` sets the lead agent only. Do not run `/pstack:setup-pstack` with a reduced budget unless you want to cut usage.

What that means for usage: a simple ticket has cost $3 to $4 API-equivalent, and the one ticket where pstack ran its arena cost $15 and took 28 minutes. The caps above are set to let that through and stop only a runaway. The daily ticket cap is the brake that protects the weekly limit.

## Development copies

A project can have one copy on the build machine that always shows the newest merged state, so changes can be tried before they are released. It gets one by a file, `<home>/<app>/development.json`; a project without the file has none.

```json
{
  "command": "npm ci && DATABASE_FILE=$DEVELOPMENT_DATA/app.db npm start",
  "port": 4600,
  "url": "https://<machine>.<tailnet>.ts.net:8445",
  "data": "/Users/<you>/development-data/my-app",
  "production": ["/Users/<you>/my-app/data"]
}
```

| Key | Meaning |
|---|---|
| `command` | Builds and starts the app, run by `sh -c` in a checkout of its own. It gets `PORT`, `HOST=127.0.0.1`, `DEVELOPMENT_DATA` (the data folder) and a temporary folder of its own in `TMPDIR`, and must stay in the foreground, without changing its working folder. No other `ACHENTIC_*` setting is handed to it but `ACHENTIC_HOME` |
| `port` | The port the copy is reached at on this machine. The two ports after it (`port+1`, `port+2`) are used by the app itself, so keep all three free |
| `url` | The address you open, for example what `tailscale serve --bg --https=8445 http://127.0.0.1:4600` gives. `http://127.0.0.1:<port>` when left out |
| `data` | The copy's own data folder, a full path. It is kept between updates and never emptied |
| `production` | Folders of production data. The copy refuses to start when `data` is, holds or lies inside one |
| `startWithinMinutes` | How long a new state has to build and answer. 10 when left out |

`orchestrator/development.mjs` keeps the copies, run as a service (`sh setup/bin/install-services.sh`). Every 30 seconds it looks at each project's base branch, in the clone and on its remote, whether or not a run is active.

- **A new tip** is checked out and started beside the running one. Only when it answers at `/` does the address move to it, and the old one is ended. Merges that arrived together are taken in one step.
- **When it does not come up**, the old one keeps running at the same address and one alert names the project, the ticket and the reason. The same commit is not tried again while something is running; the next merge is, and clears the alert.
- **It comes back** after a crash and after the machine restarts. Stopping the service ends every copy, and removing `development.json` removes the copy (not its data).
- **It does not update** while less disk is free than `ACHENTIC_MIN_FREE_GB`, and says so.
- It leaves one checkout in `<home>/<app>/development/`, its data, its state and `<home>/<app>/development.log`, cut at 1 MB.

`sh setup/status.sh` lists each copy with its state, commit and the free space.

## Releases

A merge makes no version. Changes collect on the base branch until the owner asks for a release, and a session runs one command:

| The owner says | Command (`node orchestrator/orchestrator.mjs … --repo <app>`) | Version |
|---|---|---|
| "release" | `release` | the middle number goes up |
| "release this as a fix" | `release --fix` | the last number |
| "release this as a big one" | `release --big` | the first number |
| "release only this fix" | `release --fix --only AB-12` (several ids allowed) | the last number |
| "go back" | `release --back` | none is made |
| "yes, bring back what I took back" | `release --with-taken-back`, with `--fix` or `--big` as asked | as asked |
| "what would a release hold" | `release --dry-run`, with any of the above but `--back` | nothing is changed here or on GitHub |

- **The number** counts on from the highest version tag the project has; a project without one gets 1.0.0. When nothing was merged since the last version, the command says so and makes none.
- **What is released** is the tip of the base branch: on GitHub the tip of `origin/<base>`. Tickets merged in the clone but not on GitHub yet are named and wait. A project with a [development copy](#development-copies) releases the commit that copy is running: newer tickets are named and wait, `--only` takes only tickets the copy has, and a copy that is down releases nothing.
- **The notes** list each ticket that is not in the live version once, by its plain sentence, id and pull request, under New, Improved and Fixed, and end with the link that compares the two versions.
- **A taken-back change** is one that left production with `--back`, or that a version which was live holds and the running commit does not (an app moved back by hand). It stays taken back until a release that carries it, agreed to, is confirmed live: a release that fails does not count, even when its commit keeps running, and its yes is not reused. What never ran is not taken back: after a failed release or `--back`, the commit the app names decides what left. Only when it names none can a failed version not be ruled out, and the next `--back` counts its tickets too. `status`, the project page and `--dry-run` list taken-back changes apart from what waits for the first time. A full release that would carry one is refused, naming it, and changes nothing; `--with-taken-back` agrees, and the notes then list it under "New, live again", "Improved, live again" or "Fixed, live again". `--only` leaves it out unless it is named, and naming it agrees to it.
- **On GitHub** the version is a tag and a GitHub release with those notes, a pre-release until it is live and then the latest. When the base is not on GitHub, or `live.json` says `"push": false`, nothing is pushed and `gh` is not called: the tag is in the clone and the notes are in `<home>/<app>/releases/`.
- **Putting it live** is the project's own, in `<home>/<app>/live.json`:

| Key | Meaning |
|---|---|
| `name` | What the owner calls the app |
| `commit` | A command, as a list of words, that prints the commit the running app was built from |
| `url` | Where the app opens |
| `deploy` | A command that puts a version live; the version and the commit are added as its last two words. Needs `name`, `commit` and `url` |
| `backup` | Optional. A command that backs up the app's data, run first with the same two words; if it fails, nothing is released |
| `liveWithinMinutes` | How long the release waits for the released commit to run and the address to answer. 10 when unset |
| `push` | `false` keeps the project's versions off GitHub |

An app in Docker, whose images a GitHub workflow builds from the version tag (`put-live.sh` is the app's own script; it waits for the image), and Achentic itself:

```
{"name":"My app","commit":["/usr/local/bin/docker","inspect","--format","{{index .Config.Labels \"org.opencontainers.image.revision\"}}","my-app"],"url":"https://app.example.com","backup":["sh","/Users/<you>/my-app/backup.sh"],"deploy":["sh","/Users/<you>/my-app/put-live.sh"],"liveWithinMinutes":45}
{"name":"Achentic","commit":["git","-C","/Users/<you>/work/Achentic","rev-parse","HEAD"],"url":"https://<machine>.<tailnet>.ts.net:8443","deploy":["sh","/Users/<you>/work/Achentic/setup/bin/update-running-copy.sh"]}
```

- **When it does not come up**, the version before is put live with the same command, the release stays a pre-release whose notes say why, the command ends with an error that names what is live, and its changes wait for the next release. The reason holds, for each of the two outputs of the failing command, its last three lines that are not progress of Docker, Compose or git, and up to three earlier lines that look like an error. A line in a shape it does not know stays.
- **When putting the old one back fails too** (in a release or in `--back`), no version is named as live: `status` and the project page say it is not known what is live, and why, until the app names its commit and its address answers within two seconds, or a later release or `--back` succeeds.
- **What is live** is asked in one place by `status`, the project page, `--dry-run`, `release`, `--only` and `--back`: the commit the app names (its `commit` command has two seconds), else the one last put back, else the last version confirmed live. While it is not known what is live, that commit counts only when the address answers too. With an unreadable or incomplete `live.json`, `status` and the project page say it is not known what is live, and why. When the commit is no version, the notes count from the newest version it contains.
- **A project without `deploy`** shows its version as "released", never as "is live". Without `deploy`, the version and the notes are made and nothing is put live.
- **`--back`** puts the version before the live one live (the one it replaced, when the release is on record), checked the same way. When the app runs something that is no good version, it puts the recorded live version back. It leaves the data as it is.
- **`--only`** builds what is live plus those tickets in a checkout of its own, runs the gates and the project's check there, and leaves the base branch alone. When the commit that runs holds a taken-back change, it builds on the newest version without one. When a ticket does not apply without the ones that wait, or a check fails, the reason is named and nothing changes. The next full release lists only the tickets that still waited.
- **One at a time.** A second release of the same project is refused, a release of Achentic is refused while a run is active on the machine, or when that cannot be checked (`pgrep` fails or is killed), and a ticket's builder or reviewer cannot release a real project.

`status` and mission control's project page show the live version, the changes that wait and the ones taken back, by their short names.

## Alerts to Discord

Nothing above posts anywhere; it only logs. One long-running watcher, `orchestrator/alerts.mjs`, is the only thing in this repository that posts to Discord, and it posts seven kinds of card, each a single Discord embed (coloured red for Blocked/Breaking bug waits/Down/Not up yet, green for Merged/Back up, blue for New version) with a title, a row of fact fields, a plain-language sentence and a link:

- **Blocked** — title `Blocked: <ticket's short name>`; fields Project, Ticket, Tries, Stuck since; sentence is why it's stuck; link opens the ticket's project in mission control, at `<folder under ~/.achentic>`, never the GitHub name.
- **Breaking bug waits** — title `Breaking bug waits: <short name>`; fields Project, Ticket; posted at the next pass (within a minute) for a breaking bug that a pause holds, once per pause.
- **Merged** — title `Merged: <short name>` or `Merged: <n> tickets` for a pull request carrying several; fields Project, Ticket (one id or a comma list), Pull request; sentence is what changed for the user (one line per ticket for a multi-ticket PR); link opens the pull request. Every merged ticket gives one, in every project, saying that it waits for the next release.
- **New version** — title `New version: <name> 1.3.0`; fields Before (the version that ran until now) and Changes (how many the version carries), and the titles of pull requests that came in without a ticket; links open the app and the release notes. Posted once, when a release is live.
- **Not up yet** — title `Not up yet: <name> 1.3.0`; fields Project, Before, Changes; sentence is "It was released, but it did not go live:" and the reason (its end, when it is longer than the 1,024 characters Discord allows); link opens the notes, which say why. Posted once, only for a release that did not go live, never for a merge.
- **Down** — title `Down: <monitor's or alert file's subject>`; fields Project, Since; sentence is what is wrong; link opens the status page, when there is one.
- **Back up** — title `Back up: <subject>`; fields Project, Down for, Since (when it went down); sentence is always "Answering again."; link opens the status page, when there is one.

A ticket's `Short name:` and `In one sentence:` lines, when present, are read for the short name and the Merged sentence; otherwise they fall back to the ticket's heading and the first sentence of its `## Goal`, read from GitHub at the pull request's merge commit (never from a local checkout, which can lag): from the ticket's entry in the decision log, or from the ticket file where there is no entry. Every time shown in a field is a Discord timestamp (`<t:unix:t>`, or `<t:unix:f>` once it is not today); the embed's own `timestamp` carries the moment of the event, rendered in the reader's own zone. Every field value is capped at 300 characters.

- **Blocked**: a ticket whose status has stayed `blocked` with the same reason for ten minutes (`ACHENTIC_ALERT_BLOCK_GRACE`, seconds). A block that clears within that time, or repeats with the exact reason already posted, is never posted again; the same ticket blocked again later for a different reason posts again.
- **Merged**: a pull request merged, after the watcher's first pass, into a watched repository's default branch on GitHub, when its head branch is `agent/<ID>` or the orchestrator's ticket list in its description names them, or it brings their verdict (`docs/work/<ID>/4-test/verdict.md`) among its changed files. A pull request that only names a ticket in its title or branch, with none of these, carries nothing. Checked every five minutes.
- **Down and Back up**: a project's Uptime Kuma status page (`uptime.url`/`uptime.statusPage` in `~/.achentic/<app>/monitoring.json`), checked every minute, two failed heartbeats in a row (heartbeat times with no zone are read as UTC); and the shared alert files the two sensors below write and clear (`~/.achentic/alerts/<key>.txt`), present for two checks in a row. An alert file's key is `<project>-<what>`: the project shows once, in the Project field; a key that names no project shows `Mac mini` there instead.
- **New version and Not up yet**: from the record each `release` leaves in the project's folder (`releases.json`).
- A project whose base is not on GitHub, or whose `live.json` says `"push": false`, has no pull requests to watch: its Merged cards come from new entries in the clone's decision log.

Run it with `node orchestrator/alerts.mjs` (long-running; stop it with Ctrl-C) or `--once` for a single pass, the same way mission control runs long-lived. Settings:

| Variable | Default | Meaning |
|---|---|---|
| `ACHENTIC_DISCORD_WEBHOOK_URL` | unset | Where the cards are posted. Unset means every message that would post is written to the log instead |
| `ACHENTIC_MC_PUBLIC_URL` | unset | Mission control's public address, used for the masked links. Unset drops that link rather than breaking it |
| `ACHENTIC_NOTIFY_REPOS` | unset | Extra repository paths to watch for merges, colon-separated, besides every `~/.achentic/<app>/repo`. Two clones of the same GitHub repository are asked about merges once |
| `ACHENTIC_ALERT_BLOCK_GRACE` | `600` | Seconds a ticket must stay blocked with the same reason before it is posted |
| `ACHENTIC_NOTIFY_SEEN` | `~/.achentic/alerts.seen.json` | What has already been posted, so a restart posts nothing twice. On its very first run, with no such file, the watcher takes the current state of everything as the starting point and posts nothing |

The webhook URL is a secret: anyone who has it can post to the channel. Create it once in your Discord server's channel settings → Integrations → Webhooks, and paste it into `~/.achentic/env` as `ACHENTIC_DISCORD_WEBHOOK_URL=…`. The name and the picture a card appears under come from the webhook in Discord. Messages are sent with mentions and link previews switched off.

## State

In `$ACHENTIC_HOME/<app>/`:

- `state.json` — ticket status (`review`, `blocked`, `resume`, `merging`, `merged` or `rejected`) and tickets started per day. `working` holds what a ticket in work, or a decision being carried out, needs to go on after a stop; `unchecked` a local merge whose checks still run.
- `runs.jsonl` — one line per agent run: role, the model asked for, the exact models billed (`models`, costliest first), turns, duration, cost. This is the quota record.
- `orchestrator.log` — what happened, one line per step.
- `logs/` — raw output of every agent run.

## Tests

```sh
sh scripts/gates.sh
```

The tests drive the pipeline against throwaway git repositories with a fake agent and a fake GitHub.

## Limits

- A merge of a finished ticket into a base that moved, made on a person's decision, is checked by the gates and the project's check, not judged again.
- Sandbox mode covers the agents' commands, not the gates and the check the orchestrator runs itself. The separate user that covers those is scripted but was never set up.
- Tickets come from files. GitHub issues reach it only through the [intake](../intake/README.md).
- Runs for different projects are not coordinated against the account's weekly limit.

## Running unattended

A run left alone overnight must not stop on anything a person has to answer. These make that so:

- `run --all` keeps going: after a ticket merges it takes the next one, including tickets that were waiting on it with `Depends on:`. It ends when the queue is empty or a round merges nothing.
- The queue service starts a new run when one has ended and work is left (see "The queue"). A ticket whose pull request is still merging counts as work, so the merge is noticed and what depends on it starts.
- `ACHENTIC_AUTO_MERGE=notes` lets the orchestrator merge PASS and PASS+NOTES itself. No session and no person merges by hand.
- A builder that hits the account's usage limit does not block the ticket and does not use up an attempt. The ticket is paused, and it continues on the same branch one minute past the time the limit message names (or after `ACHENTIC_PAUSE_MINUTES`, when no time can be read from it or it is more than six hours off). `run --all` waits for it; continuing it does not count against `ACHENTIC_DAILY_CAP`.
- `run --all` that finds the daily cap reached while a ticket is still ready waits until the next day begins by the machine's clock, then goes on, instead of ending. `run` without `--all` still ends as before.
- While `run --all` waits for either reason, `waiting.json` in the project's folder under `ACHENTIC_HOME` says why, since when, until when, and which tickets wait. It is gone as soon as the run goes on, ends, or a new run starts after one was killed mid-wait. The lock is not held while waiting, so a decision made in mission control is still carried out. `ACHENTIC_MAX_PAUSES` bounds both kinds of wait; once used up, the run ends and says so. Waiting on a ticket's own pull request is bounded separately, by `ACHENTIC_PR_WAIT_MINUTES` of no change in any of them, not by `ACHENTIC_MAX_PAUSES`.

When a ticket is blocked and its branch holds work worth keeping, send it back with what you found instead of fixing and merging the branch yourself:

```sh
node orchestrator/orchestrator.mjs retry MA-4 --keep --note "The flow's test recording is not real audio, so the browser never plays it." --repo ~/work/my-app
```

The same builder session continues on the same branch with the last finding and your note, and the gates, the project's check and the verifier run again. If the session cannot be resumed, a new one starts on the same branch. Without `--keep`, `retry` sets the branch aside and starts from the base as before.

A ticket that continues, after a pause or through `retry --keep`, has its builder's unfinished work back. When the ticket stopped, whatever the builder had not committed was committed as "unfinished work, kept when the ticket stopped"; the continue undoes that commit, so the changes are uncommitted in the checkout again and the builder is told they are unchecked. A commit made in the middle of a merge stays on the branch. Merging a stopped ticket by hand leaves that work out and keeps it on the branch `kept/<id>`; if the merge does not go through, the continue still brings it back, as conflicts where it clashes with what the base has brought in since, and deletes that branch. After a merge that did go through, or a `retry` without `--keep`, the branch stays until you delete it. What an arena, verifier or documentation writer left behind is kept this way only when the run was stopped.

## Pages and notes

A project whose `scripts/docs-standard.json` has a `notes` section uses the one shape of pages. Other projects work as before.

`move-pages` refuses while the project's `CLAUDE.md` holds more than the line that points to `AGENTS.md` (`@AGENTS.md`). Put its rules into `AGENTS.md` first.

- The documentation writer changes `README.md` and a draft of the notes. The judge's second look reads both.
- A draft is `~/.achentic/<project>/notes-drafts/<ticket>/`. It is saved with the decision log entry at the merge, and dropped when the ticket file is gone.
- Notes are compared with the newest ones when they are saved, after the merge. If another ticket changed the same sentence, the writer writes once more from the newest note. The page check looks at that rewrite; the judge does not.
- A breaking ticket built while the notes folder is away gets its notes written when the folder is back.
- A note in the inbox with `Asked by: agent <id>` stays there. It files no ticket.
- Agents never touch the notes folder itself. macOS asks for each program that reads another disk, and every new version of `claude` would stand still until someone answers. Code copies the notes to `~/.achentic/<project>/notes-copy/` before each agent starts; when the folder is away, the last copy is used.
- Each agent of a project with `AGENTS.md` is given the map and the notes under the ticket's `## Read first`, or else the note of its `Feature:`. No agent can write in the copy, and only the documentation writer can write a draft.
- `node scripts/check-docs.mjs` checks `README.md` and `AGENTS.md`. With `--notes <folder>` it checks the notes.

### When the writer does not finish

Pages count only when the judge has accepted them. Every other way out puts the branch back on the commit the judge passed, and the draft of that writing never counts.

| Way out | What happens to the ticket |
|---|---|
| Pages rejected twice, a writer run that fails twice, or a judge that cannot look or changes the repository | Merges without the new pages |
| Usage limit, notes folder away, a stop or crash of the run | Continues by itself with the writer, not the builder |
| You pause it while the writer works | Waits, then continues with the writer |
| `retry --keep --note` | Goes to the builder with your note |

Accepted notes stay with the ticket through a second verdict, a pause and a send-back, until they are saved. Starting the ticket over drops them.

Writing after the merge, for a clash or a folder that was away, waits at a usage limit and is tried again at the next run. A record leaves the queue only once it is saved: if the note changes again while it is rewritten, it is written again at the next delivery. Two failed tries keep both texts, or no notes, and leave you a note.

## The log on every ticket

Each ticket has a log in `~/.achentic/<app>/ticket-logs/<ID>.jsonl`. Code writes a line for every agent that starts, with its model, effort, time, usage and the share of the project's code it read, and a line for every switch, send-back, pause and merge. The merge line counts the lines of code removed and added. Each agent ends its reply with four `LOG-` lines (what, why, proof, result); one that does not is asked once more. Mission control serves the log at `GET /api/apps/<app>/tickets/<ID>/story`. Once the ticket's version is live, or the ticket is cancelled, only its numbers for the reading share stay.

The share is an estimate. It counts lines read with `Read`, printed by a search or shown by a shell command (also when Claude saved the output to a file and the agent opened it), helpers included, against every tracked line of code at the start of the run. Notes (`.md`), lock files, generated files and `docs/work/` are not code. A ticket that changes more than half the code files, or adds `architecture.md`, is left out of the project's share. The wait checker adds a line to each ticket it was asked about, also when it gave no usable answer.

Commands can be written in endless ways, so some that print code are not counted: a script that opens files itself (`node -e`, a program of the project); a loop over its own variable, `xargs` and `find -exec`; a path that comes from another command (`$(…)`) or from a variable set in an earlier call; and programs the counter does not know as printing. A path in a variable the same command sets is followed. At most one in ten code lines that sessions showed may be missed.

`node tools/measure-reading.mjs ~/.achentic/<app> <checkout>` prints the share of runs made before the log, from their session records, against the code as it is now, each session once, with a summary per role. The wait checker is left out: its record does not say where the project was.
