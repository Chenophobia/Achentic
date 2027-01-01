import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checklist, checklistItems, markdown, marker } from "../lib/checklist.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { review } from "../lib/review.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const GATES = "$ sh scripts/gates.sh\ngate: typecheck (strict)\ngate: no comments\nnoise\ngate: tests\ngates: ok\n\nexit 0\n";
const BROWSER = "$ node tools/verify/drive.mjs all\n[auth] signed in\n[auth] PASS\n[map] FAIL: Error: no heading\n    at run\ndrive: 1 of 2 flow(s) failed\n\nexit 1\n";
const VERDICT = [
  "Ran everything.",
  "",
  "LINE 1: PASS - the count shows on the page",
  "LINE 2: DOES NOT APPLY - there is no empty state",
  "POINT 1: PASS — no assertion added",
  "POINT 2: PASS - none | added",
  "POINT 4: FAIL - the old counter is still there",
  "VERDICT: PASS+NOTES",
].join("\n");
const ADR = '---\ntitle: "T-1: Thing"\nwinner: "Sceptic"\nlenses: [sceptic, speed]\n---\n\n# T-1: Thing\n';

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function states(list, key) {
  return list.rows.filter((row) => row.key === key).map((row) => [row.label, row.state]);
}

test("the checklist has one row per gate, per check flow and per verifier line, in the file's order", () => {
  const list = checklist(checklistItems(), { gates: GATES, check: BROWSER, verdict: VERDICT, runs: [{ role: "builder", attempt: 2, costUsd: 3 }, { role: "verifier", attempt: 2, costUsd: 1.5 }] });
  assert.equal(list.verdict, "PASS+NOTES");
  assert.deepEqual(states(list, "gates"), [["Gate: typecheck (strict)", "pass"], ["Gate: no comments", "pass"], ["Gate: tests", "pass"]]);
  assert.deepEqual(states(list, "check"), [["Check: auth", "pass"], ["Check: map", "fail"]]);
  assert.equal(list.rows.find((row) => row.label === "Check: map").reason, "Error: no heading");
  assert.deepEqual(states(list, "line"), [["Line 1", "pass"], ["Line 2", "na"]]);
  assert.deepEqual(states(list, "point"), [["It does what it promised", "pass"], ["Nothing else broke", "pass"], ["It holds up", "missing"], ["The old parts are gone", "fail"], ["It follows our code rules", "missing"], ["The notes are honest", "missing"]]);
  assert.equal(list.rows.find((row) => row.label === "It does what it promised").reason, "no assertion added");
  assert.deepEqual(states(list, "arena"), [["Arena", "na"]]);
  assert.deepEqual([list.attempts, list.costUsd], [2, 4.5]);
  assert.deepEqual([...new Set(list.rows.map((row) => row.key))], checklistItems().map((item) => item.key));
});

test("a failed gate run marks the gate it stopped at, and a ticket from before the checklist still gets every row", () => {
  const red = checklist(checklistItems(), { gates: "$ sh scripts/gates.sh\ngate: typecheck (strict)\ngate: no comments\nfound one\n\nexit 1\n" });
  assert.deepEqual(states(red, "gates"), [["Gate: typecheck (strict)", "pass"], ["Gate: no comments", "fail"]]);
  const plain = checklist(checklistItems(), { gates: "$ make check\nfine\n\nexit 0\n", verdict: "Looked fine.\n\nVERDICT: PASS" });
  assert.deepEqual(plain.rows.filter((row) => row.key === "gates").map((row) => [row.state, row.reason]), [["pass", "make check exited 0"]]);
  assert.deepEqual(states(plain, "check"), [["Check", "na"]]);
  assert.ok(checklistItems().filter((item) => item.from === "verifier").every((item) => plain.rows.find((row) => row.key === item.key).state === "missing"));
  assert.deepEqual(states(checklist(checklistItems(), {}), "gates"), [["Gate", "missing"]]);
});

