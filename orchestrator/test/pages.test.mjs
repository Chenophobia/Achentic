import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { markMoved } from "../../sensors/lib/log.mjs";
import { ask } from "../../sensors/lib/notes.mjs";
import { inboxEntries } from "../../sensors/lib/tickets.mjs";
import { resume as sendWith } from "../lib/decisions.mjs";
import { movePages, moveRecords } from "../lib/move.mjs";
import { pause, resume as unpause } from "../lib/order.mjs";
import { recover, runOnce, tidyUp } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { passing } from "./passing.mjs";
import { newProject, PROJECT, STANDARD_HOME } from "./project.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ID = "001-thing";
const NOTE = `docs/work/${ID}/4-test/documentation.md`;
const PASS = { result: passing("looked fine"), session: "judge-1" };
const LOOK_OK = { result: "PAGES: PASS" };
const LOOK_NO = { result: "The how-to is wrong.\n\nPAGES: FAIL" };
const BUILT = { write: { "src/extra.ts": "export const extra = 1;\n" }, commit: true, session: "builder-1" };
const LIMIT = { result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };
const REPORT = { [NOTE]: "# Documentation\n" };
const TOLD = { [NOTE]: "# Documentation\n\n## For the owner\n\nAGENTS.md names a folder that is gone.\n" };
const feature = (title, what = "It exports.", link = "None.") => `# ${title}\n\n## What it does\n\n${what}\n\n## Why\n\nSo that cards can be kept.\n\n## Files\n\n- \`src/main.ts\`\n\n## Links\n\n${link}\n`;
const map = (name) => `# Map\n\n- [${name}](features/${name}.md)\n`;
const readme = () => readFileSync(join(PROJECT, "README.md"), "utf8");

process.env.ACHENTIC_NOTES_LIMIT_MS = "60000";
after(() => delete process.env.ACHENTIC_NOTES);

const git = (repo, ...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const text = (file) => (existsSync(file) ? readFileSync(file, "utf8") : undefined);

function put(root, path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function project(fill = newProject) {
  const root = tempDir("pages-");
  const repo = join(root, "app");
  const notes = join(root, "disk", "Achentic");
  const home = join(root, "achentic", "app");
  mkdirSync(notes, { recursive: true });
  mkdirSync(home, { recursive: true });
  put(notes, "app/decisions.md", "# Decision log\n");
  fill(repo);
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
    pauseMs: 60_000,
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
const under = (at, id, files) => Object.fromEntries(Object.entries(files).map(([path, content]) => [join(at.home, "notes-drafts", id, "new", path), content]));
const inbox_ = (at) => (existsSync(join(at.home, "inbox")) ? inbox(at) : "");
const drafted = (at, files) => ({ next: under(at, `${ID}.next`, files) });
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
  const sized = (lines) => {
    const full = feature("Long");
    put(folder, "features/export.md", full + "- x\n".repeat(lines - full.split("\n").length + 1));
    return check().stderr;
  };
  put(folder, "architecture.md", "# Map\n\n- [Export](features/export.md)\n");
  rmSync(join(folder, "features/long.md"));
  assert.doesNotMatch(sized(60), /export\.md:\d+: has/);
  assert.match(sized(61), /export\.md:60: has 61 lines/);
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
    { write: { "README.md": how, ...TOLD, ...drafted(w, { "features/Export-cards.md": feature("Export cards"), "architecture.md": map("Export-cards") }).next }, commit: true, noNotes: true, session: "writer-1" },
    LOOK_OK,
  ]);
  put(at.notes, "app/features/Export-cards.md", "# Export cards\n");
  assert.equal(await runOnce(at.config, at.state), "merged");
  await tidyUp(at.config, at.state);

  assert.equal(at.note("features/Export-cards.md"), feature("Export cards"));
  assert.equal(existsSync(join(at.home, "notes-drafts", ID)), false);
  assert.match(text(join(at.repo, "README.md")), /Export your cards/);

  const [builder, judge, writer, look] = at.calls();
  const folder = join(at.home, "notes-copy");
  for (const call of at.calls()) assert.ok(!`${after_(call, "-p")} ${added(call)}`.includes(at.notes), "no agent is sent to the notes folder itself, macOS would stop it there");
  for (const call of [builder, judge]) {
    assert.match(after_(call, "-p"), new RegExp(`${folder}/architecture\\.md, ${folder}/features/Export-cards\\.md`));
    assert.match(after_(call, "--append-system-prompt"), /Rules for every project/);
    assert.ok(added(call).includes(folder));
    assert.ok(settingsOf(call).sandbox.filesystem.denyWrite.includes(folder));
    assert.ok(settingsOf(call).permissions.deny.includes(`Edit(/${folder}/**)`));
    assert.ok(!settingsOf(call).sandbox.filesystem.allowWrite.some((path) => path.startsWith(folder)));
  }
  const draft = join(at.home, "notes-drafts", `${ID}.next`, "new");
  assert.match(after_(writer, "-p"), /looked fine/);
  assert.ok(added(writer).includes(draft));
  assert.ok(settingsOf(writer).sandbox.filesystem.allowWrite.includes(draft));
  assert.deepEqual(settingsOf(writer).sandbox.filesystem.denyWrite, []);
  assert.equal(after_(look, "--resume"), "judge-1");
  assert.match(after_(judge, "-p"), /corrects the guide pages after your PASS/);
  assert.match(after_(look, "-p"), /drafts for the agents/);
  assert.match(text(join(at.home, "inbox", `${ID}-pages-1.md`)), /Asked by: agent 001-thing[\s\S]*names a folder that is gone/);
});

