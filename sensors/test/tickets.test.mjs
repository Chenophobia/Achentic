import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { forecastIds, nextId } from "../lib/tickets.mjs";

function put(repo, path, text) {
  mkdirSync(join(repo, dirname(path)), { recursive: true });
  writeFileSync(join(repo, path), text);
}

function achRepo() {
  const repo = join(mkdtempSync(join(tmpdir(), "tickets-")), "ACH");
  for (let n = 1; n <= 9; n += 1) put(repo, `tickets/ready/ACH-${n}.md`, `# Ticket ${n}\n`);
  return repo;
}

test("with ACH-1 to ACH-9 in the repository and three files in the inbox, they read ACH-10, ACH-11 and ACH-12", () => {
  assert.deepEqual(forecastIds(achRepo(), 3), ["ACH-10", "ACH-11", "ACH-12"]);
});

test("forecastIds also counts numbers already taken under tickets/rejected and loose under tickets/", () => {
  const repo = achRepo();
  put(repo, "tickets/rejected/ACH-20.md", "# Rejected\n");
  put(repo, "tickets/ACH-25.md", "# Loose\n");
  assert.deepEqual(forecastIds(repo, 3), ["ACH-26", "ACH-27", "ACH-28"]);
});

test("forecastIds predicts the same ids the orchestrator gives one at a time as it drains the inbox", () => {
  const repo = achRepo();
  const names = ["a-first-idea.md", "b-second-idea.md", "c-third-idea.md"];
  const forecast = forecastIds(repo, names.length);
  const given = names.map((name) => {
    const id = nextId(repo);
    put(repo, `tickets/ready/${id}.md`, `# ${name}\n`);
    return id;
  });
  assert.deepEqual(given, forecast);
});
