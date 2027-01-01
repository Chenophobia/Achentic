import assert from "node:assert/strict";
import { readTicketLog } from "../lib/ticketlog.mjs";
import { execFileSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyDecisions, pending, request, sendBack, settleBringOver } from "../lib/decisions.mjs";
import { runAll, runOnce } from "../lib/pipeline.mjs";
import { review } from "../lib/review.mjs";
import { joinChangelog } from "../lib/closing.mjs";
import { composeEntry, parseLog, withEntries } from "../../sensors/lib/log.mjs";
import { today } from "../../sensors/lib/tickets.mjs";
import { logLeftover, pollDelay, syncMerging, updating } from "../lib/ship.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { waitFor } from "./wait-for.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const FIX = { write: { "fix.txt": "y" }, commit: true };
const PASS = { when: "^# Judge", result: passing("looked fine") };
const FIRST_PASS = { result: passing("looked fine") };
const PASS_AGAIN = { result: passing("looked fine after the fix") };
const ID = "001-thing";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, extra = {}) {
  const root = tempDir("ship-");
  const origin = join(root, "origin.git");
  const repo = join(root, "app");
  git(root, "init", "-q", "--bare", "-b", "main", origin);
  git(root, "init", "-q", "-b", "main", repo);
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "remote", "add", "origin", origin);
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, `tickets/ready/${ID}.md`), "# Thing\n");
  for (const [name, text] of Object.entries(extra.tickets ?? {})) writeFileSync(join(repo, `tickets/ready/${name}.md`), text);
  if (extra.checkScript !== undefined) {
    writeFileSync(join(repo, "scripts/check.sh"), extra.checkScript);
    writeFileSync(join(repo, ".gitignore"), ".verify-evidence/\n");
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  git(repo, "push", "-q", "origin", "main");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const gh = join(root, "gh");
  mkdirSync(gh);
  process.env.FAKE_GH = gh;
  const config = {
    repo,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    ghBin: join(here, "fake-gh.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    dailyCap: 8,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    autoMerge: true,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra.config,
  };
  const state = openState(join(root, "state"), extra.now ? { now: extra.now } : {});
  const prs = () => JSON.parse(readFileSync(join(gh, "prs.json"), "utf8"));
  const setPr = (number, patch) => savePrs(gh, prs().map((pull) => (pull.number === number ? { ...pull, ...patch } : pull)));
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  return { root, origin, repo, config, state, gh, prs, setPr, calls };
}

function savePrs(gh, list) {
  writeFileSync(join(gh, "prs.next"), JSON.stringify(list));
  renameSync(join(gh, "prs.next"), join(gh, "prs.json"));
}

function squashMergeOnGitHub(setupResult, branch, mergedBy = "octocat") {
  const { root, origin, gh } = setupResult;
  const work = join(root, `work-${branch.replace("/", "-")}`);
  git(root, "clone", "-q", origin, work);
  git(work, "config", "user.name", "test");
  git(work, "config", "user.email", "test@localhost");
  git(work, "fetch", "-q", "origin", branch);
  git(work, "merge", "-q", "--squash", `origin/${branch}`);
  git(work, "commit", "-q", "-m", `squash of ${branch}`);
  git(work, "push", "-q", "origin", "main");
  const prs = JSON.parse(readFileSync(join(gh, "prs.json"), "utf8"));
  const headRefOid = git(work, "rev-parse", `origin/${branch}`);
  savePrs(gh, prs.map((pull) => (pull.headRefName === branch ? { ...pull, state: "MERGED", mergedBy, headRefOid } : pull)));
}

test("without the setting, or with it set to local, auto-merge still merges on the machine as before", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "merged");
  assert.equal(git(repo, "show", "main:feature.txt"), "x");
});

test("with the pr setting, auto-merge pushes the ticket's own branch, opens its own pull request and asks GitHub to auto-merge it", async () => {
  const { repo, origin, config, state, prs } = setup([GOOD, PASS], { config: { merge: "pr" } });
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(state.tickets[ID].pr.number, 1);
  const [pull] = prs();
  assert.equal(pull.headRefName, `agent/${ID}`);
  assert.equal(pull.title, `${ID}: Thing`);
  assert.equal(pull.isDraft, false);
  assert.equal(pull.autoMergeRequested, true);
  assert.ok(git(origin, "branch", "-a").includes(`agent/${ID}`));
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "rev-parse", "main"), git(origin, "rev-parse", "main"));
  const log = readFileSync(join(state.dir, "orchestrator.log"), "utf8");
  assert.match(log, new RegExp(`${ID}: pull request #1 opened, auto-merge requested`));
  assert.doesNotMatch(log, new RegExp(`${ID}: merged`));
});

test("status prints which pull request a merging ticket is waiting in", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const home = join(dirname(state.dir), "achentic-home");
  mkdirSync(home, { recursive: true });
  cpSync(state.dir, join(home, basename(repo)), { recursive: true });
  const env = { ...process.env, ACHENTIC_HOME: home, ACHENTIC_BASE: config.base, ACHENTIC_GATES: config.gates, ACHENTIC_MERGE: "pr", ACHENTIC_TIDY_DOCKER: "off" };
  const said = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], { env, encoding: "utf8" });
  assert.match(said, new RegExp(`${ID}: merging in pull request #${state.tickets[ID].pr.number}`));
});

test("a run does not end while a ticket is merging, and a ticket that does not depend on it is built meanwhile", async () => {
  const tickets = { "002-other": "# Other\n" };
  const plan = [GOOD, PASS, { write: { "other.txt": "o" }, commit: true }, PASS];
  const { config, state } = setup(plan, { tickets, config: { merge: "pr" } });
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(state.tickets["002-other"].status, "merging");
});

