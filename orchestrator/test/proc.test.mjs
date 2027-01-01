import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { findFreePort } from "../../tools/verify/lib/harness.mjs";
import { endProcesses, gitProgram, parentOf, pidsSnapshot, pidsUnder, portEnv, reapByCwd, system } from "../lib/proc.mjs";
import { tempDir } from "./temp.mjs";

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

test("portEnv gives a ticket its own mission-control port and throwaway home, never the real one", () => {
  const attemptHome = tempDir("proc-home-");
  const env = portEnv({ port: 4510, attemptHome });
  assert.equal(env.PORT, "4510");
  assert.equal(env.ACHENTIC_PORT, "4510");
  assert.equal(env.ACHENTIC_MC_PORT, "4511");
  assert.notEqual(Number(env.ACHENTIC_MC_PORT), 4400);
  assert.equal(env.ACHENTIC_MC_HOST, "127.0.0.1");
  assert.equal(env.ACHENTIC_HOME, attemptHome);
});

test("portEnv never sets CLAUDE_CONFIG_DIR itself: the orchestrator's own value reaches the agent unchanged, and no value means none", () => {
  const attemptHome = tempDir("proc-home-");
  const stale = tempDir("proc-stale-claude-");
  const saved = process.env.CLAUDE_CONFIG_DIR;
  try {
    process.env.CLAUDE_CONFIG_DIR = "/orchestrators/own/claude";
    const withIt = portEnv({ port: 4510, attemptHome, attemptClaudeHome: stale });
    assert.equal(withIt.CLAUDE_CONFIG_DIR, "/orchestrators/own/claude");
    delete process.env.CLAUDE_CONFIG_DIR;
    const withoutIt = portEnv({ port: 4510, attemptHome, attemptClaudeHome: stale });
    assert.equal(withoutIt.CLAUDE_CONFIG_DIR, undefined);
  } finally {
    if (saved === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = saved;
  }
});

test("portEnv with no port assigned changes nothing, so a process outside a ticket is unaffected", () => {
  assert.equal(portEnv({}), process.env);
});

test("mission control started with a ticket's env does not take 4400 and sees no project of the real home", async () => {
  const realHome = tempDir("proc-real-home-");
  const realApp = tempDir("proc-real-app-");
  mkdirSync(join(realHome, "demo-app"), { recursive: true });
  writeFileSync(join(realHome, "demo-app", "repo"), realApp);
  const attemptHome = tempDir("proc-attempt-home-");
  const mcPort = await findFreePort();
  const savedHome = process.env.ACHENTIC_HOME;
  process.env.ACHENTIC_HOME = realHome;
  let env;
  try {
    env = portEnv({ port: mcPort - 1, attemptHome });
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
  const inside = tempDir("proc-reap-inside-");
  const outside = tempDir("proc-reap-outside-");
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
  }
});

function spawnOrphan(cwd) {
  return new Promise((resolve, reject) => {
    const starter = spawn(
      process.execPath,
      ["-e", `const c=require("node:child_process").spawn(process.execPath,["-e","setInterval(()=>{},1000)"],{cwd:${JSON.stringify(cwd)},detached:true,stdio:"ignore"});c.unref();console.log(c.pid);`],
      { stdio: ["ignore", "pipe", "ignore"] },
    );
    let out = "";
    starter.stdout.on("data", (chunk) => {
      out += chunk;
    });
    starter.on("exit", () => (out.trim() ? resolve(Number(out.trim())) : reject(new Error("no pid"))));
  });
}

async function waitParentIs1(pid, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (parentOf(pid) !== 1 && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 50));
}

test("reapByCwd with before/orphansOnly spares a pre-existing process and one with a living parent, and ends only a newly detached one", async () => {
  const inside = tempDir("proc-reap-orphan-");
  const preExisting = await spawnOrphan(inside);
  await waitParentIs1(preExisting, 3000);
  const before = pidsSnapshot(inside);
  assert.ok(before.has(preExisting));

  const liveChild = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: inside, stdio: "ignore" });
  const newOrphan = await spawnOrphan(inside);
  await waitParentIs1(newOrphan, 3000);

  const lines = [];
  try {
    await reapByCwd(inside, (line) => lines.push(line), { graceMs: 200, before, orphansOnly: true });
    assert.ok(alive(preExisting));
    assert.ok(alive(liveChild.pid));
    assert.ok(!alive(newOrphan));
    assert.ok(lines.some((line) => line.includes(String(newOrphan))));
    assert.ok(!lines.some((line) => line.includes(String(preExisting))));
    assert.ok(!lines.some((line) => line.includes(String(liveChild.pid))));
  } finally {
    for (const pid of [preExisting, liveChild.pid, newOrphan]) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {}
    }
  }
});

const FAR = 2 ** 30;
const ME = process.getuid();

