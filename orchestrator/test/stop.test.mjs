import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parentOf } from "../lib/proc.mjs";
import { alive } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "../orchestrator.mjs");
const HANG = `node ${join(here, "hang.mjs")}`;
const ID = "T-1";
const BRANCH = `agent/${ID}`;
const PASS = { result: passing("looked fine") };
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const STUCK = { hang: true };
const HALF = { write: { "half.txt": "half done\n" }, hang: true };
const SIDE_BY_SIDE = { ACHENTIC_PARALLEL: "2" };
const LIMIT_MS = 60_000;

const started = [];

after(() => {
  for (const pid of started.flatMap((find) => find())) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {}
  }
});

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const linesOf = (file) => read(file).split("\n").filter(Boolean);

async function until(holds, what, limitMs = LIMIT_MS) {
  for (const end = Date.now() + limitMs; !holds(); ) {
    if (Date.now() > end) assert.fail(`never happened: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

const checkedBy = (script) => ({ "scripts/check.sh": script, ".gitignore": ".verify-evidence/\n" });

function project(plan, { env = {}, files = {}, name = "app", shared = tempDir("stop-") } = {}) {
  const root = tempDir("stop-app-");
  const repo = join(root, name);
  const home = join(shared, "home");
  const tries = join(shared, "tries");
  const planFile = join(root, "plan.json");
  const plans = Array.isArray(plan) ? { [BRANCH]: plan } : plan;
  const tickets = Object.fromEntries(Object.keys(plans).map((branch) => [`tickets/ready/${branch.slice(6)}.md`, `# ${branch.slice(6)}\n`]));
  const content = { "scripts/gates.sh": "test ! -e bad\n", "package.json": '{"scripts":{"gates":"sh scripts/gates.sh"}}\n', ...tickets, ...files };
  for (const [path, text] of Object.entries(content)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  mkdirSync(home, { recursive: true });
  mkdirSync(tries, { recursive: true });
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  writeFileSync(planFile, JSON.stringify(plans));
  const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("ACHENTIC_")));
  const settings = {
    ...clean,
    ACHENTIC_HOME: home,
    ACHENTIC_BASE: "main",
    ACHENTIC_CLAUDE_BIN: join(here, "fake-claude.mjs"),
    ACHENTIC_MIN_FREE_GB: "0.001",
    ACHENTIC_TIDY_DOCKER: "off",
    CLAUDE_CODE_TMPDIR: tries,
    FAKE_PLAN: planFile,
    ...env,
  };
  const state = join(home, name);
  const pids = () => linesOf(`${planFile}.pids`).flatMap((line) => line.split(" ").map(Number));
  const strays = () => linesOf(`${planFile}.strays`).map(Number);
  started.push(pids, strays);
  const run = (options = {}) => {
    const child = spawn(process.execPath, [CLI, "run", "--repo", repo], { env: settings, stdio: "ignore", ...options });
    started.push(() => (child.exitCode === null && child.signalCode === null ? [child.pid] : []));
    const ended = new Promise((resolve) => child.once("exit", (code, signal) => resolve(code ?? signal)));
    return { child, ended };
  };
  return {
    shared,
    settings,
    repo,
    tries,
    planFile,
    pids,
    strays,
    seen: () => linesOf(`${planFile}.seen`),
    run,
    state,
    lock: join(state, "lock"),
    saved: () => JSON.parse(read(join(state, "state.json"))),
    save: (data) => {
      mkdirSync(state, { recursive: true });
      writeFileSync(join(state, "state.json"), JSON.stringify(data));
    },
    decisions: () => (existsSync(join(state, "decisions")) ? readdirSync(join(state, "decisions")).map((file) => JSON.parse(read(join(state, "decisions", file)))) : []),
    log: () => linesOf(join(state, "orchestrator.log")),
    calls: () => linesOf(`${planFile}.calls`).map((line) => JSON.parse(line)),
    async hanging(count = 1) {
      const going = run();
      await until(() => pids().length >= count * 2, "the stand-in agent and its child are up");
      return going;
    },
  };
}

async function stopped(app, signal = "SIGTERM", count = 1) {
  const { child, ended } = await app.hanging(count);
  child.kill(signal);
  assert.equal(await ended, 0);
}

function assertHome(app) {
  assert.equal(git(app.repo, "branch", "--show-current"), "main");
  assert.equal(git(app.repo, "status", "--porcelain"), "");
  assert.equal(git(app.repo, "stash", "list"), "");
  assert.equal(git(app.repo, "worktree", "list").split("\n").length, 1);
}

const DOCS = { "scripts/docs-standard.json": "{}\n", "scripts/check-docs.mjs": "\n" };
const COMMANDS = [
  ["builder", "SIGINT", [STUCK], {}],
  ["reviewer", "SIGTERM", [GOOD, STUCK], {}],
  ["documentation writer", "SIGINT", [GOOD, STUCK], { files: DOCS }],
  ["gates", "SIGTERM", [GOOD], { env: { ACHENTIC_GATES: HANG } }],
  ["project check", "SIGINT", [GOOD], { env: { ACHENTIC_CHECK: HANG } }],
];

for (const [name, signal, plan, extra] of COMMANDS) {
  test(`stop 1: ${signal} ends the ${name} and the detached child it started, though both ignore SIGTERM`, async () => {
    const app = project(plan, extra);
    const { child, ended } = await app.hanging();
    assert.equal(app.pids().filter(alive).length, 2);
    child.kill(signal);
    const code = await ended;
    await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive", 20_000);
    assert.equal(code, 0);
  });
}

test("stop 1: a run started by a service, whose PATH lacks /usr/sbin, ends its agents all the same", async () => {
  const app = project([STUCK], { env: { PATH: `${dirname(process.execPath)}:/usr/bin:/bin` } });
  await stopped(app);
  await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive", 20_000);
});

test("stop 1: a process the builder left behind in its temporary folder or its checkout, its parent gone, ends too", async () => {
  const app = project([{ leftover: true, hang: true }]);
  const { child, ended } = app.run();
  await until(() => app.pids().length >= 4, "the stand-in agent, its child and both leftovers are up");
  child.kill("SIGTERM");
  assert.equal(await ended, 0);
  await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive", 20_000);
});

test("stop 1: while one ticket's commit hook hangs, the other ticket's agent and the hook are still gone within ten seconds", async () => {
  const app = project({ [BRANCH]: [GOOD, PASS, GOOD, PASS], "agent/T-2": [STUCK, GOOD, PASS] }, { env: { ...SIDE_BY_SIDE, ACHENTIC_DAILY_CAP: "10" } });
  const hook = join(app.repo, ".git/hooks/pre-commit");
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\n[ -d docs/work/${ID}/4-test ] || exit 0\nexec ${HANG}\n`);
  chmodSync(hook, 0o755);
  const { child, ended } = await app.hanging(2);
  child.kill("SIGTERM");
  await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive after ten seconds", 10_000);
  assert.equal(await ended, 1);
  rmSync(hook);
  assert.equal(await app.run().ended, 0);
  assert.deepEqual([app.saved().tickets[ID].status, app.saved().tickets["T-2"].status], ["review", "review"]);
  assertHome(app);
});

test("a run that dies on its own git error does not try the ticket again by itself", async () => {
  const app = project([GOOD, PASS]);
  const hook = join(app.repo, ".git/hooks/pre-commit");
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\n[ ! -d docs/work/${ID}/4-test ]\n`);
  chmodSync(hook, 0o755);
  assert.equal(await app.run().ended, 1);
  rmSync(hook);
  const calls = app.calls().length;
  assert.equal(await app.run().ended, 0);
  assert.equal(app.calls().length, calls);
  assert.equal(app.saved().tickets[ID].status, "blocked");
});

