import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce as alertPass } from "../lib/alerts.mjs";
import { moveUp, pause, readOrder, resume } from "../lib/order.mjs";
import { parked, queue, runAll, runOnce } from "../lib/pipeline.mjs";
import { lockHeld, openState } from "../lib/state.mjs";
import { readTicketLog } from "../lib/ticketlog.mjs";
import { setLimit } from "../lib/workers.mjs";
import { pass } from "../queue.mjs";
import { tempDir } from "./temp.mjs";
import { waitFor } from "./wait-for.mjs";
import { passing } from "./passing.mjs";
import { SECTIONS, answer } from "./decided.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "../orchestrator.mjs");
const SERVICE = join(here, "../queue.mjs");
const FAKE_CLAUDE = join(here, "fake-claude.mjs");
const PASS = { result: passing("looked fine") };
const builds = (id, more = {}) => [{ write: { [`${id}.txt`]: id }, commit: true, ...more }, PASS];

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function machine(plan) {
  const top = tempDir("queue-");
  const root = join(top, "home");
  mkdirSync(root, { recursive: true });
  const planFile = join(top, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const built = () => (existsSync(`${planFile}.calls`) ? readFileSync(`${planFile}.calls`, "utf8").split("\n").slice(0, -1).map((line) => JSON.parse(line).branch) : []);
  const release = () => writeFileSync(join(top, "release"), "");
  return { top, root, planFile, built, release };
}

function file(repo, id, text) {
  writeFileSync(join(repo, `tickets/ready/${id}.md`), text);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", id);
}

function project(on, name, tickets = {}) {
  const repo = join(on.top, "repos", name);
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "true\n");
  writeFileSync(join(repo, "tickets/ready/.gitkeep"), "");
  for (const [id, text] of Object.entries(tickets)) writeFileSync(join(repo, `tickets/ready/${id}.md`), text);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const home = join(on.root, name);
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, "repo"), repo);
  const config = {
    repo, home, base: "main", gates: "sh scripts/gates.sh", claudeBin: FAKE_CLAUDE, builderModel: "sonnet", verifierModel: "opus",
    parallel: 1, portBase: 4510, portBlock: 10, dailyCap: 20, buildMaxUsd: 6, verdictMaxUsd: 4, maxAttempts: 3,
    buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, gatesTimeoutMs: 20_000, autoMerge: true, poolPollMs: 100,
  };
  return { repo, home, config, state: openState(home) };
}

const startedIn = (state) => [...readFileSync(join(state.dir, "orchestrator.log"), "utf8").matchAll(/ ([A-Z]+-\d+) [^\n]*?: started:/g)].map((match) => match[1]);

function cli(on, ...args) {
  return spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, ACHENTIC_HOME: on.root }, encoding: "utf8" });
}

test("the queue starts a run when there is work and none is at work, and does not hurry to repeat one that changed nothing", () => {
  const on = machine({});
  const app = project(on, "app");
  const started = new Map();
  const runs = [];
  let now = new Date("2027-01-01T10:00:00Z");
  const look = () => pass(on.root, started, { start: (root, one) => runs.push(one.name), now: () => now });

  assert.deepEqual(look(), []);
  file(app.repo, "T-1", "# One\n");
  assert.deepEqual(look(), ["app"]);
  assert.deepEqual(look(), []);
  now = new Date(now.getTime() + 16 * 60_000);
  assert.deepEqual(look(), ["app"]);
  now = new Date(now.getTime() + 16 * 60_000);
  app.state.lock({ run: true });
  assert.deepEqual(look(), []);
  app.state.unlock();
  pause(on.root, ["app"]);
  assert.deepEqual(look(), []);
  resume(on.root, ["app"]);
  assert.deepEqual(look(), ["app"]);
  assert.deepEqual(runs, ["app", "app", "app"]);
});

