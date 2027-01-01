import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { applyDecisions, pending, request } from "../lib/decisions.mjs";
import { queue, runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const NOTES = { result: passing("fine, one rough edge", "PASS+NOTES") };
const FAIL = { result: "crashes on empty input\n\nVERDICT: FAIL" };
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const ID = "001-thing";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, extra = {}) {
  const root = tempDir("decisions-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, `tickets/ready/${ID}.md`), "# Thing\n");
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
    dailyCap: 5,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra,
  };
  return { repo, config, state: openState(join(root, "state")) };
}

function onMain(repo, path) {
  try {
    return git(repo, "show", `main:${path}`);
  } catch {
    return undefined;
  }
}

test("approving a passed ticket merges it on the base branch, keeps the note and takes it off the queue", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  request(state.dir, ID, "merge", "Tried it on my phone, fine.");
  assert.equal(pending(state.dir).length, 1);
  assert.equal(await applyDecisions(config, state), 1);
  assert.equal(pending(state.dir).length, 0);
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.equal(onMain(repo, "feature.txt"), "x");
  assert.match(git(repo, "log", "-1", "--merges", "--format=%s"), /Merge agent\/001-thing: approved by you/);
  const verdict = git(repo, "show", `agent/${ID}~1:docs/work/${ID}/4-test/verdict.md`);
  assert.equal(onMain(repo, `docs/work/${ID}/4-test/verdict.md`), undefined);
  assert.equal(onMain(repo, `tickets/ready/${ID}.md`), undefined);
  assert.match(onMain(repo, "docs/ADR.md"), /^## 001-thing: /m);
  assert.match(verdict, /VERDICT: PASS/);
  assert.match(verdict, /Tried it on my phone, fine\./);
  assert.equal(state.tickets[ID].status, "merged");
  assert.deepEqual(queue(config, state), []);
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("merging a blocked ticket records that it went in without a passing verdict", async () => {
  const { repo, config, state } = setup([GOOD, FAIL]);
  assert.equal(await runOnce(config, state), "blocked");
  request(state.dir, ID, "merge", "The verifier's browser was the problem.");
  await applyDecisions(config, state);
  const verdict = git(repo, "show", `agent/${ID}~1:docs/work/${ID}/4-test/verdict.md`);
  assert.match(onMain(repo, "docs/ADR.md"), /It was merged by hand, without a passing review\./);
  assert.match(verdict, /VERDICT: OVERRIDE/);
  assert.match(verdict, /The verifier's browser was the problem\./);
  assert.match(verdict, /crashes on empty input/);
  assert.equal(state.tickets[ID].status, "merged");
  assert.equal(await runOnce(config, state), "idle");
});

test("a merge whose gates fail on the base branch is undone and the ticket stops with the reason", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  writeFileSync(join(repo, "bad"), "");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "someone broke main");
  const before = git(repo, "rev-parse", "HEAD");
  request(state.dir, ID, "merge");
  await applyDecisions(config, state);
  assert.equal(git(repo, "rev-parse", "HEAD"), before);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(state.tickets[ID].status, "blocked");
  assert.match(state.tickets[ID].reason, /undone[\s\S]*The gates \(sh scripts\/gates\.sh\) failed/);
});

test("a merge whose project check fails on the base branch is undone and the ticket stops with the reason", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  writeFileSync(join(repo, ".gitignore"), ".verify-evidence/\n");
  writeFileSync(join(repo, "scripts/check.sh"), "test ! -e checkbad\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "add a project check");
  assert.equal(await runOnce(config, state), "review");
  writeFileSync(join(repo, "checkbad"), "");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "someone broke the check on main");
  const before = git(repo, "rev-parse", "HEAD");
  request(state.dir, ID, "merge");
  await applyDecisions(config, state);
  assert.equal(git(repo, "rev-parse", "HEAD"), before);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(state.tickets[ID].status, "blocked");
  assert.match(state.tickets[ID].reason, /undone[\s\S]*The check \(sh scripts\/check\.sh\) failed/);
});