test("stop 2: the ticket is saved as resume with its branch, its unfinished file is a commit there and nothing is stashed", async () => {
  const app = project([HALF]);
  await stopped(app);
  const { status, branch, reason, kept, attempts } = app.saved().tickets[ID];
  assert.deepEqual({ status, branch, reason, attempts }, { status: "resume", branch: BRANCH, reason: "The run was stopped", attempts: 0 });
  assert.equal(kept, git(app.repo, "rev-parse", BRANCH));
  assert.equal(git(app.repo, "show", `${BRANCH}:half.txt`), "half done");
  assert.deepEqual(app.saved().working, {});
  assertHome(app);
});

test("stop 2: two tickets built side by side are both saved, each with its own unfinished file", async () => {
  const other = { write: { "other.txt": "also half\n" }, hang: true };
  const app = project({ [BRANCH]: [HALF], "agent/T-2": [other] }, { env: { ...SIDE_BY_SIDE, ACHENTIC_STOP_LIMIT_MS: "120000" } });
  await stopped(app, "SIGINT", 2);
  const { tickets } = app.saved();
  assert.deepEqual([tickets[ID].status, tickets["T-2"].status], ["resume", "resume"]);
  assert.equal(git(app.repo, "show", `${BRANCH}:half.txt`), "half done");
  assert.equal(git(app.repo, "show", "agent/T-2:other.txt"), "also half");
  assert.deepEqual(app.pids().filter(alive), []);
  assertHome(app);
});

test("ticket step 6: a run stopped during an extra round continues that round, and the other ticket stays merged", async () => {
  const first = [{ write: { "shared.txt": "from one\n" }, commit: true }, PASS];
  const resolved = { write: { "shared.txt": "from one\nfrom two\n" }, merge: "main", commit: true };
  const second = [{ write: { "shared.txt": "from two\n" }, commit: true, waitMs: 3000 }, PASS, HALF, resolved, PASS];
  const app = project({ [BRANCH]: first, "agent/T-2": second }, { env: { ...SIDE_BY_SIDE, ACHENTIC_AUTO_MERGE: "1" } });
  await stopped(app);
  const { tickets } = app.saved();
  assert.deepEqual([tickets[ID].status, tickets["T-2"].status], ["merged", "resume"]);
  assert.match(tickets["T-2"].finding, /conflicts with it/);
  assert.equal(git(app.repo, "show", "agent/T-2:half.txt"), "half done");
  assert.equal(await app.run().ended, 0);
  assert.equal(app.saved().tickets["T-2"].status, "merged");
  assert.equal(git(app.repo, "show", "main:shared.txt"), "from one\nfrom two");
});

test("a run replaces orchestrator.json whole, so mission control never reads half of it", async () => {
  const app = project([GOOD, PASS]);
  const file = join(app.state, "orchestrator.json");
  mkdirSync(app.state, { recursive: true });
  writeFileSync(file, "{}\n");
  linkSync(file, `${file}.before`);
  assert.equal(await app.run().ended, 0);
  assert.equal(read(`${file}.before`), "{}\n");
  assert.equal(JSON.parse(read(file)).base, "main");
});

test("stop 2: after a clean stop, a file the owner then writes in the checkout is left where it is by the next run", async () => {
  const app = project([HALF]);
  await stopped(app);
  writeFileSync(join(app.repo, "owner.txt"), "mine\n");
  assert.equal(await app.run().ended, 0);
  assert.equal(read(join(app.repo, "owner.txt")), "mine\n");
  assert.equal(git(app.repo, "stash", "list"), "");
});

