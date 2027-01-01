import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const scriptSource = readFileSync(join(here, "../../setup/bin/update-running-copy.sh"), "utf8");

function gitEnv() {
  return {
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  };
}

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", env: { ...process.env, ...gitEnv() } }).trim();
}

function writeStandIn(dir, name, body) {
  const path = join(dir, name);
  writeFileSync(path, body);
  chmodSync(path, 0o755);
}

function fakeBin(dir) {
  writeStandIn(dir, "pgrep", "#!/bin/sh\n[ -f \"$FAKE_STATE/run-active\" ] && exit 0\nexit 1\n");
  writeStandIn(
    dir,
    "launchctl",
    "#!/bin/sh\necho \"$@\" >> \"$FAKE_STATE/launchctl.log\"\n" +
      "if [ \"$1\" = print ]; then [ -f \"$FAKE_STATE/service-loaded\" ] && exit 0; exit 1; fi\n" +
      "if [ \"$1\" = kickstart ]; then echo \"$@\" >> \"$FAKE_STATE/kickstart.log\"; fi\nexit 0\n",
  );
  writeStandIn(dir, "nc", "#!/bin/sh\n[ -f \"$FAKE_STATE/page-answers\" ] && exit 0\nexit 1\n");
}

function setup() {
  const root = tempDir("update-running-copy-");
  const home = join(root, "home");
  const bin = join(root, "bin");
  const state = join(root, "state");
  const origin = join(root, "origin.git");
  const seed = join(root, "seed");
  const work = join(root, "Achentic");
  mkdirSync(home);
  mkdirSync(bin);
  mkdirSync(state);

  git(root, "init", "-q", "--bare", "-b", "main", origin);
  git(root, "init", "-q", "-b", "main", seed);
  git(seed, "config", "user.name", "test");
  git(seed, "config", "user.email", "test@localhost");
  git(seed, "remote", "add", "origin", origin);
  mkdirSync(join(seed, "setup/bin"), { recursive: true });
  writeFileSync(join(seed, "setup/bin/update-running-copy.sh"), scriptSource);
  chmodSync(join(seed, "setup/bin/update-running-copy.sh"), 0o755);
  writeFileSync(join(seed, "README.md"), "init\n");
  git(seed, "add", "-A");
  git(seed, "commit", "-q", "-m", "init");
  git(seed, "tag", "v1.0.0");
  git(seed, "push", "-q", "origin", "main", "v1.0.0");

  git(root, "clone", "-q", origin, work);
  git(work, "config", "user.name", "test");
  git(work, "config", "user.email", "test@localhost");

  fakeBin(bin);

  const env = (extra = {}) => ({
    ...process.env,
    ...gitEnv(),
    HOME: home,
    FAKE_STATE: state,
    PATH: `${bin}:${process.env.PATH}`,
    ...extra,
  });

  const run = (extra = {}, args = ["1.1.0"]) => {
    try {
      const stdout = execFileSync("sh", [join(work, "setup/bin/update-running-copy.sh"), ...args], {
        cwd: work,
        encoding: "utf8",
        env: env(extra),
      });
      return { status: 0, stdout, stderr: "" };
    } catch (error) {
      return { status: error.status, stdout: error.stdout ?? "", stderr: error.stderr ?? "" };
    }
  };

  const pushAhead = (text) => {
    writeFileSync(join(seed, "ahead.txt"), text);
    git(seed, "add", "-A");
    git(seed, "commit", "-q", "-m", "ahead");
    git(seed, "tag", "v1.1.0");
    git(seed, "push", "-q", "origin", "main", "v1.1.0");
  };

  const touch = (name) => writeFileSync(join(state, name), "");
  const runningCopyBefore = join(home, ".achentic/Achentic/running-copy-before");
  const kickstartCount = () =>
    existsSync(join(state, "kickstart.log"))
      ? readFileSync(join(state, "kickstart.log"), "utf8").trim().split("\n").filter(Boolean).length
      : 0;

  return { root, home, work, seed, state, run, pushAhead, touch, runningCopyBefore, kickstartCount };
}

