import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { calls, nodeShim, scratch, script, shim, state } from "./scripts-harness.mjs";

const keeper = script("keep-tickets-running.sh");

function prepare(prefix) {
  const { home, bin, path } = scratch(prefix);
  nodeShim(bin);
  const repo = join(home, "work", "myapp");
  mkdirSync(repo, { recursive: true });
  const appHome = join(home, ".achentic", "myapp");
  return { home, bin, path, repo, appHome };
}

function run(env, repo) {
  return execFileSync("/bin/sh", [keeper, repo], {
    env: { USER: "t", QUICK_SECONDS: "0", POLL_SECONDS: "0", ...env },
    encoding: "utf8",
  });
}

function retries(home, id) {
  return calls(home).filter((call) => call.script.endsWith("orchestrator.mjs") && call.args[1] === "retry" && call.args[2] === id);
}

function runs(home) {
  return calls(home).filter((call) => call.script.endsWith("orchestrator.mjs") && call.args[1] === "run");
}

test("ends when nothing is left to build after a run", () => {
  const { home, path, repo, appHome } = prepare("keep-done");
  state(home, { statusScript: ["ready: APP-1", "ready: none"], runSleepMs: 10 });
  run({ HOME: home, PATH: path }, repo);
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "nothing is left to build");
  assert.equal(runs(home).length, 1);
});

test("starts a run when only the inbox holds a file", () => {
  const { home, path, repo, appHome } = prepare("keep-inbox");
  const inboxFile = join(appHome, "inbox", "note.md");
  mkdirSync(join(appHome, "inbox"), { recursive: true });
  writeFileSync(inboxFile, "do a thing\n");
  state(home, { statusScript: ["ready: none", "ready: none"], runSleepMs: 5, runRemove: [inboxFile] });
  run({ HOME: home, PATH: path }, repo);
  assert.equal(runs(home).length, 1);
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "nothing is left to build");
});

test("puts a blocked ticket back exactly once", () => {
  const { home, path, repo } = prepare("keep-blocked");
  const blocked = "ready: none\nAPP-2: blocked on agent/APP-2 — gate failed";
  state(home, { statusScript: [blocked, blocked], runSleepMs: 10 });
  run({ HOME: home, PATH: path }, repo);
  const got = retries(home, "APP-2");
  assert.equal(got.length, 1);
  assert.ok(got[0].args.includes("--keep"));
  assert.ok(got[0].args.includes("--note"));
});

test("retries a usage-limit block up to six times, not a seventh", () => {
  const { home, path, repo } = prepare("keep-limit");
  state(home, { statusScript: [], statusDefault: "ready: none\nAPP-3: blocked on agent/APP-3 — you have hit your session limit", runSleepMs: 5 });
  run({ HOME: home, PATH: path }, repo);
  assert.equal(retries(home, "APP-3").length, 6);
});

test("ends on the time limit", () => {
  const { home, path, repo, appHome } = prepare("keep-time");
  state(home, { statusScript: ["ready: APP-1"], runSleepMs: 5 });
  run({ HOME: home, PATH: path, KEEP_HOURS: "0" }, repo);
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "the time limit was reached");
  assert.equal(runs(home).length, 0);
});

test("ends when five runs in a row end at once", () => {
  const { home, path, repo, appHome } = prepare("keep-quick");
  state(home, { statusScript: [], statusDefault: "ready: APP-9", runSleepMs: 5 });
  run({ HOME: home, PATH: path, QUICK_SECONDS: "999" }, repo);
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "five runs in a row ended at once");
  assert.equal(runs(home).length, 5);
});

test("keeps trying while the disk is nearly full, so the tickets go on once there is room", () => {
  const { home, path, repo, appHome } = prepare("keep-full");
  mkdirSync(join(home, ".achentic", "alerts"), { recursive: true });
  writeFileSync(join(home, ".achentic", "alerts", "disk-space.txt"), "full\n");
  state(home, { statusScript: Array(7).fill("ready: APP-1"), statusDefault: "ready: none", runSleepMs: 5 });
  run({ HOME: home, PATH: path, QUICK_SECONDS: "90" }, repo);
  assert.equal(runs(home).length, 7);
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "nothing is left to build");
});

test("runs AFTER once at the end", () => {
  const { home, path, repo, appHome } = prepare("keep-after");
  state(home, { statusScript: ["ready: none"], runSleepMs: 5 });
  const marker = join(appHome, "after-ran");
  run({ HOME: home, PATH: path, AFTER: `: > "${marker}"`, AFTER_WAIT: "0" }, repo);
  assert.ok(existsSync(marker));
});

test("skips AFTER when night-by-hand exists", () => {
  const { home, path, repo, appHome } = prepare("keep-byhand");
  const byHand = join(appHome, "night-by-hand");
  state(home, { statusScript: ["ready: APP-9", "ready: none"], runSleepMs: 5, runWrite: byHand });
  const marker = join(appHome, "after-ran");
  run({ HOME: home, PATH: path, AFTER: `: > "${marker}"`, AFTER_WAIT: "0" }, repo);
  assert.ok(existsSync(byHand));
  assert.ok(!existsSync(marker));
});

const MERGING = "ready: none\nAPP-5: waiting for APP-4 to be merged\nAPP-4: merging in pull request #7";

test("keeps going while a ticket is merging, so the ticket that waits for it starts", () => {
  const { home, path, repo, appHome } = prepare("keep-merging");
  state(home, { statusScript: [MERGING, MERGING, "ready: APP-5"], runSleepMs: 5 });
  run({ HOME: home, PATH: path }, repo);
  assert.equal(runs(home).length, 3);
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "nothing is left to build");
});

test("waits between two looks at merging tickets as long as for a paused one, and never takes them for runs that ended at once", () => {
  const { home, bin, path, repo, appHome } = prepare("keep-merging-wait");
  const slept = join(home, "slept");
  shim(bin, "sleep", `echo "$1" >> "${slept}"\n`);
  state(home, { statusScript: Array(7).fill(MERGING), runSleepMs: 5 });
  run({ HOME: home, PATH: path, POLL_SECONDS: "", QUICK_SECONDS: "999" }, repo);
  assert.equal(runs(home).length, 7);
  assert.deepEqual(readFileSync(slept, "utf8").trim().split("\n"), Array(7).fill("300"));
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "nothing is left to build");
});

test("ends on the time limit while a ticket is still merging", () => {
  const { home, bin, path, repo, appHome } = prepare("keep-merging-time");
  const clock = join(home, "clock");
  shim(bin, "date", `[ "$1" = "+%s" ] || exec /bin/date "$@"\nn=$(( $(cat "${clock}" 2>/dev/null || echo 0) + 600 ))\necho "$n" > "${clock}"\necho "$n"\n`);
  state(home, { statusScript: [], statusDefault: MERGING, runSleepMs: 5 });
  run({ HOME: home, PATH: path, KEEP_HOURS: "1" }, repo);
  assert.ok(runs(home).length >= 1);
  assert.equal(readFileSync(join(appHome, "night-done"), "utf8").trim(), "the time limit was reached");
});
