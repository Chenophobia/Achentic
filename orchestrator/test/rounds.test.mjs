import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runAll, runOnce } from "../lib/pipeline.mjs";
import { gitProgram } from "../lib/proc.mjs";
import { covers, lookAtRound, proofOf, refusedBy } from "../lib/rounds.mjs";
import { syncMerging } from "../lib/ship.mjs";
import { openState } from "../lib/state.mjs";
import { pause, resume } from "../lib/order.mjs";
import { request } from "../lib/decisions.mjs";
import { tempDir } from "./temp.mjs";
import { waitFor } from "./wait-for.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ID = "001-thing";
const BRANCH = `agent/${ID}`;
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const FIX = { write: { "fix.txt": "y" }, commit: true };
const PASS = { result: passing("looked fine") };
const HELD = { ...PASS, until: { file: "release" } };
const ONLY_OWN = /run only the tests and browser flows of what you changed, never all of them/i;

const git = (repo, ...args) => execFileSync(gitProgram(), args, { cwd: repo, encoding: "utf8" }).trim();

const check = (conclusion, more = {}) => ({ name: "tests", status: "COMPLETED", conclusion, detailsUrl: "https://github.test/me/app/actions/runs/7/job/1", completedAt: new Date().toISOString(), ...more });
const GREEN = () => [check("SUCCESS")];
const WAITING = () => [check("", { status: "IN_PROGRESS", completedAt: "0001-01-01T00:00:00Z" })];

function setup(plan, extra = {}) {
  const root = tempDir("rounds-");
  const origin = join(root, "origin.git");
  const repo = join(root, "app");
  git(root, "init", "-q", "--bare", "-b", "main", origin);
  git(root, "init", "-q", "-b", "main", repo);
  writeFileSync(join(origin, "hooks", "post-receive"), `#!/bin/sh\nwhile read old new ref; do case "$ref" in refs/heads/agent/*) echo "$new" >> "${join(root, "pushes")}";; esac; done\n`, { mode: 0o755 });
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "remote", "add", "origin", origin);
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  const ran = join(root, "ran");
  writeFileSync(join(repo, "scripts/gates.sh"), `echo "\${1:-full}" >> ${ran}\ncase "\${1:-}" in quick) ;; esac\ntest ! -e bad\n`);
  writeFileSync(join(repo, `tickets/ready/${ID}.md`), "# Thing\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  git(repo, "push", "-q", "origin", "main");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const gh = join(root, "gh");
  mkdirSync(join(gh, "runs"), { recursive: true });
  process.env.FAKE_GH = gh;
  const config = {
    repo, home: join(root, "state"), base: "main", gates: "sh scripts/gates.sh", round: "github", merge: "pr", autoMerge: true,
    claudeBin: join(here, "fake-claude.mjs"), ghBin: join(here, "fake-gh.mjs"), builderModel: "sonnet", verifierModel: "opus",
    dailyCap: 8, buildMaxUsd: 6, verdictMaxUsd: 4, maxAttempts: 2, pauseMs: 0, prPollMs: 50,
    buildTimeoutMs: 20_000, verdictTimeoutMs: 40_000, gatesTimeoutMs: 20_000, ...extra,
  };
  const state = openState(join(root, "state"));
  const checks = (list, more = {}, file = "checks.json") => writeFileSync(join(gh, file), JSON.stringify({ checks: list, fixedBy: "none", fixed: list, ...more }));
  const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
  const lines = (file) => read(file).split("\n").filter(Boolean);
  const fail = (said) => writeFileSync(join(gh, "fails.json"), JSON.stringify(said));
  return {
    repo, origin, root, config, state, gh, checks, fail,
    ran: () => lines(ran),
    pushes: () => lines(join(root, "pushes")).filter((sha) => !/^0+$/.test(sha)),
    rounds: () => [...read(join(state.dir, "orchestrator.log")).matchAll(/round at GitHub on (\w{7}), started by ([^,]+), (.+) after \d+ (?:s|min)/g)].map(([, sha, why, end]) => ({ sha, why, end })),
    asked: () => lines(join(gh, "calls")).map((line) => JSON.parse(line).path),
    prompts: () => lines(`${planFile}.calls`).map((line) => JSON.parse(line)).map((args) => args[args.indexOf("-p") + 1]),
    helpers: () => lines(`${planFile}.calls`).map((line) => JSON.parse(line)).map((args) => args[args.indexOf("--agents") + 1])[0],
    pr: () => JSON.parse(read(join(gh, "prs.json")))[0],
    log: () => read(join(state.dir, "orchestrator.log")),
  };
}

const merges = (app) => app.asked().filter((call) => call.startsWith("pr merge"));
const head = (app) => git(app.repo, "rev-parse", BRANCH);

async function merging(extra) {
  const app = setup([GOOD, PASS], extra);
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "merging");
  return app;
}

