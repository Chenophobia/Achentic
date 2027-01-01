import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { brokenCommands } from "../lib/docs.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { request } from "../lib/decisions.mjs";
import { openState } from "../lib/state.mjs";
import { readTicketLog } from "../lib/ticketlog.mjs";
import { tempDir } from "./temp.mjs";
import { OLD_PAGES, oldShape } from "./old-project.mjs";
import { passing } from "./passing.mjs";
import { answer } from "./decided.mjs";
import { copyUninstalled } from "./uninstalled.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const template = join(here, "../../template");
const NOTE = "docs/work/001-thing/4-test/documentation.md";
const PASS = { result: passing("looked fine") };
const BUILT = { write: { "src/extra.ts": "export const extra = 1;\n" }, commit: true };
const LINE = "\n### Changed\n\n- The greeting is louder. 001-thing\n";
const changelog = () => readFileSync(join(OLD_PAGES, "CHANGELOG.md"), "utf8");
const WRITTEN = { write: { "CHANGELOG.md": changelog() + LINE, [NOTE]: "# Documentation\n" }, commit: true, noNotes: true, session: "writer-1" };
const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, { shape = oldShape, ticket = "# Thing\n" } = {}) {
  const root = tempDir("orchestrator-docs-");
  const repo = join(root, "app");
  copyUninstalled(template, repo);
  shape(repo);
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "tickets/ready/001-thing.md"), ticket);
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
    home: join(root, "state"),
    base: "main",
    gates: "true",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    docsModel: "haiku",
    dailyCap: 3,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    docsMaxUsd: 2,
    maxAttempts: 2,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    docsTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
  };
  const state = openState(join(root, "state"));
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const runs = () => readFileSync(join(state.dir, "runs.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const said = () => readFileSync(join(state.dir, "orchestrator.log"), "utf8");
  return { repo, config, state, calls, runs, said };
}

const promptOf = (call) => call[call.indexOf("-p") + 1];
const modelOf = (call) => call[call.indexOf("--model") + 1];
const resumed = (call) => (call.includes("--resume") ? call[call.indexOf("--resume") + 1] : undefined);
const writers = (calls) => calls.filter((call) => promptOf(call).startsWith("You are the documentation writer"));
const builders = (calls) => calls.filter((call) => promptOf(call).includes("Implement the ticket") || promptOf(call).includes("The orchestrator rejected the change"));

const RIGHT = { result: "Each sentence matches what I saw.\nPAGES: PASS" };
const WRONG = { result: "CHANGELOG.md says the greeting is louder. It is not.\nPAGES: FAIL" };
const page = (text) => ({ ...WRITTEN, write: { "CHANGELOG.md": changelog() + text, [NOTE]: "# Documentation\n" } });
const onBranch = (repo) => git(repo, "show", "agent/001-thing:CHANGELOG.md");
const verdictFile = (repo) => git(repo, "show", "agent/001-thing:docs/work/001-thing/4-test/verdict.md");

test("a key the documentation writer puts on a page sends the ticket back to its builder", async () => {
  const key = ["gh", "p_", "aB3dE5gH7jK9mN1pQ2sT4vW6xY8zAbCdEfGh"].join("");
  const { config, state, calls } = setup([BUILT, PASS, page(`${LINE}\nThe token is ${key}.\n`), RIGHT, { result: "broken", error: true }]);
  assert.equal(await runOnce(config, state), "blocked");
  const sentBack = promptOf(calls()[4]);
  assert.match(sentBack, /keys\/github in CHANGELOG\.md:\d+/);
  assert.ok(!sentBack.includes(key));
  assert.deepEqual(readTicketLog(state.dir, "001-thing").filter((line) => line.type === "no").map((line) => line.who).slice(0, 1), ["security checks"]);
});

test("the documentation writer starts after the judge passed the code, gets what the judge saw, and the same judge looks at the pages", async () => {
  const { repo, config, state, calls, runs } = setup([BUILT, { ...PASS, session: "judge-1" }, WRITTEN, RIGHT]);
  assert.equal(await runOnce(config, state), "review");
  const [builder, judged, writer, look] = calls();
  assert.match(promptOf(builder), /Implement the ticket/);
  assert.match(promptOf(judged), /^# Judge/);
  assert.match(promptOf(writer), /^You are the documentation writer for this repository/);
  assert.match(promptOf(writer), /You keep this repository's documentation true and in one shape/);
  assert.match(promptOf(writer), /docs\/architecture\.md \(describes src\/\)/);
  assert.match(promptOf(writer), /Write only when something changed that matters/);
  assert.match(promptOf(writer), /What the judge saw in the running app:\nlooked fine/);
  assert.equal(modelOf(writer), "haiku");
  assert.equal(writer.includes("Bash(git commit *)"), true);
  assert.equal(resumed(look), "judge-1");
  assert.equal(modelOf(look), "opus");
  assert.match(promptOf(look), /second look[\s\S]*CHANGELOG\.md[\s\S]*PAGES: PASS or PAGES: FAIL/);
  assert.deepEqual(runs().map((run) => [run.role, run.attempt, run.ok]), [["builder", 1, true], ["verifier", 1, true], ["docs-writer", 1, true], ["verifier", 1, true]]);
  const files = git(repo, "ls-tree", "-r", "--name-only", "agent/001-thing");
  for (const file of [NOTE, "docs/work/001-thing/4-test/docs.txt", "docs/work/001-thing/4-test/verdict.md"]) assert.ok(files.includes(file), file);
  assert.match(git(repo, "show", "agent/001-thing:docs/work/001-thing/4-test/docs.txt"), /^\$ node scripts\/check-docs\.mjs\ndocs: ok[\s\S]*exit 0/);
  assert.match(onBranch(repo), /The greeting is louder/);
});

test("line 1: the documentation writer hands the architect a question, from its first pages or from the judge's look at them", async () => {
  const index = `${readFileSync(join(OLD_PAGES, "docs/README.md"), "utf8")}\n- [Thing](adr/001-thing.md)\n`;
  const listed = { ...WRITTEN, write: { ...WRITTEN.write, "docs/README.md": index } };
  const asks = { result: "The pages need a choice.\n\nARCHITECT: which store?", session: "writer-1" };
  const decides = { when: "^# Architect", result: answer() };
  for (const [who, before] of [["documentation writer", [asks]], ["judge", [WRITTEN, asks]]]) {
    const { config, state, calls, runs } = setup([BUILT, PASS, ...before, decides, { result: "Followed it." }, PASS, listed, RIGHT]);
    assert.equal(await runOnce(config, state), "review");
    const [architect] = calls().filter((call) => promptOf(call).startsWith("# Architect"));
    assert.match(promptOf(architect), new RegExp(`The ${who} of this ticket stopped at this choice`));
    assert.match(promptOf(writers(calls())[0]), /ARCHITECT: <the one question>/);
    assert.equal(runs().filter((run) => run.role === "verifier" && run.attempt === 1).length > 1, true);
    assert.equal(state.tickets["001-thing"].attempts, 1);
    assert.match(onBranch(config.repo), /The greeting is louder/);
  }
});

test("line 8: a project whose docs standard has no place for a record page keeps the choice in its decision log, and its pages check passes", async () => {
  const noted = { write: { [NOTE]: "# Documentation\n" }, commit: true, noNotes: true };
  const decides = { when: "^# Architect", result: answer() };
  const { repo, config, state, said } = setup([decides, BUILT, PASS, noted], { shape: () => {}, ticket: "# Thing\n\nSecurity: yes\n" });
  assert.equal(await runOnce(config, state), "review");
  assert.match(said(), /documentation passed/);
  assert.match(git(repo, "show", "agent/001-thing:docs/ADR.md"), /^- The architect decided: Keep one table\.$/m);
  assert.doesNotMatch(git(repo, "ls-tree", "-r", "--name-only", "agent/001-thing"), /^docs\/adr\//m);
});

test("the writer's model is Sonnet and its effort low when nothing sets them", async () => {
  const { config, state, calls } = setup([BUILT, PASS, WRITTEN, RIGHT]);
  await runOnce({ ...config, docsModel: undefined, builderModel: "opus" }, state);
  const [writer] = writers(calls());
  assert.equal(modelOf(writer), "sonnet");
  assert.equal(JSON.parse(writer[writer.indexOf("--settings") + 1]).env.CLAUDE_CODE_EFFORT_LEVEL, "low");
});

test("a writer that touches code loses its work and is asked again", async () => {
  const strayed = { write: { "src/extra.ts": "export const extra = 2;\n", "docs/AGENTS.md": "x\n", ".cursor/skills/verify-app/SKILL.md": "x\n", "src/SKILL.md": "x\n", "orchestrator/roles/judge.md": "x\n", "orchestrator/arena/rubric.md": "x\n", [NOTE]: "# Documentation\n" }, commit: true, noNotes: true, session: "writer-1" };
  const { repo, config, state, calls } = setup([BUILT, PASS, strayed, WRITTEN, RIGHT]);
  assert.equal(await runOnce(config, state), "review");
  const again = calls()[3];
  assert.match(promptOf(again), /may not touch, so all of your work was discarded: /);
  for (const path of ["src/extra.ts", "docs/AGENTS.md", ".cursor/skills/verify-app/SKILL.md", "src/SKILL.md", "orchestrator/roles/judge.md", "orchestrator/arena/rubric.md"]) assert.ok(promptOf(again).includes(path), path);
  assert.equal(resumed(again), "writer-1");
  assert.equal(git(repo, "show", "agent/001-thing:src/extra.ts"), "export const extra = 1;");
  const [said] = readTicketLog(state.dir, "001-thing").filter((line) => line.type === "no");
  assert.equal(said.who, "documentation check");
  assert.match(said.reason, /src\/extra\.ts/);
});

test("a writer that moves a code file into a page loses its work", async () => {
  const moved = { write: { "docs/extra.md": "export const extra = 1;\n", [NOTE]: "# Documentation\n" }, remove: ["src/extra.ts"], commit: true, noNotes: true, session: "writer-1" };
  const { repo, config, state, calls } = setup([BUILT, PASS, moved, WRITTEN, RIGHT]);
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[3]), /may not touch, so all of your work was discarded: src\/extra\.ts\./);
  assert.equal(git(repo, "show", "agent/001-thing:src/extra.ts"), "export const extra = 1;");
});

test("a command that works as written passes, also from a subfolder, and a broken one is still named", () => {
  const repo = tempDir("commands-");
  for (const [path, text] of Object.entries({ "package.json": '{"scripts":{"gates":"true"}}', "web/package.json": '{"scripts":{"dev":"node server.mjs"}}', "web/server.mjs": "", "web/README.md": "", "docs/page.md": "" })) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  const broken = (block, path = "docs/page.md") => {
    writeFileSync(join(repo, path), `\`\`\`sh\n${block}\n\`\`\`\n`);
    return brokenCommands(repo, [path]);
  };
  for (const block of ["cd web && npm run dev", "cd web && node server.mjs", "cd web\nnpm run dev", "(cd web && npm run dev)\nnpm run gates", "npm run dev --prefix web", "npm run -s gates", "npm run dev -w web", "cd web && npm run dev\ncd ..\nnpm run gates", "./web/server.mjs"]) assert.deepEqual(broken(block), [], block);
  assert.deepEqual(broken("npm run dev\nnode server.mjs", "web/README.md"), []);
  for (const block of ["npm run dev", "cd web && npm run nowhere", "cd web\nnode gone.mjs", "node server.mjs", "./scripts/gone.sh", "cd web && ./gone.sh"]) assert.equal(broken(block).length, 1, block);
});

test("a command in an indented block of a numbered step is tried like any other", () => {
  const repo = tempDir("indented-");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"true"}}');
  for (const fence of ["```", "````", "~~~"]) {
    writeFileSync(join(repo, "README.md"), `1. Install:\n\n   ${fence}bash\n   npm run gates\n   npm run nowhere\n   node tools/gone.mjs\n   ${fence}\n\n2. Done.\n`);
    assert.deepEqual(brokenCommands(repo, ["README.md"]), ['README.md: "npm run nowhere" is not a script in package.json', "README.md: the command names tools/gone.mjs, which does not exist"], fence);
  }
});

