import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { queue, runAll, runOnce } from "../lib/pipeline.mjs";
import { alive, openState } from "../lib/state.mjs";
import { waitsOf } from "../lib/waits.mjs";
import { readTicketLog } from "../lib/ticketlog.mjs";
import { judgedRef } from "../../sensors/lib/log.mjs";
import { needsFrom, notWaitingFor } from "../../sensors/lib/tickets.mjs";
import { tempDir } from "./temp.mjs";
import { passing } from "./passing.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const ABOUT_WAITS = "^You check whether the tickets";
const LOG = "home/app/orchestrator.log";
const LIMIT = { when: ABOUT_WAITS, result: "You've hit your session limit · resets 1am (Europe/Lisbon)", error: true };

const waiting = (title, ids, needs = "its result") => `# ${title}\n\nDepends on: ${ids.join(", ")}\n${ids.map((id) => `Needs from ${id}: ${needs}.\n`).join("")}`;
const builds = (name, extra = {}) => [{ write: { [`${name}.txt`]: name }, commit: true, ...extra }, PASS];
const said = (ticket, waitsFor, answer, reason = `because ${ticket} says so.`, part) => ({ ticket, waitsFor, answer, reason, part });
const answers = (waits, extra = {}) => ({ when: ABOUT_WAITS, result: `Here it is.\n${JSON.stringify({ waits, together: [] })}`, ...extra });

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(plan, tickets, extra = {}) {
  const root = tempDir("waits-");
  const repo = join(root, "app");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(repo, "tickets/ready"), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "true\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  const write = (id, text) => writeFileSync(join(repo, `tickets/ready/${id}.md`), text);
  for (const [id, text] of Object.entries(tickets)) write(id, text);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  const answer = (next) => writeFileSync(planFile, JSON.stringify(next));
  answer(plan);
  process.env.FAKE_PLAN = planFile;
  const home = join(root, "home/app");
  const config = {
    repo,
    home,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    parallel: 2,
    portBase: 4510,
    portBlock: 10,
    dailyCap: 9,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 1,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
    ...extra,
  };
  const questions = () => (existsSync(`${planFile}.waits`) ? readFileSync(`${planFile}.waits`, "utf8").trim().split("\n").map((line) => JSON.parse(line).args[1]) : []);
  const env = { ...process.env, ACHENTIC_HOME: join(root, "home"), ACHENTIC_BASE: "main", ACHENTIC_CLAUDE_BIN: config.claudeBin, CLAUDE_CODE_TMPDIR: root };
  const cli = (action) => spawnSync(process.execPath, [join(here, "../orchestrator.mjs"), action, "--repo", repo], { env, encoding: "utf8" });
  return {
    repo,
    home,
    config,
    state: openState(home),
    write,
    answer,
    questions,
    cli,
    text: (id) => readFileSync(join(repo, `tickets/ready/${id}.md`), "utf8"),
    log: () => readFileSync(join(root, LOG), "utf8"),
    subjects: () => git(repo, "log", "--format=%s", "main").split("\n"),
    view: (id, states = {}) => waitsOf(repo, { home, states }).get(id),
  };
}

const lineOf = (text, part) => text.split("\n").findIndex((line) => line.includes(part));

test("a ticket says in one sentence per ticket what it needs, and an old ticket with only Depends on is read as before", () => {
  const { config, state, cli } = setup({}, {
    "T-1": "# One\n",
    "T-2": "# Two\n",
    "T-3": "# Three\n\nDepends on: T-1, T-2\nNeeds from T-1: the export file, to read it back.\nNeeds from T-2: <what it needs>\n",
    "T-4": "# Four\n\nDepends on: T-1\n",
  });
  assert.deepEqual(needsFrom("Needs from T-1: the export file.\nneeds from T-2:  the list\nNeeds from <id>: <one sentence>\n"), { "T-1": "the export file.", "T-2": "the list" });
  assert.deepEqual(notWaitingFor("Not waiting for T-1: two parts.\nNot waiting for T-2, covered by T-3: T-3 waits for it already.\n"), [
    { on: "T-1", by: undefined, reason: "two parts." },
    { on: "T-2", by: "T-3", reason: "T-3 waits for it already." },
  ]);
  assert.deepEqual(queue(config, state), ["T-1", "T-2"]);
  const { stdout } = cli("status");
  assert.match(stdout, /^T-3: waiting for T-1, T-2 to be merged$/m);
  assert.match(stdout, /^T-3: needs from T-1: the export file, to read it back\. · not checked yet$/m);
  assert.match(stdout, /^T-4: needs from T-1: not said · not checked yet$/m);
});

