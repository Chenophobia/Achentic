import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { after, test } from "node:test";
import { runLine } from "../lib/check.mjs";
import { inScratch, sweepScratch } from "../lib/scratch.mjs";
import { tempDir } from "./temp.mjs";

const lib = new URL("../lib/scratch.mjs", import.meta.url).href;
const sleepers = [];

after(() => {
  for (const pid of sleepers) process.kill(pid, "SIGKILL");
});

async function killedRun(config, ownsSleeper) {
  const code = `
    import { spawn } from "node:child_process";
    import { inScratch } from ${JSON.stringify(lib)};
    await inScratch(${JSON.stringify(config)}, (dir, owns) => {
      const sleeper = ${ownsSleeper} ? spawn("sleep", ["60"], { detached: true, stdio: "ignore" }).pid : 0;
      if (sleeper) owns(sleeper);
      console.log(JSON.stringify({ dir, sleeper }));
      return new Promise(() => setInterval(() => {}, 1000));
    });`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", code], { stdio: ["ignore", "pipe", "inherit"] });
  const ended = new Promise((resolve) => child.once("exit", resolve));
  const line = await new Promise((resolve) => child.stdout.once("data", resolve));
  child.kill("SIGKILL");
  await ended;
  const { dir, sleeper } = JSON.parse(line);
  if (sleeper) sleepers.push(sleeper);
  return dir;
}

test("a folder's name leaves the Claude program room for its own folder inside it", async () => {
  const name = await inScratch({ home: "/home/of/a/project", tryRoot: tempDir("tries-") }, (dir) => basename(dir));
  assert.ok(Buffer.byteLength(join("/tmp", name, "claude-4294967295")) <= 44, name);
});

test("a check killed by the time limit leaves nothing in the temporary folder", async () => {
  const repo = tempDir("hang-");
  const tryRoot = tempDir("tries-");
  writeFileSync(join(repo, "hang.sh"), 'echo "$TMPDIR"\nmkdir "$TMPDIR/profile"\necho x > "$TMPDIR/profile/file"\nsleep 30\n');
  const outcome = await runLine({ repo, tryRoot, gatesTimeoutMs: 500 }, "sh hang.sh");
  assert.equal(outcome.timedOut, true);
  assert.ok(outcome.stdout.startsWith(tryRoot), outcome.stdout);
  assert.deepEqual(readdirSync(tryRoot), []);
});

test("a new run removes the folders of killed runs, not one a live process uses nor another home's", async () => {
  const tryRoot = tempDir("tries-");
  const config = { home: "/home/one", tryRoot };
  const [stale, nameless, used, foreign] = await Promise.all([
    killedRun(config, false),
    killedRun(config, false),
    killedRun(config, true),
    killedRun({ home: "/home/two", tryRoot }, false),
  ]);
  rmSync(join(nameless, "owners"));
  const said = [];
  sweepScratch(config, (line) => said.push(line));
  assert.deepEqual([stale, nameless, used, foreign].map(existsSync), [false, false, true, true]);
  assert.equal(said.length, 2);
});
