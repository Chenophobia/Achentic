import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findFreePort } from "../../tools/verify/lib/harness.mjs";
import { portEnv, reapByCwd } from "../lib/proc.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "../..");

function waitForHttp(url, timeoutMs) {
  const end = Date.now() + timeoutMs;
  const attempt = async () => {
    try {
      return await fetch(url);
    } catch (error) {
      if (Date.now() > end) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
      return attempt();
    }
  };
  return attempt();
}

test("portEnv gives a ticket its own mission-control port and throwaway homes, never the real ones", () => {
  const attemptHome = mkdtempSync(join(tmpdir(), "proc-home-"));
  const attemptClaudeHome = mkdtempSync(join(tmpdir(), "proc-claude-"));
  const env = portEnv({ port: 4510, attemptHome, attemptClaudeHome });
  assert.equal(env.PORT, "4510");
  assert.equal(env.ACHENTIC_PORT, "4510");
  assert.equal(env.ACHENTIC_MC_PORT, "4511");
  assert.notEqual(Number(env.ACHENTIC_MC_PORT), 4400);
  assert.equal(env.ACHENTIC_MC_HOST, "127.0.0.1");
  assert.equal(env.ACHENTIC_HOME, attemptHome);
  assert.equal(env.CLAUDE_CONFIG_DIR, attemptClaudeHome);
  rmSync(attemptHome, { recursive: true, force: true });
  rmSync(attemptClaudeHome, { recursive: true, force: true });
});

test("portEnv with no port assigned changes nothing, so a process outside a ticket is unaffected", () => {
  assert.equal(portEnv({}), process.env);
});

test("mission control started with a ticket's env does not take 4400 and sees no project of the real home", async () => {
  const realHome = mkdtempSync(join(tmpdir(), "proc-real-home-"));
  const realApp = mkdtempSync(join(tmpdir(), "proc-real-app-"));
  mkdirSync(join(realHome, "demo-app"), { recursive: true });
  writeFileSync(join(realHome, "demo-app", "repo"), realApp);
  const attemptHome = mkdtempSync(join(tmpdir(), "proc-attempt-home-"));
  const attemptClaudeHome = mkdtempSync(join(tmpdir(), "proc-attempt-claude-"));
  const mcPort = await findFreePort();
  const savedHome = process.env.ACHENTIC_HOME;
  process.env.ACHENTIC_HOME = realHome;
  let env;
  try {
    env = portEnv({ port: mcPort - 1, attemptHome, attemptClaudeHome });
  } finally {
    if (savedHome === undefined) delete process.env.ACHENTIC_HOME;
    else process.env.ACHENTIC_HOME = savedHome;
  }
  assert.notEqual(Number(env.ACHENTIC_MC_PORT), 4400);
  assert.notEqual(env.ACHENTIC_HOME, realHome);
  assert.equal(env.ACHENTIC_HOME, attemptHome);
  const child = spawn(process.execPath, ["mission-control/server.mjs"], { cwd: repoRoot, env, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await waitForHttp(`http://127.0.0.1:${mcPort}/`, 10_000);
    const overview = await (await fetch(`http://127.0.0.1:${mcPort}/api/overview`)).json();
    assert.deepEqual(overview, []);
  } finally {
    child.kill();
    rmSync(realHome, { recursive: true, force: true });
    rmSync(realApp, { recursive: true, force: true });
    rmSync(attemptHome, { recursive: true, force: true });
    rmSync(attemptClaudeHome, { recursive: true, force: true });
  }
});

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test("reapByCwd ends a detached process whose cwd is under the directory, and leaves one outside it alone", async () => {
  const inside = mkdtempSync(join(tmpdir(), "proc-reap-inside-"));
  const outside = mkdtempSync(join(tmpdir(), "proc-reap-outside-"));
  const strayInside = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: inside, detached: true, stdio: "ignore" });
  strayInside.unref();
  const strayOutside = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: outside, detached: true, stdio: "ignore" });
  strayOutside.unref();
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.ok(alive(strayInside.pid));
  assert.ok(alive(strayOutside.pid));
  const lines = [];
  try {
    await reapByCwd(inside, (line) => lines.push(line), { graceMs: 200 });
    assert.ok(!alive(strayInside.pid));
    assert.ok(alive(strayOutside.pid));
    assert.ok(lines.some((line) => line.includes(String(strayInside.pid))));
    assert.ok(!lines.some((line) => line.includes(String(strayOutside.pid))));
  } finally {
    try {
      process.kill(strayInside.pid, "SIGKILL");
    } catch {}
    try {
      process.kill(strayOutside.pid, "SIGKILL");
    } catch {}
    rmSync(inside, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});