test("every open wait of a project goes into one question to an agent that did not write the tickets, however the ticket was made", async () => {
  const { config, home, state, questions, view } = setup(
    { waits: [answers([said("T-2", "T-1", "needed"), said("T-3", "T-2", "needed"), said("APP-4", "T-1", "needed")])], "agent/T-1": builds("one") },
    { "T-1": "# One\n\n## Goal\nWrites the export file.\n", "T-2": waiting("Two", ["T-1"], "the export file"), "T-3": waiting("Three", ["T-2"]) },
  );
  mkdirSync(join(home, "inbox"), { recursive: true });
  writeFileSync(join(home, "inbox/1700000000000-idea.md"), waiting("Four", ["T-1"]));
  await runOnce(config, state);
  assert.equal(questions().length, 1);
  const [question] = questions();
  assert.match(question, /You did not write these tickets/);
  assert.match(question, /could this ticket be finished, with its own done-check passing, before the other one is merged\?/);
  assert.match(question, /- T-2 waits for T-1\. What the ticket says it needs from it: the export file\./);
  for (const part of ["- T-3 waits for T-2.", "- APP-4 waits for T-1.", "Writes the export file.", "# Three"]) assert.ok(question.includes(part), part);
  assert.equal(view("APP-4").waits[0].checked, "needed");
  const run = readFileSync(join(home, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).find((one) => one.ticket === "waits");
  assert.equal(run.role, "wait-checker");
  assert.equal(run.model, "opus");
  assert.ok(existsSync(join(home, "logs", run.log)));
});

test("the agent that checks the waits runs elsewhere, and its hooks are told where the project's skills are", async () => {
  const box = setup({}, { "T-1": "# One\n", "T-2": "# Two\n\nDepends on: T-1\n" }, []);
  box.cli("run");
  const [first] = readFileSync(join(box.repo, "../plan.json.waits"), "utf8").split("\n");
  const { args } = JSON.parse(first);
  assert.equal(JSON.parse(args[args.indexOf("--settings") + 1]).env.ACHENTIC_ADDED_DIR, box.repo);
});

test("a wait that is not needed is taken out in one commit that keeps the reason, and the ticket starts beside the other one in the same run", async () => {
  const { repo, config, state, questions, text, subjects, log } = setup(
    {
      waits: [answers([said("T-2", "T-1", "not needed", "the button\nworks without the file.")])],
      "agent/T-1": builds("one", { until: { file: LOG, has: "T-2 Two: started" } }),
      "agent/T-2": builds("two"),
    },
    { "T-1": "# One\n", "T-2": `${waiting("Two", ["T-1"])}\n## Goal\nA button.\n` },
  );
  assert.equal(await runOnce(config, state), "2 review");
  assert.equal(text("T-2"), "# Two\n\nNot waiting for T-1: the button works without the file.\n\n## Goal\nA button.\n");
  assert.deepEqual(subjects(), ["T-2: no longer waits for T-1", "init"]);
  assert.equal(git(repo, "show", "--name-only", "--format=", "main"), "tickets/ready/T-2.md");
  assert.match(git(repo, "show", `${judgedRef(repo, "agent/T-2", "T-2")}:tickets/ready/T-2.md`), /Not waiting for T-1: the button works/);
  assert.ok(lineOf(log(), "T-2 Two: started") < lineOf(log(), "T-1 One: ready to merge"));
  assert.equal(questions().length, 1);
});

test("with one ticket at a time, or with nothing ready, a freed ticket still starts in the same run", async () => {
  const check = answers([said("T-2", "T-9", "not needed")]);
  const plan = { waits: [check], "agent/T-1": builds("one"), "agent/T-2": builds("two") };
  const tickets = { "T-2": waiting("Two", ["T-9"]), "T-9": "# Nine\n" };
  const blocked = { status: "blocked", branch: "agent/T-9", reason: "stopped" };

  const alone = setup(plan, { "T-1": "# One\n", ...tickets }, { parallel: 1, autoMerge: true });
  alone.state.setTicket("T-9", blocked);
  assert.deepEqual(await runAll(alone.config, alone.state), ["merged", "merged", "idle"]);
  assert.ok(alone.subjects().includes("T-2: no longer waits for T-9"));

  const idle = setup(plan, tickets);
  idle.state.setTicket("T-9", blocked);
  assert.equal(await runOnce(idle.config, idle.state), "review");
  assert.equal(idle.state.tickets["T-2"].status, "review");
});

test("a wait that is needed, or needed for a part, stays, and its reason is kept", async () => {
  const { config, state, view, text, subjects, cli } = setup(
    { waits: [answers([said("T-2", "T-1", "needed", "there is no file to read before it."), said("T-3", "T-1", "part", "the rest stands alone.", "the name of the file")])], "agent/T-1": builds("one") },
    { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]), "T-3": waiting("Three", ["T-1"]) },
  );
  const before = [text("T-2"), text("T-3")];
  assert.equal(await runOnce(config, state), "review");
  assert.deepEqual([text("T-2"), text("T-3")], before);
  const checked = readTicketLog(config.home, "T-2").find((line) => line.agent === "wait checker");
  assert.deepEqual([checked.what, checked.why], ["does it wait for T-1: needed", "there is no file to read before it."]);
  assert.deepEqual(subjects(), ["init"]);
  assert.deepEqual(view("T-2").waits, [{ on: "T-1", needs: "its result.", checked: "needed", reason: "there is no file to read before it.", part: undefined, coveredBy: undefined }]);
  const { stdout } = cli("status");
  assert.match(stdout, /^T-2: needs from T-1: its result\. · checked: needed · there is no file to read before it\.$/m);
  assert.match(stdout, /^T-3: needs from T-1: its result\. · checked: only a part is needed: the name of the file · the rest stands alone\.$/m);
});

