import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { held, queue, runOnce } from "../lib/pipeline.mjs";
import { judgedRef } from "../../sensors/lib/log.mjs";
import { request } from "../lib/decisions.mjs";
import { openState } from "../lib/state.mjs";
import { gitProgram } from "../lib/proc.mjs";
import { setLimit } from "../lib/workers.mjs";
import { tickets } from "../../mission-control/lib/data.mjs";
import { readTicketLog } from "../lib/ticketlog.mjs";
import { tempDir } from "./temp.mjs";
import { waitFor } from "./wait-for.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { when: "^# Judge", result: passing("looked fine") };
const A = "agent/T-1";
const B = "agent/T-2";
const C = "agent/T-3";
const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };

const logged = (has) => ({ file: "state/orchestrator.log", has });
const FIRST_MERGED = logged("T-1: merged");
const THIRD_STARTED = logged("T-3 Three: started");

function logLines(state) {
  return readFileSync(join(state.dir, "orchestrator.log"), "utf8").split("\n");
}

function git(repo, ...args) {
  return execFileSync(gitProgram(), args, { cwd: repo, encoding: "utf8" }).trim();
}

const examples = new Map();

function example(files) {
  const key = JSON.stringify(files);
  if (!examples.has(key)) {
    const repo = join(tempDir("parallel-example-"), "app");
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, path)), { recursive: true });
      writeFileSync(join(repo, path), text);
    }
    git(repo, "init", "-q", "-b", "main");
    git(repo, "config", "user.name", "test");
    git(repo, "config", "user.email", "test@localhost");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "init");
    examples.set(key, repo);
  }
  return examples.get(key);
}

function setup(plan, tickets = { "T-1": "# One\n", "T-2": "# Two\n" }, extra = {}) {
  const root = tempDir("parallel-");
  const repo = join(root, "app");
  const checked = extra.checkScript === undefined ? {} : { "scripts/check.sh": extra.checkScript, ".gitignore": ".verify-evidence/\n" };
  cpSync(example({
    "scripts/gates.sh": "test ! -e bad && ! grep -qs broken shared.txt\n",
    "package.json": '{"scripts":{"gates":"sh scripts/gates.sh"}}\n',
    "shared.txt": "start\n",
    ...checked,
    ...Object.fromEntries(Object.entries(tickets).map(([id, text]) => [`tickets/ready/${id}.md`, text])),
  }), repo, { recursive: true });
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

const THREE = { "T-1": "# One\n", "T-2": "# Two\n", "T-3": "# Three\n" };
const built = (file) => [{ write: { [file]: file }, commit: true, until: { file: "release" } }, PASS];
const release = (repo) => writeFileSync(join(dirname(repo), "release"), "");
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 500));

function heldTicket(repo, config, id) {
  return tickets({ name: "state", dir: config.home, repo }).find((ticket) => ticket.id === id);
}

test("a ticket held by the account's usage limit says so while another still builds, also with more room", async () => {
  const { repo, config, state } = setup({ [A]: [LIMIT], [B]: built("two.txt") }, THREE, { poolPollMs: 100, pauseMs: 3_600_000 });
  const root = dirname(config.home);
  setLimit(root, "state", 2);
  const run = runOnce(config, state);
  const third = () => heldTicket(repo, config, "T-3");
  try {
    await waitFor(() => state.tickets["T-1"]?.status === "resume", "T-1 pausing");
    for (const cap of [2, 5]) {
      setLimit(root, "state", cap);
      await aWhile();
      assert.equal(third().held, "Waiting for the account's usage limit");
      assert.ok(Date.parse(third().continuesAt) > Date.now());
      assert.equal(state.working["T-3"], undefined);
    }
  } finally {
    release(repo);
    await run;
  }
  assert.equal(third().held, undefined);
  assert.equal(third().continuesAt, undefined);
});

test("a ticket held by the disk starts as soon as there is room again, while others still build", async () => {
  let free = 100;
  const plan = { [A]: built("one.txt"), [B]: built("two.txt"), [C]: built("three.txt") };
  const { repo, config, state } = setup(plan, THREE, { poolPollMs: 100, minFreeGb: 1, freeGb: () => free });
  const root = dirname(config.home);
  setLimit(root, "state", 2);
  const run = runOnce(config, state);
  try {
    await waitFor(() => state.working["T-2"] !== undefined, "T-2 starting");
    free = 0;
    setLimit(root, "state", 3);
    await aWhile();
    assert.equal(state.working["T-3"], undefined);
    free = 100;
    await waitFor(() => state.working["T-3"] !== undefined, "T-3 starting once there is room");
  } finally {
    release(repo);
    await run;
  }
});

