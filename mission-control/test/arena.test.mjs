import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { ticket } from "../lib/data.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

test("a ticket that went through the arena shows the winner, the decision, its record, each proposal and what the arena cost", async () => {
  const root = tempDir("mc-arena-");
  const app = { name: "app", dir: join(root, "home"), repo: join(root, "app") };
  const put = (path, text) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  put(join(app.repo, "tickets/ready/APP-1.md"), "# Thing\n\nArena: sceptic, speed\n");
  put(join(app.repo, "docs/work/APP-1/2-design/arena/sceptic.md"), "Sceptic proposal\n");
  put(join(app.repo, "docs/work/APP-1/2-design/arena/sceptic-critique.md"), "Sceptic critique\n");
  put(join(app.repo, "docs/work/APP-1/2-design/arena/speed.md"), "Speed proposal\n");
  put(join(app.repo, "docs/work/APP-1/2-design/arena/decision.md"), "Build it.\n\nWINNER: Sceptic\n");
  put(join(app.repo, "docs/adr/APP-1.md"), "---\ntags: [storage]\n---\n\n# APP-1: Thing\n");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: app.repo });
  const run = (role, lens, round, costUsd) => JSON.stringify({ at: "2026-12-18T10:00:00.000Z", ticket: "APP-1", role, lens, round, attempt: 1, log: `APP-1-${role}-${lens ?? role}-${round}.json`, ok: true, costUsd });
  put(join(app.dir, "runs.jsonl"), `${[run("researcher", "sceptic", "research", 1), run("researcher", "speed", "research", 1), run("researcher", "sceptic", "critique", 0.5), run("architect", undefined, "ruling-1", 2)].join("\n")}\n`);
  put(join(app.dir, "logs/APP-1-architect-architect-ruling-1.json"), JSON.stringify({ session_id: "j1", result: "Build it." }));
  const detail = await ticket(app, join(root, "claude"), "APP-1");
  const arena = detail.phases.Design.arena;
  assert.equal(arena.winner, "Sceptic");
  assert.match(arena.decision, /^Build it\./);
  assert.match(arena.record, /# APP-1: Thing/);
  assert.deepEqual(arena.proposals.map((entry) => [entry.lens, entry.proposal.trim(), entry.critique.trim()]), [["sceptic", "Sceptic proposal", "Sceptic critique"], ["speed", "Speed proposal", ""]]);
  assert.equal(arena.runs.length, 4);
  assert.equal(arena.runs.at(-1).session, "j1");
  assert.equal(detail.cost, 4.5);
  assert.equal(detail.phases.Build.runs.length, 0);
});
