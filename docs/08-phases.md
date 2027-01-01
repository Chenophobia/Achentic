# The six phases

Every ticket moves through the same six phases. Each phase has an owner, a file it leaves behind, and a place in mission control. pstack is not one step: its skills and playbooks spread across the phases.

| # | Phase | What happens | Who | Saved as |
|---|---|---|---|---|
| 1 | **Plan** | The idea becomes a ticket: goal, a done-check that can pass or fail, proof wanted | You, with Claude (or a sensor, or a GitHub issue) | `1-plan/ticket.md` |
| 2 | **Design** | The builder traces the code and, before changing it, writes what it found, the shapes it considered, the one it chose, the files it expects to touch, the risks | Builder agent | `2-design/design.md` |
| 3 | **Build** | The builder changes the code on a branch and writes what changed, how it proved it, what it could not verify | Builder agent, with any helper agents pstack starts | `3-build/report.md`, the commits |
| 4 | **Test** | Branch checks, the gates, the project's check, Achentic's [security checks](../orchestrator/README.md#security-checks), then a second agent that did not write the code judges it, then the documentation writer brings the README, changelog and `docs/` pages in line with the change, and the same judge looks at them | Scripts, the judge, then the documentation writer | `4-test/gates.txt`, `4-test/check.txt`, `4-test/documentation.md`, `4-test/docs.txt`, `4-test/verdict.md` |
| 5 | **Deploy** | The ticket is merged, usually as its own pull request that GitHub squash-merges once its checks pass. Putting it live is the project's own step | Orchestrator, GitHub | The merge commit |
| 6 | **Maintain** | The uptime check, the live check and the error tracker watch the running app. A failure becomes a new ticket in Plan | Sensors | A new ticket |

While a ticket is open, all of its files sit together in the project, committed on the ticket's branch:

```
docs/work/TN-6/
  1-plan/ticket.md
  2-design/design.md
  3-build/report.md
  4-test/gates.txt
  4-test/check.txt
  4-test/verdict.md
```

They do not reach `main`. Once the review has passed, the branch gets one entry in the decision log, `docs/ADR.md`, and these files and the ticket file leave it. A finished ticket's story is that entry and its pull request, whose commits still hold the files. A ticket counts as done when its entry is on `main`. A project with the documentation standard has to allow the log first, or the files reach `main` as before: see [the orchestrator guide](../orchestrator/README.md#the-decision-log).

## Where pstack sits in each phase

| Phase | pstack skills and playbooks | Pocock skills (typed by you) |
|---|---|---|
| Plan | `sharpen`, `in-your-own-words`, `how`, `why`, the investigation playbook | `grill-with-docs`, `to-spec`, `to-tickets` |
| Design | `architect`, `arena`, `statechart`, `figure-it-out`, the prototype and multi-phase-plan playbooks, the principles on foundations, design space, domain modelling, types and boundaries | |
| Build | `poteto-mode` and its feature, bug-fix and refactoring playbooks, `typescript-best-practices`, `tdd`, `swarm`, `no-comments`, `unslop`, the principles on subtracting first, laziness, reader load, root causes | |
| Test | `interrogate`, `blast-radius`, `create-verification-skill`, the principles on proving it works and testing behaviour, the forensics playbooks | |
| Deploy | The shipping, opening-a-pr and babysit playbooks | |
| Maintain | `correct`, `maintain-verification-skill`, `reflect`, `recall` | `improve-codebase-architecture`, `triage` |

The orchestrator starts the builder with `/pstack:poteto-mode`, and pstack then decides which of these to load. The judge starts with its own file, [judge.md](../orchestrator/roles/judge.md), and reads blast-radius, and on a hard or security ticket interrogate. Mission control reads each run's record and shows, under each phase of a ticket, the pstack skills that were actually loaded there. The table above is the lookup it uses (`mission-control/lib/phases.mjs`); a skill it does not know is shown under Build.

## What is and is not a separate step

- Design and Build are one agent run, not two. The builder is told to write the design note first, and the branch check sends it back if either note is missing. A ticket with an `Arena:` line has [researchers and a judge](../orchestrator/README.md#the-arena-research-and-decide-before-building) choose the design before that run.
- Test is four scripted steps (branch checks, gates, the project's check, the security checks) and one agent run, or three agent runs in a project that has the documentation standard (`scripts/docs-standard.json`): the documentation writer runs after the judge passed the code, and the judge then reads the changed pages. The writer is not part of Build, so the author does not describe its own work, and not part of Deploy, so nothing lands that the judge has not read.
- Deploy ends at the merge as far as the orchestrator goes. It restarts no app.
- Maintain is not per ticket. It is the project's sensors; what they find comes back as tickets.
- Mission control calls this sixth phase Done, not Maintain: it is where merged and done-earlier tickets land. The phase keeps its name everywhere else.

## Ticket names

A ticket has a short id and a title. The id is the project's initials (the first three letters of a one-word name) and a number: `TN-6` for the sixth ticket of `tiny-notes`, `MA-1` for the first of `my-app`. The title says what it is: "Note count in the heading".

- Mission control, Discord and the logs show both: `TN-6 Note count in the heading`.
- The branch is `agent/TN-6`, the file is `tickets/ready/TN-6.md`, the folder is `docs/work/TN-6/`.
- A ticket dropped in the inbox gets its number from the orchestrator. One you commit by hand takes the next free number.

Older tickets named like `004-note-count` keep working and keep their names.