test("a PAGES line in bold is read like a bold VERDICT", async () => {
  const { repo, config, state, calls } = setup([BUILT, PASS, WRITTEN, { result: "Each sentence matches.\n**PAGES: PASS**" }]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 4);
  assert.match(onBranch(repo), /greeting is louder/);
});

test("pages that fail their check twice are dropped with a note, and the builder is not started again", async () => {
  const broken = page("\nWe will simply ship.\n");
  const { repo, config, state, calls } = setup([BUILT, PASS, broken, { result: "nothing to fix" }]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 4);
  assert.equal(builders(calls()).length, 1);
  assert.match(promptOf(calls()[3]), /rejected it[\s\S]*"we" is on the list of words not to use/);
  assert.equal(onBranch(repo), changelog().trimEnd());
  assert.match(verdictFile(repo), /## A note on the guide pages[\s\S]*merged as they were[\s\S]*list of words not to use/);
  assert.deepEqual(readTicketLog(state.dir, "001-thing").filter((line) => line.type === "no").map((line) => line.who), ["documentation check", "documentation check"]);
});

test("a writer run that fails twice leaves the guide pages as they were, and the passed ticket still merges", async () => {
  const died = { result: "the writer crashed", error: true };
  const { repo, config, state, calls } = setup([BUILT, PASS, died, died]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(writers(calls()).length, 2);
  assert.equal(builders(calls()).length, 1);
  assert.match(verdictFile(repo), /## A note on the guide pages[\s\S]*run failed: the writer crashed/);
  assert.equal(readTicketLog(state.dir, "001-thing").filter((line) => line.who === "documentation writer").length, 2);
});

test("a command that was rejected once and left in place is not merged", async () => {
  const { repo, config, state, calls } = setup([BUILT, PASS, page("\n```sh\nnpm run nowhere\n```\n"), { result: "nothing to fix" }, RIGHT]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 4);
  assert.equal(onBranch(repo), changelog().trimEnd());
});

test("a command in a changed page that does not work goes back to the writer", async () => {
  const bad = page("\n```sh\nnpm run nowhere\n```\n");
  const { config, state, calls } = setup([BUILT, PASS, bad, page(LINE), RIGHT]);
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[3]), /"npm run nowhere" is not a script/);
});

test("a page the judge finds wrong goes back to the writer with the reason, and a corrected page is merged", async () => {
  const { repo, config, state, calls } = setup([BUILT, PASS, WRITTEN, WRONG, page("\n### Changed\n\n- The greeting is new. 001-thing\n"), RIGHT]);
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[4]), /read your pages and found them wrong[\s\S]*It is not/);
  assert.match(readTicketLog(state.dir, "001-thing").find((line) => line.who === "judge, on the pages").reason, /It is not/);
  assert.equal(builders(calls()).length, 1);
  assert.match(onBranch(repo), /The greeting is new/);
});

