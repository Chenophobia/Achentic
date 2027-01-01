# ACH-79 design

## Found
- Stages: build, branch checks, gates, check, docs writer, verifier. Only the last `VERDICT:` line counted.
- Verifier prompt: poteto-mode first. One 3-try count existed. No old-version copy. A clean base merge was never judged again.
- Merged later: ACH-78 (one role file per agent, `## ` parts); ACH-81 (waits for the notes folder, here before the judge).

## Shapes
1. Patch the prompt and the regex in place: small, but the answer form is defined in two files.
2. One module (`lib/judge.mjs`) owns the checklist rows and their parser; pipeline only routes outcomes.
3. A state machine replacing the check list in pipeline.mjs: cleaner, far larger than the ticket.

Chosen: 2. Outcomes are pass, fail or blocked. Docs is a step after pass, with a `judged` mark for resume.
After ACH-78: every word the judge and writer are told is in their role file; code only fills the slots.

## Removed or simplified
- `verifierAsk`, the `CHECK` parser, `VERDICT_LINE` and seven checklist.json items: one parser, Line and Point rows.
- "Docs writer failed, back to the builder" and "docs writer crashed, ticket blocked": both paths are gone.
- No `--disallowedTools` edit list: the judge's `tools:` header already has no Edit or Write.
- The builder's check watcher is shared with the judge.

## Files
roles/{judge,builder,docs-writer}.md, lib/{judge,agents,pipeline,docs,ship,checklist,roles}.mjs,
review/checklist.json, mission-control/lib/{data,crew,agents}.mjs, guide pages, test fixtures.

## Decisions on unclear points
- Judge effort: `security-effort` for `Security: yes`, else the file's or the machine's; `Effort:` does not reach it.
- A PASS with a missing row is the judge's fault: judged once more, then blocked with an alert.
- "Code that changes after the verdict" includes merged-in code. The old copy is set up by Achentic, started by the judge.
- A docs writer run that fails counts as one of its two tries. `## Added` done-checks are checklist lines too.
- The ticket's judge text keeps its words; its headings sit one level lower, because `## ` starts a part.
- No `helpers:` for the judge: ACH-78 gives it none, and interrogate names its own agents.
- After the verdict: the whole filed section is protected and shown to the judge; numbered lines are read as before.
- A command passes if it works from the root, the page's folder or a folder it names: a false no loses the page.
- One count of noes, not one attempt limit: a limit would have blocked tickets over conflicts, which are no no.

## Risks
- Every fake judge answer in the tests carries the six points, and plans give a second answer after a merge.
- More judge runs: with several open pull requests, one merge can send the others to be judged again.
