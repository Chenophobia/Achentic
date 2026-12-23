import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { main } from "../helpers.mjs";
import { answersOf, helpersConfig, loadHelpers, runHelper, wake } from "../lib/helpers.mjs";
import { runOnce } from "../lib/pipeline.mjs";
import { openState } from "../lib/state.mjs";
import { HELPERS_DIR, KEY, addApp, helperWorld, ownHelpers, put, savedFiles, until } from "./helpers-harness.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const CLI = join(here, "../helpers.mjs");
const SONNET = "claude-sonnet-5-6";
const OPUS = "claude-opus-5-6";
const MERGE = { woke: "merged", tickets: [{ project: "Notes", id: "N-1", title: "Buttons" }] };

function helperFile({ name = "name: Twelfth\n", description = "description: Counts to twelve.\n", model = `model: {id: ${SONNET}}\n`, wakes = "ask" } = {}) {
  return `---\n${name}${description}${model}metadata: {wakes: ${wakes}}\n---\n\nYou are the Twelfth.\n`;
}

function cli(world, ...args) {
  const env = { ...process.env, ACHENTIC_HOME: world.home, ACHENTIC_ANT_BIN: world.config.antBin, ACHENTIC_GH_BIN: world.config.ghBin };
  return spawnSync(process.execPath, [CLI, ...args], { env, encoding: "utf8" });
}

function rows(world, slug) {
  return answersOf(world.config, { slug });
}

function helperLog(world) {
  return readFileSync(join(world.home, "helpers/helpers.log"), "utf8").trim().split("\n");
}

test("the repository holds the eleven helpers, and only the Scout uses the open environment", () => {
  const helpers = loadHelpers(HELPERS_DIR);
  assert.deepEqual(helpers.map((helper) => [helper.slug, helper.model, helper.wakes, helper.environment].join(" ")), [
    `coach ${OPUS} ask closed`,
    `guard ${SONNET} ask closed`,
    `housekeeper ${SONNET} ask closed`,
    `inventor ${OPUS} ask closed`,
    `owners-eye ${OPUS} filed closed`,
    `planner ${OPUS} ask closed`,
    `reporter ${SONNET} merged closed`,
    `scout ${OPUS} ask web`,
    `teacher ${SONNET} ask closed`,
    `treasurer ${SONNET} ask closed`,
    `troubleshooter ${OPUS} blocked closed`,
  ]);
  assert.match(readFileSync(join(HELPERS_DIR, "environments/closed.yaml"), "utf8"), /type: limited, allowed_hosts: \[github\.com, codeload\.github\.com\]/);
  assert.match(readFileSync(join(HELPERS_DIR, "environments/web.yaml"), "utf8"), /type: unrestricted/);
});

test("a file that is not valid YAML is refused by name instead of being sent", async () => {
  const world = helperWorld();
  const agents = join(ownHelpers(world), "agents");
  put(join(agents, "x-colon.md"), helperFile({ description: "description: Finds leftovers: old ones.\n" }));
  put(join(agents, "x-tick.md"), helperFile({ description: "description: \`list\` things.\n" }));
  put(join(agents, "x-quoted.md"), helperFile({ description: 'description: "Finds leftovers: old ones."\n' }));
  assert.match(await main(["list"], world.config), /x-quoted: Finds leftovers: old ones\.[\s\S]*x-colon\.md is refused: its description needs quotes[\s\S]*x-tick\.md is refused: its description needs quotes/);
  assert.equal(await main(["sync"], world.config), "12 helpers are up to date.");
});

test("a file ant refuses is named, and the helpers after it are still brought up to date", async () => {
  const world = helperWorld({ plan: { refuses: "agents/coach.md" } });
  await assert.rejects(main(["sync"], world.config), /1 of 11 helpers could not be brought up to date: coach: ant said "it went wrong"/);
  assert.equal(world.calls("apply").length, 11);
});

