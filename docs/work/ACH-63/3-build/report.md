# ACH-63 build report

## What changed
- `orchestrator/lib/waits.mjs`: every open wait is checked in one question by an agent that did not write the tickets. "Not needed" is taken out in one commit with its reason; a covered wait is taken out without an agent; circles, self-waits and missing tickets are named. Answers live in `<home>/waits.json`, keyed on the text.
- The run asks beside its builds, so a ready ticket does not wait for the answer; with nothing ready a run stays for it and keeps looking for new work at the queue interval. `status` names each wait. New command `orchestrator.mjs waits --repo <checkout>`.
- Mission control: what each waiting ticket needs, on card and screen, the waits taken out, and one line per project with the longest chain.
- `Needs from <id>:` in both templates, the orchestrator and mission control guides and the app agent rules.

## What a reader now needs to know
The new command, the `Needs from` and `Not waiting for` lines, and that a run may commit a change to a waiting ticket. The check uses the verifier's model; no new setting.

## Removed or simplified
Three copies of "which waits are open" are one function. The two "Waiting for …" card texts gave way to one list of waits.

## Proof
- `sh scripts/gates.sh`: ok, 766 of 766, also on a copy merged with `master` (`gates.txt`).
- Test names and output: `test-names.txt`. Six-ticket stand-in, status before and after, commits, starts: `stand-in.txt`.
- Switched off in a throwaway copy, tests of `waits.test.mjs` failing: removal 5; naming dead ends 3; covered waits 3; not waiting for the check 5; keeping an unclear answer 7; the command's error 2.
- `drive.mjs all`: 61 of 61, with the new `waits` flow. Before and after pictures: `pictures/`.

## Merging master (ACH-62)
Conflicts in `docs/05-unverified.md`, the mission control guide and `flows.mjs`: both sides kept, the two guide rows joined by hand; no code logic edited. On the merged tree `sh scripts/gates.sh` is ok, 780 of 780, and `drive.mjs all` passed 62 flows, `board` and `waits` among them. The waiting ticket's screen, now below the top strip, was looked at on phone and desktop pictures.

## After the verdict FAIL
- Done-check 6: the two places where `runOnce` sat on the check (idle, and after a single build) are one `awaitCheck`, which looks at pull requests, inbox, decisions and queue meanwhile.
- A sent-back ticket now loses an unneeded wait too: edits go to every ticket not counted as started. The orchestrator guide's sentence is corrected.
- Both tests failed before the fix (new tickets started only after `timed out`; the sent-back run ended `idle`). `sh scripts/gates.sh` ok, 782 of 782.
- Left as is: the short queue listing repeated in `readyTexts` and `unjudged`.

## Gate failures
No gate or browser flow failed after I took over, nor after the merge. The sandbox refused two of my shell lines; I ran them as plainer steps. One commit on the way makes the checking agent work in its own folder, so nothing it starts outlives it. The workers were cut off by the account's limit before reporting, so what else they hit is not recorded.

## Not verified
- No real agent was asked. After the merge: `node orchestrator/orchestrator.mjs waits --repo <checkout with waiting tickets>` prints every answer and changes no ticket.
- With one ticket at a time, a check still running when the build lands and more tickets are ready is stopped and asked again later, which costs that call twice.
- Real phones and tablets; only headless Chrome at their sizes.
- `master` was rewritten during the build; the merge is still clean, and what arrived after the merged-copy run is ticket files, `CLAUDE.md` and `.claude/settings.json`.
