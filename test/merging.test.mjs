import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cloneOf } from "../src/git.mjs";
import { createGithub } from "../src/github.mjs";
import { ticketTldr } from "../page/tickets.mjs";
import { until, workshop } from "./support.mjs";

const SIGN_IN = { "src/login.js": "export const open = false;\n" };
const INCLUDED = ["included.one@example.invalid", "included.two@example.invalid"];

function globalGitConfig(t, shop, email) {
  const global = join(shop.root, "gitconfig");
  const previous = process.env.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_GLOBAL = global;
  t.after(() => {
    if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL;
    else process.env.GIT_CONFIG_GLOBAL = previous;
  });
  writeFileSync(global, `[include]\npath = addresses.gitconfig\n[user]\nname = Other\nemail = ${email}\n`);
  writeFileSync(join(shop.root, "addresses.gitconfig"), `[user]\n${INCLUDED.map((address) => `email = ${address}\n`).join("")}`);
}

test("only private author and committer addresses can reach the remote", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  const address = "123+builder@users.noreply.github.com";
  const other = ["other", "example.invalid"].join("@");
  globalGitConfig(t, shop, other);
  const project = { id: "app", url: shop.origin };
  await cloneOf(shop.home, project, () => ({ name: "Old account", email: "456+old@users.noreply.github.com" }));
  const clone = await cloneOf(shop.home, project, () => ({ name: "New account", email: "789+new@users.noreply.github.com" }));
  assert.equal(execFileSync("git", ["config", "--local", "user.name"], { cwd: clone, encoding: "utf8" }).trim(), "New account");
  const base = shop.git("rev-parse", "main").trim();
  shop.plan("AP-1", { builder: [{ write: { "words.txt": "new words\n" }, waitFor: "go" }] });
  hub.add({ project: "app", text: "New words" });
  await shop.worker(hub).start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the first commit");
  const cwd = join(shop.home, "work", "app", "trees", "AP-1");
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const first = git("rev-parse", "HEAD");
  git("commit", "-q", "--allow-empty", "--author", `Other <${other}>`, "-m", "Already on the remote");
  const published = git("rev-parse", "HEAD");
  shop.git("fetch", "-q", cwd, published);
  git("commit", "-q", "--allow-empty", "--author", `Other <${other}>`, "-m", "Wrong author");
  const wrongAuthor = git("rev-parse", "HEAD");
  git("-c", `committer.email=${other}`, "commit", "-q", "-s", "--allow-empty", "-m", "Wrong committer");
  const wrongCommitter = git("rev-parse", "HEAD");
  const kept = "eslint@9.1.0, reviewer@users.noreply.github.com, `noreply@example.invalid`, unrelated@example.invalid";
  git("commit", "-q", "--allow-empty", "-m", "Credit a reviewer", "-m", `Reviewed-by: Reviewer <${other}>\n\nContact _${other}_ about ${kept}.\n\n_Contact ${other.toUpperCase()}_ or ${INCLUDED.join(", ")}\n\n[Trial log](/tmp/trace.txt)`);
  const wrongMessage = git("rev-parse", "HEAD");
  git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/heads/agent/AP-1");
  writeFileSync(join(shop.agents, "go"), "");
  const one = await shop.reaches(hub, "AP-1", "merged");
  const sent = shop.git("log", "--format=%ae %ce", `${published}..${one.head}`).trim().split(/\r?\n/);
  assert.deepEqual(sent.map((line) => line === `${address} ${address}`), [true, true, true]);
  const message = shop.git("log", "--format=%B", `${published}..${one.head}`);
  assert.equal(message.toLowerCase().includes(other), false);
  assert.equal(INCLUDED.some((address) => message.includes(address)), false);
  assert.equal(message.includes("_[address hidden]_"), true);
  assert.equal(message.includes("_Contact [address hidden]_"), true);
  assert.match(message, /Reviewed-by: Reviewer/);
  assert.equal(message.includes(kept), true);
  assert.doesNotMatch(message, /Trial log|\/tmp\/trace/);
  assert.match(message, /Signed-off-by: .*<\[address hidden\]>/);
  assert.equal(shop.git("show", "-s", "--format=%ae %ce", first).trim() === `${address} ${address}`, true);
  assert.equal(git("config", "--local", "user.email") === address, true);
  assert.equal(git("config", "--local", "user.name"), "Builder");
  assert.equal(git("config", "--global", "user.email") === other, true);
  assert.equal(shop.git("rev-parse", `${one.head}~3`).trim(), published);
  assert.equal(shop.git("rev-parse", `${one.head}~4`).trim(), first);
  assert.equal(shop.git("rev-parse", `${one.head}~5`).trim(), base);
  assert.throws(() => shop.git("cat-file", "-e", wrongAuthor));
  assert.throws(() => shop.git("cat-file", "-e", wrongCommitter));
  assert.throws(() => shop.git("cat-file", "-e", wrongMessage));
  assert.equal(JSON.stringify([one, shop.logs, shop.sent]).includes(other), false);
});

