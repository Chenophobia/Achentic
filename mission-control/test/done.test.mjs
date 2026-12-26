import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { listApps, overview } from "../lib/data.mjs";
import { loadPage } from "./support/dom.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function usd(value) {
  return `$${value.toFixed(2)}`;
}

test("a project's all-time total counts every run of every ticket and role, and a project with none gives zero", () => {
  const root = tempDir("mc-done-");
  const busy = join(root, "work/busy");
  const quiet = join(root, "work/quiet");
  for (const repo of [busy, quiet]) {
    mkdirSync(join(repo, "tickets/ready"), { recursive: true });
    git(repo, "init", "-q", "-b", "main");
    git(repo, "config", "user.name", "t");
    git(repo, "config", "user.email", "t@localhost");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "init", "--allow-empty");
  }
  mkdirSync(join(root, "home/busy"), { recursive: true });
  writeFileSync(join(root, "home/busy/repo"), busy);
  writeFileSync(join(root, "home/busy/runs.jsonl"), [
    { at: new Date().toISOString(), ticket: "A-1", role: "builder", costUsd: 4 },
    { at: new Date().toISOString(), ticket: "A-1", role: "verifier", costUsd: 1.5 },
    { at: new Date().toISOString(), ticket: "A-2", role: "builder", costUsd: 2.25 },
  ].map((row) => JSON.stringify(row)).join("\n"));
  mkdirSync(join(root, "home/quiet"), { recursive: true });
  writeFileSync(join(root, "home/quiet/repo"), quiet);

  const apps = overview(join(root, "home"));
  assert.deepEqual(apps.find((app) => app.name === "busy").total, { runs: 3, usd: 7.75 });
  assert.deepEqual(apps.find((app) => app.name === "quiet").total, { runs: 0, usd: 0 });
  assert.equal(listApps(join(root, "home")).length, 2);
});

function ticket(app, id, status, updatedAt) {
  return { app, id, status, updatedAt };
}

test("doneGroups orders projects by their newest finished ticket, caps bars per view, and keeps done-earlier tickets after merged ones", () => {
  const { sandbox } = loadPage();
  const list = [
    ticket("alpha", "A-1", "merged", "2026-01-01"),
    ticket("alpha", "A-2", "merged", "2026-01-02"),
    ticket("alpha", "A-3", "merged", "2026-01-03"),
    ticket("alpha", "A-4", "merged", "2026-01-04"),
    ticket("alpha", "A-5", "merged", "2026-01-05"),
    ticket("beta", "B-1", "merged", "2026-01-02"),
    ticket("beta", "B-2", "done", "2026-01-09"),
    ticket("alpha", "A-6", "review", "2026-01-10"),
  ];

  const all = [...sandbox.doneGroups(list, 4)];
  assert.deepEqual([...all].map((g) => g.app), ["beta", "alpha"], "beta's newest finished ticket (B-2, done, Jan 9) outranks alpha's (A-5, Jan 5)");
  const betaGroup = all.find((g) => g.app === "beta");
  assert.deepEqual([...betaGroup.shown].map((t) => t.id), ["B-1", "B-2"], "the done ticket is listed after the merged one despite being newer");
  assert.equal(betaGroup.extra, 0);
  const alphaGroup = all.find((g) => g.app === "alpha");
  assert.equal(alphaGroup.count, 5);
  assert.deepEqual([...alphaGroup.shown].map((t) => t.id), ["A-5", "A-4", "A-3", "A-2"], "capped to 4, newest merged first");
  assert.equal(alphaGroup.extra, 1);

  const onlyAlpha = [...sandbox.doneGroups(list.filter((t) => t.app === "alpha"), 12)];
  assert.equal(onlyAlpha.length, 1);
  assert.equal(onlyAlpha[0].shown.length, 5);
  assert.equal(onlyAlpha[0].extra, 0, "a cap of 12 shows all five with nothing left over");
});

test("the sixth chamber's story section and an overview card's phase bar say Done, never Maintain", () => {
  const { sandbox, S } = loadPage();
  const storyHtml = sandbox.story({ status: "merged", phase: 5, phases: { Maintain: { sensors: [] } } });
  assert.match(storyHtml, />Done</);
  assert.doesNotMatch(storyHtml, /Maintain/);

  S.tickets = [{ app: "demo", status: "merged", phase: 5 }];
  const cardHtml = sandbox.overviewCard({ name: "demo", release: { waiting: [] }, now: [], days: [], today: { usd: 0, runs: 0 }, week: { usd: 0, runs: 0 }, total: { usd: 12.5, runs: 3 } });
  assert.match(cardHtml, /title="Done: 1"/);
  assert.doesNotMatch(cardHtml, /Maintain/);
  assert.match(cardHtml, /in total/);
  assert.ok(cardHtml.includes(usd(12.5)), "the overview card shows the same all-time total mission control serves");
});

test("a Done group's heading drops its cost, then its count-and-cost wording, as its chamber narrows, so a long project name keeps room", () => {
  const { sandbox, G } = loadPage();
  assert.equal(sandbox.doneFigure(7, 65.6), '<b class="num">7</b> finished · <b class="num">$65.60</b>', "full width keeps the count and the cost");

  G.narrow = true;
  assert.equal(sandbox.doneFigure(7, 65.6), '<b class="num">7</b> finished', "a narrow chamber drops the cost but keeps the count and the word");

  G.micro = true;
  assert.equal(sandbox.doneFigure(7, 65.6), '<b class="num">7</b>', "a very narrow chamber keeps only the count");
});
