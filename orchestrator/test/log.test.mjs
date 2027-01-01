import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { composeEntry, parseLog, unionLog, withEntries } from "../../sensors/lib/log.mjs";
import { nextId, today } from "../../sensors/lib/tickets.mjs";
import { bringOver, closeOut } from "../lib/closing.mjs";
import { applyDecisions, request, shipOrMerge } from "../lib/decisions.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tidy, tidyReport } from "../lib/tidy.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function put(repo, path, text) {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function commit(repo, files, message) {
  for (const [path, text] of Object.entries(files)) put(repo, path, text);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "--allow-empty", "-m", message);
}

function project(files = {}) {
  const root = tempDir("log-");
  const repo = join(root, "app");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  commit(repo, { "scripts/gates.sh": "true\n", ...files }, "init");
  const state = openState(join(root, "state"));
  return { root, repo, state, config: { repo, base: "main", gates: "sh scripts/gates.sh", gatesTimeoutMs: 20_000, dailyCap: 3 } };
}

const ENTRY = /^## [^\s:]+: .+\n\nMerged: \d{4}-\d{2}-\d{2}( · Short name: [^·\n]+)?( · (Change: (new|improved|fixed)|Version: (major|minor|fix)))?( · Pull request: #\d+)?\n\n.+(\n\n(- .+\n?){1,3})?$/;

