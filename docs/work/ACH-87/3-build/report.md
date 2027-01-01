# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back; a check that
cannot run blocks it. A small set of rules can not find everything, so the judge still looks at every change for security.

## Since the last verdict
Judged commit: 600fa48.
- Mission control showed the builder while the judge worked: the passed security line no longer moves the stage. Test added; a real run said `Build` before and `Test` now.
- Large files with markup took four times as long at twice the size: fixed in the readers, tests added. The verdict's files at 160 KB: 24 and 22 ms.
- Same kind of slowness elsewhere fixed and tested; made-up files with thousands of chained calls, assignments or separate variables are still slower than in step.
- Same findings as the judged code on 1364 real files. The crash course picture shows the checks.
- The hand-over then lacked checklist answers: added. Removed `tickets/ready/ACH-89.md`, which this branch still carried though master no longer has it.

## Checklist
1. `ownChecks` in `pipeline.mjs` runs `securityCheck` (`security.mjs`) after gates and project check, also on re-checks and after the documentation writer; no project setup.
2. A finding returns "retry" with `rule in file:line` and counts as a try; `security.test.mjs` plants one of each kind for three tries.
3. Own search in `keys.mjs`; an example per form in `made-up-keys.mjs`; harmless list (commit id, lock checksum, token in a name) in `keys.test.mjs`.
4. `guardPush` runs before each push that sends content; logs, saved outputs, ticket log and the state alerts are built from are redacted; tests show no network call.
5. Biome security rules where a project has Biome, plus own rules (`unsafe.mjs`); tests found and not found; accepted forms in README and message; later forms in private file.
6. `holes.mjs`: asks only when packages change; a new high or critical hole stops, an older one is a note; tests in `security.test.mjs`.
7. `scripts/security-allow.txt` (rule, file:line, reason), read from the base branch and protected like a gate; a test shows an agent's own line does nothing.
8. A check that cannot run blocks with "Security checks could not run"; tested without internet and without the linter.
9. On `examples/tiny-notes-ts`, before the last speed changes: keys 15-22 ms, unsafe code 204-219 ms, packages 967-1122 ms, all three 984-1205 ms.
10. `orchestrator.mjs security --repo <path>` writes a private file, prints numbers; on Achentic at this code: keys 0, unsafe code 0, packages 0.

## Beyond the checklist
- The builder's eight security rules in `roles/builder.md`, from the ticket's decisions.
- The notes guard (`sensors/lib/keys.mjs`) now shares the key list.
- The stage fix in `mission-control/lib/crew.mjs`; docs in both READMEs, `00-crash-course.md`, `05-unverified.md` and `08-phases.md`.
- Existing tests adjusted for projects that name the linter without having it installed.
## Removed or simplified
Check lists and project-line runners became one each; one "checked first" list serves three rules; five notes key patterns are gone.
## Gate results and behaviour
Gates quick green, covering tests pass, the orchestrator's check passed 41 of 41 flows. A ticket changing packages on yarn, pnpm or
bun, or with no lockfile, is blocked; so is Biome older than 1.8.
## Not verified
Real agents; mission control in a browser; a real push stopped by the guard; `npm audit` truly offline; the owner's other projects.
