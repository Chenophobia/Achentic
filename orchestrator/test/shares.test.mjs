import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { answerOf, planNow, recordPlan } from "../lib/plan.mjs";
import { fit, nextTotal } from "../lib/shares.mjs";
import { admit, busyWorkers, endTicket, freeWorker, noticeSeen, readLimits, setLimit, steer, takeHelper, takeWorker, workerBoard } from "../lib/workers.mjs";
import { tempDir } from "./temp.mjs";

const FINE = { level: "fine", used: 8, total: 16, cpu: 30, disk: 80 };

function machine(numbers, saved) {
  const root = tempDir("shares-");
  const apps = Object.keys(numbers).map((name) => {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "orchestrator.json"), JSON.stringify({ parallel: numbers[name] }));
    return { name, dir };
  });
  if (saved !== undefined) {
    mkdirSync(join(root, "workers"), { recursive: true });
    writeFileSync(join(root, "workers/limits.json"), JSON.stringify(saved));
  }
  const shares = () => Object.fromEntries(workerBoard(root, apps).projects.map((one) => [one.name, one.cap]));
  return { root, apps, shares };
}

const who = (app, ticket) => ({ app, ticket, pid: process.pid });

function readings(count, reading, { total, waiting = true, memo = {}, from = 0 }) {
  let step = { memo, total };
  const seen = [];
  for (let n = 0; n < count; n += 1) {
    step = nextTotal(step.memo, { total: step.total, waiting, reading, minFreeGb: 10, now: from + n * 8000 });
    seen.push(step.total);
  }
  return { ...step, seen };
}

test("the total goes up one at a time while all is fine and work waits, and not without waiting work", () => {
  assert.deepEqual(readings(16, FINE, { total: 4 }).seen, [4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 6]);
  assert.equal(readings(50, FINE, { total: 4, waiting: false }).total, 4);
});

test("tight memory or a disk under the limit take one away, never below 3", () => {
  for (const bad of [{ level: "tight" }, { level: "critical" }, { disk: 9 }, { level: null, used: 15 }]) {
    assert.deepEqual(readings(3, { ...FINE, ...bad }, { total: 4 }).seen, [4, 4, 3], JSON.stringify(bad));
  }
  assert.equal(readings(60, { ...FINE, level: "tight" }, { total: 8 }).total, 3);
});

test("a smaller total set by hand is not touched when memory is tight", () => {
  for (const total of [1, 2]) assert.equal(readings(60, { ...FINE, level: "tight" }, { total }).total, total);
});

test("a full processor takes nothing away, and nothing is added while it is full", () => {
  assert.equal(readings(60, { ...FINE, cpu: 100 }, { total: 4 }).total, 4);
});

test("steady or flickering readings do not swing the total, and it does not climb straight back after a fall", () => {
  assert.equal(readings(100, { ...FINE, cpu: 82 }, { total: 4 }).total, 4);
  let step = { memo: {}, total: 4 };
  for (let n = 0; n < 100; n += 1) step = nextTotal(step.memo, { total: step.total, waiting: true, reading: n % 2 ? FINE : { ...FINE, level: "tight" }, minFreeGb: 10, now: n * 8000 });
  assert.equal(step.total, 4);
  const fallen = readings(3, { ...FINE, level: "tight" }, { total: 4 });
  const soon = readings(60, FINE, { total: fallen.total, memo: fallen.memo, from: 24_000 });
  assert.equal(soon.total, 3);
  assert.equal(readings(8, FINE, { total: 3, memo: soon.memo, from: 11 * 60_000 }).total, 4);
});

test("a smaller total is shared out fairly and everyone keeps one while there are enough", () => {
  assert.deepEqual(fit({ a: 5, b: 2, c: 1 }, 8), { a: 5, b: 2, c: 1 });
  assert.deepEqual(fit({ a: 5, b: 2, c: 1, d: 0 }, 4), { a: 2, b: 1, c: 1, d: 0 });
  assert.deepEqual(fit({ a: 5, b: 2, c: 1 }, 2), { a: 1, b: 1, c: 0 });
});

test("numbers from an earlier version are fitted in once, said once, and nobody falls to 0", () => {
  const { root, apps, shares } = machine({ a: 1, b: 1, c: 1 }, { total: 8, projects: { a: 2, b: 2, c: 6 } });
  steer(root, apps, {}, { reading: FINE, minFreeGb: 10 });
  assert.deepEqual(shares(), { a: 2, b: 1, c: 5 });
  assert.match(readLimits(root).notice, /count agents and fit the total of 8: b 2 → 1, c 6 → 5\./);
  noticeSeen(root);
  steer(root, apps, {}, { reading: FINE, minFreeGb: 10 });
  assert.equal(readLimits(root).notice, undefined);
});

test("a pause set by hand stays, and a lower total leaves the owner's division to come back", () => {
  const paused = machine({ a: 2 }, { total: 0, projects: { a: 2 } });
  steer(paused.root, paused.apps, {}, { reading: FINE, minFreeGb: 10 });
  assert.equal(readLimits(paused.root).total, 0);
  const { root, shares } = machine({ a: 1, b: 1 }, { total: 8, unit: "agents", projects: { a: 6, b: 2 } });
  setLimit(root, "total", 4);
  assert.deepEqual(shares(), { a: 3, b: 1 });
  setLimit(root, "total", 8);
  assert.deepEqual(shares(), { a: 6, b: 2 });
});