test("the copy for the agents follows the notes folder, and the last one is used while the folder is away", async () => {
  const at = project();
  const copied = (path) => text(join(at.home, "notes-copy", path));
  const copy = () => ask(at.home, { op: "copy", to: join(at.home, "notes-copy") });
  put(at.notes, "app/architecture.md", "# Map\n");
  put(at.notes, "app/features/a.md", "one");
  await copy();
  assert.deepEqual([copied("architecture.md"), copied("features/a.md"), copied("decisions.md")], ["# Map\n", "one", "# Decision log\n"]);

  put(at.notes, "app/architecture.md", "# New map\n");
  rmSync(join(at.notes, "app/features/a.md"));
  await copy();
  assert.deepEqual([copied("architecture.md"), copied("features/a.md")], ["# New map\n", undefined]);

  rmSync(at.notes, { recursive: true });
  assert.equal((await copy()).away, "unreadable");
  assert.equal(copied("architecture.md"), "# New map\n");
});

test("a ticket that changes nothing that matters changes no page, and reads what its list names", async () => {
  const at = world(() => [BUILT, PASS, { write: REPORT, commit: true, noNotes: true }, LOOK_OK], "# New colour\n\n## Read first\n- `features/screens.md`, for the colours\n- src/main.ts\n");
  assert.equal(await runOnce(at.config, at.state), "merged");
  await tidyUp(at.config, at.state);
  assert.equal(existsSync(join(at.notes, "app/features")), false);
  assert.equal(git(at.repo, "show", "main:README.md"), readme().trim());
  assert.match(after_(at.calls()[0], "-p"), new RegExp(`${at.home}/notes-copy/features/screens\\.md, src/main\\.ts`));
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
  assert.deepEqual((await ask(at.home, { op: "save", draft: "t3", message: "t3" })).clash, ["features/a.md"]);
});

test("in the sandbox a builder cannot write in the notes folder, and the writer can write its draft", async () => {
  const live = (w) => join(w.notes, "app/features/mine.md");
  const draft = (w) => join(w.home, "notes-drafts", `${ID}.next`, "new", "features/Export-cards.md");
  const at = world((w) => [{ ...BUILT, tries: [live(w), draft(w)] }, PASS, { write: REPORT, tries: [draft(w)], commit: true, noNotes: true }, LOOK_OK]);
  await runOnce({ ...at.config, writable: [dirname(at.notes)] }, at.state);
  const tried = text(join(at.root, "plan.json.tries")).trim().split("\n").map((line) => JSON.parse(line)[1]);
  assert.deepEqual(tried, ["refused", "refused", "written"]);
  assert.equal(at.note("features/mine.md"), undefined);
});

