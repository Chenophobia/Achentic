import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tempDir } from "./temp.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const TESTS = ["orchestrator/test/guides.test.mjs", "mission-control/test/look.test.mjs", "orchestrator/test/pages.test.mjs"];
const stays = (file) => !file.startsWith("docs/") || file === "docs/ADR.md";

function copy(to) {
  const listed = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" });
  for (const file of listed.split("\0").filter((file) => file && stays(file) && existsSync(join(ROOT, file)))) {
    mkdirSync(dirname(join(to, file)), { recursive: true });
    copyFileSync(join(ROOT, file), join(to, file));
  }
  const git = (...args) => execFileSync("git", args, { cwd: to, stdio: "pipe" });
  git("init", "-q");
  git("add", "-A");
  git("-c", "user.name=test", "-c", "user.email=test@localhost", "commit", "-q", "-m", "copy");
}

const run = (cwd) => new Promise((done) => {
  const env = { ...process.env, NODE_TEST_CONTEXT: undefined };
  execFile(process.execPath, ["--test", ...TESTS], { cwd, env, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => done({ code: error ? (error.code ?? error.signal) : 0, output: `${stdout}${stderr}` }));
});

test("the guide, look and pages tests pass without this repository's own guide pages", async () => {
  const root = tempDir("own-pages-");
  try {
    copy(root);
    const { code, output } = await run(root);
    assert.equal(code, 0, `\n${output}`);
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
