import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { asAgent, createWatch, linuxReader, shownCommand, systemReader } from "../lib/memory.mjs";
import { alive } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";
import { waitFor } from "./wait-for.mjs";

const HELD = fileURLToPath(new URL("held.py", import.meta.url));
const GROW = fileURLToPath(new URL("grow.mjs", import.meta.url));
const ORCHESTRATOR = fileURLToPath(new URL("../orchestrator.mjs", import.meta.url));
const FAKE = fileURLToPath(new URL("fake-claude.mjs", import.meta.url));
const started = new Set();
const runs = [];
const watches = [];

const read = (file) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return "";
  }
};
const pidsIn = (file) => read(file).split("\n").map(Number).filter((pid) => pid > 0);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const grows = (megabytes, file) => `"${process.execPath}" "${GROW}" ${megabytes} "${file}"; true`;

after(async () => {
  await Promise.all(watches.map((stop) => stop()));
  await Promise.all(runs.map(({ child, ended }) => {
    child.kill("SIGTERM");
    return ended;
  }));
  for (const pid of started) {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {}
  }
});

function watching(watch, about) {
  const stop = watch.add(about);
  watches.push(stop);
  return stop;
}

function background(command, args, options = {}) {
  const child = spawn(command, args, { stdio: "ignore", detached: true, ...options });
  started.add(child.pid);
  return child;
}

function project(commands) {
  const root = tempDir("memory-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "true\n");
  writeFileSync(join(repo, "tickets/ready/001-thing.md"), "# Thing\n");
  const git = (...args) => execFileSync("git", args, { cwd: repo });
  git("init", "-q", "-b", "main");
  git("config", "user.name", "test");
  git("config", "user.email", "test@localhost");
  git("add", "-A");
  git("commit", "-q", "-m", "init");
  const plan = join(root, "plan.json");
  const build = { hungry: commands(root), write: { "feature.txt": "x" }, commit: true };
  writeFileSync(plan, JSON.stringify([build, { result: passing("looked fine") }]));
  const home = join(root, "home");
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("ACHENTIC_")));
  const env = { ...inherited, FAKE_PLAN: plan, ACHENTIC_HOME: home, ACHENTIC_CLAUDE_BIN: FAKE, ACHENTIC_BASE: "main", ACHENTIC_GATES: "sh scripts/gates.sh", ACHENTIC_MIN_FREE_GB: "0.001", ACHENTIC_SANDBOX: "0", ACHENTIC_PUBLISH: "off" };
  const run = (extra = {}) => {
    const child = background(process.execPath, [ORCHESTRATOR, "run", "--repo", repo], { env: { ...env, ...extra } });
    const ended = new Promise((resolve) => child.once("exit", resolve));
    runs.push({ child, ended });
    return ended;
  };
  const own = (name) => join(home, "app", name);
  const heard = () => read(`${plan}.hungry`).split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return { root, run, own, heard };
}

const contextIn = (output) => (output === "" ? "" : JSON.parse(output).hookSpecificOutput.additionalContext);
const withoutSizes = (text) => text.replace(/had taken [\d.]+ GB/g, "had taken N GB");

