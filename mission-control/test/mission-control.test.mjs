import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createMissionControl } from "../server.mjs";
import { tempDir } from "../../orchestrator/test/temp.mjs";

let root;
let base;
let server;
let locked;
let lockedBase;

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function line(type, content, extra = {}) {
  return JSON.stringify({ type, timestamp: "2026-11-23T10:00:00.000Z", message: { role: type, content, ...extra } });
}

function fixture() {
  root = tempDir("mc-");
  const repo = join(root, "work/notes");
  const dir = join(root, "home/notes");
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  mkdirSync(join(repo, "docs/verdicts"), { recursive: true });
  mkdirSync(join(dir, "logs"), { recursive: true });
  writeFileSync(join(repo, "tickets/ready/001-count.md"), "# Note count\n\n## Goal\nSee how many.\n");
  writeFileSync(join(repo, "tickets/ready/002-export.md"), "# Export notes\n");
  writeFileSync(join(repo, "tickets/ready/003-search.md"), "# Search\n");
  writeFileSync(join(repo, "docs/verdicts/verdict-001-count.md"), "Looked fine.\n\nVERDICT: PASS\n");
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  writeFileSync(join(repo, "tickets/ready/NOT-4.md"), "# Short id\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "ticket");
  git(repo, "switch", "-q", "-c", "agent/NOT-4");
  for (const [path, text] of [["2-design/design.md", "Chose the simple shape.\n"], ["3-build/report.md", "Did it.\n"], ["4-test/gates.txt", "$ sh scripts/gates.sh\ngate: tests\ngates: ok\n\nexit 0\n"], ["4-test/verdict.md", "VERDICT: PASS\n"]]) {
    mkdirSync(join(repo, "docs/work/NOT-4", path, ".."), { recursive: true });
    writeFileSync(join(repo, "docs/work/NOT-4", path), text);
  }
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "work");
  git(repo, "switch", "-q", "main");
  writeFileSync(join(dir, "repo"), repo);
  writeFileSync(join(dir, "state.json"), JSON.stringify({
    tickets: {
      "001-count": { status: "review", branch: "agent/001-count", verdict: "PASS", attempts: 1 },
      "002-export": { status: "blocked", branch: "agent/002-export", reason: "Change touches protected files: biome.json\nmore" },
      "NOT-4": { status: "review", branch: "agent/NOT-4", verdict: "PASS", attempts: 1 },
    },
    days: {},
  }));
  const at = new Date().toISOString();
  writeFileSync(join(dir, "runs.jsonl"), [
    { at, ticket: "001-count", role: "builder", attempt: 1, model: "sonnet", ok: true, costUsd: 1.5, wallMs: 120000 },
    { at, ticket: "001-count", role: "verifier", attempt: 1, model: "opus", ok: true, costUsd: 1.25, verdict: "PASS" },
  ].map((row) => JSON.stringify(row)).join("\n"));
  writeFileSync(join(dir, "orchestrator.log"), [
    `${at} notes 001-count: started: Branch agent/001-count`,
    `${at} notes 001-count: attempt 1 · gates passed`,
    `${at} notes 001-count: ready to merge (PASS)`,
    `${at} notes 002-export: blocked: Change touches protected files: biome.json`,
  ].join("\n"));
  writeFileSync(join(dir, "logs/001-count-builder-1.json"), JSON.stringify({ result: "Built the count.", session_id: "sess-1" }));
  const project = join(root, "claude/projects/-work-notes");
  mkdirSync(join(project, "sess-1/subagents"), { recursive: true });
  writeFileSync(join(project, "sess-1.jsonl"), [
    line("user", "<command-name>/pstack:poteto-mode</command-name> Implement the ticket"),
    line("assistant", [{ type: "tool_use", name: "Read", input: { file_path: "/x/pstack/1.0/skills/poteto-mode/playbooks/feature.md" } }], { model: "claude-sonnet-5" }),
    line("assistant", [{ type: "tool_use", name: "Agent", input: { description: "Explore the page", subagent_type: "Explore", model: "haiku" } }], { model: "claude-sonnet-5" }),
    line("assistant", [{ type: "tool_use", name: "Edit", input: { file_path: `${repo}/public/index.html` } }], { model: "claude-sonnet-5" }),
    line("assistant", [{ type: "tool_use", name: "Bash", input: { command: "npm run gates" } }], { model: "claude-sonnet-5" }),
    "not json at all",
  ].join("\n"));
  writeFileSync(join(project, "sess-1/subagents/agent-a1.jsonl"), line("assistant", [{ type: "tool_use", name: "Grep", input: { pattern: "count" } }], { model: "claude-haiku-5" }));
  writeFileSync(join(project, "sess-1/subagents/agent-a1.meta.json"), JSON.stringify({ description: "Explore the page", agentType: "Explore" }));
  return { home: join(root, "home"), claudeHome: join(root, "claude") };
}

