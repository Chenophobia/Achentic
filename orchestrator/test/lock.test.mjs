import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { after, before, test } from "node:test";
import { tempDir } from "./temp.mjs";

const PROCESSES = 4;
const ROUNDS = 40;
const DEAD = 999999;
const WORKER = `
import { mkdirSync, rmdirSync } from "node:fs";
import { createInterface } from "node:readline";
import { openState } from ${JSON.stringify(new URL("../lib/state.mjs", import.meta.url).href)};
const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
for await (const line of createInterface({ input: process.stdin })) {
  const { job, dir, at, turns } = JSON.parse(line);
  let said;
  try {
    const state = openState(dir);
    while (Date.now() < at);
    if (job === "take") said = state.lock();
    for (let turn = 0; job === "turns" && turn < turns; turn += 1) {
      while (!state.lock()) nap(1);
      mkdirSync(dir + "/inside");
      nap(1);
      rmdirSync(dir + "/inside");
      state.unlock();
      said = true;
    }
  } catch (error) {
    said = error.code ?? error.message;
  }
  console.log(JSON.stringify(said));
}
`;

const root = tempDir("lock-");
let workers;

before(() => {
  const file = join(root, "worker.mjs");
  writeFileSync(file, WORKER);
  workers = Array.from({ length: PROCESSES }, () => {
    const child = spawn(process.execPath, [file], { stdio: ["pipe", "pipe", "inherit"] });
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    return { child, ask: async (order) => (child.stdin.write(`${JSON.stringify(order)}\n`), JSON.parse((await lines.next()).value)) };
  });
});

after(() => {
  for (const { child } of workers) child.kill("SIGKILL");
});

function everyone(order) {
  const at = Date.now() + 15;
  return Promise.all(workers.map((worker) => worker.ask({ ...order, at })));
}

async function contest(name, prepare) {
  const wrong = [];
  for (let round = 0; round < ROUNDS; round += 1) {
    const dir = join(root, `${name}-${round}`);
    mkdirSync(dir);
    prepare(dir);
    const said = await everyone({ job: "take", dir });
    if (said.filter((answer) => answer === true).length !== 1 || said.some((answer) => typeof answer !== "boolean")) wrong.push(said);
  }
  assert.deepEqual(wrong, []);
}

test("of several processes taking a free lock at the same instant, exactly one gets it", async () => {
  await contest("free", () => {});
});

test("of several processes finding the lock of a dead one, exactly one gets it", async () => {
  await contest("dead", (dir) => {
    mkdirSync(join(dir, "lock"));
    writeFileSync(join(dir, "lock/pid"), String(DEAD));
    writeFileSync(join(dir, `lock/by-${DEAD}`), "");
  });
});

test("a lock whose remover died halfway is taken by exactly one", async () => {
  await contest("halfway", (dir) => {
    mkdirSync(join(dir, "lock"));
    writeFileSync(join(dir, "lock/errand"), "");
    writeFileSync(join(dir, `lock/claim-${DEAD}`), String(DEAD));
  });
});

test("an errand note left on its own does not keep the lock taken", async () => {
  await contest("noted", (dir) => {
    mkdirSync(join(dir, "lock"));
    writeFileSync(join(dir, "lock/errand"), "");
  });
});

test("a lock stays taken while the one looking at it lives, or the holder it was taken from does", async () => {
  for (const [name, claim, holder] of [["looked-at", process.pid, DEAD], ["handed-back", DEAD, process.pid]]) {
    const dir = join(root, name);
    mkdirSync(join(dir, "lock"), { recursive: true });
    writeFileSync(join(dir, `lock/claim-${claim}`), String(holder));
    assert.deepEqual(await everyone({ job: "take", dir }), Array(PROCESSES).fill(false));
  }
});

test("processes that take turns are never inside together, and nothing is left behind", async () => {
  const dir = join(root, "turns");
  mkdirSync(dir);
  assert.deepEqual(await everyone({ job: "turns", dir, turns: 50 }), Array(PROCESSES).fill(true));
  assert.deepEqual(readdirSync(dir).sort(), ["logs"]);
});
