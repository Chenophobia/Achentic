import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { after, before, test } from "node:test";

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
    if (job === "release") said = state.unlock() ?? true;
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

const root = mkdtempSync(join(tmpdir(), "lock-"));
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
  rmSync(root, { recursive: true, force: true });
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

test("processes that take turns are never inside together, and nothing is left behind", async () => {
  const dir = join(root, "turns");
  mkdirSync(dir);
  assert.deepEqual(await everyone({ job: "turns", dir, turns: 50 }), Array(PROCESSES).fill(true));
  assert.deepEqual(readdirSync(dir).sort(), ["logs"]);
});