test("a merge with conflicts changes nothing on the base branch", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  writeFileSync(join(repo, "feature.txt"), "other");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "main moved");
  const before = git(repo, "rev-parse", "HEAD");
  request(state.dir, ID, "merge");
  await applyDecisions(config, state);
  assert.equal(git(repo, "rev-parse", "HEAD"), before);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.match(state.tickets[ID].reason, /conflicts/);
  git(repo, "merge", "-q", "--no-ff", "-X", "theirs", "-m", "merged by hand", `agent/${ID}`);
  const byHand = git(repo, "rev-parse", "HEAD");
  await runOnce(config, state);
  assert.equal(git(repo, "rev-parse", "HEAD"), byHand);
});

const AGAIN = { write: { "feature.txt": "y" }, commit: true };
const logOf = (state) => readFileSync(join(state.dir, "orchestrator.log"), "utf8");
const lastBuild = () => readFileSync(`${process.env.FAKE_PLAN}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line)).filter((args) => args[args.indexOf("--model") + 1] === "sonnet").at(-1).join("\n");

for (const [verdict, status] of [[FAIL, "blocked"], [NOTES, "review"]]) {
  test(`trying a ticket that is ${status} again carries on from the work that is there`, async () => {
    const { repo, config, state } = setup([GOOD, verdict, AGAIN, PASS]);
    assert.equal(await runOnce(config, state), status);
    const before = state.tickets[ID];
    const head = git(repo, "rev-parse", before.branch);
    request(state.dir, ID, "retry", "The button is off screen on a phone.", "another device, Safari on a phone");
    await applyDecisions(config, state);
    const after = state.tickets[ID];
    assert.equal(after.status, "resume");
    assert.deepEqual([after.branch, after.attempts, after.session], [before.branch, before.attempts, before.session]);
    assert.equal(git(repo, "rev-parse", after.branch), head);
    assert.equal(git(repo, "branch", "--list", "stale/*"), "");
    assert.equal(after.session, "session-1");
    assert.match(after.finding, /off screen on a phone/);
    assert.match(after.finding, status === "blocked" ? /crashes on empty input/ : /fine, one rough edge/);
    assert.match(onMain(repo, `tickets/ready/${ID}.md`), /## Notes from your review[^\n]*\nThe button is off screen on a phone\./);
    assert.match(logOf(state), new RegExp(`${ID}: retry done, asked \\d\\d:\\d\\d:\\d\\d from another device, Safari on a phone: carries on`));
    assert.equal(await runOnce(config, state), "review");
    assert.match(logOf(state), /: continued/);
    assert.match(lastBuild(), /--resume\nsession-1/);
    assert.match(lastBuild(), status === "blocked" ? /crashes on empty input/ : /fine, one rough edge/);
    assert.match(lastBuild(), /off screen on a phone/);
    assert.equal(git(repo, "show", `agent/${ID}:feature.txt`), "y");
  });
}

test("trying again after a merge that failed hands over that failure, not the passing verdict", async () => {
  const { repo, config, state } = setup([GOOD, NOTES]);
  assert.equal(await runOnce(config, state), "review");
  writeFileSync(join(repo, "feature.txt"), "other");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "main moved");
  request(state.dir, ID, "merge");
  await applyDecisions(config, state);
  assert.match(state.tickets[ID].reason, /conflicts/);
  request(state.dir, ID, "retry");
  await applyDecisions(config, state);
  assert.match(state.tickets[ID].finding, /conflicts/);
  assert.equal(state.tickets[ID].session, "session-1");
});

test("trying again starts fresh and says why when the branch is gone", async () => {
  const { repo, config, state } = setup([GOOD, FAIL]);
  assert.equal(await runOnce(config, state), "blocked");
  git(repo, "branch", "-D", `agent/${ID}`);
  request(state.dir, ID, "retry");
  await applyDecisions(config, state);
  assert.equal(state.tickets[ID], undefined);
  assert.match(logOf(state), /retry done, asked \S+ by a request file that did not come through the page: started fresh, because branch agent\/001-thing no longer exists/);
});

test("a request to try again stays filed while the ticket's work is not saved yet", async () => {
  const { repo, config, state } = setup([GOOD, FAIL]);
  assert.equal(await runOnce(config, state), "blocked");
  state.note(ID, { branch: `agent/${ID}` });
  for (const action of ["retry", "restart"]) {
    request(state.dir, ID, action);
    assert.equal(await applyDecisions(config, state), 0);
    assert.equal(pending(state.dir)[0].action, action);
    assert.equal(state.tickets[ID].status, "blocked");
    assert.equal(git(repo, "branch", "--list", "stale/*"), "");
  }
});

test("starting a ticket over adds the note to it, keeps the old work and builds again", async () => {
  const { repo, config, state } = setup([GOOD, NOTES, AGAIN, PASS]);
  assert.equal(await runOnce(config, state), "review");
  request(state.dir, ID, "restart", "The button is off screen on a phone.");
  assert.equal(await runOnce(config, state), "review");
  assert.match(logOf(state), /restart done, [^\n]*starts over, the old work is kept as stale\//);
  assert.match(onMain(repo, `tickets/ready/${ID}.md`), /## Notes from your review[^\n]*\nThe button is off screen on a phone\./);
  assert.match(git(repo, "branch", "--list", "stale/*"), /stale\/001-thing-\d+/);
  assert.equal(git(repo, "show", `agent/${ID}:feature.txt`), "y");
});

test("rejecting a ticket moves it out of the queue for good", async () => {
  const { repo, config, state } = setup([GOOD, FAIL]);
  assert.equal(await runOnce(config, state), "blocked");
  request(state.dir, ID, "reject", "Not wanted any more.");
  assert.equal(await runOnce(config, state), "idle");
  assert.equal(onMain(repo, `tickets/ready/${ID}.md`), undefined);
  assert.match(onMain(repo, `tickets/rejected/${ID}.md`), /## Cancelled[^\n]*\nNot wanted any more\./);
  assert.equal(state.tickets[ID].status, "rejected");
  assert.ok(state.tickets[ID].cancelled);
  assert.equal(git(repo, "branch", "--list", `agent/${ID}`, "stale/*"), "");
});

test("decisions wait while the repository is not clean on the base branch", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  writeFileSync(join(repo, "stray.txt"), "");
  request(state.dir, ID, "merge");
  assert.equal(await applyDecisions(config, state), 0);
  assert.equal(pending(state.dir).length, 1);
  assert.equal(onMain(repo, "feature.txt"), undefined);
});

test("with auto-merge on, a plain PASS is merged and a PASS+NOTES waits for you", async () => {
  const { repo, config, state } = setup([GOOD, PASS], { autoMerge: true });
  assert.equal(await runOnce(config, state), "merged");
  assert.equal(onMain(repo, "feature.txt"), "x");
  assert.match(git(repo, "log", "-1", "--merges", "--format=%s"), /approved by the orchestrator/);
  const noted = setup([GOOD, NOTES], { autoMerge: true });
  assert.equal(await runOnce(noted.config, noted.state), "review");
  assert.equal(onMain(noted.repo, "feature.txt"), undefined);
  assert.equal(existsSync(join(noted.repo, "feature.txt")), false);
  assert.equal(readFileSync(join(noted.repo, "scripts/gates.sh"), "utf8"), "test ! -e bad\n");
});

test("a decision from mission control is applied by `decide` with the base branch and gates of the last run", async () => {
  const { repo, config, state } = setup([GOOD, PASS]);
  git(repo, "branch", "-m", "main", "trunk");
  const trunk = { ...config, base: "trunk" };
  assert.equal(await runOnce(trunk, state), "review");
  const home = join(dirname(repo), "home");
  const linked = join(home, "app");
  mkdirSync(home);
  execFileSync("mv", [state.dir, linked]);
  writeFileSync(join(linked, "orchestrator.json"), JSON.stringify({ base: "trunk", gates: "sh scripts/gates.sh" }));
  request(linked, ID, "merge");
  const env = { ...process.env, ACHENTIC_HOME: home, ACHENTIC_TIDY_DOCKER: "off", CLAUDE_CODE_TMPDIR: tempDir("tries-") };
  delete env.ACHENTIC_BASE;
  delete env.ACHENTIC_GATES;
  const said = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "decide", "--repo", repo], { env, encoding: "utf8" });
  assert.match(said, /decisions applied: 1/);
  assert.equal(git(repo, "show", "trunk:feature.txt"), "x");
  assert.equal(git(repo, "branch", "--show-current"), "trunk");
  assert.deepEqual(readdirSync(env.CLAUDE_CODE_TMPDIR), []);
});
