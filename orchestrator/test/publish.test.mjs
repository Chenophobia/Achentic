import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { publish, syncBase } from "../lib/publish.mjs";
import { review } from "../lib/review.mjs";
import { openState } from "../lib/state.mjs";

const here = dirname(fileURLToPath(import.meta.url));

function git(repo, ...args) {
  return execFileSync("git", args, {
    cwd: repo,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "user.useConfigOnly",
      GIT_CONFIG_VALUE_0: "true",
    },
  }).trim();
}

function addTicket(repo, id, verdict = "PASS") {
  const dir = `docs/work/${id}`;
  mkdirSync(join(repo, dir, "1-plan"), { recursive: true });
  mkdirSync(join(repo, dir, "4-test"), { recursive: true });
  writeFileSync(join(repo, dir, "1-plan/ticket.md"), `# Thing ${id}\n`);
  writeFileSync(join(repo, dir, "4-test/verdict.md"), `Looked fine.\n\nVERDICT: ${verdict}\n`);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", `${id}: record plan, test output and verdict ${verdict}`);
}

function setup({ base = "main", defaultBranch = "main", publishBranch = "achentic-tickets" } = {}) {
  const root = mkdtempSync(join(tmpdir(), "publish-"));
  const origin = join(root, "origin.git");
  const repo = join(root, "app");
  git(root, "init", "-q", "--bare", "-b", defaultBranch, origin);
  git(root, "init", "-q", "-b", base, repo);
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "remote", "add", "origin", origin);
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "init\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  git(repo, "push", "-q", "origin", `${base}:${defaultBranch}`);
  const gh = join(root, "gh");
  mkdirSync(gh);
  process.env.FAKE_GH = gh;
  const config = { repo, base, publish: publishBranch, ghBin: join(here, "fake-gh.mjs") };
  const state = openState(join(root, "state"));
  const prs = () => JSON.parse(readFileSync(join(gh, "prs.json"), "utf8"));
  const setPr = (number, patch) => writeFileSync(join(gh, "prs.json"), JSON.stringify(prs().map((pull) => (pull.number === number ? { ...pull, ...patch } : pull))));
  const calls = () => readFileSync(join(gh, "calls"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const log = () => readFileSync(join(state.dir, "orchestrator.log"), "utf8");
  return { root, origin, repo, config, state, gh, prs, setPr, calls, log };
}

function clone(root, origin, name) {
  const dest = join(root, name);
  git(root, "clone", "-q", origin, dest);
  git(dest, "config", "user.name", "test");
  git(dest, "config", "user.email", "test@localhost");
  return dest;
}

function squashMerge(setupResult, subject) {
  const { root, origin, gh } = setupResult;
  const work = clone(root, origin, `work-${subject}`);
  git(work, "fetch", "-q", "origin", "achentic-tickets");
  git(work, "merge", "-q", "--squash", "origin/achentic-tickets");
  git(work, "commit", "-q", "-m", `${subject} (#1)`);
  git(work, "push", "-q", "origin", "main");
  const headRefOid = git(origin, "rev-parse", "achentic-tickets");
  const prs = JSON.parse(readFileSync(join(gh, "prs.json"), "utf8"));
  writeFileSync(join(gh, "prs.json"), JSON.stringify(prs.map((pull) => ({ ...pull, state: "MERGED", headRefOid }))));
}

test("with the setting off, a run pushes, fetches and asks gh about nothing", async () => {
  const { repo, state } = setup();
  const config = { repo, base: "main" };
  addTicket(repo, "ACH-1");
  await syncBase(config, state);
  await publish(config, state);
  assert.equal(existsSync(join(process.env.FAKE_GH, "calls")), false);
  assert.equal(git(repo, "ls-remote", "--heads", "origin").includes("achentic-tickets"), false);
});

test("a run pushes a new branch and opens a draft pull request naming what it waits for", async () => {
  const { repo, origin, config, state, prs, log } = setup();
  addTicket(repo, "ACH-1");
  writeFileSync(join(repo, "tickets/ready/ACH-2.md"), "# Next\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "queue ACH-2");
  await publish(config, state);
  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
  const [pull] = prs();
  assert.equal(pull.title, "ACH-1: Thing ACH-1");
  assert.equal(pull.isDraft, true);
  assert.match(pull.body, /Waiting for: ACH-2/);
  assert.match(pull.body, /ACH-1: Thing ACH-1 — PASS/);
  assert.match(log(), /publish: pull request #1 opened \(draft\), tickets ACH-1/);
});

test("a later push rewrites the tracked block, keeps the rest of the body, and marks the draft ready once nothing is left to start", async () => {
  const { repo, config, state, prs, setPr } = setup();
  addTicket(repo, "ACH-1");
  writeFileSync(join(repo, "tickets/ready/ACH-2.md"), "# Next\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "queue ACH-2");
  await publish(config, state);
  setPr(1, { body: "Opened by someone.\n\n<!-- achentic:tickets -->\nstale\n<!-- /achentic:tickets -->\n\nMore notes below." });

  addTicket(repo, "ACH-2");
  git(repo, "rm", "-q", "tickets/ready/ACH-2.md");
  git(repo, "commit", "-q", "-m", "ACH-2 started");
  await publish(config, state);

  const [pull] = prs();
  assert.equal(pull.isDraft, false);
  assert.match(pull.body, /^Opened by someone\./);
  assert.match(pull.body, /More notes below\.$/);
  assert.doesNotMatch(pull.body, /Waiting for/);
  assert.match(pull.body, /ACH-1: Thing ACH-1/);
  assert.match(pull.body, /ACH-2: Thing ACH-2/);
  assert.equal(pull.title, "ACH-1 to ACH-2: 2 tickets");
});

test("review finds the pull request by the published branch, not the base", async () => {
  const { repo, gh, config, state, calls } = setup({ base: "master" });
  addTicket(repo, "ACH-1");
  await publish(config, state);
  writeFileSync(join(gh, "pulls.json"), JSON.stringify([{
    number: 1,
    head: { ref: "achentic-tickets", sha: git(repo, "rev-parse", "master") },
    base: { ref: "main", repo: { html_url: "https://github.test/me/app" } },
  }]));
  const said = await review({ ...config, base: "master" }, state);
  assert.equal(said, "pull request #1: 1 posted");
  assert.equal(calls().find((call) => call.path?.includes("/pulls?")).path, "repos/{owner}/{repo}/pulls?state=open&head={owner}:achentic-tickets");
});

test("a push that is not a fast-forward is refused, logged, and nothing is forced", async () => {
  const { root, repo, origin, config, state, log } = setup();
  const elsewhere = clone(root, origin, "elsewhere");
  git(elsewhere, "switch", "-q", "-c", "achentic-tickets");
  writeFileSync(join(elsewhere, "elsewhere.txt"), "y");
  git(elsewhere, "add", "-A");
  git(elsewhere, "commit", "-q", "-m", "elsewhere");
  git(elsewhere, "push", "-q", "origin", "achentic-tickets");
  const refused = git(origin, "rev-parse", "achentic-tickets");

  addTicket(repo, "ACH-1");
  await publish(config, state);
  assert.match(log(), /publish: push to achentic-tickets was refused/);
  assert.equal(git(origin, "rev-parse", "achentic-tickets"), refused);
});

test("gh failing to find the pull request is logged, and the already-pushed branch is left as it is", async () => {
  const { repo, origin, config, state, gh, log } = setup();
  addTicket(repo, "ACH-1");
  writeFileSync(join(gh, "down"), "");
  await publish(config, state);
  assert.match(log(), /publish: gh failed/);
  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
});

test("once the pull request is merged, the base catches up to the default branch and the published branch is deleted", async () => {
  const setupResult = setup();
  const { repo, origin, config, state } = setupResult;
  addTicket(repo, "ACH-1");
  await publish(config, state);
  squashMerge(setupResult, "ACH-1");

  await syncBase(config, state);
  assert.equal(git(repo, "rev-parse", "main"), git(origin, "rev-parse", "main"));
  assert.ok(!git(origin, "branch", "-a").includes("achentic-tickets"));
  assert.ok(git(repo, "show", "main:docs/work/ACH-1/1-plan/ticket.md").length > 0);
});

test("an older, already-merged pull request of the publish branch does not make a run drop a ticket that has not reached GitHub yet", async () => {
  const setupResult = setup();
  const { repo, origin, config, state } = setupResult;
  addTicket(repo, "ACH-1");
  await publish(config, state);
  squashMerge(setupResult, "ACH-1");
  await syncBase(config, state);

  addTicket(repo, "ACH-2");
  git(repo, "push", "-q", "origin", "main:achentic-tickets");
  state.setPublished({ branch: "achentic-tickets", sha: git(repo, "rev-parse", "main") });
  const before = git(repo, "rev-parse", "main");

  await syncBase(config, state);

  assert.equal(git(repo, "rev-parse", "main"), before);
  assert.ok(git(repo, "show", "main:docs/work/ACH-2/4-test/verdict.md").length > 0);
  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
});

test("a ticket merged locally after the push rides along onto the new default branch commit, and only it carries into the next pull request", async () => {
  const setupResult = setup();
  const { repo, origin, config, state, prs } = setupResult;
  addTicket(repo, "ACH-1");
  await publish(config, state);
  squashMerge(setupResult, "ACH-1");

  addTicket(repo, "ACH-2");
  await syncBase(config, state);

  assert.ok(git(repo, "show", "main:docs/work/ACH-1/1-plan/ticket.md").length > 0);
  assert.ok(git(repo, "show", "main:docs/work/ACH-2/1-plan/ticket.md").length > 0);
  git(repo, "fetch", "-q", "origin", "main");
  const addedByUs = [...new Set(
    git(repo, "diff", "--name-only", "--diff-filter=A", "origin/main...main", "--", "docs/work")
      .split("\n").filter(Boolean).map((path) => path.split("/")[2]),
  )];
  assert.deepEqual(addedByUs, ["ACH-2"]);

  await publish(config, state);
  const [open] = prs().filter((pull) => pull.state === "OPEN");
  assert.equal(open.title, "ACH-2: Thing ACH-2");
  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
});

test("while the pull request is still open, a change elsewhere on the default branch is merged into the base without a force push", async () => {
  const setupResult = setup();
  const { root, repo, origin, config, state, log } = setupResult;
  addTicket(repo, "ACH-1");
  await publish(config, state);

  const elsewhere = clone(root, origin, "elsewhere");
  writeFileSync(join(elsewhere, "elsewhere.txt"), "y");
  git(elsewhere, "add", "-A");
  git(elsewhere, "commit", "-q", "-m", "elsewhere");
  git(elsewhere, "push", "-q", "origin", "main");

  await syncBase(config, state);
  assert.equal(git(repo, "show", "main:elsewhere.txt"), "y");
  assert.ok(git(repo, "show", "main:docs/work/ACH-1/1-plan/ticket.md").length > 0);
  await publish(config, state);
  assert.doesNotMatch(log(), /force/);
});

function handMerge(repo, origin, ticket) {
  git(repo, "push", "-q", "origin", `main:achentic-tickets`);
  git(repo, "push", "-q", "origin", "main:main");
  writeFileSync(join(process.env.FAKE_GH, "prs.json"), JSON.stringify([{
    number: 1,
    state: "MERGED",
    isDraft: false,
    headRefName: "achentic-tickets",
    baseRefName: "main",
    title: `${ticket}: Thing ${ticket}`,
    body: "",
    url: "https://github.test/me/app/pull/1",
  }]));
}

test("when the orchestrator has no record of a push and the base holds a merged ticket the default branch lacks, a merged pull request leaves the base and the branch alone, then the run still publishes it", async () => {
  const { repo, origin, config, state, prs, log } = setup();
  addTicket(repo, "ACH-1");
  handMerge(repo, origin, "ACH-1");

  addTicket(repo, "ACH-2");
  const before = git(repo, "rev-parse", "main");

  await syncBase(config, state);

  assert.equal(git(repo, "rev-parse", "main"), before);
  assert.ok(git(repo, "show", "main:docs/work/ACH-1/4-test/verdict.md").length > 0);
  assert.ok(git(repo, "show", "main:docs/work/ACH-2/4-test/verdict.md").length > 0);
  assert.match(log(), /main holds work main does not have/);
  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
  assert.equal(state.getPublished(), undefined);

  await publish(config, state);
  const [opened] = prs().filter((pull) => pull.state === "OPEN");
  assert.equal(opened.title, "ACH-2: Thing ACH-2");
});

test("when the orchestrator has no record of a push and the base's files already match the default branch, the base is reset as today and the push is recorded", async () => {
  const { repo, origin, config, state, log } = setup();
  addTicket(repo, "ACH-1");
  handMerge(repo, origin, "ACH-1");
  const merged = git(repo, "rev-parse", "main");

  await syncBase(config, state);

  assert.equal(git(repo, "rev-parse", "main"), merged);
  assert.deepEqual(state.getPublished(), { branch: "achentic-tickets", sha: merged });
  assert.match(log(), /caught up with main/);
  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
});

test("a branch that was pushed again after the merge is not deleted, and the base still catches up", async () => {
  const setupResult = setup();
  const { root, repo, origin, config, state, log } = setupResult;
  addTicket(repo, "ACH-1");
  await publish(config, state);
  squashMerge(setupResult, "ACH-1");

  const elsewhere = clone(root, origin, "elsewhere-push");
  git(elsewhere, "fetch", "-q", "origin", "achentic-tickets");
  git(elsewhere, "switch", "-q", "achentic-tickets");
  writeFileSync(join(elsewhere, "new-round.txt"), "y");
  git(elsewhere, "add", "-A");
  git(elsewhere, "commit", "-q", "-m", "next round pushed early");
  git(elsewhere, "push", "-q", "origin", "achentic-tickets");

  await syncBase(config, state);

  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
  assert.equal(git(repo, "rev-parse", "main"), git(origin, "rev-parse", "main"));
  assert.match(log(), /caught up with main/);
});

test("a ticket merged locally after the push is still on the base afterwards even when its branch had merged the base into itself before it was merged", async () => {
  const setupResult = setup();
  const { repo, origin, config, state, prs } = setupResult;
  addTicket(repo, "ACH-1");
  await publish(config, state);
  squashMerge(setupResult, "ACH-1");

  git(repo, "switch", "-q", "-c", "agent/ACH-2");
  addTicket(repo, "ACH-2");
  git(repo, "switch", "-q", "main");
  writeFileSync(join(repo, "hotfix.txt"), "h\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "hotfix landed on base while ACH-2 was building");
  git(repo, "switch", "-q", "agent/ACH-2");
  git(repo, "merge", "-q", "--no-edit", "main");
  git(repo, "switch", "-q", "main");
  git(repo, "merge", "-q", "--no-edit", "agent/ACH-2");

  await syncBase(config, state);

  assert.ok(git(repo, "show", "main:docs/work/ACH-2/4-test/verdict.md").length > 0);
  assert.ok(git(repo, "show", "main:hotfix.txt").length > 0);
  git(repo, "fetch", "-q", "origin", "main");
  const addedByUs = [...new Set(
    git(repo, "diff", "--name-only", "--diff-filter=A", "origin/main...main", "--", "docs/work")
      .split("\n").filter(Boolean).map((path) => path.split("/")[2]),
  )];
  assert.deepEqual(addedByUs, ["ACH-2"]);

  await publish(config, state);
  const [open] = prs().filter((pull) => pull.state === "OPEN");
  assert.equal(open.title, "ACH-2: Thing ACH-2");
  assert.ok(git(origin, "ls-remote", "--heads", origin, "achentic-tickets").includes("achentic-tickets"));
});

test("when bringing in the default branch would conflict, the merge is undone and the base is left as it was", async () => {
  const setupResult = setup();
  const { root, repo, origin, config, state, log } = setupResult;
  writeFileSync(join(repo, "shared.txt"), "base\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "shared");
  git(repo, "push", "-q", "origin", "main");
  const elsewhere = clone(root, origin, "elsewhere");

  writeFileSync(join(repo, "shared.txt"), "local\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "local change, not pushed");
  addTicket(repo, "ACH-1");
  await publish(config, state);
  const before = git(repo, "rev-parse", "main");

  writeFileSync(join(elsewhere, "shared.txt"), "elsewhere\n");
  git(elsewhere, "add", "-A");
  git(elsewhere, "commit", "-q", "-m", "conflicting change");
  git(elsewhere, "push", "-q", "origin", "main");

  await syncBase(config, state);
  assert.equal(git(repo, "rev-parse", "main"), before);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.match(log(), /would conflict; left main as it was/);
});
