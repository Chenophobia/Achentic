import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createMissionControl } from "../../mission-control/server.mjs";
import { composeEntry, hasMoved, logAt, markMoved, readLog, ticketTextAt, withEntries } from "../../sensors/lib/log.mjs";
import { ask, lookAtNotes, queueRecord, queuedNames } from "../../sensors/lib/notes.mjs";
import { bringOverFirst, sendBack, settleBringOver } from "../lib/decisions.mjs";
import { moveRecords } from "../lib/move.mjs";
import { held, queue, runAll, runOnce, tidyUp } from "../lib/pipeline.mjs";
import { release, releaseArgs } from "../lib/release.mjs";
import { openState } from "../lib/state.mjs";
import { setLimit } from "../lib/workers.mjs";
import { releaseStatus, ticketsAt, ticketsBetween } from "../lib/versions.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine\n\nDECIDED: kept it small") };
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const ID = "001-thing";
const GOAL = "People can count the herons on the pond";
const TICKET = `# Count the herons\n\n## Goal\n${GOAL}.\n\nShort name: Heron count\nIn one sentence: ${GOAL}.\nChange: new\nFeature: Pond watch\nEpic: E-1\n`;

delete process.env.ACHENTIC_NOTES;
const PATIENT_MS = "60000";
process.env.ACHENTIC_NOTES_LIMIT_MS = PATIENT_MS;
after(() => delete process.env.ACHENTIC_NOTES);

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function put(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

const text = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.name === ".git") return [];
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

function world({ plan = [GOOD, PASS], ticket = TICKET, files = {}, extra = {} } = {}) {
  const root = tempDir("notes-");
  const repo = join(root, "app");
  const notes = join(root, "disk", "Achentic");
  const home = join(root, "achentic", "app");
  mkdirSync(notes, { recursive: true });
  put(repo, "scripts/gates.sh", "test ! -e bad\n");
  put(repo, "package.json", '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  put(repo, `tickets/ready/${ID}.md`, ticket);
  for (const [path, content] of Object.entries(files)) put(repo, path, content);
  git(root, "init", "-q", "-b", "main", repo);
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(typeof plan === "function" ? plan(notes) : plan));
  process.env.FAKE_PLAN = planFile;
  process.env.ACHENTIC_NOTES = notes;
  const config = {
    repo,
    home,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    merge: "local",
    autoMerge: true,
    dailyCap: 5,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    notesPollMs: 50,
    log: () => {},
    ...extra,
  };
  const calls = () => (text(`${planFile}.calls`) ?? "").split("\n").filter(Boolean).length;
  return { root, repo, notes, home, config, state: openState(home), calls, alert: (key) => text(join(root, "achentic", "alerts", `${key}.txt`)) };
}

async function until(met, what) {
  for (const end = Date.now() + 120_000; !(await met()); await new Promise((resolve) => setTimeout(resolve, 50))) {
    assert.ok(Date.now() < end, what);
  }
}

function merge(at, id, subject, how = "--squash") {
  put(at.repo, `tickets/ready/${id}.md`, "# More\n\nIn one sentence: There is more.\n");
  git(at.repo, "add", "-A");
  git(at.repo, "commit", "-q", "-m", `${id}: filed`);
  git(at.repo, "switch", "-q", "-c", `agent/${id}`);
  git(at.repo, "rm", "-q", `tickets/ready/${id}.md`);
  put(at.repo, `${id}.txt`, "y");
  git(at.repo, "add", "-A");
  git(at.repo, "commit", "-q", "-m", "work");
  git(at.repo, "switch", "-q", "main");
  git(at.repo, "merge", "-q", how, "--no-commit", `agent/${id}`);
  git(at.repo, "commit", "-q", "-m", subject);
}

