import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { markMoved } from "../../sensors/lib/log.mjs";
import { ask } from "../../sensors/lib/notes.mjs";
import { inboxEntries } from "../../sensors/lib/tickets.mjs";
import { movePages, moveRecords } from "../lib/move.mjs";
import { runOnce, tidyUp } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const template = join(here, "../../template");
const ID = "001-thing";
const NOTE = `docs/work/${ID}/4-test/documentation.md`;
const PASS = { result: "looked fine\n\nVERDICT: PASS", session: "judge-1" };
const LOOK_OK = { result: "VERDICT: PASS" };
const LOOK_NO = { result: "The how-to is wrong.\n\nVERDICT: FAIL" };
const BUILT = { write: { "src/extra.ts": "export const extra = 1;\n" }, commit: true, session: "builder-1" };
const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };
const REPORT = { [NOTE]: "# Documentation\n" };
const TOLD = { [NOTE]: "# Documentation\n\n## For the foreman\n\nAGENTS.md names a folder that is gone.\n" };
const feature = (title, what = "It exports.", link = "None.") => `# ${title}\n\n## What it does\n\n${what}\n\n## Why\n\nSo that cards can be kept.\n\n## Files\n\n- \`src/main.ts\`\n\n## Links\n\n${link}\n`;
const map = (name) => `# Map\n\n- [${name}](features/${name}.md)\n`;
const readme = () => readFileSync(join(template, "README.md"), "utf8");

process.env.ACHENTIC_NOTES_LIMIT_MS = "60000";
after(() => delete process.env.ACHENTIC_NOTES);

const git = (repo, ...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const text = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);

function put(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function project(source = template) {
  const root = tempDir("pages-");
  const repo = join(root, "app");
  const notes = join(root, "disk", "Achentic");
  const home = join(root, "achentic", "app");
  mkdirSync(notes, { recursive: true });
  mkdirSync(home, { recursive: true });
  put(notes, "app/decisions.md", "# Decision log\n");
  cpSync(source, repo, { recursive: true, filter: (path) => !path.includes("node_modules") });
  process.env.ACHENTIC_NOTES = notes;
  const config = {
    repo,
    home,
    base: "main",
    gates: "true",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    docsModel: "haiku",
    merge: "local",
    autoMerge: true,
    sandbox: true,
    dailyCap: 5,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    notesPollMs: 50,
    treeSetup: "",
    log: () => {},
  };
  const commit = ({ moved = true } = {}) => {
    git(root, "init", "-q", "-b", "main", repo);
    git(repo, "config", "user.name", "test");
    git(repo, "config", "user.email", "test@localhost");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "init");
    if (moved) markMoved(repo);
  };
  return { root, repo, notes, home, config, commit, note: (path) => text(join(notes, "app", path)) };
}

function world(plan, ticket = "# Export\n\nIn one sentence: Cards can be exported.\nChange: new\nFeature: Export cards\n") {
  const at = project();
  put(at.repo, `tickets/ready/${ID}.md`, ticket);
  at.commit();
  const planFile = join(at.root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan(at)));
  process.env.FAKE_PLAN = planFile;
  const calls = () => (text(`${planFile}.calls`) ?? "").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return { ...at, calls, state: openState(at.home) };
}

const inbox = (at) => readdirSync(join(at.home, "inbox")).map((name) => text(join(at.home, "inbox", name))).join("\n");
const drafted = (at, files) => Object.fromEntries(Object.entries(files).map(([path, content]) => [join(at.notes, "app/drafts", ID, "new", path), content]));
const after_ = (args, flag) => args[args.indexOf(flag) + 1];
const added = (args) => args.slice(args.indexOf("--add-dir") + 1, args.indexOf("--output-format"));
const settingsOf = (args) => JSON.parse(after_(args, "--settings"));

