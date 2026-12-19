# Make the template's documentation check pass a project's own lint

## Goal
The documentation check that new projects get from the template passes the lint of a project that lints its scripts folder, so adopting the standard never needs a hand-edited copy of the check.

## Done-check (must be able to pass or fail)
1. The template's documentation check script is byte-identical to the one on the main branch of Chenophobia/Learn-Japanese-Anki after its pull request 5 (the adoption of the documentation standard) is merged.
2. Run Biome's `ci` with the template's own Biome settings widened to include the scripts folder: it reports no error for the documentation check script or for the standard's JSON file.
3. The existing tests of the documentation check still pass unchanged.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of a new test that fails without the change: it runs Biome over the template's documentation check and the standard and expects a clean exit.

## Known
- Filed from GitHub issue 21 of this repository, written by the thread that built the documentation standard.
- The check was written in Achentic pull request 20. The template's Biome settings only cover the source and test folders, so the script was never linted there.
- learn-japanese-anki lints its scripts folder. Its Biome rejected the check for an assignment inside an expression, for a function over the complexity limit, and for formatting. The copy in that repository fixes all three by formatting the file and splitting the prose check into a word check and a length check. Behaviour is the same: that copy passes all 25 existing tests of the check.
- Learn-Japanese-Anki pull request 5 was merged on 2026-12-19 as commit 617e566. The build sandbox cannot reach GitHub. A checkout of that repository on its main branch at that commit is on this machine at `~/work/learn-japanese-anki`; read the script from its scripts folder there, and do not change anything in that checkout.
- This ticket changes a file under the template's scripts folder on purpose. It is the requested change, not a gate loosened to make something pass. The standard's rules do not change.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-3`. Do not push.