function prViewCalls(gh, number) {
  return readFileSync(join(gh, "calls"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter((call) => call.path?.startsWith(`pr view ${number} `));
}

test("a failed check and a closed pull request, on two tickets already merging, are both handled at once while a third ticket's build still runs, even though the repository is busy with it", async () => {
  const tickets = { "002-e": "# E\n", "003-other": "# Other\n" };
  const plan = [GOOD, PASS, { write: { "e.txt": "e" }, commit: true }, PASS, { write: { "other.txt": "o" }, commit: true, until: "release" }, PASS];
  const setupResult = setup(plan, { tickets, config: { merge: "pr", prPollMs: 40 } });
  const { root, config, state, gh, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const failedNumber = state.tickets[ID].pr.number;
  assert.equal(await runOnce(config, state), "merging");
  const closedNumber = state.tickets["002-e"].pr.number;
  const round = runOnce(config, state);
  try {
    await waitFor(() => /003-other Other: attempt 1 · building/.test(logOf(state)), "the third build");
    mkdirSync(join(gh, "runs"), { recursive: true });
    writeFileSync(join(gh, "runs", "555.log"), "boom: the button overlaps on mobile\n");
    setPr(failedNumber, { statusCheckRollup: [{ name: "lint", conclusion: "FAILURE", detailsUrl: "https://github.test/me/app/actions/runs/555/job/1" }] });
    setPr(closedNumber, { state: "CLOSED" });
    await waitFor(() => state.tickets[ID].status === "resume" && state.tickets["002-e"].status === "blocked", "both pull requests handled");
  } finally {
    writeFileSync(join(root, "release"), "");
  }
  assert.equal(await round, "merging");
  assert.equal(state.tickets[ID].status, "resume");
  assert.match(state.tickets[ID].finding, /button overlaps on mobile/);
  assert.equal(state.tickets["002-e"].status, "blocked");
  assert.match(state.tickets["002-e"].reason, new RegExp(`pull request #${closedNumber} was closed without merging`));
  assert.ok(prViewCalls(gh, failedNumber).length >= 3, "the background poll, not only the round's own top-level check, looked at the failed check's pull request");
});

test("while another ticket's build still runs in its own worktree, a pull request that GitHub merges in the meantime settles at once because the main checkout stays free", async () => {
  const merged = { file: "state/orchestrator.log", has: "001-thing: merged by" };
  const plan = [GOOD, PASS, { write: { "other.txt": "o" }, commit: true, until: merged }, PASS];
  const setupResult = setup(plan, { config: { merge: "pr", parallel: 2, portBase: 4600, prPollMs: 40 } });
  const { repo, config, state, gh } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  writeFileSync(join(repo, "tickets/ready/002-other.md"), "# Other\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "002-other: filed while 001-thing's pull request was open");
  const round = runOnce(config, state);
  await waitFor(() => /002-other Other: attempt 1 · building/.test(logOf(state)), "the build");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  assert.equal(await round, "merging");
  assert.equal(state.tickets[ID].status, "merged");
  assert.equal(state.tickets["002-other"].status, "merging");
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.ok(prViewCalls(gh, number).length >= 2, "the background poll, not only the round's own top-level check, settled the merge during the build");
});

test("once GitHub merges the ticket's own pull request, the base catches up, the ticket counts merged, its branch is deleted on origin, and a dependent starts", async () => {
  const tickets = { "002-next": "# Next\n\nDepends on: 001-thing\n" };
  const plan = [GOOD, PASS, { write: { "next.txt": "z" }, commit: true }, PASS];
  const setupResult = setup(plan, { tickets, config: { merge: "pr" } });
  const { repo, origin, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(state.tickets[ID].status, "merged");
  assert.equal(state.tickets[ID].mergedBy, "octocat");
  const merged = readTicketLog(state.dir, ID).at(-1);
  assert.deepEqual([merged.type, merged.by, merged.added > 0, merged.removed], ["merge", "octocat", true, 0]);
  const main = git(repo, "ls-tree", "-r", "--name-only", "main");
  assert.doesNotMatch(main, /docs\/work\/001-thing|tickets\/ready\/001-thing/);
  assert.match(git(repo, "show", "main:docs/ADR.md"), /^## 001-thing: .*\n\nMerged: \d{4}-\d\d-\d\d · Change: improved · Pull request: #\d+$/m);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.ok(!git(origin, "branch", "-a").includes(`agent/${ID}`));
  assert.equal(state.tickets["002-next"].status, "merging");
});

test("tickets merged before the log are brought over through one pull request, once", async () => {
  const tickets = { "000-old": "# Old\n", "002-next": "# Next\n" };
  const plan = [GOOD, PASS, { write: { "next.txt": "z" }, commit: true }, PASS];
  const setupResult = setup(plan, { tickets, config: { merge: "pr" } });
  const { repo, origin, config, state, prs } = setupResult;
  mkdirSync(join(repo, "docs/work/000-old/4-test"), { recursive: true });
  writeFileSync(join(repo, "docs/work/000-old/4-test/verdict.md"), "VERDICT: PASS\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "000-old: merged before the log");
  git(repo, "push", "-q", "origin", "main");
  const opened = () => prs().filter((pull) => pull.headRefName === "agent/decision-log");
  await runOnce(config, state);
  assert.equal(opened().length, 1);
  assert.equal(opened()[0].autoMergeRequested, true);
  assert.equal(state.tickets["000-old"].status, "merged");
  await runOnce(config, state);
  assert.equal(opened().length, 1);
  squashMergeOnGitHub(setupResult, "agent/decision-log");
  await runOnce(config, state);
  await runOnce(config, state);
  assert.equal(opened().length, 1);
  assert.equal(state.getBringOver(), undefined);
  assert.doesNotMatch(git(repo, "ls-tree", "-r", "--name-only", "main"), /docs\/work\/000-old|tickets\/ready\/000-old/);
  assert.match(git(repo, "show", "main:docs/ADR.md"), /^## 000-old: Old$/m);
  assert.doesNotMatch(git(origin, "branch", "-a"), /agent\/decision-log/);
});

test("a second ticket whose log entry collides with one GitHub merged first is brought up to date and keeps both", async () => {
  const tickets = { "002-other": "# Other\n" };
  const plan = [GOOD, PASS, { write: { "other.txt": "o" }, commit: true }, PASS];
  const setupResult = setup(plan, { tickets, config: { merge: "pr" } });
  const { repo, origin, config, state, setPr } = setupResult;
  await runOnce(config, state);
  await runOnce(config, state);
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  setPr(state.tickets["002-other"].pr.number, { mergeStateStatus: "DIRTY", mergeable: "CONFLICTING" });
  await runOnce(config, state);
  assert.equal(state.tickets["002-other"].status, "merging");
  const log = git(origin, "show", "agent/002-other:docs/ADR.md");
  assert.match(log, /^## 002-other: Other$/m);
  assert.match(log, new RegExp(`^## ${ID}: Thing$`, "m"));
  assert.doesNotMatch(log, /^(<<<<<<<|>>>>>>>)/m);
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("tickets with pull requests open side by side land newest first, in the order GitHub merged them", async () => {
  const plan = ["a", "b", "c"].flatMap((name) => [{ write: { [`${name}.txt`]: name }, commit: true }, PASS]);
  const setupResult = setup(plan, { tickets: { "002-other": "# Other\n", "003-third": "# Third\n" }, config: { merge: "pr" } });
  const { repo, origin, config, state, setPr } = setupResult;
  mkdirSync(join(repo, "docs"));
  writeFileSync(join(repo, "docs/ADR.md"), withEntries(undefined, [composeEntry({ id: "000-old", date: today() })]));
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "a ticket already in the log");
  git(repo, "push", "-q", "origin", "main");
  for (let round = 0; round < 3; round += 1) await runOnce(config, state);
  const merge = async (id, stillOpen) => {
    squashMergeOnGitHub(setupResult, `agent/${id}`);
    for (const other of stillOpen) setPr(state.tickets[other].pr.number, { mergeStateStatus: "DIRTY", mergeable: "CONFLICTING" });
    await runOnce(config, state);
    await runOnce(config, state);
  };
  await merge(ID, ["002-other", "003-third"]);
  await merge("003-third", ["002-other"]);
  await merge("002-other", []);
  const order = (where) => parseLog(git(where, "show", "main:docs/ADR.md")).entries.map((entry) => entry.id);
  assert.deepEqual(order(origin), ["002-other", "003-third", ID, "000-old"]);
  assert.deepEqual(order(repo), ["002-other", "003-third", ID, "000-old"]);
});

test("a note added to a ticket on this machine only does not stop the base being levelled after its merge", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, config, state } = setupResult;
  writeFileSync(join(repo, `tickets/ready/${ID}.md`), "# Thing\n\nOne more thing.\n");
  git(repo, "commit", "-q", "-am", `${ID}: an addition`);
  await runOnce(config, state);
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  assert.notEqual(await runOnce(config, state), "stopped");
  assert.equal(state.tickets[ID].status, "merged");
  assert.doesNotMatch(git(repo, "ls-tree", "-r", "--name-only", "main"), /docs\/work\/|tickets\/ready\//);
});

test("a ticket file that never reached GitHub does not come back through the next ticket's pull request", async () => {
  const plan = [GOOD, PASS, { write: { "other.txt": "o" }, commit: true }, PASS, { write: { "third.txt": "t" }, commit: true }, PASS];
  const setupResult = setup(plan, { config: { merge: "pr" } });
  const { repo, origin, config, state, setPr } = setupResult;
  writeFileSync(join(repo, "tickets/ready/002-other.md"), "# Other\n");
  writeFileSync(join(repo, "tickets/ready/003-third.md"), "# Third\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "filed on this machine");
  await runOnce(config, state);
  await runOnce(config, state);
  await runOnce(config, state);
  squashMergeOnGitHub(setupResult, "agent/002-other");
  setPr(state.tickets["003-third"].pr.number, { mergeStateStatus: "DIRTY", mergeable: "CONFLICTING" });
  await runOnce(config, state);
  await runOnce(config, state);
  assert.equal(state.tickets["002-other"].status, "merged");
  assert.doesNotMatch(git(repo, "ls-tree", "-r", "--name-only", "main"), /tickets\/ready\/002-other|docs\/work\/002-other/);
  assert.doesNotMatch(git(origin, "ls-tree", "-r", "--name-only", "agent/003-third"), /tickets\/ready\/002-other|docs\/work\/002-other/);
});

test("the entry and the record carry the day GitHub merged, and the next ticket still ships", async () => {
  const plan = [GOOD, PASS, { write: { "next.txt": "z" }, commit: true }, PASS];
  const setupResult = setup(plan, { config: { merge: "pr" } });
  const { repo, origin, config, state, setPr } = setupResult;
  await runOnce(config, state);
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  setPr(state.tickets[ID].pr.number, { mergedAt: "2030-01-05T12:00:00.000Z" });
  await runOnce(config, state);
  assert.match(git(repo, "show", "main:docs/ADR.md"), /^Merged: 2030-01-05 · Change: improved · Pull request: #\d+$/m);
  assert.equal(state.tickets[ID].mergedAt, "2030-01-05T12:00:00.000Z");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "tickets/ready/002-next.md"), "# Next\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "002-next: filed");
  await runOnce(config, state);
  squashMergeOnGitHub(setupResult, "agent/002-next");
  assert.notEqual(await runOnce(config, state), "stopped");
  assert.equal(state.tickets["002-next"].status, "merged");
  assert.match(git(origin, "show", "main:docs/ADR.md"), /^Merged: 2030-01-05/m);
});

test("settling a merge does not stop just because the base had edited the same file more than once before the ticket's branch was cut", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, config, state } = setupResult;
  writeFileSync(join(repo, "shared.txt"), "one\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "edit shared once");
  writeFileSync(join(repo, "shared.txt"), "two\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "edit shared twice");
  assert.equal(await runOnce(config, state), "merging");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "merged");
  assert.equal(git(repo, "show", "main:shared.txt"), "two");
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "branch", "--show-current"), "main");
});

test("a ticket filed while another's pull request is open is still on the base after levelling, and travels into the next ticket's own pull request", async () => {
  const tickets = { "002-next": "# Next\n\nDepends on: 001-thing\n" };
  const plan = [GOOD, PASS, { write: { "next.txt": "z" }, commit: true }, PASS];
  const setupResult = setup(plan, { tickets, config: { merge: "pr" } });
  const { repo, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  writeFileSync(join(repo, "tickets/ready/003-filed.md"), "# Filed while waiting\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "003-filed: filed while 001-thing's pull request was open");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(state.tickets[ID].status, "merged");
  assert.ok(git(repo, "show", "main:tickets/ready/003-filed.md").length > 0);
  assert.ok(git(repo, "show", "agent/002-next:tickets/ready/003-filed.md").length > 0);
});

test("a ticket whose dependency merges while a second, independent ticket is still building becomes ready and starts beside it", async () => {
  const tickets = { "003-next": "# Next\n\nDepends on: 001-thing\n" };
  const nextStarted = { file: "state/orchestrator.log", has: "003-next Next: started" };
  const plan = {
    [`agent/${ID}`]: [GOOD, PASS],
    "agent/002-other": [{ write: { "other.txt": "o" }, commit: true, until: nextStarted }, PASS],
    "agent/003-next": [{ write: { "next.txt": "n" }, commit: true }, PASS],
  };
  const setupResult = setup(plan, { tickets, config: { merge: "pr", parallel: 2, portBase: 4600, prPollMs: 40 } });
  const { repo, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  writeFileSync(join(repo, "tickets/ready/002-other.md"), "# Other\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "002-other: filed while 001-thing's pull request was open");
  const round = runOnce(config, state);
  await waitFor(() => /002-other Other: attempt 1 · building/.test(logOf(state)), "the slower build");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  assert.equal(await round, "2 merging");
  assert.equal(state.tickets[ID].status, "merged");
  assert.equal(state.tickets["002-other"].status, "merging");
  assert.equal(state.tickets["003-next"].status, "merging");
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "branch", "--show-current"), "main");
});

test("when levelling the base after a merge cannot be done cleanly, the base is left as it was and the run stops", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, origin, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  writeFileSync(join(repo, "other.txt"), "local\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "a local-only change that will conflict");
  const beforeBase = git(repo, "rev-parse", "main");
  const elsewhere = join(dirname(repo), "elsewhere");
  git(dirname(repo), "clone", "-q", origin, elsewhere);
  git(elsewhere, "config", "user.name", "test");
  git(elsewhere, "config", "user.email", "test@localhost");
  writeFileSync(join(elsewhere, "other.txt"), "elsewhere\n");
  git(elsewhere, "add", "-A");
  git(elsewhere, "commit", "-q", "-m", "a conflicting change on the default branch");
  git(elsewhere, "push", "-q", "origin", "main");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  assert.equal(await runOnce(config, state), "stopped");
  assert.equal(git(repo, "rev-parse", "main"), beforeBase);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(state.tickets[ID].status, "merging");
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /left main as it was, the run stops/);
});

test("a failing check on the pull request sends the ticket back to the builder with the check's name and log, and it ships again on the same pull request", async () => {
  const setupResult = setup([GOOD, FIRST_PASS, FIX, PASS_AGAIN], { config: { merge: "pr" } });
  const { repo, config, state, gh, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  mkdirSync(join(gh, "runs"), { recursive: true });
  writeFileSync(join(gh, "runs", "555.log"), "boom: the button overlaps on mobile\n");
  setPr(number, { statusCheckRollup: [{ name: "lint", conclusion: "FAILURE", detailsUrl: "https://github.test/me/app/actions/runs/555/job/1" }] });
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(state.tickets[ID].pr.number, number);
  assert.equal(git(repo, "show", `agent/${ID}:fix.txt`), "y");
});

test("a failing check on the pull request tells the resumed builder the same check-on-request instructions as the first message, but not the check's own fix-it sentence", async () => {
  const setupResult = setup([GOOD, FIRST_PASS, FIX, PASS_AGAIN], { config: { merge: "pr" }, checkScript: "exit 0\n" });
  const { config, state, gh, setPr, calls } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  mkdirSync(join(gh, "runs"), { recursive: true });
  writeFileSync(join(gh, "runs", "555.log"), "boom: the button overlaps on mobile\n");
  setPr(number, { statusCheckRollup: [{ name: "lint", conclusion: "FAILURE", detailsUrl: "https://github.test/me/app/actions/runs/555/job/1" }] });
  assert.equal(await runOnce(config, state), "merging");
  const sentBack = calls().map((call) => call[1]).find((prompt) => /checks failed/.test(prompt));
  assert.match(sentBack, /The orchestrator runs sh scripts\/check\.sh after you/);
  assert.doesNotMatch(sentBack, /have the check run on it and read the answer/i);
});

test("a failing check's finding holds the failing test and its error lines, not the hundreds of ok lines surrounding them", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { config, state, gh, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  const job = "test (ubuntu-latest)";
  const step = "Run tests";
  const stamp = "2026-12-21T13:42:00.0000000Z";
  const line = (text) => `${job}\t${step}\t${stamp} ${text}`;
  const okLines = Array.from({ length: 200 }, (_, i) => line(`ok ${i + 1} - passed`));
  const failLines = [
    line("not ok 40 - starting on 0.0.0.0 also claims 127.0.0.1, so a second process asking for it there gets address in use, and the first still answers"),
    line("  error: 'listen EADDRINUSE: address already in use 0.0.0.0:39313'"),
    line("  code: 'EADDRINUSE'"),
  ];
  const summaryLines = [line("# tests 313"), line("# pass 312"), line("# fail 1"), line("See the full report at https://example.test/report")];
  const raw = [...okLines, ...failLines, ...okLines, ...summaryLines].join("\n");
  mkdirSync(join(gh, "runs"), { recursive: true });
  writeFileSync(join(gh, "runs", "555.log"), raw);
  setPr(number, { statusCheckRollup: [{ name: "lint", conclusion: "FAILURE", detailsUrl: "https://github.test/me/app/actions/runs/555/job/1" }] });
  await syncMerging(config, state);
  const finding = state.tickets[ID].finding;
  assert.match(finding, /not ok 40 - starting on 0\.0\.0\.0 also claims 127\.0\.0\.1, so a second process asking for it there gets address in use, and the first still answers/);
  assert.match(finding, /error: 'listen EADDRINUSE: address already in use 0\.0\.0\.0:39313'/);
  assert.match(finding, /code: 'EADDRINUSE'/);
  assert.doesNotMatch(finding, /ok 1 - passed/);
  assert.doesNotMatch(finding, /ok 100 - passed/);
  assert.ok(finding.split("\n").length <= 130);
});

test("a failing check's reason names the check, for mission control to show, instead of the generic send-back placeholder", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { config, state, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  setPr(number, { statusCheckRollup: [{ name: "lint", conclusion: "FAILURE" }] });
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "resume");
  assert.equal(state.tickets[ID].reason, `Pull request #${number}'s checks failed: lint`);
  assert.doesNotMatch(state.tickets[ID].reason, /Sent back to the builder on the same branch/);
  assert.match(state.tickets[ID].finding, /lint/);
});

test("when GitHub reports the pull request needs the base merged in, the branch is brought up to date, rechecked and pushed again on the same pull request", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, config, state, prs, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  writeFileSync(join(repo, "other.txt"), "o");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "filed while the pull request was open");
  setPr(number, { mergeStateStatus: "DIRTY" });
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(setupResult.calls().length, 3, "the new code was judged, and no builder was called");
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(git(repo, "show", `agent/${ID}:other.txt`), "o");
  assert.equal(prs().length, 1);
});

test("when the pull request is closed without being merged, the ticket is blocked", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { config, state, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  setPr(number, { state: "CLOSED" });
  assert.equal(await runOnce(config, state), "idle");
  assert.equal(state.tickets[ID].status, "blocked");
  assert.match(state.tickets[ID].reason, new RegExp(`pull request #${number} was closed without merging`));
});

test("gh being unreachable while a pull request is open leaves the ticket merging and waits five minutes, not a tight loop", () => {
  assert.equal(pollDelay({}, { ghDown: false }), 30_000);
  assert.equal(pollDelay({}, { ghDown: true }), 5 * 60_000);
  assert.equal(pollDelay({ prPollMs: 40, prPollDownMs: 90 }, { ghDown: false }), 40);
  assert.equal(pollDelay({ prPollMs: 40, prPollDownMs: 90 }, { ghDown: true }), 90);
});

test("waiting for a pull request no longer spends ACHENTIC_MAX_PAUSES, and ends only after its own budget sees no change", async () => {
  let clock = new Date("2026-01-01T00:00:00Z");
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr", maxPauses: 1, prWaitMs: 10 * 60_000 }, now: () => clock });
  const { config, state, gh } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  writeFileSync(join(gh, "down"), "");
  const slept = [];
  const sleep = async (ms) => {
    slept.push(ms);
    clock = new Date(clock.getTime() + ms);
  };
  const results = await runAll(config, state, { sleep });
  assert.deepEqual(slept, [5 * 60_000, 5 * 60_000]);
  assert.equal(state.tickets[ID].status, "merging");
  assert.match(results.at(-1), new RegExp(`idle, left waiting without change: ${ID} \\(pull request #${state.tickets[ID].pr.number}\\)`));
});

test("20 waits of 30 seconds for an unchanged pull request do not end a run whose pauses are set to 2", async () => {
  let clock = new Date("2026-01-01T00:00:00Z");
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr", maxPauses: 2 }, now: () => clock });
  const { config, state, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  const slept = [];
  const sleep = async (ms) => {
    slept.push(ms);
    clock = new Date(clock.getTime() + ms);
    if (slept.length === 20) setPr(number, { state: "CLOSED" });
  };
  const results = await runAll(config, state, { sleep });
  assert.deepEqual(slept, Array(20).fill(30_000));
  assert.equal(results.filter((result) => result === "idle").length, 21);
  assert.equal(state.tickets[ID].status, "blocked");
});

test("ACHENTIC_PR_REVIEW posts the checklist on each merging ticket's own pull request, not an aggregate one", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { config, state, gh } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const number = state.tickets[ID].pr.number;
  const said = await review(config, state);
  assert.match(said, new RegExp(`${ID} pull request #${number}: posted`));
  const comments = JSON.parse(readFileSync(join(gh, "comments.json"), "utf8"));
  assert.equal(comments.length, 1);
  assert.match(comments[0].body, new RegExp(`### ${ID} Thing: PASS`));
});

test("a commit the base holds that GitHub lacks, and that ACHENTIC_PUBLISH is not set to carry, is named in one log line", async () => {
  const { repo, config, state } = setup([], { config: { merge: "pr" } });
  writeFileSync(join(repo, "tickets/ready/003-filed.md"), "# Filed from mission control\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "003-filed: filed from mission control");
  await logLeftover(config, state);
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /ship: main holds 1 commit\(s\) GitHub lacks and ACHENTIC_PUBLISH is not set: 003-filed: filed from mission control/);
});

test("a ticket restarted from scratch after a stale push force-with-leases its branch back to origin", async () => {
  const plan = [GOOD, PASS, { write: { "feature2.txt": "x2" }, commit: true }, { result: passing("looked fine again") }];
  const setupResult = setup(plan, { config: { merge: "pr" } });
  const { repo, config, state, prs } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const branch = state.tickets[ID].branch;
  sendBack(config, state, ID);
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(git(repo, "show", `${branch}:feature2.txt`), "x2");
  assert.equal(prs().length, 1);
  assert.equal(state.tickets[ID].pr.number, 1);
});

test("rejecting a merging ticket closes its pull request with a comment and deletes the pushed branch", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { origin, config, state, prs } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  request(state.dir, ID, "reject", "Not wanted any more.");
  assert.equal(await applyDecisions(config, state), 1);
  assert.equal(state.tickets[ID].status, "rejected");
  assert.equal(prs()[0].state, "CLOSED");
  assert.ok(!git(origin, "branch", "-a").includes(`agent/${ID}`));
});

test("a cancel that cannot close the pull request, as when GitHub has merged it already, deletes nothing", async () => {
  const { config, state, gh } = setup([GOOD, PASS], { config: { merge: "pr" } });
  assert.equal(await runOnce(config, state), "merging");
  writeFileSync(join(gh, "down"), "");
  request(state.dir, ID, "reject");
  await applyDecisions(config, state);
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(state.tickets[ID].cancelled, undefined);
  state.setTicket(ID, { ...state.tickets[ID], status: "merged" });
  request(state.dir, ID, "reject");
  await applyDecisions(config, state);
  assert.equal(state.tickets[ID].status, "merged");
});

test("ticket step 7: with pull requests too, a clashing ticket goes back to its builder while another finished one is sent off", async () => {
  const logged = (has) => ({ file: "state/orchestrator.log", has });
  const write = (files, extra = {}) => ({ write: files, commit: true, ...extra });
  const plan = {
    [`agent/${ID}`]: [write({ "shared.txt": "from one\n" }), PASS],
    "agent/002-other": [
      write({ "shared.txt": "from two\n" }, { until: logged(`${ID}: merged by`) }),
      PASS,
      write({ "shared.txt": "from one\nfrom two\n" }, { merge: "main", until: logged("003-third: pull request #") }),
      PASS,
    ],
    "agent/003-third": [write({ "three.txt": "3" }, { until: logged("sent back to the builder") }), PASS],
  };
  const tickets = { "002-other": "# Other\n", "003-third": "# Third\n" };
  const setupResult = setup(plan, { tickets, config: { merge: "pr", parallel: 3, portBase: 4600, prPollMs: 40 } });
  const { config, state, gh } = setupResult;
  const run = runOnce(config, state);
  await waitFor(() => existsSync(join(gh, "prs.json")), "the first pull request");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  assert.equal(await run, "3 merging");
  const lines = logOf(state).split("\n");
  const third = lines.findIndex((line) => line.includes("003-third: pull request #"));
  const second = lines.findIndex((line) => line.includes("002-other: pull request #"));
  assert.ok(third !== -1 && second > third, "the third ticket is sent off while the second is worked on again");
});

const CHANGELOG = "# Changelog\n\n## Unreleased\n\n## 1.0.0\n\n- old\n";

function logOf(state) {
  return readFileSync(join(state.dir, "orchestrator.log"), "utf8");
}

function commitOnGitHub({ root, origin }, files) {
  const work = tempDir("elsewhere-");
  git(root, "clone", "-q", origin, work);
  git(work, "config", "user.name", "test");
  git(work, "config", "user.email", "test@localhost");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(work, path)), { recursive: true });
    writeFileSync(join(work, path), text);
  }
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "a change made on GitHub");
  git(work, "push", "-q", "origin", "main");
}

function commitHere({ repo }, files) {
  for (const [path, text] of Object.entries(files)) writeFileSync(join(repo, path), text);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "set up");
  git(repo, "push", "-q", "origin", "main");
}

