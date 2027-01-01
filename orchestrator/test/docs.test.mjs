import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { readTicketLog } from "../lib/ticketlog.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const template = join(here, "../../template");
const NOTE = "docs/work/001-thing/4-test/documentation.md";
const PASS = { result: "looked fine\n\nVERDICT: PASS" };
const BUILT = { write: { "src/extra.ts": "export const extra = 1;\n" }, commit: true };
const LINE = "\n### Changed\n\n- The greeting is louder. 001-thing\n";
const changelog = () => readFileSync(join(template, "CHANGELOG.md"), "utf8");
const WRITTEN = { write: { "CHANGELOG.md": changelog() + LINE, [NOTE]: "# Documentation\n" }, commit: true, noNotes: true, session: "writer-1" };
const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan) {
  const root = tempDir("orchestrator-docs-");
  const repo = join(root, "app");
  cpSync(template, repo, { recursive: true, filter: (path) => !path.includes("node_modules") });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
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
    home: join(root, "state"),
    base: "main",
    gates: "true",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    docsModel: "haiku",
    dailyCap: 3,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    docsMaxUsd: 2,
    maxAttempts: 2,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    docsTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
  };
  const state = openState(join(root, "state"));
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const runs = () => readFileSync(join(state.dir, "runs.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const said = () => readFileSync(join(state.dir, "orchestrator.log"), "utf8");
  return { repo, config, state, calls, runs, said };
}

const promptOf = (call) => call[call.indexOf("-p") + 1];
const modelOf = (call) => call[call.indexOf("--model") + 1];

test("a repository with the standard gets a documentation writer between the checks and the verifier", async () => {
  const { repo, config, state, calls, runs } = setup([BUILT, WRITTEN, PASS]);
  assert.equal(await runOnce(config, state), "review");
  const [builder, writer, verifier] = calls();
  assert.match(promptOf(builder), /Implement the ticket/);
  assert.match(promptOf(writer), /^You are the documentation writer for this repository/);
  assert.match(promptOf(writer), /You keep this repository's documentation true and in one shape/);
  assert.match(promptOf(writer), /docs\/architecture\.md \(describes src\/\)/);
  assert.equal(modelOf(writer), "haiku");
  assert.equal(writer.includes("Bash(git commit *)"), true);
  assert.match(promptOf(verifier), /independent verifier[\s\S]*CHECK <key>[\s\S]*docs \(README\.md, CHANGELOG\.md/);
  assert.deepEqual(runs().map((run) => [run.role, run.attempt, run.ok]), [["builder", 1, true], ["docs-writer", 1, true], ["verifier", 1, true]]);
  const files = git(repo, "ls-tree", "-r", "--name-only", "agent/001-thing");
  for (const file of [NOTE, "docs/work/001-thing/4-test/docs.txt", "docs/work/001-thing/4-test/verdict.md"]) assert.ok(files.includes(file), file);
  assert.match(git(repo, "show", "agent/001-thing:docs/work/001-thing/4-test/docs.txt"), /^\$ node scripts\/check-docs\.mjs\ndocs: ok[\s\S]*exit 0/);
  assert.match(git(repo, "show", "agent/001-thing:CHANGELOG.md"), /The greeting is louder/);
});

test("a writer that touches code loses its work and is asked again", async () => {
  const strayed = { write: { "src/extra.ts": "export const extra = 2;\n", [NOTE]: "# Documentation\n" }, commit: true, noNotes: true, session: "writer-1" };
  const { repo, config, state, calls } = setup([BUILT, strayed, WRITTEN, PASS]);
  assert.equal(await runOnce(config, state), "review");
  const again = calls()[2];
  assert.match(promptOf(again), /may not touch, so all of your work was discarded: src\/extra\.ts/);
  assert.equal(again[again.indexOf("--resume") + 1], "writer-1");
  assert.equal(git(repo, "show", "agent/001-thing:src/extra.ts"), "export const extra = 1;");
  const [said] = readTicketLog(state.dir, "001-thing").filter((line) => line.type === "no");
  assert.equal(said.who, "documentation check");
  assert.match(said.reason, /src\/extra\.ts/);
});

test("documentation that still fails its check after two tries goes back to the builder", async () => {
  const broken = { write: { "CHANGELOG.md": `${changelog()}\nWe will simply ship.\n`, [NOTE]: "# Documentation\n" }, commit: true, noNotes: true };
  const { config, state, calls, said } = setup([BUILT, broken, { result: "nothing to fix" }, { result: "fixed", commit: false }, WRITTEN, PASS]);
  assert.equal(await runOnce(config, state), "review");
  const all = calls();
  assert.equal(all.length, 6);
  assert.match(promptOf(all[2]), /rejected it[\s\S]*"we" is on the list of words not to use/);
  assert.match(promptOf(all[3]), /The documentation still fails its check after the documentation writer tried 2 times/);
  assert.match(said(), /attempt 1 · documenting[\s\S]*attempt 1 · documentation failed, sent back to the builder[\s\S]*attempt 2 · documentation passed/);
  assert.equal(readTicketLog(state.dir, "001-thing").filter((line) => line.type === "no").length, 2);
});

test("a writer with no note is asked for it", async () => {
  const silent = { result: "nothing needed" };
  const { config, state, calls } = setup([BUILT, silent, WRITTEN, PASS]);
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[2]), /Your note is missing; write and commit it: docs\/work\/001-thing\/4-test\/documentation\.md/);
});

test("a writer stopped by the usage limit pauses the ticket", async () => {
  const { config, state } = setup([BUILT, LIMIT]);
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(state.tickets["001-thing"].status, "resume");
  assert.match(state.tickets["001-thing"].finding, /documentation writer stopped at the account's limit/);
});

test("a builder may not change the documentation check or its standard", async () => {
  const cheat = { write: { "scripts/docs-standard.json": "{}\n" }, commit: true };
  const { config, state } = setup([cheat]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.match(state.tickets["001-thing"].reason, /protected files: scripts\/docs-standard\.json/);
});

test("a project can replace the writer's personality with its own file", async () => {
  const { repo, config, state, calls } = setup([BUILT, WRITTEN, PASS]);
  mkdirSync(join(repo, "tickets/roles"), { recursive: true });
  writeFileSync(join(repo, "tickets/roles/docs-writer.md"), "---\nname: House writer\nmodel: opus\n---\nWrite like a pilot's checklist.\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "own writer");
  assert.equal(await runOnce(config, state), "review");
  const writer = calls()[1];
  assert.match(promptOf(writer), /Write like a pilot's checklist\./);
  assert.equal(modelOf(writer), "opus");
});
