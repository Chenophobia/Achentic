import assert from "node:assert/strict";
import childProcess, { execFileSync } from "node:child_process";
import dns from "node:dns";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import { delimiter, dirname, join } from "node:path";
import { mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runOnce } from "../lib/pipeline.mjs";
import { checkProject, guardPush, securityCheck } from "../lib/security.mjs";
import { openState } from "../lib/state.mjs";
import { ACCEPTED } from "../lib/unsafe.mjs";
import { note, noteNo, readTicketLog } from "../lib/ticketlog.mjs";
import { EXAMPLES } from "./made-up-keys.mjs";
import { passing } from "./passing.mjs";
import { tempDir } from "./temp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const PASS = { result: passing("looked fine") };
const KEY = EXAMPLES.github;
const KEY_FILE = `export const id = 1;\n${KEY.text}\n`;
const EVAL = "export const one = 1;\nexport const sum = (text) => eval(text);\n";

const FAKE_NPM = `#!/usr/bin/env node
const { appendFileSync, readFileSync, writeFileSync } = require("node:fs");
if (process.argv[2] === "ci") process.exit(0);
appendFileSync(process.env.FAKE_NPM_CALLS, "asked\\n");
if (process.env.FAKE_NPM_OFFLINE === "1") {
  console.log(JSON.stringify({ message: "request to the registry failed, reason: getaddrinfo ENOTFOUND" }));
  process.exit(1);
}
if (process.argv[2] === "install") {
  const { dependencies = {} } = JSON.parse(readFileSync("package.json", "utf8"));
  const packages = Object.fromEntries(Object.keys(dependencies).map((name) => ["node_modules/" + name, { version: "1.0.0" }]));
  writeFileSync("package-lock.json", JSON.stringify({ lockfileVersion: 3, packages: { "": { dependencies }, ...packages } }));
  process.exit(0);
}
const holes = { "bad-package": ["high", "GHSA-new"], "old-package": ["critical", "GHSA-old"], "mild-package": ["moderate", "GHSA-mild"] };
const vulnerabilities = {};
for (const key of Object.keys(JSON.parse(readFileSync("package-lock.json", "utf8")).packages)) {
  const name = key.replace("node_modules/", "");
  if (!holes[name]) continue;
  const [severity, id] = holes[name];
  vulnerabilities[name] = { via: [{ name, severity, url: "https://github.com/advisories/" + id, title: "a hole" }], nodes: [key] };
}
console.log(JSON.stringify({ auditReportVersion: 2, vulnerabilities }));
`;

const FAKE_BIOME = `#!/usr/bin/env node
const { readFileSync, readdirSync } = require("node:fs");
const refuse = (words) => {
  console.error(words);
  process.exit(1);
};
const args = process.argv.slice(2);
const config = JSON.parse(readFileSync(args.find((one) => one.startsWith("--config-path=")).slice(14) + "/biome.json", "utf8"));
const unknown = Object.keys(config).filter((key) => !["vcs", "files", "javascript", "linter"].includes(key));
if (unknown.length > 0 || JSON.stringify(config).includes('"preset"')) refuse("Found an unknown key in the configuration");
if (args.includes("--max-diagnostics=none")) refuse("couldn't parse none: invalid digit found in string");
if (!args.includes("--reporter=github") || !args.includes("--only=security")) refuse("this stand-in only answers the way every version can");
const note = (category, file, line, words) => console.log("::error title=" + category + ",file=" + process.cwd() + "/src/" + file + ",line=" + line + ",endLine=" + line + ",col=1,endColumn=2::" + words);
for (const name of readdirSync("src")) {
  const source = readFileSync("src/" + name, "utf8");
  if (source.includes("UNREADABLE")) continue;
  source.split(String.fromCharCode(10)).forEach((text, at) => {
    if (text.includes("LINTER-SEES") && !text.includes("biome-ignore")) note("lint/security/noGlobalEval", name, at + 1, 'Do not use "eval"().');
    if (text.includes("eval" + "(")) note("lint/security/noGlobalEval", name, at + 1, "Do not use eval().");
    if (text.includes("apiKey")) note("lint/security/noSecrets", name, at + 1, "Potential secret found.");
  });
}
`;

const programs = tempDir("programs-");
writeFileSync(join(programs, "npm"), FAKE_NPM);
chmodSync(join(programs, "npm"), 0o755);
process.env.PATH = `${programs}${delimiter}${process.env.PATH}`;