test("a twelfth file is listed, created on the next sync and can be asked", async () => {
  const world = helperWorld();
  put(join(ownHelpers(world), "agents/twelfth.md"), helperFile());
  assert.match(await main(["list"], world.config), /twelfth: Counts to twelve\.\n {2}speaks when asked, last answered never/);
  assert.equal(await main(["sync"], world.config), "12 helpers are up to date.");
  assert.ok(world.calls("apply").some((call) => call.args.includes("agents/twelfth.md")));
  assert.equal(await main(["ask", "Twelfth", "How many?"], world.config), "It works.");
  assert.equal(world.calls("create")[0].input.agent, "id-of-agents/twelfth.md");
  assert.match(await main(["list"], world.config), /twelfth: .*\n.*last answered \d{4}-/);
});

test("a helper is asked by its file name or its name, however either is capitalised", async () => {
  const world = helperWorld();
  put(join(ownHelpers(world), "agents/Skald.md"), helperFile({ name: "name: Old Skald\n" }));
  for (const name of ["Skald", "skald", "old skald"]) assert.equal(await main(["ask", name, "Well?"], world.config), "It works.");
});

test("one line in its file switches when a helper speaks, and a broken file is refused by name while the others work", async () => {
  const world = helperWorld();
  const agents = join(ownHelpers(world), "agents");
  const reporter = readFileSync(join(agents, "reporter.md"), "utf8");
  writeFileSync(join(agents, "reporter.md"), reporter.replace("wakes: merged", "wakes: blocked"));
  put(join(agents, "x-lines.md"), helperFile().replace("metadata: {wakes: ask}", "metadata:\n  wakes: filed").replace(`{id: ${SONNET}}`, OPUS));
  put(join(agents, "x-word.md"), helperFile({ wakes: "sometimes" }));
  put(join(agents, "x-name.md"), helperFile({ name: "" }));
  put(join(agents, "x-description.md"), helperFile({ description: "" }));
  put(join(agents, "x-model.md"), helperFile({ model: "" }));
  put(join(agents, "x-id.md"), helperFile().replace(`{id: ${SONNET}}`, "{effort: medium}"));
  const helpers = Object.fromEntries(loadHelpers(world.config.helpersDir).map((helper) => [helper.slug, helper]));
  assert.equal(helpers.reporter.wakes, "blocked");
  assert.deepEqual([helpers["x-lines"].wakes, helpers["x-lines"].model], ["filed", OPUS]);
  const said = await main(["list"], world.config);
  assert.match(said, /x-word\.md is refused: it wakes on "sometimes"/);
  for (const part of ["name", "description", "model"]) assert.match(said, new RegExp(`x-${part}\\.md is refused: it has no ${part}`));
  assert.match(said, /x-id\.md is refused: it has no model/);
  assert.equal(await main(["ask", "teacher", "Why?"], world.config), "It works.");
  await assert.rejects(main(["ask", "x-word", "Why?"], world.config), /There is no helper "x-word"/);
});

test("the command line prints an answer, and ends with an error for a name nobody has", () => {
  const world = helperWorld();
  addApp(world, "notes", { files: { "tickets/ready/N-1.md": "# Bigger buttons\n\nThumbs are wide.\n" } });
  const good = cli(world, "ask", "owners-eye", "Is it clear?", "--ticket", "notes:N-1");
  assert.deepEqual([good.status, good.stdout, good.stderr], [0, "It works.\n", ""]);
  assert.match(world.sent()[0], /Is it clear\?[\s\S]*Thumbs are wide\./);
  const wrong = cli(world, "ask", "nobody", "Hello?");
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /coach, guard, housekeeper, inventor, owners-eye, planner, reporter, scout, teacher, treasurer, troubleshooter/);
  assert.equal(cli(world, "ask", "teacher", "Hm?", "--ticket", "notes:N-9").status, 1);
  assert.equal(world.calls("create").length, 1);
});

