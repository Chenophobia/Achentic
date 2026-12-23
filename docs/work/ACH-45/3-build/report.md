# ACH-45 build report

## Changed
- Tracked files: the real host name, the account's home folder, the live address and the owner's name are replaced. A mission-control test fixture named after the account is now `DESKTOP`.
- `private-names.test.mjs`: fails on a `.ts.net` host or a home folder outside one allowed list, naming `file:line` only.
- `orchestrator/lib/shareable.mjs`: cuts the checkout to relative paths and the home folder to `~` in what is saved under `docs/work/` and `docs/adr/`, in added notes, and in text sent to GitHub. `~/.achentic/` keeps full paths.
- Both ticket templates, `orchestrator/README.md`, `docs/05-unverified.md`.

## Removed or simplified
The arena's `save`, `commitNote`, its copy in `ship.mjs`, and `copyFileSync` are gone.

## Proof
After merging `master`: `sh scripts/gates.sh` exit 0, 460 of 460 pass; `drive.mjs all`: 50 flows passed.

Repository test, before (1 pass, 1 fail):

    Write <machine>.<tailnet>.ts.net, /Users/agent, /Users/Shared, /Users/Guest, /Users/<you> instead of the real name in:
    docs/work/ACH-35/1-plan/ticket.md:55
    mission-control/README.md:139
    setup/SETUP.md:79
    tickets/ready/ACH-35.md:55

After: 2 pass, 0 fail.
Path test (`shareable.test.mjs`): before 0 pass, 2 fail (`gates.txt` and the `gh` text held full paths); after 2 pass, 0 fail.
After the "before" run one expected line of the `gh` text changed (a bare folder now becomes `.`).

Matching lines, before and after: owner's name 42 to 0, live address 3 to 0, host name 4 to 0, home folder 3 to 0.
The slides and the PDF were searched for the name, host name and home folder: none.

## Gate failures
None in the gate runs. The orchestrator sent the branch back once: it conflicted with `master`, where
ACH-44 had appended to `docs/05-unverified.md` too. Both entries are kept.

## Not verified
- The real orchestrator has not run with the new code, and no real pull request was made with it.
- No test covers path cutting in the override verdict, review notes, arena files or checklist comment; they use the same function.
- Not cut: a builder's own notes, ticket text from mission control, the account's name outside a path.
- This ticket's own `4-test/` files are saved by the old orchestrator. If its verdict quotes a full path, the new test will fail on it.
- The repository test cannot look for the owner's name or the live address without holding them.
- The git history still holds the old text. Nothing was rewritten.
