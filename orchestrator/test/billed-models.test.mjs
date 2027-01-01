import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { repoRoot, scratch, shim } from "./scripts-harness.mjs";
import { tempDir } from "./temp.mjs";
import { OLD_PAGES, oldShape } from "./old-project.mjs";
import { passing } from "./passing.mjs";
import { answer } from "./decided.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const template = join(repoRoot, "template");
const SHORT_NAMES = ["ANTHROPIC_DEFAULT_SONNET_MODEL", "ANTHROPIC_DEFAULT_OPUS_MODEL"];
const USAGE = { "claude-opus-5-6[1m]": { costUSD: 0.4 }, "claude-sonnet-5-6": { costUSD: 2.1 } };
const CHANGELOG = `${readFileSync(join(OLD_PAGES, "CHANGELOG.md"), "utf8")}\n### Changed\n\n- The greeting is louder. 001-thing\n`;
const WHOLE_CYCLE = [
  { when: "^# Architect", result: "RESULT: ARENA sceptic, speed: which shape?" },
  { when: "Your lens is Sceptic:", result: "Sceptic proposal", session: "s-1" },
  { when: "Your lens is Speed:", result: "Speed proposal", session: "s-2" },
  { when: "researchers of your arena", result: answer(undefined, "WINNER: Sceptic\nRESULT: DECIDED") },
  { result: "Built", write: { "src/extra.ts": "export const extra = 1;\n" }, commit: true },
  { result: passing("looked fine") },
  { write: { "CHANGELOG.md": CHANGELOG, "docs/work/001-thing/4-test/documentation.md": "# Documentation\n" }, commit: true, noNotes: true },
  { result: "PAGES: PASS" },
];
const CONTINUED = [{ result: "I will wait for my helper" }, { write: { "src/extra.ts": "export const extra = 1;\n" }, commit: true }, ...WHOLE_CYCLE.slice(5)];
const machine = {};

beforeEach(() => {
  for (const name of SHORT_NAMES) {
    machine[name] = process.env[name];
    delete process.env[name];
  }
});

afterEach(() => {
  for (const name of SHORT_NAMES) {
    if (machine[name] === undefined) delete process.env[name];
    else process.env[name] = machine[name];
  }
});

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function jsonLines(file) {
  return readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line));
}

async function cycle(steps, arena = true) {
  const root = tempDir("billed-");
  const repo = join(root, "app");
  cpSync(template, repo, { recursive: true, filter: (path) => !path.includes("node_modules") });
  oldShape(repo);
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "tickets/ready/001-thing.md"), arena ? "# Thing\n\nArena: sceptic, speed\n" : "# Thing\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  const index = `${readFileSync(join(repo, "docs/README.md"), "utf8")}\n- [Thing](adr/001-thing.md)\n`;
  const listed = (step) => (arena && step.write?.["CHANGELOG.md"] ? { ...step, write: { ...step.write, "docs/README.md": index } } : step);
  writeFileSync(planFile, JSON.stringify({ "agent/001-thing": steps.map((step) => ({ ...listed(step), modelUsage: USAGE })) }));
  process.env.FAKE_PLAN = planFile;
  const config = {
    repo,
    base: "main",
    gates: "true",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    arenaCritique: false,
    dailyCap: 3,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
  };
  const state = openState(join(root, "state"));
  assert.equal(await runOnce(config, state), "review");
  return { runs: jsonLines(join(state.dir, "runs.jsonl")), calls: jsonLines(`${planFile}.calls`), folders: readFileSync(`${planFile}.folders`, "utf8").trim().split("\n") };
}

function assertBilled(runs) {
  for (const run of runs) {
    assert.deepEqual(run.models, ["claude-sonnet-5-6", "claude-opus-5-6[1m]"], run.role);
    assert.equal(run.model, ["verifier", "researcher", "architect"].includes(run.role) ? "opus" : "sonnet", run.role);
  }
}

test("the record of every role keeps the exact models of its run, largest cost first, beside the name asked for", async () => {
  const { runs, folders } = await cycle(WHOLE_CYCLE);
  assert.deepEqual(runs.map((run) => run.role).sort(), ["architect", "architect", "builder", "docs-writer", "researcher", "researcher", "verifier", "verifier"]);
  assertBilled(runs);
  assert.equal(new Set(folders).size, runs.length);
  assert.ok(folders.every((folder) => !existsSync(folder)), "every role's temporary folder is gone");
});

test("the record of a continued builder keeps the exact models of its run too", async () => {
  const { runs } = await cycle(CONTINUED, false);
  assert.deepEqual(runs.map((run) => run.role), ["builder", "builder-continued", "verifier", "docs-writer", "verifier"]);
  assertBilled(runs);
});

test("on a machine with no model setting every Claude program is started with the 5.6 models behind the short names", async () => {
  const calls = [...(await cycle(WHOLE_CYCLE)).calls, ...(await cycle(CONTINUED, false)).calls];
  assert.equal(calls.length, 13);
  for (const call of calls) assert.deepEqual([call.sonnet, call.opus], ["claude-sonnet-5-6", "claude-opus-5-6"]);
});

test("a machine that sets one short name keeps its own model for that one only", async () => {
  process.env.ANTHROPIC_DEFAULT_OPUS_MODEL = "claude-opus-9";
  const { calls } = await cycle(WHOLE_CYCLE);
  assert.equal(calls.length, 8);
  for (const call of calls) assert.deepEqual([call.sonnet, call.opus], ["claude-sonnet-5-6", "claude-opus-9"]);
});

test("an empty model setting on the machine is no setting, so the repository's model is used", async () => {
  process.env.ANTHROPIC_DEFAULT_SONNET_MODEL = "";
  const { calls } = await cycle(WHOLE_CYCLE);
  for (const call of calls) assert.deepEqual([call.sonnet, call.opus], ["claude-sonnet-5-6", "claude-opus-5-6"]);
});

