import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createMissionControl } from "../../mission-control/server.mjs";
import { applyDecisions, request, resume } from "../lib/decisions.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { MISSING, note, readTicketLog, readingLines, readingWarning, wordsIn } from "../lib/ticketlog.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: "looked fine\n\nVERDICT: PASS" };
const FAIL = { result: "crashes on empty input\n\nVERDICT: FAIL" };
const GOOD = { write: { "feature.txt": "a\nb\nc\n" }, remove: ["old.js"], commit: true, usage: { input_tokens: 5, output_tokens: 7 }, modelUsage: { "claude-sonnet-5-6": { costUSD: 1 } } };
const AGAIN = { write: { "more.txt": "d\n" }, commit: true };

function setup(plan, extra = {}, gate = "test ! -e bad") {
  const root = tempDir("ticketlog-");
  const repo = join(root, "app");
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), `${gate}\n`);
  writeFileSync(join(repo, "package.json"), "{}\n");
  writeFileSync(join(repo, "old.js"), "1\n2\n");
  writeFileSync(join(repo, "big.js"), "x\n".repeat(20));
  writeFileSync(join(repo, "tickets/ready/001-thing.md"), "# Thing\n");
  git("init", "-q", "-b", "main");
  git("config", "user.name", "test");
  git("config", "user.email", "test@localhost");
  git("add", "-A");
  git("commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const home = join(root, "home", "app");
  const config = {
    repo, home, base: "main", gates: "sh scripts/gates.sh", claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet", verifierModel: "opus", dailyCap: 5, buildMaxUsd: 6, verdictMaxUsd: 4, maxAttempts: 3,
    buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, gatesTimeoutMs: 20_000, ...extra,
  };
  const state = openState(home);
  const lines = () => readTicketLog(home, "001-thing");
  return { root, repo, home, config, state, planFile, lines };
}

const brief = (line) => (line.type === "agent" ? line.agent : line.type === "switch" ? `${line.from}>${line.to}` : `${line.type} ${line.who ?? line.by ?? ""}`.trim());

test("every start, switch, no and merge is a line, with what code knows and what the agent said", async () => {
  const { config, state, lines } = setup([GOOD, FAIL, AGAIN, PASS], { autoMerge: true });
  assert.equal(await runOnce(config, state), "merged");
  const log = lines();
  assert.deepEqual(log.map(brief), ["builder", "builder>reviewer", "reviewer", "no verifier", "reviewer>builder", "builder", "builder>reviewer", "reviewer", "merge the orchestrator (verdict PASS, auto-merge on)"]);
  const [first] = log;
  assert.deepEqual([first.model, first.effort, first.tokens, first.done, first.what, first.why, first.proof, first.result], ["Sonnet 5.6", "medium", 12, true, "what of the fake", "why of the fake", "proof of the fake", "result of the fake"]);
  assert.match(log[3].reason, /crashes on empty input/);
  assert.doesNotMatch(log[3].reason, /LOG-/);
  assert.deepEqual([log.at(-1).added, log.at(-1).removed], [4, 2]);
});

test("an answer without the lines is asked for once more, and what is then absent is said to be missing", async () => {
  const { config, state, planFile, lines } = setup([{ ...GOOD, silent: true }, PASS]);
  writeFileSync(`${planFile}.again-answer`, "LOG-WHAT: built it\nLOG-WHY: asked for");
  assert.equal(await runOnce(config, state), "review");
  assert.equal(readFileSync(`${planFile}.again`, "utf8").trim().split("\n").length, 1);
  const [builder] = lines();
  assert.deepEqual([builder.what, builder.why, builder.proof, builder.result, builder.costUsd], ["built it", "asked for", MISSING, MISSING, 0.5]);
});

test("lines written as a list are read and taken out of the reply", () => {
  assert.deepEqual(wordsIn("fine\n- LOG-WHAT: a\n> LOG-WHY: b\nVERDICT: PASS"), { words: { what: "a", why: "b" }, text: "fine\nVERDICT: PASS" });
});

test("a new session is named by its line, so its record is found after a time-out", async () => {
  const { config, state, planFile, lines } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  const first = JSON.parse(readFileSync(`${planFile}.calls`, "utf8").split("\n")[0]);
  assert.equal(first[first.indexOf("--session-id") + 1], lines()[0].run);
});

test("the share an agent read is on its line", async () => {
  const claudeHome = tempDir("claude-");
  const before = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = claudeHome;
  try {
    const { config, state, repo, lines } = setup([GOOD, PASS]);
    const row = (content) => JSON.stringify({ timestamp: new Date(Date.now() + 60_000).toISOString(), cwd: repo, message: { content } });
    mkdirSync(join(claudeHome, "projects/p"), { recursive: true });
    appendFileSync(join(claudeHome, "projects/p/session-1.jsonl"), `${row([{ type: "tool_use", id: "1", name: "Bash", input: { command: "cat old.js" } }])}\n${row([{ type: "tool_result", tool_use_id: "1", content: "1\n2" }])}\n`);
    assert.equal(await runOnce(config, state), "review");
    assert.deepEqual(lines()[0].read, { share: 8.3, code: 2, of: 24, notes: 0 });
  } finally {
    if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = before;
  }
});

