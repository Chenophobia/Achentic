import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checklistOf } from "../lib/judge.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { syncMerging } from "../lib/ship.mjs";
import { openState } from "../lib/state.mjs";
import { ticket as shown } from "../../mission-control/lib/data.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";
import { DECIDES } from "./decided.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ID = "001-thing";
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const PASSED = { result: passing("looked fine") };
const NO = { result: passing("tried it").replace(/POINT 3:.*/, "POINT 3: FAIL - two quick taps gave two files").replace("VERDICT: PASS", "VERDICT: FAIL") };
const LIST = "# Thing\n\n## Checklist\n1. feature.txt exists\n2. feature.txt holds x\n";
const ANSWERED = passing("LINE 1: PASS - ls showed it\nLINE 2: PASS - cat printed x");
const MADE = "1. feature.txt\n2. x in feature.txt\n\n## Beyond the checklist\nNothing";

const built = (report = MADE, write = {}) => ({
  write: { "feature.txt": "x", [`docs/work/${ID}/2-design/design.md`]: "# design\n", [`docs/work/${ID}/3-build/report.md`]: `## Checklist\n${report}\n`, ...write },
  commit: true,
  noNotes: true,
});

const promptOf = (args) => args[args.indexOf("-p") + 1];

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function write(root, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

function identify(repo) {
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
}

function setup(plan, { ticket = "# Thing\n", tickets = { [ID]: ticket }, files = {}, ...extra } = {}) {
  const root = tempDir("judge-");
  const repo = join(root, "app");
  write(repo, {
    "scripts/gates.sh": "test ! -e bad\n",
    "package.json": '{"scripts":{"gates":"sh scripts/gates.sh"}}\n',
    ...Object.fromEntries(Object.entries(tickets).map(([id, text]) => [`tickets/ready/${id}.md`, text])),
    ...files,
  });
  git(repo, "init", "-q", "-b", "main");
  identify(repo);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const config = {
    repo,
    home: join(root, "state"),
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    dailyCap: 5,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 3,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra,
  };
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  return { root, repo, config, state: openState(config.home), calls };
}

const saved = (state) => JSON.parse(readFileSync(join(state.dir, "checklists", `${ID}.json`), "utf8"));

test("line 1: the judge starts with its own instructions, the try-out skill and blast-radius, and interrogate only on a hard or security ticket", async () => {
  for (const [mark, hard] of [["", false], ["Security: yes", true], ["Hardness: hard", true]]) {
    const { config, state, calls } = setup([DECIDES, GOOD, PASSED], { ticket: `# Thing\n\n${mark}\n`, files: { ".claude/skills/verify-app/SKILL.md": "# Try it\n" } });
    assert.equal(await runOnce(config, state), "review");
    const prompt = calls().map(promptOf).find((text) => text.startsWith("# Judge\n")) ?? "";
    assert.ok(prompt, mark);
    assert.doesNotMatch(prompt, /poteto-mode/);
    assert.match(prompt, /^Read .*blast-radius.* and follow it\.$/m);
    assert.match(prompt, /read \.claude\/skills\/verify-app\/SKILL\.md\./);
    assert.equal(/read .*interrogate.* and follow it\./.test(prompt), hard, mark);
  }
});

test("line 2: a checklist line with no answer in the build report goes back to the builder", async () => {
  const { config, state, calls } = setup([built("1. feature.txt"), built(), { result: ANSWERED }], { ticket: LIST });
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[1]), /there is no answer for line 2; there is no "## Beyond the checklist" section/);
  assert.match(promptOf(calls()[0]), /a done-check written as one paragraph is line 1/);
  assert.equal(calls().length, 3);
  assert.equal(state.tickets[ID].attempts, 2);
});

test("line 2: the done-check of an addition to the ticket is on the checklist too", async () => {
  const ticket = "# Thing\n\n## Done-check\n1. feature.txt exists\n\n## Added 2027-01-01: more\n\n### Done-check\n1. feature.txt holds x\n\n### Proof wanted\n- none\n";
  const { config, state, calls } = setup([built("1. feature.txt"), built(), { result: ANSWERED }], { ticket });
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[1]), /there is no answer for line 2[\s\S]*2\. feature\.txt holds x$/m);
  assert.deepEqual(saved(state).lines.map((line) => line.asked), ["feature.txt exists", "feature.txt holds x"]);
});