test("a failed project check never puts a commit address in the request", async (t) => {
  const shop = workshop(t, { project: { gates: 'if git cat-file -e HEAD:words.txt; then git log -1; exit 1; fi' } });
  const hub = shop.open();
  const other = ["other", "example.invalid"].join("@");
  globalGitConfig(t, shop, "configured@example.invalid");
  shop.plan("AP-1", { builder: [{ write: { "words.txt": "new words\n" }, waitFor: "go" }] });
  hub.add({ project: "app", text: "New words" });
  await shop.worker(hub).start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the first commit");
  const cwd = join(shop.home, "work", "app", "trees", "AP-1");
  execFileSync("git", ["commit", "-q", "--allow-empty", "--author", `Other <${other}>`, "-m", `Inspect this commit for ${INCLUDED.join(", ")}`], { cwd, stdio: "pipe" });
  writeFileSync(join(shop.agents, "go"), "");
  const one = await shop.reaches(hub, "AP-1", "stopped");
  assert.match(one.stopReason, /Inspect this commit/);
  const feedback = JSON.stringify([one, shop.logs, shop.sent, shop.calls()]);
  assert.equal([other, ...INCLUDED].some((address) => feedback.includes(address)), false);
});

test("losing the GitHub account during a build prevents the push", async (t) => {
  const shop = workshop(t);
  let account = { name: "Builder", email: "123+builder@users.noreply.github.com" };
  const hub = shop.open({ account: () => account });
  shop.plan("AP-1", { builder: [{ write: { "words.txt": "new words\n" }, waitFor: "go" }] });
  hub.add({ project: "app", text: "New words" });
  await shop.worker(hub).start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the first commit");
  account = undefined;
  writeFileSync(join(shop.agents, "go"), "");
  const one = await shop.reaches(hub, "AP-1", "stopped");
  assert.equal(one.stopReason, "Nothing was sent to GitHub because Achentic could not read the signed-in GitHub account.");
  assert.equal(shop.git("branch", "--list", "agent/*"), "");
  assert.equal(shop.github.pulls.length, 0);
});

test("a risky change never goes in without the checker's yes, and a small one goes in alone", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [
    { title: "Sign in again", tldr: "You can sign in again.", write: SIGN_IN },
    { title: "Fixed the check", tldr: "The sign-in check passes.", write: { "src/login.js": "export const open = true;\n" } },
  ], checker: [{ verdict: "FAIL", problem: "nobody gets in", write: { "trial.txt": "checker only\n" } }, { waitFor: "go" }] });
  shop.plan("AP-2", { builder: [{ write: { "words.txt": "new words\n" } }] });
  const ticket = hub.add({ project: "app", text: "Change the sign-in. Keep the same screen." });
  assert.equal(ticketTldr(ticket), "Change the sign-in.");
  hub.add({ project: "app", text: "New words" });
  await shop.worker(hub).start();
  const small = await shop.reaches(hub, "AP-2", "merged");
  assert.equal(small.lane, "fast");
  await until(() => shop.calls().filter((one) => one.id === "AP-1" && one.role === "checker").length === 2, "the second check");
  await hub.look();
  assert.notEqual(hub.request("AP-1").status, "merged");
  assert.match(shop.calls().filter((one) => one.id === "AP-1" && one.role === "builder")[1].prompt, /nobody gets in/);
  writeFileSync(`${shop.agents}/go`, "");
  const risky = await shop.reaches(hub, "AP-1", "merged");
  assert.equal(risky.verdict, "PASS");
  assert.equal(risky.title, "Sign in again");
  assert.equal(shop.git("log", risky.head, "--format=%H", "--", "trial.txt"), "");
  assert.equal(ticketTldr(risky), "You can sign in again.");
  assert.equal(shop.calls().some((one) => one.id === "AP-2" && one.role === "checker"), false);
});

