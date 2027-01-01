import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resume } from "../lib/decisions.mjs";
import { runAll, runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const NOTES = { result: passing("fine, one rough edge", "PASS+NOTES") };
const FAIL = { result: "crashes on empty input\n\nVERDICT: FAIL" };
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const FIX = { write: { "fix.txt": "y" }, commit: true };
const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };
const ID = "001-thing";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, extra = {}) {
  const root = tempDir("unattended-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), extra.gatesSh ?? "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, `tickets/ready/${ID}.md`), "# Thing\n");
  for (const [name, text] of Object.entries(extra.tickets ?? {})) writeFileSync(join(repo, `tickets/ready/${name}.md`), text);
  if (extra.checkScript !== undefined) {
    writeFileSync(join(repo, "scripts/check.sh"), extra.checkScript);
    writeFileSync(join(repo, ".gitignore"), ".verify-evidence/\n");
  }
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const config = {
    repo,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    dailyCap: 8,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    pauseMs: 0,
    maxPauses: 2,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra.config,
  };
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const now = extra.now ?? (() => new Date("2026-01-01T12:00:00Z"));
  return { repo, config, state: openState(join(root, "state"), { now }), calls };
}

function promptOf(call) {
  return call[call.indexOf("-p") + 1];
}

test("auto-merge set to notes merges a PASS+NOTES by itself and says which verdict it merged", async () => {
  const { repo, config, state } = setup([GOOD, NOTES], { config: { autoMerge: "notes" } });
  assert.equal(await runOnce(config, state), "merged");
  assert.equal(state.tickets[ID].status, "merged");
  assert.match(state.tickets[ID].mergedBy, /verdict PASS\+NOTES/);
  assert.equal(git(repo, "show", "main:feature.txt"), "x");
});

test("auto-merge set to notes never merges a ticket the verifier failed", async () => {
  const { repo, config, state } = setup([GOOD, FAIL], { config: { autoMerge: "notes" } });
  assert.equal(await runOnce(config, state), "blocked");
  assert.throws(() => git(repo, "show", "main:feature.txt"));
});

test("run --all works through the queue, a ticket and then the one that waited for it", async () => {
  const tickets = { "002-next": "# Next\n\nDepends on: 001-thing\n" };
  const { repo, config, state } = setup([GOOD, NOTES, { write: { "next.txt": "z" }, commit: true }, PASS], { tickets, config: { autoMerge: "notes" } });
  assert.deepEqual(await runAll(config, state), ["merged", "merged", "idle"]);
  assert.equal(git(repo, "show", "main:next.txt"), "z");
});

test("run --all stops at the first ticket that does not merge", async () => {
  const tickets = { "002-next": "# Next\n\nDepends on: 001-thing\n" };
  const { config, state, calls } = setup([GOOD, FAIL], { tickets, config: { autoMerge: "notes" } });
  assert.deepEqual(await runAll(config, state), ["blocked"]);
  assert.equal(calls().length, 2);
});

test("the account's limit pauses the ticket without using an attempt, and it continues on its branch", async () => {
  const { repo, config, state } = setup([LIMIT, GOOD, PASS]);
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(state.tickets[ID].status, "resume");
  assert.equal(state.tickets[ID].attempts, 0);
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.tickets[ID].verdict, "PASS");
});

test("a paused ticket stays out of the queue until its wait is over", async () => {
  const { config, state, calls } = setup([LIMIT, GOOD, PASS], { config: { pauseMs: 60_000 } });
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(await runOnce(config, state), "idle");
  assert.equal(calls().length, 1);
});

test("run --all waits out a pause and then finishes the ticket", async () => {
  const { config, state } = setup([LIMIT, GOOD, PASS], { config: { autoMerge: true } });
  const slept = [];
  const sleep = async (ms) => slept.push(ms);
  assert.deepEqual(await runAll(config, state, { sleep }), ["paused", "merged", "idle"]);
  assert.equal(slept.length, 1);
});

test("run --all gives up waiting after the allowed number of pauses, and says so", async () => {
  const { config, state } = setup([LIMIT, LIMIT, LIMIT, LIMIT], { config: { maxPauses: 2 } });
  assert.deepEqual(await runAll(config, state, { sleep: async () => {} }), ["paused", "paused", "paused, the waits are used up"]);
});