function countGates(setupResult) {
  const runs = join(setupResult.root, "gate-runs");
  writeFileSync(runs, "");
  commitHere(setupResult, { "scripts/gates.sh": `echo run >> "${runs}"\ntest ! -e bad\n` });
  return () => readFileSync(runs, "utf8").split("\n").filter(Boolean).length;
}

const otherEntry = () => withEntries(undefined, [composeEntry({ id: "000-old", date: today() })]);

async function sideBySide(changelog) {
  const plan = Object.fromEntries([ID, "002-other"].map((id) => {
    const line = CHANGELOG.replace("## Unreleased\n", `## Unreleased\n\n### Added\n\n- ${id}\n`);
    const write = { [`${id}.txt`]: id, ...(changelog ? { "CHANGELOG.md": line } : {}) };
    return [`agent/${id}`, [{ write, commit: true }, PASS]];
  }));
  const setupResult = setup(plan, { tickets: { "002-other": "# Other\n" }, config: { merge: "pr", parallel: 2 } });
  const { origin, config, state, setPr, calls } = setupResult;
  if (changelog) commitHere(setupResult, { "CHANGELOG.md": CHANGELOG });
  assert.equal(await runOnce(config, state), "2 merging");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  const second = state.tickets["002-other"].pr.number;
  setPr(second, { mergeable: "CONFLICTING" });
  await syncMerging(config, state);
  assert.equal(state.tickets["002-other"].status, "resume");
  assert.equal(await runOnce(config, state), "merging");
  setPr(second, { mergeable: "MERGEABLE" });
  assert.equal(state.tickets["002-other"].status, "merging");
  squashMergeOnGitHub(setupResult, "agent/002-other");
  await syncMerging(config, state);
  assert.equal(state.tickets["002-other"].status, "merged");
  assert.equal(calls().length, 5, "only the judge was called again, for the code the base brought");
  return { log: git(origin, "show", "main:docs/ADR.md"), changelog: changelog ? git(origin, "show", "main:CHANGELOG.md") : "" };
}

