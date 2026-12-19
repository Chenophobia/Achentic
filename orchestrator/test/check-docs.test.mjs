import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const template = join(dirname(fileURLToPath(import.meta.url)), "../../template");

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function copy() {
  const repo = mkdtempSync(join(tmpdir(), "check-docs-"));
  for (const name of ["README.md", "CHANGELOG.md", "CLAUDE.md", "docs", "scripts", "src", "package.json", "tickets", ".github", "biome.json", "tsconfig.json", "knip.json"]) {
    cpSync(join(template, name), join(repo, name), { recursive: true });
  }
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  return repo;
}

function check(repo, ...args) {
  const outcome = spawnSync("node", ["scripts/check-docs.mjs", ...args], { cwd: repo, encoding: "utf8" });
  return { code: outcome.status, text: outcome.stdout + outcome.stderr };
}

function edit(repo, path, change) {
  writeFileSync(join(repo, path), change(readFileSync(join(repo, path), "utf8")));
}

function page(repo, path, body, head = "type: reference\ntitle: Extra\nsources: []") {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), `---\n${head}\n---\n\n${body}`);
  appendFileSync(join(repo, "docs/README.md"), `| [Extra](${path.replace("docs/", "")}) | reference | You look something up. |\n`);
}

test("the template's own documentation meets the standard", () => {
  const outcome = check(copy());
  assert.equal(outcome.code, 0, outcome.text);
  assert.match(outcome.text, /^docs: ok \(6 pages\)/);
});

const breaks = [
  ["a required page that is gone", (repo) => rmSync(join(repo, "docs/architecture.md")), /docs\/architecture\.md:1: is required and missing/],
  ["a Markdown file outside the tree", (repo) => writeFileSync(join(repo, "NOTES.md"), "# Notes\n"), /NOTES\.md:1: is not part of the documentation tree/],
  ["a loose page straight under docs", (repo) => writeFileSync(join(repo, "docs/ideas.md"), "# Ideas\n"), /docs\/ideas\.md:1: is not part of the documentation tree/],
  ["sections out of order", (repo) => edit(repo, "README.md", (text) => text.replace("## Why", "## Usage notes")), /README\.md:\d+: section "Why" is missing or out of order/],
  ["a section the type does not have", (repo) => appendFileSync(join(repo, "README.md"), "\n## Thanks\n\nNobody.\n"), /section "Thanks" is not part of a readme page/],
  ["no front matter", (repo) => edit(repo, "docs/architecture.md", (text) => text.replace(/^---[\s\S]*?---\n\n/, "")), /docs\/architecture\.md:1: front matter is missing/],
  ["the wrong type for the folder", (repo) => edit(repo, "docs/reference/gates.md", (text) => text.replace("type: reference", "type: how-to")), /front matter type is how-to; pages here are reference/],
  ["a source that does not exist", (repo) => edit(repo, "docs/architecture.md", (text) => text.replace("  - src/", "  - lib/")), /sources names lib\/, which does not exist/],
  ["a link that goes nowhere", (repo) => edit(repo, "README.md", (text) => text.replace("docs/architecture.md", "docs/design.md")), /README\.md:\d+: link to docs\/design\.md goes nowhere/],
  ["an anchor that is not there", (repo) => edit(repo, "README.md", (text) => text.replace("(docs/architecture.md)", "(docs/architecture.md#nope)")), /names a heading that is not there/],
  ["a page the index does not list", (repo) => edit(repo, "docs/README.md", (text) => text.replace(/^.*reference\/gates.*\n/m, "")), /docs\/README\.md:1: does not list docs\/reference\/gates\.md/],
  ["a listed word", (repo) => edit(repo, "README.md", (text) => text.replace("It is not an app.", "We will simply ship.")), /"we" is on the list[\s\S]*"will" is on the list[\s\S]*"simply" is on the list/],
  ["a sentence over the limit", (repo) => edit(repo, "README.md", (text) => text.replace("It is not an app.", `It ${"really ".repeat(30)}is.`)), /sentence has 32 words; the limit is 30/],
  ["a paragraph over the limit", (repo) => edit(repo, "README.md", (text) => text.replace("It is not an app.", "No. ".repeat(6).trim())), /paragraph has \d+ sentences; the limit is 6/],
  ["a code block with no language", (repo) => edit(repo, "README.md", (text) => text.replace("```sh\nnpm ci", "```\nnpm ci")), /README\.md:\d+: code block names no language/],
  ["a prompt in a command", (repo) => edit(repo, "README.md", (text) => text.replace("```sh\nnpm ci", "```sh\n$ npm ci")), /command starts with a \$ prompt/],
  ["a checked command that fails", (repo) => edit(repo, "README.md", (text) => text.replace("```sh check\nnpm start", "```sh check\nnode missing.mjs")), /README\.md:\d+: checked command failed \(exit 1\)/],
  ["a second H1", (repo) => appendFileSync(join(repo, "CHANGELOG.md"), "\n# Older\n"), /CHANGELOG\.md:\d+: a page starts with its one H1/],
  ["a heading that skips a level", (repo) => edit(repo, "CHANGELOG.md", (text) => text.replace("### Added", "#### Added")), /heading skips a level/],
  ["a bare URL", (repo) => edit(repo, "README.md", (text) => text.replace("It is not an app.", "See https://example.com for more.")), /bare URL; give it link text/],
  ["link text that says nothing", (repo) => edit(repo, "README.md", (text) => text.replace("[Architecture]", "[here]")), /link text "here" does not say where the link goes/],
  ["a page over its line limit", (repo) => appendFileSync(join(repo, "README.md"), "\n".repeat(150)), /README\.md:150: has \d+ lines; the limit is 150/],
];

