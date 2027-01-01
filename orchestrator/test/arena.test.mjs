import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const DIR = "docs/work/001-thing/2-design/arena";
const research = (name, extra = {}) => ({ when: `Your lens is ${name}:`, result: `${name} proposal`, session: `s-${name}`, ...extra });
const critique = (name, extra = {}) => ({ when: `still the ${name} researcher`, result: `${name} critique`, session: `s-${name}`, ...extra });
const JUDGE = { when: "You are the judge", result: "Scores.\n\nBuild the Sceptic design.\n\n## ADR\nTags: Storage, cards\nRelated: APP-7, none, the old one\n### Context\n\nKeep one table.\n\nWINNER: Sceptic" };
const route = (line, extra = {}) => ({ when: "You decide how the ticket", result: `Thought about it.\n\n${line}`, ...extra });
const LIMIT_MSG = "You've hit your session limit · resets 1am (Europe/Lisbon)";

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(line, plan, { settings = {}, files = {} } = {}) {
  const root = tempDir("arena-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  writeFileSync(join(repo, "tickets/ready/001-thing.md"), `# Thing\n\n${line}\n`);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  const config = {
    repo,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    dailyCap: 3,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    arenaMaxUsd: 2,
    maxAttempts: 3,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    arenaTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...settings,
  };
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((entry) => JSON.parse(entry));
  const state = openState(join(root, "state"));
  const runs = () => readFileSync(join(state.dir, "runs.jsonl"), "utf8").trim().split("\n").map((entry) => JSON.parse(entry));
  const saved = (name) => git(repo, "show", `agent/001-thing~1:${DIR}/${name}`);
  return { root, repo, config, state, calls, runs, saved };
}

const flag = (call, name) => call[call.indexOf(name) + 1];
const prompts = (calls, pattern) => calls().filter((call) => pattern.test(call[1]));

