# Show each project under the name its repository has on GitHub

Depends on: ACH-8

## Goal
A project reads on the page the way its repository is spelled, capitals included, without renaming any folder on the machine.

## Done-check (must be able to pass or fail)
1. `/api/overview` gives each project a `title`: the repository's name as it is written in the address of its `origin` remote, the last part of the path without `.git`. Both forms count: `https://github.com/Owner/Some-Name.git` and `git@github.com:Owner/Some-Name.git` give `Some-Name`. A project whose repository is missing, or has no `origin`, gets its folder's name as the title.
2. The title is read from the repository's own git settings. Nothing is asked of GitHub and no network is used.
3. On the mission control page, run against the made-up demo home with `--live`, with one demo project whose title differs from its folder's name: the page shows the title wherever it shows a project's name. That is the tabs, the groups in the Done chamber, the Overview cards, the Project column of All tickets, ticket cards and Needs you cards while All is chosen, the status line at the bottom, the ticket panel, and the messages for an empty project.
4. Everything that is not shown to the person keeps the folder's name: the addresses of the server's routes, the project in the page address, the folders under the Achentic home, the ticket key. An address that names a project by its folder's name still opens on that project, and a reload keeps it.
5. The tabs keep their order, dots and counts. At 1440, 1100 and 390 pixels wide a longer title does not push the top bar or the tabs out of place.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A test that fails without the change for step 1, with repositories made for the test: both forms of the address, a repository with no `origin`, and a missing repository.
- A test that fails without the change and runs the page's own code, not a copy of it, for step 3: a project whose title differs from its folder's name is shown by its title, and the address the page writes for it carries the folder's name.
- In the report: for each place listed in step 3, whether it was seen in a browser or only read from the code.

## Known
- Asked for by the owner on 2026-12-20: the repository was renamed on GitHub to Learn-Japanese-Anki, and mission control still shows `learn-japanese-anki`.
- Today a project's name is the name of its folder under the Achentic home, which is the name of the repository's folder on the machine (`listApps` in `mission-control/lib/data.mjs`). That name is also the ticket key (`learn-japanese-anki` gives LJA) and part of paths that scheduled jobs and worktrees use, so the folders are not renamed.
- On the Mac mini the `origin` of the learn-japanese-anki repository is being set to the capitalised address by hand, outside this ticket.
- The two tickets before this one changed the same page: the sixth chamber is Done and groups finished tickets by project, and + New ticket is gone.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.
- No browser can start in the build sandbox, and this repository has no browser check of its own. Say plainly which steps were only read from the code.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-9`. Do not push.