async function onAMac(rows, folders, work) {
  const saved = { ...system };
  const asked = [];
  let lists = 0;
  system.platform = "darwin";
  system.run = (command, args) => {
    if (command === "/bin/ps") {
      lists += 1;
      const stdout = (rows() ?? []).map(([pid, uid, state, etime]) => `  ${pid}     1 ${pid} ${uid} ${state}    ${etime} node`).join("\n");
      return { pid: FAR, stdout };
    }
    asked.push(args.includes("-p") ? args[args.indexOf("-p") + 1] : "all");
    return { pid: FAR, stdout: Object.entries(folders).map(([pid, cwd]) => `p${pid}\nR1\ng${pid}\ncnode\nfcwd\nn${cwd}`).join("\n") };
  };
  try {
    await work({ asked, lists: () => lists });
  } finally {
    Object.assign(system, saved);
  }
}

test("on a Mac folders are asked only about programs that started after the folder was made, and that can matter at all", async () => {
  const dir = realpathSync(tempDir("proc-born-"));
  const rows = [
    [process.pid, ME, "S", "10:00"],
    [FAR + 1, ME, "S", "00:00"],
    [FAR + 2, ME, "S", "2-03:04:05"],
    [FAR + 3, ME, "Z", "00:00"],
    [FAR + 4, ME + 1, "S", "00:00"],
    [FAR + 5, ME, "R+", "00:01"],
  ];
  await onAMac(() => rows, { [FAR + 1]: `${dir}/inside`, [FAR + 5]: "/elsewhere" }, ({ asked }) => {
    assert.deepEqual(pidsUnder(dir).map(({ pid }) => pid), [FAR + 1]);
    assert.deepEqual(asked, [`${FAR + 1},${FAR + 5}`]);
    assert.deepEqual(pidsUnder(dir, undefined, () => false), []);
    assert.deepEqual([...pidsSnapshot()], [process.pid, FAR + 1, FAR + 2, FAR + 5]);
    assert.equal(parentOf(FAR + 2), 1);
    assert.equal(asked.length, 1);
  });
});

test("on a Mac where ps is refused, or answers without this program in it, lsof gives the list as before", async () => {
  const dir = realpathSync(tempDir("proc-refused-"));
  for (const rows of [undefined, [[FAR + 1, ME, "S", "00:00"]]]) {
    await onAMac(() => rows, { [FAR + 7]: dir }, ({ asked }) => {
      assert.deepEqual(pidsUnder(dir).map(({ pid, ppid }) => [pid, ppid]), [[FAR + 7, 1]]);
      assert.deepEqual(asked, ["all"]);
    });
  }
});

async function stubborn() {
  const child = spawn(process.execPath, ["-e", "process.on('SIGTERM', () => {}); console.log('up'); setInterval(() => {}, 1000)"], { stdio: ["ignore", "pipe", "ignore"] });
  await new Promise((resolve) => child.stdout.once("data", resolve));
  return child;
}

const stillThere = (children) => () => [[process.pid, ME, "S", "10:00"], ...children.filter(({ pid }) => alive(pid)).map(({ pid }) => [pid, ME, "S", "00:01"])];
const only = (child, looks) => (table) => {
  looks.push(table);
  return table.filter(({ pid }) => pid === child.pid);
};

test("waiting for a program to end lists the programs a few times a second, not twenty", async () => {
  const child = await stubborn();
  try {
    await onAMac(stillThere([child]), {}, async ({ lists }) => {
      await endProcesses(only(child, []), { graceMs: 1000, log: () => {} });
      assert.ok(!alive(child.pid));
      assert.ok(lists() <= 8, `listed ${lists()} times in one second`);
    });
  } finally {
    child.kill("SIGKILL");
  }
});

test("two waits that run at the same moment share one list", async () => {
  const children = [await stubborn(), await stubborn()];
  const looks = [];
  try {
    await onAMac(stillThere(children), {}, async ({ lists }) => {
      await Promise.all(children.map((child) => endProcesses(only(child, looks), { graceMs: 1500, log: () => {} })));
      assert.ok(children.every((child) => !alive(child.pid)));
      assert.ok(lists() < looks.length, `${looks.length} looks took ${lists()} lists`);
    });
  } finally {
    for (const child of children) child.kill("SIGKILL");
  }
});

test("on a Mac git is started as the real program, not the stand-in, unless another git comes first on PATH", () => {
  const bin = tempDir("proc-git-");
  writeFileSync(join(bin, "git"), "", { mode: 0o755 });
  const saved = { ...system };
  const path = process.env.PATH;
  system.platform = "darwin";
  system.run = () => ({ stdout: "/the/real/git\n" });
  try {
    process.env.PATH = "/usr/bin";
    assert.match(gitProgram(), /\/git$/);
    assert.notEqual(gitProgram(), "/usr/bin/git");
    process.env.PATH = `${bin}:/usr/bin`;
    assert.equal(gitProgram(), "git");
  } finally {
    process.env.PATH = path;
    Object.assign(system, saved);
  }
});
