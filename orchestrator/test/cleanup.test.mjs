import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ticket as ticketView } from "../../mission-control/lib/data.mjs";
import { previewFor, startPreview } from "../../mission-control/lib/preview.mjs";
import { watchPreviews } from "../../mission-control/lib/watcher.mjs";
import { createMissionControl } from "../../mission-control/server.mjs";
import { composeEntry, withEntries } from "../../sensors/lib/log.mjs";
import { refuseDeletesFromCopies } from "../lib/branches.mjs";
import { applyDecisions, request } from "../lib/decisions.mjs";
import { lowSpace, shortage } from "../lib/disk.mjs";
import { runAll, runOnce } from "../lib/pipeline.mjs";
import { bootTime, endIdlePreview, endPreview, runningPreview } from "../lib/previews.mjs";
import { watchCheckout } from "../lib/proc.mjs";
import { openState } from "../lib/state.mjs";
import { note, readTicketLog, readingLines } from "../lib/ticketlog.mjs";
import { tidy, tidyReport } from "../lib/tidy.mjs";
import { passing } from "./passing.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OURS = "11111111-1111-4111-8111-111111111111";
const WAITING = "22222222-2222-4222-8222-222222222222";
const STUCK = "33333333-3333-4333-8333-333333333333";
const OWNERS = "44444444-4444-4444-8444-444444444444";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function put(root, path, text = path) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

function commit(repo, files, message) {
  for (const [path, text] of Object.entries(files)) put(repo, path, text);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "--allow-empty", "-m", message);
  return git(repo, "rev-parse", "HEAD");
}

function branch(repo, name) {
  git(repo, "switch", "-q", "-c", name, "main");
  const sha = commit(repo, { [`${name.replaceAll("/", "-")}.txt`]: name }, name);
  git(repo, "switch", "-q", "main");
  return sha;
}

function project(files = {}) {
  const root = tempDir("cleanup-");
  const repo = join(root, "app");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  commit(repo, { "scripts/gates.sh": "true\n", ...files }, "init");
  const home = join(root, "home", "app");
  const claudeHome = join(root, "claude");
  const state = openState(home);
  put(home, "repo", repo);
  const config = { repo, home, claudeHome, base: "main", gates: "sh scripts/gates.sh", gatesTimeoutMs: 20_000, dailyCap: 3 };
  return { root, repo, home, claudeHome, state, config };
}

function script(root, name, body) {
  const file = join(root, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
  return file;
}

const heads = (repo) => git(repo, "for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n").sort();
const onOrigin = (repo) => git(repo, "ls-remote", "--heads", "origin").split("\n").map((line) => line.split("refs/heads/")[1]).sort();

function record(claudeHome, session) {
  put(claudeHome, `projects/slug/${session}.jsonl`);
  put(claudeHome, `projects/slug/${session}/subagents/agent.jsonl`);
  put(claudeHome, `file-history/${session}/file`);
}

const recorded = (claudeHome, session) => [`projects/slug/${session}.jsonl`, `projects/slug/${session}`, `file-history/${session}`].map((path) => existsSync(join(claudeHome, path)));

test("right after a merge its checkout and branch are gone while the run goes on, and every session of a ticket is noted", async () => {
  const { repo, home, root, state, config } = project({ "tickets/ready/T-1.md": "# One\n", "tickets/ready/T-2.md": "# Two\n", "package.json": '{"scripts":{"gates":"sh scripts/gates.sh"}}\n' });
  const pass = { result: passing("It works.") };
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify({
    "agent/T-1": [{ write: { "one.txt": "1" }, commit: true }, pass],
    "agent/T-2": [{ until: { file: "home/app/orchestrator.log", has: "tidy: removed" }, write: { "two.txt": "2" }, commit: true }, pass, pass],
  }));
  process.env.FAKE_PLAN = planFile;
  await runOnce({ ...config, claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus", autoMerge: true, parallel: 2, portBase: 7350, portBlock: 1, dailyCap: 5, buildMaxUsd: 6, verdictMaxUsd: 4, maxAttempts: 1, buildTimeoutMs: 60_000, verdictTimeoutMs: 20_000 }, state);
  const said = readFileSync(join(home, "orchestrator.log"), "utf8");
  const removed = said.search(/tidy: removed .*agent\/T-1/);
  assert.ok(removed >= 0 && removed < said.search(/T-2 .*branch checks passed/), said);
  assert.equal(existsSync(join(home, "worktrees", "T-1")), false);
  assert.deepEqual(heads(repo), ["main"]);
  const passed = readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line).args);
  const noted = readFileSync(join(home, "sessions.tsv"), "utf8");
  for (const args of passed) assert.match(noted, new RegExp(`^T-[12]\t${args[args.indexOf("--session-id") + 1]}$`, "m"));
});