test("the projects never get more than the total, also from two pages at once, and one gives to another in one step", () => {
  const { root, apps, shares } = machine({ a: 1, b: 1 }, { total: 4, unit: "agents", projects: { a: 2, b: 1 } });
  setLimit(root, "a", 3, { apps });
  assert.throws(() => setLimit(root, "b", 2, { apps }), /Only 4 agents can be given out, and the projects would have 5/);
  assert.deepEqual(shares(), { a: 3, b: 1 });
  setLimit(root, "b", undefined, { apps, from: "a" });
  assert.deepEqual(shares(), { a: 2, b: 2 });
  setLimit(root, "a", 0, { apps });
  assert.throws(() => setLimit(root, "b", undefined, { apps, from: "a" }), /no agent to give up/);
});

test("a press while the total is low changes what the page shows, and pauses nobody by accident", () => {
  const press = (total, projects, name, value, from) => {
    const box = machine(Object.fromEntries(Object.keys(projects).map((it) => [it, 1])), { total, unit: "agents", projects });
    setLimit(box.root, name, value, { apps: box.apps, from });
    return { shares: box.shares(), paused: workerBoard(box.root, box.apps).projects.filter((it) => it.paused).map((it) => it.name) };
  };
  assert.deepEqual(press(2, { a: 0, c: 3 }, "c", 1), { shares: { a: 0, c: 1 }, paused: ["a"] });
  assert.deepEqual(press(4, { a: 5, b: 2, c: 1 }, "c", 0), { shares: { a: 2, b: 1, c: 0 }, paused: ["c"] });
  assert.deepEqual(press(2, { a: 1, b: 2 }, "a", undefined, "b"), { shares: { a: 2, b: 0 }, paused: ["b"] });
  assert.deepEqual(press(1, { a: 5, b: 3 }, "b", undefined, "a"), { shares: { a: 0, b: 1 }, paused: ["a"] });
  assert.deepEqual(press(2, { a: 1, b: 5, c: 5 }, "a", undefined, "c"), { shares: { a: 1, b: 1, c: 0 }, paused: ["c"] });
});

test("a refused helper counts as waiting work, so the total can rise for it", () => {
  const { root, apps } = machine({ a: 1 }, { total: 1, unit: "agents", projects: { a: 1 } });
  assert.equal(takeWorker(root, "one", who("a", "A-1")), true);
  assert.equal(takeHelper(root, "one", "call").granted, false);
  let memo = {};
  for (let n = 0; n < 8; n += 1) memo = steer(root, apps, memo, { reading: FINE, minFreeGb: 10 });
  assert.equal(readLimits(root).total, 2);
});

test("a project borrows a free place, and the owner of the place gets the next one", () => {
  const { root } = machine({ a: 1, b: 1 }, { total: 2, unit: "agents", projects: { a: 1, b: 1 } });
  for (const ticket of ["A-1", "A-2"]) {
    assert.equal(admit(root, who("a", ticket)), true);
    assert.equal(takeWorker(root, ticket, who("a", ticket)), true);
  }
  assert.equal(admit(root, who("b", "B-1")), false);
  assert.equal(admit(root, who("a", "A-3")), false);
  assert.equal(busyWorkers(root), 2);
  freeWorker(root, "A-2");
  endTicket(root, "a", "A-2");
  assert.equal(admit(root, who("a", "A-3")), false);
  assert.equal(admit(root, who("b", "B-1")), true);
});

test("a ticket between two agents keeps its place, so tickets do not pile up behind the gates", () => {
  const { root } = machine({ a: 1 }, { total: 2, unit: "agents", projects: { a: 2 } });
  for (const ticket of ["A-1", "A-2"]) {
    assert.equal(admit(root, who("a", ticket)), true);
    assert.equal(takeWorker(root, ticket, who("a", ticket)), true);
    freeWorker(root, ticket);
  }
  assert.equal(admit(root, who("a", "A-3")), false);
  assert.equal(takeWorker(root, "again", who("a", "A-1")), true);
  endTicket(root, "a", "A-2");
  assert.equal(admit(root, who("a", "A-3")), true);
});

test("a borrower starts no extra agent while the owner of a place waits, and a lower total stops nobody", () => {
  const { root } = machine({ a: 1, b: 1 }, { total: 3, unit: "agents", projects: { a: 1, b: 2 } });
  assert.equal(admit(root, who("a", "A-1")), true);
  assert.equal(takeWorker(root, "one", who("a", "A-1")), true);
  assert.equal(takeHelper(root, "one", "call").granted, true);
  setLimit(root, "total", 1);
  assert.equal(busyWorkers(root), 2);
  assert.equal(admit(root, who("b", "B-1")), false);
  setLimit(root, "total", 3);
  assert.equal(takeHelper(root, "one", "more").granted, false);
  assert.equal(takeWorker(root, "two", who("a", "A-1")), false);
  assert.equal(admit(root, who("b", "B-1")), true);
});

test("plan use is what Claude sent, and not known without a percentage or once it is old", () => {
  const home = tempDir("plan-");
  const event = (info) => JSON.stringify({ type: "rate_limit_event", rate_limit_info: info });
  const result = JSON.stringify({ type: "result", result: "done" });
  const { answer, limits } = answerOf(`${event({ status: "allowed", rateLimitType: "seven_day", resetsAt: 9e9 })}\n${result}\n`);
  assert.equal(answer, result);
  recordPlan(home, limits, 1000);
  assert.deepEqual(planNow(home, 1000).week, { percent: null, known: "not known", at: null });
  recordPlan(home, [{ rateLimitType: "five_hour", utilization: 0.4, resetsAt: 9e9 }], 1000);
  assert.deepEqual(planNow(home, 2000).fiveHour, { percent: 40, known: "known", at: "1970-01-01T00:00:01.000Z" });
  assert.deepEqual(planNow(home, 3_600_000).fiveHour, { percent: null, known: "not known", at: "1970-01-01T00:00:01.000Z" });
});
