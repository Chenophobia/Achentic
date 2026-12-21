import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyDecisions, request, sendBack } from "../lib/decisions.mjs";
import { runAll, runOnce } from "../lib/pipeline.mjs";
import { review } from "../lib/review.mjs";
import { logLeftover, syncMerging } from "../lib/ship.mjs";
import { openState } from "../lib/state.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const FIX = { write: { "fix.txt": "y" }, commit: true };
const PASS = { result: "looked fine\n\nVERDICT: PASS" };
const PASS_AGAIN = { result: "looked fine after the fix\n\nVERDICT: PASS" };
const ID = "001-thing";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), "ship-"));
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
  const setPr = (number, patch) => writeFileSync(join(gh, "prs.json"), JSON.stringify(prs().map((pull) => (pull.number === number ? { ...pull, ...patch } : pull))));
  return { root, origin, repo, config, state, gh, prs, setPr };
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
  writeFileSync(join(gh, "prs.json"), JSON.stringify(prs.map((pull) => (pull.headRefName === branch ? { ...pull, state: "MERGED", mergedBy } : pull))));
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
});

test("status prints which pull request a merging ticket is waiting in", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr" } });
  const { repo, config, state } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  const home = join(dirname(state.dir), "achentic-home");
  mkdirSync(home, { recursive: true });
  cpSync(state.dir, join(home, basename(repo)), { recursive: true });
  const env = { ...process.env, ACHENTIC_HOME: home, ACHENTIC_BASE: config.base, ACHENTIC_GATES: config.gates, ACHENTIC_MERGE: "pr" };
  const said = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], { env, encoding: "utf8" });
  assert.match(said, new RegExp(`${ID}: merging in pull request #${state.tickets[ID].pr.number}`));
});

test("a run does not end while a ticket is merging, and a ticket that does not depend on it is built meanwhile", async () => {
  const tickets = { "002-other": "# Other\n" };
  const plan = [GOOD, PASS, { write: { "other.txt": "o" }, commit: true }, PASS];
  const { config, state } = setup(plan, { tickets, config: { merge: "pr", maxPauses: 1 } });
  const sleep = async () => {};
  const results = await runAll(config, state, { sleep });
  assert.equal(results[0], "merging");
  assert.equal(results[1], "merging");
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(state.tickets["002-other"].status, "merging");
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
  assert.ok(git(repo, "show", "main:docs/work/001-thing/1-plan/ticket.md").length > 0);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.ok(!git(origin, "branch", "-a").includes(`agent/${ID}`));
  assert.equal(state.tickets["002-next"].status, "merging");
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
  const setupResult = setup([GOOD, PASS, FIX, PASS_AGAIN], { config: { merge: "pr" } });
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
  assert.equal(await runOnce(config, state), "idle");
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

test("gh being unreachable while a pull request is open leaves the ticket merging and waits five minutes, not a tight loop", async () => {
  const setupResult = setup([GOOD, PASS], { config: { merge: "pr", maxPauses: 1 } });
  const { config, state, gh } = setupResult;
  assert.equal(await runOnce(config, state), "merging");
  writeFileSync(join(gh, "down"), "");
  const slept = [];
  const sleep = async (ms) => {
    slept.push(ms);
    rmSync(join(gh, "down"), { force: true });
  };
  const results = await runAll(config, state, { sleep });
  assert.deepEqual(slept, [5 * 60_000]);
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(results.at(-1), "idle, the waits are used up");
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

test("a commit the base holds that GitHub lacks, and that ACHENTIC_PUBLISH is not set to carry, is named in one log line", () => {
  const { repo, config, state } = setup([], { config: { merge: "pr" } });
  writeFileSync(join(repo, "tickets/ready/003-filed.md"), "# Filed from mission control\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "003-filed: filed from mission control");
  logLeftover(config, state);
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /ship: main holds 1 commit\(s\) GitHub lacks and ACHENTIC_PUBLISH is not set: 003-filed: filed from mission control/);
});

test("a ticket restarted from scratch after a stale push force-with-leases its branch back to origin", async () => {
  const plan = [GOOD, PASS, { write: { "feature2.txt": "x2" }, commit: true }, { result: "looked fine again\n\nVERDICT: PASS" }];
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
