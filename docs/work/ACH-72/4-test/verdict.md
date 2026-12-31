# Verdict on ACH-72: Try again carries on from the work that is there

The change does what the ticket asks. I found no functional defect, only two small tidiness points.

## What I ran
- **Gates:** `sh scripts/gates.sh` ended with `gates: ok`, 890 tests passing and none failing.
- **Project check:** I read the orchestrator's run in `.verify-evidence/orchestrator-check.txt`. It shows 73 flows passed and exit 0, and it ran after the branch's last commit. It includes `try-again` at 1440, 1100 and 390 wide. I also looked at three of that flow's screenshots.
- **Real requests:** I ran the page's server on port 7170 against a made-up home. I sent requests with `curl`, and the server started the real `orchestrator.mjs decide` for each.
- **Request tests:** I ran the tests for carrying on, starting over and `retry --keep` again on their own, and all 10 passed.

| What I sent or set up | What happened |
|---|---|
| `retry` with a note, as a forwarded iPhone | Status `resume`, same branch, 3 tries kept, finding plus note, note in the ticket text, no `stale/` branch |
| `retry` again on the resumed ticket | 409, nothing filed |
| `restart` | Old work kept as `stale/LJA-5-…`, ticket record cleared |
| `retry` with the branch gone | Log says "started fresh, because branch agent/LJA-5 no longer exists" |
| `retry` and `restart` while the work is not saved | Both stayed filed and the ticket stayed blocked; the waiting `retry` carried on once the mark was gone |
| Action `nuke`, and `["retry"]` as a list | 400 for both |
| A request to a view-only server | 403 |
| Search of the whole home for the address and browser name lines I sent | None found |

## What I found
- **Formatting:** `orchestrator/lib/pipeline.mjs:487` lacks a space in `finding },autoMerges(`. It has no effect on behaviour.
- **Styling:** `mission-control/public/index.html` adds a second `.dacts{…}` rule just below the existing one, where the first could have been extended.
- **Subtraction:** the command line and the page now share one write (`carryOn`). The server's duplicate action check is gone, and the two log writers became one. I found no near-duplicate or dead code.
- **Notes:** the design note and build report match the code. The report also says that an iPad calling itself a Mac is logged as a computer.
- **Documentation:** there is no `scripts/docs-standard.json`, so no documentation writer ran. The two READMEs the author updated match what I saw.

## What I could not check
- I could not press the buttons in a browser myself, because Chrome cannot start in this sandbox. Those points rest on the orchestrator's run, the screenshots and the code.
- No real builder continued after a press; only the fake agent did.
- I did not test a real phone over the private network.
- I did not test a `retry` file applied to a ticket that has already merged. The page's server refuses to file one.
- The sandbox blocked the process list. I stopped both servers I started, nothing listens on ports 7170 to 7179, my temporary folder is removed and the working tree is clean.

CHECK done-check 1: PASS - A real request left the ticket waiting to continue on the same branch with its tries, finding and note, and the rerun tests showed the saved session and the builder receiving both for blocked and ready-to-merge tickets.
CHECK done-check 2: PASS - With the branch gone the log said it started fresh and why, and requests on unsaved work stayed filed until the work was marked as saved.
CHECK done-check 3: PASS - A real restart kept the old work as a stale branch, the browser run showed Start over asking first and naming 3 tries, the card and Needs you only send retry, and a view-only server refused the request.
CHECK done-check 4: PASS - The browser run at three widths showed "carries on from try 3" and "starts over, the old work is kept as stale/…", and I saw the server return the first text as the applied result.
CHECK done-check 5: PASS - Each accepted request was logged at once with its kind, note and origin, the applied line repeated them with the time, and no address or browser name line was in any file.
CHECK done-check 6: PASS - The command line code is unchanged, its keep tests pass, and the two named test files have no difference from master.
CHECK typing: PASS - The change is plain JavaScript and adds no type escape hatch of any kind.
CHECK comments: PASS - A search of the added lines found no comment in JavaScript.
CHECK subtract: PASS - The duplicate action check was removed, and the carry-on write and the log-line writer were each merged into one shared function.
CHECK lean: PASS - I found no near-duplicate or dead code, and only a second style rule for the same element that could have been merged.
CHECK notes: PASS - The design note and build report match the code and the behaviour I saw, including the limits they name.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Try again now always carries on from the work that is already there, and starts fresh only when that work's branch no longer exists.
DECIDED: Starting from zero is a separate, quieter choice called Start over, which asks once and keeps the old work.
DECIDED: Every request is logged with its time and the kind of device and browser it came from, never with an address or a device name.

VERDICT: PASS+NOTES