test("a ticket held by the daily limit says so while others still build, also with more room", async () => {
  const { repo, config, state } = setup({ [A]: built("one.txt"), [B]: built("two.txt") }, THREE, { poolPollMs: 100, dailyCap: 2 });
  const root = dirname(config.home);
  setLimit(root, "state", 2);
  writeFileSync(join(config.home, "orchestrator.json"), '{"dailyCap":2}');
  const run = runOnce(config, state);
  try {
    await waitFor(() => state.working["T-2"] !== undefined, "T-2 starting");
    setLimit(root, "state", 5);
    assert.equal(heldTicket(repo, config, "T-3").held, "Waiting for tomorrow: the daily limit of 2 tickets is reached");
  } finally {
    release(repo);
    await run;
  }
});

test("no agent can start or wake a helper by a way that is not counted", async () => {
  const { config, state, calls } = setup({ [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS] }, { "T-1": "# One\n" });
  await runOnce(config, state);
  for (const { args } of calls()) {
    const from = args.indexOf("--disallowedTools") + 1;
    const off = args.slice(from, args.findIndex((arg, at) => at >= from && arg.startsWith("--")));
    assert.deepEqual(off, ["Workflow", "SendMessage"]);
  }
  assert.equal(calls().length, 2);
});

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
  assert.match(git(repo, "ls-tree", "-r", "--name-only", `${B}~1`), /docs\/work\/T-2\/4-test\/verdict\.md/);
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
  for (const { args } of calls()) {
    const { allowWrite } = JSON.parse(args[args.indexOf("--settings") + 1]).sandbox.filesystem;
    assert.ok(allowWrite.includes(join(repo, ".git")));
  }
  const runs = readFileSync(join(state.dir, "runs.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.ok(runs.every((run) => run.cwd.includes("worktrees")));
  assert.equal(state.startedToday(), 2);
});

test("with auto-merge, the second ticket is brought up to date, rechecked and merged", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true, until: FIRST_MERGED }, PASS],
  };
  const { repo, config, state, calls } = setup(plan, undefined, { autoMerge: true });
  assert.equal(await runOnce(config, state), "2 merged");
  assertHome(repo, state);
  assert.ok(existsSync(join(repo, "one.txt")) && existsSync(join(repo, "two.txt")));
  assert.equal(calls().length, 5);
  assert.equal(calls().filter((call) => call.branch === B && call.args[1].startsWith("# Judge")).length, 2);
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /T-2 Two: brought up to date with main, checking again/);
  assert.match(readFileSync(join(state.dir, "restore.tsv"), "utf8"), /\tbranch\tagent\/T-2\t[0-9a-f]{40}$/m);
  assert.equal(git(repo, "branch", "--list", "agent/*"), "");
  assert.equal(await runOnce(config, state), "idle");
});

test("a ticket that conflicts with one merged before it goes back to its builder, then merges", async () => {
  const plan = {
    [A]: [{ write: { "shared.txt": "from one\n" }, commit: true }, PASS],
    [B]: [{ write: { "shared.txt": "from two\n" }, commit: true, until: FIRST_MERGED }, PASS, { merge: "main", write: { "shared.txt": "from one\nfrom two\n" }, commit: true }, PASS],
  };
  const { repo, config, state, calls } = setup(plan, undefined, { autoMerge: true });
  assert.equal(await runOnce(config, state), "2 merged");
  assertHome(repo, state);
  assert.equal(readFileSync(join(repo, "shared.txt"), "utf8"), "from one\nfrom two\n");
  const second = calls().filter((call) => call.branch === B);
  assert.equal(second.length, 4);
  assert.match(second[2].args[1], /conflicts with it\. Run git merge main/);
  assert.ok(second[2].args.includes("--resume"));
  assert.match(second[2].args[1], /The files in conflict: shared\.txt\./);
  assert.equal(state.tickets["T-2"].attempts, 2);
  const [said] = readTicketLog(state.dir, "T-2").filter((line) => line.type === "no");
  assert.equal(said.who, "merge conflict");
  assert.match(said.reason, /shared\.txt/);
  assert.match(git(repo, "show", `${judgedRef(repo, "main", "T-2")}:docs/work/T-2/4-test/verdict.md`), /VERDICT: PASS/);
});

test("two changelog lines at one place are joined without the builder, and a base that brought only record files is not checked again", async () => {
  const changelog = "# Changelog\n\n## Unreleased\n\n## 1.0.0\n";
  const line = (id) => changelog.replace("## Unreleased\n", `## Unreleased\n\n- ${id}\n`);
  const plan = {
    [A]: [{ write: { "CHANGELOG.md": line("T-1") }, commit: true }, PASS],
    [B]: [{ write: { "CHANGELOG.md": line("T-2"), "two.txt": "2" }, commit: true, until: FIRST_MERGED }, PASS],
  };
  const { repo, config, state, calls } = setup(plan, undefined, { autoMerge: true });
  writeFileSync(join(repo, "CHANGELOG.md"), changelog);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "changelog");
  assert.equal(await runOnce(config, state), "2 merged");
  assertHome(repo, state);
  assert.equal(calls().length, 4);
  assert.match(readFileSync(join(repo, "CHANGELOG.md"), "utf8"), /## Unreleased\n\n(- T-[12]\n){2}\n## 1\.0\.0\n$/);
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /T-2 Two: brought up to date with main, gates and check skipped/);
});