const PAGE = "features/Export-cards.md";
const REPORTED = (word) => ({ [NOTE]: `# Documentation\n\n${word}\n` });
const WRONG = `${readme()}\nWrong.\n`;
const REJECTED = { write: { ...REPORTED("first"), "README.md": WRONG }, commit: true, noNotes: true };
const AGAIN = { write: REPORTED("again"), commit: true, noNotes: true };
const EVIL = { write: { "src/evil.ts": "export const evil = 1;\n" }, commit: true, noNotes: true, result: "PAGES: PASS" };
const FIXED = { write: { "src/extra.ts": "export const extra = 2;\n" }, commit: true, session: "builder-1" };
const THEIRS = feature("Export cards", "It exports cards and decks.");
const MINE = feature("Export cards", "It exports to a file.");
const seeded = (at) => {
  put(at.notes, `app/${PAGE}`, feature("Export cards"));
  put(at.notes, "app/architecture.md", map("Export-cards"));
};
const clashing = (w) => ({ write: { ...REPORTED("mine"), ...drafted(w, { [PAGE]: MINE, "features/Other.md": feature("Other"), "architecture.md": `${map("Export-cards")}- [Other](features/Other.md)\n` }).next, [join(w.notes, "app", PAGE)]: THEIRS }, commit: true, noNotes: true });
const branchReadme = (at) => git(at.repo, "show", `agent/${ID}:README.md`);
const builtBy = (at) => at.calls().filter((call) => call.includes("acceptEdits") && /Implement the ticket|SENTBACK/.test(after_(call, "-p")));
const held = (at) => at.state.tickets[ID];
const resume = (at) => {
  at.state.setTicket(ID, { ...held(at), notBefore: undefined });
  return runOnce(at.config, at.state);
};
const code = (at) => git(at.repo, "show", "main:src/extra.ts");

function untouched(at) {
  assert.equal(git(at.repo, "show", "main:README.md"), readme().trim());
  assert.equal(git(at.repo, "ls-tree", "-r", "--name-only", "main", "src/evil.ts"), "");
}

for (const [name, steps] of [
  ["the writer hits the usage limit", [LIMIT]],
  ["the writer hits the usage limit after a rejected try", [REJECTED, LOOK_NO, LIMIT]],
  ["the judge hits the usage limit at its look", [REJECTED, LIMIT]],
]) {
  test(`when ${name}, the pages are taken back and only the writer goes on`, async () => {
    const at = world(() => [BUILT, PASS, ...steps, AGAIN]);
    assert.equal(await runOnce(at.config, at.state), "paused");
    assert.equal(branchReadme(at), readme().trim());
    assert.equal(await resume(at), "merged");
    assert.equal(builtBy(at).length, 1);
    untouched(at);
  });

  test(`when ${name}, retry --keep --note reaches the builder and main gets the new code`, async () => {
    const at = world(() => [BUILT, PASS, ...steps, FIXED, PASS, AGAIN]);
    assert.equal(await runOnce(at.config, at.state), "paused");
    sendWith(at.config, at.state, ID, "SENTBACK make extra 2");
    assert.equal(await runOnce(at.config, at.state), "merged");
    assert.match(after_(builtBy(at)[1], "-p"), /SENTBACK make extra 2/);
    assert.equal(code(at), "export const extra = 2;");
    untouched(at);
  });
}

for (const [name, steps] of [
  ["the judge changes the repository at its look", [REJECTED, EVIL]],
  ["the writer's run fails twice", [{ result: "boom", error: true }, { result: "boom", error: true }]],
  ["the pages are rejected twice", [REJECTED, LOOK_NO, AGAIN, LOOK_NO]],
]) {
  test(`when ${name}, the code merges without the new pages and a note says so`, async () => {
    const at = world(() => [BUILT, PASS, ...steps]);
    assert.equal(await runOnce(at.config, at.state), "merged");
    assert.match(inbox(at), /Merged without new pages/);
    assert.deepEqual(inboxEntries(at.home), []);
    untouched(at);
  });
}