test("computer paths never reach the pull request", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [
    { title: "Fixed saving (C:/Users/Example/trial)", write: { "words.txt": JSON.stringify(shop.home) } },
    { commit: false, stage: ["words.txt", "new.txt"],
      write: { "words.txt": "new words\n", "new.txt": "keep this\n", "notes.txt": "builder only\n" } },
  ] });
  hub.add({ project: "app", text: "Fix src/hub.mjs. ![Trial screenshot](<file:///Users/Example/Trial Copy.png>)\nSee /home/example/work and \\tmp\\trial." });
  await shop.worker(hub).start();
  const one = await shop.reaches(hub, "AP-1", "merged");
  const [{ title, body }] = shop.github.pulls;
  assert.equal(title, "AP-1: Fixed saving");
  assert.match(body, /src\/hub\.mjs/);
  assert.doesNotMatch(body, /Trial screenshot|Example|example|\\tmp/i);
  assert.match(shop.calls()[1].prompt, /paths\/local in words\.txt:1/);
  assert.equal(shop.main("new.txt"), "keep this\n");
  assert.equal(shop.git("log", one.head, "--format=%H", "--", "notes.txt"), "");
  assert.ok(one.activity.steps.some(({ text }) => text.includes('left "notes.txt" out')));
});

test("nothing goes in with a failed test", async (t) => {
  const shop = workshop(t);
  const other = ["other", "example.invalid"].join("@");
  globalGitConfig(t, shop, "configured@example.invalid");
  const github = createGithub(async (path, options) => {
    if (path.includes("/actions/jobs/")) return `##[error]one test is red for _${other}_ with eslint@9.1.0, unrelated@example.invalid and \`noreply@example.invalid\`. _Contact ${other.toUpperCase()}_ or ${INCLUDED.join(", ")}\n`;
    const result = await shop.github.api(path, options);
    if (path.includes("/check-runs")) {
      result.check_runs[0].app.slug = "github-actions";
      result.check_runs[0].name += ` for ${other}`;
    }
    return result;
  });
  const hub = shop.open({ github });
  shop.github.red.set("always", "failure");
  shop.plan("AP-1", { builder: [{ write: { "a.txt": "1\n" }, waitFor: "go" }, { write: { "a.txt": "2\n" } }, { write: { "a.txt": "3\n" } }] });
  hub.add({ project: "app", text: "Change a" });
  await shop.worker(hub).start();
  await until(() => existsSync(join(shop.agents, "AP-1.waits")), "the first commit");
  const cwd = join(shop.home, "work", "app", "trees", "AP-1");
  execFileSync("git", ["commit", "-q", "--allow-empty", "--author", `Other <${other}>`, "-m", "A commit with another author"], { cwd, stdio: "pipe" });
  writeFileSync(join(shop.agents, "go"), "");
  const one = await shop.reaches(hub, "AP-1", "stopped");
  assert.match(one.stopReason, /one test is red/);
  assert.equal(one.stopReason.includes("eslint@9.1.0"), true);
  assert.equal(one.stopReason.includes("unrelated@example.invalid"), true);
  assert.equal(one.stopReason.includes("_[address hidden]_"), true);
  assert.equal(one.stopReason.includes("_Contact [address hidden]_"), true);
  assert.equal(one.stopReason.includes("`noreply@example.invalid`"), true);
  assert.equal(ticketTldr(one), "The tests kept finding a problem. Choose whether to try again.");
  assert.equal(shop.github.pulls[0].merged, false);
  assert.match(shop.calls()[1].prompt, /one test is red/);
  const feedback = JSON.stringify([one, shop.sent, shop.logs, shop.calls()]).toLowerCase();
  assert.equal([other, ...INCLUDED].some((address) => feedback.includes(address)), false);
});