test("with the queue service running, a ticket that becomes ready is built and merged without any command", async () => {
  const on = machine({ "agent/T-1": builds("T-1") });
  const app = project(on, "app");
  writeFileSync(join(on.root, "env"), `ACHENTIC_CLAUDE_BIN=${FAKE_CLAUDE}\nFAKE_PLAN=${on.planFile}\nCLAUDE_CODE_TMPDIR=${on.top}\n`);
  const service = spawn(process.execPath, [SERVICE], { env: { ...process.env, ACHENTIC_HOME: on.root }, stdio: "ignore" });
  try {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    assert.deepEqual(on.built(), []);
    file(app.repo, "T-1", "# One\n");
    await waitFor(() => existsSync(join(app.repo, "T-1.txt")) && !lockHeld(app.home), "the ticket merged by itself", 45_000);
  } catch (error) {
    for (const name of readdirSync(app.home)) if (name.endsWith(".log")) console.log(name, readFileSync(join(app.home, name), "utf8"));
    throw error;
  } finally {
    service.kill();
  }
  assert.match(git(app.repo, "show", "main:docs/ADR.md"), /## T-1: One/);
});

test("breaking bugs start first, then moved-up tickets, then those others wait for, then the oldest", async () => {
  const ids = ["T-1", "T-2", "T-3", "T-4", "T-5"];
  const on = machine(Object.fromEntries(ids.map((id) => [`agent/${id}`, builds(id)])));
  const app = project(on, "app", {
    "T-1": "# Oldest\n",
    "T-2": "# Broken\n\nBreaking: yes\n",
    "T-3": "# Needed\n",
    "T-4": "# Needs\n\nDepends on: T-3\n",
    "T-5": "# Moved\n",
  });
  assert.deepEqual(moveUp(on.root, "app", "T-5"), ["T-5"]);
  await runAll(app.config, app.state);
  assert.deepEqual(startedIn(app.state), ["T-2", "T-5", "T-3", "T-1", "T-4"]);
});

test("a ticket that needs another is not moved up alone; both move up in the right order, and the order is still there in a new process", () => {
  const on = machine({});
  project(on, "app", { "T-1": "# One\n", "T-2": "# Two\n", "T-3": "# Three\n\nDepends on: T-2\n" });
  const refused = cli(on, "move-up", "app/T-3");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /T-3 needs T-2 first/);
  assert.deepEqual(readOrder(on.root).up, []);
  assert.equal(cli(on, "move-up", "app/T-3", "--both").status, 0);
  assert.deepEqual(readOrder(on.root).up, ["app/T-2", "app/T-3"]);
  assert.match(cli(on, "status", "--repo", join(on.top, "repos/app")).stdout, /^ready: T-2, T-1$/m);
});

test("all projects, one, several, an epic or a single ticket can be paused and resumed, each with its reason", () => {
  const on = machine({});
  const one = project(on, "one", { "T-1": "# One\n\nEpic: EP-1\n", "T-2": "# Two\n\nEpic: EP-1\n", "T-3": "# Three\n" });
  const two = project(on, "two", { "T-1": "# One\n" });
  const ready = () => [queue(one.config, one.state), queue(two.config, two.state)];
  const why = () => parked(one.config, one.state).map(({ id, why: said }) => `${id} ${said}`);

  pause(on.root, ["all"]);
  assert.deepEqual(ready(), [[], []]);
  resume(on.root, ["all"]);
  pause(on.root, ["one", "two"]);
  assert.deepEqual(ready(), [[], []]);
  assert.equal(why()[0], "T-1 Paused: this project is paused");
  resume(on.root, ["two"]);
  assert.deepEqual(ready(), [[], ["T-1"]]);
  resume(on.root, ["one"]);
  pause(on.root, ["one/EP-1"]);
  assert.deepEqual(ready(), [["T-3"], ["T-1"]]);
  assert.equal(why()[1], "T-2 Paused: its epic EP-1 is paused");
  assert.throws(() => resume(on.root, ["one/T-2"]), /its epic EP-1 is paused/);
  resume(on.root, ["one/EP-1"]);
  assert.equal(cli(on, "pause", "one/T-2").status, 0);
  assert.deepEqual(ready(), [["T-1", "T-3"], ["T-1"]]);
  assert.deepEqual(why(), ["T-2 Paused: this ticket is paused"]);
  assert.match(cli(on, "status", "--repo", one.repo).stdout, /^T-2: Paused: this ticket is paused$/m);
  assert.equal(cli(on, "resume", "all").status, 0);
  assert.deepEqual(readOrder(on.root).paused, []);
  assert.match(cli(on, "pause", "nobody").stderr, /There is no project called nobody/);
});