test("a smooth ticket runs all tests once, at GitHub: the machine runs only the quick checks and the judge is told not to run them", async () => {
  const app = setup([GOOD, PASS]);
  app.checks(GREEN());
  assert.equal(await runOnce(app.config, app.state), "merging");
  const passed = head(app);
  await syncMerging(app.config, app.state);
  assert.deepEqual(app.ran(), ["quick"]);
  assert.match(app.asked().find((call) => call.startsWith("pr create")), /--draft/);
  assert.deepEqual(merges(app), [`pr merge 1 --squash --match-head-commit ${passed}`]);
  assert.equal(app.pr().isDraft, false);
  const judge = app.prompts().at(-1);
  assert.match(judge, /Do not run the project's tests or its gates/);
  assert.doesNotMatch(judge, /Run the checks yourself|Run the project's checks yourself/);
  assert.match(app.helpers(), ONLY_OWN);
  assert.match(app.log(), /001-thing: round at GitHub on \w{7}, started by the builder's change, passed after \d+ s/);
  await syncMerging(app.config, app.state);
  assert.equal(app.state.tickets[ID].status, "merged");
});

test("a failed test at GitHub stops the judge and goes back to the same builder with its name, as one of the tries", async () => {
  const app = setup([GOOD, HELD, FIX, PASS]);
  app.checks([check("FAILURE")], { fixedBy: "fix.txt", fixed: GREEN() });
  writeFileSync(join(app.gh, "runs", "7.log"), "not ok 1 - adds two numbers\n  expected 3, got 4\n");
  assert.equal(await runOnce(app.config, app.state), "merging");
  assert.equal(app.state.tickets[ID].attempts, 2);
  assert.ok(!existsSync(join(app.root, "release")));
  const [first, , again] = app.prompts();
  assert.match(first, ONLY_OWN);
  assert.match(again, ONLY_OWN);
  assert.match(again, /GitHub ran all tests on \w{7} and they failed[\s\S]*not ok 1 - adds two numbers/);
  assert.match(app.log(), /started by the builder's change, failed \(tests\) after/);
  assert.match(app.log(), /started by the builder's fix, passed after/);
});

test("a failed topic waits until GitHub's whole run is over, and the builder gets the log of that run once", async () => {
  const app = setup([]);
  const sha = git(app.repo, "rev-parse", "HEAD");
  app.state.setRound(ID, { sha, pull: 1, why: "a test", since: new Date().toISOString() });
  const pull = { number: 1, state: "OPEN", headRefOid: sha, statusCheckRollup: [check("FAILURE", { name: "Queue" }), check("FAILURE", { name: "All checks passed" })] };
  writeFileSync(join(app.gh, "runs", "7.log"), "not ok 1 - adds two numbers\n");
  writeFileSync(join(app.gh, "run-list.json"), '[{"status":"in_progress"}]');
  assert.equal((await lookAtRound(app.config, app.state, ID, pull)).kind, "pending");
  writeFileSync(join(app.gh, "run-list.json"), '[{"status":"completed"}]');
  const { kind, finding } = await lookAtRound(app.config, app.state, ID, pull);
  assert.equal(kind, "failed");
  assert.equal(finding.match(/adds two numbers/g).length, 1);
  assert.match(finding, /- Queue:[\s\S]*- All checks passed$/);
});

test("after a stop the builder is still told to run only what it changed", async () => {
  const app = setup([{ result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true }, GOOD, PASS]);
  app.checks(GREEN());
  assert.equal(await runOnce(app.config, app.state), "paused");
  app.state.setTicket(ID, { ...app.state.tickets[ID], notBefore: undefined, finding: undefined, session: "s1" });
  await runOnce(app.config, app.state);
  const stopped = app.prompts()[1];
  assert.match(stopped, /You were stopped before you finished/);
  assert.match(stopped, ONLY_OWN);
});

test("the judge's pass alone does not merge: the pull request waits until the tests of that commit are green", async () => {
  const app = await merging();
  await syncMerging(app.config, app.state);
  assert.equal(app.pr().isDraft, false);
  app.checks([check("SKIPPED")]);
  await syncMerging(app.config, app.state);
  assert.deepEqual(merges(app), []);
  assert.equal(app.state.tickets[ID].status, "merging");
});

test("green tests alone do not merge: code the judge has not seen goes back to the judge", async () => {
  const app = await merging();
  git(app.repo, "switch", "-q", BRANCH);
  writeFileSync(join(app.repo, "late.txt"), "not judged\n");
  git(app.repo, "add", "-A");
  git(app.repo, "commit", "-q", "-m", "late");
  git(app.repo, "switch", "-q", "main");
  app.checks(GREEN());
  await syncMerging(app.config, app.state);
  await syncMerging(app.config, app.state);
  assert.deepEqual(merges(app), []);
  assert.equal(app.state.tickets[ID].status, "resume");
  assert.equal(app.state.tickets[ID].reason, "The judge looks at the change again");
});

test("a round that was cancelled is started once more without costing a try, and cancelled twice the ticket is stuck", async () => {
  for (const [second, status] of [[GREEN, "merging"], [() => [check("CANCELLED", { completedAt: new Date(Date.now() + 60_000).toISOString() })], "blocked"]]) {
    const app = await merging();
    app.checks([check("CANCELLED")]);
    app.checks(second(), {}, "checks-next.json");
    await syncMerging(app.config, app.state);
    assert.equal(app.state.tickets[ID].status, "merging");
    assert.deepEqual(app.asked().filter((call) => call.startsWith("run rerun")), ["run rerun 7"]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (status === "merging") app.checks([check("SUCCESS", { completedAt: new Date().toISOString() })]);
    await syncMerging(app.config, app.state);
    assert.equal(app.state.tickets[ID].status, status);
    assert.equal(app.state.tickets[ID].attempts, 1);
    assert.equal(merges(app).length, status === "merging" ? 1 : 0);
    assert.match(app.log(), /was cancelled after/);
    if (status === "blocked") assert.match(app.state.tickets[ID].reason, /was cancelled twice/);
  }
});

function runnersLog(reporter) {
  const dir = tempDir("timed-");
  writeFileSync(join(dir, "two.test.mjs"), 'import { test } from "node:test";\ntest("quick one", () => {});\ntest("slow one", () => new Promise((done) => setTimeout(done, 1100)));\n');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const said = execFileSync(process.execPath, ["--test", `--test-reporter=${reporter}`, "two.test.mjs"], { cwd: dir, env, encoding: "utf8" });
  return said.split("\n").map((line) => `tests\tRun sh scripts/gates.sh\t2027-01-01T00:00:00.0000000Z ${line}`).join("\n");
}

async function timedOutTwice(log) {
  const app = await merging();
  writeFileSync(join(app.gh, "runs", "7.log"), `tests\tRun\t2027-01-01T00:00:00.0000000Z The job has exceeded the maximum execution time of 15m0s.\n${log}`);
  app.checks([check("CANCELLED")]);
  app.checks([check("TIMED_OUT", { completedAt: new Date(Date.now() + 60_000).toISOString() })], {}, "checks-next.json");
  await looks(app, 2);
  assert.equal(app.state.tickets[ID].status, "resume");
  assert.match(app.log(), /ran out of time after/);
  return app.state.tickets[ID].finding;
}

test("a round that runs out of time twice goes back to the builder with the slowest tests, read from the log the test runner writes", async () => {
  for (const reporter of ["tap", "spec"]) {
    assert.match(await timedOutTwice(runnersLog(reporter)), /ran out of time twice[\s\S]*\n- 1 s: slow one\n- 0 s: quick one$/, reporter);
  }
});

test("a log that names no test times reaches the builder with its last lines, not with an empty list", async () => {
  const finding = await timedOutTwice("tests\tRun\t2027-01-01T00:00:00.0000000Z building the image, step 4 of 9");
  assert.match(finding, /names no test times[\s\S]*step 4 of 9/);
});

test("tests that never start are started once more, and then the ticket is stuck", async () => {
  const app = await merging();
  app.checks([]);
  app.config.prStuckMs = 0;
  await looks(app, 2);
  assert.deepEqual(app.asked().filter((call) => /^pr (close|reopen)/.test(call)), ["pr close 1", "pr reopen 1"]);
  await syncMerging(app.config, app.state);
  assert.equal(app.state.tickets[ID].status, "blocked");
  assert.match(app.state.tickets[ID].reason, /never started twice/);
});

test("while GitHub cannot be reached the ticket waits, and goes on by itself", async () => {
  const app = await merging();
  writeFileSync(join(app.gh, "down"), "");
  app.checks(GREEN());
  await syncMerging(app.config, app.state);
  assert.equal(app.state.tickets[ID].status, "merging");
  execFileSync("rm", [join(app.gh, "down")]);
  await syncMerging(app.config, app.state);
  assert.equal(merges(app).length, 1);
});

test("when another change reached main meanwhile, the two are joined and the tests run on the result before the merge", async () => {
  const app = setup([GOOD, PASS, PASS]);
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "merging");
  const other = join(app.root, "other");
  git(app.root, "clone", "-q", app.origin, other);
  git(other, "config", "user.name", "test");
  git(other, "config", "user.email", "test@localhost");
  writeFileSync(join(other, "theirs.txt"), "theirs\n");
  git(other, "add", "-A");
  git(other, "commit", "-q", "-m", "theirs");
  git(other, "push", "-q", "origin", "main");
  const before = head(app);
  app.checks(GREEN());
  await syncMerging(app.config, app.state);
  const joined = head(app);
  assert.notEqual(joined, before);
  assert.deepEqual(merges(app), []);
  assert.equal(await runOnce(app.config, app.state), "merging");
  assert.equal(app.prompts().length, 3);
  assert.ok(app.ran().every((line) => line === "quick"), app.ran().join());
  await syncMerging(app.config, app.state);
  assert.deepEqual(merges(app), [`pr merge 1 --squash --match-head-commit ${head(app)}`]);
  git(app.repo, "merge-base", "--is-ancestor", joined, head(app));
  assert.match(app.log(), /round at GitHub on \w{7}, started by the join with main, passed/);
});

test("a project that has not said github keeps its round on the machine, run once, and the judge does not repeat it", async () => {
  const app = setup([GOOD, PASS], { round: undefined });
  assert.equal(await runOnce(app.config, app.state), "merging");
  assert.deepEqual(app.ran(), ["full"]);
  assert.match(app.asked().find((call) => call.startsWith("pr merge")), /--auto --squash/);
  assert.match(app.prompts().at(-1), /Do not run the project's tests or its gates/);
  assert.equal(app.state.tickets[ID].proof, "machine");
});

test("the round goes to GitHub only with pull requests, a quick line and the project's word for it", () => {
  const app = setup([]);
  assert.equal(proofOf(app.config), "github");
  assert.equal(proofOf({ ...app.config, merge: "local" }), "machine");
  assert.equal(proofOf({ ...app.config, round: undefined }), "machine");
  assert.equal(proofOf({ ...app.config, gates: "npm run gates" }), "machine");
  assert.equal(proofOf({ ...app.config, gates: "npm run gates", quick: "npm run quick" }), "github");
  writeFileSync(join(app.repo, "achentic.json"), '{ "round": "github" }\n');
  git(app.repo, "add", "-A");
  git(app.repo, "commit", "-q", "-m", "say github");
  assert.equal(proofOf({ ...app.config, round: undefined }), "github");
  assert.equal(proofOf({ ...app.config, round: "machine" }), "machine");
});

test("the judged commit covers later joins of main and records, not later code", () => {
  const app = setup([]);
  const commit = (path, text) => {
    mkdirSync(dirname(join(app.repo, path)), { recursive: true });
    writeFileSync(join(app.repo, path), text);
    git(app.repo, "add", "-A");
    git(app.repo, "commit", "-q", "-m", path);
    return git(app.repo, "rev-parse", "HEAD");
  };
  git(app.repo, "switch", "-q", "-c", BRANCH);
  const judged = commit("feature.txt", "x");
  git(app.repo, "switch", "-q", "main");
  commit("theirs.txt", "y");
  git(app.repo, "switch", "-q", BRANCH);
  git(app.repo, "merge", "-q", "--no-edit", "main");
  const records = commit("docs/ADR.md", "# Decisions\n");
  assert.ok(covers(app.repo, ["main"], judged, records));
  assert.ok(!covers(app.repo, ["main"], judged, commit("late.txt", "z")));
  assert.ok(!covers(app.repo, ["main"], undefined, records));
});

test("with the records kept outside the branch, nothing is pushed after the tests started: the tested commit is the one that merges", async () => {
  const notes = { write: { "feature.txt": "x", "docs/work/001-thing/3-build/report.md": "done\n" }, commit: true };
  const app = setup([notes, PASS]);
  git(app.repo, "config", "achentic.recordsMoved", "true");
  const notesFolder = join(app.root, "notes");
  mkdirSync(join(notesFolder, "state"), { recursive: true });
  writeFileSync(join(notesFolder, "state", "decisions.md"), "# Decisions\n");
  process.env.ACHENTIC_NOTES = notesFolder;
  try {
    app.checks(GREEN());
    assert.equal(await runOnce(app.config, app.state), "merging");
    const tested = app.state.rounds[ID].sha;
    assert.equal(git(app.origin, "rev-parse", BRANCH), tested);
    assert.equal(git(app.origin, "ls-tree", "-r", "--name-only", tested, "docs", "tickets"), "");
    await syncMerging(app.config, app.state);
    assert.deepEqual(merges(app), [`pr merge 1 --squash --match-head-commit ${tested}`]);
    assert.equal(app.log().match(/round at GitHub/g).length, 1);
  } finally {
    delete process.env.ACHENTIC_NOTES;
  }
});

test("a check list that looks green does not merge while a run on that commit has not finished", async () => {
  const app = await merging();
  app.checks(GREEN());
  writeFileSync(join(app.gh, "run-list.json"), '[{"status":"completed"},{"status":"queued"}]');
  await syncMerging(app.config, app.state);
  assert.deepEqual(merges(app), []);
  writeFileSync(join(app.gh, "run-list.json"), '[{"status":"completed"}]');
  await syncMerging(app.config, app.state);
  assert.equal(merges(app).length, 1);
});

test("a merge GitHub keeps refusing blocks the ticket with the reason instead of waiting forever", async () => {
  const app = await merging();
  app.checks(GREEN());
  app.fail({ "pr merge": "GraphQL: At least 1 approving review is required" });
  await syncMerging(app.config, app.state);
  assert.equal(app.state.tickets[ID].status, "merging");
  app.config.prStuckMs = 0;
  await syncMerging(app.config, app.state);
  assert.equal(app.state.tickets[ID].status, "blocked");
  assert.match(app.state.tickets[ID].reason, /approving review is required/);
});

test("a refused push blocks the ticket with what the server said", async () => {
  const app = setup([GOOD, PASS]);
  writeFileSync(join(app.origin, "hooks", "pre-receive"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  assert.equal(await runOnce(app.config, app.state), "blocked");
  assert.match(app.state.tickets[ID].reason, /GitHub refused the branch[\s\S]*rejected/);
});

test("only a clear refusal counts as one: everything else GitHub or git can say is waited out", () => {
  const push = (said) => new Error(`Command failed: git push origin a:b\n${said}`);
  const ask = (said) => new Error(`gh pr create --title HTTP 404 page timed out exited 1: ${said}`);
  for (const error of [
    push(" ! [remote rejected] a -> b (protected branch hook declined)"),
    push("remote: Permission to me/app.git denied to somebody."),
    push("fatal: unable to access 'https://github.com/me/app.git/': The requested URL returned error: 403"),
    ask("HTTP 422: Validation Failed"),
    ask("GraphQL: Draft pull requests are not supported in this repository."),
  ]) assert.ok(refusedBy(error), error.message);
  for (const error of [
    push("fatal: unable to access 'https://github.com/me/app.git/': Could not resolve host: github.com"),
    push("fatal: unable to access 'https://github.com/me/app.git/': The requested URL returned error: 502"),
    push("ssh: connect to host github.com port 22: No route to host\nfatal: Could not read from remote repository."),
    push("timed out"),
    ask("Post \"https://api.github.com/graphql\": dial tcp: i/o timeout"),
    ask("HTTP 502: Server Error"),
    ask("HTTP 403: You have exceeded a secondary rate limit"),
    ask("GraphQL: Something went wrong while executing your query"),
    new Error("gh pr list --head a timed out: "),
  ]) assert.ok(!refusedBy(error), error.message);
});

const NO = { result: "it does not hold\n\nVERDICT: FAIL" };

test("a GitHub that does not answer makes the ticket wait, whatever it says, also longer than a refusal may last", async () => {
  for (const said of ["Get \"https://api.github.com/graphql\": dial tcp: i/o timeout", "net/http: TLS handshake timeout", "connect: no route to host", "HTTP 403: API rate limit exceeded"]) {
    const app = setup([GOOD, PASS]);
    app.fail({ "pr list": said });
    assert.equal(await runOnce(app.config, app.state), "paused", said);
  }
  const app = await merging();
  app.checks(GREEN());
  app.config.prStuckMs = 0;
  app.fail({ "pr merge": "Post \"https://api.github.com/graphql\": dial tcp: i/o timeout" });
  await syncMerging(app.config, app.state);
  await syncMerging(app.config, app.state);
  assert.equal(app.state.tickets[ID].status, "merging");
  app.fail({});
  await syncMerging(app.config, app.state);
  assert.equal(app.pr().state, "MERGED");
});

test("the round of a change the judge turns down for the last time still gets its line in the log", async () => {
  const app = setup([GOOD, NO], { maxAttempts: 1 });
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "blocked");
  assert.match(app.log(), /round at GitHub on \w{7}, started by the builder's change, was left running[^\n]* after \d+ s/);
});

test("when the judge says no and the tests fail at the same time, the builder hears both", async () => {
  const app = setup([GOOD, NO, FIX, PASS]);
  app.checks([check("FAILURE")], { fixedBy: "fix.txt", fixed: GREEN(), once: "../state/logs/001-thing-verifier-1.json" });
  writeFileSync(join(app.gh, "runs", "7.log"), "not ok 1 - adds two numbers\n");
  assert.equal(await runOnce(app.config, app.state), "merging");
  const again = app.prompts()[2];
  assert.match(again, /not ok 1 - adds two numbers/);
  assert.match(again, /A non-author verifier failed the change/);
});

test("no ticket form and no filed ticket asks for the output of all tests as proof", () => {
  for (const file of ["tickets/TEMPLATE.md", "sensors/lib/verify-live.mjs", "sensors/lib/errors.mjs"]) {
    assert.doesNotMatch(readFileSync(join(here, "../..", file), "utf8"), /(npm run gates|gates\.sh)[^\n]*output/, file);
  }
});

test("a ticket the owner pauses during the judge's look keeps the pass, and Resume merges that commit without a second look", async () => {
  const app = setup([GOOD, HELD]);
  app.checks(GREEN());
  const run = runOnce(app.config, app.state);
  await waitFor(() => app.prompts().length === 2, "the judge at work");
  pause(app.root, ["all"]);
  writeFileSync(join(app.root, "release"), "");
  assert.equal(await run, "held");
  resume(app.root, ["all"]);
  assert.equal(await runOnce(app.config, app.state), "merging");
  await syncMerging(app.config, app.state);
  assert.equal(app.prompts().length, 2);
  assert.equal(merges(app).length, 1);
  assert.match(app.log(), /round at GitHub on \w{7}, started by the builder's change, passed/);
});

const BAD_GATEWAY = "HTTP 502: Bad Gateway (https://api.github.com/graphql)";

async function looks(app, count) {
  for (let n = 0; n < count; n += 1) await syncMerging(app.config, app.state);
}

test("a GitHub that fails between Achentic's close and reopen of its own pull request does not block the ticket", async () => {
  const app = await merging();
  app.checks([]);
  app.config.prStuckMs = 0;
  app.fail({ "pr reopen": BAD_GATEWAY });
  await looks(app, 4);
  assert.equal(app.state.tickets[ID].status, "merging");
  app.fail({});
  await looks(app, 1);
  assert.equal(app.pr().state, "OPEN");
  await new Promise((resolve) => setTimeout(resolve, 10));
  app.checks(GREEN());
  await looks(app, 1);
  assert.equal(app.pr().state, "MERGED");
});

test("a pass that arrives while the reopen still fails ends in a new pull request that merges", async () => {
  const app = setup([GOOD, HELD], { prStuckMs: 0 });
  app.checks([]);
  app.fail({ "pr reopen": BAD_GATEWAY });
  const run = runOnce(app.config, app.state);
  await waitFor(() => app.asked().some((call) => call.startsWith("pr reopen")), "a reopen that failed");
  writeFileSync(join(app.root, "release"), "");
  assert.equal(await run, "merging");
  app.fail({});
  app.config.prStuckMs = 600_000;
  app.checks(GREEN());
  await looks(app, 1);
  assert.deepEqual(merges(app).map((call) => call.split(" ")[2]), ["2"]);
});

test("a test that fails while a passed ticket waits for the owner's yes comes back to the builder", async () => {
  for (const [autoMerge, said] of [[false, PASS], ["1", { result: passing("fine, with notes", "PASS+NOTES") }]]) {
    const app = setup([GOOD, said], { autoMerge: autoMerge === "1" ? true : autoMerge });
    app.checks(WAITING());
    assert.equal(await runOnce(app.config, app.state), "review", said.result);
    await looks(app, 1);
    assert.equal(app.state.tickets[ID].status, "review");
    app.checks([check("FAILURE")]);
    await looks(app, 1);
    assert.equal(app.state.tickets[ID].status, "resume");
    assert.match(app.state.tickets[ID].finding, /checks failed|and they failed/);
    assert.match(app.log(), /started by the builder's change, failed \(tests\) after/);
  }
});

test("a green round leaves a waiting ticket for the owner, merges nothing and is logged once", async () => {
  const app = setup([GOOD, PASS], { autoMerge: false });
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "review");
  app.checks(GREEN());
  await looks(app, 3);
  assert.equal(app.state.tickets[ID].status, "review");
  assert.deepEqual(merges(app), []);
  assert.equal(app.pr().isDraft, true);
  assert.equal(app.log().match(/started by the builder's change, passed after/g).length, 1);
});

test("run --all does not end while the round of a ticket that waits for the owner still runs", async () => {
  const app = setup([GOOD, PASS, FIX, PASS], { autoMerge: false });
  app.checks(WAITING());
  const sleep = async () => app.checks([check("FAILURE")], { fixedBy: "fix.txt", fixed: GREEN() });
  await runAll(app.config, app.state, { sleep });
  assert.equal(app.prompts().length, 4);
  assert.equal(app.state.tickets[ID].status, "review");
});

const LOCAL = { merge: "local", round: undefined };

function otherWorkReachesMain(app) {
  if (git(app.repo, "branch", "--show-current") === "main") {
    writeFileSync(join(app.repo, "theirs.txt"), "theirs\n");
    git(app.repo, "add", "theirs.txt");
    return git(app.repo, "commit", "-q", "-m", "theirs");
  }
  const blob = execFileSync(gitProgram(), ["hash-object", "-w", "--stdin"], { cwd: app.repo, input: "theirs\n", encoding: "utf8" }).trim();
  const index = { ...process.env, GIT_INDEX_FILE: join(app.root, "other-index") };
  const plumb = (...args) => execFileSync(gitProgram(), args, { cwd: app.repo, env: index, encoding: "utf8" }).trim();
  plumb("read-tree", "main");
  plumb("update-index", "--add", "--cacheinfo", `100644,${blob},theirs.txt`);
  git(app.repo, "update-ref", "refs/heads/main", git(app.repo, "commit-tree", plumb("write-tree"), "-p", "main", "-m", "theirs"));
}

test("without pull requests a smooth ticket runs all tests once on the machine, also when the owner merges it", async () => {
  const app = setup([GOOD, PASS], LOCAL);
  assert.equal(await runOnce(app.config, app.state), "merged");
  assert.deepEqual(app.ran(), ["full"]);
  assert.equal(git(app.repo, "show", "main:feature.txt"), "x");
  const waiting = setup([GOOD, PASS], { ...LOCAL, autoMerge: false });
  assert.equal(await runOnce(waiting.config, waiting.state), "review");
  request(waiting.state.dir, ID, "merge");
  await runOnce(waiting.config, waiting.state);
  assert.equal(waiting.state.tickets[ID].status, "merged");
  assert.deepEqual(waiting.ran(), ["full"]);
});

test("without pull requests, code that joins after the round is tested once, and only once", async () => {
  for (const [parallel, runs] of [[1, 2], [2, 2]]) {
    const app = setup([GOOD, HELD, PASS], { ...LOCAL, parallel, poolPollMs: 50 });
    const run = runOnce(app.config, app.state);
    await waitFor(() => app.prompts().length === 2, "the judge at work");
    otherWorkReachesMain(app);
    writeFileSync(join(app.root, "release"), "");
    await run;
    assert.equal(app.state.tickets[ID].status, "merged", `parallel ${parallel}`);
    assert.equal(app.ran().length, runs, `parallel ${parallel}`);
  }
});

test("a ticket merged by hand without a passing verdict is still tested before it reaches main", async () => {
  const app = setup([GOOD, { result: "it does not hold\n\nVERDICT: FAIL" }], { ...LOCAL, maxAttempts: 1 });
  assert.equal(await runOnce(app.config, app.state), "blocked");
  request(app.state.dir, ID, "merge");
  await runOnce(app.config, app.state);
  assert.equal(app.state.tickets[ID].status, "merged");
  assert.deepEqual(app.ran(), ["full", "full"]);
});

const OTHER_SERVICE = () => [{ name: "other-service", status: "COMPLETED", conclusion: "SUCCESS", detailsUrl: "https://ci.example.test/build/9", completedAt: new Date().toISOString() }];

test("a green check of another service is no round of tests: nothing merges, and with no run at GitHub it counts as never started", async () => {
  const app = await merging();
  app.checks(OTHER_SERVICE());
  await looks(app, 2);
  assert.deepEqual(merges(app), []);
  assert.equal(app.state.tickets[ID].status, "merging");
  app.config.prStuckMs = 0;
  await looks(app, 3);
  assert.deepEqual(merges(app), []);
  assert.equal(app.state.tickets[ID].status, "blocked");
  assert.match(app.state.tickets[ID].reason, /never started twice/);
  const both = await merging();
  both.checks([...GREEN(), ...OTHER_SERVICE()]);
  await looks(both, 1);
  assert.equal(merges(both).length, 1);
});

test("a second round whose check is still running is waited for, whatever date gh gives an unfinished check", async () => {
  const app = await merging();
  app.checks([check("CANCELLED")]);
  app.checks([check("", { status: "IN_PROGRESS", completedAt: "0001-01-01T00:00:00Z" })], {}, "checks-next.json");
  await looks(app, 1);
  app.config.prStuckMs = 0;
  await looks(app, 2);
  assert.equal(app.state.tickets[ID].status, "merging");
});

const LIMITED = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };
const restarts = (app) => app.asked().filter((call) => /^(pr (close|reopen)|run rerun)/.test(call));
const later = () => new Promise((resolve) => setTimeout(resolve, 1100));

function pushed(app, branch, file) {
  const other = join(tempDir("other-"), "clone");
  git(app.root, "clone", "-q", "-b", branch, app.origin, other);
  git(other, "config", "user.name", "test");
  git(other, "config", "user.email", "test@localhost");
  writeFileSync(join(other, file), "theirs\n");
  git(other, "add", "-A");
  git(other, "commit", "-q", "-m", "theirs");
  git(other, "push", "-q", "origin", branch);
}

function recordsMoved(t, app, name = "state") {
  git(app.repo, "config", "achentic.recordsMoved", "true");
  const folder = join(app.root, "notes");
  mkdirSync(join(folder, name), { recursive: true });
  writeFileSync(join(folder, name, "decisions.md"), "# Decisions\n");
  process.env.ACHENTIC_NOTES = folder;
  t.after(() => delete process.env.ACHENTIC_NOTES);
}

test("a clash with main while the judge is slow is not taken for tests that never started, and goes back to the builder", async () => {
  const app = setup([GOOD, HELD], { prStuckMs: 0 });
  app.checks([]);
  writeFileSync(join(app.gh, "dirty"), "");
  const run = runOnce(app.config, app.state);
  await waitFor(() => app.asked().filter((call) => call.startsWith("pr view")).length > 4, "several looks at a clashing draft");
  pushed(app, "main", "feature.txt");
  writeFileSync(join(app.root, "release"), "");
  await run;
  assert.equal(app.state.tickets[ID].status, "resume", app.state.tickets[ID].reason);
  assert.match(app.state.tickets[ID].finding, /conflicts in feature\.txt/);
  assert.deepEqual(restarts(app), []);
});

test("a clash that appears after the judge's pass goes back to the builder", async () => {
  const app = await merging();
  pushed(app, "main", "feature.txt");
  writeFileSync(join(app.gh, "dirty"), "");
  await looks(app, 1);
  assert.equal(app.state.tickets[ID].status, "resume");
  assert.match(app.state.tickets[ID].finding, /conflicts in feature\.txt/);
  assert.deepEqual(merges(app), []);
});

test("a passed ticket that waits for the owner and clashes with main is left waiting, not restarted or blocked", async () => {
  const app = setup([GOOD, PASS], { autoMerge: false });
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "review");
  app.checks([]);
  writeFileSync(join(app.gh, "dirty"), "");
  app.config.prStuckMs = 0;
  await looks(app, 3);
  assert.equal(app.state.tickets[ID].status, "review");
  assert.deepEqual(restarts(app), []);
});

test("a judge that pauses at the limit starts no second round when the records are outside the branch", async (t) => {
  const app = setup([GOOD, LIMITED, PASS], { pauseMs: 3_600_000 });
  recordsMoved(t, app);
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "paused");
  const sent = git(app.origin, "rev-parse", BRANCH);
  await later();
  app.state.setTicket(ID, { ...app.state.tickets[ID], notBefore: undefined });
  assert.equal(await runOnce(app.config, app.state), "merging");
  assert.equal(git(app.origin, "rev-parse", BRANCH), sent);
  app.checks(GREEN());
  await looks(app, 1);
  assert.equal(app.log().match(/round at GitHub/g).length, 1, app.log());
});

test("a run stopped while the judge works goes on with the round it had: the tests are not started again", async (t) => {
  const app = setup([GOOD, HELD, PASS]);
  recordsMoved(t, app, "app");
  app.checks(WAITING());
  const clean = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("ACHENTIC_") || key === "ACHENTIC_NOTES"));
  const env = { ...clean, ACHENTIC_HOME: join(app.root, "cli"), ACHENTIC_BASE: "main", ACHENTIC_CLAUDE_BIN: app.config.claudeBin, ACHENTIC_GH_BIN: app.config.ghBin, ACHENTIC_MERGE: "pr", ACHENTIC_ROUND: "github", ACHENTIC_AUTO_MERGE: "1", ACHENTIC_MIN_FREE_GB: "0.001", ACHENTIC_TIDY_DOCKER: "off", CLAUDE_CODE_TMPDIR: tempDir("tries-") };
  const start = () => {
    const child = spawn(process.execPath, [join(here, "../orchestrator.mjs"), "run", "--repo", app.repo], { env, stdio: "ignore" });
    t.after(() => child.exitCode === null && child.kill("SIGKILL"));
    return { child, ended: new Promise((resolve) => child.once("exit", resolve)) };
  };
  const first = start();
  await waitFor(() => app.prompts().length === 2, "the judge at work");
  first.child.kill("SIGTERM");
  await first.ended;
  const sent = git(app.origin, "rev-parse", BRANCH);
  await later();
  await start().ended;
  assert.equal(app.prompts().length, 3);
  assert.equal(git(app.origin, "rev-parse", BRANCH), sent);
  assert.doesNotMatch(readFileSync(join(app.root, "cli/app/orchestrator.log"), "utf8"), /replaced by a newer push/);
});

test("a draft that was closed and replaced while the judge was paused is not restarted a second time", async () => {
  const app = setup([GOOD, { ...LIMITED, until: { file: "release" } }, PASS], { prStuckMs: 0, pauseMs: 3_600_000 });
  app.checks([]);
  app.fail({ "pr reopen": BAD_GATEWAY });
  const run = runOnce(app.config, app.state);
  await waitFor(() => app.asked().some((call) => call.startsWith("pr reopen")), "a reopen that failed");
  writeFileSync(join(app.root, "release"), "");
  assert.equal(await run, "paused");
  app.fail({});
  app.config.prStuckMs = 600_000;
  app.checks(WAITING());
  app.state.setTicket(ID, { ...app.state.tickets[ID], notBefore: undefined });
  assert.equal(await runOnce(app.config, app.state), "merging");
  await looks(app, 2);
  assert.deepEqual(restarts(app).filter((call) => call.endsWith(" 2")), []);
});

test("a commit somebody else pushed onto a passed branch blocks the ticket and merges nothing", async () => {
  const app = await merging();
  pushed(app, BRANCH, "stranger.txt");
  app.checks(GREEN());
  await looks(app, 2);
  assert.deepEqual(merges(app), []);
  assert.equal(app.state.tickets[ID].status, "blocked");
  assert.match(app.state.tickets[ID].reason, /did not make/);
});

test("a GitHub that stops answering just as the judge passes the code leaves the ticket waiting", async () => {
  const app = setup([GOOD, HELD]);
  app.checks(WAITING());
  const run = runOnce(app.config, app.state);
  await waitFor(() => app.prompts().length === 2, "the judge at work");
  writeFileSync(join(app.gh, "down"), "");
  writeFileSync(join(app.root, "release"), "");
  assert.equal(await run, "merging");
  rmSync(join(app.gh, "down"));
  app.checks(GREEN());
  await looks(app, 1);
  assert.equal(merges(app).length, 1);
});

test("tests that never start block the ticket with that reason, while the judge works and while the owner's yes is awaited", async () => {
  const working = setup([GOOD, HELD], { prStuckMs: 0 });
  working.checks([]);
  assert.equal(await runOnce(working.config, working.state), "blocked");
  assert.match(working.state.tickets[ID].reason, /never started twice/);
  assert.ok(!existsSync(join(working.root, "release")));
  const waiting = setup([GOOD, PASS], { autoMerge: false });
  waiting.checks(WAITING());
  assert.equal(await runOnce(waiting.config, waiting.state), "review");
  waiting.checks([]);
  waiting.config.prStuckMs = 0;
  await looks(waiting, 3);
  assert.equal(waiting.state.tickets[ID].status, "blocked");
  assert.match(waiting.state.tickets[ID].reason, /never started twice/);
});

test("a commit somebody else pushed while the judge was paused is not overwritten: the ticket is blocked", async () => {
  const app = setup([GOOD, LIMITED, PASS], { pauseMs: 3_600_000 });
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "paused");
  pushed(app, BRANCH, "stranger.txt");
  const theirs = git(app.origin, "rev-parse", BRANCH);
  app.state.setTicket(ID, { ...app.state.tickets[ID], notBefore: undefined });
  assert.equal(await runOnce(app.config, app.state), "blocked");
  assert.match(app.state.tickets[ID].reason, /GitHub refused the branch[\s\S]*rejected/);
  assert.equal(git(app.origin, "rev-parse", BRANCH), theirs);
  assert.deepEqual(merges(app), []);
});

test("a ticket cancelled while the judge works beside GitHub has its draft closed and its branch deleted", async () => {
  const app = setup([GOOD, HELD]);
  app.checks(WAITING());
  const run = runOnce(app.config, app.state);
  await waitFor(() => app.prompts().length === 2, "the judge at work");
  request(app.state.dir, ID, "reject");
  assert.equal(await run, "cancelled");
  assert.equal(app.state.tickets[ID].status, "rejected");
  assert.equal(app.pr().state, "CLOSED");
  assert.equal(git(app.origin, "branch", "--list", BRANCH), "");
});

function everyPushLogged(app) {
  const logged = app.rounds().map((round) => round.sha);
  assert.ok(app.pushes().length > 0);
  for (const sha of app.pushes()) assert.ok(logged.includes(sha.slice(0, 7)), `no line for ${sha.slice(0, 7)}\n${app.log()}`);
}

async function finish(app) {
  for (let turn = 0; turn < 10 && !["merged", "blocked"].includes(app.state.tickets[ID].status); turn += 1) {
    if (app.state.tickets[ID].status === "resume") await runOnce(app.config, app.state);
    else await syncMerging(app.config, app.state);
  }
  assert.equal(app.state.tickets[ID].status, "merged", app.state.tickets[ID].reason);
}

test("a join with main while the judge works is logged as the join, with the records on the branch or outside it", async (t) => {
  for (const [moved, causes] of [[false, ["the builder's change", "the join with main", "the records"]], [true, ["the builder's change", "the join with main"]]]) {
    const app = setup([GOOD, HELD, PASS, PASS]);
    if (moved) recordsMoved(t, app);
    app.checks(WAITING());
    const run = runOnce(app.config, app.state);
    await waitFor(() => app.prompts().length === 2, "the judge at work");
    pushed(app, "main", "theirs.txt");
    writeFileSync(join(app.root, "release"), "");
    await run;
    app.checks(GREEN());
    await finish(app);
    const why = app.rounds().map((round) => round.why);
    assert.deepEqual([...new Set(why)], causes, app.log());
    assert.equal(why.filter((one) => one === "the join with main").length, 1, app.log());
    everyPushLogged(app);
  }
});

test("a round the owner cuts off, by sending the ticket back or starting it over, is logged as left running", async () => {
  for (const [action, why, next] of [["retry", "the ticket went back to work", FIX], ["restart", "the ticket starts over", GOOD]]) {
    const app = setup([GOOD, PASS, next, PASS], { autoMerge: false });
    app.checks(WAITING());
    assert.equal(await runOnce(app.config, app.state), "review");
    const first = app.pushes().at(-1).slice(0, 7);
    request(app.state.dir, ID, action);
    await runOnce(app.config, app.state);
    const line = app.rounds().find((round) => round.sha === first);
    assert.equal(line?.end, `was left running, ${why},`, `${action}\n${app.log()}`);
    assert.equal(app.state.tickets[ID].status, "review");
    app.checks(GREEN());
    await syncMerging(app.config, app.state);
    everyPushLogged(app);
    if (action === "restart") assert.deepEqual(app.rounds().map((round) => round.why), ["the builder's change", "the builder's change"]);
  }
});

test("every commit sent to GitHub has its line, also when main moves again before the next look", async () => {
  const app = setup([GOOD, PASS, PASS, PASS, PASS]);
  app.checks(WAITING());
  assert.equal(await runOnce(app.config, app.state), "merging");
  for (const name of ["first.txt", "second.txt"]) {
    pushed(app, "main", name);
    await syncMerging(app.config, app.state);
    if (app.state.tickets[ID].status === "resume") await runOnce(app.config, app.state);
  }
  app.checks(GREEN());
  await finish(app);
  everyPushLogged(app);
  assert.equal(app.rounds().filter((round) => round.why === "the join with main").length, 2, app.log());
});

test("side by side, a join with what another ticket brought is logged as the join, and every push has its line", async () => {
  const app = setup([GOOD, HELD, PASS, PASS], { parallel: 2, poolPollMs: 50 });
  app.checks(WAITING());
  const run = runOnce(app.config, app.state);
  await waitFor(() => app.prompts().length === 2, "the judge at work");
  otherWorkReachesMain(app);
  writeFileSync(join(app.root, "release"), "");
  await run;
  app.checks(GREEN());
  await finish(app);
  const why = app.rounds().map((round) => round.why);
  assert.deepEqual(why.slice(0, 2), ["the builder's change", "the join with main"], app.log());
  assert.equal(why.filter((one) => one === "the join with main").length, 1, app.log());
  everyPushLogged(app);
});
