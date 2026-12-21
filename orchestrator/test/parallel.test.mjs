import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { held, queue, runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: "looked fine\n\nVERDICT: PASS" };
const A = "agent/T-1";
const B = "agent/T-2";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, tickets = { "T-1": "# One\n", "T-2": "# Two\n" }, extra = {}) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "parallel-"));
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad && ! grep -qs broken shared.txt\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, "shared.txt"), "start\n");
  for (const [id, text] of Object.entries(tickets)) writeFileSync(join(repo, `tickets/ready/${id}.md`), text);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const home = join(root, "state");
  const config = {
    repo,
    home,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    parallel: 2,
    portBase: 4510,
    portBlock: 10,
    dailyCap: 5,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 3,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra,
  };
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  return { repo, config, state: openState(home), calls };
}

function assertHome(repo, state) {
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.deepEqual(readdirSync(join(state.dir, "worktrees")), []);
  assert.equal(git(repo, "worktree", "list").split("\n").length, 1);
}

test("two tickets are built at the same moment, each in its own checkout with its own ports", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true, meet: 2 }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true, meet: 2 }, PASS],
  };
  const { repo, config, state, calls } = setup(plan, undefined, { sandbox: true });
  const before = git(repo, "rev-parse", "main");
  const savedClaudeConfigDir = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = "/orchestrators/own/claude";
  let outcome;
  try {
    outcome = await runOnce(config, state);
  } finally {
    if (savedClaudeConfigDir === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = savedClaudeConfigDir;
  }
  assert.equal(outcome, "2 review");
  assertHome(repo, state);
  assert.equal(git(repo, "rev-parse", "main"), before);
  assert.equal(state.tickets["T-1"].status, "review");
  assert.equal(state.tickets["T-2"].status, "review");
  assert.match(git(repo, "ls-tree", "-r", "--name-only", A), /one\.txt/);
  assert.match(git(repo, "ls-tree", "-r", "--name-only", B), /docs\/work\/T-2\/4-test\/verdict\.md/);
  const builders = calls().filter((call) => call.args[1].includes("Implement the ticket"));
  assert.deepEqual(builders.map((call) => call.port).sort(), ["4510", "4520"]);
  assert.notEqual(builders[0].cwd, builders[1].cwd);
  assert.ok(builders.every((call) => !call.cwd.startsWith(repo)));
  assert.match(builders.find((call) => call.port === "4520").args[1], /only ports 4520 to 4529/);
  for (const call of builders) {
    assert.equal(call.claudeConfigDir, "/orchestrators/own/claude");
    assert.equal(call.mcHost, "127.0.0.1");
    assert.equal(call.mcPort, String(Number(call.port) + 1));
    assert.match(call.achenticHome, /attempt-homes/);
  }
  const settings = JSON.parse(readFileSync(join(config.home, "agent-settings.json"), "utf8"));
  assert.ok(settings.sandbox.filesystem.allowWrite.includes(join(repo, ".git")));
  const runs = readFileSync(join(state.dir, "runs.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.ok(runs.every((run) => run.cwd.includes("worktrees")));
  assert.equal(state.startedToday(), 2);
});

test("with auto-merge, the second ticket is brought up to date, rechecked and merged", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true }, PASS],
  };
  const { repo, config, state, calls } = setup(plan, undefined, { autoMerge: true });
  assert.equal(await runOnce(config, state), "2 merged");
  assertHome(repo, state);
  assert.ok(existsSync(join(repo, "one.txt")) && existsSync(join(repo, "two.txt")));
  assert.equal(calls().length, 4);
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /T-2 Two: brought up to date with main, checking again/);
  assert.match(git(repo, "ls-tree", "-r", "--name-only", B), /one\.txt/);
  assert.equal(await runOnce(config, state), "idle");
});

