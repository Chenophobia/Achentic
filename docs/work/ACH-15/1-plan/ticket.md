# A preview link on a built ticket's tile, one click to the app with that change

Depends on: ACH-14

## Goal
The person can try a built change in the running app with one click from the ticket's tile, without first opening the panel, and can still do so after the ticket has merged.

## Done-check (must be able to pass or fail)
1. In a project that has a preview set up, a ticket that is ready to merge shows a Preview link on its tile in the chambers and on its card in Needs you. So does a blocked ticket whose branch has commits.
2. One click on the link opens a new browser tab. When the preview is already showing that ticket and answers, the tab goes straight to the preview's address. Otherwise the tab shows that the preview of that ticket is starting, with the last lines of its output, and goes to the preview's address by itself as soon as it answers.
3. When starting fails or takes longer than ten minutes, the tab says so and shows the last lines of the output. It never ends on a blank page.
4. A click on the link does not open the ticket's panel and does not select the tile.
5. A merged ticket has the same link in its panel. It previews the commit that merged the ticket, so the app shows the state right after that change.
6. One preview per project runs at a time, as today. Starting another replaces it, and the tab that waited on the replaced one says which ticket replaced it.
7. A project with no preview set up shows no link on any tile. The panel keeps today's hint on how to set one up.
8. Achentic's own repository gets `scripts/preview.sh`: it starts mission control from the checkout it is run in, on `PORT`, bound to `HOST`, against a made-up home with changing data. It never reads the machine's real Achentic home, never starts the orchestrator and carries out no decision.
9. The Preview button and the preview's state in the panel of a ticket that is ready to merge work as before.
10. At 390 pixels wide the link on a tile is at least 32 pixels high and does not overlap the tile's other content.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests that fail without the change for steps 3, 5, 6 and 7, and a test that runs `scripts/preview.sh` on a free port, sees the page answer, and checks that nothing under the real home was read or written.
- Flows in `tools/verify/` for steps 1, 2, 4 and 7, with a preview command made for the test. The orchestrator runs the flows after the build; read `.verify-evidence/orchestrator-drive.txt`.
- In the report: for each step, whether a flow covers it, a test covers it, or it was only read from the code.

## Known
- Asked for by the owner on 2026-12-20, in these words: "A preview link on each finished ticket, so you can try the change in one click", explained as a link right on the ticket's tile once it is built, to try the change before it merges.
- On this machine tickets with a passing verdict merge by themselves right after the verdict (`ACHENTIC_AUTO_MERGE=notes`), so few tickets ever wait as ready to merge. That is why step 5 puts the link on merged tickets too.
- Today: the panel of a ticket that is ready to merge has a Preview button. `startPreview` in `mission-control/lib/preview.mjs` checks the ticket's branch out into `preview-tree` under the project's folder, runs the project's preview command there and tells when its port answers. The setting is `preview.json` in the project's folder under the Achentic home: `command`, `port`, `url`. See "Previews" in `mission-control/README.md`.
- A browser only lets a page open a new tab during the click itself. Open the tab in the click and let that tab do the waiting. The waiting view has to be part of the one page file.
- The file `preview.json` for Achentic on the Mac mini is written by hand, outside this ticket, once `scripts/preview.sh` exists.
- ACH-11 added the browser check in `tools/verify/`. A ticket that changes the page adds or updates its flow.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-15`. Do not push.