test("continuing a ticket paused at the account's limit does not use another day's start, and the notice names when it continues", async () => {
  const tickets = { "002-other": "# Other\n" };
  const plan = [LIMIT, GOOD, PASS, { write: { "other.txt": "o" }, commit: true }, PASS];
  const { config, state } = setup(plan, { tickets, config: { dailyCap: 2 } });
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(state.startedToday(), 1);
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /Continues at \d{4}-\d{2}-\d{2}T/);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.startedToday(), 1);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(state.startedToday(), 2);
});

test("while a run waits for a limit to reset, waiting.json says why, since when, until when and which ticket, the lock is free, and it is gone once the run goes on", async () => {
  const { config, state } = setup([LIMIT, GOOD, PASS]);
  let seen;
  const sleep = async () => {
    seen = JSON.parse(readFileSync(join(state.dir, "waiting.json"), "utf8"));
    assert.equal(state.lock(), true);
    state.unlock();
  };
  assert.deepEqual(await runAll(config, state, { sleep }), ["paused", "review"]);
  assert.equal(seen.reason, "account limit");
  assert.deepEqual(seen.tickets, [ID]);
  assert.ok(Date.parse(seen.since) <= Date.parse(seen.until));
  assert.equal(existsSync(join(state.dir, "waiting.json")), false);
});

test("run --all waits out the daily cap until the next day and then goes on, and a stale waiting.json from a killed run does not linger", async () => {
  const tickets = { "002-other": "# Other\n" };
  const plan = [GOOD, PASS, { write: { "other.txt": "o" }, commit: true }, PASS];
  let clock = new Date();
  clock.setHours(23, 59, 0, 0);
  const { config, state } = setup(plan, { tickets, config: { dailyCap: 1, maxPauses: 1, autoMerge: true }, now: () => clock });
  state.writeWaiting({ reason: "stale from a killed run", since: clock.toISOString(), until: clock.toISOString(), tickets: [] });
  let seen;
  const sleep = async (ms) => {
    seen = JSON.parse(readFileSync(join(state.dir, "waiting.json"), "utf8"));
    clock = new Date(clock.getTime() + ms);
  };
  assert.deepEqual(await runAll(config, state, { sleep }), ["merged", "skipped", "merged", "idle"]);
  assert.equal(seen.reason, "daily cap");
  assert.deepEqual(seen.tickets, ["002-other"]);
  assert.equal(existsSync(join(state.dir, "waiting.json")), false);
});

test("run --all gives up waiting on the daily cap after the allowed number of pauses, and says so", async () => {
  const tickets = { "002-other": "# Other\n" };
  const { config, state } = setup([GOOD, PASS], { tickets, config: { dailyCap: 1, maxPauses: 0, autoMerge: true } });
  assert.deepEqual(await runAll(config, state, { sleep: async () => {} }), ["merged", "daily cap of 1 reached, the waits are used up"]);
});

test("retry --keep sends a blocked ticket back to the same builder session on the same branch with the finding and the note", async () => {
  const { repo, config, state, calls } = setup([GOOD, FAIL, FIX, PASS]);
  assert.equal(await runOnce(config, state), "blocked");
  resume(config, state, ID, "the test recording was not real audio");
  assert.equal(await runOnce(config, state), "review");
  assert.equal(git(repo, "show", `agent/${ID}:feature.txt`), "x");
  assert.equal(git(repo, "show", `agent/${ID}:fix.txt`), "y");
  assert.equal(git(repo, "branch", "--list", "stale/*"), "");
  const third = calls()[2];
  assert.equal(third[third.indexOf("--resume") + 1], "session-1");
  assert.match(promptOf(third), /crashes on empty input/);
  assert.match(promptOf(third), /the test recording was not real audio/);
});

test("retry --keep, a note from a person, tells the resumed builder the same check-on-request instructions as the first message", async () => {
  const { config, state, calls } = setup([GOOD, FAIL, FIX, PASS], { checkScript: "exit 0\n" });
  assert.equal(await runOnce(config, state), "blocked");
  resume(config, state, ID, "the test recording was not real audio");
  assert.equal(await runOnce(config, state), "review");
  const third = promptOf(calls()[2]);
  assert.match(third, /the test recording was not real audio/);
  assert.match(third, /The orchestrator runs sh scripts\/check\.sh after you/);
  assert.doesNotMatch(third, /have the check run on it and read the answer/i);
});

test("retry --keep refuses a ticket whose branch is gone", async () => {
  const { repo, config, state } = setup([GOOD, FAIL]);
  await runOnce(config, state);
  git(repo, "branch", "-D", `agent/${ID}`);
  assert.throws(() => resume(config, state, ID), /no longer exists/);
});