test("a helper is sent to the account when its file changed and never when it did not, and the lock file stays in the home folder", async () => {
  const world = helperWorld();
  const agents = join(ownHelpers(world), "agents");
  await main(["ask", "teacher", "One?"], world.config);
  await main(["ask", "teacher", "Two?"], world.config);
  assert.equal(world.calls("apply").length, 1);
  assert.deepEqual(world.calls("apply")[0].args, ["apply", "--yes", "--lock-file", "lock.json", "agents/teacher.md", "environments/closed.yaml"]);
  writeFileSync(join(agents, "teacher.md"), `${readFileSync(join(agents, "teacher.md"), "utf8")}\nBe brief.\n`);
  await main(["ask", "teacher", "Three?"], world.config);
  assert.equal(world.calls("apply").length, 2);
  assert.match(readFileSync(join(world.home, "helpers/apply/agents/teacher.md"), "utf8"), /Be brief/);
  assert.ok(existsSync(join(world.home, "helpers/apply/lock.json")));
  assert.deepEqual(savedFiles(world.config.helpersDir).filter((file) => file.includes("lock")), []);
});

test("an answer is saved with its headline taken off the text, or its first sentence as the headline", async () => {
  const world = helperWorld({ plan: { answer: "Two things.\nBoth good.\n\n**HEADLINE:** Two good things", cost: "12.4" } });
  await main(["ask", "teacher", "What is new?"], world.config);
  world.setPlan({ answer: "The page is faster. Nobody noticed." });
  await main(["ask", "teacher", "And now?"], world.config);
  const [first, second] = rows(world, "teacher");
  assert.ok(Date.parse(first.at));
  assert.deepEqual({ ...first, at: "" }, { helper: "teacher", at: "", woke: "ask", question: "What is new?", text: "Two things.\nBoth good.", headline: "Two good things", costUsd: 0.13 });
  assert.deepEqual([second.text, second.headline], ["The page is faster. Nobody noticed.", "The page is faster."]);
});

test("a run that does not end in an answer is saved as failed with one plain reason and its cost, and is not tried again", async () => {
  const cases = [
    [{ stop: "budget_reached", cost: "104" }, /stopped at its budget of \$1\.00/, 1.04],
    [{ stop: "requires_action" }, /wait for an approval/, 0.07],
    [{ stop: "retries_exhausted" }, /ended in an error \(retries_exhausted\)/, 0.07],
    [{ status: "terminated", stop: "" }, /ended in an error/, 0.07],
    [{ answer: "" }, /without writing an answer/, 0.07],
    [{ fail: "create" }, /could not be started: ant said "it went wrong"/, 0],
    [{ die: "create" }, /could not be started: ant was stopped before it answered/, 1],
    [{ fail: "apply" }, /could not be brought up to date/, 0],
    [{ fail: "retrieve" }, /answer could not be read/, 1],
  ];
  for (const [plan, reason, cost] of cases) {
    const world = helperWorld({ plan });
    await assert.rejects(main(["ask", "teacher", "Well?"], world.config), reason);
    const saved = rows(world, "teacher");
    assert.equal(saved.length, 1);
    assert.match(saved[0].failed, reason);
    assert.equal(saved[0].costUsd, cost);
    assert.ok(world.calls("create").length <= 1);
  }
});

test("a run that is not finished in time fails and counts as its whole budget, which is set aside from the start", async () => {
  const world = helperWorld({ plan: { status: "running", stop: "" }, limitMs: 1500 });
  assert.equal(helpersConfig().limitMs, 600_000);
  const asked = assert.rejects(main(["ask", "teacher", "Still there?"], world.config), /not finished after/);
  await until(() => world.calls("retrieve").length > 0);
  assert.deepEqual(world.spent(), [100]);
  await asked;
  assert.deepEqual(world.spent(), [100]);
  assert.equal(rows(world, "teacher")[0].costUsd, 1);
});