test("a run ends a command of its agent that grows past the limit, tells the agent, and touches nothing else", { timeout: 120_000 }, async () => {
  const theirs = join(tempDir("theirs-"), "pids");
  background("/bin/sh", ["-c", grows(300, theirs)]);
  const second = project(() => [grows(300, theirs)]);
  const secondRun = second.run();
  await waitFor(() => read(theirs).split("full").length === 3, "both programs of others above the limit");

  const first = project((root) => {
    const command = `sleep 60 & echo $! >> "${join(root, "pids")}"; ${grows(900, join(root, "pids"))}`;
    return [command, command];
  });
  assert.equal(await first.run({ ACHENTIC_COMMAND_MEMORY_GB: "0.2" }), 0);

  const heard = first.heard();
  assert.deepEqual(heard.map((one) => one.signal), ["SIGKILL", "SIGKILL"]);
  for (const one of heard) assert.ok(one.ms < 10_000, `ended after ${one.ms} ms`);
  const ended = pidsIn(join(first.root, "pids"));
  assert.equal(ended.length, 4);
  await waitFor(() => !ended.some(alive), "the commands and everything they started gone", 5000);

  const words = heard.map((one) => contextIn(one.first));
  assert.match(words[0], /ended a command of this run because it used too much memory: `node .*grow\.mjs … .*pids` had taken \d+\.\d GB, the limit is 0\.2 GB\. Do the same work with less memory, for example in parts\./);
  assert.equal(withoutSizes(words[1]), withoutSizes(words[0]));
  assert.equal(heard[0].again, "");
  assert.equal(contextIn(heard[0].helper), words[0]);

  const state = JSON.parse(read(first.own("state.json")));
  assert.equal(state.tickets["001-thing"].status, "review");
  assert.equal(state.tickets["001-thing"].attempts, 1);
  const logged = read(first.own("orchestrator.log")).split("\n").filter((line) => line.includes("used too much memory"));
  assert.equal(logged.length, 2);
  assert.match(logged[0], /^\d{4}-\d\d-\d\d.*001-thing: ended a command of the builder .*grow\.mjs.*had taken \d+\.\d GB/);
  const lines = read(first.own("ticket-logs/001-thing.jsonl")).split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((line) => line.type === "memory");
  assert.equal(lines.length, 2);
  assert.match(lines[0].reason, /grow\.mjs.*had taken \d+\.\d GB/);
  assert.ok(lines[0].at);

  const others = pidsIn(theirs);
  assert.equal(others.length, 2);
  assert.deepEqual(others.map(alive), [true, true]);
  for (const pid of others) process.kill(pid, "SIGKILL");
  assert.equal(await secondRun, 0);
});

test("memory the machine has moved out still counts in full", { timeout: 60_000 }, async (t) => {
  const child = background("python3", [HELD], { stdio: ["ignore", "pipe", "ignore"] });
  let resident = Infinity;
  child.stdout.on("data", (chunk) => {
    resident = Number(String(chunk).trim().split("\n").at(-1));
  });
  await waitFor(() => resident !== Infinity, "the program holding its memory");
  for (const end = Date.now() + 20_000; resident > 100 << 20 && Date.now() < end; ) await sleep(200);
  const reader = systemReader();
  const { bytes } = (await reader.look()).find((row) => row.pid === child.pid);
  await reader.close();
  child.kill("SIGKILL");
  if (resident > 100 << 20) return t.skip("this machine did not move the memory out");
  t.diagnostic(`${resident >> 20} MB resident, ${bytes >> 20} MB measured`);
  assert.ok(bytes > 200 << 20, `${resident} resident, ${bytes} measured`);
});

test("on Linux what is in swap counts too", async () => {
  const root = tempDir("proc-");
  mkdirSync(join(root, "12"));
  writeFileSync(join(root, "12/stat"), "12 (a b) S 1 12 12 0 -1 0 0 0 0 0 0 0 0 0 20 0 1 0 4711 0 0\n");
  writeFileSync(join(root, "12/status"), "Name:\ta\nVmRSS:\t  500 kB\nVmSwap:\t 1500 kB\n");
  writeFileSync(join(root, "12/cmdline"), "node\0x.js\0");
  const reader = linuxReader(root);
  assert.deepEqual(await reader.look(), [{ pid: 12, ppid: 1, pgid: 12, sid: 12, start: 4711, bytes: 2000 * 1024 }]);
  assert.deepEqual(await reader.argv(12), ["node", "x.js"]);
});

function madeUp(tables) {
  let at = 0;
  const reader = () => ({
    look: async () => tables(at++),
    argv: async () => ["hog"],
    close: async () => {},
  });
  return { reader, looks: () => at };
}

const row = (pid, ppid, bytes, start = 1, pgid = pid) => ({ pid, ppid, pgid, start, bytes });

