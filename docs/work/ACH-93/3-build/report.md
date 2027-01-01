# ACH-93 build report

## Since the last verdict
Judged commit: 89db554. No code finding: master had moved on and conflicted. Merged each time.
- ACH-83 (tests once at GitHub): `pipeline.mjs`, my `inspect` call kept beside master's quick-checks line.
- ACH-94 (features): the usage line keeps `features` and `answer`; `sensors/lib/tickets.mjs` keeps my functions
  and master's `namedIn`. Its new agent starts by the one launcher.
- ACH-87 (security check): my branch check runs first, then master's gates, project check and security check, then
  the verifier; the usage line keeps `security` and `answer`. The later ACH-90 note came in without conflict.
- After ACH-83: the judge's probes gave its second-round results, and a yes-approved ticket through a pull request,
  GitHub or machine tests, records moved or not, merged 8 of 8 with local main level (one owner-asked control ended
  unlevel once, level on reruns). Neither was run again after the later merges.
## What changed and why
With `ACHENTIC_ASK=1`, work the owner did not ask for waits for one press; without it nothing waits.
`orchestrator/lib/yes.mjs` holds the reasons and answers, mission control lists them with a brief and takes
`POST /api/queue/yes|no|more`, sensors and intake write `Asked by:`, a breaking fix that starts sends an alert.
## Removed or simplified
Two copies of `classified`, four of `## Constraints`, the section reader, the atomic write, two address lookups
and two "waits on you" listings are one each. The first-look list and its timestamp are gone.
## How it was proved
- On the final code: `sh scripts/gates.sh quick` green; 195 tests (yes, security, orchestrator, check, judge and
  others) and 158 (tests at GitHub, shipping, waits, alerts, queue board) passed; the security check on this diff
  found nothing; the flows `needs-you-open` and `waits` passed.
- Before the merges: the real server took all five cases, switch only in the settings file, and the first verdict's
  three faults were reproduced, then gone. Those saved outputs are no longer in the checkout.
## Gate failures
None.
## Could not verify
- A real Claude answering, a real agent stopped by the real sandbox, the installed queue service.
- A phone, Tailscale, a real request over the machine's own address, Cloudflare, Discord, GlitchTip, GitHub.
- No buttons yet, so no screen changed. There is a private note: `.verify-evidence/private-note.md`.
## For the documentation writer
- Switch: the line `ACHENTIC_ASK=1` in `~/.achentic/env`, added after the new version has run once, so what waits
  then counts as approved. `ACHENTIC_OWNER_LOGIN`, else the clone's GitHub owner. A yes from the machine itself
  or through `tailscale serve` needs `ACHENTIC_MC_TOKEN`.
- Ticket lines: `Asked by`, `Breaking`, `Rule change`, `Epic`. Sections: `## Brief`, `## Foreman says` with
  `## Checker says`; an epic file has `## Brief` and `## Tickets`. Body: `{project, ticket|epic, pick?, question?}`.
- A ticket filed by pull request is answered on GitHub, and the route says so.

## Checklist
1. `yes.mjs` reason and `askedByOthers`: owner and owner's issue start (tests "only the five cases wait", "your own
   issue starts").
2. The gate, the wait checker skip and `queueBoard` put waiting first with its brief (tests "a ticket nobody asked
   for costs nothing", "work filed while the switch is on waits", "tickets that were waiting").
3. One entry and one yes for an epic (tests "a massive request", "no to a massive request").
4. `Breaking: yes` starts, `starting` leaves a note the alerts post with the brief; anything else waits (test "a
   breaking fix starts", tickets T-16 to T-19 of the first test).
5. Yes starts; No closes, and both sensors stay quiet until it is worse (twice the events, or a new failing part);
   an issue is never filed twice; Ask me more puts the answer under the brief (five tests).
6. Both views in the entry, the pick is required and written on the ticket (test "where foreman and checker").
7. `epics` on the board and one waiting entry: progress, tickets, `finished` (test "a massive request").
8. Only the five cases wait (first test). A project with automatic merging off still lists a finished ticket for
   the owner's merge, and a ticket stopped for any reason is still listed.
9. Exclusive file per answer; two presses at once give one 200 and one 409 (tests "costs nothing", "a yes does not
   cover", "a stuck ticket can be answered again").
10. The routes sit behind the door and refuse a request from any address of this machine without the access word
    (test "a press from this machine"); the yes folder is closed to agents (test "an agent tries to say yes").

## Beyond the checklist
- While the setting is on, a branch that adds or changes another ticket goes back to its builder.
- While it is on, a note the owner did not write becomes its own ticket instead of joining one, and issues from
  other people are filed to wait, with their text quoted.
- The access word and the switch are no longer passed to agents, gates and checks, nor the word to previews.
- The ticket list gives "Waits for your yes" as the reason, and the held-bug alert carries the brief.
- A finished ticket waiting for a merge takes Yes (merge) or No through the same routes.
