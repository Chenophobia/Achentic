import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { afterEach, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { refusal } from "../lib/development.mjs";
import { leftoversOf, reapByCwd } from "../lib/proc.mjs";
import { alive } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";

const KEEPER = join(dirname(fileURLToPath(import.meta.url)), "../development.mjs");
const SERVE = `import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
if (existsSync("broken")) { console.error("cannot start: the new state is broken"); process.exit(3); }
const version = readFileSync("version", "utf8").trim();
if (existsSync("noisy")) process.stdout.write("x".repeat(3_000_000));
appendFileSync(process.env.DEVELOPMENT_DATA + "/starts", version + "\\n");
writeFileSync(process.env.DEVELOPMENT_DATA + "/pid", String(process.pid));
createServer((_, res) => res.end(version)).listen(Number(process.env.PORT), process.env.HOST);
`;

let port;
const running = new Set();

const free = (wanted) =>
  new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(undefined));
    probe.listen(wanted, "127.0.0.1", () => {
      const found = probe.address().port;
      probe.close(() => resolve(found));
    });
  });

before(async () => {
  const given = Number(process.env.PORT);
  if (!given) port = await free(0);
  for (let at = given; given && !port && at < given + 8; at += 3) {
    if ((await free(at)) && (await free(at + 1)) && (await free(at + 2))) port = at;
  }
  assert.ok(port, "three free ports in a row");
});

afterEach(async () => {
  for (const keeper of running) await keeper.stop();
});

const env = (extra = {}) => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("ACHENTIC_"))),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@localhost",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@localhost",
  ...extra,
});

const git = (repo, ...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", env: env(), stdio: ["ignore", "pipe", "pipe"] }).trim();
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(what, check) {
  for (const end = Date.now() + 30_000; Date.now() < end; await sleep(100)) {
    const found = await check();
    if (found) return found;
  }
  throw new Error(`timed out waiting for ${what}`);
}

async function served() {
  try {
    return await (await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) })).text();
  } catch {
    return undefined;
  }
}

const serves = (version) => until(`the copy to serve ${version}`, async () => (await served()) === version);

function merge(repo, version, id, files = {}) {
  for (const [path, text] of Object.entries({ version: `${version}\n`, [`docs/work/${id}/4-test/verdict.md`]: "VERDICT: PASS\n", ...files })) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", `${id}: ${version}`);
}

function world({ settings = {} } = {}) {
  const base = tempDir("development-");
  const repo = join(base, "app");
  const home = join(base, "home");
  const dir = join(home, "app");
  const data = join(base, "data");
  mkdirSync(dir, { recursive: true });
  git(base, "init", "-q", "-b", "main", repo);
  merge(repo, "one", "APP-1", { "serve.mjs": SERVE });
  writeFileSync(join(dir, "repo"), repo);
  const file = join(dir, "development.json");
  if (settings !== null) writeFileSync(file, JSON.stringify({ command: "exec node serve.mjs", port, data, production: [join(base, "production")], ...settings }));
  const state = () => JSON.parse(read(join(dir, "development-state.json")) || "{}");
  const alert = join(home, "alerts", "app-development.txt");
  return { base, repo, home, dir, data, file, state, alert };
}

function keep({ home }, extra = {}) {
  const child = spawn(process.execPath, [KEEPER], { env: env({ ACHENTIC_HOME: home, ACHENTIC_DEVELOPMENT_SECONDS: "0.3", ACHENTIC_MIN_FREE_GB: "0.001", ...extra }), stdio: "ignore" });
  const gone = new Promise((resolve) => child.once("exit", resolve));
  const keeper = {
    child,
    async stop(signal = "SIGTERM") {
      running.delete(keeper);
      child.kill(signal);
      await gone;
    },
  };
  running.add(keeper);
  return keeper;
}

const checkouts = (world) => readdirSync(join(world.dir, "development")).filter((name) => !name.endsWith(".tmp"));

