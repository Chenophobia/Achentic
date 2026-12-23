import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const ALLOWED = ["<machine>.<tailnet>.ts.net", "/Users/agent", "/Users/Shared", "/Users/Guest", "/Users/<you>"];
const PRIVATE = /[\w<>-]+(?:\.[\w<>-]+)*\.[Tt][Ss]\.[Nn][Ee][Tt]\b|(?<![\w.-])\/(?:Users|home)\/(?:<[^<>]*>|[\w-]+(?:\.[\w-]+)*)/g;

function privateLines(repo) {
  const found = spawnSync("git", ["grep", "-z", "-nIi", "-F", "-e", ".ts.net", "-e", "/Users/", "-e", "/home/"], { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.ok(found.status === 0 || found.status === 1, `git grep failed: ${found.stderr}`);
  return found.stdout.split("\n").filter(Boolean).flatMap((hit) => {
    const [file, line, text] = hit.split("\0");
    return (text.match(PRIVATE) ?? []).every((name) => ALLOWED.includes(name)) ? [] : [`${file}:${line}`];
  });
}

test("no tracked file names a machine or an account's home folder of the owner's", () => {
  const found = privateLines(ROOT);
  assert.ok(found.length === 0, `Write ${ALLOWED.join(", ")} instead of the real name in:\n${found.join("\n")}`);
});

test("a host name and a home folder are reported by file and line, and the allowed ones are not", () => {
  const repo = mkdtempSync(join(tmpdir(), "private-names-"));
  const host = ["https://box", "tail1", "ts", "net:8443"].join(".");
  const folder = ["", "Users", "somebody", "work"].join("/");
  const linux = ["", "home", "somebody"].join("/");
  writeFileSync(join(repo, "notes.md"), [...ALLOWED, host, "nothing here", `cd ${folder}`, host.toUpperCase()].join("\n"));
  writeFileSync(join(repo, "run.sh"), `ls "/Users/$name" /Users/*\nls ${linux}\n`);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  execFileSync("git", ["add", "-A"], { cwd: repo });
  assert.deepEqual(privateLines(repo), ["notes.md:6", "notes.md:8", "notes.md:9", "run.sh:2"]);
});
