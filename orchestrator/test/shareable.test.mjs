import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { gh } from "../lib/gh.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ID = "001-thing";
const PRINTS_PATHS = 'echo "at $(pwd -P)/feature.txt"\necho "at $HOME/.cache/thing"\n';

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(t) {
  const root = tempDir("shareable-");
  const home = join(root, "person");
  const repo = join(home, "work/app");
  const before = process.env.HOME;
  t.after(() => {
    process.env.HOME = before;
  });
  process.env.HOME = home;
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, ".gitignore"), ".verify-evidence/\n");
  writeFileSync(join(repo, "scripts/gates.sh"), PRINTS_PATHS);
  writeFileSync(join(repo, "scripts/check.sh"), PRINTS_PATHS);
  writeFileSync(join(repo, `tickets/ready/${ID}.md`), "# Thing\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const plan = join(root, "plan.json");
  writeFileSync(plan, JSON.stringify([{ write: { "feature.txt": "x" }, commit: true }, { result: passing(`read ${repo}/feature.txt and ${realpathSync(repo)}/feature.txt in ${repo}\n`) }]));
  process.env.FAKE_PLAN = plan;
  const config = {
    repo,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    dailyCap: 3,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
  };
  return { root, repo, config, state: openState(join(home, ".achentic/app")) };
}

test("what a ticket saves in the repository names no folder of the machine, and the log beside it keeps the full path", async (t) => {
  const { root, repo, config, state } = setup(t);
  assert.equal(await runOnce(config, state), "review");
  const saved = (name) => git(repo, "show", `agent/${ID}~1:docs/work/${ID}/4-test/${name}`);
  for (const name of ["gates.txt", "check.txt"]) {
    assert.match(saved(name), /^at feature\.txt\nat ~\/\.cache\/thing$/m, name);
  }
  assert.match(saved("verdict.md"), /^read feature\.txt and feature\.txt in \.$/m);
  for (const name of ["gates.txt", "check.txt", "verdict.md"]) {
    for (const folder of [root, realpathSync(root)]) assert.ok(!saved(name).includes(folder), name);
  }
  for (const name of ["gates", "check"]) {
    assert.ok(readFileSync(join(state.dir, "logs", `${ID}-${name}.txt`), "utf8").includes(`${realpathSync(repo)}/feature.txt`), name);
  }
});

test("what is sent to GitHub has the checkout and a ticket's own checkout cut, the home folder as ~, and a neighbouring folder left whole", async (t) => {
  const { root, config } = setup(t);
  const ghBin = join(root, "gh.sh");
  writeFileSync(ghBin, '#!/bin/sh\nprintf "%s\\n" "$@"\n', { mode: 0o755 });
  const home = join(homedir(), ".achentic/app");
  const body = [
    `${config.repo}/src/a.mjs:3`,
    `${home}/worktrees/ACH-1/src/b.mjs`,
    `cd ${home}/worktrees/ACH-1`,
    `in ${config.repo}, again`,
    `${homedir()}/.cache/thing`,
    `${config.repo}-two/src/c.mjs`,
    `${config.repo}.old/src/d.mjs`,
    `${homedir()}-other/e`,
  ].join("\n");
  const sent = await gh({ ...config, home, ghBin }, ["pr", "create", "--body", body]);
  assert.deepEqual(sent.trimEnd().split("\n"), [
    "pr",
    "create",
    "--body",
    "src/a.mjs:3",
    "src/b.mjs",
    "cd .",
    "in ., again",
    "~/.cache/thing",
    "~/work/app-two/src/c.mjs",
    "~/work/app.old/src/d.mjs",
    `${homedir()}-other/e`,
  ]);
});
