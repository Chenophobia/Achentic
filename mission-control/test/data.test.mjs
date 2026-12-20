import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { costPerDay, repoTitle } from "../lib/data.mjs";

function git(repo, ...args) {
  execFileSync("git", args, { cwd: repo, encoding: "utf8" });
}

function repoWithOrigin(url) {
  const repo = mkdtempSync(join(tmpdir(), "mc-title-"));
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
  assert.equal(repoTitle(join(mkdtempSync(join(tmpdir(), "mc-title-")), "nope"), "some-name"), "some-name");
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
