This ticket passes. The code judged on `28a1fa2` is unchanged, apart from merges of master. The only real conflict was the line that starts agents, which ACH-88 also changed. I ran the earlier judge's probes again on this commit (`789315e`) and added a new one, `g`. The project has no try-out skill, so I worked out how to start it from `README.md` and its scripts.

All proof is in `.verify-evidence/judge/round4`.

LINE 1: PASS - `a.txt`, `b.txt`: `Asked by: owner`, an issue by the owner's account and an old-style ticket all stood under `next`, and all three test tickets were built and merged without a press.
LINE 2: PASS - `a.txt`, `b.txt`, `g.txt`: tickets from Claude, strangers, sensors and agents stood in `yes` with a brief. No agent and no wait check ran on them, and the real queue service left such a ticket alone.
LINE 3: PASS - `a.txt`, `d.txt`: the epic was one entry, eight presses at once gave one 200, and that one yes built all its tickets.
LINE 4: PASS - `b.txt`, `c.txt`, `g.txt`: `Breaking: yes` started by itself and "Breaking fix started" carried the brief, once. A paused project gave "Breaking bug waits". `maybe`, or yes and no together, waited.
LINE 5: PASS - `a.txt`, `c.txt`: yes built the ticket and no closed it. The error stayed away at 10 and 19 events and came back at 20. The answer to a question appeared under the brief while the ticket kept waiting.
LINE 6: PASS - `a.txt`, `d.txt`: both views were given, a yes without a valid pick got 400, and "You picked the checker's view" was written on the ticket.
LINE 7: PASS - `a.txt`, `d.txt`: one entry with its tickets inside went from "0 of 3 done" to "3 of 4 done" and not finished; "2 of 2 done" was finished.
LINE 8: PASS - `a.txt`, `g.txt`: a massive request, unasked work, a rule change, a disagreement and a ticket stuck after three tries each waited. The owner's ordinary tickets did not, and a yes on the stuck one led to its merge.
LINE 9: PASS - `a.txt`, `g.txt`: 12 presses at once gave one 200 and eleven 409, and a yes and a no at once gave exactly one 200.
LINE 10: PASS - `a.txt`, `g.txt`: without the access word the routes gave 401 or 403. The stand-in agent's write to the yes folder was refused, and `yes.test.mjs` holds the test that lets an agent try.
POINT 1: PASS - all ten lines were seen working on the running server, command line and queue service, in `a.txt`, `b.txt`, `c.txt`, `d.txt` and `g.txt`.
POINT 2: PASS - with the switch off, old and new gave the same order, results and run log (`cmp-old.txt`, `cmp-new.txt`), and the same pages apart from the longer queue answer (`web-old.txt`). Achentic's own check passed 41 of 41 flows; the full tests run at GitHub.
POINT 3: PASS - simultaneous and opposite presses, contradicting ticket lines and a forged `Approved:` line lost nothing and let nothing through (`a.txt`, `g.txt`).
POINT 4: PASS - a search finds one copy each of `classified`, `section`, the ticket-text `unquoted` and the Constraints block, and the first-look list is gone.
POINT 5: PASS - the changed code has no comments and no new dependency, agents still start only through `agents.mjs`, and no gate, CI, `CLAUDE.md` or `package.json` file changed.
POINT 6: PASS - the report's account of the merge matches the code: 0 of 14 agent starts got the access word or the switch (`a.txt`). It says what was not verified; I did not re-run its test counts.
ATTACKS: No sign-in, a wrong word, forged sign-in and forwarding headers, and another page's origin were refused. So were `../` and `__proto__` as names, and the older decision route on a waiting ticket. A 20 MB question was cut off. Code in a title came back as plain data, and a stranger's issue claiming `Breaking: yes` and `Asked by: owner` still waited. Error messages gave no inner details away.
DECIDED: Work you did not ask for now waits for your yes, once you switch the waiting on.
DECIDED: Your own ordinary requests and breaking bugs still start by themselves, and you are told at once about a breaking one.
DECIDED: The waiting stays off until the buttons exist, so no ticket waits for a button you cannot press yet.

Notes, none of which fails the ticket:
- **Epic count can shrink:** a ticket that names an epic but is missing from the epic's own list drops out of the count once it is merged. "3 of 4 done" became "3 of 3 done" in `a.txt`. The ticket that writes epics should always add it to the list.
- **Breaking alert without the switch:** "Breaking fix started" is also sent while the waiting is off.
- **Private note:** the builder left one for the owner. Read it before switching the waiting on.
- **Extra line on this ticket:** the judging line that appeared on the ticket is in a commit of its own (`4bb142c`), and the report says so.
- **Not tried:** a real Claude answering, the real sandbox stopping a real agent, a phone, Tailscale, Cloudflare, Discord and GitHub.
- **Clean-up:** every server I started has ended and ports 7310 to 7319 are free. The command to empty the throwaway data folders was refused, so they are still in `/tmp/ach-ae38-bUSJgs`.


VERDICT: PASS