test("a ticket sent back for conflicting with the base branch is told the same check-on-request instructions as the first message", async () => {
  const plan = {
    [A]: [{ write: { "shared.txt": "from one\n" }, commit: true }, PASS],
    [B]: [{ write: { "shared.txt": "from two\n" }, commit: true, until: FIRST_MERGED }, PASS, { merge: "main", write: { "shared.txt": "from one\nfrom two\n" }, commit: true }, PASS],
  };
  const { config, state, calls } = setup(plan, undefined, { autoMerge: true, checkScript: "exit 0\n", checkRaw: "sh scripts/check.sh" });
  assert.equal(await runOnce(config, state), "2 merged");
  const second = calls().filter((call) => call.branch === B);
  assert.match(second[2].args[1], /conflicts with it\. Run git merge main/);
  assert.match(second[2].args[1], /The orchestrator runs sh scripts\/check\.sh after you/);
  assert.doesNotMatch(second[2].args[1], /have the check run on it and read the answer/i);
});

test("a clean merge that breaks the gates goes back to the builder with the gate output", async () => {
  const plan = {
    [A]: [{ write: { "bad": "" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true, until: FIRST_MERGED }, PASS, { remove: ["bad"], commit: true }, PASS],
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

test("a free place is filled at once: a third ticket starts beside the second while it still builds", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true, until: THIRD_STARTED }, PASS],
    [C]: [{ write: { "three.txt": "3" }, commit: true }, PASS],
  };
  const tickets = { "T-1": "# One\n", "T-2": "# Two\n", "T-3": "# Three\n" };
  const { repo, config, state } = setup(plan, tickets, { parallel: 2 });
  assert.equal(await runOnce(config, state), "3 review");
  const lines = logLines(state);
  const startedThree = lines.findIndex((line) => line.includes("T-3 Three: started"));
  const verdictTwo = lines.findIndex((line) => line.includes("T-2 Two: attempt 1 · verdict"));
  assert.ok(startedThree !== -1 && verdictTwo !== -1, "both lines must be present");
  assert.ok(startedThree < verdictTwo, "T-3 must start before T-2's slow build even finishes");
  assertHome(repo, state);
});

test("the inbox is drained at least once a minute while a build runs, even before any place frees", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true, until: logged("Idea: started") }, PASS],
    "agent/APP-2": [{ write: { "idea.txt": "i" }, commit: true }, PASS],
  };
  const { repo, config, state } = setup(plan, { "T-1": "# One\n" }, { parallel: 2, poolPollMs: 50 });
  mkdirSync(join(state.dir, "inbox"), { recursive: true });
  const round = runOnce(config, state);
  await waitFor(() => existsSync(join(dirname(state.dir), "plan.json.calls")), "the first build");
  writeFileSync(join(state.dir, "inbox/1700000000000-idea.md"), "# Idea\n");
  assert.equal(await round, "2 review");
  const lines = logLines(state);
  const startedIdea = lines.findIndex((line) => line.includes("started") && line.includes("Idea"));
  const verdictOne = lines.findIndex((line) => line.includes("T-1 One: attempt 1 · verdict"));
  assert.ok(startedIdea !== -1 && verdictOne !== -1, "both lines must be present");
  assert.ok(startedIdea < verdictOne, "the idea must start while T-1 is still building, from the periodic drain alone");
  assertHome(repo, state);
});

test("a ticket that passes merges into the base while its slower sibling is still building", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true, until: FIRST_MERGED }, PASS],
  };
  const { repo, config, state } = setup(plan, undefined, { autoMerge: true, parallel: 2 });
  assert.equal(await runOnce(config, state), "2 merged");
  const lines = logLines(state);
  const mergedOne = lines.findIndex((line) => line.includes("T-1: merged"));
  const verdictTwo = lines.findIndex((line) => line.includes("T-2 Two: attempt 1 · verdict"));
  assert.ok(mergedOne !== -1 && verdictTwo !== -1, "both lines must be present");
  assert.ok(mergedOne < verdictTwo, "T-1 must land before T-2's slow build even finishes");
  assertHome(repo, state);
});

