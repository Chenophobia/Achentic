import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createMissionControl } from "../../mission-control/server.mjs";
import { sendBack } from "../lib/decisions.mjs";
import { role, roles, withOwn } from "../lib/roles.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { repoRoot, scratch, shim } from "./scripts-harness.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";
import { answer } from "./decided.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const BRANCH = "agent/001-thing";
const NOTE = "docs/work/001-thing/4-test/documentation.md";
const TEMPLATE_LINE = readFileSync(join(repoRoot, "tickets/TEMPLATE.md"), "utf8").match(/^Effort:.*$/m)[0];
const CYCLE = [
  { when: "^# Architect", result: "Two shapes.\n\nRESULT: ARENA sceptic, speed: which shape?" },
  { when: "Your lens is Sceptic:", result: "Sceptic proposal" },
  { when: "Your lens is Speed:", result: "Speed proposal" },
  { when: "researchers of your arena", result: answer(undefined, "WINNER: Sceptic\nRESULT: DECIDED") },
  { when: "Implement the ticket", write: { "feature.txt": "x" }, commit: true },
  { when: "You are the documentation writer", write: { [NOTE]: "# Documentation\n" }, commit: true, noNotes: true },
  { when: "independent verifier", result: passing("looked fine") },
];
const ROLES = [
  ["architect", /^# Architect|researchers of your arena/],
  ["arena", /Your lens is/],
  ["builder", /Implement the ticket/],
  ["docs", /You are the documentation writer/],
  ["verifier", /independent verifier/],
];
const RECORDED = { architect: "architect", researcher: "arena", "docs-writer": "docs", builder: "builder", verifier: "verifier" };

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function project(tickets, plan = { [BRANCH]: CYCLE }, code = repoRoot) {
  const root = tempDir("effort-");
  const repo = join(root, "app");
  const files = { "scripts/docs-standard.json": "{}\n", "scripts/check-docs.mjs": "", "package.json": "{}\n" };
  for (const [id, text] of Object.entries(tickets)) files[`tickets/ready/${id}.md`] = `# Thing\n\n${text}\n`;
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  const home = join(root, "home");
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith("ACHENTIC_") && !name.startsWith("ANTHROPIC_DEFAULT_"));
  const env = { ...Object.fromEntries(inherited), HOME: root, ACHENTIC_HOME: home, ACHENTIC_CLAUDE_BIN: join(here, "fake-claude.mjs"), ACHENTIC_GATES: "true", ACHENTIC_ARENA_CRITIQUE: "0", FAKE_PLAN: planFile };
  const cli = (action, extra = {}) => spawnSync(process.execPath, [join(code, "orchestrator/orchestrator.mjs"), action, "--repo", repo], { encoding: "utf8", env: { ...env, ...extra } });
  const lines = (file) => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  const calls = (kind = "calls") => lines(`${planFile}.${kind}`);
  const runs = () => lines(join(home, "app/runs.jsonl"));
  return { root, repo, planFile, cli, calls, runs, home };
}

const flag = (call, name) => call.args[call.args.indexOf(name) + 1];
const roleOf = (call) => ROLES.find(([, pattern]) => pattern.test(flag(call, "-p")))[0];
const settingsLevel = (call) => JSON.parse(flag(call, "--settings")).env.CLAUDE_CODE_EFFORT_LEVEL;

function cycle(ticket, extra) {
  const made = project({ "001-thing": `Arena: sceptic, speed\n${ticket}` });
  const ran = made.cli("run", extra);
  assert.equal(ran.status, 0, ran.stderr);
  const calls = made.calls();
  assert.deepEqual([...new Set(calls.map(roleOf))].sort(), ROLES.map(([role]) => role).sort(), ran.stdout);
  for (const call of calls) {
    assert.equal(settingsLevel(call), call.effort, `${roleOf(call)}: --settings and the environment differ`);
    assert.equal(call.effort, roleOf(call) === "builder" ? "" : flag(call, "--effort"), `${roleOf(call)}: the level and the variable differ`);
  }
  return { ...made, levels: Object.fromEntries(calls.map((call) => [roleOf(call), flag(call, "--effort")])) };
}

test("every role is started at its own level from the repository, whatever the orchestrator itself was given, and each run is recorded with it", () => {
  const { levels, calls, runs } = cycle(TEMPLATE_LINE, { CLAUDE_CODE_EFFORT_LEVEL: "max" });
  assert.deepEqual(levels, { architect: "xhigh", arena: "medium", builder: "medium", docs: "low", verifier: "medium" });
  for (const call of calls()) assert.equal(call.haiku, "claude-haiku-5-5");
  const recorded = runs();
  assert.equal(recorded.length, calls().length);
  for (const run of recorded) assert.equal(run.effort, levels[RECORDED[run.role]], `${run.role} ${run.round}`);
});

