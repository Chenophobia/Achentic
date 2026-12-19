---
type: how-to
title: Start from this template
sources:
  - package.json
  - .github/
---

# Start from this template

Turn a copy of this folder into a repository that agents can build in.

## Before you start

- The copy includes `.github/`, `.claude/` and `CLAUDE.md`.
- Claude Code is signed in.

## Steps

1. Install both plugins for the repository. Copying `.claude/settings.json` is not enough.

   ```sh
   claude plugin install pstack@cursor-plugins --scope project
   claude plugin install mattpocock-skills@claude-plugins-official --scope project
   ```

1. Install the dependencies.

   ```sh
   npm ci
   ```

1. Replace `src/` and `test/` with the real app. Keep the configuration.
1. Rewrite `README.md` and `docs/architecture.md` for the real app.
1. In Claude Code, inside the repository, run `/pstack:create-verification-skill`.
1. On GitHub, protect the default branch and require the `gates` check.
1. On GitHub, create the label `agent`. The issue form in `.github/ISSUE_TEMPLATE/` uses it.

## Check it worked

```sh
npm run gates
```

The last line is `gates: ok`.