test("a preview started before its ticket merged ends at the merge, one opened afterwards stays", async (context) => {
  const { repo, home, state, config } = project();
  const preview = spawn("sleep", ["30"], { detached: true, stdio: "ignore" });
  context.after(() => preview.kill("SIGKILL"));
  const started = (at) => put(home, "preview-running.json", JSON.stringify({ pid: preview.pid, ticket: "T-1", boot: bootTime(), startedAt: at }));
  state.setTicket("T-1", { status: "merged", mergedAt: "2026-06-01T00:00:00.000Z" });
  git(repo, "worktree", "add", "-q", "--detach", join(home, "preview-tree"), "main");
  started("2026-06-02T00:00:00.000Z");
  await tidy(config, state);
  assert.ok(runningPreview(home) && existsSync(join(home, "preview-tree")));
  started("2026-05-31T00:00:00.000Z");
  await tidy(config, state);
  assert.equal(runningPreview(home), undefined);
  assert.equal(existsSync(join(home, "preview-tree")), false);
});

test("a merged branch goes here and on GitHub, with or without a ticket; unmerged or newer work stays and is listed", async () => {
  const { root, repo, state, config } = project({ "tickets/ready/T-1.md": "# One\n", "tickets/ready/T-2.md": "# Two\n" });
  const origin = join(root, "origin.git");
  git(root, "init", "-q", "--bare", "-b", "main", origin);
  git(repo, "remote", "add", "origin", origin);
  const names = ["agent/T-1", "agent/T-2", "docs-typo", "reused", "open-work", "develop"];
  const tips = Object.fromEntries(names.map((name) => [name, branch(repo, name)]));
  for (const name of ["kept/T-1", "stale/T-1-123"]) branch(repo, name);
  git(repo, "push", "-q", "origin", "main", ...names);
  for (const name of ["agent/T-2", "reused"]) {
    git(repo, "switch", "-q", name);
    commit(repo, { "later.txt": name }, "after the merge");
    git(repo, "push", "-q", "origin", name);
  }
  git(repo, "switch", "-q", "main");
  for (const id of ["T-1", "T-2"]) state.setTicket(id, { status: "merged", branch: `agent/${id}`, mergedHead: tips[`agent/${id}`] });
  const gh = join(root, "gh");
  const merged = ["docs-typo", "reused"].map((name, at) => ({ number: at + 1, state: "MERGED", headRefName: name, baseRefName: "main", headRefOid: tips[name] }));
  const longLived = [{ number: 3, state: "MERGED", headRefName: "develop", baseRefName: "main", headRefOid: tips.develop }, { number: 4, state: "MERGED", headRefName: "gone", baseRefName: "develop", headRefOid: tips.develop }];
  put(gh, "prs.json", JSON.stringify([...merged, ...longLived]));
  process.env.FAKE_GH = gh;
  await tidy({ ...config, merge: "pr", ghBin: join(here, "fake-gh.mjs") }, state);
  const left = ["agent/T-2", "develop", "main", "open-work", "reused"];
  assert.deepEqual(heads(repo), left);
  assert.deepEqual(onOrigin(repo), left);
  const report = tidyReport(config, state).join("\n");
  for (const name of ["agent/T-2", "reused"]) assert.ok(report.includes(`held, has commits the merge did not take: branch on GitHub ${name}`), report);
  assert.match(report, /held, not merged: branch open-work/);
});

function onGitHub(root, repo, config, names, pulls) {
  const origin = join(root, "origin.git");
  git(root, "init", "-q", "--bare", "-b", "main", origin);
  git(repo, "remote", "add", "origin", origin);
  git(repo, "push", "-q", "origin", "main", ...names);
  const gh = join(root, "gh");
  put(gh, "prs.json", JSON.stringify(pulls));
  process.env.FAKE_GH = gh;
  return { origin, config: { ...config, merge: "pr", ghBin: join(here, "fake-gh.mjs") } };
}

test("a branch that is not merged and exists only on GitHub stays and is listed", async () => {
  const { root, repo, state, config } = project({ "tickets/ready/T-5.md": "# Five\n" });
  const names = ["from-the-phone", "agent/T-5"];
  for (const name of names) branch(repo, name);
  const open = { number: 1, state: "OPEN", headRefName: "from-the-phone", baseRefName: "main" };
  const remote = onGitHub(root, repo, config, names, [open]);
  for (const name of names) git(repo, "branch", "-q", "-D", name);
  state.setTicket("T-5", { status: "blocked", branch: "agent/T-5" });
  await tidy(remote.config, state);
  assert.deepEqual(onOrigin(repo), ["agent/T-5", "from-the-phone", "main"]);
  const report = tidyReport(config, state);
  for (const name of names) assert.ok(report.includes(`held, not merged: branch on GitHub ${name}`), report.join("\n"));
});