test("line 3: an answer in bold, with the attacks listed below their heading, is read the first time", async () => {
  const answer = ANSWERED.replace("VERDICT: PASS", "**VERDICT: PASS**").replace("ATTACKS: none fits this change", "ATTACKS:\n- none fits this change");
  const { repo, config, state, calls } = setup([built(), { result: answer }], { ticket: LIST });
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 2);
  assert.equal(saved(state).attacks, "none fits this change");
  assert.match(git(repo, "show", `agent/${ID}~1:docs/work/${ID}/4-test/verdict.md`), /^VERDICT: PASS$/m);
});

for (const [name, answer, said] of [
  ["line 3: a FAIL on a line beyond the listed ones stops the merge", ANSWERED.replace("POINT 1:", "LINE 3: FAIL - an extra button crashes\nPOINT 1:"), /in plain words:\n- .*an extra button crashes[\s\S]*LINE 3: FAIL/],
  ["line 3: one FAIL line beside VERDICT: PASS stops the merge", ANSWERED.replace("LINE 2: PASS - cat printed x", "LINE 2: FAIL - it is empty"), /LINE 2: FAIL - it is empty/],
  ["line 3: a missing checklist line stops the merge", ANSWERED.replace(/LINE 2:.*\n/, ""), /missing LINE 2/],
  ["line 3: a missing point stops the merge", ANSWERED.replace(/POINT 4:.*\n/, ""), /missing POINT 4/],
  ["line 16: a PASS that does not say which attacks were tried does not merge", ANSWERED.replace(/ATTACKS:.*\n/, ""), /missing ATTACKS/],
  ["line 16: an empty ATTACKS line does not take the next row as its text", ANSWERED.replace(/ATTACKS:.*\n/, "").replace("LINE 1:", "ATTACKS:\nLINE 1:"), /missing ATTACKS/],
]) {
  test(name, async () => {
    const { config, state } = setup([built(), { result: answer }, { result: answer }], { ticket: LIST, maxAttempts: 1 });
    assert.equal(await runOnce(config, state), "blocked");
    assert.match(state.tickets[ID].reason, said);
  });
}

test("line 3: a ticket with Windows line endings has the same checklist, and every line is asked and answered", async () => {
  const filed = "# Thing\r\n\r\n## Done-check\r\n1. feature.txt exists\r\n2. feature.txt holds x\r\n";
  for (const text of [filed, filed.replace("exists\r\n", "exists\n"), filed.replaceAll("\r\n", "\r")]) assert.deepEqual(checklistOf(text), ["feature.txt exists", "feature.txt holds x"]);
  const { config, state, calls } = setup([built("1. feature.txt\n\n## Beyond the checklist\nNothing"), built(), { result: ANSWERED }], { ticket: filed });
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[1]), /there is no answer for line 2/);
  assert.match(promptOf(calls()[2]), /^1\. feature\.txt exists$/m);
  assert.equal(saved(state).lines.length, 2);
});

test("line 4: a builder that changes the words of a checklist line is sent back, and the judge cannot edit", async () => {
  const easier = built(MADE, { [`tickets/ready/${ID}.md`]: LIST.replace("holds x", "holds something") });
  const restored = built(MADE, { [`tickets/ready/${ID}.md`]: LIST });
  const { config, state, calls } = setup([easier, restored, { result: ANSWERED }], { ticket: LIST });
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[1]), /words of the checklist in tickets\/ready\/001-thing\.md changed/);
  assert.equal(saved(state).lines[1].asked, "feature.txt holds x");
  const judge = calls()[2];
  const tools = judge.slice(judge.indexOf("--tools") + 1, judge.indexOf("--allowedTools"));
  assert.ok(tools.includes("Read") && !tools.includes("Edit") && !tools.includes("Write"), tools.join(" "));
});

test("line 4: words a list wraps, quotes or puts beside its lines reach the judge, and easing any of them sends the ticket back", async () => {
  const filed = [
    "# Thing", "", "## Done-check", "Each line at phone width (390).", "", "1. feature.txt exists", "with all 212 cards",
    "2. cat feature.txt prints", "", "```", "- 212 cards", "```", "",
  ].join("\n");
  const made = "1. feature.txt\n2. x in feature.txt\n\n## Beyond the checklist\nNothing";
  for (const [words, eased] of [["all 212 cards", "some cards"], ["- 212 cards", "- 1 card"], ["width (390)", "width (1280)"]]) {
    const changed = built(made, { [`tickets/ready/${ID}.md`]: filed.replace(words, eased) });
    const restored = built(made, { [`tickets/ready/${ID}.md`]: filed });
    const { config, state, calls } = setup([changed, restored, { result: ANSWERED }], { ticket: filed });
    assert.equal(await runOnce(config, state), "review", words);
    assert.match(promptOf(calls()[1]), /words of the checklist in tickets\/ready\/001-thing\.md changed/, words);
    const judged = promptOf(calls()[2]);
    assert.ok(judged.includes(words), words);
    assert.match(judged, /^1\. feature\.txt exists with all 212 cards$/m);
    assert.match(judged, /^2\. cat feature\.txt prints .*- 212 cards/m);
    assert.equal(saved(state).lines.length, 2);
  }
});