test("a project with development.json gets a copy that moves to a merge by itself, keeps its data and one checkout; one without gets nothing", async () => {
  const app = world();
  const other = join(app.home, "other");
  mkdirSync(other, { recursive: true });
  writeFileSync(join(other, "repo"), app.repo);

  keep(app);
  await serves("one");
  writeFileSync(join(app.data, "mine"), "kept");
  merge(app.repo, "two", "APP-2");
  await serves("two");
  await until("the old checkout to go", () => checkouts(app).length === 1);

  assert.equal(read(join(app.data, "mine")), "kept");
  assert.equal(app.state().ticket, "APP-2");
  assert.equal(app.state().commit, git(app.repo, "rev-parse", "main"));
  assert.match(read(join(app.dir, "development.log")), /\(APP-2\) answers; the copy now runs it/);
  assert.deepEqual(readdirSync(other), ["repo"]);
  const status = execFileSync(process.execPath, [KEEPER, "status"], { env: env({ ACHENTIC_HOME: app.home }), encoding: "utf8" });
  assert.match(status, /^app: up, at [0-9a-f]{7} \(APP-2\), http:\/\/127\.0\.0\.1:\d+, [\d.]+ GB free\n$/);
});

test("a merge made on the remote is followed although the clone's base branch has not moved", async () => {
  const app = world();
  const origin = join(app.base, "origin.git");
  const elsewhere = join(app.base, "elsewhere");
  git(app.base, "init", "-q", "--bare", "-b", "main", origin);
  git(app.repo, "remote", "add", "origin", origin);
  git(app.repo, "push", "-q", "origin", "main");
  keep(app);
  await serves("one");
  const before = git(app.repo, "rev-parse", "main", "origin/main");

  git(app.base, "clone", "-q", origin, elsewhere);
  merge(elsewhere, "two", "APP-2");
  git(elsewhere, "push", "-q", "origin", "main");

  await serves("two");
  assert.equal(git(app.repo, "rev-parse", "main", "origin/main"), before);
});

test("several merges close together are taken in one step, to the newest", async () => {
  const app = world();
  keep(app);
  await serves("one");

  git(app.repo, "switch", "-q", "-c", "later");
  for (const [version, id] of [["two", "APP-2"], ["three", "APP-3"], ["four", "APP-4"]]) merge(app.repo, version, id);
  git(app.repo, "switch", "-q", "main");
  git(app.repo, "merge", "-q", "--ff-only", "later");

  await serves("four");
  assert.equal(read(join(app.data, "starts")), "one\nfour\n");
});

test("a new state that does not start leaves the old one running at the same address and raises one alert, which a later state clears", async () => {
  const app = world();
  keep(app);
  await serves("one");

  merge(app.repo, "two", "APP-2", { broken: "" });
  await until("the alert", () => existsSync(app.alert));
  await sleep(1000);

  assert.equal(await served(), "one");
  assert.equal(app.state().up, true);
  assert.equal(app.state().ticket, "APP-1");
  assert.match(read(app.alert), /^app: the development copy did not take APP-2, and the one before it keeps running\nit ended before it answered \(exit 3\)\ncannot start: the new state is broken/);
  const log = read(join(app.dir, "development.log"));
  assert.equal(log.match(/starting /g).length, 2);
  assert.equal(log.match(/alert: app-development: app:/g).length, 1);

  rmSync(join(app.repo, "broken"));
  merge(app.repo, "three", "APP-3");
  await serves("three");
  await until("the alert to clear", () => !existsSync(app.alert));
});

test("a new state that never answers is given up after its time and the old one stays", async () => {
  const app = world({ settings: { startWithinMinutes: 0.03, command: "if [ -f silent ]; then exec sleep 60; fi; exec node serve.mjs" } });
  keep(app);
  await serves("one");

  merge(app.repo, "two", "APP-2", { silent: "" });
  await until("the alert", () => existsSync(app.alert));

  assert.match(read(app.alert), /did not answer on port \d+ within 0\.03 minutes/);
  assert.equal(await served(), "one");
});