test("a commit GitHub added to a pull request, as Update branch does, does not keep the merged branch here", async () => {
  const { root, repo, state, config } = project({ "tickets/ready/T-1.md": "# One\n" });
  const names = ["agent/T-1", "docs-typo"];
  for (const name of names) branch(repo, name);
  const origin = join(root, "origin.git");
  const remote = onGitHub(root, repo, config, names, []);
  const github = join(root, "github");
  git(root, "clone", "-q", origin, github);
  git(github, "config", "user.name", "github");
  git(github, "config", "user.email", "github@localhost");
  const pulls = names.map((name, at) => {
    git(github, "switch", "-q", name);
    const headRefOid = commit(github, { [`added-${at}.txt`]: "by GitHub" }, "Update branch");
    git(github, "push", "-q", "origin", `HEAD:refs/pull/${at + 1}/head`, `:refs/heads/${name}`);
    return { number: at + 1, state: "MERGED", headRefName: name, baseRefName: "main", headRefOid };
  });
  put(join(root, "gh"), "prs.json", JSON.stringify(pulls));
  state.setTicket("T-1", { status: "merged", branch: "agent/T-1", mergedHead: pulls[0].headRefOid });
  await tidy(remote.config, state);
  assert.deepEqual(heads(repo), ["main"]);
  assert.doesNotMatch(tidyReport(config, state).join("\n"), /held/);
});

test("a preview nobody used for an hour ends, and opening it again starts it", async (context) => {
  const { root, repo, home } = project();
  const app = { name: "app", dir: home, repo };
  const connection = join(root, "connection");
  const lsofBin = script(root, "lsof", `echo p1\n[ -f "${connection}" ] && echo 'n127.0.0.1:7351->127.0.0.1:50000'\nexit 0`);
  put(home, "preview.json", JSON.stringify({ command: "exec sleep 30", port: 7351 }));
  context.after(() => endPreview(home));
  startPreview(app, "T-1", "main");
  const later = (minutes) => endIdlePreview(home, { lsofBin, now: Date.now() + minutes * 60_000 });
  assert.equal(await later(59), false);
  writeFileSync(connection, "");
  await later(120);
  assert.ok(runningPreview(home), "a preview with a visitor stays however old it is");
  execFileSync("rm", [connection]);
  assert.equal(await later(150), false, "the hour counts from the last visit");
  assert.equal(await later(181), true);
  assert.equal((await previewFor(app, "T-1", "main")).showing, undefined);
  startPreview(app, "T-1", "main");
  const full = process.env.PATH;
  process.env.PATH = "/bin";
  const foundByItself = await endIdlePreview(home, { now: Date.now() + 61 * 60_000 });
  process.env.PATH = full;
  assert.equal(foundByItself, true, "the service's PATH has no /usr/sbin, where macOS keeps lsof");
  startPreview(app, "T-1", "main");
  assert.equal((await previewFor(app, "T-1", "main")).showing, "T-1");
  const path = process.env.PATH;
  process.env.PATH = `${root}:${path}`;
  const running = JSON.parse(readFileSync(join(home, "preview-running.json"), "utf8"));
  put(home, "preview-running.json", JSON.stringify({ ...running, startedAt: new Date(0).toISOString() }));
  const stop = watchPreviews({ home: dirname(home) }, 50);
  context.after(() => {
    stop();
    process.env.PATH = path;
  });
  for (const end = Date.now() + 10_000; runningPreview(home) && Date.now() < end; ) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(runningPreview(home), undefined, "mission control ends it without being asked");
});

