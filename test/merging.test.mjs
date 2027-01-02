import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { createGithub } from "../src/github.mjs";
import { ticketTldr } from "../page/tickets.mjs";
import { until, workshop } from "./support.mjs";

const SIGN_IN = { "src/login.js": "export const open = false;\n" };

test("a risky change never goes in without the checker's yes, and a small one goes in alone", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [
    { title: "Sign in again", tldr: "You can sign in again.", write: SIGN_IN },
    { title: "Fixed the check", tldr: "The sign-in check passes.", write: { "src/login.js": "export const open = true;\n" } },
  ], checker: [{ verdict: "FAIL", problem: "nobody gets in" }, { waitFor: "go" }] });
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
  assert.equal(ticketTldr(risky), "You can sign in again.");
  assert.equal(shop.calls().some((one) => one.id === "AP-2" && one.role === "checker"), false);
});

test("nothing goes in with a failed test", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.github.red.set("always", "failure");
  shop.plan("AP-1", { builder: [{ write: { "a.txt": "1\n" } }, { write: { "a.txt": "2\n" } }, { write: { "a.txt": "3\n" } }] });
  hub.add({ project: "app", text: "Change a" });
  await shop.worker(hub).start();
  const one = await shop.reaches(hub, "AP-1", "stopped");
  assert.match(one.stopReason, /one test is red/);
  assert.equal(ticketTldr(one), "The tests kept finding a problem. Choose whether to try again.");
  assert.equal(shop.github.pulls[0].merged, false);
  assert.match(shop.calls()[1].prompt, /one test is red/);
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
