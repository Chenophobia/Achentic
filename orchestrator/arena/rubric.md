Score every proposal from 1 to 5 on each line, and give one sentence of evidence per score.

- Done-check: does it make the ticket's done-check pass, on the running app, with nothing left to the builder's imagination?
- Net simplicity: what the codebase looks like afterwards, not only what is added. Deleting, merging or simplifying existing code scores higher than adding beside it; fewer files, concepts and dependencies score higher.
- Fit: does it follow CLAUDE.md and the structure the code already has?
- Robustness: bad input, failures and existing data are handled.
- Scalability: it still works with far more data or use than today, or it says honestly where it stops.
- Speed: nothing slow sits on a path the user waits on, and work that can run side by side does.
- Risk: how likely the build is to go wrong or need rework. Lower risk scores higher.

Done-check and Net simplicity count double. When two proposals are otherwise equal, the one that removes more wins. A proposal that scales or runs faster than this app will ever need does not earn points for it.
