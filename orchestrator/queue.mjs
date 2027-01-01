#!/usr/bin/env node
import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { appFolders } from "../mission-control/lib/data.mjs";
import { inboxEntries } from "../sensors/lib/tickets.mjs";
import { pending } from "./lib/decisions.mjs";
import { newTurn } from "./lib/kept.mjs";
import { orderStamp, releaseGoing } from "./lib/order.mjs";
import { queue } from "./lib/pipeline.mjs";
import { readJson } from "./lib/proc.mjs";
import { lockHeld } from "./lib/state.mjs";
import { noteWaiting } from "./lib/yes.mjs";

const LAUNCHER = fileURLToPath(new URL("../setup/bin/run-tickets.sh", import.meta.url));
const EVERY_MS = 15_000;
const AGAIN_MS = 15 * 60_000;

function waitingWork(root, app, now) {
  const tickets = readJson(join(app.dir, "state.json"))?.tickets ?? {};
  const ready = queue({ repo: app.repo }, { dir: app.dir, tickets, now });
  const merging = Object.keys(tickets).filter((id) => tickets[id].status === "merging");
  const inbox = inboxEntries(app.dir).map((entry) => entry.name);
  const decided = pending(app.dir).map((decision) => decision.id);
  const work = [ready, merging, inbox, decided];
  return work.some((list) => list.length > 0) ? JSON.stringify([orderStamp(root), work]) : undefined;
}

function launch(root, app, now) {
  const log = openSync(join(app.dir, `run-${now().toLocaleDateString("sv-SE")}.log`), "a");
  const env = { ...process.env, ACHENTIC_HOME: root };
  delete env.ACHENTIC_BASE;
  const child = spawn("/bin/sh", [LAUNCHER, app.repo], { detached: true, stdio: ["ignore", log, log], env });
  child.on("error", (error) => console.log(`queue: ${app.name}: ${error.message}`));
  child.unref();
  closeSync(log);
}

export function pass(root, started, { start = launch, now = () => new Date() } = {}) {
  newTurn();
  const names = [];
  for (const app of appFolders(root)) {
    try {
      noteWaiting(app.dir, app.repo);
      if (lockHeld(app.dir) || releaseGoing(app.dir)) continue;
      const work = waitingWork(root, app, now);
      if (work === undefined) {
        started.delete(app.name);
        continue;
      }
      const last = started.get(app.name);
      if (last?.work === work && now().getTime() - last.at < AGAIN_MS) continue;
      started.set(app.name, { work, at: now().getTime() });
      start(root, app, now);
      names.push(app.name);
    } catch (error) {
      console.log(`queue: ${app.name}: ${error.message}`);
    }
  }
  return names;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.env.ACHENTIC_HOME ?? join(homedir(), ".achentic");
  const started = new Map();
  for (;;) {
    const names = pass(root, started);
    if (names.length > 0) console.log(`${new Date().toISOString()} queue: started a run for ${names.join(", ")}`);
    await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
  }
}