test("the daily cap stops new admissions mid-fleet even though parallel allows more, and the third ticket waits", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true }, PASS],
    [C]: [{ write: { "three.txt": "3" }, commit: true }, PASS],
  };
  const tickets = { "T-1": "# One\n", "T-2": "# Two\n", "T-3": "# Three\n" };
  const { config, state } = setup(plan, tickets, { parallel: 3, dailyCap: 2 });
  assert.equal(await runOnce(config, state), "2 review");
  assert.equal(state.tickets["T-3"], undefined);
  assert.equal(state.startedToday(), 2);
});

test("a pause for the account's limit starts nothing new for the rest of this run, even though a place is free", async () => {
  const plan = {
    [A]: [LIMIT],
    [B]: [{ write: { "two.txt": "2" }, commit: true }, PASS],
    [C]: [{ write: { "three.txt": "3" }, commit: true }, PASS],
  };
  const tickets = { "T-1": "# One\n", "T-2": "# Two\n", "T-3": "# Three\n" };
  const { config, state, calls } = setup(plan, tickets, { parallel: 2 });
  assert.equal(await runOnce(config, state), "1 review, 1 paused");
  assert.equal(state.tickets["T-3"], undefined);
  assert.ok(!calls().some((call) => call.branch === C), "the third ticket must not have started");
});

test("when the disk runs short after the first ticket, nothing more starts, one alert is written and the first one finishes", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true }, PASS],
  };
  const { config, state } = setup(plan, undefined, { minFreeGb: 10 });
  const freeGb = () => (state.tickets["T-1"] === undefined && state.startedToday() === 0 ? 50 : 4);
  assert.equal(await runOnce({ ...config, freeGb }, state), "review");
  assert.equal(state.tickets["T-1"].status, "review");
  assert.equal(state.tickets["T-2"], undefined);
  assert.equal(state.startedToday(), 1);
  assert.equal(logLines(state).filter((line) => line.includes("Only 4 GB is free")).length, 1);
});

test("every builder that started is landed and its checkout cleaned up, even when they finish in the opposite order they started", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true, waitMs: 300 }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true, waitMs: 100 }, PASS],
    [C]: [{ write: { "three.txt": "3" }, commit: true }, PASS],
  };
  const tickets = { "T-1": "# One\n", "T-2": "# Two\n", "T-3": "# Three\n" };
  const { repo, config, state } = setup(plan, tickets, { parallel: 3 });
  assert.equal(await runOnce(config, state), "3 review");
  for (const id of ["T-1", "T-2", "T-3"]) assert.equal(state.tickets[id].status, "review");
  assertHome(repo, state);
  assert.deepEqual(readdirSync(join(state.dir, "attempt-homes")).filter((name) => ["T-1", "T-2", "T-3"].includes(name)), []);
});

test("a ticket that starts in the middle of a run gets a port range no building ticket holds", async () => {
  const plan = {
    [A]: [{ write: { "one.txt": "1" }, commit: true }, PASS],
    [B]: [{ write: { "two.txt": "2" }, commit: true, until: THIRD_STARTED }, PASS],
    [C]: [{ write: { "three.txt": "3" }, commit: true }, PASS],
  };
  const tickets = { "T-1": "# One\n", "T-2": "# Two\n", "T-3": "# Three\n" };
  const { repo, config, state, calls } = setup(plan, tickets, { parallel: 2, portBase: 4510, portBlock: 10 });
  assert.equal(await runOnce(config, state), "3 review");
  const builders = calls().filter((call) => call.args[1]?.includes("Implement the ticket"));
  const portOf = (branch) => builders.find((call) => call.branch === branch)?.port;
  assert.equal(portOf(A), "4510");
  assert.equal(portOf(B), "4520");
  assert.equal(portOf(C), "4510");
  assertHome(repo, state);
});

const commits = (write, extra = {}) => ({ write, commit: true, ...extra });
const SENT_BACK = logged("sent back to the builder");
const HELD_BACK = { file: "release" };
const firstOfShared = [commits({ "shared.txt": "from one\n" }), PASS];
const clashing = (rework) => [commits({ "shared.txt": "from two\n" }, { until: FIRST_MERGED }), PASS, ...rework];
const resolves = (extra = {}) => [commits({ "shared.txt": "from one\nfrom two\n" }, { merge: "main", ...extra }), PASS];
const third = [commits({ "three.txt": "3" }, { until: SENT_BACK }), PASS];
const lineAt = (state, text, from = 0) => (existsSync(join(state.dir, "orchestrator.log")) ? logLines(state) : []).findIndex((line, at) => at >= from && line.includes(text));

async function whileRunning(repo, config, state, body) {
  const run = runOnce(config, state);
  try {
    await body();
  } finally {
    release(repo);
  }
  return run;
}