test("when the owner pauses the ticket, the pages are taken back and the writer goes on after Resume", async () => {
  const at = world(() => [BUILT, PASS, { ...REJECTED, until: "go" }, AGAIN]);
  put(at.home, "repo", at.repo);
  const running = runOnce(at.config, at.state);
  for (let look = 0; at.calls().length < 3 && look < 400; look += 1) await sleep(50);
  pause(dirname(at.home), ["app/001-thing"]);
  writeFileSync(join(at.root, "go"), "");
  assert.equal(await running, "held");
  assert.equal(branchReadme(at), readme().trim());
  unpause(dirname(at.home), ["app/001-thing"]);
  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.equal(builtBy(at).length, 1);
  untouched(at);
});

test("when a run dies while the writer works, recovery takes the pages back, and retry reaches the builder", async () => {
  const at = world(() => [BUILT, PASS, LIMIT, FIXED, PASS, AGAIN]);
  assert.equal(await runOnce(at.config, at.state), "paused");
  const { judged, branch } = held(at);
  git(at.repo, "switch", "-q", branch);
  put(at.repo, "README.md", WRONG);
  git(at.repo, "commit", "-q", "-a", "-m", "unjudged pages");
  put(at.repo, "README.md", `${WRONG}half\n`);
  at.state.setTicket(ID, held(at), { run: 999_999, branch, judged, attempts: 0 });
  await recover(at.config, at.state);
  git(at.repo, "switch", "-q", "main");
  assert.equal(branchReadme(at), readme().trim());
  sendWith(at.config, at.state, ID, "SENTBACK make extra 2");
  assert.equal(await runOnce(at.config, at.state), "merged");
  assert.equal(code(at), "export const extra = 2;");
  untouched(at);
});

const BOTH = feature("Export cards", "It exports cards and decks to a file.");
const THIRD = { write: REPORTED("third"), commit: true, noNotes: true };
const later = (w, content) => ({ write: under(w, `${ID}.next`, { [PAGE]: content }) });
const merged = async (at) => {
  assert.equal(await runOnce(at.config, at.state), "merged");
  await tidyUp(at.config, at.state);
};

test("a sentence another ticket changed before the save is written again from the newest note", async () => {
  const at = world((w) => [BUILT, PASS, clashing(w), LOOK_OK, later(w, BOTH)]);
  seeded(at);
  await merged(at);
  assert.equal(at.note(PAGE), BOTH);
  assert.equal(at.note("features/Other.md"), feature("Other"));
  assert.match(after_(at.calls()[4], "-p"), /another ticket changed the same sentence in: features\/Export-cards\.md[\s\S]*It exports to a file\./i);
  assert.equal(git(at.repo, "worktree", "list").split("\n").length, 1);
});

