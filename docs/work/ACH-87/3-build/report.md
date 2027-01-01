# ACH-87 build report: security checks

## What changed and why
Every ticket now gets three checks after the project's own: keys, unsafe code, packages. A finding sends it back; a check that
cannot run blocks it. A small set of rules can not find everything, so the judge still looks at every change for security.

## Since the last verdict
Judged commit: c3ada7f.
- Page text without a tag was not found: text glued from input, or a query or path value, sent with Express `send` is now found.
- A query object with glued text was not found: its `text` or `sql` is now read like a plain argument.
- A token collected in a loop was not found: a random number added to what a function named for a secret returns now counts.
- A value passed to `setToken(...)`, and one in a sentence after "is", were not found: both are now. Tests added for all five.
- Newly seen form and `next` file speed (notes): the form is in the private list; speed unchanged.

## Checklist
1. `ownChecks` in `pipeline.mjs` runs `securityCheck` (`security.mjs`) after gates and project check, also on re-checks and after the documentation writer; no project setup.
2. A finding returns "retry" with `rule in file:line` and counts as a try; `security.test.mjs` plants one of each kind for three tries.
3. Own search in `keys.mjs`, also for a value in a call such as `setToken(...)` or in a sentence; examples in `made-up-keys.mjs`; harmless list in `keys.test.mjs`.
4. `guardPush` runs before each push that sends content; logs, saved outputs, ticket log and the state alerts are built from are redacted; tests show no network call.
5. Biome security rules where a project has Biome, plus own rules (`unsafe.mjs`); tests found and not found, also for the five forms above; accepted forms in README and message; later forms in private file.
6. `holes.mjs`: asks only when packages change; a new high or critical hole stops, an older one is a note; tests in `security.test.mjs`.
7. `scripts/security-allow.txt` (rule, file:line, reason), read from the base branch and protected like a gate; a test shows an agent's own line does nothing.
8. A check that cannot run blocks with "Security checks could not run"; tested without internet and without the linter.
9. On `examples/tiny-notes-ts`, before the last speed changes: keys 15-22 ms, unsafe code 204-219 ms, packages 967-1122 ms, all three 984-1205 ms.
10. `orchestrator.mjs security --repo <path>` writes a private file, prints numbers; on Achentic at this code: keys 0, unsafe code 0, packages 0; no finding changed on 1937 real files.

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