test("stop 3: the next run continues on the branch with the kept work, and the try that was cut off is not counted", async () => {
  const bad = { write: { bad: "x" }, commit: true };
  const app = project([bad, HALF, { remove: ["bad"], commit: true }, PASS], { env: { ACHENTIC_MAX_ATTEMPTS: "2" } });
  await stopped(app);
  const { attempts, session, finding } = app.saved().tickets[ID];
  assert.deepEqual({ attempts, session }, { attempts: 1, session: "session-1" });
  assert.match(finding, /^Gates /);
  assert.equal(await app.run().ended, 0);
  assert.doesNotMatch(app.log().join("\n"), /Branch already exists/);
  assert.equal(app.saved().tickets[ID].status, "review");
  assert.equal(app.saved().tickets[ID].attempts, 2);
  assert.equal(git(app.repo, "show", `${BRANCH}:half.txt`), "half done");
  assertHome(app);
});

for (const [mode, env] of [["alone", {}], ["side by side", SIDE_BY_SIDE]]) {
  test(`stop 4: a ticket in its first try, which has no record yet, continues at the next run (${mode})`, async () => {
    const app = project([HALF, GOOD, PASS], { env });
    const { child, ended } = await app.hanging();
    assert.equal(app.saved().tickets[ID], undefined);
    child.kill("SIGTERM");
    await ended;
    assert.equal(await app.run().ended, 0);
    assert.doesNotMatch(app.log().join("\n"), /Branch already exists/);
    assert.equal(app.saved().tickets[ID].status, "review");
    assert.equal(app.saved().tickets[ID].attempts, 1);
    assert.equal(git(app.repo, "show", `${BRANCH}:half.txt`), "half done");
    assertHome(app);
  });
}

function assertNoFailure(app) {
  assert.doesNotMatch(app.log().join("\n"), /blocked|failed|sent back/i);
  assert.equal(app.log().filter((line) => line.includes(`${ID}: stopped, its work is on branch ${BRANCH} at `) && line.includes("continues at the next run")).length, 1);
  assert.equal(app.saved().tickets[ID].finding, undefined);
}

test("stop 5: a stopped builder is not taken for a failure, and one log line says where its work is", async () => {
  const app = project([HALF]);
  await stopped(app);
  assertNoFailure(app);
});

test("stop 5: after a stop during the review only the reviewer runs again", async () => {
  const app = project([GOOD, STUCK, PASS]);
  await stopped(app, "SIGINT");
  assertNoFailure(app);
  assert.equal(app.saved().tickets[ID].verifying, git(app.repo, "rev-parse", BRANCH));
  assert.equal(await app.run().ended, 0);
  assert.equal(app.calls().length, 3);
  assert.match(app.calls()[2].args.join(" "), /You are the independent verifier/);
  assert.equal(app.saved().tickets[ID].status, "review");
});

test("stop 5: Ctrl-C while git is working does not break that git command and block the ticket", async () => {
  const app = project([GOOD, PASS], { env: SIDE_BY_SIDE });
  const hook = join(app.repo, ".git/hooks/pre-commit");
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\n[ -d docs/work/${ID}/4-test ] || exit 0\n: > "$FAKE_PLAN.inside"\nwhile [ ! -e "$FAKE_PLAN.go" ]; do sleep 0.1; done\n`);
  chmodSync(hook, 0o755);
  const { child, ended } = app.run({ detached: true });
  await until(() => existsSync(`${app.planFile}.inside`), "the orchestrator's own commit is under way");
  process.kill(-child.pid, "SIGINT");
  writeFileSync(`${app.planFile}.go`, "");
  assert.equal(await ended, 0);
  assert.doesNotMatch(app.log().join("\n"), /blocked|failed/i);
  assert.equal(app.saved().tickets[ID].status, "review");
  assertHome(app);
});

test("stop 6: a ticket whose pull request waits for GitHub is left as it is, and the next run asks GitHub again", async () => {
  const app = project([STUCK, GOOD, PASS], { env: { ACHENTIC_GH_BIN: join(tempDir("stop-gh-"), "gh") } });
  const asked = join(app.shared, "gh-calls");
  const gh = app.settings.ACHENTIC_GH_BIN;
  const answer = JSON.stringify({ number: 7, state: "OPEN", mergeable: "MERGEABLE", statusCheckRollup: [{ name: "gates", conclusion: "" }] });
  writeFileSync(gh, `#!/bin/sh\necho "$*" >> '${asked}'\necho '${answer}'\n`);
  chmodSync(gh, 0o755);
  git(app.repo, "branch", "agent/T-2");
  const waiting = { status: "merging", branch: "agent/T-2", verdict: "PASS", pr: { number: 7, url: "u" }, updatedAt: new Date().toISOString() };
  app.save({ tickets: { "T-2": waiting }, days: {} });
  await stopped(app);
  assert.deepEqual(app.saved().tickets["T-2"], waiting);
  assert.ok(!app.log().some((line) => line.includes("T-2")));
  const before = linesOf(asked).length;
  assert.equal(await app.run().ended, 0);
  assert.ok(linesOf(asked).length > before);
  assert.deepEqual(app.saved().tickets["T-2"], waiting);
  assert.equal(app.saved().tickets[ID].status, "review");
});

test("stop 7: a stop gives up the lock and leaves no scratch folder", async () => {
  const app = project([STUCK]);
  const { child, ended } = await app.hanging();
  assert.ok(existsSync(app.lock));
  assert.equal(readdirSync(app.tries).length, 1);
  child.kill("SIGTERM");
  assert.equal(await ended, 0);
  assert.ok(!existsSync(app.lock));
  assert.deepEqual(readdirSync(app.tries), []);
});