test("a ticket continued without a saved session is told an earlier attempt is on the branch", async () => {
  const { config, state, calls } = setup([GOOD, FAIL, FIX, PASS]);
  await runOnce(config, state);
  state.setTicket(ID, { ...state.tickets[ID], session: undefined });
  resume(config, state, ID);
  assert.equal(await runOnce(config, state), "review");
  const third = calls()[2];
  assert.ok(!third.includes("--resume"));
  assert.match(promptOf(third), /earlier attempt at this ticket is already committed/);
  assert.match(promptOf(third), /crashes on empty input/);
});

test("a ticket paused while built alongside another continues in its own checkout", async () => {
  const tickets = { "002-other": "# Other\n" };
  const plan = { "agent/001-thing": [LIMIT, GOOD, PASS], "agent/002-other": [{ write: { "other.txt": "o" }, commit: true }, PASS] };
  const { repo, config, state } = setup(plan, { tickets, config: { parallel: 2, portBase: 4510, portBlock: 10 } });
  assert.equal(await runOnce(config, state), "1 review, 1 paused");
  assert.equal(await runOnce(config, state), "review");
  assert.equal(git(repo, "show", `agent/${ID}:feature.txt`), "x");
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("a verifier run that fails with a limit message pauses the ticket, not blocks it, and its notice says it continues by itself and when", async () => {
  const { config, state } = setup([GOOD, LIMIT, PASS]);
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(state.tickets[ID].status, "resume");
  assert.match(state.tickets[ID].reason, /The verifier stopped at the account's limit/);
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /paused, it continues by itself[\s\S]*Continues at \d{4}-\d{2}-\d{2}T/);
});

test("when the limit is over, the verifier runs again on the same build: the builder does not run again, and no attempt is counted", async () => {
  const { repo, config, state, calls } = setup([GOOD, LIMIT, PASS]);
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(state.tickets[ID].attempts, 0);
  assert.equal(calls().length, 2);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 3);
  assert.doesNotMatch(promptOf(calls()[2]), /Implement the ticket/);
  assert.equal(state.tickets[ID].verdict, "PASS");
  assert.equal(state.tickets[ID].attempts, 1);
  assert.equal(git(repo, "show", `agent/${ID}:feature.txt`), "x");
});

test("a paused verifier resumed with the branch unchanged does not run the gates or the check again", async () => {
  const { repo, config, state } = setup([GOOD, LIMIT, PASS], { gatesSh: "echo run >> ../gate-runs.txt\n" });
  const runs = join(dirname(repo), "gate-runs.txt");
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(readFileSync(runs, "utf8").trim().split("\n").filter(Boolean).length, 1);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(readFileSync(runs, "utf8").trim().split("\n").filter(Boolean).length, 1);
});

test("a paused verifier resumed after the branch changed checks the gates and the check again before verifying", async () => {
  const { repo, config, state, calls } = setup([GOOD, LIMIT, PASS], { gatesSh: "echo run >> ../gate-runs.txt\n" });
  const runs = join(dirname(repo), "gate-runs.txt");
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(readFileSync(runs, "utf8").trim().split("\n").filter(Boolean).length, 1);
  git(repo, "switch", `agent/${ID}`);
  writeFileSync(join(repo, "late.txt"), "late");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "a commit made while paused");
  git(repo, "switch", "main");
  assert.equal(await runOnce(config, state), "review");
  assert.equal(readFileSync(runs, "utf8").trim().split("\n").filter(Boolean).length, 2);
  assert.equal(calls().length, 3);
});

test("a verifier run that fails for any other reason still blocks the ticket", async () => {
  const CRASH = { result: "the verifier crashed", error: true };
  const { config, state } = setup([GOOD, CRASH]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.equal(state.tickets[ID].status, "blocked");
  assert.match(state.tickets[ID].reason, /Verifier run failed: the verifier crashed/);
});

test("a ticket that depends on a verifier-paused ticket starts as soon as the paused one merges, in the same run", async () => {
  const tickets = { "002-next": "# Next\n\nDepends on: 001-thing\n" };
  const plan = [GOOD, LIMIT, PASS, { write: { "next.txt": "z" }, commit: true }, PASS];
  const { repo, config, state } = setup(plan, { tickets, config: { autoMerge: true } });
  const sleep = async () => {};
  assert.deepEqual(await runAll(config, state, { sleep }), ["paused", "merged", "merged", "idle"]);
  assert.equal(git(repo, "show", "main:next.txt"), "z");
});
