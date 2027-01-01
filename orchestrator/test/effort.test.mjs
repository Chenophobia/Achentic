import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sendBack } from "../lib/decisions.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { repoRoot, scratch, shim } from "./scripts-harness.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const BRANCH = "agent/001-thing";
const NOTE = "docs/work/001-thing/4-test/documentation.md";
const TEMPLATE_LINE = readFileSync(join(repoRoot, "tickets/TEMPLATE.md"), "utf8").match(/^Effort:.*$/m)[0];
const CYCLE = [
  { when: "You decide how the ticket", result: "Two shapes.\n\nROUTE: ARENA sceptic, speed" },
  { when: "Your lens is Sceptic:", result: "Sceptic proposal" },
  { when: "Your lens is Speed:", result: "Speed proposal" },
  { when: "You are the judge", result: "Build it.\n\nWINNER: Sceptic" },
  { when: "Implement the ticket", write: { "feature.txt": "x" }, commit: true },
  { when: "You are the documentation writer", write: { [NOTE]: "# Documentation\n" }, commit: true, noNotes: true },
  { when: "independent verifier", result: passing("looked fine") },
];
const ROLES = [
  ["router", /You decide how the ticket/],
  ["arena", /Your lens is/],
  ["judge", /You are the judge/],
  ["builder", /Implement the ticket/],
  ["docs", /You are the documentation writer/],
  ["verifier", /independent verifier/],
];
const RECORDED = { researcher: "arena", "docs-writer": "docs", builder: "builder", verifier: "verifier" };

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function project(tickets, plan = { [BRANCH]: CYCLE }) {
  const root = tempDir("effort-");
  const repo = join(root, "app");
  const files = { "scripts/docs-standard.json": "{}\n", "scripts/check-docs.mjs": "", "package.json": "{}\n" };
  for (const [id, text] of Object.entries(tickets)) files[`tickets/ready/${id}.md`] = `# Thing\n\n${text}\n`;
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  const home = join(root, "home");
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith("ACHENTIC_") && !name.startsWith("ANTHROPIC_DEFAULT_"));
  const env = { ...Object.fromEntries(inherited), HOME: root, ACHENTIC_HOME: home, ACHENTIC_CLAUDE_BIN: join(here, "fake-claude.mjs"), ACHENTIC_GATES: "true", ACHENTIC_ARENA_CRITIQUE: "0", FAKE_PLAN: planFile };
  const cli = (action, extra = {}) => spawnSync(process.execPath, [join(repoRoot, "orchestrator/orchestrator.mjs"), action, "--repo", repo], { encoding: "utf8", env: { ...env, ...extra } });
  const lines = (file) => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  const calls = (kind = "calls") => lines(`${planFile}.${kind}`);
  const runs = () => lines(join(home, "app/runs.jsonl"));
  return { root, repo, planFile, cli, calls, runs, home };
}

const flag = (call, name) => call.args[call.args.indexOf(name) + 1];
const roleOf = (call) => ROLES.find(([, pattern]) => pattern.test(flag(call, "-p")))[0];
const settingsLevel = (call) => JSON.parse(flag(call, "--settings")).env.CLAUDE_CODE_EFFORT_LEVEL;

function cycle(ticket, extra) {
  const made = project({ "001-thing": `Arena: auto\n${ticket}` });
  const ran = made.cli("run", extra);
  assert.equal(ran.status, 0, ran.stderr);
  const calls = made.calls();
  assert.deepEqual([...new Set(calls.map(roleOf))].sort(), ROLES.map(([role]) => role).sort(), ran.stdout);
  for (const call of calls) assert.equal(settingsLevel(call), call.effort, `${roleOf(call)}: --settings and the environment differ`);
  return { ...made, levels: Object.fromEntries(calls.map((call) => [roleOf(call), call.effort])) };
}

test("every role is started at its own level from the repository, whatever the orchestrator itself was given, and each run is recorded with it", () => {
  const { levels, calls, runs } = cycle(TEMPLATE_LINE, { CLAUDE_CODE_EFFORT_LEVEL: "max" });
  assert.deepEqual(levels, { router: "low", arena: "medium", judge: "xhigh", builder: "medium", docs: "low", verifier: "medium" });
  for (const call of calls()) assert.equal(call.haiku, "claude-haiku-5-5");
  const recorded = runs();
  assert.equal(recorded.length, calls().length);
  for (const run of recorded) assert.equal(run.effort, levels[run.role === "judge" ? { routing: "router", decision: "judge" }[run.round] : RECORDED[run.role]], `${run.role} ${run.round}`);
});

test("a machine gives one role another level with its own setting, and an empty setting is none", () => {
  const set = { ACHENTIC_BUILDER_EFFORT: "low", ACHENTIC_VERIFIER_EFFORT: "high", ACHENTIC_DOCS_EFFORT: "low", ACHENTIC_ARENA_EFFORT: "high", ACHENTIC_JUDGE_EFFORT: "", ACHENTIC_ROUTER_EFFORT: "medium" };
  assert.deepEqual(cycle("", set).levels, { builder: "low", verifier: "high", docs: "low", arena: "high", judge: "xhigh", router: "medium" });
});