test("an arena ticket lists its lenses, its winner and a link to the decision record", () => {
  const list = checklist(checklistItems(), { gates: GATES, verdict: VERDICT, adr: ADR, adrPath: "docs/adr/T-1.md" });
  assert.deepEqual(list.rows.filter((row) => row.key === "arena").map((row) => [row.label, row.reason]), [["Arena: lenses", "sceptic, speed"], ["Arena: winner", "Sceptic"], ["Arena: decision record", "docs/adr/T-1.md"]]);
  const text = markdown({ id: "T-1", title: "Thing", verdict: VERDICT, link: (path) => `https://example.test/blob/abc/${path}` }, list);
  assert.ok(text.startsWith(`${marker("T-1")}\n### T-1 Thing: PASS+NOTES\n`));
  assert.match(text, /\| Arena: decision record \| ✅ pass \| \[docs\/adr\/T-1\.md\]\(https:\/\/example\.test\/blob\/abc\/docs\/adr\/T-1\.md\) \|/);
  assert.match(text, /\| Nothing else broke \| ✅ pass \| none \\\| added \|/);
  assert.match(text, /\| The old parts are gone \| ❌ fail \| the old counter is still there \|/);
  assert.match(text, /no record of the agent runs/);
  assert.match(text, /<details><summary>The verifier's report in full<\/summary>\n\nRan everything\./);
  const stalled = checklist(checklistItems(), { runs: [{ role: "researcher", costUsd: 1 }] });
  assert.deepEqual(states(stalled, "arena"), [["Arena", "missing"]]);
});

test("an arena ticket in a project with no place for a record page still names its winner", () => {
  const list = checklist(checklistItems(), { gates: GATES, verdict: VERDICT, decision: "Scores.\n\nWINNER: Sceptic\n", runs: [{ role: "researcher", costUsd: 1 }] });
  assert.deepEqual(list.rows.filter((row) => row.key === "arena").map((row) => [row.label, row.state, row.reason]), [["Arena: winner", "pass", "Sceptic"]]);
});

test("a decision the architect made alone gives only the decision record row", () => {
  const list = checklist(checklistItems(), { gates: GATES, verdict: VERDICT, adr: '---\ntitle: "T-1: Thing"\n---\n\n# T-1: Thing\n', adrPath: "docs/adr/T-1.md" });
  assert.deepEqual(list.rows.filter((row) => row.key === "arena").map((row) => [row.label, row.state, row.reason]), [["Arena: decision record", "pass", "docs/adr/T-1.md"]]);
});

function pushed() {
  const root = tempDir("review-");
  const origin = join(root, "origin.git");
  const repo = join(root, "app");
  git(root, "init", "-q", "--bare", "-b", "main", origin);
  git(root, "init", "-q", "-b", "main", repo);
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "remote", "add", "origin", origin);
  const save = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  save("docs/work/T-9/4-test/verdict.md", "old\n\nVERDICT: PASS\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  git(repo, "push", "-q", "origin", "main");
  git(repo, "switch", "-q", "-c", "work");
  for (const id of ["T-2", "T-1"]) {
    save(`docs/work/${id}/1-plan/ticket.md`, `# Thing ${id}\n`);
    save(`docs/work/${id}/4-test/gates.txt`, GATES);
    save(`docs/work/${id}/4-test/verdict.md`, `${VERDICT}\n`);
  }
  save("docs/adr/T-1.md", ADR);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "tickets");
  git(repo, "push", "-q", "origin", "work");
  const gh = join(root, "gh");
  mkdirSync(gh);
  process.env.FAKE_GH = gh;
  const pull = { number: 7, head: { ref: "work", sha: git(repo, "rev-parse", "HEAD") }, base: { ref: "main", repo: { html_url: "https://github.test/me/app" } } };
  writeFileSync(join(gh, "pulls.json"), JSON.stringify([pull]));
  const state = openState(join(root, "state"));
  state.recordRun({ ticket: "T-1", role: "builder", attempt: 1, costUsd: 2 });
  const calls = () => readFileSync(join(gh, "calls"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const comments = () => JSON.parse(readFileSync(join(gh, "comments.json"), "utf8"));
  return { repo, gh, pull, state, calls, comments, save, config: { repo, base: "work", ghBin: join(here, "fake-gh.mjs") } };
}

test("review posts one comment per ticket the pull request adds, then leaves them alone until something changes", async () => {
  const { repo, gh, pull, state, calls, comments, save, config } = pushed();
  assert.equal(await review(config, state), "pull request #7: 2 posted");
  assert.equal(calls()[0].path, "repos/{owner}/{repo}/pulls?state=open&head={owner}:work");
  assert.deepEqual(comments().map((comment) => comment.body.split("\n")[1]), ["### T-1 Thing T-1: PASS+NOTES", "### T-2 Thing T-2: PASS+NOTES"]);
  const [first] = comments();
  assert.match(first.body, /\| Gate: tests \| ✅ pass \|/);
  assert.match(first.body, /Attempts: 1 · Cost: \$2\.00/);
  assert.ok(first.body.includes(`(https://github.test/me/app/blob/work/docs/adr/T-1.md)`));
  assert.ok(!comments().some((comment) => comment.body.includes("T-9")));

  assert.equal(await review(config, state), "pull request #7: 2 unchanged");
  assert.equal(calls().filter((call) => call.method !== "GET").length, 2);

  save("docs/work/T-2/4-test/verdict.md", "Merged by hand.\n\nVERDICT: OVERRIDE\n");
  git(repo, "commit", "-q", "-am", "override");
  writeFileSync(join(gh, "pulls.json"), JSON.stringify([{ ...pull, head: { ref: "work", sha: git(repo, "rev-parse", "HEAD") } }]));
  assert.equal(await review(config, state), "pull request #7: 1 unchanged, 1 updated");
  assert.equal(comments().length, 2);
  assert.match(comments()[1].body, /### T-2 Thing T-2: OVERRIDE/);
});

test("review says so when there is no pull request, and a failing gh never throws", async () => {
  const { gh, state, config } = pushed();
  writeFileSync(join(gh, "pulls.json"), "[]");
  assert.equal(await review(config, state), "no open pull request for work");
  writeFileSync(join(gh, "down"), "");
  assert.equal(await review(config, state), "failed");
  assert.match(readFileSync(join(state.dir, "orchestrator.log"), "utf8"), /review failed: gh api repos\/\{owner\}\/\{repo\}\/pulls\S+ exited 1: HTTP 401/);
});