const move = (at, yes = true) => moveRecords(at.config, at.state, { yes });
const unplug = (at) => renameSync(at.notes, `${at.notes}.away`);
const plugIn = (at) => renameSync(`${at.notes}.away`, at.notes);
const note = (at, path) => text(join(at.notes, "app", path));
const entriesIn = (at) => note(at, "decisions.md").match(/^## .+$/gm) ?? [];

test("a finished ticket is written to the folder with links, and no copy stays in the repository or on the internal disk", async () => {
  const at = world({ files: { "tickets/epics/E-1.md": "# Watching the pond\n" } });
  await move(at);
  assert.equal(await runOnce(at.config, at.state), "merged");

  assert.deepEqual(entriesIn(at), [`## ${ID}: Count the herons`]);
  assert.match(note(at, "decisions.md"), new RegExp(`\\[${ID}\\]\\(tickets/${ID}\\.md\\) · Epic: \\[E-1\\]\\(epics/E-1\\.md\\) · Feature: \\[Pond watch\\]\\(features/Pond-watch\\.md\\)`));
  assert.match(note(at, "decisions.md"), /- kept it small/);
  assert.match(note(at, `tickets/${ID}.md`), /## Goal[\s\S]*Decision: \[Count the herons\]\(\.\.\/decisions\.md#001-thing%3A%20Count%20the%20herons\)[\s\S]*\(\.\.\/epics\/E-1\.md\)[\s\S]*\(\.\.\/features\/Pond-watch\.md\)/);
  assert.equal(note(at, "epics/E-1.md"), "# Watching the pond\n");
  assert.equal(note(at, "features/Pond-watch.md"), "# Pond watch\n");
  assert.equal(text(join(at.notes, "mistakes.md")), "# Mistakes\n");

  assert.equal(git(at.repo, "ls-files", "docs", "tickets/ready"), "");
  assert.throws(() => git(at.repo, "grep", "-q", GOAL, "HEAD"));
  assert.deepEqual(queuedNames(at.home), []);
  const recordsOnMachine = filesUnder(at.home).filter((file) => /ADR\.md|decisions\.md|releases\/.*\.md|tickets\/.*\.md/.test(file));
  assert.deepEqual(recordsOnMachine, []);

  assert.equal(git(at.notes, "remote"), "");
  assert.ok(statSync(`${at.notes}.git`).isDirectory());
  assert.match(git(at.notes, "log", "--format=%s"), /001-thing: finished\n[\s\S]*records move here/);
  assert.equal(git(at.notes, "show", "HEAD~1:app/decisions.md").includes(ID), false);
});

test("mission control reads the log and the ticket's description from the folder", async (t) => {
  const at = world();
  await move(at);
  await runOnce(at.config, at.state);
  put(at.notes, "app/decisions.md", note(at, "decisions.md").replace(GOAL, "Only the folder says this"));
  writeFileSync(join(at.home, "repo"), at.repo);
  const server = createMissionControl({ home: dirname(at.home), claudeHome: join(at.root, "claude"), token: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const get = async (path) => (await fetch(`http://127.0.0.1:${server.address().port}${path}`)).json();

  await until(async () => (await get(`/api/apps/app/tickets/${ID}`)).description, "the folder was never read");
  const [done] = await get("/api/recent");
  assert.equal(done.sentence, "Only the folder says this.");
  const detail = await get(`/api/apps/app/tickets/${ID}`);
  assert.equal(detail.log.sentence, "Only the folder says this.");
  assert.match(detail.description, /## Links/);
});

test("releases, and a squash merge, are found from history once the log is gone", async () => {
  const at = world();
  await move(at);
  await runOnce(at.config, at.state);
  assert.deepEqual(ticketsBetween(at.repo, undefined, "main"), [ID]);

  merge(at, "002-more", "002-more: More (#7)");

  const [newest] = logAt(at.repo, "main");
  assert.deepEqual([newest.id, newest.sentence, newest.pr], ["002-more", "There is more.", 7]);
  assert.match(ticketTextAt(at.repo, "main", "002-more"), /There is more/);

  const said = await release(at.config, releaseArgs([]));
  assert.match(said.join("\n"), /the notes folder, releases\/v1\.0\.0\.md/);
  assert.match(note(at, "releases/v1.0.0.md"), /Count|herons|Heron/);
  assert.match(note(at, "releases/releases.md"), /\[1\.0\.0\]\(v1\.0\.0\.md\).*\[001-thing\]\(\.\.\/tickets\/001-thing\.md\)/);
  assert.equal(existsSync(join(at.home, "releases")), false);
});

test("moving a project shows every change first and removes the old place only when the new one is complete", async () => {
  const log = "# Decision log\n\nWhat each merged ticket did, newest first.\n\n## 000-old: An old one\n\nMerged: 2026-01-02 · Pull request: #3\n\nIt was done long ago.\n\n- kept\n";
  const at = world({ files: { "docs/ADR.md": log } });
  put(at.home, "releases/v1.0.0.md", "## New\n\n- The first one\n");
  const before = git(at.repo, "rev-parse", "HEAD");

  const shown = (await move(at, false)).join("\n");
  assert.match(shown, /write app\/decisions\.md[\s\S]*write app\/releases\/v1\.0\.0\.md[\s\S]*remove docs\/ADR\.md[\s\S]*remove .*v1\.0\.0\.md[\s\S]*Nothing was changed/);
  assert.equal(git(at.repo, "rev-parse", "HEAD"), before);
  assert.deepEqual(readdirSync(at.notes), []);
  assert.equal(hasMoved(at.repo), false);
  assert.match(shown, /no description in Git history, so none is written: 000-old/);

  await move(at);
  assert.doesNotMatch(note(at, "decisions.md"), /tickets\/000-old/);
  assert.match(note(at, "decisions.md"), /000-old[\s\S]*It was done long ago\.[\s\S]*- kept/);
  assert.equal(note(at, "releases/v1.0.0.md"), "## New\n\n- The first one\n");
  assert.equal(existsSync(join(at.repo, "docs/ADR.md")), false);
  assert.equal(existsSync(join(at.home, "releases/v1.0.0.md")), false);
  assert.equal(hasMoved(at.repo), true);
  assert.deepEqual(await move(at), ["These records have already moved."]);
});

test("a key is refused with the name of the note and never the value, and the old place stays", async () => {
  const value = ["ghp", "_", "Ab1".repeat(12)].join("");
  const at = world({ files: { "docs/ADR.md": `# Decision log\n\n## 000-old: An old one\n\nMerged: 2026-01-02\n\nThe value was ${value}\n` } });
  await assert.rejects(move(at), (error) => /app\/decisions\.md looks like it holds a key/.test(error.message) && !error.message.includes(value));
  assert.equal(existsSync(join(at.repo, "docs/ADR.md")), true);
  assert.equal(hasMoved(at.repo), false);
  assert.deepEqual(readdirSync(at.notes), []);

  const run = world({ ticket: `${TICKET}\nUse ${value} here.\n` });
  await move(run);
  assert.equal(await runOnce(run.config, run.state), "merged");
  assert.match(run.alert("app-notes-unsaved"), /tickets\/001-thing\.md/);
  assert.equal(run.alert("app-notes-unsaved").includes(value), false);
  assert.equal(note(run, `tickets/${ID}.md`), undefined);
  assert.deepEqual(queuedNames(run.home), [ID]);
  await release(run.config, releaseArgs([]));
  assert.match(run.alert("app-notes-unsaved"), /tickets\/001-thing\.md/);

  const hand = world();
  await move(hand);
  put(hand.notes, "app/decisions.md", `${note(hand, "decisions.md")}\n${value}\n`);
  assert.equal(await runOnce(hand.config, hand.state), "merged");
  assert.match(hand.alert("app-notes-unsaved"), /app\/decisions\.md/);
  assert.throws(() => git(hand.notes, "grep", "-q", value, "HEAD"));
});

test("without the folder nothing new starts and nothing is released, and both go on when it is back", async () => {
  const at = world();
  await move(at);
  unplug(at);

  assert.equal(await runOnce(at.config, at.state), "no notes");
  assert.equal(at.calls(), 0);
  assert.match(at.alert("notes-folder"), /cannot be read/);
  assert.deepEqual([queue(at.config, at.state), held(at.config, at.state)], [[ID], []]);
  await assert.rejects(release(at.config, releaseArgs([])), /nothing was released/);
  assert.equal(existsSync(at.notes), false);

  plugIn(at);
  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.equal(at.alert("notes-folder"), undefined);
  assert.deepEqual(entriesIn(at), [`## ${ID}: Count the herons`]);
});

test("a breaking ticket still goes through, and what it wrote arrives once when the folder is back", async () => {
  const at = world({ ticket: `${TICKET}Breaking: yes\n` });
  await move(at);
  unplug(at);

  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.deepEqual(queuedNames(at.home), [ID]);
  assert.equal(existsSync(at.notes), false);

  plugIn(at);
  await tidyUp(at.config, at.state);
  await tidyUp(at.config, at.state);
  assert.deepEqual(queuedNames(at.home), []);
  assert.deepEqual(entriesIn(at), [`## ${ID}: Count the herons`]);
  assert.match(note(at, `tickets/${ID}.md`), /Count the herons/);
});

test("a running ticket waits before it needs the folder and goes on by itself", async () => {
  const at = world({ plan: (notes) => [{ ...GOOD, remove: [join(notes, "app/decisions.md")] }, PASS] });
  await move(at);
  const saved = note(at, "decisions.md");
  const run = runOnce(at.config, at.state);
  await until(() => at.alert("app-notes-missing"), "no alert about the missing log");
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(at.calls(), 1);

  put(at.notes, "app/decisions.md", saved);
  assert.equal(await run, "merged");
  assert.equal(at.calls(), 2);
  assert.deepEqual(entriesIn(at), [`## ${ID}: Count the herons`]);
});

test("a folder that never answers is given up on, and the alert says what to allow and where", async (t) => {
  const at = world();
  await move(at);
  rmSync(join(at.notes, "app/decisions.md"));
  execFileSync("mkfifo", [join(at.notes, "app/decisions.md")]);
  process.env.ACHENTIC_NOTES_LIMIT_MS = "700";
  t.after(() => (process.env.ACHENTIC_NOTES_LIMIT_MS = PATIENT_MS));

  const started = Date.now();
  assert.equal(await lookAtNotes(at.home, at.state), "silent");
  assert.ok(Date.now() - started < 30_000);
  assert.match(at.alert("notes-folder"), /does not answer\n.*System Settings > Privacy & Security/);

  rmSync(join(dirname(at.home), "alerts", "notes-folder.txt"));
  writeFileSync(join(at.home, "repo"), at.repo);
  const server = createMissionControl({ home: dirname(at.home), claudeHome: join(at.root, "claude"), token: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const page = await fetch(`http://127.0.0.1:${server.address().port}/api/overview`);
  assert.equal(page.status, 200);
  await until(() => at.alert("notes-folder"), "mission control raised no alert");
  assert.match(at.alert("notes-folder"), /does not answer/);
  assert.deepEqual(readdirSync(join(dirname(at.home), "alerts")), ["notes-folder.txt"]);
});

test("a project that has not moved keeps its log in the repository, even with a folder set", async () => {
  const at = world();
  assert.equal(hasMoved(at.repo), false);
  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.match(text(join(at.repo, "docs/ADR.md")), /001-thing: Count the herons/);
  assert.deepEqual(readdirSync(at.notes), []);
  markMoved(at.repo);
  delete process.env.ACHENTIC_NOTES;
  assert.equal(await lookAtNotes(at.home, at.state), "unset");
});

test("a project that has not moved gets no log made from its history", () => {
  const at = world();
  git(at.repo, "rm", "-q", `tickets/ready/${ID}.md`);
  git(at.repo, "commit", "-q", "-m", `${ID}: the work files leave the branch`);
  assert.deepEqual([readLog(at.repo), logAt(at.repo, "main"), ticketTextAt(at.repo, "main", ID)], [[], [], undefined]);
  markMoved(at.repo);
  assert.deepEqual([readLog(at.repo)[0].id, logAt(at.repo, "main")[0].id], [ID, ID]);
  assert.match(ticketTextAt(at.repo, "main", ID), /Count the herons/);
});

test("a fix released alone counts in its version, also without a log", async () => {
  const at = world();
  await move(at);
  await runOnce(at.config, at.state);
  await release(at.config, releaseArgs([]));
  merge(at, "002-other", "002-other: More (#2)");
  merge(at, "003-fix", "Merge agent/003-fix: approved by the owner", "--no-ff");

  await release(at.config, releaseArgs(["--fix", "--only", "003-fix"]));

  assert.deepEqual(ticketsAt(at.repo, "v1.0.1").sort(), [ID, "003-fix"]);
  assert.deepEqual(releaseStatus(at.repo, at.home, "main").waiting.map((one) => one.id), ["002-other"]);
  assert.match(note(at, "releases/releases.md"), /\[1\.0\.1\].*\[003-fix\]/);
});

test("a squash merge whose ticket file never reached the base branch still counts, in the folder's words", async () => {
  const at = world();
  await move(at);
  await runOnce(at.config, at.state);
  await release(at.config, releaseArgs([]));
  put(at.repo, "quiet.txt", "y");
  git(at.repo, "add", "-A");
  git(at.repo, "commit", "-q", "-m", "004-quiet: A quiet fix (#9)");
  const ticket = "# Quiet\n\nShort name: Quiet fix\nIn one sentence: The pond stays quiet.\nChange: fixed\n";
  put(at.notes, "app/decisions.md", withEntries(note(at, "decisions.md"), [composeEntry({ id: "004-quiet", ticket, date: "2026-12-31" })]));

  const said = await release(at.config, releaseArgs([]));

  assert.match(said.join("\n"), /## Fixed\n\n- The pond stays quiet\./);
});

test("a moved project's leftover work files reach the folder although history already names the ticket", async () => {
  const at = world();
  await move(at);
  put(at.repo, "docs/work/005-hand/4-test/verdict.md", "DECIDED: merged by hand\n\nVERDICT: PASS\n");
  git(at.repo, "add", "-A");
  git(at.repo, "commit", "-q", "-m", "005-hand: Merged by hand (#4)");

  await bringOverFirst(at.config, at.state);
  await tidyUp(at.config, at.state);

  assert.match(note(at, "decisions.md"), /## 005-hand[\s\S]*- merged by hand/);
  assert.deepEqual(queuedNames(at.home), []);
});

test("a record waiting to be written arrives once its merge is on the base branch, whatever the ticket's status says", async () => {
  const at = world();
  await move(at);
  queueRecord(at.home, "002-hand", { entry: composeEntry({ id: "002-hand", date: "2026-12-31" }) });
  merge(at, "002-hand", "002-hand: Merged by the owner (#2)");
  at.state.setTicket("002-hand", { status: "blocked", branch: "agent/002-hand" });

  await tidyUp(at.config, at.state);

  assert.match(note(at, "decisions.md"), /## 002-hand/);
});

test("a project does not move while a reviewed ticket still waits to be merged", async () => {
  const at = world();
  at.state.setTicket("002-stuck", { status: "blocked", branch: "agent/002-stuck", verdict: "PASS" });

  await assert.rejects(move(at), /002-stuck must be merged or sent back first\. Nothing was changed/);
});

test("a removal of the old log that will not merge is said aloud, and the move can be run again", async () => {
  const at = world();
  await move(at);
  const gh = join(at.root, "gh.sh");
  writeFileSync(gh, '#!/bin/sh\necho \'{"state":"CLOSED","mergeable":"UNKNOWN","statusCheckRollup":[]}\'\n', { mode: 0o755 });
  at.state.setBringOver({ number: 4, url: "u", branch: "agent/records-moved" });

  await settleBringOver({ ...at.config, ghBin: gh }, at.state);

  assert.match(at.alert("app-records-move"), /move-records --yes/);
  assert.equal(at.state.getBringOver(), undefined);
});

test("tickets published in one pull request are all found in history", async () => {
  const at = world();
  await move(at);
  put(at.repo, "tickets/ready/002-two.md", "# Two\n");
  git(at.repo, "add", "-A");
  git(at.repo, "commit", "-q", "-m", "002-two: filed");
  git(at.repo, "rm", "-q", `tickets/ready/${ID}.md`, "tickets/ready/002-two.md");
  git(at.repo, "commit", "-q", "-m", `${ID} to 002-two: 2 tickets (#5)`);

  assert.deepEqual(logAt(at.repo, "main").map((entry) => entry.id).sort(), [ID, "002-two"]);
});

async function breakingPastAWaitingTicket(limit) {
  const other = { write: { "urgent.txt": "x" }, commit: true };
  const at = world({ plan: (notes) => [{ ...GOOD, remove: [join(notes, "app/decisions.md")] }, other, PASS, PASS], extra: { poolPollMs: 50 } });
  limit(dirname(at.home));
  await move(at);
  const saved = note(at, "decisions.md");
  const run = runOnce(at.config, at.state);
  await until(() => at.alert("app-notes-missing"), "no alert about the missing log");
  put(at.repo, "tickets/ready/002-urgent.md", "# Urgent\n\n## Goal\nMend it.\n\nBreaking: yes\n");
  git(at.repo, "add", "-A");
  git(at.repo, "commit", "-q", "-m", "002-urgent: filed");

  await until(() => at.state.tickets["002-urgent"]?.status === "merged", "the breaking ticket did not go through").catch(() => {});
  const first = at.state.tickets["002-urgent"]?.status;
  put(at.notes, "app/decisions.md", saved);
  await run;

  assert.equal(first, "merged");
}

test("a breaking ticket starts although the only place is held by a ticket waiting for the folder", () => breakingPastAWaitingTicket(() => {}));

test("a breaking ticket starts although the waiting ticket holds the only agent of the total", () => breakingPastAWaitingTicket((root) => setLimit(root, "total", 1)));

test("a run that waits for the folder does not end because mission control holds the lock for a moment", async () => {
  const at = world();
  const answers = ["no notes", "locked", "idle"];

  assert.deepEqual(await runAll(at.config, at.state, { once: async () => answers.shift(), sleep: async () => {} }), ["no notes", "idle"]);
});

test("asking for the status never raises an alert about the folder", async () => {
  const at = world();
  await move(at);
  const env = { ...process.env, ACHENTIC_HOME: dirname(at.home) };
  delete env.ACHENTIC_NOTES;

  execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", at.repo], { env, stdio: "ignore" });

  assert.equal(at.alert("notes-folder"), undefined);
});

test("moving again from a fresh clone keeps what the folder already says about a ticket", async () => {
  const at = world();
  await move(at);
  await runOnce(at.config, at.state);
  git(at.repo, "config", "--unset", "achentic.recordsMoved");

  await move(at);

  assert.match(note(at, "decisions.md"), /- kept it small/);
  assert.equal(entriesIn(at).length, 1);
});

test("a reject or a second try that comes after the merge keeps the record that still waits to be written", async () => {
  const at = world({ ticket: `${TICKET}Breaking: yes\n` });
  await move(at);
  unplug(at);
  await runOnce(at.config, at.state);
  assert.deepEqual(queuedNames(at.home), [ID]);

  sendBack(at.config, at.state, ID);
  assert.deepEqual(queuedNames(at.home), [ID]);

  plugIn(at);
  await tidyUp(at.config, at.state);
  assert.deepEqual(entriesIn(at), [`## ${ID}: Count the herons`]);
});

test("a run with one ticket that ends and another that waits for the folder waits too", async () => {
  const stuck = { write: { "urgent.txt": "x", bad: "x" }, commit: true };
  const at = world({ plan: [stuck], ticket: `${TICKET}Breaking: yes\n`, files: { "tickets/ready/002-later.md": "# Later\n" } });
  await move(at);
  unplug(at);

  assert.equal(await runOnce(at.config, at.state), "blocked, no notes");

  const answers = ["blocked, no notes", "no notes", "idle"];
  assert.deepEqual(await runAll(at.config, at.state, { once: async () => answers.shift(), sleep: async () => {} }), ["blocked, no notes", "no notes", "idle"]);
});

test("a run does not wait for a setting it cannot see change", async () => {
  const at = world();
  delete process.env.ACHENTIC_NOTES;

  const answers = ["no notes"];

  assert.deepEqual(await runAll(at.config, at.state, { once: async () => answers.shift(), sleep: async () => {} }), ["no notes"]);
});

test("a folder that reads but cannot be written keeps one alert until the record is in", async () => {
  const at = world();
  await move(at);
  put(at.notes, "app/tickets", "in the way");

  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.match(at.alert("app-notes-unsaved"), /could not be written: 001-thing/);
  assert.equal(at.alert("notes-folder"), undefined);

  rmSync(join(at.notes, "app/tickets"));
  await tidyUp(at.config, at.state);
  assert.equal(at.alert("app-notes-unsaved"), undefined);
  assert.deepEqual(entriesIn(at), [`## ${ID}: Count the herons`]);
});

test("a healthy project does not clear the alert of one whose log is gone", async () => {
  const first = world();
  await move(first);
  const other = join(dirname(first.home), "other");
  rmSync(join(first.notes, "app/decisions.md"));
  put(first.notes, "other/decisions.md", "# Decision log\n");

  await lookAtNotes(first.home, first.state);
  await lookAtNotes(other, { dir: other, log: () => {} });

  assert.match(first.alert("app-notes-missing"), /decisions\.md/);
  assert.equal(first.alert("notes-folder"), undefined);
});

test("an edit made by hand is kept in the history before a record is added", async () => {
  const at = world();
  await move(at);
  put(at.notes, "app/decisions.md", `${note(at, "decisions.md")}\nA line somebody typed.\n`);

  await runOnce(at.config, at.state);

  assert.equal(git(at.notes, "show", "HEAD~1:app/decisions.md").includes("A line somebody typed."), true);
});

test("a folder that was renamed with its history still takes records", async () => {
  const at = world();
  await move(at);
  const renamed = join(at.root, "disk", "Records");
  renameSync(at.notes, renamed);
  renameSync(`${at.notes}.git`, `${renamed}.git`);
  process.env.ACHENTIC_NOTES = renamed;
  at.notes = renamed;

  assert.equal(await runOnce(at.config, at.state), "merged");

  assert.deepEqual(queuedNames(at.home), []);
  assert.match(git(renamed, `--git-dir=${renamed}.git`, `--work-tree=${renamed}`, "log", "-1", "--format=%s"), /001-thing: finished/);
});

test("a removal of the old log that fails its checks can be run again", async () => {
  const at = world();
  await move(at);
  at.state.setBringOver({ number: 4, url: "u", branch: "agent/records-moved", stuck: "fails its checks" });

  assert.deepEqual(await move(at), ["These records have already moved."]);
});

const FAKE_TOKEN = ["ghp", "_", "Ab1".repeat(12)].join("");

test("a key on a Feature or Epic line never reaches an alert or a file name", async () => {
  for (const label of ["Feature", "Epic"]) {
    const at = world({ ticket: TICKET.replace(new RegExp(`^${label}: .*$`, "m"), `${label}: ${FAKE_TOKEN}`) });
    await move(at);

    assert.equal(await runOnce(at.config, at.state), "merged");

    assert.match(at.alert("app-notes-unsaved"), /tickets\/001-thing\.md/, label);
    assert.equal(at.alert("app-notes-unsaved").includes(FAKE_TOKEN), false, label);
    assert.deepEqual(filesUnder(at.notes).filter((file) => file.includes(FAKE_TOKEN)), [], label);
  }
});

test("a move never prints a key that a finished ticket's Feature line holds", async () => {
  const at = world({ ticket: TICKET.replace("Feature: Pond watch", `Feature: ${FAKE_TOKEN}`) });
  git(at.repo, "rm", "-q", `tickets/ready/${ID}.md`);
  git(at.repo, "commit", "-q", "-m", `${ID}: the work files leave the branch`);

  const shown = (await move(at, false)).join("\n");

  assert.equal(shown.includes(FAKE_TOKEN), false);
  await assert.rejects(move(at), (error) => /tickets\/001-thing\.md looks like it holds a key/.test(error.message) && !error.message.includes(FAKE_TOKEN));
});

test("the shapes of the keys in use are refused, and what only looks alike is saved", async () => {
  const at = world();
  await move(at);
  const hex = (length) => "0123456789abcdef".repeat(4).slice(0, length);
  const mixed = (length) => "aB3dE6gH9jK2mN5pQ8sT1vW4yZ7".repeat(4).slice(0, length);
  const save = (text) => ask(at.home, { op: "save", files: { "releases/one.md": `${text}\n` }, message: "one" });
  const keys = {
    "Grafana service account": ["glsa", mixed(32), hex(8)].join("_"),
    "Grafana Cloud": ["glc", mixed(48)].join("_"),
    Tailscale: ["tskey", "auth", "kAbc123CNTRL", mixed(32)].join("-"),
    npm: ["npm", mixed(36)].join("_"),
    GlitchTip: `the token is ${hex(64)}`,
    "error tracker address": `https://${hex(32)}@errors.example.test/4`,
    "password with signs": ["password", "Hunter-two!longone9"].join(": "),
  };
  const harmless = [`image sha256:${hex(64)}`, `sha256=${hex(64)}`, `file-sha256-${hex(64)}`, `SHA-256 is ${hex(64)}`, `commit ${hex(40)}`, "password: ask the owner for it", "https://errors.example.test/4"];

  for (const [name, value] of Object.entries(keys)) assert.deepEqual(await save(value), { refused: "app/releases/one.md" }, name);
  for (const value of harmless) assert.deepEqual(await save(value), { saved: true }, value);
});

test("a save waits while another project writes to the folder's history", async () => {
  const at = world();
  await move(at);
  const lock = `${at.notes}.git/index.lock`;
  writeFileSync(lock, "");

  const saving = ask(at.home, { op: "save", files: { "releases/one.md": "x\n" }, message: "one" });
  const freed = setTimeout(() => rmSync(lock), 2000);

  assert.deepEqual(await saving, { saved: true });
  clearTimeout(freed);
});

test("running the move again keeps a correction made in the folder, and says so", async () => {
  const log = "# Decision log\n\n## 000-old: An old one\n\nMerged: 2026-01-02\n\nIt was done long ago.\n";
  const at = world({ files: { "docs/ADR.md": log } });
  await move(at);
  git(at.repo, "revert", "--no-edit", "HEAD");
  put(at.notes, "app/decisions.md", note(at, "decisions.md").replace("long ago", "in spring"));

  assert.match((await move(at, false)).join("\n"), /kept as the folder says it: 000-old/);
  await move(at);

  assert.match(note(at, "decisions.md"), /It was done in spring\./);
  assert.doesNotMatch(note(at, "decisions.md"), /long ago/);
  assert.equal(existsSync(join(at.repo, "docs/ADR.md")), false);
});

test("a log line that would be lost stops the move before anything is written, and arrives once the line is mended", async () => {
  const log = "# Decision log\n\n## 000-old: An old one\n\nMerged: 2026-01-02\nA line in an odd place\nIt was done.\n";
  const at = world({ files: { "docs/ADR.md": log } });

  await assert.rejects(move(at, false), /would not come through/);
  await assert.rejects(move(at), /would not come through/);
  assert.equal(existsSync(join(at.repo, "docs/ADR.md")), true);
  assert.deepEqual(readdirSync(at.notes), []);

  put(at.repo, "docs/ADR.md", "# Decision log\n\n## 000-old: An old one\n\nMerged: 2026-01-02\n\nIt was done.\n\n- A line in an odd place\n");
  git(at.repo, "commit", "-q", "-am", "mend the log");
  await move(at);

  assert.match(note(at, "decisions.md"), /A line in an odd place/);
});

test("a very long key on the Epic line stops nothing and is printed nowhere", async () => {
  const long = ["eyJ", "a".repeat(300), ".eyJ", "b".repeat(300), ".", "c".repeat(40)].join("");
  const said = [];
  const at = world({ ticket: TICKET.replace("Epic: E-1", `Epic: ${long}`), files: { "tickets/epics/E-1.md": "# Watching\n" }, extra: { log: (line) => said.push(line) } });
  await move(at);

  assert.equal(await runOnce(at.config, at.state), "merged");

  assert.equal([...said, at.alert("app-notes-unsaved"), JSON.stringify(at.state.tickets)].join("\n").includes(long), false);
  assert.match(at.alert("app-notes-unsaved"), /tickets\/001-thing\.md/);
});

function gitsStarted(at, work) {
  const trace = join(at.root, "git-trace.json");
  writeFileSync(trace, "");
  process.env.GIT_TRACE2_EVENT = trace;
  try {
    work();
  } finally {
    delete process.env.GIT_TRACE2_EVENT;
  }
  return text(trace).split("\n").filter((line) => line.includes('"event":"start"')).length;
}

test("reading the queue starts no more git with many finished tickets than with one, and none when nothing changed", async () => {
  const at = world();
  await move(at);
  merge(at, "002-a", "002-a: More (#2)");
  put(at.repo, "tickets/ready/009-next.md", "# Next\n\nDepends on: 002-a\n");
  const withOne = gitsStarted(at, () => queue(at.config, at.state));
  for (const id of ["003-b", "004-c", "005-d", "006-e"]) merge(at, id, `${id}: More (#3)`);

  let ready;
  const withFive = gitsStarted(at, () => (ready = queue(at.config, at.state)));
  const again = gitsStarted(at, () => queue(at.config, at.state));

  assert.deepEqual(ready, [ID, "009-next"]);
  assert.deepEqual([withFive, again], [withOne, 0]);

  const plain = world();
  queue(plain.config, plain.state);
  assert.equal(gitsStarted(plain, () => queue(plain.config, plain.state)), 0);
});