function released() {
  const made = project({ "tickets/ready/T-1.md": "# One\n\n## Goal\nThe first thing.\n", "tickets/ready/T-2.md": "# Two\n", "tickets/ready/T-3.md": "# Three\n", "docs/decisions.md": "a rule\n" });
  const { repo, home, claudeHome, state } = made;
  const merge = (id) => {
    git(repo, "rm", "-q", `tickets/ready/${id}.md`);
    const log = join(repo, "docs/ADR.md");
    return commit(repo, { "docs/ADR.md": withEntries(existsSync(log) ? readFileSync(log, "utf8") : undefined, [composeEntry({ id, date: "2026-06-01" })]) }, `${id} merged`);
  };
  const first = merge("T-1");
  merge("T-2");
  branch(repo, "agent/T-3");
  for (const id of ["T-1", "T-2"]) state.setTicket(id, { status: "merged", mergedAt: "2026-06-01T00:00:00.000Z", verdict: "PASS" });
  state.setTicket("T-3", { status: "blocked", branch: "agent/T-3" });
  for (const [id, session] of [["T-1", OURS], ["T-2", WAITING], ["T-3", STUCK]]) {
    state.saveOutput(`${id}-builder-1.json`, JSON.stringify({ session_id: session }));
    state.recordRun({ ticket: id, role: "builder", attempt: 1, session, costUsd: 2, wallMs: 60_000 });
    record(claudeHome, session);
    state.log(`${id} Thing: attempt 1 · building`);
  }
  record(claudeHome, OWNERS);
  for (const path of ["data/app.db", "backups/app.db", "mistakes.md"]) put(home, path);
  put(home, "live.json", JSON.stringify({ name: "App", deploy: ["true"] }));
  const releasedAs = (status) => put(home, "releases.json", JSON.stringify({ releases: [{ version: "1.0.0", commit: first, status }] }));
  return { ...made, releasedAs };
}

const outputOf = (home, id) => existsSync(join(home, "logs", `${id}-builder-1.json`));