async function listen(config) {
  const made = createMissionControl(config);
  await new Promise((resolve) => made.listen(0, "127.0.0.1", resolve));
  return { made, url: `http://127.0.0.1:${made.address().port}` };
}

let sharedConfig;

before(async () => {
  sharedConfig = fixture();
  ({ made: server, url: base } = await listen({ ...sharedConfig, token: "" }));
  ({ made: locked, url: lockedBase } = await listen({ ...sharedConfig, token: "open-sesame" }));
});

after(() => {
  server.close();
  locked.close();
});

const get = async (path) => (await fetch(base + path)).json();
const post = (path, body, headers = {}) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("overview and ticket list show each ticket in its phase", async () => {
  const [app] = await get("/api/overview");
  assert.equal(app.name, "notes");
  assert.deepEqual(app.tally, { merged: 1, blocked: 1, queued: 1, review: 1 });
  assert.equal(app.today.runs, 2);
  assert.equal(app.today.usd, 2.75);
  const list = await get("/api/apps/notes/tickets");
  const brief = Object.fromEntries(list.map((item) => [item.id, [item.status, item.phase, item.title]]));
  assert.deepEqual(brief["001-count"], ["merged", 5, "Note count"]);
  assert.deepEqual(brief["002-export"], ["blocked", 2, "Export notes"]);
  assert.deepEqual(brief["003-search"], ["queued", 0, "Search"]);
  assert.deepEqual(brief["NOT-4"], ["review", 4, "Short id"]);
  assert.equal(list.find((item) => item.id === "002-export").reason, "Change touches protected files: biome.json");
});

test("a project with no lock held, no waiting.json and a ticket a run could start now reads a stopped run, with the default start command", async () => {
  const [app] = await get("/api/overview");
  assert.equal(app.run.state, "stopped");
  assert.equal(app.run.ready, 1, "only 003-search has nothing standing in its way");
  assert.match(app.run.command, /orchestrator\.mjs run --all --repo .*\/work\/notes$/);
});

test("ACHENTIC_MC_RUN_COMMAND, templated with {repo}, replaces the default start command shown for a stopped run", async () => {
  const { made, url } = await listen({ ...sharedConfig, token: "", runCommand: "ssh mac-mini run-tickets.sh {repo}" });
  try {
    const [app] = await (await fetch(`${url}/api/overview`)).json();
    assert.equal(app.run.command, `ssh mac-mini run-tickets.sh ${app.repo}`);
  } finally {
    made.close();
  }
});

test("the ticket list says who worked on each ticket and in which role", async () => {
  const list = await get("/api/apps/notes/tickets");
  const crew = list.find((ticket) => ticket.id === "001-count").crew;
  assert.deepEqual(crew.map((member) => [member.name, member.role, member.state]), [
    ["Builder", "frontend", "left"],
    ["Explore the page", "research", "left"],
    ["Verifier", "review", "left"],
    ["Gates", "qa", "left"],
  ]);
  assert.deepEqual(list.find((ticket) => ticket.id === "003-search").crew, []);
  assert.deepEqual((await get("/api/apps/notes/tickets/001-count")).crew, crew);
});