test("a ticket's Effort line reaches every role but the documentation writer and the reviewer, and wins over the machine", () => {
  const { levels } = cycle("effort: High.", { ACHENTIC_BUILDER_EFFORT: "low", ACHENTIC_JUDGE_EFFORT: "medium", ACHENTIC_DOCS_EFFORT: "low" });
  assert.deepEqual(levels, { router: "high", arena: "high", judge: "high", builder: "high", docs: "low", verifier: "medium" });
});

test("the wait checker works at the reviewer's level", () => {
  const made = project({ "001-thing": "Effort: xhigh", "002-other": "Depends on: 001-thing\nNeeds from 001-thing: the list." }, { waits: [] });
  made.cli("waits");
  made.cli("waits", { ACHENTIC_VERIFIER_EFFORT: "low" });
  const calls = made.calls("waits");
  assert.deepEqual(calls.map((call) => call.effort), ["medium", "low"]);
  for (const call of calls) assert.equal(settingsLevel(call), call.effort);
});

test("a setting that is no level ends a run at its start with a sentence that names it, and status still answers", () => {
  const made = project({ "001-thing": "", "002-other": "Depends on: 001-thing" });
  for (const action of ["run", "waits"]) {
    const ran = made.cli(action, { ACHENTIC_JUDGE_EFFORT: "max" });
    assert.equal(ran.status, 1);
    assert.equal(ran.stderr.trim(), 'ACHENTIC_JUDGE_EFFORT is "max", which is not a level. Use low, medium, high or xhigh, or take the setting out.');
  }
  assert.deepEqual([...made.calls(), ...made.calls("waits")], []);
  assert.ok(!existsSync(made.home));
  assert.equal(made.cli("status", { ACHENTIC_JUDGE_EFFORT: "max" }).status, 0);
});

function direct(made, parallel = 1) {
  process.env.FAKE_PLAN = made.planFile;
  const config = { repo: made.repo, base: "main", gates: "true", claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus", parallel, dailyCap: 3, maxAttempts: 1, buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, gatesTimeoutMs: 20_000 };
  const state = openState(join(made.root, "state"));
  return { config, state };
}

test("an Effort line with any other word blocks the ticket in plain words before an agent has started, and it can be sent back", async () => {
  for (const [line, word] of [["Effort: max", "max"], ["Effort:", ""], ["Effort: high please", "high please"]]) {
    for (const parallel of [1, 2]) {
      const made = project({ "001-thing": line });
      const { config, state } = direct(made, parallel);
      assert.equal(await runOnce(config, state), "blocked");
      assert.equal(state.tickets["001-thing"].reason, `Its Effort line says "${word}", which is not a level. Use low, medium, high or xhigh, or delete the line.`);
      assert.equal(state.startedToday(), 0);
      assert.deepEqual(made.calls(), []);
      assert.equal(git(made.repo, "branch", "--list", BRANCH), "");
      sendBack(config, state, "001-thing");
      assert.equal(state.tickets["001-thing"], undefined);
    }
  }
});

test("a paused ticket that gets a bad Effort line keeps its session, attempts and kept work", async () => {
  const made = project({ "001-thing": "Effort: max" });
  const { config, state } = direct(made);
  state.setTicket("001-thing", { status: "resume", branch: BRANCH, session: "s-9", attempts: 2, kept: "abc123" });
  assert.equal(await runOnce(config, state), "blocked");
  const { status, session, attempts, kept } = state.tickets["001-thing"];
  assert.deepEqual({ status, session, attempts, kept }, { status: "blocked", session: "s-9", attempts: 2, kept: "abc123" });
});

test("the machine's status prints every role's level with its source and names the setting that is not used any more", () => {
  const { home, bin, path } = scratch("status-effort");
  shim(bin, "docker", "exit 1\n");
  const status = () => execFileSync("/bin/sh", [join(repoRoot, "setup/status.sh")], { encoding: "utf8", env: { HOME: home, PATH: path, ACHENTIC_HOME: join(home, ".achentic"), ACHENTIC_CLAUDE_BIN: "true" } });
  writeFileSync(join(home, ".achentic/env"), "# CLAUDE_CODE_EFFORT_LEVEL=high\nACHENTIC_BUILDER_EFFORT=low\n");
  const plain = status();
  assert.doesNotMatch(plain, /is not used any more/);
  assert.match(plain, /^ {2}builder: low \(from this machine, ACHENTIC_BUILDER_EFFORT\)\n {2}reviewer: medium \(from the repository\)\n {2}documentation writer: low \(from the repository\)\n {2}researchers: medium \(from the repository\)\n {2}arena judge: xhigh \(from the repository\)\n {2}routing call: low \(from the repository\)$/m);
  writeFileSync(join(home, ".achentic/env"), "export CLAUDE_CODE_EFFORT_LEVEL=made-up-value\n");
  const old = status();
  assert.match(old, /^ {2}CLAUDE_CODE_EFFORT_LEVEL in .*\.achentic\/env is not used any more and can be taken out of that file$/m);
  assert.doesNotMatch(old, /made-up-value/);
});
