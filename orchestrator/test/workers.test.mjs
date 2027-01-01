import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runLine } from "../lib/check.mjs";
import { alive } from "../lib/state.mjs";
import {
  MAX_TOTAL, admit, busyWorkers, dropStarts, endTicket, freeWorker, holding, isSet, portFor, readLimits, reservePort,
  setLimit, takeHelper, takeWorker, ticketSeats, workerBoard, workerStarted,
} from "../lib/workers.mjs";
import { tempDir } from "./temp.mjs";
import { waitFor } from "./wait-for.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const orchestrator = join(here, "../orchestrator.mjs");
const hook = join(here, "../lib/helper-hook.mjs");
const root = () => tempDir("workers-");
const who = (app, ticket = "T-1", pid = process.pid) => ({ app, ticket, pid });
const deadPid = () => spawnSync(process.execPath, ["-e", ""]).pid;

chmodSync(join(here, "fake-worker.mjs"), 0o755);

test("a number is saved at once and read again by whoever asks next", () => {
  const home = root();
  setLimit(home, "total", 4);
  setLimit(home, "app", 2);
  assert.deepEqual(readLimits(home), { total: 4, projects: { app: 2 } });
  assert.equal(isSet(home, "app"), true);
});

test("numbers that make no sense are refused with a plain sentence", () => {
  const home = root();
  for (const value of [-1, 1.5, NaN, "3", undefined, MAX_TOTAL + 1]) assert.throws(() => setLimit(home, "app", value), /A project's cap must be a whole number from 0 to 100\./);
  assert.throws(() => setLimit(home, "total", 101), /The total must be a whole number from 0 to 100\./);
  assert.deepEqual(readLimits(home), { total: undefined, projects: {} });
});

test("with no number set nothing is held back and the cap is the machine's setting", () => {
  const home = root();
  const dir = join(home, "app");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "orchestrator.json"), '{"parallel":2}');
  for (let n = 0; n < 9; n += 1) assert.equal(takeWorker(home, `a${n}`, who("app")), true);
  const board = workerBoard(home, [{ name: "app", dir }]);
  assert.deepEqual(board.projects, [{ name: "app", cap: 2, set: false, paused: false, working: 9 }]);
  assert.deepEqual(board.total, { value: 2, set: false, busy: 9, given: 2 });
  setLimit(home, "app", 7);
  assert.equal(workerBoard(home, [{ name: "app", dir }]).projects[0].cap, 7);
});

test("lowering the total takes no worker away, and the next step waits for a free one", () => {
  const home = root();
  setLimit(home, "total", 2);
  assert.equal(takeWorker(home, "one", who("a")), true);
  assert.equal(takeWorker(home, "two", who("b")), true);
  setLimit(home, "total", 1);
  assert.equal(busyWorkers(home), 2);
  assert.equal(takeWorker(home, "three", who("a", "T-2")), false);
  freeWorker(home, "one");
  assert.equal(takeWorker(home, "three", who("a", "T-2")), false);
  freeWorker(home, "two");
  assert.equal(takeWorker(home, "three", who("a", "T-2")), true);
});

test("a waiting step of a ticket under way comes before a new ticket", () => {
  const home = root();
  setLimit(home, "total", 1);
  assert.equal(takeWorker(home, "one", who("a")), true);
  assert.equal(takeWorker(home, "next", who("a", "T-1")), false);
  assert.deepEqual(ticketSeats(home, "a").filter((seat) => seat.waiting).map((seat) => seat.ticket), ["T-1"]);
  freeWorker(home, "one");
  assert.equal(admit(home, who("b", "B-1")), false);
  assert.equal(takeWorker(home, "next", who("a", "T-1")), true);
});

test("an admitted ticket holds its place until it has had its first worker", () => {
  const home = root();
  setLimit(home, "total", 2);
  assert.equal(admit(home, who("a", "A-1")), true);
  assert.equal(admit(home, who("a", "A-2")), true);
  assert.equal(admit(home, who("b", "B-1")), false);
});

test("zero pauses: nothing is given out until the number is raised", () => {
  const home = root();
  setLimit(home, "total", 0);
  assert.equal(admit(home, who("a")), false);
  assert.equal(takeWorker(home, "one", who("a")), false);
  setLimit(home, "total", 1);
  assert.equal(takeWorker(home, "one", who("a")), true);
});