test("a ticket that conflicts with one merged before it goes back to its builder, then merges", async () => {
  const plan = {
    [A]: [{ write: { "shared.txt": "from one\n" }, commit: true }, PASS],
    [B]: [{ write: { "shared.txt": "from two\n" }, commit: true }, PASS, { merge: "main", write: { "shared.txt": "from one\nfrom two\n" }, commit: true }, PASS],
  };
  const { repo, config, state, calls } = setup(plan, undefined, { autoMerge: true });
  assert.equal(await runOnce(config, state), "2 merged");
  assertHome(repo, state);
  assert.equal(readFileSync(join(repo, "shared.txt"), "utf8"), "from one\nfrom two\n");
  const second = calls().filter((call) => call.branch === B);
  assert.equal(second.length, 4);
  assert.match(second[2].args[1], /conflicts with it\. Run git merge main/);
  assert.ok(second[2].args.includes("--resume"));
  assert.equal(state.tickets["T-2"].attempts, 2);
  assert.match(git(repo, "show", "main:docs/work/T-2/4-test/verdict.md"), /VERDICT: PASS/);
});

test("a clean merge that breaks the gates goes back to the builder with the gate output", async () => {
  const plan = {
    [A]: [{ write: { "bad": "" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true }, PASS, { remove: ["bad"], commit: true }, PASS],
  };
  const { repo, config, state, calls } = setup(plan, undefined, { autoMerge: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad || test ! -e two.txt\n");
  git(repo, "commit", "-qam", "gates: the two files cannot coexist");
  assert.equal(await runOnce(config, state), "2 merged");
  assertHome(repo, state);
  assert.ok(!existsSync(join(repo, "bad")) && existsSync(join(repo, "two.txt")));
  assert.match(calls().filter((call) => call.branch === B)[2].args[1], /without conflicts, but the result no longer passes/);
});

test("a ticket waits until the tickets it depends on are merged", async () => {
  const plan = { [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS], [B]: [{ write: { "two.txt": "2" }, commit: true }, PASS] };
  const { repo, config, state } = setup(plan, { "T-1": "# One\n", "T-2": "# Two\n\nDepends on: T-1\n" });
  assert.deepEqual(queue(config, state), ["T-1"]);
  assert.deepEqual(held(config, state), [{ id: "T-2", on: ["T-1"] }]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(await runOnce(config, state), "idle");
  assert.equal(state.tickets["T-2"], undefined);
  git(repo, "merge", "-q", "--no-ff", "-m", "merge one", A);
  assert.deepEqual(queue(config, state), ["T-2"]);
  assert.equal(await runOnce(config, state), "review");
  assertHome(repo, state);
});

test("the daily cap limits how many start together, and one blocked ticket does not stop the other", async () => {
  const capped = setup({ [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS] }, undefined, { dailyCap: 1 });
  assert.equal(await runOnce(capped.config, capped.state), "review");
  assert.equal(capped.state.tickets["T-2"], undefined);
  assert.equal(await runOnce(capped.config, capped.state), "skipped");

  const mixed = setup({ [A]: [{ result: "login expired", error: true }], [B]: [{ write: { "two.txt": "2" }, commit: true }, PASS] }, undefined, { autoMerge: true });
  assert.equal(await runOnce(mixed.config, mixed.state), "1 merged, 1 blocked");
  assertHome(mixed.repo, mixed.state);
  assert.equal(mixed.state.tickets["T-1"].status, "blocked");
  assert.ok(existsSync(join(mixed.repo, "two.txt")));
});

test("a checkout that cannot be set up blocks its ticket and leaves nothing behind", async () => {
  const { repo, config, state, calls } = setup({}, { "T-1": "# One\n", "T-2": "# Two\n" }, { treeSetup: "false" });
  assert.equal(await runOnce(config, state), "2 blocked");
  assertHome(repo, state);
  assert.match(state.tickets["T-1"].reason, /Setting up the ticket's checkout \(false\) failed/);
  assert.throws(calls);
});