test("after a failed release nothing is deleted, after a live one everything inside its tickets and nothing else", async () => {
  const { repo, home, claudeHome, state, config, releasedAs } = released();
  releasedAs("failed");
  await tidy(config, state);
  assert.ok(outputOf(home, "T-1"));
  assert.deepEqual(recorded(claudeHome, OURS), [true, true, true]);

  put(home, "releases.json", JSON.stringify({ takenBack: ["T-1"], releases: [{ version: "1.0.0", commit: git(repo, "rev-parse", "HEAD~1"), status: "live" }] }));
  await tidy(config, state);
  assert.ok(outputOf(home, "T-1"), "what was taken back waits for a release again");

  releasedAs("live");
  await tidy(config, state);
  assert.equal(outputOf(home, "T-1"), false);
  assert.deepEqual(recorded(claudeHome, OURS), [false, false, false]);
  assert.doesNotMatch(readFileSync(join(home, "orchestrator.log"), "utf8"), / T-1 Thing/);
  assert.equal(state.tickets["T-1"].verdict, undefined);

  for (const [id, session] of [["T-2", WAITING], ["T-3", STUCK]]) {
    assert.ok(outputOf(home, id), id);
    assert.deepEqual(recorded(claudeHome, session), [true, true, true], id);
    assert.match(readFileSync(join(home, "orchestrator.log"), "utf8"), new RegExp(`${id} Thing`));
  }
  assert.deepEqual(recorded(claudeHome, OWNERS), [true, true, true], "the owner's own chat");
  assert.ok(heads(repo).includes("agent/T-3"));
  for (const path of ["data/app.db", "backups/app.db", "mistakes.md", "live.json", "releases.json"]) assert.ok(existsSync(join(home, path)), path);
  assert.ok(existsSync(join(repo, "docs/decisions.md")));
  const numbers = readFileSync(join(home, "runs.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(numbers.map((run) => [run.ticket, run.costUsd, run.wallMs]), ["T-1", "T-2", "T-3"].map((id) => [id, 2, 60_000]));

  const view = await ticketView({ name: "app", dir: home, repo }, claudeHome, "T-1");
  assert.match(view.description, /The first thing\./);
  assert.equal(view.cost, 2);
  assert.match(tidyReport(config, state).join("\n"), /^stuck: T-3, \d+ KB on disk, only you can delete it/m);
});

test("a version that was never put live deletes nothing of a ticket but old saved outputs", async () => {
  const { home, claudeHome, state, config, releasedAs } = released();
  put(home, "live.json", JSON.stringify({ name: "App" }));
  releasedAs("released");
  state.setTicket("T-1", { status: "merged", mergedAt: new Date().toISOString(), verdict: "PASS" });
  await tidy(config, state);
  assert.ok(outputOf(home, "T-1"), "merged today");
  assert.equal(outputOf(home, "T-2"), false, "older than the seven days, as before");
  assert.deepEqual(recorded(claudeHome, OURS), [true, true, true]);
  assert.match(readFileSync(join(home, "orchestrator.log"), "utf8"), / T-1 Thing/);
});

test("once live, its lines leave the run and keeper logs, also one still being written, and its pictures and checklist go", async () => {
  const { home, state, config, releasedAs } = released();
  const at = "2026-06-01T00:00:00.000Z";
  const log = join(home, "run-2026-06-01.log");
  put(home, "run-2026-06-01.log", `${at} T-1 Thing: attempt 1 · building\nHEAD is now at 1234567 T-2: merged\n${at} T-2 Thing: attempt 1 · building\n`);
  put(home, "keeper.log", "2026-06-01T00:00:00Z keeper: putting T-1 back in the queue\n2026-06-01T00:00:00Z keeper: starting a run\n");
  for (const id of ["T-1", "T-3"]) for (const path of [`sensor-evidence/${id}/shot.png`, `checklists/${id}.json`]) put(home, path);
  const writing = openSync(log, "a");
  releasedAs("live");
  await tidy(config, state);
  writeSync(writing, "the run goes on\n");
  closeSync(writing);
  assert.equal(readFileSync(log, "utf8"), `${at} T-2 Thing: attempt 1 · building\nthe run goes on\n`);
  assert.equal(readFileSync(join(home, "keeper.log"), "utf8"), "2026-06-01T00:00:00Z keeper: starting a run\n");
  assert.equal(existsSync(join(home, "sensor-evidence", "T-1")), false);
  assert.ok(existsSync(join(home, "sensor-evidence", "T-3", "shot.png")), "stuck work keeps its pictures");
  assert.deepEqual(["T-1", "T-3"].map((id) => existsSync(join(home, "checklists", `${id}.json`))), [false, true]);
});

test("once live, a ticket's log keeps only its numbers, so the reading share still counts it", async () => {
  const { home, state, config, releasedAs } = released();
  for (const id of ["T-1", "T-3"]) {
    note(home, id, { type: "end", run: "r", what: "what it did", why: "why it did it", read: { share: 12 } });
    note(home, id, { type: "no", who: "gates", reason: "a test failed" });
  }
  const text = (id) => readFileSync(join(home, "ticket-logs", `${id}.jsonl`), "utf8");
  releasedAs("live");
  await tidy(config, state);
  assert.doesNotMatch(text("T-1"), /what it did|why it did it|a test failed/);
  assert.match(text("T-3"), /what it did/, "stuck work keeps its log");
  assert.match(readingLines(home, 30)[0], /12% of the code over the last 2 tickets/);
  assert.deepEqual(readTicketLog(home, "T-1", [{ ticket: "T-1", role: "builder", at: "2026-06-01T00:00:00.000Z" }]), []);
  assert.deepEqual(await tidy(config, state), [], "a second clean-up finds nothing more");
});

test("a merged branch is not called held before a clean-up has looked at it", () => {
  const { repo, state, config } = project({ "tickets/ready/T-1.md": "# One\n" });
  branch(repo, "agent/T-1");
  git(repo, "merge", "-q", "--no-ff", "-m", "Merge agent/T-1", "agent/T-1");
  state.setTicket("T-1", { status: "merged", mergedAt: "2026-06-01T00:00:00.000Z" });
  assert.doesNotMatch(tidyReport(config, state).join("\n"), /held/);
});

function upFor(context, seconds) {
  const mocked = context.mock.method(os, "uptime", () => seconds);
  syncBuiltinESMExports();
  context.after(() => {
    mocked.mock.restore();
    syncBuiltinESMExports();
  });
}

test("a preview record from before a restart of the machine never stops the program that took its number", async (context) => {
  upFor(context, 100);
  const { home, state, config } = project();
  const other = spawn("sleep", ["30"], { detached: true, stdio: "ignore" });
  context.after(() => other.kill("SIGKILL"));
  put(home, "preview.json", JSON.stringify({ command: "true", port: 7352 }));
  put(home, "preview-running.json", JSON.stringify({ pid: other.pid, ticket: "T-1", boot: 1, startedAt: new Date(0).toISOString() }));
  assert.equal(await endIdlePreview(home), false);
  assert.equal(await endPreview(home), false);
  put(home, "preview-running.json", JSON.stringify({ pid: other.pid, ticket: "T-1", startedAt: new Date(0).toISOString() }));
  state.setTicket("T-1", { status: "merged", mergedAt: "2026-06-01T00:00:00.000Z" });
  assert.equal(await endIdlePreview(home), false, "a record without a stamp is not ended by itself either");
  await tidy(config, state);
  assert.doesNotThrow(() => process.kill(other.pid, 0));
});

test("a ticket whose merge on this machine has not passed its checks yet keeps its branch", async () => {
  const { repo, state, config } = project({ "docs/ADR.md": withEntries(undefined, [composeEntry({ id: "T-1", date: "2026-06-01" })]) });
  git(repo, "branch", "agent/T-1");
  state.setTicket("T-1", { status: "review", branch: "agent/T-1" });
  state.setUnchecked({ before: git(repo, "rev-parse", "HEAD"), subject: "Merge agent/T-1" });
  await tidy(config, state);
  assert.ok(heads(repo).includes("agent/T-1"));
});

test("a cancelled ticket is cleaned up at once and stays as a description marked cancelled", async () => {
  const { repo, home, claudeHome, state, config } = project({ "tickets/ready/T-4.md": "# Four\n\n## Goal\nThe fourth thing.\n" });
  branch(repo, "agent/T-4");
  git(repo, "worktree", "add", "-q", join(home, "worktrees", "T-4"), "agent/T-4");
  state.setTicket("T-4", { status: "blocked", branch: "agent/T-4" });
  state.saveOutput("T-4-builder-1.json", "{}");
  state.recordRun({ ticket: "T-4", role: "builder", attempt: 1, session: OURS });
  record(claudeHome, OURS);
  put(home, "checklists/T-4.json", "{}");
  request(home, "T-4", "reject");
  await applyDecisions(config, state);
  await tidy(config, state);
  assert.deepEqual(heads(repo), ["main"]);
  assert.equal(existsSync(join(home, "worktrees", "T-4")), false);
  assert.equal(existsSync(join(home, "logs", "T-4-builder-1.json")), false);
  assert.equal(existsSync(join(home, "checklists", "T-4.json")), false);
  assert.deepEqual(recorded(claudeHome, OURS), [false, false, false]);
  const view = await ticketView({ name: "app", dir: home, repo }, claudeHome, "T-4");
  assert.match(view.phases.Plan.text, /The fourth thing\.[\s\S]*## Cancelled/);
});

test("the description is kept when the base branch never held the ticket, as after a squash merge on GitHub", async () => {
  const { repo, home, claudeHome, state, config } = project();
  git(repo, "switch", "-q", "-c", "agent/T-1");
  const tip = commit(repo, { "tickets/ready/T-1.md": "# One\n\n## Goal\nThe lost thing.\n" }, "filed in the clone");
  git(repo, "switch", "-q", "main");
  state.setTicket("T-1", { status: "merged", branch: "agent/T-1", mergedHead: tip });
  await tidy(config, state);
  assert.deepEqual(heads(repo), ["main"]);
  const view = await ticketView({ name: "app", dir: home, repo }, claudeHome, "T-1");
  assert.match(JSON.stringify(view), /The lost thing\./);
});

test("the owner cancels a stuck ticket from the command line", () => {
  const { root, repo, claudeHome, state } = project({ "tickets/ready/T-4.md": "# Four\n" });
  branch(repo, "agent/T-4");
  state.setTicket("T-4", { status: "blocked", branch: "agent/T-4" });
  const env = { ...process.env, ACHENTIC_HOME: join(root, "home"), ACHENTIC_TIDY_DOCKER: "off", CLAUDE_CONFIG_DIR: claudeHome };
  const cli = (...args) => execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), ...args, "--repo", repo], { env, encoding: "utf8" });
  assert.match(cli("status"), /^stuck: T-4, .*orchestrator\.mjs cancel T-4 --repo /m);
  cli("cancel", "T-4");
  assert.deepEqual(heads(repo), ["main"]);
  assert.ok(existsSync(join(repo, "tickets/rejected/T-4.md")));
});