const AGAIN_THEIRS = feature("Export cards", "It exports cards, decks and sets.");
const ALL = feature("Export cards", "It exports cards, decks and sets to a file.");
const meanwhile = (w) => ({ write: { ...later(w, BOTH).write, [join(w.notes, "app", PAGE)]: AGAIN_THEIRS } });
const finished = (at) => {
  assert.match(at.note("decisions.md"), /^## 001-thing: /m);
  assert.match(at.note("tickets/001-thing.md"), /# /);
};

test("a note that changes again during the rewrite keeps the record until it is saved", async () => {
  const at = world((w) => [BUILT, PASS, clashing(w), LOOK_OK, meanwhile(w), later(w, ALL)]);
  seeded(at);
  await merged(at);
  finished(at);
  assert.equal(at.note(PAGE), ALL);
  assert.equal(at.note("features/Other.md"), feature("Other"));
});

test("a rewrite that fails twice keeps both texts and says so", async () => {
  const at = world((w) => [BUILT, PASS, clashing(w), LOOK_OK, { result: "boom", error: true }, { result: "boom", error: true }]);
  seeded(at);
  await merged(at);
  assert.match(at.note(PAGE), /cards and decks[\s\S]*to a file|to a file[\s\S]*cards and decks/);
  assert.match(inbox(at), /both texts[\s\S]*features\/Export-cards\.md/i);
});

test("a rewrite that hits the usage limit waits, and is written at the next run", async () => {
  const at = world((w) => [BUILT, PASS, clashing(w), LOOK_OK, LIMIT, later(w, BOTH)]);
  seeded(at);
  await merged(at);
  assert.equal(at.note(PAGE), BOTH);
  assert.equal(at.calls().filter((call) => /changed the same sentence/.test(after_(call, "-p"))).length, 2);
  assert.doesNotMatch(inbox_(at), /both texts/);
});

for (const [name, theirs] of [["the other ticket brought code", "src/theirs.ts"], ["the other ticket brought a page", "README.md"]]) {
  test(`accepted notes count when ${name} before the merge`, async () => {
    const at = world((w) => [
      BUILT,
      PASS,
      { write: { ...REPORT, ...drafted(w, { [PAGE]: MINE, "architecture.md": map("Export-cards") }).next }, commit: true, noNotes: true },
      { ...LOOK_OK, theirs: [w.repo, theirs, theirs === "README.md" ? `${readme()}\n` : "export const theirs = 1;\n"] },
      PASS,
    ]);
    await merged(at);
    assert.equal(git(at.repo, "ls-tree", "--name-only", "main", theirs), theirs);
    assert.equal(at.note(PAGE), MINE);
    assert.equal(at.note("architecture.md"), map("Export-cards"));
  });
}

test("a breaking ticket built while the folder is away gets its notes when it is back", async () => {
  const at = world((w) => [
    { ...BUILT, rename: [w.notes, `${w.notes}.away`] },
    PASS,
    { write: REPORT, commit: true, noNotes: true },
    { write: under(w, `${ID}.next`, { [PAGE]: MINE, "architecture.md": map("Export-cards") }) },
  ], "# Fix export\n\nBreaking: yes\nFeature: Export cards\n");
  assert.equal(await runOnce(at.config, at.state), "merged");
  renameSync(`${at.notes}.away`, at.notes);
  await tidyUp(at.config, at.state);
  assert.equal(at.note(PAGE), MINE);
  assert.match(after_(at.calls().at(-1), "-p"), /merged while the notes folder was away[\s\S]*Fix export/);
});

test("a notes folder that leaves during the writing pauses the ticket, and nothing of that writing counts", async () => {
  const at = world((w) => [BUILT, PASS, { ...REJECTED, rename: [w.notes, `${w.notes}.away`] }, AGAIN]);
  const running = runOnce(at.config, at.state);
  while (held(at)?.status !== "resume") {
    assert.notEqual(held(at)?.status, "blocked", held(at)?.reason);
    await sleep(50);
  }
  assert.equal(branchReadme(at), readme().trim());
  renameSync(`${at.notes}.away`, at.notes);
  await running;
  if (held(at).status === "resume") await resume(at);
  assert.equal(held(at).status, "merged");
  assert.equal(builtBy(at).length, 1);
  untouched(at);
});

test("notes written after the folder came back survive a note that changed while they were written", async () => {
  const at = world((w) => [
    { ...BUILT, rename: [w.notes, `${w.notes}.away`] },
    PASS,
    { write: REPORT, commit: true, noNotes: true },
    { write: { ...under(w, `${ID}.next`, { [PAGE]: MINE, "architecture.md": map("Export-cards") }), [join(w.notes, "app", PAGE)]: THEIRS } },
    later(w, BOTH),
  ], "# Fix export\n\nBreaking: yes\nFeature: Export cards\n");
  assert.equal(await runOnce(at.config, at.state), "merged");
  renameSync(`${at.notes}.away`, at.notes);
  await tidyUp(at.config, at.state);
  assert.equal(at.note(PAGE), BOTH);
  assert.equal(at.note("architecture.md"), map("Export-cards"));
});

test("the reading list takes a path from any kind of list line", async () => {
  const list = "1. features/one.md\n2. [Two](features/two.md)\n- The note features/three.md\n- features/four.md, because of the colours\n* `src/main.ts`.\n- no file here\n";
  const at = world(() => [{ result: "stop", error: true }], `# Colour\n\n## Read first\n${list}`);
  await runOnce(at.config, at.state);
  const folder = join(at.home, "notes-copy");
  const wanted = ["architecture", "features/one", "features/two", "features/three", "features/four"].map((name) => `${folder}/${name}.md`);
  assert.match(after_(at.calls()[0], "-p"), new RegExp(`where they exist: ${[...wanted, "src/main.ts"].join(", ")}\\. `));
});

test("a ticket that touches AGENTS.md is stopped, and the draft of a dropped ticket goes", async () => {
  const at = world(() => [{ write: { "AGENTS.md": "# Changed\n" }, commit: true }]);
  await ask(at.home, { op: "draft", draft: "002-gone" });
  assert.equal(await runOnce(at.config, at.state), "blocked");
  assert.match(at.state.tickets[ID].reason, /protected files: AGENTS\.md/);
  await tidyUp(at.config, at.state);
  assert.deepEqual((await ask(at.home, { op: "drafts" })).ids, []);
});

function olderApp(repo) {
  put(repo, "package.json", '{ "name": "tiny-notes", "type": "module", "scripts": { "start": "node server.js" } }\n');
  put(repo, "scripts/gates.sh", "#!/bin/sh\n");
  put(repo, "server.js", "export const notes = [];\n");
  put(repo, "tickets/003-routing-refactor.md", "# Make the request routing readable\n\n## Goal\n\nEvery route is seen at a glance.\n");
  put(repo, "docs/verdicts/verdict-003.md", "# Independent verification\n\n**Date:** 2026-11-21.\n\n## Verdict: PASS + NOTES\n\nBehaviour is unchanged.\n");
}

test("an older app moves to the new pages: every change is shown first, and yes applies it", async () => {
  const at = project(olderApp);
  put(at.repo, "docs/how.md", "# How\n\nOld words.\n");
  put(at.repo, "docs/pic.svg", "<svg/>\n");
  at.commit({ moved: false });
  rmSync(join(at.notes, "app"), { recursive: true });
  const records = await moveRecords(at.config, openState(at.home), { yes: true });
  assert.ok(records.includes("remove docs/verdicts/verdict-003.md"), records.join("\n"));
  assert.match(at.note("decisions.md"), /^## 003[\s\S]*/m);
  assert.equal(git(at.repo, "ls-files", "docs/verdicts"), "");
  const page = `# tiny-notes\n\nA small notes app.\n\n**Status:** an example.\n\n## Why\n\nTo try things.\n\n## Requirements\n\nNode 22.\n\n## Install\n\nNothing to install.\n\n## Usage\n\nStart it and write a note.\n\n## Development\n\nRun the gates.\n\n## License\n\nPrivate.\n`;
  const agents = readFileSync(join(STANDARD_HOME, "AGENTS.md"), "utf8");
  const draft = join(at.home, "notes-drafts/first-pages/new");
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

test("an app whose CLAUDE.md holds rules is not moved to the new pages, and nothing changes", async () => {
  const at = project(olderApp);
  const rules = "## Agent skills\n\nIssues are files.\n";
  put(at.repo, "CLAUDE.md", rules);
  at.commit();
  const planFile = join(at.root, "plan.json");
  writeFileSync(planFile, "[]");
  process.env.FAKE_PLAN = planFile;
  const state = openState(at.home);
  const head = git(at.repo, "rev-parse", "HEAD");

  for (const yes of [false, true]) await assert.rejects(movePages(at.config, state, { yes }), /CLAUDE\.md.*AGENTS\.md/);
  assert.equal(git(at.repo, "rev-parse", "HEAD"), head);
  assert.equal(git(at.repo, "status", "--porcelain"), "");
  assert.equal(text(join(at.repo, "CLAUDE.md")), rules);
  assert.equal(git(at.repo, "branch", "--list", "agent/pages"), "");
  assert.equal(text(`${planFile}.calls`), undefined);

  put(at.repo, "CLAUDE.md", "@AGENTS.md\n");
  git(at.repo, "commit", "-q", "-am", "pointer");
  await assert.rejects(movePages(at.config, state, { yes: true }), /run it without --yes first/);
});
