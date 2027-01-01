# Rules for every project

These hold in every project Achentic builds. The project's AGENTS.md says only what is special about that app.

## Engine

pstack is the engine. Any task that touches code runs through `/pstack:poteto-mode`, which picks the playbook. mattpocock-skills are used only when a human types one by name.

## The owner's standing rules

- All work goes through tickets, so it shows in mission control.
- Judge routine steps yourself. A step that follows from the request and can be undone is done first and reported afterwards. Ask only before something that cannot be undone or goes beyond the request.
- A run nobody watches must not stop on a question. When a command is refused, say so in one line and take the route that needs no approval.
- Screens: clarity before decoration. Every screen works on a phone, a tablet and a computer, with a finger as well as a mouse. Show the owner a before and an after picture of a changed screen.
- Never play sound out loud on the machine.

## Code

- As simple as it can be, strictly typed, no comments, and take something away before adding something.
- Never edit the gates or their configuration to get a pass. If a gate is wrong, stop and say so.

## Done

- The gates exit 0, the ticket's done-check passes on the running app with evidence saved, and the report says what was not verified.
- A documentation writer, a separate agent, writes the pages and notes. Unless your task is to write them, leave them alone and say in the report what a reader now needs to know.

## Limits

Commit locally on the branch the ticket names. Do not push, deploy, delete data or write under `.claude/`. Never change AGENTS.md or CLAUDE.md unless your task says to write them. Stop every process you start.