test("refuses with exit 3 while a run is active on the machine", () => {
  const s = setup();
  s.pushAhead("x");
  s.touch("run-active");
  const { status, stderr } = s.run();
  assert.equal(status, 3);
  assert.match(stderr, /a run is active/);
  assert.equal(existsSync(s.runningCopyBefore), false);
  assert.equal(git(s.work, "rev-parse", "HEAD"), git(s.work, "rev-parse", "origin/main"));
});

test("refuses with exit 3 when the working tree has changes", () => {
  const s = setup();
  s.pushAhead("x");
  writeFileSync(join(s.work, "stray.txt"), "dirty");
  const { status, stderr } = s.run();
  assert.equal(status, 3);
  assert.match(stderr, /this checkout has changes/);
  assert.equal(existsSync(s.runningCopyBefore), false);
});

test("says so and exits 0 when already on the version", () => {
  const s = setup();
  s.touch("service-loaded");
  const { status, stdout } = s.run({}, ["1.0.0"]);
  assert.equal(status, 0);
  assert.match(stdout, /already on 1\.0\.0/);
  assert.equal(existsSync(s.runningCopyBefore), false);
  assert.equal(s.kickstartCount(), 0);
});

test("goes to the released version and not to the default branch's tip, restarts and waits for the page", () => {
  const s = setup();
  const before = git(s.work, "rev-parse", "HEAD");
  s.pushAhead("x");
  const released = git(s.seed, "rev-parse", "HEAD");
  writeFileSync(join(s.seed, "later.txt"), "merged after the release");
  git(s.seed, "add", "-A");
  git(s.seed, "commit", "-q", "-m", "later");
  git(s.seed, "push", "-q", "origin", "main");
  s.touch("service-loaded");
  s.touch("page-answers");
  const { status, stdout } = s.run();
  assert.equal(status, 0);
  assert.match(stdout, /the page answers/);
  assert.equal(git(s.work, "rev-parse", "HEAD"), released);
  assert.equal(readFileSync(s.runningCopyBefore, "utf8").trim(), before);
  assert.equal(s.kickstartCount(), 4, "mission control, the watcher, the keeper of the development copies and the queue");

  const back = s.run({}, ["1.0.0", before]);
  assert.equal(back.status, 0);
  assert.equal(git(s.work, "rev-parse", "HEAD"), before);
});

test("does not restart the service when none is loaded, and still succeeds", () => {
  const s = setup();
  s.pushAhead("x");
  const target = git(s.seed, "rev-parse", "HEAD");
  s.touch("page-answers");
  const { status } = s.run();
  assert.equal(status, 0);
  assert.equal(git(s.work, "rev-parse", "HEAD"), target);
  assert.equal(s.kickstartCount(), 0);
});

test("refuses a version it does not have, and a call without one", () => {
  const s = setup();
  assert.equal(s.run({}, ["9.9.9"]).status, 2);
  assert.equal(s.run({}, []).status, 2);
  assert.equal(existsSync(s.runningCopyBefore), false);
});

test("rolls back, restarts once more and exits 1 when the page stays silent", () => {
  const s = setup();
  const before = git(s.work, "rev-parse", "HEAD");
  s.pushAhead("x");
  s.touch("service-loaded");
  const { status, stderr } = s.run({ WAIT_SECONDS: "1", WAIT_POLL_SECONDS: "0" });
  assert.equal(status, 1);
  assert.match(stderr, /the page never answered; went back/);
  assert.equal(git(s.work, "rev-parse", "HEAD"), before);
  assert.equal(git(s.work, "branch", "--show-current"), "main");
  assert.equal(readFileSync(s.runningCopyBefore, "utf8").trim(), before);
  assert.equal(s.kickstartCount(), 8);
});