async function thirdMergesDuringRework(repo, config, state) {
  const outcome = await whileRunning(repo, config, state, async () => {
    await waitFor(() => lineAt(state, "T-3: merged") !== -1, "T-3 merging");
    assert.equal(lineAt(state, "T-2: merged"), -1);
  });
  assert.equal(outcome, "3 merged");
  assertHome(repo, state);
  assert.notEqual(lineAt(state, "T-2 Two: brought up to date with main", lineAt(state, "T-3: merged")), -1);
  assert.ok(existsSync(join(repo, "three.txt")));
}

test("ticket steps 1 and 3: while a clashing ticket is worked on again another finished one merges, and the clashing one is brought up to date again", async () => {
  const plan = { [A]: firstOfShared, [B]: clashing(resolves({ until: HELD_BACK })), [C]: third };
  const { repo, config, state } = setup(plan, THREE, { autoMerge: true, parallel: 3 });
  await thirdMergesDuringRework(repo, config, state);
  assert.equal(readFileSync(join(repo, "shared.txt"), "utf8"), "from one\nfrom two\n");
});

test("ticket step 2: the same holds when the merged result no longer passes the gates", async () => {
  const plan = {
    [A]: [commits({ bad: "" }), PASS],
    [B]: [commits({ "two.txt": "2" }, { until: FIRST_MERGED }), PASS, { remove: ["bad"], commit: true, until: HELD_BACK }, PASS],
    [C]: third,
  };
  const { repo, config, state } = setup(plan, THREE, { autoMerge: true, parallel: 3 });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad || test ! -e two.txt\n");
  git(repo, "commit", "-qam", "gates: the two files cannot coexist");
  await thirdMergesDuringRework(repo, config, state);
  assert.ok(!existsSync(join(repo, "bad")));
});

test("ticket step 4: a ticket that keeps clashing uses up its attempts and is blocked with the reason", async () => {
  const plan = { [A]: firstOfShared, [B]: clashing([commits({ "x.txt": "x" }), PASS, commits({ "y.txt": "y" }), PASS]) };
  const { repo, config, state, calls } = setup(plan, undefined, { autoMerge: true, maxAttempts: 2 });
  assert.equal(await runOnce(config, state), "1 merged, 1 blocked");
  assertHome(repo, state);
  assert.equal(state.tickets["T-2"].attempts, 3);
  assert.match(state.tickets["T-2"].reason, /^Still failing after 3 attempts[\s\S]*conflicts with it/);
  assert.equal(calls().filter((call) => call.branch === B).length, 6);
});

test("ticket steps 5 and 9: during an extra round a failing ticket is blocked at once and its place goes to the next one, never more than the places", async () => {
  const plan = {
    [A]: firstOfShared,
    [B]: clashing(resolves({ until: HELD_BACK })),
    [C]: [{ result: "login expired", error: true, until: SENT_BACK }],
    "agent/T-4": [commits({ "four.txt": "4" }), PASS],
  };
  const { repo, config, state } = setup(plan, { ...THREE, "T-4": "# Four\n" }, { autoMerge: true, parallel: 2 });
  const outcome = await whileRunning(repo, config, state, async () => {
    await waitFor(() => lineAt(state, "T-4: merged") !== -1, "T-4 merging");
    assert.equal(state.tickets["T-3"].status, "blocked");
    assert.match(state.tickets["T-3"].reason, /login expired/);
    assert.equal(lineAt(state, "T-2: merged"), -1);
  });
  assert.equal(outcome, "3 merged, 1 blocked");
  assertHome(repo, state);
  const alongside = logLines(state).flatMap((line) => line.match(/alongside (\d+) other/)?.[1] ?? []);
  assert.deepEqual(alongside.filter((count) => Number(count) > 1), []);
});

test("ticket step 6: the account's limit in an extra round pauses that ticket only, and it continues from what it had", async () => {
  const limit = { result: "You've hit your session limit", error: true };
  const plan = {
    [A]: firstOfShared,
    [B]: clashing([limit, ...resolves()]),
    [C]: [commits({ "three.txt": "3" }, { until: logged("T-2 Two: paused") }), PASS],
  };
  const { repo, config, state } = setup(plan, THREE, { autoMerge: true, parallel: 3 });
  assert.equal(await runOnce(config, state), "2 merged, 1 paused");
  assert.ok(existsSync(join(repo, "three.txt")));
  assert.equal(state.tickets["T-2"].status, "resume");
  assert.match(state.tickets["T-2"].finding, /conflicts with it/);
  assert.equal(await runOnce(config, state), "merged");
  assertHome(repo, state);
  assert.equal(readFileSync(join(repo, "shared.txt"), "utf8"), "from one\nfrom two\n");
});

const HOLDING = "T-2 Two: brought up to date with main, checking again";