function project(home, runs, outputs = {}) {
  const repo = join(home, "work/app");
  const dir = join(home, ".achentic/app");
  mkdirSync(repo, { recursive: true });
  mkdirSync(join(dir, "logs"), { recursive: true });
  git(repo, "init", "-q", "-b", "main");
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "orchestrator.log"), "");
  writeFileSync(join(dir, "runs.jsonl"), runs.map((run) => `${JSON.stringify({ at: "2026-12-23T10:00:00.000Z", ...run })}\n`).join(""));
  for (const [name, body] of Object.entries(outputs)) writeFileSync(join(dir, "logs", name), JSON.stringify(body));
  return { repo, dir };
}

function projectStatus(home, repo) {
  return execFileSync(process.execPath, [join(repoRoot, "orchestrator/orchestrator.mjs"), "status", "--repo", repo], { encoding: "utf8", env: { ...process.env, ACHENTIC_HOME: join(home, ".achentic") } });
}

test("status names the builder's own model when its helper cost more than it did", () => {
  const { home } = scratch("status-dear-helper");
  const { repo } = project(home, [{ ticket: "A-1", role: "builder", attempt: 1, model: "sonnet", models: ["claude-opus-5-6[1m]", "claude-sonnet-5-6"] }]);
  assert.match(projectStatus(home, repo), /^last builder run: Sonnet 5\.6, helpers on Opus 5\.6 \(A-1\)$/m);
});

test("status names the exact model of a project's last builder run and of its last reviewer run", () => {
  const { home } = scratch("status-models");
  const { repo, dir } = project(home, [
    { ticket: "A-1", role: "builder", attempt: 1, model: "sonnet", models: ["claude-sonnet-5"] },
    { ticket: "A-1", role: "verifier", attempt: 1, model: "opus" },
    { ticket: "A-2", role: "builder", attempt: 1, model: "sonnet", models: ["claude-sonnet-5"] },
    { ticket: "A-2", role: "builder-continued", attempt: 1, model: "sonnet", models: ["claude-sonnet-5-6", "claude-opus-5-6[1m]"] },
    { ticket: "A-2", role: "docs-writer", attempt: 1, model: "haiku" },
  ], { "A-1-verifier-1.json": { modelUsage: { "claude-opus-4-8": { costUSD: 1 } } } });
  const said = projectStatus(home, repo);
  assert.match(said, /^last builder run: Sonnet 5\.6, helpers on Opus 5\.6 \(A-2\)$/m);
  assert.match(said, /^last reviewer run: Opus 4\.8 \(A-1\)$/m);
  writeFileSync(join(dir, "runs.jsonl"), `${JSON.stringify({ ticket: "A-3", role: "builder", attempt: 1, model: "sonnet" })}\n{"ticket":"A-4","role":"buil`);
  const halfWritten = projectStatus(home, repo);
  assert.match(halfWritten, /^last builder run: sonnet \(A-3\)$/m);
  assert.doesNotMatch(halfWritten, /last reviewer run/);
});

function machineStatus(home, path, env = {}) {
  return execFileSync("/bin/sh", [join(repoRoot, "setup/status.sh")], { encoding: "utf8", env: { HOME: home, PATH: path, ACHENTIC_HOME: join(home, ".achentic"), ...env } });
}

test("the machine's status says once which Claude program the builds start and which models the short names mean", () => {
  const { home, bin, path } = scratch("status-machine");
  shim(bin, "docker", "exit 1\n");
  const claudeBin = shim(bin, "claude-of-the-builds", 'test "$1" = --version && echo "2.1.212 (Claude Code)"\n');
  project(home, [{ ticket: "A-1", role: "builder", attempt: 1, model: "sonnet", models: ["claude-sonnet-5-6"] }]);
  const plain = machineStatus(home, path, { ACHENTIC_CLAUDE_BIN: claudeBin });
  assert.equal(plain.match(/2\.1\.212 \(Claude Code\)/g).length, 1);
  assert.match(plain, /sonnet: claude-sonnet-5-6 \(from the repository\)/);
  assert.match(plain, /opus: claude-opus-5-6 \(from the repository\)/);
  assert.match(plain, /last builder run: Sonnet 5\.6 \(A-1\)/);
  const roomy = machineStatus(home, path, { ACHENTIC_MIN_FREE_GB: "0.000001" });
  assert.match(roomy, /^ {2}home folder: [\d.]+ GB free\n {2}temporary folder: [\d.]+ GB free$/m);
  const short = machineStatus(home, path, { ACHENTIC_HOME: join(home, "not-made-yet"), ACHENTIC_MIN_FREE_GB: "100000" });
  assert.equal(short.match(/ GB free {3}UNDER THE LIMIT of 100000 GB$/gm).length, 2);
  assert.match(machineStatus(home, path, { ACHENTIC_CLAUDE_BIN: join(home, "no-such-program") }), /Claude program: not found/);

  writeFileSync(join(home, ".achentic/env"), `ACHENTIC_CLAUDE_BIN="${claudeBin}"\nANTHROPIC_DEFAULT_OPUS_MODEL=claude-opus-9\nCLAUDE_CODE_OAUTH_TOKEN=made-up-token\nmade-up-token\n`);
  const own = machineStatus(home, path);
  assert.match(own, /2\.1\.212 \(Claude Code\)/);
  assert.match(own, /sonnet: claude-sonnet-5-6 \(from the repository\)/);
  assert.match(own, /opus: claude-opus-9 \(from this machine\)/);
  assert.doesNotMatch(own, /made-up-token/);
});
