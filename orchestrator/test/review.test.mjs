import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checklist, checklistItems, markdown, marker, verifierAsk } from "../lib/checklist.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { review } from "../lib/review.mjs";
import { openState } from "../lib/state.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const GATES = "$ sh scripts/gates.sh\ngate: typecheck (strict)\ngate: no comments\nnoise\ngate: tests\ngates: ok\n\nexit 0\n";
const BROWSER = "$ node tools/verify/drive.mjs all\n[auth] signed in\n[auth] PASS\n[map] FAIL: Error: no heading\n    at run\ndrive: 1 of 2 flow(s) failed\n\nexit 1\n";
const VERDICT = [
  "Ran everything.",
  "",
  "CHECK done-check 1: PASS - the count shows on the page",
  "CHECK done-check 2: N/A - could not reach the empty state",
  "CHECK typing: PASS — no assertion added",
  "CHECK comments: PASS - none | added",
  "CHECK subtract: FAIL - the old counter is still there",
  "CHECK lean: PASS - nothing repeated",
  "VERDICT: PASS+NOTES",
].join("\n");
const ADR = '---\ntitle: "T-1: Thing"\nwinner: "Sceptic"\nlenses: [sceptic, speed]\n---\n\n# T-1: Thing\n';

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function states(list, key) {
  return list.rows.filter((row) => row.key === key).map((row) => [row.label, row.state]);
}

test("the checklist has one row per gate, per browser flow and per verifier line, in the file's order", () => {
  const list = checklist(checklistItems(), { gates: GATES, browser: BROWSER, verdict: VERDICT, runs: [{ role: "builder", attempt: 2, costUsd: 3 }, { role: "verifier", attempt: 2, costUsd: 1.5 }] });
  assert.equal(list.verdict, "PASS+NOTES");
  assert.deepEqual(states(list, "gates"), [["Gate: typecheck (strict)", "pass"], ["Gate: no comments", "pass"], ["Gate: tests", "pass"]]);
  assert.deepEqual(states(list, "browser"), [["Browser flow: auth", "pass"], ["Browser flow: map", "fail"]]);
  assert.equal(list.rows.find((row) => row.label === "Browser flow: map").reason, "Error: no heading");
  assert.deepEqual(states(list, "done-check"), [["Done-check 1", "pass"], ["Done-check 2", "na"]]);
  assert.deepEqual(states(list, "subtract"), [["Subtract first", "fail"]]);
  assert.equal(list.rows.find((row) => row.key === "typing").reason, "no assertion added");
  assert.deepEqual(states(list, "notes"), [["Notes match the code", "missing"]]);
  assert.deepEqual(states(list, "arena"), [["Arena", "na"]]);
  assert.deepEqual([list.attempts, list.costUsd], [2, 4.5]);
  assert.deepEqual([...new Set(list.rows.map((row) => row.key))], checklistItems().map((item) => item.key));
});

test("a failed gate run marks the gate it stopped at, and a ticket from before the checklist still gets every row", () => {
  const red = checklist(checklistItems(), { gates: "$ sh scripts/gates.sh\ngate: typecheck (strict)\ngate: no comments\nfound one\n\nexit 1\n" });
  assert.deepEqual(states(red, "gates"), [["Gate: typecheck (strict)", "pass"], ["Gate: no comments", "fail"]]);
  const plain = checklist(checklistItems(), { gates: "$ make check\nfine\n\nexit 0\n", verdict: "Looked fine.\n\nVERDICT: PASS" });
  assert.deepEqual(plain.rows.filter((row) => row.key === "gates").map((row) => [row.state, row.reason]), [["pass", "make check exited 0"]]);
  assert.deepEqual(states(plain, "browser"), [["Browser flow", "na"]]);
  assert.ok(checklistItems().filter((item) => item.from === "verifier").every((item) => plain.rows.find((row) => row.key === item.key).state === "missing"));
  assert.deepEqual(states(checklist(checklistItems(), {}), "gates"), [["Gate", "missing"]]);
});

test("an arena ticket lists its lenses, its winner and a link to the decision record", () => {
  const list = checklist(checklistItems(), { gates: GATES, verdict: VERDICT, adr: ADR, adrPath: "docs/adr/T-1.md" });
  assert.deepEqual(list.rows.filter((row) => row.key === "arena").map((row) => [row.label, row.reason]), [["Arena: lenses", "sceptic, speed"], ["Arena: winner", "Sceptic"], ["Arena: decision record", "docs/adr/T-1.md"]]);
  const text = markdown({ id: "T-1", title: "Thing", verdict: VERDICT, link: (path) => `https://example.test/blob/abc/${path}` }, list);
  assert.ok(text.startsWith(`${marker("T-1")}\n### T-1 Thing: PASS+NOTES\n`));
  assert.match(text, /\| Arena: decision record \| ✅ pass \| \[docs\/adr\/T-1\.md\]\(https:\/\/example\.test\/blob\/abc\/docs\/adr\/T-1\.md\) \|/);
  assert.match(text, /\| No comments in plain code \| ✅ pass \| none \\\| added \|/);
  assert.match(text, /\| Subtract first \| ❌ fail \| the old counter is still there \|/);
  assert.match(text, /no record of the agent runs/);
  assert.match(text, /<details><summary>The verifier's report in full<\/summary>\n\nRan everything\./);
  const stalled = checklist(checklistItems(), { runs: [{ role: "researcher", costUsd: 1 }] });
  assert.deepEqual(states(stalled, "arena"), [["Arena", "missing"]]);
});

test("the verifier is asked for every verifier line of the checklist file", async () => {
  const ask = verifierAsk(checklistItems());
  for (const item of checklistItems().filter((entry) => entry.from === "verifier")) assert.ok(ask.includes(`${item.key}${item.each ? " <number>" : ""} (${item.ask})`), item.key);
  const root = mkdtempSync(join(tmpdir(), "review-prompt-"));
  const repo = join(root, "app");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(join(repo, "scripts"));
  writeFileSync(join(repo, "scripts/gates.sh"), "true\n");
  writeFileSync(join(repo, "tickets/ready/001-thing.md"), "# Thing\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify([{ write: { "feature.txt": "x" }, commit: true }, { result: "fine\n\nVERDICT: PASS" }]));
  process.env.FAKE_PLAN = planFile;
  const config = { repo, base: "main", gates: "sh scripts/gates.sh", claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus", dailyCap: 3, buildMaxUsd: 6, verdictMaxUsd: 4, maxAttempts: 3, buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, gatesTimeoutMs: 20_000 };
  assert.equal(await runOnce(config, openState(join(root, "state"))), "review");
  const calls = readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.ok(calls[1][1].includes(ask));
  assert.ok(calls[1][1].indexOf(ask) < calls[1][1].indexOf("End your reply with exactly one line"));
});

function pushed() {
  const root = mkdtempSync(join(tmpdir(), "review-"));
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