test("a pause lets the agent at work finish its step, keeps its work, starts nothing new, and resume goes on from there", async () => {
  const on = machine({ "agent/T-1": builds("T-1", { until: "release" }), "agent/T-2": builds("T-2") });
  const app = project(on, "app", { "T-1": "# One\n", "T-2": "# Two\n" });
  const run = runOnce(app.config, app.state);
  await waitFor(() => on.built().length === 1, "the builder at work");
  pause(on.root, ["app"]);
  on.release();
  assert.equal(await run, "held");
  assert.equal(app.state.tickets["T-1"].status, "resume");
  assert.equal(app.state.tickets["T-1"].reason, "Paused after its last step; its work is saved");
  assert.equal(git(app.repo, "show", "agent/T-1:T-1.txt"), "T-1");
  assert.equal(await runOnce(app.config, app.state), "idle");
  assert.deepEqual(on.built(), ["agent/T-1"]);
  assert.deepEqual(readTicketLog(app.home, "T-1").map((line) => line.agent ?? line.reason), ["builder", "Paused after its last step; its work is saved"]);

  resume(on.root, ["app"]);
  assert.equal(await runOnce(app.config, app.state), "merged");
  assert.deepEqual(on.built(), ["agent/T-1", "agent/T-1"]);
});

test("the places of a paused project go to the others", async () => {
  const on = machine({ "agent/B-1": builds("B-1", { until: "release" }), "agent/A-1": builds("A-1") });
  const held = project(on, "held", { "B-1": "# Held\n" });
  const other = project(on, "other", { "A-1": "# Other\n" });
  setLimit(on.root, "total", 1);
  const first = runOnce(held.config, held.state);
  await waitFor(() => on.built().includes("agent/B-1"), "the held project building");
  const second = runOnce(other.config, other.state);
  pause(on.root, ["held"]);
  on.release();
  assert.equal(await first, "held");
  assert.equal(await second, "merged");
  assert.equal(held.state.tickets["B-1"].status, "resume");
});

test("two starts at the same moment build a ticket once", async () => {
  const on = machine({ "agent/T-1": builds("T-1") });
  const app = project(on, "app", { "T-1": "# One\n" });
  const both = await Promise.all([runOnce(app.config, app.state), runOnce(app.config, openState(app.home))]);
  assert.deepEqual(both.toSorted(), ["locked", "merged"]);
  assert.deepEqual(on.built(), ["agent/T-1", "agent/T-1"]);
});

test("a breaking bug in a paused project waits, and one alert is sent for the pause", async () => {
  const on = machine({});
  const app = project(on, "app", { "T-1": "# Login is broken\n\nBreaking: yes\n", "T-2": "# Two\n" });
  const said = [];
  const config = { home: on.root, extraRepos: [], blockGraceMs: 600_000, seenFile: join(on.top, "seen.json"), ghBin: "false", maxAttempts: 3, log: (line) => said.push(line) };
  const look = async () => {
    said.length = 0;
    await alertPass(config);
    return said.filter((line) => line.startsWith("would post"));
  };
  await look();
  pause(on.root, ["app"]);
  assert.deepEqual(queue(app.config, app.state), []);
  assert.deepEqual(await look(), ["would post: Breaking bug waits: Login is broken"]);
  assert.deepEqual(await look(), []);
  resume(on.root, ["app"]);
  assert.deepEqual(await look(), []);
  pause(on.root, ["app"]);
  assert.equal((await look()).length, 1);
});

const ASKED = { result: "Nobody decided this.\n\nARCHITECT: which store?" };

