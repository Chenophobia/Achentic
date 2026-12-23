import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { createMissionControl } from "../server.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const servers = [];

after(() => {
  for (const made of servers) made.close();
});

async function serve(config) {
  const made = createMissionControl({ home: tempDir("mc-build-"), claudeHome: "", token: "", ...config });
  await new Promise((resolve) => made.listen(0, "127.0.0.1", resolve));
  servers.push(made);
  return `http://127.0.0.1:${made.address().port}`;
}

test("the workforce route carries a build with a stable hash and the server's start time", async () => {
  const base = await serve({});
  const first = await (await fetch(`${base}/api/workforce`)).json();
  assert.match(first.build.hash, /^[0-9a-f]{12}$/);
  assert.equal(new Date(first.build.startedAt).toISOString(), first.build.startedAt);
  const second = await (await fetch(`${base}/api/workforce`)).json();
  assert.equal(second.build.hash, first.build.hash, "the same served page hashes the same every time");
  assert.equal(second.build.startedAt, first.build.startedAt, "the server did not restart between the two calls");
});

test("two servers serving the same page bytes report the same hash", async () => {
  const baseA = await serve({});
  const baseB = await serve({});
  const a = await (await fetch(`${baseA}/api/workforce`)).json();
  const b = await (await fetch(`${baseB}/api/workforce`)).json();
  assert.equal(a.build.hash, b.build.hash);
  assert.notEqual(a.build.startedAt, undefined);
});

test("a build file lets a test change the reported build without restarting the server", async () => {
  const dir = tempDir("mc-build-file-");
  const buildFile = join(dir, "build.txt");
  const base = await serve({ buildFile });
  const before = await (await fetch(`${base}/api/workforce`)).json();
  assert.match(before.build.hash, /^[0-9a-f]{12}$/, "no override file yet, so the real page hash is reported");

  writeFileSync(buildFile, "fake-build-one\n");
  const after1 = await (await fetch(`${base}/api/workforce`)).json();
  assert.equal(after1.build.hash, "fake-build-one");
  assert.equal(after1.build.startedAt, before.build.startedAt, "the override changes the hash only, not the server's start time");

  writeFileSync(buildFile, "fake-build-two");
  const after2 = await (await fetch(`${base}/api/workforce`)).json();
  assert.equal(after2.build.hash, "fake-build-two");
});

test("the workforce route asks the owner to allow the decision log where a project's standard rejects it", async () => {
  const home = tempDir("mc-ask-");
  const repo = tempDir("mc-ask-repo-");
  mkdirSync(join(home, "app"));
  mkdirSync(join(repo, "scripts"));
  writeFileSync(join(home, "app", "repo"), repo);
  writeFileSync(join(repo, "scripts/docs-standard.json"), JSON.stringify({ pages: [], ignore: [] }));
  const base = await serve({ home });
  assert.match((await (await fetch(`${base}/api/workforce`)).json()).ask, /^app: .*add "docs\/ADR\.md" to its "ignore" list$/);
  writeFileSync(join(repo, "scripts/docs-standard.json"), JSON.stringify({ pages: [], ignore: ["docs/ADR.md"] }));
  assert.equal((await (await fetch(`${base}/api/workforce`)).json()).ask, undefined);
});
