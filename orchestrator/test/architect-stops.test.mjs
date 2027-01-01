import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resume } from "../lib/decisions.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { DECIDES, SECTIONS, answer } from "./decided.mjs";
import { passing } from "./passing.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ID = "001-thing";
const PASS = { result: passing("looked fine") };
const GOOD = { write: { "feature.txt": "x" }, commit: true };
const FILED = "how are cards stored?";
const ARENA = { when: "^# Architect", result: "RESULT: ARENA sceptic, speed: where do cards live?", session: "arch-1" };
const RULING = { when: "researchers of your arena have answered", result: answer(SECTIONS, "WINNER: Sceptic\nRESULT: DECIDED"), session: "arch-1" };
const research = (name) => ({ when: `Your lens is ${name}:`, result: `${name} proposal`, session: `s-${name}` });
const critique = (name) => ({ when: `still the ${name} researcher`, result: `${name} critique`, session: `s-${name}` });
const ROUNDS = [research("Sceptic"), research("Speed"), critique("Sceptic"), critique("Speed")];
const ask = (question) => ({ result: `ARCHITECT: ${question}`, session: "b-1" });
const limit = (when) => ({ ...(when && { when }), error: true, result: "You've hit your session limit · resets 1am (Europe/Lisbon)" });
const paused = (names) => JSON.stringify({ up: [], paused: names });

const STOPS = {
  "the first answer": { plan: () => [limit("^# Architect")] },
  "the research": { kept: true, plan: () => [ARENA, limit("Your lens is Sceptic:"), research("Speed")] },
  "the critique": { kept: true, plan: () => [ARENA, research("Sceptic"), research("Speed"), limit("still the Sceptic researcher"), critique("Speed")] },
  "the ruling": { kept: true, plan: () => [ARENA, ...ROUNDS, limit("researchers of your arena have answered")] },
  "the research of a builder's question": { kept: true, ticket: "", first: "which store?", plan: () => [ARENA, ask("which store?"), limit("Your lens is Sceptic:"), research("Speed")] },
  "the builder going on": { plan: () => [DECIDES, limit()] },
  "the gates": { status: "blocked", settings: { maxAttempts: 1 }, repair: { ...GOOD, remove: ["bad"] }, plan: () => [DECIDES, { write: { bad: "x" }, commit: true }] },
  "the owner": { kept: true, status: "held", home: true, plan: (pauseFile) => [{ ...ARENA, write: { [pauseFile]: paused(["state"]) } }, ...ROUNDS] },
};

const CHANGES = {
  "Security: yes added": { ticket: (was) => `${was}\n\nSecurity: yes`, wanted: "This ticket touches logins, keys, private data or money." },
  "the Architect: line changed": { ticket: () => "Architect: how are passwords stored?", wanted: "how are passwords stored?" },
  "a new question from the builder": { asks: ask("which queue?"), wanted: "which queue?" },
  "a note from the command line": { note: "Security: yes\nArchitect: where do we keep the sign-in codes?", wanted: "where do we keep the sign-in codes?" },
};
const SIGN_IN = "where do we keep the sign-in codes?";
const SECURITY = CHANGES["Security: yes added"].wanted;

function git(repo, ...args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function setup(ticket, settings) {
  const root = tempDir("stops-");
  const repo = join(root, "app");
  const filed = join(repo, `tickets/ready/${ID}.md`);
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(dirname(filed), { recursive: true });
  writeFileSync(join(repo, "scripts/gates.sh"), "test ! -e bad\n");
  writeFileSync(join(repo, "package.json"), '{"scripts":{"gates":"sh scripts/gates.sh"}}\n');
  const file = (text) => writeFileSync(filed, `# Thing\n\n${text}\n`);
  file(ticket);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "init");
  const planFile = join(root, "plan.json");
  process.env.FAKE_PLAN = planFile;
  const play = (steps) => {
    writeFileSync(planFile, JSON.stringify(steps));
    rmSync(`${planFile}.n`, { force: true });
  };
  const change = (text) => {
    file(text);
    git(repo, "commit", "-q", "-a", "-m", "changed meanwhile");
  };
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const config = {
    repo, base: "main", gates: "sh scripts/gates.sh", claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus",
    dailyCap: 3, buildMaxUsd: 6, verdictMaxUsd: 4, arenaMaxUsd: 2, maxAttempts: 3,
    buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, arenaTimeoutMs: 20_000, gatesTimeoutMs: 20_000,
    ...settings,
  };
  return { root, config, state: openState(join(root, "state")), play, change, calls };
}