function slowTurn(extra = {}) {
  const plan = {
    [A]: [commits({ "one.txt": "1" }), PASS],
    [B]: [commits({ "two.txt": "2" }, { until: FIRST_MERGED }), PASS],
    ...extra,
  };
  const made = setup(plan, extra[C] === undefined ? undefined : THREE, { autoMerge: true, parallel: 3, gatesTimeoutMs: 60_000 });
  const gate = `if [ -e one.txt ] && [ -e two.txt ] && [ ! -e three.txt ]; then while [ ! -e '${dirname(made.repo)}/release' ]; do sleep 0.05; done; fi\n`;
  writeFileSync(join(made.repo, "scripts/gates.sh"), gate);
  git(made.repo, "commit", "-qam", "gates: the second ticket's turn takes a while");
  return made;
}

test("ticket step 8: a finished ticket that waits for its turn says for whom, in the log and in mission control, and says when it goes on", async () => {
  const { repo, config, state } = slowTurn({ [C]: [commits({ "three.txt": "3" }, { until: logged(HOLDING) }), PASS] });
  const why = "Waiting for its turn to merge, behind T-2";
  const outcome = await whileRunning(repo, config, state, async () => {
    await waitFor(() => lineAt(state, `T-3 Three: ${why}`) !== -1, "T-3 saying why it waits");
    assert.equal(heldTicket(repo, config, "T-3").held, why);
    assert.equal(heldTicket(repo, config, "T-2").held, undefined);
    assert.equal(lineAt(state, "T-3: merged"), -1);
  });
  assert.equal(outcome, "3 merged");
  assertHome(repo, state);
  assert.notEqual(lineAt(state, "T-3 Three: its turn to merge has come", lineAt(state, `T-3 Three: ${why}`)), -1);
  assert.equal(lineAt(state, "T-2 Two: Waiting for its turn"), -1);
});

test("ticket step 3: a main branch that moves while a ticket is checked is merged in and checked too", async () => {
  const { repo, config, state } = slowTurn();
  const outcome = await whileRunning(repo, config, state, async () => {
    await waitFor(() => lineAt(state, HOLDING) !== -1, "T-2 being checked");
    writeFileSync(join(repo, "owner.txt"), "moved\n");
    git(repo, "add", "owner.txt");
    git(repo, "commit", "-q", "-m", "main moves");
  });
  assert.equal(outcome, "2 merged");
  assert.equal(logLines(state).filter((line) => line.includes(HOLDING)).length, 2);
});

