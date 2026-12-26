# Every project can have a development copy that always shows the newest merged work

Short name: Development copies
In one sentence: Each project has a development copy that moves to every merged ticket by itself, with its own data, so you can try the changes that wait before you release them.
Version: minor

Depends on: ACH-58

## Goal
With releases on request, merged changes wait until the owner finds them stable. To judge that, the owner has to see them running. The owner's words on 2026-12-26: "I want to create at home the two different environments, a production and a development environment. So I always see [...] the new things into development. And then once I think it's stable [...] I will tell you to release it".

After this ticket the build machine keeps one development copy per project that asks for one. It follows the base branch by itself, keeps its own data between updates, never touches production, and keeps running on the last good state when a new one does not start. A release takes exactly the commit the development copy is running.

## Done-check (must be able to pass or fail)
1. A project gets a development copy by a settings file `development.json` in its folder under the Achentic home: the command that builds and starts it, the port, the address the owner opens, and the folder for its data. A project without the file has none, and nothing changes for it.
2. Within five minutes after a ticket is merged, on GitHub or in the clone, the development copy runs the new tip of the base branch. This happens during a run, between runs and with no run at all, and without anyone starting it. It works in a project that has no GitHub remote.
3. The new state is built and started beside the old one and replaces it only when it answers. When it fails to build or to answer, the old one keeps running at the same address, and one alert names the project, the ticket and the reason. The alert clears when a later state comes up.
4. Several merges close together are taken in one step, to the newest.
5. The data folder is handed to the command, kept between updates and never emptied by them. The copy refuses to start when that folder is, holds or lies inside a folder the settings name as production data.
6. The copy comes back after the machine restarts, and after it crashed. Stopping it leaves no process behind. A run that ends the processes agents left behind never ends the development copy.
7. It leaves nothing on the disk but the checkout it runs from, its data and a log of limited size. It does not update while the disk has less room than the limit for tickets, and says so.
8. `orchestrator.mjs release` releases the commit the development copy is running. When newer merged tickets are not running there yet, it names them, and they wait for the next release. A project without a development copy releases the tip of the base branch as before.
9. Mission control shows for each project with a development copy whether it is up, which ticket it is at, and a link that opens it. On a finished ticket, Preview opens the development copy at the ticket's `Preview:` path when the copy already has that ticket, and starts a preview as today when there is no development copy. Tickets that are not merged keep today's preview.
10. The Merged card on Discord links to the development copy when the project has one, and says that the change can be tried there.
11. Mission control can run in a view-only mode, chosen by a setting: it shows everything, and every request that would change something is refused by the server and has no button on the page. Achentic's own development copy is mission control at the newest merged state in this mode, reading the real tickets.
12. `setup/bin/install-services.sh` installs what keeps the development copies running, the same way as the other services, and `sh setup/status.sh` lists each copy with its state, its commit and the free space.
13. The page's browser check covers steps 9 and 11 at every width it runs. `orchestrator/README.md`, `mission-control/README.md` and `setup/SETUP.md` say how to give a project a development copy, with an example.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 12. The tests for 3, 5, 6 and 11 fail when the behaviour they prove is switched off.
- The log lines of one stand-in project from a merge to the new copy answering, and of one whose new state does not start.
- Pictures of the project card with a development copy, up and down, on a phone's width and a computer's.

## Known
- A preview of one ticket exists: a command, a port and an address per project, one at a time, in a checkout of its own. Its command starts on empty data or a copy each time, which a development copy must not do.
- With merges by pull request the clone's base branch moves only while a run looks at GitHub.
- The address is reached through a private network and a web server in front of the port. Both are set up on the machine, not by this ticket.
- The machine's disk is small, and an earlier disk that filled up stopped all work.
- The running copy of mission control and of the orchestrator moves only by a release after ACH-58.

Preview: /#/overview

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