test("a preview that is still being checked out keeps its folder", async (context) => {
  const { root, repo, home, state, config } = project();
  const app = { name: "app", dir: home, repo };
  const seen = join(root, "at-checkout.json");
  put(repo, ".git/hooks/post-checkout", `#!/bin/sh\ncp "${join(home, "preview-running.json")}" "${seen}"\n`);
  chmodSync(join(repo, ".git/hooks/post-checkout"), 0o755);
  put(home, "preview.json", JSON.stringify({ command: "true", port: 7353 }));
  context.after(() => endPreview(home));
  startPreview(app, "T-1", "main");
  put(home, "preview-running.json", readFileSync(seen, "utf8"));
  await tidy(config, state);
  assert.ok(existsSync(join(home, "preview-tree")));
});

test("the server and status give the free space and what takes the most, and warn below 25 GB", async (context) => {
  const { root, repo, home, state, config } = project();
  state.saveOutput("T-9-builder-1.json", "x".repeat(5000));
  await tidy(config, state);
  const limits = { minFreeGb: 10, warnFreeGb: 25 };
  assert.match(lowSpace(home, { ...limits, freeGb: () => 20 }), /Only 20 GB is free .*under 25 GB/);
  assert.equal(shortage(home, { ...limits, freeGb: () => 20 }), undefined);
  assert.equal(lowSpace(home, { ...limits, freeGb: () => 25 }), undefined);

  const server = createMissionControl({ ...limits, home: join(root, "home"), claudeHome: "", freeGb: () => 20 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => server.close());
  const answer = await (await fetch(`http://127.0.0.1:${server.address().port}/api/workforce`)).json();
  assert.match(answer.disk, /under 25 GB/);
  assert.equal(answer.free, 20);
  assert.equal(answer.usage[0].name, "app: saved outputs");

  const asked = join(root, "docker-asked");
  const env = { ...process.env, ACHENTIC_HOME: join(root, "home"), ACHENTIC_DOCKER_BIN: script(root, "docker", `touch "${asked}"`), ACHENTIC_WARN_FREE_GB: "1000000" };
  const said = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], { env, encoding: "utf8" });
  assert.match(said, /^free on the disk: [\d.]+ GB$/m);
  assert.match(said, /^warning: Only /m);
  assert.match(said, /^takes the most:\n {2}saved outputs: /m);
  assert.equal(existsSync(asked), false, "status does not wait for Docker");
});

