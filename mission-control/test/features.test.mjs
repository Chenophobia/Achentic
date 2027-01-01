import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createMissionControl } from "../server.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

test("the server gives one line per feature of a project, with its tickets", async () => {
  const root = tempDir("mc-features-");
  const repo = join(root, "work/notes");
  const home = join(root, "home");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(join(home, "notes"), { recursive: true });
  writeFileSync(join(repo, "tickets/ready/NOT-1.md"), "# Export notes\n\nFeature: Export\nChange: new\n");
  writeFileSync(join(repo, "tickets/ready/NOT-2.md"), "# Export as text\n\nFeature: Export\nChange: new\n");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  writeFileSync(join(home, "notes/repo"), repo);
  const server = createMissionControl({ home, claudeHome: tempDir("mc-claude-"), token: "", minFreeGb: 0 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const answer = await fetch(`http://127.0.0.1:${server.address().port}/api/apps/notes/features`);
    assert.equal(answer.status, 200);
    assert.deepEqual(await answer.json(), {
      draft: null,
      features: [{
        name: "Export",
        state: "planned",
        finished: 0,
        total: 2,
        tickets: [{ id: "NOT-1", title: "Export notes", state: "planned" }, { id: "NOT-2", title: "Export as text", state: "planned" }],
      }],
    });
  } finally {
    server.close();
  }
});
