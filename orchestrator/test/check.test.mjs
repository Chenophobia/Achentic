import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkLine } from "../lib/check.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const ID = "001-thing";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function tmpRepo() {
  const root = tempDir("check-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tools/verify"), { recursive: true });
  return { root, repo };
}

function setup(plan, { checkScript, ...extra } = {}) {
  const { root, repo } = tmpRepo();
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, ".gitignore"), ".verify-evidence/\n");
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, `tickets/ready/${ID}.md`), "# Thing\n");
  if (checkScript !== undefined) writeFileSync(join(repo, "scripts/check.sh"), checkScript);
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
    ...extra,
  };
  const calls = () =>
    readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  return { repo, config, state: openState(join(root, "state")), calls };
}

test("checkLine finds the command in the fixed order, and a setting overrides any file", () => {
  const bare = tmpRepo().repo;
  assert.equal(checkLine({ repo: bare }), undefined);

  const withScript = tmpRepo().repo;
  writeFileSync(join(withScript, "scripts/check.sh"), "exit 0\n");
  assert.equal(checkLine({ repo: withScript }), "sh scripts/check.sh");

  const both = tmpRepo().repo;
  writeFileSync(join(both, "scripts/check.sh"), "exit 0\n");
  writeFileSync(join(both, "tools/verify/drive.mjs"), "export {}\n");
  assert.equal(checkLine({ repo: both }), "sh scripts/check.sh");

  const onlyDrive = tmpRepo().repo;
  writeFileSync(join(onlyDrive, "tools/verify/drive.mjs"), "export {}\n");
  assert.equal(checkLine({ repo: onlyDrive }), "node tools/verify/drive.mjs all");

  assert.equal(checkLine({ repo: withScript, checkRaw: "off" }), undefined);
  assert.equal(checkLine({ repo: withScript, checkRaw: "npm run check" }), "npm run check");
});

test("a declared check that passes is run, logged, kept with the ticket and written for the builder", async () => {
  const { repo, config, state } = setup([GOOD, PASS], { checkScript: "echo all good\nexit 0\n" });
  const said = [];
  const status = await runOnce(config, { ...state, log: (line) => said.push(line.replace(/^001-thing Thing: /, "")) });
  assert.equal(status, "review");
  assert.ok(said.some((line) => line.includes("attempt 1 · check passed")), said.join("\n"));
  const evidence = readFileSync(join(repo, ".verify-evidence/orchestrator-check.txt"), "utf8");
  assert.match(evidence, /^\$ sh scripts\/check\.sh\n[\s\S]*all good[\s\S]*exit 0\n$/);
  const files = git(repo, "ls-tree", "-r", "--name-only", `agent/${ID}~1`);
  assert.ok(files.includes(`docs/work/${ID}/4-test/check.txt`), files);
  assert.match(git(repo, "show", `agent/${ID}~1:docs/work/${ID}/4-test/check.txt`), /^\$ sh scripts\/check\.sh[\s\S]*exit 0/);
});

test("a failing check sends the builder back with the check's name and output, then passes once fixed", async () => {
  const fix = { write: { "scripts/check.sh": "exit 0\n" }, commit: true };
  const { config, state, calls } = setup([GOOD, fix, PASS], { checkScript: "echo nope\nexit 1\n" });
  assert.equal(await runOnce(config, state), "review");
  assert.match(calls()[1][1], /Check \(sh scripts\/check\.sh\) exited 1/);
  assert.match(calls()[1][1], /nope/);
  assert.equal(state.tickets[ID].attempts, 2);
});

test("a failing check's send-back says, before the finding, to run the check on the fix and read it before committing, and names the same check-on-request instructions as the first message", async () => {
  const fix = { write: { "scripts/check.sh": "exit 0\n" }, commit: true };
  const { config, state, calls } = setup([GOOD, fix, PASS], { checkScript: "echo nope\nexit 1\n" });
  assert.equal(await runOnce(config, state), "review");
  const first = calls()[0][1];
  const retry = calls()[1][1];
  assert.match(retry, /have the check run on it and read the answer.*a failing flow can be asked for by its name/i);
  assert.ok(retry.indexOf("have the check run on it") < retry.indexOf("Check (sh scripts/check.sh) exited 1"));
  const checkNote = /The orchestrator runs sh scripts\/check\.sh after you[\s\S]*check-result-\$N\.txt"/;
  assert.match(first, checkNote);
  assert.match(retry, checkNote);
});