test("projects that want the same free worker take turns", () => {
  const home = root();
  setLimit(home, "total", 1);
  takeWorker(home, "first", who("a"));
  const waiting = [["a1", "a"], ["a2", "a"], ["a3", "a"], ["b1", "b"], ["b2", "b"]];
  for (const [id, app] of waiting) assert.equal(takeWorker(home, id, who(app)), false);
  let held = "first";
  const order = [];
  for (let round = 0; round < waiting.length; round += 1) {
    freeWorker(home, held);
    held = waiting.filter(([id]) => !order.includes(id)).find(([id, app]) => takeWorker(home, id, who(app)))[0];
    order.push(held);
  }
  assert.deepEqual(order, ["b1", "a1", "b2", "a2", "a3"]);
});

test("new tickets take turns too, and a project that stops asking stops being in the way", () => {
  const home = root();
  setLimit(home, "total", 1);
  assert.equal(admit(home, who("a", "A-1")), true);
  assert.equal(admit(home, who("b", "B-1")), false);
  endTicket(home, "a", "A-1");
  assert.equal(admit(home, who("a", "A-2")), false);
  dropStarts(home, "b");
  assert.equal(admit(home, who("a", "A-2")), true);
});

test("a killed run leaves no worker used up, and its agent still counts while it lives", async () => {
  const home = root();
  setLimit(home, "total", 1);
  const dead = deadPid();
  takeWorker(home, "gone", who("a", "T-1", dead));
  assert.equal(busyWorkers(home), 0);
  const agent = spawn("sleep", ["30"], { detached: true, stdio: "ignore" });
  takeWorker(home, "orphan", who("a", "T-1", dead));
  assert.equal(busyWorkers(home), 0);
  takeWorker(home, "live", who("a", "T-1"));
  workerStarted(home, "live", agent.pid);
  const file = join(home, "workers/seats.json");
  const ledger = JSON.parse(readFileSync(file, "utf8"));
  ledger.claims.live.pid = dead;
  writeFileSync(file, JSON.stringify(ledger));
  assert.equal(busyWorkers(home), 1);
  process.kill(-agent.pid, "SIGKILL");
  await waitFor(() => !alive(-agent.pid));
  assert.equal(busyWorkers(home), 0);
});

test("two tickets never get the same ports, in any project, nor the port set aside", () => {
  const home = root();
  const port = (app, ticket, base) => portFor(home, { ...who(app, ticket), base, size: 10 });
  assert.equal(reservePort(home, { app: "x", pid: process.pid, wanted: 7159 }), 7159);
  assert.deepEqual([port("a", "A-1", 7110), port("a", "A-2", 7110), port("b", "B-1", 7110), port("c", "C-1", 7115)], [7110, 7120, 7130, 7145]);
  assert.equal(port("a", "A-3", 7150), 7160);
  assert.equal(reservePort(home, { app: "y", pid: process.ppid, wanted: 7139 }), 7140);
});

const callHook = (seat, home, input, env = {}) =>
  execFileSync(process.execPath, [hook], { input: JSON.stringify(input), encoding: "utf8", env: { ...process.env, ACHENTIC_HELPERS: "", ...env, ACHENTIC_SEAT: seat, ACHENTIC_SEAT_ROOT: home } });

test("a helper is counted, refused at once when the total is used up, and freed however it ends", () => {
  const home = root();
  setLimit(home, "total", 2);
  takeWorker(home, "seat", who("a"));
  const start = (id) => callHook("seat", home, { hook_event_name: "PreToolUse", tool_use_id: id });
  assert.equal(start("one"), "");
  assert.equal(busyWorkers(home), 2);
  const refusal = JSON.parse(start("two")).hookSpecificOutput;
  assert.equal(refusal.permissionDecision, "deny");
  assert.match(refusal.permissionDecisionReason, /total of 2 is used up.*do this work yourself/);
  callHook("seat", home, { hook_event_name: "PostToolUse", tool_use_id: "one", tool_response: {} });
  assert.equal(busyWorkers(home), 1);
  assert.equal(start("three"), "");
  callHook("seat", home, { hook_event_name: "PostToolUseFailure", tool_use_id: "three" });
  assert.equal(busyWorkers(home), 1);
  start("four");
  callHook("seat", home, { hook_event_name: "PostToolUse", tool_use_id: "four", tool_response: { status: "async_launched", agentId: "bg" } });
  assert.equal(busyWorkers(home), 2);
  callHook("seat", home, { hook_event_name: "SubagentStop", agent_id: "bg" });
  assert.equal(busyWorkers(home), 1);
  start("five");
  freeWorker(home, "seat");
  assert.equal(busyWorkers(home), 0);
  assert.equal(takeHelper(home, "seat", "six").granted, false);
});