test("line 5: the judge is given the version before the change beside the new one, and it is gone when the judge ends", async () => {
  const { root, repo, config, state, calls } = setup([{ write: { "version.txt": "new" }, commit: true }, PASSED], { files: { "version.txt": "old" } });
  const seen = join(root, "seen.txt");
  const before = git(repo, "rev-parse", "main");
  assert.equal(await runOnce({ ...config, treeSetup: `cp version.txt ${seen}` }, state), "review");
  assert.equal(readFileSync(seen, "utf8"), "old");
  const prompt = promptOf(calls()[1]);
  const [, commit, old] = prompt.match(/The old version, at (\w+), is checked out and set up in (.+)\.$/m);
  assert.equal(commit, before);
  const data = prompt.match(/empty data folder (\S+) and the old one (\S+)\./).slice(1);
  for (const folder of [old, ...data]) assert.ok(!existsSync(folder), folder);
  assert.equal(git(repo, "worktree", "list").split("\n").length, 1);
});

test("line 6: a judge that is BLOCKED or that the machine ended is started once more without using a try", async () => {
  for (const first of [{ result: "no browser\nVERDICT: BLOCKED" }, { crash: true }]) {
    const { config, state, calls } = setup([GOOD, first, PASSED], { maxAttempts: 1 });
    assert.equal(await runOnce(config, state), "review");
    assert.equal(state.tickets[ID].attempts, 1);
    assert.equal(calls().length, 3);
  }
});

const UNTIDY = `#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const prompt = process.argv[process.argv.indexOf("-p") + 1];
if (prompt.startsWith("# Judge")) {
  const folders = prompt.match(/empty data folder (\\S+) and the old one (\\S+)\\. /).slice(1);
  const tree = prompt.match(/is checked out and set up in (.+)\\.$/m)[1];
  const pids = process.env.FAKE_PLAN + ".pids";
  const alive = (pid) => { try { return process.kill(Number(pid), 0); } catch { return false; } };
  const running = existsSync(pids) ? readFileSync(pids, "utf8").split("\\n").filter(Boolean).filter(alive).length : 0;
  appendFileSync(process.env.FAKE_PLAN + ".found", JSON.stringify({ held: folders.flatMap((folder) => readdirSync(folder)), running }) + "\\n");
  for (const folder of folders) writeFileSync(join(folder, "app.db"), "used");
  execFileSync("sh", ["-c", 'sleep 300 >/dev/null 2>&1 & echo $! >> "$FAKE_PLAN.pids"'], { cwd: tree, detached: true });
}
await import(${JSON.stringify(join(here, "fake-claude.mjs"))});
`;

