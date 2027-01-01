import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { until, workshop } from "./support.mjs";

const SIGN_IN = { "src/login.js": "export const open = false;\n" };

test("a risky change never goes in without the checker's yes, and a small one goes in alone", async (t) => {
  const shop = workshop(t);
  const hub = shop.open();
  shop.plan("AP-1", { builder: [{ write: SIGN_IN }, { write: { "src/login.js": "export const open = true;\n" } }], checker: [{ verdict: "FAIL", problem: "nobody gets in" }, { waitFor: "go" }] });
  shop.plan("AP-2", { builder: [{ write: { "words.txt": "new words\n" } }] });
  hub.add({ project: "app", text: "Change the sign-in" });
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
  assert.equal(shop.github.pulls[0].merged, false);
  assert.match(shop.calls()[1].prompt, /one test is red/);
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