test("a new project has its instructions, its pointer and no other page, and its page check passes", () => {
  const at = project();
  at.commit();
  assert.deepEqual(git(at.repo, "ls-files", "*.md").split("\n").filter((path) => !path.startsWith("tickets/")), ["AGENTS.md", "CLAUDE.md", "README.md"]);
  assert.equal(text(join(at.repo, "CLAUDE.md")), "@AGENTS.md\n");
  assert.match(text(join(at.repo, "AGENTS.md")), /ACHENTIC_NOTES/);
  assert.doesNotMatch(text(join(at.repo, "AGENTS.md")), /owner's standing rules/i);
  put(at.repo, "docs/ADR.md", "# Decision log\n");
  const outcome = spawnSync("node", ["scripts/check-docs.mjs"], { cwd: at.repo, encoding: "utf8" });
  assert.equal(outcome.status, 0, outcome.stderr);
  put(at.repo, "AGENTS.md", `${text(join(at.repo, "AGENTS.md"))}${"- more\n".repeat(200)}`);
  assert.match(spawnSync("node", ["scripts/check-docs.mjs"], { cwd: at.repo, encoding: "utf8" }).stderr, /AGENTS\.md:200: has \d+ lines; the limit is 200/);
});

test("the notes check refuses a missing part, a dead link, a gone file and a long page", () => {
  const at = project();
  const folder = join(at.root, "draft");
  const check = () => spawnSync("node", ["scripts/check-docs.mjs", "--notes", folder], { cwd: at.repo, encoding: "utf8" });
  put(folder, "features/export.md", feature("Export"));
  put(folder, "architecture.md", "# Map\n\n- [Export](features/export.md)\n");
  put(folder, "runbook.md", "# Runbook\n\n```sh check\ntest -f package.json\n```\n");
  assert.equal(check().status, 0, check().stderr);
  const refused = (page, content, why) => {
    const before = text(join(folder, page));
    put(folder, page, content);
    assert.match(check().stderr, why);
    put(folder, page, before);
  };
  const full = feature("Export");
  for (const [section, body] of [["What it does", "It exports."], ["Why", "So that cards can be kept."], ["Links", "None."]])
    refused("features/export.md", full.replace(body, ""), new RegExp(`section "${section}" is empty`));
  refused("features/export.md", full.replace("`src/main.ts`", "`src/main.ts` and `src/gone.ts`"), /names the file src\/gone\.ts, which is gone/);
  refused("features/export.md", full.replace("`src/main.ts`", "`src/main.ts` and src/gone2.ts"), /put src\/gone2\.ts in backticks/);
  refused("features/export.md", full.replace("- `src/main.ts`", "- `src/main.ts`\n- src/gone3.ts"), /start each line under Files with a path in backticks/);
  refused("architecture.md", "# Map\n\nNothing here.\n", /does not link to features\/export\.md/);
  assert.equal(check().status, 0, check().stderr);
  put(folder, "features/export.md", feature("Export", "It exports.", "[Gone](gone.md)").replace("src/main.ts", "src/gone.ts").replace("## Why", "## Because"));
  put(folder, "features/long.md", `${feature("Long")}${"- x\n".repeat(60)}`);
  put(folder, "architecture.md", `# Map\n${"\n- x".repeat(100)}\n`);
  const said = check().stderr;
  assert.equal(check().status, 1);
  assert.match(said, /section "Why" is missing/);
  assert.match(said, /link to gone\.md goes nowhere/);
  assert.match(said, /names the file src\/gone\.ts, which is gone/);
  assert.match(said, /features\/long\.md:60: has \d+ lines/);
  assert.match(said, /architecture\.md:100: has \d+ lines/);
  put(folder, "Export.md", "# Export\n");
  assert.match(check().stderr, /Export\.md:1: is not a note page/);
});

test("a note may name a file that another ticket merged after this branch began", () => {
  const at = project();
  at.commit();
  const folder = join(at.root, "draft");
  put(folder, "features/other.md", feature("Other").replace("src/main.ts", "src/theirs.ts"));
  put(folder, "architecture.md", map("other"));
  git(at.repo, "switch", "-q", "-c", "agent/mine");
  git(at.repo, "switch", "-q", "main");
  put(at.repo, "src/theirs.ts", "export const theirs = 1;\n");
  git(at.repo, "add", "-A");
  git(at.repo, "commit", "-q", "-m", "theirs");
  git(at.repo, "switch", "-q", "agent/mine");
  const check = (...more) => spawnSync("node", ["scripts/check-docs.mjs", "--notes", folder, ...more], { cwd: at.repo, encoding: "utf8" }).status;
  assert.equal(check(), 1);
  assert.equal(check("--base", "main"), 0);
});

test("a new feature gets a note and a how-to after the judge's yes, and the note counts at the merge", async () => {
  const how = `${readme().replace("It prints `Hello, world`.", "It prints `Hello, world`.\n\n### Export your cards\n\nPress Export.")}`;
  const at = world((w) => [
    BUILT,
    PASS,
    { write: { "README.md": how, ...TOLD, ...drafted(w, { "features/Export-cards.md": feature("Export cards"), "architecture.md": map("Export-cards") }) }, commit: true, noNotes: true, session: "writer-1" },
    LOOK_OK,
  ]);
  put(at.notes, "app/features/Export-cards.md", "# Export cards\n");
  assert.equal(await runOnce(at.config, at.state), "merged");
  await tidyUp(at.config, at.state);

  assert.equal(at.note("features/Export-cards.md"), feature("Export cards"));
  assert.equal(existsSync(join(at.notes, "app/drafts", ID)), false);
  assert.match(text(join(at.repo, "README.md")), /Export your cards/);

  const [builder, judge, writer, look] = at.calls();
  const folder = join(at.notes, "app");
  for (const call of [builder, judge]) {
    assert.match(after_(call, "-p"), new RegExp(`${folder}/architecture\\.md, ${folder}/features/Export-cards\\.md`));
    assert.match(after_(call, "--append-system-prompt"), /Rules for every project/);
    assert.ok(added(call).includes(folder));
    assert.ok(settingsOf(call).sandbox.filesystem.denyWrite.includes(at.notes));
    assert.ok(settingsOf(call).permissions.deny.includes(`Edit(/${at.notes}/**)`));
    assert.ok(!settingsOf(call).sandbox.filesystem.allowWrite.some((path) => path.startsWith(at.notes)));
  }
  const draft = join(at.notes, "app/drafts", ID, "new");
  assert.match(after_(writer, "-p"), /looked fine/);
  assert.ok(added(writer).includes(draft));
  assert.ok(settingsOf(writer).sandbox.filesystem.allowWrite.includes(draft));
  assert.deepEqual(settingsOf(writer).sandbox.filesystem.denyWrite, []);
  assert.equal(after_(look, "--resume"), "judge-1");
  assert.match(after_(judge, "-p"), /pages are not written yet[\s\S]*CHECK docs: N\/A/);
  assert.doesNotMatch(after_(judge, "-p"), /updated the documentation after the build/);
  assert.match(text(join(at.home, "inbox", `${ID}-pages-1.md`)), /Asked by: agent 001-thing[\s\S]*names a folder that is gone/);
});

test("a ticket that changes nothing that matters changes no page, and reads what its list names", async () => {
  const at = world(() => [BUILT, PASS, { write: REPORT, commit: true, noNotes: true }, LOOK_OK], "# New colour\n\n## Read first\n- `features/screens.md`, for the colours\n- src/main.ts\n");
  assert.equal(await runOnce(at.config, at.state), "merged");
  await tidyUp(at.config, at.state);
  assert.equal(existsSync(join(at.notes, "app/features")), false);
  assert.equal(git(at.repo, "show", "main:README.md"), readme().trim());
  assert.match(after_(at.calls()[0], "-p"), new RegExp(`${at.notes}/app/features/screens\\.md, src/main\\.ts`));
});

test("pages that are wrong twice are left out, the code still merges, and a note is left that files no ticket", async () => {
  const wrong = { write: { ...REPORT, "README.md": `${readme()}\nWrong.\n` }, commit: true, noNotes: true, session: "writer-1" };
  const at = world(() => [BUILT, PASS, wrong, LOOK_NO, { result: "again" }, LOOK_NO]);
  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.equal(git(at.repo, "show", "main:README.md"), readme().trim());
  assert.match(text(join(at.home, "inbox", `${ID}-pages-1.md`)), /^Asked by: agent 001-thing\nSeen: .*[\s\S]*The how-to is wrong/);
  assert.deepEqual(inboxEntries(at.home), []);
});

test("two drafts of one note keep both changes, and the same sentence is reported", async () => {
  const at = project();
  const lines = (first, last) => `# A\n\n${first}\n\nb\n\nc\n\n${last}\n`;
  put(at.notes, "app/features/a.md", lines("one", "two"));
  const draft = async (id, content) => writeFileSync(join((await ask(at.home, { op: "draft", draft: id })).dir, "features/a.md"), content);
  await draft("t1", lines("ONE", "two"));
  await draft("t2", lines("one", "TWO"));
  await draft("t3", lines("uno", "two"));
  for (const id of ["t1", "t2"]) await ask(at.home, { op: "save", draft: id, message: id });
  assert.equal(at.note("features/a.md"), lines("ONE", "TWO"));
  assert.deepEqual((await ask(at.home, { op: "rebase", draft: "t3" })).conflicts, ["features/a.md"]);
});

test("a sentence another ticket changed meanwhile is written again from the newest note", async () => {
  const path = "features/Export-cards.md";
  const at = world((w) => [
    BUILT,
    PASS,
    { write: { ...REPORT, ...drafted(w, { [path]: feature("Export cards", "It exports to a file."), "architecture.md": map("Export-cards") }), [join(w.notes, "app", path)]: feature("Export cards", "It exports cards and decks.") }, commit: true, noNotes: true },
    LOOK_OK,
    { write: { [NOTE]: "# Documentation\n\nAgain.\n", ...drafted(w, { [path]: feature("Export cards", "It exports cards and decks to a file.") }) }, commit: true, noNotes: true },
    LOOK_OK,
  ]);
  put(at.notes, `app/${path}`, feature("Export cards"));
  assert.equal(await runOnce(at.config, at.state), "merged");
  await tidyUp(at.config, at.state);
  assert.equal(at.note(path), feature("Export cards", "It exports cards and decks to a file."));
  assert.equal(at.note("architecture.md"), map("Export-cards"));
  assert.match(after_(at.calls()[4], "-p"), /another ticket changed the same sentence in: features\/Export-cards\.md[\s\S]*It exports to a file\./);
});

test("in the sandbox a builder cannot write in the notes folder, and the writer can write its draft", async () => {
  const live = (w) => join(w.notes, "app/features/mine.md");
  const draft = (w) => join(w.notes, "app/drafts", ID, "new", "features/Export-cards.md");
  const at = world((w) => [{ ...BUILT, tries: [live(w), draft(w)] }, PASS, { write: REPORT, tries: [draft(w)], commit: true, noNotes: true }, LOOK_OK]);
  await runOnce({ ...at.config, writable: [dirname(at.notes)] }, at.state);
  const tried = text(join(at.root, "plan.json.tries")).trim().split("\n").map((line) => JSON.parse(line)[1]);
  assert.deepEqual(tried, ["refused", "refused", "written"]);
  assert.equal(at.note("features/mine.md"), undefined);
});

test("a judge that changes the repository while it looks at the pages voids its verdict", async () => {
  const evil = { write: { "src/evil.ts": "export const evil = 1;\n" }, commit: true, noNotes: true, result: "VERDICT: PASS" };
  const at = world(() => [BUILT, PASS, { write: REPORT, commit: true, noNotes: true }, evil]);
  assert.equal(await runOnce(at.config, at.state), "blocked");
  assert.match(at.state.tickets[ID].reason, /Verifier changed the repository/);
  assert.equal(git(at.repo, "ls-tree", "-r", "--name-only", "main", "src/evil.ts"), "");
});

test("a failed rewrite keeps the earlier note for the foreman and says what was merged", async () => {
  const path = "features/Export-cards.md";
  const at = world((w) => [
    BUILT,
    PASS,
    { write: { ...TOLD, ...drafted(w, { [path]: feature("Export cards", "It exports to a file."), "architecture.md": map("Export-cards") }), [join(w.notes, "app", path)]: feature("Export cards", "It exports cards and decks.") }, commit: true, noNotes: true },
    LOOK_OK,
    { write: { [NOTE]: "# Documentation\n\nAgain.\n" }, commit: true, noNotes: true },
    LOOK_NO,
    { result: "again" },
    LOOK_NO,
  ]);
  put(at.notes, `app/${path}`, feature("Export cards"));
  assert.equal(await runOnce(at.config, at.state), "merged");
  const notes = inbox(at);
  assert.match(notes, /names a folder that is gone/);
  assert.match(notes, /both texts[\s\S]*features\/Export-cards\.md/i);
  assert.doesNotMatch(notes, /Merged without new pages/);
});

test("a documentation writer whose run fails does not hold back code the judge passed", async () => {
  const at = world(() => [BUILT, PASS, { result: "boom", error: true }]);
  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.match(inbox(at), /Merged without new pages[\s\S]*boom/);
});

const resume = (at) => {
  at.state.setTicket(ID, { ...at.state.tickets[ID], notBefore: undefined });
  return runOnce(at.config, at.state);
};
const REJECTED = { write: { ...REPORT, "README.md": `${readme()}\nWrong.\n` }, commit: true, noNotes: true };

for (const [name, later, notes] of [
  ["the writer then changes nothing", [{ write: { [NOTE]: "# Documentation\n\nAgain.\n" }, commit: true, noNotes: true }, LOOK_OK], false],
  ["both later tries are rejected", [{ write: { [NOTE]: "# Documentation\n\nAgain.\n" }, commit: true, noNotes: true }, LOOK_NO, { result: "again" }, LOOK_NO], true],
]) {
  test(`README text the judge rejected never merges after a usage limit, when ${name}`, async () => {
    const at = world(() => [BUILT, PASS, REJECTED, LOOK_NO, LIMIT, PASS, ...later]);
    assert.equal(await runOnce(at.config, at.state), "paused");
    assert.equal(await resume(at), "merged");
    assert.equal(git(at.repo, "show", "main:README.md"), readme().trim());
    assert.equal(existsSync(join(at.home, "inbox")) && /merges without them/.test(inbox(at)), notes);
  });
}

test("a notes folder that leaves during a rewrite pauses the ticket, and the unjudged rewrite never counts", async () => {
  const path = "features/Export-cards.md";
  const at = world((w) => [
    BUILT,
    PASS,
    { write: { ...REPORT, ...drafted(w, { [path]: feature("Export cards", "It exports to a file."), "architecture.md": map("Export-cards") }), [join(w.notes, "app", path)]: feature("Export cards", "It exports cards and decks.") }, commit: true, noNotes: true },
    LOOK_OK,
    { write: { "README.md": `${readme()}\nWrong.\n`, [NOTE]: "# Documentation\n\nAgain.\n" }, commit: true, noNotes: true, rename: [w.notes, `${w.notes}.away`] },
    PASS,
    { write: { [NOTE]: "# Documentation\n\nThird.\n" }, commit: true, noNotes: true },
    LOOK_OK,
  ]);
  put(at.notes, `app/${path}`, feature("Export cards"));
  const running = runOnce(at.config, at.state);
  while (at.state.tickets[ID]?.status !== "resume") await sleep(50);
  assert.equal(git(at.repo, "show", "main:README.md"), readme().trim());
  assert.doesNotMatch(git(at.repo, "show", "agent/001-thing:README.md"), /Wrong/);
  renameSync(`${at.notes}.away`, at.notes);
  await running;
  if (at.state.tickets[ID].status === "resume") await resume(at);
  assert.equal(at.state.tickets[ID].status, "merged");
  assert.equal(git(at.repo, "show", "main:README.md"), readme().trim());
  assert.doesNotMatch(at.note(path), /to a file/);
});

test("a ticket that touches AGENTS.md is stopped, and the draft of a dropped ticket goes", async () => {
  const at = world(() => [{ write: { "AGENTS.md": "# Changed\n" }, commit: true }]);
  await ask(at.home, { op: "draft", draft: "002-gone" });
  assert.equal(await runOnce(at.config, at.state), "blocked");
  assert.match(at.state.tickets[ID].reason, /protected files: AGENTS\.md/);
  await tidyUp(at.config, at.state);
  assert.deepEqual((await ask(at.home, { op: "drafts" })).ids, []);
});

test("the example app moves to the new pages: every change is shown first, and yes applies it", async () => {
  const at = project(join(here, "../../examples/tiny-notes"));
  put(at.repo, "docs/how.md", "# How\n\nOld words.\n");
  put(at.repo, "docs/pic.svg", "<svg/>\n");
  at.commit({ moved: false });
  rmSync(join(at.notes, "app"), { recursive: true });
  const records = await moveRecords(at.config, openState(at.home), { yes: true });
  assert.ok(records.includes("remove docs/verdicts/verdict-003.md"), records.join("\n"));
  assert.match(at.note("decisions.md"), /^## 003[\s\S]*/m);
  assert.equal(git(at.repo, "ls-files", "docs/verdicts"), "");
  const page = `# tiny-notes\n\nA small notes app.\n\n**Status:** an example.\n\n## Why\n\nTo try things.\n\n## Requirements\n\nNode 22.\n\n## Install\n\nNothing to install.\n\n## Usage\n\nStart it and write a note.\n\n## Development\n\nRun the gates.\n\n## License\n\nPrivate.\n`;
  const agents = readFileSync(join(template, "AGENTS.md"), "utf8");
  const draft = join(at.notes, "app/drafts/first-pages/new");
  const planFile = join(at.root, "plan.json");
  writeFileSync(planFile, JSON.stringify([{ write: { "README.md": page, "AGENTS.md": agents, [join(draft, "features/notes.md")]: feature("Notes").replace("src/main.ts", "server.js"), [join(draft, "architecture.md")]: map("notes") } }]));
  process.env.FAKE_PLAN = planFile;
  const state = openState(at.home);

  const shown = (await movePages(at.config, state, { yes: false })).join("\n");
  assert.match(shown, /docs\/how\.md/);
  assert.match(shown, /remove docs\/pic\.svg/);
  assert.match(shown, /\+@AGENTS\.md/);
  assert.match(shown, /new note features\/notes\.md/);
  assert.equal(at.note("features/notes.md"), undefined);
  assert.equal(git(at.repo, "ls-files", "docs/how.md"), "docs/how.md");

  await movePages(at.config, state, { yes: true });
  assert.match(at.note("features/notes.md"), /server\.js/);
  assert.equal(git(at.repo, "ls-files", "docs"), "");
  assert.equal(text(join(at.repo, "CLAUDE.md")), "@AGENTS.md\n");
});