test("stop 7: a second signal ends the run at once, and the next run still continues the ticket", async () => {
  const app = project([HALF, GOOD, PASS]);
  const { child, ended } = await app.hanging();
  child.kill("SIGINT");
  child.kill("SIGTERM");
  assert.equal(await ended, 1);
  assert.ok(!existsSync(app.lock));
  await until(() => app.pids().filter(alive).length === 0, "the agents are gone");
  assert.equal(app.saved().tickets[ID], undefined);
  assert.equal(await app.run().ended, 0);
  assert.equal(app.saved().tickets[ID].status, "review");
  assert.equal(git(app.repo, "show", `${BRANCH}:half.txt`), "half done");
  assertHome(app);
});

for (const [signals, code] of [[["SIGTERM"], 0], [["SIGINT", "SIGTERM"], 1]]) {
  test(`stop 7: a git push that hangs does not hold the stop back (${signals.join(" then ")})`, async () => {
    const app = project([GOOD, PASS], { env: { ACHENTIC_PUBLISH: "outbox", ACHENTIC_GH_BIN: join(tempDir("stop-gh-"), "gh") } });
    const gh = app.settings.ACHENTIC_GH_BIN;
    writeFileSync(gh, "#!/bin/sh\necho '[]'\n");
    chmodSync(gh, 0o755);
    const origin = join(tempDir("stop-origin-"), "origin.git");
    git(app.repo, "init", "-q", "--bare", "-b", "main", origin);
    git(app.repo, "remote", "add", "origin", origin);
    git(app.repo, "push", "-q", "origin", "main");
    writeFileSync(join(app.repo, "local.txt"), "work GitHub lacks\n");
    git(app.repo, "add", "local.txt");
    git(app.repo, "commit", "-q", "-m", "work GitHub lacks");
    const hook = join(app.repo, ".git/hooks/pre-push");
    mkdirSync(dirname(hook), { recursive: true });
    writeFileSync(hook, `#!/bin/sh\nexec ${HANG}\n`);
    chmodSync(hook, 0o755);
    const { child, ended } = await app.hanging();
    for (const signal of signals) child.kill(signal);
    let result;
    ended.then((value) => (result = value));
    await until(() => result !== undefined, "the run ended", 30_000);
    assert.equal(result, code);
    await until(() => app.pids().filter(alive).length === 0, "the push and its hook are gone", 20_000);
    assert.ok(!existsSync(app.lock));
  });
}

for (const signals of [["SIGTERM"], ["SIGINT", "SIGTERM"]]) {
  test(`stop 7: a commit hook that hangs, which the run itself waits for, is ended too (${signals.join(" then ")}), and the next run does the rest`, async () => {
    const app = project([GOOD, PASS, GOOD, PASS]);
    const hook = join(app.repo, ".git/hooks/pre-commit");
    mkdirSync(dirname(hook), { recursive: true });
    writeFileSync(hook, `#!/bin/sh\n[ -d docs/work/${ID}/4-test ] || exit 0\nexec ${HANG}\n`);
    chmodSync(hook, 0o755);
    const { child, ended } = await app.hanging();
    for (const signal of signals) child.kill(signal);
    let result;
    ended.then((value) => (result = value));
    await until(() => result !== undefined, "the run ended");
    assert.equal(result, 1);
    await until(() => app.pids().filter(alive).length === 0, "the hook and its child are gone");
    assert.ok(!existsSync(app.lock));
    rmSync(hook);
    assert.equal(await app.run().ended, 0);
    assert.equal(app.saved().tickets[ID].status, "review");
    assertHome(app);
  });
}

test("stop 7: a second signal also ends what lost its parent to the first one", async () => {
  const app = project([GOOD], { files: { "scripts/gates.sh": `${HANG} &\nwait\n` } });
  const { child, ended } = await app.hanging();
  child.kill("SIGINT");
  await until(() => parentOf(app.pids()[0]) === 1, "the shell of the gates is gone, what it started is not");
  child.kill("SIGINT");
  assert.equal(await ended, 1);
  await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive", 20_000);
});

function orphanIn(dir) {
  const pid = Number(execFileSync("sh", ["-c", "sleep 300 >/dev/null 2>&1 & echo $!"], { cwd: dir, encoding: "utf8" }));
  started.push(() => [pid]);
  return pid;
}

async function killed(app) {
  const { child, ended } = await app.hanging();
  child.kill("SIGKILL");
  assert.equal(await ended, "SIGKILL");
  assert.equal(app.pids().filter(alive).length, 2);
}

for (const [mode, env] of [["alone", {}], ["side by side", SIDE_BY_SIDE]]) {
  test(`stop 8: the run after a killed one ends its agents before it builds and continues its ticket, and touches no other project (${mode})`, async () => {
    const app = project([HALF, GOOD, PASS], { env });
    const live = project([HALF], { env, name: "live-app", shared: app.shared });
    const dead = project([HALF], { env, name: "dead-app", shared: app.shared });
    const going = await live.hanging();
    await killed(dead);
    await killed(app);
    const left = app.pids();
    const bystander = orphanIn(app.repo);
    assert.equal(await app.run().ended, 0);
    assert.ok(alive(bystander), "a process started in the folder after the crash was ended");
    assert.deepEqual(left.filter(alive), [], "agents of the dead run are still alive");
    const log = app.log();
    const lastEnded = log.findLastIndex((line) => line.includes("ended pid"));
    const continued = log.findIndex((line) => line.includes(": continued"));
    assert.ok(lastEnded !== -1 && lastEnded < continued, log.join("\n"));
    assert.doesNotMatch(log.join("\n"), /Branch already exists/);
    assert.equal(app.saved().tickets[ID].status, "review");
    assert.equal(git(app.repo, "show", `${BRANCH}:half.txt`), "half done");
    assertHome(app);
    assert.equal(live.pids().filter(alive).length, 2);
    assert.equal(dead.pids().filter(alive).length, 2);
    going.child.kill("SIGTERM");
    assert.equal(await going.ended, 0);
  });
}