test("a failing gates send-back carries the same check-on-request instructions, but not the check's own fix-it sentence", async () => {
  const bad = { write: { bad: "x" }, commit: true };
  const fix = { remove: ["bad"], commit: true };
  const { config, state, calls } = setup([bad, fix, PASS], { checkScript: "exit 0\n" });
  assert.equal(await runOnce(config, state), "review");
  const retry = calls()[1][1];
  assert.match(retry, /Gates \(sh scripts\/gates\.sh\) exited 1/);
  assert.match(retry, /The orchestrator runs sh scripts\/check\.sh after you/);
  assert.doesNotMatch(retry, /have the check run on it and read the answer/i);
});

test("a reviewer's FAIL send-back carries the same check-on-request instructions, but not the check's own fix-it sentence", async () => {
  const again = { write: { "feature.txt": "y" }, commit: true };
  const FAIL = { result: "crashes on empty input\n\nVERDICT: FAIL" };
  const { config, state, calls } = setup([GOOD, FAIL, again, PASS], { checkScript: "exit 0\n" });
  assert.equal(await runOnce(config, state), "review");
  const retry = calls()[2][1];
  assert.match(retry, /crashes on empty input/);
  assert.match(retry, /The orchestrator runs sh scripts\/check\.sh after you/);
  assert.doesNotMatch(retry, /have the check run on it and read the answer/i);
});

test("a builder continued after ending without a commit is told the same check-on-request instructions", async () => {
  const { config, state, calls } = setup([{}, GOOD, PASS], { checkScript: "exit 0\n" });
  assert.equal(await runOnce(config, state), "review");
  const continued = calls()[1][1];
  assert.match(continued, /Your run ended without a commit/);
  assert.match(continued, /The orchestrator runs sh scripts\/check\.sh after you/);
  assert.doesNotMatch(continued, /have the check run on it and read the answer/i);
});

test("when the project declares no check, a failing-gates send-back carries none of the check-on-request text", async () => {
  const bad = { write: { bad: "x" }, commit: true };
  const fix = { remove: ["bad"], commit: true };
  const { config, state, calls } = setup([bad, fix, PASS]);
  assert.equal(await runOnce(config, state), "review");
  const retry = calls()[1][1];
  assert.match(retry, /Gates \(sh scripts\/gates\.sh\) exited 1/);
  assert.doesNotMatch(retry, /check-request/);
  assert.doesNotMatch(retry, /have the check run on it and read the answer/i);
});

test("a check that runs out of time sends the builder back saying it timed out", async () => {
  const a = { write: { "a.txt": "1" }, commit: true };
  const b = { write: { "b.txt": "2" }, commit: true };
  const c = { write: { "c.txt": "3" }, commit: true };
  const { config, state, calls } = setup([a, b, c], { checkScript: "sleep 60\n", gatesTimeoutMs: 1500 });
  assert.equal(await runOnce(config, state), "blocked");
  assert.match(calls()[1][1], /Check \(sh scripts\/check\.sh\) timed out/);
  assert.match(state.tickets[ID].reason, /after 3 attempts[\s\S]*timed out/);
});

test("ACHENTIC_CHECK=off skips the check even when scripts/check.sh is present and would pass", async () => {
  const { repo, config, state } = setup([GOOD, PASS], { checkScript: "exit 0\n", checkRaw: "off" });
  const said = [];
  const status = await runOnce(config, { ...state, log: (line) => said.push(line.replace(/^001-thing Thing: /, "")) });
  assert.equal(status, "review");
  assert.ok(said.every((line) => !line.includes("check passed")), said.join("\n"));
  assert.equal(existsSync(join(repo, ".verify-evidence/orchestrator-check.txt")), false);
  const files = git(repo, "ls-tree", "-r", "--name-only", `agent/${ID}~1`);
  assert.ok(!files.includes(`docs/work/${ID}/4-test/check.txt`), files);
});
