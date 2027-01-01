import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { codeLines, linesRead, projectFiles, sessionFiles, shareRead } from "../lib/reading.mjs";
import { tempDir } from "./temp.mjs";

const numbered = (count, word = "line") => Array.from({ length: count }, (_, at) => `${word} ${at + 1}`).join("\n") + "\n";

function project(files) {
  const repo = realpathSync(tempDir("reading-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: repo });
  execFileSync("git", ["add", "-A"], { cwd: repo });
  return { repo, files: projectFiles(repo) };
}

function record(root, calls, file = join(tempDir("record-"), "one.jsonl")) {
  const rows = calls.flatMap(([name, input, output, extra = {}], at) => {
    const id = `${name}-${at}`;
    const row = (type, content) => JSON.stringify({ type, cwd: root, timestamp: extra.at ?? "2027-01-01T10:00:00.000Z", message: { content } });
    return [row("assistant", [{ type: "tool_use", id, name, input }]), row("user", [{ type: "tool_result", tool_use_id: id, content: output, is_error: extra.error }])];
  });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${rows.join("\n")}\nnot json\n`);
  return file;
}

const read = (repo, path, from, to) => ["Read", { file_path: join(repo, path) }, Array.from({ length: to - from + 1 }, (_, at) => `${from + at}\tline ${from + at}`).join("\n")];
const bash = (command, output) => ["Bash", { command }, output];

const FILES = {
  "src/a.js": numbered(40),
  "src/b.js": numbered(30),
  "src/c.js": numbered(20),
  "test/a.test.js": numbered(10),
  "docs/architecture.md": numbered(7),
  "package-lock.json": numbered(500),
  "dist/out.js": numbered(500),
  "src/made.js": `// @generated\n${numbered(50)}`,
  "docs/work/1/4-test/gates.txt": numbered(9),
};

test("100 percent is the code people wrote, without lock files, generated files or notes", () => {
  assert.equal(codeLines(project(FILES).files), 100);
});

test("a made-up record with a helper gives the exact share and lines of notes, a line read twice counting once", () => {
  const { repo, files } = project(FILES);
  const home = tempDir("claude-");
  const main = join(home, "projects", "p", "s-1.jsonl");
  record(repo, [
    read(repo, "src/a.js", 1, 10),
    read(repo, "src/a.js", 5, 14),
    read(repo, "docs/architecture.md", 1, 7),
    read(repo, "package-lock.json", 1, 100),
    ["Read", { file_path: join(repo, "src/b.js") }, "File does not exist", { error: true }],
    ["Edit", { file_path: join(repo, "src/b.js") }, "updated"],
    bash("ls src && wc -l src/b.js", "30 src/b.js"),
  ], main);
  record(repo, [bash("grep -n 'line 3' src/b.js", "3:line 3\n13:line 13")], join(home, "projects", "p", "s-1", "subagents", "agent-1.jsonl"));
  const records = sessionFiles("s-1", home);
  assert.equal(records.length, 2);
  assert.deepEqual(shareRead(records, files, 0), { share: 16, code: 16, of: 100, notes: 7 });
});

test("what a search or a command printed counts, and a whole file where the record does not say which lines", () => {
  const { repo, files } = project(FILES);
  const counted = (...calls) => Object.fromEntries([...linesRead([record(repo, calls)], files)].map(([path, lines]) => [path, lines.size]));
  assert.deepEqual(counted(bash("cat src/c.js", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("cd src && sed -n '2,6p' a.js", "line 2")), { "src/a.js": 5 });
  assert.deepEqual(counted(bash("head -n 4 src/a.js", "line 1")), { "src/a.js": 4 });
  assert.deepEqual(counted(bash("grep -rn 'line 2' src", "src/a.js:2:line 2\nsrc/b.js:2:line 2")), { "src/a.js": 1, "src/b.js": 1 });
  assert.deepEqual(counted(bash("grep -r 'line 2' src", "src/a.js:line 2")), { "src/a.js": 40 });
  assert.deepEqual(counted(bash("rg -l line", "src/c.js")), {});
  assert.deepEqual(counted(["Grep", { pattern: "line", path: join(repo, "src/b.js"), output_mode: "content" }, "line 1\nline 2"]), { "src/b.js": 30 });
  assert.deepEqual(counted(["Grep", { pattern: "line", output_mode: "count" }, "src/a.js:3"]), {});
  assert.deepEqual(counted(bash("grep -n 'line 1\\|line 2;' src/a.js", "1:line 1\n2:line 2")), { "src/a.js": 2 });
  assert.deepEqual(counted(bash("sed -n '1,5p;11,15p' src/a.js", "line 1")), { "src/a.js": 10 });
  assert.deepEqual(counted(bash("tail -6 src/a.js", "line 40")), { "src/a.js": 6 });
  assert.deepEqual(counted(bash("cat src/a.js | wc -l", "40")), {});
  assert.deepEqual(counted(bash("grep -c line src/a.js", "40")), {});
  assert.deepEqual(counted([...bash("cat src/c.js; cat src/nothing.js", "Exit code 1\nline 1"), { error: true }]), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("cat src/*.js | head -3", "line 1")), { "src/a.js": 40, "src/b.js": 30, "src/c.js": 20 });
  assert.deepEqual(counted(bash("git diff HEAD", "diff --git a/src/a.js b/src/a.js\n+++ b/src/a.js\n@@ -1,3 +4,6 @@\n line 4")), { "src/a.js": 6 });
  assert.deepEqual(counted(bash("sed -i '' s/a/b/ src/a.js", "")), {});
  assert.deepEqual(counted(bash("git -C src grep -n 'line 2' -- .", "a.js:2:line 2")), { "src/a.js": 1 });
  assert.deepEqual(counted(bash("git -C src show HEAD:src/a.js | sed -n 1,5p", "line 1")), { "src/a.js": 5 });
  assert.deepEqual(counted(bash("cat src/a.js | head -5", "line 1")), { "src/a.js": 5 });
  assert.deepEqual(counted(bash("nl -ba src/a.js | sed -n '10,12p'", "    10\tline 10\n    11\tline 11\n    12\tline 12")), { "src/a.js": 3 });
  assert.deepEqual(counted(bash("cat -n src/a.js | grep 'line 7'", "     7\tline 7")), { "src/a.js": 1 });
  assert.deepEqual(counted(bash("tail -n +31 src/a.js", "line 31")), { "src/a.js": 10 });
  assert.deepEqual(counted(bash("/bin/cat src/c.js", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("if true; then cat src/c.js; fi", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("while read x; do /usr/bin/head -3 src/a.js; done", "line 1")), { "src/a.js": 3 });
});

test("output that was saved to a file counts when the agent opens it, as the output of its command", () => {
  const { repo, files } = project(FILES);
  const path = "/Users/agent/.claude/projects/p/s-1/tool-results/out.txt";
  const preview = `<persisted-output>\nOutput too large (40KB). Full output saved to: ${path}\n\nPreview (first 2KB):\n...\n</persisted-output>`;
  const opened = (from, ...lines) => ["Read", { file_path: path }, lines.map((line, at) => `${from + at}\t${line}`).join("\n")];
  const counted = (...calls) => Object.fromEntries([...linesRead([record(repo, calls)], files)].map(([file, lines]) => [file, lines.size]));
  const diff = bash("git diff HEAD", preview);
  assert.deepEqual(counted(diff), {});
  assert.deepEqual(counted(diff, opened(1, "diff --git a/src/a.js b/src/a.js", "+++ b/src/a.js", "@@ -1 +1,4 @@"), opened(4, " line 1", "@@ -20 +20,3 @@")), { "src/a.js": 7 });
  assert.deepEqual(counted(diff, opened(1, "diff --git a/src/a.js b/src/a.js", "+++ b/src/a.js"), opened(90, "@@ -1 +1,4 @@")), {});
  const search = bash("grep -rn line src", preview);
  assert.deepEqual(counted(search, opened(1, "src/a.js:2:line 2", "src/b.js:3:line 3")), { "src/a.js": 1, "src/b.js": 1 });
  assert.deepEqual(counted(search, bash(`grep -n 'b.js' ${path}`, "2:src/b.js:3:line 3")), { "src/b.js": 1 });
  assert.deepEqual(counted(search, bash(`F=${path}; sed -n 2,3p $F`, "src/b.js:3:line 3\nsrc/c.js:4:line 4")), { "src/b.js": 1, "src/c.js": 1 });
  const earlier = record(repo, [[...search, { at: "2027-01-01T09:00:00.000Z" }], opened(1, "src/c.js:4:line 4")]);
  assert.equal(shareRead([earlier], files, Date.parse("2027-01-01T09:30:00.000Z")).code, 1);
});

test("a search through a file from history counts the lines it names", () => {
  const { repo, files } = project(FILES);
  const counted = (...calls) => Object.fromEntries([...linesRead([record(repo, calls)], files)].map(([file, lines]) => [file, lines.size]));
  assert.deepEqual(counted(bash("git show HEAD:src/a.js | grep -n 'line 7'", "7:line 7\n17:line 17")), { "src/a.js": 2 });
  assert.deepEqual(counted(bash("cat src/a.js | grep -n 'line 7'", "7:line 7")), { "src/a.js": 1 });
  assert.deepEqual(counted(bash("git show HEAD:src/a.js | grep 'line 7'", "line 7")), { "src/a.js": 40 });
});

test("a path in a variable, a subshell, a setting before the command and a merge diff are read", () => {
  const { repo, files } = project(FILES);
  const counted = (...calls) => Object.fromEntries([...linesRead([record(repo, calls)], files)].map(([path, lines]) => [path, lines.size]));
  assert.deepEqual(counted(bash(`R=${repo}; sed -n 1,5p $R/src/a.js`, "line 1")), { "src/a.js": 5 });
  assert.deepEqual(counted(bash("f=src/a.js; sed -n 1,5p \"${f}\"", "line 1")), { "src/a.js": 5 });
  assert.deepEqual(counted(bash("export D=src && cat $D/c.js", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("f=src/a.js; cat '$f'", "cat: $f: No such file")), {});
  assert.deepEqual(counted(bash("(cd src && cat c.js)", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("(cat src/c.js) ; cat a.js", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("(cd src; ls) && cat src/c.js", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("LC_ALL=C cat src/c.js", "line 1")), { "src/c.js": 20 });
  assert.deepEqual(counted(bash("git diff", "diff --cc src/a.js\n--- a/src/a.js\n+++ b/src/a.js\n@@@ -1,3 -1,3 +4,6 @@@\n  line 4")), { "src/a.js": 6 });
  assert.deepEqual(counted(bash("awk 'NR>=10 && NR<=20' src/a.js", "line 10")), { "src/a.js": 11 });
  assert.deepEqual(counted(bash("awk 'NR==3,NR==5' src/a.js", "line 3")), { "src/a.js": 3 });
});

test("a folder changed by the command itself is not changed twice", () => {
  const { repo, files } = project(FILES);
  const row = (cwd, content) => JSON.stringify({ cwd, timestamp: "2027-01-01T10:00:00.000Z", message: { content } });
  const file = join(tempDir("record-"), "cd.jsonl");
  writeFileSync(file, `${row(repo, [{ type: "tool_use", id: "1", name: "Bash", input: { command: "cd src; sed -n 1,5p a.js" } }])}\n${row(join(repo, "src"), [{ type: "tool_result", tool_use_id: "1", content: "line 1" }])}\n`);
  assert.equal(shareRead([file], files, 0).code, 5);
});

test("the share of an earlier run is measured although its checkout is gone", () => {
  const { repo } = project(FILES);
  const home = tempDir("claude-");
  const state = tempDir("state-");
  writeFileSync(join(state, "runs.jsonl"), `${JSON.stringify({ ticket: "X-1", role: "builder", session: "s-2" })}\n`.repeat(2) + '{"ticket":"waits","role":"wait-checker","session":"s-3"}\n');
  record("/gone/tree", [read("/gone/tree", "src/a.js", 1, 25)], join(home, "projects", "p", "s-2.jsonl"));
  record("/gone/tree", [read("/gone/tree", "src/a.js", 1, 25)], join(home, "projects", "p", "s-3.jsonl"));
  const tool = fileURLToPath(new URL("../../tools/measure-reading.mjs", import.meta.url));
  const said = execFileSync(process.execPath, [tool, state, repo], { env: { ...process.env, CLAUDE_CONFIG_DIR: home }, encoding: "utf8" });
  assert.equal(said, "X-1 builder: 25% (25 of 100 lines), notes 0\nall builder: 1 sessions, middle 25%, highest 25% (X-1), middle notes 0\n");
});

test("only what was read since this run began counts", () => {
  const { repo, files } = project(FILES);
  const file = record(repo, [[...read(repo, "src/a.js", 1, 40), { at: "2027-01-01T09:00:00.000Z" }], read(repo, "src/c.js", 1, 5)]);
  assert.equal(shareRead([file], files, Date.parse("2027-01-01T09:30:00.000Z")).code, 5);
});