test("a ticket is laid out by phase: plan, design note, build, test files, deploy", async () => {
  const detail = await get("/api/apps/notes/tickets/001-count");
  assert.deepEqual(detail.timeline.map((event) => event.text), ["started: Branch agent/001-count", "attempt 1 · gates passed", "ready to merge (PASS)"]);
  const { Plan, Design, Build, Test, Deploy } = detail.phases;
  assert.match(Plan.text, /^# Note count/);
  assert.equal(Plan.origin, "You");
  assert.equal(Design.note, "");
  assert.equal(Build.note, "Built the count.");
  assert.match(Test.verdict, /VERDICT: PASS/);
  assert.equal(Test.runs.length, 1);
  assert.ok(Deploy.merged.commit);
  assert.deepEqual(detail.skills.Build, ["pstack:poteto-mode", "playbook: feature"]);
  const [builder] = Build.runs;
  assert.deepEqual(builder.activity.tools, { Read: 1, Agent: 1, Edit: 1, Bash: 1 });
  assert.deepEqual(builder.activity.files, ["public/index.html"]);
  assert.deepEqual(builder.activity.commands.map((command) => command.text), ["npm run gates"]);
  assert.equal(builder.activity.subagents[0].description, "Explore the page");
  assert.deepEqual(builder.activity.subagents[0].models, ["claude-haiku-5"]);
  assert.equal(Test.runs[0].activity, undefined);

  const phased = await get("/api/apps/notes/tickets/NOT-4");
  assert.equal(phased.phases.Design.note.trim(), "Chose the simple shape.");
  assert.equal(phased.phases.Build.note.trim(), "Did it.");
  assert.match(phased.phases.Test.gates, /gates: ok/);
  assert.match(phased.phases.Test.verdict, /VERDICT: PASS/);
  const review = phased.phases.Test.checklist;
  assert.equal(review.verdict, "PASS");
  assert.deepEqual([...new Set(review.rows.map((row) => row.key))], ["gates", "check", "done-check", "typing", "comments", "subtract", "lean", "notes", "docs", "arena"]);
  assert.equal(review.rows.find((row) => row.key === "gates").state, "pass");
  assert.match(review.spent, /^Attempts/);
  assert.equal(phased.phases.Deploy.ready, true);
  assert.equal(phased.phases.Deploy.merged, undefined);
  assert.equal((await fetch(`${base}/api/apps/notes/tickets/999-nope`)).status, 404);
  assert.equal((await fetch(`${base}/api/apps/elsewhere/tickets`)).status, 404);
});

test("the log endpoint shapes a ticket's steps, 404s an unknown ticket, and honours after and run", async () => {
  assert.equal((await fetch(`${base}/api/apps/notes/tickets/999-nope/log`)).status, 404);
  const response = await fetch(`${base}/api/apps/notes/tickets/001-count/log`);
  assert.equal(response.status, 200);
  const steps = await response.json();
  assert.ok(Array.isArray(steps) && steps.length >= 1);
  for (const step of steps) assert.deepEqual(Object.keys(step).sort(), ["at", "text", "who"]);
  assert.ok(steps.every((step) => step.who === "orchestrator"));
  const ats = steps.map((step) => step.at);
  assert.deepEqual(ats, [...ats].map(String).sort());
  assert.ok(steps.every((step) => step.text.length <= 161));

  const none = await get("/api/apps/notes/tickets/001-count/log?after=2999-01-01T00:00:00.000Z");
  assert.equal(none.length, 0);
  const since = await get("/api/apps/notes/tickets/001-count/log?after=2000-01-01T00:00:00.000Z");
  assert.deepEqual(since, steps);

  const run = await get("/api/apps/notes/tickets/001-count/log?run=builder:1");
  assert.ok(run.some((step) => step.who === "builder" && step.text === "Bash npm run gates"));
  assert.ok(run.some((step) => step.who === "Explore the page" && /Grep/.test(step.text)));
  assert.ok(run.some((step) => step.who === "orchestrator"));
});

test("the server refuses to file a ticket, as any unknown address is, and the inbox stays empty", async () => {
  const refused = await post("/api/apps/notes/tickets", { title: "Dark mode!", goal: "A dark page.", doneCheck: "Toggle flips it." });
  assert.equal(refused.status, 404);
  assert.ok(!existsSync(join(root, "home/notes/inbox")));
  assert.equal(git(join(root, "work/notes"), "status", "--porcelain"), "");
});

test("a file dropped in the inbox by hand still shows as an idea with no number, and its panel opens", async () => {
  mkdirSync(join(root, "home/notes/inbox"), { recursive: true });
  writeFileSync(join(root, "home/notes/inbox/9000000000000-dark-mode.md"), "# Dark mode!\n\n## Goal\nA dark page.\n");
  const list = await get("/api/apps/notes/tickets");
  assert.equal(list[0].status, "waiting");
  assert.equal(list[0].title, "Dark mode!");
  assert.equal(list[0].forecastId, "NOT-5");
  assert.equal(list[0].number, 5);
  const detail = await get(`/api/apps/notes/tickets/${list[0].id}`);
  assert.match(detail.phases.Plan.text, /^# Dark mode!/);
});

test("three ideas in the inbox forecast sequential ids in filename order, never \"new\", and one waits on a ticket it names by Depends on:", async () => {
  writeFileSync(join(root, "home/notes/inbox/9000000000001-depends-on-export.md"), "# Depends on export\n\nDepends on: 002-export\n");
  writeFileSync(join(root, "home/notes/inbox/9000000000002-third-idea.md"), "# Third idea\n");
  const list = await get("/api/apps/notes/tickets");
  const ideas = list.filter((item) => item.status === "waiting");
  assert.deepEqual(ideas.map((item) => item.forecastId), ["NOT-5", "NOT-6", "NOT-7"]);
  assert.ok(ideas.every((item) => item.forecastId !== "new" && /^[A-Z]+-\d+$/.test(item.forecastId)));
  assert.deepEqual(ideas[1].waitsFor, ["002-export"]);
});

test("an inbox file with Add to: a waiting ticket does not list as a new idea, and the ticket it joins carries its title under additions", async () => {
  writeFileSync(join(root, "home/notes/inbox/9000000000003-addition.md"), "# A small fix\n\nAdd to: 003-search\n");
  const list = await get("/api/apps/notes/tickets");
  assert.ok(!list.some((item) => item.title === "A small fix"));
  const target = list.find((item) => item.id === "003-search");
  assert.deepEqual(target.additions, ["A small fix"]);
});

test("an inbox file with Add to: a ticket that already started lists as its own idea instead", async () => {
  writeFileSync(join(root, "home/notes/inbox/9000000000004-addition.md"), "# Already started\n\nAdd to: 002-export\n");
  const list = await get("/api/apps/notes/tickets");
  assert.ok(list.some((item) => item.status === "waiting" && item.title === "Already started"));
  const blocked = list.find((item) => item.id === "002-export");
  assert.equal(blocked.additions, undefined);
});

test("requests from another site, wrong content type or odd paths are refused", async () => {
  const body = { title: "x", goal: "y", doneCheck: "z" };
  assert.equal((await post("/api/apps/notes/tickets", body, { origin: "https://evil.example" })).status, 403);
  assert.equal((await fetch(`${base}/api/apps/notes/tickets`, { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(body) })).status, 403);
  assert.equal((await fetch(`${base}/api/apps/notes/tickets/..%2F..%2Fstate`)).status, 400);
});

test("with an access word set, nothing is served until it is given", async () => {
  assert.equal((await fetch(`${lockedBase}/api/overview`)).status, 401);
  assert.equal((await fetch(`${lockedBase}/`)).status, 200);
  const wrong = await fetch(`${lockedBase}/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: "guess" }) });
  assert.equal(wrong.status, 401);
  const right = await fetch(`${lockedBase}/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: "open-sesame" }) });
  assert.equal(right.status, 200);
  const cookie = right.headers.get("set-cookie").split(";")[0];
  assert.match(right.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);
  assert.equal((await fetch(`${lockedBase}/api/overview`, { headers: { cookie } })).status, 200);
});