test("an unclear answer keeps the wait and leaves it unchecked", async () => {
  const unclear = {
    "another word": [said("T-2", "T-1", "Not needed")],
    "maybe": [said("T-2", "T-1", "probably not needed")],
    "no reason": [said("T-2", "T-1", "not needed", "  ")],
    "a part without its name": [said("T-2", "T-1", "part")],
    "another pair": [said("T-1", "T-2", "not needed")],
    "two answers to one wait": [said("T-2", "T-1", "needed"), said("T-2", "T-1", "not needed")],
    "no list": "not needed",
  };
  for (const [name, waits] of Object.entries(unclear)) {
    const { config, state, view, subjects } = setup({ waits: [answers(waits)] }, { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]) });
    state.setTicket("T-1", { status: "review", branch: "agent/T-1" });
    assert.equal(await runOnce(config, state), "idle", name);
    assert.deepEqual(subjects(), ["init"], name);
    const [line, ...more] = readTicketLog(config.home, "T-2");
    assert.deepEqual([line?.agent, line?.what, more.length], ["wait checker", "does it wait for T-1: no answer", 0], name);
    assert.equal(view("T-2").waits[0].checked, undefined, name);
  }
});

test("a wait that another wait already covers is taken out without an agent, and comes back when the other one is gone", async () => {
  const { repo, config, state, write, text, subjects, questions } = setup(
    { waits: [answers([said("T-2", "T-1", "needed"), said("T-3", "T-2", "needed"), said("T-3", "T-1", "needed")])] },
    { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]), "T-3": waiting("Three", ["T-1", "T-2"]) },
  );
  state.setTicket("T-1", { status: "review", branch: "agent/T-1" });
  assert.equal(await runOnce(config, state), "idle");
  assert.equal(text("T-3"), "# Three\n\nDepends on: T-2\nNot waiting for T-1, covered by T-2: T-2 waits for it already.\nNeeds from T-2: its result.\n");
  assert.deepEqual(subjects(), ["T-3: no longer waits for T-1", "init"]);
  assert.ok(!questions()[0].includes("T-3 waits for T-1"));

  write("T-2", "# Two\n");
  git(repo, "commit", "-qam", "T-2 needs nothing any more");
  state.setTicket("T-2", { status: "review", branch: "agent/T-2" });
  assert.equal(await runOnce(config, state), "idle");
  assert.equal(text("T-3"), "# Three\n\nDepends on: T-2, T-1\nNeeds from T-2: its result.\n");
  assert.equal(subjects()[0], "T-3: waits again for T-1");
  assert.match(questions().at(-1), /- T-3 waits for T-1\./);
});