function hangingHook(repo, name, when) {
  const hook = join(repo, ".git/hooks", name);
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\n${when} || exit 0\nexec ${HANG}\n`);
  chmodSync(hook, 0o755);
  return hook;
}

const ENDINGS = [
  ["a second signal", ["SIGINT", "SIGTERM"], 1],
  ["SIGKILL", ["SIGKILL"], "SIGKILL"],
];

async function cutOff(app, signals, code) {
  const { child, ended } = await app.hanging();
  for (const signal of signals) child.kill(signal);
  assert.equal(await ended, code);
}

for (const [hookName, moment] of [["pre-merge-commit", "before its commit"], ["post-merge", "after its commit"]]) {
  for (const [ending, signals, code] of ENDINGS) {
    test(`stop 8: a local merge cut off ${moment} by ${ending} is put back and done by the next run`, async () => {
      const app = project([GOOD, PASS], { env: { ACHENTIC_AUTO_MERGE: "1" } });
      const hook = hangingHook(app.repo, hookName, '[ "$(git branch --show-current)" = main ]');
      await cutOff(app, signals, code);
      rmSync(hook);
      assert.equal(await app.run().ended, 0);
      await until(() => app.pids().filter(alive).length === 0, "the git command of the cut-off run and its hook are gone", 20_000);
      assert.equal(app.saved().tickets[ID].status, "merged");
      assert.equal(git(app.repo, "show", "main:feature.txt"), "x");
      assert.equal(git(app.repo, "branch", "--show-current"), "main");
      assert.equal(git(app.repo, "status", "--porcelain"), "");
    });
  }
}

test("stop 8: a merge the owner makes by hand after a run was killed mid-merge is left on main", async () => {
  const app = project([GOOD, PASS], { env: { ACHENTIC_AUTO_MERGE: "1" } });
  const hook = hangingHook(app.repo, "pre-merge-commit", '[ "$(git branch --show-current)" = main ]');
  await cutOff(app, ["SIGKILL"], "SIGKILL");
  rmSync(hook);
  for (const pid of app.pids().filter(alive)) process.kill(pid, "SIGKILL");
  await until(() => !existsSync(join(app.repo, ".git/index.lock")) || app.pids().filter(alive).length === 0, "the cut-off merge is gone");
  rmSync(join(app.repo, ".git/index.lock"), { force: true });
  git(app.repo, "reset", "-q", "--hard");
  git(app.repo, "merge", "-q", "--no-ff", "-m", "merged by hand", BRANCH);
  const byHand = git(app.repo, "rev-parse", "HEAD");
  assert.equal(await app.run().ended, 0);
  git(app.repo, "merge-base", "--is-ancestor", byHand, "main");
});

test("stop 8: a file the owner writes after a run was killed mid-merge stays in a stash, also once the ticket is merged", async () => {
  const app = project([GOOD, PASS], { env: { ACHENTIC_AUTO_MERGE: "1" } });
  const hook = hangingHook(app.repo, "pre-merge-commit", '[ "$(git branch --show-current)" = main ]');
  await cutOff(app, ["SIGKILL"], "SIGKILL");
  rmSync(hook);
  writeFileSync(join(app.repo, "owner.txt"), "mine\n");
  assert.equal(await app.run().ended, 0);
  assert.equal(app.saved().tickets[ID].status, "merged");
  assert.equal(git(app.repo, "show", "stash@{0}^3:owner.txt"), "mine");
});

test("stop 8: with publishing on, an unchecked merge is undone before GitHub's work is brought onto main", async () => {
  const check = `if [ "$(git branch --show-current)" = main ] && [ ! -e "$FAKE_PLAN.pids" ]; then exec ${HANG}; fi\n`;
  const gh = join(tempDir("stop-gh-"), "gh");
  const app = project([GOOD, PASS], { env: { ACHENTIC_AUTO_MERGE: "1", ACHENTIC_PUBLISH: "outbox", ACHENTIC_GH_BIN: gh }, files: checkedBy(check) });
  const pull = JSON.stringify([{ number: 1, state: "OPEN", isDraft: false, title: "t", body: "", url: "u", headRefOid: "x" }]);
  writeFileSync(gh, `#!/bin/sh\ncase "$1 $2" in "repo view") echo '{"url":"u"}';; "pr list") echo '${pull}';; *) echo u/1;; esac\n`);
  chmodSync(gh, 0o755);
  const origin = join(tempDir("stop-origin-"), "origin.git");
  const other = join(tempDir("stop-other-"), "clone");
  git(app.repo, "init", "-q", "--bare", "-b", "main", origin);
  git(app.repo, "remote", "add", "origin", origin);
  git(app.repo, "push", "-q", "origin", "main");
  await cutOff(app, ["SIGKILL"], "SIGKILL");
  const unchecked = git(app.repo, "rev-parse", "main");
  git(app.repo, "clone", "-q", origin, other);
  git(other, "-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "-q", "--allow-empty", "-m", "merged on GitHub");
  git(other, "push", "-q", "origin", "main");
  assert.equal(await app.run().ended, 0);
  assert.equal(spawnSync("git", ["merge-base", "--is-ancestor", unchecked, "main"], { cwd: app.repo }).status, 1, "the merge whose checks never passed is still on main");
  assert.equal(git(app.repo, "log", "--format=%s", "--grep=merged on GitHub", "main"), "merged on GitHub");
  assert.equal(git(app.repo, "show", "main:feature.txt"), "x");
  assert.equal(app.saved().tickets[ID].status, "merged");
});

