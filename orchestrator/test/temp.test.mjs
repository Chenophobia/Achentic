import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { globSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { tempDir } from "./temp.mjs";

const helper = new URL("./temp.mjs", import.meta.url).href;
const repo = fileURLToPath(new URL("../..", import.meta.url));

const ENDINGS = {
  "a test that passes": `test("t", () => {});`,
  "a test that fails": `test("t", () => assert.equal(1, 2));`,
  "a test that throws later": `test("t", () => { setTimeout(() => { throw new Error("late"); }, 1); return new Promise(() => {}); });`,
  "a file that throws": `throw new Error("boom");`,
};

for (const [name, ending] of Object.entries(ENDINGS)) {
  test(`${name} leaves the temporary folder it was given empty`, () => {
    const given = tempDir("given-");
    const fixture = join(tempDir("fixture-"), "fixture.mjs");
    writeFileSync(fixture, [
      `import assert from "node:assert/strict";`,
      `import { execFileSync } from "node:child_process";`,
      `import { writeFileSync } from "node:fs";`,
      `import { tmpdir } from "node:os";`,
      `import { test } from "node:test";`,
      `import { tempDir } from ${JSON.stringify(helper)};`,
      `writeFileSync(tempDir("made-") + "/file", "x");`,
      `execFileSync("sh", ["-c", "mkdir \\"$TMPDIR/by-a-child\\""]);`,
      `writeFileSync(${JSON.stringify(`${given}.seen`)}, tmpdir());`,
      ending,
    ].join("\n"));
    const env = { ...process.env, TMPDIR: given };
    delete env.NODE_TEST_CONTEXT;
    const outcome = spawnSync(process.execPath, [fixture], { env, encoding: "utf8", timeout: 20_000 });
    assert.equal(outcome.status === 0, name === "a test that passes", outcome.stdout + outcome.stderr);
    assert.ok(readFileSync(`${given}.seen`, "utf8").startsWith(given), "the fixture worked somewhere else");
    assert.deepEqual(readdirSync(given), []);
  });
}

test("every test makes its temporary folders through the one helper that removes them", () => {
  const own = ["orchestrator/test/temp.mjs", "orchestrator/test/temp.test.mjs"];
  const strays = globSync("{orchestrator,sensors,intake,mission-control}/test/**/*.mjs", { cwd: repo })
    .filter((file) => !own.includes(file) && readFileSync(join(repo, file), "utf8").includes("mkdtemp"));
  assert.deepEqual(strays, []);
});