test("tickets that can never start are named with the reason: a circle, itself, one that does not exist, one that was rejected, and what waits for them", () => {
  const { repo, state, view, cli } = setup({}, {
    "T-1": waiting("One", ["T-2"]),
    "T-2": waiting("Two", ["T-3"]),
    "T-3": waiting("Three", ["T-1"]),
    "T-4": waiting("Four", ["T-4"]),
    "T-5": waiting("Five", ["T-99"]),
    "T-6": waiting("Six", ["T-8"]),
    "T-7": waiting("Seven", ["T-5"]),
    "T-9": "# Nine\n",
    "T-10": waiting("Ten", ["T-9"]),
  });
  mkdirSync(join(repo, "tickets/rejected"));
  writeFileSync(join(repo, "tickets/rejected/T-8.md"), "# Eight\n");
  const { stdout } = cli("status");
  for (const [id, reason] of Object.entries({
    "T-1": "it waits in a circle: T-1 → T-2 → T-3 → T-1",
    "T-2": "it waits in a circle: T-2 → T-3 → T-1 → T-2",
    "T-4": "it waits for itself",
    "T-5": "it waits for T-99, which does not exist",
    "T-6": "it waits for T-8, which was rejected",
    "T-7": "it waits for T-5, which can never start",
  })) {
    assert.ok(stdout.split("\n").includes(`${id}: can never start: ${reason}`), `${id}: ${reason}\n${stdout}`);
    assert.equal(view(id).neverStarts, reason);
  }
  assert.equal(view("T-10").neverStarts, undefined);
  assert.deepEqual(state.tickets, {});
});

test("a ticket that waits for nothing starts while the check still runs, and a check that hangs is ended by its time limit with everything it started", async () => {
  const { repo, config, state, log, view } = setup(
    { waits: [{ when: ABOUT_WAITS, hang: true }], "agent/T-1": builds("one") },
    { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]) },
    { verdictTimeoutMs: 8000 },
  );
  assert.equal(await runOnce(config, state), "review");
  assert.ok(lineOf(log(), "T-1 One: started") < lineOf(log(), "waits: 0 of 1 checked"), log());
  assert.match(log(), /waits: 0 of 1 checked, the others stay and are asked about again later: timed out/);
  assert.equal(view("T-2").waits[0].checked, undefined);
  const pids = readFileSync(join(dirname(repo), "plan.json.pids"), "utf8").split(/\s+/).filter(Boolean).map(Number);
  assert.deepEqual(pids.filter(alive), []);
});

test("with one ticket at a time, the next ready ticket does not wait for a check that hangs", async () => {
  const { config, state, log } = setup(
    { waits: [{ when: ABOUT_WAITS, hang: true }], "agent/T-1": builds("one") },
    { "T-1": "# One\n", "T-2": "# Two\n", "T-3": waiting("Three", ["T-9"]), "T-9": waiting("Nine", ["T-3"]) },
    { parallel: 1, autoMerge: true },
  );
  assert.equal(await runOnce(config, state), "merged");
  assert.match(log(), /waits: 0 of 2 checked/);
  assert.doesNotMatch(log(), /timed out/);
});