test("a data folder that is, holds or lies inside production data is refused, also through a link", () => {
  const base = tempDir("refusal-");
  const production = join(base, "live", "data");
  mkdirSync(production, { recursive: true });
  symlinkSync(production, join(base, "link"));
  const said = (data) => refusal({ data, production: [production] }, join(base, "home"));

  for (const data of [production, join(base, "live"), join(production, "copy"), join(base, "link"), join(base, "link", "new")]) assert.match(said(data), /production data folder/, data);
  assert.equal(said(join(base, "live", "data-development")), undefined);
  assert.equal(said(join(base, "development-data")), undefined);
  assert.match(said("relative/folder"), /full paths/);
  assert.match(said(join(base, "home", "development", "data")), /inside the checkouts/);
});

test("the keeper does not start a copy on production data", async () => {
  const app = world({ settings: { data: "set below" } });
  const production = join(app.base, "production");
  writeFileSync(app.file, JSON.stringify({ command: "exec node serve.mjs", port, data: join(production, "inner"), production: [production] }));
  keep(app);

  await until("the refusal", () => app.state().note?.startsWith("refused: "));

  assert.equal(await served(), undefined);
  assert.equal(existsSync(production), false);
  assert.match(read(app.alert), /the development copy refuses to start/);
});

test("the copy comes back after a crash of its own and of the keeper, and stopping the keeper leaves no process", async () => {
  const app = world();
  const first = keep(app);
  await serves("one");
  const pid = () => Number(read(join(app.data, "pid")));

  const crashed = pid();
  process.kill(crashed, "SIGKILL");
  await until("a new process", async () => pid() !== crashed && (await served()) === "one");

  const orphan = pid();
  await first.stop("SIGKILL");
  assert.equal(alive(orphan), true);
  const second = keep(app);
  await until("the next keeper to replace it", async () => !alive(orphan) && pid() !== orphan && (await served()) === "one");

  const last = pid();
  await second.stop();
  assert.equal(alive(last), false);
  assert.equal(await served(), undefined);
  assert.equal(app.state().up, false);
});

test("what a run ends behind its agents never includes the development copy", async () => {
  const app = world();
  keep(app);
  await serves("one");
  const pid = Number(read(join(app.data, "pid")));
  const attempt = tempDir("attempt-");

  await reapByCwd(app.repo, () => {}, { graceMs: 100 });
  await reapByCwd(join(app.dir, "worktrees"), () => {}, { graceMs: 100 });
  await leftoversOf(attempt, app.repo).end(() => {});

  assert.equal(alive(pid), true);
  assert.equal(await served(), "one");
});

test("with less room than tickets need the copy stays where it is and says so", async () => {
  const app = world();
  const first = keep(app);
  await serves("one");
  await first.stop();
  merge(app.repo, "two", "APP-2");

  keep(app, { ACHENTIC_MIN_FREE_GB: "1000000000" });
  await serves("one");
  await until("the note", () => app.state().note?.startsWith("not updating: only"));
  await sleep(1000);

  assert.equal(await served(), "one");
});

test("with less room than tickets need a restarted copy still comes back at what it had", async () => {
  const app = world();
  const first = keep(app);
  await serves("one");
  await first.stop();

  keep(app, { ACHENTIC_MIN_FREE_GB: "1000000000" });
  await serves("one");
});

test("the log stays under its limit, and removing development.json takes the copy away", async () => {
  const app = world();
  merge(app.repo, "one", "APP-1", { noisy: "" });
  keep(app);
  await serves("one");
  assert.ok(statSync(join(app.dir, "development.log")).size <= 1_100_000);
  const pid = Number(read(join(app.data, "pid")));

  rmSync(app.file);
  await until("the copy to go", () => !alive(pid) && !existsSync(join(app.dir, "development-state.json")) && checkouts(app).length === 0);

  assert.equal(await served(), undefined);
  assert.equal(existsSync(app.data), true);
});
