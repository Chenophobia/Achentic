# A builder that is sent back is told again how to have the check run, and checks its fix before it commits

Short name: Check before recommit
In one sentence: A builder that is sent back after a failed check now has the check run on its fix before it commits again, instead of arguing from the code.
Version: fix

## Goal
Since ACH-38 a builder can have the project's check run while it builds. It is told how only in the message that starts the ticket. The message that sends it back after a failure does not say it again, and by then the first message lies hundreds of turns behind. On 2026-12-22 the builder of ACH-28 was sent back twice after a failed check, never asked for the check, wrote in its second report that the browser flows cannot run where it works, and spent a whole try each time to learn what one request would have told it. After this ticket every message that sends a builder back says how to have the check run, and after a failed check it says to do so before committing.

## Done-check (must be able to pass or fail)
1. When the project declares a check, every message the orchestrator sends a builder after the first one carries the same instructions for the check on request as the first one, taken from one place in the code. That holds whatever sent the builder back: failed gates, a failed check, a reviewer's finding, a conflict with the base branch, a failed check on the pull request, a try that ended without a commit, and a note from a person. A test for each kind the orchestrator has.
2. When what sent the builder back was a failed check, the message also says, before the finding, that the builder is to have the check run on its fix and read the answer before it commits, and that a failing flow can be asked for by its name. A test shows the sentence after a failed check, and shows it is not there after failed gates.
3. When the project declares no check, none of this is in any message. A test.
4. The message that starts a ticket says what it said before.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The text of one send-back message after a failed check, as a test prints it.

## Known
- ACH-28 on 2026-12-22. First try: 209 turns, the pop-up was built, the check was never asked for, and 21 of 43 flows then failed. Second try: 40 turns, the flows were changed from reading the code, the report said "The browser flows themselves still can't run in this sandbox", and 6 of 43 flows then failed. Neither try's record mentions the request file once.
- A builder's tries share one session, so the first message is still in it, but far back.
- The first message already ends its instructions with: on a ticket that changes a screen, ask for this check and read its result before you say you are done. That sentence was in the first try's message and was not followed, so repeating the same words in the same place is not enough for the case of a failed check: put the new sentence of step 2 first in the message.
- The reviewer's message already says where the orchestrator's own run of the check is saved. Leave it as it is.
- ACH-40 added a message that continues a builder whose run ended without a commit. It counts as a message after the first one.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-43`. Do not push.
