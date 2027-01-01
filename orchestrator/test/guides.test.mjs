import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tempDir } from "./temp.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const LEFT_OUT = /(^|\/)(docs\/work|tickets)\/|^docs\/05-unverified\.md$/;
const LOG = "docs/05-unverified.md";
const SETTING = /ACHENTIC_[A-Z0-9_]*[A-Z0-9]/g;
const SCRIPT_READS = [/\benv\??\.(ACHENTIC_\w+)\b(?!\s*=[^=])/g,/\benv\[["'](ACHENTIC_\w+)/g, /\bnumber\(["'](ACHENTIC_\w+)/g];
const SHELL_READS = [/\$\{?(ACHENTIC_\w+)/g];
const LINKS = [/\]\(\s*<?([^)<>\s]+)/g, /^\s*\[[^\]]+\]:\s*<?([^<>\s]+)/g];

function files(root) {
  const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
  return listed.split("\0").filter((file) => file && !LEFT_OUT.test(file) && existsSync(join(root, file)));
}

function settingsRead(root, list) {
  const code = list.filter((file) => /\.(mjs|js|ts|sh)$/.test(file) && !/(^|\/)test\//.test(file));
  return new Set(code.flatMap((file) => {
    const text = readFileSync(join(root, file), "utf8");
    return (file.endsWith(".sh") ? SHELL_READS : SCRIPT_READS).flatMap((read) => [...text.matchAll(read)].map((match) => match[1]));
  }));
}

const readLines = (root, page) => readFileSync(join(root, page), "utf8").split("\n");

function linkTargets(line) {
  const prose = line.replace(/`[^`]*`/g, "");
  return LINKS.flatMap((link) => [...prose.matchAll(link)].map((match) => match[1]))
    .filter((target) => !/^([a-z][a-z0-9+.-]*:|#)/i.test(target));
}

function pageLinks(root, page) {
  let fenced = false;
  return readLines(root, page).flatMap((line, index) => {
    const fence = /^\s*(```|~~~)/.test(line);
    if (fence) fenced = !fenced;
    return fenced || fence ? [] : linkTargets(line).map((target) => ({ line: index + 1, target }));
  });
}

const resolved = (root, page, target) => resolve(root, dirname(page), decodeURIComponent(target.split("#")[0]));
const underDocs = (root, page, target) => resolved(root, page, target).startsWith(join(root, "docs") + sep);

function deadLinks(root, page) {
  return pageLinks(root, page)
    .filter(({ target }) => !existsSync(resolved(root, page, target)))
    .filter(({ target }) => !(page === "CLAUDE.md" && underDocs(root, page, target)))
    .map(({ line, target }) => ({ line, said: `links to ${target}, which does not exist` }));
}

function problems(root) {
  const list = files(root);
  const read = settingsRead(root, list);
  return list.filter((file) => file.endsWith(".md")).flatMap((page) => {
    const settings = readLines(root, page).flatMap((line, index) => [...line.matchAll(SETTING)]
      .filter((match) => !read.has(match[0]))
      .map((match) => ({ line: index + 1, said: `names ${match[0]}, which no code reads` })));
    return [...deadLinks(root, page), ...settings].map(({ line, said }) => `${page}:${line}: ${said}`);
  });
}

test("every guide links to files that exist and names settings the code reads", () => {
  const found = problems(ROOT);
  assert.equal(found.length, 0, `\n${found.join("\n")}`);
});

test("no README and no setup guide links into docs/, which can move away", () => {
  const guides = files(ROOT).filter((file) => file === "setup/SETUP.md" || (/(^|\/)README\.md$/.test(file) && !file.includes("test/fixtures/")));
  const found = guides.flatMap((page) => pageLinks(ROOT, page)
    .filter(({ target }) => underDocs(ROOT, page, target))
    .map(({ line, target }) => `${page}:${line}: links to ${target}`));
  assert.equal(found.length, 0, `\n${found.join("\n")}`);
});

test("no page a ticket may change names the old log", () => {
  const pages = [...files(ROOT).filter((file) => file.endsWith(".md") && file !== "CLAUDE.md" && file !== "AGENTS.md"), "tickets/TEMPLATE.md"];
  const found = pages.filter((page) => readFileSync(join(ROOT, page), "utf8").includes("05-unverified"));
  assert.deepEqual(found, []);
});

test("a wrong link and a made-up setting are named with their file and line, outside the log, the work notes and the tickets", () => {
  const root = tempDir("guides-");
  const put = (file, ...lines) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), `${lines.join("\n")}\n`);
  };
  try {
    execFileSync("git", ["init", "-q"], { cwd: root });
    put("run.mjs", "const base = process.env.ACHENTIC_BASE;", "process.env.ACHENTIC_SET_ONLY = base;");
    put("run.sh", "echo \"${ACHENTIC_SHELL:-x}\"");
    put("test/run.test.mjs", "process.env.ACHENTIC_TEST_ONLY;");
    put("docs/a.md", "[up](../README.md#top) [web](https://example.com) [here](#there)", "[gone](gone.md)", "```sh", "ACHENTIC_MADE_UP=1 [x](nowhere)", "```", "`ACHENTIC_BASE` `ACHENTIC_SHELL` `ACHENTIC_TEST_ONLY`");
    put("README.md", "[a](docs/a.md) [`b`](docs/b.md)", "ACHENTIC_SET_ONLY");
    put(LOG, "[old table](gone.md) ACHENTIC_REMOVED");
    put("CLAUDE.md", "[moved](docs/gone.md#top) [gone](gone.md)");
    put("sub/CLAUDE.md", "[gone](../docs/gone.md)");
    put("docs/work/T-1/report.md", "[gone](gone.md) ACHENTIC_REMOVED");
    put("tickets/ready/T-1.md", "[gone](gone.md) ACHENTIC_REMOVED");
    assert.deepEqual(problems(root).sort(), [
      "CLAUDE.md:1: links to gone.md, which does not exist",
      "README.md:1: links to docs/b.md, which does not exist",
      "README.md:2: names ACHENTIC_SET_ONLY, which no code reads",
      "docs/a.md:2: links to gone.md, which does not exist",
      "docs/a.md:4: names ACHENTIC_MADE_UP, which no code reads",
      "docs/a.md:6: names ACHENTIC_TEST_ONLY, which no code reads",
      "sub/CLAUDE.md:1: links to ../docs/gone.md, which does not exist",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