const ownIconLinks = [
  '<link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png">',
  '<link rel="icon" href="/icon.svg" type="image/svg+xml" sizes="any">',
  '<link rel="apple-touch-icon" href="/icon-180.png">',
];

function assertLoadsNothingButOwnIcons(page) {
  const rest = ownIconLinks.reduce((text, link) => text.replace(link, ""), page);
  assert.doesNotMatch(rest, /<script[^>]+src=|<link\b|@import|url\(\s*["']?https?:|<img\b|<iframe\b/i);
}

test("the page is one file that asks only this server for data and holds no made-up tickets", async () => {
  const answer = await fetch(`${base}/`);
  assert.match(answer.headers.get("content-type"), /^text\/html/);
  assert.equal(answer.headers.get("x-frame-options"), "DENY");
  const page = await answer.text();
  for (const phase of ["Plan", "Design", "Build", "Test", "Deploy", "Done"]) assert.ok(page.includes(`'${phase}'`), phase);
  assert.ok(page.includes("gold bar in Done"), "legend calls the sixth chamber Done, not Maintain");
  for (const part of ["Needs you", "All tickets", "Overview", "Access word"]) assert.ok(page.includes(part), part);
  assert.ok(page.includes('id="tabs"'), "project tabs");
  assert.ok(!page.includes('id="proj"'), "project drop-down gone");
  assert.ok(!page.includes('id="dw-money"'), "Details drawer gone");
  assert.ok(page.includes('data-place="wall">Wall'), "the phone bottom bar names the Wall place");
  assert.ok(!page.includes("New ticket") && !page.includes('id="newt"') && !page.includes('id="form"') && !page.includes("openNew"), "the New ticket button, its form and its script are gone");
  for (const path of ["/api/overview", "/api/workforce", "/api/machines", "tickets", "monitoring", "decision", "preview", "/login"]) assert.ok(page.includes(path), path);
  assertLoadsNothingButOwnIcons(page);
  assert.deepEqual([...page.matchAll(/https?:\/\/[^\s"'`<)]+/g)].map((found) => found[0]).filter((url) => !url.startsWith("http://127.0.0.1")), []);
  assert.doesNotMatch(page, /LJA-\d|Math\.random\(\)\s*<|localStorage|idle drones/);
});

test("the page may link its own three icons and nothing else", async () => {
  const page = await (await fetch(`${base}/`)).text();
  assertLoadsNothingButOwnIcons(page);
  for (const link of [
    '<link rel="stylesheet" href="/style.css">',
    '<link rel="stylesheet" href="/icon.svg">',
    '<link rel="icon" href="https://elsewhere.example/icon.svg">',
    '<link rel="icon" href="//elsewhere.example/icon.svg">',
    '<link rel="icon" href="/iconx.png">',
  ]) assert.throws(() => assertLoadsNothingButOwnIcons(page + link), assert.AssertionError, link);
});

test("on a phone, Overview and All tickets open below the top bar and tabs, not over them", async () => {
  const page = await (await fetch(`${base}/`)).text();
  const [, phone] = page.split("@media (max-width:600px),(max-height:500px){");
  const rule = phone.match(/#books,#overview\{([^}]*)\}/)[1];
  assert.doesNotMatch(rule, /top:0\b/, "must not start at the viewport top, covering the sticky top bar and tabs");
  assert.match(rule, /top:calc\(var\(--top\)\s*\+\s*var\(--tabsh\)\)/, "must start below the top bar and the tab row's own heights");
});

test("between a phone and a wide screen, Overview and All tickets fill the wall's own box, below the tabs", async () => {
  const page = await (await fetch(`${base}/`)).text();
  const [wide] = page.split("@media (max-width:600px),(max-height:500px){");
  const rules = [...wide.matchAll(/#books,#overview\{([^}]*)\}/g)].map((found) => found[1]);
  for (const rule of rules) assert.doesNotMatch(rule, /position:fixed/, "no rule short of the phone's puts #books/#overview back over the top bar");
  assert.match(rules[0], /position:absolute;inset:0/, "the base rule fills #stage's own box, which already sits below the top bar and tabs");
});

test("the phone's row of roles shows on a phone only, and a phone view ends where the bottom bar begins", async () => {
  const page = await (await fetch(`${base}/`)).text();
  const [wide, phone] = page.split("@media (max-width:600px),(max-height:500px){");
  assert.match(wide, /#census-m\{display:none\}/, "hidden at every size the phone rule does not cover, so a tablet shows the roles once");
  assert.match(phone, /#census-m\{display:flex/, "shown by the phone rule");
  assert.match(phone, /:root\{--pbarh:45px\}/, "the bar is 44px of button and 1px of border, so a view that ends 45px up leaves no strip of the wall");
});

test("the page carries the Safari details a phone needs, at every size", async () => {
  const page = await (await fetch(`${base}/`)).text();
  assert.match(page, /<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*">/, "viewport-fit=cover");
  assert.match(page, /<meta name="theme-color" content="#0a0806">/, "theme-color meta tag matching the page's ground colour");
  assert.match(page, /-webkit-text-size-adjust:100%/, "no surprise text zoom on rotation");
  assert.match(page, /env\(safe-area-inset-bottom\)/, "the bottom bar and pinned bottom edges clear the home indicator");
  assert.match(page, /env\(safe-area-inset-left\)/, "sideways content clears the notch on the left");
  assert.match(page, /env\(safe-area-inset-right\)/, "sideways content clears the notch on the right");
  const bareVh = [...page.matchAll(/(?<![a-z-])([a-z-]+):([0-9.]+)vh\b(?!;\1:\2dvh)/g)];
  assert.deepEqual(bareVh.map((match) => match[0]), [], "a vh length with no dvh line of the same value right after it, as the fallback");
});