test("the judge that looks again after other tickets merged can hand the architect a question", async () => {
  const [build, review] = builds("T-1");
  const decides = { when: "^# Architect", result: answer() };
  const on = machine({});
  const app = project(on, "app", { "T-1": "# One\n" });
  writeFileSync(on.planFile, JSON.stringify({ "agent/T-1": [decides, build, { ...review, theirs: [app.repo, "other.txt", "x"] }, ASKED, { result: "Followed it." }, review] }));
  await runAll({ ...app.config, parallel: 2 }, app.state);
  assert.equal(onBase(app.repo, "T-1.txt"), true);
  assert.equal(on.built().length, 6);
  assert.equal(app.state.tickets["T-1"].attempts, 1);
  assert.match(readFileSync(join(app.home, "orchestrator.log"), "utf8"), /the code changed after the verdict[\s\S]*architect · deciding: which store\?/);
});

test("a ticket that waits for the architect holds back no other ticket", async () => {
  const decides = { when: "^# Architect", result: answer(), until: "release" };
  const on = machine({ "agent/T-1": [decides, ...builds("T-1"), PASS], "agent/T-2": builds("T-2") });
  const app = project(on, "app", { "T-1": "# One\n\nArchitect: which store?\n", "T-2": "# Two\n" });
  const run = runAll({ ...app.config, parallel: 2 }, app.state);
  await waitFor(() => onBase(app.repo, "T-2.txt"), "the other ticket merged");
  assert.equal(onBase(app.repo, "T-1.txt"), false);
  on.release();
  await run;
  assert.equal(onBase(app.repo, "T-1.txt"), true);
});

const onBase = (repo, path) => spawnSync("git", ["cat-file", "-e", `main:${path}`], { cwd: repo }).status === 0;

async function passedButPaused(more = []) {
  const [build, review] = builds("T-1");
  const on = machine({ "agent/T-1": [build, { ...review, until: "release" }, ...more] });
  const app = project(on, "app", { "T-1": "# One\n" });
  const run = runOnce(app.config, app.state);
  await waitFor(() => on.built().length === 2, "the reviewer at work");
  pause(on.root, ["app"]);
  on.release();
  return { on, app, first: await run };
}

test("a breaking bug noted in the inbox of a paused project is filed without starting an agent, and the alert is sent", async () => {
  const on = machine({});
  const app = project(on, "app");
  const said = [];
  const config = { home: on.root, extraRepos: [], blockGraceMs: 600_000, seenFile: join(on.top, "seen.json"), ghBin: "false", maxAttempts: 3, log: (line) => said.push(line) };
  await alertPass(config);
  pause(on.root, ["app"]);
  mkdirSync(join(app.home, "inbox"));
  writeFileSync(join(app.home, "inbox", "bug.md"), "# Login is broken\n\nBreaking: yes\n");
  const started = [];
  pass(on.root, new Map(), { start: (root, one) => started.push(one.name) });
  assert.deepEqual(started, ["app"]);
  await runAll(app.config, app.state);
  assert.equal(parked(app.config, app.state).length, 1);
  assert.deepEqual(on.built(), []);
  said.length = 0;
  await alertPass(config);
  assert.deepEqual(said.filter((line) => line.startsWith("would post")), ["would post: Breaking bug waits: Login is broken"]);
});

test("a resume starts a run at once, also when the queue did not look between the pause and the resume", () => {
  const on = machine({});
  project(on, "app", { "T-1": "# One\n" });
  const started = new Map();
  const look = () => pass(on.root, started, { start: () => {} });
  assert.deepEqual(look(), ["app"]);
  assert.deepEqual(look(), []);
  pause(on.root, ["app"]);
  resume(on.root, ["app"]);
  assert.deepEqual(look(), ["app"]);
});

test("a pause during an arena keeps the research that was done, and resume does not ask for it again", async () => {
  const research = (name) => ({ when: `Your lens is ${name}:`, result: `${name} proposal`, session: `s-${name}`, until: "release" });
  const critique = (name) => ({ when: `still the ${name} researcher`, result: `${name} critique` });
  const opens = { when: "^# Architect", result: "RESULT: ARENA sceptic, speed: which design?" };
  const ruling = { when: "researchers of your arena have answered", result: answer(SECTIONS, "WINNER: Sceptic\nRESULT: DECIDED") };
  const on = machine({ "agent/T-1": [opens, research("Sceptic"), research("Speed"), critique("Sceptic"), critique("Speed"), ruling, ...builds("T-1")] });
  const app = project(on, "app", { "T-1": "# One\n\nArena: sceptic, speed\n" });
  const run = runOnce(app.config, app.state);
  await waitFor(() => on.built().length === 3, "both researchers at work");
  pause(on.root, ["app"]);
  on.release();
  assert.equal(await run, "held");
  resume(on.root, ["app"]);
  assert.equal(await runOnce(app.config, app.state), "merged");
  assert.equal(on.built().length, 8);
});