async function watched(tables, { agent, forMs = 300 }) {
  const ended = [];
  const blind = [];
  const made = madeUp(tables);
  const stop = watching(createWatch({ reader: made.reader, everyMs: 20 }), { pid: agent, limit: 100, ended: (one) => ended.push(one), blind: (why) => blind.push(why) });
  await sleep(forMs);
  await stop();
  return { ended, blind, looks: made.looks() };
}

const sleeper = () => background("sleep", ["60"]).pid;

test("a number that has gone to another program is not ended", async () => {
  const [agent, command] = [sleeper(), sleeper()];
  const reused = await watched((at) => [row(agent, 1, 500), at === 0 ? row(command, agent, 500, 1) : row(command, 1, 500, 2)], { agent });
  assert.equal(reused.ended.length, 0);
  assert.equal(alive(command), true);
  const same = await watched(() => [row(agent, 1, 500), row(command, agent, 500)], { agent, forMs: 60 });
  assert.ok(same.ended.length > 0);
  await waitFor(() => !alive(command), "the command ended", 5000);
  assert.equal(alive(agent), true);
});

test("an orphan of a command stays counted with it, and an agent above the limit is left alone", async () => {
  const [agent, shell, child] = [sleeper(), sleeper(), sleeper()];
  const found = await watched((at) => (at === 0 ? [row(agent, 1, 500), row(shell, agent, 10), row(child, shell, 10, 1, shell)] : [row(agent, 1, 500), row(child, 1, 500, 1, shell)]), { agent });
  assert.equal(found.ended[0].bytes, 500);
  await waitFor(() => !alive(child), "the orphan ended", 5000);
  assert.equal(alive(agent), true);
});

const NOT_MACOS = process.platform !== "darwin" && "only macOS says which agent a program without its shell belongs to";
const SHELLS = ["/bin/sh", "/bin/zsh"].filter(existsSync);
const FORMS = {
  "a program": (program) => `${program} &`,
  "a script": (program, folder) => {
    writeFileSync(join(folder, "round.sh"), `${program}\ntrue\n`);
    return `sh "${join(folder, "round.sh")}" &`;
  },
  "a command list": (program, folder) => `cd "${folder}" && ${program} &`,
  "a group": (program, folder) => `(cd "${folder}"; ${program}; echo done) &`,
  "only programs of the system": () => `(head -c 300000000 /dev/zero; sleep 40) | grep x >/dev/null 2>&1 &`,
  "a cleared environment": (program) => `env -i ${program} &`,
};

function agentRunning(shell, command) {
  const program = `require("node:child_process").spawn(${JSON.stringify(shell)}, ["-c", ${JSON.stringify(command)}], { detached: true, stdio: "ignore" }); setInterval(() => {}, 1000);`;
  return background(...asAgent(process.execPath, ["-e", program])).pid;
}

const grown = (file) => `"${process.execPath}" "${GROW}" 230 "${file}" >/dev/null 2>&1`;
const members = (group) => {
  try {
    process.kill(-group, 0);
    return true;
  } catch {
    return false;
  }
};

test("a program started in the background is ended however it was started, once its shell is gone", { timeout: 90_000, skip: NOT_MACOS }, async (t) => {
  const cases = SHELLS.flatMap((shell) => Object.entries(FORMS).map(([form, write]) => ({ shell, form, write, folder: tempDir("background-"), ended: [] })));
  const groups = () => cases.flatMap(({ folder }) => pidsIn(join(folder, "group")));
  t.after(() => {
    for (const group of groups().filter(members)) process.kill(-group, "SIGKILL");
  });
  const watch = createWatch({ everyMs: 1000 });
  const agents = cases.map(({ shell, write, folder, ended }) => {
    const pid = agentRunning(shell, `echo $$ > "${join(folder, "group")}"; ${write(grown(join(folder, "pids")), folder)}`);
    return { pid, stop: watching(watch, { pid, limit: 200 << 20, ended: (one) => ended.push(one), blind: (why) => assert.fail(why) }) };
  });
  const missed = () => cases.filter(({ ended }) => ended.length === 0).map(({ shell, form }) => `${shell}: ${form}`);
  for (const end = Date.now() + 25_000; missed().length > 0 && Date.now() < end; ) await sleep(200);
  await Promise.all(agents.map(({ stop }) => stop()));
  assert.deepEqual(missed(), []);
  assert.equal(groups().length, cases.length);
  assert.ok(agents.every(({ pid }) => alive(pid)));
  for (const { pid } of agents) process.kill(pid, "SIGKILL");
  await waitFor(() => !groups().some(members), "everything the commands started gone", 5000);
});