test("a ticket filed while a run with nothing else to build waits for the check is started before the check ends", async () => {
  const cases = {
    "nothing ready at the start": { extra: {}, ready: {} },
    "nothing ready after a build, one at a time": { extra: { parallel: 1, autoMerge: true }, ready: { "T-1": "# One\n" } },
  };
  for (const [name, { extra, ready }] of Object.entries(cases)) {
    const { repo, home, config, state, write, log } = setup(
      { waits: [{ when: ABOUT_WAITS, hang: true }], "agent/T-1": builds("one"), "agent/T-5": builds("five") },
      { ...ready, "T-2": waiting("Two", ["T-9"]), "T-9": "# Nine\n" },
      { verdictTimeoutMs: 120_000, poolPollMs: 50, ...extra },
    );
    state.setTicket("T-9", { status: "blocked", branch: "agent/T-9", reason: "stopped" });
    const logged = () => (existsSync(join(home, "orchestrator.log")) ? log() : "");
    const run = runAll(config, state);
    const asked = join(dirname(repo), "plan.json.pids");
    while (!existsSync(asked) || (ready["T-1"] !== undefined && !logged().includes("T-1: merged"))) await sleep(50);
    write("T-5", "# Five\n");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "T-5: Five");
    mkdirSync(join(home, "inbox"), { recursive: true });
    writeFileSync(join(home, "inbox/1700000000000-idea.md"), "# Six\n");
    const both = () => ["T-5 Five: started", "Six: started"].every((line) => logged().includes(line));
    while (!both() && !logged().includes("timed out")) await sleep(50);
    assert.ok(!logged().includes("timed out"), `${name}: started only after the check had ended\n${logged()}`);
    let ended = false;
    const finished = run.finally(() => (ended = true));
    while (!ended) {
      for (const pid of readFileSync(asked, "utf8").split("\n").map((line) => Number(line.split(" ")[0]))) {
        if (pid > 0 && alive(pid)) process.kill(pid, "SIGKILL");
      }
      await Promise.race([finished, sleep(100)]);
    }
    await finished;
  }
});

test("a wait that is not needed is also taken out of a ticket that was sent back, which then continues", async () => {
  const { repo, config, state, text } = setup(
    { waits: [answers([said("T-2", "T-9", "not needed", "the two stand alone.")])], "agent/T-2": builds("two") },
    { "T-2": waiting("Two", ["T-9"]), "T-9": "# Nine\n" },
  );
  git(repo, "branch", "agent/T-2");
  state.setTicket("T-9", { status: "blocked", branch: "agent/T-9", reason: "stopped" });
  state.setTicket("T-2", { status: "resume", branch: "agent/T-2", reason: "Sent back to the builder on the same branch" });
  assert.equal(await runOnce(config, state), "review");
  assert.equal(text("T-2"), "# Two\n\nNot waiting for T-9: the two stand alone.\n");
});

test("when the check cannot be made the waits stay as they are written, and it is asked again after the next ticket and in the next run, not at every look", async () => {
  const { config, state, answer, questions, text, view, subjects } = setup(
    { waits: [LIMIT], "agent/T-1": builds("one", { waitMs: 1000 }) },
    { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]) },
    { poolPollMs: 50 },
  );
  const before = text("T-2");
  assert.equal(await runOnce(config, state), "review");
  assert.equal(questions().length, 2, "once at the start and once after T-1 landed, though the queue was looked at every 50 ms");
  assert.equal(text("T-2"), before);
  assert.deepEqual(subjects(), ["init"]);
  assert.equal(view("T-2").waits[0].checked, undefined);

  answer({ waits: [answers([said("T-2", "T-1", "not needed")])], "agent/T-2": builds("two") });
  assert.equal(await runOnce(config, state), "review");
  assert.equal(questions().length, 3);
  assert.equal(state.tickets["T-2"].status, "review");
});

