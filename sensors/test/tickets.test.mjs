import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { addTo, forecastIds, joinReason, nextId, previewPath } from "../lib/tickets.mjs";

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

test("addTo reads a join target like Depends on, and ignores a line that names no real ticket", () => {
  assert.equal(addTo("# Fix\n\nAdd to: ACH-7\n"), "ACH-7");
  assert.equal(addTo("# Fix\n\nadd to:  ACH-7.\n"), "ACH-7");
  assert.equal(addTo("# Fix\n\nAdd to: <id of a waiting ticket>\n"), undefined);
  assert.equal(addTo("# Fix\n\nNo such line here.\n"), undefined);
});

test("previewPath reads the Preview line, like Depends on, and ignores a ticket with none", () => {
  assert.equal(previewPath("# Fix\n\nPreview: /talk\n"), "/talk");
  assert.equal(previewPath("# Fix\n\npreview:  #/overview.\n"), "#/overview");
  assert.equal(previewPath("# Fix\n\nNo such line here.\n"), undefined);
});

test("joinReason says why a ticket cannot be joined, and nothing when it can", () => {
  const repo = achRepo();
  put(repo, "tickets/rejected/ACH-20.md", "# Rejected\n");
  const tickets = {
    "ACH-5": { status: "review" },
    "ACH-6": { status: "rejected" },
  };
  assert.equal(joinReason(repo, tickets, "ACH-1"), undefined);
  assert.equal(joinReason(repo, tickets, "ACH-5"), "started");
  assert.equal(joinReason(repo, tickets, "ACH-6"), "rejected");
  assert.equal(joinReason(repo, tickets, "ACH-20"), "rejected");
  assert.equal(joinReason(repo, tickets, "ACH-99"), "not a ticket here");
});