test("a program that lost its shell and its environment is its own agent's and nobody else's", { timeout: 60_000, skip: NOT_MACOS }, async (t) => {
  const folder = tempDir("owners-");
  const names = ["mine", "theirs", "nobody"];
  const pid = (name) => pidsIn(join(folder, name))[0];
  const leaves = (name) => `env -i ${grown(join(folder, name))} &`;
  t.after(() => {
    for (const one of names.map(pid).filter(alive)) process.kill(one, "SIGKILL");
  });
  const mine = agentRunning("/bin/sh", leaves("mine"));
  agentRunning("/bin/sh", leaves("theirs"));
  background("/bin/sh", ["-c", leaves("nobody")]);
  await waitFor(() => names.every((name) => read(join(folder, name)).includes("full")), "all three above the limit");
  const ended = [];
  const stop = watching(createWatch({ everyMs: 100 }), { pid: mine, limit: 200 << 20, ended: (one) => ended.push(one), blind: (why) => assert.fail(why) });
  await waitFor(() => ended.length > 0, "the orphan ended", 10_000);
  await sleep(500);
  await stop();
  assert.equal(ended.length, 1);
  process.kill(mine, "SIGKILL");
  await waitFor(() => !alive(pid("mine")), "the orphan gone", 5000);
  assert.deepEqual([pid("theirs"), pid("nobody")].map(alive), [true, true]);
});

test("the programs of one command count together after its shell is gone, and no older program is taken", async () => {
  const [agent, head, grep, older, another] = Array.from({ length: 5 }, sleeper);
  const found = await watched(() => [
    row(agent, 1, 500, 5),
    { ...row(head, 1, 60, 6, 999), owner: agent },
    { ...row(grep, 1, 60, 6, 999), owner: agent },
    { ...row(older, 1, 500, 4), owner: agent },
    { ...row(another, 1, 500, 6), owner: another },
  ], { agent });
  assert.equal(found.ended[0].bytes, 120);
  await waitFor(() => ![head, grep].some(alive), "both ended", 5000);
  assert.deepEqual([agent, older, another].map(alive), [true, true, true]);
});

function leaving(shell) {
  const folder = tempDir("leaving-");
  const pids = join(folder, "pids");
  const starter = join(folder, "start.mjs");
  writeFileSync(starter, `import { spawn } from "node:child_process";
const [count, megabytes] = process.argv.slice(2);
for (let n = 0; n < count; n += 1) spawn(process.execPath, [${JSON.stringify(GROW)}, megabytes, ${JSON.stringify(pids)}], { detached: true, stdio: "ignore" }).unref();
`);
  const run = (count, megabytes) => `"${process.execPath}" "${starter}" ${count} ${megabytes}`;
  const grow = (megabytes) => `"${process.execPath}" "${GROW}" ${megabytes} "${pids}" >/dev/null 2>&1`;
  return {
    shell,
    run,
    grow,
    pids: () => pidsIn(pids),
    full: () => read(pids).split("full").length - 1,
  };
}