test("when GitHub requires an upgrade for branch rules, failed tests are sent back and passing tests merge", async (t) => {
  const shop = workshop(t);
  const upgrade = "Upgrade to GitHub Pro or make this repository public to enable this feature";
  let ruleReads = 0;
  const github = createGithub(async (path, options) => {
    if (path.includes("/rules/branches/")) {
      ruleReads += 1;
      throw Object.assign(new Error(`GitHub: GET ${path}: gh: ${upgrade}. (HTTP 403)`), { status: 403 });
    }
    return shop.github.api(path, options);
  });
  const hub = shop.open({ github });
  shop.github.red.set("always", "failure");
  shop.plan("AP-1", { builder: [{ write: { "a.txt": "1\n" } }, { write: { "a.txt": "2\n" }, waitFor: "go" }] });
  hub.add({ project: "app", text: "Change a" });
  await shop.worker(hub).start();
  await until(async () => {
    await hub.look();
    return shop.calls().length >= 2 || shop.github.pulls[0]?.merged || shop.logs.some((line) => line.includes(upgrade));
  }, "the test result");
  assert.equal(shop.github.pulls[0].merged, false);
  assert.match(shop.calls()[1]?.prompt ?? "", /one test is red/);
  shop.github.red.clear();
  writeFileSync(`${shop.agents}/go`, "");
  await shop.reaches(hub, "AP-1", "merged");
  assert.equal(ruleReads, 1);
});

test("a rate limit on branch rules never lets a ticket merge without its required test", async (t) => {
  const shop = workshop(t);
  const message = "API rate limit exceeded";
  const github = createGithub(async (path, options) => {
    if (path.includes("/rules/branches/")) throw Object.assign(new Error(message), { status: 403 });
    const result = await shop.github.api(path, options);
    if (path.includes("/check-runs")) result.check_runs[0].name = "lint";
    return result;
  });
  const hub = shop.open({ github });
  shop.plan("AP-1", { builder: [{ write: { "a.txt": "1\n" } }] });
  hub.add({ project: "app", text: "Change a" });
  await shop.worker(hub).start();
  await shop.reaches(hub, "AP-1", "github");
  await hub.look();
  assert.equal(hub.request("AP-1").status, "github");
  assert.equal(shop.github.pulls[0].merged, false);
  assert.ok(shop.logs.includes(`AP-1: ${message}`));
});

test("two requests that change the same place both go in, and a stuck one holds up nobody", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [{ write: { "readme.txt": "hello from one\n" }, waitFor: "both" }, { write: { "readme.txt": "hello from one and two\n" } }] });
  shop.plan("AP-2", { builder: [{ write: { "readme.txt": "hello from two\n" }, waitFor: "both" }, { write: { "readme.txt": "hello from one and two\n" } }] });
  shop.plan("AP-3", { builder: [{ waitFor: "never" }] });
  for (const text of ["One", "Two", "Three"]) hub.add({ project: "app", text });
  await shop.worker(hub).start();
  await until(() => shop.calls().length === 3, "all three start");
  writeFileSync(`${shop.agents}/both`, "");
  await shop.reaches(hub, "AP-1", "merged");
  await shop.reaches(hub, "AP-2", "merged");
  assert.equal(shop.main("readme.txt"), "hello from one and two\n");
  assert.equal(hub.request("AP-3").status, "working", hub.request("AP-3").stopReason);
});
