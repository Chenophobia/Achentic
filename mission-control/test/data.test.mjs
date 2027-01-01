import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { costPerDay, listApps, repoTitle, ticket, ticketLog, tickets } from "../lib/data.mjs";
import { buildDemoHome } from "./support/demo-home.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

function git(repo, ...args) {
  execFileSync("git", args, { cwd: repo, encoding: "utf8" });
}

function bareApp(prefix, build) {
  const root = tempDir(prefix);
  const repo = join(root, "work/app");
  const dir = join(root, "home/app");
  const claudeHome = join(root, "claude");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "tickets/ready/A-1.md"), "# One\n\n## Goal\nOne.\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  mkdirSync(dir, { recursive: true });
  mkdirSync(claudeHome, { recursive: true });
  writeFileSync(join(dir, "repo"), repo);
  build({ repo, dir, claudeHome });
  const [app] = listApps(join(root, "home"));
  return { app, claudeHome };
}

function demo() {
  const root = tempDir("mc-log-demo-");
  const { home, claudeHome } = buildDemoHome(root);
  const app = listApps(home).find((one) => one.name === "learn-japanese");
  return { app, claudeHome };
}

function repoWithOrigin(url) {
  const repo = tempDir("mc-title-");
  git(repo, "init", "-q", "-b", "main");
  if (url) git(repo, "remote", "add", "origin", url);
  return repo;
}

test("repoTitle reads the repository's name from an HTTPS origin, capitals and all", () => {
  const repo = repoWithOrigin("https://github.com/Owner/Some-Name.git");
  assert.equal(repoTitle(repo, "some-name"), "Some-Name");
});

test("repoTitle reads the repository's name from an SSH origin", () => {
  const repo = repoWithOrigin("git@github.com:Owner/Some-Name.git");
  assert.equal(repoTitle(repo, "some-name"), "Some-Name");
});

test("repoTitle falls back to the folder's name when the repository has no origin", () => {
  const repo = repoWithOrigin(undefined);
  assert.equal(repoTitle(repo, "some-name"), "some-name");
});

test("repoTitle falls back to the folder's name when the repository is missing", () => {
  assert.equal(repoTitle(join(tempDir("mc-title-"), "nope"), "some-name"), "some-name");
});

const now = new Date(2026, 0, 15, 12, 0, 0).getTime();

function iso(year, month, day, hour, minute) {
  return new Date(year, month, day, hour, minute, 0).toISOString();
}

test("costPerDay returns seven zero-filled buckets, oldest first", () => {
  const days = costPerDay([], 7, now);
  assert.equal(days.length, 7);
  const dates = days.map((day) => day.date);
  assert.deepEqual(dates, [...dates].sort());
  assert.deepEqual(dates, ["2026-01-09", "2026-01-10", "2026-01-11", "2026-01-12", "2026-01-13", "2026-01-14", "2026-01-15"]);
  for (const day of days) assert.deepEqual({ usd: day.usd, runs: day.runs }, { usd: 0, runs: 0 });
});

test("a calendar day with no runs still appears with zeros", () => {
  const runs = [{ at: iso(2026, 0, 15, 9, 0), costUsd: 2 }];
  const days = costPerDay(runs, 7, now);
  const empty = days.find((day) => day.date === "2026-01-12");
  assert.deepEqual(empty, { date: "2026-01-12", usd: 0, runs: 0 });
  const busy = days.find((day) => day.date === "2026-01-15");
  assert.deepEqual(busy, { date: "2026-01-15", usd: 2, runs: 1 });
});

test("runs straddling local midnight land in the correct adjacent day buckets", () => {
  const before = { at: iso(2026, 0, 12, 23, 57), costUsd: 1.5 };
  const after = { at: iso(2026, 0, 13, 0, 3), costUsd: 4 };
  const days = costPerDay([before, after], 7, now);
  const twelfth = days.find((day) => day.date === "2026-01-12");
  const thirteenth = days.find((day) => day.date === "2026-01-13");
  assert.deepEqual(twelfth, { date: "2026-01-12", usd: 1.5, runs: 1 });
  assert.deepEqual(thirteenth, { date: "2026-01-13", usd: 4, runs: 1 });
});

