import assert from "node:assert/strict";
import { appendFileSync, cpSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const repo = fileURLToPath(new URL("../..", import.meta.url));

test("a change to any file of the page changes the mark that makes open pages reload", async (t) => {
  const copy = tempDir("update-");
  for (const part of ["mission-control", "orchestrator", "sensors"]) cpSync(join(repo, part), join(copy, part), { recursive: true });
  const { createMissionControl } = await import(pathToFileURL(join(copy, "mission-control/server.mjs")).href);
  const server = createMissionControl({ home: tempDir("update-home-"), claudeHome: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const mark = async () => (await (await fetch(`http://127.0.0.1:${server.address().port}/api/workforce`)).json()).build.hash;
  for (const file of ["index.html", "page.js", "page.css"]) {
    const before = await mark();
    appendFileSync(join(copy, "mission-control/public", file), "\n");
    assert.notEqual(await mark(), before, file);
  }
});
