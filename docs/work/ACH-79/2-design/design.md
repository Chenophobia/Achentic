# ACH-79 design

## Found
- Stages: build, branch checks, gates, check, docs writer, verifier. Only the last `VERDICT:` line counted.
- Verifier prompt: a long string in agents.mjs starting with poteto-mode; its `CHECK` keys lived in checklist.json.
- One 3-try count existed already. No old-version copy. A clean base merge was never judged again.

## Shapes
1. Patch the prompt and the regex in place: small, but the answer form is defined in two files.
2. One module (`lib/judge.mjs`) owns the checklist, the answer form and its parser; pipeline only routes outcomes.
3. A state machine replacing the check list in pipeline.mjs: cleaner, far larger than the ticket.

Chosen: 2. Outcomes are pass, fail or blocked. Docs is a step after pass, with a `judged` mark for resume.

## Removed or simplified
- `verifierAsk`, the `CHECK` parser, `VERDICT_LINE` and seven checklist.json items: one parser, Line and Point rows.
- The inline verifier prompt: replaced by roles/judge.md, copied from the ticket.
- "Docs writer failed, back to the builder" and "docs writer crashed, ticket blocked": both paths are gone.
- The builder's check watcher is shared with the judge.

## Files
orchestrator/roles/judge.md, lib/{judge,agents,pipeline,docs,ship,checklist,lenses,models}.mjs, review/checklist.json,
mission-control/lib/{data,crew}.mjs, guide pages, test fixtures that answer as the judge.

## Decisions on unclear points
- Judge effort: xhigh for `Security: yes`, else medium; the ticket's `Effort:` line no longer reaches the reviewer.
- A PASS with a missing row is the judge's fault: judged once more, then blocked with an alert.
- "Code that changes after the verdict" includes code a base merge brings, also into a waiting pull request.
  Its auto-merge is switched off first, and the merged branch is pushed only after the new verdict.
- "A running copy of the old version": Achentic checks it out and sets it up; the judge starts it (try-out skill).
- A docs writer run that fails counts as one of its two tries.
- Done-checks of `## Added` sections are checklist lines too.

## Risks
- Every fake judge answer in the tests carries the six points, and plans give a second answer after a merge.
- More judge runs: with several open pull requests, one merge can send the others to be judged again.