test("what one command leaves behind counts together, each in its own group, and two commands stay apart", { timeout: 90_000, skip: NOT_MACOS }, async (t) => {
  const [workers, jobs, apart] = [leaving("/bin/sh"), leaving("/bin/bash"), leaving("/bin/sh")];
  const cases = [
    { ...workers, count: 4, commands: [workers.run(4, 130)] },
    { ...jobs, count: 2, commands: [`set -m; ${jobs.grow(200)} & ${jobs.grow(200)} &`] },
    { ...apart, count: 2, commands: [apart.run(1, 200), apart.run(1, 200)] },
  ];
  t.after(() => {
    for (const pid of cases.flatMap((one) => one.pids()).filter(alive)) process.kill(pid, "SIGKILL");
  });
  const agents = cases.map(({ shell, commands }) => {
    const program = `for (const command of ${JSON.stringify(commands)}) require("node:child_process").spawn(${JSON.stringify(shell)}, ["-c", command], { detached: true, stdio: "ignore" }); setInterval(() => {}, 1000);`;
    return background(...asAgent(process.execPath, ["-e", program])).pid;
  });
  await waitFor(() => cases.every((one) => one.full() === one.count), "every program holding its memory, each below the limit");
  const watch = createWatch({ everyMs: 200 });
  const ended = cases.map(() => []);
  const stops = agents.map((pid, at) => watching(watch, { pid, limit: 300 << 20, ended: (one) => ended[at].push(one), blind: (why) => assert.fail(why) }));
  await waitFor(() => ended[0].length > 0 && ended[1].length > 0, "both commands ended as one each", 10_000);
  await sleep(1000);
  await Promise.all(stops.map((stop) => stop()));
  assert.deepEqual(ended.map((list) => list.length), [1, 1, 0]);
  await waitFor(() => !cases.slice(0, 2).flatMap((one) => one.pids()).some(alive), "all of each command gone", 5000);
  assert.deepEqual(cases[2].pids().map(alive), [true, true]);
});

test("programs with one starter count together, its own starter is remembered, and the system's is nobody's", async () => {
  const [agent, shell, middle, first, second, third, fourth, served, other] = Array.from({ length: 9 }, sleeper);
  const program = (pid, id, starter, bytes, ppid = 1) => ({ pid, ppid, pgid: pid, start: 6, bytes, id, starter, owner: agent });
  const self = { pid: agent, ppid: 1, pgid: agent, start: 5, bytes: 500, id: 10, starter: 2 };
  const found = await watched((at) => [
    self,
    ...(at === 0 ? [program(shell, 20, 10, 1, agent), program(middle, 30, 20, 1, shell)] : [program(first, 31, 20, 60), program(second, 32, 30, 60), program(third, 40, 30, 10)]),
    program(served, 50, 1, 60),
    program(fourth, 60, 1, 60),
    program(other, 70, 10, 60, agent),
  ], { agent, forMs: 200 });
  assert.deepEqual([...new Set(found.ended.map((one) => one.bytes))], [130]);
  await waitFor(() => ![first, second, third].some(alive), "the three of one command ended", 5000);
  assert.deepEqual([agent, served, fourth, other].map(alive), [true, true, true, true]);
});

test("programs whose starter's id is lost still count together by their session, not by the agent's", async () => {
  const [agent, first, second, third, fourth] = Array.from({ length: 5 }, sleeper);
  const program = (pid, sid, bytes) => ({ pid, ppid: 1, pgid: pid, sid, start: 6, bytes, starter: 1, owner: agent });
  const self = { pid: agent, ppid: 1, pgid: agent, sid: agent, start: 5, bytes: 500, starter: 2 };
  const found = await watched(() => [self, program(first, 900, 60), program(second, 900, 60), program(third, agent, 70), program(fourth, agent, 70)], { agent });
  assert.deepEqual([...new Set(found.ended.map((one) => one.bytes))], [120]);
  await waitFor(() => ![first, second].some(alive), "the two of one session ended", 5000);
  assert.deepEqual([agent, third, fourth].map(alive), [true, true, true]);
});

test("an agent started through the launcher keeps its number, arguments, folder, signals and locale", () => {
  const folder = realpathSync(tempDir("launch-"));
  const script = 'yes | head -n1 >/dev/null; printf "%s|%s|%s|%s|%s" "$$" "${PIPESTATUS[0]}" "$1" "$PWD" "${LC_CTYPE-unset}"';
  for (const [env, locale] of [[{ PATH: process.env.PATH }, "unset"], [{ PATH: process.env.PATH, LC_CTYPE: "C" }, "C"]]) {
    const done = spawnSync(...asAgent("/bin/bash", ["-c", script, "bash", "ü — 漢"], env), { cwd: folder, env, encoding: "utf8" });
    assert.equal(done.stdout, `${done.pid}|141|ü — 漢|${folder}|${locale}`);
  }
});