test("a skill that runs as an agent of its own is a helper, and any other skill is not", () => {
  const home = root();
  const project = tempDir("skills-");
  for (const [name, head] of [["forked", "context: fork"], ["noted", "context: fork # an agent of its own"], ["plain", "description: x"]]) {
    mkdirSync(join(project, ".claude/skills", name), { recursive: true });
    writeFileSync(join(project, ".claude/skills", name, "SKILL.md"), `---\nname: ${name}\n${head}\n---\nbody\n`);
  }
  setLimit(home, "total", 2);
  takeWorker(home, "seat", who("a"));
  const skill = (event, id, name, tool_response) => callHook("seat", home, { hook_event_name: event, tool_name: "Skill", tool_input: { skill: name }, cwd: join(project, "moved/deeper"), tool_use_id: id, tool_response }, { CLAUDE_PROJECT_DIR: project });
  assert.equal(skill("PreToolUse", "p", "plain"), "");
  assert.equal(busyWorkers(home), 1);
  assert.equal(skill("PreToolUse", "one", "forked"), "");
  assert.equal(busyWorkers(home), 2);
  const refusal = JSON.parse(skill("PreToolUse", "two", "forked")).hookSpecificOutput;
  assert.match(refusal.permissionDecisionReason, /total of 2 is used up.*do this work yourself/);
  assert.equal(skill("PreToolUse", "three", "plain"), "");
  skill("PostToolUse", "one", "forked", { status: "forked", agentId: "x" });
  assert.equal(busyWorkers(home), 1);
  assert.equal(skill("PreToolUse", "four", "noted"), "");
  assert.equal(busyWorkers(home), 2);
  const apart = { hook_event_name: "PreToolUse", tool_name: "Skill", tool_input: { skill: "forked" }, cwd: tempDir("scratch-"), tool_use_id: "five" };
  assert.match(callHook("seat", home, apart, { CLAUDE_PROJECT_DIR: apart.cwd, ACHENTIC_ADDED_DIR: project }), /"deny"/);
});

test("a forked skill is refused under every name Claude Code runs it by", () => {
  const home = root();
  const project = tempDir("skill-names-");
  const config = tempDir("skill-config-");
  const plugin = tempDir("skill-plugin-");
  const put = (file, text) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const forked = (file, name) => put(file, `---\n${name === undefined ? "" : `name: ${name}\n`}context: fork\n---\nbody\n`);
  forked(join(project, ".claude/skills/folder/SKILL.md"), "shown");
  forked(join(project, ".claude/skills/quoted/SKILL.md"), '"in quotes" # note');
  forked(join(project, ".claude/commands/ns/cmd.md"));
  forked(join(project, ".claude/commands/a/b/deep.md"));
  forked(join(config, "skills/mine/SKILL.md"), "my-own");
  forked(join(plugin, "skills/pfolder/SKILL.md"), "pshown");
  forked(join(plugin, "commands/pns/pcmd.md"));
  put(join(config, "plugins/installed_plugins.json"), JSON.stringify({ plugins: { "plug@local": [{ installPath: plugin }] } }));
  setLimit(home, "total", 1);
  takeWorker(home, "seat", who("a"));
  const asked = (skill) => callHook("seat", home, { hook_event_name: "PreToolUse", tool_name: "Skill", tool_input: { skill }, cwd: project, tool_use_id: skill }, { CLAUDE_CONFIG_DIR: config });
  const runs = ["folder", "shown", "quoted", "in quotes", "ns:cmd", "a:b:deep", "mine", "my-own", "plug:pfolder", "pshown", "plug:pns:pcmd"];
  assert.deepEqual(runs.filter((name) => !asked(name).includes('"deny"')), []);
  assert.deepEqual(["cmd", "b:deep", "pfolder", "plug:pshown", "plug:pcmd"].filter((name) => asked(name) !== ""), []);
});