const manifest = (dependencies = {}, devDependencies = {}) => `${JSON.stringify({ scripts: { gates: "sh scripts/gates.sh" }, dependencies, devDependencies })}\n`;

function lock(dependencies) {
  const installed = Object.keys(dependencies).map((name) => [`node_modules/${name}`, { version: "1.0.0" }]);
  return `${JSON.stringify({ lockfileVersion: 3, packages: { "": { dependencies }, ...Object.fromEntries(installed) } }, null, 2)}\n`;
}

const packages = (...names) => {
  const dependencies = Object.fromEntries(names.map((name) => [name, "1.0.0"]));
  return { "package.json": manifest(dependencies), "package-lock.json": lock(dependencies) };
};

const git = (repo, ...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();

function write(repo, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
}

function commit(repo, files, message = "change") {
  write(repo, files);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", message);
}

function setup(plan = [], files = {}) {
  const root = tempDir("security-");
  const repo = join(root, "app");
  mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  git(repo, "config", "user.name", "test");
  git(repo, "config", "user.email", "test@localhost");
  commit(repo, { "scripts/gates.sh": "cat src/*.js 2>/dev/null || true\n", "package.json": manifest(), "tickets/ready/001-thing.md": "# Thing\n", ".gitignore": "node_modules/\n", ...files }, "init");
  const planFile = join(root, "plan.json");
  writeFileSync(planFile, JSON.stringify(plan));
  process.env.FAKE_PLAN = planFile;
  process.env.FAKE_NPM_CALLS = join(root, "npm-calls");
  delete process.env.FAKE_NPM_OFFLINE;
  const config = {
    repo,
    home: join(root, "home"),
    tryRoot: root,
    base: "main",
    gates: "sh scripts/gates.sh",
    claudeBin: join(here, "fake-claude.mjs"),
    builderModel: "sonnet",
    verifierModel: "opus",
    dailyCap: 3,
    buildMaxUsd: 6,
    verdictMaxUsd: 4,
    maxAttempts: 3,
    buildTimeoutMs: 20_000,
    verdictTimeoutMs: 20_000,
    gatesTimeoutMs: 20_000,
  };
  mkdirSync(config.home);
  const calls = () => readFileSync(`${planFile}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const npmAsked = () => existsSync(process.env.FAKE_NPM_CALLS);
  return { root, repo, config, calls, npmAsked, state: openState(join(root, "state")) };
}

function branch(repo, files) {
  git(repo, "switch", "-q", "-c", "work");
  commit(repo, files);
}

const everyFile = (dir) => readdirSync(dir, { recursive: true }).map((name) => join(dir, name)).filter((path) => statSync(path).isFile());
const JOB = { id: "001-thing", label: "001-thing" };

test("one planted mistake of each kind sends the ticket back with file, line and rule, three tries, and the key's value is in no file", async () => {
  const planted = { write: { "src/key.js": KEY_FILE, "src/sum.js": EVAL, ...packages("bad-package") }, commit: true };
  const again = (text) => ({ write: { "note.txt": text }, commit: true });
  const { root, config, state, calls } = setup([planted, again("1"), again("2")]);
  assert.equal(await runOnce(config, state), "blocked");
  assert.equal(calls().length, 3);
  const prompt = calls()[1].join("\n");
  assert.match(prompt, /keys\/github in src\/key\.js:2 \(commit [0-9a-f]{10}\)/);
  assert.match(prompt, /unsafe\/input-as-code in src\/sum\.js:2/);
  assert.ok(prompt.includes(`Accepted for unsafe/input-as-code: ${ACCEPTED["input-as-code"]}.`), "the builder is told what is accepted");
  assert.ok(!prompt.includes("Accepted for unsafe/weak-random"), "only for what was found");
  assert.match(prompt, /packages\/GHSA-new in package-lock\.json:\d+/);
  const said = [...everyFile(join(root, "state")), ...everyFile(config.home), join(root, "plan.json.calls")];
  assert.ok(said.some((path) => readFileSync(path, "utf8").includes("[key: github]")), "the gates printed the file");
  for (const path of said) assert.ok(!readFileSync(path, "utf8").includes(KEY.secret), path);
  const noes = readTicketLog(config.home, "001-thing").filter((line) => line.type === "no" && line.who === "security checks");
  assert.equal(noes.length, 3);
  assert.match(noes[0].reason, /keys\/github in src\/key\.js:2/);
});

test("the ticket log keeps no key, from an agent's words or from a reason its length limit would cut in two", () => {
  const dir = tempDir("ticket-log-");
  note(dir, "001-thing", { type: "end", what: `kept ${KEY.secret}`, read: [{ file: "a", why: KEY.secret }] });
  const said = readFileSync(everyFile(dir)[0], "utf8");
  assert.ok(said.includes("kept [key: github]") && !said.includes(KEY.secret));
  noteNo(dir, "001-thing", "gates", `${"a ".repeat(145)}${KEY.secret}`);
  for (const path of everyFile(dir)) assert.ok(!readFileSync(path, "utf8").includes(KEY.secret.slice(0, 8)), path);
});

test("a hole that was there before gives a note and does not stop the ticket, and a moderate one is left alone", async () => {
  const { root, config, state, npmAsked } = setup([{ write: packages("old-package", "mild-package"), commit: true }, PASS], packages("old-package"));
  assert.equal(await runOnce(config, state), "review");
  assert.ok(npmAsked());
  const log = readFileSync(join(root, "state/logs/001-thing-security.txt"), "utf8");
  assert.match(log, /^0 found, 1 known before this ticket[\s\S]*packages\/GHSA-old/);
  assert.doesNotMatch(log, /GHSA-mild/);
});

test("packages are asked about only when the ticket changes them", async () => {
  const { config, state, npmAsked } = setup([{ write: { "src/a.js": "export const a = 1;\n" }, commit: true }, PASS], packages("bad-package"));
  assert.equal(await runOnce(config, state), "review");
  assert.ok(!npmAsked());
});

test("a check that cannot run stops the ticket and never counts as passed", async () => {
  const { config, state, calls } = setup([{ write: packages("left"), commit: true }, PASS]);
  process.env.FAKE_NPM_OFFLINE = "1";
  assert.equal(await runOnce(config, state), "blocked");
  assert.match(state.tickets["001-thing"].reason, /Security checks could not run: packages: npm audit gave no answer[\s\S]*needs the internet/);
  assert.equal(calls().length, 1);
});

const ALLOW = "unsafe/input-as-code src/sum.js:2 the text is our own\n";

test("an agent cannot allow a false alarm itself, and the owner's line on the base branch does", async () => {
  const self = { write: { "src/sum.js": EVAL, "scripts/security-allow.txt": ALLOW }, commit: true };
  const agent = setup([self, PASS]);
  assert.equal(await runOnce(agent.config, agent.state), "blocked");
  assert.match(agent.state.tickets["001-thing"].reason, /protected files: scripts\/security-allow\.txt/);

  const unit = setup();
  branch(unit.repo, self.write);
  assert.equal((await securityCheck(unit.config, unit.state, JOB)).kind, "retry");

  const owner = setup([{ write: { "src/sum.js": EVAL }, commit: true }, PASS], { "scripts/security-allow.txt": ALLOW });
  assert.equal(await runOnce(owner.config, owner.state), "review");
});

test("a key anywhere in what would be pushed stops the push, even when a later commit removes it", () => {
  const { root, repo, config } = setup();
  git(root, "init", "-q", "--bare", "origin.git");
  git(repo, "remote", "add", "origin", join(root, "origin.git"));
  git(repo, "push", "-q", "origin", "main");
  branch(repo, { "src/key.js": KEY_FILE });
  commit(repo, { "src/key.js": "export const id = 1;\n" });
  assert.throws(() => guardPush(config, "work"), (error) => {
    assert.match(error.message, /Nothing was pushed, because a key would have left this machine: keys\/github in src\/key\.js:2 \(commit/);
    return !error.message.includes(KEY.secret);
  });
  guardPush(config, "main");
});

test("a key used as the name of a file stops the ticket and the push, whether the file is empty, new or renamed", async () => {
  const name = `src/${KEY.secret}.txt`;
  const added = (text) => (repo) => commit(repo, { [name]: text });
  const renamed = (repo) => {
    git(repo, "mv", "src/old.txt", name);
    git(repo, "commit", "-q", "-m", "rename");
  };
  for (const [before, change] of [[{}, added("")], [{}, added("some words\n")], [{ "src/old.txt": "the same words\n" }, renamed]]) {
    const { root, repo, config, state } = setup([], before);
    git(root, "init", "-q", "--bare", "origin.git");
    git(repo, "remote", "add", "origin", join(root, "origin.git"));
    git(repo, "push", "-q", "origin", "main");
    git(repo, "switch", "-q", "-c", "work");
    change(repo);
    const step = await securityCheck(config, state, JOB);
    assert.equal(step.kind, "retry");
    assert.match(step.message, /keys\/github in src\/\[key: github\]\.txt:1 \(commit [0-9a-f]{10}\): a GitHub token in the file's name/);
    assert.ok(!step.message.includes(KEY.secret));
    assert.throws(() => guardPush(config, "work"), (error) => /keys\/github/.test(error.message) && !error.message.includes(KEY.secret));
    assert.equal((await checkProject(config)).lines[0], "keys: 1 found");
    git(repo, "push", "-q", "origin", "work");
    commit(repo, { [name]: "changed\n" });
    guardPush(config, "work");
    git(repo, "rm", "-q", name);
    git(repo, "commit", "-q", "-m", "remove");
    guardPush(config, "work");
  }
});

test("a key used as the author's or committer's name stops the ticket and the push", async () => {
  for (const who of ["GIT_AUTHOR_NAME", "GIT_COMMITTER_NAME"]) {
    const { repo, config, state } = setup();
    process.env[who] = KEY.secret;
    try {
      branch(repo, { "src/a.js": "export const a = 1;\n" });
    } finally {
      delete process.env[who];
    }
    assert.match((await securityCheck(config, state, JOB)).message, /keys\/github in commit author:1 \(commit [0-9a-f]{10}\)/);
    assert.throws(() => guardPush(config, "work"), (error) => /keys\/github in commit author/.test(error.message) && !error.message.includes(KEY.secret));
  }
});

test("looking for keys opens no connection and starts no program but git, so no key is ever tried", async () => {
  const { repo, config, state } = setup();
  branch(repo, { "src/key.js": KEY_FILE });
  const refused = () => {
    throw new Error("no network in this test");
  };
  const connections = [mock.method(net.Socket.prototype, "connect", refused), mock.method(globalThis, "fetch", refused), mock.method(dns, "lookup", refused)];
  const started = ["spawn", "execFile", "execFileSync", "exec", "execSync"].map((name) => [name, mock.method(childProcess, name)]);
  syncBuiltinESMExports();
  try {
    assert.match((await securityCheck(config, state, JOB)).message, /keys\/github in src\/key\.js:2/);
    for (const one of connections) assert.equal(one.mock.callCount(), 0);
    const run = started.flatMap(([, method]) => method.mock.calls.map((call) => call.arguments[0]));
    assert.deepEqual([...new Set(run)], ["git"]);
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test("the linter's security rules are used where a project has the linter, and it not running stops the ticket", async () => {
  const withLinter = { "package.json": manifest({}, { "@biomejs/biome": "2.6.8" }) };
  const { repo, config, state } = setup([], withLinter);
  branch(repo, { "src/a.js": "// biome-ignore lint: no\nexport const a = 1; // LINTER-SEES\n" });
  const missing = await securityCheck(config, state, JOB);
  assert.equal(missing.kind, "block");
  assert.match(missing.message, /uses the linter Biome, but it is not installed/);

  write(repo, { "node_modules/.bin/biome": FAKE_BIOME });
  chmodSync(join(repo, "node_modules/.bin/biome"), 0o755);
  const found = await securityCheck(config, state, JOB);
  assert.equal(found.kind, "retry");
  assert.match(found.message, /^Security checks found 1 problem[\s\S]*biome\/noGlobalEval in src\/a\.js:2: Do not use "eval"\(\)/);
});

const withBiome = () => {
  const made = setup([], { "package.json": manifest({}, { "@biomejs/biome": "1.9.4" }) });
  write(made.repo, { "node_modules/.bin/biome": FAKE_BIOME });
  chmodSync(join(made.repo, "node_modules/.bin/biome"), 0o755);
  return made;
};

test("a harmless change passes on a project whose linter is an older one, and noSecrets is left out", async () => {
  const { repo, config, state } = withBiome();
  branch(repo, { "src/a.js": "export const one = 1;\n", "src/b.ts": "export const apiKeyName = 'x';\n" });
  assert.deepEqual(await securityCheck(config, state, JOB), { kind: "ok" });
});

test("a file the linter passes over without a word stops the ticket", async () => {
  const { repo, config, state } = withBiome();
  branch(repo, { "src/a.js": "export const one = 1;\n", "src/b.js": "// UNREADABLE" });
  const step = await securityCheck(config, state, JOB);
  assert.equal(step.kind, "block");
  assert.match(step.message, /linter Biome of the project did not finish: it did not check every file/);
});

test("a renamed folder does not bring its old holes again", async () => {
  const dependencies = { "old-package": "1.0.0" };
  const moved = setup([], { "app/package.json": manifest(dependencies), "app/package-lock.json": lock(dependencies) });
  git(moved.repo, "switch", "-q", "-c", "work");
  git(moved.repo, "mv", "app", "web");
  git(moved.repo, "commit", "-q", "-m", "rename");
  assert.deepEqual(await securityCheck(moved.config, moved.state, JOB), { kind: "ok" });
  assert.ok(!moved.npmAsked());

  const more = { ...dependencies, left: "1.0.0" };
  commit(moved.repo, { "web/package.json": manifest(more), "web/package-lock.json": lock(more) });
  assert.deepEqual(await securityCheck(moved.config, moved.state, JOB), { kind: "ok" });
  assert.match(readFileSync(join(moved.root, "state/logs/001-thing-security.txt"), "utf8"), /^0 found, 1 known before[\s\S]*GHSA-old in web\/package-lock\.json/);
});

test("adding the first lockfile does not bring the holes the project already had, and a new package still counts", async () => {
  const had = { "old-package": "1.0.0" };
  const { root, repo, config, state } = setup([], { "package.json": manifest(had) });
  branch(repo, { "package-lock.json": lock(had) });
  assert.deepEqual(await securityCheck(config, state, JOB), { kind: "ok" });
  assert.match(readFileSync(join(root, "state/logs/001-thing-security.txt"), "utf8"), /^0 found, 1 known before[\s\S]*GHSA-old/);

  const more = { ...had, "bad-package": "1.0.0" };
  commit(repo, { "package.json": manifest(more), "package-lock.json": lock(more) });
  const step = await securityCheck(config, state, JOB);
  assert.equal(step.kind, "retry");
  assert.match(step.message, /found 1 problem[\s\S]*packages\/GHSA-new/);
});

test("a manifest nobody changed that the lockfile does not cover is left alone, and a changed one out of step is not", async () => {
  const fixture = { "test/fixtures/shop/package.json": manifest({ "shop-thing": "1.0.0" }) };
  const { repo, config, state } = setup([], { ...packages("left"), ...fixture });
  branch(repo, packages("left", "right"));
  assert.deepEqual(await securityCheck(config, state, JOB), { kind: "ok" });
  commit(repo, { "package.json": packages("left", "right", "up")["package.json"] });
  assert.match((await securityCheck(config, state, JOB)).message, /found 1 problem[\s\S]*packages\/lockfile in package\.json:\d+: up does not stand/);
});

test("a folder that names the linter but has nothing installed gets Achentic's own rules, and the output says so", async () => {
  const { root, repo, config, state } = setup([], { "template/package.json": manifest({}, { "@biomejs/biome": "2.6.8" }) });
  branch(repo, { "template/src/a.js": "export const a = 1;\n" });
  assert.equal((await securityCheck(config, state, JOB)).kind, "ok");
  assert.match(readFileSync(join(root, "state/logs/001-thing-security.txt"), "utf8"), /template names the linter Biome but has nothing installed/);
});

test("one command checks a whole project, writes what it finds to a private file and prints only numbers", async () => {
  const { config } = setup([], { "src/key.js": KEY_FILE, "src/sum.js": EVAL, ...packages("bad-package") });
  const { lines, complete } = await checkProject(config);
  assert.ok(complete);
  assert.deepEqual(lines.slice(0, 3), ["keys: 1 found", "unsafe code: 1 found", "packages: 1 found"]);
  const file = lines[3].replace("report: ", "");
  assert.ok(file.startsWith(join(config.home, "security")));
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const report = readFileSync(file, "utf8");
  assert.match(report, /keys\/github in src\/key\.js:2[\s\S]*unsafe\/input-as-code in src\/sum\.js:2[\s\S]*packages\/GHSA-new/);
  assert.ok(!report.includes(KEY.secret));
  assert.doesNotMatch(lines.join("\n"), /src\/|GHSA/);
});
