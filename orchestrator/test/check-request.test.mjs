import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const ID = "001-thing";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, { checkScript, ...extra } = {}) {
  const root = tempDir("check-request-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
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
    maxAttempts: 1,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra,
  };
  const state = openState(join(root, "state"));
  const log = () => readFileSync(join(state.dir, "orchestrator.log"), "utf8");
  return { repo, config, state, log };
}

test("a check requested while the builder works gets its own numbered result, in the live log, before the builder is done", async () => {
  const builder = { write: { "feature.txt": "x" }, requests: [""], commit: true };
  const { repo, config, state, log } = setup([builder, PASS], { checkScript: "echo check-ran\nexit 0\n" });
  assert.equal(await runOnce(config, state), "review");
  const result = readFileSync(join(repo, ".verify-evidence/check-result-1.txt"), "utf8");
  assert.match(result, /^\$ sh scripts\/check\.sh\ncheck-ran\n\nexit 0\n$/);
  assert.match(log(), /requested check 1 started/);
  assert.match(log(), /requested check 1 ended \(exit 0\)/);
  assert.equal(existsSync(join(repo, ".verify-evidence/check-request")), false);
});

test("an empty request runs the full declared check; a one-word request runs just that flow; anything else is refused and runs nothing", async () => {
  const builder = { write: { "feature.txt": "x" }, requests: ["", "phone", "two words"], commit: true };
  const checkScript = ['echo "flow=$1"', "exit 0"].join("\n");
  const { repo, config, state } = setup([builder, PASS], { checkScript, checkRaw: "sh scripts/check.sh all" });
  assert.equal(await runOnce(config, state), "review");
  assert.match(readFileSync(join(repo, ".verify-evidence/check-result-1.txt"), "utf8"), /flow=all/);
  assert.match(readFileSync(join(repo, ".verify-evidence/check-result-2.txt"), "utf8"), /\$ sh scripts\/check\.sh phone\nflow=phone/);
  const refused = readFileSync(join(repo, ".verify-evidence/check-result-3.txt"), "utf8");
  assert.match(refused, /Refused/);
  assert.match(refused, /exit 2$/m);
});

test("at most six requests are answered in a try; a seventh is refused for the limit, not run", async () => {
  const builder = { write: { "feature.txt": "x" }, requests: Array(7).fill(""), commit: true };
  const { repo, config, state } = setup([builder, PASS], { checkScript: "exit 0\n" });
  assert.equal(await runOnce(config, state), "review");
  for (let n = 1; n <= 6; n += 1) {
    assert.match(readFileSync(join(repo, `.verify-evidence/check-result-${n}.txt`), "utf8"), /exit 0/);
  }
  const seventh = readFileSync(join(repo, ".verify-evidence/check-result-7.txt"), "utf8");
  assert.match(seventh, /limit of 6/);
  assert.match(seventh, /exit 2$/m);
});

test("a requested check that outlasts the time limit is ended, and the result file says it timed out", async () => {
  const builder = { write: { "feature.txt": "x" }, requests: [""], commit: true };
  const { repo, config, state } = setup([builder, PASS], { checkScript: "sleep 5\nexit 0\n", gatesTimeoutMs: 300 });
  assert.equal(await runOnce(config, state), "blocked");
  const result = readFileSync(join(repo, ".verify-evidence/check-result-1.txt"), "utf8");
  assert.match(result, /^Timed out\./);
});

test("when the builder ends while its requested check is still running, that check is ended and the result file says so, then the usual check after the build still runs", async () => {
  const builder = { write: { "feature.txt": "x", ".verify-evidence/check-request": "" }, until: "check-started", commit: true };
  const checkScript = "if [ -e ../check-started ]; then echo slow-check-finished; exit 0; fi\n: > ../check-started\nsleep 10\necho slow-check-finished\n";
  const { repo, config, state } = setup([builder, PASS], { checkScript, gatesTimeoutMs: 20_000 });
  assert.equal(await runOnce(config, state), "review");
  const requested = readFileSync(join(repo, ".verify-evidence/check-result-1.txt"), "utf8");
  assert.match(requested, /^Ended because the builder finished before the check finished\./);
  assert.doesNotMatch(requested, /slow-check-finished/);
  const afterBuild = readFileSync(join(repo, ".verify-evidence/orchestrator-check.txt"), "utf8");
  assert.match(afterBuild, /slow-check-finished/);
});

test("nothing is requested for the verifier, and nothing runs when the project declares no check", async () => {
  const builder = { write: { ".verify-evidence/check-request": "", "feature.txt": "x" }, waitMs: 600, commit: true };
  const { repo, config, state } = setup([builder, PASS]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(existsSync(join(repo, ".verify-evidence/check-result-1.txt")), false);
});