test("a decision-log merge that git refuses leaves main clean, and the ticket is still built", async () => {
  const app = project([GOOD, PASS], { files: { "docs/work/OLD-1/4-test/verdict.md": "VERDICT: PASS\n" } });
  const hook = join(app.repo, ".git/hooks/pre-merge-commit");
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, "#!/bin/sh\nexit 1\n");
  chmodSync(hook, 0o755);
  assert.equal(await app.run().ended, 0);
  assert.match(app.log().join("\n"), /decision log: could not bring the merged tickets over/);
  assert.equal(app.saved().tickets[ID].status, "review");
  assert.equal(app.saved().unchecked, undefined);
  assertHome(app);
});

for (const [ending, signals, code] of ENDINGS) {
  test(`stop 8: a rebase of main onto GitHub cut off by ${ending} is put back and done by the next run`, async () => {
    const app = project([GOOD, PASS], { env: { ACHENTIC_GH_BIN: join(tempDir("stop-gh-"), "gh") } });
    const gh = app.settings.ACHENTIC_GH_BIN;
    const answer = JSON.stringify({ number: 7, state: "OPEN", mergeable: "MERGEABLE", statusCheckRollup: [{ name: "gates", conclusion: "" }] });
    writeFileSync(gh, `#!/bin/sh\necho '${answer}'\n`);
    chmodSync(gh, 0o755);
    const commit = (file, subject) => {
      writeFileSync(join(app.repo, file), `${subject}\n`);
      git(app.repo, "add", file);
      git(app.repo, "commit", "-q", "-m", subject);
    };
    const origin = join(tempDir("stop-origin-"), "origin.git");
    git(app.repo, "init", "-q", "--bare", "-b", "main", origin);
    git(app.repo, "remote", "add", "origin", origin);
    const base = git(app.repo, "rev-parse", "HEAD");
    commit("theirs.txt", "merged on GitHub");
    git(app.repo, "push", "-q", "origin", "main");
    git(app.repo, "reset", "-q", "--hard", base);
    commit("ours.txt", "filed here");
    git(app.repo, "branch", "agent/T-2");
    app.save({ tickets: { "T-2": { status: "merging", branch: "agent/T-2", verdict: "PASS", pr: { number: 7, url: "u" }, updatedAt: new Date().toISOString() } }, days: {} });
    const hook = hangingHook(app.repo, "post-checkout", "[ -d .git/rebase-merge ]");
    await cutOff(app, signals, code);
    rmSync(hook);
    assert.equal(await app.run().ended, 0);
    await until(() => app.pids().filter(alive).length === 0, "the git command of the cut-off run and its hook are gone", 20_000);
    assert.equal(app.saved().tickets[ID].status, "review");
    assert.equal(git(app.repo, "show", "main:theirs.txt"), "merged on GitHub");
    assert.equal(git(app.repo, "show", "main:ours.txt"), "filed here");
    assert.equal(git(app.repo, "branch", "--show-current"), "main");
    assert.equal(git(app.repo, "status", "--porcelain"), "");
  });
}

test("a ticket whose run was killed cannot be sent back by hand before the next run has saved its work", async () => {
  const app = project([HALF, GOOD, PASS]);
  app.save({ tickets: { [ID]: { status: "resume", branch: BRANCH, attempts: 0 } }, days: {} });
  git(app.repo, "branch", BRANCH);
  await killed(app);
  const retry = spawnSync(process.execPath, [CLI, "retry", ID, "--keep", "--note", "look again", "--repo", app.repo], { env: app.settings, encoding: "utf8" });
  assert.equal(retry.status, 1);
  assert.match(retry.stderr, /the next run/);
  assert.equal(await app.run().ended, 0);
  assert.equal(git(app.repo, "show", `${BRANCH}:half.txt`), "half done");
});

test("a stop while a merge is being checked undoes the merge, and the next run does it again", async () => {
  const check = `if [ "$(git branch --show-current)" = main ] && [ ! -e "$FAKE_PLAN.pids" ]; then exec ${HANG}; fi\n`;
  const app = project([GOOD, PASS], { env: { ACHENTIC_AUTO_MERGE: "1" }, files: checkedBy(check) });
  const before = git(app.repo, "rev-parse", "main");
  await stopped(app);
  assert.equal(git(app.repo, "rev-parse", "main"), before);
  assert.equal(app.saved().unchecked, undefined);
  assert.deepEqual(app.decisions().map(({ id, action, by }) => ({ id, action, by })), [{ id: ID, action: "merge", by: "the orchestrator (verdict PASS, auto-merge on)" }]);
  assertHome(app);
  assert.equal(await app.run().ended, 0);
  assert.equal(app.saved().tickets[ID].status, "merged");
  assert.equal(git(app.repo, "show", "main:feature.txt"), "x");
  assert.deepEqual(app.decisions(), []);
});

function heard(child) {
  let text = "";
  child.stdout.on("data", (chunk) => {
    text += chunk;
  });
  return () => text.split("\n");
}

function assertOneLineEach(lines, pids, why) {
  for (const pid of pids) {
    const about = lines.filter((line) => line.includes(`ended pid ${pid} (`));
    assert.equal(about.length, 1, `pid ${pid}:\n${lines.join("\n")}`);
    assert.match(about[0], why);
  }
}

