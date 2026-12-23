import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyDecisions, request, resume, sendBack } from "../lib/decisions.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ID = "T-1";
const BRANCH = `agent/${ID}`;
const PASS = { result: "looked fine\n\nVERDICT: PASS" };
const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };
const HALF = { write: { "one.txt": "half one\n", "two.txt": "half two\n", "new/file.txt": "new, no newline" } };
const CUT = { ...HALF, ...LIMIT };
const FINISH = { snapshot: true, write: { "done.txt": "done\n" }, commit: true };
const MODES = [["one at a time", {}], ["side by side", { parallel: 2, portBase: 4510, portBlock: 10 }]];

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, extra = {}) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "kept-"));
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, "one.txt"), "one\n");
  writeFileSync(join(repo, "two.txt"), "two\n");
  const tickets = extra.parallel === undefined ? [ID] : [ID, "T-2"];
  for (const id of tickets) writeFileSync(join(repo, `tickets/ready/${id}.md`), `# ${id}\n`);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  const other = [{ write: { "other.txt": "o" }, commit: true }, PASS];
  writeFileSync(planFile, JSON.stringify({ [BRANCH]: plan, "agent/T-2": other }));
  process.env.FAKE_PLAN = planFile;
  const config = {
    repo,
    home: join(root, "state"),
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
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra,
  };
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line)).filter((call) => call.branch === BRANCH);
  const snapshot = () => JSON.parse(readFileSync(`${planFile}.snapshot`, "utf8"));
  return { repo, config, state: openState(config.home, { now: () => new Date("2026-01-01T12:00:00Z") }), calls, snapshot };
}

const promptOf = (call) => call.args[call.args.indexOf("-p") + 1];
const resumedOf = (call) => (call.args.includes("--resume") ? call.args[call.args.indexOf("--resume") + 1] : undefined);
const held = { "one.txt": "half one\n", "two.txt": "half two\n", "new/file.txt": "new, no newline" };

function assertNothingLeft(repo, state) {
  assert.equal(git(repo, "stash", "list"), "");
  assert.equal(git(repo, "branch", "--list", "stale/*"), "");
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "log", "--all", "--grep", "unfinished work", "--format=%s"), "");
  assert.equal(state.tickets[ID].kept, undefined);
}

for (const [mode, extra] of MODES) {
  test(`${mode}: work a paused builder had not committed is in the checkout it continues in, and the builder is told`, async () => {
    const { repo, config, state, calls, snapshot } = setup([{ ...CUT, session: "cut-session" }, FINISH, PASS], extra);
    await runOnce(config, state);
    const paused = state.tickets[ID];
    assert.equal(paused.status, "resume");
    assert.equal(await runOnce(config, state), "review");
    assert.deepEqual(snapshot().files, held);
    assert.equal(snapshot().commits, "0");
    assert.equal(paused.session, "cut-session");
    const kept = paused.kept;
    const next = calls()[1];
    assert.equal(resumedOf(next), "cut-session");
    assert.match(promptOf(next), /Work from before this ticket stopped is in this checkout, unfinished and unchecked/);
    assert.ok(promptOf(next).includes(kept));
    assert.doesNotMatch(promptOf(next), /rejected the change/);
    assert.equal(git(repo, "show", `${BRANCH}:new/file.txt`), "new, no newline");
    assertNothingLeft(repo, state);
  });
}

test("a pause that left the checkout clean resumes the conversation and mentions no kept work", async () => {
  const { config, state, calls } = setup([LIMIT, FINISH, PASS]);
  await runOnce(config, state);
  assert.equal(state.tickets[ID].kept, undefined);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(resumedOf(calls()[1]), "session-1");
  assert.match(promptOf(calls()[1]), /^You were stopped before you finished/);
  assert.doesNotMatch(promptOf(calls()[1]), /Work from before|rejected the change/);
});