const isArchitect = (call) => /^# Architect|researchers of your arena|Your arena is over|Your answer cannot be used/.test(call[1]);
const isBuilder = (call) => call[call.indexOf("--permission-mode") + 1] === "acceptEdits";

async function walk(stop, change) {
  const ticket = stop.ticket ?? `Architect: ${FILED}`;
  const made = setup(ticket, stop.settings);
  const { root, config, state } = made;
  if (stop.home) config.home = state.dir;
  const pauseFile = join(root, "workers/queue.json");
  made.play(stop.plan(pauseFile));
  assert.equal(await runOnce(config, state), stop.status ?? "paused");

  if (change.ticket) made.change(change.ticket(ticket));
  made.play([DECIDES, ...ROUNDS, RULING, ...(change.asks ? [change.asks] : []), stop.repair ?? GOOD, PASS]);
  if (change.note || stop.status === "blocked") resume(config, state, ID, change.note);
  if (stop.status === "held") writeFileSync(pauseFile, paused([]));
  else if (state.tickets[ID].notBefore) {
    const later = Date.parse(state.tickets[ID].notBefore) + 1000;
    state.now = () => new Date(later);
  }
  const before = made.calls().length;
  assert.equal(await runOnce(config, state), "review");

  const calls = made.calls();
  const after = calls.slice(before);
  const from = change.asks ? after.findIndex(isBuilder) + 1 : 0;
  const asked = after.findIndex((call, at) => at >= from && isArchitect(call) && call[1].includes(change.wanted));
  const built = after.findIndex((call, at) => at >= from && isBuilder(call));
  assert.ok(asked >= 0 && asked < built, `the architect is asked "${change.wanted}" before the next build (architect ${asked}, build ${built})`);
  if (change.note) {
    for (const words of [SECURITY, change.note]) assert.ok(after[asked][1].includes(words), `the architect is sent "${words}"`);
  }

  const sent = calls.filter(isArchitect).map((call) => call[1]);
  assert.ok(sent.some((prompt) => prompt.includes(stop.first ?? FILED)), "the first question reached the architect");
  const { settled } = JSON.parse(readFileSync(join(state.dir, "choices", `${ID}.json`), "utf8"));
  for (const words of settled) assert.ok(sent.some((prompt) => prompt.includes(words)), `"${words}" is settled, so the architect was sent it`);

  if (stop.kept && change.asks) {
    assert.ok(!after.slice(0, from).some((call) => call[1].startsWith("# Architect")), "nothing changed, so the kept answer is used");
  }
}

test("line 9: wherever a run stops and whatever changes meanwhile, every question reaches the architect before the next build", async (t) => {
  for (const [where, stop] of Object.entries(STOPS)) {
    for (const [what, change] of Object.entries(CHANGES)) {
      await t.test(`stopped at ${where}, then ${what}`, () => walk(stop, change));
    }
  }
});

const AGAIN = { write: { "after.txt": "y" }, commit: true };
const BODY = "Keep a list.\n\nShow it.";
const added = (repo) => ({ theirs: [repo, `tickets/ready/${ID}.md`, `# Thing\n\nSecurity: yes\nArchitect: ${SIGN_IN}\n\n${BODY}\n`] });
const LATE = {
  "while the judge reads it": { ends: "review", plan: (repo) => [GOOD, { ...PASS, ...added(repo) }] },
  "while the judge reads it, with auto-merge": { ends: "merged", settings: { autoMerge: true }, plan: (repo) => [GOOD, { ...PASS, ...added(repo) }] },
  "while the merged branch is judged again": { ends: "merged", settings: { autoMerge: true }, plan: (repo) => [{ ...GOOD, theirs: [repo, "other.mjs", "export {};\n"] }, PASS, { ...PASS, ...added(repo) }] },
};

test("line 9: a line that reaches the base branch after the last build is answered before the ticket is ready or merges", async (t) => {
  for (const [when, late] of Object.entries(LATE)) {
    await t.test(when, async () => {
      const { config, state, play, calls } = setup(BODY, { parallel: 2, ...late.settings });
      play([...late.plan(config.repo), DECIDES, AGAIN, PASS, PASS]);
      assert.equal(await runOnce(config, state), late.ends);
      const made = calls();
      const asked = made.findIndex((call) => isArchitect(call) && call[1].includes(SIGN_IN) && call[1].includes(SECURITY));
      assert.ok(asked >= 0, "the architect is asked");
      assert.ok(made.slice(asked).some(isBuilder), "the builder goes on with the decision");
    });
  }
});