const gone = (dir) => rmSync(dir, { recursive: true, force: true });
const readOnly = (dir) => {
  chmodSync(join(dir, "orchestrator.log"), 0o400);
  chmodSync(dir, 0o500);
};
const AGENT = [[{ leftover: true, hang: true }], {}, 4];
const LEAVE = `node --input-type=module -e 'import { leaveStray } from "${pathToFileURL(join(here, "stray.mjs")).href}"; await leaveStray(process.cwd());'\n`;
const UNUSABLE = [
  ["the state folder is gone", "SIGTERM", "an agent, its child and what it left", gone, ...AGENT],
  ["the state folder cannot be written to", "SIGINT", "an agent, its child and what it left", readOnly, ...AGENT],
  ["the state folder is gone", "SIGINT", "the gates and their child", gone, [GOOD], { env: { ACHENTIC_GATES: HANG } }, 2],
  ["the state folder is gone", "SIGTERM", "what gates that had already ended left behind", gone, [GOOD, STUCK], { files: { "scripts/gates.sh": LEAVE } }, 4],
];

for (const [how, signal, what, spoil, plan, extra, count] of UNUSABLE) {
  test(`left 1: ${signal} while ${how} still ends ${what}`, async (t) => {
    const app = project(plan, extra);
    const { child, ended } = app.run({ stdio: ["ignore", "pipe", "ignore"] });
    const said = heard(child);
    const started = () => [...app.pids(), ...app.strays()];
    await until(() => started().length >= count, "everything the run started is up");
    const up = started();
    assert.equal(up.filter(alive).length, count);
    t.diagnostic(`alive before ${signal}: ${up.join(" ")}`);
    spoil(app.state);
    t.after(() => existsSync(app.state) && chmodSync(app.state, 0o700));
    child.kill(signal);
    await ended;
    await until(() => up.filter(alive).length === 0, "nothing the run started is alive", 20_000);
    t.diagnostic(`alive after the run ended: ${up.filter(alive).join(" ") || "none"}`);
    const lines = said().filter((line) => line.includes("ended pid"));
    for (const line of lines) t.diagnostic(line);
    assertOneLineEach(lines, up, /, the run was stopped$/);
  });
}

for (const signals of [["SIGTERM"], ["SIGINT", "SIGTERM"]]) {
  test(`left 1: ${signals.join(" then ")} while the state folder is gone and nobody reads the run's output still ends everything`, async () => {
    const app = project([{ leftover: true, hang: true }]);
    const { child, ended } = app.run({ stdio: ["ignore", "pipe", "pipe"] });
    await until(() => app.pids().length >= 4, "the agent, its child and what it left are up");
    for (const stream of [child.stdout, child.stderr]) stream.destroy();
    gone(app.state);
    for (const signal of signals) child.kill(signal);
    await ended;
    await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive", 20_000);
  });
}

const BUSY = (branch) => `if [ "$(git branch --show-current)" = "${branch}" ]; then : > "$FAKE_PLAN.inside"; while [ ! -e "$FAKE_PLAN.go" ]; do sleep 0.1; done; fi\n`;

async function assertOwnLives(app) {
  const { ended } = app.run();
  await until(() => existsSync(`${app.planFile}.inside`), "the run is checking work of its own");
  const own = orphanIn(app.repo);
  await until(() => parentOf(own) === 1, "the owner's program runs on its own");
  writeFileSync(`${app.planFile}.go`, "");
  assert.equal(await ended, 0);
  assert.ok(alive(own), app.log().join("\n"));
}

test("left 4: a program the owner starts in the project's folder while a merge is checked there is not ended", async () => {
  const app = project([GOOD, PASS], { env: { ...SIDE_BY_SIDE, ACHENTIC_AUTO_MERGE: "1" }, files: checkedBy(BUSY("main")) });
  await assertOwnLives(app);
  assert.equal(app.saved().tickets[ID].status, "merged");
});

test("left 4: a program the owner starts in the project's folder while a waiting pull request is brought up to date is not ended", async () => {
  const gh = join(tempDir("stop-gh-"), "gh");
  const app = project([GOOD, PASS], { env: { ...SIDE_BY_SIDE, ACHENTIC_GH_BIN: gh }, files: { "scripts/gates.sh": BUSY("") } });
  const answer = JSON.stringify({ number: 7, state: "OPEN", mergeable: "CONFLICTING", statusCheckRollup: [] });
  writeFileSync(gh, `#!/bin/sh\necho '${answer}'\n`);
  chmodSync(gh, 0o755);
  git(app.repo, "branch", "agent/T-2");
  writeFileSync(join(app.repo, "moved.txt"), "the base moved\n");
  git(app.repo, "add", "moved.txt");
  git(app.repo, "commit", "-q", "-m", "the base moved");
  app.save({ tickets: { "T-2": { status: "merging", branch: "agent/T-2", verdict: "PASS", pr: { number: 7, url: "u" }, updatedAt: new Date().toISOString() } }, days: {} });
  await assertOwnLives(app);
});