function checkOnMain(repo, script) {
  writeFileSync(join(repo, "scripts/check.sh"), script);
  writeFileSync(join(repo, ".gitignore"), ".verify-evidence/\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "a check that is slow on main");
}

test("ticket step 3: two tickets that finish together are never merged at the same time", async () => {
  const plan = { [A]: [commits({ "one.txt": "1" }, { meet: 2 }), PASS], [B]: [commits({ "two.txt": "2" }, { meet: 2 }), PASS] };
  const { repo, config, state } = setup(plan, undefined, { autoMerge: true });
  const checks = join(dirname(repo), "checks-on-main");
  checkOnMain(repo, `[ "$(git branch --show-current)" = main ] || exit 0\necho start >> '${checks}'\nsleep 1\necho end >> '${checks}'\n`);
  assert.equal(await runOnce(config, state), "2 merged");
  assert.equal(readFileSync(checks, "utf8"), "start\nend\nstart\nend\n");
});

const NOTES = { when: "^# Judge", result: passing("looked fine", "PASS+NOTES") };

function ownersTurn(blocksWhen, exit, secondBuildsUntil) {
  const plan = {
    [A]: [commits({ "one.txt": "1" }), NOTES],
    [B]: [commits({ "two.txt": "2" }, { until: secondBuildsUntil }), PASS],
  };
  const made = setup(plan, undefined, { autoMerge: true, poolPollMs: 50, gatesTimeoutMs: 60_000 });
  const root = dirname(made.repo);
  checkOnMain(made.repo, `[ "$(git branch --show-current)" = main ] && ${blocksWhen} || exit 0\ntouch '${root}/checking'\nwhile [ ! -e '${root}/release' ]; do sleep 0.05; done\nexit ${exit}\n`);
  return made;
}

async function decideDuringFailingCheck(action) {
  const { repo, config, state } = ownersTurn("[ -e two.txt ] && [ ! -e one.txt ]", 1, logged("T-1 One: ready to merge"));
  await whileRunning(repo, config, state, async () => {
    await waitFor(() => existsSync(join(dirname(repo), "checking")), "a check on main");
    request(state.dir, "T-1", action);
    await aWhile();
    assert.equal(lineAt(state, `T-1: ${action} done`), -1, "the decision must wait until the merge is checked");
  });
  assertHome(repo, state);
  assert.equal(state.tickets["T-2"].status, "blocked");
  return { repo, state };
}

test("ticket step 3: an owner's merge waits for the merge being checked, and survives when that one is undone", async () => {
  const { repo, state } = await decideDuringFailingCheck("merge");
  assert.equal(state.tickets["T-1"].status, "merged");
  assert.equal(git(repo, "show", "main:one.txt"), "1");
});

test("ticket step 3: an owner's rejection made during a merge check survives when that merge is undone", async () => {
  const { repo, state } = await decideDuringFailingCheck("reject");
  assert.equal(state.tickets["T-1"].status, "rejected");
  assert.match(git(repo, "show", "main:tickets/rejected/T-1.md"), /^# One/);
});

test("ticket steps 3 and 8: a finished ticket waits for an owner's merge and says so", async () => {
  const { repo, config, state } = ownersTurn("[ ! -e two.txt ]", 0, { file: "checking" });
  const outcome = await whileRunning(repo, config, state, async () => {
    await waitFor(() => state.tickets["T-1"]?.status === "review", "T-1 waiting for the owner");
    request(state.dir, "T-1", "merge");
    await waitFor(() => lineAt(state, "T-2 Two: Waiting for its turn to merge, behind T-1") !== -1, "T-2 saying why it waits");
    assert.equal(lineAt(state, "T-2: merged"), -1);
  });
  assert.equal(outcome, "1 merged, 1 review");
  assertHome(repo, state);
  assert.equal(state.tickets["T-1"].status, "merged");
  assert.ok(existsSync(join(repo, "one.txt")) && existsSync(join(repo, "two.txt")));
});

function filedDuringAMergeCheck(slowGitHub) {
  const made = ownersTurn("[ -e two.txt ] && [ ! -e one.txt ]", 1, slowGitHub ? { file: "asked" } : logged("T-1 One: ready to merge"));
  const root = dirname(made.repo);
  if (slowGitHub) {
    made.config.ghBin = join(root, "slow-gh");
    const script = [`#!/bin/sh`, `touch '${root}/asked'`, `while [ ! -e '${root}/answer' ]; do sleep 0.05; done`, `echo '[]'`, ""].join("\n");
    writeFileSync(made.config.ghBin, script, { mode: 0o755 });
    git(made.repo, "remote", "add", "origin", "https://github.com/someone/app.git");
  }
  made.config.dailyCap = 2;
  for (const id of ["T-3", "T-4"]) {
    writeFileSync(join(made.repo, `tickets/ready/${id}.md`), `# ${id}\n`);
    made.state.setTicket(id, { status: "blocked", branch: `agent/${id}` });
  }
  git(made.repo, "add", "tickets");
  git(made.repo, "commit", "-q", "-m", "two blocked tickets");
  return made;
}

function fileWork(state) {
  mkdirSync(join(state.dir, "inbox"), { recursive: true });
  writeFileSync(join(state.dir, "inbox/1700000000000-idea.md"), "# Filed meanwhile\n");
  request(state.dir, "T-3", "retry", "try it another way");
  request(state.dir, "T-4", "reject", "not wanted");
}

function assertKept(repo, state) {
  assertHome(repo, state);
  assert.equal(state.tickets["T-2"].status, "blocked");
  assert.match(git(repo, "log", "--format=%s", "main"), /Filed meanwhile \(from mission control\)/);
  assert.match(git(repo, "grep", "-h", "Filed meanwhile", "main", "--", "tickets/ready"), /# Filed meanwhile/);
  assert.deepEqual(readdirSync(join(state.dir, "inbox")), []);
  assert.match(git(repo, "show", "main:tickets/ready/T-3.md"), /try it another way/);
  assert.match(git(repo, "show", "main:tickets/rejected/T-4.md"), /not wanted/);
  assert.notEqual(lineAt(state, "Filed meanwhile: queued"), -1);
}

test("a ticket, a note and a rejection filed while a merge is being checked are still there after it is taken back", async () => {
  const { repo, config, state } = filedDuringAMergeCheck(false);
  await whileRunning(repo, config, state, async () => {
    await waitFor(() => existsSync(join(dirname(repo), "checking")), "a check on main");
    fileWork(state);
    await aWhile();
    assert.equal(lineAt(state, "Filed meanwhile: queued"), -1);
  });
  assertKept(repo, state);
});

test("the same holds when GitHub answers slowly while the ticket is being filed", async () => {
  const { repo, config, state } = filedDuringAMergeCheck(true);
  const root = dirname(repo);
  await whileRunning(repo, config, state, async () => {
    await waitFor(() => lineAt(state, "T-2 Two: attempt 1 · building") !== -1, "T-2 building");
    fileWork(state);
    await waitFor(() => lineAt(state, "T-2 Two: attempt 1 · verdict PASS") !== -1, "T-2 judged while GitHub is asked");
    await aWhile();
    writeFileSync(join(root, "answer"), "");
    await waitFor(() => existsSync(join(root, "checking")), "a check on main");
    await aWhile();
  });
  assertKept(repo, state);
});

const LATE = "agent/APP-2";
const NEXT = "agent/APP-3";
const go = (repo, name) => writeFileSync(join(dirname(repo), name), "");
const heldBuild = (name) => commits({ [`${name}.txt`]: name }, { until: { file: name } });
const starts = (state, id) => waitFor(() => state.working[id] !== undefined, `${id} starting while T-1 is still being built`, 10_000);
const buildsOf = (calls, branch) => calls().filter((call) => call.branch === branch && call.args[1]?.includes("Implement the ticket")).length;

function joining(late, extra = {}) {
  const plan = { [A]: built("one.txt"), [LATE]: late, [NEXT]: [heldBuild("next"), PASS] };
  return setup(plan, { "T-1": "# One\n" }, { autoMerge: true, poolPollMs: 50, ...extra });
}

async function fileLater(state, ...titles) {
  await waitFor(() => state.working["T-1"] !== undefined, "T-1 starting");
  mkdirSync(join(state.dir, "inbox"), { recursive: true });
  titles.forEach((title, at) => writeFileSync(join(state.dir, `inbox/170000000000${at}-idea.md`), `# ${title}\n`));
  await starts(state, "APP-2");
}

test("late places steps 1, 3 and 5: when a ticket that joined later merges, the next one starts while the older one is still being built", async () => {
  const { repo, config, state, calls } = joining([heldBuild("late"), PASS]);
  const outcome = await whileRunning(repo, config, state, async () => {
    await fileLater(state, "Two", "Three");
    await aWhile();
    assert.deepEqual(Object.keys(state.working).sort(), ["APP-2", "T-1"]);
    go(repo, "late");
    await starts(state, "APP-3");
    assert.deepEqual(Object.keys(state.working).sort(), ["APP-3", "T-1"]);
    go(repo, "next");
    await waitFor(() => lineAt(state, "APP-3: merged") !== -1, "APP-3 merging", 10_000);
  });
  assert.equal(outcome, "3 merged");
  for (const branch of [A, LATE, NEXT]) assert.equal(buildsOf(calls, branch), 1);
  assertHome(repo, state);
});

const UNMERGED = {
  blocked: { late: [{ result: "broken", error: true, until: { file: "late" } }], outcome: "2 merged, 1 blocked" },
  "left for the owner's review": { late: [heldBuild("late"), PASS], outcome: "3 review", extra: { autoMerge: false } },
};

for (const [name, { late, outcome, extra }] of Object.entries(UNMERGED)) {
  test(`late places steps 2 and 3: the next one also starts when the ticket that joined later is ${name}`, async () => {
    const { repo, config, state, calls } = joining(late, extra);
    const result = await whileRunning(repo, config, state, async () => {
      await fileLater(state, "Two", "Three");
      go(repo, "late");
      await starts(state, "APP-3");
      assert.notEqual(state.working["T-1"], undefined);
      go(repo, "next");
      await waitFor(() => state.working["APP-3"] === undefined, "APP-3 ending", 10_000);
    });
    assert.equal(result, outcome);
    for (const branch of [A, LATE, NEXT]) assert.equal(buildsOf(calls, branch), 1);
  });
}

test("late places step 2: after a ticket that joined later pauses for the account's limit, nothing new starts", async () => {
  const { repo, config, state, calls } = joining([{ ...LIMIT, until: { file: "late" } }], { pauseMs: 3_600_000 });
  const outcome = await whileRunning(repo, config, state, async () => {
    await fileLater(state, "Two", "Three");
    go(repo, "late");
    await waitFor(() => state.tickets["APP-2"]?.status === "resume", "APP-2 pausing", 10_000);
    await aWhile();
    assert.equal(state.working["APP-3"], undefined);
  });
  assert.equal(outcome, "1 merged, 1 paused");
  assert.equal(buildsOf(calls, NEXT), 0);
});

test("late places step 4: a ticket that joined later and passed merges while the older one is still being built", async () => {
  const { repo, config, state } = joining([heldBuild("late"), PASS]);
  const outcome = await whileRunning(repo, config, state, async () => {
    await fileLater(state, "Two");
    go(repo, "late");
    await waitFor(() => lineAt(state, "APP-2: merged") !== -1, "APP-2 merging while T-1 is still being built", 10_000);
    assert.equal(lineAt(state, "T-1: merged"), -1);
  });
  assert.equal(outcome, "2 merged");
  assertHome(repo, state);
});
