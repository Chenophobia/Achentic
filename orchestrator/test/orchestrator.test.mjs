import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs, { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { dirname, join } from "node:path";
import { mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyDecisions, request, resume } from "../lib/decisions.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const FAIL = { result: "crashes on empty input\n\nVERDICT: FAIL" };
const GOOD = { write: { "feature.txt": "x" }, commit: true };

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan) {
  const root = tempDir("orchestrator-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, "tickets/ready/001-thing.md"), "# Thing\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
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
    maxAttempts: 3,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
  };
  const calls = () =>
    readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const folders = () => readFileSync(`${planFile}.folders`, "utf8").trim().split("\n");
  return { repo, config, state: openState(join(root, "state")), calls, folders };
}

function assertHome(repo) {
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.equal(git(repo, "status", "--porcelain"), "");
}

test("passing change ends in review with the verdict recorded on the branch", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  assertHome(repo);
  assert.equal(state.tickets["001-thing"].verdict, "PASS");
  const closed = git(repo, "ls-tree", "-r", "--name-only", "agent/001-thing");
  assert.doesNotMatch(closed, /docs\/work\/|tickets\/ready\/001-thing/);
  assert.match(git(repo, "show", "agent/001-thing:docs/ADR.md"), /^## 001-thing: Thing$/m);
  const files = git(repo, "ls-tree", "-r", "--name-only", "agent/001-thing~1");
  assert.match(files, /tickets\/ready\/001-thing\.md/);
  for (const file of ["1-plan/ticket.md", "2-design/design.md", "3-build/report.md", "4-test/gates.txt", "4-test/verdict.md"]) {
    assert.ok(files.includes(`docs/work/001-thing/${file}`), file);
  }
  assert.match(git(repo, "show", "agent/001-thing~1:docs/work/001-thing/4-test/gates.txt"), /^\$ sh scripts\/gates\.sh[\s\S]*exit 0/);
  assert.equal(await runOnce(config, state), "idle");
});

