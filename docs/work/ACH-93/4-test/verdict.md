This ticket passes. I started the real server, the command line and the queue service on throwaway projects, with a stand-in for Claude. The project has no try-out skill, so I worked out how to start it from `README.md` and its scripts.

All proof files are in `.verify-evidence/judge/round2`. I ran the earlier judge's probes again on this commit (`a`, `b`, `d`, `e`) and added new ones (`f`, `g`).

LINE 1: PASS - `a.txt`, `d.txt`: a ticket with `Asked by: owner` and an issue by the owner's account went straight to `next`; the two tickets were built and merged without a press.
LINE 2: PASS - `a.txt`, `g.txt`: tickets from Claude, strangers and sensors stood in `yes` with their brief. No agent and no wait check ran on them, and the real queue service started no run while only such a ticket waited.
LINE 3: PASS - `a.txt`, `e.txt`: the epic was one entry, one yes built all its tickets, and a ticket added later asked again by itself.
LINE 4: PASS - `a.txt`, `d.txt`: `Breaking: yes` started without a press and the alert "Breaking fix started" carried the brief, once. `Breaking: maybe` waited, and a paused project gave "Breaking bug waits".
LINE 5: PASS - `a.txt`, `d.txt`, `g.txt`:
LINE 6: PASS - `a.txt`: both views were given, a yes without a valid pick got 400, and with a pick it got 200; "You picked the checker's view" was written on the ticket.
LINE 7: PASS - `a.txt`, `e.txt`: one entry with its tickets inside showed "3 of 5 done" and not finished, and "2 of 2 done" was finished.
LINE 8: PASS - `a.txt`, `e.txt`, `g.txt`: unasked work, a rule change, a massive request, a disagreement and a stuck ticket each waited and were answered; the owner's ordinary tickets did not wait. A yes on a stuck ticket led to its merge.
LINE 9: PASS - `a.txt`, `f.txt`, `g.txt`: 12 presses at once gave one 200 and eleven 409. Mixed yes and no presses at once, on a ticket and on an epic, also gave exactly one 200.
LINE 10: PASS - `b.txt`, `e.txt`, `f.txt`: without the access word the routes gave 401 or 403. The agent's write to the yes folder was refused, and the folder is closed in the builder's and judge's settings; `yes.test.mjs` holds the test that lets an agent try.
POINT 1: PASS - all ten lines were seen working on the running program, in `a.txt`, `b.txt`, `d.txt`, `e.txt`, `f.txt` and `g.txt`.
POINT 2: PASS - with the switch off, the old and new versions gave the same order, results and number of wait checks (`b.txt`). Achentic's own check on this commit passed 41 of 41 flows; the full tests run at GitHub.
POINT 3: PASS - simultaneous presses, a server restart, presses during a run and odd tickets lost nothing and left nothing stuck (`e.txt`, `f.txt`).
POINT 4: PASS - a search finds one copy each of `classified`, `section`, `unquoted` for ticket text and the Constraints block, and the first-look list is gone.
POINT 5: PASS - the new files have no comments and no new dependency, agents still start only through `agents.mjs`, and no gate or CI file changed.
POINT 6: PASS - the claims about the last round hold: looking at the pages and the status wrote nothing, the service wrote `before.json`, and the page writer's sandbox has nothing closed while its file tools are still refused (`f.txt`, `g.txt`). The report says what was not verified.
ATTACKS: No sign-in, a wrong word, forged sign-in and forwarding headers, another page's origin, `../` and `__proto__` as names, and presses on a view-only copy were all refused. A 20 MB question was cut off. Program code in a title came back as plain data, and a stranger's issue claiming `Breaking: yes` still waited. Error messages gave no inner details away.
DECIDED: Work you did not ask for now waits for your yes, once you switch the waiting on.
DECIDED: Your own ordinary requests and breaking bugs still start by themselves, and you are told at once about a breaking one.
DECIDED: The waiting stays off until the buttons exist, so nothing changes for you today.

Details for line 5:
- **Yes:** the real queue service built the ticket by itself.
- **No:** the ticket was closed. The error came back only at twice the count, and the live check only when another part failed too.
- **Ask me more:** the answer appeared under the brief and the ticket kept waiting.

Notes, none of which fails the ticket:
- A ticket that an epic's list names, but that has no `Epic:` line of its own, starts before the epic's yes. It still counts in the epic's progress. The ticket that writes epics should always add that line.
- One yes for an epic also covers a ticket inside it that changes the rules. The entry names only "a massive request" as the reason.
- The builder left a private note for the owner. Read it before switching the waiting on.
- Not tried: a real Claude answering, the real sandbox stopping a real agent, a phone, Tailscale, Cloudflare, Discord and GitHub.
- No server is left on my ports. The sandbox did not let me list processes or empty the throwaway data folders.

VERDICT: PASS