test("the plugin handed to every agent runs that hook when a helper starts and ends", () => {
  const { hooks } = JSON.parse(readFileSync(join(here, "../worker-plugin/hooks/hooks.json"), "utf8"));
  assert.deepEqual(Object.keys(hooks), ["PreToolUse", "PostToolUse", "PostToolUseFailure", "SubagentStop"]);
  for (const [entry] of Object.values(hooks)) assert.match(entry.hooks[0].command, /helper-hook\.mjs/);
  assert.equal(hooks.PreToolUse[0].matcher, "Agent|Task|Skill|Read");
});

test("no helper starts while less disk is free than the limit", () => {
  const home = root();
  assert.equal(takeWorker(home, "seat", who("app")), true);
  const ask = (minFree) => spawnSync(process.execPath, [hook], {
    env: { ...process.env, ACHENTIC_SEAT: "seat", ACHENTIC_SEAT_ROOT: home, ACHENTIC_MIN_FREE_GB: minFree },
    input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_use_id: "call" }),
    encoding: "utf8",
  }).stdout;
  assert.match(ask("1000000"), /"deny".*No helper starts while the disk is this full/);
  assert.equal(busyWorkers(home), 1);
  assert.equal(ask("0"), "");
  assert.equal(busyWorkers(home), 2);
});

test("a waiting ticket says which number or which other thing holds it", () => {
  const free = { total: 8, cap: 3, busy: 1, underWay: 1 };
  assert.equal(holding(free), "Waiting for a free place");
  assert.equal(holding({ ...free, underWay: 3 }), "Waiting: its project's cap is 3 at once");
  assert.equal(holding({ ...free, busy: 8 }), "Waiting: the total of 8 workers is used up");
  assert.equal(holding({ ...free, total: 0 }), "Paused: the total is 0");
  assert.equal(holding({ ...free, cap: 0 }), "Paused: this project's cap is 0");
  assert.equal(holding({ ...free, disk: "Only 2 GB is free." }), "Only 2 GB is free.");
  assert.equal(holding({ ...free, usageLimit: true }), "Waiting for the account's usage limit");
  assert.match(holding({ ...free, dailyLimit: 8 }), /daily limit of 8 tickets/);
});

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function project(folder, name, count) {
  const repo = join(folder, name);
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "true\n");
  for (let n = 1; n <= count; n += 1) writeFileSync(join(repo, `tickets/ready/${name.toUpperCase()}-${n}.md`), `# ${name} ${n}\n`);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  return repo;
}

function machine() {
  const folder = root();
  const home = join(folder, "home");
  const atWork = join(folder, "at-work");
  mkdirSync(atWork, { recursive: true });
  const env = {
    ...process.env,
    ACHENTIC_HOME: home,
    ACHENTIC_CLAUDE_BIN: join(here, "fake-worker.mjs"),
    ACHENTIC_PARALLEL: "1",
    ACHENTIC_DAILY_CAP: "20",
    ACHENTIC_AUTO_MERGE: "1",
    ACHENTIC_MIN_FREE_GB: "0.001",
    ACHENTIC_PORT_BASE: "7160",
    ACHENTIC_MERGE: "local",
    FAKE_AT_WORK: atWork,
    FAKE_BUILD_MS: "4000",
    FAKE_CHECK_MS: "1000",
  };
  const run = (repo) => spawn(process.execPath, [orchestrator, "run", "--all", "--repo", repo], { env, stdio: "ignore" });
  const working = () => readdirSync(atWork).filter((name) => alive(Number(name.split("-").at(-1))));
  const merged = (repo) => git(repo, "ls-tree", "--name-only", "main").split("\n").filter((name) => name.endsWith(".txt")).length;
  return { folder, home, env, run, working, merged };
}