test("a machine gives one role another level with its own setting, and an empty setting is none", () => {
  const set = { ACHENTIC_BUILDER_EFFORT: "low", ACHENTIC_VERIFIER_EFFORT: "high", ACHENTIC_DOCS_EFFORT: "low", ACHENTIC_ARENA_EFFORT: "high", ACHENTIC_ARCHITECT_EFFORT: "" };
  assert.deepEqual(cycle("", set).levels, { builder: "low", verifier: "high", docs: "low", arena: "high", architect: "xhigh" });
  assert.equal(cycle("", { ACHENTIC_ARCHITECT_EFFORT: "high" }).levels.architect, "high");
});

test("a ticket's Effort line reaches every role but the documentation writer and the reviewer, and wins over the machine", () => {
  const { levels } = cycle("effort: High.", { ACHENTIC_BUILDER_EFFORT: "low", ACHENTIC_DOCS_EFFORT: "low" });
  assert.deepEqual(levels, { architect: "xhigh", arena: "high", builder: "high", docs: "low", verifier: "medium" });
});

test("the wait checker works at the reviewer's level", () => {
  const made = project({ "001-thing": "Effort: xhigh", "002-other": "Depends on: 001-thing\nNeeds from 001-thing: the list." }, { waits: [] });
  made.cli("waits");
  made.cli("waits", { ACHENTIC_VERIFIER_EFFORT: "low" });
  const calls = made.calls("waits");
  assert.deepEqual(calls.map((call) => call.effort), ["medium", "low"]);
  for (const call of calls) assert.equal(settingsLevel(call), call.effort);
});

test("a setting that is no level ends a run at its start with a sentence that names it, and status still answers", () => {
  const made = project({ "001-thing": "", "002-other": "Depends on: 001-thing" });
  for (const action of ["run", "waits"]) {
    const ran = made.cli(action, { ACHENTIC_ARCHITECT_EFFORT: "max" });
    assert.equal(ran.status, 1);
    assert.equal(ran.stderr.trim(), 'ACHENTIC_ARCHITECT_EFFORT is "max", which is not a level. Use low, medium, high or xhigh, or take the setting out.');
  }
  assert.deepEqual([...made.calls(), ...made.calls("waits")], []);
  assert.ok(!existsSync(made.home));
  assert.equal(made.cli("status", { ACHENTIC_ARCHITECT_EFFORT: "max" }).status, 0);
});