function assertLog(text) {
  const blocks = text.split(/^(?=## )/m).slice(1).map((block) => block.trimEnd());
  for (const block of blocks) assert.match(block, ENTRY);
  const days = parseLog(text).entries.map((entry) => entry.date);
  assert.deepEqual(days, [...days].sort().reverse());
  return blocks.length;
}

test("an entry holds the id, title, day, version, pull request, one sentence and at most three decisions", () => {
  const ticket = "# Dark mode\n\nIn one sentence: The app can be dark.\nChange: new\n\n## Goal\nGoal.\n";
  const verdict = "DECIDED: One.\nDECIDED: Two.\nDECIDED: Three.\nDECIDED: Four.\nVERDICT: PASS\n";
  const entry = composeEntry({ id: "A-2", ticket, verdict, date: "2026-02-02", pr: 7 });
  assert.deepEqual(entry, { id: "A-2", title: "Dark mode", date: "2026-02-02", change: "new", pr: 7, sentence: "The app can be dark.", decided: ["Two.", "Three.", "Four."] });
  const older = composeEntry({ id: "A-1", ticket: "# Old\n\n## Goal\nFirst sentence. Second.\n", verdict: "VERDICT: PASS+NOTES\n", date: "2026-01-01" });
  const text = withEntries(withEntries(undefined, [entry]), [older]);
  assert.equal(assertLog(text), 2);
  assert.deepEqual(parseLog(text).entries, [entry, { ...older, pr: undefined }]);
  assert.equal(older.sentence, "First sentence.");
  assert.deepEqual(older.decided, ["It passed its review, with minor notes."]);
});

test("this repository's own decision log keeps the form and the order", () => {
  assert.ok(assertLog(readFileSync(join(here, "../../docs/ADR.md"), "utf8")) >= 50);
});

test("a ticket number that only the log still knows is not given out again", () => {
  const { repo } = project({ "docs/ADR.md": withEntries(undefined, [composeEntry({ id: "APP-41", date: "2026-01-01" })]) });
  assert.equal(nextId(repo), "APP-42");
});

const LEFTOVERS = {
  "tickets/ready/T-1.md": "# One\n\nVersion: minor\nPreview: /one\n",
  "docs/work/T-1/4-test/verdict.md": "VERDICT: PASS\n",
  "tickets/ready/T-2.md": "# Two\n",
};

test("the tickets merged before are brought over once, before the next ticket starts", async () => {
  const { repo, config, state } = project(LEFTOVERS);
  const planFile = join(repo, "..", "plan.json");
  writeFileSync(planFile, JSON.stringify([{ write: { "two.txt": "2" }, commit: true }, { result: "VERDICT: FAIL" }]));
  process.env.FAKE_PLAN = planFile;
  Object.assign(config, { claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus", maxAttempts: 1, buildMaxUsd: 1, verdictMaxUsd: 1, buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, gatesTimeoutMs: 20_000 });
  await runOnce(config, state);
  assert.equal(existsSync(join(repo, "docs/work/T-1")), false);
  assert.equal(existsSync(join(repo, "tickets/ready/T-1.md")), false);
  assert.ok(existsSync(join(repo, "tickets/ready/T-2.md")));
  assert.deepEqual(parseLog(readFileSync(join(repo, "docs/ADR.md"), "utf8")).entries.map((entry) => entry.id), ["T-1"]);
  assert.equal(state.tickets["T-1"].preview, "/one");
    const count = git(repo, "rev-list", "--count", "main");
  await runOnce(config, state);
  assert.equal(git(repo, "rev-list", "--count", "main"), count);
});

test("a project whose documentation standard would reject the log keeps its files until the standard allows it", () => {
  const standard = (ignore) => JSON.stringify({ pages: [{ match: "README.md" }], ignore });
  const { repo, config } = project({ ...LEFTOVERS, "scripts/docs-standard.json": standard([]) });
  closeOut(config, "T-1");
  assert.ok(existsSync(join(repo, "docs/work/T-1/4-test/verdict.md")));
  assert.equal(existsSync(join(repo, "docs/ADR.md")), false);
  put(repo, "scripts/docs-standard.json", standard(["docs/ADR.md"]));
  closeOut(config, "T-1");
  assert.equal(existsSync(join(repo, "docs/work/T-1")), false);
  assert.ok(existsSync(join(repo, "docs/ADR.md")));
});

const ids = (text) => parseLog(text).entries.map((entry) => entry.id);
const logOf = (...entries) => withEntries(undefined, entries.map(([id, date = "2026-03-03"]) => composeEntry({ id, date })));

test("joining two logs puts only the newer side's own entries on top, and a shared entry keeps its newer day", () => {
  const joined = unionLog(logOf(["A-3"], ["A-0", "2026-03-04"]), logOf(["A-2"], ["A-1"], ["A-0"]));
  assert.deepEqual(ids(joined), ["A-0", "A-3", "A-2", "A-1"]);
  assert.deepEqual(ids(unionLog(logOf(["A-3"], ["A-0"]), logOf(["A-2"], ["A-0"]))), ["A-3", "A-2", "A-0"]);
});

test("tickets brought over go below a logged ticket that merged after them", () => {
  const { repo, config } = project({ ...LEFTOVERS, "docs/ADR.md": logOf(["T-9", today()]) });
  bringOver(config, ["T-1"], { "T-9": { status: "merged", mergedAt: new Date(Date.now() + 60_000).toISOString() } });
  assert.deepEqual(ids(readFileSync(join(repo, "docs/ADR.md"), "utf8")), ["T-9", "T-1"]);
});

test("tickets open side by side and merged on this machine land newest first", async () => {
  const { repo, config, state } = project({ "docs/ADR.md": logOf(["A-0", today()]) });
  for (const id of ["A-1", "A-2", "A-3"]) {
    branch(repo, `agent/${id}`);
    state.setTicket(id, { status: "review", branch: `agent/${id}`, verdict: "PASS" });
  }
  for (const id of ["A-1", "A-3", "A-2"]) await shipOrMerge(config, state, id);
  assert.deepEqual(ids(readFileSync(join(repo, "docs/ADR.md"), "utf8")), ["A-2", "A-3", "A-1", "A-0"]);
});

test("merging a ticket that failed after an earlier pass is logged as merged by hand", async () => {
  const { repo, config, state } = project({ "tickets/ready/T-1.md": "# One\n" });
  git(repo, "switch", "-q", "-c", "agent/T-1");
  commit(repo, { "docs/work/T-1/4-test/verdict.md": "VERDICT: PASS\n" }, "judged");
  git(repo, "switch", "-q", "main");
  state.setTicket("T-1", { status: "blocked", branch: "agent/T-1", reason: "failed since" });
  request(state.dir, "T-1", "merge");
  await applyDecisions(config, state);
  assert.match(readFileSync(join(repo, "docs/ADR.md"), "utf8"), /It was merged by hand, without a passing review\./);
});

test("a merge of a branch that is checked out elsewhere stops the ticket, not the run", async () => {
  const { root, repo, config, state } = project({ "tickets/ready/T-1.md": "# One\n" });
  git(repo, "worktree", "add", "-q", "-b", "agent/T-1", join(root, "mine"));
  state.setTicket("T-1", { status: "review", branch: "agent/T-1", verdict: "PASS" });
  request(state.dir, "T-1", "merge");
  await applyDecisions(config, state);
  assert.equal(state.tickets["T-1"].status, "blocked");
});

test("a merge asked for while the clone is on another branch never moves the base to it", async () => {
  const { repo, config, state } = project({ "tickets/ready/T-1.md": "# One\n" });
  branch(repo, "agent/T-1");
  git(repo, "switch", "-q", "-c", "my-idea");
  commit(repo, { "idea.txt": "x" }, "idea");
  const base = git(repo, "rev-parse", "main");
  state.setTicket("T-1", { status: "review", branch: "agent/T-1", verdict: "PASS" });
  await shipOrMerge({ ...config, gates: "test ! -e agent-T-1.txt" }, state, "T-1");
  assert.equal(state.tickets["T-1"].status, "blocked");
  assert.equal(git(repo, "rev-parse", "main"), base);
});

test("a person's staged file is never committed into a ticket's branch", async () => {
  const { repo, config, state } = project({ "tickets/ready/T-1.md": "# One\n" });
  branch(repo, "agent/T-1");
  put(repo, "private.txt", "mine");
  git(repo, "add", "private.txt");
  state.setTicket("T-1", { status: "review", branch: "agent/T-1", verdict: "PASS" });
  await shipOrMerge(config, state, "T-1");
  assert.equal(state.tickets["T-1"].status, "blocked");
  assert.equal(git(repo, "log", "--all", "--format=%h", "--", "private.txt"), "");
});

test("a branch checked out elsewhere blocks a pull request merge without ending the run", async () => {
  const { root, repo, config, state } = project({ "tickets/ready/T-1.md": "# One\n" });
  git(repo, "worktree", "add", "-q", "-b", "agent/T-1", join(root, "mine"));
  state.setTicket("T-1", { status: "review", branch: "agent/T-1", verdict: "PASS" });
  request(state.dir, "T-1", "merge");
  await applyDecisions({ ...config, merge: "pr" }, state);
  assert.equal(state.tickets["T-1"].status, "blocked");
});

test("what the owner writes under an entry survives the next ticket's close-out", () => {
  const first = withEntries(undefined, [composeEntry({ id: "A-1", date: "2026-01-01" })]);
  const next = withEntries(`${first}\nThe owner's own paragraph.\n`, [composeEntry({ id: "A-2", date: "2026-01-02" })]);
  assert.match(next, /## A-1: A-1[\s\S]*\nThe owner's own paragraph\.\n/);
  assert.equal(withEntries(next, []), next);
  assert.match(withEntries(first.replace("\n\nA-1\n", "\n\nA-1\nTyped right under it.\n"), []), /\nTyped right under it\.\n/);
});

test("a project whose standard rejects the log is told so by status, with what to change", () => {
  const { root, repo } = project({ "scripts/docs-standard.json": JSON.stringify({ pages: [{ match: "README.md" }], ignore: [] }) });
  const env = { ...process.env, ACHENTIC_HOME: join(root, "home"), ACHENTIC_TIDY_DOCKER: "off" };
  const said = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], { env, encoding: "utf8" });
  assert.match(said, /^needs you: .*add "docs\/ADR\.md" to its "ignore" list$/m);
});

function branch(repo, name) {
  git(repo, "switch", "-q", "-c", name, "main");
  commit(repo, { [`${name.replaceAll("/", "-")}.txt`]: name }, name);
  git(repo, "switch", "-q", "main");
}

function stash(repo, message) {
  put(repo, "loose.txt", message);
  git(repo, "stash", "push", "-q", "--include-untracked", "-m", message);
}

function output(state, name) {
  state.saveOutput(name, JSON.stringify({ modelUsage: { "claude-sonnet-5-6": { costUSD: 1 } }, session_id: "s1" }));
}

function mixed() {
  const made = project();
  const { repo, state } = made;
  for (const name of ["agent/T-1", "stale/T-1-123", "kept/T-1", "agent/T-2", "agent/T-3", "stale/T-4-5", "mine", "stale/T-1-mine"]) branch(repo, name);
  const origin = join(made.root, "origin.git");
  git(made.root, "init", "-q", "--bare", origin);
  git(repo, "remote", "add", "origin", origin);
  git(repo, "push", "-q", "origin", "agent/T-1", "agent/T-2", "mine");
  stash(repo, "orchestrator T-1");
  stash(repo, "orchestrator T-2");
  stash(repo, "my own work");
  const old = new Date(Date.now() - 30 * 86_400_000).toISOString();
  state.setTicket("T-1", { status: "merged", branch: "agent/T-1", mergedAt: old, mergedHead: git(repo, "rev-parse", "agent/T-1") });
  state.setTicket("T-2", { status: "blocked", branch: "agent/T-2" });
  state.setTicket("T-3", { status: "resume", branch: "agent/T-3" });
  state.setTicket("T-4", { status: "rejected", branch: "stale/T-4-5" });
  for (const id of ["T-1", "T-2", "T-10"]) output(state, `${id}-builder-1.json`);
  state.recordRun({ ticket: "T-1", role: "builder", attempt: 1, model: "sonnet" });
  return made;
}

const names = (repo) => git(repo, "for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n");

test("a dry run lists what would go and removes nothing", async () => {
  const { config, repo, state } = mixed();
  const before = names(repo);
  const items = await tidy(config, state, { dryRun: true });
  assert.deepEqual(items.map((item) => item.name).sort(), ["T-1-builder-1.json", "On main: orchestrator T-1", "agent/T-1", "agent/T-1", "kept/T-1", "stale/T-1-123"].sort());
  assert.ok(items.find((item) => item.kind === "saved output").bytes > 0);
  assert.deepEqual(names(repo), before);
  assert.equal(existsSync(join(state.dir, "tidy.json")), false);
});

test("only a merged ticket's things go, each branch and stash into the restore list first", async () => {
  const { config, repo, state } = mixed();
  const tip = git(repo, "rev-parse", "agent/T-1");
  const trees = ["T-1", "T-2"].map((id) => join(state.dir, "worktrees", id));
  for (const tree of trees) git(repo, "worktree", "add", "-q", tree, `agent/${tree.slice(-3)}`);
  await tidy(config, state);
  assert.deepEqual(trees.map((tree) => existsSync(tree)), [false, true]);
  assert.deepEqual(names(repo).sort(),["agent/T-2", "agent/T-3", "main", "mine", "stale/T-1-mine", "stale/T-4-5"]);
  assert.deepEqual(git(repo, "stash", "list", "--format=%gs").split("\n"), ["On main: my own work", "On main: orchestrator T-2"]);
  assert.equal(existsSync(join(state.dir, "logs/T-1-builder-1.json")), false);
  assert.ok(existsSync(join(state.dir, "logs/T-2-builder-1.json")) && existsSync(join(state.dir, "logs/T-10-builder-1.json")));
  const restore = readFileSync(join(state.dir, "restore.tsv"), "utf8");
  assert.match(restore, new RegExp(`\tbranch\tagent/T-1\t${tip}\n`));
  assert.match(restore, new RegExp(`\tbranch on GitHub\tagent/T-1\t${tip}\n`));
  assert.deepEqual(git(repo, "ls-remote", "--heads", "origin").split("\n").map((line) => line.split("\t")[1]), ["refs/heads/agent/T-2", "refs/heads/mine"]);
  assert.equal(restore.trim().split("\n").length, 5);
  const run = JSON.parse(readFileSync(join(state.dir, "runs.jsonl"), "utf8").trim());
  assert.deepEqual([run.models, run.session], [["claude-sonnet-5-6"], "s1"]);
  const report = tidyReport(config, state).join("\n");
  assert.match(report, /^tidied: \d{4}-.*\nlast removal .*: 7 \(checkout /);
  assert.match(report, /held, not merged: branch mine, 0 days old/);
  assert.match(report, /held, not merged: stash "On main: my own work"/);
  assert.doesNotMatch(report, /held, not merged: (branch (agent|kept)\/T-1,|.*orchestrator T-1)/);
});

test("a stash a person makes while the tidy step runs is not the one it drops", async () => {
  const { config, repo, state, root } = mixed();
  const dockerBin = join(root, "docker");
  writeFileSync(dockerBin, `#!/bin/sh\necho late > late.txt\ngit stash push -q -u -m "made meanwhile"\n`);
  chmodSync(dockerBin, 0o755);
  await tidy({ ...config, tidyDocker: true, dockerBin }, state);
  assert.deepEqual(git(repo, "stash", "list", "--format=%gs").split("\n"), ["On main: made meanwhile", "On main: my own work", "On main: orchestrator T-2"]);
});

test("a person's stash that only ends like the orchestrator's is kept", async () => {
  const { config, repo, state } = mixed();
  stash(repo, "wip: orchestrator T-1");
  await tidy(config, state);
  assert.ok(git(repo, "stash", "list", "--format=%gs").split("\n").includes("On main: wip: orchestrator T-1"));
});

test("a preview that starts while the tidy step runs keeps its checkout", async () => {
  const { config, repo, state, root } = mixed();
  const tree = join(state.dir, "preview-tree");
  git(repo, "worktree", "add", "-q", "--detach", tree, "main");
  const dockerBin = join(root, "docker");
  writeFileSync(dockerBin, `#!/bin/sh\necho '{"pid": ${process.pid}}' > "${join(state.dir, "preview-running.json")}"\n`);
  chmodSync(dockerBin, 0o755);
  await tidy({ ...config, tidyDocker: true, dockerBin }, state);
  assert.ok(existsSync(tree));
});

test("a merge time the record holds is not cut down to the day in the log", async () => {
  const { config, state } = project({ "docs/ADR.md": withEntries(undefined, [composeEntry({ id: "T-1", date: "2026-01-02" })]) });
  state.setTicket("T-1", { status: "merged" });
  const at = state.tickets["T-1"].updatedAt;
  await tidy(config, state);
  assert.equal(state.tickets["T-1"].mergedAt, at);
});

test("orchestrator.mjs tidy lists with sizes on a dry run, and removes without it", () => {
  const { root, repo } = project();
  branch(repo, "agent/T-1");
  const home = join(root, "home");
  const state = openState(join(home, "app"));
  state.setTicket("T-1", { status: "merged", branch: "agent/T-1", mergedAt: new Date(0).toISOString(), mergedHead: git(repo, "rev-parse", "agent/T-1") });
  output(state, "T-1-builder-1.json");
  const env = { ...process.env, ACHENTIC_HOME: home, ACHENTIC_TIDY_DOCKER: "off", TMPDIR: root };
  const cli = (...args) => execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "tidy", ...args, "--repo", repo], { env, encoding: "utf8" });
  const listed = cli("--dry-run");
  assert.match(listed, /^branch\t-\tagent\/T-1$/m);
  assert.match(listed, /^saved output\t\d+ KB\tT-1-builder-1\.json$/m);
  assert.match(listed, /^would remove: 2, \d+ KB of files$/m);
  assert.ok(names(repo).includes("agent/T-1"));
  assert.match(cli(), /^removed: 2, \d+ KB of files$/m);
  assert.deepEqual(names(repo), ["main"]);
});

test("saved outputs stay for the days the setting names", async () => {
  const { config, state } = mixed();
  await tidy({ ...config, keepOutputsDays: 60 }, state);
  assert.ok(existsSync(join(state.dir, "logs/T-1-builder-1.json")));
});

test("a preview home goes once no preview uses it, and Docker loses only old build cache", async () => {
  const { config, state, root } = project();
  const previewRoot = join(root, "tmp");
  for (const [name, pid] of [["achentic-preview-live", process.pid], ["achentic-preview-dead", 999_999_999]]) put(previewRoot, `${name}/owner`, String(pid));
  put(previewRoot, "achentic-preview-old/data", "x");
  const past = new Date(Date.now() - 3 * 86_400_000);
  for (const path of ["achentic-preview-old/data", "achentic-preview-old"]) utimesSync(join(previewRoot, path), past, past);
  put(previewRoot, "something-else/data", "x");
  const asked = join(root, "asked");
  const dockerBin = join(root, "docker");
  writeFileSync(dockerBin, `#!/bin/sh\necho "$@" >> ${asked}\nif [ "$2" = df ]; then printf 'Build Cache\\t2GB\\n'; else echo "Total: 1GB"; fi\n`);
  chmodSync(dockerBin, 0o755);
  await tidy({ ...config, previewRoot, tidyDocker: true, dockerBin }, state);
  assert.deepEqual(["live", "dead", "old"].map((name) => existsSync(join(previewRoot, `achentic-preview-${name}`))), [true, false, false]);
  assert.ok(existsSync(join(previewRoot, "something-else")));
  assert.deepEqual(readFileSync(asked, "utf8").trim().split("\n").slice(1), ["builder prune --force --filter until=24h"]);
});