test("ticketLog returns undefined for a ticket that does not exist, so the server can 404", () => {
  const { app, claudeHome } = demo();
  assert.equal(ticketLog(app, claudeHome, "NOPE-1"), undefined);
});

test("ticketLog gives only orchestrator lines for a ticket that is not being built", () => {
  const { app, claudeHome } = demo();
  const log = ticketLog(app, claudeHome, "LJA-5");
  assert.ok(log.length >= 1);
  assert.ok(log.every((step) => step.who === "orchestrator"));
  const ats = log.map((step) => step.at);
  assert.deepEqual(ats, [...ats].map(String).sort());
});

test("ticketLog merges orchestrator lines with the live run's own steps for a building ticket", () => {
  const { app, claudeHome } = demo();
  const log = ticketLog(app, claudeHome, "LJA-7");
  assert.ok(log.some((step) => step.who === "orchestrator" && /started/.test(step.text)));
  assert.ok(log.some((step) => step.who === "builder"));
  assert.ok(log.some((step) => step.who === "Explore how decks are stored"));
  const ats = log.map((step) => step.at);
  assert.deepEqual(ats, [...ats].map(String).sort());
});

test("a tool's output never leaks into a building ticket's steps", () => {
  const { app, claudeHome } = demo();
  const log = ticketLog(app, claudeHome, "LJA-7");
  assert.doesNotMatch(JSON.stringify(log), /LEAK-CANARY-7/);
});

test("two tickets built at once never show each other's steps", () => {
  const { app, claudeHome } = demo();
  const seven = JSON.stringify(ticketLog(app, claudeHome, "LJA-7"));
  const nine = JSON.stringify(ticketLog(app, claudeHome, "LJA-9"));
  assert.match(seven, /decks|importer/);
  assert.doesNotMatch(seven, /Furigana|FuriganaToggle|settings\.test|toggle component/);
  assert.match(nine, /toggle|settings/i);
  assert.doesNotMatch(nine, /Explore how decks|the importer|feature-inventory/);
});

test("ticketLog looks a finished run up by role:attempt and uses that run's session", () => {
  const { app, claudeHome } = demo();
  const log = ticketLog(app, claudeHome, "LJA-2", "verifier:1");
  assert.ok(log.some((step) => step.who === "orchestrator"));
  assert.ok(log.some((step) => step.who === "verifier" && /interrogate/.test(step.text)));
});

test("ticketLog falls back to orchestrator lines plus a not-found note for an unknown run", () => {
  const { app, claudeHome } = demo();
  const log = ticketLog(app, claudeHome, "LJA-2", "builder:99");
  assert.ok(log.some((step) => step.who === "orchestrator" && /was not found/.test(step.text)));
});

test("a building ticket whose live session is missing shows the orchestrator lines and a not-found note", () => {
  const { app, claudeHome } = bareApp("mc-log-nosess-", ({ dir }) => {
    mkdirSync(join(dir, "lock"), { recursive: true });
    writeFileSync(join(dir, "lock/pid"), String(process.pid));
    mkdirSync(join(dir, "worktrees/A-1"), { recursive: true });
    writeFileSync(join(dir, "orchestrator.log"), `2026-01-01T00:00:00.000Z A-1 One: started: Branch agent/A-1\n`);
  });
  const log = ticketLog(app, claudeHome, "A-1");
  assert.ok(log.some((step) => step.who === "orchestrator" && /started/.test(step.text)));
  assert.ok(log.some((step) => step.who === "orchestrator" && /was not found/.test(step.text)));
});