test("the same text is asked about once: a changed ticket is asked about again, and taking one wait out asks nothing about the others", async () => {
  const { repo, config, state, questions, write, text } = setup(
    { waits: [answers([said("T-3", "T-1", "not needed"), said("T-3", "T-2", "needed"), said("T-4", "T-2", "needed")])] },
    { "T-1": "# One\n", "T-2": "# Two\n", "T-3": waiting("Three", ["T-1", "T-2"]), "T-4": waiting("Four", ["T-2"]) },
  );
  for (const id of ["T-1", "T-2"]) state.setTicket(id, { status: "review", branch: `agent/${id}` });
  await runOnce(config, state);
  assert.match(text("T-3"), /^Depends on: T-2\nNot waiting for T-1: /m);
  await runOnce(config, state);
  assert.equal(questions().length, 1);

  write("T-4", `${text("T-4")}\n## Added\nOne more button.\n`);
  git(repo, "commit", "-qam", "T-4: added: one more button");
  await runOnce(config, state);
  assert.equal(questions().length, 2);
  assert.match(questions()[1], /- T-4 waits for T-2\./);
  assert.doesNotMatch(questions()[1], /- T-3 waits for/);
});

test("the command checks waiting tickets as they lie in the checkout, prints every answer, changes nothing and ends with an error", () => {
  const { repo, home, write, cli, questions } = setup(
    {
      waits: [{
        when: ABOUT_WAITS,
        result: JSON.stringify({
          waits: [said("T-2", "T-1", "not needed", "the two are apart."), said("T-3", "T-2", "part", "one name is enough.", "the name of the file"), said("T-4", "T-3", "needed", "there is nothing to show before it.")],
          together: [{ tickets: ["T-1", "T-5"], reason: "both make the export work." }],
        }),
      }],
    },
    { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]), "T-5": "# Five\n" },
  );
  write("T-3", waiting("Three", ["T-2"]));
  write("T-4", "# Four\n\nDepends on: T-3, T-2\n");
  write("T-6", waiting("Six", ["T-6"]));
  const [status, head] = [git(repo, "status", "--porcelain"), git(repo, "rev-parse", "HEAD")];
  const first = cli("waits");
  assert.equal(first.status, 1);
  for (const line of [
    "T-2: needs from T-1: its result. · checked: not needed · the two are apart.",
    "T-3: needs from T-2: its result. · checked: only a part is needed: the name of the file · one name is enough.",
    "T-4: needs from T-3: not said · checked: needed · there is nothing to show before it.",
    "T-4: needs from T-2: not said · checked: not needed, T-3 waits for it already",
    "T-6: can never start: it waits for itself",
    "T-1 and T-5 have the same result and belong together in one ticket: both make the export work.",
  ]) assert.ok(first.stdout.split("\n").includes(line), `${line}\n${first.stdout}${first.stderr}`);
  assert.equal(git(repo, "status", "--porcelain"), status);
  assert.equal(git(repo, "rev-parse", "HEAD"), head);
  assert.equal(existsSync(join(home, "repo")), false);
  assert.equal(cli("waits").stdout, first.stdout);
  assert.equal(questions().length, 1);
});

test("the command ends well only when every wait is needed, says why and can end", () => {
  const good = { waits: [answers([said("T-2", "T-1", "needed")])] };
  const tickets = { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]) };
  const outcome = (plan, changed = {}) => {
    const { status, stdout } = setup(plan, { ...tickets, ...changed }).cli("waits");
    return [status, stdout];
  };
  assert.equal(outcome(good)[0], 0);
  assert.equal(outcome(good, { "T-2": "# Two\n" })[1], "no ticket waits for another\n");
  assert.equal(outcome(good, { "T-2": "# Two\n\nDepends on: T-1\n" })[0], 1, "no reason given");
  assert.equal(outcome({ waits: [answers([said("T-2", "T-1", "not needed")])] })[0], 1, "not needed");
  assert.equal(outcome({ waits: [answers([said("T-2", "T-1", "part", "why.", "a name")])] })[0], 1, "a part");
  assert.equal(outcome(good, { "T-2": waiting("Two", ["T-7"]) })[0], 1, "never ends");
  const [status, stdout] = outcome({ waits: [LIMIT] });
  assert.equal(status, 1);
  assert.match(stdout, /^T-2: needs from T-1: its result\. · not checked yet$/m);
  assert.match(stdout, /^not everything could be checked: You've hit your session limit/m);
});

