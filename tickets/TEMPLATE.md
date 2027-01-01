## How big a ticket is

Would the owner describe both pieces of work as the same result, in one sentence? If yes, they are one ticket, even across several screens — "the app works on iPhone and iPad" is one ticket, every screen included. If no, they are separate tickets that build side by side.

Never group by what happens to be waiting, by which files are touched, or by who asked when. Unrelated work is not added to a waiting ticket to save a number.

A follow-up joins its own ticket while that is open: a fix, a missing test or a small addition to a result that is not merged yet goes into that ticket, added to it while it waits with `Add to: <id>`, or sent back with a note once it has started. After it is merged, it is a new ticket.

`Depends on:` only when a ticket really needs the other one's result, with one line `Needs from <id>: <what it needs>` for each ticket it names. Ask of each: could this ticket be finished, with its own done-check passing, before the other one is merged? If yes, leave the wait out. If only a part of the other one's result is needed, put that part into the ticket that is built first, or let the later ticket bring it itself, so that the wait can go. Two tickets that change the same place are no reason to wait. Two tickets nobody has started that have the same result and depend on each other are one ticket.

Split one goal only when it is too big to build and check in one go, and say so in the ticket.

Before filing, read what is waiting (`orchestrator.mjs status`), apply the test above, and check the waits with `orchestrator.mjs waits --repo <the checkout the ticket lies in>`: it reads the tickets as they lie there, also uncommitted ones, answers the question above for every wait, changes nothing, and ends with an error when a wait can go. Then tell the owner the number the work went into.

# <short title>

## Goal
<one sentence: what a user can do after this, or what must never happen again>

## Done-check (must be able to pass or fail)
<observable behaviour of the orchestrator, a sensor, mission control or a setup script, as a test or a command with its output>

## Proof wanted
- `sh scripts/gates.sh` output, green.
- <output of the test that fails without the change>

## Known
<facts, links, earlier decisions. No file paths, no code, no theory of the cause. No host name, address, login or folder of the owner's machines, and not the owner's name.>

Depends on: <ids of tickets that must be merged first, or delete this line>
Needs from <id>: <what this ticket needs from that one, in one plain sentence; one such line for each id above, or delete this line>

Add to: <id of a waiting ticket this is a follow-up for, or delete this line>

Feature: <the thing the app can do that this ticket belongs to: take the name from `orchestrator.mjs features --repo <the checkout>`, or give a new one; a fix names the feature it repairs>

Removes feature: <only when this ticket removes a feature from the app: its name; delete this line otherwise>

Preview: <the path this ticket's change is seen at, for example /talk or #/overview, or delete this line>

Short name: <two to four words, as the owner would say it, read by the Discord alerts>

In one sentence: <what the owner can do now, in plain words, read by the Discord alerts>

Change: <new, improved or fixed; the heading this ticket stands under in the release notes>

Hardness: <hard when the ticket is hard to get right, so the builder thinks at extra high; delete this line otherwise. An Effort line wins over it>

Effort: <low, medium, high or xhigh; medium is normal, so delete this line for it. xhigh is for work that needs it, such as architecture or security: give the reason in one sentence under Known>

Arena: <two to five lenses, for example "scalability, speed, sceptic", or a number, or "auto"; researchers propose and criticise designs and a judge decides before the build. It costs several times more, so delete this line for ordinary tickets>

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