test("the words of an ended command do not move the ticket to another phase", () => {
  const { app, claudeHome } = bareApp("mc-memory-", ({ dir }) => {
    writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: { "A-1": { status: "blocked", branch: "agent/A-1" } }, days: {} }));
    writeFileSync(join(dir, "orchestrator.log"), "2026-01-01T00:00:00.000Z A-1: started\n2026-01-01T00:01:00.000Z A-1: ended a command of the builder that used too much memory: `sh scripts/gates.sh` had taken 4.1 GB, the limit is 4.0 GB\n");
  });
  assert.equal(tickets(app, claudeHome).find((one) => one.id === "A-1").phase, 2);
});

test("a ticket whose own pull request is open reads as merging, in the Deploy phase, carrying the pull request and not needing a decision", async () => {
  const { app, claudeHome } = bareApp("mc-merging-", ({ repo, dir }) => {
    writeFileSync(join(repo, "tickets/ready/A-2.md"), "# Two\n\n## Goal\nTwo.\n");
    writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: { "A-2": { status: "merging", branch: "agent/A-2", pr: { number: 9, url: "https://github.test/me/app/pull/9" } } }, days: {} }));
    writeFileSync(join(dir, "orchestrator.json"), JSON.stringify({ base: "main", merge: "pr" }));
  });
  const found = tickets(app).find((item) => item.id === "A-2");
  assert.equal(found.status, "merging");
  assert.equal(found.phase, 4);
  assert.deepEqual(found.pr, { number: 9, url: "https://github.test/me/app/pull/9" });

  const detail = await ticket(app, claudeHome, "A-2");
  assert.equal(detail.needsDecision, false, "GitHub, not a person, decides a merging ticket's fate");
  assert.equal(detail.prMerge, true);
});

test("a finished ticket in the line to merge says which ticket it waits behind", () => {
  const { app } = bareApp("mc-line-", ({ repo, dir }) => {
    for (const id of ["A-2", "A-3"]) writeFileSync(join(repo, `tickets/ready/${id}.md`), "# One\n");
    const entry = (id, lined) => ({ status: "merging", proof: "github", branch: `agent/${id}`, lined });
    writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: { "A-2": entry("A-2", "2027-01-01T10:02:00Z"), "A-3": entry("A-3", "2027-01-01T10:01:00Z") }, days: {} }));
  });
  const held = Object.fromEntries(tickets(app).map(({ id, held }) => [id, held]));
  assert.equal(held["A-2"], "Waiting for its turn to merge, behind A-3");
  assert.equal(held["A-3"], "Its turn to merge has come");
});

test("without the pr setting, a ticket detail reads prMerge as false", async () => {
  const { app, claudeHome } = bareApp("mc-local-merge-", ({ dir }) => {
    writeFileSync(join(dir, "state.json"), JSON.stringify({ tickets: {}, days: {} }));
    writeFileSync(join(dir, "orchestrator.json"), JSON.stringify({ base: "main" }));
  });
  const detail = await ticket(app, claudeHome, "A-1");
  assert.equal(detail.prMerge, false);
});