test("left 2: the worker ending by an error of its own during a stop still ends the agents first", async () => {
  const preload = pathToFileURL(join(here, "crash-on-stop.mjs")).href;
  const app = project([{ leftover: "deaf too", hang: true }], { env: { NODE_OPTIONS: `--import=${preload}` } });
  const { child, ended } = app.run({ stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (said += chunk));
  await until(() => app.pids().length >= 6 || child.exitCode !== null, "the stand-in agent, its child and what it left are up");
  assert.equal(app.pids().length, 6, said);
  child.kill("SIGTERM");
  assert.equal(await ended, 1);
  await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive", 20_000);
  assert.match(app.log().join("\n"), /stand-in error of the worker's own/);
  assertOneLineEach(app.log(), app.pids(), /, still running as the run ended$/);
  assert.ok(!existsSync(app.lock));
});

test("left 2: a run whose worker cannot answer the stop still ends what an agent left behind", async () => {
  const app = project({ [BRANCH]: [GOOD, PASS], "agent/T-2": [{ leftover: "deaf too", hang: true }] }, { env: SIDE_BY_SIDE });
  const hook = join(app.repo, ".git/hooks/pre-commit");
  mkdirSync(dirname(hook), { recursive: true });
  writeFileSync(hook, `#!/bin/sh\n[ -d docs/work/${ID}/4-test ] || exit 0\nexec ${HANG}\n`);
  chmodSync(hook, 0o755);
  const { child, ended } = app.run();
  await until(() => app.pids().length >= 8, "the other agent, what it left and the hanging hook are up");
  child.kill("SIGTERM");
  assert.equal(await ended, 1);
  await until(() => app.pids().filter(alive).length === 0, "nothing the run started is alive", 20_000);
  assertOneLineEach(app.log(), app.pids(), /, still running as the run ended$/);
});

const LOOK_GATES = 'for p in $(cat "$FAKE_PLAN.strays" 2>/dev/null); do ! kill -0 "$p" 2>/dev/null || echo "$p" >> "$FAKE_PLAN.seen"; done\n';
const noteOf = (text) => ({ write: { [`docs/work/${ID}/4-test/documentation.md`]: text }, commit: true });

test("left 3: what a builder, a documentation writer and a reviewer leave behind is ended before the next step", async (t) => {
  const plan = [
    { ...GOOD, stray: ["temp", "checkout"], dropTemp: true },
    { result: "no\n\nVERDICT: FAIL", stray: ["temp", "checkout"] },
    { write: { "feature.txt": "y" }, commit: true },
    PASS,
    { write: { "guide.md": "# Guide\n", [`docs/work/${ID}/4-test/documentation.md`]: "one\n" }, commit: true, stray: ["temp", "checkout"] },
    { result: "PAGES: PASS" },
  ];
  const app = project(plan, { files: { ...DOCS, "scripts/gates.sh": LOOK_GATES } });
  assert.equal(await app.run().ended, 0);
  assert.equal(app.saved().tickets[ID].status, "review");
  assert.equal(app.strays().length, 12);
  t.diagnostic(`started by the three agents: ${app.strays().join(" ")}`);
  assert.deepEqual(app.seen(), [], "a later step still saw them alive");
  assert.deepEqual(app.strays().filter(alive), []);
  const lines = app.log().filter((line) => line.includes("ended pid"));
  for (const line of lines) t.diagnostic(line);
  assertOneLineEach(lines, app.strays(), /, left behind by an agent that has ended$/);
});

test("left 4: a process that was in the folder before the try is not ended", async () => {
  const app = project([GOOD, PASS]);
  const earlier = orphanIn(app.repo);
  await until(() => parentOf(earlier) === 1, "the earlier process has lost its parent");
  assert.equal(await app.run().ended, 0);
  assert.equal(app.saved().tickets[ID].status, "review");
  assert.ok(alive(earlier));
});

test("left 4: a try that ends leaves the processes of a ticket built side by side alone", async () => {
  const other = [{ leftover: true, hang: true }];
  const app = project({ [BRANCH]: [{ ...GOOD, until: "plan.json.pids", stray: ["temp"] }, PASS], "agent/T-2": other }, { env: SIDE_BY_SIDE });
  const { child, ended } = app.run();
  await until(() => app.pids().length >= 4, "the other ticket's agent and its processes are up");
  await until(() => existsSync(join(app.state, "state.json")) && app.saved().tickets[ID]?.status === "review", "the first ticket is through");
  assert.equal(app.pids().filter(alive).length, 4);
  assert.deepEqual(app.strays().filter(alive), []);
  child.kill("SIGTERM");
  assert.equal(await ended, 0);
});

test("left 4: a run leaves the processes of another project's run alone", async () => {
  const other = project([{ leftover: true, hang: true }], { name: "other-app" });
  const app = project([{ ...GOOD, stray: ["temp", "checkout"] }, PASS], { name: "this-app", shared: other.shared });
  const going = other.run();
  await until(() => other.pids().length >= 4, "the other project's agent and its processes are up");
  assert.equal(await app.run().ended, 0);
  assert.equal(other.pids().filter(alive).length, 4);
  going.child.kill("SIGTERM");
  assert.equal(await going.ended, 0);
});

const OWNERS = [
  ["from a shell that is still open", {}, (repo) => {
    const own = spawn("sleep", ["300"], { cwd: repo, stdio: "ignore" });
    started.push(() => (own.exitCode === null && own.signalCode === null ? [own.pid] : []));
    return own.pid;
  }],
  ["left running on its own, the ticket in a checkout of its own", SIDE_BY_SIDE, orphanIn],
];

for (const [how, env, open] of OWNERS) {
  test(`left 4: a program of the owner in the project's folder, started ${how}, is not ended`, async () => {
    const app = project([{ ...GOOD, until: "go" }, PASS], { env });
    const { ended } = app.run();
    await until(() => app.calls().length >= 1, "the builder is at work");
    const own = open(app.repo);
    writeFileSync(join(dirname(app.planFile), "go"), "");
    assert.equal(await ended, 0);
    assert.equal(app.saved().tickets[ID].status, "review");
    assert.ok(alive(own));
  });
}