test("a pause adds a line, and the log stays whole over a retry and a new run", async () => {
  const limit = { error: true, result: "You've hit your session limit · resets 3pm" };
  const { config, state, home, lines } = setup([limit, GOOD, PASS]);
  assert.equal(await runOnce(config, state), "paused");
  assert.deepEqual(lines().map(brief), ["builder", "pause"]);
  assert.match(lines()[0].what, /^no answer: You've hit/);
  resume(config, openState(home), "001-thing", "try again");
  const later = openState(home);
  later.tickets["001-thing"].notBefore = undefined;
  assert.equal(await runOnce(config, later), "review");
  const brought = lines().map(brief);
  assert.deepEqual(brought.slice(0, 2), ["builder", "pause"]);
  assert.ok(brought.length > 3);
});

test("the owner's send back is a no with its reason", async () => {
  const { config, state, lines } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  request(state.dir, "001-thing", "retry", "the button is wrong");
  await applyDecisions(config, state);
  assert.deepEqual([lines().at(-1).who, lines().at(-1).reason], ["you", "the button is wrong"]);
});

test("a send back from the command line is a no with its note, with and without keeping the work", async () => {
  const { config, state, repo, home, lines } = setup([GOOD, PASS]);
  assert.equal(await runOnce(config, state), "review");
  const retry = (...args) => execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "retry", "001-thing", ...args, "--repo", repo], { env: { ...process.env, ACHENTIC_HOME: dirname(home), ACHENTIC_TIDY_DOCKER: "off" } });
  retry("--keep", "--note", "do it again");
  assert.deepEqual([lines().at(-1).who, lines().at(-1).reason], ["you", "do it again"]);
  retry();
  assert.deepEqual([lines().at(-1).who, lines().at(-1).reason], ["you", "Start over"]);
});

const verdict = () => [
  "# Verdict: FAIL",
  "",
  "The change fails on done-check 3.",
  ...Array.from({ length: 30 }, (_, n) => `- finding detail ${n + 1}, written out at some length so the answer is long`),
  "CHECK done-check 1: PASS - every start had its line.",
  "CHECK done-check 3: FAIL - a ticket sent back for a conflict gets no line.",
  ...Array.from({ length: 12 }, (_, n) => `CHECK done-check ${n + 4}: PASS - a run proved it, as the rerun tests show in detail.`),
  "CHECK notes: FAIL - the report calls it proven.",
  "CHECK docs: N/A - the repository has no documentation standard.",
  "",
  "VERDICT: FAIL",
].join("\n");

const suite = (failing) => [
  'import { test } from "node:test";',
  'import assert from "node:assert/strict";',
  ...Array.from({ length: 40 }, (_, n) => `test("passes ${n}", () => {});`),
  ...failing.map((name) => `test("${name}", () => assert.deepEqual({ found: 1 }, { found: 2 }));`),
].join("\n");

test("a judge's no says which checks failed, out of a full-length verdict", async () => {
  const { config, state, lines } = setup([GOOD, { result: verdict() }, AGAIN, PASS]);
  assert.equal(await runOnce(config, state), "review");
  const no = lines().find((line) => line.type === "no");
  assert.match(no.reason, /^A non-author verifier failed the change:/);
  assert.match(no.reason, /CHECK done-check 3: FAIL - a ticket sent back for a conflict gets no line\./);
  assert.match(no.reason, /CHECK notes: FAIL - the report calls it proven\./);
  assert.doesNotMatch(no.reason, /PASS/);
});

test("a gate's no names the gate and the tests that failed in real test output", async () => {
  const broken = { ...GOOD, write: { ...GOOD.write, "broken.test.mjs": suite(["the total adds up", "the page opens"]) } };
  const mended = { ...AGAIN, remove: ["broken.test.mjs"] };
  const { config, state, lines } = setup([broken, mended, PASS], {}, "test ! -e broken.test.mjs || env -u NODE_TEST_CONTEXT node --test --test-reporter=spec broken.test.mjs");
  assert.equal(await runOnce(config, state), "review");
  const no = lines().find((line) => line.type === "no");
  assert.match(no.reason, /^Gates \(.*\) exited 1:\n/);
  assert.equal(no.reason.split("\n").filter((line) => line === "✖ the total adds up").length, 1);
  assert.match(no.reason, /^✖ the page opens$/m);
});

