import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { overview, ticket } from "../lib/data.mjs";
import { createMissionControl } from "../server.mjs";
import { buildDemoHome } from "./support/demo-home.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

const CHANGES = [
  "/api/apps/learn-japanese/tickets/LJA-5/decision",
  "/api/apps/learn-japanese/tickets/LJA-5/preview",
  "/api/apps/learn-japanese/preview/stop",
  "/api/machines/laptop",
];

function world() {
  const root = tempDir("mc-development-");
  const { home, claudeHome } = buildDemoHome(root);
  const dir = join(home, "learn-japanese");
  const repo = join(root, "work", "learn-japanese");
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
  const app = { name: "learn-japanese", dir, repo };
  const copy = (state) => {
    writeFileSync(join(dir, "development.json"), JSON.stringify({ command: "true", port: 1, data: join(root, "data"), url: "https://dev.example/" }));
    writeFileSync(join(dir, "development-state.json"), JSON.stringify({ keeper: process.pid, up: true, commit: head, ticket: "LJA-1", ...state }));
  };
  const card = () => overview(home, claudeHome).find((one) => one.name === "learn-japanese").development;
  return { home, claudeHome, dir, repo, head, app, copy, card };
}

async function served(w, viewOnly, use) {
  const server = createMissionControl({ home: w.home, claudeHome: w.claudeHome, token: "", viewOnly, applyDecisions: false, minFreeGb: 0.001 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const send = (path) => fetch(`${base}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "retry", online: true }) });
  try {
    await use({ send, get: (path) => fetch(`${base}${path}`) });
  } finally {
    server.close();
  }
}

test("the project card has the development copy's state, ticket and address, and none without one", () => {
  const w = world();
  assert.equal(w.card(), undefined);

  w.copy();
  assert.deepEqual(w.card(), { url: "https://dev.example/", up: true, commit: w.head, ticket: "LJA-1", note: undefined });

  w.copy({ keeper: 2 ** 30 });
  assert.equal(w.card().up, false);
  assert.match(w.card().note, /not running/);
});

test("a finished ticket's Preview goes to the development copy at its path, once the copy has the ticket", async () => {
  const w = world();
  const file = join(w.dir, "state.json");
  const state = JSON.parse(readFileSync(file, "utf8"));
  state.tickets["LJA-1"] = { ...state.tickets["LJA-1"], preview: "/#/drill" };
  writeFileSync(file, JSON.stringify(state));
  const url = async () => (await ticket(w.app, w.claudeHome, "LJA-1")).developmentUrl;

  assert.equal(await url(), undefined);
  w.copy();
  assert.equal(await url(), "https://dev.example/#/drill");
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@localhost", ...args], { cwd: w.repo, encoding: "utf8", input: "" }).trim();
  w.copy({ commit: git("commit-tree", "-m", "before the ticket", git("mktree")) });
  assert.equal(await url(), undefined);
  w.copy({ up: false });
  assert.equal(await url(), undefined);
});

test("view-only mission control shows everything, refuses every request that changes something and marks its page", async () => {
  const w = world();
  await served(w, true, async ({ send, get }) => {
    for (const path of CHANGES) {
      const answer = await send(path);
      assert.equal(answer.status, 403, path);
      assert.match((await answer.json()).error, /only shows/);
    }
    for (const path of ["/api/overview", "/api/workforce", "/api/apps/learn-japanese/tickets", "/api/apps/learn-japanese/tickets/LJA-5"]) assert.equal((await get(path)).status, 200, path);
    assert.match(await (await get("/")).text(), /<body class="viewonly">/);
  });
  assert.equal(existsSync(join(w.dir, "decisions", "LJA-5.json")), false);

  await served(w, false, async ({ send, get }) => {
    assert.equal((await send(CHANGES[0])).status, 202);
    assert.doesNotMatch(await (await get("/")).text(), /<body class="viewonly">/);
  });
});