test("an arena ticket is researched side by side, critiqued, judged, and the builder is given the decision", async () => {
  const plan = [research("Sceptic"), research("Speed"), critique("Sceptic"), critique("Speed"), JUDGE, GOOD, PASS];
  const { repo, config, state, calls, runs, saved } = setup("Arena: sceptic, speed", plan);
  const said = [];
  assert.equal(await runOnce(config, { ...state, log: (line) => said.push(line) }), "review");

  const researched = prompts(calls, /Your lens is/);
  assert.equal(researched.length, 2);
  assert.match(researched.find((call) => /lens is Sceptic/.test(call[1]))[1], /others argue from these lenses: Speed\./);
  for (const call of researched) {
    assert.equal(flag(call, "--permission-mode"), "default");
    assert.equal(flag(call, "--max-budget-usd"), "2");
    assert.ok(!call.includes("--resume"));
    assert.ok(!call.some((arg) => /^Bash\((git \*|node|npm)/.test(arg)));
  }
  const critiqued = prompts(calls, /still the \w+ researcher/);
  assert.deepEqual(critiqued.map((call) => flag(call, "--resume")).sort(), ["s-Sceptic", "s-Speed"]);
  assert.match(critiqued.find((call) => /the Speed researcher/.test(call[1]))[1], /2-design\/arena: sceptic\.md\./);
  const [judge] = prompts(calls, /You are the judge/);
  assert.equal(flag(judge, "--model"), "opus");
  assert.match(judge[1], /sceptic\.md, sceptic-critique\.md, speed\.md, speed-critique\.md/);
  assert.match(judge[1], /Scalability:[\s\S]*Speed:[\s\S]*WINNER: followed by one lens name \(Sceptic, Speed\) or by MERGED/);

  const [builder] = prompts(calls, /Implement the ticket/);
  assert.match(builder[1], new RegExp(`already decided by an arena[\\s\\S]*read ${DIR}/decision\\.md first`));
  assert.ok(calls().findIndex((call) => /Implement the ticket/.test(call[1])) > calls().findIndex((call) => /You are the judge/.test(call[1])));

  assert.equal(saved("sceptic.md"), "Sceptic proposal");
  assert.equal(saved("speed-critique.md"), "Speed critique");
  assert.match(saved("decision.md"), /WINNER: Sceptic$/);
  const adr = git(repo, "show", "agent/001-thing:docs/adr/001-thing.md");
  assert.match(adr, /^---\ntype: decision\nstatus: accepted\nsources: \[\]\ntitle: "001-thing: Thing"\nticket: 001-thing\ndate: \d{4}-\d\d-\d\d\nwinner: "Sceptic"\nlenses: \[sceptic, speed\]\ntags: \[storage, cards\]\n---\n\n# 001-thing: Thing\n\n## Context\n\nKeep one table\.\n\nRelated: \[\[APP-7\]\]$/);
  assert.match(researched[0][1], /what existing code it removes, merges or simplifies/);
  assert.match(judge[1], /Net simplicity[\s\S]*the one that removes more wins/);
  assert.deepEqual(runs().map((run) => [run.role, run.round ?? ""].join(" ").trim()).sort(), ["builder", "judge decision", "researcher critique", "researcher critique", "researcher research", "researcher research", "verifier"]);
  assert.deepEqual(runs().filter((run) => run.round === "research").map((run) => run.lens).sort(), ["sceptic", "speed"]);
  assert.ok(existsSync(join(state.dir, "logs", runs().find((run) => run.role === "judge").log)));
  const steps = said.filter((line) => line.includes("arena · ")).map((line) => line.split("arena · ")[1]);
  assert.deepEqual(steps, ["research: Sceptic, Speed", "critique: Sceptic, Speed", "judging: Sceptic, Speed", `decided: Winner: Sceptic. Decision in ${DIR}/decision.md`]);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(state.tickets["001-thing"].status, "review");
});

test("researchers of one round run at the same time, not one after another", async () => {
  const plan = [research("Minimalist", { meet: 3 }), research("Sceptic", { meet: 3 }), research("Scalability", { meet: 3 }), JUDGE, GOOD, PASS];
  const { config, state, calls, runs } = setup("Arena: 3", plan, { settings: { arenaCritique: false } });
  assert.equal(await runOnce(config, state), "review");
  const [judge] = prompts(calls, /You are the judge/);
  for (const proposal of [/minimalist\.md/, /sceptic\.md/, /scalability\.md/]) assert.match(judge?.[1] ?? "", proposal);
  assert.ok(runs().every((run) => run.round !== "critique"));
});

test("a number picks the first lenses of the default order, Crew still works, and anything else means no arena", async () => {
  const all = ["Minimalist", "Sceptic", "Scalability", "Speed", "User advocate"].map((name) => research(name));
  const lensesOf = async (line, settings) => {
    const made = setup(line, [...all, JUDGE, GOOD, PASS], { settings: { arenaCritique: false, ...settings } });
    assert.equal(await runOnce(made.config, made.state), "review");
    assert.equal(prompts(made.calls, /You decide how the ticket/).length, 0);
    return prompts(made.calls, /Your lens is/).map((call) => call[1].match(/Your lens is ([\w ]+):/)[1]).sort();
  };
  assert.deepEqual(await lensesOf("Arena: 3"), ["Minimalist", "Scalability", "Sceptic"]);
  assert.deepEqual(await lensesOf("Crew: 2"), ["Minimalist", "Sceptic"]);
  assert.deepEqual(await lensesOf("Arena: 40"), ["Minimalist", "Scalability", "Sceptic", "Speed", "User advocate"]);
  assert.deepEqual(await lensesOf("Arena: 2", { arenaLenses: ["speed", "scalability", "sceptic"] }), ["Scalability", "Speed"]);
  assert.deepEqual(await lensesOf("arena: Speed, user advocate"), ["Speed", "User advocate"]);
  for (const line of ["Arena: 1", "Arena: 0", "Arena: speed", "Arena: speed, nonsense", "Arena: <names of lenses>", "The arena: 3 people", ""]) {
    const none = setup(line, [GOOD, PASS]);
    assert.equal(await runOnce(none.config, none.state), "review");
    assert.equal(none.calls().length, 2);
    assert.doesNotMatch(none.calls()[0][1], /arena|researcher/i);
  }
});

test("a lens the ticket names but nobody defined is announced and left out", async () => {
  const { config, state } = setup("Arena: sceptic, speed, nonsense", [research("Sceptic"), research("Speed"), JUDGE, GOOD, PASS], { settings: { arenaCritique: false } });
  const said = [];
  assert.equal(await runOnce(config, { ...state, log: (line) => said.push(line) }), "review");
  assert.ok(said.some((line) => /arena · unknown lenses ignored: nonsense/.test(line)));
});

test("an app can add its own lens, give it a model, and replace the rubric", async () => {
  const files = {
    "tickets/arena/lenses/offline.md": "---\nname: Offline first\nmodel: haiku\n---\nEverything must work\nwithout a network.\n",
    "tickets/arena/lenses/sceptic.md": "Doubt everything twice.\n",
    "tickets/arena/rubric.md": "Only one line: does it work offline?\n",
  };
  const plan = [research("Offline first"), research("sceptic"), JUDGE, GOOD, PASS];
  const { config, state, calls } = setup("Arena: offline, sceptic", plan, { files, settings: { arenaCritique: false, arenaModel: "sonnet-arena" } });
  const seats = join(config.repo, "../seats.txt");
  const spy = join(config.repo, "../claude.sh");
  writeFileSync(spy, `#!/bin/sh\ncat "$ACHENTIC_SEAT_ROOT/workers/seats.json" >> "${seats}"\nexec "${config.claudeBin}" "$@"\n`, { mode: 0o755 });
  Object.assign(config, { claudeBin: spy, home: join(config.repo, "../home/app") });
  assert.equal(await runOnce(config, state), "review");
  assert.match(readFileSync(seats, "utf8"), /"lens": "Offline first"/);
  const offline = prompts(calls, /Your lens is Offline first: Everything must work without a network\./)[0];
  assert.equal(flag(offline, "--model"), "haiku");
  const sceptic = prompts(calls, /Your lens is sceptic: Doubt everything twice\./)[0];
  assert.equal(flag(sceptic, "--model"), "sonnet-arena");
  const [judge] = prompts(calls, /You are the judge/);
  assert.match(judge[1], /does it work offline\?/);
  assert.doesNotMatch(judge[1], /Simplicity/);
});

test("the arena goes on with the researchers that answered, and is skipped when fewer than two did", async () => {
  const two = setup("Arena: sceptic, speed, minimalist", [research("Sceptic"), research("Speed", { error: true, result: "quota" }), research("Minimalist"), JUDGE, GOOD, PASS], { settings: { arenaCritique: false } });
  assert.equal(await runOnce(two.config, two.state), "review");
  assert.match(prompts(two.calls, /You are the judge/)[0][1], /: sceptic\.md, minimalist\.md\./);
  assert.throws(() => two.saved("speed.md"));

  const one = setup("Arena: sceptic, speed", [research("Sceptic"), research("Speed", { result: "" }), GOOD, PASS]);
  const said = [];
  assert.equal(await runOnce(one.config, { ...one.state, log: (line) => said.push(line) }), "review");
  assert.ok(said.some((line) => /arena · skipped: Only 1 of 2 researchers/.test(line)));
  assert.equal(prompts(one.calls, /You are the judge/).length, 0);
  assert.doesNotMatch(prompts(one.calls, /Implement the ticket/)[0][1], /arena/);
  assert.throws(() => one.saved("sceptic.md"));
});

test("a failed critique keeps that researcher's first proposal in front of the judge", async () => {
  const plan = [research("Sceptic"), research("Speed"), critique("Sceptic"), critique("Speed", { error: true, result: "timed out" }), JUDGE, GOOD, PASS];
  const { config, state, calls, saved } = setup("Arena: sceptic, speed", plan);
  assert.equal(await runOnce(config, state), "review");
  assert.match(prompts(calls, /You are the judge/)[0][1], /: sceptic\.md, sceptic-critique\.md, speed\.md\./);
  assert.equal(saved("speed.md"), "Speed proposal");
  assert.throws(() => saved("speed-critique.md"));
});

test("when the judge fails or names no winner, the builder is told to choose among the saved proposals", async () => {
  for (const judge of [{ when: "You are the judge", error: true, result: "quota" }, { when: "You are the judge", result: "They are all fine." }]) {
    const { config, state, calls, saved } = setup("Arena: sceptic, speed", [research("Sceptic"), research("Speed"), judge, GOOD, PASS], { settings: { arenaCritique: false } });
    assert.equal(await runOnce(config, state), "review");
    assert.match(prompts(calls, /Implement the ticket/)[0][1], new RegExp(`competing designs for this ticket in ${DIR}, and no judge chose`));
    assert.equal(saved("sceptic.md"), "Sceptic proposal");
    assert.throws(() => saved("decision.md"));
  }
});

test("an arena agent that changes the repository voids the arena and blocks the ticket before any build", async () => {
  const writer = setup("Arena: sceptic, speed", [research("Sceptic", { write: { "sneaky.txt": "x" } }), research("Speed"), JUDGE, GOOD, PASS]);
  assert.equal(await runOnce(writer.config, writer.state), "blocked");
  assert.match(writer.state.tickets["001-thing"].reason, /changed the repository; the arena is void/);
  assert.equal(prompts(writer.calls, /Implement the ticket|You are the judge/).length, 0);
  assert.equal(git(writer.repo, "status", "--porcelain"), "");
  assert.equal(git(writer.repo, "branch", "--show-current"), "main");

  const committer = setup("Arena: sceptic, speed", [research("Sceptic"), research("Speed"), { ...JUDGE, write: { "feature.txt": "x" }, commit: true, noNotes: true }, GOOD, PASS], { settings: { arenaCritique: false } });
  assert.equal(await runOnce(committer.config, committer.state), "blocked");
  assert.equal(prompts(committer.calls, /Implement the ticket/).length, 0);
});

test("a lens that asks for an engine nobody has plugged in counts as a researcher that did not answer", async () => {
  const files = { "tickets/arena/lenses/outsider.md": "---\nname: Outsider\nengine: other-model\n---\nA second opinion.\n" };
  const { config, state, calls, runs } = setup("Arena: sceptic, speed, outsider", [research("Sceptic"), research("Speed"), JUDGE, GOOD, PASS], { files, settings: { arenaCritique: false } });
  assert.equal(await runOnce(config, state), "review");
  assert.equal(prompts(calls, /Your lens is Outsider/).length, 0);
  assert.equal(runs().find((run) => run.lens === "outsider").ok, false);
  assert.match(prompts(calls, /You are the judge/)[0][1], /: sceptic\.md, speed\.md\./);
});

test("the arena is not held again when a finding is sent back to the builder", async () => {
  const plan = [research("Sceptic"), research("Speed"), JUDGE, { write: { bad: "x" }, commit: true }, { remove: ["bad"], commit: true }, PASS];
  const { config, state, calls } = setup("Arena: sceptic, speed", plan, { settings: { arenaCritique: false } });
  assert.equal(await runOnce(config, state), "review");
  assert.equal(prompts(calls, /Your lens is/).length, 2);
  assert.equal(prompts(calls, /You are the judge/).length, 1);
  assert.doesNotMatch(prompts(calls, /orchestrator rejected the change/)[0][1], /arena/);
});

test("the judge is shown the project's past decisions by title and tags, then the shared lessons, and a new lesson is kept once", async () => {
  const files = { "docs/adr/APP-7.md": "---\ntitle: \"APP-7: Where cards live\"\ntags: [storage, cards]\n---\n\n# APP-7: Where cards live\n\nOne table.\n", "docs/adr/APP-12.md": "# APP-12: Sign-in\n\nNo tags here.\n" };
  const judge = { ...JUDGE, result: `${JUDGE.result}\nLESSON: Ask for the smallest data shape first.` };
  const plan = [research("Sceptic"), research("Speed"), judge, GOOD, PASS];
  const first = setup("Arena: sceptic, speed", plan, { files, settings: { arenaCritique: false } });
  const lessons = join(first.root, "lessons.md");
  writeFileSync(lessons, "- Small apps rarely need a queue. (LJA-3, 2026-12-01)\n");
  assert.equal(await runOnce({ ...first.config, lessons }, first.state), "review");
  const prompt = prompts(first.calls, /You are the judge/)[0][1];
  assert.match(prompt, /- docs\/adr\/APP-12\.md: APP-12: Sign-in\n- docs\/adr\/APP-7\.md: APP-7: Where cards live \[storage, cards\]/);
  assert.match(prompt, /prefer the simpler design[\s\S]*- Small apps rarely need a queue\./);
  assert.ok(prompt.indexOf("docs/adr/APP-7.md") < prompt.indexOf("Small apps rarely"));
  assert.match(prompt, /the project's records win/);
  assert.match(readFileSync(lessons, "utf8"), /\n- Ask for the smallest data shape first\. \(001-thing, \d{4}-\d\d-\d\d\)\n$/);
  assert.doesNotMatch(git(first.repo, "show", "agent/001-thing:docs/adr/001-thing.md"), /LESSON|WINNER:/);

  const second = setup("Arena: sceptic, speed", plan, { settings: { arenaCritique: false } });
  assert.equal(await runOnce({ ...second.config, lessons }, second.state), "review");
  assert.equal(readFileSync(lessons, "utf8").match(/smallest data shape/g).length, 1);
  assert.doesNotMatch(prompts(second.calls, /You are the judge/)[0][1], /record of its earlier design decisions/);
});

test("Arena: auto asks a routing call first, which sends the ticket to the fast path or picks the lenses", async () => {
  const fast = setup("Arena: auto", [route("ROUTE: FAST"), GOOD, PASS]);
  const said = [];
  assert.equal(await runOnce(fast.config, { ...fast.state, log: (line) => said.push(line) }), "review");
  assert.equal(fast.calls().length, 3);
  assert.match(fast.calls()[0][1], /lenses available are: architect \([\s\S]*speed \(/);
  assert.equal(flag(fast.calls()[0], "--permission-mode"), "default");
  assert.doesNotMatch(prompts(fast.calls, /Implement the ticket/)[0][1], /arena/);
  assert.ok(said.some((line) => /arena · routed to the fast path/.test(line)));
  assert.deepEqual(fast.runs().map((run) => [run.role, run.round]).at(0), ["judge", "routing"]);

  const full = setup("Arena: auto", [route("ROUTE: ARENA Speed, user advocate, nonsense"), research("Speed"), research("User advocate"), JUDGE, GOOD, PASS], { settings: { arenaCritique: false } });
  assert.equal(await runOnce(full.config, full.state), "review");
  assert.equal(prompts(full.calls, /Your lens is (Speed|User advocate):/).length, 2);
  assert.match(prompts(full.calls, /Implement the ticket/)[0][1], /already decided by an arena/);

  for (const answer of [route("ROUTE: ARENA speed"), route("no line"), route("ROUTE: ARENA speed, sceptic", { error: true })]) {
    const unsure = setup("Arena: auto", [answer, GOOD, PASS]);
    assert.equal(await runOnce(unsure.config, unsure.state), "review");
    assert.equal(unsure.calls().length, 3);
  }

  const everywhere = setup("", [route("ROUTE: FAST"), GOOD, PASS], { settings: { arenaAuto: true } });
  assert.equal(await runOnce(everywhere.config, everywhere.state), "review");
  assert.equal(prompts(everywhere.calls, /You decide how the ticket/).length, 1);
  const named = setup("Arena: sceptic, speed", [research("Sceptic"), research("Speed"), JUDGE, GOOD, PASS], { settings: { arenaAuto: true, arenaCritique: false } });
  assert.equal(await runOnce(named.config, named.state), "review");
  assert.equal(prompts(named.calls, /You decide how the ticket/).length, 0);
});

test("the router hitting the account's limit pauses the ticket instead of falling back to the fast path", async () => {
  const { config, state } = setup("Arena: auto", [route("", { error: true, result: LIMIT_MSG })]);
  assert.equal(await runOnce(config, state), "paused");
  assert.equal(state.tickets["001-thing"].status, "resume");
  assert.ok(state.tickets["001-thing"].reason.includes(`The router stopped at the account's limit: ${LIMIT_MSG}`));
});

test("a researcher hitting the account's limit pauses the ticket instead of going on without it", async () => {
  const plan = [research("Sceptic", { error: true, result: LIMIT_MSG }), research("Speed")];
  const { config, state } = setup("Arena: sceptic, speed", plan);
  assert.equal(await runOnce(config, state), "paused");
  assert.match(state.tickets["001-thing"].reason, /The researcher \(Sceptic\) stopped at the account's limit/);
});

test("a critic hitting the account's limit pauses the ticket instead of keeping the researcher's first proposal", async () => {
  const plan = [research("Sceptic"), research("Speed"), critique("Sceptic", { error: true, result: LIMIT_MSG }), critique("Speed")];
  const { config, state } = setup("Arena: sceptic, speed", plan);
  assert.equal(await runOnce(config, state), "paused");
  assert.match(state.tickets["001-thing"].reason, /The researcher \(Sceptic\) stopped at the account's limit/);
});

test("the judge hitting the account's limit pauses the ticket instead of leaving the builder to choose", async () => {
  const plan = [research("Sceptic"), research("Speed"), { when: "You are the judge", error: true, result: LIMIT_MSG }];
  const { config, state } = setup("Arena: sceptic, speed", plan, { settings: { arenaCritique: false } });
  assert.equal(await runOnce(config, state), "paused");
  assert.match(state.tickets["001-thing"].reason, /The judge stopped at the account's limit/);
});