test("the budget of a run is the smaller of a dollar and what is left of the day, and under ten cents nothing starts until tomorrow", async () => {
  let now = new Date("2026-12-23T12:00:00");
  const world = helperWorld({ plan: { cost: "68" }, dailyCents: 210, now: () => now });
  for (let turn = 0; turn < 3; turn += 1) await main(["ask", "teacher", "More?"], world.config);
  assert.deepEqual(world.calls("create").map((call) => call.input.budget), ["100", "100", "74"].map((amount) => ({ type: "limit", max_list_cost: { amount, currency: "USD" } })));
  await assert.rejects(main(["ask", "teacher", "More?"], world.config), /Today's \$2\.10 for helpers is used up/);
  await wake(world.config, [MERGE]);
  assert.match(helperLog(world).at(-1), /reporter not woken: Today's/);
  assert.equal(world.calls("create").length, 3);
  now = new Date("2026-12-24T00:10:00");
  assert.equal(await main(["ask", "teacher", "More?"], world.config), "It works.");
});

test("the daily limit is three dollars unless the setting names another, and nothing at all is a limit too", () => {
  const before = process.env.ACHENTIC_HELPERS_DAILY_USD;
  const { home } = helperWorld();
  const cents = (value) => {
    process.env.ACHENTIC_HELPERS_DAILY_USD = value;
    return helpersConfig({ home }).dailyCents;
  };
  try {
    assert.deepEqual(["", "1.5", "0", "lots"].map(cents), [300, 150, 0, 300]);
    put(join(home, "env"), "ACHENTIC_HELPERS_DAILY_USD=0 # off\n");
    assert.deepEqual(["", "1.5"].map(cents), [0, 150], "the machine's settings file counts when the terminal names nothing");
    delete process.env.ACHENTIC_HELPERS_DAILY_USD;
    assert.equal(helpersConfig({ home }).dailyCents, 0);
  } finally {
    if (before === undefined) delete process.env.ACHENTIC_HELPERS_DAILY_USD;
    else process.env.ACHENTIC_HELPERS_DAILY_USD = before;
  }
});

test("one helper runs at a time", async () => {
  const world = helperWorld();
  const helpers = loadHelpers(HELPERS_DIR).filter((helper) => ["teacher", "coach", "guard"].includes(helper.slug));
  await Promise.all(helpers.map((helper) => runHelper(world.config, helper, { question: "You too?" })));
  assert.deepEqual(world.calls().map((call) => call.step), Array(3).fill(["apply", "create", "retrieve", "list", "list"]).flat());
});

test("asks started together from separate processes run one at a time and stay inside the day", async () => {
  for (let round = 0; round < 8; round += 1) {
    const world = helperWorld({ plan: { cost: "30" } });
    const env = { ...process.env, ACHENTIC_HOME: world.home, ACHENTIC_ANT_BIN: world.config.antBin, ACHENTIC_GH_BIN: world.config.ghBin, ACHENTIC_HELPERS_DAILY_USD: "0.60" };
    const said = await Promise.all(["teacher", "coach", "guard"].map((name) => new Promise((resolve) => {
      const child = spawn(process.execPath, [CLI, "ask", name, "You too?"], { env });
      let stderr = "";
      child.stderr.on("data", (chunk) => (stderr += chunk));
      child.on("close", (status) => resolve({ status, stderr }));
    })));
    assert.deepEqual(said.map((one) => one.status).sort(), [0, 0, 1], said.map((one) => one.stderr).join(""));
    assert.match(said.find((one) => one.status === 1).stderr, /is used up/);
    assert.deepEqual(world.spent(), [60]);
  }
});

test("without the key file asking names the missing file, and an event is skipped with one line and not made up for", async () => {
  const world = helperWorld({ key: "" });
  const asked = cli(world, "ask", "teacher", "Hello?");
  assert.equal(asked.status, 1);
  assert.match(asked.stderr, /^The key file \S*helpers\.env is missing\..*\n$/);
  await wake(world.config, [MERGE]);
  assert.equal(helperLog(world).length, 1);
  assert.match(helperLog(world)[0], /skipped 1 event\(s\): The key file .* is missing/);
  put(join(world.home, "helpers.env"), `ANTHROPIC_API_KEY=${KEY}\n`);
  assert.equal(await main(["ask", "teacher", "Now?"], world.config), "It works.");
  assert.equal(world.calls("create").length, 1);
});

test("the key reaches the ant process, which gets nothing else, and is never printed or saved", () => {
  const world = helperWorld({ plan: { answer: `Your key is ${KEY}.\nHEADLINE: ${KEY}` } });
  const answered = cli(world, "ask", "teacher", `Is ${KEY} my key?`);
  world.setPlan({ fail: "create", stderr: `bad key ${KEY}` });
  const refused = cli(world, "ask", "teacher", "And now?");
  assert.deepEqual([answered.status, refused.status], [0, 1]);
  for (const call of world.calls()) {
    assert.deepEqual(Object.keys(call.env).filter((name) => name !== "__CF_USER_TEXT_ENCODING").sort(), ["ANTHROPIC_API_KEY", "HOME", "PATH"]);
    assert.equal(call.env.ANTHROPIC_API_KEY, KEY);
    assert.ok(!JSON.stringify([call.args, call.input]).includes(KEY));
  }
  const said = [answered, refused].map((outcome) => outcome.stdout + outcome.stderr).join("");
  assert.ok(!said.includes(KEY), said);
  const files = savedFiles(world.home).filter((file) => file !== join(world.home, "helpers.env"));
  assert.ok(files.length > 5);
  for (const file of files) assert.ok(!readFileSync(file, "utf8").includes(KEY), file);
});

test("a ticket build, its gates and its check do not have the key, and the builder's sandbox cannot read its file", async () => {
  const world = helperWorld();
  await main(["ask", "teacher", "Warm up?"], world.config);
  const { repo, dir } = addApp(world, "app", {
    files: { ".gitignore": ".verify-evidence/\n", "package.json": "{}\n", "tickets/ready/A-1.md": "# Thing\n", "scripts/gates.sh": "env > ../../gates.env\n", "scripts/check.sh": "env > ../../check.env\n" },
  });
  const spy = join(world.root, "spy.mjs");
  const nodeEnv = join(world.root, "node.env");
  put(spy, `import { appendFileSync } from "node:fs";\nappendFileSync(${JSON.stringify(nodeEnv)}, JSON.stringify([process.argv, process.env]) + "\\n");\n`);
  put(join(world.root, "plan.json"), JSON.stringify([{ write: { "feature.txt": "x" }, commit: true }, { result: "fine\n\nVERDICT: PASS" }]));
  process.env.FAKE_PLAN = join(world.root, "plan.json");
  process.env.NODE_OPTIONS = `--import=${spy}`;
  const settings = {
    repo, home: dir, base: "main", gates: "sh scripts/gates.sh", check: "sh scripts/check.sh", claudeBin: join(here, "fake-claude.mjs"), builderModel: "sonnet", verifierModel: "opus",
    dailyCap: 3, buildMaxUsd: 6, verdictMaxUsd: 4, maxAttempts: 1, buildTimeoutMs: 20_000, verdictTimeoutMs: 20_000, gatesTimeoutMs: 20_000, sandbox: true,
  };
  try {
    assert.equal(await runOnce(settings, openState(dir)), "review", readFileSync(join(dir, "state.json"), "utf8"));
  } finally {
    delete process.env.NODE_OPTIONS;
  }
  const seen = [join(world.root, "gates.env"), join(world.root, "check.env"), nodeEnv].map((file) => readFileSync(file, "utf8"));
  assert.ok(seen[2].includes("fake-claude.mjs"));
  for (const text of seen) assert.ok(!text.includes(KEY));
  const [argv] = seen[2].split("\n").filter((line) => line.includes("--settings")).map((line) => JSON.parse(line)[0]);
  const { sandbox, permissions } = JSON.parse(argv[argv.indexOf("--settings") + 1]);
  const file = join(world.home, "helpers.env");
  assert.ok(["~/.achentic/helpers.env", file].every((path) => sandbox.filesystem.denyRead.includes(path)));
  assert.ok(["Read(~/.achentic/helpers.env)", `Read(/${file})`].every((rule) => permissions.deny.includes(rule)));
});