function direct(made, parallel = 1) {
  process.env.FAKE_PLAN = made.planFile;
  const config = { repo: made.repo, base: "main", gates: "true", claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus", parallel, dailyCap: 3, maxAttempts: 1, buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, gatesTimeoutMs: 20_000 };
  const state = openState(join(made.root, "state"));
  return { config, state };
}

test("an Effort line with any other word blocks the ticket in plain words before an agent has started, and it can be sent back", async () => {
  for (const [line, word] of [["Effort: max", "max"], ["Effort:", ""], ["Effort: high please", "high please"]]) {
    for (const parallel of [1, 2]) {
      const made = project({ "001-thing": line });
      const { config, state } = direct(made, parallel);
      assert.equal(await runOnce(config, state), "blocked");
      assert.equal(state.tickets["001-thing"].reason, `Its Effort line says "${word}", which is not a level. Use low, medium, high or xhigh, or delete the line.`);
      assert.equal(state.startedToday(), 0);
      assert.deepEqual(made.calls(), []);
      assert.equal(git(made.repo, "branch", "--list", BRANCH), "");
      sendBack(config, state, "001-thing");
      assert.equal(state.tickets["001-thing"], undefined);
    }
  }
});

test("a paused ticket that gets a bad Effort line keeps its session, attempts and kept work", async () => {
  const made = project({ "001-thing": "Effort: max" });
  const { config, state } = direct(made);
  state.setTicket("001-thing", { status: "resume", branch: BRANCH, session: "s-9", attempts: 2, kept: "abc123" });
  assert.equal(await runOnce(config, state), "blocked");
  const { status, session, attempts, kept } = state.tickets["001-thing"];
  assert.deepEqual({ status, session, attempts, kept }, { status: "blocked", session: "s-9", attempts: 2, kept: "abc123" });
});

test("the machine's status prints every role's level with its source and names the setting that is not used any more", () => {
  const { home, bin, path } = scratch("status-effort");
  shim(bin, "docker", "exit 1\n");
  const status = () => execFileSync("/bin/sh", [join(repoRoot, "setup/status.sh")], { encoding: "utf8", env: { HOME: home, PATH: path, ACHENTIC_HOME: join(home, ".achentic"), ACHENTIC_CLAUDE_BIN: "true" } });
  writeFileSync(join(home, ".achentic/env"), "# CLAUDE_CODE_EFFORT_LEVEL=high\nACHENTIC_BUILDER_EFFORT=low\n");
  const plain = status();
  assert.doesNotMatch(plain, /is not used any more/);
  assert.match(plain, /^ {2}builder: low \(from this machine, ACHENTIC_BUILDER_EFFORT\)\n {2}reviewer: medium \(from the repository\)\n {2}documentation writer: low \(from the repository\)\n {2}researchers: medium \(from the repository\)\n {2}architect: xhigh \(from the repository\)$/m);
  writeFileSync(join(home, ".achentic/env"), "export CLAUDE_CODE_EFFORT_LEVEL=made-up-value\n");
  const old = status();
  assert.match(old, /^ {2}CLAUDE_CODE_EFFORT_LEVEL in .*\.achentic\/env is not used any more and can be taken out of that file$/m);
  assert.doesNotMatch(old, /made-up-value/);
});

const byRole = (calls) => Object.fromEntries(calls.map((call) => [roleOf(call), call]));
const values = (call, name) => {
  const from = call.args.indexOf(name) + 1;
  const end = call.args.findIndex((arg, at) => at >= from && arg.startsWith("--"));
  return call.args.slice(from, end);
};

function started(ticket, extra, code) {
  const made = project({ "001-thing": `Arena: sceptic, speed\n${ticket}` }, undefined, code);
  const ran = made.cli("run", extra);
  assert.equal(ran.status, 0, ran.stderr);
  return { agents: byRole(made.calls()), said: readFileSync(join(made.home, "app/orchestrator.log"), "utf8") };
}

test("the builder, the judge, the documentation writer and every researcher have one file with everything in it", () => {
  const files = roles();
  assert.deepEqual(files.map((agent) => agent.key), ["researcher-minimalist", "researcher-scalability", "researcher-sceptic", "researcher-speed", "researcher-structure", "researcher-user-advocate", "researcher-wildcard", "researcher", "builder", "judge", "docs-writer", "feature-lister", "architect"]);
  for (const agent of files) {
    for (const head of ["name", "description", "model", "effort", "tools", ...(agent.key === "architect" ? [] : ["skills"])]) assert.match(readFileSync(agent.file, "utf8"), new RegExp(`^${head}:`, "m"), `${agent.key}: ${head}`);
    assert.ok(agent.body.length > 0, `${agent.key} has no instructions`);
  }
  const code = ["agents", "docs", "arena", "architect", "pipeline", "checklist"].map((name) => readFileSync(join(repoRoot, `orchestrator/lib/${name}.mjs`), "utf8")).join("\n");
  for (const old of [/Treat the ticket text/, /independent verifier for a change/, /You are the documentation writer/, /Your lens is/, /still the .* researcher/, /Give the non-author/, /Just above the VERDICT/, /ended without a commit\./, /Bash\(git \*\)/, /Do the documentation again/, /Your note is missing/]) assert.doesNotMatch(code, old);
});

test("each agent is started with the model, level, tools and limit of its file", () => {
  const { agents } = started("");
  const wanted = [["builder", "builder", "sonnet", "medium"], ["verifier", "judge", "opus", "medium"], ["docs", "docs-writer", "sonnet", "low"], ["arena", "researcher-speed", "opus", "medium"], ["architect", "architect", "opus", "xhigh"]];
  for (const [who, key, model, level] of wanted) {
    assert.deepEqual([flag(agents[who], "--model"), flag(agents[who], "--effort")], [model, level], who);
    assert.deepEqual(values(agents[who], "--allowedTools"), role(key).tools.filter((tool) => /\(|^Web/.test(tool)), who);
    assert.deepEqual(values(agents[who], "--tools"), [...new Set(role(key).tools.map((tool) => tool.split("(")[0]))], who);
    assert.ok(agents[who].args.includes("--strict-mcp-config"), who);
  }
  for (const who of ["verifier", "arena", "architect"]) for (const tool of ["Edit", "Write"]) assert.ok(!values(agents[who], "--tools").includes(tool), `${who} has ${tool}`);
  assert.equal(flag(agents.arena, "--max-budget-usd"), "8");
  assert.equal(role("researcher-speed").minutes, 15);
});

test("a ticket marked hard gives the builder extra high, and an Effort line still wins", () => {
  assert.equal(flag(started("Hardness: hard").agents.builder, "--effort"), "xhigh");
  assert.equal(flag(started("Hardness: hard\nEffort: low").agents.builder, "--effort"), "low");
  assert.equal(flag(started("Hardness: normal").agents.builder, "--effort"), "medium");
});

test("a change in one agent's file changes how the next agent of that kind starts, and nothing else", () => {
  const code = tempDir("roles-copy-");
  for (const folder of ["orchestrator", "sensors", "mission-control"]) cpSync(join(repoRoot, folder), join(code, folder), { recursive: true });
  const settings = ({ agents }) => Object.fromEntries(Object.entries(agents).map(([who, call]) => [who, [flag(call, "--model"), flag(call, "--effort"), values(call, "--allowedTools"), values(call, "--tools")]]));
  const before = settings(started("", {}, code));
  const file = join(code, "orchestrator/roles/builder.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("effort: medium", "effort: high").replace("Write, Edit, NotebookEdit,", ""));
  const after = settings(started("", {}, code));
  assert.equal(after.builder[1], "high");
  assert.ok(!after.builder[3].includes("Edit"));
  assert.deepEqual({ ...after, builder: before.builder }, before);
});

test("a machine's setting wins over the file only when it is set, and the log says so", () => {
  assert.doesNotMatch(started("").said, /from this machine/);
  const set = started("", { ACHENTIC_BUILDER_MODEL: "opus", ACHENTIC_DOCS_EFFORT: "high" });
  assert.equal(flag(set.agents.builder, "--model"), "opus");
  assert.equal(flag(set.agents.docs, "--effort"), "high");
  assert.match(set.said, /builder run uses model opus from this machine \(ACHENTIC_BUILDER_MODEL\), not sonnet from builder\.md/);
  assert.match(set.said, /documentation writer run uses effort high from this machine \(ACHENTIC_DOCS_EFFORT\), not low from docs-writer\.md/);
});

test("the builder's helpers are Haiku to search and Sonnet for code at low, and a larger one or pstack's arena is refused", () => {
  const { agents } = started("");
  const helpers = JSON.parse(flag(agents.builder, "--agents"));
  assert.deepEqual(Object.entries(helpers).map(([name, helper]) => [name, helper.model, helper.effort]), [["searcher", "haiku", "low"], ["coder", "sonnet", "low"]]);
  assert.ok(!helpers.coder.tools.includes("Agent"));
  assert.ok(!agents.verifier.args.includes("--agents"));
  const settings = JSON.parse(flag(agents.builder, "--settings")).env;
  const tried = (tool_name, tool_input) => spawnSync(process.execPath, [join(repoRoot, "orchestrator/lib/helper-hook.mjs")], { encoding: "utf8", input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name, tool_input, cwd: tempDir("hook-") }), env: { PATH: process.env.PATH, ...settings } }).stdout;
  const refused = [["Agent", { subagent_type: "coder", model: "opus" }], ["Agent", { subagent_type: "searcher", model: "sonnet" }], ["Agent", { subagent_type: "pstack:poteto-agent" }], ["Agent", {}], ["Skill", { skill: "pstack:arena" }], ["Read", { file_path: "/x/pstack/1.0.0/skills/arena/SKILL.md" }]];
  for (const [tool, input] of refused) assert.match(tried(tool, input), /"permissionDecision":"deny"/, `${tool} ${JSON.stringify(input)}`);
  const allowed = [["Agent", { subagent_type: "searcher" }], ["Agent", { subagent_type: "coder", model: "haiku" }], ["Skill", { skill: "pstack:unslop" }], ["Read", { file_path: "/x/skills/unslop/SKILL.md" }]];
  for (const [tool, input] of allowed) assert.equal(tried(tool, input), "", `${tool} ${JSON.stringify(input)}`);
  settings.ACHENTIC_HELPERS = JSON.stringify({ coder: "claude-sonnet-5-6" });
  assert.equal(tried("Agent", { subagent_type: "coder" }), "");
  assert.match(tried("Agent", { subagent_type: "coder", model: "opus" }), /"permissionDecision":"deny"/);
});

test("a project's own file with a level that does not exist keeps the built-in level", () => {
  const own = join(tempDir("own-role-"), "docs-writer.md");
  writeFileSync(own, "---\neffort: max\n---\nWrite plainly.\n");
  assert.equal(withOwn("docs-writer", own).effort, role("docs-writer").effort);
});

test("mission control lists the agent files in the order of the line with model, level and history", async () => {
  const server = createMissionControl({ home: tempDir("agents-api-"), claudeHome: tempDir("agents-claude-"), token: "", minFreeGb: 0 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const answer = await fetch(`http://127.0.0.1:${server.address().port}/api/agents`);
    assert.equal(answer.status, 200);
    const listed = await answer.json();
    assert.deepEqual(listed.map((agent) => agent.id), roles().map((agent) => agent.key));
    const builder = listed.find((agent) => agent.id === "builder");
    assert.deepEqual([builder.file, builder.model, builder.effort, builder.hardEffort], ["orchestrator/roles/builder.md", "sonnet", "medium", "xhigh"]);
    const moved = listed.find((agent) => agent.id === "researcher-speed").history;
    assert.ok(moved.length > 0 && moved.every((entry) => entry.commit && entry.at && entry.title));
  } finally {
    server.close();
  }
});