test("two projects, one total: raised, lowered, paused, continued and one run killed", { timeout: 300_000 }, async (t) => {
  const box = machine();
  const a = project(box.folder, "a", 5);
  const b = project(box.folder, "b", 5);
  const set = (name, value) => execFileSync(process.execPath, [orchestrator, "limits", name, String(value)], { env: box.env, encoding: "utf8" });
  let limit = 4;
  let lowered = false;
  const over = [];
  const started = Date.now();
  const note = (what) => t.diagnostic(`${((Date.now() - started) / 1000).toFixed(1)}s at work ${box.working().length} of ${limit}: ${what}`);
  const sampler = setInterval(() => {
    const now = box.working().length;
    if (lowered && Math.max(now, busyWorkers(box.home)) <= limit) lowered = false;
    if (now > limit && !lowered) over.push(`${now} of ${limit}`);
  }, 50);
  mkdirSync(join(box.home, "a"), { recursive: true });
  mkdirSync(join(box.home, "b"), { recursive: true });
  writeFileSync(join(box.home, "a/repo"), a);
  writeFileSync(join(box.home, "b/repo"), b);
  writeFileSync(join(box.home, "a/orchestrator.log"), "");
  writeFileSync(join(box.home, "b/orchestrator.log"), "");
  set("total", 4);
  set("a", 2);
  set("b", 2);
  const runs = [box.run(a), box.run(b)];
  const ended = runs.map((child) => new Promise((resolve) => child.once("exit", resolve)));
  try {
    await waitFor(() => box.working().length === 4, "4 at work");
    note("started with total 4, shares 2 and 2");
    limit = 7;
    set("total", 7);
    set("a", 3);
    set("b", 4);
    const raised = Date.now();
    await waitFor(() => box.working().length >= 5, "more than 4 at work");
    note(`raised total 7, caps 3 and 4, more at work after ${Date.now() - raised} ms`);
    limit = 1;
    lowered = true;
    set("total", 1);
    note("lowered the total to 1");
    await waitFor(() => box.working().length <= 1, "the lowered total", 60_000);
    note("down to the new total, nothing was stopped");
    set("total", 0);
    limit = 0;
    lowered = true;
    note("paused");
    await waitFor(() => box.working().length === 0 && busyWorkers(box.home) === 0, "nobody at work", 60_000);
    const atPause = [box.merged(a), box.merged(b)];
    await new Promise((resolve) => setTimeout(resolve, 3000));
    assert.equal(box.working().length, 0);
    assert.deepEqual(runs.map((child) => child.exitCode), [null, null]);
    note(`quiet while paused, both runs alive, merged ${atPause}`);
    limit = 4;
    set("total", 4);
    await waitFor(() => box.working().length >= 2, "work going on after the pause");
    note("continued at total 4");
    runs[1].kill("SIGKILL");
    await ended[1];
    await waitFor(() => box.merged(a) === 5, "all 5 tickets of a merged", 120_000);
    note(`killed the run of b; a finished all 5 tickets, b had ${box.merged(b)}`);
    await ended[0];
    await waitFor(() => busyWorkers(box.home) === 0, "an empty ledger");
    note("the ledger holds no worker");
  } finally {
    clearInterval(sampler);
    for (const child of runs) child.kill("SIGKILL");
  }
  assert.deepEqual(over, []);
});

test("a cap of 0 holds the next step of a ticket under way, and raising it goes on", { timeout: 120_000 }, async () => {
  const box = machine();
  const a = project(box.folder, "a", 1);
  setLimit(box.home, "a", 1);
  const child = box.run(a);
  const ended = new Promise((resolve) => child.once("exit", resolve));
  try {
    await waitFor(() => box.working().some((name) => name.startsWith("agent-")), "the builder at work");
    setLimit(box.home, "a", 0);
    await waitFor(() => ticketSeats(box.home, "a").filter((seat) => seat.waiting).length === 1 || box.merged(a) === 1, "the next step asking for a worker");
    assert.deepEqual([box.working().length, box.merged(a), child.exitCode], [0, 0, null]);
    setLimit(box.home, "a", 1);
    await ended;
    assert.equal(box.merged(a), 1);
  } finally {
    child.kill("SIGKILL");
  }
});

test("a paused project gets no step and no helper, and stands in nobody's way", () => {
  const home = root();
  setLimit(home, "total", 3);
  takeWorker(home, "seat", who("a"));
  setLimit(home, "a", 0);
  assert.equal(takeWorker(home, "next", who("a", "T-2")), false);
  assert.deepEqual(takeHelper(home, "seat", "call"), { granted: false, total: 3, paused: true });
  assert.equal(admit(home, who("b", "B-1")), true);
  assert.equal(takeWorker(home, "other", who("b", "B-1")), true);
  assert.equal(takeWorker(home, "third", who("b", "B-2")), true);
  freeWorker(home, "other");
  setLimit(home, "a", 1);
  assert.equal(takeWorker(home, "next", who("a", "T-2")), true);
});