test("every run of a ticket names the models it was billed on, from its record, else its saved output, else the name asked for", async () => {
  const runs = [
    { ticket: "A-1", role: "builder", attempt: 1, model: "sonnet", models: ["claude-sonnet-5-6", "claude-opus-5-6[1m]"] },
    { ticket: "A-1", role: "builder", attempt: 2, model: "sonnet" },
    { ticket: "A-1", role: "builder", attempt: 3, model: "sonnet" },
    { ticket: "A-1", role: "verifier", attempt: 3, model: "opus", log: "kept-elsewhere.json" },
  ];
  const { app, claudeHome } = bareApp("mc-models-", ({ dir }) => {
    mkdirSync(join(dir, "logs"));
    writeFileSync(join(dir, "runs.jsonl"), runs.map((run) => `${JSON.stringify(run)}\n`).join(""));
    writeFileSync(join(dir, "logs/A-1-builder-2.json"), JSON.stringify({ modelUsage: { "claude-opus-4-8[1m]": { costUSD: 0.5 }, "claude-sonnet-5": { costUSD: 3 } } }));
    writeFileSync(join(dir, "logs/kept-elsewhere.json"), JSON.stringify({ modelUsage: { "claude-opus-4-8": { costUSD: 1 }, "claude-opus-4-8[1m]": { costUSD: 0.2 } } }));
  });
  const { phases, crew } = await ticket(app, claudeHome, "A-1");
  assert.deepEqual(phases.Build.runs.map((run) => run.model), ["Sonnet 5.6, helpers on Opus 5.6", "Sonnet 5, helpers on Opus 4.8", "sonnet"]);
  assert.deepEqual(phases.Test.runs.map((run) => run.model), ["Opus 4.8"]);
  assert.deepEqual(crew.map((member) => member.model), ["Sonnet 5.6, helpers on Opus 5.6", "Sonnet 5, helpers on Opus 4.8", "sonnet", "Opus 4.8"]);
});

test("a builder whose helper cost more than it did is still named on its own model, in its run row and in the crew", async () => {
  const { app, claudeHome } = demo();
  const { runs, crew } = await ticket(app, claudeHome, "LJA-1");
  assert.equal(runs[0].model, "Sonnet 5.6, helpers on Opus 5.6");
  assert.equal(crew.find((member) => member.name === "Builder").model, "Sonnet 5.6, helpers on Opus 5.6");
});

test("a helper in a run's story is named with its own model in words", async () => {
  const { app, claudeHome } = demo();
  const { phases } = await ticket(app, claudeHome, "LJA-2");
  assert.deepEqual(phases.Build.runs[0].activity.subagents.map((agent) => agent.model), ["Sonnet 5"]);
});

test("the after cursor returns only strictly newer steps, and the log is capped at the newest 200", () => {
  const { app, claudeHome } = bareApp("mc-log-cap-", ({ dir }) => {
    const lines = [];
    for (let index = 0; index < 250; index += 1) {
      const at = new Date(Date.UTC(2026, 0, 1, 0, 0, 0) + index * 1000).toISOString();
      lines.push(`${at} A-1 One: step ${String(index).padStart(3, "0")}`);
    }
    writeFileSync(join(dir, "orchestrator.log"), `${lines.join("\n")}\n`);
  });
  const log = ticketLog(app, claudeHome, "A-1");
  assert.equal(log.length, 200);
  assert.ok(log[0].text.endsWith("step 050"));
  assert.ok(log.at(-1).text.endsWith("step 249"));
  const cut = log[100].at;
  const after = ticketLog(app, claudeHome, "A-1", undefined, cut);
  assert.ok(after.every((step) => String(step.at) > cut));
  assert.ok(after.length < 200);
  assert.ok(after.every((step) => !log.slice(0, 101).some((seen) => seen.at === step.at && seen.text === step.text)));
});

test("a merged ticket is shown from its decision log entry, its runs and its pull request, with no phase story", async () => {
  const { app, claudeHome } = demo();
  const listed = tickets(app, claudeHome).find((item) => item.id === "LJA-1");
  assert.equal(listed.status, "merged");
  assert.equal(listed.title, "Kana drill");
  assert.equal(listed.log.decided.length, 3);
  assert.equal(listed.change, "new");
  assert.equal(listed.pr.url, "https://github.com/demo/Learn-Japanese-Anki/pull/12");
  assert.ok(listed.models.length > 0 && listed.cost > 0 && listed.attempts === 1);
  const full = await ticket(app, claudeHome, "LJA-1");
  assert.equal(full.phases, undefined);
  assert.equal(full.runs.length, 2);
  const linked = tickets(app, claudeHome).find((item) => item.id === "LJA-3");
  assert.equal(linked.pr, undefined);
});