test("a resume that finds no conversation starts a new one with the task and the note about the kept work", async () => {
  const gone = { result: "No conversation found", error: true, session: null };
  const { config, state, calls, snapshot } = setup([CUT, gone, FINISH, PASS]);
  await runOnce(config, state);
  assert.equal(await runOnce(config, state), "review");
  const [, tried, fresh] = calls();
  assert.equal(resumedOf(tried), "session-1");
  assert.equal(resumedOf(fresh), undefined);
  assert.match(promptOf(fresh), /Implement the ticket[\s\S]*Work from before this ticket stopped/);
  assert.deepEqual(snapshot().files, held);
});

test("a pause that named no session continues in a new conversation with the note", async () => {
  const { config, state, calls, snapshot } = setup([{ ...CUT, session: null }, FINISH, PASS]);
  await runOnce(config, state);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(resumedOf(calls()[1]), undefined);
  assert.match(promptOf(calls()[1]), /Implement the ticket[\s\S]*Work from before this ticket stopped/);
  assert.doesNotMatch(promptOf(calls()[1]), /already committed/);
  assert.deepEqual(snapshot().files, held);
});

test("a blocked ticket's uncommitted work comes back with retry --keep, on top of what it had committed", async () => {
  const committedThenMore = { write: { "done.txt": "committed\n" }, commit: true, then: HALF };
  const { repo, config, state, snapshot } = setup([committedThenMore, FINISH, PASS]);
  assert.equal(await runOnce(config, state), "blocked");
  resume(config, state, ID);
  assert.equal(await runOnce(config, state), "review");
  assert.deepEqual(snapshot().files, held);
  assert.equal(snapshot().commits, "1");
  assertNothingLeft(repo, state);
});

test("a retry without --keep starts from the base branch and keeps the old work only on the stale branch", async () => {
  const broken = { ...HALF, result: "crashed", error: true };
  const { repo, config, state, calls, snapshot } = setup([broken, FINISH, PASS]);
  assert.equal(await runOnce(config, state), "blocked");
  const stale = sendBack(config, state, ID);
  assert.equal(await runOnce(config, state), "review");
  assert.deepEqual(snapshot().files, { "one.txt": "one\n", "two.txt": "two\n", "new/file.txt": null });
  assert.doesNotMatch(promptOf(calls()[1]), /Work from before/);
  assert.equal(git(repo, "show", `${stale}:new/file.txt`), "new, no newline");
});

test("stashes that were in the clone before are left alone", async () => {
  const { repo, config, state } = setup([CUT, FINISH, PASS]);
  writeFileSync(join(repo, "one.txt"), "an older stash\n");
  git(repo, "stash", "push", "-q", "-m", `orchestrator ${ID}`);
  const before = git(repo, "stash", "list");
  await runOnce(config, state);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(git(repo, "stash", "list"), before);
});