const seats = (home) => JSON.parse(readFileSync(join(home, "workers/seats.json"), "utf8"));

test("the port a run sets aside is not given to another project's ticket", { timeout: 60_000 }, async () => {
  const box = machine();
  const b = project(box.folder, "b", 1);
  setLimit(box.home, "total", 0);
  const child = spawn(process.execPath, [orchestrator, "run", "--all", "--repo", b], { env: { ...box.env, ACHENTIC_MC_PORT: "7179" }, stdio: "ignore" });
  const ended = new Promise((resolve) => child.once("exit", resolve));
  try {
    await waitFor(() => existsSync(join(box.home, "workers/seats.json")) && Object.values(seats(box.home).claims).some((claim) => claim.app === "b"), "the run of b asking");
    assert.equal(portFor(box.home, { ...who("a", "A-9"), base: 7170, size: 10 }), 7180);
  } finally {
    child.kill("SIGKILL");
    await ended;
  }
});

for (const [kind, start] of [
  ["agent", (home) => {
    const group = spawn("sleep", ["30"], { detached: true, stdio: "ignore" }).pid;
    takeWorker(home, "seat", who("a", "A-1"));
    workerStarted(home, "seat", group);
    return { group };
  }],
  ["gates or check", async (home) => {
    const dir = join(home, "a");
    mkdirSync(dir);
    const done = runLine({ repo: dir, home: dir, ticket: "A-1", gatesTimeoutMs: 30_000 }, "sleep 30");
    const group = () => seats(home).claims["ticket:a:A-1"].groups?.[0];
    await waitFor(group, "the command being recorded");
    return { group: group(), done };
  }],
]) {
  test(`a ticket keeps its ports after its run is killed, as long as its ${kind} lives`, async () => {
    const home = root();
    const port = (app, ticket) => portFor(home, { ...who(app, ticket), base: 7160, size: 10 });
    assert.equal(port("a", "A-1"), 7160);
    const { group, done } = await start(home);
    const ledger = seats(home);
    const dead = deadPid();
    for (const claim of Object.values(ledger.claims)) claim.pid = dead;
    writeFileSync(join(home, "workers/seats.json"), JSON.stringify(ledger));
    assert.equal(port("b", "B-1"), 7170);
    process.kill(-group, "SIGKILL");
    await done;
    await waitFor(() => !alive(-group), "the program ending");
    assert.equal(port("c", "C-1"), 7160);
  });
}

test("the command shows the numbers, sets them and refuses what makes no sense", () => {
  const box = machine();
  mkdirSync(join(box.home, "a"), { recursive: true });
  writeFileSync(join(box.home, "a/repo"), project(box.folder, "a", 1));
  writeFileSync(join(box.home, "a/orchestrator.log"), "");
  const limits = (...args) => spawnSync(process.execPath, [orchestrator, "limits", ...args], { env: box.env, encoding: "utf8" });
  assert.equal(limits().stdout, "total: not set, 0 workers in use\na: 1 tickets at once, 0 at work (not set)\n");
  assert.equal(limits("total", "0").stdout, "total: 0 of 0 workers in use, paused\na: 0 agents, 0 at work (not set), paused\n");
  assert.match(limits("a", "3").stderr, /Only 0 agents can be given out/);
  assert.equal(limits("total", "5").status, 0);
  assert.match(limits("a", "3").stdout, /a: 3 agents, 0 at work\n/);
  assert.match(limits("a", "lots").stderr, /must be a whole number from 0 to 100/);
  assert.equal(limits("total", "0").status, 0);
  assert.match(limits("nobody", "1").stderr, /There is no project called nobody/);
  assert.equal(limits("a").status, 1);
  const status = spawnSync(process.execPath, [orchestrator, "status", "--repo", join(box.folder, "a")], { env: box.env, encoding: "utf8" });
  assert.match(status.stdout, /total: 0 of 0 workers in use, paused\na: 0 agents, 0 at work, paused\n/);
  assert.ok(existsSync(join(box.home, "workers/limits.json")));
});
