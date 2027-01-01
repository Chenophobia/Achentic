# ACH-93 build report

## What changed and why
With `ACHENTIC_ASK=1`, work the owner did not ask for waits for one press. Without the setting nothing waits.
- `orchestrator/lib/yes.mjs`: why a ticket waits, the answers (one file each, written once), briefs and epics.
- The pipeline does not start a waiting ticket, the wait checker does not spend on it, publishing ignores it.
- Mission control lists what waits first, with its brief, and takes `POST /api/queue/yes|no|more`.
- Sensors and issue intake now write `Asked by:` and a brief. A breaking fix that starts sends an alert.

## Removed or simplified
Two copies of `classified` and four copies of `## Constraints` became one each. The section reader moved out of
`judge.mjs` to where both users can read it.
## How it was proved
- `sh scripts/gates.sh quick`: `gate: no comments`, `gates: quick ok`.
- Covering test files, `private-names` among them: 337 of 337. `orchestrator/test/yes.test.mjs` is the new one (18).
- With the gate switched off in the code, 11 of those 18 fail (`.verify-evidence/gate-off.txt`).
- `node tools/verify/drive.mjs all`: 41 flows passed, asked for twice.
- The real server on port 7350, one ticket for each of the five cases, waiting to answer
  (`.verify-evidence/five-cases.txt`): massive 200, not asked 200 then 409 on a second press, rule change No 200
  and the ticket moved to rejected, disagreement 400 without a pick then 200, three tries 200.

## Gate failures
None. New tests first failed on mistakes in their own setup, which were corrected.
## Could not verify
- A real Claude answering "Ask me more", and a real agent refused by the real sandbox. The test hands the fake
  agent the launcher's settings and it applies them.
- A real phone, Tailscale, the Cloudflare sign-in, Discord, GlitchTip and GitHub.
- The page has no buttons yet, so no screen changed and the setting stays off.
- There is a private note for the owner: `.verify-evidence/private-note.md`.

## For the documentation writer
- Settings: `ACHENTIC_ASK=1`; `ACHENTIC_OWNER_LOGIN` (else the GitHub owner of the clone). A yes pressed from the
  machine itself, or through `tailscale serve`, needs `ACHENTIC_MC_TOKEN`.
- Ticket lines read: `Asked by`, `Breaking`, `Rule change`, `Epic`. Sections: `## Brief`, `## Foreman says` with
  `## Checker says` (a disagreement); an epic file has `## Brief` and `## Tickets`.
- A route body is `{project, ticket | epic, pick?, question?}`. A project with automatic merging off still lists
  a finished ticket for the owner's merge, and a ticket stopped for any reason is still listed as before.

## Checklist
1. `yes.mjs` reason and `askedByOthers`: owner and owner's issue start (tests "only the five cases wait", "your own
   issue starts").
2. The gate, the wait checker skip and `queueBoard` put waiting first with its brief (test "a ticket nobody asked
   for costs nothing").
3. One entry and one yes for an epic (tests "a massive request", "no to a massive request").
4. `Breaking: yes` starts, `starting` leaves a note the alerts post with the brief; anything else waits (test "a
   breaking fix starts", tickets T-16 to T-18 of the first test).
5. Yes starts; No closes, and both sensors stay quiet until it is worse (twice the events, or more failing
   flows); an issue is never filed twice; Ask me more puts the answer under the brief (five tests).
6. Both views in the entry, the pick is required and written on the ticket (test "where foreman and checker").
7. `epics` on the board and one waiting entry: progress, tickets, `finished` (test "a massive request").
8. Only the five cases wait (first test). The older merge and stopped listings are named above.
9. Exclusive file per answer; two presses at once give one 200 and one 409 (test "costs nothing").
10. The routes sit behind the door and refuse a request from this machine without the access word; the yes
    folder is closed to every agent (test "an agent tries to say yes for you").

## Beyond the checklist
- While the setting is on, a branch that adds or changes another ticket goes back to its builder.
- While it is on, a note the owner did not write becomes its own ticket instead of joining one, and issues from
  other people are filed to wait, with their text quoted.
- The access word is no longer passed to agents, gates, checks and previews.
- The ticket list gives "Waits for your yes" as the reason, and the held-bug alert carries the brief.