test("two tickets built side by side both merge without their builder, and the decision log holds both once, newest first", async () => {
  const { log } = await sideBySide(false);
  assert.deepEqual(parseLog(log).entries.map((entry) => entry.id), ["002-other", ID]);
  assert.doesNotMatch(log, /^(<<<<<<<|=======|>>>>>>>)/m);
});

test("two tickets that each add a changelog line at the same place both merge, and each line is there once in its section", async () => {
  const { changelog } = await sideBySide(true);
  assert.match(changelog, /## Unreleased\n\n### Added\n\n(- 00[12]-\w+\n){2}\n## 1\.0\.0\n\n- old/);
  assert.equal(changelog.match(/- 001-thing/g).length, 1);
  assert.equal(changelog.match(/- 002-other/g).length, 1);
  assert.doesNotMatch(changelog, /^(<<<<<<<|=======|>>>>>>>)/m);
});

test("changelog lines under different headings stay under their own, and an edited line is not joined", () => {
  const base = "## Unreleased\n\n## 1.0.0\n\n- old\n";
  const added = (name, line) => base.replace("## Unreleased\n", `## Unreleased\n\n### ${name}\n\n- ${line}\n`);
  assert.equal(joinChangelog(base, added("Fixed", "b"), added("Added", "a")), "## Unreleased\n\n### Added\n\n- a\n\n### Fixed\n\n- b\n\n## 1.0.0\n\n- old\n");
  const two = (a, b) => `## Unreleased\n\n### Added\n\n- ${a}\n\n### Fixed\n\n- ${b}\n`;
  assert.equal(joinChangelog("## Unreleased\n", two("c", "d"), two("a", "b")), "## Unreleased\n\n### Added\n\n- a\n- c\n\n### Fixed\n\n- b\n- d\n");
  assert.equal(joinChangelog(base, base.replace("- old", "- new"), added("Added", "a")), undefined);
  assert.equal(joinChangelog(base, added("Added", "a"), base.replace("## Unreleased", "## 2.0.0")), undefined);
  const wrapped = (screen) => added("Added", `The ${screen} screen now works\n  on a phone.\n  - Settings`);
  const joined = joinChangelog(base, wrapped("talk"), wrapped("wall"));
  assert.match(joined, /- The wall screen now works\n  on a phone\.\n  - Settings\n- The talk screen now works\n  on a phone\.\n  - Settings\n/);
  const linked = (line) => `## Unreleased\n${line}\n[1.0.0]: https://example.test/1.0.0\n`;
  assert.equal(joinChangelog(linked(""), linked("- b\n"), linked("- a\n")), "## Unreleased\n- a\n- b\n\n[1.0.0]: https://example.test/1.0.0\n");
});

test("a real conflict in a source file is still a builder's work, and the note names the file", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { config, state, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  commitOnGitHub(setupResult, { "feature.txt": "theirs\n" });
  setPr(state.tickets[ID].pr.number, { mergeable: "CONFLICTING" });
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "resume");
  assert.match(state.tickets[ID].finding, /conflicts in feature\.txt\. Run git merge main/);
});

