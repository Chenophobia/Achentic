import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { createMemory, createProbe, extend, pagesUsed, parts, processList, programName, readHistory, swapUsed } from "../lib/memory.mjs";
import { createMissionControl, startWatcher } from "../server.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";
import { loadPage } from "./support/dom.mjs";

const servers = [];
after(() => servers.forEach((server) => server.close()));

async function serve(config) {
  const server = createMissionControl({ home: tempDir("mc-home-"), claudeHome: "", token: "", ...config });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

const GIB = 1024 ** 3;
const reading = (extra = {}) => ({ level: "fine", used: 10 * GIB, total: 16 * GIB, swapped: GIB, cpu: 20, processes: [], ...extra });
const VM_STAT = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                    100.
Pages wired down:                             200.
Pages purgeable:                                10.
Anonymous pages:                              300.
Pages occupied by compressor:                   50.
`;

const mac = (pressure) => async (command, args) => {
  if (command === "vm_stat") return VM_STAT;
  if (command === "ps") return "  10     1    10  2048 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome\n";
  return `${pressure}\ntotal = 5120.00M  used = 4096.00M  free = 1024.00M  (encrypted)\n`;
};

test("the word is the operating system's own judgement", async () => {
  for (const [pressure, level] of [[1, "fine"], [2, "tight"], [4, "critical"], [9, null]]) {
    const found = await createProbe({ platform: "darwin", command: mac(pressure) })();
    assert.equal(found.level, level);
    assert.equal(found.swapped, 4 * GIB);
  }
});

test("the memory command is found with the short search path of a background service", async () => {
  const asked = [];
  await createProbe({ platform: "darwin", command: async (command, args) => (asked.push(command), mac(1)(command, args)) })();
  const short = ["/opt/homebrew/bin", "/usr/bin", "/bin"];
  const reachable = (command) => command.startsWith("/") || short.some((folder) => existsSync(join(folder, command)));
  if (process.platform === "darwin") assert.deepEqual(asked.filter((command) => !reachable(command)), []);
  assert.ok(asked.includes("/usr/sbin/sysctl"));
});

test("memory in use, swap and programs come from the system's tools", async () => {
  assert.equal(pagesUsed(VM_STAT), (300 - 10 + 200 + 50) * 16384);
  assert.equal(swapUsed("used = 4096.00M"), 4 * GIB);
  assert.deepEqual(processList(" 5 1 4 3 /bin/a b\nnoise\n"), [{ pid: 5, ppid: 1, pgid: 4, bytes: 3072, command: "/bin/a b" }]);
  assert.equal(programName("/Applications/Google Chrome.app/Contents/Frameworks/x/Helpers/Helper.app/Contents/MacOS/Helper"), "Google Chrome");
  assert.equal(programName("/Users/agent/.local/share/claude/versions/2.1.0"), "Claude Code");
  assert.equal(programName("/usr/local/bin/node"), "Node.js");
});

test("a system without a judgement gives memory in use and no word, and a failing ps fails nothing", async () => {
  const found = await createProbe({ platform: "linux", command: async () => Promise.reject(new Error("no ps")) })();
  assert.equal(found.level, null);
  assert.ok(found.used > 0 && found.used <= found.total);
  assert.deepEqual(found.processes, []);
  const home = tempDir("mc-home-");
  const memory = createMemory({ home, probe: async () => found });
  await memory.sample();
  assert.equal(memory.current().level, null);
  assert.equal(existsSync(join(home, "machine-history.json")), false);
});

test("builds, programs and the rest add up to the memory in use", () => {
  const processes = [
    { pid: 100, ppid: 1, bytes: 1 * GIB, command: "/usr/local/bin/node" },
    { pid: 101, ppid: 100, bytes: 2 * GIB, command: "claude" },
    { pid: 102, ppid: 101, bytes: 1 * GIB, command: "/usr/local/bin/node" },
    { pid: 200, ppid: 1, bytes: 3 * GIB, command: "/Applications/Mail.app/Contents/MacOS/Mail" },
  ];
  const found = parts(10 * GIB, processes, [{ app: "a", pid: 100 }]);
  assert.deepEqual(found.builds, [{ app: "a", bytes: 4 * GIB }]);
  assert.deepEqual(found.programs, [{ name: "Mail", bytes: 3 * GIB }]);
  assert.equal(found.rest, 3 * GIB);
  const crowded = parts(3.5 * GIB, processes, [{ app: "a", pid: 100 }]);
  const sum = crowded.builds[0].bytes + crowded.programs[0].bytes + crowded.rest;
  assert.equal(sum, 3.5 * GIB);
  assert.ok(crowded.rest >= 0 && crowded.rest < 4);
});

test("a helper whose parent has ended still counts for the build whose group it is in", async () => {
  const home = tempDir("mc-home-");
  const app = join(home, "demo");
  mkdirSync(join(app, "lock"), { recursive: true });
  writeFileSync(join(app, "repo"), tempDir("mc-repo-"));
  writeFileSync(join(app, "lock", "pid"), String(process.ppid));
  const table = [
    { pid: process.ppid, ppid: 1, pgid: process.ppid, rss: 1024, comm: "/usr/local/bin/node" },
    { pid: 900001, ppid: process.ppid, pgid: 900001, rss: 2048, comm: "claude" },
    { pid: 900002, ppid: 1, pgid: 900001, rss: 4096, comm: "/usr/local/bin/node" },
  ];
  const command = async (name, args) => {
    if (name !== "ps") return mac(1)(name, args);
    const columns = args[1].split(",").map((column) => column.slice(0, -1));
    return table.map((row) => columns.map((column) => row[column]).join(" ")).join("\n");
  };
  const memory = createMemory({ home, probe: createProbe({ platform: "darwin", command }) });
  await memory.sample();
  assert.deepEqual(memory.current().builds, [{ app: "demo", bytes: 7168 * 1024 }]);
  assert.deepEqual(memory.current().programs, []);
});

test("a running project is a build with the tickets its run is working on", async () => {
  const home = tempDir("mc-home-");
  const app = join(home, "demo");
  mkdirSync(join(app, "lock"), { recursive: true });
  writeFileSync(join(app, "repo"), tempDir("mc-repo-"));
  writeFileSync(join(app, "lock", "pid"), String(process.ppid));
  writeFileSync(join(app, "state.json"), JSON.stringify({ working: { "A-1": { run: process.ppid }, "A-2": { run: process.ppid }, "A-3": { run: 1 } } }));
  const memory = createMemory({ home, probe: async () => reading({ level: "tight", processes: [{ pid: process.ppid, ppid: 1, bytes: GIB, command: "node" }] }) });
  await memory.sample();
  const found = memory.current();
  assert.equal(found.builds[0].bytes, GIB);
  assert.equal(found.history[0].tickets, 2);
});

test("the history says when it was tight or critical and survives a restart", async () => {
  const start = Date.parse("2026-12-30T10:00:00Z");
  let spans = extend([], "fine", 0, start);
  spans = extend(spans, "tight", 3, start + 8000);
  spans = extend(spans, "tight", 7, start + 16_000);
  spans = extend(spans, "critical", 1, start + 24_000);
  spans = extend(spans, "critical", 1, start + 600_000);
  assert.deepEqual(spans.map((span) => [span.level, (Date.parse(span.to) - Date.parse(span.from)) / 1000, span.tickets]), [["fine", 8, 0], ["tight", 16, 7], ["critical", 0, 1], ["critical", 0, 1]]);

  const home = tempDir("mc-home-");
  const probe = async () => reading({ level: "critical" });
  const first = createMemory({ home, probe });
  await first.sample();
  const second = createMemory({ home, probe });
  assert.equal(second.current().history.length, 1);
  await second.sample();
  assert.equal(second.current().since, second.current().history[0].from);
  assert.equal(readHistory(join(home, "machine-history.json"), Date.now() + 25 * 3_600_000).length, 0);
});

test("the view-only copy shows the same and writes no history", async () => {
  const home = tempDir("mc-home-");
  const probe = async () => reading({ level: "tight" });
  await createMemory({ home, probe }).sample();
  const before = readFileSync(join(home, "machine-history.json"), "utf8");
  const url = await serve({ home, probe, viewOnly: true });
  await new Promise((resolve) => setTimeout(resolve, 50));
  const found = await (await fetch(`${url}/api/memory`)).json();
  assert.equal(found.level, "tight");
  assert.equal(found.history.length, 1);
  assert.equal(readFileSync(join(home, "machine-history.json"), "utf8"), before);
});

test("a server that samples the memory still starts its reader and its watcher", async () => {
  const home = tempDir("mc-home-");
  const probe = async () => reading();
  const url = await serve({ home, probe });
  assert.equal((await fetch(`${url}/api/workforce`)).status, 200);
  await startWatcher({ home, probe, viewOnly: true }).terminate();
});

test("one sampler serves every page and no request waits for a reading", async () => {
  let taken = 0;
  let release;
  const slow = new Promise((resolve) => (release = resolve));
  const url = await serve({ probe: async () => (++taken, await slow, reading()) });
  const asked = await Promise.all(Array.from({ length: 20 }, async () => (await fetch(`${url}/api/memory`, { signal: AbortSignal.timeout(2000) })).json()));
  assert.equal(taken, 1);
  assert.ok(asked.every((one) => one.age === null));
  release();
});

test("a reading of a home with projects holds nothing else up", async () => {
  const home = tempDir("mc-home-");
  for (const name of ["one", "two", "three"]) {
    const app = join(home, name);
    mkdirSync(join(app, "lock"), { recursive: true });
    writeFileSync(join(app, "repo"), tempDir("mc-repo-"));
    writeFileSync(join(app, "lock", "pid"), String(process.pid));
  }
  const bin = tempDir("slow-git-");
  writeFileSync(join(bin, "git"), "#!/bin/sh\nsleep 1\n", { mode: 0o755 });
  const path = process.env.PATH;
  process.env.PATH = `${bin}:${path}`;
  try {
    const memory = createMemory({ home, probe: async () => reading() });
    const asked = performance.now();
    await memory.sample();
    assert.ok(performance.now() - asked < 500, `held for ${Math.round(performance.now() - asked)} ms`);
    assert.deepEqual(memory.current().builds.map((build) => build.app).sort(), ["one", "three", "two"]);
  } finally {
    process.env.PATH = path;
  }
});

test("readings repeat on their own, never faster than asked, and stop with the server", async () => {
  let taken = 0;
  const memory = createMemory({ home: tempDir("mc-home-"), probe: async () => (++taken, reading()), everyMs: 40 });
  await memory.start();
  await new Promise((resolve) => setTimeout(resolve, 200));
  memory.stop();
  const stopped = taken;
  assert.ok(stopped >= 2 && stopped <= 7, `took ${stopped}`);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(taken, stopped);
  assert.ok(memory.current().age >= 0);
});

test("by default a reading is taken often enough for a fifteen second page and no oftener than the budget allows", () => {
  const source = readFileSync(new URL("../lib/memory.mjs", import.meta.url), "utf8");
  const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const every = Number(/const EVERY_MS = (\d+)/.exec(source)[1]);
  const poll = Number(/setInterval\(pollMac, (\d+)\)/.exec(page)[1]);
  assert.ok(every >= 8000 && every + poll < Number(/const MAC_STALE_MS = (\d+)/.exec(page)[1]));
});

test("a reading older than fifteen seconds loses its colour and says from when it was", () => {
  const { sandbox, S } = loadPage();
  let clock = 0;
  sandbox.performance = { now: () => clock };
  const chip = sandbox.document.querySelector("#bmac");
  for (const level of ["fine", "tight", "critical"]) {
    S.mac = { data: { ...reading({ level }), at: "2026-12-30T10:00:00.000Z", age: 6000, builds: [], programs: [], history: [], rest: 0, disk: 50 }, got: 0 };
    clock = 8999;
    sandbox.renderMac();
    assert.equal(chip.dataset.level, level);
    assert.match(chip.innerHTML, new RegExp(level));
    clock = 9001;
    sandbox.renderMac();
    assert.equal(chip.dataset.level, "none");
    assert.match(chip.innerHTML, /No reading since \d/);
    assert.doesNotMatch(chip.innerHTML, new RegExp(level));
  }
});

test("without a judgement the page shows the memory in use and no colour, and before any reading it says so", () => {
  const { sandbox, S } = loadPage();
  const chip = sandbox.document.querySelector("#bmac");
  sandbox.renderMac();
  assert.equal(chip.dataset.level, "none");
  assert.match(chip.innerHTML, /No reading/);
  S.mac = { data: { ...reading({ level: null }), at: "2026-12-30T10:00:00.000Z", age: 0 }, got: 0 };
  sandbox.renderMac();
  assert.equal(chip.dataset.level, "none");
  assert.match(chip.innerHTML, /10\.0 of 16\.0 GB/);
});