test("an agent that stops waits for the look that is running, and looks never overlap", async () => {
  const [first, second, command] = [sleeper(), sleeper(), sleeper()];
  let running = 0;
  let most = 0;
  const reader = () => ({
    look: async () => {
      most = Math.max(most, ++running);
      await sleep(100);
      running -= 1;
      return [row(first, 1, 500), row(second, 1, 500), row(command, first, 500)];
    },
    argv: async () => ["hog"],
    close: async () => {},
  });
  const watch = createWatch({ reader, everyMs: 10 });
  const quiet = { limit: 10_000, ended: () => {}, blind: () => {} };
  const stops = [first, second].map((pid) => watching(watch, { ...quiet, pid }));
  await sleep(50);
  assert.equal(running, 1);
  await stops[0]();
  assert.equal(running, 0);
  await sleep(50);
  const stopped = stops[1]();
  const again = watching(watch, { ...quiet, pid: first });
  await sleep(300);
  await stopped;
  await again();
  assert.equal(most, 1);
});

test("when the memory cannot be read nothing is ended and it is said once", async () => {
  const [agent, command] = [sleeper(), sleeper()];
  const unread = [() => Promise.reject(new Error("no reader")), () => [row(agent, 1, null), row(command, agent, null)]];
  for (const tables of unread) {
    const found = await watched(tables, { agent });
    assert.ok(found.looks > 3);
    assert.equal(found.blind.length, 1);
    assert.equal(found.ended.length, 0);
  }
  assert.equal(alive(command), true);
});

test("six agents at work are read with one look, not six", async () => {
  const agents = [1, 2, 3, 4, 5, 6].map(sleeper);
  const made = madeUp(() => agents.map((pid) => row(pid, 1, 500)));
  const watch = createWatch({ reader: made.reader, everyMs: 50 });
  const stops = agents.map((pid) => watching(watch, { pid, limit: 100, ended: () => {}, blind: () => {} }));
  await sleep(500);
  await Promise.all(stops.map((stop) => stop()));
  assert.ok(made.looks() > 0 && made.looks() <= 11, `${made.looks()} looks`);
});

test("a command line is shown with its program, flags and files, and with no value that could be a key", () => {
  const holding = [
    ["curl", "-H", `Authorization: token ghp_${"a1".repeat(18)}`],
    ["curl", "--api-key", "abc123"],
    ["curl", "https://me:hunter2@host/x"],
    ["curl", "-u", "me:hunter2"],
    ["curl", "https://x/?key=abc123"],
    ["tool", "--pass", "hunter2"],
    ["node", "x.js", "DB_PASS=hunter2"],
    ["tool", "--auth", "abc123"],
    ["tool", "--credential", "abc123"],
    ["redis-cli", "-a", "hunter2"],
    ["openssl", "-passin", "pass:hunter2"],
    ["mysql", "-phunter2"],
    ["sshpass", "-p", "hunter2", "ssh", "host"],
    ["tool", "/hunter2", "hunter2"],
    ["curl -u me:hunter2 https://host"],
  ];
  for (const argv of holding) assert.doesNotMatch(shownCommand(argv), /abc123|hunter2|ghp_/, argv.join(" "));
  assert.equal(shownCommand(["/usr/bin/grep", "-r", "token", GROW]), `grep -r … ${GROW}`);
  assert.equal(shownCommand(["node", "--test", "orchestrator/test/x.test.mjs"]), "node --test orchestrator/test/x.test.mjs");
  assert.equal(shownCommand(["redis-cli", "-a", "hunter2", "get", "x"]), "redis-cli -a …");
  assert.equal(shownCommand(["tool", `/tmp/ghp_${"a1".repeat(18)}.json`]), "tool …");
});