test("each clean-up writes down what went and how much came free; one that fails is a warning and is tried again", async () => {
  const { root, repo, home, state, config } = project();
  const stopped = script(root, "stopped", "echo Cannot connect to the Docker daemon >&2; exit 1");
  await tidy({ ...config, tidyDocker: true, dockerBin: stopped }, state);
  assert.match(tidyReport(config, state).join("\n"), /warning: clean-up failed, it is tried again at the next merge: Docker: .*Cannot connect/);
  await tidy({ ...config, tidyDocker: true, dockerBin: join(root, "no-docker") }, state);
  assert.doesNotMatch(tidyReport(config, state).join("\n"), /warning/, "a machine without Docker has nothing to report");
  branch(repo, "agent/T-1");
  state.setTicket("T-1", { status: "merged", mergedHead: git(repo, "rev-parse", "agent/T-1") });
  const broken = join(root, "broken");
  writeFileSync(broken, "");
  const dockerBin = script(root, "docker", `case "$1 $2" in\n"system df") printf 'Build Cache\\t2GB\\n';;\n"builder prune") [ -f "${broken}" ] && { echo no >&2; exit 1; }; echo 'Total: 1.5GB';;\nesac`);
  await tidy({ ...config, tidyDocker: true, dockerBin }, state);
  assert.deepEqual(heads(repo), ["main"], "the rest of the clean-up goes on");
  assert.match(tidyReport(config, state).join("\n"), /warning: clean-up failed, it is tried again at the next merge: Docker build cache/);
  execFileSync("rm", [broken]);
  await tidy({ ...config, tidyDocker: true, dockerBin }, state);
  assert.doesNotMatch(tidyReport(config, state).join("\n"), /warning/);
  const written = readFileSync(join(home, "cleanup.log"), "utf8");
  assert.match(written, /removed 1: branch agent\/T-1.*failed: Docker build cache/);
  assert.match(written, /freed 1\.5 GB, removed 1: Docker build cache/);
});

const building = (config) => ({ ...config, claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus", autoMerge: true, portBase: 7310, portBlock: 1, dailyCap: 5, buildMaxUsd: 6, verdictMaxUsd: 4, maxAttempts: 1, buildTimeoutMs: 60_000, verdictTimeoutMs: 20_000 });

function planned(root, plan) {
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  return () => (existsSync(`${planFile}.calls`) ? readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line).branch) : []);
}

function assertCancelled(repo, state) {
  assert.equal(git(repo, "ls-tree", "--name-only", "main", "--", "one.txt"), "", "never merged");
  assert.equal(state.tickets["T-1"].status, "rejected");
  assert.ok(state.tickets["T-1"].cancelled);
  assert.ok(existsSync(join(repo, "tickets", "rejected", "T-1.md")));
  assert.deepEqual(heads(repo), ["main"]);
}

for (const parallel of [1, 2]) {
  test(`a ticket cancelled while it is being built stops its agent and is never merged, ${parallel} at a time`, async () => {
    const { root, repo, home, state, config } = project({ "tickets/ready/T-1.md": "# One\n", "tickets/ready/T-2.md": "# Two\n" });
    const pass = { result: passing("It works.") };
    const calls = planned(root, {
      "agent/T-1": [{ until: { file: "never" }, write: { "one.txt": "1" }, commit: true }, pass],
      "agent/T-2": [{ write: { "two.txt": "2" }, commit: true }, pass],
    });
    let filed;
    const cancel = setInterval(() => {
      if (filed !== undefined || !calls().includes("agent/T-1")) return;
      filed = Date.now();
      request(home, "T-1", "reject");
    }, 50);
    try {
      await runOnce({ ...building(config), parallel }, state);
    } finally {
      clearInterval(cancel);
    }
    assert.ok(Date.now() - filed < 20_000, "the builder, which would wait 30 seconds, is stopped");
    assert.equal(calls().filter((name) => name === "agent/T-1").length, 1, "no further agent starts");
    assertCancelled(repo, state);
    if (parallel === 2) assert.equal(git(repo, "ls-tree", "--name-only", "main", "--", "two.txt"), "two.txt", "the other ticket goes on");
  });
}