test("a stand-in project with six waiting tickets: only what is needed still waits after the run", async (t) => {
  const file = "the list of columns";
  const { config, state, text, subjects, cli, questions, repo } = setup(
    {
      waits: [answers([
        said("T-2", "T-1", "needed", "without the export there is no file to send."),
        said("T-3", "T-1", "not needed", "the dark screen has nothing to do with the export."),
        said("T-4", "T-2", "part", "the preview only shows who gets the mail.", "the list of addresses"),
        said("T-5", "T-6", "needed", "the total is made of the rows."),
        said("T-6", "T-5", "needed", "the rows are sorted by the total."),
        said("T-7", "T-1", "hard to say"),
      ])],
      "agent/T-1": builds("one", { until: { file: LOG, has: "T-3 Dark screen: started" } }),
      "agent/T-3": builds("three"),
    },
    {
      "T-1": "# Export as a file\n",
      "T-2": waiting("Send the export by mail", ["T-1"], "the exported file, because that is what is sent"),
      "T-3": waiting("Dark screen", ["T-1"], "nothing I could name"),
      "T-4": `# Preview of the mail\n\nDepends on: T-1, T-2\nNeeds from T-1: ${file}.\nNeeds from T-2: the addresses it sends to.\n`,
      "T-5": waiting("Totals", ["T-6"], "the rows it adds up"),
      "T-6": waiting("Rows sorted by total", ["T-5"], "the total it sorts by"),
      "T-7": waiting("Choose the columns", ["T-1"], file),
    },
  );
  const shown = () => cli("status").stdout.split("\n").filter((line) => /^(ready|T-\d+)/.test(line));
  const before = shown();
  assert.equal(await runOnce(config, state), "2 review");
  const after = shown();
  assert.deepEqual(subjects(), ["T-3: no longer waits for T-1", "T-4: no longer waits for T-1", "init"]);
  assert.deepEqual(Object.keys(state.tickets).sort(), ["T-1", "T-3"]);
  for (const line of [
    "T-2: waiting for T-1 to be merged",
    "T-4: waiting for T-2 to be merged",
    "T-4: needs from T-2: the addresses it sends to. · checked: only a part is needed: the list of addresses · the preview only shows who gets the mail.",
    "T-5: can never start: it waits in a circle: T-5 → T-6 → T-5",
    "T-7: needs from T-1: the list of columns. · not checked yet",
  ]) assert.ok(after.includes(line), `${line}\n${after.join("\n")}`);
  assert.match(text("T-4"), /^Not waiting for T-1, covered by T-2: T-2 waits for it already\.$/m);
  assert.doesNotMatch(questions()[0], /T-4 waits for T-1/);
  assert.ok(questions().slice(1).every((question) => question.includes("- T-7 waits for T-1.") && !question.includes("- T-2 waits for")));
  const started = readFileSync(join(config.home, "orchestrator.log"), "utf8").split("\n").filter((line) => / started: |^\S+ waits: |waits for/.test(line)).map((line) => line.replace(/^\S+ /, "").replace(/, ports.*/, ""));
  const commits = git(repo, "log", "--reverse", "--stat=100", "--format=%n%s", "main", "--", "tickets/ready").split("\n");
  for (const line of ["status before the run:", ...before, "", "what the run said:", ...started, "", "status after the run:", ...after, "", "commits on main:", ...commits.slice(commits.findIndex((one) => one.startsWith("T-")) - 1)]) t.diagnostic(line);
});

test("a run that fails while the check runs ends the check too", async () => {
  const { config, state, log } = setup({ waits: [{ when: ABOUT_WAITS, hang: true }] }, { "T-1": "# One\n", "T-2": waiting("Two", ["T-1"]) }, { parallel: 1 });
  const broken = { ...state, countStart: () => { throw new Error("the disk is gone"); } };
  await assert.rejects(runOnce(config, broken), /the disk is gone/);
  assert.match(log(), /waits: 0 of 1 checked/);
  assert.doesNotMatch(log(), /timed out/);
});
