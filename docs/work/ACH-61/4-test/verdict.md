# Verdict on ACH-61: the test run no longer fails because the machine is busy

**The change does what the ticket asks.** The 16 timing-dependent tests now wait for the event they are about. Each one still fails when its behaviour is switched off. Only tests and notes changed; the orchestrator, the gates and CI are untouched.

## What I ran

| Run | Result |
|---|---|
| `sh scripts/gates.sh` in this checkout | `gates: ok`, 744 of 744, 254.5 s |
| `drive.mjs all`, read from the orchestrator's saved run | 60 flows passed, exit 0 |
| Author's `proof.py`, rerun in my own clone, behaviour off | all 16 changed tests fail, as they should |
| Same script, unlucky timing forced (slow git, slow request pickup, late researcher) | all 16 pass |
| Full suite with 10 busy loops on 10 cores, once | 744 of 744, 382 s (author's ten: 381 to 386 s) |

**My own attempts to break it:**
- **Agents start 1.2 s late:** I ran 10 of the changed tests this way and all passed. The old versions passed too, so this shows no harm but doesn't show the fix.
- **GitHub changes 8 s after the third build starts:** the first test passes.
- **Only one of the two pull requests changes:** the first test fails with "never saw both pull requests handled", as it should.
- **GitHub changes before the third build is up:** the first test fails. The ticket rules this order out, so the new wait is needed.
- **Moved hold in `fake-claude.mjs`:** the hold now comes after the step's writes. The tests in `stop.test.mjs` that already used it keep their meaning and pass.

## What I found (none of it blocks)
1. **One test can still lose its point.** "Finish in the opposite order they started" in `parallel.test.mjs` still uses 300 ms and 100 ms waits and never checks the order. It can't fail wrongly, and the report lists it. On a busy machine, though, it may not test what its name says. The author fixed the same weakness in the "dependency merges" test.
2. **Small miscount.** The report says four `setTimeout` calls were removed from the tests; the diff removes five.

## What I could not check
- **Ten loaded runs in a row:** I made one, because ten take over an hour. The other evidence is the author's record, made on the same test code; only notes were committed after it.
- **Time before the change:** I did not time the old suite. The author recorded 254.4 s, and my run of the new one took 254.5 s.
- **Browser flows:** they can't run in this sandbox, so I only read the saved result.
- **Other conditions:** I tried no heavier load, other machine or Linux.

I removed my clones and temporary files. No busy loop is left, nothing listens on ports 7160 to 7169, and the checkout is clean.

## Review checklist

CHECK done-check 1: PASS - The stand-in for GitHub changes only after the third build is logged as started and the build ends only once both pull requests are handled, and it passed with the change at once, 3 s late and 8 s late.
CHECK done-check 2: PASS - The time-limit test now waits for the result file and the slower sibling waits for the log line that the first ticket merged, and both passed under forced timing.
CHECK done-check 3: PASS - My own search of the four test folders found no fixed wait of this kind that the report does not either change or name with a reason.
CHECK done-check 4: PASS - I reran the switch-off proof and all 16 changed tests failed with their behaviour off.
CHECK done-check 5: PASS - The author's record shows ten passes in a row on the same test code, and the one full loaded run I made myself also passed with 744 of 744 in 382 s.
CHECK done-check 6: PASS - My run of the new suite took 254.5 s against the author's recorded 254.4 s before the change, which I did not time again.
CHECK typing: PASS - The change is plain JavaScript test code and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - The comment gate passed and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - The `said()` helper, five fixed timers, the arena test's time arithmetic and two needless 300 ms waits went, and `waitFor` moved to one shared file.
CHECK lean: PASS - The change extends the existing `until` and `meet` steps of the fake agent instead of adding new ones, and I found no code left unused.
CHECK notes: PASS - The design note and build report match the code and my reruns, apart from a miscount of four removed timers where the diff shows five.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Tests that depended on lucky timing now wait for the thing they are about to happen, so a busy machine should no longer send finished work back.
DECIDED: Only the tests changed; how Achentic builds, checks and merges tickets stays exactly as it was.
DECIDED: A few short time limits inside other tests stay as they are, because they passed every run on a fully busy machine.

VERDICT: PASS+NOTES