test("after two wrong tries the ticket merges with the guide pages as they were", async () => {
  const { repo, config, state, calls } = setup([BUILT, PASS, WRITTEN, WRONG, page("\n### Changed\n\n- Still loud. 001-thing\n"), WRONG]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 6);
  assert.equal(builders(calls()).length, 1);
  assert.equal(onBranch(repo), changelog().trimEnd());
  assert.match(verdictFile(repo), /## A note on the guide pages[\s\S]*It is not/);
});

test("a writer that changes no guide page gets no second look", async () => {
  const nothing = { write: { [NOTE]: "# Documentation\n\n## For the owner\n\nAGENTS.md names a folder that is gone.\n" }, commit: true, noNotes: true };
  const { repo, config, state, calls } = setup([BUILT, PASS, nothing]);
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 3);
  assert.match(verdictFile(repo), /## From the documentation writer\n\nAGENTS\.md names a folder that is gone\./);
});

test("a ticket that is sent back to the builder twice starts the documentation writer once", async () => {
  const no = { result: "it crashes\n\nVERDICT: FAIL" };
  const fix = (n) => ({ write: { [`src/fix${n}.ts`]: "export const fix = 1;\n" }, commit: true });
  const { config, state, calls } = setup([BUILT, no, fix(1), no, fix(2), PASS, WRITTEN, RIGHT]);
  assert.equal(await runOnce({ ...config, maxAttempts: 3 }, state), "review");
  assert.equal(builders(calls()).length, 3);
  assert.equal(writers(calls()).length, 1);
});

test("a writer with no note is asked for it", async () => {
  const silent = { result: "nothing needed" };
  const { config, state, calls } = setup([BUILT, PASS, silent, WRITTEN, RIGHT]);
  assert.equal(await runOnce(config, state), "review");
  assert.match(promptOf(calls()[3]), /Your note is missing; write and commit it: docs\/work\/001-thing\/4-test\/documentation\.md/);
});

test("a writer stopped by the usage limit pauses the ticket, and it continues at the writer without building or judging again", async () => {
  const { config, state, calls } = setup([BUILT, PASS, LIMIT, WRITTEN, RIGHT]);
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(state.tickets["001-thing"].status, "resume");
  assert.match(state.tickets["001-thing"].finding, /documentation writer stopped at the account's limit/);
  state.setTicket("001-thing", { ...state.tickets["001-thing"], notBefore: undefined });
  assert.equal(await runOnce(config, state), "review");
  assert.equal(calls().length, 5);
  assert.equal(writers(calls()).length, 2);
});

test("a builder may not change the documentation check or its standard", async () => {
  const cheat = { write: { "scripts/docs-standard.json": "{}\n" }, commit: true };
  const { config, state } = setup([cheat]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.match(state.tickets["001-thing"].reason, /protected files: scripts\/docs-standard\.json/);
});

test("a project can replace the writer's personality with its own file", async () => {
  const { repo, config, state, calls } = setup([BUILT, PASS, WRITTEN, RIGHT]);
  mkdirSync(join(repo, "tickets/roles"), { recursive: true });
  writeFileSync(join(repo, "tickets/roles/docs-writer.md"), "---\nname: House writer\nmodel: opus\n---\nWrite like a pilot's checklist.\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "own writer");
  assert.equal(await runOnce(config, state), "review");
  const [writer] = writers(calls());
  assert.match(promptOf(writer), /Write like a pilot's checklist\./);
  assert.equal(modelOf(writer), "opus");
});

const GATE_ON_PAGES = "! grep -q 'greeting is louder' CHANGELOG.md";

function assertPageStopped({ repo, state }) {
  assert.equal(state.tickets["001-thing"].status, "blocked", state.tickets["001-thing"].reason);
  assert.match(state.tickets["001-thing"].reason, /then undone because a check failed there[\s\S]*The gates/);
  assert.doesNotMatch(git(repo, "show", "main:CHANGELOG.md"), /greeting is louder/);
  assert.equal(git(repo, "status", "--porcelain"), "");
}

test("a guide page the gates reject does not reach main when the machine merges by itself", async () => {
  const app = setup([BUILT, PASS, WRITTEN, RIGHT]);
  gated(app.repo);
  await runOnce({ ...app.config, gates: "sh gate.sh", autoMerge: true }, app.state);
  assertPageStopped(app);
});

test("a guide page the gates reject does not reach main when the owner says merge", async () => {
  const app = setup([BUILT, PASS, WRITTEN, RIGHT]);
  const config = { ...app.config, gates: "sh gate.sh" };
  gated(app.repo);
  assert.equal(await runOnce(config, app.state), "review");
  request(app.state.dir, "001-thing", "merge");
  await runOnce(config, app.state);
  assertPageStopped(app);
});

function gated(repo) {
  writeFileSync(join(repo, "gate.sh"), `${GATE_ON_PAGES}\n`);
  git(repo, "add", "gate.sh");
  git(repo, "commit", "-q", "-m", "a gate on the guide pages");
}

test("a guide page that is no record, such as the readme, is gated on the machine before it reaches main", async () => {
  const changed = readFileSync(join(OLD_PAGES, "README.md"), "utf8").replace("**Status:** a template.", "**Status:** a template. The greeting is louder.");
  const readme = { ...WRITTEN, write: { "README.md": changed, [NOTE]: "# Documentation\n" } };
  const app = setup([BUILT, PASS, readme, RIGHT]);
  writeFileSync(join(app.repo, "gate.sh"), "! grep -q 'greeting is louder' README.md\n");
  git(app.repo, "add", "gate.sh");
  git(app.repo, "commit", "-q", "-m", "a gate on the readme");
  await runOnce({ ...app.config, gates: "sh gate.sh", autoMerge: true }, app.state);
  assert.match(app.state.tickets["001-thing"].reason ?? "", /then undone because a check failed there/);
  assert.doesNotMatch(git(app.repo, "show", "main:README.md"), /greeting is louder/);
});
