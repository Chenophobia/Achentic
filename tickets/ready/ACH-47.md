# Achentic holds only guides that are true today and files that are used

Short name: Achentic tidy-up
In one sentence: Achentic's guides describe how it works today, and the leftover files and unused code are gone.
Version: fix

## Goal
The owner asked on 2026-12-23 for a full tidy-up of the projects. Achentic changed almost completely between 2026-12-16 and 2026-12-22, and most of its guides still describe the first version of 2026-11-23. After this ticket a reader of the front page and the guides learns how Achentic works now, every subject has one page, and nothing is left in the repository that no page needs and no code uses. Nothing Achentic does changes.

## Done-check (must be able to pass or fail)

### Part 1: every guide is true today
1. The front page, the guides under `docs/`, the setup guide and the READMEs of the orchestrator, mission control, the sensors, the intake and the agent user describe the system as the code and `CLAUDE.md` ("The owner's standing rules") have it. These statements, all found on 2026-12-23, stand in none of them any more:
   - nothing is scheduled, nothing runs unattended, no real app has been through it, "Status, 2026-11-23";
   - you read the verdict, press merge and push; nothing merges or pushes except you; deploying is always by hand;
   - one ticket at a time, three tickets a day, a run every 30 minutes, one ticket per run;
   - a form or a New ticket button in mission control;
   - Merge, Send back and Reject buttons in mission control, and a ticket opening in a panel on the right;
   - every step is posted to Discord;
   - verdicts are kept in `docs/verdicts/` (true only for the example apps).
2. The front page says in at most 120 lines what Achentic is, what state it is in, how to start, and where each guide is. The record of what was proven when stays in `docs/05-unverified.md` and is linked, not repeated.
3. Each subject has one page. `docs/01-workflow.md`, `docs/03-setup-runbook.md` and `docs/04-budget-and-infra.md` repeat or contradict the crash course, the phases page and the setup guide, so they go. What is still true in them and stands nowhere else moves to the page that owns the subject.
4. The table of open questions at the top of `docs/05-unverified.md` holds only what is still open. The dated log below it stays as it is, apart from links to files this ticket removes, which become plain text.
5. Every command in these pages was run, or its script read, before it stayed. The report lists the commands that were only read, and why.

### Part 2: leftover files go
6. Gone from the repository: both slide decks and the PDF in the root, `tools/decks/`, `research_notes/`, `reports/`, and the older way to schedule the orchestrator under one's own account (`orchestrator/install-launchd.sh`, `orchestrator/launchd/`), which `setup/bin/` replaced. No page links to any of them. The report names the last commit that holds them and the command that brings one back.
7. `examples/`, `docs/work/`, `tickets/`, `template/`, `setup/agent-user/` and the sensors' own installer stay.

### Part 3: unused code goes
8. No function, constant or export in `orchestrator/`, `sensors/`, `intake/` and `mission-control/` is left that nothing uses, and no style rule or colour in mission control's page that nothing uses. An `export` that no other file imports loses the word `export`. One that only a test imports may stay. Known on 2026-12-23: `pstackFor` in mission control's phases has no caller, and about ten exports have no importer.
9. Every existing test passes unchanged, apart from tests of code that is removed.

### Part 4: it stays tidy
10. One small test the gates run fails, naming the file and the line, when a guide or README links to a file that does not exist, or names an `ACHENTIC_` setting that no code reads. It leaves out the dated log, `docs/work/` and `tickets/`. The report shows it failing on a wrong link and on a made-up setting, and passing on the repository.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The project's own check, green: the page looks and works as before.
- For each statement in item 1, the search that finds it before and not after.
- The list of removed files and the number of lines before and after for each guide.

## Known
- `CLAUDE.md` links to the front page, `docs/00-crash-course.md`, `docs/02-clean-code-rules.md`, `docs/05-unverified.md`, `setup/SETUP.md`, `tickets/TEMPLATE.md` and the orchestrator's README. It is off limits, so these keep their names.
- The owner's rules in short, for the guides: work goes through tickets; two build side by side; each ticket gets its own pull request that GitHub merges by itself when its checks pass; a PASS with notes merges too; runs go on unattended and wait out the usage limit; Discord gets only stuck, live, down and back up.
- Achentic runs unattended on the owner's machine since 2026-12-18 and has built more than 40 of its own tickets and 23 of a real app with a database, sign-in and dependencies. The separate agent user was never set up; the guide for it stays and says so.
- Write for a reader who sees Achentic for the first time: short pages, plain words. Take text away before adding any.
- No private detail of the owner's in any page, note or report: no name, host name, home folder, address of an app or e-mail address. ACH-45 removes the ones that are there. Where both tickets change a line in the setup guide or in mission control's README, ACH-45's placeholders win.
- ACH-29 and ACH-44 change mission control's page and may change its README; ACH-46 changes how the wall reads a run. Their text about the page is newer than anything here and wins.
- Why this is one ticket: the owner asked for one result, a tidy repository. The Japanese app's tidy-up is its own ticket in its own repository.
- The git history stays as it is.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-47`. Do not push.