for (const moment of ["as the verdict passes", "while the merge is being checked"]) {
  test(`a cancel that arrives ${moment} keeps the ticket out of the base`, async () => {
    const { root, repo, home, state, config } = project({ "tickets/ready/T-1.md": "# One\n" });
    const decision = join(home, "decisions", "T-1.json");
    const filed = JSON.stringify({ action: "reject", at: "2026-06-01T00:00:00.000Z" });
    const verdict = { result: passing("It works.") };
    if (moment === "as the verdict passes") verdict.write = { [decision]: filed };
    else commit(repo, { "scripts/check.sh": `[ "$(git branch --show-current)" != main ] || { mkdir -p "${dirname(decision)}"; echo '${filed}' > "${decision}"; }\n`, ".gitignore": ".verify-evidence/\n" }, "a check that cancels");
    planned(root, { "agent/T-1": [{ write: { "one.txt": "1" }, commit: true }, verdict] });
    await runOnce(building(config), state);
    assertCancelled(repo, state);
  });
}

test("a cancel made while a run sleeps at the account's limit stays when the run wakes", async () => {
  const { root, repo, home, state, config } = project({ "tickets/ready/T-1.md": "# One\n", "tickets/ready/T-2.md": "# Two\n" });
  planned(root, {
    "agent/T-1": [{ result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true }],
    "agent/T-2": [{ write: { "two.txt": "2" }, commit: true }, { result: passing("It works.") }],
  });
  const env = { ...process.env, ACHENTIC_HOME: join(root, "home"), ACHENTIC_TIDY_DOCKER: "off", CLAUDE_CONFIG_DIR: config.claudeHome };
  let said;
  const sleep = async () => {
    said ??= execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "cancel", "T-1", "--repo", repo], { env, encoding: "utf8" });
  };
  await runAll({ ...building(config), maxPauses: 1 }, state, { sleep });
  assert.match(said, /decisions applied: 1/);
  assertCancelled(repo, openState(home));
  assert.equal(openState(home).tickets["T-2"].status, "merged");
});

test("a round that follows a clean-up does not report a git command as cut off", async () => {
  const { repo, home, state, config } = project();
  watchCheckout(repo, state.changing);
  await runOnce(config, state);
  await runOnce(config, state);
  const said = join(home, "orchestrator.log");
  assert.doesNotMatch(existsSync(said) ? readFileSync(said, "utf8") : "", /cut off/);
});

test("cancelling a ticket that waits to be judged again closes its open pull request", async () => {
  const { root, repo, state, config } = project({ "tickets/ready/T-1.md": "# One\n" });
  branch(repo, "agent/T-1");
  const remote = onGitHub(root, repo, config, ["agent/T-1"], [{ number: 1, state: "OPEN", headRefName: "agent/T-1", baseRefName: "main" }]);
  state.setTicket("T-1", { status: "resume", branch: "agent/T-1", verdict: "PASS", pr: { number: 1 } });
  request(state.dir, "T-1", "reject");
  await applyDecisions(remote.config, state);
  assert.equal(JSON.parse(readFileSync(join(root, "gh", "prs.json"), "utf8"))[0].state, "CLOSED");
  assert.equal(state.tickets["T-1"].status, "rejected");
});

test("a copy made with git clone cannot delete or rewrite a branch of the project", async () => {
  const { root, repo, state, config } = project();
  branch(repo, "agent/T-9");
  const tip = git(repo, "rev-parse", "agent/T-9");
  await runOnce(config, state);
  const copy = join(root, "copy");
  git(root, "clone", "-q", repo, copy);
  assert.throws(() => git(copy, "push", "-q", "origin", "--delete", "agent/T-9"));
  assert.throws(() => git(copy, "push", "-q", "--force", "origin", "main:agent/T-9"));
  assert.equal(git(repo, "rev-parse", "agent/T-9"), tip);
  git(repo, "config", "receive.denyDeletes", "false");
  await runOnce(config, state);
  assert.equal(git(repo, "config", "--get", "receive.denyDeletes"), "false", "a setting that is there stays");
  const bare = join(root, "bare.git");
  git(root, "init", "-q", "--bare", bare);
  refuseDeletesFromCopies(bare);
  assert.throws(() => git(bare, "config", "--local", "--get", "receive.denyDeletes"), "a bare repository is left as it is");
});