test("merging a stopped ticket by hand merges what was committed, not the kept work", async () => {
  const { repo, config, state } = setup([{ write: { "done.txt": "done\n" }, commit: true, then: HALF }]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.ok(state.tickets[ID].kept);
  request(state.dir, ID, "merge");
  await applyDecisions(config, state);
  assert.equal(state.tickets[ID].status, "merged");
  assert.ok(existsSync(join(repo, "done.txt")));
  assert.equal(readFileSync(join(repo, "one.txt"), "utf8"), "one\n");
  assert.ok(!existsSync(join(repo, "new/file.txt")));
});

test("a merge cut off before it was committed keeps both parents, and the builder is told the commit", async () => {
  const resolving = { merge: "main", write: { "one.txt": "resolving\n" }, ...LIMIT };
  const first = { write: { "one.txt": "theirs\n" }, commit: true, ...LIMIT };
  const { repo, config, state, calls } = setup([first, resolving, { commit: true, write: { "done.txt": "d" } }, PASS]);
  await runOnce(config, state);
  writeFileSync(join(repo, "one.txt"), "moved on\n");
  git(repo, "commit", "-qam", "main moves");
  await runOnce(config, state);
  const kept = state.tickets[ID].kept;
  assert.equal(git(repo, "rev-list", "--parents", "-n", "1", kept).split(" ").length, 3);
  assert.equal(await runOnce(config, state), "review");
  assert.ok(promptOf(calls()[2]).includes(kept));
  git(repo, "merge-base", "--is-ancestor", "main", BRANCH);
});

async function refusedMerge(route, moved) {
  const world = setup([{ write: { "done.txt": "committed\n" }, commit: true, then: HALF }, FINISH, PASS]);
  await runOnce(world.config, world.state);
  const { kept } = world.state.tickets[ID];
  writeFileSync(join(world.repo, moved), "theirs\n");
  git(world.repo, "add", moved);
  git(world.repo, "commit", "-q", "-m", "main moves");
  world.config.merge = route;
  request(world.state.dir, ID, "merge");
  await applyDecisions(world.config, world.state);
  return { ...world, kept };
}

const REFUSALS = [
  ["a local merge that conflicts", undefined, "done.txt", "blocked"],
  ["a pull request that no longer fits the base", "pr", "done.txt", "resume"],
  ["a pull request that cannot be pushed", "pr", "elsewhere.txt", "blocked"],
];

for (const [name, route, moved, status] of REFUSALS) {
  test(`${name}: the continued ticket still has the kept work`, async () => {
    const { config, state, snapshot } = await refusedMerge(route, moved);
    assert.equal(state.tickets[ID].status, status);
    if (status === "blocked") resume(config, state, ID);
    config.merge = undefined;
    assert.equal(await runOnce(config, state), "review");
    assert.deepEqual(snapshot().files, held);
    assert.equal(git(config.repo, "branch", "--list", "kept/*"), "");
    assert.equal(git(config.repo, "stash", "list"), "");
  });
}

for (const [mode, extra] of MODES) {
  test(`${mode}: a run killed after the continued builder committed does not put the old work over the new`, async () => {
    const committed = { write: { "one.txt": "finished\n" }, commit: true, ...LIMIT };
    const { config, state, snapshot } = setup([CUT, committed, FINISH, PASS], extra);
    await runOnce(config, state);
    const beforeTheKill = state.tickets[ID];
    await runOnce(config, state);
    state.setTicket(ID, beforeTheKill);
    assert.equal(await runOnce(config, state), "review");
    assert.deepEqual(snapshot().files, { ...held, "one.txt": "finished\n" });
  });
}

test("kept work that clashes with what the base brought in arrives as conflicts, not as silence", async () => {
  const { config, state, snapshot } = await refusedMerge("pr", "one.txt");
  resume(config, state, ID);
  config.merge = undefined;
  await runOnce(config, state);
  assert.match(snapshot().files["one.txt"], /^<<<<<<<[\s\S]*theirs[\s\S]*half one[\s\S]*>>>>>>>/);
  assert.equal(snapshot().files["new/file.txt"], "new, no newline");
});

for (const route of [undefined, "pr"]) {
  test(`after a refused ${route ?? "local"} merge the unfinished work is still on a branch when the ticket starts over`, async () => {
    const { repo, config, state, kept } = await refusedMerge(route, "done.txt");
    sendBack(config, state, ID);
    assert.notEqual(git(repo, "branch", "--contains", kept), "");
  });
}

for (const [mode, extra] of MODES) {
  test(`${mode}: a repository without commits in the checkout does not stop the pause or lose the other work`, async () => {
    const { repo, config, state, snapshot } = setup([{ ...CUT, nest: "nested" }, FINISH, PASS], extra);
    await runOnce(config, state);
    assert.equal(state.tickets[ID].status, "resume");
    assert.ok(state.tickets[ID].kept);
    assert.equal(git(repo, "stash", "list"), "");
    rmSync(join(repo, "nested"), { recursive: true, force: true });
    await runOnce(config, state);
    assert.deepEqual(snapshot().files, held);
  });
}

test("what a verifier left behind is not handed to the builder as its work", async () => {
  const { config, state } = setup([{ write: { "done.txt": "d" }, commit: true }, { write: { "scratch.txt": "s" }, result: "VERDICT: PASS" }]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.match(state.tickets[ID].reason, /Verifier changed the repository/);
  assert.equal(state.tickets[ID].kept, undefined);
});