test("the failed test is named although the shortened finding left it out", async () => {
  const noise = Array.from({ length: 200 }, (_, n) => `error: could not apply ${n}`).join("\n");
  const output = `${noise}\n✖ the one that really failed (3.1ms)\n${Array.from({ length: 30 }, () => "done").join("\n")}\n`;
  const { config, state, lines } = setup([{ ...GOOD, write: { ...GOOD.write, bad: output } }, { ...AGAIN, remove: ["bad"] }, PASS], {}, "test ! -e bad || { cat bad; exit 1; }");
  assert.equal(await runOnce(config, state), "review");
  assert.match(lines().find((line) => line.type === "no").reason, /✖ the one that really failed/);
});

test("an agent that cannot be started does not stay at work", async () => {
  const { config, state, lines, root } = setup([GOOD]);
  const locked = join(root, "locked");
  mkdirSync(locked, { mode: 0o500 });
  await assert.rejects(runOnce({ ...config, tryRoot: locked }, state), /EACCES/);
  const [first] = lines();
  assert.deepEqual([first.agent, first.done, first.ok], ["builder", true, false]);
  assert.match(first.what, /^no answer: .*EACCES/);
});

const seen = (home, id, share, merge, at) => {
  note(home, id, { type: "end", run: "r", read: { share: share / 2 } });
  note(home, id, { type: "end", run: "s", read: { share }, at });
  if (merge) note(home, id, { type: "merge", at, ...merge });
};

test("a project's share is the mean of each ticket's highest over the last ten, and warns above the setting", () => {
  const home = tempDir("share-");
  assert.deepEqual(readingLines(home, 30), ["reading: not measured yet"]);
  seen(home, "A-1", 90, undefined, "2027-01-01T00:00:00Z");
  for (let n = 2; n <= 11; n += 1) seen(home, `A-${n}`, 40, { touched: 1, files: 10 }, `2027-01-02T00:00:${10 + n}Z`);
  seen(home, "A-12", 100, { touched: 9, files: 10 }, "2027-01-03T00:00:00Z");
  seen(home, "A-13", 100, { firstNotes: true }, "2027-01-03T00:00:01Z");
  assert.deepEqual(readingLines(home, 30), [
    "reading: agents read 40% of the code over the last 10 tickets (limit 30%)",
    "warning: agents read 40% of the code over the last 10 tickets, above 30%",
    "left out of the reading share: A-13, it writes the first notes of the project",
    "left out of the reading share: A-12, it changes the whole code (9 of 10 files)",
  ]);
  assert.equal(readingWarning(home, 50), undefined);
  const { repo, home: app } = setup([]);
  seen(app, "A-1", 45, undefined, "2027-01-01T00:00:00Z");
  const env = { ...process.env, ACHENTIC_HOME: dirname(app), ACHENTIC_TIDY_DOCKER: "off", ACHENTIC_READ_LIMIT: "40" };
  const said = execFileSync(process.execPath, [join(here, "../orchestrator.mjs"), "status", "--repo", repo], { env, encoding: "utf8" });
  assert.match(said, /^warning: agents read 45% of the code over the last 1 tickets, above 40%$/m);
});

test("mission control gives a ticket's log while it is worked on, and what is known for an older ticket", async () => {
  const { root, repo, home } = setup([]);
  writeFileSync(join(home, "repo"), repo);
  writeFileSync(join(home, "orchestrator.log"), "");
  writeFileSync(join(home, "state.json"), JSON.stringify({ tickets: {}, days: {} }));
  writeFileSync(join(home, "runs.jsonl"), `${JSON.stringify({ at: "2026-12-01T00:00:00Z", ticket: "001-thing", role: "verifier", model: "opus", models: ["claude-opus-5-6"], costUsd: 2, ok: true })}\n`);
  const server = createMissionControl({ home: join(root, "home"), claudeHome: tempDir("mc-claude-"), token: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const ask = async (id) => {
    const reply = await fetch(`http://127.0.0.1:${server.address().port}/api/apps/app/tickets/${id}/story`);
    return { status: reply.status, body: await reply.json() };
  };
  try {
    const old = await ask("001-thing");
    assert.deepEqual([old.status, old.body[0].agent, old.body[0].model, old.body[0].what], [200, "reviewer", "Opus 5.6", "not recorded, this ticket ran before the log"]);
    note(home, "001-thing", { type: "start", run: "1", agent: "builder", model: "sonnet", effort: "low" });
    const live = await ask("001-thing");
    assert.deepEqual(live.body.map((line) => [line.agent, line.effort, line.done]), [["reviewer", undefined, true], ["builder", "low", false]]);
    note(home, "001-thing", { type: "pause", reason: "The run was stopped" });
    assert.equal((await ask("001-thing")).body[1].what, "stopped before it ended");
    assert.equal((await ask("999-none")).status, 404);
  } finally {
    server.close();
  }
});
