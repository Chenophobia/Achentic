import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { calls, nodeShim, repoRoot, scratch, script } from "./scripts-harness.mjs";

const launcher = script("run-tickets.sh");

const SHELL_ADDED = new Set(["PWD", "SHLVL", "OLDPWD", "_", "__CF_USER_TEXT_ENCODING"]);
const EXPECTED = new Set([
  "HOME", "USER", "LOGNAME", "SHELL", "PATH", "LANG", "TMPDIR",
  "ACHENTIC_SANDBOX", "ACHENTIC_AUTO_MERGE", "ACHENTIC_PARALLEL", "ACHENTIC_DAILY_CAP",
  "ACHENTIC_PORT_BASE", "ACHENTIC_MC_PORT", "ACHENTIC_MC_HOST",
]);

function prepare(prefix) {
  const { home, bin, path } = scratch(prefix);
  nodeShim(bin);
  const proj = join(home, "work", "myapp");
  mkdirSync(proj, { recursive: true });
  return { home, bin, path, proj };
}

function run(env, args) {
  return execFileSync("/bin/sh", [launcher, ...args], { env, encoding: "utf8" });
}

test("passes exact argv and runs from the repo the script lies in", () => {
  const { home, path, proj } = prepare("run-argv");
  run({ HOME: home, USER: "tester", PATH: path }, [proj]);
  const [call] = calls(home);
  assert.deepEqual(call.args, ["orchestrator/orchestrator.mjs", "run", "--all", "--repo", proj]);
  assert.equal(realpathSync(call.cwd), realpathSync(repoRoot));
});

test("builds the launcher's own settings and keeps the caller out", () => {
  const { home, bin, path, proj } = prepare("run-env");
  writeFileSync(join(home, ".achentic", "env"), "ACHENTIC_FOO=fromenv\nACHENTIC_DISCORD_WEBHOOK_URL=https://example.test/hook\n");
  run({ HOME: home, USER: "tester", PATH: path, RANDOMCALLER: "leak" }, [proj]);
  const env = calls(home)[0].env;
  assert.equal(env.HOME, home);
  assert.equal(env.USER, "tester");
  assert.equal(env.LOGNAME, "tester");
  assert.equal(env.SHELL, "/bin/sh");
  assert.equal(env.LANG, "en_US.UTF-8");
  assert.ok(env.TMPDIR && env.TMPDIR.length > 0);
  assert.ok(env.PATH.startsWith(bin));
  assert.equal(env.ACHENTIC_SANDBOX, "1");
  assert.equal(env.ACHENTIC_AUTO_MERGE, "notes");
  assert.equal(env.ACHENTIC_PARALLEL, "2");
  assert.equal(env.ACHENTIC_DAILY_CAP, "8");
  assert.equal(env.ACHENTIC_MC_HOST, "127.0.0.1");
  assert.equal(env.ACHENTIC_FOO, "fromenv");
  assert.equal(env.RANDOMCALLER, undefined);
  assert.equal(env.ACHENTIC_DISCORD_WEBHOOK_URL, undefined);
  const base = Number(env.ACHENTIC_PORT_BASE);
  assert.ok(base >= 7110 && base <= 7860 && (base - 7110) % 50 === 0);
  assert.equal(Number(env.ACHENTIC_MC_PORT), base + 49);
  const extra = Object.keys(env).filter((key) => !EXPECTED.has(key) && !SHELL_ADDED.has(key) && key !== "ACHENTIC_FOO");
  assert.deepEqual(extra, []);
});

test("no Discord address reaches the run, whatever its project, and the other settings do", () => {
  const { home, path, proj } = prepare("run-channels");
  const names = ["ACHENTIC_DISCORD_WEBHOOK_URL", "ACHENTIC_DISCORD_WEBHOOK_URL_MY_APP", "ACHENTIC_DISCORD_WEBHOOK_URL_NOTES"];
  const settings = names.map((name, index) => `${name}=https://example.test/hook-${index}\n`).join("");
  writeFileSync(join(home, ".achentic", "env"), `${settings}ACHENTIC_FOO=fromenv\n`);
  run({ HOME: home, USER: "t", PATH: path }, [proj]);
  const env = calls(home)[0].env;
  assert.deepEqual(Object.keys(env).filter((key) => key.startsWith("ACHENTIC_DISCORD")), []);
  assert.equal(env.ACHENTIC_FOO, "fromenv");
});

test("the port base is deterministic from the project folder name", () => {
  const { home: home1, path: path1, proj: proj1 } = prepare("run-det1");
  const { home: home2, path: path2, proj: proj2 } = prepare("run-det2");
  run({ HOME: home1, USER: "t", PATH: path1 }, [proj1]);
  run({ HOME: home2, USER: "t", PATH: path2 }, [proj2]);
  assert.equal(calls(home1)[0].env.ACHENTIC_PORT_BASE, calls(home2)[0].env.ACHENTIC_PORT_BASE);
});

test("ACHENTIC_PARALLEL comes from the settings file", () => {
  const { home, path, proj } = prepare("run-parallel");
  writeFileSync(join(home, ".achentic", "env"), "ACHENTIC_PARALLEL=4\n");
  run({ HOME: home, USER: "t", PATH: path }, [proj]);
  assert.equal(calls(home)[0].env.ACHENTIC_PARALLEL, "4");
});

test("explicit daily cap and port base pass through unchanged", () => {
  const { home, path, proj } = prepare("run-override");
  run({ HOME: home, USER: "t", PATH: path, ACHENTIC_DAILY_CAP: "42", ACHENTIC_PORT_BASE: "7500" }, [proj]);
  const env = calls(home)[0].env;
  assert.equal(env.ACHENTIC_DAILY_CAP, "42");
  assert.equal(env.ACHENTIC_PORT_BASE, "7500");
  assert.equal(env.ACHENTIC_MC_PORT, "7549");
});

test("without a folder it prints usage and exits 2", () => {
  const { home, path } = prepare("run-usage");
  assert.throws(
    () => run({ HOME: home, USER: "t", PATH: path }, []),
    (error) => {
      assert.equal(error.status, 2);
      assert.match(String(error.stderr), /usage: run-tickets\.sh/);
      return true;
    },
  );
});
