import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const LEFT_OUT = /(^|\/)(docs\/work|tickets)\//;
const LOG = "docs/05-unverified.md";
const LOG_STARTS = /^## .*\d{4}-\d{2}-\d{2}/;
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

function pageLines(root, page) {
  const lines = readFileSync(join(root, page), "utf8").split("\n");
  const log = page === LOG ? lines.findIndex((line) => LOG_STARTS.test(line)) : -1;
  return log === -1 ? lines : lines.slice(0, log);
}

function deadLinks(root, page, line) {
  const prose = line.replace(/`[^`]*`/g, "");
  return LINKS.flatMap((link) => [...prose.matchAll(link)].map((match) => match[1]))
    .filter((target) => !/^([a-z][a-z0-9+.-]*:|#)/i.test(target))
    .filter((target) => !existsSync(resolve(root, dirname(page), decodeURIComponent(target.split("#")[0]))));
}

function problems(root) {
  const list = files(root);
  const read = settingsRead(root, list);
  return list.filter((file) => file.endsWith(".md")).flatMap((page) => {
    let fenced = false;
    return pageLines(root, page).flatMap((line, index) => {
      const fence = /^\s*(```|~~~)/.test(line);
      if (fence) fenced = !fenced;
      const at = `${page}:${index + 1}`;
      const links = fenced || fence ? [] : deadLinks(root, page, line).map((target) => `${at}: links to ${target}, which does not exist`);
      const settings = [...line.matchAll(SETTING)].filter((match) => !read.has(match[0])).map((match) => `${at}: names ${match[0]}, which no code reads`);
      return [...links, ...settings];
    });
  });
}

test("every guide links to files that exist and names settings the code reads", () => {
  const found = problems(ROOT);
  assert.equal(found.length, 0, `\n${found.join("\n")}`);
});

test("a wrong link and a made-up setting are named with their file and line, outside the log, the work notes and the tickets", () => {
  const root = mkdtempSync(join(tmpdir(), "guides-"));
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
    put(LOG, "[old table](gone.md)", "## A run, 2026-01-01", "[older](gone.md) ACHENTIC_REMOVED");
    put("docs/work/T-1/report.md", "[gone](gone.md) ACHENTIC_REMOVED");
    put("tickets/ready/T-1.md", "[gone](gone.md) ACHENTIC_REMOVED");
    assert.deepEqual(problems(root).sort(), [
      "README.md:1: links to docs/b.md, which does not exist",
      "README.md:2: names ACHENTIC_SET_ONLY, which no code reads",
      "docs/05-unverified.md:1: links to gone.md, which does not exist",
      "docs/a.md:2: links to gone.md, which does not exist",
      "docs/a.md:4: names ACHENTIC_MADE_UP, which no code reads",
      "docs/a.md:6: names ACHENTIC_TEST_ONLY, which no code reads",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