test("during a round, what reached GitHub is brought into the clone and the waiting branch at the next look, and the decision log's pull request is settled", async (t) => {
  const plan = [GOOD, PASS, { write: { "other.txt": "o" }, commit: true, until: "release" }, PASS];
  const setupResult = setup(plan, { config: { merge: "pr", parallel: 2, prPollMs: 40 } });
  const { root, repo, origin, config, state, prs, gh } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  commitHere(setupResult, { "tickets/ready/002-other.md": "# Other\n" });
  const round = runOnce(config, state);
  try {
    await waitFor(() => /002-other Other: attempt 1 · building/.test(logOf(state)), "the build");
    writeFileSync(join(gh, "prs.json"), JSON.stringify([...prs(), { number: 9, state: "MERGED", headRefName: "agent/decision-log" }]));
    state.setBringOver({ number: 9 });
    commitOnGitHub(setupResult, { "docs/ADR.md": otherEntry() });
    t.diagnostic(new Date().toISOString() + " a commit the clone does not have is on GitHub");
    await waitFor(() => /pull request #1 brought up to date/.test(logOf(state)) && state.getBringOver() === undefined, "the look during the build");
    assert.equal(git(repo, "rev-parse", "main"), git(origin, "rev-parse", "main"));
    const entries = parseLog(git(origin, "show", `agent/${ID}:docs/ADR.md`)).entries.map((entry) => entry.id);
    assert.deepEqual(entries.sort(), ["000-old", ID]);
    assert.equal(logOf(state).match(/ship: 001-thing: pull request #1 brought up to date with main and pushed/g).length, 1);
    assert.doesNotMatch(logOf(state), /002-other Other: attempt 1 · gates passed/);
  } finally {
    writeFileSync(join(root, "release"), "");
    await round;
  }
  squashMergeOnGitHub(setupResult, "agent/" + ID);
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "merged");
  for (const line of logOf(state).split("\n").filter((one) => one.includes("ship:"))) t.diagnostic(line);
});

test("a base that brought only record files is pushed without the gates and the check, and the log says so", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { origin, config, state } = setupResult;
  const gates = countGates(setupResult);
  assert.equal(await runOnce(config, state), "merging");
  const before = gates();
  commitOnGitHub(setupResult, { "docs/ADR.md": otherEntry(), "docs/work/000-old/4-test/verdict.md": "old\n" });
  await syncMerging(config, state);
  assert.equal(gates(), before);
  assert.match(git(origin, "show", `agent/${ID}:docs/ADR.md`), /^## 000-old: /m);
  assert.match(logOf(state), /pull request #1 brought up to date with main and pushed; gates and check skipped, main brought only decision log, changelog, ticket or work files/);
});

test("a base that also brought a source file has the gates and the check run again", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { origin, config, state } = setupResult;
  const gates = countGates(setupResult);
  assert.equal(await runOnce(config, state), "merging");
  const before = gates();
  commitOnGitHub(setupResult, { "docs/ADR.md": otherEntry(), "source.txt": "s\n" });
  await syncMerging(config, state);
  assert.equal(gates(), before + 1);
  assert.match(logOf(state), /main brought new code after the verdict, judging it again/);
  assert.equal(await runOnce(config, state), "merging");
  assert.equal(git(origin, "show", `agent/${ID}:source.txt`), "s");
});

async function changelogClash(extra = {}) {
  const edited = (text) => CHANGELOG.replace("- old", `- old, ${text}`);
  const setupResult = setup([{ write: { "CHANGELOG.md": edited("by the ticket") }, commit: true }, PASS], { config: { merge: "pr", ...extra } });
  commitHere(setupResult, { "CHANGELOG.md": CHANGELOG });
  const { config, state, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  commitOnGitHub(setupResult, { "CHANGELOG.md": edited("on GitHub") });
  setPr(state.tickets[ID].pr.number, { mergeable: "CONFLICTING" });
  return setupResult;
}

test("a conflict the run cannot clear is logged once when it begins and once when it ends, and status names it", async () => {
  const setupResult = await changelogClash();
  const { repo, config, state, setPr } = setupResult;
  for (let look = 0; look < 3; look += 1) await syncMerging(config, state);
  assert.equal(logOf(state).match(/pull request #1 conflicts with main in CHANGELOG\.md and the run cannot clear it/g).length, 1);
  assert.equal(state.tickets[ID].stuck.text, "Conflicts with main in CHANGELOG.md. The run cannot clear it and keeps trying");
  const home = join(dirname(state.dir), "achentic-home");
  cpSync(state.dir, join(home, basename(repo)), { recursive: true });
  const env = { ...process.env, ACHENTIC_HOME: home, ACHENTIC_BASE: config.base, ACHENTIC_GATES: config.gates, ACHENTIC_MERGE: "pr", ACHENTIC_TIDY_DOCKER: "off" };
  const said = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], { env, encoding: "utf8" });
  const lines = said.split("\n").filter((line) => line.startsWith(`${ID}:`));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /merging in pull request #1\. Conflicts with main in CHANGELOG\.md\. .*, since \d{4}-\d\d-\d\d \d\d:\d\d$/);
  commitOnGitHub(setupResult, { "CHANGELOG.md": CHANGELOG });
  await syncMerging(config, state);
  setPr(1, { mergeable: "MERGEABLE" });
  await syncMerging(config, state);
  await syncMerging(config, state);
  assert.equal(logOf(state).match(/pull request #1 can merge again/g).length, 1);
  assert.equal(state.tickets[ID].stuck, undefined);
});

test("a conflict in record files only that outlasts the limit blocks the ticket with the reason and calls no builder", async () => {
  const { config, state, calls } = await changelogClash({ prStuckMs: 0 });
  await syncMerging(config, state);
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "blocked");
  assert.match(state.tickets[ID].reason, /conflict with main in CHANGELOG\.md, and the run could not clear it\. No builder is called/);
  assert.equal(state.tickets[ID].stuck, undefined);
  assert.equal(calls().length, 2);
});

test("a conflict in a source file the run could not get at goes back to the builder after the limit, with the file named", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr", prStuckMs: 0 } });
  const { root, repo, config, state, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  git(repo, "worktree", "add", "-q", join(root, "held"), `agent/${ID}`);
  commitOnGitHub(setupResult, { "feature.txt": "theirs\n" });
  setPr(1, { mergeable: "CONFLICTING" });
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "merging");
  assert.match(logOf(state), /conflicts with main in feature\.txt and the run cannot clear it: /);
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "resume");
  assert.match(state.tickets[ID].finding, /conflicts in feature\.txt/);
});

test("a pull request with no check at all after the limit is named with since when, and one with checks never is", async () => {
  let clock = Date.now();
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" }, now: () => new Date(clock) });
  const { config, state, setPr } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const since = state.tickets[ID].pr.pushedAt;
  await syncMerging(config, state);
  assert.doesNotMatch(logOf(state), /no checks/);
  clock += 11 * 60_000;
  setPr(1, { statusCheckRollup: [{ name: "lint", status: "IN_PROGRESS" }] });
  await syncMerging(config, state);
  setPr(1, { statusCheckRollup: [{ name: "lint", conclusion: "SUCCESS" }] });
  await syncMerging(config, state);
  assert.doesNotMatch(logOf(state), /no checks/);
  setPr(1, { statusCheckRollup: [] });
  await syncMerging(config, state);
  await syncMerging(config, state);
  assert.equal(logOf(state).match(/pull request #1: no checks have started, since /g).length, 1);
  assert.ok(logOf(state).includes(`no checks have started, since ${since}`));
  assert.deepEqual(state.tickets[ID].stuck, { what: "nochecks", logged: true, since, text: "No checks have started on it" });
  setPr(1, { statusCheckRollup: [{ name: "lint", status: "QUEUED" }] });
  await syncMerging(config, state);
  assert.match(logOf(state), /pull request #1 has checks now/);
  assert.equal(state.tickets[ID].stuck, undefined);
});

test("a single ticket whose pull request merges as before gets no extra gates, push or log line", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { origin, config, state } = setupResult;
  const gates = countGates(setupResult);
  assert.equal(await runOnce(config, state), "merging");
  const [ran, pushed, lines] = [gates(), git(origin, "rev-parse", `agent/${ID}`), logOf(state)];
  await syncMerging(config, state);
  assert.deepEqual([gates(), git(origin, "rev-parse", `agent/${ID}`), logOf(state)], [ran, pushed, lines]);
});

test("a conflict that begins on a pull request already named for having no checks is logged as its own", async () => {
  const { config, state } = await changelogClash({ prStuckMs: 60 * 60_000 });
  const since = new Date(Date.now() - 2 * 60 * 60_000).toISOString();
  state.setTicket(ID, { ...state.tickets[ID], stuck: { what: "nochecks", logged: true, since, text: "No checks have started on it" } });
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(state.tickets[ID].stuck.what, "conflict");
  assert.notEqual(state.tickets[ID].stuck.since, since);
  assert.match(logOf(state), /pull request #1 conflicts with main in CHANGELOG\.md/);
});

test("a waiting branch that cannot be updated while GitHub still calls it mergeable is named once, not at every look", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { root, repo, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  git(repo, "worktree", "add", "-q", join(root, "held"), `agent/${ID}`);
  commitOnGitHub(setupResult, { "feature.txt": "theirs\n" });
  await syncMerging(config, state);
  await syncMerging(config, state);
  assert.equal(logOf(state).match(/could not bring pull request #1 up to date/g).length, 1);
});

test("a change on GitHub that the clone does not have is in the clone before a ticket that clashes with it goes back to its builder", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, origin, config, state } = setupResult;
  commitOnGitHub(setupResult, { "feature.txt": "theirs\n" });
  await runOnce(config, state);
  assert.equal(state.tickets[ID].status, "resume");
  assert.equal(git(repo, "rev-parse", "main"), git(origin, "rev-parse", "main"));
});

test("while a waiting branch is being checked it has not moved yet, so a run that dies there leaves nothing untested on it", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { root, repo, config, state } = setupResult;
  const seen = join(root, "seen");
  writeFileSync(seen, "");
  commitHere(setupResult, { "scripts/gates.sh": `{ git rev-parse agent/${ID} 2>/dev/null; pwd; } >> "${seen}"\ntest ! -e bad\n` });
  assert.equal(await runOnce(config, state), "merging");
  const before = git(repo, "rev-parse", `agent/${ID}`);
  writeFileSync(seen, "");
  commitOnGitHub(setupResult, { "docs/ADR.md": otherEntry(), "source.txt": "s\n" });
  await syncMerging(config, state);
  const [during, where] = readFileSync(seen, "utf8").trim().split("\n");
  assert.equal(during, before);
  assert.notEqual(git(repo, "rev-parse", `agent/${ID}`), before);
  assert.ok(!where.includes(join(state.dir, "worktrees")), "mission control reads every folder there as a ticket being built");
});

test("a decision about a ticket whose branch is being brought up to date waits for the next look", async () => {
  const { config, state } = setup([GOOD, PASS], { config: { merge: "pr" } });
  assert.equal(await runOnce(config, state), "merging");
  request(state.dir, ID, "reject");
  updating.add(ID);
  await applyDecisions(config, state);
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(pending(state.dir).length, 1);
  updating.delete(ID);
  await applyDecisions(config, state);
  assert.equal(state.tickets[ID].status, "rejected");
});

test("an unreachable GitHub is named once for the decision log's pull request, not at every look", async () => {
  const { config, state, gh } = setup([], { config: { merge: "pr" } });
  state.setBringOver({ number: 9 });
  writeFileSync(join(gh, "down"), "");
  await settleBringOver(config, state);
  await settleBringOver(config, state);
  assert.equal(logOf(state).match(/decision log: could not look at pull request #9/g).length, 1);
});

function duringRemoteCall({ root, repo }, nth, command) {
  const calls = join(root, "remote-calls");
  const script = join(root, "upload-pack.sh");
  writeFileSync(calls, "");
  writeFileSync(script, `echo call >> "${calls}"\n[ "$(grep -c call "${calls}")" != ${nth} ] || ${command}\nexec git-upload-pack "$@"\n`);
  git(repo, "config", "remote.origin.uploadpack", `sh ${script}`);
}

test("a build that takes the checkout while a merge is being fetched keeps its changes, and the merge settles at the next look", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  squashMergeOnGitHub(setupResult, `agent/${ID}`);
  git(repo, "fetch", "-q", "origin");
  git(repo, "merge", "-q", "origin/main");
  duringRemoteCall(setupResult, 4, `echo building > "${join(repo, "package.json")}"`);
  assert.equal((await syncMerging(config, state)).stop, false);
  assert.equal(readFileSync(join(repo, "package.json"), "utf8"), "building\n");
  assert.equal(state.tickets[ID].status, "merging");
  git(repo, "checkout", "-q", "package.json");
  await syncMerging(config, state);
  assert.equal(state.tickets[ID].status, "merged");
});

test("a build that takes the checkout while the decision log's pull request is being fetched keeps its changes", async () => {
  const setupResult = setup([], { config: { merge: "pr" } });
  const { repo, config, state, gh } = setupResult;
  writeFileSync(join(gh, "prs.json"), JSON.stringify([{ number: 9, state: "MERGED", headRefName: "agent/decision-log" }]));
  state.setBringOver({ number: 9 });
  commitOnGitHub(setupResult, { "source.txt": "s\n" });
  duringRemoteCall(setupResult, 2, `echo building > "${join(repo, "package.json")}"`);
  await settleBringOver(config, state);
  assert.equal(readFileSync(join(repo, "package.json"), "utf8"), "building\n");
  assert.equal(state.getBringOver().number, 9);
  git(repo, "checkout", "-q", "package.json");
  await settleBringOver(config, state);
  assert.equal(state.getBringOver(), undefined);
  assert.equal(git(repo, "show", "main:source.txt"), "s");
});