for (const [name, change, expected] of breaks) {
  test(`the check fails on ${name}`, () => {
    const repo = copy();
    change(repo);
    const outcome = check(repo);
    assert.equal(outcome.code, 1, outcome.text);
    assert.match(outcome.text, expected);
  });
}

test("words inside code and decision records are not held to the writing rules", () => {
  const repo = copy();
  edit(repo, "README.md", (text) => text.replace("It is not an app.", "Run `we will` now."));
  page(repo, "docs/adr/T-1.md", "# T-1: A choice\n\n## Context\n\nWe will simply pick one.\n\n## Options considered\n\nTwo.\n\n## Decision\n\nThe first.\n\n## Consequences\n\nNone.\n\n## How it is checked\n\nA test.\n", "type: decision\ntitle: A choice\nsources: []\nstatus: accepted");
  const outcome = check(repo);
  assert.equal(outcome.code, 0, outcome.text);
});

test("the check and its standard pass Biome once a project lints its scripts folder", () => {
  const repo = copy();
  const config = JSON.parse(readFileSync(join(repo, "biome.json"), "utf8"));
  config.files.includes.push("scripts/**");
  writeFileSync(join(repo, "biome.json"), JSON.stringify(config));
  const { devDependencies } = JSON.parse(readFileSync(join(template, "package.json"), "utf8"));
  const cache = mkdtempSync(join(tmpdir(), "biome-cache-"));
  const outcome = spawnSync("npx", ["--cache", cache, "--yes", `@biomejs/biome@${devDependencies["@biomejs/biome"]}`, "ci", "scripts/check-docs.mjs", "scripts/docs-standard.json"], { cwd: repo, encoding: "utf8", timeout: 120_000 });
  assert.equal(outcome.status, 0, outcome.stdout + outcome.stderr);
});

test("--affected names the pages whose sources a branch changed", () => {
  const repo = copy();
  git(repo, "switch", "-q", "-c", "agent/T-1");
  appendFileSync(join(repo, "scripts/gates.sh"), "echo more\n");
  git(repo, "commit", "-q", "-am", "change a gate");
  const outcome = check(repo, "--affected", "main");
  assert.equal(outcome.code, 0, outcome.text);
  assert.deepEqual(outcome.text.trim().split("\n"), ["docs/architecture.md (describes scripts/)", "docs/reference/gates.md (describes scripts/gates.sh)"]);
});