test("line 5: a judge started once more finds empty data folders and nothing of the first judge still running", async () => {
  const { root, config, state } = setup([GOOD, { crash: true }, PASSED]);
  const claudeBin = join(root, "untidy.mjs");
  writeFileSync(claudeBin, UNTIDY);
  chmodSync(claudeBin, 0o755);
  assert.equal(await runOnce({ ...config, claudeBin }, state), "review");
  const found = readFileSync(join(root, "plan.json.found"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(found, [{ held: [], running: 0 }, { held: [], running: 0 }]);
});

test("line 6: a judge that cannot judge twice stops the ticket with both reasons, and no builder try is used", async () => {
  const { config, state, calls } = setup([GOOD, { crash: true }, { result: "the port is taken\nVERDICT: BLOCKED" }]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.equal(state.tickets[ID].attempts, 1);
  assert.match(state.tickets[ID].reason, /First: Verifier run failed: [\s\S]*Second: The judge answered BLOCKED:[\s\S]*the port is taken/);
  assert.equal(calls().length, 3);
});

test("line 7: gates and judge share three tries, and the ticket stops with a plain brief that names the failed point", async () => {
  const plan = [{ write: { bad: "" }, commit: true }, { remove: ["bad"], commit: true }, NO, GOOD, NO];
  const { config, state, calls } = setup(plan);
  assert.equal(await runOnce(config, state), "blocked");
  assert.equal(state.tickets[ID].attempts, 3);
  assert.match(state.tickets[ID].reason, /Still failing after 3 attempts[\s\S]*in plain words:\n- It holds up: no\. two quick taps gave two files/);
  assert.ok(calls()[3].includes("--resume"));
  assert.match(promptOf(calls()[3]), /two quick taps gave two files/);
});

const change = (n, more) => ({ write: { "feature.txt": `x${n}` }, commit: true, ...more });

for (const [name, plan, builds] of [
  ["line 7: a no after a pass on the third try stops a waiting pull request's ticket at three tries", [change(1), NO, change(2), NO, change(3), PASSED, NO, change(4), PASSED], 3],
  ["line 7: judging again is no try of its own, so a no after a first pass leaves two more", [change(1), PASSED, NO, change(2), NO, change(3), NO, change(4), PASSED], 3],
]) {
  test(name, async () => {
    const { pulls, state, calls } = await waitingPull(undefined, plan);
    await syncMerging(pulls, state);
    assert.equal(await runOnce(pulls, state), "blocked");
    assert.match(state.tickets[ID].reason, /^Still failing after 3 attempts/);
    assert.equal(calls().filter((call) => !promptOf(call).startsWith("# Judge")).length, builds);
  });
}

test("line 7: with auto-merge on this machine, a no after the base moved counts in the same three tries", async () => {
  const until = { file: "state/orchestrator.log", has: "T-1: merged" };
  const plan = {
    "agent/T-1": [{ write: { "one.txt": "1" }, commit: true }, PASSED],
    "agent/T-2": [change(1, { until }), NO, change(2), NO, change(3), PASSED, NO, change(4), PASSED],
  };
  const { config, state, calls } = setup(plan, { tickets: { "T-1": "# One\n", "T-2": "# Two\n" }, parallel: 2, autoMerge: true, portBase: 4720, portBlock: 10 });
  assert.equal(await runOnce(config, state), "1 merged, 1 blocked");
  assert.match(state.tickets["T-2"].reason, /^Still failing after 3 attempts/);
  assert.equal(calls().filter((call) => call.branch === "agent/T-2").length, 7);
});

test("line 8: a security ticket is judged at extra high effort and every other one at medium", async () => {
  for (const [marks, level] of [["Security: yes\nEffort: low", "xhigh"], ["Effort: low", "medium"], ["Hardness: hard", "medium"]]) {
    const { config, state, calls } = setup([DECIDES, GOOD, PASSED], { ticket: `# Thing\n\n${marks}\n` });
    assert.equal(await runOnce(config, state), "review");
    const judge = calls().find((args) => promptOf(args).startsWith("# Judge\n"));
    assert.equal(JSON.parse(judge[judge.indexOf("--settings") + 1]).env.CLAUDE_CODE_EFFORT_LEVEL, level, marks);
  }
});

test("line 9: a command line project passes with the checks that cannot apply written as such, each with its reason", async () => {
  const ticket = "# Greet\n\n## Done-check\n1. sh greet.sh Ada prints Hello Ada\n2. The greeting fits a phone screen\n";
  const greet = built("1. greet.sh\n2. nothing, there is no screen\n\n## Beyond the checklist\nNothing", { "greet.sh": 'echo "Hello $1"\n' });
  const answer = passing("LINE 1: PASS - it printed Hello Ada\nLINE 2: DOES NOT APPLY - there is no screen").replace(/POINT 3:.*/, "POINT 3: DOES NOT APPLY - it takes no input from others");
  const { config, state } = setup([greet, { result: answer }], { ticket });
  assert.equal(await runOnce(config, state), "review");
  const { lines, points } = saved(state);
  assert.deepEqual([lines[1].seen, lines[1].proof], ["DOES NOT APPLY", "there is no screen"]);
  assert.equal(points[2].seen, "DOES NOT APPLY");
  const bare = { result: answer.replace("DOES NOT APPLY - there is no screen", "DOES NOT APPLY") };
  const again = setup([greet, bare, bare], { ticket, maxAttempts: 1 });
  assert.equal(await runOnce(again.config, again.state), "blocked");
});

test("line 10: code brought in from the base branch after the verdict is judged again, a guide page alone is not", async () => {
  const judgedTimes = async (first) => {
    const until = { file: "state/orchestrator.log", has: "T-1: merged" };
    const plan = {
      "agent/T-1": [{ write: first, commit: true }, PASSED],
      "agent/T-2": [{ write: { "two.txt": "2" }, commit: true, until }, PASSED, PASSED],
    };
    const { config, state, calls } = setup(plan, { tickets: { "T-1": "# One\n", "T-2": "# Two\n" }, parallel: 2, autoMerge: true, portBase: 4700, portBlock: 10 });
    assert.equal(await runOnce(config, state), "2 merged");
    return calls().filter((call) => call.branch === "agent/T-2" && promptOf(call.args).startsWith("# Judge")).length;
  };
  assert.equal(await judgedTimes({ "one.txt": "1" }), 2);
  assert.equal(await judgedTimes({ "docs/how.md": "# How\n" }), 1);
  assert.equal(await judgedTimes({ "src/prompts/system.md": "Say hello.\n" }), 2);
});

async function waitingPull(ghBin, plan = [GOOD, PASSED, PASSED]) {
  const { root, repo, config, state, calls } = setup(plan);
  const origin = join(root, "origin.git");
  git(root, "clone", "-q", "--bare", repo, origin);
  git(repo, "remote", "add", "origin", origin);
  mkdirSync(join(root, "gh"));
  process.env.FAKE_GH = join(root, "gh");
  const pulls = { ...config, merge: "pr", autoMerge: true, ghBin: ghBin?.(root) ?? join(here, "fake-gh.mjs") };
  assert.equal(await runOnce(pulls, state), "merging");
  write(repo, { "source.txt": "s\n" });
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "code from another ticket");
  const open = join(root, "gh", "prs.json");
  writeFileSync(open, JSON.stringify(JSON.parse(readFileSync(open, "utf8")).map((pull) => ({ ...pull, mergeStateStatus: "DIRTY" }))));
  const armed = () => JSON.parse(readFileSync(open, "utf8"))[0].autoMergeRequested;
  return { repo, origin, pulls, state, calls, armed };
}

test("line 10: code that reaches a waiting pull request's branch from the base branch is judged again", async () => {
  const { origin, pulls, state, calls, armed } = await waitingPull();
  assert.equal(armed(), true);
  await syncMerging(pulls, state);
  assert.equal(armed(), false, "GitHub must not merge the old branch while the judge is looking");
  assert.equal(state.tickets[ID].status, "resume");
  assert.throws(() => git(origin, "show", `agent/${ID}:source.txt`), "code nobody has judged must not reach the pull request");
  assert.equal(await runOnce(pulls, state), "merging");
  assert.equal(calls().filter((call) => promptOf(call).startsWith("# Judge")).length, 2);
  assert.equal(git(origin, "show", `agent/${ID}:source.txt`), "s");
  assert.equal(armed(), true);
});

test("line 10: when auto-merge cannot be switched off, the merged branch is neither kept nor pushed", async () => {
  const stubborn = (root) => {
    const file = join(root, "stubborn-gh");
    writeFileSync(file, `#!/bin/sh\ncase "$*" in *--disable-auto*) echo refused >&2; exit 1;; esac\nexec '${join(here, "fake-gh.mjs")}' "$@"\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const { repo, origin, pulls, state } = await waitingPull(stubborn);
  const before = git(repo, "rev-parse", `agent/${ID}`);
  await syncMerging(pulls, state);
  assert.equal(state.tickets[ID].status, "merging");
  assert.equal(git(repo, "rev-parse", `agent/${ID}`), before);
  assert.throws(() => git(origin, "show", `agent/${ID}:source.txt`));
});

test("line 15: the checklist with all three columns is saved with the ticket and given out by mission control", async () => {
  const { root, repo, config, state } = setup([built(), { result: ANSWERED }], { ticket: LIST });
  assert.equal(await runOnce(config, state), "review");
  const record = JSON.parse(git(repo, "show", `agent/${ID}~1:docs/work/${ID}/4-test/checklist.json`));
  assert.deepEqual(record.lines[1], { n: 2, asked: "feature.txt holds x", made: "x in feature.txt", seen: "PASS", proof: "cat printed x" });
  assert.equal(record.points.length, 6);
  assert.equal(record.attacks, "none fits this change");
  assert.deepEqual(saved(state), record);
  const page = await shown({ name: "state", dir: state.dir, repo }, join(root, "claude"), ID);
  assert.deepEqual(page.judged, record);
});