test("a ticket whose reviewer passes while its project is paused waits, and merges after resume without another agent", async () => {
  const { on, app, first } = await passedButPaused();
  assert.equal(first, "held");
  assert.equal(onBase(app.repo, "T-1.txt"), false);
  assert.equal(await runOnce(app.config, app.state), "idle");
  assert.deepEqual(parked(app.config, app.state), [{ id: "T-1", why: "Paused: this project is paused" }]);
  resume(on.root, ["app"]);
  assert.equal(await runOnce(app.config, app.state), "merged");
  assert.equal(onBase(app.repo, "T-1.txt"), true);
  assert.equal(on.built().length, 2);
});

test("a project paused after the judge's pass holds the documentation writer, and resume goes on with the writer without judging again", async () => {
  const [build, review] = builds("T-1");
  const note = { write: { "docs/work/T-1/4-test/documentation.md": "# Documentation\n" }, commit: true, noNotes: true };
  const on = machine({ "agent/T-1": [build, { ...review, until: "release" }, note] });
  const app = project(on, "app", { "T-1": "# One\n" });
  writeFileSync(join(app.repo, "scripts/docs-standard.json"), "{}\n");
  writeFileSync(join(app.repo, "scripts/check-docs.mjs"), "\n");
  git(app.repo, "add", "-A");
  git(app.repo, "commit", "-q", "-m", "guide pages are checked");

  const run = runOnce(app.config, app.state);
  await waitFor(() => on.built().length === 2, "the judge at work");
  pause(on.root, ["app"]);
  on.release();
  assert.equal(await run, "held");
  assert.equal(on.built().length, 2);

  resume(on.root, ["app"]);
  assert.equal(await runOnce(app.config, app.state), "merged");
  assert.equal(on.built().length, 3);
});

test("a passed ticket that no longer fits the base after a pause goes back to the builder", async () => {
  const { on, app } = await passedButPaused([{ merge: "main", write: { "T-1.txt": "both" }, commit: true }, PASS]);
  writeFileSync(join(app.repo, "T-1.txt"), "from another ticket");
  git(app.repo, "add", "-A");
  git(app.repo, "commit", "-q", "-m", "another ticket");
  resume(on.root, ["app"]);
  assert.equal(await runOnce(app.config, app.state), "merged");
  assert.equal(git(app.repo, "show", "main:T-1.txt"), "both");
});

test("the oldest is the ticket filed first, also when its number is higher, for the runs as for the list", () => {
  const on = machine({});
  const app = project(on, "app");
  for (const [id, hour] of [["T-99", "09"], ["T-98", "10"]]) {
    const date = `2027-01-01T${hour}:00:00Z`;
    writeFileSync(join(app.repo, `tickets/ready/${id}.md`), `# ${id}\n`);
    git(app.repo, "add", "-A");
    execFileSync("git", ["commit", "-q", "-m", id], { cwd: app.repo, env: { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date } });
  }
  assert.deepEqual(queue(app.config, app.state), ["T-99", "T-98"]);
});

test("resume of one project works while all are paused, and what cannot be resumed or named is refused", () => {
  const on = machine({});
  const one = project(on, "one", { "T-1": "# One\n" });
  const two = project(on, "two", { "T-1": "# One\n" });
  pause(on.root, ["all"]);
  assert.throws(() => resume(on.root, ["one/T-1"]), /all projects are paused/);
  resume(on.root, ["one"]);
  assert.deepEqual([queue(one.config, one.state), queue(two.config, two.state)], [["T-1"], []]);
  assert.throws(() => pause(on.root, [["one"]]), /Say what/);
});