test("two open tickets merge one after the other and stay done without the state file", async () => {
  const other = { write: { "other.txt": "y" }, commit: true };
  const { repo, config, state } = setup([GOOD, PASS, other, PASS]);
  assert.equal(await runOnce(config, state), "review");
  writeFileSync(join(repo, "tickets/ready/002-other.md"), "# Other\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "second ticket");
  assert.equal(await runOnce(config, state), "review");
  request(state.dir, "001-thing", "merge");
  request(state.dir, "002-other", "merge");
  assert.equal(await applyDecisions(config, state), 2);
  assert.match(git(repo, "show", "main:docs/ADR.md"), /^## 002-other: Other[\s\S]*^## 001-thing: Thing/m);
  assert.doesNotMatch(git(repo, "ls-tree", "-r", "--name-only", "main"), /docs\/work\/|tickets\/ready\//);
  assertHome(repo);
  assert.ok(existsSync(join(repo, "feature.txt")) && existsSync(join(repo, "other.txt")));
  const fresh = openState(join(dirname(repo), "fresh-state"));
  assert.equal(await runOnce(config, fresh), "idle");
});

test("sandbox mode passes settings that confine commands and tells the agents", async () => {
  const { config, state, calls, folders } = setup([GOOD, PASS]);
  assert.equal(await runOnce({ ...config, sandbox: true, home: state.dir }, state), "review");
  for (const [n, call] of calls().entries()) {
    const settings = JSON.parse(call[call.indexOf("--settings") + 1]);
    assert.equal(settings.sandbox.enabled, true);
    assert.equal(settings.sandbox.allowUnsandboxedCommands, false);
    assert.ok(settings.sandbox.filesystem.allowWrite.includes(folders()[n]));
    assert.deepEqual(settings.sandbox.network.allowedDomains, ["registry.npmjs.org"]);
    assert.ok(settings.permissions.deny.includes("Read(~/.ssh/**)"));
    assert.ok(settings.permissions.deny.includes("Edit(~/.claude/**)"));
    assert.match(call[1], /operating-system sandbox/);
  }
  const plain = setup([GOOD, PASS]);
  await runOnce(plain.config, plain.state);
  assert.ok(plain.calls().every((call) => JSON.parse(call[call.indexOf("--settings") + 1]).sandbox === undefined));
});

test("every agent process keeps the orchestrator's own CLAUDE_CONFIG_DIR and gets its own mission-control port, host and throwaway ACHENTIC_HOME", async () => {
  const { config, state, calls } = setup({ "agent/001-thing": [GOOD, PASS] });
  const saved = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = "/orchestrators/own/claude";
  try {
    await runOnce(config, state);
  } finally {
    if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = saved;
  }
  const runs = calls();
  assert.ok(runs.length > 0);
  for (const call of runs) {
    assert.equal(call.claudeConfigDir, "/orchestrators/own/claude");
    assert.equal(call.mcHost, "127.0.0.1");
    assert.equal(call.mcPort, String(Number(call.port) + 1));
    assert.match(call.achenticHome, /attempt-homes/);
  }
});

const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };
const CRASH = { crash: true };
const ENDINGS = {
  "a pass": { plan: [GOOD, PASS], outcome: "review", runs: 2 },
  "a verdict of fail": { plan: [GOOD, FAIL], outcome: "blocked", runs: 2 },
  "a builder that is blocked": { plan: [{ result: "broken", error: true }], outcome: "blocked", runs: 1 },
  "a builder paused at the usage limit": { plan: [LIMIT], outcome: "paused", runs: 1 },
  "a reviewer paused at the usage limit": { plan: [GOOD, LIMIT], outcome: "paused", runs: 2 },
  "a crash of the builder": { plan: [CRASH], outcome: "blocked", runs: 1 },
  "a crash of the reviewer": { plan: [GOOD, CRASH], outcome: "blocked", runs: 3 },
};

for (const [name, { plan, outcome, runs }] of Object.entries(ENDINGS)) {
  test(`every Claude program has a temporary folder of its own, gone after ${name}`, async () => {
    const { config, state, folders } = setup(plan);
    const tryRoot = tempDir("tries-");
    assert.equal(await runOnce({ ...config, tryRoot, maxAttempts: 1 }, state), outcome);
    assert.equal(new Set(folders()).size, runs);
    assert.ok(folders().every((folder) => dirname(folder) === tryRoot));
    assert.deepEqual(readdirSync(tryRoot), []);
  });
}

function diskAlert(state) {
  return join(dirname(state.dir), "alerts/disk-space.txt");
}

test("a run that finds the disk nearly full leaves the ticket as it is and says so once, and the next run with room takes it", async () => {
  const { config, state } = setup([GOOD, PASS]);
  const said = [];
  const heard = { ...state, log: (line) => said.push(line) };
  assert.equal(await runOnce({ ...config, minFreeGb: 10, freeGb: () => 9.96 }, heard), "skipped");
  assert.deepEqual(state.tickets, {});
  assert.equal(state.startedToday(), 0);
  assert.equal(said.length, 1);
  assert.match(said[0], /Only 9\.9 GB is free on the disk of the home folder, under the limit of 10 GB/);
  assert.match(readFileSync(diskAlert(state), "utf8"), /^Only 9\.9 GB is free/);

  assert.equal(await runOnce({ ...config, minFreeGb: 10, freeGb: () => 10 }, state), "review");
  assert.equal(existsSync(diskAlert(state)), false);
});

test("the disk of the temporary folder counts too, and a sent-back ticket is left as it was", async () => {
  const { config, state } = setup([GOOD, FAIL]);
  assert.equal(await runOnce({ ...config, maxAttempts: 1 }, state), "blocked");
  resume(config, state, "001-thing", "look again");
  const before = structuredClone(state.tickets);
  const freeGb = (path) => (path === process.env.TMPDIR ? 3 : 500);
  assert.equal(await runOnce({ ...config, minFreeGb: 10, freeGb }, state), "skipped");
  assert.deepEqual(state.tickets, before);
  assert.match(readFileSync(diskAlert(state), "utf8"), /Only 3 GB is free on the disk of the temporary folder/);
});

test("a full disk with no ticket waiting is nobody's alert", async () => {
  const { config, state } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(await runOnce({ ...config, minFreeGb: 10, freeGb: () => 1 }, state), "idle");
  assert.equal(existsSync(diskAlert(state)), false);
});

test("ticket records that cannot be written keep the earlier ones whole, and the run fails by the real name", async () => {
  const { config, state } = setup([GOOD, PASS]);
  state.setTicket("000-earlier", { status: "merged" });
  const file = join(state.dir, "state.json");
  const before = readFileSync(file, "utf8");
  const write = fs.writeFileSync;
  mock.method(fs, "writeFileSync", (path, text, ...rest) => {
    if (!String(path).startsWith(file)) return write(path, text, ...rest);
    write(path, text.slice(0, text.length / 2));
    throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" });
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(runOnce(config, state), { code: "ENOSPC", message: /no space left on device/ });
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.equal(readFileSync(file, "utf8"), before);
  assert.deepEqual(readdirSync(state.dir).filter((name) => name.startsWith("state.json")), ["state.json"]);
});

test("each agent run carries its own spending cap, and going over it blocks the ticket", async () => {
  const { config, state, calls } = setup([GOOD, PASS]);
  await runOnce(config, state);
  const caps = calls().map((call) => call[call.indexOf("--max-budget-usd") + 1]);
  assert.deepEqual(caps, ["6", "4"]);
  assert.doesNotMatch(calls()[0][1], /The architect decided|larger model/);
  assert.match(calls()[0][1], /Subtract before you add[\s\S]*section headed Removed or simplified[\s\S]*what you removed or simplified/);
  assert.match(calls()[1][1], /what the ticket said to remove is gone\. Nothing is copied, unused or left over/);
  const over = setup([{ error: true, result: null, subtype: "error_max_budget_usd" }]);
  assert.equal(await runOnce(over.config, over.state), "blocked");
  assert.match(over.state.tickets["001-thing"].reason, /error_max_budget_usd/);
});

test("every step of a ticket is announced, in order", async () => {
  const fix = { remove: ["bad"], commit: true };
  const { config, state } = setup([{ write: { bad: "x" }, commit: true }, fix, PASS]);
  const said = [];
  await runOnce(config, { ...state, log: (line) => said.push(line.replace(/^001-thing Thing: /, "")) });
  assert.deepEqual(
    said.map((line) => line.split(": ")[0].replace(/ · /g, " | ")),
    [
      "started",
      "attempt 1 | building",
      "attempt 1 | branch checks passed",
      "attempt 1 | gates failed, sent back to the builder",
      "attempt 2 | building",
      "attempt 2 | branch checks passed",
      "attempt 2 | gates passed",
      "attempt 2 | security checks passed",
      "attempt 2 | verdict PASS",
      "ready to merge (PASS)",
    ],
  );
});

test("an idea left in the inbox becomes a numbered, committed ticket and is built", async () => {
  const { repo, config, state } = setup([GOOD, PASS, GOOD, PASS]);
  mkdirSync(join(state.dir, "inbox"), { recursive: true });
  writeFileSync(join(state.dir, "inbox/1700000000000-dark-mode.md"), "# Dark mode\n\n## Goal\nA dark page.\n");
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.tickets["001-thing"].status, "review");
  const text = readFileSync(join(repo, "tickets/ready/APP-2.md"), "utf8");
  assert.match(text, /^# Dark mode/);
  assert.match(text, /agent\/APP-2/);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.tickets["APP-2"].status, "review");
  assert.equal(readdirSync(join(state.dir, "inbox")).length, 0);
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("orchestrator.mjs status lists an idea left in the inbox under the id it will get, not as new", () => {
  const { repo } = setup([GOOD, PASS]);
  const home = join(dirname(repo), "home");
  mkdirSync(join(home, "app", "inbox"), { recursive: true });
  writeFileSync(join(home, "app", "inbox/1700000000000-dark-mode.md"), "# Dark mode\n\n## Goal\nA dark page.\n");
  const out = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], {
    env: { ...process.env, ACHENTIC_HOME: home, ACHENTIC_TIDY_DOCKER: "off" },
    encoding: "utf8",
  });
  assert.match(out, /^APP-2: idea — Dark mode$/m);
});

test("an inbox file with Add to: a waiting ticket joins it instead of becoming a new ticket, and the next idea still gets the number it would have without it", async () => {
  const { repo, config, state } = setup([GOOD, PASS, GOOD, PASS]);
  mkdirSync(join(state.dir, "inbox"), { recursive: true });
  writeFileSync(join(state.dir, "inbox/1700000000000-addition.md"), "# Follow-up\n\nAdd to: 001-thing\n\n## Notes\nSmall fix.\n");
  writeFileSync(join(state.dir, "inbox/1700000000001-idea.md"), "# Second idea\n");
  const said = [];
  assert.equal(await runOnce(config, { ...state, log: (line) => said.push(line) }), "review");
  assert.equal(readdirSync(join(state.dir, "inbox")).length, 0);
  const joined = readFileSync(join(repo, "tickets/ready/001-thing.md"), "utf8");
  assert.match(joined, /## Added \d{4}-\d{2}-\d{2}: Follow-up/);
  assert.match(joined, /### Notes\nSmall fix\./);
  assert.doesNotMatch(joined, /Add to:/);
  const idea = readFileSync(join(repo, "tickets/ready/APP-2.md"), "utf8");
  assert.match(idea, /^# Second idea/);
  assert.ok(said.some((line) => line.includes("added to 001-thing: Follow-up")));
  assert.ok(!existsSync(join(repo, "tickets/ready/APP-3.md")));
});

test("an inbox file with Add to: a ticket that has already started becomes its own ticket, keeping Follows: and saying why it could not join", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  state.setTicket("001-thing", { status: "blocked", branch: "agent/001-thing", reason: "stuck" });
  mkdirSync(join(state.dir, "inbox"), { recursive: true });
  writeFileSync(join(state.dir, "inbox/1700000000000-addition.md"), "# Follow-up\n\nAdd to: 001-thing\n");
  const said = [];
  assert.equal(await runOnce(config, { ...state, log: (line) => said.push(line) }), "review");
  const text = readFileSync(join(repo, "tickets/ready/APP-2.md"), "utf8");
  assert.match(text, /^Follows: 001-thing$/m);
  assert.doesNotMatch(text, /Add to:/);
  assert.ok(said.some((line) => line.includes("001-thing has started, so this follows it as its own ticket")));
});

test("orchestrator.mjs status shows an inbox file that will join a waiting ticket as an addition, taking no number of its own", () => {
  const { repo } = setup([GOOD, PASS]);
  const home = join(dirname(repo), "home");
  mkdirSync(join(home, "app", "inbox"), { recursive: true });
  writeFileSync(join(home, "app", "inbox/1700000000000-addition.md"), "# Follow-up\n\nAdd to: 001-thing\n");
  writeFileSync(join(home, "app", "inbox/1700000000001-idea.md"), "# Second idea\n");
  const out = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], {
    env: { ...process.env, ACHENTIC_HOME: home, ACHENTIC_TIDY_DOCKER: "off" },
    encoding: "utf8",
  });
  assert.match(out, /^001-thing: addition: Follow-up$/m);
  assert.match(out, /^APP-2: idea — Second idea$/m);
});

test("a builder that skips its design or build note is sent back for them", async () => {
  const bare = { write: { "feature.txt": "x" }, commit: true, noNotes: true };
  const { config, state, calls } = setup([bare, { commit: true }, PASS]);
  assert.equal(await runOnce(config, state), "review");
  assert.match(calls()[1][1], /notes are missing[\s\S]*docs\/work\/001-thing\/2-design\/design\.md, docs\/work\/001-thing\/3-build\/report\.md/);
  assert.match(calls()[0][1], /Design before you build/);
});

test("gate failure goes back to the same builder session with the output", async () => {
  const fix = { remove: ["bad"], commit: true };
  const { config, state, calls } = setup([{ write: { bad: "x" }, commit: true }, fix, { result: passing("ok", "PASS+NOTES") }]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.tickets["001-thing"].attempts, 2);
  assert.equal(state.tickets["001-thing"].verdict, "PASS+NOTES");
  const second = calls()[1];
  assert.equal(second[second.indexOf("--resume") + 1], "session-1");
  assert.match(second[1], /Gates \(sh scripts\/gates\.sh\) exited 1/);
});

test("verifier FAIL is fed back, then blocks after three attempts", async () => {
  const again = { write: { "feature.txt": "y" }, commit: true };
  const more = { write: { "feature.txt": "z" }, commit: true };
  const { repo, config, state, calls } = setup([GOOD, FAIL, again, FAIL, more, FAIL]);
  assert.equal(await runOnce(config, state), "blocked");
  assertHome(repo);
  assert.equal(calls().length, 6);
  assert.match(calls()[2][1], /crashes on empty input/);
  assert.match(state.tickets["001-thing"].reason, /after 3 attempts/);
  assert.equal(await runOnce(config, state), "idle");
});

test("touching a gate file blocks at once and never reaches the verifier", async () => {
  const cheat = { write: { "scripts/gates.sh": "true\n" }, commit: true };
  const { config, state, calls } = setup([cheat, PASS]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.equal(calls().length, 1);
  assert.match(state.tickets["001-thing"].reason, /protected files: scripts\/gates\.sh/);
});

test("editing package.json scripts blocks", async () => {
  const cheat = { write: { "package.json": '{"scripts":{"gates":"true"}}\n' }, commit: true };
  const { config, state } = setup([cheat, PASS]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.match(state.tickets["001-thing"].reason, /package\.json scripts/);
});

test("uncommitted work is sent back, and a verifier that edits is void", async () => {
  const meddle = { write: { "feature.txt": "tampered" }, result: passing("") };
  const { repo, config, state, calls } = setup([{ write: { "feature.txt": "x" } }, { commit: true }, meddle]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.match(calls()[1][1], /Your run ended without a commit/);
  assert.match(state.tickets["001-thing"].reason, /Verifier changed the repository/);
  assertHome(repo);
});

test("a builder that ends without a commit is continued once, in the same try", async () => {
  const { config, state, calls } = setup([{}, GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.tickets["001-thing"].attempts, 1);
  assert.equal(calls().length, 3);
  assert.match(calls()[1][1], /Your run ended without a commit/);
});

test("a builder that changed files but committed nothing is continued the same way", async () => {
  const { config, state } = setup([{ write: { "feature.txt": "x" } }, GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.tickets["001-thing"].attempts, 1);
});

test("a builder that never commits, even after being continued, is sent back and then blocked as today", async () => {
  const neverCommits = {};
  const { config, state, calls } = setup(Array(6).fill(neverCommits));
  assert.equal(await runOnce(config, state), "blocked");
  assert.equal(state.tickets["001-thing"].attempts, 3);
  assert.equal(calls().length, 6);
  assert.match(state.tickets["001-thing"].reason, /Your run ended without a commit/);
  assert.doesNotMatch(state.tickets["001-thing"].reason, /^Commit the work\.?$/m);
});

test("builder error, missing verdict line, daily cap and lock", async () => {
  const broken = setup([{ error: true, result: "OAuth session expired" }]);
  assert.equal(await runOnce(broken.config, broken.state), "blocked");
  assert.match(broken.state.tickets["001-thing"].reason, /OAuth session expired/);

  const silent = setup([GOOD, { result: "looks good to me" }]);
  assert.equal(await runOnce(silent.config, silent.state), "blocked");
  assert.match(silent.state.tickets["001-thing"].reason, /no VERDICT line/);

  const capped = setup([GOOD, PASS]);
  assert.equal(await runOnce({ ...capped.config, dailyCap: 0 }, capped.state), "skipped");

  const held = setup([GOOD, PASS]);
  mkdirSync(join(held.state.dir, "lock"));
  writeFileSync(join(held.state.dir, "lock/pid"), String(process.pid));
  assert.equal(await runOnce(held.config, held.state), "locked");
  writeFileSync(join(held.state.dir, "lock/pid"), "999999");
  assert.equal(await runOnce(held.config, held.state), "review");
});

test("the orchestrator refuses to work on the checkout it runs from", () => {
  const home = join(tempDir("orchestrator-"), "home");
  const script = join(here, "../orchestrator.mjs");
  for (const action of ["run", "status", "decide"]) {
    assert.throws(
      () => execFileSync(process.execPath, [script, action, "--repo", join(here, "../..")], { env: { ...process.env, ACHENTIC_HOME: home }, encoding: "utf8", stdio: "pipe" }),
      /checkout this orchestrator runs from/,
    );
  }
  assert.equal(existsSync(home), false);
});
